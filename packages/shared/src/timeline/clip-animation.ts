/**
 * Lightweight entrance / exit presets for a clip.
 *
 * A preset writes the clip's ordinary `keyframes` — the same fields the inspector edits by hand
 * and the renderer already interpolates. Nothing about a preset is stored: after applying one the
 * clip is a normal animated clip, every keyframe can be dragged, re-eased or deleted, and turning
 * keyframes off restores the static look the clip had before.
 *
 * Pure functions only: the panel and the agent both call these, and both end up with the same
 * keyframes in the document.
 */

import {
  findClip,
  NEUTRAL_TRANSFORM,
  setClipKeyframes,
  type ClipTransform,
  type EditClip,
  type EditDocument,
  type KeyframeEasing,
  type TransformKeyframe,
} from './document.ts'

export type ClipAnimationPreset =
  | 'fade-in'
  | 'fade-out'
  | 'fade'
  | 'slide-up'
  | 'slide-down'
  | 'slide-left'
  | 'slide-right'
  | 'scale-in'
  | 'slow-zoom'

export const CLIP_ANIMATION_PRESETS: Record<ClipAnimationPreset, { label: string }> = {
  'fade-in': { label: '淡入' },
  'fade-out': { label: '淡出' },
  fade: { label: '淡入淡出' },
  'slide-up': { label: '上滑入场' },
  'slide-down': { label: '下滑入场' },
  'slide-left': { label: '左滑入场' },
  'slide-right': { label: '右滑入场' },
  'scale-in': { label: '缩放入场' },
  'slow-zoom': { label: '缓慢放大' },
}

const PRESET_NAMES = new Set<string>(Object.keys(CLIP_ANIMATION_PRESETS))

export const isClipAnimationPreset = (value: unknown): value is ClipAnimationPreset =>
  typeof value === 'string' && PRESET_NAMES.has(value)

export interface ClipAnimationOptions {
  /** Entrance length in seconds; default is a third of the clip, at most 0.5s. */
  inDuration?: number
  /** Exit length in seconds; default is a third of the clip, at most 0.4s. */
  outDuration?: number
  /** Slide distance as a fraction of the composition; default 0.08. */
  distance?: number
  /** Overrides the preset's own curve. */
  easing?: KeyframeEasing
}

/** How far a slide starts from its resting place, as a fraction of the frame. */
const DEFAULT_DISTANCE = 0.08
/** How much `slow-zoom` pushes in over the clip. */
const DEFAULT_ZOOM = 1.08
/** How much `scale-in` starts below the resting size. */
const SCALE_FROM = 0.85

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const finiteOption = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined

function frame(
  time: number,
  transform: ClipTransform,
  opacity: number | undefined,
  easing?: KeyframeEasing,
): TransformKeyframe {
  return {
    time: Math.max(0, time),
    transform: { ...transform },
    ...(opacity !== undefined ? { opacity: clamp(opacity, 0, 1) } : {}),
    ...(easing && easing !== 'linear' ? { easing } : {}),
  }
}

/** Sorted by time; a later frame at the same moment wins, as everywhere else in the document. */
function tidy(frames: TransformKeyframe[]): TransformKeyframe[] {
  const byTime = new Map<number, TransformKeyframe>()
  for (const entry of frames) byTime.set(Number(entry.time.toFixed(6)), entry)
  return [...byTime.values()].sort((left, right) => left.time - right.time)
}

/**
 * The keyframes one preset produces for a clip, starting from its static transform and opacity.
 * Frames are clip-local seconds, so a preset lands on the same part of the picture wherever the
 * clip is moved to.
 */
