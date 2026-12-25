/**
 * Pi Backend (Subprocess RPC Client)
 *
 * Thin subprocess client for the Pi coding agent. Spawns a pi-agent-server
 * subprocess and communicates via JSONL over stdin/stdout.
 *
 * The subprocess runs the Pi SDK (@earendil-works/pi-coding-agent) in-process,
 * handles tool wrapping, permission enforcement, and LLM queries.
 * This file manages subprocess lifecycle, JSONL protocol, event forwarding,
 * and proxy tool routing for MCP/API sources.
 *
 * Auth is API key based. Keys are retrieved from the credential manager
 * and passed to the subprocess during initialization.
 */

import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { createInterface, type Interface as ReadlineInterface } from 'node:readline';
import type { AgentEvent } from '@craft-agent/core/types';
import type { FileAttachment } from '../utils/files.ts';
import { getChildEnv, getProxyEnvVars } from '../config/env-snapshot.ts';

import type {
  BackendConfig,
  BackendRuntimeUpdate,
  ChatOptions,
  SdkMcpServerConfig,
} from './backend/types.ts';
import { AbortReason } from './backend/types.ts';
import { getBackendRuntime } from './backend/internal/driver-types.ts';
import { SourceActivationDrainController } from './source-activation-drain.ts';

import type { PermissionMode } from './mode-manager.ts';
import type { ThinkingLevel } from './thinking-levels.ts';

// Import models from centralized registry
import { getModelById } from '../config/models.ts';

// BaseAgent provides common functionality
import { BaseAgent } from './base-agent.ts';
import type { Workspace } from '../config/storage.ts';

// Event adapter
import { PiEventAdapter } from './backend/pi/event-adapter.ts';
import type { PiCompactResult, PiLargeResultGateRequest, PiLargeResultGateResponse } from './backend/pi/protocol.ts';
import { askLargeResultFilter } from '../utils/large-response.ts';
import { EventQueue } from './backend/event-queue.ts';

// System prompt for Craft Agent context
import { getSystemPrompt } from '../prompts/system.ts';
import { PromptDriftNotices, collectPromptDrift, formatPromptDriftNotice } from './core/prompt-drift.ts';
import { formatPreferencesForPrompt, getCoAuthorPreference } from '../config/preferences.ts';
import { loadProjectById, getProjectAssetsPath, listProjectAssets, getProjectMemoryPath, loadProjectMemory } from '../projects/storage.ts';
import type { LoadedProject, ProjectPromptContext } from '../projects/types.ts';

// Credential manager for token storage
import { getCredentialManager } from '../credentials/manager.ts';

// ChatGPT OAuth token refresh (used when Pi routes ChatGPT auth)
import { refreshChatGptTokens } from '../auth/chatgpt-oauth.ts';

// Session-scoped tool callbacks (for SubmitPlan, source auth, etc.)
import {
  registerSessionScopedToolCallbacks,
  mergeSessionScopedToolCallbacks,
  unregisterSessionScopedToolCallbacks,
  setLastPlanFilePath,
  getSessionScopedToolCallbacks,
} from './session-scoped-tools.ts';
import { attachSessionSelfManagementBindings } from './session-self-management-bindings.ts';

// Session tool proxy definitions (for registering with subprocess)
import { getSessionToolProxyDefs, SESSION_TOOL_NAMES, type SessionToolProxyDef } from './backend/pi/session-tool-defs.ts';

// Session tool registry (for executing proxy tool calls)
import {
  SESSION_BACKEND_TOOL_NAMES,
  SESSION_TOOL_REGISTRY,
  type ToolResult as SessionToolResult,
} from '@craft-agent/session-tools-core';
import { createClaudeContext, type SessionToolContext } from './claude-context.ts';
import { getPermissionModeDiagnostics } from './mode-manager.ts';

// call_llm pre-execution pipeline

// McpClientPool for source tool proxying (centralized pool from main process)
import type { McpClientPool } from '../mcp/mcp-pool.ts';

// Path utilities
import { join } from 'path';
import { homedir } from 'os';
import { mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { CONFIG_DIR } from '../config/paths.ts';

// Session storage (plans folder path)
import { getSessionDataPath, getSessionPath, getSessionPlansPath } from '../sessions/storage.ts';

// Error typing
import { parseError, type AgentError } from './errors.ts';

// Centralized PreToolUse pipeline
import { FILE_WRITE_TOOLS, runPreToolUseChecks, type PreToolUseCheckResult, type PreToolUseInput } from './core/pre-tool-use.ts';
import type { PermissionRemember } from './core/permission-remember.ts';
import { applyGuardedModeCheck, needsGuardedModeCheck } from './core/guarded-mode.ts';
import { dirtyDocuments } from '../office/open-documents.ts';
import { getRtkPath } from './core/rtk-detector.ts';
import { getRtkEnabled, getRtkExcludeCommands, getBrowserToolEnabled, getComputerUseEnabled, getAndroidUseEnabled } from '../config/storage.ts';
import { filterSessionToolDefsForSurface, getToolBriefCapabilities, getToolSurfaceState } from './tool-surface.ts';

/** How long a document that would not save is left alone before it is asked again. */
const FLUSH_RETRY_MS = 30_000;

/**
 * Where V8 caches the compiled Pi bundle.
 *
 * The bundle inlines ~35 MB of modules and parsing it is most of the subprocess's startup
 * (~1.3 s measured). Pointing Node at a compile cache turns repeat starts into a disk read
 * (~450 ms faster); Electron's Node honours the same variable, so the desktop gets it too.
 * Best effort: a read-only home means no cache, never a failed spawn.
 */
let piCompileCacheDir: string | null | undefined;
/** Exported for tests and diagnostics; the spawn path is the only production caller. */
export function resolvePiCompileCacheDir(): string | null {
  if (piCompileCacheDir !== undefined) return piCompileCacheDir;
  try {
    const dir = join(CONFIG_DIR, 'cache', 'pi-v8');
    mkdirSync(dir, { recursive: true });
    pruneCompileCache(dir);
    piCompileCacheDir = dir;
  } catch {
    piCompileCacheDir = null;
  }
  return piCompileCacheDir;
}

/** Roughly nine bundle versions; one is ~3.6 MB. */
const PI_COMPILE_CACHE_MAX_BYTES = 32 * 1024 * 1024;

/**
 * Keep the cache bounded.
 *
 * Node never evicts from a compile cache, and every bundle (each app update, each build) adds a
 * few megabytes of entries. Keeping the newest files under a cap stops an install that upgrades
 * often from growing without limit. A file still mapped by a running child is left alone: the
 * failure to unlink it is expected and ignored.
 */
function pruneCompileCache(dir: string): void {
  let entries: Array<{ path: string; mtimeMs: number; size: number }>;
  try {
    entries = readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const path = join(dir, entry.name);
        const info = statSync(path);
        return { path, mtimeMs: info.mtimeMs, size: info.size };
      });
  } catch {
    return;
  }

  entries.sort((a, b) => b.mtimeMs - a.mtimeMs);
  let kept = 0;
  for (const entry of entries) {
    kept += entry.size;
    if (kept <= PI_COMPILE_CACHE_MAX_BYTES) continue;
    try { unlinkSync(entry.path) } catch { /* in use, or already gone */ }
  }
}
import type { RtkContext } from './core/rtk-rewrite.ts';

// Workspace slug extraction for skill qualification
import { extractWorkspaceSlug } from '../utils/workspace.ts';

// LLM tool types
import { LLM_QUERY_TIMEOUT_MS, renderCallLlmText, type LLMQueryRequest, type LLMQueryResult } from './llm-tool.ts';
import { executeComputerToolCommand } from './computer-commands.ts'
import { executeAndroidToolCommand } from './android-commands.ts';
import { executeBrowserToolCommand } from './browser-commands.ts';
import type { BrowserCommandImage } from './command-cli.ts';
import { executeRecordingToolCommand } from './recording-commands.ts';
import { executeVideoToolCommand } from './video-commands.ts';
import { executeUnderstandTool } from './understand-tool.ts';
import type { UnderstandMode, UnderstandSampling } from './understand-media.ts';
import { executeDrawioToolCommand } from './drawio-commands.ts';
import { executeXmindToolCommand } from './xmind-commands.ts';
import { executeOfficeToolCommand } from './office-commands.ts';
import { executeMarkdownToolCommand } from './markdown-commands.ts';
import { executeHtmlToolCommand } from './html-commands.ts'
import { executeAsrToolCommand } from './asr-commands.ts';
import { executeTtsToolCommand } from './tts-commands.ts';
import { executeAudioToolCommand } from './audio-commands.ts';
import { executeDeviceToolCommand, type DeviceToolName } from './device-tools.ts';
import { saveBinaryResponse } from '../utils/binary-detection.ts';
import { maskPrompt, getSessionRuntime, maskingSettingsFingerprint } from './masking-hook.ts';
import { maskImageForEgress } from './masking-media.ts';
import {
  traceCompaction,
  traceReply,
  traceRequest,
  traceTool,
  traceToolEgress,
  type TraceDrillDownEnd,
  type TraceDrillDownEvent,
  type TraceDrillDownStart,
} from './trace-hook.ts';
import { spanIdentity } from './trace-store.ts';
import type { TraceToolCallSnapshot, TraceToolSnapshot } from './model-input-trace.ts';
import { PI_BUILTIN_TOOL_NAMES } from './backend/pi/constants.ts';

// ============================================================
// PiAgent Implementation
// ============================================================

/** Backend-executed session tools currently supported by PiAgent. */
export const PI_BACKEND_SESSION_TOOL_NAMES = new Set<string>([
  'call_llm',
  'spawn_session',
  'browser_tool',
  'device_tool',
  'drawio_tool',
  'xmind_tool',
  'markdown_tool',
  'html_tool',
  'asr_tool',
  'tts_tool',
  'audio_tool',
  'recording_tool',
  'video_tool',
  'understand_tool',
  'docx_tool',
  'xlsx_tool',
  'pptx_tool',
  'pdf_tool',
  'convert_tool',
  'computer_tool',
  'android_tool',
]);

/**
 * Which command table a pane tool name runs — the doors, in one place.
 *
 * One command table per door: `browser_tool` for the window itself, `recording_tool` for a
 * recording's frames. A name not in here is not a pane tool at all, and falls through to the
 * registry below.
 */
/**
 * One dispatcher, six doors. The only thing a door changes is which commands it answers, and
 * the dispatcher is where that is enforced (`doorRefusal`), so the name is all that travels.
 */
function officeDoor(toolName: string) {
  return (args: Parameters<typeof executeOfficeToolCommand>[0]) => executeOfficeToolCommand({ ...args, tool: toolName })
}

/** The mind-map door takes the same command context but needs no browser pane. */
async function xmindDoor(args: Parameters<typeof executeBrowserToolCommand>[0]) {
  const result = await executeXmindToolCommand({
    command: args.command,
    workspaceRootPath: args.workspaceRootPath,
    sessionId: args.sessionId,
    projectId: args.projectId,
    sessionWorkingDirectory: args.sessionWorkingDirectory,
  })
  return {
    output: result.output,
    appendReleaseHint: false,
    // `render` on this backend: the picture is saved into the session folder and pointed at with
    // an `image-preview` block — the same way the pane doors show a screenshot.
    ...(result.image
      ? {
          image: {
            data: result.image.data,
            mimeType: 'image/png' as const,
            sizeBytes: result.image.sizeBytes,
          },
        }
      : {}),
  }
}

const PANE_TOOL_EXECUTORS: Record<string, typeof executeBrowserToolCommand> = {
  browser_tool: executeBrowserToolCommand,
  drawio_tool: executeDrawioToolCommand,
  xmind_tool: xmindDoor,
  docx_tool: officeDoor('docx_tool'),
  xlsx_tool: officeDoor('xlsx_tool'),
  pptx_tool: officeDoor('pptx_tool'),
  pdf_tool: officeDoor('pdf_tool'),
  convert_tool: officeDoor('convert_tool'),
  markdown_tool: executeMarkdownToolCommand,
  html_tool: executeHtmlToolCommand,
  asr_tool: executeAsrToolCommand,
  tts_tool: executeTtsToolCommand,
  recording_tool: executeRecordingToolCommand,
  video_tool: executeVideoToolCommand,
};

/**
 * Map a transport `err.code` to an agent-facing string for `browser_tool` failures.
 * Returns null for unknown codes so callers can fall back to the raw `err.message`.
 *
 * Receiver-side check: keyed on `err.code === 'X'`, never `instanceof CodedError` —
 * the transport reconstructs a plain `Error` with `.code` attached.
 */
function mapBrowserToolErrorCode(code: string): string | null {
  switch (code) {
    case 'BROWSER_NO_CAPABLE_CLIENT':
    case 'CAPABILITY_UNAVAILABLE':
      return 'No connected desktop client supports browser tools, or no client is currently connected. ' +
        'Ask the user to open this workspace from the Craft Agent desktop app.';
    case 'CLIENT_DISCONNECTED':
      return 'The desktop client that owned this browser session disconnected. ' +
        'Ask the user to reconnect and retry.';
    case 'CLIENT_REQUEST_TIMEOUT':
      return 'Browser operation timed out (>30s). The desktop client may be unresponsive.';
    case 'BROWSER_INSTANCE_NOT_OWNED':
      return 'That browser instance ID is not in this workspace. ' +
        'Use `windows` to list the windows here, or `open` to open one.';
    case 'BROWSER_REMOTE_UPLOAD_NOT_SUPPORTED':
      return 'File upload from a remote agent is not supported. ' +
        'Ask the user to attach the file to the session.';
    case 'BROWSER_REMOTE_EVALUATE_BLOCKED':
      return 'JavaScript evaluation is disabled on this desktop client. ' +
        'Ask the user to enable it in settings.';
    case 'BROWSER_REMOTE_FETCH_BLOCKED':
      return 'Fetching a url through this desktop client\'s browser session is disabled for remote ' +
        'agents. Ask the user to enable it in settings.';
    default:
      return null;
  }
}

/**
 * Best-effort Mach-O architecture of a runtime binary, via `file(1)`.
 *
 * Returns 'arm64' | 'x64' for a single-arch executable, or null when the
 * architecture is irrelevant/unknown: a fat (universal) binary runs natively on
 * either arch, and a non-Mach-O file (script, missing file) is not ours to
 * judge. Only ever called on macOS.
 */
function runtimeBinaryArch(path: string): 'arm64' | 'x64' | null {
  try {
    const out = execFileSync('/usr/bin/file', ['-b', path], { encoding: 'utf8' }).toLowerCase();
    if (out.includes('universal')) return null;
    const x64 = out.includes('x86_64');
    const arm = out.includes('arm64');
    if (x64 && !arm) return 'x64';
    if (arm && !x64) return 'arm64';
    return null;
  } catch {
    return null;
  }
}

interface PendingEphemeralRequest<T> {
  resolve(value: T): void;
  reject(error: Error): void;
  timeout: ReturnType<typeof setTimeout>;
}

/** A mini completion: the text, plus the token counts when the subprocess reports them. */
interface MiniCompletionResult {
  text: string | null;
  inputTokens?: number;
  outputTokens?: number;
}

/**
 * Same surface, in the same order.
 *
 * The per-turn filters only add or remove a door and rewrite one description, so names and
 * descriptions are enough to tell whether re-registering would change anything.
 */
function sameSessionToolDefs(a: readonly SessionToolProxyDef[], b: readonly SessionToolProxyDef[]): boolean {
  if (a.length !== b.length) return false
  return a.every((def, index) => {
    const other = b[index]
    return !!other && def.name === other.name && def.description === other.description
  })
}

/**
 * Backend implementation using the Pi coding agent SDK via subprocess.
 *
 * Spawns a pi-agent-server subprocess and communicates via JSONL protocol.
 * Extends BaseAgent for common functionality (permission mode, source management,
 * planning heuristics, config watching, usage tracking).
 */
export class PiAgent extends BaseAgent {
  protected backendName = 'Craft Agents Backend';

  // ============================================================
  // Subprocess State
  // ============================================================

  // Subprocess process handle
  private subprocess: ChildProcess | null = null;
  private readline: ReadlineInterface | null = null;
  private subprocessReady: Promise<void> | null = null;
  private subprocessReadyResolve: (() => void) | null = null;
  private subprocessReadyReject: ((error: Error) => void) | null = null;
  // A spawn in progress. Concurrent `ensureSubprocess` callers share it so credential
  // resolution (which awaits) can't let two children race for the same agent.
  private spawnInFlight: Promise<void> | null = null;
  // Session-scoped proxy defs last registered with the subprocess. Kept so the
  // per-turn pool registration can re-send the whole surface (see
  // registerProxyToolsWithSubprocess).
  private subprocessSessionToolDefs: SessionToolProxyDef[] | null = null;

  // Pi session ID (managed by subprocess, reported back)
  private piSessionId: string | null = null;

  // Callback server port (managed by subprocess)
  private callbackPort: number = 0;

  // State
  private _isProcessing: boolean = false;
  /** Request id of this turn's trace, when tracing is on. */
  private currentTraceRequestId: string | undefined
  /** When the request was sent, so a failed turn's reply can carry its duration. */
  private traceTurnStartedAt: number | undefined
  /** Tools that started in this turn and have not reported a result yet. */
  private traceTools = new Map<string, { toolName: string; startedAt: number; input?: unknown }>()
  /** Tool calls whose egress has already been recorded, so a re-emitted start is not a second send. */
  private traceEgressSent = new Set<string>()
  /**
   * Arguments per tool call, as written by the model and as handed to the tool.
   *
   * PreToolUse is the only place both forms exist; the pair is kept until the result arrives
   * so the `tool` entry carries the same request the egress entry does.
   */
  private traceToolInputs = new Map<string, { actual: unknown; masked?: unknown }>()
  /** Raw tool results, before masking; the mask round-trip is the only place they still exist. */
  private traceToolResults = new Map<string, unknown>()
  /** This turn's finished calls, embedded into the next user turn's request record. */
  private tracePreviousToolCalls: TraceToolCallSnapshot[] = []
  private abortReason?: AbortReason;
  /** Aborted when the current turn stops; tool checks started in the turn watch it. */
  private turnAbort = new AbortController();

  // Event adapter
  private adapter: PiEventAdapter;

  // Event queue for streaming (AsyncGenerator pattern over subprocess JSONL)
  private eventQueue = new EventQueue();

  /**
   * Abort handshake. Set when an abort is sent to the subprocess, resolved by
   * its `abort_settled` reply. `chatImpl` awaits it before resetting the queue,
   * because the aborted run's trailing events (message_end error, agent_end)
   * would otherwise land in the *new* turn and close it before the model answers
   * — exactly what "send now" on a queued message used to do.
   */
  private abortSettlePromise: Promise<void> | null = null;
  private resolveAbortSettle: (() => void) | null = null;
  private abortSettleTimer: ReturnType<typeof setTimeout> | null = null;
  private static readonly ABORT_SETTLE_TIMEOUT_MS = 2_500;

  // Error deduplication — suppress identical consecutive errors after a threshold
  // to prevent a broken subprocess from flooding the user's session.
  private lastSubprocessError: string | null = null;
  private subprocessErrorRepeatCount = 0;
  private static readonly MAX_IDENTICAL_SUBPROCESS_ERRORS = 3;

  // Pinned system-prompt components. Claude already pins these for SDK resume
  // consistency; Pi gets the same behavior so preferences/project context do
  // not silently mutate the cached system prefix mid-session.
  private pinnedPreferencesPrompt: string | null = null;
  private pinnedIncludeCoAuthoredBy: boolean | null = null;
  private pinnedProjectContext: ProjectPromptContext | null = null;
  // Which drift notices this session has already emitted. Per-kind rather than a single
  // flag: each kind has its own exit (see core/prompt-drift.ts), so each is said once.
  private readonly promptDrift = new PromptDriftNotices();

  /**
   * Look up the session's bound project once. The project block and the spec block
   * both build from this single load, so the two can never disagree about where the
   * session's project lives. Mirrors ClaudeAgent.loadBoundProject — safe to call on
   * every turn since the project config file is small.
   */
  private loadBoundProject(): LoadedProject | null {
    const projectId = this.config.session?.projectId;
    if (!projectId) return null;

    try {
      return loadProjectById(this.config.workspace.rootPath, projectId);
    } catch (error) {
      this.debug(`[resolveProjectContext] Failed to load project ${projectId}: ${error instanceof Error ? error.message : error}`);
      return null;
    }
  }

  /** Snapshot a loaded project for system-prompt injection. */
  private buildProjectPromptContext(project: LoadedProject): ProjectPromptContext {
    const root = this.config.workspace.rootPath;
    const slug = project.config.slug;
    return {
      name: project.config.name,
      description: project.config.description,
      details: project.config.details,
      assetsPath: getProjectAssetsPath(root, slug),
      assets: listProjectAssets(root, slug).map((a) => ({
        filename: a.filename,
        mimeType: a.mimeType,
        sizeBytes: a.sizeBytes,
      })),
      memoryPath: getProjectMemoryPath(root, slug),
      memoryContent: loadProjectMemory(root, slug) ?? undefined,
    };
  }

  private resetSubprocessErrorDedup(): void {
    this.lastSubprocessError = null;
    this.subprocessErrorRepeatCount = 0;
  }

  /**
   * Reject a pending `subprocessReady` await.
   *
   * No-op once the child has reported `ready` (the reject handle is cleared at
   * that point), so a normal exit after a successful startup is unaffected. Used
   * to surface a startup failure (spawn error or an exit before `ready`) as a
   * fast, clear error instead of hanging until the caller's own timeout.
   */
  private failSubprocessStartup(error: Error): void {
    const reject = this.subprocessReadyReject;
    if (!reject) return;
    this.subprocessReadyResolve = null;
    this.subprocessReadyReject = null;
    reject(error);
  }

