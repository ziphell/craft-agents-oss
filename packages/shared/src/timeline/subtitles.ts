/**
 * Subtitle housekeeping — the batch edits a transcript needs before it is usable.
 *
 * A transcript arrives as a hundred cues that share one look, are often a line late, and may
 * repeat a sentence the recogniser emitted twice. Doing that one cue at a time is the slowest
 * possible path, so these are the pure operations a batch is made of: shift, replace, dedupe and
 * one style for every line. They touch **caption** items only — a title or a 花字 is a graphic and
 * is never moved by a caption edit.
 *
 * Pure functions: the document in, the document out, no `fs` and no DOM.
 */

import type { EditDocument, EditTrack } from './document.ts'
import { type EditOverlay, type TextPreset, type TextStyle } from './overlay.ts'

/** A window on the timeline, in seconds, used to limit a batch to part of the cut. */
export interface SubtitleRange {
  /** Inclusive start; cues before it are left alone. */
  from?: number
  /** Exclusive end; cues at or after it are left alone. */
  to?: number
  /** Limit the batch to one caption track; omitted means every caption track. */
  trackId?: string
}

const captionTracks = (doc: EditDocument, trackId?: string): EditTrack[] =>
  doc.tracks.filter(
    (track) => track.kind === 'caption' && (trackId === undefined || track.id === trackId),
  )

export const subtitleOverlaysOf = (doc: EditDocument, trackId?: string): EditOverlay[] =>
  captionTracks(doc, trackId).flatMap((track) =>
    track.items.filter((item) => item.kind === 'caption'),
  )

const inRange = (overlay: EditOverlay, range?: SubtitleRange): boolean => {
  if (!range) return true
  if (range.from !== undefined && overlay.start < range.from) return false
  if (range.to !== undefined && overlay.start >= range.to) return false
  return true
}

/** Apply one change to every caption in range, leaving other lanes and graphics untouched. */
function mapSubtitles(
  doc: EditDocument,
  range: SubtitleRange | undefined,
  change: (overlay: EditOverlay) => EditOverlay,
): EditDocument {
  const tracks = doc.tracks.map((track) => {
    if (track.kind !== 'caption') return track
    if (range?.trackId !== undefined && track.id !== range.trackId) return track
    return {
      ...track,
      items: track.items.map((item) =>
        item.kind === 'caption' && inRange(item, range) ? change(item) : item,
      ),
    }
  })
  return { ...doc, tracks }
}

/** Move every subtitle in range by `by` seconds; a cue that would start before zero stops at 0. */
export function shiftSubtitles(
  doc: EditDocument,
  by: number,
  range?: SubtitleRange,
): EditDocument {
  if (!Number.isFinite(by) || by === 0) return doc
  return mapSubtitles(doc, range, (overlay) => ({
    ...overlay,
    start: Math.max(0, overlay.start + by),
  }))
}

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Replace words inside subtitle text.
 *
 * The match is literal, not a pattern: a transcript's "(" should not become a regex group. With
 * `wholeWords`, ASCII word characters on either side stop a match, so `cat` does not rewrite
 * `concatenate`; CJK text has no such boundaries and is replaced wherever it occurs.
 */
export function replaceSubtitleText(
  doc: EditDocument,
  find: string,
  replace: string,
  options: { matchCase?: boolean; wholeWords?: boolean; trackId?: string } = {},
): EditDocument {
  if (!find) return doc
  const source = escapeRegExp(find)
  const pattern = options.wholeWords ? `(?<![\\w])${source}(?![\\w])` : source
  const regex = new RegExp(pattern, options.matchCase ? 'g' : 'gi')
  return mapSubtitles(doc, { trackId: options.trackId }, (overlay) => {
    const text = overlay.text?.replace(regex, replace)
    return text === undefined || text === overlay.text ? overlay : { ...overlay, text }
  })
}

const compactText = (text: string): string => text.replace(/\s+/g, ' ').trim()

/**
 * Drop repeated cues: the same words starting within `window` seconds of each other.
 *
 * Of a repeated pair the longer one is kept — a recogniser often emits the same sentence twice
 * with the second copy cut short. Duplicates are judged inside one caption track, so a translated
 * line in another language is never mistaken for a repeat.
 */
export function dedupeSubtitles(
  doc: EditDocument,
  window = 0.02,
  options: { trackId?: string } = {},
): EditDocument {
  const tracks = doc.tracks.map((track) => {
    if (track.kind !== 'caption') return track
    if (options.trackId !== undefined && track.id !== options.trackId) return track
    const subtitles = track.items
      .filter((item) => item.kind === 'caption')
      .slice()
      .sort((left, right) => left.start - right.start)
    const dropped = new Set<string>()
    for (let index = 0; index < subtitles.length; index += 1) {
      const current = subtitles[index]!
      if (dropped.has(current.id)) continue
      for (let next = index + 1; next < subtitles.length; next += 1) {
        const candidate = subtitles[next]!
        if (candidate.start - current.start > window) break
        if (compactText(candidate.text ?? '') !== compactText(current.text ?? '')) continue
        if (current.duration >= candidate.duration) {
          dropped.add(candidate.id)
        } else {
          dropped.add(current.id)
          break
        }
      }
    }
    if (dropped.size === 0) return track
    return { ...track, items: track.items.filter((item) => !dropped.has(item.id)) }
  })
  return { ...doc, tracks }
}

/** Drop every subtitle in range — the other half of a re-transcription. Titles and 花字 stay. */
export function clearSubtitles(doc: EditDocument, range?: SubtitleRange): EditDocument {
  const tracks = doc.tracks.map((track) => {
    if (track.kind !== 'caption') return track
    if (range?.trackId !== undefined && track.id !== range.trackId) return track
    return {
      ...track,
      items: track.items.filter(
        (item) => item.kind !== 'caption' || !inRange(item, range),
      ),
    }
  })
  return { ...doc, tracks }
}

/** Merge one style into every subtitle in range; `preset` switches the base look as well. */
export function styleSubtitles(
  doc: EditDocument,
  style: TextStyle,
  options: { preset?: TextPreset; range?: SubtitleRange } = {},
): EditDocument {
  return mapSubtitles(doc, options.range, (overlay) => ({
    ...overlay,
    ...(options.preset ? { preset: options.preset } : {}),
    style: { ...overlay.style, ...style },
  }))
}
