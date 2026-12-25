import { describe, expect, test } from 'bun:test'
import {
  clearCompositionCaches,
  drawComposition,
  drawShapeOverlay,
  drawTextOverlay,
  layoutText,
  wrapLines,
} from '../canvas-compositor.ts'
import type { EditOverlay, TextStyle } from '../overlay.ts'
import { timelineFontCss } from '../fonts.ts'

/** Stand-in for the loaded-font resolver; production callers pass `loadedFontFamilyCss`. */
const testFontFamily = (family: string | undefined): string => timelineFontCss(family)

/** Records the words painted, which is all a text overlay is asked to produce. */
function fakeContext() {
  const drawn: string[] = []
  const ctx = {
    save() {},
    restore() {},
    fillRect() {},
    translate() {},
    scale() {},
    rotate() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    closePath() {},
    clip() {},
    fill() {},
    stroke() {},
    measureText(text: string) {
      return { width: text.length * 10 }
    },
    fillText(text: string) {
      drawn.push(text)
    },
    strokeText() {},
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, drawn }
}

async function paint(overlay: EditOverlay): Promise<string[]> {
  const { ctx, drawn } = fakeContext()
  await drawComposition({
    ctx,
    canvas: { width: 1080, height: 1920 },
    clips: [],
    overlays: [overlay],
    time: 0.5,
    pictureOf: () => null,
    overlayPictureOf: () => null,
    fontFamilyOf: testFontFamily,
  })
  return drawn
}

describe('drawComposition picture tracks', () => {
  test('paints every visible picture track bottom-to-top and keeps lower tracks visible through gaps', async () => {
    const painted: string[] = []
    const { ctx } = fakeContext()
    const clips = [
      { path: 'lower', in: 0, duration: 6, start: 0, kind: 'video' as const, track: 0 },
      { path: 'upper-a', in: 0, duration: 2, start: 0, kind: 'video' as const, track: 1 },
      { path: 'upper-b', in: 0, duration: 2, start: 4, kind: 'video' as const, track: 1 },
    ]
    const pictureOf = (clip: { path: string }) => ({
      width: 100,
      height: 100,
      draw: () => {
        painted.push(clip.path)
      },
    })
    const compose = (time: number) =>
      drawComposition({
        ctx,
        canvas: { width: 100, height: 100 },
        clips,
        overlays: [],
        time,
        pictureOf,
        overlayPictureOf: () => null,
      })

    await compose(1)
    expect(painted).toEqual(['lower', 'upper-a'])
    painted.length = 0
    await compose(3)
    expect(painted).toEqual(['lower'])
    painted.length = 0
    await compose(5)
    expect(painted).toEqual(['lower', 'upper-b'])
  })
})

