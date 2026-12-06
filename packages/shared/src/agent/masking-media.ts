/**
 * Turning a picture or a PDF into something the model may see, or refusing to send it.
 *
 * The text path has one egress point; media needs two more decisions that must happen
 * before the payload is built:
 *
 * - **A picture is a white-list inside the page's regions.** OCR reads the lines, the
 *   layout model says where the page's regions are, and every layout box is covered except
 *   the holes for confident lines that turned out clean (PII regions are drawn on top).
 *   A `seal` box never gets a hole; with no boxes at all the page falls back to a
 *   whole-page white-list. PII inside the kept lines is then masked as text.
 * - **A PDF is never the original file.** Each page leaves masked — as text when it has a
 *   text layer, as a masked picture when it does not — and a page that cannot be read or
 *   drawn is a refusal, not a silent pass.
 *
 * This module is in the agent layer on purpose: it needs the document engine's command
 * line (`genoffice render`) and the session runtime, while `masking/` stays free of both.
 */
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

import { compositeOverlay, maskImage, renderOverlay, type ImageBox, type ImageMaskRegion, type ImageMaskStyle } from '../masking/image.ts';
import { loadSharp } from '../masking/sharp-runtime.ts';
import { overlayKey, readOverlay, writeOverlay } from '../masking/overlay-store.ts';
import { planImageWhitelist } from '../masking/image-policy.ts';
import { spanBox, subtractBoxes } from '../masking/text-geometry.ts';
import { MaskingError } from '../masking/payload.ts';
import type { MaskingRuntime } from '../masking/runtime.ts';
import type { MaskableEntityType } from '../masking/types.ts';
import { cliMediaAnalysis, type MediaAnalysis } from './media-analysis.ts';
import { pageNeedsOcr, pdfPageCount, pdfPageStats } from './office-pdf-commands.ts';
import { runGenofficeCli } from './office-commands.ts';

/** A picture this large is not a chat attachment we can inspect without becoming a problem. */
const MAX_IMAGE_EDGE = 4096;
const MAX_IMAGE_PIXELS = 40_000_000;
const MAX_PDF_PAGES = 100;
const MAX_MEDIA_BYTES = 20_000_000;

/**
 * Masked pictures, keyed by what they are and how they were to be masked.
 *
 * Masking a picture is the most expensive thing this file does — detection, recognition, layout
 * and the entity pass, a second or more on a photographed page — and a picture that came in
 * with a message rides along in every later request. Without this, a conversation holding ten
 * pictures pays ten seconds on every turn to arrive at the bytes it already had.
 *
 * Eight entries: a picture is 20 MB at the outside, and the ones that recur are the few the person
 * pasted, not the whole session.
 */
const maskedImages = new Map<string, { data: Buffer; mimeType: 'image/png' }>();
const MASKED_IMAGE_CACHE = 8;

/** One number per mask map, so two sessions never share an entry — even with equal salts. */
const mapIdentity = new WeakMap<object, number>();
let nextMapIdentity = 1;

function identityOf(map: object): number {
  const known = mapIdentity.get(map);
  if (known !== undefined) return known;
  const assigned = nextMapIdentity++;
  mapIdentity.set(map, assigned);
  return assigned;
}

function imageCacheKey(
  data: Buffer,
  settings: { terms?: readonly string[]; types?: Partial<Record<MaskableEntityType, boolean>> },
  map: object,
  salt: Uint8Array,
): string {
  const digest = (buffer: Buffer | string): string => createHash('sha256').update(buffer).digest('base64url');
  const types = Object.entries(settings.types ?? {}).sort(([a], [b]) => a.localeCompare(b));
  return [
    digest(data),
    digest(JSON.stringify([settings.terms ?? [], types])),
    Buffer.from(salt).toString('base64url'),
    String(identityOf(map)),
  ].join('|');
}

function rememberImage(key: string, value: { data: Buffer; mimeType: 'image/png' }): void {
  maskedImages.set(key, value);
  while (maskedImages.size > MASKED_IMAGE_CACHE) {
    const oldest = maskedImages.keys().next();
    if (oldest.done) break;
    maskedImages.delete(oldest.value);
  }
}
const BLOCK_FILL = '#111827';

export interface MaskedImage {
  data: Buffer;
  mimeType: 'image/png';
}

