/**
 * A cut, rendered to a file.
 *
 * Same answer the app gives for drawio, GenOffice and session recordings: **a hidden window,
 * because that is where the encoder is.** There is no encoder in the main process and the app does
 * not ship ffmpeg.
 *
 * What is different from a recording: this is an **encode**, not a capture. The page
 * (`edit-export-page.ts`, bundled separately because it imports MediaBunny) decodes each source
 * frame by frame and hands it to `VideoEncoder` at the composition's own timestamp. Nothing here
 * follows the wall clock, so a thirty-second cut does not take thirty seconds, and the file's
 * length is `Σ clip.duration` rather than "however long the machine took".
 *
 * The page also *muxes*: it writes into a file through a `StreamTarget`, so chunks arrive with an
 * absolute **offset** and the caller has to seek — appending them blindly would work only for
 * formats that never rewrite a header, and MP4 does.
 *
 * This module writes nothing itself; the IPC door below does, because the output path is the
 * renderer's to choose.
 */

import { BrowserWindow, ipcMain } from 'electron'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import type { FileHandle } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { ExportLoudness, TimelineExportInput, TimelineExportResult } from '@craft-agent/shared/timeline/export-host'
import { exportPlanOf, type TimelineExportPlan } from '@craft-agent/shared/timeline/export-job'

export interface EditExportJob extends TimelineExportPlan {
  /** The file's shape: MP4/WebM with picture, a bare MP3 stream, or a transparent GIF/WebP sticker. */
  container: 'mp4' | 'webm' | 'mp3' | 'gif' | 'webp'
  /** Write the mixed sound only — no picture track, no frames (`.m4a` / `.mp3` / `.webm` audio). */
  audioOnly?: boolean
  /** Keep the alpha channel as WebM VP9/VP8 alpha side data (overlay material). WebM only. */
  transparent?: boolean
  /** Called for every written chunk, with its offset in the output file. */
  onChunk: (bytes: Uint8Array, position: number) => void
  /** 0..1, from the page's own progress. */
  onProgress?: (ratio: number) => void
  /** The queue admitted this job and the hidden window is about to start. */
  onStart?: () => void
  /** Aborting tears the hidden window down; the writer removes its `.part` file. */
  signal?: AbortSignal
}

const CHUNK_CHANNEL = 'edit-export:chunk'
const PROGRESS_CHANNEL = 'edit-export:progress'
const DONE_CHANNEL = 'edit-export:done'
const JOB_CHANNEL = 'edit-export:job'
const LOUDNESS_CHANNEL = 'edit-export:loudness'

/**
 * One export at a time.
 *
 * Two encodes competing for the same GPU is slower than one after the other, and a queue is also
 * what makes "the second export" a file rather than a race for the same window.
 */
let queue: Promise<unknown> = Promise.resolve()

export function exportCut(job: EditExportJob): Promise<{
  ok: boolean
  cancelled?: boolean
  message?: string
  loudness?: ExportLoudness
}> {
  let started = false
  const startWhenQueued = (): Promise<{
    ok: boolean
    cancelled?: boolean
    message?: string
    loudness?: ExportLoudness
  }> => {
    // Cancelled while waiting for its turn: skip the render so the queue moves on at once.
    if (job.signal?.aborted) return Promise.resolve({ ok: false, cancelled: true, message: 'cancelled' })
    started = true
    return run(job)
  }
  const task = queue.then(startWhenQueued, startWhenQueued)
  queue = task.then(
    () => undefined,
    () => undefined,
  )
  const signal = job.signal
  if (!signal) return task
  return new Promise((resolve, reject) => {
    let done = false
    const finish = (value: { ok: boolean; cancelled?: boolean; message?: string; loudness?: ExportLoudness }) => {
      if (done) return
      done = true
      signal.removeEventListener('abort', onAbort)
      resolve(value)
    }
    const onAbort = () => {
      // A queued job settles the moment it is cancelled instead of waiting out the render ahead.
      if (!started) finish({ ok: false, cancelled: true, message: 'cancelled' })
    }
    task.then(finish, (error) => {
      if (done) return
      done = true
      signal.removeEventListener('abort', onAbort)
      reject(error)
    })
    signal.addEventListener('abort', onAbort, { once: true })
    if (signal.aborted) onAbort()
  })
}

