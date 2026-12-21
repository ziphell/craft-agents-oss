/**
 * ISessionManager — abstract interface for the session lifecycle engine.
 *
 * Handler code in server-core programs against this interface;
 * concrete implementations (Electron SessionManager, headless, etc.)
 * satisfy it at runtime.
 */

import type { Workspace, WorkspaceInfo, ActiveSessionInfo, Message } from '@craft-agent/core/types'
import type { StoredAttachment, AnnotationV1 } from '@craft-agent/core/types'
import type { PermissionMode } from '@craft-agent/shared/agent/mode-types'
import type { ThinkingLevel } from '@craft-agent/shared/agent/thinking-levels'
import type { AuthResult, DeviceToolInfo } from '@craft-agent/shared/agent'
import type {
  Session,
  SessionStatus,
  SessionConversation,
  NewConversationResult,
  RewindResult,
  CreateSessionOptions,
  FileAttachment,
  SendMessageOptions,
  PermissionResponseOptions,
  CredentialResponse,
  PermissionModeState,
  UnreadSummary,
  ShareResult,
} from '@craft-agent/shared/protocol'
import type { SessionBundle, DispatchMode, SessionMode } from '@craft-agent/shared/sessions'
import type { EventSink } from '../transport'

export interface ISessionManager {
  // ---------------------------------------------------------------------------
  // Lifecycle
  // ---------------------------------------------------------------------------

  waitForInit(): Promise<void>
  initialize(): Promise<void>
  cleanup(): void
  setEventSink(sink: EventSink): void
  flushAllSessions(): Promise<void>

  // ---------------------------------------------------------------------------
  // Session CRUD
  // ---------------------------------------------------------------------------

  getSessions(workspaceId?: string): Session[]
  /**
   * `messagePage` narrows the payload (newest-first pages), not the stored
   * history — see `SessionManager.getSession`.
   */
  getSession(sessionId: string, messagePage?: { limit?: number; before?: string }): Promise<Session | null>
  /**
   * Put real values back into stored messages for display. Storage keeps the masked form
   * after an upgrade; the person must still read what they wrote. No-op without a map.
   */
  restoreMessagesForDisplay(sessionId: string, messages: Message[]): Promise<Message[]>
  /** Restore one stored string (a list preview) with the session's map. */
  restoreTextForSession(sessionDir: string, text: string): Promise<string>
  /** Creates a session and (unless `internal.emitCreatedEvent === false`) announces it to its
   *  workspace, leaving out `internal.excludeClientId` — the caller that adds it from the return
   *  value and does not need the event. */
  createSession(
    workspaceId: string,
    options?: CreateSessionOptions,
    internal?: { emitCreatedEvent?: boolean; excludeClientId?: string },
  ): Promise<Session>
  /** Resolved working directory of a live session (Tasks Conductor uses it so children inherit
   *  the orchestrator's cwd). */
  getSessionWorkingDirectory(sessionId: string): string | undefined
  /** The browser profile a live session picked, so children inherit the orchestrator's account. */
  getSessionBrowserProfile(sessionId: string): string | undefined
  /** The phone a live session picked, so children drive the same device. */
  getSessionAndroidSerial(sessionId: string): string | undefined
  deleteSession(sessionId: string): Promise<void>

  // ---------------------------------------------------------------------------
  // Session state
  // ---------------------------------------------------------------------------

  flagSession(sessionId: string): Promise<void>
  unflagSession(sessionId: string): Promise<void>
  archiveSession(sessionId: string): Promise<void>
  unarchiveSession(sessionId: string): Promise<void>
  /** Presentation only: keeps a conversation out of the workspace's session list, still reachable by id. */
  setSessionHidden(sessionId: string, hidden: boolean): Promise<void>
  renameSession(sessionId: string, name: string): Promise<void>
  setSessionStatus(sessionId: string, status: SessionStatus): Promise<void>
  markSessionRead(sessionId: string): Promise<void>
  markSessionUnread(sessionId: string): Promise<void>
  markAllSessionsRead(workspaceId: string): Promise<void>
  setActiveViewingSession(sessionId: string | null, workspaceId: string): void
  clearActiveViewingSession(workspaceId: string): void

  // ---------------------------------------------------------------------------
  // Session configuration
  // ---------------------------------------------------------------------------

