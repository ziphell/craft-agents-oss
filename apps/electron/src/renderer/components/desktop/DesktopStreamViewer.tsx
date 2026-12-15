/**
 * This machine's desktop, as a pane — JPEG frames in, pointer and keyboard out.
 *
 * The picture is the coordinate space: frames are captured at 1× logical desktop pixels and every
 * pointer event is mapped through the painted box into those same pixels, so a click lands where
 * it looks and nothing scales in between.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PreviewHeader } from '@craft-agent/ui'
import { cn } from '@/lib/utils'
import type { DesktopStreamFrame, DesktopStreamInput } from '../../../shared/types'

type Phase =
  | { kind: 'connecting' }
  | { kind: 'live'; width: number; height: number }
  | { kind: 'error'; message: string }

type Button = 'left' | 'right' | 'middle'

/** Mouse-move events are sent at most this often; pointer moves come faster than the screen. */
const MOVE_INTERVAL_MS = 33
/** A single click waits this long so a quick second click can become a double-click. */
const CLICK_DELAY_MS = 220
/** Movement past this many logical pixels is a drag, not a click. */
const DRAG_THRESHOLD_PX = 6

function buttonOf(button: number): Button {
  return button === 2 ? 'right' : button === 1 ? 'middle' : 'left'
}

/** KeyboardEvent.key → the driver's key vocabulary for non-printable keys. */
const SPECIAL_KEYS: Record<string, string> = {
  Enter: 'return',
  Escape: 'escape',
  Tab: 'tab',
  Backspace: 'backspace',
  Delete: 'delete',
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  Home: 'home',
  End: 'end',
  PageUp: 'pageup',
  PageDown: 'pagedown',
}

