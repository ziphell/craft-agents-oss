import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { i18n } from '@craft-agent/shared/i18n'
import { SESSION_MESSAGE_PAGE_SIZE } from '@craft-agent/shared/sessions/message-page'
import { useTheme } from '@/hooks/useTheme'
import type { ThemeOverrides } from '@config/theme'
import { useSetAtom, useStore, useAtomValue, useAtom } from 'jotai'
import type { Session, Workspace, SessionEvent, Message, FileAttachment, StoredAttachment, PermissionRequest, CredentialRequest, CredentialResponse, SetupNeeds, SessionStatus, NewChatActionParams, ContentBadge, LlmConnectionWithStatus, PermissionModeState } from '../shared/types'
import type { SessionDraft, DraftAttachmentRef } from '@craft-agent/shared/config'
import type { SessionOptions, SessionOptionUpdates } from './hooks/useSessionOptions'
import { defaultSessionOptions, mergeSessionOptions } from './hooks/useSessionOptions'
import { generateMessageId } from '../shared/types'
import { useEventProcessor } from './event-processor'
import type { AgentEvent, Effect } from './event-processor'
import { AppShell } from '@/components/app-shell/AppShell'
import { WindowControls } from '@/components/app-shell/WindowControls'
import { AppShellProvider, type AppShellContextType } from '@/context/AppShellContext'
import { parseRouteToNavigationState } from '../shared/route-parser'
import { OnboardingWizard, ReauthScreen } from '@/components/onboarding'
import { WorkspacePicker } from '@/components/workspace'
import { RemoteUnreachableScreen } from '@/components/remote/RemoteUnreachableScreen'
import { ResetConfirmationDialog } from '@/components/ResetConfirmationDialog'
import { SplashScreen } from '@/components/SplashScreen'
import { TooltipProvider } from '@craft-agent/ui'
import { FocusProvider } from '@/context/FocusContext'
import { ModalProvider } from '@/context/ModalContext'
import { DismissibleLayerProvider } from '@/context/DismissibleLayerContext'
import { useWindowCloseHandler } from '@/hooks/useWindowCloseHandler'
import { useOnboarding } from '@/hooks/useOnboarding'
import { useNotifications } from '@/hooks/useNotifications'
import { useSession } from '@/hooks/useSession'
import { useUpdateChecker } from '@/hooks/useUpdateChecker'
import { NavigationProvider } from '@/contexts/NavigationContext'
import { navigate, routes } from './lib/navigate'
import { attachmentFromContentRef, toDraftRef } from './lib/drafts'
import { readServerAttachment } from './lib/server-attachments'
import { stripMarkdown } from './utils/text'
import { coerceInputText, appendRestoredInput } from './lib/input-text'
import { getSessionsToRefreshAfterStaleReconnect } from './lib/reconnect-recovery'
import { formatSessionLoadFailure, shouldTreatSessionLoadFailureAsTransportFallback } from './lib/session-load'
import { extractWorkspaceSlugFromPath } from '@craft-agent/shared/utils/workspace-slug'
import { DEFAULT_THINKING_LEVEL } from '@craft-agent/shared/agent/thinking-levels'
import {
  HTML_PREVIEW_ROUTE_BASE,
  encodePreviewFolder,
  previewFolderOf,
} from '@craft-agent/shared/html-preview'
import { initRendererPerf } from './lib/perf'
import {
  initializeSessionsAtom,
  addSessionAtom,
  removeSessionAtom,
  updateSessionAtom,
  replaceLoadedSessionAtom,
  resetSessionUsageAtom,
  refreshSessionsMetadataAtom,
  sessionAtomFamily,
  sessionMetaMapAtom,
  sessionIdsAtom,
  loadedSessionsAtom,
  forceSessionMessagesReloadAtom,
  backgroundTasksAtomFamily,
  extractSessionMeta,
  windowWorkspaceIdAtom,
  type SessionMeta,
  type BackgroundTask,
} from '@/atoms/sessions'
import { sourcesAtom } from '@/atoms/sources'
import { skillsAtom } from '@/atoms/skills'
import { openBrowserViewAtom } from '@/atoms/browser-pane'
import { windowIsRemoteAtom, windowServerScopeAtom, windowRemoteTargetAtom } from '@/atoms/window-mode'
import {
  showBackgroundFinishedChipAtom,
  pushBackgroundFinishedAtom,
} from '@/atoms/background-finished'
import { visibleSessionIdsAtom, panelStackAtom, focusedPanelIdAtom } from '@/atoms/panel-stack'
import { getSessionTitle } from '@/utils/session'
import { extractBadges } from '@/lib/mentions'
import { dispatchFocusInputEvent, dispatchRestoreInput } from '@/components/app-shell/input/focus-input-events'
import { getDefaultStore } from 'jotai'
import {
  ShikiThemeProvider,
  PlatformProvider,
  ImagePreviewOverlay,
  PDFPreviewOverlay,
  OfficePreviewOverlay,
  CodePreviewOverlay,
  MarkdownFileOverlay,
  JSONPreviewOverlay,
  DrawioOverlay,
  XmindOverlay,
  HTMLPreviewOverlay,
  classifyFile,
  applyOfficeEdit,
  flushDocument,
  resolveMarkdownLinkTarget,
  type FileLinkClick,
} from '@craft-agent/ui'
import { useLinkInterceptor, type FilePreviewState } from '@/hooks/useLinkInterceptor'
import { TimelinePreviewOverlay } from '@/components/edit/TimelinePreviewOverlay'
import { MediaPreviewOverlay } from '@/components/preview/MediaPreviewOverlay'
import { fileEditorRequestAtom } from '@/atoms/file-editor'
import { shouldOpenLinkInAppBrowser, shouldOpenFileInAppBrowser } from '@/lib/open-in-app-browser'
import { useTransportConnectionState } from '@/hooks/useTransportConnectionState'
import { useStaleSessionRecovery } from '@/hooks/useStaleSessionRecovery'
import { TransportConnectionBanner, shouldShowTransportConnectionBanner } from '@/components/app-shell/TransportConnectionBanner'
import { LinkActionMenu } from '@/components/app-shell/LinkActionMenu'
import { isPathConfirmed, markPathConfirmed } from '@/lib/confirmed-read-paths'
import {
  markBackgroundTaskSignal,
  markLiveBackgroundTasksOrphaned,
} from '@/components/app-shell/background-task-chip-state'
import { getFileManagerName, isWebUI } from '@/lib/platform'
import { copyInlineImage } from '@/lib/copy-inline-image'
import { rendererLog } from '@/lib/logger'
import { ActionRegistryProvider } from '@/actions'
import { toast } from 'sonner'

type AppState = 'loading' | 'onboarding' | 'reauth' | 'workspace-picker' | 'remote-unreachable' | 'ready'

/**
 * A remote window's setup state is answered by its hub, and a hub that is down may take the
 * transport's full connect timeout to say so. Cap the wait so the window reaches the
 * "cannot connect" screen instead of sitting on the splash screen.
 */
