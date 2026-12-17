/**
 * Writing a 剪映 OTIO exchange package (`.otioz`) on this machine.
 *
 * The panel builds `content.otio` and the media manifest (`@craft-agent/shared/timeline/jianying-otio`);
 * this module does the filesystem half: read each source, zip it under `media/` beside `content.otio`
 * at the ZIP root, and write the result atomically to the path the person chose.
 */

import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { ipcMain } from 'electron'
import { buildOtioz } from '@craft-agent/shared/timeline/jianying-otio-zip'

export interface JianyingOtioExportRequest {
  outPath: string
  content: Record<string, unknown>
  /** Absolute source paths, and the path each takes inside the ZIP (`media/…`). */
  media: Array<{ srcPath: string; zipPath: string }>
}

export interface JianyingOtioExportResult {
  ok: boolean
  path?: string
  message?: string
  code?: 'MISSING_MEDIA' | 'WRITE_FAILED'
}

export async function writeJianyingOtioPackage(
  request: JianyingOtioExportRequest,
): Promise<JianyingOtioExportResult> {
  const outPath = request.outPath?.trim()
  if (!outPath) {
    return { ok: false, code: 'WRITE_FAILED', message: '没有指定保存路径' }
  }
  try {
    const media: Array<{ zipPath: string; data: Uint8Array }> = []
    for (const file of request.media ?? []) {
      if (!existsSync(file.srcPath)) {
        return {
          ok: false,
          code: 'MISSING_MEDIA',
          message: `找不到素材文件：${file.srcPath}`,
        }
      }
      media.push({ zipPath: file.zipPath, data: new Uint8Array(await readFile(file.srcPath)) })
    }
    const bytes = buildOtioz(request.content, media)
    await mkdir(dirname(outPath), { recursive: true })
    const temporary = `${outPath}.tmp`
    await writeFile(temporary, bytes)
    await rename(temporary, outPath)
    return { ok: true, path: outPath }
  } catch (error) {
    return {
      ok: false,
      code: 'WRITE_FAILED',
      message: `写入 OTIOZ 失败：${error instanceof Error ? error.message : String(error)}`,
    }
  }
}

/** The IPC door the renderer knocks on. */
export function registerJianyingOtioIpc(): void {
  ipcMain.handle(
    'edit-jianying-otio:export',
    async (_event, request: JianyingOtioExportRequest) => writeJianyingOtioPackage(request),
  )
}
