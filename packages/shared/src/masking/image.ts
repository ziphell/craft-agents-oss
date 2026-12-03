/**
 * Masking a picture, not a string.
 *
 * Two renderers behind one switch:
 *
 * - `fill` — a solid block. It leaks the width of the entity and nothing else.
 * - `placeholder` — erase the ink and write `⟦PER⟧` (or the full id) where it stood,
 *   so a screenshot says the same thing the text path says and the model can refer
 *   to the same entity in both.
 *
 * The geometry is the caller's: OCR, a layout model or the PDF raster decides where
 * the ink is. This module decides what goes there — it never invents a box.
 *
 * `placeholder` is the riskier of the two: it announces that an entity was here and
 * what kind it was, where a block only announces a shape. That is why the default is
 * `fill` and the style is an explicit choice rather than a guess.
 */
import sharp from 'sharp';

import { deriveId } from './ids.ts';
import { placeholder } from './types.ts';
import type { EntityType } from './types.ts';

export type ImageMaskStyle = 'fill' | 'placeholder';

export interface ImageBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ImageMaskRegion {
  /** Ink-tight, in image pixels. A loose box costs padding, not correctness. */
  box: ImageBox;
  type: EntityType;
  /** What the box covers. Used for the id and never written to the image. */
  value: string;
  /**
   * Average glyph width inside the box, when the caller knows it (OCR does).
   *
   * Two uses: how far the erase may grow past the box to swallow a stroke that the
   * ink-tight box clipped, and how much room a placeholder may borrow on the right.
   */
  glyphWidth?: number;
  /** Free space to the right of the ink, in px. A placeholder may spill into it. */
  slackRight?: number;
}

export interface ImageMaskOptions {
  /** Default `fill`: a block says less than a placeholder does. */
  style?: ImageMaskStyle;
  /** `short` writes `⟦PER⟧`; `id` writes `⟦PER-7QX2M⟧` and needs a `salt`. */
  label?: 'short' | 'id';
  /** Required by `label: 'id'`. Same salt as the text path, so the ids agree. */
  salt?: Uint8Array;
  /** Block colour, and the ink colour of a written placeholder. */
  fill?: string;
  /** Below this the placeholder is unreadable and the region falls back to a block. */
  minFontSize?: number;
  /** Extra room around the box, in px. Defaults to a share of `glyphWidth`. */
  pad?: number;
}

export interface ImageMaskResult {
  image: Buffer;
  /** What each region got, in the order regions were given. */
  modes: Array<'text' | 'block'>;
  /** Placeholders that had to become blocks because the box was too narrow. */
  fellBack: number;
}

const FONT_STACK = '"Segoe UI", "Microsoft YaHei", "PingFang SC", sans-serif';
const DEFAULT_FILL = '#111827';

const luma = (r: number, g: number, b: number): number => 0.299 * r + 0.587 * g + 0.114 * b;
const clamp255 = (v: number): number => Math.min(255, Math.max(0, Math.round(v)));
const hex = (r: number, g: number, b: number): string =>
  `#${[r, g, b].map((v) => clamp255(v).toString(16).padStart(2, '0')).join('')}`;

const escapeXml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Real text width, measured through the same renderer that draws it.
 *
 * Pango's `font_desc` and SVG's `font-family` do not resolve to the same face for
 * `⟦`, and a 20% error is a whole character of overlap.
 */
async function measureText(text: string, fontSize: number): Promise<number> {
  const probe = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${Math.ceil(fontSize * 3)}"><text x="4" y="${Math.ceil(fontSize * 1.5)}" font-family='${FONT_STACK}' font-size="${fontSize}" fill="#000">${escapeXml(text)}</text></svg>`;
  const { info } = await sharp(Buffer.from(probe))
    .trim({ threshold: 3 })
    .png()
    .toBuffer({ resolveWithObject: true });
  return info.width + 4;
}

interface Framebuffer {
  data: Buffer;
  width: number;
  height: number;
  channels: number;
}

const pixel = (fb: Framebuffer, x: number, y: number): [number, number, number] => {
  const xx = Math.min(fb.width - 1, Math.max(0, Math.round(x)));
  const yy = Math.min(fb.height - 1, Math.max(0, Math.round(y)));
  const o = (yy * fb.width + xx) * fb.channels;
  return [fb.data[o] ?? 255, fb.data[o + 1] ?? 255, fb.data[o + 2] ?? 255];
};

/**
 * The colour to erase to, taken as the mode of a ring just outside the box.
 *
 * A single sample lands on the previous glyph often enough to paint a block of
 * somebody else's ink, which looks exactly like a mask and is not one.
 */
