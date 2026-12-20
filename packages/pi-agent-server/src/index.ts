#!/usr/bin/env node
/**
 * Pi Agent Server
 *
 * Out-of-process Pi agent server communicating via JSONL over stdio.
 * Wraps @earendil-works/pi-coding-agent SDK and communicates with the main
 * Electron process using a line-delimited JSON protocol.
 *
 * The main process spawns this as a child process. All Pi SDK interactions
 * (session creation, prompting, tool execution, permissions) happen here,
 * with events forwarded back to the main process for UI rendering.
 *
 * This design isolates the Pi SDK's ESM + heavy dependencies into a
 * separate process, avoiding bundling issues in the Electron main process.
 */

import http from 'node:http';
import { createInterface } from 'node:readline';
import { isAbsolute, join, relative } from 'node:path';
import { mkdirSync, readdirSync, statSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';

// Pi SDK
import {
  createAgentSession,
  SessionManager as PiSessionManager,
  ModelRegistry as PiModelRegistry,
  ModelRuntime as PiModelRuntime,
  createReadToolDefinition,
  createBashToolDefinition,
  createEditToolDefinition,
  createWriteToolDefinition,
  createGrepToolDefinition,
  createFindToolDefinition,
  createLsToolDefinition,
  getAgentDir,
} from '@earendil-works/pi-coding-agent';
import type {
  AgentSession,
  AgentSessionEvent,
  AgentToolResult,
  CreateAgentSessionOptions,
  ToolDefinition,
} from '@earendil-works/pi-coding-agent';

// Pi AI types
import { InMemoryCredentialStore, InMemoryModelsStore } from '@earendil-works/pi-ai';
import type { ImageContent, TextContent as PiTextContent } from '@earendil-works/pi-ai';

// Pre-register the Bedrock provider module so the Pi SDK doesn't attempt a
// dynamic import of "./amazon-bedrock.js" — which fails in the bundled output
// because bun collapses everything into a single file.
// pi-ai is deduped (single hoisted copy), so one registration covers both
// pi-ai and pi-agent-core module scopes.
import { setBedrockProviderModule } from '@earendil-works/pi-ai/api/bedrock-converse-stream.lazy';
import { bedrockProviderModule } from '@earendil-works/pi-ai/bedrock-provider';
setBedrockProviderModule(bedrockProviderModule);

// Same single-file-bundle problem for OAuth flows: lazyOAuth loads flow modules
// through a bundler-opaque variable-specifier dynamic import, so toAuth/refresh
// on any oauth credential (openai-codex, github-copilot) throws
// "Cannot find module './<flow>.js'" at runtime — surfaced as
// "OAuth auth derivation failed". Statically register all flows instead.
import { registerBunOAuthFlows } from '@earendil-works/pi-ai/bun-oauth';
registerBunOAuthFlows();

// Model resolution (extracted for testability + custom-endpoint precedence)
import { resolvePiModel, isDeniedMiniModelId } from './model-resolution.ts';
import { pickProviderAppropriateMiniModel } from './pick-mini-model.ts';
import { queryMiniModel } from './mini-model-query.ts';
import {
  CRAFT_PI_EPHEMERAL_QUERY_DEADLINE_MS,
  createCraftSettingsManager,
  resolveGitBashPath,
} from './session-settings.ts';
import {
  EphemeralQueryCancelledError,
  EphemeralQueryCoordinator,
  isEphemeralQueryCancellation,
  type EphemeralQueryContext,
  type EphemeralQueryResource,
} from './ephemeral-query-lifecycle.ts';
import {
  buildCustomEndpointModelDef,
  normalizeCustomEndpointModelEntry,
  stripPiPrefix,
  type CustomEndpointModelConfig,
  type CustomEndpointModelEntry,
  type CustomEndpointModelOverrides,
} from './custom-endpoint-models.ts';

// Direct source imports from shared (bundled by bun build)
import { handleLargeResponse, estimateTokens, tokenLimitFor, setLargeResultFilter } from '../../shared/src/utils/large-response.ts';
import { getSessionPlansPath, getSessionPath } from '../../shared/src/sessions/storage.ts';
import { buildCallLlmRequest } from '../../shared/src/agent/llm-tool.ts';
import type { LLMQueryRequest, LLMQueryResult } from '../../shared/src/agent/llm-tool.ts';
import {
  llmThreadNotFoundMessage,
  llmThreadSystemPromptMismatchMessage,
  llmThreadUnreadableMessage,
  loadLlmThreadManifest,
  newLlmThreadId,
  writeLlmThreadManifest,
  type LlmThreadManifest,
} from '../../shared/src/agent/llm-thread.ts';
import { PI_TOOL_NAME_MAP, THINKING_TO_PI } from '../../shared/src/agent/backend/pi/constants.ts';
import { getDefaultSummarizationModel } from '../../shared/src/config/models.ts';
import { getWebSearchProvider, getWebSearchEnabled, getWebFetchEnabled, getWebFetchMode } from '../../shared/src/config/storage.ts';
import { getCredentialManager } from '../../shared/src/credentials/manager.ts';
import type { WebSearchProvider } from './tools/search/types.ts';
import type { CustomEndpointConfig } from '../../shared/src/config/llm-connections.ts';
import { createWebFetchTool } from './tools/web-fetch.ts';
import { resolveSearchProvider } from './tools/search/resolve-provider.ts';
import { createSearchTool } from './tools/search/create-search-tool.ts';
import { allowCraftMetadataProperties, stripCraftMetadata } from './craft-metadata-schema.ts';
import {
  createCraftResourceLoader,
  createSystemPromptOverride,
  type SystemPromptOverride,
} from './system-prompt-override.ts';
import { readContextUsage, deferContextUsage } from './context-usage.ts';
import { waitForCompaction, MANUAL_COMPACT_WAIT_MS, PROMPT_COMPACT_WAIT_MS } from './compaction-wait.ts';
import type { PiCompactResult, PiContextUsagePayload, PiLargeResultGateRequest, PiLargeResultGateResponse } from '../../shared/src/agent/backend/pi/protocol.ts';
import { createLargeResultGateClient } from './large-result-gate.ts';
import { adaptCredentialForPiSdk, type PiCredential } from './adapt-credential.ts';

// ============================================================
// Types — JSONL Protocol
// ============================================================

/** Custom endpoint protocol — determines which streaming adapter Pi SDK uses */
type CustomEndpointApi = CustomEndpointConfig['api'];

/** Init message from main process — configures the Pi agent server */
interface InitMessage {
  type: 'init';
  apiKey: string;
  model: string;
  cwd: string;
  thinkingLevel: string;
  workspaceRootPath: string;
  sessionId: string;
  sessionPath: string;
  workingDirectory: string;
  plansFolderPath: string;
  miniModel?: string;
  imageModel?: string;
  agentDir?: string;
  providerType?: string;
  authType?: string;
  workspaceId?: string;
  baseUrl?: string;
  branchFromSdkSessionId?: string;
  branchFromSessionPath?: string;
  branchFromSdkTurnId?: string;
  /**
   * The Pi session id the host believes this Craft conversation is attached to.
   * Absent means the conversation has no Pi session yet (a fresh session, or the
   * first turn after `/reset`), so a new one must be created instead of resuming
   * whatever happens to be newest in `.pi-sessions`.
   */
  resumeSessionId?: string;
  customEndpoint?: CustomEndpointConfig;
  customModels?: CustomEndpointModelConfig[];
  piAuth?: { provider: string; credential: PiCredential };
}

interface RuntimeConfigUpdateMessage {
  type: 'update_runtime_config';
  id: string;
  model: string;
  providerType?: string;
  authType?: string;
  baseUrl?: string;
  customEndpoint?: CustomEndpointConfig;
  customModels?: CustomEndpointModelConfig[];
}

/** Messages from main process (stdin) */
type InboundMessage =
  | InitMessage
  | { type: 'prompt'; id: string; message: string; systemPrompt: string; images?: Array<{ type: 'image'; data: string; mimeType: string }>; maskingEnabled?: boolean }
  | { type: 'register_tools'; tools: ProxyToolDef[] }
  | { type: 'tool_execute_response'; requestId: string; result: { content: string; isError: boolean } }
  | {
      type: 'mask_tool_result_response';
      requestId: string;
      ok: boolean;
      content?: (PiTextContent | ImageContent)[];
      error?: string;
    }
  | { type: 'pre_tool_use_response'; requestId: string; action: 'allow' | 'block' | 'modify'; input?: Record<string, unknown>; reason?: string }
  | PiLargeResultGateResponse
  | { type: 'abort' }
  | { type: 'mini_completion'; id: string; prompt: string }
  | { type: 'llm_query'; id: string; request: LLMQueryRequest }
  | { type: 'cancel_ephemeral_query'; id: string }
  | { type: 'ensure_session_ready'; id: string }
  | { type: 'set_model'; model: string }
  | { type: 'set_thinking_level'; level: string }
  | { type: 'compact'; id: string; customInstructions?: string }
  | { type: 'set_auto_compaction'; id: string; enabled: boolean }
  | RuntimeConfigUpdateMessage
  | { type: 'steer'; message: string }
  | { type: 'token_update'; piAuth: { provider: string; credential: PiCredential } }
  | { type: 'shutdown' };

/** Proxy tool definition from main process */
interface ProxyToolDef {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

/** Canonical tool metadata propagated on Pi tool start events */
interface ToolExecutionMetadata {
  intent?: string;
  displayName?: string;
  source: 'interceptor';
}

type EnrichedToolExecutionStartEvent = Extract<AgentSessionEvent, { type: 'tool_execution_start' }> & {
  toolMetadata?: ToolExecutionMetadata;
};

type OutboundAgentEvent = (AgentSessionEvent | EnrichedToolExecutionStartEvent | { type: 'context_usage' }) & PiContextUsagePayload;

/** Messages to main process (stdout) */
interface OutboundReady { type: 'ready'; sessionId: string | null; callbackPort: number }
interface OutboundEvent { type: 'event'; event: OutboundAgentEvent }
interface OutboundPreToolUseReq {
  type: 'pre_tool_use_request';
  requestId: string;
  toolName: string;
  toolCallId?: string;
  input: Record<string, unknown>;
}
interface OutboundToolExecReq { type: 'tool_execute_request'; requestId: string; toolName: string; toolCallId?: string; args: Record<string, unknown> }
interface OutboundSessionToolCompleted { type: 'session_tool_completed'; toolName: string; args: Record<string, unknown>; isError: boolean }
interface OutboundMiniResult {
  type: 'mini_completion_result';
  id: string;
  text: string | null;
  /** Token counts, when the underlying query reports them — the same envelope `llm_query` uses. */
  inputTokens?: number;
  outputTokens?: number;
}
interface OutboundLlmQueryResult {
  type: 'llm_query_result';
  id: string;
  result: LLMQueryResult | null;
  errorMessage?: string;
  /**
   * When set, signals the main process that a generic `error` with the same code
   * was also emitted on the error channel (for centralized auth-refresh detection).
   */
  errorCode?: string;
}
interface OutboundEnsureSessionReadyResult { type: 'ensure_session_ready_result'; id: string; sessionId: string | null }
interface OutboundCompactResult {
  type: 'compact_result';
  id: string;
  success: boolean;
  result?: PiCompactResult;
  errorMessage?: string;
}
interface OutboundSetAutoCompactionResult {
  type: 'set_auto_compaction_result';
  id: string;
  success: boolean;
  enabled: boolean;
  errorMessage?: string;
}
interface OutboundRuntimeConfigUpdateResult {
  type: 'update_runtime_config_result';
  id: string;
  success: boolean;
  updated: boolean;
  errorMessage?: string;
}
interface OutboundSessionIdUpdate { type: 'session_id_update'; sessionId: string }
/**
 * The aborted run has fully unwound: its trailing `message_end` / `agent_end`
 * have been forwarded, so no further event from that run can arrive. The host
 * waits for this before it starts the next turn — otherwise the aborted run's
 * `agent_end` lands in the *new* turn's event queue and closes it before the
 * model answers (hit by "send now" on a queued message).
 */
interface OutboundAbortSettled { type: 'abort_settled' }
interface OutboundError { type: 'error'; message: string; code?: string; id?: string }
interface OutboundMaskToolResultReq {
  type: 'mask_tool_result_request';
  requestId: string;
  /** Correlates the masked copy with the original call, so the host can trace both. */
  toolCallId?: string;
  content: (PiTextContent | ImageContent)[];
}

type OutboundMessage =
  | OutboundReady
  | OutboundEvent
  | OutboundPreToolUseReq
  | OutboundToolExecReq
  | OutboundSessionToolCompleted
  | OutboundMiniResult
  | OutboundLlmQueryResult
  | OutboundEnsureSessionReadyResult
  | OutboundCompactResult
  | OutboundSetAutoCompactionResult
  | OutboundRuntimeConfigUpdateResult
  | OutboundSessionIdUpdate
  | PiLargeResultGateRequest
  | OutboundAbortSettled
  | OutboundMaskToolResultReq
  | OutboundError;

// ============================================================
// State
// ============================================================

let piSession: AgentSession | null = null;
/**
 * The Pi session file this subprocess is currently attached to.
 *
 * Seeded from `init.resumeSessionId` and updated when a session is created, so a
 * recreation in the same process (tool changes) resumes the same file. It is
 * deliberately NOT updated to "most recent file": `/reset` leaves the archived
 * conversation's file on disk, and guessing by recency would resume it.
 */
let activePiSessionId: string | null = null;
// Forces Craft's system prompt onto piSession (see system-prompt-override.ts);
// recreated together with the session.
let piSessionPromptOverride: SystemPromptOverride | null = null;
// A stop must also cancel a manual compact still waiting for auto-compaction.
let compactionEpoch = 0;
let piModelRegistry: PiModelRegistry | null = null;
let moduleCredentialStore: InMemoryCredentialStore | null = null;
// Cached runtime build shared by the main session and ephemeral queryLlm
// sessions — see createAuthenticatedRuntime. Cached as a promise so concurrent
// first callers coalesce onto one build instead of racing.
let moduleRuntimePromise: Promise<{
  modelRuntime: PiModelRuntime;
  modelRegistry: PiModelRegistry;
}> | null = null;
let unsubscribeEvents: (() => void) | null = null;

const ephemeralQueries = new EphemeralQueryCoordinator();
let localEphemeralQueryCounter = 0;

function nextLocalEphemeralQueryId(source: string): string {
  localEphemeralQueryCounter += 1;
  return `${source}-${localEphemeralQueryCounter}`;
}

// Init config (set on 'init' message)
let initConfig: Extract<InboundMessage, { type: 'init' }> | null = null;

// Mutable state
let currentUserMessage = '';

// Pending promises for async handshakes
const pendingPreToolUse = new Map<string, { resolve: (response: { action: string; input?: Record<string, unknown>; reason?: string }) => void }>();

/**
 * Whether the current prompt's session has masking on.
 *
 * Set with each prompt, not once at session creation: a switch turned on mid-conversation
 * must apply to the next tool result, and one turned off must stop the extra round trip.
 */
let currentMaskingEnabled = false;

type MaskToolResultResponse = {
  ok: boolean;
  content?: (PiTextContent | ImageContent)[];
  error?: string;
};
const pendingMaskToolResult = new Map<string, { resolve: (response: MaskToolResultResponse) => void }>();
let maskRequestCounter = 0;

/**
 * Ask the main process to mask one tool result.
 *
 * The map lives in main (single writer), so the subprocess cannot mask locally without a
 * second copy of the map. A timeout or a refusal answers `ok: false`; the caller then
 * returns a withheld-result message instead of the plaintext.
 */
function requestToolResultMask(
  content: (PiTextContent | ImageContent)[],
  toolCallId?: string,
): Promise<MaskToolResultResponse> {
  const requestId = `mask_${process.pid}_${++maskRequestCounter}`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingMaskToolResult.delete(requestId);
      resolve({ ok: false, error: 'masking timed out' });
    }, 60_000);
    pendingMaskToolResult.set(requestId, {
      resolve: (response) => {
        clearTimeout(timer);
        resolve(response);
      },
    });
    send({ type: 'mask_tool_result_request', requestId, ...(toolCallId ? { toolCallId } : {}), content });
  });
}
const pendingToolExecutions = new Map<string, { resolve: (result: { content: string; isError: boolean }) => void }>();

