import { describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { clearCompositionCaches, drawComposition } from '../canvas-compositor.ts'
import { clipSoundGainAt, normalizeDocument, type EditDocument } from '../document.ts'
import { exportPlanOf } from '../export-job.ts'
import { timelineFontCss } from '../fonts.ts'
import { renderClipsOf, renderItemsOf } from '../render-clips.ts'
import type { Picture } from '../canvas-compositor.ts'
import type { EditOverlay } from '../overlay.ts'

/** The stored digest is the golden master: any change to what a frame paints changes this hash. */
const GOLDEN_DIGEST = '161c543a6a184502b5b36607048ce8d8676111a4524750ab5dff3fa57467e6a1'
const GOLDEN_AUDIO_SAMPLES = [0, 0.25, 0.6, 1.2, 2, 3.8, 4.1, 5.5]

const FRAME_TIMES = [0.1, 0.6, 1.2, 2.3, 2.7, 4.2]

const testFontFamily = (family: string | undefined): string => timelineFontCss(family)

/** A rich cut that touches every painting path preview and export share. */
function goldenDocument(): EditDocument {
  return normalizeDocument(
    {
      settings: {
        width: 640,
        height: 360,
        frameRate: 30,
        masterFade: { fadeIn: 0.5, fadeOut: 0.75 },
      },
      tracks: [
        {
          id: 'video-1',
          kind: 'video',
          clips: [
            {
              id: 'c1',
              src: 'assets/a.mp4',
              start: 0,
              in: 0,
              duration: 2.5,
              transform: { x: 0.02, y: -0.03, scale: 1.1, rotation: 4, radius: 0.06 },
              opacity: 0.94,
              crop: { x: 0.04, y: 0.04, w: 0.92, h: 0.92 },
              effect: {
                preset: 'cinema',
                brightness: 1.05,
                contrast: 1.08,
                saturation: 0.92,
                hue: 4,
                blur: 0.6,
                regions: [{ x: 0.6, y: 0.05, w: 0.3, h: 0.12, mode: 'mosaic', strength: 12 }],
              },
              keyframes: [
                {
                  time: 0,
                  transform: { x: 0.02, y: -0.03, scale: 1.1, rotation: 4, radius: 0.06 },
                  opacity: 0.94,
                },
                {
                  time: 2.5,
                  transform: { x: 0.08, y: 0.02, scale: 1.2, rotation: -3, radius: 0.06 },
                  opacity: 0.8,
                  easing: 'ease-out',
                },
              ],
            },
            {
              id: 'c2',
              src: 'assets/b.mp4',
              start: 2.5,
              in: 0.5,
              duration: 2,
              transition: { kind: 'crossfade', duration: 0.6 },
              speed: 1.25,
            },
          ],
          items: [],
        },
        {
          id: 'video-2',
          kind: 'video',
          clips: [
            {
              id: 'c3',
              src: 'assets/c.mp4',
              start: 0.5,
              in: 0,
              duration: 3.5,
              blendMode: 'screen',
              transform: { x: 0.52, y: 0.52, scale: 0.42, rotation: 0, radius: 0.05 },
              opacity: 0.85,
            },
          ],
          items: [],
        },
        {
          id: 'audio-1',
          kind: 'audio',
          volume: 0.7,
          fade: { fadeIn: 0.4, fadeOut: 0.6 },
          clips: [
            {
              id: 'a1',
              src: 'assets/music.mp3',
              start: 0,
              in: 0,
              duration: 4,
              volume: 0.8,
              fade: { fadeIn: 0.5, fadeOut: 0.5 },
              automation: [
                { time: 0, value: 1 },
                { time: 2, value: 0.4 },
                { time: 4, value: 1 },
              ],
              audioEffect: {
                highpass: 120,
                lowpass: 8000,
                bass: 2,
                mid: -1,
                treble: 3,
                compress: true,
                threshold: -18,
                ratio: 6,
                attack: 0.01,
                release: 0.4,
                normalize: true,
                denoise: true,
              },
            },
            {
              id: 'a2',
              src: 'assets/voice.mp3',
              start: 4,
              in: 0,
              duration: 2,
              audioTransition: { kind: 'crossfade', duration: 0.5 },
            },
          ],
          items: [],
        },
        {
          id: 'caption-1',
          kind: 'caption',
          items: [
            {
              id: 'cue-1',
              kind: 'caption',
              text: '第一行字幕\n第二行',
              start: 0.5,
              duration: 2.2,
              box: { x: 0.1, y: 0.76, w: 0.8, h: 0.15 },
              style: {
                fontSize: 34,
                lineHeight: 1.25,
                color: '#ffffff',
                strokeColor: '#000000',
                strokeWidth: 3,
              },
              animation: { preset: 'fade', inDuration: 0.3, outDuration: 0.4 },
            },
          ],
        },
        {
          id: 'text-1',
          kind: 'text',
          items: [
            {
              id: 'title-1',
              kind: 'text',
              text: '标题',
              start: 1,
              duration: 2,
              box: { x: 0.15, y: 0.1, w: 0.7, h: 0.16 },
              style: {
                fontSize: 48,
                fontWeight: 800,
                color: '#ffde59',
                gradient: { angle: 180, colors: ['#ffde59', '#ff7a00'], stops: [0, 1] },
                backgroundGradient: { angle: 90, colors: ['#111111', '#222222'] },
                backgroundRadius: 14,
                backgroundPadding: 12,
              },
              animation: { preset: 'slide-up', inDuration: 0.25, outDuration: 0.3 },
            },
          ],
        },
        {
          id: 'graphics-1',
          kind: 'graphics',
          items: [
            {
              id: 'shape-1',
              kind: 'shape',
              shape: 'arrow',
              start: 0.8,
              duration: 1.5,
              box: { x: 0.15, y: 0.15, w: 0.3, h: 0.12 },
              fill: '#ff3b30',
              stroke: { width: 4, color: '#ffffff' },
              radius: 0.06,
              rotate: -12,
              opacity: 0.9,
            },
            {
              id: 'pip-1',
              kind: 'media',
              src: 'assets/pip.mp4',
              start: 0.2,
              duration: 2,
              in: 0,
              box: { x: 0.7, y: 0.1, w: 0.25, h: 0.25 },
              frame: { width: 4, color: '#00ff66', radius: 0.08 },
              opacity: 0.88,
              volume: 0.5,
              muted: false,
            },
          ],
        },
        {
          id: 'graphics-2',
          kind: 'graphics',
          items: [
            {
              id: 'motion-1',
              kind: 'motion',
              componentId: 'builtin/title-rise',
              params: { text: '动效' },
              seed: 7,
              start: 0.5,
              duration: 2,
              box: { x: 0.25, y: 0.35, w: 0.5, h: 0.2 },
              opacity: 0.95,
            },
          ],
        },
      ],
      masks: [
        {
          id: 'mask-add',
          clipId: 'c1',
          shape: 'ellipse',
          x: 0.1,
          y: 0.1,
          width: 0.6,
          height: 0.6,
          feather: 6,
          expansion: 2,
          combine: 'add',
          opacity: 1,
        },
        {
          id: 'mask-intersect',
          clipId: 'c1',
          shape: 'rectangle',
          x: 0.2,
          y: 0.2,
          width: 0.5,
          height: 0.4,
          feather: 0,
          expansion: 0,
          combine: 'intersect',
          opacity: 0.85,
        },
        {
          id: 'mask-subtract',
          clipId: 'c3',
          shape: 'rectangle',
          x: 0.55,
          y: 0.55,
          width: 0.3,
          height: 0.3,
          feather: 0,
          expansion: 0,
          combine: 'subtract',
          opacity: 1,
        },
      ],
      markers: [{ id: 'm1', time: 1.2, name: '高潮' }],
    },
    'golden',
  )
}

interface GoldenRun {
  log: unknown[]
  digest: string
}

/** Every canvas call with its effective paint state, so two render paths can be compared exactly. */
function createRecorder() {
  const log: unknown[] = []
  let gradientCounter = 0
  let canvasCounter = 0
  const round = (value: number) => Math.round(value * 10000) / 10000
  const args = (values: unknown[]) =>
    values.map((value) => (typeof value === 'number' ? round(value) : value))
  const styleOf = (value: unknown): string => {
    if (value && typeof value === 'object' && '__gradient' in value) {
      const gradient = (value as { __gradient: { id: number; stops: string[] } }).__gradient
      return `gradient#${gradient.id}(${gradient.stops.join('|')})`
    }
    return String(value)
  }
  const imageOf = (value: unknown): string => {
    if (value && typeof value === 'object') {
      if ('__goldenLabel' in value) return String((value as { __goldenLabel: string }).__goldenLabel)
      if ('width' in value && 'height' in value) {
        const sized = value as { width: number; height: number }
        return `image(${sized.width}x${sized.height})`
      }
    }
    return 'image'
  }
  const gradient = (kind: string, coordinates: unknown[]) => {
    const id = ++gradientCounter
    log.push({ op: kind, args: args(coordinates) })
    return {
      __gradient: { id, stops: [] as string[] },
      addColorStop(offset: number, color: string) {
        ;(this as { __gradient: { stops: string[] } }).__gradient.stops.push(`${round(offset)}:${color}`)
      },
    }
  }

  const makeContext = (width: number, height: number) => {
    const state: Record<string, unknown> = {
      fillStyle: '#000000',
      strokeStyle: '#000000',
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      filter: 'none',
      font: '16px sans-serif',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      miterLimit: 10,
      textAlign: 'start',
      textBaseline: 'alphabetic',
      shadowColor: 'rgba(0, 0, 0, 0)',
      shadowBlur: 0,
      shadowOffsetX: 0,
      shadowOffsetY: 0,
      letterSpacing: '0px',
    }
    const stack: Array<Record<string, unknown>> = []
    const push = (entry: Record<string, unknown>) => log.push({ ...entry, comp: state.globalCompositeOperation, alpha: round(Number(state.globalAlpha)), filter: state.filter })
    const methods: Record<string, (...values: never[]) => unknown> = {
      save() {
        stack.push({ ...state })
        push({ op: 'save' })
      },
      restore() {
        const previous = stack.pop()
        if (previous) Object.assign(state, previous)
        push({ op: 'restore' })
      },
      translate(x: number, y: number) {
        push({ op: 'translate', args: args([x, y]) })
      },
      scale(x: number, y: number) {
        push({ op: 'scale', args: args([x, y]) })
      },
      rotate(angle: number) {
        push({ op: 'rotate', args: args([angle]) })
      },
      beginPath() {
        push({ op: 'beginPath' })
      },
      closePath() {
        push({ op: 'closePath' })
      },
      moveTo(x: number, y: number) {
        push({ op: 'moveTo', args: args([x, y]) })
      },
      lineTo(x: number, y: number) {
        push({ op: 'lineTo', args: args([x, y]) })
      },
      quadraticCurveTo(cx: number, cy: number, x: number, y: number) {
        push({ op: 'quadraticCurveTo', args: args([cx, cy, x, y]) })
      },
      rect(x: number, y: number, w: number, h: number) {
        push({ op: 'rect', args: args([x, y, w, h]) })
      },
      ellipse(
        x: number,
        y: number,
        rx: number,
        ry: number,
        rotation: number,
        start: number,
        end: number,
      ) {
        push({ op: 'ellipse', args: args([x, y, rx, ry, rotation, start, end]) })
      },
      clip(rule?: string) {
        push({ op: 'clip', rule })
      },
      fill(rule?: string) {
        push({
          op: 'fill',
          rule,
          fill: styleOf(state.fillStyle),
          shadow: [state.shadowColor, round(Number(state.shadowBlur)), round(Number(state.shadowOffsetX)), round(Number(state.shadowOffsetY))],
        })
      },
      stroke() {
        push({
          op: 'stroke',
          stroke: styleOf(state.strokeStyle),
          lineWidth: round(Number(state.lineWidth)),
        })
      },
      fillRect(x: number, y: number, w: number, h: number) {
        push({ op: 'fillRect', args: args([x, y, w, h]), fill: styleOf(state.fillStyle) })
      },
      clearRect(x: number, y: number, w: number, h: number) {
        push({ op: 'clearRect', args: args([x, y, w, h]) })
      },
      fillText(text: string, x: number, y: number, maxWidth?: number) {
        push({
          op: 'fillText',
          text,
          args: args(maxWidth === undefined ? [x, y] : [x, y, maxWidth]),
          fill: styleOf(state.fillStyle),
          font: state.font,
          align: state.textAlign,
          baseline: state.textBaseline,
          letterSpacing: state.letterSpacing,
        })
      },
      strokeText(text: string, x: number, y: number, maxWidth?: number) {
        push({
          op: 'strokeText',
          text,
          args: args(maxWidth === undefined ? [x, y] : [x, y, maxWidth]),
          stroke: styleOf(state.strokeStyle),
          font: state.font,
          align: state.textAlign,
          baseline: state.textBaseline,
        })
      },
      measureText(text: string) {
        const font = String(state.font)
        const size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 16)
        const count = Array.from(text).length
        return { width: round(size * count * 0.55) }
      },
      drawImage(image: unknown, ...rest: number[]) {
        push({ op: 'drawImage', image: imageOf(image), args: args(rest) })
      },
      createLinearGradient(x0: number, y0: number, x1: number, y1: number) {
        return gradient('createLinearGradient', [x0, y0, x1, y1])
      },
      createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) {
        return gradient('createRadialGradient', [x0, y0, r0, x1, y1, r1])
      },
      setLineDash(segments: number[]) {
        push({ op: 'setLineDash', segments })
      },
      getTransform() {
        return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }
      },
    }
    return new Proxy(state, {
      get(target, property) {
        if (property === 'canvas') return { width, height }
        if (typeof property === 'string' && property in methods) return methods[property]
        return target[property as string]
      },
      set(target, property, value) {
        target[property as string] = value
        return true
      },
    }) as unknown as CanvasRenderingContext2D & { __goldenLabel?: string }
  }

  class FakeOffscreenCanvas {
    __goldenLabel: string
    width: number
    height: number
    private context?: CanvasRenderingContext2D
    constructor(width: number, height: number) {
      this.width = width
      this.height = height
      this.__goldenLabel = `canvas#${++canvasCounter}`
    }
    getContext() {
      if (!this.context) this.context = makeContext(this.width, this.height)
      return this.context
    }
  }

  return { log, makeContext, FakeOffscreenCanvas }
}

