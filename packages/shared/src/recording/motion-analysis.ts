/**
 * Measured picture change in a recording — the local facts `understand_tool` reasons from.
 *
 * A model looking at a handful of frames guesses where a cut is from what the pictures show; on
 * fast camera moves and designed transitions that guess flips between calls. These numbers are
 * computed from every sampled frame, never asked of a model, so a cut is a measurement rather than
 * an opinion. Only the comparison is here: the page decodes frames and reports per-pair metrics
 * (`RawMotionAnalysis`), this module turns them into classified events.
 *
 * Four kinds of change are told apart by what they do to the picture:
 *
 * - `hard_cut` — one frame-to-frame jump, with strong colour/structure change and quiet neighbours.
 * - `transition` — a change spread over several frames (a dissolve, wipe, match-move): moderate
 *   steps, large cumulative colour drift.
 * - `fast_camera_move` — a lot of pixel motion with the scene's colours and structure continuing
 *   (a whip pan, a dolly through a door): a motion peak, not a cut.
 * - `flash` — brightness spikes and returns to the same picture: not a cut.
 */

export const MOTION_ANALYSIS_DEFAULT_FPS = 5
export const MOTION_ANALYSIS_DEFAULT_MAX_EDGE = 256
export const MOTION_ANALYSIS_DEFAULT_MAX_SAMPLES = 600
export const MOTION_ANALYSIS_DEFAULT_THRESHOLD = 0.3

/** The decoder seam a measurement needs — the same `sampleVideo` both doors hold. */
export interface MotionAnalysisDecoder {
  sampleVideo: (args: {
    path: string
    mode: 'analyze'
    everyMs: number
    maxFrames: number
    maxEdge?: number
    changeThreshold?: number
    fromMs?: number
    toMs?: number
  }) => Promise<{ analysis?: MotionAnalysis }>
}

export interface AnalyzeMotionOptions {
  path: string
  fromMs?: number
  toMs?: number
  fps?: number
  maxEdge?: number
  maxSamples?: number
  threshold?: number
}

/**
 * Measure picture change in a recording — the one entry point both `recording_tool analyze`
 * and `understand_tool` call. Defaults, ranges and the decoder request live here so the two doors
 * cannot drift; callers decide what to do with an empty answer (refuse, or fall back).
 */
export async function analyzeMotion(
  decoder: MotionAnalysisDecoder,
  options: AnalyzeMotionOptions,
): Promise<MotionAnalysis | undefined> {
  const fps = Math.min(10, Math.max(0.1, options.fps ?? MOTION_ANALYSIS_DEFAULT_FPS))
  const reply = await decoder.sampleVideo({
    path: options.path,
    mode: 'analyze',
    everyMs: Math.max(100, Math.round(1000 / fps)),
    maxFrames: Math.max(
      10,
      Math.min(1000, Math.round(options.maxSamples ?? MOTION_ANALYSIS_DEFAULT_MAX_SAMPLES)),
    ),
    maxEdge: Math.max(64, Math.min(1024, Math.round(options.maxEdge ?? MOTION_ANALYSIS_DEFAULT_MAX_EDGE))),
    ...(options.threshold !== undefined ? { changeThreshold: options.threshold } : {}),
    ...(options.fromMs !== undefined ? { fromMs: Math.max(0, Math.round(options.fromMs)) } : {}),
    ...(options.toMs !== undefined ? { toMs: Math.max(0, Math.round(options.toMs)) } : {}),
  })
  return reply.analysis
}

/** One sampled frame, in the recording's own clock. */
export interface MotionSample {
  tMs: number
  /** Mean luma, 0..1 — what tells a flash from a change of scene. */
  brightness: number
}

/** How much the picture changed between two consecutive samples. */
export interface MotionStep {
  fromMs: number
  toMs: number
  dtMs: number
  /** Mean absolute luma difference, 0..1. */
  mad: number
  /** HSV histogram chi-square distance, 0..1. */
  hist: number
  /** Structural similarity of downscaled luma, 0..1. */
  ssim: number
  /** Residual MAD after best shift / unshifted MAD, 0..1 — low means coherent global motion. */
  aligned: number
}