// Pending session MCP tool calls for completion detection
const pendingSessionToolCalls = new Map<string, { toolName: string; arguments: Record<string, unknown> }>();

// Proxy tool definitions from main process
let proxyToolDefs: ProxyToolDef[] = [];

// Bumped on every register_tools. A session that is being built while a
// registration lands must be recreated: its tool list came from the older
// snapshot, and resetting `toolsChanged` at the end of the build would otherwise
// swallow the registration for the life of that session.
let proxyToolDefsVersion = 0;

// The single in-flight session build. `set_auto_compaction` and the first prompt
// can both call ensureSession(); without this they each built their own session
// and the later finisher overwrote the newer one.
let sessionCreationInFlight: Promise<AgentSession> | null = null;

// Speculative prefetch for read-only tools (enables parallel execution despite Pi SDK's sequential loop).
// When the LLM emits multiple call_llm tool calls in a single message, we fire all requests
// to the main process in parallel on message_end (before executeToolCalls iterates sequentially).
// Each proxy tool's execute() then hits the cache instead of sending a new request.
const PREFETCHABLE_TOOLS = new Set(['call_llm']);
const prefetchCache = new Map<string, Promise<{ content: string; isError: boolean }>>();

function isPrefetchableTool(toolName: string): boolean {
  const stripped = toolName.replace(/^(mcp__session__|session__)/, '');
  return PREFETCHABLE_TOOLS.has(stripped);
}

// Flag: proxy tools changed since last session creation — session needs recreation
let toolsChanged = false;

// Callback server for call_llm
let callbackServer: http.Server | null = null;
let callbackPort = 0;

// ============================================================
// JSONL I/O
// ============================================================

function send(msg: OutboundMessage): void {
  const line = JSON.stringify(msg);
  process.stdout.write(line + '\n');
}

function debugLog(message: string): void {
  // Write debug messages to stderr so they don't interfere with JSONL protocol
  process.stderr.write(`[pi-server] ${message}\n`);
}

// Large tool results (decision model, toggle `largeResults`): handleLargeResponse asks the
// main process for the parts the agent's intent needs before summarizing.
const largeResultGate = createLargeResultGateClient(send);
setLargeResultFilter(largeResultGate.filter);
// ============================================================
// Abort handshake
// ============================================================

// Upper bound on how long the host may be held back after an abort when the SDK
// never reports the aborted run's `agent_end` (e.g. it threw instead).
const ABORT_SETTLE_FALLBACK_MS = 2_000;

// True from the moment an abort is accepted until the aborted run's trailing
// events (message_end error + agent_end) have been forwarded to the host.
let abortSettlePending = false;
let abortSettleTimer: ReturnType<typeof setTimeout> | null = null;

// Whether an SDK run is streaming right now (agent_start … agent_end). Used to
// tell "nothing to unwind" apart from "the agent_end just hasn't been
// dispatched yet" — settling on the latter would let the stale event through.
let abortRunActive = false;

/**
 * Tell the host the aborted run is fully unwound, so it can start the next turn.
 * Idempotent: whichever of agent_end / abort() returning / the fallback timer
 * gets here first wins.
 */
function settleAbort(why: string): void {
  if (!abortSettlePending) return;
  abortSettlePending = false;
  if (abortSettleTimer) {
    clearTimeout(abortSettleTimer);
    abortSettleTimer = null;
  }
  debugLog(`Abort settled (${why})`);
  send({ type: 'abort_settled' });
}

/** Find the most recent .jsonl session file in a directory. */
function findMostRecentSessionFile(sessionDir: string): string | null {
  if (!existsSync(sessionDir)) return null;
  let best: { path: string; mtime: number } | null = null;
  for (const entry of readdirSync(sessionDir)) {
    if (!entry.endsWith('.jsonl')) continue;
    const fullPath = join(sessionDir, entry);
    const mtime = statSync(fullPath).mtimeMs;
    if (!best || mtime > best.mtime) {
      best = { path: fullPath, mtime };
    }
  }
  return best?.path ?? null;
}

// ============================================================
// Callback Server (for call_llm from session MCP server)
// ============================================================

async function startCallbackServer(): Promise<void> {
  if (callbackServer) return;

  const server = http.createServer(async (req, res) => {
    if (req.method !== 'POST' || req.url !== '/call-llm') {
      res.writeHead(404);
      res.end();
      return;
    }
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const body = JSON.parse(Buffer.concat(chunks).toString()) as Record<string, unknown>;

      debugLog('Received call_llm request via callback server');
      const result = await preExecuteCallLlm(body);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      debugLog(`call_llm via callback failed: ${msg}`);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: msg }));
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      callbackPort = typeof addr === 'object' && addr ? addr.port : 0;
      debugLog(`Callback server listening on 127.0.0.1:${callbackPort}`);
      resolve();
    });
    server.on('error', reject);
  });

  callbackServer = server;
}

function stopCallbackServer(): void {
  if (callbackServer) {
    callbackServer.close();
    callbackServer = null;
    callbackPort = 0;
  }
}

// ============================================================
// Pi Session Management
// ============================================================

function resolvedCwd(): string {
  const wd = initConfig?.cwd || initConfig?.workingDirectory || process.cwd();
  if (wd.startsWith('~/') || wd.startsWith('~\\')) return join(homedir(), wd.slice(2));
  if (wd === '~') return homedir();
  return wd;
}

// Helper: derive preferCustomEndpoint flag from init config
function shouldPreferCustomEndpoint(): boolean {
  return Boolean(initConfig?.customEndpoint && initConfig?.baseUrl?.trim());
}

/**
 * Expose the active Pi model API/provider/base URL to the interceptor process.
 * This gives the interceptor a robust routing hint (instead of brittle URL-only matching).
 */
function setInterceptorApiHints(model: { api?: string; provider?: string; baseUrl?: string } | undefined): void {
  if (!model) {
    delete process.env.CRAFT_PI_MODEL_API;
    delete process.env.CRAFT_PI_MODEL_PROVIDER;
    delete process.env.CRAFT_PI_MODEL_BASE_URL;
    return;
  }

  process.env.CRAFT_PI_MODEL_API = model.api || '';
  process.env.CRAFT_PI_MODEL_PROVIDER = model.provider || '';
  process.env.CRAFT_PI_MODEL_BASE_URL = model.baseUrl || '';

  debugLog(
    `[interceptor-hint] api=${process.env.CRAFT_PI_MODEL_API || '-'} provider=${process.env.CRAFT_PI_MODEL_PROVIDER || '-'} baseUrl=${process.env.CRAFT_PI_MODEL_BASE_URL || '-'}`,
  );
}

/**
 * Resolve the API key for custom endpoint auth.
 * Returns empty string for local endpoints (Ollama etc.) that don't need auth.
 */
function resolveCustomEndpointApiKey(): string {
  if (initConfig?.piAuth?.credential?.type === 'api_key') {
    return initConfig.piAuth.credential.key;
  }
  const key = initConfig?.apiKey || '';
  if (!key && initConfig?.baseUrl) {
    if (isLocalhostUrl(initConfig.baseUrl)) {
      // Local endpoints (Ollama, LM Studio) don't need auth.
      // Pi SDK requires a truthy apiKey to register models, so use a placeholder.
      return 'not-needed';
    }
    debugLog('[custom-endpoint] Warning: no API key found for non-localhost endpoint — requests will likely fail');
  }
  return key;
}

