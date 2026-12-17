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
}

export const timelinesAtom = atom<TimelineSummary[]>([])

/** The cut in front in the 时间线 view; null shows the empty state. */
export const selectedTimelinePathAtom = atom<string | null>(null)
