/**
 * ToolsSettingsPage
 *
 * What this machine lets the agent drive, side by side: the built-in browser (with the profiles
 * its windows sign into), desktop control, and the attached phone (with its device check).
 *
 * The browser and the two device switches used to share one "Device access" card with the phone;
 * each is its own section now, because the phone's section also answers "why can't it connect".
 *
 * The profile registry used to be a page of its own while the built-in-browser switch lived under
 * App → Tools. Both answer one question — which tools this machine offers — so they live together
 * here, in one settings entry instead of two.
 *
 * Which profile a *workspace* or a *project* works in is a default, chosen in those pages; this
 * page only manages what exists.
 */

import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAtomValue, useSetAtom } from "jotai";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { PanelHeader } from "@/components/app-shell/PanelHeader";
import { ScrollArea } from "@/components/ui/scroll-area";
import { HeaderMenu } from "@/components/ui/HeaderMenu";
import { routes } from "@/lib/navigate";
import type { DetailsPageMeta } from "@/lib/navigation-registry";
import {
  SettingsSection,
  SettingsCard,
  SettingsToggle,
} from "@/components/settings";
import { AndroidDeviceCheck } from "@/components/device/AndroidDeviceCheck";
import { isMac } from "@/lib/platform";
import {
  DEFAULT_BROWSER_PROFILE_ID,
  browserProfilesAtom,
  refreshBrowserProfilesAtom,
} from "@/atoms/browser-profiles";

export const meta: DetailsPageMeta = {
  navigator: "settings",
  slug: "tools",
};

