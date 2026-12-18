/**
 * The running HTTP server's browser-facing address, for timeline browser preview.
 *
 * Hosts that serve HTTP (the desktop's local hub, a headless server) register their origin here so
 * `timeline_tool preview` can answer an HTTP preview URL instead of a `file://` link. The resolver is
 * read at call time: the server binds a port only after startup.
 */

let originResolver: (() => string | null) | null = null
let craftOriginResolver: ((bundleDir: string) => string | null) | null = null
let previewTokenMinter: ((bundleDir: string) => string | null) | null = null

/** Register (or clear) how this desktop host gives a bundle its `craft-local://timeline-…` origin. */
export function setTimelineCraftOriginResolver(resolver: ((bundleDir: string) => string | null) | null): void {
  craftOriginResolver = resolver
}

/** A `craft-local://timeline-…` origin for a bundle, or null when this host has no custom scheme. */
export function timelineCraftOriginFor(bundleDir: string): string | null {
  try {
    const value = craftOriginResolver?.(bundleDir)?.trim()
    if (!value) return null
    const url = new URL(value)
    if (url.protocol !== 'craft-local:') return null
    return value.replace(/\/+$/, '')
  } catch {
    return null
  }
}

/**
 * Register (or clear) how this host mints a short-lived token for a timeline bundle.
 *
 * The card plays the bundle in a sandboxed frame with an opaque origin (`allow-scripts` only), so
 * its requests carry no session cookie. The token rides in the preview URL and is accepted by the
 * hub's preview routes in place of the cookie.
 */
export function setTimelinePreviewTokenMinter(minter: ((bundleDir: string) => string | null) | null): void {
  previewTokenMinter = minter
}

/** A short-lived preview token for this bundle, or null when the host mints none. */
export function timelinePreviewTokenFor(bundleDir: string): string | null {
  try {
    const value = previewTokenMinter?.(bundleDir)?.trim()
    return value || null
  } catch {
    return null
  }
}

/** Register (or clear, with `null`) where this host's HTTP server is reachable. */
export function setTimelinePreviewOriginResolver(resolver: (() => string | null) | null): void {
  originResolver = resolver
}

/** The registered HTTP origin, without trailing slash; null when this host has none. */
export function timelinePreviewOrigin(): string | null {
  try {
    const value = originResolver?.()?.trim()
    return value ? value.replace(/\/+$/, '') : null
  } catch {
    return null
  }
}

/** `wss://host/prefix/ws` → `https://host/prefix` — the HTTP base a browser should use. */
export function previewHttpBaseFromUrl(raw: string): string | null {
  const value = raw.trim()
  if (!value) return null
  try {
    const url = new URL(value)
    if (url.protocol === 'wss:' || url.protocol === 'https:') url.protocol = 'https:'
    else if (url.protocol === 'ws:' || url.protocol === 'http:') url.protocol = 'http:'
    else return null
    if (url.hostname === '0.0.0.0') url.hostname = '127.0.0.1'
    const prefix = url.pathname.replace(/\/+$/, '').replace(/\/ws$/i, '')
    return `${url.origin}${prefix}`
  } catch {
    return null
  }
}

/**
 * Whether a request to `requestUrl` may carry the host's preview bearer credential for `origin`.
 *
 * Only the timeline folder route and the media route on the hub origin itself — never another site,
 * and never an unrelated endpoint on the same origin.
 */
export function isTimelinePreviewApiUrl(requestUrl: string, origin: string): boolean {
  try {
    const request = new URL(requestUrl)
    const base = new URL(origin)
    if (request.origin !== base.origin) return false
    const prefix = base.pathname.replace(/\/+$/, '')
    let path = request.pathname
    if (prefix) {
      if (path === prefix) path = ''
      else if (path.startsWith(`${prefix}/`)) path = path.slice(prefix.length)
      else return false
    }
    return path.startsWith('/api/html/') || path === '/api/media'
  } catch {
    return false
  }
}
