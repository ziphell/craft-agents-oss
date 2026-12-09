/**
 * A clip or a recording, opened full-screen from a file link.
 *
 * The same chrome as every other preview (the path badge already offers "Open" and "Reveal in
 * folder"), and the file is served rather than inlined so the player can seek. Chromium decides
 * what it can decode; a container it cannot still shows the player and its error instead of
 * silently sending the person to another window.
 *
 * Right-clicking the player asks for the **file's** menu — the same one a file link in a message
 * opens — because the surface itself has no menu in a packaged app (Electron draws none by
 * default), and "Open", "Reveal" and "Copy path" are what a person reaches for there.
 */

import type { MouseEvent } from 'react'
import { FileAudio, Video } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PreviewOverlay, describeFileContextMenu, type FileLinkClick } from '@craft-agent/ui'
import { mediaUrl } from '@/lib/media-url'

export function MediaPreviewOverlay({
  isOpen,
  onClose,
  filePath,
  kind,
  onFileContextMenu,
}: {
  isOpen: boolean
  onClose: () => void
  filePath: string
  kind: 'video' | 'audio'
  /** The app's file menu, at the pointer. Absent leaves the right click alone. */
  onFileContextMenu?: (path: string, click?: FileLinkClick) => void
}) {
  const { t } = useTranslation()

  const handleContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    if (!onFileContextMenu) return
    event.preventDefault()
    // The player is already the preview; a left click plays or pauses, it does not open one.
    onFileContextMenu(filePath, describeFileContextMenu(event, 'file', { preview: false }))
  }

  return (
    <PreviewOverlay
      isOpen={isOpen}
      onClose={onClose}
      typeBadge={{
        icon: kind === 'video' ? Video : FileAudio,
        label: t(kind === 'video' ? 'library.video' : 'library.audio'),
        variant: 'blue',
      }}
      filePath={filePath}
    >
      {kind === 'video' ? (
        <div
          className="flex min-h-full items-center justify-center p-4"
          onContextMenu={handleContextMenu}
        >
          {/*
            Always a fresh element, and always from the beginning: this window is a look at the
            file, not a place in it. The conversation's block keeps its own place per block; a
            full-screen preview does not inherit it, and does not remember its own.
          */}
          <video
            key={filePath}
            src={mediaUrl(filePath)}
            controls
            controlsList="nodownload noremoteplayback"
            autoPlay
            playsInline
            className="max-h-[calc(100vh-12rem)] max-w-full rounded-md bg-black"
          />
        </div>
      ) : (
        <div
          className="flex min-h-full flex-col items-center justify-center gap-6 p-8"
          onContextMenu={handleContextMenu}
        >
          <FileAudio className="h-12 w-12 text-muted-foreground/30" />
          <audio key={filePath} src={mediaUrl(filePath)} controls controlsList="nodownload noremoteplayback" className="w-full max-w-lg" />
        </div>
      )}
    </PreviewOverlay>
  )
}
