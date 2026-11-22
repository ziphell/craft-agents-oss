/**
 * The accessibility helper — the only path for text that is not ASCII.
 *
 * scrcpy's control channel maps characters through `KeyCharacterMap`, so `injectText` can only
 * type ASCII. Chinese has to be written into the focused field by the field's own node action,
 * which is what the helper APK does (`ACTION_SET_TEXT`). Measured on the Huawei: the text lands,
 * code points intact.
 *
 * Everything here is setup the phone needs before that call works — and every step of it was a
 * trap at least once:
 *
 * - the service has to be **enabled**, which on this ROM `settings put secure` can do (MIUI
 *   strips that permission from the shell user; Huawei does not);
 * - the token has to be broadcast to a **named component**, because a manifest receiver does not
 *   receive an implicit broadcast on Android 8+;
 * - the helper listens on the device's loopback, so it needs an `adb forward` to be reachable;
 * - and none of it helps while the screen is asleep or the phone is in mistouch prevention —
 *   those swallow injections without an error, which is why `ensure()` reports them separately.
 */

import { join } from "node:path";
import { existsSync, readFileSync, statSync } from "node:fs";
import { randomBytes } from "node:crypto";
import type {
  AndroidHelperSetupResult,
  AndroidHelperState,
  AndroidInputRefusal,
} from "@craft-agent/shared/protocol";
import { mainLog } from "./logger";
import { adbExec, adbShell } from "./android-adb";

/**
 * A refused write, with the case attached.
 *
 * Two readers want it differently: a person needs their own language and a next step, a model
 * wants the English account. Carrying both here keeps the classification in the one place that
 * knows how to tell them apart (`describeFailure` asked the phone, after all).
 */
export class AndroidInputError extends Error {
  constructor(
    readonly refusal: AndroidInputRefusal,
    message: string,
  ) {
    super(message);
    this.name = "AndroidInputError";
  }
}

const PACKAGE = "com.craftagent.helper";
const SERVICE = `${PACKAGE}/${PACKAGE}.CraftAccessibilityService`;
const RECEIVER = `${PACKAGE}/.TokenReceiver`;
/**
 * What a helper can do, from what it says about itself.
 *
 * Exported because it is the whole compatibility rule and it is worth a test: a different protocol
 * number is not a refusal, a missing feature is. A helper older than the feature list answers
 * nothing there, so its protocol decides — everything up to token authentication had the tree,
 * gestures, field writes and the clipboard; only the input method came later.
 */
export function helperFeatures(ping: HelperPing): Set<HelperFeature> {
  const advertised = Array.isArray(ping.features) ? ping.features : null;
  if (advertised !== null) {
    // Checked against the known names. A type predicate that only asks `typeof === "string"` tells
    // the compiler every string is a feature, and an unknown name then travels as one — a test
    // caught exactly that (`features: ["something-added-later"]` came through as usable).
    return new Set(
      advertised.filter(
        (name): name is HelperFeature =>
          typeof name === "string" && (KNOWN_FEATURES as readonly string[]).includes(name),
      ),
    );
  }
  const protocol = Number(ping.protocol_version);
  const legacy: HelperFeature[] = ["snapshot", "gestures", "type", "clipboard"];
  return new Set(Number.isFinite(protocol) && protocol >= 2 ? legacy : []);
}

/** The parts of `/ping` this build reads; anything else is a newer helper's business. */
export interface HelperPing {
  success?: boolean;
  authenticated?: boolean;
  protocol_version?: number;
  version_code?: number;
  version_name?: string;
  /** Absent on helpers older than the feature list — `featuresOf` falls back to the protocol. */
  features?: unknown;
  /** Absent on helpers older than version 14. */
  screen_awake?: boolean;
  screen_locked?: boolean;
  /** Whether the keyguard needs a credential. Absent before version 23. */
  screen_secure?: boolean;
}

/**
 * What an install or upgrade did, so the pane can say it happened.
 *
 * `upgradedFrom` is `null` when nothing changed — an older phone copy, a newer one kept, or an
 * install that did not take. `version` is the name of what is on the phone now.
 */
interface HelperSync {
  upgradedFrom: number | null;
  version: string | null;
}


/** Line separator for joining command output; spelled once so an escape cannot go missing. */
const NEWLINE = String.fromCharCode(10);
const IME_SERVICE = "CraftImeService";

/**
 * Where a copy the person may have to install by hand lives.
 *
 * The version is in the name on purpose. A fixed `craft-helper.apk` cannot answer "is this the
 * one the app is talking about?" — measured: a v12 file sat in Downloads while the phone ran v28,
 * and tapping it fails with a downgrade refusal that reads as "the helper is broken". A named
 * file also means we never overwrite something the person put there.
 */
function installerPath(): string {
  const version = resolveHelperManifest()?.version_name;
  const stamp = version ? `-${version}` : "";
  return `/sdcard/Download/craft-helper${stamp}.apk`;
}

/** Whether the phone's helper is older than the one this build ships. */
const IME_ID = `${PACKAGE}/.${IME_SERVICE}`;
const TOKEN_ACTION = `${PACKAGE}.SET_TOKEN`;
const DEVICE_PORT = 18888;
const TOKEN_HEADER = "X-Craft-Helper-Token";
/** The helper is only ever spoken to over loopback, through a forward. */
const FIRST_LOCAL_PORT = 28888;
/** The helper protocol this build speaks. `/ping` reports the phone's; a mismatch is a mismatch. */
/**
 * The protocol this build speaks, and the helper's `PROTOCOL_VERSION` must equal it.
 *
 * Bumping one side alone is the failure this constant invites: the phone answers, the host refuses
 * every call, and nothing about the picture says why. `build:validate` compares the two files, so a
 * half-bump fails the build instead of the person (measured: v11 shipped as 3 while this said 2).
 */
const HELPER_PROTOCOL = 3;

/**
 * What this build asks the helper to do, by name.
 *
 * Compared against what the phone advertises in `/ping`, never against a version number: a bump
 * that added the input method used to take Chinese away from everyone whose phone ran an older
 * helper, because one number stood for every feature (用户报告). An older helper simply lacks
 * `ime` here, and the host uses the next tier down.
 */
export type HelperFeature = "snapshot" | "gestures" | "type" | "clipboard" | "ime";

/** Every feature this build knows how to use; anything else a phone advertises is ignored. */
const KNOWN_FEATURES: readonly HelperFeature[] = [
  "snapshot",
  "gestures",
  "type",
  "clipboard",
  "ime",
];

/** Features without which text cannot be typed at all — the rest degrade one tier at a time. */
const TEXT_FEATURES: readonly HelperFeature[] = ["type"];

