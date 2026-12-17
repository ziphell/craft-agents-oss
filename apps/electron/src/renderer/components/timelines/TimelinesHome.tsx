/**
 * 时间线 library — the full-width home grid, shaped like the Pages library on `main`.
 *
 * One card per timeline bundle under `<workspace>/timelines`; opening a card hands the
 * whole panel to the editor (TimelineStudio), with a back arrow in the editor's own bar
 * to return here. The navigator list this view used to have is gone, so the editor gets
 * the full content width instead of a 300px column being taken off the top of it.
 */

import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Clapperboard, Plus, Search, Sparkles } from 'lucide-react'
import { useNavigation } from '@/contexts/NavigationContext'
import { routes } from '@/lib/navigate'
import { mediaUrl } from '@/lib/media-url'
import { cn } from '@/lib/utils'
import { isWebUI } from '@/lib/platform'
import { useTimelines } from '@/hooks/useTimelines'
import { EntityListEmptyScreen } from '@/components/ui/entity-list-empty'
import { clipsOf, itemsOf, nextRevision, setCover } from '@craft-agent/shared/timeline/document'
import { toJianyingDraft } from '@craft-agent/shared/timeline/jianying'
import { toJianyingOtio } from '@craft-agent/shared/timeline/jianying-otio'
import { toFcpxml } from '@craft-agent/shared/timeline/fcpxml'
import {
  readTimelineFileText,
  timelineBundleDir,
  timelineManifestText,
  writeTimelineFileText,
} from '@/components/edit/timeline-file'
import type { TimelineSummary } from '@/atoms/timelines'
import { TimelineTile, type TimelineExportKind } from './TimelineTile'

const COVER_IMAGE = /\.(png|jpe?g|webp|bmp|gif)$/i

type Orientation = 'landscape' | 'portrait' | 'square'

function orientationOf(timeline: TimelineSummary): Orientation | null {
  if (!timeline.width || !timeline.height) return null
  if (timeline.width === timeline.height) return 'square'
  return timeline.width > timeline.height ? 'landscape' : 'portrait'
}

const isAbsolutePath = (path: string): boolean => /^([a-zA-Z]:[\\/]|[\\/])/.test(path)

const absolutePath = (root: string, src: string): string =>
  isAbsolutePath(src) ? src : `${root.replace(/[\\/]+$/, '')}/${src.replace(/^[\\/]+/, '')}`

/** Write a cover change back to the cut's source + `tl.json` mirror, as the editor does on save. */
async function persistTimelineCover(sourcePath: string, cover: string | null): Promise<void> {
  const text = await window.electronAPI.readFile(sourcePath)
  const current = readTimelineFileText(text, sourcePath)
  const next = {
    ...setCover(current, cover),
    revision: nextRevision(current.revision, current.revision),
  }
  await window.electronAPI.writeFile(sourcePath, writeTimelineFileText(next, sourcePath))
  const manifestPath = `${timelineBundleDir(sourcePath)}/tl.json`
  let existing: string | null = null
  try {
    existing = await window.electronAPI.readFile(manifestPath)
  } catch {
    /* no mirror yet */
  }
  await window.electronAPI.writeFile(manifestPath, timelineManifestText(sourcePath, next, existing))
}

