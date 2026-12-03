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
import { appendResponse, type TraceResponseMeta } from './trace-store.ts';
import { traceModelInput } from './model-input-trace.ts';
import type { ModelInputMessage } from './model-input-trace.ts';

export type TraceBackend = 'claude' | 'pi';

export interface TraceHookOptions {
  /** The session directory — the trace lands in `<sessionDir>/llm`. */
  sessionDir: string;
  backend: TraceBackend;
  model?: string;
  connection?: string;
  /** Defaults to on; only `CRAFT_TRACE_REQUESTS=0` (or an explicit `false`) turns it off. */
  enabled?: boolean;
}

/** On unless explicitly disabled — see the note at the top of the file. */
export const traceRequested = (): boolean => process.env.CRAFT_TRACE_REQUESTS !== '0';

const llmDir = (sessionDir: string): string => `${sessionDir}/llm`;

/** Record one outbound request; returns its id, which the reply is filed under. */
export async function traceRequest(
  options: TraceHookOptions,
  input: { messages: ModelInputMessage[]; systemPrompt?: string; addedText?: string; cacheRead?: number },
): Promise<string | undefined> {
  const enabled = options.enabled ?? traceRequested();
  if (!enabled) return undefined;
  try {
    const entry = await traceModelInput(
      {
        backend: options.backend,
        ...(options.model ? { model: options.model } : {}),
        ...(options.connection ? { connection: options.connection } : {}),
        ...(input.systemPrompt ? { systemPrompt: input.systemPrompt } : {}),
        messages: input.messages,
        ...(input.addedText ? { addedText: input.addedText } : {}),
        ...(input.cacheRead !== undefined ? { cacheRead: input.cacheRead } : {}),
      },
      { dir: llmDir(options.sessionDir) },
    );
    return entry?.id;
  } catch {
    return undefined; // a broken trace must not break the turn
  }
}

/**
 * Record what came back, against the request that asked.
 *
 * `message` is the backend's assembled assistant message — never the deltas. Attempts of the
 * same turn each land as their own entry, so a retry is visible instead of being averaged
 * away.
 */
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
  const enabled = options.enabled ?? traceRequested();
  if (!enabled || !reply.requestId) return;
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
    // Same rule as above: the trace is evidence, not a dependency.
  }
}
