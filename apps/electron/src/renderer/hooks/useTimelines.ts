/**
 * useTimelines — the workspace's timelines and the actions the 时间线 view offers.
 *
 * The folder is `<workspace>/timelines`, the same home the agent's `timeline_tool` writes to, so the list,
 * a new timeline and the agent cannot disagree about where a timeline lives. A timeline is a bundle
 * (`timelines/<slug>/index.tlml.html`). The list is re-read after every mutation; there is no watcher,
 * because a timeline is edited in this window or by the agent already in the conversation beside it.
 * A file written elsewhere shows up on the next visit.
 */

import * as React from 'react'
import { useAtom } from 'jotai'
import { emptyDocument } from '@craft-agent/shared/timeline/document'
import { printTimelineSource, RUNTIME_FILENAME } from '@craft-agent/shared/timeline/source'
import timelineRuntimeSource from '@craft-agent/shared/timeline/runtime/timeline-runtime.js?raw'
import { timelinesAtom, selectedTimelinePathAtom, type TimelineSummary } from '@/atoms/timelines'

/** `<workspace>/timelines` — one home for timelines, their frames and their renders. */
export function timelinesDirOf(workspaceRoot: string): string {
  return `${workspaceRoot.replace(/[\\/]+$/, '')}/timelines`
}

const joinPath = (dir: string, name: string): string => `${dir.replace(/[\\/]+$/, '')}/${name}`

const SOURCE_NAME = 'index.tlml.html'
const SKIP_DIRS = new Set(['frames', 'exports', '.build'])

export interface UseTimelinesResult {
  timelines: TimelineSummary[]
  selectedPath: string | null
  select: (path: string | null) => void
  refresh: () => Promise<void>
  /** Create `<workspace>/timelines/<slug>/index.tlml.html` and put it in front. */
  create: () => Promise<string | null>
  /** Copy a timeline bundle beside the original and put the copy in front. */
  duplicate: (path: string, title: string) => Promise<string>
  /** Remove a timeline and refresh the list. */
  remove: (path: string) => Promise<void>
}

export function useTimelines(workspaceRootPath: string | null | undefined): UseTimelinesResult {
  const [timelines, setTimelines] = useAtom(timelinesAtom)
  const [selectedPath, setSelectedPath] = useAtom(selectedTimelinePathAtom)

  const refresh = React.useCallback(async () => {
    if (!workspaceRootPath) {
      setTimelines([])
      return
    }
    try {
      const root = timelinesDirOf(workspaceRootPath)
      const listing = await window.electronAPI.listServerDirectory(root, { includeFiles: true })
      const found: TimelineSummary[] = []
      for (const entry of listing.entries) {
        if (entry.isDirectory) {
          if (SKIP_DIRS.has(entry.name)) continue
          try {
            const inside = await window.electronAPI.listServerDirectory(entry.path, { includeFiles: true })
            if (!inside.entries.some((child) => !child.isDirectory && child.name === SOURCE_NAME)) continue
            const sourcePath = joinPath(entry.path, SOURCE_NAME)
            let name = entry.name
            // The source's <title> is the name the editor writes; the manifest is only a mirror.
            try {
              const source = await window.electronAPI.readFile(sourcePath)
              const title = /<title>([\s\S]*?)<\/title>/i.exec(source)?.[1]?.trim()
              if (title) name = title
            } catch {
              /* unreadable source — fall through to the manifest */
            }
            try {
              if (name === entry.name) {
                const manifestText = await window.electronAPI.readFile(joinPath(entry.path, 'tl.json'))
                const manifest = JSON.parse(manifestText) as { title?: string }
                if (manifest.title) name = manifest.title
              }
            } catch {
              /* no manifest — use the directory name */
            }
            found.push({ path: sourcePath, name })
          } catch {
            /* unreadable folder — not a timeline */
          }
        }
      }
      const timelines = found.sort((a, b) => a.name.localeCompare(b.name))
      setTimelines(timelines)
      // A selection whose file is gone is not a selection.
      setSelectedPath((previous) =>
        previous && timelines.some((timeline) => timeline.path === previous) ? previous : null,
      )
    } catch {
      // The folder does not exist until the first timeline is made.
      setTimelines([])
    }
  }, [workspaceRootPath, setTimelines, setSelectedPath])

  React.useEffect(() => {
    void refresh()
  }, [refresh])

  const create = React.useCallback(async () => {
    if (!workspaceRootPath) return null
    const takenNames = new Set(timelines.map((timeline) => timeline.name))
    const takenPaths = new Set(timelines.map((timeline) => timeline.path))
    const root = timelinesDirOf(workspaceRootPath)
    let index = timelines.length + 1
    while (takenNames.has(`时间线 ${index}`) || takenPaths.has(joinPath(joinPath(root, `timeline-${index}`), SOURCE_NAME))) {
      index += 1
    }
    const name = `时间线 ${index}`
    const slug = `timeline-${index}`
    const dir = joinPath(root, slug)
    const sourcePath = joinPath(dir, SOURCE_NAME)
    const doc = emptyDocument(name)
    const now = Date.now()
    const manifest = {
      format: 'tl.project@1',
      id: `tl_${Math.random().toString(16).slice(2, 10)}`,
      slug,
      title: name,
      createdAt: now,
      updatedAt: now,
      revision: 0,
    }
    await window.electronAPI.writeFile(sourcePath, printTimelineSource(doc))
    await window.electronAPI.writeFile(joinPath(dir, RUNTIME_FILENAME), timelineRuntimeSource)
    await window.electronAPI.writeFile(joinPath(dir, 'tl.json'), `${JSON.stringify(manifest, null, 2)}\n`)
    await refresh()
    setSelectedPath(sourcePath)
    return sourcePath
  }, [timelines, refresh, setSelectedPath, workspaceRootPath])

  const duplicate = React.useCallback(
    async (path: string, title: string) => {
      const created = await window.electronAPI.duplicateTimeline(path, title)
      await refresh()
      setSelectedPath(created.path)
      return created.path
    },
    [refresh, setSelectedPath],
  )

  const remove = React.useCallback(
    async (path: string) => {
      await window.electronAPI.deleteEdit(path)
      if (selectedPath === path) setSelectedPath(null)
      await refresh()
    },
    [refresh, selectedPath, setSelectedPath],
  )

  return { timelines, selectedPath, select: setSelectedPath, refresh, create, duplicate, remove }
}
