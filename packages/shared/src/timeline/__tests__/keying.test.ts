import { describe, expect, test } from 'bun:test'
import {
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

  test('keeps subject colours far from the screen colour untouched', () => {
    const data = pixel(180, 120, 90)
    const resolved = resolveChromaKey({ color: '#00ff00', similarity: 0.25, softness: 0.1, spill: 0 })!
    chromaKeyPixels(data, resolved)
    expect([data[0], data[1], data[2], data[3]]).toEqual([180, 120, 90, 255])
  })

  test('fades alpha across the soft band', () => {
    // Pixel #646484 sits at chroma distance ~0.127 from cb/cr origin; key that origin.
    const data = pixel(100, 100, 132)
    const resolved = { keyCb: 0, keyCr: 0, similarity: 0.0625, outer: 0.1875, spill: 0 }
    chromaKeyPixels(data, resolved)
    expect(data[3]).toBeGreaterThan(120)
    expect(data[3]).toBeLessThan(145)

    const outside = pixel(100, 100, 132)
    chromaKeyPixels(outside, { keyCb: 0, keyCr: 0, similarity: 0.0625, outer: 0.09, spill: 0 })
    expect(outside[3]).toBe(255)
  })

  test('multiplies the source alpha rather than replacing it', () => {
    const data = pixel(100, 100, 132, 128)
    chromaKeyPixels(data, { keyCb: 0, keyCr: 0, similarity: 0.0625, outer: 0.1875, spill: 0 })
    expect(data[3]).toBeLessThan(75)
    expect(data[3]).toBeGreaterThan(55)
  })

  test('spill suppression pulls the screen tint out of kept pixels near the edge', () => {
    const greenish = pixel(100, 200, 100)
    const tint = (d: Uint8ClampedArray) => d[1]! - (d[0]! + d[2]!) / 2
    const before = tint(greenish)
    const off = pixel(100, 200, 100)
    chromaKeyPixels(off, resolveChromaKey({ color: '#00ff00', similarity: 0.25, softness: 0.1, spill: 0 })!)
    chromaKeyPixels(greenish, resolveChromaKey({ color: '#00ff00', similarity: 0.25, softness: 0.1, spill: 1 })!)
    expect(off[3]).toBe(255)
    expect(greenish[3]).toBe(255)
    expect(tint(greenish)).toBeLessThan(before)
    // Brightness is kept: spill scales chroma towards luma, not the channels themselves.
    expect(Math.abs(greenish[1]! - off[1]!)).toBeLessThan(20)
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
