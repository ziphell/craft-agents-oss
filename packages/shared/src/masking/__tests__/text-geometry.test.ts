import { describe, expect, it } from 'bun:test';

import { rangeBox, rangeFraction, spanBox, type InkColumnOptions } from '../text-geometry.ts';

const line = { x: 100, y: 40, width: 200, height: 20 };

/** A white strip with a black blob covering [from, to) of a 200px-wide line. */
function strip(from: number, to: number): InkColumnOptions {
  const width = 300;
  const height = 60;
  const channels = 3;
  const pixels = Buffer.alloc(width * height * channels, 255);
  for (let x = 100 + from; x < 100 + to; x++) {
    for (let y = 40; y < 60; y++) {
      const o = (y * width + x) * 3;
      pixels[o] = 0; pixels[o + 1] = 0; pixels[o + 2] = 0;
    }
  }
  return { pixels, channels, imageWidth: width, threshold: 160 };
}

describe('line geometry', () => {
  it('splits a mixed line by advance width, not by character count', () => {
    // 5 CJK-ish chars then 5 digits: digits occupy far less than half the line
    const text = '姓名张伟电13800';
    const digits = rangeFraction(text, { start: 5, end: 10 });
    expect(digits.from).toBeGreaterThan(0.6);
    expect(digits.to).toBeGreaterThan(0.95);
  });

  it('maps a range to a box inside the line', () => {
    const box = rangeBox(line, '姓名：张伟', { start: 3, end: 5 });
    expect(box.x).toBeGreaterThan(line.x + line.width * 0.5);
    expect(box.x + box.width).toBeCloseTo(line.x + line.width, 0);
    expect(box.y).toBe(line.y);
  });

  it('tightens to the ink when pixels are given', () => {
    const text = '张伟 13800138000';
    const loose = rangeBox(line, text, { start: 0, end: 2 });
    // the ink of those two glyphs is the first 48 px of the 200 px line
    const tight = spanBox(line, text, { start: 0, end: 2 }, strip(0, 48));
    expect(Math.abs(tight.width - 48)).toBeLessThan(6);
    expect(tight.width).toBeLessThan(loose.width + 1);
    expect(tight.x).toBeGreaterThanOrEqual(line.x);
  });

  it('falls back to the proportional box when the strip has no ink', () => {
    const empty = strip(0, 0);
    const box = spanBox(line, '张伟 1380', { start: 0, end: 2 }, empty);
    expect(box).toEqual(rangeBox(line, '张伟 1380', { start: 0, end: 2 }));
  });
});
