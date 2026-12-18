/**
 * Server DTO types — data shapes used by RPC handlers and SessionManager.
 *
 * These were previously in apps/electron/src/shared/types.ts.
 * Extracted here so handler code in @craft-agent/server-core can import
 * from @craft-agent/shared/protocol without reaching into the app.
 */

import type {
  Message,
  TypedError,
  ContentBadge,
  ToolDisplayMeta,
  AnnotationV1,
  ContextUsageSnapshot,
  AgentEventUsage,
  PermissionRequest as BasePermissionRequest,
} from "@craft-agent/core/types";
import type { PermissionMode } from "../agent/mode-types";
import type { ThinkingLevel } from "../agent/thinking-levels";
import type { SessionMode } from "../sessions/types";
import type {
  ConnectionModelEntry,
  CustomEndpointConfig,
} from "../config/llm-connections";
import type {
  AuthRequest as SharedAuthRequest,
  CredentialInputMode as SharedCredentialInputMode,
  CredentialAuthRequest as SharedCredentialAuthRequest,
} from "../agent/index";

// Re-export generateMessageId for handler convenience
export { generateMessageId } from "@craft-agent/core/types";

// The conversation's mode family lives with the session field that carries it;
// re-exported here so renderer code (which imports the protocol barrel) sees the
// one shared type instead of repeating the union.
export type { SessionMode } from "../sessions/types";

// ---------------------------------------------------------------------------
// Session types
// ---------------------------------------------------------------------------

/**
 * Dynamic status ID referencing workspace status config.
 * Validated at runtime via validateSessionStatus().
 * Falls back to 'todo' if status doesn't exist.
 */
export type SessionStatus = string;

export type BuiltInStatusId =
  "todo" | "in-progress" | "needs-review" | "done" | "cancelled";

/**
 * Electron-specific Session type (includes runtime state).
 * Extends core Session with messages array and processing state.
 */
export interface Session {
  id: string;
  workspaceId: string;
  workspaceName: string;
  name?: string;
  /** Preview of first user message (from JSONL header, for lazy-loaded sessions) */
  preview?: string;
  /**
   * Which stretch of this session's conversation `messages` belongs to.
   *
   * A session folder keeps one conversation live and archives the earlier ones;
   * this id names the live one (absent = the session's only conversation, which
   * is how every session behaved before `/new` existed).
   */
  conversationId?: string;
  /** When the live conversation stretch began. */
  conversationStartedAt?: number;
  lastMessageAt: number;
  messages: Message[];
  /**
   * Older messages exist that `messages` does not carry.
   *
   * Set by `sessions:getMessages` when it answers with a page instead of the
   * whole conversation (see `takeMessagePage`). The client asks for the next
   * page by passing its oldest message id back as `before`. Absent means the
   * payload is the complete history — which is what every other producer of a
   * `Session` still sends, so absence is the safe default.
   */
  messagesTruncated?: boolean;
  isProcessing: boolean;
  isFlagged?: boolean;
  /** Permission mode for this session ('safe', 'ask', 'guarded', 'allow-all') */
  permissionMode?: PermissionMode;
  /** `bot` for the assistant's own conversation; absent for ordinary ones. */
  role?: SessionRole;
  sessionStatus?: SessionStatus;
  /** Labels (additive tags, many-per-session — bare IDs or "id::value" entries) */
  labels?: string[];
  lastReadMessageId?: string;
  /**
   * Explicit unread flag - single source of truth for NEW badge.
   * Set to true when assistant message completes while user is NOT viewing.
   * Set to false when user views the session (and not processing).
   */
  hasUnread?: boolean;
  enabledSourceSlugs?: string[];
  workingDirectory?: string;
  sessionFolderPath?: string;
  sharedUrl?: string;
  sharedId?: string;
  model?: string;
  llmConnection?: string;
  /**
   * Browser profile this conversation's browser work runs in (`undefined` = its workspace's
   * default). A profile is a window: switching it moves the conversation to that profile's window.
   */
  browserProfile?: string;
  /**
   * The phone (`adb` serial) this conversation drives, or `undefined` for "the only attached one".
   * Several phones attached and none picked means the conversation has to choose before acting.
   */
  androidSerial?: string;
  thinkingLevel?: ThinkingLevel;
  /**
   * The masking switch this conversation is effectively on.
   *
   * Resolved from session override → project → workspace; absent means off. The composer's
   * model menu reads it and writes it back through `SessionCommand.setMasking`.
   */
  maskingEnabled?: boolean;
  /** True when this conversation has its own switch (the session layer decides). */
  maskingOverridden?: boolean;
  /** Which layer decided the effective switch. */
  maskingSource?: "session" | "project" | "workspace" | "default";
  /**
   * The switch this conversation would have without its own override — what "reset" returns to.
   * Sent so the menu can update immediately without waiting for a session reload.
   */
  maskingInheritedEnabled?: boolean;
  /** The layer the inherited switch comes from. */
  maskingInheritedSource?: "project" | "workspace" | "default";
  lastMessageRole?: "user" | "assistant" | "plan" | "tool" | "error";
  lastFinalMessageId?: string;
  isAsyncOperationOngoing?: boolean;
  /** @deprecated Use isAsyncOperationOngoing instead */
  isRegeneratingTitle?: boolean;
  currentStatus?: {
    message: string;
    statusType?: string;
  };
  createdAt?: number;
  messageCount?: number;
  tokenUsage?: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    contextTokens: number;
    costUsd: number;
    cacheReadTokens?: number;
    cacheCreationTokens?: number;
    /** Model's context window size in tokens (from SDK modelUsage) */
    contextWindow?: number;
    contextUsage?: ContextUsageSnapshot;
  };
  /** When true, session is hidden from session list (e.g., mini edit sessions) */
  hidden?: boolean;
  isArchived?: boolean;
  archivedAt?: number;
  supportsBranching?: boolean;
  /** Workspace-scoped project id this session is bound to (undefined = unbound) */
  projectId?: string;
  /**
   * The layer this conversation is working in (`goal` / `spec` / `plan`), or
   * undefined for an ordinary conversation. Its home is the folder of the project
   * this session belongs to, so a mode means nothing outside a project.
   * Only affects the prompt block added for this conversation, no tools.
   */
  mode?: SessionMode;
  /** Parent session id — when set, this session is a subtask of the parent (undefined = top-level task) */
  parentSessionId?: string;
  /** Kanban board column id ('todo' | 'in-progress' | 'done'); independent of sessionStatus */
  kanbanColumn?: string;
  /** Tasks Conductor: slug of the task spec this session belongs to. */
  taskSlug?: string;
  /** Tasks Conductor: id of the run that spawned this child session (child nodes only). */
  taskRunId?: string;
  /** Tasks Conductor: id of the DAG node this child session executes (child nodes only). */
  taskNodeId?: string;
  /** Tasks Conductor: total DAG node count (orchestrator only) — stable board progress denominator. */
  taskNodeCount?: number;
  /** Tasks Conductor: how many `kind: approval` gates of the active run are waiting on a person. */
  taskAwaitingApproval?: number;
  /** Tasks Conductor: generate-time draft orchestrator, hidden from the board until adopted by createTask. */
  taskDraft?: boolean;
}

/**
 * One stretch of a session's conversation, as the switcher lists it.
 *
 * The live stretch is `session.jsonl`; the rest are archived under
 * `conversations/<id>.jsonl.zst`. Only the live one accepts new messages, and only
 * the live one has an SDK session to resume — switching is how you get back to
 * another stretch's model context.
 */
export interface SessionConversation {
  id: string;
  /** When this stretch began (oldest first when rendered). */
  startedAt: number;
  messageCount: number;
  /** First user message, already truncated for display. */
  preview?: string;
  lastMessageAt?: number;
  /** True for the stretch the session is currently showing. */
  isLive: boolean;
}

/**
 * What `/reset` did, returned to the caller that asked for it.
 *
 * The broadcast (`conversation_changed`) carries the same facts for every other
 * window, but only the initiating client gets a confirmation — a toast driven by
 * a broadcast stacks once per delivery.
 */
export interface NewConversationResult {
  conversation: SessionConversation;
  previousConversationId?: string;
  /** Messages the archived stretch kept; 0 means there was nothing to archive. */
  previousMessageCount: number;
  /**
   * The summary of the archived stretch was carried into the new one (only when `withSummary`
   * was asked for). Absent means no summary was requested or there was nothing to summarize.
   */
  carriedSummary?: boolean;
}

/**
 * What a rewind did, returned to the caller that asked for it.
 *
 * The broadcast (`transcript_rewound`) carries the same facts for every other
 * window; only the initiating client gets the return value.
 */
export interface RewindResult {
  /** Messages removed from the transcript (the cut message and everything after it). */
  removedCount: number;
  /** Messages that remain. */
  messageCount: number;
  /**
   * True when the model's context was forked at the cut point.
   *
   * False means the next turn starts a new session rather than continuing the
   * provider's: see `degraded` for the two cases, and note that a cut into a
   * compaction summary is refused (`REWIND_UNAVAILABLE`) instead.
   */
  forked: boolean;
  /**
   * True when the kept transcript had no usable fork point, so the next turn is
   * re-primed from that transcript as a seed.
   *
   * Happens with no anchor sidecar (an imported or transferred conversation), a
   * different SDK lineage (the session was replaced by a retry or a model
   * switch), a pruned uuid, or no surviving assistant turn. The model sees the
   * kept conversation as text rather than as turns — lossy, but it never sees
   * what was removed. `forked: false, degraded: false` means the cut emptied the
   * transcript: there is nothing to carry forward at all.
   */
  degraded: boolean;
}