/** Everything a job needs but the two doors (bytes and progress) — the same shape either way. */
interface EditExportRequest extends TimelineExportPlan {
  container: 'mp4' | 'webm' | 'mp3' | 'gif' | 'webp'
  audioOnly?: boolean
  transparent?: boolean
}

/** Write a whole chunk at an absolute offset, looping over short writes. */
async function writeChunk(handle: FileHandle, bytes: Uint8Array, position: number): Promise<void> {
  let offset = 0
  while (offset < bytes.byteLength) {
    const { bytesWritten } = await handle.write(bytes, offset, bytes.byteLength - offset, position + offset)
    if (bytesWritten <= 0) throw new Error('the export file stopped accepting writes')
    offset += bytesWritten
  }
}

/**
 * One cut into one file.
 *
 * The bytes go into `<outPath>.part` while the encode runs and are renamed onto `outPath` only
 * after the muxer finished, so a failed/cancelled/crashed render never leaves a 0-byte or
 * half-written film under the final name. Chunks are written at their offsets: a muxer seeks,
 * it does not only append.
 */
async function writeCutToFile(
  request: EditExportRequest,
  outPath: string,
  onProgress?: (ratio: number) => void,
  signal?: AbortSignal,
  onStart?: () => void,
): Promise<{ ok: boolean; path?: string; cancelled?: boolean; message?: string; loudness?: ExportLoudness }> {
  const { open, mkdir, rename, rm } = await import('node:fs/promises')
  if (signal?.aborted) return { ok: false, cancelled: true, message: 'cancelled' }
  await mkdir(dirname(outPath), { recursive: true })
  // Write into a sibling `.part` file and rename it onto outPath only once the muxer is
  // finished: a crashed, killed or cancelled encode then leaves at most an obviously
  // incomplete `*.part` (never a 0-byte or half-written .mp4 that looks deliverable), and an
  // existing film at outPath is left untouched when a re-export fails.
  const partPath = `${outPath}.part`
  const handle = await open(partPath, 'w')
  // Chunks arrive over IPC in order; each is written asynchronously in that same order, so a slow
  // disk never stalls the main process event loop (which would freeze every window).
  let writes: Promise<void> = Promise.resolve()
  let writeError: Error | null = null
  const controller = new AbortController()
  const onAbort = () => controller.abort()
  if (signal?.aborted) controller.abort()
  else signal?.addEventListener('abort', onAbort, { once: true })
  const queueWrite = (bytes: Uint8Array, position: number) => {
    writes = writes.then(async () => {
      if (writeError) return
      try {
        await writeChunk(handle, bytes, position)
      } catch (error) {
        writeError = error instanceof Error ? error : new Error(String(error))
        // Stop the encode at the next frame boundary rather than filling a disk that refused us.
        controller.abort()
      }
    })
  }
  let committed = false
  try {
    const result = await exportCut({
      clips: request.clips,
      overlays: request.overlays ?? [],
      ...(request.audioOverlays?.length ? { audioOverlays: request.audioOverlays } : {}),
      width: request.width,
      height: request.height,
      fps: request.fps,
      ...(request.duration !== undefined ? { duration: request.duration } : {}),
      ...(request.videoBitrate !== undefined ? { videoBitrate: request.videoBitrate } : {}),
      ...(request.quality !== undefined ? { quality: request.quality } : {}),
      ...(request.loudnessTarget !== undefined ? { loudnessTarget: request.loudnessTarget } : {}),
      ...(request.motionComponents ? { motionComponents: request.motionComponents } : {}),
      container: request.container,
      audioOnly: request.audioOnly === true,
      ...(request.transparent ? { transparent: true } : {}),
      ...(request.fontDirectory ? { fontDirectory: request.fontDirectory } : {}),
      onChunk: queueWrite,
      ...(onProgress ? { onProgress } : {}),
      ...(onStart ? { onStart } : {}),
      signal: controller.signal,
    })
    // `done` from the page can arrive while the last writes are still in flight.
    await writes
    // Read through a call: the assignment lives in the write callback, not this control flow.
    const failed = ((): Error | null => writeError)()
    if (failed) return { ok: false, message: failed.message }
    if (!result.ok) return result
    // The last write is on disk; publish the finished film in one atomic rename.
    await rename(partPath, outPath)
    committed = true
    return {
      ok: true,
      path: outPath,
      ...(result.loudness ? { loudness: result.loudness } : {}),
    }
  } finally {
    await writes.catch(() => undefined)
    signal?.removeEventListener('abort', onAbort)
    await handle.close()
    if (!committed) {
      await rm(partPath, { force: true }).catch(() => undefined)
    }
  }
}

