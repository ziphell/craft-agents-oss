/**
 * Text and picture-in-picture overlays — the layer that sits on top of the cut.
 *
 * A subtitle and a 花字 are the same thing structurally: words with a time window, a box and a
 * look. A picture-in-picture is the same box with a source instead of words. Keeping them one
 * shape means the person, the agent and the exporter all reason about one list.
 *
 * Pure functions only: the document, the renderer and the export page import this module, and
 * none of them should drag a DOM or `fs` along with it.
 */

import {
  normalizeMotionParamRecord,
  type MotionParamValue,
} from './motion-component.ts'
import { isBlendMode, type BlendMode } from './blend.ts'
import { projectFontIdOf } from './fonts.ts'

export type { MotionParamValue }

export type TextPreset = 'subtitle' | 'title' | 'neon' | 'label'

export interface OverlayBox {
  /** Fractions of the composition, top-left origin. */
  x: number
  y: number
  w: number
  h: number
}

export type TextAlign = 'left' | 'center' | 'right'

/** How an overlay's words arrive and leave — MiniMax's `ta.*`. */
export type TextAnimationPreset =
  | 'fade'
  | 'slide-left'
  | 'slide-right'
  | 'slide-up'
  | 'slide-down'
  | 'scale'
  | 'typewriter'

export const TEXT_ANIMATIONS: Record<TextAnimationPreset, { label: string }> = {
  fade: { label: '淡入' },
  'slide-left': { label: '左滑入' },
  'slide-right': { label: '右滑入' },
  'slide-up': { label: '上滑入' },
  'slide-down': { label: '下滑入' },
  scale: { label: '缩放' },
  typewriter: { label: '打字机' },
}

export type TextAnimationEasing = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'back'
export type TextAnimationLoop = 'none' | 'pulse' | 'float' | 'sway' | 'spin'

export interface TextAnimation {
  preset: TextAnimationPreset
  /** Seconds it takes to arrive; omitted means 0.4, 0 means it is there at once. */
  inDuration?: number
  /** Seconds it takes to leave; omitted means 0.3, 0 means it leaves with the cut. */
  outDuration?: number
  /** Seconds to wait before the arrival starts; the overlay stays hidden until then. */
  delay?: number
  /** Curve used for arrival and leave; omitted means ease-out. */
  easing?: TextAnimationEasing
  /** Slide distance as a fraction of the box (0..1); omitted means 0.2. */
  distance?: number
  /** Continuous emphasis while the overlay is on screen. */
  loop?: TextAnimationLoop
  /** Seconds per loop cycle; omitted means 2. */
  loopPeriod?: number
}

/** One overlay keyframe: local seconds from the overlay start and the state at that moment. */
export interface OverlayKeyframe {
  at: number
  /** Offset as a fraction of the overlay box's width / height. */
  x?: number
  y?: number
  /** Multiplier about the box centre. */
  scale?: number
  /** Degrees about the box centre. */
  rotate?: number
  /** 0..1 multiplied into the overlay opacity. */
  opacity?: number
  /** Curve used from this keyframe to the next; omitted means linear. */
  easing?: TextAnimationEasing
}

/** A linear gradient: colours (and optional 0..1 stops) across a CSS-style angle. */
export interface TextGradient {
  /** Degrees; 180 (default) is top-to-bottom, 90 is left-to-right, 0 is bottom-to-top. */
  angle?: number
  /** Two to eight CSS colours. */
  colors: string[]
  /** Optional 0..1 offsets matching `colors`; omitted means evenly spaced. */
  stops?: number[]
}

/** A border drawn around the text background band, in composition pixels. */
export interface TextBackgroundStroke {
  width: number
  color: string
}

/** A line drawn under each line of text. */
export interface TextUnderline {
  color?: string
  /** Pixels; default is 8% of the font size. */
  width?: number
  /** Extra downward offset in pixels; may be negative. */
  offset?: number
}

/** Basic shapes a graphics track can carry. */
export type ShapeKind = 'rect' | 'ellipse' | 'line' | 'arrow'

/** Horizontal text reads left-to-right; vertical stacks characters top-to-bottom, columns right-to-left. */
export type TextTypesetting = 'horizontal' | 'vertical'

