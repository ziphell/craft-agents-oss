/**
 * One call that turns text into the thing the model is allowed to see.
 *
 * The pieces already exist and each is tested; what was missing is the order they run
 * in and the two numbers a caller needs to trust the result:
 *
 *   1. layers, in priority order: `regex` → `terms` → `ner` (see `compose.ts`);
 *   2. `maskText` over the accepted spans, with the session's map so an id is stable;
 *   3. **a residual scan of the output** — the masked text is run through the
 *      deterministic detector again, and any structured value still visible is
 *      reported. That number is the difference between "we masked it" and "we think we
 *      masked it": a phone number left in the text reads normally and nobody notices.
 *
 * `residual` only covers the regex layer by construction. Names and organisations have
 * no second check — that is what a human reading the trace is for.
 */
import { detectWithLayers, type DetectorLayer, type DroppedSpan, type MergedSpan } from './compose.ts';
import { regexDetector, type Detector } from './detect.ts';
import { throwIfAborted } from './abort.ts';
import { maskText } from './mask.ts';
import { proseRanges } from './prose.ts';
import { termsDetector, type RejectedTerm } from './terms.ts';
import type { MaskMap, Span } from './types.ts';
import { MASKABLE_ENTITY_TYPES, type MaskableEntityType } from './types.ts';

export interface MaskPipelineOptions {
  /** The session's map. Omitted means a fresh one is created from `salt`. */
  map?: MaskMap;
  /** Required when `map` is omitted; the same salt keeps ids stable across restarts. */
  salt?: Uint8Array;
  /** Terms the user added by hand. */
  terms?: readonly string[];
  /** Per-type switches. A disabled type is sent as typed and never counts as a residual. */
  types?: Partial<Record<MaskableEntityType, boolean>>;
  /** Model layer (names, organisations, addresses). Usually `createOnnxDetector`. */
  ner?: Detector;
  /** Replaces the default `[regex, terms, ner]` composition entirely. */
  detectors?: readonly DetectorLayer[];
  /** Stops long detection between chunks; rejects with an `AbortError`. */
  signal?: AbortSignal;
}

export interface MaskPipelineResult {
  /** The text to send. */
  masked: string;
  map: MaskMap;
  /** Spans that were masked, in document order. */
  spans: Span[];
  /** Spans a lower-priority layer found but could not use. */
  dropped: DroppedSpan[];
  /** Spans widened to their union because one contained the other. */
  merged: MergedSpan[];
  /** Structured values still readable in the masked text. Expected 0. */
  residual: Span[];
  /** Terms the list refused for being too short — a settings panel should show these. */
  rejectedTerms: RejectedTerm[];
  /** Ids added by this call; empty means the text was already fully masked. */
  added: string[];
}

/** The default composition, in the order that decides who wins a partial overlap. */
export function defaultLayers(
  options: Pick<MaskPipelineOptions, 'terms' | 'ner'>,
): DetectorLayer[] {
  const layers: DetectorLayer[] = [{ name: 'regex', detector: regexDetector }];
  if (options.terms && options.terms.length > 0) {
    layers.push({ name: 'terms', detector: termsDetector(options.terms) });
  }
  if (options.ner) layers.push({ name: 'ner', detector: options.ner });
  return layers;
}

/**
 * Mask `text` and report both what was masked and what could not be.
 *
 * Total: it never throws on odd input (a detector that fails is a caller's problem and
 * surfaces there), and it always returns the masked text — a missing `residual` is a
 * report, not a reason to send plaintext.
 */
export async function maskForRequest(
  text: string,
  options: MaskPipelineOptions = {},
): Promise<MaskPipelineResult> {
  const map: MaskMap = options.map ?? { salt: options.salt ?? new Uint8Array(32), entries: new Map() };
  const detectOptions = options.signal ? { signal: options.signal } : undefined;

  // Built once: the rejected terms belong to the list, not to a text, and rebuilding the
  // detector (which re-normalises every term) for every string was pure duplication.
  const termList = options.terms ? termsDetector(options.terms) : undefined;
  const rejectedTerms = termList ? [...termList.rejected] : [];

  const layers =
    options.detectors ??
    [
      { name: 'regex', detector: regexDetector },
      ...(termList ? [{ name: 'terms', detector: termList }] : []),
      ...(options.ner ? [{ name: 'ner', detector: options.ner }] : []),
    ];

  // Detection runs on prose intervals only: a picture's base64 contains runs that look
  // like an id card to the regex layer, and masking one corrupts the image.
  const spans: Span[] = [];
  const dropped: DroppedSpan[] = [];
  const merged: MergedSpan[] = [];
  for (const [start, end] of proseRanges(text)) {
    throwIfAborted(options.signal);
    const layerResult = await detectWithLayers(text.slice(start, end), layers, detectOptions);
    spans.push(...layerResult.spans.map((s) => ({ ...s, start: s.start + start, end: s.end + start })));
    dropped.push(...layerResult.dropped.map((d) => ({ ...d, span: { ...d.span, start: d.span.start + start, end: d.span.end + start } })));
    merged.push(
      ...layerResult.merged.map((m) => ({
        ...m,
        span: { ...m.span, start: m.span.start + start, end: m.span.end + start },
        with: { ...m.with, start: m.with.start + start, end: m.with.end + start },
        result: { ...m.result, start: m.result.start + start, end: m.result.end + start },
      })),
    );
  }
  spans.sort((a, b) => a.start - b.start);

  // A type the person switched off is sent as typed; custom terms (TRM) have their own
  // per-row switches, so they are never filtered here.
  const allowed = new Set(
    MASKABLE_ENTITY_TYPES.filter((type) => options.types?.[type] !== false),
  );
  const maskedSpans = spans.filter(
    (span) => span.type === 'TRM' || allowed.has(span.type as MaskableEntityType),
  );

  const maskResult = maskText(text, map, maskedSpans);

  // Second pass over the output: what the deterministic layer can still read in the prose.
  // A disabled type is not a residual — the person asked for it to stay readable.
  const residual: Span[] = [];
  for (const [start, end] of proseRanges(maskResult.text)) {
    throwIfAborted(options.signal);
    for (const span of regexDetector.detect(maskResult.text.slice(start, end))) {
      if (!allowed.has(span.type as MaskableEntityType)) continue;
      residual.push({ ...span, start: span.start + start, end: span.end + start });
    }
  }

  return {
    masked: maskResult.text,
    map: maskResult.map,
    spans: maskedSpans,
    dropped,
    merged,
    residual,
    rejectedTerms,
    added: maskResult.added,
  };
}

/** A quick "would this leak" answer without building a map or masking anything. */
export async function inspectForLeaks(
  text: string,
  options: Pick<MaskPipelineOptions, 'terms' | 'types' | 'ner'> = {},
): Promise<{ spans: Span[]; dropped: DroppedSpan[]; merged: MergedSpan[]; residual: Span[] }> {
  const result = await maskForRequest(text, { ...options, salt: new Uint8Array(32) });
  return { spans: result.spans, dropped: result.dropped, merged: result.merged, residual: result.residual };
}