interface HelperManifest {
  version_code?: number;
  version_name?: string;
}

/**
 * Where the bundled helper APK lives.
 *
 * Shipped the same way `scrcpy-server` is: an extra resource next to the app, or the built copy
 * in `dist/resources` when running from source. A missing APK is a normal state to report.
 */
function resolveHelperApk(): string | null {
  const candidates = [
    process.resourcesPath
      ? join(process.resourcesPath, "accessibility-helper.apk")
      : null,
    join(__dirname, "resources", "accessibility-helper.apk"),
    join(__dirname, "../resources", "accessibility-helper.apk"),
  ].filter((candidate): candidate is string => Boolean(candidate));
  return candidates.find((path) => existsSync(path)) ?? null;
}

/**
 * The version stamp shipped beside the APK.
 *
 * `bun run android:helper:build` writes it together with the artifact, so the two cannot disagree
 * without the build being wrong. Reading it is what lets an old copy on a phone be recognised.
 */
function resolveHelperManifest(): HelperManifest | null {
  const candidates = [
    process.resourcesPath
      ? join(process.resourcesPath, "accessibility-helper.json")
      : null,
    join(__dirname, "resources", "accessibility-helper.json"),
    join(__dirname, "../resources", "accessibility-helper.json"),
  ].filter((candidate): candidate is string => Boolean(candidate));
  const path = candidates.find((candidate) => existsSync(candidate));
  if (!path) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as HelperManifest;
  } catch {
    return null;
  }
}

export interface HelperStatus {
  /** The APK is installed and its service is bound. */
  ready: boolean;
  /** Why it is not ready, in words a person can act on. */
  reason?: string;
  /** True when text can be written right now. */
  writable: boolean;
}

/** A read-only look at one phone's helper — what the settings check shows, nothing more. */
export interface HelperInspection {
  installed: boolean;
  serviceEnabled: boolean;
  /** The helper's versionCode on the phone, or `null` when it has none. */
  versionCode: number | null;
  /** The versionCode this build ships, or `null` when it ships none. */
  latestVersionCode: number | null;
}

export class AndroidHelper {
  /** One token per app run: the helper only answers the process that pushed it. */
  private readonly token = randomBytes(8).toString("hex");
  private readonly ports = new Map<string, number>();
  private readonly ready = new Set<string>();

  private nextPort = FIRST_LOCAL_PORT;

  isReady(serial: string): boolean {
    return this.ready.has(serial);
  }

  /**
   * What the settings page's device check shows: is the helper installed, is its service enabled,
   * and is the copy on the phone the one this build ships.
   *
   * Read-only — unlike `ensure()`, nothing here installs, enables or forwards, so a person
   * checking the phone before handing it over is shown the truth without the phone being touched.
   * A phone where the service is off still auto-enables on first use (unless the ROM withholds
   * that from the shell user, MIUI-style); the check is where that expectation is set.
   */
  async inspect(serial: string): Promise<HelperInspection> {
    const [pkg, services] = await Promise.all([
      adbShell(serial, `dumpsys package ${PACKAGE}`).catch(() => ""),
      adbShell(
        serial,
        "settings get secure enabled_accessibility_services",
      ).catch(() => ""),
    ]);
    const match = pkg.match(/versionCode=(\d+)/);
    return {
      installed: match !== null,
      serviceEnabled: services.split(":").includes(SERVICE),
      versionCode: match ? Number.parseInt(match[1]!, 10) : null,
      latestVersionCode: resolveHelperManifest()?.version_code ?? null,
    };
  }

  /** The local port forwarding to this device's helper, if one was set up. */
  portFor(serial: string): number | null {
    return this.ports.get(serial) ?? null;
  }

  /**
   * Make the helper usable for this device: enable the service, forward its port, hand it the
   * token, and wait until it answers as authenticated.
   *
   * Throws with a sentence a person can act on — the pane keeps working without it (video, touch
   * and keys do not need the helper), so the caller decides whether that is fatal. Only text is.
   */
  async ensure(serial: string): Promise<HelperSync> {
    // "Ready" is not "up to date". The app can be updated while a helper from an older build sits
    // on the phone, and the early return used to mean that copy was never compared again inside the
    // life of this process. One `dumpsys` per attach is what keeps the comparison happening.
    if (this.ready.has(serial)) {
      const stale = await this.needsUpgrade(serial);
      if (stale === false) return { upgradedFrom: null, version: null };
      this.markLost(serial);
    }

    const sync = await this.syncApp(serial);
    await this.enableService(serial);

    let port = this.ports.get(serial);
    if (port === undefined) {
      port = this.nextPort++;
      this.ports.set(serial, port);
      await adbExec([
        "-s",
        serial,
        "forward",
        `tcp:${port}`,
        `tcp:${DEVICE_PORT}`,
      ]);
    }

    // The service needs a moment to bind after being enabled; a refused ping here is expected.
    let answered = false;
    for (let attempt = 0; attempt < 20 && !answered; attempt++) {
      answered = await this.ping(port);
      if (!answered) await new Promise((resolve) => setTimeout(resolve, 250));
    }
    if (!answered) {
      throw new Error(
        "The accessibility helper did not answer. Turn its service on in 设置 → 无障碍 " +
          "(「Craft Helper」), then run helper again (or reopen the phone pane).",
      );
    }

    await adbShell(
      serial,
      `am broadcast -n ${RECEIVER} -a ${TOKEN_ACTION} --es token ${this.token}`,
    );
    const status = await this.readPing(port);
    const protocol = Number(status?.protocol_version);
    if (Number.isFinite(protocol) && protocol !== HELPER_PROTOCOL) {
      // Not a refusal: this build asks for features, so a different number is only a hint about
      // which side is older. Logged so the question can be answered later without a reinstall.
      mainLog.info(
        `android helper on ${serial} speaks protocol ${protocol}, this build ${HELPER_PROTOCOL}; ` +
          `continuing with the features it advertises`,
      );
    }
    if (status !== null) {
      const features = this.featuresOf(status);
      const missing = TEXT_FEATURES.filter((feature) => !features.has(feature));
      if (missing.length > 0) {
        throw new Error(
          `The accessibility helper on this phone is too old to type: it lacks ${missing.join(", ")}. ` +
            "Updating it is enough — no other setting is involved.",
        );
      }
    }
    if (!status?.authenticated) {
      throw new Error(
        "The accessibility helper answered but did not accept the session token, so it will not " +
          "accept input. Reinstall the helper (the receiver must accept DUMP-guarded broadcasts).",
      );
    }

    this.ready.add(serial);
    mainLog.info(`android helper ready on ${serial} (port ${port})`);
    return sync;
  }

