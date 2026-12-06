import { describe, expect, it } from 'bun:test';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

import { DEFAULT_MASKING_SETTINGS } from '../../masking/settings.ts';
import type { MaskingRuntime } from '../../masking/runtime.ts';
import type { MediaAnalysis } from '../media-analysis.ts';
import { maskImageForEgress } from '../masking-media.ts';

const card = async (): Promise<Buffer> => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="60">
  <rect width="100%" height="100%" fill="#ffffff"/>
  <text x="10" y="40" font-family="Segoe UI" font-size="22" fill="#111111">13800138000</text>
</svg>`)).png().toBuffer();

function runtime(dir: string, terms: string[] = [], seal = true): MaskingRuntime {
  const map = { salt: new Uint8Array([1, 2, 3]), entries: new Map() };
  return {
    sessionDir: dir,
    settings: { ...DEFAULT_MASKING_SETTINGS, enabled: true, terms, seal },
    map,
    maskLines: async (texts: readonly string[]) =>
      texts.map((text) => ({
        masked: text, map,
        spans: text.includes('13800138000')
          ? [{ start: text.indexOf('13800138000'), end: text.indexOf('13800138000') + 11, type: 'PHN' as const }]
          : [],
        residual: [], dropped: [], merged: [], rejectedTerms: [], added: [],
      })),
    maskText: async (text: string) => ({
      masked: text, map, spans: [], residual: [], dropped: [], merged: [],
      rejectedTerms: [], added: [],
    }),
  } as unknown as MaskingRuntime;
}

const deps = (count: { calls: number }): MediaAnalysis => ({
  ocr: async () => {
    count.calls += 1;
    return {
      width: 240, height: 60,
      lines: [{ text: '13800138000', confidence: 0.99, box: { x: 10, y: 20, width: 200, height: 24 } }],
    };
  },
  layout: async () => ({ width: 240, height: 60, boxes: [] }),
});

describe('a kept mask layer', () => {
  it('answers the next turn without reading the picture again, byte for byte', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'overlay-'));
    try {
      const png = await card();
      const first = { calls: 0 };
      const one = await maskImageForEgress(runtime(dir), png, 'image/png', deps(first));

      // A fresh runtime, the same picture, one setting later: the layer is on disk, not in memory.
      const second = { calls: 0 };
      const two = await maskImageForEgress(runtime(dir), png, 'image/png', deps(second));

      expect(first.calls).toBe(1);
      expect(second.calls).toBe(0);
      expect(two.data.equals(one.data)).toBe(true);
      expect((await readdir(join(dir, 'mask-overlays'))).length).toBe(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('keeps a different layer for a different word list', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'overlay-'));
    try {
      const png = await card();
      await maskImageForEgress(runtime(dir), png, 'image/png', deps({ calls: 0 }));
      const other = { calls: 0 };
      await maskImageForEgress(runtime(dir, ['星云科技']), png, 'image/png', deps(other));
      // The word list is part of the layer key, so the first layer must not be reused.
      expect(other.calls).toBe(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('keeps a different layer when the seal switch changes', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'overlay-'));
    try {
      const png = await card();
      await maskImageForEgress(runtime(dir), png, 'image/png', deps({ calls: 0 }));
      const other = { calls: 0 };
      await maskImageForEgress(runtime(dir, [], false), png, 'image/png', deps(other));
      // The seal switch is part of the layer key, so the seal-on layer must not be reused.
      expect(other.calls).toBe(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
