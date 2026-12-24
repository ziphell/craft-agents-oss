/**
 * Browser-side motion component host.
 *
 * Runs a project component (`templates/<id>/component.js`) in a dedicated Web Worker with an
 * OffscreenCanvas, drives it only through `renderFrame(time)`, and hands each frame back as an
 * ImageBitmap. Isolation + timeouts mean a broken or hanging component cannot freeze the page:
 * the worker is terminated, a diagnostic placeholder is drawn for that frame (so a failure is
 * visible instead of silently missing), and the next frame rebuilds a fresh worker.
 *
 * The worker gets no DOM, no preload, no IPC and no Node. Asset access goes through
 * `resolveAsset(src)` which only maps relative paths against the component's own folder URL.
 */

import {
  resolveMotionParams,
  type MotionComponentSource,
  type MotionParamValue,
} from './motion-component.ts'
import type { Picture } from './canvas-compositor.ts'
import { DEFAULT_FONT_ID, projectFontAlias, projectFontIdOf, quoteFontFamily, timelineFontCss } from './fonts.ts'
import { describeMissingGlyphs, missingTextCodePoints } from './font-coverage.ts'
import { loadProjectFontResource, type TimelineFontReader } from './font-loader.ts'

export type { MotionComponentSource }

/** Why a motion frame failed; powers diagnostics and placeholder behaviour. */
export type MotionFailureKind =
  | 'disposed'
  | 'missing-component'
  | 'mount-timeout'
  | 'render-timeout'
  | 'component-error'
  | 'worker-error'
  | 'context-lost'
  | 'font-fallback'

export type MotionFailureStage = 'mount' | 'renderFrame' | 'worker'

export interface MotionFailureInfo {
  overlayId: string
  componentId: string
  message: string
  kind: MotionFailureKind
  stage?: MotionFailureStage
  /** Stack / worker detail for logs; not meant for a toast. */
  detail?: string
}

/** Worker-like handle the host drives. The default creates a same-origin Blob Worker. */
export interface MotionWorkerHandle {
  onMessage: ((data: unknown) => void) | null
  onError: ((message: string) => void) | null
  postMessage: (message: unknown, transfer?: Transferable[]) => void
  terminate: () => void
}

/** How the host creates the worker that runs a component's script. */
export type MotionWorkerFactory = (script: string) => MotionWorkerHandle

export interface MotionHostOptions {
  width: number
  height: number
  components: Record<string, MotionComponentSource>
  /**
   * Project font source for templates: the manifest's `fontFamily` id is loaded, its glyphs are
   * checked against the declared content strings, and the bytes are handed to the worker so the
   * template draws with `host.fontFamily` instead of a system font.
   */
  fontReader?: TimelineFontReader
  /**
   * Creates the worker for a component script. Defaults to a Blob Worker in this document's
   * origin; a host that runs untrusted project code (the Web UI editor) passes a factory whose
   * worker lives in a sandboxed, opaque-origin frame instead.
   */
  createWorker?: MotionWorkerFactory
  /**
   * Preview-only tolerance: when the project font is missing/uncovered, warn via `onFailure`
   * (`kind: 'font-fallback'`) and draw with the catalog family instead of failing the component.
   * Export hosts leave this off so a missing font fails the render.
   */
  allowFontFallback?: boolean
  /** How long `mount` may take before the worker is killed. */
  initTimeoutMs?: number
  /** How long one `renderFrame` may take before the worker is killed. */
  frameTimeoutMs?: number
  /** Called once per failing frame/worker so hosts can surface a hint. */
  onFailure?: (info: MotionFailureInfo) => void
  /**
   * Draw a diagnostic placeholder when a frame fails (default true). Set false when a caller
   * wants a failed overlay to stay empty (for example an encode that must not show UI chrome).
   */
  failurePlaceholder?: boolean
}

/** The fields of a motion overlay the host needs; kept structural so callers can pass EditOverlay. */
export interface MotionOverlayInput {
  id: string
  componentId?: string
  params?: Record<string, MotionParamValue>
  seed?: number
}

