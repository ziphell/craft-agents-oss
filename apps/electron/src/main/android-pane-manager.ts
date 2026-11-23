/**
 * AndroidPaneManager — the phone on this machine, as a pane.
 *
 * Sibling of `BrowserPaneManager`, not of the device link: the phone hangs off *this* machine,
 * so the frames are produced here and go to the client that asked for them. Nothing in this file
 * knows about a hub, and nothing here is a "device" in the protocol sense (`ClientInfo.role`) —
 * that word belongs to another Electron install lending itself.
 *
 * Three facts shape the implementation, each measured on the Huawei LYA-AL00 (Android 10):
 *
 * 1. **The tunnel is `adb reverse`, not `forward`.** scrcpy 2.x+ has the *device* connect out:
 *    adbd listens on `localabstract:scrcpy_<scid>` and the host side listens on a TCP port. A
 *    forward gives `Connection refused` from the server process.
 * 2. **The server jar is deleted when a session ends.** scrcpy's `CleanUp` process removes it, so
 *    every start pushes it again — otherwise `app_process` prints nothing but `Aborted`.
 * 3. **The library stops at scrcpy server 3.3.3.** `@yume-chan/adb-scrcpy` has option bundles up
 *    to `3_3_3`; a 4.x jar is not compatible, so the bundled server is pinned.
 *
 * Frames are H.264 because that is what the device already produces (hardware MediaCodec). They
 * are handed to the caller as `config` / `key` / `delta` packets so a WebCodecs viewer can keep
 * the SPS/PPS and prefix it to the next key frame — decoding a config packet on its own fails
 * with `DataError: A key frame is required after configure()`.
 */

import { createReadStream, existsSync, mkdirSync } from "fs";
import { Readable } from "node:stream";
import { join } from "path";
import { AdbServerClient } from "@yume-chan/adb";
import { AdbServerNodeTcpConnector } from "@yume-chan/adb-server-node-tcp";
import { AdbScrcpyClient, AdbScrcpyOptions3_3_3 } from "@yume-chan/adb-scrcpy";
import type { ScrcpyControlMessageWriter } from "@yume-chan/scrcpy";
import {
  AndroidKeyEventAction,
  AndroidKeyEventMeta,
  AndroidMotionEventAction,
} from "@yume-chan/scrcpy";
import type {
  AndroidControlChanged,
  AndroidHelperState,
  AndroidPhoneStateChanged,
  AndroidControllerInfo,
  AndroidDeviceDiagnostics,
  AndroidDevicesChanged,
  AndroidDeviceInfo,
  AndroidDiagnostics,
  AndroidHelperSetupResult,
  AndroidPaneStatus,
  AndroidStreamFrame,
  AndroidStreamInput,
  AndroidStreamStartResult,
} from "@craft-agent/shared/protocol";
import type {
  AndroidFinishedRecording,
  AndroidStartRecordingResult,
} from "@craft-agent/shared/agent/android-pane-fns";
import { AndroidRecorder } from "./android-recorder";
import { codecString, trackFromConfig } from "./android-video";
import { mainLog } from "./logger";
import { AndroidInputError, androidHelper } from "./android-helper";
import { deviceListSignature } from "./android-device-state";
import {
  adbExec,
  adbProblem,
  adbShell,
  ensureServer,
  readDisplayMetrics,
  resolveAdbBinary,
  type DisplayMetrics,
} from "./android-adb";

const log = mainLog;

/** How long a session may sit untouched before its lease is up. Same shape as desktop control. */
const LEASE_MS = 90_000;
/**
 * Video long edge, as a multiple of the logical screen.
 *
 * 1× on purpose: the pane exists so an agent can look at what a person sees, and an agent's
 * coordinates have to be the ones a screenshot shows. Capturing at device pixels would give a
 * 1080-wide picture of a 360-wide screen — three times the data, and a tap that has to be divided
 * before it lands. At 1× the encoder's picture and the logical screen are the same space.
 */
const CAPTURE_SCALE = 1.0;
/** Below this the phone's text stops being legible; above it the encoder is paid for nothing. */
const MIN_CAPTURE = 540;
const MAX_CAPTURE = 1280;
/** 1× is a small picture, so 4 Mbps is plenty even while scrolling a video. */
const VIDEO_BIT_RATE = 4_000_000;
const MAX_FPS = 30;

/** The captured long edge for a display, clamped to what an encoder can usefully send. */
/**
 * A logical point as the picture's pixels — the only conversion in this system.
 *
 * It must be paired with the size sent alongside it: the control message says *this space is
 * `videoWidth × videoHeight`*, and the phone maps that space onto its own screen. Send picture
 * numbers while declaring the logical size — or the reverse — and every point is scaled twice, by
 * about half a percent, growing towards the bottom. Both numbers come from the same session here
 * for exactly that reason.
 */
export function logicalToPicture(
  x: number,
  y: number,
  size: {
    width: number;
    height: number;
    logicalWidth: number;
    logicalHeight: number;
  },
): { x: number; y: number } {
  const logicalWidth = size.logicalWidth || size.width;
  const logicalHeight = size.logicalHeight || size.height;
  return {
    x: Math.round((x * size.width) / logicalWidth),
    y: Math.round((y * size.height) / logicalHeight),
  };
}

/**
 * Logical points to **device pixels** — the space the accessibility service draws gestures in.
 *
 * `dispatchGesture` takes real screen pixels, and the tool, the viewer and the manager all speak
 * logical ones. On a phone where the two are the same number this is an identity; on the Xiaomi
 * they differ by 2.75×, so skipping it put every tap near the top-left corner (用户报告).
 */
export function logicalToDevice(
  x: number,
  y: number,
  size: {
    deviceWidth: number;
    deviceHeight: number;
    logicalWidth: number;
    logicalHeight: number;
  },
): { x: number; y: number } {
  const logicalWidth = size.logicalWidth || size.deviceWidth;
  const logicalHeight = size.logicalHeight || size.deviceHeight;
  return {
    x: Math.round((x * size.deviceWidth) / logicalWidth),
    y: Math.round((y * size.deviceHeight) / logicalHeight),
  };
}

function captureLongEdge(metrics: DisplayMetrics): number {
  const target =
    Math.max(metrics.logicalWidth, metrics.logicalHeight) * CAPTURE_SCALE;
  return Math.max(MIN_CAPTURE, Math.min(MAX_CAPTURE, Math.round(target)));
}

/** Android key codes we send. Literals, not enum members, so the names stay documented here. */
/**
 * Whether the server refused to build a controller, rather than failing for another reason.
 *
 * Only this case is worth a second attempt: the retry asks for less, so any other failure would be
 * repeated with the same result. The server names it exactly — "Injecting input events requires
 * the caller ... INJECT_EVENTS permission" — so the check is on that, not on a guess about the ROM.
 */
/** The server writes one line per message; its complaint about INJECT_EVENTS is one of them. */
const NEWLINE = String.fromCharCode(10);

function refusedControl(error: unknown): boolean {
  const output = (error as { output?: unknown } | null)?.output;
  const lines = Array.isArray(output) ? output.join(NEWLINE) : String(output ?? "");
  const message = error instanceof Error ? error.message : String(error);
  return /INJECT_EVENTS/.test(lines) || /INJECT_EVENTS/.test(message);
}

/**
 * Paste into the focused field: clipboard first, then a real Ctrl+V.
 *
 * Key events have no return value, so the result is read back from the field itself — "sent" and
 * "arrived" are different claims and only one of them is worth making. A paste that did not land
 * throws, so a field that refuses both ways still says so instead of pretending.
 */
async function pasteInto(
  serial: string,
  controller: { injectKeyCode: (message: never) => Promise<void> },
  text: string,
): Promise<void> {
  await androidHelper.setClipboard(serial, text);
  for (const action of [AndroidKeyEventAction.Down, AndroidKeyEventAction.Up]) {
    await controller.injectKeyCode({
      action,
      keyCode: 50, // KEYCODE_V
      repeat: 0,
      metaState: AndroidKeyEventMeta.Ctrl,
    } as never);
  }

  // The tree trails the screen by a frame or two: reading at once sees the field as it was.
  let observed = false;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 120));
    const current = await androidHelper.focusedText(serial);
    if (current === null) break;
    if (current.includes(text)) return;
    // A field that reports nothing at all cannot testify either way. Measured on MIUI: a system
    // dialog's `EditText` accepts the text and still dumps `text=""`, so treating silence as
    // failure would report a write that worked. Verification is only worth having where the phone
    // exposes what it holds — everywhere else the screen is the witness, not this code.
    if (current !== "") observed = true;
  }
  if (!observed) {
    log.info(
      `paste on ${serial}: the field does not expose its text, so the result could not be read back`,
    );
    return;
  }
  throw new AndroidInputError(
    "field-refuses",
    "The field refused both the direct write and the paste.",
  );
}

/** The keys an accessibility service can perform, by Android key code. */
const GLOBAL_KEY: Record<number, string> = {
  3: "home", // KEYCODE_HOME
  4: "back", // KEYCODE_BACK
  187: "recents", // KEYCODE_APP_SWITCH
};

const KEY = {
  HOME: 3,
  BACK: 4,
  RECENTS: 187,
  POWER: 26,
  ENTER: 66,
  DEL: 67,
  /** Android's PASTE key code — the other half of the clipboard route for non-ASCII text. */
  PASTE: 279,
} as const;

