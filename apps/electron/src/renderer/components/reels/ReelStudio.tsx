/**
 * The 剪辑 view's content column: one cut's timeline, or the empty state.
 *
 * The cut is a workspace file, chosen in the navigator beside this panel (see
 * `selectedReelPathAtom`), so this surface only needs the workspace root its exports land under.
 */

import * as React from 'react'
import { useAtomValue } from 'jotai'
import { useTranslation } from 'react-i18next'
import { Scissors } from 'lucide-react'
import { selectedReelPathAtom } from '@/atoms/reels'
import { EditSurface } from '@/components/edit/EditSurface'

export function ReelStudio({
  workspaceRootPath,
  className,
}: {
  workspaceRootPath?: string | null
  className?: string
}) {
  const { t } = useTranslation()
  const selectedPath = useAtomValue(selectedReelPathAtom)

  if (!selectedPath || !workspaceRootPath) {
    return (
      <div className="flex h-full items-center justify-center px-6 text-center text-muted-foreground">
        <div className="space-y-2">
          <Scissors className="mx-auto h-8 w-8 opacity-30" />
          <p className="text-sm">{t('reels.noReelSelected')}</p>
        </div>
      </div>
    )
  }

  return (
    <div className={className ?? 'flex h-full min-h-0 flex-col'}>
      <EditSurface workspaceRoot={workspaceRootPath} path={selectedPath} active />
    </div>
  )
}
