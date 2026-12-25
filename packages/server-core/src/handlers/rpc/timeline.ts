/**
 * The panel's "export this cut", answered by whichever machine owns the files.
 *
 * A browser tab has no main process, and a remote window's project lives on its hub; both send
 * the flattened plan here over RPC. The process that serves the call is the one that owns the
 * paths *and* an encoder (`timelineExportHost().startPlan`) — the app's hidden window in local mode,
 * the hub's render host otherwise. Progress is pushed to the client that asked; a tab also gets a
 * downloadable copy, while a window writes to its own disk.
 */

import { copyFile, link } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { RPC_CHANNELS } from '@craft-agent/shared/protocol'
import {
  timelineExportHost,
  type ExportContainer,
  type TimelineExportJob,
} from '@craft-agent/shared/timeline/export-host'
import type { TimelineExportPlan } from '@craft-agent/shared/timeline/export-job'
import { getWorkspaceAllowedDirs, validateFilePath } from '@craft-agent/server-core/handlers'
import { pushTyped, type RpcServer } from '@craft-agent/server-core/transport'
import { abandonExportDir, createExportDir, storeExport, type StoredExportHandle } from '../../services/export-store'
import type { HandlerDeps } from '../handler-deps'

export const HANDLED_CHANNELS = [
  RPC_CHANNELS.timeline.EXPORT,
  RPC_CHANNELS.timeline.EXPORT_JOBS,
  RPC_CHANNELS.timeline.EXPORT_CANCEL,
] as const

interface TimelineExportRpcRequest extends TimelineExportPlan {
  outPath: string
  container: ExportContainer
  audioOnly?: boolean
  /** Human label for the task row; the filename is the fallback. */
  name?: string
  /**
   * Publish a copy for `/api/exports/<id>`.
   *
   * A browser tab has no filesystem of its own — it downloads. A desktop window does, and says
   * `false`: copying a gigabyte film into scratch for nobody is pure waste.
   */
  download?: boolean
}

interface TimelineExportRpcAnswer {
  ok: boolean
  path?: string
  message?: string
  cancelled?: boolean
  /** Present when the file was published for download (`/api/exports/<id>`). */
  download?: StoredExportHandle
}

/** What `/api/exports/<id>` should say the file is. */
const MIME: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4a': 'audio/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
}

