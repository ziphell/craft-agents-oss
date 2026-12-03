/**
 * Regexes the user wrote.
 *
 * A shipped `DOC` layer was the wrong shape: `合同编号` means one thing in one company and
 * something else in the next, and a rule broad enough to cover both is exactly the rule
 * that eats a paragraph. What the user can express themselves is both narrower and more
 * honest — and a pattern they added is a pattern they can read.
 *
 * The rules exist so a bad pattern fails loudly instead of quietly:
 *
 * - **Compiled once**, and a pattern that does not compile is reported with its reason
 *   rather than dropped in silence.
 * - **One capture group means "mask the group"** (`(合同编号\s*[:：]?\s*)([A-Z0-9-]+)` →
 *   group 2), so the label can stay readable. No group means the whole match.
 * - **`g` (and the index flag) are ours, not the caller's**: a pattern without `g` would
 *   otherwise report a single match per document.
 * - **Zero-length and over-long matches are skipped.** A pattern like `\b` matches
 *   nothing and would otherwise produce thousands of empty spans; one that runs to a
 *   thousand characters is a pattern bug, and masking it is worse than not.
 */
import type { SyncDetector } from './detect.ts';
import type { EntityType, Span } from './types.ts';

export interface CustomPattern {
  /** Regex source, without delimiters (`合同编号\\s*[:：]?\\s*([A-Z0-9-]+)`). */
  pattern: string;
  /** `i` is the one flag that changes meaning; `g` and `d` are added by this module. */
  flags?: string;
  /** Placeholder type. Default `TRM`. */
  type?: EntityType;
  /** Shown in the settings list and in the report, never sent anywhere. */
  label?: string;
}

export interface RejectedPattern {
  pattern: string;
  reason: 'invalid' | 'empty';
  message?: string;
}

export interface PatternDetector extends SyncDetector {
  readonly patterns: readonly CustomPattern[];
  readonly rejected: readonly RejectedPattern[];
}

/** A match longer than this is a pattern bug, not an entity. */
const MAX_MATCH = 500;

const parseType = (value: EntityType | undefined): EntityType => value ?? 'TRM';

export function patternDetector(specs: readonly CustomPattern[]): PatternDetector {
  const compiled: Array<{ spec: CustomPattern; re: RegExp; type: EntityType }> = [];
  const rejected: RejectedPattern[] = [];

  for (const spec of specs) {
    const source = spec.pattern?.trim();
    if (!source) {
      rejected.push({ pattern: spec.pattern ?? '', reason: 'empty' });
      continue;
    }
    const flags = `${(spec.flags ?? '').replace(/[gd]/g, '')}gd`;
    try {
      compiled.push({ spec, re: new RegExp(source, flags), type: parseType(spec.type) });
    } catch (error) {
      rejected.push({ pattern: source, reason: 'invalid', message: (error as Error).message });
    }
  }

  return {
    patterns: compiled.map((c) => c.spec),
    rejected,
    detect(text: string): Span[] {
      if (compiled.length === 0 || !text) return [];
      const out: Span[] = [];
      for (const { re, type } of compiled) {
        for (const match of text.matchAll(re)) {
          const at = match.index ?? 0;
          const group = match.length > 1 ? match.indices?.[1] : undefined;
          const start = group ? group[0] : at;
          const end = group ? group[1] : at + match[0].length;
          if (end <= start || end - start > MAX_MATCH) continue;
          if (end > text.length) continue;
          out.push({ start, end, type, score: 1 });
        }
      }

      // Two user patterns can match the same place; the longer one is the entity.
      out.sort((a, b) => a.start - b.start || b.end - a.end);
      const kept: Span[] = [];
      for (const span of out) {
        const last = kept[kept.length - 1];
        if (last && span.start < last.end) continue;
        kept.push(span);
      }
      return kept;
    },
  };
}
