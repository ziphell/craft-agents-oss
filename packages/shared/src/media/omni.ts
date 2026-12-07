/**
 * The file side of the omni settings: read, write, and whether understanding can listen.
 *
 * `omni.json` holds only what the person chose; the wire itself is provider knowledge kept in
 * `omni-config.ts`, and only the key belongs to the person — the same split recognition uses.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { CONFIG_DIR } from '../config/paths.ts'
import {
  DEFAULT_OMNI_CONFIG,
  normalizeOmniConfig,
  omniConfigUsesConnection,
  omniWire,
  type OmniConfig,
} from './omni-config.ts'

export const OMNI_CONFIG_FILE = 'omni.json'

export function omniConfigPath(): string {
  return join(CONFIG_DIR, OMNI_CONFIG_FILE)
}

/** The settings, read from disk. */
export function readOmniConfig(): { config: OmniConfig; problem?: string } {
  const path = omniConfigPath()
  if (!existsSync(path)) return { config: DEFAULT_OMNI_CONFIG }
  try {
    return { config: normalizeOmniConfig(JSON.parse(readFileSync(path, 'utf8'))) }
  } catch (error) {
    return {
      config: DEFAULT_OMNI_CONFIG,
      problem: `${path} 读不了：${error instanceof Error ? error.message : String(error)}`,
    }
  }
}

export function writeOmniConfig(config: OmniConfig): OmniConfig {
  const path = omniConfigPath()
  mkdirSync(dirname(path), { recursive: true })
  const normalized = normalizeOmniConfig(config)
  writeFileSync(path, `${JSON.stringify(normalized, null, 2)}\n`, 'utf8')
  return normalized
}

/**
 * What is wrong with this configuration, in a sentence a person can act on.
 *
 * "Not configured" is not a problem — it is the valid choice that turns the omni routes off. Only
 * a half-written choice is reported: a provider whose wire cannot resolve a model. The key is read
 * from the credential store where it is used, so a missing key is one actionable refusal at the
 * moment of the request.
 */
export function omniConfigProblem(config: OmniConfig): string | undefined {
  const wire = omniWire(config)
  if (!wire) return undefined
  if (!wire.model) return 'OpenAI 兼容的多模态服务还没有填模型名。'
  return undefined
}

/**
 * Whether `understand_tool` may take the omni routes: a provider is chosen and its wire resolves
 * to a model. The key is deliberately not part of the answer, for the same reason as
 * `asrReady` — a missing key is named at the call, not guessed here.
 */
export function omniReady(config: OmniConfig = readOmniConfig().config): boolean {
  const wire = omniWire(config)
  return wire !== null && Boolean(wire.model)
}

/**
 * Whether understanding asks this conversation's own connection, like `call_llm`.
 *
 * The default, and also what an absent or unreadable settings file means; only a real provider
 * takes understanding elsewhere.
 */
export function omniUsesConnection(config: OmniConfig = readOmniConfig().config): boolean {
  try {
    return omniConfigUsesConnection(config)
  } catch {
    return true
  }
}
