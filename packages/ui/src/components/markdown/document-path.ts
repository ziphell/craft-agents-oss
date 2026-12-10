/**
 * Where a file named in a document comes from.
 *
 * A markdown document on disk can name a file beside it — `![](shots/cart.png)`, `[the flow](docs/checkout.md)`. * Outside this app that works: a markdown renderer resolves a relative destination against the
 * document's own folder. Inside, it does not — the destination reaches the app either as an
 * `<img src>`, which is resolved against the *renderer's* origin rather than the document's folder,
 * or as a file path handed straight to `onOpenFile`, which a relative path cannot satisfy (the app
 * opens absolute paths).
 *
 * So resolution is a fact about the document, not about the URL: the caller knows which folder the
 * document is in (`baseDir`), and this turns a relative destination into the absolute path the
 * host's file read takes. It is deliberately **only** the relative case — an `http(s)`/`data`
 * destination is already something a browser can fetch, and an absolute path or a `file:` URL is not
 * this shape, so those are left exactly as they were.
 *
 * Pictures and links are the same rule and therefore the same function: both name a file beside the
 * document, and a second implementation of "which folder is that relative to" would drift.
 *
 * Nothing here decides whether a read is allowed. The host's file read keeps its own boundary, and a
 * resolved path is still subject to it — resolving a `../` escape is precisely what that boundary is
 * for.
 */

import { decodeFilePath, resolveMarkdownLinkTarget } from './link-target'

/** The folder a file lives in, spelled the way the file's own path is spelled. */
export function documentDir(filePath: string): string {
  const cut = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'))
  return cut > 0 ? filePath.slice(0, cut) : filePath
}

/**
 * Whether a markdown destination names a file beside the document.
 *
 * False for everything a browser fetches on its own (`https:`, `data:`, …), for an absolute path
 * (`/…`, `C:\…`, `\\server\…`) and for a fragment: none of them means "beside the document", so none
 * of them is this function's business.
 */
function isRelativeDestination(src: string): boolean {
  if (src.startsWith('/') || src.startsWith('\\')) return false
  if (src.startsWith('#')) return false
  if (/^[A-Za-z]:[\\/]/.test(src)) return false
  if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(src)) return false
  return true
}

/**
 * The absolute path a relative destination names — or `null` when the destination is not one this
 * resolves.
 *
 * `null` is the whole answer for a document with no folder (a message in a conversation) and for a
 * destination that is already a URL; the caller then uses the destination as it is, which is what it
 * did before.
 */
export function resolveDocumentPath(
  baseDir: string | undefined,
  src: string | null | undefined,
): string | null {
  if (!baseDir || !src || !isRelativeDestination(src)) return null
  const separator = baseDir.includes('\\') ? '\\' : '/'
  return `${baseDir.replace(/[\\/]+$/, '')}${separator}${src}`
}

/**
 * The on-disk file an image destination names, when it names one.
 *
 * A relative destination is resolved against the document's folder; a rooted one or a `file:` URL
 * already names the file itself. Everything else (`http(s)`, `data:`) is a picture the browser
 * fetches, and has no file to offer a menu for.
 */
export function imageFilePath(baseDir: string | undefined, src: string | null | undefined): string | null {
  const local = resolveDocumentPath(baseDir, src)
  if (local) return local
  const trimmed = src?.trim()
  if (!trimmed) return null
  if (/^file:/i.test(trimmed)) {
    const target = resolveMarkdownLinkTarget(trimmed)
    return target.kind === 'file' ? target.path : null
  }
  // Markdown delivers a destination percent-encoded, so a Windows path written with backslashes
  // arrives as `C:%5CUsers…` — the same path, spelled the way a URI is.
  const decoded = decodeFilePath(trimmed)
  if (/^(?:\/|~[\\/]|[A-Za-z]:[\\/]|\\\\)/.test(decoded)) return decoded
  return null
}
