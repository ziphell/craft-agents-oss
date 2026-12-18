/**
 * Session Types
 *
 * Types for workspace-scoped sessions.
 * Sessions are stored at {workspaceRootPath}/sessions/{id}/session.jsonl
 *
 * JSONL Format:
 * - Line 1: SessionHeader (metadata + pre-computed fields for fast list loading)
 * - Lines 2+: StoredMessage (one message per line)
 */

import type { PermissionMode } from '../agent/mode-manager.ts';
import type { ThinkingLevel } from '../agent/thinking-levels.ts';
import type { StoredAttachment, MessageRole, ToolStatus, AuthRequestType, AuthStatus, CredentialInputMode, StoredMessage, ContextUsageSnapshot } from '@craft-agent/core/types';

/**
 * Session fields that persist to disk.
 * Add new fields here - they automatically propagate to JSONL read/write
 * via pickSessionFields() utility.
 *
 * IMPORTANT: When adding a new field:
 * 1. Add it to this array
 * 2. Add it to SessionConfig interface below
 * 3. Done - serialization is automatic
 */
export const SESSION_PERSISTENT_FIELDS = [
  // Identity
  'id', 'workspaceRootPath', 'sdkSessionId', 'sdkCwd',
  // Conversation stretch (a session folder keeps one live, the rest archived)
  'conversationId', 'conversationStartedAt',
  // Timestamps
  'createdAt', 'lastUsedAt', 'lastMessageAt',
  // Display
  'name', 'isFlagged', 'sessionStatus', 'labels', 'hidden',
  // Read tracking
  'lastReadMessageId', 'hasUnread',
  // Config
  'enabledSourceSlugs', 'permissionMode', 'previousPermissionMode', 'workingDirectory',
  // Masking: the session's own overrides, and whether its transcript is already masked
  'masking', 'transcriptMasked', 'maskMapUnreadable',
  // Model/Connection
  'model', 'llmConnection', 'connectionLocked', 'thinkingLevel',
  // Browser profile this conversation's browser work runs in (one window per profile)
  'browserProfile',
  // The phone (adb serial) this conversation drives
  'androidSerial',
  // Sharing
  'sharedUrl', 'sharedId',
  // Plan execution
  'pendingPlanExecution',
  // Archive
  'isArchived', 'archivedAt',
  // Branching
  'branchFromMessageId',
  'branchFromSdkSessionId',
  'branchFromSessionPath',
  'branchFromSdkCwd',
  'branchFromSdkTurnId',
  // Remote transfer handoff / reset-with-summary handoff
  'transferredSessionSummary',
  'transferredSessionSummaryKind',
  'transferredSessionSummaryApplied',
  // Automation origin
  'triggeredBy',
  // Project binding (workspace-scoped grouping)
  'projectId',
  // What this conversation is (absent = ordinary; `bot` = the assistant)
  'role',
  // Mode: the layer this conversation is working in (goal / spec / plan)
  'mode',
  // Kanban: task/subtask hierarchy + board column
  'parentSessionId',
  'kanbanColumn',
  // Tasks Conductor: link a session back to the task spec / run / DAG node that owns it
  'taskSlug',
  'taskRunId',
  'taskNodeId',
  'taskNodeCount',
  'taskAwaitingApproval',
  'taskDraft',
] as const;

export type SessionPersistentField = typeof SESSION_PERSISTENT_FIELDS[number];

/**
 * The layer a conversation is working in — one at a time, or none (undefined).
 *
 * A conversation has one mode (a stage), never several at once:
 * - `goal` — the project's goal: one `goal.md` at the project folder's root;
 * - `spec` — a specification: one `*.spec.md` per piece of work;
 * - `plan` — how one piece gets built: one `*.plan.md` sharing a spec's stem;
 * - `loop` — keep working at the person's goal on its own: after each reply the conversation
 *   confirms whether it is done and starts another round until it is (or needs the person).
 *
 * The mode is the session's own declaration. The goal and the specifications
 * live in the workspace project the session belongs to; a plan is execution and
 * lives in this session's own `plans/` folder, so a mode on a session outside a
 * project means nothing. A loop reads no folder and needs no project.
 */
export type SessionMode = 'goal' | 'spec' | 'plan' | 'loop';

/**
 * Session status (user-controlled, never automatic)
 *
 * Dynamic status ID referencing workspace status config.
 * Validated at runtime via validateSessionStatus().
 * Falls back to 'todo' if status doesn't exist.
 */
