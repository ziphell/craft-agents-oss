import { describe, expect, it } from 'bun:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { pictureBytes } from '../attachment-bytes.ts';

const image = (overrides: Record<string, unknown>) => ({
  type: 'image' as const,
  path: '/nowhere.png',
  name: 'form.png',
  mimeType: 'image/png',
  size: 8,
  ...overrides,
});

describe('pictureBytes', () => {
  it('prefers the inline copy the renderer sent', async () => {
    const bytes = Buffer.from([1, 2, 3, 4]);
    const answer = await pictureBytes(image({ base64: bytes.toString('base64') }) as never);
    expect(answer?.from).toBe('inline');
    expect(answer?.data.equals(bytes)).toBe(true);
  });

  it('reads the stored file for a message that came back from disk', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'attach-'));
    const file = join(dir, 'stored.png');
    const bytes = Buffer.from([9, 9, 9]);
    await writeFile(file, bytes);
    try {
      // A persisted attachment has no `base64` — this is the shape that used to be dropped.
      const answer = await pictureBytes(image({ storedPath: file }) as never);
      expect(answer?.from).toBe('stored');
      expect(answer?.data.equals(bytes)).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('falls back to the resized copy, and reports nothing when there is none', async () => {
    const resized = Buffer.from([7, 7]);
    const answer = await pictureBytes(image({ resizedBase64: resized.toString('base64') }) as never);
    expect(answer?.from).toBe('resized');
    expect(await pictureBytes(image({}) as never)).toBeUndefined();
  });

  it('ignores attachments that are not pictures', async () => {
    expect(await pictureBytes({ ...image({}), type: 'text' } as never)).toBeUndefined();
  });
});
