/**
 * Vocabulary for request-side masking.
 *
 * See docs/design/pii-masking-design.md. The short version: the app keeps
 * plaintext, the model only ever sees placeholders, and tool arguments are
 * restored for execution alone.
 */

/** The classes a placeholder can announce. Four letters would not fit the token budget. */
/**
 * `TRM` is a term the user added by hand (a client name, a project code): not a PII
 * class, but it belongs to the same placeholder grammar and the same masking path.
 * Three letters, so `PLACEHOLDER_SOURCE` covers it without a change.
 */
export type EntityType = 'PER' | 'ORG' | 'ADR' | 'PHN' | 'EML' | 'IDN' | 'BNK' | 'PWD' | 'TRM';

/**
 * Types a person can switch off individually.
 *
 * `TRM` is deliberately absent: custom terms have their own per-row switches, and a second
 * switch for the same list would only give two ways to say the same thing.
 */
export const MASKABLE_ENTITY_TYPES = ['PER', 'ORG', 'ADR', 'PHN', 'EML', 'IDN', 'BNK', 'PWD'] as const;

export type MaskableEntityType = (typeof MASKABLE_ENTITY_TYPES)[number];

/** One detected entity. `start`/`end` are character offsets into the scanned text. */
export interface Span {
  start: number;
  end: number;
  type: EntityType;
  /** Detector confidence, when the detector has one. Regex matches are 1. */
  score?: number;
}

export interface MaskEntry {
  readonly value: string;
  readonly type: EntityType;
}

/** `placeholder → what it stood for`. Append-only for the life of a session. */
export type MaskEntries = ReadonlyMap<string, MaskEntry>;

export interface MaskMap {
  /**
   * Per session. The same person in two sessions gets different ids, so a
   * provider cannot join a name across documents; within one session the id
   * never changes, so masked text is stable enough to cache.
   */
  readonly salt: Uint8Array;
  readonly entries: MaskEntries;
}

/**
 * A placeholder is `⟦PER-7QX2M⟧`: brackets that are rare in prose, a type, and a
 * content-derived id. No `"`, no `\`, no control characters — which is what makes
 * it safe to drop into a JSON string value without escaping.
 */
// `{4,}` not `{5,}`: ids are 5 characters, but a parser that only accepts one
// length would fail to restore a session written under a different setting.
export const PLACEHOLDER_SOURCE = '⟦([A-Z]{3})-([0-9A-Z]{4,})⟧';

/** A fresh regex each call: a shared `g` regex carries `lastIndex` between uses. */
export function placeholderPattern(): RegExp {
  return new RegExp(PLACEHOLDER_SOURCE, 'g');
}

export function placeholder(type: EntityType, id: string): string {
  return `⟦${type}-${id}⟧`;
}

/**
 * Keys whose string values are protocol, not content.
 *
 * `walkStrings` skips these when masking a request envelope. It must NOT skip
 * them inside a tool payload: there, `name` is just a field, and masking it is
 * the point.
 */
export const PROTOCOL_SKIP_KEYS: ReadonlySet<string> = new Set([
  'type',
  'role',
  'model',
  'id',
  'tool_use_id',
  'tool_useId',
  'media_type',
  'stop_reason',
  'stop_sequence',
  'thinking',
  'signature',
]);