export function clipAnimationKeyframes(
  clip: Pick<EditClip, 'duration' | 'transform' | 'opacity'>,
  preset: ClipAnimationPreset,
  options: ClipAnimationOptions = {},
): TransformKeyframe[] {
  const duration = Math.max(0, clip.duration)
  if (!(duration > 0)) return []

  const base: ClipTransform = { ...NEUTRAL_TRANSFORM, ...clip.transform }
  const opacity = clamp(clip.opacity ?? 1, 0, 1)
  const defaultIn = Math.min(0.5, Math.max(0.05, duration / 3))
  const defaultOut = Math.min(0.4, Math.max(0.05, duration / 3))
  let inDuration = clamp(finiteOption(options.inDuration) ?? defaultIn, 0.01, duration)
  let outDuration = clamp(finiteOption(options.outDuration) ?? defaultOut, 0.01, duration)
  const distance = clamp(finiteOption(options.distance) ?? DEFAULT_DISTANCE, 0, 1)
  const easeIn = options.easing ?? 'ease-out'
  const easeOut = options.easing ?? 'ease-in'

  switch (preset) {
    case 'fade-in':
      return tidy([
        frame(0, base, 0),
        frame(Math.min(inDuration, duration), base, opacity, easeIn),
      ])
    case 'fade-out': {
      // The exit occupies the last `outDuration`; before it the clip already sits at its look.
      const start = duration - outDuration
      return tidy([
        frame(0, base, opacity),
        ...(start > 1e-6 ? [frame(start, base, opacity)] : []),
        frame(duration, base, 0, easeOut),
      ])
    }
    case 'fade': {
      if (inDuration + outDuration > duration) {
        const scale = duration / (inDuration + outDuration)
        inDuration *= scale
        outDuration *= scale
      }
      const leave = duration - outDuration
      const frames = [
        frame(0, base, 0),
        frame(inDuration, base, opacity, easeIn),
        frame(duration, base, 0, easeOut),
      ]
      // A clip long enough to hold its look between the fade in and the fade out gets the hold
      // frames; a short one goes straight from full to leaving.
      if (leave > inDuration + 1e-6) frames.splice(2, 0, frame(leave, base, opacity))
      return tidy(frames)
    }
    case 'slide-up':
      return tidy([
        frame(0, { ...base, y: clamp(base.y + distance, -1, 1) }, undefined),
        frame(Math.min(inDuration, duration), base, undefined, easeIn),
      ])
    case 'slide-down':
      return tidy([
        frame(0, { ...base, y: clamp(base.y - distance, -1, 1) }, undefined),
        frame(Math.min(inDuration, duration), base, undefined, easeIn),
      ])
    case 'slide-left':
      return tidy([
        frame(0, { ...base, x: clamp(base.x + distance, -1, 1) }, undefined),
        frame(Math.min(inDuration, duration), base, undefined, easeIn),
      ])
    case 'slide-right':
      return tidy([
        frame(0, { ...base, x: clamp(base.x - distance, -1, 1) }, undefined),
        frame(Math.min(inDuration, duration), base, undefined, easeIn),
      ])
    case 'scale-in':
      return tidy([
        frame(0, { ...base, scale: clamp(base.scale * SCALE_FROM, 0.05, 4) }, 0),
        frame(Math.min(inDuration, duration), base, opacity, easeIn),
      ])
    case 'slow-zoom':
      return tidy([
        frame(0, base, undefined),
        frame(duration, { ...base, scale: clamp(base.scale * DEFAULT_ZOOM, 0.05, 4) }, undefined),
      ])
    default:
      return []
  }
}

/**
 * Apply a preset to one clip. `null` removes the animation and restores the static look; an
 * unknown preset is refused rather than guessed at.
 */
export function applyClipAnimation(
  doc: EditDocument,
  clipId: string,
  preset: ClipAnimationPreset | null,
  options: ClipAnimationOptions = {},
): EditDocument {
  const clip = findClip(doc, clipId)
  if (!clip) return doc
  if (preset === null) return setClipKeyframes(doc, clipId, null)
  if (!isClipAnimationPreset(preset)) return doc
  const frames = clipAnimationKeyframes(clip, preset, options)
  return frames.length > 0 ? setClipKeyframes(doc, clipId, frames) : doc
}