export type SessionStatus = string;

/**
 * Built-in status IDs (for TypeScript consumers)
 * These are the default statuses but users can add/remove custom ones
 */
export type BuiltInStatusId = 'todo' | 'in-progress' | 'needs-review' | 'done' | 'cancelled';

/**
 * Session token usage tracking
 */
export interface SessionTokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  contextTokens: number;
  costUsd: number;
  cacheReadTokens?: number;
  cacheCreationTokens?: number;
  /** Model's context window size in tokens (from SDK modelUsage) */
  contextWindow?: number;
  /** Current occupancy, independent from billable/cumulative token counters. */
  contextUsage?: ContextUsageSnapshot;
}

/**
 * Stored message format (simplified for persistence)
 * Re-exported from @craft-agent/core for convenience
 */
export type { StoredMessage } from '@craft-agent/core/types';

/**
 * Session configuration (persisted metadata)
 */
export interface SessionConfig {
  id: string;
  /** SDK session ID (captured after first message) */
  sdkSessionId?: string;
  /** Workspace root path this session belongs to */
  workspaceRootPath: string;
  /** Optional user-defined name */
  name?: string;
  createdAt: number;
  lastUsedAt: number;
  /** Timestamp of last meaningful message (user or final assistant). Used for date grouping in session list.
   *  Separate from lastUsedAt which tracks any session access (auto-save, open to read, etc.). */
  lastMessageAt?: number;
  /**
   * Which stretch of this session's conversation is live.
   *
   * A session folder holds one conversation at a time (`session.jsonl`) and keeps
   * the earlier ones archived (`conversations/<id>.jsonl.zst`). This id names the live
   * one, so switching back to an archived stretch reuses its identity instead of
   * minting a new one every time. Absent on sessions that never started a second
   * stretch — those are a single conversation with the session's own id.
   */
  conversationId?: string;
  /** When the live conversation stretch began (orders the switcher; the session's createdAt for the first one). */
  conversationStartedAt?: number;
  /**
   * What this conversation is, when it is not an ordinary one: `bot` is the assistant, which
   * can hand work to another workspace. Everything else about it — model, connection, sources,
   * memory, permission mode — is the workspace's own, which is why this is a role rather than
   * a workspace of its own.
   */
  role?: 'bot';
  /** Whether this session is flagged */
  isFlagged?: boolean;
  /**
   * Per-session masking overrides. Absent = inherit the project/workspace/global value;
   * only `enabled` is normally set here, because it is the one the switch writes.
   */
  masking?: import('../masking/settings.ts').MaskingSettingsInput;
  /**
   * True once the stored transcript has been brought under masking. Set after the rewrite
   * succeeds, so a failed or interrupted upgrade is retried on the next send instead of
   * being remembered as done.
   */
  transcriptMasked?: boolean;
  /** Set once the session's masking map was found unreadable; the notice is shown once. */
  maskMapUnreadable?: boolean;
  /** Permission mode for this session ('safe', 'ask', 'guarded', 'allow-all') */
  permissionMode?: PermissionMode;
  /** Previous permission mode (used to preserve modeTransition context across restarts) */
  previousPermissionMode?: PermissionMode;
  /** User-controlled session status - determines inbox vs completed */
  sessionStatus?: SessionStatus;
  /** Labels applied to this session (bare IDs or "id::value" entries) */
  labels?: string[];
  /** ID of last message user has read */
  lastReadMessageId?: string;
  /**
   * Explicit unread flag - single source of truth for NEW badge.
   * Set to true when assistant message completes while user is NOT viewing.
   * Set to false when user views the session (and not processing).
   */
  hasUnread?: boolean;
  /** Per-session source selection (source slugs) */
  enabledSourceSlugs?: string[];
  /** Working directory for this session (used by agent for bash commands and context) */
  workingDirectory?: string;
  /** SDK cwd for session storage - set once at creation, never changes. Ensures SDK can find session transcripts regardless of workingDirectory changes. */
  sdkCwd?: string;
  /** Shared viewer URL (if shared via viewer) */
  sharedUrl?: string;
  /** Shared session ID in viewer (for revoke) */
  sharedId?: string;
  /** Model to use for this session (overrides global config if set) */
  model?: string;
  /** LLM connection slug for this session (auto-pinned on first agent creation) */
  llmConnection?: string;
  /**
   * Browser profile this conversation picked (see `browser-profiles.ts`).
   *
   * Unset means "the project's default, then the workspace's, then the built-in `default`". A
   * profile is a window: the conversation's unnamed commands use that profile's window, while the
   * tabs it already had stay where they are — a Chromium session cannot be swapped under a live page.
   */
  browserProfile?: string;
  /**
   * The phone (`adb` serial) this conversation drives.
   *
   * Unset means "the only attached phone". With several attached, a conversation has to pick one:
   * driving the wrong phone is not a mistake that can be undone.
   */
  androidSerial?: string;
  /** Whether the connection is pinned against *implicit* rewrites; explicit user switches are still allowed */
  connectionLocked?: boolean;
  /** Thinking level for this session ('off', 'think', 'max') */
  thinkingLevel?: ThinkingLevel;
  /**
   * Pending plan execution state - tracks "Accept & Compact" flow.
   * When set, indicates a plan needs to be executed after compaction completes.
   * Cleared on: successful execution, new user message, or manual clear.
   */
  pendingPlanExecution?: {
    /** Path to the plan file to execute */
    planPath: string;
    /** Optional snapshot of draft input captured at accept time */
    draftInputSnapshot?: string;
    /** Whether we're still waiting for compaction to complete */
    awaitingCompaction: boolean;
    /** Whether execution has already been dispatched from the UI. */
    executionDispatched?: boolean;
  };
  /** When true, session is hidden from session list (e.g., mini edit sessions) */
  hidden?: boolean;
  /**
   * Refuse every tool call in this session (runtime-only, never persisted): the agent answers
   * in text only and cannot act. Used by the hidden judge session a Loop fork runs its verdict in.
   */
  toolsDisabled?: boolean;
  /** Whether this session is archived */
  isArchived?: boolean;
  /** Timestamp when session was archived (for retention policy) */
  archivedAt?: number;
  /**
   * Message ID this session was branched from.
   * Branching semantics are a hard cutoff: model context must not include parent messages after this message.
   */
  branchFromMessageId?: string;
  /**
   * Parent session's SDK session ID (optional, only for provider strategies that support strict SDK-level forking).
   */
  branchFromSdkSessionId?: string;
  /**
   * Parent session's storage path (optional, only when provider-level forking needs parent session files).
   */
  branchFromSessionPath?: string;
  /**
   * Parent session's sdkCwd (optional). SDK session files are stored per-CWD
   * (`~/.claude/projects/{cwd-hash}/`), so forking requires the child subprocess
   * to use the parent's CWD to locate the parent's session file.
   */
  branchFromSdkCwd?: string;
  /**
   * Provider-native branch anchor at the branch point.
   * - Claude: assistant message UUID (used as `resumeSessionAt`)
   * - Pi: session entry ID (used with SessionManager.branch(anchor))
   */
  branchFromSdkTurnId?: string;
  /** One-shot hidden summary injected on the first turn after a transfer or a summarized reset. */
  transferredSessionSummary?: string;
  /**
   * Why that summary is here. `transfer` (the default) is a handoff from another workspace;
   * `reset` is this session's earlier conversation, folded up so the next stretch starts with it.
   */
  transferredSessionSummaryKind?: 'transfer' | 'reset';
  /** Whether the carried summary has already been injected. */
  transferredSessionSummaryApplied?: boolean;
  /** Metadata for sessions created by automations */
  triggeredBy?: {
    automationName?: string;
    /** Matcher id of the automation that created the session (loop guard: it never re-triggers itself). */
    automationId?: string;
    event?: string;
    timestamp?: number;
    /** 1 for a session an automation created from a user event; +1 per automation-created hop. */
    depth?: number;
  };
  /** Workspace-scoped project id this session belongs to (undefined = unbound). */
  projectId?: string;
  /**
   * The layer this conversation is working in (`goal` / `spec` / `plan`), or
   * undefined for an ordinary conversation. Its home is the folder of the
   * workspace project this session belongs to (`projects/<slug>/`), so a mode on
   * a session that is not in a project means nothing.
   *
   * It only affects the prompt block added for this conversation, and changes no
   * tool behavior. One mode at a time — a stage, not a set of switches.
   */
  mode?: SessionMode;
  /** Parent session id — when set, this session is a subtask of the parent (undefined = top-level task). */
  parentSessionId?: string;
  /** Kanban board column id ('todo' | 'in-progress' | 'done'). Drag-to-move target; independent of sessionStatus. */
  kanbanColumn?: string;
  /** Tasks Conductor: slug of the task spec this session belongs to (orchestrator + child nodes). */
  taskSlug?: string;
  /** Tasks Conductor: id of the run that spawned this child session (child nodes only). */
  taskRunId?: string;
  /** Tasks Conductor: id of the DAG node this child session executes (child nodes only). */
  taskNodeId?: string;
  /** Tasks Conductor: total DAG node count (orchestrator only) — board progress denominator that stays stable while children spawn lazily. */
  taskNodeCount?: number;
  /** Tasks Conductor: how many `kind: approval` gates of the active run are waiting on a person. */
  taskAwaitingApproval?: number;
  /** Tasks Conductor: generate-time draft orchestrator. Hidden from the board until adopted (promoted) by createTask. */
  taskDraft?: boolean;
}

