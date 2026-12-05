/**
 * The workspace's cuts, as the 剪辑 navigator.
 *
 * One row per `.reel` file under `<workspace>/reels`; the editor is the content column beside it.
 * This is workspace-level like the Tweaks list — a cut belongs to no project, so the entry is on
 * the main sidebar rather than inside a project's panel.
 */

import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { Film, Plus, Scissors, Sparkles, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ScrollArea } from '@/components/ui/scroll-area'
import { EntityRow } from '@/components/ui/entity-row'
import { EntityListEmptyScreen } from '@/components/ui/entity-list-empty'
import { useMenuComponents } from '@/components/ui/menu-context'
import type { ReelSummary } from '@/atoms/reels'

export interface ReelsListPanelProps {
  reels: ReelSummary[]
  selectedPath?: string | null
  onSelect: (path: string) => void
  onNew: () => void
  /** Opens a conversation with this clip already referenced. */
  onAskAgent: (path: string, name: string) => void
  onDelete: (path: string, name: string) => void
  className?: string
}

export function ReelsListPanel({
  reels,
  selectedPath,
  onSelect,
  onNew,
  onAskAgent,
  onDelete,
  className,
}: ReelsListPanelProps) {
  const { t } = useTranslation()

  const newButton = (
    <button
      type="button"
      onClick={onNew}
      className="inline-flex h-7 items-center gap-1.5 rounded-[8px] bg-background px-3 text-xs font-medium shadow-minimal transition-colors hover:bg-foreground/[0.03]"
    >
      <Plus className="h-3.5 w-3.5" /> {t('reels.newReel')}
    </button>
  )

  if (reels.length === 0) {
    return (
      <div className={cn('flex flex-col flex-1 min-h-0', className)}>
        <EntityListEmptyScreen
          icon={<Scissors />}
          title={t('reels.emptyTitle')}
          description={t('reels.emptyDescription')}
        >
          {newButton}
        </EntityListEmptyScreen>
      </div>
    )
  }

  return (
    <div className={cn('flex flex-col flex-1 min-h-0', className)}>
      <ScrollArea className="flex-1">
        <div className="pb-2" data-list-role="reels">
          <div className="pt-1">
            {reels.map((reel, index) => (
              <ReelRow
                key={reel.path}
                reel={reel}
                isSelected={selectedPath === reel.path}
                isFirst={index === 0}
                onSelect={() => onSelect(reel.path)}
                onAskAgent={() => onAskAgent(reel.path, reel.name)}
                onDelete={() => onDelete(reel.path, reel.name)}
              />
            ))}
          </div>
        </div>
      </ScrollArea>
    </div>
  )
}

interface ReelRowProps {
  reel: ReelSummary
  isSelected: boolean
  isFirst: boolean
  onSelect: () => void
  onAskAgent: () => void
  onDelete: () => void
}

function ReelRow({ reel, isSelected, isFirst, onSelect, onAskAgent, onDelete }: ReelRowProps) {
  return (
    <EntityRow
      showSeparator={!isFirst}
      separatorClassName="pl-10 pr-4"
      isSelected={isSelected}
      onMouseDown={(event: React.MouseEvent) => {
        if (event.button === 0) onSelect()
      }}
      icon={<Film className="h-3.5 w-3.5 text-foreground/60" />}
      title={reel.name}
      // EntityRow renders this in both the hover `…` dropdown and the right-click menu.
      menuContent={<ReelRowMenu onAskAgent={onAskAgent} onDelete={onDelete} />}
    />
  )
}

function ReelRowMenu({ onAskAgent, onDelete }: { onAskAgent: () => void; onDelete: () => void }) {
  const { t } = useTranslation()
  const { MenuItem, Separator } = useMenuComponents()
  return (
    <>
      <MenuItem onClick={onAskAgent}>
        <Sparkles className="h-3.5 w-3.5" />
        <span className="flex-1">{t('reels.askAgent')}</span>
      </MenuItem>
      <Separator />
      <MenuItem onClick={onDelete} variant="destructive">
        <Trash2 className="h-3.5 w-3.5" />
        <span className="flex-1">{t('reels.deleteReel')}</span>
      </MenuItem>
    </>
  )
}
