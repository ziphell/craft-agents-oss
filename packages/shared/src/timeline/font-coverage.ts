/**
 * Which code points a font file can actually draw.
 *
 * Pure byte parsing (no DOM): reads the sfnt/TTC `cmap` table and answers whether every visible
 * character of a text is mapped to a real glyph (not `.notdef`). This is what lets the preview and
 * the exporter refuse a render instead of letting the browser fall back to a system font — which
 * on Chinese systems is often a proprietary family.
 *
 * Only TrueType/OpenType (.ttf/.otf) and TTC containers are read; WOFF/WOFF2 need a Brotli
 * decompressor and are refused with a message naming the expected formats.
 */

export interface FontCoverage {
  /** Inclusive code point ranges mapped to a non-zero glyph, sorted and merged. */
  readonly ranges: ReadonlyArray<readonly [number, number]>
  covers(codePoint: number): boolean
}

/** Code points that shape text but carry no glyph of their own (joiners, selectors, controls). */
export function isIgnorableCodePoint(cp: number): boolean {
  if (cp < 0x20 || (cp >= 0x7f && cp <= 0x9f)) return true
  return (
    cp === 0x00ad ||
    cp === 0x034f ||
    cp === 0x061c ||
    (cp >= 0x115f && cp <= 0x1160) ||
    (cp >= 0x17b4 && cp <= 0x17b5) ||
    (cp >= 0x180b && cp <= 0x180e) ||
    (cp >= 0x200b && cp <= 0x200f) ||
    (cp >= 0x202a && cp <= 0x202e) ||
    (cp >= 0x2060 && cp <= 0x206f) ||
    cp === 0x3164 ||
    (cp >= 0xfe00 && cp <= 0xfe0f) ||
    cp === 0xfeff ||
    cp === 0xffa0 ||
    (cp >= 0xfff0 && cp <= 0xfff8) ||
    (cp >= 0x1bca0 && cp <= 0x1bca3) ||
    (cp >= 0x1d173 && cp <= 0x1d17a) ||
    (cp >= 0xe0000 && cp <= 0xe0fff)
  )
}

const u16 = (bytes: Uint8Array, offset: number): number => {
  if (offset < 0 || offset + 2 > bytes.length) throw new Error('font table is truncated')
  return (bytes[offset]! << 8) | bytes[offset + 1]!
}

const u32 = (bytes: Uint8Array, offset: number): number => {
  if (offset < 0 || offset + 4 > bytes.length) throw new Error('font table is truncated')
  return (
    ((bytes[offset]! << 24) |
      (bytes[offset + 1]! << 16) |
      (bytes[offset + 2]! << 8) |
      bytes[offset + 3]!) >>>
    0
  )
}

const tagAt = (bytes: Uint8Array, offset: number): string => {
  if (offset < 0 || offset + 4 > bytes.length) throw new Error('font table is truncated')
  return String.fromCharCode(bytes[offset]!, bytes[offset + 1]!, bytes[offset + 2]!, bytes[offset + 3]!)
}

const pushRange = (ranges: Array<[number, number]>, start: number, end: number): void => {
  if (end < start || start > 0x10ffff) return
  ranges.push([Math.max(0, start), Math.min(0x10ffff, end)])
}

const parseFormat4 = (bytes: Uint8Array, base: number, ranges: Array<[number, number]>): void => {
  const segCount = u16(bytes, base + 6) >> 1
  const endCodes = base + 14
  const startCodes = endCodes + segCount * 2 + 2
  const idDeltas = startCodes + segCount * 2
  const idRangeOffsets = idDeltas + segCount * 2
  const glyphArray = idRangeOffsets + segCount * 2
  for (let index = 0; index < segCount; index += 1) {
    const start = u16(bytes, startCodes + index * 2)
    const end = u16(bytes, endCodes + index * 2)
    if (start === 0xffff && end === 0xffff) continue
    if (end < start) continue
    const delta = u16(bytes, idDeltas + index * 2)
    const rangeOffset = u16(bytes, idRangeOffsets + index * 2)
    let runStart = -1
    for (let cp = start; cp <= end && cp <= 0xfffe; cp += 1) {
      let glyph: number
      if (rangeOffset === 0) {
        glyph = (cp + delta) & 0xffff
      } else {
        const at = idRangeOffsets + index * 2 + rangeOffset + (cp - start) * 2
        glyph = at + 2 <= bytes.length ? u16(bytes, at) : 0
        if (glyph !== 0) glyph = (glyph + delta) & 0xffff
      }
      if (glyph !== 0) {
        if (runStart < 0) runStart = cp
      } else if (runStart >= 0) {
        pushRange(ranges, runStart, cp - 1)
        runStart = -1
      }
    }
    if (runStart >= 0) pushRange(ranges, runStart, Math.min(end, 0xfffe))
  }
  void glyphArray
}

const parseFormat12 = (bytes: Uint8Array, base: number, ranges: Array<[number, number]>): void => {
  const groups = u32(bytes, base + 12)
  for (let index = 0; index < groups; index += 1) {
    const at = base + 16 + index * 12
    const start = u32(bytes, at)
    const end = u32(bytes, at + 4)
    const startGlyph = u32(bytes, at + 8)
    if (end < start) continue
    // Glyph id 0 is .notdef: skip leading code points that map to it.
    const first = startGlyph === 0 ? start + 1 : start
    pushRange(ranges, first, end)
  }
}

