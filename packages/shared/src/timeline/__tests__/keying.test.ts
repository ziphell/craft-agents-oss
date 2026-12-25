import { describe, expect, test } from 'bun:test'
import {
  applyChromaKey,
  CHROMA_KEY_DEFAULTS,
  chromaKeyPixels,
  normalizeChromaKey,
  resolveChromaKey,
} from '../keying.ts'
import { compileTimelineSource, printTimelineSource, type SourceIssue } from '../source.ts'

const errors = (issues: SourceIssue[]) =>
  issues.filter((issue) => issue.severity === 'error').map((issue) => issue.code)

/** One RGBA pixel buffer. */
const pixel = (r: number, g: number, b: number, a = 255): Uint8ClampedArray =>
  new Uint8ClampedArray([r, g, b, a])

describe('chroma key pixels', () => {
  test('cuts the screen colour itself to transparent', () => {
    const data = pixel(0, 192, 64)
    const key = resolveChromaKey({ color: '#00c040', similarity: 0.25, softness: 0.1, spill: 0.5 })!
    chromaKeyPixels(data, key)
    expect(data[3]).toBe(0)
  })

  test('keys the same screen colour across brightness changes (chroma, not luma)', () => {
    // #00c040 lit up and shadowed: same chroma, different brightness.
    const lit = pixel(32, 224, 96)
    const shadowed = pixel(0, 160, 48)
    const resolved = resolveChromaKey({ color: '#00c040', similarity: 0.25, softness: 0.1, spill: 0 })!
    chromaKeyPixels(lit, resolved)
    chromaKeyPixels(shadowed, resolved)
    expect(lit[3]).toBe(0)
    expect(shadowed[3]).toBe(0)
  })

  test('cuts the screen colour at any brightness, including deep shadows of the screen', () => {
    // Same chromaticity as #00c040, multiplied down by exposure (a shadow falling on the screen).
    for (const rgb of [
      [0, 109, 36],
      [0, 60, 20],
      [0, 26, 8],
    ] as const) {
      const data = pixel(rgb[0], rgb[1], rgb[2])
      chromaKeyPixels(data, resolveChromaKey({ color: '#00c040', similarity: 0.25, softness: 0.1, spill: 0.5 })!)
      expect([data[0], data[1], data[2], data[3]]).toEqual([0, 0, 0, 0])
    }

    // Dark neutrals and dark subject colours are not screen shadows and stay.
    const darkNeutral = pixel(10, 10, 10)
    chromaKeyPixels(darkNeutral, resolveChromaKey({ color: '#00c040', similarity: 0.25, softness: 0.1, spill: 0.5 })!)
    expect(darkNeutral[3]).toBe(255)

    const darkOutline = pixel(74, 42, 24)
    chromaKeyPixels(darkOutline, resolveChromaKey({ color: '#00c040', similarity: 0.25, softness: 0.1, spill: 0.5 })!)
    expect([darkOutline[0], darkOutline[1], darkOutline[2], darkOutline[3]]).toEqual([74, 42, 24, 255])
  })

  test('keeps subject colours far from the screen colour untouched', () => {
    const data = pixel(180, 120, 90)
    const resolved = resolveChromaKey({ color: '#00ff00', similarity: 0.25, softness: 0.1, spill: 0 })!
    chromaKeyPixels(data, resolved)
    expect([data[0], data[1], data[2], data[3]]).toEqual([180, 120, 90, 255])
  })

  test('fades alpha across the soft band', () => {
    // Pixel #646484 sits at chroma distance ~0.127 from cb/cr origin; key that origin.
    const origin = { keyR: 0, keyG: 0, keyB: 0, keyCb: 0, keyCr: 0, keyLen: 1, spill: 0 }
    const data = pixel(100, 100, 132)
    chromaKeyPixels(data, { ...origin, similarity: 0.0625, outer: 0.1875 })
    expect(data[3]).toBeGreaterThan(120)
    expect(data[3]).toBeLessThan(145)

    const outside = pixel(100, 100, 132)
    chromaKeyPixels(outside, { ...origin, similarity: 0.0625, outer: 0.09 })
    expect(outside[3]).toBe(255)
  })

  test('multiplies the source alpha rather than replacing it', () => {
    const data = pixel(100, 100, 132, 128)
    chromaKeyPixels(data, {
      keyR: 0,
      keyG: 0,
      keyB: 0,
      keyCb: 0,
      keyCr: 0,
      keyLen: 1,
      similarity: 0.0625,
      outer: 0.1875,
      spill: 0,
    })
    expect(data[3]).toBeLessThan(75)
    expect(data[3]).toBeGreaterThan(55)
  })

  test('writes cut pixels as transparent black, so nothing bleeds green when rescaled', () => {
    const data = pixel(0, 192, 64)
    chromaKeyPixels(data, resolveChromaKey({ color: '#00c040', similarity: 0.25, softness: 0.1, spill: 0.5 })!)
    expect([data[0], data[1], data[2], data[3]]).toEqual([0, 0, 0, 0])
  })

  test('unmixes an edge pixel that is half subject, half screen colour', () => {
    // 50/50 blend of dark brown outline #4a2a18 and the #00c040 screen: (37, 117, 44).
    const data = pixel(37, 117, 44)
    chromaKeyPixels(data, resolveChromaKey({ color: '#00c040', similarity: 0.25, softness: 0.1, spill: 0.5 })!)
    const greenTint = data[1]! - (data[0]! + data[2]!) / 2
    // Partial alpha (part screen), and the green cast is gone from the recovered colour.
    expect(data[3]).toBeGreaterThan(20)
    expect(data[3]).toBeLessThan(235)
    expect(greenTint).toBeLessThan(18)

    // With the same geometry but no contamination the pixel stays opaque and untouched.
    const clean = pixel(74, 42, 24)
    chromaKeyPixels(clean, resolveChromaKey({ color: '#00c040', similarity: 0.25, softness: 0.1, spill: 0.5 })!)
    expect([clean[0], clean[1], clean[2], clean[3]]).toEqual([74, 42, 24, 255])
  })

  test('directional despill removes screen-hue chroma but leaves other hues alone', () => {
    const tint = (d: Uint8ClampedArray) => d[1]! - (d[0]! + d[2]!) / 2
    // Orange subject colour: not on the screen hue, must come through untouched even at spill 1.
    const orange = pixel(255, 178, 77)
    chromaKeyPixels(orange, resolveChromaKey({ color: '#00c040', similarity: 0.25, softness: 0.1, spill: 1 })!)
    expect([orange[0], orange[1], orange[2], orange[3]]).toEqual([255, 178, 77, 255])

    // A green-tinted highlight (more saturated than the screen, so it is not opened as edge mix):
    // kept opaque, and the spill strength pulls its screen-hue chroma out.
    const sample = (spill: number) => {
      const d = pixel(0, 255, 0)
      chromaKeyPixels(d, resolveChromaKey({ color: '#00c040', similarity: 0.25, softness: 0.1, spill })!)
      return { alpha: d[3]!, tint: tint(d) }
    }
    const off = sample(0)
    const half = sample(0.5)
    const full = sample(1)
    expect(off.alpha).toBe(255)
    expect(half.alpha).toBe(255)
    expect(half.tint).toBeLessThan(off.tint)
    expect(full.tint).toBeLessThan(half.tint)
    expect(full.tint).toBeLessThan(50)
  })
})

