/**
 * The session's request trace: how much there is, and how to clear it.
 *
 * The trace is written by the agents themselves (`trace-hook.ts`), so this door is read-mostly:
 * a panel needs a number to show and a button that deletes something. Deletion is by **whole
 * days** — that is the only unit that cannot leave a delta pointing at bytes that are gone.
 */

import { RPC_CHANNELS } from '@craft-agent/shared/protocol'
import { grepTrace, listTrace, pruneSession, readTrace, sessionUsage, type SessionUsage } from '@craft-agent/shared/agent'
import type { RpcServer } from '@craft-agent/server-core/transport'
import type { HandlerDeps } from '../handler-deps'
import { join } from 'node:path'

export const HANDLED_CHANNELS = [
  RPC_CHANNELS.trace.USAGE,
  RPC_CHANNELS.trace.PRUNE,
  RPC_CHANNELS.trace.LIST,
  RPC_CHANNELS.trace.ENTRY,
  RPC_CHANNELS.trace.SEARCH,
] as const

/** `<sessions>/<id>/llm` — the directory the hook writes into. */
function traceDir(deps: HandlerDeps, sessionId: string): string | null {
  const sessionDir = deps.sessionManager.getSessionPath(sessionId)
  return sessionDir ? join(sessionDir, 'llm') : null
}

/**
 * Base64 is elided before a body leaves the server, unless the reader asked for pictures.
 *
 * The list and search only need a snippet, so a 2 MB string of image bytes there costs the page
 * for no gain. The detail view is different: the picture *is* what the person opened the entry to
 * see, so image bytes are handed through and the renderer turns them back into an image. Other
 * payloads (a PDF document, say) stay elided with their size, so "there was bytes here, this big"
 * is still visible.
 */
function elideBytes(text: string, options: { keepImages?: boolean } = {}): string {
  return text.replace(/data:[\w.+-]+\/[\w.+-]+;base64,[A-Za-z0-9+/=]+/g, (match) => {
    const mime = /^data:([^;]+)/.exec(match)?.[1] ?? 'bytes'
    if (options.keepImages && mime.startsWith('image/')) return match
    return `⟪${mime} · ${Math.round((match.length * 3) / 4 / 1024)} KB elided⟫`
  })
}

