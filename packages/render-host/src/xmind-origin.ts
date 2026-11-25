/**
 * The mind-map editor's origin, on a host with no Electron.
 *
 * The desktop serves these three addresses itself (`apps/electron/src/main/xmind-host.ts`). A hub
 * has no such window, so the same ones are served here over `node:http` and the headless browser
 * loads them:
 *
 *   /__craft/editor.html   the shell document — a toolbar and one canvas
 *   /__craft/bridge.js     the bridge that speaks `craft-xmind/v1`
 *   /<anything else>       the vendored editor, from `resources/xmind`
 *
 * Both the document and the bridge come from `@craft-agent/shared/xmind/editor-shell`, so this and
 * the desktop serve one protocol rather than two that look alike.
 */

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { readFile } from 'node:fs/promises'
import { contentTypeFor, resolveServedPath } from '@craft-agent/shared/local-origin'
import {
  XMIND_BRIDGE_PATH,
  XMIND_EDITOR_PATH,
  XMIND_SHELL_CSP,
  xmindEditorBridgeScript,
  xmindEditorShellDocument,
} from '@craft-agent/shared/xmind/editor-shell'

export interface XmindOriginOptions {
  /** The vendored editor: `resources/xmind`, whose bundle the shell imports. */
  dir: string
}

export class XmindOrigin {
  #server: Server | null = null
  #baseUrl = ''

  constructor(private readonly options: XmindOriginOptions) {}

  get baseUrl(): string {
    if (!this.#baseUrl) throw new Error('The mind-map origin is not running.')
    return this.#baseUrl
  }

  async start(): Promise<string> {
    if (this.#server) return this.#baseUrl
    const server = createServer((request, response) => {
      this.#handle(request, response).catch((error: unknown) => {
        respondText(response, 500, error instanceof Error ? error.message : String(error))
      })
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('The mind-map origin did not bind a port.')
    this.#server = server
    this.#baseUrl = `http://127.0.0.1:${address.port}`
    return this.#baseUrl
  }

  async stop(): Promise<void> {
    const server = this.#server
    this.#server = null
    this.#baseUrl = ''
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()))
  }

  async #handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? '/', this.#baseUrl)
    const pathname = decodeURIComponent(url.pathname)

    // Both reserved paths, so a refetch of the vendored directory cannot take our documents with it.
    if (pathname === XMIND_EDITOR_PATH || pathname === '/' || pathname === '/index.html') {
      return respond(response, 200, 'text/html; charset=utf-8', xmindEditorShellDocument(), {
        'content-security-policy': XMIND_SHELL_CSP,
        'cache-control': 'no-store',
      })
    }
    if (pathname === XMIND_BRIDGE_PATH) {
      return respond(response, 200, 'text/javascript; charset=utf-8', xmindEditorBridgeScript(), {
        'cache-control': 'no-store',
      })
    }

    const relative = pathname.replace(/^\/+/, '')
    const target = resolveServedPath(this.options.dir, relative)
    if (!target) return respondText(response, 403, `Nothing of the mind-map editor is reachable at ${pathname}.`)

    let bytes: Buffer
    try {
      bytes = await readFile(target)
    } catch {
      return respondText(response, 404, `Nothing of the mind-map editor is at ${pathname}.`)
    }
    respond(response, 200, contentTypeFor(target), bytes, { 'cache-control': 'public, max-age=300' })
  }
}

/** The same shape as `drawio-origin.ts`: one policy for how this origin answers. */
function respond(
  response: ServerResponse,
  status: number,
  type: string,
  body: string | Uint8Array,
  headers: Record<string, string> = {},
): void {
  response.writeHead(status, { 'content-type': type, 'x-content-type-options': 'nosniff', ...headers })
  response.end(body)
}

function respondText(response: ServerResponse, status: number, message: string): void {
  respond(response, status, 'text/plain; charset=utf-8', message)
}
