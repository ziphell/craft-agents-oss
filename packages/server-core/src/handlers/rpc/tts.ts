/**
 * The workspace's speech synthesizer, read and written by the settings page.
 *
 * One provider (火山引擎 Seed TTS) with its own file and key, the same split recognition and
 * understanding use. The key never leaves the credential store; saving rewrites `tts.json`, and
 * the timeline tool reads it at call time.
 */

import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { RPC_CHANNELS } from '@craft-agent/shared/protocol'
import {
  clearTtsSecret,
  normalizeTtsConfig,
  readTtsConfig,
  readTtsSecret,
  synthesizeSpeech,
  ttsConfigPath,
  writeTtsConfig,
  writeTtsSecret,
  type TtsConfig,
} from '@craft-agent/shared/media'
import { probeTimelineSources } from '@craft-agent/shared/timeline/probe-node'
import { getWorkspaceAllowedDirs, validateFilePath } from '@craft-agent/server-core/handlers'
import type { RpcServer } from '@craft-agent/server-core/transport'
import type { HandlerDeps } from '../handler-deps'

export const HANDLED_CHANNELS = [
  RPC_CHANNELS.tts.CONFIG,
  RPC_CHANNELS.tts.CONFIG_SAVE,
  RPC_CHANNELS.tts.SYNTHESIZE,
] as const

/**
 * Rebuild every session's tool list after the speech setup changed: `tts_tool` is offered only
 * once `tts.json` exists, so saving it is the moment the door may appear on the next turn.
 */
function refreshSessionTools(): void {
  void import('@craft-agent/shared/agent')
    .then((agent) => agent.invalidateAllSessionToolsCaches())
    .catch(() => {})
}

export function registerTtsHandlers(server: RpcServer, deps: HandlerDeps): void {
  void deps

  server.handle(RPC_CHANNELS.tts.CONFIG, async () => {
    const { config, problem } = readTtsConfig()
    return {
      config,
      path: ttsConfigPath(),
      problem,
      hasKey: Boolean(await readTtsSecret(config.provider)),
    }
  })

  server.handle(
    RPC_CHANNELS.tts.CONFIG_SAVE,
    async (_ctx, request: { config: TtsConfig; apiKey?: string; clearKey?: boolean }) => {
      try {
        const config = normalizeTtsConfig(request?.config)
        if (request?.clearKey === true) await clearTtsSecret(config.provider)
        const typed = typeof request?.apiKey === 'string' ? request.apiKey.trim() : ''
        if (typed) await writeTtsSecret(config.provider, typed)
        const saved = writeTtsConfig(config)
        refreshSessionTools()
        return {
          ok: true,
          config: saved,
          hasKey: Boolean(await readTtsSecret(config.provider)),
        }
      } catch (error) {
        return {
          ok: false,
          message: error instanceof Error ? error.message : String(error),
        }
      }
    },
  )

  /**
   * The panel's "配音": one script into one mp3 at a path inside the workspace.
   *
   * The file is the artifact, so the panel can add it as an ordinary audio clip and take the whole
   * insert as one undo step. Duration comes from the provider's word clock; when it is absent the
   * same MediaBunny probe the render host uses measures the file.
   */
  server.handle(
    RPC_CHANNELS.tts.SYNTHESIZE,
    async (
      ctx,
      request: {
        text: string
        outPath: string
        voiceId?: string
        language?: string
        speed?: number
        instructions?: string[]
      },
    ) => {
      const workspaceId =
        ctx.workspaceId ?? deps.windowManager?.getWorkspaceForWindow(ctx.webContentsId!)
      const safePath = await validateFilePath(
        request.outPath,
        getWorkspaceAllowedDirs(workspaceId, { sessionManager: deps.sessionManager }),
      )
      if (!safePath) return { ok: false, message: '配音的输出路径不在这个工作区里' }

      const synth = await synthesizeSpeech({
        text: request.text,
        ...(request.voiceId ? { voiceId: request.voiceId } : {}),
        ...(request.language ? { language: request.language } : {}),
        ...(request.speed !== undefined ? { speed: request.speed } : {}),
        ...(request.instructions && request.instructions.length > 0
          ? { instructions: request.instructions }
          : {}),
      })
      if (!synth.ok || !synth.audio) {
        return { ok: false, message: synth.message ?? '语音合成失败。' }
      }

      await mkdir(dirname(safePath), { recursive: true })
      await writeFile(safePath, Buffer.from(synth.audio))

      let duration = synth.duration ?? 0
      if (!(duration > 0)) {
        try {
          const [info] = await probeTimelineSources([safePath])
          duration = info?.duration ?? 0
        } catch {
          // The panel names the file when it cannot place it.
        }
      }
      return {
        ok: true,
        path: safePath,
        ...(duration > 0 ? { duration } : {}),
        ...(synth.facts?.voiceId ? { voice: synth.facts.voiceId } : {}),
      }
    },
  )
}