function isLocalhostUrl(url: string): boolean {
  try {
    const hostname = new URL(url).hostname;
    const normalizedHostname = hostname.startsWith('[') && hostname.endsWith(']')
      ? hostname.slice(1, -1)
      : hostname;
    return normalizedHostname === 'localhost' || normalizedHostname === '127.0.0.1' || normalizedHostname === '::1';
  } catch {
    return false;
  }
}

/** Model IDs currently registered under the custom-endpoint provider */
let customEndpointModelIds: Set<string> = new Set();

/**
 * Per-model parameters the connection carries, keyed by model id (Craft's `pi/`
 * prefix stripped). `resolvePiModel` applies them on top of whatever the registry
 * resolves for that id, so they are not a custom-endpoint thing — they are what a
 * user wrote about a model, and a built-in provider's catalog entry is the place
 * that needs them most (an endpoint that does take images while the catalog says
 * it does not, a different context window, …).
 */
const customModelOverrides = new Map<string, CustomEndpointModelOverrides>();

/**
 * The connection's model entries, normalized once for every consumer. A
 * connection that lists no models still names one to run.
 */
function connectionModelEntries(): CustomEndpointModelEntry[] {
  if (!initConfig) return [];
  return (initConfig.customModels?.length ? initConfig.customModels : [initConfig.model || 'default'])
    .map(normalizeCustomEndpointModelEntry);
}

/**
 * Remember every per-model parameter the connection carries, for **every**
 * connection type. Called on init and on every runtime update so a parameter
 * written in `config.json` outlives a save / a re-registration.
 */
function rememberModelOverrides(entries: CustomEndpointModelEntry[]): void {
  customModelOverrides.clear();
  for (const m of entries) {
    // Everything except the id is a parameter override. Forwarding the whole
    // rest (rather than a hand-picked subset) is what keeps a newly supported
    // parameter from silently stopping at this line.
    const { id: _id, ...params } = m;
    if (Object.keys(params).length > 0) {
      customModelOverrides.set(m.id, params);
    }
  }
}

/**
 * Register (or re-register) the custom-endpoint provider with the given models.
 * Note: registerProvider replaces the entire provider, so we maintain a Set of all
 * known model IDs and always pass the full set.
 */
function registerCustomEndpointModels(
  registry: PiModelRegistry,
  api: CustomEndpointApi,
  baseUrl: string,
  models: CustomEndpointModelEntry[],
): void {
  for (const m of models) {
    customEndpointModelIds.add(m.id);
  }
  const allIds = [...customEndpointModelIds];
  const providerHeaders = initConfig?.customEndpoint?.headers;
  registry.registerProvider('custom-endpoint', {
    baseUrl,
    apiKey: resolveCustomEndpointApiKey(),
    api,
    authHeader: true,
    ...(providerHeaders ? { headers: providerHeaders } : {}),
    models: allIds.map(id => buildCustomEndpointModelDef(
      id,
      customModelOverrides.get(id),
      api,
      // Connection-level output cap; a per-model maxTokens still wins.
      { maxTokens: initConfig?.customEndpoint?.maxTokens },
    )),
  });
  debugLog(`Registered custom endpoint: ${baseUrl} with ${allIds.length} model(s) [${allIds.join(', ')}], api: ${api}`);
}

/**
 * Get the shared credential store + model runtime + registry, (re-)injecting
 * the user's credentials on every call. Used by both the main session and
 * ephemeral queryLlm sessions.
 *
 * The runtime + registry are cached at module scope: ModelRuntime.create
 * composes the full builtin provider catalog and runs an availability refresh,
 * which is pure waste to repeat per queryLlm call. Sharing is safe because
 * the SDK's RuntimeCredentials wrapper reads through to the store without
 * caching — the credential writes below (and token_update's) are immediately
 * visible through the cached runtime. Sharing one registry also means
 * set_model / update_runtime_config mutate the registry every consumer
 * resolves from, instead of only the main session's copy.
 */
async function createAuthenticatedRuntime(): Promise<{
  modelRuntime: PiModelRuntime;
  modelRegistry: PiModelRegistry;
}> {
  // Reuse the module-level credential store if already created (allows token_update
  // to mutate it). Only create a new one on first call or after re-init.
  if (!moduleCredentialStore) {
    moduleCredentialStore = new InMemoryCredentialStore();
  }
  const credentials = moduleCredentialStore;
  if (initConfig?.piAuth) {
    const { provider, credential } = initConfig.piAuth;
    const adapted = adaptCredentialForPiSdk(provider, credential);
    if (adapted) {
      await credentials.modify(provider, async () => adapted);
      debugLog(`Injected ${credential.type} credential for provider: ${provider}${
        adapted.type !== credential.type ? ` (stored as ${adapted.type} for SDK resolution)` : ''}`);
    } else {
      debugLog(`Not storing ${credential.type} credential for provider: ${provider} — resolves ambiently from env`);
    }
  } else if (initConfig?.apiKey) {
    const apiKey = initConfig.apiKey;
    await credentials.modify('anthropic', async () => ({ type: 'api_key', key: apiKey }));
    debugLog('Injected API key into credential store (legacy fallback)');
  }

  if (!moduleRuntimePromise) {
    const build = async (): Promise<{
      modelRuntime: PiModelRuntime;
      modelRegistry: PiModelRegistry;
    }> => {
      // In-memory runtime: no auth.json/models.json file IO, no create-time network refresh.
      const modelRuntime = await PiModelRuntime.create({
        credentials,
        modelsPath: null,
        modelsStore: new InMemoryModelsStore(),
      });
      const modelRegistry = new PiModelRegistry(modelRuntime);

      // Register custom endpoint models dynamically via Pi SDK's registerProvider API.
      // This makes arbitrary OpenAI/Anthropic-compatible endpoints work through the Pi SDK
      // by creating synthetic Model<Api> objects that the SDK requires. One-time per cache
      // lifetime: later config changes re-register via update_runtime_config, which
      // operates on this same shared registry.
      //
      // The connection's per-model parameters are remembered first, and for every
      // connection type — a built-in provider has no registration step, but its model
      // entries still carry what the user stated about those models.
      const modelEntries = connectionModelEntries();
      rememberModelOverrides(modelEntries);
      const hasCustomEndpoint = !!initConfig?.baseUrl?.trim();
      if (hasCustomEndpoint && initConfig?.customEndpoint) {
        customEndpointModelIds = new Set();  // Reset on fresh registry creation
        registerCustomEndpointModels(modelRegistry, initConfig.customEndpoint.api, initConfig.baseUrl!.trim(), modelEntries);
      } else if (hasCustomEndpoint && !initConfig?.customEndpoint) {
        debugLog('Custom endpoint without protocol config — models may not resolve. Set customEndpoint.api for proper routing.');
      }

      // Publish at creation (not in ensureSession) so update_runtime_config can
      // re-register custom endpoint models even before any session exists.
      piModelRegistry = modelRegistry;
      return { modelRuntime, modelRegistry };
    };
    moduleRuntimePromise = build().catch((error) => {
      // Don't cache a failed build — let the next caller retry.
      moduleRuntimePromise = null;
      throw error;
    });
  }
  return moduleRuntimePromise;
}

function ensureSession(): Promise<AgentSession> {
  if (piSession) return Promise.resolve(piSession);

  // Share one build between concurrent callers (see sessionCreationInFlight).
  if (!sessionCreationInFlight) {
    sessionCreationInFlight = createSession().finally(() => {
      sessionCreationInFlight = null;
    });
  }
  return sessionCreationInFlight;
}