export interface TextStyle {
  fontFamily?: string
  /** Pixels at the composition's own resolution. */
  fontSize?: number
  /** 100..900; overrides `bold` when set. */
  fontWeight?: number
  /** Extra spacing between characters in composition pixels; may be negative. */
  letterSpacing?: number
  color?: string
  align?: TextAlign
  bold?: boolean
  italic?: boolean
  strokeColor?: string
  strokeWidth?: number
  /** Gradient fill for the words; overrides `color` when set. */
  gradient?: TextGradient
  backgroundColor?: string
  /** Gradient behind the words; overrides `backgroundColor` when set. */
  backgroundGradient?: TextGradient
  /** Corner radius of the background band, in composition pixels. */
  backgroundRadius?: number
  /** Border around the background band. */
  backgroundStroke?: TextBackgroundStroke
  /** `text` (default) hugs the words; `box` stretches the band across the whole box. */
  backgroundFit?: 'text' | 'box'
  /** Overrides the automatic background padding in composition pixels. */
  backgroundPadding?: number
  shadowColor?: string
  shadowBlur?: number
  /** Hard shadow offset in pixels; both default to 0. */
  shadowOffsetX?: number
  shadowOffsetY?: number
  /** Rotation of the whole text block around its box centre, in degrees. */
  rotate?: number
  underline?: TextUnderline
  lineHeight?: number
  /** `vertical` sets the text in columns (竖排); omitted means horizontal. */
  typesetting?: TextTypesetting
}

export interface EditOverlay {
  id: string
  /**
   * What the item is: `caption` is a dialogue cue, `text` is a free-positioned title or 花字,
   * `media` is a picture-in-picture box, `motion` is a code-rendered motion component.
   */
  kind: 'caption' | 'text' | 'media' | 'motion' | 'shape'
  text?: string
  /** Project-relative path for `media`. */
  src?: string
  /** Motion component id: a bundle template folder, or `builtin/<id>`. */
  componentId?: string
  /** Motion component version; omitted means the component's current version. */
  componentVersion?: number
  /** Motion parameters — explicit values only; defaults are merged by the host. */
  params?: Record<string, MotionParamValue>
  /** Deterministic random seed for motion components. */
  seed?: number
  start: number
  duration: number
  /** Seconds into a video source where the window starts. */
  in?: number
  box?: OverlayBox
  /**
   * A frame around a media overlay's picture — the "picture-in-picture border". Width is in
   * composition pixels (so it reads the same at 1080p and 4K), and the box is matted black behind
   * the picture, so a 16:9 clip in a square box looks framed rather than floating.
   */
  frame?: OverlayFrame
  /** A named look; `style` overrides it. */
  preset?: TextPreset
  style?: TextStyle
  /** 0..1; omitted means fully opaque. */
  opacity?: number
  /** How the item blends with what is below it; omitted means normal. */
  blendMode?: BlendMode
  /** 0..1 for a media overlay's sound. Omitted means 1. */
  volume?: number
  /**
   * Picture-in-picture sound is **off unless it says otherwise** (`muted: false`). A clip in a box
   * usually plays beside the main sound, and a second voice appearing without being asked for is
   * worse than silence; the inspector turns it on deliberately.
   */
  muted?: boolean
  /** Presence and motion preset for any overlay (shape / media / motion too); typewriter only reveals words. */
  animation?: TextAnimation
  /** Explicit overlay timeline: offsets, scale, rotation and opacity keyed in local seconds. */
  keyframes?: OverlayKeyframe[]
  /** Shape overlays: geometry drawn inside `box`. */
  shape?: ShapeKind
  /** Shape fill colour (overridden by `gradient` when set). */
  fill?: string
  /** Shape fill gradient. */
  gradient?: TextGradient
  /** Shape border. */
  stroke?: TextBackgroundStroke
  /** Rect corner radius as a fraction of its smaller side, 0..0.5. */
  radius?: number
  /** Shape rotation in degrees around its box centre. */
  rotate?: number
}

export interface TextPresetDefinition {
  label: string
  box: OverlayBox
  style: TextStyle
}

/**
 * Whether an overlay is painted and edited as words. A dialogue cue (`caption`) and a free title
 * (`text`) differ only in role, not in look or controls — every "words" branch goes through this
 * predicate so a new text-like kind is added once, not in every consumer.
 */
export const isTextOverlay = (item: Pick<EditOverlay, 'kind'>): boolean =>
  item.kind === 'text' || item.kind === 'caption'

/** A frame drawn around a media overlay: stroke width, colour, and corner rounding. */
export interface OverlayFrame {
  /** Composition pixels, 0..40. Zero means no frame (the field is dropped). */
  width: number
  /** Any CSS colour. */
  color: string
  /** Corner radius as a fraction of the box's smaller side, 0..0.5. */
  radius?: number
}

