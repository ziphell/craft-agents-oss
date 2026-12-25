/**
 * `understand_tool` — one model question about a recording, on either backend.
 *
 * This is its own door on purpose. A tool that decodes locally for some commands and asks a model
 * for another has no single surface: the trace cannot say whether plaintext left, masking policy
 * differs per command, and the help mixes two subjects. `recording_tool` stays local; asking is
 * this one call, with a fixed `llm` egress.
 */

import type { BrowserCommandResult } from './command-cli.ts'
import { resolveRecordingPath, type RecordingPathContext } from './recording-commands.ts'
import { createTimelineInputAdapter, timelineInputPathOf } from './timeline-input.ts'
import type { BrowserPaneFns } from './browser-pane.ts'
import type { TraceDrillDownEvent, TraceEgressEvent } from './trace-hook.ts'
import {
  resolveUnderstandThreadRoot,
  understandImages,
  understandMedia,
  type UnderstandMode,
  type UnderstandSampling,
  type UnderstandMediaOptions,
} from './understand-media.ts'
import {
  askOmniModel,
  understandCapabilities,
  type OmniModelAnswer,
  type OmniModelRequest,
  type UnderstandCapabilities,
} from '../media/workspace-model.ts'
import { omniUsesConnection } from '../media/omni.ts'
import type { LLMQueryImage, LlmQueryFn } from './llm-tool.ts'
import { llmThreadNotFoundMessage } from './llm-thread.ts'

export interface UnderstandRunOptions extends RecordingPathContext {
  /**
   * What to read — one recording, one image, or several images. Relative paths count from the
   * conversation folder; an array is accepted for pictures only. Omitted on a follow-up, which
   * names a `thread` instead.
   */
  path?: string | string[]
  /**
   * Handle from an earlier answer (the `— thread …` footer) to ask a follow-up about the same
   * recording or images. Media arguments are refused together with it: a follow-up only asks.
   */
  thread?: string
  /** The question. */
  prompt: string
  /** `undefined` means six frames growing with length (up to 24) when there is a picture; explicit values go up to 24; `'off'` ignores the picture. */
  frames?: number | 'off'
  /** `false` ignores the soundtrack. */
  audio?: boolean
  /** `auto` by default; an explicit route is refused when its requirements are unmet. */
  mode?: UnderstandMode
  /** Fallback frame selection when no strong change window is measured. */
  sampling?: UnderstandSampling
  /** Frame density: one frame every 1/fps seconds (also the local change measurement rate). */
  fps?: number
  /** Start of the window to ask about, in seconds. Omitted means from the beginning. */
  from?: number
  /** End of the window, in seconds. Omitted means to the end. */
  to?: number
  /** The decoder this host has (a pane, or a hub's render host). */
  fns: Pick<BrowserPaneFns, 'sampleVideo' | 'extractAudio'>
  masking?: UnderstandMediaOptions['masking']
  /** Whether raw audio is kept off cloud routes. Missing means on. */
  audioFiltering?: boolean
  fetchImpl?: typeof fetch
  /** Injected by a test; production reads the person's settings. */
  capabilities?: UnderstandCapabilities
  /**
   * The conversation's own model, used in the default "connected" mode. The lazy resolvers are
   * the same ones `call_llm` uses — the call_llm callback and its vision model.
   */
  getQueryFn?: () => LlmQueryFn | undefined
  getImageModel?: () => string | undefined
  ask?: UnderstandMediaOptions['ask']
  transcribe?: UnderstandMediaOptions['transcribe']
  /** Report the model hand-off at the moment it happens. */
  onEgress?: (event: TraceEgressEvent) => void
  /** Report the inner request/answer, so it becomes a drill-down span. */
  onDrillDown?: (event: TraceDrillDownEvent) => void
  /** The span this operation opened; its model calls nest under it. */
  traceParentId?: string
}

/**
 * The connected model, asked the way `call_llm` asks it: the conversation's own connection, with
 * its vision model for frames and its fast/default model for words.
 */
