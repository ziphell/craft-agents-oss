/**
 * Creations — the works an agent produced, gathered in one place.
 *
 * **What this is not**: a file browser. The app already has a project tree, a session file tree and
 * a browser window; a second directory listing would be a fourth way to look at the same folders.
 * What none of those can answer is the question this screen exists for — *which turn made this, and
 * what else did that turn make* — so every card carries its provenance and links back to the
 * message that produced it.
 *
 * The grid is honest about what it holds: a card is a file, so opening one opens the file in the
 * app's own overlay for its format (markdown, HTML, drawio, the office editors, PDF, images). The
 * library owns no storage, no ids and no lifecycle: a work disappears when its file does.
 *
 * A poster is fetched **when the card is about to be seen**, not with the list: sixty pictures are
 * a few megabytes of base64, and most of them are below the fold.
 */

import * as React from 'react'
import { useAtom, useAtomValue } from 'jotai'
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Braces,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FileType2,
  FileAudio,
  FileVideo,
  Image as ImageIcon,
  FolderOpen,
  MessageSquare,
  MoreHorizontal,
  Presentation,
  Download,
  History,
  RefreshCw,
  Search,
  Workflow,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { useTranslation } from 'react-i18next'
import {
  ContextMenu,
  ContextMenuTrigger,
  StyledContextMenuContent,
  StyledContextMenuItem,
} from '@/components/ui/styled-context-menu'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  StyledDropdownMenuContent,
  StyledDropdownMenuItem,
} from '@/components/ui/styled-dropdown'
import { DropdownMenuProvider } from '@/components/ui/menu-context'
import { useAppShellContext } from '@/context/AppShellContext'
import { useNavigation } from '@/contexts/NavigationContext'
import { routes } from '@/lib/navigate'
import { buildHandoffBrief } from '@/lib/bot-handoff'
import { cn } from '@/lib/utils'
import { projectsAtom } from '@/atoms/projects'
import {
  CREATIONS_UNASSIGNED_PROJECT,
  creationsProjectFilterAtom,
} from '@/atoms/creations'
import {
  ProjectMultiSelectFilter,
  type ProjectFilterOption,
} from '@/components/app-shell/ProjectMultiSelectFilter'
import { useCreations } from '@/hooks/useCreations'
import { useInView } from '@/hooks/useInView'
import type { Creation, CreationFormat } from '@craft-agent/shared/creations/types'
import { exportTargetsFor, type CreationExportTarget } from '@craft-agent/shared/office/creation-export'

/** The badge vocabulary: one icon and one tint per format, so a wall of cards reads by shape. */
const FORMAT_META: Record<CreationFormat, { icon: typeof FileText; tint: string }> = {
  md: { icon: FileText, tint: 'text-sky-600/80 dark:text-sky-400/80' },
  html: { icon: FileCode2, tint: 'text-orange-600/80 dark:text-orange-400/80' },
  drawio: { icon: Workflow, tint: 'text-violet-600/80 dark:text-violet-400/80' },
  xmind: { icon: Workflow, tint: 'text-fuchsia-600/80 dark:text-fuchsia-400/80' },
  docx: { icon: FileText, tint: 'text-blue-700/80 dark:text-blue-400/80' },
  xlsx: { icon: FileSpreadsheet, tint: 'text-emerald-700/80 dark:text-emerald-400/80' },
  pptx: { icon: Presentation, tint: 'text-red-600/80 dark:text-red-400/80' },
  pdf: { icon: FileType2, tint: 'text-rose-600/80 dark:text-rose-400/80' },
  image: { icon: ImageIcon, tint: 'text-amber-600/80 dark:text-amber-400/80' },
  video: { icon: FileVideo, tint: 'text-purple-600/80 dark:text-purple-400/80' },
  audio: { icon: FileAudio, tint: 'text-lime-700/80 dark:text-lime-400/80' },
  csv: { icon: FileSpreadsheet, tint: 'text-teal-700/80 dark:text-teal-400/80' },
  json: { icon: Braces, tint: 'text-yellow-700/80 dark:text-yellow-500/80' },
  text: { icon: FileText, tint: 'text-muted-foreground' },
}

