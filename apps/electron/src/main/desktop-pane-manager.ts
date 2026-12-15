/**
 * DesktopPaneManager — this machine's desktop, as a pane.
 *
 * Sibling of `AndroidPaneManager`, not of the device link: the picture is produced here by
 * cua-driver's desktop capture (`get_desktop_state`) and travels only to the client that asked.
 * The driver captures the display in native (physical) pixels; frames are downscaled to the
 * display's logical size before JPEG encoding so a 2× screen does not ship 4× the pixels, and
 * input from the viewer (logical pixels) is scaled back to native pixels on dispatch. Frames are
 * re-encoded to JPEG with Electron's own `nativeImage` (no extra dependency) and skipped when the
 * screen did not change.
 *
 * A human viewer and an agent take turns through the same desktop lease in `ComputerUseManager`:
 * while one holds it, the other's start fails with the ordinary busy error.
 *
 * Self-view guard: when the viewer runs on this same machine (an Electron pane, or a WebUI
 * browser opened locally), the stream is view-only — every input event is swallowed, because the
 * pane would otherwise receive its own injected input back on its canvas / textarea and forward
 * it again forever. A viewer on another machine keeps input; its events still must not land on a
 * local viewer window (`landsOnOwnViewer`).
 */

import { randomUUID } from 'node:crypto'
import { BrowserWindow, nativeImage, screen } from 'electron'
import type {
  DesktopStreamFrame,
  DesktopStreamInput,
  DesktopStreamStartResult,
  DesktopStreamStateEvent,
} from '@craft-agent/shared/protocol'
import type { ComputerUseManager, DesktopPaneFns } from './computer-use-manager'

/** Capture poll interval: one capture at a time, then wait out the rest of this budget. */
const FRAME_INTERVAL_MS = 100
/** JPEG quality: text stays readable at a fraction of the PNG's size. */
const JPEG_QUALITY = 72
/**
 * Capture failures fall into two groups:
 *
 * 1. Wait and resume — a secure desktop is in front (UAC prompt, lock screen, disconnected RDP
 *    session), or the whole-screen GDI capture hit an invalid screen DC (`BitBlt failed …
 *    0x80070006`, upstream issue #4064, seen while RDP is disconnected/reconnecting). There is
 *    nothing to fix and the state clears on its own, so the stream pauses and polls until the
 *    desktop is back rather than giving up after a fixed budget.
 * 2. Restart — the driver utility process crashed or was killed on timeout: the proxy restarts
 *    it lazily and replays the lease. This keeps a bounded retry budget.
 *
 * Anything else (desktop busy, switch off) is not retryable. Every failure above tells the
 * viewer `reconnecting`.
 */
const MAX_RECOVERIES = 12
const RECOVERY_DELAYS_MS = [300, 800, 1500, 2500, 4000, 5000]
/** How often to check whether the screen is capturable again after a wait-type failure. */
const WAITING_POLL_MS = 1000

/** Errors that mean the utility process died and a fresh one will be started. */
function isRecoverableCaptureError(message: string): boolean {
  const text = message.toLowerCase()
  return (
    // The utility process went away; `computer-use-process-driver.ts` restarts it on next call.
    text.includes('desktop driver exited unexpectedly') ||
    text.includes('desktop driver stopped responding') ||
    text.includes('desktop driver process did not start in time') ||
    text.includes('exited while starting')
  )
}

/**
 * Whether capture failed only because there is no usable desktop right now — UAC, lock screen,
 * disconnected RDP session, or the invalid screen DC that comes with them. Waits for it to come
 * back without spending the recovery budget or ending the stream.
 */
function isWaitingCaptureFailure(message: string): boolean {
  const text = message.toLowerCase()
  return (
    text.includes('secure desktop') ||
    text.includes('not exposing an interactive desktop') ||
    // Whole-screen capture's unchecked screen DC — transient on RDP (upstream #4064).
    text.includes('bitblt failed') ||
    text.includes('0x80070006') ||
    text.includes('invalid handle') ||
    text.includes('句柄无效')
  )
}