  /**
   * Forget what we knew about this phone's helper, so the next `ensure` runs again.
   *
   * A person can switch the accessibility service off and on mid-session, which restarts the
   * helper process and wipes the in-memory session token — after which every request is a 401 and
   * `ready` is a lie. Clearing it is what makes recovery possible at all: `ensure` returns early
   * while that flag stands.
   */
  markLost(serial: string): void {
    if (!this.ready.delete(serial)) return;
    mainLog.warn(`android helper on ${serial} stopped answering; it will be set up again`);
  }

  /**
   * The accessibility tree, exactly as the phone dumped it.
   *
   * This is the cheap way to look: a node list costs a fraction of a picture, and it is what an
   * action can be aimed with. Parsing lives with the caller — the helper's job is to answer.
   */
  async snapshotXml(serial: string): Promise<string> {
    const port = this.ports.get(serial);
    if (!this.ready.has(serial) || port === undefined) {
      throw new Error(
        "The accessibility helper is not ready, so the screen cannot be read.",
      );
    }
    const response = await fetch(`http://127.0.0.1:${port}/snapshot`, {
      headers: { [TOKEN_HEADER]: this.token },
      signal: AbortSignal.timeout(8_000),
    });
    const answer = (await response.json().catch(() => null)) as {
      success?: boolean;
      xml?: string;
      error?: string;
    } | null;
    if (!answer?.success || typeof answer.xml !== "string") {
      throw new Error(
        answer?.error ?? "The accessibility helper returned no tree.",
      );
    }
    return answer.xml;
  }

  /**
   * Make Craft's input method the phone's active one, remembering what it displaced.
   *
   * This is what lets text reach every field — an input method commits through `InputConnection`,
   * which is how typing works, so a field that refuses accessibility actions (Chrome's address
   * bar) still takes it — and it is also why nothing covers the picture: the method has no
   * keyboard of its own.
   *
   * The cost is stated where the person can see it: while the pane is open the phone types through
   * Craft. `restoreIme` puts the old one back on the way out.
   */
  async ensureIme(
    serial: string,
  ): Promise<{ switched: boolean; previous: string | null; blocked: boolean }> {
    const previous = (await adbShell(serial, "settings get secure default_input_method"))
      .trim()
      .replace(/^null$/, "");
    const selected = previous.startsWith(`${PACKAGE}/`) && previous.includes(IME_SERVICE);

    let blocked = false;
    if (!selected) {
      // `ime enable` is idempotent; the set is what matters. A ROM that withholds the permission
      // refuses both, and saying so is the difference between "Craft cannot type here" and "Craft
      // chose not to" — MIUI needs 「USB 调试（安全设置）」for this, same as for injected events.
      await adbShell(serial, `ime enable ${IME_ID}`).catch(() => "");
      await adbShell(serial, `ime set ${IME_ID}`).catch(() => {
        blocked = true;
      });
    }

    const now = (await adbShell(serial, "settings get secure default_input_method")).trim();
    const active = now.startsWith(`${PACKAGE}/`) && now.includes(IME_SERVICE);
    // Only a method *we displaced* is worth remembering: reporting our own id as "previous" would
    // make the pane hand the phone back to Craft — a phone left with an invisible keyboard.
    return {
      switched: active,
      previous: selected || previous === "" ? null : previous,
      blocked: blocked || (!active && !selected),
    };
  }

  /**
   * How this phone's helper stands — the one predicate everything else asks.
   *
   * It answers what a write would hit: not installed/off (no server), refusing the token (server
   * says 401), a different protocol (server answers, and every call would be wrong), or ready.
   * `heartbeat` and the pane's badge are built on this, because a badge that only asks "does it
   * answer" advertised typing on a phone where every write was already failing (用户报告).
   */
  async helperState(serial: string): Promise<AndroidHelperState> {
    const port = this.ports.get(serial);
    if (port === undefined) return this.ready.has(serial) ? "ready" : "off";
    const ping = await this.readPing(port);
    if (ping === null) return "off";
    if (ping.authenticated !== true) return "off";
    const features = this.featuresOf(ping);
    if (!TEXT_FEATURES.every((feature) => features.has(feature))) return "outdated";
    // A newer helper says more than this build knows how to ask for; that is not a problem.
    return this.ready.has(serial) ? "ready" : "off";
  }

  /**
   * Whether the phone's display is on, and whether the keyguard is up.
   *
   * Read from the same `/ping` the tick already makes — no extra round trip. `null` when the
   * helper is too old to say, which is different from "awake": the pane then stays quiet rather
   * than claiming the screen is fine.
   */
  async screenState(
    serial: string,
  ): Promise<{ awake: boolean | null; locked: boolean | null; secure: boolean | null } | null> {
    const port = this.ports.get(serial);
    const ping = port === undefined ? null : await this.readPing(port);
    if (ping !== null) {
      return {
        awake: typeof ping.screen_awake === "boolean" ? ping.screen_awake : null,
        locked: typeof ping.screen_locked === "boolean" ? ping.screen_locked : null,
        secure: typeof ping.screen_secure === "boolean" ? ping.screen_secure : null,
      };
    }
    // The helper is the thing whose absence causes the black picture, so asking it is useless in
    // exactly the case that matters: "helper off + screen asleep" is the pane with nothing to show
    // and nobody able to wake it. The shell can still read the display, and that is enough to say
    // so. Keyguard state needs the helper's own API — `null` here, not a guess.
    const power = await adbShell(serial, "dumpsys power | grep -m1 mWakefulness").catch(() => "");
    if (!power) return null;
    return { awake: /mWakefulness=Awake/.test(power), locked: null, secure: null };
  }

  /**
   * Wait for the phone to say something changed, or for the window to close.
   *
   * `null` means the helper does not have `/state` (older than v24) — the caller then falls back to
   * timed polling. A response whose version equals `since` is the timeout: nothing happened, ask
   * again.
   */
  async waitForState(
    serial: string,
    since: number,
    timeoutMs: number,
  ): Promise<{ version: number; screenAwake: boolean | null; screenLocked: boolean | null; screenSecure: boolean | null; imeSelected: boolean } | null> {
    const port = this.ports.get(serial);
    if (port === undefined) return null;
    try {
      const response = await fetch(
        `http://127.0.0.1:${port}/state?since=${since}&timeout=${timeoutMs}`,
        {
          headers: { [TOKEN_HEADER]: this.token },
          signal: AbortSignal.timeout(timeoutMs + 5_000),
        },
      );
      if (!response.ok) return null;
      const body = (await response.json().catch(() => null)) as {
        version?: number;
        screen_awake?: boolean;
        screen_locked?: boolean;
        screen_secure?: boolean;
        ime_selected?: boolean;
      } | null;
      if (!body || typeof body.version !== "number") return null;
      return {
        version: body.version,
        screenAwake: typeof body.screen_awake === "boolean" ? body.screen_awake : null,
        screenLocked: typeof body.screen_locked === "boolean" ? body.screen_locked : null,
        screenSecure: typeof body.screen_secure === "boolean" ? body.screen_secure : null,
        imeSelected: body.ime_selected === true,
      };
    } catch {
      return null;
    }
  }

