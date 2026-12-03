/**
 * Does the PaddleOCR seal model find a seal when driven on its own?
 *
 *   bun research/pii-masking/probe-seal-detection.ts
 *
 * The `paddleocr` package only runs seal detection inside its PP-Structure
 * pipeline, where a layout model has to label a region "seal" first. That gate is
 * fine for document parsing and useless for redaction, where we want every seal on
 * the page. So this drives the 4.8 MB `PP-OCRv4_mobile_seal_det` ONNX through the
 * package's own `DetectionService`, with the preset it ships for it.
 *
 * Three synthetic pages: colour, greyscale, and one with no seal (the control).
 * Synthetic pages prove the plumbing. They say nothing about recall on a real
 * scan, where ink bleeds, pressure varies and photocopies turn the seal grey.
 */
import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const WORK = join(process.cwd(), 'research', 'pii-masking', '.work');
// Download it first (4.8 MB):
//   curl -L https://huggingface.co/x3zvawq/paddleocr-js-onnx/resolve/main/ppocr_v4_mobile_seal_det/PP-OCRv4_mobile_seal_det_infer.onnx \
//     -o /tmp/seal_det.onnx
const MODEL = process.env.SEAL_DET_ONNX ?? '/tmp/seal_det.onnx';

const { DetectionService, Image, getTextDetectionPresetOptions } = await import('paddleocr');
const ort = await import('onnxruntime-node');
const sharp = (await import('sharp')).default;

await access(MODEL).catch(() => {
  throw new Error(`model not found: ${MODEL} (set SEAL_DET_ONNX)`);
});
const modelBuffer = await readFile(MODEL);
const session = await ort.InferenceSession.create(modelBuffer);
const preset = getTextDetectionPresetOptions('PP-OCRv4_mobile_seal_det');
const service = new DetectionService(ort as any, session as any, preset);

console.log('preset options:', JSON.stringify(preset));

const pages = [
  ['colour', join(WORK, 'invoice-seal.png')],
  ['grey', join(WORK, 'invoice-seal-grey.png')],
  ['thick png', join(WORK, 'invoice-thick.png')],
  ['thick jpg', join(WORK, 'invoice-thick.jpg')],
  ['clean (control)', join(WORK, 'invoice-clean.png')],
] as const;

for (const [name, path] of pages) {
  const { data, info } = await sharp(path).rotate().removeAlpha().raw()
    .toBuffer({ resolveWithObject: true });
  const image = new (Image as any)(info.width, info.height, 3, new Uint8Array(data));

  const started = Date.now();
  let boxes: any[] = [];
  try {
    boxes = await service.run(image as any);
  } catch (err) {
    console.log(`${name}: FAILED -> ${String(err).slice(0, 200)}`);
    continue;
  }
  const ms = Date.now() - started;

  console.log(`\n=== ${name}  ${info.width}x${info.height}  ${ms} ms  boxes=${boxes.length}`);
  for (const b of boxes.slice(0, 6)) {
    const area = ((b.width * b.height) / (info.width * info.height) * 100).toFixed(1);
    console.log(`   x=${Math.round(b.x)} y=${Math.round(b.y)} w=${Math.round(b.width)} h=${Math.round(b.height)}  (${area}% of page)`);
  }

  // Draw the boxes beside the page so the result can be looked at, not just counted.
  if (boxes.length) {
    const overlay = await sharp(path).rotate()
      .composite([{
        input: Buffer.from(
          `<svg width="${info.width}" height="${info.height}">${
            boxes.map((b) => `<rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" `
              + 'fill="none" stroke="#00c853" stroke-width="6"/>').join('')
          }</svg>`,
        ),
        top: 0,
        left: 0,
      }])
      .png()
      .toBuffer();
    const out = join(WORK, `seal-boxes-${name.split(' ')[0]}.png`);
    await (await import('node:fs/promises')).writeFile(out, overlay);
    console.log('   overlay ->', out);
  }
}
