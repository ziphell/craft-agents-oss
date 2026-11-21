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
import { existsSync, readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import type { AndroidHelperSetupResult } from "@craft-agent/shared/protocol";
import { mainLog } from "./logger";
import { adbExec, adbShell } from "./android-adb";

const PACKAGE = "com.craftagent.helper";
const SERVICE = `${PACKAGE}/${PACKAGE}.CraftAccessibilityService`;
const RECEIVER = `${PACKAGE}/.TokenReceiver`;
const TOKEN_ACTION = `${PACKAGE}.SET_TOKEN`;
const DEVICE_PORT = 18888;
const TOKEN_HEADER = "X-Craft-Helper-Token";
/** The helper is only ever spoken to over loopback, through a forward. */
const FIRST_LOCAL_PORT = 28888;
/** The helper protocol this build speaks. `/ping` reports the phone's; a mismatch is a mismatch. */
const HELPER_PROTOCOL = 2;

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
  async ensure(serial: string): Promise<void> {
    if (this.ready.has(serial)) return;

    await this.syncApp(serial);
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
      throw new Error(
        `The helper on this phone speaks protocol ${protocol}, while this build speaks ` +
          `${HELPER_PROTOCOL}. Update whichever is older — text cannot be typed across the gap.`,
      );
    }
    if (!status?.authenticated) {
      throw new Error(
        "The accessibility helper answered but did not accept the session token, so it will not " +
          "accept input. Reinstall the helper (the receiver must accept DUMP-guarded broadcasts).",
      );
    }

    this.ready.add(serial);
    mainLog.info(`android helper ready on ${serial} (port ${port})`);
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

  /** Append text to the focused field — the one thing neither adb nor scrcpy can do. */
  async typeText(serial: string, text: string): Promise<void> {
    const port = this.ports.get(serial);
    if (!this.ready.has(serial) || port === undefined) {
      throw new Error(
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
    const answer = (await response.json().catch(() => null)) as {
      success?: boolean;
    } | null;
    if (!answer?.success) {
      throw new Error(
        await this.describeFailure(serial, "The phone refused the text."),
      );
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
  private async describeFailure(serial: string, hint: string): Promise<string> {
    // A helper that cannot agree with this build fails every write, and looks exactly like a
    // field with no focus. Version first, or the person is told to do something that cannot help.
    const port = this.ports.get(serial);
    const ping = port === undefined ? null : await this.readPing(port);
    const protocol = Number(ping?.protocol_version);
    if (Number.isFinite(protocol) && protocol !== HELPER_PROTOCOL) {
      return (
        `${hint} The helper on the phone speaks protocol ${protocol} while this build speaks ` +
        `${HELPER_PROTOCOL} — that mismatch is the cause, not the field.`
      );
    }
    return this.describeBlockedInput(serial, hint);
  }

  private async describeBlockedInput(
    serial: string,
    hint: string,
  ): Promise<string> {
    const power = await adbShell(
      serial,
      "dumpsys power | grep -m1 mWakefulness",
    ).catch(() => "");
    if (!power.includes("Awake")) {
      return `${hint} The phone's screen is asleep — wake it and the pane comes back.`;
    }

    const focus = await adbShell(
      serial,
      "dumpsys window | grep -m1 mCurrentFocus",
    ).catch(() => "");
    if (focus.includes("ProximityWnd")) {
      return (
        `${hint} The phone is in 防误触模式 (something covers its top edge), and that swallows every ` +
        "injected event — including taps."
      );
    }
    const pkg = focus.match(/u0\s+([a-z0-9_.]+)\//i)?.[1] ?? "";
    if (/input/i.test(pkg)) {
      return (
        `${hint} An input-method window is in front of the field — the keyboard itself, or a dialog ` +
        `it raised (${pkg}). Dismiss it on the phone, then type again.`
      );
    }
    return `${hint} Tap the field in the pane first — the helper writes into whatever field has focus.`;
  }

  status(serial: string): HelperStatus {
    const ready = this.ready.has(serial);
    return {
      ready,
      writable: ready,
      ...(ready
        ? {}
        : { reason: "Accessibility helper is not set up for this device." }),
    };
  }

  /**
   * Install the helper now, on a person's click — before the agent ever needs it.
   *
   * `ensure()` does this same swap lazily inside a tool call, and a phone that refuses the install
   * turns that into an agent error. Doing it here, from the settings page, means the person sees
   * the refusal — and a copy in Downloads to tap — while nothing is waiting on it.
   *
   * An older copy on the phone is upgraded in place (`install -r`); a newer one is kept, the same
   * rule `syncApp` follows — `adb install` refuses a downgrade anyway, and a newer helper works.
   *
   * An install that does land also enables the service (best effort: a ROM may withhold
   * `settings put secure` from the shell user, and the phone's own switch is the fallback).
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
      // Same two refusals `syncApp` explains; here the answer is a copy the person can tap.
      const message = [
        error instanceof Error ? error.message : String(error),
        (error as { stderr?: string } | null)?.stderr ?? "",
      ]
        .join("\n")
        .trim();
      const needsUninstall =
        /INSTALL_FAILED_UPDATE_INCOMPATIBLE|signatures do not match/i.test(
          message,
        );
      const remote = "/sdcard/Download/craft-helper.apk";
      await adbExec(["-s", serial, "push", apk, remote]);
      mainLog.info(`android helper pushed to ${remote} on ${serial}`);
      return { outcome: "pushed", path: remote, needsUninstall };
    }

    await this.enableService(serial).catch(() => {});
    mainLog.info(
      `android helper installed from the settings page on ${serial}`,
    );
    return { outcome: "installed", path: null, needsUninstall: false };
  }

  /**
   * Bring the phone's helper to the version this build ships.
   *
   * "Installed" is not the question — "installed and current" is. A phone left on an older helper
   * looks healthy and then quietly fails: a renamed service never binds, a changed token header is
   * refused, and a changed action payload answers `success:false`. None of that says "upgrade", so
   * the version is compared here instead of being inferred from a failure later.
   *
   * Never downgrades: a phone carrying something newer than this build keeps it, because
   * `adb install` refuses a downgrade and the helper works either way.
   */
  private async syncApp(serial: string): Promise<void> {
    const bundled = resolveHelperManifest()?.version_code;
    const installed = await this.installedVersionCode(serial);

    if (installed !== null && (bundled === undefined || installed >= bundled)) {
      if (bundled !== undefined && installed > bundled) {
        mainLog.info(
          `android helper on ${serial} is v${installed}, newer than this build (v${bundled}); keeping it`,
        );
      }
      return;
    }

    const apk = resolveHelperApk();
    if (!apk) {
      if (installed !== null) {
        // An upgrade we cannot deliver is not worth failing the whole helper for.
        mainLog.warn(
          `android helper on ${serial} is v${installed} but this build ships no APK`,
        );
        return;
      }
      throw new Error(
        `The accessibility helper (${PACKAGE}) is not installed on this phone, and this build ` +
          "does not ship it. Non-ASCII text cannot be typed without it.",
      );
    }

    try {
      await adbExec(["-s", serial, "install", "-r", apk]);
      mainLog.info(
        `android helper ${installed === null ? "installed" : `upgraded from v${installed}`} on ${serial}`,
      );
      return;
    } catch (error) {
      // Two common refusals land here, and they need different words:
      // - a ROM (or a setting) withholding install-over-USB from the shell user — the person can
      //   still tap the APK;
      // - a helper already on the phone signed by another key (`INSTALL_FAILED_UPDATE_INCOMPATIBLE`)
      //   — it cannot be replaced in place, so the copy must be preceded by an uninstall.
      const remote = "/sdcard/Download/craft-helper.apk";
      let pushError: string | null = null;
      try {
        await adbExec(["-s", serial, "push", apk, remote]);
      } catch (failure) {
        pushError =
          failure instanceof Error ? failure.message : String(failure);
      }

      const installMessage = [
        error instanceof Error ? error.message : String(error),
        (error as { stderr?: string } | null)?.stderr ?? "",
      ]
        .join("\n")
        .trim();
      const installDetail = installMessage
        ? ` (${installMessage.slice(0, 160)})`
        : "";
      const signatureMismatch =
        /INSTALL_FAILED_UPDATE_INCOMPATIBLE|signatures do not match/i.test(
          installMessage,
        );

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

  /** The version the phone has, or `null` when it has none. */
  private async installedVersionCode(serial: string): Promise<number | null> {
    const dump = await adbShell(serial, `dumpsys package ${PACKAGE}`).catch(
      () => "",
    );
    const match = dump.match(/versionCode=(\d+)/);
    return match ? Number.parseInt(match[1]!, 10) : null;
  }

  /** Drop the forward. The token stays valid until the helper's process ends. */
  async release(serial: string): Promise<void> {
    const port = this.ports.get(serial);
    if (port === undefined) return;
    this.ports.delete(serial);
    this.ready.delete(serial);
    await adbExec(["-s", serial, "forward", "--remove", `tcp:${port}`]).catch(
      () => {},
    );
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

  private async enableService(serial: string): Promise<void> {
    const current = await adbShell(
      serial,
      "settings get secure enabled_accessibility_services",
    ).catch(() => "");
    // Keep whatever else the person already has enabled — a pane must not switch off another
    // accessibility service to get its own.
    const list =
      current && current !== "null" ? current.split(":").filter(Boolean) : [];
    if (!list.includes(SERVICE)) {
      list.push(SERVICE);
      await adbShell(
        serial,
        `settings put secure enabled_accessibility_services ${list.join(":")}`,
      );
    }
    await adbShell(serial, "settings put secure accessibility_enabled 1");
  }

  private async ping(port: number): Promise<boolean> {
    const status = await this.readPing(port);
    return Boolean(status?.success);
  }

  private async readPing(
    port: number,
  ): Promise<Record<string, unknown> | null> {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/ping`, {
        headers: { [TOKEN_HEADER]: this.token },
        signal: AbortSignal.timeout(2_000),
      });
      return (await response.json()) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
}

export const androidHelper = new AndroidHelper();
