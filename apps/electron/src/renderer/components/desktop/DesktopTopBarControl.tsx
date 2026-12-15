/**
 * The desktop control in the top bar — beside the phone control.
 *
 * Pressing the button opens this machine's desktop as a pane. Whether desktop control is enabled
 * is answered by the pane itself (its start refusal is a sentence a person can act on), so the
 * button never needs to resolve the native driver from the renderer.
 */

import { useAtomValue } from 'jotai'
import { useTranslation } from 'react-i18next'
import * as Icons from 'lucide-react'
import { Tooltip, TooltipTrigger, TooltipContent } from '@craft-agent/ui'
import { TopBarButton } from '../ui/TopBarButton'
import { desktopViewOpenAtom } from '@/atoms/desktop-pane'

export function DesktopTopBarControl({ onOpenPane }: { onOpenPane: () => void }) {
  const { t } = useTranslation()
  const open = useAtomValue(desktopViewOpenAtom)
  const label = t('desktopPane.open', '打开桌面画面')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <TopBarButton
          aria-label={label}
          isActive={open}
          onClick={onOpenPane}
          className="relative h-7 w-7 rounded-lg"
        >
          <Icons.Monitor className="h-4 w-4 text-foreground/70" strokeWidth={1.5} />
        </TopBarButton>
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  )
}
