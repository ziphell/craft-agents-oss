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
 * What it stores is the *post-mask* payload, because that is what the model reads: the point
 * of the trace is answering "did it work", and a trace of the plaintext would answer a
 * different question.
 */
import { randomUUID } from 'node:crypto';
import { appendEgress, appendResponse, appendTool, type TraceResponseMeta } from './trace-store.ts';
import { traceModelInput } from './model-input-trace.ts';
import type { ModelInputMessage } from './model-input-trace.ts';

export type TraceBackend = 'claude' | 'pi';

export interface TraceHookOptions {
  /** The session directory — the trace lands in `<sessionDir>/llm`. */
  sessionDir: string;
  backend: TraceBackend;
  model?: string;
  connection?: string;
  /** Whether this turn's payload came out of masking; `false` skips the residual scan. */
  masked?: boolean;
  /** Defaults to on; only `CRAFT_TRACE_REQUESTS=0` (or an explicit `false`) turns it off. */
  enabled?: boolean;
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
  input: { messages: ModelInputMessage[]; systemPrompt?: string; addedText?: string; cacheRead?: number },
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
          ...(input.systemPrompt ? { systemPrompt: input.systemPrompt } : {}),
          messages: input.messages,
          ...(input.addedText ? { addedText: input.addedText } : {}),
          ...(input.cacheRead !== undefined ? { cacheRead: input.cacheRead } : {}),
        },
        {
          dir: llmDir(options.sessionDir),
          id: requestId,
          now: () => at,
          enabled: traceEnabled,
          ...(options.masked !== undefined ? { masked: options.masked } : {}),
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
export interface TraceToolCall {
  /** The request whose turn ran the tool; omitted when the turn never got one. */
  requestId?: string;
  toolName: string;
  toolUseId?: string;
  input?: unknown;
  result?: string;
  status?: 'ok' | 'error' | 'interrupted';
  ms?: number;
}

/**
 * Record one tool execution.
 *
 * Written on `tool_result` (or when a stop interrupts the tool), not on the next model request:
 * a conversation stopped mid-tool would otherwise leave no trace of what ran.
 */
export async function traceTool(options: TraceHookOptions, tool: TraceToolCall): Promise<void> {
  const enabled = options.enabled ?? traceRequested();
  if (!enabled) return;
  if (tool.requestId) {
    const pending = pendingRequestWrites.get(tool.requestId);
    if (pending) await pending;
  }
  const body = Buffer.from(JSON.stringify({ input: tool.input, result: tool.result }));
  try {
    await appendTool(
      tool.requestId,
      body,
      {
        backend: options.backend,
        toolName: tool.toolName,
        ...(tool.toolUseId ? { toolUseId: tool.toolUseId } : {}),
        ...(tool.status ? { toolStatus: tool.status } : {}),
        ...(tool.ms !== undefined ? { toolMs: Math.round(tool.ms) } : {}),
      },
      { dir: llmDir(options.sessionDir) },
    );
  } catch {
    // Same rule as above: the trace is evidence, not a dependency.
  }
}

/** Which external surface a tool call leaves through. */
export type TraceEgressTarget = 'file' | 'mcp' | 'llm' | 'web';

const FILE_TOOLS = new Set([
  'Read',
  'Write',
  'Edit',
  'MultiEdit',
  'NotebookEdit',
  'Glob',
  'Grep',
  'Find',
  'Ls',
  'LS',
]);

/**
 * Classify a tool call by the surface it is handed to.
 *
 * The trace cares about the hand-off, not the transport: `Read`/`Write` leave for the filesystem,
 * an `mcp__` tool for a source server, `call_llm` for a model, and a web search for the search
 * provider. Anything else (plan submission, session bookkeeping) has no external egress to record.
 */
export function classifyToolEgress(toolName: string): TraceEgressTarget | undefined {
  const bare = toolName.replace(/^mcp__session__/, '');
  if (bare === 'call_llm') return 'llm';
  if (toolName === 'WebSearch' || toolName === 'web_search') return 'web';
  if (FILE_TOOLS.has(toolName)) return 'file';
  // Other session tools (SubmitPlan, config_validate, …) are bookkeeping, not external egress.
  if (toolName.startsWith('mcp__session__')) return undefined;
  if (toolName.startsWith('mcp__')) return 'mcp';
  return undefined;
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

export interface TraceToolEgress {
  requestId?: string;
  toolName: string;
  toolUseId?: string;
  /** The arguments handed to the tool implementation. */
  input?: unknown;
}

/** Drop the metadata fields the interceptor adds; the tool itself never receives them. */
function stripInternalFields(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const { _intent, _displayName, ...rest } = value as Record<string, unknown>;
  return rest;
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
  const target = classifyToolEgress(egress.toolName);
  if (!target) return;
  if (egress.requestId) {
    const pending = pendingRequestWrites.get(egress.requestId);
    if (pending) await pending;
  }
  const body = Buffer.from(
    JSON.stringify({
      target,
      tool: egress.toolName,
      input: boundEgressValue(stripInternalFields(egress.input)),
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
  },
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
