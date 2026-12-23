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
import { effectFilter, resolveEffect, type BlurRegion, type ClipEffect } from './effects.ts'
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
): void {
  const transform = clip.transform
  const x = transform?.x ?? 0
  const y = transform?.y ?? 0
  const scale = transform?.scale ?? 1
  const rotation = transform?.rotation ?? 0
  const radius = transform?.radius ?? 0

  ctx.save()
  ctx.globalAlpha = Math.min(1, Math.max(0, clip.opacity ?? 1)) * Math.min(1, Math.max(0, alphaScale))
  ctx.globalCompositeOperation = blendModeOperation(clip.blendMode)
  // Canvas accepts the same filter functions CSS does, so a graded frame matches the preview.
  const filter = effectFilter(resolveEffect(clip.effect))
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

/**
 * Fit words into a text box: keep the requested size when the balanced wrap fits, shrink only as
 * far as needed (never below 60%), and as a last resort use the box's height and ellipsize. The
 * result is pure measurement, so preview, snapshot, export and the browser runtime all agree.
 */
export function layoutText(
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

/** Paint one text overlay: background band, stroke, glow, then the words. */
export function drawTextOverlay(
  ctx: CanvasRenderingContext2D,
  overlay: EditOverlay,
  canvas: { width: number; height: number },
  local: number,
  fontFamilyOf: FontFamilyResolver = requireLoadedFont,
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
  const layout = vertical
    ? null
    : layoutText(ctx, overlay.text ?? '', style, { width, height }, preferredLines)
  const padding = layout ? layout.padding : Math.max(8, Math.min(width, height) * 0.06)

  ctx.save()
  ctx.globalAlpha = (overlay.opacity ?? 1) * animation.opacity
  ctx.globalCompositeOperation = blendModeOperation(overlay.blendMode)
  // Preset motion, loop and keyframes are applied about the box centre.
  const animationRotate = (style.rotate ?? 0) + animation.rotate
  if (
    animation.offsetX !== 0 ||
    animation.offsetY !== 0 ||
    animation.scale !== 1 ||
    animationRotate !== 0
  ) {
    const centreX = x + width / 2
    const centreY = y + height / 2
    ctx.translate(centreX + animation.offsetX * width, centreY + animation.offsetY * height)
    if (animationRotate !== 0) ctx.rotate((animationRotate * Math.PI) / 180)
    if (animation.scale !== 1) ctx.scale(animation.scale, animation.scale)
    ctx.translate(-centreX, -centreY)
  }
  if (vertical) {
    drawVerticalText(ctx, overlay, style, animation, { x, y, width, height, padding })
    ctx.restore()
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
  ctx.restore()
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
  const stroke = overlay.stroke
  const hasFill = Boolean(overlay.gradient || overlay.fill)
  const fill = overlay.gradient
    ? gradientFill(ctx, overlay.gradient, x, y, width, height)
    : (overlay.fill ?? '#ffffff')

  ctx.save()
  ctx.globalAlpha = Math.min(1, Math.max(0, opacity))
  ctx.globalCompositeOperation = blendModeOperation(overlay.blendMode)
  const rotate = (overlay.rotate ?? 0) + animation.rotate
  if (
    animation.offsetX !== 0 ||
    animation.offsetY !== 0 ||
    animation.scale !== 1 ||
    rotate !== 0
  ) {
    const cx = x + width / 2
    const cy = y + height / 2
    ctx.translate(cx + animation.offsetX * width, cy + animation.offsetY * height)
    if (rotate !== 0) ctx.rotate((rotate * Math.PI) / 180)
    if (animation.scale !== 1) ctx.scale(animation.scale, animation.scale)
    ctx.translate(-cx, -cy)
  }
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

/** One reusable pair of canvases: masking allocates nothing per frame. */
let maskScratch: MaskScratch | null = null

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
  const layerCtx = layer.getContext('2d') as CanvasRenderingContext2D | null
  const maskCtx = mask.getContext('2d') as CanvasRenderingContext2D | null
  if (!layerCtx || !maskCtx) return null
  maskScratch = { width, height, layer, layerCtx, mask, maskCtx }
  return maskScratch
}

/**
 * Paint the combined mask: normal shapes add, inverted shapes cut away, and the first inverted
 * one starts from a full frame. `feather` blurs each shape as it is painted, so an edge stays soft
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
    if (first && mask.inverted) {
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
      ctx.fillRect(0, 0, width, height)
    }
    first = false
    ctx.globalAlpha = opacity
    ctx.globalCompositeOperation = mask.inverted ? 'destination-out' : 'source-over'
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
): boolean {
  const scratch = scratchFor(width, height)
  if (!scratch) return false
  paintMask(scratch.maskCtx, masks, width, height)
  layerCtx.save()
  layerCtx.globalCompositeOperation = 'destination-in'
  layerCtx.filter = 'none'
  layerCtx.drawImage(scratch.mask, 0, 0)
  layerCtx.restore()
  return true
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
   * How to turn a project font id into a CSS family. Guarded callers pass the alias of the
   * FontFace they loaded (after checking coverage); omitted keeps the catalog family mapping.
   */
  fontFamilyOf?: FontFamilyResolver
}

/**
 * Paint one composition frame: black ground, every visible picture track from bottom to top (each
 * with its own transition), then overlays back to front. Callers supply the frame sources;
 * everything else is the document's own answer.
 */
export async function drawComposition(frame: CompositionFrame): Promise<void> {
  const { ctx, canvas, clips, overlays, time, pictureOf, overlayPictureOf, motionOf, fontFamilyOf } = frame
  ctx.save()
  ctx.globalAlpha = 1
  ctx.filter = 'none'
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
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
    const paint = (target: CanvasRenderingContext2D): void =>
      drawPicture(
        target,
        canvas,
        styled,
        picture.width,
        picture.height,
        (x, y, width, height) => picture.draw(target, x, y, width, height),
        alphaScale,
      )

    // A keyframed mask is resolved at the same clip-local moment as placement, so a moving box
    // reads from one place on every path that paints this clip.
    const masks = (clip.masks ?? []).map((mask) => maskAt(mask, local))
    const regions = clip.effect?.regions ?? []
    if (masks.length === 0 && regions.length === 0) {
      paint(ctx)
    } else {
      // Masking and regional blur both need the clip as its own layer: the picture is drawn
      // whole, edited in place, and only then does the layer reach the frame.
      const scratch = scratchFor(canvas.width, canvas.height)
      if (!scratch) {
        paint(ctx)
      } else {
        scratch.layerCtx.clearRect(0, 0, canvas.width, canvas.height)
        paint(scratch.layerCtx)
        applyRegions(scratch.layerCtx, regions, canvas.width, canvas.height)
        if (masks.length === 0 || applyMasks(scratch.layerCtx, masks, canvas.width, canvas.height)) {
          ctx.save()
          ctx.globalAlpha = 1
          ctx.filter = 'none'
          ctx.globalCompositeOperation = 'source-over'
          ctx.drawImage(scratch.layer, 0, 0)
          ctx.restore()
        } else {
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
      drawTextOverlay(ctx, overlay, canvas, local, fontFamilyOf)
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
