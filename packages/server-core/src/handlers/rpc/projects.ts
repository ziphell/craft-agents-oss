import { join } from 'path'
import { RPC_CHANNELS } from '@craft-agent/shared/protocol'
import { getWorkspaceByNameOrId } from '@craft-agent/shared/config'
import { pushTyped, type RpcServer } from '@craft-agent/server-core/transport'
import type { HandlerDeps } from '../handler-deps'

export const HANDLED_CHANNELS = [
  RPC_CHANNELS.projects.GET,
  RPC_CHANNELS.projects.GET_ONE,
  RPC_CHANNELS.projects.PLANS,
  RPC_CHANNELS.projects.FILES,
  RPC_CHANNELS.projects.CREATE,
  RPC_CHANNELS.projects.UPDATE,
  RPC_CHANNELS.projects.DELETE,
  RPC_CHANNELS.projects.LIST_ASSETS,
  RPC_CHANNELS.projects.UPLOAD_ASSET,
  RPC_CHANNELS.projects.DELETE_ASSET,
  RPC_CHANNELS.projects.LIBRARY,
  RPC_CHANNELS.projects.UPDATE_ASSET_META,
] as const

/**
 * Recursive file tree of a folder, for the session info panel's project files tab.
 *
 * Everything in the folder is listed — hidden entries and the app's own top-level names
 * (`config.json`, `MEMORY.md`, `assets/`) included. Whether a file is the app's bookkeeping or the
 * author's is a fact the layers report answers (`layers.ts`); the tree answers a different
 * question, "what is in this folder", and the answer is all of it. An empty directory is listed
 * too. Each level is ordered directories-first then by name — the same shape the session file
 * tree uses (`sessions.ts`), so both render through one view.
 */
async function scanProjectDirectory(dirPath: string): Promise<import('@craft-agent/shared/protocol').SessionFile[]> {
  const { readdir, stat } = await import('fs/promises')
  const entries = await readdir(dirPath, { withFileTypes: true })
  const files: import('@craft-agent/shared/protocol').SessionFile[] = []

  for (const entry of entries) {
    const fullPath = join(dirPath, entry.name)

    if (entry.isDirectory()) {
      files.push({
        name: entry.name,
        path: fullPath,
        type: 'directory',
        children: await scanProjectDirectory(fullPath),
      })
      continue
    }

    // A link is listed, not followed (no walking out of the folder or back into it).
    let stats
    try {
      stats = await stat(fullPath)
    } catch {
      continue
    }

    if (stats.isDirectory()) {
      files.push({ name: entry.name, path: fullPath, type: 'directory', children: [] })
    } else {
      files.push({ name: entry.name, path: fullPath, type: 'file', size: stats.size })
    }
  }

  return files.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'directory' ? -1 : 1
    return a.name.localeCompare(b.name)
  })
}

