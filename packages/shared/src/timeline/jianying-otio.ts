/**
 * A cut as 剪映专业版 OTIO (V1.0.0) — the `content.otio` inside an `.otioz` exchange package.
 *
 * The protocol is standard OpenTimelineIO (`Timeline.1` / `Stack.1` / `Track.1` / `Clip.1` /
 * `Gap.1` / `TimeRange.1` / `RationalTime.1` / `ExternalReference.1` / `MissingReference.1`)
 * extended by 剪映 through `metadata.jianying` and `metadata.jianying.resource` objects. What
 * travels natively: tracks, clip timing and source windows, speed, volume, audio fades and volume
 * keyframes, transforms, crops, crop/transform/scale/rotation keyframes, text content and styling
 * and text position. What needs a 剪映 resource ID (transitions, text animations, effects, filters)
 * is left behind and reported in `warnings`, because guessing at IDs would create a broken draft.
 *
 * Pure functions only: the panel and the tool build this, the host zips it with the media.
 */

import {
  clipSpeed,
  clipVolume,
  isItemTrackKind,
  takeSourcesOf,
  type ClipTransform,
  type EditClip,
  type EditDocument,
  type EditTrack,
  type TransformKeyframe,
} from './document.ts'
import {
  isTextOverlay,
  resolveOverlayBox,
  resolveTextStyle,
  type EditOverlay,
  type TextStyle,
} from './overlay.ts'

export interface JianyingOtioOptions {
  /** Draft name shown in 剪映; defaults to the cut's name. */
  name?: string
  /** Cover image source (bundle-relative or absolute); declared as a media reference and named as the cover. */
  cover?: string
  /** Deterministic UUID source for tests; defaults to `crypto.randomUUID`. */
  uuid?: () => string
}

export interface JianyingOtioMediaFile {
  /** Project-relative source (`assets/a.mp4`). */
  src: string
  /** File name inside the package's `media/`. */
  destName: string
  /** Path from the ZIP root, always `media/<destName>`. */
  zipPath: string
}

export interface JianyingOtioPackage {
  /** The JSON object written as `content.otio` (UTF-8, pretty-printed by the packer). */
  content: Record<string, unknown>
  media: JianyingOtioMediaFile[]
  /** Things the protocol cannot carry, in the words the person will read. */
  warnings: string[]
}

const IMAGE = /\.(png|jpe?g|webp|gif|avif|bmp|tiff?)$/i

/** 剪映 font sizes are roughly a third of a composition pixel, as in the draft exporter. */
const FONT_SCALE = 1 / 3

const RATIOS = new Set([
  '16:9',
  '9:16',
  '1:1',
  '4:3',
  '3:4',
  '4:5',
  '21:9',
  '2.35:1',
  '1.85:1',
  '3:2',
  '2:3',
])

const NAME_OF = (path: string) => path.split(/[\\/]/).pop() ?? path

const finite = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const round = (value: number, places = 6): number => {
  const factor = 10 ** places
  const result = Math.round(value * factor) / factor
  return result === 0 ? 0 : result
}

const micros = (seconds: number): number => Math.max(0, Math.round(finite(seconds) * 1_000_000))

/** A moment as OTIO `RationalTime.1`; `rate = 1` means seconds, rounded to whole microseconds. */
function rationalTime(seconds: number): Record<string, unknown> {
  const ticks = micros(seconds)
  return { OTIO_SCHEMA: 'RationalTime.1', value: round(ticks / 1_000_000, 6), rate: 1 }
}

function timeRange(start: number, duration: number): Record<string, unknown> {
  return {
    OTIO_SCHEMA: 'TimeRange.1',
    start_time: rationalTime(start),
    duration: rationalTime(duration),
  }
}

const durationRange = (seconds: number): Record<string, unknown> =>
  timeRange(0, Math.max(1, micros(seconds)) / 1_000_000)

const DEFAULT_UUID = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const value = Math.floor(Math.random() * 16)
    return (char === 'x' ? value : (value & 0x3) | 0x8).toString(16)
  })
}