/**
 * Stored session with conversation data
 */
export interface StoredSession extends SessionConfig {
  messages: StoredMessage[];
  tokenUsage: SessionTokenUsage;
}

/**
 * Session header - line 1 of session.jsonl
 *
 * Contains all metadata needed for list views (pre-computed at save time).
 * This enables fast session listing without parsing message content.
 */
export interface SessionHeader {
  id: string;
  /** SDK session ID (captured after first message) */
  sdkSessionId?: string;
  /** Workspace root path (stored as portable path, e.g., ~/.craft-agent/...) */
  workspaceRootPath: string;
  /** Optional user-defined name */
  name?: string;
  createdAt: number;
  lastUsedAt: number;
  /** Timestamp of last meaningful message — persisted separately from lastUsedAt for stable date grouping across restarts. */
  lastMessageAt?: number;
  /**
   * Which stretch of this session's conversation is live (see `SessionConfig`).
   * Absent on sessions that never started a second stretch.
   */
  conversationId?: string;
  /** When the live conversation stretch began. */
  conversationStartedAt?: number;
  /** Whether this session is flagged */
  isFlagged?: boolean;
  /**
   * Per-session masking overrides. Absent = inherit the project/workspace/global value;
   * only `enabled` is normally set here, because it is the one the switch writes.
   */
  masking?: import('../masking/settings.ts').MaskingSettingsInput;
  /**
   * True once the stored transcript has been brought under masking. Set after the rewrite
   * succeeds, so a failed or interrupted upgrade is retried on the next send instead of
   * being remembered as done.
   */
  transcriptMasked?: boolean;
  /** Set once the session's masking map was found unreadable; the notice is shown once. */
  maskMapUnreadable?: boolean;
  /** Permission mode for this session ('safe', 'ask', 'guarded', 'allow-all') */
  permissionMode?: PermissionMode;
  /** Previous permission mode (used to preserve modeTransition context across restarts) */
  previousPermissionMode?: PermissionMode;
  /** User-controlled session status - determines inbox vs completed */
  sessionStatus?: SessionStatus;
  /** Labels applied to this session (bare IDs or "id::value" entries) */
  labels?: string[];
  /** ID of last message user has read */
  lastReadMessageId?: string;
  /**
   * Explicit unread flag - single source of truth for NEW badge.
   * Set to true when assistant message completes while user is NOT viewing.
   * Set to false when user views the session (and not processing).
   */
  hasUnread?: boolean;
  /** Per-session source selection (source slugs) */
  enabledSourceSlugs?: string[];
  /** Working directory for this session (used by agent for bash commands and context) */
  workingDirectory?: string;
  /** Browser profile this conversation picked (see `Session.browserProfile`). */
  browserProfile?: string;
  /** The phone (adb serial) this conversation drives (see `Session.androidSerial`). */
  androidSerial?: string;
  /** SDK cwd for session storage - set once at creation, never changes */
  sdkCwd?: string;
  /** Shared viewer URL (if shared via viewer) */
  sharedUrl?: string;
  /** Shared session ID in viewer (for revoke) */
  sharedId?: string;
  /** Model to use for this session (overrides global config if set) */
  model?: string;
  /** LLM connection slug for this session (auto-pinned on first agent creation) */
  llmConnection?: string;
  /** Whether the connection is pinned against *implicit* rewrites; explicit user switches are still allowed */
  connectionLocked?: boolean;
  /** Thinking level for this session ('off', 'think', 'max') */
  thinkingLevel?: ThinkingLevel;
  /**
   * Pending plan execution state - tracks "Accept & Compact" flow.
   * When set, indicates a plan needs to be executed after compaction completes.
   * Cleared on: successful execution, new user message, or manual clear.
   */
  pendingPlanExecution?: {
    /** Path to the plan file to execute */
    planPath: string;
    /** Optional snapshot of draft input captured at accept time */
    draftInputSnapshot?: string;
    /** Whether we're still waiting for compaction to complete */
    awaitingCompaction: boolean;
    /** Whether execution has already been dispatched from the UI. */
    executionDispatched?: boolean;
  };
  /** When true, session is hidden from session list (e.g., mini edit sessions) */
  hidden?: boolean;
  /** Whether this session is archived */
  isArchived?: boolean;
  /** Timestamp when session was archived (for retention policy) */
  archivedAt?: number;
  /** One-shot hidden summary injected on the first turn after a transfer or a summarized reset. */
  transferredSessionSummary?: string;
  /**
   * Why that summary is here. `transfer` (the default) is a handoff from another workspace;
   * `reset` is this session's earlier conversation, folded up so the next stretch starts with it.
   */
  transferredSessionSummaryKind?: 'transfer' | 'reset';
  /** Whether the carried summary has already been injected. */
  transferredSessionSummaryApplied?: boolean;
  /** Metadata for sessions created by automations */
  triggeredBy?: {
    automationName?: string;
    /** Matcher id of the automation that created the session (loop guard: it never re-triggers itself). */
    automationId?: string;
    event?: string;
    timestamp?: number;
    /** 1 for a session an automation created from a user event; +1 per automation-created hop. */
    depth?: number;
  };
  /** Workspace-scoped project id this session belongs to (undefined = unbound). */
  projectId?: string;
  /**
   * The layer this conversation is working in (`goal` / `spec` / `plan`), or
   * undefined for an ordinary conversation. Its home is the folder of the
   * workspace project this session belongs to (`projects/<slug>/`), so a mode on
   * a session that is not in a project means nothing.
   *
   * It only affects the prompt block added for this conversation, and changes no
   * tool behavior. One mode at a time — a stage, not a set of switches.
   */
  mode?: SessionMode;
  /** Parent session id — when set, this session is a subtask of the parent (undefined = top-level task). */
  parentSessionId?: string;
  /** Kanban board column id ('todo' | 'in-progress' | 'done'). Drag-to-move target; independent of sessionStatus. */
  kanbanColumn?: string;
  /** Tasks Conductor: slug of the task spec this session belongs to (orchestrator + child nodes). */
  taskSlug?: string;
  /** Tasks Conductor: id of the run that spawned this child session (child nodes only). */
  taskRunId?: string;
  /** Tasks Conductor: id of the DAG node this child session executes (child nodes only). */
  taskNodeId?: string;
  /** Tasks Conductor: total DAG node count (orchestrator only) — board progress denominator that stays stable while children spawn lazily. */
  taskNodeCount?: number;
  /** Tasks Conductor: how many `kind: approval` gates of the active run are waiting on a person. */
  taskAwaitingApproval?: number;
  /** Tasks Conductor: generate-time draft orchestrator. Hidden from the board until adopted (promoted) by createTask. */
  taskDraft?: boolean;
  // Pre-computed fields for fast list loading
  /** Number of messages in session */
  messageCount: number;
  /** Role/type of the last message (for badge display without loading messages) */
  lastMessageRole?: 'user' | 'assistant' | 'plan' | 'tool' | 'error';
  /** Preview of first user message (first 150 chars) */
  preview?: string;
  /** Token usage statistics */
  tokenUsage: SessionTokenUsage;
  /** ID of the last final (non-intermediate) assistant message - for unread detection without loading messages */
  lastFinalMessageId?: string;
}