interface Stream {
  id: string
  clientId: string
  fns: DesktopPaneFns
  /** The local window displaying this stream, when the viewer is on this machine. */
  viewerWindow: BrowserWindow | null
  /** True when the viewer (Electron window or browser) is on this same machine. */
  viewerOnHost: boolean
  stopped: boolean
  timer: NodeJS.Timeout | null
  /** Input dispatch chain: events keep arrival order and never interleave a drag. */
  queue: Promise<void>
  /** Last capture kept for dedupe — an unchanged screen sends no frame. */
  lastPng: Buffer | null
  /** Physical desktop pixels per transmitted (logical) frame pixel — maps input back. */
  inputScaleX: number
  inputScaleY: number
  /** Consecutive driver-restart failures since the last good capture. */
  recoveries: number
  onFrame: (frame: DesktopStreamFrame) => void
  onEnded: (streamId: string, reason: string) => void
  onState: (event: DesktopStreamStateEvent) => void
}

export interface DesktopPaneStartOptions {
  clientId: string
  /** The local window showing the pane, or null/absent for a viewer on another machine. */
  viewerWindow?: BrowserWindow | null
  /** True when the viewer runs on this machine (a WebUI opened locally, for instance). */
  viewerOnHost?: boolean
  onFrame: (frame: DesktopStreamFrame) => void
  onEnded: (streamId: string, reason: string) => void
  /** Recovery state changes, sent only to this client. */
  onState?: (event: DesktopStreamStateEvent) => void
}

function containsPoint(win: BrowserWindow, x: number, y: number): boolean {
  const bounds = win.getBounds()
  return x >= bounds.x && x < bounds.x + bounds.width && y >= bounds.y && y < bounds.y + bounds.height
}

interface CapturedFrame {
  /** Raw driver capture (physical pixels) — kept only for change detection. */
  png: Buffer
  jpeg: Buffer
  /** Size sent to the viewer: 1× logical (DIP) display pixels. */
  width: number
  height: number
  /** Physical desktop pixels per transmitted pixel — used to map input back. */
  scaleX: number
  scaleY: number
}

async function captureFrame(fns: DesktopPaneFns): Promise<CapturedFrame> {
  const { data, mimeType } = await fns.capture()
  const source = Buffer.from(data, 'base64')
  const image = nativeImage.createFromBuffer(source)
  if (image.isEmpty()) throw new Error('The desktop capture produced an empty image.')
  const native = image.getSize()
  // `get_desktop_state` captures the display in true screen (physical) pixels: on a 2× display
  // that is 4× the pixels of the same picture at logical size, i.e. pure bandwidth and encode
  // cost. Send the display's logical size instead and scale input back up on dispatch.
  const logicalSize = screen.getPrimaryDisplay().size
  const downscale = native.width > logicalSize.width || native.height > logicalSize.height
  const width = downscale ? Math.max(1, Math.round(logicalSize.width)) : native.width
  const height = downscale ? Math.max(1, Math.round(logicalSize.height)) : native.height
  const resized = downscale
    ? image.resize({ width, height, quality: 'good' })
    : image
  const jpeg = mimeType === 'image/jpeg' && !downscale ? source : resized.toJPEG(JPEG_QUALITY)
  return {
    png: source,
    jpeg,
    width,
    height,
    scaleX: native.width / width,
    scaleY: native.height / height,
  }
}

/** Viewer coordinates are logical pixels; the driver's desktop space is native display pixels. */
function scaleInputEvent(
  event: DesktopStreamInput,
  scaleX: number,
  scaleY: number,
): DesktopStreamInput {
  if (scaleX === 1 && scaleY === 1) return event
  switch (event.type) {
    case 'mouse':
      return { ...event, x: Math.round(event.x * scaleX), y: Math.round(event.y * scaleY) }
    case 'click':
      return { ...event, x: Math.round(event.x * scaleX), y: Math.round(event.y * scaleY) }
    case 'scroll':
      return { ...event, x: Math.round(event.x * scaleX), y: Math.round(event.y * scaleY) }
    case 'drag':
      return {
        ...event,
        fromX: Math.round(event.fromX * scaleX),
        fromY: Math.round(event.fromY * scaleY),
        toX: Math.round(event.toX * scaleX),
        toY: Math.round(event.toY * scaleY),
      }
    default:
      return event
  }
}

export class DesktopPaneManager {
  private readonly streams = new Map<string, Stream>()
  private getComputerUse: () => ComputerUseManager | null = () => null

