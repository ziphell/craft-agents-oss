/**
 * Exports, as jobs that outlive the tool call that asked for them.
 *
 * An encode takes minutes; a tool result takes one turn. So the map below is the truth: `start`
 * answers with a job while the render runs on its own promise, `status` reads the map, and a
 * settled job stays quotable for an hour so "did it land?" has an answer after the fact.
 *
 * Rows are also mirrored to a small metadata journal (`export-journal.ts`) so the next run can
 * mark an interrupted export failed, sweep its `.part` file and keep recent finished rows
 * quotable for the same hour. The film bytes still live only in the output file; nothing here
 * retries — a failed encode is a failed encode, and the cut is untouched.
 */

import { existsSync, unlinkSync } from 'node:fs'
import { basename } from 'node:path'
import type {
  ExportLoudness,
  TimelineExportHost,
  TimelineExportJob,
  TimelineExportJobInput,
  TimelineExportPlanJobInput,
} from '@craft-agent/shared/timeline/export-host'
import type { TimelineExportPlan } from '@craft-agent/shared/timeline/export-job'
import {
  pruneExportJournal,
  reconcileExportJournal,
  saveExportJournal,
} from '@craft-agent/shared/timeline/export-journal'
import { exportCutToFile, exportPlanToFile } from './edit-export'

const jobs = new Map<string, TimelineExportJob>()
/** The abort handle of a running job; absent once it settled. */
const controllers = new Map<string, AbortController>()
let sequence = 0

/** Long enough to answer after the fact, short enough not to grow forever. */
const KEEP_FINISHED_MS = 60 * 60 * 1000

/** Journal scope for this host — the hub uses its own so the two never reconcile each other. */
const JOURNAL_SCOPE = 'desktop'
let journalHydrated = false

const isActive = (job: TimelineExportJob): boolean =>
  job.status === 'queued' || job.status === 'running'

/**
 * Load the journal once on first use: completed rows from the last run stay quotable, and a row
 * left `queued`/`running` by a dead process becomes `failed` with its `.part` working file gone.
 */
function hydrateJournal(): void {
  if (journalHydrated) return
  journalHydrated = true
  try {
    for (const job of reconcileExportJournal(JOURNAL_SCOPE)) {
      jobs.set(job.id, job)
    }
  } catch {
    /* an unreadable journal must not stop exports: start with an empty table */
  }
}

/** Best-effort metadata write; the in-memory table and the file on disk remain the truth. */
function persistJob(job: TimelineExportJob): void {
  try {
    saveExportJournal(JOURNAL_SCOPE, job)
    pruneExportJournal(JOURNAL_SCOPE)
  } catch {
    /* journal is a recovery aid; never fail an export over it */
  }
}

function prune(now: number): void {
  for (const [id, job] of jobs) {
    if (!isActive(job) && job.completedAt && now - job.completedAt > KEEP_FINISHED_MS) {
      jobs.delete(id)
    }
  }
}

