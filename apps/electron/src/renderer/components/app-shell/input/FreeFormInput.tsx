import * as React from 'react'
import { useAtomValue } from 'jotai'
import { useTranslation } from "react-i18next"
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowUp,
  Square,
  Check,
  DatabaseZap,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Image as ImageIcon,
  ShieldCheck,
  RotateCcw,
  X,
} from 'lucide-react'
import { Icon_Home, Spinner } from '@craft-agent/ui'

import * as storage from '@/lib/local-storage'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import {
  InlineSlashCommand,
  useInlineSlashCommand,
  LAYER_COMMANDS,
  type SlashCommandId,
} from '@/components/ui/slash-command-menu'
import {
  InlineMentionMenu,
  useInlineMention,
  type MentionItem,
  type MentionItemType,
} from '@/components/ui/mention-menu'
import {
  InlineLabelMenu,
  useInlineLabelMenu,
} from '@/components/ui/label-menu'
import type { LabelConfig } from '@craft-agent/shared/labels'
import { parseMentions } from '@/lib/mentions'
import type { TabRef } from '@craft-agent/shared/mentions'
import { browserInstancesAtom, filterInstancesForWorkspace } from '@/atoms/browser-pane'
import { windowIsRemoteAtom, windowServerScopeAtom } from '@/atoms/window-mode'
import { sessionMetaMapAtom } from '@/atoms/sessions'
import { tabRefOf } from '@/components/browser/utils'
import { RichTextInput, type RichTextInputHandle } from '@/components/ui/rich-text-input'
import { useInputAvailableHeight } from '@/hooks/useInputAvailableHeight'
import { getComposerMaxHeight } from './composer-height'
import { getContextDisplay, getContextDisplayLabels, shouldShowCompactBadge, type ContextStatus } from './context-display'
import { createPendingPlanDispatcher } from './pending-plan-dispatch'
import { scrollFocusedCaretIntoView } from '@/lib/scroll-focused-caret'
import { Tooltip, TooltipContent, TooltipTrigger } from '@craft-agent/ui'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuPortal,
} from '@/components/ui/dropdown-menu'
import {
  StyledDropdownMenuContent,
  StyledDropdownMenuItem,
  StyledDropdownMenuSeparator,
  StyledDropdownMenuSubTrigger,
  StyledDropdownMenuSubContent,
} from '@/components/ui/styled-dropdown'
import { cn } from '@/lib/utils'
import { coerceInputText } from '@/lib/input-text'
import { isMac } from '@/lib/platform'
import { applySmartTypography } from '@/lib/smart-typography'
import { AttachmentPreview } from '../AttachmentPreview'
import { ServerDirectoryBrowser } from '@/components/ServerDirectoryBrowser'
import { readServerAttachment } from '@/lib/server-attachments'
import { RPC_CHANNELS } from '@craft-agent/shared/protocol'
import { toast } from 'sonner'
import { ComposerPlusMenu } from './ComposerPlusMenu'
import { ImageSupportWarningBanner } from './ImageSupportWarningBanner'
import { ANTHROPIC_MODELS, getModelDisplayName, getModelContextWindow, type ModelDefinition } from '@config/models'
import {
  resolveEffectiveConnectionSlug,
  isCompatProvider,
  modelSupportsImages,
  modelSupportsThinking,
  resolveImageModel,
} from '@config/llm-connections'
import { useOptionalAppShellContext } from '@/context/AppShellContext'
import { EditPopover, getEditConfig } from '@/components/ui/EditPopover'
import { SourceAvatar } from '@/components/ui/source-avatar'
import { SourceSelectorPopover } from '@/components/ui/SourceSelectorPopover'
import { CompactSourceSelector } from '@/components/ui/CompactSourceSelector'
import { CompactWorkingDirectorySelector } from '@/components/ui/CompactWorkingDirectorySelector'
import { ConnectionIcon } from '@/components/icons/ConnectionIcon'
import { FreeFormInputContextBadge } from './FreeFormInputContextBadge'
import { derivePickerMode } from './picker-mode'
import type { FileAttachment, LoadedSource, LoadedSkill } from '../../../../shared/types'
import { isPermissionMode, planExecutionMode, type PermissionMode } from '@craft-agent/shared/agent/modes'
import { useAvailablePermissionModes } from '@/hooks/useAvailablePermissionModes'
import type { SessionMode } from '@craft-agent/shared/protocol'
import { type ThinkingLevel, THINKING_LEVELS, getThinkingLevelNameKey } from '@craft-agent/shared/agent/thinking-levels'
import { useEscapeInterrupt } from '@/context/EscapeInterruptContext'
import { hasOpenOverlay } from '@/lib/overlay-detection'
import { ToolbarStatusSlot } from './ToolbarStatusSlot'
import { buildPlanApprovalMessage } from '../plan-approval-message'
import { shouldHandleScopedInputEvent, shouldRecallPromptOnArrowUp } from './input-event-guards'
import { clearPendingFocusForSession, consumePendingFocusForSession } from './focus-input-events'
import {
  getRecentWorkingDirs,
  addRecentWorkingDir,
} from './working-directory-history'
import { WorkingDirectorySelector, formatPathForDisplay } from './WorkingDirectorySelector'
import { CompactPermissionModeSelector } from './CompactPermissionModeSelector'
import { CompactModelSelector } from './CompactModelSelector'
import {
  groupConnectionsByProvider,
  modelLabel,
  stripPiPrefixForDisplay,
} from './model-picker-helpers'
import { useModelVisionToggle } from './useModelVisionToggle'

function formatFollowUpChipText(text: string, fallback: string, maxLength = 50): string {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (!normalized) return fallback

  return normalized.length > maxLength
    ? `${normalized.slice(0, maxLength - 1).trimEnd()}…`
    : normalized
}


/** Platform-specific modifier key for keyboard shortcuts */
const cmdKey = isMac ? '⌘' : 'Ctrl'

/** Default rotating placeholders are now generated inside FreeFormInput via useMemo + t() */

/** Fisher-Yates shuffle — returns a new array in random order */
function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  return shuffled
}

export interface FollowUpInputItem {
  id: string
  messageId: string
  annotationId: string
  index?: number
  noteLabel: string
  selectedText: string
  color?: string
}

export interface FreeFormInputProps {
  /** Placeholder text(s) for the textarea - can be array for rotation */
  placeholder?: string | string[]
  /** Whether input is disabled */
  disabled?: boolean
  /** Whether the session is currently processing */
  isProcessing?: boolean
  /** Callback when message is submitted (skillSlugs from @mentions) */
  onSubmit: (message: string, attachments?: FileAttachment[], skillSlugs?: string[]) => void
  /** Callback to stop processing. Pass silent=true to skip "Response interrupted" message */
  onStop?: (silent?: boolean) => void
  /** External ref for the input */
  inputRef?: React.RefObject<RichTextInputHandle>
  /** Current model ID */
  currentModel: string
  /** Callback when model changes (includes connection slug for proper persistence) */
  onModelChange: (model: string, connection?: string) => void
  // Thinking level (session-level setting)
  /** Current thinking level ('off', 'think', 'max') */
  thinkingLevel?: ThinkingLevel
  /** Callback when thinking level changes */
  onThinkingLevelChange?: (level: ThinkingLevel) => void
  /** Effective privacy filter for this conversation. */
  maskingEnabled?: boolean
  /** Which layer decided the effective switch ('session' means this conversation overrides). */
  maskingSource?: 'session' | 'project' | 'workspace' | 'default'
  /** Callback when the privacy filter changes; present only where a session owns the switch. */
  onMaskingChange?: (enabled: boolean) => void
  /** Callback when the conversation should follow project/workspace again. */
  onMaskingReset?: () => void
  // Advanced options
  permissionMode?: PermissionMode
  /** Mode before the last change: an approved plan leaving Explore returns to Guarded from it */
  previousPermissionMode?: PermissionMode
  onPermissionModeChange?: (mode: PermissionMode) => void
  /** Enabled permission modes for Shift+Tab cycling (min 2 modes) */
  enabledModes?: PermissionMode[]
  // Controlled input value (for persisting across mode switches and conversation changes)
  /** Current input value - if provided, component becomes controlled */
  inputValue?: string
  /** Callback when input value changes */
  onInputChange?: (value: string) => void
  /** Persisted attachment draft for this session (seeds local state on session switch) */
  attachmentsValue?: FileAttachment[]
  /** Callback when attachment list changes (add, remove, clear on send) */
  onAttachmentsChange?: (attachments: FileAttachment[]) => void
  /** When true, removes container styling (shadow, bg, rounded) - used when wrapped by InputContainer */
  unstyled?: boolean
  /** Total height budget, including actions; supplied by InputContainer when wrapped. */
  maxHeight?: number
  /** Callback when component height changes (for external animation sync) */
  onHeightChange?: (height: number) => void
  /** Callback when focus state changes */
  onFocusChange?: (focused: boolean) => void
  // Source selection
  /** Available sources (enabled only) */
  sources?: LoadedSource[]
  /** Currently enabled source slugs for this session */
  enabledSourceSlugs?: string[]
  /** Callback when source selection changes */
  onSourcesChange?: (slugs: string[]) => void
  // Skill selection (for @mentions)
  /** Available skills for @mention autocomplete */
  skills?: LoadedSkill[]
  // Label selection (for #labels)
  /** Available labels for #label autocomplete */
  labels?: LabelConfig[]
  /** Currently applied session labels */
  sessionLabels?: string[]
  /** Callback when a label is added via # menu */
  onLabelAdd?: (labelId: string) => void
  /** Workspace ID for loading skill icons */
  workspaceId?: string
  /** Current working directory path */
  workingDirectory?: string
  /** Callback when working directory changes */
  onWorkingDirectoryChange?: (path: string) => void
  /** Session folder path (for "Reset to Session Root" option) */
  sessionFolderPath?: string
  /** Session ID for scoping events like approve-plan */
  sessionId?: string
  /** Current session status of the session (for # menu state selection) */
  currentSessionStatus?: string
  /** Disable send action (for tutorial guidance) */
  disableSend?: boolean
  /** Whether the session is empty (no messages yet) - affects context badge prominence */
  isEmptySession?: boolean
  /** Context status for showing compaction indicator and token usage */
  contextStatus?: ContextStatus
  /** Follow-up annotations shown as context chips above the input */
  followUpItems?: FollowUpInputItem[]
  /** Callback when user clicks a follow-up chip body */
  onFollowUpClick?: (item: FollowUpInputItem, anchor?: { x: number; y: number }) => void
  /** Callback when user clicks the follow-up index badge */
  onFollowUpIndexClick?: (item: FollowUpInputItem) => void
  /**
   * Compact-footer layout. Used by EditPopover (popover embedding) and by
   * ChatPage in auto-compact / WebUI mobile mode. The popover case hides the
   * model picker; the auto-compact case opts the compact picker in via
   * `enableCompactModelPicker`.
   */
  compactMode?: boolean
  /**
   * When `compactMode` is true, render the compact (drawer-based) model
   * selector next to the permission-mode pill. Defaults to false so that
   * EditPopover (which has no use for a model picker) keeps its current
   * behavior.
   */
  enableCompactModelPicker?: boolean
  // Connection selection (hierarchical connection → model selector)
  /** Current LLM connection slug (auto-pinned on first message) */
  currentConnection?: string
  /** Callback when the user explicitly picks a model/connection (works mid-session) */
  onConnectionChange?: (connectionSlug: string) => void
  /** When true, the session's locked connection has been removed */
  connectionUnavailable?: boolean
  /**
   * True when the input is collapsed because the agent is processing in
   * compact mode and the user hasn't expanded it yet. Owned by
   * `InputContainer`; toggle back via `onRequestExpand`.
   */
  isCollapsedInCompact?: boolean
  /** Callback fired when the user clicks or hovers the collapsed-input strip. */
  onRequestExpand?: () => void
}

/**
 * FreeFormInput - Self-contained textarea input with attachments and controls
 *
 * Features:
 * - Auto-growing textarea
 * - File attachments via button or drag-drop
 * - Slash commands menu
 * - Model selector
 * - Active option badges
 */
