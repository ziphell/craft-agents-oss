import { afterEach, describe, expect, test } from 'bun:test'
import { clearCompositionCaches, drawComposition, type Picture } from '../canvas-compositor.ts'
import type { RenderClip } from '../render-clips.ts'

/**
 * A tiny software canvas for the one thing the recorder used by the golden test cannot do: hold
 * pixels. drawComposition paints the clip into its layer, keys the layer, and composites it onto
 * the frame — this painter runs that whole path so a keyed frame is checked by its pixels.
 */
function createSoftwareCanvas(width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4)
  interface State {
    fill: [number, number, number]
    alpha: number
    composite: string
    filter: string
    tx: number
    ty: number
  }
  const state: State = { fill: [0, 0, 0], alpha: 1, composite: 'source-over', filter: 'none', tx: 0, ty: 0 }
  const stack: State[] = []
  const parseColor = (css: string): [number, number, number] => {
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(css.trim())
    if (!hex) return [0, 0, 0]
    const raw = hex[1]!
    const full = raw.length === 3 ? [...raw].map((c) => c + c).join('') : raw
    return [
      parseInt(full.slice(0, 2), 16),
      parseInt(full.slice(2, 4), 16),
      parseInt(full.slice(4, 6), 16),
    ]
  }
  const paintPixel = (px: number, py: number, r: number, g: number, b: number, a: number) => {
    if (px < 0 || py < 0 || px >= width || py >= height) return
    const i = (py * width + px) * 4
    const srcA = a
    const dstA = data[i + 3]! / 255
    const outA = srcA + dstA * (1 - srcA)
    if (outA <= 0) {
      data.fill(0, i, i + 4)
      return
    }
    let sr = r
    let sg = g
    let sb = b
    if (state.composite === 'multiply') {
      sr = r * (data[i]! / 255)
      sg = g * (data[i + 1]! / 255)
      sb = b * (data[i + 2]! / 255)
    }
    data[i] = (sr * srcA + data[i]! * dstA * (1 - srcA)) / outA
    data[i + 1] = (sg * srcA + data[i + 1]! * dstA * (1 - srcA)) / outA
    data[i + 2] = (sb * srcA + data[i + 2]! * dstA * (1 - srcA)) / outA
    data[i + 3] = outA * 255
  }
  const ctx = {
    get canvas() {
      return fake
    },
    get fillStyle() {
      return state.fill as unknown as string
    },
    set fillStyle(value: string) {
      state.fill = parseColor(String(value))
    },
    get globalAlpha() {
      return state.alpha
    },
    set globalAlpha(value: number) {
      state.alpha = value
    },
    get globalCompositeOperation() {
      return state.composite
    },
    set globalCompositeOperation(value: string) {
      state.composite = value
    },
    get filter() {
      return state.filter
    },
    set filter(value: string) {
      state.filter = value
    },
    save() {
      stack.push({ ...state, fill: [...state.fill] as [number, number, number] })
    },
    restore() {
      const previous = stack.pop()
      if (previous) Object.assign(state, previous)
    },
    translate(x: number, y: number) {
      state.tx += x
      state.ty += y
    },
    rotate() {},
    scale() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    closePath() {},
    clip() {},
    fill() {},
    stroke() {},
    fillRect(x: number, y: number, w: number, h: number) {
      if (state.composite !== 'source-over') return
      const [r, g, b] = state.fill
      const left = Math.round(x + state.tx)
      const top = Math.round(y + state.ty)
      for (let py = top; py < top + Math.round(h); py += 1) {
        for (let px = left; px < left + Math.round(w); px += 1) {
          paintPixel(px, py, r, g, b, state.alpha)
        }
      }
    },
    clearRect(x: number, y: number, w: number, h: number) {
      for (let py = Math.max(0, y); py < Math.min(height, y + h); py += 1) {
        for (let px = Math.max(0, x); px < Math.min(width, x + w); px += 1) {
          const i = (py * width + px) * 4
          data.fill(0, i, i + 4)
        }
      }
    },
    drawImage(source: { width: number; height: number; data: Uint8ClampedArray }, dx = 0, dy = 0) {
      const sx = Math.round(dx)
      const sy = Math.round(dy)
      for (let py = 0; py < source.height; py += 1) {
        for (let px = 0; px < source.width; px += 1) {
          const i = (py * source.width + px) * 4
          const a = source.data[i + 3]! / 255
          if (a > 0) {
            paintPixel(px + sx, py + sy, source.data[i]!, source.data[i + 1]!, source.data[i + 2]!, a * state.alpha)
          }
        }
      }
    },
    getImageData(_x: number, _y: number, w: number, h: number) {
      return { data: new Uint8ClampedArray(data), width: w, height: h }
    },
    putImageData(image: { data: Uint8ClampedArray }) {
      data.set(image.data)
    },
  }
  const fake = { width, height, data }
  return { canvas: fake, ctx: ctx as unknown as CanvasRenderingContext2D }
}

