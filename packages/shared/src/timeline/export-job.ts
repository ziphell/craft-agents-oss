/**
 * A cut, flattened into what a renderer needs.
 *
 * The panel and the agent both hand a timeline document to the exporter, and both must hand over the same
 * thing: one entry per clip with the source named **absolutely** (the hidden render page has no
 * project folder), gaps kept, and the track's own sound decision baked in — a muted track, or a
 * track that is neither soloed nor audible while something else is, is marked `muted`; its picture
 * still travels.
 *
 * Keeping this here is what stops the two doors from drifting: a change to how tracks are read is
 * one edit, and a frame the person exports is the frame the agent exports.
 */

import type {
  ClipTransform,
  CropRect,
  EditDocument,
  EditMask,
  TransformKeyframe,
  TransitionKind,
} from './document.ts'
import {
  audioTransitionHalves,
  durationOf,
  masksForClip,
  trackAudible,
  trackSoundSpan,
  trackVolume,
} from './document.ts'
import type { EditOverlay } from './overlay.ts'
import type { VolumePoint } from './ducking.ts'
import type { ClipEffect } from './effects.ts'
import type { AudioEffect } from './audio-effects.ts'
import type { BlendMode } from './blend.ts'
import { hiddenItemsOf, isStill, renderItemsOf } from './render-clips.ts'
import { resolveExportSettings, type ExportQuality, type ExportSettings } from './export-presets.ts'
import type { MotionComponentSource } from './motion-component.ts'

export interface EditExportClip {
  /** Absolute path of the source media. */
  path: string
  /** Seconds into the source where this piece starts. */
  in: number
  /** Seconds of the source that are used. */
  duration: number
  /** Where the piece sits on the timeline. A gap stays a gap. */
  start: number
  /** What the source is. Images are held for the whole duration; audio is mixed, never drawn. */
  kind: 'video' | 'image' | 'audio'
  /** Higher tracks sit above lower ones when pictures overlap. */
  track: number
  /** 0..1; omitted means full. */
  volume?: number
  /** The clip's own sound is off — a detached audio clip carries it instead. */
  muted?: boolean
  /** Seconds of fade at each end of the clip's sound. */
  fadeIn?: number
  fadeOut?: number
  /** Extra edge ramps from a sound crossfade (incoming head, outgoing tail). */
  audioFadeIn?: number
  audioFadeOut?: number
  /** The track's own volume/fade over its audible span, folded into this clip's mix. */
  trackFadeIn?: number
  trackFadeOut?: number
  trackStart?: number
  trackEnd?: number
  /** Volume keyframes inside the clip (ducking and hand-written automation). */
  automation?: VolumePoint[]
  /** Placement of the picture inside the composition. */
  transform?: ClipTransform
  /** 0..1; omitted means fully opaque. */
  opacity?: number
  /** Placement over time; when present it replaces `transform`/`opacity`. */
  keyframes?: TransformKeyframe[]
  /** A window onto the source, in fractions of its frame. */
  crop?: CropRect
  /** A held frame: the source time stays at `in`. */
  freeze?: true
  /** Colour grading (brightness/contrast/saturation/hue/blur). */
  effect?: ClipEffect
  /** Tone of the clip's own sound (EQ + compressor). */
  audioEffect?: AudioEffect
  /** Playback speed: picture and sound both run at this rate. */
  speed?: number
  /** How the picture blends with the tracks below it; omitted means normal. */
  blendMode?: BlendMode
  /** The transition that brings this clip in from the clip immediately before it. */
  transition?: { kind: TransitionKind; duration: number }
  /**
   * The track is hidden: only its picture is dropped, its sound still mixes (unless the clip is
   * muted). A legacy hidden sound track arrives with every clip muted.
   */
  hidden?: boolean
  /** Shape masks over this clip, applied after its transform. */
  masks?: EditMask[]
}

export interface TimelineExportPlan {
  clips: EditExportClip[]
  /** Words and picture-in-picture boxes painted above the tracks. */
  overlays: EditOverlay[]
  /**
   * Media overlays on hidden overlay tracks: not painted, but a sound-carrying one is still mixed
   * exactly like `overlays` (its own `muted` / `volume` decides).
   */
  audioOverlays?: EditOverlay[]
  width: number
  height: number
  fps: number
  /** Video bitrate in bits per second. Omitted means the encoder's own quality choice. */
  videoBitrate?: number
  /** Named quality tier, used only when `videoBitrate` is absent. */
  quality?: ExportQuality
  /**
   * Whole cut length in seconds, hidden tracks included. Present when the plan came from a
   * document, so a hidden tail renders as trailing black/silence instead of shortening the film.
   * Omitted by callers that only send a flat clip/overlay list — the page then derives it.
   */
  duration?: number
  /** Motion component sources referenced by `overlays`; read from the bundle's `templates/`. */
  motionComponents?: Record<string, MotionComponentSource>
  /** Absolute directory holding the project's font files (`<id>.ttf` / `<id>.otf`). */
  fontDirectory?: string
  /** Whole-cut sound fade from `settings.masterFade`. */
  masterFade?: { fadeIn: number; fadeOut: number }
  /** Integrated loudness target in LUFS; when set the exported mix is normalised and peak-limited. */
  loudnessTarget?: number
}

