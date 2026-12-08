/**
 * Speech, as cues — a seam the agent runtime fills.
 *
 * The reel handler lives in a dependency-light package (it must run where the renderer can import
 * it), while recognition lives with the media providers and the person's speech settings. So the
 * handler asks this seam and the agent side answers, the same way snapshot and export already work.
 *
 * A host with no recogniser leaves it unset and `reel_tool subtitles --auto` refuses in words
 * instead of pretending the file was silent.
 */

import type { SubtitleCue } from './srt.ts'

export interface ReelTranscribeInput {
  /** The conversation asking, so the host can read that session's masking and decoder settings. */
  sessionId: string
  /** The workspace root, which is how a relative source and the session folder are resolved. */
  workspaceRootPath: string
  /** Absolute path to a video or audio file. */
  path: string
  /** A language hint (`zh`, `en`, `yue`…); omitted lets the recogniser decide. */
  language?: string
}

export interface ReelTranscribeResult {
  ok: boolean
  /** Source seconds from the start of the file. A clip maps them onto the timeline. */
  cues?: SubtitleCue[]
  message?: string
}

export type ReelTranscriber = (input: ReelTranscribeInput) => Promise<ReelTranscribeResult>

let installed: ReelTranscriber | null = null

/** Give the reel tool a recogniser, or take it away on a host that has none. */
export function setReelTranscriber(transcriber: ReelTranscriber | null): void {
  installed = transcriber
}

/** The recogniser in force, or null when this host cannot transcribe. */
export function reelTranscriber(): ReelTranscriber | null {
  return installed
}