export type AndroidManualKey =
  "back" | "home" | "recents" | "power" | "enter" | "del" | "paste";

interface Session {
  streamId: string;
  serial: string;
  model: string;
  /** The encoded picture's size — what the control channel is told about. */
  width: number;
  height: number;
  /** The logical screen — the space callers send points in. */
  logicalWidth: number;
  logicalHeight: number;
  /** The physical screen — what the accessibility service's gestures are drawn in. */
  deviceWidth: number;
  deviceHeight: number;
  codec: string;
  /** Who asked for it: `agent:<sessionId>`, or the viewer client's id. */
  clientId: string;
  /**
   * The control channel, when the phone allowed one. `null` on ROMs that refuse injected events:
   * input then goes through the accessibility service (see `gestureInput`).
   */
  controller: ScrcpyControlMessageWriter | null;
  /** A pointer gesture in progress. Kept so `up` can carry the last point the viewer saw. */
  gesture: Gesture | null;
  /**
   * Set when a batch of input had to paste to get through.
   *
   * Kept on the session rather than returned from `input`: that answers one event at a time, while
   * the fact belongs to the batch — and the handler reads it once the loop is done.
   */
  pasted?: boolean;
  stop: () => Promise<void>;
  lastTouchedAt: number;
  /** How input reaches the phone: the control channel, or the accessibility service. */
  inputVia: "controller" | "helper";
  /**
   * The last config packet the stream sent (SPS/PPS).
   *
   * Kept so a recording can start on a key frame whose parameter sets arrived before the
   * recording did — otherwise a short recording could produce no file at all.
   */
  lastConfig: Uint8Array | null;
  /** The recording bound to this capture, when one is running. */
  recording: AndroidRecorder | null;
  /** What the last recording left, so a stop that arrives after its deadline still answers. */
  lastRecording: AndroidFinishedRecording | null;
  /** The deadline that ends a recording on its own. */
  recordingTimer: ReturnType<typeof setTimeout> | null;
  /** True while the logical/device sizes are being re-read after a rotation. */
  refreshingSize: boolean;
}

/**
 * The pointer's last known position during a gesture.
 *
 * The control channel carries down/move/up individually, so this is only a convenience for a
 * viewer that sends `up` without a final `move` — nothing is batched or delayed.
 */
interface Gesture {
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  startedAt: number;
}

export interface StartOptions {
  /** `adb devices` serial; omitted means the only attached device. */
  serial?: string;
  /** The client that will receive frames. Frames go to this one client and nobody else. */
  clientId: string;
  onFrame: (frame: AndroidStreamFrame) => void;
  /** The stream ended on its own (device unplugged, capture died), not because the viewer asked. */
  onEnded: (streamId: string, reason: string) => void;
}

function adbServerPort(): number {
  const raw = process.env.ANDROID_ADB_SERVER_PORT;
  const parsed = raw ? Number.parseInt(raw, 10) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 5037;
}

/**
 * Where the pinned scrcpy-server jar lives.
 *
 * Packaged builds ship it as an extra resource; a dev checkout reads it from `resources/`. A jar
 * that is missing is a normal state to report, not a crash — the pane simply cannot start.
 */
function resolveServerJar(): string | null {
  const candidates = [
    // electron-builder copies `extraResources` next to the app bundle.
    process.resourcesPath ? join(process.resourcesPath, "scrcpy-server") : null,
    // A built copy beside main, and the checkout's own `resources/` when running from source.
    join(__dirname, "resources/scrcpy-server"),
    join(__dirname, "../resources/scrcpy-server"),
  ].filter((c): c is string => Boolean(c));
  return candidates.find((path) => existsSync(path)) ?? null;
}

export class AndroidPaneManager {
  private readonly sessions = new Map<string, Session>();
  /** What the phone's input method was before the pane took it, per device. */
  private readonly imePrevious = new Map<string, string | null>();
  /**
   * One liveness ping per device while any pane or agent capture is open on it.
   *
   * Scheduled one step at a time rather than on a fixed interval, because the right period depends
   * on what the last step saw (see `scheduleObservation`).
   */
  private readonly heartbeats = new Map<string, ReturnType<typeof setTimeout>>();
  /** Devices with a live `/state` waiter, so two are never started for one phone. */
  private readonly observerRunning = new Set<string>();
  /**
   * Who may send input, **per phone** (`serial → streamId`).
   *
   * Two phones do not share a pointer, so they must not share a controller: driving the second
   * phone while the first is watched is not "another session is driving this phone". On one phone
   * the first stream still wins; a later one watches until control is handed back.
   */
  private readonly controllers = new Map<string, string>();

  private client(): AdbServerClient {
    return new AdbServerClient(
      new AdbServerNodeTcpConnector({
        host: "127.0.0.1",
        port: adbServerPort(),
      }) as never,
    );
  }

  private toDeviceInfo(device: {
    serial: string;
    state: string;
    model?: string | null;
  }): AndroidDeviceInfo {
    return {
      serial: device.serial,
      state: device.state,
      model: device.model ?? null,
      transport: /:\d+$/.test(device.serial) ? "tcp" : "usb",
    };
  }

  /** Devices adb can see right now. Empty is a normal answer. */
  async listDevices(): Promise<AndroidDeviceInfo[]> {
    try {
      // A server nobody started answers nothing; starting one is cheap and is what makes the
      // first status call after a reboot truthful.
      await ensureServer();
      const devices = await this.client().getDevices();
      return devices.map((device) => this.toDeviceInfo(device));
    } catch (error) {
      log.warn(
        `adb server unreachable: ${error instanceof Error ? error.message : String(error)}`,
      );
      return [];
    }
  }

  /**
   * The attached phones, without the display-metrics reads `status()` also does.
   *
   * Target resolution runs several times per tool command (resolve, capture, input), and each
   * `status()` costs an `adb devices` plus two `wm` calls. The watcher already holds the list, so
   * the happy path is in-memory; the first call falls back to one `adb devices` while it starts.
   * Callers that need to refuse still confirm with `listDevices()` before doing so, because the
   * watcher snapshot can be a few hundred milliseconds old.
   */
  async currentDevices(): Promise<AndroidDeviceInfo[]> {
    void this.ensureDeviceWatcher();
    if (this.deviceWatcher) {
      return this.deviceWatcher.current.map((device) =>
        this.toDeviceInfo(device),
      );
    }
    return this.listDevices();
  }

  /**
   * The settings page's device check.
   *
   * `status()` stays cheap because a pane reads it often; this costs one `adb version` plus
   * version and helper reads per authorized device, and answers the questions a person
   * troubleshooting a cable actually has: is adb here, is anything on USB, did the phone authorize
   * this computer, and is the helper in place for typing text. A phone in the list at all has
   * USB debugging on — adb drops it the moment that switch (or Developer options) goes off — so
   * "no phone detected" is where that guidance belongs, not a per-phone settings read. Nothing
   * here needs the feature switch — checking a phone before turning control on is the point.
   */
  async diagnose(): Promise<AndroidDiagnostics> {
    const [binary, problem, devices] = await Promise.all([
      resolveAdbBinary(),
      adbProblem(),
      this.listDevices(),
    ]);
    const adbVersion = binary
      ? (await adbExec(["version"]).catch(() => ""))
          .split(/\r?\n/)[0]
          ?.trim() || null
      : null;

    const details: AndroidDeviceDiagnostics[] = [];
    for (const device of devices) {
      let androidVersion: string | null = null;
      let helperInstalled: boolean | null = null;
      let helperServiceEnabled: boolean | null = null;
      let helperVersion: number | null = null;
      let helperLatestVersion: number | null = null;
      let imeSelected: boolean | null = null;
      // An unauthorized phone refuses every shell command, so only an authorized one is asked.
      if (device.state === "device") {
        const [release, helper] = await Promise.all([
          adbShell(device.serial, "getprop ro.build.version.release").catch(
            () => "",
          ),
          androidHelper.inspect(device.serial).catch(() => null),
        ]);
        androidVersion = release.trim() || null;
        if (helper) {
          helperInstalled = helper.installed;
          helperServiceEnabled = helper.serviceEnabled;
          helperVersion = helper.versionCode;
          helperLatestVersion = helper.latestVersionCode;
          // Only meaningful once the package exists: before that our keyboard is not installed at
          // all, and "not selected" would read as a fault the person could fix.
          if (helper.installed) {
            imeSelected = await androidHelper.imeSelected(device.serial).catch(() => null);
          }
        }
      }
      details.push({
        ...device,
        androidVersion,
        helperInstalled,
        helperServiceEnabled,
        helperVersion,
        helperLatestVersion,
        imeSelected,
      });
    }

    return {
      adbAvailable: binary !== null,
      adbVersion,
      adbProblem: problem,
      devices: details,
      checkedAt: Date.now(),
    };
  }

  /**
   * The settings page's "set it up now": install the helper, or leave a copy in Downloads.
   *
   * Same work `ensure()` does on first use, run early from a person's click — see
   * `AndroidHelper.setup` for why that distinction matters.
   */
  /** Open the phone's input-method settings — the switch only a person can make on some ROMs. */
  async openImeSettings(serial: string): Promise<boolean> {
    return androidHelper.openInputMethodSettings(serial);
  }

