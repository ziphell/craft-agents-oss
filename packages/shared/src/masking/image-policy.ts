/**
 * Which pixels of a picture are allowed through, and which are covered.
 *
 * The page is a white-list: a line the OCR read confidently is kept, everything else
 * becomes a block. That is what removes a seal, a signature or a logo without needing a
 * detector for each of them. A line that overlaps a seal is not kept even when the OCR
 * read it — the arc text of a stamp is exactly the kind of line the recogniser is happy
 * to transcribe.
 *
 * This module is geometry only: no sharp, no model, no file. The caller supplies the OCR
 * lines and the layout boxes, which is also what makes the rule testable without a model.
 */
import type { ImageBox } from './image.ts';

export interface OcrLine {
  text: string;
  confidence: number;
  box: ImageBox;
}

export interface LayoutBox {
  label: string;
  score?: number;
  box: ImageBox;
}

export interface ImageWhitelistPlan {
  /** OCR line boxes whose pixels survive, in OCR order. */
  keep: ImageBox[];
  /** The text of each kept line, one-to-one with `keep`. */
  keepTexts: string[];
  /** Seals found by the layout model. They are excluded from `keep`; the block background covers them. */
  sealed: ImageBox[];
}

/** Below this the line is not trusted enough to keep; it is covered instead. */
export const KEEP_MIN_CONFIDENCE = 0.75;

function overlaps(a: ImageBox, b: ImageBox): boolean {
  const left = Math.max(a.x, b.x);
  const top = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  return right > left && bottom > top;
}

/**
 * Keep confident, non-empty OCR lines that do not overlap a seal.
 *
 * Layout labels are matched case-insensitively: PP-DocLayout-S reports `seal`, and a
 * future model may spell it differently, but never as a class without the word.
 */
export function planImageWhitelist(
  lines: readonly OcrLine[],
  layout: readonly LayoutBox[],
): ImageWhitelistPlan {
  const sealed = layout
    .filter((box) => /seal/i.test(box.label))
    .map((box) => box.box);

  const keep: ImageBox[] = [];
  const keepTexts: string[] = [];
  for (const line of lines) {
    if (line.confidence < KEEP_MIN_CONFIDENCE) continue;
    if (!line.text.trim()) continue;
    if (sealed.some((seal) => overlaps(line.box, seal))) continue;
    keep.push(line.box);
    keepTexts.push(line.text);
  }
  return {
    keep,
    keepTexts,
    sealed,
  };
}
