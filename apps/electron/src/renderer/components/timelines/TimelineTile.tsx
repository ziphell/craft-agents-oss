/**
 * One timeline in the 时间线 library grid: a card that opens the cut.
 *
 * The shape mirrors the Pages library tile (`main`): a 16:9 poster well, a title, and a
 * metadata row, with the menu on right-click and on the ⋯ button (hover, focus, and always
 * where hover does not exist so touch can reach it).
 *
 * The poster is the cut's custom cover when set, otherwise the first frame with picture
 * (rendered lazily by the host and cached beside the cut). No picture at all keeps the
 * composition-aspect placeholder frame. "Refresh cover" forces the host to draw/read it again.
 */

import * as React from 'react'
import { formatDistanceToNowStrict, type Locale } from 'date-fns'
import { useTranslation } from 'react-i18next'
import {
  Clapperboard,
  Copy,
  Download,
  Film,
  ImageOff,
  ImagePlus,
  MoreHorizontal,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { shortTimeLocale } from '@/utils/session'
import { useInView } from '@/hooks/useInView'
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
import type { TimelineSummary } from '@/atoms/timelines'

export type TimelineExportKind = 'jianying' | 'jianying-otio' | 'fcpxml'

export interface TimelineTileProps {
  timeline: TimelineSummary
  onOpen: () => void
  onAskAgent: () => void
  onExport?: (kind: TimelineExportKind) => void
  onDuplicate: () => void
  onDelete: () => void
  onReplaceCover?: () => void
  onRemoveCover?: () => void
  onExportCover?: () => void
}

/** Covers already fetched, by timeline version (same idea as the Creations poster cache). */
const posterCache = new Map<string, string>()
const POSTER_CACHE_MAX = 120

/** `m:ss` or `h:mm:ss` — the card's duration badge and meta row. */
export function clockOf(seconds: number): string {
  const total = Math.max(0, Math.round(seconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`
}

/** `16:9` / `9:16` / `1:1` when the frame is a clean ratio, otherwise `W×H`. */
export function aspectLabelOf(width: number | undefined, height: number | undefined): string | undefined {
  if (!width || !height) return undefined
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))
  const divisor = gcd(width, height)
  const w = width / divisor
  const h = height / divisor
  return w <= 40 && h <= 40 ? `${w}:${h}` : `${width}×${height}`
}

function relativeTime(at: number): string {
  return formatDistanceToNowStrict(new Date(at), {
    locale: shortTimeLocale as Locale,
    roundingMethod: 'floor',
    addSuffix: true,
  })
}

interface TimelineAction {
  id: string
  icon?: React.ComponentType<{ className?: string }>
  label: string
  onSelect: () => void
  destructive?: boolean
}

/** A transparent icon holding the icon slot, so items without one keep their labels aligned. */
function TransparentIcon() {
  return <Clapperboard aria-hidden className="opacity-0" />
}

function ActionItems({ actions, Item }: { actions: TimelineAction[]; Item: React.ElementType }) {
  return (
    <>
      {actions.map((action) => (
        <Item
          key={action.id}
          variant={action.destructive ? 'destructive' : 'default'}
          onClick={action.onSelect}
        >
          {action.icon ? <action.icon aria-hidden /> : <TransparentIcon />}
          {action.label}
        </Item>
      ))}
    </>
  )
}

export function TimelineTile({
  timeline,
  onOpen,
  onAskAgent,
  onExport,
  onDuplicate,
  onDelete,
  onReplaceCover,
  onRemoveCover,
  onExportCover,
}: TimelineTileProps) {
  const { t } = useTranslation()
  const ratio = aspectLabelOf(timeline.width, timeline.height)
  const hasDuration = typeof timeline.duration === 'number' && timeline.duration > 0
  // Only cuts with actual picture queue a first-frame poster; audio-only or picture-less cuts
  // stay on the placeholder instead of spending a render on a black frame. A cut with its own
  // cover asks for that cover even when it has no picture of its own.
  const hasContent = timeline.hasPicture ?? (hasDuration || (timeline.itemCount ?? 0) > 0)
  const hasCustomCover = Boolean(timeline.cover)
  const wantsPoster = hasCustomCover || hasContent
  const [posterRef, inView] = useInView<HTMLDivElement>({ rootMargin: '200px' })
  const posterKey = `${timeline.path}:${timeline.updatedAt ?? ''}:${timeline.duration ?? ''}:${timeline.itemCount ?? ''}:${timeline.cover ?? ''}`
  /** Poster stored with the key it was fetched for, so a changed cut or cover never shows the old image. */
  const [poster, setPoster] = React.useState<{ key: string; src: string } | null>(() => {
    const cached = wantsPoster ? posterCache.get(posterKey) : null
    return cached ? { key: posterKey, src: cached } : null
  })
  const [posterBroken, setPosterBroken] = React.useState(false)

  React.useEffect(() => {
    setPosterBroken(false)
  }, [posterKey])

  // Covers come from the host as data URLs — the same path for a custom cover and for the rendered
  // first frame. A `mediaUrl` address would need an origin the cover can be fetched from, and the
  // dev window (Vite) has none that serves workspace files.
  React.useEffect(() => {
    if (!wantsPoster) return
    const cached = posterCache.get(posterKey)
    if (cached) {
      setPoster({ key: posterKey, src: cached })
      return
    }
    if (!inView) return
    let cancelled = false
    window.electronAPI
      .getTimelinePoster(timeline.path)
      .then((result) => {
        if (cancelled || !result?.dataUrl) return
        if (posterCache.size >= POSTER_CACHE_MAX) {
          posterCache.delete(posterCache.keys().next().value as string)
        }
        posterCache.set(posterKey, result.dataUrl)
        setPoster({ key: posterKey, src: result.dataUrl })
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [wantsPoster, inView, posterKey, timeline.path])

  const posterSrc = wantsPoster
    ? poster?.key === posterKey
      ? poster.src
      : (posterCache.get(posterKey) ?? null)
    : null

  const refreshCover = React.useCallback(() => {
    void (async () => {
      try {
        // Always ask the host to redo it: a first-frame cover is re-rendered (skipping its cache),
        // a custom cover is re-read from disk. A null answer keeps whatever is on screen.
        const result = await window.electronAPI.getTimelinePoster(timeline.path, true)
        if (!result?.dataUrl) {
          if (!hasContent) {
            posterCache.delete(posterKey)
            setPoster(null)
            setPosterBroken(false)
            toast.success(t('timelines.coverCleared'))
            return
          }
          toast.error(t('timelines.coverRefreshFailed'))
          return
        }
        if (posterCache.size >= POSTER_CACHE_MAX) {
          posterCache.delete(posterCache.keys().next().value as string)
        }
        posterCache.set(posterKey, result.dataUrl)
        setPoster({ key: posterKey, src: result.dataUrl })
        setPosterBroken(false)
        toast.success(t('timelines.coverRefreshed'))
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t('timelines.coverRefreshFailed'))
      }
    })()
  }, [posterKey, t, timeline.path, hasContent])

  const actions: TimelineAction[] = [
    { id: 'open', icon: Clapperboard, label: t('timelines.open'), onSelect: onOpen },
    { id: 'ask', icon: Sparkles, label: t('timelines.askAgent'), onSelect: onAskAgent },
    ...(!timeline.cover
      ? [{ id: 'cover-refresh', icon: RefreshCw, label: t('timelines.refreshCover'), onSelect: refreshCover }]
      : []),
    ...(onReplaceCover
      ? [{ id: 'cover-replace', icon: ImagePlus, label: t('timelines.replaceCover'), onSelect: onReplaceCover }]
      : []),
    ...(timeline.cover && onRemoveCover
      ? [{ id: 'cover-remove', icon: ImageOff, label: t('timelines.removeCover'), onSelect: onRemoveCover }]
      : []),
    ...(timeline.cover && onExportCover
      ? [{ id: 'cover-export', icon: Download, label: t('timelines.exportCover'), onSelect: onExportCover }]
      : []),
    ...(onExport
      ? [
          { id: 'export-jianying', label: t('timelines.exportJianying'), onSelect: () => onExport('jianying') },
          { id: 'export-jianying-otio', label: t('timelines.exportJianyingOtio'), onSelect: () => onExport('jianying-otio') },
          { id: 'export-fcpxml', label: t('timelines.exportFcpxml'), onSelect: () => onExport('fcpxml') },
        ]
      : []),
    { id: 'duplicate', icon: Copy, label: t('timelines.duplicateTimeline'), onSelect: onDuplicate },
    {
      id: 'delete',
      icon: Trash2,
      label: t('timelines.deleteTimeline'),
      onSelect: onDelete,
      destructive: true,
    },
  ]

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className="group relative flex flex-col overflow-hidden rounded-[10px] border border-border/60 bg-card text-left shadow-minimal transition-all duration-150 hover:border-border hover:shadow-thin">
          <button
            type="button"
            onClick={onOpen}
            tabIndex={-1}
            aria-label={timeline.name}
            className="block w-full text-left"
          >
            <div
              ref={posterRef}
              className="relative aspect-video w-full overflow-hidden border-b border-border/50 bg-muted/40"
            >
              {/* Laid out at its own ratio, full width, pinned to the top — the 16:9 well clips the
                  rest. `object-cover` into the box made Chromium resample a 16:9 frame at fractional
                  box dimensions and read as soft; an empty cut keeps the plain muted well. */}
              {posterSrc && !posterBroken ? (
                <img
                  src={posterSrc}
                  alt=""
                  aria-hidden
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  onError={() => setPosterBroken(true)}
                  className="absolute inset-x-0 top-0 h-auto w-full transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                />
              ) : (
                <div className="absolute inset-0 grid place-items-center">
                  <Film className="h-6 w-6 text-muted-foreground/50" aria-hidden />
                </div>
              )}
              <span className="absolute bottom-1.5 left-2 z-20 rounded-[4px] bg-background/85 px-1.5 py-0.5 text-[9.5px] font-medium uppercase tracking-wide text-muted-foreground backdrop-blur">
                {ratio ?? t('timelines.tileKind')}
              </span>
              {hasDuration ? (
                <span className="absolute bottom-1.5 right-2 z-20 rounded-[4px] bg-background/85 px-1.5 py-0.5 text-[9.5px] font-medium tabular-nums text-muted-foreground backdrop-blur">
                  {clockOf(timeline.duration ?? 0)}
                </span>
              ) : null}
            </div>
          </button>

          <div className="flex min-w-0 flex-1 flex-col px-3.5 pb-3 pt-2.5">
            {/* The menu sits beside the title only; the meta line spans the full width underneath,
                so its right edge lines up with the card padding instead of stopping short of the
                hidden menu button. */}
            <div className="flex min-w-0 items-start gap-1.5">
              <button
                type="button"
                onClick={onOpen}
                title={timeline.path}
                className="min-w-0 flex-1 cursor-pointer rounded-[4px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <span className="block truncate text-[12.5px] font-medium leading-snug text-foreground">
                  {timeline.name}
                </span>
              </button>

              <div
                data-touch-reveal="true"
                className="-mr-1 -mt-0.5 shrink-0 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
              >
                <DropdownMenu modal>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={t('timelines.tileActions', { name: timeline.name })}
                      title={t('timelines.tileActions', { name: timeline.name })}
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

            {/* Duration already sits on the cover, so the meta line only carries what it does not:
                how many clips and when the cut last changed. */}
            <button
              type="button"
              onClick={onOpen}
              className="mt-1 flex min-h-[16px] min-w-0 cursor-pointer items-center justify-between gap-2 rounded-[4px] text-left text-[11px] leading-4 text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <span className="truncate">
                {timeline.itemCount !== undefined
                  ? t('timelines.clipCount', { count: timeline.itemCount })
                  : hasDuration
                    ? ''
                    : t('timelines.emptyCut')}
              </span>
              {timeline.updatedAt ? (
                <span className="shrink-0 tabular-nums">{relativeTime(timeline.updatedAt)}</span>
              ) : null}
            </button>
          </div>
        </div>
      </ContextMenuTrigger>
      <StyledContextMenuContent>
        <ActionItems actions={actions} Item={StyledContextMenuItem} />
      </StyledContextMenuContent>
    </ContextMenu>
  )
}
