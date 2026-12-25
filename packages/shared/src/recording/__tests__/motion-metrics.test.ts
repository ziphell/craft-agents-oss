import { describe, expect, it } from 'bun:test'
import { planMotionSampleTimes } from '../motion-metrics.ts'

describe('planMotionSampleTimes', () => {
  it('appends the tail when the step grid stops short of the range end', () => {
    const plan = planMotionSampleTimes(0, 5_500, 200, 500)
    expect(plan.stride).toBe(200)
    expect(plan.times.at(-1)).toBe(5_500)
    expect(plan.times).toHaveLength(29)
  })

  it('does not duplicate the tail when the range is an exact multiple', () => {
    const plan = planMotionSampleTimes(0, 5_000, 200, 500)
    expect(plan.times.at(-1)).toBe(5_000)
    expect(plan.times).toHaveLength(26)
  })

  it('keeps the tail when a short grid plus tail would exceed the ceiling', () => {
    const plan = planMotionSampleTimes(0, 5_500, 1_000, 6)
    expect(plan.times.length).toBeLessThanOrEqual(6)
    expect(plan.times[0]).toBe(0)
    expect(plan.times.at(-1)).toBe(5_500)
    expect(plan.widened).toBe(true)
  })

  it('spreads evenly across the whole range when the ceiling is smaller than the grid', () => {
    const plan = planMotionSampleTimes(0, 30_000, 200, 10)
    expect(plan.stride).toBe(3_000)
    expect(plan.widened).toBe(true)
    expect(plan.times).toHaveLength(10)
    expect(plan.times[0]).toBe(0)
    expect(plan.times.at(-1)).toBe(30_000)
  })
})
