/**
 * `understand_tool` — one model question about a recording, on either backend.
 *
 * This is its own door on purpose. A tool that decodes locally for some commands and asks a model
 * for another has no single surface: the trace cannot say whether plaintext left, masking policy
 * differs per command, and the help mixes two subjects. `recording_tool` stays local; asking is
 * this one call, with a fixed `llm` egress.
 */

import type { BrowserCommandResult } from './command-cli.ts'
import { getDocContent } from '../docs/index.ts'
import { resolveRecordingPath, type RecordingPathContext } from './recording-commands.ts'
import type { BrowserPaneFns } from './browser-pane.ts'
import type { TraceDrillDownEvent, TraceEgressEvent } from './trace-hook.ts'
import {
  understandMedia,
  type UnderstandMode,
  type UnderstandSampling,
  type UnderstandMediaOptions,
} from './understand-media.ts'
import type { UnderstandCapabilities } from '../media/workspace-model.ts'

export interface UnderstandRunOptions extends RecordingPathContext {
  /** `true` returns the guide instead of asking a model; `path` and `prompt` are then ignored. */
  help?: boolean
  /** The recording to read; a relative path counts from the conversation folder. Required unless `help`. */
  path?: string
  /** The question. Required unless `help`. */
  prompt?: string
  /** Injected by a test; the guide text a `help` call returns. */
  guideText?: string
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
  /** Required unless `help`: the decoder this host has (a pane, or a hub's render host). */
  fns?: Pick<BrowserPaneFns, 'sampleVideo' | 'extractAudio'>
  masking?: UnderstandMediaOptions['masking']
  /** Whether raw audio is kept off cloud routes. Missing means on. */
  audioFiltering?: boolean
  fetchImpl?: typeof fetch
  /** Injected by a test; production reads the person's settings. */
  capabilities?: UnderstandCapabilities
  ask?: UnderstandMediaOptions['ask']
  transcribe?: UnderstandMediaOptions['transcribe']
  /** Report the model hand-off at the moment it happens. */
  onEgress?: (event: TraceEgressEvent) => void
  /** Report the inner request/answer, so it becomes a drill-down span. */
  onDrillDown?: (event: TraceDrillDownEvent) => void
  /** The span this operation opened; its model calls nest under it. */
  traceParentId?: string
}

/** Ask one model question about a recording, resolving the path the same way the decoder door does. */
export async function executeUnderstandTool(options: UnderstandRunOptions): Promise<BrowserCommandResult> {
  // `help: true` is the door's own manual: the guide a reader would otherwise have to find and
  // open, printed in the reply. It spends no model call and resolves no file.
  if (options.help) {
    const text = options.guideText ?? getDocContent('understand-tools.md')
    return {
      output: text ?? 'Error: 指南读不到（~/.craft-agent/docs/understand-tools.md）。',
      appendReleaseHint: false,
    }
  }
  const path = options.path?.trim()
  const prompt = options.prompt?.trim()
  if (!path || !prompt) {
    return {
      output: 'Error: 需要 path 和 prompt；想先看用法就调用 help: true。',
      appendReleaseHint: true,
    }
  }
  if (!options.fns) {
    return {
      output:
        'Error: 读录像需要一个解码器：帧由 Chromium 解出——桌面的隐藏窗口，或 hub 的 render host。' +
        '这台机器两者都没有。',
      appendReleaseHint: true,
    }
  }
  return understandMedia({
    path: resolveRecordingPath(path, options),
    prompt,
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
    ...(options.capabilities ? { capabilities: options.capabilities } : {}),
    ...(options.ask ? { ask: options.ask } : {}),
    ...(options.transcribe ? { transcribe: options.transcribe } : {}),
  })
}
