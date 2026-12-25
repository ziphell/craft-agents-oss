/**
 * Audio generation settings — Doubao Seed-Audio 1.5 on 火山方舟 (Ark), read and written by the
 * settings page for `audio_tool`.
 *
 * Its own file (`audio.json`) and Ark API key, beside speech synthesis's `tts.json`: the two use
 * different products and different keys. Saving rewrites `audio.json`, which is also the opt-in
 * that offers `audio_tool` on the next turn.
 */

import { RPC_CHANNELS } from '@craft-agent/shared/protocol'
import {
  SEED_AUDIO_PROVIDER,
  audioConfigPath,
  clearAudioSecret,
  normalizeAudioConfig,
  readAudioConfig,
  readAudioSecret,
  writeAudioConfig,
  writeAudioSecret,
  type AudioConfig,
} from '@craft-agent/shared/media'
import type { RpcServer } from '@craft-agent/server-core/transport'
import type { HandlerDeps } from '../handler-deps'

export const HANDLED_CHANNELS = [
  RPC_CHANNELS.audio.CONFIG,
  RPC_CHANNELS.audio.CONFIG_SAVE,
] as const

/**
 * Rebuild every session's tool list after the setup changed: `audio_tool` is offered only once
 * `audio.json` exists, so saving it is the moment the door may appear on the next turn.
 */
function refreshSessionTools(): void {
  void import('@craft-agent/shared/agent')
    .then((agent) => agent.invalidateAllSessionToolsCaches())
    .catch(() => {})
}

export function registerAudioHandlers(server: RpcServer, deps: HandlerDeps): void {
  void deps

  server.handle(RPC_CHANNELS.audio.CONFIG, async () => {
    const { config, problem } = readAudioConfig()
    return {
      config,
      path: audioConfigPath(),
      problem,
      hasKey: Boolean(await readAudioSecret(SEED_AUDIO_PROVIDER)),
    }
  })

  server.handle(
    RPC_CHANNELS.audio.CONFIG_SAVE,
    async (_ctx, request: { config: AudioConfig; apiKey?: string; clearKey?: boolean }) => {
      try {
        const config = normalizeAudioConfig(request?.config)
        if (request?.clearKey === true) await clearAudioSecret(SEED_AUDIO_PROVIDER)
        const typed = typeof request?.apiKey === 'string' ? request.apiKey.trim() : ''
        if (typed) await writeAudioSecret(SEED_AUDIO_PROVIDER, typed)
        const saved = writeAudioConfig(config)
        refreshSessionTools()
        return {
          ok: true,
          config: saved,
          hasKey: Boolean(await readAudioSecret(SEED_AUDIO_PROVIDER)),
        }
      } catch (error) {
        return {
          ok: false,
          message: error instanceof Error ? error.message : String(error),
        }
      }
    },
  )
}
