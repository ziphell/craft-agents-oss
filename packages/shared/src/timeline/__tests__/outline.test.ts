import { describe, expect, test } from 'bun:test'
import {
  applyOutline,
  normalizeOutline,
  OUTLINE_DEFAULTS,
  OUTLINE_MAX_WIDTH,
  outlinePixels,
  resolveOutline,
} from '../outline.ts'
import { normalizeEffect } from '../effects.ts'
import { compileTimelineSource, printTimelineSource, type SourceIssue } from '../source.ts'

const errors = (issues: SourceIssue[]) =>
  issues.filter((issue) => issue.severity === 'error').map((issue) => issue.code)

/** One pixel from an RGBA buffer. */
const at = (data: Uint8ClampedArray, width: number, x: number, y: number) => {
  const i = (y * width + x) * 4
  return [data[i], data[i + 1], data[i + 2], data[i + 3]] as const
}

describe('outline pixels', () => {
  const stroke = (width: number, color = '#ffffff') => resolveOutline({ color, width })!

  test('draws a stroke behind the subject and leaves the subject untouched', () => {
    const width = 9
    const height = 9
    const data = new Uint8ClampedArray(width * height * 4)
    const center = (4 * width + 4) * 4
    data.set([200, 30, 30, 255], center)

    outlinePixels(data, width, height, stroke(2, '#ffffff'))

    expect(at(data, width, 4, 4)).toEqual([200, 30, 30, 255])
    // One pixel out: full stroke. Two pixels out: half-alpha outer edge.
    expect(at(data, width, 5, 4)).toEqual([255, 255, 255, 255])
    expect(at(data, width, 6, 4)).toEqual([255, 255, 255, 128])
    // Beyond the stroke the canvas stays empty.
    expect(at(data, width, 7, 4)).toEqual([0, 0, 0, 0])
    expect(at(data, width, 0, 0)).toEqual([0, 0, 0, 0])
  })

  test('measures distance in Euclidean pixels, not a square box', () => {
    const width = 9
    const height = 9
    const data = new Uint8ClampedArray(width * height * 4)
    data.set([200, 30, 30, 255], (4 * width + 4) * 4)

    outlinePixels(data, width, height, stroke(2))

    // Diagonal at distance sqrt(2) ≈ 1.41 is inside the stroke; sqrt(8) ≈ 2.83 is outside.
    expect(at(data, width, 5, 5)[3]).toBe(255)
    expect(at(data, width, 6, 6)[3]).toBe(0)
  })

  test('composites a soft subject edge over the stroke colour', () => {
    const width = 5
    const height = 5
    const data = new Uint8ClampedArray(width * height * 4)
    // Half-transparent subject: the opaque stroke shows through by the remaining half.
    data.set([200, 30, 30, 128], (2 * width + 2) * 4)

    outlinePixels(data, width, height, stroke(1, '#ffffff'))

    const [r, g, b, a] = at(data, width, 2, 2)
    expect(a).toBe(255)
    expect(r).toBeGreaterThan(210)
    expect(g).toBeGreaterThan(130)
    expect(g).toBeLessThan(160)
    expect(b).toBeGreaterThan(130)
    expect(b).toBeLessThan(160)
  })

  test('does nothing on an empty canvas or with a zero width', () => {
    const empty = new Uint8ClampedArray(4 * 4 * 4)
    outlinePixels(empty, 4, 4, stroke(3))
    expect(Array.from(empty)).toEqual(new Array(64).fill(0))

    const data = new Uint8ClampedArray(9 * 9 * 4)
    data.set([200, 30, 30, 255], (4 * 9 + 4) * 4)
    const before = Array.from(data)
    expect(resolveOutline({ color: '#ffffff', width: 0 })).toBeNull()
    outlinePixels(data, 9, 9, { r: 255, g: 255, b: 255, width: 0 })
    expect(Array.from(data)).toEqual(before)
  })

  test('keeps the stroke inside the canvas at a corner', () => {
    const width = 10
    const height = 10
    const data = new Uint8ClampedArray(width * height * 4)
    data.set([20, 160, 60, 255], 0) // subject at the top-left corner

    outlinePixels(data, width, height, stroke(2))

    expect(at(data, width, 0, 0)).toEqual([20, 160, 60, 255])
    expect(at(data, width, 1, 0)).toEqual([255, 255, 255, 255])
    expect(at(data, width, 1, 1)).toEqual([255, 255, 255, 255])
    // sqrt(8) ≈ 2.83 is past width + 0.5.
    expect(at(data, width, 2, 2)).toEqual([0, 0, 0, 0])
  })
})

