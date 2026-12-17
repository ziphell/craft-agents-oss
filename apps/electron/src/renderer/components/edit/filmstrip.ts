/**
 * Timeline filmstrips: one small strip of frames per media source, extracted in a Worker.
 *
 * The Worker decodes with MediaBunny/WebCodecs over ranged media requests and returns JPEG bytes;
 * the UI thread only builds blob URLs, keeps a small LRU and maps a clip's source window onto the
 * cached frames. Requests run one at a time in creation order, so a timeline with many clips never
 * opens a decoder per source. A media-element seek fallback covers codecs the browser's WebCodecs
 * decoder cannot read (and environments without Workers).
 */
import FilmstripWorker from './filmstrip.worker?worker&inline'

export interface FilmstripFrame {
  /** Source seconds of the decoded frame. */
  at: number
  /** Blob URL (Worker path) or data URL (fallback path) an `<img>` can show. */
  src: string
}

export interface Filmstrip {
  duration: number
  frames: FilmstripFrame[]
}

interface ExtractRequest {
  path: string
  url: string
}

const FRAME_COUNT = 12
const FRAME_WIDTH = 96
const FRAME_HEIGHT = 54
const FRAME_QUALITY = 0.6
const MAX_CACHED_SOURCES = 48
const RETRY_COOLDOWN_MS = 10_000

const cache = new Map<string, Filmstrip>()
const queue: ExtractRequest[] = []
const pending = new Set<string>()
const failedAt = new Map<string, number>()
const listeners = new Set<() => void>()
let worker: Worker | null = null
let workerUnavailable = false
let active: ExtractRequest | null = null
let notifyQueued = false

/** Coalesce completions into one React update per animation frame. */
function notify(): void {
  if (notifyQueued) return
  notifyQueued = true
  const flush = (): void => {
    notifyQueued = false
    for (const listener of [...listeners]) {
      try {
        listener()
      } catch {
        /* one subscriber must not stop the rest */
      }
    }
  }
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(flush)
  else queueMicrotask(flush)
}

function remember(path: string, strip: Filmstrip): void {
  cache.delete(path)
  cache.set(path, strip)
  while (cache.size > MAX_CACHED_SOURCES) {
    const oldest = cache.keys().next().value as string | undefined
    if (oldest === undefined || oldest === path) break
    const evicted = cache.get(oldest)
    cache.delete(oldest)
    for (const frame of evicted?.frames ?? []) {
      if (frame.src.startsWith('blob:')) URL.revokeObjectURL(frame.src)
    }
  }
  notify()
}

function runFallback(job: ExtractRequest): void {
  void fallbackExtract(job).then((strip) => {
    pending.delete(job.path)
    if (strip) {
      failedAt.delete(job.path)
      remember(job.path, strip)
    } else {
      failedAt.set(job.path, Date.now())
    }
    if (active === job) active = null
    pump()
  })
}

function extractWithWorker(): Worker | null {
  if (worker) return worker
  try {
    const created = new FilmstripWorker()
    created.onmessage = (
      event: MessageEvent<{
        type: 'ready' | 'error'
        path: string
        duration?: number
        frames?: { at: number; bytes: ArrayBuffer }[]
        message?: string
      }>,
    ) => {
      const message = event.data
      const current = active
      if (!current || message.path !== current.path) return
      if (message.type === 'ready' && message.duration !== undefined && message.frames?.length) {
        active = null
        pending.delete(current.path)
        failedAt.delete(current.path)
        remember(current.path, {
          duration: message.duration,
          frames: message.frames.map((frame) => ({
            at: frame.at,
            src: URL.createObjectURL(new Blob([frame.bytes], { type: 'image/jpeg' })),
          })),
        })
        pump()
        return
      }
      // WebCodecs could not read this file; the media element may still be able to.
      runFallback(current)
    }
    created.onerror = () => {
      workerUnavailable = true
      try {
        created.terminate()
      } catch {
        /* already gone */
      }
      worker = null
      const current = active
      if (current) runFallback(current)
      else pump()
    }
    worker = created
    return created
  } catch {
    workerUnavailable = true
    return null
  }
}

function pump(): void {
  if (active || queue.length === 0) return
  const next = queue.shift()!
  active = next
  if (workerUnavailable || typeof Worker === 'undefined') {
    runFallback(next)
    return
  }
  const target = extractWithWorker()
  if (!target) {
    runFallback(next)
    return
  }
  target.postMessage({
    type: 'extract',
    path: next.path,
    url: next.url,
    frameCount: FRAME_COUNT,
    width: FRAME_WIDTH,
    height: FRAME_HEIGHT,
    quality: FRAME_QUALITY,
  })
}

