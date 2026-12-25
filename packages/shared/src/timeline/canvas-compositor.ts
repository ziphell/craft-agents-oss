/**
 * One composition, painted once — the code the exporter and the preview share.
 *
 * A cut is drawn the same way whether it is going into an encoder or onto the player's canvas:
 * the picture under a moment, its transition from the clip before it, then the overlays back to
 * front. Keeping the painting here is what makes a paused preview and an exported frame agree;
 * each side only has to say **where a frame comes from** (`PictureSource`), which is the one thing
 * that genuinely differs — MediaBunny's samples in the export page, a hidden `<video>` in the
 * panel.
 *
 * Pure of time and of the DOM beyond `CanvasRenderingContext2D`: it draws at the moment it is
 * handed, so it can run for an encoder frame or a player frame without knowing which it is.
 */

import {
  arrivalStyle,
  clipVisualAt,
  isLayeredTransition,
  maskAt,
  type EditMask,
  type TransitionKind,
} from './document.ts'
import { traceMaskShape } from './masks.ts'
import { timelineFontCss } from './fonts.ts'
import {
  isTextOverlay,
  overlaysAt,
  resolveOverlayBox,
  resolveTextStyle,
  textAnimationAt,
  type EditOverlay,
  type TextAnimationFrame,
  type TextGradient,
  type TextStyle,
} from './overlay.ts'
import { effectFilter, resolveEffect, type BlurRegion } from './effects.ts'
import { chromaKeyPixels, resolveChromaKey, type ChromaKey, type PixelContext } from './keying.ts'
import { outlinePixels, resolveOutline, type ClipOutline } from './outline.ts'
import { blendModeOperation } from './blend.ts'
import type { RenderClip } from './render-clips.ts'

/** The clip fields the painter needs — declared in `render-clips` so a Node host can name them. */
export type { RenderClip }

/** One decoded frame, ready to paint at a rectangle. */
export interface Picture {
  width: number
  height: number
  draw: (ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) => void
  /** Free the frame after it has been drawn (an encoded sample owns memory). */
  release?: () => void
}

/** Where a clip's picture at a local moment comes from. May be async — the export decodes. */
export type PictureSource = (
  clip: RenderClip,
  local: number,
) => Picture | null | Promise<Picture | null>

/** Where a media overlay's picture at a local moment comes from. */
export type OverlayPictureSource = (
  overlay: EditOverlay,
  local: number,
) => Picture | null | Promise<Picture | null>

/** Where a motion component overlay's frame at its local moment comes from. */
export type MotionFrameSource = (
  overlay: EditOverlay,
  local: number,
) => Picture | null | Promise<Picture | null>

/**
 * Draw one picture at its contain fit, after the clip's transform. The transform is applied about
 * the composition centre, the same convention the inspector's numbers use.
 */
export function drawPicture(
  ctx: CanvasRenderingContext2D,
  canvas: { width: number; height: number },
  clip: RenderClip,
  naturalWidth: number,
  naturalHeight: number,
  draw: (x: number, y: number, width: number, height: number) => void,
  alphaScale = 1,
  blend = true,
  grade = true,
): void {
  const transform = clip.transform
  const x = transform?.x ?? 0
  const y = transform?.y ?? 0
  const scale = transform?.scale ?? 1
  const rotation = transform?.rotation ?? 0
  const radius = transform?.radius ?? 0

  ctx.save()
  ctx.globalAlpha = Math.min(1, Math.max(0, clip.opacity ?? 1)) * Math.min(1, Math.max(0, alphaScale))
  // A clip painted into its own transparent layer must blend at the composite step, not against
  // emptiness — blending into a blank layer is indistinguishable from source-over.
  ctx.globalCompositeOperation = blend ? blendModeOperation(clip.blendMode) : 'source-over'
  // Canvas accepts the same filter functions CSS does, so a graded frame matches the preview.
  // A keyed clip paints raw and grades its keyed layer afterwards, so the key sees source colours.
  const filter = grade ? effectFilter(resolveEffect(clip.effect)) : 'none'
  if (filter !== 'none') ctx.filter = filter
  ctx.translate(canvas.width / 2 + x * canvas.width, canvas.height / 2 + y * canvas.height)
  ctx.rotate((rotation * Math.PI) / 180)
  ctx.scale(scale, scale)
  // Mirror in the clip's own frame, so a crop window and its content flip together.
  if (transform?.flipX) ctx.scale(-1, 1)

  const crop = clip.crop
  if (crop) {
    // The crop is fitted as if it were the frame: a 4:3 window of a 16:9 source fills a 4:3
    // composition. The whole picture is then drawn shifted so that window lands at the origin,
    // and the clip removes everything outside it.
    const cropWidth = Math.max(1, naturalWidth * crop.w)
    const cropHeight = Math.max(1, naturalHeight * crop.h)
    const fit = Math.min(canvas.width / cropWidth, canvas.height / cropHeight)
    const windowWidth = cropWidth * fit
    const windowHeight = cropHeight * fit
    const fullWidth = naturalWidth * fit
    const fullHeight = naturalHeight * fit
    const left = -windowWidth / 2
    const top = -windowHeight / 2
    if (radius > 0) {
      roundedRect(ctx, left, top, windowWidth, windowHeight, Math.min(windowWidth, windowHeight) * radius)
      ctx.clip()
    }
    const offsetX = (crop.x + crop.w / 2 - 0.5) * fullWidth
    const offsetY = (crop.y + crop.h / 2 - 0.5) * fullHeight
    draw(-fullWidth / 2 - offsetX, -fullHeight / 2 - offsetY, fullWidth, fullHeight)
    ctx.restore()
    return
  }

  const fit = Math.min(canvas.width / naturalWidth, canvas.height / naturalHeight)
  const width = naturalWidth * fit
  const height = naturalHeight * fit
  const left = -width / 2
  const top = -height / 2
  if (radius > 0) {
    roundedRect(ctx, left, top, width, height, Math.min(width, height) * radius)
    ctx.clip()
  }
  draw(left, top, width, height)
  ctx.restore()
}

export function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2))
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + width - r, y)
  ctx.quadraticCurveTo(x + width, y, x + width, y + r)
  ctx.lineTo(x + width, y + height - r)
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height)
  ctx.lineTo(x + r, y + height)
  ctx.quadraticCurveTo(x, y + height, x, y + height - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

const CLOSING_PUNCTUATION = new Set(Array.from('。，、！？；：,.!?;:)]}」』”’》】）》…％%'))
const OPENING_PUNCTUATION = new Set(Array.from('（「『“‘《【([{'))
const WORD_CHAR = /[A-Za-z0-9]/

/** Where a line may end without stranding punctuation or splitting a Latin word. */
function canBreakAt(text: string, index: number): boolean {
  if (index <= 0 || index >= text.length) return true
  const previous = text[index - 1]!
  const next = text[index]!
  if (next === ' ' || next === '\t') return false
  if (CLOSING_PUNCTUATION.has(next)) return false
  if (OPENING_PUNCTUATION.has(previous)) return false
  if (WORD_CHAR.test(previous) && WORD_CHAR.test(next)) return false
  return true
}

/** Greedy wrap at `maxWidth`; fitting is left to the caller, this gives the fewest lines. */
function wrapGreedy(
  text: string,
  maxWidth: number,
  measure: (value: string) => number,
): string[] {
  const lines: string[] = []
  const length = text.length
  let start = 0
  while (start < length) {
    while (start < length && text[start] === ' ') start += 1
    if (start >= length) break
    if (measure(text.slice(start).trimEnd()) <= maxWidth) {
      lines.push(text.slice(start).trimEnd())
      break
    }
    let end = start
    let lastFit = start
    let lastBreak = -1
    while (end < length) {
      const candidate = text.slice(start, end + 1).trimEnd()
      if (measure(candidate) > maxWidth) break
      lastFit = end + 1
      const boundary = end + 1
      if (boundary < length && canBreakAt(text, boundary)) lastBreak = boundary
      end += 1
    }
    if (lastFit >= length) {
      lines.push(text.slice(start).trimEnd())
      break
    }
    const cut = lastBreak > start ? lastBreak : Math.max(start + 1, lastFit)
    const line = text.slice(start, cut).trimEnd()
    if (line) lines.push(line)
    start = cut
  }
  return lines.length > 0 ? lines : ['']
}

/**
 * Wrap one paragraph into the fewest lines, then shrink the target width until adding another
 * line would be needed: the result keeps every line close to the same width instead of leaving an
 * orphan character on the last one.
 */
function wrapBalanced(
  text: string,
  maxWidth: number,
  measure: (value: string) => number,
): string[] {
  const lines = wrapGreedy(text, maxWidth, measure)
  const count = lines.length
  if (count <= 1) return lines
  let low = 0
  let high = maxWidth
  let best = lines
  for (let step = 0; step < 12; step += 1) {
    const mid = (low + high) / 2
    if (!(mid > 0)) break
    const attempt = wrapGreedy(text, mid, measure)
    if (attempt.length <= count) {
      high = mid
      if (attempt.length === count) best = attempt
    } else {
      low = mid
    }
  }
  return best
}

function wrapParagraphs(
  text: string,
  maxWidth: number,
  measure: (value: string) => number,
): string[] {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    if (!paragraph.trim()) {
      lines.push('')
      continue
    }
    lines.push(...wrapBalanced(paragraph, maxWidth, measure))
  }
  return lines.length > 0 ? lines : ['']
}