  /**
   * Take the person to the next step for text: the installer, the accessibility switch, or nothing
   * when the phone is only missing wiring (which `ensure` repairs).
   */
  async openTextSetup(serial: string): Promise<{
    destination: "installer" | "accessibility" | "ready";
    screenAwake: boolean | null;
  }> {
    return androidHelper.openTextSetup(serial);
  }

  /** Open the phone's page for this accessibility service, where its switch is. */
  async openAccessibilitySettings(serial: string): Promise<boolean> {
    return androidHelper.openAccessibilitySettings(serial);
  }

  async setupHelper(serial: string): Promise<AndroidHelperSetupResult> {
    const result = await androidHelper.setup(serial);
    // Installing is not the same as being usable: `setup` puts the APK on the phone and enables the
    // service, while `ensure` forwards the port, hands over a token and waits for an answer. Doing
    // both is what makes the badge that offered this actually go away.
    await androidHelper.ensure(serial).catch((error) => {
      log.warn(
        `helper installed on ${serial} but not answering yet: ` +
          (error instanceof Error ? error.message : String(error)),
      );
    });
    return result;
  }

  private deviceListener: ((event: AndroidDevicesChanged) => void) | null =
    null;
  private deviceWatcher: AdbServerClient.DeviceObserver | null = null;
  private deviceWatcherStarting: Promise<void> | null = null;
  private deviceWatcherRetry: ReturnType<typeof setTimeout> | null = null;
  private deviceChangeTimer: ReturnType<typeof setTimeout> | null = null;
  private deviceSignature: string | null = null;
  /** False after the feature is switched off: a start still in flight must not come back alive. */
  private deviceWatchEnabled = false;

  /** The host forwards this to every pane; the manager itself knows nothing about the transport. */
  setDeviceListener(
    listener: ((event: AndroidDevicesChanged) => void) | null,
  ): void {
    this.deviceListener = listener;
  }

  /** Whether a capture still exists — a tool reusing one must not act through a dead stream. */
  isStreamActive(streamId: string): boolean {
    return this.sessions.has(streamId);
  }

  /**
   * Keep one `host:track-devices` observer while the phone feature is in use.
   *
   * adb's tracker pushes the whole list on every change, and subscribing is itself a snapshot.
   * The signature comparison seeds from that snapshot, and a 300ms debounce turns USB enumeration
   * (unauthorized, then device) into one settled update. Failure is not fatal: `status` stays
   * pull-based, and the watcher retries rather than pretending the list is stable.
   */
  private async ensureDeviceWatcher(): Promise<void> {
    this.deviceWatchEnabled = true;
    if (this.deviceWatcher) return;
    if (this.deviceWatcherStarting) return this.deviceWatcherStarting;
    this.deviceWatcherStarting = (async () => {
      try {
        await ensureServer();
        const observer = await this.client().trackDevices({
          includeStates: ["device", "unauthorized", "offline"],
        });
        if (!this.deviceWatchEnabled) {
          // The switch went off while we were connecting.
          await Promise.resolve(observer.stop()).catch(() => {});
          return;
        }
        this.deviceWatcher = observer;
        // First start: seed from the snapshot so subscribing is not reported as a change. A
        // restart keeps the old signature, so the sticky first list is compared and a change that
        // happened while the watcher was down still reaches the panes.
        if (this.deviceSignature === null) {
          this.deviceSignature = deviceListSignature(observer.current);
        }
        observer.onListChange((devices) => this.onDeviceList(devices));
        observer.onError((error) => this.onDeviceWatcherError(error));
        log.info("device watcher started");
      } catch (error) {
        log.warn(
          `device watcher unavailable: ${error instanceof Error ? error.message : String(error)}`,
        );
        this.scheduleDeviceWatcherRestart();
      } finally {
        this.deviceWatcherStarting = null;
      }
    })();
    return this.deviceWatcherStarting;
  }

  private onDeviceList(
    devices: ReadonlyArray<{ serial: string; state: string }>,
  ): void {
    const signature = deviceListSignature(devices);
    if (signature === this.deviceSignature) return;
    this.deviceSignature = signature;
    if (this.deviceChangeTimer) clearTimeout(this.deviceChangeTimer);
    this.deviceChangeTimer = setTimeout(() => {
      this.deviceChangeTimer = null;
      this.applyDeviceList(devices);
    }, 300);
  }

  private applyDeviceList(
    devices: ReadonlyArray<{ serial: string; state: string }>,
  ): void {
    const info: AndroidDeviceInfo[] = devices.map((device) => ({
      serial: device.serial,
      state: device.state,
      model: (device as { model?: string }).model ?? null,
      transport: /:\d+$/.test(device.serial) ? "tcp" : "usb",
    }));
    const usable = new Set(
      info
        .filter((device) => device.state === "device")
        .map((device) => device.serial),
    );
    // A capture on a phone that is gone (or no longer authorized) cannot work; end it now so its
    // controller and the helper forward are not held by a stream nobody can use. The conversation's
    // saved serial is untouched: the next action refuses by name instead of landing somewhere else.
    for (const [streamId, session] of [...this.sessions]) {
      if (!usable.has(session.serial)) {
        void this.stop(streamId, "the phone went away").catch(() => {});
      }
    }
    this.deviceListener?.({ devices: info });
  }

  private onDeviceWatcherError(error: Error): void {
    log.warn(`device watcher stopped: ${error.message}`);
    const watcher = this.deviceWatcher;
    this.deviceWatcher = null;
    void Promise.resolve(watcher?.stop()).catch(() => {});
    this.scheduleDeviceWatcherRestart();
  }

  private scheduleDeviceWatcherRestart(): void {
    if (!this.deviceWatchEnabled || this.deviceWatcherRetry) return;
    this.deviceWatcherRetry = setTimeout(() => {
      this.deviceWatcherRetry = null;
      if (this.deviceWatchEnabled) void this.ensureDeviceWatcher();
    }, 2000);
  }

  /** Stop listening for device changes. Called when the feature is switched off or the app quits. */
  async stopDeviceWatcher(): Promise<void> {
    this.deviceWatchEnabled = false;
    if (this.deviceChangeTimer) {
      clearTimeout(this.deviceChangeTimer);
      this.deviceChangeTimer = null;
    }
    if (this.deviceWatcherRetry) {
      clearTimeout(this.deviceWatcherRetry);
      this.deviceWatcherRetry = null;
    }
    const watcher = this.deviceWatcher;
    this.deviceWatcher = null;
    this.deviceSignature = null;
    if (watcher) await Promise.resolve(watcher.stop()).catch(() => {});
  }

  /**
   * The phone as a pane would describe it.
   *
   * The size is the **logical** screen — the space a screenshot and a tap share — while the
   * physical panel and its density are reported beside it for display. Reading the metrics costs
   * two adb commands, which is why a status call is not polled per frame.
   */
  async status(): Promise<AndroidPaneStatus> {
    // A pane asking for status is a consumer that wants to hear when the list changes.
    void this.ensureDeviceWatcher();
    const devices = await this.listDevices();
    // Several authorized phones: there is no default. Picking "the first one" is how a tool ends
    // up typing into the wrong device, so the caller has to name one (`use <serial>` / the pane's
    // chooser). A single authorized phone needs no choice.
    const readyDevices = devices.filter((device) => device.state === "device");
    const ready = readyDevices.length === 1 ? readyDevices[0] : null;

    let metrics: DisplayMetrics | null = null;
    let problem: string | null = null;
    let problemKind: AndroidPaneStatus["problemKind"] = null;
    if (ready) {
      try {
        metrics = await readDisplayMetrics(ready.serial);
      } catch (error) {
        problem = error instanceof Error ? error.message : String(error);
        problemKind = "metrics";
      }
    } else if (readyDevices.length > 1) {
      problem = null;
    } else if (devices.some((device) => device.state === "unauthorized")) {
      problem =
        'The phone is connected but not authorized. Accept the "Allow USB debugging" prompt on ' +
        "it, then try again.";
      problemKind = "unauthorized";
    } else {
      const adbFailure = await adbProblem();
      problem =
        adbFailure ??
        "No Android device is attached. Connect the phone with USB debugging authorized.";
      problemKind = adbFailure ? "adb" : "no-device";
    }

    return {
      serial: ready?.serial ?? null,
      model: ready?.model ?? null,
      devices: devices.map((device) => ({
        serial: device.serial,
        model: device.model,
        state: device.state,
        transport: device.transport,
      })),
      width: metrics?.logicalWidth ?? null,
      height: metrics?.logicalHeight ?? null,
      physicalWidth: metrics?.width ?? null,
      physicalHeight: metrics?.height ?? null,
      density: metrics?.density ?? null,
      transport: ready?.transport ?? null,
      /** The session driving the phone right now, or `null`. */
      controller: ready ? this.controllerFor(ready.serial) : null,
      helperReady: ready ? androidHelper.isReady(ready.serial) : false,
      // Reading the foreground package costs a `dumpsys`; a status call must stay cheap.
      foregroundPackage: null,
      problem,
      problemKind,
    };
  }

  isController(streamId: string): boolean {
    const session = this.sessions.get(streamId);
    return (
      Boolean(session) && this.controllers.get(session!.serial) === streamId
    );
  }

