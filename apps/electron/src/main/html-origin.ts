/**
 * A previewed page's own folder, on the app's own scheme.
 *
 * A page drawn from text (`srcDoc`) has no address of its own: a relative `pics/a.png` is resolved
 * against the *parent* document — this app — which is not where the page lives. Serving the folder
 * at `craft-local://html-…` gives the frame a base of its own, so a relative reference resolves the
 * way it would in a browser, and the right-click menu can map the result back to the file it names.
 *
 * The label is the shared one (`slug-hash`, `local-origin.ts`): the hash is the directory's
 * identity, so two folders with the same name get two origins and neither answers for the other.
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

/** Label → the directory this run has handed that address out for. */
const served = new Map<string, string>()

/** How many folders stay addressable; opened documents are many over a session. */
const MAX_SERVED = 256

/**
 * Hand out an address for a directory, and answer it from then on.
 *
 * Called again for the same folder is the same origin — the label is derived from the path — so a
 * document reopened later keeps the base its own HTML wrote against.
 */
export function registerHtmlOrigin(dir: string): string {
  const label = localHostLabel('html', dir)
  served.delete(label)
  served.set(label, dir)
  if (served.size > MAX_SERVED) {
    const oldest = served.keys().next().value
    if (oldest !== undefined && oldest !== label) served.delete(oldest)
  }
  return localHostOrigin(label)
}

/** The directory an address of ours names, and the path inside it, or null for anyone else. */
function parseServed(raw: string): { dir: string; path: string } | null {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  const label = labelFromHost(url.host)
  const dir = label ? served.get(label) : undefined
  if (!dir) return null
  // `resolveServedPath` resolves against the directory, so the leading slash has to go.
  return { dir, path: url.pathname.replace(/^\/+/, '') }
}

/**
 * The file a `craft-local://html-…/…` address names, or null when this run did not serve it.
 *
 * Used by the right-click forwarder: the menu is the app's own, so it needs the path the address
 * stands for rather than the address.
 */
export function resolveHtmlOriginPath(raw: string): string | null {
  const target = parseServed(raw)
  return target ? resolveServedPath(target.dir, target.path) : null
}

/** Answer a request for one of these folders, or null when the label is not ours. */
export async function serveHtmlRequest(request: Request): Promise<Response | null> {
  const target = parseServed(request.url)
  if (!target) return null

  const path = resolveServedPath(target.dir, target.path)
  if (!path) return textResponse(403, "That path is outside the page's folder.")

  let info: Awaited<ReturnType<typeof stat>>
  try {
    info = await stat(path)
  } catch {
    return textResponse(404, 'Not found.')
  }
  if (!info.isFile()) return textResponse(404, 'Not a file.')

  const headers = {
    'content-type': contentTypeFor(path),
    'content-length': String(info.size),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    // The frame is sandboxed, so it has an opaque origin: even its own files are cross-origin to
    // it. Pictures draw without this; fonts and `fetch` need it.
    'access-control-allow-origin': '*',
  }
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers })

  return new Response(Readable.toWeb(createReadStream(path)) as unknown as ReadableStream, {
    status: 200,
    headers,
  })
}
