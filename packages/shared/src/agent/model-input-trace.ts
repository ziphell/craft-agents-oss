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
 * - no provider envelope in the sample (cache markers, betas, headers) — noise for a
 *   masking audit;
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
export function modelInputText(input: ModelInput): string {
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
  return parts.join('\n');
}

function countPlaceholders(text: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const match of text.matchAll(PLACEHOLDER)) {
    const type = match[1]!;
    counts[type] = (counts[type] ?? 0) + 1;
  }
  return counts;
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
 * tracing is off or the write failed — auditing must never fail the turn.
 */
export async function traceModelInput(
  input: ModelInput,
  options: TraceStoreOptions,
): Promise<ModelInputTrace | undefined> {
  const body = canonicalModelInput(input);
  const text = modelInputText(input);

  const placeholders = countPlaceholders(text);
  const residualTypes: Record<string, number> = {};
  let residual = 0;
  for (const span of regexDetector.detect(text)) {
    residual += 1;
    residualTypes[span.type] = (residualTypes[span.type] ?? 0) + 1;
  }

  const entry = await appendTrace(
    body,
    {
      model: input.model,
      backend: input.backend,
      cacheRead: input.cacheRead,
      addedText: input.addedText,
      ...(Object.keys(placeholders).length > 0 ? { placeholders } : {}),
      residual,
      ...(Object.keys(residualTypes).length > 0 ? { residualTypes } : {}),
    },
    options,
  );
  // The index line already carries the numbers: an audit reads them without opening a
  // body, which is the only way a "residual" column can be aggregated over a month.
  return entry as ModelInputTrace | undefined;
}

/** For a caller that wants the numbers without writing anything. */
export function inspectModelInput(input: ModelInput): {
  chars: number;
  placeholders: Record<string, number>;
  residual: number;
  residualTypes: Record<string, number>;
} {
  const text = modelInputText(input);
  const residualTypes: Record<string, number> = {};
  let residual = 0;
  for (const span of regexDetector.detect(text)) {
    residual += 1;
    residualTypes[span.type] = (residualTypes[span.type] ?? 0) + 1;
  }
  return { chars: text.length, placeholders: countPlaceholders(text), residual, residualTypes };
}