  /**
   * Who is driving a phone, or `null` when its pointer is free.
   *
   * An agent stream carries `agent:<sessionId>` as its client; anything else is a person's viewer
   * window. The pane uses this to say *why* input is blocked, not just that it is.
   */
  controllerFor(serial: string): AndroidControllerInfo | null {
    const streamId = this.controllers.get(serial);
    const session = streamId ? this.sessions.get(streamId) : undefined;
    if (!session) return null;
    const agentPrefix = "agent:";
    if (!session.clientId.startsWith(agentPrefix)) return { kind: "person" };
    const sessionId = session.clientId.slice(agentPrefix.length);
    const label = this.agentLabel(sessionId);
    return {
      kind: "agent",
      ...(sessionId ? { sessionId } : {}),
      ...(label ? { label } : {}),
    };
  }

  /**
   * What each agent conversation is doing right now, keyed by session.
   *
   * The label is the same "displayName — intent" the browser's chip uses; it is set on a tool
   * start and cleared at the end of the turn. It only ever reaches a pane when that session is
   * the one holding the phone.
   */
  private readonly agentLabels = new Map<
    string,
    { displayName?: string; intent?: string }
  >();

  /** Record a conversation's current action, or clear it with `null`. */
  setAgentActivity(
    sessionId: string,
    meta: { displayName?: string; intent?: string } | null,
  ): void {
    if (meta) this.agentLabels.set(sessionId, { ...meta });
    else this.agentLabels.delete(sessionId);

    // Only the holder's pane shows the label; when this session is not the controller there is
    // nothing to redraw and no reason to wake every viewer.
    const agentPrefix = "agent:";
    for (const [serial, streamId] of this.controllers) {
      const session = this.sessions.get(streamId);
      if (session?.clientId === `${agentPrefix}${sessionId}`)
        this.notifyControl(serial);
    }
  }

  private agentLabel(sessionId: string): string | undefined {
    const meta = this.agentLabels.get(sessionId);
    if (!meta) return undefined;
    if (meta.intent) return `${meta.displayName ?? "Agent"} — ${meta.intent}`;
    return meta.displayName || undefined;
  }

  private controlListener: ((event: AndroidControlChanged) => void) | null =
    null;

  private stateListener: ((event: AndroidPhoneStateChanged) => void) | null = null;

  /** The input method each phone is on, as last observed — what makes a change a change. */
  private readonly imeActive = new Map<string, boolean>();
  /** How the helper stands, per phone — the one state the panes are told. */
  private readonly helperStateOf = new Map<string, AndroidHelperState>();
  /** Screen state per phone, so a change is only sent when it is one. */
  private readonly screenOf = new Map<
    string,
    { awake: boolean | null; locked: boolean | null; secure: boolean | null }
  >();
  /** Whether the helper package existed at the last tick, per phone. */
  private readonly installedOf = new Map<string, boolean | null>();
  /** When recovery was last attempted, per phone — the helper is not set up on every tick. */
  private readonly recoveryAt = new Map<string, number>();

  /** The host forwards this to every pane; the manager knows nothing about the transport. */
  setStateListener(listener: ((event: AndroidPhoneStateChanged) => void) | null): void {
    this.stateListener = listener;
  }

  /** The host forwards this to every pane; the manager itself knows nothing about the transport. */
  setControlListener(
    listener: ((event: AndroidControlChanged) => void) | null,
  ): void {
    this.controlListener = listener;
  }

  /** Tell viewers that a phone's pointer moved — taken, released, or promoted to a watcher. */
  private notifyControl(serial: string): void {
    this.controlListener?.({
      serial,
      streamId: this.controllers.get(serial) ?? null,
      controller: this.controllerFor(serial),
    });
  }

  /**
   * Start watching the phone.
   *
   * The first viewer drives it; a second one watches. That is why `controller` is a field on the
   * result rather than an error: two windows showing one phone is a coherent picture, and the
   * person can always close the other one.
   */
  async start(options: StartOptions): Promise<AndroidStreamStartResult> {
    // A conversation that stopped calling the tool keeps its capture as the controller; the next
    // one would be a watcher and every action would be refused. Sweep before handing out control.
    this.sweepExpiredAgents();
    void this.ensureDeviceWatcher();

    const jar = resolveServerJar();
    if (!jar) {
      throw new Error(
        "scrcpy-server is missing from this build. Reinstall Craft Agent, or place the pinned " +
          "scrcpy-server file in the app resources.",
      );
    }

    const devices = await this.listDevices();
    const ready = devices.filter((device) => device.state === "device");
    // No serial means "the only phone". Several attached is an ambiguity, not a preference.
    const target = options.serial
      ? ready.find((device) => device.serial === options.serial)
      : ready.length === 1
        ? ready[0]
        : undefined;

    if (!target) {
      if (!options.serial && ready.length > 1) {
        throw new Error(
          `Several phones are attached (${ready.map((device) => device.serial).join(", ")}). ` +
            "Choose one by serial.",
        );
      }
      throw new Error(
        options.serial
          ? `No authorized device with serial ${options.serial}.`
          : "No Android device is attached. Connect the phone with USB debugging authorized.",
      );
    }

    const client = this.client();
    const adb = await client.createAdb({ serial: target.serial } as never);

    // Chinese needs the accessibility helper; video, touch and keys do not. A phone without it
    // still gives a usable pane, so this is a downgrade rather than a reason to fail the start.
    const helperSync = await androidHelper
      .ensure(target.serial)
      .catch((error) => {
        log.warn(
          `accessibility helper unavailable on ${target.serial}: ` +
            (error instanceof Error ? error.message : String(error)),
        );
        return { upgradedFrom: null, version: null };
      });

    // Typing goes through Craft's input method while the pane is open: it reaches every field,
    // including the ones that refuse accessibility actions, and it has no keyboard to cover the
    // picture. What it displaced is remembered so it can be handed back on the way out.
    const ime = await androidHelper
      .ensureIme(target.serial)
      .catch((error) => {
        log.warn(
          `input method not switched on ${target.serial}: ` +
            (error instanceof Error ? error.message : String(error)),
        );
        return { switched: false, previous: null, blocked: true };
      });
    // A second session on the same phone finds it already switched and displaces nothing, so the
    // first session's answer is what gets handed back at the end.
    if (ime.previous !== null) this.imePrevious.set(target.serial, ime.previous);

    // The logical screen decides the capture: at 1× the picture an agent looks at is the space
    // its taps are expressed in, so nothing has to be rescaled between seeing and acting.
    const metrics = await readDisplayMetrics(target.serial);
    const maxSize = captureLongEdge(metrics);

    // A fresh name per session, because scrcpy's `CleanUp` deletes the jar it was started with a
    // moment *after* the session ends. With one fixed name that deletion can land after the next
    // session has pushed its copy, and `app_process` then starts with no classes (`Aborted`).
    // Measured: with a fixed name, one close-and-reopen in six failed this way.
    const remoteJar = `/data/local/tmp/craft-scrcpy-${Date.now().toString(36)}.jar`;
    // scrcpy's CleanUp deletes this file when a session ends, so it is pushed on every start.
    // Main is Node, not Bun, so the jar is read with `createReadStream` — `Bun.file` is undefined
    // here, and calling it fails the start with a TypeError before scrcpy is ever reached.
    await AdbScrcpyClient.pushServer(
      adb as never,
      Readable.toWeb(createReadStream(jar)) as never,
      remoteJar,
    );

    /**
     * Start the session, giving up the control channel if the ROM will not have one.
     *
     * MIUI without 「USB debugging (Security settings)」 refuses `INJECT_EVENTS` to the scrcpy
     * server, which makes it exit — and with `control=true` that takes the video down with it. The
     * phone then answers "no picture" to a request for "picture and touch", so the second attempt
     * asks for what it can actually give and the pane drives input through the accessibility
     * service instead. Measured on the M2011J18C: control=true → server exits; control=false →
     * frames arrive.
     */
    const startScrcpy = (control: boolean) =>
      AdbScrcpyClient.start(
        adb as never,
        remoteJar,
        new AdbScrcpyOptions3_3_3(
          {
            video: true,
            audio: false,
            control,
            maxSize,
            maxFps: MAX_FPS,
            videoBitRate: VIDEO_BIT_RATE,
          // Keep the panel on while somebody is watching: without this the screen sleeps on its
          // own timer and the stream goes black, which reads as "the pane broke".
          stayAwake: true,
        },
        {},
      ) as never,
    );

    // Decided from a fact, not from a failure: a phone that withholds INJECT_EVENTS from its shell
    // gives the scrcpy server a video socket and then kills it when it builds the controller — so
    // the session starts, the picture plays, and every tap is silently lost. Asked up front, on a
    // key that changes nothing.
    let inputVia: "controller" | "helper" = "controller";
    const canControl = await androidHelper.canInjectEvents(target.serial).catch(() => true);
    if (!canControl) {
      inputVia = "helper";
      log.warn(
        `${target.serial} does not allow injected input (MIUI: 「USB 调试（安全设置）」is off); ` +
          "streaming video and driving input through the accessibility service",
      );
    }

    let scrcpy: Awaited<ReturnType<typeof startScrcpy>>;
    try {
      log.info(`scrcpy start on ${target.serial} (control=${canControl})`);
      scrcpy = await startScrcpy(canControl);
      log.info(`scrcpy started on ${target.serial} (control=${canControl})`);
    } catch (error) {
      // The probe can be wrong (a ROM may grant the shell and still refuse the server), so the
      // failure is still handled: give up the control channel rather than the whole session.
      if (canControl && refusedControl(error)) {
        log.warn(`${target.serial} refused the control channel mid-start; retrying without it`);
        inputVia = "helper";
        scrcpy = await startScrcpy(false);
      } else {
        // Say what the server said: this is the one failure mode whose message is only visible
        // inside the library's exception, and "no picture" alone explains nothing.
        log.error(
          `scrcpy failed on ${target.serial}: ` +
            (error instanceof Error ? error.message : String(error)) +
            ` | output: ${JSON.stringify((error as { output?: unknown } | null)?.output ?? null).slice(0, 400)}`,
        );
        throw error;
      }
    }

    const video = (await (scrcpy.videoStream as never)) as {
      metadata: Promise<{
        width: number;
        height: number;
        codec?: { profile?: number; compatibility?: number; level?: number };
      }>;
      stream: ReadableStream<{
        type: "configuration" | "data";
        data: Uint8Array;
        keyframe?: boolean;
        /** Device presentation time, microseconds. */
        pts?: bigint;
      }>;
    };
    const meta = await video.metadata;
    const codec = codecString(
      meta.codec?.profile,
      meta.codec?.compatibility,
      meta.codec?.level,
    );
    const controller = scrcpy.controller;
    if (!controller && inputVia === "controller") {
      // Only unexpected when a control channel was asked for: then the phone gave a picture and
      // nothing else, and the pane would be silently read-only. When `inputVia` is `helper` the
      // absence is the plan, and input goes through the accessibility service instead.
      throw new Error(
        "scrcpy answered with a video stream but no control channel, which was not asked for.",
      );
    }

    const streamId = `android-${target.serial}-${Date.now().toString(36)}`;
    const reader = video.stream.getReader();

    const session: Session = {
      streamId,
      serial: target.serial,
      model: target.model ?? target.serial,
      // Two sizes, for two jobs: the picture is what the control channel is told about, the
      // logical screen is the space callers send points in.
      width: meta.width,
      height: meta.height,
      logicalWidth: metrics.logicalWidth,
      logicalHeight: metrics.logicalHeight,
      deviceWidth: metrics.width,
      deviceHeight: metrics.height,
      codec,
      clientId: options.clientId,
      controller: controller as never,
      inputVia,
      gesture: null,
      lastTouchedAt: Date.now(),
      lastConfig: null,
      recording: null,
      lastRecording: null,
      recordingTimer: null,
      refreshingSize: false,
      stop: async () => {
        await reader.cancel().catch(() => {});
        await scrcpy.controller?.close().catch(() => {});
      },
    };

    // One driver per phone: the first stream on this serial drives, later ones watch. The
    // exception is an agent taking the phone from a person's pane — the pane is a window somebody
    // opened to watch, not a claim that blocks the work. The person's stream becomes a watcher and
    // its UI locks; when the agent lets go, `release()` hands the pointer back to it.
    this.sessions.set(streamId, session);

    // Say "still here" while the pane is open. The input method hides itself on contact and shows
    // its way out after a minute of silence, so silence here would hand the phone's keyboard back
    // mid-session — and after a crash it would leave one there, which is the trap this avoids.
    this.imeActive.set(target.serial, ime.switched);
    // A pane is watching from this moment: the helper may keep the display on for it.
    await androidHelper.setWatching(target.serial, true).catch(() => false);
    if (!this.observerRunning.has(target.serial)) {
      this.observerRunning.add(target.serial);
      void this.observeByWaiting(target.serial).finally(() => {
        this.observerRunning.delete(target.serial);
      });
    }
    const currentController = this.controllers.get(target.serial);
    const currentHolder = currentController
      ? this.sessions.get(currentController)
      : undefined;
    const personHolds =
      !!currentHolder && !currentHolder.clientId.startsWith("agent:");
    const takesOver = options.clientId.startsWith("agent:") && personHolds;
    if (currentController === undefined || takesOver) {
      this.controllers.set(target.serial, streamId);
      // A pane that is already watching this phone has to learn that an agent (or another
      // viewer) took the pointer from it. The taking stream itself ignores its own broadcast.
      this.notifyControl(target.serial);
    }

    void this.pump(session, reader, options);

    log.info(
      `stream ${streamId} on ${target.serial} (${meta.width}x${meta.height} ${codec}, ` +
        `logical ${metrics.logicalWidth}x${metrics.logicalHeight} @${metrics.density}dpi)`,
    );
    return {
      streamId,
      serial: target.serial,
      model: session.model,
      // The caller's space: the phone's logical screen. The encoded picture (776 rows, not 780)
      // stays inside the session, where the one conversion uses it.
      width: metrics.logicalWidth,
      height: metrics.logicalHeight,
      codec,
      controller: this.controllers.get(target.serial) === streamId,
      inputVia,
      imeSwitched: ime.switched,
      // Told only when a switch was wanted and the ROM refused: on MIUI `ime set` needs the same
      // USB-debugging security switch as injected events, so text falls back to field writes.
      imeBlocked: ime.blocked,
      helperState: await androidHelper.helperState(target.serial).catch(() => "off" as const),
      helperUpgraded:
        helperSync.upgradedFrom !== null && helperSync.version !== null
          ? { from: helperSync.upgradedFrom, to: helperSync.version }
          : null,
      // Who was driving when we joined; `null` when that is us. A watcher's pane shows this as a
      // lock and does not send input at all (the manager would refuse it anyway).
      heldBy:
        this.controllers.get(target.serial) === streamId
          ? null
          : this.controllerFor(target.serial),
      helperReady: androidHelper.isReady(target.serial),
    };
  }

