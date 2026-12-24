/**
 * The recording sampler, as a page script — written once for both hosts.
 *
 * A recording is decoded by Chromium and nothing else: the desktop loads it into a hidden window,
 * a hub into the browser of its render host. What the browser is told to do is identical, so the
 * script that does it lives here rather than in either host — the two would otherwise drift the
 * moment one of them learned a new flag.
 *
 * The script is a single expression that runs to completion: one call rather than a round trip per
 * frame, because each trip would be a chance for the window to be gone.
 */

import {
  classifyMotion,
  MOTION_ANALYSIS_DEFAULT_THRESHOLD,
  type MotionAnalysis,
  type RawMotionAnalysis,
} from './motion-analysis.ts'

/** How much of a frame has to change for `changes` mode to keep it. */
export const VIDEO_CHANGE_THRESHOLD = 0.01

/** How the sampler reads a recording: uniform, movement-only, or measured change. */
export type VideoSampleMode = 'timeline' | 'changes' | 'analyze'

/** JPEG quality for a sampled frame — the same as a live frame. */
const VIDEO_FRAME_QUALITY = 70

/**
 * Cap on how many samples are taken, as a multiple of the frames that can be kept.
 *
 * The slack is for `changes` mode, which has to look at a sample before it can decide to drop it;
 * without it, a recording that never changes would still cost one seek per interval.
 */
const SAMPLE_BUDGET_FACTOR = 4

export interface VideoSampleOptions {
  /**
   * `timeline` samples on an interval; `changes` keeps only what moved; `analyze` samples at
   * `everyMs` (capped by `maxFrames`) and measures picture change instead of returning frames.
   */
  mode: VideoSampleMode
  /** Sampling interval, ms. */
  everyMs: number
  /** Ceiling on frames kept — or on analysed samples in `analyze` mode. */
  maxFrames: number
  /**
   * How much of a frame has to change for `changes` mode to keep it — `(0, 1]`.
   *
   * In `analyze` mode the same option is the reporting floor for an event's score.
   *
   * Smaller keeps more. Defaults to {@link VIDEO_CHANGE_THRESHOLD}, which is what this mode always
   * used before it was a parameter, so omitting it changes nothing.
   */
  changeThreshold?: number
  /** Where to start sampling, ms. Omitted, from the beginning. */
  fromMs?: number
  /**
   * Where to stop, ms. **Omitted means to the end** — the caller cannot name a duration it does not
   * know yet, so "to the end" has to be what not passing this means.
   */
  toMs?: number
  /**
   * The first frame of the recording, and/or the last, **and nothing else**.
   *
   * Not a range: a range is "scan this stretch on an interval", which on a 30s recording with a 2s
   * interval is fifteen frames. These ask for the two ends specifically, so they replace the
   * interval scan rather than being added to it.
   */
  first?: boolean
  last?: boolean
  /**
   * Exact moments to decode, ms — replaces the interval scan.
   *
   * `understand_tool` picks evidence-first moments (around its measured cuts and peaks) and asks
   * for those in one read rather than opening the decoder once per moment.
   */
  timesMs?: number[]
  /** Longest edge of the output, in pixels. Scales down only, aspect preserved. */
  maxEdge?: number
  /**
   * Read the header only: duration and picture size, no frames.
   *
   * `probe` asks a recording what it is before anyone spends a seek on it. The window still opens
   * (Chromium is the only decoder here), but the sampler returns as soon as the metadata is known.
   */
  probeOnly?: boolean
}

/** What the page answers: frames as data URLs, or the error it hit. */
export interface SamplerReply {
  error?: string
  /**
   * What kind of failure it was, when it was not about decoding.
   *
   * `file` is "this recording is not usable as a recording" — it says nothing about its length, or
   * there is nothing in it — and the codec advice below would be wrong for it.
   */
  errorKind?: 'file'
  durationMs?: number
  width?: number
  height?: number
  truncated?: boolean
  frames?: Array<{ offsetMs: number; dataUrl: string }>
  /** Per-pair measurements in `analyze` mode, before classification. */
  motion?: RawMotionAnalysis
}

/** One decoded frame: where it is in the recording, and its JPEG bytes. */
export interface SampledVideoFrame {
  offsetMs: number
  bytes: Uint8Array
}

