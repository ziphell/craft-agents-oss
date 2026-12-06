import { expect, it } from 'bun:test';
import sharp from 'sharp';
import { turnBox, unturnBox } from '../text-geometry.ts';

it('round-trips a box through each turn', async () => {
  // A 40×20 mark at (30, 10) on a 200×100 picture, turned with sharp, then found by looking for it.
  const W = 200, H = 100;
  const mark = { x: 30, y: 10, width: 40, height: 20 };
  const base = await sharp({ create: { width: W, height: H, channels: 3, background: '#ffffff' } })
    .composite([{
      input: await sharp({ create: { width: mark.width, height: mark.height, channels: 3, background: '#000000' } }).png().toBuffer(),
      left: mark.x, top: mark.y,
    }])
    .png().toBuffer();

  for (const turn of [90, 180, 270] as const) {
    const turned = await sharp(base).rotate(turn).png().toBuffer();
    const { data, info } = await sharp(turned).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    // The ink's bounding box in the turned picture.
    let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1;
    for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
      const o = (y * info.width + x) * 3;
      if (data[o] === 0) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); }
    }
    const found = { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
    // The forward mapping the masker uses must land on the same ink.
    const forward = turnBox(mark, turn, W, H);
    expect(Math.abs(forward.x - found.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(forward.y - found.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(forward.width - found.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(forward.height - found.height)).toBeLessThanOrEqual(1);
    const back = unturnBox(found, turn, info.width, info.height);
    expect(Math.abs(back.x - mark.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(back.y - mark.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(back.width - mark.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(back.height - mark.height)).toBeLessThanOrEqual(1);
  }
});
