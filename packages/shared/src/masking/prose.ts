/**
 * Where prose ends and inline bytes begin.
 *
 * Base64 does not wander: in a request it lives in named byte fields (`data`, `file_data`,
 * `b64_json`), and the rewrite pass skips those by **key** — see `neutralize.ts`. This
 * module covers the one place bytes can appear inside a *text* field, which is an inline
 * `data:` URL (a markdown image, a tool that returns one).
 *
 * What is deliberately **not** here: guesses based on length or on the first characters of
 * a string. They were a heuristic standing in for "we don't know which field this is", and
 * they were wrong in both directions — a small picture slipped under the length floor, and
 * a long id inside prose would have been mistaken for bytes. Keys are a fact; guesses are
 * not.
 */

/** An inline `data:` URL: `data:image/png;base64,…` up to the next quote or whitespace. */
const DATA_URL = /data:[A-Za-z0-9.+-]+\/[A-Za-z0-9.+-]+;base64,[A-Za-z0-9+/=\r\n]+/g;

export type Range = [start: number, end: number];

/** The intervals an inline data URL occupies; nothing in here may be detected or rewritten. */
export function payloadRanges(text: string): Range[] {
  if (!text.includes('data:')) return [];
  const found: Range[] = [];
  for (const match of text.matchAll(new RegExp(DATA_URL.source, DATA_URL.flags))) {
    const start = match.index ?? 0;
    found.push([start, start + match[0].length]);
  }
  return found;
}

/** The complement: the intervals detection is allowed to look at. */
export function proseRanges(text: string): Range[] {
  if (!text) return [];
  const payload = payloadRanges(text);
  if (payload.length === 0) return [[0, text.length]];

  const prose: Range[] = [];
  let cursor = 0;
  for (const [start, end] of payload) {
    if (start > cursor) prose.push([cursor, start]);
    cursor = Math.max(cursor, end);
  }
  if (cursor < text.length) prose.push([cursor, text.length]);
  return prose;
}

/** True when this whole string is an inline data URL. */
export function isPayload(text: string): boolean {
  if (!text.startsWith('data:')) return false;
  const [range] = payloadRanges(text);
  return range !== undefined && range[0] === 0 && range[1] === text.length;
}
