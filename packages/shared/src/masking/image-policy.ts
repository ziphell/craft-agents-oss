/**
 * Shared geometry for image masking: the OCR lines and layout boxes the caller supplies,
 * and the one rule the layout model is used for.
 *
 * The picture is no longer a white-list. Text is masked by its PII spans, so the only thing
 * the layout model contributes is the seal region: a stamp's arc text is often unreadable, and
 * covering the whole stamp is the only reliable way to remove it. `seal` is a user setting,
 * so this module deliberately does not decide whether to apply that rule.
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

/**
 * The seal regions the layout model reported.
 *
 * Labels are matched case-insensitively: PP-DocLayout-S reports `seal`, and a future model
 * may spell it differently, but never as a class without the word. Boxes too small to hold
 * ink are ignored, matching the old cover path.
 */
export function sealBoxes(boxes: readonly LayoutBox[]): ImageBox[] {
  return boxes
    .filter((entry) => /seal/i.test(entry.label))
    .map((entry) => entry.box)
    .filter((box) => box.width >= 4 && box.height >= 4);
}