const gcd = (left: number, right: number): number =>
  right === 0 ? left : gcd(right, left % right)

/** `1920×1080` → `16:9` only when 剪映's canvas ratio enum knows that fraction. */
function canvasRatio(width: number, height: number): string | undefined {
  const w = Math.round(width)
  const h = Math.round(height)
  const divisor = gcd(w, h) || 1
  const ratio = `${w / divisor}:${h / divisor}`
  return RATIOS.has(ratio) ? ratio : undefined
}

const safeMediaName = (src: string): string => {
  const name = NAME_OF(src).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim()
  if (!name || name === '.' || name === '..') return 'media'
  return name
}

function uniqueName(src: string, used: Set<string>): string {
  const original = safeMediaName(src)
  if (!used.has(original)) {
    used.add(original)
    return original
  }
  const dot = original.lastIndexOf('.')
  const stem = dot > 0 ? original.slice(0, dot) : original
  const ext = dot > 0 ? original.slice(dot) : ''
  let index = 2
  while (used.has(`${stem}_${index}${ext}`)) index += 1
  const name = `${stem}_${index}${ext}`
  used.add(name)
  return name
}

interface ColorValue {
  /** `#RRGGBB`, uppercase. */
  hex: string
  /** 0..1 alpha. */
  alpha: number
}

/** A CSS colour as `#RRGGBB` plus alpha, because the protocol rejects alpha in text colours. */
function parseColor(raw: string | undefined): ColorValue | null {
  if (!raw || typeof raw !== 'string') return null
  const value = raw.trim()
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])([0-9a-f])?$/i.exec(value)
  if (short) {
    const hex = `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`.toUpperCase()
    const alpha = short[4] ? parseInt(`${short[4]}${short[4]}`, 16) / 255 : 1
    return { hex, alpha }
  }
  const long = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(value)
  if (long) {
    return {
      hex: `#${long[1]}`.toUpperCase(),
      alpha: long[2] ? parseInt(long[2], 16) / 255 : 1,
    }
  }
  const fn = /^rgba?\(([^)]+)\)$/i.exec(value)
  if (fn) {
    const parts = fn[1]!.split(/[,\s/]+/).filter(Boolean)
    if (parts.length >= 3) {
      const channel = (part: string) =>
        part.endsWith('%')
          ? Math.round((parseFloat(part) / 100) * 255)
          : Math.round(parseFloat(part))
      const [r, g, b] = parts.slice(0, 3).map(channel)
      if ([r, g, b].every((channelPart) => Number.isFinite(channelPart!))) {
        const toHex = (part: number) => clamp(part, 0, 255).toString(16).padStart(2, '0')
        const alphaPart = parts[3]
        const alpha = alphaPart === undefined
          ? 1
          : alphaPart.endsWith('%')
            ? parseFloat(alphaPart) / 100
            : parseFloat(alphaPart)
        return {
          hex: `#${toHex(r!)}${toHex(g!)}${toHex(b!)}`.toUpperCase(),
          alpha: Number.isFinite(alpha) ? clamp(alpha, 0, 1) : 1,
        }
      }
    }
  }
  return null
}

const textColorHex = (raw: string | undefined, fallback = '#FFFFFF'): string =>
  parseColor(raw)?.hex ?? fallback

/** Clip transform → 剪映's canvas-normalised clip transform (X right, Y up). */
function clipTransformBlock(transform: ClipTransform | undefined): Record<string, unknown> | undefined {
  if (!transform) return undefined
  const neutral =
    transform.x === 0 &&
    transform.y === 0 &&
    transform.scale === 1 &&
    transform.rotation === 0 &&
    !transform.flipX
  if (neutral) return undefined
  const block: Record<string, unknown> = {
    transform: { x: round(transform.x * 2), y: round(-transform.y * 2) },
    scale: { x: transform.scale, y: transform.scale },
  }
  if (transform.rotation !== 0) block.rotation = transform.rotation
  if (transform.flipX) block.flip = { horizontal: true, vertical: false }
  return block
}