const CLIP_COLORS: Record<string, string> = {
  'assets/a.mp4': '#774444',
  'assets/b.mp4': '#447744',
  'assets/c.mp4': '#444477',
  'assets/pip.mp4': '#777744',
}

function pictureOf(path: string, local: number): Picture {
  const color = CLIP_COLORS[path] ?? '#555555'
  const shade = Math.round(Math.min(1, Math.max(0, local)) * 20)
  const fill = `${color.slice(0, 5)}${((parseInt(color.slice(5), 16) + shade) % 256)
    .toString(16)
    .padStart(2, '0')}`
  return {
    width: 320,
    height: 180,
    draw(target, x, y, width, height) {
      target.save()
      target.fillStyle = fill
      target.fillRect(x, y, width, height)
      target.restore()
    },
  }
}

async function renderGolden(path: 'preview' | 'export'): Promise<GoldenRun> {
  const doc = goldenDocument()
  const recorder = createRecorder()
  const Original = (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas
  ;(globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = recorder.FakeOffscreenCanvas
  clearCompositionCaches()
  try {
    const ctx = recorder.makeContext(doc.settings.width, doc.settings.height)
    const plan = path === 'export' ? exportPlanOf(doc, (src) => src) : null
    const clips = plan ? plan.clips : renderClipsOf(doc)
    const overlays = plan ? plan.overlays : renderItemsOf(doc)
    for (const time of FRAME_TIMES) {
      recorder.log.push({ frame: time })
      await drawComposition({
        ctx,
        canvas: { width: doc.settings.width, height: doc.settings.height },
        clips,
        overlays,
        time,
        pictureOf: (clip, local) => pictureOf(clip.path, local),
        overlayPictureOf: (overlay, local) =>
          overlay.src ? pictureOf(overlay.src, local) : null,
        motionOf: (overlay: EditOverlay, local: number) => ({
          width: 320,
          height: 180,
          draw(target, x, y, width, height) {
            target.save()
            target.fillStyle = overlay.params?.text === '动效' ? '#2266aa' : '#aa6622'
            target.fillRect(x, y, width, height)
            target.restore()
          },
        }),
        fontFamilyOf: testFontFamily,
      })
    }
    const serialized = JSON.stringify(recorder.log)
    const digest = createHash('sha256').update(serialized).digest('hex')
    return { log: recorder.log, digest }
  } finally {
    if (Original === undefined) {
      delete (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas
    } else {
      ;(globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = Original
    }
    clearCompositionCaches()
  }
}

describe('preview / export golden', () => {
  test('the export plan carries every picture and sound field the preview reads', () => {
    const doc = goldenDocument()
    const plan = exportPlanOf(doc, (src) => src)
    expect({ width: plan.width, height: plan.height, fps: plan.fps }).toEqual({
      width: 640,
      height: 360,
      fps: 30,
    })
    expect(plan.masterFade).toEqual({ fadeIn: 0.5, fadeOut: 0.75 })
    const clip = plan.clips.find((candidate) => candidate.path === 'assets/a.mp4')!
    expect(clip.transform).toEqual({ x: 0.02, y: -0.03, scale: 1.1, rotation: 4, radius: 0.06 })
    expect(clip.opacity).toBe(0.94)
    expect(clip.crop).toEqual({ x: 0.04, y: 0.04, w: 0.92, h: 0.92 })
    expect(clip.effect).toMatchObject({ preset: 'cinema', brightness: 1.05 })
    expect(clip.keyframes).toHaveLength(2)
    expect(clip.masks?.map((mask) => mask.combine)).toEqual(['add', 'intersect'])
    const upper = plan.clips.find((candidate) => candidate.path === 'assets/c.mp4')!
    expect(upper.blendMode).toBe('screen')
    expect(upper.masks?.[0]?.combine).toBe('subtract')
    const incoming = plan.clips.find((candidate) => candidate.path === 'assets/b.mp4')!
    expect(incoming).toMatchObject({ speed: 1.25, transition: { kind: 'crossfade', duration: 0.6 } })
    const audio = plan.clips.find((candidate) => candidate.path === 'assets/music.mp3')!
    expect(audio.volume).toBeCloseTo(0.8 * 0.7)
    expect(audio.fadeIn).toBe(0.5)
    expect(audio.fadeOut).toBe(0.5)
    expect(audio.audioFadeOut).toBe(0.25)
    expect(audio.trackFadeIn).toBe(0.4)
    expect(audio.trackEnd).toBe(6)
    expect(audio.automation).toHaveLength(3)
    expect(audio.audioEffect).toMatchObject({
      highpass: 120,
      lowpass: 8000,
      compress: true,
      threshold: -18,
      ratio: 6,
      normalize: true,
      denoise: true,
    })
    expect(plan.overlays.map((overlay) => overlay.kind).sort()).toEqual([
      'caption',
      'motion',
      'shape',
      'text',
      'media',
    ].sort())
  })

  test('preview and export paint the same frames, and match the golden digest', async () => {
    const preview = await renderGolden('preview')
    const exported = await renderGolden('export')
    expect(exported.log).toEqual(preview.log)
    expect(preview.digest).toBe(GOLDEN_DIGEST)
    // The sampled frames actually paint something: clips, text, shapes, masks and more.
    expect(preview.log.length).toBeGreaterThan(100)
    expect(JSON.stringify(preview.log)).toContain('第一行字幕')
    expect(JSON.stringify(preview.log)).toContain('destination-in')
    expect(JSON.stringify(preview.log)).toContain('destination-out')
  })

  test('shared sound gain is deterministic across clip, transition, track and master fades', () => {
    const doc = goldenDocument()
    const track = doc.tracks.find((candidate) => candidate.id === 'audio-1')!
    const [outgoing, incoming] = track.clips
    const gains = GOLDEN_AUDIO_SAMPLES.map((time) =>
      Number(clipSoundGainAt(doc, track, outgoing!, time).toFixed(5)),
    )
    expect(gains).toEqual([0, 0.08094, 0.4592, 0.3584, 0.224, 0.16845, 0, 0])
    const incomingGains = [4, 4.1, 5.5].map((time) =>
      Number(clipSoundGainAt(doc, track, incoming!, time).toFixed(5)),
    )
    expect(incomingGains).toEqual([0, 0.28, 0.38889])
  })
})