export function registerProjectsHandlers(server: RpcServer, deps: HandlerDeps): void {
  const log = deps.platform.logger

  async function broadcastChanged(workspaceId: string, workspaceRootPath: string): Promise<void> {
    const { loadWorkspaceProjects } = await import('@craft-agent/shared/projects')
    const projects = loadWorkspaceProjects(workspaceRootPath)
    pushTyped(server, RPC_CHANNELS.projects.CHANGED, { to: 'workspace', workspaceId }, workspaceId, projects)
  }

  // List all projects for a workspace
  server.handle(RPC_CHANNELS.projects.GET, async (_ctx, workspaceId: string) => {
    const workspace = getWorkspaceByNameOrId(workspaceId)
    if (!workspace) {
      log.error(`PROJECTS_GET: Workspace not found: ${workspaceId}`)
      return []
    }
    const { loadWorkspaceProjects } = await import('@craft-agent/shared/projects')
    return loadWorkspaceProjects(workspace.rootPath)
  })

  // Get one project (by id or slug)
  server.handle(RPC_CHANNELS.projects.GET_ONE, async (_ctx, workspaceId: string, projectIdOrSlug: string) => {
    const workspace = getWorkspaceByNameOrId(workspaceId)
    if (!workspace) return null
    const { loadProject, loadProjectById } = await import('@craft-agent/shared/projects')
    return loadProject(workspace.rootPath, projectIdOrSlug)
      ?? loadProjectById(workspace.rootPath, projectIdOrSlug)
  })

  // Read the plans written by this project's conversations. The files stay in their session
  // folders; this is a reading across them, not a second store.
  server.handle(RPC_CHANNELS.projects.PLANS, async (_ctx, workspaceId: string, projectSlug: string) => {
    const workspace = getWorkspaceByNameOrId(workspaceId)
    if (!workspace) return []
    const { loadProject } = await import('@craft-agent/shared/projects')
    const project = loadProject(workspace.rootPath, projectSlug)
    if (!project) return []
    const { listProjectPlanFiles } = await import('@craft-agent/shared/sessions')
    try {
      return listProjectPlanFiles(workspace.rootPath, project.config.id)
    } catch (error) {
      log.error('Failed to list project plans:', error)
      return []
    }
  })

  // List one project folder's files (recursive tree) for the session info panel
  server.handle(RPC_CHANNELS.projects.FILES, async (_ctx, workspaceId: string, projectSlug: string) => {
    const workspace = getWorkspaceByNameOrId(workspaceId)
    if (!workspace) return []
    const { loadProject } = await import('@craft-agent/shared/projects')
    const project = loadProject(workspace.rootPath, projectSlug)
    if (!project) return []
    try {
      return await scanProjectDirectory(project.folderPath)
    } catch (error) {
      log.error('Failed to get project files:', error)
      return []
    }
  })

  // Create a new project
  server.handle(RPC_CHANNELS.projects.CREATE, async (_ctx, workspaceId: string, input: import('@craft-agent/shared/projects').CreateProjectInput) => {
    const workspace = getWorkspaceByNameOrId(workspaceId)
    if (!workspace) throw new Error(`Workspace not found: ${workspaceId}`)
    const { createProject } = await import('@craft-agent/shared/projects')
    const project = createProject(workspace.rootPath, {
      name: input.name?.trim() || 'New Project',
      description: input.description,
      workingDirectory: input.workingDirectory,
      details: input.details,
      colorTheme: input.colorTheme,
    })
    await broadcastChanged(workspaceId, workspace.rootPath)
    log.info(`Created project: ${project.slug}`)
    return project
  })

  // Update project (partial patch). Slug stays stable.
  server.handle(RPC_CHANNELS.projects.UPDATE, async (
    _ctx,
    workspaceId: string,
    projectSlug: string,
    patch: Partial<Omit<import('@craft-agent/shared/projects').ProjectConfig, 'id' | 'slug' | 'createdAt'>>,
  ) => {
    const workspace = getWorkspaceByNameOrId(workspaceId)
    if (!workspace) throw new Error(`Workspace not found: ${workspaceId}`)
    const { updateProject } = await import('@craft-agent/shared/projects')

    // Masking is validated on write, like the workspace setting: an invalid regex or a
    // one-character term is normalized (or dropped) here rather than reaching the pipeline.
    // Only the keys the caller sent are stored — an absent field inherits the workspace, while
    // a filled one (even an empty list) is this project's own decision. Terms keep their
    // per-term `false` entries, which is how a project switches off one workspace term.
    let resolvedPatch = patch
    if ('masking' in patch && patch.masking && typeof patch.masking === 'object') {
      const { normalizeMaskingOverride } = await import('@craft-agent/shared/masking')
      const normalized = normalizeMaskingOverride(patch.masking).settings as unknown as Record<string, unknown>
      const override: Record<string, unknown> = {}
      for (const key of Object.keys(patch.masking as Record<string, unknown>)) {
        if (normalized[key] !== undefined) override[key] = normalized[key]
      }
      resolvedPatch = { ...patch, masking: override }
    }
    const updated = updateProject(workspace.rootPath, projectSlug, resolvedPatch)

    if ('masking' in patch) {
      // A masking layer changed: stop passes that were computed under the old settings.
      deps.sessionManager.abortWorkspaceMaskingWork?.(workspace.rootPath)
    }

    // A project default is inherited by conversations with no own pick; the top bar resolves
    // against it, so a change has to reach windows other than the one that saved it.
    if ('browserProfile' in patch) {
      pushTyped(server, RPC_CHANNELS.browserProfiles.CHANGED, { to: 'all' })
    }

    await broadcastChanged(workspaceId, workspace.rootPath)
    return updated
  })

  // Delete a project; unbinds projectId from any sessions that referenced it.
  server.handle(RPC_CHANNELS.projects.DELETE, async (_ctx, workspaceId: string, projectSlug: string) => {
    const workspace = getWorkspaceByNameOrId(workspaceId)
    if (!workspace) throw new Error(`Workspace not found: ${workspaceId}`)

    const { loadProject, deleteProject } = await import('@craft-agent/shared/projects')
    const project = loadProject(workspace.rootPath, projectSlug)
    if (!project) {
      log.warn(`PROJECTS_DELETE: project ${projectSlug} not found`)
      return
    }

    const { unbindProjectFromSessions } = await import('@craft-agent/shared/sessions')
    const touched = await unbindProjectFromSessions(workspace.rootPath, project.config.id)
    deleteProject(workspace.rootPath, projectSlug)
    await broadcastChanged(workspaceId, workspace.rootPath)
    log.info(`Deleted project ${projectSlug} (unbound ${touched} sessions)`)
  })

  // List assets in a project
  server.handle(RPC_CHANNELS.projects.LIST_ASSETS, async (_ctx, workspaceId: string, projectSlug: string) => {
    const workspace = getWorkspaceByNameOrId(workspaceId)
    if (!workspace) return []
    const { listProjectAssets } = await import('@craft-agent/shared/projects')
    return listProjectAssets(workspace.rootPath, projectSlug)
  })

  // Upload an asset (base64 / text / sourcePath)
  server.handle(RPC_CHANNELS.projects.UPLOAD_ASSET, async (
    _ctx,
    workspaceId: string,
    projectSlug: string,
    input: import('@craft-agent/shared/projects').UploadProjectAssetInput,
  ) => {
    const workspace = getWorkspaceByNameOrId(workspaceId)
    if (!workspace) throw new Error(`Workspace not found: ${workspaceId}`)
    const { uploadProjectAsset } = await import('@craft-agent/shared/projects')
    const asset = uploadProjectAsset(workspace.rootPath, projectSlug, input)
    await broadcastChanged(workspaceId, workspace.rootPath)
    log.info(`Uploaded asset ${asset.filename} to project ${projectSlug}`)
    return asset
  })

  // Delete an asset by filename
  server.handle(RPC_CHANNELS.projects.DELETE_ASSET, async (
    _ctx,
    workspaceId: string,
    projectSlug: string,
    filename: string,
  ) => {
    const workspace = getWorkspaceByNameOrId(workspaceId)
    if (!workspace) throw new Error(`Workspace not found: ${workspaceId}`)
    const { deleteProjectAsset } = await import('@craft-agent/shared/projects')
    deleteProjectAsset(workspace.rootPath, projectSlug, filename)
    await broadcastChanged(workspaceId, workspace.rootPath)
  })

  // The asset library: files on disk, annotated by the tags people and agents wrote.
  server.handle(RPC_CHANNELS.projects.LIBRARY, async (_ctx, workspaceId: string, projectSlug: string) => {
    const workspace = getWorkspaceByNameOrId(workspaceId)
    if (!workspace) return { assets: [], facets: [] }
    const { listProjectLibrary } = await import('@craft-agent/shared/projects')
    return listProjectLibrary(workspace.rootPath, projectSlug)
  })

  // Change one asset's tags or note. Only the library index is written.
  server.handle(RPC_CHANNELS.projects.UPDATE_ASSET_META, async (
    _ctx,
    workspaceId: string,
    projectSlug: string,
    assetPath: string,
    patch: { tags?: string[]; note?: string },
  ) => {
    const workspace = getWorkspaceByNameOrId(workspaceId)
    if (!workspace) throw new Error(`Workspace not found: ${workspaceId}`)
    const {
      listProjectLibrary,
      setProjectAssetTags,
      setProjectAssetNote,
    } = await import('@craft-agent/shared/projects')
    if (Array.isArray(patch?.tags)) {
      setProjectAssetTags(workspace.rootPath, projectSlug, assetPath, patch.tags, 'human')
    }
    if (typeof patch?.note === 'string') {
      setProjectAssetNote(workspace.rootPath, projectSlug, assetPath, patch.note, 'human')
    }
    await broadcastChanged(workspaceId, workspace.rootPath)
    return listProjectLibrary(workspace.rootPath, projectSlug)
  })
}