/** An overlay's box centre → the text clip transform; font size carries the scale separately. */
function textClipBlock(overlay: EditOverlay, style: TextStyle): Record<string, unknown> {
  const box = resolveOverlayBox(overlay)
  const block: Record<string, unknown> = {
    transform: {
      x: round((box.x + box.w / 2) * 2 - 1),
      y: round(1 - (box.y + box.h / 2) * 2),
    },
    scale: { x: 1, y: 1 },
  }
  if (style.rotate) block.rotation = style.rotate
  return block
}

/**
 * Base transform/scale/rotation keyframes, plus what the protocol cannot animate.
 *
 * 剪映 only accepts linear keyframes on X/Y position, X/Y scale and rotation. Easing curves,
 * radius, opacity and flip changes are dropped and reported.
 */
function keyframesBlock(
  clip: EditClip,
  warn: (message: string) => void,
): { keyframes?: Record<string, unknown>; base?: ClipTransform } {
  const source = clip.keyframes
  if (!source || source.length === 0) return {}
  const playbackMicros = Math.max(1, micros(clip.duration))
  const sorted = [...source].sort((left, right) => left.time - right.time)
  const byTime = new Map<number, TransformKeyframe>()
  for (const frame of sorted) {
    const timeUs = clamp(micros(frame.time), 0, playbackMicros - 1)
    byTime.set(timeUs, frame)
    if (frame.easing && frame.easing !== 'linear') {
      warn('关键帧缓动未随草稿导出（剪映按线性插值处理）')
    }
    if (frame.opacity !== undefined && frame.opacity !== (clip.opacity ?? 1)) {
      warn('透明度动画未随草稿导出')
    }
    if (frame.transform.radius > 0) warn('圆角未随草稿导出')
    if (frame.transform.flipX) warn('翻转动画未随草稿导出')
  }
  const points = [...byTime.entries()].sort((left, right) => left[0] - right[0])

  const x = points.map(([time_us, frame]) => ({ time_us, value: round(frame.transform.x * 2) }))
  const y = points.map(([time_us, frame]) => ({ time_us, value: round(-frame.transform.y * 2) }))
  const scaleX = points.map(([time_us, frame]) => ({ time_us, value: frame.transform.scale }))
  const scaleY = points.map(([time_us, frame]) => ({ time_us, value: frame.transform.scale }))
  const rotation = points.map(([time_us, frame]) => ({
    time_us,
    value: frame.transform.rotation,
  }))

  const transform: Record<string, unknown> = {}
  if (x.length > 0) transform.x = x
  if (y.length > 0) transform.y = y
  const scale: Record<string, unknown> = {}
  if (scaleX.length > 0) scale.x = scaleX
  if (scaleY.length > 0) scale.y = scaleY

  const keyframes: Record<string, unknown> = {}
  if (Object.keys(transform).length > 0) keyframes.transform = transform
  if (Object.keys(scale).length > 0) keyframes.scale = scale
  if (rotation.length > 0) keyframes.rotation = rotation

  const base = sorted[0]?.transform
  return {
    ...(Object.keys(keyframes).length > 0 ? { keyframes } : {}),
    ...(base ? { base } : {}),
  }
}

/** Volume keyframes (clip-local seconds) → `keyframes.volume` with absolute gain 0..1. */
function volumeKeyframesBlock(
  clip: EditClip,
  playbackMicros: number,
): Record<string, unknown>[] | undefined {
  if (!clip.automation || clip.automation.length === 0) return undefined
  const base = clipVolume(clip)
  const sorted = [...clip.automation].sort((left, right) => left.time - right.time)
  const byTime = new Map<number, number>()
  for (const point of sorted) {
    const timeUs = clamp(micros(point.time), 0, Math.max(0, playbackMicros - 1))
    const value = clamp(base * finite(point.value, 1), 0, Number.MAX_SAFE_INTEGER)
    byTime.set(timeUs, value)
  }
  const points = [...byTime.entries()]
    .sort((left, right) => left[0] - right[0])
    .map(([time_us, value]) => ({ time_us, value: round(value) }))
  return points.length > 0 ? points : undefined
}