const REMOTE_SETUP_TIMEOUT_MS = 5000

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out after ${ms}ms`)), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

/** Type for the Jotai store returned by useStore() */
type JotaiStore = ReturnType<typeof getDefaultStore>

type SessionListRefreshOptions = {
  removeMissing?: boolean
  reason?: string
  selectedSessionId?: string | null
}

const SESSION_REFRESH_LOG_ID_LIMIT = 25

function summarizeIds(ids: Iterable<string>, limit = SESSION_REFRESH_LOG_ID_LIMIT) {
  const all = Array.from(ids)
  return {
    count: all.length,
    ids: all.slice(0, limit),
    truncated: all.length > limit,
  }
}

/** What a right click has selected — a text field's own range, or the document's selection. */
function selectionTextOf(event: { target: EventTarget | null }): string {
  const target = event.target as HTMLElement | null
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) {
    const { selectionStart, selectionEnd, value } = target
    if (selectionStart === null || selectionEnd === null || selectionEnd <= selectionStart) return ''
    return value.slice(selectionStart, selectionEnd)
  }
  return window.getSelection()?.toString() ?? ''
}

/**
 * The same selection as markup, for the clipboard's second flavour. A text field has none — its
 * value is what the platform copies — so the menu offers only the text there.
 */
function selectionHtmlOf(target: HTMLElement | null): string | undefined {
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) return undefined
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0) return undefined
  const container = document.createElement('div')
  for (let index = 0; index < selection.rangeCount; index += 1) {
    container.appendChild(selection.getRangeAt(index).cloneContents())
  }
  return container.innerHTML || undefined
}

/** Where the caret/selection of an editable field was when its menu opened. */
type EditableSelection =
  | { kind: 'field'; start: number; end: number }
  | { kind: 'range'; range: Range }

/** The editable field a right click landed in, or null for ordinary document text. */
function editableFieldOf(target: HTMLElement | null): HTMLElement | null {
  const field = target?.closest('input, textarea, [contenteditable]')
  if (!(field instanceof HTMLElement)) return null
  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) return field
  return field.isContentEditable ? field : null
}

function editableSelectionOf(field: HTMLElement): EditableSelection | null {
  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
    if (field.selectionStart === null || field.selectionEnd === null) return null
    return { kind: 'field', start: field.selectionStart, end: field.selectionEnd }
  }
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0) return null
  return { kind: 'range', range: selection.getRangeAt(0).cloneRange() }
}

/**
 * Hand the field back the focus and caret the menu took.
 *
 * The command that follows (`cut`/`copy`/`paste`) acts on the focused element, so it has to be
 * the field — and on the selection the person right-clicked, not the menu's.
 */
function restoreEditableSelection(field: HTMLElement, saved: EditableSelection | null): void {
  field.focus({ preventScroll: true })
  if (!saved) return
  if (saved.kind === 'field') {
    if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
      field.setSelectionRange(saved.start, saved.end)
    }
    return
  }
  const selection = window.getSelection()
  if (!selection) return
  selection.removeAllRanges()
  selection.addRange(saved.range)
}

function workspaceDistribution(sessions: Iterable<{ workspaceId?: string }>): Record<string, number> {
  const distribution: Record<string, number> = {}
  for (const session of sessions) {
    const key = session.workspaceId || '(missing)'
    distribution[key] = (distribution[key] ?? 0) + 1
  }
  return distribution
}

/**
 * Helper to handle background task events from the agent.
 * Updates the backgroundTasksAtomFamily based on event type.
 * Extracted to avoid code duplication between streaming and non-streaming paths.
 */
function handleBackgroundTaskEvent(
  store: JotaiStore,
  sessionId: string,
  event: { type: string },
  agentEvent: unknown
): void {
  // Type guard for accessing properties
  const evt = agentEvent as Record<string, unknown>
  const backgroundTasksAtom = backgroundTasksAtomFamily(sessionId)

  if (event.type === 'task_backgrounded' && 'taskId' in evt && 'toolUseId' in evt) {
    const currentTasks = store.get(backgroundTasksAtom)
    const exists = currentTasks.some(t => t.toolUseId === evt.toolUseId)
    if (!exists) {
      const isWorkflow = evt.kind === 'workflow'
      const startTime = Date.now()
      store.set(backgroundTasksAtom, [
        ...currentTasks,
        {
          id: evt.taskId as string,
          type: isWorkflow ? ('workflow' as const) : ('agent' as const),
          toolUseId: evt.toolUseId as string,
          startTime,
          elapsedSeconds: 0,
          lastSignalAt: startTime,
          intent: evt.intent as string | undefined,
          status: 'running' as const,
          ...(isWorkflow ? { workflowId: evt.workflowId as string | undefined, agentsCompleted: 0 } : {}),
        },
      ])
    }
  } else if (event.type === 'workflow_agent_completed' && 'workflowId' in evt) {
    // One sub-agent of a running Workflow finished — bump the owning chip's count
    // and treat it as evidence that a stale workflow is still alive.
    const currentTasks = store.get(backgroundTasksAtom)
    const now = Date.now()
    store.set(backgroundTasksAtom, currentTasks.map(t =>
      t.type === 'workflow' && t.workflowId === evt.workflowId
        ? { ...markBackgroundTaskSignal(t, now), agentsCompleted: (t.agentsCompleted ?? 0) + 1 }
        : t
    ))
  } else if (event.type === 'shell_backgrounded' && 'shellId' in evt && 'toolUseId' in evt) {
    const currentTasks = store.get(backgroundTasksAtom)
    const exists = currentTasks.some(t => t.toolUseId === evt.toolUseId)
    if (!exists) {
      const startTime = Date.now()
      store.set(backgroundTasksAtom, [
        ...currentTasks,
        {
          id: evt.shellId as string,
          type: 'shell' as const,
          toolUseId: evt.toolUseId as string,
          startTime,
          elapsedSeconds: 0,
          lastSignalAt: startTime,
          intent: evt.intent as string | undefined,
          status: 'running' as const,
        },
      ])
    }
  } else if (event.type === 'task_progress' && 'toolUseId' in evt && 'elapsedSeconds' in evt) {
    const currentTasks = store.get(backgroundTasksAtom)
    const now = Date.now()
    store.set(backgroundTasksAtom, currentTasks.map(t =>
      t.toolUseId === evt.toolUseId
        ? { ...markBackgroundTaskSignal(t, now), elapsedSeconds: evt.elapsedSeconds as number }
        : t
    ))
  } else if (event.type === 'task_completed' && 'taskId' in evt) {
    // Transition the chip to a terminal status (keep it visible with a terminal
    // icon + click-through to output). The ActiveTasksBar auto-expiry ticker
    // prunes it after a short linger — we no longer remove it instantly, so the
    // user sees that the task finished rather than the chip just vanishing.
    const status = (evt.status as BackgroundTask['status']) ?? 'completed'
    const currentTasks = store.get(backgroundTasksAtom)
    store.set(backgroundTasksAtom, currentTasks.map(t =>
      t.id === evt.taskId
        ? {
            ...t,
            status,
            completedAt: Date.now(),
            outputFile: (evt.outputFile as string | undefined) ?? t.outputFile,
            summary: (evt.summary as string | undefined) ?? t.summary,
          }
        : t
    ))
  } else if (event.type === 'shell_killed' && 'shellId' in evt) {
    // Mark shell stopped (lingers briefly, then auto-expires) instead of vanishing.
    const currentTasks = store.get(backgroundTasksAtom)
    store.set(backgroundTasksAtom, currentTasks.map(t =>
      t.id === evt.shellId
        ? { ...t, status: 'stopped' as const, completedAt: Date.now() }
        : t
    ))
  } else if (event.type === 'tool_result' && 'toolUseId' in evt) {
    // Remove task when it completes - but NOT if this is the initial backgrounding result
    // Background tasks return immediately with agentId/shell_id/backgroundTaskId,
    // we should only remove when the task actually completes
    const result = typeof evt.result === 'string' ? evt.result : JSON.stringify(evt.result)
    // Older and current CLI wordings of "this task now runs in the background".
    const isBackgroundingResult = result && (
      /agentId:\s*[a-zA-Z0-9_-]+/.test(result) ||
      /shell_id:\s*[a-zA-Z0-9_-]+/.test(result) ||
      /"backgroundTaskId":\s*"[a-zA-Z0-9_-]+"/.test(result) ||
      /running in background with ID:\s*[a-zA-Z0-9_-]+/i.test(result) ||
      /backgrounded by user with ID:\s*[a-zA-Z0-9_-]+/i.test(result) ||
      /moved to the background \(ID:\s*[a-zA-Z0-9_-]+\)/i.test(result) ||
      /"resultType":\s*"task"/.test(result) ||
      /Monitor started \(task\s+[a-zA-Z0-9_-]+/.test(result)
    )
    if (!isBackgroundingResult) {
      const currentTasks = store.get(backgroundTasksAtom)
      store.set(backgroundTasksAtom, currentTasks.filter(t => t.toolUseId !== evt.toolUseId))
    }
  } else if (event.type === 'complete' || event.type === 'interrupted' || event.type === 'error') {
    // Orphan backstop: without keep-alive, turn teardown is authoritative evidence
    // that both running and uncertain/stale background tasks died with the SDK
    // subprocess. With keep-alive they may genuinely survive, so preserve them for
    // a later progress or task_completed signal.
    if (evt.backgroundTasksAlive === true) {
      return
    }
    const currentTasks = store.get(backgroundTasksAtom)
    const nextTasks = markLiveBackgroundTasksOrphaned(currentTasks, Date.now())
    if (nextTasks !== currentTasks) {
      store.set(backgroundTasksAtom, nextTasks)
    }
  }
}

function SessionLoadErrorScreen({
  message,
  onRetry,
}: {
  message: string
  onRetry: () => void
}) {
  const { t } = useTranslation()

  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="max-w-lg rounded-xl border border-border/50 bg-background shadow-minimal p-6 text-center">
        <h2 className="text-lg font-semibold text-foreground">{t("errors.failedToLoadSessions")}</h2>
        <p className="mt-2 text-sm text-foreground/60">
          {t("errors.failedToLoadSessionsDesc")}
        </p>
        <p className="mt-3 rounded-lg bg-foreground/5 px-3 py-2 text-left text-xs text-foreground/70 break-words">
          {message}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex h-8 items-center justify-center rounded-[8px] bg-foreground text-background px-3 text-sm font-medium hover:opacity-90 transition-opacity"
        >
          {t("errors.retryLoadingSessions")}
        </button>
      </div>
    </div>
  )
}

export default function App() {
  const { t } = useTranslation()

  // Initialize renderer perf tracking early (debug mode = running from source)
  // Uses useEffect with empty deps to run once on mount before any session switches
  useEffect(() => {
    window.electronAPI.isDebugMode().then((isDebug) => {
      initRendererPerf(isDebug)
    })
  }, [])

  // App state: loading -> check auth -> onboarding or ready
  const [appState, setAppState] = useState<AppState>('loading')
  const [setupNeeds, setSetupNeeds] = useState<SetupNeeds | null>(null)

  // Per-session Jotai atom setters for isolated updates
  // NOTE: No sessionsAtom - we don't store a Session[] array anywhere to prevent memory leaks
  // Instead we use:
  // - sessionMetaMapAtom for lightweight listing
  // - sessionAtomFamily(id) for individual session data
  const initializeSessions = useSetAtom(initializeSessionsAtom)
  const addSession = useSetAtom(addSessionAtom)
  const removeSession = useSetAtom(removeSessionAtom)
  const updateSessionDirect = useSetAtom(updateSessionAtom)
  const replaceLoadedSession = useSetAtom(replaceLoadedSessionAtom)
  const resetSessionUsage = useSetAtom(resetSessionUsageAtom)
  const store = useStore()

  // Helper to update a session by ID with partial fields
  // Uses per-session atom directly instead of updating an array
  const updateSessionById = useCallback((
    sessionId: string,
    updates: Partial<Session> | ((session: Session) => Partial<Session>)
  ) => {
    updateSessionDirect(sessionId, (prev) => {
      if (!prev) return prev
      const partialUpdates = typeof updates === 'function' ? updates(prev) : updates
      return { ...prev, ...partialUpdates }
    })
  }, [updateSessionDirect])

  const [workspaces, setWorkspaces] = useState<Workspace[]>([])
  // Window's workspace ID — shared atom so Root/ThemeProvider stays in sync on switch
  const [windowWorkspaceId, setWindowWorkspaceId] = useAtom(windowWorkspaceIdAtom)

  // A window bound to a hub (opened by Connect to Server…). Its workspace belongs to that hub,
  // and a switch re-points this window's connection in place (`switchRemoteWorkspace`) — the same
  // way VS Code Remote reopens a folder in the same window.
  const [isRemoteWindow, setIsRemoteWindow] = useState(false)
  /** Where an in-app page opens: a local window's own browser, or the server's (remote + webui). */
  const usesServerBrowser = isRemoteWindow || isWebUI
  const setWindowIsRemote = useSetAtom(windowIsRemoteAtom)
  const setWindowServerScope = useSetAtom(windowServerScopeAtom)
  const setWindowRemoteTarget = useSetAtom(windowRemoteTargetAtom)
  /** The viewer that shows a page opened on the workspace's server (remote window and webui). */
  const openBrowserView = useSetAtom(openBrowserViewAtom)
  useEffect(() => {
    if (window.electronAPI.getRuntimeEnvironment() !== 'electron') return
    let cancelled = false
    window.electronAPI.getClientMode()
      .then((info) => {
        if (cancelled) return
        setIsRemoteWindow(!!info.running)
        setWindowIsRemote(!!info.running)
        setWindowServerScope(info.running?.connectionId ?? null)
        setWindowRemoteTarget(info.running ?? null)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [setWindowIsRemote, setWindowServerScope, setWindowRemoteTarget])

  // A remote window names itself: its workspace lives on the hub, so main cannot look it up and
  // every remote window would otherwise be titled with just the app name.
  const remoteTarget = useAtomValue(windowRemoteTargetAtom)
  const activeWorkspaceName = useMemo(
    () => workspaces.find(w => w.id === windowWorkspaceId)?.name ?? null,
    [workspaces, windowWorkspaceId],
  )
  useEffect(() => {
    // A local window takes main's automatic title. A window that has just come back from a hub
    // still carries the "<workspace> — <server>" custom title, so this hands it back.
    if (!isRemoteWindow) {
      void window.electronAPI.setWindowTitle(null).catch(() => {})
      return
    }
    const label = [activeWorkspaceName, remoteTarget?.name].filter(Boolean).join(' — ')
    void window.electronAPI.setWindowTitle(label || null).catch(() => {
      // A title is a nicety; a window that cannot be renamed is still usable.
    })
  }, [isRemoteWindow, activeWorkspaceName, remoteTarget?.name])

  // The saved server can be edited from under a running window, and a window can move to a saved
  // server or back to this machine. All three arrive here: the preload has already re-pointed the
  // transport, so the window keeps its renderer while everything the previous target answered for
  // has to be replaced. `null` means "local again".
  //
  // The workspace list and the setup needs are the two answers no other effect refetches — a
  // transport swap is not a workspace switch, so nothing keyed on the workspace re-runs. Everything
  // else either follows `windowWorkspaceId` or is keyed by id and simply stops matching.
  useEffect(() => {
    const unsubscribe = window.electronAPI.onRemoteTargetChanged?.((target) => {
      setWindowRemoteTarget(target)
      setWindowServerScope(target?.connectionId ?? null)
      setIsRemoteWindow(!!target)
      setWindowIsRemote(!!target)
      window.electronAPI.getWorkspaces().then(setWorkspaces).catch((err: unknown) => {
        console.error('[App] Failed to reload workspaces for the new target:', err)
      })
      // A hub still waiting for onboarding has to say so here too, the way it would in a window
      // opened on it. The other direction is the wizard's own business, not this listener's.
      window.electronAPI.getSetupNeeds().then((needs) => {
        setSetupNeeds(needs)
        if (!needs.isFullyConfigured) setAppState('onboarding')
      }).catch((err: unknown) => {
        console.error('[App] Failed to read setup needs for the new target:', err)
      })
    })
    return () => { unsubscribe?.() }
  }, [setWindowRemoteTarget, setWindowServerScope, setWindowIsRemote])

  // Derive workspace slug for SDK skill qualification
  const windowWorkspaceSlug = useMemo(() => {
    if (!windowWorkspaceId) return null
    const workspace = workspaces.find(w => w.id === windowWorkspaceId)
    return workspace?.slug ?? windowWorkspaceId
  }, [windowWorkspaceId, workspaces])

  // Get initial sessionId and focused mode from URL params (for "Open in New Window" feature)
  const { initialSessionId, isFocusedMode, isFileWindow, fileWindowPath } = useMemo(() => {
    const params = new URLSearchParams(window.location.search)
    return {
      initialSessionId: params.get('sessionId'),
      isFocusedMode: params.get('focused') === 'true',
      // A file's own window (the works library's "open in its own window"): it shows that
      // file's preview and nothing else. The path is in the address rather than in a deep
      // link, so no route has to exist for "a file".
      isFileWindow: params.get('fileWindow') === 'true',
      fileWindowPath: params.get('filePath'),
    }
  }, [])

  // LLM connections with authentication status (for provider selection)
  const [llmConnections, setLlmConnections] = useState<LlmConnectionWithStatus[]>([])
  // Workspace default LLM connection (for new sessions)
  const [workspaceDefaultLlmConnection, setWorkspaceDefaultLlmConnection] = useState<string | undefined>()
  // Global default LLM connection slug (from app config)
  const [defaultLlmConnectionSlug, setDefaultLlmConnectionSlug] = useState<string | undefined>()

  // Derive connection default model override from the default LLM connection
  const defaultConnection = useMemo(() => {
    return llmConnections.find(c => c.slug === defaultLlmConnectionSlug) ?? null
  }, [llmConnections, defaultLlmConnectionSlug])

  const [menuNewChatTrigger, setMenuNewChatTrigger] = useState(0)
  // Permission requests per session (queue to handle multiple concurrent requests)
  const [pendingPermissions, setPendingPermissions] = useState<Map<string, PermissionRequest[]>>(new Map())
  // Credential requests per session (queue to handle multiple concurrent requests)
  const [pendingCredentials, setPendingCredentials] = useState<Map<string, CredentialRequest[]>>(new Map())
  // Draft composer state per session (text + attachment refs), preserved across mode
  // switches, conversation changes, and app restarts. Using a ref avoids re-renders
  // during typing; attachments are stored as lightweight refs (path + name) and
  // hydrated via readFileAttachment() on session switch.
  const sessionDraftsRef = useRef<Map<string, SessionDraft>>(new Map())
  // Unified session options for all session-scoped settings
  const [sessionOptions, setSessionOptions] = useState<Map<string, SessionOptions>>(new Map())

  // Theme state (app-level only)
  const [appTheme, setAppTheme] = useState<ThemeOverrides | null>(null)
  // Reset confirmation dialog
  const [showResetDialog, setShowResetDialog] = useState(false)

  // Auto-update state
  const updateChecker = useUpdateChecker()

  // Splash screen state - tracks when app is fully ready (all data loaded)
  const [sessionsLoaded, setSessionsLoaded] = useState(false)
  const [sessionLoadError, setSessionLoadError] = useState<string | null>(null)
  const [splashExiting, setSplashExiting] = useState(false)
  const [splashHidden, setSplashHidden] = useState(false)

  // Notifications enabled state (from app settings)
  const [notificationsEnabled, setNotificationsEnabled] = useState(true)

  // Sources and skills for badge extraction
  const sources = useAtomValue(sourcesAtom)
  const skills = useAtomValue(skillsAtom)

  // Compute if app is fully ready (all data loaded)
  const isFullyReady = appState === 'ready' && sessionsLoaded

  // Trigger splash exit animation when fully ready
  useEffect(() => {
    if (isFullyReady && !splashExiting) {
      setSplashExiting(true)
    }
  }, [isFullyReady, splashExiting])

  // Handler for when splash exit animation completes
  const handleSplashExitComplete = useCallback(() => {
    setSplashHidden(true)
  }, [])

  // Apply theme via hook (injects CSS variables)
  // shikiTheme is passed to ShikiThemeProvider to ensure correct syntax highlighting
  // theme for dark-only themes in light system mode
  const { shikiTheme, isDark } = useTheme({ appTheme })

  // Ref for sessionOptions to access current value in event handlers without re-registering
  const sessionOptionsRef = useRef(sessionOptions)
  // Keep ref in sync with state
  useEffect(() => {
    sessionOptionsRef.current = sessionOptions
  }, [sessionOptions])

  const applyPermissionModeState = useCallback((sessionId: string, state: PermissionModeState, source: 'event' | 'reconcile') => {
    setSessionOptions(prev => {
      const next = new Map(prev)
      const current = next.get(sessionId) ?? defaultSessionOptions
      const currentVersion = current.permissionModeVersion ?? -1

      if (state.modeVersion < currentVersion) {
        window.electronAPI.debugLog(
          '[ModeSync] Ignoring stale permission mode update',
          { sessionId, source, incoming: state.modeVersion, current: currentVersion }
        )
        return prev
      }

      if (
        state.modeVersion === currentVersion &&
        current.permissionMode !== state.permissionMode
      ) {
        window.electronAPI.debugLog(
          '[ModeSync] Equal modeVersion with differing mode detected, applying and requesting reconciliation',
          {
            sessionId,
            source,
            modeVersion: state.modeVersion,
            currentMode: current.permissionMode,
            incomingMode: state.permissionMode,
          }
        )
      }

      next.set(sessionId, {
        ...current,
        permissionMode: state.permissionMode,
        permissionModeVersion: state.modeVersion,
        previousPermissionMode: state.previousPermissionMode,
      })
      return next
    })
  }, [])

  const reconcilePermissionModeState = useCallback(async (sessionId: string) => {
    try {
      const state = await window.electronAPI.getSessionPermissionModeState(sessionId)
      if (!state) return
      applyPermissionModeState(sessionId, state, 'reconcile')
    } catch (error) {
      window.electronAPI.debugLog('[ModeSync] Failed to reconcile permission mode', {
        sessionId,
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }, [applyPermissionModeState])

  // Event processor hook - handles all agent events through pure functions
  const { processAgentEvent, clearStreamingState } = useEventProcessor()

  const syncSessionOptionsFromSession = useCallback((session: Session) => {
    setSessionOptions(prev => {
      const next = new Map(prev)
      const current = next.get(session.id)
      const merged = {
        ...defaultSessionOptions,
        ...current,
        permissionMode: session.permissionMode ?? defaultSessionOptions.permissionMode,
        thinkingLevel: session.thinkingLevel ?? DEFAULT_THINKING_LEVEL,
        maskingEnabled: session.maskingEnabled ?? defaultSessionOptions.maskingEnabled,
        maskingSource: session.maskingSource ?? defaultSessionOptions.maskingSource,
        maskingInheritedEnabled: session.maskingInheritedEnabled ?? defaultSessionOptions.maskingInheritedEnabled,
        maskingInheritedSource: session.maskingInheritedSource ?? defaultSessionOptions.maskingInheritedSource,
      }

      const hasNonDefaultMode = merged.permissionMode !== defaultSessionOptions.permissionMode
      const hasNonDefaultThinking = merged.thinkingLevel !== DEFAULT_THINKING_LEVEL
      const hasMasking = merged.maskingEnabled || merged.maskingSource === 'session'

      if (!hasNonDefaultMode && !hasNonDefaultThinking && !hasMasking && merged.permissionModeVersion == null) {
        next.delete(session.id)
      } else {
        next.set(session.id, merged)
      }

      return next
    })
  }, [])

  const refreshSessionFromServer = useCallback(async (sessionId: string): Promise<'refreshed' | 'preserved_stale_messages' | 'failed'> => {
    try {
      // A page, like any other open: recovering from a reconnect must not drag
      // a long conversation's entire history back into the renderer.
      const fresh = await window.electronAPI.getSessionMessages(sessionId, {
        limit: SESSION_MESSAGE_PAGE_SIZE,
        minQuestions: 5,
      })
      if (!fresh) return 'failed'

      const prevSession = store.get(sessionAtomFamily(sessionId))
      const preservedStaleMessages = !!prevSession && prevSession.messages.length > 0 && (!fresh.messages || fresh.messages.length === 0)
      const nextSession = preservedStaleMessages
        ? { ...fresh, messages: prevSession.messages }
        : fresh

      clearStreamingState(sessionId)
      replaceLoadedSession(nextSession)
      syncSessionOptionsFromSession(nextSession)
      void reconcilePermissionModeState(sessionId)
      return preservedStaleMessages ? 'preserved_stale_messages' : 'refreshed'
    } catch (err) {
      console.error(`[App] Failed to refresh session ${sessionId}:`, err)
      return 'failed'
    }
  }, [clearStreamingState, replaceLoadedSession, syncSessionOptionsFromSession, reconcilePermissionModeState, store])

  const loadSessionsFromServer = useCallback(async () => {
    setSessionLoadError(null)

    try {
      const loadedSessions = await window.electronAPI.getSessions()

      // Initialize per-session atoms and metadata map
      // NOTE: No sessionsAtom used - sessions are only in per-session atoms
      initializeSessions(loadedSessions)

      // Initialize unified sessionOptions from session data
      const optionsMap = new Map<string, SessionOptions>()
      for (const s of loadedSessions) {
        const hasNonDefaultMode = s.permissionMode && s.permissionMode !== 'ask'
        const hasNonDefaultThinking = s.thinkingLevel && s.thinkingLevel !== DEFAULT_THINKING_LEVEL
        const hasMasking = s.maskingEnabled === true
        const maskingIsSession = s.maskingSource === 'session'
        if (hasNonDefaultMode || hasNonDefaultThinking || hasMasking || maskingIsSession) {
          optionsMap.set(s.id, {
            permissionMode: s.permissionMode ?? 'ask',
            thinkingLevel: s.thinkingLevel ?? DEFAULT_THINKING_LEVEL,
            maskingEnabled: hasMasking,
            maskingSource: s.maskingSource ?? 'default',
            maskingInheritedEnabled: s.maskingInheritedEnabled === true,
            maskingInheritedSource: s.maskingInheritedSource ?? 'default',
          })
        }
      }
      setSessionOptions(optionsMap)

      await Promise.allSettled(
        loadedSessions.map((s) => reconcilePermissionModeState(s.id))
      )

      setSessionsLoaded(true)

      // Where the window "was" is a guess; the URL is not. A link that names a route — the canvas,
      // a settings page, anything — is somebody saying where to go, and this restore used to
      // overwrite it with the last session on every load.
      const explicitRouteInUrl = (() => {
        if (typeof window === 'undefined') return null
        const params = new URLSearchParams(window.location.search)
        return params.get('route') || (params.get('panels') ? 'panels' : null)
      })()

      if (initialSessionId && windowWorkspaceId && !explicitRouteInUrl) {
        const session = loadedSessions.find(s => s.id === initialSessionId)
        if (session) {
          navigate(routes.view.allSessions(session.id))
        }
      } else if (explicitRouteInUrl && explicitRouteInUrl !== 'panels') {
        // The link wins. Whatever the window last showed, a URL that names its route is a person
        // asking for that view — and it is the only way to reach a page that has no session of its
        // own (the canvas, settings) by link.
        navigate(explicitRouteInUrl as never)
      }
    } catch (err) {
      console.error('[App] Failed to load sessions:', err)
      const transportState = await window.electronAPI.getTransportConnectionState().catch(() => null)

      if (shouldTreatSessionLoadFailureAsTransportFallback(transportState)) {
        console.error('[App] Treating session load failure as transport fallback:', transportState)
        setSessionsLoaded(true)
        setSessionLoadError(null)
        return
      }

      setSessionLoadError(formatSessionLoadFailure(err))
      setSessionsLoaded(true)
    }
  }, [initializeSessions, initialSessionId, reconcilePermissionModeState, windowWorkspaceId])

  const refreshSessionListMetadataFromServer = useCallback(async (options: SessionListRefreshOptions = {}): Promise<Map<string, SessionMeta> | null> => {
    const {
      removeMissing = true,
      reason = 'manual-or-authoritative',
      selectedSessionId = null,
    } = options
    const beforeMetaMap = store.get(sessionMetaMapAtom)
    const beforeIds = new Set(beforeMetaMap.keys())
    const transportState = await window.electronAPI.getTransportConnectionState().catch(() => null)

    try {
      const sessions = await window.electronAPI.getSessions()
      const returnedIds = new Set(sessions.map(s => s.id))
      const missingIds = Array.from(beforeIds).filter(id => !returnedIds.has(id))
      const addedIds = sessions.map(s => s.id).filter(id => !beforeIds.has(id))
      const logPayload = {
        reason,
        removeMissing,
        windowWorkspaceId,
        selectedSessionId,
        beforeCount: beforeIds.size,
        returnedCount: sessions.length,
        beforeIds: summarizeIds(beforeIds),
        returnedIds: summarizeIds(returnedIds),
        missingIds: summarizeIds(missingIds),
        addedIds: summarizeIds(addedIds),
        beforeWorkspaceIds: workspaceDistribution(beforeMetaMap.values()),
        returnedWorkspaceIds: workspaceDistribution(sessions),
        transportState,
      }

      rendererLog.info('[App] Session list metadata refresh result', logPayload)
      if (!removeMissing && missingIds.length > 0) {
        rendererLog.warn('[App] Non-destructive refresh preserved sessions omitted by getSessions(); this indicates a partial backend response or workspace-context mismatch', logPayload)
      }

      const loadedSessionIds = store.get(loadedSessionsAtom)

      // Single transactional atom write — all cross-atom mutations happen
      // inside one Jotai write function so React subscribers see one
      // consistent update instead of intermediate states.
      const nextMetaMap = store.set(refreshSessionsMetadataAtom, { sessions, loadedSessionIds, removeMissing })

      // Sync app-level state (React hooks / non-atom concerns) after the atom transaction
      for (const session of sessions) {
        syncSessionOptionsFromSession(session)
      }
      await Promise.allSettled(sessions.map(s => reconcilePermissionModeState(s.id)))

      return nextMetaMap
    } catch (err) {
      rendererLog.error('[App] Failed to refresh session list metadata after reconnect:', {
        reason,
        removeMissing,
        windowWorkspaceId,
        selectedSessionId,
        beforeCount: beforeIds.size,
        beforeIds: summarizeIds(beforeIds),
        beforeWorkspaceIds: workspaceDistribution(beforeMetaMap.values()),
        transportState,
        error: err,
      })
      return null
    }
  }, [store, syncSessionOptionsFromSession, reconcilePermissionModeState, windowWorkspaceId])

  // Stale session watchdog — catches stuck sessions that the reconnect protocol misses
  const { trackSessionActivity } = useStaleSessionRecovery({
    store,
    refreshSessionFromServer,
  })

  const DRAFT_SAVE_DEBOUNCE_MS = 500

  const resolveDefaultConnectionSlug = useCallback((connections: LlmConnectionWithStatus[]) => {
    return connections.find(c => c.isDefault)?.slug ?? connections[0]?.slug
  }, [])

  // Refresh LLM connections from config (called on workspace change and after connection updates)
  const refreshLlmConnections = useCallback(async () => {
    const connections = await window.electronAPI.listLlmConnectionsWithStatus()
    setLlmConnections(connections)
    setDefaultLlmConnectionSlug(resolveDefaultConnectionSlug(connections))
    // Also refresh workspace default
    if (windowWorkspaceId) {
      const settings = await window.electronAPI.getWorkspaceSettings(windowWorkspaceId)
      setWorkspaceDefaultLlmConnection(settings?.defaultLlmConnection)
    }
  }, [resolveDefaultConnectionSlug, windowWorkspaceId])

  // Handle onboarding completion
  const handleOnboardingComplete = useCallback(async () => {
    try {
      // Reload workspaces after onboarding
      const ws = await window.electronAPI.getWorkspaces()
      if (ws.length > 0) {
        // Switch to workspace in-place (no window close/reopen). A remote window completes the
        // hub's setup, so its switch is the hub one — the local server never owned that workspace.
        if (isRemoteWindow) await window.electronAPI.switchRemoteWorkspace(ws[0].id)
        else await window.electronAPI.switchWorkspace(ws[0].id)
        setWindowWorkspaceId(ws[0].id)
        setWorkspaces(ws)
      } else {
        setWorkspaces(ws)
      }
    } catch (error) {
      console.error('[App] Failed to load workspaces after onboarding:', error)
      // Still transition to ready — the app can recover via reconnect
    }
    setAppState('ready')
  }, [isRemoteWindow])

  // Onboarding hook — onConfigSaved fires immediately when billing is saved,
  // ensuring connection state updates before the wizard closes.
  const onboarding = useOnboarding({
    onComplete: handleOnboardingComplete,
    onConfigSaved: refreshLlmConnections,
    initialSetupNeeds: setupNeeds || undefined,
  })

  // Reauth login handler - placeholder (reauth is not currently used)
  const handleReauthLogin = useCallback(async () => {
    // Re-check setup needs
    const needs = await window.electronAPI.getSetupNeeds()
    if (needs.isFullyConfigured) {
      setAppState('ready')
    } else {
      setSetupNeeds(needs)
      setAppState('onboarding')
    }
  }, [])

  // Reauth reset handler - open reset confirmation dialog
  const handleReauthReset = useCallback(() => {
    setShowResetDialog(true)
  }, [])

  // Check auth state and get window's workspace ID on mount
  const initialize = useCallback(async () => {
    // A failure to read the hub's state means two different things depending on the window:
    // "this server still needs setup" for a local one, "this server cannot be reached" for a
    // remote one. The window's own connection decides which screen that is.
    let isRemote = store.get(windowIsRemoteAtom)
    try {
      // Get this window's workspace ID (passed via URL query param from main process)
      const wsId = await window.electronAPI.getWindowWorkspace()
      setWindowWorkspaceId(wsId)

      try {
        const mode = await window.electronAPI.getClientMode?.()
        if (mode) isRemote = !!mode.running
      } catch {
        // Direct-IPC lookup is best effort; the atom value stands.
      }

      const needs = isRemote
        ? await withTimeout(window.electronAPI.getSetupNeeds(), REMOTE_SETUP_TIMEOUT_MS)
        : await window.electronAPI.getSetupNeeds()
      setSetupNeeds(needs)

      if (needs.isFullyConfigured) {
        // If no workspace is selected (a remote window whose hub workspace is unset),
        // show workspace picker before entering the main app
        if (!wsId) {
          setAppState('workspace-picker')
        } else {
          setAppState('ready')
        }
      } else {
        // New user or needs setup - show onboarding
        setAppState('onboarding')
      }
    } catch (error) {
      console.error('Failed to check auth state:', error)
      // A remote window has nothing to onboard: its wizard would run on the same unreachable
      // server. Give the connection its own screen, the way VS Code reports an unreachable host.
      setAppState(isRemote ? 'remote-unreachable' : 'onboarding')
    }
  }, [setWindowWorkspaceId, store])

  useEffect(() => {
    void initialize()
  }, [initialize])

  // The unreachable screen is a waiting room, not a dead end: the transport keeps retrying in the
  // background, and the first successful handshake has to take the window back into the app.
  useEffect(() => {
    if (appState !== 'remote-unreachable') return
    let cancelled = false
    const recheck = () => {
      if (!cancelled) void initialize()
    }
    const unsubscribe = window.electronAPI.onTransportConnectionStateChanged?.((state) => {
      if (state.status === 'connected') recheck()
    })
    void window.electronAPI.getTransportConnectionState?.()
      .then((state) => {
        if (state?.status === 'connected') recheck()
      })
      .catch(() => {})
    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [appState, initialize])

  // Session selection state
  const [sessionSelection, setSession] = useSession()

  // Notification system - shows native OS notifications and badge count
  const handleNavigateToSession = useCallback((sessionId: string) => {
    // Navigate to the session via central routing (uses allSessions filter)
    navigate(routes.view.allSessions(sessionId))
  }, [])

  const { isWindowFocused, showSessionNotification } = useNotifications({
    workspaceId: windowWorkspaceId,
    // NOTE: sessions removed - hook now uses sessionMetaMapAtom internally
    // to prevent closures from retaining full message arrays
    onNavigateToSession: handleNavigateToSession,
    enabled: notificationsEnabled,
  })

  // Load workspaces, sessions, model, notifications setting, and drafts when app is ready
  useEffect(() => {
    if (appState !== 'ready') return

    window.electronAPI.getWorkspaces().then(setWorkspaces)
    // Load app-level theme
    window.electronAPI.getAppTheme().then(setAppTheme)

    // A file's own window is a preview, not a workspace: sessions, model connections, drafts and
    // startup toasts are the workspace window's work. Doing it here would compete with the one
    // surface this window exists to show (and make a diagram's first draw stutter).
    if (isFileWindow) return

    window.electronAPI.getNotificationsEnabled().then(setNotificationsEnabled).catch(() => {})

    // Show actionable toast for missing system dependencies (Windows only)
    window.electronAPI.getSystemWarnings().then((warnings) => {
      if (warnings.vcredistMissing) {
        toast.warning(t('toast.vcRedistNotFound'), {
          description: t('toast.vcRedistNotFoundDesc'),
          duration: Infinity,
          action: {
            label: 'Install',
            onClick: () => window.electronAPI.openUrl(warnings.downloadUrl ?? 'https://aka.ms/vs/17/release/vc_redist.x64.exe'),
          },
        })
      }
    }).catch(() => { /* non-fatal startup check */ })
    void loadSessionsFromServer()
    // Load LLM connections with authentication status
    window.electronAPI.listLlmConnectionsWithStatus().then((connections) => {
      setLlmConnections(connections)
      setDefaultLlmConnectionSlug(resolveDefaultConnectionSlug(connections))
    })
    // Load persisted input drafts into ref (no re-render needed).
    // Attachment files are not read here — hydration happens lazily when the session
    // is opened so app startup isn't delayed by reading potentially large files.
    window.electronAPI.getAllDrafts().then((drafts) => {
      if (Object.keys(drafts).length > 0) {
        sessionDraftsRef.current = new Map(Object.entries(drafts))
      }
    })
  }, [appState, loadSessionsFromServer, resolveDefaultConnectionSlug, isFileWindow])

  // Subscribe to theme change events (live updates when theme.json changes)
  useEffect(() => {
    const cleanupApp = window.electronAPI.onAppThemeChange((theme) => {
      setAppTheme(theme)
    })
    return () => {
      cleanupApp()
    }
  }, [])

  // Subscribe to LLM connections change events (live updates when models are fetched)
  useEffect(() => {
    const cleanup = window.electronAPI.onLlmConnectionsChanged(() => {
      refreshLlmConnections()
    })
    return () => { cleanup() }
  }, [refreshLlmConnections])

  // Refresh LLM connections and workspace default when workspace changes
  useEffect(() => {
    if (windowWorkspaceId) {
      refreshLlmConnections()
    }
  }, [windowWorkspaceId, refreshLlmConnections])

  // Listen for session events - uses centralized event processor for consistent state transitions
  //
  // SOURCE OF TRUTH LOGIC:
  // - During streaming (atom.isProcessing = true): Atom is source of truth
  //   All events read from and write to atom. This preserves streaming data.
  // - When not streaming: React state is source of truth
  //   Events read/write React state, which syncs to atoms via useEffect.
  // - Handoff events (complete, error, etc.): End streaming, sync atom → React state
  //
  // This is simpler and more robust than checking event types - we just ask
  // "is this session currently streaming?" and route accordingly.
  useEffect(() => {
    // Handoff events signal end of streaming - need to sync back to React state
    // Also includes todo_state_changed so status updates immediately reflect in sidebar
    // async_operation included so shimmer effect on session titles updates in real-time
    const handoffEventTypes = new Set(['complete', 'error', 'interrupted', 'typed_error', 'session_status_changed', 'session_metadata_changed', 'session_flagged', 'session_unflagged', 'name_changed', 'labels_changed', 'project_id_changed', 'title_generated', 'async_operation'])

    // Helper to handle side effects (same logic for both paths)
    const handleEffects = (effects: Effect[], sessionId: string, eventType: string) => {
      for (const effect of effects) {
        switch (effect.type) {
          case 'permission_request': {
            setPendingPermissions(prevPerms => {
              const next = new Map(prevPerms)
              const existingQueue = next.get(sessionId) || []
              next.set(sessionId, [...existingQueue, effect.request])
              return next
            })

            // Native notification for approval-required pauses (same gating as completion notifications)
            const notifySession = store.get(sessionAtomFamily(sessionId))
            if (notifySession && !notifySession.hidden) {
              const isAdminPrompt = effect.request.type === 'admin_approval'
              const promptBody = isAdminPrompt
                ? `Admin approval required: ${effect.request.appName || effect.request.toolName}`
                : `Permission required: ${effect.request.toolName}`
              showSessionNotification(notifySession, promptBody)
            }
            break
          }
          case 'permission_mode_changed': {
            if (typeof effect.modeVersion === 'number' && effect.changedAt && effect.changedBy) {
              applyPermissionModeState(effect.sessionId, {
                permissionMode: effect.permissionMode,
                previousPermissionMode: effect.previousPermissionMode,
                modeVersion: effect.modeVersion,
                changedAt: effect.changedAt,
                changedBy: effect.changedBy,
              }, 'event')
            } else {
              // Backward compatibility: apply mode optimistically then reconcile authoritative state.
              setSessionOptions(prevOpts => {
                const next = new Map(prevOpts)
                const current = next.get(effect.sessionId) ?? defaultSessionOptions
                next.set(effect.sessionId, { ...current, permissionMode: effect.permissionMode })
                return next
              })
              void reconcilePermissionModeState(effect.sessionId)
            }
            break
          }
          case 'credential_request': {
            setPendingCredentials(prevCreds => {
              const next = new Map(prevCreds)
              const existingQueue = next.get(sessionId) || []
              next.set(sessionId, [...existingQueue, effect.request])
              return next
            })
            break
          }
          case 'restore_input': {
            // Queued messages were removed from chat on abort — restore their text to the input field.
            // Append to existing draft (user may have started typing) rather than overwrite.
            const existingDraft = sessionDraftsRef.current.get(sessionId)
            const existingText = coerceInputText(existingDraft?.text)
            const restoredText = coerceInputText(effect.text)
            const restored = existingText
              ? `${existingText}\n\n${restoredText}`
              : restoredText
            handleInputChange(sessionId, restored)
            // handleInputChange updates the ref but ChatPage has local state.
            // Dispatch a custom event so ChatPage re-reads the draft.
            window.dispatchEvent(new CustomEvent('craft:restore-input', {
              detail: { sessionId, text: restored },
            }))
            break
          }
          case 'toast_error': {
            toast.error(effect.message, { duration: 5000 })
            break
          }
          case 'task_awaiting_approval': {
            // A Conductor gate parked (`kind: approval`). Every other notification here is about
            // work *arriving*; this one is about work stopping until the person answers it, and
            // the answer lives on the task tile's Results tab.
            const gateSession = store.get(sessionAtomFamily(sessionId))
            if (gateSession && !gateSession.hidden) {
              showSessionNotification(gateSession, t('tasks.approvalNotification'))
            }
            break
          }
        }
      }

      // Clear pending permissions and credentials on complete
      if (eventType === 'complete') {
        setPendingPermissions(prevPerms => {
          if (prevPerms.has(sessionId)) {
            const next = new Map(prevPerms)
            next.delete(sessionId)
            return next
          }
          return prevPerms
        })
        setPendingCredentials(prevCreds => {
          if (prevCreds.has(sessionId)) {
            const next = new Map(prevCreds)
            next.delete(sessionId)
            return next
          }
          return prevCreds
        })
      }
    }

    const cleanup = window.electronAPI.onSessionEvent((event: SessionEvent) => {
      if (!('sessionId' in event)) return

      const sessionId = event.sessionId
      const workspaceId = windowWorkspaceId ?? ''

      // Session lifecycle events are handled explicitly (not by the agent event processor).
      if (event.type === 'session_created') {
        window.electronAPI.getSessionMessages(sessionId)
          .then((createdSession: Session | null) => {
            if (createdSession) {
              const existingMeta = store.get(sessionMetaMapAtom).has(sessionId)
              if (existingMeta) {
                replaceLoadedSession(createdSession)
              } else {
                addSession(createdSession)
              }
              syncSessionOptionsFromSession(createdSession)
              return
            }
            return window.electronAPI.getSessions().then(initializeSessions)
          })
          .catch((error: unknown) => console.error('Failed to handle session_created event:', error))
        return
      }

      if (event.type === 'session_deleted') {
        removeSession(sessionId)
        return
      }

      if (event.type === 'conversation_changed') {
        // The server replaced the transcript wholesale. Refetch instead of patching:
        // paging, token usage and the derived preview all follow the new stretch.
        window.electronAPI.getSessionMessages(sessionId)
          .then((conversationSession: Session | null) => {
            if (!conversationSession) return
            replaceLoadedSession(conversationSession)
            syncSessionOptionsFromSession(conversationSession)

            // Keep the list row's preview/date in step with the stretch now shown.
            const metaMap = store.get(sessionMetaMapAtom)
            const nextMetaMap = new Map(metaMap)
            nextMetaMap.set(sessionId, extractSessionMeta(conversationSession))
            store.set(sessionMetaMapAtom, nextMetaMap)
          })
          .catch((error: unknown) => console.error('Failed to handle conversation_changed event:', error))

        // No toast here: this is a broadcast, and a toast per delivery stacks. The
        // caller that triggered the swap confirms it from the RPC result.
        return
      }

      if (event.type === 'transcript_rewound') {
        // The server cut the transcript short. Refetch rather than patch: the cut
        // message and everything after it are gone, and the derived preview and
        // counters moved with them.
        window.electronAPI.getSessionMessages(sessionId)
          .then((rewoundSession: Session | null) => {
            if (!rewoundSession) return
            replaceLoadedSession(rewoundSession)

            const metaMap = store.get(sessionMetaMapAtom)
            const nextMetaMap = new Map(metaMap)
            nextMetaMap.set(sessionId, extractSessionMeta(rewoundSession))
            store.set(sessionMetaMapAtom, nextMetaMap)
          })
          .catch((error: unknown) => console.error('Failed to handle transcript_rewound event:', error))
        return
      }

      const agentEvent = event as unknown as AgentEvent

      // Track activity for stale session watchdog
      trackSessionActivity(sessionId)

      // Dispatch a wakeup when compaction completes. FreeFormInput still checks
      // persisted readiness and claims dispatch atomically; this event alone is
      // not proof that Accept & Compact may execute the plan.
      if (event.type === 'info' && event.statusType === 'compaction_complete') {
        window.dispatchEvent(new CustomEvent('craft:compaction-complete', {
          detail: { sessionId }
        }))
      }

      // Check if session is currently streaming (atom is source of truth)
      const atomSession = store.get(sessionAtomFamily(sessionId))
      const isStreaming = atomSession?.isProcessing === true
      const isHandoff = handoffEventTypes.has(event.type)

      // During streaming OR for handoff events: use atom as source of truth
      // This ensures all events during streaming see the complete state
      if (isStreaming || isHandoff) {
        const currentSession = atomSession ?? null

        // Process the event
        const { session: updatedSession, effects } = processAgentEvent(
          agentEvent,
          currentSession,
          workspaceId
        )

        // Update atom directly (UI sees update immediately)
        updateSessionDirect(sessionId, () => updatedSession)

        // Handle side effects
        handleEffects(effects, sessionId, event.type)

        // Handle background task events
        handleBackgroundTaskEvent(store, sessionId, event, agentEvent)

        // For handoff events, update metadata map for list display
        // NOTE: No sessionsAtom to sync - atom and metadata are the source of truth
        if (isHandoff) {
          // Update metadata map
          const metaMap = store.get(sessionMetaMapAtom)
          const newMetaMap = new Map(metaMap)
          newMetaMap.set(sessionId, extractSessionMeta(updatedSession))
          store.set(sessionMetaMapAtom, newMetaMap)

          // Show notification on complete (when window is not focused)
          // Skip hidden sessions (mini-agent sessions) - they shouldn't trigger notifications
          if (event.type === 'complete' && !updatedSession.hidden) {
            // Get the last assistant/plan message as preview
            const lastMessage = updatedSession.messages.findLast(
              m => (m.role === 'assistant' || m.role === 'plan') && !m.isIntermediate
            )
            // Strip markdown so OS notifications display clean plain text
            const rawPreview = lastMessage?.content?.substring(0, 200) || undefined
            const preview = rawPreview ? stripMarkdown(rawPreview).substring(0, 100) || undefined : undefined
            showSessionNotification(updatedSession, preview)

            // In-app complement to the OS notification: when a *background*
            // session (one not shown in any open panel) finishes, queue a chip
            // above the chat. The OS notification above is suppressed while the
            // window is focused, so the chip is the only completion signal then.
            if (
              store.get(showBackgroundFinishedChipAtom) &&
              !store.get(visibleSessionIdsAtom).has(sessionId)
            ) {
              store.set(pushBackgroundFinishedAtom, {
                sessionId,
                title: getSessionTitle(updatedSession),
                finishedAt: Date.now(),
              })
            }
          }
        }

        return
      }

      // Not streaming: use per-session atoms directly (no sessionsAtom)
      const currentSession = store.get(sessionAtomFamily(sessionId))

      const { session: updatedSession, effects } = processAgentEvent(
        agentEvent,
        currentSession,
        workspaceId
      )

      // Handle side effects
      handleEffects(effects, sessionId, event.type)

      // Handle background task events
      handleBackgroundTaskEvent(store, sessionId, event, agentEvent)

      // Update per-session atom
      updateSessionDirect(sessionId, () => updatedSession)

      // Update metadata map
      const metaMap = store.get(sessionMetaMapAtom)
      const newMetaMap = new Map(metaMap)
      newMetaMap.set(sessionId, extractSessionMeta(updatedSession))
      store.set(sessionMetaMapAtom, newMetaMap)
    })

    return cleanup
  }, [
    processAgentEvent,
    trackSessionActivity,
    windowWorkspaceId,
    store,
    updateSessionDirect,
    replaceLoadedSession,
    showSessionNotification,
    initializeSessions,
    addSession,
    removeSession,
    syncSessionOptionsFromSession,
    applyPermissionModeState,
    reconcilePermissionModeState,
  ])

  // Transport reconnect recovery — refresh session metadata plus active/processing
  // session content after stale reconnects.
  useEffect(() => {
    const cleanup = window.electronAPI.onReconnected(async (isStale: boolean) => {
      if (!isStale) {
        // Server replayed buffered events — we're caught up, nothing to do
        console.info('[App] Reconnected with event replay — no refresh needed')
        return
      }

      console.warn('[App] Stale reconnect — refreshing session metadata and active/processing sessions')

      const refreshedMetaMap = await refreshSessionListMetadataFromServer({
        removeMissing: false,
        reason: 'stale-reconnect',
        selectedSessionId: sessionSelection.selected,
      })
      const metaMap = refreshedMetaMap ?? store.get(sessionMetaMapAtom)
      const refreshIds = getSessionsToRefreshAfterStaleReconnect(metaMap, sessionSelection.selected)

      console.info(`[App] Stale reconnect — refreshing ${refreshIds.length} session(s):`, refreshIds)

      // Refresh full message content only for the active session plus any
      // session still marked processing after the metadata refresh.
      for (const sessionId of refreshIds) {
        let refreshResult = await refreshSessionFromServer(sessionId)
        if (refreshResult !== 'refreshed') {
          // Server may need time to restart session subprocess after reconnect,
          // or it may still be lazily loading session messages.
          for (const delay of [2000, 4000]) {
            console.warn(`[App] Retrying session refresh for ${sessionId} after ${delay}ms (${refreshResult})`)
            await new Promise(r => setTimeout(r, delay))
            refreshResult = await refreshSessionFromServer(sessionId)
            if (refreshResult === 'refreshed') break
          }
        }
      }

      // Final fallback: if the active session is still empty, force a reload
      // even when the session is already marked loaded.
      if (sessionSelection.selected) {
        const session = store.get(sessionAtomFamily(sessionSelection.selected))
        if (session && (!session.messages || session.messages.length === 0)) {
          console.warn('[App] Active session still has no messages after stale reconnect refresh — forcing message reload')
          await store.set(forceSessionMessagesReloadAtom, sessionSelection.selected)
        } else if (session) {
          console.info(`[App] Stale reconnect recovery complete — active session has ${session.messages?.length ?? 0} messages`)
        }
      }

    })

    return cleanup
  }, [store, sessionSelection.selected, refreshSessionFromServer, refreshSessionListMetadataFromServer])

  // Listen for menu bar events
  useEffect(() => {
    const unsubNewChat = window.electronAPI.onMenuNewChat(() => {
      setMenuNewChatTrigger(n => n + 1)
    })
    const unsubSettings = window.electronAPI.onMenuOpenSettings(() => {
      handleOpenSettings()
    })
    const unsubShortcuts = window.electronAPI.onMenuKeyboardShortcuts(() => {
      navigate(routes.view.settings('shortcuts'))
    })
    return () => {
      unsubNewChat()
      unsubSettings()
      unsubShortcuts()
    }
  }, [])

  const handleCreateSession = useCallback(async (workspaceId: string, options?: import('../shared/types').CreateSessionOptions): Promise<Session> => {
    const session = await window.electronAPI.createSession(workspaceId, options)
    // Add to per-session atom and metadata map (no sessionsAtom)
    addSession(session)
    syncSessionOptionsFromSession(session)

    return session
  }, [addSession, syncSessionOptionsFromSession])

  // Deep link navigation is initialized later after handleInputChange is defined

  const handleDeleteSession = useCallback(async (sessionId: string, skipConfirmation = false): Promise<boolean> => {
    // Show confirmation dialog before deleting (unless skipped or session is empty)
    if (!skipConfirmation) {
      // Check if session has any messages using session metadata from Jotai store
      // We use store.get() instead of closing over sessions to prevent memory leaks
      // (closures would retain the full sessions array with all messages)
      const metaMap = store.get(sessionMetaMapAtom)
      const meta = metaMap.get(sessionId)
      // Session is empty if it has no lastFinalMessageId (no assistant responses) and no name (set on first user message)
      const isEmpty = !meta || (!meta.lastFinalMessageId && !meta.name)

      if (!isEmpty) {
        const confirmed = await window.electronAPI.showDeleteSessionConfirmation(meta?.name || 'Untitled')
        if (!confirmed) return false
      }
    }

    await window.electronAPI.deleteSession(sessionId)
    // Remove from per-session atom and metadata map (no sessionsAtom)
    removeSession(sessionId)
    return true
  }, [store, removeSession])

  // Auto-delete handler for empty sessions (fire-and-forget, no confirmation)
  const handleAutoDeleteEmptySession = useCallback((sessionId: string) => {
    window.electronAPI.deleteSession(sessionId)
    removeSession(sessionId)
  }, [removeSession])

  const handleFlagSession = useCallback((sessionId: string) => {
    updateSessionById(sessionId, { isFlagged: true })
    window.electronAPI.sessionCommand(sessionId, { type: 'flag' })
  }, [updateSessionById])

  const handleUnflagSession = useCallback((sessionId: string) => {
    updateSessionById(sessionId, { isFlagged: false })
    window.electronAPI.sessionCommand(sessionId, { type: 'unflag' })
  }, [updateSessionById])

  const handleArchiveSession = useCallback((sessionId: string) => {
    updateSessionById(sessionId, { isArchived: true, archivedAt: Date.now() })
    window.electronAPI.sessionCommand(sessionId, { type: 'archive' })
  }, [updateSessionById])

  const handleUnarchiveSession = useCallback((sessionId: string) => {
    updateSessionById(sessionId, { isArchived: false, archivedAt: undefined })
    window.electronAPI.sessionCommand(sessionId, { type: 'unarchive' })
  }, [updateSessionById])

  /**
   * Set which session user is actively viewing (for unread state machine).
   * Called when user navigates to a session. Main process uses this to determine
   * whether to mark new assistant messages as unread.
   */
  const handleSetActiveViewingSession = useCallback((sessionId: string) => {
    // Optimistic UI update: clear hasUnread immediately
    updateSessionById(sessionId, { hasUnread: false })
    // Tell main process user is viewing this session
    window.electronAPI.sessionCommand(sessionId, { type: 'setActiveViewing', workspaceId: windowWorkspaceId ?? '' })
  }, [updateSessionById, windowWorkspaceId])

  const handleMarkSessionRead = useCallback((sessionId: string) => {
    // Update hasUnread flag (primary source of truth for NEW badge)
    // Also update lastReadMessageId for backwards compatibility
    updateSessionById(sessionId, (s) => {
      const lastFinalId = s.messages.findLast(
        m => (m.role === 'assistant' || m.role === 'plan') && !m.isIntermediate
      )?.id
      return {
        hasUnread: false,
        ...(lastFinalId ? { lastReadMessageId: lastFinalId } : {}),
      }
    })
    window.electronAPI.sessionCommand(sessionId, { type: 'markRead' })
  }, [updateSessionById])

  const handleMarkSessionUnread = useCallback((sessionId: string) => {
    // Set hasUnread flag (primary source of truth for NEW badge)
    updateSessionById(sessionId, { hasUnread: true, lastReadMessageId: undefined })
    window.electronAPI.sessionCommand(sessionId, { type: 'markUnread' })
  }, [updateSessionById])

  const handleSessionStatusChange = useCallback((sessionId: string, state: SessionStatus) => {
    updateSessionById(sessionId, { sessionStatus: state })
    window.electronAPI.sessionCommand(sessionId, { type: 'setSessionStatus', state })
  }, [updateSessionById])

  const handleRenameSession = useCallback((sessionId: string, name: string) => {
    updateSessionById(sessionId, { name })
    window.electronAPI.sessionCommand(sessionId, { type: 'rename', name })
  }, [updateSessionById])

  const handleSendMessage = useCallback(async (sessionId: string, message: string, attachments?: FileAttachment[], skillSlugs?: string[], externalBadges?: ContentBadge[], replyTo?: import('@craft-agent/core/types').MessageReply) => {
    // Capture pre-send processing state so we can flag mid-stream sends
    // for the queued badge (#616 follow-up — covers Pi steer path which
    // returns status 'accepted', not 'queued') and so a rejected send does not
    // end a turn that is actually running.
    const sendingMidStream = store.get(sessionAtomFamily(sessionId))?.isProcessing === true
    let optimisticMessageId: string | undefined
    try {

      // `/reset` swaps in a fresh conversation in this session. It is a command,
      // not a message: no bubble, no attachment work, and a rejection is a toast
      // rather than a transcript error row. `--summary` folds the archived stretch
      // into a summary that rides into the new one.
      if (/^\/reset(\s|$)/i.test(message.trim())) {
        const withSummary = /(^|\s)--summary(\s|$)/i.test(message.trim())
        const toastId = `replace-conversation:${sessionId}`
        // Summarizing is a model call, so the wait needs a face: one toast that becomes the
        // confirmation (or the refusal) in place.
        if (withSummary) {
          toast.loading(t('chat.newConversationSummarizing'), { id: toastId })
        }
        try {
          const result = await window.electronAPI.newConversation(sessionId, { withSummary })
          if (result.previousMessageCount > 0) {
            // The archived stretch's occupancy belongs to it, not to this one. Clear it here so
            // the context badge never carries the old percentage into the new conversation.
            resetSessionUsage(sessionId)
            toast.success(
              withSummary && result.carriedSummary
                ? t('chat.newConversationWithSummaryStarted', { count: result.previousMessageCount })
                : t('chat.newConversationStarted', { count: result.previousMessageCount }),
              { id: toastId },
            )
          } else if (withSummary) {
            // Nothing was archived, so there is no confirmation to show — just drop the spinner.
            toast.dismiss(toastId)
          }
        } catch (error) {
          const code = (error as { code?: string } | null)?.code
          toast.error(
            code === 'CONVERSATION_UNAVAILABLE'
              ? t('chat.newConversationUnavailable')
              : code === 'CONVERSATION_SUMMARY_FAILED'
                ? t('chat.newConversationSummaryFailed')
                : t('chat.conversationSwitchFailed'),
            { id: toastId },
          )
        }
        return
      }

      // Step 1: Store attachments and get persistent metadata
      let storedAttachments: StoredAttachment[] | undefined
      let processedAttachments: FileAttachment[] | undefined

      if (attachments?.length) {
        // Store each attachment to disk (generates thumbnails, converts Office→markdown)
        // Use allSettled so one failure doesn't kill all attachments
        const storeResults = await Promise.allSettled(
          attachments.map(a => window.electronAPI.storeAttachment(sessionId, a))
        )

        // Filter successful stores, warn about failures
        storedAttachments = []
        const successfulAttachments: FileAttachment[] = []
        storeResults.forEach((result, i) => {
          if (result.status === 'fulfilled') {
            storedAttachments!.push(result.value)
            successfulAttachments.push(attachments[i])
          } else {
            console.warn(`Failed to store attachment "${attachments[i].name}":`, result.reason)
          }
        })

        // Notify user about failed attachments
        const failedCount = storeResults.filter(r => r.status === 'rejected').length
        if (failedCount > 0) {
          console.warn(`${failedCount} attachment(s) failed to store`)
          // Add warning message to session so user knows some attachments weren't included
          const failedNames = attachments
            .filter((_, i) => storeResults[i].status === 'rejected')
            .map(a => a.name)
            .join(', ')
          updateSessionById(sessionId, (s) => ({
            messages: [...s.messages, {
              id: generateMessageId(),
              role: 'warning' as const,
              content: `⚠️ ${failedCount} attachment(s) could not be stored and will not be sent: ${failedNames}`,
              timestamp: Date.now()
            }]
          }))
        }

        // Step 2: Create processed attachments for Claude
        // - Office files: Convert to text with markdown content
        // - Others: Use original FileAttachment
        // - All: Include storedPath so agent knows where files are stored
        // - Resized images: Use resizedBase64 instead of original large base64
        processedAttachments = await Promise.all(
          successfulAttachments.map(async (att, i) => {
            const stored = storedAttachments?.[i]
            if (!stored) {
              console.error(`Missing stored attachment at index ${i}`)
              return att // Fall back to original
            }
            // Include storedPath and markdownPath for all attachment types
            // Agent will use Read tool to access text/office files via these paths
            // If image was resized or re-encoded (HEIC, EXIF rotation), use those bytes and the
            // type they actually are — the original may be a sideways HEIC the API rejects.
            return {
              ...att,
              storedPath: stored.storedPath,
              markdownPath: stored.markdownPath,
              base64: stored.resizedBase64 ?? att.base64,
              mimeType: stored.mimeType ?? att.mimeType,
              size: stored.size ?? att.size,
            }
          })
        )
      }

      // Step 3: Extract badges from mentions (sources/skills) with embedded icons
      // Badges are self-contained for display in UserMessageBubble and viewer
      // Merge with any externally provided badges (e.g., from EditPopover context badges)
      // Use workspace slug (not UUID) for skill qualification - SDK expects "workspaceSlug:skillSlug"
      const mentionBadges: ContentBadge[] = windowWorkspaceSlug
        ? extractBadges(message, skills, sources, windowWorkspaceSlug)
        : []
      const badges: ContentBadge[] = [...(externalBadges || []), ...mentionBadges]

      // Step 4.1: Detect SDK slash commands (e.g., /compact) and create command badges
      // This makes /compact render as an inline badge rather than raw text
      const commandMatch = message.match(/^\/([a-z]+)(\s|$)/i)
      if (commandMatch && commandMatch[1].toLowerCase() === 'compact') {
        const commandText = commandMatch[0].trimEnd() // "/compact" without trailing space
        badges.unshift({
          type: 'command',
          label: 'Compact',
          rawText: commandText,
          start: 0,
          end: commandText.length,
        })
      }

      // Step 4.2: Detect plan execution messages and create file badges
      // Pattern: "Read the plan at <path> and execute it."
      // This is sent after compaction when accepting a plan, displays as clickable file badge
      // Only the file path is replaced with a badge - surrounding text remains visible
      const planExecuteMatch = message.match(/^(Read the plan at )(.+?)( and execute it\.?)$/i)
      if (planExecuteMatch) {
        const prefix = planExecuteMatch[1]      // "Read the plan at "
        const filePath = planExecuteMatch[2]    // the actual path
        const fileName = filePath.split('/').pop() || 'plan.md'
        badges.push({
          type: 'file',
          label: fileName,
          rawText: filePath,
          filePath: filePath,
          start: prefix.length,
          end: prefix.length + filePath.length,
        })
      }

      // Step 5: Optimistic UI. `/compact` is a command, not a message: the backend
      // creates the real row (with the command badge) and confirms it through
      // `user_message`. An optimistic bubble would only have to be cleaned up when
      // the send is rejected (a turn is running), so commands skip it.
      const compactCommand = /^\/compact(\s|$)/i.test(message.trim())
      if (compactCommand) {
        updateSessionById(sessionId, { isProcessing: true, lastMessageAt: Date.now() })
      } else {
        const userMessage: Message = {
          id: generateMessageId(),
          role: 'user',
          content: message,
          timestamp: Date.now(),
          attachments: storedAttachments,
          badges: badges.length > 0 ? badges : undefined,
          isPending: true,  // Optimistic - will be confirmed by backend
          isQueued: sendingMidStream,
        }
        optimisticMessageId = userMessage.id

        // Optimistic UI update - add user message and set processing state
        updateSessionById(sessionId, (s) => ({
          messages: [...s.messages, userMessage],
          isProcessing: true,
          lastMessageAt: Date.now()
        }))
      }

      // Step 6: Send to Claude with processed attachments + stored attachments for persistence
      await window.electronAPI.sendMessage(sessionId, message, processedAttachments, storedAttachments, {
        skillSlugs,
        badges: badges.length > 0 ? badges : undefined,
        // Only messages have an optimistic row to reconcile.
        ...(optimisticMessageId ? { optimisticMessageId } : {}),
        // The quote travels with the message so the bubble can show what it answers; the model
        // already has that message in context (see `MessageReply`).
        ...(replyTo ? { replyTo } : {}),
      })
    } catch (error) {
      console.error('Failed to send message:', error)
      // Transport keeps the typed code; translate the one rejection the UI can hit
      // instead of surfacing the server's English text in a localized transcript.
      const errorMessage = (error as { code?: string } | null)?.code === 'COMPACTION_UNAVAILABLE'
        ? t('chat.compactUnavailable')
        : `Failed to send message: ${error instanceof Error ? error.message : 'Unknown error'}`
      updateSessionById(sessionId, (s) => ({
        // A rejected send must not end a turn that is actually running.
        isProcessing: sendingMidStream,
        messages: [
          ...s.messages.filter(m => !optimisticMessageId || m.id !== optimisticMessageId),
          {
            id: generateMessageId(),
            role: 'error' as const,
            content: errorMessage,
            timestamp: Date.now()
          }
        ]
      }))
    }
  }, [sessionOptions, updateSessionById, skills, sources, windowWorkspaceId, t])

  /**
   * Unified handler for all session option changes.
   * Handles persistence and backend sync for each option type.
   */
  const handleSessionOptionsChange = useCallback((sessionId: string, updates: SessionOptionUpdates) => {
    setSessionOptions(prev => {
      const next = new Map(prev)
      const current = next.get(sessionId) ?? defaultSessionOptions
      if (updates.maskingReset) {
        // The server drops the session layer; the menu shows the inherited value at once.
        next.set(sessionId, {
          ...current,
          maskingEnabled: current.maskingInheritedEnabled,
          maskingSource: current.maskingInheritedSource,
        })
      } else if (updates.maskingEnabled !== undefined) {
        // An explicit pick pins this conversation, so the source becomes 'session'.
        next.set(sessionId, mergeSessionOptions(current, { ...updates, maskingSource: 'session' }))
      } else {
        next.set(sessionId, mergeSessionOptions(current, updates))
      }
      return next
    })

    // Handle persistence/backend for specific options
    if (updates.permissionMode !== undefined) {
      // Sync permission mode change with backend
      window.electronAPI.sessionCommand(sessionId, { type: 'setPermissionMode', mode: updates.permissionMode })
    }
    if (updates.thinkingLevel !== undefined) {
      // Sync thinking level change with backend (session-level, persisted)
      window.electronAPI.sessionCommand(sessionId, { type: 'setThinkingLevel', level: updates.thinkingLevel })
    }
    if (updates.maskingReset) {
      // null clears the session override so project/workspace decide again.
      window.electronAPI.sessionCommand(sessionId, { type: 'setMasking', enabled: null })
    } else if (updates.maskingEnabled !== undefined) {
      // Explicit session-layer override: on/off for this conversation only.
      window.electronAPI.sessionCommand(sessionId, { type: 'setMasking', enabled: updates.maskingEnabled })
    }
  }, [sessionOptions])

  // Handle input draft changes per session with debounced persistence
  const draftSaveTimeoutRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())

  // Cleanup draft save timers on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      draftSaveTimeoutRef.current.forEach(clearTimeout)
      draftSaveTimeoutRef.current.clear()
    }
  }, [])

  // Getter for draft text - reads from ref without triggering re-renders
  const getDraft = useCallback((sessionId: string): string => {
    const draft = sessionDraftsRef.current.get(sessionId) as unknown
    const text = draft && typeof draft === 'object'
      ? (draft as { text?: unknown }).text
      : draft
    return coerceInputText(text)
  }, [])

  // Getter for persisted attachment refs (path + name only — not hydrated files).
  // Consumers that need FileAttachment objects should call hydrateDraftAttachments.
  const getDraftAttachmentRefs = useCallback((sessionId: string): DraftAttachmentRef[] => {
    const attachments = sessionDraftsRef.current.get(sessionId)?.attachments
    return Array.isArray(attachments) ? attachments : []
  }, [])

  // Hydrate persisted attachment refs into full FileAttachment objects.
  //  - Track C (ref.content set): reconstruct directly from the inlined bytes.
  //  - Track P (path-only): re-read from disk via the readUserAttachment RPC.
  //  - Server-backed refs: read through the hub instead — their path is the server's.
  // Missing/moved files on Track P are silently dropped with a console warn — same
  // UX as any other editor draft restore when the backing file is gone.
  const hydrateDraftAttachments = useCallback(async (sessionId: string): Promise<FileAttachment[]> => {
    const attachments = sessionDraftsRef.current.get(sessionId)?.attachments
    const refs = Array.isArray(attachments) ? attachments : []
    if (refs.length === 0) return []
    const results = await Promise.all(
      refs.map(async (ref) => {
        if (ref.content) {
          return attachmentFromContentRef(ref)
        }
        try {
          const attachment = ref.fromServer
            ? await readServerAttachment(ref.path)
            : await window.electronAPI.readUserAttachment(ref.path)
          if (!attachment) {
            console.warn('[drafts] Attachment missing on restore, dropping:', ref.path)
            return null
          }
          return attachment
        } catch (err) {
          console.warn('[drafts] Failed to restore attachment, dropping:', ref.path, err)
          return null
        }
      })
    )
    return results.filter((a): a is FileAttachment => a !== null)
  }, [])

  // Write a debounced snapshot of the current ref entry to disk.
  const schedulePersistDraft = useCallback((sessionId: string) => {
    const existingTimeout = draftSaveTimeoutRef.current.get(sessionId)
    if (existingTimeout) {
      clearTimeout(existingTimeout)
    }
    const timeout = setTimeout(() => {
      const draft = sessionDraftsRef.current.get(sessionId) ?? { text: '' }
      window.electronAPI.setDraft(sessionId, draft)
      draftSaveTimeoutRef.current.delete(sessionId)
    }, DRAFT_SAVE_DEBOUNCE_MS)
    draftSaveTimeoutRef.current.set(sessionId, timeout)
  }, [])

  const handleInputChange = useCallback((sessionId: string, value: string) => {
    const text = coerceInputText(value)
    const existing = sessionDraftsRef.current.get(sessionId)
    const existingAttachments = Array.isArray(existing?.attachments) ? existing.attachments : []
    const nextDraft: SessionDraft = {
      text,
      ...(existingAttachments.length > 0
        ? { attachments: existingAttachments }
        : {}),
    }
    const isEmpty = !nextDraft.text && (!nextDraft.attachments || nextDraft.attachments.length === 0)
    if (isEmpty) {
      sessionDraftsRef.current.delete(sessionId)
    } else {
      sessionDraftsRef.current.set(sessionId, nextDraft)
    }
    schedulePersistDraft(sessionId)
  }, [schedulePersistDraft])

  const handleAttachmentsChange = useCallback((sessionId: string, attachments: FileAttachment[]) => {
    const existing = sessionDraftsRef.current.get(sessionId)
    const refs: DraftAttachmentRef[] = []
    for (const a of attachments) {
      const ref = toDraftRef(a)
      if (ref) {
        refs.push(ref)
      } else {
        console.warn('[drafts] attachment exceeds per-draft size cap, not persisted:', a.name, a.size)
      }
    }
    const nextDraft: SessionDraft = {
      text: coerceInputText(existing?.text),
      ...(refs.length > 0 ? { attachments: refs } : {}),
    }
    const isEmpty = !nextDraft.text && (!nextDraft.attachments || nextDraft.attachments.length === 0)
    if (isEmpty) {
      sessionDraftsRef.current.delete(sessionId)
    } else {
      sessionDraftsRef.current.set(sessionId, nextDraft)
    }
    schedulePersistDraft(sessionId)
  }, [schedulePersistDraft])

  // Open new chat - creates session and selects it
  // Used by components via AppShellContext and for programmatic navigation
  const openNewChat = useCallback(async (params: NewChatActionParams = {}) => {
    if (!windowWorkspaceId) {
      console.warn('[App] Cannot open new chat: no workspace ID')
      return
    }

    const session = await handleCreateSession(windowWorkspaceId)

    if (params.name) {
      await window.electronAPI.sessionCommand(session.id, { type: 'rename', name: params.name })
    }

    // Navigate to the chat view - this sets both selectedSession and activeView
    navigate(routes.view.allSessions(session.id))

    // Pre-fill input if provided (after a small delay to ensure component is mounted)
    if (params.input) {
      setTimeout(() => handleInputChange(session.id, params.input!), 100)
    }
  }, [windowWorkspaceId, handleCreateSession, handleInputChange])

  const handleRespondToPermission = useCallback(async (
    sessionId: string,
    requestId: string,
    allowed: boolean,
    alwaysAllow: boolean,
    options?: import('../shared/types').PermissionResponseOptions,
  ) => {
    const success = await window.electronAPI.respondToPermission(sessionId, requestId, allowed, alwaysAllow, options)

    if (success) {
      // Remove only the first permission from the queue (the one we just responded to)
      setPendingPermissions(prev => {
        const next = new Map(prev)
        const queue = next.get(sessionId) || []
        const remainingQueue = queue.slice(1) // Remove first item
        if (remainingQueue.length === 0) {
          next.delete(sessionId)
        } else {
          next.set(sessionId, remainingQueue)
        }
        return next
      })
      // Note: No need to force session refresh - per-session atoms update automatically
    } else {
      // Response failed (agent/session gone) - clear the permission anyway
      // to avoid UI being stuck with stale permission
      setPendingPermissions(prev => {
        const next = new Map(prev)
        const queue = next.get(sessionId) || []
        const remainingQueue = queue.slice(1)
        if (remainingQueue.length === 0) {
          next.delete(sessionId)
        } else {
          next.set(sessionId, remainingQueue)
        }
        return next
      })
    }
  }, [])

  const handleRespondToCredential = useCallback(async (sessionId: string, requestId: string, response: CredentialResponse) => {
    const success = await window.electronAPI.respondToCredential(sessionId, requestId, response)

    if (success) {
      // Remove only the first credential from the queue (the one we just responded to)
      setPendingCredentials(prev => {
        const next = new Map(prev)
        const queue = next.get(sessionId) || []
        const remainingQueue = queue.slice(1) // Remove first item
        if (remainingQueue.length === 0) {
          next.delete(sessionId)
        } else {
          next.set(sessionId, remainingQueue)
        }
        return next
      })
      // Note: No need to force session refresh - per-session atoms update automatically
    } else {
      // Response failed (agent/session gone) - clear the credential anyway
      // to avoid UI being stuck with stale credential request
      setPendingCredentials(prev => {
        const next = new Map(prev)
        const queue = next.get(sessionId) || []
        const remainingQueue = queue.slice(1)
        if (remainingQueue.length === 0) {
          next.delete(sessionId)
        } else {
          next.set(sessionId, remainingQueue)
        }
        return next
      })
    }
  }, [])

  /**
   * Open a URL in the app's browser window, regardless of the person's link setting. The session
   * names the browser profile, so a link from a conversation lands in that conversation's window.
   */
  const openUrlInAppBrowser = useCallback(async (url: string, sessionId?: string) => {
    try {
      const opened = await window.electronAPI.browserPane.openUrl(url, sessionId)
      // That window is on the workspace's server here, so the person sees it through the viewer.
      if (usesServerBrowser && opened.tabId) {
        openBrowserView({ instanceId: opened.instanceId, tabId: opened.tabId })
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      console.error('Failed to open URL in the browser window:', error)
      toast.error(t('toast.failedToCreateBrowser'), { description: message })
    }
  }, [t, usesServerBrowser, openBrowserView])

  /** Open a URL in the person's own browser, regardless of the link setting. */
  const openUrlInSystemBrowser = useCallback(async (url: string) => {
    try {
      await window.electronAPI.openUrl(url)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      console.error('Failed to open URL:', error)
      // The blocked-URL classifier already explains WHY and (for file:) points the user at
      // preview blocks. Don't append the generic "use Open File instead" hint when the message
      // already carries that guidance.
      const hasRichGuidance = /URL blocked/.test(message)
      const tail = hasRichGuidance ? '' : '. If this is a local path, use Open File instead.'
      toast.error(t('toast.failedToOpenLink'), {
        description: `${message}${tail}`,
      })
    }
  }, [t])

  /**
   * Ask before acting on a path the app's own boundary refused.
   *
   * A link can point anywhere, and the file it names is not always the one its text shows, so the
   * person is shown the real path once and their answer is remembered for the session. Previewing
   * and opening share that answer: confirming a file once is enough for either.
   */
  const confirmPathForAction = useCallback(async (path: string): Promise<boolean> => {
    if (isPathConfirmed(path)) return true
    let verdict: Awaited<ReturnType<typeof window.electronAPI.checkFilePath>>
    try {
      verdict = await window.electronAPI.checkFilePath(path)
    } catch {
      // Let the action itself report a path it cannot resolve.
      return true
    }
    // The probe also says what the host resolved the path to; that is the path being confirmed,
    // and the one a later action will probe (and must not ask about again).
    const resolved = verdict.path ?? path
    if (resolved !== path && isPathConfirmed(resolved)) return true
    if (verdict.ok || verdict.reason === 'other') return true
    const confirmed = window.confirm(
      t(verdict.reason === 'sensitive' ? 'linkMenu.confirmSensitive' : 'linkMenu.confirmOutside', { path: resolved }),
    )
    if (confirmed) {
      markPathConfirmed(resolved)
      // The action that follows is handed the path the caller passed, which may be spelled a
      // little differently from what the probe resolved; both spellings are the same answer.
      if (resolved !== path) markPathConfirmed(path)
    }
    return confirmed
  }, [t])

  // Centralized link interceptor: classifies file types and decides whether to
  // show an in-app preview overlay or open externally. Replaces the old
  // handleOpenFile/handleOpenUrl that always opened in external apps.
  const linkInterceptor = useLinkInterceptor({
    openFileExternal: async (path) => {
      // The path belongs to the hub in a remote window — this machine cannot open it.
      if (isRemoteWindow) {
        toast.info(t('toast.fileOnServer'))
        return
      }
      if (!(await confirmPathForAction(path))) return
      try {
        await window.electronAPI.openFile(path, isPathConfirmed(path))
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error'
        console.error('Failed to open file:', error)
        toast.error(t('toast.failedToOpenFile'), {
          description: message,
        })
      }
    },
    openUrl: async (url, sessionId) => {
      // An address a browser window can hold goes to the app's own window unless the person
      // asked for their system browser (Settings → Links) — that window is the one the agent can
      // keep working on, which is why it is the default. Everything else — `mailto:`, someone
      // else's app scheme, `craftagents:`, and what cannot go anywhere at all — is the shell
      // opener's business: those answers, and their wording, live there.
      if (await shouldOpenLinkInAppBrowser(url)) {
        await openUrlInAppBrowser(url, sessionId)
        return
      }

      await openUrlInSystemBrowser(url)
    },
    showInFolder: async (path) => {
      // The path belongs to the hub in a remote window — this machine cannot reveal it.
      if (isRemoteWindow) {
        toast.info(t('toast.fileOnServer'))
        return
      }
      try {
        // Revealing only opens the containing folder — it neither reads nor runs the file, and the
        // menu choice is already the person's own action, so no boundary confirmation applies here.
        await window.electronAPI.showInFolder(path, true)
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error'
        console.error('Failed to show in folder:', error)
        toast.error(t("toast.failedToReveal", { fileManager: getFileManagerName() }), {
          description: message,
        })
      }
    },
    readFile: (path, trusted) => window.electronAPI.readFile(path, undefined, trusted),
    readFileDataUrl: (path, trusted) => window.electronAPI.readFileDataUrl(path, trusted),
    readFileBinary: (path, trusted) => window.electronAPI.readFileBinary(path, trusted),
    checkFilePath: (path) => window.electronAPI.checkFilePath(path),
    // A link can name a file that is no longer there. Say so, at the click, rather than opening an
    // empty preview or letting the system opener fail with a message about nothing.
    onPathMissing: (path) => toast.error(t('toast.fileNotFound'), { description: path }),
    // A path the boundary refused is the person's decision, but only after they are told which
    // file the link actually points at — the visible text may say something else entirely.
    confirmPreview: (path, reason) =>
      window.confirm(
        t(reason === 'sensitive' ? 'preview.confirmSensitive' : 'preview.confirmOutside', { path }),
      ),
    // The Web UI leaves links to the browser: there is no local file or menu to offer.
    linkMenu: !isWebUI,
  })

  /**
   * The preview window's "open in browser" — the one way out of an HTML preview that is not
   * another preview, and where the person's own setting decides *which* browser: the app's window
   * (the surface the agent can keep working on) or the one they use for everything else.
   *
   * What it opens is a file, and HTML drawn in a frame has no address to give it — a `srcDoc`
   * frame has no origin, no base and no scripts — so this is how the file becomes a page in a
   * browser, at its own address, where all of that works.
   */
  /**
   * Open a file as a page in the app's browser window, regardless of the link setting.
   */
  const openFileInAppBrowser = useCallback(async (path: string) => {
    if (!(await confirmPathForAction(path))) return
    try {
      const opened = await window.electronAPI.browserPane.openFile(path, undefined, isPathConfirmed(path))
      if (usesServerBrowser && opened.tabId) {
        openBrowserView({ instanceId: opened.instanceId, tabId: opened.tabId })
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      console.error('Failed to open file in the browser window:', error)
      toast.error(t('toast.failedToCreateBrowser'), { description: message })
    }
  }, [t, usesServerBrowser, openBrowserView, confirmPathForAction])

  /**
   * Open a file or folder as a `file://` page in the person's own browser.
   */
  const openFileInSystemBrowser = useCallback(async (path: string) => {
    // The path belongs to the hub in a remote window — this machine cannot address it.
    if (isRemoteWindow) {
      toast.info(t('toast.fileOnServer'))
      return
    }
    if (!(await confirmPathForAction(path))) return
    try {
      await window.electronAPI.openFileInSystemBrowser(path, isPathConfirmed(path))
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      console.error('Failed to open file in browser:', error)
      toast.error(t('toast.failedToOpenFile'), { description: message })
    }
  }, [isRemoteWindow, t, confirmPathForAction])

  /**
   * Put the file itself on the clipboard, so it can be pasted into a file manager or a mail
   * window. A remote window's file lives on the hub: this machine has nothing to copy.
   */
  const copyFile = useCallback(async (path: string) => {
    if (isRemoteWindow) {
      toast.info(t('toast.fileOnServer'))
      return
    }
    try {
      // Copying a file only puts its path on the clipboard (a file-manager paste target); the
      // file's bytes are never read here, so an explicit menu choice needs no boundary confirmation.
      await window.electronAPI.copyFileToClipboard(path, true)
      toast.success(t('toast.fileCopied'))
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      console.error('Failed to copy file:', error)
      toast.error(t('toast.failedToCopyFile'), { description: message })
    }
  }, [isRemoteWindow, t])

  /**
   * Put a copy of a media file where the person asks.
   *
   * The bytes come from the same served answer the player uses, so a remote window's file is
   * fetched from its hub rather than looked for on this machine.
   */
  const saveMediaCopy = useCallback(async (path: string) => {
    try {
      const result = await window.electronAPI.saveMediaCopy(path)
      if (!result.canceled) toast.success(t('toast.fileCopied'))
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      console.error('Failed to save a media copy:', error)
      toast.error(t('toast.failedToCopyFile'), { description: message })
    }
  }, [t])

  /**
   * Put the picture itself on the clipboard, so it can be pasted into a message or an editor.
   * Same remote rule as the file copy: the hub's files are not on this machine.
   */
  const copyImage = useCallback(async (path: string) => {
    if (isRemoteWindow) {
      toast.info(t('toast.fileOnServer'))
      return
    }
    try {
      // Copying an image only reads it into the local clipboard; it neither runs nor sends anything,
      // and the menu choice is the person's own action, so no boundary confirmation applies here.
      await window.electronAPI.copyImageToClipboard(path, true)
      toast.success(t('toast.imageCopied'))
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      console.error('Failed to copy image:', error)
      toast.error(t('toast.failedToCopyImage'), { description: message })
    }
  }, [isRemoteWindow, t])

  /**
   * Copy a picture the document names online. The download happens in main (`net.fetch`), because
   * a page's own `fetch` is subject to CORS while an `<img>` is not.
   */
  const copyImageUrl = useCallback(async (url: string) => {
    try {
      // A `data:`/`blob:` picture exists only in this document: it is drawn and written as a
      // bitmap, while an online one is fetched by main (a page's own fetch is subject to CORS).
      if (/^(?:data|blob):/i.test(url)) {
        await copyInlineImage(url)
      } else {
        await window.electronAPI.copyImageUrlToClipboard(url)
      }
      toast.success(t('toast.imageCopied'))
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      console.error('Failed to copy image URL:', error)
      toast.error(t('toast.failedToCopyImage'), { description: message })
    }
  }, [t])

  const openFileInBrowser = useCallback(async (path: string) => {
    // A file on the workspace's server has no local address to give the system browser: the
    // server's browser is the only place it can become a page, so the setting only decides
    // which browser a *local* file opens in.
    if (usesServerBrowser || await shouldOpenFileInAppBrowser()) {
      await openFileInAppBrowser(path)
      return
    }
    // The setting's other half is the person's own browser — the same answer the explicit row
    // gives, so the vague "Open" and "Open in System Browser" cannot drift apart.
    await openFileInSystemBrowser(path)
  }, [usesServerBrowser, openFileInAppBrowser, openFileInSystemBrowser])

  const connectionState = useTransportConnectionState()
  const showTransportConnectionBanner = shouldShowTransportConnectionBanner(connectionState)

  const handleReconnectTransport = useCallback(() => {
    void window.electronAPI.reconnectTransport().catch((error) => {
      const message = error instanceof Error ? error.message : 'Unknown error'
      toast.error(t('toast.reconnectFailed'), { description: message })
    })
  }, [])

  /**
   * Leave an unreachable hub for a workspace on this machine, in place — the same window, the
   * same renderer, now answered by the local server. Used by the "cannot connect" screen, so it
   * only touches local-only channels and works while the hub is down.
   */
  const handleSwitchToLocalWorkspace = useCallback(async (workspaceId: string) => {
    await window.electronAPI.switchLocalWorkspace(workspaceId)
    setWindowWorkspaceId(workspaceId)
    try {
      const needs = await window.electronAPI.getSetupNeeds()
      setSetupNeeds(needs)
      setAppState(needs.isFullyConfigured ? 'ready' : 'onboarding')
    } catch (error) {
      console.error('[App] Failed to read setup needs after switching to this machine:', error)
      setAppState('onboarding')
    }
  }, [setWindowWorkspaceId])

  /**
   * An anchored edit the server asked this window to perform.
   *
   * The editor showing the document is the only thing that can change it — that is what makes the
   * change one undoable step of its own history instead of a file that changed underneath. When no
   * overlay here has the document, the answer is "no", and the agent is told to write the file.
   */
  React.useEffect(() => {
    if (typeof window.electronAPI.onOfficeEditRequest !== 'function') return
    return window.electronAPI.onOfficeEditRequest((id, payload) => {
      void applyOfficeEdit(payload.path, payload.edit).then((result) => {
        window.electronAPI.respondOfficeEdit(id, result)
      })
    })
  }, [])

  /**
   * "Save what you are holding" — the host asks before an agent reads a file.
   *
   * The editor saves on a debounce, so the file trails the screen by a second or two, and by as long
   * as somebody keeps typing. Nothing here decides *when* that matters: the request comes with a
   * path, the editor showing it saves itself, and the answer says whether the file is now current.
   * A document in a conflict answers "no" — it cannot be saved by anything but its owner.
   */
  React.useEffect(() => {
    return window.electronAPI.onDocumentFlushRequest((id, path) => {
      void flushDocument(path).then((ok) => {
        window.electronAPI.respondDocumentFlush(
          id,
          ok ? { ok: true } : { ok: false, message: 'no editor could save it' },
        )
      })
    })
  }, [])

  // ── A file's own window ──────────────────────────────────────────────────────────────
  // Everything about *showing* a file already exists (the interceptor classifies it, reads what
  // the overlay needs, and renders the right surface), so this window does exactly what a click
  // does — once, on mount — and then closes itself when the preview is dismissed. A window whose
  // subject is one file has nothing to fall back to; leaving a blank shell behind it would be a
  // second thing to close.
  const fileWindowOpenedRef = React.useRef(false)
  /** The preview has been on screen at least once — reading a file is async, and closing before
   *  that would shut the window while its own document was still being read. */
  const fileWindowSeenRef = React.useRef(false)
  React.useEffect(() => {
    if (!isFileWindow || !fileWindowPath || fileWindowOpenedRef.current) return
    fileWindowOpenedRef.current = true
    if (!classifyFile(fileWindowPath).canPreview) {
      // Nothing here can show it; the system's own program is what the click would have used.
      void window.electronAPI.openFile(fileWindowPath).catch(() => undefined)
      void window.electronAPI.closeWindow().catch(() => undefined)
      return
    }
    void linkInterceptor.handleOpenFile(fileWindowPath)
  }, [isFileWindow, fileWindowPath, linkInterceptor.handleOpenFile])

  React.useEffect(() => {
    if (!isFileWindow) return
    if (linkInterceptor.previewState) {
      fileWindowSeenRef.current = true
      return
    }
    if (!fileWindowSeenRef.current) return
    void window.electronAPI.closeWindow().catch(() => undefined)
  }, [isFileWindow, linkInterceptor.previewState])

  // Tell main the preview is on screen so the window is shown at the file, not at a blank first
  // frame. Two frames: one for the commit to paint, one after it has.
  React.useEffect(() => {
    if (!isFileWindow || !linkInterceptor.previewState) return
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        window.electronAPI.fileWindowReady?.()
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [isFileWindow, linkInterceptor.previewState])

  const handleOpenFile = linkInterceptor.handleOpenFile

  /**
   * "Open this file in its editor" — asked by a panel, answered here.
   *
   * A panel cannot open a file in its own editor: the editor is the app's own overlay (markdown,
   * HTML, drawio, office). Routing by path is the same work a link in chat gets, so there is one
   * place that decides which editor a file opens in.
   */
  const fileEditorRequest = useAtomValue(fileEditorRequestAtom)
  const lastFileEditorAt = React.useRef(0)
  React.useEffect(() => {
    if (!fileEditorRequest) return
    if (fileEditorRequest.at === lastFileEditorAt.current) return
    lastFileEditorAt.current = fileEditorRequest.at
    handleOpenFile(fileEditorRequest.path)
  }, [fileEditorRequest, handleOpenFile])
  const handleOpenUrl = linkInterceptor.handleOpenUrl

  /**
   * A link clicked inside a sandboxed preview cannot reach React — the frame navigates the top
   * window instead — so main hands it over here. The ordinary path decides where it goes: the
   * workspace's browser by default, the system browser when the person asked for that.
   */
  useEffect(() => {
    return window.electronAPI.onBrowserOpenLink?.((url) => handleOpenUrl(url))
  }, [handleOpenUrl])

  /**
   * A right click inside a frame React cannot see (a sandboxed preview): main reports the link or
   * picture under the pointer, and the app's own menu opens where the click was — the same menu a
   * link in a message gets, with the address's picture copy when it was an image.
   */
  useEffect(() => {
    return window.electronAPI.onBrowserContextMenu?.((menu) => {
      const isImage = menu.mediaType === 'image' && !!menu.srcURL
      // An image wrapped in a link reports both: the picture is the subject, the link rides along.
      const secondaryLink = (menu.filePath || isImage)
        ? menu.linkFilePath
          ? { kind: 'file' as const, path: menu.linkFilePath }
          : menu.linkURL
            ? { kind: 'url' as const, url: menu.linkURL }
            : undefined
        : undefined
      // The subject is resolved below; a link that became a file has its own branch.
      // A link inside a frame React cannot see is followed by the frame itself on a left click;
      // it does not preview, so the menu must not offer to.
      const click: FileLinkClick = {
        x: menu.x,
        y: menu.y,
        button: 'right',
        preview: false,
        link: secondaryLink,
      }
      // A relative reference the preview's own origin served is a file: its own menu, with a
      // preview and a picture copy. Everything else is an address, whose menu is the browser pair.
      if (menu.filePath) {
        handleOpenFile(menu.filePath, click)
        return
      }
      // A link that resolved to a file has no address to dispatch; its own menu is the answer.
      if (!menu.linkURL && !isImage) {
        if (menu.linkFilePath) handleOpenFile(menu.linkFilePath, click)
        return
      }
      const target = isImage ? menu.srcURL : menu.linkURL
      const resolved = resolveMarkdownLinkTarget(target)
      if (resolved.kind === 'file') {
        handleOpenFile(resolved.path, click)
      } else {
        const isInline = /^(?:data|blob):/i.test(resolved.url)
        handleOpenUrl(
          resolved.url,
          undefined,
          isImage ? { ...click, image: true, ...(isInline ? { inline: true } : {}) } : click,
        )
      }
    })
  }, [handleOpenFile, handleOpenUrl])

  /** The menu for selected text, kept as its own binding so the effects below stay stable. */
  const openTextMenu = linkInterceptor.openTextMenu

  /**
   * A right click on text in a frame React cannot see — a preview, an editor's own document.
   *
   * Main reports it because a sandboxed frame's events never reach React. On an editable element
   * the menu offers cut, copy and paste: the frame's field is not this document's, so the command
   * is put back there by main (`editable-frame.ts`) rather than by restoring a selection here.
   */
  useEffect(() => {
    return window.electronAPI.onBrowserTextMenu?.((menu) => {
      openTextMenu(menu.text, menu.x, menu.y, { html: menu.html, editable: menu.editable, inFrame: true })
    })
  }, [openTextMenu])

  /**
   * A right click in the app's own document.
   *
   * An editable field — the composer's rich text, a dialog's input, the Tiptap editing face —
   * answers with cut, copy and paste, and opens its menu even with nothing selected: paste is
   * about the caret. A link or a picture inside one is still text being edited, so it gets that
   * menu too; the link's own menu belongs to faces nobody can type in (the reading face), whose
   * handlers answer — and prevent the default — before this listener sees the event. What is left
   * after that is a plain selection, which gets copy.
   */
  const editableFieldRef = useRef<HTMLElement | null>(null)
  const editableSelectionRef = useRef<EditableSelection | null>(null)

  /**
   * Run one editing command in the field the menu was opened on.
   *
   * The menu has the focus while it is up, so the field and its caret are handed back first —
   * `webContents.cut/copy/paste` act on whatever is focused, and a paste has to land where the
   * person right-clicked rather than on the row they chose. A field inside a preview frame is not
   * in this document, so that hand-back is the main process's job there (`editable-frame.ts`).
   */
  const runEditableAction = useCallback((action: 'cut' | 'copy' | 'paste') => {
    // A menu opened inside a preview frame has no field in *this* document: main focuses that
    // frame's own element before the command, so there is nothing to hand back here — and
    // restoring a stale field would send the command to the wrong document altogether.
    const inFrame = linkInterceptor.linkMenu?.kind === 'text' && linkInterceptor.linkMenu.inFrame === true
    if (!inFrame) {
      const field = editableFieldRef.current
      if (!field) return
      restoreEditableSelection(field, editableSelectionRef.current)
    }
    const api = window.electronAPI
    if (action === 'cut') void api?.menuCut?.()
    else if (action === 'copy') void api?.menuCopy?.()
    else void api?.menuPaste?.()
  }, [linkInterceptor.linkMenu])

  /**
   * A right click anywhere in the app's own document.
   *
   * Listened for on the document rather than on the app's root: dialogs, popovers and menus render
   * through portals into `document.body`, outside that root, and a search or rename field there
   * still needs the same menu. A surface with its own menu — a link, a picture, a file row, the
   * Tiptap editor — has already answered (it prevented the default or stopped the event), so this
   * never competes with it.
   */
  useEffect(() => {
    const onContextMenu = (event: MouseEvent) => {
      if (event.defaultPrevented) return
      const target = event.target as HTMLElement | null
      if (target?.closest('[role="menu"], [data-radix-popper-content-wrapper]')) return
      // The editable field is checked before the link/picture bail-out below: a right click on a
      // link while editing is a click in the text being edited, not a request for its file menu.
      const field = editableFieldOf(target)
      if (field) {
        event.preventDefault()
        editableFieldRef.current = field
        editableSelectionRef.current = editableSelectionOf(field)
        openTextMenu(selectionTextOf(event), event.clientX, event.clientY, {
          editable: true,
          html: selectionHtmlOf(target),
        })
        return
      }
      // A link, a picture or a menu outside an editable field has its own handler; if nothing
      // answered it, there is nothing useful this menu could offer.
      if (target?.closest('a, img')) return
      const text = selectionTextOf(event)
      if (!text.trim()) return
      event.preventDefault()
      openTextMenu(text, event.clientX, event.clientY, { html: selectionHtmlOf(target) })
    }
    document.addEventListener('contextmenu', onContextMenu)
    return () => document.removeEventListener('contextmenu', onContextMenu)
  }, [openTextMenu])

  const handleOpenSettings = useCallback(() => {
    navigate(routes.view.settings())
  }, [])

  const handleOpenKeyboardShortcuts = useCallback(() => {
    navigate(routes.view.settings('shortcuts'))
  }, [])

  const handleOpenStoredUserPreferences = useCallback(() => {
    navigate(routes.view.settings('preferences'))
  }, [])

  // Show reset confirmation dialog
  const handleReset = useCallback(() => {
    setShowResetDialog(true)
  }, [])

  // Execute reset after user confirms in dialog
  const executeReset = useCallback(async () => {
    try {
      await window.electronAPI.logout()
      // Reset all state
      // Clear session atoms - initialize with empty array clears all per-session atoms
      initializeSessions([])
      setWorkspaces([])
      setWindowWorkspaceId(null)
      // Reset setupNeeds to force fresh onboarding start
      setSetupNeeds({
        needsBillingConfig: true,
        needsCredentials: true,
        isFullyConfigured: false,
      })
      // Reset onboarding hook state
      onboarding.reset()
      setAppState('onboarding')
    } catch (error) {
      console.error('Reset failed:', error)
    } finally {
      setShowResetDialog(false)
    }
  }, [onboarding, initializeSessions])

  // Handle workspace selection
  // - Default: switch workspace in same window (in-window switching, local or remote)
  // - With openInNewWindow=true: open a window for that workspace instead
  const handleSelectWorkspace = useCallback(async (workspaceId: string, openInNewWindow = false) => {
    // If selecting current workspace, do nothing
    if (workspaceId === windowWorkspaceId) return

    if (openInNewWindow) {
      // A remote window opens another remote window on the same hub; a local one opens (or
      // focuses) the window that workspace already has.
      if (isRemoteWindow) await window.electronAPI.openRemoteWindow(workspaceId)
      else window.electronAPI.openWorkspace(workspaceId)
      return
    }

    // Where the window is *now*, read from the atom rather than the rendered state: a server
    // switch has just re-pointed the transport, and the state update may not have flushed yet.
    // Taking the wrong branch here would ask a freshly-local window to switch hub workspace.
    if (store.get(windowIsRemoteAtom)) {
      // In place — the window and its hub connection stay; only the workspace that connection
      // speaks for changes (no handshake, no replay). The hub is the authority, so a refused
      // switch leaves the window where it was.
      try {
        await window.electronAPI.switchRemoteWorkspace(workspaceId)
      } catch (err) {
        toast.error(t('toast.failedToSwitchWorkspace'), {
          description: err instanceof Error ? err.message : String(err),
        })
        return
      }
    } else {
      // 1. Update the main process's window-workspace mapping
      await window.electronAPI.switchWorkspace(workspaceId)
    }

    // 2. Update React state to trigger re-renders
    setWindowWorkspaceId(workspaceId)

    // 3. Clear selected session - the old session belongs to the previous workspace
    // and should not remain selected when switching to a new workspace.
    // This prevents showing stale session data from the wrong workspace.
    setSession({ selected: null })

    // 4. Clear pending permissions/credentials (not relevant to new workspace)
    setPendingPermissions(new Map())
    setPendingCredentials(new Map())

    // 5. Clear session options from previous workspace
    // (session IDs are unique UUIDs, but clearing prevents unbounded memory growth
    // and ensures no stale state from old workspace persists)
    setSessionOptions(new Map())

    // 6. Clear message drafts from previous workspace
    // (prevents memory growth on repeated workspace switches)
    sessionDraftsRef.current.clear()

    // 7. Reset sources and skills atoms to empty
    // (prevents stale data flash during workspace switch - AppShell will reload)
    store.set(sourcesAtom, [])
    store.set(skillsAtom, [])

    // 8. Clear session atoms BEFORE workspace switch
    // This prevents stale session data from the previous workspace being visible.
    store.set(sessionMetaMapAtom, new Map())
    store.set(sessionIdsAtom, [])

    // 9. Load the session list for where the window now is.
    // A switch does not reliably produce a stale reconnect — a hub switch does, a local one does
    // not, and a server switch produces one whose timing is not ours to depend on. Fetching here
    // also settles the race where that reconnect's refresh lands before the atoms were cleared.
    void refreshSessionListMetadataFromServer({ removeMissing: false, reason: 'workspace-switch' })

    // Note: NavigationContext detects the workspaceId change and handles
    // panel restoration from the stored workspace URL (or defaults to allSessions).
  }, [windowWorkspaceId, isRemoteWindow, setSession, store, t, refreshSessionListMetadataFromServer])

  // Handle workspace switch by slug (called by NavigationContext on popstate when ?ws= changes)
  const handleSwitchWorkspaceBySlug = useCallback((slug: string) => {
    const target = workspaces.find(w => w.slug === slug)
    if (target) {
      handleSelectWorkspace(target.id)
    }
  }, [workspaces, handleSelectWorkspace])

  // Handle workspace refresh (e.g., after icon upload)
  const handleRefreshWorkspaces = useCallback(() => {
    window.electronAPI.getWorkspaces().then(setWorkspaces)
  }, [])

  // Handle cancel during onboarding
  const handleOnboardingCancel = useCallback(() => {
    onboarding.handleCancel()
  }, [onboarding])

  // Build context value for AppShell component
  // This is memoized to prevent unnecessary re-renders
  // IMPORTANT: Must be before early returns to maintain consistent hook order
  const appShellContextValue = useMemo<AppShellContextType>(() => ({
    // Data
    // NOTE: sessions is NOT included - use sessionMetaMapAtom for listing
    // and useSession(id) hook for individual sessions. This prevents memory leaks.
    workspaces,
    activeWorkspaceId: windowWorkspaceId,
    activeWorkspaceSlug: windowWorkspaceSlug,
    llmConnections,
    workspaceDefaultLlmConnection,
    refreshLlmConnections,
    pendingPermissions,
    pendingCredentials,
    getDraft,
    getDraftAttachmentRefs,
    hydrateDraftAttachments,
    sessionOptions,
    // Session callbacks
    onCreateSession: handleCreateSession,
    onSendMessage: handleSendMessage,
    onRenameSession: handleRenameSession,
    onFlagSession: handleFlagSession,
    onUnflagSession: handleUnflagSession,
    onArchiveSession: handleArchiveSession,
    onUnarchiveSession: handleUnarchiveSession,
    onMarkSessionRead: handleMarkSessionRead,
    onMarkSessionUnread: handleMarkSessionUnread,
    onSetActiveViewingSession: handleSetActiveViewingSession,
    onSessionStatusChange: handleSessionStatusChange,
    onDeleteSession: handleDeleteSession,
    onRespondToPermission: handleRespondToPermission,
    onRespondToCredential: handleRespondToCredential,
    // File/URL handlers
    onOpenFile: handleOpenFile,
    onOpenUrl: handleOpenUrl,
    // Workspace
    onSelectWorkspace: handleSelectWorkspace,
    onRefreshWorkspaces: handleRefreshWorkspaces,
    // App actions
    onOpenSettings: handleOpenSettings,
    onOpenKeyboardShortcuts: handleOpenKeyboardShortcuts,
    onOpenStoredUserPreferences: handleOpenStoredUserPreferences,
    onReset: handleReset,
    // Session options
    onSessionOptionsChange: handleSessionOptionsChange,
    onInputChange: handleInputChange,
    onAttachmentsChange: handleAttachmentsChange,
    // New chat (via deep link navigation)
    openNewChat,
  }), [
    // NOTE: sessions removed to prevent memory leaks - components use atoms instead
    workspaces,
    windowWorkspaceId,
    windowWorkspaceSlug,
    llmConnections,
    workspaceDefaultLlmConnection,
    refreshLlmConnections,
    pendingPermissions,
    pendingCredentials,
    getDraft,
    getDraftAttachmentRefs,
    hydrateDraftAttachments,
    sessionOptions,
    handleCreateSession,
    handleSendMessage,
    handleRenameSession,
    handleFlagSession,
    handleUnflagSession,
    handleArchiveSession,
    handleUnarchiveSession,
    handleMarkSessionRead,
    handleMarkSessionUnread,
    handleSetActiveViewingSession,
    handleSessionStatusChange,
    handleDeleteSession,
    handleRespondToPermission,
    handleRespondToCredential,
    handleOpenFile,
    handleOpenUrl,
    handleSelectWorkspace,
    handleRefreshWorkspaces,
    handleOpenSettings,
    handleOpenKeyboardShortcuts,
    handleOpenStoredUserPreferences,
    handleReset,
    handleSessionOptionsChange,
    handleInputChange,
    handleAttachmentsChange,
    openNewChat,
  ])

  /**
   * Hand a piece of a file to the conversation.
   *
   * What goes in is the piece itself — an element's markup from the HTML editor, the selected
   * words from a document — plus the file it came from, so the agent edits the file instead of
   * answering about a copy of a snippet. It is *appended* to the draft, the way a picked element
   * chip is: the person was writing a request, and a reference is added to it rather than
   * replacing it.
   *
   * The draft is written through `handleInputChange` (which is what a composer reads on
   * mount) *and* announced with the restore event (which is what one already open reads),
   * then the caret is put there so the request can be finished.
   */
  const sendHtmlSelectionToChat = useCallback(({ path, html, text, start, end, hash, coords }: { path: string; html?: string; text?: string; start?: number; end?: number; hash?: string; coords?: 'file' | 'editor' }) => {
    const sessionId = sessionSelection.selected
    if (!sessionId) return
    // A document selection is prose the person is looking at, so it travels as a quote; an
    // element is markup, so it travels as an HTML block. The file always goes with it — and so do
    // the offsets when the editor knew them: "characters 120–180 of version ab12cd3" is the only
    // way to say *which* occurrence the person meant when the same words appear twice.
    const body = html !== undefined ? `\`\`\`html\n${html}\n\`\`\`\n` : `> ${(text ?? '').replace(/\n/g, '\n> ')}\n`
    const where =
      start !== undefined && end !== undefined
        ? `（${coords === 'editor' ? t('preview.anchorEditor', { start, end }) : t('preview.anchorFile', { start, end })}${
            hash ? ` · ${t('preview.anchorVersion', { hash })}` : ''
          }）`
        : ''
    const reference = `${path}${where}\n\n${body}`
    const next = appendRestoredInput(getDraft(sessionId), reference)
    handleInputChange(sessionId, next)
    dispatchRestoreInput(sessionId, next)
    dispatchFocusInputEvent({ sessionId })
  }, [sessionSelection.selected, getDraft, handleInputChange])

  // The window's own controls step aside while a fullscreen overlay is open: the overlay brings its
  // own close button, and the two side by side read as two ways to close two different things. On
  // Windows that is the app's own caption buttons (`WindowControls`); on macOS it is the traffic
  // lights, which belong to the OS and are hidden by the main process instead. Overlays that are not
  // built on `FullscreenOverlayBase` — the splash screen, the workspace picker, reauth — never ask,
  // so the buttons stay, which is also where macOS keeps its lights.
  const [captionButtonsVisible, setCaptionButtonsVisible] = useState(true)

  // Platform actions for @craft-agent/ui components (overlays, etc.)
  // Memoized to prevent re-renders when these callbacks don't change
  // NOTE: Must be defined before early returns to maintain consistent hook order
  const openFileInWindow = useCallback((path: string) => {
    if (isWebUI || !windowWorkspaceId) return
    void window.electronAPI.openFileWindow(windowWorkspaceId, path).catch((err: unknown) => {
      console.error('Failed to open file window:', err)
    })
  }, [isWebUI, windowWorkspaceId])

  const platformActions = useMemo(() => ({
    onOpenFile: handleOpenFile,
    // A file's own window is already that preview: offering "open in its own window" there
    // would only be a menu row that does nothing.
    onOpenFileInWindow: isWebUI || isFileWindow ? undefined : openFileInWindow,
    // The platform callback has no conversation of its own; the chat page supplies its own
    // wrapper when a link needs one.
    onOpenUrl: (url: string, click?: import('@craft-agent/ui').FileLinkClick) =>
      handleOpenUrl(url, undefined, click),
    // Bypass link interceptor — opens file directly in system editor.
    // Used by overlay header badges (when already viewing a file, "Open" should launch editor).
    onOpenFileExternal: linkInterceptor.openFileExternal,
    // Read file contents as UTF-8 string (used by datatable/spreadsheet/html-preview src fields)
    onReadFile: (path: string) => window.electronAPI.readFile(path, undefined, isPathConfirmed(path)),
    // Read file as data URL (used by image-preview blocks)
    onReadFileDataUrl: (path: string) => window.electronAPI.readFileDataUrl(path, isPathConfirmed(path)),
    // Read file as binary Uint8Array (used by PDF preview blocks)
    onReadFileBinary: (path: string) => window.electronAPI.readFileBinary(path, isPathConfirmed(path)),
    // A cut's playable page — what a timeline-preview card mounts in its frame. The host answers
    // the bundle's craft-local origin on the desktop, or the hub's `/api/html/<folder>/…` route
    // carrying a scoped preview token (the card's frame is sandboxed without same-origin, so it
    // has no session cookie). A browser tab joins the route to the address it reached the hub on;
    // the hub itself cannot know that address (LAN IP, reverse proxy).
    onGetTimelinePlayerUrl: async (path: string) => {
      const result = await window.electronAPI.getTimelinePlayerUrl(path)
      if (!result) return null
      if (isWebUI && result.route) return `${window.location.origin}${result.route}`
      return result.url
    },
    // The origin a preview's folder is served at, for the document's `<base>` (relative references).
    // The desktop's main process hands out a `craft-local://` label; a browser tab has no such
    // scheme, so the hub serves the same folder on its own origin (`/api/html/…`) and that address
    // is the base — the arrangement `/drawio` and `/office` already use here.
    isDesktopApp: !isWebUI && !isRemoteWindow,
    onGetHtmlOrigin: isWebUI
      ? async (path: string) => {
          const folder = previewFolderOf(path)
          if (!folder) return null
          return `${window.location.origin}${HTML_PREVIEW_ROUTE_BASE}/${encodePreviewFolder(folder)}`
        }
      : (path: string) => window.electronAPI.getHtmlOrigin(path),
    // Write file contents as UTF-8 string (a file the person is editing in place)
    onWriteFile: (path: string, content: string) => window.electronAPI.writeFile(path, content),
    // Write bytes (the office editors hand back a docx/xlsx/pptx, which is an archive, not text)
    onWriteFileBinary: async (path: string, data: Uint8Array, overwrite?: boolean) => {
      await window.electronAPI.writeFileBinary(path, data, overwrite)
    },
    // A file this host produced but could not place: the desktop saves it, a tab downloads it —
    // so there is one delivery path and not two.
    onSaveProducedFile: (download: { id: string; name: string; size: number; mime: string }) =>
      window.electronAPI.saveProducedFile(download),
    // Where a copy goes, when a document editor offers Save As (a redaction copy is one of these).
    // The dialog is the client's — a hub can write files, but only a person knows a path they can
    // reach — so this crosses the same capability bridge `openFileDialog` does.
    onSaveFileDialog: async (spec: {
      title?: string
      defaultPath?: string
      filters?: Array<{ name: string; extensions: string[] }>
    }) => {
      const answer = await window.electronAPI.saveFileDialog(spec)
      return answer.canceled ? null : answer.filePath
    },
    // Open the HTML a preview window is showing in a browser (used by html-preview blocks and
    // the file preview window). Which browser is the person's setting — see openFileInBrowser.
    onOpenFileInBrowser: (path: string) => {
      void openFileInBrowser(path)
    },
    // The menu's two explicit browser rows say where, so no setting is consulted.
    onOpenFileInAppBrowser: (path: string) => {
      void openFileInAppBrowser(path)
    },
    // A browser tab is already the person's own browser, and a hub file has no address to give
    // it — the row is absent here rather than calling a handler no server has.
    onOpenFileInSystemBrowser: isWebUI
      ? undefined
      : (path: string) => {
          void openFileInSystemBrowser(path)
        },
    // Hand an element from the visual HTML editor to the conversation's composer
    onSendToChat: sendHtmlSelectionToChat,
    // The origin the bundled drawio editor is served at (used by drawio-preview blocks).
    // The web UI has no local app to serve `craft-local://`; its hub serves the same bundle at
    // `/drawio/` on the app's own origin.
    onGetDrawioOrigin: () => isWebUI
      ? Promise.resolve(`${window.location.origin}/drawio`)
      : window.electronAPI.getDrawioOrigin(),
    // The mind-map editor is served the same way: the hub at `/xmind`, the desktop at a
    // `craft-local://` label only its main process can hand out.
    onGetXmindOrigin: () => isWebUI
      ? Promise.resolve(`${window.location.origin}/xmind`)
      : window.electronAPI.getXmindOrigin(),
    // The origin the vendored office editors are served at (used by OfficeFrame). Same split
    // as drawio: the hub serves them at `/office/` on its own origin, the desktop app at a
    // `craft-local://` label only its main process can hand out.
    // The deck editor’s document lives in the main process, so its calls are one RPC.
    onOfficeDeck: (method: string, args: unknown[]) => window.electronAPI.officeDeck(method, args),
    onOfficeWorkbook: (method: string, args: unknown[]) => window.electronAPI.officeWorkbook(method, args),
    onOfficePdf: (method: string, args: unknown[]) => window.electronAPI.officePdf(method, args),
    // The docs editor's own Export as PDF: printing happens in main (the editor has to be the top
    // document), the renderer only names the file.
    onOfficeExportPdf: (path: string, outPath?: string) => window.electronAPI.exportOfficePdf(path, outPath),
    // The editors' Insert Image / Save Image As go through the same client dialogs the app uses.
    onOpenFileDialog: () => window.electronAPI.openFileDialog(),
    // A folder, for the editors' "export these images here". Same capability the working-directory
    // picker uses (`dialog:openFolder`), which the client answers with a native directory dialog.
    onPickDirectory: () => window.electronAPI.openFolderDialog(),
    onDocumentOpenChange: (path: string, open: boolean) => {
      void window.electronAPI.setDocumentOpen(path, open).catch(() => undefined)
    },
    onDocumentDirtyChange: (path: string, dirty: boolean) => {
      void window.electronAPI.setDocumentDirty(path, dirty).catch(() => undefined)
    },
    onGetOfficeOrigin: () => isWebUI
      ? Promise.resolve(`${window.location.origin}/office`)
      : window.electronAPI.getOfficeOrigin(),
    // The project files tree changed on disk. The event's payload is dropped on purpose: what a
    // listener does with this is re-read the file (see PlatformActions).
    onProjectFilesChanged: (callback: () => void) =>
      window.electronAPI.onProjectFilesChanged(() => callback()),
    // A document the office hosts wrote. Absolute path, unlike the watcher's, so a preview can
    // decide for itself whether this is its own file.
    onOfficeFileWritten: (callback: (path: string) => void) => window.electronAPI.onOfficeFileWritten(callback),
    // Put the file itself on the OS clipboard (preview header's title menu)
    onCopyFile: (path: string) => {
      void copyFile(path)
    },
    // Reveal a file in the system file manager (Finder on macOS, Explorer on Windows, etc.)
    onRevealInFinder: (path: string) => {
      // Same as the link menu's reveal: opening the container folder needs no confirmation.
      window.electronAPI.showInFolder(path, true).catch(() => {})
    },
    // Platform-specific file manager name for UI labels
    fileManagerName: getFileManagerName(),
    // The window's own controls, shown or put away for as long as an overlay asks (see
    // `captionButtonsVisible` above). The IPC reaches the macOS traffic lights; on Windows the
    // buttons are ours, so the same call also hides them in the renderer.
    onSetTrafficLightsVisible: (visible: boolean) => {
      setCaptionButtonsVisible(visible)
      window.electronAPI.setTrafficLightsVisible(visible)
    },
  }), [handleOpenFile, handleOpenUrl, openFileInBrowser, openFileInAppBrowser, openFileInSystemBrowser, linkInterceptor.openFileExternal, sendHtmlSelectionToChat, isRemoteWindow, isFileWindow, copyFile])

  // A file's own window previews one file and nothing else: it skips the startup screens and the
  // splash, which would otherwise cover the preview with a boot animation and hold it back until
  // sessions load — the flash/flash-and-jump you saw when opening a preview in its own window.
  if (!isFileWindow) {
    // Loading state - show splash screen
    if (appState === 'loading') {
      return <SplashScreen isExiting={false} />
    }

    // Reauth state - session expired, need to re-login
    // ModalProvider + WindowCloseHandler ensures X button works on Windows
    if (appState === 'reauth') {
      return (
        <DismissibleLayerProvider>
          <ModalProvider>
            <WindowCloseHandler />
            <ReauthScreen
              onLogin={handleReauthLogin}
              onReset={handleReauthReset}
            />
            <ResetConfirmationDialog
              open={showResetDialog}
              onConfirm={executeReset}
              onCancel={() => setShowResetDialog(false)}
            />
          </ModalProvider>
        </DismissibleLayerProvider>
      )
    }

    // Onboarding state
    // ModalProvider + WindowCloseHandler ensures X button works on Windows
    // (without this, the close IPC message has no listener and window stays open)
    if (appState === 'onboarding') {
      return (
        <DismissibleLayerProvider>
          <ModalProvider>
            <WindowCloseHandler />
            <OnboardingWizard
              state={onboarding.state}
              onContinue={onboarding.handleContinue}
              onBack={onboarding.handleBack}
              onSelectProvider={onboarding.handleSelectProvider}
              onSkipSetup={onboarding.handleSkipSetup}
              onSelectApiSetupMethod={onboarding.handleSelectApiSetupMethod}
              onSubmitCredential={onboarding.handleSubmitCredential}
              onSubmitLocalModel={onboarding.handleSubmitLocalModel}
              onStartOAuth={onboarding.handleStartOAuth}
              onFinish={onboarding.handleFinish}
              isWaitingForCode={onboarding.isWaitingForCode}
              onSubmitAuthCode={onboarding.handleSubmitAuthCode}
              onCancelOAuth={onboarding.handleCancelOAuth}
              copilotDeviceCode={onboarding.copilotDeviceCode}
              onBrowseGitBash={onboarding.handleBrowseGitBash}
              onUseGitBashPath={onboarding.handleUseGitBashPath}
              onRecheckGitBash={onboarding.handleRecheckGitBash}
              onClearError={onboarding.handleClearError}
            />
          </ModalProvider>
        </DismissibleLayerProvider>
      )
    }

    // Remote target unreachable — a remote window whose hub cannot be reached. Unlike onboarding,
    // this is not a setup problem: the target is named, the failure is explained, and the person
    // can either retry or keep working on this machine.
    if (appState === 'remote-unreachable') {
      return (
        <DismissibleLayerProvider>
          <ModalProvider>
            <WindowCloseHandler />
            <RemoteUnreachableScreen
              target={remoteTarget}
              connectionState={connectionState}
              onRetry={handleReconnectTransport}
              onSwitchToLocal={handleSwitchToLocalWorkspace}
            />
          </ModalProvider>
        </DismissibleLayerProvider>
      )
    }

    // Workspace picker — remote window with no hub workspace selected
    if (appState === 'workspace-picker') {
      return (
        <DismissibleLayerProvider>
          <ModalProvider>
            <WindowCloseHandler />
            <WorkspacePicker
              onSelectWorkspace={async (id) => {
                if (isRemoteWindow) {
                  // The hub had no workspace yet: this window takes the picked one, in place.
                  await window.electronAPI.switchRemoteWorkspace(id)
                } else {
                  await window.electronAPI.switchWorkspace(id)
                }
                setWindowWorkspaceId(id)
                setAppState('ready')
              }}
            />
          </ModalProvider>
        </DismissibleLayerProvider>
      )
    }
  }

  // Show splash until exit animation completes
  const showSplash = !splashHidden && !isFileWindow

  // Ready state - main app with splash overlay during data loading
  return (
    <PlatformProvider actions={platformActions}>
    <ShikiThemeProvider shikiTheme={shikiTheme}>
      <ActionRegistryProvider>
      <FocusProvider>
        <DismissibleLayerProvider>
        <ModalProvider>
        <TooltipProvider delayDuration={0}>
        <NavigationProvider
          workspaceId={windowWorkspaceId}
          workspaceSlug={windowWorkspaceSlug}
          onSwitchWorkspaceBySlug={handleSwitchWorkspaceBySlug}
          onCreateSession={handleCreateSession}
          onInputChange={handleInputChange}
          getDraft={getDraft}
          onAutoDeleteEmptySession={handleAutoDeleteEmptySession}
          isReady={appState === 'ready'}
          isSessionsReady={sessionsLoaded}
        >
          {/* Handle window close requests (X button, Cmd+W) - close modal first if open */}
          <WindowCloseHandler />

          {/* Splash screen overlay - fades out when fully ready */}
          {showSplash && (
            <SplashScreen
              isExiting={splashExiting}
              onExitComplete={handleSplashExitComplete}
            />
          )}

          {/* Main UI - always rendered, splash fades away to reveal it */}
          <div
            className="h-full flex flex-col text-foreground"
            style={{ paddingTop: 'var(--topbar-height)' }}
          >
            {showTransportConnectionBanner && connectionState && (
              <TransportConnectionBanner
                state={connectionState}
                onRetry={handleReconnectTransport}
              />
            )}
            <div className="flex-1 min-h-0">
              {sessionLoadError ? (
                <SessionLoadErrorScreen
                  message={sessionLoadError}
                  onRetry={() => { void loadSessionsFromServer() }}
                />
              ) : isFileWindow ? (
                // The preview overlay draws over this; the pane behind it only has to exist.
                <div className="h-full w-full bg-background" />
              ) : (
                <AppShell
                  contextValue={appShellContextValue}
                  defaultLayout={[20, 32, 48]}
                  menuNewChatTrigger={menuNewChatTrigger}
                  isFocusedMode={isFocusedMode}
                />
              )}
            </div>
            {/* The window's own caption buttons, on Windows only. A file's own window keeps the
                standard title bar, so it wears the OS's buttons and must not get these on top.
                Hidden for as long as a fullscreen overlay is open — that overlay has its own close
                button, and two of them next to each other read as two ways to close two different
                things. */}
            {!isFileWindow && captionButtonsVisible && <WindowControls />}
            <ResetConfirmationDialog
              open={showResetDialog}
              onConfirm={executeReset}
              onCancel={() => setShowResetDialog(false)}
            />
          </div>

          {/* File preview overlay — rendered by the link interceptor when a previewable file is clicked.
              A preview is one panel: when one throws, the panel says what happened and the app keeps
              running. Before this boundary an exception in an overlay replaced the whole window with
              "please restart", which named neither the file nor the reason. */}
          {linkInterceptor.previewState && (
            <div className="contents">
            <PreviewErrorBoundary key={linkInterceptor.previewState.filePath} onClose={linkInterceptor.closePreview}>
            <FilePreviewRenderer
              state={linkInterceptor.previewState}
              onClose={linkInterceptor.closePreview}
              loadDataUrl={linkInterceptor.readFileDataUrl}
              loadPdfData={linkInterceptor.readFileBinary}
              isDark={isDark}
              onOpenFile={handleOpenFile}
              onOpenUrl={(url, click) => handleOpenUrl(url, undefined, click)}
              onOpenFileInBrowser={openFileInBrowser}
              workspaceRootPath={workspaces.find((workspace) => workspace.id === windowWorkspaceId)?.rootPath}
            />
            </PreviewErrorBoundary>
            </div>
          )}

          {/* File-link menu — opened by the link interceptor when a local file link is clicked */}
          <LinkActionMenu
            menu={linkInterceptor.linkMenu}
            onClose={linkInterceptor.closeLinkMenu}
            onPreview={linkInterceptor.previewFile}
            onOpenFileInWindow={isWebUI || isFileWindow ? undefined : openFileInWindow}
            onOpenFileExternal={linkInterceptor.openFileExternal}
            onReveal={linkInterceptor.showInFolder}
            onCopyFile={copyFile}
            onSaveMediaCopy={typeof window.electronAPI?.saveMediaCopy === 'function' ? saveMediaCopy : undefined}
            onCopyImage={copyImage}
            onCopyImageUrl={copyImageUrl}
            onOpenFileInAppBrowser={openFileInAppBrowser}
            onOpenFileInSystemBrowser={openFileInSystemBrowser}
            onOpenUrlInAppBrowser={openUrlInAppBrowser}
            onOpenUrlInSystemBrowser={openUrlInSystemBrowser}
            onEditAction={runEditableAction}
          />
        </NavigationProvider>
        </TooltipProvider>
        </ModalProvider>
        </DismissibleLayerProvider>
      </FocusProvider>
      </ActionRegistryProvider>
    </ShikiThemeProvider>
    </PlatformProvider>
  )
}