export const TEXT_PRESETS: Record<TextPreset, TextPresetDefinition> = {
  subtitle: {
    label: '字幕',
    box: { x: 0.08, y: 0.78, w: 0.84, h: 0.16 },
    style: {
      fontSize: 46,
      color: '#ffffff',
      align: 'center',
      backgroundColor: 'rgba(0, 0, 0, 0.45)',
      lineHeight: 1.3,
    },
  },
  title: {
    label: '标题',
    box: { x: 0.1, y: 0.36, w: 0.8, h: 0.28 },
    style: {
      fontSize: 96,
      color: '#ffffff',
      align: 'center',
      bold: true,
      strokeColor: '#000000',
      strokeWidth: 4,
      lineHeight: 1.15,
    },
  },
  neon: {
    label: '花字',
    box: { x: 0.1, y: 0.4, w: 0.8, h: 0.2 },
    style: {
      fontSize: 84,
      color: '#7df9ff',
      align: 'center',
      bold: true,
      strokeColor: '#0a2a3a',
      strokeWidth: 3,
      shadowColor: '#38f6ff',
      shadowBlur: 24,
      lineHeight: 1.15,
    },
  },
  label: {
    label: '标签',
    box: { x: 0.06, y: 0.08, w: 0.4, h: 0.08 },
    style: {
      fontSize: 36,
      color: '#111111',
      align: 'center',
      bold: true,
      backgroundColor: '#ffe066',
      lineHeight: 1.2,
    },
  },
}

const PRESETS = new Set<string>(Object.keys(TEXT_PRESETS))
const ANIMATIONS = new Set<string>(Object.keys(TEXT_ANIMATIONS))

/** A named text look, checked rather than cast: a typo should be refused, not stored. */
export const isTextPreset = (value: unknown): value is TextPreset =>
  typeof value === 'string' && PRESETS.has(value)

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const finite = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined

/** The box an overlay paints into, with the preset's default and a safe clamp. */
export function resolveOverlayBox(overlay: EditOverlay): OverlayBox {
  const preset = overlay.preset ? TEXT_PRESETS[overlay.preset] : undefined
  const box =
    overlay.box ??
    preset?.box ??
    (overlay.kind === 'media'
      ? { x: 0.68, y: 0.06, w: 0.28, h: 0.28 }
      : overlay.kind === 'motion'
        ? { x: 0, y: 0, w: 1, h: 1 }
        : overlay.kind === 'shape'
          ? { x: 0.1, y: 0.3, w: 0.8, h: 0.4 }
          : { x: 0.08, y: 0.78, w: 0.84, h: 0.16 })
  return {
    x: clamp(box.x, 0, 1),
    y: clamp(box.y, 0, 1),
    w: clamp(box.w, 0.01, 1),
    h: clamp(box.h, 0.01, 1),
  }
}

/** The look of a text overlay: defaults, then the preset, then the overlay's own overrides. */
export function resolveTextStyle(overlay: EditOverlay): Required<
  Pick<TextStyle, 'fontSize' | 'color' | 'align' | 'lineHeight'>
> &
  TextStyle {
  const preset = overlay.preset ? TEXT_PRESETS[overlay.preset] : undefined
  return {
    fontSize: 48,
    color: '#ffffff',
    align: 'center',
    lineHeight: 1.3,
    ...preset?.style,
    ...overlay.style,
  }
}

/** How loud a media overlay is: silence unless it was explicitly turned on. */
export function resolveOverlayVolume(overlay: EditOverlay): number {
  if (overlay.kind !== 'media' || overlay.muted !== false) return 0
  return clamp(overlay.volume ?? 1, 0, 1)
}

/** Where an animated overlay is at `local` seconds into its own window. */
export interface TextAnimationFrame {
  /** Multiply into the overlay's own opacity. */
  opacity: number
  /** Offset as a fraction of the overlay box's width. */
  offsetX: number
  /** Offset as a fraction of the overlay box's height. */
  offsetY: number
  /** Scale about the box's centre. */
  scale: number
  /** Rotation in degrees about the box's centre. */
  rotate: number
  /** How many characters are shown — `typewriter`; the full text for every other preset. */
  visible: number
}

const easeOut = (progress: number) => 1 - Math.pow(1 - progress, 3)

export const ANIMATION_EASINGS: Record<TextAnimationEasing, (progress: number) => number> = {
  linear: (progress) => progress,
  'ease-in': (progress) => progress * progress,
  'ease-out': easeOut,
  'ease-in-out': (progress) =>
    progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2,
  back: (progress) => {
    if (progress <= 0) return 0
    if (progress >= 1) return 1
    const c1 = 1.70158
    const c3 = c1 + 1
    return 1 + c3 * Math.pow(progress - 1, 3) + c1 * Math.pow(progress - 1, 2)
  },
}

export const ANIMATION_LOOPS: Record<TextAnimationLoop, { label: string }> = {
  none: { label: '无' },
  pulse: { label: '脉冲' },
  float: { label: '漂浮' },
  sway: { label: '摇摆' },
  spin: { label: '旋转' },
}

