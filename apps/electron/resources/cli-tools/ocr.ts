/**
 * `img-tool text` — the words on a picture, read on this machine.
 *
 * PP-OCRv6 (tiny) through onnxruntime: detection finds the lines, recognition reads them. The
 * models are not in git; `bun run fetch:ocr-models` stages them under `cli-tools/models/ocr`, and
 * `bun run build:cli-tools` copies them beside the bundle as `dist/models/ocr`.
 *
 * This is **reading** a picture, not understanding one: every character, the box it sits in, and
 * how sure the model is. What the picture means is still `call_llm`'s question — a model that can
 * see answers that, and it cannot be audited character by character the way this can.
 */

import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { unturnBox } from '@craft-agent/shared/masking/text-geometry'

/** Named in the answer, so a caller can tell which engine produced the words. */
export const OCR_ENGINE = 'PP-OCRv6_tiny'

const MODEL_FILES = ['det.onnx', 'rec.onnx', 'dict.txt', 'textline.onnx', 'doc_ori.onnx'] as const

/**
 * A line that is upside down, in the picture.
 *
 * `PP-LCNet_x0_25_textline_ori` answers one question per detected crop: 0° or 180°? It is worth
 * its megabyte because the alternative for a sideways or inverted line is not "a worse guess" but
 * "a line nobody can trust": recognition reads upside-down glyphs as a handful of unrelated
 * characters at low confidence, and the masking layer then has to throw the whole line away.
 * It is applied before recognition, on the crop, so the text and the box both come out upright.
 */
export type LineOrientation = '0' | '180'

/** How the page itself was lying, read as the turn applied to make it upright. */
export type PageOrientation = '0' | '90' | '180' | '270'

/**
 * `--max-side`'s default, and why it is not the preset's own.
 *
 * The `PP-OCRv6_tiny` preset resizes with `limitType: "min"` / `maxSideLength: 736`: a picture
 * whose short side is under 736 is **scaled up** until it reaches it. On a 1920×1080 screenshot
 * that leaves the detection input at the picture's own size — four times the pixels of 960×540.
 * Measured on one 1080p screenshot: 562–629 ms / 729 MB at the preset default, 269–330 ms / 397 MB
 * with `max` / 960, and the same words. `--max-side` is the way out when the text is very small.
 */
export const DEFAULT_MAX_SIDE = 960

/** A line of words, with the rectangle it was found in. */
export interface OcrLine {
  text: string
  confidence: number
  box: { x: number; y: number; width: number; height: number }
  /**
   * How the crop was found: `180` means it was printed upside down and turned before reading.
   *
   * The library's own `label` reports the class *after* its correction, so it reads `0` for a line
   * that came in inverted — the fact a caller needs is `rotated`, and that is what this reports.
   */
  orientation?: { found: LineOrientation; score: number }
}

export interface OcrAnswer {
  text: string
  lines: OcrLine[]
  /**
   * The turn that was applied to the page before anything was read, and how confident the
   * choice was. It is the turn taken, not the angle the page was found at — applying either by
   * 180° gives upright text, so only the applied one is ever acted on.
   *
   * `width`/`height` and every box describe the **turned** picture, which is the one a reader sees.
   * `0` with no entry means the page was already upright (or the classifier was not consulted).
   */
  pageOrientation?: { applied: PageOrientation; score: number }
  /** Dimensions after EXIF orientation is applied — the pixels the boxes refer to. */
  width: number
  height: number
}

/** Where the models are: beside the bundle, unless the caller points somewhere else. */
function modelsDir(): string {
  return process.env.CRAFT_OCR_MODELS_DIR?.trim() || join(import.meta.dirname, 'models', 'ocr')
}

const missingModels = (dir: string): never => {
  throw new Error(
    `OCR models are not installed in ${dir}. Run \`bun run fetch:ocr-models\` and rebuild the tools (\`bun run build:cli-tools\`).`,
  )
}

/**
 * Read the words on `file`.
 *
 * The picture goes in as pixels straight from sharp — no second image decoder — and the answer is
 * per detected box, in reading order, so a caller can say where a line was as well as what it says.
 *
 * `rotate()` with no angle applies the EXIF orientation before the pixels are read. A phone photo
 * is often stored sideways with `Orientation=6/8`; without this the detector sees a picture lying
 * on its side, recognition reads vertical strips as if they were lines, and the boxes describe
 * pixels nobody looking at the photo would recognise. Everything returned is in the displayed
 * orientation — the same one a viewer (and the app's preview) shows.
 */