export interface SampledVideo {
  durationMs: number
  /** The recording's picture size, when the decoder reported one. */
  viewport: { width: number; height: number } | null
  truncated: boolean
  frames: SampledVideoFrame[]
  /** Classified picture-change events, present when the read was in `analyze` mode. */
  analysis?: MotionAnalysis
}

/** `frame-0001.jpg` — index first, so a plain `ls` is already in order. */
export function frameFileName(index: number): string {
  return `frame-${String(index).padStart(4, '0')}.jpg`
}

/**
 * The sampler, as a script for the decoding page.
 *
 * @param url the recording as the page will fetch it — a `file:` URL on both hosts.
 */
export function buildSamplerScript(url: string, options: VideoSampleOptions): string {
  const step = Math.max(options.everyMs, 1)
  const ceilingFrames = Math.max(1, Math.round(options.maxFrames))
  /**
   * How many samples the walk is allowed, which is not the same as how many it keeps.
   *
   * A **timeline** keeps every sample it takes, so the two are the same number, and the span is
   * divided by exactly this — the frames are spread over the whole recording, coarser than the
   * interval asked for when they have to be. A **changes** read is different: it has to *see* a
   * movement before it can keep one, and most samples in a recording like that are ones it skips,
   * so it walks a few times finer than it keeps and still fills its ceiling with the moments that
   * moved.
   */
  const budget = options.mode === 'changes' ? ceilingFrames * SAMPLE_BUDGET_FACTOR : ceilingFrames
  // The comparison it feeds is a ratio, so a caller's value only means something in (0, 1]:
  // one outside that is clamped rather than passed into a test that would never (or always)
  // match. The floor keeps a zero from turning "keep what changed" into "keep all of it".
  const changeThreshold = Math.min(
    1,
    Math.max(
      0.0005,
      options.changeThreshold ??
        (options.mode === 'analyze' ? MOTION_ANALYSIS_DEFAULT_THRESHOLD : VIDEO_CHANGE_THRESHOLD),
    ),
  )
  return `(async () => {
  const probeOnly = ${options.probeOnly ? 'true' : 'false'}
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.style.display = 'none'
  document.body.appendChild(video)

  const failed = new Promise((_, reject) => {
    video.addEventListener('error', () => {
      const code = video.error ? video.error.code : 0
      reject(new Error('this browser cannot decode the recording (media error ' + code + ')'))
    }, { once: true })
  })

  video.src = ${JSON.stringify(url)}
  try {
    await Promise.race([
      new Promise((resolve) => video.addEventListener('loadedmetadata', resolve, { once: true })),
      new Promise((_, reject) => setTimeout(() => reject(new Error('the recording did not load in time')), 30000)),
      failed,
    ])
  } catch (err) {
    return { error: String((err && err.message) || err) }
  }

  const width = video.videoWidth
  const height = video.videoHeight
  // An audio-only file has no picture. A probe reports that as a fact — width/height 0, which
  // decodes to viewport null — while a read that needs frames still refuses.
  if (!probeOnly && (!width || !height)) return { error: 'the recording reports no picture size' }

  // The canvas is what the frames come out at, and it is the only place the output gets smaller:
  // scaling here means the JPEG is encoded small rather than made big and then shrunk. **Only
  // down** — a request for a larger edge than the recording has would be upscaling, which adds
  // bytes and no detail.
  const edge = ${options.maxEdge ?? 0}
  let canvasWidth = width
  let canvasHeight = height
  if (edge > 0 && Math.max(width, height) > edge) {
    const scale = edge / Math.max(width, height)
    canvasWidth = Math.max(2, Math.round(width * scale))
    canvasHeight = Math.max(2, Math.round(height * scale))
  }

  const canvas = document.createElement('canvas')
  canvas.width = canvasWidth
  canvas.height = canvasHeight
  const context = canvas.getContext('2d')

  // How long it is, which is not always something the file says yet. A recording written
  // live by \`MediaRecorder\` has its header written before its length is known, so
  // \`duration\` is \`Infinity\` — measured, see apps/electron/spike/recorder-formats.cjs. An
  // unresolved duration is not a slower sample: as a step size it is \`Infinity\`, and the
  // loop below would then seek to no particular place, doing it over and over. So it is
  // resolved first, by asking to play past the end — the one way to make the browser read
  // the rest of the file — and a recording that still will not say is reported, not guessed
  // at.
  let durationMs = Math.round(video.duration * 1000)
  if (!Number.isFinite(durationMs)) {
    await new Promise((resolve) => {
      const done = () => {
        video.removeEventListener('durationchange', done)
        clearTimeout(timeout)
        resolve(true)
      }
      const timeout = setTimeout(done, 5000)
      video.addEventListener('durationchange', done)
      try {
        video.currentTime = 1e101
      } catch {
        done()
      }
    })
    durationMs = Math.round(video.duration * 1000)
  }
  if (!Number.isFinite(durationMs)) return { error: 'the recording does not say how long it is', errorKind: 'file' }
  if (durationMs <= 0) return { error: 'the recording is empty', errorKind: 'file' }

  // A probe stops here: the length and the picture size are the answer, and no seek is spent.
  if (probeOnly) return { durationMs, width, height, truncated: false, frames: [] }

  const frames = []
  let truncated = false

  // What was asked to be looked at, clamped to the recording. **\`to\` omitted means the end** —
  // see VideoSampleOptions: a caller cannot name a duration it does not know yet.
  const rangeStart = Math.max(0, Math.min(${options.fromMs ?? 0}, durationMs))
  const rangeEnd = Math.max(rangeStart, Math.min(${options.toMs ?? 'durationMs'}, durationMs))

  const seek = (seconds) => new Promise((resolve) => {
    const done = () => { video.removeEventListener('seeked', done); resolve(true) }
    video.addEventListener('seeked', done)
    video.currentTime = Math.min(seconds, Math.max(0, (durationMs - 40) / 1000))
    setTimeout(done, 3000)
  })

  const diff = (a, b) => {
    if (!a || a.length !== b.length) return 1
    let sampled = 0, changed = 0
    for (let i = 0; i < b.length; i += 64) { sampled += 1; if (a[i] !== b[i]) changed += 1 }
    return sampled === 0 ? 0 : changed / sampled
  }

  const keep = () => frames.push({
    offsetMs: Math.round(video.currentTime * 1000),
    dataUrl: canvas.toDataURL('image/jpeg', ${VIDEO_FRAME_QUALITY / 100}),
  })

  // Exact moments: decode exactly these and nothing else. Used when the caller already knows where
  // the interesting frames are (measured cuts and motion peaks).
  const explicitTimes = ${JSON.stringify(Array.isArray(options.timesMs) ? options.timesMs : null)}
  if (explicitTimes && explicitTimes.length) {
    for (const rawMs of explicitTimes) {
      const at = Math.max(rangeStart, Math.min(rangeEnd, Math.round(Number(rawMs) || 0)))
      await seek(at / 1000)
      context.drawImage(video, 0, 0, canvasWidth, canvasHeight)
      keep()
    }
    return { durationMs, width, height, truncated: false, frames }
  }

  // Measure picture change instead of encoding frames. Every sample is reduced to a few numbers —
  // luma, an HSV histogram and a small luma grid — and each consecutive pair is compared locally.
  // The page never classifies; the caller's side does, so the semantics are testable in TypeScript.
  if (${JSON.stringify(options.mode)} === 'analyze') {
    const ceiling = ${ceilingFrames}
    const step = ${step}
    const threshold = ${changeThreshold}
    const span = Math.max(0, rangeEnd - rangeStart)
    const stride = Math.max(step, Math.ceil(span / ceiling) || step)
    const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
    const round4 = (v) => Math.round(v * 10000) / 10000
    const gw = canvasWidth >= canvasHeight ? 32 : Math.max(4, Math.round((32 * canvasWidth) / canvasHeight))
    const gh = canvasWidth >= canvasHeight ? Math.max(4, Math.round((32 * canvasHeight) / canvasWidth)) : 32

    const featuresOf = (pixels) => {
      const total = canvasWidth * canvasHeight
      const gray = new Uint8Array(total)
      let brightSum = 0
      for (let i = 0, p = 0; i < total; i += 1, p += 4) {
        const g = (pixels[p] * 77 + pixels[p + 1] * 150 + pixels[p + 2] * 29) >> 8
        gray[i] = g
        brightSum += g
      }
      const brightness = total ? brightSum / (255 * total) : 0

      const hist = new Float64Array(128)
      let counted = 0
      const pixelStep = total > 40000 ? 2 : 1
      for (let i = 0, p = 0; i < total; i += 1, p += 4) {
        if (i % pixelStep !== 0) continue
        const r = pixels[p] / 255
        const g = pixels[p + 1] / 255
        const b = pixels[p + 2] / 255
        const max = Math.max(r, g, b)
        const min = Math.min(r, g, b)
        const d = max - min
        const s = max === 0 ? 0 : d / max
        const v = max
        let hb = 0
        if (s >= 0.15 && d > 1e-6) {
          let h = 0
          if (max === r) h = ((g - b) / d) % 6
          else if (max === g) h = (b - r) / d + 2
          else h = (r - g) / d + 4
          if (h < 0) h += 6
          hb = Math.floor((h * 8) / 6) % 8
        }
        const sb = Math.min(3, Math.floor(s * 4))
        const vb = Math.min(3, Math.floor(v * 4))
        hist[hb * 16 + sb * 4 + vb] += 1
        counted += 1
      }
      if (counted > 0) for (let i = 0; i < 128; i += 1) hist[i] /= counted

      const luma = new Float32Array(gw * gh)
      const counts = new Float32Array(gw * gh)
      for (let y = 0; y < canvasHeight; y += 1) {
        const gy = Math.min(gh - 1, Math.floor((y * gh) / canvasHeight))
        for (let x = 0; x < canvasWidth; x += 1) {
          const gx = Math.min(gw - 1, Math.floor((x * gw) / canvasWidth))
          const cell = gy * gw + gx
          luma[cell] += gray[y * canvasWidth + x]
          counts[cell] += 1
        }
      }
      for (let i = 0; i < luma.length; i += 1) if (counts[i] > 0) luma[i] /= counts[i]
      return { gray, brightness, hist, luma }
    }

    const madOf = (a, b) => {
      let sum = 0
      for (let i = 0; i < a.length; i += 1) sum += Math.abs(a[i] - b[i])
      return a.length ? clamp01(sum / (a.length * 255)) : 0
    }
    const histDistance = (a, b) => {
      let sum = 0
      for (let i = 0; i < a.length; i += 1) {
        const x = a[i]
        const y = b[i]
        if (x + y > 0) sum += ((x - y) * (x - y)) / (x + y)
      }
      return clamp01(sum * 0.5)
    }
    const ssimOf = (a, b) => {
      const w = Math.min(4, gw, gh)
      const windowStep = Math.max(1, Math.floor(w / 2))
      const C1 = 6.5025
      const C2 = 58.5225
      let total = 0
      let windows = 0
      for (let y = 0; y + w <= gh; y += windowStep) {
        for (let x = 0; x + w <= gw; x += windowStep) {
          let sumA = 0
          let sumB = 0
          let sumAA = 0
          let sumBB = 0
          let sumAB = 0
          for (let dy = 0; dy < w; dy += 1) {
            for (let dx = 0; dx < w; dx += 1) {
              const index = (y + dy) * gw + x + dx
              const va = a[index]
              const vb = b[index]
              sumA += va
              sumB += vb
              sumAA += va * va
              sumBB += vb * vb
              sumAB += va * vb
            }
          }
          const cnt = w * w
          const muA = sumA / cnt
          const muB = sumB / cnt
          const varA = Math.max(0, sumAA / cnt - muA * muA)
          const varB = Math.max(0, sumBB / cnt - muB * muB)
          const cov = sumAB / cnt - muA * muB
          total += ((2 * muA * muB + C1) * (2 * cov + C2)) / ((muA * muA + muB * muB + C1) * (varA + varB + C2))
          windows += 1
        }
      }
      return windows ? clamp01(total / windows) : 1
    }
    const alignedOf = (a, b) => {
      // Compare contrast-normalised luma so an exposure/lighting change while crossing a doorway
      // does not hide the fact that the same geometry moved coherently.
      const normalize = (g) => {
        let mean = 0
        for (let i = 0; i < g.length; i += 1) mean += g[i]
        mean /= Math.max(1, g.length)
        let variance = 0
        for (let i = 0; i < g.length; i += 1) {
          const d = g[i] - mean
          variance += d * d
        }
        const sd = Math.sqrt(variance / Math.max(1, g.length)) || 1
        const out = new Float32Array(g.length)
        for (let i = 0; i < g.length; i += 1) out[i] = (g[i] - mean) / sd
        return out
      }
      const na = normalize(a)
      const nb = normalize(b)
      let rawSum = 0
      for (let i = 0; i < na.length; i += 1) rawSum += Math.abs(na[i] - nb[i])
      const rawMad = rawSum / Math.max(1, na.length)
      if (rawMad < 0.02) return 1
      // Global pan + zoom search: a fast dolly through a doorway changes scale and framing, which a
      // small translation-only search cannot align. A cut or crossfade has no single pan/zoom that
      // maps one frame onto the other, so its residual stays close to rawMad.
      const cx = (gw - 1) / 2
      const cy = (gh - 1) / 2
      const maxShift = Math.max(2, Math.floor(Math.min(gw, gh) / 3))
      const scales = [0.55, 0.65, 0.75, 0.85, 0.95, 1, 1.08, 1.18, 1.3, 1.45, 1.65, 1.9]
      let best = rawMad
      for (const scale of scales) {
        const inv = 1 / scale
        for (let dy = -maxShift; dy <= maxShift; dy += 1) {
          for (let dx = -maxShift; dx <= maxShift; dx += 1) {
            if (scale === 1 && dx === 0 && dy === 0) continue
            let sum = 0
            let n = 0
            for (let y = 0; y < gh; y += 2) {
              const yy = Math.round(cy + (y - cy) * inv + dy)
              if (yy < 0 || yy >= gh) continue
              for (let x = 0; x < gw; x += 2) {
                const xx = Math.round(cx + (x - cx) * inv + dx)
                if (xx < 0 || xx >= gw) continue
                sum += Math.abs(na[yy * gw + xx] - nb[y * gw + x])
                n += 1
              }
            }
            if (n > 0) {
              const mad = sum / n
              if (mad < best) best = mad
            }
          }
        }
        if (best <= rawMad * 0.25) return clamp01(best / rawMad)
      }
      return clamp01(best / rawMad)
    }

    const times = []
    if (stride > step) {
      for (let i = 0; i < ceiling; i += 1) {
        times.push(rangeStart + (span * i) / Math.max(1, ceiling - 1))
      }
    } else {
      for (let t = rangeStart; t <= rangeEnd; t += stride) times.push(t)
      if (times.length && rangeEnd - times[times.length - 1] > Math.max(20, stride * 0.5)) {
        times.push(rangeEnd)
      }
    }

    const samples = []
    const steps = []
    let prev = null
    let prevMs = 0
    for (const at of times) {
      await seek(at / 1000)
      context.drawImage(video, 0, 0, canvasWidth, canvasHeight)
      const pixels = context.getImageData(0, 0, canvasWidth, canvasHeight).data
      const feature = featuresOf(pixels)
      const tMs = Math.round(video.currentTime * 1000)
      samples.push({ tMs, brightness: round4(feature.brightness) })
      if (prev) {
        steps.push({
          fromMs: prevMs,
          toMs: tMs,
          dtMs: Math.max(0, tMs - prevMs),
          mad: round4(madOf(prev.gray, feature.gray)),
          hist: round4(histDistance(prev.hist, feature.hist)),
          ssim: round4(ssimOf(prev.luma, feature.luma)),
          aligned: round4(alignedOf(prev.luma, feature.luma)),
        })
      }
      prev = feature
      prevMs = tMs
    }
    const firstMs = samples.length ? samples[0].tMs : rangeStart
    const lastMs = samples.length ? samples[samples.length - 1].tMs : rangeStart
    const actualFps =
      samples.length > 1 && lastMs > firstMs
        ? (1000 * (samples.length - 1)) / (lastMs - firstMs)
        : 1000 / stride
    const widened = stride > step
    return {
      durationMs,
      width,
      height,
      truncated: widened,
      frames: [],
      motion: {
        durationMs,
        requestedFps: 1000 / step,
        sampleFps: actualFps,
        threshold,
        truncated: widened,
        samples,
        steps,
      },
    }
  }

  // Movement-only selection walks the **whole range** before deciding what to keep: a recording
  // that moves in its first ten seconds must not fill the ceiling and leave the rest unexamined.
  // Candidates are measured first (no JPEG encoding), thinned evenly when there are more changed
  // moments than frames, then only the selected moments are drawn and encoded.
  if (${JSON.stringify(options.mode)} === 'changes') {
    const ceiling = ${ceilingFrames}
    const budget = ${budget}
    const span = Math.max(0, rangeEnd - rangeStart)
    const stride = Math.max(${step}, Math.ceil(span / budget) || ${step})
    let baseline = null
    const changed = []
    for (let t = rangeStart; t <= rangeEnd; t += stride) {
      await seek(t / 1000)
      context.drawImage(video, 0, 0, canvasWidth, canvasHeight)
      const pixels = context.getImageData(0, 0, canvasWidth, canvasHeight).data
      if (baseline && diff(baseline, pixels) < ${changeThreshold}) continue
      baseline = pixels
      changed.push(Math.round(video.currentTime * 1000))
    }
    let selected = changed
    if (changed.length > ceiling) {
      truncated = true
      selected = []
      for (let i = 0; i < ceiling; i += 1) {
        const idx = ceiling === 1 ? 0 : Math.round((i * (changed.length - 1)) / (ceiling - 1))
        const at = changed[idx]
        if (!selected.includes(at)) selected.push(at)
      }
    }
    for (const at of selected) {
      await seek(at / 1000)
      context.drawImage(video, 0, 0, canvasWidth, canvasHeight)
      keep()
    }
    return { durationMs, width, height, truncated, frames }
  }

  // The two ends, and nothing else. These **replace** the interval scan rather than adding to
  // it: "the last frame" is one picture, not fifteen of them plus one.
  if (${options.first ? 'true' : 'false'} || ${options.last ? 'true' : 'false'}) {
    const marks = []
    if (${options.first ? 'true' : 'false'}) marks.push(rangeStart)
    if (${options.last ? 'true' : 'false'}) marks.push(rangeEnd)
    for (const ms of marks) {
      await seek(ms / 1000)
      context.drawImage(video, 0, 0, canvasWidth, canvasHeight)
      keep()
    }
    return { durationMs, width, height, truncated: false, frames }
  }

  // The frames are **spread across the whole span**: at the interval asked for when that fits inside
  // the ceiling, and wider when it does not. A recording too long to hold at that detail is read
  // *coarsely throughout* rather than finely at the start and then abandoned partway — stopping at
  // the ceiling is what this used to do (measured: a ceiling of 3 over a 6s recording gave the
  // first three seconds, and the rest was never opened).
  //
  // Counted over the range being looked at, not over the whole recording — a three-second window
  // out of a long one is not a reason to sample it every step.
  const ceiling = ${ceilingFrames}
  const budget = ${budget}
  const span = Math.max(0, rangeEnd - rangeStart)
  const stride = Math.max(${step}, Math.ceil(span / budget) || ${step})
  for (let t = rangeStart; t <= rangeEnd; t += stride) {
    await seek(t / 1000)
    context.drawImage(video, 0, 0, canvasWidth, canvasHeight)

    // Reached only when there was still range left to look at: a timeline spreads its frames to fit
    // the ceiling, so it arrives at the end of the range rather than at the ceiling.
    if (frames.length >= ceiling) { truncated = t + stride <= rangeEnd; break }
    keep()
  }

  return { durationMs, width, height, truncated, frames }
})()`
}

