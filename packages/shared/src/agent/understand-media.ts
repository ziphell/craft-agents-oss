/**
 * `understand_tool` — one answer about a recording, however this person is set up.
 *
 * The agent states an intent and two knobs; the route is resolved here from what is configured:
 * a short clip may go to an omni model whole, a longer one as frames plus compressed sound, and
 * without an omni model the same question can be answered from a transcript and/or frames. The
 * primitives (`probe` / `frames` / `audio`) stay local; this file is the one place that composes
 * them and spends money.
 */

import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { readFileSync, statSync, unlinkSync } from 'node:fs'
import type { BrowserCommandResult } from './command-cli.ts'
import type { BrowserPaneFns } from './browser-pane.ts'
import type { TraceDrillDownEvent, TraceEgressEvent } from './trace-hook.ts'
import { transcribeRecording } from './asr-engine.ts'
import { resolveContentFolders } from './content-paths.ts'
import { encodeWavFileToMp3 } from '../media/mp3.ts'
import { asrRunsLocally } from '../media/asr.ts'
import {
  askOmniModel,
  askWorkspaceModel,
  OMNI_MAX_AUDIO_BYTES,
  OMNI_MAX_VIDEO_BYTES,
  understandCapabilities,
  understandLocality,
  type UnderstandCapabilities,
} from '../media/workspace-model.ts'

export type UnderstandMode =
  | 'auto'
  | 'video'
  | 'frames-audio'
  | 'audio'
  | 'frames'
  | 'transcript'
  | 'transcript-frames'

export interface UnderstandFacts {
  hasPicture: boolean
  hasAudio: boolean
  durationMs: number
  bytes: number
}

/** A short clip is worth sending whole; longer ones go as frames + compressed sound. */
const VIDEO_MAX_MS = 150_000
/** The same ceiling the omni wire enforces (a Qwen base64 string stops at 10 MB). */
const VIDEO_MAX_BYTES = OMNI_MAX_VIDEO_BYTES

const DEFAULT_FRAMES = 4
const MAX_FRAMES = 12
export const DEFAULT_UNDERSTAND_FRAMES = DEFAULT_FRAMES
export const MAX_UNDERSTAND_FRAMES = MAX_FRAMES
const UNDERSTAND_MAX_MS = 30 * 60_000
/** Same ceiling as the wire: 32 kbps MP3 at 30 minutes is ≈ 7.2 MB, just under it. */
const UNDERSTAND_MAX_AUDIO_BYTES = OMNI_MAX_AUDIO_BYTES

/**
 * What a route needs, from the file and from the settings — one table every reader shares:
 * route selection, the `probe` menu, and the explanation of an unavailable mode.
 */
interface RouteRequirements {
  omni?: boolean
  vision?: boolean
  asr?: boolean
  picture?: boolean
  audio?: boolean
  maxDurationMs?: number
  maxBytes?: number
}

const ROUTE_REQUIREMENTS: Record<Exclude<UnderstandMode, 'auto'>, RouteRequirements> = {
  video: {
    omni: true,
    picture: true,
    audio: true,
    maxDurationMs: VIDEO_MAX_MS,
    maxBytes: VIDEO_MAX_BYTES,
  },
  'frames-audio': { omni: true, picture: true, audio: true },
  audio: { omni: true, audio: true },
  // A picture question belongs to the vision chain; omni means "reads sound and video".
  frames: { vision: true, picture: true },
  'transcript-frames': { asr: true, vision: true, picture: true, audio: true },
  // The words alone need no picture and no sound: any text model can answer this one.
  transcript: { asr: true, audio: true },
}

/** Least lossy first. */
const ROUTE_ORDER: Exclude<UnderstandMode, 'auto'>[] = [
  'video',
  'frames-audio',
  'audio',
  'transcript-frames',
  'frames',
  'transcript',
]

/** The menu's order: grouped by the role a route needs, so `probe` reads like the settings. */
const MENU_ORDER: Exclude<UnderstandMode, 'auto'>[] = [
  'video',
  'frames-audio',
  'audio',
  'frames',
  'transcript',
  'transcript-frames',
]

