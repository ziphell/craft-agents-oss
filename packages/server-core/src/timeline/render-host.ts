/**
 * A cut's host, on a machine with no editor window.
 *
 * Four questions `timeline_tool` and the panel ask a host — what a source is, one frame of a cut, a
 * source's sound, and the finished film — are answered by the render host here instead of by
 * Electron. The seam is the same one the desktop fills (`setTimelineProbe` and friends); what changes
 * is who answers: the `craft-headless-export` launcher and its Chromium.
 *
 * `probe` needs no browser at all (MediaBunny parses a container in Node), so it runs in-process.
 * The other three spawn the launcher, one process per call, and read the JSON envelopes it prints.
 */

import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { renderClipsOf, renderItemsOf } from '@craft-agent/shared/timeline/render-clips'
import { setTimelineAudio, type TimelineAudioReader, type TimelineAudioResult } from '@craft-agent/shared/timeline/audio'
import type { LoudnessReport } from '@craft-agent/shared/timeline/loudness'
import {
  setTimelineExportHost,
  type ExportContainer,
  type ExportLoudness,
  type TimelineExportHost,
  type TimelineExportJob,
  type TimelineExportJobInput,
  type TimelineExportPlanJobInput,
} from '@craft-agent/shared/timeline/export-host'
import { exportPlanOf, type TimelineExportPlan } from '@craft-agent/shared/timeline/export-job'
import {
  pruneExportJournal,
  reconcileExportJournal,
  saveExportJournal,
} from '@craft-agent/shared/timeline/export-journal'
import { setTimelineProbe } from '@craft-agent/shared/timeline/probe'
import { probeTimelineSources } from '@craft-agent/shared/timeline/probe-node'
import { setTimelineFontProbe } from '@craft-agent/shared/timeline/font-host'
import { listInstalledFontFamilies } from '@craft-agent/shared/timeline/fonts-node'
import { setTimelineSnapshot, type TimelineSnapshotInput, type TimelineSnapshotResult } from '@craft-agent/shared/timeline/snapshot'

/** The launcher on the hub (`resources/render-host/craft-headless-export`). */
export interface TimelineLauncher {
  command: string
  /** Arguments before the verb, so a test can run the bundle on `node` instead. */
  prefixArgs?: string[]
}

export interface RenderHostTimelineOptions extends TimelineLauncher {
  /** How long one process may take before it is killed. Exports are minutes, not seconds. */
  exportTimeoutMs?: number
}

export interface TimelinePlanRequest {
  /** The cut, flattened exactly as the panel flattens it (`exportPlanOf`). */
  plan: TimelineExportPlan
  outPath: string
  container: ExportContainer
  audioOnly?: boolean
}

export interface TimelinePlanHooks {
  /** The encoder's own 0..1, from the launcher's progress lines. */
  onProgress?(ratio: number): void
  signal?: AbortSignal
}

export interface TimelinePlanResult {
  ok: boolean
  path?: string
  duration?: number
  cancelled?: boolean
  message?: string
  /** Present when the render was given a loudness target. */
  loudness?: ExportLoudness
}

/** Long enough for a feature film, short enough that a hung browser does not hold a job forever. */
const DEFAULT_EXPORT_TIMEOUT_MS = 60 * 60 * 1000

/**
 * Give this hub a cut renderer, or take it away.
 *
 * Called once at startup, when the image actually staged a render host. A host with none leaves
 * every seam unset, so `timeline_tool` refuses in words rather than handing back a half-made file.
 */
export function installRenderHostTimelineHosts(options: RenderHostTimelineOptions): () => void {
  const launcher: TimelineLauncher = {
    command: options.command,
    ...(options.prefixArgs ? { prefixArgs: options.prefixArgs } : {}),
  }

  setTimelineProbe(probeTimelineSources)
  setTimelineFontProbe(listInstalledFontFamilies)
  setTimelineSnapshot((input) => snapshotViaHost(launcher, input))
  setTimelineAudio(createAudioReader(launcher))
  setTimelineExportHost(createExportHost(launcher, options.exportTimeoutMs ?? DEFAULT_EXPORT_TIMEOUT_MS))

  return () => {
    setTimelineProbe(null)
    setTimelineFontProbe(null)
    setTimelineSnapshot(null)
    setTimelineAudio(null)
    setTimelineExportHost(null)
  }
}