  setSessionPermissionMode(sessionId: string, mode: PermissionMode): void
  setSessionThinkingLevel(sessionId: string, level: ThinkingLevel): void
  /** Set this conversation's masking override (the session layer). */
  setSessionMasking(sessionId: string, enabled: boolean | null): void
  /** Stop masking work running under old settings after the workspace or a project changed them. */
  abortWorkspaceMaskingWork?(workspaceRootPath: string): void
  updateWorkingDirectory(sessionId: string, path: string): void
  setSessionSources(sessionId: string, sourceSlugs: string[]): Promise<void>
  setSessionLabels(sessionId: string, labels: string[]): void
  /** Apply the reserved Task labeling (mint / inherit the per-task item label under the Task
   *  root). Returns the resolved ITEM label id, or undefined if the session is unknown.
   *  See SessionManager.applyTaskLabel. */
  applyTaskLabel(
    sessionId: string,
    opts?: { parentSessionId?: string },
  ): Promise<{ labelId: string } | undefined>
  setSessionProjectId(sessionId: string, projectId: string | null): Promise<void>
  /** Set (or clear, with `null`) the layer a session is working in (only meaningful inside its project). */
  setSessionMode(sessionId: string, mode: SessionMode | null): Promise<void>
  setKanbanColumn(sessionId: string, column: string | null): Promise<void>
  setTaskNodeCount(sessionId: string, count: number): Promise<void>
  /** How many `kind: approval` gates of this session's active task run are waiting on a person. */
  setTaskAwaitingApproval(sessionId: string, count: number): Promise<void>
  adoptGeneratedTaskOrchestrator(
    sessionId: string,
    taskSlug: string,
    reconcile?: { name?: string; projectId?: string; workingDirectory?: string; model?: string; llmConnection?: string; permissionMode?: PermissionMode },
  ): Promise<boolean>
  bindExistingSessionToTask(
    sessionId: string,
    taskSlug: string,
    reconcile?: { name?: string; projectId?: string; workingDirectory?: string; model?: string; llmConnection?: string; permissionMode?: PermissionMode },
  ): Promise<boolean>
  setSessionConnection(sessionId: string, connectionSlug: string): Promise<void>
  /**
   * Set (or clear, with `null`) the browser profile this conversation's new tabs run in.
   * A tab already open keeps the profile it was born on; the pick applies from the next one.
   */
  setSessionBrowserProfile(sessionId: string, profileId: string | null): Promise<void>
  /**
   * Set (or clear, with `null`) the phone this conversation drives. The choice persists across
   * reconnects; the pane and the `android_tool` follow it.
   */
  setSessionAndroidSerial(sessionId: string, serial: string | null): Promise<void>
  updateSessionModel(sessionId: string, workspaceId: string, model: string | null, connection?: string): Promise<void>

  // ---------------------------------------------------------------------------
  // Messaging
  // ---------------------------------------------------------------------------

  sendMessage(
    sessionId: string,
    message: string,
    attachments?: FileAttachment[],
    storedAttachments?: StoredAttachment[],
    options?: SendMessageOptions,
    existingMessageId?: string,
    _isAuthRetry?: boolean,
    onAck?: (messageId: string) => void,
  ): Promise<{ delivery: 'queued' | 'steered' } | void>
  cancelProcessing(sessionId: string, silent?: boolean): Promise<void>
  cancelQueuedMessage(sessionId: string, messageId: string, content?: string): Promise<{ cancelled: boolean }>
  reorderQueuedMessage(sessionId: string, messageId: string, toIndex: number): Promise<{ reordered: boolean }>
  sendQueuedMessageNow(
    sessionId: string,
    messageId: string,
  ): Promise<{ sent: boolean; reason?: 'not-processing' | 'not-queued' | 'compacting' }>
  /**
   * Cut this conversation's transcript back to just before `messageId` (that message and
   * everything after it are removed), reaching the provider's SDK session as well.
   * Rejects while busy, and when no SDK anchor survives the cut.
   */
  rewindTo(sessionId: string, messageId: string): Promise<RewindResult>
  /**
   * Re-run the last question with the same text and attachments; the old turn is replaced
   * rather than doubled. Rejects while busy.
   */
  regenerateLastTurn(sessionId: string): Promise<RewindResult>
  /** Replace a question with edited text and run it again. Rejects while busy. */
  editAndResend(sessionId: string, messageId: string, content: string): Promise<RewindResult>
  /** Remove a message and everything after it. Rejects while busy. */
  deleteMessage(sessionId: string, messageId: string): Promise<RewindResult>
  killShell(sessionId: string, shellId: string): Promise<{ success: boolean; error?: string }>
  getTaskOutput(taskId: string): Promise<string | null>

