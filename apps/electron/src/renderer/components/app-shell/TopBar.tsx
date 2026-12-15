/**
 * TopBar - Persistent top bar above all panels (Slack-style)
 *
 * Layout: [Sidebar] [Menu] [Back] [Forward] [Workspace selector] ... [Browser] [+] [Help]
 *
 * Fixed at top of window, 48px tall.
 * macOS: offset left to avoid stoplight controls.
 */

import { useTranslation } from "react-i18next"
import { useAtomValue } from "jotai"
import * as Icons from "lucide-react"
import { Tooltip, TooltipTrigger, TooltipContent } from "@craft-agent/ui"
import { PanelLeftRounded } from "../icons/PanelLeftRounded"
import { TopBarButton } from "../ui/TopBarButton"
import { cn } from "@/lib/utils"
import { isMac, isWebUI, titleBarCaptionInset } from "@/lib/platform"
import { useActionLabel } from "@/actions"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  StyledDropdownMenuContent,
  StyledDropdownMenuItem,
  StyledDropdownMenuSeparator,
} from "@/components/ui/styled-dropdown"
import type { SettingsMenuItem } from "../../../shared/menu-schema"
import { BrowserTabStrip } from "../browser/BrowserTabStrip"
import { AndroidTopBarControl } from "../device/AndroidTopBarControl"
import { DesktopTopBarControl } from "../desktop/DesktopTopBarControl"
import { windowIsRemoteAtom } from "@/atoms/window-mode"
import type { Workspace } from "../../../shared/types"
import { WorkspaceSwitcher } from "./WorkspaceSwitcher"
import { CompactWorkspaceSwitcher } from "./CompactWorkspaceSwitcher"
import { RemoteHostBadge } from "./RemoteHostBadge"
import { getDocUrl } from "@craft-agent/shared/docs/doc-links"
import { AppMenu } from "../AppMenu"
import type { TabRef } from "@craft-agent/shared/mentions"

interface TopBarProps {
  workspaces: Workspace[]
  activeWorkspaceId: string | null
  onSelectWorkspace: (workspaceId: string, openInNewWindow?: boolean) => void | Promise<void>
  workspaceUnreadMap?: Record<string, boolean>
  onWorkspaceCreated?: (workspace: Workspace) => void
  onWorkspaceRemoved?: () => void
  activeSessionId?: string | null
  onNewChat: () => void
  onNewWindow?: () => void
  /** Open the "Connect to Server…" dialog in the menu — a hub window is an action. */
  onConnectServer?: () => void
  onOpenSettings: () => void
  onOpenSettingsSubpage: (subpage: SettingsMenuItem['id']) => void
  onOpenKeyboardShortcuts: () => void
  onOpenStoredUserPreferences: () => void
  onBack: () => void
  onForward: () => void
  canGoBack: boolean
  canGoForward: boolean
  onToggleSidebar: () => void
  onToggleFocusMode: () => void
  onAddSessionPanel: () => void
  /**
   * Open the workspace's browser, or the window of the profile named.
   *
   * A window is a profile (one per workspace and profile), so choosing an account here is
   * choosing which window to bring up — and opening it when it does not exist yet.
   */
  onAddBrowserPanel: (profileId?: string) => void
  /** Open the phone attached to this machine, as a pane. */
  onOpenAndroidPane: () => void
  /** Open this machine's desktop, as a pane. */
  onOpenDesktopPane: () => void
  /** Hand one of a browser window's tabs to a conversation, as a composer chip. */
  onAddTabToConversation?: (tab: TabRef) => void
  /** When true, hides controls that don't apply in compact/mobile layout */
  isCompact?: boolean
}

