/**
 * Measured picture change in a recording — the local facts `understand_tool` reasons from.
 *
 * A model looking at a handful of frames guesses where a cut is from what the pictures show; on
 * fast camera moves and designed transitions that guess flips between calls. These numbers are
 * computed from every sampled frame, never asked of a model, so change windows are measured rather
 * than guessed. The output is explicitly **candidate windows** — every event carries
 * `needsVerification` and a `suggestedFollowUp`; only checking the frames on a window makes it a
 * final cut verdict. Only the comparison is here: the page decodes frames and reports per-pair
 * metrics (`RawMotionAnalysis`), this module turns them into candidate events.
 *
 * Four kinds of change are told apart as hints by what they do to the picture:
 *
 * - `hard_cut` — one frame-to-frame jump, with strong colour/structure change and quiet neighbours.
 * - `transition` — a change spread over several frames (a dissolve, wipe, match-move): moderate
 *   steps, large cumulative colour drift.
 * - `fast_camera_move` — a lot of pixel motion with the scene's colours and structure continuing
 *   (a whip pan, a dolly through a door): a motion candidate, not a cut.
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
  /** Mean RGB (0..255) when the decoder reports colour. */
  rgb?: [number, number, number]
}

/** Coarse colour signal over time (barcode data, not a picture). */
export interface MotionColorPoint {
  tMs: number
  r: number
  g: number
  b: number
  brightness: number
}

/** Coarse picture-change curve over time. */
export interface MotionChangePoint {
  tMs: number
  score: number
  mad: number
  hist: number
  ssim: number
  aligned: number
}

