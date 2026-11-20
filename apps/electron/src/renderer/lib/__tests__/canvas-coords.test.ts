import { describe, expect, it } from 'bun:test'
import { wireCurve, wireEnds, wireMidpoint, wirePath } from '../canvas-coords'

const card = { x: 0, y: 0, w: 100, h: 100 }

describe('wireEnds', () => {
  it('leaves the source on its right edge and enters the target on its left', () => {
    const { from, to } = wireEnds(card, { x: 300, y: 0, w: 100, h: 100 })
    expect(from).toEqual({ x: 100, y: 50, nx: 1, ny: 0 })
    expect(to).toEqual({ x: 300, y: 50, nx: -1, ny: 0 })
  })

  it('keeps the ports when the target sits to the left', () => {
    // The relation has a direction: an output is on the right, an input on the left, so a
    // leftward target does not move the ports — the wire loops back instead.
    const { from, to } = wireEnds(card, { x: -300, y: 40, w: 100, h: 100 })
    expect(from).toEqual({ x: 100, y: 50, nx: 1, ny: 0 })
    expect(to).toEqual({ x: -300, y: 90, nx: -1, ny: 0 })
  })

  it('keeps the ports when the target sits above or below', () => {
    const below = wireEnds(card, { x: 0, y: 300, w: 100, h: 100 })
    expect(below.from).toEqual({ x: 100, y: 50, nx: 1, ny: 0 })
    expect(below.to).toEqual({ x: 0, y: 350, nx: -1, ny: 0 })
    const above = wireEnds(card, { x: 0, y: -300, w: 100, h: 100 })
    expect(above.from.x).toBe(100)
    expect(above.to.x).toBe(0)
  })
})

describe('wirePath', () => {
  it('bends out of the output and into the input', () => {
    const d = wirePath(card, { x: 300, y: 0, w: 100, h: 100 })
    // 200 px apart horizontally, same height: bend = 100.
    expect(d).toBe('M 100 50 C 200 50, 200 50, 300 50')
  })

  it('loops: out of the output forward, back around into the input', () => {
    const d = wirePath(card, { x: -300, y: 0, w: 100, h: 100 })
    const [, c1, c2] = d.match(/C ([\d.-]+ [\d.-]+), ([\d.-]+ [\d.-]+),/) ?? []
    // It leaves the output to the right …
    expect(Number(c1?.split(' ')[0])).toBeGreaterThan(100)
    // … and comes at the input from its own left side, which is what closes the loop.
    expect(Number(c2?.split(' ')[0])).toBeLessThan(-300)
    expect(d.trim().endsWith('-300 50')).toBe(true)
  })
})

describe('wireMidpoint', () => {
  it('sits on the curve, not beside it', () => {
    const b = { x: 300, y: 200, w: 100, h: 100 }
    const curve = wireCurve(card, b)
    const mid = wireMidpoint(card, b)
    expect(mid.x).toBeCloseTo((curve.from.x + 3 * curve.c1.x + 3 * curve.c2.x + curve.to.x) / 8)
    expect(mid.y).toBeCloseTo((curve.from.y + 3 * curve.c1.y + 3 * curve.c2.y + curve.to.y) / 8)
  })
})
