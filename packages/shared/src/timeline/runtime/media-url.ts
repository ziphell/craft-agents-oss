/**
 * Where a timeline source's media is fetched from when the runtime is opened as a browser page.
 *
 * A hub serves the bundle folder at `/api/html/<folder>/…` and workspace files at
 * `/api/media?path=…` on its own origin (see `webui/html.ts`, `webui/media.ts`). When the page is
 * opened over http(s), filesystem sources are therefore rewritten to that same-origin media route —
 * `fetch` and `decodeAudioData` work there, and `<video>` can seek through its Range answers.
 * A `file://` page keeps the old file-URL behaviour; a source that is already a URL is left alone.
 */

/** `file:///C:/a` / `file:///Users/a` → a native filesystem path; null for non-file URLs. */
function fileUrlToFsPath(value: string): string | null {
  if (!/^file:\/\//i.test(value)) return null
  let path = value.replace(/^file:\/\//i, '')
  try {
    path = decodeURIComponent(path)
  } catch {
    /* keep as written */
  }
  if (/^\/[A-Za-z]:/.test(path)) path = path.slice(1)
  if (/^[A-Za-z]:/.test(path)) return path.replace(/\//g, '\\')
  return path.startsWith('/') ? path : null
}

/** A filesystem path as the source stores it (absolute native path or file URL); null otherwise. */
function filesystemPath(value: string): string | null {
  const fromUrl = fileUrlToFsPath(value)
  if (fromUrl) return fromUrl
  if (/^[A-Za-z]:[\\/]/.test(value)) return value
  if (value.startsWith('/')) return value
  return null
}

/**
 * The URL a timeline source names.
 *
 * @param path    `src` as stored in the document (absolute native path, file URL or relative path)
 * @param pageUrl the runtime page's own address (`document.baseURI`)
 * @param origin  the page's http(s) origin, or null when it is not an http(s) page
 */
export function timelineMediaUrl(path: string, pageUrl: string, origin: string | null): string {
  let protocol: string | null = null
  if (origin) {
    try {
      protocol = new URL(origin).protocol
    } catch {
      protocol = null
    }
  }
  if (origin && (protocol === 'http:' || protocol === 'https:')) {
    const native = filesystemPath(path)
    if (native) return `${origin.replace(/\/+$/, '')}/api/media?path=${encodeURIComponent(native)}`
  }
  if (origin && protocol === 'craft-local:') {
    // The app's own scheme: the page is a per-bundle origin on the timeline host; filesystem
    // sources are served by the app's media host on the same scheme.
    const native = filesystemPath(path)
    if (native) return `craft-local://media/?path=${encodeURIComponent(native)}`
  }
  try {
    return new URL(path, pageUrl).href
  } catch {
    if (/^[A-Za-z]:[\\/]/.test(path)) return `file:///${encodeURI(path.replace(/\\/g, '/'))}`
    return path
  }
}
