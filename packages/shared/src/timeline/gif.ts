/**
 * A small animated-GIF writer with 1-bit transparency, for sticker export.
 *
 * GIF is the one universal chat attachment, so a sticker leaves the editor as a GIF with a
 * transparent background: the clip's chroma key / outline / alpha is what shows through to the
 * chat bubble. GIF has no alpha channel — only a single transparent palette index — so partially
 * transparent pixels are cut at `alphaThreshold`, and fully opaque colours are quantised to at most
 * 255 shared palette entries (index 255 is the transparent one). That limitation is why the export
 * also offers a transparent PNG still, which keeps all eight bits of alpha.
 *
 * The palette is built with median-cut over a 15-bit RGB histogram (5 bits per channel), so a flat
 * cartoon sticker maps essentially exactly and gradients keep their shape. Every frame is written
 * full-size with disposal method 2 (restore to background), so each frame's transparent areas stay
 * transparent instead of trailing the previous frame.
 */

export interface GifFrame {
  /** Straight-alpha RGBA pixels, `width * height * 4` bytes. */
  data: Uint8ClampedArray
  /** How long this frame stays on screen, in milliseconds. */
  delayMs: number
}

export interface GifOptions {
  /** 0 loops forever (default); -1 plays once. */
  loop?: number
  /** Alpha below this is transparent (0..255); default 128. */
  alphaThreshold?: number
  /** Palette size, 1..255; default 255. Index 255 is always transparency. */
  colors?: number
}

/** Index 255 is reserved for transparency; the palette can hold 255 opaque colours. */
const TRANSPARENT_INDEX = 255
const MAX_COLORS = 255
/** 5 bits per channel: 32×32×32 buckets. */
const BUCKETS = 32 * 32 * 32
/** Cap on samples fed to the histogram, so a long export does not stall in quantisation. */
const MAX_SAMPLES = 400_000

/** Growable byte sink. */
class Bytes {
  private buffer = new Uint8Array(4096)
  private length = 0

  byte(value: number): void {
    if (this.length === this.buffer.length) {
      const next = new Uint8Array(this.buffer.length * 2)
      next.set(this.buffer)
      this.buffer = next
    }
    this.buffer[this.length++] = value & 0xff
  }

  u16(value: number): void {
    this.byte(value & 0xff)
    this.byte((value >> 8) & 0xff)
  }

  ascii(text: string): void {
    for (let i = 0; i < text.length; i += 1) this.byte(text.charCodeAt(i))
  }

  bytes(values: Uint8Array): void {
    for (let i = 0; i < values.length; i += 1) this.byte(values[i]!)
  }

  finish(): Uint8Array {
    return this.buffer.slice(0, this.length)
  }
}

interface Bucket {
  /** Original 15-bit bucket id. */
  id: number
  r: number
  g: number
  b: number
  count: number
}

interface Box {
  entries: Bucket[]
  rMin: number
  rMax: number
  gMin: number
  gMax: number
  bMin: number
  bMax: number
}

function makeBox(entries: Bucket[]): Box {
  let rMin = 255
  let rMax = 0
  let gMin = 255
  let gMax = 0
  let bMin = 255
  let bMax = 0
  for (const entry of entries) {
    if (entry.r < rMin) rMin = entry.r
    if (entry.r > rMax) rMax = entry.r
    if (entry.g < gMin) gMin = entry.g
    if (entry.g > gMax) gMax = entry.g
    if (entry.b < bMin) bMin = entry.b
    if (entry.b > bMax) bMax = entry.b
  }
  return { entries, rMin, rMax, gMin, gMax, bMin, bMax }
}

/**
 * Median-cut palette over the frames' opaque pixels.
 *
 * Returns the 255-entry RGB table and a 15-bit bucket → palette-index lookup. Buckets are assigned
 * to the final box they land in, so mapping a pixel is a table read rather than a nearest search.
 */
