/**
 * LinkActionMenu — the menu a right click opens on a file link or a URL.
 *
 * A file offers what can be done with it: preview it (types with an in-app preview), hand it to the
 * app's browser or the system one (`.html`), open it with the default app, copy its path, show it in
 * the file manager. A URL offers the two browser choices. It opens at the pointer;
 * `useLinkInterceptor` holds the state.
 * Playground: Markdown › File link · Open menu.
 */

import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ArrowUpRight, ClipboardPaste, Copy, Download, Eye, FolderOpen, Scissors } from 'lucide-react'
import { classifyFile } from '@craft-agent/ui'
import { mediaKindOfFile } from '@craft-agent/shared/media/file-kind'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  StyledDropdownMenuContent,
  StyledDropdownMenuItem,
  StyledDropdownMenuSeparator,
} from '@/components/ui/styled-dropdown'
import { getFileManagerName } from '@/lib/platform'
import { linkMenuName, opensInBrowser, type LinkMenuState } from './link-menu'

export interface LinkActionMenuProps {
  /** The open menu, or null when closed */
  menu: LinkMenuState | null
  onClose: () => void
  /** Preview the file in-app */
  onPreview: (path: string) => void
  /** Open the file with its default handler */
  onOpenFileExternal: (path: string) => void
  /** Show the file in the system file manager */
  onReveal: (path: string) => void
  /** Put the file itself on the OS clipboard */
  onCopyFile: (path: string) => void
  /** Copy a media file to a place the person picks */
  onSaveMediaCopy?: (path: string) => void
  /** Put the picture itself on the OS clipboard */
  onCopyImage: (path: string) => void
  /** Open a file as a page in the app's browser window */
  onOpenFileInAppBrowser: (path: string) => void
  /** Open a file or folder as a `file://` page in the person's own browser */
  onOpenFileInSystemBrowser: (path: string) => void
  /** Open a URL in the app's browser window */
  onOpenUrlInAppBrowser: (url: string, sessionId?: string) => void
  /** Open a URL in the system browser */
  onOpenUrlInSystemBrowser: (url: string) => void
  /** Download an online picture and put it on the OS clipboard */
  onCopyImageUrl: (url: string) => void
  /** Cut, copy or paste in the editable field the menu was opened on */
  onEditAction?: (action: 'cut' | 'copy' | 'paste') => void
}