/** Offsets for slide presets, as a fraction of the box — the same number preview and canvas use. */
const SLIDE_DISTANCE = 0.2

interface OverlayKeyframeState {
  x: number
  y: number
  scale: number
  rotate: number
  opacity: number
}

/** Evaluate overlay keyframes (local seconds) with carry-forward values and per-segment easing. */
function overlayKeyframeStateAt(overlay: EditOverlay, local: number): OverlayKeyframeState {
  const identity: OverlayKeyframeState = { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 }
  const list = overlay.keyframes
  if (!list || list.length === 0) return identity
  const frames: Array<OverlayKeyframeState & { at: number; easing: TextAnimationEasing }> = []
  let current = identity
  for (const key of list) {
    current = {
      x: key.x ?? current.x,
      y: key.y ?? current.y,
      scale: key.scale ?? current.scale,
      rotate: key.rotate ?? current.rotate,
      opacity: key.opacity ?? current.opacity,
    }
    frames.push({ ...current, at: key.at, easing: key.easing ?? 'linear' })
  }
  if (local <= frames[0].at) return frames[0]
  const last = frames[frames.length - 1]
  if (local >= last.at) return last
  let index = 0
  for (let i = 0; i < frames.length - 1; i++) {
    if (local >= frames[i].at && local < frames[i + 1].at) {
      index = i
      break
    }
  }
  const from = frames[index]
  const to = frames[index + 1] ?? from
  const span = to.at - from.at
  const progress = span > 0 ? clamp((local - from.at) / span, 0, 1) : 1
  const ease = ANIMATION_EASINGS[from.easing] ?? ANIMATION_EASINGS.linear
  const t = ease(progress)
  return {
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
    scale: from.scale + (to.scale - from.scale) * t,
    rotate: from.rotate + (to.rotate - from.rotate) * t,
    opacity: from.opacity + (to.opacity - from.opacity) * t,
  }
}

/**
 * Evaluate one overlay's motion at a moment: the preset arrival/leave/loop plus any keyframes.
 * Pure, so the preview (Canvas) and the exporter (Canvas) cannot drift: both read this one answer.
 */
export function textAnimationAt(overlay: EditOverlay, local: number): TextAnimationFrame {
  const length = (overlay.text ?? '').length
  const key = overlayKeyframeStateAt(overlay, local)
  const idle: TextAnimationFrame = {
    opacity: key.opacity,
    offsetX: key.x,
    offsetY: key.y,
    scale: key.scale,
    rotate: key.rotate,
    visible: length,
  }
  const animation = overlay.animation
  if (!animation) return idle

  const ease = ANIMATION_EASINGS[animation.easing ?? 'ease-out'] ?? easeOut
  const inDuration = Math.max(0, animation.inDuration ?? 0.4)
  const outDuration = Math.max(0, animation.outDuration ?? 0.3)
  const delay = Math.max(0, animation.delay ?? 0)
  const arrive = local < delay ? 0 : inDuration > 0 ? clamp((local - delay) / inDuration, 0, 1) : 1
  const leave =
    outDuration > 0 ? clamp((local - (overlay.duration - outDuration)) / outDuration, 0, 1) : 0
  const entered = ease(arrive)
  const enteredClamped = clamp(entered, 0, 1)
  const left = clamp(ease(leave), 0, 1)
  const opacity = enteredClamped * (1 - left)
  const distance = clamp(animation.distance ?? SLIDE_DISTANCE, 0, 1)

  let offsetX = 0
  let offsetY = 0
  let scale = 1
  let rotate = 0
  let visible = length
  const texty = overlay.kind === 'text' || overlay.kind === 'caption'

  switch (animation.preset) {
    case 'fade':
      break
    case 'slide-left':
      offsetX = -distance * (1 - entered) - distance * left
      break
    case 'slide-right':
      offsetX = distance * (1 - entered) + distance * left
      break
    case 'slide-up':
      offsetY = -distance * (1 - entered) - distance * left
      break
    case 'slide-down':
      offsetY = distance * (1 - entered) + distance * left
      break
    case 'scale':
      scale = (0.6 + 0.4 * entered) * (1 - 0.2 * left)
      break
    case 'typewriter':
      // Non-text overlays have no characters to reveal; they fall back to a plain fade.
      if (texty) visible = Math.round(enteredClamped * length)
      break
    default:
      break
  }

  const loop = animation.loop ?? 'none'
  if (loop !== 'none' && local >= delay) {
    const period = Math.max(0.2, animation.loopPeriod ?? 2)
    const env = enteredClamped * (1 - left)
    const phase = (Math.PI * 2 * Math.max(0, local - delay)) / period
    if (loop === 'pulse') scale *= 1 + 0.06 * env * Math.sin(phase)
    else if (loop === 'float') offsetY += 0.025 * env * Math.sin(phase)
    else if (loop === 'sway') rotate += 3 * env * Math.sin(phase)
    else if (loop === 'spin') rotate += 360 * ((local - delay) / period) * enteredClamped
  }

  const typeOpacity = animation.preset === 'typewriter' && texty ? 1 - left : opacity
  return {
    opacity: clamp(typeOpacity * key.opacity, 0, 1),
    offsetX: offsetX + key.x,
    offsetY: offsetY + key.y,
    scale: scale * key.scale,
    rotate: rotate + key.rotate,
    visible,
  }
}

