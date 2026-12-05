import { describe, expect, it } from 'bun:test';
import { existsSync, statSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { aesGcmCodec, MaskStore } from '../store.ts';

describe('a map nobody can open', () => {
  it('throws instead of starting an empty one', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'map-'));
    try {
      await writeFile(join(dir, 'masking.map'), Buffer.from('not a sealed map'));
      // An empty map here would silently turn every past placeholder into an unknown.
      await expect(MaskStore.open(dir, aesGcmCodec('some-key'))).rejects.toThrow();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('round-trips a map with the key it was sealed with', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'map-'));
    try {
      const store = await MaskStore.open(dir, aesGcmCodec('a-key'));
      store.set({ salt: new Uint8Array([1, 2, 3]), entries: new Map([['RT273', { value: '张伟', type: 'PER' }]]) });
      await store.save();
      // Windows does not honour Unix mode bits; on posix the map must not be world-readable.
      if (process.platform !== 'win32') {
        expect(statSync(join(dir, 'masking.map')).mode & 0o077).toBe(0);
      }
      const reopened = await MaskStore.open(dir, aesGcmCodec('a-key'));
      expect(reopened.map.entries.get('RT273')?.value).toBe('张伟');
      await expect(MaskStore.open(dir, aesGcmCodec('another-key'))).rejects.toThrow();
      expect(existsSync(join(dir, 'masking.map'))).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
