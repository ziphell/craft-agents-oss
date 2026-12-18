/**
 * A cut opened on its own — preview first, the editor one button away.
 *
 * The 时间线 view is one door onto a timeline; this is the other, for a timeline opened from a file
 * link or a card's edit button. Opening a file lands on the cut's own page (`index.tlml.html`,
 * sandboxed, runtime plays it with its own controls) — the pencil switches to the full NLE
 * (`EditSurface`) and the eye switches back. A card's edit button opens straight on the editor.
 *
 * Timelines are workspace folders (`timelines/<slug>/index.tlml.html`), and every clip's media is an
 * absolute path, so the only thing the editor needs is the workspace root its exports land under.
 */

import * as React from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Eye, Pencil, X } from 'lucide-react'
import { releaseWindowControlsHidden, requestWindowControlsHidden, usePlatform } from '@craft-agent/ui'
import { EditSurface } from './EditSurface'

const cutTitleOf = (filePath: string): string => {
  const parts = filePath.split(/[\\/]/)
  const base = parts.at(-1) ?? filePath
  return /^index\.tlml\.html$/i.test(base) ? (parts.at(-2) ?? filePath) : base
}

export function TimelinePreviewOverlay({
  isOpen,
  onClose,
  filePath,
  workspaceRoot,
  initialMode = 'preview',
}: {
  isOpen: boolean
  onClose: () => void
  filePath: string
  /** The workspace root a cut's exports resolve against. */
  workspaceRoot?: string
  /** `preview` shows the playable page; `edit` opens the editor directly. */
  initialMode?: 'preview' | 'edit'
}) {
  const { t } = useTranslation()
  const { onGetTimelinePlayerUrl, onSetTrafficLightsVisible } = usePlatform()
  const [mode, setMode] = React.useState<'preview' | 'edit'>(initialMode)
  const [playerUrl, setPlayerUrl] = React.useState<string | null>(null)
  const [resolving, setResolving] = React.useState(false)

  // A different cut (or an edit-button open of the same one) starts on the face it asked for.
  React.useEffect(() => {
    setMode(initialMode)
    setPlayerUrl(null)
  }, [filePath, initialMode])

  // The window's own controls step aside while the overlay is up — the counted request the other
  // fullscreen overlays use, in a layout effect so they are gone in the same commit as the paint.
  const setWindowControls = React.useRef(onSetTrafficLightsVisible)
  React.useEffect(() => {
    setWindowControls.current = onSetTrafficLightsVisible
  }, [onSetTrafficLightsVisible])
  React.useLayoutEffect(() => {
    if (!isOpen) return
    if (requestWindowControlsHidden()) setWindowControls.current?.(false)
    return () => {
      if (releaseWindowControlsHidden()) setWindowControls.current?.(true)
    }
  }, [isOpen])

  // Escape closes the preview (the editor keeps its own Escape shortcuts).
  React.useEffect(() => {
    if (!isOpen || mode !== 'preview') return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, mode, onClose])

  // Resolve the playable page while in preview; a host with no page falls back to the editor.
  React.useEffect(() => {
    if (!isOpen || mode !== 'preview' || playerUrl) return
    if (!onGetTimelinePlayerUrl) {
      setMode('edit')
      return
    }
    let cancelled = false
    setResolving(true)
    onGetTimelinePlayerUrl(filePath)
      .then((url) => {
        if (cancelled) return
        if (url) setPlayerUrl(url)
        else setMode('edit')
      })
      .catch(() => {
        if (!cancelled) setMode('edit')
      })
      .finally(() => {
        if (!cancelled) setResolving(false)
      })
    return () => {
      cancelled = true
    }
  }, [isOpen, mode, filePath, playerUrl, onGetTimelinePlayerUrl])

  if (!isOpen) return null

  return createPortal(
    <div
      className="fixed inset-0 flex flex-col bg-background"
      style={{ zIndex: 'var(--z-fullscreen, 350)' }}
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-border/60 px-3 py-2">
        <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-foreground">
          {cutTitleOf(filePath)}
          <span className="ml-1.5 text-[12px] font-normal text-muted-foreground">index.tlml.html</span>
        </span>
        {mode === 'preview' ? (
          <button
            type="button"
            onClick={() => setMode('edit')}
            title={t('common.edit')}
            aria-label={t('common.edit')}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
          >
            <Pencil className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setMode('preview')}
            title={t('preview.backToPreview')}
            aria-label={t('preview.backToPreview')}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
          >
            <Eye className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      {mode === 'preview' ? (
        <div className="relative min-h-0 flex-1 bg-black">
          {playerUrl ? (
            <iframe
              src={playerUrl}
              title={cutTitleOf(filePath)}
              allow="autoplay"
              /* Same opaque-origin sandbox as the conversation card; the URL carries the token. */
              sandbox="allow-scripts"
              className="absolute inset-0 h-full w-full border-0 bg-black"
            />
          ) : resolving ? (
            <span className="absolute inset-0 grid place-items-center text-[13px] text-muted-foreground">
              {t('common.loading')}
            </span>
          ) : null}
        </div>
      ) : (
        <div className="relative min-h-0 flex-1">
          <EditSurface workspaceRoot={workspaceRoot ?? ''} path={filePath} active />
        </div>
      )}
    </div>,
    document.body,
  )
}
