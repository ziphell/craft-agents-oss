/**
 * Path resolution shared by the media doors (`recording_tool`, `video_tool`).
 *
 * A relative path counts from the conversation's own folder, like the other doors that touch its
 * files. An absolute path is taken as it is: this is a local decoder, and a recording elsewhere on
 * the machine is still a recording.
 */

import { isAbsolute } from 'node:path'
import { resolveContentFolders, resolveFilePath } from './content-paths.ts'
import { resolveLocalPath } from './command-cli.ts'

export interface MediaPathContext {
  sessionId?: string
  workspaceRootPath?: string
  projectId?: string
  sessionWorkingDirectory?: string
}

/** Resolve one media path against the conversation's content folders. */
export function resolveMediaPath(raw: string, context: MediaPathContext): string {
  if (isAbsolute(raw)) return raw
  const roots = resolveContentFolders({
    sessionId: context.sessionId,
    workspaceRootPath: context.workspaceRootPath,
    projectId: context.projectId,
    workingDirectory: context.sessionWorkingDirectory,
    // A host running this outside a conversation names the folder it uses instead.
    hostFolder: context.sessionWorkingDirectory ?? context.workspaceRootPath,
  })
  if (roots.ok) {
    const resolved = resolveFilePath(raw, roots.roots)
    if (!resolved.ok) throw new Error(resolved.error)
    return resolved.path
  }
  return resolveLocalPath(raw, context.workspaceRootPath)
}
