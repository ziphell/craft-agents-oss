/**
 * `recording_tool` — read a recording: what it is and the frames inside it.
 *
 * `probe` / `frames` are local read-only primitives, decoded by the browser the app already ships.
 * Changing a file (trim / split / compress / crop / mute / extract-audio) belongs to `video_tool`.
 */

import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readFileSync, unlinkSync } from 'node:fs'
import {
  type BrowserCommandImage,
  type BrowserCommandResult,
  type ToolCommandArgs,
  type ToolCommandContext,
  createCommandRunner,
  durationOption,
  numberOption,
} from './command-cli.ts';
import { frameFileName } from '../recording/sampler-script.ts'
import {
  analyzeMotion,
  MOTION_ANALYSIS_DEFAULT_FPS,
  MOTION_ANALYSIS_DEFAULT_MAX_EDGE,
  MOTION_ANALYSIS_DEFAULT_MAX_SAMPLES,
  type MotionAudioPoint,
} from '../recording/motion-analysis.ts'
import { readWavPcm, sliceWavPcm, type WavPcm } from '../media/mp3.ts'
import { measureLoudness } from '../timeline/loudness.ts'
import { resolveMediaPath } from './media-paths.ts'
import { durationText } from './media-util.ts'
import { understandCapabilities } from '../media/workspace-model.ts'
import { getSessionScopedToolCallbacks } from './session-scoped-tool-callback-registry.ts'
import { understandRouteMenu } from './understand-media.ts'

export { frameFileName }

/**
 * One frame a second, at most 1000 of them.
 *
 * A second rather than a coarser grid because a question is usually about a moment — "at 0:12 the
 * total moved" — which a two-second grid can put between two frames. What it costs is frames, and
 * the ceiling is what bounds that: a recording too long for this many frames is read **more
 * coarsely over the whole of it**, never cut off partway.
 */
const DEFAULT_EVERY_MS = 1_000
const DEFAULT_MAX_FRAMES = 1_000

/** The CBR steps the MP3 encoder accepts; `--bitrate` is refused rather than rounded. */
const MP3_BITRATES = new Set<number>([8, 16, 24, 32, 40, 48, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320])

/**
 * What to say when the frames came out further apart than the interval asked for.
 *
 * The sampler spreads a read over the whole span, widening the step when the ceiling cannot hold
 * the recording at the detail asked for. A read that was widened is worth saying out loud: the
 * moment somebody wanted may now sit between two frames. `null` when the spacing is the one that
 * was asked for; the tolerance is the seek's own rounding, a frame either side of the mark.
 */
function widenedNote(offsets: number[], askedEveryMs: number): string | null {
  // A middle pair rather than the first two, whose gap carries the range's own start.
  if (offsets.length < 3) return null
  const gap = offsets[2]! - offsets[1]!
  if (gap <= askedEveryMs + Math.max(50, askedEveryMs / 10)) return null

  const asDuration = (ms: number): string =>
    ms % 1000 === 0 ? `${ms / 1000}s` : `${(ms / 1000).toFixed(1)}s`
  return (
    `One frame every ${asDuration(gap)} rather than the ${asDuration(askedEveryMs)} asked for: this recording is ` +
    'longer than the ceiling holds at that detail. Raise "--max", or read a window with "--from"/"--to".'
  )
}

export { durationText } from './media-util.ts'

/**
 * `--threshold <0..1>` — how much has to change for `--changes` to keep a frame.
 *
 * Smaller keeps more. **Refused rather than clamped** when it is not a number in range: this is a
 * value whose scale *is* the answer, and quietly turning "0.5x" into the default would reply to a
 * different question than the one that was asked.
 */
function thresholdOption(parts: string[]): number | undefined {
  const at = parts.indexOf('--threshold')
  if (at === -1) return undefined

  const raw = (parts[at + 1] ?? '').trim()
  const value = Number(raw)
  if (!raw.startsWith('--') && Number.isFinite(value) && value > 0 && value <= 1) return value

  throw new Error(
    '--threshold takes a number in (0, 1] — smaller keeps more frames / reports more events. Example: --changes --threshold 0.05',
  )
}

