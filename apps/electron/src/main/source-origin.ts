/**
 * A page's source, on the app's own scheme.
 *
 * `view-source:` is a browser feature Chromium does not expose to an embedder: there is no
 * navigation that would show it. So the source is read in the main process — through the tab's
 * own session for a web address, from disk for a file — wrapped in one inert document, and served
 * at a `craft-local://source-…` address of its own. The tab keeps describing itself with the
 * `view-source:` address (`internalPage: 'source'`), so the bar says what the person asked for
 * while the document behind it is ours.
 *
 * Nothing here is a general-purpose origin: a label answers only for a document this run put in
 * the map, and the document carries a policy that allows no script and no network.
 */

import { randomBytes } from 'node:crypto'
import { labelFromHost, localHostOrigin } from '@craft-agent/shared/local-origin'
import { fileResponse } from './local-http'

interface ServedSource {
  /** The address whose source this is — what the tab shows after `view-source:`. */
  target: string
  body: string
  /** Why the source is missing or partial (an HTTP status, a refused path), when it is. */
  note?: string
}

/** Label → the source this run has handed that address out for. */
const served = new Map<string, ServedSource>()

/** How many source views stay addressable; the open ones are few, but history is long. */
const MAX_SERVED = 256

const SOURCE_PREFIX = 'source-'

/**
 * Hand out (or refresh) the address a source view is served at.
 *
 * `token` is how a reload stays a reload: re-registering under the same token replaces the
 * document without changing the address, so no history entry is added.
 */
export function registerSourceDocument(
  target: string,
  body: string,
  note?: string,
  token?: string,
): { url: string; token: string } {
  const key = token && /^[0-9a-f]{16}$/.test(token) ? token : randomBytes(8).toString('hex')
  const label = `${SOURCE_PREFIX}${key}`
  served.delete(label)
  served.set(label, { target, body, note })
  if (served.size > MAX_SERVED) {
    const oldest = served.keys().next().value
    if (oldest !== undefined && oldest !== label) served.delete(oldest)
  }
  return { url: localHostOrigin(label), token: key }
}

/** The document a `craft-local://source-…` address names, or undefined for anyone else. */
function sourceFor(raw: string): ServedSource | undefined {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return undefined
  }
  const label = labelFromHost(url.host)
  return label && label.startsWith(SOURCE_PREFIX) ? served.get(label) : undefined
}

/**
 * The page a source address was made for, or null when this run did not serve it.
 *
 * Read by the tab's own events: a commit to one of these addresses must leave the tab saying
 * `view-source:…`, and a back/forward onto one has to put that address back.
 */
export function resolveSourceOrigin(raw: string): string | null {
  return sourceFor(raw)?.target ?? null
}

/** Answer a request for one of these documents, or null when the address is not ours. */
export async function serveSourceRequest(request: Request): Promise<Response | null> {
  const doc = sourceFor(request.url)
  if (!doc) return null
  return fileResponse(request, {
    body: Buffer.from(buildSourceDocument(doc), 'utf8'),
    contentType: 'text/html; charset=utf-8',
    headers: {
      // A reader, and nothing else: no scripts, no frames, no requests of its own.
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
      'referrer-policy': 'no-referrer',
    },
  })
}

function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function buildSourceDocument(doc: ServedSource): string {
  const target = escapeText(doc.target || '(nothing)')
  const note = doc.note ? `<div class="note">${escapeText(doc.note)}</div>` : ''
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>view-source:${target}</title>
<style>
  :root { color-scheme: light dark; }
  html, body { margin: 0; background: #ffffff; color: #1f2328; }
  body { font: 12px/1.55 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  .bar {
    position: sticky; top: 0; padding: 8px 12px; border-bottom: 1px solid rgba(127, 127, 127, 0.28);
    background: inherit; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    font-size: 12px; word-break: break-all;
  }
  .label { color: #6b7280; }
  .url { color: inherit; }
  .note { margin-top: 4px; color: #9a3412; }
  pre { margin: 0; padding: 12px; white-space: pre-wrap; word-break: break-word; tab-size: 2; }
  @media (prefers-color-scheme: dark) {
    html, body { background: #0d1117; color: #e6edf3; }
    .note { color: #fdba74; }
  }
</style>
</head>
<body>
<div class="bar"><span class="label">view-source:</span><span class="url">${target}</span>${note}</div>
<pre>${escapeText(doc.body)}</pre>
</body>
</html>`
}