  private clearPinnedPromptSnapshot(): void {
    this.pinnedPreferencesPrompt = null;
    this.pinnedIncludeCoAuthoredBy = null;
    this.pinnedProjectContext = null;
    this.promptDrift.reset();
  }

  // Ring buffer of recent subprocess stderr. Always on (independent of CRAFT_DEBUG)
  // so that connection-test and other failures can surface what the subprocess
  // actually said, instead of a bare "timed out" with no context.
  private stderrBuffer: string[] = [];
  private stderrBufferBytes = 0;
  private static readonly STDERR_BUFFER_MAX_BYTES = 8 * 1024;
  /** How much of the stderr tail a mid-run crash message carries (kept short so the UI stays readable). */
  private static readonly MAX_CRASH_STDERR_CHARS = 2000;

  private recordStderr(chunk: string): void {
    if (!chunk) return;
    // If a single chunk is larger than the cap, keep only its tail so the
    // buffer always holds the most-recent output even in pathological cases.
    const effective = chunk.length > PiAgent.STDERR_BUFFER_MAX_BYTES
      ? chunk.slice(chunk.length - PiAgent.STDERR_BUFFER_MAX_BYTES)
      : chunk;
    this.stderrBuffer.push(effective);
    this.stderrBufferBytes += effective.length;
    // Drop oldest chunks until we're back under the cap, but always keep at
    // least one entry so a single-chunk tail survives.
    while (this.stderrBufferBytes > PiAgent.STDERR_BUFFER_MAX_BYTES && this.stderrBuffer.length > 1) {
      const dropped = this.stderrBuffer.shift()!;
      this.stderrBufferBytes -= dropped.length;
    }
  }

  /** Returns the most recent subprocess stderr output (up to ~8KB). Empty string if nothing captured. */
  getRecentStderr(): string {
    return this.stderrBuffer.join('');
  }

  // Pending permission requests (used by handlePreToolUseRequest for ask-mode prompting)
  private pendingPermissions: Map<string, {
    resolve: (allowed: boolean) => void;
    toolName: string;
    /** What "Always Allow" stores, as computed by the permission check. */
    remember?: PermissionRemember;
  }> = new Map();

  // Pending tool executions (correlation map for subprocess tool_execute_request -> main process -> tool_execute_response)
  private pendingToolExecutions: Map<string, {
    resolve: (result: { content: string; isError: boolean }) => void;
    reject: (error: Error) => void;
  }> = new Map();

  // Pending utility requests own their timeout handles so every terminal path
  // (result, error, timeout, exit, teardown) can release the timer immediately.
  private pendingMiniCompletions = new Map<string, PendingEphemeralRequest<MiniCompletionResult>>();

  // Separate from pendingMiniCompletions because the payload shape differs:
  // queryLlm returns a full LLMQueryResult, not just text.
  private pendingLlmQueries = new Map<string, PendingEphemeralRequest<LLMQueryResult>>();

  // Pending ensure_session_ready requests (branch preflight handshake)
  private pendingEnsureSessionReady: Map<string, {
    resolve: (sessionId: string | null) => void;
    reject: (error: Error) => void;
  }> = new Map();

  // Invalidates a manual compact continuation if stop/dispose wins its await.
  private compactionEpoch = 0;

  // Host-side deadline for a manual compact RPC. GPT-backed compactions on large
  // conversations legitimately take 60-120 s (one blocking summary call, no
  // progress stream); 5 min covers realistic cases. Overridable for tests.
  private compactTimeoutMs = 300_000;

  // Pending compact requests (manual compaction RPC)
  private pendingCompactions: Map<string, {
    resolve: (result: PiCompactResult) => void;
    reject: (error: Error) => void;
  }> = new Map();

  // Pending auto-compaction toggle requests
  private pendingAutoCompactionToggles: Map<string, {
    resolve: (enabled: boolean) => void;
    reject: (error: Error) => void;
  }> = new Map();

  // Pending runtime config updates (custom endpoint model capability refresh)
  private pendingRuntimeConfigUpdates: Map<string, {
    resolve: (updated: boolean) => void;
    reject: (error: Error) => void;
  }> = new Map();

  // Metadata captured before PreToolUse stripping, keyed by toolCallId.
  // This provides a deterministic bridge when side-channel metadata store misses.
  private preToolMetadataByCallId: Map<string, {
    intent?: string;
    displayName?: string;
    capturedAt: number;
  }> = new Map();

  // Pool reference for convenience (from this.config.mcpPool)
  private get mcpPool(): McpClientPool | undefined { return this.config.mcpPool; }

  // Cached session tool context (lazy-created on first session tool call)
  private _sessionToolContext: SessionToolContext | null = null;

  // RPC request counter for unique IDs
  private rpcIdCounter: number = 0;

  // OAuth token refresh (ChatGPT Plus)
  /**
   * @deprecated Use onBackendAuthRequired (inherited from BaseAgent) instead.
   * Kept as a getter/setter alias for backward compatibility.
   */
  get onChatGptAuthRequired(): ((reason: string) => void) | null {
    return this.onBackendAuthRequired;
  }
  set onChatGptAuthRequired(cb: ((reason: string) => void) | null) {
    this.onBackendAuthRequired = cb;
  }
  private tokenRefreshInProgress: Promise<void> | null = null;

  // Global mutex: keyed by connectionSlug so multiple PiAgent instances
  // sharing the same connection don't race concurrent token refreshes.
  private static globalRefreshMutex: Map<string, Promise<void>> = new Map();

  // ============================================================
  // Constructor
  // ============================================================

  constructor(config: BackendConfig) {
    const resolvedModel = config.model || '';
    const modelDef = getModelById(resolvedModel);
    super(config, resolvedModel, modelDef?.contextWindow);

    this._supportsBranching = true;

    this.piSessionId = config.session?.sdkSessionId || null;
    this.adapter = new PiEventAdapter();
    if (modelDef?.contextWindow) {
      this.adapter.setContextWindow(modelDef.contextWindow);
    }
    if (config.miniModel) {
      this.adapter.setMiniModel(config.miniModel);
    }

    // Set session dir on adapter for concurrent-safe toolMetadataStore lookups
    if (config.session?.id && config.workspace.rootPath) {
      this.adapter.setSessionDir(join(config.workspace.rootPath, 'sessions', config.session.id));
    }

    // Wire the adapter's async recovery fallbacks into the event queue. They
    // fire when the SDK doesn't follow through on a recovery it announced:
    // no compaction_start after a held overflow agent_end (e.g.
    // _overflowRecoveryAttempted was already true), or no auto_retry_start /
    // retried agent_start after an agent_end { willRetry: true }. They run
    // outside adaptEvent() so they can't yield through the generator —
    // instead, they call these callbacks to enqueue the parked error and
    // terminate the iterator.
    this.adapter.setRecoveryFallbackHandlers(
      (event) => this.eventQueue.enqueue(event),
      () => this.eventQueue.complete(),
    );

    if (!config.isHeadless) {
      this.startConfigWatcher();
    }
  }

  /**
   * Guardrail: ensure every backend-mode session tool from core is implemented here.
   * This fails fast in development/CI instead of surfacing as runtime "Unknown session tool".
   */
  private assertBackendSessionToolParity(): void {
    const missing = [...SESSION_BACKEND_TOOL_NAMES].filter(
      (name) => !PI_BACKEND_SESSION_TOOL_NAMES.has(name),
    );

    if (missing.length > 0) {
      throw new Error(
        `PiAgent missing backend session tool implementations: ${missing.join(', ')}`,
      );
    }
  }

  /**
   * One picture, for `call_llm` and any path that carries an image outside the prompt text.
   *
   * The runtime is opened through the same per-session cache `maskPrompt` uses, so the map
   * and ids agree between the text and the picture.
   */
  protected async maskOutboundFileText(text: string): Promise<string> {
    const sessionDir = join(
      this.config.workspace.rootPath,
      'sessions',
      this.config.session?.id || this._sessionId,
    );
    const runtime = await getSessionRuntime(
      sessionDir,
      this.config.session?.masking ? this.config.session.masking : undefined,
    );
    if (!runtime) return text;
    const result = await runtime.maskText(text);
    return String(result.masked);
  }

  protected async maskOutboundImage(
    data: string,
    mimeType: string,
  ): Promise<{ data: string; mimeType: string }> {
    const sessionDir = join(
      this.config.workspace.rootPath,
      'sessions',
      this.config.session?.id || this._sessionId,
    );
    const runtime = await getSessionRuntime(
      sessionDir,
      this.config.session?.masking ? this.config.session.masking : undefined,
    );
    if (!runtime) return { data, mimeType };
    const masked = await maskImageForEgress(runtime, Buffer.from(data, 'base64'), mimeType);
    return { data: masked.data.toString('base64'), mimeType: masked.mimeType };
  }

  // ============================================================
  // Subprocess Management
  // ============================================================

  /**
   * Ensure the subprocess is spawned and ready.
   * Lazy initialization -- spawns on first use.
   */
  private async ensureSubprocess(): Promise<void> {
    // `ready` is not the end of startup: the proxy-tool registration is written
    // after it. A caller that returns at `ready` can send a prompt while the
    // subprocess is still building its first session, which then sticks with an
    // incomplete tool surface for the whole conversation. Join the spawn itself.
    if (this.spawnInFlight) {
      await this.spawnInFlight;
      return;
    }

    if (this.subprocess && this.subprocessReady) {
      await this.subprocessReady;
      return;
    }

    // One spawn at a time: `spawnSubprocess` awaits credentials before it spawns, and two
    // callers arriving in that window used to spawn two children into one agent.
    if (!this.spawnInFlight) {
      const spawn = this.spawnSubprocess().finally(() => {
        // Only clear our own slot — a stop may have released it for a newer spawn.
        if (this.spawnInFlight === spawn) this.spawnInFlight = null;
      });
      this.spawnInFlight = spawn;
    }
    await this.spawnInFlight;
  }

  /**
   * Spawn the pi-agent-server subprocess and set up JSONL communication.
   */
  private async spawnSubprocess(): Promise<void> {
    // A wiring gap is knowable before anything is spawned. Check it first so the caller gets
    // the real cause instead of a child that starts, is killed after `ready`, and reports its
    // own SIGTERM as a startup failure.
    this.assertBackendSessionToolParity();

    // A new child must not inherit the previous spawn's session-tool snapshot:
    // the filters below are re-evaluated, and this also keeps a per-turn re-send
    // from firing before the new surface is known.
    this.subprocessSessionToolDefs = null;

    const runtime = getBackendRuntime(this.config);
    const piServerPath = runtime.paths?.piServer;
    if (!piServerPath) {
      throw new Error('piServerPath not configured. Cannot spawn Pi subprocess.');
    }

    const nodePath = runtime.paths?.node || process.execPath;
    const cwd = this.resolvedCwd();

    // Refuse a wrong-arch runtime (macOS) before it can fall into Rosetta.
    this.assertRuntimeArch(nodePath);

    this.debug(`Spawning Pi subprocess: ${nodePath} ${piServerPath}`);
    this.resetSubprocessErrorDedup();

    // Set up ready promise before spawning. It rejects (not only resolves) so a
    // runtime that never reaches `ready` — e.g. a packaged build that shipped
    // without the bundled Bun and fell back to the Electron binary — fails fast
    // with a clear cause instead of hanging until the caller's own timeout.
    this.subprocessReady = new Promise<void>((resolve, reject) => {
      this.subprocessReadyResolve = resolve;
      this.subprocessReadyReject = reject;
    });
    // Await *this* spawn's promise, not whatever `this.subprocessReady` points at later: a stop
    // or a newer spawn must not make this caller wait on (or report) someone else's child.
    const ready = this.subprocessReady;

    // Build session ID and session dir path upfront (used for spawn env + init command)
    const sessionId = this.config.session?.id || `agent-${Date.now()}`;
    const sessionDir = this.config.session
      ? join(this.config.workspace.rootPath, 'sessions', sessionId)
      : undefined;

    // Build spawn args — optionally preload the network interceptor
    // for tool metadata injection/capture across all API formats.
    const args = [piServerPath];
    const interceptorPath = runtime.paths?.interceptor;
    if (interceptorPath) {
      args.unshift('--require', interceptorPath);
    }

    // Resolve credentials before spawning so we can derive AWS env vars
    // from the same fetch that produces piAuth (single source of truth).

    // For Copilot OAuth: preemptively refresh the short-lived Copilot token
    // before fetching credentials, so getPiAuth() picks up a fresh token.
    // refreshAndPushTokens guards this.subprocess internally — safe to call pre-spawn.
    if (this.config.authType === 'oauth' && runtime.piAuthProvider === 'github-copilot') {
      const slug = this.config.connectionSlug || 'pi';
      const stored = await getCredentialManager().getLlmOAuth(slug);
      if (stored?.refreshToken && (!stored.expiresAt || stored.expiresAt < Date.now() + 5 * 60_000)) {
        this.debug('Copilot token expired or expiring soon — refreshing before session start');
        await this.refreshAndPushTokens();
      }
    }

    // Retrieve auth credentials for the subprocess.
    // Custom endpoint mode must NOT fall back to global API keys — keyless local endpoints
    // are valid, and non-local endpoints should fail explicitly instead of using unrelated creds.
    const piAuth = await this.getPiAuth();
    const isCustomEndpointMode = !!runtime.customEndpoint;
    const legacyApiKey = (!piAuth && !isCustomEndpointMode) ? await this.getApiKey() : undefined;
    if (isCustomEndpointMode && !piAuth) {
      this.debug('Custom endpoint mode: no provider credential configured, sending empty API key');
    }

    // Derive AWS env vars from the piAuth credential (single fetch, no race).
    const awsEnv = this.buildAwsEnv(piAuth, runtime);

    // When no bundled Bun resolves, the runtime resolver falls back to
    // process.execPath — which in a packaged Electron app is the Electron
    // binary. Electron must be told to behave as plain Node, otherwise it boots
    // a second app instance that never speaks our JSONL protocol. Scoped to the
    // Electron binary itself so a real Bun/Node path never receives it.
    const isElectronFallback = nodePath === process.execPath && typeof process.versions?.electron === 'string';
    if (isElectronFallback) {
      this.debug('No bundled Bun runtime resolved — running the Pi subprocess with the Electron binary as Node (ELECTRON_RUN_AS_NODE=1)');
    }

    // Spawn the subprocess
    const compileCache = resolvePiCompileCacheDir();
    const child = spawn(nodePath, args, {
      cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        ...getChildEnv(),
        ...(isElectronFallback ? { ELECTRON_RUN_AS_NODE: '1' } : {}),
        ...getProxyEnvVars(),
        ...this.config.envOverrides,
        ...awsEnv,
        // Parsing the bundle dominates startup; let Node reuse what it compiled last time.
        ...(compileCache ? { NODE_COMPILE_CACHE: compileCache } : {}),
        // Pass session dir for cross-process toolMetadataStore
        ...(sessionDir ? { CRAFT_SESSION_DIR: sessionDir } : {}),
        // Propagate debug mode
        CRAFT_DEBUG: (process.argv.includes('--debug') || process.env.CRAFT_DEBUG === '1') ? '1' : '0',
      },
    });

    this.subprocess = child;

    // Set up readline for JSONL parsing from stdout
    this.readline = createInterface({
      input: child.stdout!,
      crlfDelay: Infinity,
    });

    this.readline.on('line', (line: string) => {
      this.handleLine(line);
    });

    // Always capture stderr into a bounded ring buffer so callers (e.g. the
    // connection-test timeout path in factory.ts) can surface it on failure.
    // Keep the CRAFT_DEBUG-gated log for interactive dev work.
    child.stderr?.on('data', (data: Buffer) => {
      const text = data.toString();
      this.recordStderr(text);
      const trimmed = text.trim();
      if (trimmed) {
        this.debug(`[subprocess stderr] ${trimmed}`);
      }
    });

    // Handle subprocess exit. Exit is asynchronous, so a child we stopped can deliver its exit
    // event after a newer spawn has taken its place. That older child is already accounted for;
    // treating it as the live one failed the new child's startup with the old child's SIGTERM and
    // dropped the live child on the floor.
    child.on('exit', (code, signal) => {
      if (this.subprocess !== null && this.subprocess !== child) {
        this.debug(`Pi subprocess exited after being replaced: code=${code}, signal=${signal}`);
        return;
      }
      this.handleSubprocessExit(code, signal);
    });

    child.on('error', (error) => {
      this.debug(`Subprocess error: ${error.message}`);
      this.resetSubprocessErrorDedup();
      // Reject the startup promise so a caller awaiting `ready` fails fast with
      // the real cause (e.g. ENOENT/EACCES on the resolved runtime) rather than
      // hanging until its own timeout.
      this.failSubprocessStartup(new Error(
        `Failed to start the Pi runtime (${nodePath}): ${error.message}`,
      ));
      this.eventQueue.enqueue({ type: 'error', message: `Pi subprocess error: ${error.message}` });
      this.eventQueue.complete();
    });

    const sessionPath = this.config.session
      ? getSessionPath(this.config.workspace.rootPath, sessionId)
      : '';
    const plansFolderPath = getSessionPlansPath(this.config.workspace.rootPath, sessionId);
    const workingDirectory = this.config.session?.workingDirectory || cwd;

    // A stop can land while credentials are being resolved — before this child existed. The
    // stop already rejected `ready`, so don't hand the child an init nobody will answer for:
    // drop it and let the caller see the stop reason.
    if (this.subprocessReady !== ready) {
      this.debug('Pi subprocess stop requested during startup; discarding the new child');
      child.kill('SIGTERM');
      await ready;
      return;
    }

    // Send init command (flat structure matching subprocess InboundMessage type)
    this.send({
      type: 'init',
      apiKey: legacyApiKey || '',
      model: this._model,
      cwd,
      thinkingLevel: this._thinkingLevel,
      workspaceRootPath: this.config.workspace.rootPath,
      sessionId,
      sessionPath,
      workingDirectory,
      plansFolderPath,
      miniModel: this.config.miniModel,
      imageModel: this.config.imageModel,
      providerType: this.config.providerType,
      authType: this.config.authType,
      workspaceId: this.config.workspace.id,
      piAuth,
      baseUrl: runtime.baseUrl,
      customEndpoint: runtime.customEndpoint,
      customModels: runtime.customModels,
      // Branch params for Pi SDK session fork
      branchFromSdkSessionId: this.config.session?.branchFromSdkSessionId,
      branchFromSessionPath: this.config.session?.branchFromSessionPath,
      branchFromSdkTurnId: this.config.session?.branchFromSdkTurnId,
      // Which Pi session this conversation is attached to. Null after `/reset`
      // (the SDK id is deliberately cleared), which tells the subprocess to start
      // a new file instead of resuming the archived one by recency.
      resumeSessionId: this.piSessionId ?? undefined,
    });

    // Wait for this spawn to report ready
    await ready;
    this.debug('Pi subprocess is ready');

    // Register session-scoped tools as proxy tools in the subprocess.
    // These tools (SubmitPlan, config_validate, source auth, call_llm, etc.)
    // are executed in the main process when the LLM calls them.
    //
    // Send session tools and pool source tools as ONE message, and do it before
    // any RPC that can create a session. `set_auto_compaction` below calls
    // `ensureSession()` in the subprocess, so a registration sent after it would
    // be too late: the first session would be built without proxy tools, and a
    // late registration that arrives while that build is in flight used to be
    // swallowed for the life of the conversation.
    const sessionToolDefs = this.buildSessionToolDefs();
    this.subprocessSessionToolDefs = sessionToolDefs;
    this.registerProxyToolsWithSubprocess(sessionToolDefs);

    // Ensure auto-compaction is explicitly enabled for embedded sessions.
    // PI defaults this to enabled, but we set it proactively for clarity and resilience.
    try {
      const enabled = await this.sendSetAutoCompaction(true);
      this.debug(`PI auto-compaction enabled: ${enabled}`);
    } catch (error) {
      this.debug(`Failed to configure PI auto-compaction (continuing): ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * The proxy-tool surface this conversation should offer right now.
   *
   * Read per turn, not once at spawn: a switch turned on, a host capability, or the first
   * device/account changes what is offered; a switch turned off only does so after a compaction
   * release. The subprocess builds each prompt's tool list from the last registration, so this is
   * also what `refreshSessionToolDefs` re-sends.
   */
  private buildSessionToolDefs(): SessionToolProxyDef[] {
    const surface = getToolSurfaceState(this._sessionId);
    // The latched doors are on once something has existed; later pairing/account/speech changes
    // leave them on, so the definition stays put for the life of the conversation.
    // One shared filter decides the five gated doors, so the list this prompt registers and the
    // list the trace snapshots are the same list.
    const defs = filterSessionToolDefsForSurface(
      getSessionToolProxyDefs(
        Boolean(this.config.session?.projectId),
        surface.devices,
        // The two source families, latched like the rest: a source publishing its first resource
        // opens the door on the next prompt, and only compaction closes it again.
        { resources: surface.sourceResources, prompts: surface.sourcePrompts },
        getToolBriefCapabilities(),
      ),
      surface,
    );
    if (this.config.miniModel) {
      const callLlmDef = defs.find(d => d.name === 'mcp__session__call_llm');
      if (callLlmDef) {
        callLlmDef.description += `\n\nAnswers come from this session's fast model: ${this.config.miniModel}.`;
      }
    }

