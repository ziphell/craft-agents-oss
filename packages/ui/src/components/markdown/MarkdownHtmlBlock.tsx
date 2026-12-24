/**
 * MarkdownHtmlBlock - Renders ```html-preview code blocks as sandboxed HTML previews.
 *
 * Loads HTML from file(s) (via `src` or `items` field) and renders in a sandboxed iframe.
 * Supports multiple items with a tab bar for switching between them.
 *
 * Expected JSON shapes:
 * Single item:
 * {
 *   "src": "/absolute/path/to/file.html",
 *   "title": "Optional title"
 * }
 *
 * Multiple items:
 * {
 *   "title": "Email Thread",
 *   "items": [
 *     { "src": "/path/to/email1.html", "label": "Original" },
 *     { "src": "/path/to/reply.html", "label": "Reply" }
 *   ]
 * }
 *
 * Flash prevention: All cached items are rendered as hidden iframes (display:none/block).
 * Switching tabs toggles CSS visibility — no re-parse, no flash.
 *
 * Security: the page is loaded at its own address (`craft-local://html-…` on desktop, the hub's
 * `/api/html/…` in a browser tab) when the host has one, and runs with scripts in an opaque origin
 * — no `allow-same-origin`, so nothing it does can reach the app, its storage or its parent. That
 * pair is the one rule: a frame with *both* tokens would be no sandbox at all. A host that serves
 * nothing gets the page as text (`srcDoc`) with a `<base>` pointing at the folder, which is the
 * same document with nowhere of its own to resolve against.
 *
 * A block is mounted only while it is near the viewport (the same 400px margin the timeline card
 * uses), and only the item on screen has a frame: a long conversation keeps a handful of live pages
 * instead of one per block, and switching tabs mounts that tab's frame on demand.
 *
 * The block does not edit. Its pencil opens the overlay on the visual editor, the same
 * way the diagram block's does — and that editor's frame has a different sandbox on
 * purpose, because editing needs a probe script and the preview must not gain scripts.
 *
 * That window is the same one a `.html` file's preview opens, so it carries the same actions:
 * the editor's pencil, and **open in browser** — the way out of a document drawn in a frame that
 * has no address of its own. Which browser that is (the app's own window or the person's) is the
 * host's answer, from their setting; the block only says which item is on screen.
 */

import * as React from 'react'
import { Globe, Maximize2, Pencil } from 'lucide-react'
import { cn } from '../../lib/utils'
import { CodeBlock } from './CodeBlock'
import { describeFileContextMenu, type FileOpenHandler } from './link-target'
import { HTMLPreviewOverlay } from '../overlay/HTMLPreviewOverlay'
import { ItemNavigator } from '../overlay/ItemNavigator'
import { usePlatform } from '../../context/PlatformContext'
import { SERVED_PAGE_SANDBOX, previewFileNameOf } from '@craft-agent/shared/html-preview'
import { useInView } from '../../hooks/useInView'
import { useTranslation } from 'react-i18next'

// ── Types ────────────────────────────────────────────────────────────────────

interface PreviewItem {
  src: string
  label?: string
}

interface HtmlPreviewSpec {
  src?: string
  title?: string
  items?: PreviewItem[]
}

// ── Error boundary ───────────────────────────────────────────────────────────

class HtmlBlockErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false }
  static getDerivedStateFromError() { return { hasError: true } }
  componentDidCatch(error: Error) {
    console.warn('[MarkdownHtmlBlock] Render failed, falling back to CodeBlock:', error)
  }
  render() {
    if (this.state.hasError) return this.props.fallback
    return this.props.children
  }
}

// ── HTML preprocessing ───────────────────────────────────────────────────────

/**
 * Give the drawn page the two things a frame made from text does not have.
 *
 * - `target="_top"` on its base, so a link click reaches the top frame, where Electron's
 *   `will-navigate` handler intercepts it and opens the URL in the browser rather than trapping the
 *   person inside a 400px box.
 * - `href`, when the host can serve the page's folder. A `srcDoc` document's base is the app's own
 *   address, so `pics/a.png` would resolve against the app instead of the file's folder; this is
 *   what makes a relative reference mean what the file says. `null` (a host that serves nothing, or
 *   a path it refused) leaves them resolving against the app, which is the old behaviour.
 *
 * A document that declares a base of its own keeps it: the author said where their references are.
 */
function injectBase(html: string, href: string | null): string {
  if (/<base\s/i.test(html)) return html
  const base = href
    ? `<base href="${href.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" target="_top">`
    : '<base target="_top">'
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/(<head[^>]*>)/i, (_match, head: string) => `${head}${base}`)
  }
  if (/<html[^>]*>/i.test(html)) {
    return html.replace(/(<html[^>]*>)/i, (_match, open: string) => `${open}<head>${base}</head>`)
  }
  return `<head>${base}</head>${html}`
}

// ── Main component ───────────────────────────────────────────────────────────

export interface MarkdownHtmlBlockProps {
  code: string
  className?: string
  onFileClick?: FileOpenHandler
}

