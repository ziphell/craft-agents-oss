/**
 * `maskText` and `unmaskText` — the two pure functions everything else calls.
 *
 * Both are total: they never throw on odd input, they never silently drop a
 * span, and they report what they could not handle instead of guessing.
 */
import { allocateId, rememberId } from './ids.ts';
import {
  placeholder,
  placeholderPattern,
  type MaskEntry,
  type MaskMap,
  type Span,
} from './types.ts';

export interface MaskResult {
  text: string;
  map: MaskMap;
  /** Ids this call added. Empty means the text was already fully masked. */
  added: string[];
}

export interface UnmaskResult {
  text: string;
  /** Placeholders with no entry — the model invented or mangled them. Left as-is. */
  unknown: string[];
  /** Placeholders whose type disagrees with the entry. Restored, and reported. */
  typeMismatch: string[];
}

function placeholderRanges(text: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const pattern = placeholderPattern();
  for (let m = pattern.exec(text); m; m = pattern.exec(text)) {
    out.push([m.index, m.index + m[0].length]);
  }
  return out;
}

const overlaps = (a: [number, number], b: [number, number]): boolean =>
  a[0] < b[1] && b[0] < a[1];

/**
 * Replace every span with its placeholder.
 *
 * Order is document order, and ids come from the map, so a second call over
 * already-masked text returns it byte for byte — the property that keeps the
 * prompt prefix stable across turns.
 */
export function maskText(text: string, map: MaskMap, spans: readonly Span[]): MaskResult {
  const existing = placeholderRanges(text);
  // Copy-on-write: already-masked text (the common case when a transcript is re-saved)
  // adds nothing, so it must not duplicate the session map on every string. The map is
  // append-only, which is what lets `allocateId` memoise its reverse index per identity.
  let entries: Map<string, MaskEntry> | undefined;
  const added: string[] = [];

  const usable = spans
    .filter((s) => Number.isFinite(s.start) && Number.isFinite(s.end))
    .filter((s) => s.start >= 0 && s.end > s.start && s.end <= text.length)
    // A span that touches a placeholder is that placeholder, already masked.
    .filter((s) => !existing.some((r) => overlaps([s.start, s.end], r)))
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const kept: Span[] = [];
  let cursor = 0;
  for (const span of usable) {
    // Overlapping spans would double-replace; the earlier start (and longer end)
    // wins, which is what a BIOES decoder is expected to produce anyway.
    if (span.start < cursor) continue;
    kept.push(span);
    cursor = span.end;
  }

  let out = '';
  let at = 0;
  for (const span of kept) {
    const value = text.slice(span.start, span.end);
    const { id, reused } = allocateId(entries ?? map.entries, map.salt, span.type, value);
    if (!reused) {
      if (!entries) entries = new Map(map.entries);
      const entry = { value, type: span.type } as const;
      entries.set(id, entry);
      rememberId(entries, id, entry);
      added.push(id);
    }
    out += text.slice(at, span.start) + placeholder(span.type, id);
    at = span.end;
  }
  out += text.slice(at);

  return { text: out, map: { salt: map.salt, entries: entries ?? map.entries }, added };
}

/**
 * Put the real values back.
 *
 * The lookup is by id alone: a model that rewrites `PER-7QX2` to `ORG-7QX2` still
 * gets the right value back, and the mismatch is reported rather than hidden.
 */
export function unmaskText(text: string, map: MaskMap): UnmaskResult {
  const unknown = new Set<string>();
  const typeMismatch = new Set<string>();

  const pattern = placeholderPattern();
  const out = text.replace(pattern, (whole, type: string, id: string) => {
    const entry = map.entries.get(id);
    if (!entry) {
      unknown.add(whole);
      return whole;
    }
    if (entry.type !== type) typeMismatch.add(whole);
    return entry.value;
  });

  return { text: out, unknown: [...unknown], typeMismatch: [...typeMismatch] };
}

/** True when the string already carries a placeholder — used to skip re-masking. */
export function containsPlaceholder(text: string): boolean {
  return placeholderPattern().test(text);
}