describe('applyChromaKey on a canvas context', () => {
  test('reads the layer, keys it and writes it back', () => {
    const buffer = new Uint8ClampedArray([0, 255, 0, 255, 208, 32, 32, 255])
    let written: Uint8ClampedArray | null = null
    const ctx = {
      getImageData: (_x: number, _y: number, w: number, h: number) => ({
        data: buffer,
        width: w,
        height: h,
      }),
      putImageData: (image: { data: Uint8ClampedArray }) => {
        written = image.data
      },
    } as unknown as CanvasRenderingContext2D
    applyChromaKey(ctx, CHROMA_KEY_DEFAULTS, 2, 1)
    expect(written).not.toBeNull()
    expect(buffer[3]).toBe(0)
    expect(buffer[7]).toBe(255)
  })

  test('leaves a context without pixel access alone', () => {
    expect(() => applyChromaKey({}, CHROMA_KEY_DEFAULTS, 2, 1)).not.toThrow()
  })
})

describe('chroma key normalisation', () => {
  test('fills in the defaults from just a colour and canonicalises the hex', () => {
    expect(normalizeChromaKey({ color: '#0F0' })).toEqual({
      color: '#00ff00',
      similarity: CHROMA_KEY_DEFAULTS.similarity,
      softness: CHROMA_KEY_DEFAULTS.softness,
      spill: CHROMA_KEY_DEFAULTS.spill,
    })
  })

  test('refuses a missing or malformed colour and clamps the numbers', () => {
    expect(normalizeChromaKey({ similarity: 0.3 })).toBeUndefined()
    expect(normalizeChromaKey({ color: 'green' })).toBeUndefined()
    expect(normalizeChromaKey({ color: '#00ff00', similarity: 5, spill: -2 })!.similarity).toBe(1)
    expect(normalizeChromaKey({ color: '#00ff00', similarity: 5, spill: -2 })!.spill).toBe(0)
  })
})