/** Break words the way the preview does, honouring explicit newlines and balancing line widths. */
export function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  return wrapParagraphs(text, maxWidth, (value) => ctx.measureText(value).width)
}

export interface TextLayout {
  fontSize: number
  lineHeight: number
  lines: string[]
  padding: number
  maxWidth: number
}

/** Measurement depends on the context's configured font; one id per context keeps caches honest. */
const contextIds = new WeakMap<object, number>()
let nextContextId = 1
function contextIdOf(ctx: CanvasRenderingContext2D): number {
  const key = ctx as unknown as object
  let id = contextIds.get(key)
  if (id === undefined) {
    id = nextContextId++
    contextIds.set(key, id)
  }
  return id
}

const layoutCache = new Map<string, TextLayout>()
const LAYOUT_CACHE_LIMIT = 256

function layoutCacheKey(
  ctx: CanvasRenderingContext2D,
  text: string,
  style: TextStyle,
  box: { width: number; height: number },
  preferredLines?: number,
): string {
  return JSON.stringify([
    contextIdOf(ctx),
    text,
    style.fontSize,
    style.lineHeight,
    style.fontWeight,
    style.bold,
    style.italic,
    style.fontFamily,
    style.letterSpacing,
    Boolean(style.backgroundColor || style.backgroundGradient),
    style.backgroundPadding,
    box.width,
    box.height,
    preferredLines ?? null,
  ])
}

/**
 * Fit words into a text box: keep the requested size when the balanced wrap fits, shrink only as
 * far as needed (never below 60%), and as a last resort use the box's height and ellipsize. The
 * result is pure measurement, so preview, snapshot, export and the browser runtime all agree.
 * Results are cached per text/style/box/context, so repeated frames do not re-measure every line.
 */
export function layoutText(
  ctx: CanvasRenderingContext2D,
  text: string,
  style: TextStyle,
  box: { width: number; height: number },
  preferredLines?: number,
): TextLayout {
  const key = layoutCacheKey(ctx, text, style, box, preferredLines)
  const cached = layoutCache.get(key)
  if (cached) {
    layoutCache.delete(key)
    layoutCache.set(key, cached)
    return cached
  }
  const layout = computeTextLayout(ctx, text, style, box, preferredLines)
  layoutCache.set(key, layout)
  while (layoutCache.size > LAYOUT_CACHE_LIMIT) {
    const oldest = layoutCache.keys().next().value
    if (oldest === undefined) break
    layoutCache.delete(oldest)
  }
  return layout
}