/** Everything under a moment, in the paint order the caller supplied (lower first). */
export function overlaysAt(overlays: readonly EditOverlay[], time: number): EditOverlay[] {
  return overlays.filter((overlay) => time >= overlay.start && time < overlay.start + overlay.duration)
}

function normalizeGradient(raw: unknown): TextGradient | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const value = raw as { angle?: unknown; colors?: unknown; stops?: unknown }
  if (!Array.isArray(value.colors)) return undefined
  const colors = value.colors
    .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
    .map((entry) => entry.trim())
    .slice(0, 8)
  if (colors.length < 2) return undefined
  const angle = finite(value.angle)
  let stops: number[] | undefined
  if (Array.isArray(value.stops) && value.stops.length === colors.length) {
    const parsed = value.stops.map((entry) => finite(entry))
    if (parsed.every((entry): entry is number => entry !== undefined)) {
      stops = parsed.map((entry) => Math.min(1, Math.max(0, entry)))
    }
  }
  return {
    ...(angle !== undefined ? { angle } : {}),
    colors,
    ...(stops ? { stops } : {}),
  }
}

function splitTopLevelCommas(input: string): string[] {
  const parts: string[] = []
  let current = ''
  let depth = 0
  let quote: string | null = null
  for (const char of input) {
    if (quote) {
      current += char
      if (char === quote) quote = null
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      current += char
      continue
    }
    if (char === '(') depth += 1
    else if (char === ')') depth = Math.max(0, depth - 1)
    if (char === ',' && depth === 0) {
      parts.push(current)
      current = ''
    } else {
      current += char
    }
  }
  parts.push(current)
  return parts
}

/** `linear-gradient(180deg, #ffde59, #ff7a00)` — the TLML attribute form of a gradient. */
export function formatTextGradient(gradient: TextGradient): string {
  const angle = gradient.angle ?? 180
  const stops = gradient.colors.map((color, index) => {
    const offset = gradient.stops?.[index]
    const position =
      offset === undefined ? '' : ` ${Math.round(Math.min(1, Math.max(0, offset)) * 1000) / 10}%`
    return `${color}${position}`
  })
  return `linear-gradient(${angle}deg, ${stops.join(', ')})`
}

export function parseTextGradient(raw: string): TextGradient | undefined {
  const text = raw.trim()
  const match = /^linear-gradient\((.*)\)$/i.exec(text)
  if (!match) return undefined
  const parts = splitTopLevelCommas(match[1] ?? '').map((part) => part.trim())
  let angle: number | undefined
  let first = 0
  const angleMatch = /^(-?\d+(?:\.\d+)?)deg$/i.exec(parts[0] ?? '')
  if (angleMatch) {
    angle = Number(angleMatch[1])
    first = 1
  }
  const colors: string[] = []
  const explicitStops: Array<number | undefined> = []
  let hasStops = false
  for (const part of parts.slice(first)) {
    if (!part) continue
    const stopMatch = /^(.*?)\s+(-?\d+(?:\.\d+)?)%$/.exec(part)
    if (stopMatch && stopMatch[1]?.trim()) {
      colors.push(stopMatch[1].trim())
      explicitStops.push(Math.min(1, Math.max(0, Number(stopMatch[2]) / 100)))
      hasStops = true
    } else {
      colors.push(part)
      explicitStops.push(undefined)
    }
  }
  if (colors.length < 2) return undefined
  const kept = colors.slice(0, 8)
  const stops = hasStops
    ? kept.map((_, index) =>
        explicitStops[index] ?? (kept.length > 1 ? index / (kept.length - 1) : 0),
      )
    : undefined
  return {
    ...(angle !== undefined ? { angle } : {}),
    colors: kept,
    ...(stops ? { stops } : {}),
  }
}

/** `2px #ffffff` — the TLML attribute form of a background border. */
export function formatBackgroundStroke(stroke: TextBackgroundStroke): string {
  return `${stroke.width}px ${stroke.color}`
}

