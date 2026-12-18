/**
 * useLinkInterceptor - Centralized hook for intercepting file/URL open requests.
 *
 * Replaces the old handleOpenFile/handleOpenUrl in App.tsx that always opened externally.
 * Now classifies file types and decides what a click means: an in-app preview overlay, the
 * workspace's browser window, or the default external application.
 *
 * Architecture:
 *   Markdown click → PlatformContext → App.tsx → useLinkInterceptor
 *     ├── canPreview? → set previewState (renders overlay in App.tsx)
 *     └── else? → electronAPI.openFile (opens externally)
 *
 *   URL click → the app's own `openUrl` (App.tsx): a browser address opens in the workspace's
 *   browser window, the system browser when the person asked for that — the same switch — and
 *   the shell opener for everything that is not one.
 *
 * An `.html` file is a preview like any other and gets the same treatment: read here, drawn in
 * the window that draws HTML. Opening it for real — in a browser, as a tab at its own address —
 * is a button in that window's own header, not this decision: a click says "show me this file",
 * nothing more.
 *
 * Uses refs for options to keep returned callbacks referentially stable,
 * preventing unnecessary re-renders of consumers (AppShellContext, PlatformProvider).
 */

import { useState, useCallback, useRef, useEffect } from 'react'
import { classifyFile, officeAppFor, type FileLinkClick, type FilePreviewType } from '@craft-agent/ui'
import { routeLinkOpen, type LinkMenuState } from '@/components/app-shell/link-menu'
import { mediaKindOfFile } from '@craft-agent/shared/media/file-kind'
import { getLanguageFromPath } from '@/lib/file-utils'
import { isPathConfirmed, markPathConfirmed } from '@/lib/confirmed-read-paths'
import type { PathCheckResult } from '../../shared/types'

// ── Preview state types ────────────────────────────────────────────────────────
// Each variant carries the data needed to render its specific overlay.
// For text-based files (code, markdown, json, text), content starts as null
// while the file is being read, then gets populated.

interface ImagePreview {
  type: 'image'
  filePath: string
}

/**
 * A clip or a recording, drawn by the player in a full window.
 *
 * `classifyFile` leaves these to the system for a plain click, because a path in a document is
 * usually "show me this in my own player". A click here is the app's own preview request, so the
 * media kind is decided first and the window plays it itself.
 */
interface VideoPreview {
  type: 'video'
  filePath: string
}

interface AudioPreview {
  type: 'audio'
  filePath: string
}

interface PDFPreview {
  type: 'pdf'
  filePath: string
}

interface CodePreview {
  type: 'code'
  filePath: string
  content: string | null
  language: string
  error?: string
}

interface MarkdownPreview {
  type: 'markdown'
  filePath: string
  content: string | null
  error?: string
}

interface JSONPreview {
  type: 'json'
  filePath: string
  content: string | null
  error?: string
}

interface TextPreview {
  type: 'text'
  filePath: string
  content: string | null
  error?: string
}

interface DrawioPreview {
  type: 'drawio'
  filePath: string
  /** The document, read before the window opens — the viewer draws what it is handed. */
  content: string | null
  error?: string
}

/**
 * A `.xmind` workbook, opened by the mind-map editor.
 *
 * The editor reads the zip itself (the file is binary), so this state carries only the path.
 */
interface XmindPreview {
  type: 'xmind'
  filePath: string
}

/**
 * An HTML file, read before the window opens for the same reason a diagram is: the window draws
 * what it is handed rather than fetching it, and a file that cannot be read has an error to show
 * instead of an empty box.
 */
interface HTMLPreview {
  type: 'html'
  filePath: string
  content: string | null
  error?: string
}

/**
 * A Word/Excel/PowerPoint document, opened by the vendored editor in an overlay.
 *
 * The bytes are *not* read here: the editor fetches its own document through the frame's
 * bridge, and reading a 30 MB workbook into React state only to hand it back would be a copy
 * for nothing.
 */