/**
 * A duration that is genuinely optional — `undefined` when the flag is absent, not a default.
 *
 * `durationOption` cannot say the difference, and for `--to` the difference *is* the meaning:
 * absent is "to the end", which no number can express (`0` is the beginning).
 */
function optionalDurationOption(parts: string[], flag: string): number | undefined {
  return parts.includes(flag) ? durationOption(parts, flag, 0) : undefined
}

/** At most this many RMS points on the audio energy timeline (≈0.25s buckets for a 30s clip). */
const AUDIO_TIMELINE_MAX_POINTS = 120

/**
 * The PCM of one window of a recording's soundtrack, cut from the WAV the Chromium audio extractor
 * writes (`understand_tool` uses the same extractor; no external tool is involved).
 */
async function decodedWindowPcm(
  fns: Pick<BrowserCommandContextFns, 'extractAudio'>,
  path: string,
  fromMs: number,
  toMs?: number,
): Promise<WavPcm> {
  const out = join(tmpdir(), `craft-audio-${process.pid}-${Date.now()}.wav`)
  try {
    await fns.extractAudio({ path, out })
    const pcm = readWavPcm(readFileSync(out))
    // A window is cut from the samples rather than with a decoder flag: the extractor always writes
    // the whole soundtrack, and slicing it here costs nothing.
    return fromMs > 0 || toMs !== undefined ? sliceWavPcm(pcm, fromMs, toMs) : pcm
  } finally {
    try {
      unlinkSync(out)
    } catch {
      // A missing temp file is normal when the extractor failed before writing.
    }
  }
}

/**
 * Audio RMS envelope over `[fromMs, toMs]`, best-effort: an unreadable or silent file simply
 * leaves the array empty.
 */
async function audioEnergyTimeline(
  fns: Pick<BrowserCommandContextFns, 'extractAudio'>,
  path: string,
  fromMs: number,
  toMs: number,
): Promise<MotionAudioPoint[]> {
  try {
    const pcm = await decodedWindowPcm(fns, path, fromMs, toMs)
    const channels = pcm.channels
    const frames = channels[0]?.length ?? 0
    if (!channels.length || frames <= 0 || pcm.sampleRate <= 0) return []
    const durationMs = (frames / pcm.sampleRate) * 1000
    const bucketMs = Math.max(100, Math.ceil(durationMs / AUDIO_TIMELINE_MAX_POINTS))
    const step = Math.max(1, Math.round((pcm.sampleRate * bucketMs) / 1000))
    const points: MotionAudioPoint[] = []
    for (let start = 0; start < frames && points.length < AUDIO_TIMELINE_MAX_POINTS; start += step) {
      const end = Math.min(frames, start + step)
      let sum = 0
      let count = 0
      for (const data of channels) {
        for (let i = start; i < end; i += 1) {
          const value = data[i]!
          sum += value * value
          count += 1
        }
      }
      const rms = count ? Math.sqrt(sum / count) : 0
      points.push({
        tMs: Math.round(fromMs + (start / pcm.sampleRate) * 1000),
        rms: Math.round(Math.min(1, rms) * 10000) / 10000,
      })
    }
    return points
  } catch {
    return []
  }
}

type BrowserCommandContextFns = ToolCommandContext['fns']

/**
 * A window bound for `analyze`: recordings can be hours long, so the ten-minute ceiling
 * `durationOption` applies to sampling intervals would truncate the window. Accepts `h` too.
 */
function analyzeWindowOption(parts: string[], flag: string): number | undefined {
  const at = parts.indexOf(flag)
  if (at === -1) return undefined
  const raw = (parts[at + 1] ?? '').trim().toLowerCase()
  const match = /^(\d+(?:\.\d+)?)(ms|s|m|h)?$/.exec(raw)
  if (!match) throw new Error(`${flag} needs a duration like 500ms, 30s, 2m or 1h.`)
  const value = Number(match[1])
  const unit = match[2] ?? 's'
  const ms =
    unit === 'ms'
      ? value
      : unit === 's'
        ? value * 1_000
        : unit === 'm'
          ? value * 60_000
          : value * 3_600_000
  return Math.max(0, Math.round(ms))
}

/** A flag's value, or undefined when the flag is absent or carries no value. */
function stringOption(parts: string[], flag: string): string | undefined {
  const at = parts.indexOf(flag)
  const value = at >= 0 ? parts[at + 1] : undefined
  return value && !value.startsWith('--') ? value : undefined
}

