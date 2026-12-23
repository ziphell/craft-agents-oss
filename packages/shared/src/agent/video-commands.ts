/**
 * `video_tool` — single-file media transforms beside `recording_tool` (look/analyse).
 *
 * `recording_tool` reads what a file is (probe/frames); this door changes it:
 * trim / split / compress / crop / mute / extract-audio. Lossless paths use MediaBunny in plain
 * Node (remuxRecording), picture transforms reuse the timeline export host (WebCodecs). No ffmpeg.
 */

import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, extname, join, resolve } from 'node:path'
import {
  type BrowserCommandResult,
  type ToolCommandArgs,
  type ToolCommandContext,
  createCommandRunner,
  formatBytes,
  normalizeCommandArg,
} from './command-cli.ts'
import { resolveMediaPath, type MediaPathContext } from './media-paths.ts'
import { durationText } from './media-util.ts'
import { codecLabel, remuxRecording, VIDEO_CONTAINER_EXTENSIONS } from '../recording/remux.ts'
import { probeTimelineSources } from '../timeline/probe-node.ts'
import { timelineExportHost, type ExportContainer } from '../timeline/export-host.ts'
import { emptyDocument, type EditClip, type EditDocument } from '../timeline/document.ts'
import {
  resolveExportSettings,
  type ExportSettings,
  type ExportQuality,
} from '../timeline/export-presets.ts'
import { encodeWavFileToMp3, type Mp3Bitrate } from '../media/mp3.ts'

const MP3_BITRATES = new Set<number>([8, 16, 24, 32, 40, 48, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320])
const RENDER_TIMEOUT_MS = 30 * 60 * 1000
const VIDEO_TRANSFORM_VERBS = new Set([
  'probe',
  'trim',
  'split',
  'compress',
  'crop',
  'mute',
  'extract-audio',
  'extract_audio',
  'strip-audio',
  'strip_audio',
])

export function getVideoToolHelp(): string {
  return [
    'video_tool — change one media file: trim, split, compress, crop, mute, extract audio. One command per call.',
    'recording_tool looks at a file (probe/frames); this door changes it. No ffmpeg; outputs are always a new file.',
    '',
    'Usage:',
    '  probe <path>',
    '        duration, picture size, fps/codec and whether it has sound (alias of recording_tool probe)',
    '  trim <path> --from <dur> [--to <dur>] --out <file> [--reencode] [--width n] [--height n] [--fps n] [--bitrate kbps] [--quality low|medium|high|very-high] [--container mp4|webm]',
    '        cut a time range. Lossless packet copy by default (fast, keeps audio); --reencode (or any',
    '        size/bitrate/quality option) re-encodes with WebCodecs',
    '  split <path> --at <t[,t...]> --out <dir>',
    '        lossless cut at time points (seconds, or with s/ms) into segment-01.mp4, segment-02.mp4 …',
    '  compress <path> --out <file> [--width n] [--height n] [--fps n] [--bitrate kbps] [--quality tier] [--container mp4|webm]',
    '        re-encode the whole file; one side keeps the source aspect',
    '  crop <path> --w n --h n --out <file> [--x n] [--y n] [--width n] [--height n] [--quality tier] [--bitrate kbps] [--container mp4|webm]',
    '        crop a pixel rectangle from the source frame; output defaults to the cropped size',
    '  mute <path> --out <file>',
    '        remove the sound losslessly (copy the picture untouched; no re-encode)',
    '  extract-audio <path> --out <file> [--copy] [--format wav|mp3] [--bitrate kbps]',
    '        write the soundtrack: 16 kHz mono WAV (default) or MP3; --copy keeps the original audio stream',
    '        untouched into the container named by --out (.m4a/.mp3/.ogg …)',
    '',
    'Time values: 2s, 500ms, 1m (a bare number is seconds). <path> is relative to the conversation folder',
    'or absolute. Compress/crop/re-encode need the host renderer (same one timeline export uses).',
  ].join('\n')
}

function unknownVideoCommandText(cmd: string): string {
  return `Unknown video_tool command "${cmd}". One command per call — "--help" lists them.`
}

