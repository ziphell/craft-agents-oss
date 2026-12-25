/**
 * Recording what the model was actually given, and what it said back.
 *
 * The trace is **always on**: every turn writes what the model read and what it answered. It
 * is a couple of KB per turn, it is the only evidence for "did masking actually work", and a
 * feature you must remember to switch on is one you do not have when you need it.
 * `CRAFT_TRACE_REQUESTS=0` is the single escape hatch — a benchmark loop, or a machine whose
 * disk is not ours.
 *
 * Every call is fire-and-forget: a trace that cannot be written must never fail a turn,
 * which is exactly where this differs from masking, failing closed by design.
 *
 * A model request is stored *post-mask*, because that is what the model reads. A tool entry
 * is the exception in shape, not in purpose: it keeps the actual arguments and result beside
 * the masked ones, so the same entry answers both "did the tool succeed" and "did masking
 * hold" without a second file to correlate.
 */
import { randomUUID } from 'node:crypto';
import { sessionToolEgress } from '@craft-agent/session-tools-core';
import {
  appendCompaction,
  appendEgress,
  appendResponse,
  appendTool,
  spanIdentity,
  type TraceOrigin,
  type TraceResponseMeta,
  type TraceSpanIdentity,
} from './trace-store.ts';
import { traceModelInput } from './model-input-trace.ts';
import type { ModelContentBlock, ModelInput, ModelInputMessage } from './model-input-trace.ts';

export type TraceBackend = 'claude' | 'pi';

export interface TraceHookOptions {
  /** The session directory — the trace lands in `<sessionDir>/llm`. */
  sessionDir: string;
  backend: TraceBackend;
  model?: string;
  connection?: string;
  /** The conversation this trace belongs to, so every entry carries it. */
  sessionId?: string;
  /** The conversation that spawned this one, when it is a subtask. */
  parentSessionId?: string;
  /** Defaults to on; only `CRAFT_TRACE_REQUESTS=0` (or an explicit `false`) turns it off. */
  enabled?: boolean;
}

/** The conversation identity every entry carries; an event's own fields win over the defaults. */
function identityOf(options: TraceHookOptions, extra?: TraceSpanIdentity): TraceSpanIdentity {
  return spanIdentity({
    sessionId: extra?.sessionId ?? options.sessionId,
    parentSessionId: extra?.parentSessionId ?? options.parentSessionId,
    agentId: extra?.agentId,
    parentAgentId: extra?.parentAgentId,
  });
}

/** On unless explicitly disabled — see the note at the top of the file. */
export const traceRequested = (): boolean => process.env.CRAFT_TRACE_REQUESTS !== '0';

const llmDir = (sessionDir: string): string => `${sessionDir}/llm`;

/** Request writes that were deferred past the send, so a reply can wait for its request. */
const pendingRequestWrites = new Map<string, Promise<void>>();

/**
 * Record one outbound request; returns its id, which the reply is filed under.
 *
 * The id is minted **before** any work, so the caller can send immediately. The body is
 * serialized, scanned and written on the next check phase, off the request's critical path.
 */
