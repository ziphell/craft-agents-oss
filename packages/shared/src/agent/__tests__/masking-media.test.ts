import { describe, expect, it } from 'bun:test';
import sharp from 'sharp';

import { MaskingError } from '../../masking/payload.ts';
import { DEFAULT_MASKING_SETTINGS } from '../../masking/settings.ts';
import type { MaskingRuntime } from '../../masking/runtime.ts';
import type { MediaAnalysis } from '../media-analysis.ts';
import { maskImageForEgress, maskPdfForEgress, type PdfDeps } from '../masking-media.ts';

async function card(): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="60">
    <rect width="100%" height="100%" fill="#ffffff"/>
    <text x="10" y="40" font-family="Segoe UI" font-size="22" fill="#111111">13800138000</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

const pixels = async (png: Buffer): Promise<{ at: (x: number, y: number) => number[] }> => {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return {
    at: (x, y) => {
      const o = (y * info.width + x) * 3;
      return [data[o]!, data[o + 1]!, data[o + 2]!];
    },
  };
};
const dark = (c: number[]): boolean => c[0]! + c[1]! + c[2]! < 200;

const settings = (overrides: Partial<typeof DEFAULT_MASKING_SETTINGS> = {}) => ({
  ...DEFAULT_MASKING_SETTINGS,
  enabled: true,
  ...overrides,
});

/** Only the pieces masking-media reads; the map itself is not exercised here. */
function runtime(overrides: Partial<typeof DEFAULT_MASKING_SETTINGS> = {}): MaskingRuntime {
  const map = { salt: new Uint8Array(), entries: new Map() };
  return {
    settings: settings(overrides),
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
      masked: text.replace(/13800138000/g, '⟦PHN-7QX2M⟧'),
      map,
      spans: text.includes('13800138000') ? [{ start: 0, end: 11, type: 'PHN' as const }] : [],
      residual: [],
      dropped: [],
      merged: [],
      rejectedTerms: [],
      
      added: [],
    }),
  } as unknown as MaskingRuntime;
}

const analysis = (overrides: Partial<MediaAnalysis> = {}): MediaAnalysis => ({
  ocr: async () => ({
    width: 240,
    height: 60,
    lines: [
      { text: '13800138000', confidence: 0.9, box: { x: 10, y: 22, width: 122, height: 22 } },
      { text: 'Note', confidence: 0.9, box: { x: 150, y: 10, width: 60, height: 20 } },
    ],
  }),
  layout: async () => ({ width: 240, height: 60, boxes: [] }),
  ...overrides,
});

describe('maskImageForEgress > covering what the layout model saw', () => {
  it('paints the blocks and leaves the rest of the page legible', async () => {
    const png = await card();
    // Two blocks: the real text and a region OCR never read. Everything outside them is margin.
    const blocks = [
      { label: 'text', box: { x: 0, y: 0, width: 240, height: 40 } },
      { label: 'figure', box: { x: 0, y: 40, width: 240, height: 12 } },
    ];
    const deps: MediaAnalysis = {
      ocr: async () => ({
        width: 240,
        height: 60,
        lines: [
          { text: 'Note', confidence: 0.99, box: { x: 10, y: 4, width: 60, height: 20 } },
          { text: '13800138000', confidence: 0.99, box: { x: 10, y: 24, width: 200, height: 12 } },
        ],
      }),
      layout: async () => ({ width: 240, height: 60, boxes: blocks }),
    };

    const out = await maskImageForEgress(runtime(), png, 'image/png', deps);
    const px = await pixels(out.data);
    // The clean line keeps its own pixels: a hole is cut in the block for it, so its background
    // is the card's white rather than the block's fill.
    expect(dark(px.at(55, 12))).toBe(false);
    // The block underneath is painted.
    expect(dark(px.at(120, 45))).toBe(true);
    // Below the last block is margin, and margin is not a claim anyone made: it stays.
    expect(dark(px.at(120, 56))).toBe(false);
  });

  it('answers the same picture from the cache', async () => {
    const png = await card();
    let calls = 0;
    const deps: MediaAnalysis = {
      ocr: async () => {
        calls += 1;
        return { width: 240, height: 60, lines: [{ text: '13800138000', confidence: 0.99, box: { x: 10, y: 20, width: 200, height: 30 } }] };
      },
      layout: async () => ({ width: 240, height: 60, boxes: [] }),
    };
    // One runtime, as a real session has: the map is the cache's identity.
    const shared = runtime();
    const first = await maskImageForEgress(shared, png, 'image/png', deps);
    const second = await maskImageForEgress(shared, png, 'image/png', deps);
    expect(calls).toBe(1);
    expect(second.data.equals(first.data)).toBe(true);
  });
});