export function registerTimelineHandlers(server: RpcServer, deps: HandlerDeps): void {
  /** The workspace a panel call belongs to — the same answer for every export door. */
  const workspaceOf = (ctx: { workspaceId?: string | null; webContentsId?: number | null }): string | undefined =>
    ctx.workspaceId ??
    (typeof ctx.webContentsId === 'number'
      ? deps.windowManager?.getWorkspaceForWindow(ctx.webContentsId)
      : undefined) ??
    undefined

  server.handle(RPC_CHANNELS.timeline.EXPORT_JOBS, async (ctx): Promise<{ jobs: TimelineExportJob[] }> => {
    const host = timelineExportHost()
    if (!host) return { jobs: [] }
    const workspaceId = workspaceOf(ctx)
    return {
      jobs: host.list('').filter(
        (job) => job.sessionId === '' && job.workspaceId === workspaceId,
      ),
    }
  })

  server.handle(RPC_CHANNELS.timeline.EXPORT_CANCEL, async (ctx, jobId: string): Promise<{ ok: boolean }> => {
    const host = timelineExportHost()
    const wanted = typeof jobId === 'string' ? jobId.trim() : ''
    if (!host || !wanted) return { ok: false }
    const workspaceId = workspaceOf(ctx)
    const job = host.status(wanted)
    if (!job || job.sessionId !== '' || job.workspaceId !== workspaceId) return { ok: false }
    return { ok: host.cancel(wanted) }
  })

  server.handle(RPC_CHANNELS.timeline.EXPORT, async (ctx, request: TimelineExportRpcRequest): Promise<TimelineExportRpcAnswer> => {
    // One host, chosen at startup by whoever owns the encoder: the desktop app (hidden window) or
    // a hub (render host launcher). No probing and no falling back — if this host has no plan
    // renderer, the tab is told so instead of the file being produced by a different mechanism.
    const host = timelineExportHost()
    if (!host?.startPlan) {
      return { ok: false, message: '这个宿主没有导出器：时间线导出需要桌面窗口或 render host（resources/render-host）。' }
    }
    if (!request || typeof request.outPath !== 'string' || !Array.isArray(request.clips)) {
      return { ok: false, message: 'A cut needs clips, a size and an output path.' }
    }

    try {
      const workspaceId = workspaceOf(ctx)
      const allowed = getWorkspaceAllowedDirs(workspaceId, { sessionManager: deps.sessionManager })
      // The client names files on this machine; every one of them has to be inside what this
      // workspace may read, exactly like `file.read` and the agent's own tools.
      const outPath = await validateFilePath(request.outPath, allowed)
      for (const clip of request.clips) {
        if (typeof clip.path === 'string') await validateFilePath(clip.path, allowed)
      }
      for (const overlay of [...request.overlays, ...(request.audioOverlays ?? [])]) {
        const src = (overlay as { src?: unknown }).src
        if (typeof src === 'string') await validateFilePath(src, allowed)
      }

      const plan: TimelineExportPlan = {
        clips: request.clips,
        overlays: request.overlays,
        ...(Array.isArray(request.audioOverlays) ? { audioOverlays: request.audioOverlays } : {}),
        width: request.width,
        height: request.height,
        fps: request.fps,
        ...(typeof request.duration === 'number' && Number.isFinite(request.duration)
          ? { duration: request.duration }
          : {}),
        ...(request.videoBitrate !== undefined ? { videoBitrate: request.videoBitrate } : {}),
        ...(request.quality !== undefined ? { quality: request.quality } : {}),
        ...(typeof request.loudnessTarget === 'number' && Number.isFinite(request.loudnessTarget)
          ? { loudnessTarget: request.loudnessTarget }
          : {}),
        ...(request.motionComponents ? { motionComponents: request.motionComponents } : {}),
        ...(typeof request.fontDirectory === 'string' && request.fontDirectory
          ? { fontDirectory: request.fontDirectory }
          : {}),
        ...(request.masterFade ? { masterFade: request.masterFade } : {}),
      }

      let jobId = ''
      const result = await new Promise<{ ok: boolean; cancelled?: boolean; message?: string }>((resolve) => {
        const job = host.startPlan!({
          plan,
          outPath,
          container: request.container,
          ...(request.audioOnly ? { audioOnly: true } : {}),
          ...(workspaceId ? { workspaceId } : {}),
          name: request.name?.trim() || basename(outPath),
          onProgress: (ratio) => {
            pushTyped(server, RPC_CHANNELS.timeline.EXPORT_PROGRESS, { to: 'client', clientId: ctx.clientId }, {
              jobId,
              ratio,
            })
          },
          onFinished: resolve,
        })
        jobId = job.id
      })

      if (!result.ok) {
        return {
          ok: false,
          ...(result.cancelled ? { cancelled: true } : {}),
          message: result.cancelled ? 'the export was cancelled' : (result.message ?? 'the export failed'),
        }
      }

      // A desktop window is done: the file is on its own disk. A browser tab asked for a copy to
      // download, so it goes into the export scratch (which deletes its directory on expiry).
      if (request.download !== true) return { ok: true, path: outPath }

      const name = basename(outPath)
      const scratchDir = createExportDir()
      const scratch = join(scratchDir, name)
      let download: StoredExportHandle
      try {
        // Publishing for download does not need a second copy of the film when the scratch sits
        // on the same volume: a hard link is instant and takes no extra disk; across volumes (or
        // filesystems without links) stream a copy instead.
        try {
          await link(outPath, scratch)
        } catch {
          await copyFile(outPath, scratch)
        }
        download = storeExport({
          path: scratch,
          name,
          mime: MIME[extname(name).toLowerCase()] ?? 'application/octet-stream',
        })
      } catch (error) {
        // Never leave a half-copied scratch directory behind when publishing fails.
        abandonExportDir(scratchDir)
        throw error
      }
      return { ok: true, path: outPath, download }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return { ok: false, message }
    }
  })
}