  /** The display's state right now — for wording a notice, not for a periodic decision. */
  private async awakeNow(serial: string): Promise<boolean | null> {
    const state = await this.screenState(serial).catch(() => null);
    return state?.awake ?? null;
  }

  /**
   * Tell the phone whether a pane is watching it.
   *
   * This is what the screen keeper obeys, so it has to be exact in both directions: `true` when a
   * stream starts, `false` the moment the last one ends. Inferring it from traffic left the display
   * waking for a minute after the pane was closed (用户报告).
   */
  async setWatching(serial: string, on: boolean): Promise<boolean> {
    const port = this.ports.get(serial);
    if (!this.ready.has(serial) || port === undefined) return false;
    try {
      const response = await fetch(`http://127.0.0.1:${port}/action`, {
        method: "POST",
        headers: { [TOKEN_HEADER]: this.token, "content-type": "application/json" },
        body: JSON.stringify({ cmd: "watch", on }),
        signal: AbortSignal.timeout(4_000),
      });
      const answer = (await response.json().catch(() => null)) as { success?: boolean } | null;
      return answer?.success === true;
    } catch {
      return false;
    }
  }

  /** Whether the phone's helper declares a feature — asked before offering what depends on it. */
  async supports(serial: string, feature: HelperFeature): Promise<boolean> {
    const port = this.ports.get(serial);
    if (port === undefined) return false;
    const ping = await this.readPing(port);
    return ping === null ? false : this.featuresOf(ping).has(feature);
  }

  /**
   * What the phone's helper says it can do.
   *
   * A helper from before the list existed advertises nothing, so its protocol decides: everything
   * up to token authentication (`protocol_version` 2) had the tree, gestures, field writes and the
   * clipboard. Only the input method arrived later and is therefore absent.
   */
  private featuresOf(ping: HelperPing): Set<HelperFeature> {
    return helperFeatures(ping);
  }

  /**
   * Whether typing on this phone goes through Craft's input method right now.
   *
   * One settings read, no HTTP: `status` asks this on every call, and the answer decides what the
   * caller can promise — `true` means any field takes text and nothing covers the screen.
   */
  async imeSelected(serial: string): Promise<boolean> {
    const current = (await adbShell(serial, "settings get secure default_input_method")).trim();
    return current.startsWith(`${PACKAGE}/`) && current.includes(IME_SERVICE);
  }

  /**
   * Run an `am start` and decide whether it actually started something.
   *
   * `am start` answers 0 for several failures — a missing activity prints
   * `Error type 3 … does not exist` and exits happily — so the exit code proves nothing. The
   * sentence is what decides, and it is logged either way: a jump nobody can see is otherwise
   * indistinguishable from a click that never left the pane (用户报告).
   */
  private async startOnPhone(serial: string, intent: string, what: string): Promise<boolean> {
    try {
      const output = await adbShell(serial, `am start ${intent}`);
      if (/Error|does not exist|Exception|not found/i.test(output)) {
        mainLog.warn(`could not open ${what} on ${serial}: ${output.trim().slice(0, 200)}`);
        return false;
      }
      mainLog.info(`opened ${what} on ${serial}`);
      return true;
    } catch (error) {
      mainLog.warn(
        `could not open ${what} on ${serial}: ` +
          (error instanceof Error ? error.message : String(error)),
      );
      return false;
    }
  }

  async openAccessibilitySettings(serial: string): Promise<boolean> {
    return this.startOnPhone(
      serial,
      `-n ${PACKAGE}/.MainActivity --es craft.action a11y`,
      "accessibility settings",
    );
  }

  async openInputMethodSettings(serial: string): Promise<boolean> {
    return this.startOnPhone(
      serial,
      "-a android.settings.INPUT_METHOD_SETTINGS",
      "input-method settings",
    );
  }

  /**
   * Clear a keyguard that needs no credential.
   *
   * A swipe lock protects nothing, and dismissing it is what the person would do by hand. A secure
   * lock is refused by the helper itself — bypassing one would be a different act, not a
   * convenience — so this call is safe to make whenever the phone reports a non-secure lock.
   */
  async dismissSwipeKeyguard(serial: string): Promise<boolean> {
    try {
      await adbShell(serial, `am start -n ${PACKAGE}/.MainActivity --es craft.action unlock`);
      return true;
    } catch {
      return false;
    }
  }

  /** Whether the helper package is on this phone at all. */
  async isInstalled(serial: string): Promise<boolean | null> {
    const version = await this.installedVersionCode(serial).catch(() => null);
    return version === null ? null : true;
  }

  /**
   * Make sure a current copy exists in Downloads, right now, and answer its path.
   *
   * Called at the moment somebody is about to be pointed at that file — not on a schedule. Two
   * reasons, both learned the hard way: a remembered "this phone cannot install over USB" is a fact
   * the person can change in settings a second later, and a fixed filename cannot say whether it is
   * the build the app is talking about (measured: a v12 file in Downloads while the phone ran v28).
   * So nothing is remembered and nothing is overwritten: the name carries the version, and a copy
   * that is already there with the right size is left alone.
   */
  private async ensureInstallerFile(serial: string): Promise<string> {
    const remote = installerPath();
    const apk = resolveHelperApk();
    if (!apk) return remote;
    const reported = await adbShell(serial, `stat -c %s ${remote} 2>/dev/null`).catch(() => "");
    const size = Number(reported.trim());
    const localSize = statSync(apk).size;
    if (Number.isFinite(size) && size === localSize) return remote;
    await adbExec(["-s", serial, "push", apk, remote]).catch(() => {});
    mainLog.info(`placed ${remote} on ${serial}`);
    return remote;
  }

