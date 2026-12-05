/**
 * useReels — the workspace's cuts and the actions the 剪辑 view offers.
 *
 * The folder is `<workspace>/reels`, the same home the agent's `reel_tool` writes to, so the list,
 * a new cut and the agent cannot disagree about where a cut lives. The list is re-read after every
 * mutation; there is no watcher, because a cut is edited in this window or by the agent already in
 * the conversation beside it. A file written elsewhere shows up on the next visit.
 */

import * as React from 'react'
import { useAtom } from 'jotai'
import { emptyDocument, isReelPath, reelNameOf } from '@craft-agent/shared/reel/document'
import { reelsAtom, selectedReelPathAtom, type ReelSummary } from '@/atoms/reels'

/** `<workspace>/reels` — one home for cuts, their frames and their renders. */
export function reelsDirOf(workspaceRoot: string): string {
  return `${workspaceRoot.replace(/[\\/]+$/, '')}/reels`
}

export interface UseReelsResult {
  reels: ReelSummary[]
  selectedPath: string | null
  select: (path: string | null) => void
  refresh: () => Promise<void>
  /** Create `<workspace>/reels/剪辑 N.reel` and put it in front. */
  create: () => Promise<string | null>
  /** Remove a cut and refresh the list. */
  remove: (path: string) => Promise<void>
}

export function useReels(workspaceRootPath: string | null | undefined): UseReelsResult {
  const [reels, setReels] = useAtom(reelsAtom)
  const [selectedPath, setSelectedPath] = useAtom(selectedReelPathAtom)

  const refresh = React.useCallback(async () => {
    if (!workspaceRootPath) {
      setReels([])
      return
    }
    try {
      const listing = await window.electronAPI.listServerDirectory(reelsDirOf(workspaceRootPath), {
        includeFiles: true,
      })
      const cuts = listing.entries
        .filter((entry) => !entry.isDirectory && isReelPath(entry.name))
        .map((entry) => ({ path: entry.path, name: reelNameOf(entry.name) }))
        .sort((a, b) => a.name.localeCompare(b.name))
      setReels(cuts)
      // A selection whose file is gone is not a selection.
      setSelectedPath((previous) =>
        previous && cuts.some((cut) => cut.path === previous) ? previous : null,
      )
    } catch {
      // The folder does not exist until the first cut is made.
      setReels([])
    }
  }, [workspaceRootPath, setReels, setSelectedPath])

  React.useEffect(() => {
    void refresh()
  }, [refresh])

  const create = React.useCallback(async () => {
    if (!workspaceRootPath) return null
    const taken = new Set(reels.map((reel) => reel.name))
    let index = reels.length + 1
    while (taken.has(`剪辑 ${index}`)) index += 1
    const name = `剪辑 ${index}`
    const path = `${reelsDirOf(workspaceRootPath)}/${name}.reel`
    await window.electronAPI.writeFile(path, JSON.stringify(emptyDocument(name), null, 2))
    await refresh()
    setSelectedPath(path)
    return path
  }, [reels, refresh, setSelectedPath, workspaceRootPath])

  const remove = React.useCallback(
    async (path: string) => {
      await window.electronAPI.deleteEdit(path)
      if (selectedPath === path) setSelectedPath(null)
      await refresh()
    },
    [refresh, selectedPath, setSelectedPath],
  )

  return { reels, selectedPath, select: setSelectedPath, refresh, create, remove }
}
