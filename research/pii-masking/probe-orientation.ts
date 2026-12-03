/**
 * Does the official doc-orientation model work through the package preset?
 *
 *   DOC_ORI_ONNX=/tmp/doc_ori.onnx bun research/pii-masking/probe-orientation.ts
 *
 * Download first (6.8 MB):
 *   curl -L https://huggingface.co/PaddlePaddle/PP-LCNet_x1_0_doc_ori_onnx/resolve/main/inference.onnx -o /tmp/doc_ori.onnx
 *
 * Four copies of the same page, rotated by a known amount. The question is
 * whether the label names the rotation the picture has, or the rotation needed to
 * undo it — the two differ by a sign, and getting it wrong turns a page upside
 * down instead of right way up.
 */
import { access, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const WORK = join(process.cwd(), 'research', 'pii-masking', '.work');
const MODEL = process.env.DOC_ORI_ONNX ?? '/tmp/doc_ori.onnx';

const { ImageClassificationService, getImageClassificationPresetOptions } = await import('paddleocr');
const ort = await import('onnxruntime-node');
const sharp = (await import('sharp')).default;

await access(MODEL).catch(() => {
  throw new Error(`model not found: ${MODEL} (set DOC_ORI_ONNX)`);
});

const session = await ort.InferenceSession.create(await readFile(MODEL));
const preset = getImageClassificationPresetOptions('PP-LCNet_x1_0_doc_ori');
const service = new (ImageClassificationService as any)(ort, session, preset);
console.log('preset:', JSON.stringify(preset).slice(0, 200));

const source = join(WORK, 'invoice-thick.png');
for (const degrees of [0, 90, 180, 270]) {
  const rotated = await sharp(source).rotate(degrees, { background: 'white' }).png().toBuffer();
  const { data, info } = await sharp(rotated).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const started = Date.now();
  const results = await service.run({ width: info.width, height: info.height, data: new Uint8Array(data) });
  const ms = Date.now() - started;
  const best = results[0];
  console.log(
    `旋转 ${String(degrees).padStart(3)}°  ${info.width}x${info.height}  ${String(ms).padStart(3)} ms  ->  ` +
      `${best ? `${best.label} (${Number(best.score).toFixed(3)})` : 'none'}   all=${JSON.stringify(results.map((r: any) => [r.label, Number(r.score).toFixed(3)]))}`,
  );
  await writeFile(join(WORK, `ori-${degrees}.png`), rotated);
}
