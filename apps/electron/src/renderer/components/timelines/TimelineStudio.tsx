/**
 * The 时间线 view's content column: one cut's timeline, or the empty state.
 *
 * The cut is a workspace file, chosen in the navigator beside this panel (see
 * `selectedTimelinePathAtom`), so this surface only needs the workspace root its exports land under.
 */

import * as React from 'react'
import { useAtomValue } from 'jotai'
import { useTranslation } from 'react-i18next'
import { Scissors } from 'lucide-react'
import { selectedTimelinePathAtom } from '@/atoms/timelines'
import { EditSurface } from '@/components/edit/EditSurface'

export function TimelineStudio({
  workspaceRootPath,
  className,
}: {
  workspaceRootPath?: string | null
  className?: string
}) {
  const { t } = useTranslation()
  const selectedPath = useAtomValue(selectedTimelinePathAtom)

  if (!selectedPath || !workspaceRootPath) {
    return (
      <div className="flex h-full items-center justify-center px-6 text-center text-muted-foreground">
        <div className="space-y-2">
          <Scissors className="mx-auto h-8 w-8 opacity-30" />
          <p className="text-sm">{t('timelines.noTimelineSelected')}</p>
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