function request(path: string, url: string): void {
  if (pending.has(path) || cache.has(path)) return
  pending.add(path)
  queue.push({ path, url })
  pump()
}

/**
 * The cached strip for an absolute source path, or null while it is being extracted.
 *
 * `url` is the media address the Worker should read; missing strips are queued automatically.
 */
export function getFilmstrip(path: string, url: string): Filmstrip | null {
  const known = cache.get(path)
  if (known) {
    // Touch for LRU ordering.
    cache.delete(path)
    cache.set(path, known)
    return known
  }
  const failed = failedAt.get(path)
  if (failed !== undefined && Date.now() - failed < RETRY_COOLDOWN_MS) return null
  request(path, url)
  return null
}

/** Subscribe to strip completions (batched per animation frame). */
export function subscribeFilmstrip(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Choose up to six frame URLs covering `[inPoint, inPoint + duration)` of the source. */
export function filmstripPicks(strip: Filmstrip, inPoint: number, duration: number): string[] {
  const { frames, duration: total } = strip
  if (frames.length === 0 || !(total > 0)) return []
  if (frames.length === 1) return [frames[0]!.src]
  const start = Math.max(0, Math.min(total, inPoint))
  const span = Math.max(0.05, Math.min(total - start, duration))
  const samples = Math.max(2, Math.min(6, frames.length))
  const picks: string[] = []
  for (let index = 0; index < samples; index += 1) {
    const time = Math.min(total - 0.001, start + ((index + 0.5) / samples) * span)
    let best = frames[0]!
    let bestDistance = Math.abs(best.at - time)
    for (const frame of frames) {
      const distance = Math.abs(frame.at - time)
      if (distance < bestDistance) {
        best = frame
        bestDistance = distance
      }
    }
    if (picks[picks.length - 1] !== best.src) picks.push(best.src)
  }
  return picks.length > 0 ? picks : [frames[0]!.src]
}

/**
 * Fallback for files WebCodecs cannot decode (or hosts without Workers): seek a hidden `<video>`
 * and read frames through a CORS-clean canvas. Kept off the Worker path because it costs a media
 * element and seeks, and encodes on the calling thread.
 */
async function fallbackExtract(job: ExtractRequest): Promise<Filmstrip | null> {
  const video = document.createElement('video')
  video.muted = true
  video.preload = 'auto'
  video.playsInline = true
  // Reading a frame back out of a canvas needs a CORS request; otherwise `toDataURL` throws.
  video.crossOrigin = 'anonymous'
  video.style.cssText =
    'position:fixed;left:-9999px;top:-9999px;width:2px;height:2px;opacity:0;pointer-events:none'
  document.body.appendChild(video)
  const cleanup = (): void => {
    try {
      video.pause()
      video.removeAttribute('src')
      video.load()
    } catch {
      /* already torn down */
    }
    video.remove()
  }
  try {
    await new Promise<void>((resolve, reject) => {
      const ready = (): void => {
        clearTimeout(timer)
        video.removeEventListener('loadeddata', ready)
        video.removeEventListener('error', failed)
        resolve()
      }
      const failed = (): void => {
        clearTimeout(timer)
        video.removeEventListener('loadeddata', ready)
        video.removeEventListener('error', failed)
        reject(new Error('media decode failed'))
      }
      const timer = setTimeout(failed, 5000)
      video.addEventListener('loadeddata', ready)
      video.addEventListener('error', failed)
      video.src = job.url
      video.load()
    })
    const duration = Number.isFinite(video.duration) ? video.duration : 0
    if (!duration || !video.videoWidth || !video.videoHeight) return null
    const canvas = document.createElement('canvas')
    canvas.width = FRAME_WIDTH
    canvas.height = FRAME_HEIGHT
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    const frames: FilmstripFrame[] = []
    for (let index = 0; index < FRAME_COUNT; index += 1) {
      const at = Math.min(Math.max(0, duration - 0.001), (duration * (index + 0.5)) / FRAME_COUNT)
      await new Promise<void>((resolve) => {
        let settled = false
        const done = (): void => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          video.removeEventListener('seeked', done)
          resolve()
        }
        const timer = setTimeout(done, 1200)
        video.addEventListener('seeked', done)
        video.currentTime = at
      })
      if (!video.videoWidth || !video.videoHeight || video.readyState < 2) continue
      try {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        frames.push({ at, src: canvas.toDataURL('image/jpeg', FRAME_QUALITY) })
      } catch {
        /* this sample failed; later ones may still decode */
      }
    }
    return frames.length > 0 ? { duration, frames } : null
  } catch {
    return null
  } finally {
    cleanup()
  }
}