/** Audio RMS envelope aligned to the recording clock; empty when there is no soundtrack. */
export interface MotionAudioPoint {
  tMs: number
  rms: number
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

/** Top-level wording: every reported window is a measured candidate, never a final cut verdict. */
export const MOTION_CANDIDATE_NOTE =
  'candidates are measured change windows, not final cut verdicts; heuristicType/hintOnly are guesses only; ' +
  'verify each window with frames (e.g. understand_tool from/to at 8-10 fps) before concluding'

/** How a caller re-inspects one candidate window: peak ±0.5s at 10 fps, at most 12 frames. */
export const MOTION_FOLLOWUP_HALF_MS = 500
export const MOTION_FOLLOWUP_FPS = 10
export const MOTION_FOLLOWUP_FRAMES = 12

export interface MotionFollowUp {
  fromMs: number
  toMs: number
  fps: number
  frames: number
}

function followUpFor(peakMs: number, durationMs: number): MotionFollowUp {
  const end = Math.max(0, durationMs)
  const fromMs = Math.max(0, Math.min(end, Math.round(peakMs - MOTION_FOLLOWUP_HALF_MS)))
  const toMs = Math.max(fromMs, Math.min(end, Math.round(peakMs + MOTION_FOLLOWUP_HALF_MS)))
  return { fromMs, toMs, fps: MOTION_FOLLOWUP_FPS, frames: MOTION_FOLLOWUP_FRAMES }
}

/** One detected moment of picture change — a candidate window, not a verdict. */
export interface MotionEvent {
  /** Anchor used for ordering/planning — the strongest step's midpoint, ms. First-class field. */
  tMs: number
  /** Midpoint of the strongest step, ms — locate the moment; `windowMs` is the check window. First-class field. */
  peakMs: number
  /** First-class measured strength, 0..1. */
  score: number
  /** Metrics of the strongest step in the event. */
  subScores: MotionSubScores
  /** Start and end of the stretch the change spans, ms. First-class field. */
  windowMs: [number, number]
  /** Always true: check the frames around `windowMs` before calling this a cut. First-class field. */
  needsVerification: true
  /** Ready-to-use window for a follow-up `understand_tool` call. First-class field. */
  suggestedFollowUp: MotionFollowUp
  /** Heuristic label only — a hint, not a verdict; heuristics can be wrong (e.g. fast motion vs cut). */
  heuristicType: MotionEventType
  /** Always true: `heuristicType` is a hint only, not a verdict. */
  hintOnly: true
  /** Heuristic confidence in `heuristicType` — not a cut probability. */
  confidence: number
}

export interface MotionAnalysis {
  durationMs: number
  sampleFps: number
  samples: number
  threshold: number
  /** Always present: candidates are measured change windows, not final cut verdicts. */
  note: string
  /** Every reported change candidate, in time order. */
  peaks: MotionEvent[]
  /** Cut-like heuristic hints (`heuristicType` hard_cut/transition), in time order — still hints. */
  hintCuts: MotionEvent[]
  /** Coarse colour signal over time (at most 60 buckets) — the data behind a colour barcode. */
  colorTimeline: MotionColorPoint[]
  /** Coarse picture-change curve over time (at most 60 buckets, strongest step per bucket). */
  changeTimeline: MotionChangePoint[]
  /** Audio RMS envelope aligned to the recording clock; empty when unavailable/no audio. */
  audioEnergyTimeline: MotionAudioPoint[]
  /** Why the measurement is coarser than asked / too short, when that happened. */
  samplingNote?: string
}

/** Compact candidate fields returned by `understand_tool` alongside its answer. */
export interface UnderstandMotionCandidate {
  tMs: number
  peakMs: number
  windowMs: [number, number]
  score: number
  hist: number
  needsVerification: true
  suggestedFollowUp: MotionFollowUp
  /** Heuristic hint only — not a verdict. */
  heuristicType: MotionEventType
  hintOnly: true
}

export interface UnderstandMotionCandidates {
  /** True when the answer is a preliminary reading that still needs window checks. */
  preliminary: true
  needsFollowUp: true
  note: string
  motionCandidates: UnderstandMotionCandidate[]
  /** Same shape/units as `suggestedFollowUp` (milliseconds); divide by 1000 for understand from/to seconds. */
  followUps: MotionFollowUp[]
  omittedCandidates?: number
}

/** A window strong enough to require frame verification: high overall score or a large colour shift. */
export const STRONG_SCORE_THRESHOLD = 0.6
export const STRONG_HIST_THRESHOLD = 0.3

export function isStrongWindow(event: MotionEvent): boolean {
  return event.score >= STRONG_SCORE_THRESHOLD || event.subScores.hist >= STRONG_HIST_THRESHOLD
}

/**
 * The structured follow-up block `understand_tool` hands back: strong candidate windows plus one
 * `from/to/fps` call each so the agent can verify every strong window in a second round. Weak
 * windows stay in `analyze`'s `peaks` but neither trigger a preliminary answer nor a follow-up.
 */
export function summarizeMotionCandidatesForUnderstand(
  analysis: MotionAnalysis,
  maxCandidates = 12,
): UnderstandMotionCandidates | undefined {
  const strongPeaks = analysis.peaks.filter(isStrongWindow)
  if (!strongPeaks.length) return undefined
  const ordered = strongPeaks
    .map((event, index) => ({ event, index }))
    .sort((a, b) => b.event.score - a.event.score || a.event.tMs - b.event.tMs || a.index - b.index)
    .slice(0, Math.max(1, maxCandidates))
    .sort((a, b) => a.event.tMs - b.event.tMs || a.index - b.index)
    .map((item) => item.event)
  const motionCandidates: UnderstandMotionCandidate[] = ordered.map((event) => ({
    tMs: event.tMs,
    peakMs: event.peakMs,
    windowMs: event.windowMs,
    score: event.score,
    hist: event.subScores.hist,
    needsVerification: true,
    suggestedFollowUp: event.suggestedFollowUp,
    heuristicType: event.heuristicType,
    hintOnly: true,
  }))
  const followUps: MotionFollowUp[] = ordered.map((event) => ({
    fromMs: Math.round(event.suggestedFollowUp.fromMs),
    toMs: Math.round(event.suggestedFollowUp.toMs),
    fps: event.suggestedFollowUp.fps,
    frames: event.suggestedFollowUp.frames,
  }))
  return {
    preliminary: true,
    needsFollowUp: true,
    note: MOTION_CANDIDATE_NOTE,
    motionCandidates,
    followUps,
    ...(strongPeaks.length > ordered.length ? { omittedCandidates: strongPeaks.length - ordered.length } : {}),
  }
}

/** Heuristic cut-like hint (hard_cut / transition); never a verdict. */
export function isCutHint(event: MotionEvent): boolean {
  return event.heuristicType === 'hard_cut' || event.heuristicType === 'transition'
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
  minAligned: number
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
    minAligned: Math.min(...runSteps.map((step) => step.aligned)),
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
  // Fast camera movement keeps the scene geometrically: the frames align under a global
  // pan/zoom (low alignment residual) even when the view crosses a doorway or lighting change and
  // the histogram moves a lot. A crossfade/morph or a hard cut has no such global alignment.
  if (run.peakMad < 0.06) return false
  const alignedLow = run.meanAligned <= 0.55 && run.minAligned <= 0.45
  if (alignedLow && run.minSsim >= 0.15) return true
  // Multi-step fast motion: a doorway/dolly move can push `aligned` a little above 0.55 when
  // lighting changes, yet the geometry still roughly aligns and several steps share the change
  // (no single dominant replacement step). This is a camera move, not a crossfade.
  if (
    run.steps.length >= 3 &&
    run.meanAligned <= 0.75 &&
    run.minSsim >= 0.12 &&
    run.maxStepShare < 0.6
  ) {
    return true
  }
  if (run.peakMad < 0.11) return false
  const colorsSteady = run.meanHist <= 0.22
  const structureKept = run.minSsim >= 0.45 || (run.meanAligned <= 0.6 && run.minSsim >= 0.25)
  return colorsSteady && structureKept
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
    // A long slow drift accumulates histogram distance across many small steps; a cumulative sum
    // turned 8 steps × 0.046 into a false scene change. Use the per-step peak or mean instead, and
    // only count a gradual mean when the run is spread across steps rather than dominated by one.
    const sceneChange =
      run.peakHist >= 0.22 ||
      (run.meanHist >= 0.12 && run.steps.length >= 2 && run.maxStepShare < 0.65) ||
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
  // Both locating and ordering use the strongest step rather than the middle of a long run, so a
  // cut inside a 1s run is not reported at the run's midpoint. `windowMs` stays for verification.
  const peakMs = Math.round((run.peakStep.fromMs + run.peakStep.toMs) / 2)
  return {
    tMs: peakMs,
    peakMs,
    score: round(run.peakScore, 3),
    confidence: confidenceOf(type, run, raw),
    subScores,
    windowMs: [run.startMs, run.endMs],
    needsVerification: true,
    suggestedFollowUp: followUpFor(peakMs, raw.durationMs),
    heuristicType: type,
    hintOnly: true,
  }
}

const TIMELINE_MAX_POINTS = 60

function buildColorTimeline(samples: MotionSample[]): MotionColorPoint[] {
  if (!samples.length) return []
  const buckets = Math.min(TIMELINE_MAX_POINTS, samples.length)
  const points: MotionColorPoint[] = []
  for (let bucket = 0; bucket < buckets; bucket += 1) {
    const from = Math.floor((bucket * samples.length) / buckets)
    const to = Math.max(from + 1, Math.floor(((bucket + 1) * samples.length) / buckets))
    let tSum = 0
    let rSum = 0
    let gSum = 0
    let bSum = 0
    let brightnessSum = 0
    let count = 0
    for (let i = from; i < to && i < samples.length; i += 1) {
      const sample = samples[i]!
      const gray = Math.round(sample.brightness * 255)
      const rgb = sample.rgb ?? [gray, gray, gray]
      tSum += sample.tMs
      rSum += rgb[0]
      gSum += rgb[1]
      bSum += rgb[2]
      brightnessSum += sample.brightness
      count += 1
    }
    if (!count) continue
    points.push({
      tMs: Math.round(tSum / count),
      r: Math.round(rSum / count),
      g: Math.round(gSum / count),
      b: Math.round(bSum / count),
      brightness: round(brightnessSum / count, 3),
    })
  }
  return points
}

function buildChangeTimeline(steps: MotionStep[]): MotionChangePoint[] {
  if (!steps.length) return []
  const scores = steps.map(stepScore)
  const buckets = Math.min(TIMELINE_MAX_POINTS, steps.length)
  const points: MotionChangePoint[] = []
  for (let bucket = 0; bucket < buckets; bucket += 1) {
    const from = Math.floor((bucket * steps.length) / buckets)
    const to = Math.max(from + 1, Math.floor(((bucket + 1) * steps.length) / buckets))
    let best = from
    let bestScore = scores[from]!
    for (let i = from + 1; i < to && i < steps.length; i += 1) {
      if (scores[i]! > bestScore) {
        best = i
        bestScore = scores[i]!
      }
    }
    const step = steps[best]!
    points.push({
      tMs: Math.round((step.fromMs + step.toMs) / 2),
      score: round(bestScore, 3),
      mad: round(step.mad, 3),
      hist: round(step.hist, 3),
      ssim: round(step.ssim, 3),
      aligned: round(step.aligned, 3),
    })
  }
  return points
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
  const scores = steps.map(stepScore)
  const dtMs = median(steps.map((step) => step.dtMs)) || 200
  const midOf = (step: MotionStep): number => (step.fromMs + step.toMs) / 2

  // Continuous motion (a ride along a train, a moving camera) keeps `isActive` true for seconds.
  // Taking the whole connected active stretch as one run turned a 15s moving shot into one giant
  // "transition" whose midpoint was the middle of the shot instead of the cut. Find local change
  // peaks, then build each event only around its peak and stop at a fraction of the peak score.
  const prominenceWindow = Math.max(3, Math.ceil(1_500 / dtMs))
  const candidates: number[] = []
  for (let index = 0; index < steps.length; index += 1) {
    const score = scores[index]!
    if (!isActive(steps[index]!) || score < 0.2) continue
    if (index > 0 && score < scores[index - 1]!) continue
    if (index + 1 < steps.length && score < scores[index + 1]!) continue
    if (index > 0 && score === scores[index - 1]!) continue
    let plateauEnd = index
    while (plateauEnd + 1 < steps.length && scores[plateauEnd + 1] === score) plateauEnd += 1
    const center = Math.floor((index + plateauEnd) / 2)
    let valley = score
    for (
      let between = Math.max(0, index - prominenceWindow);
      between <= Math.min(steps.length - 1, plateauEnd + prominenceWindow);
      between += 1
    ) {
      if (scores[between]! < valley) valley = scores[between]!
    }
    if (score - valley >= 0.08) candidates.push(center)
    index = plateauEnd
  }

  // One event per change: peaks closer than 0.5s are the same moment (or one transition plateau).
  const minSeparation = Math.max(500, dtMs * 2.5)
  const ordered = [...candidates].sort((a, b) => scores[b]! - scores[a]! || a - b)
  const peakIndices: number[] = []
  for (const index of ordered) {
    if (peakIndices.some((kept) => Math.abs(midOf(steps[kept]!) - midOf(steps[index]!)) < minSeparation)) {
      continue
    }
    peakIndices.push(index)
  }

  const maxHalfSteps = Math.max(1, Math.ceil(700 / dtMs))
  const runs: Array<{ from: number; to: number; peakScore: number }> = []
  for (const peakIndex of peakIndices) {
    const peakScore = scores[peakIndex]!
    const runFloor = Math.max(0.1, peakScore * 0.35)
    let from = peakIndex
    let to = peakIndex
    while (
      from > 0 &&
      peakIndex - from < maxHalfSteps &&
      isActive(steps[from - 1]!) &&
      scores[from - 1]! >= runFloor
    ) {
      from -= 1
    }
    while (
      to + 1 < steps.length &&
      to - peakIndex < maxHalfSteps &&
      isActive(steps[to + 1]!) &&
      scores[to + 1]! >= runFloor
    ) {
      to += 1
    }
    runs.push({ from, to, peakScore })
  }
  runs.sort((a, b) => a.from - b.from)
  const merged: typeof runs = []
  for (const run of runs) {
    const last = merged[merged.length - 1]
    if (last && run.from <= last.to) {
      // Overlapping expansions are the same moment; keep the stronger peak's run.
      if (run.peakScore > last.peakScore) merged[merged.length - 1] = run
      continue
    }
    merged.push(run)
  }

  const peaks: MotionEvent[] = []
  for (const run of merged) {
    const facts = factsOfRun(steps, run.from, run.to)
    const event = classifyRun(raw, facts)
    if (!event) continue
    if (event.score < threshold) continue
    peaks.push(event)
  }
  peaks.sort((a, b) => a.tMs - b.tMs)

  let samplingNote: string | undefined
  if (raw.truncated) {
    samplingNote =
      `sampled at ${round(raw.sampleFps, 1)} fps instead of the requested ${round(raw.requestedFps, 1)} fps ` +
      'because the sample ceiling was reached'
  } else if (!steps.length) {
    samplingNote = 'too short to compare frames'
  }

  return {
    durationMs: raw.durationMs,
    sampleFps: raw.sampleFps,
    samples: raw.samples.length,
    threshold,
    note: MOTION_CANDIDATE_NOTE,
    peaks,
    hintCuts: peaks.filter((event) => isCutHint(event)),
    colorTimeline: buildColorTimeline(raw.samples),
    changeTimeline: buildChangeTimeline(steps),
    audioEnergyTimeline: [],
    ...(samplingNote ? { samplingNote } : {}),
  }
}

/**
 * Frame times for `understand_tool`, evidence first.
 *
 * The two ends of the window are kept, then frames on each strongest change window (start / peak /
 * end) regardless of how the classifier labelled it — candidates are measurements, not cut
 * verdicts. A slice of the budget is reserved for uniform (or asked-`fps`) filler so the rest of
 * the recording still has context. Each pick is clamped into the window and kept at least `minGap`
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

  const reserve = frameCount >= 8 ? Math.max(1, Math.floor(frameCount / 4)) : 0
  const evidenceCap = Math.max(0, frameCount - times.length - reserve)
  const evidenceStart = times.length
  const ordered = analysis.peaks
    .slice()
    .sort((a, b) => b.score - a.score || a.tMs - b.tMs)
    .slice(0, 6)
  // Round-robin: every strong window first gets one frame (its peak), then its edges — so two
  // close candidates do not let one spend the entire budget before the other is looked at.
  for (const pick of [
    (event: MotionEvent) => event.tMs,
    (event: MotionEvent) => event.windowMs[0],
    (event: MotionEvent) => event.windowMs[1],
  ]) {
    for (const event of ordered) {
      if (times.length >= frameCount || times.length - evidenceStart >= evidenceCap) break
      add(pick(event))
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
    // Fill whatever is left by splitting the widest remaining gap: uniform candidates can land too
    // close to evidence frames (and be dropped by `minGap`), so a fixed even grid may fall short.
    while (times.length < frameCount) {
      const sorted = [...times].sort((a, b) => a - b)
      let bestGap = -1
      let bestStart = fromMs
      let bestEnd = toMs
      for (let index = 0; index <= sorted.length; index += 1) {
        const start = index === 0 ? fromMs : sorted[index - 1]!
        const end = index === sorted.length ? toMs : sorted[index]!
        if (end - start > bestGap) {
          bestGap = end - start
          bestStart = start
          bestEnd = end
        }
      }
      const mid = Math.round((bestStart + bestEnd) / 2)
      if (mid <= bestStart || mid >= bestEnd || !add(mid)) break
    }
  }
  fill()

  return times.sort((a, b) => a - b)
}

const seconds = (ms: number): string => `${(ms / 1000).toFixed(2)}s`

/** The measured facts handed to the model, in front of the question. */
export function describeMotionForPrompt(analysis: MotionAnalysis): string {
  const fps = round(analysis.sampleFps, 1)
  const lines = [
    `Picture-change candidates (local analysis at ${fps} fps, no model involved — candidates, not final verdicts):`,
  ]
  if (!analysis.peaks.length) {
    lines.push('- No strong motion/change candidates detected.')
  } else {
    for (const event of analysis.peaks.slice(0, 20)) {
      const kind = isCutHint(event)
        ? `${event.heuristicType}, heuristic cut hint`
        : `${event.heuristicType}, heuristic motion/flash hint`
      const scores =
        `mad ${event.subScores.mad.toFixed(2)}, hist ${event.subScores.hist.toFixed(2)}, ` +
        `ssim ${event.subScores.ssim.toFixed(2)}, aligned ${event.subScores.aligned.toFixed(2)}`
      lines.push(
        `- ${seconds(event.tMs)}: ${kind} (hint only, not a verdict), score ${event.score.toFixed(2)}, ` +
          `confidence ${event.confidence.toFixed(2)}, window ${seconds(event.windowMs[0])}–${seconds(event.windowMs[1])}; ${scores}`,
      )
    }
    if (analysis.peaks.length > 20) {
      lines.push(`- ${analysis.peaks.length - 20} weaker candidates omitted.`)
    }
  }
  const candidateTimes = analysis.hintCuts.length
    ? analysis.hintCuts.map((event) => seconds(event.tMs)).join(', ')
    : 'none'
  lines.push(
    `Cut-like hints to verify with frames: ${candidateTimes}. ${MOTION_CANDIDATE_NOTE}.`,
  )
  if (analysis.samplingNote) lines.push(`Note: ${analysis.samplingNote}.`)
  return lines.join('\n')
}

/** One-line factual summary for the tool's own footer. */
export function summarizeMotionFacts(analysis: MotionAnalysis): string {
  const fps = round(analysis.sampleFps, 1)
  const parts: string[] = []
  for (const cut of analysis.hintCuts) {
    parts.push(`${cut.heuristicType} hint at ${seconds(cut.tMs)} (verify with frames)`)
  }
  const motion = analysis.peaks.filter((event) => !isCutHint(event))
  for (const peak of motion.slice(0, 4)) {
    parts.push(`${peak.heuristicType} hint at ${seconds(peak.tMs)}`)
  }
  if (motion.length > 4) parts.push(`+${motion.length - 4} more motion candidates`)
  const detail = parts.length ? parts.join('; ') : 'no strong change candidates'
  return `picture change measured locally at ${fps} fps: ${detail}${analysis.samplingNote ? `; ${analysis.samplingNote}` : ''}`
}

/**
 * Measurements for the understanding model — numbers only, never a cut verdict.
 *
 * The agent or model judges what the numbers mean; `aligned` in particular is what separates
 * coherent camera motion from content replacement. Heuristic labels are left out on purpose so a
 * guess is not passed off as a measured fact, and a rule makes the model address every strong
 * window (or mark it as needing verification) instead of answering "0 cuts" without checking them.
 */
export function describeMotionMeasurementsForPrompt(analysis: MotionAnalysis): string {
  const fps = round(analysis.sampleFps, 1)
  const lines = [
    `Local picture-change measurements (sampled at ${fps} fps; values only, not a model judgement or a cut label). ` +
      'Timestamps are on the recording clock. Frames were placed around these windows (start, peak, end) ' +
      'plus even or fps filling, so read the frames near a window before judging it.',
  ]
  if (!analysis.peaks.length) {
    lines.push('- No strong change window detected.')
  } else {
    const strongest = analysis.peaks
      .map((event, index) => ({ event, index }))
      .sort((a, b) => b.event.score - a.event.score || a.event.tMs - b.event.tMs || a.index - b.index)
      .slice(0, 8)
      .sort((a, b) => a.event.tMs - b.event.tMs || a.index - b.index)
      .map((item) => item.event)
    for (const event of strongest) {
      const s = event.subScores
      lines.push(
        `- window ${seconds(event.windowMs[0])}–${seconds(event.windowMs[1])} (peak ${seconds(event.peakMs)}): ` +
          `score ${event.score.toFixed(2)}, mad ${s.mad.toFixed(2)}, hist ${s.hist.toFixed(2)}, ` +
          `ssim ${s.ssim.toFixed(2)}, aligned ${s.aligned.toFixed(2)}`,
      )
    }
    if (analysis.peaks.length > strongest.length) {
      lines.push(`- ${analysis.peaks.length - strongest.length} weaker change windows omitted.`)
    }
  }
  lines.push(
    'Metric guide: mad = mean luma difference (higher = more pixels changed); hist = colour-distribution shift; ' +
      'ssim = structural similarity (lower = more structure changed); aligned = residual after the best global ' +
      'pan/zoom alignment divided by the raw difference (low while structure stays = coherent camera motion; ' +
      'near 1 = content mismatch). score combines mad/hist/ssim and is not a cut probability. Combine these ' +
      'numbers with the frames: one sharp replacement step suggests a cut, several blended steps a transition, ' +
      'and frames that still show the same scene under a pan/zoom camera movement.',
  )
  if (analysis.peaks.some(isStrongWindow)) {
    lines.push(
      `Verification rule: a strong window has score >= ${STRONG_SCORE_THRESHOLD.toFixed(2)} or hist >= ${STRONG_HIST_THRESHOLD.toFixed(2)}. ` +
        'For every strong window listed above, either classify it from the frames around it (cut, transition, or camera movement) ' +
        'or list it under "needs verification"; never answer "no cuts" or give a final cut count without addressing each strong ' +
        'window individually. Whenever any strong window is listed, begin your answer with "Preliminary, unverified:" and present ' +
        'any cut count as preliminary, not final; when these frames cannot settle a window, say so and defer it to a follow-up ' +
        'call on that window with from/to.',
    )
  }
  if (analysis.samplingNote) lines.push(`Note: ${analysis.samplingNote}.`)
  return lines.join('\n')
}

/** One-line measurement summary for `understand_tool`'s footer. */
export function summarizeMotionMeasurements(analysis: MotionAnalysis): string {
  const fps = round(analysis.sampleFps, 1)
  const strongest = analysis.peaks
    .map((event, index) => ({ event, index }))
    .sort((a, b) => b.event.score - a.event.score || a.event.tMs - b.event.tMs || a.index - b.index)
    .slice(0, 3)
    .sort((a, b) => a.event.tMs - b.event.tMs || a.index - b.index)
    .map((item) => item.event)
  if (!strongest.length) {
    return `local picture-change measurement at ${fps} fps: no strong change window`
  }
  const windows = strongest
    .map((event) => `${seconds(event.windowMs[0])}–${seconds(event.windowMs[1])} (score ${event.score.toFixed(2)})`)
    .join(', ')
  return (
    `local picture-change measurement at ${fps} fps: candidate windows (verify with frames) ${windows}` +
    `${analysis.samplingNote ? `; ${analysis.samplingNote}` : ''}`
  )
}