describe('drawComposition motion buffering', () => {
  test('writes a motion frame straight onto the target canvas when the back buffer is off', async () => {
    const Original = (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas
    let created = 0
    class FakeOffscreenCanvas {
      width: number
      height: number
      constructor(width: number, height: number) {
        this.width = width
        this.height = height
        created += 1
      }
      getContext() {
        return richContext({ fills: 0, blits: 0 })
      }
    }
    ;(globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = FakeOffscreenCanvas
    let released = 0
    try {
      const overlay = {
        id: 'motion-1',
        kind: 'motion' as const,
        start: 0,
        duration: 4,
      } satisfies Partial<EditOverlay>
      const compose = (bufferMotion?: boolean) =>
        drawComposition({
          ctx: richContext({ fills: 0, blits: 0 }),
          canvas: { width: 160, height: 90 },
          clips: [],
          overlays: [overlay as EditOverlay],
          time: 0.5,
          pictureOf: () => null,
          overlayPictureOf: () => null,
          motionOf: () => ({
            width: 160,
            height: 90,
            draw() {},
            release: () => {
              released += 1
            },
          }),
          ...(bufferMotion === undefined ? {} : { bufferMotion }),
        })

      await compose(false)
      expect(created).toBe(0)
      expect(released).toBe(1)

      await compose()
      expect(created).toBe(1)
      expect(released).toBe(2)
    } finally {
      if (Original === undefined) {
        delete (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas
      } else {
        ;(globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = Original
      }
      clearCompositionCaches()
    }
  })
})

describe('drawComposition overlays', () => {
  test('paints a caption cue as text', async () => {
    const drew = await paint({
      id: 'caption-1',
      kind: 'caption',
      text: '字幕',
      start: 0,
      duration: 2,
      preset: 'subtitle',
    })
    expect(drew).toEqual(['字幕'])
  })

  test('refuses to paint text when no loaded-font resolver is supplied', async () => {
    const { ctx } = fakeContext()
    await expect(
      drawComposition({
        ctx,
        canvas: { width: 1080, height: 1920 },
        clips: [],
        overlays: [{ id: 'text-1', kind: 'text', text: '标题', start: 0, duration: 2 }],
        time: 0.5,
        pictureOf: () => null,
        overlayPictureOf: () => null,
      }),
    ).rejects.toThrow('cannot be drawn without a loaded project font')
  })

  test('still paints a text overlay', async () => {
    const drew = await paint({
      id: 'text-1',
      kind: 'text',
      text: '标题',
      start: 0,
      duration: 2,
      preset: 'subtitle',
    })
    expect(drew).toEqual(['标题'])
  })

  test('vertical typesetting paints characters top-to-bottom and columns right-to-left', async () => {
    const drew = await paint({
      id: 'text-v',
      kind: 'text',
      text: '你好\n世界',
      start: 0,
      duration: 2,
      preset: 'title',
      style: { typesetting: 'vertical', underline: { width: 2, offset: 4 } },
    })
    expect(drew).toEqual(['你', '好', '世', '界'])
  })
})

/** A context whose text is half the current font size per character, and that records painted lines. */
function measuredContext() {
  let font = ''
  const painted: string[] = []
  const ctx = {
    get font() {
      return font
    },
    set font(value: string) {
      font = value
    },
    save() {},
    restore() {},
    fillRect() {},
    translate() {},
    scale() {},
    rotate() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    closePath() {},
    clip() {},
    fill() {},
    measureText(text: string) {
      const size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 20)
      return { width: text.length * size * 0.5 }
    },
    fillText(text: string) {
      painted.push(text)
    },
    strokeText() {},
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, painted }
}

describe('text autofit', () => {
  test('balanced wrapping keeps the last line from being a single orphan character', () => {
    const { ctx } = measuredContext()
    const lines = wrapLines(ctx, '甲乙丙丁戊己庚辛壬癸子丑寅', 120)
    expect(lines).toEqual(['甲乙丙丁戊己庚', '辛壬癸子丑寅'])
  })

  test('never splits a Latin word across lines', () => {
    const { ctx } = measuredContext()
    expect(wrapLines(ctx, 'hello world', 55)).toEqual(['hello', 'world'])
  })

  test('shrinks the font only when the text would overflow the box height', () => {
    const { ctx } = measuredContext()
    const style: TextStyle = { fontSize: 100, lineHeight: 1.2, color: '#fff' }
    const layout = layoutText(ctx, '一二三四五六七八', style, { width: 200, height: 160 })
    expect(layout.fontSize).toBeLessThan(100)
    expect(layout.fontSize).toBeGreaterThanOrEqual(60)
    expect(layout.lines.join('')).toBe('一二三四五六七八')
    expect(layout.lines.length * layout.lineHeight).toBeLessThanOrEqual(160.01)
  })

  test('prefers two lines for subtitles, shrinking to fit them', () => {
    const { ctx } = measuredContext()
    const style: TextStyle = { fontSize: 50, lineHeight: 1.2, color: '#fff' }
    const text = '字幕内容比较长需要自动缩小字号并均衡断行'
    const layout = layoutText(ctx, text, style, { width: 200, height: 600 }, 2)
    expect(layout.lines.length).toBe(2)
    expect(layout.fontSize).toBeLessThan(50)
    expect(layout.lines.join('')).toBe(text)
  })

  test('text without a fontFamily defaults to 思源黑体 (Noto Sans SC)', () => {
    const { ctx } = measuredContext()
    drawTextOverlay(
      ctx,
      { id: 'text-1', kind: 'text', text: '标题', start: 0, duration: 2 },
      { width: 1080, height: 1920 },
      0,
      testFontFamily,
    )
    expect(ctx.font).toContain('Noto Sans SC')
  })

  test('renders fontWeight, letterSpacing, gradient fill and background primitives', () => {
    const stops: Array<Array<[number, string]>> = []
    const fills: unknown[] = []
    const strokes: string[] = []
    let font = ''
    let letterSpacing = ''
    let fillStyle: unknown = ''
    let strokeStyle = ''
    const ctx = {
      get font() {
        return font
      },
      set font(value: string) {
        font = value
      },
      get letterSpacing() {
        return letterSpacing
      },
      set letterSpacing(value: string) {
        letterSpacing = value
      },
      get fillStyle() {
        return fillStyle
      },
      set fillStyle(value: unknown) {
        fillStyle = value
      },
      get strokeStyle() {
        return strokeStyle
      },
      set strokeStyle(value: string) {
        strokeStyle = value
      },
      save() {},
      restore() {},
      fillRect() {},
      translate() {},
      scale() {},
      rotate() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      quadraticCurveTo() {},
      closePath() {},
      clip() {},
      fill() {
        fills.push(fillStyle)
      },
      stroke() {
        strokes.push(strokeStyle)
      },
      measureText(text: string) {
        return { width: text.length * 20 }
      },
      fillText() {},
      strokeText() {},
      createLinearGradient() {
        const record: Array<[number, string]> = []
        stops.push(record)
        return {
          addColorStop(offset: number, color: string) {
            record.push([offset, color])
          },
        }
      },
    } as unknown as CanvasRenderingContext2D
    drawTextOverlay(
      ctx,
      {
        id: 'styled',
        kind: 'text',
        text: '花字',
        start: 0,
        duration: 2,
        preset: 'title',
        style: {
          fontWeight: 900,
          letterSpacing: 4,
          gradient: { angle: 180, colors: ['#fff', '#000'] },
          backgroundGradient: { angle: 90, colors: ['#111', '#222'] },
          backgroundRadius: 18,
          backgroundStroke: { width: 3, color: '#ff0000' },
        },
      },
      { width: 1080, height: 1920 },
      0,
      testFontFamily,
    )
    expect(ctx.font).toContain('900 96px')
    expect(ctx.letterSpacing).toBe('4px')
    expect(stops).toHaveLength(2)
    expect(stops).toContainEqual([
      [0, '#fff'],
      [1, '#000'],
    ])
    expect(stops).toContainEqual([
      [0, '#111'],
      [1, '#222'],
    ])
    expect(strokes).toContain('#ff0000')
    expect(fills.every((value) => typeof value === 'object' && value !== null)).toBe(true)
  })

  test('applies block rotation, hard shadow offsets and underline', () => {
    const rotations: number[] = []
    const strokes: string[] = []
    let fillCount = 0
    let shadowX = 0
    let shadowY = 0
    let strokeStyle = ''
    const ctx = {
      font: '',
      letterSpacing: '',
      fillStyle: '',
      get strokeStyle() {
        return strokeStyle
      },
      set strokeStyle(value: string) {
        strokeStyle = value
      },
      shadowColor: '',
      shadowBlur: 0,
      get shadowOffsetX() {
        return shadowX
      },
      set shadowOffsetX(value: number) {
        shadowX = value
      },
      get shadowOffsetY() {
        return shadowY
      },
      set shadowOffsetY(value: number) {
        shadowY = value
      },
      save() {},
      restore() {},
      fillRect() {},
      fill() {},
      translate() {},
      scale() {},
      rotate(angle: number) {
        rotations.push(angle)
      },
      beginPath() {},
      moveTo() {},
      lineTo() {},
      quadraticCurveTo() {},
      closePath() {},
      clip() {},
      measureText(text: string) {
        return { width: text.length * 20 }
      },
      fillText() {
        fillCount += 1
      },
      strokeText() {},
      stroke() {
        strokes.push(strokeStyle)
      },
    } as unknown as CanvasRenderingContext2D
    drawTextOverlay(
      ctx,
      {
        id: 'styled-text',
        kind: 'text',
        text: 'AB',
        start: 0,
        duration: 2,
        preset: 'title',
        style: {
          rotate: -4,
          shadowColor: '#000',
          shadowBlur: 0,
          shadowOffsetX: 3,
          shadowOffsetY: 4,
          underline: { color: '#ff0', width: 2 },
        },
      },
      { width: 1080, height: 1920 },
      0,
      testFontFamily,
    )
    expect(fillCount).toBe(1)
    expect(rotations).toHaveLength(1)
    expect(rotations[0]).toBeCloseTo((-4 * Math.PI) / 180, 6)
    expect([shadowX, shadowY]).toEqual([3, 4])
    expect(strokes).toContain('#ff0')
  })

  test('draws rect, ellipse, line and arrow shapes with fill/stroke/opacity', () => {
    const make = () => {
      const ops: string[] = []
      const ctx = {
        globalAlpha: 1,
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        save() {},
        restore() {},
        translate() {},
        rotate() {
          ops.push('rotate')
        },
        beginPath() {
          ops.push('begin')
        },
        moveTo() {
          ops.push('move')
        },
        lineTo() {
          ops.push('line')
        },
        quadraticCurveTo() {},
        closePath() {},
        clip() {},
        ellipse() {
          ops.push('ellipse')
        },
        fill() {
          ops.push('fill')
        },
        stroke() {
          ops.push(`stroke:${ctx.strokeStyle}:${ctx.lineWidth}`)
        },
      } as unknown as CanvasRenderingContext2D
      return { ctx, ops }
    }
    const rect = make()
    drawShapeOverlay(
      rect.ctx,
      {
        id: 's1',
        kind: 'shape',
        shape: 'rect',
        start: 0,
        duration: 2,
        box: { x: 0.1, y: 0.1, w: 0.5, h: 0.2 },
        fill: '#f00',
        stroke: { width: 4, color: '#fff' },
        radius: 0.1,
        rotate: 10,
      },
      { width: 1000, height: 1000 },
    )
    expect(rect.ops).toContain('rotate')
    expect(rect.ops).toContain('fill')
    expect(rect.ops).toContain('stroke:#fff:4')

    const ellipse = make()
    drawShapeOverlay(
      ellipse.ctx,
      {
        id: 's2',
        kind: 'shape',
        shape: 'ellipse',
        start: 0,
        duration: 2,
        box: { x: 0.2, y: 0.2, w: 0.4, h: 0.4 },
        gradient: { angle: 180, colors: ['#fff', '#000'] },
      },
      { width: 1000, height: 1000 },
    )
    expect(ellipse.ops).toContain('ellipse')
    expect(ellipse.ops).toContain('fill')

    const arrow = make()
    drawShapeOverlay(
      arrow.ctx,
      {
        id: 's3',
        kind: 'shape',
        shape: 'arrow',
        start: 0,
        duration: 2,
        box: { x: 0.1, y: 0.4, w: 0.5, h: 0.1 },
        stroke: { width: 6, color: '#ff3b30' },
      },
      { width: 1000, height: 1000 },
    )
    expect(arrow.ops.filter((op) => op === 'line').length).toBeGreaterThanOrEqual(3)
    expect(arrow.ops).toContain('stroke:#ff3b30:6')
  })

  test('short text keeps its requested size', () => {
    const { ctx } = measuredContext()
    const layout = layoutText(
      ctx,
      '短字幕',
      { fontSize: 46, lineHeight: 1.3, color: '#fff' },
      { width: 900, height: 300 },
      2,
    )
    expect(layout.fontSize).toBe(46)
    expect(layout.lines).toEqual(['短字幕'])
  })

  test('a typewriter keeps the same lines while characters arrive', () => {
    const overlay: EditOverlay = {
      id: 'text-1',
      kind: 'caption',
      text: '甲乙丙丁戊己庚辛壬癸子丑寅',
      start: 0,
      duration: 2,
      box: { x: 0.1, y: 0.1, w: 0.2, h: 0.2 },
      style: { fontSize: 50, lineHeight: 1.3, color: '#fff' },
      animation: { preset: 'typewriter', inDuration: 1, outDuration: 0 },
    }
    const early = measuredContext()
    drawTextOverlay(early.ctx, overlay, { width: 1000, height: 1000 }, 0.25, testFontFamily)
    const late = measuredContext()
    drawTextOverlay(late.ctx, overlay, { width: 1000, height: 1000 }, 0.75, testFontFamily)
    expect(early.painted).toHaveLength(2)
    expect(late.painted).toHaveLength(2)
    expect(late.painted[0]!.length + late.painted[1]!.length).toBeGreaterThan(
      early.painted[0]!.length + early.painted[1]!.length,
    )
  })
})

/** Enough of a 2D context for rasterisation: records fillText/fill/drawImage calls. */
function richContext(stats: {
  fills: number
  blits: number
  stamps?: string[]
  ops?: string[]
}) {
  const ctx: Record<string, unknown> = {
    font: '',
    letterSpacing: '',
    textAlign: 'center',
    textBaseline: 'top',
    fillStyle: '',
    strokeStyle: '',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    filter: 'none',
    lineWidth: 1,
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    save() {},
    restore() {},
    scale() {},
    translate() {},
    rotate() {},
    fillRect() {},
    clearRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    closePath() {},
    rect() {},
    ellipse() {},
    clip() {},
    fill() {
      stats.fills += 1
      stats.ops?.push(`${String(ctx.globalCompositeOperation)}:${String(ctx.globalAlpha)}`)
    },
    stroke() {},
    measureText(text: string) {
      return { width: text.length * 10 }
    },
    fillText(text: string) {
      stats.stamps?.push(text)
    },
    strokeText() {},
    createLinearGradient() {
      return { addColorStop() {} }
    },
    drawImage() {
      stats.blits += 1
    },
  }
  return ctx as unknown as CanvasRenderingContext2D & { fillStyle: unknown }
}

describe('render caches', () => {
  test('layoutText reuses its measurement for the same text/style/box', () => {
    let measures = 0
    const ctx = {
      font: '',
      measureText(text: string) {
        measures += 1
        return { width: text.length * 10 }
      },
    } as unknown as CanvasRenderingContext2D
    const style: TextStyle = { fontSize: 40, lineHeight: 1.2, color: '#fff' }
    const box = { width: 200, height: 120 }
    const first = layoutText(ctx, '缓存布局测试', style, box)
    const afterFirst = measures
    expect(afterFirst).toBeGreaterThan(0)
    const second = layoutText(ctx, '缓存布局测试', style, box)
    expect(measures).toBe(afterFirst)
    expect(second).toEqual(first)
    layoutText(ctx, '缓存布局测试', { ...style, fontSize: 41 }, box)
    expect(measures).toBeGreaterThan(afterFirst)
  })

  test('static text and shape overlays rasterise once and blit on later frames', () => {
    const stats = { fills: 0, blits: 0, stamps: [] as string[] }
    let created = 0
    const Original = (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas
    class FakeOffscreenCanvas {
      width: number
      height: number
      private readonly ctx: CanvasRenderingContext2D
      constructor(width: number, height: number) {
        this.width = width
        this.height = height
        created += 1
        this.ctx = richContext(stats)
      }
      getContext() {
        return this.ctx
      }
    }
    ;(globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = FakeOffscreenCanvas
    try {
      const mainStats = { fills: 0, blits: 0, stamps: [] as string[] }
      const ctx = richContext(mainStats)
      const overlay: EditOverlay = {
        id: 'cache-text',
        kind: 'text',
        text: '缓存文字',
        start: 0,
        duration: 2,
        box: { x: 0.1, y: 0.1, w: 0.6, h: 0.2 },
        style: { fontSize: 48, lineHeight: 1.2, color: '#fff' },
      }
      drawTextOverlay(ctx, overlay, { width: 640, height: 360 }, 0.2, testFontFamily)
      expect(created).toBe(1)
      expect(stats.stamps?.join('')).toBe('缓存文字')
      const stampsAfterFirst = stats.stamps?.length ?? 0
      drawTextOverlay(ctx, overlay, { width: 640, height: 360 }, 0.4, testFontFamily)
      expect(created).toBe(1)
      expect(mainStats.blits).toBe(2)
      expect(stats.stamps?.length ?? 0).toBe(stampsAfterFirst)
      // A different look is a different raster.
      drawTextOverlay(ctx, { ...overlay, text: '另一句' }, { width: 640, height: 360 }, 0.2, testFontFamily)
      expect(created).toBe(2)

      const shape: EditOverlay = {
        id: 'cache-shape',
        kind: 'shape',
        shape: 'rect',
        start: 0,
        duration: 2,
        box: { x: 0.1, y: 0.2, w: 0.4, h: 0.3 },
        fill: '#ff0000',
        stroke: { width: 4, color: '#ffffff' },
      }
      drawShapeOverlay(ctx, shape, { width: 640, height: 360 })
      expect(created).toBe(3)
      const fillsAfterFirst = stats.fills
      drawShapeOverlay(ctx, shape, { width: 640, height: 360 })
      expect(created).toBe(3)
      expect(mainStats.blits).toBe(5)
      expect(stats.fills).toBe(fillsAfterFirst)
    } finally {
      if (Original === undefined) {
        delete (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas
      } else {
        ;(globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = Original
      }
      clearCompositionCaches()
    }
  })

  test('a static mask paints its matte once and reuses it across frames', async () => {
    const stats = { fills: 0, blits: 0 }
    let created = 0
    const Original = (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas
    class FakeOffscreenCanvas {
      width: number
      height: number
      private readonly ctx: CanvasRenderingContext2D
      constructor(width: number, height: number) {
        this.width = width
        this.height = height
        created += 1
        this.ctx = richContext(stats)
      }
      getContext() {
        return this.ctx
      }
    }
    ;(globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = FakeOffscreenCanvas
    try {
      const ctx = richContext(stats)
      const clip = {
        path: 'clip.mp4',
        in: 0,
        duration: 4,
        start: 0,
        kind: 'video' as const,
        track: 0,
        masks: [
          {
            id: 'mask-1',
            clipId: 'clip.mp4',
            shape: 'rectangle' as const,
            x: 0.1,
            y: 0.1,
            width: 0.5,
            height: 0.5,
            feather: 0,
            expansion: 0,
            inverted: false,
            opacity: 1,
          },
        ],
      }
      const pictureOf = () => ({ width: 64, height: 64, draw() {} })
      const compose = (time: number) =>
        drawComposition({
          ctx,
          canvas: { width: 160, height: 90 },
          clips: [clip],
          overlays: [],
          time,
          pictureOf,
          overlayPictureOf: () => null,
        })
      await compose(0.5)
      // scratch layer + scratch mask + cached matte
      expect(created).toBe(3)
      const fillsAfterFirst = stats.fills
      expect(fillsAfterFirst).toBeGreaterThan(0)
      await compose(0.8)
      expect(created).toBe(3)
      expect(stats.fills).toBe(fillsAfterFirst)
    } finally {
      if (Original === undefined) {
        delete (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas
      } else {
        ;(globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = Original
      }
      clearCompositionCaches()
    }
  })

  test('mask combine modes composite add, subtract and intersect in order', async () => {
    const stats = { fills: 0, blits: 0, ops: [] as string[] }
    const Original = (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas
    class FakeOffscreenCanvas {
      width: number
      height: number
      private readonly ctx: CanvasRenderingContext2D
      constructor(width: number, height: number) {
        this.width = width
        this.height = height
        this.ctx = richContext(stats)
      }
      getContext() {
        return this.ctx
      }
    }
    ;(globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = FakeOffscreenCanvas
    try {
      const base = {
        clipId: 'clip.mp4',
        shape: 'rectangle' as const,
        x: 0.1,
        y: 0.1,
        width: 0.5,
        height: 0.5,
        feather: 0,
        expansion: 0,
        opacity: 1,
      }
      const compose = async (masks: Array<Record<string, unknown>>) => {
        stats.ops.length = 0
        const clip = {
          path: 'clip.mp4',
          in: 0,
          duration: 4,
          start: 0,
          kind: 'video' as const,
          track: 0,
          masks: masks.map((mask, index) => ({ id: `mask-${index}`, ...base, ...mask })),
        }
        await drawComposition({
          ctx: richContext({ fills: 0, blits: 0 }),
          canvas: { width: 160, height: 90 },
          clips: [clip],
          overlays: [],
          time: 0.5,
          pictureOf: () => ({ width: 64, height: 64, draw() {} }),
          overlayPictureOf: () => null,
        })
        return [...stats.ops]
      }

      expect(await compose([{ combine: 'add' }])).toEqual(['source-over:1'])
      expect(await compose([{ combine: 'subtract' }])).toEqual(['destination-out:1'])
      expect(await compose([{ combine: 'intersect' }])).toEqual(['destination-in:1'])
      expect(
        await compose([{ combine: 'add' }, { combine: 'intersect', opacity: 0.5 }, { combine: 'subtract' }]),
      ).toEqual(['source-over:1', 'destination-in:0.5', 'destination-out:1'])
      // A mask hand-built with only the legacy flag still subtracts.
      expect(await compose([{ combine: undefined, inverted: true }])).toEqual(['destination-out:1'])
    } finally {
      if (Original === undefined) {
        delete (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas
      } else {
        ;(globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = Original
      }
      clearCompositionCaches()
    }
  })
})
