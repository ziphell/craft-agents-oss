import { afterAll, describe, expect, test } from 'bun:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadSharp } from '../../masking/sharp-runtime.ts'
import { addClip, emptyDocument, type EditDocument } from '../document.ts'
import { analyzeTimelineMotion, createTimelineMotionMeasurer, planTimelineMotion } from '../analyze.ts'
import type { TimelineSnapshot } from '../snapshot.ts'

const dir = mkdtempSync(join(tmpdir(), 'craft-timeline-analyze-test-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

async function solidImage(name: string, color: { r: number; g: number; b: number }): Promise<string> {
  const sharp = await loadSharp()
  const path = join(dir, name)
  await sharp({ create: { width: 64, height: 64, channels: 4, background: { ...color, alpha: 1 } } })
    .jpeg({ quality: 95 })
    .toFile(path)
  return path
}

describe('timeline motion analysis', () => {
  test('spreads samples over the whole range when the ceiling is smaller than the grid', () => {
    const plan = planTimelineMotion({ durationMs: 30_000, fps: 5, maxSamples: 10 })
    expect(plan.truncated).toBe(true)
    expect(plan.timesMs).toHaveLength(10)
    expect(plan.timesMs[0]).toBe(0)
    expect(plan.timesMs.at(-1)).toBe(30_000)
  })

  test('measures a hard cut from rendered frames without exporting', async () => {
    const red = await solidImage('red.jpg', { r: 230, g: 20, b: 20 })
    const blue = await solidImage('blue.jpg', { r: 20, g: 40, b: 230 })
    const doc: EditDocument = addClip(emptyDocument('cut'), { src: 'assets/a.mp4', duration: 4 })
    const asked: number[] = []
    const render: TimelineSnapshot = async (input) => {
      asked.push(input.at)
      // Reuse a pre-rendered picture as the frame this moment produced.
      const source = input.at < 2 ? red : blue
      const sharp = await loadSharp()
      await sharp(source).toFile(input.outPath)
      return { ok: true, path: input.outPath, width: 64, height: 64 }
    }
    const result = await analyzeTimelineMotion({
      render,
      document: doc,
      fps: 5,
      pathOf: (src) => src,
    })
    expect(result.frames).toBe(21)
    expect(asked[0]).toBe(0)
    expect(result.analysis.hintCuts.length).toBeGreaterThanOrEqual(1)
    expect(result.analysis.hintCuts[0]!.heuristicType).toBe('hard_cut')
    expect(result.analysis.hintCuts[0]!.hintOnly).toBe(true)
    expect(result.analysis.hintCuts[0]!.tMs).toBeGreaterThan(1700)
    expect(result.analysis.hintCuts[0]!.tMs).toBeLessThan(2300)
  })

  test('a measurer with no frame pairs reports too short rather than inventing a cut', () => {
    const measurer = createTimelineMotionMeasurer({
      durationMs: 1_000,
      requestedFps: 5,
      strideMs: 200,
    })
    measurer.addFrame(0, new Uint8Array(64 * 64 * 4), 64, 64)
    const analysis = measurer.result()
    expect(analysis.peaks).toEqual([])
    expect(analysis.samplingNote).toContain('too short')
  })
})
