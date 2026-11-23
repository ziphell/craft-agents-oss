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
import { ChevronRight, Keyboard, Lock } from 'lucide-react'
import { PreviewHeader, Tooltip, TooltipContent, TooltipTrigger } from '@craft-agent/ui'
import { cn } from '@/lib/utils'
import { inputRefusalText, paneProblemText } from './device-copy'
import type {
  AndroidControllerInfo,
  AndroidDeviceInfo,
  AndroidHelperState,
  AndroidStreamInput,
} from '../../../shared/types'

/** Android key codes the toolbar sends. */
const KEY = { BACK: 4, HOME: 3, RECENTS: 187 } as const

type Phase =
  | { kind: 'connecting' }
  | {
      kind: 'live'
      model: string
      serial: string
      /** Whether typing can reach the phone, and why not when it cannot. */
      helperState: AndroidHelperState
      /** Set when this start replaced the helper on the phone. */
      helperUpgraded?: { from: number; to: string } | null
      /** `helper` means the ROM refused a controller: taps go through the service instead. */
      inputVia: 'controller' | 'helper'
      /** A switch was wanted and the ROM refused; text goes through field writes instead. */
      imeBlocked?: boolean
      /** `null` when the helper is too old to say — the pane then stays quiet. */
      screenAwake: boolean | null
      screenLocked: boolean | null
      /** Whether that lock needs a credential; `null` when the helper is too old to say. */
      screenSecure: boolean | null
      /** `null` while unknown — the banner then offers nothing rather than the wrong thing. */
      helperInstalled: boolean | null
      /** Typing goes through Craft's input method on the phone (see the badge below). */
      imeSwitched: boolean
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
  /** The size the decoder was configured for. A rotation changes it and needs a fresh decoder. */
  const decoderSizeRef = useRef<{ width: number; height: number } | null>(null)
  /** SPS/PPS from the stream's `config` packet, waiting for the next key frame. */
  const configRef = useRef<Uint8Array | null>(null)
  const streamIdRef = useRef<string | null>(null)
  const sizeRef = useRef<{ width: number; height: number } | null>(null)
  const pressedRef = useRef(false)
  const composingRef = useRef(false)
  const framesRef = useRef({ count: 0, since: 0 })

  const [phase, setPhase] = useState<Phase>({ kind: 'connecting' })
  /** The person's recording of this pane, while one is running. */
  const [recording, setRecording] = useState<{
    file: string
    startedAt: number
    ttlMs: number
  } | null>(null)
  /** A start or stop press is in flight; the button says so instead of taking a second click. */
  const [recordingBusy, setRecordingBusy] = useState(false)
  /** The clock the elapsed label reads; it ticks once a second while recording. */
  const [recordingNow, setRecordingNow] = useState(() => Date.now())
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
  /**
   * The last thing the pane has to say about itself — a refused input, or a change it made on the
   * phone. Two tones, one slot: both are sentences about this pane, and a second place to look
   * would be a second thing to miss.
   */
  const [notice, setNotice] = useState<{ message: string; tone: 'warn' | 'info' } | null>(null)
  const inputErrorTimer = useRef<number | null>(null)
  /**
   * Where the composition caret sits, in viewport pixels: the last place the person touched the
   * picture. A desktop IME draws its candidate list at the caret, and a sink pinned to the pane's
   * corner would put that list in the corner instead of next to what is being typed into.
   */
  const [caret, setCaret] = useState<{ x: number; y: number } | null>(null)
  /** A setup run is under way; the badge says so rather than looking dead. */
  const [fixing, setFixing] = useState(false)
  /** The clipboard notice is worth saying once per session, not once per pasted word. */
  const pasteNoticeShown = useRef(false)
  const setHolder = useCallback((info: AndroidControllerInfo | null) => {
    heldRef.current = info
    setHeldBy(info)
  }, [])
  const [fps, setFps] = useState(0)

  /**
   * The keyboard's home, taken as soon as there is a picture.
   *
   * The pane is opened in order to drive the phone, so the first keystroke should reach it — not
   * be spent discovering that the picture has to be clicked first (用户报告). Live is the first
   * moment the keys can go anywhere, so that is when the sink takes focus.
   */
  useEffect(() => {
    if (phase.kind !== 'live') return
    inputRef.current?.focus({ preventScroll: true })
  }, [phase.kind])

  /**
   * Coming back to this window, with nothing else holding focus, means the person wants the phone
   * again — the sink is where that focus belongs. Anything deliberately focused (a device picker,
   * a button) is left alone.
   */
  useEffect(() => {
    const restore = () => {
      const active = document.activeElement
      if (!active || active === document.body) inputRef.current?.focus({ preventScroll: true })
    }
    window.addEventListener('focus', restore)
    return () => window.removeEventListener('focus', restore)
  }, [])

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

      // A rotation restarts scrcpy's encoder at a new size, and the stream keeps going: the new
      // SPS arrives as a config packet and the key frame after it is the first at the new size.
      // A decoder configured for the old size cannot be asked to grow, so it is replaced.
      const previousSize = decoderSizeRef.current
      if (previousSize && (previousSize.width !== width || previousSize.height !== height)) {
        try {
          decoderRef.current?.close()
        } catch {
          // Already closed: nothing to release.
        }
        decoderRef.current = null
      }
      decoderSizeRef.current = { width, height }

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
  //
  // Only *this* phone's state restarts anything. The event fires for every device set — plugging
  // in a second phone would otherwise tear down a healthy stream (jar re-push, helper re-ensure,
  // wake lock churn) to learn nothing about the phone being watched (用户报告).
  const targetSerial = serial ?? localSerial
  const lastDeviceState = useRef<string | null>(null)
  useEffect(() => {
    return window.electronAPI.androidPane.onDevicesChanged((event) => {
      const state = event.devices.find((device) => device.serial === targetSerial)?.state ?? null
      if (state === lastDeviceState.current) return
      lastDeviceState.current = state
      setDeviceTick((tick) => tick + 1)
    })
  }, [targetSerial])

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
    // A recording belongs to the stream it was started on; a new stream has none yet.
    setRecording(null)
    // A lock belongs to the stream that was watched; the new one starts from what the server says.
    setHolder(null)

    const offFrame = window.electronAPI.androidPane.onStreamFrame((frame) => {
      if (frame.streamId !== streamIdRef.current) return
      // A rotation changes the logical screen too (the axes swap). The frame carries the one the
      // host is converting points into, so the pointer mapping follows it instead of keeping the
      // orientation the stream started in.
      if (frame.logicalWidth && frame.logicalHeight) {
        const size = sizeRef.current
        if (!size || size.width !== frame.logicalWidth || size.height !== frame.logicalHeight) {
          sizeRef.current = { width: frame.logicalWidth, height: frame.logicalHeight }
        }
      }
      // Deliberately not the frame's size: the pane sends logical points, and the manager turns
      // them into the picture. Letting the frame define the space would move the boundary the
      // moment the encoder aligned differently.
      decode(frame.kind, base64ToBytes(frame.data), frame.codec, frame.width, frame.height, frame.atMs)
    })
    const offEnded = window.electronAPI.androidPane.onStreamEnded((ended, reason) => {
      if (ended !== streamIdRef.current) return
      // The capture took the recording with it; the file is finished in the records folder.
      setRecording(null)
      setPhase({ kind: 'error', message: reason })
    })
    // Control can change hands while the pane watches: an agent takes the pointer (lock), or it
    // finishes and this pane is promoted (unlock). A push for another phone, or for our own start
    // before its response has arrived, is not news about us.
    const offControl = window.electronAPI.androidPane.onControlChanged((event) => {
      if (event.serial !== selectedSerial || !streamIdRef.current) return
      setHolder(event.streamId === streamIdRef.current ? null : event.controller)
    })

    // The person can pick the phone up and switch keyboards mid-session — to their own, or to a
    // third one. The badge follows the phone rather than the state this pane started in, so it
    // never claims "Craft 输入法" for a phone that is no longer typing through it.
    const offState = window.electronAPI.androidPane.onStateChanged((event) => {
      if (event.serial !== selectedSerial) return
      setPhase((current) =>
        current.kind === 'live'
          ? {
              ...current,
              imeSwitched: event.imeActive,
              helperState: event.helperState,
              screenAwake: event.screenAwake,
              screenLocked: event.screenLocked,
              screenSecure: event.screenSecure,
              helperInstalled: event.helperInstalled,
            }
          : current,
      )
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
          helperState: started.helperState,
          helperUpgraded: started.helperUpgraded ?? null,
          inputVia: started.inputVia,
          // The tick reports this within ten seconds; until then the picture is the best evidence.
          screenAwake: null,
          screenLocked: null,
          screenSecure: null,
          helperInstalled: null,
          imeSwitched: started.imeSwitched === true,
          imeBlocked: started.imeBlocked === true,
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
      offState()
      if (streamId) void window.electronAPI.androidPane.streamStop(streamId).catch(() => {})
      streamIdRef.current = null
      decoderRef.current?.close()
      decoderRef.current = null
      decoderSizeRef.current = null
      configRef.current = null
    }
  }, [decode, selectedSerial, setHolder, targetReady, t])

  /** Say why input did not land, and take it back after a while — it describes one attempt. */
  const showNotice = useCallback((message: string, tone: 'warn' | 'info' = 'warn') => {
    setNotice({ message, tone })
    if (inputErrorTimer.current) window.clearTimeout(inputErrorTimer.current)
    inputErrorTimer.current = window.setTimeout(() => setNotice(null), tone === 'info' ? 8000 : 6000)
  }, [])
  const showInputProblem = useCallback((message: string) => showNotice(message, 'warn'), [showNotice])

  /**
   * The person's record button.
   *
   * It records **this pane's own picture** into the app's records folder — not a conversation's.
   * The phone's recording and a conversation's are separate files on separate captures, so a
   * person and an agent can each record at the same time without stepping on the other.
   */
  const startRecording = useCallback(async () => {
    const streamId = streamIdRef.current
    if (!streamId || recordingBusy) return
    setRecordingBusy(true)
    try {
      const started = await window.electronAPI.androidPane.recordStart(streamId)
      if (!started.started) {
        showNotice(
          started.reason === 'already-recording'
            ? t('androidPane.recordingAlready', '已有一次录制在进行')
            : t('androidPane.recordingNoCapture', '画面已断开，无法录制'),
        )
        return
      }
      setRecording({ file: started.file, startedAt: started.startedAt, ttlMs: started.ttlMs })
      showNotice(
        t('androidPane.recordingStarted', '正在录制到 {{file}}', { file: started.file }),
        'info',
      )
    } catch (error) {
      showNotice(
        t('androidPane.recordingFailed', '录制未能开始：{{reason}}', {
          reason: error instanceof Error ? error.message : String(error),
        }),
      )
    } finally {
      setRecordingBusy(false)
    }
  }, [recordingBusy, showNotice, t])

  const stopRecording = useCallback(
    async (auto = false) => {
      const streamId = streamIdRef.current
      setRecording(null)
      if (!streamId) return
      setRecordingBusy(true)
      try {
        const finished = await window.electronAPI.androidPane.recordStop(streamId)
        if (!finished || finished.files.length === 0) {
          showNotice(t('androidPane.recordingEmpty', '没有录到画面'))
          return
        }
        const first = finished.files[0]!
        if (finished.files.length > 1) {
          showNotice(
            t(
              'androidPane.recordingSavedMultiple',
              '手机转过屏，共 {{count}} 个文件，从 {{file}} 开始',
              { count: finished.files.length, file: first.file },
            ),
            'info',
          )
          return
        }
        showNotice(
          auto
            ? t('androidPane.recordingSavedFull', '已录满 10 分钟，保存到 {{file}}', {
                file: first.file,
              })
            : t('androidPane.recordingSaved', '已保存到 {{file}}', { file: first.file }),
          'info',
        )
      } catch (error) {
        showNotice(
          t('androidPane.recordingSaveFailed', '录制已结束，但无法确认保存位置：{{reason}}', {
            reason: error instanceof Error ? error.message : String(error),
          }),
        )
      } finally {
        setRecordingBusy(false)
      }
    },
    [showNotice, t],
  )

  // The button's clock, and the ceiling every recording has: the pane stops it at `ttlMs` even
  // if nobody presses Stop. The host has the same deadline; whichever arrives first, `recordStop`
  // still answers with the files (see the manager's `lastRecording`).
  useEffect(() => {
    if (!recording) return
    setRecordingNow(Date.now())
    const tick = window.setInterval(() => setRecordingNow(Date.now()), 1000)
    const remaining = Math.max(0, recording.startedAt + recording.ttlMs - Date.now())
    const deadline = window.setTimeout(() => {
      void stopRecording(true)
    }, remaining)
    return () => {
      window.clearInterval(tick)
      window.clearTimeout(deadline)
    }
  }, [recording, stopRecording])

  const upgradedHelper = phase.kind === 'live' ? (phase.helperUpgraded ?? null) : null
  // An upgrade is a change to software on the person's phone. Saying it once, in the pane, is the
  // difference between "Craft did that" and "my phone is different and I do not know why".
  useEffect(() => {
    if (!upgradedHelper) return
    showNotice(
      t(
        'androidPane.helperUpgraded',
        '手机上的无障碍助手已从 v{{from}} 升级到 {{to}}，中文输入已可用。',
        { from: upgradedHelper.from, to: upgradedHelper.to },
      ),
      'info',
    )
  }, [upgradedHelper, showNotice, t])


  /**
   * Send the person to the phone's input-method settings.
   *
   * Nothing happens on the desktop, so the report has to say where to look — otherwise a click
   * that changes nothing on this screen reads as a dead button.
   */
  const openImeSettings = useCallback(
    async (serial: string) => {
      const opened = await Promise.resolve()
        .then(() => window.electronAPI.androidPane.openImeSettings(serial))
        .catch((error: unknown) => {
          showInputProblem(
            t(
              'androidPane.setupFailed',
              '无法在手机上打开该页面：{{reason}}',
              { reason: error instanceof Error ? error.message : String(error) },
            ),
          )
          return false
        })
      showNotice(
        opened
          ? t(
              'androidPane.imeSettingsOpened',
              '已在手机上打开输入法设置：启用并选择「Craft 输入法」后，中文不再需要键盘。',
            )
          : t('androidPane.imeSettingsFailed', '无法在手机上打开输入法设置，请在手机上手动进入。'),
        opened ? 'info' : 'warn',
      )
    },
    [showNotice, t],
  )

  /**
   * Turn text on for this phone, from the badge that says it is off.
   *
   * The same call the settings page makes, so the two cannot drift: install or upgrade the helper,
   * enable the service, push a token. What comes back is reported as it is — a ROM that refuses the
   * install leaves a copy in Downloads and says so, and that is the sentence a person needs next.
   */
  const enableText = useCallback(
    async (serial: string) => {
      if (fixing) return
      setFixing(true)
      try {
        // Where the next step is depends on the phone: an installer to run, or a switch to turn on.
        // The host knows which, so the button asks rather than guessing — and nothing jumps on its
        // own, because an unexplained trip to system settings reads as the app acting behind the
        // person's back (用户报告).
        // Whatever goes wrong here — a channel the running bundle does not have, an adb that
        // refuses, a helper that is gone — has to reach the screen. A click that changes nothing
        // and says nothing is the one outcome a person cannot diagnose.
        const destination = await Promise.resolve()
          .then(() => window.electronAPI.androidPane.openTextSetup(serial))
          .catch((error: unknown) => {
            showInputProblem(
              t(
                'androidPane.setupFailed',
                '无法在手机上打开该页面：{{reason}}',
                { reason: error instanceof Error ? error.message : String(error) },
              ),
            )
            return null
          })
        if (destination === null) return
        // The screen's state is read by the host at this very moment: a phone switched on a second
        // ago must not be described as dark because the last tick saw it dark (用户报告).
        const screenOff = destination.screenAwake === false
        if (destination.destination === 'installer') {
          showNotice(
            screenOff
              ? t(
                  'androidPane.setupInstallerAsleep',
                  '已在手机上打开安装程序。手机屏幕当前关闭，需点亮屏幕后查看。',
                )
              : t(
                  'androidPane.setupInstaller',
                  '已在手机上打开安装程序：装好之后返回，从同一处开启无障碍即可。',
                ),
            'info',
          )
          return
        }
        if (destination.destination === 'ready') {
          // The host repaired the wiring; the tick confirms it within ten seconds, and the badge
          // clears then. Saying "ready" here from a value nobody read back would be a guess.
          return
        }
        showNotice(
          screenOff
            ? t(
                'androidPane.setupAccessibilityAsleep',
                '已在手机上打开无障碍设置。手机屏幕当前关闭，需点亮屏幕后查看。',
              )
            : t(
                'androidPane.setupAccessibility',
                '已在手机上打开无障碍设置：开启「Craft Helper」后即可输入中文。',
              ),
          'info',
        )
        return
      } finally {
        setFixing(false)
      }
    },
    [fixing, showInputProblem, t],
  )

  /** Kept for the settings page's own setup path, which still installs and reports as before. */
  const runSetup = useCallback(
    async (serial: string) => {
      if (fixing) return
      setFixing(true)
      try {
        const result = await window.electronAPI.androidPane.setupHelper(serial)
        if (result.outcome === 'current') {
          showInputProblem(t('settings.android.helper.newerNote', '这台手机上的版本比当前应用更新，已保留，无需操作。'))
          return
        }
        if (result.outcome === 'installed') {
          const ready = await window.electronAPI.androidPane.status().catch(() => null)
          setPhase((current) =>
            current.kind === 'live'
              ? { ...current, helperReady: ready?.helperReady ?? true }
              : current,
          )
          showInputProblem(
            t(
              'settings.android.helper.installedNote',
              '已安装。若无障碍服务没有自动开启，请在「设置 → 无障碍」中打开 Craft Helper。',
            ),
          )
          return
        }
        // `pushed`: the phone took the file but not the install, and only a person can finish it.
        showInputProblem(
          result.needsUninstall
            ? t(
                'settings.android.helper.pushedNoteUninstall',
                '已复制到手机的下载目录。请先卸载手机上的旧版 Craft Helper，再打开下载目录里的安装包，最后在「设置 → 无障碍」中开启。',
              )
            : t(
                'settings.android.helper.pushedNote',
                '已复制到手机的下载目录。请在手机上打开并安装它，然后在「设置 → 无障碍」中开启。',
              ),
        )
      } catch (error) {
        showInputProblem(error instanceof Error ? error.message : String(error))
      } finally {
        setFixing(false)
      }
    },
    [fixing, showInputProblem, t],
  )

  const send = useCallback((events: AndroidStreamInput[]) => {
    // Somebody else holds the pointer: this pane watches, so nothing is even sent to be refused.
    if (heldRef.current) return
    const streamId = streamIdRef.current
    if (!streamId || events.length === 0) return
    void window.electronAPI.androidPane
      .streamInput(streamId, events)
      .then((result) => {
        if (result?.refusal) {
          showInputProblem(inputRefusalText(result.refusal, t))
          return
        }
        // The phone's own clipboard now holds what was just typed. Said once — a person who copies
        // something on their phone and finds it replaced deserves to know where it went.
        if (result?.via === 'paste' && !pasteNoticeShown.current) {
          pasteNoticeShown.current = true
          showInputProblem(
            t(
              'androidPane.pastedNotice',
              '本次文字通过粘贴送入，手机剪贴板已被替换。Craft 输入法不会有此代价。',
            ),
          )
        }
      })
      .catch((error: unknown) => {
        // Not a refusal: something broke between here and the phone.
        showInputProblem(error instanceof Error ? error.message : String(error))
      })
  }, [showInputProblem, t])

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
  /**
   * Actions for the header, where actions belong.
   *
   * A badge is a status: making one clickable made the status and the button the same object, and
   * a reader cannot tell whether the chip is telling them something or asking them to do something
   * (用户报告). So the chip states, and this button acts — with a verb, in the slot the header keeps
   * for actions.
   */
  const recordedSeconds = recording
    ? Math.max(0, Math.floor((recordingNow - recording.startedAt) / 1000))
    : 0
  const recordedClock =
    `${Math.floor(recordedSeconds / 60)}:${String(recordedSeconds % 60).padStart(2, '0')}`

  const recordButton =
    phase.kind === 'live' ? (
      recording ? (
        <button
          type="button"
          onClick={() => void stopRecording()}
          disabled={recordingBusy}
          title={t('androidPane.recordingHint', '正在录制画面，点击停止。')}
          className="flex h-7 items-center gap-1.5 rounded-md border border-red-500/40 bg-red-500/10 px-2 text-[11px] text-red-200 hover:bg-red-500/15 disabled:opacity-40"
        >
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
          {t('androidPane.recordingStop', '停止')}
          <span className="tabular-nums text-red-200/70">{recordedClock}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void startRecording()}
          disabled={recordingBusy}
          title={t('androidPane.recordingStartHint', '录制手机画面')}
          className="flex h-7 items-center gap-1.5 rounded-md border border-border px-2 text-[11px] text-foreground/80 hover:bg-foreground/[0.04] disabled:opacity-40"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-red-500/80" />
          {t('androidPane.actionRecord', '录制')}
        </button>
      )
    ) : null

  const headerActions =
    phase.kind === 'live' ? (
      <>
        {recordButton}
        {phase.helperState !== 'ready' ? (
          <button
            type="button"
            disabled={fixing}
            onClick={() => void enableText(phase.serial)}
            className="h-7 rounded-md border border-border px-2 text-[11px] text-foreground/80 hover:bg-foreground/[0.04] disabled:opacity-40"
          >
            {fixing
              ? t('androidPane.textEnabling', '正在处理…')
              : phase.helperInstalled === true
                ? t('androidPane.actionEnable', '启用无障碍')
                : t('androidPane.actionInstall', '安装助手')}
          </button>
        ) : !phase.imeSwitched ? (
          <button
            type="button"
            onClick={() => void openImeSettings(phase.serial)}
            className="h-7 rounded-md border border-border px-2 text-[11px] text-foreground/80 hover:bg-foreground/[0.04]"
          >
            {t('androidPane.actionIme', '输入法设置')}
          </button>
        ) : null}
      </>
    ) : null

  const badge = phase.kind === 'live' && phase.helperState !== 'ready'

  return (
    <div className="flex h-full min-h-0 flex-col bg-black">
      <PreviewHeader onClose={onClose} rightActions={headerActions}>
        {phase.kind === 'error' ? (
          <span className="text-xs text-foreground/60">{t('androidPane.noPicture', '无画面')}</span>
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

            {/* The phone's keyboard is Craft's while this pane is open. That is a change to
                something the person uses all day, so it is said here rather than discovered by
                picking the phone up; closing the pane hands the old one back. The badge is shown
                only while the helper answers — an input method nobody can reach types nothing, and
                the "仅英文" badge below is then the honest description. */}
            {phase.kind === 'live' && phase.imeSwitched && phase.helperState === 'ready' && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="flex cursor-default items-center gap-1 rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-white/70">
                    <Keyboard className="h-3 w-3" />
                    {t('androidPane.imeActive', 'Craft 输入法')}
                  </span>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  {t(
                    'androidPane.imeActiveHint',
                    '打字由 Craft 输入法提交，因此手机键盘不会遮挡画面。关闭面板后自动换回原输入法。',
                  )}
                </TooltipContent>
              </Tooltip>
            )}

            {/* The phone's own keyboard stays in front because the ROM will not let an app switch
                it (MIUI: `ime set` needs USB-debugging security settings, like injected events).
                Text still arrives, written into the field — but saying why there is no
                「Craft 输入法」 badge is cheaper than leaving the absence unexplained (用户报告). */}
            {/* Not ours, whatever the reason: the ROM refused the switch, or the person switched
                back on the phone. `imeBlocked` describes the first case only — it is a start-time
                fact — so gating the badge on it made the chip vanish when someone switched away
                mid-session, leaving no sign at all (用户报告). */}
            {phase.kind === 'live' && phase.helperState === 'ready' && !phase.imeSwitched && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-white/60">
                    {t('androidPane.imeBlocked', '输入法未切换')}
                  </span>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-64">
                  {t(
                    'androidPane.imeBlockedHint',
                    phase.imeBlocked
                      ? '这台手机不允许应用切换输入法，所以文字改为直接写入输入框，手机键盘仍会遮挡画面。在手机的输入法设置里启用并选择「Craft 输入法」即可恢复。'
                      : '当前不是 Craft 输入法，文字改为直接写入输入框，手机键盘仍会遮挡画面。在手机的输入法设置里选择「Craft 输入法」即可恢复。',
                  )}
                </TooltipContent>
              </Tooltip>
            )}

            {/* A degraded pointer is worth saying once, not apologising for: taps still land, drags
                become one straight line, and keys are limited to back/home/recents. Silence would
                make the phone look broken; a sentence makes it look like what it is. */}
            {phase.kind === 'live' && phase.inputVia === 'helper' && phase.helperState === 'ready' && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="cursor-default rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-white/60">
                    {t('androidPane.inputViaHelper', '触摸经无障碍')}
                  </span>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-64">
                  {t(
                    'androidPane.inputViaHelperHint',
                    '这台手机不允许注入按键与指针事件，因此触摸与滑动经无障碍手势送达：拖动会被拉成直线，按键只有返回、主屏、多任务。恢复原样需在开发者选项中开启「USB 调试（安全设置）」并重启手机。',
                  )}
                </TooltipContent>
              </Tooltip>
            )}

            {/* Only the missing capability speaks. A badge that is always there stops being read.

                Three drafts got this wrong before landing here. "仅英文" named the mechanism and
                left the reader to work out the cost. "中文无法输入" named the cost but read as a
                limit of the product itself (用户报告) — a sentence about what Craft cannot do,
                when the truth is that a switch on this phone is off. So the badge says the state,
                and it *is* the switch: pressing it installs or enables the helper. */}
            {badge && phase.kind === 'live' && (
              <Tooltip>
                <TooltipTrigger asChild>
                  {phase.inputVia === 'helper' && phase.helperState !== 'ready' ? (
                    // The phone refuses injected events, so the accessibility service is the only
                    // way in — and it is not there. Saying "中文输入未启用" would understate it:
                    // nothing can be touched or typed.
                    <span className="cursor-default rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] text-amber-300">
                      {t('androidPane.viewOnly', '仅画面')}
                    </span>
                  ) : phase.helperState === 'outdated' ? (
                    // Installing cannot fix a version gap: the bundle on this machine is the other
                    // side of it. Said as a plain label so it does not look like a button that
                    // would do nothing.
                    <span className="cursor-default rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] text-amber-300">
                      {t('androidPane.helperOutdated', '助手版本过低')}
                    </span>
                  ) : (
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] text-amber-300">
                      {t('androidPane.textDisabled', '中文输入未启用')}
                    </span>
                  )}
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-64">
                  {phase.inputVia === 'helper' && phase.helperState !== 'ready'
                    ? t(
                        'androidPane.viewOnlyHint',
                        phase.helperInstalled === true
                          ? '这台手机不允许注入按键与指针事件，操作只能经由无障碍助手；它未启用，因此目前仅能查看画面。开启「Craft Helper」后即可操作。'
                          : '这台手机不允许注入按键与指针事件，操作只能经由无障碍助手；它还没安装，因此目前仅能查看画面。安装并开启后才能操作。',
                      )
                    : phase.helperState === 'outdated'
                    ? t(
                        'androidPane.helperOutdatedHint',
                        '手机上的无障碍助手版本低于本应用，缺少本应用需要的能力。升级它即可恢复。',
                      )
                    : t(
                        'androidPane.textDisabledHint',
                        phase.helperInstalled === true
                          ? '手机上的无障碍助手未启用，所以中文等字符无法输入；英文不受影响。开启「Craft Helper」后即可输入中文。'
                          : '手机上的无障碍助手还没安装，所以中文等字符无法输入；英文不受影响。安装并开启后即可输入中文。',
                      )}
                </TooltipContent>
              </Tooltip>
            )}
          </span>
        )}
      </PreviewHeader>

      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        {/* Under the title bar, where a sentence about the whole pane belongs — but floating over
            the picture rather than pushing it. In the flow it took height away from the canvas,
            which re-centres the phone: the picture jumped the moment a message appeared
            (用户报告), and a picture that moves under the pointer is worse than one with a strip
            over its status bar. `pointer-events-none` because that strip still belongs to the
            phone: taps have to reach it. */}
        {/*
          A black picture has three causes and the pane can name this one: the phone's screen is
          off, or its keyguard is up. Craft wakes the display by itself (the helper holds a wake
          lock), so an "off" that persists means even that failed — and only the person can
          unlock. Either way, saying it beats letting them think the stream broke.
        */}
        {phase.kind === 'live' &&
          ((phase.screenLocked === true && phase.screenSecure !== false) ||
            phase.screenAwake === false) && (
          <div className="absolute inset-x-0 top-0 z-20 flex flex-col items-center gap-1.5 bg-amber-500/20 px-3 py-2 text-center text-xs leading-relaxed text-amber-100 backdrop-blur-sm">
            {phase.screenLocked === true && phase.screenSecure !== false ? (
              <span>
                {t(
                  'androidPane.phoneLocked',
                  '手机已锁定，画面显示的是锁屏。解锁后画面会自动接续。',
                )}
              </span>
            ) : phase.helperState !== 'ready' ? (
              // A sleeping phone is woken by the helper's wake lock — without the helper there is
              // no lock and nothing Craft can do. So the banner offers the step that unblocks it,
              // and says which step that is: the APK may not even be installed.
              <>
                <span>
                  {t(
                    'androidPane.phoneAsleepNoHelper',
                    '手机屏幕已关闭，无障碍助手未就绪，因此无法自动唤醒。',
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => void enableText(phase.serial)}
                  className="flex cursor-pointer items-center gap-1 rounded bg-amber-500/25 px-2 py-1 text-[11px] text-amber-50 hover:bg-amber-500/35"
                >
                  {phase.helperInstalled === true
                    ? t('androidPane.enableHelper', '启用无障碍')
                    : t('androidPane.installHelper', '安装助手')}
                  <ChevronRight className="h-3 w-3 opacity-70" />
                </button>
              </>
            ) : (
              <span>
                {t(
                  'androidPane.phoneAsleep',
                  '手机屏幕已关闭。已尝试自动唤醒；若仍为黑屏，请在手机上唤醒屏幕。',
                )}
              </span>
            )}
          </div>
        )}

        {(notice || phase.kind === 'error') && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-1.5 bg-gradient-to-b from-black/80 to-transparent px-3 pb-6 pt-2">
            {notice && (
              <div
                className={cn(
                  'rounded-md px-3 py-2 text-xs leading-relaxed break-words backdrop-blur-sm',
                  notice.tone === 'warn'
                    ? 'bg-amber-500/20 text-amber-100'
                    : 'bg-white/15 text-white/90',
                )}
              >
                {notice.message}
              </div>
            )}
            {phase.kind === 'error' && (
              <div className="rounded-md bg-destructive/25 px-3 py-2 text-xs leading-relaxed text-destructive-foreground backdrop-blur-sm">
                {phase.message}
              </div>
            )}
          </div>
        )}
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
            // Without this the keyboard is dead: `focus()` succeeds inside the handler, then the
            // pointerdown's default action runs, finds the canvas unfocusable and drops focus on
            // `body` — measured in this very engine. Every key after that goes to nothing, which is
            // why the phone could only be typed into by tapping its own keyboard.
            event.preventDefault()
            setCaret({ x: event.clientX, y: event.clientY })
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
          style={caret ? { left: caret.x, top: caret.y } : undefined}
          className="pointer-events-none fixed h-px w-px opacity-0"
          onCompositionStart={() => {
            composingRef.current = true
          }}
          onCompositionEnd={(event) => {
            composingRef.current = false
            inputRef.current!.value = ''
            if (event.data) send([{ type: 'text', text: event.data }])
          }}
          // Ctrl/⌘+V. A real textarea would swallow the clipboard into itself, where nothing reads
          // it; the text has to go to the phone instead. `clipboardData` needs no permission — it is
          // the paste the person just performed.
          onPaste={(event) => {
            event.preventDefault()
            const text = event.clipboardData.getData('text/plain')
            if (text) send([{ type: 'text', text }])
          }}
          // An input method that commits without firing compositionend (or a paste that reaches
          // this element anyway) leaves text here; forward it rather than let it pile up unseen.
          onInput={(event) => {
            if (composingRef.current) return
            const text = event.currentTarget.value
            if (!text) return
            event.currentTarget.value = ''
            send([{ type: 'text', text }])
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
            onPointerDown={(event) => {
              // Focus must not move to this button: the keystroke after 返回 belongs to the phone.
              event.preventDefault()
            }}
            onClick={() => press(code)}
          >
            {t(key, fallback)}
          </button>
        ))}
      </div>
    </div>
  )
}
