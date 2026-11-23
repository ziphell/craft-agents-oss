/**
 * What `android_tool` needs from the host.
 *
 * The tool layer is transport-agnostic (it may run inside the Pi subprocess or beside the Claude
 * agent), so it never touches the pane manager itself — it asks for these functions, which the
 * Electron main process supplies. Same shape as `computer-pane.ts`, for the same reason.
 *
 * Element tokens (`e3`) are minted by `snapshot` and belong to it: the phone has no node ids of
 * its own, and a token from an older read would point at whatever moved into that place.
 */

export interface AndroidElement {
  /** `e1`, `e2` … valid until the next snapshot. */
  ref: string
  role: string
  text: string
  /**
   * `[left, top, right, bottom]` in 1× logical pixels (dp) — the same space a screenshot and a
   * tap use, so a coordinate read off the picture lands on this element without arithmetic.
   */
  bounds: [number, number, number, number]
  clickable: boolean
  editable: boolean
}

/** One phone adb can see, as `status` lists it (same shape as the protocol's `AndroidDeviceInfo`). */
export interface AndroidAttachedDevice {
  serial: string
  model: string | null
  /** `device` when authorized and usable; `unauthorized`, `offline`, … otherwise. */
  state: string
  transport: 'usb' | 'tcp'
}

export interface AndroidPaneStatusFns {
  /** The phone this session drives: its choice, the only ready one, or `null` when ambiguous. */
  serial: string | null
  model: string | null
  /** Every attached phone, so a caller can say "choose one" instead of guessing. */
  devices: AndroidAttachedDevice[]
  /** Screen size in 1× logical pixels (dp). */
  width: number | null
  height: number | null
  /** The same display in device pixels, for display only. */
  physicalWidth: number | null
  physicalHeight: number | null
  /** Effective dpi (160 = 1×). */
  density: number | null
  /** Whether the accessibility helper is set up — the element tree and any-script text need it. */
  helperReady: boolean
  /** Why the device is not usable, or `null`. */
  problem: string | null
  /** Whether a capture is running for this session right now. */
  capturing: boolean
}

export interface AndroidSnapshot {
  width: number
  height: number
  elements: AndroidElement[]
  /** Fraction of the tree that was kept, so a reader knows when it is looking at an excerpt. */
  truncated: boolean
}

/** What `helper` did: `installed` is true when this call put the APK on the phone. */
export interface AndroidHelperResult {
  installed: boolean
}

export interface AndroidScreenshotResult {
  /** Written where `--out` asked; the reply names this instead of carrying pixels. */
  path?: string
  /** Inline pixels, shaped like every other door's so the reply builder takes it unchanged. */
  image?: { data: string; mimeType: 'image/png' | 'image/jpeg'; sizeBytes: number }
  width: number
  height: number
}

/** One finished file. A rotation makes a new one, so a recording is a list. */
export interface AndroidRecordingFile {
  file: string
  bytes: number
  seconds: number
  width: number
  height: number
}

/** A recording in flight: the file being written now, plus the segments already closed. */
export interface AndroidRecordingState {
  serial: string
  /** The file being written right now. */
  file: string
  startedAt: number
  bytes: number
  /** Closed segments, in order. Empty until the first rotation (or the end). */
  files: AndroidRecordingFile[]
}

/** What an ended recording left on disk. */
export interface AndroidFinishedRecording {
  serial: string
  files: AndroidRecordingFile[]
  /** Wall-clock length of the whole recording, including every segment. */
  seconds: number
  reason: string
}

/**
 * Starting a recording.
 *
 * The recording is bound to the session's capture, so it keeps running while nobody is looking
 * and ends with that capture (the conversation releasing the phone, the cable going away).
 */
export type AndroidStartRecordingResult =
  | {
      started: true
      recording: AndroidRecordingState
      /** Resolves however the recording ends — a deadline, `record-stop`, or the capture going away. */
      finished: Promise<AndroidFinishedRecording | null>
    }
  | { started: false; reason: 'already-recording'; recording: AndroidRecordingState }
  | { started: false; reason: 'no-capture'; message: string }

export interface AndroidPaneFns {
  status: () => Promise<AndroidPaneStatusFns>
  /**
   * The phones attached right now, without the display-metrics reads `status()` also does.
   *
   * A turn starts by asking this once for a conversation that already bound a phone: the answer
   * decides whether the binding still holds, moved to the only phone, or cannot be served. It
   * starts no capture and chooses nothing.
   */
  devices: () => Promise<AndroidAttachedDevice[]>
  /**
   * Choose which attached phone this session drives.
   *
   * Needed when several are attached: neither the tool nor the pane picks a "first" one, because
   * driving the wrong phone is not a recoverable guess. Switching ends the previous phone's
   * capture; element tokens are cleared with it.
   */
  useDevice: (serial: string) => Promise<{ serial: string; model: string | null }>
  /** Reads the current screen; mints a new set of element tokens. */
  snapshot: (options: { query?: string }) => Promise<AndroidSnapshot>
  screenshot: (options: { out?: string; workspaceRootPath?: string }) => Promise<AndroidScreenshotResult>
  /** `ref` from the latest snapshot, or absolute 1× logical pixels. Answers what it acted on. */
  tap: (target: { ref: string } | { x: number; y: number }) => Promise<string>
  /**
   * Install, upgrade and enable the accessibility helper — what non-ASCII `type` needs.
   *
   * Safe to call when it is already set up (a no-op that answers `installed: false`). Throws with
   * a sentence a person can act on when the phone refuses a silent install; some ROMs then expect
   * the copied APK to be opened by hand.
   */
  prepareHelper: () => Promise<AndroidHelperResult>
  swipe: (
    from: { x: number; y: number },
    to: { x: number; y: number },
    durationMs?: number,
  ) => Promise<void>
  typeText: (text: string) => Promise<void>
  pressKey: (key: string) => Promise<void>
  launch: (packageName: string) => Promise<void>
  /**
   * Record the phone's picture while this session works.
   *
   * Optional, like the browser's: a host that cannot write a video says so by not offering it.
   * `ttlMs` is the hard ceiling; the file lands under `dir` (the door decides that convention).
   * A rotation closes the current file and starts the next one, so the result is a list.
   * `wait` is the caller's promise to hold the turn: the host uses it to decide whether the end
   * of the recording still needs to be reported to the conversation afterwards.
   */
  startRecording?: (options: {
    dir: string
    ttlMs: number
    wait: boolean
  }) => Promise<AndroidStartRecordingResult>
  /** End this session's recording early, answering what it left on disk. */
  stopRecording?: () => Promise<AndroidFinishedRecording | null>
  /** Give the phone back: ends this session's capture. */
  stop: () => Promise<void>
}