/**
 * The whole cut, ready to encode. `pathOf` turns a project-relative source into the file on disk;
 * an overlay's picture-in-picture source goes through it too.
 *
 * `settings` is the delivery spec a preset or an explicit flag asked for. It changes the output
 * size, frame rate and bitrate — never the composition — and is resolved in one place so the
 * panel's menu and the agent's command render the same numbers.
 */
export function exportPlanOf(
  doc: EditDocument,
  pathOf: (src: string) => string,
  settings?: ExportSettings,
): TimelineExportPlan {
  const clips: EditExportClip[] = doc.tracks.flatMap((track, trackIndex) => {
    const audible = trackAudible(doc, track)
    const trackGain = trackVolume(track)
    const span = trackSoundSpan(track)
    return track.clips.map((clip) => {
      const masks = masksForClip(doc, clip.id)
      const crossfade = audioTransitionHalves(track, clip)
      return {
        path: pathOf(clip.src),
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
        ...((clip.volume ?? 1) * trackGain !== 1 ? { volume: (clip.volume ?? 1) * trackGain } : {}),
        ...(clip.muted || !audible ? { muted: true } : {}),
        ...(clip.fade?.fadeIn ? { fadeIn: clip.fade.fadeIn } : {}),
        ...(clip.fade?.fadeOut ? { fadeOut: clip.fade.fadeOut } : {}),
        ...(crossfade.fadeIn > 0 ? { audioFadeIn: crossfade.fadeIn } : {}),
        ...(crossfade.fadeOut > 0 ? { audioFadeOut: crossfade.fadeOut } : {}),
        ...(track.fade?.fadeIn ? { trackFadeIn: track.fade.fadeIn } : {}),
        ...(track.fade?.fadeOut ? { trackFadeOut: track.fade.fadeOut } : {}),
        ...(span && (track.fade?.fadeIn || track.fade?.fadeOut)
          ? { trackStart: span.start, trackEnd: span.end }
          : {}),
        ...(clip.automation?.length ? { automation: clip.automation } : {}),
        ...(clip.transform ? { transform: clip.transform } : {}),
        ...(clip.opacity !== undefined ? { opacity: clip.opacity } : {}),
        ...(clip.keyframes?.length ? { keyframes: clip.keyframes } : {}),
        ...(clip.crop ? { crop: clip.crop } : {}),
        ...(clip.freeze ? { freeze: true as const } : {}),
        ...(clip.effect ? { effect: clip.effect } : {}),
        ...(clip.audioEffect ? { audioEffect: clip.audioEffect } : {}),
        ...(clip.speed !== undefined ? { speed: clip.speed } : {}),
        ...(clip.blendMode ? { blendMode: clip.blendMode } : {}),
        ...(clip.transition ? { transition: clip.transition } : {}),
        ...(track.hidden ? { hidden: true } : {}),
        ...(masks.length ? { masks } : {}),
      }
    })
  })

  const output = resolveExportSettings(doc, settings)
  const absoluteOverlay = (overlay: EditOverlay): EditOverlay =>
    overlay.src ? { ...overlay, src: pathOf(overlay.src) } : overlay
  const audioOverlays = hiddenItemsOf(doc)
    .filter((overlay) => overlay.kind === 'media' && !!overlay.src)
    .map(absoluteOverlay)
  return {
    clips,
    overlays: renderItemsOf(doc).map(absoluteOverlay),
    ...(audioOverlays.length ? { audioOverlays } : {}),
    duration: durationOf(doc),
    width: output.width,
    height: output.height,
    fps: output.fps,
    ...(output.bitrate !== undefined ? { videoBitrate: output.bitrate } : {}),
    ...(output.quality ? { quality: output.quality } : {}),
    ...(doc.settings.masterFade ? { masterFade: doc.settings.masterFade } : {}),
    ...(output.loudnessTarget !== undefined ? { loudnessTarget: output.loudnessTarget } : {}),
  }
}