interface BuildContext {
  uuid: () => string
  materialIds: Map<string, string>
  mediaNames: Map<string, string>
  media: JianyingOtioMediaFile[]
  warn: (message: string) => void
}

function materialIdFor(context: BuildContext, src: string): string {
  const known = context.materialIds.get(src)
  if (known) return known
  const id = context.uuid()
  context.materialIds.set(src, id)
  return id
}

function mediaReferenceFor(context: BuildContext, src: string): Record<string, unknown> {
  const materialId = materialIdFor(context, src)
  // Image/video/audio classification is by the real file inside a Track; ExternalReference only
  // carries the bundled path and the shared material id.
  const zipPath = context.mediaNames.get(src)!
  return {
    OTIO_SCHEMA: 'ExternalReference.1',
    target_url: zipPath,
    name: NAME_OF(src),
    metadata: { jianying: { material_id: materialId } },
  }
}

/**
 * A clip's source-time markers as OTIO `Marker.2` entries.
 *
 * Marker times are seconds into the source; the clip's exported range is the source window, so a
 * mark's place in the piece is its source offset divided by the speed the clip plays at. Marks
 * outside the window the clip uses have no frame to sit on and are reported instead.
 */
function clipMarkersBlock(
  clip: EditClip,
  isImage: boolean,
  movingSpeed: number,
  warn: (message: string) => void,
): Record<string, unknown>[] | undefined {
  if (!clip.markers || clip.markers.length === 0) return undefined
  const sourceStart = isImage ? 0 : Math.max(0, clip.in)
  const speed = isImage ? 1 : movingSpeed
  const duration = Math.max(0, clip.duration)
  const markers: Record<string, unknown>[] = []
  let skipped = false
  for (const marker of clip.markers) {
    const offset = (marker.time - sourceStart) / speed
    if (offset < -1e-6 || offset > duration + 1e-6) {
      skipped = true
      continue
    }
    const start = Math.min(duration, Math.max(0, offset))
    const length = Math.min(duration - start, Math.max(0, (marker.duration ?? 0) / speed))
    markers.push({
      OTIO_SCHEMA: 'Marker.2',
      ...(marker.name ? { name: marker.name } : {}),
      ...(marker.comment ? { comment: marker.comment } : {}),
      ...(marker.color ? { color: marker.color.toUpperCase() } : {}),
      marked_range: timeRange(start, length),
    })
  }
  if (skipped) warn('片段使用范围外的剪辑标记未随草稿导出')
  return markers.length > 0 ? markers : undefined
}

