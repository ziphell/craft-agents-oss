/**
 * A timeline bundle's own folder, on the app's own scheme.
 *
 * `craft-local://timeline-<slug>-<hash>/` serves `index.tlml.html`, `timeline-runtime.js` and the
 * bundle's `assets/…` as the folder's root, so the browser runtime loads its relative resources the
 * same way it would from any web server. The origin belongs to this Electron session only: no
 * login, no token, and nothing outside the folder is reachable through it.
 */

import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import {
  contentTypeFor,
  labelFromHost,
  localHostLabel,
  localHostOrigin,
  resolveServedPath,
} from '@craft-agent/shared/local-origin'
import { textResponse } from './local-http'

/** Label → the timeline bundle folder this run has handed that address out for. */
const served = new Map<string, string>()

/** How many bundles stay addressable; reopened ones re-register the same label. */
const MAX_SERVED = 256

/** Give a bundle folder an origin on `craft-local` (`craft-local://timeline-<hash>`). */
export function registerTimelineOrigin(dir: string): string {
  const label = localHostLabel('timeline', dir)
  served.delete(label)
  served.set(label, dir)
  if (served.size > MAX_SERVED) {
    const oldest = served.keys().next().value
    if (oldest !== undefined && oldest !== label) served.delete(oldest)
  }
  return localHostOrigin(label)
}

function parseRange(header: string | null, size: number): { start: number; end: number } | null {
  if (!header) return null
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match) return null
  const start = match[1] ? Number(match[1]) : 0
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) return null
  return { start, end }
}

/** Answer a `craft-local://timeline-…/…` request, or null for every other label. */
export async function serveTimelineOriginRequest(request: Request): Promise<Response | null> {
  let url: URL
  try {
    url = new URL(request.url)
  } catch {
    return null
  }
  const label = labelFromHost(url.host)
  const dir = label ? served.get(label) : undefined
  if (!label || !dir) return null

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return textResponse(405, 'Method Not Allowed')
  }
  const relative = url.pathname.replace(/^\/+/, '') || 'index.tlml.html'
  const file = resolveServedPath(dir, relative)
  if (!file) return textResponse(403, 'That path is outside the timeline folder.')

  let info: Awaited<ReturnType<typeof stat>>
  try {
    info = await stat(file)
  } catch {
    return textResponse(404, 'Not Found')
  }
  if (!info.isFile()) return textResponse(404, 'Not a file.')

  const type = contentTypeFor(file)
  const range = parseRange(request.headers.get('range'), info.size)
  const headers: Record<string, string> = {
    'content-type': type,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'accept-ranges': 'bytes',
    // A preview frame is sandboxed without `allow-same-origin` (opaque origin), so its fetches of
    // the bundle's fonts/templates are cross-origin; there are no credentials on this scheme.
    'access-control-allow-origin': '*',
  }
  if (request.method === 'HEAD') {
    return new Response(null, {
      status: range ? 206 : 200,
      headers: {
        ...headers,
        'content-length': String(range ? range.end - range.start + 1 : info.size),
        ...(range ? { 'content-range': `bytes ${range.start}-${range.end}/${info.size}` } : {}),
      },
    })
  }
  if (range) {
    const length = range.end - range.start + 1
    return new Response(
      Readable.toWeb(createReadStream(file, { start: range.start, end: range.end })) as unknown as ReadableStream,
      {
        status: 206,
        headers: {
          ...headers,
          'content-length': String(length),
          'content-range': `bytes ${range.start}-${range.end}/${info.size}`,
        },
      },
    )
  }
  return new Response(Readable.toWeb(createReadStream(file)) as unknown as ReadableStream, {
    status: 200,
    headers: { ...headers, 'content-length': String(info.size) },
  })
}
