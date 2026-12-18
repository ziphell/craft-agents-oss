/**
 * LinkActionMenu — the menu a right click opens on a file link or a URL.
 *
 * A file offers what can be done with it: preview it (types with an in-app preview), hand it to the
 * app's browser or the system one (`.html`), open it with the default app, copy its path, show it in
 * the file manager. A timeline source (`index.tlml.html`) is its own kind: preview, or open its
 * `craft-local://timeline-…` page in the app's browser — never the plain `file:` page options.
 * A URL offers the two browser choices. It opens at the pointer; `useLinkInterceptor` holds the state.
 * Playground: Markdown › File link · Open menu.
 */

import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { AppWindow, ArrowUpRight, ClipboardPaste, Copy, Download, Eye, FolderOpen, Scissors } from 'lucide-react'
import { classifyFile } from '@craft-agent/ui'
import { mediaKindOfFile } from '@craft-agent/shared/media/file-kind'
import { isTimelineSourcePath } from '@craft-agent/shared/timeline/source'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  StyledDropdownMenuContent,
  StyledDropdownMenuItem,
  StyledDropdownMenuSeparator,
} from '@/components/ui/styled-dropdown'
import { getFileManagerName } from '@/lib/platform'
import { linkMenuName, opensInBrowser, type LinkMenuState } from './link-menu'

/**
 * The icon's column, for a row that has no icon of its own.
 *
 * An empty *svg*, not a span: the shared alignment rule indents rows whose first child is not an
 * svg, so a span would be indented *and* push the label one column further in. As an svg it is
 * simply an icon with nothing drawn — the rule leaves the row alone and every label lines up,
 * including in a menu where no row drew an icon at all (the URL menu).
 */
function IconGap() {
  return <svg aria-hidden className="h-3.5 w-3.5 shrink-0" />
}

export interface LinkActionMenuProps {
  /** The open menu, or null when closed */
  menu: LinkMenuState | null
  onClose: () => void
  /** Preview the file in-app */
  onPreview: (path: string) => void
  /** Preview the file in its own app window */
  onOpenFileInWindow?: (path: string) => void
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
  onOpenFileInWindow,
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
  // A timeline source ends in `.html` but is its own kind: it plays on the `craft-local://timeline-…`
  // origin rather than as a `file:` page, and opens in the timeline surface or editor.
  const isTimeline = isFile && !isDirectory && isTimelineSourcePath(shown.target)
  const isHtml = isFile && !isDirectory && !isTimeline && opensInBrowser(shown.target)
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
  // The host's own resolution of the path, when it answered: the open/copy/reveal actions act on
  // that path, the same one "Copy path" already hands over. A link's spelling (`~`, a shell path,
  // a `..`) can differ from where it lands.
  const actionTarget = shown.kind === 'file' ? shown.resolvedPath ?? shown.target : shown.kind === 'url' ? shown.target : ''

