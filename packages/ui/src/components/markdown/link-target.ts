import { isFilePathTarget } from './linkify'

export type ResolvedMarkdownLinkTarget =
  | { kind: 'file'; path: string }
  | { kind: 'url'; url: string }

function normalizeFileUrlPath(path: string): string {
  return /^\/[A-Za-z]:\//.test(path) ? path.slice(1) : path
}

/**
 * Percent-decode a bare file path so a link destination with %20 (the only
 * CommonMark-legal way to encode a space in a bare destination) resolves to the
 * real on-disk path. No-op when there's no '%'; falls back to the raw string if
 * the value isn't valid percent-encoding (#944).
 */
export function decodeFilePath(path: string): string {
  if (!path.includes('%')) return path
  try {
    return decodeURIComponent(path)
  } catch {
    return path
  }
}

function resolveFileUrlPath(target: string): string | null {
  if (!/^file:/i.test(target)) return null

  try {
    const parsed = new URL(target)
    if (parsed.protocol !== 'file:') return null

    const pathname = decodeURIComponent(parsed.pathname || '')
    if (!pathname && !parsed.hostname) return null

    if (parsed.hostname) {
      const hostname = decodeURIComponent(parsed.hostname)
      return normalizeFileUrlPath(`//${hostname}${pathname}`)
    }

    return normalizeFileUrlPath(pathname)
  } catch {
    return null
  }
}

/**
 * Resolve markdown link targets for click dispatch.
 *
 * - Raw filesystem paths are routed through onFileClick
 * - Explicit file:// URLs are normalized to filesystem paths and also routed through onFileClick
 * - Everything else is treated as a URL and routed through onUrlClick
 */
export function resolveMarkdownLinkTarget(target: string): ResolvedMarkdownLinkTarget {
  const trimmed = target.trim()

  const fileUrlPath = resolveFileUrlPath(trimmed)
  if (fileUrlPath) {
    return { kind: 'file', path: fileUrlPath }
  }

  if (isFilePathTarget(trimmed)) {
    return { kind: 'file', path: decodeFilePath(trimmed) }
  }

  return { kind: 'url', url: trimmed }
}

/**
 * Backward-compatible classifier for tests and existing callers that only need the kind.
 */
export function classifyMarkdownLinkTarget(target: string): 'file' | 'url' {
  return resolveMarkdownLinkTarget(target).kind
}

/**
 * A click on a file link.
 *
 * A left click opens the file; a right click asks for the file's menu, drawn at the pointer. The
 * two are separate gestures, so the choice of *how* to open is a menu the person summoned, not
 * something a plain click has to step through.
 */
export interface FileLinkClick {
  /** Pointer position in viewport pixels — where the menu opens. */
  x: number
  y: number
  /** `left` opens the file, `right` opens the file's menu. */
  button: 'left' | 'right'
  /**
   * What the link points at, when the caller already knows. A tree row knows a folder from a
   * file; a path inside a message does not, and is treated as a file.
   */
  kind?: 'file' | 'directory'
  /**
   * The gesture was on a picture. True only for a URL, where it means the menu can also copy the
   * image itself, not just open its address.
   */
  image?: boolean
  /**
   * The address is a picture the page already holds (`data:`/`blob:`). It has nowhere to open, so
   * its menu is "copy the picture" and nothing else.
   */
  inline?: boolean
  /**
   * Whether a plain left click at this target opens a preview.
   *
   * A menu shown where a left click does something else — an editor's editing face, a file that
   * is already open in a preview, a page's own link — must not offer "Preview": the row would
   * promise a gesture the left button does not perform. Absent means the host did not say, which
   * the menu reads as yes.
   */
  preview?: boolean
  /**
   * Open the file straight in its editor when the host offers preview and edit as two faces
   * (the timeline preview's edit button). Ignored for types with only one face.
   */
  edit?: boolean
  /**
   * The link the clicked node sits inside, when it is not the node itself — an image wrapped in
   * `<a>`. Chrome shows both subjects in one menu; this is the second one.
   */
  link?:
    | { kind: 'file'; path: string }
    | { kind: 'url'; url: string }
}

/**
 * Opens a local file. `click` is set only when the request comes from clicking a file link, so a
 * host can keep its direct behavior for every other caller.
 */
export type FileOpenHandler = (path: string, click?: FileLinkClick) => void

/** The parts of a pointer event that the two describer functions read. */
export interface FileLinkClickEvent {
  clientX: number
  clientY: number
}

/** A plain click: open the file. */
export function describeFileLinkClick(event: FileLinkClickEvent): FileLinkClick {
  return { x: event.clientX, y: event.clientY, button: 'left' }
}

/**
 * A right click: the host shows the file's menu at the pointer.
 *
 * `preview: false` says a left click here does not preview — the menu then leaves the "Preview"
 * row out instead of offering something the other button cannot do.
 */
export function describeFileContextMenu(
  event: FileLinkClickEvent,
  kind: 'file' | 'directory' = 'file',
  options?: { preview?: boolean },
): FileLinkClick {
  return { x: event.clientX, y: event.clientY, button: 'right', kind, preview: options?.preview }
}