interface OfficePreview {
  type: 'office'
  filePath: string
  /** Which editor bundle opens it — `officeAppFor` decided. */
  app: 'docs' | 'sheets' | 'slides'
}

/**
 * A timeline source (`index.tlml.html`), opened by the timeline editor.
 *
 * The document is read and written by that surface itself, so there is no content to carry here —
 * only the path, which is also the cut's identity.
 */
interface TimelinePreview {
  type: 'timeline'
  filePath: string
  /** The face to open on: the playable page (default), or the editor a card's edit button asked for. */
  initialMode?: 'preview' | 'edit'
}

export type FilePreviewState =
  | ImagePreview
  | VideoPreview
  | AudioPreview
  | PDFPreview
  | CodePreview
  | MarkdownPreview
  | JSONPreview
  | TextPreview
  | DrawioPreview
  | XmindPreview
  | HTMLPreview
  | OfficePreview
  | TimelinePreview

// ── Hook options ───────────────────────────────────────────────────────────────
// Callbacks injected by App.tsx so the hook doesn't depend on window.electronAPI directly.

interface LinkInterceptorOptions {
  /** Open file in default external application (e.g., VS Code) */
  openFileExternal: (path: string) => Promise<void>
  /** Open URL in default browser. `sessionId` is the conversation the click came from, when known. */
  openUrl: (url: string, sessionId?: string) => Promise<void>
  /** Reveal file in system file manager */
  showInFolder: (path: string) => Promise<void>
  /** Read file as UTF-8 text (for code, markdown, json, text and html previews) */
  readFile: (path: string, trusted?: boolean) => Promise<string>
  /** Read file as data URL (for image previews) */
  readFileDataUrl: (path: string, trusted?: boolean) => Promise<string>
  /** Read file as binary (Uint8Array) for PDF previews via react-pdf */
  readFileBinary: (path: string, trusted?: boolean) => Promise<Uint8Array>
  /** Whether a path may be read, whether it exists, and whether it is a folder */
  checkFilePath: (path: string) => Promise<PathCheckResult>
  /** Ask the person whether to preview a path the boundary refused */
  confirmPreview: (path: string, reason: 'sensitive' | 'outside' | 'other') => boolean | Promise<boolean>
  /** The path a click named is not on disk; the host tells the person instead of opening nothing. */
  onPathMissing: (path: string) => void
  /**
   * Whether a right click on a file or URL may open the link menu (`LinkActionMenu`).
   * Off in the Web UI, which can't open or reveal local files and leaves links to the browser.
   */
  linkMenu: boolean
}

// ── Hook return type ───────────────────────────────────────────────────────────

interface LinkInterceptorResult {
  /** Replacement for App.tsx handleOpenFile — a click previews, a right click opens the file menu */
  handleOpenFile: (path: string, click?: FileLinkClick) => void
  /** Replacement for App.tsx handleOpenUrl — a click opens, a right click opens the link menu */
  handleOpenUrl: (url: string, sessionId?: string, click?: FileLinkClick) => void
  /** Open file directly in external app, bypassing classification/preview */
  openFileExternal: (path: string) => void
  /** Preview the file in-app when its type has a preview, else open it externally (no menu) */
  previewFile: (path: string, options?: { mode?: 'preview' | 'edit' }) => void
  /** Reveal a file in the system file manager */
  showInFolder: (path: string) => void
  /** The open file/URL menu, drives LinkActionMenu in App.tsx */
  linkMenu: LinkMenuState | null
  /** Open the menu for selected text — the app's own "copy", at the pointer. */
  openTextMenu: (
    text: string,
    x: number,
    y: number,
    options?: { editable?: boolean; html?: string; inFrame?: boolean },
  ) => void
  /** Close the link menu */
  closeLinkMenu: () => void
  /** Current preview state, drives which overlay renders in App.tsx */
  previewState: FilePreviewState | null
  /** Close the preview overlay */
  closePreview: () => void
  /** Open the currently previewed file in external app */
  openCurrentExternal: () => void
  /** Reveal the currently previewed file in system file manager */
  revealCurrentInFinder: () => void
  /** Read file as data URL — passed to image overlays as their loader */
  readFileDataUrl: (path: string) => Promise<string>
  /** Read file as binary — passed to PDF overlays for react-pdf */
  readFileBinary: (path: string) => Promise<Uint8Array>
}

