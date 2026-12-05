/**
 * The workspace's cuts, and which one the 剪辑 view is showing.
 *
 * A cut is a file at an absolute path (`<workspace>/reels/<name>.reel`), so the list is what the
 * reels folder holds and the selection is one path. Nothing here belongs to a project: like Tweaks,
 * the view is workspace-level, and a conversation with no project can still open it.
 */

import { atom } from 'jotai'

export interface ReelSummary {
  /** Absolute path to the `.reel` file. */
  path: string
  /** The name without the suffix, for a row or a title. */
  name: string
}

export const reelsAtom = atom<ReelSummary[]>([])

/** The cut in front in the 剪辑 view; null shows the empty state. */
export const selectedReelPathAtom = atom<string | null>(null)
