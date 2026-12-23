/**
 * FullscreenOverlayBaseHeader - Header component for fullscreen overlays
 *
 * Builds a badge row from structured props (typeBadge, filePath, title, subtitle).
 * The file path badge has a dual-trigger menu:
 * - Left-click → Radix DropdownMenu with "Open" / "Reveal in {file manager}"
 * - Right-click → Radix ContextMenu with the same items
 *
 * Both menus share one internal items array, just wrapped differently.
 * onOpenFileExternal and onRevealInFinder come from PlatformContext — no per-overlay callbacks.
 */

import { useState, useCallback, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import * as ContextMenu from '@radix-ui/react-context-menu'
import { AppWindow, Check, Copy, ExternalLink, FolderOpen, type LucideIcon } from 'lucide-react'
import { PreviewHeader, PreviewHeaderBadge, type PreviewBadgeVariant } from '../ui/PreviewHeader'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  StyledDropdownMenuContent,
  StyledDropdownMenuItem,
} from '../ui/StyledDropdown'
import { usePlatform } from '../../context/PlatformContext'
import { classifyFile } from '../../lib/file-classification'
import { cn } from '../../lib/utils'

/** Structured type badge — tool/format indicator (e.g. "Read", "Image", "Bash") */
export interface OverlayTypeBadge {
  icon: LucideIcon
  label: string
  variant?: PreviewBadgeVariant
}

export interface FullscreenOverlayBaseHeaderProps {
  /** Close handler — shows X button in header */
  onClose: () => void
  /** Type badge — tool/format indicator */
  typeBadge?: OverlayTypeBadge
  /** File path — shows dual-trigger menu badge with "Open" + "Reveal in {file manager}" */
  filePath?: string
  /** Title — displayed as a badge. Fallback when no file path. */
  title?: string
  /** Click handler for the title badge */
  onTitleClick?: () => void
  /** Subtitle — extra info badge (e.g. "Lines 1-50 of 200") */
  subtitle?: string
  /** Right-side actions (e.g. diff controls) */
  headerActions?: ReactNode
  /** When provided, renders a built-in copy button (matching close button style) */
  copyContent?: string
  /**
   * The generic Open's browser behaviour, when this file has one.
   *
   * "Open" is the ambiguous row: for an HTML page it means "open it where I usually open pages",
   * which is the person's link setting — the app's browser window or their own. The two explicit
   * rows below say where without asking that setting.
   *
   * In the menu rather than in the header's action row because it belongs to the **file**, not to
   * the window: where a document goes is answered in one place, and a page — which can also be
   * *read* by a browser — is the only one that has more than one answer there. As a header button
   * it competed for space with the actions that belong to what is on screen (edit, source, page count).
   */
  onOpenInBrowser?: (filePath: string) => void
}

/**
 * Truncates a file path to show just the filename for display in the badge.
 * Full path is available via tooltip.
 */
function displayPath(filePath: string): string {
  const parts = filePath.split(/[\\/]/)
  const name = parts.pop() || filePath
  return name
}

// ============================================================================
// Shared context menu styling — matches StyledDropdown's popover-styled look
// ============================================================================

const contextMenuContentClasses = cn(
  'popover-styled z-dropdown min-w-40 overflow-hidden p-1',
  'w-fit font-sans whitespace-nowrap text-xs flex flex-col gap-0.5',
  'animate-in fade-in-0 zoom-in-95'
)

const contextMenuItemClasses = cn(
  'relative flex cursor-default items-center gap-2 px-2 py-1.5 text-sm outline-hidden select-none',
  '[&_svg]:pointer-events-none [&_svg]:shrink-0',
  'pr-4 rounded-[4px] hover:bg-foreground/[0.03] focus:bg-foreground/[0.03]',
  '[&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:shrink-0'
)

// ============================================================================
// FilePathBadge — badge with dual-trigger menu (dropdown + context menu)
// ============================================================================

interface FilePathBadgeProps {
  filePath: string
  /** The generic Open's browser behaviour, when this file has one — see the header's prop. */
  onOpenInBrowser?: (filePath: string) => void
}

/**
 * FilePathBadge - Badge that opens a menu on both left-click and right-click.
 *
 * Implementation: Wraps a Radix DropdownMenu (left-click trigger) inside a
 * Radix ContextMenu (right-click trigger). Both render the same menu items.
 * Uses onOpenFileExternal (not onOpenFile) from PlatformContext — when already
 * viewing a file in an overlay, "Open" should launch the system editor directly,
 * not re-trigger the in-app preview interceptor.
 */
