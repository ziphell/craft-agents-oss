/**
 * The sampler's step — i.e. what a read actually looks at.
 *
 * The script itself cannot be run here: it is a page, and it needs a `<video>`. What is pinned is
 * the arithmetic that decides the coverage. A timeline divides the span by the ceiling, so its
 * frames **reach the end** of the range, wider apart than the interval asked for when the ceiling
 * cannot hold it at that detail. Stopping at the ceiling instead — fine at the start, nothing after
 * — is what this used to do.
 *
 * Both hosts run this one script: the desktop in a hidden window, a hub in its render host.
 */

import { describe, expect, it } from 'bun:test'
import { buildSamplerScript, decodeSamplerReply, frameFileName, type VideoSampleOptions } from '../sampler-script.ts'

function options(mode: 'timeline' | 'changes', maxFrames: number): VideoSampleOptions {
  return { mode, everyMs: 1_000, maxFrames, changeThreshold: 0.01, fromMs: 0 }
}

describe('the sampler script', () => {
  it('divides the span by the ceiling for a timeline, so the frames reach the end', () => {
    const script = buildSamplerScript('blob:x', options('timeline', 40))

    expect(script).toContain('const ceiling = 40')
    // The whole span over the ceiling — not four times it, which would stop at a quarter of the way.
    expect(script).toContain('const budget = 40')
  })

  it('walks four times finer than it keeps for --changes', () => {
    const script = buildSamplerScript('blob:x', options('changes', 40))

    expect(script).toContain('const budget = 160')
  })

  it('uses the shared sample planner so a timeline reaches the tail and thins to the ceiling', () => {
    const script = buildSamplerScript('blob:x', options('timeline', 40))

    expect(script).toContain('const planned = planMotionSampleTimes(rangeStart, rangeEnd, 1000, ceiling)')
    expect(script).toContain('truncated = planned.widened')
    expect(script).toContain('for (const at of planned.times)')
  })

  it('seeks 1ms inside the media end instead of 40ms early', () => {
    const script = buildSamplerScript('blob:x', options('timeline', 12))

    expect(script).toContain('(durationMs - 1) / 1000')
    expect(script).not.toContain('(durationMs - 40) / 1000')
  })

  it('always considers the tail as a changes candidate when the stride stops short', () => {
    const script = buildSamplerScript('blob:x', options('changes', 4))

    expect(script).toContain('const candidates = []')
    expect(script).toContain('candidates.push(rangeEnd)')
    expect(script).toContain('for (const t of candidates)')
  })

  it('walks the whole span for --changes before thinning moved frames to the ceiling', () => {
    const script = buildSamplerScript('blob:x', options('changes', 4))

    expect(script).toContain('const changed = []')
    expect(script).toContain('changed.push(Math.round(video.currentTime * 1000))')
    expect(script).toContain('if (changed.length > ceiling)')
    expect(script).toContain('for (const at of selected)')
  })

  it('returns the header alone for a probe, before any seek', () => {
    const probe = buildSamplerScript('blob:x', { ...options('timeline', 1), probeOnly: true })
    const read = buildSamplerScript('blob:x', options('timeline', 1))

    // One script stops at the metadata; the other keeps walking the range.
    expect(probe).toContain('const probeOnly = true')
    expect(probe).toContain('if (probeOnly) return { durationMs, width, height, truncated: false, frames: [] }')
    expect(read).toContain('const probeOnly = false')
    // An audio-only file is a fact for a probe (viewport null), and a refusal for a frame read.
    expect(probe).toContain('if (!probeOnly && (!width || !height))')
    expect(read).toContain('if (!probeOnly && (!width || !height))')
  })

  it('names frames so a plain ls is already in order', () => {
    expect(frameFileName(1)).toBe('frame-0001.jpg')
    expect(frameFileName(12)).toBe('frame-0012.jpg')
  })

  it('has an analyze branch that measures rather than encodes frames', () => {
    const script = buildSamplerScript('blob:x', {
      mode: 'analyze',
      everyMs: 167,
      maxFrames: 600,
      maxEdge: 256,
    })

    expect(script).toContain("=== 'analyze'")
    expect(script).toContain('const threshold = 0.3')
    expect(script).toContain('motion: {')
    expect(script).toContain('frames: [],')
  })

  it('decodes exact moments when timesMs is given', () => {
    const script = buildSamplerScript('blob:x', {
      mode: 'timeline',
      everyMs: 1_000,
      maxFrames: 12,
      timesMs: [0, 4_800, 5_400, 30_667],
    })

    expect(script).toContain('const explicitTimes = [0,4800,5400,30667]')
  })

  it('classifies the page measurements into cuts and motion peaks when decoding', () => {
    const sampled = decodeSamplerReply({
      durationMs: 4_000,
      width: 100,
      height: 100,
      truncated: false,
      frames: [],
      motion: {
        durationMs: 4_000,
        requestedFps: 6,
        sampleFps: 6,
        threshold: 0.35,
        truncated: false,
        samples: [
          { tMs: 1_833, brightness: 0.4 },
          { tMs: 2_000, brightness: 0.4 },
          { tMs: 2_167, brightness: 0.4 },
          { tMs: 2_334, brightness: 0.4 },
        ],
        steps: [
          { fromMs: 1_833, toMs: 2_000, dtMs: 167, mad: 0.006, hist: 0.01, ssim: 0.99, aligned: 0.9 },
          { fromMs: 2_000, toMs: 2_167, dtMs: 167, mad: 0.22, hist: 0.45, ssim: 0.4, aligned: 0.9 },
          { fromMs: 2_167, toMs: 2_334, dtMs: 167, mad: 0.006, hist: 0.01, ssim: 0.99, aligned: 0.9 },
        ],
      },
    })

    expect(sampled.frames).toEqual([])
    expect(sampled.analysis?.hintCuts).toHaveLength(1)
    expect(sampled.analysis?.hintCuts[0]!.heuristicType).toBe('hard_cut')
    expect(sampled.analysis?.hintCuts[0]!.hintOnly).toBe(true)
    expect(sampled.analysis?.peaks[0]!.needsVerification).toBe(true)
    expect(sampled.analysis?.peaks[0]!.heuristicType).toBe('hard_cut')
  })
})