/** Whether this file, with these settings, can take that route. */
function routeFits(
  mode: Exclude<UnderstandMode, 'auto'>,
  facts: UnderstandFacts,
  capabilities: UnderstandCapabilities,
): boolean {
  const need = ROUTE_REQUIREMENTS[mode]
  if (need.omni && !capabilities.omni) return false
  if (need.vision && !capabilities.vision) return false
  if (need.asr && !capabilities.asr) return false
  if (need.picture && !facts.hasPicture) return false
  if (need.audio && !facts.hasAudio) return false
  if (need.maxDurationMs !== undefined && facts.durationMs > need.maxDurationMs) return false
  if (need.maxBytes !== undefined && facts.bytes > need.maxBytes) return false
  return true
}

/**
 * Which route `understand` takes.
 *
 * `auto` prefers the least lossy route the settings allow: a short video whole, then sound with
 * frames, then one modality, then the transcript routes. An explicit mode is refused rather than
 * silently replaced, because it was asked for by name.
 */
export function chooseUnderstandStrategy(
  requested: UnderstandMode,
  facts: UnderstandFacts,
  capabilities: UnderstandCapabilities,
  isAllowed?: (mode: Exclude<UnderstandMode, 'auto'>) => boolean,
): UnderstandMode | null {
  const fits = (mode: Exclude<UnderstandMode, 'auto'>): boolean =>
    routeFits(mode, facts, capabilities) && (isAllowed?.(mode) ?? true)
  if (requested !== 'auto') return fits(requested) ? requested : null
  return ROUTE_ORDER.find(fits) ?? null
}

export interface UnderstandMediaOptions {
  path: string
  prompt: string
  /** `undefined` means four frames when there is a picture. */
  frames?: number
  /** `auto` by default; an explicit route is refused when its requirements are unmet. */
  mode?: UnderstandMode
  /** `false` ignores the soundtrack (picture-only understanding). */
  audio?: boolean
  sessionId?: string
  workspaceRootPath?: string
  projectId?: string
  sessionWorkingDirectory?: string
  fns: Pick<BrowserPaneFns, 'sampleVideo' | 'extractAudio'>
  fetchImpl?: typeof fetch
  /** Injected by a test; production reads the person's settings. */
  capabilities?: UnderstandCapabilities
  ask?: typeof askOmniModel
  askText?: typeof askWorkspaceModel
  transcribe?: (path: string) => Promise<string>
  /** Report the model (or cloud ASR) hand-off at the moment it happens. */
  onEgress?: (event: TraceEgressEvent) => void
  /**
   * Report the inner model request and its answer, so `understand` shows up as a drill-down
   * span under the turn that called it — the same way `call_llm` and the mini calls do.
   */
  onDrillDown?: (event: TraceDrillDownEvent) => void
  /** The span this tool call opened; its calls nest under it rather than flat under the turn. */
  traceParentId?: string
  /**
   * Egress masking. When present, frames are white-listed before they are sent and a transcript
   * is masked before it leaves; raw audio/video is only used when the omni model is on this
   * machine. `omniLocal`/`asrLocal` are test seams for the live settings.
   */
  masking?: {
    maskImage?: (data: string, mimeType: string) => Promise<{ data: string; mimeType: string }>
    maskText?: (text: string) => Promise<string>
    omniLocal?: boolean
    asrLocal?: boolean
  }
}

interface Frame {
  offsetMs: number
  dataUrl: string
}

function durationText(ms: number): string {
  const seconds = ms / 1000
  if (seconds < 60) return `${Number(seconds.toFixed(1))}s`
  const minutes = Math.floor(seconds / 60)
  const rest = Number((seconds - minutes * 60).toFixed(1))
  return rest === 0 ? `${minutes}m` : `${minutes}m ${rest}s`
}