describe('the source speaks <key> inside <effect>', () => {
  test('compiles a key, prints it back and round-trips without loss', () => {
    const source = `<timeline width="640" height="360" fps="30">
      <track kind="video">
        <clip id="c1" src="assets/a.mp4" at="0s" for="2s">
          <effect brightness="1.05"><key color="#00C040" similarity="0.3" softness="0.05" spill="0.8"/></effect>
        </clip>
      </track>
    </timeline>`
    const compiled = compileTimelineSource(source, { name: 'key' })
    expect(errors(compiled.issues)).toEqual([])
    const doc = compiled.doc!
    expect(doc.tracks[0]!.clips[0]!.effect).toEqual({
      brightness: 1.05,
      key: { color: '#00c040', similarity: 0.3, softness: 0.05, spill: 0.8 },
    })
    const printed = printTimelineSource(doc)
    expect(printed).toContain(
      '<key color="#00c040" similarity="0.3" softness="0.05" spill="0.8"/>',
    )
    const again = compileTimelineSource(printed, { name: 'key' })
    expect(errors(again.issues)).toEqual([])
    expect(again.doc).toEqual(doc)
    expect(printTimelineSource(again.doc!)).toBe(printed)
  })

  test('a key alone (no grade) still makes an effect', () => {
    const source = `<timeline width="640" height="360" fps="30">
      <track kind="video">
        <clip id="c1" src="assets/a.mp4" at="0s" for="2s">
          <effect><key color="#00ff00"/></effect>
        </clip>
      </track>
    </timeline>`
    const compiled = compileTimelineSource(source, { name: 'key-only' })
    expect(errors(compiled.issues)).toEqual([])
    expect(compiled.doc!.tracks[0]!.clips[0]!.effect?.key).toEqual({
      color: '#00ff00',
      similarity: CHROMA_KEY_DEFAULTS.similarity,
      softness: CHROMA_KEY_DEFAULTS.softness,
      spill: CHROMA_KEY_DEFAULTS.spill,
    })
  })

  test('refuses a key without a colour, a bad colour, and a key outside an effect', () => {
    const noColor = compileTimelineSource(
      `<timeline><track kind="video"><clip id="c1" src="a.mp4" for="1s"><effect><key similarity="0.3"/></effect></clip></track></timeline>`,
      { name: 'bad' },
    )
    expect(errors(noColor.issues)).toContain('key-color-required')

    const badColor = compileTimelineSource(
      `<timeline><track kind="video"><clip id="c1" src="a.mp4" for="1s"><effect><key color="green"/></effect></clip></track></timeline>`,
      { name: 'bad' },
    )
    expect(errors(badColor.issues)).toContain('bad-key-color')

    const misplaced = compileTimelineSource(
      `<timeline><track kind="video"><clip id="c1" src="a.mp4" for="1s"><key color="#00ff00"/></clip></track></timeline>`,
      { name: 'bad' },
    )
    expect(errors(misplaced.issues)).toContain('key-outside-effect')
  })
})
