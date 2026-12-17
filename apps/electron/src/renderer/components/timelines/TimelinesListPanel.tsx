/**
 * The workspace's cuts, as the 时间线 navigator.
 *
 * One row per timeline bundle under `<workspace>/timelines`; the editor is the content column beside it.
 * This is workspace-level like the Tweaks list — a cut belongs to no project, so the entry is on
 * the main sidebar rather than inside a project's panel.
 */

import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { Clapperboard, Copy, Film, Plus, Sparkles, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ScrollArea } from '@/components/ui/scroll-area'
import { EntityRow } from '@/components/ui/entity-row'
import { EntityListEmptyScreen } from '@/components/ui/entity-list-empty'
import { useMenuComponents } from '@/components/ui/menu-context'
import type { TimelineSummary } from '@/atoms/timelines'

export interface TimelinesListPanelProps {
  timelines: TimelineSummary[]
  selectedPath?: string | null
  onSelect: (path: string) => void
  onNew: () => void
  /** Opens a conversation with this clip already referenced. */
  onAskAgent: (path: string, name: string) => void
  onDuplicate: (path: string, name: string) => void
  onDelete: (path: string, name: string) => void
  className?: string
}

export function TimelinesListPanel({
  timelines,
  selectedPath,
  onSelect,
  onNew,
  onAskAgent,
  onDuplicate,
  onDelete,
  className,
}: TimelinesListPanelProps) {
  const { t } = useTranslation()

  const newButton = (
    <button
      type="button"
      onClick={onNew}
      className="inline-flex h-7 items-center gap-1.5 rounded-[8px] bg-background px-3 text-xs font-medium shadow-minimal transition-colors hover:bg-foreground/[0.03]"
    >
      <Plus className="h-3.5 w-3.5" /> {t('timelines.newTimeline')}
    </button>
  )

  if (timelines.length === 0) {
    return (
      <div className={cn('flex flex-col flex-1 min-h-0', className)}>
        <EntityListEmptyScreen
          icon={<Clapperboard />}
          title={t('timelines.emptyTitle')}
          description={t('timelines.emptyDescription')}
        >
          {newButton}
        </EntityListEmptyScreen>
      </div>
    )
  }

  return (
    <div className={cn('flex flex-col flex-1 min-h-0', className)}>
      <ScrollArea className="flex-1">
        <div className="pb-2" data-list-role="timelines">
          <div className="pt-1">
            {timelines.map((timeline, index) => (
              <TimelineRow
                key={timeline.path}
                timeline={timeline}
                isSelected={selectedPath === timeline.path}
                isFirst={index === 0}
                onSelect={() => onSelect(timeline.path)}
                onAskAgent={() => onAskAgent(timeline.path, timeline.name)}
                onDuplicate={() => onDuplicate(timeline.path, timeline.name)}
                onDelete={() => onDelete(timeline.path, timeline.name)}
              />
            ))}
          </div>
        </div>
      </ScrollArea>
    </div>
  )
}

interface TimelineRowProps {
  timeline: TimelineSummary
  isSelected: boolean
  isFirst: boolean
  onSelect: () => void
  onAskAgent: () => void
  onDuplicate: () => void
  onDelete: () => void
}

function TimelineRow({ timeline, isSelected, isFirst, onSelect, onAskAgent, onDuplicate, onDelete }: TimelineRowProps) {
  return (
    <EntityRow
      showSeparator={!isFirst}
      separatorClassName="pl-10 pr-4"
      isSelected={isSelected}
      onMouseDown={(event: React.MouseEvent) => {
        if (event.button === 0) onSelect()
      }}
      icon={<Film className="h-3.5 w-3.5 text-foreground/60" />}
      title={timeline.name}
      // EntityRow renders this in both the hover `…` dropdown and the right-click menu.
      menuContent={<TimelineRowMenu onAskAgent={onAskAgent} onDuplicate={onDuplicate} onDelete={onDelete} />}
    />
  )
}

function TimelineRowMenu({
  onAskAgent,
  onDuplicate,
  onDelete,
}: {
  onAskAgent: () => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const { MenuItem, Separator } = useMenuComponents()
  return (
    <>
      <MenuItem onClick={onAskAgent}>
        <Sparkles className="h-3.5 w-3.5" />
        <span className="flex-1">{t('timelines.askAgent')}</span>
      </MenuItem>
      <MenuItem onClick={onDuplicate}>
        <Copy className="h-3.5 w-3.5" />
        <span className="flex-1">{t('timelines.duplicateTimeline')}</span>
      </MenuItem>
      <Separator />
      <MenuItem onClick={onDelete} variant="destructive">
        <Trash2 className="h-3.5 w-3.5" />
        <span className="flex-1">{t('timelines.deleteTimeline')}</span>
      </MenuItem>
    </>
  )
}
