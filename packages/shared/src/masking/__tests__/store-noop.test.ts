import { describe, expect, it } from 'bun:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { aesGcmCodec, MaskStore } from '../store.ts';

const bytes = async (dir: string): Promise<Buffer> => readFile(join(dir, 'masking.map'));

describe('saving a map that did not change', () => {
  it('leaves the file alone, and writes when something is new', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'noop-'));
    try {
      const store = await MaskStore.open(dir, aesGcmCodec('k'));
      store.set({ salt: new Uint8Array([1, 2, 3]), entries: new Map([['RT273', { value: '张伟', type: 'PER' }]]) });
      await store.save();
      const first = await bytes(dir);

      // Sealed with a random IV each time: identical bytes can only mean "not written".
      await store.save();
      expect((await bytes(dir)).equals(first)).toBe(true);

      store.set({
        salt: new Uint8Array([1, 2, 3]),
        entries: new Map([
          ['RT273', { value: '张伟', type: 'PER' }],
          ['RP09N', { value: '13800138000', type: 'PHN' }],
        ]),
      });
      await store.save();
      expect((await bytes(dir)).equals(first)).toBe(false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('does not lose a save that adds nothing on a freshly opened map', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'noop-'));
    try {
      const store = await MaskStore.open(dir, aesGcmCodec('k'));
      store.set({ salt: new Uint8Array([9]), entries: new Map() });
      await store.save();
      const before = await bytes(dir);

      // Reopened and committed with the same content as it was read with: nothing to write.
      const reopened = await MaskStore.open(dir, aesGcmCodec('k'));
      await reopened.save();
      expect((await bytes(dir)).equals(before)).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