  /** The main process wires the manager once `ComputerUseManager` exists. */
  setComputerUse(getter: () => ComputerUseManager | null): void {
    this.getComputerUse = getter
  }

  ownsStream(streamId: string, clientId: string): boolean {
    const stream = this.streams.get(streamId)
    return Boolean(stream && stream.clientId === clientId)
  }

  /**
   * Start watching this machine's desktop.
   *
   * The first capture is taken before the call returns, so a start that cannot get a picture (no
   * switch, no driver, another holder) fails here instead of leaving a pane on a blank screen.
   */
  async start(options: DesktopPaneStartOptions): Promise<DesktopStreamStartResult> {
    await this.stopClient(options.clientId)
    const manager = this.getComputerUse()
    if (!manager) throw new Error('This host has no desktop control manager.')
    const fns = await manager.desktopPaneFor(options.clientId)

    let first: Awaited<ReturnType<typeof captureFrame>>
    try {
      first = await captureFrame(fns)
    } catch (error) {
      await fns.release().catch(() => {})
      throw error
    }

    const id = randomUUID()
    const stream: Stream = {
      id,
      clientId: options.clientId,
      fns,
      viewerWindow: options.viewerWindow ?? null,
      viewerOnHost: Boolean(options.viewerWindow) || options.viewerOnHost === true,
      stopped: false,
      timer: null,
      queue: Promise.resolve(),
      // Null, not `first.png`: the first tick runs right after the start reply and must send a
      // frame, even when the screen has not changed since the probe capture.
      lastPng: null,
      inputScaleX: first.scaleX,
      inputScaleY: first.scaleY,
      recoveries: 0,
      onFrame: options.onFrame,
      onEnded: options.onEnded,
      onState: options.onState ?? (() => {}),
    }
    this.streams.set(id, stream)
    // The first frame goes out on the next tick, after the start reply has reached the caller —
    // a frame pushed before it would arrive at a viewer that does not know its streamId yet.
    this.schedule(stream, 0)
    return { streamId: id, width: first.width, height: first.height }
  }

  /** Stop one stream (asked or ended). Does not notify `onEnded` — the caller decides. */
  async stop(streamId: string): Promise<void> {
    const stream = this.streams.get(streamId)
    if (!stream) return
    stream.stopped = true
    if (stream.timer) clearTimeout(stream.timer)
    stream.timer = null
    this.streams.delete(streamId)
    await stream.queue.catch(() => {})
    await stream.fns.release().catch(() => {})
  }

  /** Stop whatever this client was watching — a second start replaces it. */
  private async stopClient(clientId: string): Promise<void> {
    const existing = [...this.streams.values()].filter((s) => s.clientId === clientId)
    for (const stream of existing) await this.stop(stream.id)
  }

  /** Dispatch viewer input in order. Coordinates are 1× logical desktop pixels. */
  async input(streamId: string, events: DesktopStreamInput[]): Promise<void> {
    const stream = this.streams.get(streamId)
    if (!stream) throw new Error('That desktop stream is no longer running.')
    if (!Array.isArray(events) || events.length === 0) return
    if (events.length > 64) throw new Error('Too many input events in one batch.')
    for (const event of events) {
      if (!event || typeof event !== 'object' || typeof (event as { type?: unknown }).type !== 'string') {
        throw new Error('Each desktop input event needs a type.')
      }
    }
    const run = stream.queue.then(async () => {
      for (const event of events) {
        if (stream.stopped) return
        // A viewer on this same machine (an Electron pane or a WebUI browser opened here) is
        // displaying the very screen it sits on: the pointer and keys the person uses on the pane
        // are already the desktop's own. Forwarding them teleports the real cursor to the mirrored
        // coordinate (often outside the window once the picture is scaled) and clicks / scrolls
        // something else, then the pane's own handlers catch it again — input loops and
        // wandering. Local self-view is therefore view-only: the pane swallows its input like a
        // shield. A viewer on another machine keeps input.
        if (stream.viewerOnHost) continue
        // A remote viewer's input must still not land on a local viewer window that happens to
        // be open on this desktop, for the same reason.
        if (this.landsOnOwnViewer(event)) continue
        await stream.fns.dispatch(scaleInputEvent(event, stream.inputScaleX, stream.inputScaleY))
      }
    })
    stream.queue = run.catch(() => {})
    await run
  }

