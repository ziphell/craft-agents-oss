/**
 * Which model gives the seal's *region* rather than its text?
 *
 *   bun research/pii-masking/probe-seal-layout.ts
 *
 * `PP-OCRv4_mobile_seal_det` detects the text inside a seal, so its box covers the
 * arc text and leaves the rest of the ring outside — useless for redaction, where
 * the whole stamp has to go. `PP-DocLayout-S` has a `seal` class in its label set
 * (PP_DOCLAYOUT_PLUS_L_LABELS), so it should return the stamp's own bounds.
 *
 * Same synthetic pages as the seal-text probe: thick, colour, greyscale, and a
 * clean control. Synthetic only — real scans still need their own measurement.
 */
import { access, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const WORK = join(process.cwd(), 'research', 'pii-masking', '.work');
// Download it first (4.9 MB):
//   curl -L https://huggingface.co/x3zvawq/paddleocr-js-onnx/resolve/main/pp_doclayout_s/PP-DocLayout-S_infer.onnx \
//     -o /tmp/layout_s.onnx
const MODEL = process.env.DOCLAYOUT_ONNX ?? '/tmp/layout_s.onnx';

const { ObjectDetectionService, getObjectDetectionPresetOptions } = await import('paddleocr');
const ort = await import('onnxruntime-node');
const sharp = (await import('sharp')).default;

await access(MODEL).catch(() => {
  throw new Error(`model not found: ${MODEL} (set DOCLAYOUT_ONNX)`);
});
const modelBuffer = await readFile(MODEL);
const session = await ort.InferenceSession.create(modelBuffer);
const preset = getObjectDetectionPresetOptions('PP-DocLayout-S');
const service = new (ObjectDetectionService as any)(ort, session, preset);

console.log('preset:', JSON.stringify(preset).slice(0, 240));

const pages = [
  ['thick', join(WORK, 'invoice-thick.png')],
  ['colour', join(WORK, 'invoice-seal.png')],
  ['grey', join(WORK, 'invoice-seal-grey.png')],
  ['clean (control)', join(WORK, 'invoice-clean.png')],
] as const;

for (const [name, path] of pages) {
  const { data, info } = await sharp(path).rotate().removeAlpha().raw()
    .toBuffer({ resolveWithObject: true });
  const image = { width: info.width, height: info.height, data: new Uint8Array(data) };

  const started = Date.now();
  let boxes: any[] = [];
  try {
    boxes = await service.run(image);
  } catch (err) {
    console.log(`${name}: FAILED -> ${String(err).slice(0, 300)}`);
    continue;
  }
  const ms = Date.now() - started;

  const seals = boxes.filter((b) => /seal/i.test(String(b.label ?? b.className ?? '')));
  console.log(`\n=== ${name}  ${info.width}x${info.height}  ${ms} ms  boxes=${boxes.length}  seal=${seals.length}`);
  const labelCount = new Map<string, number>();
  for (const b of boxes) {
    const label = String(b.label ?? b.className ?? '?');
    labelCount.set(label, (labelCount.get(label) ?? 0) + 1);
  }
  console.log('  labels:', [...labelCount].map(([k, v]) => `${k}:${v}`).join(', ').slice(0, 200));
  for (const b of seals) {
    console.log(`  SEAL ${JSON.stringify(b).slice(0, 220)}`);
  }

  // The service reports `coordinate: [x1, y1, x2, y2]`.
  const draw = (seals.length ? seals : []).map((b: any) => {
    const c = b.coordinate ?? [];
    const [x1, y1, x2, y2] = (c.length === 4 ? c : [0, 0, 0, 0]).map(Number);
    return `<rect x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}" fill="none" stroke="red" stroke-width="10"/>`;
  });
  if (draw.length) {
    const overlay = await sharp(path).rotate()
      .composite([{ input: Buffer.from(`<svg width="${info.width}" height="${info.height}">${draw.join('')}</svg>`), top: 0, left: 0 }])
      .png().toBuffer();
    const out = join(WORK, `layout-seal-${name.split(' ')[0]}.png`);
    await writeFile(out, overlay);
    console.log('  overlay ->', out);
  }
}