/**
 * What the page answered, as the value a caller uses.
 *
 * A recording Chromium cannot read is the failure a person is most likely to hit, and it has to
 * name itself — the remedy is converting the file elsewhere — so it is said here rather than
 * discovered as an empty frame list.
 */
export function decodeSamplerReply(raw: SamplerReply | null | undefined): SampledVideo {
  if (raw?.error) {
    const codecAdvice =
      raw.errorKind === 'file'
        ? ''
        : ' Chromium reads mp4 (H.264), webm and most mov files. HEVC reads only where the machine has a hardware decoder for it, and ProRes does not read at all — a file that will not open has to be converted first.'
    throw new Error(`Could not read the recording: ${raw.error}.${codecAdvice}`)
  }

  const frames = (raw?.frames ?? []).map((frame) => ({
    offsetMs: frame.offsetMs,
    bytes: new Uint8Array(Buffer.from(frame.dataUrl.split(',')[1] ?? '', 'base64')),
  }))

  return {
    durationMs: raw?.durationMs ?? 0,
    viewport: raw?.width && raw?.height ? { width: raw.width, height: raw.height } : null,
    truncated: raw?.truncated === true,
    frames,
    ...(raw?.motion ? { analysis: classifyMotion(raw.motion) } : {}),
  }
}