function mediaClip(
  context: BuildContext,
  clip: EditClip,
  track: EditTrack,
): Record<string, unknown> {
  const isAudio = track.kind === 'audio'
  const isImage = !isAudio && IMAGE.test(clip.src)
  const playbackMicros = Math.max(1, micros(clip.duration))
  const jianying: Record<string, unknown> = {}

  // Speed & source window: protocol source_range is the pre-speed source cut; playback is
  // source / speed. Freeze has no protocol representation, so it leans on the slowest speed.
  const movingSpeed =
    clip.freeze === true ? 0.1 : clamp(clipSpeed(clip), 0.1, 100)
  if (clip.freeze === true && !isImage) {
    context.warn('定格按 0.1 倍速近似导出')
  }
  const sourceDuration = isImage ? clip.duration : clip.duration * movingSpeed
  const sourceStart = isImage ? 0 : Math.max(0, clip.in)

  if (!isAudio) {
    const base = clip.transform
    const keyframes = keyframesBlock(clip, context.warn)
    const visual = keyframes.base ?? base
    const clipBlock = clipTransformBlock(visual)
    if (clipBlock) jianying.clip = clipBlock
    if (keyframes.keyframes) jianying.keyframes = keyframes.keyframes

    if (visual?.radius && visual.radius > 0) context.warn('圆角未随草稿导出')
    if (clip.opacity !== undefined && clip.opacity !== 1) context.warn('透明度未随草稿导出')

    if (clip.crop && (clip.crop.x !== 0 || clip.crop.y !== 0 || clip.crop.w !== 1 || clip.crop.h !== 1)) {
      const left = clamp(clip.crop.x, 0, 1)
      const top = clamp(clip.crop.y, 0, 1)
      const right = clamp(clip.crop.x + clip.crop.w, 0, 1)
      const bottom = clamp(clip.crop.y + clip.crop.h, 0, 1)
      if (right > left && bottom > top) jianying.crop = { left, top, right, bottom }
    }

    if (!isImage) {
      if (movingSpeed !== 1) jianying.speed = movingSpeed
      const volume = clipVolume(clip)
      if (volume !== 1) jianying.volume = round(volume)
      if (clip.fade && (clip.fade.fadeIn > 0 || clip.fade.fadeOut > 0)) {
        context.warn('视频自带声音的淡入淡出未随草稿导出')
      }
      if (clip.automation && clip.automation.length > 0) {
        context.warn('视频自带声音的音量关键帧未随草稿导出')
      }
    }
  }

  if (isAudio) {
    const speed = clamp(clipSpeed(clip), 0.1, 100)
    if (speed !== 1) jianying.speed = speed
    const volume = clipVolume(clip)
    if (volume !== 1) jianying.volume = round(volume)
    const fadeIn = Math.max(0, clip.fade?.fadeIn ?? 0)
    const fadeOut = Math.max(0, clip.fade?.fadeOut ?? 0)
    if (fadeIn > 0) jianying.fade_in_us = micros(fadeIn)
    if (fadeOut > 0) jianying.fade_out_us = micros(fadeOut)
    const volumeKeyframes = volumeKeyframesBlock(clip, playbackMicros)
    if (volumeKeyframes) jianying.keyframes = { volume: volumeKeyframes }
  }

  if (clip.transition) context.warn('转场需要剪映资源 ID，未随草稿导出')
  if (clip.effect) context.warn('调色与滤镜未随草稿导出，剪映使用自己的滤镜')
  if (clip.audioEffect) context.warn('音效未随草稿导出，剪映使用自己的音频面板')
  if (clip.blendMode) context.warn('混合模式未随草稿导出')
  if (clip.generation) context.warn('生成信息未随草稿导出')

  const sourceRange = timeRange(sourceStart, Math.max(1, micros(sourceDuration)) / 1_000_000)
  const markers = clipMarkersBlock(clip, isImage, movingSpeed, context.warn)
  const takes = clip.takes ?? []
  if (takes.length > 0) {
    // Clip.2 holds every take under a key; the active one is what 剪映 shows first.
    const mediaReferences: Record<string, unknown> = {
      DEFAULT_MEDIA: mediaReferenceFor(context, clip.src),
    }
    takes.forEach((src, index) => {
      mediaReferences[`take-${index + 1}`] = mediaReferenceFor(context, src)
    })
    const result: Record<string, unknown> = {
      OTIO_SCHEMA: 'Clip.2',
      media_references: mediaReferences,
      active_media_reference_key: 'DEFAULT_MEDIA',
      source_range: sourceRange,
    }
    if (markers) result.markers = markers
    if (Object.keys(jianying).length > 0) result.metadata = { jianying }
    return result
  }
  const result: Record<string, unknown> = {
    OTIO_SCHEMA: 'Clip.1',
    media_reference: mediaReferenceFor(context, clip.src),
    source_range: sourceRange,
  }
  if (markers) result.markers = markers
  if (Object.keys(jianying).length > 0) result.metadata = { jianying }
  return result
}

function styledOverlay(track: EditTrack, overlay: EditOverlay): EditOverlay {
  if (!track.style) return overlay
  return { ...overlay, style: { ...track.style, ...overlay.style } }
}

