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
  describeMotionMeasurementsForPrompt,
  isStrongWindow,
  planFrameTimes,
  summarizeMotionCandidatesForUnderstand,
  summarizeMotionFacts,
  summarizeMotionMeasurements,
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
      let values: Partial<MotionStep> = {}
      for (const event of events) {
        if (t > event.fromMs && t <= event.toMs) values = { ...values, ...event.values }
      }
      steps.push({
        fromMs: t - DT,
        toMs: t,
        dtMs: DT,
        mad: 0.006,
        hist: 0.012,
        ssim: 0.985,
        aligned: 0.92,
        ...values,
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

const TRANSITION = { mad: 0.12, hist: 0.32, ssim: 0.5, aligned: 0.85 }
const FAST_MOVE = { mad: 0.26, hist: 0.08, ssim: 0.62, aligned: 0.45 }

function clipAnalysis(): RawMotionAnalysis {
  return series([
    { fromMs: 5_000, toMs: 5_500, values: TRANSITION },
    { fromMs: 11_700, toMs: 12_367, values: FAST_MOVE },
  ])
}

describe('classifyMotion', () => {
  it('reports the 5s transition as a cut candidate and the doorway move as a motion candidate', () => {
    const raw = clipAnalysis()
    expect(raw.steps.length).toBeGreaterThan(100)

    const analysis = classifyMotion(raw)

    expect(analysis.note).toContain('not final cut verdicts')
    expect(analysis.hintCuts).toHaveLength(1)
    const cut = analysis.hintCuts[0]!
    expect(cut.heuristicType).toBe('transition')
    expect(cut.hintOnly).toBe(true)
    expect(cut.needsVerification).toBe(true)
    expect(cut.tMs).toBeGreaterThanOrEqual(4_900)
    expect(cut.tMs).toBeLessThanOrEqual(5_600)
    expect(cut.peakMs).toBeGreaterThanOrEqual(cut.windowMs[0])
    expect(cut.peakMs).toBeLessThanOrEqual(cut.windowMs[1])
    expect(cut.suggestedFollowUp.fps).toBe(10)
    expect(cut.suggestedFollowUp.frames).toBe(12)
    expect(cut.suggestedFollowUp.fromMs).toBeLessThanOrEqual(cut.peakMs)
    expect(cut.suggestedFollowUp.toMs).toBeGreaterThanOrEqual(cut.peakMs)
    expect(cut.windowMs[0]).toBeGreaterThanOrEqual(4_800)
    expect(cut.windowMs[0]).toBeLessThanOrEqual(5_100)
    expect(cut.windowMs[1]).toBeGreaterThanOrEqual(5_200)
    expect(cut.windowMs[1]).toBeLessThanOrEqual(5_600)

    const motion = analysis.peaks.filter((peak) => peak.heuristicType === 'fast_camera_move')
    expect(motion).toHaveLength(1)
    expect(motion[0]!.hintOnly).toBe(true)
    expect(motion[0]!.heuristicType).not.toBe('hard_cut')
    expect(motion[0]!.needsVerification).toBe(true)
    expect(motion[0]!.tMs).toBeGreaterThanOrEqual(11_700)
    expect(motion[0]!.tMs).toBeLessThanOrEqual(12_300)
    expect(analysis.hintCuts.some((event) => Math.abs(event.tMs - motion[0]!.tMs) < 1_000)).toBe(false)
    expect(analysis.peaks).toHaveLength(2)
    expect(analysis.colorTimeline.length).toBeGreaterThan(0)
    expect(analysis.colorTimeline.length).toBeLessThanOrEqual(60)
    expect(analysis.changeTimeline.length).toBeGreaterThan(0)
    expect(analysis.changeTimeline.length).toBeLessThanOrEqual(60)
    expect(analysis.audioEnergyTimeline).toEqual([])

    const block = summarizeMotionCandidatesForUnderstand(analysis)!
    expect(block.preliminary).toBe(true)
    expect(block.needsFollowUp).toBe(true)
    expect(block.motionCandidates).toHaveLength(2)
    expect(block.motionCandidates[0]!.hintOnly).toBe(true)
    expect(block.followUps).toHaveLength(2)
    expect(block.followUps[0]!.fps).toBe(10)
    expect(block.followUps[0]!.frames).toBe(12)
    expect(block.followUps[0]!.fromMs).toBeLessThanOrEqual(cut.peakMs)
    expect(block.followUps[0]!.toMs).toBeGreaterThanOrEqual(cut.peakMs)

    const cutSeconds = `${(cut.tMs / 1000).toFixed(2)}s`
    const prompt = describeMotionForPrompt(analysis)
    expect(prompt).toContain('transition, heuristic cut hint')
    expect(prompt).toContain('fast_camera_move, heuristic motion/flash hint')
    expect(prompt).toContain('hint only, not a verdict')
    expect(prompt).toContain(`Cut-like hints to verify with frames: ${cutSeconds}`)
    expect(summarizeMotionFacts(analysis)).toContain(`transition hint at ${cutSeconds}`)
    expect(summarizeMotionFacts(analysis)).toContain('verify with frames')
  })

  it('calls an isolated strong frame jump a hard_cut hint', () => {
    const raw = series([{ fromMs: 7_000 - DT, toMs: 7_000, values: { mad: 0.22, hist: 0.45, ssim: 0.4, aligned: 0.9 } }])
    const analysis = classifyMotion(raw)
    expect(analysis.hintCuts).toHaveLength(1)
    expect(analysis.hintCuts[0]!.heuristicType).toBe('hard_cut')
    expect(analysis.hintCuts[0]!.hintOnly).toBe(true)
    expect(analysis.hintCuts[0]!.windowMs[1] - analysis.hintCuts[0]!.windowMs[0]).toBe(DT)
    expect(analysis.hintCuts[0]!.tMs).toBeGreaterThanOrEqual(6_500)
    expect(analysis.hintCuts[0]!.tMs).toBeLessThanOrEqual(7_100)
  })

  it('does not call a brightness flash a cut hint', () => {
    const raw = series(
      [{ fromMs: 8_800, toMs: 9_300, values: { mad: 0.25, hist: 0.2, ssim: 0.5, aligned: 0.9 } }],
      { brightness: (tMs) => (tMs > 9_000 && tMs < 9_150 ? 0.95 : 0.4) },
    )
    const analysis = classifyMotion(raw)
    expect(analysis.hintCuts).toHaveLength(0)
    expect(analysis.peaks).toHaveLength(1)
    expect(analysis.peaks[0]!.heuristicType).toBe('flash')
  })

  it('reports nothing on a still recording', () => {
    const analysis = classifyMotion(series())
    expect(analysis.peaks).toEqual([])
    expect(analysis.hintCuts).toEqual([])
    expect(describeMotionForPrompt(analysis)).toContain('No strong motion/change candidates detected.')
    expect(summarizeMotionFacts(analysis)).toContain('no strong change candidates')
    expect(summarizeMotionCandidatesForUnderstand(analysis)).toBeUndefined()
  })

  it('does not let seconds of continuous camera motion turn into one giant transition', () => {
    const raw = series([
      { fromMs: 200, toMs: 15_000, values: { mad: 0.05, hist: 0.06, ssim: 0.88, aligned: 0.82 } },
      { fromMs: 5_000, toMs: 5_500, values: { mad: 0.12, hist: 0.35, ssim: 0.55, aligned: 0.85 } },
      // A fast dolly through a doorway: colours/lighting shift a lot (high hist) and SSIM drops,
      // but the frames still align under one pan/zoom (low aligned).
      { fromMs: 11_700, toMs: 12_367, values: { mad: 0.32, hist: 0.4, ssim: 0.2, aligned: 0.28 } },
    ])

    const analysis = classifyMotion(raw)

    expect(analysis.hintCuts).toHaveLength(1)
    const cut = analysis.hintCuts[0]!
    expect(cut.heuristicType).toBe('transition')
    expect(cut.tMs).toBeGreaterThanOrEqual(4_900)
    expect(cut.tMs).toBeLessThanOrEqual(5_600)
    expect(cut.windowMs[1] - cut.windowMs[0]).toBeLessThanOrEqual(1_500)
    const motion = analysis.peaks.filter((peak) => peak.heuristicType === 'fast_camera_move')
    expect(motion).toHaveLength(1)
    expect(motion[0]!.hintOnly).toBe(true)
    expect(motion[0]!.tMs).toBeGreaterThanOrEqual(11_700)
    expect(motion[0]!.tMs).toBeLessThanOrEqual(12_300)
  })

  it('keeps the reported doorway move as a motion hint even with aligned above 0.55', () => {
    // Real signature from the 11.7s doorway move: high hist, SSIM 0.249, aligned 0.612.
    const raw = series([
      { fromMs: 11_700, toMs: 12_367, values: { mad: 0.195, hist: 0.502, ssim: 0.249, aligned: 0.612 } },
    ])
    const analysis = classifyMotion(raw)
    expect(analysis.hintCuts).toHaveLength(0)
    const motion = analysis.peaks.find((peak) => peak.heuristicType === 'fast_camera_move')
    expect(motion).toBeDefined()
    expect(motion!.hintOnly).toBe(true)
  })

  it('does not let a long slow drift accumulate into a transition hint', () => {
    // 9 steps × hist 0.046 accumulates to ~0.41, which the old cumulative sum treated as a scene
    // change. The mean/peak gate must leave it as motion, not a cut hint.
    const raw = series([
      { fromMs: 2_400, toMs: 3_900, values: { mad: 0.12, hist: 0.046, ssim: 0.4, aligned: 0.85 } },
    ])
    const analysis = classifyMotion(raw)
    expect(analysis.hintCuts).toHaveLength(0)
    expect(analysis.peaks.some((peak) => peak.heuristicType === 'fast_camera_move')).toBe(true)
  })
})

describe('planFrameTimes', () => {
  const analysis = classifyMotion(clipAnalysis())

  it('keeps the window ends and puts evidence frames on the strongest change windows', () => {
    const times = planFrameTimes(analysis, { fromMs: 0, toMs: 30_667, frameCount: 4 })
    expect(times).toHaveLength(4)
    expect(times[0]).toBe(0)
    expect(times[times.length - 1]).toBe(30_667)
    const cutMs = analysis.hintCuts[0]!.tMs
    const motionMs = analysis.peaks.find((event) => event.heuristicType === 'fast_camera_move')!.tMs
    expect(times.some((t) => Math.abs(t - cutMs) < 200)).toBe(true)
    expect(times.some((t) => Math.abs(t - motionMs) < 200)).toBe(true)
  })

  it('gives a 12-frame budget edges and peak for both change windows plus uniform filler', () => {
    const times = planFrameTimes(analysis, { fromMs: 0, toMs: 30_667, frameCount: 12 })
    expect(times).toHaveLength(12)
    for (const event of analysis.peaks) {
      expect(times.some((t) => Math.abs(t - event.tMs) < 160)).toBe(true)
      expect(times.some((t) => Math.abs(t - event.windowMs[0]) < 160)).toBe(true)
      expect(times.some((t) => Math.abs(t - event.windowMs[1]) < 160)).toBe(true)
    }
  })

  it('describes measurements as numbers without claiming a cut verdict, with a per-window rule', () => {
    const text = describeMotionMeasurementsForPrompt(analysis)
    expect(text).toContain('window ')
    expect(text).toContain('aligned 0.85')
    expect(text).toContain('not a cut probability')
    expect(text).toContain('Verification rule')
    expect(text).toContain('Preliminary, unverified:')
    expect(text).toContain('needs verification')
    expect(text).not.toMatch(/[\u4e00-\u9fff]/)
    expect(text).not.toContain('transition, a cut')
    expect(text).not.toContain('fast_camera_move')
    expect(summarizeMotionMeasurements(analysis)).toContain('candidate windows (verify with frames)')
  })

  it('only strong windows trigger candidates, follow-ups and the preliminary rule', () => {
    // Isolated modest change: above the reporting floor, below both strong thresholds
    // (score < 0.60 and hist < 0.30).
    const weak = classifyMotion(
      series([{ fromMs: 7_000 - DT, toMs: 7_000, values: { mad: 0.14, hist: 0.2, ssim: 0.6, aligned: 0.9 } }]),
    )
    expect(weak.peaks.length).toBeGreaterThan(0)
    for (const peak of weak.peaks) expect(isStrongWindow(peak)).toBe(false)
    expect(summarizeMotionCandidatesForUnderstand(weak)).toBeUndefined()
    expect(describeMotionMeasurementsForPrompt(weak)).not.toContain('Verification rule')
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
