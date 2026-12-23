/**
 * The document as the painter wants it.
 *
 * `canvas-compositor` draws clips and knows nothing about tracks; the document stores them in
 * tracks. This is the one place that says how the two line up — track order is the paint order,
 * and a track's own `hidden` flag travels with every clip on it. The preview and a snapshot both
 * read the mapping from here, so a frame the agent photographs cannot disagree with the player.
 */

import type {
  ClipTransform,
  CropRect,
  EditDocument,
  EditMask,
  TransformKeyframe,
  TransitionKind,
} from './document.ts'
import { isItemTrackKind, masksForClip } from './document.ts'
import type { EditOverlay } from './overlay.ts'
import type { ClipEffect } from './effects.ts'
import type { BlendMode } from './blend.ts'

/**
 * The clip fields the painter needs — `ExportClip` and `EditClip` both satisfy this.
 *
 * Declared here rather than in `canvas-compositor` so a host that only maps a document to clips
 * (a hub's snapshot host) does not pull the painting code — and its DOM types — into a Node build.
 */
export interface RenderClip {
  /** Source path; only used by the caller's picture source. */
  path: string
  in: number
  duration: number
  /** Where this piece sits on the timeline. */
  start: number
  kind: 'video' | 'image' | 'audio'
  /** Higher tracks paint above lower ones; transparent areas let the lower picture show through. */
  track: number
  transform?: ClipTransform
  /** 0..1; omitted means fully opaque. */
  opacity?: number
  /** How the picture blends with what is below it; omitted means normal. */
  blendMode?: BlendMode
  /** Placement over time. When present these replace `transform`/`opacity` for this clip. */
  keyframes?: TransformKeyframe[]
  /** A window onto the source, in fractions of its frame. */
  crop?: CropRect
  /** A held frame: the source time stays at `in` for the whole clip. */
  freeze?: true
  /** Colour grading, as the same filter string CSS and canvas understand. */
  effect?: ClipEffect
  /** The transition that brings this clip in from the clip immediately before it. */
  transition?: { kind: TransitionKind; duration: number }
  /** Playback speed; not painted, but a frame source needs it to run the element at the rate. */
  speed?: number
  /**
   * The track is hidden: only its picture is dropped. A video track's sound still mixes; a
   * legacy hidden sound track is already silent via `trackAudible`.
   */
  hidden?: boolean
  /** Shape masks over this clip, combined in order (add paints, subtract cuts, intersect clips). */
  masks?: EditMask[]
}

const STILL = /\.(png|jpe?g|webp|gif|avif|bmp|tiff?|svg)$/i

/** A still picture, as opposed to a clip with frames. */
export const isStill = (src: string): boolean => STILL.test(src)

export function renderClipsOf(doc: EditDocument): RenderClip[] {
  return doc.tracks.flatMap((track, trackIndex) =>
    track.clips.map((clip) => {
      const masks = masksForClip(doc, clip.id)
      return {
        path: clip.src,
        in: clip.in,
        duration: clip.duration,
        start: clip.start,
        kind:
          track.kind === 'audio'
            ? ('audio' as const)
            : isStill(clip.src)
              ? ('image' as const)
              : ('video' as const),
        track: trackIndex,
        transform: clip.transform,
        opacity: clip.opacity,
        blendMode: clip.blendMode,
        keyframes: clip.keyframes,
        crop: clip.crop,
        freeze: clip.freeze,
        effect: clip.effect,
        transition: clip.transition,
        speed: clip.speed,
        hidden: track.hidden,
        ...(masks.length ? { masks } : {}),
      }
    }),
  )
}

/**
 * The items as the painter wants them: hidden lanes dropped, in lane order. A caption track's
 * default look is merged into each cue, so preview and export agree without the painter knowing
 * about tracks.
 */
export function renderItemsOf(doc: EditDocument): EditOverlay[] {
  return doc.tracks
    .filter((track) => isItemTrackKind(track.kind) && !track.hidden)
    .flatMap((track) =>
      track.items.map((item) =>
        track.style ? { ...item, style: { ...track.style, ...item.style } } : item,
      ),
    )
}

/**
 * The items on hidden lanes: `hidden` only drops their picture. A media item's sound is still
 * mixed (when it asks for sound), so the exporter reads its audio from here while the painter
 * never sees it.
 */
export function hiddenItemsOf(doc: EditDocument): EditOverlay[] {
  return doc.tracks
    .filter((track) => isItemTrackKind(track.kind) && track.hidden)
    .flatMap((track) =>
      track.items.map((item) =>
        track.style ? { ...item, style: { ...track.style, ...item.style } } : item,
      ),
    )
}
