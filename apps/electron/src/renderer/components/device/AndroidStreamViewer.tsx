/**
 * The phone, as a pane — canvas, pointer, keys.
 *
 * The sibling of `BrowserStreamViewer` and deliberately the same shape: frames arrive for this
 * client only, coordinates are mapped through the image's own box so a click lands where it
 * looks, and input goes back on the same channel. Two things differ, both because of what the
 * stream is:
 *
 * - **H.264, not JPEG.** scrcpy's server encodes in hardware, so the frames are `VideoDecoder`
 *   chunks rather than images. The stream's SPS/PPS arrive as a separate `config` packet and are
 *   prefixed to the next key frame — WebCodecs refuses a delta first, and Annex-B needs no
 *   `description` in the decoder config.
 * - **Device pixels, not CSS pixels.** scrcpy's touch message is in the encumed size's pixels, so
 *   every pointer event is scaled by the frame's own dimensions rather than the canvas' CSS box.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Lock } from 'lucide-react'
import { PreviewHeader, Tooltip, TooltipContent, TooltipTrigger } from '@craft-agent/ui'
import { cn } from '@/lib/utils'
import { paneProblemText } from './device-copy'
import type { AndroidControllerInfo, AndroidDeviceInfo, AndroidStreamInput } from '../../../shared/types'

/** Android key codes the toolbar sends. */
const KEY = { BACK: 4, HOME: 3, RECENTS: 187 } as const

type Phase =
  | { kind: 'connecting' }
  | {
      kind: 'live'
      model: string
      serial: string
      helperReady: boolean
      width: number
      height: number
      codec: string
    }
  /** Several phones are attached (or the bound one is gone): the pane lists them and a click picks. */
  | { kind: 'choose'; devices: AndroidDeviceInfo[] }
  | { kind: 'error'; message: string }

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out
}

