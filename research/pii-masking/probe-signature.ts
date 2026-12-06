/**
 * Is there a usable signature detector?
 *
 *   SIG_ONNX=/tmp/sig_yolox.onnx bun research/pii-masking/probe-signature.ts
 *
 * The only ready ONNX found on the Hub is `SignatureDetectionGroups/signature-models`
 * (35.8 MB YOLOX). The repo carries no licence and no README, so this probe answers a
 * narrower question first: does the graph produce sane boxes at all, and does it find a
 * handwritten scrawl on a page of printed text?
 *
 * Preprocessing matters and is not documented. Measured on this export: 0–255 RGB gives a
 * 0.69 top score, while 0–1, BGR, and ImageNet-normalised inputs all give <= 0.19 and
 * boxes pinned to the top-left corner.
 */
import { access, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const WORK = join(process.cwd(), 'research', 'pii-masking', '.work');
const MODEL = process.env.SIG_ONNX ?? '/tmp/sig_yolox.onnx';

const ort = await import('onnxruntime-node');
const sharp = (await import('sharp')).default;

await access(MODEL).catch(() => {
  throw new Error(`model not found: ${MODEL} (set SIG_ONNX)`);
});

const session = await ort.InferenceSession.create(await readFile(MODEL));
const SIZE = 640;
const pad = 114;
const THRESHOLD = Number(process.env.SIG_THRESHOLD ?? '0.35');

const grid: Array<[number, number, number]> = [];
for (const stride of [8, 16, 32]) {
  const n = SIZE / stride;
  for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) grid.push([stride, x, y]);
}

const iou = (a: number[], b: number[]): number => {
  const x1 = Math.max(a[0]!, b[0]!), y1 = Math.max(a[1]!, b[1]!);
  const x2 = Math.min(a[2]!, b[2]!), y2 = Math.min(a[3]!, b[3]!);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const areaA = (a[2]! - a[0]!) * (a[3]! - a[1]!);
  const areaB = (b[2]! - b[0]!) * (b[3]! - b[1]!);
  return inter / (areaA + areaB - inter || 1);
};

async function detect(file: string) {
  const meta = await sharp(file).metadata();
  const width = meta.width!;
  const height = meta.height!;
  const scale = SIZE / Math.max(width, height);
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const { data } = await sharp(file).resize(w, h, { fit: 'fill' }).removeAlpha().raw()
    .toBuffer({ resolveWithObject: true });

  const canvas = Buffer.alloc(SIZE * SIZE * 3, pad);
  for (let y = 0; y < h; y += 1) data.copy(canvas, y * SIZE * 3, y * w * 3, y * w * 3 + w * 3);

  const input = new Float32Array(3 * SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i += 1) {
    for (let c = 0; c < 3; c += 1) input[c * SIZE * SIZE + i] = canvas[i * 3 + c]!;
  }

  const output = await session.run({ images: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) });
  const raw = Object.values(output)[0]!.data as Float32Array;

  const boxes: Array<{ box: number[]; score: number }> = [];
  for (let i = 0; i < 8400; i += 1) {
    const score = (raw[i * 6 + 4] as number) * (raw[i * 6 + 5] as number);
    if (score < THRESHOLD) continue;
    const [stride, gx, gy] = grid[i]!;
    const cx = ((raw[i * 6] as number) + gx) * stride;
    const cy = ((raw[i * 6 + 1] as number) + gy) * stride;
    const bw = Math.exp(raw[i * 6 + 2] as number) * stride;
    const bh = Math.exp(raw[i * 6 + 3] as number) * stride;
    boxes.push({ box: [cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2], score });
  }

  boxes.sort((a, b) => b.score - a.score);
  const kept: typeof boxes = [];
  for (const candidate of boxes) {
    if (!kept.some((k) => iou(k.box, candidate.box) > 0.5)) kept.push(candidate);
  }

  // Back to the picture's own pixels: undo the resize, and drop the letterbox padding.
  const toPixel = (b: number[]): number[] => b.map((v) => Math.round(v / scale));
  return { kept: kept.slice(0, 10).map((b) => ({ box: toPixel(b.box), score: b.score })), width, height };
}

for (const name of ['invoice-seal.png', 'invoice-clean.png', 'invoice-thick.png']) {
  const file = join(WORK, name);
  const { kept, width, height } = await detect(file);
  console.log(`\n=== ${name}  ${width}x${height}  ${kept.length} boxes >= ${THRESHOLD}`);
  for (const { box, score } of kept) {
    console.log(`   ${score.toFixed(3)}  [${box.join(',')}]`);
  }
  if (kept.length) {
    const svg = `<svg width="${width}" height="${height}">${kept
      .map(({ box }) => `<rect x="${box[0]}" y="${box[1]}" width="${box[2]! - box[0]!}" height="${box[3]! - box[1]!}" fill="none" stroke="red" stroke-width="8"/>`)
      .join('')}</svg>`;
    const out = await sharp(file).composite([{ input: Buffer.from(svg), top: 0, left: 0 }]).png().toBuffer();
    await writeFile(join(WORK, `sig-${name}`), out);
    console.log('   overlay ->', join(WORK, `sig-${name}`));
  }
}
