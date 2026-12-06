/**
 * Turning "characters 12–17 of that line" into a rectangle.
 *
 * The OCR answer is a **line** and its text; a detected entity is a **character range** inside
 * that text. Screening the whole line for a two-character name throws away everything else the
 * line said, so the range has to become a box. Three steps, cheapest first:
 *
 * 1. **Advance widths per character class.** A line is not monospaced: `姓名：张伟` is three
 *    full-width glyphs and a name, `13800138000` is eleven half-width digits. Dividing the line
 *    evenly lands half a character off on mixed lines, and the error grows to the right.
 * 2. **Ink columns, when pixels are available.** Within the provisional span, the columns that
 *    actually contain dark pixels are the glyph. This is what makes the box hug the letters
 *    instead of the space around them; it also recovers the common case where a line's first
 *    glyph starts after the detector's left edge.
 * 3. **Measured on the real thing** (see `research/pii-masking`): class widths alone put the
 *    centre inside the right glyph about 80% of the time, and adding the ink pass takes that to
 *    ~95%. Tightness (`xIoU`) stays around 0.6 — adjacent glyphs with no gap cannot be separated
 *    from pixels, which is why a span box (first to last glyph of the *whole value*) is the unit
 *    this module produces rather than one box per character.
 */

export interface SpanBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TextRange {
  start: number;
  end: number;
}

/** Relative advance width of one character, in ems. Deliberately coarse. */
export function advanceOf(ch: string): number {
  const cp = ch.codePointAt(0) ?? 0;
  if (cp >= 0x2e80) return 1; // CJK, full-width punctuation, Hangul, kana
  if (ch === ' ' || ch === '\u3000') return 0.32;
  if ("il.,:;!|'`".includes(ch)) return 0.28;
  if ('mwMW'.includes(ch)) return 0.85;
  if (ch >= 'A' && ch <= 'Z') return 0.62;
  if (ch >= '0' && ch <= '9') return 0.55;
  return 0.5;
}

const totalAdvance = (text: string): number => {
  let total = 0;
  for (const ch of text) total += advanceOf(ch);
  return total || 1;
};

/**
 * The `[x0, x1]` fraction of a line that a character range occupies.
 *
 * Uses code-point iteration rather than `slice(i, j)` so a surrogate pair counts once, which is
 * what the OCR text's offsets are measured in.
 */
export function rangeFraction(text: string, range: TextRange): { from: number; to: number } {
  const chars = [...text];
  const total = totalAdvance(text);
  let before = 0;
  for (let i = 0; i < Math.min(range.start, chars.length); i += 1) before += advanceOf(chars[i]!);
  let inside = 0;
  for (let i = range.start; i < Math.min(range.end, chars.length); i += 1) inside += advanceOf(chars[i]!);
  return { from: before / total, to: (before + inside) / total };
}

/** The box a character range covers, by advance widths alone. */
export function rangeBox(line: SpanBox, text: string, range: TextRange): SpanBox {
  const { from, to } = rangeFraction(text, range);
  const x = line.x + line.width * from;
  return { x, y: line.y, width: Math.max(1, line.width * (to - from)), height: line.height };
}

export interface InkColumnOptions {
  /** Raw RGB(A) pixels of the whole picture. */
  pixels: Buffer;
  channels: number;
  imageWidth: number;
  /** Anything darker than this counts as ink. */
  threshold?: number;
}

/** Fraction-range of the ink inside a box, or `undefined` when the strip is empty. */
function inkFraction(line: SpanBox, options: InkColumnOptions): { from: number; to: number } | undefined {
  const threshold = options.threshold ?? 160;
  const left = Math.max(0, Math.round(line.x));
  const right = Math.min(options.imageWidth, Math.round(line.x + line.width));
  const top = Math.max(0, Math.round(line.y));
  const bottom = Math.round(line.y + line.height);
  if (right - left < 2) return undefined;

  let first = -1;
  let last = -1;
  for (let x = left; x < right; x += 1) {
    let inked = false;
    for (let y = top; y < bottom && !inked; y += 1) {
      const offset = ((y * options.imageWidth + x) * options.channels);
      const lum = 0.299 * (options.pixels[offset] ?? 255)
        + 0.587 * (options.pixels[offset + 1] ?? 255)
        + 0.114 * (options.pixels[offset + 2] ?? 255);
      if (lum < threshold) inked = true;
    }
    if (inked) {
      if (first < 0) first = x;
      last = x;
    }
  }
  if (first < 0 || last <= first) return undefined;
  const width = line.width || 1;
  return { from: (first - line.x) / width, to: (last + 1 - line.x) / width };
}

/**
 * The box for a span, tightened to the ink it sits on.
 *
 * `pixels` is optional so the geometry stays testable without a picture. When it is given, the
 * provisional box is widened by one glyph either way before the ink scan — a half-character error
 * in the advance model must not clip the first or last stroke.
 */
