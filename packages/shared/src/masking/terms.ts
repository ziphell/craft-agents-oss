/**
 * The detector for terms a user added by hand.
 *
 * Regex owns structured identifiers, a model owns names and organisations — neither
 * can see the thing the user actually cares about: their client's name, an internal
 * system, a project code. That list is theirs, and this detector is how it is applied.
 *
 * The rules exist because a term list is a blunt instrument:
 *
 * - **Latin terms need a word boundary.** Without one, `Ark` hides inside `Arkanoid`
 *   and every trace of the larger word disappears from the text.
 * - **NFKC + case folding**, so a term typed one way matches a document typed another
 *   (`１３８００１３８０００`, `İstanbul`). Matching is done on a normalized copy, but
 *   the offsets returned point into the *original* string, which is the only thing a
 *   caller can slice.
 * - **A minimum length**, because a one-character CJK term masks every sentence that
 *   happens to contain that character. Refusing is better than obeying.
 * - **Longest match wins among the terms themselves**: with `星云` and `星云科技` both
 *   listed, the longer one is the entity; masking the shorter one first would leave a
 *   placeholder in the middle of a company name.
 */
import type { SyncDetector } from './detect.ts';
import type { EntityType, Span } from './types.ts';

export interface TermDetectorOptions {
  /** A CJK term shorter than this is ignored. Default 2. */
  minCjk?: number;
  /** A latin term shorter than this is ignored. Default 3. */
  minLatin?: number;
  /** Placeholder type reported for a term. Default `TRM`. */
  type?: EntityType;
}

const CJK = /[\u2e80-\u9fff\u3040-\u30ff\uac00-\ud7af]/;
const ALNUM = /[A-Za-z0-9]/;

/**
 * A normalized copy of the text plus the index each normalized character came from.
 *
 * NFKC is not length preserving (`ｶﾞ` folds to `ガ`), so the map is what keeps offsets
 * honest; without it a match after a half-width sequence would be reported a character
 * or two to the left of where the caller would mask.
 */
function normalizeWithMap(text: string): { normalized: string; origin: number[] } {
  const chars: string[] = [];
  const origin: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const folded = text[i]!.normalize('NFKC').toLowerCase();
    for (const ch of folded) {
      chars.push(ch);
      origin.push(i);
    }
  }
  return { normalized: chars.join(''), origin };
}

const foldTerm = (term: string): string => term.normalize('NFKC').toLowerCase();

/** A term the user typed that is too short to be safe, kept so a caller can report it. */
export interface RejectedTerm {
  term: string;
  reason: 'too-short' | 'empty';
}

export interface TermDetector extends SyncDetector {
  /** The terms that will actually be applied, after folding and de-duplication. */
  readonly terms: readonly string[];
  /** Terms dropped for being too short — a settings panel should show these. */
  readonly rejected: readonly RejectedTerm[];
}

/**
 * Build the detector once and reuse it: the normalized copy is per-text, but the term
 * preparation is per-list and a request can be scanned many times.
 */
export function termsDetector(terms: readonly string[], options: TermDetectorOptions = {}): TermDetector {
  const minCjk = options.minCjk ?? 2;
  const minLatin = options.minLatin ?? 3;
  const type = options.type ?? 'TRM';

  const rejected: RejectedTerm[] = [];
  const prepared: Array<{ needle: string; latin: boolean }> = [];
  const seen = new Set<string>();

  for (const raw of terms) {
    const trimmed = raw.trim();
    if (!trimmed) {
      rejected.push({ term: raw, reason: 'empty' });
      continue;
    }
    const needle = foldTerm(trimmed);
    if (seen.has(needle)) continue;
    seen.add(needle);

    const latin = !CJK.test(trimmed);
    const floor = latin ? minLatin : minCjk;
    if (trimmed.length < floor) {
      rejected.push({ term: raw, reason: 'too-short' });
      continue;
    }
    prepared.push({ needle, latin });
  }

  // Longest first, so `星云科技` claims its range before `星云` can.
  prepared.sort((a, b) => b.needle.length - a.needle.length);

  return {
    terms: prepared.map((p) => p.needle),
    rejected,
    detect(text: string): Span[] {
      if (prepared.length === 0 || !text) return [];
      const { normalized, origin } = normalizeWithMap(text);
      const spans: Span[] = [];

      for (const { needle, latin } of prepared) {
        let from = 0;
        for (;;) {
          const at = normalized.indexOf(needle, from);
          if (at < 0) break;
          from = at + 1;

          const start = origin[at]!;
          const end = origin[at + needle.length - 1]! + 1;
          if (end - start < (latin ? minLatin : minCjk)) continue;

          if (latin) {
            const before = text[start - 1] ?? '';
            const after = text[end] ?? '';
            if (ALNUM.test(before) || ALNUM.test(after)) continue;
          }
          spans.push({ start, end, type, score: 1 });
        }
      }

      // Overlaps between terms: keep the longest at each position, drop the rest.
      spans.sort((a, b) => a.start - b.start || b.end - a.end);
      const out: Span[] = [];
      for (const span of spans) {
        const last = out[out.length - 1];
        if (last && span.start < last.end) continue;
        out.push(span);
      }
      return out;
    },
  };
}