function FilePathBadge({ filePath, onOpenInBrowser }: FilePathBadgeProps) {
  const { t } = useTranslation()
  const {
    onOpenFileExternal,
    onOpenFileInWindow,
    onOpenFileInAppBrowser,
    onOpenFileInSystemBrowser,
    onCopyFile: onCopyFileAction,
    onRevealInFinder,
  } = usePlatform()
  const revealLabel = t('chat.showInFileManager')
  const appBrowserLabel = t('preview.openInAppBrowser')
  const systemBrowserLabel = t('preview.openInSystemBrowser')

  /**
   * The vague row. When this file can be a page, the person's link setting is what "open" means —
   * the app's browser window or their own; without one, the default application is the answer.
   */
  const handleOpen = useCallback(() => {
    if (onOpenInBrowser) {
      onOpenInBrowser(filePath)
      return
    }
    onOpenFileExternal?.(filePath)
  }, [onOpenInBrowser, onOpenFileExternal, filePath])

  const handleOpenInWindow = useCallback(() => {
    onOpenFileInWindow?.(filePath)
  }, [onOpenFileInWindow, filePath])

  const handleCopyFile = useCallback(() => {
    onCopyFileAction?.(filePath)
  }, [onCopyFileAction, filePath])

  const handleReveal = useCallback(() => {
    onRevealInFinder?.(filePath)
  }, [onRevealInFinder, filePath])

  const handleAppBrowser = useCallback(() => {
    onOpenFileInAppBrowser?.(filePath)
  }, [onOpenFileInAppBrowser, filePath])

  const handleSystemBrowser = useCallback(() => {
    onOpenFileInSystemBrowser?.(filePath)
  }, [onOpenFileInSystemBrowser, filePath])

  /**
   * The system-browser row is for an HTML document: that is the kind of file a browser opens.
   * Anything else — a picture, a clip, a PDF, a folder — is handed to the app the OS associates
   * with it, which is not the system browser, so the row would be mislabelled.
   */
  const opensInSystemBrowser = !!onOpenFileInSystemBrowser && classifyFile(filePath).type === 'html'

  /**
   * Put the path itself on the clipboard.
   *
   * Every preview has one — the badge only exists because there is a file — so this row is always
   * here, and it is the one action a host needs nothing for.
   */
  const handleCopyPath = useCallback(() => {
    void navigator.clipboard.writeText(filePath).catch(() => undefined)
  }, [filePath])

  const canOpen = !!(onOpenFileExternal || onOpenInBrowser)

  const dropdownItems = (
    <>
      {canOpen && (
        <StyledDropdownMenuItem onSelect={handleOpen}>
          <ExternalLink />
          {t('common.open')}
        </StyledDropdownMenuItem>
      )}
      {onOpenFileInWindow && (
        <StyledDropdownMenuItem onSelect={handleOpenInWindow}>
          <AppWindow />
          {t('preview.openInWindow')}
        </StyledDropdownMenuItem>
      )}
      {onOpenFileInAppBrowser && (
        <StyledDropdownMenuItem onSelect={handleAppBrowser}>
          {appBrowserLabel}
        </StyledDropdownMenuItem>
      )}
      {opensInSystemBrowser && (
        <StyledDropdownMenuItem onSelect={handleSystemBrowser}>
          {systemBrowserLabel}
        </StyledDropdownMenuItem>
      )}
      {onCopyFileAction && (
        <StyledDropdownMenuItem onSelect={handleCopyFile}>
          {t('linkMenu.copyFile')}
        </StyledDropdownMenuItem>
      )}
      <StyledDropdownMenuItem onSelect={handleCopyPath}>
        {t('common.copyPath')}
      </StyledDropdownMenuItem>
      {onRevealInFinder && (
        <StyledDropdownMenuItem onSelect={handleReveal}>
          <FolderOpen />
          {revealLabel}
        </StyledDropdownMenuItem>
      )}
    </>
  )

  /**
   * A row with no icon keeps the icon's column.
   *
   * The left-click menu is covered by the shared alignment rule, but these items are raw Radix
   * items (this package cannot import the app's menu wrappers), so the spacer is drawn here: same
   * width as the 3.5 icons beside it, so every label starts at the same place.
   */
  const iconSpacer = <span aria-hidden className="h-3.5 w-3.5 shrink-0" />

  const contextItems = (
    <>
      {canOpen && (
        <ContextMenu.Item className={contextMenuItemClasses} onSelect={handleOpen}>
          <ExternalLink />
          {t('common.open')}
        </ContextMenu.Item>
      )}
      {onOpenFileInWindow && (
        <ContextMenu.Item className={contextMenuItemClasses} onSelect={handleOpenInWindow}>
          <AppWindow />
          {t('preview.openInWindow')}
        </ContextMenu.Item>
      )}
      {onOpenFileInAppBrowser && (
        <ContextMenu.Item className={contextMenuItemClasses} onSelect={handleAppBrowser}>
          {iconSpacer}
          {appBrowserLabel}
        </ContextMenu.Item>
      )}
      {opensInSystemBrowser && (
        <ContextMenu.Item className={contextMenuItemClasses} onSelect={handleSystemBrowser}>
          {iconSpacer}
          {systemBrowserLabel}
        </ContextMenu.Item>
      )}
      {onCopyFileAction && (
        <ContextMenu.Item className={contextMenuItemClasses} onSelect={handleCopyFile}>
          {iconSpacer}
          {t('linkMenu.copyFile')}
        </ContextMenu.Item>
      )}
      <ContextMenu.Item className={contextMenuItemClasses} onSelect={handleCopyPath}>
        {iconSpacer}
        {t('common.copyPath')}
      </ContextMenu.Item>
      {onRevealInFinder && (
        <ContextMenu.Item className={contextMenuItemClasses} onSelect={handleReveal}>
          <FolderOpen />
          {revealLabel}
        </ContextMenu.Item>
      )}
    </>
  )

  const display = displayPath(filePath)

  // Wrap: DropdownMenu (left-click) owns the badge, and the ContextMenu trigger wraps the
  // DropdownMenuTrigger — not the DropdownMenu root. A Radix Root renders no element, so a
  // trigger cloning it would have nowhere to put its handlers, which is why right-click used to
  // open nothing at all.
  return (
    <DropdownMenu>
      <ContextMenu.Root>
        <ContextMenu.Trigger asChild>
          <DropdownMenuTrigger asChild>
            {/* Badge that responds to left-click (dropdown) and right-click (context menu) */}
            <button
              className={cn(
                'flex items-center gap-1.5 h-[26px] px-2.5 rounded-[6px]',
                'font-sans text-[13px] font-medium text-foreground/70',
                'bg-background shadow-minimal',
                'min-w-0 cursor-pointer group'
              )}
              title={filePath}
            >
              <span className="truncate group-hover:underline">{display}</span>
            </button>
          </DropdownMenuTrigger>
        </ContextMenu.Trigger>
        <ContextMenu.Portal>
          {/* Same layer as the left-click menu. A preview is always a fullscreen overlay
              (`--z-fullscreen`), and the menu portals to `document.body` — left at the default
              `z-dropdown` it opened *behind* the overlay and could not be seen at all. */}
          <ContextMenu.Content
            className={contextMenuContentClasses}
            style={{ zIndex: 'var(--z-floating-menu, 400)' }}
          >
            {contextItems}
          </ContextMenu.Content>
        </ContextMenu.Portal>
      </ContextMenu.Root>
      <StyledDropdownMenuContent sideOffset={6} align="center" style={{ zIndex: 'var(--z-floating-menu, 400)' }}>
        {dropdownItems}
      </StyledDropdownMenuContent>
    </DropdownMenu>
  )
}

