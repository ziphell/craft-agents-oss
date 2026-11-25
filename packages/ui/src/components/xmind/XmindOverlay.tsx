/**
 * A mind map, opened full size — from a `xmind-preview` block's expand button or from a click on
 * a `.xmind` file.
 *
 * The editor is the same frame the block uses; the only difference is that this one is editable.
 * Closing saves first: an editor that can be closed over a dirty map is a way to lose work that
 * the person never chose.
 */

import * as React from 'react'
import { Workflow } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PreviewOverlay } from '../overlay/PreviewOverlay'
import { XmindFrame, type XmindFrameHandle } from './XmindFrame'

export interface XmindOverlayProps {
  isOpen: boolean
  onClose: () => void
  filePath: string
  theme?: 'light' | 'dark'
  readOnly?: boolean
}

export function XmindOverlay({ isOpen, onClose, filePath, theme, readOnly }: XmindOverlayProps) {
  const { t } = useTranslation()
  const frameRef = React.useRef<XmindFrameHandle>(null)
  const [problem, setProblem] = React.useState<string | null>(null)

  const close = React.useCallback(() => {
    void (async () => {
      try {
        await frameRef.current?.saveNow()
      } catch {
        // A refused or timed-out save stays on screen: closing over it would lose the map.
        return
      }
      onClose()
    })()
  }, [onClose])

  return (
    <PreviewOverlay
      isOpen={isOpen}
      onClose={close}
      theme={theme}
      typeBadge={{ icon: Workflow, label: t('preview.xmindDiagram'), variant: 'default' }}
      filePath={filePath}
      error={problem ? { label: t('common.error'), message: problem } : undefined}
    >
      <div className="h-full min-h-0 w-full">
        <XmindFrame
          ref={frameRef}
          filePath={filePath}
          readOnly={readOnly}
          theme={theme}
          onError={setProblem}
        />
      </div>
    </PreviewOverlay>
  )
}