function connectedAsk(
  queryFn: LlmQueryFn | undefined,
  imageModel: string | undefined,
  traceParentId: string | undefined,
): (request: OmniModelRequest) => Promise<OmniModelAnswer> {
  return async (request) => {
    if (!queryFn) return { ok: false, message: '这个会话还没有可用的模型连接。' }
    const images: LLMQueryImage[] = []
    for (const image of request.images ?? []) {
      const url = typeof image === 'string' ? image : image.url
      const match = /^data:([^;]+);base64,(.*)$/s.exec(url)
      if (!match) continue
      images.push({
        data: match[2] ?? '',
        mimeType: match[1] ?? 'image/jpeg',
        ...(typeof image !== 'string' && image.atMs !== undefined
          ? { timestampMs: image.atMs }
          : {}),
      })
    }
    if (images.length && !imageModel) {
      return { ok: false, message: '这个会话的连接没有能读画面的模型。' }
    }
    // Stable context first, the question last — the connected model reads the media before the
    // question, keeping the prefix in front of it identical from question to question.
    const prompt = [request.instruction, request.question]
      .filter((part): part is string => Boolean(part && part.trim()))
      .join('\n\n')
    try {
      const result = await queryFn({
        prompt,
        // File the inner call under this tool's span, as itself rather than as `call_llm`.
        traceOrigin: 'understand',
        ...(traceParentId ? { traceParentId } : {}),
        ...(images.length ? { images, ...(imageModel ? { model: imageModel } : {}) } : {}),
        // Continue the backend's own session for this thread; it holds the earlier media.
        ...(request.threadId ? { threadId: request.threadId } : {}),
      })
      return {
        ok: true,
        text: result.text,
        ...(result.model ? { model: result.model } : {}),
        ...(result.threadId ? { threadId: result.threadId } : {}),
      }
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) }
    }
  }
}

/**
 * A follow-up on a thread: only the question is sent — the thread already holds the media and the
 * earlier answers. The handle names its engine: `media-` lives in the configured omni provider,
 * whose frozen messages are replayed verbatim so the prefix matches; `llm-` lives in the
 * conversation's backend, whose native session resumes with the same transcript.
 */
async function followUpUnderstandThread(
  options: UnderstandRunOptions,
  thread: string,
  prompt: string,
): Promise<BrowserCommandResult> {
  const fail = (message: string): BrowserCommandResult => ({
    output: `Error: ${message}`,
    appendReleaseHint: true,
  })
  // Report the model that actually answered this turn, the same way a first answer's facts line
  // does — if the settings switched models between turns, the result says so without warning.
  const followUpOutput = (answer: OmniModelAnswer): string => {
    const facts = ['follow-up', ...(answer.model ? [`model ${answer.model}`] : [])]
    return `${answer.text}\n\n— ${facts.join(', ')}.\n— thread ${answer.threadId ?? thread}`
  }

  if (thread.startsWith('media-')) {
    const ask = options.ask ?? askOmniModel
    const startedAt = Date.now()
    options.onEgress?.({
      toolName: 'understand_tool',
      target: 'llm',
      input: { command: 'understand', thread, route: 'thread' },
    })
    let answer: OmniModelAnswer
    try {
      const threadRoot = resolveUnderstandThreadRoot(options)
      answer = await ask({
        instruction: '',
        question: prompt,
        threadId: thread,
        ...(threadRoot ? { threadRoot } : {}),
        ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
      })
    } catch (error) {
      return fail(error instanceof Error ? error.message : String(error))
    }
    // The omni wire does not file its own trace; the connected backend does (so it is not filed
    // again here).
    options.onDrillDown?.({
      origin: 'ask_model',
      ...(answer.model ? { model: answer.model } : {}),
      prompt,
      ...(options.traceParentId ? { parentRequestId: options.traceParentId } : {}),
      ...(answer.ok
        ? answer.text !== undefined
          ? { responseText: answer.text }
          : {}
        : { error: answer.message ?? '模型没有给出答案。' }),
      ms: Date.now() - startedAt,
    })
    if (!answer.ok) return fail(answer.message ?? '模型没有给出答案。')
    return {
      output: followUpOutput(answer),
      appendReleaseHint: false,
    }
  }

  if (!thread.startsWith('llm-')) return fail(llmThreadNotFoundMessage(thread))
  const queryFn = options.getQueryFn?.()
  if (!queryFn) {
    return fail('这个线程由会话的连接回答，现在没有可用的模型连接：连上模型后再试。')
  }
  const imageModel = options.getImageModel?.()
  const ask = options.ask ?? connectedAsk(queryFn, imageModel, options.traceParentId)
  let answer: OmniModelAnswer
  try {
    answer = await ask({ instruction: '', question: prompt, threadId: thread })
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error))
  }
  if (!answer.ok) return fail(answer.message ?? '模型没有给出答案。')
  return {
    output: followUpOutput(answer),
    appendReleaseHint: false,
  }
}

