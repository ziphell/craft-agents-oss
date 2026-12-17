/**
 * A cut opened on its own — the timeline, full screen.
 *
 * The 时间线 view is one door onto a timeline; this is the other, for a timeline opened from a file link.
 * Timelines are workspace folders (`timelines/<slug>/index.tlml.html`), and every clip's media is an
 * absolute path, so the only thing this component needs is the workspace root its exports land under.
 */

import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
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
}: {
  isOpen: boolean
  onClose: () => void
  filePath: string
  /** The workspace root a cut's exports resolve against. */
  workspaceRoot?: string
}) {
  const { t } = useTranslation()

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-background">
      <div className="flex shrink-0 items-center gap-2 border-b border-border/60 px-3 py-2">
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
          {cutTitleOf(filePath)}
          <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">index.tlml.html</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        <EditSurface workspaceRoot={workspaceRoot ?? ''} path={filePath} active />
      </div>
    </div>
  )
}
