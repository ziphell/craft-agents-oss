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
import type { TimelineExportPlan } from './export-job.ts'
import type { MotionComponentSource } from './motion-component.ts'
import type { ExportSettings } from './export-presets.ts'

export type ExportContainer = 'mp4' | 'webm' | 'mp3' | 'gif' | 'webp'

export type TimelineExportStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled'

/** What one render needs, whoever starts it. */
export interface TimelineExportInput {
  document: EditDocument
  /** Absolute path the file is written to. Its directory is created when missing. */
  outPath: string
  container: ExportContainer
  /** Mix the sound and write no picture (`.m4a` in an MP4 container). */
  audioOnly?: boolean
  /** Keep the alpha channel as WebM VP9/VP8 alpha side data (overlay material). WebM only. */
  transparent?: boolean
  /** A project-relative source, resolved to the file on disk by the caller that knows the roots. */
  pathOf: (src: string) => string
  /** Delivery spec (size / frame rate / bitrate / quality). Omitted means the composition's own. */
  options?: ExportSettings
  /** Motion component sources referenced by the document; read from the bundle's `templates/`. */
  motionComponents?: Record<string, MotionComponentSource>
  /** Absolute directory holding the project's font files (`<workspace>/timelines/fonts`). */
  fontDirectory?: string
  /** Aborting stops the encode; a cancelled render is not a failed one. */
  signal?: AbortSignal
  /** The render left the queue and is about to encode. */
  onStart?: () => void
  /** 0..1, as the encoder reports it — the answer to "how much longer?". */
  onProgress?: (ratio: number) => void
}

/**
 * How loud the rendered sound came out, when the export was asked to hit a LUFS target.
 *
 * Measured on the final rendered mix (after the make-up gain and the peak limiter); the loudness
 * analysis tool decodes the finished file and reports the same BS.1770 number for it.
 */
export interface ExportLoudness {
  /** Requested integrated loudness in LUFS. */
  target: number
  /** The rendered mix's gated integrated loudness; null when it has no measurable block. */
  integratedLufs: number | null
  /** The rendered mix's largest stored sample, in dBFS; null when silent. */
  samplePeakDbfs: number | null
}

export interface TimelineExportResult {
  ok: boolean
  /** Absolute path of the file, when `ok`. */
  path?: string
  /** Seconds of timeline rendered. */
  duration?: number
  /** The caller asked to stop, so `ok` is false by intent rather than by fault. */
  cancelled?: boolean
  message?: string
  /** Present when the render was given a loudness target. */
  loudness?: ExportLoudness
}

export interface TimelineExportJob {
  id: string
  /** The conversation that asked, so `status` can answer for one session only. */
  sessionId: string
  /** The workspace whose panel started this render; empty for a conversation's own export. */
  workspaceId?: string
  /** The cut's own name, for the message a wake-up writes. */
  name: string
  outPath: string
  container: ExportContainer
  audioOnly: boolean
  /** The encode keeps the alpha channel (WebM overlay export). */
  transparent?: boolean
  status: TimelineExportStatus
  startedAt: number
  /** 0..1 while running — the encoder's own number, not an estimate. */
  progress?: number
  completedAt?: number
  /** Seconds of timeline rendered, once `completed`. */
  duration?: number
  /** What the sound came out as, when the export was given a loudness target. */
  loudness?: ExportLoudness
  /** Why it failed, once `failed`. */
  message?: string
}

export interface TimelineExportJobInput extends TimelineExportInput {
  sessionId: string
  name: string
  /** Called once the job settles. The host uses it to wake the session. */
  onFinished?: (job: TimelineExportJob) => void
}

/**
 * A cut already flattened — what a panel sends.
 *
 * The panel holds the document and has already turned it into the render plan; the host only needs
 * the plan, an output path, and the encoder. This is the same plan `timeline_tool export` builds, so
 * the browser's button and the agent's command render one film.
 */
export interface TimelineExportPlanJobInput {
  plan: TimelineExportPlan
  outPath: string
  container: ExportContainer
  audioOnly?: boolean
  /** Keep the alpha channel (WebM only). */
  transparent?: boolean
  /** The conversation that asked, when there is one; a browser tab has none. */
  sessionId?: string
  /** The workspace this panel export belongs to, so its task list is scoped to one workspace. */
  workspaceId?: string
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
    loudness?: ExportLoudness
  }): void
}

export interface TimelineExportHost {
  /** Start the encode and return at once; nobody waits for the file here. */
  start(input: TimelineExportJobInput): TimelineExportJob
  /**
   * Render a plan the caller already flattened (a panel's export).
   *
   * Optional: a host that only speaks documents (the hub's render host, which receives a document
   * from `timeline_tool`) omits it. A host that owns the encoder — the desktop — implements it, so a
   * browser tab served by the same app can export without a second renderer.
   */
  startPlan?(input: TimelineExportPlanJobInput): TimelineExportJob
  status(id: string): TimelineExportJob | null
  /** Every job this conversation started, newest first. */
  list(sessionId: string): TimelineExportJob[]
  /** Ask a running encode to stop. False when there is nothing to stop. */
  cancel(id: string): boolean
}

let installed: TimelineExportHost | null = null

/** Give the tools a way to render a cut, or take it away (`null`) on a host that cannot. */
export function setTimelineExportHost(host: TimelineExportHost | null): void {
  installed = host
}

/** The encoder in force, or null when this host has none. */
export function timelineExportHost(): TimelineExportHost | null {
  return installed
}
