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
  /** Give the phone back: ends this session's capture. */
  stop: () => Promise<void>
}
