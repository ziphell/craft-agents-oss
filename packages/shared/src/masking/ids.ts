/**
 * Placeholder ids are derived from the entity, not counted.
 *
 * A counter would have to stay consistent across parallel tool calls, retries,
 * `rewind`/`fork` and merged sessions. A derived id needs none of that: the same
 * entity gets the same id in any order, any branch, any retry — which is also
 * what makes masking idempotent.
 */
import { createHmac } from 'node:crypto';

import type { EntityType, MaskEntries } from './types.ts';

/**
 * Crockford base32: no I, L, O or U, so a hand-copied id cannot be misread as a
 * digit, and there is no accidental profanity. 32 divides 256 exactly, so
 * `byte & 31` is unbiased.
 */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** 5 characters ≈ 33M ids; 100 entities in a session collide with p ≈ 0.015%. */
export const DEFAULT_ID_LENGTH = 5;
/** A collision extends the id one character at a time, never past this. */
const MAX_ID_LENGTH = 12;

/**
 * `HMAC(salt, type + NUL + value)`.
 *
 * The type is part of the input: the same string used as a person and as an
 * organisation must not share an id, or unmasking would have to guess.
 */
export function deriveId(
  salt: Uint8Array,
  type: EntityType,
  value: string,
  length: number = DEFAULT_ID_LENGTH,
): string {
  const mac = createHmac('sha256', salt)
    .update(type)
    .update('\u0000')
    .update(value, 'utf8')
    .digest();
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += ALPHABET[mac[i % mac.length]! & 31];
  }
  return out;
}

export interface Allocation {
  id: string;
  /** True when an existing id already held this exact value and type. */
  reused: boolean;
  /** How many characters the id had to grow to miss another entity's id. */
  extended: number;
}

/**
 * The id for this entity, reusing the one already assigned to it.
 *
 * On a collision — a different entity already holding this id — the id grows one
 * character and is tried again. Deterministic, so two callers allocating the
 * same entity concurrently still agree.
 */
export function allocateId(
  entries: MaskEntries,
  salt: Uint8Array,
  type: EntityType,
  value: string,
): Allocation {
  for (const [id, entry] of entries) {
    if (entry.value === value && entry.type === type) {
      return { id, reused: true, extended: id.length - DEFAULT_ID_LENGTH };
    }
  }

  for (let length = DEFAULT_ID_LENGTH; length <= MAX_ID_LENGTH; length += 1) {
    const candidate = deriveId(salt, type, value, length);
    const held = entries.get(candidate);
    if (!held || (held.value === value && held.type === type)) {
      return { id: candidate, reused: false, extended: length - DEFAULT_ID_LENGTH };
    }
  }

  // 33M × growing is far past any real document; failing loudly beats a silent
  // collision, which would unmask one person as another.
  throw new Error(`cannot allocate a placeholder id for a ${type} entity: id space exhausted`);
}