/**
 * Component that handles window close requests.
 * Must be inside ModalProvider to access the modal registry.
 */
function WindowCloseHandler() {
  useWindowCloseHandler()
  return null
}

/**
 * A preview that throws is one panel's problem.
 *
 * Every overlay is somebody else's component — an office editor in a frame, a pdf reader, an image —
 * and one of them failing used to take the whole window down: the crash screen says "please restart
 * the app" and names neither the file nor the exception, which is the least useful thing a person
 * can be told while looking at a document. Here the panel keeps the app, says which file it was, and
 * prints the message, so the next report is a diagnosis instead of a mystery.
 */
class PreviewErrorBoundary extends React.Component<
  { children: React.ReactNode; onClose: () => void },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error }
  }

  componentDidCatch(error: Error): void {
    console.error('[preview] overlay threw:', error)
  }

  render(): React.ReactNode {
    if (!this.state.error) return this.props.children
    return (
      <div className="fixed inset-0 z-[60] flex items-center justify-center bg-background/95 p-8">
        <div className="w-full max-w-xl rounded-lg border border-border bg-background p-6 shadow-lg">
          <p className="text-[15px] font-medium text-foreground">{i18n.t('toast.failedToOpenFile')}</p>
          <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-muted/40 p-3 text-[12px] text-muted-foreground">
            {this.state.error.message}
          </pre>
          <button
            onClick={this.props.onClose}
            className="mt-4 rounded-md bg-background px-3 py-1.5 text-[13px] text-foreground/70 shadow-minimal"
          >
            {i18n.t('common.close')}
          </button>
        </div>
      </div>
    )
  }
}