  /**
   * Take the person to whatever this phone needs next for text to work — and nothing more.
   *
   * Two very different steps hide behind "text is off": the APK may not be installed (a ROM that
   * refuses install-over-USB leaves it in Downloads, and only a person can run it), or it may be
   * installed with the service switched off. Sending someone to the accessibility list when they
   * still have an installer to run wastes the trip, so the destination is chosen from the phone's
   * own state rather than from a guess.
   *
   * Called from a button, never on failure: an unexplained jump to system settings reads as the app
   * doing something behind the person's back.
   */
  async openTextSetup(serial: string): Promise<{
    destination: "installer" | "accessibility" | "ready";
    screenAwake: boolean | null;
  }> {
    const installed = await this.installedVersionCode(serial).catch(() => null);
    // Logged on arrival, before any decision, so a click that did nothing can be told apart from
    // a click that never reached the host.
    mainLog.info(
      `text setup asked on ${serial}: helper v${installed === null ? "not installed" : installed}`,
    );
    if (installed === null) {
      await this.startOnPhone(
        serial,
        `-a android.intent.action.VIEW -d file://${await this.ensureInstallerFile(serial)} ` +
          "-t application/vnd.android.package-archive",
        "the package installer",
      );
      return { destination: "installer", screenAwake: await this.awakeNow(serial) };
    }

    const enabled = await adbShell(
      serial,
      "settings get secure enabled_accessibility_services",
    ).catch(() => "");
    if (enabled.includes(SERVICE)) {
      // Installed and switched on: whatever is wrong is wiring, and `ensure` is what fixes wiring.
      await this.ensure(serial).catch(() => {});
      return { destination: "ready", screenAwake: await this.awakeNow(serial) };
    }

    await this.openAccessibilitySettings(serial).catch(() => false);
    return { destination: "accessibility", screenAwake: await this.awakeNow(serial) };
  }

  /**
   * Hand the phone's keyboard back to whatever had it before the pane — unless the person already
   * took it.
   *
   * Someone may pick the phone up mid-session and choose their own keyboard, possibly a different
   * one than Craft displaced. Writing `previous` over that choice would undo a decision they just
   * made by hand, so the choice is checked first and left alone when they made it.
   */
  /**
   * Hand the phone's keyboard back to whatever had it before the pane — unless the person already
   * took it.
   *
   * Someone may pick the phone up mid-session and choose their own keyboard, possibly a different
   * one than Craft displaced. Writing `previous` over that choice would undo a decision they just
   * made by hand, so the choice is checked first and left alone when they made it.
   */
  async restoreIme(serial: string, previous: string | null): Promise<void> {
    if (!previous) return;
    if (!(await this.imeSelected(serial).catch(() => false))) return;
    await adbShell(serial, `ime set ${previous}`).catch((error) => {
      mainLog.warn(
        `could not restore input method ${previous} on ${serial}: ` +
          (error instanceof Error ? error.message : String(error)),
      );
    });
  }

  /**
   * Commit text through the input method.
   *
   * `false` means there is no field with a connection — the caller then takes the accessibility
   * route, which needs no input method. An answer either way; nothing is retried.
   */
  async imeCommit(serial: string, text: string): Promise<boolean> {
    const port = this.ports.get(serial);
    if (!this.ready.has(serial) || port === undefined) return false;
    // A helper that never heard of the input method answers nothing; asking would be a wasted
    // round trip and a confusing failure. The caller takes the next tier down.
    if (!(await this.supports(serial, "ime"))) return false;
    try {
      const response = await fetch(`http://127.0.0.1:${port}/action`, {
        method: "POST",
        headers: { [TOKEN_HEADER]: this.token, "content-type": "application/json" },
        body: JSON.stringify({ cmd: "ime_commit", text }),
        signal: AbortSignal.timeout(8_000),
      });
      const answer = (await response.json().catch(() => null)) as { success?: boolean } | null;
      return answer?.success === true;
    } catch {
      return false;
    }
  }

  /**
   * Say "still here" to the phone.
   *
   * The input method hides itself only while the host is talking, and shows its way out after a
   * minute of silence. A pane that is simply open talks to nobody, so it says so periodically —
   * otherwise a quiet pane would hand the keyboard back mid-session, or worse, an app that died
   * would leave a phone with no keyboard at all.
   */
  async heartbeat(serial: string): Promise<boolean> {
    const port = this.ports.get(serial);
    if (port === undefined) return false;
    try {
      const response = await fetch(`http://127.0.0.1:${port}/ping`, {
        headers: { [TOKEN_HEADER]: this.token },
        signal: AbortSignal.timeout(3_000),
      });
      const answer = (await response.json().catch(() => null)) as {
        success?: boolean;
        authenticated?: boolean;
      } | null;
      // A server that answers but no longer accepts the token is as good as gone: every write it
      // would refuse. Said here so the caller never reports a capability it cannot use.
      return answer?.success === true && answer?.authenticated === true;
    } catch {
      return false;
    }
  }

  /**
   * Input without the control channel.
   *
   * Some ROMs (MIUI without 「USB debugging (Security settings)」) refuse to let the scrcpy server
   * create a controller at all: with `control=true` the server exits and the whole session dies,
   * video included. Measured on the Xiaomi: `control=false` streams frames, and the accessibility
   * service can still tap, swipe and type — coarser than real pointer events, but the phone stays
   * usable instead of becoming a picture.
   */
  /**
   * Whether this phone lets its shell inject input, which is exactly what the scrcpy controller
   * needs.
   *
   * Asked *before* the session starts, because the failure is not an error: the scrcpy server
   * opens its video socket happily, then dies when it builds the controller, so `start` resolves
   * and every tap afterwards does nothing. A one-key injection is the cheapest honest answer —
   * `KEYCODE_UNKNOWN` changes no state, and a ROM that withholds `INJECT_EVENTS` says so.
   */
  async canInjectEvents(serial: string): Promise<boolean> {
    try {
      const output = await adbShell(serial, "input keyevent 0");
      return !/SecurityException|INJECT_EVENTS|Exception occurred/i.test(output);
    } catch (error) {
      const message = [
        error instanceof Error ? error.message : String(error),
        (error as { stderr?: string } | null)?.stderr ?? "",
      ].join(NEWLINE);
      return !/SecurityException|INJECT_EVENTS|Exception occurred/i.test(message);
    }
  }

  async tapAt(serial: string, x: number, y: number): Promise<boolean> {
    return this.action(serial, "tap", { x, y });
  }

  /** One continuous drag, as much as a gesture API can hold. */
  async swipeAcross(
    serial: string,
    from: { x: number; y: number },
    to: { x: number; y: number },
    durationMs: number,
  ): Promise<boolean> {
    return this.action(serial, "swipe", {
      x1: from.x,
      y1: from.y,
      x2: to.x,
      y2: to.y,
      duration: Math.max(60, Math.min(2500, Math.round(durationMs))),
    });
  }