export function registerTraceHandlers(server: RpcServer, deps: HandlerDeps): void {
  /** What this session's trace is using, so a panel can show it. */
  server.handle(RPC_CHANNELS.trace.USAGE, async (_ctx, sessionId: string): Promise<{ ok: boolean; usage?: SessionUsage; message?: string }> => {
    const dir = traceDir(deps, sessionId)
    if (!dir) return { ok: false, message: 'Session not found' }
    return { ok: true, usage: await sessionUsage(dir) }
  })

  /** The index, newest first: enough to see the shape of a conversation's requests. */
  server.handle(
    RPC_CHANNELS.trace.LIST,
    async (
      _ctx,
      request: {
        sessionId: string
        limit?: number
        kind?: 'request' | 'response' | 'tool' | 'egress' | 'compaction' | 'decision'
        origin?: 'main' | 'call_llm' | 'mini' | 'understand' | 'ask_model' | 'asr' | 'tts' | 'audio' | 'subagent' | 'compaction' | 'decision'
      },
    ) => {
      const dir = traceDir(deps, request.sessionId)
      if (!dir) return { ok: false, message: 'Session not found' }
      // The index only: listing must not rebuild bodies (the panel asks on a timer). `summary`
      // covers the whole index, so the overview is not a property of this page or filter.
      const { entries: rows, total, summary } = await listTrace(dir, {
        ...(request.limit !== undefined ? { limit: request.limit } : {}),
        ...(request.kind ? { kind: request.kind } : {}),
        ...(request.origin ? { origin: request.origin } : {}),
      })
      const entries = rows.map((entry) => ({
        id: entry.id,
        for: entry.for,
        kind: entry.kind ?? 'request',
        ts: entry.ts,
        model: entry.model,
        backend: entry.backend,
        origin: entry.origin,
        parentRequestId: entry.parentRequestId,
        parentToolUseId: entry.parentToolUseId,
        // Reserved identity fields: not written yet (subagent / cross-session trace), forwarded so
        // a reader does not have to change when they are.
        agentId: entry.agentId,
        parentAgentId: entry.parentAgentId,
        sessionId: entry.sessionId,
        parentSessionId: entry.parentSessionId,
        bytes: entry.bytes,
        addedText: entry.addedText,
        placeholders: entry.placeholders,
        status: entry.response?.status,
        stopReason: entry.response?.stopReason,
        ms: entry.response?.ms,
        usage: entry.response?.usage,
        toolName: entry.toolName,
        toolUseId: entry.toolUseId,
        toolStatus: entry.toolStatus,
        toolMs: entry.toolMs,
        egressTarget: entry.egressTarget,
        childSessionId: entry.childSessionId,
        compactionTrigger: entry.compactionTrigger,
        tokensBefore: entry.tokensBefore,
        tokensAfter: entry.tokensAfter,
        decisionFeature: entry.decisionFeature,
        decisionId: entry.decisionId,
        preview: elideBytes((entry.addedText ?? '').slice(0, 400)).replace(/\s+/g, ' '),
      }))
      return { ok: true, entries, total, summary }
    },
  )

  /** One entry, whole — image bytes included, so the panel can show the picture. */
  server.handle(
    RPC_CHANNELS.trace.ENTRY,
    async (_ctx, request: { sessionId: string; id: string }) => {
      const dir = traceDir(deps, request.sessionId)
      if (!dir) return { ok: false, message: 'Session not found' }
      const [found] = await readTrace(dir, { id: request.id })
      if (!found) return { ok: false, message: 'That entry is no longer in the trace (pruned or unreadable)' }
      return {
        ok: true,
        id: found.entry.id,
        kind: found.entry.kind ?? 'request',
        ts: found.entry.ts,
        text: elideBytes(found.body.toString('utf8'), { keepImages: true }),
      }
    },
  )

  /**
   * Find the turn that said something.
   *
   * The index only carries what a turn *added*, so a phrase from the middle of a prompt — or
   * from a tool result — is only in the bodies. `grepTrace` reconstructs them in order, which is
   * why this answers a question the list cannot: it is scoped to this session, so the cost is
   * one pass over one conversation.
   */
  server.handle(
    RPC_CHANNELS.trace.SEARCH,
    async (_ctx, request: { sessionId: string; query: string; limit?: number }) => {
      const dir = traceDir(deps, request.sessionId)
      if (!dir) return { ok: false, message: 'Session not found' }
      const needle = request.query.trim()
      if (!needle) return { ok: true, hits: [] }
      const limit = Math.max(1, Math.min(200, request.limit ?? 50))
      const hits = await grepTrace(dir, needle, { limit })
      return {
        ok: true,
        hits: hits.map((hit) => ({
          id: hit.id,
          ts: hit.ts,
          model: hit.model,
          snippet: elideBytes(hit.snippet).replace(/\s+/g, ' '),
        })),
      }
    },
  )

  /**
   * Clear it.
   *
   * `keepDays` follows the module's convention: `1` keeps today, `0` (or omitted) removes
   * everything. `maxBytes` is the runaway guard, applied after the age rule.
   */
  server.handle(
    RPC_CHANNELS.trace.PRUNE,
    async (
      _ctx,
      request: { sessionId: string; keepDays?: number; maxBytes?: number },
    ): Promise<{ ok: boolean; deletedDays?: string[]; usage?: SessionUsage; message?: string }> => {
      const dir = traceDir(deps, request.sessionId)
      if (!dir) return { ok: false, message: 'Session not found' }
      const result = await pruneSession(dir, {
        ...(request.keepDays !== undefined ? { keepDays: request.keepDays } : {}),
        ...(request.maxBytes !== undefined ? { maxBytes: request.maxBytes } : {}),
      })
      return { ok: true, deletedDays: result.deletedDays, usage: result.usage }
    },
  )
}
