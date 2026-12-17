/**
 * The two ways a previewed page can be shown, as the sandbox each one needs.
 *
 * **A page with an address** (`file://`, its own file) runs its own scripts and its relative
 * references resolve against its folder. **A page drawn from text** (`srcDoc`, the fallback for a
 * host that cannot hand a file an address) has none of that: no scripts, nothing to resolve.
 *
 * The one thing a previewed page must never do is reach the app, and `allow-same-origin` is what
 * decides that. A frame with **both** it and `allow-scripts` can reach its parent and unset its own
 * sandbox, so the sandbox stops being one — hence the split: scripts *or* same-origin, never both.
 */

/**
 * A page with an address: scripts run, and its origin is **opaque**.
 *
 * What the page gives up for it is access to the app's DOM and storage — not to its own folder,
 * whose files it loads as ordinary subresources, and not to the canvas it draws on.
 *
 * `allow-top-navigation-by-user-activation` is there for links: a click may navigate the top frame,
 * where the app's navigation policy answers it (a browser) rather than trapping the person inside
 * the preview.
 */
export const SERVED_PAGE_SANDBOX = 'allow-scripts allow-forms allow-top-navigation-by-user-activation'

/**
 * A page drawn from text: no address, so nothing to run and nothing to resolve.
 *
 * `allow-same-origin` is kept here because the frame *is* the app's origin and there is no script to
 * abuse it with — the pair is what the old preview always was.
 */
export const DRAWN_PAGE_SANDBOX = 'allow-same-origin allow-top-navigation-by-user-activation'

/**
 * Where a hub serves a previewed page's folder, on its own origin: `/api/html/<folder>/<relative>`.
 *
 * A desktop window loads the file directly; a browser tab has no file address, so the hub answers
 * the same question with a path prefix — the arrangement `/drawio/`, `/xmind/` and `/office/`
 * already use. Shared rather than written twice so the address a renderer builds and the route a
 * hub answers cannot drift.
 */
export const HTML_PREVIEW_ROUTE_BASE = '/api/html'

/**
 * The folder a previewed file lives in, as the file names it.
 *
 * Splitting the path here rather than resolving it: the renderer only has the string the fence gave
 * it, and the hub re-derives (and fences) the real path on its side. Both separators, because a
 * path from a Windows session runs through this same code on any client.
 */
export function previewFolderOf(path: string): string | null {
  const cut = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  if (cut <= 0) return null
  const folder = path.slice(0, cut)
  return folder || null
}

/**
 * The file's own name — the last segment of the path it was given as.
 *
 * The other half of `previewFolderOf`: together they are "the file, on the origin its folder is
 * served at", which is what a frame navigates to and what a poster photographs.
 */
export function previewFileNameOf(path: string): string | null {
  const cut = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  const name = path.slice(cut + 1)
  return name || null
}

/**
 * A folder as one URL segment.
 *
 * Base64url rather than percent-encoding: a folder is an absolute path (`C:\…`, `/…`), and its
 * separators and drive colon would otherwise have to survive both URL parsing and the route's own
 * splitting. One opaque segment cannot be mistaken for a path, and nothing downstream has to agree
 * about which characters are legal in a directory name.
 */
export function encodePreviewFolder(folder: string): string {
  let binary = ''
  for (const byte of new TextEncoder().encode(folder)) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/**
 * A local file's `file://` address, for the default (narrower) preview origin.
 *
 * Built segment by segment rather than with `encodeURI`, so spaces, `#`, `?` and non-ASCII names
 * survive; a Windows drive keeps its colon (`file:///C:/…`) while POSIX paths become
 * `file:///Users/…`. Returns null for anything that is not an absolute local path.
 */
export function htmlFileUrl(path: string): string | null {
  if (/^file:\/\//i.test(path)) return path
  const normalized = path.replace(/\\/g, '/')
  if (/^[A-Za-z]:\//.test(normalized)) {
    const [drive, ...rest] = normalized.split('/')
    return `file:///${drive}/${rest.map(encodeURIComponent).join('/')}`
  }
  if (normalized.startsWith('/')) {
    return `file://${normalized.split('/').map(encodeURIComponent).join('/')}`
  }
  return null
}