export function FreeFormInput({
  placeholder,
  disabled = false,
  isProcessing = false,
  onSubmit,
  onStop,
  inputRef: externalInputRef,
  currentModel,
  onModelChange,
  thinkingLevel = 'medium',
  onThinkingLevelChange,
  maskingEnabled = false,
  maskingSource = 'default',
  onMaskingChange,
  onMaskingReset,
  permissionMode = 'ask',
  previousPermissionMode,
  onPermissionModeChange,
  enabledModes = ['safe', 'ask', 'allow-all'],
  inputValue,
  onInputChange,
  attachmentsValue,
  onAttachmentsChange,
  unstyled = false,
  onHeightChange,
  maxHeight,
  onFocusChange,
  sources = [],
  enabledSourceSlugs = [],
  onSourcesChange,
  skills = [],
  labels = [],
  sessionLabels = [],
  onLabelAdd,
  workspaceId,
  workingDirectory,
  onWorkingDirectoryChange,
  sessionFolderPath,
  sessionId,
  currentSessionStatus,
  disableSend = false,
  isEmptySession = false,
  contextStatus,
  followUpItems = [],
  onFollowUpClick,
  onFollowUpIndexClick,
  compactMode = false,
  enableCompactModelPicker = false,
  currentConnection,
  onConnectionChange,
  connectionUnavailable = false,
  isCollapsedInCompact = false,
  onRequestExpand,
}: FreeFormInputProps) {
  const { t } = useTranslation()

  // Default rotating placeholders for onboarding/empty state (i18n-aware)
  const defaultPlaceholders = React.useMemo(() => [
    t("chatInput.placeholder.workOn"),
    t("chatInput.placeholder.shiftTab"),
    t("chatInput.placeholder.mention"),
    t("chatInput.placeholder.labels"),
    t("chatInput.placeholder.newLine"),
    t("chatInput.placeholder.sidebar", { key: cmdKey }),
    t("chatInput.placeholder.focusMode", { key: cmdKey }),
  ], [t])

  const effectivePlaceholderProp = placeholder ?? defaultPlaceholders

  // Read connection default model, connections, and workspace info from context.
  // Uses optional variant so playground (no provider) doesn't crash.
  const appShellCtx = useOptionalAppShellContext()
  const llmConnections = appShellCtx?.llmConnections ?? []
  const workspaceDefaultConnection = appShellCtx?.workspaceDefaultLlmConnection

  // Derive connectionDefaultModel per-session from the effective connection.
  // Only non-null for compat providers (custom endpoints with fixed models).
  // Standard providers (anthropic, pi) → null → normal model picker.
  const connectionDefaultModel = React.useMemo(() => {
    const effectiveSlug = resolveEffectiveConnectionSlug(currentConnection, workspaceDefaultConnection, llmConnections)
    const conn = llmConnections.find(c => c.slug === effectiveSlug)
    if (!conn) return null
    if (!isCompatProvider(conn.providerType)) return null
    // Allow model switching when connection has multiple models
    if (conn.models && conn.models.length > 1) return null
    return conn.defaultModel ?? null
  }, [currentConnection, workspaceDefaultConnection, llmConnections])

  // Decide which of the four picker UIs to render. `switcher` wins whenever more
  // than one connection exists — including mid-session, since a conversation can
  // move to another connection's models (the session pin only blocks implicit
  // rewrites, see SessionManager.setSessionConnection). It also covers the case
  // where the session's connection was deleted but others remain: the user picks
  // the replacement here. The `switcher` over `locked-single` precedence keeps a
  // single-model pi_compat connection from being a dead end (#727).
  const pickerMode = derivePickerMode({
    connectionUnavailable,
    connectionDefaultModel,
    connectionCount: llmConnections.length,
  })

  // Compute available models from the effective connection.
  // All connections have models populated by backfillAllConnectionModels().
  const availableModels = React.useMemo(() => {
    // Connection removed — don't fall through to another connection's models
    if (connectionUnavailable) return []

    // Determine effective connection using the canonical fallback chain
    const effectiveSlug = resolveEffectiveConnectionSlug(currentConnection, workspaceDefaultConnection, llmConnections)
    const connection = llmConnections.find(c => c.slug === effectiveSlug)

    if (!connection) {
      return ANTHROPIC_MODELS // Safety net — shouldn't happen
    }

    return connection.models || ANTHROPIC_MODELS
  }, [llmConnections, currentConnection, workspaceDefaultConnection, connectionUnavailable])

  const availableThinkingLevels = THINKING_LEVELS

  // Get display name for current model (full name, not short name)
  const currentModelDisplayName = React.useMemo(() => {
    const modelToDisplay = connectionDefaultModel ?? currentModel
    const model = availableModels.find(m =>
      typeof m === 'string' ? m === modelToDisplay : m.id === modelToDisplay
    )
    if (!model) {
      // Fallback: use helper function to format unknown model IDs nicely
      return stripPiPrefixForDisplay(getModelDisplayName(modelToDisplay))
    }
    if (typeof model === 'string') return stripPiPrefixForDisplay(model)
    // Defensive: partial entries (custom-endpoint user-config or vision-toggle
    // promotions) may lack `name`. Fall back to the id so the trigger button
    // never goes blank.
    return model.name ?? stripPiPrefixForDisplay(model.id)
  }, [availableModels, currentModel, connectionDefaultModel])

  // Group connections by provider type for hierarchical dropdown.
  // Each provider (Anthropic, Pi) can have multiple connections (API Key, OAuth, etc.)
  const connectionsByProvider = React.useMemo(
    () => groupConnectionsByProvider(llmConnections),
    [llmConnections],
  )

  // Effective connection: canonical fallback chain (session → workspace default → global default → first)
  const effectiveConnection = resolveEffectiveConnectionSlug(currentConnection, workspaceDefaultConnection, llmConnections)

  // Effective connection details (with fallbacks) for model list — resolves to the
  // actual connection being used, including the workspace default when the session
  // has no explicit pin.
  const effectiveConnectionDetails = React.useMemo(() => {
    if (!effectiveConnection) return null
    return llmConnections.find(c => c.slug === effectiveConnection) ?? null
  }, [llmConnections, effectiveConnection])

  // Disable the thinking selector only when the model explicitly opts out.
  // Custom endpoints default to capable; built-in catalogs keep their own
  // default — see the helper.
  const thinkingDisabled = React.useMemo(() => {
    const model = availableModels.find(m => typeof m !== 'string' && m.id === currentModel)
    return !modelSupportsThinking(model)
  }, [availableModels, currentModel])


  // Access sessionStatuses and onSessionStatusChange from context for the # menu state picker
  const sessionStatuses = appShellCtx?.sessionStatuses ?? []
  const onSessionStatusChange = appShellCtx?.onSessionStatusChange
  // Resolve workspace rootPath for "Add New Label" deep link
  const workspaceRootPath = React.useMemo(() => {
    if (!appShellCtx || !workspaceId) return null
    return appShellCtx.workspaces.find(w => w.id === workspaceId)?.rootPath ?? null
  }, [appShellCtx, workspaceId])

  // Workspace slug for SDK skill qualification (server-computed)
  // SDK expects "workspaceSlug:skillSlug" format, NOT UUID
  const workspaceSlug = React.useMemo(() => {
    if (!appShellCtx || !workspaceId) return workspaceId
    return appShellCtx.workspaces.find(w => w.id === workspaceId)?.slug ?? workspaceId
  }, [appShellCtx, workspaceId])

  // Read panel focus state from context (for multi-panel unfocused styling)
  const appShellContext = useOptionalAppShellContext()
  const isFocusedPanel = appShellContext?.isFocusedPanel ?? true

  /**
   * This workspace's browser tabs, for the `@` menu.
   *
   * Read straight from the atoms, the way the input's browser status bar does, rather
   * than threaded down through the composer's parents: the composer is inside the
   * shell, and which tabs exist is the shell's own state. A tab mentioned this way
   * becomes a chip naming that tab (see tab-mention) — the tabs are the workspace
   * window's, so this is one window's list, not every window's.
   */
  const allBrowserInstances = useAtomValue(browserInstancesAtom)
  const serverScope = useAtomValue(windowServerScopeAtom)
  const browserTabs = React.useMemo((): TabRef[] => {
    return filterInstancesForWorkspace(allBrowserInstances, workspaceId ?? null, serverScope)
      .flatMap(instance => instance.tabs ?? [])
      .map(tabRefOf)
  }, [allBrowserInstances, workspaceId, serverScope])

  /**
   * The folder this conversation works in. The path stays in the header, but once its folder is
   * gone no turn may start. The check runs where the path lives (the server), so remote
   * workspaces answer for their own disk. A folder that is re-created makes it valid again; the
   * next send re-checks server-side regardless.
   */
  const pickedWorkingDirectory = workingDirectory?.trim()
  const [workingDirectoryCheck, setWorkingDirectoryCheck] = React.useState<
    { path: string; exists: boolean } | null
  >(null)
  React.useEffect(() => {
    if (!pickedWorkingDirectory) {
      setWorkingDirectoryCheck(null)
      return
    }
    let cancelled = false
    const check = () => {
      void window.electronAPI
        .checkServerDirectory(pickedWorkingDirectory)
        .then((exists) => {
          if (!cancelled) setWorkingDirectoryCheck({ path: pickedWorkingDirectory, exists })
        })
        .catch(() => {
          // Unknown is not missing: the server rejects a send against a vanished folder anyway.
        })
    }
    check()
    // The folder can be removed or re-created outside the app while this conversation stays open.
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      cancelled = true
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [pickedWorkingDirectory, sessionId])
  const workingDirectoryMissing =
    !!pickedWorkingDirectory
    && workingDirectoryCheck?.path === pickedWorkingDirectory
    && !workingDirectoryCheck.exists

  // The layer this conversation works on (`goal`/`spec`/`plan`) — session state, read
  // from the atom the server's `mode_changed` broadcast feeds. Goal and Spec write into the
  // project folder, so they need a project; a Plan is execution and lives in this
  // conversation's own plans folder, so it is offered in every conversation.
  const sessionMetaMap = useAtomValue(sessionMetaMapAtom)
  const sessionMeta = sessionId ? sessionMetaMap.get(sessionId) : undefined
  const layerMode: SessionMode | undefined = sessionMeta?.mode
  const availableLayers = React.useMemo<SessionMode[]>(() => {
    if (!sessionId) return []
    return sessionMeta?.projectId ? ['goal', 'spec', 'plan'] : ['plan']
  }, [sessionId, sessionMeta?.projectId])
  const layerCommand = layerMode ? LAYER_COMMANDS.find(c => c.id === layerMode) : undefined

  // Shuffle placeholder order once per mount so each session feels fresh.
  // In compact mode, suppress desktop-keyboard guidance that is noisy or misleading
  // on narrow/mobile-like layouts.
  const placeholderOptions = React.useMemo(() => {
    if (!Array.isArray(placeholder)) return placeholder
    if (!compactMode) return placeholder
    return placeholder.filter((entry) => {
      const lower = entry.toLowerCase()
      return !lower.includes('shift + tab')
        && !lower.includes('shift + return')
        && !lower.includes('toggle the sidebar')
        && !lower.includes('focus mode')
        && !lower.includes('⌘')
        && !lower.includes('ctrl')
    })
  }, [placeholder, compactMode])

  // Hide placeholder entirely when panel is unfocused in multi-panel layout
  const shuffledPlaceholder = React.useMemo(
    () => Array.isArray(effectivePlaceholderProp) ? shuffleArray(effectivePlaceholderProp) : effectivePlaceholderProp,
    [] // eslint-disable-line react-hooks/exhaustive-deps -- intentionally shuffle only on mount
  )
  const effectivePlaceholder = isFocusedPanel ? shuffledPlaceholder : ''

  // Performance optimization: Always use internal state for typing to avoid parent re-renders
  // Sync FROM parent on mount/change (for restoring drafts)
  // Sync TO parent on blur/submit (debounced persistence)
  const [input, setInput] = React.useState(() => coerceInputText(inputValue))
  const [attachments, setAttachments] = React.useState<FileAttachment[]>(attachmentsValue ?? [])

  // A remote window's files live on the hub. Attaching then means "a file that is already on
  // the server" by default, with the hidden <input type="file"> kept as the way to push one up
  // from this machine.
  const isRemoteWindow = useAtomValue(windowIsRemoteAtom)
  const [serverFilePickerOpen, setServerFilePickerOpen] = React.useState(false)
  const canBrowseServerFiles = !!window.electronAPI?.isChannelAvailable?.(RPC_CHANNELS.fs.LIST_DIRECTORY)

  // Ref to track current attachments for use in event handlers (avoids stale closure issues)
  const attachmentsRef = React.useRef<FileAttachment[]>([])
  React.useEffect(() => {
    attachmentsRef.current = attachments
  }, [attachments])

  // Seed from parent when `attachmentsValue` changes (e.g., switching sessions).
  // `skipPersistRef` tells the save effect below that the next `attachments` change
  // is a prop-driven seed, not user intent — otherwise we'd echo the seed back to
  // the parent and risk persisting A's attachments under B's sessionId.
  const attachmentsRefsKey = React.useMemo(() => {
    if (!attachmentsValue) return ''
    return attachmentsValue.map(a => a.path).join('|')
  }, [attachmentsValue])
  const prevAttachmentsRefsKey = React.useRef(attachmentsRefsKey)
  const skipPersistRef = React.useRef(true) // treat initial mount as a prop-seed
  React.useEffect(() => {
    if (attachmentsValue === undefined) return
    if (attachmentsRefsKey === prevAttachmentsRefsKey.current) return
    prevAttachmentsRefsKey.current = attachmentsRefsKey
    skipPersistRef.current = true
    setAttachments(attachmentsValue)
  }, [attachmentsValue, attachmentsRefsKey])

  // Persist user-initiated attachment changes back to the parent. The parent stores
  // refs (path + name) and debounces the disk write, so we fire eagerly on every
  // change — add/remove/send-clear.
  const onAttachmentsChangeRef = React.useRef(onAttachmentsChange)
  onAttachmentsChangeRef.current = onAttachmentsChange
  React.useEffect(() => {
    if (skipPersistRef.current) {
      skipPersistRef.current = false
      return
    }
    onAttachmentsChangeRef.current?.(attachments)
  }, [attachments])

  // Optimistic state for source selection - updates UI immediately before IPC round-trip completes
  const [optimisticSourceSlugs, setOptimisticSourceSlugs] = React.useState(enabledSourceSlugs)

  // Sync from prop when server state changes (reconciles after IPC or on external updates)
  // Use content comparison (not reference) to avoid infinite loops with empty arrays
  const prevEnabledSourceSlugsRef = React.useRef(enabledSourceSlugs)
  React.useEffect(() => {
    const prev = prevEnabledSourceSlugsRef.current
    const changed = enabledSourceSlugs.length !== prev.length ||
      enabledSourceSlugs.some((slug, i) => slug !== prev[i])

    if (changed) {
      setOptimisticSourceSlugs(enabledSourceSlugs)
      prevEnabledSourceSlugsRef.current = enabledSourceSlugs
    }
  }, [enabledSourceSlugs])

  // Sync from parent when inputValue changes externally (e.g., switching sessions)
  const prevInputValueRef = React.useRef(coerceInputText(inputValue))
  React.useEffect(() => {
    if (inputValue === undefined) return
    const nextInputValue = coerceInputText(inputValue)
    if (nextInputValue !== prevInputValueRef.current) {
      setInput(nextInputValue)
      prevInputValueRef.current = nextInputValue
    }
  }, [inputValue])

  // Debounced sync to parent (saves draft without blocking typing)
  const syncTimeoutRef = React.useRef<NodeJS.Timeout | null>(null)
  const syncToParent = React.useCallback((value: string) => {
    if (!onInputChange) return
    if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current)
    syncTimeoutRef.current = setTimeout(() => {
      onInputChange(value)
      prevInputValueRef.current = value
    }, 300) // Debounce 300ms
  }, [onInputChange])

  // Sync immediately on unmount to preserve input across mode switches
  // Also cleanup any pending debounced sync
  const inputRef = React.useRef(input)
  inputRef.current = input // Keep ref in sync with state

  React.useEffect(() => {
    return () => {
      // Cancel pending debounced sync
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current)
      // Immediately sync current value to parent on unmount
      // This preserves input when switching to structured input (e.g., permission request)
      if (onInputChange && inputRef.current !== prevInputValueRef.current) {
        onInputChange(inputRef.current)
      }
    }
  }, [onInputChange])

  const [isDraggingOver, setIsDraggingOver] = React.useState(false)
  const [loadingCount, setLoadingCount] = React.useState(0)
  const [sourceDropdownOpen, setSourceDropdownOpen] = React.useState(false)
  const [isFocused, setIsFocused] = React.useState(false)
  const [modelDropdownOpen, setModelDropdownOpen] = React.useState(false)

  // A turn can start while the picker is open (e.g. a queued send lands); close it
  // so the "switch only between turns" rule holds.
  React.useEffect(() => {
    if (isProcessing) setModelDropdownOpen(false)
  }, [isProcessing])

  // Input settings (loaded from config)
  const [sendMessageKey, setSendMessageKey] = React.useState<'enter' | 'cmd-enter'>('enter')
  const [spellCheck, setSpellCheck] = React.useState(false)

  // Load input settings on mount
  React.useEffect(() => {
    const loadInputSettings = async () => {
      if (!window.electronAPI) return
      try {
        const [sendKey, spellCheckEnabled] = await Promise.all([
          window.electronAPI.getSendMessageKey(),
          window.electronAPI.getSpellCheck(),
        ])
        setSendMessageKey(sendKey ?? 'enter')
        setSpellCheck(spellCheckEnabled)
      } catch (error) {
        console.error('Failed to load input settings:', error)
      }
    }
    loadInputSettings()
  }, [])

  // Double-Esc interrupt: show warning overlay on first Esc, interrupt on second
  const { showEscapeOverlay } = useEscapeInterrupt()

  const dragCounterRef = React.useRef(0)
  const containerRef = React.useRef<HTMLDivElement>(null)
  const contentScrollRef = React.useRef<HTMLDivElement>(null)
  const availableHeight = useInputAvailableHeight(containerRef, maxHeight === undefined)
  const composerMaxHeight = maxHeight ?? getComposerMaxHeight(availableHeight, 'freeform')
  const sourceButtonRef = React.useRef<HTMLButtonElement>(null)
  const fileInputRef = React.useRef<HTMLInputElement>(null)

  // Merge refs for RichTextInput
  const internalInputRef = React.useRef<RichTextInputHandle>(null)
  const richInputRef = externalInputRef || internalInputRef

  // Track last caret position for focus restoration (e.g., after permission mode popover closes)
  const lastCaretPositionRef = React.useRef<number | null>(null)

  // Listen for craft:insert-text events (generic mechanism for inserting text into input)
  // Used by components that want to pre-fill the input with text
  React.useEffect(() => {
    const handleInsertText = (e: CustomEvent<{ text: string; sessionId?: string }>) => {
      const targetSessionId = e.detail?.sessionId
      if (!shouldHandleScopedInputEvent({ sessionId, isFocusedPanel, targetSessionId })) return

      const text = coerceInputText(e.detail?.text)
      setInput(text)
      syncToParent(text)
      // Focus the input after inserting
      setTimeout(() => {
        richInputRef.current?.focus()
        // Move cursor to end
        richInputRef.current?.setSelectionRange(text.length, text.length)
      }, 0)
    }

    window.addEventListener('craft:insert-text', handleInsertText as EventListener)
    return () => window.removeEventListener('craft:insert-text', handleInsertText as EventListener)
  }, [sessionId, isFocusedPanel, syncToParent, richInputRef])

  const clearInputDraft = React.useCallback(() => {
    setInput('')
    if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current)
    onInputChange?.('')
    prevInputValueRef.current = ''
  }, [onInputChange])

  const handleToggleModelVision = useModelVisionToggle()

  /**
   * The draft as it goes out.
   *
   * Nothing is rewritten here any more: every reference chip — source, skill, file, folder, tab,
   * design, picked element — travels as its own marker in the text, so the sent message keeps it
   * and the chip can be redrawn from it (see `lib/mentions`). The agent rewrites the markers into
   * readable references at the model boundary (shared/mentions, `resolve*Mentions`).
   */
  const consumeInputDraftSnapshot = React.useCallback((): string => {
    const snapshot = input.trim()
    clearInputDraft()
    return snapshot
  }, [input, clearInputDraft])

  type PlanApprovalEventDetail = {
    sessionId?: string
    planPath?: string
    includeDraftInput?: boolean
    source?: string
  }

  // Listen for craft:approve-plan events (used by ResponseCard's Accept Plan button)
  // This disables safe mode AND submits the message in one action
  // Only process events for this session (sessionId must match)
  React.useEffect(() => {
    const handleApprovePlan = (e: CustomEvent<PlanApprovalEventDetail>) => {
      // Only handle if this event is for our session
      if (e.detail?.sessionId && e.detail.sessionId !== sessionId) {
        return
      }

      const shouldIncludeDraft = e.detail?.includeDraftInput !== false
      const draftInput = shouldIncludeDraft ? consumeInputDraftSnapshot() : ''
      const text = buildPlanApprovalMessage({
        planPath: e.detail?.planPath,
        draftInput,
      })

      // Leave Explore mode so the plan can run without prompts (back to Guarded if the session
      // came from it). Only switch if currently in safe mode - if user is in 'ask' mode, respect their choice
      if (permissionMode === 'safe') {
        onPermissionModeChange?.(planExecutionMode(previousPermissionMode))
      }

      onSubmit(text, undefined)
    }

    window.addEventListener('craft:approve-plan', handleApprovePlan as EventListener)
    return () => window.removeEventListener('craft:approve-plan', handleApprovePlan as EventListener)
  }, [sessionId, permissionMode, previousPermissionMode, onPermissionModeChange, onSubmit, consumeInputDraftSnapshot])

  // Live completion and reload recovery share one persisted-state dispatcher.
  // Register its listener before the approval listener can send /compact.
  const processingRef = React.useRef(isProcessing)
  processingRef.current = isProcessing
  const requestPendingPlanRef = React.useRef<(() => void) | null>(null)

  React.useEffect(() => {
    if (!sessionId) return
    const dispatcher = createPendingPlanDispatcher({
      isBusy: () => processingRef.current,
      load: () => window.electronAPI.getPendingPlanExecution(sessionId),
      claim: () => window.electronAPI.sessionCommand(sessionId, { type: 'markPendingPlanExecutionDispatched' }),
      submit: pending => onSubmit(buildPlanApprovalMessage({
        planPath: pending.planPath,
        draftInput: pending.draftInputSnapshot,
      }), undefined),
      clear: () => window.electronAPI.sessionCommand(sessionId, { type: 'clearPendingPlanExecution' }),
    })
    const request = () => {
      void dispatcher.request().catch(error => {
        const message = error instanceof Error ? error.message : String(error)
        if (!/Connection closed|Client disconnected|transport|socket/.test(message)) {
          console.error('[FreeFormInput] Failed to resume pending plan execution:', error)
        }
      })
    }
    const handleCompactionComplete = (event: Event) => {
      if ((event as CustomEvent<{ sessionId?: string }>).detail?.sessionId === sessionId) request()
    }
    requestPendingPlanRef.current = request
    window.addEventListener('craft:compaction-complete', handleCompactionComplete)
    request()
    return () => {
      window.removeEventListener('craft:compaction-complete', handleCompactionComplete)
      if (requestPendingPlanRef.current === request) requestPendingPlanRef.current = null
      dispatcher.dispose()
    }
  }, [sessionId, onSubmit])

  // Completion may be published while the host is finishing the current turn.
  // Its idle transition is a second wakeup, not a timing-based guess.
  React.useEffect(() => {
    if (!isProcessing) requestPendingPlanRef.current?.()
  }, [isProcessing, sessionId])

  React.useEffect(() => {
    if (!sessionId) return
    let preparing = false
    const handleApprovePlanWithCompact = async (event: CustomEvent<PlanApprovalEventDetail>) => {
      if (!shouldHandleScopedInputEvent({ sessionId, isFocusedPanel, targetSessionId: event.detail?.sessionId })) return
      if (preparing || processingRef.current) return
      preparing = true
      try {
        const draftInputSnapshot = event.detail?.includeDraftInput !== false ? consumeInputDraftSnapshot() : ''
        if (permissionMode === 'safe') onPermissionModeChange?.(planExecutionMode(previousPermissionMode))
        // Persist first. Only actual successful manual compaction changes this
        // readiness; failure/automatic compaction events never authorize a send.
        await window.electronAPI.sessionCommand(sessionId, {
          type: 'setPendingPlanExecution',
          planPath: event.detail?.planPath ?? '',
          draftInputSnapshot,
        })
        onSubmit('/compact', undefined)
      } catch (error) {
        console.error('[FreeFormInput] Failed to start plan compaction:', error)
      } finally {
        preparing = false
      }
    }
    window.addEventListener('craft:approve-plan-with-compact', handleApprovePlanWithCompact as unknown as EventListener)
    return () => window.removeEventListener('craft:approve-plan-with-compact', handleApprovePlanWithCompact as unknown as EventListener)
  }, [sessionId, isFocusedPanel, permissionMode, previousPermissionMode, onPermissionModeChange, onSubmit, consumeInputDraftSnapshot])

  // Listen for craft:focus-input events (restore focus after popover/dropdown closes)
  React.useEffect(() => {
    const handleFocusInput = (e: Event) => {
      const detail = (e as CustomEvent<{ sessionId?: string }>).detail
      const targetSessionId = detail?.sessionId
      if (!shouldHandleScopedInputEvent({ sessionId, isFocusedPanel, targetSessionId })) return

      if (targetSessionId) {
        clearPendingFocusForSession(targetSessionId)
      }

      richInputRef.current?.focus()
      // Restore caret position if saved, then clear it (one-shot)
      if (lastCaretPositionRef.current !== null) {
        richInputRef.current?.setSelectionRange(
          lastCaretPositionRef.current,
          lastCaretPositionRef.current
        )
        lastCaretPositionRef.current = null
      }
    }

    window.addEventListener('craft:focus-input', handleFocusInput)
    return () => window.removeEventListener('craft:focus-input', handleFocusInput)
  }, [sessionId, isFocusedPanel, richInputRef])

  // Recover queued focus requests after session switch/mount races.
  React.useEffect(() => {
    if (!consumePendingFocusForSession(sessionId)) return

    setTimeout(() => {
      richInputRef.current?.focus()
    }, 0)
  }, [sessionId, richInputRef])

  // Get the next available number for a pasted file prefix (e.g., pasted-image-1, pasted-image-2)
  const getNextPastedNumber = (
    prefix: 'image' | 'text' | 'file',
    existingAttachments: FileAttachment[]
  ): number => {
    const pattern = new RegExp(`^pasted-${prefix}-(\\d+)\\.`)
    let maxNum = 0
    for (const att of existingAttachments) {
      const match = att.name.match(pattern)
      if (match) {
        maxNum = Math.max(maxNum, parseInt(match[1], 10))
      }
    }
    return maxNum + 1
  }

  // Listen for craft:paste-files events (for global paste when input not focused)
  React.useEffect(() => {
    const handlePasteFiles = async (e: CustomEvent<{ files: File[]; sessionId?: string }>) => {
      if (disabled) return

      const targetSessionId = e.detail?.sessionId
      if (!shouldHandleScopedInputEvent({ sessionId, isFocusedPanel, targetSessionId })) return

      const { files } = e.detail
      if (!files || files.length === 0) return

      setLoadingCount(prev => prev + files.length)

      // Pre-assign sequential names using ref to avoid race conditions
      let nextImageNum = getNextPastedNumber('image', attachmentsRef.current)
      const fileNames: string[] = files.map(file => {
        if (!file.name || file.name === 'image.png' || file.name === 'image.jpg' || file.name === 'blob') {
          const ext = file.type.split('/')[1] || 'png'
          return `pasted-image-${nextImageNum++}.${ext}`
        }
        return file.name
      })

      for (let i = 0; i < files.length; i++) {
        try {
          const attachment = await readFileAsAttachment(files[i], fileNames[i])
          if (attachment) {
            setAttachments(prev => [...prev, attachment])
          }
        } catch (error) {
          console.error('[FreeFormInput] Failed to process pasted file:', error)
        }
        setLoadingCount(prev => prev - 1)
      }

      // Focus the input after adding attachments
      richInputRef.current?.focus()
    }

    window.addEventListener('craft:paste-files', handlePasteFiles as unknown as EventListener)
    return () => window.removeEventListener('craft:paste-files', handlePasteFiles as unknown as EventListener)
  }, [disabled, sessionId, isFocusedPanel, richInputRef])

  // What the `/` menu ticks: the layer this conversation is on, if any. The
  // permission mode is not offered there any more, so it is not ticked there.
  const activeCommands = React.useMemo((): SlashCommandId[] => {
    return layerMode ? [layerMode] : []
  }, [layerMode])

  // Summarize the context now. Same command as `/compact`, and the same guard:
  // a turn in flight cannot be summarized, so the `+` menu disables it instead.
  const handleCompactClick = React.useCallback(() => {
    if (!isProcessing) onSubmit('/compact', undefined)
  }, [isProcessing, onSubmit])

  // `/reset` archives this conversation and starts an empty one in the same session.
  // Selecting it submits the command; App's send handler intercepts it before any
  // message row is created.
  const handleNewConversationClick = React.useCallback(() => {
    if (isProcessing) {
      toast.error(t('chat.newConversationUnavailable'))
      return
    }
    onSubmit('/reset', undefined)
  }, [isProcessing, onSubmit, t])

  // The same swap, with the archived stretch summarized first. Also a command, so App decides
  // what the flag means.
  const handleNewConversationWithSummaryClick = React.useCallback(() => {
    if (isProcessing) {
      toast.error(t('chat.newConversationUnavailable'))
      return
    }
    onSubmit('/reset --summary', undefined)
  }, [isProcessing, onSubmit, t])

  // Handle slash command selection (`/` offers the layer and the commands that
  // act on this conversation — not the permission modes, which have their own
  // badge above the composer).
  const handleSlashCommand = React.useCallback((commandId: SlashCommandId) => {
    if (commandId === 'goal' || commandId === 'spec' || commandId === 'plan') {
      if (sessionId) window.electronAPI.sessionCommand(sessionId, { type: 'setMode', mode: commandId })
    }
    else if (commandId === 'compact') handleCompactClick()
    else if (commandId === 'reset') handleNewConversationClick()
    else if (commandId === 'reset-summary') handleNewConversationWithSummaryClick()
  }, [handleCompactClick, handleNewConversationClick, handleNewConversationWithSummaryClick, sessionId])

  // Handle folder selection from slash command menu
  const handleSlashFolderSelect = React.useCallback((path: string) => {
    if (onWorkingDirectoryChange) {
      setRecentFolders(addRecentWorkingDir(path, workspaceId))
      onWorkingDirectoryChange(path)
    }
  }, [onWorkingDirectoryChange, workspaceId])

  // Set the layer this conversation works on (the `+` menu and `/` both set one).
  const selectLayer = React.useCallback((layer: SessionMode) => {
    if (sessionId) window.electronAPI.sessionCommand(sessionId, { type: 'setMode', mode: layer })
  }, [sessionId])

  // Turn the layer off — the prefix chip's own affordance (the menus only set it).
  const clearLayerMode = React.useCallback(() => {
    if (sessionId) window.electronAPI.sessionCommand(sessionId, { type: 'setMode', mode: null })
  }, [sessionId])

  // Get recent folders and home directory for slash menu and mention menu
  const [recentFolders, setRecentFolders] = React.useState<string[]>([])
  const [homeDir, setHomeDir] = React.useState<string>('')

  React.useEffect(() => {
    setRecentFolders(getRecentWorkingDirs(workspaceId))
    window.electronAPI?.getHomeDir?.().then((dir: string) => {
      if (dir) setHomeDir(dir)
    }).catch(() => {})
  }, [workspaceId])

  // Inline slash command hook (modes, features, and folders); Guarded only while it is offered
  const availableModes = useAvailablePermissionModes(permissionMode)
  const inlineSlash = useInlineSlashCommand({
    inputRef: richInputRef,
    modes: availableModes,
    onSelectCommand: handleSlashCommand,
    onSelectFolder: handleSlashFolderSelect,
    activeCommands,
    recentFolders,
    homeDir,
    availableLayers,
  })

  // Handle mention selection (sources, skills, files, tabs)
  const handleMentionSelect = React.useCallback((item: MentionItem) => {
    // For sources: enable the source immediately
    if (item.type === 'source' && item.source && onSourcesChange) {
      const slug = item.source.config.slug
      if (!optimisticSourceSlugs.includes(slug)) {
        const newSlugs = [...optimisticSourceSlugs, slug]
        setOptimisticSourceSlugs(newSlugs)
        onSourcesChange(newSlugs)
      }
    }

    // Files via @ mention in text are sufficient context for the agent.
    // Skills also don't need special handling beyond text insertion.
  }, [optimisticSourceSlugs, onSourcesChange])

  // Inline mention hook (for skills, sources, files and the window's tabs)
  const inlineMention = useInlineMention({
    inputRef: richInputRef,
    skills,
    sources,
    basePath: workingDirectory,
    tabs: browserTabs,
    onSelect: handleMentionSelect,
    // Use workspace slug (not UUID) for SDK skill qualification
    workspaceId: workspaceSlug,
  })

  // Inline label menu hook (for #labels)
  const handleLabelSelect = React.useCallback((labelId: string) => {
    onLabelAdd?.(labelId)
  }, [onLabelAdd])

  const inlineLabel = useInlineLabelMenu({
    inputRef: richInputRef,
    labels,
    sessionLabels,
    onSelect: handleLabelSelect,
    sessionStatuses,
    activeStateId: currentSessionStatus,
  })

  // "Add New Label" handler: cleans up the #trigger text and opens a controlled
  // EditPopover so the user can describe the label before the agent creates it.
  const [addLabelPopoverOpen, setAddLabelPopoverOpen] = React.useState(false)
  const [addLabelPrefill, setAddLabelPrefill] = React.useState('')
  const handleAddLabel = React.useCallback((prefill: string) => {
    if (!workspaceRootPath) return

    // Remove the #trigger text from input
    const cleaned = inlineLabel.handleSelect('')
    setInput(cleaned)
    syncToParent(cleaned)
    inlineLabel.close()

    // Store the prefill text (e.g., "Test" from "#Test") to pre-fill the popover
    // Format: "Add new label {prefill}" so user can just press enter or modify
    setAddLabelPrefill(prefill ? t('labels.addNewLabel', { prefill }) : '')

    // Open the EditPopover for label creation
    setAddLabelPopoverOpen(true)
  }, [workspaceRootPath, inlineLabel, syncToParent, t])

  // Memoize the add-label config so the EditPopover doesn't recreate on every render
  const addLabelEditConfig = React.useMemo(() => {
    if (!workspaceRootPath) return null
    return getEditConfig('add-label', workspaceRootPath)
  }, [workspaceRootPath])

  // Report height changes to parent (for external animation sync)
  React.useLayoutEffect(() => {
    if (!onHeightChange || !containerRef.current) return

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        onHeightChange(entry.contentRect.height)
      }
    })

    observer.observe(containerRef.current)
    return () => observer.disconnect()
  }, [onHeightChange])

  // In compact mode, immediately report collapsed height when the input is
  // collapsed during processing. This ensures smooth animation timing.
  // When the user expands (or processing ends), the ResizeObserver takes
  // over and reports the actual rendered height.
  React.useEffect(() => {
    if (!onHeightChange) return
    if (isCollapsedInCompact) {
      // Collapsed state - only bottom bar visible (~44px)
      onHeightChange(44)
    }
  }, [isCollapsedInCompact, onHeightChange])

  // Check if running in Electron environment (has electronAPI)
  const hasElectronAPI = typeof window !== 'undefined' && !!window.electronAPI

  // Shared helper: read a File, add as attachment, decrement loading count
  const processFileAttachment = async (file: File, overrideName?: string) => {
    try {
      const attachment = await readFileAsAttachment(file, overrideName)
      if (attachment) {
        setAttachments(prev => [...prev, attachment])
      }
    } catch (error) {
      console.error('[FreeFormInput] Failed to read file:', error)
    }
    setLoadingCount(prev => prev - 1)
  }

  // File attachment handlers
  const handleAttachClick = () => {
    if (disabled) return
    if (isRemoteWindow) {
      setServerFilePickerOpen(true)
      return
    }
    fileInputRef.current?.click()
  }

  // The remote-only extra entry: pick on this machine, upload the bytes to the hub.
  const handleAttachFromComputer = () => {
    if (disabled) return
    fileInputRef.current?.click()
  }

  // Read the picked server file through the hub so the attachment matches what the local
  // picker would have produced (same shape, same downstream store/send path).
  const handleServerFileSelected = async (path: string) => {
    setServerFilePickerOpen(false)
    setLoadingCount(prev => prev + 1)
    try {
      const attachment = await readServerAttachment(path)
      setAttachments(prev => [...prev, attachment])
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      toast.error(t('toast.failedToAttachFile'), { description: message })
    } finally {
      setLoadingCount(prev => prev - 1)
    }
  }

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    const fileList = Array.from(files)
    setLoadingCount(prev => prev + fileList.length)

    for (const file of fileList) {
      await processFileAttachment(file)
    }

    // Reset input so re-selecting the same file triggers onChange again
    e.target.value = ''
  }

  const handleRemoveAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index))
  }

  // Drag and drop handlers
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    dragCounterRef.current++
    if (e.dataTransfer.types.includes('Files')) {
      setIsDraggingOver(true)
    }
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    dragCounterRef.current--
    if (dragCounterRef.current === 0) {
      setIsDraggingOver(false)
    }
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }

  // Helper to read a File using FileReader API
  const readFileAsAttachment = async (file: File, overrideName?: string): Promise<FileAttachment | null> => {
    // Capture the absolute OS path at attach time. Works for <input type="file"> and
    // OS drag-drop; returns null for clipboard paste and web-drag (no disk origin).
    // When null, the draft layer falls back to persisting content inline (Track C).
    const realPath = hasElectronAPI ? window.electronAPI.getFilePath?.(file) ?? null : null

    return new Promise((resolve) => {
      const reader = new FileReader()
      reader.onload = async () => {
        const result = reader.result as ArrayBuffer
        // Chunked base64 encoding — btoa + reduce fails on large files (>1MB)
        // due to O(n²) string concatenation and browser string-length limits
        const bytes = new Uint8Array(result)
        let binary = ''
        const chunkSize = 8192
        for (let i = 0; i < bytes.length; i += chunkSize) {
          binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunkSize, bytes.length)))
        }
        const base64 = btoa(binary)

        let type: FileAttachment['type'] = 'unknown'
        const fileName = overrideName || file.name
        if (file.type.startsWith('image/')) type = 'image'
        else if (file.type === 'application/pdf') type = 'pdf'
        else if (file.type.includes('text') || fileName.match(/\.(txt|md|json|js|ts|tsx|py|css|html)$/i)) type = 'text'
        else if (file.type.includes('officedocument') || fileName.match(/\.(docx?|xlsx?|pptx?)$/i)) type = 'office'

        const mimeType = file.type || 'application/octet-stream'

        // For text files, decode the ArrayBuffer as UTF-8 text
        let text: string | undefined
        if (type === 'text') {
          text = new TextDecoder('utf-8').decode(new Uint8Array(result))
        }

        let thumbnailBase64: string | undefined
        if (hasElectronAPI) {
          try {
            const thumb = await window.electronAPI.generateThumbnail(base64, mimeType)
            if (thumb) thumbnailBase64 = thumb
          } catch {
            // Thumbnail generation is optional, continue without it
          }
        }

        resolve({
          type,
          path: realPath ?? fileName,
          name: fileName,
          mimeType,
          base64,
          text,
          size: file.size,
          thumbnailBase64,
        })
      }
      reader.onerror = () => resolve(null)
      reader.readAsArrayBuffer(file)
    })
  }

  // Clipboard paste handler for files/images
  const handlePaste = async (e: React.ClipboardEvent) => {
    if (disabled) return

    const clipboardItems = e.clipboardData?.files
    if (!clipboardItems || clipboardItems.length === 0) return

    // We have files to process - prevent default text paste behavior
    e.preventDefault()

    const files = Array.from(clipboardItems)
    setLoadingCount(prev => prev + files.length)

    // Pre-assign sequential names using ref to avoid race conditions
    let nextImageNum = getNextPastedNumber('image', attachmentsRef.current)
    const fileNames: string[] = files.map(file => {
      if (!file.name || file.name === 'image.png' || file.name === 'image.jpg' || file.name === 'blob') {
        const ext = file.type.split('/')[1] || 'png'
        return `pasted-image-${nextImageNum++}.${ext}`
      }
      return file.name
    })

    for (let i = 0; i < files.length; i++) {
      await processFileAttachment(files[i], fileNames[i])
    }
  }

  // Handle long text paste - convert to file attachment
  const handleLongTextPaste = React.useCallback((text: string) => {
    const nextNum = getNextPastedNumber('text', attachmentsRef.current)
    const fileName = `pasted-text-${nextNum}.txt`
    const attachment: FileAttachment = {
      type: 'text',
      path: fileName,
      name: fileName,
      mimeType: 'text/plain',
      text: text,
      size: new Blob([text]).size,
    }
    setAttachments(prev => [...prev, attachment])
    // Focus input after adding attachment
    richInputRef.current?.focus()
  }, []) // No deps needed - uses ref

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    dragCounterRef.current = 0
    setIsDraggingOver(false)
    if (disabled) return

    const files = Array.from(e.dataTransfer.files)
    setLoadingCount(files.length)

    for (const file of files) {
      await processFileAttachment(file)
    }
  }

  // Submit message - backend handles queueing and interruption
  const submitMessage = React.useCallback(() => {
    const hasContent = input.trim() || attachments.length > 0 || followUpItems.length > 0
    if (!hasContent || disabled) return false

    // Tutorial may disable sending to guide user through specific steps
    if (disableSend) return false

    // The conversation's working directory was removed. Keep the path visible, but the person has
    // to point the conversation at an existing folder before a turn can start.
    if (workingDirectoryMissing) return false

    // Compaction owns the whole turn and the compact action is disabled mid-turn;
    // typing it should say why instead of queueing a maintenance command.
    if (isProcessing && /^\/compact(\s|$)/i.test(input.trim())) {
      toast.error(t('chat.compactUnavailable'))
      return false
    }

    // Starting a conversation swaps which transcript the session shows, which a
    // running turn has no answer for. Same rule, same reason as compaction.
    if (isProcessing && /^\/reset(\s|$)/i.test(input.trim())) {
      toast.error(t('chat.newConversationUnavailable'))
      return false
    }

    // Parse all @mentions (skills, sources, folders)
    const skillSlugs = skills.map(s => s.slug)
    const sourceSlugs = sources.map(s => s.config.slug)
    const mentions = parseMentions(input, skillSlugs, sourceSlugs)

    // Enable any mentioned sources that aren't already enabled
    if (mentions.sources.length > 0 && onSourcesChange) {
      const newSlugs = [...new Set([...optimisticSourceSlugs, ...mentions.sources])]
      if (newSlugs.length > optimisticSourceSlugs.length) {
        setOptimisticSourceSlugs(newSlugs)
        onSourcesChange(newSlugs)
      }
    }

    const attachmentSnapshot = attachments

    onSubmit(
      input.trim(),
      attachmentSnapshot.length > 0 ? attachmentSnapshot : undefined,
      mentions.skills.length > 0 ? mentions.skills : undefined
    )
    setInput('')
    setAttachments([])
    // Clear draft immediately (cancel any pending debounced sync)
    if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current)
    onInputChange?.('')
    onAttachmentsChange?.([])
    prevInputValueRef.current = ''

    // Restore focus after state updates
    requestAnimationFrame(() => {
      richInputRef.current?.focus()
    })

    return true
  }, [input, attachments, followUpItems, disabled, disableSend, workingDirectoryMissing, isProcessing, t, onInputChange, onAttachmentsChange, onSubmit, skills, sources, optimisticSourceSlugs, onSourcesChange, onWorkingDirectoryChange, homeDir])

  // Listen for craft:submit-input events (simulate pressing the Send button)
  React.useEffect(() => {
    const handleSubmitInput = (e: CustomEvent<{ sessionId?: string }>) => {
      const targetSessionId = e.detail?.sessionId
      if (!shouldHandleScopedInputEvent({ sessionId, isFocusedPanel, targetSessionId })) return
      submitMessage()
    }

    window.addEventListener('craft:submit-input', handleSubmitInput as EventListener)
    return () => window.removeEventListener('craft:submit-input', handleSubmitInput as EventListener)
  }, [sessionId, isFocusedPanel, submitMessage])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    submitMessage()
  }

  const handleStop = (silent = false) => {
    onStop?.(silent)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // During IME composition, ESC should cancel composition, not trigger app/menu ESC behavior.
    if (e.key === 'Escape' && e.nativeEvent.isComposing) {
      return
    }

    // Don't submit when mention menu is open AND has visible content
    if (inlineMention.isOpen) {
      // Only intercept navigation/selection keys if menu actually shows items or is loading
      const hasVisibleContent = inlineMention.sections.some(s => s.items.length > 0) || inlineMention.isSearching
      if (hasVisibleContent && (e.key === 'Enter' || e.key === 'Tab' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        // These keys are handled by the InlineMentionMenu component
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        inlineMention.close()
        return
      }
    }

    // Don't submit when slash command menu is open - let it handle the Enter key
    if (inlineSlash.isOpen) {
      if (e.key === 'Enter' || e.key === 'Tab' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        // These keys are handled by the InlineSlashCommand component
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        inlineSlash.close()
        return
      }
    }

    // Don't submit when label menu is open - let it handle navigation keys
    if (inlineLabel.isOpen) {
      if (e.key === 'Enter' || e.key === 'Tab' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        inlineLabel.close()
        return
      }
    }

    // Plain Arrow Up with no draft content cancels the running turn and recalls
    // its prompt through ChatDisplay.handleStop. The pure guard deliberately
    // treats whitespace, attachments, loading files, and follow-up chips as draft
    // content so normal editing is never hijacked.
    if (shouldRecallPromptOnArrowUp({
      key: e.key,
      shiftKey: e.shiftKey,
      metaKey: e.metaKey,
      ctrlKey: e.ctrlKey,
      altKey: e.altKey,
      isComposing: e.nativeEvent.isComposing,
      isProcessing,
      input,
      attachmentCount: attachments.length,
      loadingAttachmentCount: loadingCount,
      followUpItemCount: followUpItems.length,
      inlineMenuOpen: inlineMention.isOpen || inlineSlash.isOpen || inlineLabel.isOpen,
      disabled,
      disableSend,
    })) {
      e.preventDefault()
      handleStop()
      return
    }

    // Skip submission during IME composition - user is confirming composed characters, not sending
    // Handle send key based on user preference:
    // - 'enter': Enter sends (Shift+Enter for newline)
    // - 'cmd-enter': ⌘/Ctrl+Enter sends (Enter for newline)
    if (sendMessageKey === 'enter') {
      // Enter sends, Shift+Enter adds newline
      if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.nativeEvent.isComposing) {
        e.preventDefault()
        submitMessage()
      }
      // Also allow Cmd/Ctrl+Enter to send (power user shortcut)
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
        e.preventDefault()
        submitMessage()
      }
    } else {
      // cmd-enter mode: ⌘/Ctrl+Enter sends, plain Enter adds newline
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
        e.preventDefault()
        submitMessage()
      }
      // Plain Enter is allowed to pass through (adds newline)
    }
    if (e.key === 'Escape') {
      // Skip blur if a popover/overlay is open — let the overlay handle ESC instead.
      // This prevents the input from consuming ESC when focus gets pulled back here
      // while a popover is still visible (portal DOM isolation means the event won't
      // reach the popover's DismissableLayer otherwise).
      if (!hasOpenOverlay()) {
        richInputRef.current?.blur()
      }
    }
  }

  // Handle input changes from RichTextInput
  const handleInputChange = React.useCallback((value: string) => {
    const nextValue = coerceInputText(value)
    // Get previous input value before updating state
    const prevValue = inputRef.current

    setInput(nextValue)
    syncToParent(nextValue) // Debounced sync to parent for draft persistence

    // Sync source selection when mentions are removed from input
    if (onSourcesChange) {
      const sourceSlugs = sources.map(s => s.config.slug)

      // Parse mentions from previous and current input
      const prevMentions = parseMentions(prevValue, [], sourceSlugs)
      const currMentions = parseMentions(nextValue, [], sourceSlugs)

      // Remove sources that were mentioned before but not anymore
      const removedSources = prevMentions.sources.filter(slug => !currMentions.sources.includes(slug))
      if (removedSources.length > 0) {
        const newSlugs = optimisticSourceSlugs.filter(slug => !removedSources.includes(slug))
        setOptimisticSourceSlugs(newSlugs)
        onSourcesChange(newSlugs)
      }
    }
  }, [syncToParent, sources, optimisticSourceSlugs, onSourcesChange])

  // Handle input with cursor position (for menu detection)
  const handleRichInput = React.useCallback((value: string, cursorPosition: number) => {
    const nextValue = coerceInputText(value)

    // Update inline slash command state
    inlineSlash.handleInputChange(nextValue, cursorPosition)

    // Update inline mention state (for @mentions - skills, sources, folders)
    inlineMention.handleInputChange(nextValue, cursorPosition)

    // Update inline label state (for #labels)
    inlineLabel.handleInputChange(nextValue, cursorPosition)

    // Apply smart typography (-> to →, etc.)
    const typography = applySmartTypography(nextValue, cursorPosition)
    if (typography.replaced) {
      // Set cursor position BEFORE state update so it's used when useEffect syncs the value
      richInputRef.current?.setSelectionRange(typography.cursor, typography.cursor)
      setInput(typography.text)
      syncToParent(typography.text)
    }
  }, [inlineSlash, inlineMention, inlineLabel, syncToParent])

  // Handle inline slash command selection (removes the /command text)
  const handleInlineSlashCommandSelect = React.useCallback((commandId: SlashCommandId) => {
    const newValue = inlineSlash.handleSelectCommand(commandId)
    setInput(newValue)
    syncToParent(newValue)
    richInputRef.current?.focus()
  }, [inlineSlash, syncToParent])

  // Handle inline slash folder selection (inserts a directory badge)
  const handleInlineSlashFolderSelect = React.useCallback((path: string) => {
    const newValue = inlineSlash.handleSelectFolder(path)
    setInput(newValue)
    syncToParent(newValue)
    richInputRef.current?.focus()
  }, [inlineSlash, syncToParent])

  // Handle inline mention selection (inserts appropriate mention text)
  const handleInlineMentionSelect = React.useCallback((item: MentionItem) => {
    const { value: newValue, cursorPosition } = inlineMention.handleSelect(item)
    setInput(newValue)
    syncToParent(newValue)
    // Focus input and restore cursor position after badge renders
    setTimeout(() => {
      richInputRef.current?.focus()
      richInputRef.current?.setSelectionRange(cursorPosition, cursorPosition)
    }, 0)
  }, [inlineMention, syncToParent])

  // Handle inline label selection (removes the #label text from input)
  const handleInlineLabelSelect = React.useCallback((labelId: string) => {
    const newValue = inlineLabel.handleSelect(labelId)
    setInput(newValue)
    syncToParent(newValue)
    richInputRef.current?.focus()
  }, [inlineLabel, syncToParent])

  // Handle inline state selection from # menu (removes #text, changes session state)
  const handleInlineStateSelect = React.useCallback((stateId: string) => {
    const newValue = inlineLabel.handleSelect('')
    setInput(newValue)
    syncToParent(newValue)
    if (sessionId) {
      onSessionStatusChange?.(sessionId, stateId)
    }
    richInputRef.current?.focus()
  }, [inlineLabel, syncToParent, sessionId, onSessionStatusChange])

  const followUpLayoutKey = React.useMemo(
    () => followUpItems.map(item => [
      item.id,
      item.index ?? '',
      item.noteLabel,
      item.selectedText,
      item.color ?? '',
    ].join('::')).join('|'),
    [followUpItems]
  )
  const previousFollowUpLayoutKeyRef = React.useRef<string | null>(null)
  const [animateFollowUpLayout, setAnimateFollowUpLayout] = React.useState(false)

  React.useEffect(() => {
    const previous = previousFollowUpLayoutKeyRef.current
    previousFollowUpLayoutKeyRef.current = followUpLayoutKey

    if (previous == null || previous === followUpLayoutKey) return

    setAnimateFollowUpLayout(true)
    const timer = window.setTimeout(() => {
      setAnimateFollowUpLayout(false)
    }, 220)

    return () => window.clearTimeout(timer)
  }, [followUpLayoutKey])

  const hasContent = input.trim() || attachments.length > 0 || followUpItems.length > 0

  // Pre-flight image-support check: warn when staged images would be stripped
  // because the active model's entry says supportsImages: false. The model entry
  // is the only gate (whatever the connection type), so the warning follows it.
  const hasStagedImages = attachments.some(a => a.type === 'image' || a.mimeType?.startsWith('image/'))
  const showVisionWarning =
    hasStagedImages
    && !!effectiveConnectionDetails
    && !modelSupportsImages(effectiveConnectionDetails, currentModel)
  // When the session can route images to a vision-capable model, the warning
  // becomes an informational note naming that model; otherwise it stays the
  // "images will be dropped" warning with its one-click enable action.
  const routedVisionModel =
    showVisionWarning && effectiveConnectionDetails
      ? resolveImageModel(effectiveConnectionDetails, currentModel)
      : undefined
  const contextDisplay = getContextDisplay(contextStatus, getModelContextWindow(currentModel))
  const contextLabels = getContextDisplayLabels(contextDisplay, t)

  React.useLayoutEffect(() => {
    if (contentScrollRef.current) scrollFocusedCaretIntoView(contentScrollRef.current)
  }, [composerMaxHeight, attachments, followUpItems, showVisionWarning, isCollapsedInCompact])

  return (
    <form onSubmit={handleSubmit}>
      <div
        ref={containerRef}
        className={cn(
          'flex flex-col min-h-0 overflow-hidden transition-colors',
          // Container styling - only when not wrapped by InputContainer
          !unstyled && 'rounded-[16px] shadow-middle',
          !unstyled && 'bg-background',
          isDraggingOver && 'ring-2 ring-foreground ring-offset-2 ring-offset-background bg-foreground/5'
        )}
        style={{ maxHeight: composerMaxHeight }}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        {/* Inline Slash Command Autocomplete */}
        <InlineSlashCommand
          open={inlineSlash.isOpen}
          onOpenChange={(open) => !open && inlineSlash.close()}
          sections={inlineSlash.sections}
          activeCommands={activeCommands}
          onSelectCommand={handleInlineSlashCommandSelect}
          onSelectFolder={handleInlineSlashFolderSelect}
          filter={inlineSlash.filter}
          position={inlineSlash.position}
        />

        {/* Inline Mention Autocomplete (skills, sources, files, the window's tabs) */}
        <InlineMentionMenu
          open={inlineMention.isOpen}
          onOpenChange={(open) => !open && inlineMention.close()}
          sections={inlineMention.sections}
          onSelect={handleInlineMentionSelect}
          filter={inlineMention.filter}
          position={inlineMention.position}
          workspaceId={workspaceId}
          maxWidth={280}
          isSearching={inlineMention.isSearching}
        />

        {/* Inline Label & State Autocomplete (#labels / #states) */}
        <InlineLabelMenu
          open={inlineLabel.isOpen}
          onOpenChange={(open) => !open && inlineLabel.close()}
          items={inlineLabel.items}
          onSelect={handleInlineLabelSelect}
          onAddLabel={handleAddLabel}
          filter={inlineLabel.filter}
          position={inlineLabel.position}
          states={inlineLabel.states}
          activeStateId={inlineLabel.activeStateId}
          onSelectState={handleInlineStateSelect}
        />

        {/* Controlled EditPopover for "Add New Label" — opens when user selects
            the option from the # menu with no matches.
            Spread the full config so optional fields like `inlineExecution`,
            `displayLabel`, and `displayLabelKey` reach the popover. The previous
            cherry-pick dropped `inlineExecution: true`, which made the popover
            fall back to the same-window deep-link path; that worked inside
            Electron but launched the desktop app from the WebUI via `craftagents://`.
            Match the AppShell pattern (which already uses spread). */}
        {addLabelEditConfig && (
          <EditPopover
            trigger={<span className="absolute top-0 left-0 w-0 h-0 overflow-hidden" />}
            open={addLabelPopoverOpen}
            onOpenChange={setAddLabelPopoverOpen}
            {...addLabelEditConfig}
            defaultValue={addLabelPrefill}
            secondaryAction={workspaceRootPath ? {
              label: 'Edit File',
              filePath: `${workspaceRootPath}/labels/config.json`,
            } : undefined}
            side="top"
            align="start"
          />
        )}

        {/* Text and ancillary content share one scroll region. Keeping actions
            outside it reserves their measured flex height, even with many chips. */}
        <div ref={contentScrollRef} className="min-h-0 overflow-y-auto overscroll-contain" data-composer-content>
        {/* Pre-flight image-support warning — only for pi_compat connections
            where the renderer can both detect text-only models and offer to
            flip the per-model supportsImages override on the spot. */}
        {showVisionWarning && effectiveConnectionDetails && (
          <ImageSupportWarningBanner
            modelName={currentModelDisplayName}
            routedToModelName={routedVisionModel ? getModelDisplayName(routedVisionModel) : undefined}
            onEnable={() => handleToggleModelVision(effectiveConnectionDetails.slug, currentModel, true)}
          />
        )}

        {/* Attachment Preview */}
        <AttachmentPreview
          attachments={attachments}
          onRemove={handleRemoveAttachment}
          disabled={disabled}
          loadingCount={loadingCount}
        />

        {/* Where a remote window's "attach" lands: the workspace's own disk on the hub. */}
        {serverFilePickerOpen && (
          <ServerDirectoryBrowser
            open={serverFilePickerOpen}
            mode={canBrowseServerFiles ? 'browse' : 'manual'}
            selectionKind="file"
            initialPath={workingDirectory ?? workspaceRootPath ?? undefined}
            onSelect={handleServerFileSelected}
            onCancel={() => setServerFilePickerOpen(false)}
          />
        )}

        {/* Follow-up context chips */}
        <AnimatePresence initial={false}>
          {followUpItems.length > 0 && (
            <motion.div
              key="follow-up-chips"
              layout={animateFollowUpLayout}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18, ease: [0.2, 0, 0.2, 1] }}
              className="overflow-hidden"
            >
              <motion.div layout={animateFollowUpLayout} className="px-3 pt-3.5 pb-0">
                <motion.div layout={animateFollowUpLayout} className="flex flex-wrap gap-1">
                  <AnimatePresence initial={false}>
                    {followUpItems.map((item, idx) => {
                      const chipIndex = item.index ?? idx + 1
                      const tooltipText = item.selectedText.trim() || t('chat.selectedText')
                      const selectedExcerpt = formatFollowUpChipText(item.selectedText, t('chat.selectedText'), 50)
                      const noteExcerpt = formatFollowUpChipText(item.noteLabel, t('chat.followUp'), 50)

                      return (
                        <motion.button
                          key={item.id}
                          type="button"
                          layout={animateFollowUpLayout}
                          initial={{ opacity: 0, y: 6, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -4, scale: 0.98 }}
                          transition={{ duration: 0.16, ease: [0.2, 0, 0.2, 1] }}
                          className="inline-flex max-w-full items-center gap-1.5 overflow-hidden rounded-[6px] bg-foreground/2 pl-1.5 pr-2 py-1 text-[13px] text-foreground/80 select-none transition-colors hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                          onClick={(event) => {
                            const rect = event.currentTarget.getBoundingClientRect()
                            onFollowUpClick?.(item, {
                              x: rect.left + rect.width / 2,
                              y: rect.top - 8,
                            })
                          }}
                        >
                          <Tooltip delayDuration={250}>
                            <TooltipTrigger asChild>
                              <span
                                role="button"
                                tabIndex={0}
                                className="inline-flex h-4 min-w-4 cursor-pointer items-center justify-center rounded-[4px] bg-background px-0.5 text-[10px] font-medium text-foreground shadow-minimal focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                                onMouseDown={(event) => {
                                  event.preventDefault()
                                  event.stopPropagation()
                                }}
                                onClick={(event) => {
                                  event.preventDefault()
                                  event.stopPropagation()
                                  onFollowUpIndexClick?.(item)
                                }}
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter' || event.key === ' ') {
                                    event.preventDefault()
                                    event.stopPropagation()
                                    onFollowUpIndexClick?.(item)
                                  }
                                }}
                              >
                                {chipIndex}
                              </span>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="max-w-[420px] break-words text-xs">
                              {tooltipText}
                            </TooltipContent>
                          </Tooltip>
                          <span className="min-w-0 max-w-full overflow-hidden text-ellipsis whitespace-nowrap pr-0.5 text-left">
                            <span className="italic text-foreground/60">{selectedExcerpt}</span>
                            <span className="mx-1 text-foreground/40">·</span>
                            <span>{noteExcerpt}</span>
                          </span>
                        </motion.button>
                      )
                    })}
                  </AnimatePresence>
                </motion.div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Rich Text Input with inline mention badges */}
        {/* In compact mode, hide input while the agent is processing — until the
            user clicks / hovers the collapsed bar to expand it back.

            The scroll lives on this wrapper (not the editor) so the layer prefix
            below scrolls with the first line instead of floating over it. */}
        {!isCollapsedInCompact && (
        <div className="relative">
          {/* Layer prefix — indents the first line only (the editor's text-indent),
              so the caret starts to its right while the rest of the text wraps back
              to the normal left edge. It is outside the editor's content: never
              serialized, never sent. The menus only set it; its X clears it. */}
          {layerCommand && (
            <span className="absolute left-5 top-4 z-10 inline-flex h-5 items-center gap-1 rounded-[5px] bg-foreground/5 pl-1.5 pr-1 text-xs leading-none text-foreground/80 select-none">
              <span className="shrink-0 flex items-center [&>svg]:h-3 [&>svg]:w-3">{layerCommand.icon}</span>
              <span>{layerCommand.label}</span>
              <button
                type="button"
                aria-label={t('common.remove')}
                onClick={clearLayerMode}
                className="h-4 w-4 shrink-0 inline-flex items-center justify-center rounded-[3px] text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          <RichTextInput
            ref={richInputRef}
            value={input}
            onChange={handleInputChange}
            onInput={handleRichInput}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            onLongTextPaste={handleLongTextPaste}
            onFocus={() => { setIsFocused(true); onFocusChange?.(true) }}
            onBlur={() => {
              // Save caret position before losing focus (for restoration via craft:focus-input)
              lastCaretPositionRef.current = richInputRef.current?.selectionStart ?? null
              setIsFocused(false)
              onFocusChange?.(false)
            }}
            placeholder={effectivePlaceholder}
            disabled={disabled}
            skills={skills}
            sources={sources}
            workspaceId={workspaceSlug}
            className={cn(
              "pl-5 pr-4 pt-4 pb-3 min-h-[88px]",
              layerCommand && "[text-indent:84px]"
            )}
            data-tutorial="chat-input"
            spellCheck={spellCheck}
          />
        </div>
        )}

        </div>

        {/* Bottom Row: Controls - never shrinks into the scrolling draft region. */}
        <div className="relative shrink-0" data-composer-actions>
          {/* Status slot overlay - escape interrupt hint while a turn is running. */}
          <ToolbarStatusSlot
            showEscapeOverlay={isProcessing && showEscapeOverlay}
          />

          <div className={cn("flex items-center gap-1 px-2 py-2", !compactMode && "border-t border-border/50")}>
          {/* Hidden file input for attach button (shared by compact and desktop) */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={handleFileInputChange}
          />

          {/* Compact mode: permission mode drawer + standard icon badges for attach/sources/working dir.
              Wrapper absorbs all squeeze so the model label truncates first and the send button stays
              anchored to the right (craft-agents-oss#798). overflow-hidden is safe — Radix Drawer /
              dropdowns inside render via portals, so they aren't clipped. */}
          {compactMode && (
          <div className="flex items-center gap-1 min-w-0 shrink overflow-hidden p-px -m-px">
          {onPermissionModeChange && (
            <CompactPermissionModeSelector
              permissionMode={permissionMode}
              onPermissionModeChange={onPermissionModeChange}
            />
          )}
          {enableCompactModelPicker && (
            <CompactModelSelector
              currentModel={currentModel}
              currentConnection={currentConnection}
              onModelChange={onModelChange}
              onConnectionChange={onConnectionChange}
              thinkingLevel={thinkingLevel}
              onThinkingLevelChange={onThinkingLevelChange}
              maskingEnabled={maskingEnabled}
              maskingSource={maskingSource}
              onMaskingChange={onMaskingChange}
              onMaskingReset={onMaskingReset}
              isProcessing={isProcessing}
              connectionUnavailable={connectionUnavailable}
              contextStatus={contextStatus}
            />
          )}
          <ComposerPlusMenu
            disabled={disabled}
            availableLayers={availableLayers}
            layerMode={layerMode}
            attachmentCount={attachments.length}
            isProcessing={isProcessing}
            onAttach={handleAttachClick}
            onAttachFromComputer={isRemoteWindow ? handleAttachFromComputer : undefined}
            onSelectLayer={selectLayer}
            onCompact={handleCompactClick}
            onNewConversation={handleNewConversationClick}
            onNewConversationWithSummary={handleNewConversationWithSummaryClick}
          />
          {onSourcesChange && (
            <div className="relative shrink min-w-0">
              <FreeFormInputContextBadge
                buttonRef={sourceButtonRef}
                icon={
                  optimisticSourceSlugs.length === 0 ? (
                    <DatabaseZap className="h-4 w-4" />
                  ) : (
                    <div className="flex items-center -ml-0.5">
                      {(() => {
                        const enabledSources = sources.filter(s => optimisticSourceSlugs.includes(s.config.slug))
                        const displaySources = enabledSources.slice(0, 3)
                        const remainingCount = enabledSources.length - 3
                        return (
                          <>
                            {displaySources.map((source, index) => (
                              <div
                                key={source.config.slug}
                                className={cn("relative h-5 w-5 rounded-[4px] bg-background shadow-minimal flex items-center justify-center", index > 0 && "-ml-1")}
                                style={{ zIndex: index + 1 }}
                              >
                                <SourceAvatar source={source} size="xs" />
                              </div>
                            ))}
                            {remainingCount > 0 && (
                              <div
                                className="-ml-1 h-5 w-5 rounded-[4px] bg-background shadow-minimal flex items-center justify-center text-[8px] font-medium text-muted-foreground"
                                style={{ zIndex: displaySources.length + 1 }}
                              >
                                +{remainingCount}
                              </div>
                            )}
                          </>
                        )
                      })()}
                    </div>
                  )
                }
                label={
                  optimisticSourceSlugs.length === 0
                    ? t("chat.sourcesTooltip")
                    : (() => {
                        const enabledSources = sources.filter(s => optimisticSourceSlugs.includes(s.config.slug))
                        if (enabledSources.length === 1) return enabledSources[0].config.name
                        return t("chat.sourcesCount", { count: enabledSources.length })
                      })()
                }
                isExpanded={false}
                hasSelection={optimisticSourceSlugs.length > 0}
                showChevron={false}
                isOpen={sourceDropdownOpen}
                disabled={disabled}
                onClick={() => setSourceDropdownOpen(prev => !prev)}
                tooltip={t("chat.sourcesTooltip")}
              />
              <CompactSourceSelector
                open={sourceDropdownOpen}
                onOpenChange={setSourceDropdownOpen}
                sources={sources}
                selectedSlugs={optimisticSourceSlugs}
                onToggleSlug={(slug) => {
                  const isEnabled = optimisticSourceSlugs.includes(slug)
                  const newSlugs = isEnabled
                    ? optimisticSourceSlugs.filter(currentSlug => currentSlug !== slug)
                    : [...optimisticSourceSlugs, slug]
                  setOptimisticSourceSlugs(newSlugs)
                  onSourcesChange?.(newSlugs)
                }}
              />
            </div>
          )}
          {onWorkingDirectoryChange && (
            <CompactWorkingDirectorySelector
              workingDirectory={workingDirectory}
              onWorkingDirectoryChange={onWorkingDirectoryChange}
              sessionFolderPath={sessionFolderPath}
              isEmptySession={false}
              workspaceId={workspaceId}
              missing={workingDirectoryMissing}
            />
          )}
          </div>
          )}

          {/* Desktop: full badges row with labels and working directory */}
          {!compactMode && (
          <div className="flex items-center gap-1 min-w-32 shrink overflow-hidden">
          {/* 1. Add / Command Badge — files, the layer, compact (`/` still works) */}
          <ComposerPlusMenu
            disabled={disabled}
            availableLayers={availableLayers}
            layerMode={layerMode}
            attachmentCount={attachments.length}
            isProcessing={isProcessing}
            onAttach={handleAttachClick}
            onAttachFromComputer={isRemoteWindow ? handleAttachFromComputer : undefined}
            onSelectLayer={selectLayer}
            onCompact={handleCompactClick}
            onNewConversation={handleNewConversationClick}
            onNewConversationWithSummary={handleNewConversationWithSummaryClick}
            data-tutorial="composer-plus-menu"
          />

          {/* 2. Source Selector Badge - only show if onSourcesChange is provided */}
          {onSourcesChange && (
            <div className="relative shrink min-w-0 overflow-hidden">
              <FreeFormInputContextBadge
                buttonRef={sourceButtonRef}
                icon={
                  optimisticSourceSlugs.length === 0 ? (
                    <DatabaseZap className="h-4 w-4" />
                  ) : (
                    <div className="flex items-center -ml-0.5">
                      {(() => {
                        const enabledSources = sources.filter(s => optimisticSourceSlugs.includes(s.config.slug))
                        const displaySources = enabledSources.slice(0, 3)
                        const remainingCount = enabledSources.length - 3
                        return (
                          <>
                            {displaySources.map((source, index) => (
                              <div
                                key={source.config.slug}
                                className={cn("relative h-5 w-5 rounded-[4px] bg-background shadow-minimal flex items-center justify-center", index > 0 && "-ml-1")}
                                style={{ zIndex: index + 1 }}
                              >
                                <SourceAvatar source={source} size="xs" />
                              </div>
                            ))}
                            {remainingCount > 0 && (
                              <div
                                className="-ml-1 h-5 w-5 rounded-[4px] bg-background shadow-minimal flex items-center justify-center text-[8px] font-medium text-muted-foreground"
                                style={{ zIndex: displaySources.length + 1 }}
                              >
                                +{remainingCount}
                              </div>
                            )}
                          </>
                        )
                      })()}
                    </div>
                  )
                }
                label={
                  optimisticSourceSlugs.length === 0
                    ? t("chat.chooseSources")
                    : (() => {
                        const enabledSources = sources.filter(s => optimisticSourceSlugs.includes(s.config.slug))
                        if (enabledSources.length === 1) return enabledSources[0].config.name
                        if (enabledSources.length === 2) return enabledSources.map(s => s.config.name).join(', ')
                        return t("chat.sourcesCount", { count: enabledSources.length })
                      })()
                }
                isExpanded={isEmptySession}
                hasSelection={optimisticSourceSlugs.length > 0}
                showChevron={true}
                isOpen={sourceDropdownOpen}
                disabled={disabled}
                data-tutorial="source-selector-button"
                onClick={() => setSourceDropdownOpen(prev => !prev)}
                tooltip={t("chat.sourcesTooltip")}
              />

              <SourceSelectorPopover
                open={sourceDropdownOpen}
                onOpenChange={setSourceDropdownOpen}
                anchorRef={sourceButtonRef}
                sources={sources}
                selectedSlugs={optimisticSourceSlugs}
                onToggleSlug={(slug) => {
                  const isEnabled = optimisticSourceSlugs.includes(slug)
                  const newSlugs = isEnabled
                    ? optimisticSourceSlugs.filter(currentSlug => currentSlug !== slug)
                    : [...optimisticSourceSlugs, slug]
                  setOptimisticSourceSlugs(newSlugs)
                  onSourcesChange?.(newSlugs)
                }}
              />
            </div>
          )}

          {/* 3. Working Directory Selector Badge */}
          {onWorkingDirectoryChange && (
            <WorkingDirectoryBadge
              workingDirectory={workingDirectory}
              onWorkingDirectoryChange={onWorkingDirectoryChange}
              sessionFolderPath={sessionFolderPath}
              isEmptySession={isEmptySession}
              workspaceId={workspaceId}
              missing={workingDirectoryMissing}
            />
          )}

          </div>
          )}

          {/* Spacer — doubles as a tap / hover target while the input is
              collapsed during processing in compact mode, so the user can
              type a follow-up without waiting for the agent to finish. */}
          {isCollapsedInCompact ? (
            <button
              type="button"
              onClick={onRequestExpand}
              onMouseEnter={onRequestExpand}
              aria-label={t('chat.tapToType')}
              className="flex-1 h-7 mx-1 flex items-center justify-center text-foreground/30 hover:text-foreground/60 transition-colors cursor-pointer rounded-[6px] hover:bg-foreground/5 focus:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <ChevronUp className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex-1" />
          )}

          {/* Right side: Model + Send - never shrink so they're always visible */}
          <div className="flex items-center shrink-0">
          {/* 5. Model/Connection Selector - Hidden in compact mode (EditPopover embedding) */}
          {!compactMode && (
          <DropdownMenu
            open={modelDropdownOpen}
            onOpenChange={(open) => {
              // Switching is only allowed between turns: while the session is
              // generating the input shows the stop button and this picker stays
              // shut (the model for a turn is fixed when the turn is sent).
              if (open && isProcessing) return
              setModelDropdownOpen(open)
            }}
          >
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    disabled={isProcessing}
                    className={cn(
                      "input-toolbar-btn inline-flex items-center h-7 px-1.5 gap-0.5 text-[13px] shrink-0 rounded-[6px] transition-colors select-none",
                      isProcessing ? "opacity-50 cursor-not-allowed" : "hover:bg-foreground/5",
                      modelDropdownOpen && "bg-foreground/5",
                      connectionUnavailable && "text-destructive",
                    )}
                  >
                    {connectionUnavailable ? (
                      <>
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {t('common.unavailable')}
                        <ChevronDown className="h-3 w-3 opacity-50 shrink-0" />
                      </>
                    ) : (
                      <>
                        {effectiveConnectionDetails && llmConnections.length > 1 && storage.get(storage.KEYS.showConnectionIcons, true) && <ConnectionIcon connection={effectiveConnectionDetails} model={connectionDefaultModel ?? currentModel} size={14} showTooltip />}
                        {currentModelDisplayName}
                        {pickerMode !== 'locked-single' && <ChevronDown className="h-3 w-3 opacity-50 shrink-0" />}
                      </>
                    )}
                  </button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent side="top">
                {t('common.model')}
              </TooltipContent>
            </Tooltip>
            <StyledDropdownMenuContent side="top" align="end" sideOffset={8} className="min-w-[260px]">
              {/* Connection unavailable message */}
              {pickerMode === 'unavailable' ? (
                <div className="flex flex-col items-center justify-center py-6 px-4 text-center">
                  <AlertCircle className="h-8 w-8 text-destructive mb-2" />
                  <div className="font-medium text-sm mb-1">{t('chat.connectionUnavailable')}</div>
                  <div className="text-xs text-muted-foreground">
                    {t('chat.connectionUnavailableDescription')}
                  </div>
                </div>
              ) : pickerMode === 'locked-single' && connectionDefaultModel ? (
                (() => {
                  // Single-model pi_compat connection with only one connection
                  // configured, so there is nothing else to pick. Model row is
                  // disabled; vision toggle remains interactive.
                  const showVisionToggle =
                    !!effectiveConnectionDetails && isCompatProvider(effectiveConnectionDetails.providerType)
                  const visionOn = showVisionToggle && modelSupportsImages(effectiveConnectionDetails!, connectionDefaultModel)
                  return (
                    <StyledDropdownMenuItem
                      disabled
                      className="flex items-center justify-between px-2 py-2 rounded-lg"
                    >
                      <div className="text-left">
                        <div className="font-medium text-sm">{stripPiPrefixForDisplay(connectionDefaultModel)}</div>
                        <div className="text-xs text-muted-foreground">{t('chat.connectionDefault')}</div>
                      </div>
                      <div className="flex items-center gap-1 ml-3 shrink-0">
                        {showVisionToggle && effectiveConnectionDetails && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span
                                role="button"
                                tabIndex={0}
                                aria-label={visionOn
                                  ? t('chat.modelPicker.supportsImagesOn')
                                  : t('chat.modelPicker.supportsImagesOff')}
                                className="inline-flex items-center justify-center p-1 rounded pointer-events-auto opacity-100 hover:bg-foreground/5 cursor-pointer"
                                onClick={(e) => {
                                  e.preventDefault()
                                  e.stopPropagation()
                                  handleToggleModelVision(effectiveConnectionDetails.slug, connectionDefaultModel, !visionOn)
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault()
                                    e.stopPropagation()
                                    handleToggleModelVision(effectiveConnectionDetails.slug, connectionDefaultModel, !visionOn)
                                  }
                                }}
                              >
                                <ImageIcon className={cn(
                                  "h-3.5 w-3.5",
                                  visionOn ? "text-foreground/70" : "text-foreground/30"
                                )} />
                              </span>
                            </TooltipTrigger>
                            <TooltipContent>
                              {visionOn
                                ? t('chat.modelPicker.supportsImagesOn')
                                : t('chat.modelPicker.supportsImagesOff')}
                            </TooltipContent>
                          </Tooltip>
                        )}
                        <Check className="h-3 w-3 text-foreground" />
                      </div>
                    </StyledDropdownMenuItem>
                  )
                })()
              ) : pickerMode === 'switcher' ? (
                /* Hierarchical view: Provider → Connection → Models. Shown whenever
                   more than one connection is configured, including mid-session —
                   picking a model under another connection switches it explicitly. */
                connectionsByProvider.map(([providerName, connections], index) => (
                  <React.Fragment key={providerName}>
                    {/* Provider group label */}
                    <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wide select-none">
                      {providerName}
                    </div>
                    {connections.map((conn) => {
                      const isCurrentConnection = effectiveConnection === conn.slug
                      const isAuthenticated = conn.isAuthenticated
                      return (
                        <DropdownMenuSub key={conn.slug}>
                          <StyledDropdownMenuSubTrigger
                            disabled={!isAuthenticated}
                            className={cn(
                              "flex items-center justify-between px-2 py-2 rounded-lg",
                              isCurrentConnection && "bg-foreground/5"
                            )}
                          >
                            <div className="text-left flex-1">
                              <div className="font-medium text-sm flex items-center gap-1.5">
                                <ConnectionIcon connection={conn} size={14} />
                                {conn.name}
                                {isCurrentConnection && <Check className="h-3 w-3 text-foreground" />}
                              </div>
                              {!isAuthenticated && (
                                <div className="text-xs text-muted-foreground">{t('settings.ai.notAuthenticated')}</div>
                              )}
                            </div>
                          </StyledDropdownMenuSubTrigger>
                          {isAuthenticated && (
                            <StyledDropdownMenuSubContent className="min-w-[220px]">
                              {/* Show models for this connection - use provider-specific models as fallback */}
                              {(conn.models || ANTHROPIC_MODELS).map((model) => {
                                const modelId = typeof model === 'string' ? model : model.id
                                const customEndpoint = isCompatProvider(conn.providerType)
                                const modelName = modelLabel(model, { customEndpoint })
                                const isSelectedModel = isCurrentConnection && currentModel === modelId
                                const showVisionToggle = customEndpoint
                                const visionOn = showVisionToggle && modelSupportsImages(conn, modelId)
                                return (
                                  <StyledDropdownMenuItem
                                    key={modelId}
                                    onSelect={() => {
                                      // If selecting a different connection, update both connection and model
                                      if (!isCurrentConnection && onConnectionChange) {
                                        onConnectionChange(conn.slug)
                                      }
                                      // Always pass connection with model for proper persistence
                                      onModelChange(modelId, conn.slug)
                                    }}
                                    className="flex items-center justify-between px-2 py-2 rounded-lg cursor-pointer"
                                  >
                                    <div className="font-medium text-sm">{modelName}</div>
                                    <div className="flex items-center gap-1 ml-3 shrink-0">
                                      {showVisionToggle && (
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <span
                                              role="button"
                                              tabIndex={0}
                                              aria-label={visionOn
                                                ? t('chat.modelPicker.supportsImagesOn')
                                                : t('chat.modelPicker.supportsImagesOff')}
                                              className="inline-flex items-center justify-center p-1 rounded hover:bg-foreground/5 cursor-pointer"
                                              onClick={(e) => {
                                                e.preventDefault()
                                                e.stopPropagation()
                                                handleToggleModelVision(conn.slug, modelId, !visionOn)
                                              }}
                                              onKeyDown={(e) => {
                                                if (e.key === 'Enter' || e.key === ' ') {
                                                  e.preventDefault()
                                                  e.stopPropagation()
                                                  handleToggleModelVision(conn.slug, modelId, !visionOn)
                                                }
                                              }}
                                            >
                                              <ImageIcon className={cn(
                                                "h-3.5 w-3.5",
                                                visionOn ? "text-foreground/70" : "text-foreground/30"
                                              )} />
                                            </span>
                                          </TooltipTrigger>
                                          <TooltipContent>
                                            {visionOn
                                              ? t('chat.modelPicker.supportsImagesOn')
                                              : t('chat.modelPicker.supportsImagesOff')}
                                          </TooltipContent>
                                        </Tooltip>
                                      )}
                                      {isSelectedModel && (
                                        <Check className="h-3 w-3 text-foreground" />
                                      )}
                                    </div>
                                  </StyledDropdownMenuItem>
                                )
                              })}
                            </StyledDropdownMenuSubContent>
                          )}
                        </DropdownMenuSub>
                      )
                    })}
                    {index < connectionsByProvider.length - 1 && (
                      <StyledDropdownMenuSeparator className="my-1" />
                    )}
                  </React.Fragment>
                ))
              ) : (
                /* Flat model list — only reachable with a single configured
                   connection, so there is no connection to disambiguate */
                <>
                  {/* Model options based on effective connection's provider type */}
                  {availableModels.map((model) => {
                    const modelId = typeof model === 'string' ? model : model.id
                    const customEndpoint =
                      !!effectiveConnectionDetails && isCompatProvider(effectiveConnectionDetails.providerType)
                    const modelName = modelLabel(model, { customEndpoint })
                    const isSelected = currentModel === modelId
                    const descriptionKey = typeof model !== 'string' && 'descriptionKey' in model ? (model.descriptionKey as string) : undefined
                    const description = descriptionKey ? t(descriptionKey) : (typeof model !== 'string' && 'description' in model ? (model.description as string) : '')
                    const showVisionToggle = customEndpoint
                    const visionOn = showVisionToggle && modelSupportsImages(effectiveConnectionDetails!, modelId)
                    return (
                      <StyledDropdownMenuItem
                        key={modelId}
                        onSelect={() => onModelChange(modelId, effectiveConnection)}
                        className="flex items-center justify-between px-2 py-2 rounded-lg cursor-pointer"
                      >
                        <div className="text-left">
                          <div className="font-medium text-sm">{modelName}</div>
                          {description && (
                            <div className="text-xs text-muted-foreground">{description}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-1 ml-3 shrink-0">
                          {showVisionToggle && effectiveConnectionDetails && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span
                                  role="button"
                                  tabIndex={0}
                                  aria-label={visionOn
                                    ? t('chat.modelPicker.supportsImagesOn')
                                    : t('chat.modelPicker.supportsImagesOff')}
                                  className="inline-flex items-center justify-center p-1 rounded hover:bg-foreground/5 cursor-pointer"
                                  onClick={(e) => {
                                    e.preventDefault()
                                    e.stopPropagation()
                                    handleToggleModelVision(effectiveConnectionDetails.slug, modelId, !visionOn)
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault()
                                      e.stopPropagation()
                                      handleToggleModelVision(effectiveConnectionDetails.slug, modelId, !visionOn)
                                    }
                                  }}
                                >
                                  <ImageIcon className={cn(
                                    "h-3.5 w-3.5",
                                    visionOn ? "text-foreground/70" : "text-foreground/30"
                                  )} />
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>
                                {visionOn
                                  ? t('chat.modelPicker.supportsImagesOn')
                                  : t('chat.modelPicker.supportsImagesOff')}
                              </TooltipContent>
                            </Tooltip>
                          )}
                          {isSelected && (
                            <Check className="h-3 w-3 text-foreground" />
                          )}
                        </div>
                      </StyledDropdownMenuItem>
                    )
                  })}
                </>
              )}

              {/* Thinking level selector — only shown when thinking levels are available
                  (Claude supports extended thinking, OpenAI backends may not) */}
              {availableThinkingLevels.length > 0 && (
                <>
                  <StyledDropdownMenuSeparator className="my-1" />

                  <DropdownMenuSub>
                    <StyledDropdownMenuSubTrigger disabled={thinkingDisabled} className={cn("flex items-center justify-between px-2 py-2 rounded-lg", thinkingDisabled && "opacity-50 cursor-not-allowed")}>
                      <div className="text-left flex-1">
                        <div className="font-medium text-sm">{t(getThinkingLevelNameKey(thinkingLevel))}</div>
                        <div className="text-xs text-muted-foreground">{thinkingDisabled ? t('thinking.notSupported') : t('thinking.extendedDesc')}</div>
                      </div>
                    </StyledDropdownMenuSubTrigger>
                    <StyledDropdownMenuSubContent className="min-w-[220px]">
                      {availableThinkingLevels.map(({ id, nameKey, descriptionKey }) => {
                        const isSelected = thinkingLevel === id
                        return (
                          <StyledDropdownMenuItem
                            key={id}
                            onSelect={() => onThinkingLevelChange?.(id)}
                            className="flex items-center justify-between px-2 py-2 rounded-lg cursor-pointer"
                          >
                            <div className="text-left">
                              <div className="font-medium text-sm">{t(nameKey)}</div>
                              <div className="text-xs text-muted-foreground">{t(descriptionKey)}</div>
                            </div>
                            {isSelected && (
                              <Check className="h-3 w-3 text-foreground shrink-0 ml-3" />
                            )}
                          </StyledDropdownMenuItem>
                        )
                      })}
                    </StyledDropdownMenuSubContent>
                  </DropdownMenuSub>
                </>
              )}

              {/* Privacy filter — this conversation's own switch, above the workspace/project
                  default it inherited. Lives here because the model menu is where a turn's
                  outbound shape is decided. */}
              {onMaskingChange && (
                <>
                  <StyledDropdownMenuSeparator className="my-1" />
                  <div className="flex items-center gap-3 rounded-lg px-2 py-2">
                    <ShieldCheck className={cn('h-4 w-4 shrink-0', maskingEnabled ? 'text-foreground/70' : 'text-foreground/30')} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-sm font-medium">
                        {t('chat.modelPicker.privacyFilter')}
                        <span className="rounded bg-foreground/5 px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">
                          {maskingSource === 'session'
                            ? t('chat.modelPicker.privacySession')
                            : maskingSource === 'project'
                              ? t('chat.modelPicker.privacyInheritProject')
                              : maskingSource === 'workspace'
                                ? t('chat.modelPicker.privacyInheritWorkspace')
                                : t('chat.modelPicker.privacyInheritDefault')}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {maskingEnabled ? t('chat.modelPicker.privacyOn') : t('chat.modelPicker.privacyOff')}
                      </div>
                    </div>
                    <Switch
                      checked={maskingEnabled}
                      onCheckedChange={(checked) => onMaskingChange(checked)}
                      className="shrink-0"
                    />
                  </div>
                  {maskingSource === 'session' && onMaskingReset && (
                    <button
                      type="button"
                      onClick={() => onMaskingReset()}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
                    >
                      <RotateCcw className="h-3 w-3" />
                      {t('chat.modelPicker.privacyReset')}
                    </button>
                  )}
                </>
              )}

              {/* Context usage footer - snapshot-aware occupancy, not cumulative billing. */}
              {contextDisplay.visible && (
                <>
                  <StyledDropdownMenuSeparator className="my-1" />
                  <div className="px-2 py-1.5 select-none">
                    <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                      <span>{contextLabels.window}</span>
                      <span className="flex min-w-0 items-center gap-1.5 text-right">
                        {contextStatus?.isCompacting && (
                          <Spinner className="h-3 w-3 shrink-0" />
                        )}
                        <span>{contextLabels.usage}</span>
                      </span>
                    </div>
                    {(contextLabels.percent || contextLabels.qualifier) && (
                      <div className="mt-0.5 text-[10px] text-foreground/40">
                        {[contextLabels.percent, contextLabels.qualifier].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </div>
                </>
              )}
            </StyledDropdownMenuContent>
          </DropdownMenu>
          )}

          {/* 5.5 Context Usage Warning Badge — one source of truth with the model
              popover: the SDK's own snapshot, measured against the window
              compaction actually triggers on (contextWindow − reserveTokens), not
              a hardcoded share of the raw window. A 0.775-of-window heuristic
              reads 99% a quarter of the window before that trigger (on a 1M
              window: 767k vs 983,616), and its 99 cap hides ever crossing it. */}
          {shouldShowCompactBadge(contextDisplay) && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => {
                    if (!isProcessing) {
                      onSubmit('/compact', [])
                    }
                  }}
                  disabled={isProcessing}
                  aria-label={t('chat.contextUsage.compact')}
                  className="inline-flex items-center h-6 px-2 text-[12px] font-medium bg-info/10 rounded-[6px] shadow-tinted select-none cursor-pointer hover:bg-info/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{
                    '--shadow-color': 'var(--info-rgb)',
                    color: 'color-mix(in oklab, var(--info) 30%, var(--foreground))',
                  } as React.CSSProperties}
                >
                  {contextDisplay.percent}%
                </button>
              </TooltipTrigger>
              <TooltipContent side="top">
                {isProcessing
                  ? t('chat.contextUsage.waitToCompact')
                  : `${contextLabels.usage} · ${t('chat.contextUsage.compact')}`
                }
              </TooltipContent>
            </Tooltip>
          )}

          {/* 6. Send/Stop Button - Always show stop when processing */}
          {isProcessing ? (
            <Button
              type="button"
              size="icon"
              variant="secondary"
              aria-label={t('chat.stopResponse')}
              className="send-btn h-7 w-7 rounded-full shrink-0 hover:bg-foreground/15 active:bg-foreground/20 ml-2"
              onClick={() => handleStop(false)}
            >
              <Square className="h-3 w-3 fill-current" />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon"
              aria-label={t('shortcuts.sendMessage')}
              className="send-btn h-7 w-7 rounded-full shrink-0 ml-2"
              disabled={!hasContent || disabled || disableSend || workingDirectoryMissing}
              title={workingDirectoryMissing
                ? t('composer.workingDirectoryMissingHint', 'This folder no longer exists. Choose an existing working directory before sending.')
                : undefined}
              data-tutorial="send-button"
            >
              <ArrowUp className="h-4 w-4" />
            </Button>
          )}
          </div>
          </div>
        </div>
      </div>
    </form>
  )
}

