/**
 * Media the person picked for a cut, outside the workspace.
 *
 * Cuts store absolute paths, and a file can be picked from anywhere on disk. Playing it needs the
 * media host (`craft-local://media`, or `/api/media` on a hub), and that host refuses paths outside
 * the workspaces root for a reason: a URL must not become a general file reader. So a pick is
 * recorded here — one exact path at a time, by the person's own dialog — and the host serves those
 * exact files in addition to the workspace. A directory is never allowlisted.
 *
 * The record is central (`CONFIG_DIR`), because both media hosts live outside any one workspace.
 */

import { existsSync } from 'node:fs'
import { isAbsolute, normalize, resolve } from 'node:path'
import { CONFIG_DIR } from '../config/paths.ts'
import { atomicWriteFileSync, readJsonFileSync } from '../utils/files.ts'

interface MediaAllowlistFile {
  paths?: unknown
}

const ALLOWLIST_PATH = `${CONFIG_DIR}/timeline-media-allowlist.json`

function readPaths(): string[] {
  try {
    const parsed = readJsonFileSync<MediaAllowlistFile>(ALLOWLIST_PATH)
    return Array.isArray(parsed.paths)
      ? parsed.paths.filter((entry): entry is string => typeof entry === 'string' && isAbsolute(entry))
      : []
  } catch {
    return []
  }
}

/** Record absolute media paths the person picked. Relative paths are refused (nothing to anchor). */
export function allowTimelineMedia(paths: string[]): void {
  const next = new Set(readPaths().map((path) => normalize(path)))
  let changed = false
  for (const path of paths) {
    if (!path || !isAbsolute(path)) continue
    const normalized = normalize(path)
    if (next.has(normalized)) continue
    next.add(normalized)
    changed = true
  }
  if (!changed) return
  atomicWriteFileSync(ALLOWLIST_PATH, JSON.stringify({ paths: [...next] }, null, 2))
}

/** Whether this exact file was picked for a cut. Directories are never a match. */
export function isAllowedTimelineMedia(path: string): boolean {
  if (!existsSync(ALLOWLIST_PATH)) return false
  const candidate = normalize(resolve(path))
  return readPaths().some((entry) => normalize(resolve(entry)) === candidate)
}