export async function traceRequest(
  options: TraceHookOptions,
  input: {
    messages: ModelInputMessage[];
    systemPrompt?: string;
    tools?: ModelInput['tools'];
    previousToolCalls?: ModelInput['previousToolCalls'];
    /** `main` by default; a drill-down sets `call_llm` / `mini` / `understand` / `ask_model` / `asr`. */
    origin?: ModelInput['origin'];
    /** For a drill-down: the turn request it was made under. */
    parentRequestId?: string;
    /** For a drill-down opened inside a tool call: the model's `tool_use` id. */
    parentToolUseId?: string;
    addedText?: string;
    cacheRead?: number;
  } & TraceSpanIdentity,
): Promise<string> {
  const traceEnabled = options.enabled ?? traceRequested();

  const requestId = `q_${randomUUID().slice(0, 8)}`;
  const at = new Date();
  const write = new Promise<void>((resolve) => {
    setImmediate(() => {
      void traceModelInput(
        {
          backend: options.backend,
          ...(options.model ? { model: options.model } : {}),
          ...(options.connection ? { connection: options.connection } : {}),
          ...(input.origin ? { origin: input.origin } : {}),
          ...(input.parentRequestId ? { parentRequestId: input.parentRequestId } : {}),
          ...(input.parentToolUseId ? { parentToolUseId: input.parentToolUseId } : {}),
          ...identityOf(options, input),
          ...(input.tools && input.tools.length > 0 ? { tools: input.tools } : {}),
          ...(input.systemPrompt ? { systemPrompt: input.systemPrompt } : {}),
          messages: input.messages,
          ...(input.previousToolCalls && input.previousToolCalls.length > 0
            ? { previousToolCalls: input.previousToolCalls }
            : {}),
          ...(input.addedText ? { addedText: input.addedText } : {}),
          ...(input.cacheRead !== undefined ? { cacheRead: input.cacheRead } : {}),
        },
        {
          dir: llmDir(options.sessionDir),
          id: requestId,
          now: () => at,
          enabled: traceEnabled,
        },
      )
        .then(() => undefined)
        .catch(() => undefined) // a broken trace must not break the turn
        .finally(resolve);
    });
  });

  pendingRequestWrites.set(requestId, write);
  void write.finally(() => pendingRequestWrites.delete(requestId));
  return requestId;
}

/** Let deferred request writes land; tests use this before reading the directory. */
export async function flushTraceWrites(): Promise<void> {
  await new Promise<void>((resolve) => setImmediate(resolve));
  await Promise.all([...pendingRequestWrites.values()]);
}

/**
 * Record what came back, against the request that asked.
 *
 * `message` is the backend's assembled assistant message — never the deltas. Attempts of the
 * same turn each land as their own entry, so a retry is visible instead of being averaged
 * away.
 */
export interface TraceToolCall extends TraceSpanIdentity {
  /** The request whose turn ran the tool; omitted when the turn never got one. */
  requestId?: string;
  toolName: string;
  toolUseId?: string;
  /** The arguments the tool implementation was handed — placeholders restored when masking is on. */
  input?: unknown;
  /** The same arguments as the model wrote them, placeholders intact. Absent when masking is off. */
  maskedInput?: unknown;
  /** The tool's own return value, before masking. */
  result?: unknown;
  /** The return value as the model reads it — masked. Absent when masking is off. */
  modelResult?: string;
  status?: 'ok' | 'error' | 'interrupted';
  ms?: number;
}

/**
 * Record one tool execution.
 *
 * Written on `tool_result` (or when a stop interrupts the tool), not on the next model request:
 * a conversation stopped mid-tool would otherwise leave no trace of what ran.
 *
 * Every value that crosses the mask boundary is stored twice: `input` / `result` are what the
 * tool actually received and returned, `maskedInput` / `modelResult` are the same call as the
 * model saw it. The pair is what lets a reader answer two different questions on one entry —
 * "did the tool succeed" from the actual result, and "did masking hold" from the model side.
 */
export async function traceTool(options: TraceHookOptions, tool: TraceToolCall): Promise<void> {
  const enabled = options.enabled ?? traceRequested();
  if (!enabled) return;
  if (tool.requestId) {
    const pending = pendingRequestWrites.get(tool.requestId);
    if (pending) await pending;
  }
  const body = Buffer.from(
    JSON.stringify({
      ...(tool.input !== undefined ? { input: tool.input } : {}),
      ...(tool.maskedInput !== undefined ? { maskedInput: tool.maskedInput } : {}),
      ...(tool.result !== undefined ? { result: tool.result } : {}),
      ...(tool.modelResult !== undefined ? { modelResult: tool.modelResult } : {}),
    }),
  );
  const childSessionId = childSessionIdOf(tool.toolName, tool.result ?? tool.modelResult);
  try {
    await appendTool(
      tool.requestId,
      body,
      {
        backend: options.backend,
        toolName: tool.toolName,
        ...identityOf(options, tool),
        ...(tool.toolUseId ? { toolUseId: tool.toolUseId } : {}),
        ...(tool.status ? { toolStatus: tool.status } : {}),
        ...(tool.ms !== undefined ? { toolMs: Math.round(tool.ms) } : {}),
        ...(childSessionId ? { childSessionId } : {}),
      },
      { dir: llmDir(options.sessionDir) },
    );
  } catch {
    // Same rule as above: the trace is evidence, not a dependency.
  }
}

