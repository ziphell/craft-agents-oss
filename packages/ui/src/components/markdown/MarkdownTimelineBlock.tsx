/**
 * MarkdownTimelineBlock - Renders ```timeline-preview code blocks as the cut's own page.
 *
 * Expected JSON shape:
 * {
 *   "src": "/absolute/path/timelines/<slug>/index.tlml.html",
 *   "title": "Optional title"
 * }
 * (the `items` array works the same as the sibling preview blocks)
 *
 * The preview is the timeline's HTML: near the viewport the block mounts `index.tlml.html` in a
 * frame, and that page's `timeline-runtime.js` compiles the source, draws the frame and plays it
 * with its own controls. Nothing is fetched for a custom cover or facts — the title is the spec's
 * title or the item's label / the bundle's folder name. Leaving the viewport unmounts the frame,
 * so a long transcript keeps only what is on screen alive.
 *
 * The header's edit button opens the cut in the timeline editor (`TimelinePreviewOverlay`), and its
 * maximize button opens the same overlay on the playable page: the link interceptor already routes
 * `index.tlml.html` to the overlay, so the block only has to ask for it through the same
 * `onFileClick` a file link uses. Both buttons are always visible — a touch screen has no hover to
 * reveal them.
 *
 * The runtime page runs in an opaque-origin frame (`allow-scripts` only): a timeline bundle is a
 * workspace document that executes its own HTML and `templates/<id>/component.js`, so it is
 * isolated from the app like any served HTML page, and its subresource requests carry the scoped
 * `?preview=` token the host put in the player URL instead of the session cookie.
 */

import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { Clapperboard, Maximize2, Pencil } from 'lucide-react'
import { cn } from '../../lib/utils'
import { CodeBlock } from './CodeBlock'
import { describeFileContextMenu, describeFileLinkClick, resolveMarkdownLinkTarget, type FileOpenHandler } from './link-target'
import { ItemNavigator } from '../overlay/ItemNavigator'
import { parseMarkdownPreviewSpec, normalizePreviewItems } from './markdown-preview-helpers'
import { usePlatform } from '../../context/PlatformContext'
import { useInView } from '../../hooks/useInView'
import { useTimelineFrameSize } from '../../hooks/useTimelineFrameSize'

// ── Error boundary ───────────────────────────────────────────────────────────

class TimelineBlockErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false }
  static getDerivedStateFromError() { return { hasError: true } }
  componentDidCatch(error: Error) {
    console.warn('[MarkdownTimelineBlock] Render failed, falling back to CodeBlock:', error)
  }
  render() {
    if (this.state.hasError) return this.props.fallback
    return this.props.children
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

/** A `file:` URL names a path; the host's callbacks take paths, the same spelling a file link uses. */
function itemSource(src: string): string {
  if (!/^file:/i.test(src)) return src
  const target = resolveMarkdownLinkTarget(src)
  return target.kind === 'file' ? target.path : src
}

/** `…/timelines/<slug>/index.tlml.html` → `<slug>`; anything else → its file name without suffix. */
function nameFromPath(path: string): string {
  const parts = path.split(/[\\/]/)
  const base = parts.at(-1) ?? path
  if (/^index\.tlml\.html$/i.test(base)) return parts.at(-2) ?? base
  return base.replace(/\.[^./\\]*$/, '')
}

/** The tallest the card's picture may grow — the same ceiling the media block uses. */
const FRAME_MAX_HEIGHT = 420

/** Header corner buttons: the same soft chip the other preview blocks carry. */
const HEADER_BUTTON_CLASS = cn(
  'p-1 rounded-[6px] transition-colors select-none',
  'bg-background shadow-minimal',
  'text-muted-foreground/60 hover:text-foreground',
  'focus:outline-none focus-visible:ring-1 focus-visible:ring-ring',
)

// ── Main component ───────────────────────────────────────────────────────────

export interface MarkdownTimelineBlockProps {
  code: string
  className?: string
  onFileClick?: FileOpenHandler
}

export function MarkdownTimelineBlock({ code, className, onFileClick }: MarkdownTimelineBlockProps) {
  const { t } = useTranslation()
  const { onGetTimelinePlayerUrl } = usePlatform()
  const [viewportRef, inView] = useInView<HTMLDivElement>({ rootMargin: '400px 0px' })

  const spec = React.useMemo(() => parseMarkdownPreviewSpec(code), [code])
  const items = React.useMemo(
    () => normalizePreviewItems(spec).map((item) => ({ ...item, src: itemSource(item.src) })),
    [spec],
  )

  const [activeIndex, setActiveIndex] = React.useState(0)
  // A streamed fence can be rewritten with fewer items; the index follows the list down.
  const safeIndex = items.length > 0 ? Math.min(activeIndex, items.length - 1) : 0
  React.useEffect(() => {
    if (activeIndex > items.length - 1) setActiveIndex(0)
  }, [activeIndex, items.length])
  const activeItem = items[safeIndex]
  const activeSrc = activeItem?.src

  /**
   * The playable page per item: `undefined` = not asked yet, `null` = this host has none.
   * Cached per path so switching items does not ask twice.
   */
  const [urls, setUrls] = React.useState<Record<string, string | null>>({})
  const askedRef = React.useRef(new Set<string>())
  React.useEffect(() => {
    if (!inView || !activeSrc || !onGetTimelinePlayerUrl) return
    if (activeSrc in urls || askedRef.current.has(activeSrc)) return
    askedRef.current.add(activeSrc)
    let cancelled = false
    onGetTimelinePlayerUrl(activeSrc)
      .then((url) => {
        if (!cancelled) setUrls((prev) => ({ ...prev, [activeSrc]: url ?? null }))
      })
      .catch(() => {
        if (!cancelled) setUrls((prev) => ({ ...prev, [activeSrc]: null }))
      })
      .finally(() => {
        if (cancelled) askedRef.current.delete(activeSrc)
      })
    return () => {
      cancelled = true
    }
  }, [inView, activeSrc, onGetTimelinePlayerUrl, urls])

  const fallback = <CodeBlock code={code} language="json" mode="full" className={className} />

  // The page reports its own frame size; until then the card holds the common 16:9.
  const iframeRef = React.useRef<HTMLIFrameElement>(null)
  const frameSize = useTimelineFrameSize(iframeRef, activeSrc ?? null)

  if (!spec || items.length === 0 || !activeItem || !activeSrc) {
    return fallback
  }

  const title = activeItem.label || spec.title || nameFromPath(activeSrc)
  const urlKnown = activeSrc in urls
  const playerUrl = urls[activeSrc] ?? null
  const frameWidth = frameSize?.width ?? 16
  const frameHeight = frameSize?.height ?? 9
  const frameRatio = frameWidth / frameHeight
  // Same ceiling as the media block: a portrait cut stays a tall box instead of filling the column.
  const frameStyle: React.CSSProperties = {
    aspectRatio: `${frameWidth} / ${frameHeight}`,
    width: `min(100%, ${Math.round(FRAME_MAX_HEIGHT * frameRatio)}px)`,
  }

  const open = (event: React.MouseEvent) => {
    if (!onFileClick) return
    // Straight to the editor: the card's own face already is the preview.
    onFileClick(activeSrc, { ...describeFileLinkClick(event), edit: true })
  }

  const viewFullscreen = (event: React.MouseEvent) => {
    if (!onFileClick) return
    // No `edit`: the overlay opens on its playable page, the same page the card shows.
    onFileClick(activeSrc, describeFileLinkClick(event))
  }

  return (
    <TimelineBlockErrorBoundary fallback={fallback}>
      <div
        ref={viewportRef}
        className={cn('relative group rounded-[8px] overflow-hidden border bg-muted/10', className)}
        onContextMenu={(e) => {
          if (!onFileClick) return
          e.preventDefault()
          onFileClick(activeSrc, describeFileContextMenu(e))
        }}
      >
        {/* Header */}
        <div className="px-3 py-2 bg-muted/50 border-b flex items-center gap-2">
          <Clapperboard className="w-3.5 h-3.5 text-muted-foreground/50" />
          <span className="text-[12px] text-muted-foreground font-medium flex-1 truncate">
            {title}
          </span>
          <div className="flex items-center gap-1">
            <ItemNavigator items={items} activeIndex={safeIndex} onSelect={setActiveIndex} />
            {onFileClick && (
              <>
                <button
                  type="button"
                  onClick={open}
                  title={t('preview.timelineOpenHint')}
                  aria-label={t('preview.timelineOpenHint')}
                  className={HEADER_BUTTON_CLASS}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={viewFullscreen}
                  title={t('common.viewFullscreen')}
                  aria-label={t('common.viewFullscreen')}
                  className={HEADER_BUTTON_CLASS}
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* The cut's own page — runtime draws and plays; the edit button opens the NLE. The box
            takes the cut's own aspect ratio once its player reports it, so a portrait cut is not
            letterboxed inside a forced 16:9 card. */}
        <div className="relative flex w-full justify-center overflow-hidden bg-muted/40">
          <div
            className={cn(
              'relative overflow-hidden',
              inView && playerUrl ? 'bg-neutral-900' : 'bg-muted/40',
            )}
            style={frameStyle}
          >
            {inView && playerUrl ? (
              <iframe
                ref={iframeRef}
                src={playerUrl}
                title={title}
                allow="autoplay"
                /* Opaque origin, scripts only: the frame is a workspace document (its HTML and
                   `templates/<id>/component.js` execute code), so it must not reach the app. Every
                   request it makes to the hub carries the scoped `?preview=` token in its URL. */
                sandbox="allow-scripts"
                className="absolute inset-0 h-full w-full border-0"
              />
            ) : inView && !urlKnown ? (
              <span className="absolute inset-0 grid place-items-center text-muted-foreground/50">
                <Clapperboard className="w-6 h-6" aria-hidden />
              </span>
            ) : onFileClick ? (
              <button
                type="button"
                onClick={open}
                title={t('preview.timelineOpenHint')}
                aria-label={t('preview.timelineOpenHint')}
                className="absolute inset-0 grid place-items-center text-muted-foreground hover:text-foreground"
              >
                <span className="flex flex-col items-center gap-1.5">
                  <Clapperboard className="w-6 h-6" aria-hidden />
                  <span className="max-w-[80%] truncate text-[12px]">{title}</span>
                </span>
              </button>
            ) : (
              <span className="absolute inset-0 grid place-items-center text-muted-foreground/50">
                <Clapperboard className="w-6 h-6" aria-hidden />
              </span>
            )}
          </div>
        </div>
      </div>
    </TimelineBlockErrorBoundary>
  )
}
