/**
 * The request trace, docked at the window's right edge.
 *
 * It used to be a tab of the conversation's side panel, which shared the row with the chat and
 * squeezed both. The dock follows the workbench's shape instead: its own fixed-width column in the
 * panel row, opened from the conversation's header and closed from the dock — the chat is never
 * re-proportioned by a floating overlay.
 *
 * There is only one dock, and it belongs to the **focused panel**: the caller passes that panel's
 * session, so moving focus moves what the dock shows instead of opening a second one.
 */

import { useTranslation } from 'react-i18next'
import { useAtomValue } from 'jotai'
import { Activity, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { PanelHeaderCenterButton } from '@/components/ui/PanelHeaderCenterButton'
import { sessionMetaMapAtom } from '@/atoms/sessions'
import { getSessionTitle } from '@/utils/session'
import { SessionTracePanel } from './SessionTracePanel'

export function SessionTraceDock({
  sessionId,
  compact = false,
  onClose,
}: {
  sessionId: string
  compact?: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const meta = useAtomValue(sessionMetaMapAtom).get(sessionId)

  return (
    <aside
      aria-label={t('chat.openTrace')}
      className={cn(
        'flex h-full min-w-0 shrink-0 flex-col overflow-clip bg-background shadow-middle',
        compact ? 'w-full rounded-none' : 'w-[460px] max-w-[48vw] rounded-[10px]',
      )}
    >
      <header className="flex h-[42px] shrink-0 items-center gap-2 pl-3 pr-2">
        <Activity className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span className="shrink-0 text-[13px] font-medium text-foreground">
          {t('chat.openTrace')}
        </span>
        {meta && (
          <span className="min-w-0 max-w-[45%] truncate text-[11px] text-muted-foreground/60">
            {getSessionTitle(meta)}
          </span>
        )}
        <div className="flex-1" />
        <PanelHeaderCenterButton
          icon={<X className="h-4 w-4" />}
          tooltip={t('common.close')}
          onClick={onClose}
        />
      </header>

      <div className="min-h-0 flex-1 overflow-hidden">
        <SessionTracePanel sessionId={sessionId} />
      </div>
    </aside>
  )
}
