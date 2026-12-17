/**
 * The 时间线 view's content column: the library grid, or one cut's timeline.
 *
 * The cut is a workspace file, chosen from the library (`selectedTimelinePathAtom`), so
 * this surface only needs the workspace root its exports land under. With no cut chosen
 * the whole panel is the card library — the Pages layout from `main`, not a list beside
 * the editor.
 */

import * as React from 'react'
import { useAtom } from 'jotai'
import { useTranslation } from 'react-i18next'
import { Scissors } from 'lucide-react'
import { selectedTimelinePathAtom } from '@/atoms/timelines'
import { EditSurface } from '@/components/edit/EditSurface'
import { TimelinesHome } from './TimelinesHome'

export function TimelineStudio({
  workspaceRootPath,
  className,
}: {
  workspaceRootPath?: string | null
  className?: string
}) {
  const { t } = useTranslation()
  const [selectedPath, setSelectedPath] = useAtom(selectedTimelinePathAtom)

  if (!workspaceRootPath) {
    return (
      <div className="flex h-full items-center justify-center px-6 text-center text-muted-foreground">
        <div className="space-y-2">
          <Scissors className="mx-auto h-8 w-8 opacity-30" />
          <p className="text-sm">{t('timelines.noWorkspace')}</p>
        </div>
      </div>
    )
  }

  if (!selectedPath) {
    return (
      <div className={className ?? 'flex h-full min-h-0 flex-col'}>
        <TimelinesHome workspaceRootPath={workspaceRootPath} />
      </div>
    )
  }

  return (
    <div className={className ?? 'flex h-full min-h-0 flex-col'}>
      <EditSurface
        workspaceRoot={workspaceRootPath}
        path={selectedPath}
        active
        onBack={() => setSelectedPath(null)}
      />
    </div>
  )
}
