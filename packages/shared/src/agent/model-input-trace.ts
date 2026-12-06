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
 * needs in order to see for themselves whether a name survived. One derived number rides
 * along, computed on the masked text and never carrying a value:
 *
 * - `placeholders` — how many `⟦TYPE-ID⟧` of each kind the model will read.
 *
 * It deliberately does not re-scan the text for leftover structured values. A trace is a
 * record, not an egress control: a second scan with a different scope (whole strings, no
 * prose ranges) would disagree with the layer that made the masking decision and still could
 * not stop the send.
 *
 * The index row is the part that can be handed to someone else: counts, sizes and the body's
 * hash, no values. The body is the part that cannot — with masking off it is the plaintext of
 * everything the model read, which is why the two live in one file with very different trust.
 */
import { appendTrace, spanIdentity, type TraceEntry, type TraceSpanIdentity, type TraceStoreOptions } from './trace-store.ts';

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

export type TraceToolSource = 'session' | 'mcp' | 'builtin';

/**
 * One tool definition as it was offered to the model.
 *
 * App-injected tools carry their full description and input schema — that is what the app
 * controls and what the model reads. Backend built-ins are recorded by name only: their
 * schemas belong to the SDK preset / subprocess and are not held here.
 */
export interface TraceToolSnapshot {
  name: string;
  source: TraceToolSource;
  description?: string;
  inputSchema?: unknown;
}

/**
 * One tool call from the previous user turn, embedded in the next request's history.
 *
 * `masked` is what the model saw and is the default reading: the arguments it wrote
 * (placeholders intact) and the result it read. `actual` is the local plaintext snapshot —
 * what the tool implementation really received and returned — kept for success checks and
 * only written when masking was on (with the switch off the two sides are identical).
 *
 * The request is self-contained: a reader does not have to open the `tool` entry to see what
 * crossed the boundary.
 */
export interface TraceToolCallSnapshot {
  toolUseId?: string;
  toolName: string;
  status?: 'ok' | 'error' | 'interrupted';
  /** What the model saw. The default view. */
  masked: {
    input?: unknown;
    result?: string;
  };
  /** Plaintext snapshot of the same call, for "did it succeed" rather than "did masking hold". */
  actual?: {
    input?: unknown;
    result?: unknown;
  };
}

export interface ModelInput extends TraceSpanIdentity {
  /** Which composer produced this: the Claude message array, or the Pi prompt RPC. */
  backend: TraceBackend;
  /** `main` by default; `call_llm` / `mini` / `understand` / `ask_model` / `asr` / `subagent` mark a nested call. */
  origin?: import('./trace-store.ts').TraceOrigin;
  /** For a drill-down: the turn request it was made under. */
  parentRequestId?: string;
  /** For a drill-down opened inside a tool call: the model's `tool_use` id. */
  parentToolUseId?: string;
  systemPrompt?: string;
  messages: ModelInputMessage[];
  /** The tools offered with this request, in the order the backend received them. */
  tools?: readonly TraceToolSnapshot[];
  /** The previous user turn's tool calls and results, embedded in this request's history. */
  previousToolCalls?: readonly TraceToolCallSnapshot[];
  /** The text this turn added, masked. Rides in the index so `rg` can find the turn. */
  addedText?: string;
  model?: string;
  connection?: string;
  /** Provider-reported cache hit, when the backend has one; a drop to 0 means the prefix moved. */
  cacheRead?: number;
}

export interface ModelInputTrace extends TraceEntry {
  placeholders?: Record<string, number>;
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
}

/**
 * Count what the index carries, one string at a time.
 *
 * Joining every block into a single string just to scan it allocates a copy of the whole
 * conversation on every request; the numbers only need per-block passes.
 */
function inspectParts(parts: string[]): TraceNumbers {
  const placeholders: Record<string, number> = {};
  let chars = Math.max(0, parts.length - 1); // the '\n' separators a join would add
  for (const part of parts) {
    chars += part.length;
    for (const match of part.matchAll(PLACEHOLDER)) {
      const type = match[1]!;
      placeholders[type] = (placeholders[type] ?? 0) + 1;
    }
  }
  return { chars, placeholders };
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
    // Stable content first: an unchanged tool list stays inside the shared prefix instead of
    // being re-stored in every turn's delta. The previous turn's calls change every turn, so
    // they go last.
    tools: input.tools,
    systemPrompt: input.systemPrompt,
    messages: input.messages,
    previousToolCalls: input.previousToolCalls,
  };
  return Buffer.from(JSON.stringify(body));
}

/**
 * Record one model input.
 *
 * Returns the entry (with `placeholders` filled in), or `undefined` when tracing is off or
 * the write failed — the trace must never fail the turn.
 */
export async function traceModelInput(
  input: ModelInput,
  options: TraceStoreOptions,
): Promise<ModelInputTrace | undefined> {
  const body = canonicalModelInput(input);
  const { placeholders } = inspectParts(modelInputTextParts(input));

  let entry: TraceEntry | undefined;
  try {
    entry = await appendTrace(
      body,
      {
        model: input.model,
        backend: input.backend,
        ...spanIdentity(input),
        ...(input.origin && input.origin !== 'main' ? { origin: input.origin } : {}),
        ...(input.parentRequestId ? { parentRequestId: input.parentRequestId } : {}),
        ...(input.parentToolUseId ? { parentToolUseId: input.parentToolUseId } : {}),
        cacheRead: input.cacheRead,
        addedText: input.addedText,
        ...(Object.keys(placeholders).length > 0 ? { placeholders } : {}),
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
} {
  return inspectParts(modelInputTextParts(input));
}
