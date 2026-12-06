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
  understandMedia,
  type UnderstandMode,
  type UnderstandMediaOptions,
} from './understand-media.ts'
import type { UnderstandCapabilities } from '../media/workspace-model.ts'

export interface UnderstandRunOptions extends RecordingPathContext {
  /** The recording to read; a relative path counts from the conversation folder. */
  path: string
  prompt: string
  /** `undefined` means four frames when there is a picture; `'off'` ignores the picture. */
  frames?: number | 'off'
  /** `false` ignores the soundtrack. */
  audio?: boolean
  /** `auto` by default; an explicit route is refused when its requirements are unmet. */
  mode?: UnderstandMode
  fns: Pick<BrowserPaneFns, 'sampleVideo' | 'extractAudio'>
  masking?: UnderstandMediaOptions['masking']
  fetchImpl?: typeof fetch
  /** Injected by a test; production reads the person's settings. */
  capabilities?: UnderstandCapabilities
  ask?: UnderstandMediaOptions['ask']
  askText?: UnderstandMediaOptions['askText']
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
  return understandMedia({
    path: resolveRecordingPath(options.path, options),
    prompt: options.prompt,
    ...(options.frames !== undefined
      ? { frames: options.frames === 'off' ? 0 : options.frames }
      : {}),
    ...(options.audio === false ? { audio: false } : {}),
    ...(options.mode ? { mode: options.mode } : {}),
    ...(options.masking ? { masking: options.masking } : {}),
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
    ...(options.askText ? { askText: options.askText } : {}),
    ...(options.transcribe ? { transcribe: options.transcribe } : {}),
  })
}
