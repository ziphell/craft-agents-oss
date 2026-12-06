import { describe, expect, it } from 'bun:test';
import sharp from 'sharp';

import { DEFAULT_MASKING_SETTINGS } from '../../masking/settings.ts';
import type { MaskingRuntime } from '../../masking/runtime.ts';
import type { MediaAnalysis } from '../media-analysis.ts';
import { maskImageForEgress } from '../masking-media.ts';

const settings = () => ({ ...DEFAULT_MASKING_SETTINGS, enabled: true });

function runtime(): MaskingRuntime {
  const map = { salt: new Uint8Array(), entries: new Map() };
  return {
    settings: settings(),
    map,
    maskLines: async (texts: readonly string[]) =>
      texts.map((text) => ({
        masked: text,
        map,
        spans: text.includes('13800138000')
          ? [{ start: text.indexOf('13800138000'), end: text.indexOf('13800138000') + 11, type: 'PHN' as const }]
          : [],
        residual: [],
        dropped: [],
        merged: [],
        rejectedTerms: [],
        
        added: [],
      })),
    maskText: async (text: string) => ({
      masked: text, map, spans: [], residual: [], dropped: [], merged: [],
      rejectedTerms: [], added: [],
    }),
  } as unknown as MaskingRuntime;
}

describe('masking a page that is stored on its side', () => {
  it('covers the whole number, not a slice of the wrong axis', async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="60">
      <rect width="100%" height="100%" fill="#ffffff"/>
      <text x="10" y="20" font-family="Segoe UI" font-size="16" fill="#111111">Note here</text>
      <text x="10" y="50" font-family="Segoe UI" font-size="16" fill="#111111">13800138000</text>
    </svg>`;
    const upright = await sharp(Buffer.from(svg)).png().toBuffer();
    const sideways = await sharp(upright).rotate(90).png().toBuffer();

    // What the reader reports: boxes home in the stored 60×240 frame, text running downwards.
    const deps: MediaAnalysis = {
      ocr: async () => ({
        width: 60,
        height: 240,
        pageOrientation: { applied: '270', score: 0.97 },
        lines: [
          { text: 'Note here', confidence: 0.98, box: { x: 4, y: 10, width: 22, height: 230 } },
          { text: '13800138000', confidence: 0.98, box: { x: 34, y: 10, width: 22, height: 230 } },
        ],
      }),
      layout: async () => ({ width: 60, height: 240, boxes: [] }),
    };

    const out = await maskImageForEgress(runtime(), sideways, 'image/png', deps);
    const original = await sharp(sideways).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const masked = await sharp(out.data).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    expect(masked.info.width).toBe(60);
    expect(masked.info.height).toBe(240);

    // The number's whole column is rewritten: digits erased, placeholder written upright.
    // Counting the box rather than one x avoids depending on where a glyph stroke lands.
    let changed = 0;
    for (let x = 34; x < 56; x += 1) {
      for (let y = 10; y < 240; y += 1) {
        const o = (y * masked.info.width + x) * 3;
        if (
          original.data[o] !== masked.data[o] ||
          original.data[o + 1] !== masked.data[o + 1] ||
          original.data[o + 2] !== masked.data[o + 2]
        ) {
          changed += 1;
        }
      }
    }
    expect(changed).toBeGreaterThan(200);
  });
});