/**
 * Render one flattened cut. The caller owns the file and the progress display.
 *
 * The child writes `<outPath>.part` and renames it only when the encode finishes. `signal` kills
 * the child and this side removes the `.part` too (so a kill that skipped the child's cleanup
 * leaves nothing behind); an existing film at `outPath` is never touched by a failed export.
 */
async function renderTimelinePlan(
  launcher: TimelineLauncher,
  request: TimelinePlanRequest,
  hooks: TimelinePlanHooks = {},
  timeoutMs = DEFAULT_EXPORT_TIMEOUT_MS,
): Promise<TimelinePlanResult> {
  const dir = mkdtempSync(join(tmpdir(), 'craft-timeline-export-'))
  const jobPath = join(dir, 'job.json')
  try {
    writeFileSync(
      jobPath,
      JSON.stringify({
        clips: request.plan.clips,
        overlays: request.plan.overlays,
        ...(request.plan.audioOverlays ? { audioOverlays: request.plan.audioOverlays } : {}),
        width: request.plan.width,
        height: request.plan.height,
        fps: request.plan.fps,
        ...(request.plan.duration !== undefined ? { duration: request.plan.duration } : {}),
        ...(request.plan.videoBitrate !== undefined
          ? { videoBitrate: request.plan.videoBitrate }
          : {}),
        ...(request.plan.quality !== undefined ? { quality: request.plan.quality } : {}),
        ...(request.plan.loudnessTarget !== undefined
          ? { loudnessTarget: request.plan.loudnessTarget }
          : {}),
        ...(request.plan.motionComponents ? { motionComponents: request.plan.motionComponents } : {}),
        ...(request.plan.fontDirectory ? { fontDirectory: request.plan.fontDirectory } : {}),
        container: request.container,
        audioOnly: request.audioOnly === true,
      }),
      'utf8',
    )
    mkdirSync(dirname(request.outPath), { recursive: true })

    const answer = await runChild(
      launcher,
      ['--timeline-export', jobPath, '--out', request.outPath],
      {
        timeoutMs,
        ...(hooks.signal ? { signal: hooks.signal } : {}),
        onLine: (line) => {
          const event = parseJsonLine(line)
          if (event?.event === 'progress') {
            const ratio = Number(event.ratio)
            if (Number.isFinite(ratio)) hooks.onProgress?.(Math.max(0, Math.min(1, ratio)))
          }
        },
      },
    )

    if (answer.cancelled) {
      await removeQuietly(`${request.outPath}.part`)
      return { ok: false, cancelled: true, message: 'cancelled' }
    }
    const last = lastEnvelope(answer.lines)
    if (last?.status !== 'ok') {
      await removeQuietly(`${request.outPath}.part`)
      return {
        ok: false,
        message: answer.timeout
          ? `the render took longer than ${Math.round(timeoutMs / 1000)}s`
          : String(last?.message ?? last?.error ?? answer.stderr ?? 'the render failed'),
      }
    }
    return {
      ok: true,
      path: request.outPath,
      duration: Number(last.duration) || planDuration(request.plan),
      ...(last.loudness && typeof last.loudness === 'object'
        ? { loudness: last.loudness as ExportLoudness }
        : {}),
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/**
 * `timeline_tool export`, as jobs that outlive the tool call.
 *
 * The map is the truth while the host runs (an encode is minutes), and a settled job stays
 * quotable for an hour. Rows are mirrored to the small metadata journal so a restarted host can
 * mark an interrupted export failed, sweep its `.part` file and keep recent finished rows
 * quotable; the film bytes never enter the journal.
 */
function createExportHost(launcher: TimelineLauncher, timeoutMs: number): TimelineExportHost {
  const jobs = new Map<string, TimelineExportJob>()
  const controllers = new Map<string, AbortController>()
  let sequence = 0
  const keepFinishedMs = 60 * 60 * 1000
  const JOURNAL_SCOPE = 'hub'
  let journalHydrated = false

  const isActive = (job: TimelineExportJob): boolean =>
    job.status === 'queued' || job.status === 'running'

  /** Load the journal once: interrupted rows become failed (their .part swept), recent rows hydrate. */
  const hydrateJournal = (): void => {
    if (journalHydrated) return
    journalHydrated = true
    try {
      for (const job of reconcileExportJournal(JOURNAL_SCOPE)) jobs.set(job.id, job)
    } catch {
      /* an unreadable journal must not stop exports */
    }
  }

  const persistJob = (job: TimelineExportJob): void => {
    try {
      saveExportJournal(JOURNAL_SCOPE, job)
      pruneExportJournal(JOURNAL_SCOPE)
    } catch {
      /* journal is a recovery aid; never fail an export over it */
    }
  }

  const prune = (now: number): void => {
    for (const [id, job] of jobs) {
      if (!isActive(job) && job.completedAt && now - job.completedAt > keepFinishedMs) jobs.delete(id)
    }
  }

  /** One row in the table, plus the handle that can stop it. */
  const begin = (input: {
    sessionId?: string
    workspaceId?: string
    name?: string
    outPath: string
    container: ExportContainer
    audioOnly?: boolean
  }): { job: TimelineExportJob; controller: AbortController } => {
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
      status: 'running',
      startedAt: now,
    }
    jobs.set(job.id, job)
    prune(now)
    persistJob(job)
    const controller = new AbortController()
    controllers.set(job.id, controller)
    return { job, controller }
  }

  /**
   * Close a row and sweep a cancelled render's `.part` file (the writer only renames onto the
   * final path when finished, so an existing film there is left alone). A failed export's
   * `.part` is removed by the writer too; the message says why.
   */
  const finish = (
    job: TimelineExportJob,
    outcome: { ok: boolean; cancelled: boolean; end?: number; message?: string; loudness?: ExportLoudness },
  ): void => {
    job.status = outcome.cancelled ? 'cancelled' : outcome.ok ? 'completed' : 'failed'
    if (outcome.ok) job.duration = outcome.end
    if (outcome.ok && outcome.loudness) job.loudness = outcome.loudness
    else if (!outcome.cancelled && outcome.message) job.message = outcome.message
    controllers.delete(job.id)
    job.completedAt = Date.now()
    if (outcome.cancelled) {
      try {
        const part = `${job.outPath}.part`
        if (existsSync(part)) unlinkSync(part)
      } catch {
        /* the encoder may still hold it; the job already says cancelled */
      }
    }
    persistJob(job)
  }

  /**
   * Run one plan through the launcher and answer what happened.
   *
   * `notify` is for a caller watching this particular render (a browser tab's progress bar); the
   * job row is for the table `--status` reads. Both get the encoder's own number.
   */
  const render = async (
    job: TimelineExportJob,
    controller: AbortController,
    plan: TimelineExportPlan,
    notify?: (ratio: number) => void,
  ): Promise<{ ok: boolean; cancelled: boolean; end?: number; message?: string; loudness?: ExportLoudness }> => {
    const result = await renderTimelinePlan(
      launcher,
      {
        plan,
        outPath: job.outPath,
        container: job.container,
        ...(job.audioOnly ? { audioOnly: true } : {}),
      },
      {
        signal: controller.signal,
        onProgress: (ratio) => {
          const clamped = Math.max(0, Math.min(1, ratio))
          job.progress = clamped
          notify?.(clamped)
        },
      },
      timeoutMs,
    )
    const cancelled = result.cancelled === true || controller.signal.aborted
    return {
      ok: result.ok && !cancelled,
      cancelled,
      end: result.duration,
      message: result.message,
      ...(result.ok && result.loudness ? { loudness: result.loudness } : {}),
    }
  }

  return {
    start(input: TimelineExportJobInput): TimelineExportJob {
      const { job, controller } = begin(input)
      void (async () => {
        let outcome: { ok: boolean; cancelled: boolean; end?: number; message?: string }
        try {
          const plan = exportPlanOf(input.document, input.pathOf, input.options)
          if (input.motionComponents && Object.keys(input.motionComponents).length > 0) {
            plan.motionComponents = input.motionComponents
          }
          if (input.fontDirectory) plan.fontDirectory = input.fontDirectory
          outcome = await render(job, controller, plan)
        } catch (error) {
          outcome = {
            ok: false,
            cancelled: controller.signal.aborted,
            message: error instanceof Error ? error.message : String(error),
          }
        }
        finish(job, outcome)
        try {
          input.onFinished?.({ ...job })
        } catch {
          /* the session may be gone; the file is not */
        }
      })()
      return { ...job }
    },

    /**
     * A plan the caller already flattened (a browser tab's export).
     *
     * Same table and same launcher as `start`; the only difference is that this side did not need
     * the document. It is the hub's answer to the RPC door — no host falls back to another.
     */
    startPlan(input: TimelineExportPlanJobInput): TimelineExportJob {
      const { job, controller } = begin(input)
      void (async () => {
        let outcome: { ok: boolean; cancelled: boolean; end?: number; message?: string }
        try {
          outcome = await render(job, controller, input.plan, input.onProgress)
        } catch (error) {
          outcome = {
            ok: false,
            cancelled: controller.signal.aborted,
            message: error instanceof Error ? error.message : String(error),
          }
        }
        finish(job, outcome)
        try {
          input.onFinished?.({
            ok: outcome.ok,
            path: job.outPath,
            ...(job.duration !== undefined ? { duration: job.duration } : {}),
            ...(outcome.cancelled ? { cancelled: true } : {}),
            ...(job.message ? { message: job.message } : {}),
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
}

function createAudioReader(launcher: TimelineLauncher): TimelineAudioReader {
  return async (path, options): Promise<TimelineAudioResult> => {
    const args = ['--timeline-audio', path, '--json']
    if (options?.bucketSeconds !== undefined) args.push('--bucket', String(options.bucketSeconds))
    const answer = await runChild(launcher, args, { timeoutMs: 60_000 })
    const parsed = lastEnvelope(answer.lines)
    if (parsed?.status !== 'ok' || !Array.isArray(parsed.rms)) {
      return {
        ok: false,
        message: answer.timeout
          ? 'decoding the sound took longer than 60s'
          : String(parsed?.message ?? answer.stderr ?? 'the audio decoder failed'),
      }
    }
    return {
      ok: true,
      levels: {
        duration: Number(parsed.duration) || 0,
        bucketSeconds: Number(parsed.bucket_seconds) || 0.01,
        rms: Float32Array.from(parsed.rms as number[]),
        ...(parsed.loudness && typeof parsed.loudness === 'object'
          ? { loudness: parsed.loudness as LoudnessReport }
          : {}),
      },
    }
  }
}

async function snapshotViaHost(launcher: TimelineLauncher, input: TimelineSnapshotInput): Promise<TimelineSnapshotResult> {
  const dir = mkdtempSync(join(tmpdir(), 'craft-timeline-snapshot-'))
  const jobPath = join(dir, 'job.json')
  try {
    const clips = renderClipsOf(input.document)
    writeFileSync(
      jobPath,
      JSON.stringify({
        // Sources become absolute here: the page has no project folder and no roots.
        clips: clips.map((clip) => ({ ...clip, path: input.pathOf(clip.path) })),
        overlays: renderItemsOf(input.document).map((overlay) =>
          overlay.src ? { ...overlay, src: input.pathOf(overlay.src) } : overlay,
        ),
        width: input.document.settings.width,
        height: input.document.settings.height,
        at: Math.max(0, input.at),
        ...(input.maxEdge ? { maxEdge: input.maxEdge } : {}),
        ...(input.motionComponents ? { motionComponents: input.motionComponents } : {}),
        ...(input.fontDirectory ? { fontDirectory: input.fontDirectory } : {}),
      }),
      'utf8',
    )
    mkdirSync(dirname(input.outPath), { recursive: true })
    const answer = await runChild(launcher, ['--timeline-snapshot', jobPath, '--out', input.outPath], {
      timeoutMs: 60_000,
    })
    const parsed = lastEnvelope(answer.lines)
    if (parsed?.status !== 'ok') {
      return {
        ok: false,
        message: answer.timeout
          ? 'drawing the frame took longer than 60s'
          : String(parsed?.message ?? answer.stderr ?? 'the snapshot host failed'),
      }
    }
    return {
      ok: true,
      path: input.outPath,
      width: Number(parsed.width) || undefined,
      height: Number(parsed.height) || undefined,
      ...(Array.isArray(parsed.warnings) && parsed.warnings.length
        ? { warnings: parsed.warnings.map(String) }
        : {}),
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

interface ChildAnswer {
  lines: string[]
  stderr: string
  cancelled: boolean
  timeout: boolean
}

/** One launcher process; answers every JSON line it printed, plus how it ended. */
function runChild(
  launcher: TimelineLauncher,
  args: string[],
  options: {
    timeoutMs: number
    signal?: AbortSignal
    onLine?(line: string): void
  },
): Promise<ChildAnswer> {
  return new Promise<ChildAnswer>((resolve) => {
    const lines: string[] = []
    let stderr = ''
    let cancelled = false
    let settled = false
    let child: ChildProcess | null = null

    const finish = (answer: Omit<ChildAnswer, 'lines' | 'stderr'>): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      options.signal?.removeEventListener('abort', onAbort)
      resolve({ lines, stderr: stderr.trim(), ...answer })
    }

    let terminated = false
    const kill = (): void => {
      if (!child || terminated) return
      terminated = true
      child.kill('SIGTERM')
      // A browser holding the encoder can ignore SIGTERM; the page is gone either way.
      setTimeout(() => {
        if (child && child.exitCode === null) child.kill('SIGKILL')
      }, 2_000).unref?.()
    }

    const onAbort = (): void => {
      cancelled = true
      kill()
      finish({ cancelled: true, timeout: false })
    }

    const timer = setTimeout(() => {
      kill()
      finish({ cancelled: false, timeout: true })
    }, options.timeoutMs)
    timer.unref?.()

    try {
      child = spawn(launcher.command, [...(launcher.prefixArgs ?? []), ...args], { stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (error) {
      stderr = error instanceof Error ? error.message : String(error)
      finish({ cancelled: false, timeout: false })
      return
    }

    if (options.signal) {
      if (options.signal.aborted) onAbort()
      else options.signal.addEventListener('abort', onAbort, { once: true })
    }

    let buffered = ''
    child.stdout?.on('data', (chunk: Buffer) => {
      buffered += chunk.toString('utf8')
      let at = buffered.indexOf('\n')
      while (at >= 0) {
        const line = buffered.slice(0, at).trim()
        buffered = buffered.slice(at + 1)
        if (line) {
          lines.push(line)
          options.onLine?.(line)
        }
        at = buffered.indexOf('\n')
      }
    })
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8')
    })
    child.on('error', (error) => {
      stderr += `\n${error.message}`
      finish({ cancelled, timeout: false })
    })
    child.on('close', () => {
      const line = buffered.trim()
      if (line) {
        lines.push(line)
        options.onLine?.(line)
      }
      finish({ cancelled, timeout: false })
    })
  })
}

function parseJsonLine(line: string): Record<string, unknown> | null {
  const trimmed = line.trim()
  if (!trimmed.startsWith('{')) return null
  try {
    return JSON.parse(trimmed) as Record<string, unknown>
  } catch {
    return null
  }
}

/** The last JSON line that carries a status — progress lines are JSON too. */
function lastEnvelope(lines: string[]): Record<string, unknown> | null {
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const parsed = parseJsonLine(lines[index]!)
    if (parsed && typeof parsed.status === 'string') return parsed
  }
  return null
}

function planDuration(plan: TimelineExportPlan): number {
  const endOf = (item: { start: number; duration: number }): number => item.start + item.duration
  return Math.max(
    plan.duration ?? 0,
    ...plan.clips.map(endOf),
    ...plan.overlays.map(endOf),
    ...(plan.audioOverlays ?? []).map(endOf),
  )
}

async function removeQuietly(path: string): Promise<void> {
  if (!existsSync(path)) return
  await unlink(path).catch(() => undefined)
}