  const copyPath = () => {
    if (isText) return
    // A file copies the path the host would open, not the spelling the message used: a Git Bash
    // `/c/…`, a `~`, or a relative name is useful to nobody once it is pasted somewhere else.
    const target = shown.kind === 'file' ? shown.resolvedPath ?? shown.target : shown.target
    navigator.clipboard.writeText(target).then(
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
          <IconGap />
          {t('linkMenu.openInAppBrowser')}
        </StyledDropdownMenuItem>
        {opensInBrowser(secondaryLink.path) && (
          <StyledDropdownMenuItem onSelect={() => onOpenFileInSystemBrowser(secondaryLink.path)}>
            <IconGap />
            {t('linkMenu.openInSystemBrowser')}
          </StyledDropdownMenuItem>
        )}
        <StyledDropdownMenuItem onSelect={() => copyAddress(secondaryLink.path)}>
          <IconGap />
          {t('common.copyPath')}
        </StyledDropdownMenuItem>
      </>
    ) : (
      <>
        <StyledDropdownMenuItem onSelect={() => onOpenUrlInAppBrowser(secondaryLink.url)}>
          <IconGap />
          {t('linkMenu.openInAppBrowser')}
        </StyledDropdownMenuItem>
        <StyledDropdownMenuItem onSelect={() => onOpenUrlInSystemBrowser(secondaryLink.url)}>
          <IconGap />
          {t('linkMenu.openInSystemBrowser')}
        </StyledDropdownMenuItem>
        <StyledDropdownMenuItem onSelect={() => copyAddress(secondaryLink.url)}>
          <IconGap />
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
                <StyledDropdownMenuItem disabled={missing} onSelect={() => onOpenFileExternal(actionTarget)}>
                  <FolderOpen />
                  {t('linkMenu.openFolder')}
                </StyledDropdownMenuItem>
                <StyledDropdownMenuItem disabled={missing} onSelect={() => onOpenFileInAppBrowser(actionTarget)}>
                  <IconGap />
                  {t('linkMenu.openInAppBrowser')}
                </StyledDropdownMenuItem>
                <StyledDropdownMenuItem onSelect={copyPath}>
                  <IconGap />
                  {t('common.copyPath')}
                </StyledDropdownMenuItem>
                <StyledDropdownMenuItem onSelect={() => onReveal(actionTarget)}>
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
                      onPreview(actionTarget)
                    }}
                  >
                    <Eye />
                    {t('linkMenu.preview')}
                  </StyledDropdownMenuItem>
                )}
                {canPreview && onOpenFileInWindow && (
                  <StyledDropdownMenuItem
                    disabled={missing}
                    onSelect={() => {
                      previewOpenedRef.current = true
                      onOpenFileInWindow(actionTarget)
                    }}
                  >
                    <AppWindow />
                    {t('preview.openInWindow')}
                  </StyledDropdownMenuItem>
                )}
                {/* Media has no native "download" we can trust: the served URL carries no file
                    name, and the file is already on disk (or on the hub). This is the copy the
                    person actually means, to a path they pick. */}
                {mediaKind !== null && onSaveMediaCopy && (
                  <StyledDropdownMenuItem
                    disabled={missing}
                    onSelect={() => onSaveMediaCopy(actionTarget)}
                  >
                    <Download />
                    {t('linkMenu.saveCopy')}
                  </StyledDropdownMenuItem>
                )}
                {isTimeline ? (
                  <StyledDropdownMenuItem disabled={missing} onSelect={() => onOpenFileInAppBrowser(actionTarget)}>
                    <IconGap />
                    {t('linkMenu.openInAppBrowser')}
                  </StyledDropdownMenuItem>
                ) : isHtml ? (
                  <>
                    <StyledDropdownMenuItem disabled={missing} onSelect={() => onOpenFileInAppBrowser(actionTarget)}>
                      <IconGap />
                      {t('linkMenu.openInAppBrowser')}
                    </StyledDropdownMenuItem>
                    <StyledDropdownMenuItem disabled={missing} onSelect={() => onOpenFileInSystemBrowser(actionTarget)}>
                      <IconGap />
                      {t('linkMenu.openInSystemBrowser')}
                    </StyledDropdownMenuItem>
                  </>
                ) : (
                  <>
                    <StyledDropdownMenuItem disabled={missing} onSelect={() => onOpenFileExternal(actionTarget)}>
                      <IconGap />
                      {t('linkMenu.openInDefaultApp')}
                      <ArrowUpRight className="ml-auto size-3.5 text-tertiary" />
                    </StyledDropdownMenuItem>
                    <StyledDropdownMenuItem disabled={missing} onSelect={() => onOpenFileInAppBrowser(actionTarget)}>
                      <IconGap />
                      {t('linkMenu.openInAppBrowser')}
                    </StyledDropdownMenuItem>
                  </>
                )}
                {isImage && (
                  <StyledDropdownMenuItem disabled={missing} onSelect={() => onCopyImage(actionTarget)}>
                    <IconGap />
                    {t('linkMenu.copyImage')}
                  </StyledDropdownMenuItem>
                )}
                <StyledDropdownMenuItem disabled={missing} onSelect={() => onCopyFile(actionTarget)}>
                  <IconGap />
                  {t('linkMenu.copyFile')}
                </StyledDropdownMenuItem>
                <StyledDropdownMenuItem onSelect={copyPath}>
                  <IconGap />
                  {t('common.copyPath')}
                </StyledDropdownMenuItem>
                <StyledDropdownMenuItem onSelect={() => onReveal(actionTarget)}>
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
                <IconGap />
                {t('linkMenu.copyImage')}
              </StyledDropdownMenuItem>
            ) : (
              <>
                <StyledDropdownMenuItem onSelect={() => onOpenUrlInAppBrowser(shown.target, shown.sessionId)}>
                  <IconGap />
                  {t('linkMenu.openInAppBrowser')}
                </StyledDropdownMenuItem>
                <StyledDropdownMenuItem onSelect={() => onOpenUrlInSystemBrowser(shown.target)}>
                  <IconGap />
                  {t('linkMenu.openInSystemBrowser')}
                </StyledDropdownMenuItem>
                {shown.image && (
                  <StyledDropdownMenuItem onSelect={() => onCopyImageUrl(shown.target)}>
                    <IconGap />
                    {t('linkMenu.copyImage')}
                  </StyledDropdownMenuItem>
                )}
                {/* Last, where every menu keeps the address it was opened on. */}
                <StyledDropdownMenuItem onSelect={() => copyAddress(shown.target)}>
                  <IconGap />
                  {t('linkMenu.copyLinkAddress')}
                </StyledDropdownMenuItem>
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
