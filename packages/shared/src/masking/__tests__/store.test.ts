import { afterEach, describe, expect, it } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { maskText, unmaskText } from '../mask.ts';
import { aesGcmCodec, MASK_MAP_FILENAME, MaskStore } from '../store.ts';
import type { Span } from '../types.ts';

const dirs: string[] = [];
const tmp = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'mask-store-'));
  dirs.push(dir);
  return dir;
};

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

const span = (text: string, value: string): Span => {
  const start = text.indexOf(value);
  return { start, end: start + value.length, type: 'PER', score: 1 };
};

describe('MaskStore', () => {
  it('reopens with the same ids, so yesterday’s placeholders still resolve', async () => {
    const dir = tmp();
    const codec = aesGcmCodec('test-secret');

    const first = await MaskStore.open(dir, codec);
    const masked = maskText('周敏同意', first.map, [span('周敏同意', '周敏')]);
    first.set(masked.map);
    await first.save();

    const reopened = await MaskStore.open(dir, codec);
    expect([...reopened.map.entries]).toEqual([...masked.map.entries]);
    expect(unmaskText(masked.text, reopened.map).text).toBe('周敏同意');
  });

  it('keeps the salt, so a reopened session derives the same ids for new entities', async () => {
    const dir = tmp();
    const codec = aesGcmCodec('test-secret');

    const first = await MaskStore.open(dir, codec);
    const salt = first.map.salt;
    await first.save();

    const reopened = await MaskStore.open(dir, codec);
    expect(Buffer.from(reopened.map.salt).toString('hex')).toBe(Buffer.from(salt).toString('hex'));
  });

  it('refuses a different secret instead of returning an empty map', async () => {
    const dir = tmp();
    const first = await MaskStore.open(dir, aesGcmCodec('secret-a'));
    const masked = maskText('周敏', first.map, [span('周敏', '周敏')]);
    first.set(masked.map);
    await first.save();

    await expect(MaskStore.open(dir, aesGcmCodec('secret-b'))).rejects.toThrow(/cannot open/);
  });

  it('detects an edited byte', async () => {
    const dir = tmp();
    const codec = aesGcmCodec('test-secret');
    const first = await MaskStore.open(dir, codec);
    const masked = maskText('周敏', first.map, [span('周敏', '周敏')]);
    first.set(masked.map);
    await first.save();

    const path = join(dir, MASK_MAP_FILENAME);
    const bytes = readFileSync(path);
    bytes[bytes.length - 1] = (bytes[bytes.length - 1] ?? 0) ^ 0xff;
    writeFileSync(path, bytes);

    await expect(MaskStore.open(dir, codec)).rejects.toThrow(/cannot open/);
  });

  it('starts a fresh map when the directory has none', async () => {
    const store = await MaskStore.open(tmp(), aesGcmCodec('s'));
    expect(store.map.entries.size).toBe(0);
    expect(store.map.salt.length).toBeGreaterThanOrEqual(16);
  });
});
