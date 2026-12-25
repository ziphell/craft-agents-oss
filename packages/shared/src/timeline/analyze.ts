/**
 * Measured picture change on a timeline — the same numbers as `recording_tool analyze`, without
 * exporting the cut first.
 *
 * Frames come from the same renderer `snapshot` uses (`TimelineSnapshot`), sampled on the same
 * grid the recording sampler walks, and reduced with the same metrics and classifier. Only the frame
 * source differs: a timeline is a composition of clips and overlays rather than one video file.
 */

import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadSharp } from '../masking/sharp-runtime.ts'
import {
  classifyMotion,
  MOTION_ANALYSIS_DEFAULT_FPS,
  MOTION_ANALYSIS_DEFAULT_MAX_EDGE,
  MOTION_ANALYSIS_DEFAULT_MAX_SAMPLES,
  MOTION_ANALYSIS_DEFAULT_THRESHOLD,
  type MotionAnalysis,
  type MotionSample,
  type MotionStep,
  type RawMotionAnalysis,
} from '../recording/motion-analysis.ts'
import {
  motionAligned,
  motionFeatures,
  motionGridSize,
  motionHistDistance,
  motionMad,
  motionSsim,
  planMotionSampleTimes,
} from '../recording/motion-metrics.ts'
import { durationOf, type EditDocument } from './document.ts'
import type { MotionComponentSource } from './motion-component.ts'
import type { TimelineSnapshot } from './snapshot.ts'

const round4 = (value: number): number => Math.round(value * 10000) / 10000

export interface TimelineMotionPlan {
  timesMs: number[]
  stepMs: number
  strideMs: number
  requestedFps: number
  truncated: boolean
}

/** When to sample a timeline for measurement — same defaults and clamps as `analyzeMotion`. */
export function planTimelineMotion(options: {
  durationMs: number
  fromMs?: number
  toMs?: number
  fps?: number
  maxSamples?: number
}): TimelineMotionPlan {
  const fps = Math.min(10, Math.max(0.1, options.fps ?? MOTION_ANALYSIS_DEFAULT_FPS))
  const stepMs = Math.max(100, Math.round(1000 / fps))
  const maxSamples = Math.max(
    10,
    Math.min(1000, Math.round(options.maxSamples ?? MOTION_ANALYSIS_DEFAULT_MAX_SAMPLES)),
  )
  const durationMs = Math.max(0, Math.round(options.durationMs))
  const rangeStart = Math.max(0, Math.min(Math.round(options.fromMs ?? 0), durationMs))
  const rangeEnd = Math.max(rangeStart, Math.min(Math.round(options.toMs ?? durationMs), durationMs))
  const planned = planMotionSampleTimes(rangeStart, rangeEnd, stepMs, maxSamples)
  return {
    timesMs: planned.times.map((ms) => Math.round(ms)),
    stepMs,
    strideMs: planned.stride,
    requestedFps: 1000 / stepMs,
    truncated: planned.widened,
  }
}

export interface TimelineMotionMeasurerOptions {
  durationMs: number
  requestedFps: number
  strideMs: number
  threshold?: number
  truncated?: boolean
}

export interface TimelineMotionMeasurer {
  addFrame(tMs: number, pixels: Uint8Array | Uint8ClampedArray, width: number, height: number): void
  result(): MotionAnalysis
}

/** Accumulate frame metrics one frame at a time, so a long slice never holds every frame in memory. */
export function createTimelineMotionMeasurer(
  options: TimelineMotionMeasurerOptions,
): TimelineMotionMeasurer {
  const threshold = Math.min(1, Math.max(0.0005, options.threshold ?? MOTION_ANALYSIS_DEFAULT_THRESHOLD))
  const samples: MotionSample[] = []
  const steps: MotionStep[] = []
  let gw = 0
  let gh = 0
  let prev: ReturnType<typeof motionFeatures> | null = null
  let prevMs = 0

  return {
    addFrame(tMs, pixels, width, height) {
      if (gw === 0 || gh === 0) {
        const grid = motionGridSize(width, height)
        gw = grid.gw
        gh = grid.gh
      }
      const feature = motionFeatures(pixels, width, height, gw, gh)
      const at = Math.round(tMs)
      samples.push({ tMs: at, brightness: round4(feature.brightness), rgb: feature.rgb })
      if (prev) {
        steps.push({
          fromMs: prevMs,
          toMs: at,
          dtMs: Math.max(0, at - prevMs),
          mad: round4(motionMad(prev.gray, feature.gray)),
          hist: round4(motionHistDistance(prev.hist, feature.hist)),
          ssim: round4(motionSsim(prev.luma, feature.luma, gw, gh)),
          aligned: round4(motionAligned(prev.luma, feature.luma, gw, gh)),
        })
      }
      prev = feature
      prevMs = at
    },
    result() {
      const firstMs = samples[0]?.tMs ?? 0
      const lastMs = samples[samples.length - 1]?.tMs ?? 0
      const sampleFps =
        samples.length > 1 && lastMs > firstMs
          ? (1000 * (samples.length - 1)) / (lastMs - firstMs)
          : 1000 / options.strideMs
      const raw: RawMotionAnalysis = {
        durationMs: options.durationMs,
        requestedFps: options.requestedFps,
        sampleFps,
        threshold,
        truncated: options.truncated === true,
        samples,
        steps,
      }
      return classifyMotion(raw)
    },
  }
}