const OriginalOffscreenCanvas = (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas

afterEach(() => {
  ;(globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = OriginalOffscreenCanvas
  clearCompositionCaches()
})

/** A 4×2 picture: left half the screen colour, right half a subject colour. */
const screenPicture: Picture = {
  width: 4,
  height: 2,
  draw(target, x, y, width, height) {
    target.save()
    target.fillStyle = '#00ff00'
    target.fillRect(x, y, width / 2, height)
    target.fillStyle = '#d02020'
    target.fillRect(x + width / 2, y, width / 2, height)
    target.restore()
  },
}

const pixelAt = (data: Uint8ClampedArray, x: number, y: number) =>
  Array.from(data.slice((y * 4 + x) * 4, (y * 4 + x) * 4 + 4))

const clipWithKey = (key: RenderClip['effect'], extra: Partial<RenderClip> = {}): RenderClip => ({
  path: 'assets/screen.png',
  in: 0,
  duration: 2,
  start: 0,
  kind: 'image',
  track: 0,
  ...(key ? { effect: key } : {}),
  ...extra,
})

async function render(
  clips: RenderClip[],
  options: { background?: 'black' | 'transparent'; picture?: Picture } = {},
) {
  const software = createSoftwareCanvas(4, 2)
  const layer = createSoftwareCanvas(4, 2)
  ;(globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = class FakeOffscreenCanvas {
    width: number
    height: number
    constructor(width: number, height: number) {
      this.width = width
      this.height = height
    }
    getContext() {
      return layer.ctx
    }
    get data() {
      return layer.canvas.data
    }
  }
  clearCompositionCaches()
  await drawComposition({
    ctx: software.ctx,
    canvas: { width: 4, height: 2 },
    clips,
    overlays: [],
    time: 0.5,
    pictureOf: () => options.picture ?? screenPicture,
    overlayPictureOf: () => null,
    ...(options.background ? { background: options.background } : {}),
  })
  return software.canvas.data
}

/** A 4×2 picture with a 2×2 red subject in the middle columns and transparent sides. */
const centeredPicture: Picture = {
  width: 4,
  height: 2,
  draw(target, x, y, width, height) {
    target.save()
    target.fillStyle = '#d02020'
    target.fillRect(x + width / 4, y, width / 2, height)
    target.restore()
  },
}

describe('drawComposition chroma key', () => {
  test('cuts the screen colour to the ground while keeping the subject', async () => {
    const frame = await render([
      clipWithKey({ key: { color: '#00ff00', similarity: 0.25, softness: 0.1, spill: 0.5 } }),
    ])
    // The left half was the screen colour: keyed out, so the black ground shows through.
    expect(pixelAt(frame, 0, 0)).toEqual([0, 0, 0, 255])
    // The right half is the subject: kept as painted.
    expect(pixelAt(frame, 3, 0)).toEqual([208, 32, 32, 255])
  })

  test('without a key the same clip paints the screen colour through', async () => {
    const frame = await render([clipWithKey(undefined)])
    expect(pixelAt(frame, 0, 0)).toEqual([0, 255, 0, 255])
    expect(pixelAt(frame, 3, 0)).toEqual([208, 32, 32, 255])
  })

  test('a clip that needs a layer still blends with the frame (multiply over black → black)', async () => {
    // The layer path paints into a transparent scratch canvas. If the blend mode were applied
    // there it would be lost, and the red subject would stay red over the black ground.
    const frame = await render([
      clipWithKey(
        { key: { color: '#00ff00', similarity: 0.25, softness: 0.1, spill: 0.5 } },
        { blendMode: 'multiply' },
      ),
    ])
    expect(pixelAt(frame, 0, 0)).toEqual([0, 0, 0, 255])
    expect(pixelAt(frame, 3, 0)).toEqual([0, 0, 0, 255])
  })
})

describe('drawComposition transparent ground and outline', () => {
  test('transparent ground keeps the keyed area at alpha 0', async () => {
    const frame = await render(
      [clipWithKey({ key: { color: '#00ff00', similarity: 0.25, softness: 0.1, spill: 0.5 } })],
      { background: 'transparent' },
    )
    expect(pixelAt(frame, 0, 0)).toEqual([0, 0, 0, 0])
    expect(pixelAt(frame, 3, 0)).toEqual([208, 32, 32, 255])
  })

  test('outline strokes the silhouette behind the picture on a transparent ground', async () => {
    const frame = await render([clipWithKey({ outline: { color: '#ffffff', width: 1 } })], {
      background: 'transparent',
      picture: centeredPicture,
    })
    // Columns 0 and 3 are one pixel from the subject: half-alpha white stroke.
    expect(pixelAt(frame, 0, 0)).toEqual([255, 255, 255, 128])
    expect(pixelAt(frame, 3, 0)).toEqual([255, 255, 255, 128])
    // The subject itself is untouched and opaque.
    expect(pixelAt(frame, 1, 0)).toEqual([208, 32, 32, 255])
  })

  test('key and outline run in one layer pass with the same result', async () => {
    // Inner green screen is cut, the red subject survives and gets a stroke around its silhouette.
    const keyed = await render(
      [
        clipWithKey({
          key: { color: '#00ff00', similarity: 0.25, softness: 0.1, spill: 0.5 },
          outline: { color: '#ffffff', width: 1 },
        }),
      ],
      { background: 'transparent' },
    )
    expect(pixelAt(keyed, 0, 0)).toEqual([0, 0, 0, 0])
    // One pixel from the subject with width 1: half-alpha outer edge of the stroke.
    expect(pixelAt(keyed, 1, 0)).toEqual([255, 255, 255, 128])
    expect(pixelAt(keyed, 2, 0)).toEqual([208, 32, 32, 255])
    expect(pixelAt(keyed, 3, 0)).toEqual([208, 32, 32, 255])
  })
})
