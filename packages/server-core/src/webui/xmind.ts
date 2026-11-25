/**
 * The mind-map editor, served by the hub at the app's own origin.
 *
 * The web UI has no Electron process to hand out a `craft-local://` address, so `/xmind/` serves
 * the same three things the desktop host does: the vendored `simple-mind-map` bundle, the shell
 * document, and the bridge. Same-origin is what puts it behind the session cookie and lets the
 * frame's `postMessage` bridge need no token of its own.
 *
 * Paths mirror the desktop host (`apps/electron/src/main/xmind-host.ts`), with the hub's route
 * prefix:
 *   /xmind/                       the shell document
 *   /xmind/__craft/editor.html    the same shell
 *   /xmind/__craft/bridge.js      its bridge
 *   /xmind/<file>                 a vendored asset
 */

import { contentTypeFor, resolveServedPath } from '@craft-agent/shared/local-origin'
import {
  XMIND_BRIDGE_PATH,
  XMIND_EDITOR_PATH,
  XMIND_SHELL_CSP,
  xmindEditorBridgeScript,
  xmindEditorShellDocument,
} from '@craft-agent/shared/xmind/editor-shell'
import type { WebuiRuntime } from './runtime'

export const XMIND_ROUTE_BASE = '/xmind'

const CSP = [
  XMIND_SHELL_CSP,
  "frame-ancestors 'self'",
].join('; ')

const BUNDLE_CACHE = 'public, max-age=600'

function html(body: string): Response {
  return new Response(body, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': CSP,
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Cache-Control': 'no-store',
    },
  })
}

export interface XmindRouteOptions {
  dir: string
  runtime: WebuiRuntime
}

/** Answer a `/xmind/…` request, or null when the path is not ours. */
export async function serveXmindRoute(
  req: Request,
  pathname: string,
  options: XmindRouteOptions,
): Promise<Response | null> {
  if (pathname !== XMIND_ROUTE_BASE && !pathname.startsWith(`${XMIND_ROUTE_BASE}/`)) {
    return null
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
  }
  if (pathname === XMIND_ROUTE_BASE) {
    return new Response(null, { status: 302, headers: { Location: `${XMIND_ROUTE_BASE}/` } })
  }

  const rest = pathname.slice(XMIND_ROUTE_BASE.length)

  if (rest === '/' || rest === XMIND_EDITOR_PATH) {
    return html(xmindEditorShellDocument(XMIND_ROUTE_BASE))
  }
  if (rest === XMIND_BRIDGE_PATH) {
    return new Response(xmindEditorBridgeScript(XMIND_ROUTE_BASE), {
      headers: {
        'Content-Type': 'text/javascript; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    })
  }

  const target = resolveServedPath(options.dir, rest.replace(/^\/+/, ''))
  if (!target) return new Response('That is not a mind-map asset.', { status: 403 })
  const file = await options.runtime.openAsset(target)
  if (!file) return new Response('The bundled mind-map editor is not installed.', { status: 404 })
  return new Response(file, {
    headers: {
      'Content-Type': contentTypeFor(target),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': BUNDLE_CACHE,
    },
  })
}
