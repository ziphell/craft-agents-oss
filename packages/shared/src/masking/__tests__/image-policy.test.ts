import { describe, expect, it } from 'bun:test';

import { KEEP_MIN_CONFIDENCE, planImageWhitelist, type LayoutBox, type OcrLine } from '../image-policy.ts';

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
const line = (overrides: Partial<OcrLine> = {}): OcrLine => ({
  text: '13800138000',
  confidence: 0.9,
  box: box(10, 10, 120, 24),
  ...overrides,
});
const layout = (overrides: Partial<LayoutBox> = {}): LayoutBox => ({
  label: 'seal',
  score: 0.95,
  box: box(600, 500, 200, 200),
  ...overrides,
});

describe('planImageWhitelist', () => {
  it('keeps confident, non-empty lines in OCR order', () => {
    const first = line({ text: 'A', box: box(0, 0, 10, 10) });
    const second = line({ text: 'B', box: box(0, 20, 10, 10) });
    const plan = planImageWhitelist([first, second], []);
    expect(plan.keep).toEqual([first.box, second.box]);
    expect(plan.keepTexts).toEqual(['A', 'B']);
  });

  it('covers a low-confidence line instead of trusting it', () => {
    const plan = planImageWhitelist([line({ confidence: KEEP_MIN_CONFIDENCE - 0.01 })], []);
    expect(plan.keep).toEqual([]);
    expect(plan.keepTexts).toEqual([]);
  });

  it('covers a blank line', () => {
    const plan = planImageWhitelist([line({ text: '   ' })], []);
    expect(plan.keep).toEqual([]);
  });

  it('does not keep a line that overlaps a seal, even when the OCR read it', () => {
    const seal = layout({ box: box(0, 0, 200, 200) });
    const plan = planImageWhitelist([line()], [seal]);
    expect(plan.sealed).toEqual([seal.box]);
    expect(plan.keep).toEqual([]);
  });

  it('keeps a line that only touches the seal at an edge', () => {
    const seal = layout({ box: box(200, 200, 50, 50) });
    const plan = planImageWhitelist([line({ box: box(10, 10, 100, 20) })], [seal]);
    expect(plan.keep).toHaveLength(1);
  });

  it('matches the seal label case-insensitively', () => {
    const plan = planImageWhitelist([line()], [layout({ label: 'SEAL', box: box(0, 0, 100, 100) })]);
    expect(plan.keep).toEqual([]);
  });
});