export interface CreateSessionOptions {
  name?: string;
  permissionMode?: PermissionMode;
  /**
   * Reasoning/thinking level override. When set, takes precedence over workspace
   * and global defaults. Silently ignored by the underlying SDK on non-reasoning
   * models (e.g. gpt-4o) — provider drivers don't attach the reasoning param to
   * the API request for models with `reasoning: false` in the Pi SDK catalog.
   */
  thinkingLevel?: ThinkingLevel;
  /**
   * Working directory for the session:
   * - 'user_default' or undefined: the default chain — the bound project's
   *   configured working directory when it has one, otherwise the session folder
   * - 'none': No working directory (session folder only)
   * - Absolute path string: Use this specific path
   */
  workingDirectory?: string | "user_default" | "none";
  model?: string;
  llmConnection?: string;
  systemPromptPreset?: "default" | "mini" | string;
  hidden?: boolean;
  /**
   * Refuse every tool call in this session: its agent answers in text only and never acts.
   * Used for the hidden judge session a Loop fork runs its verdict in — runtime-only, never persisted.
   */
  toolsDisabled?: boolean;
  /** Nobody answers prompts in this session (CLI runs): features that would add a prompt skip it. */
  unattended?: boolean;
  sessionStatus?: SessionStatus;
  labels?: string[];
  isFlagged?: boolean;
  enabledSourceSlugs?: string[];
  /**
   * Message ID to branch from. This is a hard context cutoff:
   * the new session must not include model context from later parent messages.
   */
  branchFromMessageId?: string;
  /** Parent session ID used together with branchFromMessageId. */
  branchFromSessionId?: string;
  /** Bind the new session to a workspace project (inherits project's workingDirectory). */
  projectId?: string;
  /**
   * The browser profile (account) this session's browser work starts in.
   *
   * Set by the parent when a session is spawned — like the working directory, it is inherited, so
   * a child works in the same account as the conversation that spawned it. Omitted means "whatever
   * the workspace defaults to".
   */
  browserProfile?: string;
  /**
   * The phone (adb serial) this conversation drives. Inherited by children for the same reason as
   * the browser profile: a subtask that fell back to "whichever phone is attached" could act on a
   * different device than its parent.
   */
  androidSerial?: string;
  /** The layer the new session is working in (its home is the owning project's folder). */
  mode?: SessionMode;
  /** Mark the new session as a subtask of this parent session (undefined = top-level task). */
  parentSessionId?: string;
  /**
   * Masking overrides inherited from a parent or a branch.
   *
   * A child must never be born looser than the session that created it: passing the parent's
   * session-level overrides here is what makes "masking on" survive `spawn_session` and fork.
   */
  masking?: import('../masking/settings.ts').MaskingSettingsInput;
  /**
   * What this conversation *is*, when it is not an ordinary one.
   *
   * `bot` is the assistant: the same workspace, the same model, the same sources and memory as any
   * other conversation there. It is a role rather than a place on purpose: a second workspace for
   * the assistant would mean a second copy of every setting, which is exactly what goes wrong
   * quietly.
   */
  role?: SessionRole;
  /** Tasks Conductor: slug of the task spec this session belongs to (orchestrator + child nodes). */
  taskSlug?: string;
  /** Tasks Conductor: id of the run that spawned this child session (child nodes only). */
  taskRunId?: string;
  /** Tasks Conductor: id of the DAG node this child session executes (child nodes only). */
  taskNodeId?: string;
  /** Tasks Conductor: mark the orchestrator as a generate-time draft (hidden until adopted by createTask). */
  taskDraft?: boolean;
  /**
   * Apply the reserved "Task" label (valueType 'number') after creation. Top-level sessions
   * allocate the next task number; sessions with a `parentSessionId` inherit the parent's
   * number (labeling a plain-chat parent in the same pass). Task flows opt in; plain chats don't.
   */
  applyTaskLabel?: boolean;
}

/**
 * What a conversation is for.
 *
 * Absent means an ordinary conversation. `bot` is the one that can reach other workspaces.
 */
export type SessionRole = "bot";

export interface RemoteSessionTransferPayload {
  sourceSessionId: string;
  name?: string;
  sessionStatus?: SessionStatus;
  labels?: string[];
  permissionMode?: PermissionMode;
  summary: string;
}

export interface ImportRemoteSessionTransferResult {
  sessionId: string;
}

// ---------------------------------------------------------------------------
// Tasks (Conductor) DTOs — wire contract for the tasks:* channels.
// ---------------------------------------------------------------------------

export interface TaskValidationIssueDto {
  /** Dotted path into the spec, e.g. "nodes.design.depends_on". */
  path: string;
  message: string;
  severity: "error" | "warning";
  suggestion?: string;
}

export interface TaskValidationResultDto {
  valid: boolean;
  errors: TaskValidationIssueDto[];
  warnings: TaskValidationIssueDto[];
  /** Pre-flight estimate: total nodes and how many sessions a run would spawn. */
  estimate?: { nodeCount: number; sessionNodeCount: number };
}

export interface TaskCreateRequest {
  /** task.yaml source text (authoritative). */
  yaml: string;
  /**
   * When this YAML was authored by a `tasks:generate` orchestrator, the id of that hidden
   * draft session. tasks:create promotes it in place (clears taskDraft, binds taskSlug)
   * instead of minting a second top-level session — preventing duplicate board tiles (#bug1).
   * Only honored when the draft is still unadopted and its slug matches; otherwise ignored.
   */
  orchestratorSessionId?: string;
  /**
   * Edit-mode bind: the id of an existing, board-visible session (e.g. a quick-add tile) that the
   * user is saving this spec onto. tasks:create calls `bindExistingSessionToTask` and HARD-ERRORS
   * if the bind fails — it must never fall through to minting a fresh orchestrator (that would
   * leave a duplicate tile). Distinct from `orchestratorSessionId`, which adopts a hidden draft.
   */
  attachToExistingSession?: string;
  /**
   * Optional absolute path to the plan file this task is being created from — the same path
   * `tasks:generate` was handed via `TaskGenerateRequest.planPath`. When present, the handler
   * records it as the spec's `from` (the task's origin), stored portable on write like
   * `ProjectConfig.workingDirectory`. Absent → no `from` is written. Sent verbatim; no validation.
   */
  planPath?: string;
}

export interface TaskCreateResult {
  /** Empty string when validation failed — inspect `validation`. */
  slug: string;
  /** The persistent parent/orchestrator session (author + final verifier). */
  orchestratorSessionId: string;
  validation: TaskValidationResultDto;
  /**
   * Resolved id of the reserved "Task" label applied to the orchestrator. May differ from the
   * literal 'task' (a user-owned label with that name forces a fresh slug like 'task-2'), so
   * navigation/filtering MUST use this id. Undefined when label application failed (fail-soft).
   */
  taskLabelId?: string;
}

export interface TaskGenerateRequest {
  /** Natural-language goal the orchestrator turns into a task.yaml DAG. */
  goal: string;
  /**
   * Optional absolute path to a plan file (`*.plan.md`) the orchestrator must turn into the DAG
   * instead of re-inventing a decomposition. Sent as an absolute path — a project's file paths are
   * absolute (`FolderFile.path`). The handler reads the file and hands its text to the generator;
   * it does NOT gate on the suffix, so any file the person points at is read.
   */
  planPath?: string;
  /** Optional working title for the task / orchestrator session. */
  title?: string;
  /** Optional model for the orchestrator session (defaults to the session default). */
  model?: string;
  /** Optional working directory for the orchestrator session (defaults to the project's working
   *  directory, else the orchestrator's own session folder). */
  cwd?: string;
  /** Project to bind the draft orchestrator to, so it authors against the project's `<project_context>`. */
  projectId?: string;
  /**
   * LLM connection slug that serves `model`. Required for non-default (e.g. pi/*) models — without it
   * the authoring turn can't resolve a backend and completes instantly with no output (invalid spec).
   */
  llmConnection?: string;
  /** Task-level source slugs the draft orchestrator may author against (omitted → workspace default). */
  enabledSourceSlugs?: string[];
  /** Permission mode for the draft orchestrator, so its authoring turn matches the task's chosen
   *  autonomy from the start instead of running at the workspace default until adoption. */
  permissionMode?: PermissionMode;
}

/**
 * Synchronous ack for `tasks:generate`. The orchestrator session is created immediately
 * (cheap) and returned right away; the authored spec arrives later via the `tasks:generated`
 * push event. This keeps the RPC well under the uniform client timeout even when authoring
 * takes longer than the request budget.
 */
export interface TaskGenerateAck {
  /** The persistent orchestrator session, reachable immediately so its work is never lost. */
  orchestratorSessionId: string;
}

export interface TaskGenerateResult {
  /** The persistent orchestrator session that authored the spec (also handles revisions). */
  orchestratorSessionId: string;
  /** Slug of the authored spec; empty when generation produced an invalid spec. */
  slug: string;
  /** Parsed TaskSpec when valid (consumers cast to TaskSpec from @craft-agent/shared/tasks). */
  spec?: unknown;
  /** The raw task.yaml the orchestrator produced — shown and editable in the editor. */
  yaml: string;
  validation: TaskValidationResultDto;
  /** Set when generation failed before producing a spec (e.g. orchestrator turn errored/timed out). */
  error?: string;
}

export interface TaskRunRequest {
  slug: string;
  runId?: string;
  orchestratorSessionId?: string;
  params?: Record<string, unknown>;
}

export interface TaskNodeRunStateDto {
  id: string;
  /** pending | running | done | failed | cancelled | skipped */
  state: string;
  sessionId?: string;
  attempt: number;
}

export interface TaskRunSnapshotDto {
  slug: string;
  runId: string;
  taskId: string;
  /** running | paused | verifying | stopped | completed | failed */
  status: string;
  orchestratorSessionId?: string;
  nodes: TaskNodeRunStateDto[];
  /** Sum of each child's (input + output) tokens observed at completion. */
  tokensUsed: number;
}

export interface TaskGetResult {
  slug: string;
  validation: TaskValidationResultDto;
  /** The parsed TaskSpec (from @craft-agent/shared/tasks) when valid; consumers cast. */
  spec?: unknown;
  /** Active run snapshot when a runId was supplied and known; otherwise null. */
  run?: TaskRunSnapshotDto | null;
}

/** One subtask's outcome in a completed/persisted run, for the editor's Results tab. */
export interface TaskResultNodeDto {
  id: string;
  title: string;
  /** pending | running | awaiting-approval | done | failed | cancelled | skipped */
  state: string;
  /** The child session that ran this node, recovered from the run log (drill-in link). */
  sessionId?: string;
  /** The node's recorded final output text (from nodes/<id>.json), when present. */
  output?: string;
  /** The node's declared structured fields (its `outputs:`), as filed at completion. These are
   *  what a downstream `${nodes.<id>.output.<field>}` — or a `when:` condition — reads. */
  params?: Record<string, unknown>;
  /** For a gate node (`kind: approval`) when it is the question put to the person — i.e. what is
   *  being approved. Present whenever `state` is `awaiting-approval`. */
  approvalPrompt?: string;
}

/** One verifier verdict as shown in the Results view. */
export interface TaskVerdictDto {
  result: "pass" | "fail" | "unparsed";
  reason?: string;
  nodes?: string[];
  /**
   * `decision` when the verdict was read out of a reply without a VERDICT line by the decision
   * model (opt-in layer); absent for a parsed VERDICT line. The UI marks inferred verdicts.
   */
  via?: "parsed" | "decision";
  /** Decision-model verdicts only: confidence of the winning option (0..1). */
  confidence?: number;
}

/**
 * Storage-backed read of a task run's outcome — verdict + per-node final output, recovered from
 * the persisted run artifacts (run-log.jsonl, nodes/<id>.json, per-run spec.json snapshot). Unlike
 * `TaskRunSnapshotDto` this survives restart and does not require an active in-memory run.
 */
export interface TaskResultsDto {
  slug: string;
  /** The run inspected; null when the task has never been run. */
  runId: string | null;
  /** All run ids for this task (newest last), for a run picker. */
  runIds: string[];
  /** The most recent verdict (kept for back-compat with single-verdict consumers). */
  verdict?: TaskVerdictDto;
  /** Every verdict in order (a FAIL→repair loop produces several), for the Results history view. */
  verdicts?: TaskVerdictDto[];
  /** Repair-loop accounting: attempts consumed (= count of FAIL verdicts) and the resolved cap. */
  repair?: { used: number; max: number };
  /** Terminal run status recovered from the run-log (completed | failed | stopped | …). */
  runStatus?: string;
  /** The run's acceptance criteria (from the per-run spec snapshot), shown above the verdict. */
  acceptanceCriteria?: string;
  nodes: TaskResultNodeDto[];
}

export interface PermissionModeState {
  permissionMode: PermissionMode;
  previousPermissionMode?: PermissionMode;
  transitionDisplay?: string;
  modeVersion: number;
  changedAt: string;
  changedBy: "user" | "system" | "restore" | "automation" | "unknown";
}

// ---------------------------------------------------------------------------
// Session events (main → renderer)
// ---------------------------------------------------------------------------

