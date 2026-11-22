/**
 * The phone's device check, shown under Settings → Tools → Android phone.
 *
 * The check is deliberately independent of the switch: a cable, an unauthorized debugging prompt
 * or a disabled developer option is worth diagnosing before handing the agent the phone. It asks
 * the main process (`androidPane.diagnose`) because adb and the USB device live on this machine,
 * and re-runs when a phone is plugged in or removed.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2, RefreshCw, Smartphone, XCircle } from "lucide-react";
import type {
  AndroidDiagnostics,
  AndroidHelperSetupResult,
} from "../../../shared/types";
import { SettingsCard } from "@/components/settings";
import { cn } from "@/lib/utils";
import { deviceStateLabel } from "./device-copy";

/** What one phone's manual helper setup is doing, keyed by serial. */
type HelperSetupState = {
  busy: boolean;
  result?: AndroidHelperSetupResult;
  error?: string;
};

export function AndroidDeviceCheck() {
  const { t } = useTranslation();
  const stateLabel = useCallback(
    (state: string) => deviceStateLabel(state, t),
    [t],
  );
  const [diagnostics, setDiagnostics] = useState<AndroidDiagnostics | null>(
    null,
  );
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [helperSetup, setHelperSetup] = useState<
    Record<string, HelperSetupState>
  >({});
  const runningRef = useRef(false);
  const rerunRef = useRef(false);

  const runCheck = useCallback(async () => {
    // A phone plugged in while a check is running must not lose that update: remember it and
    // read again as soon as the current pass finishes.
    if (runningRef.current) {
      rerunRef.current = true;
      return;
    }
    runningRef.current = true;
    setChecking(true);
    setError(null);
    try {
      do {
        rerunRef.current = false;
        const result = await window.electronAPI.androidPane.diagnose();
        setDiagnostics(result);
      } while (rerunRef.current);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      runningRef.current = false;
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void runCheck();
    // Plugging a phone in answers "did the cable work?" on its own, without a second click.
    return window.electronAPI.androidPane.onDevicesChanged(() => {
      void runCheck();
    });
  }, [runCheck]);

  /** A jump to a system page; nothing changes on this screen, so the reply says where to look. */
  const [opened, setOpened] = useState<{ serial: string; text: string } | null>(null)

  const openOnPhone = useCallback(
    async (serial: string, what: 'accessibility' | 'ime') => {
      const ok =
        what === 'accessibility'
          ? await window.electronAPI.androidPane.openAccessibilitySettings(serial)
          : await window.electronAPI.androidPane.openImeSettings(serial)
      setOpened({
        serial,
        text: ok
          ? what === 'accessibility'
            ? t('settings.android.opened.a11y', '已在手机上打开无障碍设置')
            : t('settings.android.opened.ime', '已在手机上打开输入法设置')
          : t('settings.android.opened.failed', '无法在手机上打开该设置，请手动进入'),
      })
    },
    [t],
  )

  const setupHelper = useCallback(
    async (serial: string) => {
      setHelperSetup((prev) => ({ ...prev, [serial]: { busy: true } }));
      try {
        const result = await window.electronAPI.androidPane.setupHelper(serial);
        setHelperSetup((prev) => ({
          ...prev,
          [serial]: { busy: false, result },
        }));
        // The check is what shows the new truth — installed, or still not enabled — so read again.
        void runCheck();
        // …and if nothing could be enabled from here (a ROM that withholds the settings write),
        // the one remaining step is on the phone. Opening it is the difference between "installed"
        // and "installed and usable"; the buttons next to this one used to make the person work
        // that out themselves.
        if (result.outcome === "installed") {
          const after = await window.electronAPI.androidPane.diagnose().catch(() => null);
          const now = after?.devices.find((entry) => entry.serial === serial);
          if (now && now.helperServiceEnabled === false) {
            await window.electronAPI.androidPane.openAccessibilitySettings(serial).catch(() => false);
          }
        }
      } catch (cause) {
        setHelperSetup((prev) => ({
          ...prev,
          [serial]: {
            busy: false,
            error: cause instanceof Error ? cause.message : String(cause),
          },
        }));
      }
    },
    [runCheck],
  );

  // adb is the only machine-wide fact here. Everything else belongs to one phone: two attached
  // phones can be authorized differently, or have different debugging settings, at the same time.
  const toolProblem =
    diagnostics && (!diagnostics.adbAvailable || diagnostics.adbProblem)
      ? diagnostics.adbAvailable
        ? (diagnostics.adbProblem ?? "")
        : t(
            "settings.android.check.adbMissing",
            "未找到 adb，请安装 Android platform-tools 后重新检测",
          )
      : null;

  return (
    <SettingsCard>
      <div className="flex items-center justify-between gap-4 px-4 py-3">
        <div className="flex min-w-0 items-baseline gap-3">
          <p className="text-sm font-medium">
            {t("settings.android.detect.title", "已连接设备")}
          </p>
          {diagnostics && (
            <span className="shrink-0 text-[11px] text-muted-foreground">
              {t("settings.android.detect.checkedAt", "检测于 {{time}}", {
                time: new Date(diagnostics.checkedAt).toLocaleTimeString(),
              })}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => void runCheck()}
          disabled={checking}
          className="h-8 shrink-0 inline-flex items-center gap-1 rounded-md border border-border px-2.5 text-[13px] disabled:opacity-40 hover:bg-foreground/[0.03]"
        >
          {checking ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          {checking
            ? t("settings.android.detect.running", "检测中…")
            : diagnostics || error
              ? t("settings.android.detect.rerun", "重新检测")
              : t("settings.android.detect.run", "开始检测")}
        </button>
      </div>

      <div aria-live="polite">
        {error ? (
          <div className="border-t border-border/50 px-4 py-3 text-[13px] text-destructive">
            {t("settings.android.detect.failed", "检测失败：{{message}}", {
              message: error,
            })}
          </div>
        ) : !diagnostics ? (
          <div className="flex items-center gap-2 border-t border-border/50 px-4 py-3 text-[13px] text-muted-foreground">
            {checking && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {checking
              ? t("settings.android.detect.running", "检测中…")
              : t("settings.android.detect.waiting", "尚未检测")}
          </div>
        ) : toolProblem ? (
          <div className="flex items-start gap-2.5 border-t border-border/50 px-4 py-2.5">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            <span className="w-32 shrink-0 text-[13px] font-medium">
              {t("settings.android.check.adb", "检测工具")}
            </span>
            <span className="min-w-0 flex-1 text-[12px] text-muted-foreground">
              {toolProblem}
            </span>
          </div>
        ) : diagnostics.devices.length === 0 ? (
          <div className="flex items-start gap-2.5 border-t border-border/50 px-4 py-2.5">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            <span className="w-32 shrink-0 text-[13px] font-medium">
              {t("settings.android.check.usb", "USB 连接")}
            </span>
            <span className="min-w-0 flex-1 text-[12px] text-muted-foreground">
              {t(
                "settings.android.check.usbNone",
                "未检测到手机，请用数据线连接，并确认手机已开启开发者选项和 USB 调试",
              )}
            </span>
          </div>
        ) : (
          <div className="divide-y divide-border/50 border-t border-border/50">
            {diagnostics.devices.map((device) => {
              const usable = device.state === "device";
              const setup = helperSetup[device.serial] ?? { busy: false };
              // A hint is for a state the person has to act on and no button here can fix. It is
              // not a place to promise what will happen later: the row already says "助手: 未安装"
              // and offers the button that installs it, so a line saying "首次使用会自动安装" was
              // the same fact a third time — in amber, pushing the button down (用户报告).
              const hint = !usable
                ? device.state === "unauthorized"
                  ? t(
                      "settings.android.check.authPending",
                      "未授权，请在手机上允许「USB 调试」",
                    )
                  : device.state === "offline"
                    ? t(
                        "settings.android.check.authOffline",
                        "设备离线，请重新插拔数据线后再检测",
                      )
                    : t(
                        "settings.android.state.unavailableHint",
                        "请重新连接手机后再检测",
                      )
                : null;

              // A copy older than this build looks healthy and then quietly fails on text, so the
              // version is compared here rather than discovered from a failed write later.
              const helperOutdated =
                device.helperInstalled === true &&
                device.helperVersion !== null &&
                device.helperLatestVersion !== null &&
                device.helperVersion < device.helperLatestVersion;

              // A person clicking this does the setup the agent would otherwise attempt mid-task,
              // so a phone that refuses an automatic install is discovered here instead of as an
              // agent error.
              const needsHelperSetup =
                usable &&
                (device.helperInstalled === false ||
                  device.helperServiceEnabled === false ||
                  helperOutdated);
              const setupNote = setup.error
                ? {
                    text: t(
                      "settings.android.helper.setupFailed",
                      "安装失败：{{message}}",
                      { message: setup.error },
                    ),
                    warn: true,
                  }
                : setup.result
                  ? setup.result.outcome === "current"
                    ? {
                        text: t(
                          "settings.android.helper.newerNote",
                          "这台手机上的版本比当前应用更新，已保留，无需操作。",
                        ),
                        warn: false,
                      }
                    : setup.result.outcome === "installed"
                      ? {
                          text: t(
                            "settings.android.helper.installedNote",
                            "已安装。若无障碍服务没有自动开启，请在「设置 → 无障碍」中打开 Craft Helper。",
                          ),
                          warn: false,
                        }
                      : {
                          text: setup.result.needsUninstall
                            ? t(
                                "settings.android.helper.pushedNoteUninstall",
                                "已复制到手机的下载目录。请先卸载手机上的旧版 Craft Helper，再打开下载目录里的安装包，最后在「设置 → 无障碍」中开启。",
                              )
                            : t(
                                "settings.android.helper.pushedNote",
                                "已复制到手机的下载目录。请在手机上打开它完成安装，然后在「设置 → 无障碍」中开启 Craft Helper。",
                              ),
                          warn: true,
                        }
                  : null;

              return (
                <div key={device.serial} className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Smartphone className="h-4 w-4 shrink-0 text-foreground/60" />
                    <span className="min-w-0 truncate text-sm font-medium">
                      {device.model ?? device.serial}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                      {device.serial}
                    </span>
                    <span
                      className={cn(
                        "ml-auto shrink-0 text-[11px]",
                        usable
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400",
                      )}
                    >
                      {stateLabel(device.state)}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 pl-6 text-[12px] text-muted-foreground">
                    <span>
                      {t("settings.android.device.connection", "连接方式")}:{" "}
                      {device.transport === "usb"
                        ? t("settings.android.transport.usb", "USB")
                        : t("settings.android.transport.tcp", "网络")}
                    </span>
                    {device.androidVersion && (
                      <span>
                        {t("settings.android.device.version", "系统版本")}:
                        Android {device.androidVersion}
                      </span>
                    )}
                    {usable && device.helperInstalled !== null && (
                      <span>
                        {t("settings.android.helper", "无障碍助手")}:{" "}
                        {device.helperInstalled
                          ? helperOutdated
                            ? t(
                                "settings.android.helper.versionBehind",
                                "可升级（{{version}} → {{latest}}）",
                                {
                                  version: device.helperVersion,
                                  latest: device.helperLatestVersion,
                                },
                              )
                            : device.helperServiceEnabled
                              ? t("settings.android.helper.ready", "就绪")
                              : t(
                                  "settings.android.helper.notEnabled",
                                  "未开启",
                                )
                          : t("settings.android.helper.notInstalled", "未安装")}
                      </span>
                    )}
                    {/* The keyboard is the other half of "can I type on this phone": one is the
                        tree and the field write, the other is whether the phone's own keyboard
                        covers the picture. Shown only when the helper exists — before that our
                        input method is not installed and "not selected" would read as a fault. */}
                    {usable && device.imeSelected !== null && (
                      <span>
                        {t("settings.android.device.ime", "输入法")}:{" "}
                        {device.imeSelected
                          ? t("settings.android.device.imeCraft", "Craft 输入法")
                          : t("settings.android.device.imeOther", "其他输入法")}
                      </span>
                    )}
                  </div>
                  {hint && (
                    <p className="mt-1 pl-6 text-[12px] text-amber-600 dark:text-amber-400">
                      {hint}
                    </p>
                  )}
                  {/* One action, named for what is missing. Two buttons — 「开启无障碍服务」 and
                      「无障碍设置」 — appeared side by side for the same goal, and the person had to
                      work out which one actually turns the service on (用户报告). The action runs
                      the setup, and when the ROM will not let it finish, it opens the page itself;
                      「输入法设置」 stays separate because it is a different destination. */}
                  {usable && (
                    <div className="mt-1.5 flex flex-wrap gap-2 pl-6">
                    {needsHelperSetup && (
                      <button
                        type="button"
                        onClick={() => void setupHelper(device.serial)}
                        disabled={setup.busy}
                        className="h-7 inline-flex items-center gap-1 rounded-md border border-border px-2 text-[12px] disabled:opacity-40 hover:bg-foreground/[0.03]"
                      >
                        {setup.busy && (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        )}
                        {setup.busy
                          ? t("settings.android.helper.working", "处理中…")
                          : device.helperInstalled === false
                            ? t("settings.android.helper.install", "安装到手机")
                            : helperOutdated
                              ? t("settings.android.helper.upgrade", "升级")
                              : t(
                                  "settings.android.helper.enable",
                                  "开启无障碍服务",
                                )}
                      </button>
                    )}
                      {/* The input method ships inside the helper: without the package there is
                          nothing to select, so the entry waits for it instead of opening an empty
                          list. */}
                      {device.helperInstalled === true && (
                        <button
                          type="button"
                          onClick={() => void openOnPhone(device.serial, "ime")}
                          className="h-7 inline-flex items-center rounded-md border border-border px-2 text-[12px] hover:bg-foreground/[0.03]"
                        >
                          {t("settings.android.open.ime", "输入法设置")}
                        </button>
                      )}
                    </div>
                  )}
                  {opened?.serial === device.serial && (
                    <p className="mt-1 pl-6 text-[12px] text-muted-foreground">{opened.text}</p>
                  )}
                  {setupNote && (
                    <p
                      className={cn(
                        "mt-1 pl-6 text-[12px]",
                        setupNote.warn
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-muted-foreground",
                      )}
                    >
                      {setupNote.text}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </SettingsCard>
  );
}
