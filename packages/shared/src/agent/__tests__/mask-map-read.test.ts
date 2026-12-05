import { describe, expect, it } from 'bun:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir as osTmp } from 'node:os';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { MaskStore } from '../../masking/store.ts';
import { maskingCodec } from '../../masking/codec.ts';

// The key lives in the config directory; point it at a temp one so the test owns its key.
process.env.CRAFT_CONFIG_DIR = await mkdtemp(join(osTmp(), 'mapread-config-'));
const { readSessionMaskMap } = await import('../masking-hook.ts');

describe('readSessionMaskMap', () => {
  it('says "none" when nothing was ever masked', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mapread-'));
    try {
      expect((await readSessionMaskMap(dir)).state).toBe('none');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('says "ok" and returns the map', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mapread-'));
    try {
      const store = await MaskStore.open(dir, maskingCodec());
      store.set({ salt: new Uint8Array([1]), entries: new Map([['RT273', { value: '张伟', type: 'PER' }]]) });
      await store.save();
      const read = await readSessionMaskMap(dir);
      expect(read.state).toBe('ok');
      if (read.state === 'ok') expect(read.map.entries.get('RT273')?.value).toBe('张伟');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('says "unreadable" for a map it cannot open, and does not remember the failure', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mapread-'));
    try {
      await writeFile(join(dir, 'masking.map'), Buffer.from('rot'));
      const first = await readSessionMaskMap(dir);
      expect(first.state).toBe('unreadable');

      // A repaired file must be picked up without a restart: the failure is not a result.
      await rm(join(dir, 'masking.map'), { force: true });
      const store = await MaskStore.open(dir, maskingCodec());
      store.set({ salt: new Uint8Array([2]), entries: new Map() });
      await store.save();
      const second = await readSessionMaskMap(dir);
      expect(second.state).not.toBe('unreadable');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