function backgroundOf(fb: Framebuffer, box: ImageBox): [number, number, number] {
  const counts = new Map<string, number>();
  const note = (x: number, y: number): void => {
    const [r, g, b] = pixel(fb, x, y);
    const key = `${Math.round(r / 8) * 8},${Math.round(g / 8) * 8},${Math.round(b / 8) * 8}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  };
  const left = Math.floor(box.x) - 4;
  const right = Math.ceil(box.x + box.width) + 4;
  const top = Math.floor(box.y) - 3;
  const bottom = Math.ceil(box.y + box.height) + 3;
  for (let x = left; x <= right; x += 2) {
    note(x, top);
    note(x, bottom);
  }
  for (let y = top; y <= bottom; y += 2) {
    note(left, y);
    note(right, y);
  }
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '255,255,255';
  const [r, g, b] = best.split(',').map(Number);
  return [r ?? 255, g ?? 255, b ?? 255];
}

/** The darkest pixel in the box is the ink: a written placeholder keeps the look. */
function inkOf(fb: Framebuffer, box: ImageBox): [number, number, number] {
  let darkest = 255 * 3;
  let ink: [number, number, number] = [17, 24, 39];
  for (let x = box.x; x <= box.x + box.width; x += 2) {
    for (let y = box.y; y <= box.y + box.height; y += 2) {
      const c = pixel(fb, x, y);
      const l = luma(c[0], c[1], c[2]);
      if (l < darkest) {
        darkest = l;
        ink = c;
      }
    }
  }
  return ink;
}

/**
 * Mask every region and return the picture.
 *
 * Regions are drawn in order, so a caller that knows two entities touch can decide
 * which one wins by ordering — the later box paints over the earlier one.
 */
export async function maskImage(
  source: Buffer,
  regions: readonly ImageMaskRegion[],
  options: ImageMaskOptions = {},
): Promise<ImageMaskResult> {
  const style = options.style ?? 'fill';
  const label = options.label ?? 'short';
  const fill = options.fill ?? DEFAULT_FILL;
  const minFontSize = options.minFontSize ?? 9;

  // One shape for every input: RGBA, sRGB. A greyscale or CMYK source otherwise fails
  // raw output with "colourspace: parameter space not set".
  const { data, info } = await sharp(source)
    .toColourspace('srgb')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const fb: Framebuffer = { data, width: info.width, height: info.height, channels: info.channels };

  const parts: string[] = [];
  const modes: Array<'text' | 'block'> = [];
  let fellBack = 0;

  for (const region of regions) {
    const box = region.box;
    const padX = options.pad ?? Math.max(2, (region.glyphWidth ?? box.height * 0.4) * 0.28);
    const erase = `<rect x="${(box.x - padX).toFixed(1)}" y="${(box.y - 1).toFixed(1)}" width="${(box.width + padX * 2).toFixed(1)}" height="${(box.height + 2).toFixed(1)}" fill="${hex(...backgroundOf(fb, box))}"/>`;

    if (style === 'fill') {
      parts.push(
        `<rect x="${(box.x - 2).toFixed(1)}" y="${(box.y - 1).toFixed(1)}" width="${(box.width + 4).toFixed(1)}" height="${(box.height + 2).toFixed(1)}" rx="1.5" fill="${fill}"/>`,
      );
      modes.push('block');
      continue;
    }

    const id =
      label === 'id'
        ? deriveId(options.salt ?? new Uint8Array(0), region.type, region.value)
        : '';
    const text = label === 'id' ? placeholder(region.type, id) : `⟦${region.type}⟧`;

    // The placeholder may spill into the whitespace after the value, never into the
    // next glyph — that is what `slackRight` is for.
    const avail = box.width + Math.max(0, region.slackRight ?? 0);
    const ideal = Math.max(minFontSize, Math.round(box.height * 0.86));
    let fontSize = ideal;
    const naturalWidth = await measureText(text, ideal);
    if (naturalWidth > avail) {
      fontSize = Math.max(minFontSize, Math.floor((ideal * avail) / naturalWidth));
    }
    const width = fontSize === ideal ? naturalWidth : await measureText(text, fontSize);

    if (width > avail) {
      // Squeezed past legibility is worse than a block: a model reads a smear as text
      // and a human reads it as a rendering bug.
      parts.push(
        `<rect x="${(box.x - 2).toFixed(1)}" y="${(box.y - 1).toFixed(1)}" width="${(box.width + 4).toFixed(1)}" height="${(box.height + 2).toFixed(1)}" rx="1.5" fill="${fill}"/>`,
      );
      modes.push('block');
      fellBack += 1;
      continue;
    }

    const [ir, ig, ib] = inkOf(fb, box);
    parts.push(
      erase,
      `<text x="${(box.x - padX * 0.4).toFixed(1)}" y="${(box.y + box.height * 0.82).toFixed(1)}" font-family='${FONT_STACK}' font-size="${fontSize}" fill="${hex(ir, ig, ib)}">${escapeXml(text)}</text>`,
    );
    modes.push('text');
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}">${parts.join('')}</svg>`;
  // The overlay is rasterised first: a raw SVG layer on a JPEG base makes libvips ask
  // for a colourspace nobody set, and the PNG is what the composite actually wants.
  const overlay = await sharp(Buffer.from(svg)).png().toBuffer();
  const image = await sharp(source)
    .toColourspace('srgb')
    .composite([{ input: overlay }])
    .png()
    .toBuffer();
  return { image, modes, fellBack };
}