const parseFormat6 = (bytes: Uint8Array, base: number, ranges: Array<[number, number]>): void => {
  const first = u16(bytes, base + 6)
  const count = u16(bytes, base + 8)
  for (let index = 0; index < count; index += 1) {
    const glyph = u16(bytes, base + 10 + index * 2)
    if (glyph !== 0) pushRange(ranges, first + index, first + index)
  }
}

const parseFormat0 = (bytes: Uint8Array, base: number, ranges: Array<[number, number]>): void => {
  for (let cp = 0; cp < 256; cp += 1) {
    if (bytes[base + 6 + cp] !== 0) pushRange(ranges, cp, cp)
  }
}

const mergeRanges = (ranges: Array<[number, number]>): Array<[number, number]> => {
  ranges.sort((left, right) => left[0] - right[0] || left[1] - right[1])
  const merged: Array<[number, number]> = []
  for (const range of ranges) {
    const last = merged[merged.length - 1]
    if (last && range[0] <= last[1] + 1) {
      if (range[1] > last[1]) last[1] = range[1]
    } else {
      merged.push([range[0], range[1]])
    }
  }
  return merged
}

/** Parse the `cmap` of a font file, throwing when the bytes are not a readable TTF/OTF/TTC. */
export function readFontCoverage(bytes: Uint8Array): FontCoverage {
  if (bytes.length < 12) throw new Error('the file is too small to be a font')
  const signature = tagAt(bytes, 0)
  if (signature === 'wOFF' || signature === 'wOF2') {
    throw new Error('WOFF/WOFF2 fonts cannot be checked; use a .ttf or .otf file')
  }
  let sfnt = 0
  if (signature === 'ttcf') {
    if (u32(bytes, 8) < 1) throw new Error('the TrueType collection has no fonts')
    sfnt = u32(bytes, 12)
  } else {
    const version = u32(bytes, 0)
    const kind = tagAt(bytes, 0)
    if (version !== 0x00010000 && kind !== 'OTTO' && kind !== 'true' && kind !== 'typ1') {
      throw new Error('the file is not a TrueType/OpenType font')
    }
  }
  const numTables = u16(bytes, sfnt + 4)
  let cmap = -1
  for (let index = 0; index < numTables; index += 1) {
    const at = sfnt + 12 + index * 16
    if (tagAt(bytes, at) === 'cmap') {
      cmap = u32(bytes, at + 8)
      break
    }
  }
  if (cmap < 0) throw new Error('the font has no cmap table')
  const count = u16(bytes, cmap + 2)
  const ranges: Array<[number, number]> = []
  let parsed = 0
  for (let index = 0; index < count; index += 1) {
    const at = cmap + 4 + index * 8
    const platform = u16(bytes, at)
    const encoding = u16(bytes, at + 2)
    const subtable = cmap + u32(bytes, at + 4)
    // Unicode subtables only (platform 0 or Windows Unicode/Symbol BMP/Full).
    if (!(platform === 0 || (platform === 3 && (encoding === 1 || encoding === 10)))) continue
    const format = u16(bytes, subtable)
    if (format === 4) {
      parseFormat4(bytes, subtable, ranges)
      parsed += 1
    } else if (format === 12) {
      parseFormat12(bytes, subtable, ranges)
      parsed += 1
    } else if (format === 6) {
      parseFormat6(bytes, subtable, ranges)
      parsed += 1
    } else if (format === 0) {
      parseFormat0(bytes, subtable, ranges)
      parsed += 1
    }
  }
  if (parsed === 0) throw new Error('the font has no supported Unicode cmap subtable')
  const merged = mergeRanges(ranges)
  return {
    ranges: merged,
    covers(codePoint: number): boolean {
      let low = 0
      let high = merged.length - 1
      while (low <= high) {
        const mid = (low + high) >> 1
        const [start, end] = merged[mid]!
        if (codePoint < start) high = mid - 1
        else if (codePoint > end) low = mid + 1
        else return true
      }
      return false
    },
  }
}

const isVisibleChar = (char: string): boolean => {
  const cp = char.codePointAt(0)
  if (cp === undefined) return false
  if (isIgnorableCodePoint(cp)) return false
  return !/\s/u.test(char)
}

/** Unique visible characters of `text` the font cannot draw, in first-seen order. */
export function missingTextCodePoints(coverage: FontCoverage, text: string): string[] {
  const missing: string[] = []
  for (const char of Array.from(text)) {
    if (!isVisibleChar(char)) continue
    if (missing.includes(char)) continue
    const cp = char.codePointAt(0)!
    if (!coverage.covers(cp)) missing.push(char)
  }
  return missing
}

/** Human-readable list for an error message: `你 (U+4F60), 好 (U+597D)`. */
export function describeMissingGlyphs(chars: readonly string[]): string {
  return chars
    .slice(0, 12)
    .map((char) => {
      const cp = char.codePointAt(0) ?? 0
      return `${char} (U+${cp.toString(16).toUpperCase().padStart(4, '0')})`
    })
    .join(', ')
}
