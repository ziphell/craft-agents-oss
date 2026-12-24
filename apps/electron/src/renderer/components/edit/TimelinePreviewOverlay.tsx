/**
 * A cut opened on its own — preview first, the editor one button away.
 *
 * The 时间线 view is one door onto a timeline; this is the other, for a timeline opened from a file
 * link or a card's edit button. Opening a file lands on the cut's own page (`index.tlml.html`,
 * sandboxed, runtime plays it with its own controls) — the pencil switches to the full NLE
 * (`EditSurface`) and the eye switches back. A card's edit button opens straight on the editor.
 *
 * The window itself is the same standard fullscreen overlay every other preview wears
 * (`PreviewOverlay`): the shared header with the file's own badge, the drag handle, the close
 * button, the escape stack, and the window's own caption buttons put away while it is up. Nothing
 * about the chrome is timeline's own; only what plays inside it is.
 *
 * Timelines are workspace folders (`timelines/<slug>/index.tlml.html`), and every clip's media is an
 * absolute path, so the only thing the editor needs is the workspace root its exports land under.
 */

import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { Clapperboard, Eye, Pencil } from 'lucide-react'
import { PreviewOverlay, usePlatform, focusFrame } from '@craft-agent/ui'
import { EditSurface } from './EditSurface'

const cutTitleOf = (filePath: string): string => {
  const parts = filePath.split(/[\\/]/)
  const base = parts.at(-1) ?? filePath
  return /^index\.tlml\.html$/i.test(base) ? (parts.at(-2) ?? filePath) : base
}

/** The mode switch's box, the same one every preview header gives its own controls. */
const HEADER_BUTTON_CLASS =
  'p-1.5 rounded-[8px] transition-all select-none bg-background shadow-minimal ' +
  'text-muted-foreground hover:text-foreground'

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
  const { onGetTimelinePlayerUrl, onOpenFileInAppBrowser } = usePlatform()
  const [mode, setMode] = React.useState<'preview' | 'edit'>(initialMode)
  const [playerUrl, setPlayerUrl] = React.useState<string | null>(null)
  const [resolving, setResolving] = React.useState(false)

  // A different cut (or an edit-button open of the same one) starts on the face it asked for.
  React.useEffect(() => {
    setMode(initialMode)
    setPlayerUrl(null)
  }, [filePath, initialMode])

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

  const headerActions = (
    <button
      type="button"
      onClick={() => setMode(mode === 'preview' ? 'edit' : 'preview')}
      title={mode === 'preview' ? t('common.edit') : t('preview.backToPreview')}
      aria-label={mode === 'preview' ? t('common.edit') : t('preview.backToPreview')}
      aria-pressed={mode === 'edit'}
      className={HEADER_BUTTON_CLASS}
    >
      {mode === 'preview' ? <Pencil className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
    </button>
  )

  return (
    <PreviewOverlay
      isOpen={isOpen}
      onClose={onClose}
      typeBadge={{ icon: Clapperboard, label: t('preview.timeline'), variant: 'purple' }}
      filePath={filePath}
      subtitle={cutTitleOf(filePath)}
      headerActions={headerActions}
      /* A cut plays on its own origin (`craft-local://timeline-…` or the hub's tokenised page),
         which only the app's browser window can reach — so "Open" opens there, never the system
         browser's `file:` page that would lose the runtime. */
      onOpenInBrowser={onOpenFileInAppBrowser}
    >
      {mode === 'preview' ? (
        <div className="flex-1 flex flex-col px-4 pb-1">
          {/* The player fills the window whatever its shape; the picture inside keeps the cut's
              own aspect ratio and the rest of the page is grey letterbox — the NLE preview's own
              neutral-900 and 8px gap. */}
          <div className="relative flex-1 min-h-[320px] overflow-hidden rounded-[12px] bg-neutral-900 shadow-minimal">
            {playerUrl ? (
              <iframe
                src={playerUrl}
                title={cutTitleOf(filePath)}
                allow="autoplay"
                /* Same opaque-origin sandbox as the conversation card; the URL carries the token. */
                sandbox="allow-scripts"
                onLoad={(event) => focusFrame(event.currentTarget)}
                className="absolute inset-0 h-full w-full border-0 bg-neutral-900"
              />
            ) : resolving ? (
              <span className="absolute inset-0 grid place-items-center text-[13px] text-muted-foreground">
                {t('common.loading')}
              </span>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col px-4 pb-1">
          <div className="relative flex-1 min-h-[420px] overflow-hidden rounded-[12px] border border-border/60 bg-background shadow-minimal">
            <div className="absolute inset-0">
              <EditSurface workspaceRoot={workspaceRoot ?? ''} path={filePath} active />
            </div>
          </div>
        </div>
      )}
    </PreviewOverlay>
  )
}