// turnId: Correlation ID from the API's message.id, groups all events in an assistant turn
export type SessionEvent =
  | { type: "text_discard"; sessionId: string; turnId: string }
  | { type: "retry"; sessionId: string; phase: "backoff"; message: string }
  | { type: "retry"; sessionId: string; phase: "active" | "end" }
  | { type: "text_delta"; sessionId: string; delta: string; turnId?: string }
  | {
      type: "text_complete";
      sessionId: string;
      text: string;
      isIntermediate?: boolean;
      turnId?: string;
      parentToolUseId?: string;
      timestamp?: number;
      messageId?: string;
    }
  | {
      type: "thinking_complete";
      sessionId: string;
      text: string;
      turnId?: string;
      parentToolUseId?: string;
      timestamp?: number;
      messageId?: string;
    }
  | {
      type: "tool_start";
      sessionId: string;
      toolName: string;
      toolUseId: string;
      toolInput: Record<string, unknown>;
      toolIntent?: string;
      toolDisplayName?: string;
      toolDisplayMeta?: ToolDisplayMeta;
      turnId?: string;
      parentToolUseId?: string;
      timestamp?: number;
    }
  | {
      type: "tool_result";
      sessionId: string;
      toolUseId: string;
      toolName: string;
      result: string;
      turnId?: string;
      parentToolUseId?: string;
      isError?: boolean;
      timestamp?: number;
    }
  | { type: "error"; sessionId: string; error: string; timestamp?: number }
  | {
      type: "typed_error";
      sessionId: string;
      error: TypedError;
      timestamp?: number;
    }
  | {
      type: "complete";
      sessionId: string;
      tokenUsage?: Session["tokenUsage"];
      /**
       * This turn's own usage, when it produced a new final assistant message.
       * Session `tokenUsage` above is cumulative; this is what the turn cost.
       */
      usage?: AgentEventUsage;
      hasUnread?: boolean;
      backgroundTasksAlive?: boolean;
      /**
       * The turn's authoritative final assistant text, set only when this turn
       * produced a new final message. The renderer falls back to it when the
       * `text_complete` that carries the same text never arrived (a dropped
       * event, or a reconnect replay that no longer covers it), so a completed
       * turn can never settle on the partial text its deltas stopped at.
       */
      finalText?: string;
    }
  | {
      type: "interrupted";
      sessionId: string;
      message?: Message;
      queuedMessages?: string[];
    }
  | {
      type: "status";
      sessionId: string;
      message: string;
      statusType?: "compacting";
    }
  | {
      type: "info";
      sessionId: string;
      message: string;
      statusType?: "compaction_complete";
      level?: "info" | "warning" | "error" | "success";
      timestamp?: number;
    }
  | { type: "title_generated"; sessionId: string; title: string }
  | { type: "title_regenerating"; sessionId: string; isRegenerating: boolean }
  | { type: "async_operation"; sessionId: string; isOngoing: boolean }
  | {
      type: "working_directory_changed";
      sessionId: string;
      workingDirectory: string;
    }
  | {
      type: "permission_request";
      sessionId: string;
      request: PermissionRequest;
    }
  | {
      type: "credential_request";
      sessionId: string;
      request: CredentialRequest;
    }
  | {
      type: "permission_mode_changed";
      sessionId: string;
      permissionMode: PermissionMode;
      previousPermissionMode?: PermissionMode;
      transitionDisplay?: string;
      modeVersion?: number;
      changedAt?: string;
      changedBy?: PermissionModeState["changedBy"];
    }
  | { type: "plan_submitted"; sessionId: string; message: Message }
  | { type: "sources_changed"; sessionId: string; enabledSourceSlugs: string[] }
  | { type: "labels_changed"; sessionId: string; labels: string[] }
  | { type: "project_id_changed"; sessionId: string; projectId: string | null }
  | { type: "mode_changed"; sessionId: string; mode: SessionMode | null }
  | {
      type: "connection_changed";
      sessionId: string;
      connectionSlug: string;
      supportsBranching?: boolean;
    }
  | {
      type: "browser_profile_changed";
      sessionId: string;
      profileId: string | null;
    }
  | { type: "android_serial_changed"; sessionId: string; serial: string | null }
  | {
      type: "task_backgrounded";
      sessionId: string;
      toolUseId: string;
      taskId: string;
      intent?: string;
      turnId?: string;
      kind?: "workflow" | "task";
      workflowId?: string;
    }
  | {
      type: "shell_backgrounded";
      sessionId: string;
      toolUseId: string;
      shellId: string;
      intent?: string;
      command?: string;
      turnId?: string;
    }
  | {
      type: "task_progress";
      sessionId: string;
      toolUseId: string;
      elapsedSeconds: number;
      turnId?: string;
    }
  | {
      type: "task_completed";
      sessionId: string;
      taskId: string;
      status: "completed" | "failed" | "stopped";
      outputFile?: string;
      summary?: string;
      turnId?: string;
      toolUseId?: string;
      launchedHere?: boolean;
    }
  | {
      type: "workflow_agent_completed";
      sessionId: string;
      workflowId: string;
      agentId: string;
      turnId?: string;
    }
  | { type: "shell_killed"; sessionId: string; shellId: string }
  | {
      type: "user_message";
      sessionId: string;
      message: Message;
      status: "accepted" | "queued" | "processing";
      optimisticMessageId?: string;
    }
  | {
      type: "queued_message_cancelled";
      sessionId: string;
      messageId: string;
      optimisticMessageId?: string;
    }
  | {
      type: "queued_messages_state";
      sessionId: string;
      /** The authoritative queue, first to send first. Each entry names the
       *  persisted id and, when the renderer owns an optimistic bubble, that id
       *  too. A message absent from this list is not queued. */
      order: Array<{ messageId: string; optimisticMessageId?: string }>;
    }
  | { type: "session_flagged"; sessionId: string }
  | { type: "session_unflagged"; sessionId: string }
  | { type: "session_archived"; sessionId: string }
  | { type: "session_unarchived"; sessionId: string }
  | { type: "name_changed"; sessionId: string; name?: string }
  | { type: "session_model_changed"; sessionId: string; model: string | null }
  | {
      type: "session_status_changed";
      sessionId: string;
      sessionStatus: SessionStatus;
    }
  | {
      type: "session_metadata_changed";
      sessionId: string;
      changes: Partial<
        Pick<
          Session,
          | "taskNodeCount"
          | "taskAwaitingApproval"
          | "kanbanColumn"
          | "taskDraft"
          | "taskSlug"
          | "projectId"
          | "mode"
          | "hidden"
        >
      >;
    }
  | { type: "session_deleted"; sessionId: string }
  | { type: "session_created"; sessionId: string }
  | {
      /**
       * The transcript was cut short (see `SessionCommand.rewindTo`): `messages` must be
       * replaced wholesale, not appended to or patched.
       */
      type: "transcript_rewound";
      sessionId: string;
      /** The message the cut landed on — it and everything after it are gone. */
      fromMessageId: string;
      removedCount: number;
      messageCount: number;
      /** True when the model's context was forked at the cut point. */
      forked: boolean;
      /** True when the next turn is re-primed from the kept transcript (no fork point existed). */
      degraded: boolean;
    }
  | {
      type: "conversation_changed";
      sessionId: string;
      /** The stretch now live; `messages` must be replaced wholesale, not appended to. */
      conversationId: string;
      startedAt: number;
      /** The stretch that was live a moment ago (for "switch back" affordances). */
      previousConversationId?: string;
      previousMessageCount?: number;
      /** True when the change started an empty conversation rather than restoring an old one. */
      startedFresh?: boolean;
    }
  | { type: "session_shared"; sessionId: string; sharedUrl: string }
  | { type: "session_unshared"; sessionId: string }
  | {
      type: "auth_request";
      sessionId: string;
      message: Message;
      request: SharedAuthRequest;
    }
  | {
      type: "auth_completed";
      sessionId: string;
      requestId: string;
      success: boolean;
      cancelled?: boolean;
      error?: string;
    }
  | {
      type: "source_activated";
      sessionId: string;
      sourceSlug: string;
      originalMessage: string;
    }
  | {
      type: "usage_update";
      sessionId: string;
      tokenUsage: Pick<
        NonNullable<Session["tokenUsage"]>,
        "inputTokens" | "contextWindow" | "contextUsage"
      >;
    }
  | {
      type: "message_annotations_updated";
      sessionId: string;
      messageId: string;
      annotations: AnnotationV1[];
    }
  | { type: "working_directory_error"; sessionId: string; error: string };

export interface SendMessageOptions {
  skillSlugs?: string[];
  /** The message this one answers, when the person picked one. Stored, rendered, not injected. */
  replyTo?: import("@craft-agent/core/types").MessageReply;
  badges?: ContentBadge[];
  optimisticMessageId?: string;
  /**
   * When true, the message drives a turn (reaches the model) but is marked
   * `hidden` on the persisted `Message` so it never renders as a transcript
   * bubble. Used for system-generated nudges (e.g. WS2 background-task-completion
   * surfacing) that should wake the agent without looking user-authored.
   */
  hidden?: boolean;
  /**
   * Who produced this message. Omitted means `user` — a person at the composer.
   *
   * Set it whenever the text did not come from the keyboard in front of this conversation, because
   * the renderer uses it to decide two things a person would notice: whether the text belongs in
   * their draft tray, and whether it may be edited into their own words.
   */
  origin?: "user" | "agent" | "system";
  /** `origin: 'agent'`: the conversation that sent it. */
  fromSessionId?: string;
  fromSessionName?: string;
  /**
   * How a send that arrives while a turn is running is delivered. Omitted means
   * `'queue'`: it waits for the current turn to end (a person at the composer).
   * `'steer'` asks to insert the text into the running turn silently; it is
   * honored only for text-only payloads on a backend that can take a steer right
   * now, and otherwise queues as usual. Non-composer callers (another session, a
   * system notice) opt in; the queue itself never steers.
   */
  midStreamDelivery?: "queue" | "steer";
}

// ---------------------------------------------------------------------------
// Session commands (consolidated operations)
// ---------------------------------------------------------------------------