async function createSession(): Promise<AgentSession> {
  if (!initConfig) throw new Error('Cannot create session: init not received');

  const cwd = resolvedCwd();

  const { modelRuntime, modelRegistry } = await createAuthenticatedRuntime();

  // Build tools: coding tools + web tools wrapped with permission hooks + proxy tools.
  // Search provider is selected based on the user's LLM connection:
  //   - OpenAI/OpenRouter → Responses API built-in web_search
  //   - ChatGPT Plus (openai-codex) → ChatGPT backend responses endpoint
  //   - Google → Gemini API with googleSearch grounding
  //   - Others → DuckDuckGo fallback
  //
  // IMPORTANT: resolve dynamically on each search call so token_update refreshes
  // are used without recreating the session.
  // The active model is passed so the ChatGPT backend search provider uses a model the
  // account supports instead of a hardcoded one (craft-agents-oss#1023). Resolved per call
  // (alongside the provider) so set_model / token_update refreshes are picked up live.
  // The provider preference from Settings → AI is read per call too, so changing it
  // applies to the next search without a restart.
  const activeSearchModel = () => (initConfig?.model ? stripPiPrefix(initConfig.model) : undefined);
  let lastResolvedSearchProvider: WebSearchProvider | null = null;
  const resolveSearchNow = (deepSeekKey?: string) => {
    const provider = resolveSearchProvider(
      initConfig?.piAuth,
      activeSearchModel(),
      getWebSearchProvider(),
      deepSeekKey,
      initConfig?.baseUrl,
    );
    lastResolvedSearchProvider = provider;
    return provider;
  };
  const searchProvider = {
    get name() {
      return (lastResolvedSearchProvider ?? resolveSearchNow()).name;
    },
    async search(query: string, count: number) {
      // The explicit DeepSeek choice uses the key stored in Settings → AI rather
      // than the active model connection's key. Read per call so a key entered
      // mid-session applies without a restart.
      let deepSeekKey: string | undefined;
      if (getWebSearchProvider() === 'deepseek') {
        deepSeekKey = (await getCredentialManager().getSearchApiKey('deepseek')) ?? undefined;
      }
      return resolveSearchNow(deepSeekKey).search(query, count);
    },
  };
  const searchTool = createSearchTool(
    searchProvider,
    undefined,
    () => getWebSearchEnabled(),
  );
  const webFetchTool = createWebFetchTool(
    () => (initConfig ? getSessionPath(initConfig.workspaceRootPath, initConfig.sessionId) : null),
    () => getWebFetchEnabled(),
    () => getWebFetchMode(),
    () => getCredentialManager().getFetchApiKey('deepseek'),
  );
  // A door that is turned off is not offered at all: the tool list is the biggest
  // part of what the model sees, and every call could only refuse.
  const webTools = [
    ...(getWebSearchEnabled() ? [searchTool] : []),
    ...(getWebFetchEnabled() ? [webFetchTool] : []),
  ];

  // Pi SDK 0.70.0 registration contract:
  //   - `customTools` accepts ToolDefinition[] — our hook-wrapped objects go here
  //   - `tools` is a string[] name allowlist — MUST include every tool we want active,
  //     otherwise Pi SDK defaults to the built-in [read, bash, edit, write] set and
  //     silently filters out everything else. Custom tool names with matching built-in
  //     names override the SDK's raw implementation inside _refreshToolRegistry, so
  //     our hooked versions take effect (permissions + large-response summarization).
  //   - Do NOT pass tool *objects* to `tools` — `allowedToolNames = new Set(options.tools)`
  //     then `.has(name)` returns false for every string lookup → zero tools active.
  // Windows: hand the Bash tool an explicit Git Bash path when one is found,
  // so per-user installs (`%LOCALAPPDATA%\Programs\Git`) work; without this the
  // SDK's own resolver only checks Program Files and PATH.
  const gitBashPath = resolveGitBashPath();
  const builtinDefs = [
    createReadToolDefinition(cwd),
    createBashToolDefinition(cwd, gitBashPath ? { shellPath: gitBashPath } : undefined),
    createEditToolDefinition(cwd),
    createWriteToolDefinition(cwd),
    createGrepToolDefinition(cwd),
    createFindToolDefinition(cwd),
    createLsToolDefinition(cwd),
  ];
  const proxyTools = buildProxyTools();
  // Snapshot the version together with the defs. A register_tools that lands
  // while createAgentSession() is awaiting is not in this build, so the flag
  // below must stay set instead of being cleared.
  const proxyToolsVersion = proxyToolDefsVersion;
  const wrappedAll = wrapToolsWithHooks([...builtinDefs, ...webTools, ...proxyTools]);
  const toolAllowlist = wrappedAll.map(t => t.name);
  debugLog(`Session tools: ${builtinDefs.length} builtin + ${webTools.length} web + ${proxyTools.length} proxy = ${wrappedAll.length} total`);

  // Build session options.
  // settingsManager: explicit in-memory settings (retry policy, compaction)
  // instead of the SDK default that merges `<cwd>/.pi/settings.json` from the
  // user's working directory and writes to `<agentDir>/settings.json`.
  const settingsManager = createCraftSettingsManager('main', {
    models: initConfig.customModels,
    providers: [initConfig.piAuth?.provider],
  });
  const sessionOptions: CreateAgentSessionOptions = {
    cwd,
    modelRuntime,
    customTools: wrappedAll,
    tools: toolAllowlist,
    settingsManager,
  };

  // Extension isolation: set agentDir to a temp directory under session path
  // to prevent loading global Pi extensions from ~/.pi/agent
  if (initConfig.sessionPath) {
    const agentDir = initConfig.agentDir || join(initConfig.sessionPath, '.pi-agent');
    mkdirSync(agentDir, { recursive: true });
    sessionOptions.agentDir = agentDir;

    // Session resume: use a per-Craft-session directory so the Pi SDK can
    // persist its own session across subprocess restarts.
    //
    // Resume the *named* session, never "the newest file": `/reset` archives a
    // Craft conversation but leaves its `.pi-sessions` file in place, so recency
    // would silently put the archived transcript back in context. A conversation
    // with no recorded Pi session (first turn ever, or the first turn after
    // `/reset`) gets a brand-new file.
    const sessionDir = join(initConfig.sessionPath, '.pi-sessions');
    mkdirSync(sessionDir, { recursive: true });

    if (initConfig.branchFromSessionPath) {
      // Branching: fork from the parent session's Pi session file.
      // Branches must not silently degrade to fresh sessions.
      const parentPiSessionDir = join(initConfig.branchFromSessionPath, '.pi-sessions');
      const parentPiSessionFile = findMostRecentSessionFile(parentPiSessionDir);
      if (!parentPiSessionFile) {
        throw new Error(`Pi branch preflight failed: no parent Pi session file found in ${parentPiSessionDir}`);
      }

      debugLog(`Forking Pi session from parent: ${parentPiSessionFile}`);
      const forkedSessionManager = PiSessionManager.forkFrom(parentPiSessionFile, cwd, sessionDir);

      // Strict branch cutoff: move leaf to the selected parent entry if provided.
      // This is Pi's equivalent of Claude resumeSessionAt.
      if (initConfig.branchFromSdkTurnId) {
        const anchorId = initConfig.branchFromSdkTurnId;
        const anchorEntry = forkedSessionManager.getEntry(anchorId);
        if (!anchorEntry) {
          throw new Error(`Pi branch preflight failed: branch anchor not found: ${anchorId}`);
        }
        forkedSessionManager.branch(anchorId);
        debugLog(`Applied Pi branch cutoff at entry: ${anchorId}`);
      }

      sessionOptions.sessionManager = forkedSessionManager;
    } else if (activePiSessionId) {
      const resumedFile = PiSessionManager.findById(cwd, activePiSessionId, sessionDir);
      if (resumedFile) {
        debugLog(`Resuming Pi session ${activePiSessionId} from ${resumedFile}`);
        sessionOptions.sessionManager = PiSessionManager.open(resumedFile, sessionDir, cwd);
      } else {
        // The host recorded a session that is no longer on disk (deleted, or a
        // pre-upgrade layout). Keep the old recency fallback so a recoverable
        // conversation is not silently emptied.
        debugLog(`Pi session ${activePiSessionId} not found in ${sessionDir}; continuing most recent`);
        sessionOptions.sessionManager = PiSessionManager.continueRecent(cwd, sessionDir);
      }
    } else {
      debugLog('Starting a new Pi session (no recorded session id for this conversation)');
      sessionOptions.sessionManager = PiSessionManager.create(cwd, sessionDir);
    }

  }

  // Set model if specified
  if (initConfig.model) {
    try {
      const piModel = resolvePiModel(modelRegistry, initConfig.model, initConfig.piAuth?.provider, shouldPreferCustomEndpoint(), customModelOverrides);
      if (piModel) {
        // Verify resolved model's provider is compatible with the authenticated provider.
        // Without this, a model that resolves to a different provider (e.g. azure-openai-responses
        // when authed as github-copilot) would cause "No API key found" at runtime.
        const resolvedProvider = (piModel as any)?.provider;
        const isCompatible = !initConfig.piAuth ||
          resolvedProvider === initConfig.piAuth.provider ||
          resolvedProvider === 'custom-endpoint';
        if (isCompatible) {
          sessionOptions.model = piModel;
          setInterceptorApiHints(piModel as { api?: string; provider?: string; baseUrl?: string });
        } else {
          debugLog(`Model ${initConfig.model} resolved to incompatible provider ${resolvedProvider} (expected ${initConfig.piAuth!.provider}), skipping`);
          setInterceptorApiHints(undefined);
        }
      } else {
        setInterceptorApiHints(undefined);
      }
    } catch {
      debugLog(`Could not resolve Pi model: ${initConfig.model}`);
      setInterceptorApiHints(undefined);
    }
  } else {
    setInterceptorApiHints(undefined);
  }

  // Set thinking level
  const piThinkingLevel = THINKING_TO_PI[initConfig.thinkingLevel as keyof typeof THINKING_TO_PI];
  if (piThinkingLevel) {
    sessionOptions.thinkingLevel = piThinkingLevel;
  }

  // Craft's system prompt is forced through a before_agent_start extension
  // registered on the resource loader (see system-prompt-override.ts). The
  // loader otherwise mirrors the one createAgentSession would build itself.
  const systemPromptOverride = createSystemPromptOverride();
  sessionOptions.resourceLoader = await createCraftResourceLoader({
    cwd,
    agentDir: sessionOptions.agentDir ?? getAgentDir(),
    settingsManager,
    systemPromptOverride,
  });

  // Create the session — tools flow through customTools + allowlist (see comment above).
  const { session } = await createAgentSession(sessionOptions);
  piSession = session;
  piSessionPromptOverride = systemPromptOverride;
  // Pin the file this process is attached to. A later recreation in the same
  // process (tool changes) must reopen this one, not the newest file on disk.
  activePiSessionId = session.sessionId;

  // Keep the flag when a registration arrived during the build: this session's
  // tool list is already stale, and the next prompt must rebuild it.
  toolsChanged = proxyToolDefsVersion !== proxyToolsVersion;
  debugLog(`Created Pi session: ${session.sessionId} (${wrappedAll.length} tools)`);

  // Notify main process of session ID
  send({ type: 'session_id_update', sessionId: session.sessionId });

  return session;
}


// ============================================================
// Tool Wrapping (Permission Enforcement + Large Response Summarization)
// ============================================================

/**
 * Shared permission enforcement for both coding tools and proxy tools.
 * Checks mode-manager rules and, in Ask mode, prompts the user via the
 * pending-permissions handshake. Throws on deny or block.
 */
/**
 * Send pre_tool_use_request to main process and wait for response.
 * Returns the (potentially modified) input if approved, throws if blocked.
 * All permission checking, transforms, and source activation happen in the main process.
 */
async function requestPreToolUseApproval(
  sdkToolName: string,
  input: Record<string, unknown>,
  toolCallId?: string,
): Promise<Record<string, unknown>> {
  const requestId = `pi-ptu-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  send({
    type: 'pre_tool_use_request',
    requestId,
    toolName: sdkToolName,
    ...(toolCallId ? { toolCallId } : {}),
    input,
  });

  const response = await new Promise<{ action: string; input?: Record<string, unknown>; reason?: string }>((resolve) => {
    pendingPreToolUse.set(requestId, { resolve });
  });

  if (response.action === 'block') {
    throw new Error(response.reason || `Tool "${sdkToolName}" is not allowed`);
  }

  return response.action === 'modify' && response.input ? response.input : input;
}

function wrapToolsWithHooks(tools: ToolDefinition<any, any>[]): ToolDefinition<any, any>[] {
  return tools.map(tool => wrapSingleTool(tool));
}

function makeErrorResult(message: string): AgentToolResult<any> {
  return {
    content: [{ type: 'text', text: message }],
    details: { isError: true },
  };
}

/** Mask a tool result through main; a refusal is withheld rather than sent as plaintext. */
async function maskToolResult(result: AgentToolResult<any>, toolCallId?: string): Promise<AgentToolResult<any>> {
  const masked = await requestToolResultMask(result.content, toolCallId);
  if (!masked.ok || !masked.content) {
    return makeErrorResult(`Tool result withheld: ${masked.error ?? 'masking failed'}`);
  }
  return { ...result, content: masked.content };
}

/** One string through the same main-process masking a tool result gets (for large-result summaries). */
async function maskTextViaMain(text: string): Promise<string> {
  const masked = await requestToolResultMask([{ type: 'text', text }]);
  if (!masked.ok || !masked.content) throw new Error(masked.error ?? 'masking failed');
  const block = masked.content.find((entry) => entry.type === 'text');
  return block && block.type === 'text' ? block.text : '';
}

/** One image through the same main-process masking a tool result gets (for call_llm attachments). */
async function maskImageViaMain(data: string, mimeType: string): Promise<{ data: string; mimeType: string }> {
  const masked = await requestToolResultMask([{ type: 'image', data, mimeType } as ImageContent]);
  if (!masked.ok || !masked.content) throw new Error(masked.error ?? 'masking failed');
  const block = masked.content.find((entry) => entry.type === 'image') as ImageContent | undefined;
  if (!block) throw new Error('masking returned no image');
  return { data: block.data, mimeType: block.mimeType };
}

function wrapSingleTool(tool: ToolDefinition<any, any>): ToolDefinition<any, any> {
  const originalExecute = tool.execute;
  const parameters = allowCraftMetadataProperties(tool.parameters);

  const wrappedExecute: ToolDefinition<any, any>['execute'] = async (
    toolCallId,
    params,
    signal,
    onUpdate,
    ctx,
  ) => {
    const sdkToolName = PI_TOOL_NAME_MAP[tool.name] || tool.name;
    let inputObj: Record<string, unknown> = { ...(params as Record<string, unknown>) };

    // Extract intent before main process strips metadata (used for summarization)
    const intent = typeof inputObj._intent === 'string' ? inputObj._intent : undefined;

    // Normalize Pi SDK parameter names: path → file_path
    if ((sdkToolName === 'Write' || sdkToolName === 'Edit' || sdkToolName === 'MultiEdit' || sdkToolName === 'NotebookEdit')
        && typeof inputObj.path === 'string' && !inputObj.file_path) {
      inputObj = { ...inputObj, file_path: inputObj.path };
    }

    // Send to main process for permission checking + transforms
    inputObj = await requestPreToolUseApproval(sdkToolName, inputObj, toolCallId);

    // Metadata is for Craft UI only. Keep a final defensive strip here so the
    // upstream Pi tool implementation always receives clean executable args,
    // even if a future pre-tool-use path returns `allow` without modification.
    inputObj = stripCraftMetadata(inputObj);

    // Execute original tool with (potentially modified) input
    const result = await originalExecute(toolCallId, inputObj, signal, onUpdate, ctx);

    // --- Post-execute: large response summarization ---

    const resultText = result.content
      .filter((c): c is PiTextContent => c.type === 'text')
      .map(c => c.text)
      .join('');

    // Source the active model's contextWindow each call so the threshold
    // tracks set_model mid-session, not the model that was active at session
    // creation. Falls back to the fixed default when the model isn't set yet.
    const modelContextWindow = piSession?.agent.state.model?.contextWindow;
    if (estimateTokens(resultText) > tokenLimitFor(modelContextWindow) && initConfig) {
      try {
        const sessionPath = getSessionPath(
          initConfig.workspaceRootPath,
          initConfig.sessionId,
        );

        const largeResult = await handleLargeResponse({
          text: resultText,
          sessionPath,
          context: {
            toolName: sdkToolName,
            input: inputObj,
            intent,
            userRequest: currentUserMessage,
          },
          summarize: runMiniCompletion,
          contextWindow: modelContextWindow,
          // Mask what the summarizer/decision model reads; the final result is masked below too.
          ...(currentMaskingEnabled ? { maskText: maskTextViaMain } : {}),
        });

        if (largeResult) {
          const replacement: AgentToolResult<any> = {
            content: [{ type: 'text', text: largeResult.message }],
            details: result.details,
          };
          return currentMaskingEnabled ? maskToolResult(replacement, toolCallId) : replacement;
        }
      } catch (error) {
        debugLog(
          `Large response handling failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    return currentMaskingEnabled ? maskToolResult(result, toolCallId) : result;
  };

  return {
    ...tool,
    parameters,
    execute: wrappedExecute,
  };
}

