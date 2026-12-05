/**
 * The trace of what the model is given — captured where the payload is assembled, not
 * on the wire.
 *
 * This is the surface masking acts on: by the time a backend builds its request the
 * text has already been masked and the images have already been normalised, so this
 * object *is* the thing to audit. Capturing here rather than in the network
 * interceptor also means:
 *
 * - one shape for both backends (`claude`, `pi`), so two traces can be compared;
 * - no provider envelope in the sample (cache markers, betas, headers) — noise when the
 *   question is "did masking work";
 * - nothing depends on HTTP being implemented, mocked or proxied.
 *
 * What it stores is the model input verbatim, images included: that is what a reader
 * needs in order to see for themselves whether a name survived. Two derived numbers
 * ride along, both computed on the masked text and never carrying a value:
 *
 * - `placeholders` — how many `⟦TYPE-ID⟧` of each kind the model will read;
 * - `residual` — structured values (phone, id card, email, bank card, secret) that
 *   the deterministic detector still finds in the outbound text. On a masked request
 *   this should be 0; anything else is a leak this trace can prove.
 *
 * The index row is the part that can be handed to someone else: counts, sizes and the body's
 * hash, no values. The body is the part that cannot — with masking off it is the plaintext of
 * everything the model read, which is why the two live in one file with very different trust.
 */
import { regexDetector } from '../masking/detect.ts';
import { appendTrace, type TraceEntry, type TraceStoreOptions } from './trace-store.ts';

export type TraceBackend = 'claude' | 'pi';

export interface ModelContentBlock {
  type: string;
  [key: string]: unknown;
}

export interface ModelInputMessage {
  role: string;
  content: string | ModelContentBlock[];
  [key: string]: unknown;
}

export interface ModelInput {
  /** Which composer produced this: the Claude message array, or the Pi prompt RPC. */
  backend: TraceBackend;
  systemPrompt?: string;
  messages: ModelInputMessage[];
  /** The text this turn added, masked. Rides in the index so `rg` can find the turn. */
  addedText?: string;
  model?: string;
  connection?: string;
  /** Provider-reported cache hit, when the backend has one; a drop to 0 means the prefix moved. */
  cacheRead?: number;
}

export interface ModelInputTrace extends TraceEntry {
  placeholders?: Record<string, number>;
  /** Structured values still present in the outbound text. Expected: 0. */
  residual?: number;
  residualTypes?: Record<string, number>;
}

const PLACEHOLDER = /⟦([A-Z]{3})-([0-9A-Z]{4,})⟧/g;

/** Every string the model will read, in order: system prompt, then message blocks. */
export function modelInputTextParts(input: ModelInput): string[] {
  const parts: string[] = [];
  if (input.systemPrompt) parts.push(input.systemPrompt);
  for (const message of input.messages) {
    if (typeof message.content === 'string') {
      parts.push(message.content);
      continue;
    }
    for (const block of message.content) {
      if (block.type === 'text' && typeof block.text === 'string') parts.push(block.text);
      // tool results carry the text the model reads as well
      if (block.type === 'tool_result' && typeof block.content === 'string') parts.push(block.content);
      if (block.type === 'tool_use' && block.input) parts.push(JSON.stringify(block.input));
    }
  }
  return parts;
}

export function modelInputText(input: ModelInput): string {
  return modelInputTextParts(input).join('\n');
}

interface TraceNumbers {
  chars: number;
  placeholders: Record<string, number>;
  residual: number;
  residualTypes: Record<string, number>;
}

/**
 * Count what the index carries, one string at a time.
 *
 * Joining every block into a single string just to scan it allocates a copy of the whole
 * conversation on every request; the numbers only need per-block passes.
 */
function inspectParts(parts: string[], countResidual = true): TraceNumbers {
  const placeholders: Record<string, number> = {};
  const residualTypes: Record<string, number> = {};
  let residual = 0;
  let chars = Math.max(0, parts.length - 1); // the '\n' separators a join would add
  for (const part of parts) {
    chars += part.length;
    for (const match of part.matchAll(PLACEHOLDER)) {
      const type = match[1]!;
      placeholders[type] = (placeholders[type] ?? 0) + 1;
    }
    if (!countResidual) continue;
    for (const span of regexDetector.detect(part)) {
      residual += 1;
      residualTypes[span.type] = (residualTypes[span.type] ?? 0) + 1;
    }
  }
  return { chars, placeholders, residual, residualTypes };
}

/**
 * The bytes a reader opens: a canonical JSON of the model input, images included.
 *
 * Canonical because the point of a trace is comparability across turns — key order
 * and pretty-printing must not make two identical requests look different.
 */
export function canonicalModelInput(input: ModelInput): Buffer {
  const body = {
    backend: input.backend,
    model: input.model,
    connection: input.connection,
    systemPrompt: input.systemPrompt,
    messages: input.messages,
  };
  return Buffer.from(JSON.stringify(body));
}

/**
 * Record one model input.
 *
 * Returns the entry (with `placeholders` / `residual` filled in), or `undefined` when
 * tracing is off or the write failed — the trace must never fail the turn.
 */
export async function traceModelInput(
  input: ModelInput,
  options: TraceStoreOptions,
): Promise<ModelInputTrace | undefined> {
  const body = canonicalModelInput(input);
  // With masking off there is no masked text to scan; skip the whole-text regex pass.
  const countResidual = options.masked !== false;
  const { placeholders, residual, residualTypes } = inspectParts(modelInputTextParts(input), countResidual);

  let entry: TraceEntry | undefined;
  try {
    entry = await appendTrace(
      body,
      {
        model: input.model,
        backend: input.backend,
        cacheRead: input.cacheRead,
        addedText: input.addedText,
        ...(Object.keys(placeholders).length > 0 ? { placeholders } : {}),
        ...(countResidual
          ? { residual, ...(Object.keys(residualTypes).length > 0 ? { residualTypes } : {}) }
          : {}),
      },
      options,
    );
  } catch {
    // A broken trace must not stop the turn.
    entry = undefined;
  }
  return entry as ModelInputTrace | undefined;
}

/** For a caller that wants the numbers without writing anything. */
export function inspectModelInput(input: ModelInput): {
  chars: number;
  placeholders: Record<string, number>;
  residual: number;
  residualTypes: Record<string, number>;
} {
  const { chars, placeholders, residual, residualTypes } = inspectParts(modelInputTextParts(input));
  return { chars, placeholders, residual, residualTypes };
}