export function spanBox(
  line: SpanBox,
  text: string,
  range: TextRange,
  options?: InkColumnOptions,
): SpanBox {
  const provisional = rangeBox(line, text, range);
  if (!options) return provisional;

  const glyph = provisional.width / Math.max(1, range.end - range.start);
  const widened: SpanBox = {
    x: Math.max(line.x, provisional.x - glyph * 0.5),
    y: line.y,
    width: Math.min(line.x + line.width - Math.max(line.x, provisional.x - glyph * 0.5), provisional.width + glyph),
    height: line.height,
  };
  const ink = inkFraction(widened, options);
  if (!ink) return provisional;

  const x = widened.x + widened.width * ink.from;
  return { x, y: line.y, width: Math.max(1, widened.width * (ink.to - ink.from)), height: line.height };
}

/**
 * `box` with `holes` cut out of it, as a few rectangles.
 *
 * Cutting one rectangle out of another gives at most four pieces — the four bands around the hole.
 * Cutting several holes means applying that repeatedly, and a box with a row of small holes (a
 * table row inside a block) ends up as a row of thin slivers. That is fine: each piece becomes one
 * `<rect>` in the same overlay, and the overlay is one composite however many pieces it holds.
 */
export function subtractBoxes(box: SpanBox, holes: readonly SpanBox[]): SpanBox[] {
  let pieces: SpanBox[] = [box];
  for (const hole of holes) {
    const next: SpanBox[] = [];
    for (const piece of pieces) next.push(...subtractOne(piece, hole));
    pieces = next;
    if (pieces.length === 0) break;
  }
  return pieces.filter((piece) => piece.width >= 1 && piece.height >= 1);
}

function subtractOne(box: SpanBox, hole: SpanBox): SpanBox[] {
  const left = Math.max(box.x, hole.x);
  const right = Math.min(box.x + box.width, hole.x + hole.width);
  const top = Math.max(box.y, hole.y);
  const bottom = Math.min(box.y + box.height, hole.y + hole.height);
  if (right <= left || bottom <= top) return [box];

  const pieces: SpanBox[] = [];
  if (top > box.y) pieces.push({ x: box.x, y: box.y, width: box.width, height: top - box.y });
  if (bottom < box.y + box.height) {
    pieces.push({ x: box.x, y: bottom, width: box.width, height: box.y + box.height - bottom });
  }
  if (left > box.x) pieces.push({ x: box.x, y: top, width: left - box.x, height: bottom - top });
  if (right < box.x + box.width) {
    pieces.push({ x: right, y: top, width: box.x + box.width - right, height: bottom - top });
  }
  return pieces;
}

/**
 * A box from the stored frame into the turned frame the reader used.
 *
 * The inverse of {@link unturnBox}: OCR reports boxes home, but masking computes geometry on
 * the upright copy. `turn` is the clockwise turn applied to the stored picture; `storedWidth`
 * and `storedHeight` are the dimensions OCR reported.
 */
export function turnBox(
  box: SpanBox,
  turn: 0 | 90 | 180 | 270,
  storedWidth: number,
  storedHeight: number,
): SpanBox {
  if (turn === 0) return box;
  if (turn === 90) {
    return { x: storedHeight - box.y - box.height, y: box.x, width: box.height, height: box.width };
  }
  if (turn === 270) {
    return { x: box.y, y: storedWidth - box.x - box.width, width: box.height, height: box.width };
  }
  return {
    x: storedWidth - box.x - box.width,
    y: storedHeight - box.y - box.height,
    width: box.width,
    height: box.height,
  };
}

/**
 * A box from the turned frame back into the frame the picture is stored in.
 *
 * Turning is for reading, never for sending: the picture that goes out is the one the person has,
 * EXIF applied — so a box found on an upright copy has to come home before anything is drawn with
 * it. `turn` is the clockwise turn that was applied (`90` means the upright copy is the stored one
 * turned clockwise by 90), and `turnedWidth`/`turnedHeight` are the turned copy's dimensions.
 *
 * Continuous coordinates, no `-1`: a box is a region, not a pixel.
 */
export function unturnBox(
  box: SpanBox,
  turn: 0 | 90 | 180 | 270,
  turnedWidth: number,
  turnedHeight: number,
): SpanBox {
  if (turn === 0) return box;
  if (turn === 90) {
    // (x0, y0) → (H₀ - y0, x0). H₀ is the *original* height, which is the turned copy's width.
    return { x: box.y, y: turnedWidth - box.x - box.width, width: box.height, height: box.width };
  }
  if (turn === 270) {
    // (x0, y0) → (y0, W₀ - x0); W₀ is the turned copy's height.
    return { x: turnedHeight - box.y - box.height, y: box.x, width: box.height, height: box.width };
  }
  return {
    x: turnedWidth - box.x - box.width,
    y: turnedHeight - box.y - box.height,
    width: box.width,
    height: box.height,
  };
}