interface PendingFrame {
  resolve: (bitmap: ImageBitmap) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

interface WorkerEntry {
  worker: MotionWorkerHandle
  key: string
  ready: Promise<void>
  failReady: (error: Error) => void
  readySettled: boolean
  chain: Promise<void>
  seq: number
  pending: Map<number, PendingFrame>
  disposed: boolean
  /** True once this entry's failure has been reported (queued frames share one report). */
  reported: boolean
}

class MotionFailureError extends Error {
  constructor(
    message: string,
    readonly kind: MotionFailureKind,
    readonly stage?: MotionFailureStage,
    readonly detail?: string,
  ) {
    super(message)
    this.name = 'MotionFailureError'
  }
}

function failureOf(error: unknown): MotionFailureError {
  if (error instanceof MotionFailureError) return error
  const message = error instanceof Error ? error.message : String(error)
  return new MotionFailureError(message, 'component-error')
}

/** The part of the worker script that runs before the component source. */
const WORKER_HEAD = `
let __motionDefinition = null;
let __motionCanvas = null;
let __motionHostTime = 0;
let __motionAssetBase = null;
let __motionFontFamily = null;
try { if (typeof self.window === 'undefined') self.window = self; } catch (_) {}
// Force software 2D canvases inside the worker: GPU-rasterized OffscreenCanvas 2D can differ by a
// rounding step between otherwise identical renders (visible as a nondeterministic check --render).
;(function () {
  const proto = typeof OffscreenCanvas !== 'undefined' && OffscreenCanvas.prototype;
  if (!proto || typeof proto.getContext !== 'function') return;
  const original = proto.getContext;
  proto.getContext = function (type, options) {
    if (type === '2d') return original.call(this, type, Object.assign({ willReadFrequently: true }, options || {}));
    return original.call(this, type, options);
  };
})();
function __motionSeedRandom(seed) {
  let state = (Number(seed) >>> 0) || 0x9e3779b9;
  self.Math.random = function () {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function __motionResolveAsset(src) {
  if (typeof src !== 'string' || !src.trim()) return null;
  if (/^(https?:|data:|blob:|craft-local:|file:)/i.test(src)) return src;
  if (!__motionAssetBase) return null;
  if (String(src).trim().indexOf('asset:') === 0) {
    const assetId = String(src).trim().slice(6).trim();
    if (!assetId || /[^A-Za-z0-9_-]/.test(assetId)) return null;
    try {
      const baseUrl = new URL(__motionAssetBase);
      const marks = ['/templates/', '/motion-files/'];
      let root = baseUrl.origin + '/';
      for (const mark of marks) {
        const idx = baseUrl.pathname.indexOf(mark);
        if (idx >= 0) { root = baseUrl.origin + baseUrl.pathname.slice(0, idx + 1); break; }
      }
      return root + 'vivat-asset/' + encodeURIComponent(assetId);
    } catch (_) { return null; }
  }
  // Electron hosts map the component folder through the app media allowlist:
  // assetBase = "craft-local://media/?path=<encoded folder>/".
  if (__motionAssetBase.indexOf('craft-local://media/?path=') === 0) {
    const folder = decodeURIComponent(__motionAssetBase.slice('craft-local://media/?path='.length));
    const clean = String(src).replace(/^[\\\\/]+/, '');
    if (!clean || clean.split(/[\\\\/]/).indexOf('..') >= 0) return null;
    const joined = folder.replace(/[\\\\/]+$/, '') + '/' + clean;
    return 'craft-local://media/?path=' + encodeURIComponent(joined);
  }
  try {
    const base = new URL(__motionAssetBase);
    const resolved = new URL(src, base);
    // A relative asset drops the base URL's query; the preview token in it must survive.
    if (resolved.origin === base.origin) {
      for (const [key, value] of base.searchParams) {
        if (!resolved.searchParams.has(key)) resolved.searchParams.set(key, value);
      }
    }
    return resolved.href;
  } catch { return null; }
}
async function __motionLoadImage(src) {
  const url = __motionResolveAsset(src);
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await createImageBitmap(blob);
  } catch (_) { return null; }
}
let __motionVideoSeq = 0;
const __motionVideoPending = new Map();
function __motionVideoFrame(src, time) {
  return new Promise(function (resolve) {
    const url = __motionResolveAsset(src);
    if (!url) { resolve(null); return; }
    const id = ++__motionVideoSeq;
    const timer = setTimeout(function () {
      const pending = __motionVideoPending.get(id);
      if (pending) { __motionVideoPending.delete(id); pending.resolve(null); }
    }, 8000);
    __motionVideoPending.set(id, { resolve: resolve, timer: timer });
    self.postMessage({ type: 'video-frame-request', id: id, url: url, time: Number(time) || 0 });
  });
}
self.CraftMotion = {
  define: function (definition) {
    __motionDefinition = definition;
  },
};
`

/** The protocol tail that runs after the component source has registered itself. */
const WORKER_TAIL = `
try {
  Date.now = function () { return Math.round(__motionHostTime * 1000); };
  if (self.performance && typeof self.performance.now === 'function') {
    try {
      Object.defineProperty(self.performance, 'now', {
        value: function () { return __motionHostTime * 1000; },
        configurable: true,
      });
    } catch (_) {}
  }
} catch (_) {}
self.onmessage = async function (event) {
  const message = event && event.data ? event.data : {};
  if (message.type === 'video-frame') {
    const pending = __motionVideoPending.get(message.id);
    if (pending) {
      __motionVideoPending.delete(message.id);
      clearTimeout(pending.timer);
      pending.resolve(message.bitmap || null);
    }
    return;
  }
  try {
    if (message.type === 'init') {
      __motionAssetBase = message.assetBase || null;
      __motionSeedRandom(message.seed);
      __motionHostTime = 0;
      if (!__motionDefinition) {
        throw new Error('component.js did not call CraftMotion.define({...})');
      }
      if (message.font) {
        if (typeof FontFace !== 'function' || !self.fonts || typeof self.fonts.add !== 'function') {
          throw new Error('this browser cannot load project fonts inside a motion worker');
        }
        const face = new FontFace(message.font.family, message.font.bytes);
        await face.load();
        self.fonts.add(face);
        __motionFontFamily = message.font.family;
      } else if (message.fontFamily) {
        __motionFontFamily = message.fontFamily;
      }
      __motionCanvas = new OffscreenCanvas(message.width, message.height);
      if (typeof __motionCanvas.addEventListener === 'function' && !__motionCanvas.__motionLostHook) {
        __motionCanvas.__motionLostHook = true;
        __motionCanvas.addEventListener('webglcontextlost', function (event) {
          if (event && typeof event.preventDefault === 'function') event.preventDefault();
          self.postMessage({ type: 'context-lost' });
        });
      }
      const host = {
        canvas: __motionCanvas,
        width: message.width,
        height: message.height,
        seed: message.seed,
        resolveAsset: __motionResolveAsset,
        loadImage: __motionLoadImage,
        videoFrame: __motionVideoFrame,
        fontFamily: __motionFontFamily,
        THREE: typeof THREE !== 'undefined' ? THREE : undefined,
      };
      await __motionDefinition.mount?.(host, message.params || {});
      self.postMessage({ type: 'ready' });
      return;
    }
    if (message.type === 'render') {
      if (!__motionDefinition || !__motionCanvas) {
        throw new Error('motion component is not mounted');
      }
      __motionHostTime = Number(message.time) || 0;
      await __motionDefinition.renderFrame?.(__motionHostTime);
      const bitmap = __motionCanvas.transferToImageBitmap();
      self.postMessage({ type: 'frame', id: message.id, bitmap }, [bitmap]);
    }
  } catch (error) {
    self.postMessage({
      type: 'error',
      id: message.id,
      stage: message.type === 'init' ? 'mount' : message.type === 'render' ? 'renderFrame' : 'worker',
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error && error.stack ? String(error.stack).slice(0, 800) : '',
    });
  }
};
`

/** The default worker: a Blob Worker in the caller's own origin. */
function createLocalWorker(script: string): MotionWorkerHandle {
  const url = URL.createObjectURL(new Blob([script], { type: 'text/javascript' }))
  const worker = new Worker(url)
  const handle: MotionWorkerHandle = {
    onMessage: null,
    onError: null,
    postMessage(message, transfer) {
      if (transfer && transfer.length > 0) worker.postMessage(message, transfer)
      else worker.postMessage(message)
    },
    terminate() {
      try {
        worker.terminate()
      } catch {
        /* already gone */
      }
      try {
        URL.revokeObjectURL(url)
      } catch {
        /* ignore */
      }
    },
  }
  worker.onmessage = (event) => handle.onMessage?.(event.data)
  worker.onerror = (event) => handle.onError?.(event.message || 'motion worker failed')
  return handle
}

/** Draw a diagnostic placeholder in the overlay's box (in destination pixels). */
function drawFailurePlaceholder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  componentId: string,
  message: string,
): void {
  const pad = Math.max(8, Math.min(width, height) * 0.08)
  const radius = Math.min(12, Math.max(3, Math.min(width, height) * 0.03))
  ctx.save()
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, width, height, radius)
  else ctx.rect(x, y, width, height)
  ctx.fillStyle = 'rgba(38, 12, 18, 0.82)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 112, 132, 0.9)'
  ctx.lineWidth = Math.max(1, Math.min(width, height) * 0.006)
  if (typeof ctx.setLineDash === 'function') ctx.setLineDash([8, 5])
  ctx.stroke()
  if (typeof ctx.setLineDash === 'function') ctx.setLineDash([])

  const titleSize = Math.max(11, Math.min(22, Math.min(width, height) * 0.08))
  const bodySize = Math.max(9, titleSize * 0.62)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillStyle = 'rgba(255, 226, 231, 0.96)'
  ctx.font = `600 ${titleSize}px system-ui, -apple-system, "Segoe UI", sans-serif`
  const title = 'Motion 组件渲染失败'
  if (ctx.measureText(title).width < width - pad * 2) {
    ctx.fillText(title, x + pad, y + pad)
  }
  ctx.fillStyle = 'rgba(255, 196, 205, 0.92)'
  ctx.font = `${bodySize}px system-ui, -apple-system, "Segoe UI", sans-serif`
  const line = `${componentId} · ${message}`
  // Keep the diagnostic readable inside whatever box the overlay claims; clip by measurement.
  let clipped = line
  if (ctx.measureText(clipped).width > width - pad * 2) {
    while (clipped.length > 4 && ctx.measureText(`${clipped}…`).width > width - pad * 2) {
      clipped = clipped.slice(0, -2)
    }
    clipped = `${clipped}…`
  }
  const titleHeight = titleSize + pad * 0.35
  if (ctx.measureText(clipped).width <= width - pad * 2 && height >= pad * 2 + titleHeight + bodySize) {
    ctx.fillText(clipped, x + pad, y + pad + titleHeight)
  }
  ctx.restore()
}