export function parseBackgroundStroke(raw: string): TextBackgroundStroke | undefined {
  const match = /^\s*(\d+(?:\.\d+)?)(?:px)?\s+(.+)$/.exec(raw)
  if (!match) return undefined
  const width = Number(match[1])
  const color = match[2]?.trim()
  if (!(width > 0) || !color) return undefined
  return { width, color }
}

function normalizeStyle(raw: unknown): TextStyle | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const value = raw as Record<string, unknown>
  const style: TextStyle = {}
  if (typeof value.fontFamily === 'string' && value.fontFamily.trim()) {
    const raw = value.fontFamily.trim()
    // Store the project font id (migrating catalog family names/aliases); unknown values stay as
    // written so validation can name them instead of silently defaulting.
    style.fontFamily = projectFontIdOf(raw) ?? raw
  }
  const fontSize = finite(value.fontSize)
  if (fontSize !== undefined && fontSize > 0) style.fontSize = fontSize
  const fontWeight = finite(value.fontWeight)
  if (fontWeight !== undefined && fontWeight >= 100 && fontWeight <= 900) {
    style.fontWeight = Math.round(fontWeight / 100) * 100
  }
  const letterSpacing = finite(value.letterSpacing)
  if (letterSpacing !== undefined) {
    style.letterSpacing = Math.min(200, Math.max(-50, letterSpacing))
  }
  if (typeof value.color === 'string' && value.color.trim()) style.color = value.color.trim()
  if (value.align === 'left' || value.align === 'center' || value.align === 'right') style.align = value.align
  if (typeof value.bold === 'boolean') style.bold = value.bold
  if (typeof value.italic === 'boolean') style.italic = value.italic
  if (typeof value.strokeColor === 'string' && value.strokeColor.trim()) style.strokeColor = value.strokeColor.trim()
  const strokeWidth = finite(value.strokeWidth)
  if (strokeWidth !== undefined && strokeWidth >= 0) style.strokeWidth = strokeWidth
  const gradient = normalizeGradient(value.gradient)
  if (gradient) style.gradient = gradient
  if (typeof value.backgroundColor === 'string' && value.backgroundColor.trim()) {
    style.backgroundColor = value.backgroundColor.trim()
  }
  const backgroundGradient = normalizeGradient(value.backgroundGradient)
  if (backgroundGradient) style.backgroundGradient = backgroundGradient
  const backgroundRadius = finite(value.backgroundRadius)
  if (backgroundRadius !== undefined && backgroundRadius >= 0) {
    style.backgroundRadius = Math.min(400, backgroundRadius)
  }
  const backgroundStroke = normalizeStroke(value.backgroundStroke)
  if (backgroundStroke) style.backgroundStroke = backgroundStroke
  if (value.backgroundFit === 'text' || value.backgroundFit === 'box') {
    style.backgroundFit = value.backgroundFit
  }
  const backgroundPadding = finite(value.backgroundPadding)
  if (backgroundPadding !== undefined && backgroundPadding >= 0) {
    style.backgroundPadding = Math.min(200, backgroundPadding)
  }
  if (typeof value.shadowColor === 'string' && value.shadowColor.trim()) style.shadowColor = value.shadowColor.trim()
  const shadowBlur = finite(value.shadowBlur)
  if (shadowBlur !== undefined && shadowBlur >= 0) style.shadowBlur = shadowBlur
  const shadowOffsetX = finite(value.shadowOffsetX)
  if (shadowOffsetX !== undefined) style.shadowOffsetX = Math.min(300, Math.max(-300, shadowOffsetX))
  const shadowOffsetY = finite(value.shadowOffsetY)
  if (shadowOffsetY !== undefined) style.shadowOffsetY = Math.min(300, Math.max(-300, shadowOffsetY))
  const rotate = finite(value.rotate)
  if (rotate !== undefined) style.rotate = Math.min(360, Math.max(-360, rotate))
  if (value.underline && typeof value.underline === 'object' && !Array.isArray(value.underline)) {
    const rawUnderline = value.underline as { color?: unknown; width?: unknown; offset?: unknown }
    const color =
      typeof rawUnderline.color === 'string' && rawUnderline.color.trim()
        ? rawUnderline.color.trim()
        : undefined
    const width = finite(rawUnderline.width)
    const offset = finite(rawUnderline.offset)
    const underline: TextUnderline = {
      ...(color ? { color } : {}),
      ...(width !== undefined && width > 0 ? { width: Math.min(50, width) } : {}),
      ...(offset !== undefined ? { offset: Math.min(100, Math.max(-50, offset)) } : {}),
    }
    if (Object.keys(underline).length > 0) style.underline = underline
  }
  const lineHeight = finite(value.lineHeight)
  if (lineHeight !== undefined && lineHeight > 0) style.lineHeight = lineHeight
  if (value.typesetting === 'vertical') style.typesetting = 'vertical'
  return Object.keys(style).length > 0 ? style : undefined
}