describe('maskImageForEgress > a page stored on its side', () => {
  it('masks it where the person sees it, and sends back the same picture', async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="60">
      <rect width="100%" height="100%" fill="#ffffff"/>
      <text x="10" y="20" font-family="Segoe UI" font-size="16" fill="#111111">Note here</text>
      <text x="10" y="50" font-family="Segoe UI" font-size="16" fill="#111111">13800138000</text>
    </svg>`;
    const upright = await sharp(Buffer.from(svg)).png().toBuffer();
    const sideways = await sharp(upright).rotate(90).png().toBuffer();

    // The reader turned the page upright to read it and reports its boxes **home**, in the stored
    // frame: 60×240, with the number running down one side and the note down the other.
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
    const answer = await sharp(out.data).metadata();
    // What leaves is what came in: same size, same orientation. Turning is for reading only.
    expect(answer.width).toBe(60);
    expect(answer.height).toBe(240);

    // Every row of the number's column is replaced: the digits run the height of the page.
    const before = await pixels(sideways);
    const after = await pixels(out.data);
    let changed = 0;
    for (let y = 8; y < 232; y += 1) {
      const a = before.at(45, y);
      const b = after.at(45, y);
      if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2]) changed += 1;
    }
    expect(changed).toBeGreaterThan(200);
  });
});

describe('maskImageForEgress', () => {
  it('keeps the OCR lines and covers the rest; the PII line is replaced', async () => {
    const png = await card();
    const result = await maskImageForEgress(runtime(), png, 'image/png', analysis());
    expect(result.mimeType).toBe('image/png');

    const { at } = await pixels(result.data);
    // far from both lines: covered
    expect(dark(at(200, 55))).toBe(true);
    // the kept "Note" line's blank area stays white
    expect(dark(at(155, 12))).toBe(false);

    // The PII line no longer holds its original pixels: the digits are erased and a
    // placeholder is written in their place.
    const before = await pixels(png);
    const after = await pixels(result.data);
    let changed = 0;
    for (let x = 10; x < 132; x += 2) {
      for (let y = 22; y < 44; y += 2) {
        const a = before.at(x, y);
        const b = after.at(x, y);
        if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2]) changed += 1;
      }
    }
    expect(changed).toBeGreaterThan(20);
  });

  it('refuses instead of returning the original when OCR fails', async () => {
    const png = await card();
    const failing = analysis({ ocr: async () => { throw new Error('ocr exploded'); } });
    await expect(maskImageForEgress(runtime(), png, 'image/png', failing)).rejects.toBeInstanceOf(MaskingError);
  });

  it('refuses a picture above the inspection limit', async () => {
    const huge = await sharp({
      create: { width: 5000, height: 100, channels: 3, background: '#ffffff' },
    }).png().toBuffer();
    await expect(maskImageForEgress(runtime(), huge, 'image/png', analysis())).rejects.toBeInstanceOf(MaskingError);
  });
});

const pdfDeps = (overrides: Partial<PdfDeps> = {}): PdfDeps => ({
  pageCount: async () => 2,
  pageStats: async (_file, page) =>
    page === 1
      ? { chars: 200, imageCoverage: 0, text: 'Call 13800138000 for the invoice', width: 600, height: 800 }
      : null,
  renderPage: async () => card(),
  ...overrides,
});

describe('maskPdfForEgress', () => {
  it('sends a page with prose as masked text and a scan as a masked picture', async () => {
    const result = await maskPdfForEgress(
      runtime(),
      { file: '/tmp/invoice.pdf', name: 'invoice.pdf' },
      analysis(),
      pdfDeps(),
    );
    expect(result.pages).toHaveLength(2);

    const first = result.pages[0]!;
    expect(first.kind).toBe('text');
    if (first.kind !== 'text') return;
    expect(first.text).toContain('⟦PHN-7QX2M⟧');

    const second = result.pages[1]!;
    expect(second.kind).toBe('image');
    if (second.kind !== 'image') return;
    expect(second.data.length).toBeGreaterThan(0);
  });

  it('refuses when a page without text cannot be masked as a picture', async () => {
    await expect(
      maskPdfForEgress(
        runtime(),
        { file: '/tmp/scan.pdf', name: 'scan.pdf' },
        analysis({ ocr: async () => { throw new Error('ocr exploded'); } }),
        pdfDeps(),
      ),
    ).rejects.toBeInstanceOf(MaskingError);
  });

  it('sends a document with no text layer at all as masked pictures', async () => {
    const result = await maskPdfForEgress(
      runtime(),
      { file: '/tmp/scan.pdf', name: 'scan.pdf' },
      analysis(),
      pdfDeps({ pageStats: async () => null }),
    );
    expect(result.pages).toHaveLength(2);
    expect(result.pages.every((page) => page.kind === 'image')).toBe(true);
  });

  it('refuses a PDF with too many pages', async () => {
    await expect(
      maskPdfForEgress(
        runtime(),
        { file: '/tmp/long.pdf', name: 'long.pdf' },
        analysis(),
        pdfDeps({ pageCount: async () => 101 }),
      ),
    ).rejects.toBeInstanceOf(MaskingError);
  });
});
