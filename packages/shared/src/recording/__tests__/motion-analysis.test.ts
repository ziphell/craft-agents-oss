/**
 * The local picture-change classifier, pinned against the reported failure modes.
 *
 * The sample clip has one cut near 5.0–5.5s (a designed transition) and a fast camera move through
 * a doorway near 11.7–12.3s that a model (and ffmpeg's scene score) keeps calling a cut. The
 * synthetic metric series below mirror those signatures rather than any one real file: the
 * classifier must report one transition cut and one fast_camera_move motion peak, and never turn a
 * flash or isolated spike into the wrong kind of event.
 */

import { describe, expect, it } from 'bun:test'
import {
  classifyMotion,
  describeMotionForPrompt,
  planFrameTimes,
  summarizeMotionFacts,
  type MotionStep,
  type RawMotionAnalysis,
} from '../motion-analysis.ts'

const FPS = 6
const DT = Math.round(1000 / FPS)

interface Event {
  fromMs: number
  toMs: number
  values: Partial<MotionStep>
}

function series(
  events: Event[] = [],
  options: { durationMs?: number; brightness?: (tMs: number) => number } = {},
): RawMotionAnalysis {
  const durationMs = options.durationMs ?? 30_667
  const samples = []
  const steps: MotionStep[] = []
  for (let t = 0; t <= durationMs; t += DT) {
    samples.push({ tMs: t, brightness: options.brightness ? options.brightness(t) : 0.5 })
    if (t >= DT) {
      const event = events.find((candidate) => t > candidate.fromMs && t <= candidate.toMs)
      steps.push({
        fromMs: t - DT,
        toMs: t,
        dtMs: DT,
        mad: 0.006,
        hist: 0.012,
        ssim: 0.985,
        aligned: 0.92,
        ...(event?.values ?? {}),
      })
    }
  }
  return {
    durationMs,
    requestedFps: FPS,
    sampleFps: FPS,
    threshold: 0.35,
    truncated: false,
    samples,
    steps,
  }
}

const TRANSITION = { mad: 0.1, hist: 0.22, ssim: 0.65, aligned: 0.85 }
const FAST_MOVE = { mad: 0.26, hist: 0.08, ssim: 0.62, aligned: 0.45 }

function clipAnalysis(): RawMotionAnalysis {
  return series([
    { fromMs: 5_000, toMs: 5_500, values: TRANSITION },
    { fromMs: 11_700, toMs: 12_367, values: FAST_MOVE },
  ])
}