export default function ToolsSettingsPage() {
  const { t } = useTranslation();
  const profiles = useAtomValue(browserProfilesAtom);
  const refreshProfiles = useSetAtom(refreshBrowserProfilesAtom);

  // Tools state
  const [browserToolEnabled, setBrowserToolEnabled] = useState(true);
  const [computerUseEnabled, setComputerUseEnabled] = useState(false);
  const [androidUseEnabled, setAndroidUseEnabled] = useState(false);

  // Profile editor state
  const [newName, setNewName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(
    null,
  );
  const [error, setError] = useState("");

  useEffect(() => {
    void refreshProfiles();
  }, [refreshProfiles]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [browserOn, computerOn, androidOn] = await Promise.all([
          window.electronAPI.getBrowserToolEnabled(),
          window.electronAPI.getComputerUseEnabled(),
          window.electronAPI.getAndroidUseEnabled(),
        ]);
        if (cancelled) return;
        setBrowserToolEnabled(browserOn);
        setComputerUseEnabled(computerOn);
        setAndroidUseEnabled(androidOn);
      } catch (cause) {
        console.error("Failed to load tool settings:", cause);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleBrowserToolEnabledChange = useCallback(
    async (enabled: boolean) => {
      setBrowserToolEnabled(enabled);
      await window.electronAPI.setBrowserToolEnabled(enabled);
    },
    [],
  );

  const handleComputerUseEnabledChange = useCallback(
    async (enabled: boolean) => {
      // Main is told as part of this call: turning it off releases a held desktop now, and turning
      // it on makes the driver probe while still withholding every OS permission prompt until the
      // first real command.
      setComputerUseEnabled(enabled);
      await window.electronAPI.setComputerUseEnabled(enabled);
    },
    [],
  );

  const handleAndroidUseEnabledChange = useCallback(
    async (enabled: boolean) => {
      setAndroidUseEnabled(enabled);
      await window.electronAPI.setAndroidUseEnabled(enabled);
    },
    [],
  );

  const run = useCallback(
    async (action: () => Promise<unknown>) => {
      setError("");
      try {
        await action();
        await refreshProfiles();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
      }
    },
    [refreshProfiles],
  );

  const create = useCallback(async () => {
    const name = newName.trim();
    if (!name) return;
    await run(async () => {
      await window.electronAPI.browserProfiles.create(name);
      setNewName("");
    });
  }, [newName, run]);

  const saveRename = useCallback(async () => {
    if (!renamingId) return;
    const name = renameValue.trim();
    if (!name) return;
    await run(async () => {
      await window.electronAPI.browserProfiles.rename(renamingId, name);
      setRenamingId(null);
      setRenameValue("");
    });
  }, [renamingId, renameValue, run]);

  const remove = useCallback(
    async (id: string) => {
      await run(async () => {
        await window.electronAPI.browserProfiles.delete(id);
        setConfirmingDeleteId(null);
      });
    },
    [run],
  );

  return (
    <div className="h-full flex flex-col">
      <PanelHeader
        title={t("settings.tools.title", "Tools")}
        actions={<HeaderMenu route={routes.view.settings("tools")} />}
      />
      <div className="flex-1 min-h-0 mask-fade-y">
        <ScrollArea className="h-full">
          <div className="px-5 py-7 max-w-3xl mx-auto">
            {/* Browser and its profiles belong together; the two device sections each stand
                alone, so every section below the pair is separated by the wider gap. */}
            <div className="space-y-14">
              <div className="space-y-8">
                {/* Browser */}
                <SettingsSection title={t("settings.browser.title", "Browser")}>
                  <SettingsCard>
                    <SettingsToggle
                      label={t("settings.tools.builtInBrowser")}
                      description={t("settings.tools.builtInBrowserDesc")}
                      checked={browserToolEnabled}
                      onCheckedChange={handleBrowserToolEnabledChange}
                    />
                  </SettingsCard>
                </SettingsSection>

                {/* Profiles */}
                <SettingsSection
                  title={t("settings.browser.profiles", "Profiles")}
                  description={t(
                    "settings.browser.profilesDesc",
                    "Each profile keeps its own sign-ins, so the same site can be signed in to different accounts. A workspace or conversation chooses which one to use.",
                  )}
                >
                  <SettingsCard>
                    <div className="divide-y divide-border/50">
                      {profiles.map((profile) => {
                        const isDefault =
                          profile.id === DEFAULT_BROWSER_PROFILE_ID;
                        const renaming = renamingId === profile.id;
                        return (
                          <div key={profile.id}>
                            <div className="flex items-center gap-2 px-4 py-3">
                              {renaming ? (
                                <>
                                  <input
                                    autoFocus
                                    value={renameValue}
                                    onChange={(event) =>
                                      setRenameValue(event.target.value)
                                    }
                                    onKeyDown={(event) => {
                                      if (event.key === "Enter")
                                        void saveRename();
                                      if (event.key === "Escape")
                                        setRenamingId(null);
                                    }}
                                    className="flex-1 min-w-0 h-8 rounded-md border border-border bg-background px-2 text-sm"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => void saveRename()}
                                    className="h-8 w-8 inline-flex items-center justify-center rounded-md hover:bg-foreground/[0.05]"
                                    aria-label={t(
                                      "settings.browser.save",
                                      "Save",
                                    )}
                                  >
                                    <Check className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setRenamingId(null)}
                                    className="h-8 w-8 inline-flex items-center justify-center rounded-md hover:bg-foreground/[0.05]"
                                    aria-label={t(
                                      "settings.browser.cancel",
                                      "Cancel",
                                    )}
                                  >
                                    <X className="h-4 w-4" />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <span className="flex-1 min-w-0 truncate text-sm">
                                    {profile.name}
                                  </span>
                                  {isDefault && (
                                    <span className="shrink-0 rounded-[4px] bg-foreground/[0.06] px-1.5 py-0.5 text-[10px] text-foreground/60">
                                      {t(
                                        "settings.browser.builtIn",
                                        "Built-in",
                                      )}
                                    </span>
                                  )}
                                  {!isDefault && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setRenamingId(profile.id);
                                          setRenameValue(profile.name);
                                        }}
                                        className="h-8 w-8 inline-flex items-center justify-center rounded-md text-foreground/60 hover:bg-foreground/[0.05] hover:text-foreground"
                                        aria-label={t(
                                          "settings.browser.rename",
                                          "Rename",
                                        )}
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setConfirmingDeleteId(profile.id)
                                        }
                                        className="h-8 w-8 inline-flex items-center justify-center rounded-md text-foreground/60 hover:bg-foreground/[0.05] hover:text-foreground"
                                        aria-label={t(
                                          "settings.browser.delete",
                                          "Delete",
                                        )}
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </>
                                  )}
                                </>
                              )}
                            </div>

                            {confirmingDeleteId === profile.id && (
                              <div
                                className="border-t border-border/50 bg-destructive/[0.04] px-4 py-2.5"
                                onKeyDown={(event) => {
                                  if (event.key === "Escape")
                                    setConfirmingDeleteId(null);
                                }}
                              >
                                <p className="text-[12px] font-medium text-destructive">
                                  {t(
                                    "settings.browser.confirmDelete",
                                    "Delete?",
                                  )}
                                </p>
                                <p className="mt-1 text-[12px] text-foreground/70">
                                  {t(
                                    "settings.browser.deleteNote",
                                    "Deleting it keeps its sign-ins on this computer. Workspaces or conversations still using it will switch to Default.",
                                  )}
                                </p>
                                <div className="mt-2 flex justify-end gap-2">
                                  <button
                                    type="button"
                                    autoFocus
                                    onClick={() => setConfirmingDeleteId(null)}
                                    className="h-8 rounded-md border border-border px-2.5 text-[13px] hover:bg-foreground/[0.03]"
                                  >
                                    {t("settings.browser.cancel", "Cancel")}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void remove(profile.id)}
                                    className="h-8 rounded-md bg-destructive/10 px-2.5 text-[13px] text-destructive hover:bg-destructive/15"
                                  >
                                    {t("settings.browser.delete", "Delete")}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2 border-t border-border/50 px-4 py-3">
                      <input
                        value={newName}
                        onChange={(event) => setNewName(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") void create();
                        }}
                        placeholder={t(
                          "settings.browser.namePlaceholder",
                          "Profile name",
                        )}
                        className="flex-1 min-w-0 h-8 rounded-md border border-border bg-background px-2 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => void create()}
                        disabled={!newName.trim()}
                        className="h-8 inline-flex items-center gap-1 rounded-md border border-border px-2.5 text-[13px] disabled:opacity-40 hover:bg-foreground/[0.03]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {t("settings.browser.addProfile", "New profile")}
                      </button>
                    </div>

                    {error && (
                      <p className="px-4 pb-3 text-[12px] text-destructive">
                        {error}
                      </p>
                    )}
                  </SettingsCard>
                </SettingsSection>
              </div>

              {/* Desktop control */}
              <SettingsSection title={t("settings.desktop.title", "Computer control")}>
                <SettingsCard>
                  <SettingsToggle
                    label={t("settings.tools.desktopControl")}
                    description={
                      isMac
                        ? t("settings.tools.desktopControlDesc")
                        : t("settings.tools.desktopControlDescWindows")
                    }
                    checked={computerUseEnabled}
                    onCheckedChange={handleComputerUseEnabledChange}
                  />
                </SettingsCard>
              </SettingsSection>

              {/* Android phone */}
              <SettingsSection
                title={t("settings.android.title", "Android phone")}
              >
                <SettingsCard>
                  <SettingsToggle
                    label={t("settings.tools.androidDevice")}
                    description={t("settings.tools.androidDeviceDesc")}
                    checked={androidUseEnabled}
                    onCheckedChange={handleAndroidUseEnabledChange}
                  />
                </SettingsCard>
                <AndroidDeviceCheck />
              </SettingsSection>
            </div>
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}