  /**
   * Whether `event` would be injected back into a window that is itself displaying a desktop
   * stream (the pane open on the desktop it captures). Only local viewers have a `viewerWindow`,
   * so input from a remote viewer is never guarded.
   */
  private landsOnOwnViewer(event: DesktopStreamInput): boolean {
    const viewers = [...this.streams.values()]
      .map((stream) => stream.viewerWindow)
      .filter((win): win is BrowserWindow => Boolean(win && !win.isDestroyed()))
    if (viewers.length === 0) return false
    switch (event.type) {
      case 'mouse':
      case 'click':
      case 'scroll':
        return viewers.some((win) => containsPoint(win, event.x, event.y))
      case 'drag':
        return viewers.some(
          (win) =>
            containsPoint(win, event.fromX, event.fromY) ||
            containsPoint(win, event.toX, event.toY),
        )
      case 'key':
      case 'text': {
        // Keys go wherever the foreground window is; if that is a viewer's own window, the
        // injected keystroke lands in its focused input and is forwarded straight back.
        const focused = BrowserWindow.getFocusedWindow()
        return Boolean(focused && viewers.some((win) => win.id === focused.id))
      }
      default:
        return false
    }
  }

  /** Every stream is over (app quitting). */
  async stopAll(): Promise<void> {
    for (const id of [...this.streams.keys()]) await this.stop(id)
  }

  private schedule(stream: Stream, delayMs: number): void {
    if (stream.stopped) return
    stream.timer = setTimeout(() => {
      void this.tick(stream)
    }, Math.max(0, delayMs))
    stream.timer.unref?.()
  }

  private async tick(stream: Stream): Promise<void> {
    if (stream.stopped) return
    const started = Date.now()
    try {
      const next = await captureFrame(stream.fns)
      if (stream.stopped) return
      stream.inputScaleX = next.scaleX
      stream.inputScaleY = next.scaleY
      if (stream.recoveries > 0) {
        stream.recoveries = 0
        stream.onState({ streamId: stream.id, state: 'live' })
      }
      if (!stream.lastPng || !stream.lastPng.equals(next.png)) {
        stream.lastPng = next.png
        stream.onFrame({
          streamId: stream.id,
          data: next.jpeg.toString('base64'),
          width: next.width,
          height: next.height,
          atMs: Date.now(),
        })
      }
    } catch (error) {
      if (stream.stopped) return
      const reason = error instanceof Error ? error.message : String(error)
      if (isWaitingCaptureFailure(reason)) {
        // UAC prompt, lock screen, disconnected RDP session, or the screen-DC failure it leaves
        // behind: capture pauses and checks again until the desktop is back, then the next good
        // frame tells the viewer `live`. This wait does not spend the recovery budget — the
        // disconnect may last as long as it lasts.
        stream.lastPng = null
        if (stream.recoveries === 0) {
          stream.recoveries = 1
          stream.onState({ streamId: stream.id, state: 'reconnecting', message: reason })
        }
        this.schedule(stream, WAITING_POLL_MS)
        return
      }
      if (isRecoverableCaptureError(reason) && stream.recoveries < MAX_RECOVERIES) {
        // Either the worker died and will be restarted (and its lease replayed) by the proxy, or
        // the whole-screen capture hit a transient RDP screen-DC failure. Keep the stream (and its
        // lease) and try again after the backoff.
        stream.recoveries += 1
        stream.lastPng = null // force a fresh frame once capture succeeds again
        stream.onState({ streamId: stream.id, state: 'reconnecting', message: reason })
        this.schedule(
          stream,
          RECOVERY_DELAYS_MS[Math.min(stream.recoveries - 1, RECOVERY_DELAYS_MS.length - 1)],
        )
        return
      }
      this.streams.delete(stream.id)
      stream.stopped = true
      if (stream.timer) clearTimeout(stream.timer)
      stream.timer = null
      await stream.fns.release().catch(() => {})
      stream.onEnded(stream.id, reason)
      return
    }
    this.schedule(stream, FRAME_INTERVAL_MS - (Date.now() - started))
  }
}

/** The one instance the Electron main process uses. */
export const desktopPaneManager = new DesktopPaneManager()