export async function readText(
  file: string,
  options: { maxSide?: number; precise?: boolean } = {},
): Promise<OcrAnswer> {
  const dir = modelsDir()
  // `textline.onnx` is only read by the masking path (`--precise`). A plain read must not
  // require it — or fail when it is missing — just because it ships beside the others.
  for (const name of MODEL_FILES) {
    if (name === 'textline.onnx' && options.precise !== true) continue
    if (!existsSync(join(dir, name))) missingModels(dir)
  }

  // Both are imported here, not at the top: every other command (`resize`, `info`, …) must not pay
  // for a native runtime it never touches.
  const [{ PaddleOcrService }, ort] = await Promise.all([import('paddleocr'), import('onnxruntime-node')])

  const toArrayBuffer = (buffer: Buffer): ArrayBuffer =>
    buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer

  const [detModel, recModel, dictionary, docOriModel, textlineModel] = await Promise.all([
    readFile(join(dir, 'det.onnx')),
    readFile(join(dir, 'rec.onnx')),
    readFile(join(dir, 'dict.txt'), 'utf-8'),
    readFile(join(dir, 'doc_ori.onnx')),
    // Not read, and no session created, unless the caller asked for per-line correction.
    options.precise === true ? readFile(join(dir, 'textline.onnx')) : Promise.resolve(undefined),
  ])

  // A phone photo lying on its side is not "hard to read", it is a page turned 90°: detection finds
  // vertical strips, recognition reads them as unrelated glyphs, and every box is in the wrong
  // frame. Four classes, one pass, applied to the pixels before detection so the frame is settled
  // once instead of per line.
  // One decode: the page's turn is decided from this buffer, the same buffer is turned, and the
  // same pixels are recognised. Decoding twice was a hundred milliseconds a picture for the
  // privilege of two answers to one question.
  const decoded = await sharp(file).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const upright: Picture = {
    data: decoded.data,
    width: decoded.info.width,
    height: decoded.info.height,
    channels: decoded.info.channels,
  }
  const page = await readPageTurn(upright, { ort, model: docOriModel, ab: toArrayBuffer })

  const service = await PaddleOcrService.createInstance({
    // `paddleocr` types `ort` against its own narrow `OrtModule` (a `create(modelBuffer)` session
    // shape); onnxruntime-node's module is that object, with wider overloads. The cast is the
    // difference between the two declarations, not between two runtimes.
    ort: ort as unknown as NonNullable<Parameters<typeof PaddleOcrService.createInstance>[0]>['ort'],
    modelPreset: 'PP-OCRv6_tiny',
    detection: {
      modelBuffer: toArrayBuffer(detModel),
      limitType: 'max',
      maxSideLength: Math.max(320, options.maxSide ?? DEFAULT_MAX_SIDE),
    },
    recognition: {
      modelBuffer: toArrayBuffer(recModel),
      charactersDictionary: dictionary.trimEnd().split(/\r?\n/),
    },
    // Per-line correction is **off by default**: on ordinary input (screenshots, upright scans)
    // every line is already upright, and this costs 6 ms per line — half a second on a dense page
    // for an answer nobody needed.
    //
    // It is worth that price in one place: a page whose lines disagree with each other (an inserted
    // sheet fed upside down). There, a line read as plausible garbage keeps its ink out of the
    // masking decision, and the PII in it goes out in the picture. `precise` is how the masking
    // path asks for that protection; nobody else pays for it — without the flag the model is not
    // read at all (see above), so a plain read creates no session for it either.
    ...(textlineModel
      ? { textlineOrientation: { modelBuffer: toArrayBuffer(textlineModel), enabled: true } }
      : {}),
  })

  const info = page.angle === 0 ? upright : await turnPicture(upright, page.angle)
  const results = await service.recognize({
    width: info.width,
    height: info.height,
    data: new Uint8Array(info.data),
  })

  // Turning is for reading. Every box goes home to the frame the picture is stored in, so a caller
  // that draws on the original bytes — the masking path does exactly that — is not handed
  // coordinates of a picture it does not have.
  const home = (box: { x: number; y: number; width: number; height: number }) =>
    page.angle === 0
      ? box
      : unturnBox(box, page.angle, info.width, info.height)

  const round = (value: number): number => Math.round(value * 10_000) / 10_000
  return {
    text: service.processRecognition(results).text,
    lines: results.map((line) => ({
      text: line.text,
      confidence: round(line.confidence),
      box: (() => {
        const box = home(line.box)
        return {
          x: Math.round(box.x),
          y: Math.round(box.y),
          width: Math.round(box.width),
          height: Math.round(box.height),
        }
      })(),
      orientation: line.textlineOrientation
        ? {
            found: line.textlineOrientation.rotated ? '180' : '0',
            score: round(line.textlineOrientation.score),
          }
        : undefined,
    })),
    // The stored picture's own size: the boxes above are in that frame.
    width: upright.width,
    height: upright.height,
    pageOrientation: page.angle === 0 ? undefined : { applied: page.angle, score: page.score },
  }
}

