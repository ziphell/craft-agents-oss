/**
 * A previewed page's folder, on the hub's own origin — `/api/html/<folder>/<relative>`.
 *
 * The host that has no local file to load into a frame: a `srcDoc` frame has no address of its own,
 * so a relative `pics/a.png` resolves against the app instead of the file's folder. Serving the
 * folder here gives the page's `<base>` somewhere to point, which is the whole of what this route
 * is for — the document itself is still drawn from
 * text, so nothing here is ever navigated to as a page.
 *
 * Three rules, and they are the ones `media.ts` already keeps:
 *
 * - **The folder is named by the client and fenced by the server.** The `<folder>` segment is the
 *   directory the file lives in, so the server re-derives nothing from a file path — it only checks
 *   that the directory is inside the workspaces root, then resolves every relative reference inside
 *   it with `resolveServedPath` (which refuses `..`, NUL and backslashes).
 * - **Behind the session.** A browser tab brings the session cookie; a native client brings a hub
 *   credential. Anonymous visitors do not get to use a hub as a static host.
 * - **No `access-control-allow-origin`.** A desktop origin sends `*` because the frame's origin is
 *   opaque and its own folder is cross-origin to it; on a hub the frame is `srcDoc` and reads this
 *   same origin anyway. Adding `*` would let any other site read workspace files by guessing a
 *   folder, which a fence around the workspace is not meant to allow.
 *
 * `no-store` for the same reason the desktop host does it: a preview is a view of a file an agent
 * may be rewriting, and a cached copy is a preview of the past.
 */

import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { normalize, sep } from 'node:path'
import { Readable } from 'node:stream'
import { CONFIG_DIR } from '@craft-agent/shared/config/paths'
import { HTML_PREVIEW_ROUTE_BASE } from '@craft-agent/shared/html-preview'
import { contentTypeFor, resolveServedPath } from '@craft-agent/shared/local-origin'

/** Where a preview's folder is served on this origin. */
export const HTML_ROUTE_BASE = HTML_PREVIEW_ROUTE_BASE

export interface HtmlRouteOptions {
  /**
   * The directory every request is fenced to.
   *
   * Injected rather than read here so a test can name its own — the same reason `serveDrawioRoute`
   * takes its directory as an option.
   */
  root: string
}

/** The workspaces root, which is what a hub's previews may reach. */
export function defaultPreviewRoot(): string {
  return normalize(`${CONFIG_DIR}${sep}workspaces`)
}

const isInside = (path: string, root: string): boolean => {
  const candidate = normalize(path)
  return candidate === root || candidate.startsWith(`${root}${sep}`)
}

/** The folder an address names, or null when it is not one of ours. */
function folderOf(segment: string, root: string): string | null {
  let folder: string
  try {
    folder = Buffer.from(segment, 'base64url').toString('utf8')
  } catch {
    return null
  }
  return folder && isInside(folder, root) ? folder : null
}

/** Answer a request for a file in a previewed page's folder, or null for any other address. */
export async function serveHtmlRoute(
  request: Request,
  pathname: string,
  options: HtmlRouteOptions,
): Promise<Response | null> {
  if (!pathname.startsWith(`${HTML_ROUTE_BASE}/`)) return null

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
  }

  const rest = pathname.slice(HTML_ROUTE_BASE.length + 1)
  const cut = rest.indexOf('/')
  const folder = folderOf(cut === -1 ? rest : rest.slice(0, cut), options.root)
  // One message for "not a folder of ours" and "outside the workspace": which of the two it was is
  // a question about paths on this machine, and the caller is not owed an answer to it.
  if (!folder) return new Response('That folder is not served.', { status: 403 })

  // The base itself (`/api/html/<folder>/`), which a page may request directly. There is no index
  // to serve: this route names one document's folder, and a listing is not part of it.
  const relative = cut === -1 ? '' : rest.slice(cut + 1)
  if (!relative) return new Response('Not Found', { status: 404 })

  const file = resolveServedPath(folder, relative)
  if (!file) return new Response('That path is outside the page’s folder.', { status: 403 })

  let info: Awaited<ReturnType<typeof stat>>
  try {
    info = await stat(file)
  } catch {
    return new Response('Not Found', { status: 404 })
  }
  if (!info.isFile()) return new Response('Not a file.', { status: 404 })

  const type = contentTypeFor(file)
  const range = parseRange(request.headers.get('range'), info.size)
  const baseHeaders = {
    'content-type': type,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'accept-ranges': 'bytes',
  }
  if (request.method === 'HEAD') {
    return new Response(null, {
      status: range ? 206 : 200,
      headers: {
        ...baseHeaders,
        'content-length': String(range ? range.end - range.start + 1 : info.size),
        ...(range ? { 'content-range': `bytes ${range.start}-${range.end}/${info.size}` } : {}),
      },
    })
  }

  if (range) {
    const length = range.end - range.start + 1
    return new Response(Readable.toWeb(createReadStream(file, { start: range.start, end: range.end })) as unknown as ReadableStream, {
      status: 206,
      headers: {
        ...baseHeaders,
        'content-length': String(length),
        'content-range': `bytes ${range.start}-${range.end}/${info.size}`,
      },
    })
  }

  return new Response(Readable.toWeb(createReadStream(file)) as unknown as ReadableStream, {
    status: 200,
    headers: { ...baseHeaders, 'content-length': String(info.size) },
  })
}

/** `bytes=start-end` (either side may be open), clamped to the file; null when absent or invalid. */
function parseRange(header: string | null, size: number): { start: number; end: number } | null {
  if (!header) return null
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match) return null
  const start = match[1] ? Number(match[1]) : 0
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) return null
  return { start, end }
}
