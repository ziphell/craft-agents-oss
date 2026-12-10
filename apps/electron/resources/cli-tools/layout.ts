/**
 * `img-tool layout` — where the page's regions are, read on this machine.
 *
 * PP-DocLayout-S through onnxruntime: it answers the boxes, not the words. The masking
 * path uses every box as the cover skeleton — each region is blocked, with holes only for
 * lines that were read and found clean — so unread ink is still covered by construction.
 * `seal` is the one class with an extra rule: no line inside it is ever kept. The rest of
 * the labels are reported so a caller can decide for itself.
 *
 * The model is fetched, not committed (`bun run fetch:ocr-models`) and staged beside the
 * OCR pair as `models/layout`.
 */

import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'

export const LAYOUT_ENGINE = 'PP-DocLayout-S'

const MODEL_FILE = 'layout.onnx'

export interface LayoutRegion {
  label: string
  score: number
  box: { x: number; y: number; width: number; height: number }
}

export interface LayoutAnswer {
  width: number
  height: number
  boxes: LayoutRegion[]
}

function modelsDir(): string {
  return process.env.CRAFT_LAYOUT_MODELS_DIR?.trim() || join(import.meta.dirname, 'models', 'layout')
}

function missingModel(dir: string): never {
  throw new Error(
    `The layout model is not installed in ${dir}. Run \`bun run fetch:ocr-models\` and rebuild the tools (\`bun run build:cli-tools\`).`,
  )
}

function numberField(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/** The service reports `coordinate: [x1, y1, x2, y2]` for some presets and a box object for others. */
function toBox(raw: unknown): LayoutRegion['box'] | null {
  if (Array.isArray(raw) && raw.length === 4) {
    const [x1, y1, x2, y2] = raw.map(Number)
    if ([x1, y1, x2, y2].every((value) => Number.isFinite(value))) {
      return {
        x: Math.round(x1!),
        y: Math.round(y1!),
        width: Math.round(x2! - x1!),
        height: Math.round(y2! - y1!),
      }
    }
    return null
  }
  if (raw && typeof raw === 'object') {
    const box = raw as Record<string, unknown>
    const x = numberField(box.x)
    const y = numberField(box.y)
    const width = numberField(box.width)
    const height = numberField(box.height)
    if (x !== undefined && y !== undefined && width !== undefined && height !== undefined) {
      return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) }
    }
  }
  return null
}

/** Read the page's regions, in the pixels a viewer shows (EXIF orientation applied). */
export async function readLayout(file: string): Promise<LayoutAnswer> {
  const dir = modelsDir()
  const modelPath = join(dir, MODEL_FILE)
  if (!existsSync(modelPath)) missingModel(dir)

  // Loaded here, not at the top: every other `img-tool` command must not pay for a native
  // runtime and a 4.9 MB model it never touches.
  const [{ ObjectDetectionService, getObjectDetectionPresetOptions }, ort] = await Promise.all([
    import('paddleocr'),
    import('onnxruntime-node'),
  ])

  const modelBuffer = await readFile(modelPath)
  const session = await ort.InferenceSession.create(modelBuffer)
  const preset = getObjectDetectionPresetOptions(LAYOUT_ENGINE)
  // The preset types its runtime narrowly; the runtime object is onnxruntime-node's.
  const service = new (ObjectDetectionService as any)(ort, session, preset)

  const { data, info } = await sharp(file).rotate().removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const results = (await service.run({
    width: info.width,
    height: info.height,
    data: new Uint8Array(data),
  })) as Array<Record<string, unknown>>

  const boxes: LayoutRegion[] = []
  for (const raw of results) {
    const box = toBox(raw.box ?? raw.coordinate ?? raw.bbox)
    if (!box) continue
    const label = String(raw.label ?? raw.className ?? raw.category ?? '')
    if (!label) continue
    boxes.push({ label, score: numberField(raw.score ?? raw.confidence) ?? 0, box })
  }
  return { width: info.width, height: info.height, boxes }
}
