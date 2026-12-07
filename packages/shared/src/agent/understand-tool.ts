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
import type { BrowserPaneFns } from './browser-pane.ts'
import type { TraceDrillDownEvent, TraceEgressEvent } from './trace-hook.ts'
import {
  understandImages,
  understandMedia,
  type UnderstandMode,
  type UnderstandSampling,
  type UnderstandMediaOptions,
} from './understand-media.ts'
import {
  understandCapabilities,
  type OmniModelAnswer,
  type OmniModelRequest,
  type UnderstandCapabilities,
} from '../media/workspace-model.ts'
import { omniUsesConnection } from '../media/omni.ts'
import type { LLMQueryImage, LlmQueryFn } from './llm-tool.ts'

export interface UnderstandRunOptions extends RecordingPathContext {
  /**
   * What to read — one recording, one image, or several images. Relative paths count from the
   * conversation folder; an array is accepted for pictures only.
   */
  path: string | string[]
  /** The question. */
  prompt: string
  /** `undefined` means four frames when there is a picture; `'off'` ignores the picture. */
  frames?: number | 'off'
  /** `false` ignores the soundtrack. */
  audio?: boolean
  /** `auto` by default; an explicit route is refused when its requirements are unmet. */
  mode?: UnderstandMode
  /** How frames are picked; `auto` samples movement, falling back to an even spread. */
  sampling?: UnderstandSampling
  /** With `timeline`: one frame every 1/fps seconds. Capped by `frames`. */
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
    try {
      const result = await queryFn({
        prompt: request.instruction,
        // File the inner call under this tool's span, as itself rather than as `call_llm`.
        traceOrigin: 'understand',
        ...(traceParentId ? { traceParentId } : {}),
        ...(images.length ? { images, ...(imageModel ? { model: imageModel } : {}) } : {}),
      })
      return {
        ok: true,
        text: result.text,
        ...(result.model ? { model: result.model } : {}),
      }
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) }
    }
  }
}

/** Ask one model question about a recording, resolving the path the same way the decoder door does. */
export async function executeUnderstandTool(options: UnderstandRunOptions): Promise<BrowserCommandResult> {
  const rawPaths = (Array.isArray(options.path) ? options.path : [options.path])
    .map((item) => item.trim())
    .filter(Boolean)
  const paths = rawPaths.map((item) => resolveRecordingPath(item, options))
  const prompt = options.prompt.trim()
  if (!paths.length || !prompt) {
    return {
      output: 'Error: 需要 path 和 prompt；完整用法见 ~/.craft-agent/docs/understand-tool.md。',
      appendReleaseHint: true,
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
    path: paths[0]!,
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
    fns: options.fns,
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    ...(options.transcribe ? { transcribe: options.transcribe } : {}),
  }
  return paths.length > 1
    ? understandImages(media, paths, capabilities)
    : understandMedia(media)
}