/**
 * Which surface a tool call is handed to.
 *
 * `local` is anything that stays inside this process or machine — a session tool that is not
 * handed anywhere, or a built-in that runs locally. Every call is recorded: a tool's result still
 * enters the next model request, so every call is evidence of what the model will read.
 */
export type TraceEgressTarget = 'file' | 'mcp' | 'llm' | 'web' | 'local';

/**
 * Built-in tools that work on this machine's files.
 *
 * Claude names them PascalCase (`Read`), Pi lowercase (`read`), so the same behaviour would
 * otherwise land on two different surfaces. Matching is case-insensitive for that reason.
 */
const FILE_TOOLS = new Set([
  'read',
  'write',
  'edit',
  'multiedit',
  'notebookedit',
  'glob',
  'grep',
  'find',
  'ls',
]);

const isFileTool = (toolName: string): boolean => FILE_TOOLS.has(toolName.toLowerCase());

/**
 * Classify a tool call by the surface it is handed to.
 *
 * Every session tool is recorded: the registry's `egress` metadata names the surface when the
 * tool leaves the process, and a local tool is filed under `local` rather than skipped, so a
 * new tool can never silently miss the trace. Everything else is the built-in / source /
 * web-search rule below.
 */
export function classifyToolEgress(toolName: string): TraceEgressTarget | undefined {
  const session = sessionToolEgress(toolName);
  if (session !== undefined) return session === 'none' ? 'local' : session;
  if (toolName === 'WebSearch' || toolName === 'web_search') return 'web';
  if (isFileTool(toolName)) return 'file';
  if (toolName.startsWith('mcp__')) return 'mcp';
  // Everything else (Bash, TodoWrite, Task, …) still produces a result the next request reads.
  return 'local';
}

const MAX_EGRESS_STRING = 4_000;
const MAX_EGRESS_ARRAY = 100;
const MAX_EGRESS_DEPTH = 8;