/** Ask one model question about a recording, resolving the path the same way the decoder door does. */
export async function executeUnderstandTool(options: UnderstandRunOptions): Promise<BrowserCommandResult> {
  const prompt = options.prompt.trim()
  const thread = options.thread?.trim() || undefined
  const rawPaths = (options.path === undefined
    ? []
    : Array.isArray(options.path)
      ? options.path
      : [options.path]
  )
    .map((item) => item.trim())
    .filter(Boolean)

  if (thread) {
    const hasMediaArgs =
      rawPaths.length > 0 ||
      options.mode !== undefined ||
      options.sampling !== undefined ||
      options.fps !== undefined ||
      options.from !== undefined ||
      options.to !== undefined ||
      options.frames !== undefined ||
      options.audio !== undefined
    if (hasMediaArgs) {
      return {
        output:
          'Error: 线程追问只问线程里已有的内容：不要带 path、mode、sampling、fps、from、to、frames、audio；' +
          '要看别的片段或别的文件，另起一个不带 thread 的调用。',
        appendReleaseHint: true,
      }
    }
    if (!prompt) {
      return {
        output: 'Error: 需要 prompt；完整用法见 ~/.craft-agent/docs/understand-tool.md。',
        appendReleaseHint: true,
      }
    }
    return followUpUnderstandThread(options, thread, prompt)
  }

  const paths = rawPaths.map((item) => resolveRecordingPath(item, options))
  if (!paths.length || !prompt) {
    return {
      output: 'Error: 需要 path 和 prompt；完整用法见 ~/.craft-agent/docs/understand-tool.md。',
      appendReleaseHint: true,
    }
  }
  // A timeline project is a subject too: frames come from its renderer, sound from an audio-only
  // render — no need to export the cut to a video file first.
  let subjectPath = paths[0]!
  let fns = options.fns
  let prepareTranscriptAudio: UnderstandMediaOptions['prepareTranscriptAudio']
  if (paths.length === 1) {
    const timelineSource = timelineInputPathOf(rawPaths[0]!, options)
    if (timelineSource) {
      try {
        const adapter = createTimelineInputAdapter(timelineSource, {
          context: options,
          baseFns: options.fns,
          ...(options.sessionId ? { sessionId: options.sessionId } : {}),
        })
        subjectPath = adapter.sourcePath
        fns = adapter.fns
        prepareTranscriptAudio = adapter.prepareTranscriptAudio
      } catch (error) {
        return {
          output: `Error: Could not read timeline ${timelineSource}: ${error instanceof Error ? error.message : String(error)}`,
          appendReleaseHint: true,
        }
      }
    }
  }
  const queryFn = options.getQueryFn?.()
  const imageModel = options.getImageModel?.()
  const capabilities =
    options.capabilities ??
    understandCapabilities({
      connected: queryFn !== undefined,
      connectedImages: imageModel !== undefined,
    })
  const connected = omniUsesConnection()
  const ask =
    options.ask ??
    (connected ? connectedAsk(queryFn, imageModel, options.traceParentId) : undefined)
  const media = {
    path: subjectPath,
    prompt,
    capabilities,
    // The connected model does not necessarily label a picture with its moment; the prose does.
    ...(connected ? { labelsInWire: false, modelCallTraced: false } : {}),
    ...(ask ? { ask } : {}),
    ...(options.frames !== undefined
      ? { frames: options.frames === 'off' ? 0 : options.frames }
      : {}),
    ...(options.audio === false ? { audio: false } : {}),
    ...(options.mode ? { mode: options.mode } : {}),
    ...(options.sampling ? { sampling: options.sampling } : {}),
    ...(options.fps !== undefined ? { fps: options.fps } : {}),
    ...(options.from !== undefined ? { from: options.from } : {}),
    ...(options.to !== undefined ? { to: options.to } : {}),
    ...(options.masking ? { masking: options.masking } : {}),
    ...(options.audioFiltering === false ? { audioFiltering: false } : {}),
    ...(options.onEgress ? { onEgress: options.onEgress } : {}),
    ...(options.onDrillDown ? { onDrillDown: options.onDrillDown } : {}),
    ...(options.traceParentId ? { traceParentId: options.traceParentId } : {}),
    ...(options.sessionId ? { sessionId: options.sessionId } : {}),
    ...(options.workspaceRootPath ? { workspaceRootPath: options.workspaceRootPath } : {}),
    ...(options.projectId ? { projectId: options.projectId } : {}),
    ...(options.sessionWorkingDirectory
      ? { sessionWorkingDirectory: options.sessionWorkingDirectory }
      : {}),
    fns,
    ...(prepareTranscriptAudio ? { prepareTranscriptAudio } : {}),
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    ...(options.transcribe ? { transcribe: options.transcribe } : {}),
  }
  return paths.length > 1
    ? understandImages(media, paths, capabilities)
    : understandMedia(media)
}
