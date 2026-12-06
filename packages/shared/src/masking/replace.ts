/**
 * Replacing values that are already in the map — the rewrite used when history is
 * brought under masking.
 *
 * Why not detection: detection decides *what* to hide, and running it over an assistant
 * message or a shell command would hide things nobody asked for (a command's argument, a
 * path segment). Here the decision was already made, once, by the layer that masked the
 * original text; this pass only makes the rest of the transcript agree with it.
 *
 * That is what closes three holes that a role-by-role rule leaves open:
 *
 * - an **assistant** message written before masking was on may quote a value in the clear;
 * - a **tool argument** can carry a value the model learned from that plaintext (`grep 张伟 …`),
 *   or one the app itself built, or one restored before dispatch;
 * - a **tool result** echoes names in filenames, paths and error messages.
 *
 * Rules, each because a naive `String.replaceAll` breaks something:
 *
 * - **Longest value first.** With `星云` and `星云科技` both mapped, replacing the short one
 *   first leaves `⟦TRM-…⟧科技`.
 * - **Skip what is already a placeholder.** A value can legitimately appear inside one
 *   (an id is not, but a restored string can contain both forms), and rewriting inside
 *   `⟦…⟧` corrupts the id.
 * - **Short values are skipped.** A one-character value would rewrite prose; `minLength`
 *   keeps the pass honest, and the count of skipped values is reported.
 * - **Idempotent**: running it twice changes nothing, which is what lets the upgrade be
 *   retried after a failed write.
 */
import { placeholderPattern } from './types.ts';
import type { MaskEntries, MaskMap } from './types.ts';

/**
 * Is this string inline bytes rather than prose?
 *
 * Only one shape reaches this function: a `data:` URL inside a text field (a markdown
 * image, a tool returning one). Base64 in a request lives in named fields, and those are
 * skipped by key before the walk ever gets here — so there is no length or charset guess
 * to make, and none is made.
 */
function looksLikePayload(text: string): boolean {
  return text.startsWith('data:');
}

export interface ReplaceOptions {
  /** Values shorter than this are left alone. Default 2 — a single character rewrites prose. */
  minLength?: number;
  /** Stop after this many replacements, so one bad map cannot rewrite a whole file. */
  maxReplacements?: number;
}

export interface ReplaceResult {
  text: string;
  /** How many occurrences were replaced. */
  replacements: number;
  /** Ids whose value was found at least once. */
  ids: string[];
  /** Values skipped for being too short — reported, never silently ignored. */
  skipped: string[];
}

/** Ranges occupied by `⟦TYPE-ID⟧`, which must never be edited from the inside. */
function placeholderRanges(text: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const pattern = placeholderPattern();
  for (let m = pattern.exec(text); m; m = pattern.exec(text)) {
    out.push([m.index, m.index + m[0].length]);
  }
  return out;
}

const overlaps = (start: number, end: number, ranges: Array<[number, number]>): boolean =>
  ranges.some(([a, b]) => start < b && a < end);

interface UsableEntries {
  /** Values long enough to replace, longest first. */
  usable: Array<{ id: string; value: string }>;
  /** Values refused for being too short, reported once. */
  skipped: string[];
}

/**
 * Sorted/filtered entries, derived once per `entries` identity and `minLength`.
 *
 * The map is append-only and every new derivation replaces it with a new `Map`, so a new
 * identity correctly invalidates this cache. Rebuilding the sort for every string leaf was
 * the tier-2 hot path: a payload with hundreds of `toolInput` leaves sorted the whole
 * session map hundreds of times per save.
 */
const usableCache = new WeakMap<MaskEntries, Map<number, UsableEntries>>();

function usableEntries(map: MaskMap, minLength: number): UsableEntries {
  let byLength = usableCache.get(map.entries);
  if (!byLength) {
    byLength = new Map();
    usableCache.set(map.entries, byLength);
  }
  const hit = byLength.get(minLength);
  if (hit) return hit;

  const sorted = [...map.entries.entries()]
    .map(([id, entry]) => ({ id, value: entry.value }))
    .sort((a, b) => b.value.length - a.value.length);
  const skipped: string[] = [];
  const usable = sorted.filter((entry) => {
    if (entry.value.length >= minLength) return true;
    if (!skipped.includes(entry.value)) skipped.push(entry.value);
    return false;
  });

  const built: UsableEntries = { usable, skipped };
  byLength.set(minLength, built);
  return built;
}

/**
 * Replace every known value in `text` with its placeholder.
 *
 * One pass finds all candidates, sorts them by position and length, then rebuilds the
 * string — `replaceAll` per value would re-scan the result and could rewrite a
 * placeholder that a previous replacement had just produced.
 */
export function replaceKnownValues(text: string, map: MaskMap, options: ReplaceOptions = {}): ReplaceResult {
  const minLength = options.minLength ?? 2;
  const maxReplacements = options.maxReplacements ?? 5_000;
  if (!text) return { text, replacements: 0, ids: [], skipped: [] };
  // Never touch a payload: it is not prose, and a match inside it is a coincidence.
  if (looksLikePayload(text)) return { text, replacements: 0, ids: [], skipped: [] };

  const { usable, skipped } = usableEntries(map, minLength);
  if (usable.length === 0) return { text, replacements: 0, ids: [], skipped: [...skipped] };

  const reserved = placeholderRanges(text);
  type Hit = { start: number; end: number; id: string };
  const hits: Hit[] = [];

  for (const entry of usable) {
    let from = 0;
    for (;;) {
      const at = text.indexOf(entry.value, from);
      if (at < 0) break;
      from = at + 1;
      const end = at + entry.value.length;
      if (overlaps(at, end, reserved)) continue;
      hits.push({ start: at, end, id: entry.id });
    }
  }

  if (hits.length === 0) return { text, replacements: 0, ids: [], skipped: [...skipped] };

  // Earlier start first; at the same start the longer hit wins (longest value first above
  // already put it there, this keeps it stable).
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  const kept: Hit[] = [];
  let cursor = -1;
  for (const hit of hits) {
    if (hit.start < cursor) continue;
    kept.push(hit);
    cursor = hit.end;
    if (kept.length >= maxReplacements) break;
  }

  let out = '';
  let at = 0;
  const ids: string[] = [];
  for (const hit of kept) {
    out += text.slice(at, hit.start);
    out += `⟦${map.entries.get(hit.id)!.type}-${hit.id}⟧`;
    at = hit.end;
    if (!ids.includes(hit.id)) ids.push(hit.id);
  }
  out += text.slice(at);

  return { text: out, replacements: kept.length, ids, skipped: [...skipped] };
}

/** Why a rewrite pass found nothing to do — the numbers a migration report needs. */
export interface NeutralizeReport {
  replacements: number;
  ids: string[];
  skipped: string[];
}

export const emptyReport = (): NeutralizeReport => ({ replacements: 0, ids: [], skipped: [] });

export function addReport(into: NeutralizeReport, from: ReplaceResult): void {
  into.replacements += from.replacements;
  for (const id of from.ids) if (!into.ids.includes(id)) into.ids.push(id);
  for (const value of from.skipped) if (!into.skipped.includes(value)) into.skipped.push(value);
}