  /** Frame loop. Ends when the reader ends or the device goes away. */
  private async pump(
    session: Session,
    reader: ReadableStreamDefaultReader<{
      type: "configuration" | "data";
      data: Uint8Array;
      keyframe?: boolean;
      pts?: bigint;
    }>,
    options: StartOptions,
  ): Promise<void> {
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        const bytes: Uint8Array = value.data;
        const atMs = Date.now();

        if (value.type === "configuration") {
          // The stream header names a size only once. After a rotation the encoder restarts and
          // the new size exists only in this packet's SPS — read it, or input keeps aiming at
          // the old orientation and a recording keeps the old track size.
          session.lastConfig = new Uint8Array(bytes);
          const track = trackFromConfig(bytes);
          if (track && (track.width !== session.width || track.height !== session.height)) {
            log.info(
              `phone ${session.serial} picture is now ${track.width}x${track.height} ` +
                `(was ${session.width}x${session.height})`,
            );
            session.width = track.width;
            session.height = track.height;
            session.codec = track.codec;
            void this.refreshLogicalSize(session);
          }
        }

        // The recorder sees the packet as it arrived. It is never awaited: a slow disk must not
        // slow the picture the pane and the agent are acting on.
        session.recording?.push({
          type: value.type,
          data: bytes,
          ...(value.keyframe ? { keyframe: true } : {}),
          ...(value.pts !== undefined ? { pts: value.pts } : {}),
          atMs,
        });

        options.onFrame({
          streamId: session.streamId,
          data: Buffer.from(bytes).toString("base64"),
          kind:
            value.type === "configuration"
              ? "config"
              : value.keyframe
                ? "key"
                : "delta",
          width: session.width,
          height: session.height,
          ...(session.logicalWidth > 0 && session.logicalHeight > 0
            ? { logicalWidth: session.logicalWidth, logicalHeight: session.logicalHeight }
            : {}),
          codec: session.codec,
          atMs,
        });
      }
      options.onEnded(session.streamId, "capture-ended");
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      log.warn(`stream ${session.streamId} failed: ${reason}`);
      options.onEnded(session.streamId, reason);
    } finally {
      this.release(session.streamId);
    }
  }

  /**
   * Re-read the spaces that are not in the stream: logical and device pixels.
   *
   * The video size is known from the SPS at once; these two need two adb reads, so they follow
   * asynchronously. Input keeps working in between with the old ratio (a rotation's brief
   * mismatch), then lands in the new one.
   */
  private async refreshLogicalSize(session: Session): Promise<void> {
    if (session.refreshingSize) return;
    session.refreshingSize = true;
    try {
      // A second rotation can land while the two adb reads are in flight; the read then describes
      // an orientation the picture has already left. One more round settles it.
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const picture = `${session.width}x${session.height}`;
        const metrics = await readDisplayMetrics(session.serial);
        session.logicalWidth = metrics.logicalWidth;
        session.logicalHeight = metrics.logicalHeight;
        session.deviceWidth = metrics.width;
        session.deviceHeight = metrics.height;
        if (`${session.width}x${session.height}` === picture) break;
      }
    } catch (error) {
      log.warn(
        `could not re-read ${session.serial}'s display after a resize: ` +
          (error instanceof Error ? error.message : String(error)),
      );
    } finally {
      session.refreshingSize = false;
    }
  }

  /**
   * The logical screen of a capture — the space its callers send points in.
   *
   * A tool keeps `space` between calls to save two adb reads; a rotation makes that cache stale,
   * and this is the cheap fact it compares against to know it is.
   */
  streamSpace(streamId: string): { width: number; height: number } | null {
    const session = this.sessions.get(streamId);
    return session ? { width: session.logicalWidth, height: session.logicalHeight } : null;
  }

  /** Whether this client started the capture — a pane may only touch the stream it opened. */
  ownsStream(streamId: string, clientId: string): boolean {
    return this.sessions.get(streamId)?.clientId === clientId;
  }

  private release(streamId: string): void {
    const session = this.sessions.get(streamId);
    this.sessions.delete(streamId);
    if (!session) return;
    // A recording belongs to the capture: when the capture ends, so does it. Not awaited — the
    // pump's caller has nothing left to do with the phone.
    void this.endRecording(session, "the capture ended");
    if (this.controllers.get(session.serial) !== streamId) return;
    // Hand this phone's pointer to whoever is still watching it, so a closed window does not leave
    // that phone un-drivable until the next start. Another phone's controller is untouched.
    const next = [...this.sessions.values()].find(
      (other) => other.serial === session.serial,
    );
    if (next) this.controllers.set(session.serial, next.streamId);
    else this.controllers.delete(session.serial);
    // The watcher that was just promoted (or nobody, when the last stream left) needs to know:
    // otherwise its pane stays locked and refuses input on a phone that is now free.
    this.notifyControl(session.serial);
  }

  /**
   * Stop watching. `reason` is what a recording on this capture is told; the caller's own stop
   * says "asked", a phone going away says so.
   */
  async stop(streamId: string, reason = "asked"): Promise<void> {
    const session = this.sessions.get(streamId);
    if (!session) return;
    // A recording is bound to this capture: close it before the reader is cancelled, so the last
    // frame that arrived is in the file and the reported length is the recording's own clock.
    await this.endRecording(session, reason);
    await session.stop();
    this.release(streamId);
    // The helper's forward belongs to the device, not to one stream: give it back only when no
    // other stream on this phone is still using it.
    if (
      ![...this.sessions.values()].some(
        (other) => other.serial === session.serial,
      )
    ) {
      const beat = this.heartbeats.get(session.serial);
      if (beat !== undefined) {
        clearTimeout(beat);
        this.heartbeats.delete(session.serial);
      }
      this.observerRunning.delete(session.serial);
      this.imeActive.delete(session.serial);
      this.helperStateOf.delete(session.serial);
      this.screenOf.delete(session.serial);
      this.installedOf.delete(session.serial);
      this.recoveryAt.delete(session.serial);
      // Nobody is watching any more: stop keeping the display awake before anything else, so a
      // lock after this moment behaves like a normal phone's.
      await androidHelper.setWatching(session.serial, false).catch(() => false);
      const previous = this.imePrevious.get(session.serial) ?? null;
      await androidHelper.restoreIme(session.serial, previous);
      this.imePrevious.delete(session.serial);
      await androidHelper.release(session.serial);
    }
    log.info(`stream ${streamId} stopped`);
  }

  /**
   * Record this capture's picture into `dir`.
   *
   * Bound to the capture, not to a pane: an agent with no viewer records the same stream its
   * taps are converted into, so "what I recorded" and "what I was acting on" are one picture.
   * The `ttlMs` deadline is set here rather than by the caller — a recording with no end is the
   * one shape this deliberately has no entrance for.
   */
  async startRecording(
    streamId: string,
    options: { dir: string; ttlMs: number; requestKeyframe?: boolean },
  ): Promise<AndroidStartRecordingResult> {
    const session = this.sessions.get(streamId);
    if (!session) {
      return {
        started: false,
        reason: "no-capture",
        message: "This session has no phone picture open, so there is nothing to record.",
      };
    }
    if (session.recording) {
      return { started: false, reason: "already-recording", recording: session.recording.state() };
    }

    mkdirSync(options.dir, { recursive: true });
    const recording = new AndroidRecorder({
      serial: session.serial,
      dir: options.dir,
      width: session.width,
      height: session.height,
      codec: session.codec,
      ...(session.lastConfig ? { seedConfig: session.lastConfig } : {}),
    });
    session.recording = recording;
    // The last one's answer belongs to its own end; a new recording is not it.
    session.lastRecording = null;
    // A recording is somebody using the phone: the idle sweep must not take the capture away
    // from under it (see `expired`).
    session.lastTouchedAt = Date.now();

    const timer = setTimeout(() => {
      void this.stopRecording(streamId, "deadline");
    }, options.ttlMs);
    timer.unref?.();
    session.recordingTimer = timer;

    // Ask the encoder for a fresh key frame now. scrcpy sends one at least every ten seconds
    // anyway, but a recording shorter than that would otherwise be a file with no picture in it.
    // A watcher asks only when the caller says so (a person pressing record on their own pane is
    // a deliberate start); an agent's watcher must not restart somebody else's encoder.
    const mayAsk = options.requestKeyframe ?? this.controllers.get(session.serial) === streamId;
    if (session.controller && mayAsk) {
      void session.controller.resetVideo().catch((error) => {
        log.warn(
          `could not ask ${session.serial} for a key frame: ` +
            (error instanceof Error ? error.message : String(error)),
        );
      });
    }

    return { started: true, recording: recording.state(), finished: recording.finished() };
  }

  /** End a recording early. The capture stays open; the session keeps working on the phone. */
  async stopRecording(
    streamId: string,
    reason = "asked",
  ): Promise<AndroidFinishedRecording | null> {
    const session = this.sessions.get(streamId);
    if (!session) return null;
    if (session.recording) return await this.endRecording(session, reason);
    // Its deadline may have ended it a moment before this stop arrived. The answer is still
    // owed — "where did it go" is exactly what a button pressed at 9:59 needs.
    const last = session.lastRecording;
    session.lastRecording = null;
    return last;
  }

  /** Close a capture's recording once, whoever asked (a stop, a deadline, the capture ending). */
  private async endRecording(
    session: Session,
    reason: string,
  ): Promise<AndroidFinishedRecording | null> {
    if (session.recordingTimer) {
      clearTimeout(session.recordingTimer);
      session.recordingTimer = null;
    }
    const recording = session.recording;
    if (!recording) return null;
    session.recording = null;
    const finished = await recording.stop(reason);
    session.lastRecording = finished;
    log.info(
      `android recording on ${session.serial} ended (${reason}): ` +
        `${finished?.files.length ?? 0} file(s)`,
    );
    return finished;
  }

  /** Tell the panes which keyboard types on this phone now, without waiting for the next tick. */
  private announceIme(serial: string, active: boolean): void {
    this.imeActive.set(serial, active);
    const screen = this.screenOf.get(serial) ?? { awake: null, locked: null, secure: null };
    this.stateListener?.({
      serial,
      imeActive: active,
      helperState: this.helperStateOf.get(serial) ?? "off",
      screenAwake: screen.awake,
      screenLocked: screen.locked,
      screenSecure: screen.secure,
      helperInstalled: this.installedOf.get(serial) ?? null,
    });
  }

  /**
   * Whether the last batch of input had to paste, clearing the mark as it answers.
   *
   * Read-once on purpose: the notice belongs to the batch that caused it, not to every call after.
   */
  takePasted(streamId: string): boolean {
    const session = this.sessions.get(streamId);
    if (session?.pasted !== true) return false;
    session.pasted = false;
    return true;
  }

  /**
   * Input through the accessibility service, for phones that refuse a controller.
   *
   * A pointer burst becomes one gesture: the pane sends down/move/up, the service can only play a
   * tap or a drag. So the shape is decided at `up` — a press that barely moved is a tap (exact),
   * anything else is a swipe between the two ends (a straight line, which is what a gesture can
   * hold). Text has its own ladder and is left alone.
   */
  private async gestureInput(session: Session, event: AndroidStreamInput): Promise<void> {
    // The service draws in device pixels; the event arrived in logical ones.
    const toDevice = (x: number, y: number) => logicalToDevice(x, y, session);

    if (event.type === "touch") {
      if (event.action === "down") {
        session.gesture = {
          startX: event.x,
          startY: event.y,
          lastX: event.x,
          lastY: event.y,
          startedAt: Date.now(),
        };
        return;
      }
      if (event.action === "move") {
        if (session.gesture) {
          session.gesture.lastX = event.x;
          session.gesture.lastY = event.y;
        }
        return;
      }
      const gesture = session.gesture;
      session.gesture = null;
      if (!gesture) return;
      const dx = gesture.lastX - gesture.startX;
      const dy = gesture.lastY - gesture.startY;
      const travelled = Math.hypot(dx, dy);
      const held = Date.now() - gesture.startedAt;
      if (travelled < 12 && held < 400) {
        const point = toDevice(gesture.startX, gesture.startY);
        await androidHelper.tapAt(session.serial, point.x, point.y);
        return;
      }
      await androidHelper.swipeAcross(
        session.serial,
        toDevice(gesture.startX, gesture.startY),
        toDevice(gesture.lastX, gesture.lastY),
        held,
      );
      return;
    }

    if (event.type === "scroll") {
      // A flick: the service has no wheel, so the scroll becomes a short drag from the middle of
      // the point the viewer is over. Direction and distance are preserved, momentum is not.
      // A flick in device pixels: the logical distance is scaled with the point, so a scroll moves
      // the same fraction of the screen on a phone of any density.
      const distance = Math.max(-240, Math.min(240, -event.vScroll));
      const from = toDevice(event.x, event.y);
      const to = toDevice(event.x, event.y + distance);
      await androidHelper.swipeAcross(session.serial, from, to, 160);
      return;
    }

    if (event.type === "key") {
      if (event.action !== "down") return;
      const name = GLOBAL_KEY[event.keyCode];
      if (name !== undefined) {
        await androidHelper.globalAction(session.serial, name);
        return;
      }
      // The service can dispatch gestures and edit fields, but it cannot synthesize arbitrary key
      // events — that needs INJECT_EVENTS, which is the permission this phone withheld in the first
      // place. Saying so is better than a key that silently does nothing.
      throw new AndroidInputError(
        "refused",
        "This phone does not allow injected key events (USB debugging security settings are off), " +
          "so only back, home and recents are available as keys.",
      );
    }
  }

  /**
   * When to look at a phone again.
   *
   * Two different jobs share this timer, and they want different periods:
   *
   * - **Liveness.** The helper's input method hides itself only while the host keeps talking (60 s
   *   window), so silence must never last that long. That is the floor, not a target.
   * - **State the pane is showing.** Polling is the only way here — the phone has no channel back
   *   to us — but a banner that appears ten seconds after the screen went dark reads as broken.
   *
   * So the period follows the last reading: three seconds while anything is wrong (helper off,
   * screen dark, keyguard up), fifteen while everything is fine. The idle case costs a quarter of
   * the traffic and a still phone is not worth watching closely.
   */
  private scheduleObservation(serial: string, delayMs: number): void {
    const handle = setTimeout(() => {
      this.heartbeats.delete(serial);
      void this.observePhone(serial)
        .catch(() => {})
        .finally(() => {
          if (!this.observerWanted(serial)) return;
          // The helper can come back (`ensure` repairs it); when it does, waiting is better than
          // timing again, so the next step is a waiter rather than a shorter timer.
          if ((this.helperStateOf.get(serial) ?? "off") === "ready") {
            if (!this.observerRunning.has(serial)) {
              this.observerRunning.add(serial);
              void this.observeByWaiting(serial).finally(() => {
                this.observerRunning.delete(serial);
              });
            }
            return;
          }
          this.scheduleObservation(serial, this.observerPeriod(serial));
        });
    }, delayMs);
    this.heartbeats.set(serial, handle);
  }

  /**
   * Follow the phone by waiting on it, not by waking up on a timer.
   *
   * The helper bumps a version when its own broadcasts fire (input method, screen, keyguard), so a
   * held request answers within milliseconds of the change — the pane's badge no longer lags behind
   * a switch the person just made on the phone. A quiet phone costs one request per window.
   *
   * Falls back to the timer when the helper is older than `/state`, or when the route disappears
   * (a phone whose helper is off cannot be waited on at all).
   */
  private async observeByWaiting(serial: string): Promise<void> {
    let since = 0;
    while (this.observerWanted(serial)) {
      const state = await androidHelper.waitForState(serial, since, 15_000).catch(() => null);
      if (state === null) {
        // No `/state` here: the old cadence still works, it is just less prompt.
        if (this.observerWanted(serial)) this.scheduleObservation(serial, 1_000);
        return;
      }
      const changed = state.version !== since;
      since = state.version;
      if (changed) {
        await this.observePhone(serial).catch(() => {});
        continue;
      }
      // The window closed with nothing new: one liveness step, then wait again.
      await androidHelper.heartbeat(serial).catch(() => false);
      const alive = await androidHelper.helperState(serial).catch(() => "off" as const);
      const screen = { awake: state.screenAwake, locked: state.screenLocked, secure: state.screenSecure };
      const active = state.imeSelected;
      const previousScreen = this.screenOf.get(serial);
      const changedNow =
        this.helperStateOf.get(serial) !== alive ||
        this.imeActive.get(serial) !== active ||
        previousScreen === undefined ||
        previousScreen.awake !== screen.awake ||
        previousScreen.locked !== screen.locked;
      if (changedNow) await this.observePhone(serial).catch(() => {});
    }
    this.heartbeats.delete(serial);
  }

  /** Still any stream open on this phone? */
  private observerWanted(serial: string): boolean {
    return [...this.sessions.values()].some((session) => session.serial === serial);
  }

  /** Three seconds while the pane has something to explain, fifteen when it does not. */
  private observerPeriod(serial: string): number {
    const screen = this.screenOf.get(serial);
    const unhappy =
      (this.helperStateOf.get(serial) ?? "off") !== "ready" ||
      screen?.awake === false ||
      screen?.locked === true;
    return unhappy ? 3_000 : 15_000;
  }

  /**
   * Look at the phone once and say what changed.
   *
   * Two things come out of one tick: the ping that keeps Craft's input method out of the way, and
   * the active input method itself. The second is not decoration — a person can pick the phone up
   * and switch keyboards mid-session, and a pane that kept saying "Craft 输入法" after that would
   * be describing a state that ended. Ten seconds is the resolution; a phone that changes faster
   * than that is being driven by hand, and the badge catches up on the next tick.
   */
  private async observePhone(serial: string): Promise<void> {
    let state = await androidHelper.helperState(serial).catch(() => "off" as const);

    // Gone is not the same as finished. Turning the accessibility service off and on restarts the
    // helper and wipes the token it was handed, so a session that only noticed would stay dead
    // until the pane was reopened. Setting it up again is bounded to once a minute: it installs,
    // re-enables and re-pushes a token, which is not something to do on every tick.
    if (state !== "ready") {
      const lastAttempt = this.recoveryAt.get(serial) ?? 0;
      if (Date.now() - lastAttempt > 60_000) {
        this.recoveryAt.set(serial, Date.now());
        androidHelper.markLost(serial);
        await androidHelper.ensure(serial).catch((error) => {
          log.warn(
            `helper recovery on ${serial} failed: ` +
              (error instanceof Error ? error.message : String(error)),
          );
        });
        state = await androidHelper.helperState(serial).catch(() => "off" as const);
      }
    }

    const active = await androidHelper.imeSelected(serial).catch(() => null);
    let screen = await androidHelper.screenState(serial).catch(() => null);
    // A locked phone with no credential has nothing to protect: clearing it is what the person
    // would do by hand, and it unblocks input nobody had to be asked about. A secure lock is left
    // alone — that decision is theirs, not a convenience we may take.
    if (screen?.locked === true && screen.secure === false) {
      await androidHelper.dismissSwipeKeyguard(serial).catch(() => false);
      screen = await androidHelper.screenState(serial).catch(() => screen);
    }
    const installed = await androidHelper.isInstalled(serial).catch(() => null);

    const previous = this.screenOf.get(serial);
    const changedHelper = this.helperStateOf.get(serial) !== state;
    const changedIme = active !== null && this.imeActive.get(serial) !== active;
    const changedScreen =
      screen !== null &&
      (previous === undefined ||
        previous.awake !== screen.awake ||
        previous.locked !== screen.locked ||
        previous.secure !== screen.secure);
    const changedInstalled = this.installedOf.get(serial) !== installed;

    if (!changedHelper && !changedIme && !changedScreen && !changedInstalled) return;
    if (active !== null) this.imeActive.set(serial, active);
    this.helperStateOf.set(serial, state);
    if (screen !== null) this.screenOf.set(serial, screen);
    this.installedOf.set(serial, installed);
    this.stateListener?.({
      serial,
      imeActive: active ?? this.imeActive.get(serial) ?? false,
      helperState: state,
      screenAwake: screen?.awake ?? previous?.awake ?? null,
      screenLocked: screen?.locked ?? previous?.locked ?? null,
      screenSecure: screen?.secure ?? previous?.secure ?? null,
      helperInstalled: installed,
    });
    log.info(
      `phone ${serial}: keyboard ${active ? "craft" : "system"}, helper ${state}, ` +
        `screen ${screen === null ? "unknown" : screen.awake ? "on" : "off"}` +
        `${screen?.locked === true ? " (locked)" : ""}`,
    );
  }

  /**
   * One input event.
   *
   * Coordinates arrive as device pixels of the session's own frame, and the session's dimensions
   * are what scrcpy scales them by — a viewer never has to know how the video was resized.
   *
   * Down/move/up go out as they arrive, which is the point of the control channel over
   * `adb shell input`: `input` has no pointer stream, so a drag could only be replayed after the
   * finger lifted, and the list would never follow it.
   *
   * The wrapper is also where a recording's sidecar sees input: one hook covers a person's pane
   * and an agent, because both arrive here.
   */
  async input(streamId: string, event: AndroidStreamInput): Promise<void> {
    const session = this.sessions.get(streamId);
    const gesture = session?.gesture ? { ...session.gesture } : null;
    await this.sendInput(streamId, event);
    const after = this.sessions.get(streamId) ?? session;
    if (after?.recording) this.noteInput(after, event, gesture);
  }

  /** The send itself, without the recording's bookkeeping. */
  private async sendInput(streamId: string, event: AndroidStreamInput): Promise<void> {
    const session = this.sessions.get(streamId);
    if (!session) throw new Error(`No such stream: ${streamId}`);
    if (this.controllers.get(session.serial) !== streamId) {
      throw new Error(
        "Another session is driving this phone. Close it, or ask for control there.",
      );
    }
    session.lastTouchedAt = Date.now();
    const { controller } = session;
    if (controller === null) {
      // Cannot be reached with `inputVia: "controller"` (`start` refuses that combination), and the
      // helper path returned above — but naming the type beats a null dereference in a callback.
      throw new Error("This stream takes input through the accessibility service, not the pointer.");
    }
    const channel = controller;

    // Everything below this line talks to the control channel, and on a phone that refuses one
    // there is nothing to talk to — so the answer to "how does input travel" comes first, not after
    // the first `controller.injectTouch` has already thrown.
    if (session.inputVia === "helper" && event.type !== "text") {
      await this.gestureInput(session, event);
      return;
    }

    // The one conversion in the system: every caller speaks the logical screen, the control
    // channel speaks the picture the encoder produced. It lives here so neither a viewer nor a
    // tool has to know that 780 rows arrived as 776.
    const toPicture = (x: number, y: number) => logicalToPicture(x, y, session);

    if (event.type === "touch") {
      if (event.action === "down") {
        session.gesture = {
          startX: event.x,
          startY: event.y,
          lastX: event.x,
          lastY: event.y,
          startedAt: Date.now(),
        };
      } else if (session.gesture) {
        session.gesture.lastX = event.x;
        session.gesture.lastY = event.y;
      }
      await channel.injectTouch({
        action:
          event.action === "down"
            ? AndroidMotionEventAction.Down
            : event.action === "up"
              ? AndroidMotionEventAction.Up
              : AndroidMotionEventAction.Move,
        pointerId: -2n, // Finger
        pointerX: toPicture(event.x, event.y).x,
        pointerY: toPicture(event.x, event.y).y,
        videoWidth: session.width,
        videoHeight: session.height,
        pressure: event.pressure ?? (event.action === "up" ? 0 : 1),
        buttons: 0,
      } as never);
      if (event.action === "up") session.gesture = null;
      return;
    }

    if (event.type === "scroll") {
      await channel.injectScroll({
        pointerX: toPicture(event.x, event.y).x,
        pointerY: toPicture(event.x, event.y).y,
        videoWidth: session.width,
        videoHeight: session.height,
        // scrcpy takes fractions of the screen, not pixel deltas.
        scrollX: Math.max(-1, Math.min(1, event.hScroll / session.width)),
        scrollY: Math.max(-1, Math.min(1, event.vScroll / session.height)),
      } as never);
      return;
    }

    if (event.type === "key") {
      await channel.injectKeyCode({
        action:
          event.action === "down"
            ? AndroidKeyEventAction.Down
            : AndroidKeyEventAction.Up,
        keyCode: event.keyCode as never,
        repeat: 0,
        metaState: AndroidKeyEventMeta.None,
      } as never);
      return;
    }

    // ASCII travels as keystrokes, which is what makes typing feel like typing. Anything else has
    // to be written by the field's own node action: `injectText` maps characters through
    // KeyCharacterMap, so Chinese cannot travel that way at all.
    if (/^[\x20-\x7E]*$/.test(event.text) && session.inputVia === "controller") {
      await channel.injectText(event.text);
      return;
    }

    // The input method first: it commits through the field's own `InputConnection`, so it works
    // where an accessibility action does not, and it never needed the tree.
    if (await androidHelper.imeCommit(session.serial, event.text)) {
      return;
    }

    // Not selected — the person may have taken the phone back. Taking it again is visible (the
    // notification and the pane badge both say so) and reversible with one tap, where the paste
    // below spends something they cannot get back. So the keyboard is reclaimed before the
    // clipboard is touched.
    if (!(await androidHelper.imeSelected(session.serial).catch(() => true))) {
      const reclaimed = await androidHelper
        .ensureIme(session.serial)
        .catch(() => ({ switched: false, previous: null }));
      if (reclaimed.previous !== null) {
        // What it displaced is what belongs back on the way out — the person's newest choice.
        this.imePrevious.set(session.serial, reclaimed.previous);
      }
      if (reclaimed.switched) {
        this.announceIme(session.serial, true);
        if (await androidHelper.imeCommit(session.serial, event.text)) {
          return;
        }
      }
    }

    try {
      await androidHelper.typeText(session.serial, event.text);
      return;
    } catch (error) {
      // An input-method window in front is not a dead end: BACK clears it, and the write is worth
      // one more attempt before anyone is asked to pick up the phone. What is deliberately not
      // done is pressing 「允许 / 同意」 on that dialog — consent is not ours to give.
      if (error instanceof AndroidInputError && error.refusal === "ime-window") {
        const cleared = await androidHelper.dismissImeWindow(session.serial).catch(() => false);
        if (cleared) {
          try {
            await androidHelper.typeText(session.serial, event.text);
            return;
          } catch {
            // fall through to the refusal the phone gave: cleared window, still refused
          }
        }
      }
      // A field that refuses `ACTION_SET_TEXT` — Chrome's address bar is the measured case — still
      // accepts a real paste, because that is the view's own clipboard handling rather than an
      // accessibility action. Measured on the Huawei: the same Chinese the field refuses to have
      // written into it arrives through clipboard + Ctrl+V, code points intact.
      if (!(error instanceof AndroidInputError) || error.refusal !== "field-refuses") {
        throw error;
      }
      await pasteInto(session.serial, channel, event.text);
      // Recorded on the session, not returned: `input` answers one event at a time and the caller
      // is a loop over them. The handler reads this once the batch is done.
      session.pasted = true;
    }
  }

  /**
   * Add one input to the recording's sidecar, in the terms a person reading it would use.
   *
   * A drag becomes a swipe and a press becomes a tap — the finger's individual moves are how the
   * stream is driven, not what somebody meant to do. Text keeps its length and not its characters:
   * a phone field cannot be asked whether it is a password the way a page input can.
   */
  private noteInput(
    session: Session,
    event: AndroidStreamInput,
    gesture: Gesture | null,
  ): void {
    const recording = session.recording;
    if (!recording) return;

    if (event.type === "touch") {
      if (event.action !== "up" || !gesture) return;
      const dx = gesture.lastX - gesture.startX;
      const dy = gesture.lastY - gesture.startY;
      if (Math.hypot(dx, dy) < 8) {
        recording.noteEvent({
          type: "tap",
          x: Math.round(gesture.startX),
          y: Math.round(gesture.startY),
        });
      } else {
        recording.noteEvent({
          type: "swipe",
          from: { x: Math.round(gesture.startX), y: Math.round(gesture.startY) },
          to: { x: Math.round(gesture.lastX), y: Math.round(gesture.lastY) },
          durationMs: Math.max(0, Date.now() - gesture.startedAt),
        });
      }
      return;
    }

    if (event.type === "scroll") {
      recording.noteEvent({
        type: "scroll",
        x: Math.round(event.x),
        y: Math.round(event.y),
        dx: event.hScroll,
        dy: event.vScroll,
      });
      return;
    }

    if (event.type === "key") {
      // One line per key, not one per down/up pair.
      if (event.action !== "down") return;
      const name = Object.entries(KEY).find(([, code]) => code === event.keyCode)?.[0];
      recording.noteEvent({ type: "key", key: (name ?? String(event.keyCode)).toLowerCase() });
      return;
    }

    recording.noteEvent({ type: "type", chars: event.text.length });
  }

  /** A named hardware key, for the pane's toolbar buttons. */
  async pressKey(streamId: string, key: AndroidManualKey): Promise<void> {
    const code = KEY[key.toUpperCase() as keyof typeof KEY];
    await this.input(streamId, { type: "key", action: "down", keyCode: code });
    await this.input(streamId, { type: "key", action: "up", keyCode: code });
  }

  /** Give every session back. Called when the app is quitting or the feature is switched off. */
  async stopAll(): Promise<void> {
    await this.stopDeviceWatcher();
    for (const streamId of [...this.sessions.keys()]) {
      await this.stop(streamId).catch(() => {});
    }
    for (const beat of this.heartbeats.values()) clearTimeout(beat);
    this.heartbeats.clear();
    // `stop` releases the helper only for serials that still had a stream; a session that only
    // ran `snapshot` ensured it without opening one. Nothing we created should outlive us.
    await androidHelper.releaseAll();
  }

  /**
   * Stop agent captures that were left behind.
   *
   * Only `agent:` streams are swept: a person watching the pane is not idle just because they are
   * not touching it, and their lease is their window. This is what keeps a finished conversation
   * from holding the controller against the next one.
   */
  private sweepExpiredAgents(): void {
    for (const session of [...this.sessions.values()]) {
      if (
        session.clientId.startsWith("agent:") &&
        this.expired(session.streamId)
      ) {
        void this.stop(session.streamId);
      }
    }
  }

  /**
   * Drop the helper forward for phones no capture is using.
   *
   * The feature switch ends agent access, but a person may still have the pane open; only the
   * serials with no stream are ours to release here.
   */
  async releaseIdleHelpers(): Promise<void> {
    const busy = new Set(
      [...this.sessions.values()].map((session) => session.serial),
    );
    for (const serial of androidHelper.activeSerials()) {
      if (!busy.has(serial)) await androidHelper.release(serial);
    }
  }

  /** Whether a lease has gone quiet and should be surrendered. */
  expired(streamId: string): boolean {
    const session = this.sessions.get(streamId);
    // A recording is work being done on the phone even when nothing is tapped: it must not be
    // swept out from under, or a five-minute recording dies when a second conversation opens.
    return Boolean(session) && !session!.recording && Date.now() - session!.lastTouchedAt > LEASE_MS;
  }
}

export const androidPaneManager = new AndroidPaneManager();
