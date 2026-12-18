/**
 * The workspace's cuts, and which one the 时间线 view is showing.
 *
 * A cut is a bundle at an absolute source path (`<workspace>/timelines/<slug>/index.tlml.html`), so
 * the list is what the timelines folder holds and the selection is one path. Nothing here belongs to a
 * project: like Tweaks, the view is workspace-level, and a conversation with no project can still open it.
 */

import { atom } from 'jotai'

export interface TimelineSummary {
  /** Absolute path to the bundle's `index.tlml.html` source. */
  path: string
  /** The name without the suffix, for a row or a title. */
  name: string
  /** Content length in seconds (0 when empty or the source did not compile). */
  duration?: number
  /** Composition size, read from the compiled source. */
  width?: number
  height?: number
  frameRate?: number
  /** Clips and overlays on the cut. */
  itemCount?: number
  /** Last write of the source file (its mtime), for the list's order and the card's relative time. */
  updatedAt?: number
  /** Custom cover path as the source states it (usually `cover.jpg` in the bundle); absent = first frame. */
  cover?: string
  /** Whether the cut has any visible picture (video clip or visible overlay) — audio-only cuts get no poster. */
  hasPicture?: boolean
}

export const timelinesAtom = atom<TimelineSummary[]>([])

/** The cut in front in the 时间线 view; null shows the empty state. */
export const selectedTimelinePathAtom = atom<string | null>(null)