const runOneCommand = createCommandRunner({
  help: getVideoToolHelp,
  run: runVideoCommand,
  unknownCommand: unknownVideoCommandText,
})

export async function executeVideoToolCommand(args: ToolCommandArgs): Promise<BrowserCommandResult> {
  const command = normalizeCommandArg(args.command)
  const empty = Array.isArray(command) ? command.length === 0 : !command.trim()
  if (empty) throw new Error('Missing command. Use "--help" to see the video_tool commands.')
  const first = Array.isArray(command)
    ? command[0]
    : command.trim().match(/"[^"]*"|'[^']*'|\S+/g)?.[0]
  const verb = (first ?? '').replace(/^["']|["']$/g, '').toLowerCase()
  if (!VIDEO_TRANSFORM_VERBS.has(verb) && verb !== 'help' && verb !== '--help' && verb !== '-h') {
    return { output: `Error: ${unknownVideoCommandText(verb)}`, appendReleaseHint: true }
  }
  return runOneCommand(args)
}

function valueAfter(parts: string[], flag: string): string | undefined {
  const at = parts.indexOf(flag)
  if (at < 0) return undefined
  const value = parts[at + 1]
  return value !== undefined && !value.startsWith('--') ? value : undefined
}

function requiredValue(parts: string[], flag: string, message: string): string {
  const value = valueAfter(parts, flag)
  if (!value) throw new Error(message)
  return value
}

function hasRenderFlags(parts: string[]): boolean {
  return ['--width', '--height', '--fps', '--bitrate', '--quality', '--container'].some((flag) =>
    parts.includes(flag),
  )
}

function numberFlag(parts: string[], flag: string): number | undefined {
  const raw = valueAfter(parts, flag)
  if (raw === undefined) return undefined
  const value = Number(raw)
  if (!Number.isFinite(value)) throw new Error(`${flag} takes a number, not "${raw}".`)
  return value
}

function timeFlag(parts: string[], flag: string): number | undefined {
  const raw = valueAfter(parts, flag)
  if (raw === undefined) return undefined
  const match = /^(\d+(?:\.\d+)?)(ms|s|m|h)?$/i.exec(raw.trim())
  if (!match) throw new Error(`${flag} takes a duration like 500ms, 2s or 1m30s, not "${raw}".`)
  const value = Number(match[1])
  const unit = (match[2] ?? 's').toLowerCase()
  const ms = unit === 'ms' ? value : unit === 'm' ? value * 60_000 : unit === 'h' ? value * 3_600_000 : value * 1000
  return Math.round(ms)
}

function timeList(raw: string, flag: string): number[] {
  const out: number[] = []
  for (const part of raw.split(',')) {
    const text = part.trim()
    if (!text) continue
    out.push(timeFlag([flag, text], flag)!)
  }
  return out
}

function qualityFlag(parts: string[]): ExportQuality | undefined {
  const raw = valueAfter(parts, '--quality')
  if (raw === undefined) return undefined
  if (raw === 'low' || raw === 'medium' || raw === 'high' || raw === 'very-high') return raw
  throw new Error('--quality takes low, medium, high or very-high.')
}

function samePath(left: string, right: string): boolean {
  const a = resolve(left)
  const b = resolve(right)
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}

function resolveContext(ctx: ToolCommandContext): MediaPathContext {
  return {
    sessionId: ctx.sessionId,
    ...(ctx.workspaceRootPath ? { workspaceRootPath: ctx.workspaceRootPath } : {}),
    ...(ctx.projectId ? { projectId: ctx.projectId } : {}),
    ...(ctx.sessionWorkingDirectory ? { sessionWorkingDirectory: ctx.sessionWorkingDirectory } : {}),
  }
}

async function probeSource(path: string) {
  if (!existsSync(path)) throw new Error(`No recording at ${path}.`)
  const [info] = await probeTimelineSources([path], { stats: true })
  if (!info || info.duration === null) {
    throw new Error(info?.message ?? `Could not read ${path} as a media file.`)
  }
  return info
}

function roundEven(value: number): number {
  return Math.max(2, Math.round(value / 2) * 2)
}

function targetDimensions(
  sourceWidth: number,
  sourceHeight: number,
  width?: number,
  height?: number,
): { width: number; height: number } {
  if (width !== undefined && height !== undefined) {
    return { width: roundEven(width), height: roundEven(height) }
  }
  if (width !== undefined) {
    return {
      width: roundEven(width),
      height: roundEven((sourceHeight * width) / sourceWidth),
    }
  }
  if (height !== undefined) {
    return {
      width: roundEven((sourceWidth * height) / sourceHeight),
      height: roundEven(height),
    }
  }
  return { width: roundEven(sourceWidth), height: roundEven(sourceHeight) }
}

function containerFor(outPath: string, flag: string | undefined): ExportContainer {
  const wanted = flag?.trim().toLowerCase()
  if (wanted) {
    if (wanted !== 'mp4' && wanted !== 'webm') throw new Error('--container takes mp4 or webm.')
    return wanted
  }
  return extname(outPath).toLowerCase() === '.webm' ? 'webm' : 'mp4'
}

function buildClipDocument(
  path: string,
  durationSec: number,
  settings: { width: number; height: number; fps: number },
  inSec: number,
  windowSec: number,
  crop?: { x: number; y: number; w: number; h: number },
): EditDocument {
  const base = emptyDocument('video-tool', {
    width: settings.width,
    height: settings.height,
    frameRate: settings.fps,
  })
  const clip: EditClip = {
    id: 'clip-video-tool',
    src: path,
    start: 0,
    in: inSec,
    duration: Math.max(0.05, windowSec || durationSec),
    ...(crop ? { crop } : {}),
  }
  return {
    ...base,
    tracks: base.tracks.map((track, index) => (index === 0 ? { ...track, clips: [clip] } : track)),
  }
}

async function renderClipToFile(args: {
  ctx: ToolCommandContext
  inputPath: string
  outPath: string
  document: EditDocument
  settings: ExportSettings
  container: ExportContainer
}): Promise<{ durationSec: number; width: number; height: number }> {
  if (samePath(args.inputPath, args.outPath)) {
    throw new Error('--out must be a different file than the input — this writes a new file and leaves the source as it is.')
  }
  const host = timelineExportHost()
  if (!host) {
    throw new Error(
      'This host has no renderer: compressing / cropping / re-encoding needs the desktop window or the hub render host timeline export uses.',
    )
  }
  const resolved = resolveExportSettings(args.document, args.settings)
  mkdirSync(dirname(args.outPath), { recursive: true })
  const job = await new Promise<{ status: string; duration?: number; message?: string }>((resolveJob, reject) => {
    let jobId = ''
    const timer = setTimeout(() => {
      if (jobId) host.cancel(jobId)
      reject(new Error(`the render took longer than ${Math.round(RENDER_TIMEOUT_MS / 60000)} minutes`))
    }, RENDER_TIMEOUT_MS)
    try {
      const started = host.start({
        sessionId: args.ctx.sessionId || 'video-tool',
        name: basename(args.outPath),
        document: args.document,
        outPath: args.outPath,
        container: args.container,
        pathOf: (src) => src,
        options: args.settings,
        onFinished: (finished) => {
          clearTimeout(timer)
          resolveJob(finished)
        },
      })
      jobId = started.id
    } catch (error) {
      clearTimeout(timer)
      reject(error instanceof Error ? error : new Error(String(error)))
    }
  })
  if (job.status !== 'completed') {
    throw new Error(job.message ?? `the render ended as ${job.status}`)
  }
  const durationSec =
    job.duration ??
    (typeof args.document.tracks[0]?.clips[0]?.duration === 'number'
      ? args.document.tracks[0]!.clips[0]!.duration
      : 0)
  return { durationSec, width: resolved.width, height: resolved.height }
}

/** Extract-audio, shared with recording_tool's legacy `audio` alias. */
async function runExtractAudio(ctx: ToolCommandContext, resolveInput: (raw: string) => string): Promise<BrowserCommandResult> {
  const { parts } = ctx
  const path = parts[1]
  if (!path || path.startsWith('--')) {
    throw new Error('Which recording? "extract-audio <path> --out <file>" — the clip whose sound to take out.')
  }
  const out = resolveInput(requiredValue(parts, '--out', 'extract-audio needs --out <file> — where the sound should land.'))

  if (parts.includes('--copy')) {
    if (parts.includes('--format') || parts.includes('--bitrate')) {
      throw new Error(
        '--copy keeps the original audio stream — leave out --format and --bitrate; the output extension picks the container.',
      )
    }
    const result = await remuxRecording({ path: resolveInput(path), out, keep: 'audio' })
    const shape = [
      result.channels
        ? result.channels === 1
          ? 'mono'
          : result.channels === 2
            ? 'stereo'
            : `${result.channels} ch`
        : '',
      result.sampleRate ? `${Number((result.sampleRate / 1000).toFixed(1))} kHz` : '',
      result.tracks > 1 ? `${result.tracks} audio tracks` : '',
    ].filter(Boolean)
    return {
      output:
        `${out} — ${durationText(result.durationMs)} of ${codecLabel(result.codec)} audio` +
        `${shape.length ? ` (${shape.join(', ')})` : ''}, copied untouched (${formatBytes(result.bytes)}).`,
      appendReleaseHint: false,
    }
  }

  const format = (valueAfter(parts, '--format') ?? (out.toLowerCase().endsWith('.mp3') ? 'mp3' : 'wav')).toLowerCase()
  if (format !== 'wav' && format !== 'mp3') throw new Error('--format takes wav or mp3.')
  const extractAudio = (ctx.fns as Partial<NonNullable<ToolCommandContext['fns']>> | undefined)?.extractAudio
  if (typeof extractAudio !== 'function') {
    throw new Error(
      'Extracting audio needs the system Chromium decoder (the desktop app’s hidden window or a hub’s render host). This host has none; --copy works without a decoder.',
    )
  }
  if (format === 'wav') {
    const result = await extractAudio({ path: resolveInput(path), out })
    const kb = Math.round(result.byteLength / 1024)
    return {
      output: `${out} — ${durationText(result.durationMs)} of sound, ${Math.round(
        result.sampleRate / 1000,
      )} kHz mono (${kb} KB).`,
      appendReleaseHint: false,
    }
  }
  const bitrate = Number(valueAfter(parts, '--bitrate') ?? 32)
  if (!MP3_BITRATES.has(bitrate)) {
    throw new Error('--bitrate takes 8 / 16 / 24 / 32 / 40 / 48 / 64 / 80 / 96 / 112 / 128 / 160 / 192 / 224 / 256 / 320.')
  }
  mkdirSync(dirname(out), { recursive: true })
  const wav = join(tmpdir(), `craft-audio-${process.pid}-${Date.now()}.wav`)
  try {
    const result = await extractAudio({ path: resolveInput(path), out: wav })
    const { bytes } = await encodeWavFileToMp3(wav, bitrate as Mp3Bitrate)
    writeFileSync(out, bytes)
    return {
      output: `${out} — ${durationText(result.durationMs)} of sound, ${bitrate} kbps mono MP3 (${Math.round(
        bytes.length / 1024,
      )} KB).`,
      appendReleaseHint: false,
    }
  } finally {
    try {
      unlinkSync(wav)
    } catch {
      // A leftover temp file is not a failed extraction.
    }
  }
}

/** The command body for every video_tool verb. */
export async function runVideoCommand(ctx: ToolCommandContext): Promise<BrowserCommandResult | null> {
  const { parts, cmd } = ctx
  const resolveInput = (raw: string): string => resolveMediaPath(raw, resolveContext(ctx))

  const action = cmd === 'extract_audio' ? 'extract-audio' : cmd === 'strip-audio' || cmd === 'strip_audio' ? 'mute' : cmd
  if (!VIDEO_TRANSFORM_VERBS.has(cmd)) return null

  if (action === 'probe') {
    const raw = parts[1]
    if (!raw || raw.startsWith('--')) throw new Error('Which recording? "probe <path>" — the file to ask about.')
    const path = resolveInput(raw)
    const info = await probeSource(path)
    const size = info.width && info.height ? `${info.width}x${info.height}` : 'picture size not reported'
    const extra = [info.fps ? `${info.fps}fps` : '', info.codec ? codecLabel(info.codec) : '', info.hasAudio ? 'audio' : 'no audio']
      .filter(Boolean)
      .join(', ')
    return {
      output: `${raw} — ${durationText((info.duration ?? 0) * 1000)}, ${size}${extra ? ` (${extra})` : ''}.`,
      appendReleaseHint: false,
    }
  }

  if (action === 'trim') {
    const rawPath = parts[1]
    if (!rawPath || rawPath.startsWith('--')) throw new Error('Which recording? "trim <path> --from <dur> --to <dur> --out <file>".')
    const inputPath = resolveInput(rawPath)
    const out = resolveInput(requiredValue(parts, '--out', 'trim needs --out <file> — where the cut should land.'))
    const fromMs = timeFlag(parts, '--from') ?? 0
    const toMs = timeFlag(parts, '--to')
    if (fromMs <= 0 && toMs === undefined) throw new Error('trim needs --from and/or --to (e.g. --from 2s --to 6s).')
    if (toMs !== undefined && toMs <= fromMs) {
      throw new Error(`Empty trim window: ${fromMs / 1000}s–${toMs / 1000}s.`)
    }
    const reencode = parts.includes('--reencode') || hasRenderFlags(parts)
    if (!reencode) {
      if (samePath(inputPath, out)) {
        throw new Error('--out must be a different file than the input — this writes a new file and leaves the source as it is.')
      }
      const result = await remuxRecording({
        path: inputPath,
        out,
        keep: 'all',
        trimStartMs: fromMs,
        ...(toMs !== undefined ? { trimEndMs: toMs } : {}),
      })
      const size = result.width && result.height ? ` (${result.width}x${result.height})` : ''
      return {
        output: `${out} — ${durationText(result.durationMs)} of ${codecLabel(result.codec)} video${size}, copied untouched (${formatBytes(result.bytes)}).`,
        appendReleaseHint: false,
      }
    }
    const info = await probeSource(inputPath)
    const durationMs = (info.duration ?? 0) * 1000
    const toEff = toMs ?? durationMs
    if (fromMs >= durationMs) throw new Error(`--from ${fromMs / 1000}s is past the end of the recording (${(durationMs / 1000).toFixed(2)}s).`)
    const windowSec = (Math.min(toEff, durationMs) - fromMs) / 1000
    if (windowSec <= 0) throw new Error(`Empty trim window: ${fromMs / 1000}s–${toEff / 1000}s.`)
    const width = numberFlag(parts, '--width')
    const height = numberFlag(parts, '--height')
    const fps = numberFlag(parts, '--fps') ?? info.fps ?? 30
    const dims = targetDimensions(info.width ?? 1280, info.height ?? 720, width, height)
    const container = containerFor(out, valueAfter(parts, '--container'))
    const settings: ExportSettings = {
      width: dims.width,
      height: dims.height,
      fps,
      ...(numberFlag(parts, '--bitrate') !== undefined ? { bitrate: numberFlag(parts, '--bitrate')! * 1000 } : {}),
      ...(qualityFlag(parts) ? { quality: qualityFlag(parts)! } : {}),
    }
    const doc = buildClipDocument(
      inputPath,
      (info.duration ?? 0),
      { width: info.width ?? 1280, height: info.height ?? 720, fps: info.fps ?? 30 },
      fromMs / 1000,
      windowSec,
    )
    const rendered = await renderClipToFile({ ctx, inputPath, outPath: out, document: doc, settings, container })
    return {
      output: `${out} — ${durationText(rendered.durationSec * 1000)} re-encoded at ${rendered.width}x${rendered.height} (${basename(out)}).`,
      appendReleaseHint: false,
    }
  }

  if (action === 'split') {
    const rawPath = parts[1]
    if (!rawPath || rawPath.startsWith('--')) throw new Error('Which recording? "split <path> --at 5,12 --out <dir>".')
    const inputPath = resolveInput(rawPath)
    const atRaw = requiredValue(parts, '--at', 'split needs --at <t[,t...]> — the cut times, e.g. --at 5,12.')
    const cutsMs = timeList(atRaw, '--at')
    if (cutsMs.length === 0) throw new Error('split needs at least one cut time (--at 5,12).')
    const dir = resolveInput(requiredValue(parts, '--out', 'split needs --out <dir> — where the segments should land.'))
    const info = await probeSource(inputPath)
    const durationMs = (info.duration ?? 0) * 1000
    if ((info.width ?? 0) <= 0) throw new Error(`${rawPath} has no video track — split works on video.`)
    for (const cut of cutsMs) {
      if (cut <= 0 || cut >= durationMs) {
        throw new Error(`split time ${cut / 1000}s must be inside (0, ${(durationMs / 1000).toFixed(2)}s).`)
      }
    }
    const sorted = [...new Set(cutsMs)].sort((a, b) => a - b).filter((cut, index, list) => index === 0 || cut - list[index - 1]! > 20)
    const bounds = [0, ...sorted, Math.round(durationMs)]
    mkdirSync(dir, { recursive: true })
    let sourceExt = extname(inputPath).toLowerCase()
    if (!VIDEO_CONTAINER_EXTENSIONS.has(sourceExt)) sourceExt = '.mp4'
    const lines: string[] = []
    for (let index = 0; index < bounds.length - 1; index += 1) {
      const from = bounds[index]!
      const to = bounds[index + 1]!
      if (to - from <= 20) throw new Error(`split produces an empty segment at ${(from / 1000).toFixed(2)}s.`)
      const out = join(dir, `segment-${String(index + 1).padStart(2, '0')}${sourceExt}`)
      if (samePath(inputPath, out)) {
        throw new Error('--out must be a different directory than the input file.')
      }
      const result = await remuxRecording({ path: inputPath, out, keep: 'all', trimStartMs: from, trimEndMs: to })
      lines.push(
        `  ${basename(out)} — ${(from / 1000).toFixed(2)}s–${(to / 1000).toFixed(2)}s, ${durationText(result.durationMs)}, ${formatBytes(result.bytes)}`,
      )
    }
    return {
      output: `Split ${rawPath} into ${bounds.length - 1} segment${bounds.length - 1 === 1 ? '' : 's'} in ${parts[parts.indexOf('--out') + 1]}:\n${lines.join('\n')}`,
      appendReleaseHint: false,
    }
  }

  if (action === 'compress') {
    const rawPath = parts[1]
    if (!rawPath || rawPath.startsWith('--')) throw new Error('Which recording? "compress <path> --out <file> [--width n] [--bitrate kbps]".')
    const inputPath = resolveInput(rawPath)
    const out = resolveInput(requiredValue(parts, '--out', 'compress needs --out <file> — where the re-encoded file should land.'))
    const width = numberFlag(parts, '--width')
    const height = numberFlag(parts, '--height')
    const fps = numberFlag(parts, '--fps')
    const bitrateKbps = numberFlag(parts, '--bitrate')
    const quality = qualityFlag(parts)
    const containerFlag = valueAfter(parts, '--container')
    if (width === undefined && height === undefined && fps === undefined && bitrateKbps === undefined && quality === undefined && containerFlag === undefined) {
      throw new Error('compress needs at least one of --width, --height, --fps, --bitrate, --quality or --container.')
    }
    if (bitrateKbps !== undefined && bitrateKbps <= 0) throw new Error('--bitrate is in kbps and must be positive.')
    if (fps !== undefined && (fps < 1 || fps > 240)) throw new Error('--fps must be between 1 and 240.')
    if (width !== undefined && width < 2) throw new Error('--width must be at least 2 pixels.')
    if (height !== undefined && height < 2) throw new Error('--height must be at least 2 pixels.')
    const info = await probeSource(inputPath)
    const sourceW = info.width ?? 1280
    const sourceH = info.height ?? 720
    if ((info.width ?? 0) <= 0 || !info.codec) throw new Error(`${rawPath} has no video track — compress works on video.`)
    const dims = targetDimensions(sourceW, sourceH, width, height)
    const sourceFps = info.fps ?? 30
    const container = containerFor(out, containerFlag)
    const settings: ExportSettings = {
      width: dims.width,
      height: dims.height,
      fps: fps ?? sourceFps,
      ...(bitrateKbps !== undefined ? { bitrate: Math.round(bitrateKbps * 1000) } : {}),
      ...(quality ? { quality } : {}),
    }
    const doc = buildClipDocument(inputPath, info.duration ?? 0, { width: sourceW, height: sourceH, fps: sourceFps }, 0, 0)
    const rendered = await renderClipToFile({ ctx, inputPath, outPath: out, document: doc, settings, container })
    return {
      output: `${out} — ${durationText(rendered.durationSec * 1000)}, ${rendered.width}x${rendered.height} (${container}).`,
      appendReleaseHint: false,
    }
  }

  if (action === 'crop') {
    const rawPath = parts[1]
    if (!rawPath || rawPath.startsWith('--')) throw new Error('Which recording? "crop <path> --x 0 --y 0 --w 640 --h 360 --out <file>".')
    const inputPath = resolveInput(rawPath)
    const out = resolveInput(requiredValue(parts, '--out', 'crop needs --out <file> — where the cropped file should land.'))
    const x = numberFlag(parts, '--x') ?? 0
    const y = numberFlag(parts, '--y') ?? 0
    const w = numberFlag(parts, '--w')
    const h = numberFlag(parts, '--h')
    if (w === undefined || h === undefined || w <= 0 || h <= 0) {
      throw new Error('crop needs --w and --h (pixels) — e.g. --w 608 --h 1080.')
    }
    const info = await probeSource(inputPath)
    const sourceW = info.width ?? 0
    const sourceH = info.height ?? 0
    if (sourceW <= 0 || sourceH <= 0) throw new Error(`${rawPath} has no picture — crop works on video or images with video dimensions.`)
    if (x < 0 || y < 0 || x + w > sourceW || y + h > sourceH) {
      throw new Error(`crop rectangle x=${x} y=${y} w=${w} h=${h} is outside the ${sourceW}x${sourceH} source frame.`)
    }
    const outWidth = numberFlag(parts, '--width')
    const outHeight = numberFlag(parts, '--height')
    const dims = targetDimensions(w, h, outWidth, outHeight)
    const quality = qualityFlag(parts)
    const bitrateKbps = numberFlag(parts, '--bitrate')
    const container = containerFor(out, valueAfter(parts, '--container'))
    const sourceFps = info.fps ?? 30
    const settings: ExportSettings = {
      width: dims.width,
      height: dims.height,
      fps: sourceFps,
      ...(bitrateKbps !== undefined ? { bitrate: Math.round(bitrateKbps * 1000) } : {}),
      ...(quality ? { quality } : {}),
    }
    const crop = { x: x / sourceW, y: y / sourceH, w: w / sourceW, h: h / sourceH }
    const doc = buildClipDocument(inputPath, info.duration ?? 0, { width: dims.width, height: dims.height, fps: sourceFps }, 0, 0, crop)
    const rendered = await renderClipToFile({ ctx, inputPath, outPath: out, document: doc, settings, container })
    return {
      output: `${out} — ${durationText(rendered.durationSec * 1000)}, cropped ${w}x${h} from (${x},${y}) → ${rendered.width}x${rendered.height}.`,
      appendReleaseHint: false,
    }
  }

  if (action === 'mute') {
    const rawPath = parts[1]
    if (!rawPath || rawPath.startsWith('--')) throw new Error('Which recording? "mute <path> --out <file>".')
    const inputPath = resolveInput(rawPath)
    const out = resolveInput(requiredValue(parts, '--out', 'mute needs --out <file> — where the silent copy should land.'))
    if (samePath(inputPath, out)) {
      throw new Error('--out must be a different file than the input — this writes a new file and leaves the source as it is.')
    }
    const result = await remuxRecording({ path: inputPath, out, keep: 'video' })
    const size = result.width && result.height ? ` (${result.width}x${result.height})` : ''
    const removed =
      result.droppedTracks === 1 ? 'audio track removed' : `${result.droppedTracks} audio tracks removed`
    return {
      output:
        `${out} — ${durationText(result.durationMs)} of ${codecLabel(result.codec)} video${size}, ` +
        `copied untouched (${formatBytes(result.bytes)}); ${removed}.`,
      appendReleaseHint: false,
    }
  }

  if (action === 'extract-audio') {
    return runExtractAudio(ctx, resolveInput)
  }

  return null
}