export function getRecordingToolHelp(): string {
  return [
    'recording_tool — read a recording on this machine: what it is and the frames inside it. One command per call.',
    'To change a file (trim / split / compress / crop / mute / extract audio), use video_tool.',
    '',
    'Usage:',
    '  probe <path>',
    '        how long it is, its picture size, and which understand routes the settings offer —',
    '        header only, no frames',
    '  frames <path> [--out <dir>] [--every <dur>] [--changes] [--threshold <r>] [--from <dur>] [--to <dur>] [--first] [--last] [--max-edge <n>] [--max <n>]',
    '        decode frames: the reply without --out, numbered JPEGs with it',
    '  analyze <path> [--from <dur>] [--to <dur>] [--fps <n>] [--max-edge <n>] [--threshold <r>] [--max <n>]',
    '        measure picture change locally and print JSON candidate windows. First-class fields: windowMs,',
    '        peakMs, score, needsVerification, suggestedFollowUp; heuristicType/hintOnly (and hintCuts) are',
    '        hints only, not verdicts — inspect frames to judge a window. No model. The JSON also carries data',
    '        timelines (numbers, no rendered barcode image): colorTimeline [{tMs,r,g,b,brightness}] and',
    '        changeTimeline [{tMs,score,mad,hist,ssim,aligned}] (≤60 buckets each), plus audioEnergyTimeline',
    '        [{tMs,rms}] (≤120 points, best-effort — [] when there is no sound or it cannot be decoded).',
    '  loudness <path> [--from <dur>] [--to <dur>]',
    '        measure the sound itself (ITU-R BS.1770-4 / EBU R128) and print JSON: integratedLufs (gated',
    '        programme loudness), truePeakDbtp (4× oversampled inter-sample peak), samplePeakDbfs,',
    '        maxMomentaryLufs (400 ms), maxShortTermLufs (3 s), loudnessRangeLu (EBU Tech 3342). null',
    '        fields mean silence. a relative path counts from the conversation’s own folder.',
    '',
    'Extracting or removing sound belongs to video_tool (extract-audio / mute).',
    '',
    'One answer about the whole recording is a different door: understand_tool { path, prompt }.',
    'By default it asks the connected model (frames when it can see, or a transcript); a provider',
    'configured for multimodal understanding can also hear the sound. Up to 2 hours.',
    '',
    'For pictures you already hold, compose: `frames` then `call_llm` with the images and their',
    'moments. Speech-to-text is `asr_tool`.',
    '',
    '<path> is the recording; a relative path counts from the conversation’s own folder. An',
    'absolute path is taken as it is. The decoding is',
    "Chromium's — the browser the app already ships (a hidden window on the desktop, the render host",
    "on a hub) — so there is no ffmpeg to install and no window of yours involved. mp4 (H.264),",
    'HEVC reads only where the machine has a hardware decoder for it, and ProRes not at all; a',
    'recording that cannot be read is refused by name instead of half-read.',
    '',
    'The default is a timeline: one frame every 1000 ms, at most 1000 frames. A recording too long',
    'for that many frames is read **more coarsely over the whole of it**, never cut off partway, and',
    'the reply says how far apart the frames came out.',
    '  --every <dur>    how far apart the frames are (500ms, 2s, 1m). Omitted, one second',
    '  --changes        keep only the frames that moved (frame selection — not cut detection; use',
    '                   analyze for cuts)',
    '  --threshold <r>  with --changes: how much has to change to keep a frame; with analyze: the',
    '                   minimum event score to report. A number in (0, 1]. Smaller keeps/reports',
    '                   more. Omitted, the sampler\'s own default.',
    '  --from <dur>     start looking here (12s, 1m30s). Omitted, from the beginning.',
    '  --to <dur>       stop looking here. Omitted, to the end.',
    '  --first          the recording\'s first frame — and with --last, just those two.',
    '  --last           the recording\'s last frame.',
    '  --max-edge <n>   cap the longest edge of each frame, in pixels, aspect kept. Scales down',
    '                   only. "0" — the default — means the recording\'s own size.',
    '  --max <n>        the ceiling on frames. Default 1000; a read that does not fit is widened,',
    '                   not cut short',
    '  --out <dir>      write the frames there as frame-0001.jpg, frame-0002.jpg, … and name the',
    '                   files in the reply. Omitted, nothing is written.',
    '',
    'analyze reads the window (default: the whole recording; --from/--to accept hours as 1h) at 0.5s per',
    'sample (2 fps),',
    'measuring luma difference, HSV histogram distance, structural similarity and global-motion',
    'alignment between each pair of samples. It reports candidate windows: windows, peakMs, score,',
    'needsVerification and suggestedFollowUp are the measured fields. heuristicType/hintOnly and',
    'hintCuts are heuristic hints only (hard_cut / transition / fast_camera_move / flash) and can be',
    'wrong — never final verdicts. For a closer look, e.g. re-inspect a candidate window with',
    'understand_tool from/to at 8–10 fps. The window includes both endpoints (closed), e.g. 0–4s',
    'at 2 fps gives 9 samples — unlike a clip range, which is half-open [from, to).',
    '--fps (0.1–10) sets the analysis rate; the sample ceiling',
    '(--max, default 600, range 10–1000) widens the spacing over long windows and the JSON says so in samplingNote.',
    '',
    'Examples:',
    '  probe demo.mp4',
    '  frames demo.mp4 --first --last --out research/demo',
    '  frames demo.mp4 --out research/demo --every 500ms',
    '  analyze demo.mp4 --from 4s --to 6.5s --fps 8',
    '  loudness interview.wav',
    '  loudness demo.mp4 --from 10s --to 40s',
  ].join('\n')
}

