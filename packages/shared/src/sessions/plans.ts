/**
 * Plans — the `*.plan.md` files a conversation writes into its own `plans/` folder.
 *
 * A plan is **session-scoped**: it is how one conversation intends to build one piece of work,
 * and it does not outlive that conversation any more than the rest of the turn does. The
 * project keeps the goal and the specifications; the plan is execution, so it lives beside the
 * transcript.
 *
 * The folder already existed for the safe-mode plan flow (`plans/<name>.md`). These files are
 * told apart by the suffix, so a conversation can hold both without either reader mistaking one
 * for the other.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'
import { PLAN_SUFFIX, isPlanFile } from '../projects/spec-names.ts'
import { getWorkspaceSessionsPath } from '../workspaces/storage.ts'
import { readSessionHeader } from './jsonl.ts'
import { getSessionFilePath, getSessionPlansPath } from './storage.ts'

/** One plan file, as a picker needs it. */
export interface SessionPlanFile {
  /** Absolute path — the session folder is not a stable project-relative root. */
  path: string
  /** The file name without the plan suffix. */
  name: string
  /** The first heading, or the file name when it has none. */
  title: string
  /** The conversation that wrote it. */
  sessionId: string
  sessionName: string | null
  modifiedAt: number
}

/** The first `#` heading, or the file name when the file states none (or cannot be read). */
function titleOf(path: string, fallback: string): string {
  try {
    const heading = readFileSync(path, 'utf-8')
      .split('\n')
      .find((line) => line.startsWith('# '))
    return heading?.slice(2).trim() || fallback
  } catch {
    return fallback
  }
}

/**
 * The plan files in one conversation's `plans/` folder, newest first.
 *
 * Only `*.plan.md` counts: the same folder holds the safe-mode plan flow's own markdown, which
 * is a different thing and is read by a different reader.
 */
export function listSessionPlanFiles(
  workspaceRootPath: string,
  sessionId: string,
  sessionName: string | null = null,
): SessionPlanFile[] {
  const dir = getSessionPlansPath(workspaceRootPath, sessionId)
  if (!existsSync(dir)) return []

  try {
    return readdirSync(dir)
      .filter((name) => isPlanFile(name))
      .map((name) => {
        const path = join(dir, name)
        let modifiedAt = 0
        try {
          modifiedAt = statSync(path).mtimeMs
        } catch {
          // A file that vanished between the listing and the stat is left with no time; the
          // path is still the fact the picker needs.
        }
        const withoutSuffix = name.slice(0, -PLAN_SUFFIX.length)
        return {
          path,
          name: withoutSuffix,
          title: titleOf(path, withoutSuffix),
          sessionId,
          sessionName,
          modifiedAt,
        }
      })
      .sort((a, b) => b.modifiedAt - a.modifiedAt)
  } catch {
    return []
  }
}

/**
 * Every plan written by a conversation that belongs to one project, newest first.
 *
 * The files stay in their sessions — this is a reading across them, not a second store. A
 * conversation bound to another project, or to none, contributes nothing.
 */
export function listProjectPlanFiles(
  workspaceRootPath: string,
  projectId: string,
): SessionPlanFile[] {
  if (!projectId) return []

  const sessionsRoot = getWorkspaceSessionsPath(workspaceRootPath)
  if (!existsSync(sessionsRoot)) return []

  let sessionIds: string[] = []
  try {
    sessionIds = readdirSync(sessionsRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
  } catch {
    return []
  }

  const plans: SessionPlanFile[] = []
  for (const sessionId of sessionIds) {
    const header = readSessionHeader(getSessionFilePath(workspaceRootPath, sessionId))
    if (header?.projectId !== projectId) continue
    plans.push(...listSessionPlanFiles(workspaceRootPath, sessionId, header?.name ?? null))
  }

  return plans.sort((a, b) => b.modifiedAt - a.modifiedAt)
}