export const timelineExportJobs: TimelineExportHost = {
  start(input: TimelineExportJobInput): TimelineExportJob {
    hydrateJournal()
    const now = Date.now()
    sequence += 1
    const job: TimelineExportJob = {
      id: `export-${now.toString(36)}-${sequence.toString(36)}`,
      sessionId: input.sessionId,
      name: input.name,
      outPath: input.outPath,
      container: input.container,
      audioOnly: input.audioOnly === true,
      ...(input.transparent ? { transparent: true } : {}),
      status: 'queued',
      startedAt: now,
    }
    jobs.set(job.id, job)
    prune(now)
    persistJob(job)
    const controller = new AbortController()
    controllers.set(job.id, controller)

    // The render outlives this call on purpose: no await, and a rejection is a job status rather
    // than an unhandled promise.
    void (async () => {
      try {
        const result = await exportCutToFile({
          document: input.document,
          outPath: input.outPath,
          container: input.container,
          ...(input.audioOnly ? { audioOnly: true } : {}),
          ...(input.transparent ? { transparent: true } : {}),
          ...(input.options ? { options: input.options } : {}),
          pathOf: input.pathOf,
          ...(input.motionComponents ? { motionComponents: input.motionComponents } : {}),
          ...(input.fontDirectory ? { fontDirectory: input.fontDirectory } : {}),
          signal: controller.signal,
          onStart: () => {
            job.status = 'running'
            persistJob(job)
          },
          // The encoder's own number, kept on the job so `--status` can answer "how much longer?".
          onProgress: (ratio: number) => {
            const clamped = Math.max(0, Math.min(1, ratio))
            job.progress = clamped
            input.onProgress?.(clamped)
          },
        })
        const cancelled = result.cancelled === true || controller.signal.aborted
        job.status = cancelled ? 'cancelled' : result.ok ? 'completed' : 'failed'
        if (result.ok) job.duration = result.duration
        if (result.ok && result.loudness) job.loudness = result.loudness
        else if (!cancelled) job.message = result.message
      } catch (error) {
        job.status = controller.signal.aborted ? 'cancelled' : 'failed'
        if (job.status === 'failed') {
          job.message = error instanceof Error ? error.message : String(error)
        }
      } finally {
        controllers.delete(job.id)
        job.completedAt = Date.now()
        // The writer removes its `.part` file; clean up defensively too (never outPath itself —
        // a failed/cancelled re-export must leave an existing film alone).
        if (job.status === 'cancelled') {
          try {
            const part = `${job.outPath}.part`
            if (existsSync(part)) unlinkSync(part)
          } catch {
            /* the file may be held by a dying encoder; the job already says cancelled */
          }
        }
        persistJob(job)
        // A wake-up that fails must not fail the file: the render is already on disk.
        try {
          input.onFinished?.({ ...job })
        } catch {
          /* the session may be gone; the file is not */
        }
      }
    })()

    return { ...job }
  },

  /**
   * A panel's export: the plan is already flattened, so no document is needed.
   *
   * It joins the same job table (a webui tab asks the main process that also runs the sessions),
   * and therefore the same queue inside `exportPlanToFile`. `sessionId` is absent for a tab: these
   * rows are not quotable by `timeline_tool --status`, which is scoped to a conversation.
   */
  startPlan(input: TimelineExportPlanJobInput): TimelineExportJob {
    hydrateJournal()
    const now = Date.now()
    sequence += 1
    const job: TimelineExportJob = {
      id: `export-${now.toString(36)}-${sequence.toString(36)}`,
      sessionId: input.sessionId ?? '',
      ...(input.workspaceId ? { workspaceId: input.workspaceId } : {}),
      name: input.name ?? basename(input.outPath),
      outPath: input.outPath,
      container: input.container,
      audioOnly: input.audioOnly === true,
      ...(input.transparent ? { transparent: true } : {}),
      status: 'queued',
      startedAt: now,
    }
    jobs.set(job.id, job)
    prune(now)
    persistJob(job)
    const controller = new AbortController()
    controllers.set(job.id, controller)

    void (async () => {
      let message: string | undefined
      let ok = false
      let cancelled = false
      let loudness: ExportLoudness | undefined
      try {
        const result = await exportPlanToFile(
          input.plan,
          {
            outPath: input.outPath,
            container: input.container,
            ...(input.audioOnly ? { audioOnly: true } : {}),
            ...(input.transparent ? { transparent: true } : {}),
          },
          {
            signal: controller.signal,
            onStart: () => {
              job.status = 'running'
              persistJob(job)
            },
            onProgress: (ratio: number) => {
              const clamped = Math.max(0, Math.min(1, ratio))
              job.progress = clamped
              input.onProgress?.(clamped)
            },
          },
        )
        cancelled = result.cancelled === true || controller.signal.aborted
        ok = result.ok && !cancelled
        if (ok) loudness = result.loudness
        else if (!cancelled) message = result.message
      } catch (error) {
        cancelled = controller.signal.aborted
        if (!cancelled) message = error instanceof Error ? error.message : String(error)
      }
      job.status = cancelled ? 'cancelled' : ok ? 'completed' : 'failed'
      if (ok) job.duration = durationOfPlan(input.plan)
      if (ok && loudness) job.loudness = loudness
      else if (message) job.message = message
      controllers.delete(job.id)
      job.completedAt = Date.now()
      if (cancelled) {
        try {
          const part = `${job.outPath}.part`
          if (existsSync(part)) unlinkSync(part)
        } catch {
          /* the encoder may still hold it; the job already says cancelled */
        }
      }
      persistJob(job)
      try {
        input.onFinished?.({
          ok,
          path: input.outPath,
          ...(job.duration !== undefined ? { duration: job.duration } : {}),
          ...(cancelled ? { cancelled: true } : {}),
          ...(message ? { message } : {}),
          ...(job.loudness ? { loudness: job.loudness } : {}),
        })
      } catch {
        /* the tab may be gone; the file is not */
      }
    })()
    return { ...job }
  },

  status(id: string): TimelineExportJob | null {
    hydrateJournal()
    const job = jobs.get(id.trim())
    return job ? { ...job } : null
  },

  list(sessionId: string): TimelineExportJob[] {
    hydrateJournal()
    return [...jobs.values()]
      .filter((job) => job.sessionId === sessionId)
      .sort((a, b) => b.startedAt - a.startedAt)
      .map((job) => ({ ...job }))
  },

  cancel(id: string): boolean {
    hydrateJournal()
    const job = jobs.get(id.trim())
    if (!job || !isActive(job)) return false
    const controller = controllers.get(id.trim())
    if (!controller) return false
    controller.abort()
    return true
  },
}

/** The timeline's own length, as the export page renders it (gaps included). */
function durationOfPlan(plan: TimelineExportPlan): number {
  const endOf = (item: { start: number; duration: number }): number => item.start + item.duration
  return Math.max(0, ...plan.clips.map(endOf), ...plan.overlays.map(endOf))
}
