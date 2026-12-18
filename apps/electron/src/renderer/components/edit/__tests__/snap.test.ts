import { describe, expect, test } from 'bun:test'
import { nearestSnap, snapGroupMove, snapInterval } from '../snap'

describe('nearestSnap', () => {
  test('picks the closest line inside the threshold', () => {
    expect(nearestSnap(1.02, [0, 1, 1.05], 0.04)).toBe(1)
  })
  test('returns null when nothing is close enough', () => {
    expect(nearestSnap(2, [0, 1], 0.04)).toBeNull()
  })
})

describe('snapInterval', () => {
  test('snaps the head when it is closer', () => {
    expect(snapInterval(1.02, 2, [1, 3.2], 0.05)).toEqual({ start: 1, guide: 1 })
  })
  test('snaps the tail when it is closer', () => {
    const snapped = snapInterval(1, 2, [3.03], 0.05)
    expect(snapped.start).toBeCloseTo(1.03)
    expect(snapped.guide).toBe(3.03)
  })
})

describe('snapGroupMove', () => {
  test('a companion edge can catch and shifts the whole group', () => {
    const members = [
      { start: 0, duration: 1 },
      { start: 2, duration: 2 },
    ]
    // Drag right by 0.02: second member's tail lands on 4.02→ snaps to 4; head already at 0.02.
    const snapped = snapGroupMove(members, 0.02, [4], 0.05)
    expect(snapped.guide).toBe(4)
    expect(snapped.delta).toBeCloseTo(0)
  })
  test('leaves the delta alone when nothing is near', () => {
    const members = [{ start: 0, duration: 1 }]
    expect(snapGroupMove(members, 0.5, [10], 0.05)).toEqual({ delta: 0.5, guide: null })
  })
})
