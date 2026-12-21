/**
 * Composing detectors: which layer wins when two of them claim the same characters.
 *
 * `detectAll` only drops exact duplicates, which is not enough once a model is in the
 * stack — a NER span rarely lines up with a regex one, it overlaps half of it. Masking
 * half a phone number is worse than masking none: the text looks handled.
 *
 * The order the caller passes is the priority, and it encodes a judgement:
 *
 *   1. `regex` — a phone number is a phone number; deterministic and auditable.
 *   2. `terms` — the user said this word must be hidden. Explicit intent beats a guess.
 *   3. `ner` — names, organisations, addresses. Valuable, and the one layer that is
 *      sometimes wrong, so it never overrules the two above.
 *
 * Two different collisions, two different answers:
 *
 * - **One inside the other → the union wins**, whoever found it. Real text produces this
 *   constantly: a user term (`星云科技`) inside a model organisation (`北京星云科技有限
 *   公司`), a district inside a full address. Applying priority here would keep the
 *   inner span and drop the outer one — masking the middle of a company name and
 *   printing the rest, which is a leak wearing the shape of a fix.
 * - **Partial overlap → priority decides and the loser is dropped whole**; a clipped
 *   name would be masked as a fragment and still readable beside its placeholder.
 *
 * `detectWithLayers` reports what was dropped, what was merged and by whom, so a
 * settings page can answer "why wasn't this masked" without guessing.
 */
import type { DetectOptions, Detector } from './detect.ts';
import type { Span } from './types.ts';
import { throwIfAborted } from './abort.ts';

export interface DetectorLayer {
  /** Name used in the report and in the audit trail. */
  name: string;
  detector: Detector;
}

export interface DroppedSpan {
  span: Span;
  /** The layer that was dropped. */
  by: string;
  /** The layer whose accepted span it collided with. */
  winner: string;
}

/** Two spans that overlapped and were replaced by the union of both. */
export interface MergedSpan {
  span: Span;
  by: string;
  with: Span;
  result: Span;
}

export interface LayerResult {
  spans: Span[];
  dropped: DroppedSpan[];
  merged: MergedSpan[];
}

const overlaps = (a: Span, b: Span): boolean => a.start < b.end && b.start < a.end;
const contains = (outer: Span, inner: Span): boolean => outer.start <= inner.start && outer.end >= inner.end;

/**
 * The union of two overlapping spans.
 *
 * The range widens for safety; the *type* comes from the earlier (higher-priority)
 * layer, because priority is a statement about which reading to trust — a phone number
 * mislabelled `ORG` because a model found it with a stray leading space is a worse
 * outcome than a slightly wider box.
 */
const union = (earlier: Span, later: Span): Span => {
  const a = earlier.start <= later.start ? earlier : later;
  const b = a === earlier ? later : earlier;
  const score = a.score !== undefined || b.score !== undefined ? Math.min(a.score ?? 1, b.score ?? 1) : undefined;
  return {
    start: Math.min(a.start, b.start),
    end: Math.max(a.end, b.end),
    type: earlier.type,
    ...(score !== undefined ? { score } : {}),
  };
};

/**
 * Run every layer in order and resolve overlaps by priority.
 *
 * Layers may be sync or async; they are awaited uniformly, so a regex layer costs one
 * microtask and a model layer costs whatever it costs.
 */
export async function detectWithLayers(
  text: string,
  layers: readonly DetectorLayer[],
  options?: DetectOptions,
): Promise<LayerResult> {
  const accepted: Array<{ span: Span; layer: string }> = [];
  const dropped: DroppedSpan[] = [];
  const merged: MergedSpan[] = [];

  for (const layer of layers) {
    throwIfAborted(options?.signal);
    const found = await layer.detector.detect(text, options);
    for (const raw of found) {
      if (raw.start < 0 || raw.end > text.length || raw.end <= raw.start) continue;
      let span = raw;
      // Absorb anything that contains it or is contained by it, repeatedly: a union can
      // reach a span that neither of the two originals touched.
      let absorbed = true;
      while (absorbed) {
        absorbed = false;
        const at = accepted.findIndex(
          (a) => overlaps(a.span, span) && (contains(a.span, span) || contains(span, a.span)),
        );
        if (at < 0) break;
        const other = accepted[at]!;
        // `accepted` only ever holds earlier layers, so `other` is the higher-priority one.
        const bigger = union(other.span, span);
        merged.push({ span, by: layer.name, with: other.span, result: bigger });
        accepted.splice(at, 1);
        span = bigger;
        absorbed = true;
      }

      const clash = accepted.find((a) => overlaps(a.span, span));
      if (clash) {
        dropped.push({ span, by: layer.name, winner: clash.layer });
        continue;
      }
      accepted.push({ span, layer: layer.name });
    }
  }

  accepted.sort((a, b) => a.span.start - b.span.start);
  return { spans: accepted.map((a) => a.span), dropped, merged };
}

/** The same thing as a plain `Detector`, for callers that only want spans. */
export function composeDetectors(layers: readonly DetectorLayer[]): Detector {
  return {
    async detect(text: string, options?: DetectOptions): Promise<Span[]> {
      return (await detectWithLayers(text, layers, options)).spans;
    },
  };
}

/** Most common call: one layered detector over a chunked text, for long documents. */
export { detectChunked } from './detect.ts';
