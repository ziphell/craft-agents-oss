/**
 * The workspace's omni model, read and written by the settings page.
 *
 * The omni model is what `understand_tool` asks about a recording. It is a workspace setting, not
 * a connection role — the same split recognition uses — so this handler mirrors the ASR one: the
 * key never leaves the credential store, and saving rebuilds the sessions' tool lists because the
 * `understand` menu is built from what is configured.
 */

import { RPC_CHANNELS } from '@craft-agent/shared/protocol'
import {
  clearOmniSecret,
  normalizeOmniConfig,
  omniConfigPath,
  omniProvider,
  readOmniConfig,
  readOmniSecret,
  writeOmniConfig,
  writeOmniSecret,
  type OmniConfig,
} from '@craft-agent/shared/media'
import type { RpcServer } from '@craft-agent/server-core/transport'
import type { HandlerDeps } from '../handler-deps'

export const HANDLED_CHANNELS = [
  RPC_CHANNELS.omni.CONFIG,
  RPC_CHANNELS.omni.CONFIG_SAVE,
] as const

/**
 * Rebuild every session's tool list after the omni setup changed: the `understand` probe menu is
 * built from what is configured, so a saved provider changes what the next list says (lazy import:
 * the agent modules are not part of this handler's own dependencies).
 */
function refreshSessionTools(): void {
  void import('@craft-agent/shared/agent')
    .then((agent) => agent.invalidateAllSessionToolsCaches())
    .catch(() => {})
}

export function registerOmniHandlers(server: RpcServer, deps: HandlerDeps): void {
  void deps

  /**
   * The settings, what is wrong with them, and whether the chosen provider already has a key.
   * The key itself never leaves the credential store.
   */
  server.handle(RPC_CHANNELS.omni.CONFIG, async () => {
    const { config, problem } = readOmniConfig()
    const provider = omniProvider(config.provider)
    return {
      config,
      path: omniConfigPath(),
      problem,
      hasKey: provider ? Boolean(await readOmniSecret(provider.id)) : false,
    }
  })

  /**
   * Write the settings back, and the provider key when one was typed.
   *
   * "Not configured" is a valid save — it turns the omni routes off and `understand` answers from
   * frames and transcripts instead. A half-written choice (a provider whose wire resolves no
   * model) is refused, because there is no request to make.
   */
  server.handle(
    RPC_CHANNELS.omni.CONFIG_SAVE,
    async (_ctx, request: { config: OmniConfig; apiKey?: string; clearKey?: boolean }) => {
      try {
        const config = normalizeOmniConfig(request?.config)
        const provider = omniProvider(config.provider)
        if (provider) {
          if (request?.clearKey === true) await clearOmniSecret(provider.id)
          const typed = typeof request?.apiKey === 'string' ? request.apiKey.trim() : ''
          if (typed) await writeOmniSecret(provider.id, typed)
        }
        const saved = writeOmniConfig(config)
        refreshSessionTools()
        return {
          ok: true,
          config: saved,
          hasKey: provider ? Boolean(await readOmniSecret(provider.id)) : false,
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
