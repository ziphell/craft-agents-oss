/**
 * Persisted per-channel state for the WeChat adapter.
 *
 * Two pieces of state must survive a restart, and both would otherwise cost
 * real messages:
 *
 *   - `cursor` — the `get_updates_buf` token. Without it iLink replays recent
 *     history, which the router de-duplicates but the user still sees echoed
 *     replies.
 *   - `contextTokens` — per-peer reply tokens. iLink routes a reply by the
 *     token that came with the inbound message; after a restart without the
 *     map every reply degrades to a token-less send, which lands in the wrong
 *     conversation or is dropped. This is exactly the "agent replied but
 *     WeChat shows nothing" symptom.
 *
 * File lives beside `config.json` / `bindings.json` in the workspace's
 * messaging storage directory and is written atomically (tmp + rename) so a
 * crash mid-write cannot leave a truncated JSON that locks the channel out.
 */

import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const STATE_FILE = 'wechat-state.json'

export interface WeChatChannelState {
  /** Opaque `get_updates_buf` cursor. Empty string means "from now". */
  cursor: string
  /** `chatId → context_token` for outbound reply routing. */
  contextTokens: Record<string, string>
}

export function emptyWeChatState(): WeChatChannelState {
  return { cursor: '', contextTokens: {} }
}

function statePath(dir: string): string {
  return join(dir, STATE_FILE)
}

/**
 * Read the state file. A missing or corrupt file yields empty state rather
 * than throwing: losing the cursor costs one replay, and refusing to start
 * costs the whole channel.
 */
export function loadWeChatState(dir: string): WeChatChannelState {
  const path = statePath(dir)
  const empty = emptyWeChatState()
  if (!existsSync(path)) return empty

  try {
    const parsed = JSON.parse(readFileSync(path, 'utf-8')) as Partial<WeChatChannelState> | null
    if (!parsed || typeof parsed !== 'object') return empty
    const cursor = typeof parsed.cursor === 'string' ? parsed.cursor : ''
    const tokens: Record<string, string> = {}
    const rawTokens = parsed.contextTokens
    if (rawTokens && typeof rawTokens === 'object') {
      for (const [chatId, token] of Object.entries(rawTokens)) {
        if (typeof token === 'string' && token.length > 0) tokens[chatId] = token
      }
    }
    return { cursor, contextTokens: tokens }
  } catch {
    return empty
  }
}

/**
 * Write the state file atomically. Best-effort: a failed write is logged by the
 * caller but must never abort message handling.
 */
export function saveWeChatState(dir: string, state: WeChatChannelState): void {
  const path = statePath(dir)
  const tmp = `${path}.tmp`
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  writeFileSync(tmp, JSON.stringify({ cursor: state.cursor, contextTokens: state.contextTokens }, null, 2), 'utf-8')
  try {
    renameSync(tmp, path)
  } catch (err) {
    // Windows can refuse the replace while a scanner holds the handle; a
    // non-atomic overwrite is still better than dropping the update.
    writeFileSync(path, JSON.stringify({ cursor: state.cursor, contextTokens: state.contextTokens }, null, 2), 'utf-8')
    try {
      unlinkSync(tmp)
    } catch {
      /* ignore */
    }
    throw err
  }
}
