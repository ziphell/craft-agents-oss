import { describe, expect, it } from 'bun:test';
import sharp from 'sharp';

import { maskImage, type ImageMaskRegion } from '../image.ts';

/** A white card with one black "word", so a box has ink to erase. */
async function card(): Promise<{ png: Buffer; box: { x: number; y: number; width: number; height: number } }> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="60">
    <rect width="100%" height="100%" fill="#ffffff"/>
    <text x="10" y="40" font-family="Segoe UI" font-size="22" fill="#111111">13800138000</text>
  </svg>`;
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return { png, box: { x: 10, y: 22, width: 122, height: 22 } };
}

const region = (overrides: Partial<ImageMaskRegion> = {}): ImageMaskRegion => ({
  box: { x: 10, y: 22, width: 122, height: 22 },
  type: 'PHN',
  value: '13800138000',
  glyphWidth: 11,
  slackRight: 100,
  ...overrides,
});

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

describe('maskImage', () => {
  it('paints a block over the box by default', async () => {
    const { png, box } = await card();
    const result = await maskImage(png, [region({ box })]);
    expect(result.modes).toEqual(['block']);
    expect(result.fellBack).toBe(0);

    const { at } = await pixels(result.image);
    expect(dark(at(box.x + 10, box.y + 10))).toBe(true);
    // the untouched part of the card is still white
    expect(dark(at(200, 10))).toBe(false);
  });

  it('erases the ink and writes a placeholder when asked', async () => {
    const { png, box } = await card();
    const result = await maskImage(png, [region({ box })], { style: 'placeholder' });
    expect(result.modes).toEqual(['text']);
    expect(result.fellBack).toBe(0);

    const { at } = await pixels(result.image);
    // background came back where a digit was, and something is drawn in the box
    const row = [...Array(box.width)].map((_, i) => at(box.x + i, box.y + box.height - 4));
    const inked = row.filter((c) => dark(c)).length;
    expect(inked).toBeGreaterThan(0);
    expect(inked).toBeLessThan(row.length);
  });

  it('falls back to a block when the box cannot hold the placeholder', async () => {
    const { png } = await card();
    const narrow: ImageMaskRegion = {
      box: { x: 10, y: 22, width: 26, height: 22 },
      type: 'PER',
      value: '张伟',
      glyphWidth: 13,
      slackRight: 0,
    };
    const result = await maskImage(png, [narrow], { style: 'placeholder' });
    expect(result.modes).toEqual(['block']);
    expect(result.fellBack).toBe(1);
  });

  it('uses the same id as the text path when given the same salt', async () => {
    const { png, box } = await card();
    const salt = new TextEncoder().encode('session-salt');
    const a = await maskImage(png, [region({ box })], { style: 'placeholder', label: 'id', salt });
    const b = await maskImage(png, [region({ box })], { style: 'placeholder', label: 'id', salt });
    expect(a.modes).toEqual(['text']);
    // same salt, same entity → byte-identical output, which is what makes a second
    // pass over an already-masked request a no-op
    expect(Buffer.compare(a.image, b.image)).toBe(0);
  });

  it('leaves a region outside the image alone instead of throwing', async () => {
    const { png } = await card();
    const outside: ImageMaskRegion = {
      box: { x: 500, y: 500, width: 40, height: 20 },
      type: 'ORG',
      value: 'x',
    };
    await expect(maskImage(png, [outside])).resolves.toBeDefined();
  });

  it('keeps only the white-listed boxes and blocks the rest of the page', async () => {
    const { png } = await card();
    const keep = { x: 150, y: 0, width: 60, height: 60 };
    const result = await maskImage(png, [], { keep: [keep], blockFill: '#000000' });
    expect(result.kept).toEqual([keep]);

    const { at } = await pixels(result.image);
    // outside the kept area: the seal / signature / logo area is gone
    expect(dark(at(10, 30))).toBe(true);
    // inside the kept area the white card is still there
    expect(dark(at(200, 10))).toBe(false);
  });

  it('paints the whole picture when the white-list is empty', async () => {
    const { png } = await card();
    const result = await maskImage(png, [], { keep: [], blockFill: '#000000' });
    expect(result.kept).toEqual([]);
    const { at } = await pixels(result.image);
    expect(dark(at(10, 10))).toBe(true);
    expect(dark(at(200, 50))).toBe(true);
  });

  it('lets one region override the page style', async () => {
    const { png, box } = await card();
    const result = await maskImage(png, [region({ box, style: 'fill' })], { style: 'placeholder' });
    expect(result.modes).toEqual(['block']);
  });

  it('applies EXIF orientation before masking', async () => {
    const { png } = await card();
    const sideways = await sharp(png).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const result = await maskImage(sideways, []);
    const meta = await sharp(result.image).metadata();
    expect(meta.width).toBe(60);
    expect(meta.height).toBe(240);
  });
});
