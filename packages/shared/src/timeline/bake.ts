/**
 * Bake a cut (or a range of it) into one clip.
 *
 * A plain NLE cannot interpolate craft's placement keyframes, replay a craft grade, or cut a shape
 * mask — those live in the timeline source, not in a standard interchange format. The honest way to
 * hand such an edit to another editor is to render it once here, then let the other editor see a
 * single clip pointing at that rendered file. This module is the document half of that: it turns a
 * document plus the baked media path into a one-clip timeline, carrying timeline markers onto the
 * clip and dropping everything the bake already burned into the pixels and sound.
 */

import {
  durationOf,
  emptyDocument,
  sliceDocument,
  type ClipMarker,
  type EditDocument,
  type EditMarker,
} from './document.ts'

export interface BakeToClipOptions {
  /** Media file produced by rendering the cut (project-relative or absolute). */
  src: string
  /** Range start in timeline seconds; omitted means the beginning. */
  start?: number
  /** Range end in timeline seconds; omitted means the cut's end. */
  end?: number
  /** Name of the new timeline; defaults to `<name> (baked)`. */
  name?: string
  /** Clip id inside the baked timeline; defaults to `clip-baked`. */
  clipId?: string
}

/** One clip on a new timeline whose source is the rendered file for `doc` (or its range). */
export function bakeToClip(doc: EditDocument, options: BakeToClipOptions): EditDocument {
  const src = options.src.trim()
  if (!src) throw new Error('bakeToClip needs the baked media path')
  const total = durationOf(doc)
  const from = options.start ?? 0
  const to = options.end ?? total
  if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to <= from) {
    throw new Error('bakeToClip range needs 0 <= start < end')
  }
  const sliced = from > 0 || to < total ? sliceDocument(doc, from, to) : doc
  const duration = durationOf(sliced)
  if (!(duration > 0)) {
    throw new Error('the baked range has no clips or items')
  }

  const markers: ClipMarker[] = (doc.markers ?? [])
    .filter((marker) => marker.time >= from - 1e-6 && marker.time <= from + duration + 1e-6)
    .sort((left, right) => left.time - right.time)
    .map((marker: EditMarker, index) => ({
      id: marker.id || `marker-${index + 1}`,
      time: Math.min(duration, Math.max(0, marker.time - from)),
      ...(marker.name ? { name: marker.name } : {}),
    }))

  const name = options.name ?? `${doc.name} (baked)`
  const baked = emptyDocument(name, {
    width: doc.settings.width,
    height: doc.settings.height,
    frameRate: doc.settings.frameRate,
  })
  return {
    ...baked,
    tracks: [
      {
        id: 'video-1',
        kind: 'video',
        clips: [
          {
            id: options.clipId ?? 'clip-baked',
            src,
            start: 0,
            in: 0,
            duration,
            ...(markers.length > 0 ? { markers } : {}),
          },
        ],
        items: [],
      },
    ],
  }
}

export interface BakeTarget {
  clipId: string
  /** Timeline seconds where the clip starts. */
  start: number
  /** Timeline seconds the clip lasts. */
  duration: number
  /** Opaque features the bake would flatten for this clip. */
  features: string[]
}

/**
 * Clips whose look cannot travel as plain metadata: keyframes, grades, masks and blend modes.
 * Handing these to another NLE needs a bake; clips without them can travel as references.
 */
export function bakeTargets(doc: EditDocument): BakeTarget[] {
  const targets: BakeTarget[] = []
  const masked = new Set((doc.masks ?? []).map((mask) => mask.clipId))
  for (const track of doc.tracks) {
    for (const clip of track.clips) {
      const features: string[] = []
      if (clip.keyframes && clip.keyframes.length > 0) features.push('keyframes')
      if (clip.effect) features.push('effect')
      if (masked.has(clip.id)) features.push('mask')
      if (clip.blendMode && clip.blendMode !== 'normal') features.push('blend')
      if (features.length > 0) {
        targets.push({ clipId: clip.id, start: clip.start, duration: clip.duration, features })
      }
    }
  }
  return targets
}
