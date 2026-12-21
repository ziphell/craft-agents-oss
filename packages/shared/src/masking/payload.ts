/**
 * Masking a whole request payload by field, in two tiers plus a skip list.
 *
 * The rule comes from where a field's text is born:
 *
 * - **Tier 1 — prose the user wrote or a file contained.** The system prompt, message text,
 *   and tool results. Full detector stack: regex, the user's terms, and the model if one
 *   was given.
 * - **Tier 2 — everything else that is a string and is not bytes, protocol, or static.**
 *   Names, paths, ids, the values inside a tool call's `input`. Detection here would be
 *   reckless (a command's argument is not prose), but *known value* replacement is not: it
 *   only makes the text agree with decisions already made. This is also the net for a field
 *   a future provider adds — an unknown key's default is "replace what we know", not "skip".
 * - **Skipped — protocol, bytes, and static tool text**: `role`/`type`/`tool_use_id`, and
 *   `data`/`file_data`/`b64_json` and friends (see `neutralize.ts` for why the byte keys are
 *   a fixed list), plus `description` (when `descriptions: 'skip'`) and `toolDisplayName`.
 *   A tool's description is fixed prose — ours or a provider's documentation — that no user
 *   file flows into, so it is neither detected nor rewritten.
 *
 * **A switch that is on must never fail quietly.** Every degradation below is a way
 * masking could appear to work while the plaintext leaves anyway, so each one is a
 * *refusal* by default rather than a counter nobody reads: a detector that throws, a
 * residual structured value in the outbound prose, a field too large to inspect. Callers
 * that would rather keep the turn alive can opt into `onFailure: 'redact'`, which writes a
 * visible marker instead — still not silence, and still reported.
 *
 * Stability is the second half of the contract:
 *
 * - **Nothing throws.** A detector that fails or a leaf of the wrong shape is returned
 *   unchanged and counted; a masking bug must not take the turn down.
 * - **The input is never mutated** — the walk rebuilds.
 * - **Bounded work.** A prose string above `maxProseChars` is **refused, not degraded**: a
 *   detector run that stops at the cut-off misses everything behind it, and a partial result
 *   does not look partial. It is counted in `tooLarge`, and `onFailure` decides between
 *   refusing the payload and writing a visible marker.
 */
import { BYTE_KEYS } from './neutralize.ts';
import { addReport, emptyReport, replaceKnownValues, type NeutralizeReport } from './replace.ts';
import { maskForRequest, type MaskPipelineOptions } from './pipeline.ts';
import { isAbortError, throwIfAborted } from './abort.ts';
import { PROTOCOL_SKIP_KEYS } from './types.ts';
import type { MaskMap, Span } from './types.ts';

/** Keys whose value is prose the user wrote or a file contained: run the full stack. */
export const PROSE_KEYS: ReadonlySet<string> = new Set([
  'system',
  'text',
  'content',
  'prompt',
  'tool_result',
  'toolResult',
  'toolIntent',
  // Static tool text: the runtime passes `descriptions: 'skip'` so it is left untouched.
  // The key stays here so a caller that really wants detection can opt in explicitly.
  'description',
  'preview',
  'summary',
  // project context fields (see ProjectPromptContext): memory and details are prose the
  // person wrote, not labels.
  'memoryContent',
  'details',
]);

/** Why a payload was refused. Never carries the offending text — only counts and a path. */
export class MaskingError extends Error {
  readonly code: MaskingFailureCode;
  /** Path of the field that failed, e.g. `messages[2].content[0].text`. */
  readonly field?: string;
  readonly counts: { errors: number; residual: number; tooLarge: number };

  constructor(
    code: MaskingFailureCode,
    fields: string[],
    counts: { errors: number; residual: number; tooLarge: number },
  ) {
    super(`masking refused (${code}): ${fields.slice(0, 3).join(', ') || 'payload'}`);
    this.name = 'MaskingError';
    this.code = code;
    this.field = fields[0];
    this.counts = counts;
  }
}

export type MaskingFailureCode =
  | 'MASKING_FAILED'
  | 'MASKING_RESIDUAL'
  | 'MASKING_TOO_LARGE'
  | 'MASKING_DISABLED';

