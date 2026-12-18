import { describe, expect, test } from 'bun:test'
import { NO_GUIDES, resizeBox, snapBox, snapResizeBox } from '../geometry'

const frameTargets = { x: [0, 0.5, 1], y: [0, 0.5, 1] }

describe('resizeBox', () => {
  test('move clamps the whole box inside the frame', () => {
    const box = { x: 0.6, y: 0.7, w: 0.3, h: 0.2 }
    const moved = resizeBox('move', box, 0.5, 0.5)
    expect(moved.x + moved.w).toBeLessThanOrEqual(1)
    expect(moved.y + moved.h).toBeLessThanOrEqual(1)
    expect(moved.x).toBeCloseTo(0.7)
    expect(moved.y).toBeCloseTo(0.8)
  })
})

describe('snapBox', () => {
  test('snaps an edge to the frame centre and reports the guide', () => {
    const box = { x: 0.44, y: 0.1, w: 0.1, h: 0.1 }
    const snapped = snapBox(box, frameTargets, 0.03, 0.03)
    expect(snapped.box.x + snapped.box.w / 2).toBeCloseTo(0.5)
    expect(snapped.guides.x).toEqual([0.5])
  })
  test('leaves the box alone when no line is close', () => {
    const box = { x: 0.3, y: 0.3, w: 0.1, h: 0.1 }
    const snapped = snapBox(box, frameTargets, 0.01, 0.01)
    expect(snapped.box).toEqual(box)
    expect(snapped.guides).toEqual(NO_GUIDES)
  })
  test('keeps the snapped box inside the frame', () => {
    const box = { x: 0.2, y: 0.2, w: 0.6, h: 0.6 }
    const snapped = snapBox(box, { x: [1], y: [] }, 0.2, 0.2)
    expect(snapped.box.x + snapped.box.w).toBeLessThanOrEqual(1 + 1e-9)
    expect(snapped.box.x).toBeGreaterThanOrEqual(0)
  })
})

describe('snapResizeBox', () => {
  test('free resize snaps the dragged edge to a neighbour', () => {
    const box = { x: 0.2, y: 0.2, w: 0.5, h: 0.3 }
    const snapped = snapResizeBox(box, 'e', undefined, { x: [0.72], y: [] }, 0.03, 0.03)
    expect(snapped.box.x).toBeCloseTo(0.2)
    expect(snapped.box.w).toBeCloseTo(0.52)
    expect(snapped.guides.x).toEqual([0.72])
  })
  test('free resize refuses a snap that would shrink past the minimum', () => {
    const box = { x: 0.4, y: 0.2, w: 0.05, h: 0.3 }
    const snapped = snapResizeBox(box, 'w', undefined, { x: [0.44], y: [] }, 0.05, 0.03)
    expect(snapped.box).toEqual(box)
    expect(snapped.guides).toEqual(NO_GUIDES)
  })
  test('aspect-locked edge snap keeps the source shape', () => {
    const box = { x: 0.2, y: 0.2, w: 0.4, h: 0.2 }
    const snapped = snapResizeBox(box, 'e', 2, { x: [0.62], y: [] }, 0.03, 0.03)
    expect(snapped.box.w).toBeCloseTo(0.42)
    expect(snapped.box.h).toBeCloseTo(0.21)
    expect(snapped.box.y).toBeCloseTo(0.2)
    expect(snapped.guides.x).toEqual([0.62])
  })
  test('aspect-locked snap is dropped when the locked box would leave the frame', () => {
    const box = { x: 0.2, y: 0.6, w: 0.3, h: 0.3 }
    const snapped = snapResizeBox(box, 'e', 1, { x: [0.65], y: [] }, 0.2, 0.2)
    expect(snapped.box).toEqual(box)
    expect(snapped.guides).toEqual(NO_GUIDES)
  })
  test('aspect-locked corners snap on the closer axis and keep the shape', () => {
    const box = { x: 0.2, y: 0.2, w: 0.4, h: 0.2 }
    const snapped = snapResizeBox(box, 'se', 2, { x: [0.63], y: [0.41] }, 0.05, 0.05)
    expect(snapped.box.w).toBeCloseTo(0.42)
    expect(snapped.box.h).toBeCloseTo(0.21)
    expect(snapped.box.y).toBeCloseTo(0.2)
    expect(snapped.guides.y).toEqual([0.41])
    expect(snapped.guides.x).toEqual([])
  })
  test('aspect-locked corners fall back to the other axis when the closer snap would leave the frame', () => {
    const box = { x: 0.2, y: 0.8, w: 0.4, h: 0.2 }
    const snapped = snapResizeBox(box, 'se', 2, { x: [0.62], y: [0.975] }, 0.05, 0.05)
    expect(snapped.box.w).toBeCloseTo(0.35)
    expect(snapped.box.h).toBeCloseTo(0.175)
    expect(snapped.box.y + snapped.box.h).toBeLessThanOrEqual(1 + 1e-9)
    expect(snapped.guides.y).toEqual([0.975])
  })
})
