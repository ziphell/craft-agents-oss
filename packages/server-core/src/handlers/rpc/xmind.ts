/**
 * The bundled mind-map editor, addressed.
 *
 * One channel, for the one fact only the host can compute: the origin its vendored directory is
 * served at. The label carries a hash of the install path, so a renderer cannot work it out.
 */

import { RPC_CHANNELS } from '@craft-agent/shared/protocol'
import type { RpcServer } from '@craft-agent/server-core/transport'
import type { HandlerDeps } from '../handler-deps'

export const HANDLED_CHANNELS = [RPC_CHANNELS.xmind.GET_ORIGIN] as const

export function registerXmindHandlers(server: RpcServer, deps: HandlerDeps): void {
  server.handle(RPC_CHANNELS.xmind.GET_ORIGIN, async () => {
    if (!deps.xmindOrigin) {
      throw new Error(
        'This host cannot serve the mind-map editor’s own origin, so there is nowhere to open the map.',
      )
    }
    const origin = deps.xmindOrigin()
    if (!origin) {
      throw new Error(
        'The bundled mind-map editor is not installed. Run: bun scripts/fetch-xmind-assets.ts',
      )
    }
    return origin
  })
}