  // --- Tasks Conductor seams (in-process; not renderer events, not agent-facing) ---
  /**
   * Subscribe to the in-process session-completion signal. Fires once per turn
   * when the session's message queue drains (true completion), carrying the stop
   * reason. Returns an unsubscribe function.
   */
  onSessionComplete(
    listener: (evt: import('../sessions/SessionManager').SessionCompletionEvent) => void,
  ): () => void
  /** Read a session's final assistant message text (Conductor output reader). */
  getSessionFinalText(sessionId: string): string | undefined
  addMessageAnnotation(sessionId: string, messageId: string, annotation: AnnotationV1): void
  removeMessageAnnotation(sessionId: string, messageId: string, annotationId: string): void
  updateMessageAnnotation(
    sessionId: string,
    messageId: string,
    annotationId: string,
    patch: Partial<AnnotationV1>,
  ): void

  // ---------------------------------------------------------------------------
  // Permissions & credentials
  // ---------------------------------------------------------------------------

  respondToPermission(
    sessionId: string,
    requestId: string,
    allowed: boolean,
    alwaysAllow: boolean,
    options?: PermissionResponseOptions,
  ): boolean
  respondToCredential(sessionId: string, requestId: string, response: CredentialResponse): Promise<boolean>
  getSessionPermissionModeState(sessionId: string): PermissionModeState | null

  // ---------------------------------------------------------------------------
  // Conversation stretches (one live per session, the rest archived)
  // ---------------------------------------------------------------------------

  /**
   * Start a fresh conversation in this session's folder; rejects while busy.
   *
   * `withSummary` summarizes the stretch being archived and carries that summary into the new one.
   */
  startNewConversation(sessionId: string, options?: { withSummary?: boolean }): Promise<NewConversationResult>
  /** Make an archived conversation the live one; rejects while busy. */
  switchConversation(sessionId: string, conversationId: string): Promise<SessionConversation>
  /** Every stretch of a session's conversation, newest first. */
  listConversations(sessionId: string): SessionConversation[]

  // ---------------------------------------------------------------------------
  // Plans
  // ---------------------------------------------------------------------------

  setPendingPlanExecution(sessionId: string, planPath: string, draftInputSnapshot?: string): Promise<void>
  markPendingPlanExecutionDispatched(sessionId: string): Promise<boolean>
  clearPendingPlanExecution(sessionId: string): Promise<void>
  getPendingPlanExecution(sessionId: string): { planPath: string; draftInputSnapshot?: string; awaitingCompaction: boolean; executionDispatched: boolean } | null
  markCompactionComplete(sessionId: string): Promise<void>

  /**
   * Send the plan-approval "I approve this plan, please execute it" message
   * to the session as if the user had clicked "Accept plan" in the desktop UI.
   * If the session is in Explore (safe) mode, also switches it to allow-all
   * so the plan can actually run without per-tool prompts.
   *
   * Used by the messaging gateway so Telegram/WhatsApp accept buttons produce
   * the same server-side effect as the desktop accept button.
   */
  acceptPlan(sessionId: string, planPath?: string): Promise<void>

  // ---------------------------------------------------------------------------
  // Sharing
  // ---------------------------------------------------------------------------

  shareToViewer(sessionId: string): Promise<ShareResult>
  updateShare(sessionId: string): Promise<ShareResult>
  revokeShare(sessionId: string): Promise<ShareResult>

  // ---------------------------------------------------------------------------
  // Export / Import
  // ---------------------------------------------------------------------------

  /**
   * Export a session as a portable bundle.
   * Flushes pending writes, serializes session data + files.
   * Session must be stopped before export.
   */
  exportSession(sessionId: string, workspaceId: string): Promise<SessionBundle | null>

  /**
   * Export a session as a summary-based payload for cross-server transfer.
   * Generates a mini-model summary instead of shipping the full transcript.
   */
  exportRemoteSessionTransfer(
    sessionId: string,
    workspaceId: string,
    options?: { restoreSummary?: boolean },
  ): Promise<import('@craft-agent/shared/protocol').RemoteSessionTransferPayload | null>

  /**
   * Import a session bundle into a target workspace.
   * Creates session directory, writes JSONL + files, registers in memory.
   * Returns the new session ID and any compatibility warnings.
   */
  importSession(
    workspaceId: string,
    bundle: SessionBundle,
    mode: DispatchMode,
  ): Promise<{ sessionId: string; warnings?: string[] }>

  /**
   * Import a summary-based remote transfer payload into a target workspace.
   */
  importRemoteSessionTransfer(
    workspaceId: string,
    payload: import('@craft-agent/shared/protocol').RemoteSessionTransferPayload,
  ): Promise<import('@craft-agent/shared/protocol').ImportRemoteSessionTransferResult>

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------

  getSessionPath(sessionId: string): string | null
  refreshTitle(sessionId: string): Promise<{ success: boolean; title?: string; error?: string }>
  refreshBadge(): void
  getUnreadSummary(): UnreadSummary