export function TimelinesHome({ workspaceRootPath }: { workspaceRootPath: string }) {
  const { t } = useTranslation()
  const { navigate } = useNavigation()
  const { timelines, create, duplicate, remove, refresh, select } = useTimelines(workspaceRootPath)
  const [orientation, setOrientation] = React.useState<Orientation | 'all'>('all')
  const [search, setSearch] = React.useState('')

  const orientationCounts = React.useMemo(() => {
    const counts: Record<Orientation, number> = { landscape: 0, portrait: 0, square: 0 }
    for (const timeline of timelines) {
      const kind = orientationOf(timeline)
      if (kind) counts[kind] += 1
    }
    return counts
  }, [timelines])

  const visible = React.useMemo(() => {
    const needle = search.trim().toLowerCase()
    return timelines.filter((timeline) => {
      if (orientation !== 'all' && orientationOf(timeline) !== orientation) return false
      if (needle && !timeline.name.toLowerCase().includes(needle)) return false
      return true
    })
  }, [timelines, orientation, search])

  const handleCreate = React.useCallback(() => {
    void create().catch(() => toast.error(t('timelines.createFailed')))
  }, [create, t])

  const handleAskAgentToCreate = React.useCallback(() => {
    navigate(routes.action.newSession({ input: t('timelines.askAgentCreatePrompt') }))
  }, [navigate, t])

  const handleAskAgent = React.useCallback(
    (timeline: TimelineSummary) => {
      navigate(
        routes.action.newSession({
          input: t('timelines.askAgentPrompt', { name: timeline.name, path: timeline.path }),
        }),
      )
    },
    [navigate, t],
  )

  const handleDuplicate = React.useCallback(
    (timeline: TimelineSummary) => {
      void duplicate(timeline.path, t('timelines.duplicateName', { name: timeline.name }))
        .then((created) => toast.success(t('timelines.duplicateDone', { name: created.name })))
        .catch(() => toast.error(t('timelines.duplicateFailed')))
    },
    [duplicate, t],
  )

  const handleDelete = React.useCallback(
    (timeline: TimelineSummary) => {
      if (!window.confirm(t('timelines.deleteConfirm', { name: timeline.name }))) return
      void remove(timeline.path).catch(() => toast.error(t('timelines.deleteFailed')))
    },
    [remove, t],
  )

  const handleReplaceCover = React.useCallback(
    (timeline: TimelineSummary) => {
      void (async () => {
        try {
          const chosen = await window.electronAPI.openFileDialog()
          const image = chosen.find((candidate) => COVER_IMAGE.test(candidate))
          if (!image) return
          const imported = await window.electronAPI.importTimelineCover(timeline.path, image)
          if (!imported.ok || !imported.cover) {
            toast.error(imported.message ?? t('timelines.coverFailed'))
            return
          }
          await persistTimelineCover(timeline.path, imported.cover)
          await refresh()
          toast.success(t('timelines.coverUpdated'))
        } catch (error) {
          toast.error(error instanceof Error ? error.message : t('timelines.coverFailed'))
        }
      })()
    },
    [refresh, t],
  )

  const handleRemoveCover = React.useCallback(
    (timeline: TimelineSummary) => {
      if (!timeline.cover) return
      void (async () => {
        try {
          await persistTimelineCover(timeline.path, null)
          await window.electronAPI.removeTimelineCover(timeline.path)
          await refresh()
          toast.success(t('timelines.coverRemoved'))
        } catch (error) {
          toast.error(error instanceof Error ? error.message : t('timelines.coverFailed'))
        }
      })()
    },
    [refresh, t],
  )

  const handleExportJianying = React.useCallback(
    (timeline: TimelineSummary) => {
      void (async () => {
        try {
          const doc = readTimelineFileText(await window.electronAPI.readFile(timeline.path), timeline.path)
          if (clipsOf(doc).length === 0) {
            toast.error(t('edit.projectEmpty'))
            return
          }
          const api = window.electronAPI as unknown as {
            editJianying?: (request: {
              draftName: string
              flavor: 'jianying' | 'capcut'
              content: Record<string, unknown>
              meta: Record<string, unknown>
              media: Array<{ srcPath: string; destName: string }>
              coverPath?: string
            }) => Promise<{ ok: boolean; path?: string; message?: string }>
          }
          if (!api.editJianying) {
            toast.error(t('edit.jianyingUnavailable'))
            return
          }
          const draft = toJianyingDraft(doc, { draftName: doc.name, flavor: 'jianying' })
          const cover = await window.electronAPI.ensureTimelineCover(timeline.path)
          const result = await api.editJianying({
            draftName: doc.name,
            flavor: 'jianying',
            content: draft.content,
            meta: draft.meta,
            media: draft.media.map((file) => ({
              srcPath: absolutePath(workspaceRootPath, file.src),
              destName: file.destName,
            })),
            ...(cover.ok && cover.path ? { coverPath: cover.path } : {}),
          })
          if (!result.ok) {
            toast.error(result.message ?? t('edit.jianyingFailed'))
            return
          }
          toast.success(t('edit.jianyingDone'))
          if (draft.warnings.length > 0) toast.message(draft.warnings.join('；'))
        } catch (error) {
          toast.error(error instanceof Error ? error.message : t('edit.jianyingFailed'))
        }
      })()
    },
    [t, workspaceRootPath],
  )

  const handleExportJianyingOtio = React.useCallback(
    (timeline: TimelineSummary) => {
      void (async () => {
        try {
          const doc = readTimelineFileText(await window.electronAPI.readFile(timeline.path), timeline.path)
          if (clipsOf(doc).length === 0 && itemsOf(doc).length === 0) {
            toast.error(t('edit.projectEmpty'))
            return
          }
          const api = window.electronAPI as unknown as {
            editJianyingOtio?: (request: {
              outPath: string
              content: Record<string, unknown>
              media: Array<{ srcPath: string; zipPath: string }>
            }) => Promise<{ ok: boolean; path?: string; message?: string }>
          }
          if (!api.editJianyingOtio) {
            toast.error(t('edit.jianyingOtioUnavailable'))
            return
          }
          const root = workspaceRootPath.replace(/[\\/]+$/, '')
          const answer = await window.electronAPI.saveFileDialog({
            title: t('edit.jianyingOtio'),
            defaultPath: `${root}/timelines/exports/${doc.name}.otioz`,
            filters: [{ name: 'Jianying OTIO', extensions: ['otioz'] }],
          })
          if (answer.canceled || !answer.filePath) return
          const cover = await window.electronAPI.ensureTimelineCover(timeline.path)
          const pkg = toJianyingOtio(doc, {
            name: doc.name,
            ...(cover.ok && cover.path ? { cover: cover.path } : {}),
          })
          const result = await api.editJianyingOtio({
            outPath: answer.filePath,
            content: pkg.content,
            media: pkg.media.map((file) => ({
              srcPath: absolutePath(workspaceRootPath, file.src),
              zipPath: file.zipPath,
            })),
          })
          if (!result.ok) {
            toast.error(result.message ?? t('edit.jianyingOtioFailed'))
            return
          }
          toast.success(t('edit.jianyingOtioDone'))
          if (pkg.warnings.length > 0) toast.message(pkg.warnings.join('；'))
        } catch (error) {
          toast.error(error instanceof Error ? error.message : t('edit.jianyingOtioFailed'))
        }
      })()
    },
    [t, workspaceRootPath],
  )

  const handleExportFcpxml = React.useCallback(
    (timeline: TimelineSummary) => {
      void (async () => {
        try {
          const doc = readTimelineFileText(await window.electronAPI.readFile(timeline.path), timeline.path)
          if (clipsOf(doc).length === 0) {
            toast.error(t('edit.projectEmpty'))
            return
          }
          const root = workspaceRootPath.replace(/[\\/]+$/, '')
          const content = toFcpxml(doc, { fileFor: (src) => absolutePath(root, src) })
          const fileName = `${doc.name}.fcpxml`
          const target = `${root}/timelines/exports/${fileName}`
          if (isWebUI) {
            await window.electronAPI.writeFile(target, content)
            const link = document.createElement('a')
            link.href = mediaUrl(target)
            link.download = fileName
            document.body.appendChild(link)
            link.click()
            link.remove()
            toast.success(t('edit.projectExported'))
            return
          }
          const answer = await window.electronAPI.saveFileDialog({
            title: t('edit.exportProject'),
            defaultPath: target,
            filters: [{ name: 'FCPXML', extensions: ['fcpxml'] }],
          })
          if (answer.canceled || !answer.filePath) return
          await window.electronAPI.writeFile(answer.filePath, content)
          toast.success(t('edit.projectExported'))
        } catch (error) {
          toast.error(error instanceof Error ? error.message : t('timelines.exportFailed'))
        }
      })()
    },
    [t, workspaceRootPath],
  )

  const handleExport = React.useCallback(
    (timeline: TimelineSummary, kind: TimelineExportKind) => {
      if (kind === 'jianying') handleExportJianying(timeline)
      else if (kind === 'jianying-otio') handleExportJianyingOtio(timeline)
      else handleExportFcpxml(timeline)
    },
    [handleExportJianying, handleExportJianyingOtio, handleExportFcpxml],
  )

  const handleExportCover = React.useCallback(
    (timeline: TimelineSummary) => {
      void (async () => {
        try {
          const result = await window.electronAPI.exportTimelineCover(timeline.path)
          if (result.canceled) return
          if (result.path) toast.success(t('timelines.coverExported'))
          else toast.error(result.message ?? t('timelines.coverExportFailed'))
        } catch (error) {
          toast.error(error instanceof Error ? error.message : t('timelines.coverExportFailed'))
        }
      })()
    },
    [t],
  )

  const chip = (active: boolean) =>
    cn(
      'rounded-full border px-2.5 py-1 text-[11.5px] transition-colors',
      active
        ? 'border-foreground/20 bg-foreground/[0.06] font-medium text-foreground'
        : 'border-transparent text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground',
    )

  const newButton = (
    <button
      type="button"
      onClick={handleCreate}
      className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[8px] bg-background px-3 text-xs font-medium shadow-minimal transition-colors hover:bg-foreground/[0.03]"
    >
      <Plus className="h-3.5 w-3.5" /> {t('timelines.newTimeline')}
    </button>
  )

  if (timelines.length === 0) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex h-12 shrink-0 items-center justify-between gap-2 px-6 @max-[33.5rem]/panel:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[14px] font-semibold text-foreground">{t('sidebar.timelines')}</span>
            <span className="text-[12px] tabular-nums text-muted-foreground">0</span>
          </div>
          {newButton}
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <EntityListEmptyScreen
            icon={<Clapperboard />}
            title={t('timelines.emptyTitle')}
            description={t('timelines.emptyDescription')}
          >
            {newButton}
            <button
              type="button"
              onClick={handleAskAgentToCreate}
              className="inline-flex h-7 items-center gap-1.5 rounded-[8px] px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.04] hover:text-foreground"
            >
              <Sparkles className="h-3.5 w-3.5" /> {t('timelines.askAgent')}
            </button>
          </EntityListEmptyScreen>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 px-6 @max-[33.5rem]/panel:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[14px] font-semibold text-foreground">{t('sidebar.timelines')}</span>
          <span className="text-[12px] tabular-nums text-muted-foreground">{timelines.length}</span>
        </div>
        {newButton}
      </div>
      <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center gap-1.5 px-6 pb-4 pt-4 @max-[33.5rem]/panel:px-4">
        <button
          type="button"
          className={chip(orientation === 'all')}
          onClick={() => setOrientation('all')}
        >
          {t('timelines.filterAll')} <span className="opacity-50">{timelines.length}</span>
        </button>
        {(['landscape', 'portrait', 'square'] as const)
          .filter((kind) => orientationCounts[kind] > 0)
          .map((kind) => (
            <button
              key={kind}
              type="button"
              className={chip(orientation === kind)}
              onClick={() => setOrientation(kind)}
            >
              {t(
                kind === 'landscape'
                  ? 'timelines.filterLandscape'
                  : kind === 'portrait'
                    ? 'timelines.filterPortrait'
                    : 'timelines.filterSquare',
              )}{' '}
              <span className="opacity-50">{orientationCounts[kind]}</span>
            </button>
          ))}
        <label className="relative ml-auto">
          <Search
            className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('timelines.search')}
            className="h-7 w-44 rounded-[7px] border border-border/60 bg-background pl-7 pr-2 text-[12px] text-foreground placeholder:text-muted-foreground/70 focus:border-border focus:outline-none"
          />
        </label>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[1440px] px-6 pb-8 @max-[33.5rem]/panel:px-4 @max-[33.5rem]/panel:pb-6">
          {visible.length === 0 ? (
            <p className="py-12 text-center text-[12.5px] text-muted-foreground">{t('timelines.noMatches')}</p>
          ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3 @max-[33.5rem]/panel:grid-cols-2 @max-[33.5rem]/panel:gap-2.5">
            {visible.map((timeline) => (
              <TimelineTile
                key={timeline.path}
                timeline={timeline}
                onOpen={() => select(timeline.path)}
                onAskAgent={() => handleAskAgent(timeline)}
                onExport={(kind) => handleExport(timeline, kind)}
                onDuplicate={() => handleDuplicate(timeline)}
                onDelete={() => handleDelete(timeline)}
                onReplaceCover={() => handleReplaceCover(timeline)}
                onRemoveCover={() => handleRemoveCover(timeline)}
                onExportCover={() => handleExportCover(timeline)}
              />
            ))}
          </div>
          )}
        </div>
      </div>
    </div>
  )
}