/**
 * The tool door: a whole cut at a path, with no renderer in the conversation.
 *
 * `timeline_tool export` hands over the document; this flattens it with the same `exportPlanOf` the
 * panel uses, so the file the agent renders is the file the person would have got.
 */
export async function exportCutToFile(input: TimelineExportInput): Promise<TimelineExportResult> {
  const plan = exportPlanOf(input.document, input.pathOf, input.options)
  if (input.motionComponents && Object.keys(input.motionComponents).length > 0) {
    plan.motionComponents = input.motionComponents
  }
  if (input.fontDirectory) plan.fontDirectory = input.fontDirectory
  if (plan.clips.length === 0 && plan.overlays.length === 0) {
    return { ok: false, message: 'this cut is empty — there is nothing to render' }
  }

  const result = await writeCutToFile(
    {
      ...plan,
      container: input.container,
      ...(input.audioOnly ? { audioOnly: true } : {}),
      ...(input.transparent ? { transparent: true } : {}),
    },
    input.outPath,
    input.onProgress,
    input.signal,
    input.onStart,
  )
  if (!result.ok) return result

  const duration =
    plan.duration ??
    Math.max(
      plan.clips.reduce((end, clip) => Math.max(end, clip.start + clip.duration), 0),
      plan.overlays.reduce((end, overlay) => Math.max(end, overlay.start + overlay.duration), 0),
    )
  return {
    ok: true,
    path: input.outPath,
    duration,
    ...(result.loudness ? { loudness: result.loudness } : {}),
  }
}

/**
 * A flattened plan → a file. The browser panel's door: it has the plan, not the document.
 *
 * `writeCutToFile` is the same writer the agent's export uses, so a film rendered from a webui tab
 * and one rendered by `timeline_tool export` are the same encode with the same chunk offsets.
 */
export async function exportPlanToFile(
  plan: TimelineExportPlan,
  request: {
    outPath: string
    container: 'mp4' | 'webm' | 'mp3' | 'gif' | 'webp'
    audioOnly?: boolean
    transparent?: boolean
  },
  options: { onProgress?: (ratio: number) => void; onStart?: () => void; signal?: AbortSignal } = {},
): Promise<{ ok: boolean; path?: string; cancelled?: boolean; message?: string; loudness?: ExportLoudness }> {
  return writeCutToFile(
    {
      ...plan,
      container: request.container,
      ...(request.audioOnly ? { audioOnly: true } : {}),
      ...(request.transparent ? { transparent: true } : {}),
    },
    request.outPath,
    options.onProgress,
    options.signal,
    options.onStart,
  )
}