class MotionVideoFrames {
  private readonly entries = new Map<
    string,
    { video: HTMLVideoElement; ready: Promise<HTMLVideoElement | null>; queue: Promise<void>; canvas: OffscreenCanvas | null }
  >()

  async frame(url: string, time: number): Promise<ImageBitmap | null> {
    if (!url || typeof document === 'undefined') return null
    let entry = this.entries.get(url)
    if (!entry) {
      entry = this.open(url)
      this.entries.set(url, entry)
      if (this.entries.size > 8) {
        const oldest = this.entries.keys().next().value as string | undefined
        if (oldest && oldest !== url) this.release(oldest)
      }
    }
    const current = entry
    const video = await current.ready
    if (!video) return null
    const run = async (): Promise<ImageBitmap | null> => this.grab(current, video, time)
    const task = current.queue.then(run, run)
    current.queue = task.then(
      () => undefined,
      () => undefined,
    )
    return task
  }

  private open(url: string) {
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.setAttribute('playsinline', '')
    const ready = new Promise<HTMLVideoElement | null>((resolve) => {
      let settled = false
      let timer: ReturnType<typeof setTimeout> | undefined
      const finish = (ok: boolean) => {
        if (settled) return
        settled = true
        if (timer) clearTimeout(timer)
        video.removeEventListener('loadeddata', onLoaded)
        video.removeEventListener('error', onError)
        resolve(ok ? video : null)
      }
      const onLoaded = () => finish(true)
      const onError = () => finish(false)
      timer = setTimeout(() => finish(false), 8000)
      video.addEventListener('loadeddata', onLoaded)
      video.addEventListener('error', onError)
      video.src = url
      try {
        video.load()
      } catch {
        /* ignore */
      }
    })
    return { video, ready, queue: Promise.resolve() as Promise<void>, canvas: null as OffscreenCanvas | null }
  }