export function TopBar({
  workspaces,
  activeWorkspaceId,
  onSelectWorkspace,
  workspaceUnreadMap,
  onWorkspaceCreated,
  onWorkspaceRemoved,
  activeSessionId,
  onNewChat,
  onNewWindow,
  onConnectServer,
  onOpenSettings,
  onOpenSettingsSubpage,
  onOpenKeyboardShortcuts,
  onOpenStoredUserPreferences,
  onBack,
  onForward,
  canGoBack,
  canGoForward,
  onToggleSidebar,
  onToggleFocusMode,
  onAddSessionPanel,
  onAddBrowserPanel,
  onOpenAndroidPane,
  onOpenDesktopPane,
  onAddTabToConversation,
  isCompact,
}: TopBarProps) {
  const { t } = useTranslation()
  /** No local browser window to raise: a remote window's browser and the webui's are the server's. */
  const isRemoteWindow = useAtomValue(windowIsRemoteAtom)
  const usesServerBrowser = isRemoteWindow || isWebUI

  const goBackHotkey = useActionLabel('nav.goBackAlt').hotkey
  const goForwardHotkey = useActionLabel('nav.goForwardAlt').hotkey

  // Stoplight padding clears macOS traffic-light controls, which only exist
  // in the Electron desktop window. The webui runs in a regular browser tab
  // and has no traffic lights regardless of host OS — collapse to a normal
  // 12px inset so the logo sits at the edge.
  const menuLeftPadding = isMac && !isWebUI ? 86 : 12

  return (
    <div
      className="fixed top-0 left-0 right-0 z-panel titlebar-drag-region"
      style={{ height: 'var(--topbar-height)' }}
    >
      {/* On Windows the OS paints the caption buttons over this bar's right end, so
          the whole row steps left of that strip (see titleBarCaptionInset). */}
      <div
        className="flex h-full w-full items-center justify-between gap-2"
        style={{ paddingRight: titleBarCaptionInset || undefined }}
      >
      {/* === LEFT: Sidebar + Menu + Navigation + Workspace === */}
      {/* Keep this container draggable. Only individual interactive controls should use titlebar-no-drag. */}
      {/* In compact mode the right slot collapses to just the browser globe, so the
          pill only needs edge padding when that globe isn't there at all. */}
      <div
        className="pointer-events-auto flex min-w-0 flex-1 items-center gap-1"
        style={{ paddingLeft: menuLeftPadding, paddingRight: isCompact && !usesServerBrowser ? 12 : 0 }}
      >
        <div className="flex items-center gap-1">
        {!isCompact && (
        <Tooltip>
          <TooltipTrigger asChild>
            <TopBarButton onClick={onToggleSidebar} aria-label={t("menu.toggleSidebar")}>
              <PanelLeftRounded className="h-[18px] w-[18px] text-foreground/70" />
            </TopBarButton>
          </TooltipTrigger>
          <TooltipContent side="bottom">{t("menu.toggleSidebar")}</TooltipContent>
        </Tooltip>
        )}

        <AppMenu
          onNewChat={onNewChat}
          onNewWindow={onNewWindow}
          onConnectServer={onConnectServer}
          onOpenSettings={onOpenSettings}
          onOpenSettingsSubpage={onOpenSettingsSubpage}
          onOpenKeyboardShortcuts={onOpenKeyboardShortcuts}
          onOpenStoredUserPreferences={onOpenStoredUserPreferences}
          onToggleSidebar={onToggleSidebar}
          onToggleFocusMode={onToggleFocusMode}
        />
        </div>

        {/* Back / Forward / Workspace selector (moved from center).
            In compact mode the back/forward buttons are dropped — the iOS-style
            drill-in chevron in PanelHeader plus the browser's native back gesture
            cover that affordance, and the freed width lets the workspace pill
            actually fit on phone-width viewports. */}
        <div className={cn("flex min-w-0 items-center gap-1.5", isCompact ? "flex-1" : "w-[clamp(220px,42vw,640px)]")}>
          {!isCompact && (
            <>
              <Tooltip>
                <TooltipTrigger asChild>
                  <TopBarButton onClick={onBack} disabled={!canGoBack} aria-label={t("common.back")}>
                    <Icons.ChevronLeft className="h-[18px] w-[18px] text-foreground/70" strokeWidth={1.5} />
                  </TopBarButton>
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("common.back")} {goBackHotkey}</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <TopBarButton onClick={onForward} disabled={!canGoForward} aria-label={t("common.forward")}>
                    <Icons.ChevronRight className="h-[18px] w-[18px] text-foreground/70" strokeWidth={1.5} />
                  </TopBarButton>
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("common.forward")} {goForwardHotkey}</TooltipContent>
              </Tooltip>
            </>
          )}

          <div className="min-w-0 flex-1">
            {isCompact ? (
              <CompactWorkspaceSwitcher
                workspaces={workspaces}
                activeWorkspaceId={activeWorkspaceId}
                onSelect={onSelectWorkspace}
                onWorkspaceCreated={onWorkspaceCreated}
                onWorkspaceRemoved={onWorkspaceRemoved}
                workspaceUnreadMap={workspaceUnreadMap}
              />
            ) : (
              <WorkspaceSwitcher
                variant="topbar"
                workspaces={workspaces}
                activeWorkspaceId={activeWorkspaceId}
                onSelect={onSelectWorkspace}
                onWorkspaceCreated={onWorkspaceCreated}
                onWorkspaceRemoved={onWorkspaceRemoved}
                workspaceUnreadMap={workspaceUnreadMap}
              />
            )}
          </div>

          {/* Which server this window is on — nothing in a local window. */}
          <RemoteHostBadge
            compact={isCompact}
            onOpenSettings={() => onOpenSettingsSubpage('server')}
          />
        </div>
      </div>

      {/* === COMPACT RIGHT: the browser stays on the right edge, same as desktop === */}
      {isCompact && usesServerBrowser && (
        <div
          className="pointer-events-auto flex shrink-0 items-center justify-end"
          style={{ paddingRight: 12 }}
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <TopBarButton
                aria-label={t('browser.openBrowser')}
                className="h-7 w-7 rounded-lg"
                onClick={() => onAddBrowserPanel()}
              >
                <Icons.Globe className="h-4 w-4 text-foreground/70" strokeWidth={1.5} />
              </TopBarButton>
            </TooltipTrigger>
            <TooltipContent side="bottom">{t('browser.openBrowser')}</TooltipContent>
          </Tooltip>
        </div>
      )}

      {/* === RIGHT: browser + new conversation + help === */}
      {!isCompact && (
      <div className="flex min-w-0 shrink-0 items-center justify-end gap-1.5" style={{ paddingRight: 12 }}>
        {/*
          The browser, as one control: the window in use on the trigger, and every window, every
          profile and the settings page inside its menu. It used to be a row of badges plus a
          globe — the same jobs in two places, and a "+N" menu for the windows that did not fit.
          `onAddBrowserPanel` keeps the open-in-a-profile call (and its failure toast) in AppShell.

          The same control serves a window the person only watches (a remote window, the webui):
          the management is the server's either way — profiles, tabs, terminate — and `viewerOnly`
          changes just what "show" means, since there is no window on this machine to raise.
        */}
        {/* One gap for the whole group: the browser control, the conversation button and help
            are evenly spaced. 4px read as flush and 8px as a seam; 6px is the middle. */}
        <div className="min-w-0">
          <BrowserTabStrip
            activeSessionId={activeSessionId}
            onAddTabToConversation={onAddTabToConversation}
            onOpenBrowser={onAddBrowserPanel}
            viewerOnly={usesServerBrowser}
          />
        </div>

        {/* This machine's desktop, watched as a pane — to the left of the phone. Shown in the
            webui too: the browser client streams the host's desktop through the WS server. */}
        <DesktopTopBarControl onOpenPane={onOpenDesktopPane} />

        {/* The phone attached to this machine. Choosing which one this conversation drives is a
            conversation-level act, so it lives in this menu beside the browser one. */}
        <AndroidTopBarControl sessionId={activeSessionId ?? null} onOpenPane={onOpenAndroidPane} />

        {/* New conversation in the panel. */}
        <Tooltip>
          <TooltipTrigger asChild>
            <TopBarButton onClick={onAddSessionPanel} aria-label={t("session.newSessionInPanel")} className="h-7 w-7 rounded-lg">
              <Icons.MessageSquarePlus className="h-4 w-4 text-foreground/70" strokeWidth={1.5} />
            </TopBarButton>
          </TooltipTrigger>
          <TooltipContent side="bottom">{t("session.newSessionInPanel")}</TooltipContent>
        </Tooltip>

        {/* Help button */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <TopBarButton aria-label={t("menu.helpAndDocs")} className="h-7 w-7 rounded-lg">
              <Icons.HelpCircle className="h-4 w-4 text-foreground/70" strokeWidth={1.5} />
            </TopBarButton>
          </DropdownMenuTrigger>
          <StyledDropdownMenuContent align="end" minWidth="min-w-48">
            <StyledDropdownMenuItem onClick={() => window.electronAPI.openUrl(getDocUrl('sources'))}>
              <Icons.DatabaseZap className="h-3.5 w-3.5" />
              <span className="flex-1">{t("sidebar.sources")}</span>
              <Icons.ExternalLink className="h-3 w-3 text-muted-foreground" />
            </StyledDropdownMenuItem>
            <StyledDropdownMenuItem onClick={() => window.electronAPI.openUrl(getDocUrl('skills'))}>
              <Icons.Zap className="h-3.5 w-3.5" />
              <span className="flex-1">{t("sidebar.skills")}</span>
              <Icons.ExternalLink className="h-3 w-3 text-muted-foreground" />
            </StyledDropdownMenuItem>
            <StyledDropdownMenuItem onClick={() => window.electronAPI.openUrl(getDocUrl('statuses'))}>
              <Icons.CheckCircle2 className="h-3.5 w-3.5" />
              <span className="flex-1">{t("sidebar.statuses")}</span>
              <Icons.ExternalLink className="h-3 w-3 text-muted-foreground" />
            </StyledDropdownMenuItem>
            <StyledDropdownMenuItem onClick={() => window.electronAPI.openUrl(getDocUrl('permissions'))}>
              <Icons.Settings className="h-3.5 w-3.5" />
              <span className="flex-1">{t("settings.permissions.title")}</span>
              <Icons.ExternalLink className="h-3 w-3 text-muted-foreground" />
            </StyledDropdownMenuItem>
            <StyledDropdownMenuItem onClick={() => window.electronAPI.openUrl(getDocUrl('automations'))}>
              <Icons.Webhook className="h-3.5 w-3.5" />
              <span className="flex-1">{t("sidebar.automations")}</span>
              <Icons.ExternalLink className="h-3 w-3 text-muted-foreground" />
            </StyledDropdownMenuItem>
            <StyledDropdownMenuItem onClick={() => window.electronAPI.openUrl(getDocUrl('messaging'))}>
              <Icons.MessageSquare className="h-3.5 w-3.5" />
              <span className="flex-1">{t("settings.messaging.title")}</span>
              <Icons.ExternalLink className="h-3 w-3 text-muted-foreground" />
            </StyledDropdownMenuItem>
            <StyledDropdownMenuSeparator />
            <StyledDropdownMenuItem onClick={() => window.electronAPI.openUrl('https://thecraftagents.com/docs')}>
              <Icons.ExternalLink className="h-3.5 w-3.5" />
              <span className="flex-1">{t("menu.allDocumentation")}</span>
            </StyledDropdownMenuItem>
          </StyledDropdownMenuContent>
        </DropdownMenu>
      </div>
      )}
      </div>
    </div>
  )
}
