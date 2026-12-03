import { describe, expect, it } from 'bun:test';

import { allocateId, deriveId, DEFAULT_ID_LENGTH } from '../ids.ts';
import type { EntityType, MaskEntry } from '../types.ts';

const salt = new Uint8Array(32).fill(7);
const entries = (pairs: Array<[string, string, EntityType]>): Map<string, MaskEntry> =>
  new Map(pairs.map(([id, value, type]) => [id, { value, type }]));

describe('deriveId', () => {
  it('is stable for the same entity and salt', () => {
    expect(deriveId(salt, 'PER', '周敏')).toBe(deriveId(salt, 'PER', '周敏'));
  });

  it('separates the same string under different types', () => {
    expect(deriveId(salt, 'PER', '周敏')).not.toBe(deriveId(salt, 'ORG', '周敏'));
  });

  it('changes with the salt, which is what stops cross-session joining', () => {
    const other = new Uint8Array(32).fill(9);
    expect(deriveId(salt, 'PER', '周敏')).not.toBe(deriveId(other, 'PER', '周敏'));
  });

  it('produces the requested length from the Crockford alphabet', () => {
    const id = deriveId(salt, 'PER', '周敏', 7);
    expect(id).toHaveLength(7);
    expect(id).toMatch(/^[0-9A-HJKMNP-TV-Z]+$/);
  });
});

describe('allocateId', () => {
  it('reuses the id already held for this entity', () => {
    const id = deriveId(salt, 'PER', '周敏');
    const result = allocateId(entries([[id, '周敏', 'PER']]), salt, 'PER', '周敏');
    expect(result).toEqual({ id, reused: true, extended: 0 });
  });

  it('does not reuse an id held by a different entity', () => {
    const taken = deriveId(salt, 'PER', '周敏');
    const result = allocateId(entries([[taken, '李四', 'PER']]), salt, 'PER', '周敏');
    expect(result.id).not.toBe(taken);
    expect(result.reused).toBe(false);
  });

  it('extends deterministically on a collision, and keeps extending on the next call', () => {
    // Force a collision by occupying the 5-character id this entity will derive.
    const five = deriveId(salt, 'PER', '周敏', DEFAULT_ID_LENGTH);
    const occupied = entries([[five, '别人', 'PER']]);

    const first = allocateId(occupied, salt, 'PER', '周敏');
    expect(first.id).toHaveLength(DEFAULT_ID_LENGTH + 1);
    expect(first.id).not.toBe(five);
    expect(first.extended).toBe(1);

    // A second caller arriving at the collided state must reach the same id,
    // or two concurrent tool calls would disagree about the same person.
    const second = allocateId(occupied, salt, 'PER', '周敏');
    expect(second.id).toBe(first.id);

    // And once assigned, it is reused rather than grown again.
    const after = allocateId(entries([[five, '别人', 'PER'], [first.id, '周敏', 'PER']]), salt, 'PER', '周敏');
    expect(after).toEqual({ id: first.id, reused: true, extended: 1 });
  });
});