export type SessionCommand =
  | { type: "flag" }
  | { type: "unflag" }
  | { type: "archive" }
  | { type: "unarchive" }
  | { type: "rename"; name: string }
  | { type: "setSessionStatus"; state: SessionStatus }
  | { type: "markRead" }
  | { type: "markUnread" }
  | { type: "setActiveViewing"; workspaceId: string }
  | { type: "setPermissionMode"; mode: PermissionMode }
  | { type: "setThinkingLevel"; level: ThinkingLevel }
  /** Turn masking on/off for this conversation (persisted as its own override). */
  | { type: "setMasking"; enabled: boolean | null }
  | { type: "updateWorkingDirectory"; dir: string }
  | { type: "setSources"; sourceSlugs: string[] }
  | { type: "setLabels"; labels: string[] }
  | { type: "setProjectId"; projectId: string | null }
  | { type: "setMode"; mode: SessionMode | null }
  | { type: "setKanbanColumn"; column: string | null }
  | { type: "showInFinder" }
  | { type: "copyPath" }
  | { type: "shareToViewer" }
  | { type: "updateShare" }
  | { type: "revokeShare" }
  | { type: "refreshTitle" }
  | { type: "setConnection"; connectionSlug: string }
  | { type: "setBrowserProfile"; profileId: string | null }
  /** Choose (or clear, with `null`) the phone this conversation drives. */
  | { type: "setAndroidSerial"; serial: string | null }
  | {
      type: "setPendingPlanExecution";
      planPath: string;
      draftInputSnapshot?: string;
    }
  | { type: "markCompactionComplete" }
  | { type: "markPendingPlanExecutionDispatched" }
  | { type: "clearPendingPlanExecution" }
  | { type: "addAnnotation"; messageId: string; annotation: AnnotationV1 }
  | { type: "removeAnnotation"; messageId: string; annotationId: string }
  | {
      type: "updateAnnotation";
      messageId: string;
      annotationId: string;
      patch: Partial<AnnotationV1>;
    }
  /** Move a queued message to a new position (0-based, after removal). */
  | { type: "reorderQueuedMessage"; messageId: string; toIndex: number }
  /**
   * Cut the transcript back to just before `messageId` (that message and everything
   * after it are removed), reaching the provider's SDK session as well.
   * Rejects while a turn is running.
   */
  | { type: "rewindTo"; messageId: string }
  /**
   * Re-run the last question of this conversation with the same text and
   * attachments; the old turn is replaced rather than doubled.
   * Rejects while a turn is running.
   */
  | { type: "regenerateLastTurn" }
  /**
   * Replace a question with edited text and run it again: the question and
   * everything that answered it are removed, then the new text is sent.
   * Rejects while a turn is running, and when the message is not a question.
   */
  | { type: "editAndResend"; messageId: string; content: string }
  /**
   * Remove a message and everything after it (a transcript is linear, so the tail
   * has nothing to attach to). Nothing is sent afterwards.
   * Rejects while a turn is running.
   */
  | { type: "deleteMessage"; messageId: string };

export interface NewChatActionParams {
  input?: string;
  name?: string;
}

// ---------------------------------------------------------------------------
// Permission / credential types
// ---------------------------------------------------------------------------

export type { BasePermissionRequest };

/**
 * Permission request with session context (for multi-session Electron app)
 */
export interface PermissionRequest extends BasePermissionRequest {
  sessionId: string;
}

export interface PermissionResponseOptions {
  rememberForMinutes?: number;
}

// Re-export for handler convenience
export type { SharedCredentialInputMode as CredentialInputMode };
export type CredentialRequest = SharedCredentialAuthRequest;
export type { SharedAuthRequest as AuthRequest };

export interface CredentialResponse {
  type: "credential";
  value?: string;
  username?: string;
  password?: string;
  headers?: Record<string, string>;
  cancelled: boolean;
}

// ---------------------------------------------------------------------------
// Directory browsing types (remote mode)
// ---------------------------------------------------------------------------

/** Server-side directory listing result (for remote directory browsing). */
export interface DirectoryListingResult {
  /** Normalized absolute path of the listed directory (after resolve(), not symlink-resolved). */
  currentPath: string;
  /** Parent directory path, or null if at root. */
  parentPath: string | null;
  /** Pre-split breadcrumb segments for display (computed server-side). */
  breadcrumbs: Array<{ name: string; path: string }>;
  /** Server platform info. */
  platform: "win32" | "darwin" | "linux";
  /** Whether the server truncated the directory list for safety/performance. */
  truncated: boolean;
  /** Total number of matching entries before truncation. */
  totalEntries: number;
  /** Child entries. Files are only listed when the caller asked for them. */
  entries: Array<{
    name: string;
    path: string;
    isSymlink: boolean;
    isDirectory: boolean;
    /** Last modification time of a file (ms since epoch); absent for directories or when unreadable. */
    mtimeMs?: number;
  }>;
}

// ---------------------------------------------------------------------------
// File types
// ---------------------------------------------------------------------------

export interface FileAttachment {
  type: "image" | "text" | "pdf" | "office" | "audio" | "unknown";
  path: string;
  name: string;
  mimeType: string;
  base64?: string;
  text?: string;
  size: number;
  thumbnailBase64?: string;
  /** Path where the file is stored in the session attachments folder (set by the Electron app). */
  storedPath?: string;
  /** Path to a converted markdown version (for office files). */
  markdownPath?: string;
  /**
   * `path` names a file on the hub's filesystem, not this machine's.
   *
   * A remote window can attach a file that already sits on the server: its bytes are read
   * from the hub, so `path` is meaningless to the local machine. Draft persistence keys off
   * this flag, otherwise a later hydrate would read a same-named local file.
   */
  fromServer?: boolean;
}

export interface SessionFile {
  name: string;
  path: string;
  type: "file" | "directory";
  size?: number;
  children?: SessionFile[];
}

export interface FileSearchResult {
  name: string;
  path: string;
  type: "file" | "directory";
  relativePath: string;
}

// ---------------------------------------------------------------------------
// LLM connection types
// ---------------------------------------------------------------------------

/**
 * Resolved Anthropic OAuth identity (issue #838), captured from the
 * token-exchange response. Shape mirrors `ClaudeOAuthIdentity` in
 * `auth/claude-oauth.ts`; kept in the protocol layer so DTOs stay decoupled
 * from the auth module. All fields optional and fail-soft.
 */
export interface ClaudeOAuthIdentityDto {
  account?: { uuid?: string; emailAddress?: string };
  organization?: { uuid?: string; name?: string };
}

export interface LlmConnectionSetup {
  slug: string;
  credential?: string;
  baseUrl?: string | null;
  defaultModel?: string | null;
  /** Explicit small/fast model (title generation, summarization, mini agents). Absent = not picked, `null` = cleared. */
  fastModel?: string | null;
  /** Explicit vision model for `call_llm`. Absent = not picked, `null` = cleared. */
  visionModel?: string | null;
  /** Model ids, or ids with per-model parameters for custom endpoints. */
  models?: ConnectionModelEntry[] | null;
  piAuthProvider?: string;
  modelSelectionMode?: "automaticallySyncedFromProvider" | "userDefined3Tier";
  /** When true, reject setup if the connection doesn't already exist (reauth guard). */
  updateOnly?: boolean;
  /** Custom endpoint protocol for arbitrary OpenAI/Anthropic-compatible APIs */
  customEndpoint?: CustomEndpointConfig;
  /** IAM credentials for Pi+Bedrock (piAuthProvider='amazon-bedrock') connections */
  iamCredentials?: {
    accessKeyId: string;
    secretAccessKey: string;
    sessionToken?: string;
  };
  /** AWS region for Pi+Bedrock connections */
  awsRegion?: string;
  /** Bedrock authentication method — determines auth type for Pi+Bedrock connections */
  bedrockAuthMethod?: "iam_credentials" | "environment";
  /**
   * Resolved Anthropic OAuth identity (issue #838), threaded through setup so it
   * persists for both new and re-auth connections. Optional and fail-soft.
   */
  oauthIdentity?: ClaudeOAuthIdentityDto;
}

export interface TestLlmConnectionParams {
  provider: "anthropic" | "pi";
  apiKey: string;
  /**
   * Slug of the connection being edited. Lets the server resolve the masked
   * GET_API_KEY placeholder back to the stored credential for the test.
   */
  connectionSlug?: string;
  baseUrl?: string;
  model?: string;
  piAuthProvider?: string;
  /** Optional custom endpoint protocol hint so setup tests mirror runtime routing */
  customEndpoint?: CustomEndpointConfig;
}

export interface TestLlmConnectionResult {
  success: boolean;
  error?: string;
}

// ---------------------------------------------------------------------------
// Source / skill types
// ---------------------------------------------------------------------------

export interface SkillFile {
  name: string;
  type: "file" | "directory";
  size?: number;
  children?: SkillFile[];
}

export interface OAuthResult {
  success: boolean;
  error?: string;
}

export interface McpValidationResult {
  success: boolean;
  error?: string;
  tools?: string[];
}

export interface McpToolWithPermission {
  name: string;
  description?: string;
  allowed: boolean;
}

export interface McpToolsResult {
  success: boolean;
  error?: string;
  tools?: McpToolWithPermission[];
}

// ---------------------------------------------------------------------------
// Search types
// ---------------------------------------------------------------------------

export interface SessionSearchMatch {
  sessionId: string;
  lineNumber: number;
  snippet: string;
}

export interface SessionSearchResult {
  sessionId: string;
  matchCount: number;
  matches: SessionSearchMatch[];
}

// ---------------------------------------------------------------------------
// Session result types
// ---------------------------------------------------------------------------

export interface UnreadSummary {
  totalUnreadSessions: number;
  byWorkspace: Record<string, number>;
  hasUnreadByWorkspace: Record<string, boolean>;
}

export interface ShareResult {
  success: boolean;
  url?: string;
  error?: string;
}

export interface RefreshTitleResult {
  success: boolean;
  title?: string;
  error?: string;
}

// ---------------------------------------------------------------------------
// Plan types
// ---------------------------------------------------------------------------

export interface PlanStep {
  id: string;
  description: string;
  tools?: string[];
  status?: "pending" | "in_progress" | "completed" | "failed" | "skipped";
}

export interface Plan {
  id: string;
  title: string;
  summary?: string;
  steps: PlanStep[];
  questions?: string[];
  state?:
    "creating" | "refining" | "ready" | "executing" | "completed" | "cancelled";
  createdAt?: number;
  updatedAt?: number;
}

// ---------------------------------------------------------------------------
// System types
// ---------------------------------------------------------------------------

export interface GitBashStatus {
  found: boolean;
  path: string | null;
  platform: "win32" | "darwin" | "linux";
}

export interface UpdateInfo {
  available: boolean;
  currentVersion: string;
  latestVersion: string | null;
  downloadState: "idle" | "downloading" | "ready" | "installing" | "error";
  downloadProgress: number;
  error?: string;
}

// ---------------------------------------------------------------------------
// Workspace types
// ---------------------------------------------------------------------------

export interface WorkspaceSettings {
  name?: string;
  model?: string;
  permissionMode?: PermissionMode;
  cyclablePermissionModes?: PermissionMode[];
  thinkingLevel?: ThinkingLevel;
  localMcpEnabled?: boolean;
  defaultLlmConnection?: string;
  /**
   * Browser profile this workspace's browser work runs in by default (`undefined` = the built-in
   * `default`). A conversation can override it; switching moves it to that profile's window.
   */
  browserProfile?: string;
  enabledSourceSlugs?: string[];
  /**
   * Masking defaults for new sessions (see `masking/settings.ts`). Validated on write, so
   * whatever a panel sends comes back normalized.
   */
  masking?: import('../masking/settings.ts').MaskingSettingsInput;
}

// ---------------------------------------------------------------------------
// Auth result types
// ---------------------------------------------------------------------------

export interface ClaudeOAuthResult {
  success: boolean;
  token?: string;
  error?: string;
  /**
   * Resolved Anthropic identity (issue #838), forwarded to the renderer so it
   * can thread it into the SETUP payload (which is what persists it). Present
   * only when the token-exchange response carried identity.
   */
  identity?: ClaudeOAuthIdentityDto;
}

// ---------------------------------------------------------------------------
// Automation types
// ---------------------------------------------------------------------------

export type TestAutomationAction =
  | {
      type: "prompt";
      prompt: string;
      llmConnection?: string;
      model?: string;
      thinkingLevel?: ThinkingLevel;
    }
  | {
      type: "webhook";
      url: string;
      method?: string;
      headers?: Record<string, string>;
      bodyFormat?: "json" | "form" | "raw";
      body?: unknown;
      captureResponse?: boolean;
      auth?:
        | { type: "basic"; username: string; password: string }
        | { type: "bearer"; token: string };
    }
  | {
      type: "script";
      script: string;
      args?: string[];
      runtime?: "python3";
      timeoutMs?: number;
      page?: string;
    };