/**
 * FilePreviewRenderer - Routes file preview state to the correct overlay component.
 *
 * Handles all preview types from the link interceptor:
 * - image → ImagePreviewOverlay (binary, loaded via data URL)
 * - video/audio → MediaPreviewOverlay (played from the served URL, so it can seek)
 * - pdf → PDFPreviewOverlay (pdf.js/react-pdf, a reader; the GenOffice editor is behind its
 *   "annotate" button, so a 8 MB editor is not what answers a click that meant "read this")
 * - code/text → CodePreviewOverlay (syntax highlighted)
 * - markdown → MarkdownFileOverlay (the document itself, editable, saved back to the file)
 * - json → JSONPreviewOverlay
 * - drawio → DrawioOverlay (the diagram, drawn by the same window a `drawio-preview` block opens)
 * - html → HTMLPreviewOverlay (the page, drawn by the same window an `html-preview` block opens)
 * - timeline → TimelinePreviewOverlay (the timeline editor, for a timeline source)
 *
 * File path badges with "Open" / "Reveal in {file manager}" menus are provided
 * automatically by PlatformContext — no per-overlay callback props needed.
 */
function FilePreviewRenderer({
  state,
  onClose,
  loadDataUrl,
  loadPdfData,
  isDark,
  onOpenFile,
  onOpenUrl,
  onOpenFileInBrowser,
  workspaceRootPath,
}: {
  state: FilePreviewState
  onClose: () => void
  loadDataUrl: (path: string) => Promise<string>
  loadPdfData: (path: string) => Promise<Uint8Array>
  isDark: boolean
  /** Where a link inside a previewed document goes — the app's own file and URL routing. */
  onOpenFile: (path: string, click?: FileLinkClick) => void
  onOpenUrl: (url: string, click?: FileLinkClick) => void
  /** Send the HTML being previewed to a browser — the app's window or the person's own (their setting). */
  onOpenFileInBrowser: (path: string) => void
  /** The window's workspace root, for a cut's exports. */
  workspaceRootPath?: string | null
}) {
  // The frame reports a *remark* (see `onNotice`), which has to be worded for the person.
  const { t } = useTranslation()
  const theme = isDark ? 'dark' : 'light' as const
  /**
   * The pdf being edited, if any.
   *
   * A pdf opens as a **reader** here, and the editor is one deliberate step away (the button in
   * the reader's header). Keyed on the path rather than a boolean, so a different file can never
   * inherit the previous one's choice — no effect, nothing to keep in step.
   */
  const [editingPdf, setEditingPdf] = React.useState<string | null>(null)

  /**
   * The HTML this window now holds, once someone has edited it.
   *
   * The editors write the file themselves (`useFileWriter`), so this is only what the *preview*
   * behind them shows — without it, switching back to the page after an edit would draw the version
   * the window was opened with. Keyed by path, so a different file never inherits it.
   */
  const [htmlEdit, setHtmlEdit] = React.useState<{ path: string; html: string } | null>(null)

  switch (state.type) {
    case 'video':
    case 'audio':
      return (
        <MediaPreviewOverlay
          isOpen
          onClose={onClose}
          filePath={state.filePath}
          kind={state.type}
        />
      )
    case 'timeline':
      return (
        <TimelinePreviewOverlay
          isOpen
          onClose={onClose}
          filePath={state.filePath}
          initialMode={state.initialMode}
          workspaceRoot={workspaceRootPath ?? undefined}
        />
      )
    case 'image':
      return (
        <ImagePreviewOverlay
          isOpen
          onClose={onClose}
          filePath={state.filePath}
          loadDataUrl={loadDataUrl}
          theme={theme}
        />
      )

    case 'pdf':
      return (
        /**
         * One window, two states — never two windows.
         *
         * The editor used to be opened **over** the reader: two modals, two headers, and a close
         * that only peeled the top one off (so the obvious gesture depended on which state you were
         * in). Now the reader and the editor are the same overlay, and the header carries the way
         * between them: the pen enters editing, the arrow comes back. Closing closes the file,
         * whichever state it is in — and the editor's own close handshake (save first, report a
         * failure, close anyway) still runs, because it lives in that component.
         */
        editingPdf === state.filePath ? (
          <OfficePreviewOverlay
            isOpen
            // Closing closes the file — not just the editing state. The editor is still asked to
            // save first (`handleClose` in that component); the reset is for a window that stays
            // open, so the next look at this pdf starts at the pages rather than the editor.
            onClose={() => {
              setEditingPdf(null)
              onClose()
            }}
            filePath={state.filePath}
            app="pdf"
            theme={theme}
            onBack={() => setEditingPdf(null)}
          />
        ) : (
          <PDFPreviewOverlay
            isOpen
            onClose={onClose}
            filePath={state.filePath}
            loadPdfData={loadPdfData}
            theme={theme}
            // The vendored pdf editor annotates and saves; this window reads. Offering the one
            // from the other is what keeps a 9 MB editor out of the way of opening a pdf to read.
            onEdit={setEditingPdf}
          />
        )
      )

    // Word / Excel / PowerPoint: the vendored editor in a frame, editable in place. It reads
    // and writes the file itself through the platform actions, so this case carries no bytes.
    case 'office':
      return (
        <OfficePreviewOverlay
          isOpen
          onClose={onClose}
          filePath={state.filePath}
          app={state.app}
          theme={theme}
          // A remark from the frame that must not take the document off screen — today, that a
          // slide show runs on this screen only.
          onNotice={(key: string) => toast.info(t(key))}
        />
      )

    case 'code':
    case 'text':
      return (
        <CodePreviewOverlay
          isOpen
          onClose={onClose}
          filePath={state.filePath}
          content={state.content ?? ''}
          language={state.type === 'code' ? state.language : 'plaintext'}
          mode="read"
          theme={theme}
          error={state.error}
        />
      )

    case 'markdown': {
      // Show PLAN header for .md files in plans folder (handles both absolute and relative paths)
      const isPlanFile =
        (state.filePath.includes('/plans/') || state.filePath.startsWith('plans/')) &&
        state.filePath.endsWith('.md')
      return (
        <MarkdownFileOverlay
          isOpen
          onClose={onClose}
          filePath={state.filePath}
          variant={isPlanFile ? 'plan' : 'response'}
          theme={theme}
          onOpenFile={onOpenFile}
          onOpenUrl={onOpenUrl}
        />
      )
    }

    case 'json': {
      // JSONPreviewOverlay expects parsed data, not a raw string.
      // @uiw/react-json-view crashes on null value, so guard against it.
      let parsedData: unknown = null
      try {
        if (state.content) parsedData = JSON.parse(state.content)
      } catch {
        // If parsing fails, fall back to showing as code
        return (
          <CodePreviewOverlay
            isOpen
            onClose={onClose}
            filePath={state.filePath}
            content={state.content ?? ''}
            language="json"
            mode="read"
            theme={theme}
            error={state.error}
          />
        )
      }
      // If read failed and content is empty, show raw code overlay with the read error.
      if ((!state.content || !state.content.trim()) && state.error) {
        return (
          <CodePreviewOverlay
            isOpen
            onClose={onClose}
            filePath={state.filePath}
            content={state.content ?? ''}
            language="json"
            mode="read"
            theme={theme}
            error={state.error}
          />
        )
      }
      return (
        <JSONPreviewOverlay
          isOpen
          onClose={onClose}
          filePath={state.filePath}
          title={state.filePath.split('/').pop() ?? 'JSON'}
          data={parsedData}
          theme={theme}
          error={state.error}
        />
      )
    }

    case 'xmind':
      /* The editor reads the workbook itself; this case carries no bytes and no XML fallback.
         A file that is gone or unreadable is reported inside the frame. */
      return (
        <XmindOverlay
          key={state.filePath}
          isOpen
          onClose={onClose}
          filePath={state.filePath}
          theme={theme}
        />
      )

    case 'drawio':
      /* A diagram that could not be read has nothing to draw, so the read error is shown as the
         document — the same fallback the JSON case makes. Hit by a file that is gone or not readable. */
      if ((!state.content || !state.content.trim()) && state.error) {
        return (
          <CodePreviewOverlay
            isOpen
            onClose={onClose}
            filePath={state.filePath}
            content=""
            language="xml"
            mode="read"
            theme={theme}
            error={state.error}
          />
        )
      }
      return (
        <DrawioPreviewOverlay
          key={state.filePath}
          filePath={state.filePath}
          xml={state.content}
          onClose={onClose}
        />
      )

    case 'html': {
      /* What the window shows: the page as it was read, or the version an editor has since written
         (the editors save the file themselves; this only keeps the preview behind them honest). */
      const htmlNow = htmlEdit?.path === state.filePath ? htmlEdit.html : (state.content ?? '')

      /* Same fallback as the two above: HTML that could not be read is an error, not an empty box. */
      if ((!state.content || !state.content.trim()) && state.error) {
        return (
          <CodePreviewOverlay
            isOpen
            onClose={onClose}
            filePath={state.filePath}
            content=""
            language="html"
            mode="read"
            theme={theme}
            error={state.error}
          />
        )
      }
      /* Keyed by path: a different file is different HTML, and the window holds which surface
         (view or edit) and which item is showing — neither should be inherited.

         Given as an **item with a path**, not as a bare string: the string form is for HTML that has
         no file behind it, and a page with no file has nowhere to save to — which is why a window
         opened on a real `.html` had no pencil at all. The path is what lets the visual editor and
         the source face write the file they are showing. */
      return (
        <HTMLPreviewOverlay
          key={state.filePath}
          isOpen
          onClose={onClose}
          items={[{ src: state.filePath }]}
          contentCache={{ [state.filePath]: htmlNow }}
          title={state.filePath.split('/').pop() ?? 'HTML'}
          theme={theme}
          onSaved={(src, html) => setHtmlEdit({ path: src, html })}
          onOpenInBrowser={() => onOpenFileInBrowser(state.filePath)}
        />
      )
    }

    default:
      return null
  }
}

/**
 * The draw.io window a `.drawio` link opens — the same `DrawioOverlay` a `drawio-preview` block
 * opens, on the drawing rather than in the editor.
 *
 * It holds which page is showing, because the window does not: a page picked from the window's
 * own row is reported back to whoever is showing the file, and here that is nobody else. `key` on
 * the file path gives a newly opened file a fresh page instead of the last file's.
 */
function DrawioPreviewOverlay({
  filePath,
  xml,
  onClose,
}: {
  filePath: string
  xml: string | null
  onClose: () => void
}) {
  const [pageId, setPageId] = useState<string | null>(null)
  return (
    <DrawioOverlay
      isOpen
      onClose={onClose}
      filePath={filePath}
      initialMode="view"
      xml={xml}
      pageId={pageId ?? undefined}
      onSelectPage={setPageId}
    />
  )
}