async function run(job: EditExportJob): Promise<{
  ok: boolean
  cancelled?: boolean
  message?: string
  loudness?: ExportLoudness
}> {
  if (!job.clips.length && !job.overlays.length) return { ok: false, message: 'this cut has no clips' }
  if (job.transparent && job.container !== 'webm') {
    return {
      ok: false,
      message: 'a transparent export needs the WebM container (VP9/VP8 alpha); MP4 has no alpha channel',
    }
  }
  const pageScript = join(__dirname, 'edit-export-page.js')
  if (!existsSync(pageScript)) return { ok: false, message: 'the export page is missing from this build' }
  // Cancelled while it was still queued behind another render: no window is worth opening.
  if (job.signal?.aborted) return { ok: false, cancelled: true, message: 'cancelled' }
  job.onStart?.()

  const dir = mkdtempSync(join(tmpdir(), 'craft-edit-export-'))
  const pagePath = join(dir, 'export.html')
  // A `file://` document, so its `<script>` and the media it plays share one origin; a data: URL
  // page is opaque and cannot read either.
  writeFileSync(
    pagePath,
    `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#000}</style></head>` +
      `<body><script src="${pathToFileURL(pageScript)}"></script></body></html>`,
    'utf8',
  )

  const window = new BrowserWindow({
    show: false,
    width: 16,
    height: 16,
    webPreferences: {
      preload: join(__dirname, 'edit-export-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      // Not a window anyone sees: it has to keep working while nothing is looking at it.
      backgroundThrottling: false,
    },
  })

  let failure: string | null = null
  let writeFailure: string | null = null
  let chunks = 0
  /** Resolved by the page's `finish` message: the last write is on disk when this resolves. */
  let resolveDone: () => void = () => undefined
  const doneSignal = new Promise<void>((resolve) => {
    resolveDone = resolve
  })

  // Cancelling tears the window down, which stops both the decoder and the encoder at once. The
  // muxer's file handle is closed by the caller, and it deletes the partial file.
  let cancelled = false
  const onAbort = () => {
    cancelled = true
    if (!window.isDestroyed()) window.destroy()
    resolveDone()
  }
  job.signal?.addEventListener('abort', onAbort, { once: true })

  // A hidden page that stops reporting progress holds the export queue forever; tear it down if it
  // makes no progress (frames, audio chunks or muxer bytes) for this long.
  const STALL_TIMEOUT_MS = 120_000
  let lastActivity = Date.now()
  let stalled: string | null = null
  const touch = () => {
    lastActivity = Date.now()
  }
  const watchdog = setInterval(() => {
    if (Date.now() - lastActivity < STALL_TIMEOUT_MS) return
    stalled = 'the export stopped making progress'
    if (!window.isDestroyed()) window.destroy()
    resolveDone()
  }, 5_000)

  const onChunk = (event: Electron.IpcMainEvent, chunk: { data: Uint8Array; position: number }) => {
    if (event.sender !== window.webContents) return
    touch()
    chunks += 1
    try {
      // Queued in arrival order and written at the offset the muxer asked for; the caller flushes
      // the queue before the file is closed.
      job.onChunk(chunk.data, chunk.position)
    } catch (error) {
      writeFailure = error instanceof Error ? error.message : String(error)
    }
  }
  const onProgress = (event: Electron.IpcMainEvent, ratio: number) => {
    if (event.sender !== window.webContents) return
    touch()
    job.onProgress?.(Math.max(0, Math.min(1, Number(ratio) || 0)))
  }
  const onDone = (event: Electron.IpcMainEvent, message?: string | null) => {
    if (event.sender !== window.webContents) return
    touch()
    failure = message ?? null
    resolveDone()
  }
  /** What the page measured on the rendered sound, when the job asked for a loudness target. */
  let loudness: ExportLoudness | undefined
  const onLoudness = (event: Electron.IpcMainEvent, info?: ExportLoudness) => {
    if (event.sender !== window.webContents) return
    touch()
    if (!info || typeof info !== 'object') return
    loudness = {
      target: Number(info.target),
      integratedLufs: info.integratedLufs === null ? null : Number(info.integratedLufs),
      samplePeakDbfs: info.samplePeakDbfs === null ? null : Number(info.samplePeakDbfs),
    }
  }

  let jobPayload: unknown = null
  const onJob = (event: Electron.IpcMainInvokeEvent) => {
    if (event.sender !== window.webContents) return null
    return jobPayload
  }

  ipcMain.on(CHUNK_CHANNEL, onChunk)
  ipcMain.on(PROGRESS_CHANNEL, onProgress)
  ipcMain.on(DONE_CHANNEL, onDone)
  ipcMain.on(LOUDNESS_CHANNEL, onLoudness)
  ipcMain.handle(JOB_CHANNEL, onJob)

  try {
    if (job.signal?.aborted) return { ok: false, cancelled: true, message: 'cancelled' }
    await window.loadFile(pagePath)
    const payload = {
      clips: job.clips.map((clip) => ({
        path: clip.path,
        in: Math.max(0, clip.in),
        duration: Math.max(0.05, clip.duration),
        start: Math.max(0, clip.start),
        kind: clip.kind,
        track: clip.track,
        volume: clip.volume,
        muted: clip.muted,
        fadeIn: clip.fadeIn,
        fadeOut: clip.fadeOut,
        audioFadeIn: clip.audioFadeIn,
        audioFadeOut: clip.audioFadeOut,
        trackFadeIn: clip.trackFadeIn,
        trackFadeOut: clip.trackFadeOut,
        trackStart: clip.trackStart,
        trackEnd: clip.trackEnd,
        automation: clip.automation,
        transform: clip.transform,
        opacity: clip.opacity,
        keyframes: clip.keyframes,
        crop: clip.crop,
        freeze: clip.freeze,
        effect: clip.effect,
        audioEffect: clip.audioEffect,
        speed: clip.speed,
        transition: clip.transition,
        hidden: clip.hidden,
        masks: clip.masks,
      })),
      width: job.width,
      height: job.height,
      fps: job.fps,
      ...(job.duration !== undefined ? { duration: job.duration } : {}),
      videoBitrate: job.videoBitrate,
      quality: job.quality,
      ...(job.loudnessTarget !== undefined ? { loudnessTarget: job.loudnessTarget } : {}),
      container: job.container,
      audioOnly: job.audioOnly === true,
      ...(job.transparent ? { transparent: true } : {}),
      overlays: job.overlays,
      ...(job.audioOverlays ? { audioOverlays: job.audioOverlays } : {}),
      ...(job.motionComponents ? { motionComponents: job.motionComponents } : {}),
      ...(job.fontDirectory ? { fontDirectory: job.fontDirectory } : {}),
      ...(job.masterFade ? { masterFade: job.masterFade } : {}),
    }
    jobPayload = payload
    await window.webContents.executeJavaScript('window.__render()', true)
    // Chunks (including the corrected `moov`) arrive over IPC; wait for the page's own `done` so
    // the file is complete before the handle is closed. A dead page still ends the wait.
    await Promise.race([doneSignal, new Promise<void>((resolve) => setTimeout(resolve, 5000))])
    if (stalled) return { ok: false, message: stalled }
    if (cancelled || job.signal?.aborted) return { ok: false, cancelled: true, message: 'cancelled' }
    if (writeFailure) return { ok: false, message: writeFailure }
    if (failure) return { ok: false, message: failure }
    if (chunks === 0) return { ok: false, message: 'the encoder produced no output' }
    return { ok: true, ...(loudness ? { loudness } : {}) }
  } catch (error) {
    // A destroyed window rejects the pending `executeJavaScript`; that is the cancel, not a fault.
    if (stalled) return { ok: false, message: stalled }
    if (cancelled || job.signal?.aborted) return { ok: false, cancelled: true, message: 'cancelled' }
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  } finally {
    clearInterval(watchdog)
    job.signal?.removeEventListener('abort', onAbort)
    ipcMain.removeListener(CHUNK_CHANNEL, onChunk)
    ipcMain.removeListener(PROGRESS_CHANNEL, onProgress)
    ipcMain.removeListener(DONE_CHANNEL, onDone)
    ipcMain.removeListener(LOUDNESS_CHANNEL, onLoudness)
    ipcMain.removeHandler(JOB_CHANNEL)
    rmSync(dir, { recursive: true, force: true })
    if (!window.isDestroyed()) window.destroy()
  }
}

/**
 * The hidden export page's read door.
 *
 * The page is a `file://` document; a `fetch(file://…)` is blocked there, so its sources arrive
 * through this handle instead. The panel's own export no longer comes through IPC: it is an RPC
 * call to whichever machine owns the files (see `timeline:export`), which is the hub for a remote
 * window.
 */
export function registerEditExportIpc(): void {
  ipcMain.handle('edit-export:read', async (_event: Electron.IpcMainInvokeEvent, path: string) => {
    const { readFile } = await import('node:fs/promises')
    return new Uint8Array(await readFile(path))
  })
  ipcMain.handle('edit-export:size', async (_event: Electron.IpcMainInvokeEvent, path: string) => {
    const { stat } = await import('node:fs/promises')
    return (await stat(path)).size
  })
  ipcMain.handle(
    'edit-export:read-range',
    async (_event: Electron.IpcMainInvokeEvent, path: string, start: number, end: number) => {
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start) {
        throw new Error(`invalid read range for ${path}`)
      }
      const { open } = await import('node:fs/promises')
      const handle = await open(path, 'r')
      try {
        const length = end - start
        const bytes = new Uint8Array(length)
        let offset = 0
        while (offset < length) {
          const { bytesRead } = await handle.read(bytes, offset, length - offset, start + offset)
          if (bytesRead <= 0) throw new Error(`${path}: unexpected end of file`)
          offset += bytesRead
        }
        return bytes
      } finally {
        await handle.close()
      }
    },
  )
}