function normalizeStroke(raw: unknown): TextBackgroundStroke | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const value = raw as { width?: unknown; color?: unknown }
  const width = finite(value.width)
  const color = typeof value.color === 'string' ? value.color.trim() : ''
  if (width === undefined || width <= 0 || !color) return undefined
  return { width: Math.min(100, width), color }
}

const ANIMATION_EASING_NAMES = new Set<string>(Object.keys(ANIMATION_EASINGS))
const ANIMATION_LOOP_NAMES = new Set<string>(Object.keys(ANIMATION_LOOPS))

/** A hand-written animation becomes a usable one, or nothing at all. */
function normalizeAnimation(raw: unknown): TextAnimation | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const value = raw as Record<string, unknown>
  if (typeof value.preset !== 'string' || !ANIMATIONS.has(value.preset)) return undefined
  const inDuration = finite(value.inDuration)
  const outDuration = finite(value.outDuration)
  const delay = finite(value.delay)
  const distance = finite(value.distance)
  const loopPeriod = finite(value.loopPeriod)
  const easing =
    typeof value.easing === 'string' && ANIMATION_EASING_NAMES.has(value.easing)
      ? (value.easing as TextAnimationEasing)
      : undefined
  const loop =
    typeof value.loop === 'string' && ANIMATION_LOOP_NAMES.has(value.loop)
      ? (value.loop as TextAnimationLoop)
      : undefined
  return {
    preset: value.preset as TextAnimationPreset,
    ...(inDuration !== undefined && inDuration >= 0 ? { inDuration: Math.min(10, inDuration) } : {}),
    ...(outDuration !== undefined && outDuration >= 0 ? { outDuration: Math.min(10, outDuration) } : {}),
    ...(delay !== undefined && delay > 0 ? { delay: Math.min(30, delay) } : {}),
    ...(easing ? { easing } : {}),
    ...(distance !== undefined ? { distance: clamp(distance, 0, 1) } : {}),
    ...(loop ? { loop } : {}),
    ...(loopPeriod !== undefined ? { loopPeriod: clamp(loopPeriod, 0.2, 60) } : {}),
  }
}

/** Normalize overlay keyframes: local seconds >= 0, known fields, sorted by time. */
function normalizeKeyframes(raw: unknown): OverlayKeyframe[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const list: OverlayKeyframe[] = []
  for (const entry of raw.slice(0, 200)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
    const value = entry as Record<string, unknown>
    const at = finite(value.at)
    if (at === undefined || at < 0) continue
    const kf: OverlayKeyframe = { at }
    const x = finite(value.x)
    const y = finite(value.y)
    const scale = finite(value.scale)
    const rotate = finite(value.rotate)
    const opacity = finite(value.opacity)
    if (x !== undefined) kf.x = x
    if (y !== undefined) kf.y = y
    if (scale !== undefined) kf.scale = clamp(scale, 0, 20)
    if (rotate !== undefined) kf.rotate = clamp(rotate, -3600, 3600)
    if (opacity !== undefined) kf.opacity = clamp(opacity, 0, 1)
    if (typeof value.easing === 'string' && ANIMATION_EASING_NAMES.has(value.easing)) {
      kf.easing = value.easing as TextAnimationEasing
    }
    list.push(kf)
  }
  if (list.length === 0) return undefined
  list.sort((left, right) => left.at - right.at)
  return list
}

function normalizeBox(raw: unknown): OverlayBox | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const value = raw as Record<string, unknown>
  const x = finite(value.x)
  const y = finite(value.y)
  const w = finite(value.w)
  const h = finite(value.h)
  if (x === undefined || y === undefined || w === undefined || h === undefined) return undefined
  return { x: clamp(x, 0, 1), y: clamp(y, 0, 1), w: clamp(w, 0.01, 1), h: clamp(h, 0.01, 1) }
}

/** A frame with no width is no frame: the field is dropped rather than stored as a no-op. */
function normalizeFrame(raw: unknown): OverlayFrame | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const value = raw as Record<string, unknown>
  const width = finite(value.width)
  if (width === undefined || width <= 0) return undefined
  const color = typeof value.color === 'string' && value.color.trim() ? value.color.trim() : '#ffffff'
  const radius = finite(value.radius)
  return {
    width: clamp(width, 0.5, 40),
    color,
    ...(radius !== undefined ? { radius: clamp(radius, 0, 0.5) } : {}),
  }
}