export interface TestAutomationPayload {
  workspaceId: string;
  automationId?: string;
  automationName?: string;
  actions: TestAutomationAction[];
  permissionMode?: PermissionMode;
  labels?: string[];
  /** Forwarded from the matcher; routes test-run sessions into a Telegram topic when paired. */
  telegramTopic?: string;
}

export type TestAutomationActionResult =
  | {
      type: "prompt";
      success: boolean;
      stderr?: string;
      sessionId?: string;
      duration: number;
    }
  | {
      type: "webhook";
      success: boolean;
      url: string;
      statusCode: number;
      error?: string;
      duration: number;
    }
  | {
      type: "script";
      success: boolean;
      script: string;
      exitCode: number | null;
      stdout?: string;
      error?: string;
      duration: number;
    };

export interface TestAutomationResult {
  actions: TestAutomationActionResult[];
}

// ---------------------------------------------------------------------------
// Window types
// ---------------------------------------------------------------------------

export type WindowCloseRequestSource =
  "keyboard-shortcut" | "window-button" | "unknown";

export interface WindowCloseRequest {
  source: WindowCloseRequestSource;
}

// ---------------------------------------------------------------------------
// Browser / navigation types (data shapes used by BroadcastEventMap)
// ---------------------------------------------------------------------------

/**
 * Element picked by the browser's element picker (`browser_tool pick`).
 *
 * Shared across the picker (BrowserCDP), the browser-pane capability wire
 * protocol, and the `browser_tool pick` command — defined once here so the
 * shape cannot drift between the three.
 */
export interface PickedElement {
  /** Stable selector: `data-testid` > `id` > `:nth-of-type` path. */
  selector: string;
  /** Lowercase tag name. */
  tag: string;
  /** Trimmed text content, truncated to 200 chars. */
  text: string;
  /** Viewport-relative bounding box. */
  rect: { x: number; y: number; width: number; height: number };
  /**
   * What the person asked for by the way they picked it.
   *
   * The picker can show one button under the selection — "add to conversation" —
   * and which button was used is a fact about the gesture, not about the element.
   * It rides along on the element so it travels the existing paths (toolbar
   * action, agent command) instead of needing a second result channel: an element
   * picked that way is still an element, one that was picked *for* something.
   */
  intent?: "add-to-conversation";
}

/**
 * Where a picked element came from: the tab it was picked on.
 *
 * The picker belongs to the **window**, and stays armed while the user moves
 * between its tabs — any tab's elements can be picked, and the same gesture on
 * two tabs means two different places to change. So the tab it happened on
 * travels with the element, and the chip and the agent read it from there.
 *
 * The address and title of that tab, which is why both are produced by one
 * function in the pane manager.
 */
export interface PickedElementOrigin {
  /**
   * The id of that tab — what `--tab <id>` names it by, so the conversation can act on the tab
   * the person pointed at rather than the one it happens to be working from.
   */
  tabId: string;
  /** The address the tab was on when the element was picked. */
  url: string;
  /** That tab's title. */
  title: string;
}

/**
 * An action the browser panel's toolbar forwards to the main window.
 *
 * The panel has no workspace context of its own (it is a separate
 * render process), so it reports *what the user did* and lets the main window —
 * which owns the binding — decide what it means.
 */
export type BrowserToolbarAction =
  | {
      kind: "picked";
      instanceId: string;
      /** Null when the user pressed Escape or the pick timed out. */
      element: PickedElement | null;
    }
  /**
   * The person used the bar under the highlight: the element goes into a
   * conversation.
   *
   * Separate from `picked` because the two do different things with the same
   * element — one hands it to the edit flow, the other writes a draft into a
   * conversation.
   *
   * `origin` is the tab inside the window this pick came from: with the picker
   * resident across the window's tabs, the element alone does not say where it
   * was picked, and that is the part the conversation needs to act on it.
   */
  | {
      kind: "add-to-conversation";
      instanceId: string;
      element: PickedElement;
      origin: PickedElementOrigin;
    }
  | { kind: "pick-failed"; instanceId: string; message: string };

/**
 * The **work a tab is part of** — whose tab it is.
 *
 * The subject is the *work*, not the conversation doing it: a conversation is an
 * executor, and executors change while the work stays the same. A DAG node re-run
 * after a FAIL verdict (Conductor's repair loop) is a **new child session** for the
 * **same node**, and it has to inherit the tab its predecessor was working in — with
 * a session id as the subject, that tab would be an orphan the moment the first
 * session stopped, unreachable to the one that replaced it.
 *
 * Two kinds, and the difference is what the tab is a tab *of*:
 *
 * - `session` — a conversation's own work. The tab it opened, and the tabs opened
 *   from them (inheritance), are its task.
 * - `task` — a piece of a Tasks DAG: the whole task (`nodeId: null`, the
 *   orchestrator's own tabs), or one node of it. `taskSlug` + `runId` + `nodeId` are
 *   the node's identity and survive re-runs; `sessionId` is only **who opened it**,
 *   recorded so a person can be told which conversation's tab it was.
 *
 * Every variant carries `sessionId`, because a tab is always opened *by* a
 * conversation — that is the provenance, and the actor identity a command is checked
 * against. It is not part of "the same work": two sessions on the same node are the
 * same work, and two sessions on different nodes of one task are not.
 */
export type TabBelongsTo =
  | { kind: "session"; sessionId: string }
  | {
      kind: "task";
      /** The task's slug (`task.yaml`) — the same one every node of it carries. */
      taskSlug: string;
      /** Which run of it, so two runs do not share tabs. */
      runId: string | null;
      /** Which node of the DAG, or `null` for the task itself (the orchestrator's tabs). */
      nodeId: string | null;
      /** Who opened this tab — provenance for the person reading the rail. Not identity. */
      sessionId: string;
    };

/**
 * Whether two tabs are tabs of the **same work** — the same conversation, or the
 * same node of the same run of the same task.
 *
 * The precise question, and the one `reach` is decided by: a tab of another node of
 * my task is not mine to work in. A re-run of a node *is* the same work, which is what
 * lets the replacement session pick up the tab its predecessor left.
 */
export function sameWork(
  a: TabBelongsTo | null,
  b: TabBelongsTo | null,
): boolean {
  if (!a || !b) return false;
  if (a.kind === "session" && b.kind === "session")
    return a.sessionId === b.sessionId;
  if (a.kind === "task" && b.kind === "task") {
    return (
      a.taskSlug === b.taskSlug && a.runId === b.runId && a.nodeId === b.nodeId
    );
  }
  return false;
}

/**
 * Whether two tabs are tabs of the same **task**, whatever node and whatever run —
 * the looser question, used for housekeeping.
 *
 * Closing is not working in: the orchestrator never opened its nodes' tabs, so a rule
 * that read the precise work would leave a finished run's tabs in the window forever.
 * Every conversation of a task may clean up after that task.
 */
export function sameTask(
  a: TabBelongsTo | null,
  b: TabBelongsTo | null,
): boolean {
  if (!a || !b) return false;
  return a.kind === "task" && b.kind === "task" && a.taskSlug === b.taskSlug;
}

/** The section of the tabs nobody's work owns — see {@link tabSectionOf}. */
export const PERSON_TAB_SECTION = "person";

/**
 * Which **section of a window's tab list** a tab is drawn in.
 *
 * Coarser than `sameWork`, on purpose and not by accident: the rail cuts a window's tabs into
 * one section per conversation and **one per task** — a task's nodes are one piece of work, so
 * their tabs are drawn together — and the tabs nobody's work owns are a section of their own.
 * Two surfaces need to agree on this: the two lists that draw a window's tabs (the rail and the
 * badge's list), and the window itself, which reads it to decide where the display goes when a
 * tab closes — the tab that takes over is a neighbour in the same section if there is one.
 *
 * **Not** an ownership question. A caller that reads this as reach hands one node of a DAG the
 * tabs of another; `sameWork` above is the precise one, and it is what `reach` is decided by.
 */
export function tabSectionOf(work: TabBelongsTo | null): string {
  if (!work) return PERSON_TAB_SECTION;
  return work.kind === "session"
    ? `session:${work.sessionId}`
    : `task:${work.taskSlug}`;
}

/**
 * The work a conversation is part of, told from the fields a session carries.
 *
 * **The one place a session becomes a tab's owner.** A Conductor child says which task, run
 * and node it executes — so the session that runs a node and the one repair spawns to re-run
 * the *same* node are the same work, and the second one inherits the tab rather than opening
 * another. The orchestrator, which carries the task but no node, is the task itself; a
 * conversation that is part of no task is its own work.
 */
export function workOfSession(session: {
  id: string;
  taskSlug?: string;
  taskRunId?: string;
  taskNodeId?: string;
}): TabBelongsTo {
  if (!session.taskSlug) return { kind: "session", sessionId: session.id };
  return {
    kind: "task",
    taskSlug: session.taskSlug,
    runId: session.taskRunId ?? null,
    nodeId: session.taskNodeId ?? null,
    sessionId: session.id,
  };
}

/**
 * A work, in words — for a message that has to say whose tab something is.
 *
 * `"the task checkout-flow's node pay"`, `"session-4f2a…'s"`, or `"nobody's"` — never a bare
 * session id for a task tab, whose opener is provenance rather than the point.
 */
export function describeWork(work: TabBelongsTo | null): string {
  if (!work) return "nobody's";
  if (work.kind === "session") return `${work.sessionId}'s`;
  return work.nodeId
    ? `the task ${work.taskSlug}'s node ${work.nodeId}`
    : `the task ${work.taskSlug}`;
}

/**
 * Why a page did not load, as the host saw it.
 *
 * `code` is Chromium's own name (`ERR_NAME_NOT_RESOLVED`, `ERR_CONNECTION_REFUSED`, …) or
 * `HTTP_ERROR` for a main-frame response the server itself refused with 5xx — that case
 * does not fail the load, so it has no Chromium code to report. A reader turns this into a
 * sentence; the raw code is not something to show a person.
 */
export interface BrowserLoadError {
  code: string;
  /** The response status, for `HTTP_ERROR` alone. */
  status?: number;
  /** The address that failed — what a retry re-opens. */
  url: string;
}

/**
 * Why a tab's own process ended.
 *
 * Not a load failure: the address may be perfectly good, and the page is still not there because
 * the process drawing it died. Kept apart from {@link BrowserLoadError} because the two answer
 * different questions and the answer is Chromium's, not ours: `reason` is its word (`crashed`,
 * `oom`, `killed`, …) and `exitCode` is the process's. A reader that only knows about load errors
 * still sees `error` — a crash is reported as one, with `ERR_RENDERER_CRASHED` — and this is what
 * says *why* rather than *that*.
 */
export interface BrowserTabCrash {
  reason: string;
  exitCode: number;
}