/** Bound a tool's arguments before they become a second copy of a large write. */
function boundEgressValue(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') {
    return value.length <= MAX_EGRESS_STRING
      ? value
      : `${value.slice(0, MAX_EGRESS_STRING)}… [${value.length} chars]`;
  }
  if (value === null || typeof value !== 'object') return value;
  if (depth >= MAX_EGRESS_DEPTH) return '[…]';
  if (Array.isArray(value)) {
    return value.slice(0, MAX_EGRESS_ARRAY).map((item) => boundEgressValue(item, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    out[key] = boundEgressValue(child, depth + 1);
  }
  return out;
}

export interface TraceToolEgress extends TraceSpanIdentity {
  requestId?: string;
  toolName: string;
  toolUseId?: string;
  /** The arguments handed to the tool implementation — placeholders restored. */
  input?: unknown;
  /** The same arguments as the model wrote them, placeholders intact. */
  maskedInput?: unknown;
  /**
   * Force a surface when the tool cannot be classified by name/input — a handler that resolves
   * local vs cloud at runtime reports the target it actually used.
   */
  target?: TraceEgressTarget;
}

/** A hand-off a handler resolves at runtime (cloud ASR, omni route), reported by that handler. */
export interface TraceEgressEvent extends TraceSpanIdentity {
  toolName: string;
  input?: unknown;
  target: TraceEgressTarget;
}

/** A model call a subcommand resolves internally; the host writes it as a drill-down. */
export interface TraceDrillDownEvent extends TraceSpanIdentity {
  origin: TraceOrigin;
  model?: string;
  prompt: string;
  /** Content blocks actually handed to the model (text + images) when the call carried media. */
  content?: ModelContentBlock[];
  responseText?: string;
  error?: string;
  ms?: number;
  /** Nest under this span instead of the turn — set when the caller opened a scope. */
  parentRequestId?: string;
  /** The tool call this model call belongs to; nests under that tool's entry in the panel. */
  parentToolUseId?: string;
  /** The tool that made this call, so a host can resolve its pending tool-use id. */
  toolName?: string;
}

/** A span opened around a multi-call operation; its answer arrives through the end event. */
export interface TraceDrillDownStart extends TraceSpanIdentity {
  origin: TraceOrigin;
  model?: string;
  prompt: string;
  /** Defaults to the turn's request. */
  parentRequestId?: string;
  /** The tool call that opened this span; the tool entry may not be written yet. */
  parentToolUseId?: string;
  /** The tool that opened this span, so a host can resolve its pending tool-use id. */
  toolName?: string;
}

/** Close a span opened by `TraceDrillDownStart`. */
export interface TraceDrillDownEnd {
  requestId: string;
  responseText?: string;
  error?: string;
  ms?: number;
}

/** Drop the metadata fields the interceptor adds; the tool itself never receives them. */
function stripInternalFields(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const { _intent, _displayName, ...rest } = value as Record<string, unknown>;
  return rest;
}

/**
 * The model's `tool_use` id, as the Claude SDK hands it to an in-process MCP tool.
 *
 * The SDK passes the tool-use block as `extra.toolUse`; its declared type is `unknown`, so read it
 * defensively. This is only used to attach a tool's inner model calls to that tool's trace entry.
 */
export function toolUseIdFromSdkExtra(extra: unknown): string | undefined {
  if (!extra || typeof extra !== 'object') return undefined;
  const block = (extra as { toolUse?: { id?: unknown } }).toolUse;
  return typeof block?.id === 'string' ? block.id : undefined;
}

/**
 * The child conversation a `spawn_session` answer names.
 *
 * The tool replies with a JSON object (`{ sessionId, name, … }`) wrapped in content blocks. The
 * link is read from the answer the parent was actually given, not from the registry, so the entry
 * keeps the id the model saw.
 */
export function childSessionIdOf(toolName: string, result: unknown): string | undefined {
  const bare = toolName.startsWith('mcp__session__')
    ? toolName.slice('mcp__session__'.length)
    : toolName;
  if (bare !== 'spawn_session') return undefined;
  const fromObject = (value: unknown): string | undefined => {
    if (!value || typeof value !== 'object') return undefined;
    const id = (value as { sessionId?: unknown }).sessionId;
    return typeof id === 'string' ? id : undefined;
  };
  const direct = fromObject(result);
  if (direct) return direct;
  const text =
    typeof result === 'string'
      ? result
      : Array.isArray(result)
        ? result
            .map((block) =>
              block && typeof block === 'object' && 'text' in block
                ? String((block as { text?: unknown }).text ?? '')
                : '',
            )
            .join('')
        : undefined;
  if (!text) return undefined;
  try {
    return fromObject(JSON.parse(text));
  } catch {
    return undefined;
  }
}

/**
 * Record what one tool call is handed, at the moment it is handed over.
 *
 * This is the tool-side egress point: the arguments here are what the tool implementation (a
 * filesystem op, an MCP server, a search provider, an inner model) receives, before it does any
 * work. Unlike the `tool` entry, this lands even if the tool never returns, so an interrupted
 * call still leaves evidence of what left.
 */
export async function traceToolEgress(options: TraceHookOptions, egress: TraceToolEgress): Promise<void> {
  const traceEnabled = options.enabled ?? traceRequested();
  const target = egress.target ?? classifyToolEgress(egress.toolName);
  if (!target) return;
  if (egress.requestId) {
    const pending = pendingRequestWrites.get(egress.requestId);
    if (pending) await pending;
  }
  const body = Buffer.from(
    JSON.stringify({
      target,
      tool: egress.toolName,
      ...(egress.input !== undefined
        ? { input: boundEgressValue(stripInternalFields(egress.input)) }
        : {}),
      ...(egress.maskedInput !== undefined
        ? { maskedInput: boundEgressValue(stripInternalFields(egress.maskedInput)) }
        : {}),
    }),
  );
  if (traceEnabled) {
    try {
      await appendEgress(
        egress.requestId,
        body,
        {
          backend: options.backend,
          toolName: egress.toolName,
          ...identityOf(options, egress),
          egressTarget: target,
          ...(egress.toolUseId ? { toolUseId: egress.toolUseId } : {}),
        },
        { dir: llmDir(options.sessionDir) },
      );
    } catch {
      // The trace is evidence, not a dependency.
    }
  }
}

/** A compaction boundary: what triggered it and how the context moved. */
export interface TraceCompactionEvent extends TraceSpanIdentity {
  /** The request whose turn was compacted, when there is one. */
  parentRequestId?: string;
  trigger: 'manual' | 'auto';
  tokensBefore?: number;
  tokensAfter?: number;
  /** The summary the backend produced, when it exposes it (Pi does; the Claude SDK does not). */
  summary?: string;
  /** Anything else the backend reported (a failure reason, a stop). */
  detail?: string;
  ms?: number;
}

/**
 * Record one compaction boundary.
 *
 * The compaction request belongs to the provider, and neither backend exposes the summary it
 * writes. What can be recorded truthfully is the boundary itself: the trigger and the context
 * size on either side. It is a chain-free entry, like a tool, and its `for` points at the turn
 * it interrupted.
 */
export async function traceCompaction(options: TraceHookOptions, event: TraceCompactionEvent): Promise<void> {
  const traceEnabled = options.enabled ?? traceRequested();
  if (event.parentRequestId) {
    const pending = pendingRequestWrites.get(event.parentRequestId);
    if (pending) await pending;
  }
  const body = Buffer.from(
    JSON.stringify({
      trigger: event.trigger,
      ...(event.tokensBefore !== undefined ? { tokensBefore: event.tokensBefore } : {}),
      ...(event.tokensAfter !== undefined ? { tokensAfter: event.tokensAfter } : {}),
      ...(event.summary ? { summary: event.summary } : {}),
      ...(event.detail ? { detail: event.detail } : {}),
      ...(event.ms !== undefined ? { ms: Math.round(event.ms) } : {}),
    }),
  );
  if (!traceEnabled) return;
  try {
    await appendCompaction(
      event.parentRequestId,
      body,
      {
        backend: options.backend,
        origin: 'compaction',
        ...identityOf(options, event),
        compactionTrigger: event.trigger,
        ...(event.tokensBefore !== undefined ? { tokensBefore: event.tokensBefore } : {}),
        ...(event.tokensAfter !== undefined ? { tokensAfter: event.tokensAfter } : {}),
      },
      { dir: llmDir(options.sessionDir) },
    );
  } catch {
    // The trace is evidence, not a dependency.
  }
}

/** Record one reply against the request it answers. */
export async function traceReply(
  options: TraceHookOptions,
  reply: {
    requestId?: string;
    message: unknown;
    status?: TraceResponseMeta['status'];
    stopReason?: string;
    usage?: TraceResponseMeta['usage'];
    ms?: number;
    toolCalls?: number;
  } & TraceSpanIdentity,
): Promise<void> {
  const traceEnabled = options.enabled ?? traceRequested();
  if (!reply.requestId) return;
  // The request write is deferred; let it land first so the index reads request → reply.
  const pending = pendingRequestWrites.get(reply.requestId);
  if (pending) await pending;
  if (traceEnabled) {
    try {
      await appendResponse(
        reply.requestId,
        Buffer.from(JSON.stringify(reply.message)),
        {
          ...identityOf(options, reply),
          ...(reply.status ? { status: reply.status } : {}),
          ...(reply.stopReason ? { stopReason: reply.stopReason } : {}),
          ...(reply.ms !== undefined ? { ms: Math.round(reply.ms) } : {}),
          ...(reply.usage ? { usage: reply.usage } : {}),
          ...(reply.toolCalls !== undefined ? { toolCalls: reply.toolCalls } : {}),
        },
        { dir: llmDir(options.sessionDir) },
      );
    } catch {
      // The trace is evidence, not a dependency.
    }
  }
}