export interface PayloadMaskOptions extends Omit<MaskPipelineOptions, 'map' | 'salt'> {
  map: MaskMap;
  /** Above this many characters a string is only known-value replaced. Default 200 000. */
  maxProseChars?: number;
  /** How an unknown key is treated: `known` (default, tier 2) or `full` (detection). */
  unknownKeys?: 'known' | 'full';
  /**
   * What happens to a tool `description`. `prose` (default) runs the detectors; `known` only
   * replaces values already in the map, which keeps a description readable when the term list
   * holds a common word; `skip` leaves it exactly as authored. `toolDisplayName` is always
   * skipped — it is derived from the tool's static name.
   */
  descriptions?: 'prose' | 'known' | 'skip';
  /**
   * What to do when a field could not be masked.
   *
   * `refuse` (default) returns `ok: false` and the caller must not send the payload.
   * `redact` replaces the field with `⟦MASK-REFUSED⟧` and reports it — the turn goes on,
   * but the model is told, in-band, that something is missing.
   */
  onFailure?: 'refuse' | 'redact';
}

/** What a refused field is replaced with when `onFailure: 'redact'`. Not a placeholder. */
export const MASK_REFUSED = '⟦MASK-REFUSED⟧';

export interface PayloadMaskReport extends NeutralizeReport {
  /** Field paths that could not be masked, in walk order. */
  failedFields: string[];
  /** Strings that went through the full detector stack. */
  prose: number;
  /** Strings that were only known-value replaced. */
  known: number;
  /** Strings skipped because they are bytes, protocol, or static tool text. */
  skippedFields: number;
  /** Spans the detectors produced in the prose tier. */
  spans: Span[];
  /** Structured values still visible in prose after masking. Expected empty. */
  residual: Span[];
  /** Strings dropped to tier 2 because of `maxProseChars`. */
  tooLarge: number;
  /** Per-string failures, kept as counts; the turn goes on regardless. */
  errors: number;
}

const isString = (value: unknown): value is string => typeof value === 'string';

/**
 * A payload that has been through `maskPayload`, and the only thing an egress path may send.
 *
 * The brand is a module-private symbol, so a literal cannot fake it: `{ payload: x }` is
 * rejected by `unwrapMasked`, and the compiler will not produce the type either. That is
 * what turns "masking is on" from a rule people remember into a check the code performs —
 * a forgotten call site fails loudly instead of leaking quietly.
 */
const MASK_BRAND: unique symbol = Symbol('craft.maskedRequest');

export interface MaskedRequest<T> {
  readonly [MASK_BRAND]: true;
  readonly payload: T;
  readonly map: MaskMap;
  /** Correlates the egress with the audit line for it. */
  readonly requestId: string;
  readonly maskedAt: number;
  /** Spans that were masked, for the audit trail. */
  readonly spans: readonly Span[];
}

/** True only for a value this module minted. */
export function isMaskedRequest(value: unknown): value is MaskedRequest<unknown> {
  return typeof value === 'object' && value !== null && (value as Record<symbol, unknown>)[MASK_BRAND] === true;
}

/**
 * The gate every egress path calls.
 *
 * `required` is the masking switch: when it is on, anything that is not a `MaskedRequest`
 * is refused here rather than sent. The error carries no payload — a refusal must not
 * become a second copy of what it refused.
 */
export function unwrapMasked<T>(value: MaskedRequest<T>, options: { required: boolean }): T;
export function unwrapMasked<T = unknown>(value: unknown, options: { required: boolean }): T;
export function unwrapMasked(value: unknown, options: { required: boolean }): unknown {
  if (isMaskedRequest(value)) return value.payload;
  if (options.required) {
    throw new MaskingError('MASKING_DISABLED', [], { errors: 0, residual: 0, tooLarge: 0 });
  }
  return value;
}

export type MaskPayloadResult<T> =
  | { ok: true; masked: MaskedRequest<T>; report: PayloadMaskReport }
  | { ok: false; failure: MaskingError; report: PayloadMaskReport };

/**
 * Mask every field of `payload` and report what happened.
 *
 * Never rejects because of the payload's contents: an unexpected shape is a count in the
 * report, not an exception in the request path.
 */