/**
 * Session metadata (lightweight, for lists)
 */
export interface SessionMetadata {
  id: string;
  workspaceRootPath: string;
  name?: string;
  createdAt: number;
  lastUsedAt: number;
  /** Timestamp of last meaningful message — used for date grouping. Falls back to lastUsedAt for pre-fix sessions. */
  lastMessageAt?: number;
  /** Which stretch of this session's conversation is live (absent = its only one). */
  conversationId?: string;
  /** When the live conversation stretch began. */
  conversationStartedAt?: number;
  messageCount: number;
  /** Preview of first user message */
  preview?: string;
  sdkSessionId?: string;
  /** Whether this session is flagged */
  isFlagged?: boolean;
  /** `bot` for the assistant's own conversation (absent for ordinary ones). */
  role?: 'bot';
  /** User-controlled session status */
  sessionStatus?: SessionStatus;
  /** Labels applied to this session (bare IDs or "id::value" entries) */
  labels?: string[];
  /** Explicit per-session source selection (absent = follow workspace defaults) */
  enabledSourceSlugs?: string[];
  /** Permission mode for this session */
  permissionMode?: PermissionMode;
  /** Previous permission mode (used to preserve modeTransition context across restarts) */
  previousPermissionMode?: PermissionMode;
  /** Number of plan files for this session */
  planCount?: number;
  /** Shared viewer URL (if shared via viewer) */
  sharedUrl?: string;
  /** Shared session ID in viewer (for revoke) */
  sharedId?: string;
  /** Working directory for this session */
  workingDirectory?: string;
  /** Browser profile this conversation picked (see `Session.browserProfile`). */
  browserProfile?: string;
  /** The phone (adb serial) this conversation drives (see `Session.androidSerial`). */
  androidSerial?: string;
  /** SDK cwd for session storage - set once at creation, never changes */
  sdkCwd?: string;
  /** Role/type of the last message (for badge display without loading messages) */
  lastMessageRole?: 'user' | 'assistant' | 'plan' | 'tool' | 'error';
  /** Model to use for this session (overrides global config if set) */
  model?: string;
  /** LLM connection slug for this session (auto-pinned on first agent creation) */
  llmConnection?: string;
  /** Whether the connection is pinned against *implicit* rewrites; explicit user switches are still allowed */
  connectionLocked?: boolean;
  /** Thinking level for this session ('off', 'think', 'max') */
  thinkingLevel?: ThinkingLevel;
  /** ID of last message user has read - for unread detection */
  lastReadMessageId?: string;
  /** ID of the last final (non-intermediate) assistant message - for unread detection */
  lastFinalMessageId?: string;
  /**
   * Explicit unread flag - single source of truth for NEW badge.
   * Set to true when assistant message completes while user is NOT viewing.
   * Set to false when user views the session (and not processing).
   */
  hasUnread?: boolean;
  /** Token usage statistics (from JSONL header, available without loading messages) */
  tokenUsage?: SessionTokenUsage;
  /** When true, session is hidden from session list (e.g., mini edit sessions) */
  hidden?: boolean;
  /** Whether this session is archived */
  isArchived?: boolean;
  /** Timestamp when session was archived (for retention policy) */
  archivedAt?: number;
  /** Message ID that this session was branched from (hard context cutoff marker). */
  branchFromMessageId?: string;
  /** Workspace-scoped project id this session belongs to (undefined = unbound). */
  projectId?: string;
  /**
   * The layer this conversation is working in (`goal` / `spec` / `plan`), or
   * undefined for an ordinary conversation. Its home is the folder of the
   * workspace project this session belongs to (`projects/<slug>/`), so a mode on
   * a session that is not in a project means nothing.
   *
   * It only affects the prompt block added for this conversation, and changes no
   * tool behavior. One mode at a time — a stage, not a set of switches.
   */
  mode?: SessionMode;
  /** Parent session id — when set, this session is a subtask of the parent (undefined = top-level task). */
  parentSessionId?: string;
  /** Kanban board column id ('todo' | 'in-progress' | 'done'). Drag-to-move target; independent of sessionStatus. */
  kanbanColumn?: string;
  /** Tasks Conductor: slug of the task spec this session belongs to (orchestrator + child nodes). */
  taskSlug?: string;
  /** Tasks Conductor: id of the run that spawned this child session (child nodes only). */
  taskRunId?: string;
  /** Tasks Conductor: id of the DAG node this child session executes (child nodes only). */
  taskNodeId?: string;
  /** Tasks Conductor: total DAG node count (orchestrator only) — board progress denominator that stays stable while children spawn lazily. */
  taskNodeCount?: number;
  /** Tasks Conductor: how many `kind: approval` gates of the active run are waiting on a person. */
  taskAwaitingApproval?: number;
  /** Tasks Conductor: generate-time draft orchestrator. Hidden from the board until adopted (promoted) by createTask. */
  taskDraft?: boolean;
}