function buildPalette(
  frames: readonly GifFrame[],
  alphaThreshold: number,
  colors: number,
): { palette: Uint8Array; lookup: Uint8Array } {
  const counts = new Uint32Array(BUCKETS)
  const sumR = new Float64Array(BUCKETS)
  const sumG = new Float64Array(BUCKETS)
  const sumB = new Float64Array(BUCKETS)
  let total = 0
  for (const frame of frames) total += frame.data.length / 4
  const stride = Math.max(1, Math.floor(total / MAX_SAMPLES))
  let seen = 0
  for (const frame of frames) {
    const data = frame.data
    for (let i = 0; i < data.length; i += 4) {
      const index = seen
      seen += 1
      if (index % stride !== 0) continue
      if (data[i + 3]! < alphaThreshold) continue
      const r = data[i]!
      const g = data[i + 1]!
      const b = data[i + 2]!
      const bucket = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)
      counts[bucket] = counts[bucket]! + 1
      sumR[bucket] = sumR[bucket]! + r
      sumG[bucket] = sumG[bucket]! + g
      sumB[bucket] = sumB[bucket]! + b
    }
  }

  const buckets: Bucket[] = []
  for (let id = 0; id < BUCKETS; id += 1) {
    const count = counts[id]!
    if (count === 0) continue
    buckets.push({
      id,
      r: sumR[id]! / count,
      g: sumG[id]! / count,
      b: sumB[id]! / count,
      count,
    })
  }

  const limit = Math.min(MAX_COLORS, Math.max(1, Math.floor(colors)))
  const boxes: Box[] = buckets.length > 0 ? [makeBox(buckets)] : []
  while (boxes.length > 0 && boxes.length < limit) {
    // Split the box with the largest channel span; its weighted median becomes the cut.
    let target = -1
    let longest = 0
    for (let i = 0; i < boxes.length; i += 1) {
      const box = boxes[i]!
      if (box.entries.length < 2) continue
      const span = Math.max(box.rMax - box.rMin, box.gMax - box.gMin, box.bMax - box.bMin)
      if (span > longest) {
        longest = span
        target = i
      }
    }
    if (target < 0 || longest === 0) break
    const box = boxes[target]!
    const channel =
      box.rMax - box.rMin >= box.gMax - box.gMin && box.rMax - box.rMin >= box.bMax - box.bMin
        ? 'r'
        : box.gMax - box.gMin >= box.bMax - box.bMin
          ? 'g'
          : 'b'
    const sorted = box.entries.slice().sort((left, right) => left[channel] - right[channel])
    let half = 0
    for (const entry of sorted) half += entry.count
    half /= 2
    let accumulated = 0
    let cut = 0
    for (let i = 0; i < sorted.length - 1; i += 1) {
      accumulated += sorted[i]!.count
      if (accumulated >= half) {
        cut = i + 1
        break
      }
      cut = i + 1
    }
    cut = Math.min(Math.max(1, cut), sorted.length - 1)
    const left = sorted.slice(0, cut)
    const right = sorted.slice(cut)
    boxes.splice(target, 1, makeBox(left), makeBox(right))
  }

  const palette = new Uint8Array(256 * 3)
  const lookup = new Uint8Array(BUCKETS)
  // 255 marks "not assigned by a box", so colours skipped by sampling fall back to the nearest
  // palette entry instead of turning transparent.
  lookup.fill(TRANSPARENT_INDEX)
  if (boxes.length === 0) {
    lookup.fill(0)
    return { palette, lookup }
  }
  for (let index = 0; index < boxes.length; index += 1) {
    const box = boxes[index]!
    let count = 0
    let r = 0
    let g = 0
    let b = 0
    for (const entry of box.entries) {
      count += entry.count
      r += entry.r * entry.count
      g += entry.g * entry.count
      b += entry.b * entry.count
      lookup[entry.id] = index
    }
    if (count === 0) continue
    palette[index * 3] = Math.round(r / count)
    palette[index * 3 + 1] = Math.round(g / count)
    palette[index * 3 + 2] = Math.round(b / count)
  }
  const count = boxes.length
  for (let id = 0; id < BUCKETS; id += 1) {
    if (lookup[id] !== TRANSPARENT_INDEX) continue
    const r = ((id >> 10) & 31) * 8 + 4
    const g = ((id >> 5) & 31) * 8 + 4
    const b = (id & 31) * 8 + 4
    let best = 0
    let bestDistance = Infinity
    for (let index = 0; index < count; index += 1) {
      const dr = palette[index * 3]! - r
      const dg = palette[index * 3 + 1]! - g
      const db = palette[index * 3 + 2]! - b
      const distance = dr * dr + dg * dg + db * db
      if (distance < bestDistance) {
        bestDistance = distance
        best = index
      }
    }
    lookup[id] = best
  }
  return { palette, lookup }
}