  // ---------------------------------------------------------------------------
  // Workspace
  // ---------------------------------------------------------------------------

  getWorkspaces(): Workspace[]
  /** Return client-safe workspace list (no rootPath) for remote clients. */
  getWorkspacesInfo(): WorkspaceInfo[]
  setupConfigWatcher(workspaceRootPath: string, workspaceId: string): void
  /**
   * Manually notify the ConfigWatcher of a file change.
   * Workaround for Bun's fs.watch on Linux not detecting atomic renames.
   */
  notifyConfigFileChange(workspaceRootPath: string, relativePath: string): void

  // ---------------------------------------------------------------------------
  // Server-level observability
  // ---------------------------------------------------------------------------

  /** Count of sessions with active backend processes. Pass workspaceId to scope. */
  getActiveSessionCount(workspaceId?: string): number
  /** Automation summary for a workspace (count of configured automations + scheduler state). */
  getWorkspaceAutomationSummary(workspaceId: string): { automationCount: number; schedulerRunning: boolean }
  /** Active sessions across all workspaces (sessions with running backend processes). */
  getActiveSessionsInfo(): ActiveSessionInfo[]
  /**
   * Every device that has connected to this hub, online or offline — what Server settings lists.
   * Being connected is not the same as being usable; `device_tool` uses {@link getAgentDevices}.
   */
  getConnectedDevices(): DeviceToolInfo[]
  /** Devices the agent may use right now (connected and allowed by the device). */
  getAgentDevices(workspaceId?: string): DeviceToolInfo[]
  /**
   * Whether this hub has ever paired a device, online or offline — the gate for advertising
   * `device_tool`. A hub that has never paired one does not pay for the tool's brief.
   */
  hasPairedDevices(): boolean
  /** Set the person's own name for a device (`null` clears it) and return its updated row. */
  setDeviceAlias(deviceId: string, alias: string | null): DeviceToolInfo
  /** Forget an offline device record. */
  forgetDevice(deviceId: string): void

  // ---------------------------------------------------------------------------
  // Auth
  // ---------------------------------------------------------------------------

  reinitializeAuth(connectionSlug?: string): Promise<void>
  /**
   * Push runtime updates (e.g. capability toggles) to every active session
   * that uses the given connection. Backstopped by the lazy refresh path in
   * `getOrCreateAgent`.
   */
  refreshConnectionRuntime(connectionSlug: string): Promise<void>
  completeAuthRequest(sessionId: string, result: AuthResult): Promise<void>
  executePromptAutomation(input: ExecutePromptAutomationInput): Promise<{ sessionId: string }>

  /**
   * Install a callback invoked from `executePromptAutomation` after a session
   * is created when the matcher declared `telegramTopic`. Wired by the
   * messaging-gateway bootstrap so the SessionManager doesn't need to import
   * the messaging package (avoids a circular package-level import).
   *
   * The callback should be best-effort: failures must not block the session.
   */
  setAutomationBinder?(
    fn: (input: { workspaceId: string; sessionId: string; topicName: string }) => Promise<void>,
  ): void
}

/**
 * Input for executePromptAutomation. Options-object form replaces the
 * previous positional-args signature once the param list grew past
 * readability — new optional fields (thinkingLevel, future cwd/permissions
 * overrides) can be added without churn at every call site.
 */
export interface ExecutePromptAutomationInput {
  workspaceId: string
  workspaceRootPath: string
  prompt: string
  labels?: string[]
  permissionMode?: PermissionMode
  mentions?: string[]
  llmConnection?: string
  model?: string
  /** Override the workspace default thinking level for the spawned session. */
  thinkingLevel?: ThinkingLevel
  automationName?: string
  /** Matcher id of the automation (stored on the session for the loop guard). */
  automationId?: string
  /** Event that fired the automation. */
  triggerEvent?: string
  /** Chain depth of the new session (see `automationLoopGuard`); 1 when omitted. */
  chainDepth?: number
  /**
   * Optional Telegram forum-topic name. When set and the workspace has a
   * paired supergroup, the new session is bound to a topic of this name
   * (created on first use). Silently ignored when prerequisites aren't met.
   */
  telegramTopic?: string
  /**
   * When `false`, `executePromptAutomation` returns as soon as the session is
   * created and the prompt is dispatched, instead of awaiting the whole turn.
   * Used by the automation **Test** action so a long run (tools / >30s output)
   * doesn't trip the RPC client timeout (craft-agents-oss#943). The session
   * still streams live and run errors are logged. Defaults to awaiting completion.
   */
  waitForCompletion?: boolean
}
