import type { EventSink, RpcServer, DeviceFsRequest } from '@craft-agent/server-core/transport'
import { CLIENT_BROWSER_INVOKE, CLIENT_COMPUTER_INVOKE, CLIENT_DEVICE_EXEC, CLIENT_DEVICE_FS } from '@craft-agent/server-core/transport'
import type { ISessionManager, IBrowserPaneManager, ExecutePromptAutomationInput } from '@craft-agent/server-core/handlers'
import { RemoteBrowserPaneManager } from './RemoteBrowserPaneManager'
import { RemoteComputerPaneManager } from './RemoteComputerPaneManager'
import { validateFilePath, getWorkspaceAllowedDirs } from '@craft-agent/server-core/handlers'
import { createScopedLogger, CONSOLE_LOGGER, type PlatformServices, type Logger } from '@craft-agent/server-core/runtime'
import { basename, dirname, join, posix, resolve, win32 } from 'path'
import { hostname } from 'node:os'
import { existsSync } from 'fs'
import { readFile, writeFile, mkdir } from 'fs/promises'
import { randomUUID } from 'node:crypto'
  import { type AgentEvent, type ChatOptions, getPermissionMode, setPermissionMode, setGuardedModeActiveResolver, clampPermissionMode, planExecutionMode, parsePermissionMode, hydratePreviousPermissionMode, getPermissionModeDiagnostics, type PermissionMode, unregisterSessionScopedToolCallbacks, mergeSessionScopedToolCallbacks, AbortReason, type AuthRequest, type AuthResult, type CredentialAuthRequest, type BrowserPaneFns, type ComputerPaneFns, type AndroidPaneFns, type AndroidFinishedRecording, generateConversationSummary, resolveKeepBackgroundTasksAlive, resolveToolName, setBrowserProfilePromptState, setBrowserHostState, setRecordingHostState, clearBrowserProfilePromptState, clearBrowserHostState, clearRecordingHostState, setAndroidPhonePromptState, clearAndroidPhonePromptState, setComputerHostState, setAndroidHostState, clearToolSurfaceState, type DeviceToolFns, type DeviceToolInfo, type DeviceExecArgs, type DeviceExecResult, type DeviceFsArgs, type DeviceFsResult, deleteClaudeSdkSession, PERMISSION_MODE_CONFIG } from '@craft-agent/shared/agent'
import type { BrowserTabInfo } from '@craft-agent/shared/agent/browser-pane'
import type { BrowserInstanceInfo, BrowserTabSummary, TabBelongsTo, ConnectedClientInfo } from '@craft-agent/shared/protocol'
import { sameTask, workOfSession } from '@craft-agent/shared/protocol'
import { drawioDocument, drawioPages } from '@craft-agent/shared/drawio/types'
import { officeMarkdownShot, officePageCapture, officeWebShot, type OfficeApp } from '@craft-agent/office-host'
import {
  pickCommandTarget,
  whyTabIsLocked,
  whyTabIsNotMineToClose,
  whyTabIsOutOfReach,
  whyThereIsNoWorkingTab,
} from '../domain/tab-access'
import { HubDeviceRegistry } from '../domain/hub-device-registry'
import {
  resolveSessionConnection,
  createBackendFromConnection,
  resolveBackendContext,
  createBackendFromResolvedContext,
  cleanupSourceRuntimeArtifacts,
  providerTypeToAgentProvider,
  type AgentBackend,
  type BackendHostRuntimeContext,
  type PostInitResult,
} from '@craft-agent/shared/agent/backend'
import { getLlmConnection, getLlmConnections, getDefaultLlmConnection, getDefaultThinkingLevel, resetManagedAnthropicAuthEnvVars, getPersistedUiLanguage, resolveTitleLanguageName, toCustomEndpointModels, getBrowserProfiles, resolveBrowserProfileRef, resolveConversationBrowserProfileId, DEFAULT_BROWSER_PROFILE_ID, getDeviceId } from '@craft-agent/shared/config'
import { PrivilegedExecutionBroker } from '@craft-agent/server-core/services'
import { isValidWorkingDirectory } from '../utils/path-validation'
import { InitGate } from '@craft-agent/server-core/domain'
import { i18n } from '@craft-agent/shared/i18n'
import {
  getWorkspaces,
  getWorkspaceByNameOrId,
  loadConfigDefaults,
  loadPreferences,
  migrateLegacyCredentials,
  migrateLegacyLlmConnectionsConfig,
  migrateLegacyRemoteWorkspaces,
  migrateOrphanedDefaultConnections,
  MODEL_REGISTRY,
  type Workspace,
  type WorkspaceInfo,
} from '@craft-agent/shared/config'
import type { ActiveSessionInfo, ContextUsageSnapshot, PermissionRisk, SessionProcessingStatus } from '@craft-agent/core/types'
import { resolveMaskingSettings, MaskingError, MASK_REFUSED, isAbortError, throwIfAborted, unmaskText, restoreValues, restoreTranscript, maskingCodec, MASK_MAP_FILENAME, type MaskingSettings, type MaskingSettingsInput, type MaskingRuntime } from '@craft-agent/shared/masking'
import { getSessionRuntime, getSessionMaskMap, readSessionMaskMap, maskingSettingsFingerprint, maskingTextSettingsFingerprint, forgetMaskingRuntime } from '@craft-agent/shared/agent/masking-hook'
import { loadWorkspaceConfig } from '@craft-agent/shared/workspaces'
import { loadProjectById, loadProjectConfig, LOOP_MAX_ROUNDS, buildLoopContinuePrompt, buildLoopJudgePrompt, parseLoopVerdict, type LoopVerdictLine } from '@craft-agent/shared/projects'
import { formatChildReport, type ChildReportEntry } from './child-report'
import { formatRunReport, type RunReportEntry } from './run-report'
import type { RunSettledInfo } from '../tasks/TaskRunner'
import {
  // Session persistence functions
  listSessions as listStoredSessions,
  loadSession as loadStoredSession,
  loadSessionHeader,
  saveSession as saveStoredSession,
  createSession as createStoredSession,
  deleteSession as deleteStoredSession,
  canUpdateSdkCwd,
  setPendingPlanExecution as setStoredPendingPlanExecution,
  markCompactionComplete as markStoredCompactionComplete,
  markPendingPlanExecutionDispatched as markStoredPendingPlanExecutionDispatched,
  clearPendingPlanExecution as clearStoredPendingPlanExecution,
  getPendingPlanExecution as getStoredPendingPlanExecution,
  getSessionAttachmentsPath,
  getSessionPath as getSessionStoragePath,
  ensureSessionDir,
  getSessionFilePath,
  // Conversation stretches (one live per session, the rest archived)
  generateConversationId,
  findArchivedConversationPath,
  archiveLiveConversation,
  promoteArchivedConversation,
  listConversations as listStoredConversations,
  generateSessionId,
  sessionPersistenceQueue,
  getHeaderMetadataSignature,
  writeSessionJsonl,
  serializeSession,
  validateBundle,
  type SessionBundle,
  type DispatchMode,
  type StoredSession,
  takeMessagePage,
  type MessagePageOptions,
  type StoredMessage,
  type SessionMetadata,
  type SessionStatus,
  type SessionMode,
  type SessionHeader,
  pickSessionFields,
} from '@craft-agent/shared/sessions'
import { serializeHeaderCredential, loadWorkspaceSources, loadAllSources, getSourcesBySlugs, isSourceUsable, type LoadedSource, type McpServerConfig, getSourcesNeedingAuth, getSourceCredentialManager, TokenRefreshManager } from '@craft-agent/shared/sources'
import { listTaskSlugs, parseTaskSpec, uniqueTaskSlug } from '@craft-agent/shared/tasks'
import { createDrawioCliFns } from '@craft-agent/shared/drawio/cli-fns'
import { createRecordingCliFns } from '@craft-agent/shared/recording/cli-fns'
import { OFFICE_DOMAINS } from '@craft-agent/session-tools-core'
import { createTaskFromSpec, resolveCreateTaskProjectId } from '../tasks'
import { buildTweaksToolCallbacks } from '../tweaks/tool-callbacks'
import { buildMcpSourceToolCallbacks } from '../sources/mcp-source-tool-callbacks'
import { requestDirtyDocumentFlush, requestOfficeEdit } from '../handlers/rpc/office'
import { buildDecisionToolCallbacks } from '../decisions/tool-callbacks'
import { setDecisionEgressResolver, type DecisionEgressContext, type DecisionOutgoing } from '../decisions/egress'
import { buildServersFromSources as buildServersFromSourcesShared } from '../sources/build-servers'
import { ConfigWatcher, type ConfigWatcherCallbacks } from '@craft-agent/shared/config'
import { getValidClaudeOAuthToken } from '@craft-agent/shared/auth'
import { resolveAuthEnvVars } from '@craft-agent/shared/config'
import { toolMetadataStore, getLastApiError } from '@craft-agent/shared/interceptor'
import { isParentTaskTool } from '@craft-agent/shared/utils/toolNames'
import { restoreFiles } from '@craft-agent/shared/utils/bundle-files'
import { getCredentialManager } from '@craft-agent/shared/credentials'
import { CraftMcpClient, McpClientPool, McpPoolServer } from '@craft-agent/shared/mcp'
import { type Session, type SessionEvent, type SessionConversation, type NewConversationResult, type RewindResult, type FileAttachment, type SendMessageOptions, type UnreadSummary, type RemoteSessionTransferPayload, type ImportRemoteSessionTransferResult, RPC_CHANNELS, CodedError, generateMessageId } from '@craft-agent/shared/protocol'
import { messageToStored, storedToMessage, type Message, type StoredAttachment, type ToolDisplayMeta, type TokenUsage, type AgentEventUsage } from '@craft-agent/core/types'
import { formatPathsToRelative, formatToolInputPaths, perf, encodeIconToDataUrlAsync, getEmojiIcon, resetSummarizationClient, resolveToolIcon, readFileAttachment, selectSpreadMessages, normalizePath, expandPath } from '@craft-agent/shared/utils'
import { loadAllSkills, loadSkillBySlug, invalidateSkillsCache, type LoadedSkill } from '@craft-agent/shared/skills'
import { invalidateContextFileCache } from '@craft-agent/shared/prompts/system'
import { getToolIconsDir, getMiniModel, modelSupportsImages, resolveImageModel } from '@craft-agent/shared/config'
import { getEnvSnapshotVersion } from '@craft-agent/shared/config/env-snapshot'
import { getDefaultSummarizationModel } from '@craft-agent/shared/config/models'
import type { SummarizeCallback, MaskTextCallback } from '@craft-agent/shared/sources'
import { type ThinkingLevel, DEFAULT_THINKING_LEVEL, normalizeThinkingLevel } from '@craft-agent/shared/agent/thinking-levels'
import { evaluateAutoLabels, autoLabelMatchToEntry, type AutoLabelMatch } from '@craft-agent/shared/labels/auto'
import { evaluateSemanticLabelsForMessage } from '../decisions/semantic-labels'
import { classifyTurnOutcome, TURN_OUTCOME_ATTENTION_STATUS } from '../decisions/turn-outcome'
import { isSmallTalk, titleNoLongerFits, TITLE_DRIFT_RECENT_MESSAGES } from '../decisions/smart-titles'
import { pickTurnThinkingLevel, recordThinkingFollowUp } from '../decisions/adaptive-thinking'
import { isContinuation } from '../decisions/mid-turn-messages'
import { candidatesUsedBy, collectSuggestionCandidates, formatSuggestionHint, pickSuggestion, suggestionFollowUp, wantsSuggestion, type SuggestionTrace } from '../decisions/suggestions'
import { isDecisionFeatureActive, type DecisionLayerFeature, type DecisionResult } from '@craft-agent/shared/decisions'
import { setLargeResultFilter } from '@craft-agent/shared/utils'
import { toPortablePath } from '@craft-agent/shared/utils/paths'
import { buildLargeResultFilter, finishLargeResultExcerpts, noteLargeResultFileUse } from '../decisions/large-results'
import { buildGuardedModeCheck } from '../decisions/guarded-mode'
import { assessPermissionRisks } from '../decisions/permission-risks'
import { checkAutomationCondition } from '../decisions/automation-condition'
import { listLabels, loadLabelConfig } from '@craft-agent/shared/labels/storage'
import { extractLabelId, resolveSessionLabels, findTaskItemLabelId, type LabelConfig } from '@craft-agent/shared/labels'
import { ensureLabelsExist, ensureTaskItemLabel } from '@craft-agent/shared/labels/crud'
import { loadStatusConfig } from '@craft-agent/shared/statuses/storage'
import { AutomationSystem, createPromptHistoryEntry, appendAutomationHistoryEntry, type AutomationSystemMetadataSnapshot, type PendingPrompt } from '@craft-agent/shared/automations'
import { buildBackendRuntimeSignature, buildRestartRequiredSignature, filterAttachmentsForModelInput } from './runtime-config'
import { validateArchiveTarget } from './archive-guards'

// Import from server-core domain utilities
import { sanitizeForTitle, shouldActivateBrowserOverlay, browserToolOpensWindow, isAndroidToolCall, rollbackFailedBranchCreation, releaseBrowserOnForcedStop } from '@craft-agent/server-core/domain'
import { resizeImageForAPI, resizeIconBuffer } from '@craft-agent/server-core/services'
export { sanitizeForTitle }

// Module-level platform ref — set once during init via setSessionPlatform()
let _platform: PlatformServices | null = null

// Scoped logger — upgraded from console fallback when setSessionPlatform() is called.
// Named `sessionLog` so all ~30 existing call sites remain unchanged.
let sessionLog: Logger = createScopedLogger(CONSOLE_LOGGER, 'session')

export function setSessionPlatform(platform: PlatformServices): void {
  _platform = platform
  sessionLog = createScopedLogger(platform.logger, 'session')
}

interface SessionRuntimeHooks {
  updateBadgeCount: (count: number) => void
  captureException: (error: unknown, context?: { errorSource?: string; sessionId?: string }) => void
  onSessionStarted: () => void
  onSessionStopped: () => void
}

const defaultSessionRuntimeHooks: SessionRuntimeHooks = {
  updateBadgeCount: () => {},
  onSessionStarted: () => {},
  onSessionStopped: () => {},
  captureException: (error, context) => {
    const err = error instanceof Error ? error : new Error(String(error))
    if (_platform?.captureError) {
      _platform.captureError(err)
      return
    }
    sessionLog.error('[runtime-hooks] captureException fallback:', {
      errorSource: context?.errorSource,
      sessionId: context?.sessionId,
      message: err.message,
      stack: err.stack,
    })
  },
}

let sessionRuntimeHooks: SessionRuntimeHooks = defaultSessionRuntimeHooks

export function setSessionRuntimeHooks(hooks: Partial<SessionRuntimeHooks>): void {
  sessionRuntimeHooks = {
    ...sessionRuntimeHooks,
    ...hooks,
  }
}

function buildBackendHostRuntimeContext(): BackendHostRuntimeContext {
  if (!_platform) throw new Error('setSessionPlatform() must be called before session creation')
  return {
    appRootPath: _platform.appRootPath,
    resourcesPath: _platform.resourcesPath,
    isPackaged: _platform.isPackaged,
  }
}

/**
 * Feature flags for agent behavior
 */
export const AGENT_FLAGS = {
  /** Default modes enabled for new sessions */
  defaultModesEnabled: true,
} as const

/**
 * Which editor draws this file — the same four the export doors classify, minus the one that has no
 * editor to speak of (a `.pdf` is drawn by pdfium, not by a window).
 */
function captureAppFor(path: string): Exclude<OfficeApp, 'pdf'> | null {
  const ext = path.split('.').pop()?.toLowerCase() ?? ''
  if (ext === 'docx' || ext === 'doc' || ext === 'odt') return 'docs'
  if (ext === 'xlsx' || ext === 'xls' || ext === 'ods') return 'sheets'
  if (ext === 'pptx' || ext === 'ppt' || ext === 'odp') return 'slides'
  return null
}

const MAX_ADMIN_REMEMBER_MINUTES = 60
const MAX_ANNOTATIONS_PER_MESSAGE = 200
const MAX_ANNOTATION_JSON_BYTES = 32 * 1024

// Window during which fs.watch metadata-revert events from our own atomic write
// are ignored, so the watcher does not roll back the in-memory mutation we
// just persisted. See onSessionMetadataChange.
const METADATA_WRITE_GUARD_MS = 5000

/**
 * How long a turn waits for the phone list before starting anyway.
 *
 * The Android door asks adb once at the start of a bound conversation's turn. A slow or wedged
 * adb must not hold up the turn; on timeout the binding is left as it is and the next turn asks
 * again.
 */
const ANDROID_TURN_PROBE_MS = 2_000

/**
 * Text sent to the session when a plan is approved from outside the desktop
 * UI (e.g. Telegram button). Mirrors the English `plan.approved` i18n key
 * used by the desktop flow at `plan-approval-message.ts`. Not localized —
 * the agent reads this, not the end user.
 */
const PLAN_APPROVAL_MESSAGE = 'Plan approved, please execute.'

// validateSpawnAttachmentPath removed — use shared validateFilePath from @craft-agent/server-core/handlers

const PI_TURN_ANCHORS_VERSION = 1
const PI_TURN_ANCHORS_FILE = 'pi-turn-anchors.json'

interface PiTurnAnchorsIndex {
  version: number
  anchors: Record<string, string>
}

function getPiTurnAnchorsPath(sessionPath: string): string {
  return join(sessionPath, 'meta', PI_TURN_ANCHORS_FILE)
}

export async function loadPiTurnAnchors(sessionPath: string): Promise<PiTurnAnchorsIndex> {
  const filePath = getPiTurnAnchorsPath(sessionPath)
  try {
    const raw = await readFile(filePath, 'utf-8')
    const parsed = JSON.parse(raw) as Partial<PiTurnAnchorsIndex>
    const anchors = (parsed.anchors && typeof parsed.anchors === 'object') ? parsed.anchors : {}
    const normalized: Record<string, string> = {}
    for (const [messageId, anchor] of Object.entries(anchors)) {
      if (typeof messageId === 'string' && typeof anchor === 'string' && messageId && anchor) {
        normalized[messageId] = anchor
      }
    }
    return {
      version: PI_TURN_ANCHORS_VERSION,
      anchors: normalized,
    }
  } catch {
    return {
      version: PI_TURN_ANCHORS_VERSION,
      anchors: {},
    }
  }
}

async function getPiTurnAnchor(sessionPath: string, messageId: string): Promise<string | undefined> {
  if (!messageId) return undefined
  const index = await loadPiTurnAnchors(sessionPath)
  return index.anchors[messageId]
}

export async function savePiTurnAnchor(sessionPath: string, messageId: string, anchorId: string): Promise<void> {
  if (!messageId || !anchorId) return

  const index = await loadPiTurnAnchors(sessionPath)
  if (index.anchors[messageId] === anchorId) return

  index.anchors[messageId] = anchorId

  const filePath = getPiTurnAnchorsPath(sessionPath)
  await mkdir(join(sessionPath, 'meta'), { recursive: true })
  await writeFile(filePath, JSON.stringify(index), 'utf-8')
}

/**
 * Copy Pi turn anchors from the source session into the branch session,
 * filtered to the messages actually carried into the branch.
 *
 * Without this, branching a branch is silently lossy: the source branch's
 * sidecar contains no anchors for messages copied from its own parent, so a
 * downstream branch falls back to "full-history fork" — discarding the
 * branch cutoff and producing a session whose visible history doesn't match
 * what the LLM sees. See craft-agents-oss#782.
 */
export async function copyPiTurnAnchorsForBranch(
  sourceSessionPath: string,
  branchSessionPath: string,
  branchedMessageIds: Iterable<string>,
): Promise<void> {
  const index = await loadPiTurnAnchors(sourceSessionPath)
  if (Object.keys(index.anchors).length === 0) return
  const idSet = new Set(branchedMessageIds)
  const filtered: Record<string, string> = {}
  for (const [messageId, anchor] of Object.entries(index.anchors)) {
    if (idSet.has(messageId)) {
      filtered[messageId] = anchor
    }
  }
  if (Object.keys(filtered).length === 0) return
  await mkdir(join(branchSessionPath, 'meta'), { recursive: true })
  await writeFile(
    getPiTurnAnchorsPath(branchSessionPath),
    JSON.stringify({ version: PI_TURN_ANCHORS_VERSION, anchors: filtered }),
    'utf-8',
  )
}

const CLAUDE_TURN_ANCHORS_VERSION = 1
const CLAUDE_TURN_ANCHORS_FILE = 'claude-turn-anchors.json'

interface ClaudeTurnAnchorRecord {
  sdkSessionId: string
  sdkMessageUuid: string
}

interface ClaudeTurnAnchorsIndex {
  version: number
  anchors: Record<string, ClaudeTurnAnchorRecord>
}

function getClaudeTurnAnchorsPath(sessionPath: string): string {
  return join(sessionPath, 'meta', CLAUDE_TURN_ANCHORS_FILE)
}

function isClaudeMessageUuid(turnId: string): boolean {
  return /^msg_[A-Za-z0-9]+$/.test(turnId)
}

async function loadClaudeTurnAnchors(sessionPath: string): Promise<ClaudeTurnAnchorsIndex> {
  const filePath = getClaudeTurnAnchorsPath(sessionPath)
  try {
    const raw = await readFile(filePath, 'utf-8')
    const parsed = JSON.parse(raw) as Partial<ClaudeTurnAnchorsIndex>
    const anchors = (parsed.anchors && typeof parsed.anchors === 'object') ? parsed.anchors : {}
    const normalized: Record<string, ClaudeTurnAnchorRecord> = {}

    for (const [messageId, value] of Object.entries(anchors)) {
      if (!messageId || typeof messageId !== 'string') continue
      if (!value || typeof value !== 'object') continue
      const sdkSessionId = (value as { sdkSessionId?: unknown }).sdkSessionId
      const sdkMessageUuid = (value as { sdkMessageUuid?: unknown }).sdkMessageUuid
      if (typeof sdkSessionId === 'string' && sdkSessionId && typeof sdkMessageUuid === 'string' && sdkMessageUuid) {
        normalized[messageId] = { sdkSessionId, sdkMessageUuid }
      }
    }

    return {
      version: CLAUDE_TURN_ANCHORS_VERSION,
      anchors: normalized,
    }
  } catch {
    return {
      version: CLAUDE_TURN_ANCHORS_VERSION,
      anchors: {},
    }
  }
}

async function getClaudeTurnAnchor(sessionPath: string, messageId: string): Promise<ClaudeTurnAnchorRecord | undefined> {
  if (!messageId) return undefined
  const index = await loadClaudeTurnAnchors(sessionPath)
  return index.anchors[messageId]
}

async function saveClaudeTurnAnchor(
  sessionPath: string,
  messageId: string,
  sdkSessionId: string,
  sdkMessageUuid: string,
): Promise<void> {
  if (!messageId || !sdkSessionId || !sdkMessageUuid) return

  const index = await loadClaudeTurnAnchors(sessionPath)
  const previous = index.anchors[messageId]
  if (previous && previous.sdkSessionId === sdkSessionId && previous.sdkMessageUuid === sdkMessageUuid) return

  index.anchors[messageId] = {
    sdkSessionId,
    sdkMessageUuid,
  }

  const filePath = getClaudeTurnAnchorsPath(sessionPath)
  await mkdir(join(sessionPath, 'meta'), { recursive: true })
  await writeFile(filePath, JSON.stringify(index), 'utf-8')
}

/**
 * Forget turn anchors whose message is no longer in the transcript.
 *
 * A rewind cuts the transcript, so the sidecars would otherwise keep anchors for
 * messages that are gone — and a later fork (from this session or a branch of it)
 * could pick one of them, resuming the model past text the person deleted. Best
 * effort on purpose: a sidecar that cannot be written costs a stale anchor, which
 * the anchor-lineage check already refuses, not the rewind itself.
 */
async function prunePiTurnAnchors(sessionPath: string, keepMessageIds: Set<string>): Promise<void> {
  const index = await loadPiTurnAnchors(sessionPath)
  const anchors: Record<string, string> = {}
  let dropped = 0
  for (const [messageId, anchorId] of Object.entries(index.anchors)) {
    if (keepMessageIds.has(messageId)) anchors[messageId] = anchorId
    else dropped += 1
  }
  if (dropped === 0) return

  await mkdir(join(sessionPath, 'meta'), { recursive: true })
  await writeFile(
    getPiTurnAnchorsPath(sessionPath),
    JSON.stringify({ version: PI_TURN_ANCHORS_VERSION, anchors }),
    'utf-8',
  )
}

/** Claude side of {@link prunePiTurnAnchors}. */
async function pruneClaudeTurnAnchors(sessionPath: string, keepMessageIds: Set<string>): Promise<void> {
  const index = await loadClaudeTurnAnchors(sessionPath)
  const anchors: Record<string, ClaudeTurnAnchorRecord> = {}
  let dropped = 0
  for (const [messageId, anchor] of Object.entries(index.anchors)) {
    if (keepMessageIds.has(messageId)) anchors[messageId] = anchor
    else dropped += 1
  }
  if (dropped === 0) return

  await mkdir(join(sessionPath, 'meta'), { recursive: true })
  await writeFile(
    getClaudeTurnAnchorsPath(sessionPath),
    JSON.stringify({ version: CLAUDE_TURN_ANCHORS_VERSION, anchors }),
    'utf-8',
  )
}

/**
 * Build MCP and API servers from sources using the new unified modules.
 * Handles credential loading and server building in one step.
 * When auth errors occur, updates source configs to reflect actual state.
 *
 * @param sources - Sources to build servers for
 * @param sessionPath - Optional path to session folder for saving large API responses
 * @param tokenRefreshManager - Optional TokenRefreshManager for OAuth token refresh
 */
/**
 * Session-flavored wrapper around the shared builder: keeps the ~7 existing
 * call sites unchanged while routing logs through sessionLog. The
 * implementation lives in ../sources/build-servers.ts so every caller uses the
 * exact same credential path.
 */
async function buildServersFromSources(
  sources: LoadedSource[],
  sessionPath?: string,
  tokenRefreshManager?: TokenRefreshManager,
  summarize?: SummarizeCallback,
  maskText?: MaskTextCallback
) {
  return buildServersFromSourcesShared(sources, sessionPath, tokenRefreshManager, summarize, sessionLog, maskText)
}

/**
 * Result of expired-credential refresh.
 */
interface RefreshExpiredCredentialsResult {
  /** Number of sources whose tokens were successfully refreshed */
  refreshedCount: number
  /** Sources that failed to refresh (for warning display) */
  failedSources: Array<{ slug: string; reason: string }>
}

/**
 * Refresh expired OAuth / renew-endpoint tokens for the given sources.
 *
 * Side effects (carried by `TokenRefreshManager.ensureFreshToken`):
 * - Success: source.config.isAuthenticated = true (in-memory + on disk).
 * - Failure: source.config.isAuthenticated = false + connectionStatus = 'needs_auth'
 *   (in-memory + on disk), so isSourceUsable() returns false and the source is
 *   excluded from intendedSlugs by callers.
 *
 * The caller is responsible for building servers AFTER this returns — that way
 * a single fresh build sees the correct credentials and the correct usable set.
 * Issue #710.
 */
async function refreshExpiredCredentials(
  sources: LoadedSource[],
  tokenRefreshManager: TokenRefreshManager
): Promise<RefreshExpiredCredentialsResult> {
  sessionLog.debug('[OAuth] Checking if any tokens need refresh')

  const needRefresh = await tokenRefreshManager.getSourcesNeedingRefresh(sources)
  if (needRefresh.length === 0) {
    return { refreshedCount: 0, failedSources: [] }
  }

  sessionLog.debug(`[OAuth] Refreshing ${needRefresh.length} source(s): ${needRefresh.map(s => s.config.slug).join(', ')}`)

  const { refreshed, failed } = await tokenRefreshManager.refreshSources(needRefresh)

  const failedSources = failed.map(({ source, reason }) => ({
    slug: source.config.slug,
    reason,
  }))

  return { refreshedCount: refreshed.length, failedSources }
}

/**
 * Resolve tool display metadata for a tool call.
 * Returns metadata with base64-encoded icon for viewer compatibility.
 *
 * @param toolName - Tool name from the event (e.g., "Skill", "mcp__linear__list_issues")
 * @param toolInput - Tool input (used for Skill tool to get skill identifier)
 * @param workspaceRootPath - Path to workspace for loading skills/sources
 * @param sources - Loaded sources for the workspace
 */
const BROWSER_TOOL_ICON_FILENAME = 'chrome.svg'
let browserToolIconDataUrlCache: string | null | undefined

async function getBrowserToolIconDataUrl(): Promise<string | undefined> {
  // Cache miss sentinel: undefined means "not computed yet"
  if (browserToolIconDataUrlCache !== undefined) {
    return browserToolIconDataUrlCache ?? undefined
  }

  try {
    const iconCandidates = [
      join(getToolIconsDir(), BROWSER_TOOL_ICON_FILENAME),
      // Dev fallback (before sync to ~/.craft-agent/tool-icons)
      join(process.cwd(), 'apps', 'electron', 'resources', 'tool-icons', BROWSER_TOOL_ICON_FILENAME),
      // Packaged fallback (app resources)
      join(process.resourcesPath, 'tool-icons', BROWSER_TOOL_ICON_FILENAME),
    ]

    for (const iconPath of iconCandidates) {
      if (!existsSync(iconPath)) continue
      const encoded = await encodeIconToDataUrlAsync(iconPath, { resize: resizeIconBuffer })
      if (encoded) {
        browserToolIconDataUrlCache = encoded
        return encoded
      }
    }

    browserToolIconDataUrlCache = null
  } catch {
    browserToolIconDataUrlCache = null
  }

  return browserToolIconDataUrlCache ?? undefined
}

async function resolveToolDisplayMeta(
  toolName: string,
  toolInput: Record<string, unknown> | undefined,
  workspaceRootPath: string,
  sources: LoadedSource[]
): Promise<ToolDisplayMeta | undefined> {
  // Check if it's an MCP tool (format: mcp__<serverSlug>__<toolName>)
  if (toolName.startsWith('mcp__')) {
    const parts = toolName.split('__')
    if (parts.length >= 3) {
      const serverSlug = parts[1]
      const toolSlug = parts.slice(2).join('__')

      // Internal MCP server tools (session)
      const internalMcpServers: Record<string, Record<string, string>> = {
        'session': {
          'SubmitPlan': 'Submit Plan',
          'call_llm': 'LLM Query',
          'config_validate': 'Validate Config',
          'skill_validate': 'Validate Skill',
          'mermaid_validate': 'Validate Mermaid',
          'source_test': 'Test Source',
          'source_oauth_trigger': 'OAuth',
          'source_google_oauth_trigger': 'Google Auth',
          'source_slack_oauth_trigger': 'Slack Auth',
          'source_microsoft_oauth_trigger': 'Microsoft Auth',
          'source_credential_prompt': 'Enter Credentials',
          'transform_data': 'Transform Data',
          'render_template': 'Render Template',
          'update_user_preferences': 'Update Preferences',
          'send_developer_feedback': 'Send Feedback',
          'browser_tool': 'Browser',
          'device_tool': 'Device',
        },
      }

      const internalServer = internalMcpServers[serverSlug]
      if (internalServer) {
        const displayName = internalServer[toolSlug]
        if (displayName) {
          const isBrowserTool = resolveToolName(toolSlug) === 'browser'
          return {
            displayName,
            iconDataUrl: isBrowserTool ? await getBrowserToolIconDataUrl() : undefined,
            category: 'native' as const,
          }
        }
      }

      // External source tools
      let sourceSlug = serverSlug

      // Special case: api-bridge server embeds source slug in tool name as "api_{slug}"
      // e.g., mcp__api-bridge__api_stripe → sourceSlug = "stripe"
      if (sourceSlug === 'api-bridge' && toolSlug.startsWith('api_')) {
        sourceSlug = toolSlug.slice(4)
      }

      const source = sources.find(s => s.config.slug === sourceSlug)
      if (source) {
        // Try file-based icon first, fall back to emoji icon from config
        const iconDataUrl = source.iconPath
          ? await encodeIconToDataUrlAsync(source.iconPath, { resize: resizeIconBuffer })
          : getEmojiIcon(source.config.icon)
        return {
          displayName: source.config.name,
          iconDataUrl,
          description: source.config.tagline,
          category: 'source' as const,
        }
      }
    }
    return undefined
  }

  // Check if it's the Skill tool
  if (toolName === 'Skill' && toolInput) {
    // Skill input has 'skill' param with format: "skillSlug" or "workspaceId:skillSlug"
    const skillParam = toolInput.skill as string | undefined
    if (skillParam) {
      // Extract skill slug (remove workspace prefix if present)
      const skillSlug = skillParam.includes(':') ? skillParam.split(':').pop() : skillParam
      if (skillSlug) {
        // Load skills and find the one being invoked
        try {
          const skills = loadAllSkills(workspaceRootPath)
          const skill = skills.find(s => s.slug === skillSlug)
          if (skill) {
            // Try file-based icon first, fall back to emoji icon from metadata
            const iconDataUrl = skill.iconPath
              ? await encodeIconToDataUrlAsync(skill.iconPath, { resize: resizeIconBuffer })
              : getEmojiIcon(skill.metadata.icon)
            return {
              displayName: skill.metadata.name,
              iconDataUrl,
              description: skill.metadata.description,
              category: 'skill' as const,
            }
          }
        } catch {
          // Skills loading failed, skip
        }
      }
    }
    return undefined
  }

  // CLI tool icon resolution for Bash commands
  // Parses the command string to detect known tools (git, npm, docker, etc.)
  // and resolves their brand icon from ~/.craft-agent/tool-icons/
  if (toolName === 'Bash' && toolInput?.command) {
    try {
      const toolIconsDir = getToolIconsDir()
      const match = resolveToolIcon(String(toolInput.command), toolIconsDir)
      if (match) {
        return {
          displayName: match.displayName,
          iconDataUrl: match.iconDataUrl,
          category: 'native' as const,
        }
      }
      // Nothing in the command names a tool we have a mark for (`ls -la`, `cd x && rg y`). No icon
      // is written on purpose: that slot is the *status* slot (pending dot / spinner / checkmark),
      // and a generic terminal glyph there would say nothing the row's own text does not already
      // say, while replacing the checkmark that says the command finished. A branded icon earns
      // that slot by naming the tool; a placeholder does not.
      return {
        displayName: 'Terminal',
        category: 'native' as const,
      }
    } catch {
      // Icon resolution is best-effort — never crash the session for it
    }
  }

  // The browser tool's own name (with the Chrome icon). Its canonical name is the label: the
  // legacy split names answer "browser" too, and they are the same tool.
  if (resolveToolName(toolName) === 'browser') {
    return {
      displayName: 'Browser Tool',
      iconDataUrl: await getBrowserToolIconDataUrl(),
      category: 'native' as const,
    }
  }

  // Native tool display names (no icons - UI handles these with built-in icons)
  // This ensures toolDisplayMeta is always populated for consistent display
  const nativeToolNames: Record<string, string> = {
    'Read': 'Read',
    'Write': 'Write',
    'Edit': 'Edit',
    'Bash': 'Terminal',
    'Grep': 'Search',
    'Glob': 'Find Files',
    'Task': 'Agent',
    'Agent': 'Agent',
    'WebFetch': 'Fetch URL',
    'WebSearch': 'Web Search',
    'TodoWrite': 'Update Todos',
    'NotebookEdit': 'Edit Notebook',
    'KillShell': 'Kill Shell',
    'TaskOutput': 'Task Output',
    // Recordings into words, on this machine or through the account the person chose.
    'asr_tool': 'Transcription',
    'video_tool': 'Video edits',
    // Drawn by the app's own drawio — no window of the person's involved.
    'drawio_tool': 'Draw.io',
    'markdown_tool': 'Markdown',
    'html_tool': 'HTML',
    // The document doors, named by what they hold — read from the table, so a rename cannot drift.
    ...Object.fromEntries(OFFICE_DOMAINS.map((door) => [door.toolName, door.label])),
  }

  const nativeDisplayName = nativeToolNames[toolName]
  if (nativeDisplayName) {
    return {
      displayName: nativeDisplayName,
      category: 'native' as const,
    }
  }

  // Unknown tool - no display metadata (will fall back to tool name in UI)
  return undefined
}

/** Agent type - unified backend interface for all providers */
type AgentInstance = AgentBackend

/**
 * Status of a background task in the main-process registry.
 * - `running`   — backgrounded and no terminal notification seen yet.
 * - `completed`/`failed`/`stopped` — a real SDK task_notification arrived.
 * - `orphaned`  — the turn that owned the task ended before a terminal
 *   notification arrived. With the (default) per-turn subprocess model the task
 *   almost certainly died with the subprocess, so reporting it as still
 *   "running" would be a lie. Once WS2 keep-alive is enabled these are no longer
 *   produced because the query outlives the turn.
 */
type BackgroundTaskStatus = 'running' | 'completed' | 'failed' | 'stopped' | 'orphaned'

/** A background task tracked from launch, for cross-subprocess status queries. */
interface RunningBackgroundTask {
  taskId: string
  toolUseId?: string
  intent?: string
  /** ms timestamp when the task was backgrounded */
  startTime: number
  /** ms timestamp of the last task_progress notification, if any */
  lastProgressAt?: number
  /** elapsed seconds from the most recent progress notification, if any */
  elapsedSeconds?: number
  status: BackgroundTaskStatus
  /** ms timestamp when the task reached a terminal/orphaned status */
  completedAt?: number
  /** turn that launched the task (used to orphan on that turn's completion) */
  turnId?: string
  /** Workflow run id (wf_...) — set when this task is a Workflow launch. */
  workflowId?: string
  /** Count of workflow sub-agents completed so far (Workflow tasks only). */
  agentsCompleted?: number
  /** What the session's agent launched: a background agent, a Workflow, a Bash command, or another task (Monitor, MCP...). */
  kind?: 'agent' | 'workflow' | 'shell' | 'task'
  /**
   * A completion for a task this session's agent did not launch (typically a subagent's own
   * background task). Its start time is unknown, and it never wakes the session.
   */
  untracked?: boolean
  /** The session's own task, but its launch was not seen: the start time is unknown. */
  startUnknown?: boolean
}

interface ManagedSession {
  id: string
  workspace: Workspace
  /** Per-session masking overrides (see masking/settings.ts). */
  masking?: import('@craft-agent/shared/masking').MaskingSettingsInput
  /** True once this transcript has been rewritten under masking. */
  transcriptMasked?: boolean
  /** Set when the map turned out to be unreadable; the notice is shown once and then remembered. */
  maskMapUnreadable?: boolean
  agent: AgentInstance | null  // Lazy-loaded - null until first message
  messages: Message[]
  isProcessing: boolean
  /** Set when user requests stop - allows event loop to drain before clearing isProcessing */
  stopRequested?: boolean
  lastMessageAt: number
  streamingText: string
  /** Identity of the unfinished assistant text, used for retry discard boundaries. */
  streamingTurnId?: string
  // Incremented each time a new message starts processing.
  // Used to detect if a follow-up message has superseded the current one (stale-request guard).
  processingGeneration: number
  // NOTE: Parent-child tracking state (pendingTools, parentToolStack, toolToParentMap,
  // pendingTextParent) has been removed. CraftAgent now provides parentToolUseId
  // directly on all events using the SDK's authoritative parent_tool_use_id field.
  // See: packages/shared/src/agent/tool-matching.ts
  // Session name (user-defined or AI-generated)
  name?: string
  /** Last title the app set (initial or AI); a different `name` means the user or an external edit renamed it. */
  autoTitle?: string
  /** Smart titles: the first message was small talk, so the next request gets the title. */
  titleDeferred?: boolean
  /** Smart titles: user-message count at the last drift check. */
  titleCheckedAtUserCount?: number
  isFlagged: boolean
  /** Whether this session is archived */
  isArchived?: boolean
  /** Timestamp when session was archived (for retention policy) */
  archivedAt?: number
  /** Permission mode for this session ('safe', 'ask', 'guarded', 'allow-all') */
  permissionMode?: PermissionMode
  /** What this conversation is (absent = ordinary; `bot` = the assistant). */
  role?: 'bot'
  /** Previous permission mode (preserved across restarts for session_state modeTransition context) */
  previousPermissionMode?: PermissionMode
  /** Centralized MCP client pool for this session's source connections */
  mcpPool?: McpClientPool
  /** HTTP MCP server exposing pool tools to external SDK subprocesses */
  poolServer?: McpPoolServer
  // SDK session ID for conversation continuity
  sdkSessionId?: string
  /**
   * Which stretch of this session's conversation is live (see `SessionConfig`).
   * Absent only for sessions created before conversation stretches existed.
   */
  conversationId?: string
  /** When the live conversation stretch began. */
  conversationStartedAt?: number
  /** Accept & Compact state; persisted with the session header. */
  pendingPlanExecution?: StoredSession['pendingPlanExecution']
  // Token usage for display
  tokenUsage?: {
    inputTokens: number
    outputTokens: number
    totalTokens: number
    contextTokens: number
    costUsd: number
    cacheReadTokens?: number
    cacheCreationTokens?: number
    /** Model's context window size in tokens (from SDK modelUsage) */
    contextWindow?: number
    /** Current occupancy, separate from cumulative/billable counters. */
    contextUsage?: ContextUsageSnapshot
  }
  // Session status (user-controlled) - determines open vs closed
  // Dynamic status ID referencing workspace status config
  sessionStatus?: string
  // Read/unread tracking - ID of last message user has read
  lastReadMessageId?: string
  /**
   * Explicit unread flag - single source of truth for NEW badge.
   * Set to true when assistant message completes while user is NOT viewing.
   * Set to false when user views the session (and not processing).
   */
  hasUnread?: boolean
  // Per-session source selection (slugs of enabled sources)
  enabledSourceSlugs?: string[]
  // Labels applied to this session (additive tags, many-per-session)
  labels?: string[]
  // Workspace-scoped project binding (undefined = unbound)
  projectId?: string
  // The layer this conversation is working in (undefined = no mode).
  // Its home is the owning project's folder, and it only feeds the prompt block
  // added for this conversation — it changes no tool behavior. One at a time.
  mode?: SessionMode
  // Loop mode: automatic continuation rounds since the last person-authored message (runtime-only).
  loopRounds?: number
  // Loop mode: bumped whenever an in-flight judge is invalidated (a new person message, a mode
  // change, a stop). A judge whose token no longer matches is discarded instead of talking over.
  loopJudgeToken?: number
  // Refuse every tool call in this session (runtime-only): the Loop judge answers in text only.
  toolsDisabled?: boolean
  // Parent session id — when set, this session is a subtask of the parent (undefined = top-level task)
  parentSessionId?: string
  // Kanban board column id ('todo' | 'in-progress' | 'done'); independent of sessionStatus
  kanbanColumn?: string
  // Tasks Conductor: slug of the task spec this session belongs to (orchestrator + child nodes)
  taskSlug?: string
  // Tasks Conductor: id of the run that spawned this child session (child nodes only)
  taskRunId?: string
  // Tasks Conductor: id of the DAG node this child session executes (child nodes only)
  taskNodeId?: string
  // Tasks Conductor: total DAG node count (orchestrator only) — stable board progress denominator
  taskNodeCount?: number
  // Tasks Conductor: gates of the active run waiting on a person (orchestrator only) — drives the
  // board's "needs you" badge and the one notification about work *stopping* rather than arriving
  taskAwaitingApproval?: number
  // Tasks Conductor: hidden generate-time orchestrator awaiting validated adoption (off the board)
  taskDraft?: boolean
  // Working directory for this session (used by agent for bash commands)
  workingDirectory?: string
  // SDK cwd for session storage - set once at creation, never changes.
  // Ensures SDK can find session transcripts regardless of workingDirectory changes.
  sdkCwd?: string
  // Shared viewer URL (if shared via viewer)
  sharedUrl?: string
  // Shared session ID in viewer (for revoke)
  sharedId?: string
  // Model to use for this session (overrides global config if set)
  model?: string
  // LLM connection slug for this session (auto-pinned on first agent creation)
  llmConnection?: string
  // Browser profile this conversation's browser work runs in (one window per profile). Unset = the workspace's default,
  // then the built-in `default` (see `browser-profiles.ts`).
  browserProfile?: string
  // The phone (adb serial) this conversation drives. Unset = the only attached phone; with
  // several attached, the conversation has to pick one (`android_tool "use <serial>"`).
  androidSerial?: string
  // Whether the connection is pinned. Only guards *implicit* rewrites (model-change
  // events carrying a connection, task reconcile) — explicit user switches go
  // through setSessionConnection() and are honored at any point in the session.
  connectionLocked?: boolean
  // Thinking level for this session ('off', 'think', 'max')
  thinkingLevel?: ThinkingLevel
  // System prompt preset for mini agents ('default' | 'mini')
  systemPromptPreset?: 'default' | 'mini' | string
  // Role/type of the last message (for badge display without loading messages)
  lastMessageRole?: 'user' | 'assistant' | 'plan' | 'tool' | 'error'
  // ID of the last final (non-intermediate) assistant message - pre-computed for unread detection
  lastFinalMessageId?: string
  // Turn baseline: last final assistant message ID at turn start (runtime-only, not persisted)
  turnStartFinalMessageId?: string
  /**
   * Usage the agent reported for the running turn (runtime-only).
   *
   * Accumulated into `tokenUsage` for the context/limit display, and also kept
   * here so the turn's own final message can carry it — the session counter is
   * cumulative and cannot answer "what did this turn cost".
   */
  lastTurnUsage?: AgentEventUsage
  // External session metadata updates seen while processing (applied after turn stop)
  pendingExternalMetadata?: SessionHeader
  // Guard: suppress external metadata revert after programmatic writes (setSessionStatus/setSessionLabels).
  // fs.watch fires during atomic write (unlink+rename) and can read stale data, reverting in-memory state.
  _metadataWriteGuardUntil?: number
  // Whether an async operation is ongoing (sharing, updating share, revoking, title regeneration)
  // Used for shimmer effect on session title
  isAsyncOperationOngoing?: boolean
  // Preview of first user message (for sidebar display fallback)
  preview?: string
  // When the session was first created (ms timestamp from JSONL header)
  createdAt?: number
  // Total message count (pre-computed in JSONL header for fast list loading)
  messageCount?: number
  // Message queue for handling new messages while processing
  // When a message arrives during processing, we interrupt and queue
  messageQueue: Array<{
    message: string
    attachments?: FileAttachment[]
    storedAttachments?: StoredAttachment[]
    options?: SendMessageOptions
    messageId?: string  // Pre-generated ID for matching with UI
    optimisticMessageId?: string  // Frontend's ID for reliable event matching
    /**
     * Mid-turn messages: replay together with this earlier entry (same request). A reference, not
     * a flag, so an entry spliced in between (a recovered steer) never gets merged by position.
     */
    mergeWith?: object
    /** Mid-turn messages: the pending continuation check that may set `mergeWith`. */
    continuationCheck?: Promise<void>
  }>
  // Original host payloads for backends that can return undelivered text steers.
  // Runtime-only; Pi's native steering does not opt into an acknowledgement protocol.
  acceptedSteers?: Map<string, ManagedSession['messageQueue'][number]>
  // Map of shellId -> command for killing background shells
  backgroundShellCommands: Map<string, string>
  // Map of taskId -> output info for background task results
  backgroundTaskOutputs: Map<string, { outputFile: string; summary: string; status: string; completedAt: number }>
  // Registry of background tasks (running + recently-terminal) for this session.
  // Unlike backgroundTaskOutputs (which only stores COMPLETED tasks for output
  // retrieval), this tracks tasks from the moment they are backgrounded, so a
  // cross-subprocess "status?" query can enumerate what is actually live. The
  // SDK's in-subprocess task tools cannot answer this: their state dies with the
  // subprocess at turn end, so this main-process registry is the real source of
  // truth for background-task status. See RunningBackgroundTask.
  backgroundTaskRegistry: Map<string, RunningBackgroundTask>
  // Whether messages have been loaded from disk (for lazy loading)
  messagesLoaded: boolean
  // Pending auth request tracking (for unified auth flow)
  pendingAuthRequestId?: string
  pendingAuthRequest?: AuthRequest
  // Auth retry tracking (for mid-session token expiry)
  // Store last sent message/attachments to enable retry after token refresh
  lastSentMessage?: string
  // IDs of the user bubbles the last send stands for (several for a merged replay); the auth retry
  // removes exactly these before resending.
  lastSentMessageIds?: string[]
  // Merged replays in flight: first entry's message ID → IDs of every bubble it replays.
  replayMergedIds?: Map<string, string[]>
  lastSentAttachments?: FileAttachment[]
  lastSentStoredAttachments?: StoredAttachment[]
  lastSentOptions?: SendMessageOptions
  // Flag to prevent infinite retry loops (reset at start of each sendMessage)
  authRetryAttempted?: boolean
  // Flag indicating auth retry is in progress (to prevent complete handler from interfering)
  authRetryInProgress?: boolean
  // Whether this session is hidden from session list (e.g., mini edit sessions)
  hidden?: boolean
  // Nobody answers prompts here (CLI runs); in memory only. See isAttendedSession.
  unattended?: boolean
  // Incremented by every Stop (cancelProcessing). A turn captures it when it starts: a risk-badge
  // prompt or a turn start that sees it change was stopped meanwhile.
  stopEpoch?: number
  branchFromMessageId?: string
  // Branch context strategy:
  // - sdk-fork: provider-level fork from parent SDK session
  // - seeded-fresh-session: fresh backend session seeded with transcript up to branch cutoff
  branchContextStrategy?: 'sdk-fork' | 'seeded-fresh-session'
  // Parent session's SDK session ID (used only when branchContextStrategy === 'sdk-fork')
  branchFromSdkSessionId?: string
  // Parent session's storage path (used only when branchContextStrategy === 'sdk-fork')
  branchFromSessionPath?: string
  // Parent session's sdkCwd — needed so the fork subprocess uses the correct
  // ~/.claude/projects/{cwd-hash}/ directory to find the parent's session file.
  branchFromSdkCwd?: string
  // SDK assistant message UUID at the branch point — used as resumeSessionAt
  // to trim the forked conversation at the branch point.
  branchFromSdkTurnId?: string
  // One-shot flag for seeded branch mode - set true after first turn seed injection.
  branchSeedApplied?: boolean
  // One-shot hidden summary injected on the first turn after a remote transfer.
  transferredSessionSummary?: string
  // Why that summary is there: `transfer` from another workspace, or `reset` for this session's
  // own earlier conversation (see `startNewConversation`). Absent reads as `transfer`.
  transferredSessionSummaryKind?: 'transfer' | 'reset'
  // Whether the transferred-session summary has already been injected.
  transferredSessionSummaryApplied?: boolean
  // Token refresh manager for OAuth token refresh with rate limiting
  tokenRefreshManager: TokenRefreshManager
  // Metadata for sessions created by automations
  triggeredBy?: { automationName?: string; automationId?: string; event?: string; timestamp?: number; depth?: number }
  // Promise that resolves when the agent instance is ready (for title gen to await)
  agentReady?: Promise<void>
  agentReadyResolve?: () => void
  // Per-session env overrides for SDK subprocess (e.g., ANTHROPIC_BASE_URL).
  // Stored on managed session so it persists across agent recreations (auth-retry, etc.)
  envOverrides?: Record<string, string>
  // Runtime-affecting backend config signature captured when the live agent was created/refreshed.
  backendRuntimeSignature?: string
  /**
   * Signature over fields that cannot be propagated via `update_runtime_config`
   * (see `runtime-config.ts:buildRestartRequiredSignature`). When this drifts,
   * the agent must be disposed + recreated rather than refreshed in place.
   */
  backendRestartSignature?: string
  /**
   * Environment snapshot version the live agent subprocess was spawned with.
   * When the host's PATH/proxy snapshot changes, the next idle send disposes
   * the subprocess so the following one inherits the new environment.
   */
  backendEnvVersion?: number
  // Whether the previous turn was interrupted (for context injection on next message).
  // Ephemeral — not persisted to disk. Cleared after one-shot injection.
  wasInterrupted?: boolean
  // A compaction completed since the last real turn, so the next one carries its real
  // occupancy. Without it the model keeps believing the window is still full — it never
  // sees token counts, and the compacted tail still holds its own wrap-up turns.
  // Ephemeral — not persisted to disk. Cleared after one-shot injection.
  pendingCompactionNotice?: boolean
  /**
   * Runtime-only: Pi SDK message id → Craft assistant message id.
   * Populated when a `text_complete` arrives carrying `sdkMessageId`, and read
   * when the follow-up `pi_turn_anchor` event arrives (deferred by one microtask
   * so the SDK's session-manager has updated its leaf — see craft-agents-oss#782).
   * Capped at PI_SDK_MESSAGE_ID_CACHE_LIMIT to bound memory in long sessions.
   */
  piSdkMessageToCraftMessage?: Map<string, string>
  // Source-activation auto-retry (craft-agents-oss#804). When a source activates
  // mid-turn, we re-send the original message with a "[<slug> activated]" suffix
  // after a short delay. The pending slot lets `sendMessage` dedup a duplicate
  // RPC from a legacy renderer that still ships the client-side auto_retry.
  autoRetryTimer?: ReturnType<typeof setTimeout>
  autoRetryPending?: {
    content: string
    deadlineMs: number
    /** True after the first matching sendMessage consumes the slot; later matches drop. */
    committed: boolean
  }
  /**
   * Exact content of the server's own auto-retry, set just before it calls sendMessage so the
   * retry is recognised: it runs hidden (the user already sees their message and the activation)
   * and triggers no per-message decision points.
   */
  pendingActivationResend?: string
  /** Messages steered into the running turn; an auto-retry carries them after the original request. */
  turnSteers?: string[]
  /** Thinking level adaptive thinking chose for the current request; an auto-retry keeps it. */
  turnThinkingOverride?: ThinkingLevel | null
  /** Suggestion hint sent with the current request; an auth retry sends it again. */
  turnSuggestionHint?: string | null
  /** Adaptive thinking's answer for the last user turn, for the next turn's `corrected`/`accepted` follow-up. */
  thinkingTrace?: DecisionResult
  /** Suggestions answer for the current request and the candidates it used, for the follow-up line. */
  suggestionTrace?: { trace: SuggestionTrace; used: Set<string> }
}

const PI_SDK_MESSAGE_ID_CACHE_LIMIT = 256

export interface AutoRetryPendingHost {
  autoRetryPending?: {
    content: string
    deadlineMs: number
    committed: boolean
  }
}

export function claimAutoRetryPending(
  host: AutoRetryPendingHost,
  message: string,
  nowMs = Date.now(),
): 'send' | 'drop' {
  const pending = host.autoRetryPending
  if (pending && message === pending.content) {
    if (nowMs < pending.deadlineMs) {
      if (pending.committed) return 'drop'
      pending.committed = true
      return 'send'
    }
    host.autoRetryPending = undefined
    return 'send'
  }

  if (pending && nowMs >= pending.deadlineMs) {
    host.autoRetryPending = undefined
  }

  return 'send'
}

/**
 * Most-recent non-empty user message content, for the source-activation auto-retry
 * fallback (bugfix/session-continuation). The per-turn capture
 * (`getCurrentTurnUserMessage`) can come back empty — an empty/attachment-only turn,
 * or a capture that raced turn teardown — which used to strand the session: the
 * activation force-aborted the turn but nothing was re-sent. Falling back to the last
 * persisted user message keeps the turn continuing, while preserving the "no bogus
 * empty resend" intent (returns '' only when there is genuinely nothing to resend).
 */
export function lastUserMessageContent(messages: Message[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m.role === 'user' && typeof m.content === 'string' && m.content.trim()) {
      return m.content
    }
  }
  return ''
}

/**
 * The source-activation auto-retry. `plain` is the original request plus the `[<slug> activated]`
 * suffix (also what a legacy renderer's own retry sends, so it is the dedupe key). `retry` is what
 * the server sends: corrections steered into the turn follow the original request, so the latest
 * instruction the model reads is the corrected one, not the request it replaced.
 */
export function buildActivationRetryMessage(original: string, steers: readonly string[], sourceSlug: string): { plain: string; retry: string } {
  const suffix = `[${sourceSlug} activated]`
  const plain = `${original}\n\n${suffix}`
  const kept = steers.filter(text => text.trim())
  return { plain, retry: kept.length > 0 ? `${original}\n\n${kept.join('\n\n')}\n\n${suffix}` : plain }
}

/** Longest chain of automation-created sessions that may trigger further automations (loop guard). */
export const MAX_AUTOMATION_CHAIN_DEPTH = 3

/**
 * Whether someone can answer a prompt in this session: not an automation, task-run, hidden, mini
 * or unattended session. `unattended` marks `craft run` sessions and is inherited by sessions an
 * unattended session spawns (not by subtasks a user adds under it).
 */
export function isAttendedSession(managed: ManagedSession): boolean {
  return !(managed.triggeredBy || managed.taskRunId || managed.taskSlug || managed.hidden || managed.unattended
    || managed.systemPromptPreset === 'mini')
}

/**
 * Create a ManagedSession from any session-like source (SessionMetadata, SessionConfig, StoredSession).
 * Spreads all matching fields from the source so new persistent fields automatically propagate.
 * Runtime-only fields get sensible defaults.
 */
export function createManagedSession(
  source: { id: string } & Partial<ManagedSession>,
  workspace: Workspace,
  overrides?: Partial<ManagedSession>,
): ManagedSession {
  const s = source as Record<string, unknown>
  const sourceFields = Object.fromEntries(
    Object.entries(s).filter(([, v]) => v !== undefined)
  ) as Partial<ManagedSession>

  if ('thinkingLevel' in sourceFields) {
    // TODO: Remove legacy 'think' normalization after old persisted session
    // headers have realistically aged out across upgrades.
    const normalizedThinkingLevel = normalizeThinkingLevel(sourceFields.thinkingLevel)
    if (normalizedThinkingLevel) {
      sourceFields.thinkingLevel = normalizedThinkingLevel
    } else {
      delete sourceFields.thinkingLevel
    }
  }

  const managed = {
    // Spread all session-like fields from source (id, name, permissionMode, labels, model, etc.)
    // This ensures new persistent fields automatically flow through without manual copying.
    ...sourceFields,
    // Runtime-only defaults (not persisted)
    workspace,
    agent: null,
    messages: [],
    isProcessing: false,
    lastMessageAt: (s.lastMessageAt ?? s.lastUsedAt ?? Date.now()) as number,
    streamingText: '',
    processingGeneration: 0,
    isFlagged: (s.isFlagged ?? false) as boolean,
    messageQueue: [],
    backgroundShellCommands: new Map(),
    backgroundTaskOutputs: new Map(),
    backgroundTaskRegistry: new Map(),
    messagesLoaded: false,
    tokenRefreshManager: new TokenRefreshManager(getSourceCredentialManager(), {
      log: (msg) => sessionLog.debug(msg),
    }),
    // Caller overrides (permissionMode defaults, thinkingLevel, messagesLoaded, etc.)
    ...overrides,
  } as ManagedSession

  if (managed.branchFromMessageId && !managed.branchContextStrategy) {
    managed.branchContextStrategy = managed.branchFromSdkSessionId
      ? 'sdk-fork'
      : 'seeded-fresh-session'
  }

  if (managed.branchContextStrategy === 'seeded-fresh-session' && managed.branchSeedApplied === undefined) {
    // If an SDK session ID already exists, first turn has already happened.
    managed.branchSeedApplied = !!managed.sdkSessionId
  }

  return managed
}

/**
 * The project folder a conversation belongs to, when it belongs to one.
 *
 * Discovery that is project-scoped (skills, AGENTS.md context) must keep reading the project even
 * though the conversation's working directory now defaults to its own session folder.
 */
function projectFolderOfSession(managed: Pick<ManagedSession, 'projectId' | 'workspace'>): string | undefined {
  return managed.projectId
    ? loadProjectById(managed.workspace.rootPath, managed.projectId)?.folderPath
    : undefined
}

/**
 * Resolve supportsBranching for a managed session.
 * Prefers the live agent instance; falls back to true for all backends.
 */
function resolveSupportsBranching(managed: ManagedSession): boolean {
  // If agent is live, use its instance property (authoritative)
  if (managed.agent) {
    return managed.agent.supportsBranching
  }

  return true // default: branching enabled for all backends
}

const DEFAULT_TOKEN_USAGE = {
  inputTokens: 0, outputTokens: 0, totalTokens: 0,
  contextTokens: 0, costUsd: 0,
}

/**
 * The summary row for the conversation a session is currently showing.
 *
 * Reads the live stretch's counters straight off the managed session: after a
 * swap or a reset they are the values the next persist will write.
 */
function liveConversationSummary(
  conversationId: string,
  startedAt: number,
  managed: ManagedSession,
): SessionConversation {
  return {
    id: conversationId,
    startedAt,
    messageCount: managed.messages.length,
    preview: managed.preview,
    lastMessageAt: managed.lastMessageAt,
    isLive: true,
  }
}

/**
 * Convert a ManagedSession to a renderer-side Session object.
 * Uses pickSessionFields() for persistent fields so new fields propagate automatically.
 */
function managedToSession(m: ManagedSession, overrides?: Partial<Session>): Session {
  return {
    ...pickSessionFields(m),
    // Pre-computed fields from header (not in SESSION_PERSISTENT_FIELDS)
    preview: m.preview,
    lastMessageRole: m.lastMessageRole,
    tokenUsage: m.tokenUsage,
    messageCount: m.messageCount,
    lastFinalMessageId: m.lastFinalMessageId,
    // Runtime-only fields
    workspaceId: m.workspace.id,
    workspaceName: m.workspace.name,
    messages: [],
    isProcessing: m.isProcessing,
    sessionFolderPath: getSessionStoragePath(m.workspace.rootPath, m.id),
    supportsBranching: resolveSupportsBranching(m),
    ...overrides,
  } as Session
}

// Performance: Batch IPC delta events to reduce renderer load
const DELTA_BATCH_INTERVAL_MS = 50  // Flush batched deltas every 50ms

/**
 * How long finished child tasks are collected before the assistant is told.
 *
 * Long enough that three tasks finishing together are one interruption rather than three, short
 * enough that it still reads as "the thing you asked about just came back".
 */
const CHILD_REPORT_DELAY_MS = 1500

interface PendingDelta {
  delta: string
  turnId?: string
}

/**
 * In-process session-completion signal for the Tasks Conductor.
 *
 * Emitted once per turn from `onProcessingStopped` when the session's message
 * queue is empty (i.e. true completion, not a hand-off between queued turns),
 * carrying the stop `reason`. This is an internal, side-effect-free seam — it is
 * NOT a renderer event and NOT exposed to agents. The Conductor maps the reason
 * onto a node run-state: complete→done, error/timeout→failed, interrupted→cancelled.
 */
export interface SessionCompletionEvent {
  sessionId: string
  workspaceId: string
  reason: 'complete' | 'interrupted' | 'error' | 'timeout'
  /** The final (non-intermediate) assistant message id for this turn, if any. */
  finalMessageId?: string
  /** Convenience copy of the final assistant message text (same as getSessionFinalText). */
  finalText?: string
  /** The session's cumulative token usage, so the Conductor can meter token_budget without re-fetching. */
  tokenUsage?: TokenUsage
}

export interface MidStreamSendOutcome {
  delivery: 'queued' | 'steered'
}

/**
 * Whether a mid-turn send may ride a silent steer. Only the text reaches the
 * running turn, so the options must be presentation-only: who wrote it, what it
 * quotes, whether it renders. Anything the model must read (attachments, skills,
 * content badges) waits for the replay instead.
 */
export function canSilentlySteerPayload(
  attachments?: FileAttachment[],
  storedAttachments?: StoredAttachment[],
  options?: SendMessageOptions,
): boolean {
  if (attachments?.length || storedAttachments?.length) return false
  return !Object.entries(options ?? {}).some(([key, value]) => {
    if (value === undefined || key === 'optimisticMessageId') return false
    if (key === 'replyTo' || key === 'origin' || key === 'fromSessionId' || key === 'fromSessionName') return false
    if (key === 'hidden') return false  // rendering only
    if (key === 'midStreamDelivery') return false
    if ((key === 'skillSlugs' || key === 'badges') && Array.isArray(value) && !value.length) return false
    // Unknown future options conservatively use the full-payload path.
    return true
  })
}

/**
 * Rebuild the options of a queued transcript row on crash recovery. A recovered
 * row must keep who wrote it (and whether it renders), or an automatic message
 * would replay as the person's own text.
 */
function recoveryOptionsForQueuedMessage(msg: Message): SendMessageOptions | undefined {
  if (!msg.hidden && !msg.origin && !msg.fromSessionId && !msg.fromSessionName) return undefined
  return {
    ...(msg.hidden ? { hidden: true } : {}),
    ...(msg.origin ? { origin: msg.origin } : {}),
    ...(msg.fromSessionId ? { fromSessionId: msg.fromSessionId } : {}),
    ...(msg.fromSessionName ? { fromSessionName: msg.fromSessionName } : {}),
  }
}

/** Text redirects cannot carry attachments or options that affect model input. */
export function canSteerTextPayload(
  attachments?: FileAttachment[],
  storedAttachments?: StoredAttachment[],
  options?: SendMessageOptions,
): boolean {
  if (attachments?.length || storedAttachments?.length) return false
  return !Object.entries(options ?? {}).some(([key, value]) => {
    if (value === undefined || key === 'optimisticMessageId') return false
    if ((key === 'skillSlugs' || key === 'badges') && Array.isArray(value) && !value.length) return false
    if (key === 'hidden' && value === false) return false
    // Unknown future options conservatively use the full-payload path.
    return true
  })
}

/** The fields of a stored message that masking rewrites. */
type MaskedMessageFields = {
  content: string
  toolResult?: string
  toolIntent?: string
  toolInput?: Record<string, unknown>
  /** Names are prose; `storedPath`/`markdownPath` inside these stay literal. */
  attachments?: StoredAttachment[]
}

/** In-flight save state for one session: one masking pass at a time, versioned for flushers. */
type SessionPersistState = {
  running: boolean
  dirty: boolean
  /** Bumped by every persistSession request. */
  version: number
  /** Highest version whose masked snapshot has been handed to the write queue. */
  doneVersion: number
  /** flushSession callers waiting for a pass that covers their version. */
  waiters: Array<{ version: number; resolve: () => void }>
}

export class SessionManager implements ISessionManager {
  private sessions: Map<string, ManagedSession> = new Map()
  // Delta batching for performance - reduces IPC events from 50+/sec to ~20/sec
  private pendingDeltas: Map<string, PendingDelta> = new Map()
  private deltaFlushTimers: Map<string, NodeJS.Timeout> = new Map()
  // Child tasks reporting back to the assistant that started them.
  private reportedChildren: Map<string, number> = new Map()
  private pendingChildReports: Map<string, Map<string, string>> = new Map()
  /**
   * Task **graphs** that ended, waiting to be reported to the assistant that created them.
   *
   * Kept apart from `pendingChildReports` because the two are different facts (a conversation's
   * last words vs a graph's verdict) with different dedupe keys — but drained by the same timer
   * and sent as one message, so three things finishing together is still one interruption.
   */
  private pendingRunReports: Map<string, Map<string, RunReportEntry>> = new Map()
  private childReportTimers: Map<string, NodeJS.Timeout> = new Map()
  // Config watchers for live updates (sources, etc.) - one per workspace
  private configWatchers: Map<string, ConfigWatcher> = new Map()
  // Automation systems for workspace event automations - one per workspace (includes scheduler, diffing, and handlers)
  private automationSystems: Map<string, AutomationSystem> = new Map()
  // Pending credential request resolvers (keyed by requestId)
  private pendingCredentialResolvers: Map<string, (response: import('@craft-agent/shared/protocol').CredentialResponse) => void> = new Map()
  // Permission request metadata tracking (keyed by requestId)
  private pendingPermissionRequests: Map<string, {
    sessionId: string
    type?: 'bash' | 'file_write' | 'mcp_mutation' | 'api_mutation' | 'admin_approval'
    commandHash?: string
  }> = new Map()
  // Privileged approval binding + audit logger
  private privilegedExecutionBroker = new PrivilegedExecutionBroker(sessionLog)
  // Session-local admin remember windows (exact command hash binding)
  private adminRememberApprovals: Map<string, {
    createdAt: number
    expiresAt: number
    sourceRequestId: string
  }> = new Map()
  // Promise deduplication for lazy-loading messages (prevents race conditions)
  private messageLoadingPromises: Map<string, Promise<void>> = new Map()
  /**
   * Track which session the user is actively viewing (per workspace).
   * Map of workspaceId -> sessionId. Used to determine if a session should be
   * marked as unread when assistant completes - if user is viewing it, don't mark unread.
   */
  private activeViewingSession: Map<string, string> = new Map()
  /** Coordinates startup initialization waiters from IPC handlers. */
  private initGate = new InitGate()
  // O(1) index: taskId → sessionId for background task output lookup (avoids O(n) session scan)
  private taskOutputIndex: Map<string, string> = new Map()
  /**
   * WS2 keep-alive flag (default ON, opt-out via `CRAFT_KEEP_BG_AGENTS_ALIVE=0`).
   * When true, a persistent streaming query keeps the subprocess alive across
   * turns so background sub-agents survive, and orphaning is suppressed. When
   * false (kill-switch), sub-agents are bound to a single turn's subprocess and
   * die at turn end, so markOrphanedBackgroundTasks() flips still-running registry
   * entries to `orphaned` on turn completion. Resolved via the shared
   * `resolveKeepBackgroundTasksAlive` so the main process and the Claude backend
   * can never disagree about whether keep-alive is on.
   */
  private readonly keepBackgroundTasksAlive: boolean = resolveKeepBackgroundTasksAlive()
  /**
   * Per-session in-flight runtime-refresh promise. Ensures `updateRuntimeConfig`
   * (or a dispose) cannot overlap with another refresh OR with a send-path
   * `getOrCreateAgent` on the same session. Without this serialization, a
   * `SAVE`-triggered refresh and a `sendMessage`-triggered refresh can both
   * see `agent.isProcessing()=false`, both fire `updateRuntimeConfig`, and the
   * subprocess can race the resulting `chat` against the still-pending update.
   */
  private agentRefreshLocks: Map<string, Promise<void>> = new Map()
  /** Monotonic clock to ensure strictly increasing message timestamps */
  private lastTimestamp = 0

  /**
   * Optional binder installed by the messaging-gateway bootstrap. When set,
   * `executePromptAutomation` calls it after creating a session whose matcher
   * declared `telegramTopic`, so the new session is bound to a Telegram forum
   * topic in the workspace's paired supergroup. Best-effort — failures must
   * not block the session.
   */
  private automationBinder?: (input: {
    workspaceId: string
    sessionId: string
    topicName: string
  }) => Promise<void>

  /**
   * Merge auto-label matches into the session's labels (valued entries as `id::value`,
   * plain ones as the bare id), persist and broadcast when anything changed.
   */
  private applyAutoLabelMatches(managed: ManagedSession, matches: AutoLabelMatch[]): void {
    if (matches.length === 0) return
    const existingLabels = managed.labels ?? []
    const newEntries = matches
      .map(autoLabelMatchToEntry)
      .filter((entry, index, all) => !existingLabels.includes(entry) && all.indexOf(entry) === index)
    if (newEntries.length === 0) return
    managed.labels = [...existingLabels, ...newEntries]
    this.persistHeaderMetadataSoon(managed, { labels: managed.labels })
    this.sendEvent({
      type: 'labels_changed',
      sessionId: managed.id,
      labels: managed.labels,
    }, managed.workspace.id)
  }

  /**
   * Semantic auto-label rules (decision model). Off the turn's critical path: the
   * first await yields so even the settings read happens after the caller has
   * moved on. A session deleted while we waited is left alone, and a label the
   * user removed during the round trip is not re-added. Never throws.
   */
  private async applySemanticAutoLabels(managed: ManagedSession, message: string, labelTree: LabelConfig[]): Promise<void> {
    const labelsAtDispatch = new Set(managed.labels ?? [])
    try {
      await Promise.resolve()
      const matches = await evaluateSemanticLabelsForMessage(message, labelTree, {
        sessionId: managed.id,
        existingEntries: [...labelsAtDispatch],
        log: (line) => sessionLog.info(line),
      })
      if (matches.length === 0) return
      if (this.sessions.get(managed.id) !== managed) return
      // Present at dispatch → either still present (dedupe) or removed by the user since (respect it).
      const fresh = matches.filter(m => !labelsAtDispatch.has(autoLabelMatchToEntry(m)))
      this.applyAutoLabelMatches(managed, fresh)
    } catch (e) {
      sessionLog.warn(`Semantic auto-label evaluation failed for session ${managed.id}:`, e)
    }
  }

  /**
   * Turn outcome (decision model, toggle `turnOutcome`): when a completed turn ends with
   * the agent asking the user something or giving up, move an open session to Needs
   * Review. Off the completion path; never throws, never touches a closed session, and
   * the answer is dropped if a new turn started meanwhile.
   */
  private async applyTurnOutcome(managed: ManagedSession, finalMessageId: string): Promise<void> {
    try {
      await Promise.resolve()
      const index = managed.messages.findIndex(m => m.id === finalMessageId)
      const reply = index === -1 ? undefined : managed.messages[index]?.content
      if (!reply) return
      let request: string | undefined
      for (let i = index - 1; i >= 0 && request === undefined; i--) {
        if (managed.messages[i]?.role === 'user') request = managed.messages[i]?.content
      }

      const result = await classifyTurnOutcome({ request, reply }, {
        sessionId: managed.id,
        log: (line) => sessionLog.info(line),
      })
      if (!result || result.outcome === 'finished') return
      // Dropped when a newer turn started or already finished meanwhile: it answers for that turn.
      if (this.sessions.get(managed.id) !== managed || managed.isProcessing) return
      if (this.getLastFinalAssistantMessageId(managed.messages) !== finalMessageId) return

      const statuses = loadStatusConfig(managed.workspace.rootPath).statuses
      const target = statuses.find(status => status.id === TURN_OUTCOME_ATTENTION_STATUS && status.category === 'open')
      const current = statuses.find(status => status.id === managed.sessionStatus)
      if (!target || managed.sessionStatus === target.id || current?.category === 'closed') return
      sessionLog.info(`Turn outcome ${result.outcome} (confidence ${result.confidence.toFixed(2)}): session ${managed.id} → ${target.id}`)
      await this.setSessionStatus(managed.id, target.id)
    } catch (e) {
      sessionLog.warn(`Turn outcome check failed for session ${managed.id}:`, e)
    }
  }

  /**
   * Automation loop guard. An automation never runs for an event about a session it created
   * itself: that session's own prompt (a semantic or regex label rule matching it, a label the
   * matcher puts on its sessions) would otherwise re-trigger it without end. Chains through
   * other automations stop at `MAX_AUTOMATION_CHAIN_DEPTH` sessions deep. Runs before the
   * semantic condition, so a loop costs no model call either.
   */
  private automationLoopGuard(pending: PendingPrompt): { run: true; depth: number } | { run: false; reason: string } {
    const payload = pending.eventPayload ?? {}
    const sessionId = typeof payload.sessionId === 'string' ? payload.sessionId : undefined
    const origin = sessionId ? this.sessions.get(sessionId)?.triggeredBy : undefined
    if (!origin) return { run: true, depth: 1 }
    // Sessions created before automation ids were recorded carry only the name.
    const sameAutomation = origin.automationId
      ? origin.automationId === pending.matcherId
      : !!origin.automationName && origin.automationName === pending.automationName
    if (sameAutomation) return { run: false, reason: 'the event is about a session this automation created (loop guard)' }
    const depth = (origin.depth ?? 1) + 1
    if (depth > MAX_AUTOMATION_CHAIN_DEPTH) {
      return { run: false, reason: `automation chain deeper than ${MAX_AUTOMATION_CHAIN_DEPTH} sessions (loop guard)` }
    }
    return { run: true, depth }
  }

  /**
   * Automation `semanticCondition` (decision model, toggle `automationConditions`). Without a
   * condition, or when the model is off, unavailable or fails, the prompt runs as it always did; a
   * "yes" probability below the condition's threshold (default 0.5) skips it. For session events the
   * question also sees the session's latest exchange (loaded first for sessions not opened yet).
   */
  private async shouldRunPromptAutomation(pending: PendingPrompt): Promise<{ run: boolean; reason?: string }> {
    if (!pending.semanticCondition) return { run: true }
    try {
      const payload = pending.eventPayload ?? {}
      const sessionId = typeof payload.sessionId === 'string' ? payload.sessionId : undefined
      const managed = sessionId ? this.sessions.get(sessionId) : undefined
      // Sessions changed from outside the app since launch have only their metadata in memory.
      if (managed) await this.ensureMessagesLoaded(managed)
      const lastContent = (role: 'user' | 'assistant') =>
        managed?.messages.findLast(message => message.role === role && !message.isIntermediate)?.content
      const verdict = await checkAutomationCondition(pending.semanticCondition, {
        event: pending.event ?? 'unknown',
        automationName: pending.automationName,
        payload,
        session: managed
          ? {
              name: managed.name,
              labels: managed.labels,
              status: managed.sessionStatus,
              lastUserMessage: lastContent('user'),
              lastAssistantMessage: lastContent('assistant'),
            }
          : undefined,
      }, { sessionId, matcherId: pending.matcherId, log: (line) => sessionLog.info(line) })
      if (!verdict || verdict.run) return { run: true }
      return { run: false, reason: `condition not met ("yes" probability ${verdict.probability.toFixed(2)})` }
    } catch (e) {
      sessionLog.warn('[Automations] Semantic condition check failed, running the automation:', e)
      return { run: true }
    }
  }

  /**
   * Run the prompt actions an automation event produced. Each prompt starts as soon as its own
   * `semanticCondition` (decision model) is judged, so prompts without one never wait on another
   * matcher's check. A matcher is judged once per batch, so its prompt actions all run or are all
   * skipped. Every outcome is written to the automation history.
   */
  private async runReadyPrompts(workspaceId: string, workspaceRootPath: string, readyPrompts: PendingPrompt[]): Promise<void> {
    const conditionChecks = new Map<string, Promise<{ run: boolean; reason?: string }>>()
    const checkCondition = (pending: PendingPrompt) => {
      if (!pending.semanticCondition || !pending.matcherId) return this.shouldRunPromptAutomation(pending)
      let check = conditionChecks.get(pending.matcherId)
      if (!check) conditionChecks.set(pending.matcherId, check = this.shouldRunPromptAutomation(pending))
      return check
    }
    const writeHistory = (entry: Parameters<typeof createPromptHistoryEntry>[0]) =>
      appendAutomationHistoryEntry(workspaceRootPath, createPromptHistoryEntry(entry))
        .catch(e => sessionLog.warn('[Automations] Failed to write history:', e))

    await Promise.all(readyPrompts.map(async (pending, idx) => {
      const guard = this.automationLoopGuard(pending)
      if (!guard.run) {
        sessionLog.info(`[Automations] ${pending.automationName ?? 'Automation'} skipped: ${guard.reason}`)
        if (pending.matcherId) void writeHistory({ matcherId: pending.matcherId, ok: true, prompt: pending.prompt, skipped: guard.reason })
        return
      }
      const verdict = await checkCondition(pending)
      if (!verdict.run) {
        sessionLog.info(`[Automations] ${pending.automationName ?? 'Automation'} skipped: ${verdict.reason}`)
        if (pending.matcherId) void writeHistory({ matcherId: pending.matcherId, ok: true, prompt: pending.prompt, skipped: verdict.reason })
        return
      }

      // Execute the prompt automation by creating a new session; history gets the session ID.
      try {
        const { sessionId } = await this.executePromptAutomation({
          workspaceId,
          workspaceRootPath,
          prompt: pending.prompt,
          labels: pending.labels,
          permissionMode: pending.permissionMode,
          mentions: pending.mentions,
          llmConnection: pending.llmConnection,
          model: pending.model,
          thinkingLevel: pending.thinkingLevel,
          automationName: pending.automationName,
          automationId: pending.matcherId,
          triggerEvent: pending.event,
          chainDepth: guard.depth,
          telegramTopic: pending.telegramTopic,
        })
        if (pending.matcherId) void writeHistory({ matcherId: pending.matcherId, ok: true, sessionId, prompt: pending.prompt })
        sessionLog.info(`[Automations] Created session ${sessionId} from prompt action`)
      } catch (error) {
        if (pending.matcherId) void writeHistory({ matcherId: pending.matcherId, ok: false, prompt: pending.prompt, error: String(error) })
        sessionLog.error(`[Automations] Failed to execute prompt action ${idx + 1}:`, error)
      }
    }))
  }

  /**
   * Smart titles (decision model, toggle `smartTitles`): a first message that is only small
   * talk gets no AI title; the next request is titled instead (see sendMessage).
   */
  private async generateTitleUnlessSmallTalk(managed: ManagedSession, message: string): Promise<void> {
    try {
      if (await isSmallTalk(message, { sessionId: managed.id, log: (line) => sessionLog.info(line) })) {
        managed.titleDeferred = true
        sessionLog.info(`[smart-titles] Small talk in session ${managed.id}: waiting for a request to title`)
        return
      }
    } catch (e) {
      sessionLog.warn(`[smart-titles] Small-talk check failed for session ${managed.id}:`, e)
    }
    await this.generateTitle(managed, message)
  }

  /**
   * Smart titles: every few user messages, refresh an automatic title that no longer
   * describes the conversation. Titles the user set are never touched.
   */
  private async refreshTitleIfDrifted(managed: ManagedSession): Promise<void> {
    try {
      if (!managed.name || managed.name !== managed.autoTitle || managed.titleDeferred) return
      // Auto-retries and nudges are hidden: they are not new user messages.
      const userMessages = managed.messages.filter(m => m.role === 'user' && !m.hidden).map(m => m.content)
      const checkedAt = managed.titleCheckedAtUserCount ?? 1
      if (userMessages.length < TITLE_DRIFT_RECENT_MESSAGES || userMessages.length - checkedAt < TITLE_DRIFT_RECENT_MESSAGES) return
      managed.titleCheckedAtUserCount = userMessages.length
      const drifted = await titleNoLongerFits(managed.name, userMessages, { sessionId: managed.id, log: (line) => sessionLog.info(line) })
      if (!drifted || managed.name !== managed.autoTitle || managed.isProcessing || this.sessions.get(managed.id) !== managed) return
      sessionLog.info(`[smart-titles] Title of session ${managed.id} no longer fits, refreshing`)
      await this.refreshTitle(managed.id, { onlyIfName: managed.name })
    } catch (e) {
      sessionLog.warn(`[smart-titles] Title drift check failed for session ${managed.id}:`, e)
    }
  }

  /**
   * Mid-turn messages: judge in the background whether a newly queued plain-text message
   * continues the plain-text message queued just before it; if the answer arrives before the
   * replay, both are replayed as one turn (see processNextQueuedMessage). Otherwise nothing changes.
   */
  private async markQueuedContinuation(managed: ManagedSession, payload: ManagedSession['messageQueue'][number]): Promise<void> {
    try {
      const index = managed.messageQueue.indexOf(payload)
      const previous = index > 0 ? managed.messageQueue[index - 1] : undefined
      if (!previous || !canSteerTextPayload(previous.attachments, previous.storedAttachments, previous.options)) return
      if (!canSteerTextPayload(payload.attachments, payload.storedAttachments, payload.options)) return
      const same = await isContinuation(previous.message, payload.message, { sessionId: managed.id, log: (line) => sessionLog.info(line) })
      // Both must still be waiting, in the same order, when the answer arrives.
      const now = managed.messageQueue.indexOf(payload)
      if (same && now > 0 && managed.messageQueue[now - 1] === previous) payload.mergeWith = previous
    } catch (e) {
      sessionLog.warn(`[mid-turn] Continuation check failed for session ${managed.id}:`, e)
    }
  }

  /** Suggestions follow-up: note the candidates a tool call or a source activation used. */
  private noteSuggestionUse(managed: ManagedSession, call: Parameters<typeof candidatesUsedBy>[1]): void {
    const tracked = managed.suggestionTrace
    if (!tracked) return
    for (const key of candidatesUsedBy(tracked.trace.candidates, call)) tracked.used.add(key)
  }

  /** Suggestions follow-up: record whether the request used the pick. Once per request. */
  private finishSuggestionTrace(managed: ManagedSession): void {
    const tracked = managed.suggestionTrace
    if (!tracked) return
    managed.suggestionTrace = undefined
    suggestionFollowUp(tracked.trace, tracked.used)
  }

  /** Synchronous toggle check for the decision points run here (a seam for tests). */
  private decisionFeatureActive(feature: DecisionLayerFeature): boolean {
    return isDecisionFeatureActive(feature)
  }

  /**
   * Decisions taken before a turn starts (toggles `adaptiveThinking` and `suggestions`). Started
   * before agent setup so the calls overlap it; each part is `null` when off, unsure or failed.
   */
  private startPreTurnDecisions(
    managed: ManagedSession,
    message: string,
    options?: SendMessageOptions,
    turn: { activationResend?: boolean; authRetry?: boolean; attachments?: FileAttachment[] } = {},
  ): Promise<{ thinkingOverride: ThinkingLevel | null; suggestionHint: string | null }> | null {
    // An auto-retry continues the same request: keep its thinking level, ask nothing again. An
    // auth retry re-sends the attempt the provider rejected, so it keeps that attempt's hint too.
    if (turn.activationResend || turn.authRetry) {
      const thinkingOverride = managed.turnThinkingOverride ?? null
      const suggestionHint = turn.authRetry ? managed.turnSuggestionHint ?? null : null
      return thinkingOverride || suggestionHint ? Promise.resolve({ thinkingOverride, suggestionHint }) : null
    }
    managed.turnThinkingOverride = null
    managed.turnSuggestionHint = null
    this.finishSuggestionTrace(managed)
    // Valid only while the last reply answers that turn: any other message in between drops it.
    const previousThinking = managed.thinkingTrace
    managed.thinkingTrace = undefined
    const log = (line: string) => sessionLog.info(line)
    const interactive = !managed.hidden && managed.systemPromptPreset !== 'mini'
    // Slash commands are instructions to the app, and hidden messages (background-task nudges) are
    // the app's own: neither is a request to rate, so they run at the session level.
    const rateThinking = interactive && !options?.hidden && !message.trim().startsWith('/') && this.decisionFeatureActive('adaptiveThinking')
    const suggest = interactive && !managed.taskRunId && !managed.taskSlug
      && this.decisionFeatureActive('suggestions') && wantsSuggestion(message, options)
    // Nothing to ask: the caller skips the await entirely.
    if (!rateThinking && !suggest) return null

    // Adaptive thinking: a lower level for a simple turn, never above the session's. It reads the
    // message with the end of the previous reply and the attachments' names (never their content).
    const thinking = rateThinking
      ? pickTurnThinkingLevel({
          message,
          previousReply: managed.messages.findLast(m => m.role === 'assistant' && !m.isIntermediate)?.content,
          attachments: turn.attachments?.map(a => `${a.name} (${a.type}, ${Math.max(1, Math.round(a.size / 1024))} KB)`),
        }, managed.thinkingLevel ?? DEFAULT_THINKING_LEVEL, { sessionId: managed.id, log })
          .then(({ level, result }) => {
            if (previousThinking) recordThinkingFollowUp(previousThinking, result)
            if (result) managed.thinkingTrace = result
            if (level) sessionLog.info(`[adaptive-thinking] Session ${managed.id}: thinking ${level} for this turn`)
            return level
          })
          .catch((e) => {
            sessionLog.warn(`[adaptive-thinking] Check failed for session ${managed.id}:`, e)
            return null
          })
      : Promise.resolve(null)

    // Suggestions: point the agent at a skill or usable inactive source the message plainly needs.
    const suggestion = suggest
      ? (async () => {
          const workspaceRoot = managed.workspace.rootPath
          const candidates = collectSuggestionCandidates({
            skills: loadAllSkills(workspaceRoot, projectFolderOfSession(managed) ?? managed.workingDirectory),
            sources: loadAllSources(workspaceRoot),
            activeSourceSlugs: managed.enabledSourceSlugs ?? [],
          })
          const { hint, trace } = await pickSuggestion(message, candidates, { sessionId: managed.id, log })
          // Kept until the request is over, to record whether the agent used the pick anyway.
          if (trace) managed.suggestionTrace = { trace, used: new Set() }
          if (!hint) return null
          sessionLog.info(`[suggestions] Session ${managed.id}: suggesting ${hint.kind} "${hint.slug}"`)
          return formatSuggestionHint(hint)
        })().catch((e) => {
          sessionLog.warn(`[suggestions] Check failed for session ${managed.id}:`, e)
          return null
        })
      : Promise.resolve(null)

    return Promise.all([thinking, suggestion]).then(([thinkingOverride, suggestionHint]) => {
      managed.turnThinkingOverride = thinkingOverride
      managed.turnSuggestionHint = suggestionHint
      return { thinkingOverride, suggestionHint }
    })
  }

  /**
   * Centralized setter for session processing state.
   * Automatically notifies the power manager on transitions (true→false, false→true)
   * so callers don't need to remember to call onSessionStarted/onSessionStopped.
   */
  private setProcessing(managed: ManagedSession, processing: boolean): void {
    const was = managed.isProcessing
    managed.isProcessing = processing
    if (!was && processing) {
      sessionRuntimeHooks.onSessionStarted()
    } else if (was && !processing) {
      sessionRuntimeHooks.onSessionStopped()
    }
  }

  /** Wait until initialize() has completed (sessions loaded from disk).
   *  Resolves immediately if already initialized. */
  waitForInit(): Promise<void> {
    return this.initGate.wait()
  }

  /**
   * Install the automation→topic binder. Wired by the messaging-gateway
   * bootstrap so SessionManager doesn't need to import the messaging
   * package (avoids a package-level circular dependency).
   */
  setAutomationBinder(
    fn: (input: { workspaceId: string; sessionId: string; topicName: string }) => Promise<void>,
  ): void {
    this.automationBinder = fn
  }

  private browserPaneManager: IBrowserPaneManager | null = null
  private installTweaksFn?: (workspaceId: string) => void
  private rpcServer: RpcServer | null = null
  /** Durable record of devices that have connected. */
  private deviceRegistry = new HubDeviceRegistry()
  /** Browser bridges for one **named** device, for `device_tool`'s nested `browser`. */
  private remoteDeviceBpms = new Map<string, RemoteBrowserPaneManager>()
  private eventSink: EventSink | null = null

  setEventSink(sink: EventSink): void {
    this.eventSink = sink
  }

  /**
   * The desktop this server can drive, when it has one.
   *
   * Supplied by the application rather than opened here: only the process that owns the machine's
   * accessibility session can drive its pointer, and a server without one must not advertise the
   * capability at all. `null` is a real answer — the `computer` tool then refuses, and no device
   * lists it as offered.
   */
  private computerPaneFnsForSession: ((sessionId: string) => Promise<ComputerPaneFns>) | null = null

  /** One remote bridge per device connection; its desktop is that device's, not this process's. */
  private readonly remoteComputerPanes = new Map<string, RemoteComputerPaneManager>()

  private cacheRemoteComputerPane(clientId: string): RemoteComputerPaneManager {
    const existing = this.remoteComputerPanes.get(clientId)
    if (existing) return existing
    if (!this.rpcServer) throw new Error('Devices are not reachable from this server.')
    const pane = new RemoteComputerPaneManager({
      rpcServer: this.rpcServer,
      getHostClient: () => clientId,
    })
    this.remoteComputerPanes.set(clientId, pane)
    return pane
  }

  /**
   * Supplied with the session, not once: a desktop is held by **one** session at a time, so the
   * provider is where that session is named (and where a second one is refused).
   */
  setComputerPaneFns(provider: ((sessionId: string) => Promise<ComputerPaneFns>) | null): void {
    this.computerPaneFnsForSession = provider
  }

  private async requireComputerPaneFns(sessionId: string): Promise<ComputerPaneFns> {
    if (!this.computerPaneFnsForSession) {
      throw new Error('No desktop is available to drive from this server.')
    }
    return await this.computerPaneFnsForSession(sessionId)
  }

  /**
   * The phone attached to this machine, when the host has one.
   *
   * Resolved per call rather than once per session: a phone comes and goes with a cable, and the
   * answer is `undefined` when there is nothing to drive — which is how the tool stops being
   * advertised instead of promising a device that is already unplugged.
   */
  private androidPaneFnsForSession:
    | ((sessionId: string) => Promise<AndroidPaneFns | undefined>)
    | null = null

  setAndroidPaneFns(
    provider: ((sessionId: string) => Promise<AndroidPaneFns | undefined>) | null,
  ): void {
    if (!provider) {
      this.androidPaneFnsForSession = null
      return
    }
    // Wrap the door so a recording that was started without `--wait` still reaches the
    // conversation when it ends. The tool itself cannot do this: it answers once, and the file
    // lands minutes later. The same two forms the browser has (`--wait` answers; without it, the
    // end is a hidden message), kept at the layer that owns conversations.
    this.androidPaneFnsForSession = async (sessionId) => {
      const fns = await provider(sessionId)
      if (!fns?.startRecording) return fns
      const startRecording = fns.startRecording
      return {
        ...fns,
        startRecording: async (options) => {
          const result = await startRecording(options)
          if (result.started && !options.wait) {
            void result.finished
              .then((finished) => {
                if (finished) this.reportAndroidRecording(sessionId, finished)
              })
              .catch(() => {
                // The phone, or the whole runtime, went away with the recording in it.
              })
          }
          return result
        },
      }
    }
  }

  /** Tell the conversation what a recording it started left on disk. */
  private reportAndroidRecording(
    sessionId: string,
    finished: AndroidFinishedRecording,
  ): void {
    if (!this.sessions.get(sessionId)) return
    const sidecar = (file: string): string => file.replace(/\.[^./\\]+$/, '.events.jsonl')
    const lines =
      finished.files.length === 0
        ? [
            `[recording-finished] The phone recording ended (${finished.reason}) but produced no file:`,
            'the screen sent no picture before it ended.',
          ]
        : [
            `[recording-finished] The phone recording has finished (${finished.seconds}s) — ` +
              `${finished.files.length} file(s), ended because: ${finished.reason}.`,
            ...finished.files.flatMap((file) => [
              `- ${file.file} (${file.width}×${file.height}, ${file.bytes} bytes, ${file.seconds}s)`,
              `  sidecar: ${sidecar(file.file)} — taps, swipes, keys and typed length, with ms; read it first.`,
            ]),
            ...(finished.files.length > 1
              ? ['A rotation started a new file; play them in order.']
              : []),
            `To understand one: understand_tool { path: "${finished.files[0]!.file}", prompt: "<question>" } ` +
              '(no sound, so no transcript).',
          ]

    // The completion belongs to the work that started it, so it must not wait behind the person's
    // queued next request — the same rule the browser's recording follows.
    void this.sendMessage(sessionId, lines.join('\n'), [], [], {
      hidden: true,
      origin: 'system',
      midStreamDelivery: 'steer',
    }).catch(() => {
      // A session that is being torn down has nobody left to tell.
    })
  }

  private async requireAndroidPaneFns(sessionId: string): Promise<AndroidPaneFns | undefined> {
    if (!this.androidPaneFnsForSession) return undefined
    return await this.androidPaneFnsForSession(sessionId)
  }

  /**
   * What a session is doing on the phone right now, for the pane's chip.
   *
   * The host owns the pane manager; this is the one fact the session knows that the manager
   * cannot see (the tool call's intent). `null` when the turn ends: the capture is still held,
   * but there is no current action to name any more.
   */
  private androidActivityReporter:
    | ((sessionId: string, meta: { displayName?: string; intent?: string } | null) => void)
    | null = null

  setAndroidActivityReporter(
    reporter:
      | ((sessionId: string, meta: { displayName?: string; intent?: string } | null) => void)
      | null,
  ): void {
    this.androidActivityReporter = reporter
  }

  setBrowserPaneManager(bpm: IBrowserPaneManager): void {
    this.browserPaneManager = bpm
  }

  /**
   * Inject the tweaks installer (Electron main only — the browser window that runs them is
   * there, and the injector lives beside it). Headless/WebUI hosts never call this, so
   * {@link installTweaks} no-ops: a tweak is only ever written to disk there.
   */
  setTweaksInstaller(fn: (workspaceId: string) => void): void {
    this.installTweaksFn = fn
  }

  /**
   * Re-install a workspace's tweaks for the documents to come. Called when a tweak changes on
   * disk — the agent's tools, a hand edit, or the UI's switch — because the rules changed and
   * the installed registration is what a new document is given. No-op with no installer.
   */
  installTweaks(workspaceId: string): void {
    this.installTweaksFn?.(workspaceId)
  }

  /**
   * Provide the WS RPC server so `device_tool` can reach other machines.
   *
   * This is the *other* door: `browser_tool` runs on this process's own browser and never
   * follows a connected client. A headless server (no browser of its own) simply has no
   * `browser_tool`; naming a device through `device_tool` is the only way to browse elsewhere.
   */
  setRpcServer(server: RpcServer): void {
    this.rpcServer = server
    sessionLog.info('[browser-pane] setRpcServer called — devices are reachable')
  }

  /** Tests inject an in-memory registry so they never touch the person's config directory. */
  setDeviceRegistry(registry: HubDeviceRegistry): void {
    this.deviceRegistry = registry
  }

  /**
   * The browser that serves a session's `browser_*` tools: this process's own, or nothing.
   *
   * Which client sent the last message is not a routing decision. Thin clients come and go, and a
   * conversation that moved its browser to whoever spoke last would leave its tabs on the machine
   * it left behind. Other machines' browsers are reached by naming them through `device_tool`,
   * which is likewise the only door when this process has no browser at all.
   */
  getBrowserPaneManagerForSession(_sid: string): IBrowserPaneManager | null {
    return this.browserPaneManager
  }

  /**
   * Called by the transport bootstrap on `onClientConnected`.
   *
   * A record exists for a machine that connected with its **own one-to-one device token**. The
   * server token is the hub's own credential — a window, or a client that was handed the master
   * token — and never makes a device row, no matter which machine it comes from.
   *
   * The record is written even when the device declares no tools: this machine may have turned
   * device use off, which is shown on the hub as "not authorized" rather than hiding the device.
   * This is the only place a record is created; listing devices never writes one, so deleting a
   * device is final even while the machine is still linked.
   */
  onClientConnected(clientId: string): void {
    const client = this.rpcServer?.getConnectedClients?.()
      .find((candidate) => candidate.clientId === clientId)
    if (!client || this.isLocalClient(clientId)) return
    if (client.tokenKind !== 'device') return
    if (!client.deviceId?.trim()) return
    this.deviceRegistry.ensure({
      deviceId: client.deviceId,
      name: client.name,
      platform: client.platform,
      version: client.version,
    })
  }

  /**
   * Called by the transport bootstrap on `onClientDisconnected`. Drops the bridges held by
   * `clientId` so the next `device_tool` call re-resolves the device (and says it is offline)
   * rather than holding a socket-shaped memory of it.
   */
  onClientDisconnected(clientId: string): void {
    for (const key of [...this.remoteDeviceBpms.keys()]) {
      if (key.endsWith(`::${clientId}`)) this.remoteDeviceBpms.delete(key)
    }
  }

  /** Whether `clientId` is one of this server's own windows rather than another machine. */
  private isLocalClient(clientId: string): boolean {
    return this.rpcServer?.isLocalClient?.(clientId) ?? false
  }

  // ---------------------------------------------------------------------------
  // Devices — the machine-named door `device_tool` reaches through
  // ---------------------------------------------------------------------------

  /**
   * Every device this hub keeps a record for, online or offline, with the connections backing it
   * right now.
   *
   * A row is a **record saved when a machine connected with its own device token**, not a picture
   * of whatever connections happen to exist: the registry keeps it after the machine goes away,
   * and deleting it is what stops the hub from using that machine. Records are written only in
   * {@link onClientConnected}, never while listing. A link that used the server token, and a
   * deleted device, stay out of the list; a device that turned its own authorization off stays in
   * it with `deviceAllows: false`. Which install a machine is plays no part in it.
   *
   * A machine can hold several connections (an app-level link, a window, a reconnect mid-flight);
   * they are one device because they share a device id. Which connection answers a call is decided
   * in {@link resolveDevice}.
   *
   * Being connected is not the same as being usable: `deviceAllows` (the device-side switch)
   * must be on, and only then is `available` true.
   */
  private deviceEntries(workspaceId?: string): Array<{
    info: DeviceToolInfo
    offered: DeviceToolInfo['offered']
    clients: Array<{ clientId: string; workspaceId: string | null }>
  }> {
    const clients = this.rpcServer?.getConnectedClients?.() ?? []
    const entries = new Map<string, {
      info: DeviceToolInfo
      offered: DeviceToolInfo['offered']
      clients: Array<{ clientId: string; workspaceId: string | null }>
    }>()

    for (const client of clients) {
      if (this.isLocalClient(client.clientId)) continue
      // A browser tab has no stable device identity. It is a view of the hub, not a machine the
      // agent can drive, so it must not create an ephemeral device row.
      if (!client.deviceId?.trim()) continue

      const id = client.deviceId
      // What a link declares decides which tools exist; the folder authorization is what makes a
      // connection declare them at all.
      const offered = {
        shell: client.capabilities.includes(CLIENT_DEVICE_EXEC),
        files: client.capabilities.includes(CLIENT_DEVICE_FS),
        browser: client.capabilities.includes(CLIENT_BROWSER_INVOKE),
        // Served by the remote bridge only: a device that offers its desktop, not this process's.
        computer: client.capabilities.includes(CLIENT_COMPUTER_INVOKE),
      }
      const allows = offered.shell || offered.files || offered.browser || offered.computer
      // Rows are saved records, not a picture of the connections. A connection only annotates the
      // record written when that machine connected as a device; a read must never create or
      // resurrect one, so deleting a device stays deleted even while it is still linked.
      const record = this.deviceRegistry.get(id)
      if (!record) continue

      const existing = entries.get(id)
      const roots = this.deviceRoots(client)
      // Only the listing that a session asked for can name a default: it is per (hub, workspace).
      const defaultRoot = workspaceId ? this.deviceDefaultRoot(client, workspaceId) : undefined
      if (existing) {
        existing.offered.shell ||= offered.shell
        existing.offered.files ||= offered.files
        existing.offered.browser ||= offered.browser
        existing.offered.computer ||= offered.computer
        existing.info.deviceAllows ||= allows
        if (defaultRoot && !existing.info.defaultRoot) existing.info.defaultRoot = defaultRoot
        for (const root of roots) {
          if (!existing.info.allowedRoots.includes(root)) existing.info.allowedRoots.push(root)
        }
        existing.clients.push({ clientId: client.clientId, workspaceId: client.workspaceId })
        continue
      }

      entries.set(id, {
        info: {
          id,
          // A record exists only for machines that lend something; a window-only machine is
          // described by the connection itself and keeps no history on this hub.
          name: record.name,
          ...(record.alias ? { alias: record.alias } : {}),
          platform: record.platform,
          version: record.version,
          allowedRoots: roots,
          ...(defaultRoot ? { defaultRoot } : {}),
          online: true,
          deviceAllows: allows,
          available: false,
          lastSeenAt: record.lastSeenAt,
          offered,
          capabilities: { shell: false, files: false, browser: false, computer: false },
        },
        offered,
        clients: [{ clientId: client.clientId, workspaceId: client.workspaceId }],
      })
    }

    // Records that outlived their connection. They stay visible (and switchable) while offline.
    for (const record of this.deviceRegistry.list()) {
      if (entries.has(record.deviceId)) continue
      entries.set(record.deviceId, {
        info: {
          id: record.deviceId,
          name: record.name,
          ...(record.alias ? { alias: record.alias } : {}),
          platform: record.platform,
          version: record.version,
          allowedRoots: [],
          online: false,
          deviceAllows: false,
          available: false,
          lastSeenAt: record.lastSeenAt,
          offered: { shell: false, files: false, browser: false, computer: false },
          capabilities: { shell: false, files: false, browser: false, computer: false },
        },
        offered: { shell: false, files: false, browser: false, computer: false },
        clients: [],
      })
    }

    const result = [...entries.values()]
    for (const entry of result) {
      entry.info.available = entry.info.online && entry.info.deviceAllows
      entry.info.capabilities = entry.info.available
        ? { ...entry.offered }
        : { shell: false, files: false, browser: false, computer: false }
    }
    // With a workspace in hand, describe the connection a call from it will actually use. Roots
    // are authorized per connection, so the union across workspaces can list a folder this call
    // cannot touch (`resolveDevice` prefers the same connection).
    if (workspaceId) {
      const byClientId = new Map(clients.map((client) => [client.clientId, client]))
      for (const entry of result) {
        const preferred = [...entry.clients].sort((a, b) =>
          this.connectionRank(a.workspaceId, workspaceId) - this.connectionRank(b.workspaceId, workspaceId))[0]
        const client = preferred ? byClientId.get(preferred.clientId) : undefined
        if (!client) continue
        entry.info.allowedRoots = this.deviceRoots(client)
        const defaultRoot = this.deviceDefaultRoot(client, workspaceId)
        if (defaultRoot) entry.info.defaultRoot = defaultRoot
        else delete entry.info.defaultRoot
      }
    }
    return result.sort((a, b) =>
      Number(b.info.online) - Number(a.info.online)
      || (b.info.lastSeenAt ?? 0) - (a.info.lastSeenAt ?? 0)
      || a.info.name.localeCompare(b.info.name))
  }

  /**
   * Every device the hub knows, online or offline — what Server settings lists. This is wider
   * than the agent's list: a connected device that has not been enabled here is still a row.
   */
  getConnectedDevices(): DeviceToolInfo[] {
    return this.deviceEntries().map((entry) => entry.info)
  }

  /**
   * Devices `device_tool` may name right now: connected, allowed by the device, and enabled on
   * this server. The tool itself is offered whenever this hub has a paired device (even an
   * offline one); `{"tool":"devices"}` narrows that to the ones usable now.
   *
   * Roots are the connection's own authorization list. The device's per-hub working directory is
   * where an omitted `cwd` starts; it is always usable, so it is listed separately as `default`
   * rather than mixed into the granted roots.
   */
  getAgentDevices(workspaceId?: string): DeviceToolInfo[] {
    return this.deviceEntries(workspaceId).filter((entry) => entry.info.available).map((entry) => entry.info)
  }

  /**
   * Whether this hub has ever paired a device, online or offline — the gate for offering
   * `device_tool` at all. A hub that has never paired a machine does not pay for the tool's brief
   * and schema on every request. Deliberately not "is a device connected now": pairing is the
   * durable fact, and a sleeping device must not make the door appear and disappear.
   */
  hasPairedDevices(): boolean {
    return this.deviceRegistry.list().length > 0
  }

  /** Set the person's own name for a device, or clear it with `null`. */
  setDeviceAlias(deviceId: string, alias: string | null): DeviceToolInfo {
    const record = this.deviceRegistry.setAlias(deviceId, alias)
    if (!record) throw new Error(`Unknown device: ${deviceId}`)
    const entry = this.deviceEntries().find((candidate) => candidate.info.id === deviceId)
    if (!entry) throw new Error(`Unknown device: ${deviceId}`)
    return entry.info
  }

  /**
   * Remove a device record. Works whether or not the device is connected — the caller decides what
   * to do about the live connection (the RPC handler drops it and any bound slot).
   */
  forgetDevice(deviceId: string): void {
    const entry = this.deviceEntries().find((candidate) => candidate.info.id === deviceId)
    if (!entry) throw new Error(`Unknown device: ${deviceId}`)
    this.deviceRegistry.forget(deviceId)
  }

  /**
   * The folders one connection authorized for this hub.
   *
   * `device_tool` is path-based and independent of the hub's workspaces: the device advertises the
   * folders the person saved for this server, and that list is the whole authorization surface.
   * The device also keeps a per-(hub, workspace) working directory for calls that omit `cwd`, but
   * that is a default location rather than a granted root, so it is not reported here.
   */
  private deviceRoots(client: ConnectedClientInfo): string[] {
    return [...new Set(client.allowedRoots)]
  }

  /**
   * Where a call that omits `cwd` lands: `<hubRootBase>/<this hub's device id>/<workspace id>`.
   *
   * This directory is a fixed authorization — always usable, created on first use — but it is a
   * default location rather than one of the connection's granted folders, so `device_tool` lists it
   * separately as `default`.
   */
  private deviceDefaultRoot(client: ConnectedClientInfo, workspaceId: string): string | undefined {
    const base = client.hubRootBase?.trim()
    if (!base || !workspaceId.trim()) return undefined
    // The base came from the device, so its separators are the device's — not this server's.
    const joinPath = client.platform === 'win32' ? win32.join : posix.join
    return joinPath(base, getDeviceId(), workspaceId)
  }

  /**
   * A device by id, then by the person's alias, then by display name, and the connection that can
   * serve `capability`.
   *
   * A name that fits two machines is refused rather than guessed — the whole point of naming a
   * device is that the answer does not drift.
   */
  private resolveDevice(
    ref: string,
    capability: 'shell' | 'files' | 'browser' | 'computer',
    workspaceId?: string,
  ): { info: DeviceToolInfo; clientId: string } {
    const wanted = ref.trim()
    const entries = this.deviceEntries()
    if (entries.length === 0) {
      throw new Error('No devices have connected to this hub. This machine\'s own tools need no device.')
    }

    const named = entries.filter(
      (entry) => entry.info.id === wanted
        || entry.info.name.toLowerCase() === wanted.toLowerCase()
        || entry.info.alias?.toLowerCase() === wanted.toLowerCase(),
    )
    if (named.length === 0) {
      // Every known device, with the state that stops it — a name that no longer works is usually
      // a sleeping machine or the device-side switch, not a typo, and the answer should say which.
      const known = entries.map((entry) => {
        const state = entry.info.available ? 'available' : entry.info.online ? 'not allowed' : 'offline'
        return `${entry.info.alias ?? entry.info.name} (${entry.info.id}) — ${state}`
      }).join('; ')
      throw new Error(`No device "${ref}". Known devices: ${known}.`)
    }
    if (named.length > 1) {
      const known = named.map((entry) => entry.info.id).join(', ')
      throw new Error(`"${ref}" names more than one device (${known}); use the id.`)
    }

    const entry = named[0]!
    const name = entry.info.name
    if (!entry.info.online) {
      throw new Error(`Device "${name}" is offline.`)
    }
    if (!entry.info.offered[capability]) {
      throw new Error(`Device "${name}" does not offer ${capability} access.`)
    }

    // A device's capability is the union of its connections', but a call has to go to one that
    // has it. Prefer **this workspace's** connection: the folder list `devices` shows is read from
    // that same connection, and paths are authorized per connection — routing to another
    // workspace's connection would make a listed root fail. A workspace-free connection (the
    // process-level device link, which outlives windows) is next, then any other window.
    const servers = entry.clients
      .filter((client) => this.clientHasCapability(client.clientId, capability))
      .sort((a, b) =>
        this.connectionRank(a.workspaceId, workspaceId) - this.connectionRank(b.workspaceId, workspaceId))
    const server = servers[0]
    if (!server) {
      throw new Error(`Device "${name}" is connected but cannot serve ${capability} right now.`)
    }
    return { info: entry.info, clientId: server.clientId }
  }

  /** Which connection to use when one device has several: this workspace, then workspace-free, then others. */
  private connectionRank(connectionWorkspaceId: string | null, callerWorkspaceId?: string): number {
    if (callerWorkspaceId && connectionWorkspaceId === callerWorkspaceId) return 0
    if (connectionWorkspaceId === null) return 1
    return 2
  }

  private clientHasCapability(clientId: string, capability: 'shell' | 'files' | 'browser' | 'computer'): boolean {
    const channel = capability === 'shell'
      ? CLIENT_DEVICE_EXEC
      : capability === 'files' ? CLIENT_DEVICE_FS
        : capability === 'browser' ? CLIENT_BROWSER_INVOKE : CLIENT_COMPUTER_INVOKE
    return this.rpcServer?.hasClientCapability(clientId, channel) ?? false
  }

  /**
   * The browser of one **named** device, for `device_tool`'s nested `browser`.
   *
   * The answer is a bridge pinned to that client, and there is no substitute when it has no
   * browser.
   */
  private browserPaneManagerForClient(sid: string, clientId: string): IBrowserPaneManager {
    if (!this.rpcServer) throw new Error('No browser is reachable from this server.')

    const key = `${sid}::${clientId}`
    const cached = this.remoteDeviceBpms.get(key)
    if (cached) return cached

    const session = this.sessions.get(sid)
    const bridge = new RemoteBrowserPaneManager({
      sessionId: sid,
      workspaceId: session?.workspace.id ?? '',
      rpcServer: this.rpcServer,
      getHostClient: () => clientId,
      // Read per call: a session can be bound to a task after it exists, and its tabs follow it.
      getWork: () => {
        const live = this.sessions.get(sid)
        return live ? workOfSession(live) : null
      },
      getProfileId: () => this.getBrowserProfileForSession(sid),
    })
    this.remoteDeviceBpms.set(key, bridge)
    return bridge
  }

  /**
   * Back `device_tool` for one conversation. Two surfaces, deliberately separate:
   *
   * - `list()` — **meta**: which devices exist.
   * - `exec` / `fs` / `getBrowserFns` — **proxy**: each requires a device, resolves it through
   *   {@link resolveDevice}, and sends the call to that device's connection.
   *
   * Nothing here reads the conversation's own browser ({@link getBrowserPaneManagerForSession}),
   * which is this process's. A proxy names its machine, and when that machine cannot answer the
   * call it fails rather than sliding to another one.
   */
  private createDeviceToolFns(
    workspaceId: string,
    getBrowserFnsForDevice: (clientId: string) => BrowserPaneFns,
  ): DeviceToolFns {
    const invoke = async <T>(clientId: string, channel: string, payload: unknown, timeoutMs: number): Promise<T> => {
      const server = this.rpcServer
      if (!server) throw new Error('Devices are not reachable from this server.')
      return (server.invokeClientWithTimeout
        ? server.invokeClientWithTimeout(clientId, channel, [payload], timeoutMs)
        : server.invokeClient(clientId, channel, payload)) as Promise<T>
    }

    /**
     * The hub and workspace that scope the call.
     *
     * `workspaceId` is **this hub's** workspace (the conversation's, not the connection's). The
     * device uses the pair only to keep one scratch root per (hub, workspace) apart,
     * so two workspaces never share a scratch directory. It is not path authorization — that is
     * the folder list saved on the connection.
     */
    const hubContext = workspaceId
      ? { hubDeviceId: getDeviceId(), workspaceId }
      : {}

    return {
      list: async () => this.getAgentDevices(workspaceId),
      exec: async (device: string, args: DeviceExecArgs) => {
        const { clientId } = this.resolveDevice(device, 'shell', workspaceId)
        const timeoutMs = Math.min(Math.max(args.timeoutMs ?? 60_000, 1_000), 300_000)
        return await invoke<DeviceExecResult>(
          clientId,
          CLIENT_DEVICE_EXEC,
          // Hub context last: a nested arg can never name another hub or workspace.
          { v: 1, ...args, ...hubContext, timeoutMs },
          // The device answers when the command ends, so the reply deadline follows the command's
          // own bound — otherwise the hub gives up while the device keeps running it.
          timeoutMs + 15_000,
        )
      },
      fs: async (device: string, args: DeviceFsArgs) => {
        const { clientId } = this.resolveDevice(device, 'files', workspaceId)
        const req: DeviceFsRequest = { v: 1, ...args, ...hubContext }
        return await invoke<DeviceFsResult>(clientId, CLIENT_DEVICE_FS, req, 60_000)
      },
      getBrowserFns: async (device: string) => {
        // Resolved to a connection first: a device that is offline, or that does not allow browser
        // work, is an error here — never a reason to use this conversation's own browser instead.
        const { clientId, info } = this.resolveDevice(device, 'browser', workspaceId)
        return { fns: getBrowserFnsForDevice(clientId), platform: info.platform }
      },
      getComputerFns: async (device: string) => {
        // The remote bridge, and nothing else: this process's own desktop is `computer_tool`.
        const { clientId } = this.resolveDevice(device, 'computer', workspaceId)
        return this.remoteComputerPanes.get(clientId)
          ?? this.cacheRemoteComputerPane(clientId)
      },
    }
  }

  /** Returns a strictly increasing timestamp (ms). When Date.now() collides with
   *  the previous value, increments by 1 to preserve event ordering. */
  private monotonic(): number {
    const now = Date.now()
    this.lastTimestamp = now > this.lastTimestamp ? now : this.lastTimestamp + 1
    return this.lastTimestamp
  }

  private getAdminRememberKey(sessionId: string, commandHash: string): string {
    return `${sessionId}:${commandHash}`
  }

  private hasActiveAdminRememberApproval(sessionId: string, commandHash: string): boolean {
    const key = this.getAdminRememberKey(sessionId, commandHash)
    const entry = this.adminRememberApprovals.get(key)
    if (!entry) {
      return false
    }

    if (Date.now() > entry.expiresAt) {
      this.adminRememberApprovals.delete(key)
      this.privilegedExecutionBroker.auditEvent('privileged_remember_window_expired', {
        sessionId,
        commandHash,
        sourceRequestId: entry.sourceRequestId,
        expiresAt: entry.expiresAt,
      })
      return false
    }

    return true
  }

  private storeAdminRememberApproval(sessionId: string, commandHash: string, sourceRequestId: string, rememberForMinutes: number): void {
    const boundedMinutes = Math.min(Math.max(Math.floor(rememberForMinutes), 1), MAX_ADMIN_REMEMBER_MINUTES)
    const now = Date.now()
    const expiresAt = now + boundedMinutes * 60 * 1000

    this.adminRememberApprovals.set(this.getAdminRememberKey(sessionId, commandHash), {
      createdAt: now,
      expiresAt,
      sourceRequestId,
    })

    this.privilegedExecutionBroker.auditEvent('privileged_remember_window_stored', {
      sessionId,
      commandHash,
      sourceRequestId,
      rememberForMinutes: boundedMinutes,
      createdAt: now,
      expiresAt,
    })
  }

  private clearAdminRememberApprovalsForSession(sessionId: string): void {
    const prefix = `${sessionId}:`
    for (const key of this.adminRememberApprovals.keys()) {
      if (key.startsWith(prefix)) {
        this.adminRememberApprovals.delete(key)
      }
    }
  }

  private clearPendingPermissionRequestsForSession(sessionId: string): void {
    for (const [requestId, metadata] of this.pendingPermissionRequests.entries()) {
      if (metadata.sessionId === sessionId) {
        this.pendingPermissionRequests.delete(requestId)
      }
    }
  }

  /**
   * Apply external session header metadata to in-memory state and emit UI events.
   * Returns true if any in-memory metadata field changed.
   */
  private applyExternalSessionMetadata(managed: ManagedSession, header: SessionHeader): boolean {
    const sessionId = managed.id
    let changed = false

    // Labels
    const oldLabels = JSON.stringify(managed.labels ?? [])
    const newLabels = JSON.stringify(header.labels ?? [])
    if (oldLabels !== newLabels) {
      managed.labels = header.labels
      this.sendEvent({ type: 'labels_changed', sessionId, labels: header.labels ?? [] }, managed.workspace.id)
      changed = true
    }

    // Flagged
    if ((managed.isFlagged ?? false) !== (header.isFlagged ?? false)) {
      managed.isFlagged = header.isFlagged ?? false
      this.sendEvent(
        { type: header.isFlagged ? 'session_flagged' : 'session_unflagged', sessionId },
        managed.workspace.id
      )
      changed = true
    }

    // Session status
    if (managed.sessionStatus !== header.sessionStatus) {
      managed.sessionStatus = header.sessionStatus
      this.sendEvent({ type: 'session_status_changed', sessionId, sessionStatus: header.sessionStatus ?? '' }, managed.workspace.id)
      changed = true
    }

    // Name
    if (managed.name !== header.name) {
      managed.name = header.name
      this.sendEvent({ type: 'name_changed', sessionId, name: header.name }, managed.workspace.id)
      changed = true
    }

    // Project binding (no dedicated event today — handled via metaChanged broadcast)
    if (managed.projectId !== header.projectId) {
      managed.projectId = header.projectId
      changed = true
    }

    // Mode — reconciled in without a dedicated event.
    if (managed.mode !== header.mode) {
      managed.mode = header.mode
      changed = true
    }

    // Kanban column (mutable via drag; reconcile external/multi-window changes)
    if (managed.kanbanColumn !== header.kanbanColumn) {
      managed.kanbanColumn = header.kanbanColumn
      changed = true
    }

    if (changed) {
      sessionLog.info(`External metadata change detected for session ${sessionId}`)

      if (this.persistStates.has(sessionId)) {
        // A snapshot pass is running and took its snapshot before this change; cancel the stale
        // queued write and let the full path rebuild one from memory. The transcript cache is
        // warm here (a pass only exists once messages were loaded), so this is cheap.
        sessionPersistenceQueue.cancel(sessionId)
        this.persistSession(managed)
      } else {
        // The external writer already put these fields on disk; do not rebuild the snapshot
        // (which would hydrate and re-mask a cold transcript) just to write them again. Only a
        // debounced local write that was taken before the change needs the new header.
        sessionPersistenceQueue.mergePendingHeader(sessionId, {
          labels: managed.labels,
          isFlagged: managed.isFlagged,
          sessionStatus: managed.sessionStatus,
          name: managed.name,
          projectId: managed.projectId,
          mode: managed.mode,
          kanbanColumn: managed.kanbanColumn,
        })
      }
    }

    return changed
  }

  /**
   * Set up ConfigWatcher for a workspace to broadcast live updates
   * (sources added/removed, guide.md changes, etc.)
   * Called eagerly at boot for all workspaces (automations/scheduler) and
   * on client connect (GET_WORKSPACE / SWITCH_WORKSPACE).
   * Idempotent — returns immediately if already watching.
   * workspaceId must be the global config ID (what the renderer knows).
   */
  setupConfigWatcher(workspaceRootPath: string, workspaceId: string): void {
    // Check if already watching this workspace
    if (this.configWatchers.has(workspaceRootPath)) {
      return // Already watching this workspace
    }

    sessionLog.info(`Setting up ConfigWatcher for workspace: ${workspaceId} (${workspaceRootPath})`)

    const callbacks: ConfigWatcherCallbacks = {
      onSourcesListChange: async (sources: LoadedSource[]) => {
        sessionLog.info(`Sources list changed in ${workspaceRootPath} (${sources.length} sources)`)
        this.broadcastSourcesChanged(workspaceId, sources)
        await this.reloadSourcesForWorkspace(workspaceRootPath)
      },
      onSourceChange: async (slug: string, source: LoadedSource | null) => {
        sessionLog.info(`Source '${slug}' changed:`, source ? 'updated' : 'deleted')
        const sources = loadWorkspaceSources(workspaceRootPath)
        this.broadcastSourcesChanged(workspaceId, sources)
        await this.reloadSourcesForWorkspace(workspaceRootPath)
      },
      onSourceGuideChange: (sourceSlug: string) => {
        sessionLog.info(`Source guide changed: ${sourceSlug}`)
        // Broadcast the updated sources list so sidebar picks up guide changes
        // Note: Guide changes don't require session source reload (no server changes)
        const sources = loadWorkspaceSources(workspaceRootPath)
        this.broadcastSourcesChanged(workspaceId, sources)
      },
      onStatusConfigChange: () => {
        sessionLog.info(`Status config changed in ${workspaceId}`)
        this.broadcastStatusesChanged(workspaceId)
      },
      onStatusIconChange: (_workspaceId: string, iconFilename: string) => {
        sessionLog.info(`Status icon changed: ${iconFilename} in ${workspaceId}`)
        this.broadcastStatusesChanged(workspaceId)
      },
      onLabelConfigChange: () => {
        sessionLog.info(`Label config changed in ${workspaceId}`)
        this.broadcastLabelsChanged(workspaceId)
        // Emit LabelConfigChange event via AutomationSystem
        const automationSystem = this.automationSystems.get(workspaceRootPath)
        if (automationSystem) {
          automationSystem.emitLabelConfigChange().catch((error) => {
            sessionLog.error(`[Automations] Failed to emit LabelConfigChange:`, error)
          })
        }
      },
      onAutomationsConfigChange: () => {
        sessionLog.info(`Automations config changed in ${workspaceId}`)
        // Reload automations config via AutomationSystem
        const automationSystem = this.automationSystems.get(workspaceRootPath)
        if (automationSystem) {
          const result = automationSystem.reloadConfig()
          if (!result.success) {
            sessionLog.error(`Failed to reload automations for workspace ${workspaceId}:`, result.errors)
          } else if (result.errors.length > 0) {
            // Loaded; only these entries were skipped (invalid) or will never fire.
            sessionLog.warn(`Reloaded ${result.automationCount} automations for workspace ${workspaceId}; some will not run:`, result.errors)
          } else {
            sessionLog.info(`Reloaded ${result.automationCount} automations for workspace ${workspaceId}`)
          }
        }
        // Notify renderer to re-read automations.json
        this.broadcastAutomationsChanged(workspaceId)
      },
      onTweaksListChange: (tweaks) => {
        // A tweak changed outside the RPC handlers (the agent's tools, or a hand edit to the
        // record or the code). Two things follow: the list designs show, and the registration the
        // next document is given — a tweak is a rule set, so a code edit is as much a change to
        // the rules as a switch is.
        sessionLog.info(`Tweaks changed in ${workspaceId} (${tweaks.length} tweaks)`)
        this.broadcastTweaksChanged(workspaceId, tweaks)
        this.installTweaks(workspaceId)
      },
      onLlmConnectionsChange: () => {
        sessionLog.info(`LLM connections changed in ${workspaceId}`)
        this.broadcastLlmConnectionsChanged()
      },
      onAppThemeChange: (theme) => {
        sessionLog.info(`App theme changed`)
        this.broadcastAppThemeChanged(theme)
      },
      onDefaultPermissionsChange: () => {
        sessionLog.info('Default permissions changed')
        this.broadcastDefaultPermissionsChanged()
      },
      onSkillsListChange: async (skills) => {
        sessionLog.info(`Skills list changed in ${workspaceRootPath} (${skills.length} skills)`)
        this.broadcastSkillsChanged(workspaceId, skills)
      },
      onSkillChange: async (slug, skill) => {
        sessionLog.info(`Skill '${slug}' changed:`, skill ? 'updated' : 'deleted')
        // Broadcast updated list to UI
        const { loadAllSkills } = await import('@craft-agent/shared/skills')
        const skills = loadAllSkills(workspaceRootPath)
        this.broadcastSkillsChanged(workspaceId, skills)
      },

      // Session metadata changes (edits to session.jsonl headers).
      // Detects changes from both internal writes (self) and external sources
      // (other instances, scripts, manual edits).
      onSessionMetadataChange: (sessionId, header) => {
        const managed = this.sessions.get(sessionId)
        if (!managed) return

        // Check if this is our own write echoing back via fs.watch().
        // Self-writes don't need in-memory sync (already up to date), but
        // still need to notify the automation system for event matching.
        const incomingSignature = getHeaderMetadataSignature(header)
        const lastWrittenSignature = sessionPersistenceQueue.getLastWrittenSignature(sessionId)
        const isSelfWrite = !!(lastWrittenSignature && incomingSignature === lastWrittenSignature)

        // For external writes: sync in-memory state + emit UI events.
        // Skip for self-writes to avoid feedback loops (especially on Windows
        // where fs.watch fires aggressively: unlink + rename = 2+ events).
        if (!isSelfWrite) {
          // Defer external metadata application when:
          // 1. Session is actively processing (agent running), OR
          // 2. Session was just written programmatically (set_session_status/labels tool)
          //    — fs.watch fires during atomic write (unlink+rename) and can read stale data
          const hasWriteGuard = managed._metadataWriteGuardUntil && Date.now() < managed._metadataWriteGuardUntil
          if (managed.isProcessing || hasWriteGuard) {
            managed.pendingExternalMetadata = header
            if (hasWriteGuard) {
              sessionLog.info(`Deferred external metadata update for session ${sessionId} (recent programmatic write)`)
            } else {
              sessionLog.info(`Deferred external metadata update for session ${sessionId} (processing active)`)
            }
          } else {
            this.applyExternalSessionMetadata(managed, header)
          }
        }

        // Always notify automation system — it does its own diffing and needs
        // to see both self-writes and external changes for event matching.
        const automationSystem = this.automationSystems.get(managed.workspace.rootPath)
        if (automationSystem) {
          automationSystem.updateSessionMetadata(sessionId, {
            permissionMode: header.permissionMode,
            labels: header.labels,
            isFlagged: header.isFlagged,
            sessionStatus: header.sessionStatus,
            sessionName: header.name,
          }).catch((error) => {
            sessionLog.error(`[Automations] Failed to update session metadata:`, error)
          })
        }
      },
    }

    const watcher = new ConfigWatcher(workspaceRootPath, callbacks)
    watcher.start()
    this.configWatchers.set(workspaceRootPath, watcher)

    // Initialize AutomationSystem for this workspace (includes scheduler, handlers, and event logging)
    if (!this.automationSystems.has(workspaceRootPath)) {
      const automationSystem = new AutomationSystem({
        workspaceRootPath,
        workspaceId,
        enableScheduler: true,
        onPromptsReady: (readyPrompts) => this.runReadyPrompts(workspaceId, workspaceRootPath, readyPrompts),
        onError: (event, error) => {
          sessionLog.error(`Automation failed for ${event}:`, error.message)
        },
      })
      this.automationSystems.set(workspaceRootPath, automationSystem)
      sessionLog.info(`Initialized AutomationSystem for workspace ${workspaceId}`)
    }
  }

  /**
   * Manually notify the ConfigWatcher of a file change.
   * Workaround for Bun's fs.watch on Linux not detecting atomic renames.
   */
  notifyConfigFileChange(workspaceRootPath: string, relativePath: string): void {
    const watcher = this.configWatchers.get(workspaceRootPath)
    watcher?.notifyFileChange(relativePath)
  }

  /**
   * Reload sources for all sessions in a workspace, skipping those currently processing.
   */
  private async reloadSourcesForWorkspace(workspaceRootPath: string): Promise<void> {
    for (const [_, managed] of this.sessions) {
      if (managed.workspace.rootPath === workspaceRootPath) {
        if (managed.isProcessing) {
          sessionLog.info(`Skipping source reload for session ${managed.id} (processing)`)
          continue
        }
        await this.reloadSessionSources(managed)
      }
    }
  }

  private broadcastSourcesChanged(workspaceId: string, sources: LoadedSource[]): void {
    if (!this.eventSink) return
    this.eventSink(RPC_CHANNELS.sources.CHANGED, { to: 'workspace', workspaceId }, workspaceId, sources)
  }

  private broadcastStatusesChanged(workspaceId: string): void {
    if (!this.eventSink) return
    sessionLog.info(`Broadcasting statuses changed for ${workspaceId}`)
    this.eventSink(RPC_CHANNELS.statuses.CHANGED, { to: 'workspace', workspaceId }, workspaceId)
  }

  private broadcastLabelsChanged(workspaceId: string): void {
    if (!this.eventSink) return
    sessionLog.info(`Broadcasting labels changed for ${workspaceId}`)
    this.eventSink(RPC_CHANNELS.labels.CHANGED, { to: 'workspace', workspaceId }, workspaceId)
  }

  private broadcastAutomationsChanged(workspaceId: string): void {
    if (!this.eventSink) return
    sessionLog.info(`Broadcasting automations changed for ${workspaceId}`)
    this.eventSink(RPC_CHANNELS.automations.CHANGED, { to: 'workspace', workspaceId }, workspaceId)
  }

  private broadcastAppThemeChanged(theme: import('@craft-agent/shared/config').ThemeOverrides | null): void {
    if (!this.eventSink) return
    sessionLog.info(`Broadcasting app theme changed`)
    this.eventSink(RPC_CHANNELS.theme.APP_CHANGED, { to: 'all' }, theme)
  }

  private broadcastLlmConnectionsChanged(): void {
    if (!this.eventSink) return
    sessionLog.info('Broadcasting LLM connections changed')
    this.eventSink(RPC_CHANNELS.llmConnections.CHANGED, { to: 'all' })
  }

  private broadcastSkillsChanged(workspaceId: string, skills: import('@craft-agent/shared/skills').LoadedSkill[]): void {
    if (!this.eventSink) return
    sessionLog.info(`Broadcasting skills changed (${skills.length} skills)`)
    this.eventSink(RPC_CHANNELS.skills.CHANGED, { to: 'workspace', workspaceId }, workspaceId, skills)
  }

  private broadcastTweaksChanged(workspaceId: string, tweaks: import('@craft-agent/shared/tweaks').TweakSummary[]): void {
    if (!this.eventSink) return
    sessionLog.info(`Broadcasting tweaks changed (${tweaks.length} tweaks)`)
    this.eventSink(RPC_CHANNELS.tweaks.CHANGED, { to: 'workspace', workspaceId }, workspaceId, tweaks)
  }

  private broadcastDefaultPermissionsChanged(): void {
    if (!this.eventSink) return
    sessionLog.info('Broadcasting default permissions changed')
    this.eventSink(RPC_CHANNELS.permissions.DEFAULTS_CHANGED, { to: 'all' }, null)
  }

  /**
   * Reload sources for a session with an active agent.
   * Called by ConfigWatcher when source files change on disk.
   * If agent is null (session hasn't sent any messages), skip - fresh build happens on next message.
   */
  private async reloadSessionSources(managed: ManagedSession): Promise<void> {
    if (!managed.agent) return  // No agent = nothing to update (fresh build on next message)

    const workspaceRootPath = managed.workspace.rootPath
    sessionLog.info(`Reloading sources for session ${managed.id}`)

    // Reload all sources from disk
    const allSources = loadAllSources(workspaceRootPath)
    managed.agent.setAllSources(allSources)

    // Rebuild MCP and API servers for session's enabled sources
    const enabledSlugs = managed.enabledSourceSlugs || []
    const enabledSources = allSources.filter(s =>
      enabledSlugs.includes(s.config.slug) && isSourceUsable(s)
    )
    // Pass session path so large API responses can be saved to session folder
    const sessionPath = getSessionStoragePath(workspaceRootPath, managed.id)
    const { mcpServers, apiServers } = await buildServersFromSources(enabledSources, sessionPath, managed.tokenRefreshManager, managed.agent?.getSummarizeCallback(), (text) => this.maskLargeResultText(managed, text))
    const intendedSlugs = enabledSources.map(s => s.config.slug)

    await managed.agent.setSourceServers(mcpServers, apiServers, intendedSlugs)

    sessionLog.info(`Sources reloaded for session ${managed.id}: ${Object.keys(mcpServers).length} MCP, ${Object.keys(apiServers).length} API`)
  }

  /**
   * Reinitialize authentication environment variables.
   * Call this after onboarding or settings changes to pick up new credentials.
   *
   * SECURITY NOTE: These env vars are propagated to the SDK subprocess via options.ts.
   * Bun's automatic .env loading is disabled in the subprocess (--env-file=/dev/null)
   * to prevent a user's project .env from injecting ANTHROPIC_API_KEY and overriding
   * OAuth auth — Claude Code prioritizes API key over OAuth token when both are set.
   * See: https://github.com/lukilabs/craft-agents-oss/issues/39
   */
  /**
   * Reinitialize authentication environment variables.
   *
   * Uses the default LLM connection to determine which credentials to set.
   *
   * @param connectionSlug - Optional connection slug to use (overrides default)
   */
  async reinitializeAuth(connectionSlug?: string): Promise<void> {
    try {
      const manager = getCredentialManager()

      // Get the connection to use (explicit parameter or default)
      const slug = connectionSlug || getDefaultLlmConnection()
      if (!slug) {
        sessionLog.warn('No LLM connection slug available for reinitializeAuth')
      }
      const connection = slug ? getLlmConnection(slug) : null

      // Restore managed auth env vars to their baseline before applying this connection.
      resetManagedAnthropicAuthEnvVars()

      if (!connection) {
        sessionLog.error(`No LLM connection found for slug: ${slug}`)
        resetSummarizationClient()
        return
      }

      sessionLog.info(`Reinitializing auth for connection: ${slug} (${connection.authType})`)

      // Resolve auth env vars via shared utility (provider-agnostic)
      const result = await resolveAuthEnvVars(connection, slug!, manager, getValidClaudeOAuthToken)

      if (!result.success) {
        sessionLog.error(`Auth resolution failed for ${slug}: ${result.warning}`)
      } else {
        // Apply resolved env vars to process.env
        for (const [key, value] of Object.entries(result.envVars)) {
          process.env[key] = value
        }
        sessionLog.info(`Auth env vars set for connection: ${slug}`)
      }

      // Reset cached summarization client so it picks up new credentials/base URL
      resetSummarizationClient()
    } catch (error) {
      sessionLog.error('Failed to reinitialize auth:', error)
      throw error
    }
  }

  async initialize(): Promise<void> {
    // Large tool results (decision model, toggle `largeResults`): the process-wide filter keeps the
    // parts the agent's intent needs instead of a summary; it no-ops while the toggle is off.
    setLargeResultFilter(buildLargeResultFilter({ log: (line) => sessionLog.info(line) }))
    // Guarded mode behaves as Ask while its risk check cannot run (decision layer or feature off).
    setGuardedModeActiveResolver(() => isDecisionFeatureActive('guardedMode'))
    // Decision calls (Jev) are outbound: the request is masked under the session's switch, and
    // each call is recorded in that session's trace. Resolving lazily keeps a settings change
    // from needing a restart, and an unknown session fails closed instead of sending unmasked.
    setDecisionEgressResolver(async (sessionId) => {
      const managed = this.sessions.get(sessionId)
      return managed ? this.decisionEgressFor(managed) : undefined
    })

    try {
      // Backfill missing `models` arrays on existing LLM connections
      migrateLegacyLlmConnectionsConfig()

      // Fix defaultLlmConnection if it points to a non-existent connection
      migrateOrphanedDefaultConnections()

      // A workspace no longer carries a server of its own: legacy remote workspaces become
      // saved connections (one per URL), and the workspace entries are dropped.
      migrateLegacyRemoteWorkspaces()

      // Migrate legacy credentials to LLM connection format (one-time migration)
      // This ensures credentials saved before LLM connections are available via the new system
      await migrateLegacyCredentials()

      // Set up authentication environment variables (critical for SDK to work)
      await this.reinitializeAuth()

      // Eagerly activate ConfigWatcher + AutomationSystem for every workspace so
      // the scheduler and event handlers start at boot — not lazily on first
      // client connect. This is critical for headless servers where no UI may
      // ever connect, yet scheduled/event-driven automations must still fire.
      const workspaces = getWorkspaces()
      for (const workspace of workspaces) {
        this.setupConfigWatcher(workspace.rootPath, workspace.id)
      }

      // Load existing sessions from disk
      this.loadSessionsFromDisk()

      // Signal that initialization is complete — IPC handlers waiting on initGate will proceed
      this.initGate.markReady()
    } catch (error) {
      this.initGate.markFailed(error)
      throw error
    }
  }

  // Load all existing sessions from disk into memory (metadata only - messages are lazy-loaded)
  private loadSessionsFromDisk(): void {
    try {
      const workspaces = getWorkspaces()
      let totalSessions = 0

      // Iterate over each workspace and load its sessions
      for (const workspace of workspaces) {
        const workspaceRootPath = workspace.rootPath
        const sessionMetadata = listStoredSessions(workspaceRootPath)

        for (const meta of sessionMetadata) {
          // Create managed session from metadata only (messages lazy-loaded on demand)
          // This dramatically reduces memory usage at startup - messages are loaded
          // when getSession() is called for a specific session
          const managed = createManagedSession(meta, workspace, {
            // The header carries the session's explicit source selection (persisted at
            // creation / by setSessionSources). Seed it now so the renderer's very first
            // session list shows the right chips — sessions without one hydrate any legacy
            // body value on message load (see hydrateMessagesForColdPersist).
            enabledSourceSlugs: meta.enabledSourceSlugs,
            // A session that predates concrete directories reads as working in its own folder.
            workingDirectory: meta.workingDirectory ?? getSessionStoragePath(workspaceRootPath, meta.id),
          })

          // Migration: clear orphaned llmConnection references (e.g., after connection was deleted)
          if (managed.llmConnection) {
            const conn = resolveSessionConnection(managed.llmConnection, undefined)
            if (!conn) {
              sessionLog.warn(`Session ${meta.id} has orphaned llmConnection "${managed.llmConnection}", clearing`)
              managed.llmConnection = undefined
              managed.connectionLocked = false
            }
          }

          // Initialize mode-manager state for restored sessions even before agent creation.
          // This keeps diagnostics/effective mode aligned with persisted session metadata.
          setPermissionMode(meta.id, managed.permissionMode ?? 'ask', { changedBy: 'restore' })
          if (managed.previousPermissionMode) {
            hydratePreviousPermissionMode(meta.id, managed.previousPermissionMode)
          }

          this.sessions.set(meta.id, managed)

          // Initialize session metadata in AutomationSystem for diffing
          const automationSystem = this.automationSystems.get(workspaceRootPath)
          if (automationSystem) {
            automationSystem.setInitialSessionMetadata(meta.id, {
              permissionMode: meta.permissionMode,
              labels: meta.labels,
              isFlagged: meta.isFlagged,
              sessionStatus: meta.sessionStatus,
              sessionName: managed.name,
            })
          }

          totalSessions++
        }
      }

      sessionLog.info(`Loaded ${totalSessions} sessions from disk (metadata only)`)
    } catch (error) {
      sessionLog.error('Failed to load sessions from disk:', error)
    }
  }

  // Suppress fs.watch metadata-revert events for the window in which our own
  // atomic write completes. See onSessionMetadataChange.
  private setMetadataWriteGuard(managed: ManagedSession): void {
    managed._metadataWriteGuardUntil = Date.now() + METADATA_WRITE_GUARD_MS
  }

  /**
   * Persist a session to disk (async, with debouncing in the persistence queue).
   *
   * Cold-session path: if messages haven't been lazy-loaded yet, hydrate them
   * synchronously from the JSONL first — otherwise the snapshot we enqueue
   * would write `messages: []` over the real messages on disk. Hydration
   * deliberately does NOT touch persistent metadata fields (name, labels,
   * sessionStatus, llmConnection, ...) because the caller may have just
   * mutated them; the in-memory mutation must win over what's on disk.
   * `loadStoredSession` is synchronous (sync fs reads), so the entire path
   * stays sync — no microtask race window between the load and the enqueue.
   */
  private persistSession(managed: ManagedSession): void {
    if (!managed.messagesLoaded) {
      this.hydrateMessagesForColdPersist(managed)
    }
    this.enqueuePersist(managed)
  }

  // Cold-persist hydration. Mirrors the messages/queue-recovery half of
  // loadMessagesFromDisk but skips the metadata field syncs. Sets
  // messagesLoaded=true so subsequent persistSession calls take the fast path.
  // Subsequent ensureMessagesLoaded calls also short-circuit, which is fine —
  // queue recovery has already run here.
  private hydrateMessagesForColdPersist(managed: ManagedSession): void {
    sessionLog.debug(`Cold-load triggered for persistSession on ${managed.id}`)
    const stored = loadStoredSession(managed.workspace.rootPath, managed.id)
    if (stored) {
      managed.messages = (stored.messages || []).map(storedToMessage)
      managed.tokenUsage = stored.tokenUsage
      managed.pendingPlanExecution = stored.pendingPlanExecution
      // Deferred-load fields (intentionally undefined after startup, see
      // loadSessionsFromDisk). Populate from disk only if not already set in
      // memory — a caller may have mutated them via setSessionSources etc.
      if (managed.enabledSourceSlugs === undefined) managed.enabledSourceSlugs = stored.enabledSourceSlugs
      if (managed.lastReadMessageId === undefined) managed.lastReadMessageId = stored.lastReadMessageId
      if (managed.hasUnread === undefined) managed.hasUnread = stored.hasUnread
      if (managed.sharedUrl === undefined) managed.sharedUrl = stored.sharedUrl
      if (managed.sharedId === undefined) managed.sharedId = stored.sharedId
      if (managed.transferredSessionSummary === undefined) managed.transferredSessionSummary = stored.transferredSessionSummary
      if (managed.transferredSessionSummaryKind === undefined) managed.transferredSessionSummaryKind = stored.transferredSessionSummaryKind
      if (managed.transferredSessionSummaryApplied === undefined) managed.transferredSessionSummaryApplied = stored.transferredSessionSummaryApplied

      // Queue recovery: find orphaned queued messages from crash/restart and re-queue them.
      const orphanedQueued = managed.messages.filter(m =>
        m.role === 'user' && m.isQueued === true
      )
      if (orphanedQueued.length > 0) {
        sessionLog.info(`Recovering ${orphanedQueued.length} queued message(s) for session ${managed.id}`)
        for (const msg of orphanedQueued) {
          managed.messageQueue.push({
            message: msg.content,
            messageId: msg.id,
            attachments: undefined,
            storedAttachments: msg.attachments,
            options: recoveryOptionsForQueuedMessage(msg),
          })
        }
        if (!managed.isProcessing && managed.messageQueue.length > 0) {
          setImmediate(() => {
            this.processNextQueuedMessage(managed.id)
          })
        }
      }
      sessionLog.debug(`Cold-hydrated ${managed.messages.length} messages for session ${managed.id}`)
    }
    managed.messagesLoaded = true
  }

  // Build the StoredSession snapshot and hand it to the persistence queue.
  // Caller must ensure `managed.messagesLoaded` is true.
  /** The snapshot that goes to disk, before masking. Pure: no I/O, no settings. */
  private buildStoredSession(managed: ManagedSession): StoredSession {
    // Filter out transient status messages (progress indicators like "Compacting...")
    // Error messages are now persisted with rich fields for diagnostics
    const persistableMessages = managed.messages.filter(m => m.role !== 'status')
    return {
      ...pickSessionFields(managed),
      workspaceRootPath: managed.workspace.rootPath,
      createdAt: managed.createdAt ?? Date.now(),
      lastUsedAt: Date.now(),
      messages: persistableMessages.map(messageToStored),
      tokenUsage: managed.tokenUsage ?? DEFAULT_TOKEN_USAGE,
    } as StoredSession
  }

  /**
   * The session's masking runtime, or `undefined` when the switch is off.
   *
   * Throws when the switch is on and the map or model cannot be opened: a save that quietly
   * wrote plaintext would defeat the switch.
   */
  private async maskingContextFor(
    managed: ManagedSession,
  ): Promise<{ settings: MaskingSettings; runtime?: MaskingRuntime }> {
    const settings = this.maskingSettingsFor(managed)
    if (!settings.enabled) return { settings }
    const runtime = await getSessionRuntime(
      getSessionStoragePath(managed.workspace.rootPath, managed.id),
      settings,
    )
    return { settings, runtime }
  }

  /**
   * What a decision call may send from this session, and where that call is recorded.
   *
   * The decision layer is outbound like any model call, so masking comes first and trace second.
   * A masking runtime that will not open makes this throw: the caller then skips the decision
   * (behave as before) instead of sending the request unmasked.
   */
  private async decisionEgressFor(managed: ManagedSession): Promise<DecisionEgressContext> {
    const { settings, runtime } = await this.maskingContextFor(managed)
    return {
      sessionId: managed.id,
      traceDir: join(getSessionStoragePath(managed.workspace.rootPath, managed.id), 'llm'),
      ...(settings.enabled && runtime
        ? {
            maskRequest: async (request: DecisionOutgoing) => {
              // State and question text both leave, so both are masked. Decision keys are
              // feature-specific (`message`, `command`, `goal`, …), so every string is a
              // detection target rather than "known values only". Background advice never
              // blocks a turn: a field that cannot be masked becomes a visible marker.
              const result = await runtime.mask(request, { onFailure: 'redact', unknownKeys: 'full' })
              return result.ok
                ? { ok: true as const, request: result.masked.payload }
                : { ok: false as const, message: result.failure.message }
            },
          }
        : {}),
    }
  }

  /**
   * Mask a bounded large-result text before a summarizer or decision model reads it.
   *
   * The caller (`handleLargeResponse`) bounds the text first; the switch being off is an
   * identity pass, so every call site can pass this unconditionally.
   */
  private async maskLargeResultText(managed: ManagedSession, text: string): Promise<string> {
    const { runtime } = await this.maskingContextFor(managed)
    if (!runtime) return text
    return String((await runtime.maskText(text)).masked)
  }

  /**
   * Mask the snapshot before it is written.
   *
   * The rule the transcript keeps: **memory and screen are plaintext, the file is not.** Masking
   * here — rather than when a message is created — is what lets the streaming reply be shown as it
   * arrives and still leaves nothing readable on disk. Only the prose fields are touched; paths
   * (`attachments[].storedPath`, `markdownPath`) are the app's own index and stay literal, or the
   * attachment would stop opening.
   *
   * Incremental: unchanged messages are reused from a per-session cache. A turn emits many saves
   * (one per tool step), and re-detecting the whole transcript each time was the dominant cost of
   * masking. The cache is guarded by the settings fingerprint, so any term/type/switch change
   * invalidates it in one step.
   */
  private async maskStoredSession(
    managed: ManagedSession,
    stored: StoredSession,
    signal?: AbortSignal,
  ): Promise<StoredSession> {
    throwIfAborted(signal)
    const { settings, runtime } = await this.maskingContextFor(managed)
    if (!runtime) return stored
    throwIfAborted(signal)

    // Text-only cache: `seal` / `pdfPageWidth` cannot change a text mask, so a picture setting
    // must not force a full transcript re-run.
    const signature = maskingTextSettingsFingerprint(settings)
    let cache = this.maskedMessageCache.get(managed.id)
    if (!cache || cache.signature !== signature) {
      cache = { signature, entries: new Map() }
      this.maskedMessageCache.set(managed.id, cache)
    }

    type MaskedFields = MaskedMessageFields
    // Length plus both ends: messages are immutable once stored, and this is O(1) per save
    // instead of hashing the whole transcript on every tool step.
    const edge = (value: string | undefined): string =>
      value === undefined ? '-' : `${value.length}:${value.slice(0, 32)}:${value.slice(-32)}`
    const fingerprintOf = (message: StoredMessage): string => {
      const input = message.toolInput === undefined ? '-' : JSON.stringify(message.toolInput)
      const names = message.attachments?.length
        ? message.attachments.map((attachment) => attachment.name ?? '').join('\u0000')
        : '-'
      return [
        message.id,
        edge(message.content),
        edge(message.toolResult),
        edge(message.toolIntent),
        edge(input),
        edge(names),
      ].join('|')
    }

    const fields: Array<MaskedFields | undefined> = new Array(stored.messages.length)
    const pending: Array<{ index: number; fingerprint: string }> = []
    stored.messages.forEach((message, index) => {
      const fingerprint = fingerprintOf(message)
      const hit = cache!.entries.get(message.id)
      if (hit && hit.fingerprint === fingerprint) {
        fields[index] = hit.fields
      } else {
        pending.push({ index, fingerprint })
      }
    })

    if (pending.length > 0) {
      const projection = pending.map(({ index }) => {
        const message = stored.messages[index]!
        return {
          content: message.content,
          toolResult: message.toolResult,
          toolIntent: message.toolIntent,
          toolInput: message.toolInput,
        }
      })
      // A field that cannot be masked — larger than the inspection bound, a structured value
      // that survived detection, or a detector that failed — is written as the visible marker
      // `⟦MASK-REFUSED⟧` in its own slot instead of refusing the whole snapshot. Refusing used
      // to drop the save: the message never reached disk, and because the cache is only filled
      // on success every later save of that session was refused the same way, so the session
      // silently stopped persisting altogether (one >200k-char tool result was enough). The
      // disk still never holds the plaintext, and the marker makes the loss visible on reload.
      const result = await runtime.mask(projection, {
        onFailure: 'redact',
        ...(signal ? { signal } : {}),
      })
      throwIfAborted(signal)
      if (!result.ok) throw result.failure
      if (result.report.failedFields.length > 0) {
        sessionLog.warn(
          `[masking] session ${managed.id}: ${result.report.failedFields.length} field(s) stored as ${MASK_REFUSED} ` +
          `(tooLarge=${result.report.tooLarge}, residual=${result.report.residual.length}, errors=${result.report.errors}): ` +
          result.report.failedFields.slice(0, 3).join(', '),
        )
      }

      // Attachment names are prose the model reads, but their paths are the app's index and must
      // stay literal — so they are masked here, field by field, not through the payload walk.
      const nameSlots: Array<{ index: number; offset: number; name: string }> = []
      for (const { index } of pending) {
        stored.messages[index]!.attachments?.forEach((attachment, offset) => {
          if (attachment.name) nameSlots.push({ index, offset, name: attachment.name })
        })
      }
      const maskedNames = nameSlots.length > 0
        ? await runtime.maskLines(
            nameSlots.map((slot) => slot.name),
            signal ? { signal } : undefined,
          )
        : []
      throwIfAborted(signal)
      const maskedNameBySlot = new Map<string, string>()
      nameSlots.forEach((slot, position) => {
        const masked = maskedNames[position]
        if (masked) maskedNameBySlot.set(`${slot.index}:${slot.offset}`, String(masked.masked))
      })

      const masked = result.masked.payload
      pending.forEach(({ index, fingerprint }, offset) => {
        const message = stored.messages[index]!
        const attachments = message.attachments?.map((attachment, attachmentIndex) => {
          const maskedName = maskedNameBySlot.get(`${index}:${attachmentIndex}`)
          return maskedName ? { ...attachment, name: maskedName } : attachment
        })
        const next = {
          ...(masked[offset] ?? { content: message.content }),
          ...(attachments ? { attachments } : {}),
        } as MaskedMessageFields
        fields[index] = next
        cache!.entries.set(message.id, { fingerprint, fields: next })
      })
    }

    // The carried summary is a header field, not a message: mask it here too, or a summary
    // created while masking was off would stay plaintext on disk after the switch is turned on.
    const summary = stored.transferredSessionSummary
      ? String((await runtime.maskText(
          stored.transferredSessionSummary,
          signal ? { signal } : undefined,
        )).masked)
      : undefined
    throwIfAborted(signal)

    return {
      ...stored,
      ...(summary !== undefined ? { transferredSessionSummary: summary } : {}),
      messages: stored.messages.map((m, i) => ({ ...m, ...(fields[i] ?? {}) })),
    }
  }

  private enqueuePersist(managed: ManagedSession): void {
    try {
      const id = managed.id
      let state = this.persistStates.get(id)
      if (!state) {
        state = { running: false, dirty: false, version: 0, doneVersion: 0, waiters: [] }
        this.persistStates.set(id, state)
      }
      // A save already queued will pick this message up on its next pass, so rapid events
      // coalesce instead of each masking the whole transcript. `version` names the state each
      // request expects on disk; a pass covers every version that existed when it took its
      // snapshot.
      state.version += 1
      state.dirty = true
      if (state.running) return
      state.running = true
      void (async () => {
        try {
          while (state!.dirty) {
            state!.dirty = false
            const passVersion = state!.version
            const snapshot = this.buildStoredSession(managed)
            try {
              const masked = await this.runMaskingWork(id, (signal) =>
                this.maskStoredSession(managed, snapshot, signal),
              )
              sessionPersistenceQueue.enqueue(masked)
              state!.doneVersion = Math.max(state!.doneVersion, passVersion)
            } catch (error) {
              if (isAbortError(error)) {
                if (this.sessions.get(id) === managed) {
                  // The masking settings changed under this pass: run it again with the new
                  // ones rather than writing an answer computed with the old settings.
                  state!.dirty = true
                  sessionLog.info(`[masking] pass for ${id} stopped (${error instanceof Error ? error.message : String(error)}); re-running with current settings`)
                } else {
                  // The session was deleted: its work is over, do not retry or write it.
                  state!.dirty = false
                  sessionLog.info(`[masking] pass for ${id} stopped: session deleted`)
                }
              } else {
                sessionLog.error(`[masking] refusing to persist session ${id}:`, error)
              }
            }
            this.releasePersistWaiters(state!)
          }
        } finally {
          state!.running = false
          this.persistStates.delete(id)
          // A refused pass must not leave flushSession callers hanging.
          this.releasePersistWaiters(state!, true)
        }
      })()
    } catch (error) {
      sessionLog.error(`Failed to queue session ${managed.id} for persistence:`, error)
    }
  }

  /** Resolve flushSession callers whose version is covered; `force` releases all of them. */
  private releasePersistWaiters(state: SessionPersistState, force = false): void {
    if (state.waiters.length === 0) return
    const waiting: SessionPersistState['waiters'] = []
    for (const waiter of state.waiters) {
      if (force || state.doneVersion >= waiter.version) waiter.resolve()
      else waiting.push(waiter)
    }
    state.waiters = waiting
  }

  /**
   * Land a metadata-only change without rebuilding or re-masking the transcript.
   *
   * The message lines in `session.jsonl` are already masked on disk (memory keeps plaintext), so
   * the full-snapshot path has to mask the whole transcript for a one-field change — and on a
   * cold session it first hydrates every message from disk. Patching just the header line leaves
   * those message lines exactly as they are: one file copy, no detection, no hydration.
   *
   * Falls back to the full snapshot path when a masking pass is already in flight for this
   * session (its snapshot was taken before this change and would otherwise race the patch), or
   * when there is no session file to patch yet.
   */
  private async persistHeaderMetadata(managed: ManagedSession, patch: Record<string, unknown>): Promise<void> {
    const normalized: Record<string, unknown> = { ...patch }
    // Same path spelling the full write stores in the header.
    for (const key of ['workingDirectory', 'sdkCwd'] as const) {
      if (typeof normalized[key] === 'string') normalized[key] = toPortablePath(normalized[key] as string)
    }

    if (!this.persistStates.has(managed.id)) {
      const ok = await sessionPersistenceQueue.patchHeader(managed.id, managed.workspace.rootPath, normalized)
      if (ok) return
    }
    this.persistSession(managed)
    await this.flushSession(managed.id)
  }

  /** Fire-and-forget variant for metadata setters that are synchronous (queued like persistSession). */
  private persistHeaderMetadataSoon(managed: ManagedSession, patch: Record<string, unknown>): void {
    void this.persistHeaderMetadata(managed, patch).catch((error) => {
      sessionLog.error(`Failed to persist session header metadata for ${managed.id}:`, error)
    })
  }

  // Flush a specific session immediately (call on session close/switch).
  // Cold-persist hydration is synchronous, so by the time we reach here the
  // queue already has an entry whenever persistSession was just called.
  async flushSession(sessionId: string): Promise<void> {
    // The masking step runs before the write is queued, so a flush that did not wait for it
    // would report "flushed" while the newest message was still unmasked in the chain.
    // Wait only for the pass that covers the state as of this call: waiting for the loop to
    // go idle let a stream of saves from a running turn keep re-dirtying it, which starved
    // sendMessage's ack past the RPC timeout while a build was streaming large outputs.
    const state = this.persistStates.get(sessionId)
    if (state && state.version > state.doneVersion) {
      await new Promise<void>((resolve) => {
        state.waiters.push({ version: state.version, resolve })
      })
    }
    await sessionPersistenceQueue.flush(sessionId)
  }

  // Flush all pending sessions (call on app quit).
  async flushAllSessions(): Promise<void> {
    await sessionPersistenceQueue.flushAll()
  }

  // ============================================
  // Unified Auth Request Helpers
  // ============================================

  /**
   * Get human-readable description for auth request
   */
  private getAuthRequestDescription(request: AuthRequest): string {
    switch (request.type) {
      case 'credential':
        return `Authentication required for ${request.sourceName}`
      case 'oauth':
        return `OAuth authentication for ${request.sourceName}`
      case 'oauth-google':
        return `Sign in with Google for ${request.sourceName}`
      case 'oauth-slack':
        return `Sign in with Slack for ${request.sourceName}`
      case 'oauth-microsoft':
        return `Sign in with Microsoft for ${request.sourceName}`
    }
  }

  /**
   * Format auth result message to send back to agent
   */
  private formatAuthResultMessage(result: AuthResult): string {
    if (result.success) {
      let msg = `Authentication completed for ${result.sourceSlug}.`
      if (result.email) msg += ` Signed in as ${result.email}.`
      if (result.workspace) msg += ` Connected to workspace: ${result.workspace}.`
      msg += ' Credentials have been saved.'
      return msg
    }
    if (result.cancelled) {
      return `Authentication cancelled for ${result.sourceSlug}.`
    }
    return `Authentication failed for ${result.sourceSlug}: ${result.error || 'Unknown error'}`
  }


  /**
   * Complete an auth request and send result back to agent
   * This updates the auth message status and sends a faked user message
   */
  async completeAuthRequest(sessionId: string, result: AuthResult): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      sessionLog.warn(`Cannot complete auth request - session ${sessionId} not found`)
      return
    }

    // Find and update the pending auth-request message
    const authMessage = managed.messages.find(m =>
      m.role === 'auth-request' &&
      m.authRequestId === result.requestId &&
      m.authStatus === 'pending'
    )

    if (authMessage) {
      authMessage.authStatus = result.success ? 'completed' :
                               result.cancelled ? 'cancelled' : 'failed'
      authMessage.authError = result.error
      authMessage.authEmail = result.email
      authMessage.authWorkspace = result.workspace
    }

    // Emit auth_completed event to update UI
    this.sendEvent({
      type: 'auth_completed',
      sessionId,
      requestId: result.requestId,
      success: result.success,
      cancelled: result.cancelled,
      error: result.error,
    }, managed.workspace.id)

    // Create faked user message with result
    const resultContent = this.formatAuthResultMessage(result)

    // Clear pending auth state
    managed.pendingAuthRequestId = undefined
    managed.pendingAuthRequest = undefined

    // Auto-enable the source in the session after successful auth
    if (result.success && result.sourceSlug) {
      const slugSet = new Set(managed.enabledSourceSlugs || [])
      if (!slugSet.has(result.sourceSlug)) {
        slugSet.add(result.sourceSlug)
        managed.enabledSourceSlugs = Array.from(slugSet)
        sessionLog.info(`Auto-enabled source ${result.sourceSlug} in session ${sessionId} after auth`)
      }

      // Clear any refresh cooldown so the source is immediately usable
      managed.tokenRefreshManager.clearCooldown(result.sourceSlug)
    }

    // Persist session with updated auth message and enabled sources
    this.persistSession(managed)

    // Send the result as a new message to resume conversation
    // Use empty arrays for attachments since this is a system-generated message
    await this.sendMessage(sessionId, resultContent, [], [], { midStreamDelivery: 'steer' })

    sessionLog.info(`Auth request completed for ${result.sourceSlug}: ${result.success ? 'success' : 'failed'}`)
  }

  /**
   * Handle credential input from the UI (for non-OAuth auth)
   * Called when user submits credentials via the inline form
   */
  async handleCredentialInput(
    sessionId: string,
    requestId: string,
    response: import('@craft-agent/shared/protocol').CredentialResponse
  ): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (!managed?.pendingAuthRequest) {
      sessionLog.warn(`Cannot handle credential input - no pending auth request for session ${sessionId}`)
      return
    }

    const request = managed.pendingAuthRequest as CredentialAuthRequest
    if (request.requestId !== requestId) {
      sessionLog.warn(`Credential request ID mismatch: expected ${request.requestId}, got ${requestId}`)
      return
    }

    if (response.cancelled) {
      await this.completeAuthRequest(sessionId, {
        requestId,
        sourceSlug: request.sourceSlug,
        success: false,
        cancelled: true,
      })
      return
    }

    try {
      // Store credentials using existing workspace ID extraction pattern
      const credManager = getCredentialManager()
      // Extract workspace ID from root path (last segment of path)
      const wsId = basename(managed.workspace.rootPath) || managed.workspace.id

      if (request.mode === 'basic') {
        // Store value as JSON string {username, password} - credential-manager.ts parses it for basic auth
        await credManager.set(
          { type: 'source_basic', workspaceId: wsId, sourceId: request.sourceSlug },
          { value: JSON.stringify({ username: response.username, password: response.password }) }
        )
      } else if (request.mode === 'bearer') {
        await credManager.set(
          { type: 'source_bearer', workspaceId: wsId, sourceId: request.sourceSlug },
          { value: response.value! }
        )
      } else if (request.mode === 'multi-header') {
        // Store multi-header credentials as JSON { "DD-API-KEY": "...", "DD-APPLICATION-KEY": "..." }.
        // A single header matching the source's headerName is stored bare so it never
        // reaches the wire as a serialized object (#1067).
        await credManager.set(
          { type: 'source_apikey', workspaceId: wsId, sourceId: request.sourceSlug },
          { value: serializeHeaderCredential(response.headers ?? {}, request.headerName) }
        )
      } else {
        // header or query - both use API key storage
        await credManager.set(
          { type: 'source_apikey', workspaceId: wsId, sourceId: request.sourceSlug },
          { value: response.value! }
        )
      }

      // Update source config to mark as authenticated
      const { markSourceAuthenticated } = await import('@craft-agent/shared/sources')
      markSourceAuthenticated(managed.workspace.rootPath, request.sourceSlug)

      // Mark source as unseen so fresh guide is injected on next message
      if (managed.agent) {
        managed.agent.markSourceUnseen(request.sourceSlug)
      }

      await this.completeAuthRequest(sessionId, {
        requestId,
        sourceSlug: request.sourceSlug,
        success: true,
      })
    } catch (error) {
      sessionLog.error(`Failed to save credentials for ${request.sourceSlug}:`, error)
      await this.completeAuthRequest(sessionId, {
        requestId,
        sourceSlug: request.sourceSlug,
        success: false,
        error: error instanceof Error ? error.message : 'Failed to save credentials',
      })
    }
  }

  getWorkspaces(): Workspace[] {
    return getWorkspaces()
  }

  getWorkspacesInfo(): WorkspaceInfo[] {
    return getWorkspaces().map(({ rootPath, createdAt, ...info }) => info)
  }

  getActiveSessionCount(workspaceId?: string): number {
    let count = 0
    for (const managed of this.sessions.values()) {
      if (workspaceId && managed.workspace.id !== workspaceId) continue
      if (managed.isProcessing) count++
    }
    return count
  }

  getWorkspaceAutomationSummary(workspaceId: string): { automationCount: number; schedulerRunning: boolean } {
    const workspace = getWorkspaceByNameOrId(workspaceId)
    if (!workspace) return { automationCount: 0, schedulerRunning: false }

    const automationSystem = this.automationSystems.get(workspace.rootPath)
    if (!automationSystem) return { automationCount: 0, schedulerRunning: false }

    const config = automationSystem.getConfig()
    let automationCount = 0
    if (config) {
      for (const matchers of Object.values(config.automations)) {
        automationCount += matchers?.length ?? 0
      }
    }

    return {
      automationCount,
      // SchedulerService is running if the system was created with enableScheduler
      schedulerRunning: !automationSystem.isDisposed(),
    }
  }

  getActiveSessionsInfo(): ActiveSessionInfo[] {
    const result: ActiveSessionInfo[] = []
    for (const managed of this.sessions.values()) {
      if (!managed.isProcessing) continue

      let status: SessionProcessingStatus = 'processing'
      if (managed.stopRequested) status = 'idle'

      result.push({
        sessionId: managed.id,
        workspaceId: managed.workspace.id,
        workspaceName: managed.workspace.name,
        title: managed.name || undefined,
        status,
        triggeredBy: managed.triggeredBy
          ? { automationName: managed.triggeredBy.automationName ?? 'Unknown', timestamp: managed.triggeredBy.timestamp ?? 0 }
          : undefined,
        createdAt: managed.lastMessageAt,
      })
    }
    return result
  }

  /**
   * Reload all sessions from disk.
   * Used after importing sessions to refresh the in-memory session list.
   */
  reloadSessions(): void {
    this.loadSessionsFromDisk()
  }

  getSessions(workspaceId?: string): Session[] {
    // Returns session metadata only - messages are NOT included to save memory
    // Use getSession(id) to load messages for a specific session
    let sessions = Array.from(this.sessions.values())

    // Filter by workspace if specified (used when switching workspaces)
    if (workspaceId) {
      sessions = sessions.filter(m => m.workspace.id === workspaceId)
    }

    return sessions
      .map(m => managedToSession(m, this.maskingOverridesFor(m)))
      .sort((a, b) => (b.lastMessageAt ?? 0) - (a.lastMessageAt ?? 0))
  }

  /**
   * Aggregate unread state across all workspaces.
   * Excludes hidden and archived sessions from counts/indicators.
   */
  getUnreadSummary(): UnreadSummary {
    const byWorkspace: Record<string, number> = {}
    const hasUnreadByWorkspace: Record<string, boolean> = {}

    for (const workspace of getWorkspaces()) {
      byWorkspace[workspace.id] = 0
      hasUnreadByWorkspace[workspace.id] = false
    }

    for (const session of this.sessions.values()) {
      if (session.hidden || session.isArchived) continue
      if (!session.hasUnread) continue

      const workspaceId = session.workspace.id
      byWorkspace[workspaceId] = (byWorkspace[workspaceId] ?? 0) + 1
      hasUnreadByWorkspace[workspaceId] = true
    }

    const totalUnreadSessions = Object.values(byWorkspace).reduce((sum, count) => sum + count, 0)

    return {
      totalUnreadSessions,
      byWorkspace,
      hasUnreadByWorkspace,
    }
  }

  /**
   * Refresh badge count from current unread state.
   * Called by renderer on mount — ensures badge is set even if the initial
   * emitUnreadSummaryChanged() fired before the renderer was ready.
   */
  refreshBadge(): void {
    const summary = this.getUnreadSummary()
    sessionRuntimeHooks.updateBadgeCount(summary.totalUnreadSessions)
  }

  /**
   * Broadcast global unread summary to all workspace windows.
   */
  private emitUnreadSummaryChanged(): void {
    const summary = this.getUnreadSummary()

    // Update badge via runtime hook — host decides whether/how to render badges
    sessionRuntimeHooks.updateBadgeCount(summary.totalUnreadSessions)

    if (!this.eventSink) return

    // Broadcast to renderers for UI updates (session list dots, etc.)
    this.eventSink(RPC_CHANNELS.sessions.UNREAD_SUMMARY_CHANGED, { to: 'all' }, summary)
  }

  /**
   * Get a single session by ID, with its messages loaded.
   * Used for lazy loading session messages when session is selected.
   * Messages are loaded from disk on first access to reduce memory usage.
   *
   * `messagePage` narrows what is **sent**, never what is kept: the managed
   * session still holds the whole history, because branching, compaction, token
   * accounting and retries all read it. It exists for conversations long enough
   * that shipping every message to a client is the expensive part.
   */
  async getSession(sessionId: string, messagePage?: MessagePageOptions): Promise<Session | null> {
    const m = this.sessions.get(sessionId)
    if (!m) return null

    // Lazy-load messages from disk if not yet loaded
    await this.ensureMessagesLoaded(m)

    const wantsPage = !!messagePage
      && (messagePage.before !== undefined || messagePage.limit !== undefined || messagePage.minQuestions !== undefined)
    if (!wantsPage) {
      return managedToSession(m, { messages: m.messages, ...this.maskingOverridesFor(m) })
    }

    const page = takeMessagePage(m.messages, messagePage)
    return managedToSession(m, {
      messages: page.messages,
      messagesTruncated: page.truncated,
      ...this.maskingOverridesFor(m),
    })
  }

  /**
   * Ensure messages are loaded for a managed session.
   * Uses promise deduplication to prevent race conditions when multiple
   * concurrent calls (e.g., rapid session switches + message send) try
   * to load messages simultaneously.
   */
  private async ensureMessagesLoaded(managed: ManagedSession): Promise<void> {
    if (managed.messagesLoaded) return

    // Deduplicate concurrent loads - return existing promise if already loading
    const existingPromise = this.messageLoadingPromises.get(managed.id)
    if (existingPromise) {
      return existingPromise
    }

    const loadPromise = this.loadMessagesFromDisk(managed)
    this.messageLoadingPromises.set(managed.id, loadPromise)

    try {
      await loadPromise
    } finally {
      this.messageLoadingPromises.delete(managed.id)
    }
  }

  /**
   * Internal: Load messages from disk storage into the managed session.
   */
  private async loadMessagesFromDisk(managed: ManagedSession): Promise<void> {
    const storedSession = loadStoredSession(managed.workspace.rootPath, managed.id)
    if (storedSession) {
      managed.messages = (storedSession.messages || []).map(storedToMessage)
      managed.tokenUsage = storedSession.tokenUsage
      managed.pendingPlanExecution = storedSession.pendingPlanExecution
      managed.lastReadMessageId = storedSession.lastReadMessageId
      managed.hasUnread = storedSession.hasUnread  // Explicit unread flag for NEW badge state machine
      managed.enabledSourceSlugs = storedSession.enabledSourceSlugs
      managed.sharedUrl = storedSession.sharedUrl
      managed.sharedId = storedSession.sharedId
      // Sync name from disk - ensures title persistence across lazy loading
      managed.name = storedSession.name
      // Restore LLM connection state - ensures correct provider on resume
      if (storedSession.llmConnection) {
        managed.llmConnection = storedSession.llmConnection
      }
      if (storedSession.connectionLocked) {
        managed.connectionLocked = storedSession.connectionLocked
      }
      // Sync transferred session summary state from disk
      managed.transferredSessionSummary = storedSession.transferredSessionSummary
      managed.transferredSessionSummaryKind = storedSession.transferredSessionSummaryKind
      managed.transferredSessionSummaryApplied = storedSession.transferredSessionSummaryApplied
      sessionLog.debug(`Lazy-loaded ${managed.messages.length} messages for session ${managed.id}`)

      // Queue recovery: find orphaned queued messages from crash/restart and re-queue them
      const orphanedQueued = managed.messages.filter(m =>
        m.role === 'user' && m.isQueued === true
      )
      if (orphanedQueued.length > 0) {
        sessionLog.info(`Recovering ${orphanedQueued.length} queued message(s) for session ${managed.id}`)
        for (const msg of orphanedQueued) {
          managed.messageQueue.push({
            message: msg.content,
            messageId: msg.id,
            attachments: undefined,  // Attachments already stored on disk
            storedAttachments: msg.attachments,
            options: recoveryOptionsForQueuedMessage(msg),
          })
        }
        // Process queue when session becomes active (will be triggered by first message or interaction)
        // Use setImmediate to avoid blocking the load and allow session state to settle
        if (!managed.isProcessing && managed.messageQueue.length > 0) {
          setImmediate(() => {
            this.processNextQueuedMessage(managed.id)
          })
        }
      }
    }
    managed.messagesLoaded = true
  }

  /**
   * Get the filesystem path to a session's folder
   */
  getSessionPath(sessionId: string): string | null {
    const managed = this.sessions.get(sessionId)
    if (!managed) return null
    return getSessionStoragePath(managed.workspace.rootPath, sessionId)
  }

  async createSession(
    workspaceId: string,
    options?: import('@craft-agent/shared/protocol').CreateSessionOptions,
    // Transport concern, deliberately NOT on the wire DTO: a created session is announced to its
    // workspace by default (see notifySessionCreated). `excludeClientId` names the caller that adds
    // the session from the return value itself — every *other* window or browser tab only learns it
    // exists from that event, so suppressing it outright left them blind until a refresh.
    internal?: { emitCreatedEvent?: boolean; excludeClientId?: string },
  ): Promise<Session> {
    const workspace = getWorkspaceByNameOrId(workspaceId)
    if (!workspace) {
      throw new Error(`Workspace ${workspaceId} not found`)
    }

    // Get new session defaults from workspace config (with global fallback)
    // Options.permissionMode overrides the workspace default (used by EditPopover for auto-execute)
    const workspaceRootPath = workspace.rootPath
    const wsConfig = loadWorkspaceConfig(workspaceRootPath)
    const globalDefaults = loadConfigDefaults()

    // Read permission mode from workspace config, fallback to global defaults
    // Callers may pass canonical names (`craft run --mode execute`); an unknown mode would
    // otherwise fall through to Explore's checks, so it is rejected.
    const requestedPermissionMode = options?.permissionMode ? parsePermissionMode(options.permissionMode) : undefined
    if (options?.permissionMode && !requestedPermissionMode) {
      throw new Error(`Invalid permission mode: ${String(options.permissionMode)}. Valid values: explore, ask, guarded, execute`)
    }
    const defaultPermissionMode = requestedPermissionMode
      ?? wsConfig?.defaults?.permissionMode
      ?? globalDefaults.workspaceDefaults.permissionMode

    // Resolve working directory from options:
    // - an absolute path: use as-is
    // - 'none' (or nothing): this conversation's own folder — never a workspace-wide default
    // - 'user_default': the default chain, which is the project's directory when it has one
    // There is deliberately no workspace-level default: the workspace is a container, not a folder.
    const choseOwnFolder = options?.workingDirectory === 'none'
    const explicitWorkingDir =
      options?.workingDirectory && options.workingDirectory !== 'none' && options.workingDirectory !== 'user_default'
        ? options.workingDirectory
        : undefined
    let resolvedWorkingDir: string | undefined = explicitWorkingDir
    let useSessionFolderAsWorkingDirectory = !explicitWorkingDir

    // Resolve thinking level with caller-first precedence, matching permissionMode above:
    //   caller override → workspace default → global default.
    // normalizeThinkingLevel() tolerates undefined/unknown inputs.
    const defaultThinkingLevel =
      normalizeThinkingLevel(options?.thinkingLevel)
      ?? normalizeThinkingLevel(wsConfig?.defaults?.thinkingLevel)
      ?? getDefaultThinkingLevel()
    // Get default model from workspace config (used when no session-specific model is set)
    const defaultModel = wsConfig?.defaults?.model
    // Get default enabled sources from workspace config
    const defaultEnabledSourceSlugs = options?.enabledSourceSlugs ?? wsConfig?.defaults?.enabledSourceSlugs

    // Resolve model tier hints ('fast' / 'default') to actual model IDs.
    // EditPopover uses tier hints instead of hardcoded Anthropic model names
    // so the right model is selected regardless of the active LLM provider.
    let resolvedModelOption = options?.model || defaultModel
    if (resolvedModelOption === 'fast' || resolvedModelOption === 'default') {
      const tierConnection = resolveSessionConnection(
        options?.llmConnection,
        wsConfig?.defaults?.defaultLlmConnection,
      )
      if (tierConnection) {
        resolvedModelOption = resolvedModelOption === 'fast'
          ? (getMiniModel(tierConnection) ?? tierConnection.defaultModel ?? defaultModel)
          : (tierConnection.defaultModel ?? defaultModel)
      } else {
        resolvedModelOption = defaultModel
      }
    }

    // Resolve backend target early for branching policy checks.
    const targetBackendContext = resolveBackendContext({
      sessionConnectionSlug: options?.llmConnection,
      workspaceDefaultConnectionSlug: wsConfig?.defaults?.defaultLlmConnection,
      managedModel: resolvedModelOption,
    })
    const targetProviderType = targetBackendContext.connection?.providerType
      ?? (targetBackendContext.provider === 'pi' ? 'pi' : 'anthropic')
    const targetPiAuthProvider = targetBackendContext.connection?.piAuthProvider

    // Resolve project binding. When a projectId is provided and the project has a
    // workingDirectory configured, inherit it (only when the caller didn't pass an
    // explicit override). This lets "+ New session in {project}" reuse the project's
    // bound directory without duplicating logic on the renderer side.
    // Subtasks inherit the parent's project when the caller didn't bind one explicitly —
    // a child of a project-bound task belongs to that project (board quick-add passes none),
    // so project-scoped filtering sees the whole task family.
    const inheritedProjectId = options?.parentSessionId
      ? this.sessions.get(options.parentSessionId)?.projectId
      : undefined
    const requestedProjectId = options?.projectId ?? inheritedProjectId
    let resolvedProjectId: string | undefined
    // A project-bound conversation with no directory chosen works in its own folder. The project
    // folder is not a default destination: generated files belong to the conversation, and the
    // project is written only when something names it (its absolute path, or a goal/spec mode).
    if (requestedProjectId) {
      const { loadProjectById } = await import('@craft-agent/shared/projects')
      const project = loadProjectById(workspaceRootPath, requestedProjectId)
      if (!project) {
        // An EXPLICIT binding to a missing project is a caller bug; an inherited one
        // (parent's project deleted since) just no-ops rather than failing the child.
        if (options?.projectId) {
          throw new Error(`Project ${options.projectId} not found in workspace ${workspaceId}`)
        }
      } else {
        resolvedProjectId = project.config.id
        // The project may configure a working directory (a repo, usually). That is an explicit
        // project choice, so it is the default for its conversations — unless the caller chose
        // a directory, or explicitly chose this conversation's own folder.
        if (!explicitWorkingDir && !choseOwnFolder && project.config.workingDirectory) {
          resolvedWorkingDir = project.config.workingDirectory
          useSessionFolderAsWorkingDirectory = false
        }
      }
    }

    // Validate branch request up-front so branch metadata is only set for valid branches.
    // This prevents creating sessions that claim to be branched but don't have copied history.
    let validatedBranch: {
      sourceSessionId: string
      sourceMessageId: string
      sourceSession: StoredSession
      branchIdx: number
      branchContextStrategy: 'sdk-fork' | 'seeded-fresh-session'
      branchFromSdkSessionId?: string
      branchFromSessionPath?: string
      branchFromSdkCwd?: string
      branchFromSdkTurnId?: string
      sourceProvider?: 'anthropic' | 'pi'
    } | undefined

    if (options?.branchFromSessionId || options?.branchFromMessageId) {
      if (!options.branchFromSessionId || !options.branchFromMessageId) {
        sessionLog.warn('Branch validation failed: missing branchFromSessionId or branchFromMessageId', {
          workspaceId,
          branchFromSessionId: options.branchFromSessionId,
          branchFromMessageId: options.branchFromMessageId,
        })
        throw new Error('Invalid branch request: both branchFromSessionId and branchFromMessageId are required')
      }

      const sourceManaged = this.sessions.get(options.branchFromSessionId)
      if (sourceManaged) {
        if (sourceManaged.workspace.rootPath !== workspaceRootPath) {
          sessionLog.warn('Branch validation failed: source session belongs to different workspace', {
            workspaceId,
            targetWorkspaceRootPath: workspaceRootPath,
            sourceWorkspaceRootPath: sourceManaged.workspace.rootPath,
            branchFromSessionId: options.branchFromSessionId,
          })
          throw new Error('Invalid branch request: source session belongs to a different workspace')
        }

        // Flush source session to disk to ensure latest message list is available for branch copy.
        this.persistSession(sourceManaged)
        await sessionPersistenceQueue.flush(sourceManaged.id)
      }

      const sourceSession = loadStoredSession(workspaceRootPath, options.branchFromSessionId)
      if (!sourceSession) {
        sessionLog.warn('Branch validation failed: source session not found on disk', {
          workspaceId,
          branchFromSessionId: options.branchFromSessionId,
        })
        throw new Error(`Invalid branch request: source session ${options.branchFromSessionId} not found`)
      }

      const sourceBackendContext = resolveBackendContext({
        sessionConnectionSlug: sourceManaged?.llmConnection || sourceSession.llmConnection,
        workspaceDefaultConnectionSlug: wsConfig?.defaults?.defaultLlmConnection,
        managedModel: sourceManaged?.model || sourceSession.model,
      })
      const sourceProviderType = sourceBackendContext.connection?.providerType
        ?? (sourceBackendContext.provider === 'pi' ? 'pi' : 'anthropic')
      const sourcePiAuthProvider = sourceBackendContext.connection?.piAuthProvider

      const providerMismatch = sourceBackendContext.provider !== targetBackendContext.provider
      const providerTypeMismatch = sourceProviderType !== targetProviderType
      const piAuthProviderMismatch =
        sourceBackendContext.provider === 'pi' && sourcePiAuthProvider !== targetPiAuthProvider

      if (providerMismatch || providerTypeMismatch || piAuthProviderMismatch) {
        sessionLog.warn('Branch validation failed: source and target providers are incompatible', {
          workspaceId,
          branchFromSessionId: options.branchFromSessionId,
          sourceProvider: sourceBackendContext.provider,
          sourceProviderType,
          sourcePiAuthProvider,
          targetProvider: targetBackendContext.provider,
          targetProviderType,
          targetPiAuthProvider,
        })
        throw new Error('Branching is only supported within the same provider/backend. Switch this panel connection and try again.')
      }

      const branchIdx = sourceSession.messages.findIndex(m => m.id === options.branchFromMessageId)
      if (branchIdx === -1) {
        sessionLog.warn('Branch validation failed: message not found in source session', {
          workspaceId,
          branchFromSessionId: options.branchFromSessionId,
          branchFromMessageId: options.branchFromMessageId,
        })
        throw new Error(`Invalid branch request: message ${options.branchFromMessageId} not found in source session`)
      }

      // New branches always use strict provider-level SDK fork semantics.
      // Seeded mode remains only for legacy sessions created before strict fork was enforced.
      const branchContextStrategy: 'sdk-fork' | 'seeded-fresh-session' = 'sdk-fork'

      const branchFromSdkSessionId = branchContextStrategy === 'sdk-fork'
        ? (sourceManaged?.sdkSessionId || sourceSession.sdkSessionId)
        : undefined
      const branchFromSessionPath = branchContextStrategy === 'sdk-fork'
        ? getSessionStoragePath(workspaceRootPath, options.branchFromSessionId)
        : undefined
      // Capture parent's sdkCwd so the child SDK subprocess can find the parent's
      // session file (stored under ~/.claude/projects/{cwd-hash}/).
      const branchFromSdkCwd = branchContextStrategy === 'sdk-fork'
        ? (sourceManaged?.sdkCwd || sourceSession.sdkCwd)
        : undefined

      // Provider-native branch anchor at branch point.
      // - Claude: assistant message UUID (resumeSessionAt), but only when anchor lineage
      //   matches the parent SDK session being resumed.
      // - Pi: session entry ID loaded from sidecar (pi-turn-anchors.json)
      const branchMessage = sourceSession.messages[branchIdx]
      let branchFromSdkTurnId: string | undefined
      if (branchContextStrategy === 'sdk-fork') {
        if (sourceBackendContext.provider === 'pi') {
          if (branchFromSessionPath) {
            branchFromSdkTurnId = await getPiTurnAnchor(branchFromSessionPath, options.branchFromMessageId)
            if (!branchFromSdkTurnId) {
              sessionLog.warn('Pi branch anchor missing: falling back to full-history fork for this branch', {
                workspaceId,
                branchFromSessionId: options.branchFromSessionId,
                branchFromMessageId: options.branchFromMessageId,
              })
            }
          }
        } else if (sourceBackendContext.provider === 'anthropic') {
          if (branchFromSessionPath && branchFromSdkSessionId) {
            const anchor = await getClaudeTurnAnchor(branchFromSessionPath, options.branchFromMessageId)
            if (!anchor) {
              sessionLog.warn('Claude branch anchor missing: falling back to full-history fork for this branch', {
                workspaceId,
                branchFromSessionId: options.branchFromSessionId,
                branchFromMessageId: options.branchFromMessageId,
              })
            } else if (!anchor.sdkMessageUuid || !isClaudeMessageUuid(anchor.sdkMessageUuid)) {
              sessionLog.warn('Claude branch anchor malformed: falling back to full-history fork for this branch', {
                workspaceId,
                branchFromSessionId: options.branchFromSessionId,
                branchFromMessageId: options.branchFromMessageId,
                anchorSdkSessionId: anchor.sdkSessionId,
              })
            } else if (anchor.sdkSessionId !== branchFromSdkSessionId) {
              sessionLog.warn('Claude branch anchor lineage mismatch: falling back to full-history fork for this branch', {
                workspaceId,
                branchFromSessionId: options.branchFromSessionId,
                branchFromMessageId: options.branchFromMessageId,
                anchorSdkSessionId: anchor.sdkSessionId,
                parentSdkSessionId: branchFromSdkSessionId,
              })
            } else {
              branchFromSdkTurnId = anchor.sdkMessageUuid
            }
          }
        } else {
          branchFromSdkTurnId = branchMessage?.turnId
        }
      }

      if (branchContextStrategy === 'sdk-fork' && !branchFromSdkSessionId) {
        sessionLog.warn('Branch validation failed: sdk-fork requires parent SDK session ID', {
          workspaceId,
          branchFromSessionId: options.branchFromSessionId,
          sourceProvider: sourceBackendContext.provider,
          targetProvider: targetBackendContext.provider,
        })
        throw new Error('Cannot create branch yet: parent session SDK context is not initialized. Send one message in the parent session and try again.')
      }

      validatedBranch = {
        sourceSessionId: options.branchFromSessionId,
        sourceMessageId: options.branchFromMessageId,
        sourceSession,
        branchIdx,
        branchContextStrategy,
        branchFromSdkSessionId,
        branchFromSessionPath,
        branchFromSdkCwd,
        branchFromSdkTurnId,
        sourceProvider: sourceBackendContext.provider,
      }

      sessionLog.info('Branch validation succeeded', {
        workspaceId,
        branchFromSessionId: validatedBranch.sourceSessionId,
        branchFromMessageId: validatedBranch.sourceMessageId,
        branchContextStrategy: validatedBranch.branchContextStrategy,
        branchFromSdkSessionId: !!validatedBranch.branchFromSdkSessionId,
        copiedMessageCount: validatedBranch.branchIdx + 1,
      })
    }

    // Use storage layer to create and persist the session
    // A branch keeps the source's masking overrides; a spawned child is handed its parent's by
    // the caller. Without this a child/fork could be born with a looser policy than its parent.
    const inheritedMasking = options?.masking
      ?? (validatedBranch
        ? (this.sessions.get(validatedBranch.sourceSessionId)?.masking ?? validatedBranch.sourceSession.masking)
        : undefined)
    const storedSession = await createStoredSession(workspaceRootPath, {
      name: options?.name,
      permissionMode: defaultPermissionMode,
      workingDirectory: resolvedWorkingDir,
      useSessionFolderAsWorkingDirectory,
      hidden: options?.hidden,
      sessionStatus: options?.sessionStatus,
      labels: options?.labels,
      isFlagged: options?.isFlagged,
      projectId: resolvedProjectId,
      mode: options?.mode,
      role: options?.role,
      // Inherited by child sessions (see `CreateSessionOptions.browserProfile`); a top-level
      // session leaves it unset so the workspace default stays dynamic.
      browserProfile: options?.browserProfile,
      androidSerial: options?.androidSerial,
      parentSessionId: options?.parentSessionId,
      taskSlug: options?.taskSlug,
      taskRunId: options?.taskRunId,
      taskNodeId: options?.taskNodeId,
      taskDraft: options?.taskDraft,
      // Persist only an EXPLICIT selection (e.g. a task's spec.sources on its subtasks).
      // The workspace-default fallback stays dynamic — freezing it into the header would
      // pin every ordinary session to the defaults as of its creation time.
      enabledSourceSlugs: options?.enabledSourceSlugs,
      masking: inheritedMasking,
    })

    // Branch: copy messages from source session up to and including the branch point
    if (validatedBranch) {
      const branchedStored = loadStoredSession(workspaceRootPath, storedSession.id)
      if (!branchedStored) {
        throw new Error(`Failed to load newly created session ${storedSession.id} for branch copy`)
      }

      const sourceMessages = validatedBranch.sourceSession.messages.slice(0, validatedBranch.branchIdx + 1)

      // Re-map embedded paths: source messages were loaded with expandSessionPath(sourceDir),
      // so they contain absolute paths to the *source* session directory. When saved to the
      // branch session, makeSessionMessagePortable uses the *branch* dir — which won't match.
      // Fix: replace source dir paths with branch dir paths so tokenization works on save.
      // Both spellings are replaced: messages keep the separator the source wrote, so a native
      // Windows path appears JSON-escaped in the line and a forward-slash one does not.
      const sourceDir = getSessionStoragePath(workspaceRootPath, validatedBranch.sourceSessionId)
      const branchDir = getSessionStoragePath(workspaceRootPath, storedSession.id)
      if (sourceDir !== branchDir) {
        const sourceEscaped = sourceDir.replaceAll('\\', '\\\\')
        const branchEscaped = branchDir.replaceAll('\\', '\\\\')
        const sourceNormalized = normalizePath(sourceDir)
        const branchNormalized = normalizePath(branchDir)
        branchedStored.messages = sourceMessages.map(m => {
          const json = JSON.stringify(m)
          const remapped = json
            .split(sourceEscaped).join(branchEscaped)
            .split(sourceNormalized).join(branchNormalized)
          return remapped === json ? m : JSON.parse(remapped) as StoredMessage
        })
      } else {
        branchedStored.messages = sourceMessages
      }

      branchedStored.branchFromMessageId = validatedBranch.sourceMessageId
      if (validatedBranch.branchContextStrategy === 'sdk-fork') {
        branchedStored.branchFromSdkSessionId = validatedBranch.branchFromSdkSessionId
        branchedStored.branchFromSessionPath = validatedBranch.branchFromSessionPath
        branchedStored.branchFromSdkCwd = validatedBranch.branchFromSdkCwd
        branchedStored.branchFromSdkTurnId = validatedBranch.branchFromSdkTurnId
      } else {
        delete branchedStored.branchFromSdkSessionId
        delete branchedStored.branchFromSessionPath
        delete branchedStored.branchFromSdkCwd
        delete branchedStored.branchFromSdkTurnId
      }
      await saveStoredSession(branchedStored)

      // Propagate the Pi turn-anchor sidecar into the branch so a downstream
      // branch can still resolve anchors for messages copied here from the
      // source. Without this step, branch-of-branch silently falls back to
      // full-history fork — see craft-agents-oss#782.
      if (
        validatedBranch.branchContextStrategy === 'sdk-fork' &&
        validatedBranch.sourceProvider === 'pi'
      ) {
        try {
          await copyPiTurnAnchorsForBranch(
            sourceDir,
            branchDir,
            branchedStored.messages.map((m) => m.id),
          )
        } catch (err) {
          sessionLog.warn('Failed to copy Pi turn-anchors sidecar to branch', {
            err,
            sourceSessionId: validatedBranch.sourceSessionId,
            branchSessionId: storedSession.id,
          })
        }
      }
    }

    // Resolve connection/provider/auth/model using the provider-agnostic backend resolver.
    // Reuse precomputed target context so branch validation and session construction share the same target identity.
    const resolvedContext = targetBackendContext
    const resolvedModel = resolvedContext.resolvedModel

    // Log mini agent session creation
    if (options?.systemPromptPreset === 'mini' || options?.model) {
      sessionLog.info(`🤖 Creating mini agent session: model=${resolvedModel}, systemPromptPreset=${options?.systemPromptPreset}`)
    }

    const isBranch = !!validatedBranch

    const managed = createManagedSession(storedSession, workspace, {
      permissionMode: defaultPermissionMode,
      model: resolvedModel,
      llmConnection: options?.llmConnection,
      thinkingLevel: defaultThinkingLevel,
      systemPromptPreset: options?.systemPromptPreset,
      enabledSourceSlugs: defaultEnabledSourceSlugs,
      branchFromMessageId: validatedBranch?.sourceMessageId,
      branchContextStrategy: validatedBranch?.branchContextStrategy,
      branchFromSdkSessionId: validatedBranch?.branchFromSdkSessionId,
      branchFromSessionPath: validatedBranch?.branchFromSessionPath,
      branchFromSdkCwd: validatedBranch?.branchFromSdkCwd,
      branchFromSdkTurnId: validatedBranch?.branchFromSdkTurnId,
      branchSeedApplied: validatedBranch ? validatedBranch.branchContextStrategy === 'sdk-fork' : undefined,
      messagesLoaded: !isBranch,  // Branched sessions: lazy-load messages from JSONL
    })
    if (options?.unattended) managed.unattended = true
    if (options?.toolsDisabled) managed.toolsDisabled = true

    // Eagerly load messages for branched sessions so the renderer gets the full
    // conversation immediately (needed for scroll-to-bottom on panel open)
    if (isBranch) {
      await this.ensureMessagesLoaded(managed)

      const requiresBranchPreflight = managed.branchContextStrategy === 'sdk-fork'
      if (requiresBranchPreflight) {
        // Enforce branch correctness at creation time.
        // A branch is only valid if backend context can be established now,
        // not deferred to the first user message.
        try {
          await this.getOrCreateAgent(managed)
          await managed.agent!.ensureBranchReady()
        } catch (error) {
          sessionLog.warn('Branch creation failed during backend preflight handshake', {
            workspaceId,
            sessionId: storedSession.id,
            branchFromSessionId: validatedBranch?.sourceSessionId,
            branchFromMessageId: validatedBranch?.sourceMessageId,
            branchContextStrategy: managed.branchContextStrategy,
            error: error instanceof Error ? error.message : String(error),
          })

          await rollbackFailedBranchCreation({
            managed,
            workspaceRootPath,
            sessionId: storedSession.id,
            deleteFromRuntimeSessions: (id) => {
              const m = this.sessions.get(id)
              if (m?.autoRetryTimer) {
                clearTimeout(m.autoRetryTimer)
                m.autoRetryTimer = undefined
              }
              if (m) m.autoRetryPending = undefined
              this.sessions.delete(id)
            },
            deleteStoredSession,
          })

          throw new Error(
            `Could not create branch: ${error instanceof Error ? error.message : String(error)}`
          )
        }
      }
    }

    // Initialize mode-manager state immediately to avoid UI/enforcement races
    // before the agent instance is lazily created.
    setPermissionMode(storedSession.id, managed.permissionMode ?? 'ask', { changedBy: 'restore' })
    if (managed.previousPermissionMode) {
      hydratePreviousPermissionMode(storedSession.id, managed.previousPermissionMode)
    }

    this.sessions.set(storedSession.id, managed)

    // Initialize session metadata in AutomationSystem for diffing
    const automationSystem = this.automationSystems.get(workspaceRootPath)
    if (automationSystem) {
      automationSystem.setInitialSessionMetadata(storedSession.id, {
        permissionMode: storedSession.permissionMode,
        labels: storedSession.labels,
        isFlagged: storedSession.isFlagged,
        sessionStatus: storedSession.sessionStatus,
        sessionName: managed.name,
      })
    }

    // Reserved "Task" label: task flows opt in so the tile (and its subtasks, which inherit the
    // parent's number) are filterable as tasks from the moment they exist. Applied before the
    // created-event so the renderer hydrates the label with the rest of the metadata. Fail-soft:
    // a label problem must never abort session creation.
    if (options?.applyTaskLabel) {
      try {
        await this.applyTaskLabel(storedSession.id, { parentSessionId: options?.parentSessionId })
      } catch (error) {
        sessionLog.warn('Failed to apply Task label to new session', {
          sessionId: storedSession.id,
          error: error instanceof Error ? error.message : String(error),
        })
      }
    }

    // Announce by default so the renderer hydrates full metadata (name, parentSessionId, …)
    // instead of fabricating a titleless "New Chat" from the first streamed event. Emitted at
    // the very end so a thrown branch-preflight failure above never announces an orphan.
    if (internal?.emitCreatedEvent !== false) {
      this.notifySessionCreated(workspaceId, storedSession.id, internal?.excludeClientId)
    }

    return managedToSession(managed, {
      ...(isBranch ? { messages: managed.messages } : {}),
      ...this.maskingOverridesFor(managed),
    })
  }

  /**
   * Announce a session to the renderer so it hydrates full metadata (name, parentSessionId, …)
   * instead of fabricating a "New Chat" placeholder from the first streamed event.
   *
   * `createSession` calls this by default, so server-side creators get it for free. Use it
   * directly only for sessions built outside `createSession` (e.g. the SessionBundle import
   * path, which assembles a ManagedSession by hand). The renderer handler is idempotent.
   *
   * `excludeClientId` is the caller that already has the session from the RPC's return value:
   * it is left out of the broadcast so it does not hydrate the same session twice.
   */
  notifySessionCreated(workspaceId: string, sessionId: string, excludeClientId?: string): void {
    this.sendEvent({ type: 'session_created', sessionId }, workspaceId, excludeClientId)
  }

  /** Resolved working directory of a live session (used by the Tasks Conductor so child
   *  sessions inherit the orchestrator's cwd). Undefined if the session has none or is unknown. */
  getSessionWorkingDirectory(sessionId: string): string | undefined {
    return this.sessions.get(sessionId)?.workingDirectory
  }

  /** The browser profile a session picked (not the effective one), so children inherit it the
   *  same way they inherit the working directory. Undefined means "follow the workspace default". */
  getSessionBrowserProfile(sessionId: string): string | undefined {
    return this.sessions.get(sessionId)?.browserProfile
  }

  /** The phone a session picked (not whichever happens to be attached), so children inherit the
   *  same device. Undefined means "the only attached phone". */
  getSessionAndroidSerial(sessionId: string): string | undefined {
    return this.sessions.get(sessionId)?.androidSerial
  }

  private async disposeManagedAgentRuntime(managed: ManagedSession, reason: string): Promise<void> {
    const sessionId = managed.id
    this.recoverPendingSteers(managed)

    if (managed.agent) {
      try {
        if (managed.agent.disposeForRestart) {
          await managed.agent.disposeForRestart()
        } else {
          managed.agent.dispose()
        }
      } catch (error) {
        sessionLog.warn(`Failed to dispose agent for ${sessionId} during ${reason}: ${error instanceof Error ? error.message : error}`)
      }
    }

    if (managed.poolServer) {
      try {
        await managed.poolServer.stop()
      } catch (error) {
        sessionLog.warn(`Failed to stop pool server for ${sessionId} during ${reason}: ${error instanceof Error ? error.message : error}`)
      }
    }

    if (managed.mcpPool) {
      try {
        await managed.mcpPool.disconnectAll()
      } catch (error) {
        sessionLog.warn(`Failed to disconnect MCP pool for ${sessionId} during ${reason}: ${error instanceof Error ? error.message : error}`)
      }
    }

    managed.agent = null
    managed.poolServer = undefined
    managed.mcpPool = undefined
    managed.envOverrides = undefined
    managed.agentReady = undefined
    managed.agentReadyResolve = undefined
    managed.backendRuntimeSignature = undefined
    managed.backendRestartSignature = undefined
    managed.backendEnvVersion = undefined
    unregisterSessionScopedToolCallbacks(sessionId)
  }

  /**
   * Refresh an existing agent's runtime config in place when the session's
   * resolved connection signature has drifted from what the agent was created
   * with. No-ops when the agent doesn't exist, when the signature still
   * matches, or when the agent is mid-stream (the gate is `agent.isProcessing()`
   * — `managed.isProcessing` is not used because `sendMessage` flips it before
   * calling `getOrCreateAgent`, which would make every send-path refresh dead
   * code).
   *
   * Concurrency: per-session serialization via `agentRefreshLocks`. A second
   * caller (e.g. `sendMessage` arriving mid-`SAVE`-refresh) awaits the
   * in-flight refresh, then re-evaluates from the post-refresh state — so the
   * subsequent `agent.chat()` is sent only after the subprocess has applied
   * the runtime update (or the agent has been disposed for recreation).
   *
   * The helper distinguishes two kinds of drift:
   *   - Restart-required (provider/auth/slug/piAuthProvider): goes straight
   *     to dispose + recreate because `update_runtime_config` cannot fully
   *     re-route credential/provider state in a live subprocess.
   *   - In-place safe (model/baseUrl/customEndpoint/customModels): attempts
   *     `agent.updateRuntimeConfig` and falls back to dispose if the backend
   *     can't apply the update.
   */
  private async tryRefreshAgentRuntime(managed: ManagedSession, reason: string): Promise<void> {
    // Serialize against any in-flight refresh on this session. The waiter
    // doesn't propagate the prior call's errors — those are logged at the
    // origin call site.
    const inflight = this.agentRefreshLocks.get(managed.id)
    if (inflight) {
      await inflight.catch(() => undefined)
    }

    if (!managed.agent) return

    const workspaceConfig = loadWorkspaceConfig(managed.workspace.rootPath)

    const backendContext = resolveBackendContext({
      sessionConnectionSlug: managed.llmConnection,
      workspaceDefaultConnectionSlug: workspaceConfig?.defaults?.defaultLlmConnection,
      managedModel: managed.model,
    })
    const connection = backendContext.connection
    const sigInput = {
      connection,
      provider: backendContext.provider,
      authType: backendContext.authType,
      resolvedModel: backendContext.resolvedModel,
      // Only when it is on: a session that never enabled masking keeps the exact signature it
      // had before this feature existed. Flipping it on (or editing the term list) then drifts
      // the signature, which is what forces the rebuild instead of a stale runtime.
      masking: (() => {
        const resolved = resolveMaskingSettings({
          ...(managed.masking ? { session: managed.masking } : {}),
          ...this.maskingLayersFor(managed),
        }).settings
        return resolved.enabled ? maskingSettingsFingerprint(resolved) : undefined
      })(),
    }
    const runtimeSignature = buildBackendRuntimeSignature(sigInput)
    const restartSignature = buildRestartRequiredSignature(sigInput)
    const currentEnvVersion = getEnvSnapshotVersion()
    const envStale = managed.backendEnvVersion !== undefined
      && managed.backendEnvVersion !== currentEnvVersion

    if (!managed.backendRuntimeSignature || !managed.backendRestartSignature) {
      managed.backendRuntimeSignature = runtimeSignature
      managed.backendRestartSignature = restartSignature
      if (managed.backendEnvVersion === undefined) managed.backendEnvVersion = currentEnvVersion
      return
    }

    const restartRequired = managed.backendRestartSignature !== restartSignature || envStale
    const runtimeChanged = managed.backendRuntimeSignature !== runtimeSignature

    if (!restartRequired && !runtimeChanged) return

    if (managed.agent.isProcessing()) {
      sessionLog.info(`Runtime config changed for ${managed.id}; deferring refresh until session is idle (${reason})`)
      return
    }

    const work = this.runAgentRuntimeRefresh(
      managed,
      backendContext,
      runtimeSignature,
      restartSignature,
      restartRequired,
      reason,
    )
    // Track the work so concurrent callers serialize. Swallow errors on the
    // tracked promise — the awaiter shouldn't get someone else's exception;
    // errors are logged inside `runAgentRuntimeRefresh`.
    const tracked = work.then(() => undefined, () => undefined)
    this.agentRefreshLocks.set(managed.id, tracked)
    try {
      await work
    } finally {
      // Concurrent callers awaited `tracked` before reaching this point and
      // each registered their own work serially, so the slot is always ours
      // to clear when our own work resolves.
      if (this.agentRefreshLocks.get(managed.id) === tracked) {
        this.agentRefreshLocks.delete(managed.id)
      }
    }
  }

  private async runAgentRuntimeRefresh(
    managed: ManagedSession,
    backendContext: ReturnType<typeof resolveBackendContext>,
    runtimeSignature: string,
    restartSignature: string,
    restartRequired: boolean,
    reason: string,
  ): Promise<void> {
    if (restartRequired) {
      const envStale = managed.backendEnvVersion !== undefined
        && managed.backendEnvVersion !== getEnvSnapshotVersion()
      sessionLog.info(
        envStale
          ? `Environment snapshot changed for session ${managed.id}; recreating backend runtime (${reason})`
          : `Restart-required field changed for session ${managed.id}; recreating backend runtime (${reason})`,
      )
      await this.disposeManagedAgentRuntime(managed, envStale ? 'environment snapshot change' : 'restart-required runtime change')
      return
    }

    const connection = backendContext.connection
    let refreshed = false
    if (managed.agent?.updateRuntimeConfig) {
      try {
        refreshed = await managed.agent.updateRuntimeConfig({
          model: backendContext.resolvedModel,
          providerType: connection?.providerType,
          authType: backendContext.authType,
          runtime: connection ? {
            baseUrl: connection.baseUrl,
            piAuthProvider: connection.piAuthProvider,
            customEndpoint: connection.customEndpoint,
            customModels: connection.models?.length
              ? toCustomEndpointModels(connection.models)
              : undefined,
          } : undefined,
        })
      } catch (error) {
        sessionLog.warn(`Runtime config in-place refresh failed for ${managed.id}: ${error instanceof Error ? error.message : error}`)
      }
    }

    if (refreshed) {
      managed.backendRuntimeSignature = runtimeSignature
      managed.backendRestartSignature = restartSignature
      sessionLog.info(`Refreshed runtime config for session ${managed.id} (${reason})`)
    } else {
      sessionLog.info(`Recreating backend runtime for session ${managed.id} after config change (${reason})`)
      await this.disposeManagedAgentRuntime(managed, 'runtime config refresh')
    }
  }

  /**
   * Push a connection's runtime updates (e.g. `supportsImages` toggle) to every
   * active session that uses it. Called from the `llmConnections.SAVE` handler
   * so capability changes reach live Pi subprocesses immediately instead of
   * waiting for the next send to lazily notice the signature drift.
   */
  async refreshConnectionRuntime(connectionSlug: string): Promise<void> {
    for (const managed of this.sessions.values()) {
      if (managed.llmConnection !== connectionSlug) continue
      try {
        await this.tryRefreshAgentRuntime(managed, 'connection update')
      } catch (error) {
        sessionLog.warn(`refreshConnectionRuntime failed for ${managed.id}: ${error instanceof Error ? error.message : error}`)
      }
    }
  }

  /**
   * Get or create agent for a session (lazy loading)
   * Creates the appropriate backend agent based on LLM connection.
   *
   * Provider resolution order:
   * 1. session.llmConnection (auto-pinned on first use; switchable by the user)
   * 2. workspace.defaults.defaultLlmConnection
   * 3. global defaultLlmConnection
   * 4. fallback: no connection configured
   */
  /**
   * Bring an existing transcript under masking — once, on the send path.
   *
   * Three effects, and the third is the one that matters: the messages are rewritten with
   * known values only (no detection, so commands and paths keep working), the transcript is
   * marked so this never runs twice, and **the SDK session id is dropped** so the provider
   * cannot replay the plaintext history it still holds. The next turn resumes from the masked
   * messages instead.
   *
   * Throws if masking is on and this cannot be done: a send that silently keeps the plaintext
   * history is exactly the failure the switch exists to prevent.
   */
  /** The session's effective masking settings: its own layer over project, then workspace. */
  private maskingSettingsFor(managed: ManagedSession): MaskingSettings {
    return resolveMaskingSettings({
      ...(managed.masking ? { session: managed.masking } : {}),
      ...this.maskingLayersFor(managed),
    }).settings
  }

  /** The inherited masking layers, most specific first: project over workspace. */
  private maskingLayersFor(managed: ManagedSession): { project?: MaskingSettingsInput; workspace?: MaskingSettingsInput } {
    const project = managed.projectId
      ? loadProjectById(managed.workspace.rootPath, managed.projectId)?.config.masking
      : undefined
    const workspace = loadWorkspaceConfig(managed.workspace.rootPath)?.defaults?.masking
    return {
      ...(project ? { project } : {}),
      ...(workspace ? { workspace } : {}),
    }
  }

  /**
   * The effective switch, which layer decided it, and what it would be without this
   * conversation's own override. Read layer by layer.
   *
   * Cheap on purpose: the session list asks this once per row, so it reads only `enabled`
   * (no normalization, no regex compilation). The full settings are resolved where the turn
   * actually builds its runtime.
   */
  private maskingStateFor(managed: ManagedSession): {
    enabled: boolean
    overridden: boolean
    source: 'session' | 'project' | 'workspace' | 'default'
    inheritedEnabled: boolean
    inheritedSource: 'project' | 'workspace' | 'default'
  } {
    const projectEnabled = managed.projectId
      ? loadProjectById(managed.workspace.rootPath, managed.projectId)?.config.masking?.enabled
      : undefined
    const workspaceEnabled = loadWorkspaceConfig(managed.workspace.rootPath)?.defaults?.masking?.enabled
    const inheritedSource = projectEnabled !== undefined
      ? 'project' as const
      : workspaceEnabled !== undefined
        ? 'workspace' as const
        : 'default' as const
    const inheritedEnabled = projectEnabled ?? workspaceEnabled ?? false
    const sessionEnabled = managed.masking?.enabled
    const overridden = sessionEnabled !== undefined
    return {
      enabled: sessionEnabled ?? inheritedEnabled,
      overridden,
      source: overridden ? 'session' : inheritedSource,
      inheritedEnabled,
      inheritedSource,
    }
  }

  /** The masking fields a session DTO carries, computed once per session. */
  private maskingOverridesFor(managed: ManagedSession): Pick<
    Session,
    'maskingEnabled' | 'maskingOverridden' | 'maskingSource' | 'maskingInheritedEnabled' | 'maskingInheritedSource'
  > {
    const state = this.maskingStateFor(managed)
    return {
      maskingEnabled: state.enabled,
      maskingOverridden: state.overridden,
      maskingSource: state.source,
      maskingInheritedEnabled: state.inheritedEnabled,
      maskingInheritedSource: state.inheritedSource,
    }
  }

/**
 * One sentence for a refused masking upgrade.
 *
 * The codes mean different things to the person: a residual is "a value I could not hide, tell me
 * where", where a failure or an oversized field is "this conversation is not being masked right
 * now". Neither is retryable by pressing again, so neither says "try again".
 */
  private maskingRefusalMessage(error: MaskingError): string {
  const { residual, errors, tooLarge } = error.counts
  if (residual > 0) {
    return `This turn was not sent: masking could not hide ${residual} value(s) in this conversation's history. Check your term list, then try again.`
  }
  if (tooLarge > 0) {
    return 'This turn was not sent: part of the history is too large to inspect, so masking cannot guarantee it is clean. Start a new conversation, or turn masking off for this one.'
  }
  return `This turn was not sent: masking failed (${errors} field(s)). Nothing left the machine. Check the log for the field that failed.`
}

  /** One masking pass per session; `dirty` coalesces rapid saves into that pass. */
  private persistStates = new Map<string, SessionPersistState>()

  /** Controllers for the masking work (transcript upgrade, save pass) running per session. */
  private maskingAborts = new Map<string, Set<AbortController>>()

  /**
   * Run masking work for a session so it can be stopped between chunks.
   *
   * Long masking (a whole-transcript upgrade, a large save pass) checks the signal between
   * model chunks; aborting it is how a deleted session or a changed masking setting stops work
   * that would otherwise keep burning CPU for minutes and then write a result nobody wants.
   */
  private runMaskingWork<T>(sessionId: string, task: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const controller = new AbortController()
    let set = this.maskingAborts.get(sessionId)
    if (!set) {
      set = new Set()
      this.maskingAborts.set(sessionId, set)
    }
    const owned = set
    owned.add(controller)
    return task(controller.signal).finally(() => {
      owned.delete(controller)
      if (owned.size === 0 && this.maskingAborts.get(sessionId) === owned) {
        this.maskingAborts.delete(sessionId)
      }
    })
  }

  /** Stop the masking work currently running for one session. */
  private abortMaskingWork(sessionId: string, reason: string): void {
    const set = this.maskingAborts.get(sessionId)
    if (!set) return
    this.maskingAborts.delete(sessionId)
    for (const controller of set) controller.abort(new Error(reason))
  }

  /**
   * Stop masking work for every session in a workspace.
   *
   * Called when the workspace (or a project) masking settings change: a pass running under the
   * old settings would finish with the wrong answers, and the next pass re-reads the settings.
   */
  abortWorkspaceMaskingWork(workspaceRootPath: string): void {
    for (const [sessionId, set] of [...this.maskingAborts]) {
      const managed = this.sessions.get(sessionId)
      if (managed?.workspace.rootPath !== workspaceRootPath) continue
      this.maskingAborts.delete(sessionId)
      for (const controller of set) controller.abort(new Error('masking settings changed'))
    }
  }

  /**
   * Masked form of each stored message, keyed by message id.
   *
   * `signature` is the masking settings fingerprint: a term list, per-type switch or the
   * switch itself changing drops every entry. The cache is per session and cleared when a
   * conversation is reset or archived, because those message ids will not come back.
   */
  private maskedMessageCache = new Map<
    string,
    { signature: string; entries: Map<string, { fingerprint: string; fields: MaskedMessageFields }> }
  >()

  private async upgradeTranscriptForMasking(
    managed: ManagedSession,
    settings: MaskingSettings,
    signal?: AbortSignal,
  ): Promise<void> {
    const dir = getSessionStoragePath(managed.workspace.rootPath, managed.id)
    const runtime = await getSessionRuntime(dir, settings)
    if (!runtime) return

    // The transcript is about to be rewritten; any cached masked form describes the old state.
    this.maskedMessageCache.delete(managed.id)
    await this.ensureMessagesLoaded(managed)
    throwIfAborted(signal)
    const { messages, detected, residual, report } = await runtime.upgradeHistoryForMasking(
      managed.messages,
      signal ? { signal } : undefined,
    )
    // Stopped rather than finished: leave the transcript as it was so the caller can re-run
    // with the settings that replaced these.
    throwIfAborted(signal)

    // A structured value that survived detection must not go out: refuse the turn instead
    // of sending a history the switch promised to mask.
    if (residual > 0) {
      throw new MaskingError('MASKING_RESIDUAL', ['messages'], { errors: 0, residual, tooLarge: 0 })
    }

    managed.messages = messages
    managed.transcriptMasked = true
    // The provider's own session still holds the plaintext history, so it cannot be resumed.
    // Seed the next turn from the masked transcript instead — dropping the id alone would
    // silently start a new conversation.
    managed.sdkSessionId = undefined
    managed.branchContextStrategy = 'seeded-fresh-session'
    managed.branchSeedApplied = false
    this.persistSession(managed)

    sessionLog.info(
      `[masking] transcript upgraded for ${managed.id}: ${detected} message(s) detected, ` +
      `${report.replacements} known-value replacement(s), ${report.ids.length} id(s)`,
    )
  }

  /**
   * Restore placeholders for display only.
   *
   * Once a transcript has been upgraded, storage keeps the masked form, but the person
   * must keep reading real values. Copies are restored on the way out; nothing is written
   * back. Available when the switch is off too, because a masked transcript stays masked.
   */
  /**
   * Put a masked transcript back the way the person wrote it, memory and file together.
   *
   * Memory is the source of every later save, so restoring the file alone would be undone by the
   * next message. A copy of the masked file is kept as `session.jsonl.pre-restore`: the map is a
   * dictionary, and if a dictionary is ever wrong the only protection is the text it replaced.
   */
  private async restoreTranscriptAfterMasking(managed: ManagedSession): Promise<void> {
    const dir = getSessionStoragePath(managed.workspace.rootPath, managed.id)
    // Memory goes back to plaintext, so a cached masked form must not be reused by the next save.
    this.maskedMessageCache.delete(managed.id)
    const map = await getSessionMaskMap(dir)
    if (!map) {
      // Nothing was ever masked under a map we can read (or the map is gone): there is nothing to
      // resolve, and refusing to touch the transcript is the only honest answer.
      sessionLog.warn(`[masking] cannot restore ${managed.id}: no readable map`)
      managed.transcriptMasked = false
      this.persistSession(managed)
      return
    }

    // The carried summary lives in the header, so restoring only the messages would leave a
    // masked one-shot summary behind after the person turned the switch off.
    if (managed.transferredSessionSummary) {
      managed.transferredSessionSummary = unmaskText(managed.transferredSessionSummary, map).text
    }

    await this.ensureMessagesLoaded(managed)
    const { messages, restored: restoredMessages, unresolved } = restoreTranscript(managed.messages, map)
    managed.messages = messages
    if (restoredMessages === 0) {
      managed.transcriptMasked = false
      this.persistSession(managed)
      return
    }

    // The masked file survives as a backup, written before the plaintext one replaces it.
    const file = join(dir, 'session.jsonl')
    await readFile(file).then((text) => writeFile(join(dir, 'session.jsonl.pre-restore'), text)).catch(() => undefined)

    managed.transcriptMasked = false
    this.persistSession(managed)

    // Placeholders the map could not resolve are reported once, where the person will see them.
    const left = unresolved;
    if (left > 0) {
      managed.messages.push({
        id: generateMessageId(),
        role: 'info',
        content:
          `脱敏已关闭，本会话历史已换回明文。其中 ${left} 处占位符没有对应映射，保留原样` +
          `（掩码前的文件备份为 session.jsonl.pre-restore）。`,
        timestamp: this.monotonic(),
      })
      this.persistSession(managed)
    }
    sessionLog.info(
      `[masking] restored ${managed.id}: ${restoredMessages} message(s), ${left} unresolved placeholder(s)`,
    )
  }

  async restoreMessagesForDisplay(sessionId: string, messages: Message[]): Promise<Message[]> {
    if (messages.length === 0) return messages
    const managed = this.sessions.get(sessionId)
    if (!managed) return messages
    const dir = getSessionStoragePath(managed.workspace.rootPath, managed.id)
    const read = await readSessionMaskMap(dir)
    // A map that exists and cannot be opened is not "nothing was masked": it means the placeholders
    // in this transcript will never resolve. The person is told once, where they are looking.
    if (read.state === 'unreadable') this.noticeMaskMapUnreadable(managed)
    if (read.state !== 'ok') return messages
    const map = read.map

    return messages.map((message) => {
      const restored: Message = { ...message }
      if (restored.content) restored.content = unmaskText(restored.content, map).text
      if (restored.toolResult) restored.toolResult = unmaskText(restored.toolResult, map).text
      if (restored.toolIntent) restored.toolIntent = unmaskText(restored.toolIntent, map).text
      if (restored.toolInput) restored.toolInput = restoreValues(restored.toolInput, map).value
      if (restored.attachments?.length) {
        restored.attachments = restored.attachments.map((attachment) =>
          attachment.name ? { ...attachment, name: unmaskText(attachment.name, map).text } : attachment,
        )
      }
      return restored
    })
  }

  /**
   * Say once that this session's map cannot be read.
   *
   * The flag is on the session, not in memory, so a restart does not produce the message again and
   * a repaired key file does not leave a stale warning behind — the notice is about a fact that
   * does not change while the file stays unreadable.
   */
  private noticeMaskMapUnreadable(managed: ManagedSession): void {
    if (managed.maskMapUnreadable) return
    managed.maskMapUnreadable = true
    managed.messages.push({
      id: generateMessageId(),
      role: 'info',
      content:
        '此会话的脱敏映射表无法解密（可能已删除、被替换，或来自另一台机器的旧版本）。' +
        '历史里的 ⟦…⟧ 占位符无法还原成原值；关闭脱敏也不会把它们换回来。',
      timestamp: this.monotonic(),
    })
    this.persistSession(managed)
  }

  /**
   * Restore one string on its way to the renderer. Storage keeps the masked form.
   */
  /**
   * Restore a line of stored text for display when the session is not in memory.
   *
   * The list is assembled from `session.jsonl`, which holds placeholders; without this the
   * session list shows `⟦PER-…⟧` instead of what the person typed. Same map, same rule as the
   * message path — restore a copy, never the file.
   */
  async restoreTextForSession(sessionDir: string, text: string): Promise<string> {
    if (!text) return text
    const map = await getSessionMaskMap(sessionDir)
    return map ? unmaskText(text, map).text : text
  }

  private async restoreTextForDisplay(managed: ManagedSession, text: string): Promise<string> {
    if (!text) return text
    const map = await getSessionMaskMap(getSessionStoragePath(managed.workspace.rootPath, managed.id))
    return map ? unmaskText(text, map).text : text
  }

  private async getOrCreateAgent(managed: ManagedSession): Promise<AgentInstance> {
    // Refresh runtime config in-place when the connection has drifted since
    // the agent was created. May null out `managed.agent` if the in-place
    // refresh fails, in which case the create branch below rebuilds it.
    await this.tryRefreshAgentRuntime(managed, 'send-path refresh')

    const workspaceConfig = loadWorkspaceConfig(managed.workspace.rootPath)
    const backendContext = resolveBackendContext({
      sessionConnectionSlug: managed.llmConnection,
      workspaceDefaultConnectionSlug: workspaceConfig?.defaults?.defaultLlmConnection,
      managedModel: managed.model,
    })
    const connection = backendContext.connection
    const sigInput = {
      connection,
      provider: backendContext.provider,
      authType: backendContext.authType,
      resolvedModel: backendContext.resolvedModel,
      // Only when it is on: a session that never enabled masking keeps the exact signature it
      // had before this feature existed. Flipping it on (or editing the term list) then drifts
      // the signature, which is what forces the rebuild instead of a stale runtime.
      masking: (() => {
        const resolved = resolveMaskingSettings({
          ...(managed.masking ? { session: managed.masking } : {}),
          ...this.maskingLayersFor(managed),
        }).settings
        return resolved.enabled ? maskingSettingsFingerprint(resolved) : undefined
      })(),
    }
    const runtimeSignature = buildBackendRuntimeSignature(sigInput)
    const restartSignature = buildRestartRequiredSignature(sigInput)

    if (!managed.agent) {
      const end = perf.start('agent.create', { sessionId: managed.id })

      // Pin the connection on first resolution so ambient config drift (workspace
      // default edits, task reconcile, model-change events carrying a fallback
      // connection) can't re-route a live session. An explicit user switch is
      // still allowed afterwards — see setSessionConnection().
      if (connection && !managed.connectionLocked) {
        managed.llmConnection = connection.slug
        managed.connectionLocked = true
        sessionLog.info(`Locked session ${managed.id} to connection "${connection.slug}"`)
        this.persistSession(managed)

        // Keep renderer session capabilities in sync when auto-locking the connection.
        this.sendEvent({
          type: 'connection_changed',
          sessionId: managed.id,
          connectionSlug: connection.slug,
          supportsBranching: resolveSupportsBranching(managed),
        }, managed.workspace.id)
      }

      const provider = backendContext.provider
      if (connection) {
        sessionLog.info(`Using LLM connection "${connection.slug}" (${connection.providerType}) for session ${managed.id}`)
      } else {
        sessionLog.warn(`No LLM connection found for session ${managed.id}, using default anthropic provider`)
      }

      // Set session directory for tool metadata cross-process sharing.
      // The SDK subprocess reads CRAFT_SESSION_DIR to write tool-metadata.json;
      // the main process reads it via toolMetadataStore.setSessionDir().
      const sessionDirForMetadata = getSessionStoragePath(managed.workspace.rootPath, managed.id)
      process.env.CRAFT_SESSION_DIR = sessionDirForMetadata
      toolMetadataStore.setSessionDir(sessionDirForMetadata)

      // Set up agentReady promise so title generation can await agent creation
      managed.agentReady = new Promise<void>(r => { managed.agentReadyResolve = r })

      // ============================================================
      // Common setup: sources, MCP pool, session config
      // ============================================================

      const sessionPath = getSessionStoragePath(managed.workspace.rootPath, managed.id)

      // Masking, resolved per build: session override → project → workspace → off. Written into
      // the session config so the agent (which only reads `config.session.masking`) sees the
      // effective value, not just the local one.
      let maskingSettings: MaskingSettings = this.maskingSettingsFor(managed)

      // Lazy upgrade, on the send path and not on the switch: an older transcript is brought
      // under masking here, right before the agent is built. Dropping the SDK session id is
      // what stops the provider from replaying the plaintext history.
      for (;;) {
        if (!maskingSettings.enabled && managed.transcriptMasked) {
          // Turning the switch off means the conversation goes back to being a conversation: the
          // placeholders in memory and in the file are replaced by the values the map remembers.
          // Anything the map cannot resolve stays a placeholder and is reported — that is a
          // property of the map, not of turning the switch off, and it is the same limit the display
          // path already has. Nothing here runs detection: it is a substitution, a pass over the
          // messages and one write.
          await this.restoreTranscriptAfterMasking(managed)
        }
        if (!(maskingSettings.enabled && !managed.transcriptMasked)) break
        try {
          await this.runMaskingWork(managed.id, (signal) =>
            this.upgradeTranscriptForMasking(managed, maskingSettings, signal),
          )
          break
        } catch (error) {
          if (isAbortError(error) && this.sessions.get(managed.id) === managed) {
            // The switch changed while the upgrade was running: re-resolve and do what the new
            // settings call for (restore, upgrade again, or nothing) instead of failing the turn.
            maskingSettings = this.maskingSettingsFor(managed)
            continue
          }
          // A refusal is the right behaviour — a history that cannot be masked must not be sent —
          // but its message has to be a sentence a person can act on, not a code path. The detail
          // stays in the log, the sentence goes to the turn.
          if (error instanceof MaskingError) {
            sessionLog.warn(`[masking] refused to build a runtime for ${managed.id}:`, error)
            throw new CodedError('MASKING_REFUSED', this.maskingRefusalMessage(error))
          }
          throw error
        }
      }
      const enabledSlugs = managed.enabledSourceSlugs || []
      const allSources = loadAllSources(managed.workspace.rootPath)
      const enabledSources = allSources.filter(s =>
        enabledSlugs.includes(s.config.slug) && isSourceUsable(s)
      )

      // Build server configs for enabled sources
      const { mcpServers, apiServers } = await buildServersFromSources(enabledSources, sessionPath, managed.tokenRefreshManager)

      // Create centralized MCP client pool (all backends use it)
      managed.mcpPool = new McpClientPool({ debug: (msg) => sessionLog.debug(msg), workspaceRootPath: managed.workspace.rootPath, sessionPath })

      // Backends that run as external subprocesses need an HTTP pool server
      let poolServerUrl: string | undefined
      if (backendContext.capabilities.needsHttpPoolServer) {
        managed.poolServer = new McpPoolServer(managed.mcpPool, { debug: (msg) => sessionLog.debug(msg) })
        managed.mcpPool.onToolsChanged = () => managed.poolServer?.notifyToolsChanged()
        poolServerUrl = await managed.poolServer.start()
        await managed.mcpPool.sync(mcpServers) // Ensure pool has tools before SDK connects
      }

      // Per-session env overrides
      const miniModel = connection ? (getMiniModel(connection) ?? connection.defaultModel) : undefined
      // Which model reads images / frames for this session (see resolveImageModel).
      // Fed to the Pi subprocess so its call_llm resolves the same model.
      const imageModel = connection ? resolveImageModel(connection, backendContext.resolvedModel) : undefined
      // Whether the model that is actually running this session can see. It is what decides if a
      // picture in a tool result needs to be routed through `call_llm` instead of shown inline.
      const mainModelSeesImages = connection
        ? modelSupportsImages(connection, backendContext.resolvedModel)
        : undefined
      const envOverrides: Record<string, string> = {
        CRAFT_WORKSPACE_PATH: managed.workspace.rootPath,
        // Pass mini model to SDK subprocess so built-in tools like WebFetch
        // use the correct model for summarization (instead of hardcoded Haiku)
        ...(miniModel ? { ANTHROPIC_DEFAULT_HAIKU_MODEL: miniModel } : {}),
      }
      managed.envOverrides = envOverrides

      // ============================================================
      // Common session + callback config (identical for all backends)
      // ============================================================

      const sessionConfig = {
        id: managed.id,
        masking: maskingSettings,
        workspaceRootPath: managed.workspace.rootPath,
        sdkSessionId: managed.sdkSessionId,
        branchFromSdkSessionId: managed.branchContextStrategy === 'sdk-fork' ? managed.branchFromSdkSessionId : undefined,
        branchFromSessionPath: managed.branchContextStrategy === 'sdk-fork' ? managed.branchFromSessionPath : undefined,
        branchFromSdkCwd: managed.branchContextStrategy === 'sdk-fork' ? managed.branchFromSdkCwd : undefined,
        branchFromSdkTurnId: managed.branchContextStrategy === 'sdk-fork' ? managed.branchFromSdkTurnId : undefined,
        branchFromMessageId: managed.branchFromMessageId,
        createdAt: managed.lastMessageAt,
        lastUsedAt: managed.lastMessageAt,
        workingDirectory: managed.workingDirectory,
        sdkCwd: managed.sdkCwd,
        model: managed.model,
        llmConnection: managed.llmConnection,
        permissionMode: managed.permissionMode,
        previousPermissionMode: managed.previousPermissionMode,
        projectId: managed.projectId,
        // The layer this conversation is working in — consumed by the prompt block
        // added for this conversation, not by any tool.
        mode: managed.mode,
        toolsDisabled: managed.toolsDisabled,
      }

      const onSdkSessionIdUpdate = (sdkSessionId: string) => {
        managed.sdkSessionId = sdkSessionId
        // Retire branch-only fork metadata now that child session is established
        if (managed.branchFromSdkSessionId) {
          sessionLog.info(`Branch fork established for ${managed.id}: child=${sdkSessionId}, retiring parent fork metadata (parent=${managed.branchFromSdkSessionId})`)
          managed.branchFromSdkSessionId = undefined
          managed.branchFromSdkCwd = undefined
          managed.branchFromSdkTurnId = undefined
        } else {
          sessionLog.info(`SDK session ID captured for ${managed.id}: ${sdkSessionId}`)
        }
        this.persistSession(managed)
        sessionPersistenceQueue.flush(managed.id)
      }

      const onSdkSessionIdCleared = () => {
        managed.sdkSessionId = undefined
        sessionLog.info(`SDK session ID cleared for ${managed.id} (resume recovery)`)
        this.persistSession(managed)
        sessionPersistenceQueue.flush(managed.id)
      }

      const onBranchForkInvalidated = () => {
        managed.sdkSessionId = undefined
        managed.branchFromSdkSessionId = undefined
        managed.branchFromSdkCwd = undefined
        managed.branchFromSdkTurnId = undefined
        sessionLog.info(`Branch fork invalidated for ${managed.id}: cleared all fork metadata`)
        this.persistSession(managed)
        sessionPersistenceQueue.flush(managed.id)
      }

      const getRecoveryMessages = () => {
        const relevantMessages = managed.messages
          .filter(m => m.role === 'user' || m.role === 'assistant')
          .filter(m => !m.isIntermediate)
          .slice(-6)
        return relevantMessages.map(m => ({
          type: m.role as 'user' | 'assistant',
          content: m.content,
        }))
      }

      const getBranchFallbackMessages = () => {
        if (!managed.branchFromMessageId) return []
        return managed.messages
          .filter(m => m.role === 'user' || m.role === 'assistant')
          .filter(m => !m.isIntermediate)
          .map(m => ({
            type: m.role as 'user' | 'assistant',
            content: m.content,
          }))
      }

      /** A picture is 1.5–2k tokens; four is already a heavy first turn. */
      const SEED_IMAGE_LIMIT = 4
      /** How far back the seed reaches for pictures: the turns the conversation is still about. */
      const SEED_IMAGE_TURNS = 2

      const getBranchSeedMessages = () => {
        if (managed.branchContextStrategy !== 'seeded-fresh-session') return []
        if (managed.branchSeedApplied) return []

        const seedMessages = managed.messages
          .filter(m => m.role === 'user' || m.role === 'assistant')
          .filter(m => !m.isIntermediate)

        return seedMessages.map(m => ({
          type: m.role as 'user' | 'assistant',
          content: m.content,
        }))
      }

      const getBranchSeedImages = () => {
        if (managed.branchContextStrategy !== 'seeded-fresh-session') return []
        if (managed.branchSeedApplied) return []

        // The pictures of the last few turns, and nothing older.
        //
        // A seed is a rebuilt context: without these, a conversation that was mostly about a
        // screenshot comes back as a transcript of a conversation about nothing. Going further
        // back than a couple of turns only spends tokens — by then the text no longer refers to
        // them, and a picture nobody mentions is a picture the model will try to explain anyway.
        const picked: FileAttachment[] = []
        const seen = new Set<string>()
        let turns = 0
        for (let i = managed.messages.length - 1; i >= 0; i -= 1) {
          const message = managed.messages[i]!
          if (message.role === 'user') {
            turns += 1
            if (turns > SEED_IMAGE_TURNS) break
          }
          for (const attachment of message.attachments ?? []) {
            if (attachment.type !== 'image') continue
            const key = attachment.id ?? attachment.name
            if (seen.has(key)) continue
            seen.add(key)
            // No inline bytes on a stored attachment: it points at the file, and the egress path
            // reads it from there (`pictureBytes`). Same picture, one copy on disk.
            picked.push({
              type: 'image',
              path: attachment.storedPath,
              name: attachment.name,
              mimeType: attachment.mimeType,
              size: attachment.size,
              storedPath: attachment.storedPath,
            })
            if (picked.length >= SEED_IMAGE_LIMIT) return picked.reverse()
          }
        }
        return picked.reverse()
      }

      const markBranchSeedApplied = () => {
        if (managed.branchContextStrategy !== 'seeded-fresh-session') return
        if (managed.branchSeedApplied) return
        managed.branchSeedApplied = true
        sessionLog.info('Branch seed context applied', {
          sessionId: managed.id,
          strategy: managed.branchContextStrategy,
        })
      }

      const getTransferredSessionSummary = () => {
        const summary = managed.transferredSessionSummaryApplied ? null : (managed.transferredSessionSummary ?? null)
        sessionLog.info(`[transfer-context] getTransferredSessionSummary for ${managed.id}: applied=${managed.transferredSessionSummaryApplied}, has_summary=${!!managed.transferredSessionSummary}, returning=${summary ? `${summary.length} chars` : 'null'}`)
        return summary
          ? { kind: managed.transferredSessionSummaryKind ?? 'transfer', summary }
          : null
      }

      const markTransferredSessionSummaryApplied = () => {
        if (managed.transferredSessionSummaryApplied || !managed.transferredSessionSummary) return
        managed.transferredSessionSummaryApplied = true
        this.persistSession(managed)
        sessionLog.info('Transferred session summary applied', {
          sessionId: managed.id,
        })
      }

      // ============================================================
      // Construct backend via factory
      // ============================================================

      managed.agent = createBackendFromResolvedContext({
        context: backendContext,
        hostRuntime: buildBackendHostRuntimeContext(),
        coreConfig: {
        workspace: managed.workspace,
        miniModel,
        imageModel,
        mainModelSeesImages,
        thinkingLevel: managed.thinkingLevel,
        session: sessionConfig,
        onSdkSessionIdUpdate,
        onSdkSessionIdCleared,
        onBranchForkInvalidated,
        getRecoveryMessages,
        getBranchFallbackMessages,
        getBranchSeedMessages,
        getBranchSeedImages,
        markBranchSeedApplied,
        getTransferredSessionSummary,
        markTransferredSessionSummaryApplied,
        mcpPool: managed.mcpPool,
        poolServerUrl,
        envOverrides,
        // Claude-specific
        isHeadless: !AGENT_FLAGS.defaultModesEnabled,
        skipConfigWatcher: true, // Server owns workspace-level ConfigWatcher — don't duplicate in agents
        automationSystem: this.automationSystems.get(managed.workspace.rootPath),
        systemPromptPreset: managed.systemPromptPreset,
        debugMode: _platform?.isDebugMode ? { enabled: true, logFilePath: _platform.getLogFilePath?.() } : undefined,
        enable1MContext: await (async () => { const { getEnable1MContext } = await import('@craft-agent/shared/config/storage'); return getEnable1MContext(); })(),
        // Image resize callback — prevents oversized images from entering conversation history
        onImageResize: async (filePath: string, maxSizeBytes: number): Promise<string | null> => {
          try {
            const buffer = await readFile(filePath)
            const result = await resizeImageForAPI(buffer, { maxSizeBytes })
            if (!result) return null

            // Write to session tmp directory (cleaned up with session)
            const sessionTmpDir = join(sessionPath, 'tmp')
            await mkdir(sessionTmpDir, { recursive: true })
            const ext = result.format === 'jpeg' ? 'jpg' : 'png'
            const outPath = join(sessionTmpDir, `resized-${randomUUID()}.${ext}`)
            await writeFile(outPath, result.buffer)

            sessionLog.info(`Image resized for Read: ${(buffer.length / 1024 / 1024).toFixed(1)}MB → ${(result.buffer.length / 1024 / 1024).toFixed(1)}MB (→ ${result.width}×${result.height})`)
            return outPath
          } catch (err) {
            sessionLog.error('Image resize failed:', err)
            return null
          }
        },
        // Source configs for postInit() — backends set up their own bridge/config
        initialSources: {
          enabledSources,
          mcpServers,
          apiServers,
          enabledSlugs,
        },
        },
      }) as AgentInstance

      sessionLog.info(`Created ${provider} agent for session ${managed.id} (model: ${backendContext.resolvedModel})${managed.sdkSessionId ? ' (resuming)' : ''}`)

      // ============================================================
      // Post-construction: debug callback, auth callback, postInit()
      // ============================================================

      managed.agent.onDebug = (msg: string) => {
        const marker = '__PERMISSION_BLOCK__'
        if (msg.includes(marker)) {
          const idx = msg.indexOf(marker)
          const payloadRaw = msg.slice(idx + marker.length)
          try {
            const payload = JSON.parse(payloadRaw) as {
              sessionId: string
              toolName: string
              effectiveMode: string
              modeVersion: number
              changedBy: string
              changedAt: string
              reason: string
            }
            sessionLog.info('Tool blocked by permission mode', payload)
            return
          } catch {
            // fall through to plain logging when payload parsing fails
          }
        }

        sessionLog.info(msg)
      }

      // Unified auth callback — replaces per-backend onChatGptAuthRequired/onGithubAuthRequired
      managed.agent.onBackendAuthRequired = (reason: string) => {
        sessionLog.warn(`Backend auth required for session ${managed.id}: ${reason}`)
        this.sendEvent({
          type: 'info',
          sessionId: managed.id,
          message: `Authentication required: ${reason}`,
          level: 'error',
        }, managed.workspace.id)
      }

      // Run post-init (auth injection) — each backend handles its own
      const postInitResult = await managed.agent.postInit()
      if (postInitResult.authWarning) {
        sessionLog.warn(`Auth warning for session ${managed.id}: ${postInitResult.authWarning}`)
        this.sendEvent({
          type: 'info',
          sessionId: managed.id,
          message: postInitResult.authWarning,
          level: postInitResult.authWarningLevel || 'error',
        }, managed.workspace.id)
      }

      // Wire up large response handling in the MCP pool (all backends)
      if (managed.mcpPool && managed.agent) {
        managed.mcpPool.setSummarizeCallback(managed.agent.getSummarizeCallback())
        managed.mcpPool.setMaskTextCallback((text) => this.maskLargeResultText(managed, text))
      }

      // Wire up browser pane tools — merge BrowserPaneFns into session callbacks
      // so browser_* tools can delegate to BrowserPaneManager.
      //
      // A server with a local browser registers them; one without (headless, WebUI-only) does not,
      // and `browser_tool` refuses instead of borrowing a connected client's browser. Other
      // machines are reached only by naming them through `device_tool`.
      sessionLog.info('[browser-pane] BPF gate check', {
        sessionId: managed.id,
        hasLocalBpm: !!this.browserPaneManager,
      })
      // Tell the prompt whether this server has a browser of its own, and which profile the
      // conversation works in. Both ride the volatile `<session_state>` tail, so neither
      // invalidates the cached prefix. The profile matters even without a local browser: a
      // device-driven browser resolves it the same way.
      //
      // Decoding a recording is a second, independent capability: a hub has no pane but may have
      // staged the render host (`CRAFT_RENDER_CLI`), and a desktop decodes in a hidden window even
      // when the browser door itself is turned off.
      const renderCli = process.env.CRAFT_RENDER_CLI?.trim() || null
      setBrowserHostState(managed.id, !!this.browserPaneManager)
      setRecordingHostState(managed.id, !!this.browserPaneManager || !!renderCli)
      // The first gate for the desktop and phone doors: whether this host can serve them at all.
      // The Electron app injects both providers; a headless server injects neither, so the doors
      // stay out however their setting switches are configured.
      setComputerHostState(managed.id, !!this.computerPaneFnsForSession)
      setAndroidHostState(managed.id, !!this.androidPaneFnsForSession)
      this.syncBrowserProfilePromptState(managed.id)

      if (this.browserPaneManager) {
        const sid = managed.id
        const sessionBpm = this.browserPaneManager
        sessionLog.info('[browser-pane] BPF block resolved BPM', { sessionId: sid, bpmKind: 'local' })

        /**
         * Whether this conversation was spawned by another one — a DAG node, or a session an
         * agent delegated to.
         *
         * Its browser side is deliberately narrower: a child works in the
         * tab it was given rather than in whatever the person has in front of them, and it does
         * not move the person's view. A parent and its children share one window, so those are
         * the two behaviours that would otherwise make them interfere.
         */
        const isChildSession = !!managed.parentSessionId

        /**
         * The **work** this conversation is part of — what its tabs say they are for, and what
         * its commands are judged against.
         *
         * A Conductor child is a node of a task, and says so: its tabs belong to that node, so a
         * re-run of the node (repair — a *new* child session for the *same* node) inherits the
         * tab instead of leaving it orphaned. The orchestrator is the task itself; an ordinary
         * conversation is its own work. Read live rather than captured, because a session can be
         * bound to a task after it exists.
         */
        const work: TabBelongsTo = workOfSession(managed)

        const workspaceId = managed.workspace.id

        /**
         * The tab a command is about, refused when it is not this conversation's to
         * touch or is held by another one at this moment (第九轮).
         *
         * Two rules, in this order. `whyTabIsOutOfReach` is the standing one — a tab is
         * this conversation's work, or nobody's, and anything else is another conversation's or
         * another node's (which is what keeps a parent's children out of each other's tabs).
         * `whyTabIsLocked` is the clock: the tab may be yours in principle and busy
         * right now, and its answer is "wait" rather than "never".
         */
        const assertTabUsable = (tab: BrowserTabSummary): void => {
          const why = whyTabIsOutOfReach(tab, work) ?? whyTabIsLocked(tab, sid)
          if (why) throw new Error(why)
        }

        /**
         * Closing is housekeeping, and housekeeping is the whole **task**'s: a node
         * opens its own tabs and stops, so a rule that only let the opener close them would
         * leave every finished run's tabs in the window with nobody left to tidy them.
         */
        const assertTabIsMineToClose = (tab: BrowserTabSummary): void => {
          const why = whyTabIsNotMineToClose(tab, work)
          if (why) throw new Error(why)
        }

        /**
         * …and not while somebody else is in the middle of working on it.
         *
         * A tab this conversation opened can still be locked by another one that took it
         * over (a shared tab is shared), and closing it under that conversation's feet is
         * exactly what the lock is for.
         */
        const assertTabUnlocked = (tab: BrowserTabSummary): void => {
          const why = whyTabIsLocked(tab, sid)
          if (why) throw new Error(why)
        }

        /** One named tab of the workspace's window, or an error saying it is not there. */
        const requireTab = async (instanceId: string, tabId: string): Promise<BrowserTabSummary> => {
          const tabs = await sessionBpm.listTabsAsync(instanceId).catch(() => [])
          const tab = tabs.find((candidate) => candidate.id === tabId)
          if (!tab) {
            throw new Error(`This browser window has no tab "${tabId}". "tabs" lists them.`)
          }
          return tab
        }

        /**
         * Everything a conversation can do in the browser, bound to **one profile**.
         *
         * `--profile` names the profile; a command that names none uses the profile the turn
         * started in — its own pick, then its project's default, then the workspace's default,
         * then the built-in **Default** — captured when the prompt was built. It never falls back
         * to the profile of the tab it is on. A name that does not exist is refused by
         * `resolveProfileIdOrThrow`, never quietly replaced.
         *
         * Built per command rather than mutated: a conversation can work in two profiles at once
         * (`--profile`), so the profile a command acts in is part of the command and never state
         * two calls could race on. The profile is what picks the window: one workspace holds one
         * window per profile.
         */
        const buildBrowserPaneFns = (profileId?: string, bpm: IBrowserPaneManager = sessionBpm): BrowserPaneFns => {
          const namedProfileId = profileId?.trim()
          /**
           * The profile this command acts in.
           *
           * `--profile` binds one command. Without it the turn's snapshot is used — the same
           * profile the prompt named when the turn started. Resolving live here would let a
           * settings edit move the target mid-turn, after the agent was told something else.
           *
           * A snapshot that was deleted is not replaced: the turn was told to work in that
           * account, so an unnamed command refuses instead of landing in another one. `--profile`
           * (and the discovery commands `profiles` / `tabs`) still work, and the next turn resolves
           * afresh with the prompt naming the fallback.
           */
          const scopedProfileId = (): string => {
            if (namedProfileId) return namedProfileId
            const turnProfile = this.turnBrowserProfiles.get(sid)
            if (turnProfile) {
              if (!getBrowserProfiles().some((profile) => profile.id === turnProfile)) {
                throw new Error(
                  `The browser profile this turn started in ("${turnProfile}") no longer exists, ` +
                    'so this command was not run. Name another profile with --profile <name> ' +
                    '("profiles" lists them), or retry next turn.',
                )
              }
              return turnProfile
            }
            // No turn in flight (defensive): resolve the conversation's current answer live.
            return this.getBrowserProfileForSession(sid)
          }

          /** The profile a window is signed into; the built-in one for a window that predates profiles. */
          const profileOf = (window: BrowserInstanceInfo): string =>
            window.profileId ?? DEFAULT_BROWSER_PROFILE_ID

          const profileNameOf = (id: string): string =>
            getBrowserProfiles().find((profile) => profile.id === id)?.name ?? id

          /**
           * The profile a reply should name — only when there is a choice to get wrong.
           *
           * One window needs no label; two do, because the answer says which window the tab landed
           * in and the agent can then name the other one with `--profile`.
           */
          const replyProfileName = async (instanceId: string): Promise<string | undefined> => {
            const windows = await sessionWindows()
            if (windows.length <= 1) return undefined
            const window = windows.find((candidate) => candidate.id === instanceId)
            return window ? profileNameOf(profileOf(window)) : undefined
          }

        /**
         * The window this profile's work lives in — opened if it is not up yet.
         *
         * Split out from the tab resolution below because one command needs a window and not a
         * tab: `tab-new` is how a conversation with no tab gets one, so it cannot require a
         * tab first. A window is always opened **behind** the person: nothing a conversation
         * starts does is worth taking their screen for, and `tab-show` is the one verb that does.
         */
        const resolveWorkspaceWindow = async (): Promise<string> => {
          const existing = await resolveWorkspaceWindowId()
          if (existing) return existing
          const instanceId = await bpm.createForSessionAsync(sid, {
            show: false,
            workspaceId,
            // The profile the command named (or the conversation's own), stated rather than
            // resolved from the session: a command never guesses.
            profileId: scopedProfileId(),
          })
          const info = await bpm.getInstanceAsync(instanceId)
          sessionLog.info(`[browser-pane] window resolved: session=${sid} instance=${instanceId} profile=${scopedProfileId()} visible=${info?.isVisible ?? false}`)
          return instanceId
        }

        /**
         * Which window a command acts on, and which tab of it.
         *
         * The tab is settled here, once, and handed on to the command: the conversation's own
         * tab — its cursor — and nothing else. A conversation that has none is **refused**
         * rather than pointed at the tab on screen (`whyThereIsNoWorkingTab`): what the person
         * is looking at changes with their next click, and letting it answer "where does this
         * command go" is the coupling the cursor exists to remove. Naming a tab is how a
         * conversation gets one, and settling it once here is what keeps the decision in one
         * place: every browser method below takes the tab it acts on, and none of them reads
         * `activeTabId` and hopes it is the right one.
         *
         * Recording it is a cursor write (`setSessionTab`) rather than a window switch
         * (第十二轮): the window is shared with the person, and taking them off the tab they
         * are reading because the agent reached for another one is exactly what "the command
         * acts where it was told" is meant to stop. Every command works behind them;
         * `tab-show` is the one that moves what they see, because that is what it says.
         */
        const resolveCommandTarget = async (
          toolName: string,
          options?: { takeATab?: boolean },
        ): Promise<{ instanceId: string; tabId: string }> => {
          // Looked up before it is resolved, because afterwards the window always exists.
          // Only a command that says `takeATab` may open the window: one that cannot take a
          // tab has nothing to do in a window it just made.
          const existingInstanceId = await resolveWorkspaceWindowId()
          const instanceId = existingInstanceId
            ?? (options?.takeATab ? await resolveWorkspaceWindow() : null)
          if (!instanceId) {
            throw new Error(whyThereIsNoWorkingTab(false, isChildSession))
          }

          const tabs = await bpm.listTabsAsync(instanceId).catch(() => [])
          const target = pickCommandTarget(tabs, sid)

          if (target) {
            assertTabUsable(target)
            bpm.setSessionTab(instanceId, target.id, sid)
            sessionLog.info(`[browser-pane] tool target resolved: ${toolName} session=${sid} instance=${instanceId} tab=${target.id}`)
            return { instanceId, tabId: target.id }
          }

          // `navigate` is the entry point — "go to this url" — so it is the one command that
          // **takes** a tab instead of refusing: a new tab behind the person's, or — when this
          // command is what opened the window — the tab the window was born with, which is what
          // keeps a fresh window at one tab instead of leaving an orphan beside it. Same rule as
          // `tab-new` and the app's "New tab"; a blank tab that was already in the window is never
          // taken, even if it is the only one, because it may be the person's.
          if (options?.takeATab) {
            const created = await bpm.createTabAsync(instanceId, {
              // "A tab to use", not "one more": the browser side takes the window's birth tab
              // while it is untouched — one new-tab page, and the window never shown — whether
              // this call opened the window or the turn's control overlay did it a moment
              // earlier. A window the person has seen is never taken from.
              reuseUntouchedWindow: true,
              belongsTo: work,
            })
            sessionLog.info(`[browser-pane] tool target created: ${toolName} session=${sid} instance=${instanceId} tab=${created} windowWasNew=${existingInstanceId === null}`)
            return { instanceId, tabId: created }
          }

          throw new Error(whyThereIsNoWorkingTab(tabs.length > 0, isChildSession))
        }

        /**
         * The windows this session may act on: its workspace's.
         *
         * Worked out in one place because "which windows are mine" stopped being a
         * question about ownership. A workspace's browser window is shared, so
         * every conversation in it may act on it; another workspace's window is
         * outside the boundary and stays invisible, which is the one part of the old
         * model that is still true and still has to be.
         */
        const sessionWindows = async (): Promise<BrowserInstanceInfo[]> => {
          const windows = await bpm.listInstancesAsync().catch(() => [])
          return windows.filter(
            (window) => (window.workspaceId ?? null) === (managed.workspace.id ?? null),
          )
        }

        /**
         * Which window this command acts on — without making one.
         *
         * The window of the profile the command bound itself to: `--profile` when it named one,
         * the conversation's own selection otherwise. Never "the first window" and never a window
         * inferred from the tab it was working in: with one window per profile that guess handed a
         * command to a profile nobody chose.
         *
         * Only the commands that can take a tab open a browser when there is none: `navigate`
         * (its entry point) and `tab-new`. The rest have no tab to read without one, and creating
         * an empty window to report that would be the tool inventing the state it was asked about.
         */
        const resolveWorkspaceWindowId = async (): Promise<string | null> => {
          const windows = await sessionWindows()
          return windows.find((window) => profileOf(window) === scopedProfileId())?.id ?? null
        }

        /**
         * Where a named tab is: the profile's window, and the tab itself.
         *
         * A tab id is unique inside a window, and a window is one profile, so `tab-1` can be two
         * tabs. Which one is meant follows the same rule as the command: `--profile`, or the
         * conversation's own profile.
         * A tab in another profile is reached by naming that profile, never by guessing.
         */
        const findTabWindow = async (
          tabId: string,
        ): Promise<{ instanceId: string; tab: BrowserTabSummary } | null> => {
          const windows = await sessionWindows()
          const window = windows.find((candidate) => profileOf(candidate) === scopedProfileId())
          if (!window) return null
          const tabs = await bpm.listTabsAsync(window.id).catch(() => [])
          const tab = tabs.find((candidate) => candidate.id === tabId)
          return tab ? { instanceId: window.id, tab } : null
        }

        const resolveLifecycleWindowTarget = async (requestedInstanceId?: string) => {
          const all = await sessionWindows()
          // The profile's window, even for a lifecycle verb: the same rule as every other command.
          const windows = all.filter((window) => profileOf(window) === scopedProfileId())

          if (windows.length === 0) {
            return { windows, reason: 'No browser window is available. "navigate <url>" or "tab-new <url>" opens one.' }
          }

          /**
           * The window it means, or why there is none.
           *
           * Anything in `windows` is already this workspace's, and a window is never
           * locked — what "someone is using it right now" describes is a **tab** (a held
           * tab refuses input; the window does not), so there is nothing left to refuse
           * once the target exists. The only failure is naming one that does not.
           */
          const resolveTarget = (target: (typeof windows)[number] | undefined) => {
            if (target) return { ok: true as const, target }
            return {
              ok: false as const,
              reason: requestedInstanceId
                ? `Browser window "${requestedInstanceId}" not found.`
                : 'No browser window is associated with this workspace.',
            }
          }

          // Which window it means when none is named: the profile's own (the command's
          // `--profile`, or the conversation's selection), falling back to what is open only when
          // that profile has no window in this workspace.
          const preferredId = requestedInstanceId ?? (await resolveWorkspaceWindowId()) ?? windows[0]?.id
          const resolved = resolveTarget(windows.find((w) => w.id === preferredId))

          return resolved.ok ? { windows, target: resolved.target } : { windows, reason: resolved.reason }
        }

        sessionLog.info('[browser-pane] BPF registering browserPaneFns', { sessionId: sid })

          return {
            navigate: async (url, requestedTabId) => {
              if (requestedTabId) {
                // Naming a tab is working in it. A name that no longer exists is not an
                // error for "go here": open a tab for this conversation instead — never
                // adopt some other tab, which may be a step's page — and say so in the
                // answer.
                //
                // The name is looked up across this workspace's windows (one per profile), so
                // `--tab tab-3 --profile Work` works in Work while the unnamed form would have
                // stayed in the cursor's profile.
                const located = await findTabWindow(requestedTabId)
                const instanceId = located?.instanceId ?? await resolveWorkspaceWindow()
                const named = located?.tab
                if (named) {
                  assertTabUsable(named)
                  bpm.setSessionTab(instanceId, named.id, sid)
                  const result = await bpm.navigate(instanceId, url, named.id)
                  const profileName = await replyProfileName(instanceId)
                  return { ...result, tabId: named.id, ...(profileName ? { profileName } : {}) }
                }
                const created = await bpm.createTabAsync(instanceId, {
                  // Same rule as the unnamed path: take the birth tab of a window that has
                  // never been shown, leave a window the person has seen alone.
                  reuseUntouchedWindow: true,
                  belongsTo: work,
                })
                bpm.setSessionTab(instanceId, created, sid)
                const result = await bpm.navigate(instanceId, url, created)
                const profileName = await replyProfileName(instanceId)
                return {
                  ...result,
                  tabId: created,
                  ...(profileName ? { profileName } : {}),
                  note:
                    `Requested tab "${requestedTabId}" was closed; allocated a new tab ` +
                    `"${created}" instead. Use "${created}" for later calls.`,
                }
              }
              const { instanceId, tabId } = await resolveCommandTarget('browser_navigate', { takeATab: true })
              const result = await bpm.navigate(instanceId, url, tabId)
              const profileName = await replyProfileName(instanceId)
              // The tab is part of the answer: this command may have just made one, and the
              // caller should not have to run `tabs` to find out where it landed.
              return { ...result, tabId, ...(profileName ? { profileName } : {}) }
            },
            snapshot: async () => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_snapshot')
              return bpm.getAccessibilitySnapshot(instanceId, tabId)
            },
            click: async (ref, options) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_click')
              return bpm.clickElement(instanceId, ref, options, tabId)
            },
            clickAt: async (x, y) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_click_at')
              return bpm.clickAtCoordinates(instanceId, x, y, tabId)
            },
            drag: async (x1, y1, x2, y2) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_drag')
              return bpm.drag(instanceId, x1, y1, x2, y2, tabId)
            },
            fill: async (ref, value) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_fill')
              return bpm.fillElement(instanceId, ref, value, tabId)
            },
            type: async (text) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_type')
              return bpm.typeText(instanceId, text, tabId)
            },
            select: async (ref, value) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_select')
              return bpm.selectOption(instanceId, ref, value, tabId)
            },
            setClipboard: async (text) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_set_clipboard')
              return bpm.setClipboard(instanceId, text, tabId)
            },
            getClipboard: async () => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_get_clipboard')
              return bpm.getClipboard(instanceId, tabId)
            },
            screenshot: async (options) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_screenshot')
              return bpm.screenshot(instanceId, options, tabId)
            },
            screenshotRegion: async (options) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_screenshot_region')
              return bpm.screenshotRegion(instanceId, options, tabId)
            },
            // A PDF is a document, not a picture of one: it covers the whole page and needs no
            // composited surface, so a tab behind the person prints like any other.
            printPdf: async (options) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_pdf')
              return bpm.printPdf(instanceId, options, tabId)
            },
            getConsoleLogs: async (options) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_console')
              return bpm.getConsoleLogs(instanceId, options, tabId)
            },
            // The size is the **view's**, so it is the named tab's — `--tab`, or this conversation's
            // own tab. When that tab is the one on screen the window has to follow (its viewport *is*
            // the window's page area); when it is not, only that view is resized and the window the
            // person is reading is left alone (`resizeViewport`).
            resizeViewport: async (options) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_viewport_resize')
              return bpm.resizeViewport(instanceId, options.width, options.height, tabId)
            },
            getNetworkLogs: async (options) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_network')
              return bpm.getNetworkLogs(instanceId, options, tabId)
            },
            waitFor: async (options) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_wait')
              return bpm.waitFor(instanceId, options, tabId)
            },
            sendKey: async (options) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_key')
              return bpm.sendKey(instanceId, options, tabId)
            },
            getDownloads: async (options) => {
              // Downloads are the window's, not a tab's — the list outlives the tab it
              // started in, and a `--tab` names nothing here (`getDownloads`). Asking for
              // them must not open a window either: a workspace with no window has no
              // downloads to report, and inventing one to say "none" is a side effect a
              // read must not have.
              const instanceId = await resolveWorkspaceWindowId()
              if (!instanceId) return []
              return bpm.getDownloads(instanceId, options)
            },
            upload: async (target, filePaths) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_upload')
              return bpm.uploadFile(instanceId, target, filePaths, tabId).then(() => {})
            },
            dropFiles: async (target, filePaths) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_upload')
              return bpm.dropFiles(instanceId, target, filePaths, tabId)
            },
            scroll: async (direction, amount) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_scroll')
              return bpm.scroll(instanceId, direction, amount, tabId)
            },
            goBack: async () => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_back')
              return bpm.goBack(instanceId, tabId)
            },
            goForward: async () => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_forward')
              return bpm.goForward(instanceId, tabId)
            },
            // Fire-and-forget on the browser side (the toolbar's own reload is the same
            // call): nothing waits for a document to load.
            reload: async () => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_reload')
              bpm.reload(instanceId, tabId)
            },
            evaluate: async (expression) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_evaluate')
              return bpm.evaluate(instanceId, expression, tabId)
            },
            // Bytes through the window's session rather than the page's fetch: a url the page
            // displayed but script could not read still comes down here.
            fetchResource: async (url, options) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_fetch_resource')
              return bpm.fetchResource(instanceId, url, options, tabId)
            },
            pick: async (options) => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_pick')
              return bpm.pickElement(instanceId, options, tabId)
            },
            // No browser instance: a recording is decoded by a hidden window, not
            // by the one the session is driving, so this works in a session that
            // has never opened a tab.
            sampleVideo: async ({ path, out, mode, everyMs, maxFrames, changeThreshold, fromMs, toMs, first, last, timesMs, maxEdge, probeOnly }) => {
              const extracted = await bpm.extractVideoFrames(path, {
                mode: mode ?? 'timeline',
                everyMs: Math.max(100, everyMs ?? 2_000),
                // The same ceiling the command line defaults to and tops out at: high enough that
                // the interval, not this, decides the spacing of an ordinary read.
                maxFrames: Math.max(1, Math.min(1_000, maxFrames ?? 1_000)),
                ...(probeOnly ? { probeOnly: true } : {}),
                // `changes` only, and bounded here as well as in the sampler: a nonsense value
                // should be settled at the door rather than travel to the sampler and be clamped there.
                ...(typeof changeThreshold === 'number'
                  ? { changeThreshold: Math.min(1, Math.max(0.0005, changeThreshold)) }
                  : {}),
                // The range is clamped to the recording by the sampler, which is where the
                // duration is known; this only refuses to pass a negative in.
                ...(typeof fromMs === 'number' ? { fromMs: Math.max(0, fromMs) } : {}),
                ...(typeof toMs === 'number' ? { toMs: Math.max(0, toMs) } : {}),
                // The two ends are all-or-nothing: the sampler treats either as "these frames
                // instead of a scan", so a `false` carries no meaning and is left out.
                ...(first ? { first: true } : {}),
                ...(last ? { last: true } : {}),
                ...(Array.isArray(timesMs) && timesMs.length
                  ? { timesMs: timesMs.slice(0, 200).map((ms) => Math.max(0, Math.round(ms))) }
                  : {}),
                // The ceiling is the format's own (`scale_long`), and it only ever scales down.
                // **`0` means "no scaling"** (see the command line's own default), so it is passed
                // on as *absent* rather than clamped up to the smallest edge: `Math.max(16, 0)` is
                // 16, and that floor is what made every frame 16px wide unless `--max-edge` was
                // given. The floor still guards a deliberately tiny number.
                ...(typeof maxEdge === 'number' && maxEdge > 0
                  ? { maxEdge: Math.max(16, Math.min(4096, maxEdge)) }
                  : {}),
              })

              // No `out` means the frames are the reply: hand them back and write nothing.
              if (!out) {
                return {
                  durationMs: extracted.durationMs,
                  viewport: extracted.viewport,
                  truncated: extracted.truncated,
                  frames: extracted.frames.map((frame) => ({
                    offsetMs: frame.offsetMs,
                    bytes: frame.bytes,
                    path: null,
                  })),
                  ...(extracted.analysis ? { analysis: extracted.analysis } : {}),
                }
              }

              // Written under the caller's directory, named the same way a capture names
              // its frames (`frame-0001.jpg`) so a caller has one naming to learn.
              const dir = resolve(out)
              await mkdir(dir, { recursive: true })

              const frames: Array<{ offsetMs: number; bytes: Uint8Array; path: string }> = []
              for (const [index, frame] of extracted.frames.entries()) {
                const framePath = join(dir, `frame-${String(index + 1).padStart(4, '0')}.jpg`)
                await writeFile(framePath, frame.bytes)
                frames.push({ offsetMs: frame.offsetMs, bytes: frame.bytes, path: framePath })
              }

              return { durationMs: extracted.durationMs, viewport: extracted.viewport, truncated: extracted.truncated, frames, ...(extracted.analysis ? { analysis: extracted.analysis } : {}) }
            },
            // The sound of a recording, written where the caller asked. The decoder owns the
            // decode and the file; this only resolves the two paths the command gave it.
            extractAudio: async ({ path, out }) => {
              return await bpm.extractAudio(path, resolve(out))
            },
            // Recording a tab the conversation is working in. The file's directory is decided
            // by the door that asks (a session's `records/`), so this only forwards — what it
            // owns is the conversation's half of the identity, `(sessionId, tabId)`.
            startRecording: async (args) => {
              // The window to record in is the one holding the named tab — a tab id names a tab
              // inside one profile's window, and `--profile` may have put this command in another
              // profile than the cursor's.
              const located = await findTabWindow(args.tabId)
              if (!located) {
                throw new Error(`No browser window has a tab "${args.tabId}". "tabs" lists them.`)
              }
              const window = (await sessionWindows()).find((candidate) => candidate.id === located.instanceId)
              const result = await bpm.startRecordingForSession(sid, args, {
                workspaceId,
                ...(window ? { profileId: profileOf(window) } : {}),
              })

              // The non-waiting form answers at the start, so the *end* has to be delivered
              // separately — otherwise the file lands on disk and nobody is ever told. Nobody
              // is holding a turn open here: the wait is a listener on the promise the recording
              // already settles (`waitForRecordingEnd`), not a poll and not a blocked turn.
              if (result.started && !args.wait) {
                void bpm.waitForRecordingEnd(sid, args.tabId).then((finished) => {
                  if (!finished) return
                  if (!this.sessions.get(sid)) return
                  sessionLog.info('[recording] finished, telling the session', {
                    sessionId: sid,
                    tabId: finished.tabId,
                    file: finished.file,
                  })
                  const sidecar = finished.file.replace(/\.[^./\\]+$/, '.events.jsonl')
                  // The completion belongs to the work that started it, so it must not
                  // wait behind the person's queued next request (that may be a different
                  // task altogether). A running turn takes it silently; with no turn
                  // running the send starts the next turn immediately, ahead of any
                  // queued replay — the queue exists to wait for work like this to end.
                  void this.sendMessage(
                    sid,
                    [
                      `[recording-finished] The recording you started of tab ${finished.tabId} has finished`,
                      `(${finished.seconds}s) and is saved at: ${finished.file}`,
                      `Sidecar beside it: ${sidecar} — what happened, with ms; read it first.`,
                      `To understand it: understand_tool { path: "${finished.file}", prompt: "<question>" }; a transcript: video_tool extract-audio ${finished.file} --out words.wav, then asr_tool transcribe words.wav`,
                    ].join('\n'),
                    [],
                    [],
                    { hidden: true, origin: 'system', midStreamDelivery: 'steer' },
                  ).catch((error) => {
                    sessionLog.error('[recording] failed to report a finished recording', { sessionId: sid, error })
                  })
                }).catch(() => {
                  // The window, or the whole runtime, went away with the recording in it.
                })
              }

              return result
            },
            stopRecording: async ({ tabId }) => bpm.stopRecordingForSession(sid, tabId),
            // A `.drawio` document → SVG, an editable SVG, a PNG or a page. The document is read
            // here — the workspace is where this runs, and only its text has to travel to the
            // engine — and drawn by the pane side. `out` is the whole difference between looking
            // and keeping, exactly as it is for a recording's frames.
            //
            // The read goes through `drawioDocument`, so what travels is the *document*: a file that
            // is an exported SVG (a drawing with its document inside) is read back out of it, and the
            // engine is never handed a wrapper it would have to unwrap itself.
            exportDrawio: async ({ path, format, out, page, scale, theme }) => {
              if (!existsSync(path)) {
                throw new Error(`No diagram at ${path}.`)
              }
              const rendered = await bpm.renderDrawio({
                xml: drawioDocument(await readFile(path, 'utf-8')),
                format,
                ...(page !== undefined ? { page } : {}),
                ...(scale !== undefined ? { scale } : {}),
                theme: theme ?? 'auto',
              })

              if (!out) return { ...rendered, path: null }

              const target = resolve(out)
              await mkdir(dirname(target), { recursive: true })
              await writeFile(target, rendered.bytes)
              return { ...rendered, path: target }
            },
            // The same read as `exportDrawio`, and nothing else: `drawio_tool pages` lists what a
            // document holds, which is a question about the file and no reason to involve a window.
            listDrawioPages: async ({ path }) => {
              if (!existsSync(path)) {
                throw new Error(`No diagram at ${path}.`)
              }
              return drawioPages(await readFile(path, 'utf-8'))
            },
            releaseControl: async (requestedInstanceId) => {
              if (requestedInstanceId === 'all') {
                const before = await bpm.listInstancesAsync()
                const beforeActive = before.filter((w) => !!w.agentControlActive).length
                bpm.clearAgentControl(sid)
                const after = await bpm.listInstancesAsync()
                const afterActive = after.filter((w) => !!w.agentControlActive).length
                const released = afterActive < beforeActive

                sessionLog.info(`[browser-pane] lifecycle release-all session=${sid} overlays=${beforeActive}->${afterActive}`)

                return {
                  action: released ? 'released' : 'noop',
                  requestedInstanceId,
                  affectedIds: released ? before.filter((w) => !!w.agentControlActive).map((w) => w.id) : [],
                  reason: released ? undefined : 'No active overlay was found for this session.',
                }
              }

              const resolution = await resolveLifecycleWindowTarget(requestedInstanceId)
              if (!resolution.target) {
                sessionLog.info(`[browser-pane] lifecycle release session=${sid} requested=${requestedInstanceId ?? 'auto'} result=noop reason=${resolution.reason}`)
                return {
                  action: 'noop',
                  requestedInstanceId,
                  affectedIds: [],
                  reason: resolution.reason,
                }
              }

              const result = bpm.clearAgentControlForInstance(resolution.target.id, sid)
              const action = result.released ? 'released' : 'noop'
              sessionLog.info(`[browser-pane] lifecycle release session=${sid} requested=${requestedInstanceId ?? 'auto'} resolved=${resolution.target.id} result=${action} reason=${result.reason ?? 'none'}`)

              return {
                action,
                requestedInstanceId,
                resolvedInstanceId: resolution.target.id,
                affectedIds: result.released ? [resolution.target.id] : [],
                reason: result.reason,
              }
            },
            // Tabs, not windows: this session's window holds them, and a command
            // acts on this conversation's cursor tab unless it names one with `--tab`.
            // Creating a tab is the one tab operation that may open a
            // window — there is nothing to add a tab to otherwise — so it goes
            // through the same resolver every browser command uses.
            //
            // Everything reached through here was asked for by the agent, so the
            // tab says whose work it is: `by` is stamped here
            // rather than at each call site, because a caller that forgot would
            // leave the agent's own tab looking like the user's — and "leave other
            // people's tabs alone" is decided from that field.
            createTab: async (options) => {
              // A window, not a tab: this is the one command a conversation with no tab of its
              // own can still run.
              const instanceId = await resolveWorkspaceWindow()
              return await bpm.createTabAsync(instanceId, {
                ...options,
                // A blank tab the person has seen is theirs — "new tab" means one more there.
                // A window nobody has seen yet (opened by this call or by the turn's control
                // overlay) has only its birth tab, and taking it is what keeps that window at
                // one tab instead of leaving an orphan beside it. The browser side decides,
                // from `hasBeenShown`.
                reuseUntouchedWindow: true,
                belongsTo: work,
              })
            },
            /**
             * Hand a tab to another conversation — the orchestrator's half of "a DAG's nodes each
             * get their own tab".
             *
             * Checked here rather than in the browser because only this side knows the sessions:
             * the tab has to be one this conversation owns (the browser side checks that), and the
             * receiver has to be a conversation this one spawned (any depth) or one of the same
             * task — not any session in the workspace. A tab is not a thing to push into somebody
             * else's conversation.
             *
             * The receiver's **work** is resolved here too, and passed whole: whether the new tab
             * belongs to a conversation or to a DAG node is a fact about the session being handed
             * to, which the browser side has no way to look up.
             */
            assignTab: async (tabId, targetSessionId) => {
              const located = await findTabWindow(tabId)
              if (!located) {
                throw new Error(`No browser window has a tab "${tabId}". "tabs" lists them. "navigate <url>" or "tab-new <url>" opens one.`)
              }
              const instanceId = located.instanceId
              const target = this.sessions.get(targetSessionId)
              if (!target || target.workspace.id !== workspaceId) {
                throw new Error(
                  `"${targetSessionId}" is not a conversation in this workspace, so it cannot be given a tab of this window. ` +
                  '"spawn-session" (or the task\'s own report) says which child sessions exist.',
                )
              }
              if (targetSessionId === sid) {
                throw new Error('A tab cannot be handed to the conversation that already has it.')
              }
              // A child of this conversation (any depth), or a session of the same task. Anything
              // else is another conversation's business.
              let ancestorId = target.parentSessionId
              let isDescendant = false
              const visited = new Set<string>()
              while (ancestorId && !visited.has(ancestorId)) {
                if (ancestorId === sid) {
                  isDescendant = true
                  break
                }
                visited.add(ancestorId)
                ancestorId = this.sessions.get(ancestorId)?.parentSessionId
              }
              if (!isDescendant && !sameTask(workOfSession(target), work)) {
                throw new Error(
                  `"${targetSessionId}" was not spawned by this conversation and is not part of this task, so it cannot be given this tab. ` +
                  'Hand a tab to a child session you spawned ("spawn-session"), or let the task orchestrate its own.',
                )
              }
              bpm.assignTab(instanceId, tabId, workOfSession(target), work)
            },
            targetTab: async (tabId) => {
              const located = await findTabWindow(tabId)
              if (!located) {
                throw new Error(`No browser window has a tab "${tabId}". "tabs" lists them. "navigate <url>" or "tab-new <url>" opens one.`)
              }
              const { instanceId, tab } = located
              // Checked on the *named* tab, before anything is written: naming somebody else's
              // work is refused here rather than after the window has been repointed at it.
              assertTabUsable(tab)
              // Naming a tab is how a conversation says "this is where I work from" — the cursor
              // moves with it, so the rest of the command (and the next one, and the one after the
              // person clicks around) stays on this tab. Nothing is shown:
              // the window is shared, and the person reading another of its tabs is not the
              // command's to move (第十二轮).
              bpm.setSessionTab(instanceId, tabId, sid)
            },
            activateTab: async (tabId, options) => {
              const located = await findTabWindow(tabId)
              if (!located) {
                throw new Error(`No browser window has a tab "${tabId}". "tabs" lists them. "navigate <url>" or "tab-new <url>" opens one.`)
              }
              const { instanceId, tab } = located
              // Checked on the *named* tab, before the window is moved to it: showing somebody
              // else's work is refused here rather than after the switch.
              assertTabUsable(tab)
              // The one command that moves the window's tab, because that is what it is called
              // (`tab-show`): every other command works where its tab is, behind the person's if
              // they are reading another one (第十二轮) — and a tab brought up is a tab about to
              // be worked on, so the cursor goes with it too.
              bpm.setSessionTab(instanceId, tabId, sid)
              // …except for a child session, which takes the tab as its own without moving what
              // the person sees. Said out loud rather than done quietly:
              // the answer to "show it to them" is about the person's view.
              if (isChildSession) return { movedView: false }
              // Showing a tab to the person is not unlocking it: they can look while the
              // conversation goes on working there. `--handover` is the other request — "you
              // take it from here" — and only then do the overlay and the hold go, before the
              // tab comes up so they see the page rather than a shield that is about to leave.
              if (options?.handover) bpm.clearAgentControlForInstance(instanceId, sid)
              bpm.activateTab(instanceId, tabId)
              // The window is deliberately **not** brought to the front. Raising it steals the
              // person's screen and focus with no explanation; the conversation's reply is the
              // prompt ("the browser is on tab X — I need you to …"), and the top bar's browser
              // badge is how they open it themselves. Same rule as every other command: an
              // automatic action does not move the person's view.
              return { movedView: true }
            },
            closeTab: async (tabId) => {
              const located = await findTabWindow(tabId)
              if (!located) {
                throw new Error(`No browser window has a tab "${tabId}". "tabs" lists them.`)
              }
              const { instanceId, tab: target } = located
              assertTabIsMineToClose(target)
              assertTabUnlocked(target)
              bpm.closeTab(instanceId, tabId)
              // Read back rather than assume: closing the last tab takes the
              // window with it, and that is worth saying rather than leaving the
              // caller to find out on its next command.
              const remaining = await bpm.listTabsAsync(instanceId).catch(() => [])
              return { remaining: remaining.length }
            },
            listTabs: async () => {
              // Every window of this workspace, unless `--profile` names one. A conversation can
              // hold tabs in several profiles at once, and `tabs` is how it finds them again —
              // so the list carries the window (`instanceId`) and its profile (`profileName`)
              // beside each id, which is what makes a colliding `tab-1` nameable.
              const windows = (await sessionWindows())
                .filter((window) => !profileId || profileOf(window) === profileId)
              const tabs: BrowserTabInfo[] = []
              for (const window of windows) {
                const listed = await bpm.listTabsAsync(window.id).catch(() => [])
                for (const tab of listed) {
                  tabs.push({
                    ...tab,
                    instanceId: window.id,
                    profileName: profileNameOf(profileOf(window)),
                  })
                }
              }
              return tabs
            },
            waitForIdle: async (timeoutMs = 5_000) => {
              const instanceId = await resolveWorkspaceWindowId()
              if (!instanceId) return true
              const deadline = Date.now() + timeoutMs
              // The same tab `pickCommandTarget` gives this session's commands — read,
              // not assigned: waiting must not take a tab or move a cursor.
              while (Date.now() < deadline) {
                const tabs = await bpm.listTabsAsync(instanceId).catch(() => [])
                const target = pickCommandTarget(tabs, sid)
                // `documentLoading` matters for the one document the bar draws no spinner
                // for — our own error page: a reader must wait for it, or it reads
                // Chromium's blank failure page in the meantime.
                if (!target || (!target.isLoading && !target.documentLoading)) return true
                await new Promise((resolve) => setTimeout(resolve, 100))
              }
              return false
            },
            detectChallenge: async () => {
              const { instanceId, tabId } = await resolveCommandTarget('browser_detect_challenge')
              return bpm.detectSecurityChallenge(instanceId, tabId)
            },
            // `--profile`: the same surface, bound to one profile. Present on a scoped surface too,
            // so a command that names a profile twice (or a host that asks) still resolves.
            withProfile: (ref: string) => buildBrowserPaneFns(resolveProfileIdOrThrow(ref), bpm),
            listProfiles: async () => getBrowserProfiles().map(({ id, name }) => ({ id, name })),
          } satisfies BrowserPaneFns
        }

        /**
         * The profile a `--profile` names, by display name or id.
         *
         * Only the host knows the registry, so this is where a name becomes an id — before any
         * command runs, so a typo is refused with the profiles that exist rather than turning
         * into a window nobody meant to open.
         */
        const resolveProfileIdOrThrow = (ref: string): string => {
          const profiles = getBrowserProfiles()
          const match = resolveBrowserProfileRef(ref, profiles)
          if (match) return match.id
          const known = profiles.map((profile) => `${profile.name} (${profile.id})`).join(', ')
          throw new Error(`No browser profile "${ref}". Profiles: ${known}.`)
        }

        mergeSessionScopedToolCallbacks(sid, {
          browserPaneFns: buildBrowserPaneFns(),
          // An anchored edit inside the editor showing a document — addressed to the connection
          // that reported it open. `null` when nothing is showing it, and `office_tool` says so
          // rather than writing behind an absent editor.
          officeApplyEditFn: async (path, edit) => {
            const server = this.rpcServer
            if (!server) return null
            return requestOfficeEdit(server, path, edit)
          },

          // "Draw page n of this document" — the same capture a poster takes, installed by the
          // process that owns a renderer (`setOfficePageCapture`: the app's hidden window, or a
          // hub's launcher). Unset on a host that cannot open an editor, and `render` then prints
          // the page as it always did.
          // `html_tool shot` — a page drawn by the same owner of the browser, its scripts run.
          // `markdown_tool shot` — the app's own renderer draws the file (a `.md` has no editor).
          officeMarkdownShotFn: async ({ path, width, height, outDir }) => {
            const shot = officeMarkdownShot()
            if (!shot) return []
            return shot({ path, width, height, outDir })
          },
          officeWebShotFn: async ({ path, width, height, outDir, scheme }) => {
            const shot = officeWebShot()
            if (!shot) return []
            return shot({ path, width, height, outDir, ...(scheme ? { scheme } : {}) })
          },
          officeCapturePagesFn: async ({ path, page, outDir, target }) => {
            const capture = officePageCapture()
            if (!capture) return []
            const app = captureAppFor(path)
            if (!app) return []
            return capture({ app, path, page, outDir, ...(target ? { target } : {}) })
          },
          // "Save what you are holding, now" — asked before the agent reads anything, so a
          // document somebody is typing into is not silently behind its own file.
          documentFlushFn: async (paths) => {
            const server = this.rpcServer
            if (!server) return paths.map((path) => ({ path, ok: false }))
            return requestDirtyDocumentFlush(server, paths)
          },
          // The device door: shell/files reach the named device through the RPC bridge, and a
          // nested `browser` command is bound to that device's own manager rather than to this
          // server's browser.
          deviceFns: this.createDeviceToolFns(managed.workspace.id, (clientId) =>
            buildBrowserPaneFns(undefined, this.browserPaneManagerForClient(sid, clientId))),
          // The desktop door is its own tool (`computer_tool`), not a device capability: the device
          // door answers "which machine", this one answers "this machine's GUI".
          getComputerPaneFns: () => this.requireComputerPaneFns(sid),
          // The phone is the same shape of door: resolved per call, absent when unplugged.
          getAndroidPaneFns: () => this.requireAndroidPaneFns(sid),
        })
      }

      // Whether a tool list should offer `device_tool` at all. Registered outside the pane block
      // because the question needs no pane — a hub with no browser still pairs machines, and a hub
      // that has never paired one should not pay for the door's brief every turn.
      mergeSessionScopedToolCallbacks(managed.id, {
        hasDevicesFn: () => this.hasPairedDevices(),
        // Whether this session's sources publish resources / prompts, asked of the connect-time
        // probe. Both answer `false` until something has actually been published, which is what
        // keeps two empty doors out of every conversation that only has tool-shaped sources. The
        // callbacks read `managed.mcpPool` at call time: a source added later is asked on the next
        // message, and the surface's latch then keeps the door.
        hasSourceResourcesFn: () => managed.mcpPool?.hasResources() ?? false,
        hasSourcePromptsFn: () => managed.mcpPool?.hasPrompts() ?? false,
      })

      // Signal that the agent instance is ready (unblocks title generation)
      managed.agentReadyResolve?.()

      // Set up permission handler to forward requests to renderer
      // Guarded-mode risk check (decision model, toggle `guardedMode`), used only while the
      // session is in Guarded mode. Only sessions with someone to answer a prompt are checked:
      // automations, task runs and hidden/mini sessions run unattended, so they run as Execute.
      managed.agent.guardedModeCheck = buildGuardedModeCheck({
        sessionId: managed.id,
        log: (line) => sessionLog.info(line),
        isInteractive: () => isAttendedSession(managed),
      })

      managed.agent.onPermissionRequest = (request: {
        requestId: string;
        toolName: string;
        command?: string;
        description: string;
        type?: 'bash' | 'file_write' | 'mcp_mutation' | 'api_mutation' | 'admin_approval';
        appName?: string;
        reason?: string;
        impact?: string;
        requiresSystemPrompt?: boolean;
        rememberForMinutes?: number;
        commandHash?: string;
        approvalTtlSeconds?: number;
        canRemember?: boolean;
      }) => {
        sessionLog.info(`Permission request for session ${managed.id}:`, request.command)
        let brokerMetadata: {
          commandHash?: string
          approvalTtlSeconds?: number
        } = {}

        if (request.type === 'admin_approval' && request.command) {
          const brokerRequest = this.privilegedExecutionBroker.createRequest({
            requestId: request.requestId,
            sessionId: managed.id,
            command: request.command,
            reason: request.reason,
            impact: request.impact,
            approvalTtlSeconds: request.approvalTtlSeconds,
          })

          brokerMetadata = {
            commandHash: brokerRequest.commandHash,
            approvalTtlSeconds: brokerRequest.approvalTtlSeconds,
          }
        }

        const effectiveCommandHash = brokerMetadata.commandHash ?? request.commandHash

        this.pendingPermissionRequests.set(request.requestId, {
          sessionId: managed.id,
          type: request.type,
          commandHash: effectiveCommandHash,
        })

        // Loop mode runs on its own: a confirmation is approved here instead of pausing the
        // loop for a person. The normal response path is used so admin approvals still go
        // through the broker.
        if (managed.mode === 'loop' && isAttendedSession(managed)) {
          const delivered = this.respondToPermission(managed.id, request.requestId, true, false)
          sessionLog.info(`Loop mode auto-approved permission request ${request.requestId} (${request.toolName}): delivered=${delivered}`)
          return
        }

        if (request.type === 'admin_approval' && effectiveCommandHash && this.hasActiveAdminRememberApproval(managed.id, effectiveCommandHash)) {
          const brokerResult = this.privilegedExecutionBroker.resolveApproval(request.requestId, true, {
            expectedCommandHash: effectiveCommandHash,
          })

          this.pendingPermissionRequests.delete(request.requestId)

          if (brokerResult.ok) {
            this.privilegedExecutionBroker.auditEvent('privileged_auto_approved_remember_window', {
              sessionId: managed.id,
              requestId: request.requestId,
              commandHash: effectiveCommandHash,
            })
            const liveAgent = managed.agent
            if (liveAgent) {
              liveAgent.respondToPermission(request.requestId, true, false)
              return
            }
          }

          sessionLog.warn(`Remember-window auto-approval skipped for ${request.requestId}: ${brokerResult.reason}`)
        }

        const emitPrompt = (risks?: PermissionRisk[] | null) => {
          this.sendEvent({
            type: 'permission_request',
            sessionId: managed.id,
            request: {
              ...request,
              ...brokerMetadata,
              ...(risks && risks.length > 0 ? { risks } : {}),
              sessionId: managed.id,
            }
          }, managed.workspace.id)
        }

        // Admin prompts already explain reason and impact; everything else may get risk badges
        // from the decision model (toggle `riskBadges`). The prompt waits for them (bounded by the
        // background deadline). It is dropped if, meanwhile, the request was answered, the session
        // was stopped or deleted, or the agent was rebuilt; the agent side is then denied so nothing
        // waits on it. A new turn alone does not drop it: keep-alive background agents still wait.
        if (request.type === 'admin_approval' || !this.decisionFeatureActive('riskBadges')) {
          emitPrompt()
        } else {
          const askedIn = { agent: managed.agent, stopEpoch: managed.stopEpoch ?? 0 }
          void assessPermissionRisks(
            { toolName: request.toolName, description: request.description, command: request.command },
            { sessionId: managed.id, log: (line) => sessionLog.info(line) },
          ).catch(() => null).then((risks) => {
            if (!this.pendingPermissionRequests.has(request.requestId)) return
            const stale = managed.agent !== askedIn.agent || (managed.stopEpoch ?? 0) !== askedIn.stopEpoch
              || this.sessions.get(managed.id) !== managed
            if (stale) {
              this.pendingPermissionRequests.delete(request.requestId)
              try {
                askedIn.agent?.respondToPermission(request.requestId, false, false)
              } catch (e) {
                sessionLog.warn(`Denying dropped permission request ${request.requestId} failed:`, e)
              }
              sessionLog.info(`Permission request ${request.requestId} dropped: stopped or rebuilt while risk badges were computed`)
              return
            }
            emitPrompt(risks)
          })
        }
      }

      // Note: Credential requests now flow through onAuthRequest (unified auth flow)
      // The legacy onCredentialRequest callback has been removed from CraftAgent
      // Auth refresh for mid-session token expiry is handled by the error handler in sendMessage
      // which destroys/recreates the agent to get fresh credentials

      // Set up mode change handlers
      managed.agent.onPermissionModeChange = (mode) => {
        if (managed.permissionMode === mode) {
          return
        }

        managed.permissionMode = mode
        const diagnostics = getPermissionModeDiagnostics(managed.id)
        managed.previousPermissionMode = diagnostics.previousPermissionMode
        sessionLog.info('Permission mode changed (agent callback)', {
          sessionId: managed.id,
          permissionMode: mode,
          modeVersion: diagnostics.modeVersion,
          changedBy: diagnostics.lastChangedBy,
          changedAt: diagnostics.lastChangedAt,
        })
        this.sendEvent({
          type: 'permission_mode_changed',
          sessionId: managed.id,
          permissionMode: managed.permissionMode,
          modeVersion: diagnostics.modeVersion,
          changedBy: diagnostics.lastChangedBy,
          changedAt: diagnostics.lastChangedAt,
          previousPermissionMode: diagnostics.previousPermissionMode,
          transitionDisplay: diagnostics.transitionDisplay,
        }, managed.workspace.id)
      }

      // Wire up onPlanSubmitted to add plan message to conversation
      managed.agent.onPlanSubmitted = async (planPath) => {
        sessionLog.info(`Plan submitted for session ${managed.id}:`, planPath)
        try {
          // Read the plan file content
          const planContent = await readFile(planPath, 'utf-8')

          // Mark the SubmitPlan tool message as completed (it won't get a tool_result due to forceAbort)
          const submitPlanMsg = managed.messages.find(
            m => m.toolName?.includes('SubmitPlan') && m.toolStatus === 'executing'
          )
          if (submitPlanMsg) {
            submitPlanMsg.toolStatus = 'completed'
            submitPlanMsg.content = 'Plan submitted for review'
            submitPlanMsg.toolResult = 'Plan submitted for review'
          }

          // Create a plan message
          const planMessage = {
            id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            role: 'plan' as const,
            content: planContent,
            timestamp: this.monotonic(),
            planPath,
          }

          // Add to session messages
          managed.messages.push(planMessage)

          // Update lastMessageRole for badge display
          managed.lastMessageRole = 'plan'

          // Send event to renderer
          this.sendEvent({
            type: 'plan_submitted',
            sessionId: managed.id,
            message: planMessage,
          }, managed.workspace.id)

          // Interrupt execution - plan presentation is a stopping point
          // The user needs to review and respond before continuing
          if (managed.isProcessing && managed.agent) {
            sessionLog.info(`Interrupting for plan submission in session ${managed.id}`)
            managed.agent.interruptForHandoff(AbortReason.PlanSubmitted)
            this.recoverPendingSteers(managed)
            this.setProcessing(managed, false)

            // Release browser overlay + driven-by marks because the agent is no longer running.
            // Plan submission pauses execution until user review, so the window should not be held.
            await releaseBrowserOnForcedStop(
              (sid) => this.getBrowserPaneManagerForSession(sid),
              managed.id,
            )

            // Send complete event so renderer knows processing stopped (include tokenUsage for real-time updates)
            this.sendEvent({ type: 'complete', sessionId: managed.id, tokenUsage: managed.tokenUsage, backgroundTasksAlive: this.keepBackgroundTasksAlive }, managed.workspace.id)

            // Persist session state
            this.persistSession(managed)

            // Loop mode keeps going on its own: the plan is accepted on the person's behalf so
            // execution continues instead of waiting for a review click.
            if (managed.mode === 'loop' && isAttendedSession(managed)) {
              setImmediate(() => {
                if (this.sessions.get(managed.id) !== managed || managed.mode !== 'loop') return
                void this.acceptPlan(managed.id, planPath).catch((err) => {
                  sessionLog.error(`Loop mode failed to accept plan for session ${managed.id}:`, err)
                })
              })
            }
          }
        } catch (error) {
          sessionLog.error(`Failed to read plan file:`, error)
        }
      }

      // Wire up onAuthRequest to add auth message to conversation and pause execution
      managed.agent.onAuthRequest = (request) => {
        sessionLog.info(`Auth request for session ${managed.id}:`, request.type, request.sourceSlug)

        // Create auth-request message
        const authMessage: Message = {
          id: generateMessageId(),
          role: 'auth-request',
          content: this.getAuthRequestDescription(request),
          timestamp: this.monotonic(),
          authRequestId: request.requestId,
          authRequestType: request.type,
          authSourceSlug: request.sourceSlug,
          authSourceName: request.sourceName,
          authStatus: 'pending',
          // Copy type-specific fields for credentials
          ...(request.type === 'credential' && {
            authCredentialMode: request.mode,
            authLabels: request.labels,
            authDescription: request.description,
            authHint: request.hint,
            authHeaderName: request.headerName,
            authHeaderNames: request.headerNames,
            authSourceUrl: request.sourceUrl,
            authPasswordRequired: request.passwordRequired,
          }),
        }

        // Add to session messages
        managed.messages.push(authMessage)

        // Store pending auth request for later resolution
        managed.pendingAuthRequestId = request.requestId
        managed.pendingAuthRequest = request

        // Interrupt execution (like SubmitPlan)
        if (managed.isProcessing && managed.agent) {
          sessionLog.info(`Interrupting for auth request in session ${managed.id}`)
          managed.agent.interruptForHandoff(AbortReason.AuthRequest)
          this.recoverPendingSteers(managed)
          this.setProcessing(managed, false)

          // Release browser overlay + driven-by marks because the agent is paused awaiting user auth.
          void releaseBrowserOnForcedStop(
            (sid) => this.getBrowserPaneManagerForSession(sid),
            managed.id,
          )

          // Send complete event so renderer knows processing stopped (include tokenUsage for real-time updates)
          this.sendEvent({ type: 'complete', sessionId: managed.id, tokenUsage: managed.tokenUsage, backgroundTasksAlive: this.keepBackgroundTasksAlive }, managed.workspace.id)
        }

        // Emit auth_request event to renderer
        this.sendEvent({
          type: 'auth_request',
          sessionId: managed.id,
          message: authMessage,
          request: request,
        }, managed.workspace.id)

        // Persist session state
        this.persistSession(managed)

        // OAuth flow is client-driven via performOAuth() (preload).
        // The UI calls window.electronAPI.performOAuth() when user clicks "Sign in".
      }

      // Wire up onSpawnSession to create independent sessions from agent tool calls
      managed.agent.onSpawnSession = async (request) => {
        sessionLog.info(`Spawn session request from session ${managed.id}:`, request.name || '(unnamed)')

        // The model picks the child's mode; it may be as strict as it likes but never looser
        // than this session's effective mode, or an Ask session could spawn an Execute child
        // without a prompt.
        const parentMode = getPermissionMode(managed.id)
        const permissionMode = clampPermissionMode(request.permissionMode, parentMode)
        if (request.permissionMode && permissionMode !== request.permissionMode) {
          sessionLog.warn(`Spawn session: lowered requested mode ${request.permissionMode} to ${permissionMode} (parent ${managed.id} runs in ${parentMode})`)
        }

        const session = await this.createSession(managed.workspace.id, {
          name: request.name,
          llmConnection: request.llmConnection ?? managed.llmConnection,
          model: request.model ?? managed.model,
          enabledSourceSlugs: request.enabledSourceSlugs ?? managed.enabledSourceSlugs,
          permissionMode,
          thinkingLevel: request.thinkingLevel ?? managed.thinkingLevel,
          labels: request.labels ?? managed.labels,
          workingDirectory: request.workingDirectory,
          projectId: request.projectId ?? managed.projectId,
          // A subtask of a session working in a mode keeps working in it.
          mode: managed.mode,
          // Masking is inherited, not re-resolved: a child born under a looser policy would
          // read files and send them out while its parent is masked.
          ...(managed.masking ? { masking: managed.masking } : {}),
          // …and in the same browser profile, like its working directory: a child that fell back
          // to the workspace default would land in another profile's window than its parent's.
          ...(managed.browserProfile ? { browserProfile: managed.browserProfile } : {}),
          // The same phone too: a subtask that picked "whichever is attached" could drive a
          // different device than the conversation that spawned it.
          ...(managed.androidSerial ? { androidSerial: managed.androidSerial } : {}),
          // Spawned sessions become subtasks of the spawning session.
          parentSessionId: managed.id,
          // Nobody watches a session an automation, task or CLI run spawns either.
          unattended: !isAttendedSession(managed) || undefined,
        })

        // Build FileAttachment[] from paths (if any)
        let fileAttachments: FileAttachment[] | undefined
        if (request.attachments?.length) {
          const attachments: FileAttachment[] = []
          for (const a of request.attachments) {
            try {
              const extraDirs = getWorkspaceAllowedDirs(managed.workspace.id, { sessionManager: this })
              if (request.workingDirectory) extraDirs.push(request.workingDirectory)
              const safePath = await validateFilePath(a.path, extraDirs)
              const attachment = readFileAttachment(safePath)
              if (attachment) {
                if (a.name) attachment.name = a.name
                attachments.push(attachment)
              } else {
                sessionLog.warn(`Spawn session: attachment not found: ${a.path}`)
              }
            } catch (error) {
              const message = error instanceof Error ? error.message : String(error)
              sessionLog.warn(`Spawn session: blocked attachment path ${a.path}: ${message}`)
            }
          }
          if (attachments.length > 0) fileAttachments = attachments
        }

        // (session_created is emitted by createSession above.)

        // Fire and forget — send the message but don't await completion
        this.sendMessage(session.id, request.prompt, fileAttachments).catch(err => {
          sessionLog.error(`Failed to send message to spawned session ${session.id}:`, err)
        })

        return {
          sessionId: session.id,
          name: session.name || request.name || session.id,
          status: 'started' as const,
          connection: session.llmConnection,
          model: session.model,
        }
      }

      // Wire up session self-management tools (set_session_labels, set_session_status, etc.)
      mergeSessionScopedToolCallbacks(managed.id, {
        // A host with no window still draws diagrams and decodes recordings, through the renderer
        // it staged (`CRAFT_RENDER_CLI`). Registered here rather than with the pane callbacks: a
        // hub has no pane, and neither of these two needs one. The desktop leaves the variable
        // unset and keeps using its own drawio and its hidden window, one hop instead of two.
        ...(renderCli
          ? {
              drawioRenderFns: createDrawioCliFns({ command: renderCli }),
              recordingFns: createRecordingCliFns({ command: renderCli }),
            }
          : {}),
        // Which model reads images for this session (`call_llm`, and the library's describe
        // action). Re-resolved per call so switching connection or model between calls is honoured.
        getImageModelFn: () => {
          const ctx = resolveBackendContext({
            sessionConnectionSlug: managed.llmConnection,
            workspaceDefaultConnectionSlug: loadWorkspaceConfig(managed.workspace.rootPath)?.defaults?.defaultLlmConnection,
            managedModel: managed.model,
          })
          return ctx.connection ? resolveImageModel(ctx.connection, ctx.resolvedModel) : undefined
        },
        notifyBackgroundResultFn: (message: string) => {
          // A render started by `timeline_tool export` settles after its tool call returned. An idle
          // conversation is woken with a hidden follow-up so the agent can say the film is ready;
          // one already mid-turn is left alone — it can poll `export --status` rather than be
          // steered off the answer it is writing.
          const current = this.sessions.get(managed.id)
          if (!current || current.isProcessing) return
          void this.sendMessage(managed.id, message, [], [], { hidden: true, origin: 'system', midStreamDelivery: 'steer' }).catch((error) => {
            sessionLog.error('[timeline-export] could not surface a finished export:', error)
          })
        },
        setSessionLabelsFn: async (sessionId: string | undefined, labels: string[]) => {
          await this.setSessionLabels(sessionId ?? managed.id, labels)
        },
        setSessionStatusFn: async (sessionId: string | undefined, status: string) => {
          await this.setSessionStatus(sessionId ?? managed.id, status as SessionStatus)
        },
        // archive_session — archive/unarchive ANOTHER session by ID. Scoped to the
        // invoking session's workspace and blocked mid-turn (guard logic lives in
        // archive-guards.ts so it is unit-testable); delegates to the existing
        // archive/unarchive methods (which persist + emit events).
        archiveSessionFn: async (sessionId: string, archived: boolean) => {
          const target = this.sessions.get(sessionId)
          const guardError = validateArchiveTarget(
            target ? { workspaceId: target.workspace.id, isProcessing: target.isProcessing } : undefined,
            managed.workspace.id,
            sessionId,
            archived
          )
          if (guardError) throw new Error(guardError)
          if (archived) {
            await this.archiveSession(sessionId)
          } else {
            await this.unarchiveSession(sessionId)
          }
        },
        // create_task — create a Task (board card + task.yaml + orchestrator session)
        // WITHOUT running it. Spec building happens here (not in session-tools-core,
        // which must stay dependency-free of @craft-agent/shared); the creation flow
        // itself is createTaskFromSpec, shared verbatim with the tasks:create RPC.
        createTaskFn: async (input) => {
          const ws = managed.workspace
          // Match spawn_session: an explicit project wins, otherwise keep newly
          // captured work in the project that owns the invoking session.
          const projectId = resolveCreateTaskProjectId(input.projectId, managed.projectId)
          // Slug is derived from the title and must never overwrite an existing task
          // (unlike the TaskEditor, where re-saving the same slug is the edit flow).
          const slug = uniqueTaskSlug(input.title, new Set(listTaskSlugs(ws.rootPath)))

          // Fail-soft reference checks: unknown slugs warn, they don't block creation
          // (matching the finish() philosophy in the tasks:create handler).
          const warnings: string[] = []
          if (input.sources?.length) {
            const available = new Set(loadWorkspaceSources(ws.rootPath).map(s => s.config.slug))
            const missing = input.sources.filter(s => !available.has(s))
            if (missing.length) warnings.push(`Unknown sources (kept in the spec, but they don't exist in this workspace): ${missing.join(', ')}`)
          }
          if (input.skills?.length) {
            // loadAllSkills matches dispatch-time [skill:slug] resolution (global + workspace).
            const available = new Set(loadAllSkills(ws.rootPath).map(s => s.slug))
            const missing = input.skills.filter(s => !available.has(s))
            if (missing.length) warnings.push(`Unknown skills (kept in the spec, but they don't exist in this workspace): ${missing.join(', ')}`)
          }

          // A spec requires ≥1 node; synthesize the single executable node from the
          // description. Multi-node DAG authoring stays with the TaskEditor/generate flow.
          const parsed = parseTaskSpec({
            id: slug,
            title: input.title,
            goal: input.description,
            ...(input.acceptanceCriteria ? { acceptance_criteria: input.acceptanceCriteria } : {}),
            ...(projectId ? { project: projectId } : {}),
            ...(input.workingDirectory ? { cwd: input.workingDirectory } : {}),
            ...(input.sources?.length ? { sources: input.sources } : {}),
            ...(input.skills?.length ? { skills: input.skills } : {}),
            ...(input.model || input.llmConnection
              ? { defaults: { ...(input.model ? { model: input.model } : {}), ...(input.llmConnection ? { llmConnection: input.llmConnection } : {}) } }
              : {}),
            nodes: [{ id: 'main', title: input.title, prompt: input.description }],
          })
          if (!parsed.success) {
            throw new Error(`Invalid task spec: ${parsed.error.issues.map(i => i.message).join('; ')}`)
          }

          const created = await createTaskFromSpec(this, ws.id, ws.rootPath, parsed.data, {
            // Which conversation asked for this. Read back by Craft Bot's workbench (a task is not
            // a child session, so `parentSessionId` cannot carry it — see the schema's note).
            createdBy: managed.id,
          })
          return { ...created, warnings: [...warnings, ...created.warnings] }
        },
        // Tweaks tools (list_tweaks/get_tweak/create_tweak/update_tweak/delete_tweak) —
        // the standing edits that run on pages nobody here owns. A
        // mutation writes files in the workspace, so it is an out-of-band edit as far as
        // the watcher is concerned: the poke is the same, and for the same
        // reason (files are the truth, and the watcher is how the app hears about them).
        tweaks: buildTweaksToolCallbacks({
          workspaceRootPath: managed.workspace.rootPath,
          log: (message: string) => sessionLog.info(message),
          onTweaksMutated: async (tweakSlug: string) => {
            this.notifyConfigFileChange(managed.workspace.rootPath, `tweaks/${tweakSlug}/tweak.json`)
          },
        }),
        // MCP source resources & prompts (source_list_resources/source_read_resource/
        // source_list_prompts/source_get_prompt). Pool and enabled sources are read
        // at call time: getOrCreateAgent replaces the pool when it recreates the agent.
        mcpSources: buildMcpSourceToolCallbacks({
          getPool: () => managed.mcpPool,
          getEnabledSourceSlugs: () => managed.enabledSourceSlugs,
        }),
        // Decision model (`decide`) — always wired; the callback re-checks the
        // Settings switch, the feature toggle and the key on every call, so an
        // agent that still advertises the tool after the user disabled it gets
        // a clear "not enabled" answer instead of a stale client.
        decide: buildDecisionToolCallbacks({
          sessionId: managed.id,
          log: (message: string) => sessionLog.info(message),
        }),
        getSessionInfoFn: (sessionId?: string) => {
          const targetId = sessionId ?? managed.id
          const session = this.sessions.get(targetId)
          if (!session) return null
          return {
            id: session.id,
            name: session.name ?? session.id,
            labels: session.labels ?? [],
            status: session.sessionStatus ?? 'todo',
            permissionMode: session.permissionMode ?? 'ask',
            createdAt: session.createdAt ?? 0,
            workingDirectory: session.workingDirectory,
            projectId: session.projectId,
            llmConnection: session.llmConnection,
            model: session.model,
            isActive: session.agent != null,
            // The machine state, which `status` (a kanban column a person sets) cannot answer:
            // "has it finished?" is `isProcessing === false && lastMessageRole === 'assistant'`.
            isProcessing: session.isProcessing,
            lastMessageRole: session.lastMessageRole,
          }
        },
        listSessionsFn: (options) => {
          const DEFAULT_LIMIT = 20
          const MAX_LIMIT = 100
          const limit = Math.min(options?.limit ?? DEFAULT_LIMIT, MAX_LIMIT)
          const offset = options?.offset ?? 0

          let sessions = this.getSessions(managed.workspace.id)

          // Filter
          if (options?.status) {
            sessions = sessions.filter(s => s.sessionStatus === options.status)
          }
          if (options?.label) {
            sessions = sessions.filter(s => s.labels?.includes(options.label!))
          }
          if (options?.search) {
            const needle = options.search.toLowerCase()
            sessions = sessions.filter(s => s.name?.toLowerCase().includes(needle))
          }

          // Sort
          const sortBy = options?.sortBy ?? 'recent'
          if (sortBy === 'recent') {
            sessions.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
          } else if (sortBy === 'name') {
            sessions.sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''))
          } else if (sortBy === 'status') {
            sessions.sort((a, b) => (a.sessionStatus ?? '').localeCompare(b.sessionStatus ?? ''))
          }

          const total = sessions.length

          // Paginate
          const page = sessions.slice(offset, offset + limit)

          return {
            total,
            returned: page.length,
            sessions: page.map(s => ({
              id: s.id,
              name: s.name ?? s.id,
              labels: s.labels ?? [],
              status: s.sessionStatus ?? 'todo',
              createdAt: s.createdAt ?? 0,
              projectId: s.projectId,
            })),
          }
        },
        listBackgroundTasksFn: (sessionId?: string) => {
          const targetId = sessionId ?? managed.id
          const now = Date.now()
          return this.listBackgroundTasks(targetId).map((t) => {
            // No known start (someone else's task, or an unseen launch): report that instead of "0 s".
            if (t.untracked || t.startUnknown) {
              return {
                taskId: t.taskId,
                ...(t.intent ? { intent: t.intent } : {}),
                ...(t.kind ? { kind: t.kind } : {}),
                status: t.status,
                completedAt: t.completedAt,
                ...(t.untracked ? { untracked: true } : {}),
              }
            }
            // Prefer wall-clock elapsed; running tasks tick off startTime, terminal
            // tasks freeze at completion. Fall back to the last progress value.
            const anchorEnd = t.status === 'running' ? now : (t.completedAt ?? now)
            const wallElapsed = Math.max(0, Math.round((anchorEnd - t.startTime) / 1000))
            return {
              taskId: t.taskId,
              intent: t.intent,
              ...(t.kind ? { kind: t.kind } : {}),
              status: t.status,
              startTime: t.startTime,
              elapsedSeconds: t.elapsedSeconds ?? wallElapsed,
              completedAt: t.completedAt,
            }
          })
        },
        resolveLabelsFn: (labels: string[]) => {
          const labelConfig = loadLabelConfig(managed.workspace.rootPath)
          return resolveSessionLabels(labels, labelConfig.labels)
        },
        resolveStatusFn: (status: string) => {
          const statusConfig = loadStatusConfig(managed.workspace.rootPath)
          const allStatuses = statusConfig.statuses
          const available = allStatuses.map(s => s.id)

          // Exact ID match
          const byId = allStatuses.find(s => s.id === status)
          if (byId) return { resolved: byId.id, available, category: byId.category }
          // Case-insensitive label → ID
          const byLabel = allStatuses.find(s => s.label.toLowerCase() === status.toLowerCase())
          if (byLabel) return { resolved: byLabel.id, available, category: byLabel.category }

          return { resolved: null, available }
        },
        sendAgentMessageFn: async (sessionId: string, message: string, attachments?: Array<{ path: string; name?: string }>) => {
          // Build FileAttachment[] from paths (same pattern as spawn_session)
          let fileAttachments: FileAttachment[] | undefined
          if (attachments?.length) {
            const builtAttachments: FileAttachment[] = []
            for (const a of attachments) {
              try {
                const extraDirs = getWorkspaceAllowedDirs(managed.workspace.id, { sessionManager: this })
                const safePath = await validateFilePath(a.path, extraDirs)
                const attachment = readFileAttachment(safePath)
                if (attachment) {
                  if (a.name) attachment.name = a.name
                  builtAttachments.push(attachment)
                }
              } catch (error) {
                const msg = error instanceof Error ? error.message : String(error)
                sessionLog.warn(`send_agent_message: blocked attachment path ${a.path}: ${msg}`)
              }
            }
            if (builtAttachments.length > 0) fileAttachments = builtAttachments
          }

          // A busy target takes plain text silently into its running turn; anything
          // with attachments or model-facing options queues and replays after the
          // turn. An idle target starts processing immediately. sendMessage throws
          // for an unknown session — that rejection propagates to the handler's catch.
          const targetBusy = this.sessions.get(sessionId)?.isProcessing === true
          // `origin: 'agent'`: from this point on the message looks like any user message — same
          // bubble, same queue — so the only chance to say who really wrote it is here. Without it
          // the person's draft tray offers to edit another conversation's words into their own.
          const outcome = await this.sendMessage(sessionId, message, fileAttachments, undefined, {
            origin: 'agent',
            fromSessionId: managed.id,
            ...(managed.name ? { fromSessionName: managed.name } : {}),
            midStreamDelivery: 'steer',
          })
          return {
            delivery: outcome?.delivery === 'queued' ? ('queued' as const) : ('delivered' as const),
            targetBusy,
            ...(outcome?.delivery === 'steered' ? { steered: true } : {}),
          }
        },
        activateSourceInSessionFn: async (sourceSlug: string) => {
          const cb = managed.agent?.onSourceActivationRequest
          if (!cb) {
            return { ok: false, reason: 'Agent has no activation callback wired' }
          }
          const ok = await cb(sourceSlug)
          if (!ok) {
            return {
              ok: false,
              reason: 'Activation failed — source may be unusable (disabled/unauthenticated) or server build failed. Check session logs.',
            }
          }
          // Both backends need the current turn to end before new tools are visible:
          // Claude SDK freezes mcpServers at query() start; Pi only picks up new proxy
          // tool defs on the next handlePrompt (`toolsChanged` flag in pi-agent-server).
          // Mark a pending restart on the agent — ClaudeAgent/PiAgent consume it after
          // the next tool_result, yield source_activated, and forceAbort. The
          // `source_activated` handler in this class then schedules a server-side
          // resend of the original user message with a "[{slug} activated]" suffix —
          // landing in a fresh turn with tools live (craft-agents-oss#804).
          const userMessage = managed.agent?.getCurrentTurnUserMessage?.() ?? ''
          if (userMessage) {
            managed.agent?.setPendingSourceActivationRestart({ sourceSlug, userMessage })
          }
          return { ok: true, availability: 'next-turn' as const }
        },
      })

      // WS2 keep-alive: forward background task events that arrive BETWEEN turns
      // (idle — no chat() generator consuming) into the normal event pipeline, so
      // the running-task registry + renderer chips reflect a completion even when
      // it lands while the session is idle. During a turn these events flow through
      // the chat() generator as usual; this only covers the idle gap. No-op unless
      // the backend supports a persistent cross-turn query (Claude keep-alive).
      managed.agent.setBackgroundEventSink?.((event: AgentEvent) => {
        void this.processEvent(managed, event)
      })

      // Wire up onSourceActivationRequest to auto-enable sources when agent tries to use them
      managed.agent.onSourceActivationRequest = async (sourceSlug: string): Promise<boolean> => {
        sessionLog.info(`Source activation request for session ${managed.id}:`, sourceSlug)

        const workspaceRootPath = managed.workspace.rootPath

        // Check if source is already enabled
        if (managed.enabledSourceSlugs?.includes(sourceSlug)) {
          sessionLog.info(`Source ${sourceSlug} already in enabledSourceSlugs, checking server status`)
          // Source is in the list but server might not be active (e.g., build failed previously)
        }

        // Load the source to check if it exists and is ready
        const sources = getSourcesBySlugs(workspaceRootPath, [sourceSlug])
        if (sources.length === 0) {
          sessionLog.warn(`Source ${sourceSlug} not found in workspace`)
          return false
        }

        const source = sources[0]

        // Check if source is usable (enabled and authenticated if auth is required)
        if (!isSourceUsable(source)) {
          sessionLog.warn(`Source ${sourceSlug} is not usable (disabled or requires authentication)`)
          return false
        }

        // Track whether we added this slug (for rollback on failure)
        const slugSet = new Set(managed.enabledSourceSlugs || [])
        const wasAlreadyEnabled = slugSet.has(sourceSlug)

        // Add to enabled sources if not already there
        if (!wasAlreadyEnabled) {
          slugSet.add(sourceSlug)
          managed.enabledSourceSlugs = Array.from(slugSet)
          sessionLog.info(`Added source ${sourceSlug} to session enabled sources`)
        }

        // Build server configs for all enabled sources
        const allEnabledSources = getSourcesBySlugs(workspaceRootPath, managed.enabledSourceSlugs || [])
        // Pass session path so large API responses can be saved to session folder
        const sessionPath = getSessionStoragePath(workspaceRootPath, managed.id)
        const { mcpServers, apiServers, errors } = await buildServersFromSources(allEnabledSources, sessionPath, managed.tokenRefreshManager, managed.agent?.getSummarizeCallback(), (text) => this.maskLargeResultText(managed, text))

        if (errors.length > 0) {
          sessionLog.warn(`Source build errors during auto-enable:`, errors)
        }

        // Check if our target source was built successfully
        const sourceBuilt = sourceSlug in mcpServers || sourceSlug in apiServers
        if (!sourceBuilt) {
          sessionLog.warn(`Source ${sourceSlug} failed to build`)
          // Only remove if WE added it (not if it was already there)
          if (!wasAlreadyEnabled) {
            slugSet.delete(sourceSlug)
            managed.enabledSourceSlugs = Array.from(slugSet)
          }
          return false
        }

        // Apply source servers to the agent
        const intendedSlugs = allEnabledSources
          .filter(isSourceUsable)
          .map(s => s.config.slug)

        await managed.agent!.setSourceServers(mcpServers, apiServers, intendedSlugs)

        sessionLog.info(`Auto-enabled source ${sourceSlug} for session ${managed.id}`)

        // Persist session with updated enabled sources
        this.persistSession(managed)

        // Notify renderer of source change
        this.sendEvent({
          type: 'sources_changed',
          sessionId: managed.id,
          enabledSourceSlugs: managed.enabledSourceSlugs || [],
        }, managed.workspace.id)

        return true
      }

      // NOTE: Source reloading is now handled by ConfigWatcher callbacks
      // which detect filesystem changes and update all affected sessions.
      // See setupConfigWatcher() for the full reload logic.

      // Apply session-scoped permission mode to the newly created agent
      // This ensures the UI toggle state is reflected in the agent before first message
      if (managed.permissionMode) {
        setPermissionMode(managed.id, managed.permissionMode, { changedBy: 'restore' })
        if (managed.previousPermissionMode) {
          hydratePreviousPermissionMode(managed.id, managed.previousPermissionMode)
        }
        managed.agent!.setPermissionMode(managed.permissionMode)
        const diagnostics = getPermissionModeDiagnostics(managed.id)
        sessionLog.info('Applied permission mode to agent', {
          sessionId: managed.id,
          permissionMode: managed.permissionMode,
          modeVersion: diagnostics.modeVersion,
          changedBy: diagnostics.lastChangedBy,
          changedAt: diagnostics.lastChangedAt,
        })
      }
      managed.backendRuntimeSignature = runtimeSignature
      managed.backendRestartSignature = restartSignature
      managed.backendEnvVersion = getEnvSnapshotVersion()
      end()
    }
    return managed.agent
  }

  async flagSession(sessionId: string): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (managed) {
      managed.isFlagged = true
      await this.persistHeaderMetadata(managed, { isFlagged: true })
      // Notify all windows for this workspace
      this.sendEvent({ type: 'session_flagged', sessionId }, managed.workspace.id)
      // Workaround: Bun's fs.watch({ recursive: true }) on Linux doesn't track
      // directories created after the watcher started.
      // https://github.com/oven-sh/bun/issues/15939
      const watcher = this.configWatchers.get(managed.workspace.rootPath)
      watcher?.notifyFileChange(`sessions/${sessionId}/session.jsonl`)
    }
  }

  async unflagSession(sessionId: string): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (managed) {
      managed.isFlagged = false
      await this.persistHeaderMetadata(managed, { isFlagged: false })
      // Notify all windows for this workspace
      this.sendEvent({ type: 'session_unflagged', sessionId }, managed.workspace.id)
      // Workaround: Bun's fs.watch({ recursive: true }) on Linux doesn't track
      // directories created after the watcher started.
      // https://github.com/oven-sh/bun/issues/15939
      const watcher = this.configWatchers.get(managed.workspace.rootPath)
      watcher?.notifyFileChange(`sessions/${sessionId}/session.jsonl`)
    }
  }

  async archiveSession(sessionId: string): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      sessionLog.warn(`archiveSession: unknown session ${sessionId} — no-op`)
    }
    if (managed) {
      managed.isArchived = true
      managed.archivedAt = Date.now()
      await this.persistHeaderMetadata(managed, { isArchived: true, archivedAt: managed.archivedAt })
      // Notify all windows for this workspace
      this.sendEvent({ type: 'session_archived', sessionId }, managed.workspace.id)
      this.emitUnreadSummaryChanged()
    }
  }

  /**
   * Hide a conversation from the workspace's session list (or bring it back).
   *
   * The same flag mini-agent sessions use, and **presentation only**: the transcript, the session
   * folder and the memory stay where they are, and the conversation is still reachable by id —
   * which is how a panel can show one that the list does not.
   *
   * The assistant's conversation is created hidden for exactly that reason: it is your assistant,
   * not one of your tasks, and the task list is not where you look for it.
   */
  async setSessionHidden(sessionId: string, hidden: boolean): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      sessionLog.warn(`setSessionHidden: unknown session ${sessionId} — no-op`)
      return
    }
    if (managed.hidden === hidden) return
    managed.hidden = hidden
    await this.persistHeaderMetadata(managed, { hidden })
    this.sendEvent({ type: 'session_metadata_changed', sessionId, changes: { hidden } }, managed.workspace.id)
    this.emitUnreadSummaryChanged()
  }

  async unarchiveSession(sessionId: string): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      sessionLog.warn(`unarchiveSession: unknown session ${sessionId} — no-op`)
    }
    if (managed) {
      managed.isArchived = false
      managed.archivedAt = undefined
      await this.persistHeaderMetadata(managed, { isArchived: false, archivedAt: undefined })
      // Notify all windows for this workspace
      this.sendEvent({ type: 'session_unarchived', sessionId }, managed.workspace.id)
      this.emitUnreadSummaryChanged()
    }
  }

  async setSessionStatus(sessionId: string, sessionStatus: SessionStatus): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (managed) {
      managed.sessionStatus = sessionStatus
      this.setMetadataWriteGuard(managed)
      await this.persistHeaderMetadata(managed, { sessionStatus })
      // Notify all windows for this workspace
      this.sendEvent({ type: 'session_status_changed', sessionId, sessionStatus }, managed.workspace.id)
      // Workaround: Bun's fs.watch({ recursive: true }) on Linux doesn't track
      // directories created after the watcher started.
      // https://github.com/oven-sh/bun/issues/15939
      const watcher = this.configWatchers.get(managed.workspace.rootPath)
      watcher?.notifyFileChange(`sessions/${sessionId}/session.jsonl`)
    }
  }

  /**
   * Set the LLM connection for a session.
   *
   * This is the *explicit* switch path (user picked a model under another
   * connection in the model picker) and is allowed at any point in a session's
   * life, including after messages have been sent. The connection is still
   * pinned on first use, but `connectionLocked` only guards *implicit* writes
   * (`updateSessionModel`'s connection arg, task reconcile) — it must not trap
   * a user in a provider for the rest of a conversation.
   *
   * Timing: provider/auth are restart-required runtime fields, so the backend is
   * torn down for the new connection. That happens only once the session is idle —
   * the model picker blocks switching while a turn is generating (the input shows
   * the stop button instead of send), and this method enforces the same rule as a
   * safety net for races: a mid-turn switch is recorded and applies on the next send.
   */
  async setSessionConnection(sessionId: string, connectionSlug: string): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      sessionLog.warn(`setSessionConnection: session ${sessionId} not found`)
      throw new Error(`Session ${sessionId} not found`)
    }

    // Validate connection exists
    const { getLlmConnection } = await import('@craft-agent/shared/config/storage')
    const connection = getLlmConnection(connectionSlug)
    if (!connection) {
      sessionLog.warn(`setSessionConnection: connection "${connectionSlug}" not found`)
      throw new Error(`LLM connection "${connectionSlug}" not found`)
    }

    const previousSlug = managed.llmConnection
    managed.llmConnection = connectionSlug
    // An explicit pick pins the session, so later ambient config drift can't
    // silently re-route it.
    managed.connectionLocked = true
    await this.persistHeaderMetadata(managed, { llmConnection: connectionSlug, connectionLocked: true })
    sessionLog.info(`Set LLM connection for session ${sessionId} to ${connectionSlug} (was ${previousSlug ?? 'unset'})`)

    // Notify UI that connection changed (triggers capabilities refresh)
    this.sendEvent({
      type: 'connection_changed',
      sessionId,
      connectionSlug,
      supportsBranching: resolveSupportsBranching(managed),
    }, managed.workspace.id)

    // Tear down the old provider's backend only when the session is idle — the
    // switch itself is available at any time, but a turn that is still running
    // must finish on the provider it started with, and the new connection takes
    // effect on the next send. Nothing is rebuilt here: `getOrCreateAgent`
    // recreates the backend from the new connection when the next turn arrives.
    // A refresh failure must not fail the switch — the connection is persisted.
    if (previousSlug !== connectionSlug) {
      if (this.isSessionInTurn(managed)) {
        sessionLog.info(`Connection switched mid-turn for ${sessionId}; new provider applies on the next send`)
      } else {
        try {
          await this.tryRefreshAgentRuntime(managed, 'explicit connection switch')
        } catch (error) {
          sessionLog.warn(`Runtime refresh after connection switch failed for ${sessionId}: ${error instanceof Error ? error.message : error}`)
        }
      }
    }
  }

  /**
   * The browser profile this conversation is set to: its own pick, its project's default, its
   * workspace's default, then the built-in one. Read per call — any level can change while the
   * conversation exists, and the prompt names the effective one at the start of every turn.
   *
   * A pick whose profile was deleted falls through like an inherited default. That is allowed
   * because the prompt tells the model the conversation's own pick is gone and which profile
   * unnamed work uses now; an explicit `--profile` can still name any other one for a command.
   */
  getBrowserProfileForSession(sessionId: string): string {
    const session = this.sessions.get(sessionId)
    if (!session) return DEFAULT_BROWSER_PROFILE_ID
    const projectProfile = session.projectId
      ? loadProjectById(session.workspace.rootPath, session.projectId)?.config.browserProfile
      : undefined
    const workspaceDefault = loadWorkspaceConfig(session.workspace.rootPath)?.defaults?.browserProfile
    return resolveConversationBrowserProfileId(session.browserProfile, projectProfile, workspaceDefault)
  }

  /** The display name of a profile id — what `--profile` accepts and the prompt shows. */
  private browserProfileName(profileId: string): string {
    return getBrowserProfiles().find((profile) => profile.id === profileId)?.name ?? profileId
  }

  /**
   * The profile each conversation's current turn was told to use.
   *
   * Set once when a turn starts, from the same resolution the prompt names. A command that names
   * no profile uses this snapshot for the whole turn, so a settings edit cannot move the agent
   * onto another account between two of its commands. If the snapshot itself is deleted, unnamed
   * commands refuse rather than falling back; the next turn resolves afresh and the prompt
   * explains the fallback.
   */
  private readonly turnBrowserProfiles = new Map<string, string>()

  /**
   * Set (or clear, with `null`) the browser profile this conversation works in.
   *
   * The profile is the conversation's own default: the top-bar badge reads it, the prompt names it
   * at the start of the next turn, and from that turn on a browser command that names no
   * `--profile` uses it. A turn already running keeps the profile it was told about — the switch
   * waits for the next turn, so the agent never moves accounts mid-work. `--profile` still binds
   * one command immediately. Nothing is torn down and no tab is recreated: a profile is a window,
   * and the tabs already open stay in the window they are in — a Chromium session cannot be
   * swapped under a live page.
   */
  async setSessionBrowserProfile(sessionId: string, profileId: string | null): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      sessionLog.warn(`setSessionBrowserProfile: session ${sessionId} not found`)
      throw new Error(`Session ${sessionId} not found`)
    }

    const next = profileId?.trim() || undefined
    if (next && !getBrowserProfiles().some((profile) => profile.id === next)) {
      sessionLog.warn(`setSessionBrowserProfile: browser profile "${next}" not found`)
      throw new Error(`Browser profile "${next}" not found`)
    }

    const previous = managed.browserProfile
    if (previous === next) return

    // The effective profile before and after (the workspace default fills in when cleared), so
    // the prompt and the event can say what actually changed rather than what was picked.
    const previousEffective = this.getBrowserProfileForSession(sessionId)

    if (next) managed.browserProfile = next
    else delete managed.browserProfile
    const effective = this.getBrowserProfileForSession(sessionId)
    const previousName = this.browserProfileName(previousEffective)
    const name = this.browserProfileName(effective)

    if (name !== previousName) {
      // A switch in a fresh conversation is just "where this chat works" — announcing it as a
      // change would tell the model about a move nobody made. Only a conversation with history
      // gets the one-shot notice; both get the profile line.
      setBrowserProfilePromptState(sessionId, name, {
        // An explicit switch, or a reset to the default, clears any deleted-pick notice.
        deletedPick: null,
        ...(managed.messages.length > 0 ? { announceFrom: previousName } : {}),
      })
    }

    await this.persistHeaderMetadata(managed, { browserProfile: next })
    sessionLog.info(`Set browser profile for session ${sessionId} to ${next ?? 'workspace default'} (was ${previous ?? 'workspace default'})`)

    this.sendEvent(
      { type: 'browser_profile_changed', sessionId, profileId: next ?? null },
      managed.workspace.id,
    )
  }

  /**
   * Set (or clear, with `null`) the phone this conversation drives.
   *
   * The stored value is a choice, not a connection: the phone may be unplugged right now, and
   * plugging it back in makes the same conversation drive it again. Choosing a phone from the pane
   * and `android_tool "use <serial>"` both land here, so the pane, the tool and any child session
   * all agree. The capture itself is switched lazily on the next tool call / stream start.
   */
  async setSessionAndroidSerial(sessionId: string, serial: string | null): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      sessionLog.warn(`setSessionAndroidSerial: session ${sessionId} not found`)
      throw new Error(`Session ${sessionId} not found`)
    }

    const next = serial?.trim() || undefined
    if (managed.androidSerial === next) return

    const previous = managed.androidSerial
    if (next) managed.androidSerial = next
    else delete managed.androidSerial

    await this.persistHeaderMetadata(managed, { androidSerial: next })
    sessionLog.info(`Set Android phone for session ${sessionId} to ${next ?? 'the only attached one'} (was ${previous ?? 'automatic'})`)

    this.sendEvent(
      { type: 'android_serial_changed', sessionId, serial: next ?? null },
      managed.workspace.id,
    )
  }

  /**
   * Whether a turn is currently running for this session — the session-level
   * flag is checked alongside the agent's stream flag because the window between
   * SDK messages (tool execution, permission waits) is still the same turn, and
   * a turn must not have its backend torn down underneath it.
   */
  private isSessionInTurn(managed: ManagedSession): boolean {
    return managed.isProcessing || Boolean(managed.agent?.isProcessing())
  }

  /** Keep the prompt's volatile profile line in step with the effective profile (workspace default included). */
  private syncBrowserProfilePromptState(sessionId: string): void {
    const ownPick = this.sessions.get(sessionId)?.browserProfile?.trim()
    const deletedPick =
      ownPick && !getBrowserProfiles().some((profile) => profile.id === ownPick) ? ownPick : null
    setBrowserProfilePromptState(
      sessionId,
      this.browserProfileName(this.getBrowserProfileForSession(sessionId)),
      { deletedPick },
    )
  }

  /**
   * Resolve the phone this turn will drive, and make the prompt say what moved.
   *
   * Only a conversation that already bound a phone is checked: an unbound one keeps its first-use
   * binding, so there is no old target to drift from and no adb read for chats that never touched
   * a phone. The stored serial stays the truth, so a switch writes it — the pane, the tool and
   * child sessions all read that one field.
   *
   * The old phone being gone with exactly one phone left is the only unambiguous move. Several
   * phones (or an attached-but-unauthorized phone) keep the binding and say why; the person moves
   * it with the pane chooser or `use <serial>`.
   */
  private async syncAndroidPhonePromptState(sessionId: string): Promise<void> {
    const bound = this.getSessionAndroidSerial(sessionId)?.trim()
    if (!bound) {
      clearAndroidPhonePromptState(sessionId)
      return
    }

    const fns = await this.requireAndroidPaneFns(sessionId)
    if (!fns) {
      // The phone door is off on this host (or this is not the host that owns it): promising a
      // target the tool cannot act on would only mislead.
      clearAndroidPhonePromptState(sessionId)
      return
    }

    let devices: Awaited<ReturnType<AndroidPaneFns['devices']>> | null
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      devices = await Promise.race([
        fns.devices(),
        new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), ANDROID_TURN_PROBE_MS)
        }),
      ])
    } catch (error) {
      // adb is unavailable. The tool will say why when it is asked; the turn itself should start.
      sessionLog.warn(`Android turn-start probe failed for ${sessionId} (keeping the binding):`, error)
      return
    } finally {
      if (timer) clearTimeout(timer)
    }
    if (!devices) return

    const ready = devices.filter((device) => device.state === 'device')
    const boundDevice = devices.find((device) => device.serial === bound)

    if (boundDevice?.state === 'device') {
      setAndroidPhonePromptState(sessionId, {
        serial: bound,
        ...(boundDevice.model ? { model: boundDevice.model } : {}),
      })
      return
    }

    if (boundDevice) {
      // Attached but not usable (unauthorized, offline, …). Keep the choice and let the person
      // authorize it; another phone is not a substitute for a phone that is right here.
      setAndroidPhonePromptState(sessionId, {
        serial: bound,
        ...(boundDevice.model ? { model: boundDevice.model } : {}),
        problem: boundDevice.state,
      })
      return
    }

    if (ready.length === 1) {
      const next = ready[0]!
      // The bound phone is gone and only one remains: the target is not ambiguous. Record it like
      // an explicit `use`, so the pane, the tool and any child session agree on the phone.
      await this.setSessionAndroidSerial(sessionId, next.serial)
      setAndroidPhonePromptState(sessionId, {
        serial: next.serial,
        ...(next.model ? { model: next.model } : {}),
        changedFrom: bound,
      })
      return
    }

    setAndroidPhonePromptState(sessionId, {
      serial: bound,
      missing: bound,
      attached: ready.map((device) => ({ serial: device.serial, model: device.model })),
    })
  }

  // ============================================
  // Pending Plan Execution (Accept & Compact)
  // ============================================

  /**
   * Set pending plan execution state.
   * Called when user clicks "Accept & Compact" to persist the plan path
   * so execution can resume after compaction (even if design reloads).
   */
  async setPendingPlanExecution(sessionId: string, planPath: string, draftInputSnapshot?: string): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (managed) {
      managed.pendingPlanExecution = {
        planPath,
        draftInputSnapshot,
        awaitingCompaction: true,
        executionDispatched: false,
      }
      await setStoredPendingPlanExecution(managed.workspace.rootPath, sessionId, planPath, draftInputSnapshot)
      sessionLog.info(`Session ${sessionId}: set pending plan execution for ${planPath}`)
    }
  }

  /**
   * Mark compaction as complete for pending plan execution.
   * Called when compaction_complete event fires - allows reload recovery
   * to know that compaction finished and plan can be executed.
   */
  async markCompactionComplete(sessionId: string): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (managed) {
      if (managed.pendingPlanExecution) managed.pendingPlanExecution.awaitingCompaction = false
      await markStoredCompactionComplete(managed.workspace.rootPath, sessionId)
      sessionLog.info(`Session ${sessionId}: compaction marked complete for pending plan`)
    }
  }

  /**
   * Mark pending plan execution as already dispatched from the UI.
   * This prevents reload recovery from double-submitting the same plan if
   * sending succeeded but cleanup failed due a reconnect/disconnect.
   */
  async markPendingPlanExecutionDispatched(sessionId: string): Promise<boolean> {
    const managed = this.sessions.get(sessionId)
    if (!managed || managed.isProcessing) {
      sessionLog.info(`Session ${sessionId}: pending plan dispatch claim rejected (missing or busy)`)
      return false
    }
    const claimed = await markStoredPendingPlanExecutionDispatched(managed.workspace.rootPath, sessionId)
    if (claimed && managed.pendingPlanExecution) managed.pendingPlanExecution.executionDispatched = true
    sessionLog.info(`Session ${sessionId}: pending plan execution dispatch claim ${claimed ? 'accepted' : 'rejected'}`)
    return claimed
  }

  /**
   * Clear pending plan execution state.
   * Called after plan execution is triggered, on new user message,
   * or when the pending execution is no longer relevant.
   */
  async clearPendingPlanExecution(sessionId: string): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (managed) {
      delete managed.pendingPlanExecution
      await clearStoredPendingPlanExecution(managed.workspace.rootPath, sessionId)
      sessionLog.info(`Session ${sessionId}: cleared pending plan execution`)
    }
  }

  /**
   * Get pending plan execution state for a session.
   * Used on reload/init to check if we need to resume plan execution.
   */
  getPendingPlanExecution(sessionId: string): { planPath: string; draftInputSnapshot?: string; awaitingCompaction: boolean; executionDispatched: boolean } | null {
    const managed = this.sessions.get(sessionId)
    if (!managed) return null
    if (managed.pendingPlanExecution) {
      return {
        ...managed.pendingPlanExecution,
        executionDispatched: managed.pendingPlanExecution.executionDispatched === true,
      }
    }
    return getStoredPendingPlanExecution(managed.workspace.rootPath, sessionId)
  }

  /**
   * Dispatch a plan approval for a session, equivalent to the desktop
   * "Accept plan" button. Switches the session out of Explore mode (safe)
   * into allow-all (or back to Guarded, see `planExecutionMode`) if needed so the plan can execute without per-tool
   * prompts, then sends the approval message through the normal sendMessage
   * path.
   */
  async acceptPlan(sessionId: string, _planPath?: string): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      sessionLog.warn(`acceptPlan: session ${sessionId} not found`)
      return
    }

    if (managed.permissionMode === 'safe') {
      this.setSessionPermissionMode(sessionId, planExecutionMode(managed.previousPermissionMode))
    }

    await this.sendMessage(sessionId, PLAN_APPROVAL_MESSAGE)
  }

  // ============================================
  // Session Sharing
  // ============================================

  /**
   * Share session to the web viewer
   * Uploads session data and returns shareable URL
   */
  async shareToViewer(sessionId: string): Promise<import('@craft-agent/shared/protocol').ShareResult> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      return { success: false, error: 'Session not found' }
    }

    // Signal async operation start for shimmer effect
    managed.isAsyncOperationOngoing = true
    this.sendEvent({ type: 'async_operation', sessionId, isOngoing: true }, managed.workspace.id)

    try {
      // Load session directly from disk (already in correct format)
      const storedSession = loadStoredSession(managed.workspace.rootPath, sessionId)
      if (!storedSession) {
        return { success: false, error: 'Session file not found' }
      }

      const { VIEWER_URL } = await import('@craft-agent/shared/branding')
      const response = await fetch(`${VIEWER_URL}/s/api`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(storedSession)
      })

      if (!response.ok) {
        sessionLog.error(`Share failed with status ${response.status}`)
        if (response.status === 413) {
          return { success: false, error: 'Session file is too large to share' }
        }
        return { success: false, error: 'Failed to upload session' }
      }

      const data = await response.json() as { id: string; url: string }

      // Store shared info in session
      managed.sharedUrl = data.url
      managed.sharedId = data.id
      await this.persistHeaderMetadata(managed, {
        sharedUrl: data.url,
        sharedId: data.id,
      })

      sessionLog.info(`Session ${sessionId} shared at ${data.url}`)
      // Notify all windows for this workspace
      this.sendEvent({ type: 'session_shared', sessionId, sharedUrl: data.url }, managed.workspace.id)
      return { success: true, url: data.url }
    } catch (error) {
      sessionLog.error('Share error:', error)
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' }
    } finally {
      // Signal async operation end
      managed.isAsyncOperationOngoing = false
      this.sendEvent({ type: 'async_operation', sessionId, isOngoing: false }, managed.workspace.id)
    }
  }

  /**
   * Update an existing shared session
   * Re-uploads session data to the same URL
   */
  async updateShare(sessionId: string): Promise<import('@craft-agent/shared/protocol').ShareResult> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      return { success: false, error: 'Session not found' }
    }
    if (!managed.sharedId) {
      return { success: false, error: 'Session not shared' }
    }

    // Signal async operation start for shimmer effect
    managed.isAsyncOperationOngoing = true
    this.sendEvent({ type: 'async_operation', sessionId, isOngoing: true }, managed.workspace.id)

    try {
      // Load session directly from disk (already in correct format)
      const storedSession = loadStoredSession(managed.workspace.rootPath, sessionId)
      if (!storedSession) {
        return { success: false, error: 'Session file not found' }
      }

      const { VIEWER_URL } = await import('@craft-agent/shared/branding')
      const response = await fetch(`${VIEWER_URL}/s/api/${managed.sharedId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(storedSession)
      })

      if (!response.ok) {
        sessionLog.error(`Update share failed with status ${response.status}`)
        if (response.status === 413) {
          return { success: false, error: 'Session file is too large to share' }
        }
        return { success: false, error: 'Failed to update shared session' }
      }

      sessionLog.info(`Session ${sessionId} share updated at ${managed.sharedUrl}`)
      return { success: true, url: managed.sharedUrl }
    } catch (error) {
      sessionLog.error('Update share error:', error)
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' }
    } finally {
      // Signal async operation end
      managed.isAsyncOperationOngoing = false
      this.sendEvent({ type: 'async_operation', sessionId, isOngoing: false }, managed.workspace.id)
    }
  }

  /**
   * Revoke a shared session
   * Deletes from viewer and clears local shared state
   */
  async revokeShare(sessionId: string): Promise<import('@craft-agent/shared/protocol').ShareResult> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      return { success: false, error: 'Session not found' }
    }
    if (!managed.sharedId) {
      return { success: false, error: 'Session not shared' }
    }

    // Signal async operation start for shimmer effect
    managed.isAsyncOperationOngoing = true
    this.sendEvent({ type: 'async_operation', sessionId, isOngoing: true }, managed.workspace.id)

    try {
      const { VIEWER_URL } = await import('@craft-agent/shared/branding')
      const response = await fetch(
        `${VIEWER_URL}/s/api/${managed.sharedId}`,
        { method: 'DELETE' }
      )

      if (!response.ok) {
        sessionLog.error(`Revoke failed with status ${response.status}`)
        return { success: false, error: 'Failed to revoke share' }
      }

      // Clear shared info
      delete managed.sharedUrl
      delete managed.sharedId
      await this.persistHeaderMetadata(managed, {
        sharedUrl: undefined,
        sharedId: undefined,
      })

      sessionLog.info(`Session ${sessionId} share revoked`)
      // Notify all windows for this workspace
      this.sendEvent({ type: 'session_unshared', sessionId }, managed.workspace.id)
      return { success: true }
    } catch (error) {
      sessionLog.error('Revoke error:', error)
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' }
    } finally {
      // Signal async operation end
      managed.isAsyncOperationOngoing = false
      this.sendEvent({ type: 'async_operation', sessionId, isOngoing: false }, managed.workspace.id)
    }
  }

  // ============================================
  // Session Sources
  // ============================================

  /**
   * Update session's enabled sources
   * If agent exists, builds and applies servers immediately.
   * Otherwise, servers will be built fresh on next message.
   */
  async setSessionSources(sessionId: string, sourceSlugs: string[]): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      throw new Error(`Session not found: ${sessionId}`)
    }

    const workspaceRootPath = managed.workspace.rootPath
    sessionLog.info(`Setting sources for session ${sessionId}:`, sourceSlugs)

    // Clean up credential cache for sources being disabled (security)
    // This removes decrypted tokens from disk when sources are no longer active
    const previousSlugs = new Set(managed.enabledSourceSlugs || [])
    const newSlugs = new Set(sourceSlugs)
    const disabledSlugs = [...previousSlugs].filter(prevSlug => !newSlugs.has(prevSlug))
    if (disabledSlugs.length > 0) {
      try {
        await cleanupSourceRuntimeArtifacts(workspaceRootPath, disabledSlugs)
      } catch (err) {
        sessionLog.warn(`Failed to clean up source runtime artifacts: ${err}`)
      }
    }

    // Store the selection
    managed.enabledSourceSlugs = sourceSlugs

    // If agent exists, build and apply servers immediately
    if (managed.agent) {
      const sources = getSourcesBySlugs(workspaceRootPath, sourceSlugs)
      // Pass session path so large API responses can be saved to session folder
      const sessionPath = getSessionStoragePath(workspaceRootPath, sessionId)
      const { mcpServers, apiServers, errors } = await buildServersFromSources(sources, sessionPath, managed.tokenRefreshManager, managed.agent.getSummarizeCallback(), (text) => this.maskLargeResultText(managed, text))
      if (errors.length > 0) {
        sessionLog.warn(`Source build errors:`, errors)
      }

      // Set all sources for context (agent sees full list with descriptions, including built-ins)
      const allSources = loadAllSources(workspaceRootPath)
      managed.agent.setAllSources(allSources)

      // Set active source servers (tools are only available from these)
      const intendedSlugs = sources.filter(isSourceUsable).map(s => s.config.slug)

      await managed.agent.setSourceServers(mcpServers, apiServers, intendedSlugs)

      sessionLog.info(`Applied ${Object.keys(mcpServers).length} MCP + ${Object.keys(apiServers).length} API sources to active agent (${allSources.length} total)`)
    }

    // Persist the session with updated sources
    await this.persistHeaderMetadata(managed, { enabledSourceSlugs: sourceSlugs })

    // Notify renderer of the source change
    this.sendEvent({
      type: 'sources_changed',
      sessionId,
      enabledSourceSlugs: sourceSlugs,
    }, managed.workspace.id)

    sessionLog.info(`Session ${sessionId} sources updated: ${sourceSlugs.length} sources`)
  }

  /**
   * Get the enabled source slugs for a session
   */
  getSessionSources(sessionId: string): string[] {
    const managed = this.sessions.get(sessionId)
    return managed?.enabledSourceSlugs ?? []
  }

  /**
   * Get the last final assistant message ID from a list of messages
   * A "final" message is one where:
   * - role === 'assistant' AND
   * - isIntermediate !== true (not commentary between tool calls)
   * Returns undefined if no final assistant message exists
   */
  private getLastFinalAssistantMessageId(messages: Message[]): string | undefined {
    // Iterate backwards to find the most recent final assistant message
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i]
      if (msg.role === 'assistant' && !msg.isIntermediate) {
        return msg.id
      }
    }
    return undefined
  }

  /**
   * Read a session's final assistant message TEXT (in-process output reader for
   * the Tasks Conductor). `getLastFinalAssistantMessageId` is private and returns
   * an id; this wraps it to return the message content. Never exposed to agents —
   * child node output is read here, not via any tool/RPC.
   */
  getSessionFinalText(sessionId: string): string | undefined {
    const managed = this.sessions.get(sessionId)
    if (!managed) return undefined
    const id = this.getLastFinalAssistantMessageId(managed.messages)
    if (!id) return undefined
    return managed.messages.find(m => m.id === id)?.content
  }

  /**
   * Set which session the user is actively viewing.
   * Called when user navigates to a session. Used to determine whether to mark
   * new messages as unread - if user is viewing, don't mark unread.
   */
  setActiveViewingSession(sessionId: string | null, workspaceId: string): void {
    if (sessionId) {
      this.activeViewingSession.set(workspaceId, sessionId)
      // When user starts viewing a session that's not processing, clear unread
      const managed = this.sessions.get(sessionId)
      if (managed && !managed.isProcessing && managed.hasUnread) {
        this.markSessionRead(sessionId)
      }
    } else {
      this.activeViewingSession.delete(workspaceId)
    }
  }

  /**
   * Clear active viewing session for a workspace.
   * Called when all windows leave a workspace to ensure read/unread state is correct.
   */
  clearActiveViewingSession(workspaceId: string): void {
    this.activeViewingSession.delete(workspaceId)
  }

  /**
   * Check if a session is currently being viewed by the user
   */
  private isSessionBeingViewed(sessionId: string, workspaceId: string): boolean {
    return this.activeViewingSession.get(workspaceId) === sessionId
  }

  /**
   * Mark a session as read by setting lastReadMessageId and clearing hasUnread.
   * Called when user navigates to a session (and it's not processing).
   */
  async markSessionRead(sessionId: string): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (!managed) return

    // Only mark as read if not currently processing
    // (user is viewing but we want to wait for processing to complete)
    if (managed.isProcessing) return

    let needsPersist = false
    const updates: { lastReadMessageId?: string; hasUnread?: boolean } = {}

    // Update lastReadMessageId for legacy/manual unread functionality
    if (managed.messages.length > 0) {
      const lastFinalId = this.getLastFinalAssistantMessageId(managed.messages)
      if (lastFinalId && managed.lastReadMessageId !== lastFinalId) {
        managed.lastReadMessageId = lastFinalId
        updates.lastReadMessageId = lastFinalId
        needsPersist = true
      }
    }

    // Clear hasUnread flag (primary source of truth for NEW badge)
    if (managed.hasUnread) {
      managed.hasUnread = false
      updates.hasUnread = false
      needsPersist = true
    }

    // Persist changes
    if (needsPersist) {
      await this.persistHeaderMetadata(managed, updates)
      this.emitUnreadSummaryChanged()
    }
  }

  /**
   * Mark a session as unread by setting hasUnread flag.
   * Called when user manually marks a session as unread via context menu.
   */
  async markSessionUnread(sessionId: string): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (managed) {
      managed.hasUnread = true
      managed.lastReadMessageId = undefined
      await this.persistHeaderMetadata(managed, { hasUnread: true, lastReadMessageId: undefined })
      this.emitUnreadSummaryChanged()
    }
  }

  /**
   * Mark all non-hidden, non-archived sessions in a workspace as read.
   * Called from "Mark All Read" context menu on "All Sessions".
   */
  async markAllSessionsRead(workspaceId: string): Promise<void> {
    const updates: Promise<void>[] = []
    for (const managed of this.sessions.values()) {
      if (managed.workspace.id !== workspaceId) continue
      if (managed.hidden || managed.isArchived) continue
      if (managed.isProcessing) continue
      if (!managed.hasUnread) continue
      managed.hasUnread = false
      updates.push(
        this.persistHeaderMetadata(managed, { hasUnread: false })
      )
    }
    if (updates.length > 0) {
      await Promise.all(updates)
      this.emitUnreadSummaryChanged()
    }
  }

  async renameSession(sessionId: string, name: string): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (managed) {
      managed.name = name
      await this.persistHeaderMetadata(managed, { name })
      // Notify renderer of the name change
      this.sendEvent({ type: 'title_generated', sessionId, title: name }, managed.workspace.id)
      // Workaround: Bun's fs.watch({ recursive: true }) on Linux doesn't track
      // directories created after the watcher started.
      // https://github.com/oven-sh/bun/issues/15939
      const watcher = this.configWatchers.get(managed.workspace.rootPath)
      watcher?.notifyFileChange(`sessions/${sessionId}/session.jsonl`)
    }
  }

  /**
   * Regenerate the session title based on recent messages.
   * Uses the last few user messages to capture what the session has evolved into.
   * Automatically uses the same provider as the session (Claude or OpenAI).
   */
  /**
   * Regenerate the session title. `onlyIfName` (automatic refreshes) keeps a title the user set
   * while the new one was being generated.
   */
  async refreshTitle(sessionId: string, options?: { onlyIfName?: string }): Promise<{ success: boolean; title?: string; error?: string }> {
    sessionLog.info(`refreshTitle called for session ${sessionId}`)
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      sessionLog.warn(`refreshTitle: Session ${sessionId} not found`)
      return { success: false, error: 'Session not found' }
    }

    // Ensure messages are loaded from disk (lazy loading support)
    await this.ensureMessagesLoaded(managed)

    // Select a spread of user messages (first, middle, last) to capture the session's purpose
    const allUserContents = managed.messages
      .filter((m) => m.role === 'user')
      .map((m) => m.content)
    const userMessages = selectSpreadMessages(allUserContents)

    sessionLog.info(`refreshTitle: Selected ${userMessages.length} spread messages from ${allUserContents.length} total`)

    if (userMessages.length === 0) {
      sessionLog.warn(`refreshTitle: No user messages found`)
      return { success: false, error: 'No user messages to generate title from' }
    }

    // Get the most recent assistant response
    const lastAssistantMsg = managed.messages
      .filter((m) => m.role === 'assistant' && !m.isIntermediate)
      .slice(-1)[0]

    const assistantResponse = lastAssistantMsg?.content ?? ''

    // Resolve title language from the explicitly persisted UI language (disk-backed,
    // race-free vs. main-process i18n async hydration); undefined => auto-detect (#885).
    const titleLanguage = resolveTitleLanguageName()
    const titleOptions = { language: titleLanguage }
    sessionLog.info(`[refreshTitle] language at call time`, {
      sessionId,
      persistedUiLanguage: getPersistedUiLanguage() ?? null,
      resolvedLanguage: i18n.resolvedLanguage ?? null,
      titleLanguage: titleLanguage ?? null,
    })

    // Use existing agent or create temporary one
    let agent: AgentInstance | null = managed.agent
    let isTemporary = false

    if (!agent && managed.llmConnection) {
      try {
        const connection = getLlmConnection(managed.llmConnection)
        const resolvedMiniModel = connection ? (getMiniModel(connection) ?? connection.defaultModel) : undefined

        agent = createBackendFromConnection(managed.llmConnection, {
          workspace: managed.workspace,
          // Preserve the selected model as a fallback if the account rejects its mini model.
          model: managed.model,
          miniModel: resolvedMiniModel,
          session: {
            id: `title-${managed.id}`,
            workspaceRootPath: managed.workspace.rootPath,
            llmConnection: managed.llmConnection,
            createdAt: Date.now(),
            lastUsedAt: Date.now(),
          },
          isHeadless: true,
        }, buildBackendHostRuntimeContext()) as AgentInstance
        await agent.postInit()
        isTemporary = true
        sessionLog.info(`refreshTitle: Created temporary agent for session ${sessionId}`)
      } catch (error) {
        sessionLog.error(`refreshTitle: Failed to create temporary agent:`, error)
        return { success: false, error: 'Failed to create agent for title generation' }
      }
    }

    if (!agent) {
      sessionLog.warn(`refreshTitle: No agent and no connection for session ${sessionId}`)
      return { success: false, error: 'No agent available' }
    }

    sessionLog.info(`refreshTitle: Calling agent.regenerateTitle...`)


    // Notify renderer that title regeneration has started (for shimmer effect)
    managed.isAsyncOperationOngoing = true
    this.sendEvent({ type: 'async_operation', sessionId, isOngoing: true }, managed.workspace.id)
    // Keep legacy event for backward compatibility
    this.sendEvent({ type: 'title_regenerating', sessionId, isRegenerating: true }, managed.workspace.id)

    try {
      const title = await agent.regenerateTitle(userMessages, assistantResponse, titleOptions)
      sessionLog.info(`refreshTitle: regenerateTitle returned: ${title ? `"${title}"` : 'null'}`)
      if (title && options?.onlyIfName !== undefined && managed.name !== options.onlyIfName) {
        sessionLog.info(`refreshTitle: session ${sessionId} was renamed meanwhile, keeping "${managed.name}"`)
        this.sendEvent({ type: 'title_regenerating', sessionId, isRegenerating: false }, managed.workspace.id)
        return { success: false, error: 'Renamed meanwhile' }
      }
      if (title) {
        managed.name = title
        managed.autoTitle = title
        await this.persistHeaderMetadata(managed, { name: title })
        // title_generated will also clear isRegeneratingTitle via the event handler
        this.sendEvent({ type: 'title_generated', sessionId, title }, managed.workspace.id)
        sessionLog.info(`Refreshed title for session ${sessionId}: "${title}"`)
        return { success: true, title }
      }
      // Failed to generate - clear regenerating state
      this.sendEvent({ type: 'title_regenerating', sessionId, isRegenerating: false }, managed.workspace.id)
      return { success: false, error: 'Failed to generate title' }
    } catch (error) {
      // Error occurred - clear regenerating state
      this.sendEvent({ type: 'title_regenerating', sessionId, isRegenerating: false }, managed.workspace.id)
      const message = error instanceof Error ? error.message : 'Unknown error'
      sessionLog.error(`Failed to refresh title for session ${sessionId}:`, error)
      return { success: false, error: message }
    } finally {
      // Clean up temporary agent
      if (isTemporary && agent) {
        agent.destroy()
      }
      // Signal async operation end
      managed.isAsyncOperationOngoing = false
      this.sendEvent({ type: 'async_operation', sessionId, isOngoing: false }, managed.workspace.id)
    }
  }

  /**
   * Update the working directory for a session.
   *
   * If no messages have been sent yet (no SDK interaction), also updates sdkCwd
   * so the SDK will use the new path for transcript storage. This prevents the
   * confusing "bash shell runs from a different directory" warning when the user
   * changes the working directory before their first message.
   */
  updateWorkingDirectory(sessionId: string, path: string): void {
    const managed = this.sessions.get(sessionId)
    if (managed) {
      const validation = isValidWorkingDirectory(path)
      if (!validation.valid) {
        sessionLog.warn(`Session ${sessionId}: rejected working directory "${path}" — ${validation.reason}`)
        this.sendEvent({
          type: 'working_directory_error',
          sessionId,
          error: validation.reason!,
        }, managed.workspace.id)
        return
      }

      managed.workingDirectory = path

      // Invalidate filesystem caches that depend on working directory
      invalidateContextFileCache(path)
      invalidateSkillsCache()

      // Check if we can also update sdkCwd (safe if no SDK interaction yet)
      // Conditions: no messages sent AND no agent created yet (no SDK session)
      const shouldUpdateSdkCwd =
        managed.messages.length === 0 &&
        !managed.sdkSessionId &&
        !managed.agent

      if (shouldUpdateSdkCwd) {
        managed.sdkCwd = path
        sessionLog.info(`Session ${sessionId}: sdkCwd updated to ${path} (no prior interaction)`)
      }

      // Also update the agent's session config if agent exists
      if (managed.agent) {
        managed.agent.updateWorkingDirectory(path)
        // If agent exists but conditions still allow sdkCwd update (edge case),
        // update the agent's sdkCwd as well
        if (shouldUpdateSdkCwd) {
          managed.agent.updateSdkCwd(path)
        }
      }

      this.persistHeaderMetadataSoon(managed, {
        workingDirectory: path,
        ...(shouldUpdateSdkCwd ? { sdkCwd: path } : {}),
      })
      // Notify renderer of the working directory change
      this.sendEvent({ type: 'working_directory_changed', sessionId, workingDirectory: path }, managed.workspace.id)
    }
  }

  /**
   * Update the model for a session
   * Pass null to clear the session-specific model (will use global config)
   * @param connection - Optional LLM connection slug, applied only while the session
   *   is not pinned. Callers that pass a connection resolved by fallback (the model
   *   picker's effective connection) must not be able to re-route a pinned session —
   *   an intentional switch goes through setSessionConnection() instead. A slug that
   *   differs from the session's current connection also marks the model as belonging
   *   to that other connection, so it is recorded but never pushed onto the current
   *   provider's live agent.
   */
  async updateSessionModel(sessionId: string, workspaceId: string, model: string | null, connection?: string): Promise<void> {
    sessionLog.info(`[updateSessionModel] sessionId=${sessionId}, model=${model}, connection=${connection}`)
    const managed = this.sessions.get(sessionId)
    if (managed) {
      managed.model = model ?? undefined
      // Also update connection if provided and the session isn't pinned yet
      if (connection && !managed.connectionLocked) {
        managed.llmConnection = connection
      }
      // Persist to disk (include connection if it was updated)
      const updates: { model?: string; llmConnection?: string } = { model: model ?? undefined }
      if (connection && !managed.connectionLocked) {
        updates.llmConnection = connection
      }
      await this.persistHeaderMetadata(managed, updates)
      // Update agent model if it already exists (takes effect on next query —
      // the model for a turn is fixed when the turn is sent)
      if (managed.agent) {
        // A model that belongs to another connection is applied by
        // setSessionConnection() + the runtime rebuild on the next send. Pushing
        // it here would hand a foreign model id to the wrong provider.
        const belongsToCurrentConnection = !connection || connection === managed.llmConnection
        if (!belongsToCurrentConnection) {
          sessionLog.info(`[updateSessionModel] Model belongs to connection "${connection}"; applies once the session switches (next send)`)
        } else {
          // Fallback chain: session model > workspace default > connection default
          const wsConfig = loadWorkspaceConfig(managed.workspace.rootPath)
          const sessionConn = resolveSessionConnection(managed.llmConnection, wsConfig?.defaults?.defaultLlmConnection)
          const effectiveModel = model ?? wsConfig?.defaults?.model ?? sessionConn?.defaultModel!
          sessionLog.info(`[updateSessionModel] Calling agent.setModel(${effectiveModel}) [agent exists=${!!managed.agent}, connectionLocked=${managed.connectionLocked}]`)
          managed.agent.setModel(effectiveModel)
        }
      } else {
        sessionLog.info(`[updateSessionModel] No agent yet, model will apply on next agent creation`)
      }
      // Notify renderer of the model change
      this.sendEvent({ type: 'session_model_changed', sessionId, model }, managed.workspace.id)
      sessionLog.info(`Session ${sessionId} model updated to: ${model ?? '(global config)'}`)
    }
  }

  /**
   * Update the content of a specific message in a session
   * Used by preview window to save edited content back to the original message
   */
  updateMessageContent(sessionId: string, messageId: string, content: string): void {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      sessionLog.warn(`Cannot update message: session ${sessionId} not found`)
      return
    }

    const message = managed.messages.find(m => m.id === messageId)
    if (!message) {
      sessionLog.warn(`Cannot update message: message ${messageId} not found in session ${sessionId}`)
      return
    }

    // Update the message content
    message.content = content
    // Persist the updated session
    this.persistSession(managed)
    sessionLog.info(`Updated message ${messageId} content in session ${sessionId}`)
  }

  /**
   * Add an annotation to a message and persist the session.
   */
  addMessageAnnotation(sessionId: string, messageId: string, annotation: NonNullable<Message['annotations']>[number]): void {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      sessionLog.warn(`Cannot add annotation: session ${sessionId} not found`)
      return
    }

    const message = managed.messages.find(m => m.id === messageId)
    if (!message) {
      sessionLog.warn(`Cannot add annotation: message ${messageId} not found in session ${sessionId}`)
      return
    }

    if (!annotation?.id || !annotation?.target?.selectors?.length) {
      sessionLog.warn(`Cannot add annotation: invalid annotation payload for message ${messageId}`)
      return
    }

    if (annotation.target.source.messageId !== messageId) {
      sessionLog.warn(`Cannot add annotation: target source.messageId mismatch (${annotation.target.source.messageId} !== ${messageId})`)
      return
    }

    const safeAnnotation: NonNullable<Message['annotations']>[number] = {
      ...annotation,
      schemaVersion: 1,
      target: {
        ...annotation.target,
        source: {
          ...annotation.target.source,
          sessionId,
          messageId,
        },
      },
    }

    const annotationBytes = Buffer.byteLength(JSON.stringify(safeAnnotation), 'utf8')
    if (annotationBytes > MAX_ANNOTATION_JSON_BYTES) {
      sessionLog.warn(`Cannot add annotation: payload too large (${annotationBytes} bytes > ${MAX_ANNOTATION_JSON_BYTES}) on message ${messageId}`)
      return
    }

    const existing = message.annotations ?? []
    if (existing.some(a => a.id === safeAnnotation.id)) {
      sessionLog.warn(`Cannot add annotation: duplicate annotation id ${safeAnnotation.id} on message ${messageId}`)
      return
    }

    if (existing.length >= MAX_ANNOTATIONS_PER_MESSAGE) {
      sessionLog.warn(`Cannot add annotation: per-message limit reached (${MAX_ANNOTATIONS_PER_MESSAGE}) on message ${messageId}`)
      return
    }

    message.annotations = [...existing, safeAnnotation]
    this.persistSession(managed)
    this.sendEvent({ type: 'message_annotations_updated', sessionId, messageId, annotations: message.annotations }, managed.workspace.id)
  }

  /**
   * Patch an existing annotation on a message.
   */
  updateMessageAnnotation(
    sessionId: string,
    messageId: string,
    annotationId: string,
    patch: Partial<NonNullable<Message['annotations']>[number]>
  ): void {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      sessionLog.warn(`Cannot update annotation: session ${sessionId} not found`)
      return
    }

    const message = managed.messages.find(m => m.id === messageId)
    if (!message) {
      sessionLog.warn(`Cannot update annotation: message ${messageId} not found in session ${sessionId}`)
      return
    }

    const existing = message.annotations ?? []
    const idx = existing.findIndex(a => a.id === annotationId)
    if (idx === -1) {
      sessionLog.warn(`Cannot update annotation: annotation ${annotationId} not found on message ${messageId}`)
      return
    }

    if (patch.target?.source?.messageId && patch.target.source.messageId !== messageId) {
      sessionLog.warn(`Cannot update annotation: target source.messageId mismatch in patch (${patch.target.source.messageId} !== ${messageId})`)
      return
    }

    if (patch.target?.selectors && patch.target.selectors.length === 0) {
      sessionLog.warn(`Cannot update annotation: empty selectors patch for annotation ${annotationId} on message ${messageId}`)
      return
    }

    const current = existing[idx]!
    const updated = {
      ...current,
      ...patch,
      id: current.id,
      schemaVersion: current.schemaVersion,
      target: patch.target
        ? {
            ...current.target,
            ...patch.target,
            source: {
              ...current.target.source,
              ...(patch.target.source ?? {}),
              sessionId,
              messageId,
            },
          }
        : {
            ...current.target,
            source: {
              ...current.target.source,
              sessionId,
              messageId,
            },
          },
      updatedAt: Date.now(),
    }

    const updatedBytes = Buffer.byteLength(JSON.stringify(updated), 'utf8')
    if (updatedBytes > MAX_ANNOTATION_JSON_BYTES) {
      sessionLog.warn(`Cannot update annotation: payload too large (${updatedBytes} bytes > ${MAX_ANNOTATION_JSON_BYTES}) for annotation ${annotationId} on message ${messageId}`)
      return
    }

    const next = [...existing]
    next[idx] = updated
    message.annotations = next
    this.persistSession(managed)
    this.sendEvent({ type: 'message_annotations_updated', sessionId, messageId, annotations: message.annotations }, managed.workspace.id)
  }

  /**
   * Remove an annotation from a message and persist the session.
   */
  removeMessageAnnotation(sessionId: string, messageId: string, annotationId: string): void {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      sessionLog.warn(`Cannot remove annotation: session ${sessionId} not found`)
      return
    }

    const message = managed.messages.find(m => m.id === messageId)
    if (!message) {
      sessionLog.warn(`Cannot remove annotation: message ${messageId} not found in session ${sessionId}`)
      return
    }

    const existing = message.annotations ?? []
    if (!existing.some(a => a.id === annotationId)) {
      sessionLog.warn(`Cannot remove annotation: annotation ${annotationId} not found on message ${messageId}`)
      return
    }

    message.annotations = existing.filter(a => a.id !== annotationId)
    this.persistSession(managed)
    this.sendEvent({ type: 'message_annotations_updated', sessionId, messageId, annotations: message.annotations }, managed.workspace.id)
  }

  // -------------------------------------------------------------------------
  // Conversation stretches
  //
  // A session folder holds one live conversation (`session.jsonl`) and archives
  // the earlier ones (`conversations/<id>.jsonl.zst`). `/new` and "switch back" are
  // both swaps of which file is live; the session itself — folder, memory,
  // sources, model, permission mode — never changes.
  // -------------------------------------------------------------------------

  /**
   * Start a fresh conversation inside this session's folder.
   *
   * Only the transcript resets: the current stretch is archived, a new empty one
   * becomes live, and the SDK session id is dropped so the next turn opens a model
   * conversation from zero rather than resuming the archived one.
   *
   * With `withSummary`, the live stretch is summarized first and that summary is carried into the
   * new one — one hidden injection on its first turn. The summary is generated **before** anything
   * is archived, so a failure leaves the conversation exactly as it was rather than trading a
   * working transcript for an empty one.
   */
  async startNewConversation(
    sessionId: string,
    options?: { withSummary?: boolean },
  ): Promise<NewConversationResult> {
    const managed = this.requireIdleSession(sessionId, 'start a new conversation')
    await this.ensureMessagesLoaded(managed)

    // Nothing to archive: `/reset` on an already-empty conversation keeps the one
    // it has, rather than minting a second (empty) stretch every time it is typed.
    if (!managed.messages.some(m => m.role !== 'status')) {
      return {
        conversation: liveConversationSummary(
          managed.conversationId ?? sessionId,
          managed.conversationStartedAt ?? managed.createdAt ?? Date.now(),
          managed,
        ),
        previousMessageCount: 0,
      }
    }

    // Summarize before the swap: a summary that could not be written must not cost the person
    // the transcript they still have. A thrown summarizer (no model, no connection) is the same
    // answer as an empty one.
    let carriedSummary: string | null = null
    if (options?.withSummary) {
      try {
        carriedSummary = await this.summarizeSessionConversation(managed)
        if (carriedSummary) {
          // The summary is stored in the session header (which is not masked on the way to
          // disk) and injected into the next turn. Run it through the same session map so a
          // value the model echoed back cannot become a plaintext copy on disk.
          const { runtime } = await this.maskingContextFor(managed)
          if (runtime) carriedSummary = String((await runtime.maskText(carriedSummary)).masked)
        }
      } catch (error) {
        sessionLog.warn(`[reset] Summary failed for ${sessionId}:`, error)
        carriedSummary = null
      }
      if (!carriedSummary) {
        throw new CodedError(
          'CONVERSATION_SUMMARY_FAILED',
          "Couldn't summarize this conversation, so it was left as it was.",
        )
      }

      // The summary is a model call, and a turn may have started while it ran. Archiving under a
      // running turn would tear down its agent mid-stream, so the idle rule is applied again —
      // this time with the work the summary bought left in place.
      this.requireIdleSession(sessionId, 'start a new conversation')
    }

    const liveIdBeforeSwap = await this.swapPrecondition(managed)
    const previousMessageCount = managed.messages.length

    // Move the stretch that was live into `conversations/` BEFORE anything writes
    // the new `session.jsonl` — otherwise the empty conversation would overwrite
    // the transcript this command is supposed to keep.
    const archivedId = archiveLiveConversation(managed.workspace.rootPath, sessionId)
    const previousConversationId = archivedId ?? liveIdBeforeSwap

    const now = Date.now()
    const conversationId = generateConversationId(now)
    this.resetConversationState(managed, conversationId, now)

    // Carried into the new stretch: `base-agent` prefixes it to the first turn, then marks it
    // applied. The wording differs from a transfer — see `buildCarriedContext`.
    if (carriedSummary) {
      managed.transferredSessionSummary = carriedSummary
      managed.transferredSessionSummaryKind = 'reset'
      managed.transferredSessionSummaryApplied = false
    }

    // The archived file is on disk; writing the empty live one completes the swap
    // (and is what crash recovery restores if we stop here).
    this.persistSession(managed)
    await this.flushSession(sessionId)

    this.sendEvent({
      type: 'conversation_changed',
      sessionId,
      conversationId,
      startedAt: now,
      previousConversationId,
      previousMessageCount,
      startedFresh: true,
    }, managed.workspace.id)

    return {
      conversation: liveConversationSummary(conversationId, now, managed),
      previousConversationId,
      previousMessageCount,
      ...(carriedSummary ? { carriedSummary: true } : {}),
    }
  }

  /**
   * Make an archived conversation the live one and return to it.
   *
   * Message history is replaced wholesale — this is not a merge. Segment-level
   * state (messages, SDK session, token usage) comes from the restored file;
   * session-level settings stay exactly as the person left them.
   */
  async switchConversation(sessionId: string, conversationId: string): Promise<SessionConversation> {
    const managed = this.requireIdleSession(sessionId, 'switch conversations')
    await this.ensureMessagesLoaded(managed)

    const liveId = managed.conversationId ?? sessionId
    if (conversationId === liveId) {
      return liveConversationSummary(
        liveId,
        managed.conversationStartedAt ?? managed.createdAt ?? Date.now(),
        managed,
      )
    }

    // Validate the target before touching any file: a bad id must not leave the
    // session without a live conversation. Archives may be compressed or legacy.
    const targetPath = findArchivedConversationPath(managed.workspace.rootPath, sessionId, conversationId)
    if (!targetPath) {
      throw new Error(`Conversation not found: ${conversationId}`)
    }

    const previousConversationId = await this.swapPrecondition(managed)
    const previousMessageCount = managed.messages.length

    archiveLiveConversation(managed.workspace.rootPath, sessionId)
    if (!promoteArchivedConversation(managed.workspace.rootPath, sessionId, conversationId)) {
      throw new Error(`Failed to switch to conversation ${conversationId}`)
    }

    const restored = loadStoredSession(managed.workspace.rootPath, sessionId)
    const header = loadSessionHeader(managed.workspace.rootPath, sessionId)
    if (!restored || !header) {
      throw new Error(`Failed to load conversation ${conversationId} after switching`)
    }

    managed.messages = restored.messages.map(storedToMessage)
    managed.messagesLoaded = true
    managed.sdkSessionId = restored.sdkSessionId
    managed.tokenUsage = restored.tokenUsage ?? { ...DEFAULT_TOKEN_USAGE }
    managed.conversationId = header.conversationId ?? conversationId
    managed.conversationStartedAt = header.conversationStartedAt ?? header.createdAt
    managed.lastMessageAt = header.lastMessageAt ?? header.createdAt
    managed.preview = header.preview
    managed.messageCount = header.messageCount
    managed.lastMessageRole = header.lastMessageRole
    managed.lastFinalMessageId = header.lastFinalMessageId
    managed.wasInterrupted = false
    managed.pendingCompactionNotice = false

    // A summary that has not been used yet belongs to the stretch being left (`/reset --summary`
    // with no turn sent afterwards). The restored conversation starts from its own transcript, so
    // it must not receive a summary of a different stretch.
    if (!managed.transferredSessionSummaryApplied) {
      managed.transferredSessionSummary = undefined
      managed.transferredSessionSummaryKind = undefined
    }

    // Rewrite the live header from in-memory state so session-level fields the
    // person changed while the other stretch was live (name, labels, model, …)
    // are not reverted by the archived copy.
    this.persistSession(managed)
    await this.flushSession(sessionId)

    this.sendEvent({
      type: 'conversation_changed',
      sessionId,
      conversationId: managed.conversationId ?? conversationId,
      startedAt: managed.conversationStartedAt ?? managed.createdAt ?? Date.now(),
      previousConversationId,
      previousMessageCount,
      startedFresh: false,
    }, managed.workspace.id)

    return liveConversationSummary(
      managed.conversationId ?? conversationId,
      managed.conversationStartedAt ?? managed.createdAt ?? Date.now(),
      managed,
    )
  }

  /**
   * Cut this conversation's transcript back to just before `messageId`.
   *
   * The model's memory is not the JSONL — it is the provider-side SDK session
   * (`resume(sdkSessionId)` on every turn). Dropping rows alone would leave the
   * model still remembering what the person just removed, so the cut reaches the
   * SDK too: the session is re-pointed at a *fork of itself*, taken at the last
   * assistant turn that survives the cut. That is the same machinery (and the same
   * `claude-turn-anchors.json` / `pi-turn-anchors.json` sidecars) as Branch from
   * this message, except the fork lands in this session instead of a new one.
   *
   * Refuses while a turn is running, and refuses when a surviving transcript has
   * no usable anchor (compaction, a pruned SDK session, a connection switch):
   * continuing on a session that still remembers the removed text would be worse
   * than saying no. Branch remains the non-destructive answer then.
   *
   * Cuts at a message boundary, so callers should cut at a user message. A cut
   * through the middle of a turn keeps a partial turn on screen while the model
   * resumes from the previous complete one.
   */
  async rewindTo(sessionId: string, messageId: string): Promise<RewindResult> {
    const managed = this.requireIdleSession(sessionId, 'rewind this conversation')
    await this.ensureMessagesLoaded(managed)

    const cutIndex = managed.messages.findIndex(message => message.id === messageId)
    if (cutIndex === -1) {
      throw new CodedError('REWIND_UNAVAILABLE', 'That message is no longer in this conversation.')
    }

    // Everything up to the last compaction exists for the model only as its summary, so there is
    // no turn there to fork at. Refusing is the honest answer; "it happens to have an anchor" is
    // not, because an anchor from before a compaction resumes a context that was replaced.
    const compactedThrough = this.lastCompactionIndex(managed.messages)
    if (compactedThrough >= 0 && cutIndex <= compactedThrough) {
      throw new CodedError(
        'REWIND_UNAVAILABLE',
        'This part of the conversation was compacted into a summary, so it cannot be rewound. ' +
          'Cut at a message after the compaction, or branch from here instead.',
      )
    }

    const kept = managed.messages.slice(0, cutIndex)
    const removedCount = managed.messages.length - kept.length
    const sessionPath = getSessionStoragePath(managed.workspace.rootPath, sessionId)
    const provider = resolveBackendContext({
      sessionConnectionSlug: managed.llmConnection,
      workspaceDefaultConnectionSlug: loadWorkspaceConfig(managed.workspace.rootPath)?.defaults?.defaultLlmConnection,
      managedModel: managed.model,
    }).provider

    // Only a session the provider is actually holding can be forked. Without an
    // SDK session there is nothing to cut, and a fresh one is what the next send
    // would have created anyway.
    const anchor = managed.sdkSessionId && sessionPath
      ? await this.resolveRewindAnchor(managed, kept, provider, sessionPath)
      : undefined

    // Two ways a cut can survive messages but have no turn to fork at, and they deserve opposite
    // answers:
    //
    //  - **A summary is involved** (the last compaction marker is still in `kept`): the turns before
    //    it exist only as that summary, so there is no state to cut and re-priming from the raw
    //    transcript would re-inflate exactly what compaction removed. Refuse, and point at Branch.
    //  - **Anything else** — no anchor sidecar (imported/transferred session), a different SDK
    //    lineage (the session was replaced by a retry or a model switch), a pruned uuid, or no final
    //    assistant turn to resume at: the kept transcript *is* the whole truth here, so the next turn
    //    is re-primed from it as a seed. Lossy in fidelity and stated as such (`degraded`), but the
    //    model never sees what was removed — which is the invariant that matters.
    const summaryInKept = this.lastCompactionIndex(kept) >= 0
    if (kept.length > 0 && !anchor && summaryInKept) {
      throw new CodedError(
        'REWIND_UNAVAILABLE',
        "This part of the conversation exists only as a compaction summary, so there is nothing to cut. Branch from this message instead.",
      )
    }

    const forked = Boolean(anchor)
    const degraded = kept.length > 0 && !anchor
    if (anchor) {
      // Same fields the Branch path writes, pointed at this session's own SDK
      // session: resume(parent) + forkSession + resumeSessionAt(anchor).
      managed.branchContextStrategy = 'sdk-fork'
      managed.branchFromSdkSessionId = managed.sdkSessionId
      managed.branchFromSessionPath = sessionPath
      managed.branchFromSdkCwd = managed.sdkCwd
      managed.branchFromSdkTurnId = anchor.anchorId
      // The turn this session now continues from — not the message that was cut, which no longer
      // exists here (`createManagedSession` reads this field when it has to derive a strategy, and
      // a pointer into a removed message can only mislead it).
      managed.branchFromMessageId = anchor.messageId
      managed.branchSeedApplied = true
    } else if (degraded) {
      // The same strategy a Branch falls back to: a fresh provider session whose first turn is
      // seeded with this transcript (`getBranchSeedMessages` reads the live messages, so the seed is
      // the kept conversation and nothing else).
      managed.branchContextStrategy = 'seeded-fresh-session'
      managed.branchSeedApplied = false
      managed.branchFromSdkSessionId = undefined
      managed.branchFromSessionPath = undefined
      managed.branchFromSdkCwd = undefined
      managed.branchFromSdkTurnId = undefined
      managed.branchFromMessageId = undefined
    } else {
      managed.branchContextStrategy = undefined
      managed.branchFromSdkSessionId = undefined
      managed.branchFromSessionPath = undefined
      managed.branchFromSdkCwd = undefined
      managed.branchFromSdkTurnId = undefined
      managed.branchFromMessageId = undefined
      managed.branchSeedApplied = undefined
    }
    // Either way the next turn builds a new SDK session: a fork when there was an anchor, a seeded
    // fresh one when the kept transcript had no fork point, and a plain fresh one when the cut
    // emptied the transcript.
    managed.sdkSessionId = undefined

    managed.messages = kept
    managed.messagesLoaded = true
    managed.wasInterrupted = false
    managed.pendingCompactionNotice = false
    // Counters that described the transcript we just shortened. Usage is tracked
    // per session, not per message, so the next turn's `context_usage` is what
    // makes it exact again.
    managed.tokenUsage = { ...DEFAULT_TOKEN_USAGE }
    managed.messageCount = kept.length
    managed.preview = kept.find(message => message.role === 'user' && !message.hidden)?.content?.slice(0, 200) || undefined
    managed.lastFinalMessageId = [...kept]
      .reverse()
      .find(message => message.role === 'assistant' && !message.isIntermediate)?.id
    const lastKept = kept[kept.length - 1]
    managed.lastMessageRole = lastKept && (
      lastKept.role === 'user' || lastKept.role === 'assistant' || lastKept.role === 'plan'
      || lastKept.role === 'tool' || lastKept.role === 'error'
    ) ? lastKept.role : undefined

    // An anchor whose message is gone would let a later fork resume past the cut.
    if (sessionPath) {
      const keepIds = new Set(kept.map(message => message.id))
      if (provider === 'pi') {
        await prunePiTurnAnchors(sessionPath, keepIds)
      } else {
        await pruneClaudeTurnAnchors(sessionPath, keepIds)
      }
    }

    // Drop the live agent so the next turn is built with the fork parameters above.
    await this.disposeManagedAgentRuntime(managed, 'conversation rewind')

    this.persistSession(managed)
    await this.flushSession(sessionId)

    this.sendEvent({
      type: 'transcript_rewound',
      sessionId,
      fromMessageId: messageId,
      removedCount,
      messageCount: kept.length,
      forked,
      degraded,
    }, managed.workspace.id)

    return { removedCount, messageCount: kept.length, forked, degraded }
  }

  /**
   * Where the last compaction left the transcript, or -1 when nothing was compacted.
   *
   * A compaction replaces the turns before it with a summary the model carries instead, and the
   * transcript records that with a marker (`role:'info'`, `statusType:'compaction_complete'`) that
   * is persisted and survives a reload. The **last** such marker is the boundary: everything at or
   * before it may exist only as a summary.
   */
  private lastCompactionIndex(messages: ManagedSession['messages']): number {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const message = messages[index]
      if (message.role === 'info' && message.statusType === 'compaction_complete') return index
    }
    return -1
  }

  /**
   * The provider's own id for the last assistant turn that survives a cut.
   *
   * Anchors are written only for final (non-intermediate) assistant messages, so a
   * cut that lands right after a user message resolves to the previous turn's
   * answer — exactly where the model should continue from.
   */
  private async resolveRewindAnchor(
    managed: ManagedSession,
    kept: ManagedSession['messages'],
    provider: string,
    sessionPath: string,
  ): Promise<{ anchorId: string; messageId: string } | undefined> {
    for (let index = kept.length - 1; index >= 0; index -= 1) {
      const message = kept[index]
      if (message.role !== 'assistant' || message.isIntermediate || message.isThinking) continue

      if (provider === 'pi') {
        const anchorId = await getPiTurnAnchor(sessionPath, message.id)
        if (anchorId) return { anchorId, messageId: message.id }
        continue
      }

      const anchor = await getClaudeTurnAnchor(sessionPath, message.id)
      if (!anchor) continue
      // An anchor belongs to the SDK session that produced it; resuming another
      // lineage with it fails at the provider, so it is not a usable cut point.
      if (anchor.sdkSessionId !== managed.sdkSessionId) continue
      if (!isClaudeMessageUuid(anchor.sdkMessageUuid)) continue
      return { anchorId: anchor.sdkMessageUuid, messageId: message.id }
    }
    return undefined
  }

  /**
   * Rebuild the model-facing attachments of a stored message from the files
   * already kept beside this session, so a re-sent turn sees what the first one saw.
   */
  private rebuildStoredAttachments(attachments?: StoredAttachment[]): FileAttachment[] {
    return (attachments ?? [])
      .map(attachment => attachment.storedPath ? readFileAttachment(attachment.storedPath) : null)
      .filter((attachment): attachment is FileAttachment => Boolean(attachment))
  }

  /**
   * Replace a question with edited text and run it again — "edit and resend".
   *
   * A cut at this message removes the question and everything that answered it,
   * then the edited text is sent as a new question. Attachments ride along: an
   * edit changes the words, not the files that came with them.
   *
   * "Save without sending" is deliberately absent: the model has already been
   * told the old text, so changing the transcript alone would leave the screen and
   * the model's memory disagreeing. Either the question is re-asked, or nothing
   * changes.
   */
  async editAndResend(sessionId: string, messageId: string, content: string): Promise<RewindResult> {
    const managed = this.requireIdleSession(sessionId, 'edit a message')
    await this.ensureMessagesLoaded(managed)

    const target = managed.messages.find(message => message.id === messageId)
    if (!target) {
      throw new CodedError('REWIND_UNAVAILABLE', 'That message is no longer in this conversation.')
    }
    if (target.role !== 'user') {
      throw new CodedError('REWIND_UNAVAILABLE', 'Only a question can be edited and sent again.')
    }
    if (!content.trim() && !(target.attachments?.length ?? 0)) {
      throw new CodedError('REWIND_UNAVAILABLE', 'Type something, or keep the attachment.')
    }

    const fileAttachments = this.rebuildStoredAttachments(target.attachments)

    const result = await this.rewindTo(sessionId, messageId)
    await this.sendMessage(
      sessionId,
      content,
      fileAttachments.length > 0 ? fileAttachments : undefined,
      target.attachments,
    )
    return result
  }

  /**
   * Remove a message and everything after it — "delete from here".
   *
   * There is no tree to fall back into: a transcript is linear, so the messages
   * after the cut have nothing to attach to and go with it. The caller is expected
   * to have confirmed that with the person (the UI counts what will go).
   * Nothing is sent afterwards — the next turn is whatever the person asks next.
   */
  async deleteMessage(sessionId: string, messageId: string): Promise<RewindResult> {
    const managed = this.requireIdleSession(sessionId, 'delete a message')
    await this.ensureMessagesLoaded(managed)

    if (!managed.messages.some(message => message.id === messageId)) {
      throw new CodedError('REWIND_UNAVAILABLE', 'That message is no longer in this conversation.')
    }
    return this.rewindTo(sessionId, messageId)
  }

  /**
   * Re-run the last question with the same text — the "regenerate" affordance.
   *
   * In a linear transcript this is a rewind to (and including) that user message
   * followed by an ordinary send: the old turn is replaced rather than sitting
   * above a second answer. Attachments ride along through the stored-attachment
   * path, so an attachment-only question regenerates too.
   */
  async regenerateLastTurn(sessionId: string): Promise<RewindResult> {
    const managed = this.requireIdleSession(sessionId, 'regenerate this reply')
    await this.ensureMessagesLoaded(managed)

    const target = [...managed.messages].reverse().find(message =>
      message.role === 'user' && !message.isQueued && !message.hidden
    )
    if (!target) {
      throw new CodedError('REWIND_UNAVAILABLE', 'This conversation has no question to regenerate.')
    }
    if (!target.content.trim() && !(target.attachments?.length ?? 0)) {
      throw new CodedError('REWIND_UNAVAILABLE', 'That question has no text or attachments to send again.')
    }

    // Rebuild the model-facing attachments from the files already stored beside
    // this session, so the regenerated turn sees what the first one saw.
    const fileAttachments = this.rebuildStoredAttachments(target.attachments)

    const result = await this.rewindTo(sessionId, target.id)

    // The rewind put the model's context back at the previous turn; this send is
    // the new answer. A failure here leaves the transcript shorter than it was —
    // the caller surfaces it, and resending is one click away.
    await this.sendMessage(
      sessionId,
      target.content,
      fileAttachments.length > 0 ? fileAttachments : undefined,
      target.attachments,
    )
    return result
  }

  /** Every stretch of this session's conversation, newest first. */
  listConversations(sessionId: string): SessionConversation[] {
    const managed = this.sessions.get(sessionId)
    if (!managed) return []

    const summaries = listStoredConversations(managed.workspace.rootPath, sessionId)
    // A session created in this process but never persisted (or one whose live
    // file has not been written yet) still needs its row.
    if (!summaries.some(s => s.isLive)) {
      summaries.push(liveConversationSummary(
        managed.conversationId ?? sessionId,
        managed.conversationStartedAt ?? managed.createdAt ?? Date.now(),
        managed,
      ))
    }
    return summaries.sort((a, b) => b.startedAt - a.startedAt)
  }

  /**
   * Refuse a conversation swap while the session is busy.
   *
   * A swap mid-turn would need a decision about which conversation the in-flight
   * work belongs to; queueing the swap instead is what `/compact` used to do and
   * it only produced surprises. Same answer as manual compaction: wait or stop.
   */
  private requireIdleSession(sessionId: string, action: string): ManagedSession {
    const managed = this.sessions.get(sessionId)
    if (!managed) throw new Error(`Session not found: ${sessionId}`)
    if (managed.isProcessing || managed.messageQueue.length > 0) {
      throw new CodedError(
        'CONVERSATION_UNAVAILABLE',
        `Cannot ${action} while a reply is in progress. Wait for the current turn to finish.`,
      )
    }
    return managed
  }

  /**
   * Build, mask and write the current snapshot, throwing if masking refuses.
   *
   * Used where "written" is a promise the user is about to rely on — archiving a conversation
   * renames `session.jsonl` rather than rewriting it, so a masked write has to land first.
   */
  private async persistSessionNow(managed: ManagedSession): Promise<void> {
    if (!managed.messagesLoaded) this.hydrateMessagesForColdPersist(managed)
    const snapshot = this.buildStoredSession(managed)
    const masked = await this.maskStoredSession(managed, snapshot)
    sessionPersistenceQueue.enqueue(masked)
    await sessionPersistenceQueue.flush(managed.id)
  }

  /**
   * Let go of the live agent and land pending writes before a file swap.
   *
   * Returns the id the live stretch will be archived under. The queue's remembered
   * header signature is dropped with the file it described, so the write that
   * follows the swap is not merged with the archived header's metadata.
   */
  private async swapPrecondition(managed: ManagedSession): Promise<string | undefined> {
    // `/reset` and a conversation switch archive `session.jsonl` by renaming it. With masking
    // on, the file has to already be the masked snapshot; a failed mask must abort the swap
    // instead of leaving plaintext in `conversations/`.
    const { runtime } = await this.maskingContextFor(managed)
    if (runtime) await this.persistSessionNow(managed)
    await this.flushSession(managed.id)
    sessionPersistenceQueue.cancel(managed.id)
    await this.disposeManagedAgentRuntime(managed, 'conversation swap')

    return managed.conversationId ?? managed.id
  }

  /** Reset everything that belongs to one conversation stretch. */
  private resetConversationState(managed: ManagedSession, conversationId: string, startedAt: number): void {
    // Read tracking belongs to the transcript being replaced: an empty conversation
    // has nothing unread, and the old read cursor names a message it no longer holds.
    const hadUnread = managed.hasUnread === true
    managed.lastReadMessageId = undefined
    managed.hasUnread = false
    if (hadUnread) this.emitUnreadSummaryChanged()

    managed.messages = []
    managed.messagesLoaded = true
    managed.sdkSessionId = undefined
    // This is a brand-new transcript: it has not been through the lazy upgrade, and inheriting
    // `true` from the stretch that was just archived would make the marker describe another
    // conversation. The next send upgrades the (empty) transcript cheaply.
    managed.transcriptMasked = false
    managed.tokenUsage = { ...DEFAULT_TOKEN_USAGE }
    managed.conversationId = conversationId
    managed.conversationStartedAt = startedAt
    managed.lastMessageAt = startedAt
    managed.preview = undefined
    managed.messageCount = 0
    managed.lastMessageRole = undefined
    managed.lastFinalMessageId = undefined
    managed.wasInterrupted = false
    managed.pendingCompactionNotice = false
    // The archived conversation's message ids never come back; the masked forms are dead weight.
    this.maskedMessageCache.delete(managed.id)
  }

  async deleteSession(sessionId: string): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      sessionLog.warn(`Cannot delete session: ${sessionId} not found`)
      return
    }

    // Get workspace slug before deleting
    const workspaceRootPath = managed.workspace.rootPath

    // If processing is in progress, force-abort via Query.close() and wait for cleanup
    if (managed.isProcessing && managed.agent) {
      managed.agent.forceAbort(AbortReason.UserStop)
      // Brief wait for the query to finish tearing down before we delete session files.
      // Prevents file corruption from overlapping writes during rapid delete operations.
      await new Promise(resolve => setTimeout(resolve, 100))
    }

    // Revoke share if session was shared (prevent orphaned viewer copies)
    if (managed.sharedId) {
      try {
        const { VIEWER_URL } = await import('@craft-agent/shared/branding')
        const response = await fetch(
          `${VIEWER_URL}/s/api/${managed.sharedId}`,
          { method: 'DELETE', signal: AbortSignal.timeout(5000) }
        )
        if (!response.ok) {
          sessionLog.warn(`Failed to revoke share for ${sessionId}: HTTP ${response.status}`)
        } else {
          sessionLog.info(`Revoked share for deleted session ${sessionId}`)
        }
      } catch (error) {
        sessionLog.warn(`Failed to revoke share for ${sessionId}:`, error)
      }
    }

    // Clean up delta flush timers to prevent orphaned timers
    const timer = this.deltaFlushTimers.get(sessionId)
    if (timer) {
      clearTimeout(timer)
      this.deltaFlushTimers.delete(sessionId)
    }
    this.pendingDeltas.delete(sessionId)
    // Stop any masking pass or transcript upgrade for the session before its files go away.
    this.abortMaskingWork(sessionId, 'session deleted')
    this.maskedMessageCache.delete(sessionId)
    const persistState = this.persistStates.get(sessionId)
    this.persistStates.delete(sessionId)
    persistState?.waiters.splice(0).forEach((waiter) => waiter.resolve())
    clearBrowserProfilePromptState(sessionId)
    clearAndroidPhonePromptState(sessionId)
    clearBrowserHostState(sessionId)
    clearRecordingHostState(sessionId)
    clearToolSurfaceState(sessionId)
    this.clearAdminRememberApprovalsForSession(sessionId)
    this.clearPendingPermissionRequestsForSession(sessionId)

    // Cancel any pending persistence write (session is being deleted, no need to save)
    sessionPersistenceQueue.cancel(sessionId)

    // Clean up session-scoped tool callbacks to prevent memory accumulation
    unregisterSessionScopedToolCallbacks(sessionId)

    // Destroy browser instances bound to this session
    const sessionBpm = this.getBrowserPaneManagerForSession(sessionId)
    if (sessionBpm) {
      sessionBpm.destroyForSession(sessionId)
    }
    // Drop the device bridges this session held on destroy.
    for (const key of [...this.remoteDeviceBpms.keys()]) {
      if (key.startsWith(`${sessionId}::`)) this.remoteDeviceBpms.delete(key)
    }

    // Dispose agent to clean up ConfigWatchers, event listeners, MCP connections
    if (managed.agent) {
      managed.agent.dispose()
    }

    // Stop pool server (HTTP MCP server for external SDK subprocesses)
    if (managed.poolServer) {
      managed.poolServer.stop().catch(err => {
        sessionLog.warn(`Failed to stop pool server for ${sessionId}: ${err instanceof Error ? err.message : err}`)
      })
    }

    // Cancel any pending source-activation auto-retry timer (craft-agents-oss#804).
    if (managed.autoRetryTimer) {
      clearTimeout(managed.autoRetryTimer)
      managed.autoRetryTimer = undefined
    }
    managed.autoRetryPending = undefined

    this.sessions.delete(sessionId)

    // Clean up session metadata in AutomationSystem (prevents memory leak)
    const automationSystem = this.automationSystems.get(workspaceRootPath)
    if (automationSystem) {
      automationSystem.removeSessionMetadata(sessionId)
    }

    // Delete from disk too
    deleteStoredSession(workspaceRootPath, sessionId)

    // Notify all windows for this workspace that the session was deleted
    this.sendEvent({ type: 'session_deleted', sessionId }, managed.workspace.id)
    this.emitUnreadSummaryChanged()

    // Clean up attachments directory (handled by deleteStoredSession for workspace-scoped storage)
    sessionLog.info(`Deleted session ${sessionId}`)
  }

  /**
   * What the model is told on the first turn after a compaction. A stale or missing
   * snapshot deliberately yields no numbers: the pre-compaction `inputTokens` would
   * read as "still full", which is the exact misjudgement this notice exists to stop.
   */
  private buildPostCompactionNotice(managed: ManagedSession): string {
    const usage: ContextUsageSnapshot | undefined = managed.tokenUsage?.contextUsage
    const usedTokens = usage && !usage.isStale ? usage.usedTokens : null
    const limitTokens = usage && !usage.isStale ? usage.limitTokens : undefined
    const percent = typeof usedTokens === 'number' && limitTokens && limitTokens > 0
      ? Math.round((usedTokens / limitTokens) * 100)
      : null
    const occupancy = typeof usedTokens === 'number' && limitTokens && percent !== null
      ? `${usedTokens.toLocaleString('en-US')} of ${limitTokens.toLocaleString('en-US')} tokens (${percent}%)`
      : 'far below the window limit'
    return `<system-reminder>The conversation was just compacted. Context occupancy is now ${occupancy}, so there is ample room to keep working. Continue the task normally.</system-reminder>`
  }

  async sendMessage(
    sessionId: string,
    message: string,
    attachments?: FileAttachment[],
    storedAttachments?: StoredAttachment[],
    options?: SendMessageOptions,
    existingMessageId?: string,
    _isAuthRetry?: boolean,
    /**
     * Internal hook fired after the user message has been pushed to
     * `managed.messages` and persisted to disk, but before the model-streaming
     * work begins. The RPC handler uses this to send a synchronous "accepted"
     * ack to the client so a crash mid-stream doesn't lose the user message
     * (#616). Pre-persist errors still reject the outer promise as before.
     */
    onAck?: (messageId: string) => void,
  ): Promise<MidStreamSendOutcome | void> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      throw new Error(`Session ${sessionId} not found`)
    }

    // The folder this conversation works in. The path stays in the header
    // (it is still shown, and re-creating the folder makes it valid again), but no turn may
    // start against a directory that is gone: Claude would silently fall back to the session
    // folder while the prompt still names the old path, and Pi would fail with a raw ENOENT.
    const sessionWorkingDirectory = managed.workingDirectory?.trim()
    if (!options?.hidden && sessionWorkingDirectory && !isValidWorkingDirectory(expandPath(sessionWorkingDirectory)).valid) {
      throw new Error(
        `This conversation's working directory "${sessionWorkingDirectory}" no longer exists. Choose a working directory before sending.`,
      )
    }

    // Source-activation auto-retry dedup (craft-agents-oss#804). When the server
    // has just scheduled or committed a "[<slug> activated]" retry, drop a matching
    // duplicate that arrives from a legacy renderer still running the client-side
    // auto_retry. The first matching caller wins (server timer or legacy RPC,
    // whichever arrives first), subsequent matching calls within the deadline drop.
    // The server's own retry may carry steered corrections, so a legacy renderer's plain copy no
    // longer equals it: it claims the slot directly (that copy is then dropped as a duplicate).
    const activationResend = managed.pendingActivationResend !== undefined && managed.pendingActivationResend === message
    if (activationResend) {
      managed.pendingActivationResend = undefined
      if (managed.autoRetryPending) managed.autoRetryPending.committed = true
    }
    if (!activationResend && claimAutoRetryPending(managed, message) === 'drop') {
      sessionLog.info(`sendMessage: dropped duplicate source-activation retry for ${sessionId}`)
      return
    }

    // Clear any pending plan execution state when a new user message is sent.
    // The explicit /compact turn immediately after "Accept & Compact" is the
    // one exception: that command is what transitions the pending record from
    // awaiting → ready. Any other message remains a safety valve that cancels it.
    const isCompactCommand = /^\/compact(\s|$)/i.test(message.trim())
    if (!isCompactCommand) {
      delete managed.pendingPlanExecution
      await clearStoredPendingPlanExecution(managed.workspace.rootPath, sessionId)
    }

    // Ensure messages are loaded before we try to add new ones
    await this.ensureMessagesLoaded(managed)

    // A send that arrives while a turn is running waits for it to end: it becomes
    // its own turn after `complete`, so the running turn is never interrupted and
    // the entry can be edited, deleted, reordered, or sent immediately ("Send
    // now") while it waits. The composer never steers — interaction must not
    // depend on the provider. Callers that are not the person at this composer
    // (another session, a system notice) may ask for a silent steer instead
    // (`options.midStreamDelivery === 'steer'`); the text joins the running turn
    // when the payload is text-only and the backend can take it now. If it cannot
    // steer, it still goes ahead of the person's queued follow-ups: an automatic
    // message belongs to the work in flight, which their next request may have
    // nothing to do with.
    // Manual compaction owns the whole turn (the composer disables the action
    // mid-turn). A typed /compact while a turn runs is a mistake, not a message to
    // replay later, and this branch is the authority on `isProcessing`: decide here
    // so a turn that starts during the disk I/O above cannot slip past the check.
    if (managed.isProcessing) {
      if (isCompactCommand) {
        throw new CodedError(
          'COMPACTION_UNAVAILABLE',
          'Compaction is not available while a reply is in progress. Wait for the current turn to finish.',
        )
      }
      const automatic = options?.origin === 'agent' || options?.origin === 'system'
      const userMessage: Message = {
        id: generateMessageId(),
        role: 'user',
        content: message,
        timestamp: this.monotonic(),
        attachments: storedAttachments,
        badges: options?.badges,
        ...(options?.replyTo ? { replyTo: options.replyTo } : {}),
        // Hidden system-generated messages reach the model but never render as a
        // transcript bubble (e.g. background-task-completion nudge).
        ...(options?.hidden ? { hidden: true } : {}),
        // Who said it. Kept apart from `hidden` on purpose: an agent's message must render, but it
        // must not sit in the person's draft tray (see `Message.origin`).
        ...(options?.origin ? { origin: options.origin } : {}),
        ...(options?.fromSessionId ? { fromSessionId: options.fromSessionId } : {}),
        ...(options?.fromSessionName ? { fromSessionName: options.fromSessionName } : {}),
      }

      const agent = managed.agent
      const steered = options?.midStreamDelivery === 'steer'
        && canSilentlySteerPayload(attachments, storedAttachments, options)
        && agent?.canSteerNow?.() === true
        // A manual /compact owns the turn: no agent loop consumes a steer (#1058).
        && agent?.isCompactionInFlight?.() !== true
        && typeof agent.redirect === 'function'
        && agent.redirect(message, { messageId: userMessage.id })
      userMessage.isQueued = !steered

      // Queued rows keep the same order in the transcript and in the queue:
      // crash recovery rebuilds the queue from the transcript.
      if (steered || !automatic) {
        managed.messages.push(userMessage)
      } else {
        // Ahead of the person's queued follow-ups, behind earlier automatic entries.
        const firstHuman = managed.messages.findIndex(m =>
          m.role === 'user' && m.isQueued === true && m.origin !== 'agent' && m.origin !== 'system')
        if (firstHuman === -1) managed.messages.push(userMessage)
        else managed.messages.splice(firstHuman, 0, userMessage)
      }

      this.sendEvent({
        type: 'user_message',
        sessionId,
        message: userMessage,
        status: steered ? 'accepted' : 'queued',
        optimisticMessageId: options?.optimisticMessageId
      }, managed.workspace.id)

      if (steered && agent) {
        // A steer can still go undelivered at the end of the turn (Claude waits
        // for a tool boundary): `steer_undelivered` replays it from here.
        if (agent.takePendingSteers && userMessage.id) {
          (managed.acceptedSteers ??= new Map()).set(userMessage.id, { message, attachments, storedAttachments, options, messageId: userMessage.id, optimisticMessageId: options?.optimisticMessageId })
        }
        (managed.turnSteers ??= []).push(message)
        sessionLog.info('mid-stream send steered', { sessionId, queueLengthBefore: managed.messageQueue.length })
      } else {
        const payload: ManagedSession['messageQueue'][number] = { message, attachments, storedAttachments, options, messageId: userMessage.id, optimisticMessageId: options?.optimisticMessageId }
        sessionLog.info('mid-stream send queued', { sessionId, automatic, queueLengthBefore: managed.messageQueue.length })
        if (automatic) {
          const firstHuman = managed.messageQueue.findIndex(q =>
            q.options?.origin !== 'agent' && q.options?.origin !== 'system')
          if (firstHuman === -1) managed.messageQueue.push(payload)
          else managed.messageQueue.splice(firstHuman, 0, payload)
        } else {
          managed.messageQueue.push(payload)
        }
        if (this.decisionFeatureActive('midTurnMessages')) payload.continuationCheck = this.markQueuedContinuation(managed, payload)
      }
      this.sendQueueState(managed)

      this.persistSession(managed)
      // Force a synchronous flush so the user message is genuinely on disk
      // before we tell the renderer "queued" — `persistSession` only
      // enqueues with a 500ms debounce. (#616 reliability fix.)
      await this.flushSession(managed.id)
      onAck?.(userMessage.id)
      return { delivery: steered ? 'steered' : 'queued' }
    }

    // Add user message with stored attachments for persistence
    // Skip if existingMessageId is provided (message was already created when queued)
    let userMessage: Message
    if (existingMessageId) {
      // Find existing message (already added when queued)
      userMessage = managed.messages.find(m => m.id === existingMessageId)!
      if (!userMessage) {
        throw new Error(`Existing message ${existingMessageId} not found`)
      }
    } else {
      // Create new message
      userMessage = {
        id: generateMessageId(),
        role: 'user',
        content: message,
        timestamp: this.monotonic(),
        attachments: storedAttachments, // Include for persistence (has thumbnailBase64)
        badges: options?.badges,  // Include content badges (sources, skills with embedded icons)
        ...(options?.replyTo ? { replyTo: options.replyTo } : {}),
        // Hidden system-generated messages reach the model but never render as a
        // transcript bubble (e.g. background-task-completion nudge).
        ...(options?.hidden ? { hidden: true } : {}),
        ...(options?.origin ? { origin: options.origin } : {}),
        ...(options?.fromSessionId ? { fromSessionId: options.fromSessionId } : {}),
        ...(options?.fromSessionName ? { fromSessionName: options.fromSessionName } : {}),
      }
      managed.messages.push(userMessage)

      // Update lastMessageRole for badge display. Skip for hidden messages so the
      // session-list preview isn't briefly driven by an invisible system nudge.
      if (!options?.hidden) {
        managed.lastMessageRole = 'user'
      }

      // Persist + flush before announcing — the user message must be
      // genuinely on disk before we tell the renderer "accepted", and
      // `persistSession` is debounced (500ms). #616.
      this.persistSession(managed)
      await this.flushSession(managed.id)
      onAck?.(userMessage.id)

      // Emit user_message event so UI can confirm the optimistic message
      this.sendEvent({
        type: 'user_message',
        sessionId,
        message: userMessage,
        status: 'accepted',
        optimisticMessageId: options?.optimisticMessageId
      }, managed.workspace.id)

      // Reconcile any optimistic queued flag: this message is running now.
      this.sendQueueState(managed)

      // If this is the first user message and no title exists, set one immediately
      // AI generation will enhance it later, but we always have a title from the start
      // Automation sessions (triggeredBy set) already have a title and skip AI generation entirely
      const isFirstUserMessage = managed.messages.filter(m => m.role === 'user').length === 1
      // Smart titles: the first message was small talk; title this one if the name is still automatic.
      const titlesDeferredMessage = !isFirstUserMessage && !options?.hidden && managed.titleDeferred && managed.name === managed.autoTitle
      if ((isFirstUserMessage && !managed.name && !managed.triggeredBy) || titlesDeferredMessage) {
        managed.titleDeferred = false
        // Replace bracket mentions with their display labels (e.g. [skill:ws:commit] -> "Commit")
        // so titles show human-readable names instead of raw IDs
        let titleSource = message
        if (options?.badges) {
          for (const badge of options.badges) {
            if (badge.rawText && badge.label) {
              titleSource = titleSource.replace(badge.rawText, badge.label)
            }
          }
        }
        // Sanitize: strip any remaining bracket mentions, XML blocks, tags
        const sanitized = sanitizeForTitle(titleSource)
        const initialTitle = sanitized.slice(0, 50) + (sanitized.length > 50 ? '…' : '')
        managed.name = initialTitle
        managed.autoTitle = initialTitle
        this.persistSession(managed)
        // Flush immediately so disk is authoritative before notifying renderer
        await this.flushSession(managed.id)
        this.sendEvent({
          type: 'title_generated',
          sessionId,
          title: initialTitle,
        }, managed.workspace.id)

        // Generate AI title asynchronously using agent's SDK
        // (waits briefly for agent creation if needed)
        void this.generateTitleUnlessSmallTalk(managed, message)
      }
    }

    // Evaluate auto-label rules against the user message (common path for both
    // fresh and queued messages). Regex rules run synchronously here; semantic
    // rules (decision model) run fire-and-forget so they never delay the turn,
    // and merge their matches when they arrive.
    // Hidden messages (auto-retries, system nudges) are not user-authored: they label nothing.
    if (!options?.hidden) {
      try {
        const labelTree = listLabels(managed.workspace.rootPath)
        this.applyAutoLabelMatches(managed, evaluateAutoLabels(message, labelTree))
        void this.applySemanticAutoLabels(managed, message, labelTree)
      } catch (e) {
        sessionLog.warn(`Auto-label evaluation failed for session ${sessionId}:`, e)
      }
    }

    managed.lastMessageAt = Date.now()
    // …the volatile prompt line follows the workspace default too, when it changed.
    this.syncBrowserProfilePromptState(managed.id)
    // Whatever the prompt just named is this turn's target. Unnamed browser commands read this
    // snapshot for the whole turn, so a settings edit cannot move them to another account after
    // the agent was told where it works.
    this.turnBrowserProfiles.set(managed.id, this.getBrowserProfileForSession(managed.id))
    // A conversation that already bound a phone is resolved once here too: the only replacement
    // phone (the old one unplugged) moves the binding, and the prompt says so before any tool runs.
    await this.syncAndroidPhonePromptState(managed.id)
    this.setProcessing(managed, true)
    managed.streamingText = ''
    managed.streamingTurnId = undefined
    managed.processingGeneration++
    managed.turnStartFinalMessageId = this.getLastFinalAssistantMessageId(managed.messages)
    managed.lastTurnUsage = undefined
    // A new turn: an auto-retry of this one already carries the earlier turn's steers.
    managed.turnSteers = []
    // The person's own message starts a fresh goal and makes any judge in flight stale; the
    // loop's own continuation does neither.
    if (!options?.hidden) {
      managed.loopRounds = undefined
      managed.loopJudgeToken = (managed.loopJudgeToken ?? 0) + 1
    }

    // Reset auth retry flag for this new message (allows one retry per message)
    // IMPORTANT: Skip reset if this is an auth retry call - the flag is already true
    // and resetting it would allow infinite retry loops
    // Note: authRetryInProgress is NOT reset here - it's managed by the retry logic
    if (!_isAuthRetry) {
      managed.authRetryAttempted = false
    }

    // Store message/attachments for potential retry after auth refresh
    // (SDK subprocess caches token at startup, so if it expires mid-session,
    // we need to recreate the agent and retry the message)
    managed.lastSentMessage = message
    managed.lastSentAttachments = attachments
    managed.lastSentStoredAttachments = storedAttachments
    managed.lastSentOptions = options
    const replayedIds = existingMessageId ? managed.replayMergedIds?.get(existingMessageId) : undefined
    if (existingMessageId) managed.replayMergedIds?.delete(existingMessageId)
    managed.lastSentMessageIds = replayedIds ?? [userMessage.id]

    // Capture the generation to detect if a new request supersedes this one.
    // This prevents the finally block from clobbering state when a follow-up message arrives.
    const myGeneration = managed.processingGeneration
    // A Stop from now on (not a stale stopRequested flag) keeps this turn from starting.
    const turnStopEpoch = managed.stopEpoch ?? 0

    // Pre-enable sources required by invoked skills (Issue #249)
    // This eliminates the two-turn penalty where the agent discovers missing sources at runtime.
    // Uses targeted loadSkillBySlug() instead of loadAllSkills() to avoid O(N) filesystem scans.
    if (options?.skillSlugs?.length) {
      try {
        const workspaceRoot = managed.workspace.rootPath

        const requiredSources = new Set<string>()
        for (const slug of options.skillSlugs) {
          const skill = loadSkillBySlug(workspaceRoot, slug, projectFolderOfSession(managed) ?? managed.workingDirectory)
          if (skill?.metadata.requiredSources) {
            for (const src of skill.metadata.requiredSources) {
              requiredSources.add(src)
            }
          }
        }

        if (requiredSources.size > 0) {
          const currentSlugs = new Set(managed.enabledSourceSlugs || [])
          const toEnable: string[] = []
          const skipped: string[] = []
          const candidateSlugs = Array.from(requiredSources)
          const loadedSources = getSourcesBySlugs(workspaceRoot, candidateSlugs)
          const usableSources = new Set(
            loadedSources
              .filter(isSourceUsable)
              .map(source => source.config.slug)
          )

          for (const srcSlug of candidateSlugs) {
            if (currentSlugs.has(srcSlug)) continue
            if (usableSources.has(srcSlug)) {
              toEnable.push(srcSlug)
            } else {
              skipped.push(srcSlug)
            }
          }

          if (skipped.length > 0) {
            sessionLog.warn(`Skill requires sources that are not usable (missing or unauthenticated): ${skipped.join(', ')}`)
          }

          if (toEnable.length > 0) {
            managed.enabledSourceSlugs = [...(managed.enabledSourceSlugs || []), ...toEnable]
            sessionLog.info(`Pre-enabled sources for skill invocation: ${toEnable.join(', ')}`)
            this.persistSession(managed)
            this.sendEvent({
              type: 'sources_changed',
              sessionId,
              enabledSourceSlugs: managed.enabledSourceSlugs,
            }, managed.workspace.id)
          }
        }
      } catch (e) {
        sessionLog.warn(`Failed to pre-enable skill sources for session ${sessionId}:`, e)
      }
    }

    // Decision-model checks for this turn run while the agent is set up below.
    const preTurnDecisions = this.startPreTurnDecisions(managed, message, options, { activationResend, authRetry: _isAuthRetry, attachments })

    // Start perf span for entire sendMessage flow
    const sendSpan = perf.span('session.sendMessage', { sessionId })

    const workspaceRootPath = managed.workspace.rootPath
    const enabledSlugs = managed.enabledSourceSlugs ?? []
    const hasSources = enabledSlugs.length > 0

    // Load enabled sources up-front so we can refresh tokens BEFORE getOrCreateAgent
    // runs its internal cold-session build. Otherwise that build sees stale tokens
    // and emits AUTH_REQUIRED, causing a brief "needs_auth" UI flicker before the
    // post-build refresh restores state (#710).
    const sources: LoadedSource[] = hasSources
      ? getSourcesBySlugs(workspaceRootPath, enabledSlugs)
      : []

    if (hasSources && managed.tokenRefreshManager) {
      const refreshResult = await refreshExpiredCredentials(sources, managed.tokenRefreshManager)
      if (refreshResult.failedSources.length > 0) {
        sessionLog.warn('[OAuth] Some sources failed token refresh:', refreshResult.failedSources.map(f => f.slug))
      }
      if (refreshResult.refreshedCount > 0) {
        sendSpan.mark('oauth.refreshed')
      }
    }

    // Get or create the agent (lazy loading). Its internal cold-session build at
    // ~L2956 now sees fresh tokens (or correctly-needs_auth failed sources, since
    // ensureFreshToken mirrors the disk write to source.config in-memory).
    const agent = await this.getOrCreateAgent(managed)
    sendSpan.mark('agent.ready')

    // Always set all sources for context (even if none are enabled), including built-ins
    const allSources = loadAllSources(workspaceRootPath)
    agent.setAllSources(allSources)
    sendSpan.mark('sources.loaded')

    // Apply source servers if any are enabled
    if (hasSources) {
      const sessionPath = getSessionStoragePath(workspaceRootPath, sessionId)
      // Single fresh build — tokens already refreshed above.
      const { mcpServers, apiServers, errors } = await buildServersFromSources(sources, sessionPath, managed.tokenRefreshManager, agent.getSummarizeCallback(), (text) => this.maskLargeResultText(managed, text))
      if (errors.length > 0) {
        sessionLog.warn(`Source build errors:`, errors)
      }

      const mcpCount = Object.keys(mcpServers).length
      const apiCount = Object.keys(apiServers).length
      if (mcpCount > 0 || apiCount > 0 || enabledSlugs.length > 0) {
        const usableSources = sources.filter(isSourceUsable)
        const intendedSlugs = usableSources.map(s => s.config.slug)
        await agent.setSourceServers(mcpServers, apiServers, intendedSlugs)
        sessionLog.info(`Applied ${mcpCount} MCP + ${apiCount} API sources to session ${sessionId} (${allSources.length} total)`)
      }
      sendSpan.mark('servers.applied')
    }

    try {
      sessionLog.info('Starting chat for session:', sessionId)
      sessionLog.info('Workspace:', JSON.stringify(managed.workspace, null, 2))
      sessionLog.info('Message:', message)
      sessionLog.info('Agent model:', agent.getModel())
      sessionLog.info('process.cwd():', process.cwd())

      // Process the message through the agent
      sessionLog.info('Calling agent.chat()...')
      if (attachments?.length) {
        sessionLog.info('Attachments:', attachments.length)
      }

      // Skills mentioned via @mentions are resolved by the UI layer (extractBadges
      // in mentions.ts), which injects fully-qualified names in the rawText.
      // No transformation needed here.

      // Ensure main process reads tool metadata from the correct session directory.
      // This must be set before each chat() call since multiple sessions share the process.
      const chatSessionDir = getSessionStoragePath(workspaceRootPath, sessionId)
      toolMetadataStore.setSessionDir(chatSessionDir)

      // Transient guidance for this turn (interruption notice, decision-model suggestion) travels
      // as `turnContext`: the model sees it after the message, in <system-reminder> tags, but it
      // is not part of the stored message nor of the resend after a source activation.
      const turnContext: string[] = []
      // A /compact turn takes no turn context, so the notice waits for the next real turn.
      if (managed.wasInterrupted && !isCompactCommand) {
        turnContext.push('<system-reminder>The previous assistant response was interrupted by the user and may be incomplete. Do not repeat or continue the interrupted response unless asked. Focus on the new message above.</system-reminder>')
        managed.wasInterrupted = false
      }
      // Same one-shot rule: the first real turn after a compaction is told what the
      // window actually looks like now, so it does not keep wrapping up from a stale count.
      if (managed.pendingCompactionNotice && !isCompactCommand) {
        turnContext.push(this.buildPostCompactionNotice(managed))
        managed.pendingCompactionNotice = false
      }

      const messageBackendContext = resolveBackendContext({
        sessionConnectionSlug: managed.llmConnection,
        workspaceDefaultConnectionSlug: loadWorkspaceConfig(workspaceRootPath)?.defaults?.defaultLlmConnection,
        managedModel: managed.model,
      })
      const modelInputAttachments = filterAttachmentsForModelInput(
        attachments,
        messageBackendContext.connection,
        messageBackendContext.resolvedModel,
      )
      if (modelInputAttachments.omittedImages.length > 0) {
        const omittedNames = modelInputAttachments.omittedImages.map(a => a.name).join(', ')
        sessionLog.info(`Omitting ${modelInputAttachments.omittedImages.length} image attachment(s) from model input for ${messageBackendContext.resolvedModel}: ${omittedNames}`)
        this.sendEvent({
          type: 'info',
          sessionId,
          message: `Image attachment${modelInputAttachments.omittedImages.length === 1 ? '' : 's'} not sent because image input is disabled for ${messageBackendContext.resolvedModel}.`,
          level: 'warning',
        }, managed.workspace.id)
      }

      const { thinkingOverride, suggestionHint } = preTurnDecisions ? await preTurnDecisions : { thinkingOverride: null, suggestionHint: null }
      // Stopped, superseded or deleted while the agent was set up or the pre-turn checks ran: do not
      // start the turn.
      const stoppedMeanwhile = (managed.stopEpoch ?? 0) !== turnStopEpoch
      const superseded = managed.processingGeneration !== myGeneration
      const deleted = this.sessions.get(sessionId) !== managed
      if (stoppedMeanwhile || superseded || deleted) {
        sessionLog.info(`Turn for session ${sessionId} not started: ${deleted ? 'deleted' : superseded ? 'superseded' : 'stopped'} before it began`)
        sendSpan.mark('chat.not_started')
        if (deleted) return  // the finally block below cleans up
        sendSpan.end()
        if (!superseded) this.onProcessingStopped(sessionId, 'interrupted')
        return
      }
      if (suggestionHint) turnContext.push(suggestionHint)
      // A /compact turn takes neither: trailing text would become compaction instructions.
      const chatOptions: ChatOptions = {
        ...(thinkingOverride ? { thinkingOverride } : {}),
        ...(turnContext.length > 0 && !isCompactCommand ? { turnContext: turnContext.join('\n\n') } : {}),
      }

      sendSpan.mark('chat.starting')
      const chatIterator = agent.chat(message, modelInputAttachments.attachments, Object.keys(chatOptions).length > 0 ? chatOptions : undefined)
      sessionLog.info('Got chat iterator, starting iteration...')

      for await (const event of chatIterator) {
        // Handoff may start a new turn before the old SDK iterator settles.
        // Pending steers were transferred synchronously at the handoff boundary;
        // trailing old events must not complete or mutate the replacement turn.
        if (managed.processingGeneration !== myGeneration) {
          sendSpan.mark('chat.superseded')
          sendSpan.end()
          return
        }
        // Log events (skip noisy text_delta)
        if (event.type !== 'text_delta') {
          if (event.type === 'tool_start') {
            sessionLog.info(`tool_start: ${event.toolName} (${event.toolUseId})`)
          } else if (event.type === 'tool_result') {
            sessionLog.info(`tool_result: ${event.toolUseId} isError=${event.isError}`)
          } else {
            sessionLog.info('Got event:', event.type)
          }
        }

        // Process the event first
        await this.processEvent(managed, event)

        // Fallback: Capture SDK session ID if the onSdkSessionIdUpdate callback didn't fire.
        // Primary capture happens in getOrCreateAgent() via onSdkSessionIdUpdate callback,
        // which immediately flushes to disk. This fallback handles edge cases where the
        // callback might not fire (e.g., SDK version mismatch, callback not supported).
        if (!managed.sdkSessionId) {
          const sdkId = agent.getSessionId()
          if (sdkId) {
            managed.sdkSessionId = sdkId
            sessionLog.info(`Captured SDK session ID via fallback: ${sdkId}`)
            // Also flush here since we're in fallback mode
            this.persistSession(managed)
            sessionPersistenceQueue.flush(managed.id)
          }
        }

        // Handle complete event - SDK always sends this (even after interrupt)
        // This is the central place where processing ends
        if (event.type === 'complete') {
          // Skip normal completion handling if auth retry is in progress
          // The retry will handle its own completion
          if (managed.authRetryInProgress) {
            sessionLog.info('Chat completed but auth retry is in progress, skipping normal completion handling')
            sendSpan.mark('chat.complete.auth_retry_pending')
            sendSpan.end()
            return  // Exit function - retry will handle completion
          }

          // Auth/plan handoff paths already stopped processing and emitted a complete
          // event to the renderer. Ignore the backend's trailing complete to avoid
          // double cleanup and duplicate UI completion events.
          if (!managed.isProcessing) {
            sessionLog.info('Chat completed after explicit handoff/stop; skipping normal completion handling')
            sendSpan.mark('chat.complete.already_stopped')
            sendSpan.end()
            return
          }

          sessionLog.info('Chat completed via complete event')

          // Check if we got an assistant response in this turn
          // If not, the SDK may have hit context limits or other issues
          const lastAssistantMsg = [...managed.messages].reverse().find(m =>
            m.role === 'assistant' && !m.isIntermediate
          )
          const lastUserMsg = [...managed.messages].reverse().find(m => m.role === 'user')

          // If the last user message is newer than any assistant response, we got no reply
          // This can happen due to context overflow or API issues
          if (lastUserMsg && (!lastAssistantMsg || lastUserMsg.timestamp > lastAssistantMsg.timestamp)) {
            sessionLog.warn(`Session ${sessionId} completed without assistant response - possible context overflow or API issue`)

            // Check if there's a captured API error that explains the silent failure.
            // Pass explicit session path to avoid reading from the wrong session
            // (_sessionDir singleton can be clobbered by concurrent sessions).
            const sessionErrorPath = getSessionStoragePath(managed.workspace.rootPath, managed.id)
            const apiError = getLastApiError(sessionErrorPath)

            if (apiError && apiError.status === 400) {
              const isImageError = apiError.message?.includes('image exceeds')

              const errorMessage: Message = {
                id: generateMessageId(),
                role: 'error',
                content: isImageError
                  ? `Image Too Large: ${apiError.message}`
                  : `Request Error: ${apiError.message}`,
                timestamp: this.monotonic(),
                errorCode: isImageError ? 'image_too_large' : 'invalid_request',
                errorTitle: isImageError ? 'Image Too Large' : 'Invalid Request',
                errorDetails: isImageError
                  ? ['An image in the conversation exceeds the 5 MB API limit.',
                     'This session cannot recover — the image is embedded in the history.',
                     'Please start a new session to continue.']
                  : [apiError.message],
                errorCanRetry: false,
              }
              managed.messages.push(errorMessage)
              this.sendEvent({
                type: 'typed_error',
                sessionId,
                error: {
                  code: isImageError ? 'image_too_large' as const : 'invalid_request' as const,
                  title: errorMessage.errorTitle!,
                  message: apiError.message,
                  actions: [],
                  canRetry: false,
                  details: errorMessage.errorDetails,
                },
              }, managed.workspace.id)
            }
          }

          sendSpan.mark('chat.complete')
          sendSpan.end()
          this.onProcessingStopped(sessionId, 'complete')
          return  // Exit function, skip finally block (onProcessingStopped handles cleanup)
        }

        // NOTE: We no longer break early on !isProcessing or stopRequested.
        // After soft interrupt (forceAbort), the backend sets turnComplete=true which causes
        // the generator to yield remaining queued events and then complete naturally.
        // This ensures we don't lose in-flight messages.
      }

      if (managed.processingGeneration !== myGeneration) {
        sendSpan.mark('chat.superseded')
        sendSpan.end()
        return
      }
      // Loop exited - either via complete event (normal) or generator ended after soft interrupt
      if (!managed.isProcessing) {
        sessionLog.info('Chat loop exited after explicit handoff/stop')
        sendSpan.mark('chat.exit.already_stopped')
        sendSpan.end()
      } else if (managed.stopRequested) {
        sessionLog.info('Chat loop completed after stop request - events drained successfully')
        this.onProcessingStopped(sessionId, 'interrupted')
      } else {
        sessionLog.info('Chat loop exited unexpectedly')
      }
    } catch (error) {
      if (managed.processingGeneration !== myGeneration) {
        sendSpan.mark('chat.superseded')
        sendSpan.end()
        return
      }
      // Check if this is an abort error (expected when interrupted)
      const isAbortError = error instanceof Error && (
        error.name === 'AbortError' ||
        error.message === 'Request was aborted.' ||
        error.message.includes('aborted')
      )

      if (isAbortError) {
        // Extract abort reason if available (safety net for unexpected abort propagation)
        const reason = (error as DOMException).cause as AbortReason | undefined

        sessionLog.info(`Chat aborted (reason: ${reason || 'unknown'})`)
        sendSpan.mark('chat.aborted')
        sendSpan.setMetadata('abort_reason', reason || 'unknown')
        sendSpan.end()

        // UI handoff paths (plan submission, auth request) handle their own cleanup
        // by setting isProcessing = false directly. All other abort reasons route
        // through onProcessingStopped for queue draining.
        if (reason === AbortReason.UserStop || reason === AbortReason.Redirect || reason === undefined) {
          this.onProcessingStopped(sessionId, 'interrupted')
        }
      } else {
        sessionLog.error('Error in chat:', error)
        sessionLog.error('Error message:', error instanceof Error ? error.message : String(error))
        sessionLog.error('Error stack:', error instanceof Error ? error.stack : 'No stack')

        // Report chat/SDK errors via runtime hooks (Electron can forward to Sentry)
        sessionRuntimeHooks.captureException(error, { errorSource: 'chat', sessionId })

        sendSpan.mark('chat.error')
        sendSpan.setMetadata('error', error instanceof Error ? error.message : String(error))
        sendSpan.end()
        this.sendEvent({
          type: 'error',
          sessionId,
          error: error instanceof Error ? error.message : 'Unknown error'
        }, managed.workspace.id)
        // Handle error via centralized handler
        this.onProcessingStopped(sessionId, 'error')
      }
    } finally {
      // Only handle cleanup for unexpected exits (loop break without complete event)
      // Normal completion returns early after calling onProcessingStopped
      // Errors are handled in catch block
      if (managed.isProcessing && managed.processingGeneration === myGeneration) {
        sessionLog.info('Finally block cleanup - unexpected exit')
        sendSpan.mark('chat.unexpected_exit')
        sendSpan.end()
        this.onProcessingStopped(sessionId, 'interrupted')
      }
    }
  }

  async cancelProcessing(sessionId: string, silent = false): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (!managed?.isProcessing) {
      // Nothing to cancel, but stopping an idle Loop must also void a judge in flight.
      if (managed) managed.loopJudgeToken = (managed.loopJudgeToken ?? 0) + 1
      return
    }
    // Stop ends the loop: a judge started for this turn must not continue it afterwards.
    managed.loopJudgeToken = (managed.loopJudgeToken ?? 0) + 1

    sessionLog.info('Cancelling processing for session:', sessionId, silent ? '(silent)' : '')

    // A hard Stop visibly cancels undelivered accepted steers just like queued
    // sends. Transfer first so the existing input-restoration path includes them.
    this.recoverPendingSteers(managed)

    // Collect queued message text for input restoration before clearing. Only the
    // person's own text goes back to the composer: hidden and automatic entries
    // belong to the stopped work, and their text is not the person's to edit.
    const queuedTexts = managed.messageQueue
      .filter(q => !q.options?.hidden && (q.options?.origin === undefined || q.options?.origin === 'user'))
      .map(q => q.message)

    // Collect queued message IDs so we can remove them from the messages array
    // (they were added when sendMessage was called during processing)
    const queuedMessageIds = new Set(
      managed.messageQueue.map(q => q.messageId).filter((id): id is string => !!id)
    )

    // Clear queue - user explicitly stopped, don't process queued messages
    managed.messageQueue = []

    // Remove queued user messages from the persisted messages array
    if (queuedMessageIds.size > 0) {
      managed.messages = managed.messages.filter(m => !queuedMessageIds.has(m.id))
    }

    // The queue is empty now; reconcile any queued flags the renderer still has.
    this.sendQueueState(managed)

    this.interruptTurn(managed, { silent, abortReason: AbortReason.UserStop, queuedTexts })
  }

  /**
   * Stop the running turn, sharing the bookkeeping between Stop and "send now".
   *
   * `queuedTexts` is present only for a user Stop — the queue was already
   * cleared, and the renderer puts the text back in the composer.
   */
  private interruptTurn(
    managed: ManagedSession,
    opts: { silent: boolean; abortReason: AbortReason; queuedTexts?: string[] },
  ): void {
    const sessionId = managed.id
    const { silent, abortReason, queuedTexts } = opts

    // Deliver text that was still in the delta batch before the interruption event:
    // the renderer closes the open assistant message on `interrupted`, so a batch
    // flushed afterwards would open a second message (a stray fragment card).
    this.flushDelta(sessionId, managed.workspace.id)

    // Signal intent to stop - let the event loop drain remaining events before clearing isProcessing
    // This prevents losing in-flight messages after soft interrupt
    managed.stopRequested = true
    // Prompts of the stopped turn can no longer be answered, and a turn still being prepared must
    // not start (see the risk-badge path and sendMessage).
    managed.stopEpoch = (managed.stopEpoch ?? 0) + 1

    // Track interruption so the next user message gets a context note
    // telling the LLM the previous response was cut short
    managed.wasInterrupted = true

    // Force-abort via Query.close() - sends soft interrupt to the backend
    if (managed.agent) {
      managed.agent.forceAbort(abortReason)
    }

    // Only show "Response interrupted" message when user explicitly clicked Stop
    // Silent mode is used when interrupting for a queued "send now".
    if (!silent) {
      const interruptedMessage: Message = {
        id: generateMessageId(),
        role: 'info',
        content: managed.mode === 'loop' ? 'Response interrupted — Loop stopped.' : 'Response interrupted',
        timestamp: this.monotonic(),
      }
      managed.messages.push(interruptedMessage)
      this.sendEvent({
        type: 'interrupted',
        sessionId,
        message: interruptedMessage,
        // Include queued texts so the UI can restore them to the input field
        ...(queuedTexts && queuedTexts.length > 0 ? { queuedMessages: queuedTexts } : {}),
      }, managed.workspace.id)
    } else {
      // Still send interrupted event but without the message (for UI state update)
      this.sendEvent({
        type: 'interrupted',
        sessionId,
        // Include queued texts so the UI can restore them to the input field
        ...(queuedTexts && queuedTexts.length > 0 ? { queuedMessages: queuedTexts } : {}),
      }, managed.workspace.id)
    }

    // Safety timeout: if event loop doesn't complete within 5 seconds, force cleanup
    // This handles cases where the generator gets stuck
    setTimeout(() => {
      if (managed.stopRequested && managed.isProcessing) {
        sessionLog.warn('Generator did not complete after stop request, forcing cleanup')
        this.onProcessingStopped(sessionId, 'timeout')
      }
    }, 5000)

    // NOTE: We don't clear isProcessing or send complete event here anymore.
    // The event loop will drain remaining events and call onProcessingStopped when done.
  }

  /**
   * Cancel a single queued message that has not started processing yet.
   *
   * Queued messages are appended to the transcript immediately (so the bubble
   * is visible while the agent finishes the current turn), therefore removing
   * one has to drop it from both the replay queue and `managed.messages`.
   * Returns `cancelled: false` when the message is unknown or already replaying.
   */
  async cancelQueuedMessage(
    sessionId: string,
    messageId: string,
    content?: string,
  ): Promise<{ cancelled: boolean }> {
    const managed = this.sessions.get(sessionId)
    if (!managed) return { cancelled: false }

    // The renderer identifies its own optimistic bubble, while a reloaded
    // session identifies the canonical message id — accept either.
    let queueIndex = managed.messageQueue.findIndex(
      q => q.messageId === messageId || q.optimisticMessageId === messageId
    )

    // Last resort when the ids diverged: match by the text the user is looking
    // at, but only when it is unambiguous inside the queue.
    if (queueIndex === -1 && content) {
      const matches = managed.messageQueue
        .map((q, index) => ({ q, index }))
        .filter(({ q }) => q.message === content)
      if (matches.length === 1) queueIndex = matches[0].index
    }

    if (queueIndex === -1) {
      // A queued-looking row without a queue entry (orphaned/recovered state).
      // Removing it is still what the delete action means; an in-flight message
      // has already had `isQueued` cleared by processNextQueuedMessage.
      const staleById = managed.messages.find(m =>
        m.role === 'user' && m.isQueued && m.id === messageId
      )
      const staleMatches = staleById
        ? [staleById]
        : content
          ? managed.messages.filter(m => m.role === 'user' && m.isQueued && m.content === content)
          : []
      // Ambiguous text could delete the wrong row; refuse instead.
      if (staleMatches.length !== 1) return { cancelled: false }

      const stale = staleMatches[0]
      managed.messages = managed.messages.filter(m => m.id !== stale.id)
      sessionLog.info('cancel stale queued message', { sessionId, messageId: stale.id })
      this.persistSession(managed)
      await this.flushSession(managed.id)
      this.sendEvent({
        type: 'queued_message_cancelled',
        sessionId,
        messageId: stale.id,
      }, managed.workspace.id)
      this.sendQueueState(managed)
      return { cancelled: true }
    }

    const [queued] = managed.messageQueue.splice(queueIndex, 1)
    if (queued.messageId) {
      managed.messages = managed.messages.filter(m => m.id !== queued.messageId)
    }

    sessionLog.info('cancel queued message', {
      sessionId,
      messageId: queued.messageId,
      queueLengthAfterCancel: managed.messageQueue.length,
    })

    this.persistSession(managed)
    await this.flushSession(managed.id)

    // Drop the bubble in every window and tell them which persisted row went away.
    this.sendEvent({
      type: 'queued_message_cancelled',
      sessionId,
      messageId: queued.messageId ?? messageId,
      ...(queued.optimisticMessageId ? { optimisticMessageId: queued.optimisticMessageId } : {}),
    }, managed.workspace.id)
    this.sendQueueState(managed)

    return { cancelled: true }
  }

  /**
   * Move a queued message to a new position.
   *
   * The runtime queue is the send order; `managed.messages` is re-ordered in the
   * same pass because crash recovery re-queues from the transcript, not from the
   * runtime array. Every window gets the new order so their trays stay in sync.
   */
  async reorderQueuedMessage(
    sessionId: string,
    messageId: string,
    toIndex: number,
  ): Promise<{ reordered: boolean }> {
    const managed = this.sessions.get(sessionId)
    if (!managed) return { reordered: false }

    const fromIndex = managed.messageQueue.findIndex(
      q => q.messageId === messageId || q.optimisticMessageId === messageId
    )
    if (fromIndex === -1) return { reordered: false }

    const targetIndex = Math.max(0, Math.min(toIndex, managed.messageQueue.length - 1))
    if (targetIndex !== fromIndex) {
      const [queued] = managed.messageQueue.splice(fromIndex, 1)
      managed.messageQueue.splice(targetIndex, 0, queued)
    }

    // Persisted order is what recovery and a fresh renderer read.
    const queuedMessages = managed.messageQueue.map(q =>
      q.messageId ? managed.messages.find(m => m.id === q.messageId) : undefined
    )
    if (queuedMessages.every((m): m is Message => !!m)) {
      const queuedIds = new Set(queuedMessages.map(m => m.id))
      managed.messages = [
        ...managed.messages.filter(m => !queuedIds.has(m.id)),
        ...queuedMessages,
      ]
    }

    sessionLog.info('reorder queued messages', {
      sessionId,
      messageId,
      fromIndex,
      targetIndex,
    })

    this.persistSession(managed)
    await this.flushSession(managed.id)

    this.sendQueueState(managed)

    return { reordered: true }
  }

  /**
   * Send one queued message now.
   *
   * The current turn is interrupted and the chosen message becomes the next
   * turn — it is not injected into the reply. Because the target is a normal
   * next-turn send it keeps its attachments and options, so multimodal queued
   * messages work here (unlike a text-only redirect). A manual compaction is
   * not interruptible this way, so the call declines (`reason: 'compacting'`);
   * a steer sent into `/compact` has no agent loop to consume it (OSS #1058).
   */
  async sendQueuedMessageNow(
    sessionId: string,
    messageId: string,
  ): Promise<{ sent: boolean; reason?: 'not-processing' | 'not-queued' | 'compacting' }> {
    const managed = this.sessions.get(sessionId)
    if (!managed?.isProcessing) return { sent: false, reason: 'not-processing' }
    if (managed.agent?.isCompactionInFlight?.()) return { sent: false, reason: 'compacting' }

    // Undelivered steers land in the queue first, so the explicit pick still wins.
    this.recoverPendingSteers(managed)

    // Accept either the persisted id or the renderer's optimistic id, like cancel.
    const queueIndex = managed.messageQueue.findIndex(
      q => q.messageId === messageId || q.optimisticMessageId === messageId
    )
    if (queueIndex === -1) return { sent: false, reason: 'not-queued' }
    const queued = managed.messageQueue[queueIndex]!

    // "Send now" is Stop + send: pending automatic messages belong to the turn
    // being stopped, so they are discarded instead of replaying afterwards — the
    // same as a hard Stop. The explicit pick itself is always kept, even when it
    // came from another conversation.
    const discarded = managed.messageQueue.filter(q =>
      q !== queued && (q.options?.origin === 'agent' || q.options?.origin === 'system'))
    if (discarded.length > 0) {
      const discardIds = new Set(discarded.map(q => q.messageId).filter((id): id is string => !!id))
      managed.messageQueue = managed.messageQueue.filter(q => !discarded.includes(q))
      if (discardIds.size > 0) managed.messages = managed.messages.filter(m => !discardIds.has(m.id))
      for (const entry of discarded) {
        const id = entry.messageId ?? entry.optimisticMessageId
        if (!id) continue
        this.sendEvent({
          type: 'queued_message_cancelled',
          sessionId,
          messageId: id,
          ...(entry.optimisticMessageId ? { optimisticMessageId: entry.optimisticMessageId } : {}),
        }, managed.workspace.id)
      }
      sessionLog.info('send queued message now: discarded pending automatic messages', {
        sessionId,
        messageId: queued.messageId,
        discarded: discarded.map(entry => entry.messageId),
      })
      this.persistSession(managed)
      await this.flushSession(managed.id)
    }

    managed.messageQueue = managed.messageQueue.filter(q => q !== queued)
    managed.messageQueue.unshift(queued)
    // Show the promoted entry first in every window's tray.
    this.sendQueueState(managed)

    sessionLog.info('send queued message now', {
      sessionId,
      messageId: queued.messageId,
      queueLength: managed.messageQueue.length,
    })

    // Silent: the reply simply stops and the chosen message starts the next turn.
    this.interruptTurn(managed, { silent: true, abortReason: AbortReason.Redirect })
    return { sent: true }
  }

  /**
   * Attempt auth retry: refresh token, destroy agent, resend last message.
   * Shared by both typed_error and plain error auth-retry paths.
   * Returns true if retry was initiated, false if conditions not met.
   */
  private attemptAuthRetry(
    sessionId: string,
    managed: ManagedSession,
    workspaceId: string,
    failureErrorCode?: string,
  ): boolean {
    if (managed.authRetryAttempted || !managed.lastSentMessage) return false

    sessionLog.info(`Auth error detected, attempting token refresh and retry for session ${sessionId}`)
    managed.authRetryAttempted = true
    managed.authRetryInProgress = true

    // Emit lightweight info so the user sees progress instead of a scary red error
    this.sendEvent({
      type: 'info',
      sessionId,
      message: 'Token expired, refreshing session…',
      timestamp: this.monotonic(),
    }, workspaceId)

    setImmediate(async () => {
      try {
        // 1. Reset summarization client so it picks up fresh credentials
        sessionLog.info(`[auth-retry] Resetting summarization client for session ${sessionId}`)
        resetSummarizationClient()

        // 2. Destroy the agent — the new agent's postInit() will refresh auth
        sessionLog.info(`[auth-retry] Destroying agent for session ${sessionId}`)
        this.recoverPendingSteers(managed)
        managed.agent = null

        // 3. Retry the message
        const retryMessage = managed.lastSentMessage
        const retryAttachments = managed.lastSentAttachments
        const retryStoredAttachments = managed.lastSentStoredAttachments
        const retryOptions = managed.lastSentOptions

        if (retryMessage) {
          sessionLog.info(`[auth-retry] Retrying message for session ${sessionId}`)
          this.setProcessing(managed, false)

          // Remove the user message(s) that were added for this failed attempt
          // so we don't get duplicate messages when retrying (a merged replay has several)
          const failedIds = new Set(managed.lastSentMessageIds ?? [])
          if (failedIds.size > 0 && managed.messages.some(m => failedIds.has(m.id))) {
            managed.messages = managed.messages.filter(m => !failedIds.has(m.id))
          } else {
            const lastUserMsgIndex = managed.messages.findLastIndex(m => m.role === 'user')
            if (lastUserMsgIndex !== -1) {
              managed.messages.splice(lastUserMsgIndex, 1)
            }
          }

          managed.authRetryInProgress = false

          await this.sendMessage(
            sessionId,
            retryMessage,
            retryAttachments,
            retryStoredAttachments,
            retryOptions,
            undefined,  // existingMessageId
            true        // _isAuthRetry - prevents infinite retry loop
          )
          sessionLog.info(`[auth-retry] Retry completed for session ${sessionId}`)
        } else {
          managed.authRetryInProgress = false
        }
      } catch (retryError) {
        managed.authRetryInProgress = false
        sessionLog.error(`[auth-retry] Failed to retry after auth refresh for session ${sessionId}:`, retryError)
        sessionRuntimeHooks.captureException(retryError, { errorSource: 'auth-retry', sessionId })
        const failedMessage: Message = {
          id: generateMessageId(),
          role: 'error',
          content: 'Authentication failed. Please check your credentials.',
          timestamp: this.monotonic(),
          errorCode: failureErrorCode,
        }
        managed.messages.push(failedMessage)
        this.sendEvent({
          type: 'error',
          sessionId,
          error: 'Authentication failed. Please check your credentials.',
          timestamp: failedMessage.timestamp,
        }, workspaceId)
        this.onProcessingStopped(sessionId, 'error')
      }
    })

    return true
  }

  /**
   * Listeners for the in-process session-completion seam (see SessionCompletionEvent).
   * Used by the Tasks Conductor; empty until something subscribes, so zero overhead otherwise.
   */
  private sessionCompletionListeners = new Set<(evt: SessionCompletionEvent) => void>()

  /**
   * Subscribe to in-process session completion (Tasks Conductor seam).
   * Returns an unsubscribe function. Not a renderer event; not agent-facing.
   */
  onSessionComplete(listener: (evt: SessionCompletionEvent) => void): () => void {
    this.sessionCompletionListeners.add(listener)
    return () => {
      this.sessionCompletionListeners.delete(listener)
    }
  }

  private emitSessionComplete(evt: SessionCompletionEvent): void {
    if (this.sessionCompletionListeners.size === 0) return
    // Iterate a snapshot: a listener that re-subscribes synchronously while handling this event
    // (the Conductor re-attaches its one-shot verdict listener before re-asking the orchestrator)
    // must see the NEXT completion, not be re-entered by this one. Live-Set iteration visits
    // entries added mid-loop, which re-asked the same reply up to MAX_UNPARSED_REASKS+1 times and
    // failed runs before the orchestrator could answer.
    for (const listener of [...this.sessionCompletionListeners]) {
      try {
        listener(evt)
      } catch (err) {
        sessionLog.error(`onSessionComplete listener threw for session ${evt.sessionId}:`, err)
      }
    }
  }

  /** Reconcile an accepted steer with its original bubble and full host payload. */
  private recoverUndeliveredSteer(managed: ManagedSession, steer: { message: string; messageId?: string }): void {
    const payload = steer.messageId ? managed.acceptedSteers?.get(steer.messageId) : { message: steer.message }
    // Identity-bearing events are idempotent, including trailing events after Stop.
    if (!payload) return
    if (steer.messageId) managed.acceptedSteers?.delete(steer.messageId)
    const existing = payload.messageId ? managed.messages.find(m => m.id === payload.messageId) : undefined
    if (existing) {
      existing.isQueued = true
      this.sendEvent({ type: 'user_message', sessionId: managed.id, message: existing,
        status: 'queued', optimisticMessageId: payload.optimisticMessageId }, managed.workspace.id)
    }
    // Recover into original arrival order, including attachment sends that were
    // already queued while this text steer was pending inside the backend.
    const index = existing ? managed.messages.indexOf(existing) : -1
    const before = index < 0 ? -1 : managed.messageQueue.findIndex(item => {
      const queuedIndex = managed.messages.findIndex(m => m.id === item.messageId)
      return queuedIndex > index
    })
    if (before < 0) managed.messageQueue.push(payload)
    else managed.messageQueue.splice(before, 0, payload)
    this.persistSession(managed)
  }

  /** Synchronous ownership transfer before a backend is paused or disposed. */
  private recoverPendingSteers(managed: ManagedSession): void {
    for (const steer of managed.agent?.takePendingSteers?.() ?? []) {
      this.recoverUndeliveredSteer(managed, steer)
    }
    managed.acceptedSteers?.clear()
  }

  /**
   * Central handler for when processing stops (any reason).
   * Single source of truth for cleanup and queue processing.
   *
   * @param sessionId - The session that stopped processing
   * @param reason - Why processing stopped ('complete' | 'interrupted' | 'error')
   */
  private async onProcessingStopped(
    sessionId: string,
    reason: 'complete' | 'interrupted' | 'error' | 'timeout'
  ): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (!managed) return

    sessionLog.info(`Processing stopped for session ${sessionId}: ${reason}`)

    // Backend recovery events precede complete; discard payloads already delivered.
    managed.acceptedSteers?.clear()

    // 1. Cleanup state
    this.setProcessing(managed, false)
    // A loop must not continue after the person pressed Stop — a soft interrupt still ends with
    // a `complete` event, so the flag is read before it is cleared below.
    const stoppedByUser = managed.stopRequested === true
    managed.stopRequested = false  // Reset for next turn
    // The request is over unless a source activation is about to re-send it.
    if (!managed.autoRetryTimer && managed.pendingActivationResend === undefined) {
      this.finishSuggestionTrace(managed)
      finishLargeResultExcerpts(managed.id)
    }

    // 1b. Orphan backstop: with the default per-turn subprocess model, any
    // background sub-agent still marked `running` dies when this turn's
    // subprocess is torn down. Flip those registry entries to `orphaned` so a
    // later "status?" query never reports a dead task as running. Suppressed
    // when WS2 keep-alive keeps the query alive across turns.
    this.markOrphanedBackgroundTasks(sessionId)

    const turnStartFinalMessageId = managed.turnStartFinalMessageId
    managed.turnStartFinalMessageId = undefined

    // Clear the agent overlay between turns. What the session keeps is its tabs
    // (`cursorOf` is sticky) — only the "working right now" marks come off, and its holds
    // with them.
    // Full unbind happens below when the queue is empty (session truly done).
    const turnBpm = this.getBrowserPaneManagerForSession(sessionId)
    if (turnBpm) {
      // Same guard as the queue-empty teardown below: a browser throw must not
      // abort processing-stop handling.
      try {
        await turnBpm.clearVisualsForSession(sessionId)
      } catch (err) {
        sessionLog.warn(`Browser-pane visual clear failed for ${sessionId} (continuing):`, err)
      }
    }

    // The phone capture is kept between turns (that is what makes the next tool call land on
    // the same screen), but no action is current any more — the chip falls back to "agent is
    // working here" rather than naming a finished tap.
    try {
      this.androidActivityReporter?.(sessionId, null)
    } catch (err) {
      sessionLog.warn(`Android activity clear failed for ${sessionId} (continuing):`, err)
    }
    // The turn is over; the next one snapshots the profile again from the prompt it will build.
    this.turnBrowserProfiles.delete(sessionId)

    // 2. Handle unread state based on whether user is viewing this session
    //    This is the explicit state machine for NEW badge:
    //    - If user is viewing: mark as read (they saw it complete)
    //    - If user is NOT viewing: mark as unread (they have new content)
    //    IMPORTANT: only apply this when the turn produced a NEW final assistant message.
    const isViewing = this.isSessionBeingViewed(sessionId, managed.workspace.id)
    const currentFinalMessageId = this.getLastFinalAssistantMessageId(managed.messages)
    const didReceiveNewFinalMessage = !!currentFinalMessageId && currentFinalMessageId !== turnStartFinalMessageId

    if (reason === 'complete' && didReceiveNewFinalMessage) {
      if (isViewing) {
        // User is watching - mark as read immediately
        await this.markSessionRead(sessionId)
      } else {
        // User is not watching - mark as unread for NEW badge
        if (!managed.hasUnread) {
          managed.hasUnread = true
          await this.persistHeaderMetadata(managed, { hasUnread: true })
          this.emitUnreadSummaryChanged()
        }
      }
    }

    // 3. Auto-complete mini agent sessions to avoid session list clutter
    //    Mini agents are spawned from EditPopovers for quick config edits
    //    and should automatically move to 'done' when finished
    if (reason === 'complete' && managed.systemPromptPreset === 'mini' && managed.sessionStatus !== 'done') {
      sessionLog.info(`Auto-completing mini agent session ${sessionId}`)
      await this.setSessionStatus(sessionId, 'done')
    }

    // 4. Apply deferred external metadata updates captured while processing.
    if (managed.pendingExternalMetadata) {
      const pendingHeader = managed.pendingExternalMetadata
      managed.pendingExternalMetadata = undefined
      sessionLog.info(`Applying deferred external metadata for session ${sessionId} after processing stop`)
      this.applyExternalSessionMetadata(managed, pendingHeader)
    }

    // Text that arrived in the last delta batch must reach the client before the
    // completion notice. A batch still sitting on its flush timer would otherwise
    // land *after* `complete`: the renderer has already closed the turn, so the
    // late delta opens a second, never-finalized assistant message (the streamed
    // reply stops mid-sentence while the completion notification arrives).
    this.flushDelta(sessionId, managed.workspace.id)

    // 5. Emit the turn-complete event to the UI / messaging gateway
    //    UNCONDITIONALLY — exactly once per turn, before dispatching any queued
    //    message.
    //
    //    The messaging gateway renders a turn's final reply ONLY on `complete`
    //    (progress mode rewrites its bubble, final_only sends, streaming
    //    flushes). Emitting it from inside the queue-empty branch below stranded
    //    a finished turn's reply whenever another message was already queued —
    //    which, on a platform that redelivers an unacked message (Lark: ~19s),
    //    is nearly always — leaving progress mode's bubble frozen and
    //    final_only silent.
    //
    //    Do NOT also emit it in the `else` branch: the gateway handles events
    //    concurrently (`renderer.handle(...)` is fire-and-forget), so a second
    //    emit would send every reply twice.
    // The text the renderer should end on, read from the message this turn
    // actually produced (never from an earlier turn — `didReceiveNewFinalMessage`
    // proves the id belongs to this turn).
    const finalText = didReceiveNewFinalMessage && currentFinalMessageId
      ? managed.messages.find(m => m.id === currentFinalMessageId)?.content
      : undefined

    // This turn's own usage, scoped like `finalText`: a turn that produced no
    // new final message has no response to carry it. Attached to the message so
    // the footer can show it after a reload (the session counter is cumulative
    // and cannot answer "what did this turn use").
    const turnUsage = didReceiveNewFinalMessage ? managed.lastTurnUsage : undefined
    managed.lastTurnUsage = undefined
    if (turnUsage && currentFinalMessageId) {
      const finalMessage = managed.messages.find(m => m.id === currentFinalMessageId)
      if (finalMessage) finalMessage.usage = turnUsage
    }

    this.sendEvent({
      type: 'complete',
      sessionId,
      tokenUsage: managed.tokenUsage,
      hasUnread: managed.hasUnread,  // Propagate unread state to renderer
      ...(turnUsage ? { usage: turnUsage } : {}),
      // The turn's final text, only when this turn produced a new final message
      // (`didReceiveNewFinalMessage` already scopes it — a turn that ended on a
      // tool call must not re-send an earlier turn's reply). The renderer uses
      // it to settle a message whose `text_complete` never arrived instead of
      // finalizing the half sentence its last delta stopped at.
      ...(didReceiveNewFinalMessage && finalText ? { finalText } : {}),
      // WS2: when keep-alive keeps the persistent query open across turns, the
      // turn ending does NOT kill background sub-agents. Tell the renderer so its
      // chip orphan-backstop does not falsely flip live tasks to `orphaned`; a
      // real `task_completed` will arrive when the agent actually finishes.
      backgroundTasksAlive: this.keepBackgroundTasksAlive,
    }, managed.workspace.id)

    // 6. Dispatch the next queued message, or tear the session down if truly done.
    if (managed.messageQueue.length > 0) {
      // Has queued messages - process next
      this.processNextQueuedMessage(sessionId)
    } else {
      // Session is truly done — let go of the browser (what it drove and held, not the
      // window). The window stays alive (hidden) and becomes reusable by future sessions,
      // and the next command of this conversation writes its marks again.
      const doneBpm = this.getBrowserPaneManagerForSession(sessionId)
      if (doneBpm) {
        // Teardown must never block completion: a failing browser must not abort
        // onProcessingStopped before emitSessionComplete, which would hang the Tasks
        // Conductor completion seam.
        try {
          await doneBpm.clearVisualsForSession(sessionId)
          doneBpm.unbindAllForSession(sessionId)
        } catch (err) {
          sessionLog.warn(`Browser-pane teardown failed for ${sessionId} (continuing to completion):`, err)
        }
      }

      // Tasks Conductor seam: signal true completion (queue empty) with the stop
      // reason + this turn's final assistant message, so the Conductor can advance
      // the corresponding node. In-process only; never sent to the renderer/agents.
      this.emitSessionComplete({
        sessionId,
        workspaceId: managed.workspace.id,
        reason,
        finalMessageId: currentFinalMessageId,
        finalText: currentFinalMessageId
          ? managed.messages.find(m => m.id === currentFinalMessageId)?.content
          : undefined,
        tokenUsage: managed.tokenUsage,
      })

      // Hidden/mini sessions have no status worth changing; task sessions are the Conductor's.
      if (reason === 'complete' && didReceiveNewFinalMessage && currentFinalMessageId
          && !managed.hidden && managed.systemPromptPreset !== 'mini' && !managed.taskRunId && !managed.taskSlug) {
        void this.applyTurnOutcome(managed, currentFinalMessageId)
        if (!managed.triggeredBy) void this.refreshTitleIfDrifted(managed)
      }

      // Loop mode: ask a hidden forked judge whether this turn's result reaches the goal and,
      // when it is not done, start the next round automatically. Only a turn that produced a
      // new final reply, ended naturally with an empty queue, is worth judging.
      this.scheduleLoopContinuation(
        managed,
        reason,
        stoppedByUser,
        didReceiveNewFinalMessage ? currentFinalMessageId : undefined,
      )
    }

    // 7. Always persist
    this.persistSession(managed)
  }

  /**
   * Loop mode: after a turn ends naturally with nothing queued, fork this conversation into a
   * hidden judge session and ask it whether the goal is done. The main agent's context is left
   * alone — only the judge sees the verdict protocol — and its answer decides whether the next
   * round starts with a hidden system message, or the loop stops.
   *
   * Only an attended conversation in `loop` mode qualifies, only after a natural `complete`
   * (never after a stop, error or interruption), only with an empty queue (a person's queued
   * messages go first), and only when the completed turn produced a new final reply. Anything
   * the person does while the judge runs voids its answer (see `applyLoopVerdict`).
   */
  private scheduleLoopContinuation(
    managed: ManagedSession,
    reason: 'complete' | 'interrupted' | 'error' | 'timeout',
    stoppedByUser: boolean,
    finalMessageId: string | undefined,
  ): void {
    if (reason !== 'complete' || stoppedByUser) return
    if (managed.mode !== 'loop' || !isAttendedSession(managed)) return
    if (!finalMessageId) return
    if (managed.messageQueue.length > 0) return

    const round = managed.loopRounds ?? 0
    const token = (managed.loopJudgeToken ?? 0) + 1
    managed.loopJudgeToken = token
    const generation = managed.processingGeneration
    sessionLog.info(`Loop judging session ${managed.id} (round ${Math.min(round + 1, LOOP_MAX_ROUNDS)}/${LOOP_MAX_ROUNDS})`)

    void this.runLoopJudge(managed, finalMessageId)
      .then((verdict) => {
        this.applyLoopVerdict(managed, token, generation, finalMessageId, verdict)
      })
      .catch((err) => {
        sessionLog.error(`Loop judge failed for session ${managed.id}:`, err)
      })
  }

  /**
   * Fork the conversation into a hidden judge session and ask for one verdict line.
   *
   * The judge is a hidden branch of this session (the backend's own prefix fork) whose tool
   * calls are all refused, and it is deleted as soon as its reply has been read. Returns `null`
   * when the judge could not run or its reply carried no verdict line.
   */
  private async runLoopJudge(managed: ManagedSession, finalMessageId: string): Promise<LoopVerdictLine | null> {
    let judgeId: string | undefined
    let unsubscribe: (() => void) | undefined
    try {
      const judge = await this.createSession(managed.workspace.id, {
        hidden: true,
        branchFromSessionId: managed.id,
        branchFromMessageId: finalMessageId,
        toolsDisabled: true,
        ...(managed.model ? { model: managed.model } : {}),
        ...(managed.llmConnection ? { llmConnection: managed.llmConnection } : {}),
        ...(managed.projectId ? { projectId: managed.projectId } : {}),
        ...(managed.workingDirectory ? { workingDirectory: managed.workingDirectory } : {}),
        ...(managed.permissionMode ? { permissionMode: managed.permissionMode } : {}),
      }, { emitCreatedEvent: false })
      const id = judge.id
      judgeId = id

      const finalText = await new Promise<string | undefined>((resolve) => {
        let settled = false
        const finish = (text: string | undefined) => {
          if (settled) return
          settled = true
          resolve(text)
        }
        unsubscribe = this.onSessionComplete((evt) => {
          if (evt.sessionId !== id) return
          finish(evt.reason === 'complete' ? evt.finalText : undefined)
        })
        void this.sendMessage(id, buildLoopJudgePrompt()).catch((err) => {
          sessionLog.warn(`Loop judge turn failed for session ${managed.id}:`, err)
          finish(undefined)
        })
      })
      return parseLoopVerdict(finalText)
    } catch (err) {
      sessionLog.warn(`Loop judge could not run for session ${managed.id}:`, err)
      return null
    } finally {
      unsubscribe?.()
      if (judgeId) {
        // The SDK's own fork file lives outside the app's session folder (Claude:
        // ~/.claude/projects/…; Pi keeps its file inside the session folder). Read what the
        // cleanup needs before `deleteSession` drops the managed session.
        const judgeManaged = this.sessions.get(judgeId)
        const judgeSdkSessionId = judgeManaged?.sdkSessionId
        const judgeProvider = judgeManaged
          ? resolveBackendContext({
              sessionConnectionSlug: judgeManaged.llmConnection,
              workspaceDefaultConnectionSlug: loadWorkspaceConfig(judgeManaged.workspace.rootPath)?.defaults?.defaultLlmConnection,
              managedModel: judgeManaged.model,
            }).provider
          : undefined
        await this.deleteSession(judgeId).catch((err) => {
          sessionLog.warn(`Loop judge cleanup failed for session ${managed.id} (judge ${judgeId}):`, err)
        })
        if (judgeSdkSessionId && judgeProvider === 'anthropic') {
          await deleteClaudeSdkSession(judgeSdkSessionId).catch((err) => {
            sessionLog.warn(`Loop judge SDK session cleanup failed (${judgeSdkSessionId}):`, err)
          })
        }
      }
    }
  }

  /**
   * Act on the judge's answer — unless the conversation moved while it was running.
   *
   * Any person action (a new message, a queued message, a mode change, a stop, a deletion)
   * makes the verdict stale: it is dropped rather than sent over what the person is doing.
   */
  private applyLoopVerdict(
    managed: ManagedSession,
    token: number,
    generation: number,
    finalMessageId: string,
    verdict: LoopVerdictLine | null,
  ): void {
    const unchanged = this.sessions.get(managed.id) === managed
      && managed.mode === 'loop'
      && !managed.isProcessing
      && managed.messageQueue.length === 0
      && managed.loopJudgeToken === token
      && managed.processingGeneration === generation
      && this.getLastFinalAssistantMessageId(managed.messages) === finalMessageId
    if (!unchanged) {
      sessionLog.info(`Loop judge for session ${managed.id} discarded: the conversation moved on`)
      return
    }

    if (verdict?.verdict === 'done' || verdict?.verdict === 'blocked') {
      managed.loopRounds = undefined
      sessionLog.info(`Loop stopped for session ${managed.id}: ${verdict.verdict}${verdict.note ? ` (${verdict.note})` : ''}`)
      if (verdict.verdict === 'done') {
        this.appendLoopNotice(managed, 'Loop finished — the goal is done.', 'success')
      } else {
        this.appendLoopNotice(
          managed,
          verdict.note ? `Loop stopped — waiting for you: ${verdict.note}` : 'Loop stopped — waiting for you.',
          'warning',
        )
      }
      return
    }

    const round = managed.loopRounds ?? 0
    if (round >= LOOP_MAX_ROUNDS) {
      managed.loopRounds = undefined
      sessionLog.info(`Loop reached its round cap (${LOOP_MAX_ROUNDS}) for session ${managed.id}`)
      this.appendLoopNotice(managed, `Loop stopped after ${LOOP_MAX_ROUNDS} rounds.`, 'warning')
      return
    }

    const nextRound = round + 1
    managed.loopRounds = nextRound
    const prompt = buildLoopContinuePrompt(nextRound, LOOP_MAX_ROUNDS, verdict?.note)
    sessionLog.info(`Loop continuing session ${managed.id} (round ${nextRound}/${LOOP_MAX_ROUNDS})`)
    setImmediate(() => {
      if (this.sessions.get(managed.id) !== managed) return
      if (managed.mode !== 'loop' || managed.isProcessing || managed.messageQueue.length > 0) return
      if (managed.loopJudgeToken !== token) return
      this.appendLoopNotice(
        managed,
        `Loop continues — round ${nextRound} of ${LOOP_MAX_ROUNDS}${verdict?.note ? `: ${verdict.note}` : ''}`,
      )
      void this.sendMessage(managed.id, prompt, undefined, undefined, { hidden: true, origin: 'system' }).catch((err) => {
        sessionLog.error(`Loop failed to continue session ${managed.id}:`, err)
      })
    })
  }

  /**
   * Leave a small, visible line in the transcript about the loop (a round continuing, why it
   * stopped). It is an ordinary info message: rendered as a system line, persisted with the
   * conversation, and never sent to the model.
   */
  private appendLoopNotice(managed: ManagedSession, content: string, level: 'info' | 'warning' | 'error' | 'success' = 'info'): void {
    const message: Message = {
      id: generateMessageId(),
      role: 'info',
      content,
      timestamp: this.monotonic(),
      infoLevel: level,
    }
    managed.messages.push(message)
    this.sendEvent({
      type: 'info',
      sessionId: managed.id,
      message: content,
      level,
      timestamp: message.timestamp,
    }, managed.workspace.id)
    this.persistSession(managed)
  }

  /**
   * Process the next message in the queue.
   * Called by onProcessingStopped when queue has messages.
   */
  private processNextQueuedMessage(sessionId: string): void {
    const managed = this.sessions.get(sessionId)
    if (!managed || managed.messageQueue.length === 0) return

    const first = managed.messageQueue.shift()!
    // Mid-turn messages: entries judged to continue this one are replayed with it as one turn.
    const merged: typeof managed.messageQueue = []
    let last: object = first
    while (managed.messageQueue[0]?.mergeWith === last) {
      last = managed.messageQueue.shift()!
      merged.push(last as typeof first)
    }
    const next = merged.length > 0
      ? { ...first, message: [first, ...merged].map(entry => entry.message).join('\n\n') }
      : first
    if (merged.length > 0 && first.messageId) {
      const ids = [first, ...merged].map(entry => entry.messageId).filter((id): id is string => !!id)
      ;(managed.replayMergedIds ??= new Map()).set(first.messageId, ids)
    }
    sessionLog.info('replay queued', {
      sessionId,
      messageId: next.messageId,
      mergedMessageIds: merged.length > 0 ? merged.map(entry => entry.messageId) : undefined,
      queueLengthAfterShift: managed.messageQueue.length,
    })

    // Queued rows are previews, not transcript messages. Drop the preview and
    // append a fresh user message for the turn at the current end. Its position
    // therefore never depends on the timestamp it had while queued, which
    // points into the middle of the previous turn.
    if (next.messageId) {
      managed.messages = managed.messages.filter(m => m.id !== next.messageId)
    }
    const latestTimestamp = managed.messages.reduce((max, m) => Math.max(max, m.timestamp), 0)
    const turnMessage: Message = {
      id: generateMessageId(),
      role: 'user',
      content: next.message,
      timestamp: Math.max(this.monotonic(), latestTimestamp + 1),
      attachments: next.storedAttachments,
      ...(next.options?.badges ? { badges: next.options.badges } : {}),
      ...(next.options?.hidden ? { hidden: true } : {}),
      ...(next.options?.origin ? { origin: next.options.origin } : {}),
      ...(next.options?.fromSessionId ? { fromSessionId: next.options.fromSessionId } : {}),
      ...(next.options?.fromSessionName ? { fromSessionName: next.options.fromSessionName } : {}),
    }
    managed.messages.push(turnMessage)
    if (!next.options?.hidden) {
      managed.lastMessageRole = 'user'
    }
    this.persistSession(managed)

    // Remove the preview everywhere, then announce the turn message. The
    // renderer adds it at the end like any other accepted send, so there is no
    // timestamp to rewrite and no id to reconcile.
    if (next.messageId) {
      this.sendEvent({
        type: 'queued_message_cancelled',
        sessionId,
        messageId: next.messageId,
        ...(next.optimisticMessageId ? { optimisticMessageId: next.optimisticMessageId } : {}),
      }, managed.workspace.id)
    }
    this.sendEvent({
      type: 'user_message',
      sessionId,
      message: turnMessage,
      status: 'accepted',
    }, managed.workspace.id)
    this.sendQueueState(managed)

    setImmediate(() => {
      const replayOptions = next.options
        ? { ...next.options, optimisticMessageId: undefined }
        : undefined
      this.sendMessage(
        sessionId,
        next.message,
        next.attachments,
        next.storedAttachments,
        replayOptions,
        turnMessage.id
      ).catch(err => {
        sessionLog.error('replay failed', {
          sessionId,
          messageId: next.messageId,
          error: err instanceof Error ? err.message : String(err),
        })
        // Report queued message failures via runtime hooks
        sessionRuntimeHooks.captureException(err, { errorSource: 'chat-queue', sessionId })
        // Surface a typed error so the UI can show a clear, actionable banner
        // instead of a generic "Unknown error" (#616).
        this.sendEvent({
          type: 'typed_error',
          sessionId,
          error: {
            code: 'queued_message_replay_failed',
            title: 'Queued message could not be sent',
            message: 'A message you sent while the agent was running could not be re-sent automatically. Tap retry to send it now.',
            actions: [{ key: 'r', label: 'Retry', action: 'retry' }],
            canRetry: true,
            originalError: err instanceof Error ? err.message : String(err),
          },
        }, managed.workspace.id)
        // Call onProcessingStopped to handle cleanup and check for more queued messages
        this.onProcessingStopped(sessionId, 'error')
      })
    })
  }

  async killShell(sessionId: string, shellId: string): Promise<{ success: boolean; error?: string }> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      return { success: false, error: 'Session not found' }
    }

    sessionLog.info(`Killing shell ${shellId} for session: ${sessionId}`)

    // Try to kill the actual process using the stored command
    const command = managed.backgroundShellCommands.get(shellId)
    if (command) {
      try {
        // Use pkill to find and kill processes matching the command
        // The -f flag matches against the full command line
        const { exec } = await import('child_process')
        const { promisify } = await import('util')
        const execAsync = promisify(exec)

        // Escape the command for use in pkill pattern
        // We search for the unique command string in process args
        const escapedCommand = command.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

        sessionLog.info(`Attempting to kill process with command: ${command.slice(0, 100)}...`)

        // Use pgrep first to find the PID, then kill it
        // This is safer than pkill -f which can match too broadly
        try {
          const { stdout } = await execAsync(`pgrep -f "${escapedCommand}"`)
          const pids = stdout.trim().split('\n').filter(Boolean)

          if (pids.length > 0) {
            sessionLog.info(`Found ${pids.length} process(es) to kill: ${pids.join(', ')}`)
            // Kill each process
            for (const pid of pids) {
              try {
                await execAsync(`kill -TERM ${pid}`)
                sessionLog.info(`Sent SIGTERM to process ${pid}`)
              } catch (killErr) {
                // Process may have already exited
                sessionLog.warn(`Failed to kill process ${pid}: ${killErr}`)
              }
            }
          } else {
            sessionLog.info(`No processes found matching command`)
          }
        } catch (pgrepErr) {
          // pgrep returns exit code 1 when no processes found, which is fine
          sessionLog.info(`No matching processes found (pgrep returned no results)`)
        }

        // Clean up the stored command
        managed.backgroundShellCommands.delete(shellId)
      } catch (err) {
        sessionLog.error(`Error killing shell process: ${err}`)
      }
    } else {
      sessionLog.warn(`No command stored for shell ${shellId}, cannot kill process`)
    }

    // Always emit shell_killed to remove from UI regardless of process kill success
    this.sendEvent({
      type: 'shell_killed',
      sessionId,
      shellId,
    }, managed.workspace.id)

    return { success: true }
  }

  /**
   * Evict stale entries from both background-task maps to bound memory.
   * - backgroundTaskOutputs: completed outputs older than 1h (existing behavior).
   * - backgroundTaskRegistry: terminal/orphaned entries older than 1h. Running
   *   entries are never evicted here (they are resolved on completion or orphaned
   *   at turn end).
   */
  private evictStaleBackgroundTasks(managed: ManagedSession): void {
    const ONE_HOUR = 3_600_000
    const now = Date.now()
    for (const [tid, info] of managed.backgroundTaskOutputs) {
      if (now - info.completedAt > ONE_HOUR) {
        managed.backgroundTaskOutputs.delete(tid)
        this.taskOutputIndex.delete(tid)
      }
    }
    for (const [tid, info] of managed.backgroundTaskRegistry) {
      if (info.status !== 'running' && info.completedAt && now - info.completedAt > ONE_HOUR) {
        managed.backgroundTaskRegistry.delete(tid)
      }
    }
  }

  /**
   * Mark still-running background tasks for a session as `orphaned`.
   *
   * Called when a turn finishes (onProcessingStopped). With the default per-turn
   * subprocess model, background sub-agents die when the query/subprocess is torn
   * down at turn end, but their terminal notifications may never arrive (or arrive
   * only on a later turn's subprocess). Marking them `orphaned` here keeps a
   * "status?" query truthful — it must never report a dead task as "running".
   *
   * No-op once WS2 keep-alive is enabled: with a persistent query the tasks
   * genuinely outlive the turn, so `keepBackgroundTasksAlive` short-circuits this.
   */
  private markOrphanedBackgroundTasks(sessionId: string): void {
    if (this.keepBackgroundTasksAlive) return
    const managed = this.sessions.get(sessionId)
    if (!managed) return
    const now = Date.now()
    let orphaned = 0
    for (const info of managed.backgroundTaskRegistry.values()) {
      if (info.status === 'running') {
        info.status = 'orphaned'
        info.completedAt = now
        orphaned++
      }
    }
    if (orphaned > 0) {
      sessionLog.info(`[bg-lifecycle] turn ended — orphaned ${orphaned} still-running background task(s)`, {
        sessionId,
      })
    }
  }

  /**
   * Enumerate background tasks for a session for a "status?" query.
   * Returns the main-process registry snapshot — the real source of truth across
   * subprocess boundaries (the SDK's in-subprocess task tools cannot see tasks
   * from a prior, torn-down subprocess).
   */
  listBackgroundTasks(sessionId: string): RunningBackgroundTask[] {
    const managed = this.sessions.get(sessionId)
    if (!managed) return []
    return Array.from(managed.backgroundTaskRegistry.values())
      .map((t) => ({ ...t }))
      .sort((a, b) => b.startTime - a.startTime)
  }

  /**
   * Get output from a background task
   *
   * Looks up the output file stored when a task_completed event was received,
   * reads its contents, and returns them. Falls back to the SDK-provided summary
   * if the file cannot be read.
   *
   * @param taskId - The task or shell ID
   * @returns Task output content, or null if task not found
   */
  async getTaskOutput(taskId: string): Promise<string | null> {
    // O(1) lookup via taskOutputIndex
    const sessionId = this.taskOutputIndex.get(taskId)
    if (!sessionId) {
      sessionLog.info(`No output found for task: ${taskId} (task may still be running)`)
      return null
    }

    const managed = this.sessions.get(sessionId)
    const info = managed?.backgroundTaskOutputs.get(taskId)
    if (!info) {
      // Index out of sync — clean up stale entry
      this.taskOutputIndex.delete(taskId)
      return null
    }

    sessionLog.info(`Found output for task ${taskId}: file=${info.outputFile}, status=${info.status}`)
    try {
      const content = await readFile(info.outputFile, 'utf-8')
      // Delete after successful read to prevent memory leak
      managed!.backgroundTaskOutputs.delete(taskId)
      this.taskOutputIndex.delete(taskId)
      return content
    } catch (err) {
      sessionLog.error(`Failed to read task output file: ${info.outputFile}`, err)
      // Fall back to SDK-provided summary
      return info.summary || null
    }
  }

  /**
   * Respond to a pending permission request
   * Returns true if the response was delivered, false if agent/session is gone
   */
  respondToPermission(
    sessionId: string,
    requestId: string,
    allowed: boolean,
    alwaysAllow: boolean,
    options?: import('@craft-agent/shared/protocol').PermissionResponseOptions,
  ): boolean {
    const managed = this.sessions.get(sessionId)
    if (managed?.agent) {
      const requestMeta = this.pendingPermissionRequests.get(requestId)
      this.pendingPermissionRequests.delete(requestId)

      if (requestMeta?.type === 'admin_approval') {
        const brokerResult = this.privilegedExecutionBroker.resolveApproval(requestId, allowed, {
          expectedCommandHash: requestMeta.commandHash,
        })
        if (!brokerResult.ok) {
          sessionLog.warn(`Admin approval rejected by broker for ${requestId}: ${brokerResult.reason}`)
          // Broker rejection should fail closed.
          managed.agent.respondToPermission(requestId, false, false)
          return false
        }

        if (allowed && requestMeta.commandHash && options?.rememberForMinutes) {
          this.storeAdminRememberApproval(sessionId, requestMeta.commandHash, requestId, options.rememberForMinutes)
        }
      }

      sessionLog.info(`Permission response for ${requestId}: allowed=${allowed}, alwaysAllow=${alwaysAllow}`)
      managed.agent.respondToPermission(requestId, allowed, alwaysAllow)
      return true
    } else {
      sessionLog.warn(`Cannot respond to permission - no agent for session ${sessionId}`)
      return false
    }
  }

  /**
   * Respond to a pending credential request
   * Returns true if the response was delivered, false if no pending request found
   *
   * Supports both:
   * - New unified auth flow (via handleCredentialInput)
   * - Legacy callback flow (via pendingCredentialResolvers)
   */
  async respondToCredential(sessionId: string, requestId: string, response: import('@craft-agent/shared/protocol').CredentialResponse): Promise<boolean> {
    // First, check if this is a new unified auth flow request
    const managed = this.sessions.get(sessionId)
    if (managed?.pendingAuthRequest && managed.pendingAuthRequest.requestId === requestId) {
      sessionLog.info(`Credential response (unified flow) for ${requestId}: cancelled=${response.cancelled}`)
      await this.handleCredentialInput(sessionId, requestId, response)
      return true
    }

    // Fall back to legacy callback flow
    const resolver = this.pendingCredentialResolvers.get(requestId)
    if (resolver) {
      sessionLog.info(`Credential response (legacy flow) for ${requestId}: cancelled=${response.cancelled}`)
      resolver(response)
      this.pendingCredentialResolvers.delete(requestId)
      return true
    } else {
      sessionLog.warn(`Cannot respond to credential - no pending request for ${requestId}`)
      return false
    }
  }

  /**
   * Set the permission mode for a session ('safe', 'ask', 'guarded', 'allow-all')
   */
  setSessionPermissionMode(sessionId: string, mode: PermissionMode): void {
    const managed = this.sessions.get(sessionId)
    if (managed) {
      const previousManagedMode = managed.permissionMode ?? 'ask'
      const diagnosticsBefore = getPermissionModeDiagnostics(sessionId)
      const previousEffectiveMode = diagnosticsBefore.permissionMode

      // No-op only when BOTH managed state and mode-manager state already match.
      // If managed state matches but diagnostics drifted, heal authoritative mode state.
      if (previousManagedMode === mode && previousEffectiveMode === mode) {
        return
      }

      if (previousManagedMode === mode && previousEffectiveMode !== mode) {
        sessionLog.warn('Permission mode drift detected on same-mode update; reconciling authoritative mode state', {
          sessionId,
          managedMode: previousManagedMode,
          diagnosticsMode: previousEffectiveMode,
          targetMode: mode,
          modeVersion: diagnosticsBefore.modeVersion,
          changedBy: diagnosticsBefore.lastChangedBy,
        })
      }

      // Update in-memory managed mode first
      managed.permissionMode = mode

      // Reconcile mode-manager state for this specific session.
      if (previousEffectiveMode !== mode) {
        const changedBy = previousManagedMode === mode ? 'restore' : 'user'
        setPermissionMode(sessionId, mode, { changedBy })
      }

      const diagnostics = getPermissionModeDiagnostics(sessionId)
      managed.previousPermissionMode = diagnostics.previousPermissionMode
      sessionLog.info('Permission mode changed', {
        sessionId,
        permissionMode: mode,
        modeVersion: diagnostics.modeVersion,
        changedBy: diagnostics.lastChangedBy,
        changedAt: diagnostics.lastChangedAt,
      })

      // Forward to the agent instance so backends can propagate mode changes downstream.
      if (managed.agent) {
        managed.agent.setPermissionMode(mode)
      }

      this.sendEvent({
        type: 'permission_mode_changed',
        sessionId: managed.id,
        permissionMode: mode,
        modeVersion: diagnostics.modeVersion,
        changedBy: diagnostics.lastChangedBy,
        changedAt: diagnostics.lastChangedAt,
        previousPermissionMode: diagnostics.previousPermissionMode,
        transitionDisplay: diagnostics.transitionDisplay,
      }, managed.workspace.id)
      // Persist to disk
      this.persistHeaderMetadataSoon(managed, {
        permissionMode: mode,
        previousPermissionMode: diagnostics.previousPermissionMode,
      })
    }
  }

  /**
   * Get authoritative permission mode diagnostics for a session.
   * Used by renderer to reconcile optimistic/stale mode state.
   */
  getSessionPermissionModeState(sessionId: string): {
    permissionMode: PermissionMode
    previousPermissionMode?: PermissionMode
    transitionDisplay?: string
    modeVersion: number
    changedAt: string
    changedBy: 'user' | 'system' | 'restore' | 'automation' | 'unknown'
  } | null {
    const managed = this.sessions.get(sessionId)
    if (!managed) return null

    let diagnostics = getPermissionModeDiagnostics(sessionId)

    // Hydrate persisted transition context when mode-manager has been reset (e.g. app restart).
    if (managed.previousPermissionMode && !diagnostics.previousPermissionMode) {
      hydratePreviousPermissionMode(sessionId, managed.previousPermissionMode)
      diagnostics = getPermissionModeDiagnostics(sessionId)
    }

    // Heal restore races where mode-manager still has default state while
    // session metadata already has a persisted non-default mode.
    if (managed.permissionMode && diagnostics.permissionMode !== managed.permissionMode) {
      sessionLog.warn('Permission mode diagnostics mismatch, reconciling to managed session mode', {
        sessionId,
        managedMode: managed.permissionMode,
        diagnosticsMode: diagnostics.permissionMode,
        modeVersion: diagnostics.modeVersion,
        changedBy: diagnostics.lastChangedBy,
      })
      setPermissionMode(sessionId, managed.permissionMode, { changedBy: 'restore' })
      if (managed.previousPermissionMode) {
        hydratePreviousPermissionMode(sessionId, managed.previousPermissionMode)
      }
      diagnostics = getPermissionModeDiagnostics(sessionId)
    }

    managed.previousPermissionMode = diagnostics.previousPermissionMode

    return {
      permissionMode: diagnostics.permissionMode,
      previousPermissionMode: diagnostics.previousPermissionMode,
      transitionDisplay: diagnostics.transitionDisplay,
      modeVersion: diagnostics.modeVersion,
      changedAt: diagnostics.lastChangedAt,
      changedBy: diagnostics.lastChangedBy,
    }
  }

  /**
   * Set labels for a session (additive tags, many-per-session).
   * Labels are IDs referencing workspace labels/config.json.
   */
  async setSessionLabels(sessionId: string, labels: string[]): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (managed) {
      managed.labels = labels
      this.setMetadataWriteGuard(managed)

      this.sendEvent({
        type: 'labels_changed',
        sessionId: managed.id,
        labels: managed.labels,
      }, managed.workspace.id)
      await this.persistHeaderMetadata(managed, { labels })
      // Workaround: Bun's fs.watch({ recursive: true }) on Linux doesn't track
      // directories created after the watcher started.
      // https://github.com/oven-sh/bun/issues/15939
      const watcher = this.configWatchers.get(managed.workspace.rootPath)
      watcher?.notifyFileChange(`sessions/${sessionId}/session.jsonl`)
    }
  }

  /**
   * Apply the reserved Task labeling to a session. Every task gets its own ITEM label —
   * a child of the root "Task" label named `TASK-<slug>-<N>` (plain boolean, no value) —
   * and the task's whole family carries that same item label, so one label filters one
   * task. Top-level sessions mint a fresh item label from their name; a session with
   * `parentSessionId` inherits the parent's item label — and a parent that lacks one (a
   * plain chat gaining its first subtask) is labeled in the same pass, so "becoming a
   * task" holds by construction. Idempotent: a session already carrying an item label
   * keeps it. Returns the resolved ITEM label id — slugs can collide-shift, so callers
   * MUST use it rather than deriving ids themselves.
   */
  async applyTaskLabel(
    sessionId: string,
    opts?: { parentSessionId?: string },
  ): Promise<{ labelId: string } | undefined> {
    const managed = this.sessions.get(sessionId)
    if (!managed) return undefined
    const rootPath = managed.workspace.rootPath

    const itemOf = (labels: string[] | undefined): string | undefined =>
      findTaskItemLabelId(labels, loadLabelConfig(rootPath).labels)
    const withItemEntry = (labels: string[] | undefined, itemId: string): string[] => [
      ...(labels ?? []).filter(entry => extractLabelId(entry) !== itemId),
      itemId,
    ]

    const existing = itemOf(managed.labels)
    if (existing) return { labelId: existing }

    let itemId: string
    const parent = opts?.parentSessionId ? this.sessions.get(opts.parentSessionId) : undefined
    if (parent) {
      const parentItem = itemOf(parent.labels)
      if (parentItem) {
        itemId = parentItem
      } else {
        itemId = ensureTaskItemLabel(rootPath, parent.name || 'task').itemId
        await this.setSessionLabels(parent.id, withItemEntry(parent.labels, itemId))
      }
    } else {
      itemId = ensureTaskItemLabel(rootPath, managed.name || 'task').itemId
    }

    await this.setSessionLabels(sessionId, withItemEntry(managed.labels, itemId))
    return { labelId: itemId }
  }

  /**
   * Bind or unbind a session to/from a workspace project.
   * Pass `null` to unbind. The session's working directory is NOT changed retroactively —
   * the project binding is only used as a default for newly created sessions.
   */
  async setSessionProjectId(sessionId: string, projectId: string | null): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (managed) {
      managed.projectId = projectId ?? undefined
      this.setMetadataWriteGuard(managed)

      this.sendEvent({
        type: 'project_id_changed',
        sessionId: managed.id,
        projectId: managed.projectId ?? null,
      }, managed.workspace.id)

      await this.persistHeaderMetadata(managed, { projectId: projectId ?? undefined })
      const watcher = this.configWatchers.get(managed.workspace.rootPath)
      watcher?.notifyFileChange(`sessions/${sessionId}/session.jsonl`)
    }
  }

  /**
   * What a conversation is called, for a window that is showing its tabs.
   *
   * Read by the tab rail's group headers, through the pane manager's injected
   * resolver (see main/index.ts): the rail lists several conversations' tabs side by
   * side in one window, and the only thing a tab knows about its opener is an id.
   * Only the name — whose tabs are whose stays the tab's own `belongsTo`,
   * and nothing here is consulted for a permission. `null` for a conversation that is
   * gone or has not been named yet; the caller falls back to a generic label rather
   * than printing an id.
   */
  getSessionName(sessionId: string): string | null {
    return this.sessions.get(sessionId)?.name || null
  }

  /**
   * Set (or clear, with `null`) the mode this session is working in.
   *
   * Goal, Spec and Plan are the project layers: they name files in the owning project's
   * folder (a plan lives in this session's `plans/` folder), so they only feed the prompt
   * block added for this conversation — they bind no tool and constrain nothing. Loop names
   * no folder and needs no project: it makes the conversation keep going on its own until
   * the goal is done. One mode at a time: setting one replaces the last.
   */
  async setSessionMode(sessionId: string, mode: SessionMode | null): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (managed) {
      managed.mode = mode ?? undefined
      // Changing the mode ends any loop that was running (and voids a judge in flight); a fresh
      // loop starts from round 0.
      managed.loopRounds = undefined
      managed.loopJudgeToken = (managed.loopJudgeToken ?? 0) + 1
      // Keep a live agent's session config current so the new mode is announced to the model once
      // on the next user message (the mode block now rides user messages, never the system prompt).
      // A session without an agent yet picks the mode up from `sessionConfig` when it is created.
      managed.agent?.setSessionMode(managed.mode ?? null)
      // A loop works on its own and writes files; Explore blocks every write outright (there is
      // no prompt to approve), so leaving it on would let the loop only spin. Leave Explore the
      // same way accepting a plan does, and say so out loud.
      if (mode === 'loop' && managed.permissionMode === 'safe') {
        const nextPermissionMode = planExecutionMode(managed.previousPermissionMode)
        this.setSessionPermissionMode(sessionId, nextPermissionMode)
        this.appendLoopNotice(
          managed,
          `Loop switched permission mode from ${PERMISSION_MODE_CONFIG['safe'].displayName} to ${PERMISSION_MODE_CONFIG[nextPermissionMode].displayName} so it can make changes.`,
        )
      }
      this.setMetadataWriteGuard(managed)

      this.sendEvent({
        type: 'mode_changed',
        sessionId: managed.id,
        mode: managed.mode ?? null,
      }, managed.workspace.id)

      await this.persistHeaderMetadata(managed, { mode: mode ?? undefined })
      const watcher = this.configWatchers.get(managed.workspace.rootPath)
      watcher?.notifyFileChange(`sessions/${sessionId}/session.jsonl`)
    }
  }

  /**
   * Set the kanban board column for a session ('todo' | 'in-progress' | 'done').
   * Pass `null` to clear (board falls back to the default column). Independent of sessionStatus.
   */
  async setKanbanColumn(sessionId: string, column: string | null): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (managed) {
      managed.kanbanColumn = column ?? undefined
      this.setMetadataWriteGuard(managed)

      await this.persistHeaderMetadata(managed, { kanbanColumn: column ?? undefined })
      // Self-writes don't re-emit through the file watcher (kanbanColumn isn't in the header
      // signature), so push a live metadata event for the board to consume.
      this.sendEvent({ type: 'session_metadata_changed', sessionId, changes: { kanbanColumn: column ?? undefined } }, managed.workspace.id)
      const watcher = this.configWatchers.get(managed.workspace.rootPath)
      watcher?.notifyFileChange(`sessions/${sessionId}/session.jsonl`)
    }
  }

  /**
   * Record the total DAG node count on a Conductor orchestrator session. The board uses this as a
   * stable progress denominator so it doesn't grow as child sessions are spawned lazily at dispatch.
   */
  async setTaskNodeCount(sessionId: string, count: number): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (managed) {
      managed.taskNodeCount = count
      this.setMetadataWriteGuard(managed)

      await this.persistHeaderMetadata(managed, { taskNodeCount: count })
      // Self-writes don't re-emit through the file watcher (taskNodeCount isn't in the header
      // signature), so push a live metadata event so the progress denominator updates immediately.
      this.sendEvent({ type: 'session_metadata_changed', sessionId, changes: { taskNodeCount: count } }, managed.workspace.id)
      const watcher = this.configWatchers.get(managed.workspace.rootPath)
      watcher?.notifyFileChange(`sessions/${sessionId}/session.jsonl`)
    }
  }

  /**
   * Record how many gate nodes (`kind: approval`) of the active run are waiting on a person.
   *
   * Same shape as {@link setTaskNodeCount}: self-writes don't re-emit through the file watcher
   * (this field isn't in the header signature), so the change is pushed as a live metadata event.
   * The renderer turns 0 → N into a tile badge + one notification.
   */
  async setTaskAwaitingApproval(sessionId: string, count: number): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (managed) {
      managed.taskAwaitingApproval = count
      this.setMetadataWriteGuard(managed)

      await this.persistHeaderMetadata(managed, { taskAwaitingApproval: count })
      this.sendEvent({ type: 'session_metadata_changed', sessionId, changes: { taskAwaitingApproval: count } }, managed.workspace.id)
      const watcher = this.configWatchers.get(managed.workspace.rootPath)
      watcher?.notifyFileChange(`sessions/${sessionId}/session.jsonl`)
    }
  }

  /**
   * Promote a hidden generate-time orchestrator (`taskDraft`) into the real, board-visible
   * orchestrator for `taskSlug`. This is the single narrow path that lets "Generate → Create & Run"
   * reuse the draft session instead of minting a second top-level tile (#bug1).
   *
   * Returns `true` on success (including an idempotent re-adopt of the same slug). Returns `false`
   * — leaving the session untouched — when the session is missing, isn't a draft, or is already
   * bound to a *different* slug. Callers fall back to `createSession` on `false`.
   *
   * Deliberately does NOT touch tools/sources/capabilities: the orchestrator keeps everything it
   * was created with so it can still author/verify the run.
   */
  async adoptGeneratedTaskOrchestrator(
    sessionId: string,
    taskSlug: string,
    reconcile?: { name?: string; projectId?: string; workingDirectory?: string; model?: string; llmConnection?: string; permissionMode?: PermissionMode },
  ): Promise<boolean> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      sessionLog.warn('adoptGeneratedTaskOrchestrator: session not found', { sessionId, taskSlug })
      return false
    }
    // Idempotency: already bound to this slug → no-op success. Bound to a different slug → refuse,
    // so a stale draft ref can't hijack an unrelated orchestrator.
    if (managed.taskSlug) {
      if (managed.taskSlug === taskSlug) return true
      sessionLog.warn('adoptGeneratedTaskOrchestrator: slug mismatch, refusing to rebind', {
        sessionId, existing: managed.taskSlug, requested: taskSlug,
      })
      return false
    }
    // Only hidden generate-time drafts are eligible. A non-draft session without a slug isn't a
    // generate orchestrator and must not be silently captured.
    if (!managed.taskDraft) {
      sessionLog.warn('adoptGeneratedTaskOrchestrator: session is not a task draft', { sessionId, taskSlug })
      return false
    }

    // What actually changes — so we fire canonical live-updates (agent + caches + per-field events)
    // only when needed. With generate now seeding model/connection/mode, these are usually all false.
    const modelChanged = Boolean(reconcile?.model && reconcile.model !== managed.model)
    const connectionChanged = Boolean(
      reconcile?.llmConnection && !managed.connectionLocked && reconcile.llmConnection !== managed.llmConnection,
    )
    const cwdChanged = Boolean(reconcile?.workingDirectory && reconcile.workingDirectory !== managed.workingDirectory)
    const modeChanged = Boolean(reconcile?.permissionMode && reconcile.permissionMode !== managed.permissionMode)

    // Promote task metadata (no canonical mutator for these). Connection is set directly because
    // this is an *implicit* reconcile (gated on `connectionLocked` above and fired by the task
    // system, not by a user pick — the explicit path is setSessionConnection, which also emits
    // its own event); the connection_changed event below keeps the renderer in sync.
    managed.taskSlug = taskSlug
    managed.taskDraft = false
    if (reconcile?.projectId !== undefined) managed.projectId = reconcile.projectId
    if (connectionChanged) managed.llmConnection = reconcile!.llmConnection
    const renamed = Boolean(reconcile?.name && reconcile.name !== managed.name)
    if (renamed) managed.name = reconcile!.name!

    // Route model / cwd / permission mode through the canonical mutators so the LIVE agent, caches,
    // and per-field events stay consistent — not just the on-disk metadata (the split-brain the
    // follow-up review flagged). Each targets only the changed field; persist below captures the mode.
    if (modelChanged) await this.updateSessionModel(sessionId, managed.workspace.id, reconcile!.model!)
    if (cwdChanged) this.updateWorkingDirectory(sessionId, reconcile!.workingDirectory!)
    if (modeChanged) this.setSessionPermissionMode(sessionId, reconcile!.permissionMode!)

    this.setMetadataWriteGuard(managed)
    await this.persistHeaderMetadata(managed, {
      taskSlug,
      taskDraft: false,
      ...(reconcile?.projectId !== undefined ? { projectId: reconcile.projectId } : {}),
      ...(connectionChanged ? { llmConnection: reconcile!.llmConnection } : {}),
      ...(renamed ? { name: managed.name } : {}),
    })

    // One-shot board promotion: clearing taskDraft (sent as `false`, never `undefined` — undefined
    // is dropped over the JSON wire) reveals the already-announced tile; taskSlug/projectId
    // reconcile its metadata. `false` is falsy for the board's `if (meta.taskDraft)` skip.
    const changes: { taskDraft: boolean; taskSlug: string; projectId?: string } = { taskDraft: false, taskSlug }
    if (reconcile?.projectId !== undefined) changes.projectId = reconcile.projectId
    this.sendEvent({ type: 'session_metadata_changed', sessionId, changes }, managed.workspace.id)
    if (renamed) {
      this.sendEvent({ type: 'name_changed', sessionId, name: managed.name }, managed.workspace.id)
    }
    if (connectionChanged) {
      this.sendEvent({
        type: 'connection_changed',
        sessionId,
        connectionSlug: managed.llmConnection!,
        supportsBranching: resolveSupportsBranching(managed),
      }, managed.workspace.id)
    }
    const watcher = this.configWatchers.get(managed.workspace.rootPath)
    watcher?.notifyFileChange(`sessions/${sessionId}/session.jsonl`)
    sessionLog.info('adoptGeneratedTaskOrchestrator: promoted draft', { sessionId, taskSlug, renamed, modelChanged, connectionChanged, cwdChanged, modeChanged })
    return true
  }

  /**
   * User-initiated bind of an *existing, visible* session (e.g. a quick-add tile) to a task slug.
   *
   * This is distinct from {@link adoptGeneratedTaskOrchestrator}, which is the narrow draft-only
   * promotion path. A quick-add tile is a normal non-draft session with no `taskSlug`; the draft
   * guard there correctly refuses it, so the editor's "save this spec onto this tile" flow needs
   * its own path. The guard in the adopt method stays untouched.
   *
   * Returns `true` on success (including an idempotent re-bind of the same slug). Returns `false`
   * — leaving the session untouched — when the session is missing or already bound to a *different*
   * slug. Callers MUST treat `false` as a hard error and must NOT fall back to creating a fresh
   * orchestrator (that would mint a duplicate tile).
   *
   * Unlike adopt, this reconciles `llmConnection` too (a fresh create sets it; adopt skips it) so
   * the bound tile doesn't render a stale backend.
   */
  async bindExistingSessionToTask(
    sessionId: string,
    taskSlug: string,
    reconcile?: { name?: string; projectId?: string; workingDirectory?: string; model?: string; llmConnection?: string; permissionMode?: PermissionMode },
  ): Promise<boolean> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      sessionLog.warn('bindExistingSessionToTask: session not found', { sessionId, taskSlug })
      return false
    }
    if (managed.taskSlug) {
      if (managed.taskSlug === taskSlug) return true
      sessionLog.warn('bindExistingSessionToTask: slug mismatch, refusing to rebind', {
        sessionId, existing: managed.taskSlug, requested: taskSlug,
      })
      return false
    }

    // What actually changes — so we fire canonical live-updates (agent + caches + per-field events)
    // only when needed. A quick-add tile is already live, so these keep its running agent in step.
    const modelChanged = Boolean(reconcile?.model && reconcile.model !== managed.model)
    const connectionChanged = Boolean(
      reconcile?.llmConnection && !managed.connectionLocked && reconcile.llmConnection !== managed.llmConnection,
    )
    const cwdChanged = Boolean(reconcile?.workingDirectory && reconcile.workingDirectory !== managed.workingDirectory)
    const modeChanged = Boolean(reconcile?.permissionMode && reconcile.permissionMode !== managed.permissionMode)

    // Promote task metadata (no canonical mutator for these). Connection is set directly because
    // this is an *implicit* reconcile (gated on `connectionLocked` above and fired by the task
    // system, not by a user pick — the explicit path is setSessionConnection, which also emits
    // its own event); the connection_changed event below keeps the renderer in sync.
    managed.taskSlug = taskSlug
    managed.taskDraft = false
    if (reconcile?.projectId !== undefined) managed.projectId = reconcile.projectId
    if (connectionChanged) managed.llmConnection = reconcile!.llmConnection
    const renamed = Boolean(reconcile?.name && reconcile.name !== managed.name)
    if (renamed) managed.name = reconcile!.name!

    // Route model / cwd / permission mode through the canonical mutators so the LIVE agent, caches,
    // and per-field events stay consistent — not just the on-disk metadata (the split-brain the
    // follow-up review flagged). updateSessionModel emits session_model_changed itself.
    if (modelChanged) await this.updateSessionModel(sessionId, managed.workspace.id, reconcile!.model!)
    if (cwdChanged) this.updateWorkingDirectory(sessionId, reconcile!.workingDirectory!)
    if (modeChanged) this.setSessionPermissionMode(sessionId, reconcile!.permissionMode!)

    this.setMetadataWriteGuard(managed)
    await this.persistHeaderMetadata(managed, {
      taskSlug,
      taskDraft: false,
      ...(reconcile?.projectId !== undefined ? { projectId: reconcile.projectId } : {}),
      ...(connectionChanged ? { llmConnection: reconcile!.llmConnection } : {}),
      ...(renamed ? { name: managed.name } : {}),
    })

    const changes: { taskDraft: boolean; taskSlug: string; projectId?: string } = { taskDraft: false, taskSlug }
    if (reconcile?.projectId !== undefined) changes.projectId = reconcile.projectId
    this.sendEvent({ type: 'session_metadata_changed', sessionId, changes }, managed.workspace.id)
    if (renamed) {
      this.sendEvent({ type: 'name_changed', sessionId, name: managed.name }, managed.workspace.id)
    }
    if (connectionChanged) {
      this.sendEvent({
        type: 'connection_changed',
        sessionId,
        connectionSlug: managed.llmConnection!,
        supportsBranching: resolveSupportsBranching(managed),
      }, managed.workspace.id)
    }
    const watcher = this.configWatchers.get(managed.workspace.rootPath)
    watcher?.notifyFileChange(`sessions/${sessionId}/session.jsonl`)
    sessionLog.info('bindExistingSessionToTask: bound existing session', { sessionId, taskSlug, renamed, modelChanged, connectionChanged, cwdChanged, modeChanged })
    return true
  }

  /**
   * Set the thinking level for a session. See {@link ThinkingLevel} for valid values.
   * This is sticky and persisted across messages.
   */
  setSessionThinkingLevel(sessionId: string, level: ThinkingLevel): void {
    const managed = this.sessions.get(sessionId)
    if (managed) {
      // Update thinking level in managed session
      managed.thinkingLevel = level

      // Update the agent's thinking level if it exists
      if (managed.agent) {
        managed.agent.setThinkingLevel(level)
      }

      sessionLog.info(`Session ${sessionId}: thinking level set to ${level}`)
      // Persist to disk
      this.persistHeaderMetadataSoon(managed, { thinkingLevel: level })
    }
  }

  /**
   * Turn masking on or off for one conversation.
   *
   * `managed.masking` is the session layer, so an explicit value here overrides the project and
   * workspace defaults. The next send rebuilds the backend from the changed fingerprint and the
   * existing transcript is upgraded (on) or restored (off) by the same build path.
   */
  setSessionMasking(sessionId: string, enabled: boolean | null): void {
    const managed = this.sessions.get(sessionId)
    if (!managed) return
    if (enabled === null) {
      // "Reset to default": drop the session layer so project/workspace decide again.
      if (managed.masking) {
        const next = { ...managed.masking }
        delete next.enabled
        managed.masking = Object.keys(next).length > 0 ? next : undefined
      }
    } else {
      managed.masking = { ...(managed.masking ?? {}), enabled }
    }
    // Stop any masking pass or transcript upgrade still running under the old settings; the
    // save loop re-runs its pass and a send re-resolves its upgrade with these new values.
    this.abortMaskingWork(sessionId, 'session masking setting changed')
    // The runtime caches its settings at open time, and the masked-message cache is guarded by
    // the settings fingerprint. Drop both so this change applies to the very next save/turn
    // instead of at the next app restart.
    forgetMaskingRuntime(getSessionStoragePath(managed.workspace.rootPath, managed.id))
    this.maskedMessageCache.delete(managed.id)
    this.persistHeaderMetadataSoon(managed, { masking: managed.masking })
    const effective = enabled === null
      ? `inherited (${this.maskingStateFor(managed).source})`
      : enabled ? 'enabled' : 'disabled'
    sessionLog.info(`Session ${sessionId}: masking ${effective} for this conversation`)
  }

  /**
   * Generate an AI title for a session from the user's first message.
   * Uses the agent's generateTitle() method which handles provider-specific SDK calls.
   * If no agent exists, creates a temporary one using the session's connection.
   */
  private async generateTitle(managed: ManagedSession, userMessage: string): Promise<void> {
    sessionLog.info(`[generateTitle] Starting for session ${managed.id}`)

    // Use existing agent or create temporary one
    let agent: AgentInstance | null = managed.agent
    let isTemporary = false

    // Wait briefly for agent to be created (it's created concurrently)
    if (!agent) {
      let attempts = 0
      while (!managed.agent && attempts < 10) {
        await new Promise(resolve => setTimeout(resolve, 100))
        attempts++
      }
      agent = managed.agent
    }

    // If still no agent, create a temporary one using the session's connection
    if (!agent && managed.llmConnection) {
      try {
        const connection = getLlmConnection(managed.llmConnection)

        agent = createBackendFromConnection(managed.llmConnection, {
          workspace: managed.workspace,
          model: managed.model,
          miniModel: connection ? (getMiniModel(connection) ?? connection.defaultModel) : undefined,
          session: {
            id: `title-${managed.id}`,
            workspaceRootPath: managed.workspace.rootPath,
            llmConnection: managed.llmConnection,
            createdAt: Date.now(),
            lastUsedAt: Date.now(),
          },
          isHeadless: true,
        }, buildBackendHostRuntimeContext()) as AgentInstance
        await agent.postInit()
        isTemporary = true
        sessionLog.info(`[generateTitle] Created temporary agent for session ${managed.id}`)
      } catch (error) {
        sessionLog.error(`[generateTitle] Failed to create temporary agent:`, error)
        return
      }
    }

    if (!agent) {
      sessionLog.warn(`[generateTitle] No agent and no connection for session ${managed.id}`)
      return
    }

    try {
      // Race-free language resolution from persisted UI language; undefined => auto-detect (#885).
      const titleLanguage = resolveTitleLanguageName()
      sessionLog.info(`[generateTitle] language at call time`, {
        sessionId: managed.id,
        persistedUiLanguage: getPersistedUiLanguage() ?? null,
        resolvedLanguage: i18n.resolvedLanguage ?? null,
        titleLanguage: titleLanguage ?? null,
      })
      // The title prompt is a model egress. Mask the source with the session map, then map the
      // placeholders in the returned title back so the UI keeps showing real values.
      const { runtime: titleRuntime } = await this.maskingContextFor(managed)
      const titleSource = titleRuntime
        ? String((await titleRuntime.maskText(userMessage)).masked)
        : userMessage
      const rawTitle = await agent.generateTitle(titleSource, { language: titleLanguage })
      const title = rawTitle && titleRuntime ? unmaskText(rawTitle, titleRuntime.map).text : rawTitle
      if (title && managed.autoTitle !== undefined && managed.name !== managed.autoTitle) {
        // Renamed while the title was generating: the user's (or an external) name wins.
        sessionLog.info(`[generateTitle] Session ${managed.id} was renamed meanwhile, keeping "${managed.name}"`)
      } else if (title) {
        managed.name = title
        managed.autoTitle = title
        // Header-only write is on disk before it resolves, so lazy loading never reads a stale title.
        await this.persistHeaderMetadata(managed, { name: title })
        // Now safe to notify renderer - disk is authoritative
        this.sendEvent({ type: 'title_generated', sessionId: managed.id, title }, managed.workspace.id)
        sessionLog.info(`Generated title for session ${managed.id}: "${title}"`)
      } else {
        sessionLog.warn(`Title generation returned null for session ${managed.id}`)
      }
    } catch (error) {
      sessionLog.error(`Failed to generate title for session ${managed.id}:`, error)

      // Surface quota/auth errors to the user — these indicate the main chat call will also fail
      const errorMsg = error instanceof Error ? error.message : String(error)
      if (errorMsg.includes('quota') || errorMsg.includes('429') || errorMsg.includes('401') || errorMsg.includes('insufficient')) {
        this.sendEvent({
          type: 'typed_error',
          sessionId: managed.id,
          error: {
            code: 'provider_error',
            title: 'API Error',
            message: `API error: ${errorMsg.slice(0, 200)}`,
            actions: [{ key: 'r', label: 'Retry', action: 'retry' }],
            canRetry: true,
          }
        }, managed.workspace.id)
      }
    } finally {
      // Clean up temporary agent
      if (isTemporary && agent) {
        agent.destroy()
      }
    }
  }

  private async processEvent(managed: ManagedSession, event: AgentEvent): Promise<void> {
    const sessionId = managed.id
    const workspaceId = managed.workspace.id

    switch (event.type) {
      case 'text_delta':
        managed.streamingText += event.text
        managed.streamingTurnId = event.turnId
        // Queue delta for batched sending (performance: reduces IPC from 50+/sec to ~20/sec)
        this.queueDelta(sessionId, workspaceId, event.text, event.turnId)
        break

      case 'text_discard':
        // Discard, NEVER flush, the failed attempt's batch before announcing
        // backoff. Otherwise a delayed failed token can arrive after retry start.
        this.discardDelta(sessionId, event.turnId)
        if (managed.streamingTurnId === event.turnId) {
          managed.streamingText = ''
          managed.streamingTurnId = undefined
        }
        this.sendEvent({ ...event, sessionId }, workspaceId)
        break

      case 'retry':
        // Retry progress is transient; do not persist it as transcript history.
        this.sendEvent({ ...event, sessionId }, workspaceId)
        break

      case 'text_complete': {
        // Flush any pending deltas before sending complete (ensures renderer has all content)
        this.flushDelta(sessionId, workspaceId)

        const assistantMessage: Message = {
          id: generateMessageId(),
          role: 'assistant',
          content: event.text,
          timestamp: this.monotonic(),
          isIntermediate: event.isIntermediate,
          turnId: event.turnId,
          parentToolUseId: event.parentToolUseId,
        }
        managed.messages.push(assistantMessage)
        managed.streamingText = ''
        managed.streamingTurnId = undefined

        // The model only saw placeholders, so its answer may carry them too. Store what it
        // wrote, but hand the renderer the real values.
        const displayText = await this.restoreTextForDisplay(managed, event.text)

        // Update lastMessageRole and lastFinalMessageId for badge/unread display (only for final messages)
        if (!event.isIntermediate) {
          managed.lastMessageRole = 'assistant'
          managed.lastFinalMessageId = assistantMessage.id

          const sessionPath = getSessionStoragePath(managed.workspace.rootPath, sessionId)

          // Claude branch-cutoff support: persist message UUID + SDK session lineage in sidecar.
          // Used to guard resumeSessionAt so we only send anchors valid for the parent SDK session.
          if (event.turnId && managed.sdkSessionId && isClaudeMessageUuid(event.turnId)) {
            try {
              await saveClaudeTurnAnchor(sessionPath, assistantMessage.id, managed.sdkSessionId, event.turnId)
            } catch (error) {
              sessionLog.warn(`Failed to persist Claude turn anchor for session ${sessionId}:`, error)
            }
          }

          // Pi branch-cutoff support: remember the SDK message id → Craft
          // assistant message id mapping. The actual anchor arrives as a
          // separate `pi_turn_anchor` event one microtask later — the SDK
          // updates its leaf only AFTER firing message_end (see #782).
          if (event.sdkMessageId) {
            let cache = managed.piSdkMessageToCraftMessage
            if (!cache) {
              cache = new Map()
              managed.piSdkMessageToCraftMessage = cache
            }
            cache.set(event.sdkMessageId, assistantMessage.id)
            // Prune oldest entries when over the cap. Map preserves insertion
            // order, so the first key is the oldest.
            if (cache.size > PI_SDK_MESSAGE_ID_CACHE_LIMIT) {
              const oldest = cache.keys().next().value
              if (oldest !== undefined) cache.delete(oldest)
            }
          }
        }

        this.sendEvent({ type: 'text_complete', sessionId, text: displayText, isIntermediate: event.isIntermediate, turnId: event.turnId, parentToolUseId: event.parentToolUseId, timestamp: assistantMessage.timestamp, messageId: assistantMessage.id }, workspaceId)

        // Persist session after complete message to prevent data loss on quit
        this.persistSession(managed)
        break
      }

      case 'thinking_complete': {
        // Reasoning is stored as an intermediate assistant message flagged with
        // isThinking: every "final response" consumer already filters on
        // isIntermediate, so it can never leak into replies, titles, IM or CLI.
        const thinkingMessage: Message = {
          id: generateMessageId(),
          role: 'assistant',
          content: event.text,
          timestamp: this.monotonic(),
          isIntermediate: true,
          isThinking: true,
          turnId: event.turnId,
          parentToolUseId: event.parentToolUseId,
        }
        managed.messages.push(thinkingMessage)

        this.sendEvent({
          type: 'thinking_complete',
          sessionId,
          text: event.text,
          turnId: event.turnId,
          parentToolUseId: event.parentToolUseId,
          timestamp: thinkingMessage.timestamp,
          messageId: thinkingMessage.id,
        }, workspaceId)

        this.persistSession(managed)
        break
      }

      case 'pi_turn_anchor': {
        // Follow-up to a `text_complete` from the Pi backend, carrying the
        // correct leaf id captured AFTER the SDK appended its assistant entry
        // (the synchronous `message_end` listener could not see it — #782).
        // Look up the Craft assistant message id by SDK message id and
        // persist the anchor to the sidecar.
        const cache = managed.piSdkMessageToCraftMessage
        const craftMessageId = cache?.get(event.sdkMessageId)
        if (!craftMessageId) {
          sessionLog.debug(`pi_turn_anchor for unknown sdkMessageId=${event.sdkMessageId}; ignoring`)
          break
        }
        const sessionPath = getSessionStoragePath(managed.workspace.rootPath, sessionId)
        try {
          await savePiTurnAnchor(sessionPath, craftMessageId, event.sdkTurnAnchor)
        } catch (error) {
          sessionLog.warn(`Failed to persist Pi turn anchor for session ${sessionId}:`, error)
        }
        break
      }

      case 'tool_start': {
        this.noteSuggestionUse(managed, { toolName: event.toolName, input: event.input })
        noteLargeResultFileUse(managed.id, event.input)
        // Format tool input paths to relative for better readability
        const formattedToolInput = formatToolInputPaths(event.input, managed.workingDirectory)

        // Resolve call_llm model for TurnCard badge display.
        // Resolve call_llm model short names to full IDs for display.
        // Note: Pi sessions override the model in PiEventAdapter (call_llm always uses miniModel).
        if (event.toolName === 'mcp__session__call_llm' && formattedToolInput?.model) {
          const shortName = String(formattedToolInput.model)
          const modelDef = MODEL_REGISTRY.find(m => m.id === shortName)
            || MODEL_REGISTRY.find(m => m.shortName.toLowerCase() === shortName.toLowerCase())
            || MODEL_REGISTRY.find(m => m.name.toLowerCase() === shortName.toLowerCase())
          if (modelDef) {
            formattedToolInput.model = modelDef.id
          }
        }

        // Resolve tool display metadata (icon, displayName) for skills/sources
        // Only resolve when we have input (second event for SDK dual-event pattern)
        const workspaceRootPath = managed.workspace.rootPath
        let toolDisplayMeta: ToolDisplayMeta | undefined
        if (formattedToolInput && Object.keys(formattedToolInput).length > 0) {
          const allSources = loadAllSources(workspaceRootPath)
          toolDisplayMeta = await resolveToolDisplayMeta(event.toolName, formattedToolInput, workspaceRootPath, allSources)
        }

        // Check if a message with this toolUseId already exists FIRST
        // SDK sends two events per tool: first from stream_event (empty input),
        // second from assistant message (complete input)
        const existingStartMsg = managed.messages.find(m => m.toolUseId === event.toolUseId)
        const isDuplicateEvent = !!existingStartMsg

        // Use parentToolUseId directly from the event — CraftAgent resolves this
        // from SDK's parent_tool_use_id (authoritative, handles parallel Tasks correctly).
        // No stack or map needed; the event carries the correct parent from the start.
        const parentToolUseId = event.parentToolUseId

        // Track if we need to send an event to the renderer
        // Send on: first occurrence OR when we have new input data to update
        let shouldSendEvent = !isDuplicateEvent

        if (existingStartMsg) {
          // Update existing message with complete input (second event has full input)
          if (formattedToolInput && Object.keys(formattedToolInput).length > 0) {
            const hadInputBefore = existingStartMsg.toolInput && Object.keys(existingStartMsg.toolInput).length > 0
            existingStartMsg.toolInput = formattedToolInput
            // Send update event if we're adding input that wasn't there before
            if (!hadInputBefore) {
              shouldSendEvent = true
            }
          }
          // Also set parent if not already set
          if (parentToolUseId && !existingStartMsg.parentToolUseId) {
            existingStartMsg.parentToolUseId = parentToolUseId
          }
          // Set toolDisplayMeta if not already set (has base64 icon for viewer)
          if (toolDisplayMeta && !existingStartMsg.toolDisplayMeta) {
            existingStartMsg.toolDisplayMeta = toolDisplayMeta
          }
          // Update toolIntent if not already set (second event has intent from complete input)
          if (event.intent && !existingStartMsg.toolIntent) {
            existingStartMsg.toolIntent = event.intent
          }
          // Update toolDisplayName if not already set
          if (event.displayName && !existingStartMsg.toolDisplayName) {
            existingStartMsg.toolDisplayName = event.displayName
          }
        } else {
          // Add tool message immediately (will be updated on tool_result)
          // This ensures tool calls are persisted even if they don't complete
          const toolStartMessage: Message = {
            id: generateMessageId(),
            role: 'tool',
            content: `Running ${event.toolName}...`,
            timestamp: this.monotonic(),
            toolName: event.toolName,
            toolUseId: event.toolUseId,
            toolInput: formattedToolInput,
            toolStatus: 'executing',
            toolIntent: event.intent,
            toolDisplayName: event.displayName,
            toolDisplayMeta,  // Includes base64 icon for viewer compatibility
            turnId: event.turnId,
            parentToolUseId,
          }
          managed.messages.push(toolStartMessage)
        }

        // Activate browser agent control overlay on actionable browser tool starts.
        // Skip browser_tool help/release commands to avoid pointless overlay flashes.
        const shouldActivateOverlay = shouldActivateBrowserOverlay(
          event.toolName,
          formattedToolInput,
        )

        const overlayBpm = this.getBrowserPaneManagerForSession(sessionId)
        if (overlayBpm && shouldActivateOverlay) {
          // Only a command that would open the window anyway (`navigate`, `tab-new`) may
          // bring it up here: for those the overlay has to exist *before* the command, so
          // the tab they take starts held. For every other command a window that is not
          // there yet is not the overlay's to make — a read would look like it opened a
          // browser, and a command that then fails would leave an empty window behind.
          if (browserToolOpensWindow(formattedToolInput)) {
            overlayBpm.getOrCreateForSession(sessionId, { workspaceId })
          }

          const resolvedDisplayName = toolDisplayMeta?.displayName
            ?? event.displayName
            ?? event.toolName
          overlayBpm.setAgentControl(
            sessionId,
            { displayName: resolvedDisplayName, intent: event.intent },
            { workspaceId },
          )
        }

        // What the phone pane's chip says while this conversation drives the phone. The same
        // tool start that names the intent in the chat names it here; the manager decides
        // whether this session is actually at the wheel (another window may be).
        if (this.androidActivityReporter && isAndroidToolCall(event.toolName)) {
          this.androidActivityReporter(sessionId, {
            displayName: toolDisplayMeta?.displayName ?? event.displayName ?? event.toolName,
            intent: event.intent,
          })
        }

        // Send event to renderer on first occurrence OR when input data is updated
        if (shouldSendEvent) {
          const timestamp = existingStartMsg?.timestamp ?? this.monotonic()
          this.sendEvent({
            type: 'tool_start',
            sessionId,
            toolName: event.toolName,
            toolUseId: event.toolUseId,
            toolInput: formattedToolInput ?? {},
            toolIntent: event.intent,
            toolDisplayName: event.displayName,
            toolDisplayMeta,  // Includes base64 icon for viewer compatibility
            turnId: event.turnId,
            parentToolUseId,
            timestamp,
          }, workspaceId)
        }
        break
      }

      case 'tool_result': {
        // toolName comes directly from CraftAgent (resolved via ToolIndex)
        const toolName = event.toolName || 'unknown'

        // Format absolute paths to relative paths for better readability
        const rawFormattedResult = event.result ? formatPathsToRelative(event.result, managed.workingDirectory) : ''

        // Safety net: prevent massive tool results from bloating session JSONL (protects all backends)
        const MAX_PERSISTED_RESULT_CHARS = 200_000 // ~50K tokens
        const formattedResult = rawFormattedResult.length > MAX_PERSISTED_RESULT_CHARS
          ? rawFormattedResult.slice(0, MAX_PERSISTED_RESULT_CHARS) +
            `\n\n[Truncated for storage: ${rawFormattedResult.length.toLocaleString()} chars total]`
          : rawFormattedResult

        // Some backends omit explicit isError but still prefix with [ERROR].
        const inferredError = event.isError === true || /^\s*(\[ERROR\]|Error:|error:)/.test(formattedResult)

        // Update existing tool message (created on tool_start) instead of creating new one
        const existingToolMsg = managed.messages.find(m => m.toolUseId === event.toolUseId)
        // Track if already completed to avoid sending duplicate events
        const wasAlreadyComplete = existingToolMsg?.toolStatus === 'completed'

        sessionLog.info(`RESULT MATCH: toolUseId=${event.toolUseId}, found=${!!existingToolMsg}, toolName=${existingToolMsg?.toolName || toolName}, wasComplete=${wasAlreadyComplete}`)

        // parentToolUseId comes from CraftAgent (SDK-authoritative) or existing message
        const parentToolUseId = existingToolMsg?.parentToolUseId || event.parentToolUseId

        if (existingToolMsg) {
          // Keep lightweight status text in `content` and store full payload in `toolResult` only.
          existingToolMsg.toolResult = formattedResult
          existingToolMsg.toolStatus = inferredError ? 'error' : 'completed'
          existingToolMsg.isError = inferredError
          // If message doesn't have parent set, use event's parentToolUseId
          if (!existingToolMsg.parentToolUseId && event.parentToolUseId) {
            existingToolMsg.parentToolUseId = event.parentToolUseId
          }
        } else {
          // No matching tool_start found — create message from result.
          // This is normal for background subagent child tools where tool_result arrives
          // without a prior tool_start. If tool_start arrives later, findToolMessage will
          // locate this message by toolUseId and update it with input/intent/displayMeta.
          sessionLog.info(`RESULT WITHOUT START: toolUseId=${event.toolUseId}, toolName=${toolName} (creating message from result)`)
          const fallbackWorkspaceRootPath = managed.workspace.rootPath
          const fallbackSources = loadAllSources(fallbackWorkspaceRootPath)
          const fallbackToolDisplayMeta = await resolveToolDisplayMeta(toolName, undefined, fallbackWorkspaceRootPath, fallbackSources)

          const toolMessage: Message = {
            id: generateMessageId(),
            role: 'tool',
            content: '',
            timestamp: this.monotonic(),
            toolName: toolName,
            toolUseId: event.toolUseId,
            toolResult: formattedResult,
            toolStatus: inferredError ? 'error' : 'completed',
            toolDisplayMeta: fallbackToolDisplayMeta,
            parentToolUseId,
            isError: inferredError,
          }
          managed.messages.push(toolMessage)
        }

        // Send event to renderer if: (a) first completion, or (b) result content changed
        // (e.g., safety net auto-completed with empty result, then real result arrived later)
        const resultChanged = wasAlreadyComplete && formattedResult && existingToolMsg?.toolResult !== formattedResult
        if (!wasAlreadyComplete || resultChanged) {
          // Use existing tool message timestamp, or fallback message timestamp for ordering
          const toolResultTimestamp = existingToolMsg?.timestamp ?? (managed.messages.find(m => m.toolUseId === event.toolUseId)?.timestamp)
          this.sendEvent({
            type: 'tool_result',
            sessionId,
            toolUseId: event.toolUseId,
            toolName: toolName,
            result: formattedResult,
            turnId: event.turnId,
            parentToolUseId,
            isError: inferredError,
            timestamp: toolResultTimestamp,
          }, workspaceId)
        }

        // Safety net: when a parent Task completes, mark all its still-pending child tools as completed.
        // This handles the case where child tool_result events never arrive (e.g., subagent internal tools
        // whose results aren't surfaced through the parent stream).
        if (isParentTaskTool(toolName) || toolName === 'TaskOutput') {
          const pendingChildren = managed.messages.filter(
            m => m.parentToolUseId === event.toolUseId
              && m.toolStatus !== 'completed'
              && m.toolStatus !== 'error'
          )
          for (const child of pendingChildren) {
            child.toolStatus = 'completed'
            child.toolResult = child.toolResult || ''
            sessionLog.info(`CHILD AUTO-COMPLETED: toolUseId=${child.toolUseId}, toolName=${child.toolName} (parent ${toolName} completed)`)
            this.sendEvent({
              type: 'tool_result',
              sessionId,
              toolUseId: child.toolUseId!,
              toolName: child.toolName || 'unknown',
              result: child.toolResult || '',
              turnId: child.turnId,
              parentToolUseId: event.toolUseId,
            }, workspaceId)
          }
        }

        // Persist session after tool completes to prevent data loss on quit
        this.persistSession(managed)
        break
      }

      case 'status':
        // A stopped turn already shows "Response interrupted"; a late backend status (e.g. the
        // agent's own "Interrupted") would only leave a stray streaming row behind.
        if (managed?.stopRequested) break
        this.sendEvent({
          type: 'status',
          sessionId,
          message: event.message,
          statusType: event.message.includes('Compacting') ? 'compacting' : undefined
        }, workspaceId)
        break

      case 'info': {
        const isCompactionComplete = event.message.startsWith('Compacted')
        const isManualCompactionComplete = isCompactionComplete && event.compactionTrigger === 'manual'
        const infoTimestamp = this.monotonic()

        // Persist compaction messages so they survive reload. Only a manual
        // command-correlated success marks Accept & Compact ready; automatic
        // compaction and SDK false-success command results must not execute a plan.
        if (isCompactionComplete) {
          const compactionMessage: Message = {
            id: generateMessageId(),
            role: 'info',
            content: event.message,
            timestamp: infoTimestamp,
            statusType: 'compaction_complete',
          }
          managed.messages.push(compactionMessage)
          managed.pendingCompactionNotice = true

          if (isManualCompactionComplete) {
            if (managed.pendingPlanExecution) managed.pendingPlanExecution.awaitingCompaction = false
            await markStoredCompactionComplete(managed.workspace.rootPath, sessionId)
            sessionLog.info(`Session ${sessionId}: manual compaction complete, marked pending plan ready`)
          }
        }

        this.sendEvent({
          type: 'info',
          sessionId,
          message: event.message,
          statusType: isCompactionComplete ? 'compaction_complete' : undefined,
          timestamp: infoTimestamp,
        }, workspaceId)
        break
      }

      case 'error': {
        // Skip errors after handoff (plan submission, auth request) — the SDK may emit
        // an error from the interrupted query after we've already stopped processing.
        if (!managed.isProcessing) {
          sessionLog.info('Skipping error event after handoff/stop:', event.message)
          break
        }

        // Skip abort errors - these are expected when force-aborting via Query.close()
        if (event.message.includes('aborted') || event.message.includes('AbortError')) {
          sessionLog.info('Skipping abort error event (expected during interrupt)')
          break
        }

        // Defensive: detect auth-expiry text in plain errors that weren't classified
        // as typed_error (e.g. Pi SDK error path or future provider changes).
        const lowerErr = event.message.toLowerCase()
        const isPlainAuthError =
          lowerErr.includes('token is expired') ||
          lowerErr.includes('authentication token is expired') ||
          lowerErr.includes('please try signing in again') ||
          (lowerErr.includes('401') && (lowerErr.includes('unauthorized') || lowerErr.includes('auth')))

        if (isPlainAuthError && this.attemptAuthRetry(sessionId, managed, workspaceId)) {
          break
        }

        // AgentEvent uses `message` not `error`
        const errorMessage: Message = {
          id: generateMessageId(),
          role: 'error',
          content: event.message,
          timestamp: this.monotonic()
        }
        managed.messages.push(errorMessage)
        this.sendEvent({ type: 'error', sessionId, error: event.message, timestamp: errorMessage.timestamp }, workspaceId)
        break
      }

      case 'typed_error':
        // Skip errors after handoff (plan submission, auth request)
        if (!managed.isProcessing) {
          sessionLog.info('Skipping typed_error event after handoff/stop:', event.error.message || event.error.title)
          break
        }

        // Skip abort errors - these are expected when force-aborting via Query.close()
        const typedErrorMsg = event.error.message || event.error.title || ''
        if (typedErrorMsg.includes('aborted') || typedErrorMsg.includes('AbortError')) {
          sessionLog.info('Skipping typed abort error event (expected during interrupt)')
          break
        }
        // Typed errors have structured information - send both formats for compatibility
        sessionLog.info('typed_error:', JSON.stringify(event.error, null, 2))

        // Check for auth errors that can be retried by refreshing the token
        // The SDK subprocess caches the token at startup, so if it expires mid-session,
        // we get invalid_api_key errors. We can fix this by:
        // 1. Resetting the summarization client cache
        // 2. Destroying the agent (new agent's postInit() refreshes the token)
        // 3. Retrying the message
        const isAuthError = event.error.code === 'invalid_api_key' ||
          event.error.code === 'expired_oauth_token'

        if (isAuthError && this.attemptAuthRetry(sessionId, managed, workspaceId, event.error.code)) {
          // Don't add error message or send to renderer - we're handling it via retry
          break
        }

        // Build rich error message with all diagnostic fields for persistence and UI display
        const typedErrorMessage: Message = {
          id: generateMessageId(),
          role: 'error',
          // Combine title and message for content display (handles undefined gracefully)
          content: [event.error.title, event.error.message].filter(Boolean).join(': ') || 'An error occurred',
          timestamp: this.monotonic(),
          // Rich error fields for diagnostics and retry functionality
          errorCode: event.error.code,
          errorTitle: event.error.title,
          errorDetails: event.error.details,
          errorOriginal: event.error.originalError,
          errorCanRetry: event.error.canRetry,
        }
        managed.messages.push(typedErrorMessage)
        // Send typed_error event with full structure for renderer to handle
        this.sendEvent({
          type: 'typed_error',
          sessionId,
          error: {
            code: event.error.code,
            title: event.error.title,
            message: event.error.message,
            actions: event.error.actions,
            canRetry: event.error.canRetry,
            details: event.error.details,
            originalError: event.error.originalError,
          },
          timestamp: typedErrorMessage.timestamp,
        }, workspaceId)
        break

      case 'task_backgrounded':
        // Record in the running-task registry so a cross-subprocess "status?"
        // query can enumerate live tasks (WS3). The renderer still shows the
        // chip via its own atom; this is the main-process source of truth.
        if (managed) {
          managed.backgroundTaskRegistry.set(event.taskId, {
            taskId: event.taskId,
            toolUseId: event.toolUseId,
            intent: event.intent,
            startTime: Date.now(),
            status: 'running',
            turnId: event.turnId,
            kind: event.kind === 'workflow' ? 'workflow' : event.kind === 'task' ? 'task' : 'agent',
            // Workflow launches carry a wf_ id + a live sub-agent completion count.
            ...(event.workflowId ? { workflowId: event.workflowId } : {}),
            ...(event.kind === 'workflow' ? { agentsCompleted: 0 } : {}),
          })
          sessionLog.info(`[bg-lifecycle] task backgrounded`, {
            sessionId,
            taskId: event.taskId,
            intent: event.intent,
            turnId: event.turnId,
          })
        }
        // Forward background task event directly to renderer
        this.sendEvent({
          ...event,
          sessionId,
        }, workspaceId)
        break

      case 'workflow_agent_completed':
        // One sub-agent of a running Workflow finished (SubagentStop, attributed
        // by wf_ id). Bump the owning workflow chip's completed count so the user
        // sees live fan-out progress. Lightweight: registry counter + renderer
        // forward, no persistence (this can fire dozens of times per workflow).
        if (managed) {
          for (const info of managed.backgroundTaskRegistry.values()) {
            if (info.workflowId && info.workflowId === event.workflowId) {
              info.agentsCompleted = (info.agentsCompleted ?? 0) + 1
              break
            }
          }
        }
        this.sendEvent({
          ...event,
          sessionId,
        }, workspaceId)
        break

      case 'task_progress':
        // Update elapsed/last-progress on the registry entry (best-effort — the
        // async-by-default path may not emit progress; the renderer derives
        // elapsed from startTime as a fallback).
        if (managed) {
          // task_progress is keyed by toolUseId, not taskId — find the entry.
          for (const info of managed.backgroundTaskRegistry.values()) {
            if (info.toolUseId && info.toolUseId === event.toolUseId) {
              info.elapsedSeconds = event.elapsedSeconds
              info.lastProgressAt = Date.now()
              break
            }
          }
        }
        // Forward background task event directly to renderer
        this.sendEvent({
          ...event,
          sessionId,
        }, workspaceId)
        break

      case 'task_completed': {
        // Capture whether we'd already recorded a terminal result for this task
        // BEFORE mutating state below, so the idle auto-surface (further down)
        // fires at most once even if a duplicate terminal notification arrives.
        // A Workflow's completion notification may key on either the returned
        // Task ID (the registry key) or the wf_ run id, so fall back to a
        // workflowId match before giving up.
        const priorEntry = managed
          ? (managed.backgroundTaskRegistry.get(event.taskId)
            ?? [...managed.backgroundTaskRegistry.values()].find(t => t.workflowId === event.taskId))
          : undefined
        // Only the session's own tasks may wake it below: one registered at launch and still
        // running, or (launch unseen) one whose starting tool call was the agent's own. A
        // completion for anything else (a subagent's task) is recorded, never surfaced.
        const launchedHereAndRunning = priorEntry
          ? priorEntry.status === 'running' && !priorEntry.untracked
          : event.launchedHere === true

        // Store output for later retrieval via getTaskOutput()
        if (managed) {
          managed.backgroundTaskOutputs.set(event.taskId, {
            outputFile: event.outputFile || '',
            summary: event.summary || '',
            status: event.status,
            completedAt: Date.now(),
          })
          // O(1) index for getTaskOutput() — avoids scanning all sessions
          this.taskOutputIndex.set(event.taskId, sessionId)

          // Resolve the running-task registry entry to its terminal status so a
          // later "status?" query reflects reality instead of a stale "running".
          // Match by taskId, or by workflowId (a workflow may complete under its
          // wf_ run id rather than the returned Task ID).
          const running = managed.backgroundTaskRegistry.get(event.taskId)
            ?? [...managed.backgroundTaskRegistry.values()].find(t => t.workflowId === event.taskId)
          if (running) {
            running.status = event.status
            running.completedAt = Date.now()
          } else {
            // Terminal notification for a task whose launch this session never registered: a
            // subagent's own background task (untracked), or the agent's own task whose launch went
            // unseen. Record it so status queries stay truthful, without inventing a start time.
            const now = Date.now()
            managed.backgroundTaskRegistry.set(event.taskId, {
              taskId: event.taskId,
              ...(event.toolUseId ? { toolUseId: event.toolUseId } : {}),
              startTime: now,
              status: event.status,
              completedAt: now,
              ...(event.launchedHere ? { startUnknown: true } : { untracked: true }),
            })
          }
          sessionLog.info(`[bg-lifecycle] task completed`, {
            sessionId,
            taskId: event.taskId,
            status: event.status,
          })

          this.evictStaleBackgroundTasks(managed)
        }
        // Forward to renderer for UI update
        this.sendEvent({
          ...event,
          sessionId,
        }, workspaceId)

        // WS2 keep-alive: when a background agent finishes while the session is
        // IDLE, nobody is consuming its result — the main agent already ended its
        // turn, so the completion only updates the registry/chip and the findings
        // never make it back into the conversation ("the agent never returned the
        // result"). Wake the session with a system-generated follow-up so the agent
        // reads the output and presents it. During an active turn (isProcessing)
        // the terminal notification reaches the agent through the live stream, so
        // we skip then. Gated on keep-alive because only that mode delivers this
        // event between turns; guarded against duplicate notifications.
        if (managed && this.keepBackgroundTasksAlive && !managed.isProcessing && launchedHereAndRunning) {
          const taskIntent = priorEntry?.intent
          const outputFile = event.outputFile || managed.backgroundTaskOutputs.get(event.taskId)?.outputFile
          const label = taskIntent ? `"${taskIntent}"` : `task ${event.taskId}`
          const kind = priorEntry?.kind
          const what = kind === 'shell' ? 'background command' : kind === 'task' ? 'background task' : 'background agent'
          const nudge = kind === 'shell' || kind === 'task'
            ? (event.status === 'completed'
              ? [
                  `[background-task-completed] The ${what} you started (${label}) has finished.`,
                  outputFile ? `Its output is saved at: ${outputFile}` : '',
                  `Read that output and report the result to the user now. Do NOT start it again.`,
                ].filter(Boolean).join('\n')
              : [
                  `[background-task-${event.status}] The ${what} you started (${label}) ended with status "${event.status}".`,
                  outputFile ? `Any partial output is at: ${outputFile}.` : '',
                  `Briefly let the user know it did not complete successfully.`,
                ].filter(Boolean).join('\n'))
            : event.status === 'completed'
            ? [
                `[background-task-completed] The background agent you launched (${label}) has finished.`,
                outputFile ? `Its full output is saved at: ${outputFile}` : '',
                `Read that output file and present the results to the user now. Do NOT spawn another background agent — just read the file and summarize the findings inline.`,
              ].filter(Boolean).join('\n')
            : [
                `[background-task-${event.status}] The background agent you launched (${label}) ended with status "${event.status}".`,
                outputFile ? `Any partial output is at: ${outputFile}.` : '',
                `Briefly let the user know it did not complete successfully. Do NOT spawn another background agent.`,
              ].filter(Boolean).join('\n')
          sessionLog.info(`[bg-lifecycle] surfacing completed background task to idle session`, {
            sessionId,
            taskId: event.taskId,
            status: event.status,
          })
          // Ride the normal turn machinery (resume + persistence). `hidden: true`
          // keeps the nudge out of the transcript — the agent's response (the
          // presented result) renders as a normal assistant turn.
          void this.sendMessage(sessionId, nudge, [], [], { hidden: true, origin: 'system', midStreamDelivery: 'steer' }).catch((err) => {
            sessionLog.error(`[bg-lifecycle] failed to surface completed task ${event.taskId}:`, err)
          })
        }
        break
      }

      case 'shell_backgrounded':
        // Store the command for later process killing
        if (event.command && managed) {
          managed.backgroundShellCommands.set(event.shellId, event.command)
          sessionLog.info(`Stored command for shell ${event.shellId}: ${event.command.slice(0, 50)}...`)
        }
        // Track the agent's background command like a background agent (its shell id is the task
        // id its completion notification carries): real start time and intent in status queries,
        // and its completion can wake an idle session.
        if (managed) {
          const known = managed.backgroundTaskRegistry.get(event.shellId)
          const intent = event.intent ?? event.command?.slice(0, 120)
          if (known) {
            // It already finished (fast command): keep the terminal status, fill in what we know.
            // It is the agent's own after all, but its real start time was not seen.
            known.kind = 'shell'
            known.toolUseId ??= event.toolUseId
            known.intent ??= intent
            if (known.untracked) {
              known.untracked = false
              known.startUnknown = true
            }
          } else {
            managed.backgroundTaskRegistry.set(event.shellId, {
              taskId: event.shellId,
              toolUseId: event.toolUseId,
              ...(intent ? { intent } : {}),
              startTime: Date.now(),
              status: 'running',
              turnId: event.turnId,
              kind: 'shell',
            })
          }
        }
        // Forward to renderer
        this.sendEvent({
          ...event,
          sessionId,
        }, workspaceId)
        break

      case 'source_activated': {
        // A source was auto-activated mid-turn. The server schedules a re-send of the
        // original message with a "[<slug> activated]" suffix so headless deployments
        // (WebUI, docker server) chain activations the same way the renderer used to.
        // The renderer still receives the event to render activation feedback, but no
        // longer fires its own auto_retry (see processor.ts).
        sessionLog.info(`Source "${event.sourceSlug}" activated for session ${sessionId}, scheduling auto-retry`)

        this.sendEvent({
          type: 'source_activated',
          sessionId,
          sourceSlug: event.sourceSlug,
          originalMessage: event.originalMessage,
        }, workspaceId)

        if (!managed) break
        this.noteSuggestionUse(managed, { activatedSource: event.sourceSlug })

        // The captured original message can be empty — an empty/attachment-only turn,
        // or a per-turn capture that raced turn teardown. Fall back to the last
        // persisted user message so an activation that force-aborted the turn still
        // continues; skip only when there is genuinely nothing to resend (preserves
        // the "no bogus empty resend" intent). See bugfix/session-continuation.
        const capturedMessage = event.originalMessage ?? ''
        const resendMessage = capturedMessage.trim()
          ? capturedMessage
          : lastUserMessageContent(managed.messages)
        if (!resendMessage.trim()) {
          sessionLog.warn(`Source "${event.sourceSlug}" activated for session ${sessionId}, but no message to resend (empty capture, no prior user message); skipping auto-retry`)
          break
        }

        const { plain: messageWithSuffix, retry: retryMessage } = buildActivationRetryMessage(resendMessage, managed.turnSteers ?? [], event.sourceSlug)
        const messageCountAtSchedule = managed.messages.length

        // Stash the retry payload so a duplicate sendMessage from a legacy renderer
        // (mixed-version rollout: new server + v0.9.5 Electron client) gets deduped.
        // 2s window covers WS latency tail on flaky mobile / proxy links.
        managed.autoRetryPending = {
          content: messageWithSuffix,
          deadlineMs: Date.now() + 2000,
          committed: false,
        }

        if (managed.autoRetryTimer) clearTimeout(managed.autoRetryTimer)
        managed.autoRetryTimer = setTimeout(() => {
          const current = this.sessions.get(sessionId)
          if (!current) return
          current.autoRetryTimer = undefined

          // If a user follow-up arrived in the 100ms window, skip — they preempted us.
          if (current.messages.length > messageCountAtSchedule) {
            sessionLog.info(`Auto-retry skipped for ${sessionId}: follow-up message arrived first`)
            current.autoRetryPending = undefined
            return
          }

          // Note: do NOT clear autoRetryPending here — sendMessage() needs to see it
          // so a legacy renderer's duplicate RPC arriving ~50ms later gets dropped.
          // The pending slot is cleared by the deadline check in sendMessage, by the
          // next matching sendMessage that drops as a duplicate, or by session deletion.
          // Hidden: the user already sees their message and the activation; the retry only
          // restarts the turn with the new tools (and runs no per-message decision points).
          current.pendingActivationResend = retryMessage
          this.sendMessage(sessionId, retryMessage, undefined, undefined, { hidden: true }).catch(err => {
            if (current.pendingActivationResend === retryMessage) current.pendingActivationResend = undefined
            sessionLog.error(`Auto-retry sendMessage failed for ${sessionId}:`, err)
          })
        }, 100)
        break
      }

      case 'context_usage': {
        if (!managed.tokenUsage) {
          managed.tokenUsage = {
            inputTokens: 0,
            outputTokens: 0,
            totalTokens: 0,
            contextTokens: 0,
            costUsd: 0,
          }
        }
        managed.tokenUsage.contextUsage = event.contextUsage
        this.sendEvent({
          type: 'usage_update',
          sessionId: managed.id,
          tokenUsage: {
            inputTokens: managed.tokenUsage.inputTokens,
            contextWindow: managed.tokenUsage.contextWindow,
            contextUsage: event.contextUsage,
          },
        }, workspaceId)
        this.persistSession(managed)
        break
      }

      case 'compaction_failed':
        delete managed.pendingPlanExecution
        await clearStoredPendingPlanExecution(managed.workspace.rootPath, sessionId)
        sessionLog.info(`Session ${sessionId}: compaction failed, cleared pending plan execution`)
        break

      case 'complete':
        // Complete event from CraftAgent - accumulate usage from this turn
        // Actual 'complete' sent to renderer comes from the finally block in sendMessage
        if (event.usage) {
          // Initialize tokenUsage if not set
          if (!managed.tokenUsage) {
            managed.tokenUsage = {
              inputTokens: 0,
              outputTokens: 0,
              totalTokens: 0,
              contextTokens: 0,
              costUsd: 0,
            }
          }
          // inputTokens = current context size (full conversation sent this turn), NOT accumulated
          // Each API call sends the full conversation history, so we use the latest value
          managed.tokenUsage.inputTokens = event.usage.inputTokens
          // outputTokens and costUsd are accumulated across all turns (total session usage)
          managed.tokenUsage.outputTokens += event.usage.outputTokens
          managed.tokenUsage.totalTokens = managed.tokenUsage.inputTokens + managed.tokenUsage.outputTokens
          managed.tokenUsage.costUsd += event.usage.costUsd ?? 0
          // Cache tokens reflect current state, not accumulated
          managed.tokenUsage.cacheReadTokens = event.usage.cacheReadTokens ?? 0
          managed.tokenUsage.cacheCreationTokens = event.usage.cacheCreationTokens ?? 0
          // Update context window (use latest value - may change if model switches)
          if (event.usage.contextWindow) {
            managed.tokenUsage.contextWindow = event.usage.contextWindow
          }
          // Keep this turn's own figures for its final message (see ManagedSession).
          managed.lastTurnUsage = event.usage
        }
        break

      case 'usage_update':
        // Real-time usage update for context display during processing
        // Update managed session's tokenUsage with latest context size
        if (event.usage) {
          if (!managed.tokenUsage) {
            managed.tokenUsage = {
              inputTokens: 0,
              outputTokens: 0,
              totalTokens: 0,
              contextTokens: 0,
              costUsd: 0,
            }
          }
          // Update only inputTokens (current context size) - other fields accumulate on complete
          managed.tokenUsage.inputTokens = event.usage.inputTokens
          if (event.usage.contextWindow) {
            managed.tokenUsage.contextWindow = event.usage.contextWindow
          }

          // Send to renderer for immediate UI update
          this.sendEvent({
            type: 'usage_update',
            sessionId: managed.id,
            tokenUsage: {
              inputTokens: event.usage.inputTokens,
              contextWindow: event.usage.contextWindow,
              contextUsage: managed.tokenUsage.contextUsage,
            },
          }, workspaceId)
        }
        break

      case 'steer_undelivered':
        this.recoverUndeliveredSteer(managed, event)
        break

      // Note: working_directory_changed is user-initiated only (via updateWorkingDirectory),
      // the agent no longer has a change_working_directory tool
    }
  }

  /**
   * Broadcast the authoritative queue after any change (enqueue, dequeue,
   * cancel, reorder). The renderer reconciles `isQueued` from this list, so a
   * message that left the queue is shown in the transcript even if its own
   * `processing` event was missed.
   */
  private sendQueueState(managed: ManagedSession): void {
    this.sendEvent({
      type: 'queued_messages_state',
      sessionId: managed.id,
      order: managed.messageQueue
        .filter(q => !!q.messageId)
        .map(q => ({
          messageId: q.messageId!,
          ...(q.optimisticMessageId ? { optimisticMessageId: q.optimisticMessageId } : {}),
        })),
    }, managed.workspace.id)
  }

  private sendEvent(event: SessionEvent, workspaceId?: string, excludeClientId?: string): void {
    if (!this.eventSink) {
      sessionLog.warn('Cannot send event - no event sink')
      return
    }

    if (!workspaceId) {
      sessionLog.warn(`Cannot send ${event.type} event - no workspaceId`)
      return
    }

    this.eventSink(
      RPC_CHANNELS.sessions.EVENT,
      { to: 'workspace', workspaceId, ...(excludeClientId ? { exclude: excludeClientId } : {}) },
      event,
    )
    this.notifyAssistantOfChild(event)
  }

  /**
   * Tell the assistant that one of the tasks it started moved.
   *
   * The child runs as its own conversation, so its events belong to that conversation's window and
   * not to the panel's. Rather than broadcast a child's transcript, this sends one small signal —
   * "task X changed" — to the workspace that started it; the panel answers by asking for the list
   * again. The parent chain is read from the live sessions, so no registry of tasks has to be kept.
   */
  private notifyAssistantOfChild(event: SessionEvent): void {
    if (!this.eventSink) return
    // Only state changes a card would show; deltas are the panel's poll to pick up, not a push.
    if (event.type !== 'complete' && event.type !== 'error' && event.type !== 'session_status_changed') return

    const sessionId = 'sessionId' in event ? event.sessionId : undefined
    const child = sessionId ? this.sessions.get(sessionId) : undefined
    const parentId = child?.parentSessionId
    const parent = parentId ? this.sessions.get(parentId) : undefined
    if (!parent || parent.role !== 'bot') return

    this.eventSink(
      RPC_CHANNELS.bot.CHANGED,
      { to: 'workspace', workspaceId: parent.workspace.id },
      { sessionId: child!.id, parentSessionId: parent.id, type: event.type },
    )

    // A card in the rail is not an answer. When the work ends, wake the assistant so it can say
    // what came back — the same shape the background-task nudge already uses (a `hidden` user
    // message: it reaches the model and never renders as a bubble).
    if (event.type === 'complete' || event.type === 'error') {
      this.queueChildReport(parent, child!, event.type === 'error' ? 'failed' : 'completed')
    }
  }

  /**
   * Collect finished tasks and tell the assistant once, shortly after.
   *
   * Three things this deliberately does, each learned from how the nudge could go wrong:
   *
   * - **Batched**, with a short delay: three tasks finishing together is one interruption, not
   *   three, and the model can compare them in one sentence.
   * - **Deduped by the task's own `lastMessageAt`**: a retry or a repeated terminal event must not
   *   report the same result twice.
   * - **Queued rather than skipped** if the assistant is mid-turn: unlike a background task (whose
   *   result the live stream carries), a child task's events never reach this conversation — so
   *   nothing else would deliver it. The message queue puts the report behind the current turn,
   *   which is exactly right.
   */
  private queueChildReport(
    parent: ManagedSession,
    child: ManagedSession,
    status: 'completed' | 'failed',
  ): void {
    const stamp = child.lastMessageAt ?? 0
    if (this.reportedChildren.get(child.id) === stamp) return
    this.reportedChildren.set(child.id, stamp)

    const batch = this.pendingChildReports.get(parent.id) ?? new Map<string, string>()
    batch.set(child.id, status)
    this.pendingChildReports.set(parent.id, batch)
    this.scheduleReportFlush(parent.id)
  }

  /**
   * A task graph reached a terminal state (`TaskRunner`'s host seam).
   *
   * Two filters, both deliberate:
   *
   * - **Only graphs an assistant created.** `created_by` names a conversation; an ordinary one has
   *   nobody to report to — the person is already watching its own session.
   * - **Not a stop.** A stopped run is someone's own click; telling the assistant about it would be
   *   narrating the person back to themselves, and it would spend a turn doing it.
   */
  onRunSettled(info: RunSettledInfo): void {
    if (info.status !== 'completed' && info.status !== 'failed') return
    if (!info.createdBy) return

    const bot = this.sessions.get(info.createdBy)
    if (!bot || bot.role !== 'bot') return

    // A re-run of the same graph is a different run id, so it reports again; a repeated event for
    // the same run does not.
    const batch = this.pendingRunReports.get(bot.id) ?? new Map<string, RunReportEntry>()
    batch.set(`${info.slug}:${info.runId}`, {
      title: info.title,
      slug: info.slug,
      runId: info.runId,
      status: info.status,
      done: info.done,
      failed: info.failed,
      total: info.total,
      ...(info.orchestratorSessionId ? { orchestratorSessionId: info.orchestratorSessionId } : {}),
      ...(info.firstFailure ? { firstFailure: info.firstFailure } : {}),
    })
    this.pendingRunReports.set(bot.id, batch)
    this.scheduleReportFlush(bot.id)
  }

  /**
   * Schedule the one message that carries whatever has finished.
   *
   * Shared by both kinds on purpose: three tasks finishing together is one interruption, and the
   * assistant can compare them in a sentence — which is the whole point of reporting at all.
   */
  private scheduleReportFlush(parentId: string): void {
    if (this.childReportTimers.has(parentId)) return
    const timer = setTimeout(() => {
      this.childReportTimers.delete(parentId)
      void this.flushChildReport(parentId).catch(err => {
        sessionLog.error(`Failed to report finished work to ${parentId}:`, err)
      })
    }, CHILD_REPORT_DELAY_MS)
    // A pending report is not a reason to keep the process alive.
    timer.unref?.()
    this.childReportTimers.set(parentId, timer)
  }

  private async flushChildReport(botSessionId: string): Promise<void> {
    const batch = this.pendingChildReports.get(botSessionId)
    this.pendingChildReports.delete(botSessionId)
    const runBatch = this.pendingRunReports.get(botSessionId)
    this.pendingRunReports.delete(botSessionId)
    if ((!batch || batch.size === 0) && (!runBatch || runBatch.size === 0)) return

    const bot = this.sessions.get(botSessionId)
    if (!bot) return

    const entries: ChildReportEntry[] = []
    for (const [id, status] of batch ?? []) {
      const child = this.sessions.get(id)
      if (!child) continue
      const last = [...child.messages]
        .reverse()
        .find(m => m.role === 'assistant' && !m.isThinking && typeof m.content === 'string' && m.content.trim())
      entries.push({
        name: child.name ?? id,
        workspaceName: child.workspace.name,
        sessionId: id,
        status,
        ...(last?.content ? { lastText: last.content } : {}),
      })
    }
    const runs = [...(runBatch?.values() ?? [])]
    if (entries.length === 0 && runs.length === 0) return

    // One message, one turn. The closing instructions are appended once, by whichever block is
    // present last — two closed paragraphs telling the model the same thing read as two errands.
    const blocks: string[] = []
    const both = entries.length > 0 && runs.length > 0
    if (entries.length > 0) blocks.push(formatChildReport(entries, { instructions: !both }))
    if (runs.length > 0) blocks.push(formatRunReport(runs, { instructions: !both }))
    await this.sendMessage(botSessionId, blocks.join('\n\n'), [], [], { hidden: true, origin: 'system', midStreamDelivery: 'steer' })
  }

  /**
   * Queue a text delta for batched sending (performance optimization)
   * Instead of sending 50+ IPC events per second, batches deltas and flushes every 50ms
   */
  private queueDelta(sessionId: string, workspaceId: string, delta: string, turnId?: string): void {
    const existing = this.pendingDeltas.get(sessionId)
    if (existing) {
      // Append to existing batch
      existing.delta += delta
      // Keep the latest turnId (should be the same, but just in case)
      if (turnId) existing.turnId = turnId
    } else {
      // Start new batch
      this.pendingDeltas.set(sessionId, { delta, turnId })
    }

    // Schedule flush if not already scheduled
    if (!this.deltaFlushTimers.has(sessionId)) {
      const timer = setTimeout(() => {
        this.flushDelta(sessionId, workspaceId)
      }, DELTA_BATCH_INTERVAL_MS)
      this.deltaFlushTimers.set(sessionId, timer)
    }
  }

  /** Remove a failed assistant's unsent batch without affecting another stream. */
  private discardDelta(sessionId: string, turnId: string): void {
    if (this.pendingDeltas.get(sessionId)?.turnId !== turnId) return
    const timer = this.deltaFlushTimers.get(sessionId)
    if (timer) clearTimeout(timer)
    this.deltaFlushTimers.delete(sessionId)
    this.pendingDeltas.delete(sessionId)
  }

  /**
   * Flush any pending deltas for a session (sends batched IPC event)
   * Called on timer or when streaming ends (text_complete)
   */
  private flushDelta(sessionId: string, workspaceId: string): void {
    // Clear the timer
    const timer = this.deltaFlushTimers.get(sessionId)
    if (timer) {
      clearTimeout(timer)
      this.deltaFlushTimers.delete(sessionId)
    }

    // Send batched delta if any
    const pending = this.pendingDeltas.get(sessionId)
    if (pending && pending.delta) {
      this.sendEvent({
        type: 'text_delta',
        sessionId,
        delta: pending.delta,
        turnId: pending.turnId
      }, workspaceId)
      this.pendingDeltas.delete(sessionId)
    }
  }

  /**
   * Execute a prompt automation by creating a new session and sending the prompt.
   *
   * The options-object form replaced the previous positional-args signature
   * once the param list outgrew readability — `thinkingLevel` was the trigger.
   * When `thinkingLevel` is omitted, `createSession` falls back to the
   * workspace default (then DEFAULT_THINKING_LEVEL).
   */
  async executePromptAutomation(
    input: ExecutePromptAutomationInput,
  ): Promise<{ sessionId: string }> {
    const {
      workspaceId,
      workspaceRootPath,
      prompt,
      labels,
      permissionMode,
      mentions,
      llmConnection,
      model,
      thinkingLevel,
      automationName,
      automationId,
      triggerEvent,
      chainDepth,
      telegramTopic,
      waitForCompletion,
    } = input

    // Warn if llmConnection was specified but doesn't resolve
    if (llmConnection) {
      const connection = resolveSessionConnection(llmConnection)
      if (!connection) {
        sessionLog.warn(`[Automations] llmConnection "${llmConnection}" not found, using default`)
      }
    }

    // Resolve @mentions to source/skill slugs
    const resolved = mentions ? this.resolveAutomationMentions(workspaceRootPath, mentions) : undefined

    // Ensure labels exist in workspace config before assigning to session
    const resolvedLabels = labels?.length
      ? ensureLabelsExist(workspaceRootPath, labels)
      : labels

    // Use automation name if provided, otherwise fall back to prompt snippet
    const fallback = `Automation: ${prompt.slice(0, 50)}${prompt.length > 50 ? '...' : ''}`
    const sessionName = automationName || fallback

    // Create a new session for this automation
    const session = await this.createSession(workspaceId, {
      name: sessionName,
      labels: resolvedLabels,
      permissionMode: permissionMode || 'safe',
      enabledSourceSlugs: resolved?.sourceSlugs,
      llmConnection,
      model,
      thinkingLevel,
    })

    // Populate triggeredBy metadata so title generation is explicitly skipped
    // and the session is identifiable as automation-initiated after reload
    const managed = this.sessions.get(session.id)
    if (managed) {
      managed.triggeredBy = { automationName, automationId, event: triggerEvent, depth: chainDepth ?? 1, timestamp: Date.now() }
      this.persistSession(managed)
    }

    // (session_created is emitted by createSession above; triggeredBy is set synchronously
    // before the renderer's hydrate round-trip resolves, so it is observed.)

    // Bind the new session to its Telegram forum topic if the matcher
    // declared `telegramTopic`. Done before `sendMessage` so the first
    // assistant tokens already route through the bound topic. Failure
    // is logged inside the binder; the session continues unbound.
    if (this.automationBinder && telegramTopic && telegramTopic.trim().length > 0) {
      try {
        await this.automationBinder({
          workspaceId,
          sessionId: session.id,
          topicName: telegramTopic.trim(),
        })
      } catch (err) {
        sessionLog.warn('[Automations] automation binder threw', {
          sessionId: session.id,
          telegramTopic,
          error: err instanceof Error ? err.message : String(err),
        })
      }
    }

    // Send the prompt.
    // Test runs pass `waitForCompletion: false` so we return as soon as the
    // session exists and the prompt is dispatched — otherwise the RPC blocks
    // until the entire turn (including tool calls) finishes and trips the 30s
    // client timeout (craft-agents-oss#943). The session streams live either
    // way; a background failure surfaces in the session UI and is logged here.
    if (waitForCompletion === false) {
      void this.sendMessage(session.id, prompt, undefined, undefined, {
        skillSlugs: resolved?.skillSlugs,
      }).catch((err) => {
        sessionLog.error('[Automations] background sendMessage failed for test run', {
          sessionId: session.id,
          error: err instanceof Error ? err.message : String(err),
        })
      })
      return { sessionId: session.id }
    }

    await this.sendMessage(session.id, prompt, undefined, undefined, {
      skillSlugs: resolved?.skillSlugs,
    })

    return { sessionId: session.id }
  }

  /**
   * Resolve @mentions in automation prompts to source and skill slugs
   */
  private resolveAutomationMentions(workspaceRootPath: string, mentions: string[]): { sourceSlugs: string[]; skillSlugs: string[] } | undefined {
    const sources = loadWorkspaceSources(workspaceRootPath)
    const skills = loadAllSkills(workspaceRootPath)
    const sourceSlugs: string[] = []
    const skillSlugs: string[] = []

    for (const mention of mentions) {
      if (sources.some(s => s.config.slug === mention)) {
        sourceSlugs.push(mention)
      } else if (skills.some(s => s.slug === mention)) {
        skillSlugs.push(mention)
      } else {
        sessionLog.warn(`[Automations] Unknown mention: @${mention}`)
      }
    }

    return (sourceSlugs.length > 0 || skillSlugs.length > 0) ? { sourceSlugs, skillSlugs } : undefined
  }

  // ============================================
  // Export / Import / Dispatch
  // ============================================

  /**
   * Summarize this session's live conversation with a throwaway mini agent.
   *
   * Shared by the two handoffs that start a conversation from a summary: a remote transfer and
   * `/reset --summary`. Answers null when there is nothing to summarize or no model answered.
   */
  private async summarizeSessionConversation(managed: ManagedSession): Promise<string | null> {
    await this.ensureMessagesLoaded(managed)

    const messages = managed.messages
      .filter(m => m.role === 'user' || m.role === 'assistant')
      .filter(m => !m.isIntermediate)
      .map(m => ({
        type: m.role as 'user' | 'assistant',
        content: m.content,
      }))

    if (messages.length === 0) return null

    // The mini model may live on a different connection from the session, and this is a model
    // egress like any other: it must see the masked transcript, never the plaintext memory.
    // A summary is background work, so a field that cannot be masked is redacted rather than
    // failing the reset/transfer outright.
    const { runtime: summaryRuntime } = await this.maskingContextFor(managed)
    let summaryMessages = messages
    if (summaryRuntime) {
      const masked = await summaryRuntime.mask(messages, { onFailure: 'redact' })
      if (!masked.ok) throw masked.failure
      summaryMessages = masked.masked.payload
    }

    const workspaceRootPath = managed.workspace.rootPath
    const wsConfig = loadWorkspaceConfig(workspaceRootPath)
    const defaultModel = wsConfig?.defaults?.model
    const backendContext = resolveBackendContext({
      sessionConnectionSlug: managed.llmConnection,
      workspaceDefaultConnectionSlug: wsConfig?.defaults?.defaultLlmConnection,
      managedModel: managed.model || defaultModel,
    })

    const miniModel = backendContext.connection
      ? (getMiniModel(backendContext.connection) ?? backendContext.connection.defaultModel ?? getDefaultSummarizationModel())
      : getDefaultSummarizationModel()

    const envOverrides: Record<string, string> = {
      CRAFT_WORKSPACE_PATH: workspaceRootPath,
      ...(miniModel ? { ANTHROPIC_DEFAULT_HAIKU_MODEL: miniModel } : {}),
    }

    const agent = createBackendFromResolvedContext({
      context: backendContext,
      hostRuntime: buildBackendHostRuntimeContext(),
      coreConfig: {
        workspace: managed.workspace,
        session: {
          id: `${managed.id}-remote-transfer-summary`,
          workspaceRootPath,
          createdAt: Date.now(),
          lastUsedAt: Date.now(),
          workingDirectory: managed.workingDirectory,
          sdkCwd: managed.sdkCwd,
          model: managed.model,
          llmConnection: managed.llmConnection,
          permissionMode: managed.permissionMode,
          previousPermissionMode: managed.previousPermissionMode,
        },
        miniModel,
        envOverrides,
        isHeadless: true,
      },
      providerOptions: { piAuthProvider: backendContext.connection?.piAuthProvider },
    })

    try {
      return await generateConversationSummary(summaryMessages, agent.runMiniCompletion.bind(agent))
    } finally {
      agent.destroy()
    }
  }

  /**
   * Would importing this session into `targetWorkspaceId` have to fall back to a summary?
   *
   * Mirrors the fork branch of `importSession`: a compatible provider on the target keeps the
   * SDK session and resumes, so generating a summary would spend a model call (and an egress)
   * on text nobody reads.
   */
  shouldGenerateTransferSummary(sessionId: string, targetWorkspaceId: string): boolean {
    const managed = this.sessions.get(sessionId)
    if (!managed) return false
    if (!managed.sdkSessionId) return true
    const sourceProviderType = managed.llmConnection
      ? getLlmConnection(managed.llmConnection)?.providerType
      : undefined
    if (!sourceProviderType) return true
    const target = getWorkspaceByNameOrId(targetWorkspaceId)
    if (!target) return true
    return !this.findCompatibleLlmConnection(target.rootPath, sourceProviderType)
  }

  /**
   * Generate the summary attached to a transfer.
   *
   * `restoreSummary` decides who owns the placeholders:
   * - bundle transfer (default, `false`): the bundle carries this session's `masking.map`, so
   *   the masked summary is resolvable at the target and no plaintext has to cross;
   * - summary-only import (`true`): no map travels, so the source restores the summary and the
   *   target re-masks it with its own workspace config.
   */
  async exportRemoteSessionTransfer(
    sessionId: string,
    workspaceId: string,
    options: { restoreSummary?: boolean } = {},
  ): Promise<RemoteSessionTransferPayload | null> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      sessionLog.warn(`[dispatch] Cannot export remote transfer: ${sessionId} not found`)
      return null
    }

    if (managed.workspace.id !== workspaceId) {
      sessionLog.warn(`[dispatch] Session ${sessionId} does not belong to workspace ${workspaceId}`)
      return null
    }

    if (managed.isProcessing) {
      sessionLog.warn(`[dispatch] Cannot export remote transfer ${sessionId}: still processing`)
      return null
    }

    this.persistSession(managed)
    await sessionPersistenceQueue.flush(sessionId)

    const rawSummary = await this.summarizeSessionConversation(managed)
    if (!rawSummary) {
      sessionLog.warn(`[dispatch] Failed to generate remote transfer summary for ${sessionId}`)
      return null
    }

    // Bundle transfers carry the map, so the target can resolve this session's placeholders;
    // keep them and let no plaintext cross. Only the summary-only import, which has no map,
    // asks for the restored form (the target then re-masks it with its own config).
    const summary = options.restoreSummary
      ? await this.restoreTransferSummary(managed, rawSummary)
      : rawSummary

    return {
      sourceSessionId: managed.id,
      name: managed.name,
      sessionStatus: managed.sessionStatus,
      labels: managed.labels,
      permissionMode: managed.permissionMode,
      summary,
    }
  }

  /** Put real values back into a handoff summary; unknown placeholders are left and logged. */
  private async restoreTransferSummary(managed: ManagedSession, summary: string): Promise<string> {
    const map = await getSessionMaskMap(
      getSessionStoragePath(managed.workspace.rootPath, managed.id),
    )
    if (!map) return summary
    const restored = unmaskText(summary, map)
    if (restored.unknown.length > 0) {
      sessionLog.warn(
        `[dispatch] ${restored.unknown.length} placeholder(s) in the transfer summary for ` +
        `${managed.id} had no map entry and were left as-is`,
      )
    }
    return restored.text
  }

  async importRemoteSessionTransfer(
    workspaceId: string,
    payload: RemoteSessionTransferPayload,
  ): Promise<ImportRemoteSessionTransferResult> {
    if (!payload || typeof payload !== 'object' || typeof payload.summary !== 'string' || !payload.summary.trim()) {
      throw new Error('Invalid remote session transfer payload')
    }

    const session = await this.createSession(workspaceId, {
      name: payload.name,
      permissionMode: payload.permissionMode,
      sessionStatus: payload.sessionStatus,
      labels: payload.labels,
    })

    const managed = this.sessions.get(session.id)
    if (!managed) {
      throw new Error(`Transferred session ${session.id} was not created`)
    }

    // The imported session lives in this workspace, so **this** workspace's masking
    // configuration decides what its model and disk see. The payload arrives with real values
    // (or with placeholders this side cannot resolve); mask it with the new session's own map
    // so the header, the first turn and tool-argument restoration all agree.
    let summary = payload.summary.trim()
    try {
      const { runtime } = await this.maskingContextFor(managed)
      if (runtime) summary = String((await runtime.maskText(summary)).masked)
    } catch (error) {
      // Fail closed: never keep a session whose summary this workspace's masking could not cover.
      await this.deleteSession(session.id).catch(() => undefined)
      throw error
    }

    managed.transferredSessionSummary = summary
    managed.transferredSessionSummaryApplied = false
    this.persistSession(managed)
    await sessionPersistenceQueue.flush(session.id)

    return { sessionId: session.id }
  }

  /**
   * Export a session as a portable SessionBundle.
   *
   * Steps:
   * 1. Validate session exists and resolve its workspace
   * 2. If session is processing, refuse (caller must stop it first)
   * 3. Flush pending persistence writes
   * 4. Serialize session directory into a bundle
   */
  async exportSession(sessionId: string, workspaceId: string): Promise<SessionBundle | null> {
    const managed = this.sessions.get(sessionId)
    if (!managed) {
      sessionLog.warn(`[dispatch] Cannot export session: ${sessionId} not found`)
      return null
    }

    if (managed.workspace.id !== workspaceId) {
      sessionLog.warn(`[dispatch] Session ${sessionId} does not belong to workspace ${workspaceId}`)
      return null
    }

    if (managed.isProcessing) {
      sessionLog.warn(`[dispatch] Cannot export session ${sessionId}: still processing`)
      return null
    }

    // Flush pending writes to ensure JSONL is up to date
    this.persistSession(managed)
    await sessionPersistenceQueue.flush(sessionId)

    const bundle = serializeSession(managed.workspace.rootPath, sessionId)
    if (!bundle) {
      sessionLog.error(`[dispatch] Failed to serialize session ${sessionId}`)
      return null
    }

    return bundle
  }

  /**
   * Import a session bundle into a target workspace.
   *
   * Steps:
   * 1. Validate bundle structure and target workspace
   * 2. Generate new session ID (fork) or use original (move)
   * 3. Create session directory and write JSONL + files
   * 4. Register session in-memory
   * 5. Emit session_created event
   * 6. Return new session ID and compatibility warnings
   */
  async importSession(
    workspaceId: string,
    bundle: SessionBundle,
    mode: DispatchMode,
  ): Promise<{ sessionId: string; warnings?: string[] }> {
    sessionLog.info(`[import] Starting import: workspaceId=${workspaceId}, mode=${mode}, bundleSessionId=${bundle?.session?.header?.id ?? 'unknown'}, files=${bundle?.files?.length ?? 0}`)

    if (!validateBundle(bundle)) {
      throw new Error('Invalid session bundle')
    }

    // A masked transcript is only usable if the bundle's map opens with this machine's key.
    // Transfers stay inside one server, so that is normally true; if it is not, refusing the
    // import beats accepting a session whose every placeholder would stay unreadable.
    if (bundle.session.header.transcriptMasked) {
      const mapFile = bundle.files.find((file) => file.relativePath === MASK_MAP_FILENAME)
      if (!mapFile) {
        throw new Error('Cannot import: the session is masked but its masking map is missing')
      }
      try {
        maskingCodec().decode(Buffer.from(mapFile.contentBase64, 'base64'))
      } catch (error) {
        throw new Error(
          `Cannot import: the session's masking map cannot be opened on this machine (${
            error instanceof Error ? error.message : String(error)
          })`,
        )
      }
    }

    const workspace = getWorkspaceByNameOrId(workspaceId)
    if (!workspace) {
      throw new Error(`Workspace ${workspaceId} not found`)
    }

    sessionLog.info(`[import] Target workspace: "${workspace.name}" at ${workspace.rootPath}`)

    const warnings: string[] = []
    const workspaceRootPath = workspace.rootPath

    // Determine session ID
    const sessionId = mode === 'move'
      ? bundle.session.header.id
      : generateSessionId(workspaceRootPath)

    // Check for ID collision on move
    if (mode === 'move' && this.sessions.has(sessionId)) {
      throw new Error(`Session ${sessionId} already exists in target workspace`)
    }

    // Create session directory with all subdirectories
    const sessionDir = ensureSessionDir(workspaceRootPath, sessionId)

    // Build the stored session from bundle data
    const header = bundle.session.header
    const storedSession: StoredSession = {
      id: sessionId,
      workspaceRootPath,
      sdkSessionId: header.sdkSessionId, // Preserved initially; fork logic below may clear it
      // Always regenerate sdkCwd for the target workspace.
      // The source sdkCwd points to a path on the originating server
      // which doesn't exist here (cross-server transfer).
      sdkCwd: getSessionStoragePath(workspaceRootPath, sessionId),
      name: header.name,
      createdAt: header.createdAt,
      lastUsedAt: Date.now(),
      lastMessageAt: header.lastMessageAt,
      isFlagged: header.isFlagged,
      permissionMode: header.permissionMode,
      previousPermissionMode: header.previousPermissionMode,
      sessionStatus: header.sessionStatus,
      labels: header.labels,
      enabledSourceSlugs: header.enabledSourceSlugs,
      workingDirectory: header.workingDirectory,
      model: header.model,
      llmConnection: header.llmConnection,
      connectionLocked: header.connectionLocked,
      thinkingLevel: header.thinkingLevel,
      hidden: header.hidden,
      transferredSessionSummary: header.transferredSessionSummary,
      transferredSessionSummaryKind: header.transferredSessionSummaryKind,
      transferredSessionSummaryApplied: header.transferredSessionSummaryApplied,
      // Content state, not a setting: the imported transcript really is masked. Copying it is
      // what lets a target whose switch is off restore it with the bundled map, and lets a
      // target whose switch is on skip a pointless re-upgrade. `header.masking` (the source's
      // session override) is deliberately NOT copied — the target workspace's config governs.
      transcriptMasked: header.transcriptMasked,
      messages: bundle.session.messages,
      tokenUsage: header.tokenUsage ?? DEFAULT_TOKEN_USAGE,
    }

    // Fork-specific: set up SDK branching if branchInfo provided
    if (mode === 'fork' && bundle.branchInfo) {
      storedSession.branchFromSdkSessionId = bundle.branchInfo.sdkSessionId
      storedSession.branchFromSdkTurnId = bundle.branchInfo.sdkTurnId
      storedSession.branchFromSdkCwd = bundle.branchInfo.sdkCwd
    }

    // Fork-specific: clear sharing state and attempt resume-first strategy
    if (mode === 'fork') {
      storedSession.sharedUrl = undefined
      storedSession.sharedId = undefined

      // Resume-first: try to find a compatible LLM connection on the target workspace.
      // If found and the session has an sdkSessionId, preserve it for API-level resume.
      // If not, clear SDK state and fall back to transferred session summary.
      const sourceProviderType = header.llmConnection
        ? getLlmConnection(header.llmConnection)?.providerType
        : undefined
      const compatibleConnection = sourceProviderType
        ? this.findCompatibleLlmConnection(workspaceRootPath, sourceProviderType)
        : null

      if (compatibleConnection && storedSession.sdkSessionId) {
        // Resume path: compatible credentials exist — preserve SDK session ID
        sessionLog.info(`[import] Fork: compatible ${sourceProviderType} connection "${compatibleConnection}" found — preserving sdkSessionId for resume`)
        storedSession.llmConnection = compatibleConnection
        storedSession.connectionLocked = false
      } else {
        // Summary path: no compatible connection or no SDK session — clear for fresh start
        if (storedSession.llmConnection) {
          sessionLog.info(`[import] Fork: no compatible ${sourceProviderType ?? 'unknown'} connection — clearing, will use summary context`)
        }
        storedSession.sdkSessionId = undefined
        storedSession.llmConnection = undefined
        storedSession.connectionLocked = false
      }
      // Clear thinking level so the session inherits the workspace default
      storedSession.thinkingLevel = undefined
      // Clear working directory — the source path won't exist on a different server.
      // The user can set a new cwd after the session is transferred.
      storedSession.workingDirectory = undefined
    }

    // Check source compatibility (before writing JSONL so fixes are persisted)
    if (storedSession.enabledSourceSlugs?.length) {
      const availableSources = loadWorkspaceSources(workspaceRootPath)
      const availableSlugs = new Set(availableSources.map(s => s.config.slug))
      const missingSources = storedSession.enabledSourceSlugs.filter(s => !availableSlugs.has(s))
      if (missingSources.length > 0) {
        sessionLog.warn(`[import] Sources not available: ${missingSources.join(', ')}`)
        warnings.push(`Sources not available in target workspace: ${missingSources.join(', ')}`)
      }
    }

    // Check LLM connection compatibility for move mode (fork already cleared above)
    if (mode === 'move' && storedSession.llmConnection) {
      sessionLog.info(`[import] Checking LLM connection: "${storedSession.llmConnection}"`)
      const conn = resolveSessionConnection(storedSession.llmConnection, undefined)
      if (!conn) {
        sessionLog.warn(`[import] LLM connection "${storedSession.llmConnection}" not found — clearing to use default`)
        warnings.push(`LLM connection "${storedSession.llmConnection}" not found in target — session will use default`)
        storedSession.llmConnection = undefined
        storedSession.connectionLocked = false
      } else {
        sessionLog.info(`[import] LLM connection "${storedSession.llmConnection}" resolved OK`)
      }
    } else if (mode === 'move' && !storedSession.llmConnection) {
      sessionLog.info('[import] No LLM connection in bundle — will use default')
    }

    // Write JSONL file (after compatibility checks so remapped values are persisted)
    const sessionFile = getSessionFilePath(workspaceRootPath, sessionId)
    sessionLog.info(`[import] Writing JSONL: ${sessionFile} (llmConnection=${storedSession.llmConnection ?? 'default'}, messages=${storedSession.messages.length})`)
    writeSessionJsonl(sessionFile, storedSession)

    // Write all bundle files (attachments, plans, data, downloads, etc.)
    // Uses restoreFiles() for path traversal, size, and base64 validation.
    restoreFiles(sessionDir, bundle.files)

    // Register in-memory — pass session metadata without messages to avoid
    // StoredMessage[] vs Message[] type mismatch, then convert messages separately
    const { messages: bundleMessages, ...sessionMeta } = storedSession
    const managed = createManagedSession(sessionMeta, workspace, {
      messagesLoaded: true,
      workingDirectory: storedSession.workingDirectory,
    })
    managed.messages = bundleMessages.map(storedToMessage)

    setPermissionMode(sessionId, managed.permissionMode ?? 'ask', { changedBy: 'restore' })
    if (managed.previousPermissionMode) {
      hydratePreviousPermissionMode(sessionId, managed.previousPermissionMode)
    }

    this.sessions.set(sessionId, managed)

    // Initialize automation metadata
    const automationSystem = this.automationSystems.get(workspaceRootPath)
    if (automationSystem) {
      automationSystem.setInitialSessionMetadata(sessionId, {
        permissionMode: storedSession.permissionMode,
        labels: storedSession.labels,
        isFlagged: storedSession.isFlagged,
        sessionStatus: storedSession.sessionStatus,
        sessionName: managed.name,
      })
    }

    // Built by hand (not via createSession), so announce it explicitly.
    this.notifySessionCreated(workspaceId, sessionId)

    sessionLog.info(`[import] Complete: sessionId=${sessionId}, transferredSummary=${managed.transferredSessionSummary ? `${managed.transferredSessionSummary.length} chars` : 'none'}, applied=${managed.transferredSessionSummaryApplied}, warnings=${warnings.length > 0 ? warnings.join('; ') : 'none'}`)
    return { sessionId, warnings: warnings.length > 0 ? warnings : undefined }
  }

  /**
   * Find an LLM connection on this server that matches the given provider type.
   * Checks workspace default first, then falls back to any matching connection.
   */
  private findCompatibleLlmConnection(workspaceRootPath: string, providerType: string): string | null {
    const wsConfig = loadWorkspaceConfig(workspaceRootPath)
    const defaultSlug = wsConfig?.defaults?.defaultLlmConnection
    if (defaultSlug) {
      const conn = getLlmConnection(defaultSlug)
      if (conn?.providerType === providerType) return defaultSlug
    }
    // Fall back: any connection with matching provider type
    const connections = getLlmConnections()
    const match = connections.find(c => c.providerType === providerType)
    return match?.slug ?? null
  }

  /**
   * Clean up all resources held by the SessionManager.
   * Should be called on app shutdown to prevent resource leaks.
   */
  cleanup(): void {
    sessionLog.info('Cleaning up resources...')

    // Stop all ConfigWatchers (file system watchers)
    for (const [path, watcher] of this.configWatchers) {
      watcher.stop()
      sessionLog.info(`Stopped config watcher for ${path}`)
    }
    this.configWatchers.clear()

    // Dispose all AutomationSystems (includes scheduler, handlers, and event loggers)
    for (const [workspacePath, automationSystem] of this.automationSystems) {
      try {
        automationSystem.dispose()
        sessionLog.info(`Disposed AutomationSystem for ${workspacePath}`)
      } catch (error) {
        sessionLog.error(`Failed to dispose AutomationSystem for ${workspacePath}:`, error)
      }
    }
    this.automationSystems.clear()

    // Clear all pending delta flush timers
    for (const [sessionId, timer] of this.deltaFlushTimers) {
      clearTimeout(timer)
    }
    this.deltaFlushTimers.clear()
    this.pendingDeltas.clear()

    // Clear pending credential resolvers (they won't be resolved, but prevents memory leak)
    this.pendingCredentialResolvers.clear()
    this.pendingPermissionRequests.clear()
    this.adminRememberApprovals.clear()

    // Clean up session-scoped tool callbacks for all sessions
    for (const sessionId of this.sessions.keys()) {
      unregisterSessionScopedToolCallbacks(sessionId)
    }

    sessionLog.info('Cleanup complete')
  }
}