/**
 * One tab of a browser window.
 *
 * The fields are in three groups, because they are not equally trustworthy:
 *
 * - **observation** — what the tab itself reports (address, title, favicon,
 *   loading). One producer, so nothing here can disagree with the document it describes.
 * - **declaration** — whose work it is (`belongsTo`). Written once, when the
 *   tab is created, and never changed afterwards: a statement of intent.
 * - **driven-by** — who has been moving it (`drivenBy`). One per tab, and a
 *   session may have several, so it is not a claim of its own: it is a trace of use,
 *   and it is what the rail's plain dot draws. Swept when that session stops working
 *   (its queue of turns empties, it is force-stopped or deleted) or when the tab
 *   changes hands, and it says nothing about who the tab belongs to.
 *
 * Keeping them apart is the point: a caller that reads a declaration as a
 * measurement is reading somebody's intention as a fact, and one that reads a
 * driven-by mark as ownership will close work that is not theirs.
 *
 * `lockedBy` is none of the three: it is the tab's own **hold** — who is mid-work on it
 * right now — which is written while that work lasts and let go when it ends (see the
 * field).
 *
 * The driven-by field is the one that used to be called the tab's **lease**. The data
 * never changed; the word did, because "lease" promised an exclusivity and an expiry this
 * fact never had.
 */
export interface BrowserTabSummary {
  /** Stable across the tab's life; what `--tab` and the toolbar name it by. */
  id: string;
  /**
   * The browser profile this tab is signed into (see `browser-profiles.ts`).
   *
   * A window's profile, reported per tab because that is where a reader looks: one window is one
   * account, so every tab of a window answers the same. Printed by `tabs` so an agent can tell which
   * account it is looking at.
   */
  profileId: string;

  // -- Observation ---------------------------------------------------------
  url: string;
  title: string;
  favicon: string | null;
  isLoading: boolean;
  /**
   * Whether the tab's document is still arriving, even when the bar draws no spinner for it.
   *
   * True while the built-in error page loads too: until it commits, the webContents holds
   * Chromium's blank failure page, and a reader that starts now would read that instead of
   * the document the tab is about to show.
   */
  documentLoading?: boolean;
  /**
   * Why this tab's page failed to load, right now, or absent/null when it did not.
   *
   * A tab is not "broken" in any lasting sense: the next navigation clears this. It is here
   * so the chrome can say *why* the page is blank instead of leaving a person with an empty
   * rectangle and a URL that looks like it worked.
   */
  error?: BrowserLoadError | null;
  /**
   * Why the page's process ended, when it did — absent otherwise.
   *
   * Present with {@link error} set to `ERR_RENDERER_CRASHED`, so a reader that predates this field
   * still reports the failure rather than a working tab. Cleared by the next navigation: a new
   * document is a new process.
   */
  crashed?: BrowserTabCrash | null;
  /**
   * What the webContents actually has committed, when it is not {@link url}.
   *
   * `url` is the tab's logical address — what the address bar says, including an address
   * whose load failed. A failed navigation never commits, so the previous document stays
   * in the webContents; this field is how a reader tells that apart from the address the
   * person asked for. The built-in error page is deliberately not reported: it is our own
   * stand-in, not a document anyone asked for — {@link error} says why it is there.
   */
  documentUrl?: string;
  /** Whether this is the tab the window is showing. */
  active: boolean;
  /**
   * How the browser asked for this tab, when the browser asked for it rather than a
   * command opening it: `'link'` for a `target="_blank"`, `'popup'` for a scripted
   * `window.open` with features, `null` for every other way a tab comes to exist
   * (the address bar, `tab-new`, the panel).
   *
   * Here rather than in the declaration half because nobody *stated* it — the browser
   * reported it, the same way it reports a title. It is worth keeping because both are
   * now played in the same window, which costs the tab its `window.opener`: a popup
   * that waits for a `postMessage` from the tab that opened it (Google's sign-in) will
   * never get one, and this field is how that becomes diagnosable instead of mysterious.
   */
  disposition: "link" | "popup" | null;

  // -- Declaration ---------------------------------------------------------
  /**
   * Which work this tab **belongs to**, or `null` for a person's tab.
   *
   * Written when the tab is created — by the conversation whose tool opened it, or by
   * **inheritance**: a tab derived from another (a `target="_blank"`, a popup, a link on a
   * page of ours) belongs to whatever the tab it came from belongs to.
   * Inheritance is what makes a conversation's tabs a *group* — the link it could not
   * follow itself still lands in its task — without asking who clicked, which could not be
   * answered anyway (an agent's click and a person's look the same from here).
   *
   * The reason it is here rather than derived: an agent must be able to leave other people's
   * tabs alone, and "which of these are mine" is not visible in a
   * URL. It is also the key the tab rail groups by, so a window shows one section per task.
   *
   * The work rather than the conversation, because a tab outlives the session that opened
   * it — see {@link TabBelongsTo}. Which conversation moved it last is
   * `drivenBy`'s answer and which one is inside it *now* is `lockedBy`'s, and those
   * stay session ids.
   */
  belongsTo: TabBelongsTo | null;

  // -- Where conversations work from --------------------------------------
  /**
   * Which conversations **work from this tab** — their cursors, one entry per conversation, and
   * `[]` when it is no conversation's.
   *
   * It answers the question that otherwise has no answer: *where does my next command go when
   * I name no tab?* Not "wherever the window is showing" — that tab belongs to the person, and
   * it moves the moment they click, which is how a user switching tabs used to silently retarget
   * somebody's work. One conversation, one entry: it moves when that conversation names another
   * tab (or opens one), and it ends with the tab it was on when that tab is closed — the
   * conversation comes back with no tab of its own and is told to name one, rather than being
   * pointed at whatever is on screen. It is dropped when the conversation ceases to exist.
   *
   * **Several conversations may hold one tab**, and that is the point rather than an accident:
   * a tab that is nobody's work (a person's) is where the person is looking, so whoever they are
   * talking to works there — one conversation's cursor cannot be the thing that decides another
   * may not. It used to be a single id and doubled as a claim ("somebody works from this tab, so
   * it is not yours"), which made the person's own tab out of reach for the conversation they had
   * just handed it to; the list is what let that claim go. Being a **route** and not a claim, it
   * decides nothing about who may work where: reach is about the **work** a tab belongs to
   * (`whyTabIsOutOfReach`), and what keeps two conversations out of one tab at the same moment is
   * the **hold** ({@link lockedBy}), which lasts a turn and is drawn.
   */
  cursorOf: string[];

  // -- Driven by -----------------------------------------------------------
  /**
   * Which session moved this tab last, or `null` when nobody has — the trace the rail draws
   * as a plain dot, and what the agent's `tabs` reports as `driven by`.
   *
   * One per tab, and a session may have several: a conversation's command reaches
   * the tab it works from — its own cursor, written at the same moment — so that tab records
   * who moved it. Several conversations sharing the window take turns *here*, tab by tab, and
   * this is what makes "who is moving which tab" answerable instead of guessed.
   *
   * Let go when that session **stops working** — its queue of turns empties, it is force-stopped,
   * or it is deleted — and when the tab changes hands. The hold next to it ({@link lockedBy}) is the
   * one let go at the end of *every* turn, so the two part company exactly where a session drove a
   * tab it is not inside at this moment. It decides nothing: no routing, no reach, no lock.
   *
   * This field was called `driverSessionId` and described as the tab's *lease*; the data never
   * changed, and neither did what it means — the name and the prose did, because "lease"
   * promised an exclusivity and an expiry this fact never had.
   */
  drivenBy: string | null;

  // -- The lock ------------------------------------------------------------
  /**
   * Which session is **holding this tab at the moment**, or `null` when nobody is.
   *
   * The tab lock: a tab is held while the conversation working on it is
   * mid-work, which is when a person cannot click or type into it — unless they have dismissed
   * their half of the overlay ({@link overlayDismissed}) — and another conversation's
   * commands that name it are refused. Narrower than a window-wide lock: the chrome, the
   * other tabs and the window itself stay usable.
   *
   * Per tab, stored on the tab: several conversations share one window (a parent and its
   * child sessions run in parallel — Conductor), each holding its own tab, so a single
   * window-level slot could only ever mean "whoever started last".
   */
  lockedBy: string | null;
  /**
   * Whether the person has dismissed the agent's lock **for their own view**, or `false`.
   *
   * The lock above is the agent's claim and does not change. This is only the person's half:
   * the purple ring, the dim and the input shield they were looking at are gone, so they can
   * click and type into the tab again. Agent-to-agent rules still read {@link lockedBy}.
   *
   * Reset whenever the hold changes hands, so a new claim gets its own overlay back.
   */
  overlayDismissed: boolean;
}

export interface BrowserInstanceInfo {
  id: string;
  url: string;
  title: string;
  favicon: string | null;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  /**
   * Why the page on screen failed to load, if it did — the active tab's `error`.
   *
   * Optional the same way `tabs` is: a reader that pre-dates the field treats missing as
   * "nothing went wrong", which is what an older host could have said anyway.
   */
  error?: BrowserLoadError | null;
  /**
   * The window's tabs, in the order they were opened, with the active one marked.
   *
   * Optional so a renderer that pre-dates the field keeps working — treat missing
   * as a single-tab window. The window-level fields above stay the *active*
   * tab's, so a reader that only wants "what is on screen" needs nothing here.
   */
  tabs?: BrowserTabSummary[];
  isVisible: boolean;
  /**
   * Whether the window is minimized.
   *
   * A minimized window is not a page's home: its tab is parked (`tabHome`), and only there can a
   * viewer's `resize-viewport` be honoured exactly. Optional — a reader that pre-dates the field
   * treats missing as "not minimized".
   */
  isMinimized?: boolean;
  agentControlActive: boolean;
  /**
   * What the conversation working in this window is doing, in words — the label the browser
   * window paints in the page's top-right corner while a tab is held.
   *
   * Optional, and only present while somebody is at the wheel: a remote viewer has no access to
   * the host's control map, so the label travels with the window's state. Missing means "nothing
   * to name", exactly what an older host would have said.
   */
  agentControlLabel?: string | null;
  themeColor: string | null;
  /**
   * The workspace whose browser window this is, or `null` for a window opened
   * with no workspace context. A workspace holds **one window per profile**, shared by every
   * conversation working in that profile, and no session owns it — which
   * conversation is working where is a fact about its **tabs** (`lockedBy`,
   * `cursorOf`, `belongsTo`), because a parent and its child sessions can be
   * in it at once (Conductor). Renderers
   * filter the tab strip / status badge by `activeWorkspaceId` so a conversation
   * in workspace A doesn't see windows of workspace B.
   *
   * Missing/null entries always pass the filter — this keeps older renderers
   * and main processes that pre-date the field working unchanged.
   */
  workspaceId?: string | null;
  /**
   * The browser profile this window is signed into — the other half of its identity.
   *
   * What the top bar's badge needs to tell two windows apart: two profiles of the same site draw
   * the same favicon and title, so without this they are indistinguishable. Optional for the same
   * reason as `workspaceId` — a reader that pre-dates it treats the window as the built-in profile.
   */
  profileId?: string;
}

/**
 * One frame of a watched tab — see docs/requirements/browser-view-streaming.md.
 *
 * A viewer that is not the window the tab lives in subscribes to these; the frame is the tab's
 * page, not the desktop, so nothing outside that page is ever in it.
 */
export interface BrowserStreamFrame {
  streamId: string;
  tabId: string;
  /** JPEG bytes, base64. `data:image/jpeg;base64,` + this is an `<img>` src. */
  data: string;
  /** CSS pixels of the tab's viewport — the basis every input coordinate is in. */
  width: number;
  height: number;
  /** When Chromium took the frame (ms since epoch). */
  atMs: number;
}

export interface BrowserStreamStartRequest {
  instanceId: string;
  tabId: string;
}