// ============================================================
// Proxy Tools (tools executed in main process)
// ============================================================

function buildProxyTools(): ToolDefinition<any, any>[] {
  debugLog(`Building proxy tools from ${proxyToolDefs.length} definitions: ${proxyToolDefs.map(t => t.name).join(', ')}`);

  return proxyToolDefs.map<ToolDefinition<any, any>>(def => ({
    name: def.name,
    label: def.name
      .replace(/^mcp__.*?__/, '')
      .replace(/_/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2'),
    description: def.description,
    // Pi SDK omits tools without promptSnippet from the system prompt's
    // "Available tools" section, making them invisible to the LLM.
    // Derive a snippet from the description so proxy tools are listed.
    promptSnippet: def.description.length > 200
      ? def.description.slice(0, 197) + '...'
      : def.description,
    parameters: def.inputSchema,
    execute: async (
      toolCallId: string,
      params: any,
    ): Promise<AgentToolResult<any>> => {
      // Check speculative prefetch cache first (parallel call_llm optimization).
      // If this tool was prefetched on message_end, the request is already in-flight —
      // just await the result instead of sending a duplicate request.
      const prefetched = prefetchCache.get(toolCallId);
      if (prefetched) {
        prefetchCache.delete(toolCallId);
        debugLog(`Prefetch cache hit for ${def.name} (toolCallId: ${toolCallId})`);
        const result = await prefetched;
        return {
          content: [{ type: 'text', text: result.content }],
          details: result.isError ? { isError: true } : undefined,
        };
      }

      const inputObj = params as Record<string, unknown>;

      // Permission checking via main process
      const approvedInput = await requestPreToolUseApproval(def.name, inputObj, toolCallId);

      // Execute via main process
      const requestId = `proxy-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      send({
        type: 'tool_execute_request',
        requestId,
        toolName: def.name,
        toolCallId,
        args: approvedInput,
      });

      const result = await new Promise<{ content: string; isError: boolean }>((resolve) => {
        pendingToolExecutions.set(requestId, { resolve });
      });

      return {
        content: [{ type: 'text', text: result.content }],
        details: result.isError ? { isError: true } : undefined,
      };
    },
  }));
}

// ============================================================
// call_llm threads: file-backed Pi sessions, one immutable node per answer
// ============================================================

/** The thread folder root of the current conversation — beside the trace log. */
function piLlmThreadRoot(): string | undefined {
  if (!initConfig) return undefined;
  return join(getSessionPath(initConfig.workspaceRootPath, initConfig.sessionId), 'threads');
}

/**
 * Run one prompt against a session and collect the assistant's text. `prompt()` resolves only
 * after SDK retries/continuations settle, so the request-level coordinator owns the one actual
 * deadline around this call.
 */
async function promptEphemeralSession(
  session: AgentSession,
  prompt: string,
  images: Array<{ type: 'image'; data: string; mimeType: string }>,
  lifecycle: EphemeralQueryContext,
): Promise<string> {
  let result = '';
  let lastError = '';
  const unsub = session.subscribe((event: AgentSessionEvent) => {
    if (event.type !== 'message_end') return;

    // Only capture assistant messages — Pi SDK emits message_end for user messages too.
    const msg = event.message as {
      role?: string;
      content?: string | Array<{ type: string; text?: string }>;
      stopReason?: string;
      errorMessage?: string;
    };
    if (msg.role !== 'assistant') return;

    // Capture API errors from message_end (e.g. auth failures, model errors).
    if (msg.stopReason === 'error' && msg.errorMessage) {
      lastError = msg.errorMessage;
      debugLog(`[queryLlm] API error in message_end: ${msg.errorMessage}`);
    }

    if (typeof msg.content === 'string') {
      result = msg.content;
    } else if (Array.isArray(msg.content)) {
      result = msg.content
        .filter((c) => c.type === 'text' && c.text)
        .map((c) => c.text!)
        .join('');
    }
  });
  try {
    lifecycle.throwIfCancelled();
    await session.prompt(prompt, images.length > 0 ? { images } : undefined);
    lifecycle.throwIfCancelled();
  } finally {
    unsub();
  }
  // If we got no text but captured an error, throw so callers see the real issue.
  if (!result.trim() && lastError) {
    throw new Error(lastError);
  }
  return result.trim();
}

// ============================================================
// LLM Query (ephemeral session for call_llm + mini completions)
// ============================================================

async function queryLlm(
  request: LLMQueryRequest,
  lifecycle: EphemeralQueryContext,
): Promise<LLMQueryResult> {
  lifecycle.throwIfCancelled();
  if (!initConfig) throw new Error('Cannot run queryLlm: init not received');

  debugLog('[queryLlm] Starting');

  const threadRoot = piLlmThreadRoot();
  const handle = request.threadId?.trim();

  // Continue from a saved answer node; an unknown or unreadable handle is refused rather than
  // silently starting a fresh chain.
  let parent: LlmThreadManifest | undefined;
  if (handle) {
    parent = threadRoot ? await loadLlmThreadManifest(threadRoot, handle) : undefined;
    if (!parent || parent.engine !== 'pi' || !parent.piSessionFile || !parent.systemPrompt) {
      throw new Error(llmThreadNotFoundMessage(handle));
    }
    // A manifest lives in the conversation's own folder; refuse a session path that points out
    // of its node directory (a hand-edited or corrupted index is not trusted to escape it).
    if (
      isAbsolute(parent.piSessionFile) ||
      parent.piSessionFile.split(/[\\/]/).includes('..') ||
      !existsSync(join(threadRoot!, parent.id, parent.piSessionFile))
    ) {
      throw new Error(llmThreadUnreadableMessage(handle));
    }
    if (request.systemPrompt !== undefined && request.systemPrompt !== parent.systemPrompt) {
      throw new Error(llmThreadSystemPromptMismatchMessage());
    }
  }

  // Pick mini model. If the configured miniModel uses a different provider than
  // what the user authenticated with (e.g. gemini-2.5-pro when only anthropic
  // credentials exist), fall back to the default summarization model which uses
  // the same provider family. A follow-up keeps the parent's model unless the caller names one.
  let model = request.model ?? parent?.model ?? initConfig.miniModel ?? getDefaultSummarizationModel();

  // Create authenticated runtime upfront — used by both the provider guard and the ephemeral session.
  const { modelRuntime, modelRegistry } = await createAuthenticatedRuntime();
  lifecycle.throwIfCancelled();

  const piAuthProvider = initConfig.piAuth?.provider;

  // If piAuth is set, ensure the mini model uses the same provider.
  // Pi SDK will fail with "No API key found" if the model requires a different provider.
  // Exception: 'custom-endpoint' provider is always compatible because it has its own
  // API key configured via resolveCustomEndpointApiKey() and doesn't use the credential store.
  if (initConfig.piAuth) {
    const authProvider = initConfig.piAuth.provider;
    const bareModel = model.startsWith('pi/') ? model.slice(3) : model;
    const resolved = resolvePiModel(modelRegistry, bareModel, authProvider, shouldPreferCustomEndpoint(), customModelOverrides);
    const resolvedProvider = (resolved as any)?.provider;
    const isCompatible = resolvedProvider === authProvider || resolvedProvider === 'custom-endpoint';
    if (!resolved || !isCompatible || isDeniedMiniModelId(model, piAuthProvider)) {
      // Anthropic: keep Haiku (the cheap/fast mini). For every other provider
      // Haiku is unresolvable, so walk PI_PREFERRED_DEFAULTS for a model that
      // actually works under the user's auth.
      const providerDefault = authProvider === 'anthropic'
        ? undefined
        : pickProviderAppropriateMiniModel(authProvider, modelRegistry, shouldPreferCustomEndpoint());
      const fallback = providerDefault ?? getDefaultSummarizationModel();
      debugLog(`[queryLlm] Model ${bareModel} incompatible with ${authProvider} (resolved: ${resolvedProvider}), falling back to ${fallback}`);
      model = fallback;
    }
  }

  // Frames ride with the prompt, in order. This SDK takes them as a flat list, so an image is
  // paired with its moment by position — which is why the prompt text names the offsets too.
  const images = (request.images ?? []).map((image) => ({
    type: 'image' as const,
    data: image.data,
    mimeType: image.mimeType,
  }));

  // Force the system prompt via the before_agent_start override registered
  // on this session's resource loader (see system-prompt-override.ts).
  const promptForSession = parent?.systemPrompt
    ?? request.systemPrompt
    ?? 'Reply with ONLY the requested text. No explanation.';
  let createdThreadId: string | undefined;

  const runQueryWithModel = async (modelId: string): Promise<string> => {
    lifecycle.throwIfCancelled();
    debugLog(`[queryLlm] Using model: ${modelId}`);

    const piModel = resolvePiModel(modelRegistry, modelId, initConfig!.piAuth?.provider, shouldPreferCustomEndpoint(), customModelOverrides);
    if (!piModel) {
      throw new Error(
        `Could not resolve mini model "${modelId}" for provider "${initConfig!.piAuth?.provider ?? '(unknown)'}"`,
      );
    }

    // Every answer is its own node: a follow-up forks the parent's session file into the new
    // node's folder, so the parent stays byte-for-byte as it was and can be continued again as a
    // separate branch. Internal utility calls (`mini`: titles, summaries) ask without a tool door
    // and leave no thread behind.
    const keepsThread = request.traceOrigin !== 'mini';
    const nodeId = threadRoot && keepsThread ? newLlmThreadId() : undefined;
    const nodeDir = nodeId && threadRoot ? join(threadRoot, nodeId) : undefined;
    let sessionManager: PiSessionManager;
    if (nodeDir) {
      const piDir = join(nodeDir, 'pi');
      mkdirSync(piDir, { recursive: true });
      if (parent && threadRoot) {
        const parentFile = join(threadRoot, parent.id, parent.piSessionFile!);
        try {
          sessionManager = PiSessionManager.forkFrom(parentFile, resolvedCwd(), piDir);
        } catch {
          throw new Error(llmThreadUnreadableMessage(parent.id));
        }
      } else {
        sessionManager = PiSessionManager.create(resolvedCwd(), piDir);
      }
    } else {
      sessionManager = PiSessionManager.inMemory();
    }

    const settings = createCraftSettingsManager('ephemeral');
    const promptOverride = createSystemPromptOverride();
    promptOverride.set(promptForSession);
    const { session } = await createAgentSession({
      cwd: resolvedCwd(),
      modelRuntime,
      tools: [],
      sessionManager,
      settingsManager: settings,
      model: piModel,
      resourceLoader: await createCraftResourceLoader({
        cwd: resolvedCwd(),
        agentDir: getAgentDir(),
        settingsManager: settings,
        systemPromptOverride: promptOverride,
      }),
    });
    const resource: EphemeralQueryResource = {
      abort: () => session.abort(),
      dispose: () => session.dispose(),
    };
    lifecycle.setResource(resource);
    try {
      // Pi SDK ignores options.model for ephemeral sessions (same issue as options.tools).
      // Explicitly set the model after creation to ensure the mini model is used.
      try {
        await session.setModel(piModel);
      } catch {
        debugLog(`[queryLlm] Failed to set model on ephemeral session, proceeding with default`);
      }
      lifecycle.throwIfCancelled();
      debugLog(`[queryLlm] Created ephemeral session: ${session.sessionId}`);
      const text = await promptEphemeralSession(session, request.prompt, images, lifecycle);
      debugLog(`[queryLlm] Result length: ${text.length}`);

      if (nodeId && nodeDir && threadRoot) {
        const file = sessionManager.getSessionFile();
        // Portable inside the manifest (the session folder may travel between machines).
        const sessionFile = file ? relative(nodeDir, file).replace(/\\/g, '/') : undefined;
        const now = Date.now();
        try {
          await writeLlmThreadManifest(threadRoot, {
            version: 1,
            id: nodeId,
            ...(parent ? { parentId: parent.id } : {}),
            engine: 'pi',
            createdAt: now,
            model: modelId,
            systemPrompt: promptForSession,
            ...(sessionFile ? { piSessionFile: sessionFile } : {}),
            piSessionId: session.sessionId,
          });
          createdThreadId = nodeId;
        } catch {
          // The answer stands; without an index the node cannot be continued. Its files stay.
        }
      }
      return text;
    } finally {
      lifecycle.clearResource(resource);
      try {
        session.dispose();
      } catch {
        // Teardown is best effort.
      }
    }
  };

  const outcome = await queryMiniModel({
    model,
    miniModel: initConfig.miniModel,
    sessionModel: initConfig.model,
    authProvider: piAuthProvider,
    modelRegistry,
    preferCustomEndpoint: shouldPreferCustomEndpoint(),
    onFallback: (rejectedModel, retryModel) => {
      debugLog(`[queryLlm] Model ${rejectedModel} unavailable, retrying with ${retryModel}`);
    },
  }, runQueryWithModel);
  return createdThreadId ? { ...outcome, threadId: createdThreadId } : outcome;
}

function runEphemeralLlmQuery(
  id: string,
  request: LLMQueryRequest,
): Promise<LLMQueryResult> {
  return ephemeralQueries.run(
    id,
    CRAFT_PI_EPHEMERAL_QUERY_DEADLINE_MS,
    lifecycle => queryLlm(request, lifecycle),
  );
}

async function preExecuteCallLlm(input: Record<string, unknown>): Promise<LLMQueryResult> {
  const sessionPath = initConfig
    ? getSessionPath(initConfig.workspaceRootPath, initConfig.sessionId)
    : undefined;
  const request = await buildCallLlmRequest(input, {
    backendName: 'Pi',
    sessionPath,
    getImageModel: () => initConfig?.imageModel,
    ...(initConfig ? { allowedAttachmentRoots: [initConfig.workspaceRootPath] } : {}),
    // The subprocess has no map: masking goes through the host, same as tool results.
    ...(currentMaskingEnabled ? { maskText: maskTextViaMain, maskImage: maskImageViaMain } : {}),
  });
  return runEphemeralLlmQuery(nextLocalEphemeralQueryId('callback'), request);
}

async function runMiniCompletion(prompt: string): Promise<string | null> {
  try {
    const result = await runEphemeralLlmQuery(
      nextLocalEphemeralQueryId('summary'),
      { prompt, traceOrigin: 'mini' },
    );
    const text = result.text || null;
    debugLog(`[runMiniCompletion] Result: ${text ? `"${text.slice(0, 200)}"` : 'null'}`);
    return text;
  } catch (error) {
    debugLog(`[runMiniCompletion] Failed: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

// ============================================================
// Event Handling
// ============================================================

function extractToolExecutionMetadata(args: Record<string, unknown> | undefined): ToolExecutionMetadata | undefined {
  if (!args) return undefined;

  const intent = typeof args._intent === 'string' ? args._intent : undefined;
  const displayName = typeof args._displayName === 'string' ? args._displayName : undefined;

  if (!intent && !displayName) return undefined;

  return {
    intent,
    displayName,
    source: 'interceptor',
  };
}

function handleSessionEvent(event: AgentSessionEvent): void {
  let forwardedEvent: OutboundAgentEvent = event;

  // Track run boundaries for the abort handshake (see abortRunActive). Mid-run
  // events count as "live" too, so a run whose agent_start we somehow missed is
  // still waited for instead of being declared finished.
  if (event.type === 'agent_end') {
    abortRunActive = false;
  } else if (
    event.type === 'agent_start' ||
    event.type === 'turn_start' ||
    event.type === 'message_start' ||
    event.type === 'tool_execution_start'
  ) {
    abortRunActive = true;
  }

  // Log API errors for debugging and attach provider-native turn anchor for branch cutoffs.
  if (event.type === 'message_end') {
    const msg = event.message as { role?: string; stopReason?: string; errorMessage?: string } | undefined;
    if (msg?.stopReason === 'error') {
      debugLog(`API error in message_end: ${msg.errorMessage || 'unknown'}`);
    }

    if (msg?.role === 'assistant' && piSession) {
      // The SDK's post-compaction usage gate reads the journal, which is only
      // appended after this callback returns. Defer rather than report an old count.
      deferContextUsage(piSession, () => piSession, (payload) => {
        send({ type: 'event', event: { type: 'context_usage', ...payload } });
      });
      // CRITICAL: do NOT read `getLeafId()` here.
      //
      // The Pi SDK fires `message_end` synchronously BEFORE calling
      // `appendMessage(event.message)` (see `agent-session.js:_processAgentEvent`).
      // At this moment the assistant entry does not yet exist in the
      // SessionManager — `leafId` still points at the *previous* leaf, which for
      // a plain text turn is the user message that triggered the response.
      // Recording that wrong anchor and using it for `branch()` makes the next
      // turn a sibling of the assistant message, dropping the assistant reply
      // from the LLM's view of history (craft-agents-oss#782).
      //
      // Instead, attach the SDK's message id to the forwarded event so the main
      // process can correlate this turn, then queue a microtask to read the
      // correct leaf AFTER `appendMessage` has run. The microtask drains before
      // any subsequent SDK event is dispatched, so the follow-up
      // `pi_turn_anchor` event is delivered to the main process in the right
      // order (after this `message_end`, before the next event).
      const sdkMessageId = (msg as { id?: string }).id;
      if (sdkMessageId) {
        forwardedEvent = {
          ...(event as Record<string, unknown>),
          sdkMessageId,
        } as unknown as OutboundAgentEvent;

        const sessionManagerSnapshot = piSession.sessionManager;
        queueMicrotask(() => {
          // Defensive: session may have been disposed between the message_end
          // emit and the microtask drain.
          if (!piSession || piSession.sessionManager !== sessionManagerSnapshot) {
            return;
          }
          const sdkTurnAnchor = sessionManagerSnapshot.getLeafId();
          if (!sdkTurnAnchor) return;
          send({
            type: 'event',
            event: {
              type: 'pi_turn_anchor',
              sdkMessageId,
              sdkTurnAnchor,
            } as unknown as OutboundAgentEvent,
          });
        });
      }

      // Speculative prefetch: if the assistant message contains 2+ prefetchable tool calls,
      // fire all requests to the main process in parallel NOW, before executeToolCalls
      // iterates sequentially. Each proxy tool's execute() will hit the cache.
      const content = (msg as { content?: Array<{ type: string; id?: string; name?: string; arguments?: unknown }> }).content;
      if (Array.isArray(content)) {
        const prefetchableToolCalls = content.filter(
          (c) => c.type === 'toolCall' && c.name && isPrefetchableTool(c.name),
        );
        if (prefetchableToolCalls.length >= 2) {
          debugLog(`Prefetching ${prefetchableToolCalls.length} parallel ${prefetchableToolCalls[0].name} calls`);
          for (const tc of prefetchableToolCalls) {
            const requestId = `prefetch-${tc.id}`;
            const promise = new Promise<{ content: string; isError: boolean }>((resolve) => {
              pendingToolExecutions.set(requestId, { resolve });
            });
            send({
              type: 'tool_execute_request',
              requestId,
              toolName: tc.name!,
              toolCallId: tc.id,
              args: (tc.arguments ?? {}) as Record<string, unknown>,
            });
            prefetchCache.set(tc.id!, promise);
          }
        }
      }
    }
  }

  // Detect session MCP tool completions + enrich tool starts with canonical metadata
  if (event.type === 'tool_execution_start') {
    const toolName = event.toolName;
    if (toolName.startsWith('session__') || toolName.startsWith('mcp__session__')) {
      const mcpToolName = toolName.replace(/^(mcp__session__|session__)/, '');
      pendingSessionToolCalls.set(event.toolCallId, {
        toolName: mcpToolName,
        arguments: (event.args ?? {}) as Record<string, unknown>,
      });
    }

    const toolMetadata = extractToolExecutionMetadata((event.args ?? {}) as Record<string, unknown>);
    if (toolMetadata) {
      forwardedEvent = {
        ...event,
        toolMetadata,
      };
    }
  }

  if (event.type === 'tool_execution_end') {
    const pending = pendingSessionToolCalls.get(event.toolCallId);
    if (pending) {
      pendingSessionToolCalls.delete(event.toolCallId);
      send({
        type: 'session_tool_completed',
        toolName: pending.toolName,
        args: pending.arguments,
        isError: !!event.isError,
      });
    }
  }

  // These boundaries already have committed SDK history; keep metadata inline
  // so agent_end cannot close the host queue before occupancy reaches it.
  if (piSession && (event.type === 'turn_end' || event.type === 'agent_end' || event.type === 'compaction_end')) {
    forwardedEvent = { ...forwardedEvent, ...readContextUsage(piSession) };
  }

  // Forward all events to main process
  send({ type: 'event', event: forwardedEvent });

  // The aborted run ends here. Report it *after* the agent_end has been
  // forwarded so the host sees the two in order — it starts the next turn only
  // once this event is behind it.
  if (abortSettlePending && forwardedEvent.type === 'agent_end') {
    settleAbort('agent_end');
  }
}

// ============================================================
// Command Handlers
// ============================================================

async function handleInit(msg: Extract<InboundMessage, { type: 'init' }>): Promise<void> {
  // A re-init invalidates every utility query created under the old credentials.
  ephemeralQueries.cancelAll(new EphemeralQueryCancelledError('Pi server reinitialized'));

  // Clean up any existing session from a previous init
  if (piSession) {
    if (unsubscribeEvents) {
      unsubscribeEvents();
      unsubscribeEvents = null;
    }
    piSession.dispose();
    piSession = null;
    moduleCredentialStore = null; // Reset so createAuthenticatedRuntime() creates a fresh store
    debugLog('Cleaned up existing session for re-init');
  }

  // Drop the cached runtime on every (re-)init: provider/custom-endpoint config
  // may have changed, and the next createAuthenticatedRuntime() must rebuild
  // from the new initConfig. piModelRegistry points into the same cache.
  moduleRuntimePromise = null;
  piModelRegistry = null;

  initConfig = msg;
  // The host is authoritative about which Pi conversation this Craft stretch is
  // attached to; an absent id means "create a new one", not "resume the newest".
  activePiSessionId = msg.resumeSessionId ?? null;

  // Azure OpenAI requires a tenant-specific endpoint URL.
  // The Pi SDK (via Vercel AI SDK) reads AZURE_OPENAI_BASE_URL from env.
  if (msg.piAuth?.provider === 'azure-openai-responses' && msg.baseUrl) {
    process.env.AZURE_OPENAI_BASE_URL = msg.baseUrl;
    debugLog(`Set AZURE_OPENAI_BASE_URL=${msg.baseUrl}`);
  }

  // Start callback server for call_llm (idempotent — skips if already running)
  await startCallbackServer();

  send({
    type: 'ready',
    sessionId: null,
    callbackPort,
  });
}

async function handlePrompt(msg: Extract<InboundMessage, { type: 'prompt' }>): Promise<void> {
  currentUserMessage = msg.message;
  currentMaskingEnabled = msg.maskingEnabled === true;

  try {
    // If proxy tools changed since last session creation, dispose and recreate.
    // This avoids calling _buildRuntime() for dynamic tool updates — instead
    // we recreate the session from the same Pi file with all tools known upfront.
    if (toolsChanged && piSession) {
      debugLog('Recreating session due to tool changes');
      if (unsubscribeEvents) {
        unsubscribeEvents();
        unsubscribeEvents = null;
      }
      piSession.dispose();
      piSession = null;
    }

    const session = await ensureSession();

    // Force the Craft-built system prompt onto the Pi session through the
    // before_agent_start override created with it (see system-prompt-override.ts).
    if (msg.systemPrompt) {
      piSessionPromptOverride?.set(msg.systemPrompt);
    }

    // Wire up event handler
    if (unsubscribeEvents) {
      unsubscribeEvents();
    }
    unsubscribeEvents = session.subscribe(handleSessionEvent);

    // Wait for any in-flight auto-compaction to avoid race (craft-agents-oss#464)
    const compactionWait = await waitForCompaction(session, { timeoutMs: PROMPT_COMPACT_WAIT_MS, log: debugLog });
    if (compactionWait.timedOut) {
      debugLog('Proceeding with prompt while the compaction flag is still set');
    }

    // Fire prompt — use followUp when session is already streaming so the
    // message is queued instead of throwing "Agent is already processing".
    await session.prompt(msg.message, {
      images: msg.images && msg.images.length > 0 ? msg.images : undefined,
      streamingBehavior: 'followUp',
    });
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);

    // No wrapper-side overflow recovery here. The Pi SDK's _checkCompaction
    // already runs `_runAutoCompaction("overflow", true)` on overflow and
    // calls agent.continue() to retry once. Running our own session.compact()
    // in parallel raced against the SDK and is the documented cause of the
    // AbortController crash in `_runAutoCompaction` (see
    // plans/fix-pi-gpt-compaction.md). PiEventAdapter holds the Craft event
    // queue open across the SDK's recovery flow so the recovered turn
    // reaches the UI.

    debugLog(`Prompt failed: ${errorMsg}`);
    send({ type: 'error', message: errorMsg, code: 'prompt_error' });
    // Send synthetic agent_end so the main process event queue unblocks.
    // willRetry: false — this is the terminal error path, no retry follows.
    send({ type: 'event', event: { type: 'agent_end', messages: [], willRetry: false } });
  }
}

function handleRegisterTools(msg: Extract<InboundMessage, { type: 'register_tools' }>): void {
  // Every registration carries the complete surface (session tools + pool source tools), so
  // replace it wholesale. Merging by name would keep a tool the host has just dropped — e.g. a
  // door released after compaction — and the subprocess would advertise it for the rest of the
  // conversation.
  proxyToolDefs = msg.tools;
  // Must happen even when no session exists yet: a build that is already in
  // flight has its own snapshot and will see the mismatch when it finishes.
  proxyToolDefsVersion++;
  debugLog(`Registered ${msg.tools.length} proxy tools (total: ${proxyToolDefs.length}): ${msg.tools.map(t => t.name).join(', ')}`);

  // If session exists, mark for recreation on next prompt.
  // Don't dispose mid-generation — the flag is checked in handlePrompt().
  if (piSession) {
    toolsChanged = true;
    debugLog('Proxy tools changed — session will be recreated on next prompt');
  }
}

function handleToolExecuteResponse(msg: Extract<InboundMessage, { type: 'tool_execute_response' }>): void {
  const pending = pendingToolExecutions.get(msg.requestId);
  if (pending) {
    pendingToolExecutions.delete(msg.requestId);
    pending.resolve(msg.result);
  } else {
    debugLog(`No pending tool execution for requestId: ${msg.requestId}`);
  }
}

function handlePreToolUseResponse(msg: Extract<InboundMessage, { type: 'pre_tool_use_response' }>): void {
  const pending = pendingPreToolUse.get(msg.requestId);
  if (pending) {
    pendingPreToolUse.delete(msg.requestId);
    pending.resolve({ action: msg.action, input: msg.input, reason: msg.reason });
  } else {
    debugLog(`No pending pre_tool_use for requestId: ${msg.requestId}`);
  }
}

function handleCancelEphemeralQuery(
  msg: Extract<InboundMessage, { type: 'cancel_ephemeral_query' }>,
): void {
  const cancelled = ephemeralQueries.cancel(
    msg.id,
    new EphemeralQueryCancelledError(`Ephemeral query cancelled by host: ${msg.id}`),
  );
  debugLog(`${cancelled ? 'Cancelled' : 'No active'} ephemeral query: ${msg.id}`);
}

async function handleAbort(): Promise<void> {
  compactionEpoch++;

  // Arm the handshake BEFORE aborting: the SDK dispatches the aborted run's
  // `agent_end` inside `abort()`, and the host must not be told "settled" until
  // that event has been forwarded (see settleAbort).
  abortSettlePending = true;
  if (abortSettleTimer) clearTimeout(abortSettleTimer);
  abortSettleTimer = setTimeout(
    () => settleAbort('fallback timeout'),
    ABORT_SETTLE_FALLBACK_MS,
  );

  if (!abortRunActive) {
    // Nothing is streaming: no trailing events exist, so don't make the host wait.
    settleAbort('no run in flight');
  } else if (piSession) {
    try {
      await piSession.abort();
    } catch (error) {
      debugLog(`Abort failed: ${error instanceof Error ? error.message : String(error)}`);
    }

    // The SDK clears abortRunActive by emitting the aborted run's `agent_end`.
    // Still true here means that dispatch is pending, so keep waiting for it
    // (the fallback timer eventually releases the host); already false means
    // `settleAbort('agent_end')` has run and this is a no-op.
    if (!abortRunActive) settleAbort('run ended');
  }

  // Reject all pending pre-tool-use requests
  for (const [, pending] of pendingPreToolUse) {
    pending.resolve({ action: 'block', reason: 'Aborted' });
  }
  pendingPreToolUse.clear();
  for (const [, pending] of pendingMaskToolResult) {
    pending.resolve({ ok: false, error: 'Aborted' });
  }
  pendingMaskToolResult.clear();

  // Clear speculative prefetch cache — in-flight prefetches will resolve but never be consumed
  prefetchCache.clear();
}

async function handleMiniCompletion(msg: Extract<InboundMessage, { type: 'mini_completion' }>): Promise<void> {
  // Call queryLlm directly (not runMiniCompletion) so auth errors propagate
  // as 'error' messages instead of being swallowed and returned as null.
  // runMiniCompletion is kept for the summarize callback where null is acceptable.
  try {
    const result = await runEphemeralLlmQuery(msg.id, { prompt: msg.prompt, traceOrigin: 'mini' });
    send({
      type: 'mini_completion_result',
      id: msg.id,
      text: result.text || null,
      ...(result.inputTokens !== undefined ? { inputTokens: result.inputTokens } : {}),
      ...(result.outputTokens !== undefined ? { outputTokens: result.outputTokens } : {}),
    });
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    debugLog(`[handleMiniCompletion] Error: ${errorMsg}`);
    if (isEphemeralQueryCancellation(error)) {
      // Mini completions are best-effort; preserve their null-on-timeout contract.
      send({ type: 'mini_completion_result', id: msg.id, text: null });
    } else {
      send({ type: 'error', id: msg.id, message: errorMsg, code: 'mini_completion_error' });
    }
  }
}

// INVARIANT: the full LLMQueryRequest shape must pass through this RPC unchanged.
// Adding a field to LLMQueryRequest? Nothing to do here — we pass `msg.request`
// to queryLlm() verbatim. But verify queryLlm() actually honors the new field;
// request-propagation + request-honoring are independent (see #596).
async function handleLlmQuery(msg: Extract<InboundMessage, { type: 'llm_query' }>): Promise<void> {
  try {
    const result = await runEphemeralLlmQuery(msg.id, msg.request);
    send({ type: 'llm_query_result', id: msg.id, result });
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    debugLog(`[handleLlmQuery] Error: ${errorMsg}`);
    // Dual-emit: the generic `error` channel drives main-process OAuth
    // auth-refresh detection (centralized in PiAgent), while the targeted
    // `llm_query_result` rejects only this pending call.
    send({ type: 'error', id: msg.id, message: errorMsg, code: 'llm_query_error' });
    send({ type: 'llm_query_result', id: msg.id, result: null, errorMessage: errorMsg, errorCode: 'llm_query_error' });
  }
}

async function handleEnsureSessionReady(msg: Extract<InboundMessage, { type: 'ensure_session_ready' }>): Promise<void> {
  const session = await ensureSession();
  send({
    type: 'ensure_session_ready_result',
    id: msg.id,
    sessionId: session.sessionId || null,
  });
}

async function handleCompact(msg: Extract<InboundMessage, { type: 'compact' }>): Promise<void> {
  const epoch = compactionEpoch;
  const startedAt = Date.now();
  try {
    const session = await ensureSession();
    // Serialize manual /compact behind an in-flight auto-compaction. Public
    // session.compact() calls agent.abort() and uses its own controller; if
    // it runs while _runAutoCompaction is suspended, agent state churns and
    // the SDK's race surface widens. The wait is capped well under the host's
    // 300 s RPC deadline: a stuck compaction used to eat the whole budget
    // before compact() even started (craft-agents-oss#1060). Proceeding after
    // the cap is deliberate, since compact() begins with abort() and thereby
    // cancels the stale compaction.
    const wait = await waitForCompaction(session, { timeoutMs: MANUAL_COMPACT_WAIT_MS, log: debugLog });
    if (piSession !== session || epoch !== compactionEpoch) throw new Error('Compaction aborted or session replaced');
    debugLog(
      `[compact] Starting manual compaction after ${wait.waitedMs}ms wait` +
        (wait.timedOut ? ' (prior compaction still flagged; compact() aborts it)' : ''),
    );
    const result = await session.compact(msg.customInstructions);
    if (piSession !== session || epoch !== compactionEpoch) throw new Error('Compaction aborted or session replaced');
    debugLog(`[compact] Done in ${Date.now() - startedAt}ms: ${result.tokensBefore} -> ~${result.estimatedTokensAfter} tokens`);
    send({
      type: 'compact_result',
      id: msg.id,
      success: true,
      result: {
        summary: result.summary,
        firstKeptEntryId: result.firstKeptEntryId,
        tokensBefore: result.tokensBefore,
        estimatedTokensAfter: result.estimatedTokensAfter,
        ...readContextUsage(session),
      },
    });
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    debugLog(`[compact] Failed after ${Date.now() - startedAt}ms: ${errorMsg}`);
    send({
      type: 'compact_result',
      id: msg.id,
      success: false,
      errorMessage: errorMsg,
    });
  }
}

async function handleSetAutoCompaction(msg: Extract<InboundMessage, { type: 'set_auto_compaction' }>): Promise<void> {
  try {
    const session = await ensureSession();
    session.setAutoCompactionEnabled(msg.enabled);
    send({
      type: 'set_auto_compaction_result',
      id: msg.id,
      success: true,
      enabled: session.autoCompactionEnabled,
    });
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    debugLog(`[set_auto_compaction] Failed: ${errorMsg}`);
    send({
      type: 'set_auto_compaction_result',
      id: msg.id,
      success: false,
      enabled: msg.enabled,
      errorMessage: errorMsg,
    });
  }
}

async function handleUpdateRuntimeConfig(msg: RuntimeConfigUpdateMessage): Promise<void> {
  try {
    if (!initConfig) {
      throw new Error('Runtime config update received before init');
    }

    initConfig = {
      ...initConfig,
      model: msg.model,
      providerType: msg.providerType ?? initConfig.providerType,
      authType: msg.authType ?? initConfig.authType,
      baseUrl: msg.baseUrl,
      customEndpoint: msg.customEndpoint,
      customModels: msg.customModels,
    };

    // Same two steps as init, in the same order: remember the connection's per-model
    // parameters (whatever the connection type), then re-register the custom endpoint
    // provider when there is one.
    const modelEntries = connectionModelEntries();
    rememberModelOverrides(modelEntries);
    if (piModelRegistry && initConfig.baseUrl?.trim() && initConfig.customEndpoint) {
      customEndpointModelIds = new Set();
      registerCustomEndpointModels(piModelRegistry, initConfig.customEndpoint.api, initConfig.baseUrl.trim(), modelEntries);
    }

    if (piSession && piModelRegistry) {
      let piModel = resolvePiModel(piModelRegistry, msg.model, initConfig.piAuth?.provider, shouldPreferCustomEndpoint(), customModelOverrides);
      if (!piModel && initConfig.baseUrl?.trim() && initConfig.customEndpoint) {
        const bareId = stripPiPrefix(msg.model);
        registerCustomEndpointModels(piModelRegistry, initConfig.customEndpoint.api, initConfig.baseUrl.trim(), [{ id: bareId }]);
        piModel = piModelRegistry.find('custom-endpoint', bareId) ?? undefined;
        debugLog(`[runtime_config] Dynamically registered custom endpoint model: ${bareId}`);
      }

      if (!piModel) {
        throw new Error(`Could not resolve model after runtime update: ${msg.model}`);
      }

      await piSession.setModel(piModel);
      setInterceptorApiHints(piModel as { api?: string; provider?: string; baseUrl?: string });
      debugLog(`[runtime_config] Updated runtime config and active model: ${piModel.provider}/${piModel.id}`);
    } else {
      debugLog('[runtime_config] Stored update; no active session/model registry yet');
    }

    send({ type: 'update_runtime_config_result', id: msg.id, success: true, updated: true });
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    debugLog(`[runtime_config] Failed: ${errorMsg}`);
    send({ type: 'update_runtime_config_result', id: msg.id, success: false, updated: false, errorMessage: errorMsg });
  }
}

async function handleSetModel(msg: Extract<InboundMessage, { type: 'set_model' }>): Promise<void> {
  debugLog(`[set_model] Received: ${msg.model}`);
  if (!piSession || !piModelRegistry) {
    debugLog(`[set_model] No active session or model registry, ignoring`);
    return;
  }
  let piModel = resolvePiModel(piModelRegistry, msg.model, initConfig?.piAuth?.provider, shouldPreferCustomEndpoint(), customModelOverrides);

  // For custom endpoints, dynamically register unknown models so mid-session switching works.
  // Uses registerCustomEndpointModels which accumulates into the existing model set
  // (registerProvider replaces, so we track all IDs and re-register the full set).
  if (!piModel && initConfig?.baseUrl?.trim() && initConfig?.customEndpoint) {
    const bareId = stripPiPrefix(msg.model);
    registerCustomEndpointModels(piModelRegistry, initConfig.customEndpoint.api, initConfig.baseUrl!.trim(), [{ id: bareId }]);
    piModel = piModelRegistry.find('custom-endpoint', bareId) ?? undefined;
    debugLog(`[set_model] Dynamically registered custom endpoint model: ${bareId}`);
  }

  if (!piModel) {
    debugLog(`[set_model] Could not resolve model: ${msg.model}`);
    setInterceptorApiHints(undefined);
    return;
  }
  try {
    await piSession.setModel(piModel);
    setInterceptorApiHints(piModel as { api?: string; provider?: string; baseUrl?: string });
    // Keep initConfig.model current so downstream consumers that read it (e.g. the web-search
    // provider's model derivation, #1023) reflect the switch — setModel alone didn't update it.
    if (initConfig) initConfig.model = msg.model;
    debugLog(`[set_model] Model changed to: ${msg.model} (resolved: ${piModel.provider}/${piModel.id})`);
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    debugLog(`[set_model] Failed to set model: ${errorMsg}`);
  }
}

async function handleSetThinkingLevel(msg: Extract<InboundMessage, { type: 'set_thinking_level' }>): Promise<void> {
  debugLog(`[set_thinking_level] Received: ${msg.level}`);

  if (!piSession) {
    debugLog('[set_thinking_level] No active session, ignoring');
    return;
  }

  const piLevel = THINKING_TO_PI[msg.level as keyof typeof THINKING_TO_PI];
  if (!piLevel) {
    debugLog(`[set_thinking_level] No Pi mapping for level: ${msg.level}`);
    return;
  }

  try {
    piSession.setThinkingLevel(piLevel);
    debugLog(`[set_thinking_level] Thinking level changed to: ${msg.level} (mapped: ${piLevel})`);
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    debugLog(`[set_thinking_level] Failed to set thinking level: ${errorMsg}`);
  }
}

function handleShutdown(): void {
  debugLog('Shutdown requested');

  // Abort utility sessions independently from the main chat session.
  ephemeralQueries.cancelAll(new EphemeralQueryCancelledError('Pi server shutting down'));

  // Unsubscribe events
  if (unsubscribeEvents) {
    unsubscribeEvents();
    unsubscribeEvents = null;
  }

  // Dispose session
  if (piSession) {
    piSession.dispose();
    piSession = null;
  }

  // Stop callback server
  stopCallbackServer();

  // Reject pending promises
  for (const [, pending] of pendingPreToolUse) {
    pending.resolve({ action: 'block', reason: 'Server shutting down' });
  }
  pendingPreToolUse.clear();
  for (const [, pending] of pendingMaskToolResult) {
    pending.resolve({ ok: false, error: 'Server shutting down' });
  }
  pendingMaskToolResult.clear();

  for (const [, pending] of pendingToolExecutions) {
    pending.resolve({ content: 'Server shutting down', isError: true });
  }
  pendingToolExecutions.clear();

  process.exit(0);
}

// ============================================================
// Main JSONL Reader Loop
// ============================================================

async function processMessage(msg: InboundMessage): Promise<void> {
  switch (msg.type) {
    case 'init':
      await handleInit(msg);
      break;

    case 'prompt':
      await handlePrompt(msg);
      break;

    case 'register_tools':
      handleRegisterTools(msg);
      break;

    case 'tool_execute_response':
      handleToolExecuteResponse(msg);
      break;

    case 'mask_tool_result_response': {
      const pending = pendingMaskToolResult.get(msg.requestId);
      if (pending) {
        pendingMaskToolResult.delete(msg.requestId);
        pending.resolve({ ok: msg.ok, content: msg.content, error: msg.error });
      }
      break;
    }

    case 'pre_tool_use_response':
      handlePreToolUseResponse(msg);
      break;

    case 'large_result_gate_response':
      largeResultGate.handleResponse(msg.requestId, msg.excerpt);
      break;

    case 'abort':
      await handleAbort();
      break;

    case 'mini_completion':
      await handleMiniCompletion(msg);
      break;

    case 'llm_query':
      await handleLlmQuery(msg);
      break;

    case 'cancel_ephemeral_query':
      handleCancelEphemeralQuery(msg);
      break;

    case 'ensure_session_ready':
      await handleEnsureSessionReady(msg);
      break;

    case 'set_model':
      await handleSetModel(msg);
      break;

    case 'set_thinking_level':
      await handleSetThinkingLevel(msg);
      break;

    case 'compact':
      await handleCompact(msg);
      break;

    case 'set_auto_compaction':
      await handleSetAutoCompaction(msg);
      break;

    case 'update_runtime_config':
      await handleUpdateRuntimeConfig(msg);
      break;

    case 'steer':
      if (piSession) {
        debugLog(`Steering with: "${msg.message.slice(0, 100)}"`);
        await piSession.steer(msg.message);
      } else {
        debugLog('Steer ignored — no active session');
      }
      break;

    case 'token_update':
      if (moduleCredentialStore) {
        const { provider, credential } = msg.piAuth;
        const adapted = adaptCredentialForPiSdk(provider, credential);
        if (adapted) {
          await moduleCredentialStore.modify(provider, async () => adapted);
        }
        if (initConfig) {
          initConfig.piAuth = msg.piAuth;
        }
        debugLog(`Updated ${credential.type} credential for provider: ${provider}`);
      } else {
        debugLog('token_update received but no credential store initialized');
      }
      break;

    case 'shutdown':
      handleShutdown();
      break;

    default:
      debugLog(`Unknown message type: ${(msg as any).type}`);
  }
}

function main(): void {
  // Electron already entered Node mode before this file ran; keeping the flag in the
  // environment would leak it to every child the agent spawns (bash commands, user scripts),
  // where launching the app would silently start a second Node process instead. Spawns that
  // need it add it back explicitly (see resolve-script-runtime.ts / cli-tool.ts).
  delete process.env.ELECTRON_RUN_AS_NODE;
  debugLog('Pi agent server starting');

  const rl = createInterface({ input: process.stdin });

  rl.on('line', (line: string) => {
    if (!line.trim()) return;
    try {
      const msg = JSON.parse(line) as InboundMessage;
      processMessage(msg).catch((error) => {
        const errorMsg = error instanceof Error ? error.message : String(error);
        debugLog(`Error processing message: ${errorMsg}`);
        send({ type: 'error', message: errorMsg });
      });
    } catch (parseError) {
      debugLog(`Failed to parse JSONL: ${parseError}`);
    }
  });

  rl.on('close', () => {
    debugLog('stdin closed, shutting down');
    handleShutdown();
  });

  // Handle unexpected errors — process state is unreliable after these,
  // so we attempt to report and then exit immediately.
  // send() is wrapped in try/catch because stdout itself may be broken
  // (e.g. EFAULT from a closed pipe), and we must not let the error
  // report trigger another uncaughtException (which would loop).
  process.on('uncaughtException', (error) => {
    debugLog(`Uncaught exception: ${error.message}`);
    try {
      send({ type: 'error', message: `Uncaught exception: ${error.message}`, code: 'uncaught' });
    } catch {
      // stdout may be broken — swallow to avoid re-triggering
    }
    process.exit(1);
  });

  process.on('unhandledRejection', (reason) => {
    const msg = reason instanceof Error ? reason.message : String(reason);
    debugLog(`Unhandled rejection: ${msg}`);
    try {
      send({ type: 'error', message: `Unhandled rejection: ${msg}`, code: 'unhandled_rejection' });
    } catch {
      // stdout may be broken — swallow to avoid re-triggering
    }
    process.exit(1);
  });
}

main();
