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
import { routeFileOpen, type FileLinkMenuState } from '@/components/app-shell/file-link-menu'
import { mediaKindOfFile } from '@craft-agent/shared/media/file-kind'
import { getLanguageFromPath } from '@/lib/file-utils'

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
 * A cut (`.reel`), opened by the timeline editor.
 *
 * The document is read and written by that surface itself, so there is no content to carry here —
 * only the path, which is also the cut's identity.
 */
interface ReelPreview {
  type: 'reel'
  filePath: string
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
  | ReelPreview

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
  readFile: (path: string) => Promise<string>
  /** Read file as data URL (for image previews) */
  readFileDataUrl: (path: string) => Promise<string>
  /** Read file as binary (Uint8Array) for PDF previews via react-pdf */
  readFileBinary: (path: string) => Promise<Uint8Array>
  /**
   * Offer choices when a file link is clicked (FileLinkActionMenu); ⌥-click opens the file directly.
   * Off in the Web UI, which can't open or reveal local files, so links keep the direct behavior.
   */
  fileLinkMenu: boolean
}

// ── Hook return type ───────────────────────────────────────────────────────────

interface LinkInterceptorResult {
  /** Replacement for App.tsx handleOpenFile — a file-link click opens the menu, anything else classifies and routes */
  handleOpenFile: (path: string, click?: FileLinkClick) => void
  /** Replacement for App.tsx handleOpenUrl — always opens externally */
  handleOpenUrl: (url: string, sessionId?: string) => void
  /** Open file directly in external app, bypassing classification/preview */
  openFileExternal: (path: string) => void
  /** Preview the file in-app when its type has a preview, else open it externally (no menu) */
  previewFile: (path: string) => void
  /** Reveal a file in the system file manager */
  showInFolder: (path: string) => void
  /** The open file-link menu, drives FileLinkActionMenu in App.tsx */
  fileLinkMenu: FileLinkMenuState | null
  /** Close the file-link menu */
  closeFileLinkMenu: () => void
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
  const [fileLinkMenu, setFileLinkMenu] = useState<FileLinkMenuState | null>(null)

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
  const previewFile = useCallback(async (path: string) => {
    const media = mediaKindOfFile(path)
    if (media) {
      setPreviewState({ type: media, filePath: path })
      return
    }

    const classification = classifyFile(path)

    if (!classification.canPreview || !classification.type) {
      // No preview available — open in default external app
      optionsRef.current.openFileExternal(path)
      return
    }

    const type = classification.type

    // For image/pdf: set state immediately — the overlay handles its own async loading
    if (type === 'image' || type === 'pdf') {
      setPreviewState({ type, filePath: path })
      return
    }

    // A cut is a timeline, not text: the editor loads and saves the document itself.
    if (type === 'reel') {
      setPreviewState({ type: 'reel', filePath: path })
      return
    }

    // A workbook is a zip the editor reads itself; there is no text to carry into the window.
    if (type === 'xmind') {
      setPreviewState({ type: 'xmind', filePath: path })
      return
    }

    // For office documents: same, for the same reason — the editor loads its own bytes.
    if (type === 'office') {
      const app = officeAppFor(path)
      if (!app) {
        optionsRef.current.openFileExternal(path)
        return
      }
      setPreviewState({ type: 'office', filePath: path, app })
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
      const content = await optionsRef.current.readFile(path)
      const state = buildInitialTextState(type, path)
      setPreviewState({ ...state, content } as FilePreviewState)
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to read file'
      const state = buildInitialTextState(type, path)
      setPreviewState({ ...state, content: '', error: errorMsg } as FilePreviewState)
    }
  }, []) // Stable: uses optionsRef

  /**
   * Main entry point for file opens. A click on a file link (`click` set) opens the file-link
   * menu next to the link, or with ⌥ held opens the file in its default app. Every other caller
   * (session files, attachments, folders) and the Web UI get the direct open.
   */
  const handleOpenFile = useCallback((path: string, click?: FileLinkClick) => {
    const route = routeFileOpen(click, optionsRef.current.fileLinkMenu)
    if (route.kind === 'menu') {
      setFileLinkMenu({ path, anchor: route.anchor })
    } else if (route.kind === 'external') {
      void optionsRef.current.openFileExternal(path)
    } else {
      void previewFile(path)
    }
  }, [previewFile])

  const closeFileLinkMenu = useCallback(() => {
    setFileLinkMenu(null)
  }, [])

  const showInFolder = useCallback((path: string) => {
    void optionsRef.current.showInFolder(path)
  }, []) // Stable: uses optionsRef

  /** Open file directly in external app, bypassing classification/preview.
   * Used by overlay header badges — when already viewing a file, "Open" should launch the editor. */
  const openFileExternal = useCallback((path: string) => {
    optionsRef.current.openFileExternal(path)
  }, []) // Stable: uses optionsRef

  /**
   * A URL is handed to the app, which decides where it opens: a page goes to the workspace's
   * browser window by default (the person's setting, read there), the system browser when they
   * asked for that, and the shell opener for anything that is not a page. This hook only
   * carries the click.
   */
  const handleOpenUrl = useCallback((url: string, sessionId?: string) => {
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
    return optionsRef.current.readFileDataUrl(path)
  }, []) // Stable: uses optionsRef

  /** Stable reference to readFileBinary for PDF overlay */
  const readFileBinary = useCallback((path: string) => {
    return optionsRef.current.readFileBinary(path)
  }, []) // Stable: uses optionsRef

  return {
    handleOpenFile,
    handleOpenUrl,
    openFileExternal,
    previewFile,
    showInFolder,
    fileLinkMenu,
    closeFileLinkMenu,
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
    case 'reel':
      return { type: 'reel', filePath: path }
    default:
      // Should never happen — image/pdf are set before this is called.
      return { type: 'text', filePath: path, content: null }
  }
}