function textMaterial(
  context: BuildContext,
  overlay: EditOverlay,
  style: Required<Pick<TextStyle, 'fontSize' | 'color' | 'align' | 'lineHeight'>> & TextStyle,
): Record<string, unknown> {
  const jianying: Record<string, unknown> = {
    material_id: context.uuid(),
    text: overlay.text ?? '',
  }

  const fontSize = Math.max(1, finite(style.fontSize, 48))
  jianying.font_size = round(Math.max(1, fontSize * FONT_SCALE), 2)

  if (style.gradient) {
    context.warn('文字渐变未随草稿导出，已按纯色导出')
    jianying.text_color = textColorHex(style.color)
  } else {
    jianying.text_color = textColorHex(style.color)
  }
  jianying.alignment = style.align ?? 'center'
  if (style.bold || (style.fontWeight ?? 0) >= 600) jianying.bold_width = 0.008
  if (style.italic) jianying.italic_degree = 10
  if (style.underline) {
    jianying.has_underline = true
    // The protocol stores underline geometry relative to the font size, not in pixels.
    const underlineWidth = style.underline.width ?? Math.max(2, fontSize * 0.08)
    jianying.underline_width = round(clamp(underlineWidth / fontSize, 0, 1), 4)
    jianying.underline_offset = round(
      clamp(0.22 + (style.underline.offset ?? 0) / fontSize, -1, 2),
      4,
    )
  }
  if (style.lineHeight !== undefined) {
    jianying.line_spacing = Math.max(0, round(style.lineHeight - 1, 4))
  }
  if (style.letterSpacing) {
    // Positive or negative character spacing as a ratio of the font size (-0.5..5).
    jianying.letter_spacing = round(clamp(style.letterSpacing / fontSize, -0.5, 5), 4)
  }
  if (style.typesetting === 'vertical') jianying.typesetting = 1
  if (overlay.opacity !== undefined && overlay.opacity !== 1) {
    jianying.opacity = clamp(overlay.opacity, 0, 1)
  }

  const background = parseColor(style.backgroundColor ?? style.backgroundGradient?.colors[0])
  if (background) {
    if (style.backgroundGradient) context.warn('文字渐变背景未随草稿导出，已按纯色导出')
    jianying.background = {
      enabled: true,
      color: background.hex,
      ...(background.alpha < 1 ? { opacity: round(background.alpha) } : {}),
      ...(style.backgroundFit === 'box'
        ? { style: 'square' }
        : style.backgroundFit === 'text'
          ? { style: 'wrap' }
          : {}),
      ...(style.backgroundRadius && style.backgroundRadius > 0
        ? { round_radius: round(clamp(style.backgroundRadius / fontSize, 0, 1), 4) }
        : {}),
    }
  }

  const stroke = parseColor(style.strokeColor)
  if (stroke && (style.strokeWidth ?? 0) > 0) {
    jianying.border = {
      enabled: true,
      color: stroke.hex,
      ...(stroke.alpha < 1 ? { opacity: round(stroke.alpha) } : {}),
      width: round(clamp((style.strokeWidth ?? 0) / fontSize, 0, 1), 4),
    }
  }

  const shadow = parseColor(style.shadowColor)
  if (shadow) {
    const offsetX = finite(style.shadowOffsetX)
    const offsetY = finite(style.shadowOffsetY)
    const blur = Math.max(0, finite(style.shadowBlur))
    const distance = Math.hypot(offsetX, offsetY)
    jianying.shadow = {
      enabled: true,
      color: shadow.hex,
      ...(shadow.alpha < 1 ? { opacity: round(shadow.alpha) } : {}),
      ...(blur > 0 ? { smoothing: round(clamp(blur / 20, 0, 3), 3) } : {}),
      ...(distance > 0 ? { distance: round(distance, 2) } : {}),
      ...(distance > 0
        ? { angle: round((Math.atan2(-offsetY, offsetX) * 180) / Math.PI, 2) }
        : {}),
    }
  }

  if (style.fontFamily) context.warn('字体使用剪映默认字体')
  if (overlay.animation) context.warn('文字动画未随草稿导出，可在剪映中重新选择')
  if (overlay.blendMode) context.warn('混合模式未随草稿导出')

  return {
    OTIO_SCHEMA: 'MissingReference.1',
    metadata: { jianying },
  }
}

