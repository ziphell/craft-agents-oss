/**
 * Export scratch files — files this hub produced for a caller that is not on this machine.
 *
 * A design export is rendered here (the hub owns the renderer), so the bytes live here too. The
 * caller gets an opaque id and fetches `/api/exports/<id>`; nothing about a path travels over the
 * wire, which is what lets a webui tab or a thin client receive a file it could never name.
 *
 * Entries are short-lived by design: an export is a delivery, not storage. They expire on their
 * own, and the directory goes with them.
 */

import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'

/** How long a produced export stays fetchable. */
const EXPORT_TTL_MS = 30 * 60 * 1000
/**
 * Unreferenced scratch directories (a publish that crashed before `storeExport`, or a process
 * killed mid-copy) are removed once they are this old. The grace keeps a directory another
 * concurrent hub process is still filling safe.
 */
const ORPHAN_GRACE_MS = 10 * 60 * 1000

interface StoredExport {
  path: string
  name: string
  mime: string
  size: number
  expiresAt: number
}

const entries = new Map<string, StoredExport>()
/** Directories handed out by `createExportDir` that have not been published yet. */
const pendingDirs = new Set<string>()
let sweeper: ReturnType<typeof setInterval> | null = null

/** Root the per-export directories live under. */
export function exportScratchRoot(): string {
  const root = join(tmpdir(), 'craft-agent', 'exports')
  mkdirSync(root, { recursive: true })
  return root
}

/** A fresh directory for one export — the renderer writes into it, the store serves it. */
export function createExportDir(): string {
  const dir = join(exportScratchRoot(), randomUUID())
  mkdirSync(dir, { recursive: true })
  pendingDirs.add(dir)
  ensureSweeper()
  return dir
}

/**
 * Drop a scratch directory whose publication failed (`copyFile`/`storeExport` threw), so a
 * half-written export is not left behind in tmpdir until the orphan sweep.
 */
export function abandonExportDir(dir: string): void {
  if (!dir) return
  pendingDirs.delete(dir)
  try {
    rmSync(dir, { recursive: true, force: true })
  } catch {
    // Already gone; the map is what mattered.
  }
}

/**
 * Publish a finished file and hand back what the caller needs to fetch it.
 *
 * The directory is the unit of cleanup: whatever else the renderer left beside `path` goes with
 * it when the entry expires.
 */
/** What a caller gets back to fetch a produced file by. */
export interface StoredExportHandle {
  id: string
  name: string
  mime: string
  size: number
}

export function storeExport(input: { path: string; name: string; mime: string }): StoredExportHandle {
  const id = randomUUID()
  const size = statSync(input.path).size
  pendingDirs.delete(dirname(input.path))
  entries.set(id, {
    path: input.path,
    name: input.name,
    mime: input.mime,
    size,
    expiresAt: Date.now() + EXPORT_TTL_MS,
  })
  ensureSweeper()
  return { id, name: input.name, size, mime: input.mime }
}

/**
 * The file behind an id, or `null` once it is unknown or expired.
 *
 * Each lookup slides the expiry forward: a download that pauses and resumes (Range requests) or
 * a browser probing with HEAD keeps its entry alive, while an untouched export still expires
 * `EXPORT_TTL_MS` after its last access.
 */
export function findExport(id: string): { path: string; name: string; mime: string; size: number } | null {
  const entry = entries.get(id)
  if (!entry) return null
  const now = Date.now()
  if (entry.expiresAt <= now) {
    releaseExport(id)
    return null
  }
  entry.expiresAt = now + EXPORT_TTL_MS
  return { path: entry.path, name: entry.name, mime: entry.mime, size: entry.size }
}

/** Drop an entry and its directory (expiry, or a fetch that no longer needs it). */
export function releaseExport(id: string): void {
  const entry = entries.get(id)
  if (!entry) return
  entries.delete(id)
  const dir = dirname(entry.path)
  pendingDirs.delete(dir)
  try {
    rmSync(dir, { recursive: true, force: true })
  } catch {
    // Already gone; the map is what mattered.
  }
}

/**
 * Remove scratch directories under the export root that no live entry or pending publish owns
 * and that are older than the grace period (left behind by a crashed publish or a killed
 * process). Safe to call periodically; run at sweeper start and on every tick.
 */
export function sweepExportOrphans(now: number = Date.now()): void {
  let names: string[]
  try {
    names = readdirSync(exportScratchRoot())
  } catch {
    return
  }
  const live = new Set<string>()
  for (const entry of entries.values()) live.add(dirname(entry.path))
  for (const name of names) {
    const dir = join(exportScratchRoot(), name)
    if (pendingDirs.has(dir) || live.has(dir)) continue
    try {
      const stat = statSync(dir)
      if (!stat.isDirectory()) continue
      if (now - stat.mtimeMs < ORPHAN_GRACE_MS) continue
      rmSync(dir, { recursive: true, force: true })
    } catch {
      // Gone between readdir and stat, or unreadable: leave it.
    }
  }
}

function ensureSweeper(): void {
  if (sweeper) return
  sweeper = setInterval(() => {
    const now = Date.now()
    for (const [id, entry] of entries) {
      if (entry.expiresAt <= now) releaseExport(id)
    }
    sweepExportOrphans(now)
  }, 60_000)
  sweeper.unref?.()
  // Clear leftovers from an earlier run (a publish that crashed before storeExport).
  sweepExportOrphans()
}
