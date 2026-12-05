/**
 * Where a conversation's files live, and how a command names one.
 *
 * A conversation has one **session folder**: `sessions/<id>/`. Generated files belong to the
 * conversation that made them; the project folder is never a default destination.
 *
 * Two rules, no prefixes:
 *
 * - A relative path (`assets/x.png`) is relative to the session folder.
 * - An absolute path is used as written, and must sit inside a place this conversation may reach:
 *   the session folder, its attached project, its working directory, or the workspace root.
 *
 * URLs are refused: this works on files, and a provider URL is not one. The old `project:` /
 * `session:` / `cwd:` / `workspace:` prefixes are refused by name — the prompt names the project
 * folder explicitly, so a path no longer needs a miniature namespace.
 *
 * Everything is resolved **per call** from the session's live binding — a conversation can move
 * into or out of a project between two tool calls.
 */

import { isAbsolute, relative, resolve, sep } from 'node:path'
import { loadProjectById } from '../projects/storage.ts'
import { getSessionPath } from '../sessions/storage.ts'

/** What the caller knows about the conversation when it asks where a path points. */
export interface ContentContext {
  sessionId?: string | undefined
  workspaceRootPath?: string | undefined
  /** The session folder, when the caller already resolved it (`ctx.sessionPath`). */
  sessionDir?: string | undefined
  /** The workspace project the conversation is bound to. */
  projectId?: string | undefined
  /** The directory the conversation works in; never the default write target. */
  workingDirectory?: string | undefined
  /**
   * A folder the host names when it runs a command outside any conversation (a CLI or a test).
   * Used only when there is no session folder and none can be derived; never guessed from the
   * project or the workspace.
   */
  hostFolder?: string | undefined
}

/** The places a path may point into, resolved once per tool call. */
export interface ContentFolders {
  /** The session folder: where relative paths and default outputs go. */
  sessionDir: string
  projectDir: string | null
  workingDirectory: string | null
  workspaceRoot: string | null
}

export type ContentFoldersResult = { ok: true; roots: ContentFolders } | { ok: false; error: string }

export type ResolvedFilePath = { ok: true; path: string } | { ok: false; error: string }

/** Prefixes this code used to accept. Refused by name so an old habit gets a clear answer. */
const RETIRED_PREFIXES = ['project', 'session', 'cwd', 'workspace'] as const

/** Is `target` the same as `root`, or inside it? */
export function isInside(root: string, target: string): boolean {
  const rel = relative(resolve(root), resolve(target))
  if (rel === '') return true
  if (isAbsolute(rel)) return false
  return rel !== '..' && !rel.startsWith(`..${sep}`) && !rel.startsWith('../')
}

/** The project folder a session is attached to, or the reason it has none. */
function projectFolderOf(
  context: ContentContext,
  workspaceRoot: string | null,
): { ok: true; dir: string | null } | { ok: false; error: string } {
  if (!context.projectId) {
    // A working directory that happens to sit inside a project folder is **not** a binding: the
    // conversation's scope stays its own session folder. Only the explicit `projectId` makes that
    // project this conversation's project.
    return { ok: true, dir: null }
  }

  if (!workspaceRoot) {
    return {
      ok: false,
      error: `This conversation belongs to a project (${context.projectId}), but its workspace is not known here.`,
    }
  }
  let folder: string | null = null
  try {
    folder = loadProjectById(workspaceRoot, context.projectId)?.folderPath ?? null
  } catch {
    folder = null
  }
  if (!folder) {
    return {
      ok: false,
      error:
        `The project this conversation belongs to (${context.projectId}) is no longer in this workspace. ` +
        'Rebind the conversation to a project, or use an absolute path inside the session folder.',
    }
  }
  return { ok: true, dir: folder }
}

/** Resolve the roots once, from the conversation's live state. */
export function resolveContentFolders(context: ContentContext): ContentFoldersResult {
  const workspaceRoot = context.workspaceRootPath ? resolve(context.workspaceRootPath) : null
  const sessionDir =
    context.sessionDir ??
    (workspaceRoot && context.sessionId ? getSessionPath(workspaceRoot, context.sessionId) : null) ??
    (context.hostFolder ? resolve(context.hostFolder) : null)
  const workingDirectory = context.workingDirectory ? resolve(context.workingDirectory) : null

  const project = projectFolderOf(context, workspaceRoot)
  if (!project.ok) return project

  // Every tool call belongs to a conversation, and a conversation has exactly one session folder:
  // the default place for relative paths and for an omitted output. Without it there is nowhere to
  // put a file, so this is refused rather than guessed from the working directory or the workspace.
  // A host that genuinely has no conversation passes its own folder explicitly.
  if (!sessionDir) {
    return {
      ok: false,
      error: 'This tool needs the session folder, and this host did not provide one.',
    }
  }

  return {
    ok: true,
    roots: {
      sessionDir: resolve(sessionDir),
      projectDir: project.dir,
      workingDirectory,
      workspaceRoot,
    },
  }
}

/**
 * Resolve one path from a command to a real file.
 *
 * Relative paths count from the session folder; absolute paths are taken as written and checked
 * against the places this conversation may reach.
 */
export function resolveFilePath(raw: string, roots: ContentFolders): ResolvedFilePath {
  const value = raw.trim()
  if (!value) return { ok: false, error: 'A path is needed.' }

  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value) || /^data:/i.test(value)) {
    return {
      ok: false,
      error:
        `"${value}" is a URL, not a file. This door works on files: download it first ` +
        '(browser_tool download) and pass the path it wrote.',
    }
  }

  const retired = RETIRED_PREFIXES.find((prefix) => value.toLowerCase().startsWith(`${prefix}:`))
  if (retired) {
    return {
      ok: false,
      error:
        `"${value}" uses the old \`${retired}:\` prefix, which is gone. ` +
        'Pass the absolute path (the prompt names the project folder and working directory), ' +
        'or a path relative to the session folder.',
    }
  }

  if (isAbsolute(value)) {
    const reachable = [roots.projectDir, roots.sessionDir, roots.workingDirectory, roots.workspaceRoot]
    if (!reachable.some((root) => root && isInside(root, value))) {
      return {
        ok: false,
        error:
          `"${value}" is outside this conversation’s reach. ` +
          'Pass a path inside the session folder, its project, its working directory or the workspace.',
      }
    }
    return { ok: true, path: resolve(value) }
  }

  const absolute = resolve(roots.sessionDir, value)
  if (!isInside(roots.sessionDir, absolute)) {
    return {
      ok: false,
      error:
        `"${value}" leads outside the session folder. ` +
        'Relative paths count from the session folder (for example `assets/a.png`).',
    }
  }
  return { ok: true, path: absolute }
}