export async function maskPayload<T>(
  payload: T,
  options: PayloadMaskOptions,
): Promise<MaskPayloadResult<T>> {
  const {
    map: initialMap,
    maxProseChars = 200_000,
    unknownKeys = 'known',
    descriptions = 'prose',
    onFailure = 'refuse',
    ...pipeline
  } = options;
  const unknownTier: 'prose' | 'known' = unknownKeys === 'full' ? 'prose' : 'known';

  let map = initialMap;
  const report: PayloadMaskReport = {
    ...emptyReport(),
    prose: 0,
    known: 0,
    skippedFields: 0,
    failedFields: [],
    spans: [],
    residual: [],
    tooLarge: 0,
    errors: 0,
  };

  /** A field we could not mask: refused, or replaced with a visible marker. */
  const refuse = (path: string, original: string): string => {
    if (!report.failedFields.includes(path)) report.failedFields.push(path);
    return onFailure === 'redact' ? MASK_REFUSED : original;
  };

  const walk = async (node: unknown, key: string, path: string): Promise<unknown> => {
    throwIfAborted(pipeline.signal);
    if (isString(node)) {
      if (PROTOCOL_SKIP_KEYS.has(key) || BYTE_KEYS.has(key)) {
        report.skippedFields += 1;
        return node;
      }

      // Static tool text is skipped entirely — no detection, no known-value replacement. A
      // description is fixed prose (ours or a provider's docs) that no user file flows into;
      // rewriting a word the term list happens to share only makes the tool harder to use.
      if (key === 'toolDisplayName' || (key === 'description' && descriptions === 'skip')) {
        report.skippedFields += 1;
        return node;
      }

      const tier: 'prose' | 'known' =
        key === 'description' && descriptions === 'known'
          ? 'known'
          : PROSE_KEYS.has(key)
            ? 'prose'
            : unknownTier;
      const where = path || key || 'payload';

      // Too large to inspect is not "done": detection would silently miss everything in
      // the tail. Refuse rather than degrade.
      if (tier === 'prose' && node.length > maxProseChars) {
        report.tooLarge += 1;
        return refuse(where, node);
      }

      try {
        if (tier === 'prose' && node.length > 0) {
          const result = await maskForRequest(node, { ...pipeline, map });
          map = result.map;
          report.prose += 1;
          report.spans.push(...result.spans);
          for (const id of result.added) if (!report.ids.includes(id)) report.ids.push(id);
          // Tier 1 is a superset of tier 2: a value the detectors missed but the map
          // already knows still has to be replaced, or the same entity appears twice.
          const replaced = replaceKnownValues(String(result.masked), map);
          addReport(report, replaced);
          // A structured value that survived masking is the one thing we can prove
          // about our own work, so it is a refusal, not a note.
          if (result.residual.length > 0) {
            report.residual.push(...result.residual);
            return refuse(where, node);
          }
          return replaced.text;
        }

        const replaced = replaceKnownValues(node, map);
        addReport(report, replaced);
        report.known += 1;
        return replaced.text;
      } catch (error) {
        // A cancelled pass is "not done", not a field we failed to mask: it must escape rather
        // than turn into a redaction marker or a refusal count.
        if (isAbortError(error)) throw error;
        report.errors += 1;
        return refuse(where, node);
      }
    }

    if (Array.isArray(node)) {
      const out: unknown[] = [];
      for (let i = 0; i < node.length; i += 1) out.push(await walk(node[i], key, `${path}[${i}]`));
      return out;
    }

    if (node && typeof node === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        out[k] = await walk(v, k, path ? `${path}.${k}` : k);
      }
      return out;
    }

    return node;
  };

  const rebuilt = (await walk(payload, '', '')) as T;
  throwIfAborted(pipeline.signal);

  const counts = { errors: report.errors, residual: report.residual.length, tooLarge: report.tooLarge };
  // `redact` is a decision to keep going with a visible marker, so it returns ok: true and
  // leaves the damage in `failedFields`; `refuse` is a decision not to send at all.
  const credential: MaskedRequest<T> = {
    [MASK_BRAND]: true,
    payload: rebuilt,
    map,
    requestId: `m_${Math.random().toString(36).slice(2, 10)}`,
    maskedAt: Date.now(),
    spans: report.spans,
  };

  if (onFailure === 'redact') return { ok: true, masked: credential, report };
  if (counts.errors > 0) {
    return { ok: false, failure: new MaskingError('MASKING_FAILED', report.failedFields, counts), report };
  }
  if (counts.residual > 0) {
    return { ok: false, failure: new MaskingError('MASKING_RESIDUAL', report.failedFields, counts), report };
  }
  if (counts.tooLarge > 0) {
    return { ok: false, failure: new MaskingError('MASKING_TOO_LARGE', report.failedFields, counts), report };
  }

  return { ok: true, masked: credential, report };
}