/**
 * One video command, once the command line has been read.
 *
 * An unknown verb gets this door's own `--help` — not a map of the other doors. Such a map is one
 * hand-kept entry per (door, verb) pair, and a stale one misdirects; every door's brief is already
 * in the tool list the model holds.
 */
const runOneCommand = createCommandRunner({
  help: getRecordingToolHelp,
  run: runRecordingCommand,
  unknownCommand: unknownCommandText,
})

/** The refusal a command that is not this door's gets: the verb, and this door's way out. */
function unknownCommandText(cmd: string): string {
  return `Unknown recording_tool command "${cmd}". One command per call — "--help" lists them.`
}

/** What this door answers. Anything else is refused with the sentence above, not thrown. */
const RECORDING_VERBS = new Set(['probe', 'frames', 'analyze', 'loudness'])

/**
 * Run one recording command.
 *
 * **One command per call, no batches.** A recording is probed or decoded in one act, and the reply
 * describes that act — a batch has nothing to combine into.
 */
export async function executeRecordingToolCommand(args: ToolCommandArgs): Promise<BrowserCommandResult> {
  const empty = Array.isArray(args.command) ? args.command.length === 0 : !args.command.trim()
  if (empty) {
    throw new Error('Missing command. Use "--help" to see the recording_tool commands.')
  }

  const first = Array.isArray(args.command)
    ? args.command[0]
    : args.command.trim().match(/"[^"]*"|'[^']*'|\S+/g)?.[0]
  const verb = (first ?? '').replace(/^["']|["']$/g, '').toLowerCase()
  if (!RECORDING_VERBS.has(verb) && verb !== 'help' && verb !== '--help' && verb !== '-h') {
    return { output: `Error: ${unknownCommandText(verb)}`, appendReleaseHint: true }
  }

  return runOneCommand(args)
}

/** Where a recording path is counted from. */
export interface RecordingPathContext {
  sessionId?: string
  workspaceRootPath?: string
  projectId?: string
  sessionWorkingDirectory?: string
}

/**
 * Resolve a recording path.
 *
 * A relative path counts from the conversation's own folder, like the other doors that touch its
 * files. An absolute path is taken as it is: this is a local decoder, and a recording elsewhere on
 * the machine is still a recording.
 */
export function resolveRecordingPath(raw: string, context: RecordingPathContext): string {
  return resolveMediaPath(raw, context)
}

/**
 * Frames out of a recording.
 *
 * Every frame is a picture of the moment `offsetMs` into the recording, and every one of them goes
 * back in the reply: what consumes it is a reader — a model, or the person — and a sample of a
 * sample is how the one moment that mattered gets dropped. `--out` is the only thing that decides
 * whether they are also files.
 */
export async function runRecordingCommand(ctx: ToolCommandContext): Promise<BrowserCommandResult | null> {
  const { fns, parts, cmd } = ctx

  if (!fns) {
    throw new Error(
      'Reading a recording needs a decoder: frames are decoded by Chromium — the desktop app’s ' +
        'hidden window, or a hub’s render host. This host has neither.',
    )
  }

  const resolveInput = (raw: string): string => resolveRecordingPath(raw, ctx)

  if (cmd === 'probe') {
    const path = parts[1]
    if (!path || path.startsWith('--')) {
      throw new Error('Which recording? "probe <path>" — the video to ask about.')
    }

    const result = await fns.sampleVideo({
      path: resolveInput(path),
      probeOnly: true,
      mode: 'timeline',
      everyMs: DEFAULT_EVERY_MS,
      maxFrames: 1,
    })

    const size = result.viewport
      ? `${result.viewport.width}x${result.viewport.height}`
      : 'picture size not reported'
    // Which routes this person can ask for, so the agent chooses instead of guessing `auto`.
    // Read from settings here, in the reply — never in the tool description, which is cached.
    // In the default connected mode the routes depend on this conversation: its model can read
    // frames only when the connection has a vision model.
    const callbacks = ctx.sessionId ? getSessionScopedToolCallbacks(ctx.sessionId) : undefined
    const routes = understandRouteMenu(
      understandCapabilities({
        connected: Boolean(callbacks?.queryFn),
        connectedImages: Boolean(callbacks?.getImageModelFn?.()),
      }),
    )
    return {
      output: [
        `${path} — ${durationText(result.durationMs)} (${result.durationMs} ms), ${size}.`,
        routes.length
          ? `Understand (settings): ${routes.join(', ')}.`
          : 'Understand (settings): none — no multimodal model or ASR model is configured.',
      ].join('\n'),
      appendReleaseHint: false,
    }
  }

  if (cmd === 'frames') {
    const path = parts[1]
    if (!path || path.startsWith('--')) {
      throw new Error('Which recording? "frames <path>" — the video to decode frames out of.')
    }

    const outAt = parts.indexOf('--out')
    const namedOut = outAt >= 0 ? parts[outAt + 1] : undefined
    if (outAt >= 0 && (!namedOut || namedOut.startsWith('--'))) {
      throw new Error('--out needs a directory. Example: frames demo.mp4 --out research/demo')
    }

    // `--to` is the one that has to stay absent when it is absent: "to the end" is not a number.
    const toMs = optionalDurationOption(parts, '--to')

    const result = await fns.sampleVideo({
      path: resolveInput(path),
      out: namedOut ? resolveInput(namedOut) : undefined,
      mode: parts.includes('--changes') ? 'changes' : 'timeline',
      everyMs: durationOption(parts, '--every', DEFAULT_EVERY_MS),
      maxFrames: numberOption(parts, '--max', DEFAULT_MAX_FRAMES, 1, 1000),
      changeThreshold: thresholdOption(parts),
      // `--from 0` and no `--from` mean the same thing, so a plain duration option is enough.
      fromMs: durationOption(parts, '--from', 0),
      ...(toMs !== undefined ? { toMs } : {}),
      first: parts.includes('--first'),
      last: parts.includes('--last'),
      // The frames are for a reader rather than a model by default, so the recording's own size is
      // the answer and `0` — "no scaling" — is what leaving it out means. The sampler's own guard
      // (`maxEdge > 0`) carries the absence; a floor here would turn "no scaling" into 16px.
      maxEdge: numberOption(parts, '--max-edge', 0, 0, 4096),
    })

    const frames = result.frames
    const lines = [
      `Decoded ${frames.length} frame${frames.length === 1 ? '' : 's'} out of ${path} ` +
        `(${durationText(result.durationMs)} long)` +
        (namedOut ? ` into ${namedOut}, as:` : ' — no files written:'),
    ]
    // Every frame's position in the recording, which is the coordinate a reader of a recording can
    // use ("at 0:12 the total moves") — a wall of images with no offsets is a wall of images.
    frames.forEach((frame, index) => {
      lines.push(`  • ${frameFileName(index + 1)}  @ ${frame.offsetMs}ms`)
    })
    if (!parts.includes('--changes')) {
      const widened = widenedNote(
        frames.map((frame) => frame.offsetMs),
        durationOption(parts, '--every', DEFAULT_EVERY_MS),
      )
      if (widened) lines.push(widened)
    }
    if (result.truncated) {
      lines.push('More moments moved here than the ceiling holds, so the later part of the recording was not examined.')
    }
    if (!namedOut) {
      lines.push(
        'Nothing was written to disk — these frames are the reply. Run it again with "--out <dir>" to',
        'keep them as files.',
      )
    }

    // The frames go back with the reply, whether or not they were kept: the files are the record,
    // and a reader looks at pictures rather than a list of paths. Under masking every frame is
    // white-listed first; a frame that cannot be masked is dropped rather than sent as-is.
    const rawImages: BrowserCommandImage[] = frames.map((frame) => ({
      data: Buffer.from(frame.bytes).toString('base64'),
      mimeType: 'image/jpeg' as const,
      sizeBytes: frame.bytes.length,
      ...(frame.path ? { path: frame.path } : {}),
    }))
    let images = rawImages
    const masking = ctx.masking
    if (masking) {
      const kept: BrowserCommandImage[] = []
      let dropped = 0
      for (const image of rawImages) {
        if (!masking.maskImage) {
          dropped += 1
          continue
        }
        try {
          const masked = await masking.maskImage(image.data, image.mimeType)
          kept.push({ ...image, data: masked.data, mimeType: masked.mimeType as BrowserCommandImage['mimeType'] })
        } catch {
          dropped += 1
        }
      }
      images = kept
      if (dropped > 0) {
        lines.push(`${dropped} frame${dropped === 1 ? '' : 's'} could not be masked and ${dropped === 1 ? 'was' : 'were'} not returned.`)
      }
    }

    return { output: lines.join('\n'), appendReleaseHint: false, images }
  }

  if (cmd === 'analyze') {
    const path = parts[1]
    if (!path || path.startsWith('--')) {
      throw new Error('Which recording? "analyze <path>" — the video to measure picture change in.')
    }

    const toMs = analyzeWindowOption(parts, '--to')
    const fromMs = analyzeWindowOption(parts, '--from') ?? 0
    const threshold = thresholdOption(parts)
    const analysis = await analyzeMotion(fns, {
      path: resolveInput(path),
      fps: numberOption(parts, '--fps', MOTION_ANALYSIS_DEFAULT_FPS, 0.1, 10),
      maxSamples: numberOption(parts, '--max', MOTION_ANALYSIS_DEFAULT_MAX_SAMPLES, 10, 1000),
      maxEdge: numberOption(parts, '--max-edge', MOTION_ANALYSIS_DEFAULT_MAX_EDGE, 64, 1024),
      ...(threshold !== undefined ? { threshold } : {}),
      fromMs,
      ...(toMs !== undefined ? { toMs } : {}),
    })
    if (!analysis) {
      throw new Error('This decoder did not return picture-change measurements.')
    }
    // Audio is best-effort and never fails the analysis: no soundtrack → empty timeline.
    analysis.audioEnergyTimeline = await audioEnergyTimeline(
      fns,
      resolveInput(path),
      fromMs,
      toMs ?? analysis.durationMs,
    )
    return { output: JSON.stringify(analysis, null, 2), appendReleaseHint: false }
  }

  if (cmd === 'loudness') {
    const path = parts[1]
    if (!path || path.startsWith('--')) {
      throw new Error('Which recording? "loudness <path>" — the file whose sound to measure.')
    }
    const resolved = resolveInput(path)
    const toMs = analyzeWindowOption(parts, '--to')
    const fromMs = analyzeWindowOption(parts, '--from') ?? 0
    const pcm = await decodedWindowPcm(fns, resolved, fromMs, toMs)
    if (!pcm.channels.length || (pcm.channels[0]?.length ?? 0) === 0) {
      throw new Error(`${path} has no sound to measure.`)
    }
    const report = measureLoudness(pcm.channels, pcm.sampleRate)
    return {
      output: JSON.stringify({ source: resolved, ...report }, null, 2),
      appendReleaseHint: false,
    }
  }

  return null
}
