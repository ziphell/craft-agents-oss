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

import { createReadStream, existsSync } from "fs";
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
import { mainLog } from "./logger";
import { androidHelper } from "./android-helper";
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

function captureLongEdge(metrics: DisplayMetrics): number {
  const target =
    Math.max(metrics.logicalWidth, metrics.logicalHeight) * CAPTURE_SCALE;
  return Math.max(MIN_CAPTURE, Math.min(MAX_CAPTURE, Math.round(target)));
}

/** Android key codes we send. Literals, not enum members, so the names stay documented here. */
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
  codec: string;
  /** Who asked for it: `agent:<sessionId>`, or the viewer client's id. */
  clientId: string;
  /** Held only to close the control channel; input does not go through it — see `input()`. */
  controller: ScrcpyControlMessageWriter;
  /** A pointer gesture in progress. Kept so `up` can carry the last point the viewer saw. */
  gesture: Gesture | null;
  stop: () => Promise<void>;
  lastTouchedAt: number;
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

function codecString(
  profile: number | undefined,
  compatibility: number | undefined,
  level: number | undefined,
): string {
  if (
    typeof profile !== "number" ||
    typeof compatibility !== "number" ||
    typeof level !== "number"
  ) {
    return "avc1.42C020";
  }
  return (
    "avc1." +
    [profile, compatibility, level]
      .map((value) => (value | 0).toString(16).padStart(2, "0").toUpperCase())
      .join("")
  );
}

export class AndroidPaneManager {
  private readonly sessions = new Map<string, Session>();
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
        }
      }
      details.push({
        ...device,
        androidVersion,
        helperInstalled,
        helperServiceEnabled,
        helperVersion,
        helperLatestVersion,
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
  async setupHelper(serial: string): Promise<AndroidHelperSetupResult> {
    return androidHelper.setup(serial);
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
      if (!usable.has(session.serial)) void this.stop(streamId).catch(() => {});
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
    await androidHelper.ensure(target.serial).catch((error) => {
      log.warn(
        `accessibility helper unavailable on ${target.serial}: ` +
          (error instanceof Error ? error.message : String(error)),
      );
    });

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

    const scrcpy = await AdbScrcpyClient.start(
      adb as never,
      remoteJar,
      new AdbScrcpyOptions3_3_3(
        {
          video: true,
          audio: false,
          control: true,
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
      }>;
    };
    const meta = await video.metadata;
    const codec = codecString(
      meta.codec?.profile,
      meta.codec?.compatibility,
      meta.codec?.level,
    );
    const controller = scrcpy.controller;
    if (!controller) {
      throw new Error(
        "scrcpy started without a control channel, so the pane would be read-only.",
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
      codec,
      clientId: options.clientId,
      controller: controller as never,
      gesture: null,
      lastTouchedAt: Date.now(),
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
    }>,
    options: StartOptions,
  ): Promise<void> {
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        const bytes: Uint8Array = value.data;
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
          codec: session.codec,
          atMs: Date.now(),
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

  private release(streamId: string): void {
    const session = this.sessions.get(streamId);
    this.sessions.delete(streamId);
    if (!session) return;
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

  async stop(streamId: string): Promise<void> {
    const session = this.sessions.get(streamId);
    if (!session) return;
    await session.stop();
    this.release(streamId);
    // The helper's forward belongs to the device, not to one stream: give it back only when no
    // other stream on this phone is still using it.
    if (
      ![...this.sessions.values()].some(
        (other) => other.serial === session.serial,
      )
    ) {
      await androidHelper.release(session.serial);
    }
    log.info(`stream ${streamId} stopped`);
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
   */
  async input(streamId: string, event: AndroidStreamInput): Promise<void> {
    const session = this.sessions.get(streamId);
    if (!session) throw new Error(`No such stream: ${streamId}`);
    if (this.controllers.get(session.serial) !== streamId) {
      throw new Error(
        "Another session is driving this phone. Close it, or ask for control there.",
      );
    }
    session.lastTouchedAt = Date.now();
    const { controller } = session;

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
      await controller.injectTouch({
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
      await controller.injectScroll({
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
      await controller.injectKeyCode({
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
    if (/^[\x20-\x7E]*$/.test(event.text)) {
      await controller.injectText(event.text);
      return;
    }
    await androidHelper.typeText(session.serial, event.text);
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
    return Boolean(session) && Date.now() - session!.lastTouchedAt > LEASE_MS;
  }
}

export const androidPaneManager = new AndroidPaneManager();
