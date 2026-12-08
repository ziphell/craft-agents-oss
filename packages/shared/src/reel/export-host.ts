/**
 * A whole cut, rendered by whoever owns an encoder — as a job, not a call.
 *
 * An encode is minutes, not milliseconds, so the tool layer does not wait for it: `start` returns
 * at once with a job, `status` answers what happened, and the host calls `onFinished` when the
 * encode settles. That last callback is how a conversation hears back — the desktop turns it into
 * a hidden system message, so the agent can say the film is ready instead of the person finding a
 * file by accident.
 *
 * The counterpart of `snapshot.ts`: same seam, different answer. A host with no encoder leaves
 * this unset and `export` refuses in words.
 */

import type { EditDocument } from './document.ts'
import type { ReelExportPlan } from './export-job.ts'
import type { ExportSettings } from './export-presets.ts'

export type ExportContainer = 'mp4' | 'webm' | 'mp3'

export type ReelExportStatus = 'running' | 'completed' | 'failed' | 'cancelled'

/** What one render needs, whoever starts it. */
export interface ReelExportInput {
  document: EditDocument
  /** Absolute path the file is written to. Its directory is created when missing. */
  outPath: string
  container: ExportContainer
  /** Mix the sound and write no picture (`.m4a` in an MP4 container). */
  audioOnly?: boolean
  /** A project-relative source, resolved to the file on disk by the caller that knows the roots. */
  pathOf: (src: string) => string
  /** Delivery spec (size / frame rate / bitrate / quality). Omitted means the composition's own. */
  options?: ExportSettings
  /** Aborting stops the encode; a cancelled render is not a failed one. */
  signal?: AbortSignal
  /** 0..1, as the encoder reports it — the answer to "how much longer?". */
  onProgress?: (ratio: number) => void
}

export interface ReelExportResult {
  ok: boolean
  /** Absolute path of the file, when `ok`. */
  path?: string
  /** Seconds of timeline rendered. */
  duration?: number
  /** The caller asked to stop, so `ok` is false by intent rather than by fault. */
  cancelled?: boolean
  message?: string
}

export interface ReelExportJob {
  id: string
  /** The conversation that asked, so `status` can answer for one session only. */
  sessionId: string
  /** The cut's own name, for the message a wake-up writes. */
  name: string
  outPath: string
  container: ExportContainer
  audioOnly: boolean
  status: ReelExportStatus
  startedAt: number
  /** 0..1 while running — the encoder's own number, not an estimate. */
  progress?: number
  completedAt?: number
  /** Seconds of timeline rendered, once `completed`. */
  duration?: number
  /** Why it failed, once `failed`. */
  message?: string
}

export interface ReelExportJobInput extends ReelExportInput {
  sessionId: string
  name: string
  /** Called once the job settles. The host uses it to wake the session. */
  onFinished?: (job: ReelExportJob) => void
}

/**
 * A cut already flattened — what a panel sends.
 *
 * The panel holds the document and has already turned it into the render plan; the host only needs
 * the plan, an output path, and the encoder. This is the same plan `reel_tool export` builds, so
 * the browser's button and the agent's command render one film.
 */
export interface ReelExportPlanJobInput {
  plan: ReelExportPlan
  outPath: string
  container: ExportContainer
  audioOnly?: boolean
  /** The conversation that asked, when there is one; a browser tab has none. */
  sessionId?: string
  /** For the job row (a filename is a fine default). */
  name?: string
  onProgress?(ratio: number): void
  /** Called once the file is complete, cancelled, or the render failed. */
  onFinished?(result: {
    ok: boolean
    path: string
    duration?: number
    cancelled?: boolean
    message?: string
  }): void
}

export interface ReelExportHost {
  /** Start the encode and return at once; nobody waits for the file here. */
  start(input: ReelExportJobInput): ReelExportJob
  /**
   * Render a plan the caller already flattened (a panel's export).
   *
   * Optional: a host that only speaks documents (the hub's render host, which receives a document
   * from `reel_tool`) omits it. A host that owns the encoder — the desktop — implements it, so a
   * browser tab served by the same app can export without a second renderer.
   */
  startPlan?(input: ReelExportPlanJobInput): void
  status(id: string): ReelExportJob | null
  /** Every job this conversation started, newest first. */
  list(sessionId: string): ReelExportJob[]
  /** Ask a running encode to stop. False when there is nothing to stop. */
  cancel(id: string): boolean
}

let installed: ReelExportHost | null = null

/** Give the tools a way to render a cut, or take it away (`null`) on a host that cannot. */
export function setReelExportHost(host: ReelExportHost | null): void {
  installed = host
}

/** The encoder in force, or null when this host has none. */
export function reelExportHost(): ReelExportHost | null {
  return installed
}