export interface PdfSource {
  /** A file already on disk (the attachment's stored copy). */
  file?: string;
  /** The bytes we hold when there is no stored copy. */
  data?: Buffer;
  /** For the refusal message only. */
  name: string;
}

/**
 * One page of a masked PDF, in the form it left as: masked text when the page carried a text
 * layer, a masked page image when it did not. The choice is per page, never a global mode.
 */
export type MaskedPdfPage =
  | { kind: 'text'; text: string }
  | { kind: 'image'; data: Buffer };

export type MaskedPdf = { pages: MaskedPdfPage[] };

/** The PDF questions this module asks, injectable so the orchestration is testable without a document. */
export interface PdfDeps {
  pageCount(file: string): Promise<number | null>;
  pageStats(file: string, page: number): Promise<Awaited<ReturnType<typeof pdfPageStats>>>;
  renderPage(file: string, page: number, width: number): Promise<Buffer>;
}

function defaultPdfDeps(): PdfDeps {
  return { pageCount: pdfPageCount, pageStats: pdfPageStats, renderPage };
}

function refuse(reason: string): never {
  throw new MaskingError('MASKING_FAILED', [`media: ${reason}`], {
    errors: 1,
    residual: 0,
    tooLarge: 0,
  });
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function asFailure(error: unknown, what: string): MaskingError {
  if (error instanceof MaskingError) return error;
  return new MaskingError('MASKING_FAILED', [`media: ${what}: ${messageOf(error)}`], {
    errors: 1,
    residual: 0,
    tooLarge: 0,
  });
}

async function withTempFile<T>(data: Buffer, extension: string, run: (file: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), 'craft-mask-'));
  const file = join(dir, `input${extension}`);
  await writeFile(file, data);
  try {
    return await run(file);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

const extensionFor = (mimeType: string): string => {
  const type = mimeType.toLowerCase();
  if (type.includes('jpeg') || type.includes('jpg')) return '.jpg';
  if (type.includes('webp')) return '.webp';
  if (type.includes('gif')) return '.gif';
  if (type.includes('tiff')) return '.tiff';
  return '.png';
};

/**
 * White-list one picture.
 *
 * Every failure is a refusal: the caller must not fall back to the original bytes when the
 * OCR or the layout model could not answer.
 */
export async function maskImageForEgress(
  runtime: MaskingRuntime,
  data: Buffer,
  mimeType: string,
  deps: MediaAnalysis = cliMediaAnalysis(),
): Promise<MaskedImage> {
  try {
    const sharp = await loadSharp();
    const meta = await sharp(data).metadata();
    const width = meta.width ?? 0;
    const height = meta.height ?? 0;
    if (width < 1 || height < 1) refuse('the picture has no readable dimensions');
    if (Math.max(width, height) > MAX_IMAGE_EDGE || width * height > MAX_IMAGE_PIXELS) {
      refuse(`the picture is ${width}×${height}, larger than the masking limit`);
    }

    // The key has to include the salt: the placeholders written into the picture come from it, so a
    // new map means different bytes even for identical pixels.
    const cacheKey = imageCacheKey(data, runtime.settings, runtime.map, runtime.map.salt);
    const cached = maskedImages.get(cacheKey);
    if (cached) return cached;

    // The picture as it will be delivered: EXIF applied, nothing turned. A stored layer covers
    // exactly these pixels, so this is what its key describes.
    const delivered = (meta.orientation ?? 1) === 1 ? data : await sharp(data).rotate().toBuffer();
    // A runtime built by a host that has no session directory (tests, an embedded caller) simply
    // has nowhere to keep a layer; everything below still works, it just re-masks each time.
    const layerDir = typeof runtime.sessionDir === 'string' && runtime.sessionDir ? runtime.sessionDir : undefined;
    const layerKey = overlayKey({ picture: delivered, settings: runtime.settings, salt: runtime.map.salt });
    const stored = layerDir ? await readOverlay(layerDir, layerKey) : undefined;
    if (stored) {
      // A layer from an earlier turn: the expensive half of this function is not needed at all.
      const image = await compositeOverlay(delivered, stored);
      const answer = { data: image, mimeType: 'image/png' as const };
      rememberImage(cacheKey, answer);
      return answer;
    }

    const masked = await withTempFile(data, extensionFor(mimeType), async (file) => {
      const [ocr, layout] = await Promise.all([deps.ocr(file), deps.layout(file)]);

      // Masking happens in the frame the text was read in, and the result is turned back.
      //
      // Both halves are load-bearing. Masking in the stored frame means an upright line's span is
      // computed along the line, which on a sideways page is a column: a character range becomes a
      // slice of the wrong axis and most of the ink survives. Masking in the turned frame and
      // sending that would hand back a picture the person does not recognise as theirs. So: turn,
      // mask, turn back — the geometry gets an upright line, and the reader gets their own page.
      const turn = Number(ocr.pageOrientation?.applied ?? 0);
      const exifTurned = (meta.orientation ?? 1) !== 1;
      const frame = turn === 0 && !exifTurned
        ? data
        : await sharp(data).rotate().rotate(turn).toBuffer();
      const plan = planImageWhitelist(ocr.lines, layout.boxes);
      const outcomes = await runtime.maskLines(plan.keepTexts);

      // Decoded once, for the geometry: a span's box is only tight when the dark columns
      // decide its edges, and the picture is already in memory here.
      const decoded = await sharp(frame).removeAlpha().raw().toBuffer({ resolveWithObject: true }).catch(() => undefined);
      const ink = decoded
        ? { pixels: decoded.data, channels: decoded.info.channels, imageWidth: decoded.info.width }
        : undefined;

      const regions: ImageMaskRegion[] = [];
      for (let index = 0; index < plan.keep.length; index += 1) {
        const outcome = outcomes[index];
        const line = plan.keep[index]!;
        const text = plan.keepTexts[index]!;
        if (!outcome || outcome.spans.length === 0) continue;

        // A residual means the line is not safe to keep readable: block it whole instead of
        // writing one placeholder and leaving the rest of the line's ink intact.
        if (outcome.residual.length > 0) {
          regions.push({ box: line, type: outcome.spans[0]!.type, value: text, style: 'fill' });
          continue;
        }

        // Every span, not just the first: a line can carry a name and a phone number, and one
        // region for the line would mask both under the first span's type.
        for (const span of outcome.spans) {
          regions.push({
            // Character range → box by advance width, then tightened to the glyphs by the ink
            // columns inside it.
            box: spanBox(line, text, span, ink),
            type: span.type,
            value: text.slice(span.start, span.end),
            style: 'placeholder',
            glyphWidth: line.height * 0.5,
          });
        }
      }

      // Two ways to cover a page, and which one is right depends on what the layout model could
      // see. With boxes, cover the boxes: margins, rules and the shape of the page stay legible,
      // and unread text is inside one of those boxes by construction. Without them there is no
      // claim to make about where unread ink is, so the page becomes a white-list instead — the
      // safe answer, at the cost of a black page.
      const blocks = layout.boxes
        .map((entry) => entry.box)
        .filter((box) => box.width >= 4 && box.height >= 4);
      const covered = blocks.length > 0 ? true : false;
      const fillBoxes = covered ? coverBoxes(blocks, plan, regions, outcomes) : undefined;
      const keep = covered ? undefined : plan.keep;

      const layer = await renderOverlay(frame, regions, {
        style: 'placeholder',
        label: 'id',
        salt: runtime.map.salt,
        fill: BLOCK_FILL,
        blockFill: BLOCK_FILL,
        ...(fillBoxes ? { fillBoxes } : {}),
        ...(keep ? { keep } : {}),
      });

      // The layer is drawn in the frame the text was read in; it belongs on the picture as it is
      // stored, so it is turned back once and kept in that frame.
      const layerPng = turn === 0
        ? layer.overlay
        : await sharp(layer.overlay).rotate((360 - turn) % 360).png().toBuffer();
      if (layerDir) await writeOverlay(layerDir, layerKey, layerPng);

      const image = await compositeOverlay(delivered, layerPng);
      if (image.length > MAX_MEDIA_BYTES) {
        refuse(`the masked picture is ${image.length} bytes, larger than the send limit`);
      }
      return { data: image, mimeType: 'image/png' as const };
    });
    rememberImage(cacheKey, masked);
    return masked;
  } catch (error) {
    throw asFailure(error, 'picture could not be masked');
  }
}

/**
 * What to paint, given the boxes the layout model found.
 *
 * Every box it reported is covered, minus the two kinds of area that must stay readable: a kept
 * line that turned out clean, and a PII region (which is drawn on top in its own style). A line
 * that was read but not kept — low confidence, seal-adjacent, or one whose residual scan failed —
 * has no hole punched for it, so it goes under the block with everything else.
 */
function coverBoxes(
  blocks: readonly ImageBox[],
  plan: { keep: readonly ImageBox[] },
  regions: readonly ImageMaskRegion[],
  outcomes: readonly { spans: readonly unknown[]; residual: readonly unknown[] }[],
): ImageBox[] {
  const safe: ImageBox[] = [];
  plan.keep.forEach((line, index) => {
    const outcome = outcomes[index];
    if (!outcome || outcome.spans.length > 0 || outcome.residual.length > 0) return;
    safe.push(line);
  });
  const holes = [...safe, ...regions.map((region) => region.box)];
  return blocks.flatMap((block) => subtractBoxes(block, holes));
}

/** Draw one PDF page, then bring it to the configured width. */
async function renderPage(file: string, page: number, width: number): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), 'craft-mask-page-'));
  try {
    const run = await runGenofficeCli(
      ['render', file, '--out', dir, '--page', String(page), '--scale', '2'],
      process.cwd(),
    );
    if (!run.ok) refuse(`page ${page} could not be drawn: ${run.output}`);
    const names = (await readdir(dir)).filter((name) => name.toLowerCase().endsWith('.png')).sort();
    const name = names[0];
    if (!name) refuse(`page ${page} was not written as a picture`);
    const buffer = await readFile(join(dir, name));
    const sharp = await loadSharp();
    return await sharp(buffer).resize({ width, withoutEnlargement: false }).png().toBuffer();
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function maskPdfFile(
  runtime: MaskingRuntime,
  file: string,
  name: string,
  deps: MediaAnalysis,
  pdfDeps: PdfDeps,
): Promise<MaskedPdf> {
  const pageCount = await pdfDeps.pageCount(file);
  if (!pageCount || pageCount < 1) refuse(`${name} could not be read as a PDF`);
  if (pageCount > MAX_PDF_PAGES) {
    refuse(`${name} has ${pageCount} pages; masking sends at most ${MAX_PDF_PAGES}`);
  }

  // The page decides how it leaves, not a setting: a page with prose is masked as text
  // (cheap and auditable), a scan or picture-only page is masked as a picture (the layout
  // survives and everything outside the kept lines is covered).
  const pages: MaskedPdfPage[] = [];
  for (let page = 1; page <= pageCount; page += 1) {
    const stats = await pdfDeps.pageStats(file, page);
    if (stats && !pageNeedsOcr(stats) && stats.text.trim()) {
      const masked = await runtime.maskText(stats.text);
      if (masked.residual.length > 0) {
        refuse(`page ${page} of ${name} still held a structured value after masking`);
      }
      pages.push({ kind: 'text', text: String(masked.masked) });
      continue;
    }

    const png = await pdfDeps.renderPage(file, page, runtime.settings.pdfPageWidth);
    const masked = await maskImageForEgress(runtime, png, 'image/png', deps);
    pages.push({ kind: 'image', data: masked.data });
  }
  return { pages };
}

/**
 * Mask a PDF for egress: never the original bytes.
 *
 * Each page leaves in the form that fits it — masked text where the document has a text
 * layer, a masked page image where it does not (a scan, or a page that is one big picture).
 */
export async function maskPdfForEgress(
  runtime: MaskingRuntime,
  source: PdfSource,
  deps: MediaAnalysis = cliMediaAnalysis(),
  pdfDeps: PdfDeps = defaultPdfDeps(),
): Promise<MaskedPdf> {
  try {
    if (source.file) return await maskPdfFile(runtime, source.file, source.name, deps, pdfDeps);
    if (source.data) {
      return await withTempFile(source.data, '.pdf', (file) =>
        maskPdfFile(runtime, file, source.name, deps, pdfDeps),
      );
    }
    refuse(`${source.name} has no readable bytes`);
  } catch (error) {
    throw asFailure(error, 'PDF could not be masked');
  }
}