describe('applyOutline on a canvas context', () => {
  test('reads the layer, draws the stroke and writes it back', () => {
    const buffer = new Uint8ClampedArray(3 * 1 * 4)
    buffer.set([200, 30, 30, 255], 4)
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
    }
    applyOutline(ctx, { color: '#ffffff', width: 1 }, 3, 1)
    expect(written).not.toBeNull()
    // Adjacent pixel: width 1 leaves a half-alpha outer edge (1.5 - 1).
    expect(buffer[3]).toBe(128)
    expect(buffer[7]).toBe(255)
    expect(buffer[8]).toBe(255)
    expect(buffer[11]).toBe(128)
  })

  test('leaves a context without pixel access alone', () => {
    expect(() => applyOutline({}, { color: '#ffffff', width: 4 }, 2, 1)).not.toThrow()
  })
})

describe('outline normalisation', () => {
  test('fills in the defaults and clamps the width', () => {
    expect(normalizeOutline({})).toEqual({ ...OUTLINE_DEFAULTS })
    expect(normalizeOutline({ color: '#FFF', width: 500 })).toEqual({
      color: '#ffffff',
      width: OUTLINE_MAX_WIDTH,
    })
    expect(normalizeOutline({ width: 0 })).toBeUndefined()
    expect(normalizeOutline({ color: 'white' })).toBeUndefined()
    expect(normalizeOutline(null)).toBeUndefined()
  })

  test('rides along on the effect and survives normalisation', () => {
    expect(normalizeEffect({ outline: { color: '#000000', width: 6 } })).toEqual({
      outline: { color: '#000000', width: 6 },
    })
  })
})

describe('the source speaks <outline> inside <effect>', () => {
  test('compiles an outline, prints it back and round-trips without loss', () => {
    const source = `<timeline width="640" height="360" fps="30">
      <track kind="video">
        <clip id="c1" src="assets/a.mp4" at="0s" for="2s">
          <effect><key color="#00ff00"/><outline color="#FFFFFF" width="8"/></effect>
        </clip>
      </track>
    </timeline>`
    const compiled = compileTimelineSource(source, { name: 'outline' })
    expect(errors(compiled.issues)).toEqual([])
    const doc = compiled.doc!
    expect(doc.tracks[0]!.clips[0]!.effect?.outline).toEqual({ color: '#ffffff', width: 8 })
    const printed = printTimelineSource(doc)
    expect(printed).toContain('<outline color="#ffffff" width="8"/>')
    const again = compileTimelineSource(printed, { name: 'outline' })
    expect(errors(again.issues)).toEqual([])
    expect(again.doc).toEqual(doc)
    expect(printTimelineSource(again.doc!)).toBe(printed)
  })

  test('an outline alone still makes an effect and defaults to white 8px', () => {
    const source = `<timeline width="640" height="360" fps="30">
      <track kind="video">
        <clip id="c1" src="assets/a.png" at="0s" for="2s">
          <effect><outline/></effect>
        </clip>
      </track>
    </timeline>`
    const compiled = compileTimelineSource(source, { name: 'outline-only' })
    expect(errors(compiled.issues)).toEqual([])
    expect(compiled.doc!.tracks[0]!.clips[0]!.effect?.outline).toEqual({
      color: OUTLINE_DEFAULTS.color,
      width: OUTLINE_DEFAULTS.width,
    })
  })

  test('refuses a bad colour and an outline outside an effect', () => {
    const badColor = compileTimelineSource(
      `<timeline><track kind="video"><clip id="c1" src="a.png" for="1s"><effect><outline color="white"/></effect></clip></track></timeline>`,
      { name: 'bad' },
    )
    expect(errors(badColor.issues)).toContain('bad-outline-color')

    const misplaced = compileTimelineSource(
      `<timeline><track kind="video"><clip id="c1" src="a.png" for="1s"><outline color="#ffffff"/></clip></track></timeline>`,
      { name: 'bad' },
    )
    expect(errors(misplaced.issues)).toContain('outline-outside-effect')
  })
})