export interface BrowserStreamStartResult {
  streamId: string;
  tabId: string;
  /** CSS pixels of the tab's viewport, so a viewer can size itself before the first frame. */
  width: number;
  height: number;
  /**
   * The agent holding the tab when the stream started, or `null`. The viewer uses it to know
   * whether it may take control now: a held tab is the lock's to give, not the stream's.
   */
  lockedBy: string | null;
  /**
   * Whether the person had already dismissed their half of that lock, or `false`. A dismissed
   * hold does not refuse input, so the viewer may take control on a tab that is still held.
   */
  overlayDismissed: boolean;
}

/**
 * One input event, forwarded from a viewer to the tab it is watching.
 *
 * Coordinates are CSS pixels in the tab's viewport. `key` follows `KeyboardEvent.key`; `modifiers`
 * is the CDP bitmask (Alt=1, Ctrl=2, Meta=4, Shift=8).
 */
export type BrowserStreamInput =
  | {
      type: "mouse";
      action: "move" | "down" | "up";
      x: number;
      y: number;
      button?: "left" | "right" | "middle";
      clickCount?: number;
      /** Buttons held during the event (left=1, right=2, middle=4) — CDP's drag bitmask. */
      buttons?: number;
    }
  | { type: "wheel"; x: number; y: number; deltaX: number; deltaY: number }
  | {
      type: "key";
      action: "down" | "up";
      key: string;
      code?: string;
      text?: string;
      modifiers?: number;
    }
  /**
   * Text an input method committed, sent as one string rather than as its keystrokes.
   *
   * Composition keys never belonged to the page (the IME consumed them), so the viewer holds them
   * on an editable target of its own and forwards only the result — `Input.insertText` enters it
   * the way a paste would, with `beforeinput`/`input` and no `keydown`.
   */
  | { type: "text"; text: string };

/**
 * Where the caret is in a watched tab, in the tab viewport's CSS pixels.
 *
 * The viewer's input method has to anchor its candidate window at the caret of the field being
 * typed into — and that field lives on the server, not in the viewer. This is what the server
 * answers so the invisible input can be parked there instead of at the last click.
 */
export interface BrowserCaretRect {
  x: number;
  y: number;
  height: number;
}

// ---------------------------------------------------------------------------
// Android pane (the phone attached to this machine)
// ---------------------------------------------------------------------------

/**
 * One frame of the phone's screen.
 *
 * H.264, not JPEG: scrcpy's server already produces it and the device encodes it in hardware, so
 * nothing is transcoded on the way here. `data` is Annex-B, base64.
 */
export interface AndroidStreamFrame {
  streamId: string;
  /** Base64 H.264 (Annex-B). */
  data: string;
  /** `config` carries SPS/PPS and must be prefixed to the next `key`. */
  kind: "config" | "key" | "delta";
  /** Encoded video pixels — the pane's pointer space, not device or logical pixels. */
  width: number;
  height: number;
  /**
   * The logical screen at the moment the frame was sent — the space the pane's pointer
   * coordinates are in. It follows a rotation (the picture's own width/height do too), so a pane
   * that maps clicks by fraction of the screen does not keep aiming at the old orientation.
   */
  logicalWidth?: number;
  logicalHeight?: number;
  /** `avc1.PPCCLL` read from the SPS (e.g. `avc1.42C020`), for `VideoDecoder.configure`. */
  codec: string;
  /** When the device captured it (ms since epoch). */
  atMs: number;
}

export interface AndroidStreamStartRequest {
  /**
   * An `adb devices` serial. Omitted means the only attached device; with several attached, a
   * serial is required (the manager has no "first one" rule — that choice belongs to a person).
   */
  serial?: string;
}

/**
 * Starting a person's recording from the phone pane.
 *
 * A person's file is their own (`~/.craft-agent/records/`), not a conversation's, so this answer
 * is only what the button has to draw: where it is going and when its ceiling arrives.
 */
export type AndroidPaneRecordStart =
  | { started: true; file: string; startedAt: number; ttlMs: number }
  | { started: false; reason: "already-recording" | "no-capture" };

export interface AndroidPaneRecordedFile {
  file: string;
  seconds: number;
  bytes: number;
}

/** What a person's recording left on disk when the button stopped it. */
export interface AndroidPaneRecordStop {
  files: AndroidPaneRecordedFile[];
  seconds: number;
  reason: string;
}

/**
 * Who holds the phone's pointer.
 *
 * Frames keep flowing to every viewer; only one of them may send input. Saying *who* that is
 * matters to a person looking at the pane: an agent at work and another window are both "not you",
 * but only one of them explains why the phone is moving on its own.
 */
export interface AndroidControllerInfo {
  /** An agent conversation, or a person's viewer window. */
  kind: "agent" | "person";
  /** The conversation driving it, when `kind` is `agent`. */
  sessionId?: string;
  /**
   * What the agent is doing right now (`displayName — intent`), for the pane's chip. Absent
   * between calls — the phone is still held, there is just no current action to name.
   */
  label?: string;
}

/**
 * Pushed when the phone's active input method changes while a pane is open.
 *
 * The pane is not the only hand on that phone: someone can pick it up and switch back to their own
 * keyboard, or to a third one. The badge has to follow that, or it describes a state that ended.
 */
export interface AndroidPhoneStateChanged {
  serial: string;
  /** True while Craft's input method is the one typing on the phone. */
  imeActive: boolean;
  /** The single answer the pane shows and the write paths obey. */
  helperState: AndroidHelperState;
  /**
   * Whether the display is on. A sleeping phone streams black frames with a status bar on top, and
   * that is indistinguishable from a broken session unless somebody says which it is.
   */
  screenAwake: boolean | null;
  /** Whether the keyguard is up. */
  screenLocked: boolean | null;
  /**
   * Whether that keyguard needs a credential.
   *
   * A swipe lock protects nothing: Craft clears it the way the person would. A secure one is a
   * decision only they can make — the pane asks rather than pretends it cannot be helped, and does
   * not claim the picture is blocked when it is merely the lock screen being shown.
   */
  screenSecure: boolean | null;
  /**
   * Whether the helper package exists on the phone.
   *
   * A sleeping screen needs the helper to be woken at all — the wake lock is held by it — so when
   * the screen is off *and* the helper is missing, the pane must offer the installer rather than
   * telling someone to press the power button.
   */
  helperInstalled: boolean | null;
}

/** Pushed when a phone's pointer changes hands: a stream takes it, or the holder goes away. */
export interface AndroidControlChanged {
  serial: string;
  /** The stream that holds the pointer now, or `null` when the phone is free. */
  streamId: string | null;
  controller: AndroidControllerInfo | null;
}

/**
 * Pushed after the attached phone list settles.
 *
 * A pane reacts by re-reading `status`: availability changes what it can show (chooser, error, or
 * a returning stream), never which phone the conversation targets.
 */
export interface AndroidDevicesChanged {
  devices: AndroidDeviceInfo[];
}

export interface AndroidStreamStartResult {
  streamId: string;
  serial: string;
  /** Human name for the toolbar (the device model). */
  model: string;
  /**
   * The **logical** screen — the space every coordinate is in.
   *
   * Not the encoded picture's size: an encoder aligns its output (780 rows become 776), and that
   * is a property of the transport, not of the phone. The manager converts logical points into the
   * picture when it sends them, so a caller never has to know the encoder rounded.
   */
  width: number;
  height: number;
  codec: string;
  /** Whether this viewer may send input; one session drives the phone at a time. */
  controller: boolean;
  /**
   * Whether typing now goes through Craft's input method on the phone.
   *
   * True means every field takes text *and* nothing covers the picture — and that the phone's own
   * keyboard is Craft's until the pane closes. The pane says so, because a switched input method
   * is something the person should learn from the app rather than from picking up the phone.
   */
  imeSwitched?: boolean;
  /**
   * Set when the input method could not be switched at all — the ROM refuses it.
   *
   * MIUI needs 「USB 调试（安全设置）」 for `ime set`, the same switch it needs for injected events.
   * Without it Chinese still travels, through the helper's field write, but a field that refuses
   * that has nothing left. Saying which is the case beats an unexplained absence.
   */
  imeBlocked?: boolean;
  /**
   * Who held the pointer when this stream started, when it was somebody else (`null` when this
   * stream drives, or nobody did). The pane shows this as a lock and blocks its own input.
   */
  heldBy: AndroidControllerInfo | null;
  /**
   * Whether the accessibility helper is set up. It is what produces the element tree and text in
   * any script (adb's keyboard map has no Chinese); picture, taps and keys work without it.
   */
  helperReady: boolean;
  /** The same answer the tick reports, so the badge never starts believing something else. */
  helperState: AndroidHelperState;
  /**
   * Set when this start upgraded the helper on the phone, so the pane can say so once.
   *
   * An upgrade replaces what their phone was running a second ago; saying it is cheaper than
   * being asked about it later.
   */
  helperUpgraded?: { from: number; to: string } | null;
  /**
   * How input reaches the phone.
   *
   * `helper` means the ROM refused the control channel (MIUI without USB-debugging security
   * settings): video still arrives, and taps and drags go through the accessibility service —
   * one gesture at a time instead of a live pointer.
   */
  inputVia: "controller" | "helper";
}

/**
 * One input event, forwarded from a viewer to the phone.
 *
 * Coordinates are video pixels of the frame's `width`/`height`. The agent tool converts its
 * logical coordinates into this space before calling.
 */
export type AndroidStreamInput =
  /** Coordinates are logical screen pixels (see `AndroidStreamStartResult.width`). */
  | {
      type: "touch";
      action: "down" | "move" | "up";
      x: number;
      y: number;
      pressure?: number;
    }
  | { type: "scroll"; x: number; y: number; hScroll: number; vScroll: number }
  | { type: "key"; action: "down" | "up"; keyCode: number }
  /** Non-ASCII goes through the accessibility helper; ASCII through the control channel. */
  | { type: "text"; text: string };

/**
 * Why an input did not land, as a token rather than a sentence.
 *
 * The reasons are enumerated because each one asks the person for something different, and the two
 * readers want different prose: a person reading a pane needs their own language and a next step,
 * a model reading a tool result needs the English account. So the host names the case, and each
 * side says it in its own words — the rule `AndroidPaneStatus.problemKind` already follows.
 */
export type AndroidInputRefusal =
  /** The helper APK is missing, disabled, or has not finished starting. */
  | "helper-not-ready"
  /**
   * The helper on the phone lacks something this build asks for — it is too old.
   *
   * Not "protocol mismatch": two numbers differing says nothing about what works. The refusal is
   * about a missing capability, and the phone's helper is what gets updated.
   */
  | "helper-outdated"
  /** The screen is off; every injection is dropped. */
  | "asleep"
  /** 防误触模式: proximity blocked, all input is swallowed. */
  | "mistouch"
  /** The input method's own window (keyboard or a dialog it raised) is in front. */
  | "ime-window"
  /** Nothing on the phone has focus, so there is nowhere to write. */
  | "no-focus"
  /**
   * A focused field exists, but it refuses `ACTION_SET_TEXT`.
   *
   * Measured on Chrome: the accessibility tree carries a focused `EditText`, and the same write
   * lands in a normal app's field — so this is the field, not the focus. Clicking again cannot
   * help, and a message that says it can is worse than no message.
   */
  | "field-refuses"
  /** Refused with no state to blame. */
  | "refused";