export function AndroidStreamViewer({
  onClose,
  sessionId,
  serial,
}: {
  onClose: () => void
  /**
   * The conversation this pane is showing. The choice lives on the conversation (set here or in
   * the top-bar phone menu); this resets the pane's local state when the conversation changes.
   */
  sessionId: string | null
  /** The phone this conversation picked (`null` = the only attached one). */
  serial: string | null
}) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const decoderRef = useRef<VideoDecoder | null>(null)
  /** SPS/PPS from the stream's `config` packet, waiting for the next key frame. */
  const configRef = useRef<Uint8Array | null>(null)
  const streamIdRef = useRef<string | null>(null)
  const sizeRef = useRef<{ width: number; height: number } | null>(null)
  const pressedRef = useRef(false)
  const composingRef = useRef(false)
  const framesRef = useRef({ count: 0, since: 0 })

  const [phase, setPhase] = useState<Phase>({ kind: 'connecting' })
  /** A pick that has nowhere to be remembered (the pane was opened outside a conversation). */
  const [localSerial, setLocalSerial] = useState<string | null>(null)
  /**
   * The phone the implicit "only one attached" rule chose for this unbound pane. Kept apart from
   * `localSerial` so that replacing that phone is recognised as a different device and asks,
   * instead of being adopted silently on the next pass.
   */
  const implicitPickRef = useRef<string | null>(null)
  /** The conversation's choice wins; the local one only fills in when there is no conversation. */
  const selectedSerial = serial ?? localSerial

  /**
   * Pick the phone to drive from inside the pane. An unbound pane (no conversation to write to)
   * keeps the pick locally; a conversation's pick goes through the same command the top-bar menu
   * uses, so the agent and this pane keep agreeing on the target.
   */
  const chooseSerial = useCallback(
    (next: string) => {
      if (sessionId) {
        void window.electronAPI
          .sessionCommand(sessionId, { type: 'setAndroidSerial', serial: next })
          .catch(() => {})
        return
      }
      setLocalSerial(next)
    },
    [sessionId],
  )

  /**
   * Whether the phone this pane should watch is usable right now. It flips only when availability
   * changes, so plugging an unrelated phone in does not tear a live stream down and rebuild it.
   */
  const [targetReady, setTargetReady] = useState(false)
  /** Bumped when adb reports a device-list change; the status pass re-reads availability. */
  const [deviceTick, setDeviceTick] = useState(0)
  /**
   * Who else holds the phone's pointer. While somebody does, this pane watches — it never sends
   * input, and says who is driving instead of leaving the blocked controls unexplained.
   */
  const [heldBy, setHeldBy] = useState<AndroidControllerInfo | null>(null)
  /** The same holder, readable inside pointer callbacks without waiting for a render. */
  const heldRef = useRef<AndroidControllerInfo | null>(null)
  const setHolder = useCallback((info: AndroidControllerInfo | null) => {
    heldRef.current = info
    setHeldBy(info)
  }, [])
  const [fps, setFps] = useState(0)

  const draw = useCallback((frame: VideoFrame) => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) {
      frame.close()
      return
    }
    if (canvas.width !== frame.displayWidth || canvas.height !== frame.displayHeight) {
      canvas.width = frame.displayWidth
      canvas.height = frame.displayHeight
    }
    context.drawImage(frame, 0, 0)
    frame.close()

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
  }, [])

  const decode = useCallback(
    (kind: 'config' | 'key' | 'delta', bytes: Uint8Array, codec: string, width: number, height: number, atMs: number) => {
      if (kind === 'config') {
        const previous = configRef.current
        const merged = new Uint8Array((previous?.length ?? 0) + bytes.length)
        if (previous) merged.set(previous, 0)
        merged.set(bytes, previous?.length ?? 0)
        configRef.current = merged
        return
      }

      let payload = bytes
      if (kind === 'key' && configRef.current) {
        const config = configRef.current
        payload = new Uint8Array(config.length + bytes.length)
        payload.set(config, 0)
        payload.set(bytes, config.length)
        configRef.current = null
      }

      if (!decoderRef.current || decoderRef.current.state === 'closed') {
        decoderRef.current = new VideoDecoder({
          output: draw,
          error: (error) => setPhase({ kind: 'error', message: error.message }),
        })
      }
      const decoder = decoderRef.current
      if (decoder.state === 'unconfigured') {
        decoder.configure({ codec, codedWidth: width, codedHeight: height })
      }
      if (decoder.state !== 'configured') return
      decoder.decode(
        new EncodedVideoChunk({
          type: kind === 'key' ? 'key' : 'delta',
          timestamp: atMs * 1000,
          data: payload,
        }),
      )
    },
    [draw],
  )

  // A pick belongs to the conversation it was made in. Switching chats (or the conversation
  // changing its pick) starts from that conversation's own state, not from the last pane-local one.
  useEffect(() => {
    setLocalSerial(null)
    implicitPickRef.current = null
  }, [sessionId, serial])

  // adb tells us when the attached list settles. Availability is all this changes: a missing phone
  // becomes a chooser or an error, a returning one reopens the stream, and the conversation's
  // target is never silently swapped for another phone.
  useEffect(() => {
    return window.electronAPI.androidPane.onDevicesChanged(() => {
      setDeviceTick((tick) => tick + 1)
    })
  }, [])

  // Ask first: "no adb installed", "no device" and "not authorised" have different fixes, and
  // starting a stream only to catch its failure loses that distinction in a generic error.
  // Several attached phones are a choice, not a default — same rule as the agent tool. A
  // conversation that already picked one goes straight to it; if that phone is gone, the list is
  // the honest answer rather than silently driving whichever is left.
  useEffect(() => {
    let cancelled = false
    // A pick made in this pane and one made for the conversation are the same target; the
    // conversation's wins when both exist.
    const pick = serial ?? localSerial
    void (async () => {
      try {
        const status = await window.electronAPI.androidPane.status()
        if (cancelled) return
        const ready = status.devices.filter((device) => device.state === 'device')
        if (ready.length === 0) {
          setTargetReady(false)
          setPhase({
            kind: 'error',
            message:
              paneProblemText(status.problemKind, t) ??
              status.problem ??
              t('androidPane.noPhone', '未检测到手机'),
          })
          return
        }
        if (pick) {
          if (ready.some((device) => device.serial === pick)) {
            setTargetReady(true)
            return
          }
          setTargetReady(false)
          setPhase({ kind: 'choose', devices: ready })
          return
        }
        if (ready.length === 1) {
          const only = ready[0]!.serial
          // An unbound pane that was showing a phone which is now gone does not silently adopt
          // the replacement: it is a different device, so it asks like any other choice.
          if (implicitPickRef.current && implicitPickRef.current !== only) {
            setLocalSerial(null)
            setTargetReady(false)
            setPhase({ kind: 'choose', devices: ready })
            return
          }
          implicitPickRef.current = only
          setLocalSerial(only)
          setTargetReady(true)
          return
        }
        setLocalSerial(null)
        setTargetReady(false)
        setPhase({ kind: 'choose', devices: ready })
      } catch (error) {
        setPhase({ kind: 'error', message: error instanceof Error ? error.message : String(error) })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [serial, localSerial, deviceTick, t])

  useEffect(() => {
    if (!selectedSerial || !targetReady) return
    let cancelled = false
    let streamId: string | null = null
    setPhase({ kind: 'connecting' })
    // A lock belongs to the stream that was watched; the new one starts from what the server says.
    setHolder(null)

    const offFrame = window.electronAPI.androidPane.onStreamFrame((frame) => {
      if (frame.streamId !== streamIdRef.current) return
      // Deliberately not the frame's size: the pane sends logical points, and the manager turns
      // them into the picture. Letting the frame define the space would move the boundary the
      // moment the encoder aligned differently.
      decode(frame.kind, base64ToBytes(frame.data), frame.codec, frame.width, frame.height, frame.atMs)
    })
    const offEnded = window.electronAPI.androidPane.onStreamEnded((ended, reason) => {
      if (ended === streamIdRef.current) setPhase({ kind: 'error', message: reason })
    })
    // Control can change hands while the pane watches: an agent takes the pointer (lock), or it
    // finishes and this pane is promoted (unlock). A push for another phone, or for our own start
    // before its response has arrived, is not news about us.
    const offControl = window.electronAPI.androidPane.onControlChanged((event) => {
      if (event.serial !== selectedSerial || !streamIdRef.current) return
      setHolder(event.streamId === streamIdRef.current ? null : event.controller)
    })

    void (async () => {
      try {
        const started = await window.electronAPI.androidPane.streamStart({ serial: selectedSerial })
        if (cancelled) {
          await window.electronAPI.androidPane.streamStop(started.streamId).catch(() => {})
          return
        }
        streamId = started.streamId
        streamIdRef.current = started.streamId
        sizeRef.current = { width: started.width, height: started.height }
        setHolder(started.heldBy)
        setPhase({
          kind: 'live',
          model: started.model,
          serial: started.serial,
          helperReady: started.helperReady,
          width: started.width,
          height: started.height,
          codec: started.codec,
        })
      } catch (error) {
        setPhase({ kind: 'error', message: error instanceof Error ? error.message : String(error) })
      }
    })()

    return () => {
      cancelled = true
      offFrame()
      offEnded()
      offControl()
      if (streamId) void window.electronAPI.androidPane.streamStop(streamId).catch(() => {})
      streamIdRef.current = null
      decoderRef.current?.close()
      decoderRef.current = null
    }
  }, [decode, selectedSerial, setHolder, targetReady, t])

  const send = useCallback((events: AndroidStreamInput[]) => {
    // Somebody else holds the pointer: this pane watches, so nothing is even sent to be refused.
    if (heldRef.current) return
    const streamId = streamIdRef.current
    if (!streamId || events.length === 0) return
    void window.electronAPI.androidPane.streamInput(streamId, events).catch(() => {})
  }, [])

  /** A pointer position as device pixels of the frame — what scrcpy scales by. */
  /**
   * A pointer position as a place on the phone's screen.
   *
   * The answer is in the **logical** space (`sizeRef`), not the picture's: the picture is what the
   * encoder produced (776 rows, not 780), and a click is a fraction of the screen either way. The
   * manager applies the one conversion before sending.
   *
   * The picture is fitted into the element rather than assumed to fill it: `max-w/max-h` keeps the
   * aspect today, but a future padding, a fixed size or an `object-fit` would silently skew this
   * mapping — taps drifting by a few pixels with nothing to report it. Computing the fitted box
   * costs four lines and makes the mapping independent of how the canvas is laid out.
   */
  const toDevice = useCallback((clientX: number, clientY: number) => {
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

    return {
      x: ((clientX - rect.left - offsetX) / paintedWidth) * size.width,
      y: ((clientY - rect.top - offsetY) / paintedHeight) * size.height,
    }
  }, [])

  const press = useCallback(
    (keyCode: number) => {
      send([
        { type: 'key', action: 'down', keyCode },
        { type: 'key', action: 'up', keyCode },
      ])
    },
    [send],
  )

  // Health, not statistics: this line answers one question — is a picture arriving. Everything
  // else the pane knows is diagnostic, so it is grouped in a table behind the name rather than
  // strung along the bar. (Separating facts with a middot is what a string looks like before
  // somebody decides what it is for.)
  const badge = phase.kind === 'live' && !phase.helperReady

  return (
    <div className="flex h-full min-h-0 flex-col bg-black">
      <PreviewHeader onClose={onClose}>
        {phase.kind === 'error' ? (
          <span className="text-xs text-destructive">{phase.message}</span>
        ) : phase.kind === 'choose' ? (
          <span className="text-xs text-foreground/70">
            {t('androidPane.chooseDevice', '选择要操作的手机')}
          </span>
        ) : (
          <span className="flex items-center gap-2 text-xs">
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="flex cursor-default items-center gap-2">
                  <span
                    className={cn(
                      'h-1.5 w-1.5 shrink-0 rounded-full',
                      // Green means the session is alive, nothing more. scrcpy encodes on change,
                      // so silence is normal on a still screen — a "stalled" light built on frame
                      // recency lit up on a perfectly healthy phone.
                      phase.kind === 'connecting'
                        ? 'animate-pulse bg-white/40'
                        : 'bg-emerald-500',
                    )}
                  />
                  <span className="text-foreground/80">
                    {phase.kind === 'connecting' ? t('androidPane.connecting', '正在连接…') : phase.model}
                  </span>
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {phase.kind === 'live' ? (
                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-[11px]">
                    <dt className="text-muted-foreground">{t('androidPane.size', '尺寸')}</dt>
                    <dd className="text-right tabular-nums">{phase.width}×{phase.height}</dd>
                    <dt className="text-muted-foreground">{t('androidPane.codec', '编码')}</dt>
                    <dd className="text-right">{phase.codec}</dd>
                    <dt className="text-muted-foreground">{t('androidPane.fps', '帧率')}</dt>
                    <dd className="text-right tabular-nums">{fps.toFixed(0)}</dd>
                    <dt className="text-muted-foreground">{t('androidPane.input', '输入')}</dt>
                    <dd className="text-right">
                      {heldBy
                        ? t('androidPane.readOnly', '只读')
                        : t('androidPane.controllable', '可操作')}
                    </dd>
                  </dl>
                ) : (
                  t('androidPane.connectingHint', '正在向手机请求画面')
                )}
              </TooltipContent>
            </Tooltip>

            {/* Who is driving, when it is not this pane. Input is blocked meanwhile, so saying
                why is the difference between "broken" and "somebody else is working". */}
            {heldBy && (
              <span
                title={heldBy.label}
                className="flex items-center gap-1 rounded bg-violet-500/15 px-1.5 py-0.5 text-[11px] text-violet-300"
              >
                <Lock className="h-3 w-3" />
                {heldBy.kind === 'agent'
                  ? t('androidPane.agentDriving', 'Agent 正在操作')
                  : t('androidPane.otherViewerDriving', '另一窗口正在操作')}
              </span>
            )}

            {/* Only the missing capability speaks. A badge that is always there stops being read. */}
            {badge && (
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-white/60">
                {t('androidPane.asciiOnly', '仅英文')}
              </span>
            )}
          </span>
        )}
      </PreviewHeader>

      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        {/* Several phones (or a bound one that is gone): the pane lists what is attached and a
            click picks it. The top bar is behind this overlay, so the choice has to be reachable
            here — pointing at a control the overlay covers is how a picker looks broken. */}
        {phase.kind === 'choose' && (
          <div className="absolute inset-0 z-10 flex flex-col justify-center gap-1 bg-black/85 p-6">
            {phase.devices.map((device) => (
              <button
                key={device.serial}
                type="button"
                onClick={() => chooseSerial(device.serial)}
                className="flex w-full items-center justify-between gap-3 rounded-md bg-white/5 px-3 py-2 text-left text-xs text-white/80 hover:bg-white/10"
              >
                <span className="truncate">{device.model ?? device.serial}</span>
                <span className="shrink-0 font-mono text-[11px] text-white/50">{device.serial}</span>
              </button>
            ))}
          </div>
        )}

        {/* Somebody else holds the pointer: watching still works, input does not. The pill says
            who, over the picture, so a phone moving on its own is never mistaken for a glitch. */}
        {heldBy && phase.kind === 'live' && (
          <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-6">
            <span
              title={heldBy.label}
              className="flex max-w-full items-center gap-1.5 rounded-full bg-violet-500/20 px-3 py-1 text-[11px] text-violet-200 backdrop-blur"
            >
              <Lock className="h-3 w-3 shrink-0" />
              <span className="truncate">
                {heldBy.kind === 'agent'
                  ? heldBy.label ||
                    t('androidPane.agentLocked', 'Agent 正在操作这台手机，输入已锁定')
                  : t('androidPane.viewerLocked', '另一窗口正在操作这台手机，输入已锁定')}
              </span>
            </span>
          </div>
        )}

        <canvas
          ref={canvasRef}
          className={cn(
            'max-h-full max-w-full touch-none select-none',
            phase.kind !== 'live'
              ? 'opacity-40'
              : heldBy
                ? 'cursor-not-allowed'
                : 'cursor-pointer',
          )}
          onPointerDown={(event) => {
            if (heldRef.current) return
            const point = toDevice(event.clientX, event.clientY)
            if (!point) return
            pressedRef.current = true
            event.currentTarget.setPointerCapture(event.pointerId)
            inputRef.current?.focus({ preventScroll: true })
            send([{ type: 'touch', action: 'down', x: point.x, y: point.y }])
          }}
          onPointerMove={(event) => {
            if (!pressedRef.current) return
            const point = toDevice(event.clientX, event.clientY)
            if (point) send([{ type: 'touch', action: 'move', x: point.x, y: point.y }])
          }}
          onPointerUp={(event) => {
            if (!pressedRef.current) return
            pressedRef.current = false
            const point = toDevice(event.clientX, event.clientY)
            if (point) send([{ type: 'touch', action: 'up', x: point.x, y: point.y }])
          }}
          onPointerCancel={() => {
            pressedRef.current = false
          }}
          onWheel={(event) => {
            if (heldRef.current) return
            const point = toDevice(event.clientX, event.clientY)
            if (!point) return
            // The wheel's own delta is in CSS pixels; the phone wants device pixels.
            const size = sizeRef.current
            const canvas = canvasRef.current
            const scale = size && canvas ? size.height / canvas.getBoundingClientRect().height : 1
            send([{ type: 'scroll', x: point.x, y: point.y, hScroll: event.deltaX * scale, vScroll: event.deltaY * scale }])
          }}
        />

        {/* The keyboard's home. An input method composes here, in this window, and only the
            result is forwarded — the phone's own IME never sees the keys. */}
        <textarea
          ref={inputRef}
          aria-hidden
          className="pointer-events-none absolute h-0 w-0 opacity-0"
          onCompositionStart={() => {
            composingRef.current = true
          }}
          onCompositionEnd={(event) => {
            composingRef.current = false
            if (event.data) send([{ type: 'text', text: event.data }])
          }}
          onKeyDown={(event) => {
            if (composingRef.current) return
            if (event.metaKey || event.ctrlKey || event.altKey) return
            if (event.key === 'Backspace') {
              event.preventDefault()
              press(67)
              return
            }
            if (event.key === 'Enter') {
              event.preventDefault()
              press(66)
              return
            }
            if (event.key === 'Escape') {
              event.preventDefault()
              press(KEY.BACK)
              return
            }
            if (event.key.length === 1) {
              event.preventDefault()
              send([{ type: 'text', text: event.key }])
            }
          }}
        />

        {phase.kind === 'error' && (
          <div className="absolute inset-x-6 bottom-6 rounded-lg bg-destructive/15 px-3 py-2 text-xs text-destructive-foreground">
            {phase.message}
          </div>
        )}
      </div>

      {/* The toolbar replaces an address bar: there is no URL, there are system keys. */}
      <div className="flex items-center justify-center gap-2 border-t border-white/10 bg-black/40 px-3 py-2">
        {/* Three system keys, one shape. No tooltips: the labels already say what they do, and a
            tooltip that explained the Android constant underneath (KEYCODE_BACK) was showing the
            implementation to the person instead of the meaning. */}
        {(
          [
            ['androidPane.back', '返回', KEY.BACK],
            ['androidPane.home', '主屏', KEY.HOME],
            ['androidPane.recents', '多任务', KEY.RECENTS],
          ] as const
        ).map(([key, fallback, code]) => (
          <button
            key={key}
            disabled={!!heldBy}
            className="rounded-md px-3 py-1.5 text-xs text-white/80 hover:bg-white/10 disabled:cursor-not-allowed disabled:text-white/30 disabled:hover:bg-transparent"
            onClick={() => press(code)}
          >
            {t(key, fallback)}
          </button>
        ))}
      </div>
    </div>
  )
}