/** What the decoding page answers before classification. */
export interface RawMotionAnalysis {
  durationMs: number
  requestedFps: number
  sampleFps: number
  threshold: number
  /** The sample ceiling widened the interval: the recording was read coarser than asked. */
  truncated: boolean
  samples: MotionSample[]
  steps: MotionStep[]
}

export type MotionEventType = 'hard_cut' | 'transition' | 'fast_camera_move' | 'flash'

export interface MotionSubScores {
  mad: number
  hist: number
  ssim: number
  aligned: number
}

/** One detected moment of picture change. */
export interface MotionEvent {
  /** Where the change is centred, ms on the recording's clock. */
  tMs: number
  type: MotionEventType
  score: number
  confidence: number
  /** Metrics of the strongest step in the event. */
  subScores: MotionSubScores
  /** Start and end of the stretch the change spans, ms. */
  windowMs: [number, number]
  /** True for `hard_cut` / `transition` — an actual cut; false for motion or flash. */
  isCut: boolean
}

export interface MotionAnalysis {
  durationMs: number
  sampleFps: number
  samples: number
  threshold: number
  /** Every reported change, in time order — cuts, fast camera moves and flashes. */
  peaks: MotionEvent[]
  /** Only the real cuts (`hard_cut` / `transition`), in time order. */
  cuts: MotionEvent[]
  note?: string
}

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value))