/**
 * WorkingDirectoryBadge - chat-input trigger for the shared WorkingDirectorySelector.
 *
 * Renders the context-badge trigger; the picker popover + its state machine live in
 * {@link WorkingDirectorySelector} so the Tasks editor reuses the same picker (and can
 * supply its own trigger). The badge answers one question — which folder this
 * conversation works in.
 */
function WorkingDirectoryBadge({
  workingDirectory,
  onWorkingDirectoryChange,
  sessionFolderPath,
  isEmptySession = false,
  workspaceId,
  missing = false,
}: {
  workingDirectory?: string
  onWorkingDirectoryChange: (path: string) => void
  sessionFolderPath?: string
  isEmptySession?: boolean
  workspaceId?: string
  /** The selected folder was removed; the picker stays usable so it can be replaced. */
  missing?: boolean
}) {
  const { t } = useTranslation()
  return (
    <WorkingDirectorySelector
      workingDirectory={workingDirectory}
      onWorkingDirectoryChange={onWorkingDirectoryChange}
      sessionFolderPath={sessionFolderPath}
      workspaceId={workspaceId}
      renderTrigger={({ open, hasFolder, folderName, workingDirectory: wd, homeDir, gitBranch }) => (
        <span className="shrink min-w-0 overflow-hidden">
          <FreeFormInputContextBadge
            icon={<Icon_Home className={cn('h-4 w-4', missing && 'text-destructive')} />}
            label={missing ? t('composer.workingDirectoryMissing', 'Deleted folder') : (folderName ?? t('chat.workInFolder'))}
            isExpanded={isEmptySession}
            hasSelection={hasFolder}
            showChevron={true}
            isOpen={open}
            className={missing ? 'text-destructive' : undefined}
            tooltip={
              missing ? (
                <span className="flex flex-col gap-0.5">
                  <span className="font-medium text-destructive">{t('composer.workingDirectoryMissing', 'Deleted folder')}</span>
                  <span className="text-xs opacity-70">{formatPathForDisplay(wd, homeDir)}</span>
                  <span className="text-xs opacity-70">{t('composer.workingDirectoryMissingHint', 'This folder no longer exists. Choose an existing working directory before sending.')}</span>
                </span>
              ) : hasFolder ? (
                <span className="flex flex-col gap-0.5">
                  <span className="font-medium">{t("chat.workingDirectory")}</span>
                  <span className="text-xs opacity-70">{formatPathForDisplay(wd, homeDir)}</span>
                  {gitBranch && <span className="text-xs opacity-70">{t("chat.onBranch", { branch: gitBranch })}</span>}
                </span>
              ) : t("chat.chooseWorkingDirectory")
            }
          />
        </span>
      )}
    />
  )
}