  /** A global action (`back`, `home`, `recents`, …) — the only keys an accessibility service has. */
  async globalAction(serial: string, action: string): Promise<boolean> {
    return this.action(serial, "global", { action });
  }

  /** One command, answered as success or not. Nothing is retried: the phone said no. */
  private async action(
    serial: string,
    cmd: string,
    params: Record<string, unknown>,
  ): Promise<boolean> {
    const port = this.ports.get(serial);
    if (!this.ready.has(serial) || port === undefined) return false;
    try {
      const response = await fetch(`http://127.0.0.1:${port}/action`, {
        method: "POST",
        headers: { [TOKEN_HEADER]: this.token, "content-type": "application/json" },
        body: JSON.stringify({ cmd, ...params }),
        signal: AbortSignal.timeout(6_000),
      });
      const answer = (await response.json().catch(() => null)) as { success?: boolean } | null;
      return answer?.success === true;
    } catch {
      return false;
    }
  }

  /**
   * Put text on the phone's clipboard.
   *
   * The Android 10 shell has no `cmd clipboard` (that arrived in 11), so an app has to do it — and
   * the helper can: measured, `setPrimaryClip` succeeds from the accessibility service and a paste
   * returns the exact text, Chinese included. It does replace whatever the person had on the
   * clipboard; that is the price of the route, and the same price scrcpy itself pays for paste.
   */
  async setClipboard(serial: string, text: string): Promise<void> {
    const port = this.ports.get(serial);
    if (!this.ready.has(serial) || port === undefined) {
      throw new AndroidInputError(
        "helper-not-ready",
        "The clipboard needs the helper, which is not ready.",
      );
    }
    if (!(await this.supports(serial, "clipboard"))) {
      throw new AndroidInputError(
        "helper-outdated",
        "The helper on this phone is too old to set the clipboard, so a paste cannot be prepared.",
      );
    }
    const response = await fetch(`http://127.0.0.1:${port}/action`, {
      method: "POST",
      headers: { [TOKEN_HEADER]: this.token, "content-type": "application/json" },
      body: JSON.stringify({ cmd: "clipboard", text }),
      signal: AbortSignal.timeout(8_000),
    });
    const answer = (await response.json().catch(() => null)) as { success?: boolean } | null;
    if (!answer?.success) {
      throw new AndroidInputError(
        "refused",
        "The phone refused to take the text onto its clipboard.",
      );
    }
  }