  private async grab(
    entry: { video: HTMLVideoElement; canvas: OffscreenCanvas | null },
    video: HTMLVideoElement,
    time: number,
  ): Promise<ImageBitmap | null> {
    if (!video.videoWidth || !video.videoHeight) return null
    const duration = Number.isFinite(video.duration) ? video.duration : 0
    let target = Math.max(0, time)
    if (duration > 0) target = Math.min(target, Math.max(0, duration - 0.001))
    if (Math.abs(video.currentTime - target) > 0.0005) {
      await new Promise<void>((resolve) => {
        let done = false
        let timer: ReturnType<typeof setTimeout> | undefined
        const finish = () => {
          if (done) return
          done = true
          if (timer) clearTimeout(timer)
          video.removeEventListener('seeked', finish)
          video.removeEventListener('error', finish)
          resolve()
        }
        timer = setTimeout(finish, 3000)
        video.addEventListener('seeked', finish)
        video.addEventListener('error', finish)
        try {
          video.currentTime = target
        } catch {
          finish()
        }
      })
    }
    const w = video.videoWidth
    const h = video.videoHeight
    if (!w || !h) return null
    if (!entry.canvas || entry.canvas.width !== w || entry.canvas.height !== h) {
      entry.canvas = new OffscreenCanvas(w, h)
    }
    const ctx = entry.canvas.getContext('2d')
    if (!ctx) return null
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(video, 0, 0, w, h)
    try {
      return await createImageBitmap(entry.canvas)
    } catch {
      return null
    }
  }