export function LinkActionMenu({
  menu,
  onClose,
  onPreview,
  onOpenFileExternal,
  onReveal,
  onCopyFile,
  onSaveMediaCopy,
  onCopyImage,
  onOpenFileInAppBrowser,
  onOpenFileInSystemBrowser,
  onOpenUrlInAppBrowser,
  onOpenUrlInSystemBrowser,
  onCopyImageUrl,
  onEditAction,
}: LinkActionMenuProps) {
  const { t } = useTranslation()

  // Keep rendering the last menu while it animates out.
  const [lastMenu, setLastMenu] = React.useState(menu)
  if (menu && menu !== lastMenu) setLastMenu(menu)
  const shown = menu ?? lastMenu

  // Return focus where it was (the link, or the composer) on close, unless the preview took it.
  const returnFocusRef = React.useRef<HTMLElement | null>(null)
  const previewOpenedRef = React.useRef(false)
  React.useLayoutEffect(() => {
    if (!menu) return
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    previewOpenedRef.current = false
  }, [menu])

  if (!shown) return null

  const { x, y } = shown
  const isFile = shown.kind === 'file'
  const isText = shown.kind === 'text'
  const name = isFile ? linkMenuName(shown.target) : ''
  // A row the tree knows to be a folder is never previewed, even when its name carries an
  // extension that would otherwise classify as one. A folder is opened as a folder, not handed to
  // a default app; "show in file manager" still means the folder that contains it.
  const isDirectory = isFile && shown.directory === true
  const isHtml = isFile && !isDirectory && opensInBrowser(shown.target)
  // `classifyFile` leaves video and audio to the system for a plain click in a document, so they
  // are not "previewable" there — but this menu can offer the app's own player, which is what a
  // right click on a media block is asking for.
  const mediaKind = isFile && !isDirectory ? mediaKindOfFile(shown.target) : null
  // The row exists only where a left click would preview: a face that does something else on the
  // first button (an editing surface, a file already in a preview) says `preview: false`.
  const canPreview = isFile && !isDirectory
    && shown.preview !== false
    && (classifyFile(shown.target).canPreview || mediaKind !== null)
  const isImage = isFile && !isDirectory && classifyFile(shown.target).type === 'image'
  // Nothing is at the path: opening it cannot work, but copying the path and opening its folder can.
  const missing = isFile && shown.missing === true

  const copyPath = () => {
    if (isText) return
    navigator.clipboard.writeText(shown.target).then(
      () => toast.success(t('toast.pathCopied')),
      () => toast.error(t('toast.copyFailed')),
    )
  }

  /** The link the clicked image sits inside, when the host reported both subjects. */
  const secondaryLink = shown.kind !== 'text' ? shown.link : undefined

  const copyAddress = (text: string) => {
    navigator.clipboard.writeText(text).then(
      () => toast.success(t('toast.pathCopied')),
      () => toast.error(t('toast.copyFailed')),
    )
  }

  /**
   * The outer link's rows, when an image was wrapped in one.
   *
   * Chrome keeps both subjects in one menu — the link's actions first, the picture's below. A
   * right click on a thumbnail is no reason to hide where the thumbnail goes.
   */
  const linkItems = secondaryLink ? (
    secondaryLink.kind === 'file' ? (
      <>
        <StyledDropdownMenuItem onSelect={() => onOpenFileInAppBrowser(secondaryLink.path)}>
          {t('linkMenu.openInAppBrowser')}
        </StyledDropdownMenuItem>
        <StyledDropdownMenuItem onSelect={() => onOpenFileInSystemBrowser(secondaryLink.path)}>
          {t('linkMenu.openInSystemBrowser')}
        </StyledDropdownMenuItem>
        <StyledDropdownMenuItem onSelect={() => copyAddress(secondaryLink.path)}>
          {t('common.copyPath')}
        </StyledDropdownMenuItem>
      </>
    ) : (
      <>
        <StyledDropdownMenuItem onSelect={() => onOpenUrlInAppBrowser(secondaryLink.url)}>
          {t('linkMenu.openInAppBrowser')}
        </StyledDropdownMenuItem>
        <StyledDropdownMenuItem onSelect={() => onOpenUrlInSystemBrowser(secondaryLink.url)}>
          {t('linkMenu.openInSystemBrowser')}
        </StyledDropdownMenuItem>
        <StyledDropdownMenuItem onSelect={() => copyAddress(secondaryLink.url)}>
          {t('linkMenu.copyLinkAddress')}
        </StyledDropdownMenuItem>
      </>
    )
  ) : null

  /**
   * Selected text: the one item this menu has, and the whole reason it opened. When the selection
   * also came as markup, both flavours go on the clipboard — the text, and the text as it was laid
   * out — which is what the browser's own copy does, so a paste into a rich editor keeps its shape.
   */
  const copyText = () => {
    if (!isText) return
    const write = shown.html
      ? navigator.clipboard
          .write([
            new ClipboardItem({
              'text/plain': new Blob([shown.text], { type: 'text/plain' }),
              'text/html': new Blob([shown.html], { type: 'text/html' }),
            }),
          ])
          // A clipboard that takes one flavour only still gets the text.
          .catch(() => navigator.clipboard.writeText(shown.text))
      : navigator.clipboard.writeText(shown.text)
    write.then(
      () => toast.success(t('toast.copied')),
      () => toast.error(t('toast.copyFailed')),
    )
  }

  return (
    <DropdownMenu open={!!menu} onOpenChange={(open) => { if (!open) onClose() }}>
      <DropdownMenuTrigger asChild autoMirrorHoverToOpen={false}>
        {/* The anchor: a zero-size box at the pointer that opened the menu */}
        <span
          aria-hidden
          className="pointer-events-none fixed"
          style={{ left: x, top: y, width: 0, height: 0 }}
        />
      </DropdownMenuTrigger>
      <StyledDropdownMenuContent
        align="start"
        sideOffset={6}
        collisionPadding={12}
        minWidth="min-w-0"
        className="w-64"
        // Above fullscreen overlays: links inside a document or activity overlay open it too.
        style={{ zIndex: 'var(--z-floating-menu, 400)' }}
        aria-label={isFile ? name : isText ? shown.text : shown.target}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (!previewOpenedRef.current) returnFocusRef.current?.focus({ preventScroll: true })
        }}
      >
        {isFile && (
          <>
            {secondaryLink && (
              <>
                {linkItems}
                <StyledDropdownMenuSeparator />
              </>
            )}
            {isDirectory ? (
              <>
                <StyledDropdownMenuItem disabled={missing} onSelect={() => onOpenFileExternal(shown.target)}>
                  <FolderOpen />
                  {t('linkMenu.openFolder')}
                </StyledDropdownMenuItem>
                <StyledDropdownMenuItem disabled={missing} onSelect={() => onOpenFileInAppBrowser(shown.target)}>
                  {t('linkMenu.openInAppBrowser')}
                </StyledDropdownMenuItem>
                <StyledDropdownMenuItem disabled={missing} onSelect={() => onOpenFileInSystemBrowser(shown.target)}>
                  {t('linkMenu.openInSystemBrowser')}
                </StyledDropdownMenuItem>
                <StyledDropdownMenuItem onSelect={copyPath}>
                  {t('common.copyPath')}
                </StyledDropdownMenuItem>
                <StyledDropdownMenuItem onSelect={() => onReveal(shown.target)}>
                  <FolderOpen />
                  {t('chat.showInFileManager', { fileManager: getFileManagerName() })}
                </StyledDropdownMenuItem>
              </>
            ) : (
              <>
                {canPreview && (
                  <StyledDropdownMenuItem
                    disabled={missing}
                    onSelect={() => {
                      previewOpenedRef.current = true
                      onPreview(shown.target)
                    }}
                  >
                    <Eye />
                    {t('linkMenu.preview')}
                  </StyledDropdownMenuItem>
                )}
                {/* Media has no native "download" we can trust: the served URL carries no file
                    name, and the file is already on disk (or on the hub). This is the copy the
                    person actually means, to a path they pick. */}
                {mediaKind !== null && onSaveMediaCopy && (
                  <StyledDropdownMenuItem
                    disabled={missing}
                    onSelect={() => onSaveMediaCopy(shown.target)}
                  >
                    <Download />
                    {t('linkMenu.saveCopy')}
                  </StyledDropdownMenuItem>
                )}
                {isHtml ? (
                  <>
                    <StyledDropdownMenuItem disabled={missing} onSelect={() => onOpenFileInAppBrowser(shown.target)}>
                      {t('linkMenu.openInAppBrowser')}
                    </StyledDropdownMenuItem>
                    <StyledDropdownMenuItem disabled={missing} onSelect={() => onOpenFileInSystemBrowser(shown.target)}>
                      {t('linkMenu.openInSystemBrowser')}
                    </StyledDropdownMenuItem>
                  </>
                ) : (
                  <>
                    <StyledDropdownMenuItem disabled={missing} onSelect={() => onOpenFileExternal(shown.target)}>
                      {t('linkMenu.openInDefaultApp')}
                      <ArrowUpRight className="ml-auto size-3.5 text-tertiary" />
                    </StyledDropdownMenuItem>
                    <StyledDropdownMenuItem disabled={missing} onSelect={() => onOpenFileInAppBrowser(shown.target)}>
                      {t('linkMenu.openInAppBrowser')}
                    </StyledDropdownMenuItem>
                    <StyledDropdownMenuItem disabled={missing} onSelect={() => onOpenFileInSystemBrowser(shown.target)}>
                      {t('linkMenu.openInSystemBrowser')}
                    </StyledDropdownMenuItem>
                  </>
                )}
                {isImage && (
                  <StyledDropdownMenuItem disabled={missing} onSelect={() => onCopyImage(shown.target)}>
                    {t('linkMenu.copyImage')}
                  </StyledDropdownMenuItem>
                )}
                <StyledDropdownMenuItem disabled={missing} onSelect={() => onCopyFile(shown.target)}>
                  {t('linkMenu.copyFile')}
                </StyledDropdownMenuItem>
                <StyledDropdownMenuItem onSelect={copyPath}>
                  {t('common.copyPath')}
                </StyledDropdownMenuItem>
                <StyledDropdownMenuItem onSelect={() => onReveal(shown.target)}>
                  <FolderOpen />
                  {t('chat.showInFileManager', { fileManager: getFileManagerName() })}
                </StyledDropdownMenuItem>
              </>
            )}
          </>
        )}
        {shown.kind === 'url' && (
          <>
            {secondaryLink && (
              <>
                {linkItems}
                <StyledDropdownMenuSeparator />
              </>
            )}
            {shown.inline ? (
              // A picture the page already holds: there is no address to open, only a bitmap to copy.
              <StyledDropdownMenuItem onSelect={() => onCopyImageUrl(shown.target)}>
                {t('linkMenu.copyImage')}
              </StyledDropdownMenuItem>
            ) : (
              <>
                <StyledDropdownMenuItem onSelect={() => onOpenUrlInAppBrowser(shown.target, shown.sessionId)}>
                  {t('linkMenu.openInAppBrowser')}
                </StyledDropdownMenuItem>
                <StyledDropdownMenuItem onSelect={() => onOpenUrlInSystemBrowser(shown.target)}>
                  {t('linkMenu.openInSystemBrowser')}
                </StyledDropdownMenuItem>
                {shown.image && (
                  <StyledDropdownMenuItem onSelect={() => onCopyImageUrl(shown.target)}>
                    {t('linkMenu.copyImage')}
                  </StyledDropdownMenuItem>
                )}
              </>
            )}
          </>
        )}
        {shown.kind === 'text' && (
          shown.editable ? (
            <>
              <StyledDropdownMenuItem
                disabled={!shown.text.trim()}
                onSelect={() => onEditAction?.('cut')}
              >
                <Scissors />
                {t('menu.cut')}
              </StyledDropdownMenuItem>
              <StyledDropdownMenuItem
                disabled={!shown.text.trim()}
                onSelect={() => onEditAction?.('copy')}
              >
                <Copy />
                {t('common.copy')}
              </StyledDropdownMenuItem>
              <StyledDropdownMenuItem onSelect={() => onEditAction?.('paste')}>
                <ClipboardPaste />
                {t('menu.paste')}
              </StyledDropdownMenuItem>
            </>
          ) : (
            <StyledDropdownMenuItem onSelect={copyText}>
              <Copy />
              {t('common.copy')}
            </StyledDropdownMenuItem>
          )
        )}
      </StyledDropdownMenuContent>
    </DropdownMenu>
  )
}
