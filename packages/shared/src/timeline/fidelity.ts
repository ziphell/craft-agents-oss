/**
 * What an NLE export can carry, stated plainly.
 *
 * Every export (`fcpxml`, `jianying`) appends this report beside its output so the person and the
 * agent know what a plain editor will see natively, what is only approximated, and what has to be
 * baked into media. The classification is about standard NLE exchange, not about craft's own
 * source, which carries every field losslessly.
 */

import {
  clipsOf,
  itemsOf,
  markersOf,
  masksOf,
  type EditDocument,
} from './document.ts'
import { bakeTargets, type BakeTarget } from './bake.ts'

export type FidelityHow = 'native' | 'approximable' | 'opaque'

export interface FidelityFeature {
  feature: string
  count: number
  how: FidelityHow
  note?: string
}

export interface FidelityReport {
  total: number
  native: number
  approximable: number
  opaque: number
  features: FidelityFeature[]
  /** Clips that need a bake before a plain NLE can show their look. */
  bake: BakeTarget[]
}

/** Classify what the document carries into an NLE interchange. */
export function timelineFidelity(doc: EditDocument): FidelityReport {
  const clips = clipsOf(doc)
  const items = itemsOf(doc)
  const features: FidelityFeature[] = []
  const push = (feature: string, count: number, how: FidelityHow, note?: string) => {
    if (count > 0) features.push({ feature, count, how, ...(note ? { note } : {}) })
  }
  push('track/clip timing (start, in, duration, speed windows)', clips.length, 'native', 'clip + gap on a track')
  push('clip sources', clips.length, 'native', 'external media reference')
  push('markers', markersOf(doc).length, 'approximable', 'named points; depends on the NLE keeping them')
  push('clip markers', clips.reduce((count, clip) => count + (clip.markers?.length ?? 0), 0), 'approximable', 'source-time notes; OTIO exports them as Marker.2')
  push('clip takes', clips.filter((clip) => (clip.takes?.length ?? 0) > 0).length, 'approximable', 'alternate media references; depends on the NLE')
  push('blend modes', clips.filter((clip) => clip.blendMode).length + items.filter((item) => item.blendMode).length, 'opaque', 'host must bake blend modes into media')
  push('generation provenance', clips.filter((clip) => clip.generation).length, 'approximable', 'prompt/model/params metadata only')
  push('vertical typesetting', items.filter((item) => item.style?.typesetting === 'vertical').length, 'opaque', 'host must reflow vertical text')
  push('clip transforms & opacity', clips.filter((clip) => clip.transform || clip.opacity !== undefined).length, 'approximable', 'metadata only — no standard field')
  push('transitions', clips.filter((clip) => clip.transition).length, 'approximable', 'metadata only')
  push('crops', clips.filter((clip) => clip.crop).length, 'approximable', 'metadata only')
  push('audio level / mute / fades / automation / ducking / tone', clips.filter((clip) => clip.volume !== undefined || clip.muted || clip.fade || clip.automation || clip.ducking || clip.audioEffect).length, 'approximable', 'metadata only')
  push('keyframe animation', clips.filter((clip) => clip.keyframes && clip.keyframes.length > 0).length, 'opaque', 'cannot interpolate placement; metadata only, host should bake for other NLEs')
  push('effects / grades', clips.filter((clip) => clip.effect).length, 'opaque', 'host must bake these into media for a plain NLE')
  push('masks', masksOf(doc).length, 'opaque', 'host must bake these into media for a plain NLE')
  push('caption / text / media overlays', items.length, 'opaque', 'carried as metadata on an item track; not part of the NLE core')
  push('standalone typed audio markers', doc.tracks.filter((track) => track.kind === 'audio' && track.muted).length, 'approximable', 'track mute flag travels in metadata')
  const sum = (how: FidelityHow) => features.filter((feature) => feature.how === how).reduce((total, feature) => total + feature.count, 0)
  return {
    total: features.reduce((total, feature) => total + feature.count, 0),
    native: sum('native'),
    approximable: sum('approximable'),
    opaque: sum('opaque'),
    features,
    bake: bakeTargets(doc),
  }
}

/** A compact human summary of the fidelity report. */
export function formatFidelity(fidelity: FidelityReport): string {
  const lines = [`Fidelity — ${fidelity.native} native, ${fidelity.approximable} approximable, ${fidelity.opaque} opaque`]
  for (const feature of fidelity.features) {
    lines.push(`  [${feature.how}] ${feature.feature} ×${feature.count}${feature.note ? ` — ${feature.note}` : ''}`)
  }
  if (fidelity.bake.length > 0) {
    lines.push(
      `  bake-to-clip: ${fidelity.bake
        .map((target) => `${target.clipId} ${target.start.toFixed(2)}s–${(target.start + target.duration).toFixed(2)}s (${target.features.join(', ')})`)
        .join('; ')} — run \`bake\` to render the cut as one clip`,
    )
  }
  return lines.join('\n')
}
