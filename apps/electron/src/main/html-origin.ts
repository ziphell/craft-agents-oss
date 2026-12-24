/**
 * A previewed page's own folder, on the app's own scheme.
 *
 * A page drawn from text (`srcDoc`) has no address of its own: a relative `pics/a.png` is resolved
 * against the *parent* document — this app — which is not where the page lives. Serving the folder
 * at `craft-local://html-…` gives the page an address of its own: relative references resolve the
 * way they would in a browser, the right-click menu can map the result back to the file it names,
 * and the reading face can load the file itself rather than a copy of its text.
 *
 * Because it is an address, a *folder* of pages works too: `/` and `/about/` answer with their
 * `index.html`, and an address that names no file answers with the folder's own entry — which is
 * what a single-page app's routes are (see `fileFor`).
 *
 * The label is the shared one (`slug-hash`, `local-origin.ts`): the hash is the directory's
 * identity, so two folders with the same name get two origins and neither answers for the other.
 * `readableBy` is the other half of that: a response is readable by this origin and by the opaque
 * frames the app draws, and by nobody else.
 */

import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import {
  contentTypeFor,
  isDocumentRequest,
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
function parseServed(raw: string): { dir: string; path: string; label: string } | null {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  const label = labelFromHost(url.host)
  const dir = label ? served.get(label) : undefined
  if (!dir || !label) return null
  // `resolveServedPath` resolves against the directory, so the leading slash has to go.
  return { dir, path: url.pathname.replace(/^\/+/, ''), label }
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

/** `stat` as a question with a null answer, for the three lookups below. */
async function infoOf(path: string) {
  try {
    return await stat(path)
  } catch {
    return null
  }
}

/**
 * What a request means, as a file.
 *
 * Three answers, and the order is the point:
 *
 * 1. **The path itself**, when it is a file — every stylesheet, picture, script and page.
 * 2. **That folder's `index.html`**, when the path is a folder. `/site/` and `/about/` are how a
 *    static site writes "the page here", and a browser asks for them with that trailing slash.
 * 3. **The folder's own `index.html`**, when the address names nothing at all *and* the request is
 *    for a document. A single-page app's routes are paths that were never files; its entry document
 *    is what answers them, which is what the app's own dev server does.
 *
 * A missing script never falls back: answering it with a document turns a clear 404 into a parse
 * error. That rule is `isDocumentRequest`, shared with the hosts that already face it.
 */
async function fileFor(
  request: Request,
  dir: string,
  path: string,
): Promise<{ file: string; size: number } | null> {
  const info = await infoOf(path)
  if (info?.isFile()) return { file: path, size: info.size }
  if (info?.isDirectory()) {
    const index = join(path, 'index.html')
    const found = await infoOf(index)
    return found?.isFile() ? { file: index, size: found.size } : null
  }
  const url = new URL(request.url)
  if (!isDocumentRequest(url.pathname, request.headers.get('accept') ?? undefined)) return null
  const index = join(dir, 'index.html')
  const found = await infoOf(index)
  return found?.isFile() ? { file: index, size: found.size } : null
}

/**
 * The one origin this response may be read by, or null for each of the others.
 *
 * A reading face is this folder's own origin (`html-origin`'s label), so its requests are
 * same-origin and never ask. The callers that do ask are the two drawn frames — the `html-preview`
 * block and the editor — whose origin is opaque and which therefore send `Origin: null`; answering
 * exactly those two is what replaced the `*` this used to send. Anyone else is refused, and that is
 * the point: a label is `sha256(path)`'s first 8 hex — not a secret — so a wildcard let a page on
 * any origin read another folder's files by computing one.
 */
function readableBy(request: Request, label: string): string | null {
  const origin = request.headers.get('origin')
  if (!origin) return null
  if (origin === 'null') return 'null'
  return origin === localHostOrigin(label) ? origin : null
}

/** Answer a request for one of these folders, or null when the label is not ours. */
export async function serveHtmlRequest(request: Request): Promise<Response | null> {
  const target = parseServed(request.url)
  if (!target) return null

  const path = resolveServedPath(target.dir, target.path)
  if (!path) return textResponse(403, "That path is outside the page's folder.")

  const found = await fileFor(request, target.dir, path)
  if (!found) return textResponse(404, 'Not found.')

  const headers: Record<string, string> = {
    'content-type': contentTypeFor(found.file),
    'content-length': String(found.size),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  }
  const reader = readableBy(request, target.label)
  if (reader) {
    headers['access-control-allow-origin'] = reader
    headers.vary = 'origin'
  }
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers })

  return new Response(Readable.toWeb(createReadStream(found.file)) as unknown as ReadableStream, {
    status: 200,
    headers,
  })
}
