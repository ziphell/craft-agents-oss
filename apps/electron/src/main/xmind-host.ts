/**
 * The mind-map editor, answered by Electron at its own origin.
 *
 * The editor is a vendored web application (`simple-mind-map`, MIT) plus two pieces of app
 * code: the shell document with its toolbar and the bridge that speaks `craft-xmind/v1`. The
 * same origin serves all three, so the frame can be a normal iframe and the page can load its
 * own script and stylesheet.
 *
 * The directory is install-wide, like drawio: one copy ships with the app, no workspace, no
 * write path and no watcher. `xmindOriginUrl()` returns null when the build has never fetched
 * the assets; the caller turns that into a sentence rather than an empty frame.
 */

import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import {
  contentTypeFor,
  labelFromHost,
  localHostLabel,
  localHostOrigin,
  resolveServedPath,
} from '@craft-agent/shared/local-origin'
import {
  XMIND_BRIDGE_PATH,
  XMIND_EDITOR_PATH,
  XMIND_SHELL_CSP,
  xmindEditorBridgeScript,
  xmindEditorShellDocument,
} from '@craft-agent/shared/xmind/editor-shell'
import { getBundledAssetsDir } from '@craft-agent/shared/utils/paths'
import { fileResponse, isFile, textResponse } from './local-http'
import { mainLog } from './logger'

let served: { label: string; dir: string } | null = null

/** Hand out an address for an xmind asset directory, and answer it from then on. */
export function registerXmindOrigin(dir: string): string {
  const label = localHostLabel('xmind', dir)
  served = { label, dir }
  return localHostOrigin(label)
}

/** The origin the editor is reachable at, or null when its assets are not installed. */
export function xmindOriginUrl(): string | null {
  const dir = getBundledAssetsDir('xmind')
  return dir && existsSync(dir) ? registerXmindOrigin(dir) : null
}

function resolveServedXmind(url: string): string | null {
  let host: string
  try {
    host = new URL(url).host
  } catch {
    return null
  }
  const label = labelFromHost(host)
  return served && label === served.label ? served.dir : null
}

/** The vendored bundle changes only when the fetch script re-runs; the shell is app code. */
const BUNDLE_CACHE = 'public, max-age=600'

/** Answer a request for the xmind origin, or null when the label is not ours. */
export async function serveXmindRequest(request: Request): Promise<Response | null> {
  const dir = resolveServedXmind(request.url)
  if (!dir) return null

  try {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return textResponse(405, '', { allow: 'GET, HEAD' })
    }

    const { pathname } = new URL(request.url)

    if (pathname === XMIND_EDITOR_PATH || pathname === '/' || pathname === '/index.html') {
      return fileResponse(request, {
        body: Buffer.from(xmindEditorShellDocument()),
        contentType: 'text/html; charset=utf-8',
        headers: { 'content-security-policy': XMIND_SHELL_CSP, 'cache-control': 'no-store' },
      })
    }

    if (pathname === XMIND_BRIDGE_PATH) {
      return fileResponse(request, {
        body: Buffer.from(xmindEditorBridgeScript()),
        contentType: 'text/javascript; charset=utf-8',
        headers: { 'cache-control': 'no-store' },
      })
    }

    const requested = pathname.replace(/^\/+/, '')
    const target = resolveServedPath(dir, requested)
    if (!target) return textResponse(403, `Nothing of the mind-map editor is reachable at /${requested}.`)
    if (!(await isFile(target))) {
      return textResponse(404, `Nothing of the mind-map editor is at /${requested}.`)
    }

    return fileResponse(request, {
      body: await readFile(target),
      contentType: contentTypeFor(target),
      headers: { 'cache-control': BUNDLE_CACHE },
    })
  } catch (error) {
    mainLog.warn(`[xmind-host] failed to serve ${request.url}: ${String(error)}`)
    return textResponse(500, 'The mind-map editor could not be served. See the app logs.')
  }
}
