/**
 * A `xmind-preview` block: a workbook, drawn by the mind-map editor in read-only mode.
 *
 * The block is a view, not an editor. Its expand button opens the full window, which is the
 * same frame in edit mode — mounting an application in every message is what `office-preview`
 * was retired for.
 *
 * The file is read at render time and watched while it is on screen, so a map an agent edits
 * mid-conversation shows the new version without the reply being re-sent.
 */

import * as React from 'react'
import { Maximize2, Workflow } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useProjectFilesWatch } from '../../hooks/useProjectFilesWatch'
import { CodeBlock } from './CodeBlock'
import { describeFileContextMenu, type FileOpenHandler } from './link-target'
import { parseMarkdownPreviewSpec } from './markdown-preview-helpers'
import { XmindFrame } from '../xmind/XmindFrame'
import { XmindOverlay } from '../xmind/XmindOverlay'

export interface MarkdownXmindBlockProps {
  code: string
  className?: string
  onFileClick?: FileOpenHandler
}

export function MarkdownXmindBlock({ code, className, onFileClick }: MarkdownXmindBlockProps) {
  const { t } = useTranslation()
  const spec = React.useMemo(() => parseMarkdownPreviewSpec(code), [code])
  const src = spec?.src
  const [overlay, setOverlay] = React.useState(false)
  const [reloadToken, setReloadToken] = React.useState(0)
  const [problem, setProblem] = React.useState<string | null>(null)
  const dark = document.documentElement.classList.contains('dark')

  useProjectFilesWatch(() => setReloadToken((value) => value + 1))

  if (!src) return <CodeBlock code={code} language="json" className={className} />

  const name = spec?.title ?? src.split(/[\\/]/).pop() ?? src

  return (
    <div
      className={className}
      onContextMenu={(e) => {
        if (!onFileClick || !src) return
        e.preventDefault()
        onFileClick(src, describeFileContextMenu(e))
      }}
    >
      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex items-center gap-2 border-b border-border px-3 py-2">
          <Workflow className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{name}</span>
          <button
            type="button"
            className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            onClick={() => setOverlay(true)}
            title={t('common.viewFullscreen')}
            aria-label={t('common.viewFullscreen')}
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>
        <div className="h-[360px] min-h-[280px]">
          <XmindFrame
            key={reloadToken}
            filePath={src}
            readOnly
            initialSheet={spec?.page}
            theme={dark ? 'dark' : 'light'}
            onError={setProblem}
          />
        </div>
        {problem ? (
          <div className="border-t border-border px-3 py-2 text-xs text-destructive">{problem}</div>
        ) : null}
      </div>
      <XmindOverlay
        isOpen={overlay}
        onClose={() => setOverlay(false)}
        filePath={src}
        theme={dark ? 'dark' : 'light'}
      />
    </div>
  )
}