  private release(url: string): void {
    const entry = this.entries.get(url)
    if (!entry) return
    this.entries.delete(url)
    try {
      entry.video.pause()
      entry.video.removeAttribute('src')
      entry.video.load()
    } catch {
      /* ignore */
    }
  }

  dispose(): void {
    for (const url of [...this.entries.keys()]) this.release(url)
  }
}

export class MotionHost {
  private readonly entries = new Map<string, WorkerEntry>()
  private readonly missingReported = new Set<string>()
  private readonly videoFrames = new MotionVideoFrames()

  constructor(private readonly options: MotionHostOptions) {}

  /** One frame of a motion overlay at its local time; null when missing/disposed. */
  frame(overlay: MotionOverlayInput, local: number): Promise<Picture | null> {
    const componentId = overlay.componentId?.trim()
    if (!componentId) return Promise.resolve(null)
    const source = this.options.components[componentId]
    if (!source) {
      if (!this.missingReported.has(componentId)) {
        this.missingReported.add(componentId)
        console.warn('[motion] component is missing:', componentId)
        this.options.onFailure?.({
          overlayId: overlay.id,
          componentId,
          message: `component "${componentId}" is missing`,
          kind: 'missing-component',
        })
      }
      if (this.options.failurePlaceholder === false) return Promise.resolve(null)
      return Promise.resolve({
        width: this.options.width,
        height: this.options.height,
        draw: (ctx, x, y, w, h) =>
          drawFailurePlaceholder(ctx, x, y, w, h, componentId, `component "${componentId}" is missing`),
      })
    }

    const key = JSON.stringify({
      componentId,
      params: overlay.params ?? {},
      seed: overlay.seed ?? 0,
      width: this.options.width,
      height: this.options.height,
      assetBase: source.assetBase ?? null,
    })
    let entry = this.entries.get(overlay.id)
    if (!entry || entry.key !== key || entry.disposed) {
      this.drop(overlay.id)
      entry = this.createEntry(overlay, source, key, componentId)
      this.entries.set(overlay.id, entry)
    }
    const current = entry
    return new Promise<Picture | null>((resolve) => {
      const task = async () => {
        if (current.disposed) {
          resolve(null)
          return
        }
        try {
          await current.ready
          const bitmap = await this.renderFrame(current, local)
          resolve({
            width: bitmap.width,
            height: bitmap.height,
            draw: (ctx, x, y, w, h) => ctx.drawImage(bitmap, x, y, w, h),
            release: () => bitmap.close(),
          })
        } catch (error) {
          const failure = failureOf(error)
          if (failure.kind === 'disposed') {
            resolve(null)
            return
          }
          const firstReport = !current.reported
          current.reported = true
          if (firstReport) {
            console.warn('[motion] frame failed:', failure.message)
            if (failure.detail) console.warn('[motion] component error:', failure.detail)
            this.options.onFailure?.({
              overlayId: overlay.id,
              componentId,
              message: failure.message,
              kind: failure.kind,
              ...(failure.stage ? { stage: failure.stage } : {}),
              ...(failure.detail ? { detail: failure.detail } : {}),
            })
          }
          this.drop(overlay.id)
          if (this.options.failurePlaceholder === false) {
            resolve(null)
            return
          }
          resolve({
            width: this.options.width,
            height: this.options.height,
            draw: (ctx, x, y, w, h) =>
              drawFailurePlaceholder(ctx, x, y, w, h, componentId, failure.message),
          })
        }
      }
      current.chain = current.chain.then(task, task)
    })
  }