describe('classifyMotion', () => {
  it('reports the 5s transition as a cut and the doorway move as a motion peak, not a cut', () => {
    const raw = clipAnalysis()
    expect(raw.steps.length).toBeGreaterThan(100)

    const analysis = classifyMotion(raw)

    expect(analysis.cuts).toHaveLength(1)
    const cut = analysis.cuts[0]!
    expect(cut.type).toBe('transition')
    expect(cut.tMs).toBeGreaterThanOrEqual(4_900)
    expect(cut.tMs).toBeLessThanOrEqual(5_600)
    expect(cut.windowMs[0]).toBeGreaterThanOrEqual(4_800)
    expect(cut.windowMs[0]).toBeLessThanOrEqual(5_100)
    expect(cut.windowMs[1]).toBeGreaterThanOrEqual(5_200)
    expect(cut.windowMs[1]).toBeLessThanOrEqual(5_600)

    const motion = analysis.peaks.filter((peak) => peak.type === 'fast_camera_move')
    expect(motion).toHaveLength(1)
    expect(motion[0]!.isCut).toBe(false)
    expect(motion[0]!.tMs).toBeGreaterThanOrEqual(11_700)
    expect(motion[0]!.tMs).toBeLessThanOrEqual(12_300)
    expect(analysis.cuts.some((event) => Math.abs(event.tMs - motion[0]!.tMs) < 1_000)).toBe(false)
    expect(analysis.peaks).toHaveLength(2)

    const cutSeconds = `${(cut.tMs / 1000).toFixed(2)}s`
    const prompt = describeMotionForPrompt(analysis)
    expect(prompt).toContain('transition, a cut')
    expect(prompt).toContain('fast_camera_move, not a cut')
    expect(prompt).toContain(`Measured cuts: ${cutSeconds}`)
    expect(summarizeMotionFacts(analysis)).toContain(`transition cut at ${cutSeconds}`)
    expect(summarizeMotionFacts(analysis)).toContain('not a cut')
  })

  it('calls an isolated strong frame jump a hard_cut', () => {
    const raw = series([{ fromMs: 7_000 - DT, toMs: 7_000, values: { mad: 0.22, hist: 0.45, ssim: 0.4, aligned: 0.9 } }])
    const analysis = classifyMotion(raw)
    expect(analysis.cuts).toHaveLength(1)
    expect(analysis.cuts[0]!.type).toBe('hard_cut')
    expect(analysis.cuts[0]!.windowMs[1] - analysis.cuts[0]!.windowMs[0]).toBe(DT)
    expect(analysis.cuts[0]!.tMs).toBeGreaterThanOrEqual(6_500)
    expect(analysis.cuts[0]!.tMs).toBeLessThanOrEqual(7_100)
  })

  it('does not call a brightness flash a cut', () => {
    const raw = series(
      [{ fromMs: 8_800, toMs: 9_300, values: { mad: 0.25, hist: 0.2, ssim: 0.5, aligned: 0.9 } }],
      { brightness: (tMs) => (tMs > 9_000 && tMs < 9_150 ? 0.95 : 0.4) },
    )
    const analysis = classifyMotion(raw)
    expect(analysis.cuts).toHaveLength(0)
    expect(analysis.peaks).toHaveLength(1)
    expect(analysis.peaks[0]!.type).toBe('flash')
  })

  it('reports nothing on a still recording', () => {
    const analysis = classifyMotion(series())
    expect(analysis.peaks).toEqual([])
    expect(analysis.cuts).toEqual([])
    expect(describeMotionForPrompt(analysis)).toContain('No cuts or strong motion peaks detected.')
    expect(summarizeMotionFacts(analysis)).toContain('no cuts or strong motion peaks')
  })
})

describe('planFrameTimes', () => {
  const analysis = classifyMotion(clipAnalysis())

  it('keeps the window ends and puts the first evidence frames around the cut', () => {
    const times = planFrameTimes(analysis, { fromMs: 0, toMs: 30_667, frameCount: 4 })
    expect(times).toHaveLength(4)
    expect(times[0]).toBe(0)
    expect(times[times.length - 1]).toBe(30_667)
    // Before and after the measured 5.0–5.5s transition.
    const cutMs = analysis.cuts[0]!.tMs
    expect(times.some((t) => Math.abs(t - (cutMs - 300)) < 120)).toBe(true)
    expect(times.some((t) => Math.abs(t - (cutMs + 300)) < 120)).toBe(true)
  })

  it('fills uniformly and keeps the ends when nothing moved', () => {
    const still = classifyMotion(series())
    const times = planFrameTimes(still, { fromMs: 0, toMs: 30_000, frameCount: 4 })
    expect(times).toHaveLength(4)
    expect(times[0]).toBe(0)
    expect(times[times.length - 1]).toBe(30_000)
    expect(times[1]).toBeGreaterThan(5_000)
    expect(times[2]).toBeGreaterThan(times[1]!)
  })

  it('clamps evidence frames to the window', () => {
    const times = planFrameTimes(analysis, { fromMs: 4_800, toMs: 6_000, frameCount: 4 })
    expect(times.every((t) => t >= 4_800 && t <= 6_000)).toBe(true)
    expect(times[0]).toBe(4_800)
    expect(times[times.length - 1]).toBe(6_000)
  })
})