function textClip(context: BuildContext, overlay: EditOverlay, track: EditTrack): Record<string, unknown> {
  const effective = styledOverlay(track, overlay)
  const style = resolveTextStyle(effective)
  const reference = textMaterial(context, effective, style)
  const clipMetadata: Record<string, unknown> = {
    clip: textClipBlock(effective, style),
  }
  return {
    OTIO_SCHEMA: 'Clip.1',
    source_range: durationRange(overlay.duration),
    media_reference: reference,
    metadata: { jianying: clipMetadata },
  }
}

function pushGap(children: Record<string, unknown>[], durationUs: number): void {
  if (durationUs < 1) return
  children.push({
    OTIO_SCHEMA: 'Gap.1',
    source_range: {
      OTIO_SCHEMA: 'TimeRange.1',
      start_time: rationalTime(0),
      duration: rationalTime(durationUs / 1_000_000),
    },
  })
}

function mediaTrackChildren(
  context: BuildContext,
  track: EditTrack,
): Record<string, unknown>[] {
  const children: Record<string, unknown>[] = []
  const clips = [...track.clips].sort((left, right) => left.start - right.start)
  let cursorUs = 0
  for (const clip of clips) {
    const startUs = micros(clip.start)
    if (startUs > cursorUs) pushGap(children, startUs - cursorUs)
    let placedStart = startUs
    if (startUs < cursorUs) {
      context.warn('同一轨上重叠的片段已顺延导出')
      placedStart = cursorUs
    }
    const clipObject = mediaClip(context, clip, track)
    // The clip's own source window is independent of its placement; shifting an overlapped clip
    // only moves its start, never its media window.
    children.push(clipObject)
    cursorUs = placedStart + Math.max(1, micros(clip.duration))
  }
  return children
}

function textTrackLanes(
  context: BuildContext,
  track: EditTrack,
): EditOverlay[][] {
  const overlays = track.items
    .filter((overlay) => {
      if (overlay.kind === 'media') {
        if (overlay.blendMode) context.warn('混合模式未随草稿导出')
        context.warn('画中画素材未随草稿导出，需要时请在剪映中重新添加')
        return false
      }
      if (overlay.kind === 'motion') {
        context.warn('动画组件未随草稿导出，可在剪映中重新制作')
        return false
      }
      if (overlay.kind === 'shape') {
        context.warn('图形元素未随草稿导出')
        return false
      }
      if (!isTextOverlay(overlay)) return false
      return overlay.duration > 0 && (overlay.text ?? '').trim().length > 0
    })
    .sort((left, right) => left.start - right.start)

  const lanes: EditOverlay[][] = []
  for (const overlay of overlays) {
    const lane = lanes.find((candidate) => {
      const last = candidate[candidate.length - 1]!
      return overlay.start >= last.start + last.duration - 1e-6
    })
    if (lane) lane.push(overlay)
    else lanes.push([overlay])
  }
  return lanes
}

function textLaneChildren(
  context: BuildContext,
  track: EditTrack,
  overlays: EditOverlay[],
): Record<string, unknown>[] {
  const children: Record<string, unknown>[] = []
  let cursorUs = 0
  for (const overlay of overlays) {
    const startUs = micros(overlay.start)
    if (startUs > cursorUs) pushGap(children, startUs - cursorUs)
    children.push(textClip(context, overlay, track))
    cursorUs = Math.max(cursorUs, startUs) + Math.max(1, micros(overlay.duration))
  }
  return children
}

/**
 * Build the OTIO timeline for 剪映 and the media manifest it references.
 *
 * The package's `media/` files are the same unique names recorded in `media[]`; the caller reads
 * each source from disk and zips them beside `content.otio`.
 */