function megabytes(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/**
 * The `understand` routes the live settings can serve, with the role each one needs.
 *
 * File facts decide the rest (a route also needs the picture or sound it reads); this lists only
 * what the settings side permits, so `probe` can tell the agent what it may ask for without
 * putting settings into the tool description — which would change the cached prompt on every
 * configuration change.
 */
export function understandRouteMenu(capabilities: UnderstandCapabilities): string[] {
  const groups = new Map<string, string[]>()
  for (const mode of MENU_ORDER) {
    const need = ROUTE_REQUIREMENTS[mode]
    if (
      (need.omni && !capabilities.omni) ||
      (need.vision && !capabilities.vision) ||
      (need.asr && !capabilities.asr)
    ) {
      continue
    }
    const roles = [
      need.omni ? 'Omni' : '',
      need.asr ? 'ASR' : '',
      need.vision ? 'Vision' : '',
    ]
      .filter(Boolean)
      .join(' + ')
    groups.set(roles, [...(groups.get(roles) ?? []), mode])
  }
  return [...groups].map(([roles, modes]) => `${modes.join('/')} (${roles})`)
}

/** What the file or the settings lack for the route that was wanted — facts, not directions. */
function missingHint(
  requested: UnderstandMode,
  capabilities: UnderstandCapabilities,
  facts: UnderstandFacts,
  audioOff: boolean,
  pictureOff: boolean,
): string {
  const { hasPicture, hasAudio } = facts

  if (requested !== 'auto') {
    const need = ROUTE_REQUIREMENTS[requested]
    const missing: string[] = []
    if (need.omni && !capabilities.omni) missing.push('缺少能听声音的 Omni model')
    if (need.vision && !capabilities.vision) missing.push('缺少能读画面的 Vision model')
    if (need.asr && !capabilities.asr) missing.push('缺少语音转写')
    if (need.picture && !hasPicture) missing.push(pictureOff ? '画面按 --frames off 未使用' : '文件没有画面')
    if (need.audio && !hasAudio) missing.push(audioOff ? '声音按 --audio off 未使用' : '文件没有声音')
    if (need.maxDurationMs !== undefined && facts.durationMs > need.maxDurationMs) {
      missing.push(`录像超过 ${need.maxDurationMs / 1000}s`)
    }
    if (need.maxBytes !== undefined && facts.bytes > need.maxBytes) {
      missing.push(`文件超过 ${megabytes(need.maxBytes)}`)
    }
    return missing.length
      ? `模式「${requested}」不可用：${missing.join('；')}。`
      : `模式「${requested}」在当前文件下不可用。`
  }

  if (!hasPicture && !hasAudio) {
    return audioOff ? '文件没有可读的画面，声音按 --audio off 未使用。' : '这个文件没有可读的画面或声音。'
  }
  const parts: string[] = []
  if (hasPicture && !capabilities.vision) parts.push('缺少能读画面的 Vision model')
  if (hasAudio && !capabilities.omni && !capabilities.asr) parts.push('缺少能听声音的 Omni model 或语音转写')
  return parts.length ? `当前设置不可用：${parts.join('；')}。` : '当前设置里没有可用于这个文件的模型。'
}

/**
 * Why masking left no route. Separate from `missingHint` because the fix is a policy one
 * (local model, frames-only, local ASR), not "install a model".
 */
function maskingRouteHint(
  requested: UnderstandMode,
  options: { allowRawMedia: boolean; asrLocal: boolean; hasPicture: boolean; hasAudio: boolean },
): string {
  if (requested === 'video' || requested === 'frames-audio' || requested === 'audio') {
    return '掩码已开启：原始音频/视频只在本机 omni 模型时发送。改用 frames，或把 omni 指向本机端点。'
  }
  if (requested === 'transcript' || requested === 'transcript-frames') {
    return '掩码已开启且语音识别走云端：音频不会发给云端 ASR。改用本地 ASR，或只用 frames。'
  }
  if (!options.hasPicture && !options.hasAudio) return '文件没有可读的画面或声音。'
  if (!options.allowRawMedia && !options.hasPicture && !options.asrLocal) {
    return '掩码已开启：没有画面可发，音频也不能发给云端模型。'
  }
  return '掩码已开启：至少需要能读画面的 Vision model（frames），或本地 ASR（transcript）。'
}

/** A transcript through whatever recognition the person configured. */
async function transcribeWithSettings(options: UnderstandMediaOptions): Promise<string> {
  if (options.transcribe) return options.transcribe(options.path)
  // The local engine runs from the conversation's own folder; the recording path is already
  // absolute by the time this asks.
  const roots = resolveContentFolders({
    sessionId: options.sessionId,
    workspaceRootPath: options.workspaceRootPath,
    projectId: options.projectId,
    workingDirectory: options.sessionWorkingDirectory,
    hostFolder: options.sessionWorkingDirectory ?? options.workspaceRootPath,
  })
  const outcome = await transcribeRecording({
    path: options.path,
    ...(options.masking ? { maskingEnabled: true } : {}),
    ...(options.onEgress ? { onEgress: options.onEgress } : {}),
    ...(options.onDrillDown ? { onDrillDown: options.onDrillDown } : {}),
    ...(options.traceParentId ? { traceParentId: options.traceParentId } : {}),
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    ...(roots.ok ? { cwd: roots.roots.sessionDir } : {}),
    toolName: 'understand_tool',
  })
  if (!outcome.ok) throw new Error(outcome.message)
  return outcome.result.text
}

/**
 * One answer about a recording.
 *
 * Facts first (probe, then the compressed soundtrack), then a route from the settings, then at
 * most one request per route. A `video` request the provider refuses for its shape falls back to
 * frames + sound once, and says so in the reply.
 */
export async function understandMedia(options: UnderstandMediaOptions): Promise<BrowserCommandResult> {
  const probe = await options.fns.sampleVideo({
    path: options.path,
    probeOnly: true,
    mode: 'timeline',
    everyMs: 1_000,
    maxFrames: 1,
  })

  if (probe.durationMs > UNDERSTAND_MAX_MS) {
    return {
      output:
        `Error: 这段录像 ${durationText(probe.durationMs)}，超过 understand 的 30 分钟上限：` +
        '先剪一段，或用 `recording_tool audio` + 分段提问。',
      appendReleaseHint: true,
    }
  }

  const hasPicture = Boolean(probe.viewport)
  const frameCount = hasPicture ? Math.min(MAX_FRAMES, Math.max(0, options.frames ?? DEFAULT_FRAMES)) : 0

  // The soundtrack is compressed before the route is chosen: whether it exists decides the route.
  const wav = join(tmpdir(), `craft-understand-${process.pid}-${Date.now()}.wav`)
  let audio: { bytes: Uint8Array; durationMs: number } | null = null
  if (options.audio !== false) {
    try {
      await options.fns.extractAudio({ path: options.path, out: wav })
      audio = await encodeWavFileToMp3(wav, 32)
    } catch {
      audio = null
    } finally {
      try {
        unlinkSync(wav)
      } catch {
        // A leftover temp file is not a failed answer.
      }
    }
  }

  if (audio && audio.bytes.length > UNDERSTAND_MAX_AUDIO_BYTES) {
    return {
      output:
        `Error: 音轨压成 MP3 后仍有 ${megabytes(audio.bytes.length)}，超过单次请求的 ` +
        `${megabytes(UNDERSTAND_MAX_AUDIO_BYTES)}：先剪短，或分段提问。`,
      appendReleaseHint: true,
    }
  }

  let bytes = 0
  try {
    bytes = statSync(options.path).size
  } catch {
    bytes = 0
  }

  const capabilities = options.capabilities ?? understandCapabilities()
  const requested = options.mode ?? 'auto'
  // `--frames off` means "ignore the picture": a route that reads it (a whole video includes it)
  // is not eligible, rather than merely being handed zero sampled frames.
  const pictureOff = options.frames === 0
  const facts: UnderstandFacts = {
    hasPicture: hasPicture && !pictureOff,
    hasAudio: audio !== null,
    durationMs: probe.durationMs,
    bytes,
  }

  // Under masking only content we can white-list leaves: frames are masked, a transcript is
  // masked, and raw audio/video is used only when the omni model is on this machine.
  const masking = options.masking
  const maskingOn = Boolean(masking)
  const omniLocal = maskingOn ? (masking?.omniLocal ?? understandLocality().omniLocal) : true
  const asrLocal = maskingOn ? (masking?.asrLocal ?? asrRunsLocally()) : true
  const allowRawMedia = !maskingOn || omniLocal
  const allowedByMasking = (mode: Exclude<UnderstandMode, 'auto'>): boolean => {
    if (!maskingOn) return true
    if (mode === 'frames') return true
    if (mode === 'video' || mode === 'frames-audio' || mode === 'audio') return allowRawMedia
    if (mode === 'transcript' || mode === 'transcript-frames') return asrLocal
    return false
  }

  let strategy = chooseUnderstandStrategy(requested, facts, capabilities, allowedByMasking)
  if (!strategy) {
    const hint = maskingOn
      ? maskingRouteHint(requested, {
          allowRawMedia,
          asrLocal,
          hasPicture: facts.hasPicture,
          hasAudio: facts.hasAudio,
        })
      : missingHint(requested, capabilities, facts, options.audio === false, pictureOff)
    return {
      output: `Error: ${hint}`,
      appendReleaseHint: true,
    }
  }

  let frames: Frame[] = []
  let framesDropped = 0
  const loadFrames = async (): Promise<Frame[]> => {
    if (!frames.length && frameCount > 0) {
      const sampled = await options.fns.sampleVideo({
        path: options.path,
        mode: 'timeline',
        everyMs: Math.max(1_000, Math.round(probe.durationMs / frameCount)),
        maxFrames: frameCount,
      })
      const raw = sampled.frames.slice(0, frameCount)
      const encoded = await Promise.all(
        raw.map(async (frame): Promise<Frame | null> => {
          const base64 = Buffer.from(frame.bytes).toString('base64')
          if (!maskingOn) {
            return { offsetMs: frame.offsetMs, dataUrl: `data:image/jpeg;base64,${base64}` }
          }
          if (!masking?.maskImage) {
            framesDropped += 1
            return null
          }
          try {
            const masked = await masking.maskImage(base64, 'image/jpeg')
            return { offsetMs: frame.offsetMs, dataUrl: `data:${masked.mimeType};base64,${masked.data}` }
          } catch {
            framesDropped += 1
            return null
          }
        }),
      )
      frames = encoded.filter((frame): frame is Frame => frame !== null)
    }
    return frames
  }

  /** Whether this route really carries the soundtrack — frames-only and transcript routes do not. */
  const sendsAudio = (): boolean =>
    (strategy === 'video' || strategy === 'frames-audio' || strategy === 'audio') && audio !== null

  const instruction = (extra?: string): string =>
    [
      options.prompt,
      '',
      `The recording is ${durationText(probe.durationMs)} long.`,
      ...(frames.length
        ? [`Frames, in time order: ${frames.map((frame) => `${(frame.offsetMs / 1000).toFixed(1)}s`).join(', ')}.`]
        : []),
      ...(sendsAudio() ? ['Its whole soundtrack is attached as one audio file.'] : []),
      ...(maskingOn ? ['Frames were masked, and no raw audio or video was sent to a remote model.'] : []),
      ...(extra ? ['', extra] : []),
    ].join('\n')

  // Set when the provider refuses a whole-video body: the answer comes from frames + sound, and
  // the reply has to say so instead of presenting it as a `video` read.
  let fallbackNote = ''

  const done = (text: string, model: string | undefined, via: UnderstandMode): BrowserCommandResult => {
    const facts = [
      ...(via !== 'video' && audio && sendsAudio() ? [`heard ${durationText(audio.durationMs)}`] : []),
      ...(frames.length ? [`looked at ${frames.length} frame${frames.length === 1 ? '' : 's'}`] : []),
      // A route that leaves a modality behind says so, so a partial answer is not taken for one
      // about the whole recording.
      ...(audio !== null && via === 'frames' ? ['sound not used'] : []),
      ...(hasPicture && (via === 'audio' || via === 'transcript') ? ['picture not used'] : []),
      ...(maskingOn ? ['masked'] : []),
      ...(framesDropped > 0
        ? [`${framesDropped} frame${framesDropped === 1 ? '' : 's'} not shown (masking failed)`]
        : []),
      `via ${via}`,
      ...(model ? [`model ${model}`] : []),
    ]
    return {
      output: `${fallbackNote ? `${fallbackNote}\n\n` : ''}${text}\n\n— ${facts.join(', ')}.`,
      appendReleaseHint: false,
    }
  }

  const failed = (message: string | undefined): BrowserCommandResult => ({
    output: `Error: ${message ?? '模型没有给出答案。'}`,
    appendReleaseHint: true,
  })

  const ask = options.ask ?? askOmniModel
  const askText = options.askText ?? askWorkspaceModel

  /** Report one model hand-off; a fallback route reports its own. */
  const reportEgress = (route: UnderstandMode) =>
    options.onEgress?.({
      toolName: 'understand_tool',
      target: 'llm',
      input: {
        command: 'understand',
        path: options.path,
        route,
        frames: frames.length,
        audio: audio !== null,
      },
    })

  /**
   * Run one inner model call, timing it and filing a drill-down.
   *
   * From the main turn this is "one tool", but `understand` makes a model request of its own;
   * without this it would be the one outbound request of the turn with no span under it.
   */
  const askTraced = async <T extends { ok: boolean; text?: string; model?: string; message?: string }>(
    request: { instruction: string },
    call: () => Promise<T>,
  ): Promise<T> => {
    const startedAt = Date.now()
    try {
      const answer = await call()
      options.onDrillDown?.({
        origin: 'ask_model',
        ...(answer.model ? { model: answer.model } : {}),
        prompt: request.instruction,
        ...(options.traceParentId ? { parentRequestId: options.traceParentId } : {}),
        ...(answer.ok
          ? answer.text !== undefined
            ? { responseText: answer.text }
            : {}
          : { error: answer.message ?? '模型没有给出答案。' }),
        ms: Date.now() - startedAt,
      })
      return answer
    } catch (error) {
      options.onDrillDown?.({
        origin: 'ask_model',
        prompt: request.instruction,
        ...(options.traceParentId ? { parentRequestId: options.traceParentId } : {}),
        error: error instanceof Error ? error.message : String(error),
        ms: Date.now() - startedAt,
      })
      throw error
    }
  }

  if (strategy === 'video') {
    reportEgress('video')
    const format = options.path.split('.').pop()?.toLowerCase() || 'mp4'
    const request = {
      instruction: instruction(),
      video: { data: new Uint8Array(readFileSync(options.path)), format },
      ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    }
    const answer = await askTraced(request, () => ask(request))
    if (answer.ok) return done(answer.text!, answer.model, 'video')
    // A provider that will not take a video in the body is worth one fallback, not a retry loop.
    if (!/HTTP 4\d\d/.test(answer.message ?? '')) return failed(answer.message)
    fallbackNote = '(The provider refused the video; this answer came from frames + its soundtrack.)'
    strategy = 'frames-audio'
    await loadFrames()
  }

  if (strategy === 'frames') {
    await loadFrames()
    const images = frames.map((frame) => frame.dataUrl)
    if (!images.length) {
      return {
        output: 'Error: 没能从这段录像里取到画面，没法提问。',
        appendReleaseHint: true,
      }
    }
    // Pictures without sound are a vision job. The omni role is for listening, so it never reads
    // frames here: a person who wants it to read pictures names it as `visionModel` too.
    reportEgress('frames')
    const request = {
      instruction: instruction(),
      images,
      ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    }
    const answer = await askTraced(request, () => askText(request))
    return answer.ok ? done(answer.text!, answer.model, strategy) : failed(answer.message)
  }

  if (strategy === 'frames-audio' || strategy === 'audio') {
    if (strategy !== 'audio') await loadFrames()
    const images = frames.map((frame) => frame.dataUrl)
    reportEgress(strategy)
    const request = {
      instruction: instruction(),
      ...(images.length ? { images } : {}),
      ...(audio ? { audio: { data: audio.bytes, format: 'mp3' as const } } : {}),
      ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    }
    const answer = await askTraced(request, () => ask(request))
    return answer.ok ? done(answer.text!, answer.model, strategy) : failed(answer.message)
  }

  let transcript: string
  try {
    transcript = await transcribeWithSettings(options)
    if (maskingOn) {
      if (!masking?.maskText) throw new Error('掩码已开启，但没有可用的文本掩码器')
      transcript = await masking.maskText(transcript)
    }
  } catch (error) {
    return failed(error instanceof Error ? error.message : String(error))
  }
  if (strategy === 'transcript-frames') await loadFrames()
  reportEgress(strategy)
  const request = {
    instruction: instruction(`Transcript:\n${transcript}`),
    ...(frames.length ? { images: frames.map((frame) => frame.dataUrl) } : {}),
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
  }
  const answer = await askTraced(request, () => askText(request))
  return answer.ok ? done(answer.text!, answer.model, strategy) : failed(answer.message)
}