export interface DecodedMotionFrame {
  pixels: Uint8Array
  width: number
  height: number
}

/** Decode a rendered JPEG into RGBA pixels for the measurement (lazily loads sharp). */
export async function decodeMotionFrame(path: string): Promise<DecodedMotionFrame> {
  const sharp = await loadSharp()
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return {
    pixels: new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
    width: info.width,
    height: info.height,
  }
}

export interface AnalyzeTimelineMotionInput {
  render: TimelineSnapshot
  document: EditDocument
  fromMs?: number
  toMs?: number
  fps?: number
  maxSamples?: number
  maxEdge?: number
  threshold?: number
  motionComponents?: Record<string, MotionComponentSource>
  fontDirectory?: string
  pathOf: (src: string) => string
}

export interface AnalyzeTimelineMotionResult {
  analysis: MotionAnalysis
  /** Frames that were drawn and measured. */
  frames: number
  /** Draw failures and missing sources, named by moment. */
  warnings: string[]
}

/** Draw a timeline at the measurement grid and classify picture change — no export, no video file. */
export async function analyzeTimelineMotion(
  input: AnalyzeTimelineMotionInput,
): Promise<AnalyzeTimelineMotionResult> {
  const durationMs = Math.max(0, Math.round(durationOf(input.document) * 1000))
  const plan = planTimelineMotion({
    durationMs,
    ...(input.fromMs !== undefined ? { fromMs: input.fromMs } : {}),
    ...(input.toMs !== undefined ? { toMs: input.toMs } : {}),
    ...(input.fps !== undefined ? { fps: input.fps } : {}),
    ...(input.maxSamples !== undefined ? { maxSamples: input.maxSamples } : {}),
  })
  const maxEdge = Math.max(
    64,
    Math.min(1024, Math.round(input.maxEdge ?? MOTION_ANALYSIS_DEFAULT_MAX_EDGE)),
  )
  const measurer = createTimelineMotionMeasurer({
    durationMs,
    requestedFps: plan.requestedFps,
    strideMs: plan.strideMs,
    ...(input.threshold !== undefined ? { threshold: input.threshold } : {}),
    truncated: plan.truncated,
  })
  const warnings: string[] = []
  let frames = 0
  const dir = await mkdtemp(join(tmpdir(), 'craft-timeline-analyze-'))
  try {
    for (const [index, tMs] of plan.timesMs.entries()) {
      const at = tMs / 1000
      const outPath = join(dir, `frame-${String(index + 1).padStart(4, '0')}.jpg`)
      const result = await input.render({
        document: input.document,
        at,
        outPath,
        maxEdge,
        ...(input.motionComponents ? { motionComponents: input.motionComponents } : {}),
        ...(input.fontDirectory ? { fontDirectory: input.fontDirectory } : {}),
        pathOf: input.pathOf,
      })
      if (!result.ok) {
        warnings.push(`frame at ${at.toFixed(2)}s: ${result.message ?? 'could not be drawn'}`)
        continue
      }
      for (const warning of result.warnings ?? []) warnings.push(`${at.toFixed(2)}s: ${warning}`)
      try {
        const decoded = await decodeMotionFrame(result.path ?? outPath)
        measurer.addFrame(tMs, decoded.pixels, decoded.width, decoded.height)
        frames += 1
      } catch (error) {
        warnings.push(
          `frame at ${at.toFixed(2)}s: could not be decoded (${error instanceof Error ? error.message : String(error)})`,
        )
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
  return { analysis: measurer.result(), frames, warnings }
}