  /**
   * Release workers for overlays that are no longer on the timeline.
   *
   * Called by the editor when overlays are deleted or the document changes so long editing
   * sessions do not keep one Worker (and its GPU context) per component ever used.
   */
  prune(activeOverlayIds: Iterable<string>): number {
    const keep = new Set(activeOverlayIds)
    let dropped = 0
    for (const id of [...this.entries.keys()]) {
      if (keep.has(id)) continue
      this.drop(id)
      dropped += 1
    }
    return dropped
  }

  dispose(): void {
    for (const id of [...this.entries.keys()]) this.drop(id)
    this.videoFrames.dispose()
  }

  private createEntry(
    overlay: MotionOverlayInput,
    source: MotionComponentSource,
    key: string,
    componentId: string,
  ): WorkerEntry {
    const three = source.manifest.three === true && source.threeCode ? `${source.threeCode}\n;\n` : ''
    const script = [WORKER_HEAD, '\n', three, source.code, '\n', WORKER_TAIL].join('')
    const worker = (this.options.createWorker ?? createLocalWorker)(script)
    const pending = new Map<number, PendingFrame>()
    let resolveReady!: () => void
    let rejectReady!: (error: Error) => void
    const ready = new Promise<void>((resolve, reject) => {
      resolveReady = resolve
      rejectReady = reject
    })
    const entry: WorkerEntry = {
      worker,
      key,
      ready,
      failReady: rejectReady,
      readySettled: false,
      chain: Promise.resolve(),
      seq: 0,
      pending,
      disposed: false,
      reported: false,
    }
    // A fast mount error can reject `ready` before the frame task awaits it; keep that rejection
    // observed so the runtime does not turn a recoverable component fault into a process warning.
    void ready.catch(() => undefined)

    const failAll = (error: Error): void => {
      if (!entry.readySettled) {
        entry.readySettled = true
        entry.failReady(error)
      }
      for (const [id, frame] of pending) {
        clearTimeout(frame.timer)
        frame.reject(error)
        pending.delete(id)
      }
    }

    let initTimer: ReturnType<typeof setTimeout> | undefined

    worker.onMessage = (data: unknown) => {
      const message = data as {
        type?: string
        id?: number
        bitmap?: ImageBitmap | null
        url?: string
        time?: number
        message?: string
        stack?: string
        stage?: MotionFailureStage
      }
      if (message.type === 'video-frame-request' && typeof message.id === 'number') {
        const requestId = message.id
        const url = String(message.url ?? '')
        const time = Number(message.time) || 0
        void this.videoFrames
          .frame(url, time)
          .then((bitmap) => {
            try {
              if (bitmap) worker.postMessage({ type: 'video-frame', id: requestId, bitmap }, [bitmap])
              else worker.postMessage({ type: 'video-frame', id: requestId, bitmap: null })
            } catch {
              try {
                bitmap?.close()
              } catch {
                /* ignore */
              }
            }
          })
          .catch(() => {
            try {
              worker.postMessage({ type: 'video-frame', id: requestId, bitmap: null })
            } catch {
              /* ignore */
            }
          })
        return
      }
      if (message.type === 'ready') {
        clearTimeout(initTimer)
        if (!entry.readySettled) {
          entry.readySettled = true
          resolveReady()
        }
        return
      }
      if (message.type === 'frame' && typeof message.id === 'number' && message.bitmap) {
        const frame = pending.get(message.id)
        if (!frame) {
          message.bitmap.close()
          return
        }
        clearTimeout(frame.timer)
        pending.delete(message.id)
        frame.resolve(message.bitmap)
        return
      }
      if (message.type === 'context-lost') {
        clearTimeout(initTimer)
        failAll(new MotionFailureError('webgl context lost', 'context-lost', 'renderFrame'))
        return
      }
      if (message.type === 'error') {
        const stage = message.stage ?? 'worker'
        const error = new MotionFailureError(
          message.message ?? 'motion component failed',
          'component-error',
          stage,
          message.stack || undefined,
        )
        if (typeof message.id === 'number') {
          const frame = pending.get(message.id)
          if (frame) {
            clearTimeout(frame.timer)
            pending.delete(message.id)
            frame.reject(error)
            return
          }
        }
        clearTimeout(initTimer)
        failAll(error)
      }
    }
    worker.onError = (detail) => {
      clearTimeout(initTimer)
      const message = detail || undefined
      failAll(new MotionFailureError(message || 'motion worker failed', 'worker-error', 'worker', message))
    }

    const begin = async (): Promise<void> => {
      const params = resolveMotionParams(source.manifest, overlay.params)
      // A component may expose a project-font parameter (e.g. particle-text's fontFamily); it
      // overrides the manifest default, and only known project font ids are honoured.
      const requestedFont =
        typeof params.fontFamily === 'string' ? projectFontIdOf(params.fontFamily) : undefined
      const fontId = requestedFont ?? source.manifest.fontFamily ?? DEFAULT_FONT_ID
      let font: { family: string; bytes: ArrayBuffer } | null = null
      let fallbackFamily: string | null = null
      const reader = this.options.fontReader
      if (reader) {
        try {
          const resource = await loadProjectFontResource(fontId, reader)
          if (resource.systemFamily) {
            // No project file: the catalog font is installed on this machine. The worker names
            // that family directly; there is no file to read a glyph coverage table from.
            fallbackFamily = quoteFontFamily(resource.systemFamily)
          } else {
            if (!resource.bytes || !resource.coverage) {
              throw new Error(`Project font "${fontId}" has no readable font file`)
            }
            const texts: string[] = []
            for (const def of source.manifest.contentParams) {
              const value = params[def.key]
              if (typeof value === 'string') texts.push(value)
              else if (Array.isArray(value)) {
                for (const item of value) if (typeof item === 'string') texts.push(item)
              }
            }
            const missing: string[] = []
            for (const text of texts) {
              for (const char of missingTextCodePoints(resource.coverage, text)) {
                if (!missing.includes(char)) missing.push(char)
              }
            }
            if (missing.length > 0) {
              throw new Error(
                `Project font "${fontId}" has no glyph for ${describeMissingGlyphs(missing)}`,
              )
            }
            const copy = resource.bytes.slice()
            font = { family: projectFontAlias(resource.id), bytes: copy.buffer as ArrayBuffer }
          }
        } catch (error) {
          if (!this.options.allowFontFallback) {
            throw new MotionFailureError(
              error instanceof Error ? error.message : String(error),
              'component-error',
              'mount',
            )
          }
          const message = error instanceof Error ? error.message : String(error)
          this.options.onFailure?.({
            overlayId: overlay.id,
            componentId,
            message,
            kind: 'font-fallback',
            stage: 'mount',
          })
          fallbackFamily = timelineFontCss(fontId)
        }
      }
      initTimer = setTimeout(() => {
        failAll(new MotionFailureError('motion mount timed out', 'mount-timeout', 'mount'))
      }, this.options.initTimeoutMs ?? 3000)
      worker.postMessage(
        {
          type: 'init',
          width: this.options.width,
          height: this.options.height,
          params,
          seed: overlay.seed ?? 0,
          assetBase: source.assetBase ?? null,
          ...(font ? { font } : {}),
          ...(fallbackFamily ? { fontFamily: fallbackFamily } : {}),
        },
        font ? [font.bytes] : [],
      )
    }
    void begin().catch((error: unknown) => {
      clearTimeout(initTimer)
      failAll(failureOf(error))
    })
    return entry
  }

  private renderFrame(entry: WorkerEntry, local: number): Promise<ImageBitmap> {
    return new Promise<ImageBitmap>((resolve, reject) => {
      const id = (entry.seq += 1)
      const timer = setTimeout(() => {
        entry.pending.delete(id)
        reject(new MotionFailureError('motion renderFrame timed out', 'render-timeout', 'renderFrame'))
      }, this.options.frameTimeoutMs ?? 1000)
      entry.pending.set(id, { resolve, reject, timer })
      entry.worker.postMessage({ type: 'render', id, time: local })
    })
  }

  private drop(id: string): void {
    const entry = this.entries.get(id)
    if (!entry) return
    this.entries.delete(id)
    entry.disposed = true
    for (const frame of entry.pending.values()) {
      clearTimeout(frame.timer)
      frame.reject(new MotionFailureError('motion host disposed', 'disposed'))
    }
    entry.pending.clear()
    try {
      entry.worker.terminate()
    } catch {
      /* already gone */
    }
  }
}