function round(value: number, digits = 3): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function average(values: number[]): number {
  if (!values.length) return 0
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function median(values: number[]): number {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}

/** How strong a single frame-to-frame change is, 0..1. */
function stepScore(step: MotionStep): number {
  return clamp01(
    0.5 * clamp01(step.mad / 0.25) +
      0.3 * clamp01(step.hist / 0.45) +
      0.2 * clamp01((1 - step.ssim) / 0.6),
  )
}

/** A step worth grouping into an event — above compression noise and the odd blinking pixel. */
function isActive(step: MotionStep): boolean {
  return (
    step.mad >= 0.035 ||
    (step.hist >= 0.12 && step.mad >= 0.02) ||
    (step.ssim <= 0.7 && step.mad >= 0.025)
  )
}

interface RunFacts {
  from: number
  to: number
  steps: MotionStep[]
  startMs: number
  endMs: number
  durationMs: number
  peakStep: MotionStep
  peakScore: number
  peakMad: number
  peakHist: number
  minSsim: number
  meanMad: number
  meanHist: number
  meanAligned: number
  sumHist: number
  maxStepShare: number
}

function factsOfRun(steps: MotionStep[], from: number, to: number): RunFacts {
  const runSteps = steps.slice(from, to + 1)
  const startMs = runSteps[0]!.fromMs
  const endMs = runSteps[runSteps.length - 1]!.toMs
  const scores = runSteps.map(stepScore)
  const peakIndex = scores.reduce((best, score, index) => (score > scores[best]! ? index : best), 0)
  const peakStep = runSteps[peakIndex]!
  const peakScore = scores[peakIndex]!
  const totalScore = scores.reduce((sum, score) => sum + score, 0)
  return {
    from,
    to,
    steps: runSteps,
    startMs,
    endMs,
    durationMs: endMs - startMs,
    peakStep,
    peakScore,
    peakMad: Math.max(...runSteps.map((step) => step.mad)),
    peakHist: Math.max(...runSteps.map((step) => step.hist)),
    minSsim: Math.min(...runSteps.map((step) => step.ssim)),
    meanMad: average(runSteps.map((step) => step.mad)),
    meanHist: average(runSteps.map((step) => step.hist)),
    meanAligned: average(runSteps.map((step) => step.aligned)),
    sumHist: runSteps.reduce((sum, step) => sum + step.hist, 0),
    maxStepShare: peakScore / Math.max(totalScore, 1e-6),
  }
}

function isFlash(raw: RawMotionAnalysis, run: RunFacts): boolean {
  // A flash is one sudden bright frame (or two) that returns to the picture that preceded it.
  const startSample = raw.samples[run.from]
  const endSample = raw.samples[run.to + 1]
  if (!startSample || !endSample) return false
  const dt = median(run.steps.map((step) => step.dtMs))
  if (run.durationMs > Math.max(600, dt * 3)) return false
  const inside = raw.samples.slice(run.from, run.to + 2)
  const peakBrightness = Math.max(...inside.map((sample) => sample.brightness))
  return (
    peakBrightness - Math.max(startSample.brightness, endSample.brightness) >= 0.18 &&
    Math.abs(endSample.brightness - startSample.brightness) <= 0.12
  )
}

function looksLikeMotion(run: RunFacts): boolean {
  // Fast camera movement keeps the scene: colours stay put (low histogram drift), the structure
  // survives, and the change is spread across consecutive frames rather than one discontinuity.
  if (run.peakMad < 0.11) return false
  if (run.peakHist >= 0.34) return false
  const colorsSteady = run.meanHist <= 0.2
  const structureKept =
    run.minSsim >= 0.45 || (run.meanAligned <= 0.55 && run.minSsim >= 0.3)
  return (colorsSteady || run.meanAligned <= 0.55) && structureKept
}

function confidenceOf(type: MotionEventType, run: RunFacts, raw: RawMotionAnalysis): number {
  if (type === 'flash') {
    const startSample = raw.samples[run.from]
    const endSample = raw.samples[run.to + 1]
    const inside = raw.samples.slice(run.from, run.to + 2)
    const base = Math.max(startSample?.brightness ?? 0, endSample?.brightness ?? 0)
    const peak = Math.max(...inside.map((sample) => sample.brightness))
    return round(clamp01(0.5 + 0.5 * clamp01((peak - base) / 0.35)), 2)
  }
  if (type === 'fast_camera_move') {
    const colorMargin = 1 - clamp01(run.meanHist / 0.32)
    const structure = clamp01(run.minSsim / 0.7)
    return round(clamp01(0.4 + 0.3 * colorMargin + 0.3 * structure), 2)
  }
  const sceneStrength = clamp01(
    0.6 * clamp01(run.peakHist / 0.5) + 0.4 * clamp01((1 - run.minSsim) / 0.7),
  )
  if (type === 'hard_cut') {
    const before = raw.steps[run.from - 1]
    const after = raw.steps[run.to + 1]
    const neighbour = Math.max(before ? stepScore(before) : 0, after ? stepScore(after) : 0)
    const isolation = 1 - clamp01(neighbour / Math.max(run.peakScore, 1e-6))
    return round(clamp01(0.45 + 0.3 * isolation + 0.25 * sceneStrength), 2)
  }
  const durationFit = 1 - clamp01(Math.abs(run.durationMs - 500) / 1_000)
  const cumulative = clamp01(run.sumHist / 0.5)
  return round(clamp01(0.4 + 0.3 * durationFit + 0.3 * cumulative), 2)
}

function classifyRun(raw: RawMotionAnalysis, run: RunFacts): MotionEvent | null {
  const dt = median(run.steps.map((step) => step.dtMs))
  let type: MotionEventType
  if (isFlash(raw, run)) {
    type = 'flash'
  } else if (looksLikeMotion(run)) {
    type = 'fast_camera_move'
  } else {
    const sceneChange =
      run.peakHist >= 0.22 ||
      run.sumHist >= 0.34 ||
      (run.peakMad >= 0.13 && run.minSsim <= 0.55)
    const shortEnough = run.durationMs <= Math.max(400, dt * 2.5)
    const isolated = run.steps.length === 1 || (shortEnough && run.maxStepShare >= 0.65)
    if (sceneChange) {
      type = isolated ? 'hard_cut' : 'transition'
    } else if (isolated && run.peakMad >= 0.12 && run.minSsim <= 0.55) {
      type = 'hard_cut'
    } else if (run.peakMad >= 0.08) {
      type = 'fast_camera_move'
    } else {
      return null
    }
  }
  const subScores: MotionSubScores = {
    mad: round(run.peakStep.mad, 3),
    hist: round(run.peakStep.hist, 3),
    ssim: round(run.peakStep.ssim, 3),
    aligned: round(run.peakStep.aligned, 3),
  }
  const isCut = type === 'hard_cut' || type === 'transition'
  // A cut or flash is located on its step; a transition/motion peak on the middle of its run.
  const tMs =
    type === 'transition' || type === 'fast_camera_move'
      ? Math.round((run.startMs + run.endMs) / 2)
      : Math.round((run.peakStep.fromMs + run.peakStep.toMs) / 2)
  return {
    tMs,
    type,
    score: round(run.peakScore, 3),
    confidence: confidenceOf(type, run, raw),
    subScores,
    windowMs: [run.startMs, run.endMs],
    isCut,
  }
}

/**
 * Turn per-pair measurements into classified events.
 *
 * Events whose `score` is below the threshold are left out: the threshold is the reporting floor,
 * not the detection rule — a weak active run still has to look like something to be reported.
 */
export function classifyMotion(raw: RawMotionAnalysis): MotionAnalysis {
  const threshold = Math.min(1, Math.max(0.01, raw.threshold || MOTION_ANALYSIS_DEFAULT_THRESHOLD))
  const steps = raw.steps
  const runs: Array<{ from: number; to: number }> = []
  for (let index = 0; index < steps.length; index += 1) {
    if (!isActive(steps[index]!)) continue
    let end = index
    while (end + 1 < steps.length && isActive(steps[end + 1]!)) end += 1
    runs.push({ from: index, to: end })
    index = end
  }

  const peaks: MotionEvent[] = []
  for (const run of runs) {
    const facts = factsOfRun(steps, run.from, run.to)
    const event = classifyRun(raw, facts)
    if (!event) continue
    if (event.score < threshold) continue
    peaks.push(event)
  }
  peaks.sort((a, b) => a.tMs - b.tMs)

  let note: string | undefined
  if (raw.truncated) {
    note =
      `sampled at ${round(raw.sampleFps, 1)} fps instead of the requested ${round(raw.requestedFps, 1)} fps ` +
      'because the sample ceiling was reached'
  } else if (!steps.length) {
    note = 'too short to compare frames'
  }

  return {
    durationMs: raw.durationMs,
    sampleFps: raw.sampleFps,
    samples: raw.samples.length,
    threshold,
    peaks,
    cuts: peaks.filter((event) => event.isCut),
    ...(note ? { note } : {}),
  }
}

/**
 * Frame times for `understand_tool`, evidence first.
 *
 * The two ends of the window are kept, then moments around every measured cut and motion peak
 * (before / after / on it), then the remaining slots are filled uniformly — or on the asked `fps`
 * grid when the caller named one. Each pick is clamped into the window and kept at least `minGap`
 * apart so one moment does not spend the whole budget twice.
 */
export function planFrameTimes(
  analysis: MotionAnalysis,
  options: { fromMs: number; toMs: number; frameCount: number; fps?: number },
): number[] {
  const { fromMs, toMs, frameCount } = options
  if (frameCount <= 0) return []
  const span = Math.max(0, toMs - fromMs)
  const minGap = Math.min(250, Math.max(15, span / Math.max(1, frameCount * 2)))
  const times: number[] = []
  const add = (rawMs: number): boolean => {
    if (times.length >= frameCount) return false
    const at = Math.round(Math.max(fromMs, Math.min(toMs, rawMs)))
    if (times.some((kept) => Math.abs(kept - at) < minGap)) return false
    times.push(at)
    return true
  }

  if (frameCount === 1) {
    add(fromMs + span / 2)
  } else {
    add(fromMs)
    add(toMs)
  }

  const ordered = [
    ...analysis.cuts.slice().sort((a, b) => b.score - a.score),
    ...analysis.peaks
      .filter((event) => !event.isCut)
      .slice()
      .sort((a, b) => b.score - a.score),
  ]
  for (const event of ordered) {
    if (times.length >= frameCount) break
    for (const offset of [-300, 300, 0]) {
      if (times.length >= frameCount) break
      add(event.tMs + offset)
    }
  }

  const fill = (): void => {
    const remaining = frameCount - times.length
    if (remaining <= 0) return
    if (options.fps !== undefined) {
      const rate = Math.min(10, Math.max(0.1, options.fps))
      const step = 1_000 / rate
      for (let at = fromMs; at <= toMs && times.length < frameCount; at += step) {
        add(at)
      }
    }
    const stillRemaining = frameCount - times.length
    if (stillRemaining > 0) {
      for (let index = 0; index < stillRemaining && times.length < frameCount; index += 1) {
        add(fromMs + (span * (index + 0.5)) / stillRemaining)
      }
    }
  }
  fill()

  return times.sort((a, b) => a - b)
}

const seconds = (ms: number): string => `${(ms / 1000).toFixed(2)}s`

/** The measured facts handed to the model, in front of the question. */
export function describeMotionForPrompt(analysis: MotionAnalysis): string {
  const fps = round(analysis.sampleFps, 1)
  const lines = [`Picture-change measurements (local analysis at ${fps} fps, no model involved):`]
  if (!analysis.peaks.length) {
    lines.push('- No cuts or strong motion peaks detected.')
  } else {
    for (const event of analysis.peaks.slice(0, 20)) {
      const kind = event.isCut ? `${event.type}, a cut` : `${event.type}, not a cut`
      const scores =
        `mad ${event.subScores.mad.toFixed(2)}, hist ${event.subScores.hist.toFixed(2)}, ` +
        `ssim ${event.subScores.ssim.toFixed(2)}, aligned ${event.subScores.aligned.toFixed(2)}`
      lines.push(
        `- ${seconds(event.tMs)}: ${kind}, score ${event.score.toFixed(2)}, confidence ${event.confidence.toFixed(2)}, ` +
          `window ${seconds(event.windowMs[0])}–${seconds(event.windowMs[1])}; ${scores}`,
      )
    }
    if (analysis.peaks.length > 20) {
      lines.push(`- ${analysis.peaks.length - 20} weaker peaks omitted.`)
    }
  }
  const cutTimes = analysis.cuts.length
    ? analysis.cuts.map((event) => seconds(event.tMs)).join(', ')
    : 'none'
  lines.push(
    `Measured cuts: ${cutTimes}. Use these measurements as facts for whether and when a cut happens — ` +
      'a fast camera move is not a cut, and a moment not listed as a cut is not one.',
  )
  if (analysis.note) lines.push(`Note: ${analysis.note}.`)
  return lines.join('\n')
}

/** One-line factual summary for the tool's own footer. */
export function summarizeMotionFacts(analysis: MotionAnalysis): string {
  const fps = round(analysis.sampleFps, 1)
  const parts: string[] = []
  for (const cut of analysis.cuts) {
    parts.push(`${cut.type} cut at ${seconds(cut.tMs)}`)
  }
  const motion = analysis.peaks.filter((event) => !event.isCut)
  for (const peak of motion.slice(0, 4)) {
    parts.push(`${peak.type} at ${seconds(peak.tMs)} (not a cut)`)
  }
  if (motion.length > 4) parts.push(`+${motion.length - 4} more motion peaks`)
  const detail = parts.length ? parts.join('; ') : 'no cuts or strong motion peaks'
  return `picture change measured locally at ${fps} fps: ${detail}${analysis.note ? `; ${analysis.note}` : ''}`
}