/** A decoded picture: RGBA bytes and their dimensions. */
interface Picture {
  data: Buffer
  width: number
  height: number
  channels: number
}

const CHANNELS = [1, 2, 3, 4] as const;

const toPicture = (picture: Picture) =>
  sharp(picture.data, {
    raw: {
      width: picture.width,
      height: picture.height,
      channels: (CHANNELS.includes(picture.channels as 1 | 2 | 3 | 4) ? picture.channels : 4) as 1 | 2 | 3 | 4,
    },
  });

async function turnPicture(picture: Picture, angle: 0 | 90 | 180 | 270): Promise<Picture> {
  if (angle === 0) return picture;
  const { data, info } = await toPicture(picture).rotate(angle).raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
}

/** A page is taller than it is wide; a strip is not. */
const PAGE_ASPECT = 1050 / 820

/**
 * The picture to classify, framed the way the classifier expects.
 *
 * It reads **layout** — margins, a header above and a footer below, the rhythm of line spacing —
 * and not the shape of a glyph. A cropped line has none of that: measured on a single inverted
 * line, the classifier answered `0` with 0.431 as it came, and `180` with 0.921 once the same
 * pixels were pasted onto a page-shaped white sheet. Nothing about the text changed; only the
 * frame did. So a strip is framed before it is judged, and a page is judged as it is.
 */
async function shapeForPage(picture: Picture): Promise<Picture> {
  const aspect = picture.width / picture.height;
  if (aspect >= 0.65 && aspect <= 1.55) return picture;

  const canvas = { width: 820, height: Math.round(820 * PAGE_ASPECT) };
  const content = await toPicture(picture)
    .rotate()
    .resize({
      width: Math.round(canvas.width * 0.94),
      height: Math.round(canvas.height * 0.85),
      fit: 'inside',
    })
    .png()
    .toBuffer();
  const padded = await sharp({ create: { ...canvas, channels: 3, background: '#ffffff' } })
    .composite([{ input: content, top: Math.round(canvas.height * 0.07), left: Math.round(canvas.width * 0.03) }])
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: padded.data, width: padded.info.width, height: padded.info.height, channels: padded.info.channels };
}

/**
 * Which way the page is lying, as the turn that makes it upright.
 *
 * The classifier wants a small square, not the page: it is the same 224-ish input however large
 * the picture is, so the decode is a thumbnail. `rotate()` with no angle applies the EXIF tag
 * first, so a photo whose phone already said "sideways" is not turned twice.
 */
async function readPageTurn(
  picture: Picture,
  deps: {
    ort: unknown
    model: Buffer
    ab: (buffer: Buffer) => ArrayBuffer
  },
): Promise<{ angle: 0 | 90 | 180 | 270; score: number }> {
  const { ImageClassificationService } = await import('paddleocr')
  const runtime = deps.ort as {
    InferenceSession: { create: (buffer: ArrayBuffer) => Promise<unknown> }
  }
  const session = await runtime.InferenceSession.create(deps.ab(deps.model))
  const classifier = new ImageClassificationService(
    // The library types its own `OrtModule`; onnxruntime-node's module is that object with wider
    // overloads — the same cast the OCR service needs, for the same reason.
    deps.ort as never,
    session as never,
    { labels: ['0', '90', '180', '270'], topK: 1 },
  )
  const shaped = await shapeForPage(picture)
  // Four candidates, one verdict: whichever turn makes the classifier say "upright" with the most
  // confidence is the turn to apply. Reading the label and trusting it was wrong for strips —
  // the four classes are defined on page frames, and a padded strip answers the question with a
  // different rotational sense than a page does. Four passes cost ~40 ms against detection and
  // recognition's several hundred, and they remove the direction question entirely.
  let best = { angle: 0 as 0 | 90 | 180 | 270, score: -1 }
  // The candidates are classified on a small copy: a turn and a stretch commute when the target is
  // square, so rotating 384-wide is the same question as rotating full-size, at a fraction of it.
  for (const turn of [0, 90, 180, 270] as const) {
    const turned = await turnPicture(shaped, turn)
    const { data, info } = await toPicture(turned)
      .resize(384, 384, { fit: 'fill' })
      .raw()
      .toBuffer({ resolveWithObject: true })
    const [answer] = await classifier.run({
      width: info.width,
      height: info.height,
      data: new Uint8Array(data),
    })
    if (!answer) continue
    const score = answer.label === '0' ? answer.score : 1 - answer.score
    if (score > best.score) best = { angle: turn, score: answer.label === '0' ? answer.score : 1 - answer.score }
  }
  return best
}
