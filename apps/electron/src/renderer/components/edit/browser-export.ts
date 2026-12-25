/**
 * Export a cut in the Web UI tab itself, writing the film to the person's own disk.
 *
 * This door is independent of the hub: the only thing it asks the server for is the bytes the
 * preview already reads (`/api/media`, HEAD + Range), and the output never goes back to the
 * workspace or the hub's export RPC. The encoder is the same one the host runs
 * (`export-core.ts`) — this file only supplies the two things the hidden window used a preload
 * for: reading sources and writing chunks.
 *
 * Writing follows what the browser can actually do:
 * - File System Access writes each chunk at its absolute offset, so an MP4's header rewrite never
 *   needs the whole file in memory;
 * - without it (Safari, Firefox, older browsers) the chunks are assembled into a Blob and handed
 *   to the browser as a download.
 *
 * WebCodecs needs a secure context (https or localhost); the caller checks for it before asking
 * for a destination.
 */

import { mediaUrl } from '@/lib/media-url'
import {
  exportAbortError,
  renderExportJob,
  type ExportBridge,
  type ExportJob,
} from './export-core'
import type { ExportLoudness } from '@craft-agent/shared/timeline/export-host'
import { MotionSandbox } from './motion-sandbox'
import {
  EXPORT_MIME,
  type BrowserExportTarget,
  type WritableFileLike,
} from './browser-export-target'

export interface BrowserExportHooks {
  onProgress?: (ratio: number) => void
  signal?: AbortSignal
}

export interface BrowserExportResult {
  ok: boolean
  cancelled?: boolean
  message?: string
  fileName?: string
  /** Present when the job asked for a loudness target: what the sound came out as. */
  loudness?: ExportLoudness
}

const toError = (error: unknown): Error => (error instanceof Error ? error : new Error(String(error)))

/** Source bytes over the same `/api/media` door the preview and filmstrip use. */
function createMediaReader(
  signal?: AbortSignal,
): Pick<ExportBridge, 'fileSize' | 'readFile' | 'readFileRange'> {
  const sizes = new Map<string, Promise<number>>()
  const fileSize = (path: string): Promise<number> => {
    const known = sizes.get(path)
    if (known) return known
    const opening = (async () => {
      const response = await fetch(mediaUrl(path), { method: 'HEAD', signal })
      if (!response.ok) throw new Error(`media request failed: ${response.status}`)
      const size = Number(response.headers.get('content-length'))
      if (!Number.isFinite(size) || size <= 0) throw new Error('media has no size')
      return size
    })()
    sizes.set(path, opening)
    return opening
  }
  const readFileRange = async (path: string, start: number, end: number): Promise<Uint8Array> => {
    if (!(end > start)) return new Uint8Array(0)
    const response = await fetch(mediaUrl(path), {
      headers: { Range: `bytes=${start}-${end - 1}` },
      signal,
    })
    if (!response.ok) throw new Error(`media request failed: ${response.status}`)
    const bytes = new Uint8Array(await response.arrayBuffer())
    // The hub honours Range; if a proxy answered with the whole file, take the slice asked for.
    if (response.status === 200 && (start > 0 || bytes.byteLength > end - start)) {
      return bytes.subarray(start, end)
    }
    return bytes
  }
  const readFile = async (path: string): Promise<Uint8Array<ArrayBuffer>> => {
    const response = await fetch(mediaUrl(path), { signal })
    if (!response.ok) throw new Error(`media request failed: ${response.status}`)
    return new Uint8Array(await response.arrayBuffer())
  }
  return { fileSize, readFile, readFileRange }
}

/** Put sparse chunks back together at their offsets — used only by the download fallback. */
function assembleChunks(
  pieces: Array<{ position: number; bytes: Uint8Array }>,
): Uint8Array<ArrayBuffer> {
  let end = 0
  for (const piece of pieces) end = Math.max(end, piece.position + piece.bytes.byteLength)
  const bytes = new Uint8Array(end)
  for (const piece of pieces) bytes.set(piece.bytes, piece.position)
  return bytes
}

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/**
 * Render `job` through the chosen target: stream chunks into the picked file, or collect them for
 * a download. Never rejects — cancel and failure are both answers the caller reports.
 */
export async function renderBrowserExport(
  target: BrowserExportTarget,
  job: ExportJob,
  hooks: BrowserExportHooks = {},
): Promise<BrowserExportResult> {
  const { signal, onProgress } = hooks
  const sources = createMediaReader(signal)
  let writable: WritableFileLike | null = null
  if (target.handle) {
    try {
      writable = await target.handle.createWritable()
    } catch (error) {
      return { ok: false, message: toError(error).message }
    }
  }

  let writeError: Error | null = null
  let writes: Promise<void> = Promise.resolve()
  const pieces: Array<{ position: number; bytes: Uint8Array }> = []

  const bridge: ExportBridge = {
    ...sources,
    sendChunk: (bytes, position) => {
      if (!writable) {
        pieces.push({ position, bytes: bytes.slice() })
        return
      }
      const stream = writable
      writes = writes.then(async () => {
        if (writeError) return
        try {
          // Chunks arrive with absolute offsets (the muxer seeks to rewrite headers); the stream
          // takes the position as-is rather than appending.
          await stream.write({ type: 'write', position, data: bytes.slice() })
        } catch (error) {
          writeError = toError(error)
        }
      })
    },
    progress: (ratio) => {
      if (writeError) throw writeError
      if (signal?.aborted) throw exportAbortError()
      onProgress?.(Math.max(0, Math.min(1, ratio)))
    },
  }

  // Project motion components run in the Web UI tab, so their Workers go through the same
  // opaque-origin sandbox the editor preview uses — never this page's session-bearing origin.
  const motionSandbox: { current: MotionSandbox | null } = { current: null }
  try {
    const report = await renderExportJob(job, bridge, {
      signal,
      createMotionWorker: (script) => {
        if (!motionSandbox.current) motionSandbox.current = new MotionSandbox()
        return motionSandbox.current.createWorker(script)
      },
    })
    const loudness = report.loudness ? { loudness: report.loudness } : {}
    await writes
    if (writeError) throw writeError
    if (writable) {
      const stream = writable
      writable = null
      await stream.close()
      return { ok: true, fileName: target.fileName, ...loudness }
    }
    const bytes = assembleChunks(pieces)
    pieces.length = 0
    downloadBlob(new Blob([bytes], { type: EXPORT_MIME[target.container] }), target.fileName)
    return { ok: true, fileName: target.fileName, ...loudness }
  } catch (error) {
    if (writable) {
      const stream = writable
      writable = null
      await writes
      await stream.abort().catch(() => undefined)
    }
    if (signal?.aborted || (error instanceof Error && error.name === 'AbortError')) {
      return { ok: false, cancelled: true }
    }
    return { ok: false, message: toError(error).message }
  } finally {
    motionSandbox.current?.dispose()
  }
}
