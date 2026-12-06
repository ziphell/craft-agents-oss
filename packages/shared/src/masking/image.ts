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
import { loadSharp } from './sharp-runtime.ts';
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
   * Per-region override. A seal is always a block even when the page style is
   * `placeholder`; a PII line follows the page style unless its residual scan failed.
   */
  style?: ImageMaskStyle;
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
  /**
   * The white-list: only these boxes keep their pixels. Everything else becomes
   * `blockFill`, which is how a seal, a signature or a logo is removed without
   * trying to classify every stroke. Omitted means "keep the whole picture".
   */
  keep?: readonly ImageBox[];
  /**
   * Boxes to paint out, without turning the page into a white-list.
   *
   * `keep` answers "which pixels survive" and therefore has to cover everything else too. This one
   * answers the narrower question the layout model can: "these regions hold something we could not
   * read, paint them". What is left — margins, rules, the shape of the page — stays visible, which
   * is most of what a reader means by "look at this picture". Coverage is the caller's claim: a
   * region nobody reported is still sent.
   */
  fillBoxes?: readonly ImageBox[];
  /** The colour outside the white-list. Defaults to `fill`. */
  blockFill?: string;
  /** Apply EXIF orientation first (default true); the boxes are in displayed pixels. */
  orient?: boolean;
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
  /** The white-list boxes that were actually kept, clipped to the picture. */
  kept: ImageBox[];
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
  const sharp = await loadSharp();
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