  /**
   * The focused field's text, or `null` when there is none to read.
   *
   * Used to check a paste actually landed: a key event has no return value, and "sent" is not the
   * same as "arrived" — the difference between those two sentences is the whole point of this file.
   */
  async focusedText(serial: string): Promise<string | null> {
    const port = this.ports.get(serial);
    if (port === undefined) return null;
    try {
      const response = await fetch(`http://127.0.0.1:${port}/snapshot`, {
        headers: { [TOKEN_HEADER]: this.token },
        signal: AbortSignal.timeout(4_000),
      });
      const body = (await response.json()) as { xml?: string };
      const nodes = String(body.xml ?? "").match(/<node\b[^>]*>/g) ?? [];
      const focused = nodes.find(
        (node) => /editable="true"/.test(node) && /focused="true"/.test(node),
      );
      if (focused === undefined) return null;
      const text = /\btext="([^"]*)"/.exec(focused)?.[1] ?? "";
      return text
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"');
    } catch {
      return null;
    }
  }

  /** Append text to the focused field — the one thing neither adb nor scrcpy can do. */
  async typeText(serial: string, text: string): Promise<void> {
    const port = this.ports.get(serial);
    if (!this.ready.has(serial) || port === undefined) {
      throw new AndroidInputError(
        "helper-not-ready",
        "The accessibility helper is not ready, so this text cannot be typed.",
      );
    }
    const response = await fetch(`http://127.0.0.1:${port}/action`, {
      method: "POST",
      headers: {
        [TOKEN_HEADER]: this.token,
        "content-type": "application/json",
      },
      body: JSON.stringify({ cmd: "type", text, append: true }),
      signal: AbortSignal.timeout(8_000),
    });
    const answer = (await response.json().catch(() => null)) as { success?: boolean } | null;
    if (!answer?.success) {
      const failure = await this.describeFailure(serial, "The phone refused the text.");
      throw new AndroidInputError(failure.refusal, failure.message);
    }
  }

  /**
   * Why a write was refused.
   *
   * Three states swallow input and look identical from the outside until you ask: a sleeping
   * screen, mistouch prevention, and the input method's own window (a dialog it raised, as often
   * as the keyboard). Each wants something different from the person, so the message names which
   * one it is instead of saying "try again" — this session lost an hour to exactly these three.
   */
  private async describeFailure(
    serial: string,
    hint: string,
  ): Promise<{ refusal: AndroidInputRefusal; message: string }> {
    // A helper too old to write cannot be talked into it by tapping a field, and looks exactly like
    // a field with no focus. The missing feature comes first, or the person is told to do something
    // that cannot help.
    const port = this.ports.get(serial);
    const ping = port === undefined ? null : await this.readPing(port);
    if (ping !== null && !helperFeatures(ping).has("type")) {
      return {
        refusal: "helper-outdated",
        message: `${hint} The helper on the phone is too old to write into fields — updating it is the fix, not the field.`,
      };
    }
    return this.describeBlockedInput(serial, hint);
  }

  private async describeBlockedInput(
    serial: string,
    hint: string,
  ): Promise<{ refusal: AndroidInputRefusal; message: string }> {
    const power = await adbShell(serial, "dumpsys power | grep -m1 mWakefulness").catch(() => "");
    if (!power.includes("Awake")) {
      return {
        refusal: "asleep",
        message: `${hint} The phone's screen is asleep — wake it and the pane comes back.`,
      };
    }

    const focus = await adbShell(serial, "dumpsys window | grep -m1 mCurrentFocus").catch(() => "");
    if (focus.includes("ProximityWnd")) {
      return {
        refusal: "mistouch",
        message:
          `${hint} The phone is in 防误触模式 (something covers its top edge), and that swallows ` +
          "every injected event — including taps.",
      };
    }
    const pkg = focus.match(/u0\s+([a-z0-9_.]+)\//i)?.[1] ?? "";
    if (/input/i.test(pkg)) {
      return {
        refusal: "ime-window",
        message:
          `${hint} An input-method window is in front of the field — the keyboard itself, or a ` +
          `dialog it raised (${pkg}). Dismiss it on the phone, then type again.`,
      };
    }
    // Something is focused, and the write still failed: the field is what refused it. Chrome's
    // address bar is the case this was measured on — its `EditText` is in the tree and focused,
    // and `performAction(ACTION_SET_TEXT)` answers false. Telling the person to click the field
    // again would send them round a loop that cannot end.
    const focusedField = await this.hasFocusedEditable(serial);
    if (focusedField) {
      return {
        refusal: "field-refuses",
        message:
          `${hint} A focused field exists but it refuses ACTION_SET_TEXT — this is the field's ` +
          "limitation (application-drawn inputs such as a browser's address bar), not a missing focus.",
      };
    }
    return {
      refusal: "no-focus",
      message: `${hint} Tap the field in the pane first — the helper writes into whatever field has focus.`,
    };
  }

  /**
   * Send BACK to clear whatever input-method window is in front, and verify it left.
   *
   * This is the case that used to be reported as impassable. It is not: BACK closes the keyboard or
   * the dialog it raised, and `dispatchGesture`/global actions do not need any permission the phone
   * withheld. What was deliberate is narrower than "we cannot": we do not press **允许 / 同意 /
   * 授权** — that is the person's decision, not a convenience. Declining on their behalf is only
   * done to unblock a write they already asked for, and is reported so they know it happened.
   *
   * Verification is a second read of the focused window: "sent" and "gone" are different claims.
   */
  async dismissImeWindow(serial: string): Promise<boolean> {
    const before = await adbShell(serial, "dumpsys window | grep -m1 mCurrentFocus").catch(() => "");
    const packageBefore = before.match(/u0\s+([a-z0-9_.]+)\//i)?.[1] ?? "";
    if (!/input/i.test(packageBefore)) return true;
    await this.globalAction(serial, "back").catch(() => false);
    await new Promise((resolve) => setTimeout(resolve, 400));
    const after = await adbShell(serial, "dumpsys window | grep -m1 mCurrentFocus").catch(() => "");
    const packageAfter = after.match(/u0\s+([a-z0-9_.]+)\//i)?.[1] ?? "";
    return !/input/i.test(packageAfter);
  }

  /**
   * Whether the phone has a focused, editable node right now.
   *
   * Read from the same tree the agent's `snapshot` uses, and only on the failure path: it separates
   * "nothing has focus" (the person can fix it by tapping) from "this field refuses writes" (no
   * amount of tapping helps). `null` when the tree could not be read — the caller then says less
   * rather than guessing.
   */
  private async hasFocusedEditable(serial: string): Promise<boolean | null> {
    const port = this.ports.get(serial);
    if (port === undefined) return null;
    try {
      const response = await fetch(`http://127.0.0.1:${port}/snapshot`, {
        headers: { [TOKEN_HEADER]: this.token },
        signal: AbortSignal.timeout(4_000),
      });
      const body = (await response.json()) as { xml?: string };
      const nodes = String(body.xml ?? "").match(/<node\b[^>]*>/g) ?? [];
      return nodes.some((node) => /editable="true"/.test(node) && /focused="true"/.test(node));
    } catch {
      return null;
    }
  }

  status(serial: string): HelperStatus {
    const ready = this.ready.has(serial);
    return {
      ready,
      writable: ready,
      ...(ready ? {} : { reason: "Accessibility helper is not set up for this device." }),
    };
  }

  /**
   * Install the helper now, on a person's click — before the agent ever needs it.
   *
   * `ensure()` does this same swap lazily inside a tool call, and a phone that refuses the install
   * turns that into an agent error. Doing it here, from the settings page, means the person sees
   * the refusal — and a copy in Downloads to tap — while nothing is waiting on it.
   */
  async setup(serial: string): Promise<AndroidHelperSetupResult> {
    const apk = resolveHelperApk();
    if (!apk) {
      throw new Error(
        "This build does not ship the accessibility helper APK, so there is nothing to install.",
      );
    }

    const version = resolveHelperManifest()?.version_code;
    const installed = await this.installedVersionCode(serial);
    if (installed !== null && version !== undefined && installed > version) {
      return { outcome: "current", path: null, needsUninstall: false };
    }

    try {
      await adbExec(["-s", serial, "install", "-r", apk]);
    } catch (error) {
      const message = [
        error instanceof Error ? error.message : String(error),
        (error as { stderr?: string } | null)?.stderr ?? "",
      ]
        .join("\n")
        .trim();
      const needsUninstall = /INSTALL_FAILED_UPDATE_INCOMPATIBLE|signatures do not match/i.test(
        message,
      );
      const remote = installerPath();
      await adbExec(["-s", serial, "push", apk, remote]);
      mainLog.info(`android helper pushed to ${remote} on ${serial}`);
      return { outcome: "pushed", path: remote, needsUninstall };
    }

    await this.enableService(serial).catch(() => {});
    mainLog.info(`android helper installed from the settings page on ${serial}`);
    return { outcome: "installed", path: null, needsUninstall: false };
  }

  /**
   * Bring the phone's helper to the version this build ships.
   *
   * "Installed" is not the question — "installed and current" is. The version is compared here
   * instead of being inferred from a failure later, and what the install did is read back rather
   * than assumed.
   */
  private async syncApp(serial: string): Promise<HelperSync> {
    const bundled = resolveHelperManifest()?.version_code;
    const installed = await this.installedVersionCode(serial);

    if (installed !== null && (bundled === undefined || installed >= bundled)) {
      if (bundled !== undefined && installed > bundled) {
        mainLog.info(
          `android helper on ${serial} is v${installed}, newer than this build (v${bundled}); keeping it`,
        );
      }
      return { upgradedFrom: null, version: null };
    }

    // An upgrade reinstalls the package, and Android drops a replaced package from the enabled
    // accessibility list (measured on MIUI: after `install -r`, `enabled_accessibility_services`
    // came back `null`). Two conditions together make that a trap rather than an inconvenience:
    // the service is **on right now** (so the upgrade takes something working away), and this ROM
    // will not let us **re-enable** it (so we cannot give it back). Only then is an automatic
    // upgrade the wrong move — a phone whose service is already off loses nothing by upgrading.
    const serviceOn = (
      await adbShell(serial, "settings get secure enabled_accessibility_services").catch(() => "")
    ).includes(SERVICE);
    const canReEnable = await this.canEnableService(serial);
    if (installed !== null && serviceOn && !canReEnable) {
      const apkForPerson = resolveHelperApk();
      if (apkForPerson) {
        await adbExec([
          "-s",
          serial,
          "push",
          apkForPerson,
          installerPath(),
        ]).catch(() => {});
      }
      mainLog.warn(
        `android helper on ${serial} is v${installed}, this build ships v${bundled}; not upgrading ` +
          "automatically: installing would switch the accessibility service off, and this ROM " +
          `does not let us switch it back on — a copy is at ${installerPath()}`,
      );
      return { upgradedFrom: null, version: null };
    }

    const apk = resolveHelperApk();
    if (!apk) {
      if (installed !== null) {
        mainLog.warn(`android helper on ${serial} is v${installed} but this build ships no APK`);
        return { upgradedFrom: null, version: null };
      }
      throw new Error(
        `The accessibility helper (${PACKAGE}) is not installed on this phone, and this build ` +
          "does not ship it. Non-ASCII text cannot be typed without it.",
      );
    }

    try {
      await adbExec(["-s", serial, "install", "-r", apk]);
      // `install` answering Success is a claim; the version on the phone is the fact.
      const now = await this.installedVersionCode(serial).catch(() => null);
      const mine = resolveHelperManifest();
      if (bundled !== undefined && now !== null && now < bundled) {
        mainLog.warn(`android helper on ${serial} still v${now} after installing v${bundled}`);
        return { upgradedFrom: null, version: null };
      }
      mainLog.info(
        `android helper ${installed === null ? "installed" : `upgraded from v${installed}`} on ` +
          `${serial}${now === null ? "" : ` (now v${now})`}`,
      );
      return {
        upgradedFrom: installed,
        version: mine?.version_name ?? (now === null ? null : `v${now}`),
      };
    } catch (error) {
      const remote = installerPath();
      let pushError: string | null = null;
      try {
        await adbExec(["-s", serial, "push", apk, remote]);
      } catch (failure) {
        pushError = failure instanceof Error ? failure.message : String(failure);
      }

      const installMessage = [
        error instanceof Error ? error.message : String(error),
        (error as { stderr?: string } | null)?.stderr ?? "",
      ]
        .join("\n")
        .trim();
      const installDetail = installMessage ? ` (${installMessage.slice(0, 160)})` : "";
      const signatureMismatch =
        /INSTALL_FAILED_UPDATE_INCOMPATIBLE|signatures do not match/i.test(installMessage);

      const action = installed === null ? "installed" : "updated";
      const reason = signatureMismatch
        ? "The helper already on this phone is signed with a different key, so it cannot be " +
          "replaced in place. Uninstall 「Craft Helper」 on the phone (设置 → 应用), then run " +
          "helper again."
        : `This phone does not allow installing the helper over USB, so it could not be ${action} ` +
          "automatically.";

      if (pushError) {
        throw new Error(
          `${reason} Copying the APK to the phone also failed (${pushError.slice(0, 160)}). ` +
            "Check the USB connection, then run helper again." +
            installDetail,
        );
      }
      throw new Error(
        `${reason} A copy is at ${remote} — on the phone, open 文件管理 (or 下载) and tap it` +
          `${signatureMismatch ? " after uninstalling" : ""}; then run helper again to finish the ` +
          "setup (enables the service and hands it a token)." +
          installDetail,
      );
    }
  }

  /**
   * Whether the phone's helper is older than the one this build ships.
   *
   * `null` when it cannot be told (no manifest, or no answer from the package manager) — the caller
   * then leaves it alone rather than reinstalling on a guess.
   */
  private async needsUpgrade(serial: string): Promise<boolean | null> {
    const bundled = resolveHelperManifest()?.version_code;
    if (bundled === undefined) return null;
    const installed = await this.installedVersionCode(serial).catch(() => null);
    if (installed === null) return null;
    return installed < bundled;
  }

  /**
   * Whether the shell may write secure settings on this phone.
   *
   * Asked with a throwaway key rather than inferred from a brand: it is the same permission that
   * decides whether we can re-enable the accessibility service after replacing the package.
   */
  private async canEnableService(serial: string): Promise<boolean> {
    try {
      await adbShell(serial, "settings put secure craft_probe 1");
      await adbShell(serial, "settings delete secure craft_probe").catch(() => "");
      return true;
    } catch {
      return false;
    }
  }

  /** The version the phone has, or `null` when it has none. */
  private async installedVersionCode(serial: string): Promise<number | null> {
    const dump = await adbShell(serial, `dumpsys package ${PACKAGE}`).catch(() => "");
    const match = dump.match(/versionCode=(\d+)/);
    return match ? Number.parseInt(match[1]!, 10) : null;
  }

  /** Drop the forward. The token stays valid until the helper's process ends. */
  async release(serial: string): Promise<void> {
    const port = this.ports.get(serial);
    if (port === undefined) return;
    this.ports.delete(serial);
    this.ready.delete(serial);
    await adbExec(["-s", serial, "forward", "--remove", `tcp:${port}`]).catch(() => {});
  }

  /**
   * Drop every forward this process created.
   *
   * `stop()` releases the helper only when no stream on that serial is left; a session that only
   * ran `snapshot` (or `helper`) ensured it without opening a capture, and nothing else would ever
   * give that forward back. App quit and the feature switch both end here.
   */
  async releaseAll(): Promise<void> {
    for (const serial of [...this.ports.keys()]) {
      await this.release(serial).catch(() => {});
    }
  }

  /** Serials with a live forward, for a teardown that must leave active streams alone. */
  activeSerials(): string[] {
    return [...this.ports.keys()];
  }

  /**
   * Turn the accessibility service on.
   *
   * A read first: if the list already names us there is nothing to write, which is the only state
   * a ROM with `settings put secure` denied can be in. The write failing is not fatal — the ping
   * that follows is the fact.
   */
  private async enableService(serial: string): Promise<void> {
    const current = await adbShell(
      serial,
      "settings get secure enabled_accessibility_services",
    ).catch(() => "");
    const list = current && current !== "null" ? current.split(":").filter(Boolean) : [];
    if (list.includes(SERVICE)) return;
    try {
      list.push(SERVICE);
      await adbShell(
        serial,
        `settings put secure enabled_accessibility_services ${list.join(":")}`,
      );
      await adbShell(serial, "settings put secure accessibility_enabled 1");
    } catch (error) {
      mainLog.warn(
        `could not enable the accessibility service on ${serial} from the shell ` +
          `(the phone must have it switched on by hand): ` +
          (error instanceof Error ? error.message : String(error)),
      );
    }
  }

  private async ping(port: number): Promise<boolean> {
    const status = await this.readPing(port);
    return Boolean(status?.success);
  }

  private async readPing(port: number): Promise<HelperPing | null> {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/ping`, {
        headers: { [TOKEN_HEADER]: this.token },
        signal: AbortSignal.timeout(2_000),
      });
      return (await response.json()) as HelperPing;
    } catch {
      return null;
    }
  }
}

export const androidHelper = new AndroidHelper();