    return defs;
  }

  /**
   * Re-register the proxy tools when the surface differs from what the subprocess holds.
   *
   * Called before every prompt. The subprocess reads the last registration when it builds the
   * next prompt's tool list, so that prompt is exactly where a switch turned on (or a door released
   * by compaction) must appear — and a turn that changed nothing (pairing a device is not a
   * definition change) sends nothing extra.
   */
  private refreshSessionToolDefs(): void {
    // Before the spawn has computed the surface there is nothing to compare against; the spawn
    // registers it.
    if (!this.subprocessSessionToolDefs) return;
    const next = this.buildSessionToolDefs();
    if (sameSessionToolDefs(next, this.subprocessSessionToolDefs)) return;
    this.subprocessSessionToolDefs = next;
    this.registerProxyToolsWithSubprocess(next);
  }

  /**
   * Send one `register_tools` message carrying the whole proxy-tool surface:
   * session tools first, then pool source tools.
   *
   * A single message matters. Session tools used to be sent once at spawn and
   * pool tools once per turn, so a session built between the two could see
   * source tools without the session layer — and because the session tools were
   * never re-sent, that conversation stayed broken (`mcp__session__*` = 0).
   */
  private registerProxyToolsWithSubprocess(sessionToolDefs: SessionToolProxyDef[]): void {
    const poolDefs = this.mcpPool?.getProxyToolDefs() ?? [];
    this.send({
      type: 'register_tools',
      tools: [...sessionToolDefs, ...poolDefs],
    });
    this.debug(
      `Registered ${sessionToolDefs.length} session + ${poolDefs.length} MCP source tools with subprocess`,
    );
  }

  /**
   * Re-register the proxy-tool surface when the pool changes (called on every
   * `setSourceServers`, i.e. before each turn that has sources). Re-sending the
   * session tools alongside the pool tools is what heals a registration missed
   * during startup.
   */
  private registerPoolToolsWithSubprocess(): void {
    if (!this.mcpPool) return;
    const proxyDefs = this.mcpPool.getProxyToolDefs();
    if (proxyDefs.length === 0) return;

    // Never send pool tools alone: until the spawn has computed (and sent) the
    // session defs there is no complete surface to re-send.
    if (!this.subprocessSessionToolDefs) return;
    this.registerProxyToolsWithSubprocess(this.subprocessSessionToolDefs);
  }

  /**
   * Build structured Pi auth from connection config.
   * Returns a provider-aware credential object for the subprocess,
   * or null if no piAuthProvider is configured (falls back to legacy getApiKey).
   *
   * OAuth tokens from Craft (Claude Max, ChatGPT Plus, Copilot) are passed as
   * api_key type because they function as bearer tokens that the Pi SDK's provider
   * modules use directly. The OAuth exchange happens on the Craft side; by the time
   * it reaches Pi, it's just an access token.
   */
  private async getPiAuth(): Promise<{
    provider: string;
    credential:
      | { type: 'api_key'; key: string }
      | { type: 'oauth'; access: string; refresh: string; expires: number }
      | { type: 'iam'; accessKeyId: string; secretAccessKey: string; region?: string; sessionToken?: string }
  } | null> {
    const piAuthProvider = getBackendRuntime(this.config).piAuthProvider;
    if (!piAuthProvider) return null;

    try {
      const credentialManager = getCredentialManager();
      const slug = this.config.connectionSlug || 'pi';

      if (this.config.authType === 'oauth') {
        const oauth = await credentialManager.getLlmOAuth(slug);
        if (oauth?.accessToken) {
          // Copilot: pass full OAuth credential so the Pi SDK can derive the
          // correct API endpoint from the Copilot token's proxy-ep field.
          // The refresh token is the GitHub access token used to obtain fresh
          // Copilot tokens when they expire (~1 hour).
          if (piAuthProvider === 'github-copilot' && oauth.refreshToken) {
            this.debug(`Retrieved Copilot OAuth credential for Pi provider: ${piAuthProvider}`);
            return {
              provider: piAuthProvider,
              credential: {
                type: 'oauth',
                access: oauth.accessToken,
                refresh: oauth.refreshToken,
                expires: oauth.expiresAt ?? 0,
              },
            };
          }
          // Other OAuth providers: pass as api_key (bearer token)
          this.debug(`Retrieved OAuth access token for Pi provider: ${piAuthProvider}`);
          return {
            provider: piAuthProvider,
            credential: { type: 'api_key', key: oauth.accessToken },
          };
        }
      } else if (this.config.authType === 'iam_credentials') {
        // AWS IAM credentials — pass structured fields so the subprocess can
        // identify the credential type. Actual AWS env var injection happens
        // at spawn time (see spawnSubprocess) for proper process isolation.
        const iam = await credentialManager.getLlmIamCredentials(slug);
        if (iam) {
          this.debug(`Retrieved IAM credentials for Pi provider: ${piAuthProvider}`);
          return {
            provider: piAuthProvider,
            credential: {
              type: 'iam',
              accessKeyId: iam.accessKeyId,
              secretAccessKey: iam.secretAccessKey,
              region: iam.region,
              sessionToken: iam.sessionToken,
            },
          };
        }
      } else {
        // API key-based connections.
        // NOTE: authType === 'environment' (e.g. Bedrock with ~/.aws/credentials)
        // intentionally falls through here, finds no API key, and returns null.
        // The subprocess inherits process.env which contains the AWS credential chain.
        const apiKey = await credentialManager.getLlmApiKey(slug);
        if (apiKey) {
          this.debug(`Retrieved API key credential for Pi provider: ${piAuthProvider}`);
          return {
            provider: piAuthProvider,
            credential: { type: 'api_key', key: apiKey },
          };
        }
      }

      this.debug(`No credentials found for Pi provider: ${piAuthProvider}`);
      return null;
    } catch (error) {
      this.debug(`Failed to retrieve Pi auth: ${error}`);
      return null;
    }
  }

  /**
   * Build AWS environment variables from piAuth credentials for the subprocess.
   *
   * The Pi SDK's Bedrock provider reads from the AWS default credential chain
   * (env vars), not from Pi AuthStorage. We inject at spawn time so credentials
   * are scoped to the subprocess and don't leak to the main process.
   *
   * NOTE: IAM credentials (especially STS session tokens) are immutable after
   * spawn — they cannot be refreshed in a running subprocess. Long sessions
   * with temporary credentials (~1h STS tokens) will fail on expiry.
   */
  private buildAwsEnv(
    piAuth: Awaited<ReturnType<PiAgent['getPiAuth']>>,
    runtime: { piAuthProvider?: string },
  ): Record<string, string> {
    if (runtime.piAuthProvider !== 'amazon-bedrock') return {};

    const env: Record<string, string> = {};

    if (piAuth?.credential.type === 'iam') {
      env.AWS_ACCESS_KEY_ID = piAuth.credential.accessKeyId;
      env.AWS_SECRET_ACCESS_KEY = piAuth.credential.secretAccessKey;
      if (piAuth.credential.region) env.AWS_REGION = piAuth.credential.region;
      if (piAuth.credential.sessionToken) env.AWS_SESSION_TOKEN = piAuth.credential.sessionToken;
      this.debug('Injecting IAM credentials into subprocess env for AWS SDK');
    }

    // Defensive: force HTTP/1.1 for Bedrock. AWS SDK v3 defaults to HTTP/2
    // (NodeHttp2Handler) which can be incompatible with Bun/Electron runtimes.
    if (!process.env.AWS_BEDROCK_FORCE_HTTP1) {
      env.AWS_BEDROCK_FORCE_HTTP1 = '1';
    }

    return env;
  }

  /**
   * Refresh OAuth tokens and push updated credentials to the running subprocess.
   * Handles both Copilot (Pi SDK) and ChatGPT Plus token refresh.
   */
  private async refreshAndPushTokens(): Promise<void> {
    if (this.config.authType !== 'oauth') return;

    const slug = this.config.connectionSlug || 'pi';

    // Global mutex — if another PiAgent instance on the same connection slug
    // is already refreshing, just wait for that to finish and push the
    // (now-fresh) credentials to our subprocess.
    const existing = PiAgent.globalRefreshMutex.get(slug);
    if (existing) {
      this.debug(`Waiting on existing refresh for slug "${slug}"`);
      await existing;
      // The other instance refreshed the credential store — push to our subprocess
      if (this.subprocess) {
        const piAuth = await this.getPiAuth();
        if (piAuth) {
          this.send({ type: 'token_update', piAuth });
          this.debug('Pushed credentials refreshed by sibling instance');
        }
      }
      return;
    }

    const refreshPromise = (async () => {
      const piAuthProvider = getBackendRuntime(this.config).piAuthProvider;
      const credentialManager = getCredentialManager();
      const stored = await credentialManager.getLlmOAuth(slug);

      if (!stored?.refreshToken) {
        this.debug('No refresh token available — re-auth required');
        this.onBackendAuthRequired?.('No refresh token — please sign in again');
        return;
      }

      try {
        if (piAuthProvider === 'github-copilot') {
          // Copilot: refresh the short-lived Copilot token using the GitHub access token
          const { refreshGitHubCopilotToken } = await import('../auth/github-copilot.ts');
          const newCreds = await refreshGitHubCopilotToken(stored.refreshToken);
          await credentialManager.setLlmOAuth(slug, {
            accessToken: newCreds.access,
            refreshToken: newCreds.refresh,
            expiresAt: newCreds.expires,
          });
        } else {
          // ChatGPT Plus: use existing refresh utility
          const newTokens = await refreshChatGptTokens(stored.refreshToken);
          await credentialManager.setLlmOAuth(slug, {
            accessToken: newTokens.accessToken,
            idToken: newTokens.idToken,
            refreshToken: newTokens.refreshToken,
            expiresAt: newTokens.expiresAt,
          });
        }
        this.debug('Token refresh successful');

        // Push refreshed credentials to running subprocess
        if (this.subprocess) {
          const piAuth = await this.getPiAuth();
          if (piAuth) {
            this.send({ type: 'token_update', piAuth });
            this.debug('Pushed refreshed credentials to subprocess');
          }
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        this.debug(`Token refresh failed: ${msg}`);
        this.onBackendAuthRequired?.(`Token refresh failed: ${msg}`);
      }
    })();

    // Store in both instance and global mutex
    this.tokenRefreshInProgress = refreshPromise;
    PiAgent.globalRefreshMutex.set(slug, refreshPromise);

    try {
      await refreshPromise;
    } finally {
      this.tokenRefreshInProgress = null;
      // Only clear global if it's still our promise (no newer refresh started)
      if (PiAgent.globalRefreshMutex.get(slug) === refreshPromise) {
        PiAgent.globalRefreshMutex.delete(slug);
      }
    }
  }

  /**
   * Retrieve API key from the credential manager for subprocess injection.
   * Legacy fallback when piAuthProvider is not set.
   * The subprocess expects a single API key string (passed via init.apiKey).
   */
  private async getApiKey(): Promise<string | null> {
    try {
      const credentialManager = getCredentialManager();
      const slug = this.config.connectionSlug || 'pi';

      // Try LLM OAuth first (for OAuth-based connections)
      const oauth = await credentialManager.getLlmOAuth(slug);
      if (oauth?.accessToken) {
        this.debug('Retrieved API key from LLM OAuth');
        return oauth.accessToken;
      }

      // Try Anthropic API key
      const apiKey = await credentialManager.getApiKey();
      if (apiKey) {
        this.debug('Retrieved Anthropic API key');
        return apiKey;
      }

      this.debug('No API keys found for Pi agent');
      return null;
    } catch (error) {
      this.debug(`Failed to retrieve API key: ${error}`);
      return null;
    }
  }

  /** Answer the subprocess with the large-result filter installed in this process (`null` without one). */
  private async handleLargeResultGateRequest(msg: PiLargeResultGateRequest): Promise<void> {
    const excerpt = await askLargeResultFilter({
      text: msg.text,
      context: { toolName: msg.toolName, intent: msg.intent },
      budgetChars: msg.budgetChars,
      filePath: msg.filePath,
      sessionId: this.config.session?.id,
    });
    const response: PiLargeResultGateResponse = { type: 'large_result_gate_response', requestId: msg.requestId, excerpt };
    this.send({ ...response });
  }

  /**
   * Send a JSONL command to the subprocess stdin.
   */
  private send(cmd: Record<string, unknown>): void {
    if (!this.subprocess?.stdin?.writable) {
      this.debug('Cannot send to subprocess: stdin not writable');
      return;
    }
    const line = JSON.stringify(cmd);
    this.subprocess.stdin.write(line + '\n');
  }

  /**
   * Parse a JSONL line from subprocess stdout and dispatch by type.
   */
  private handleLine(line: string): void {
    if (!line.trim()) return;

    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(line);
    } catch {
      this.debug(`Invalid JSONL from subprocess: ${line.slice(0, 200)}`);
      return;
    }

    const type = msg.type as string;

    if (type !== 'error') {
      this.resetSubprocessErrorDedup();
    }

    switch (type) {
      case 'ready':
        // Subprocess initialized, callback server listening
        this.callbackPort = (msg.callbackPort as number) || 0;
        if (msg.sessionId) {
          this.piSessionId = msg.sessionId as string;
          this.config.onSdkSessionIdUpdate?.(this.piSessionId!);
        }
        this.subprocessReadyResolve?.();
        // Clear both handles: startup succeeded, so a later exit must not be
        // reported as a startup failure.
        this.subprocessReadyResolve = null;
        this.subprocessReadyReject = null;
        break;

      case 'event':
        // Pi SDK event -- forward through PiEventAdapter
        this.handleSubprocessEvent(msg.event as Record<string, unknown>);
        break;

      case 'pre_tool_use_request':
        // Subprocess needs permission check + transforms before tool execution
        this.handlePreToolUseRequest(msg as {
          requestId: string;
          toolName: string;
          toolCallId?: string;
          input: Record<string, unknown>;
        });
        break;

      case 'mask_tool_result_request':
        // Subprocess has a tool result and the session has masking on; the map lives here.
        void this.handleMaskToolResultRequest(msg as {
          requestId: string;
          toolCallId?: string;
          content: Array<Record<string, unknown>>;
        });
        break;

      case 'large_result_gate_request':
        // Subprocess asks whether a large tool result needs a summary (toggle `largeResults`)
        void this.handleLargeResultGateRequest(msg as unknown as PiLargeResultGateRequest);
        break;

      case 'tool_execute_request':
        // Subprocess wants main process to execute a proxy tool (MCP/API/session)
        this.handleToolExecuteRequest(msg as {
          requestId: string;
          toolName: string;
          args: Record<string, unknown>;
        });
        break;

      case 'session_tool_completed':
        // Session MCP tool completed -- fire callbacks (SubmitPlan, auth, etc.)
        this.handleSessionToolCompleted(msg);
        break;

      case 'mini_completion_result':
        // Response to a mini_completion request
        this.handleMiniCompletionResult(msg);
        break;

      case 'llm_query_result': {
        // Response to an llm_query request. A result arriving after host timeout
        // has no pending entry and is intentionally ignored.
        const id = msg.id as string;
        const pending = this.takePendingEphemeral(this.pendingLlmQueries, id);
        if (pending) {
          const result = msg.result as LLMQueryResult | null;
          if (result) {
            pending.resolve(result);
          } else {
            const errorMessage = typeof msg.errorMessage === 'string' ? msg.errorMessage : 'llm_query failed';
            pending.reject(new Error(errorMessage));
          }
        }
        break;
      }

      case 'ensure_session_ready_result':
        // Response to an ensure_session_ready request
        this.handleEnsureSessionReadyResult(msg);
        break;

      case 'compact_result':
        // Response to a compact request
        this.handleCompactResult(msg);
        break;

      case 'set_auto_compaction_result':
        // Response to an auto-compaction toggle request
        this.handleSetAutoCompactionResult(msg);
        break;

      case 'update_runtime_config_result':
        // Response to a runtime config refresh request
        this.handleRuntimeConfigUpdateResult(msg);
        break;

      case 'session_id_update':
        // Pi session ID changed
        if (msg.sessionId) {
          this.piSessionId = msg.sessionId as string;
          this.config.onSdkSessionIdUpdate?.(this.piSessionId!);
        }
        break;

      case 'abort_settled':
        // The interrupted run has finished unwinding; a new turn may start.
        this.completeAbortSettle('subprocess');
        break;

      case 'error': {
        const errorCode = typeof msg.code === 'string' ? msg.code : undefined;
        const rawMessage = String(msg.message || 'Unknown subprocess error');

        this.debug(`Subprocess error${errorCode ? ` (${errorCode})` : ''}: ${rawMessage}`);
        const errorMsg = rawMessage.toLowerCase();

        // Detect auth errors and attempt token refresh for OAuth connections
        if (this.config.authType === 'oauth' && (
          errorMsg.includes('401') ||
          errorMsg.includes('421') ||
          errorMsg.includes('unauthorized') ||
          errorMsg.includes('misdirected') ||
          (errorMsg.includes('token') && errorMsg.includes('expired')) ||
          errorMsg.includes('authentication')
        )) {
          this.debug('Auth error detected from subprocess, attempting token refresh');
          this.refreshAndPushTokens().catch(err => {
            this.debug(`Token refresh after auth error failed: ${err}`);
          });
        }

        const requestId = typeof msg.id === 'string' ? msg.id : undefined;

        // Utility errors are request-scoped. A late error for a timed-out query
        // must not reject another concurrent query that is still healthy.
        if (errorCode === 'mini_completion_error') {
          if (requestId) {
            this.takePendingEphemeral(this.pendingMiniCompletions, requestId)
              ?.reject(new Error(rawMessage));
          } else {
            // Compatibility fallback for an older subprocess without error ids.
            this.rejectPendingEphemeralMap(this.pendingMiniCompletions, new Error(rawMessage));
          }
          this.debug('Ignoring mini_completion_error subprocess error in chat stream');
          break;
        }
        if (errorCode === 'llm_query_error') {
          if (requestId) {
            this.takePendingEphemeral(this.pendingLlmQueries, requestId)
              ?.reject(new Error(rawMessage));
          } else {
            // Compatibility fallback for an older subprocess without error ids.
            this.rejectPendingEphemeralMap(this.pendingLlmQueries, new Error(rawMessage));
          }
          this.debug('Ignoring llm_query_error subprocess error in chat stream');
          break;
        }

        // An unscoped subprocess failure invalidates all outstanding utility work.
        this.rejectAllPendingEphemeral(new Error(rawMessage));

        // Reject pending ensure_session_ready requests (used by branch preflight)
        for (const [id, pending] of this.pendingEnsureSessionReady) {
          pending.reject(new Error(rawMessage));
          this.pendingEnsureSessionReady.delete(id);
        }

        // Reject pending compact/toggle requests
        for (const [id, pending] of this.pendingCompactions) {
          pending.reject(new Error(rawMessage));
          this.pendingCompactions.delete(id);
        }
        for (const [id, pending] of this.pendingAutoCompactionToggles) {
          pending.reject(new Error(rawMessage));
          this.pendingAutoCompactionToggles.delete(id);
        }
        for (const [id, pending] of this.pendingRuntimeConfigUpdates) {
          pending.reject(new Error(rawMessage));
          this.pendingRuntimeConfigUpdates.delete(id);
        }

        // Suppress repeated identical errors to prevent a broken subprocess
        // from flooding the user's session (e.g. EFAULT loop).
        if (rawMessage === this.lastSubprocessError) {
          this.subprocessErrorRepeatCount++;
          if (this.subprocessErrorRepeatCount > PiAgent.MAX_IDENTICAL_SUBPROCESS_ERRORS) {
            this.debug(`Suppressing repeated subprocess error (${this.subprocessErrorRepeatCount}x): ${rawMessage}`);
            break;
          }
        } else {
          this.lastSubprocessError = rawMessage;
          this.subprocessErrorRepeatCount = 1;
        }

        const parsed = parseError(new Error(rawMessage));
        if (parsed.code !== 'unknown_error') {
          this.eventQueue.enqueue({ type: 'typed_error', error: parsed });
        } else {
          this.eventQueue.enqueue({
            type: 'error',
            message: `Pi subprocess error: ${rawMessage}`,
          });
        }

        // Note: The subprocess should follow this with a synthetic agent_end event
        // which will call eventQueue.complete(). If it doesn't, handleSubprocessExit()
        // will complete the queue when the process exits.
        break;
      }

      default:
        this.debug(`Unknown subprocess message type: ${type}`);
    }
  }

  // ============================================================
  // Abort handshake (see abortSettlePromise)
  // ============================================================

  /**
   * Start waiting for the subprocess to finish unwinding an abort. Called right
   * after `{ type: 'abort' }` is sent, so the wait covers the very next turn.
   */
  private armAbortSettle(): void {
    this.clearAbortSettle(true);
    // Nothing is running that could emit trailing events (and nothing to answer
    // the handshake) — the next turn may start immediately.
    if (!this.subprocess) return;
    this.abortSettlePromise = new Promise<void>((resolve) => {
      this.resolveAbortSettle = resolve;
    });
    this.abortSettleTimer = setTimeout(() => {
      this.completeAbortSettle('timeout');
    }, PiAgent.ABORT_SETTLE_TIMEOUT_MS);
  }

  /** Resolve the handshake — the interrupted run can no longer emit events. */
  private completeAbortSettle(why: string): void {
    if (this.abortSettleTimer) {
      clearTimeout(this.abortSettleTimer);
      this.abortSettleTimer = null;
    }
    const resolve = this.resolveAbortSettle;
    this.resolveAbortSettle = null;
    this.abortSettlePromise = null;
    if (resolve) {
      this.debug(`Abort settled (${why})`);
      resolve();
    }
  }

  /**
   * Drop the handshake without waiting for the subprocess (teardown, exit).
   * `releaseWaiters` resolves a chat that is already awaiting it so it is never
   * stranded.
   */
  private clearAbortSettle(releaseWaiters = true): void {
    const resolve = this.resolveAbortSettle;
    this.resolveAbortSettle = null;
    this.abortSettlePromise = null;
    if (this.abortSettleTimer) {
      clearTimeout(this.abortSettleTimer);
      this.abortSettleTimer = null;
    }
    if (releaseWaiters && resolve) resolve();
  }

  /** True while an aborted run may still deliver its trailing events. */
  private get isAbortSettling(): boolean {
    return this.resolveAbortSettle !== null;
  }

  /**
   * Does this event end (or poison with an error) the run that was interrupted?
   * Only these are discarded while the abort is still settling.
   */
  private isInterruptedRunEnding(eventType: string, event: Record<string, unknown>): boolean {
    if (eventType === 'agent_end') return true
    if (eventType === 'message_end') {
      const message = event.message as { stopReason?: string } | undefined
      return message?.stopReason === 'error'
    }
    return false
  }

  /**
   * Wait (bounded) for the previous abort to settle. A no-op when no abort is in
   * flight; never throws, so a wedged subprocess cannot block the next turn
   * forever — `abortSettleTimer` releases the wait.
   */
  private async awaitAbortSettle(): Promise<void> {
    const pending = this.abortSettlePromise;
    if (!pending) return;
    try {
      await pending;
    } catch {
      // The promise only ever resolves; keep the guard for safety.
    }
  }

  /**
   * Forward a Pi SDK event from the subprocess through the event adapter.
   */
  private handleSubprocessEvent(event: Record<string, unknown>): void {
    // The subprocess sends Pi SDK AgentSessionEvent objects serialized as JSON.
    // Feed them through PiEventAdapter to convert to Craft AgentEvents.

    // Detect session MCP tool completions (same pattern as in-process version)
    const eventType = event.type as string;

    // An interrupted run keeps talking for a few hundred ms after the abort:
    // message_end carrying the abort error, then agent_end. Those two are the
    // turn's ending, and the stream has no turn identity — forwarded after a new
    // turn has begun, they close *that* turn (agent_end → eventQueue.complete())
    // or paint a red error into it before the model ever answers. Everything else
    // (a tool_result that was still in flight, usage counts) stays harmless: the
    // queue is reset before the new turn starts, or the old loop still consumes
    // it, so it is let through.
    if (this.isAbortSettling && this.isInterruptedRunEnding(eventType, event)) {
      this.debug(`Dropping "${eventType}" from the interrupted run (abort not settled)`);
      return;
    }
    // A compaction boundary is its own span. The SDK reports the summary and the token counts,
    // and the history it summarized was already masked in the subprocess, so the text is stored
    // as it was produced.
    if (eventType === 'compaction_end' && event.aborted !== true) {
      const trigger = event.reason === 'manual' ? 'manual' : 'auto';
      const result = event.result as {
        tokensBefore?: number;
        estimatedTokensAfter?: number;
        summary?: string;
      } | undefined;
      void traceCompaction(
        { sessionDir: this.traceSessionDir(), backend: 'pi', ...this.traceIdentity() },
        {
          ...(trigger === 'auto' && this.currentTraceRequestId
            ? { parentRequestId: this.currentTraceRequestId }
            : {}),
          trigger,
          ...(result?.tokensBefore !== undefined ? { tokensBefore: result.tokensBefore } : {}),
          ...(result?.estimatedTokensAfter !== undefined ? { tokensAfter: result.estimatedTokensAfter } : {}),
          ...(result?.summary ? { summary: result.summary } : {}),
        },
      );
    }

    // Manual /compact uses an RPC-owned generator rather than the event queue.
    // Its SDK end arrives before compact_result; only the correlated response
    // may report success (including after a timeout/stop discarded the request).
    if (eventType === 'compaction_end' && event.reason === 'manual') return;

    // Trace the answer, filed under this turn's request. Only a completed assistant message:
    // an interrupted one carries stopReason 'error' and is recorded as such.
    if (eventType === 'message_end') {
      const msg = event.message as {
        role?: string
        stopReason?: string
        usage?: { input: number; output: number; cacheRead: number; cacheWrite: number }
      } | undefined;
      if (msg?.role === 'assistant') {
        // `error` is a failed attempt; `aborted` / `length` are cut streams, not answers that
        // simply ran out of things to say.
        const status =
          msg.stopReason === 'error'
            ? 'error'
            : msg.stopReason === 'aborted' || msg.stopReason === 'length'
              ? 'truncated'
              : 'ok';
        // Time since the request was sent. A tool-calling assistant message closes one round,
        // not the turn, so this is the elapsed time to *this* reply; the last reply of the turn
        // reports the turn's total.
        const ms =
          this.traceTurnStartedAt !== undefined ? Date.now() - this.traceTurnStartedAt : undefined;
        void traceReply(
          {
            sessionDir: join(this.config.workspace.rootPath, 'sessions', this.config.session?.id || this._sessionId),
            backend: 'pi',
            ...this.traceIdentity(),
          },
          {
            requestId: this.currentTraceRequestId,
            message: event.message,
            status,
            ...(ms !== undefined ? { ms } : {}),
            ...(msg.stopReason ? { stopReason: msg.stopReason } : {}),
            ...(msg.usage
              ? { usage: { tokIn: msg.usage.input, tokOut: msg.usage.output, cacheRead: msg.usage.cacheRead, cacheWrite: msg.usage.cacheWrite } }
              : {}),
          },
        )
      }
    }
    let adaptedEvent = event;

    if (eventType === 'tool_execution_start') {
      const toolName = event.toolName as string;
      if (toolName?.startsWith('session__') || toolName?.startsWith('mcp__session__')) {
        // Session tool tracking is handled by the subprocess; it sends
        // session_tool_completed events when appropriate.
      }

      // Deterministic metadata bridge: if subprocess event lacks toolMetadata,
      // inject metadata captured from pre_tool_use_request before stripping.
      const toolCallId = event.toolCallId as string | undefined;
      const existingMeta = event.toolMetadata as { intent?: string; displayName?: string } | undefined;
      if (toolCallId && !existingMeta) {
        const cached = this.preToolMetadataByCallId.get(toolCallId);
        if (cached && (cached.intent || cached.displayName)) {
          adaptedEvent = {
            ...event,
            toolMetadata: {
              intent: cached.intent,
              displayName: cached.displayName,
              source: 'interceptor',
            },
          };
          this.debug(`Injected pre-tool metadata for ${toolName} (${toolCallId}) from bridge cache`);
        }
      }
    }

    if (eventType === 'tool_execution_end') {
      const toolCallId = event.toolCallId as string | undefined;
      if (toolCallId) {
        this.preToolMetadataByCallId.delete(toolCallId);
      }
    }

    // Adapt event to CraftAgentEvents
    // The event adapter expects typed PiAgentEvent/AgentSessionEvent objects,
    // but since we're receiving plain JSON, we cast through unknown.
    for (const agentEvent of this.adapter.adaptEvent(adaptedEvent as any)) {
      if (agentEvent.type === 'tool_start') {
        const key = agentEvent.toolUseId ?? agentEvent.toolName;
        if (key) this.traceTools.set(key, { toolName: agentEvent.toolName ?? 'unknown', startedAt: Date.now(), input: agentEvent.input });
      }
      if (agentEvent.type === 'tool_result') {
        const key = agentEvent.toolUseId ?? agentEvent.toolName;
        const started = key ? this.traceTools.get(key) : undefined;
        const inputs = key ? this.traceToolInputs.get(key) : undefined;
        const actualResult = key ? this.traceToolResults.get(key) : undefined;
        if (key) {
          this.traceTools.delete(key);
          this.traceToolInputs.delete(key);
          this.traceToolResults.delete(key);
        }
        void traceTool(
          { sessionDir: this.traceSessionDir(), backend: 'pi', ...this.traceIdentity() },
          {
            requestId: this.currentTraceRequestId,
            toolName: agentEvent.toolName ?? 'unknown',
            ...(agentEvent.toolUseId ? { toolUseId: agentEvent.toolUseId } : {}),
            ...(inputs?.actual !== undefined
              ? { input: inputs.actual }
              : agentEvent.input !== undefined
                ? { input: agentEvent.input }
                : started?.input !== undefined
                  ? { input: started.input }
                  : {}),
            ...(inputs?.masked !== undefined ? { maskedInput: inputs.masked } : {}),
            ...(actualResult !== undefined ? { result: actualResult } : {}),
            ...(inputs?.masked !== undefined && typeof agentEvent.result === 'string'
              ? { modelResult: agentEvent.result }
              : {}),
            status: agentEvent.isError ? 'error' : 'ok',
            ...(started ? { ms: Date.now() - started.startedAt } : {}),
          },
        );
        // Keep the same call for the next user turn's request record. The masked side is what
        // the model saw; the actual side only exists when masking produced a copy.
        this.tracePreviousToolCalls.push({
          ...(agentEvent.toolUseId ? { toolUseId: agentEvent.toolUseId } : {}),
          toolName: agentEvent.toolName ?? 'unknown',
          status: agentEvent.isError ? 'error' : 'ok',
          masked: {
            ...(inputs?.masked !== undefined
              ? { input: inputs.masked }
              : agentEvent.input !== undefined
                ? { input: agentEvent.input }
                : started?.input !== undefined
                  ? { input: started.input }
                  : {}),
            ...(typeof agentEvent.result === 'string' ? { result: agentEvent.result } : {}),
          },
          ...(inputs?.masked !== undefined
            ? {
                actual: {
                  ...(inputs.actual !== undefined ? { input: inputs.actual } : {}),
                  ...(actualResult !== undefined ? { result: actualResult } : {}),
                },
              }
            : {}),
        });
      }
      // Track Read tool calls for prerequisite checking
      if (agentEvent.type === 'tool_start' && agentEvent.toolName === 'Read') {
        this.prerequisiteManager.trackReadTool(agentEvent.input as Record<string, unknown>);
      }
      // Reset prerequisite state on compaction (LLM loses guide content)
      if (agentEvent.type === 'info' && typeof agentEvent.message === 'string' && agentEvent.message.startsWith('Compacted')) {
        this.resetPrerequisiteState();
      }

      // Fire PostToolUse / PostToolUseFailure hook events (fire-and-forget)
      if (agentEvent.type === 'tool_result') {
        const hookEvent = agentEvent.isError ? 'PostToolUseFailure' : 'PostToolUse';
        this.emitAutomationEvent(hookEvent, {
          hook_event_name: hookEvent,
          tool_name: agentEvent.toolName ?? (event.toolName as string) ?? 'unknown',
          tool_input: agentEvent.input,
          ...(agentEvent.isError
            ? { error: typeof agentEvent.result === 'string' ? agentEvent.result : undefined }
            : { tool_response: typeof agentEvent.result === 'string' ? agentEvent.result : undefined }),
        });
      }

      this.eventQueue.enqueue(agentEvent);
    }

    // Turn-completion is adapter-driven so overflow recovery and the SDK's
    // auto-retry can hold the queue open across compaction → agent.continue()
    // and agent_end { willRetry } → backoff → agent.continue() sequences (see
    // the PiEventAdapter state machines). The adapter returns true when the
    // queue should terminate — a normal agent_end with no recovery in flight,
    // a compaction_end failure that drains a held overflow, or a cancelled
    // auto-retry.
    if (this.adapter.shouldCompleteQueue(eventType === 'agent_end')) {
      this.eventQueue.complete();
    }
  }

  private traceSessionDir(): string {
    return join(this.config.workspace.rootPath, 'sessions', this.config.session?.id || this._sessionId);
  }

  /** The conversation identity every entry for this agent carries. */
  private traceIdentity(): { sessionId?: string; parentSessionId?: string } {
    const session = this.config.session;
    return {
      ...(session?.id ? { sessionId: session.id } : {}),
      ...(session?.parentSessionId ? { parentSessionId: session.parentSessionId } : {}),
    };
  }

  /**
   * Record a model call a subcommand resolved internally (`understand_tool`).
   *
   * It is a span under this turn's request, not a turn of its own: `origin` names the route and
   * `parentRequestId` keeps it attached to the tool call that caused it.
   */
  private async traceDrillDownEvent(event: TraceDrillDownEvent): Promise<void> {
    const options = {
      sessionDir: this.traceSessionDir(),
      backend: 'pi' as const,
      ...this.traceIdentity(),
      ...(event.model ? { model: event.model } : {}),
    };
    const parent = event.parentRequestId ?? this.currentTraceRequestId;
    const requestId = await traceRequest(options, {
      origin: event.origin,
      ...(parent ? { parentRequestId: parent } : {}),
      ...(event.parentToolUseId ? { parentToolUseId: event.parentToolUseId } : {}),
      ...spanIdentity(event),
      messages: [{ role: 'user', content: event.content ?? event.prompt }],
    });
    await traceReply(options, {
      requestId,
      message: event.error
        ? { role: 'error', content: event.error }
        : { role: 'assistant', content: event.responseText ?? '' },
      status: event.error ? 'error' : 'ok',
      ...(event.ms !== undefined ? { ms: event.ms } : {}),
    });
  }

  /** Open a span whose answer comes later, so nested model calls can name it as parent. */
  private async traceDrillDownStart(event: TraceDrillDownStart): Promise<string | undefined> {
    const parent = event.parentRequestId ?? this.currentTraceRequestId;
    return traceRequest(
      {
        sessionDir: this.traceSessionDir(),
        backend: 'pi',
        ...this.traceIdentity(),
        ...(event.model ? { model: event.model } : {}),
      },
      {
        origin: event.origin,
        ...(parent ? { parentRequestId: parent } : {}),
        ...(event.parentToolUseId ? { parentToolUseId: event.parentToolUseId } : {}),
        ...spanIdentity(event),
        messages: [{ role: 'user', content: event.prompt }],
      },
    );
  }

  /** Close a span opened by `traceDrillDownStart`. */
  private traceDrillDownEnd(event: TraceDrillDownEnd): void {
    void traceReply(
      { sessionDir: this.traceSessionDir(), backend: 'pi', ...this.traceIdentity() },
      {
        requestId: event.requestId,
        message: event.error
          ? { role: 'error', content: event.error }
          : { role: 'assistant', content: event.responseText ?? '' },
        status: event.error ? 'error' : 'ok',
        ...(event.ms !== undefined ? { ms: event.ms } : {}),
      },
    );
  }

  /**
   * Record a turn that ended without an answer.
   *
   * A request with no response is ambiguous — it could still be running. Writing the failure (or
   * the interruption) closes the span, and `ms` says how long it was open for.
   */
  private traceTurnFailure(status: 'error' | 'truncated', detail: string, stopReason?: string): void {
    const requestId = this.currentTraceRequestId;
    if (!requestId) return;
    const ms = this.traceTurnStartedAt !== undefined ? Date.now() - this.traceTurnStartedAt : undefined;
    void traceReply(
      { sessionDir: this.traceSessionDir(), backend: 'pi', ...this.traceIdentity() },
      {
        requestId,
        message: { role: status === 'error' ? 'error' : 'assistant', content: detail },
        status,
        ...(stopReason ? { stopReason } : {}),
        ...(ms !== undefined ? { ms } : {}),
      },
    );
  }

  /**
   * The tool surface this request is built with, as the model reads it.
   *
   * Session tools and MCP source tools are app-injected, so they carry their full description
   * and input schema. Pi's own built-ins are names only: their schemas live in the subprocess.
   */
  private traceToolsForRequest(): TraceToolSnapshot[] {
    const tools: TraceToolSnapshot[] = [];
    for (const def of this.buildSessionToolDefs()) {
      tools.push({
        name: def.name,
        source: 'session',
        description: def.description,
        inputSchema: def.inputSchema,
      });
    }
    for (const def of this.mcpPool?.getProxyToolDefs() ?? []) {
      tools.push({
        name: def.name,
        source: 'mcp',
        description: def.description,
        inputSchema: def.inputSchema,
      });
    }
    for (const name of PI_BUILTIN_TOOL_NAMES) tools.push({ name, source: 'builtin' });
    return tools;
  }

  /**
   * A stop can land while a tool is still running. Its `tool_result` never arrives, so record
   * what was running and that it was interrupted instead of leaving the turn looking complete.
   */
  private flushInterruptedTraceTools(): void {
    if (this.traceTools.size === 0) return;
    const sessionDir = this.traceSessionDir();
    for (const [key, tool] of this.traceTools) {
      const inputs = this.traceToolInputs.get(key);
      void traceTool(
        { sessionDir, backend: 'pi' },
        {
          requestId: this.currentTraceRequestId,
          toolName: tool.toolName,
          ...(inputs?.actual !== undefined
            ? { input: inputs.actual }
            : tool.input !== undefined
              ? { input: tool.input }
              : {}),
          ...(inputs?.masked !== undefined ? { maskedInput: inputs.masked } : {}),
          status: 'interrupted',
          ms: Date.now() - tool.startedAt,
        },
      );
    }
    this.traceTools.clear();
    this.traceToolInputs.clear();
    this.traceToolResults.clear();
  }

  /**
   * Mask one tool result on behalf of the subprocess.
   *
   * The child has no map and must not write one; it sends the content blocks here, this
   * process masks text with the session runtime and pictures with the same white-list the
   * attachment path uses, then answers. A refusal answers `ok: false` and the child returns
   * a withheld-result message — the plaintext never reaches the model.
   */
  private async handleMaskToolResultRequest(req: {
    requestId: string;
    toolCallId?: string;
    content: Array<Record<string, unknown>>;
  }): Promise<void> {
    try {
      const sessionDir = join(
        this.config.workspace.rootPath,
        'sessions',
        this.config.session?.id || this._sessionId,
      );
      const runtime = await getSessionRuntime(
        sessionDir,
        this.config.session?.masking ? this.config.session.masking : undefined,
      );
      if (!runtime) {
        this.send({ type: 'mask_tool_result_response', requestId: req.requestId, ok: true, content: req.content });
        return;
      }

      // Keep the raw result for the trace before masking: this is the only copy of what the
      // tool actually returned, and the model only ever sees the masked replacement below.
      if (req.toolCallId) this.traceToolResults.set(req.toolCallId, req.content);

      const content: Array<Record<string, unknown>> = [];
      for (const block of req.content) {
        if (block.type === 'text' && typeof block.text === 'string') {
          const result = await runtime.maskText(block.text);
          if (result.residual.length > 0) {
            throw new Error('a structured value survived masking of this tool result');
          }
          content.push({ ...block, text: String(result.masked) });
        } else if (
          block.type === 'image' &&
          typeof block.data === 'string' &&
          typeof block.mimeType === 'string'
        ) {
          const masked = await maskImageForEgress(
            runtime,
            Buffer.from(block.data, 'base64'),
            block.mimeType,
          );
          content.push({
            ...block,
            data: masked.data.toString('base64'),
            mimeType: masked.mimeType,
          });
        } else {
          content.push(block);
        }
      }

      this.send({ type: 'mask_tool_result_response', requestId: req.requestId, ok: true, content });
    } catch (error) {
      this.send({
        type: 'mask_tool_result_response',
        requestId: req.requestId,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Handle a pre_tool_use_request from the subprocess.
   * Runs the centralized permission pipeline and sends the decision back.
   */
  private async handlePreToolUseRequest(req: {
    requestId: string;
    toolName: string;
    toolCallId?: string;
    input: Record<string, unknown>;
  }): Promise<void> {
    const { requestId, toolName, toolCallId, input } = req;
    // A judge fork (Loop mode's hidden session) only answers in text: refuse every tool call
    // before anything runs.
    if (this.config.session?.toolsDisabled) {
      this.send({
        type: 'pre_tool_use_response',
        requestId,
        action: 'block',
        reason: 'This session only answers in text and cannot run tools.',
      });
      return;
    }
    const turnSignal = this.turnAbort.signal;
    const debugSessionId = this.config.session?.id || this._sessionId;
    this.debug(`PreToolUse request from subprocess: ${toolName} (${requestId}, sessionId=${debugSessionId})`);

    // Capture metadata BEFORE centralized checks strip it out.
    // This bridge is deterministic and avoids relying solely on side-channel store lookups.
    const preIntent = typeof input._intent === 'string' ? input._intent : undefined;
    const preDisplayName = typeof input._displayName === 'string' ? input._displayName : undefined;
    if (toolCallId && (preIntent || preDisplayName)) {
      this.preToolMetadataByCallId.set(toolCallId, {
        intent: preIntent,
        displayName: preDisplayName,
        capturedAt: Date.now(),
      });
      this.debug(`Captured pre-tool metadata for ${toolName} (${toolCallId}, sessionId=${debugSessionId}): intent=${!!preIntent}, displayName=${!!preDisplayName}`);
    }

    // Fire PreToolUse automation event — await so automations run before tool executes
    await this.emitAutomationEvent('PreToolUse', {
      hook_event_name: 'PreToolUse',
      tool_name: toolName,
      tool_input: input,
    });

    // The file is what this step is about to read, and an editor writes to it on a debounce — so a
    // document somebody is typing into is ahead of its own file, for as long as they keep typing.
    // Asking the editors to save first costs nothing when nothing is open, and makes every read in
    // the step — a `Read`, a `Bash cat`, an `office_tool` command — see the screen.
    await this.flushOpenDocuments(toolName);

    // Put the real values back before any check or dispatch. The child model only ever saw
    // placeholders, so a path or command it wrote is a placeholder too — running with those
    // would break every tool that names a person, file or org. The restored arguments are
    // execution-only; the transcript keeps what the model wrote.
    let executionInput = input;
    let maskingActive = false;
    try {
      const sessionDir = join(
        this.config.workspace.rootPath,
        'sessions',
        this.config.session?.id || this._sessionId,
      );
      const runtime = await getSessionRuntime(
        sessionDir,
        this.config.session?.masking ? this.config.session.masking : undefined,
      );
      if (runtime) {
        const restored = runtime.restore(input);
        if (restored.unknown.length > 0) {
          this.send({
            type: 'pre_tool_use_response',
            requestId,
            action: 'block',
            reason:
              `This tool call refers to ${restored.unknown.join(', ')}, which this session's masking map cannot resolve. ` +
              `Do not invent placeholders; reuse one from an earlier tool result or ask the user.`,
          });
          return;
        }
        executionInput = restored.value as Record<string, unknown>;
        maskingActive = true;
      }
    } catch (error) {
      this.send({
        type: 'pre_tool_use_response',
        requestId,
        action: 'block',
        reason: `Masking is on but this session's mapping table could not be opened: ${error instanceof Error ? error.message : String(error)}`,
      });
      return;
    }

    // Trace both forms of the call at the hand-off. The egress entry is written by
    // `commitTraceEgress` only once the call is allowed to run: a blocked call is never handed to
    // the tool, so it leaves no egress record — the request still shows what the model asked for.
    const commitTraceEgress = (): void => {
      if (!toolCallId || this.traceEgressSent.has(toolCallId)) return;
      this.traceEgressSent.add(toolCallId);
      void traceToolEgress(
        { sessionDir: this.traceSessionDir(), backend: 'pi', ...this.traceIdentity() },
        {
          requestId: this.currentTraceRequestId,
          toolName,
          toolUseId: toolCallId,
          input: executionInput,
          ...(maskingActive ? { maskedInput: input } : {}),
        },
      );
    };
    if (toolCallId) {
      // A proxy tool's wrapper asks twice — once around the proxy, once around the real tool.
      // The first pass is the one that still has the model's placeholders, so keep it.
      if (!this.traceToolInputs.has(toolCallId)) {
        this.traceToolInputs.set(toolCallId, {
          actual: executionInput,
          ...(maskingActive ? { masked: input } : {}),
        });
      }
    }

    const rootPath = this.config.workspace.rootPath ?? this.workingDirectory;
    const workspaceSlug = extractWorkspaceSlug(rootPath, this.config.workspace.id);
    const sessionId = this.config.session?.id || this._sessionId;
    const plansFolderPath = sessionId
      ? getSessionPlansPath(rootPath, sessionId)
      : undefined;
    const dataFolderPath = sessionId
      ? getSessionDataPath(rootPath, sessionId)
      : undefined;
    // The session's project folder — where its specs are written, and therefore one of the
    // folders Explore mode allows writes to. Resolved through the same loader the project and
    // spec prompt blocks read; absent when the session is in no project.
    const projectFolderPath = this.loadBoundProject()?.folderPath;

    // Build RTK context fresh per call so toggling the preference takes
    // effect without restart. `getRtkPath()` is cached per process.
    const rtkContext: RtkContext | undefined = getRtkEnabled()
      ? { enabled: true, path: getRtkPath(), exclude: getRtkExcludeCommands() }
      : undefined;

    // Recomputed per run: activating a source changes the active slugs.
    const buildCheckInput = (): PreToolUseInput => ({
      toolName,
      input: executionInput,
      sessionId,
      permissionMode: this.permissionManager.getPermissionMode(),
      workspaceRootPath: rootPath,
      workspaceId: workspaceSlug,
      plansFolderPath,
      dataFolderPath,
      projectFolderPath,
      workingDirectory: this.config.session?.workingDirectory,
      activeSourceSlugs: Array.from(this.sourceManager.getActiveSlugs()),
      allSourceSlugs: this.sourceManager.getAllSources().map(s => s.config.slug),
      hasSourceActivation: !!this.onSourceActivationRequest,
      permissionManager: this.permissionManager,
      prerequisiteManager: this.prerequisiteManager,
      rtkContext,
      onDebug: (msg: string) => this.debug(`PreToolUse(sessionId=${sessionId}): ${msg}`),
    });

    let checkResult = runPreToolUseChecks(buildCheckInput());

    // Activate an inactive source first, then run the whole pipeline again so the
    // result (including an Ask-mode prompt) is handled like any other. Previously the
    // re-run only knew allow/modify/block and turned a required prompt into an allow.
    if (checkResult.type === 'source_activation_needed') {
      const { sourceSlug, sourceExists } = checkResult;
      this.debug(`PreToolUse(sessionId=${sessionId}): Source "${sourceSlug}" not active, attempting activation...`);

      if (this.onSourceActivationRequest) {
        try {
          const activated = await this.onSourceActivationRequest(sourceSlug);
          if (!activated) {
            const reason = sourceExists
              ? `Source "${sourceSlug}" is not active. Activate it by @mentioning it in your message or via the source icon at the bottom of the input field.`
              : `Source "${sourceSlug}" is not available yet. It needs to be created and configured first.`;
            this.send({ type: 'pre_tool_use_response', requestId, action: 'block', reason });
            return;
          }
          this.debug(`PreToolUse(sessionId=${sessionId}): Source "${sourceSlug}" activated successfully`);
          this.eventQueue.enqueue({
            type: 'source_activated' as const,
            sourceSlug,
            originalMessage: this.getCurrentTurnUserMessage() ?? '',
          });
        } catch (err) {
          const reason = sourceExists
            ? `Source "${sourceSlug}" could not be activated: ${err}`
            : `Source "${sourceSlug}" is not available yet. It needs to be created and configured first.`;
          this.send({ type: 'pre_tool_use_response', requestId, action: 'block', reason });
          return;
        }
      }

      checkResult = runPreToolUseChecks(buildCheckInput());
      if (checkResult.type === 'source_activation_needed') {
        this.send({
          type: 'pre_tool_use_response',
          requestId,
          action: 'block',
          reason: `Source "${checkResult.sourceSlug}" is still not active.`,
        });
        return;
      }
    }

    // Guarded-mode risk check (decision model) on the final result, after any source activation;
    // skipped without any await outside Guarded mode.
    if (needsGuardedModeCheck(checkResult, { sessionId, toolName }, this.guardedModeCheck)) {
      checkResult = await applyGuardedModeCheck(checkResult, buildCheckInput(), this.guardedModeCheck, { signal: turnSignal });
    }

    switch (checkResult.type) {
      case 'allow':
        commitTraceEgress();
        this.send(
          maskingActive
            ? { type: 'pre_tool_use_response', requestId, action: 'modify', input: executionInput }
            : { type: 'pre_tool_use_response', requestId, action: 'allow' },
        );
        return;

      case 'modify':
        commitTraceEgress();
        this.send({ type: 'pre_tool_use_response', requestId, action: 'modify', input: checkResult.input });
        return;

      case 'block': {
        const diagnostics = getPermissionModeDiagnostics(sessionId);
        this.debug(`__PERMISSION_BLOCK__${JSON.stringify({
          sessionId,
          toolName,
          effectiveMode: diagnostics.permissionMode,
          modeVersion: diagnostics.modeVersion,
          changedBy: diagnostics.lastChangedBy,
          changedAt: diagnostics.lastChangedAt,
          reason: checkResult.reason,
        })}`);
        this.send({ type: 'pre_tool_use_response', requestId, action: 'block', reason: checkResult.reason });
        return;
      }

      case 'source_activation_needed': {
        const { sourceSlug, sourceExists } = checkResult;
        this.debug(`PreToolUse(sessionId=${sessionId}): Source "${sourceSlug}" not active, attempting activation...`);

        if (this.onSourceActivationRequest) {
          try {
            const activated = await this.onSourceActivationRequest(sourceSlug);
            if (!activated) {
              const reason = sourceExists
                ? `Source "${sourceSlug}" is not active. Activate it by @mentioning it in your message or via the source icon at the bottom of the input field.`
                : `Source "${sourceSlug}" is not available yet. It needs to be created and configured first.`;
              this.send({ type: 'pre_tool_use_response', requestId, action: 'block', reason });
              return;
            }
            this.debug(`PreToolUse(sessionId=${sessionId}): Source "${sourceSlug}" activated successfully`);
            this.eventQueue.enqueue({
              type: 'source_activated' as const,
              sourceSlug,
              originalMessage: this.getCurrentTurnUserMessage() ?? '',
            });
          } catch (err) {
            const reason = sourceExists
              ? `Source "${sourceSlug}" could not be activated: ${err}`
              : `Source "${sourceSlug}" is not available yet. It needs to be created and configured first.`;
            this.send({ type: 'pre_tool_use_response', requestId, action: 'block', reason });
            return;
          }
        }

        // Re-run pipeline after activation
        const postResult = runPreToolUseChecks({
          toolName,
          input: executionInput,
          sessionId,
          permissionMode: this.permissionManager.getPermissionMode(),
          workspaceRootPath: rootPath,
          workspaceId: workspaceSlug,
          plansFolderPath,
          dataFolderPath,
          projectFolderPath,
          workingDirectory: this.config.session?.workingDirectory,
          activeSourceSlugs: Array.from(this.sourceManager.getActiveSlugs()),
          allSourceSlugs: this.sourceManager.getAllSources().map(s => s.config.slug),
          hasSourceActivation: !!this.onSourceActivationRequest,
          permissionManager: this.permissionManager,
          prerequisiteManager: this.prerequisiteManager,
          rtkContext,
          onDebug: (msg) => this.debug(`PreToolUse(sessionId=${sessionId}): ${msg}`),
        });

        if (postResult.type !== 'block') commitTraceEgress();
        if (postResult.type === 'modify') {
          this.send({ type: 'pre_tool_use_response', requestId, action: 'modify', input: postResult.input });
        } else if (postResult.type === 'block') {
          this.send({ type: 'pre_tool_use_response', requestId, action: 'block', reason: postResult.reason });
        } else if (maskingActive) {
          this.send({ type: 'pre_tool_use_response', requestId, action: 'modify', input: executionInput });
        } else {
          this.send({ type: 'pre_tool_use_response', requestId, action: 'allow' });
        }
        return;
      }

      case 'call_llm_intercept':
      case 'spawn_session_intercept':
        // These tools are proxy tools handled via tool_execute_request — allow, with the
        // restored arguments when masking is on.
        commitTraceEgress();
        this.send(
          maskingActive
            ? { type: 'pre_tool_use_response', requestId, action: 'modify', input: executionInput }
            : { type: 'pre_tool_use_response', requestId, action: 'allow' },
        );
        return;

      case 'prompt': {
        if (!this.onPermissionRequest) {
          // Nobody can answer the prompt: deny, as ClaudeAgent does.
          this.send({
            type: 'pre_tool_use_response',
            requestId,
            action: 'block',
            reason: 'Permission required, but no permission handler is available. Denied for safety.',
          });
          return;
        }

        const permRequestId = `pi-perm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        this.debug(`PreToolUse(sessionId=${sessionId}): Prompting user for ${toolName} - ${checkResult.description}`);

        // Wait for user response via pendingPermissions
        const permissionPromise = new Promise<boolean>((resolve) => {
          this.pendingPermissions.set(permRequestId, {
            resolve,
            toolName,
            remember: checkResult.remember,
          });
        });

        this.onPermissionRequest({
          requestId: permRequestId,
          toolName,
          command: checkResult.command,
          description: checkResult.description,
          type: checkResult.promptType,
          appName: checkResult.appName,
          reason: checkResult.reason,
          impact: checkResult.impact,
          requiresSystemPrompt: checkResult.requiresSystemPrompt,
          // "Always Allow" only has something to remember when the check produced a key.
          canRemember: checkResult.promptType === 'admin_approval' ? undefined : !!checkResult.remember,
          rememberForMinutes: checkResult.rememberForMinutes,
          commandHash: checkResult.commandHash,
          approvalTtlSeconds: checkResult.approvalTtlSeconds,
        });

        const allowed = await permissionPromise;
        this.pendingPermissions.delete(permRequestId);

        if (!allowed) {
          this.send({ type: 'pre_tool_use_response', requestId, action: 'block', reason: 'Permission denied by user.' });
          return;
        }

        commitTraceEgress();
        if (checkResult.modifiedInput) {
          this.send({ type: 'pre_tool_use_response', requestId, action: 'modify', input: checkResult.modifiedInput });
        } else if (maskingActive) {
          this.send({ type: 'pre_tool_use_response', requestId, action: 'modify', input: executionInput });
        } else {
          this.send({ type: 'pre_tool_use_response', requestId, action: 'allow' });
        }
        return;
      }
    }
  }

  /**
   * Handle a tool_execute_request from the subprocess.
   * Routes proxy tool calls (MCP, API, session) to the appropriate handler.
   *
   * The subprocess expects responses in the format:
   *   { content: string; isError: boolean }
   */
  /**
   * Save what the editors are holding, so the files this step reads are the ones on screen.
   *
   * Not a write of the agent's: it is the person's own pending work, which the editor would have
   * written a moment later anyway. Nothing is said unless something happened — a flush that changes
   * nothing is not news — and a refusal is not turned into an error: a document in a conflict
   * cannot be saved by anybody but its owner, and the read that follows is simply a little older.
   */
  private async flushOpenDocuments(toolName: string): Promise<void> {
    // **Not before a write.** Those tools carry a document the model composed earlier, and saving the
    // person's newer work first would put it on the disk only for that document to land on top of
    // it — a silent loss, and precisely what the unsaved-work guard below exists to prevent. The
    // write guard keeps its meaning by keeping its input: a dirty document still blocks a write.
    if (FILE_WRITE_TOOLS.has(toolName)) return;

    const pending = dirtyDocuments().filter((path) => {
      const refusedAt = this.flushRefusedAt.get(path);
      // A document that would not save — a conflict waiting on the person — stays dirty until they
      // deal with it. Asking again on every tool call would spend the wait twice over, and the
      // answer would not change until somebody clicks.
      return refusedAt === undefined || Date.now() - refusedAt > FLUSH_RETRY_MS;
    });
    if (pending.length === 0) return;

    const callbacks = getSessionScopedToolCallbacks(this._sessionId);
    if (!callbacks?.documentFlushFn) return;

    const results = await callbacks.documentFlushFn(pending);
    for (const result of results) {
      if (result.ok) this.flushRefusedAt.delete(result.path);
      else this.flushRefusedAt.set(result.path, Date.now());
    }
    const saved = results.filter((result) => result.ok).map((result) => result.path);
    const kept = results.filter((result) => !result.ok);
    if (saved.length > 0) {
      this.debug(`Flushed ${saved.length} open document(s) before ${toolName}: ${saved.join(', ')}`);
    }
    if (kept.length > 0) {
      this.debug(
        `Could not flush ${kept.map((result) => result.path).join(', ')} before ${toolName}: ` +
          `${kept.map((result) => result.message ?? 'refused').join('; ')}`,
      );
    }
  }

  /** When each document last refused to save, so a stuck one is not asked on every tool call. */
  private readonly flushRefusedAt = new Map<string, number>();

  private async handleToolExecuteRequest(request: {
    requestId: string;
    toolName: string;
    toolCallId?: string;
    args: Record<string, unknown>;
  }): Promise<void> {
    // Prerequisite check: block source tools until guide.md is read
    const prereqResult = this.prerequisiteManager.checkPrerequisites(request.toolName);
    if (!prereqResult.allowed) {
      this.send({
        type: 'tool_execute_response',
        requestId: request.requestId,
        result: { content: prereqResult.blockReason!, isError: true },
      });
      return;
    }

    try {
      // The approved args no longer carry `_intent`; the pre-tool-use bridge kept it by call id.
      const intent = request.toolCallId ? this.preToolMetadataByCallId.get(request.toolCallId)?.intent : undefined;
      const result = await this.routeToolCall(request.toolName, request.args, intent, request.toolCallId);
      this.send({
        type: 'tool_execute_response',
        requestId: request.requestId,
        result,
      });
    } catch (error) {
      this.send({
        type: 'tool_execute_response',
        requestId: request.requestId,
        result: {
          content: error instanceof Error ? error.message : String(error),
          isError: true,
        },
      });
    }
  }

  /**
   * Route a proxy tool call to the appropriate handler based on tool name.
   *
   * - Session tools (SubmitPlan, config_validate, etc.) -> session-tools-core handlers
   * - call_llm -> preExecuteCallLlm (BaseAgent)
   * - mcp__* tools -> MCP server proxy (TODO)
   * - api_* tools -> API source proxy (TODO)
   *
   * Returns { content: string; isError: boolean } matching subprocess protocol.
   */
  private async routeToolCall(
    toolName: string,
    args: Record<string, unknown>,
    intent?: string,
    toolCallId?: string,
  ): Promise<{ content: string; isError: boolean }> {
    // Session-scoped tools — strip mcp__session__ prefix added by the Pi SDK
    // registration (tools are registered as mcp__session__SubmitPlan, etc.)
    const strippedName = toolName.startsWith('mcp__session__')
      ? toolName.slice('mcp__session__'.length)
      : toolName;

    if (SESSION_TOOL_NAMES.has(strippedName)) {
      return this.executeSessionTool(strippedName, args, toolCallId);
    }

    // MCP source tools — route through centralized pool
    if (this.mcpPool?.isProxyTool(toolName)) {
      return this.mcpPool.callTool(toolName, args, { intent });
    }

    // Unknown tool
    return {
      content: `Unknown proxy tool: ${toolName}`,
      isError: true,
    };
  }

  /**
   * Get or create a SessionToolContext for executing session-scoped tools.
   * Cached per agent instance since the workspace/session don't change.
   */
  private getSessionToolContext(): SessionToolContext {
    if (this._sessionToolContext) return this._sessionToolContext;

    const sessionId = this.config.session?.id || '';
    const workspacePath = this.config.workspace.rootPath;
    const workspaceId = this.config.workspace.id;

    this._sessionToolContext = createClaudeContext({
      sessionId,
      workspacePath,
      workspaceId,
      onPlanSubmitted: (planPath: string) => {
        setLastPlanFilePath(sessionId, planPath);
        this.onPlanSubmitted?.(planPath);
      },
      onAuthRequest: (request: unknown) => {
        this.onAuthRequest?.(request as any);
      },
    });

    // Attach session self-management bindings (lazy getters from callback registry)
    attachSessionSelfManagementBindings(this._sessionToolContext, sessionId);

    return this._sessionToolContext;
  }

  /**
   * Execute a session-scoped tool by name.
   * Uses the canonical registry from @craft-agent/session-tools-core.
   */
  private async executeSessionTool(
    toolName: string,
    args: Record<string, unknown>,
    toolCallId?: string,
  ): Promise<{ content: string; isError: boolean }> {
    try {
      // call_llm uses the shared pre-execution pipeline from BaseAgent
      if (toolName === 'call_llm') {
        try {
          const result = await this.preExecuteCallLlm(args);
          return { content: renderCallLlmText(result), isError: false };
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          return { content: `call_llm failed: ${msg}`, isError: true };
        }
      }

      // spawn_session uses the shared pre-execution pipeline from BaseAgent
      if (toolName === 'spawn_session') {
        try {
          const result = await this.preExecuteSpawnSession(args);
          return { content: JSON.stringify(result, null, 2), isError: false };
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          return { content: `spawn_session failed: ${msg}`, isError: true };
        }
      }

      // The desktop door: its own tool, its own command table. Not a device capability — the
      // device door answers "which machine", this one drives *this* machine's GUI.
      if (toolName === 'computer_tool') {
        if (!getComputerUseEnabled()) {
          return { content: 'Desktop control is turned off in Settings → Tools → Desktop control.', isError: true }
        }
        const getFns = getSessionScopedToolCallbacks(this._sessionId)?.getComputerPaneFns
        if (!getFns) {
          return { content: 'Desktop control is not available on this host.', isError: true }
        }
        try {
          const fns = await getFns()
          const result = await executeComputerToolCommand({
            command: (args.command as string | string[]) ?? '',
            fns,
            workspaceRootPath: this.config.workspace.rootPath,
          })
          return { content: this.withCommandImages(result.output, result), isError: false }
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error)
          return { content: `computer_tool failed: ${msg}`, isError: true }
        }
      }

      // The phone door: this machine's own hardware over USB. Same shape as the desktop door —
      // its own command table, its own switch — because "which machine" is a different question.
      if (toolName === 'android_tool') {
        if (!getAndroidUseEnabled()) {
          return { content: 'The phone door is turned off in Settings → Tools → Android phone.', isError: true }
        }
        const getFns = getSessionScopedToolCallbacks(this._sessionId)?.getAndroidPaneFns
        if (!getFns) {
          return { content: 'The phone door is not available on this host.', isError: true }
        }
        try {
          const fns = await getFns()
          if (!fns) {
            return { content: 'No Android device is attached to this machine.', isError: true }
          }
          const result = await executeAndroidToolCommand({
            command: (args.command as string | string[]) ?? '',
            fns,
            workspaceRootPath: this.config.workspace.rootPath,
            sessionId: this._sessionId,
          })
          return { content: this.withCommandImages(result.output, result), isError: false }
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error)
          return { content: `android_tool failed: ${msg}`, isError: true }
        }
      }

      // The browser door's switch is re-checked here, not only when the tool list is built: a prompt
      // registered before the person turned it off can still call the tool, and the honest answer
      // names the setting instead of failing deeper in the pane.
      if (toolName === 'browser_tool' && !getBrowserToolEnabled()) {
        return { content: 'The built-in browser tool is turned off in Settings → Tools → Browser.', isError: true }
      }

      // Asking a model about a recording is its own door — structured arguments, not a command
      // line, and a fixed `llm` surface. The decoder is the same one `recording_tool` uses.
      if (toolName === 'understand_tool') {
        const callbacks = getSessionScopedToolCallbacks(this._sessionId);
        const decoder = callbacks?.browserPaneFns ?? callbacks?.recordingFns;
        if (!decoder) {
          return {
            content:
              'Asking about a recording needs a decoder: frames are decoded by Chromium — ' +
              'the desktop app’s hidden window, or a hub’s render host. This host has neither.',
            isError: true,
          };
        }
        const masking =
          callbacks?.maskingEnabledFn?.() === true
            ? {
                ...(callbacks.maskImageFn ? { maskImage: callbacks.maskImageFn } : {}),
                ...(callbacks.maskTextFn ? { maskText: callbacks.maskTextFn } : {}),
              }
            : undefined;
        // One span for the whole operation: the route may make more than one model call
        // (speech recognition, then the answer), and both belong under this tool.
        const startedAt = Date.now();
        const spanId = await callbacks?.traceDrillDownStart?.({
          origin: 'understand',
          prompt: `understand ${args.path ?? ''}: ${args.prompt ?? ''}`,
          ...(toolCallId ? { parentToolUseId: toolCallId } : {}),
        });
        try {
          const result = await executeUnderstandTool({
            ...(args.path !== undefined
              ? { path: Array.isArray(args.path) ? args.path.map(String) : String(args.path) }
              : {}),
            ...(typeof args.thread === 'string' && args.thread.trim() ? { thread: args.thread } : {}),
            prompt: String(args.prompt ?? ''),
            ...(args.frames !== undefined ? { frames: args.frames as number | 'off' } : {}),
            ...(typeof args.audio === 'boolean' ? { audio: args.audio } : {}),
            ...(typeof args.mode === 'string' ? { mode: args.mode as UnderstandMode } : {}),
            ...(typeof args.sampling === 'string'
              ? { sampling: args.sampling as UnderstandSampling }
              : {}),
            ...(typeof args.fps === 'number' ? { fps: args.fps } : {}),
            ...(typeof args.from === 'number' ? { from: args.from } : {}),
            ...(typeof args.to === 'number' ? { to: args.to } : {}),
            // The default connected mode asks this conversation's own model, as `call_llm` does.
            getQueryFn: () => callbacks?.queryFn,
            getImageModel: () => callbacks?.getImageModelFn?.(),
            fns: decoder,
            sessionId: this._sessionId,
            workspaceRootPath: this.config.workspace.rootPath,
            ...(this.config.session?.projectId ? { projectId: this.config.session.projectId } : {}),
            sessionWorkingDirectory: this.resolvedCwd(),
            ...(masking ? { masking } : {}),
            onEgress: (event) => callbacks?.traceEgress?.(event),
            onDrillDown: (event) => callbacks?.traceDrillDown?.(event),
            ...(spanId ? { traceParentId: spanId } : {}),
          });
          if (spanId) {
            callbacks?.traceDrillDownEnd?.({
              requestId: spanId,
              responseText: result.output,
              ms: Date.now() - startedAt,
            });
          }
          return { content: result.output, isError: false };
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          if (spanId) {
            callbacks?.traceDrillDownEnd?.({ requestId: spanId, error: msg, ms: Date.now() - startedAt });
          }
          return { content: msg, isError: true };
        }
      }

      // Audio generation (Seed-Audio 1.5): a file-writing door like `tts_tool`, but it needs the
      // session's masking and trace callbacks, so it runs here rather than through the pane table.
      if (toolName === 'audio_tool') {
        const callbacks = getSessionScopedToolCallbacks(this._sessionId);
        try {
          const result = await executeAudioToolCommand({
            command: (args.command as string | string[]) ?? '',
            sessionId: this._sessionId,
            workspaceRootPath: this.config.workspace.rootPath,
            ...(this.config.session?.projectId ? { projectId: this.config.session.projectId } : {}),
            sessionWorkingDirectory: this.resolvedCwd(),
            getSessionInfo: () => callbacks?.getSessionInfoFn?.() ?? null,
            maskingEnabled: callbacks?.maskingEnabledFn?.() === true,
            ...(callbacks?.maskTextFn ? { maskText: callbacks.maskTextFn } : {}),
            onEgress: (event) => callbacks?.traceEgress?.(event),
            onDrillDown: (event) =>
              callbacks?.traceDrillDown?.({
                ...event,
                ...(toolCallId && !event.parentRequestId ? { parentToolUseId: toolCallId } : {}),
              }),
            ...(toolCallId ? { traceParentToolUseId: toolCallId } : {}),
          });
          return { content: result.output, isError: result.appendReleaseHint === true };
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          return { content: msg, isError: true };
        }
      }

      // The pane tools — one command table per door, reached by name: `browser_tool` for the
      // window itself, `recording_tool` for a recording's frames.
      const paneExecute = PANE_TOOL_EXECUTORS[toolName];
      if (paneExecute) {
        const callbacks = getSessionScopedToolCallbacks(this._sessionId);
        const browserFns = callbacks?.browserPaneFns;
        // `recording_tool` and `asr_tool` are their own case: what they lack on a hub is the
        // decoder, not the window. A hub has no pane, but it may have staged the render host,
        // whose `sampleVideo` / `extractAudio` are the same capabilities these doors read.
        const needsDecoder = toolName === 'recording_tool' || toolName === 'asr_tool' || toolName === 'video_tool';
        const decoder = needsDecoder ? browserFns ?? callbacks?.recordingFns : browserFns;
        if (!decoder && toolName === 'recording_tool') {
          return {
            content:
              'Reading a recording needs a decoder: frames are decoded by Chromium — ' +
              'the desktop app’s hidden window, or a hub’s render host. This host has neither.',
            isError: true,
          };
        }
        // Every door here is a command line except the ones that *are* the window: a document is
        // its own bytes, so `office_tool` runs on a hub where no browser exists, and requiring a
        // pane to reach it would have contradicted the one thing it promises. The same is true of
        // the media door — it reads and writes files, not a page — so a hub offers it too.
        if (
          !browserFns &&
          toolName !== 'office_tool' &&
          toolName !== 'markdown_tool' &&
          toolName !== 'html_tool' &&
          toolName !== 'asr_tool' &&
          toolName !== 'video_tool' &&
          // A workbook is a file, not a page: reading, creating and editing need the disk alone.
          // Only `render` needs a renderer, and the command refuses by name where there is none.
          toolName !== 'xmind_tool'
        ) {
          return { content: 'Browser window controls are not available. This tool requires the desktop app.', isError: true };
        }

        try {
          const result = await paneExecute({
            command: (args.command as string | string[]) ?? '',
            // Read by `office_tool` and `markdown_tool`: an anchored edit goes to the editor showing
            // the document, never to the file. Absent on a host with no client, and the command says so.
            applyEdit: callbacks?.officeApplyEditFn,
            // Reaches `render`: draw the page in its editor instead of printing the document.
            capturePages: callbacks?.officeCapturePagesFn,
            // `html_tool shot`: draw the page, scripting off.
            captureWebShot: callbacks?.officeWebShotFn,
            // `markdown_tool shot`: the app's own renderer, at the size asked for.
            captureMarkdownShot: callbacks?.officeMarkdownShotFn,
            // Undefined only for the doors that never read it (`office_tool`, the library, media).
            // For `recording_tool` this is the pane or the render host — whichever this host has.
            fns: (toolName === 'video_tool' ? (decoder ?? {}) : (decoder ?? browserFns)) as NonNullable<typeof browserFns>,
            sessionId: this._sessionId,
            workspaceRootPath: this.config.workspace.rootPath,
            // The project this conversation is bound to: bare paths anchor to it, and a session in
            // none anchors to its own folder.
            projectId: this.config.session?.projectId,
            // Project-scoped doors refuse at the handler too, even if a stale tool list calls them.
            hasProject: Boolean(this.config.session?.projectId),
            // The project folder when the session is in one: a door that works on the project's
            // own files counts its default path from here.
            sessionWorkingDirectory: this.resolvedCwd(),
            // Explore is read-only, and a door that writes a file directly is told so, rather
            // than relying on a boundary it does not go through.
            readOnly: this.permissionManager.getPermissionMode() === 'safe',
            // Cloud ASR is another egress: the door refuses it while audio filtering is on, and
            // `audioFiltering: false` is the person's explicit choice to let the recording leave.
            maskingEnabled: callbacks?.maskingEnabledFn?.() === true,
            audioFiltering: callbacks?.audioFilteringFn?.() !== false,
            // Runtime-routed hand-offs (cloud ASR, omni route) report their own target.
            onEgress: (event) => callbacks?.traceEgress?.(event),
            // Recognition resolves its provider at call time; file it as a drill-down. The tool
            // call is the parent when the event has no closer span of its own.
            onDrillDown: (event) =>
              callbacks?.traceDrillDown?.({
                ...event,
                ...(toolCallId && !event.parentRequestId ? { parentToolUseId: toolCallId } : {}),
              }),
          });

          return { content: this.withCommandImages(result.output, result), isError: false };
        } catch (error) {
          // Branch on `err.code` (string), not `instanceof CodedError` — the
          // transport reconstructs a plain Error on the receiving side, so
          // class identity is lost across the wire.
          const rawCode = (error as { code?: unknown } | null)?.code;
          const code = typeof rawCode === 'string' ? rawCode : '';
          const msg = error instanceof Error ? error.message : String(error);
          const friendly = mapBrowserToolErrorCode(code) ?? msg;
          return { content: friendly, isError: true };
        }
      }

      // The device meta-tool: the device is an argument of this one tool, and the nested
      // tool name is resolved against the same callback registry the pane tools use.
      if (toolName === 'device_tool') {
        const deviceFns = getSessionScopedToolCallbacks(this._sessionId)?.deviceFns;
        if (!deviceFns) {
          return {
            content: 'Devices are not available. This tool requires the desktop app connected to a hub.',
            isError: true,
          };
        }
        try {
          const result = await executeDeviceToolCommand({
            tool: args.tool as DeviceToolName,
            device: typeof args.device === 'string' ? args.device : undefined,
            args: (args.args as Record<string, unknown> | undefined) ?? undefined,
            fns: deviceFns,
            sessionId: this._sessionId,
            workspaceRootPath: this.config.workspace.rootPath,
          });
          return { content: this.withCommandImages(result.output, result), isError: false };
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          return { content: `device_tool failed: ${msg}`, isError: true };
        }
      }

      const def = SESSION_TOOL_REGISTRY.get(toolName);
      if (!def) {
        return { content: `Unknown session tool: ${toolName}`, isError: true };
      }
      if (!def.handler) {
        return {
          content: `Session tool '${toolName}' is backend-executed (${def.executionMode}) but has no PiAgent adapter implementation.`,
          isError: true,
        };
      }

      const ctx = this.getSessionToolContext();
      const result: SessionToolResult = await def.handler(ctx, args);

      // Convert ToolResult to subprocess response format
      const text = result.content.map(c => c.text).join('\n');
      return { content: text, isError: !!result.isError };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.debug(`Session tool ${toolName} failed: ${msg}`);
      return { content: `Session tool error: ${msg}`, isError: true };
    }
  }

  /**
   * Show a command result's images the way this backend does: written into the session folder and
   * pointed at with an `image-preview` block. Shared by the pane doors and `device_tool`, because a
   * screenshot means the same thing whichever door asked for it.
   */
  private withCommandImages(
    content: string,
    result: { image?: BrowserCommandImage; images?: BrowserCommandImage[] },
  ): string {
    let output = content
    let picturePath: string | null = null
    if (result.image) {
      const ext = result.image.mimeType === 'image/jpeg' ? 'jpg' : 'png';
      if (result.image.path) {
        // The command already wrote the file (`screenshot --out`); the file is the record and the
        // command text already named it, so show it from there rather than saving a second copy.
        picturePath = result.image.path;
        output += [
          '',
          '```image-preview',
          JSON.stringify({
            src: result.image.path,
            title: 'Screenshot',
          }, null, 2),
          '```',
        ].join('\n');
      } else {
        const sessionPath = getSessionPath(this.config.workspace.rootPath, this._sessionId);
        const imageBuffer = Buffer.from(result.image.data, 'base64');
        const saved = saveBinaryResponse(sessionPath, `browser-screenshot.${ext}`, imageBuffer, result.image.mimeType);

        if (saved.type === 'file_download') {
          picturePath = saved.path
          output += [
            '',
            `Saved screenshot: ${saved.path}`,
            '',
            '```image-preview',
            JSON.stringify({
              src: saved.path,
              title: 'Browser Screenshot',
            }, null, 2),
            '```',
          ].join('\n');
        } else {
          output += `\n\n[Screenshot captured (${Math.round(result.image.sizeBytes / 1024)}KB ${result.image.mimeType}) but failed to save: ${saved.error}]`;
        }
      }
    }

    // A frame that came back as a file is shown from that file — the file is the record, and
    // saving a second copy would be a second record of the same moment. A frame that did not
    // (`recording_tool frames` without `--out`) has no file of its own, so it is saved here for the
    // person to look at, the same way a screenshot is.
    for (const [index, frame] of (result.images ?? []).entries()) {
      let src = frame.path;
      if (!src) {
        const ext = frame.mimeType === 'image/jpeg' ? 'jpg' : 'png';
        const saved = saveBinaryResponse(
          getSessionPath(this.config.workspace.rootPath, this._sessionId),
          `video-frame-${index + 1}.${ext}`,
          Buffer.from(frame.data, 'base64'),
          frame.mimeType,
        );
        if (saved.type !== 'file_download') continue;
        src = saved.path;
      }
      picturePath ??= src
      output += [
        '',
        '```image-preview',
        JSON.stringify({
          src,
          title: src.split(/[/\\]/).pop() ?? 'Frame',
        }, null, 2),
        '```',
      ].join('\n');
    }

    // A picture the model itself cannot see is a capability boundary, not a missing command: the
    // path is the hand-off, and `call_llm` is the door that reads it. Said only in that state, so a
    // seeing model is not taught a detour it does not need.
    if (picturePath && this.config.mainModelSeesImages === false) {
      output += this.config.imageModel
        ? `\n\nThis model cannot see images — give the path above to \`call_llm\`, which reads them with ${this.config.imageModel}.`
        : '\n\nThis model cannot see images, and no vision model is configured — the picture is for the person to open.';
    }
    return output
  }

  /**
   * Handle session_tool_completed from subprocess.
   *
   * NOTE: For proxy-executed session tools, callbacks (onPlanSubmitted, etc.)
   * are already fired by executeSessionTool() via the SessionToolContext.
   * The subprocess sends this event because handleSessionEvent() detects the
   * mcp__session__ prefix; firing callbacks again here would double-fire them.
   */
  private handleSessionToolCompleted(msg: Record<string, unknown>): void {
    const toolName = msg.toolName as string;
    const isError = msg.isError as boolean;
    this.debug(`Session tool completed: ${toolName} (isError=${isError})`);
    // Callbacks already handled by executeSessionTool() — no-op.
  }

  private takePendingEphemeral<T>(
    map: Map<string, PendingEphemeralRequest<T>>,
    id: string,
  ): PendingEphemeralRequest<T> | undefined {
    const pending = map.get(id);
    if (!pending) return undefined;
    map.delete(id);
    clearTimeout(pending.timeout);
    return pending;
  }

  private rejectPendingEphemeralMap<T>(
    map: Map<string, PendingEphemeralRequest<T>>,
    error: Error,
  ): void {
    for (const [id, pending] of map) {
      map.delete(id);
      clearTimeout(pending.timeout);
      pending.reject(error);
    }
  }

  private rejectAllPendingEphemeral(error: Error): void {
    this.rejectPendingEphemeralMap(this.pendingMiniCompletions, error);
    this.rejectPendingEphemeralMap(this.pendingLlmQueries, error);
  }

  /**
   * Handle mini_completion_result from subprocess.
   */
  private handleMiniCompletionResult(msg: Record<string, unknown>): void {
    const id = msg.id as string;
    const text = msg.text as string | null;
    this.takePendingEphemeral(this.pendingMiniCompletions, id)?.resolve({
      text,
      ...(typeof msg.inputTokens === 'number' ? { inputTokens: msg.inputTokens } : {}),
      ...(typeof msg.outputTokens === 'number' ? { outputTokens: msg.outputTokens } : {}),
    });
  }

  /**
   * Handle ensure_session_ready_result from subprocess.
   */
  private handleEnsureSessionReadyResult(msg: Record<string, unknown>): void {
    const id = msg.id as string;
    const sessionId = (msg.sessionId as string | null) ?? null;
    const pending = this.pendingEnsureSessionReady.get(id);
    if (!pending) return;

    this.pendingEnsureSessionReady.delete(id);
    if (sessionId && this.piSessionId !== sessionId) {
      this.piSessionId = sessionId;
      this.config.onSdkSessionIdUpdate?.(sessionId);
    }
    pending.resolve(sessionId);
  }

  /**
   * Handle compact_result from subprocess.
   */
  private handleCompactResult(msg: Record<string, unknown>): void {
    const id = msg.id as string;
    const success = Boolean(msg.success);
    const pending = this.pendingCompactions.get(id);
    if (!pending) return;

    this.pendingCompactions.delete(id);
    if (!success) {
      pending.reject(new Error(String(msg.errorMessage || 'Compaction failed')));
      return;
    }

    const raw = msg.result as Record<string, unknown> | undefined;
    if (!raw) {
      pending.reject(new Error('Compaction returned no result'));
      return;
    }

    pending.resolve({
      summary: String(raw.summary || ''),
      firstKeptEntryId: String(raw.firstKeptEntryId || ''),
      tokensBefore: Number(raw.tokensBefore || 0),
      estimatedTokensAfter: raw.estimatedTokensAfter as PiCompactResult['estimatedTokensAfter'],
      contextUsage: raw.contextUsage as PiCompactResult['contextUsage'],
      compactionSettings: raw.compactionSettings as PiCompactResult['compactionSettings'],
    });
  }

  /**
   * Handle set_auto_compaction_result from subprocess.
   */
  private handleSetAutoCompactionResult(msg: Record<string, unknown>): void {
    const id = msg.id as string;
    const success = Boolean(msg.success);
    const pending = this.pendingAutoCompactionToggles.get(id);
    if (!pending) return;

    this.pendingAutoCompactionToggles.delete(id);
    if (!success) {
      pending.reject(new Error(String(msg.errorMessage || 'Failed to set auto-compaction')));
      return;
    }

    pending.resolve(Boolean(msg.enabled));
  }

  /**
   * Handle update_runtime_config_result from subprocess.
   */
  private handleRuntimeConfigUpdateResult(msg: Record<string, unknown>): void {
    const id = msg.id as string;
    const success = Boolean(msg.success);
    const pending = this.pendingRuntimeConfigUpdates.get(id);
    if (!pending) return;

    this.pendingRuntimeConfigUpdates.delete(id);
    if (!success) {
      pending.reject(new Error(String(msg.errorMessage || 'Runtime config update failed')));
      return;
    }

    pending.resolve(Boolean(msg.updated ?? true));
  }

  /**
   * Handle subprocess exit.
   */
  private handleSubprocessExit(code: number | null, signal: string | null): void {
    this.debug(`Pi subprocess exited: code=${code}, signal=${signal}`);

    // A child that exits before `ready` never spoke the protocol — surface it as
    // a startup failure so the awaiting caller fails fast with a clear cause
    // (plus any captured stderr) instead of waiting for its own timeout.
    if (this.subprocessReadyReject) {
      const reason = signal ? `signal ${signal}` : `code ${code}`;
      const startupStderr = this.getRecentStderr().trim();
      this.failSubprocessStartup(new Error(
        `Pi runtime exited during startup (${reason}) before becoming ready.` +
        (startupStderr ? `\n--- subprocess stderr ---\n${startupStderr}` : ''),
      ));
    }

    this.subprocess = null;
    this.readline = null;
    this.resetSubprocessErrorDedup();
    this.subprocessReady = null;
    this.subprocessReadyResolve = null;
    this.subprocessReadyReject = null;

    // A dead subprocess will never answer the abort handshake.
    this.clearAbortSettle();

    // If we were processing, emit error + complete
    if (this._isProcessing) {
      const exitReason = signal ? `signal ${signal}` : `code ${code}`;
      // A mid-run crash is otherwise a bare exit code with no cause. The
      // subprocess's last stderr lines (a Bun abort, a native crash, a fatal
      // error log) are the only evidence left, so carry a bounded tail into
      // the error the user sees instead of dropping it.
      const crashStderr = this.getRecentStderr().trim().slice(-PiAgent.MAX_CRASH_STDERR_CHARS);
      this.eventQueue.enqueue({
        type: 'error',
        message:
          `Pi subprocess exited unexpectedly (${exitReason})` +
          (crashStderr ? `\n--- subprocess stderr (tail) ---\n${crashStderr}` : ''),
      });
      this.eventQueue.complete();
    }

    // Reject utility calls and clear their deadline timers.
    const exitReason = signal ? `signal ${signal}` : `code ${code}`;
    this.rejectAllPendingEphemeral(
      new Error(`Pi subprocess exited unexpectedly (${exitReason})`),
    );

    // Reject pending ensure_session_ready requests
    for (const [, pending] of this.pendingEnsureSessionReady) {
      pending.reject(new Error(`Pi subprocess exited unexpectedly (${exitReason})`));
    }
    this.pendingEnsureSessionReady.clear();

    // Reject pending compact/toggle requests
    for (const [, pending] of this.pendingCompactions) {
      pending.reject(new Error(`Pi subprocess exited unexpectedly (${exitReason})`));
    }
    this.pendingCompactions.clear();

    for (const [, pending] of this.pendingAutoCompactionToggles) {
      pending.reject(new Error(`Pi subprocess exited unexpectedly (${exitReason})`));
    }
    this.pendingAutoCompactionToggles.clear();

    for (const [, pending] of this.pendingRuntimeConfigUpdates) {
      pending.reject(new Error(`Pi subprocess exited unexpectedly (${exitReason})`));
    }
    this.pendingRuntimeConfigUpdates.clear();

    // Reject all pending tool executions
    for (const [, pending] of this.pendingToolExecutions) {
      pending.reject(new Error('Pi subprocess exited'));
    }
    this.pendingToolExecutions.clear();

    // Drop any cached pre-tool metadata for the dead subprocess.
    this.preToolMetadataByCallId.clear();
  }

  /**
   * Ask subprocess to create/verify the primary session (without sending a prompt)
   * and return the active Pi session ID.
   */
  private async requestEnsureSessionReady(): Promise<string | null> {
    await this.ensureSubprocess();

    const id = `ensure-ready-${++this.rpcIdCounter}`;
    const timeoutMs = 15_000;

    return new Promise<string | null>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingEnsureSessionReady.delete(id);
        reject(new Error(`ensure_session_ready timed out after ${Math.floor(timeoutMs / 1000)}s`));
      }, timeoutMs);

      this.pendingEnsureSessionReady.set(id, {
        resolve: (sessionId) => {
          clearTimeout(timer);
          resolve(sessionId);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });

      this.send({ type: 'ensure_session_ready', id });
    });
  }

  /**
   * Ask subprocess to compact the active session context.
   */
  private async requestCompact(customInstructions?: string): Promise<PiCompactResult> {
    const epoch = this.compactionEpoch;
    await this.ensureSubprocess();
    if (epoch !== this.compactionEpoch) throw new Error('Compaction aborted');

    const id = `compact-${++this.rpcIdCounter}`;
    const timeoutMs = this.compactTimeoutMs;

    return new Promise<PiCompactResult>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!this.pendingCompactions.has(id)) return;
        this.pendingCompactions.delete(id);
        // Cancel the work in the child as well (OSS #1060): the epoch bump turns a
        // late compact_result and the /compact continuation into no-ops, and
        // `abort` makes the subprocess call session.abort(), which cancels the
        // in-flight summarization instead of leaving it running behind a
        // rejected promise.
        this.compactionEpoch++;
        this.send({ type: 'abort' });
        reject(new Error(`Compaction timed out after ${Math.floor(timeoutMs / 1000)}s and was cancelled`));
      }, timeoutMs);

      this.pendingCompactions.set(id, {
        resolve: (result) => {
          clearTimeout(timer);
          resolve(result);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });

      this.send({ type: 'compact', id, customInstructions });
    });
  }

  /**
   * Ask subprocess to enable/disable auto-compaction.
   *
   * Deliberately does not call `ensureSubprocess`: the only caller runs inside
   * `spawnSubprocess`, where awaiting the spawn would wait on itself.
   */
  private sendSetAutoCompaction(enabled: boolean): Promise<boolean> {
    const id = `set-auto-compaction-${++this.rpcIdCounter}`;
    const timeoutMs = 15_000;

    return new Promise<boolean>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingAutoCompactionToggles.delete(id);
        reject(new Error(`set_auto_compaction timed out after ${Math.floor(timeoutMs / 1000)}s`));
      }, timeoutMs);

      this.pendingAutoCompactionToggles.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });

      this.send({ type: 'set_auto_compaction', id, enabled });
    });
  }

  /**
   * Ask subprocess to refresh runtime-affecting custom endpoint config in-place.
   */
  private async requestRuntimeConfigUpdate(update: BackendRuntimeUpdate): Promise<boolean> {
    if (!this.subprocess) return true;

    const id = `runtime-config-${++this.rpcIdCounter}`;
    const timeoutMs = 15_000;
    const runtime = update.runtime ?? {};

    return new Promise<boolean>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRuntimeConfigUpdates.delete(id);
        reject(new Error(`update_runtime_config timed out after ${Math.floor(timeoutMs / 1000)}s`));
      }, timeoutMs);

      this.pendingRuntimeConfigUpdates.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });

      this.send({
        type: 'update_runtime_config',
        id,
        model: update.model,
        providerType: update.providerType,
        authType: update.authType,
        baseUrl: runtime.baseUrl,
        customEndpoint: runtime.customEndpoint,
        customModels: runtime.customModels,
      });
    });
  }

  /**
   * Ensure branched Pi sessions are backend-ready before first user message.
   * Called by SessionManager during branch creation to avoid creating
   * transcript-only branches without real Pi session context.
   */
  override async ensureBranchReady(): Promise<void> {
    const isBranchedSession = !!this.config.session?.branchFromMessageId;
    if (!isBranchedSession) return;

    // Branched sessions must include parent session path metadata for Pi forking.
    if (!this.config.session?.branchFromSessionPath) {
      throw new Error('Pi branch preflight failed: missing branchFromSessionPath metadata');
    }

    const sessionId = await this.requestEnsureSessionReady();
    if (!sessionId) {
      throw new Error('Pi branch preflight failed: subprocess did not provide a session ID');
    }

    if (this.piSessionId !== sessionId) {
      this.piSessionId = sessionId;
      this.config.onSdkSessionIdUpdate?.(sessionId);
    }
  }

  // ============================================================
  // Chat (AsyncGenerator backed by the subprocess event queue)
  // ============================================================

  protected async *chatImpl(
    messageParam: string,
    attachments?: FileAttachment[],
    options?: ChatOptions
  ): AsyncGenerator<AgentEvent> {
    let message = messageParam;
    const compactMatch = message.trim().match(/^\/compact(?:\s+([\s\S]+))?$/i);
    const compactEpoch = this.compactionEpoch;
    // Reset state for new turn
    this._isProcessing = true;
    this.abortReason = undefined;

    // A turn may only begin once the interrupted one is over in the subprocess.
    // "Send now" on a queued message interrupts and replays ~50 ms later; without
    // this wait the aborted run's trailing agent_end lands in *this* turn's queue
    // and completes it before the model answers (the message then looks like it
    // was sent and instantly stopped). Resetting the queue afterwards also drops
    // anything that slipped in while we waited.
    await this.awaitAbortSettle();
    // A Stop that landed during the wait is newer than this send: don't start a
    // turn the user already cancelled. (forceAbort/abort clear _isProcessing.)
    if (!this._isProcessing) {
      this.debug('Turn cancelled while waiting for the previous abort to settle');
      return;
    }
    this.eventQueue.reset();
    this.adapter.startTurn();

    // Fire UserPromptSubmit hook event (fire-and-forget)
    this.emitAutomationEvent('UserPromptSubmit', {
      hook_event_name: 'UserPromptSubmit',
      prompt: message,
    });

    // Refresh session-scoped tool callbacks (for SubmitPlan, source auth, etc.)
    // IMPORTANT: merge (don't replace) so SessionManager-provided browserPaneFns
    // survives across turns.
    const sessionId = this.config.session?.id;
    if (sessionId) {
      mergeSessionScopedToolCallbacks(sessionId, {
        onPlanSubmitted: (planPath) => this.onPlanSubmitted?.(planPath),
        onAuthRequest: (request) => this.onAuthRequest?.(request),
        queryFn: (request) => this.queryLlm(request),
        maskImageFn: (data, mimeType) => this.maskOutboundImage(data, mimeType),
        maskTextFn: (text) => this.maskOutboundFileText(text),
        maskingEnabledFn: () => this.config.session?.masking?.enabled === true,
        maskingFingerprintFn: () => maskingSettingsFingerprint(this.config.session?.masking),
        audioFilteringFn: () => this.config.session?.masking?.audioFiltering !== false,
        traceEgress: (event) => {
          void traceToolEgress(
            { sessionDir: this.traceSessionDir(), backend: 'pi', ...this.traceIdentity() },
            {
              ...(this.currentTraceRequestId ? { requestId: this.currentTraceRequestId } : {}),
              toolName: event.toolName,
              ...(event.input !== undefined ? { input: event.input } : {}),
              target: event.target,
            },
          );
        },
        traceDrillDown: (event) => {
          void this.traceDrillDownEvent(event);
        },
        traceDrillDownStart: (event) => this.traceDrillDownStart(event),
        traceDrillDownEnd: (event) => this.traceDrillDownEnd(event),
      });
    }

    // A per-turn thinking override (adaptive thinking) is sent before the prompt and the
    // session level restored when the turn ends (Pi applies thinking per subprocess session).
    let turnThinkingOverride: ThinkingLevel | undefined;
    try {
      // Ensure subprocess is spawned and ready
      try {
        await this.ensureSubprocess();
      } catch (subprocessError) {
        const errorMsg = subprocessError instanceof Error ? subprocessError.message : String(subprocessError);
        this.debug(`Failed to spawn Pi subprocess: ${errorMsg}`);

        // If resume failed, clear and try fresh
        if (this.piSessionId && !options?.isRetry) {
          this.piSessionId = null;
          this.killSubprocess();
          this.clearSessionForRecovery();
          this.clearPinnedPromptSnapshot();

          const recoveryContext = this.buildRecoveryContext();
          if (recoveryContext) {
            message = recoveryContext + message;
            this.debug('Injected recovery context into message');
          }

          await this.ensureSubprocess();
        } else {
          throw subprocessError;
        }
      }

      if (compactMatch) {
        if (compactEpoch !== this.compactionEpoch) throw new Error('Compaction aborted');
        const customInstructions = compactMatch[1]?.trim() || undefined;
        // Instructions riding on `/compact` are user-typed prose; mask them like any other
        // outbound text. The compaction itself runs on the subprocess's already-masked history.
        const outboundInstructions = customInstructions
          ? await this.maskOutboundFileText(customInstructions)
          : undefined;
        const compactResult = await this.requestCompact(outboundInstructions);
        if (compactEpoch !== this.compactionEpoch) throw new Error('Compaction aborted');
        this.resetPrerequisiteState();
        yield* this.adapter.adaptContextUsage(compactResult, true, compactResult.estimatedTokensAfter);
        // A consumer can stop between yielded occupancy and success.
        if (compactEpoch !== this.compactionEpoch) throw new Error('Compaction aborted');
        yield {
          type: 'info',
          message: `Compacted context to fit within limits (from ~${compactResult.tokensBefore.toLocaleString()} tokens)`,
          compactionTrigger: 'manual',
        };
        yield { type: 'complete' };
        return;
      }

      // Build system prompt from a pinned session snapshot. Pi folds stable
      // blocks into its cached system prefix, so changing these mid-session
      // would silently churn cache and diverge from Claude's behavior.
      const boundProject = this.loadBoundProject();
      const currentPreferencesPrompt = formatPreferencesForPrompt();
      const currentIncludeCoAuthoredBy = getCoAuthorPreference();
      const currentProjectContext = boundProject ? this.buildProjectPromptContext(boundProject) : null;

      if (this.pinnedPreferencesPrompt === null) {
        this.pinnedPreferencesPrompt = currentPreferencesPrompt;
        this.pinnedIncludeCoAuthoredBy = currentIncludeCoAuthoredBy;
        this.pinnedProjectContext = currentProjectContext;
      } else {
        // Report what drifted, not that something did: instructions baked into the prefix
        // can only be applied by a new session, while the project's files can simply be
        // re-read — so one sentence covering both would give the wrong advice to one of
        // them. See core/prompt-drift.ts.
        const drifted = collectPromptDrift({
          currentPreferencesPrompt,
          pinnedPreferencesPrompt: this.pinnedPreferencesPrompt,
          currentIncludeCoAuthoredBy,
          pinnedIncludeCoAuthoredBy: this.pinnedIncludeCoAuthoredBy,
          currentProject: currentProjectContext,
          pinnedProject: this.pinnedProjectContext,
        });
        if (drifted.length > 0) {
          const paths = {
            memoryPath: currentProjectContext?.memoryPath ?? this.pinnedProjectContext?.memoryPath,
            assetsPath: currentProjectContext?.assetsPath ?? this.pinnedProjectContext?.assetsPath,
          };
          for (const kind of this.promptDrift.take(drifted)) {
            this.debug(`[chat] Prompt drift: ${kind}`);
            yield { type: 'info', message: formatPromptDriftNotice(kind, paths) };
          }
        }
      }

      // Read once: the prompt and the tool list must agree on which doors exist.
      const toolSurface = getToolSurfaceState(this._sessionId);
      const systemPrompt = getSystemPrompt(
        this.pinnedPreferencesPrompt ?? undefined,
        this.config.debugMode,
        this.config.workspace.rootPath,
        // Project context files stay project-scoped; the working directory is the session folder.
        this.projectFolderPath ?? this.config.session?.workingDirectory,
        this.config.systemPromptPreset,
        'Craft Agents Backend', // backendName
        this.pinnedIncludeCoAuthoredBy ?? undefined,
        this.pinnedProjectContext ?? undefined,
        // The session's latched door, not the live switch: a switch turned off mid-conversation
        // must not rewrite this cached prefix. The next compaction releases it.
        toolSurface.browser,
        { resources: toolSurface.sourceResources, prompts: toolSurface.sourcePrompts },
      );

      // Build context from sources
      const sourceContext = this.sourceManager.formatSourceState();

      const promptModeDiagnostics = getPermissionModeDiagnostics(this._sessionId)
      this.debug(
        `[ModeSnapshot] sessionId=${this._sessionId} chatPrompt mode=${promptModeDiagnostics.permissionMode} ` +
        `modeVersion=${promptModeDiagnostics.modeVersion} changedBy=${promptModeDiagnostics.lastChangedBy} changedAt=${promptModeDiagnostics.lastChangedAt}`
      )

      // Build context parts using centralized PromptBuilder, split into stable
      // vs volatile (issue #862). Stable blocks (workspace capabilities, working
      // directory) stay in the cached system prefix; volatile blocks (date/time,
      // session_state, source state) ride the user-message tail so a per-turn
      // re-stamp doesn't invalidate the prompt cache. buildVolatileContextParts
      // consumes the one-shot mode-change signal, so it is called exactly once.
      const plansFolderPath = getSessionPlansPath(this.config.workspace.rootPath, this._sessionId);
      const stableParts = this.promptBuilder.buildStableContextParts();
      const volatileParts = this.promptBuilder.buildVolatileContextParts(
        {
          plansFolderPath,
          // The session's project folder — named in `<session_state>` so the agent knows where
          // its specs go (and that Explore mode lets it write them there).
          projectFolderPath: boundProject?.folderPath,
        },
        sourceContext
      );

      // Process attachments
      const attachmentParts: string[] = [];
      const images: Array<{ type: string; data: string; mimeType: string }> = [];

      // The runtime is also what tells the subprocess to mask tool results: the map lives
      // here (single writer), so the child asks back rather than opening its own copy.
      const sessionDir = join(this.config.workspace.rootPath, 'sessions', this.config.session?.id || this._sessionId);
      const runtime = await getSessionRuntime(
        sessionDir,
        this.config.session?.masking ? this.config.session.masking : undefined,
      );

      for (const att of attachments || []) {
        if (att.mimeType?.startsWith('image/') && att.base64) {
          const masked = runtime
            ? await maskImageForEgress(runtime, Buffer.from(att.base64, 'base64'), att.mimeType)
            : undefined;
          images.push({
            type: 'image',
            data: masked ? masked.data.toString('base64') : att.base64,
            mimeType: masked ? masked.mimeType : att.mimeType,
          });
        } else if (att.mimeType?.startsWith('image/') && (att.storedPath || att.path)) {
          attachmentParts.push(`[Attached image: ${att.name}]\n[Stored at: ${att.storedPath || att.path}]`);
        } else if (att.mimeType === 'application/pdf') {
          // Pi's prompt takes images but not PDF documents. Hand over the stored copy and
          // let the agent read it: the read result comes back through this process and is
          // masked there, so inlining the text here would duplicate that chain with worse
          // layout. The file name is masked with the rest of the prompt like any path.
          const pdfPath = att.storedPath || att.path;
          if (pdfPath) attachmentParts.push(`[Attached PDF: ${att.name}]\n[Stored at: ${pdfPath}]`);
        } else if (att.storedPath) {
          let pathInfo = `[Attached file: ${att.name}]\n[Stored at: ${att.storedPath}]`;
          if (att.markdownPath) {
            pathInfo += `\n[Markdown version: ${att.markdownPath}]`;
          }
          attachmentParts.push(pathInfo);
        }
      }

      // System prompt carries only stable context (issue #862): the system block
      // is pi-ai's cache prefix before all history, so anything volatile here
      // re-stamps the prefix every turn and drops cacheRead to 0. Volatile blocks
      // ride the user-message tail instead — exactly as the Claude path already
      // does (buildTextPrompt / buildSDKUserMessage append context to the tail).
      const fullSystemPrompt = [
        systemPrompt,
        ...stableParts,
      ].filter(Boolean).join('\n\n');

      // User message: volatile context + attachments + the actual message
      // (skill read directive is already prepended to message by BaseAgent.chat())
      const userParts = [
        ...volatileParts,
        ...attachmentParts,
        message,
      ].filter(Boolean);
      const userMessage = userParts.join('\n\n');

      // Masking happens here, at the composition point, and nowhere else: this object is
      // exactly what the model will read. `undefined` means the switch is off, and the two
      // strings below are sent untouched.
      const maskedPrompt = await maskPrompt({
        sessionDir: join(this.config.workspace.rootPath, 'sessions', this.config.session?.id || this._sessionId),
        ...(this.config.session?.masking ? { settings: this.config.session.masking } : {}),
        text: userMessage,
        systemPrompt: fullSystemPrompt,
      });
      const outboundMessage = maskedPrompt?.text ?? userMessage;
      const outboundSystemPrompt = maskedPrompt?.systemPrompt ?? fullSystemPrompt;

      // Trace what the model is about to read (post-mask), so "did masking work" can be
      // answered by looking rather than by trusting. Off unless CRAFT_TRACE_REQUESTS=1.
      const traceSessionDir = join(this.config.workspace.rootPath, 'sessions', this.config.session?.id || this._sessionId);
      this.traceEgressSent.clear();
      this.traceToolInputs.clear();
      this.traceToolResults.clear();
      const previousToolCalls = this.tracePreviousToolCalls.splice(0, this.tracePreviousToolCalls.length);
      this.currentTraceRequestId = await traceRequest(
        {
          sessionDir: traceSessionDir,
          backend: 'pi',
          ...this.traceIdentity(),
          ...(this._model ? { model: this._model } : {}),
          ...(this.config.connectionSlug ? { connection: this.config.connectionSlug } : {}),
        },
        {
          messages: [{ role: 'user', content: outboundMessage }],
          systemPrompt: outboundSystemPrompt,
          tools: this.traceToolsForRequest(),
          ...(previousToolCalls.length > 0 ? { previousToolCalls } : {}),
          addedText: message,
        },
      );
      this.traceTurnStartedAt = Date.now();


      if (options?.thinkingOverride && options.thinkingOverride !== this._thinkingLevel) {
        turnThinkingOverride = options.thinkingOverride;
        this.send({ type: 'set_thinking_level', level: turnThinkingOverride });
      }

      // A switch flipped between turns must apply to this prompt, not the next session: the
      // subprocess is about to build its tool list from the last registration.
      this.refreshSessionToolDefs();

      // Send prompt to subprocess
      const turnId = `turn-${++this.rpcIdCounter}`;
      this.send({
        type: 'prompt',
        id: turnId,
        message: outboundMessage,
        systemPrompt: outboundSystemPrompt,
        images: images.length > 0 ? images : undefined,
        maskingEnabled: !!runtime,
      });

      // Yield events as they arrive. The source-activation drain controller
      // captures a pending restart on the first triggering tool_result and
      // drains sibling tool_results from the same parallel-tool batch before
      // firing `source_activated` + `forceAbort` — Pi's subprocess only picks
      // up new proxy tools on the next handlePrompt, so the restart is needed
      // here too. Without the drain, sibling tool_results from parallel
      // source_test calls are lost (#790).
      const sourceActivationDrain = new SourceActivationDrainController('fire-on-non-tool-result');
      for await (const event of this.eventQueue.drain()) {
        // Pre-yield check: when we're past capture and the incoming event is
        // not a tool_result, fire BEFORE yielding it (the event belongs to
        // the about-to-be-aborted next turn — letting it through would leak
        // a fragment of the cancelled response into the session journal).
        const preFire = sourceActivationDrain.shouldFireBeforeEvent(event);
        if (preFire) {
          this.debug(`source_test activated "${preFire.sourceSlug}", drained sibling tool_results, restarting turn`);
          yield preFire;
          this.forceAbort(AbortReason.SourceActivated);
          return;
        }

        if (sourceActivationDrain.observe(event, () => this.consumePendingSourceActivationRestart())) {
          yield event;
          continue;
        }

        yield event;
      }

      // Stream-end fallback: queue drained naturally with a captured restart
      // still pending. Fire and return (no further events expected).
      const sourceActivationFireAtEnd = sourceActivationDrain.shouldFireAtBoundary();
      if (sourceActivationFireAtEnd) {
        this.debug(`source_test activated "${sourceActivationFireAtEnd.sourceSlug}", stream ended with pending restart, restarting turn`);
        yield sourceActivationFireAtEnd;
        this.forceAbort(AbortReason.SourceActivated);
        return;
      }
    } catch (error) {
      if (compactMatch) yield { type: 'compaction_failed' };
      if (error instanceof Error && error.message.includes('abort')) {
        if (compactMatch) yield { type: 'complete' };
        if (this.abortReason === AbortReason.PlanSubmitted) {
          return;
        }
        if (this.abortReason === AbortReason.AuthRequest) {
          return;
        }
        // A plan/auth hand-off is control moving to the UI, not a failed answer; a /compact
        // failure has no request of its own to close.
        if (!compactMatch) {
          this.traceTurnFailure('truncated', 'Turn stopped before the reply finished.', 'aborted');
        }
        return;
      }

      const errorObj = error instanceof Error ? error : new Error(String(error));
      const typedError = this.parsePiError(errorObj);
      if (!compactMatch) this.traceTurnFailure('error', errorObj.message);

      if (typedError.code !== 'unknown_error') {
        yield { type: 'typed_error', error: typedError };
      } else {
        yield { type: 'error', message: errorObj.message };
      }

      yield { type: 'complete' };
    } finally {
      this._isProcessing = false;
      if (turnThinkingOverride) {
        try {
          this.send({ type: 'set_thinking_level', level: this._thinkingLevel });
        } catch (error) {
          this.debug(`Could not restore thinking level after the turn: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    }
  }

  // ============================================================
  // Permission Handling
  // ============================================================

  /**
   * Respond to a pending permission request.
   * Permission checking now happens in the main process, so this resolves locally.
   */
  respondToPermission(requestId: string, allowed: boolean, alwaysAllow?: boolean): void {
    const pending = this.pendingPermissions.get(requestId);
    if (pending) {
      this.pendingPermissions.delete(requestId);
      // "Always Allow": remember exactly what the permission check computed (see permission-remember.ts).
      if (alwaysAllow && allowed && pending.remember) {
        this.permissionManager.remember(pending.remember);
      }
      pending.resolve(allowed);
    }
  }

  // ============================================================
  // Model Forwarding
  // ============================================================

  async updateRuntimeConfig(update: BackendRuntimeUpdate): Promise<boolean> {
    const previousModel = this.getModel();
    const previousRuntime = getBackendRuntime(this.config);

    this.config = {
      ...this.config,
      providerType: update.providerType ?? this.config.providerType,
      authType: update.authType ?? this.config.authType,
      model: update.model,
      runtime: {
        ...previousRuntime,
        ...(update.runtime ?? {}),
      },
    };
    this._model = update.model;

    if (!this.subprocess) {
      this.debug(`Runtime config updated locally (no subprocess): ${previousModel} → ${update.model}`);
      return true;
    }

    const updated = await this.requestRuntimeConfigUpdate({
      ...update,
      providerType: this.config.providerType,
      authType: this.config.authType,
      runtime: getBackendRuntime(this.config),
    });
    this.debug(`Runtime config refreshed in subprocess: ${previousModel} → ${update.model}`);
    return updated;
  }

  override setModel(model: string): void {
    const previousModel = this.getModel();
    super.setModel(model);
    // Forward to subprocess so it uses the new model on next turn
    if (this.subprocess) {
      this.debug(`Forwarding model change to subprocess: ${previousModel} → ${model}`);
      this.send({ type: 'set_model', model });
    } else {
      this.debug(`Model updated but no subprocess to forward to: ${previousModel} → ${model}`);
    }
  }

  override setThinkingLevel(level: ThinkingLevel): void {
    const previousLevel = this.getThinkingLevel();
    super.setThinkingLevel(level);
    // Forward to subprocess so it uses the new thinking level on next turn
    if (this.subprocess) {
      this.debug(`Forwarding thinking level change to subprocess: ${previousLevel} → ${level}`);
      this.send({ type: 'set_thinking_level', level });
    } else {
      this.debug(`Thinking level updated but no subprocess to forward to: ${previousLevel} → ${level}`);
    }
  }

  // ============================================================
  // Source / MCP Integration
  // ============================================================

  override async setSourceServers(
    mcpServers: Record<string, SdkMcpServerConfig>,
    apiServers: Record<string, unknown>,
    intendedSlugs?: string[]
  ): Promise<void> {
    // BaseAgent.setSourceServers() handles:
    //   1. SourceManager state tracking (active slugs)
    //   2. McpClientPool sync (connecting/disconnecting MCP + API sources)
    await super.setSourceServers(mcpServers, apiServers, intendedSlugs);

    // Register pool's proxy tool defs with subprocess so the model can call them.
    this.registerPoolToolsWithSubprocess();
  }

  // ============================================================
  // Lifecycle
  // ============================================================

  isProcessing(): boolean {
    return this._isProcessing;
  }

  async abort(reason?: string): Promise<void> {
    this.cancelPendingCompactions();
    // Fire Stop hook event (fire-and-forget)
    this.emitAutomationEvent('Stop', { hook_event_name: 'Stop' });

    // Deny all pending permissions
    for (const [, pending] of this.pendingPermissions) {
      pending.resolve(false);
    }
    this.pendingPermissions.clear();
    this.turnAbort.abort();

    // Send abort to subprocess
    this.send({ type: 'abort' });
    this.armAbortSettle();
    this.eventQueue.complete();

    // Clear bridge cache for this interrupted turn.
    this.preToolMetadataByCallId.clear();
    this.flushInterruptedTraceTools();
  }

  forceAbort(reason: AbortReason): void {
    this.cancelPendingCompactions();
    // Fire Stop hook event (fire-and-forget)
    this.emitAutomationEvent('Stop', { hook_event_name: 'Stop' });

    this.abortReason = reason;
    this._isProcessing = false;

    // Reject all pending permissions
    for (const [, pending] of this.pendingPermissions) {
      pending.resolve(false);
    }
    this.pendingPermissions.clear();
    this.turnAbort.abort();

    // Reject all pending tool executions
    for (const [, pending] of this.pendingToolExecutions) {
      pending.reject(new Error(`Force aborted: ${reason}`));
    }
    this.pendingToolExecutions.clear();

    // Signal turn complete to wake up any waiting consumers
    this.eventQueue.complete();

    // Drop any held overflow/auto-retry recovery state. On abort the SDK
    // cancels an in-flight retry backoff (auto_retry_end "Retry cancelled")
    // and emits no further agent_end, so a stale hold would leak into the
    // next turn and keep its queue open.
    this.adapter.resetRecoveryState();

    // Clear bridge cache for aborted turn.
    this.preToolMetadataByCallId.clear();
    this.flushInterruptedTraceTools();

    // For PlanSubmitted and AuthRequest, just interrupt the turn
    if (reason === AbortReason.PlanSubmitted || reason === AbortReason.AuthRequest) {
      return;
    }

    // For other reasons, send abort to subprocess. The next chat() waits for the
    // subprocess's `abort_settled` so the aborted run's trailing events cannot
    // close it (see abortSettlePromise).
    this.send({ type: 'abort' });
    this.armAbortSettle();
  }

  /**
   * Redirect mid-stream via Pi SDK's steer().
   * Delivers the message after the current tool finishes, skips remaining
   * queued tools, and continues with full context intact.
   * Events flow through the existing generator — no abort needed.
   */
  override canSteerNow(): boolean {
    return this._isProcessing && !!this.subprocess && !this.isCompactionInFlight();
  }

  override redirect(message: string): boolean {
    if (this.isCompactionInFlight()) {
      // A manual /compact owns this turn: no agent loop is running to consume a
      // steer, so it would vanish (OSS #1058). Refuse without aborting the
      // compaction; the session layer queues the message for replay.
      this.debug('Steer refused during manual compaction; message must be queued');
      return false;
    }
    if (!this._isProcessing || !this.subprocess) {
      // Not streaming or no subprocess — fall back to abort
      this.forceAbort(AbortReason.Redirect);
      return false;
    }
    this.debug(`Steering mid-stream: "${message.slice(0, 100)}"`);
    this.send({ type: 'steer', message });
    return true;
  }

  /** A pending manual compact RPC owns the turn; see AgentBackend.isCompactionInFlight. */
  override isCompactionInFlight(): boolean {
    return this.pendingCompactions.size > 0;
  }

  // ============================================================
  // Session ID overrides — Pi maintains its own subprocess session id
  // ============================================================

  override getSessionId(): string | null {
    return this.piSessionId;
  }

  override setSessionId(sessionId: string | null): void {
    this.piSessionId = sessionId;
  }

  override setWorkspace(workspace: Workspace): void {
    super.setWorkspace(workspace);
    this.piSessionId = null;
    this._sessionToolContext = null;
    this.killSubprocess();
  }

  override clearHistory(): void {
    this.piSessionId = null;
    this.killSubprocess();
    super.clearHistory();
    this.debug('History cleared - next chat will start new subprocess');
  }

  destroy(): void {
    this.stopConfigWatcher();

    // Unregister session-scoped tool callbacks
    if (this.config.session?.id) {
      unregisterSessionScopedToolCallbacks(this.config.session.id);
    }

    this._sessionToolContext = null;
    // Pool clients are owned by the main process — don't close them here.
    this.killSubprocess();
    this.debug('PiAgent destroyed');
  }

  async disposeForRestart(): Promise<void> {
    this.stopConfigWatcher();

    if (this.config.session?.id) {
      unregisterSessionScopedToolCallbacks(this.config.session.id);
    }

    this._sessionToolContext = null;
    await this.killSubprocessGracefully();
    this.debug('PiAgent disposed for restart');
  }

  /**
   * Reconnect by killing subprocess -- next chat() will spawn fresh.
   */
  async reconnect(): Promise<void> {
    this.killSubprocess();
    this.debug('PiAgent reconnected (subprocess will be respawned on next chat)');
  }

  /**
   * Gracefully stop the subprocess and wait briefly for the child to exit.
   * Used before an idle runtime restart so we don't leave transient children behind.
   */
  private async killSubprocessGracefully(timeoutMs = 2_000): Promise<void> {
    this.cancelPendingCompactions();
    this.rejectAllPendingEphemeral(new Error('Pi subprocess stopped'));

    // An intentional stop is not a startup crash. Answer anyone still waiting on `ready`
    // before the exit event can report the SIGTERM below as the child dying on its own.
    this.failSubprocessStartup(new Error('Pi runtime was stopped before it became ready'));
    // Release the spawn slot: an in-flight spawn sees the rejection and discards its child,
    // while the next caller may start a fresh one instead of waiting for the stopped attempt.
    this.spawnInFlight = null;

    const child = this.subprocess;
    if (!child) {
      this.killSubprocess();
      return;
    }

    const pid = child.pid;
    const waitForExit = new Promise<{ code: number | null; signal: string | null }>((resolve) => {
      if (child.exitCode !== null || child.signalCode) {
        resolve({ code: child.exitCode, signal: child.signalCode });
        return;
      }
      child.once('exit', (code, signal) => resolve({ code, signal }));
    });

    try {
      this.send({ type: 'shutdown' });
    } catch {
      // stdin may already be closed
    }

    child.kill('SIGTERM');
    let result = await Promise.race([
      waitForExit,
      new Promise<null>(resolve => setTimeout(() => resolve(null), timeoutMs)),
    ]);

    if (!result && this.subprocess === child) {
      this.debug(`Pi subprocess ${pid ?? '(unknown pid)'} did not exit after ${timeoutMs}ms; sending SIGKILL`);
      child.kill('SIGKILL');
      result = await Promise.race([
        waitForExit,
        new Promise<null>(resolve => setTimeout(() => resolve(null), 1_000)),
      ]);
    }

    if (this.readline) {
      this.readline.close();
      this.readline = null;
    }
    if (this.subprocess === child) {
      this.subprocess = null;
    }
    this.subprocessReady = null;
    this.subprocessReadyResolve = null;
    this.callbackPort = 0;
    this.preToolMetadataByCallId.clear();
    this.adapter.resetRecoveryState();

    if (result) {
      this.debug(`Pi subprocess ${pid ?? '(unknown pid)'} stopped for restart: code=${result.code}, signal=${result.signal}`);
    } else {
      this.debug(`Pi subprocess ${pid ?? '(unknown pid)'} stop timed out after SIGKILL`);
    }
  }

  /**
   * Kill the subprocess and clean up resources.
   */
  private cancelPendingCompactions(): void {
    this.compactionEpoch++;
    for (const pending of this.pendingCompactions.values()) {
      pending.reject(new Error('Compaction aborted'));
    }
    this.pendingCompactions.clear();
  }

  private killSubprocess(): void {
    this.cancelPendingCompactions();
    this.rejectAllPendingEphemeral(new Error('Pi subprocess stopped'));

    // An intentional stop is not a startup crash. Answer anyone still waiting on `ready`
    // before the exit event can report the SIGTERM below as the child dying on its own.
    this.failSubprocessStartup(new Error('Pi runtime was stopped before it became ready'));
    // Release the spawn slot for the next caller (see killSubprocessGracefully).
    this.spawnInFlight = null;

    if (this.readline) {
      this.readline.close();
      this.readline = null;
    }

    if (this.subprocess) {
      // Try graceful shutdown first
      try {
        this.send({ type: 'shutdown' });
      } catch {
        // stdin may already be closed
      }
      this.subprocess.kill('SIGTERM');
      this.subprocess = null;
    }

    this.subprocessReady = null;
    this.subprocessReadyResolve = null;
    this.callbackPort = 0;
    this.preToolMetadataByCallId.clear();

    // Clear any in-flight overflow/auto-retry recovery state so a stale
    // fallback timer doesn't fire on a torn-down adapter.
    this.adapter.resetRecoveryState();

    // Release any turn waiting on the abort handshake of the process we stopped.
    this.clearAbortSettle();
  }

  // ============================================================
  // Mini Completion (for title generation + summarization)
  // ============================================================

  /**
   * Run a simple text completion via the subprocess.
   * Sends a mini_completion request and waits for the result.
   */
  async runMiniCompletion(prompt: string): Promise<string | null> {
    // The prompt is a model egress (title, summary, large-result digest). Mask it when this
    // agent carries masking settings; a throwaway agent gets its text masked by its caller.
    const maskedPrompt = await this.maskOutboundFileText(prompt)

    // Titles, summaries and connection tests are model egress too; file them as drill-downs.
    const traceOptions = this.config.session?.id
      ? {
          sessionDir: this.traceSessionDir(),
          backend: 'pi' as const,
          ...this.traceIdentity(),
          ...(this.config.miniModel ? { model: this.config.miniModel } : {}),
        }
      : undefined;
    const traceId = traceOptions
      ? await traceRequest(traceOptions, {
          origin: 'mini',
          ...(this.currentTraceRequestId ? { parentRequestId: this.currentTraceRequestId } : {}),
          messages: [{ role: 'user', content: maskedPrompt }],
        })
      : undefined;

    const startedAt = Date.now();
    try {
      // If subprocess isn't running, spawn it
      await this.ensureSubprocess();

      const id = `mini-${++this.rpcIdCounter}`;
      const resultPromise = new Promise<MiniCompletionResult>((resolve, reject) => {
        const timeout = setTimeout(() => {
          const pending = this.takePendingEphemeral(this.pendingMiniCompletions, id);
          if (!pending) return;

          this.debug(`[runMiniCompletion] Timed out after ${LLM_QUERY_TIMEOUT_MS / 1000}s`);
          this.send({ type: 'cancel_ephemeral_query', id });
          pending.resolve({ text: null });
        }, LLM_QUERY_TIMEOUT_MS);
        this.pendingMiniCompletions.set(id, { resolve, reject, timeout });
      });

      this.send({ type: 'mini_completion', id, prompt: maskedPrompt });

      const result = await resultPromise;
      const text = result.text;
      this.debug(`[runMiniCompletion] Result: ${text ? `"${text.slice(0, 200)}"` : 'null'}`);
      if (traceOptions && traceId) {
        await traceReply(traceOptions, {
          requestId: traceId,
          message: { role: 'assistant', content: text ?? '' },
          status: 'ok',
          ms: Date.now() - startedAt,
          ...(result.inputTokens !== undefined || result.outputTokens !== undefined
            ? { usage: { tokIn: result.inputTokens, tokOut: result.outputTokens } }
            : {}),
        });
      }
      return text;
    } catch (error) {
      if (traceOptions && traceId) {
        await traceReply(traceOptions, {
          requestId: traceId,
          message: { role: 'error', content: error instanceof Error ? error.message : String(error) },
          status: 'error',
        });
      }
      throw error;
    }
  }

  /**
   * Execute an LLM query via the subprocess.
   * Used by session-scoped tool callbacks (call_llm).
   *
   * Sends the full LLMQueryRequest over the `llm_query` RPC so the subprocess's
   * model-aware queryLlm() can honor `request.model`, `request.systemPrompt`,
   * and (transitively via buildCallLlmRequest) `request.outputSchema`.
   * See packages/shared/CLAUDE.md → "queryLlm backend contract" and
   * packages/pi-agent-server/src/index.ts → handleLlmQuery for the invariant.
   */
  async queryLlm(request: LLMQueryRequest): Promise<LLMQueryResult> {
    this.debug('[PiAgent.queryLlm] Starting');

    // A drill-down record: the inner request and its answer, filed under the turn that made it.
    const traceOptions = {
      sessionDir: this.traceSessionDir(),
      backend: 'pi' as const,
      ...this.traceIdentity(),
      ...(request.model ? { model: request.model } : {}),
    };
    const traceContent = [
      ...(request.images ?? []).map((image) => ({
        type: 'image',
        source: { type: 'base64', media_type: image.mimeType, data: image.data },
      })),
      { type: 'text', text: request.prompt },
    ];
    const traceId = await traceRequest(traceOptions, {
      origin: request.traceOrigin ?? 'call_llm',
      ...(request.traceParentId ?? this.currentTraceRequestId
        ? { parentRequestId: request.traceParentId ?? this.currentTraceRequestId }
        : {}),
      messages: [{ role: 'user', content: traceContent }],
      ...(request.systemPrompt ? { systemPrompt: request.systemPrompt } : {}),
    });

    const startedAt = Date.now();
    try {
      await this.ensureSubprocess();

      const id = `llm-${++this.rpcIdCounter}`;
      const resultPromise = new Promise<LLMQueryResult>((resolve, reject) => {
        const timeout = setTimeout(() => {
          const pending = this.takePendingEphemeral(this.pendingLlmQueries, id);
          if (!pending) return;

          this.send({ type: 'cancel_ephemeral_query', id });
          pending.reject(new Error(`queryLlm timed out after ${LLM_QUERY_TIMEOUT_MS / 1000}s`));
        }, LLM_QUERY_TIMEOUT_MS);
        this.pendingLlmQueries.set(id, { resolve, reject, timeout });
      });

      this.send({ type: 'llm_query', id, request });
      const result = await resultPromise;
      await traceReply(traceOptions, {
        requestId: traceId,
        message: { role: 'assistant', content: result.text },
        status: 'ok',
        ms: Date.now() - startedAt,
        ...(result.inputTokens !== undefined || result.outputTokens !== undefined
          ? { usage: { tokIn: result.inputTokens, tokOut: result.outputTokens } }
          : {}),
      });
      return result;
    } catch (error) {
      await traceReply(traceOptions, {
        requestId: traceId,
        message: { role: 'error', content: error instanceof Error ? error.message : String(error) },
        status: 'error',
      });
      throw error;
    }
  }

  // ============================================================
  // Helpers
  // ============================================================

  /**
   * On macOS, refuse to spawn a runtime whose architecture differs from the app's.
   *
   * An arm64 app that spawns an x86_64 binary runs it under Rosetta 2; when
   * Rosetta is stale/absent the child aborts with a bare SIGABRT
   * ("... runtime library is newer than runtime", Library.cpp) that tells the
   * user nothing. Catching the mismatch up front turns it into an actionable
   * error. No-op off macOS, or when the arch is unknown/universal.
   */
  private assertRuntimeArch(nodePath: string): void {
    if (process.platform !== 'darwin') return;
    // Only the arm64-app → x86_64-runtime direction needs Rosetta (an arm64
    // runtime from an x64 app runs natively), so flag exactly that pair.
    if (process.arch !== 'arm64') return;
    if (runtimeBinaryArch(nodePath) !== 'x64') return;
    throw new Error(
      `Pi runtime architecture mismatch: this app is arm64 but the runtime at ${nodePath} ` +
      `is x86_64. On Apple Silicon an x86_64 child runs under Rosetta 2 and aborts when ` +
      `Rosetta is stale. Install the arm64 build of Craft Agents, or run ` +
      `'softwareupdate --install-rosetta --agree-to-license'.`,
    );
  }

  /**
   * Resolve working directory to an absolute path.
   * BaseAgent stores paths with tilde (~) but Node.js spawn doesn't expand tilde.
   */
  private resolvedCwd(): string {
    const wd = this.workingDirectory;
    if (wd.startsWith('~/') || wd.startsWith('~\\')) return join(homedir(), wd.slice(2));
    if (wd === '~') return homedir();
    return wd;
  }

  // ============================================================
  // Error Parsing
  // ============================================================

  /**
   * Parse a Pi error into a typed AgentError.
   */
  private parsePiError(error: Error): AgentError {
    const errorMessage = error.message.toLowerCase();

    // Auth errors
    if (
      errorMessage.includes('api key') ||
      errorMessage.includes('unauthorized') ||
      errorMessage.includes('401') ||
      errorMessage.includes('authentication')
    ) {
      // For OAuth connections, attempt token refresh before giving up
      if (this.config.authType === 'oauth') {
        this.refreshAndPushTokens().catch(err => {
          this.debug(`Token refresh from parsePiError failed: ${err}`);
        });
      }

      return {
        code: 'invalid_api_key',
        title: 'Invalid API Key',
        message: 'Your API key was rejected. Check your credentials in Settings.',
        actions: [
          { key: 's', label: 'Update API key', command: '/settings', action: 'settings' },
        ],
        canRetry: this.config.authType === 'oauth',
        originalError: error.message,
      };
    }

    // Rate limiting
    if (errorMessage.includes('rate') || errorMessage.includes('429')) {
      return {
        code: 'rate_limited',
        title: 'Rate Limited',
        message: 'Too many requests. Please wait a moment before trying again.',
        actions: [
          { key: 'r', label: 'Retry', action: 'retry' },
        ],
        canRetry: true,
        retryDelayMs: 5000,
        originalError: error.message,
      };
    }

    // Service errors
    if (
      errorMessage.includes('500') ||
      errorMessage.includes('502') ||
      errorMessage.includes('503') ||
      errorMessage.includes('service') ||
      errorMessage.includes('overloaded')
    ) {
      return {
        code: 'service_error',
        title: 'Service Error',
        message: 'The AI service is temporarily unavailable. Please try again.',
        actions: [
          { key: 'r', label: 'Retry', action: 'retry' },
        ],
        canRetry: true,
        retryDelayMs: 2000,
        originalError: error.message,
      };
    }

    // Network errors
    if (
      errorMessage.includes('network') ||
      errorMessage.includes('econnrefused') ||
      errorMessage.includes('fetch failed')
    ) {
      return {
        code: 'network_error',
        title: 'Connection Error',
        message: 'Could not connect to the server. Check your internet connection.',
        actions: [
          { key: 'r', label: 'Retry', action: 'retry' },
        ],
        canRetry: true,
        retryDelayMs: 1000,
        originalError: error.message,
      };
    }

    // Fall back to shared error parsing
    return parseError(error);
  }

  // ============================================================
  // Debug
  // ============================================================

  protected override debug(message: string): void {
    this.onDebug?.(`[pi] ${message}`);
  }
}

// Alias for consistency with other backend naming
export { PiAgent as PiBackend };
