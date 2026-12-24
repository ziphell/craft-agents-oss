/**
 * A lightweight on-disk journal for timeline exports — only metadata, never film bytes.
 *
 * The in-memory job table is the truth while the host runs; this journal lets the next run of
 * the same host (desktop main process, hub render host) reconcile what a crash left behind:
 * an export recorded as `queued`/`running` whose owner process is gone becomes `failed`
 * ("interrupted") and its `<outPath>.part` working file is removed, and recently finished rows
 * stay quotable for the retention window after a restart. It is not resumable: the encode died
 * with the old process.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { resolveConfigDir } from '../config/paths.ts'
import type { TimelineExportJob } from './export-host.ts'

/** How long a finished row stays quotable (and on disk) after its completion. */
export const EXPORT_JOURNAL_TTL_MS = 60 * 60 * 1000

export interface ExportJournalRecord extends TimelineExportJob {
  /** Process that owns (or owned) the running encode; stale entries are reconciled against it. */
  pid?: number
  updatedAt?: number
}

const safeScope = (scope: string): string => scope.replace(/[^A-Za-z0-9_-]/g, '_') || 'default'

const safeId = (id: string): string => id.replace(/[^A-Za-z0-9_-]/g, '_')

/** Directory holding one host scope's job records (`<config>/export-jobs/<scope>`). */
export function exportJournalDir(scope: string): string {
  return join(resolveConfigDir(), 'export-jobs', safeScope(scope))
}

function journalPath(scope: string, id: string): string {
  return join(exportJournalDir(scope), `${safeId(id)}.json`)
}

function writeRecord(scope: string, record: ExportJournalRecord): void {
  const dir = exportJournalDir(scope)
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const path = journalPath(scope, record.id)
  const tmp = `${path}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(record), { mode: 0o600 })
  renameSync(tmp, path)
}

function isActiveJob(job: Pick<TimelineExportJob, 'status'>): boolean {
  return job.status === 'queued' || job.status === 'running'
}

function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    // EPERM means the process exists but belongs to someone else; ESRCH means it is gone.
    return (error as NodeJS.ErrnoException)?.code === 'EPERM'
  }
}

function toJob(record: ExportJournalRecord): TimelineExportJob {
  const copy: TimelineExportJob & { pid?: number; updatedAt?: number } = { ...record }
  delete copy.pid
  delete copy.updatedAt
  return copy
}

/**
 * Write (or replace) one job record atomically. Callers treat failures as non-fatal: the
 * in-memory table and the output file are the truth, the journal is only a recovery aid.
 */
export function saveExportJournal(scope: string, job: TimelineExportJob, pid: number = process.pid): void {
  writeRecord(scope, { ...job, pid, updatedAt: Date.now() })
}

/** Every readable record in a scope, newest recorded first; corrupt/temporary files are skipped. */
export function readExportJournal(scope: string): ExportJournalRecord[] {
  let names: string[]
  try {
    names = readdirSync(exportJournalDir(scope))
  } catch {
    return []
  }
  const out: ExportJournalRecord[] = []
  for (const name of names) {
    if (!name.endsWith('.json')) continue
    try {
      const record = JSON.parse(readFileSync(join(exportJournalDir(scope), name), 'utf8')) as ExportJournalRecord
      if (record && typeof record.id === 'string' && typeof record.status === 'string') out.push(record)
    } catch {
      // A half-written or corrupt record is not worth crashing over.
    }
  }
  return out
}

export interface ReconcileExportJournalOptions {
  now?: number
  currentPid?: number
  /** Injectable liveness check for tests; defaults to a signal-0 probe. */
  pidAlive?: (pid: number) => boolean
  ttlMs?: number
}

/**
 * Reconcile a scope on host start: return the jobs worth hydrating into memory, mark stale
 * active rows as failed (and remove their `.part` working file), and prune finished rows past
 * the retention window. Records owned by another live process are left alone.
 */
export function reconcileExportJournal(
  scope: string,
  options: ReconcileExportJournalOptions = {},
): TimelineExportJob[] {
  const now = options.now ?? Date.now()
  const currentPid = options.currentPid ?? process.pid
  const alive = options.pidAlive ?? pidAlive
  const ttl = options.ttlMs ?? EXPORT_JOURNAL_TTL_MS
  const out: TimelineExportJob[] = []
  for (const record of readExportJournal(scope)) {
    const path = journalPath(scope, record.id)
    if (isActiveJob(record)) {
      // Another live process of the same host scope owns this export: leave its record and its
      // `.part` alone. Otherwise this row is a leftover from a dead run (including a reused
      // pid equal to ours — hydration runs before this process starts any job).
      if (record.pid && record.pid !== currentPid && alive(record.pid)) continue
      try {
        const part = `${record.outPath}.part`
        if (existsSync(part)) unlinkSync(part)
      } catch {
        // The file may be held by a dying encoder or already gone.
      }
      const failed: ExportJournalRecord = {
        ...record,
        status: 'failed',
        message: record.message ?? 'the export was interrupted before it finished',
        completedAt: now,
        updatedAt: now,
      }
      try {
        writeRecord(scope, failed)
      } catch {
        // Keep going: the hydrated row still tells the caller what happened.
      }
      out.push(toJob(failed))
      continue
    }
    const doneAt = record.completedAt ?? record.startedAt ?? 0
    if (doneAt && now - doneAt > ttl) {
      try {
        unlinkSync(path)
      } catch {
        // Already gone.
      }
      continue
    }
    out.push(toJob(record))
  }
  return out
}

/** Delete finished records older than the retention window; active rows are never pruned. */
export function pruneExportJournal(scope: string, now: number = Date.now(), ttlMs: number = EXPORT_JOURNAL_TTL_MS): void {
  for (const record of readExportJournal(scope)) {
    if (isActiveJob(record)) continue
    const doneAt = record.completedAt ?? record.startedAt ?? 0
    if (!doneAt || now - doneAt <= ttlMs) continue
    try {
      unlinkSync(journalPath(scope, record.id))
    } catch {
      // Already gone.
    }
  }
}