/** A box as integer pixels inside the picture, or `undefined` when nothing of it is left. */
function clipBox(box: ImageBox, width: number, height: number): ImageBox | undefined {
  const left = Math.max(0, Math.floor(box.x));
  const top = Math.max(0, Math.floor(box.y));
  const right = Math.min(width, Math.ceil(box.x + box.width));
  const bottom = Math.min(height, Math.ceil(box.y + box.height));
  if (right - left < 1 || bottom - top < 1) return undefined;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * Mask every region and return the picture.
 *
 * Regions are drawn in order, so a caller that knows two entities touch can decide
 * which one wins by ordering — the later box paints over the earlier one.
 *
 * When `keep` is given the result is a white-list: only those boxes survive, and the
 * rest of the page is painted with `blockFill`. That is how a seal or a signature is
 * removed without classifying every stroke.
 */
export async function maskImage(
  source: Buffer,
  regions: readonly ImageMaskRegion[],
  options: ImageMaskOptions = {},
): Promise<ImageMaskResult> {
  const sharp = await loadSharp();
  const prepared = await prepare(source, regions, options);
  const base = await baseLayer(source, prepared, options);
  const merged = await sharp(base)
    .composite([{ input: prepared.overlay }])
    .ensureAlpha()
    .png()
    .toBuffer();
  return { image: merged, modes: prepared.modes, fellBack: prepared.fellBack, kept: prepared.kept };
}

/**
 * The mask layer on its own: a transparent PNG the same size as the picture.
 *
 * `maskImage` is `base ⊕ layer`; this is the layer. It is worth separating because it is the
 * durable part — a few kilobytes of blocks and placeholder glyphs that can be kept beside the
 * picture and composited again later, instead of running detection and recognition a second time
 * to arrive at the same rectangles. It carries no values (a block says nothing; a placeholder says
 * a type and an id), so it can live in the clear next to the picture it covers.
 *
 * A white-list (`keep`) is expressed as an opaque layer with holes: the same rule, "everything but
 * these boxes", without needing a different composition path.
 */
export async function renderOverlay(
  source: Buffer,
  regions: readonly ImageMaskRegion[],
  options: ImageMaskOptions = {},
): Promise<{ overlay: Buffer; modes: Array<'text' | 'block'>; fellBack: number; kept: ImageBox[] }> {
  const prepared = await prepare(source, regions, options);
  return { overlay: prepared.overlay, modes: prepared.modes, fellBack: prepared.fellBack, kept: prepared.kept };
}

/**
 * What the layer is painted on: always the picture itself.
 *
 * A white-list used to be its own canvas with the kept boxes pasted back, which meant a second
 * copy of every kept pixel. With the coverage expressed in the layer, the base is just the
 * picture — the kept pixels are the picture showing through the holes.
 */
async function baseLayer(
  source: Buffer,
  prepared: Prepared,
  options: ImageMaskOptions,
): Promise<Buffer> {
  void prepared;
  if (options.orient === false) return source;
  const sharp = await loadSharp();
  return sharp(source).rotate().png().toBuffer();
}

/** `maskImage` with the caller's own base: the picture has already been turned and re-encoded. */
export async function compositeOverlay(base: Buffer, overlay: Buffer): Promise<Buffer> {
  const sharp = await loadSharp();
  return sharp(base).composite([{ input: overlay }]).ensureAlpha().png().toBuffer();
}

interface Prepared {
  overlay: Buffer;
  modes: Array<'text' | 'block'>;
  fellBack: number;
  kept: ImageBox[];
  width: number;
  height: number;
  blockFill: string;
}

async function prepare(
  source: Buffer,
  regions: readonly ImageMaskRegion[],
  options: ImageMaskOptions = {},
): Promise<Prepared> {
  const sharp = await loadSharp();
  const style = options.style ?? 'fill';
  const label = options.label ?? 'short';
  const fill = options.fill ?? DEFAULT_FILL;
  const blockFill = options.blockFill ?? fill;
  const minFontSize = options.minFontSize ?? 9;

  // EXIF first: OCR and layout report boxes in the pixels a viewer shows. Everything
  // below reads the same oriented buffer so a sideways phone photo is not masked askew.
  const oriented = options.orient === false ? source : await sharp(source).rotate().png().toBuffer();

  // One shape for every input: RGBA, sRGB. A greyscale or CMYK source otherwise fails
  // raw output with "colourspace: parameter space not set".
  const { data, info } = await sharp(oriented)
    .toColourspace('srgb')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const fb: Framebuffer = { data, width: info.width, height: info.height, channels: info.channels };

  // A white-list is "cover everything except these"; it is drawn as an opaque layer with holes,
  // so the kept pixels are the picture showing through rather than a second copy of it.
  const kept: ImageBox[] = [];
  const holes: string[] = [];
  for (const candidate of options.keep ?? []) {
    const box = clipBox(candidate, info.width, info.height);
    if (!box) continue;
    kept.push(box);
    holes.push(
      `<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" fill="#000"/>`,
    );
  }

  const parts: string[] = [];
  const modes: Array<'text' | 'block'> = [];
  let fellBack = 0;
  // `fillBoxes` first, so a PII placeholder drawn later still lands on top of the block it sits in.
  for (const raw of options.fillBoxes ?? []) {
    const box = clipBox(raw, info.width, info.height);
    if (!box) continue;
    parts.push(
      `<rect x="${(box.x - 2).toFixed(1)}" y="${(box.y - 1).toFixed(1)}" width="${(box.width + 4).toFixed(1)}" height="${(box.height + 2).toFixed(1)}" fill="${blockFill}"/>`,
    );
    modes.push('block');
  }

  for (const region of regions) {
    const box = region.box;
    const regionStyle = region.style ?? style;
    const padX = options.pad ?? Math.max(2, (region.glyphWidth ?? box.height * 0.4) * 0.28);
    const erase = `<rect x="${(box.x - padX).toFixed(1)}" y="${(box.y - 1).toFixed(1)}" width="${(box.width + padX * 2).toFixed(1)}" height="${(box.height + 2).toFixed(1)}" fill="${hex(...backgroundOf(fb, box))}"/>`;

    if (regionStyle === 'fill') {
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

  // `keep: []` means keep nothing — an empty white-list paints the page, it is not "no white-list".
  const whitelist = options.keep !== undefined
    ? `<defs><mask id="keep"><rect x="0" y="0" width="${info.width}" height="${info.height}" fill="#fff"/>${holes.join('')}</mask></defs>` +
      `<rect x="0" y="0" width="${info.width}" height="${info.height}" fill="${blockFill}" mask="url(#keep)"/>`
    : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}">${whitelist}${parts.join('')}</svg>`;
  // The overlay is rasterised first: a raw SVG layer on a JPEG base makes libvips ask
  // for a colourspace nobody set, and the PNG is what the composite actually wants.
  const overlay = await sharp(Buffer.from(svg)).png().toBuffer();
  return { overlay, modes, fellBack, kept, width: info.width, height: info.height, blockFill };
}
