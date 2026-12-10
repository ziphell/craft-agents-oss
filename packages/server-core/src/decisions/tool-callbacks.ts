/**
 * Decision Tool Callbacks
 *
 * Backend implementation of the agent-facing `decide` session tool. One
 * instance per session, wired by SessionManager into the session-scoped tool
 * callback registry (next to `pages`). Every call:
 *
 *   1. resolves a client from settings + credentials (flag → enabled → feature
 *      toggle → key), failing closed with a message the agent can relay. The
 *      resolution is reused for a short window so a 200-item batch does not
 *      re-read config.json and the credential vault 200 times;
 *   2. masks the request (state and question text) under the session's masking switch —
 *      refusing the call when it cannot be masked — and runs the decision under the caller's
 *      deadline;
 *   3. writes a decision record (feature `decide_tool`) and a trace entry: decisions.jsonl
 *      keeps the digest and answers, the session trace keeps the masked request.
 *
 * Nothing here grants authority: the result is advice for the agent.
 */

import type { DecisionToolCallbacks, DecisionToolRequest, DecisionToolResult } from '@craft-agent/session-tools-core'
import {
  buildDecisionRecord,
  getDecisionRecorder,
  resolveDecisionClient,
  toDecisionFailure,
  type DecisionClientResolution,
  type DecisionRecorder,
  type DecisionRequest,
  type DecisionState,
  type ResolveDecisionClientOptions,
} from '@craft-agent/shared/decisions'
import {
  maskDecisionRequest,
  resolveDecisionEgress,
  traceDecisionCall,
  type DecisionEgressContext,
} from './egress'

export interface DecisionToolCallbacksDeps {
  sessionId: string
  log?: (message: string) => void
  /** Injectable for tests; defaults to the shared resolver. */
  resolveClient?: (options: ResolveDecisionClientOptions) => Promise<DecisionClientResolution>
  /** Injectable for tests; defaults to the process-wide recorder. */
  recorder?: DecisionRecorder
  /** How long one resolution (settings + key) is reused across calls. */
  resolutionTtlMs?: number
  /** Injectable clock for tests. */
  now?: () => number
  /** Test seam: where this session may send, instead of the host's per-session resolver. */
  egress?: DecisionEgressContext
}

/** Long enough to cover a batch, short enough that a Settings toggle applies within a second. */
export const DECISION_RESOLUTION_TTL_MS = 1_000

export function buildDecisionToolCallbacks(deps: DecisionToolCallbacksDeps): DecisionToolCallbacks {
  const resolveClient = deps.resolveClient ?? resolveDecisionClient
  const recorder = deps.recorder ?? getDecisionRecorder()
  const ttlMs = deps.resolutionTtlMs ?? DECISION_RESOLUTION_TTL_MS
  const now = deps.now ?? (() => Date.now())

  let cached: { at: number; promise: Promise<DecisionClientResolution> } | null = null
  const resolveCached = (): Promise<DecisionClientResolution> => {
    if (cached && now() - cached.at < ttlMs) return cached.promise
    const promise = resolveClient({ feature: 'decideTool' })
    cached = { at: now(), promise }
    // Never cache a rejected resolution
    promise.catch(() => { if (cached?.promise === promise) cached = null })
    return promise
  }

  let cachedEgress: { at: number; promise: Promise<DecisionEgressContext | undefined> } | null = null
  const resolveEgressCached = (): Promise<DecisionEgressContext | undefined> => {
    if (deps.egress !== undefined) return Promise.resolve(deps.egress)
    if (cachedEgress && now() - cachedEgress.at < ttlMs) return cachedEgress.promise
    const promise = resolveDecisionEgress(deps.sessionId)
    cachedEgress = { at: now(), promise }
    promise.catch(() => { if (cachedEgress?.promise === promise) cachedEgress = null })
    return promise
  }

  return {
    async decide(request: DecisionToolRequest): Promise<DecisionToolResult> {
      let resolution: DecisionClientResolution
      try {
        resolution = await resolveCached()
      } catch (error) {
        // Fail closed even when settings/credential access itself blows up.
        const failure = toDecisionFailure(error)
        deps.log?.(`[decide] resolver failed: ${failure.message}`)
        return { ok: false, error: failure }
      }
      if (!resolution.ok) {
        deps.log?.(`[decide] unavailable: ${resolution.failure.kind} — ${resolution.failure.message}`)
        return { ok: false, error: resolution.failure }
      }

      // The request is about to leave the machine: mask it first when the session's switch is
      // on. No context / a runtime that will not open is a refusal, not "the switch must be off".
      let egress: DecisionEgressContext | undefined
      try {
        egress = await resolveEgressCached()
      } catch (error) {
        const failure = toDecisionFailure(error)
        deps.log?.(`[decide] egress unavailable: ${failure.message}`)
        return { ok: false, error: { kind: 'unavailable', message: 'Masking is on and this request could not be masked, so it was not sent to the decision model.' } }
      }
      if (egress?.blocked) {
        deps.log?.('[decide] skipped: no session to check masking against')
        return { ok: false, error: { kind: 'unavailable', message: 'This conversation cannot reach the decision model right now.' } }
      }

      const { client, provider, endpoint } = resolution.value
      // The tool schema is a looser mirror of the shared types; the client
      // validates the request before anything leaves the process.
      const requested: DecisionRequest = {
        state: request.state as DecisionState,
        questions: request.questions as DecisionRequest['questions'],
        deadlineMs: request.deadlineMs,
      }
      // Question instructions carry agent-written text too, so the whole request is masked.
      const masked = await maskDecisionRequest(egress, { state: requested.state, questions: requested.questions }, deps.log)
      if (!masked.ok) return { ok: false, error: { kind: 'unavailable', message: masked.message } }
      const decisionRequest: DecisionRequest = { ...requested, ...masked.request }

      const startedAt = performance.now()
      try {
        const result = await client.decide(decisionRequest)
        const record = buildDecisionRecord({
          feature: 'decide_tool',
          provider,
          model: endpoint.model,
          questions: decisionRequest.questions,
          result,
          sessionId: deps.sessionId,
          meta: request.meta,
        })
        void recorder.append(record)
        traceDecisionCall(egress, {
          feature: 'decide_tool',
          provider,
          model: endpoint.model,
          state: decisionRequest.state,
          questions: decisionRequest.questions,
          answers: result.answers,
          usage: result.usage,
          latencyMs: result.latencyMs,
          ...(record.id ? { decisionId: record.id } : {}),
        })
        return {
          ok: true,
          model: result.model,
          answers: result.answers,
          usage: result.usage,
          latencyMs: result.latencyMs,
          truncated: result.state.truncated,
        }
      } catch (error) {
        const failure = toDecisionFailure(error)
        const latencyMs = Math.round(performance.now() - startedAt)
        const record = buildDecisionRecord({
          feature: 'decide_tool',
          provider,
          model: endpoint.model,
          questions: decisionRequest.questions,
          error,
          latencyMs,
          sessionId: deps.sessionId,
          meta: request.meta,
        })
        void recorder.append(record)
        traceDecisionCall(egress, {
          feature: 'decide_tool',
          provider,
          model: endpoint.model,
          state: decisionRequest.state,
          questions: decisionRequest.questions,
          latencyMs,
          ...(record.id ? { decisionId: record.id } : {}),
          error: failure,
        })
        deps.log?.(`[decide] failed: ${failure.kind} — ${failure.message}`)
        return { ok: false, error: failure }
      }
    },
  }
}