function computeTextLayout(
  ctx: CanvasRenderingContext2D,
  text: string,
  style: TextStyle,
  box: { width: number; height: number },
  preferredLines?: number,
): TextLayout {
  const baseSize = Math.max(1, style.fontSize ?? 48)
  const minSize = Math.max(8, Math.round(baseSize * 0.6))
  const lineHeightOf = (size: number) => size * (style.lineHeight ?? 1.3)
  const weightOf = style.fontWeight ?? (style.bold ? 700 : 400)
  const spacingOf = style.letterSpacing ?? 0
  const fontOf = (size: number) =>
    `${style.italic ? 'italic ' : ''}${weightOf} ${size}px ${style.fontFamily ?? timelineFontCss()}`
  const paddingOf = (size: number) =>
    style.backgroundColor || style.backgroundGradient
      ? (style.backgroundPadding ?? Math.max(6, size * 0.3))
      : 0

  interface Candidate {
    size: number
    lines: string[]
    lineHeight: number
    padding: number
    maxWidth: number
    usableHeight: number
  }

  const atSize = (size: number): Candidate => {
    const padding = paddingOf(size)
    const maxWidth = Math.max(10, box.width - padding * 2)
    const usableHeight = Math.max(1, box.height - padding * 2)
    ctx.font = fontOf(size)
    if ('letterSpacing' in ctx || spacingOf !== 0) {
      ;(ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${spacingOf}px`
    }
    const measure = (value: string) => ctx.measureText(value).width
    return {
      size,
      lines: wrapParagraphs(text, maxWidth, measure),
      lineHeight: lineHeightOf(size),
      padding,
      maxWidth,
      usableHeight,
    }
  }

  const fits = (candidate: Candidate): boolean =>
    candidate.lines.length <= (preferredLines ?? Number.POSITIVE_INFINITY) &&
    candidate.lines.length * candidate.lineHeight <= candidate.usableHeight + 0.01

  const atBase = atSize(baseSize)
  let chosen: Candidate
  if (fits(atBase)) {
    chosen = atBase
  } else {
    const atMin = atSize(minSize)
    if (minSize < baseSize && fits(atMin)) {
      let low = minSize
      let high = baseSize
      let best = atMin
      while (high - low > 1) {
        const mid = Math.floor((low + high) / 2)
        const attempt = atSize(mid)
        if (fits(attempt)) {
          low = mid
          best = attempt
        } else {
          high = mid
        }
      }
      chosen = best
    } else {
      // The floor size still overflows: allow the box's full height, then ellipsize the last line.
      const maxLinesByHeight = Math.max(1, Math.floor(atMin.usableHeight / atMin.lineHeight))
      let lines = atMin.lines
      if (lines.length > maxLinesByHeight) {
        lines = lines.slice(0, maxLinesByHeight)
        ctx.font = fontOf(minSize)
        const last = Array.from(lines[lines.length - 1] ?? '')
        while (last.length > 1 && ctx.measureText(`${last.join('')}…`).width > atMin.maxWidth) {
          last.pop()
        }
        lines[lines.length - 1] = `${last.join('')}…`
      }
      chosen = { ...atMin, lines }
    }
  }
  ctx.font = fontOf(chosen.size)
  return {
    fontSize: chosen.size,
    lineHeight: chosen.lineHeight,
    lines: chosen.lines,
    padding: chosen.padding,
    maxWidth: chosen.maxWidth,
  }
}

function gradientFill(
  ctx: CanvasRenderingContext2D,
  gradient: TextGradient,
  x: number,
  y: number,
  width: number,
  height: number,
): string | CanvasGradient {
  if (typeof ctx.createLinearGradient !== 'function') return gradient.colors[0] ?? '#ffffff'
  const angle = ((gradient.angle ?? 180) * Math.PI) / 180
  const dx = Math.sin(angle)
  const dy = -Math.cos(angle)
  const cx = x + width / 2
  const cy = y + height / 2
  const half = (Math.abs(width * dx) + Math.abs(height * dy)) / 2
  const canvasGradient = ctx.createLinearGradient(
    cx - dx * half,
    cy - dy * half,
    cx + dx * half,
    cy + dy * half,
  )
  const count = gradient.colors.length
  gradient.colors.forEach((color, index) => {
    const offset = gradient.stops?.[index] ?? (count > 1 ? index / (count - 1) : 0)
    canvasGradient.addColorStop(Math.min(1, Math.max(0, offset)), color)
  })
  return canvasGradient
}

/**
 * Paint a vertical (竖排) text overlay: characters stack top-to-bottom and columns run
 * right-to-left. Font size shrinks to fit the box when the words would overflow, the same rule
 * horizontal text follows.
 */
function drawVerticalText(
  ctx: CanvasRenderingContext2D,
  overlay: EditOverlay,
  style: TextStyle,
  animation: TextAnimationFrame,
  box: { x: number; y: number; width: number; height: number; padding: number },
): void {
  const { x, y, width, height, padding } = box
  const baseFont = style.fontSize ?? 48
  const columns = (overlay.text ?? '')
    .split('\n')
    .map((line) => Array.from(line))
    .filter((column) => column.length > 0)
  if (columns.length === 0) return

  const maxChars = Math.max(...columns.map((column) => column.length))
  const stepRatio = Math.max(0.6, 1 + (style.letterSpacing ?? 0) / baseFont)
  const columnRatio = Math.max(0.8, style.lineHeight ?? 1.3)
  const innerWidth = Math.max(1, width - padding * 2)
  const innerHeight = Math.max(1, height - padding * 2)
  const fit = Math.min(
    1,
    innerHeight / (baseFont * maxChars * stepRatio),
    innerWidth / (baseFont * columns.length * columnRatio),
  )
  const fontSize = Math.max(6, baseFont * fit)
  const stepY = fontSize * stepRatio
  const columnStep = fontSize * columnRatio
  const blockHeight = maxChars * stepY
  const blockWidth = columns.length * columnStep
  const blockTop = y + (height - blockHeight) / 2
  const blockLeft =
    style.align === 'left'
      ? x + padding
      : style.align === 'right'
        ? x + width - padding - blockWidth
        : x + (width - blockWidth) / 2

  const weight = style.fontWeight ?? (style.bold ? 700 : 400)
  ctx.font = `${style.italic ? 'italic ' : ''}${weight} ${fontSize}px ${style.fontFamily ?? timelineFontCss()}`
  const spacingHost = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  if ('letterSpacing' in ctx || spacingHost.letterSpacing !== undefined) spacingHost.letterSpacing = '0px'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  if (style.backgroundColor || style.backgroundGradient) {
    const fullWidth = style.backgroundFit === 'box'
    const backgroundWidth = fullWidth ? width : Math.min(width, blockWidth + padding * 2)
    const backgroundHeight = blockHeight + padding * 2
    const backgroundX = fullWidth
      ? x
      : style.align === 'left'
        ? x
        : style.align === 'right'
          ? x + width - backgroundWidth
          : x + (width - backgroundWidth) / 2
    const backgroundY = y + (height - backgroundHeight) / 2
    const radius = style.backgroundRadius ?? Math.min(14, padding)
    ctx.fillStyle = style.backgroundGradient
      ? gradientFill(ctx, style.backgroundGradient, backgroundX, backgroundY, backgroundWidth, backgroundHeight)
      : style.backgroundColor ?? 'transparent'
    roundedRect(ctx, backgroundX, backgroundY, backgroundWidth, backgroundHeight, radius)
    ctx.fill()
    if (style.backgroundStroke) {
      roundedRect(ctx, backgroundX, backgroundY, backgroundWidth, backgroundHeight, radius)
      ctx.lineWidth = style.backgroundStroke.width
      ctx.strokeStyle = style.backgroundStroke.color
      ctx.stroke()
    }
  }

  if (style.shadowColor) {
    ctx.shadowColor = style.shadowColor
    ctx.shadowBlur = style.shadowBlur ?? 12
    ctx.shadowOffsetX = style.shadowOffsetX ?? 0
    ctx.shadowOffsetY = style.shadowOffsetY ?? 0
  }

  const textFill = style.gradient
    ? gradientFill(ctx, style.gradient, x, y, width, height)
    : style.color ?? '#ffffff'
  let remaining = Math.max(0, Math.floor(animation.visible))
  const underlineWidth = style.underline?.width ?? Math.max(2, fontSize * 0.08)
  const underlineOffset = style.underline?.offset ?? 0
  for (let columnIndex = 0; columnIndex < columns.length; columnIndex += 1) {
    const column = columns[columnIndex]!
    const shown = Math.max(0, Math.min(column.length, remaining))
    remaining -= column.length
    if (shown <= 0) continue
    // First column sits on the right: traditional vertical reading runs right-to-left.
    const centreX = blockLeft + blockWidth - (columnIndex + 0.5) * columnStep
    for (let charIndex = 0; charIndex < shown; charIndex += 1) {
      const char = column[charIndex]!
      const centreY = blockTop + charIndex * stepY + fontSize / 2
      if (style.strokeWidth) {
        ctx.lineWidth = style.strokeWidth
        ctx.strokeStyle = style.strokeColor ?? '#000000'
        ctx.strokeText(char, centreX, centreY)
      }
      ctx.fillStyle = textFill
      ctx.fillText(char, centreX, centreY)
    }
    if (style.underline) {
      // In a vertical column the underline runs along the right side of the characters.
      const underlineX = centreX + fontSize * 0.55 + underlineOffset
      const underlineStart = blockTop + (stepY - fontSize) / 2
      const underlineEnd = blockTop + shown * stepY - (stepY - fontSize) / 2
      ctx.save()
      ctx.shadowColor = 'transparent'
      ctx.beginPath()
      ctx.moveTo(underlineX, underlineStart)
      ctx.lineTo(underlineX, underlineEnd)
      ctx.lineWidth = underlineWidth
      ctx.strokeStyle = style.underline.color ?? style.color ?? '#ffffff'
      ctx.stroke()
      ctx.restore()
    }
  }
}

/** Turns a project font id (or legacy family) into the CSS family the canvas should use. */
export type FontFamilyResolver = (family: string | undefined) => string

/**
 * The default refuses to paint text: callers must load the project font with
 * `ensureTimelineFonts` and pass the loaded-font resolver. Letting the canvas draw with an
 * unloaded family would silently fall back to a system font.
 */
const requireLoadedFont: FontFamilyResolver = (family) => {
  throw new Error(
    `Timeline text cannot be drawn without a loaded project font${
      family ? ` ("${family}")` : ''
    }; call ensureTimelineFonts and pass fontFamilyOf — system font fallback is disabled.`,
  )
}

interface RasterEntry {
  canvas: LayerCanvas
  width: number
  height: number
}

/** Bounded LRU of rendered canvases, so long edits cannot grow memory without limit. */
class RasterCache {
  private readonly entries = new Map<string, RasterEntry>()
  private pixels = 0
  constructor(
    private readonly maxEntries: number,
    private readonly maxPixels: number,
  ) {}
  get(key: string): RasterEntry | undefined {
    const entry = this.entries.get(key)
    if (!entry) return undefined
    this.entries.delete(key)
    this.entries.set(key, entry)
    return entry
  }
  set(key: string, entry: RasterEntry): void {
    const existing = this.entries.get(key)
    if (existing) {
      this.pixels -= existing.width * existing.height
      this.entries.delete(key)
    }
    this.entries.set(key, entry)
    this.pixels += entry.width * entry.height
    while (this.entries.size > this.maxEntries || this.pixels > this.maxPixels) {
      const oldest = this.entries.keys().next().value
      if (oldest === undefined) break
      const dropped = this.entries.get(oldest)!
      this.entries.delete(oldest)
      this.pixels -= dropped.width * dropped.height
    }
  }
  clear(): void {
    this.entries.clear()
    this.pixels = 0
  }
}

const textRasterCache = new RasterCache(64, 24_000_000)
const shapeRasterCache = new RasterCache(64, 8_000_000)
const maskRasterCache = new RasterCache(32, 16_000_000)

/** One reusable pair of canvases: masking allocates nothing per frame. */
let maskScratch: MaskScratch | null = null
/**
 * One reusable back buffer for frames with a motion overlay: the frame is composed here and
 * handed to the visible canvas in a single drawImage (see drawComposition).
 */
interface FrameBuffer {
  width: number
  height: number
  canvas: LayerCanvas
  ctx: CanvasRenderingContext2D
}

let frameBuffer: FrameBuffer | null = null

function frameBufferFor(width: number, height: number): FrameBuffer | null {
  if (frameBuffer && frameBuffer.width === width && frameBuffer.height === height) return frameBuffer
  const canvas = layerCanvas(width, height)
  if (!canvas) return null
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | null
  if (!ctx) return null
  frameBuffer = { width, height, canvas, ctx }
  return frameBuffer
}


/** Drop every cached raster and text layout; call after fonts or renderers change. */
export function clearCompositionCaches(): void {
  layoutCache.clear()
  textRasterCache.clear()
  shapeRasterCache.clear()
  maskRasterCache.clear()
  maskScratch = null
  frameBuffer = null
}

function rasterScaleOf(ctx: CanvasRenderingContext2D): number {
  const getTransform = (ctx as { getTransform?: () => { a: number; d: number } }).getTransform
  if (typeof getTransform !== 'function') return 1
  try {
    const matrix = getTransform.call(ctx)
    if (Number.isFinite(matrix.a) && matrix.a === matrix.d && matrix.a > 0) {
      return Math.min(3, Math.max(1, matrix.a))
    }
  } catch {
    // A context without a readable transform is drawn at 1×.
  }
  return 1
}

function createRaster(
  width: number,
  height: number,
): { canvas: LayerCanvas; ctx: CanvasRenderingContext2D } | null {
  const canvas = layerCanvas(width, height)
  if (!canvas) return null
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | null
  return ctx ? { canvas, ctx } : null
}

function applyOverlayAnimationTransform(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  animation: TextAnimationFrame,
  rotate: number,
): void {
  if (animation.offsetX !== 0 || animation.offsetY !== 0 || animation.scale !== 1 || rotate !== 0) {
    const centreX = x + width / 2
    const centreY = y + height / 2
    ctx.translate(centreX + animation.offsetX * width, centreY + animation.offsetY * height)
    if (rotate !== 0) ctx.rotate((rotate * Math.PI) / 180)
    if (animation.scale !== 1) ctx.scale(animation.scale, animation.scale)
    ctx.translate(-centreX, -centreY)
  }
}

function textRasterMargin(style: TextStyle): number {
  const shadow = style.shadowColor
    ? (style.shadowBlur ?? 12) * 2 +
      Math.max(Math.abs(style.shadowOffsetX ?? 0), Math.abs(style.shadowOffsetY ?? 0))
    : 0
  const underline = style.underline
    ? (style.underline.width ?? 8) + Math.abs(style.underline.offset ?? 0)
    : 0
  return Math.ceil(
    4 +
      (style.strokeWidth ?? 0) / 2 +
      (style.backgroundStroke?.width ?? 0) / 2 +
      shadow +
      underline,
  )
}

type PaintedTextStyle = ReturnType<typeof resolveTextStyle>

interface TextContent {
  overlay: EditOverlay
  style: PaintedTextStyle
  animation: TextAnimationFrame
  x: number
  y: number
  width: number
  height: number
  padding: number
  vertical: boolean
  layout: TextLayout | null
}

/** Paint the text box in composition coordinates; alpha, blend and motion are the caller's job. */
function paintTextContent(ctx: CanvasRenderingContext2D, content: TextContent): void {
  const { overlay, style, animation, x, y, width, height, padding, vertical, layout } = content
  if (vertical) {
    drawVerticalText(ctx, overlay, style, animation, { x, y, width, height, padding })
    return
  }
  const horizontalLayout = layout!
  const weight = style.fontWeight ?? (style.bold ? 700 : 400)
  ctx.font = `${style.italic ? 'italic ' : ''}${weight} ${horizontalLayout.fontSize}px ${
    style.fontFamily ?? timelineFontCss()
  }`
  if ('letterSpacing' in ctx || style.letterSpacing) {
    ;(ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${
      style.letterSpacing ?? 0
    }px`
  }
  ctx.textBaseline = 'top'
  ctx.textAlign = style.align

  // A typewriter reveals characters across the layout computed for the full text, so lines never
  // jump while the words arrive.
  let remaining = Math.max(0, Math.floor(animation.visible))
  const lines = horizontalLayout.lines.map((line) => {
    if (remaining <= 0) return ''
    const chars = Array.from(line)
    const shown = chars.slice(0, remaining).join('')
    remaining -= chars.length
    return shown
  })
  const lineHeight = horizontalLayout.lineHeight
  const blockHeight = Math.max(lineHeight, horizontalLayout.lines.length * lineHeight)
  const blockWidth = Math.min(
    horizontalLayout.maxWidth,
    Math.max(0, ...lines.map((line) => ctx.measureText(line).width)),
  )
  const top = y + (height - blockHeight) / 2
  const left =
    style.align === 'left' ? x + padding : style.align === 'right' ? x + width - padding : x + width / 2

  if (style.backgroundColor || style.backgroundGradient) {
    const fullWidth = style.backgroundFit === 'box'
    const backgroundWidth = fullWidth ? width : Math.min(width, blockWidth + padding * 2)
    const backgroundHeight = blockHeight + padding * 2
    const backgroundX = fullWidth
      ? x
      : style.align === 'left'
        ? x
        : style.align === 'right'
          ? x + width - backgroundWidth
          : x + (width - backgroundWidth) / 2
    const backgroundY = y + (height - backgroundHeight) / 2
    const radius = style.backgroundRadius ?? Math.min(14, padding)
    ctx.fillStyle = style.backgroundGradient
      ? gradientFill(ctx, style.backgroundGradient, backgroundX, backgroundY, backgroundWidth, backgroundHeight)
      : style.backgroundColor ?? 'transparent'
    roundedRect(ctx, backgroundX, backgroundY, backgroundWidth, backgroundHeight, radius)
    ctx.fill()
    if (style.backgroundStroke) {
      roundedRect(ctx, backgroundX, backgroundY, backgroundWidth, backgroundHeight, radius)
      ctx.lineWidth = style.backgroundStroke.width
      ctx.strokeStyle = style.backgroundStroke.color
      ctx.stroke()
    }
  }

  if (style.shadowColor) {
    ctx.shadowColor = style.shadowColor
    ctx.shadowBlur = style.shadowBlur ?? 12
    ctx.shadowOffsetX = style.shadowOffsetX ?? 0
    ctx.shadowOffsetY = style.shadowOffsetY ?? 0
  }

  const textFill = style.gradient
    ? gradientFill(ctx, style.gradient, x, y, width, height)
    : style.color
  lines.forEach((line, index) => {
    const lineY = top + index * lineHeight
    if (style.strokeWidth) {
      ctx.lineWidth = style.strokeWidth
      ctx.strokeStyle = style.strokeColor ?? '#000000'
      ctx.strokeText(line, left, lineY)
    }
    ctx.fillStyle = textFill
    ctx.fillText(line, left, lineY)
    if (style.underline && line) {
      const lineWidth = ctx.measureText(line).width
      const underlineWidth = style.underline.width ?? Math.max(2, horizontalLayout.fontSize * 0.08)
      const underlineX =
        style.align === 'left' ? left : style.align === 'right' ? left - lineWidth : left - lineWidth / 2
      const underlineY = lineY + horizontalLayout.fontSize + (style.underline.offset ?? 0)
      ctx.save()
      ctx.shadowColor = 'transparent'
      ctx.beginPath()
      ctx.moveTo(underlineX, underlineY)
      ctx.lineTo(underlineX + lineWidth, underlineY)
      ctx.lineWidth = underlineWidth
      ctx.strokeStyle = style.underline.color ?? style.color
      ctx.stroke()
      ctx.restore()
    }
  })
}

/** Paint one text overlay: background band, stroke, glow, then the words. */
export function drawTextOverlay(
  ctx: CanvasRenderingContext2D,
  overlay: EditOverlay,
  canvas: { width: number; height: number },
  local: number,
  fontFamilyOf: FontFamilyResolver = requireLoadedFont,
  cacheSalt = '',
): void {
  const box = resolveOverlayBox(overlay)
  const resolved = resolveTextStyle(overlay)
  const style = { ...resolved, fontFamily: fontFamilyOf(resolved.fontFamily) }
  const animation = textAnimationAt(overlay, local)
  const x = box.x * canvas.width
  const y = box.y * canvas.height
  const width = box.w * canvas.width
  const height = box.h * canvas.height
  const vertical = style.typesetting === 'vertical'
  // Captions and subtitles prefer two lines; titles may use as many as the box holds.
  const preferredLines = overlay.kind === 'caption' || overlay.preset === 'subtitle' ? 2 : undefined
  const text = overlay.text ?? ''
  const opacity = (overlay.opacity ?? 1) * animation.opacity
  const animationRotate = (style.rotate ?? 0) + animation.rotate

  // Full text is static between animation changes: rasterise the box once and blit it, applying
  // opacity, blend and motion on the way in. Mid-typewriter frames still paint directly.
  if (animation.visible >= text.length) {
    const scale = rasterScaleOf(ctx)
    const margin = textRasterMargin(style)
    const key = JSON.stringify([
      text,
      style,
      box.x,
      box.y,
      box.w,
      box.h,
      canvas.width,
      canvas.height,
      preferredLines ?? null,
      scale,
      cacheSalt,
    ])
    let cached = textRasterCache.get(key)
    if (!cached) {
      const rasterWidth = Math.ceil((width + margin * 2) * scale)
      const rasterHeight = Math.ceil((height + margin * 2) * scale)
      if (rasterWidth > 0 && rasterHeight > 0 && rasterWidth <= 8192 && rasterHeight <= 8192) {
        const raster = createRaster(rasterWidth, rasterHeight)
        if (raster) {
          const layout = vertical
            ? null
            : layoutText(ctx, text, style, { width, height }, preferredLines)
          const padding = layout ? layout.padding : Math.max(8, Math.min(width, height) * 0.06)
          raster.ctx.save()
          raster.ctx.scale(scale, scale)
          paintTextContent(raster.ctx, {
            overlay,
            style,
            animation,
            x: margin,
            y: margin,
            width,
            height,
            padding,
            vertical,
            layout,
          })
          raster.ctx.restore()
          cached = { canvas: raster.canvas, width: rasterWidth, height: rasterHeight }
          textRasterCache.set(key, cached)
        }
      }
    }
    if (cached) {
      ctx.save()
      ctx.globalAlpha = opacity
      ctx.globalCompositeOperation = blendModeOperation(overlay.blendMode)
      applyOverlayAnimationTransform(ctx, x, y, width, height, animation, animationRotate)
      ctx.drawImage(
        cached.canvas as CanvasImageSource,
        x - margin,
        y - margin,
        width + margin * 2,
        height + margin * 2,
      )
      ctx.restore()
      return
    }
  }

  const layout = vertical
    ? null
    : layoutText(ctx, text, style, { width, height }, preferredLines)
  const padding = layout ? layout.padding : Math.max(8, Math.min(width, height) * 0.06)
  ctx.save()
  ctx.globalAlpha = opacity
  ctx.globalCompositeOperation = blendModeOperation(overlay.blendMode)
  applyOverlayAnimationTransform(ctx, x, y, width, height, animation, animationRotate)
  paintTextContent(ctx, { overlay, style, animation, x, y, width, height, padding, vertical, layout })
  ctx.restore()
}

function paintShapeContent(
  ctx: CanvasRenderingContext2D,
  overlay: EditOverlay,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  const shape = overlay.shape ?? 'rect'
  const stroke = overlay.stroke
  const hasFill = Boolean(overlay.gradient || overlay.fill)
  const fill = overlay.gradient
    ? gradientFill(ctx, overlay.gradient, x, y, width, height)
    : (overlay.fill ?? '#ffffff')
  if (shape === 'rect' || shape === 'ellipse') {
    if (shape === 'ellipse') {
      ctx.beginPath()
      ctx.ellipse(x + width / 2, y + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2)
      ctx.closePath()
    } else {
      roundedRect(ctx, x, y, width, height, (overlay.radius ?? 0) * Math.min(width, height))
    }
    if (hasFill || !stroke) {
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (stroke) {
      ctx.lineWidth = stroke.width
      ctx.strokeStyle = stroke.color
      ctx.stroke()
    }
  } else {
    const cy = y + height / 2
    const startX = x
    const endX = x + width
    const lineWidth = stroke?.width ?? Math.max(2, Math.min(width, height) * 0.06)
    const color = stroke?.color ?? overlay.fill ?? '#ffffff'
    ctx.beginPath()
    ctx.moveTo(startX, cy)
    ctx.lineTo(endX, cy)
    if (shape === 'arrow') {
      const head = Math.min(Math.max(6, lineWidth * 4), height / 2, width / 2)
      ctx.moveTo(endX, cy)
      ctx.lineTo(endX - head, cy - head * 0.7)
      ctx.moveTo(endX, cy)
      ctx.lineTo(endX - head, cy + head * 0.7)
    }
    ctx.lineWidth = lineWidth
    ctx.strokeStyle = color
    ctx.stroke()
  }
}

/** Paint one basic shape: a filled/stroked box, ellipse, line or arrow. */
export function drawShapeOverlay(
  ctx: CanvasRenderingContext2D,
  overlay: EditOverlay,
  canvas: { width: number; height: number },
  local = 0,
): void {
  const box = overlay.box ?? { x: 0.1, y: 0.3, w: 0.8, h: 0.4 }
  const x = box.x * canvas.width
  const y = box.y * canvas.height
  const width = box.w * canvas.width
  const height = box.h * canvas.height
  const animation = textAnimationAt(overlay, local)
  const opacity = (overlay.opacity ?? 1) * animation.opacity
  if (!(opacity > 0) || !(width > 0) || !(height > 0)) return
  const shape = overlay.shape ?? 'rect'
  const rotate = (overlay.rotate ?? 0) + animation.rotate

  // A shape's geometry, fill and stroke are static; only opacity and its motion vary by moment.
  // Rasterise the box once (with room for the stroke) and transform the cached bitmap.
  const scale = rasterScaleOf(ctx)
  const strokeWidth =
    shape === 'rect' || shape === 'ellipse'
      ? (overlay.stroke?.width ?? 0)
      : (overlay.stroke?.width ?? Math.max(2, Math.min(width, height) * 0.06))
  const margin = Math.ceil(2 + strokeWidth / 2)
  const key = JSON.stringify([
    shape,
    box.x,
    box.y,
    box.w,
    box.h,
    canvas.width,
    canvas.height,
    overlay.fill ?? null,
    overlay.gradient ?? null,
    overlay.stroke ?? null,
    overlay.radius ?? null,
    scale,
  ])
  let cached = shapeRasterCache.get(key)
  if (!cached) {
    const rasterWidth = Math.ceil((width + margin * 2) * scale)
    const rasterHeight = Math.ceil((height + margin * 2) * scale)
    if (rasterWidth > 0 && rasterHeight > 0 && rasterWidth <= 8192 && rasterHeight <= 8192) {
      const raster = createRaster(rasterWidth, rasterHeight)
      if (raster) {
        raster.ctx.save()
        raster.ctx.scale(scale, scale)
        paintShapeContent(raster.ctx, overlay, margin, margin, width, height)
        raster.ctx.restore()
        cached = { canvas: raster.canvas, width: rasterWidth, height: rasterHeight }
        shapeRasterCache.set(key, cached)
      }
    }
  }
  if (cached) {
    ctx.save()
    ctx.globalAlpha = Math.min(1, Math.max(0, opacity))
    ctx.globalCompositeOperation = blendModeOperation(overlay.blendMode)
    applyOverlayAnimationTransform(ctx, x, y, width, height, animation, rotate)
    ctx.drawImage(
      cached.canvas as CanvasImageSource,
      x - margin,
      y - margin,
      width + margin * 2,
      height + margin * 2,
    )
    ctx.restore()
    return
  }

  ctx.save()
  ctx.globalAlpha = Math.min(1, Math.max(0, opacity))
  ctx.globalCompositeOperation = blendModeOperation(overlay.blendMode)
  applyOverlayAnimationTransform(ctx, x, y, width, height, animation, rotate)
  paintShapeContent(ctx, overlay, x, y, width, height)
  ctx.restore()
}

/** Paint a picture-in-picture box: contain fit inside the overlay's box. */
export function drawOverlayPicture(
  ctx: CanvasRenderingContext2D,
  overlay: EditOverlay,
  canvas: { width: number; height: number },
  picture: Picture,
  local = 0,
): void {
  const box = resolveOverlayBox(overlay)
  const x = box.x * canvas.width
  const y = box.y * canvas.height
  const width = box.w * canvas.width
  const height = box.h * canvas.height
  const animation = textAnimationAt(overlay, local)
  const scale = Math.min(width / picture.width, height / picture.height)
  const drawnWidth = picture.width * scale
  const drawnHeight = picture.height * scale
  const frame = overlay.frame
  const radius = frame?.radius ? Math.min(width, height) * frame.radius : 0
  const alpha = Math.min(1, Math.max(0, (overlay.opacity ?? 1) * animation.opacity))
  if (!(alpha > 0)) return
  const centreX = x + width / 2
  const centreY = y + height / 2
  const applyAnimation = () => {
    if (
      animation.offsetX !== 0 ||
      animation.offsetY !== 0 ||
      animation.scale !== 1 ||
      animation.rotate !== 0
    ) {
      ctx.translate(centreX + animation.offsetX * width, centreY + animation.offsetY * height)
      if (animation.rotate !== 0) ctx.rotate((animation.rotate * Math.PI) / 180)
      if (animation.scale !== 1) ctx.scale(animation.scale, animation.scale)
      ctx.translate(-centreX, -centreY)
    }
  }

  ctx.save()
  ctx.globalAlpha = alpha
  ctx.globalCompositeOperation = blendModeOperation(overlay.blendMode)
  applyAnimation()
  if (frame) {
    // A frame implies a matte: the box is filled black behind the picture, so a 16:9 clip in a
    // square box reads as a framed window rather than a picture floating over the film.
    roundedRect(ctx, x, y, width, height, radius)
    ctx.fillStyle = '#000000'
    ctx.fill()
    roundedRect(ctx, x, y, width, height, radius)
    ctx.clip()
  }
  picture.draw(ctx, x + (width - drawnWidth) / 2, y + (height - drawnHeight) / 2, drawnWidth, drawnHeight)
  ctx.restore()

  if (frame && frame.width > 0) {
    // Half the stroke sits inside the edge and half outside — the same reading as a CSS border.
    const inset = Math.min(frame.width / 2, width / 2, height / 2)
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.globalCompositeOperation = blendModeOperation(overlay.blendMode)
    applyAnimation()
    ctx.strokeStyle = frame.color
    ctx.lineWidth = frame.width
    roundedRect(
      ctx,
      x + inset,
      y + inset,
      Math.max(1, width - inset * 2),
      Math.max(1, height - inset * 2),
      Math.max(0, radius - inset),
    )
    ctx.stroke()
    ctx.restore()
  }
}

/** The clip that owns the picture at a moment: the topmost track with a clip under it. */
export function ownerAt(clips: readonly RenderClip[], time: number): RenderClip | null {
  let owner: RenderClip | null = null
  for (const clip of clips) {
    if (clip.kind === 'audio' || clip.hidden) continue
    if (time < clip.start || time >= clip.start + clip.duration) continue
    // On one track, the clip that starts later covers the earlier one — the same rule as
    // `videoClipAt`, so the document's answer and the painted picture agree when clips overlap.
    if (
      !owner ||
      clip.track > owner.track ||
      (clip.track === owner.track && clip.start >= owner.start)
    ) {
      owner = clip
    }
  }
  return owner
}

/**
 * The clip on one picture track that covers a moment, when clips on that track overlap.
 * The later start wins — the same rule `ownerAt` and `videoClipAt` use.
 */
export function activeClipOnTrack(
  clips: readonly RenderClip[],
  time: number,
): RenderClip | null {
  let active: RenderClip | null = null
  for (const clip of clips) {
    if (clip.kind === 'audio' || clip.hidden) continue
    if (time < clip.start || time >= clip.start + clip.duration) continue
    if (!active || clip.start >= active.start) active = clip
  }
  return active
}

/** Picture clips grouped by track, so a transition can find both of its sides. */
export function pictureTracksOf(clips: readonly RenderClip[]): Map<number, RenderClip[]> {
  const tracks = new Map<number, RenderClip[]>()
  for (const clip of clips) {
    if (clip.kind === 'audio' || clip.hidden) continue
    const list = tracks.get(clip.track) ?? []
    list.push(clip)
    tracks.set(clip.track, list)
  }
  for (const list of tracks.values()) list.sort((left, right) => left.start - right.start)
  return tracks
}

/** A transition covering a moment, with both sides' local times. */
export interface TransitionFrame {
  kind: TransitionKind
  progress: number
  from: { clip: RenderClip; local: number }
  to: { clip: RenderClip; local: number }
}

const held = (target: RenderClip, local: number) =>
  Math.min(Math.max(0, local), Math.max(0, target.duration - 1e-3))

/**
 * Mirrors `transitionAt` in the document for one track. A transition is centred on the cut;
 * whichever side is outside its own window holds its edge frame.
 */
export function transitionFrameOnTrack(
  clips: readonly RenderClip[],
  time: number,
): TransitionFrame | null {
  const current = clips.find((item) => time >= item.start && time < item.start + item.duration)
  if (!current) return null
  const next = clips.find((item) => Math.abs(item.start - (current.start + current.duration)) < 1e-6)
  const previous = clips.find((item) => Math.abs(item.start + item.duration - current.start) < 1e-6)
  if (next?.transition) {
    const half = next.transition.duration / 2
    const cut = current.start + current.duration
    if (time >= cut - half) {
      return {
        kind: next.transition.kind,
        progress: Math.min(1, Math.max(0, (time - (cut - half)) / next.transition.duration)),
        from: { clip: current, local: held(current, time - current.start) },
        to: { clip: next, local: held(next, time - next.start) },
      }
    }
  }
  if (current.transition && previous) {
    const half = current.transition.duration / 2
    if (time < current.start + half) {
      return {
        kind: current.transition.kind,
        progress: Math.min(
          1,
          Math.max(0, (time - (current.start - half)) / current.transition.duration),
        ),
        from: { clip: previous, local: held(previous, time - previous.start) },
        to: { clip: current, local: held(current, time - current.start) },
      }
    }
  }
  return null
}

/** The topmost track's transition at a moment (kept for callers that only ask about one). */
export function transitionFrameAt(
  tracks: Map<number, RenderClip[]>,
  time: number,
): TransitionFrame | null {
  const trackIndexes = [...tracks.keys()].sort((left, right) => right - left)
  for (const trackIndex of trackIndexes) {
    const transition = transitionFrameOnTrack(tracks.get(trackIndex)!, time)
    if (transition) return transition
  }
  return null
}

/** Await only when a source actually returns a promise, so a synchronous preview draws atomically. */
const isThenable = <T>(value: T | Promise<T>): value is Promise<T> =>
  typeof (value as Promise<T> | null)?.then === 'function'

type LayerCanvas = HTMLCanvasElement | OffscreenCanvas

interface MaskScratch {
  width: number
  height: number
  layer: LayerCanvas
  layerCtx: CanvasRenderingContext2D
  mask: LayerCanvas
  maskCtx: CanvasRenderingContext2D
}

function layerCanvas(width: number, height: number): LayerCanvas | null {
  if (typeof OffscreenCanvas !== 'undefined') {
    try {
      return new OffscreenCanvas(width, height)
    } catch {
      return null
    }
  }
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    return canvas
  }
  return null
}

function scratchFor(width: number, height: number): MaskScratch | null {
  if (maskScratch && maskScratch.width === width && maskScratch.height === height) {
    return maskScratch
  }
  const layer = layerCanvas(width, height)
  const mask = layerCanvas(width, height)
  if (!layer || !mask) return null
  // The layer is the canvas pixel work reads back (chroma key): ask for a CPU-backed context up
  // front, so Chromium does not migrate it after the first getImageData (and warn doing so).
  const layerCtx = layer.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | null
  const maskCtx = mask.getContext('2d') as CanvasRenderingContext2D | null
  if (!layerCtx || !maskCtx) return null
  maskScratch = { width, height, layer, layerCtx, mask, maskCtx }
  return maskScratch
}

/**
 * Paint the combined mask: `add` paints the shape, `subtract` cuts it away, `intersect` clips to
 * the overlap. A leading subtract or intersect starts from a full frame so its first shape has
 * something to cut or clip. `feather` blurs each shape as it is painted, so an edge stays soft
 * rather than becoming a hard staircase.
 */
function paintMask(
  ctx: CanvasRenderingContext2D,
  masks: readonly EditMask[],
  width: number,
  height: number,
): void {
  ctx.save()
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = '#ffffff'
  ctx.filter = 'none'
  let first = true
  for (const mask of masks) {
    const opacity = Math.min(1, Math.max(0, Number.isFinite(mask.opacity) ? mask.opacity : 1))
    if (opacity <= 0) continue
    const combine = mask.combine ?? (mask.inverted ? 'subtract' : 'add')
    if (first && combine !== 'add') {
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
      ctx.fillRect(0, 0, width, height)
    }
    first = false
    ctx.globalAlpha = opacity
    ctx.globalCompositeOperation =
      combine === 'subtract'
        ? 'destination-out'
        : combine === 'intersect'
          ? 'destination-in'
          : 'source-over'
    ctx.filter = mask.feather > 0 ? `blur(${mask.feather}px)` : 'none'
    traceMaskShape(ctx, mask, width, height)
    ctx.fill()
  }
  ctx.restore()
}

function applyMasks(
  layerCtx: CanvasRenderingContext2D,
  masks: readonly EditMask[],
  width: number,
  height: number,
  cacheable = true,
): boolean {
  const scratch = scratchFor(width, height)
  if (!scratch) return false
  if (cacheable) {
    // A static mask's alpha is the same every frame; keep the painted matte, not just its path.
    const key = JSON.stringify([width, height, masks])
    let cached = maskRasterCache.get(key)
    if (!cached) {
      const raster = createRaster(width, height)
      if (!raster) return false
      paintMask(raster.ctx, masks, width, height)
      cached = { canvas: raster.canvas, width, height }
      maskRasterCache.set(key, cached)
    }
    layerCtx.save()
    layerCtx.globalCompositeOperation = 'destination-in'
    layerCtx.filter = 'none'
    layerCtx.drawImage(cached.canvas as CanvasImageSource, 0, 0)
    layerCtx.restore()
    return true
  }
  paintMask(scratch.maskCtx, masks, width, height)
  layerCtx.save()
  layerCtx.globalCompositeOperation = 'destination-in'
  layerCtx.filter = 'none'
  layerCtx.drawImage(scratch.mask, 0, 0)
  layerCtx.restore()
  return true
}

/**
 * Run the clip's pixel looks — chroma key then outline — over one painted layer with a single
 * read-back/write-back. Calling them separately doubled the full-frame ImageData round trip,
 * and a keyed clip that also carries the sticker outline is the common case. When a grade sits
 * between them (key first, then grade, then outline) the caller invokes this twice, once per look.
 */
function applyLayerLooks(
  layerCtx: CanvasRenderingContext2D,
  key: ChromaKey | undefined,
  outline: ClipOutline | undefined,
  width: number,
  height: number,
): void {
  if (!key && !outline) return
  const resolvedKey = key ? resolveChromaKey(key) : null
  const resolvedOutline = outline ? resolveOutline(outline) : null
  if (!resolvedKey && !resolvedOutline) return
  const ctx = layerCtx as unknown as PixelContext
  if (typeof ctx.getImageData !== 'function' || typeof ctx.putImageData !== 'function') return
  const image = ctx.getImageData(0, 0, width, height)
  if (resolvedKey) chromaKeyPixels(image.data, resolvedKey, width, height)
  if (resolvedOutline) outlinePixels(image.data, width, height, resolvedOutline)
  ctx.putImageData(image, 0, 0)
}

/**
 * Apply the clip's grade to the layer after the key has cut the screen out. Standard NLE order
 * is key on source colours, then grade/blur the keyed result: grading or blurring before the key
 * shifts the chroma cut and smears the screen colour into the silhouette. The scratch mask canvas
 * is free here (regions and masks run later) and serves as the filtered copy.
 */
function applyLayerGrade(
  scratch: MaskScratch,
  filter: string,
  width: number,
  height: number,
): void {
  if (filter === 'none') return
  const { layerCtx, mask, maskCtx } = scratch
  maskCtx.save()
  maskCtx.globalAlpha = 1
  maskCtx.globalCompositeOperation = 'source-over'
  maskCtx.clearRect(0, 0, width, height)
  maskCtx.filter = filter
  maskCtx.drawImage(layerCtx.canvas as CanvasImageSource, 0, 0)
  maskCtx.restore()
  layerCtx.save()
  layerCtx.globalAlpha = 1
  layerCtx.globalCompositeOperation = 'source-over'
  layerCtx.filter = 'none'
  layerCtx.clearRect(0, 0, width, height)
  layerCtx.drawImage(mask as CanvasImageSource, 0, 0)
  layerCtx.restore()
}

let warnedLayerFallback = false

/** Say once when a host cannot allocate a layer canvas, instead of dropping looks silently. */
function noteLayerFallback(): void {
  if (warnedLayerFallback) return
  warnedLayerFallback = true
  console.warn('[timeline] pixel looks skipped: this host has no scratch canvas for clip layers')
}

/**
 * Blur or pixelate rectangles of the painted clip. The region is sampled from the layer itself,
 * so it covers whatever the clip drew there — a watermark, a logo, a face — after the grade and
 * before any mask.
 */
function applyRegions(
  layerCtx: CanvasRenderingContext2D,
  regions: readonly BlurRegion[],
  width: number,
  height: number,
): void {
  if (regions.length === 0) return
  const scratch = scratchFor(width, height)
  if (!scratch) return
  const { mask, maskCtx } = scratch

  for (const region of regions) {
    const x = Math.max(0, Math.min(width - 1, region.x * width))
    const y = Math.max(0, Math.min(height - 1, region.y * height))
    const w = Math.max(1, Math.min(width - x, region.w * width))
    const h = Math.max(1, Math.min(height - y, region.h * height))

    maskCtx.save()
    maskCtx.globalCompositeOperation = 'source-over'
    maskCtx.globalAlpha = 1
    maskCtx.clearRect(0, 0, width, height)
    if (region.mode === 'mosaic') {
      const cell = Math.max(2, Math.min(64, region.strength))
      const smallWidth = Math.max(1, Math.floor(w / cell))
      const smallHeight = Math.max(1, Math.floor(h / cell))
      maskCtx.imageSmoothingEnabled = true
      maskCtx.drawImage(layerCtx.canvas, x, y, w, h, 0, 0, smallWidth, smallHeight)
      layerCtx.save()
      layerCtx.beginPath()
      layerCtx.rect(x, y, w, h)
      layerCtx.clip()
      layerCtx.imageSmoothingEnabled = false
      layerCtx.drawImage(mask, 0, 0, smallWidth, smallHeight, x, y, w, h)
      layerCtx.imageSmoothingEnabled = true
      layerCtx.restore()
    } else {
      maskCtx.filter = `blur(${Math.max(1, Math.min(60, region.strength))}px)`
      maskCtx.drawImage(layerCtx.canvas, 0, 0)
      layerCtx.save()
      layerCtx.beginPath()
      layerCtx.rect(x, y, w, h)
      layerCtx.clip()
      layerCtx.filter = 'none'
      layerCtx.drawImage(mask, 0, 0)
      layerCtx.restore()
    }
    maskCtx.restore()
  }
}

export interface CompositionFrame {
  ctx: CanvasRenderingContext2D
  /** Composition size in pixels. */
  canvas: { width: number; height: number }
  clips: readonly RenderClip[]
  overlays: readonly EditOverlay[]
  /** Timeline seconds. */
  time: number
  pictureOf: PictureSource
  overlayPictureOf: OverlayPictureSource
  /** Motion component frames; omitted means motion overlays render nothing. */
  motionOf?: MotionFrameSource
  /**
   * Compose a frame carrying a motion overlay on the reusable back buffer and present it with one
   * drawImage. On by default so a visible preview never shows the bare ground while a worker frame
   * is in flight; an offscreen host that snapshots the canvas after every frame (export) turns it
   * off so the frame lands on its own canvas directly.
   */
  bufferMotion?: boolean
  /**
   * How to turn a project font id into a CSS family. Guarded callers pass the alias of the
   * FontFace they loaded (after checking coverage); omitted keeps the catalog family mapping.
   */
  fontFamilyOf?: FontFamilyResolver
  /**
   * Invalidate cached text rasters when the loaded font changes under the same family alias
   * (for example after a project font file is replaced). Omitted means the alias is enough.
   */
  fontVersion?: string | number
  /**
   * Ground colour behind the tracks. Omitted or `black` paints the opaque black frame the player
   * shows; `transparent` clears to alpha 0 instead, for transparent PNG/GIF output (the canvas
   * must be created with alpha: true).
   */
  background?: 'black' | 'transparent'
}

/**
 * Paint one composition frame: black ground, every visible picture track from bottom to top (each
 * with its own transition), then overlays back to front. Callers supply the frame sources;
 * everything else is the document's own answer.
 */
export async function drawComposition(frame: CompositionFrame): Promise<void> {
  const { ctx, canvas, overlays, time, motionOf } = frame
  // A motion overlay's picture comes back asynchronously (a worker round-trip). Painting the clear
  // and the picture straight onto the visible canvas in two steps left a playing preview black:
  // every clock tick cleared again and handed the frame to the screen before the bitmap returned.
  // Such a frame is composed on the back buffer and reaches the canvas in one drawImage, so the
  // screen always shows either the previous complete frame or the new one, never the bare ground.
  const buffered =
    frame.bufferMotion !== false &&
    !!motionOf &&
    typeof (ctx as { drawImage?: unknown }).drawImage === 'function' &&
    overlaysAt(overlays, time).some((overlay) => overlay.kind === 'motion')
  const buffer = buffered ? frameBufferFor(canvas.width, canvas.height) : null
  if (!buffer) {
    await paintComposition(ctx, frame)
    return
  }
  buffer.ctx.clearRect(0, 0, canvas.width, canvas.height)
  await paintComposition(buffer.ctx, frame)
  ctx.save()
  ctx.globalAlpha = 1
  ctx.filter = 'none'
  ctx.globalCompositeOperation = 'source-over'
  ctx.drawImage(buffer.canvas as CanvasImageSource, 0, 0)
  ctx.restore()
}

/** Everything drawComposition paints, onto whichever context it is given. */
async function paintComposition(
  ctx: CanvasRenderingContext2D,
  frame: CompositionFrame,
): Promise<void> {
  const {
    canvas,
    clips,
    overlays,
    time,
    pictureOf,
    overlayPictureOf,
    motionOf,
    fontFamilyOf,
    fontVersion,
  } = frame
  ctx.save()
  ctx.globalAlpha = 1
  ctx.filter = 'none'
  if (frame.background === 'transparent') {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
  } else {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  ctx.restore()

  const pictures = pictureTracksOf(clips)

  const drawClip = async (clip: RenderClip, local: number, alphaScale: number) => {
    const source = pictureOf(clip, local)
    const picture = isThenable(source) ? await source : source
    if (!picture) return
    // Keyframed placement is resolved here, so the preview, the snapshot and the export all read
    // the same interpolated transform for the same moment.
    const visual = clipVisualAt(clip, local)
    const styled: RenderClip = { ...clip, transform: visual.transform, opacity: visual.opacity }
    const paint = (target: CanvasRenderingContext2D, blend = true, grade = true): void =>
      drawPicture(
        target,
        canvas,
        styled,
        picture.width,
        picture.height,
        (x, y, width, height) => picture.draw(target, x, y, width, height),
        alphaScale,
        blend,
        grade,
      )

    // A keyframed mask is resolved at the same clip-local moment as placement, so a moving box
    // reads from one place on every path that paints this clip.
    const masks = (clip.masks ?? []).map((mask) => maskAt(mask, local))
    const masksKeyframed = (clip.masks ?? []).some((mask) => (mask.keyframes?.length ?? 0) > 0)
    const regions = clip.effect?.regions ?? []
    const key = clip.effect?.key
    const outline = clip.effect?.outline
    if (masks.length === 0 && regions.length === 0 && !key && !outline) {
      paint(ctx)
    } else {
      // Masking, keying, outlining and regional blur all need the clip as its own layer: the
      // picture is drawn whole, edited in place, and only then does the layer reach the frame.
      const scratch = scratchFor(canvas.width, canvas.height)
      if (!scratch) {
        noteLayerFallback()
        paint(ctx)
      } else {
        // Key on source colours first; when the clip is graded, the grade runs on the keyed layer
        // (and before the stroke, so the stroke keeps its own colour and wraps the keyed result).
        const filter = effectFilter(resolveEffect(clip.effect))
        const gradeAfterKey = !!key && filter !== 'none'
        scratch.layerCtx.clearRect(0, 0, canvas.width, canvas.height)
        paint(scratch.layerCtx, false, !gradeAfterKey)
        if (gradeAfterKey) {
          applyLayerLooks(scratch.layerCtx, key, undefined, canvas.width, canvas.height)
          applyLayerGrade(scratch, filter, canvas.width, canvas.height)
          applyLayerLooks(scratch.layerCtx, undefined, outline, canvas.width, canvas.height)
        } else {
          applyLayerLooks(scratch.layerCtx, key, outline, canvas.width, canvas.height)
        }
        applyRegions(scratch.layerCtx, regions, canvas.width, canvas.height)
        if (
          masks.length === 0 ||
          applyMasks(scratch.layerCtx, masks, canvas.width, canvas.height, !masksKeyframed)
        ) {
          ctx.save()
          ctx.globalAlpha = 1
          ctx.filter = 'none'
          // The layer blends with the frame here: painting the blend into a blank layer would
          // have applied it against transparency (i.e. treated it as source-over).
          ctx.globalCompositeOperation = blendModeOperation(clip.blendMode)
          ctx.drawImage(scratch.layer, 0, 0)
          ctx.restore()
        } else {
          noteLayerFallback()
          paint(ctx)
        }
      }
    }
    picture.release?.()
  }

  const drawTransition = async (transition: TransitionFrame) => {
    if (isLayeredTransition(transition.kind)) {
      // The outgoing picture is the base; the incoming one arrives on top with its own motion.
      await drawClip(transition.from.clip, transition.from.local, 1)
      const arrival = arrivalStyle(transition.kind, transition.progress)
      ctx.save()
      if (arrival.wipe < 1) {
        ctx.beginPath()
        ctx.rect(0, 0, canvas.width * arrival.wipe, canvas.height)
        ctx.clip()
      }
      if (arrival.slide > 0) ctx.translate(canvas.width * arrival.slide, 0)
      if (arrival.scale !== 1) {
        ctx.translate(canvas.width / 2, canvas.height / 2)
        ctx.scale(arrival.scale, arrival.scale)
        ctx.translate(-canvas.width / 2, -canvas.height / 2)
      }
      await drawClip(transition.to.clip, transition.to.local, arrival.opacity)
      ctx.restore()
    } else {
      const phase = transition.progress < 0.5 ? transition.from : transition.to
      await drawClip(phase.clip, phase.local, 1)
      const strength = 1 - Math.abs(transition.progress * 2 - 1)
      ctx.save()
      ctx.globalAlpha = strength
      ctx.fillStyle = transition.kind === 'dip-black' ? '#000000' : '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.restore()
    }
  }

  // Paint every visible picture track in order: lower tracks first, higher tracks above. A track
  // with no clip (or a transparent area inside a transformed/scaled clip) lets the lower picture
  // show through instead of covering the whole frame.
  const trackIndexes = [...pictures.keys()].sort((left, right) => left - right)
  for (const trackIndex of trackIndexes) {
    const onTrack = pictures.get(trackIndex)!
    const transition = transitionFrameOnTrack(onTrack, time)
    if (transition) {
      await drawTransition(transition)
      continue
    }
    const active = activeClipOnTrack(onTrack, time)
    if (active) await drawClip(active, time - active.start, 1)
  }

  // Overlays are painted back to front: words, then boxes with a picture.
  for (const overlay of overlaysAt(overlays, time)) {
    const local = time - overlay.start
    if (isTextOverlay(overlay)) {
      drawTextOverlay(
        ctx,
        overlay,
        canvas,
        local,
        fontFamilyOf,
        fontVersion === undefined ? '' : String(fontVersion),
      )
      continue
    }
    if (overlay.kind === 'shape') {
      drawShapeOverlay(ctx, overlay, canvas, local)
      continue
    }
    if (overlay.kind === 'motion') {
      if (!motionOf) continue
      const motionSource = motionOf(overlay, (overlay.in ?? 0) + local)
      const motionPicture = isThenable(motionSource) ? await motionSource : motionSource
      if (!motionPicture) continue
      drawOverlayPicture(ctx, overlay, canvas, motionPicture, local)
      motionPicture.release?.()
      continue
    }
    const source = overlayPictureOf(overlay, local)
    const picture = isThenable(source) ? await source : source
    if (!picture) continue
    drawOverlayPicture(ctx, overlay, canvas, picture, local)
    picture.release?.()
  }
}