/** GIF-flavoured LZW: 8-bit minimum code size, clear/end codes, 9..12-bit codes, LSB-first. */
function writeLzw(out: Bytes, indices: Uint8Array): void {
  const minCodeSize = 8
  const clearCode = 1 << minCodeSize
  const endCode = clearCode + 1
  let codeSize = minCodeSize + 1
  let nextCode = endCode + 1
  let dict = new Map<number, number>()

  let bitBuffer = 0
  let bitCount = 0
  const block = new Uint8Array(255)
  let blockLength = 0
  const emitByte = (value: number): void => {
    block[blockLength] = value
    blockLength += 1
    if (blockLength === 255) {
      out.byte(255)
      out.bytes(block)
      blockLength = 0
    }
  }
  const writeCode = (code: number, size: number): void => {
    bitBuffer |= code << bitCount
    bitCount += size
    while (bitCount >= 8) {
      emitByte(bitBuffer & 0xff)
      bitBuffer >>= 8
      bitCount -= 8
    }
  }

  out.byte(minCodeSize)
  writeCode(clearCode, codeSize)
  // The decoder adds each new table entry one code later than the encoder assigns it, so the code
  // size grows *after* writing the code that follows a full table — not right after assigning it.
  const writePrefix = (code: number): void => {
    writeCode(code, codeSize)
    if (nextCode > (1 << codeSize) - 1 && codeSize < 12) codeSize += 1
  }
  if (indices.length > 0) {
    let prefix = indices[0]!
    for (let i = 1; i < indices.length; i += 1) {
      const byte = indices[i]!
      const key = (prefix << 8) | byte
      const known = dict.get(key)
      if (known !== undefined) {
        prefix = known
        continue
      }
      writePrefix(prefix)
      if (nextCode < 4096) {
        dict.set(key, nextCode)
        nextCode += 1
      } else {
        writeCode(clearCode, codeSize)
        dict = new Map()
        codeSize = minCodeSize + 1
        nextCode = endCode + 1
      }
      prefix = byte
    }
    writePrefix(prefix)
  }
  writeCode(endCode, codeSize)
  if (bitCount > 0) emitByte(bitBuffer & 0xff)
  if (blockLength > 0) {
    out.byte(blockLength)
    out.bytes(block.slice(0, blockLength))
  }
  out.byte(0)
}

/**
 * Encode straight-alpha RGBA frames as an animated GIF89a with a transparent background.
 * Every frame is expected to be the same `width × height` as the others.
 */
export function encodeGif(
  width: number,
  height: number,
  frames: readonly GifFrame[],
  options: GifOptions = {},
): Uint8Array {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new Error('encodeGif needs a positive integer width and height')
  }
  if (frames.length === 0) throw new Error('encodeGif needs at least one frame')
  const expected = width * height * 4
  for (const frame of frames) {
    if (frame.data.length !== expected) {
      throw new Error(`encodeGif frame is ${frame.data.length} bytes, expected ${expected}`)
    }
  }
  const alphaThreshold = Math.min(256, Math.max(1, Math.round(options.alphaThreshold ?? 128)))
  const colors = Math.min(MAX_COLORS, Math.max(1, Math.round(options.colors ?? MAX_COLORS)))
  const loop = options.loop ?? 0
  const { palette, lookup } = buildPalette(frames, alphaThreshold, colors)

  const out = new Bytes()
  out.ascii('GIF89a')
  out.u16(width)
  out.u16(height)
  // Global colour table present (256 entries), 8-bit colour resolution.
  out.byte(0xf7)
  out.byte(TRANSPARENT_INDEX)
  out.byte(0)
  out.bytes(palette)
  if (loop !== -1) {
    out.byte(0x21)
    out.byte(0xff)
    out.byte(0x0b)
    out.ascii('NETSCAPE2.0')
    out.byte(0x03)
    out.byte(0x01)
    out.u16(loop === 0 ? 0 : Math.min(0xffff, Math.max(0, Math.round(loop))))
    out.byte(0)
  }

  const indices = new Uint8Array(width * height)
  for (const frame of frames) {
    const data = frame.data
    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      if (data[i + 3]! < alphaThreshold) {
        indices[p] = TRANSPARENT_INDEX
        continue
      }
      const r = data[i]!
      const g = data[i + 1]!
      const b = data[i + 2]!
      indices[p] = lookup[((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)]!
    }
    // Graphic control: disposal 2 (restore to background = transparent), transparent index 255.
    const delay = Math.max(2, Math.min(0xffff, Math.round(frame.delayMs / 10)))
    out.byte(0x21)
    out.byte(0xf9)
    out.byte(0x04)
    out.byte(0x09)
    out.u16(delay)
    out.byte(TRANSPARENT_INDEX)
    out.byte(0)
    // Image descriptor: full frame, no local table, not interlaced.
    out.byte(0x2c)
    out.u16(0)
    out.u16(0)
    out.u16(width)
    out.u16(height)
    out.byte(0)
    writeLzw(out, indices)
  }
  out.byte(0x3b)
  return out.finish()
}