// ============================================================================
// FullscreenOverlayBaseHeader
// ============================================================================

export function FullscreenOverlayBaseHeader({
  onClose,
  typeBadge,
  filePath,
  title,
  onTitleClick,
  subtitle,
  headerActions,
  copyContent,
  onOpenInBrowser,
}: FullscreenOverlayBaseHeaderProps) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)

  const handleCopy = useCallback(async () => {
    if (!copyContent) return
    try {
      await navigator.clipboard.writeText(copyContent)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error('Failed to copy:', err)
    }
  }, [copyContent])

  // Built-in copy button + any custom header actions, rendered in PreviewHeader's right actions area
  const rightActions = (
    <>
      {copyContent != null && (
        <button
          onClick={handleCopy}
          className={cn(
            'p-1.5 rounded-[6px] bg-background shadow-minimal cursor-pointer',
            'opacity-70 hover:opacity-100 transition-opacity',
            'focus:outline-none focus-visible:ring-1 focus-visible:ring-ring'
          )}
          title={copied ? t('common.copied') : t('common.copyAll')}
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
        </button>
      )}
      {headerActions}
    </>
  )

  return (
    <PreviewHeader onClose={onClose} height={48} rightActions={rightActions}>
      {typeBadge && (
        <PreviewHeaderBadge
          icon={typeBadge.icon}
          label={typeBadge.label}
          variant={typeBadge.variant}
        />
      )}
      {filePath ? (
        <FilePathBadge filePath={filePath} onOpenInBrowser={onOpenInBrowser} />
      ) : title ? (
        <PreviewHeaderBadge label={title} onClick={onTitleClick} shrinkable />
      ) : null}
      {subtitle && <PreviewHeaderBadge label={subtitle} />}
    </PreviewHeader>
  )
}