/** A half-written or hand-edited overlay becomes a usable one, or nothing at all. */
/** A hand-written or hand-edited item becomes a usable one, or nothing at all. */
export function normalizeOverlay(
  raw: unknown,
  index: number,
  defaultKind: EditOverlay['kind'] = 'text',
): EditOverlay | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  const kind: EditOverlay['kind'] =
    value.kind === 'motion'
      ? 'motion'
      : value.kind === 'media'
        ? 'media'
        : value.kind === 'shape'
          ? 'shape'
          : value.kind === 'caption'
            ? 'caption'
            : value.kind === 'text'
              ? 'text'
              : defaultKind
  const text = typeof value.text === 'string' ? value.text : undefined
  const src = typeof value.src === 'string' && value.src.trim() ? value.src.trim() : undefined
  const componentId =
    typeof value.componentId === 'string' && value.componentId.trim()
      ? value.componentId.trim()
      : undefined
  if (kind === 'media' && !src) return null
  if (kind === 'motion' && !componentId) return null
  const start = Math.max(0, finite(value.start) ?? 0)
  const duration = Math.max(0.05, finite(value.duration) ?? 2.5)
  const id = typeof value.id === 'string' && value.id.trim() ? value.id.trim() : `ov-${index + 1}`
  const box = normalizeBox(value.box)
  const frame = normalizeFrame(value.frame)
  const style = normalizeStyle(value.style)
  const animation = normalizeAnimation(value.animation)
  const keyframes = normalizeKeyframes(value.keyframes)
  const offset = finite(value.in)
  const opacity = finite(value.opacity)
  const blendMode = isBlendMode(value.blendMode) && value.blendMode !== 'normal' ? value.blendMode : undefined
  const volume = finite(value.volume)
  if (kind === 'motion') {
    const params = normalizeMotionParamRecord(value.params)
    const version = finite(value.componentVersion)
    const seed = finite(value.seed)
    return {
      id,
      kind: 'motion',
      componentId: componentId!,
      ...(version !== undefined && Number.isInteger(version) && version > 0
        ? { componentVersion: version }
        : {}),
      ...(params ? { params } : {}),
      ...(seed !== undefined ? { seed } : {}),
      start,
      duration,
      ...(offset !== undefined ? { in: Math.max(0, offset) } : {}),
      ...(box ? { box } : {}),
      ...(opacity !== undefined ? { opacity: clamp(opacity, 0, 1) } : {}),
      ...(blendMode ? { blendMode } : {}),
      ...(animation ? { animation } : {}),
      ...(keyframes ? { keyframes } : {}),
    }
  }
  if (kind === 'shape') {
    const shape: ShapeKind =
      value.shape === 'ellipse' || value.shape === 'line' || value.shape === 'arrow'
        ? value.shape
        : 'rect'
    const fill = typeof value.fill === 'string' && value.fill.trim() ? value.fill.trim() : undefined
    const gradient = normalizeGradient(value.gradient)
    const stroke = normalizeStroke(value.stroke)
    const radius = finite(value.radius)
    const rotate = finite(value.rotate)
    return {
      id,
      kind: 'shape',
      shape,
      start,
      duration,
      box: box ?? { x: 0.1, y: 0.3, w: 0.8, h: 0.4 },
      ...(fill ? { fill } : {}),
      ...(gradient ? { gradient } : {}),
      ...(stroke ? { stroke } : {}),
      ...(radius !== undefined ? { radius: clamp(radius, 0, 0.5) } : {}),
      ...(rotate !== undefined ? { rotate: Math.min(360, Math.max(-360, rotate)) } : {}),
      ...(opacity !== undefined ? { opacity: clamp(opacity, 0, 1) } : {}),
      ...(blendMode ? { blendMode } : {}),
      ...(animation ? { animation } : {}),
      ...(keyframes ? { keyframes } : {}),
    }
  }
  return {
    id,
    kind,
    ...(kind === 'media' ? { src } : { text: text ?? '' }),
    start,
    duration,
    ...(offset !== undefined ? { in: Math.max(0, offset) } : {}),
    ...(box ? { box } : {}),
    ...(kind === 'media' && frame ? { frame } : {}),
    ...(typeof value.preset === 'string' && PRESETS.has(value.preset)
      ? { preset: value.preset as TextPreset }
      : {}),
    ...(style ? { style } : {}),
    ...(opacity !== undefined ? { opacity: clamp(opacity, 0, 1) } : {}),
    ...(blendMode ? { blendMode } : {}),
    ...(volume !== undefined ? { volume: clamp(volume, 0, 1) } : {}),
    ...(typeof value.muted === 'boolean' ? { muted: value.muted } : {}),
    ...(animation ? { animation } : {}),
    ...(keyframes ? { keyframes } : {}),
  }
}