/**
 * How the helper on a phone stands, as the pane and the write paths both see it.
 *
 * One predicate, because two is how the pane came to advertise typing on a phone where typing was
 * already dead (用户报告): the badge asked "does the server answer", while every write asked "did
 * `ensure` succeed" — and a protocol mismatch satisfies the first and fails the second.
 */
export type AndroidHelperState =
  /** Installed, enabled, answering, and speaking this build's protocol. */
  | "ready"
  /** Not installed, not enabled, not answering, or refusing the token. */
  | "off"
  /**
   * Answering, but without something this build asks for — the phone's helper is too old.
   *
   * Not "mismatched": the numbers differing proves nothing. What matters is a feature the helper
   * does not advertise, and updating it is the fix.
   */
  | "outdated";

/** Where a "fix text input" request sent the phone, and what the screen was doing then. */
export interface AndroidTextSetupResult {
  destination: "installer" | "accessibility" | "ready";
  /**
   * Read at the moment of the request, not from the pane's ten-second tick.
   *
   * The pane used to word its notice from cached state, so a phone whose screen had just been
   * switched on was still described as dark (用户报告). A decision the person is making now needs
   * the answer now.
   */
  screenAwake: boolean | null;
}

/** What an input call came to. `refusal: null` means every event landed. */
export interface AndroidInputResult {
  refusal: AndroidInputRefusal | null;
  /** The host's own account, for the log and for the pane's "details" when nothing else fits. */
  detail?: string;
  /**
   * How the text reached the field, when it is worth saying.
   *
   * `paste` is the one that matters: it replaced whatever the phone had on its clipboard, and a
   * person who copies something on their phone and later finds it gone deserves to have been told.
   */
  via?: "paste";
}

/** One phone adb can see, as `status` lists it. */
export interface AndroidDeviceInfo {
  serial: string;
  model: string | null;
  /** `device` when authorized and usable; `unauthorized`, `offline`, … otherwise. */
  state: string;
  transport: "usb" | "tcp";
}

/**
 * One attached phone, plus what an authorized phone (`state === 'device'`) can tell about itself.
 *
 * A phone that appears in the list at all has USB debugging on — adb drops it the moment that
 * switch (or Developer options) goes off — so a listed phone needs no settings read for that.
 * The reads it does get are about the helper: whether the phone is ready to type text, and
 * what will happen on first use when it is not. The helper fields are `null` while the phone
 * is unauthorized, offline, or the reads failed.
 */
export interface AndroidDeviceDiagnostics extends AndroidDeviceInfo {
  /** `ro.build.version.release`, when readable. */
  androidVersion: string | null;
  /** The accessibility helper APK is installed on this phone. */
  helperInstalled: boolean | null;
  /** The helper's accessibility service is turned on. */
  helperServiceEnabled: boolean | null;
  /**
   * Whether the phone's **current input method is Craft's**.
   *
   * The IME ships inside the helper, so this is `null` until the helper is installed — there is
   * nothing to select before then. `false` with the helper installed means another keyboard is
   * active: text still travels (written into the field), but the phone's own keyboard will cover
   * the picture.
   */
  imeSelected: boolean | null;
  /** The helper's versionCode on the phone, when installed and readable. */
  helperVersion: number | null;
  /** The helper's versionCode this app ships, when it ships one. */
  helperLatestVersion: number | null;
}

/**
 * The result of a settings-page device check.
 *
 * This is separate from `AndroidPaneStatus`: status is read per frame and stays cheap, while a
 * check also asks each authorized phone for its Android version. The settings page runs it on
 * demand and when the attached-phone list changes.
 */
export interface AndroidDiagnostics {
  /** adb exists on this machine (`adbVersion` says which one). */
  adbAvailable: boolean;
  /** First line of `adb version`, or `null` when it could not be read. */
  adbVersion: string | null;
  /** Why adb cannot be used right now, or `null` when it can. */
  adbProblem: string | null;
  /** Every phone adb can see, with the version readable on each. */
  devices: AndroidDeviceDiagnostics[];
  /** When the check ran (epoch ms). */
  checkedAt: number;
}

/**
 * The settings page's "set it up now" result, so a person can prepare a phone before the agent
 * ever touches it — and a failed automatic install does not surface first as an agent error.
 *
 * `pushed` is the honest half of an install: the phone refused `adb install` (some ROMs withhold
 * it from the shell user), so a copy sits in Downloads for the person to tap.
 */
export interface AndroidHelperSetupResult {
  /**
   * `installed` — the APK went on (installed or upgraded) and the service was enabled;
   * `pushed` — a copy is in Downloads; `current` — the phone's copy is newer, so nothing changed.
   */
  outcome: "installed" | "pushed" | "current";
  /** Where the copy is, when `outcome` is `pushed`. */
  path: string | null;
  /** The phone's helper is signed with another key, so it must be uninstalled before installing. */
  needsUninstall: boolean;
}

/** What a pane can show before it has a stream. */
export interface AndroidPaneStatus {
  /**
   * The phone this pane drives: the only authorized device, or `null` when none are attached or
   * several are (a pane/tool then has to choose one — see `devices`).
   */
  serial: string | null;
  model: string | null;
  /** Every phone adb can see, in adb's order. Choose one with `android_tool "use <serial>"`. */
  devices: AndroidDeviceInfo[];
  /** Screen size in 1× logical pixels (dp) — the space screenshots and tap coordinates use. */
  width: number | null;
  height: number | null;
  /** The same display in device pixels (an override wins), for a raw physical screenshot. */
  physicalWidth: number | null;
  physicalHeight: number | null;
  /** Effective density in dpi (160 = 1×). */
  density: number | null;
  /** How adb reaches it. */
  transport: "usb" | "tcp" | null;
  /** The session driving the phone right now, or `null`. */
  controller: AndroidControllerInfo | null;
  /**
   * Whether the accessibility helper is set up — the element tree and any-script text need it.
   */
  helperReady: boolean;
  /** Best-effort: the phone's foreground package, `null` when it was not read. */
  foregroundPackage: string | null;
  /** Why no device is usable, or `null` when one is. Diagnostic detail; show `problemKind`. */
  problem: string | null;
  /**
   * The same reason as a stable token, so the pane and the top bar can say it in the person's
   * language instead of showing adb's English sentence. `null` when a phone is usable.
   */
  problemKind: "adb" | "no-device" | "unauthorized" | "metrics" | null;
}

export interface DeepLinkNavigation {
  view?: string;
  tabType?: string;
  tabParams?: Record<string, string>;
  action?: string;
  actionParams?: Record<string, string>;
}

// ---------------------------------------------------------------------------
// Craft Bot — the cross-workspace assistant
// ---------------------------------------------------------------------------

/**
 * A task the assistant handed to a workspace.
 *
 * There are two kinds, and they are two kinds because they are two different things in this app:
 *
 * - `session` — a conversation the assistant started (`spawn_session`). It **is** the child
 *   session, so `parentSessionId` is the whole link and nothing has to be recorded.
 * - `task` — a task graph the assistant created (`create_task`). It cannot be a child session:
 *   an orchestrator with a `parentSessionId` disappears from the board and loses its task editor.
 *   So the link is `task.yaml`'s `created_by`, written when the graph was made.
 *
 * Both are derived views, not stored tasks — which is why they survive a restart and why "open"
 * always has somewhere to go.
 */
export interface BotTask {
  /** A conversation the assistant started, or a task graph it created. */
  kind: "session" | "task";
  /** The delegated session, or (for `task`) the orchestrator session that owns the graph. */
  sessionId: string;
  name?: string;
  /** The workspace it runs in. */
  workspaceId: string;
  workspaceName: string;
  projectId?: string;
  /** `running` while that work is processing; otherwise `idle` (queued, or finished). */
  state: "running" | "idle";
  /**
   * It finished while the person was not looking.
   *
   * The child is an ordinary session, so the app already tracks this (`hasUnread`); the workbench
   * only borrows it to mark the card. It is **not** used to decide what is listed — a card nobody
   * ever opens would then sit there forever, which is the pile this column exists to avoid.
   */
  unread?: boolean;
  startedAt: number;
  lastMessageAt?: number;
  /** `kind: 'task'`: the task's slug. */
  slug?: string;
  /** `kind: 'task'` with a run alive in memory: the run's id, and what a stop needs. */
  runId?: string;
  /** `kind: 'task'` with a live run: nodes finished vs declared. */
  progress?: { done: number; total: number };
}

/**
 * The assistant's conversation in one workspace.
 *
 * It carries the workspace and what the conversation inherited from it: the panel's most useful
 * piece of information is "which settings am I actually using", and its absence is what makes a
 * working session look disconnected.
 */
export interface BotSession {
  sessionId: string;
  workspaceId: string;
  workspaceName: string;
  name?: string;
  model?: string;
  permissionMode?: "safe" | "ask" | "guarded" | "allow-all";
}

/**
 * A file a task produced.
 *
 * Derived from the workspace's creations index (the session's own transcript says which paths it
 * wrote), not recorded separately — so a task that ran before this field existed still answers.
 */
export interface BotArtifact {
  path: string;
  title: string;
  /** Same vocabulary as the works library, so a badge can say what will open it. */
  format: string;
  /** False once the file was deleted or moved; the card stays, greyed. */
  exists: boolean;
}

export interface BotTaskResult {
  task: BotTask;
  /** The last assistant text of that session, if it has one yet. */
  lastText?: string;
  /** True while the delegated session is processing its turn. */
  isProcessing: boolean;
  /** What that session wrote, newest first. Empty when it wrote nothing a person would open. */
  artifacts?: BotArtifact[];
}

// ---------------------------------------------------------------------------
// Desktop pane — this machine's screen, watched as a pane
// ---------------------------------------------------------------------------

/**
 * One frame of the desktop pane: a JPEG of the primary display.
 *
 * Coordinates are 1× logical desktop pixels — `width`/`height` are exactly what a pointer event
 * maps into; there is no scaling between the picture and the input space.
 */
export interface DesktopStreamFrame {
  streamId: string;
  /** Base64 JPEG — decode to a bitmap and draw it, or prefix with `data:image/jpeg;base64,`. */
  data: string;
  /** Logical desktop pixels — the coordinate space every input takes. */
  width: number;
  height: number;
  /** When the frame was captured (ms since epoch). */
  atMs: number;
}

export interface DesktopStreamStartResult {
  streamId: string;
  /** Logical screen size in pixels (1× — the capture is not downscaled). */
  width: number;
  height: number;
}

/** The stream's recovery state after a driver restart, sent only to the watching client. */
export interface DesktopStreamStateEvent {
  streamId: string;
  state: "live" | "reconnecting";
  /** The driver error that caused the reconnect (diagnostic; the pane shows its own copy). */
  message?: string;
}

/**
 * One input event from a desktop viewer, in 1× logical desktop pixels.
 *
 * Each is turned into a cua-driver desktop-scoped call by the main process; a drag is proposed as
 * one gesture (the driver interpolates the path) rather than separate press/move/release calls.
 */
export type DesktopStreamInput =
  | { type: "mouse"; action: "move"; x: number; y: number }
  | { type: "click"; x: number; y: number; button?: "left" | "right" | "middle"; count?: number }
  | {
      type: "drag";
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
      button?: "left" | "right" | "middle";
      durationMs?: number;
    }
  | {
      type: "scroll";
      x: number;
      y: number;
      direction: "up" | "down" | "left" | "right";
      amount?: number;
    }
  | { type: "key"; key: string; modifiers?: string[] }
  | { type: "text"; text: string };