export function DesktopStreamViewer({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const streamIdRef = useRef<string | null>(null)
  const sizeRef = useRef<{ width: number; height: number } | null>(null)
  const composingRef = useRef(false)
  const pointerRef = useRef<{ downX: number; downY: number; button: Button; at: number } | null>(null)
  const pendingClickRef = useRef<{ timer: number; x: number; y: number; button: Button } | null>(null)
  const lastMoveRef = useRef(0)
  const decodingRef = useRef(false)
  const pendingFrameRef = useRef<DesktopStreamFrame | null>(null)
  const framesRef = useRef({ count: 0, since: 0 })
  const frameHandlerRef = useRef<(frame: DesktopStreamFrame) => void>(() => {})

  const [phase, setPhase] = useState<Phase>({ kind: 'connecting' })
  const [notice, setNotice] = useState<string | null>(null)
  const [fps, setFps] = useState(0)
  /** Non-null while the main process is recovering from a driver restart. */
  const [reconnecting, setReconnecting] = useState<string | null>(null)

  const send = useCallback((events: DesktopStreamInput[]) => {
    const streamId = streamIdRef.current
    if (!streamId || events.length === 0) return
    void window.electronAPI.desktopPane.streamInput(streamId, events).catch((error: unknown) => {
      setNotice(error instanceof Error ? error.message : String(error))
    })
  }, [])

  const drawFrame = useCallback(async (frame: DesktopStreamFrame) => {
    let bitmap: ImageBitmap
    try {
      const binary = atob(frame.data)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
      bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }))
    } catch {
      return
    }
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    try {
      if (canvas && context) {
        if (canvas.width !== frame.width || canvas.height !== frame.height) {
          canvas.width = frame.width
          canvas.height = frame.height
        }
        context.drawImage(bitmap, 0, 0, frame.width, frame.height)
        sizeRef.current = { width: frame.width, height: frame.height }
        const counter = framesRef.current
        counter.count += 1
        const now = performance.now()
        if (!counter.since) counter.since = now
        const elapsed = (now - counter.since) / 1000
        if (elapsed >= 0.5) {
          setFps(counter.count / elapsed)
          counter.count = 0
          counter.since = now
        }
      }
    } finally {
      bitmap.close()
    }
  }, [])

  /** Decode one frame at a time; a frame that lands mid-decode replaces the one waiting. */
  const handleFrame = useCallback(
    (frame: DesktopStreamFrame) => {
      if (decodingRef.current) {
        pendingFrameRef.current = frame
        return
      }
      decodingRef.current = true
      void drawFrame(frame).finally(() => {
        decodingRef.current = false
        const next = pendingFrameRef.current
        pendingFrameRef.current = null
        if (next) frameHandlerRef.current(next)
      })
    },
    [drawFrame],
  )
  frameHandlerRef.current = handleFrame

  // Mount: subscribe, start the stream, and stop it on the way out.
  useEffect(() => {
    let cancelled = false
    const offFrame = window.electronAPI.desktopPane.onStreamFrame((frame) => {
      if (frame.streamId !== streamIdRef.current) return
      frameHandlerRef.current(frame)
    })
    const offEnded = window.electronAPI.desktopPane.onStreamEnded((ended, reason) => {
      if (ended !== streamIdRef.current) return
      setReconnecting(null)
      setPhase({ kind: 'error', message: reason })
    })
    const offState = window.electronAPI.desktopPane.onStreamState((event) => {
      if (event.streamId !== streamIdRef.current) return
      setReconnecting(event.state === 'reconnecting' ? (event.message ?? '') : null)
    })

    void (async () => {
      try {
        const started = await window.electronAPI.desktopPane.streamStart()
        if (cancelled) {
          await window.electronAPI.desktopPane.streamStop(started.streamId).catch(() => {})
          return
        }
        streamIdRef.current = started.streamId
        sizeRef.current = { width: started.width, height: started.height }
        setPhase({ kind: 'live', width: started.width, height: started.height })
      } catch (error) {
        if (!cancelled) {
          setPhase({ kind: 'error', message: error instanceof Error ? error.message : String(error) })
        }
      }
    })()

    return () => {
      cancelled = true
      offFrame()
      offEnded()
      offState()
      setReconnecting(null)
      const streamId = streamIdRef.current
      streamIdRef.current = null
      const pending = pendingClickRef.current
      if (pending) {
        window.clearTimeout(pending.timer)
        pendingClickRef.current = null
      }
      if (streamId) void window.electronAPI.desktopPane.streamStop(streamId).catch(() => {})
    }
  }, [])

  // Keyboard follows the picture: live means the sink takes focus.
  useEffect(() => {
    if (phase.kind === 'live') inputRef.current?.focus({ preventScroll: true })
  }, [phase.kind])

  /** A pointer position as a 1× logical desktop pixel. */
  const toLogical = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current
    const size = sizeRef.current
    if (!canvas || !size) return null
    const rect = canvas.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0 || canvas.width === 0 || canvas.height === 0) return null

    // The painted area: the element's box shrunk to the canvas' own aspect ratio.
    const aspect = canvas.width / canvas.height
    let paintedWidth = rect.width
    let paintedHeight = rect.height
    if (paintedWidth / paintedHeight > aspect) paintedWidth = paintedHeight * aspect
    else paintedHeight = paintedWidth / aspect
    const offsetX = (rect.width - paintedWidth) / 2
    const offsetY = (rect.height - paintedHeight) / 2

    const x = ((clientX - rect.left - offsetX) / paintedWidth) * size.width
    const y = ((clientY - rect.top - offsetY) / paintedHeight) * size.height
    return {
      x: Math.round(Math.max(0, Math.min(size.width - 1, x))),
      y: Math.round(Math.max(0, Math.min(size.height - 1, y))),
    }
  }, [])

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      if (phase.kind !== 'live') return
      const point = toLogical(event.clientX, event.clientY)
      if (!point) return
      event.preventDefault()
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch { /* a synthetic pointer id cannot be captured; the move/up handlers still work */ }
      inputRef.current?.focus({ preventScroll: true })
      pointerRef.current = {
        downX: point.x,
        downY: point.y,
        button: buttonOf(event.button),
        at: performance.now(),
      }
    },
    [phase.kind, toLogical],
  )

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      if (phase.kind !== 'live') return
      if (pointerRef.current) return
      const point = toLogical(event.clientX, event.clientY)
      if (!point) return
      const now = performance.now()
      if (now - lastMoveRef.current < MOVE_INTERVAL_MS) return
      lastMoveRef.current = now
      send([{ type: 'mouse', action: 'move', x: point.x, y: point.y }])
    },
    [phase.kind, send, toLogical],
  )

  const handlePointerUp = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const start = pointerRef.current
      pointerRef.current = null
      if (!start) return
      const point = toLogical(event.clientX, event.clientY)
      if (!point) return

      if (Math.hypot(point.x - start.downX, point.y - start.downY) >= DRAG_THRESHOLD_PX) {
        const durationMs = Math.min(1500, Math.max(100, performance.now() - start.at))
        send([{
          type: 'drag',
          fromX: start.downX,
          fromY: start.downY,
          toX: point.x,
          toY: point.y,
          button: start.button,
          durationMs,
        }])
        return
      }

      // A single click waits briefly so a quick second click becomes one double-click.
      const pending = pendingClickRef.current
      if (pending) {
        window.clearTimeout(pending.timer)
        pendingClickRef.current = null
        send([{ type: 'click', x: point.x, y: point.y, button: start.button, count: 2 }])
        return
      }
      pendingClickRef.current = {
        timer: window.setTimeout(() => {
          const waiting = pendingClickRef.current
          pendingClickRef.current = null
          if (waiting) send([{ type: 'click', x: waiting.x, y: waiting.y, button: waiting.button, count: 1 }])
        }, CLICK_DELAY_MS),
        x: point.x,
        y: point.y,
        button: start.button,
      }
    },
    [send, toLogical],
  )

  // Wheel needs a non-passive native listener: React's synthetic wheel handler cannot prevent
  // the page from scrolling behind the overlay.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      if (phase.kind !== 'live') return
      const point = toLogical(event.clientX, event.clientY)
      if (!point) return
      const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY)
      const delta = horizontal ? event.deltaX : event.deltaY
      if (delta === 0) return
      const direction = horizontal ? (delta > 0 ? 'right' : 'left') : delta > 0 ? 'down' : 'up'
      const amount = Math.min(10, Math.max(1, Math.round(Math.abs(delta) / 100)))
      send([{ type: 'scroll', x: point.x, y: point.y, direction, amount }])
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
  }, [phase.kind, send, toLogical])

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (composingRef.current) return

      const modifiers: string[] = []
      if (event.ctrlKey) modifiers.push('ctrl')
      if (event.altKey) modifiers.push('alt')
      if (event.shiftKey) modifiers.push('shift')
      const meta = typeof navigator !== 'undefined' && /Mac/i.test(navigator.userAgent) ? 'cmd' : 'win'
      if (event.metaKey) modifiers.push(meta)
      const hasCommand = event.ctrlKey || event.altKey || event.metaKey

      const special = SPECIAL_KEYS[event.key] ?? (/^F([1-9]|1[0-2])$/.test(event.key) ? event.key.toLowerCase() : undefined)
      if (special) {
        event.preventDefault()
        send([{ type: 'key', key: special, ...(modifiers.length ? { modifiers } : {}) }])
        return
      }

      if (hasCommand) {
        if (event.key.length === 1) {
          event.preventDefault()
          send([{ type: 'key', key: event.key.toLowerCase(), modifiers }])
        }
        return
      }

      if (event.key.length === 1) {
        event.preventDefault()
        send([{ type: 'text', text: event.key }])
      }
    },
    [send],
  )

  const statusLabel =
    phase.kind === 'error'
      ? t('desktopPane.noPicture', '无画面')
      : phase.kind === 'connecting'
        ? t('desktopPane.connecting', '正在连接桌面…')
        : reconnecting !== null
          ? t('desktopPane.reconnectingShort', '重连中…')
          : `${phase.width}×${phase.height}${fps > 0 ? ` · ${Math.round(fps)} fps` : ''}`

  return (
    <div className="flex h-full min-h-0 flex-col bg-black">
      <PreviewHeader onClose={onClose}>
        <span className="flex items-center gap-2 text-xs">
          <span
            className={cn(
              'h-1.5 w-1.5 shrink-0 rounded-full',
              phase.kind === 'live' && reconnecting === null
                ? 'bg-green-500'
                : phase.kind === 'error'
                  ? 'bg-red-500'
                  : 'animate-pulse bg-yellow-500',
            )}
          />
          <span className="text-foreground/80">{t('desktopPane.title', '远程桌面')}</span>
          <span className="text-foreground/50">{statusLabel}</span>
        </span>
      </PreviewHeader>

      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        {(notice || reconnecting !== null || phase.kind === 'error') && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col items-center gap-1.5 px-3 pt-2">
            {reconnecting !== null && phase.kind === 'live' && (
              <div
                title={reconnecting || undefined}
                className="rounded-md bg-amber-500/25 px-3 py-1.5 text-xs text-amber-100 backdrop-blur-sm"
              >
                {t('desktopPane.reconnecting', '连接中断，正在重新连接桌面…')}
              </div>
            )}
            {notice && (
              <div className="rounded-md bg-amber-500/20 px-3 py-2 text-xs leading-relaxed text-amber-100 backdrop-blur-sm">
                {notice}
              </div>
            )}
            {phase.kind === 'error' && (
              <div className="max-w-lg rounded-md bg-destructive/30 px-3 py-2 text-center text-xs leading-relaxed text-red-100 backdrop-blur-sm">
                {phase.message}
              </div>
            )}
          </div>
        )}

        <canvas
          ref={canvasRef}
          className={cn(
            'max-h-full max-w-full touch-none select-none',
            phase.kind === 'live' ? 'cursor-default' : 'opacity-40',
          )}
          onContextMenu={(event) => event.preventDefault()}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            pointerRef.current = null
          }}
        />

        {/* The keyboard's home. An input method composes here, in this window, and only the
            committed text is forwarded to the remote desktop. */}
        <textarea
          ref={inputRef}
          aria-hidden
          className="pointer-events-none fixed h-px w-px opacity-0"
          onCompositionStart={() => {
            composingRef.current = true
          }}
          onCompositionEnd={(event) => {
            composingRef.current = false
            event.currentTarget.value = ''
            if (event.data) send([{ type: 'text', text: event.data }])
          }}
          onPaste={(event) => {
            event.preventDefault()
            const text = event.clipboardData.getData('text/plain')
            if (text) send([{ type: 'text', text }])
          }}
          onInput={(event) => {
            if (composingRef.current) return
            const text = event.currentTarget.value
            if (!text) return
            event.currentTarget.value = ''
            send([{ type: 'text', text }])
          }}
          onKeyDown={handleKeyDown}
        />
      </div>

      <div className="flex items-center justify-center gap-2 border-t border-white/10 bg-black/40 px-3 py-2 text-[11px] text-white/50">
        {t('desktopPane.hint', '点击画面后可使用键盘；按住拖动、滚动滚轮即可操作桌面')}
      </div>
    </div>
  )
}