export function toJianyingOtio(doc: EditDocument, options: JianyingOtioOptions = {}): JianyingOtioPackage {
  const uuid = options.uuid ?? DEFAULT_UUID
  const warnings: string[] = []
  const warningSet = new Set<string>()
  const warn = (message: string) => {
    if (!warningSet.has(message)) {
      warningSet.add(message)
      warnings.push(message)
    }
  }

  const media: JianyingOtioMediaFile[] = []
  const mediaNames = new Map<string, string>()
  const usedMediaNames = new Set<string>()
  for (const track of doc.tracks) {
    if (track.kind !== 'video' && track.kind !== 'audio') continue
    for (const clip of track.clips) {
      for (const src of takeSourcesOf(clip)) {
        if (mediaNames.has(src)) continue
        const destName = uniqueName(src, usedMediaNames)
        const zipPath = `media/${destName}`
        mediaNames.set(src, zipPath)
        media.push({ src, destName, zipPath })
      }
    }
  }

  // A cover is not a clip: the protocol declares it as an extra image media reference
  // (`metadata.jianying.media_references`) and points `metadata.jianying.cover` at its material id.
  const coverSrc = (options.cover ?? '').trim()
  const coverRef = coverSrc
    ? (() => {
        const destName = uniqueName(coverSrc, usedMediaNames)
        const zipPath = `media/${destName}`
        media.push({ src: coverSrc, destName, zipPath })
        return { materialId: uuid(), zipPath, name: destName }
      })()
    : null

  const context: BuildContext = {
    uuid,
    materialIds: new Map(),
    mediaNames,
    media,
    warn,
  }

  const anySolo = doc.tracks.some((track) => track.solo === true)
  const tracks: Record<string, unknown>[] = []
  for (const track of doc.tracks) {
    if (track.kind === 'video' || track.kind === 'audio') {
      if (track.clips.length === 0) continue
      const children = mediaTrackChildren(context, track)
      if (children.length === 0) continue
      const jianyingMetadata: Record<string, unknown> = {}
      const muted = track.muted === true || (anySolo && track.solo !== true)
      if (muted) jianyingMetadata.muted = true
      const trackObject: Record<string, unknown> = {
        OTIO_SCHEMA: 'Track.1',
        kind: track.kind === 'audio' ? 'Audio' : 'Video',
        children,
      }
      if (track.hidden) trackObject.enabled = false
      if (Object.keys(jianyingMetadata).length > 0) {
        trackObject.metadata = { jianying: jianyingMetadata }
      }
      tracks.push(trackObject)
      continue
    }

    if (!isItemTrackKind(track.kind)) continue
    const lanes = textTrackLanes(context, track)
    for (const lane of lanes) {
      const children = textLaneChildren(context, track, lane)
      if (children.length === 0) continue
      const trackObject: Record<string, unknown> = {
        OTIO_SCHEMA: 'Track.1',
        kind: 'Video',
        children,
      }
      if (track.hidden) trackObject.enabled = false
      if (anySolo && track.solo !== true) {
        // Text has no sound, so solo never silences it; nothing to write.
      }
      tracks.push(trackObject)
    }
  }

  if (doc.markers && doc.markers.length > 0) warn('时间线标记未随草稿导出')
  if (doc.masks && doc.masks.length > 0) warn('蒙版未随草稿导出，可在剪映中重新设置')

  const width = clamp(Math.round(doc.settings.width), 1, 2_147_483_647)
  const height = clamp(Math.round(doc.settings.height), 1, 2_147_483_647)
  const ratio = canvasRatio(width, height)
  const canvas: Record<string, unknown> = { width, height }
  if (ratio) canvas.ratio = ratio

  const jianyingTimelineMeta: Record<string, unknown> = { canvas }
  if (coverRef) {
    jianyingTimelineMeta.cover = coverRef.materialId
    jianyingTimelineMeta.media_references = [
      {
        OTIO_SCHEMA: 'ExternalReference.1',
        target_url: coverRef.zipPath,
        name: coverRef.name,
        metadata: { jianying: { material_id: coverRef.materialId } },
      },
    ]
  }

  const content: Record<string, unknown> = {
    OTIO_SCHEMA: 'Timeline.1',
    name: (options.name ?? doc.name).trim() || doc.name,
    metadata: {
      jianying: jianyingTimelineMeta,
    },
    tracks: {
      OTIO_SCHEMA: 'Stack.1',
      children: tracks,
    },
  }

  return { content, media, warnings }
}