// ── Hook implementation ────────────────────────────────────────────────────────

export function useLinkInterceptor(options: LinkInterceptorOptions): LinkInterceptorResult {
  const [previewState, setPreviewState] = useState<FilePreviewState | null>(null)
  const [linkMenu, setLinkMenu] = useState<LinkMenuState | null>(null)

  // Use refs for options so callbacks remain referentially stable.
  // Without this, every render creates a new options object → new callbacks → cascading
  // re-renders of AppShellContext and PlatformProvider consumers.
  const optionsRef = useRef(options)
  useEffect(() => { optionsRef.current = options }, [options])

  // Also track previewState in a ref for the openCurrentExternal/revealCurrentInFinder
  // callbacks, so they don't need previewState in their dependency array.
  const previewStateRef = useRef(previewState)
  useEffect(() => { previewStateRef.current = previewState }, [previewState])

  /**
   * Main entry point for file link clicks.
   * Classifies the file by extension, then either opens a preview overlay or falls back to
   * opening externally.
   *
   * Reads the content BEFORE showing the overlay — local filesystem reads are near-instant, so
   * no loading state is needed. This avoids null-content issues in overlay components
   * (e.g., @uiw/react-json-view crashes on null value), and a diagram or HTML is read here for
   * the same reason: the window draws what it is handed, it does not open the file itself.
   */
  const previewFile = useCallback(async (path: string, options?: { mode?: 'preview' | 'edit' }) => {
    // The path may have come from a message rather than from a picker: one probe answers whether
    // anything is there, whether it is a folder, and whether it is past the read boundary.
    let verdict: PathCheckResult | null = null
    try {
      verdict = await optionsRef.current.checkFilePath(path)
    } catch {
      // An unanswered probe leaves the decision to the read/open below, which reports failures.
    }

    // The path the host will actually use: a Windows shell's `/c/…`, a `~`, or a relative name is
    // resolved at this boundary once, and everything below — preview, open, confirm, the path the
    // overlay copies — is that path, not the spelling the message happened to use.
    const filePath = verdict?.path ?? path

    if (verdict && !verdict.exists) {
      optionsRef.current.onPathMissing(filePath)
      return
    }

    // A folder is opened, not previewed: there is nothing to read, and the system's own answer for
    // a folder is the file manager. The open carries its own boundary confirmation.
    if (verdict?.isDirectory) {
      optionsRef.current.openFileExternal(filePath)
      return
    }

    // Reading past the boundary is the person's decision, asked once; the same answer is remembered
    // and shared with every other way of opening the file.
    if (verdict && !verdict.ok && verdict.reason !== 'other' && !isPathConfirmed(filePath)) {
      const confirmed = await optionsRef.current.confirmPreview(filePath, verdict.reason)
      if (!confirmed) return
      markPathConfirmed(filePath)
    }
    const trusted = isPathConfirmed(filePath)

    const media = mediaKindOfFile(filePath)
    if (media) {
      setPreviewState({ type: media, filePath })
      return
    }

    const classification = classifyFile(filePath)

    if (!classification.canPreview || !classification.type) {
      // No preview available — open in default external app
      optionsRef.current.openFileExternal(filePath)
      return
    }

    const type = classification.type

    // For image/pdf: set state immediately — the overlay handles its own async loading
    if (type === 'image' || type === 'pdf') {
      setPreviewState({ type, filePath })
      return
    }

    // A cut is a timeline, not text: the overlay loads its playable page or its editor itself.
    if (type === 'timeline') {
      setPreviewState({ type: 'timeline', filePath, ...(options?.mode === 'edit' ? { initialMode: 'edit' as const } : {}) })
      return
    }

    // A workbook is a zip the editor reads itself; there is no text to carry into the window.
    if (type === 'xmind') {
      setPreviewState({ type: 'xmind', filePath })
      return
    }

    // For office documents: same, for the same reason — the editor loads its own bytes.
    if (type === 'office') {
      const app = officeAppFor(filePath)
      if (!app) {
        optionsRef.current.openFileExternal(filePath)
        return
      }
      setPreviewState({ type: 'office', filePath, app })
      return
    }

    // A markdown document is read by the pane that draws and edits it (`MarkdownEditorPane` →
    // `useFileWriter`), so reading it here as well would only keep a second full copy of the file
    // in state that the window never uses — and read every large document twice.
    if (type === 'markdown') {
      setPreviewState({ type: 'markdown', filePath: path, content: null })
      return
    }

    // For text-based files: read content first, then show overlay with content ready.
    // Local filesystem reads are near-instant — no loading state needed.
    try {
      const content = await optionsRef.current.readFile(filePath, trusted)
      const state = buildInitialTextState(type, filePath)
      setPreviewState({ ...state, content } as FilePreviewState)
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to read file'
      const state = buildInitialTextState(type, filePath)
      setPreviewState({ ...state, content: '', error: errorMsg } as FilePreviewState)
    }
  }, []) // Stable: uses optionsRef

  /**
   * Main entry point for file opens. A plain click on a file link previews it (or hands it to the
   * system when its type has no preview); a right click opens the file's menu at the pointer.
   * Every other caller (session files, attachments, folders) and the Web UI get the direct open.
   */
  const handleOpenFile = useCallback((path: string, click?: FileLinkClick) => {
    const route = routeLinkOpen(click, optionsRef.current.linkMenu)

    if (route.kind === 'direct') {
      void previewFile(path, click?.edit ? { mode: 'edit' } : undefined)
      return
    }
    if (route.kind === 'none') return

    // A right click always draws the menu, even when nothing is at the path: the probe only
    // decides which actions can run. Copying the path and opening its folder still make sense for
    // a file that has been deleted, so those stay; opening it does not, so those are disabled.
    const { x, y } = route
    void (async () => {
      let verdict: PathCheckResult | null = null
      try {
        verdict = await optionsRef.current.checkFilePath(path)
      } catch {
        // No answer: draw the ordinary file menu; the actions report their own failures.
      }

      setLinkMenu({
        kind: 'file',
        // Left as the host gave it: the host that knows the session resolves a relative link
        // against the conversation's folder first. A server-side fallback would only guess.
        target: path,
        // What the host resolved it to, when it answered: the path the open actions use, and
        // therefore the one "Copy path" has to hand over.
        resolvedPath: verdict?.path,
        x,
        y,
        directory: verdict?.isDirectory === true || click?.kind === 'directory',
        missing: verdict?.exists === false,
        // Only a face whose left click previews gets the row; everywhere else the menu would
        // promise a gesture that button does not perform.
        preview: click?.preview !== false,
        link: click?.link,
      })
    })()
  }, [previewFile])

  const closeLinkMenu = useCallback(() => {
    setLinkMenu(null)
  }, [])

  /**
   * Selected text, in a frame React cannot see or one where nothing else claims the button: the
   * app's own menu, with copy — and cut/paste when the click was in an editable field, which is
   * why an empty selection is still a menu there.
   *
   * `html` is the same selection as markup: a paste into a rich editor then keeps the formatting
   * the page had, which is what the browser's own copy puts on the clipboard.
   */
  const openTextMenu = useCallback(
    (text: string, x: number, y: number, options?: { editable?: boolean; html?: string; inFrame?: boolean }) => {
      // An editable field opens its menu with nothing selected too: paste is about the caret.
      if (!text.trim() && !options?.editable) return
      setLinkMenu({ kind: 'text', text, x, y, editable: options?.editable, html: options?.html, inFrame: options?.inFrame })
    },
    [],
  )

  const showInFolder = useCallback((path: string) => {
    void optionsRef.current.showInFolder(path)
  }, []) // Stable: uses optionsRef

  /** Open file directly in external app, bypassing classification/preview.
   * Used by overlay header badges — when already viewing a file, "Open" should launch the editor. */
  const openFileExternal = useCallback((path: string) => {
    optionsRef.current.openFileExternal(path)
  }, []) // Stable: uses optionsRef

  /**
   * A URL click. A plain click is handed to the app, which decides where it opens: a page goes to
   * the workspace's browser window by default (the person's setting, read there), the system
   * browser when they asked for that, and the shell opener for anything that is not a page. A
   * right click opens the address's menu at the pointer.
   */
  const handleOpenUrl = useCallback((url: string, sessionId?: string, click?: FileLinkClick) => {
    const route = routeLinkOpen(click, optionsRef.current.linkMenu)

    if (route.kind === 'menu') {
      setLinkMenu({
        kind: 'url',
        target: url,
        x: route.x,
        y: route.y,
        sessionId,
        image: click?.image === true,
        inline: click?.inline === true,
        link: click?.link,
      })
      return
    }
    if (route.kind === 'none') return

    optionsRef.current.openUrl(url, sessionId)
  }, []) // Stable: uses optionsRef

  const closePreview = useCallback(() => {
    setPreviewState(null)
  }, [])

  /** Open the currently previewed file in external app (from overlay header) */
  const openCurrentExternal = useCallback(() => {
    const state = previewStateRef.current
    if (state) {
      optionsRef.current.openFileExternal(state.filePath)
    }
  }, []) // Stable: uses refs

  /** Reveal the currently previewed file in system file manager (from overlay header) */
  const revealCurrentInFinder = useCallback(() => {
    const state = previewStateRef.current
    if (state) {
      optionsRef.current.showInFolder(state.filePath)
    }
  }, []) // Stable: uses refs

  /** Stable reference to readFileDataUrl for overlay components */
  const readFileDataUrl = useCallback((path: string) => {
    return optionsRef.current.readFileDataUrl(path, isPathConfirmed(path))
  }, []) // Stable: uses optionsRef

  /** Stable reference to readFileBinary for PDF overlay */
  const readFileBinary = useCallback((path: string) => {
    return optionsRef.current.readFileBinary(path, isPathConfirmed(path))
  }, []) // Stable: uses optionsRef

  return {
    handleOpenFile,
    handleOpenUrl,
    openFileExternal,
    previewFile,
    showInFolder,
    linkMenu,
    openTextMenu,
    closeLinkMenu,
    previewState,
    closePreview,
    openCurrentExternal,
    revealCurrentInFinder,
    readFileDataUrl,
    readFileBinary,
  }
}

// ── Helpers ────────────────────────────────────────────────────────────────────

/**
 * Build the initial preview state for text-based file types.
 * Content is null initially (loading), and gets populated after async read.
 * HTML and a diagram are in here for the same reason as the text types: what they show is the
 * file's own text, read first.
 */
function buildInitialTextState(type: FilePreviewType, path: string): FilePreviewState {
  switch (type) {
    case 'code':
      return { type: 'code', filePath: path, content: null, language: getLanguageFromPath(path) }
    case 'markdown':
      return { type: 'markdown', filePath: path, content: null }
    case 'json':
      return { type: 'json', filePath: path, content: null }
    case 'text':
      return { type: 'text', filePath: path, content: null }
    case 'drawio':
      return { type: 'drawio', filePath: path, content: null }
    case 'xmind':
      return { type: 'xmind', filePath: path }
    case 'html':
      return { type: 'html', filePath: path, content: null }
    case 'timeline':
      return { type: 'timeline', filePath: path }
    default:
      // Should never happen — image/pdf are set before this is called.
      return { type: 'text', filePath: path, content: null }
  }
}