/**
 * The chips, in the order a person looks for them.
 *
 * Two dimensions, and neither is "where the file sits":
 *
 * - **what it is** — documents only. `json`/`csv`/`text` are data files and have no chip, and
 *   images, videos and audio belong to the asset library rather than to Creations.
 * - **which project it was made for** — the fact a person actually looks for. It is not the folder
 *   (`place`), because an agent writes into `sessions/<id>/`: the folder names a project for almost
 *   nothing. `projectSlugs` folds the folder together with the project each origin conversation
 *   belongs to, so this filter is populated for the ordinary case rather than the exceptional one.
 *
 * The second dimension is the board's own control (`ProjectMultiSelectFilter`), not a row of chips:
 * several projects can be on at once, "no project" is a checkbox rather than a chip that pretends
 * to be a sibling of the projects, and the word for it is the one the rest of the app uses.
 */
const FORMAT_ORDER: CreationFormat[] = [
  'md',
  'html',
  'drawio',
  'xmind',
  'docx',
  'xlsx',
  'pptx',
  'pdf',
]

/** A category reads as a word; a document format keeps its extension, which is what people call it. */
const FORMAT_LABEL_KEY: Partial<Record<CreationFormat, string>> = {}

/** Formats the host can draw. The rest keep their badge — no round trip for a picture that cannot exist. */
const POSTER_FORMATS: ReadonlySet<CreationFormat> = new Set([
  'md',
  'html',
  'drawio',
  'xmind',
  'docx',
  'xlsx',
  'pptx',
  'pdf',
  'image',
])

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`
  return `${bytes} B`
}

/**
 * Posters already in hand, by document version.
 *
 * A card is unmounted by every filter change — and by leaving the library — and its poster state goes
 * with it, so coming back asked the host again for pictures that were already here. That is what
 * "switching a chip looks like it regenerates the posters" was: not a capture (the host answers from
 * disk in about a millisecond) but a round trip per visible card, one after another, right when the
 * grid is busy putting itself back together. Kept by `path|mtime|bytes`, so an edited document is a
 * different key and never shows last week's picture; a couple of hundred entries is a few megabytes,
 * which is what the cards are already holding.
 */
const posterCache = new Map<string, string>()
const POSTER_CACHE_LIMIT = 240

function posterKey(creation: Creation): string {
  return `${creation.path}|${creation.mtimeMs}|${creation.bytes}`
}

function rememberPoster(key: string, dataUrl: string): void {
  if (posterCache.size >= POSTER_CACHE_LIMIT) {
    const oldest = posterCache.keys().next()
    if (!oldest.done) posterCache.delete(oldest.value)
  }
  posterCache.set(key, dataUrl)
}

/**
 * The poster for one card, fetched once it is near the viewport.
 *
 * `useInView` is the app's own observer (the cards use it for the same reason): a grid of
 * forty works opens one window and one request per visible row, not forty of both. A picture already
 * fetched for this version of this document is taken from `posterCache` and costs nothing.
 */
function usePoster(
  workspaceId: string | null | undefined,
  creation: Creation,
): { posterUrl: string | null; ref: React.RefObject<HTMLDivElement>; refreshPoster: () => void } {
  const { t } = useTranslation()
  const [ref, inView] = useInView<HTMLDivElement>({ rootMargin: '200px' })
  const [posterUrl, setPosterUrl] = React.useState<string | null>(
    () => posterCache.get(posterKey(creation)) ?? null,
  )

  React.useEffect(() => {
    if (!inView || !workspaceId) return
    if (!POSTER_FORMATS.has(creation.format) || !creation.exists) return
    const key = posterKey(creation)
    const cached = posterCache.get(key)
    if (cached) {
      setPosterUrl(cached)
      return
    }
    let cancelled = false
    window.electronAPI
      .getCreationThumbnail(workspaceId, creation.path)
      .then((result) => {
        if (cancelled || !result?.dataUrl) return
        rememberPoster(key, result.dataUrl)
        setPosterUrl(result.dataUrl)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
    // The version is in the key, so an edit is a different request.
  }, [inView, workspaceId, creation.path, creation.format, creation.exists, creation.mtimeMs, creation.bytes])

  /** Manual refresh: re-capture this work's poster, bypassing the cached picture and failure gate. */
  const refreshPoster = React.useCallback(() => {
    if (!workspaceId || !POSTER_FORMATS.has(creation.format) || !creation.exists) return
    const key = posterKey(creation)
    void window.electronAPI
      .getCreationThumbnail(workspaceId, creation.path, true)
      .then((result) => {
        if (!result?.dataUrl) {
          toast.error(t('creations.posterRefreshFailed'))
          return
        }
        rememberPoster(key, result.dataUrl)
        setPosterUrl(result.dataUrl)
        toast.success(t('creations.posterRefreshed'))
      })
      .catch((error: unknown) => {
        toast.error(error instanceof Error ? error.message : t('creations.posterRefreshFailed'))
      })
  }, [workspaceId, creation.path, creation.format, creation.exists, creation.mtimeMs, creation.bytes, t])

  return { posterUrl, ref, refreshPoster }
}

/** One action in a card's menu — the same object feeds both menus. */
interface CreationAction {
  id: string
  /** Omitted for an action whose meaning is already carried by a sibling row; the row keeps the
   *  icon column with a transparent placeholder. */
  icon?: React.ComponentType<{ className?: string }>
  label: string
  onSelect: () => void
}

/**
 * A transparent icon that keeps the column for a row without one.
 *
 * It has to be a real `<svg>`: the shared alignment rule in `index.css` pads rows whose first child
 * is not an svg, so a `<span>` spacer would be treated as an icon-less row and shifted twice.
 */
function IconPlaceholder() {
  return <svg aria-hidden className="h-3.5 w-3.5 shrink-0" />
}

/**
 * The items, rendered into whichever menu family is asking.
 *
 * `Item` is `StyledContextMenuItem` or `StyledDropdownMenuItem`; both take the same props, which is
 * why the list above can be written once. A third menu in the future is a third `Item`.
 */
function ActionItems({ actions, Item }: { actions: CreationAction[]; Item: React.ElementType }) {
  return (
    <>
      {actions.map((action) => (
        <Item key={action.id} onClick={action.onSelect}>
          {action.icon ? <action.icon aria-hidden /> : <IconPlaceholder />}
          {action.label}
        </Item>
      ))}
    </>
  )
}

/**
 * One work, as the library draws it.
 *
 * Exported because a work looks the same wherever it is listed: the project detail page shows the
 * same card, filtered to its own folder and conversations, rather than a second, simpler row that
 * would drift from this one — the poster, the versions menu and the export targets are all here.
 *
 * **Memoised**, and that is a rule for its callers rather than a detail of this component: the
 * list's answer arrives as fresh objects every time a transcript grows (once a second or two while
 * a turn runs), and `useCreations` keeps the old instance for a work that did not change precisely
 * so this comparison can mean something. A card that re-rendered regardless would rebuild ten menu
 * items and eleven translated labels per push for a picture that is already on screen.
 *
 * The two callbacks take the work they are for, so a caller can pass one function for the whole
 * grid instead of a new closure per card per render — a fresh closure would defeat the memo by
 * itself.
 */
export const CreationCard = React.memo(function CreationCard({
  workspaceId,
  creation,
  onOpen,
  onOpenSource,
  onHandOff,
}: {
  workspaceId: string | null | undefined
  creation: Creation
  onOpen: (creation: Creation) => void
  onOpenSource: (creation: Creation) => void
  /** Offer the work to Craft Bot. Omitted where no assistant can be handed anything. */
  onHandOff?: (creation: Creation) => void
}) {
  const { t } = useTranslation()
  const meta = FORMAT_META[creation.format]
  const Icon = meta.icon
  const origin = creation.last
  const gone = !creation.exists
  // Split "report.final.md" into stem + extension for the title line.
  const dot = creation.title.lastIndexOf('.')
  const stem = dot > 0 ? creation.title.slice(0, dot) : creation.title
  const extension = dot > 0 ? creation.title.slice(dot) : ''
  const projects = useAtomValue(projectsAtom)
  // A work names its projects by slug; the card shows the same name as the filter above it.
  // Falls back to the slug when the project was deleted after the work was made.
  const projectName = React.useMemo(() => {
    const slug = creation.projectSlugs[0]
    if (!slug) return null
    const match = projects.find((item) => item.config.slug === slug)
    return match?.config.name ?? slug
  }, [creation.projectSlugs, projects])
  // Saying "conversation" on a work that has no project repeats the "From …" line below it, so
  // the place is only spelled out when it means something the source line cannot say.
  const placeLabel = creation.place === 'external' ? t('creations.placeOther') : null
  const sourceName = origin?.sessionName || t('creations.untitledSession')
  const { posterUrl, ref, refreshPoster } = usePoster(workspaceId, creation)
  const [menuOpen, setMenuOpen] = React.useState(false)

  const [versionsOpen, setVersionsOpen] = React.useState(false)
  const [versions, setVersions] = React.useState<Array<{ id: string; at: number; bytes: number }>>([])
  const [versionsLoading, setVersionsLoading] = React.useState(false)

  /**
   * What this work looked like before.
   *
   * A version is a **copy**: saving one writes the old bytes beside the file, and nothing here
   * overwrites the current one — a write under an open editor is the one this app refuses to make
   * on a person's behalf.
   */
  const openVersions = React.useCallback(async () => {
    if (!workspaceId || gone) return
    setVersionsOpen(true)
    setVersionsLoading(true)
    setVersions([])
    try {
      setVersions(await window.electronAPI.getCreationVersions(workspaceId, creation.path))
    } catch {
      setVersions([])
    } finally {
      setVersionsLoading(false)
    }
  }, [creation.path, gone, workspaceId])

  const saveVersion = React.useCallback(
    async (id: string) => {
      if (!workspaceId) return
      const result = await window.electronAPI.saveCreationVersion(workspaceId, creation.path, id)
      if (result.canceled) return
      if (result.error) toast.error(result.error)
      else if (result.path) toast.success(t('creations.versionSaved', { path: result.path }))
    },
    [creation.path, t, workspaceId],
  )


  const openInWindow = () => {
    if (!workspaceId) return
    void window.electronAPI.openFileWindow(workspaceId, creation.path).catch((err: unknown) => {
      toast.error(t('common.failed'), { description: err instanceof Error ? err.message : String(err) })
    })
  }

  const copyPath = () => {
    void navigator.clipboard.writeText(creation.path).then(
      () => toast.success(t('common.copied')),
      () => undefined,
    )
  }

  /**
   * Export, where the person says — the dialog belongs to the RPC, so this only reports the
   * outcome. Which targets exist comes from the same table the handler validates against.
   */
  const runExport = (target: CreationExportTarget) => {
    if (!workspaceId) return
    void window.electronAPI
      .exportCreation(workspaceId, creation.path, target)
      .then((result) => {
        if (result.canceled) return
        if (result.error) toast.error(t('common.failed'), { description: result.error })
        else toast.success(t('creations.exported'), { description: result.path })
      })
      .catch((err: unknown) => {
        toast.error(t('common.failed'), { description: err instanceof Error ? err.message : String(err) })
      })
  }

  /**
   * One list of actions, two doors onto it.
   *
   * The card answers a right click with a context menu (what the cards do) and the corner
   * with a "more" menu (what every row in settings does). Both are fed from this array, so an
   * action added once appears in both — the alternative is two lists that drift.
   */
  // Icons mark the kinds of action (open, refresh, jump to source, versions, export, hand off);
  // the other ways to open the same file — its own window, the system app, its folder, its path —
  // share the "open" icon's column with an empty placeholder instead of repeating similar marks.
  const actions: CreationAction[] = [
    { id: 'open', icon: BookOpen, label: t('creations.preview'), onSelect: () => onOpen(creation) },
    { id: 'window', label: t('creations.openInWindow'), onSelect: openInWindow },
    {
      id: 'external',
      label: t('creations.openExternal'),
      onSelect: () => void window.electronAPI.openFile(creation.path),
    },
    {
      id: 'folder',
      icon: FolderOpen,
      label: t('creations.showInFolder'),
      onSelect: () => void window.electronAPI.showInFolder(creation.path),
    },
    { id: 'copy', label: t('creations.copyPath'), onSelect: copyPath },
    ...(POSTER_FORMATS.has(creation.format) && creation.exists
      ? [{ id: 'refresh-poster', icon: RefreshCw, label: t('creations.refreshPoster'), onSelect: refreshPoster }]
      : []),
    // A file found on disk belongs to the folder it sits in; only one with a conversation behind
    // it has somewhere to jump to.
    ...(origin?.sessionId
      ? [{ id: 'source', icon: MessageSquare, label: t('creations.openSource'), onSelect: () => onOpenSource(creation) }]
      : []),
    ...(gone
      ? []
      : [{ id: 'versions', icon: History, label: t('creations.versions'), onSelect: () => void openVersions() }]),
    ...exportTargetsFor(creation.path).map<CreationAction>((target, index) => ({
      id: `export-${target}`,
      // One download mark for the export group; the rest of the targets keep the column empty.
      icon: index === 0 ? Download : undefined,
      label:
        target === 'pdf'
          ? t('creations.exportPdf')
          : target === 'docx'
            ? t('creations.exportDocx')
            : t('creations.exportMd'),
      onSelect: () => runExport(target),
    })),
    ...(onHandOff && !gone
      ? [{ id: 'bot', icon: Bot, label: t('bot.handOff'), onSelect: () => onHandOff(creation) }]
      : []),
  ]

  return (
    <>
    <ContextMenu>
      <ContextMenuTrigger asChild>
    <div
      // The whole card is the way in. The title and menu are still real buttons for keyboard and
      // screen readers, so a click that started on one of them is left to that button.
      onClick={(event) => {
        if ((event.target as HTMLElement).closest('button, [role="button"]')) return
        onOpen(creation)
      }}
      className={cn(
        'group relative flex cursor-pointer flex-col overflow-hidden rounded-[10px] border border-border/60 bg-card text-left shadow-minimal transition-all duration-150',
        'hover:border-border hover:shadow-middle',
        gone && 'opacity-90',
      )}
    >
      {/* The picture is one way in; the title is the other. Two buttons rather than one wrapping
          both, because the menu belongs *beside the title* and a button cannot contain one. The
          picture is not a tab stop: it does exactly what the title already does. */}
      <button
        type="button"
        onClick={() => onOpen(creation)}
        tabIndex={-1}
        aria-label={creation.title}
        className="block w-full cursor-pointer text-left"
      >
        {/* Poster. Laid out at its own ratio, full width, pinned to the top — the 16:9 box clips
            the rest. Not stretched into the box with `object-cover`: that made Chromium sample the
            picture at a size and ratio that belong to the box (both fractional), and the result
            reads as jaggies at 1× DPI. */}
        <div
          ref={ref}
          className="relative aspect-video w-full overflow-hidden border-b border-border/50 bg-muted/40"
        >
          {posterUrl ? (
            <img
              src={posterUrl}
              alt=""
              aria-hidden
              loading="lazy"
              decoding="async"
              draggable={false}
              // A hair of scale on hover is the whole hover cue — enough to signal the card is
              // pressable without dimming the work itself.
              className="absolute inset-x-0 top-0 h-auto w-full origin-top transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center">
              <Icon
                className={cn('h-7 w-7 opacity-40 transition-opacity duration-200 group-hover:opacity-60', meta.tint)}
                aria-hidden
              />
            </div>
          )}
          {!gone && (
            <span className="pointer-events-none absolute bottom-1.5 left-2 rounded-[4px] bg-background/85 px-1.5 py-0.5 text-[9.5px] font-medium uppercase tracking-wide text-muted-foreground backdrop-blur">
              {creation.format}
            </span>
          )}
          {gone && (
            <span className="absolute inset-0 flex items-center justify-center bg-background/70 text-[11px] font-medium text-muted-foreground">
              {t('creations.gone')}
            </span>
          )}
        </div>
      </button>

      <div className="flex min-w-0 flex-1 flex-col px-3.5 pb-3 pt-2.5">
        <div className="flex min-w-0 items-start gap-1">
          <button
            type="button"
            onClick={() => onOpen(creation)}
            title={creation.path}
            className="min-w-0 flex-1 cursor-pointer rounded-[4px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            {/* The extension stays out of the truncating overflow, so a long file name can never
                hide the format. */}
            <span className="flex min-w-0 items-baseline text-[12.5px] font-medium leading-snug text-foreground">
              <span className="truncate">{stem}</span>
              {extension && <span className="shrink-0">{extension}</span>}
            </span>
          </button>

          {/* The menu sits at the title's right edge — on hover, while it is open, and always
              where hover does not exist. */}
          <div
            data-touch-reveal="true"
            className={cn(
              '-mr-1 -mt-0.5 shrink-0 transition-opacity',
              menuOpen ? 'opacity-100' : 'opacity-0 focus-within:opacity-100 group-hover:opacity-100',
            )}
          >
            <DropdownMenu modal onOpenChange={setMenuOpen}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={t('creations.more')}
                  title={t('creations.more')}
                  className="cursor-pointer rounded-[6px] p-1 text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 data-[state=open]:bg-foreground/[0.06]"
                >
                  <MoreHorizontal className="h-3.5 w-3.5" aria-hidden />
                </button>
              </DropdownMenuTrigger>
              <StyledDropdownMenuContent align="end">
                <DropdownMenuProvider>
                  <ActionItems actions={actions} Item={StyledDropdownMenuItem} />
                </DropdownMenuProvider>
              </StyledDropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* One meta line: both halves are context — the conversation it came from on the left, the
            project it belongs to on the right. File size is left off the card: it is the least
            useful fact when scanning works, and squeezing it in would mix two kinds of information. */}
        <div className="mt-1 flex min-h-[16px] min-w-0 items-center justify-between gap-2 text-[11px] leading-4 text-muted-foreground">
          {origin?.sessionId ? (
            <button
              type="button"
              onClick={() => onOpenSource(creation)}
              title={t('creations.openSource')}
              className="flex min-w-0 cursor-pointer items-center rounded-[4px] text-left text-[11px] leading-4 text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <span className="truncate">{t('creations.fromSession', { name: sourceName })}</span>
            </button>
          ) : (
            <span />
          )}
          {(projectName || placeLabel) && (
            <span className="max-w-[45%] shrink-0 truncate">{projectName ?? placeLabel}</span>
          )}
        </div>
      </div>

    </div>
      </ContextMenuTrigger>
      <StyledContextMenuContent>
        <ActionItems actions={actions} Item={StyledContextMenuItem} />
      </StyledContextMenuContent>
    </ContextMenu>
      <Dialog open={versionsOpen} onOpenChange={setVersionsOpen}>
        <DialogContent className="max-w-[460px]">
          <DialogHeader>
            <DialogTitle>{t('creations.versions')}</DialogTitle>
            <DialogDescription className="truncate">{creation.title}</DialogDescription>
          </DialogHeader>
          {versionsLoading ? (
            <p className="py-4 text-[12.5px] text-muted-foreground">{t('common.loading')}</p>
          ) : versions.length === 0 ? (
            <p className="py-4 text-[12.5px] text-muted-foreground">{t('creations.versionsEmpty')}</p>
          ) : (
            <ul className="max-h-[320px] space-y-1 overflow-y-auto py-1">
              {versions.map((version) => (
                <li
                  key={version.id}
                  className="flex items-center justify-between gap-3 rounded-[7px] px-2 py-1.5 hover:bg-muted/50"
                >
                  <span className="min-w-0">
                    <span className="block text-[12.5px]">
                      {new Date(version.at).toLocaleString(undefined, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </span>
                    <span className="block text-[11px] text-muted-foreground">
                      {formatBytes(version.bytes)}
                    </span>
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => void saveVersion(version.id)}>
                    {t('creations.saveVersion')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
})

export function CreationsHome() {
  const { t } = useTranslation()
  const { activeWorkspaceId, onOpenFile, onHandOffToBot } = useAppShellContext()
  const { navigate } = useNavigation()
  const { snapshot, loading, error, refresh } = useCreations(activeWorkspaceId)

  const [formatFilter, setFormatFilter] = React.useState<CreationFormat | 'all'>('all')
  const [projectFilter, setProjectFilter] = useAtom(creationsProjectFilterAtom)
  const [search, setSearch] = React.useState('')

  const projects = useAtomValue(projectsAtom)

  /**
   * How long the first screen took — mount → a painted frame with works in it.
   *
   * Written to the main log because the answer to "opening the library feels slow" is a number
   * nobody can read off the screen: it is this one when it is large and the poster queue when this
   * one is small. It fires once per mount, and a mount with no works yet (a first scan) reports
   * when they arrive.
   */
  const mountedAt = React.useRef(performance.now())
  const reported = React.useRef(false)
  React.useEffect(() => {
    if (reported.current || !snapshot) return
    reported.current = true
    const frame = requestAnimationFrame(() => {
      const ms = performance.now() - mountedAt.current
      void window.electronAPI.debugLog(
        `[creations] first screen ${ms.toFixed(0)} ms · ${snapshot.creations.length} works`,
      )
    })
    return () => cancelAnimationFrame(frame)
  }, [snapshot])
  // Stable across renders: every memo below is keyed on it, and a fresh `[]` each time would
  // recompute all of them on every keystroke in the search box.
  const all = React.useMemo(() => snapshot?.creations ?? [], [snapshot])

  const counts = React.useMemo(() => {
    const map = new Map<CreationFormat, number>()
    for (const creation of all) map.set(creation.format, (map.get(creation.format) ?? 0) + 1)
    return map
  }, [all])

  /**
   * The projects worth offering: those that actually hold works, in the workspace's own order.
   *
   * A project with nothing in it would be a dead end — pick it and the grid empties — so it is left
   * out rather than listed. Selected ones stay whatever happens, so a filter can always be undone
   * from the control itself.
   */
  const projectOptions = React.useMemo<ProjectFilterOption[]>(() => {
    const holders = new Set<string>()
    for (const creation of all) {
      for (const slug of creation.projectSlugs) holders.add(slug)
    }
    return projects
      .filter(
        (project) =>
          holders.has(project.config.slug) || projectFilter.includes(project.config.id)
      )
      .map((project) => ({
        id: project.config.id,
        name: project.config.name,
        color: project.config.color,
      }))
  }, [all, projects, projectFilter])

  // The filter speaks project **ids** (what the board selects); a work knows its projects by
  // **slug** (what a folder and a route are called). This is the one place the two meet.
  const selectedProjectSlugs = React.useMemo(
    () =>
      new Set(
        projects
          .filter((project) => projectFilter.includes(project.config.id))
          .map((project) => project.config.slug)
      ),
    [projects, projectFilter]
  )
  const wantsUnassigned = projectFilter.includes(CREATIONS_UNASSIGNED_PROJECT)

  // A selection made in one workspace means nothing in another, and a deleted project leaves an id
  // that would filter the grid down to nothing. Same pruning the board does, for the same
  // two reasons.
  const previousWorkspaceRef = React.useRef<string | null | undefined>(undefined)
  React.useEffect(() => {
    if (previousWorkspaceRef.current !== activeWorkspaceId) {
      previousWorkspaceRef.current = activeWorkspaceId
      setProjectFilter((previous) => (previous.length > 0 ? [] : previous))
      return
    }
    setProjectFilter((previous) => {
      if (previous.length === 0) return previous
      const live = previous.filter(
        (id) => id === CREATIONS_UNASSIGNED_PROJECT || projects.some((p) => p.config.id === id)
      )
      return live.length === previous.length ? previous : live
    })
  }, [activeWorkspaceId, projects, setProjectFilter])

  const visible = React.useMemo(() => {
    const needle = search.trim().toLowerCase()
    return all.filter((creation) => {
      if (formatFilter !== 'all' && creation.format !== formatFilter) return false
      if (projectFilter.length > 0) {
        const belongs = creation.projectSlugs.some((slug) => selectedProjectSlugs.has(slug))
        const inNoProject = creation.projectSlugs.length === 0
        if (!belongs && !(inNoProject && wantsUnassigned)) return false
      }
      if (needle && !creation.path.toLowerCase().includes(needle)) return false
      return true
    })
  }, [all, formatFilter, projectFilter, selectedProjectSlugs, wantsUnassigned, search])

  const sessionCount = React.useMemo(
    () =>
      new Set(
        all.flatMap((creation) => creation.origins.map((origin) => origin.sessionId)).filter(Boolean),
      ).size,
    [all],
  )

  /**
   * One function per action for the whole grid, not one closure per card per render.
   *
   * `CreationCard` is memoised on its props, and a new closure is a changed prop — the card would
   * re-render on every push even though the work it draws did not change. So the card receives the
   * work and these stay identical for as long as the grid is mounted.
   */
  const openCreation = React.useCallback(
    (creation: Creation) => onOpenFile(creation.path),
    [onOpenFile],
  )
  const openSource = React.useCallback(
    (creation: Creation) => navigate(routes.view.allSessions(creation.last.sessionId)),
    [navigate],
  )

  /**
   * Offer the work to Craft Bot — the path, its title and the conversation that wrote it.
   *
   * The person is looking at the thing they want help with; making them describe it in another
   * panel is the step this removes. Nothing is sent: the brief lands in the Bot's composer.
   */
  const handOffToBot = React.useCallback(
    (creation: Creation) => {
      void onHandOffToBot?.(buildHandoffBrief({
        kind: 'file',
        path: creation.path,
        title: creation.title,
        format: creation.format,
        sessionId: creation.last?.sessionId,
        sessionName: creation.last?.sessionName,
      }))
    },
    [onHandOffToBot],
  )

  const chip = (active: boolean) =>
    cn(
      'rounded-full border px-2.5 py-1 text-[11.5px] transition-colors',
      active
        ? 'border-foreground/20 bg-foreground/[0.06] font-medium text-foreground'
        : 'border-transparent text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground',
    )

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 px-6 @max-[33.5rem]/panel:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-[14px] font-semibold text-foreground">{t('creations.title')}</h1>
          <span className="truncate text-[12px] text-muted-foreground">
            {t('creations.subtitle', { works: all.length, sessions: sessionCount })}
          </span>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          title={t('creations.refresh')}
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[8px] px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.04] hover:text-foreground"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} aria-hidden />
          {t('creations.refresh')}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 px-6 pb-4 pt-3">
        <button type="button" className={chip(formatFilter === 'all')} onClick={() => setFormatFilter('all')}>
          {t('creations.allFormats')}
        </button>
        {FORMAT_ORDER.filter((format) => counts.has(format)).map((format) => (
          <button
            key={format}
            type="button"
            className={chip(formatFilter === format)}
            onClick={() => setFormatFilter(format)}
          >
            {FORMAT_LABEL_KEY[format] ? t(FORMAT_LABEL_KEY[format]!) : format}{' '}
            <span className="opacity-50">{counts.get(format) ?? 0}</span>
          </button>
        ))}

        <span className="mx-1 h-3.5 w-px bg-border" aria-hidden />

        <ProjectMultiSelectFilter
          projects={projectOptions}
          value={projectFilter}
          onChange={setProjectFilter}
          unassignedId={CREATIONS_UNASSIGNED_PROJECT}
        />

        <label className="relative ml-auto">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('creations.search')}
            className="h-7 w-44 rounded-[7px] border border-border/60 bg-background pl-7 pr-2 text-[12px] text-foreground placeholder:text-muted-foreground/70 focus:border-border focus:outline-none"
          />
        </label>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-8">
        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-[8px] border border-destructive/30 bg-destructive/5 p-3 text-[12px] text-destructive">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>{error}</span>
          </div>
        )}

        {!loading && visible.length === 0 ? (
          <div className="mx-auto mt-16 max-w-md text-center">
            <p className="text-[13px] font-medium text-foreground">{t('creations.emptyTitle')}</p>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">{t('creations.emptyBody')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3">
            {visible.map((creation) => (
              <CreationCard
                key={creation.id}
                workspaceId={activeWorkspaceId}
                creation={creation}
                onOpen={openCreation}
                onOpenSource={openSource}
                onHandOff={onHandOffToBot ? handOffToBot : undefined}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