export function MarkdownHtmlBlock({ code, className, onFileClick }: MarkdownHtmlBlockProps) {
  const { t } = useTranslation()
  const { onReadFile, onWriteFile, onOpenFileInBrowser, onGetHtmlOrigin } = usePlatform()
  const [viewportRef, inView] = useInView<HTMLDivElement>({ rootMargin: '400px 0px' })

  // Parse the JSON spec — supports single src or items array
  const spec = React.useMemo<HtmlPreviewSpec | null>(() => {
    try {
      const raw = JSON.parse(code)
      if (raw.items && Array.isArray(raw.items) && raw.items.length > 0) {
        return raw as HtmlPreviewSpec
      }
      if (raw.src && typeof raw.src === 'string') {
        return raw as HtmlPreviewSpec
      }
      return null
    } catch {
      return null
    }
  }, [code])

  // Normalize to items array (backward compat)
  const items = React.useMemo<PreviewItem[]>(() => {
    if (!spec) return []
    if (spec.items && spec.items.length > 0) return spec.items
    if (spec.src) return [{ src: spec.src }]
    return []
  }, [spec])

  const [activeIndex, setActiveIndex] = React.useState(0)
  /** Which way the overlay was opened, or that it is closed — one state, so it cannot disagree. */
  const [overlay, setOverlay] = React.useState<'closed' | 'view' | 'edit'>('closed')

  // Content cache: src path → loaded HTML string
  const [contentCache, setContentCache] = React.useState<Record<string, string>>({})
  /**
   * The address each item's folder is served at, which is what its `<base>` points at.
   *
   * Asked once per item: the address is derived from the directory, so the same folder always
   * answers the same string — and `null` (a host that serves nothing, or a path it refused) is an
   * answer too, not a reason to ask again on every render.
   */
  const [bases, setBases] = React.useState<Record<string, string | null>>({})
  /** What has already been asked for, so a re-render cannot ask twice while the answer is in flight. */
  const asked = React.useRef(new Set<string>())
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const activeItem = items[activeIndex]
  const activeHtml = activeItem ? contentCache[activeItem.src] : undefined

  React.useEffect(() => {
    if (!onGetHtmlOrigin) return
    // Every item, not only the one on screen: the others are already mounted as hidden frames
    // (switching tabs must not re-parse), and a base that arrives after the first switch would be
    // a page that draws once without its styles.
    const missing = items
      .map((item) => item.src)
      .filter((src) => src && bases[src] === undefined && !asked.current.has(src))
    for (const src of missing) {
      asked.current.add(src)
      const settle = (origin: string | null) => {
        asked.current.delete(src)
        // Whichever answer arrives first wins; a duplicate ask cannot overwrite it with the other.
        setBases((prev) => (prev[src] === undefined ? { ...prev, [src]: origin } : prev))
      }
      onGetHtmlOrigin(src).then(settle, () => settle(null))
    }
  }, [items, onGetHtmlOrigin, bases])

  // Load active item's content when it changes
  React.useEffect(() => {
    if (!activeItem?.src || !onReadFile) return
    if (contentCache[activeItem.src]) {
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    onReadFile(activeItem.src)
      .then((content) => {
        setContentCache((prev) => ({ ...prev, [activeItem.src]: content }))
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to read HTML file')
      })
      .finally(() => setLoading(false))
  }, [activeItem?.src, onReadFile, contentCache])

  // Preprocess all cached HTML (inject the base: where its references point, and where a link goes)
  const processedCache = React.useMemo(() => {
    const result: Record<string, string> = {}
    for (const [src, html] of Object.entries(contentCache)) {
      const base = bases[src]
      result[src] = injectBase(html, base ? `${base}/` : null)
    }
    return result
  }, [contentCache, bases])

  /**
   * The file's own address, when this host serves its folder.
   *
   * A frame loaded from it *is* the page: its stylesheets, module scripts and `fetch` resolve the
   * way they do in a browser, and a right click inside it maps back to the file. Without one (a
   * host that serves nothing) the block draws the text it read — the base above is that fallback's
   * only help.
   */
  const addressOf = React.useCallback(
    (path: string): string | null => {
      const base = bases[path]
      const name = previewFileNameOf(path)
      return base && name ? `${base}/${encodeURIComponent(name)}` : null
    },
    [bases],
  )

  const hasCachedContent = Object.keys(contentCache).length > 0
  const hasMultiple = items.length > 1

  // Stable onLoadContent callback for the overlay
  const handleLoadContent = React.useCallback(async (src: string) => {
    if (contentCache[src]) return contentCache[src]
    if (!onReadFile) throw new Error('Cannot load content')
    const content = await onReadFile(src)
    setContentCache((prev) => ({ ...prev, [src]: content }))
    return content
  }, [contentCache, onReadFile])

  // Invalid spec → fall back to code block
  if (!spec || items.length === 0) {
    return <CodeBlock code={code} language="json" mode="full" className={className} />
  }

  const fallback = <CodeBlock code={code} language="json" mode="full" className={className} />

  // Editing happens elsewhere, so the pencil is offered only where a write could land:
  // a real path that loaded, on a host with a write action. A host without one would
  // open an editor with nowhere to save, which is worse than not offering it.
  const canEdit = Boolean(activeItem?.src && activeHtml && onWriteFile)

  return (
    <HtmlBlockErrorBoundary fallback={fallback}>
      <div
        ref={viewportRef}
        className={cn('relative group rounded-[8px] overflow-hidden border bg-muted/10', className)}
        onContextMenu={(e) => {
          if (!onFileClick || !activeItem?.src) return
          e.preventDefault()
          onFileClick(activeItem.src, describeFileContextMenu(e))
        }}
      >
        {/* Header */}
        <div className="px-3 py-2 bg-muted/50 border-b flex items-center gap-2">
          <Globe className="w-3.5 h-3.5 text-muted-foreground/50" />
          <span className="text-[12px] text-muted-foreground font-medium flex-1">
            {spec.title || t('preview.htmlPreview')}
          </span>
          <div className="flex items-center gap-1">
            <ItemNavigator items={items} activeIndex={activeIndex} onSelect={setActiveIndex} />

            {/* Editing is not done here: the pencil opens the overlay on the editor, and
                the block stays a picture. A page editor in a message would take the page
                out of the conversation — the same call the diagram block makes. */}
            {canEdit && (
              <button
                onClick={() => setOverlay('edit')}
                className={cn(
                  "p-1 rounded-[6px] transition-all select-none",
                  "bg-background shadow-minimal",
                  "text-muted-foreground/50 hover:text-foreground",
                  "opacity-0 group-hover:opacity-100 focus:opacity-100",
                  "focus:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                )}
                title={t('common.edit')}
                aria-label={t('common.edit')}
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              onClick={() => setOverlay('view')}
              className={cn(
                "p-1 rounded-[6px] transition-all select-none",
                "bg-background shadow-minimal",
                "text-muted-foreground/50 hover:text-foreground",
                "focus:outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:opacity-100",
                hasMultiple ? "opacity-100" : "opacity-0 group-hover:opacity-100"
              )}
              title={t('common.viewFullscreen')}
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Content area: one frame for the item on screen, mounted only near the viewport. The
            400px box is kept whether or not the frame is in, so scrolling does not jump. */}
        <div className="relative h-[400px] overflow-hidden">
          {inView && activeItem && (() => {
            const address = addressOf(activeItem.src)
            const processed = processedCache[activeItem.src]
            if (!address && !processed) return null
            return (
              <iframe
                key={activeItem.src}
                /* An address when the host serves the folder: the page as itself, loaded by the
                   only thing that can name it. `srcDoc` is the fallback for a host that serves
                   nothing — the same document, with a `<base>` pointing at the folder if one exists. */
                {...(address ? { src: address } : { srcDoc: processed })}
                /* Its own scripts and links work, and it cannot reach the app — no
                   `allow-same-origin`, so the frame is an opaque origin. The full-screen reader
                   hands the same page to the editor instead; this card only ever reads it. */
                sandbox={SERVED_PAGE_SANDBOX}
                title={activeItem.label || spec.title || t('preview.htmlPreview')}
                className="h-full w-full border-0 bg-white"
              />
            )
          })()}

          {/* Loading state for uncached active item — the drawn frame needs its text; a served one
              does not, and says so by loading itself. */}
          {!addressOf(activeItem?.src ?? '') && !activeHtml && loading && (
            <div className="py-8 text-center text-muted-foreground text-[13px]">{t('common.loading')}</div>
          )}

          {/* Error state for uncached active item */}
          {!addressOf(activeItem?.src ?? '') && !activeHtml && !loading && error && (
            <div className="py-6 text-center text-destructive/70 text-[13px]">{error}</div>
          )}

          {/* Bottom fade gradient */}
          {hasCachedContent && (
            <div
              className="absolute bottom-0 left-0 right-0 h-8 pointer-events-none"
              style={{
                background: 'linear-gradient(to bottom, transparent, var(--muted))',
              }}
            />
          )}
        </div>
      </div>

      {/* A sibling of the block rather than a child, the way the diagram block opens its
          own overlay: the block's overflow and hover styling then cannot clip or trap it.
          One way in is the editor and one is the same page at window size, which is why
          the mode is part of the state that opened it. The window's own "open in browser"
          is the host's to answer — this block passes on which page is on screen. */}
      <HTMLPreviewOverlay
        isOpen={overlay !== 'closed'}
        onClose={() => setOverlay('closed')}
        items={items}
        contentCache={contentCache}
        onLoadContent={handleLoadContent}
        initialIndex={activeIndex}
        title={spec.title}
        initialMode={overlay === 'edit' ? 'edit' : 'view'}
        onSaved={(src, html) => setContentCache((prev) => ({ ...prev, [src]: html }))}
        onOpenInBrowser={onOpenFileInBrowser}
      />
    </HtmlBlockErrorBoundary>
  )
}

