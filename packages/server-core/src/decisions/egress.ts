/**
 * What a decision call may send, and where that call is recorded.
 *
 * The decision layer talks to its own provider (Jev / TypeSafe System One), so it is outbound
 * traffic like any model call: the request must pass the same masking switch, and the call must
 * be visible in the session's trace. Both are resolved per session by the host, through one seam:
 *
 *   - `maskRequest` masks the state and the question text before they leave; the host omits it
 *     only when masking is off.
 *   - `traceDir` is `<session>/llm`, where the masked request and the typed answers are written.
 *
 * `decisions.jsonl` stays the ledger (model, usage, outcome/follow-up joins). The trace entry is
 * the payload snapshot, linked by `decisionId` — one truth per question.
 *
 * Fail closed: when the host is installed but the session (or its masking runtime) cannot be
 * resolved, the call is not made. A decision is advice; behaving as before is always allowed.
 */

import { appendDecision } from '@craft-agent/shared/agent'
import type { DecisionQuestion, DecisionState } from '@craft-agent/shared/decisions'

/** What leaves the process for one decision call: the state and the questions (instructions). */
export interface DecisionOutgoing {
  state: DecisionState
  questions: Record<string, DecisionQuestion>
}

/** The request that may leave; `ok: false` means the call must not be made. */
export type MaskedDecisionRequest =
  | { ok: true; request: DecisionOutgoing }
  | { ok: false; message: string }

export interface DecisionEgressContext {
  /** Masking is on: every request must pass through here before `decide`. */
  maskRequest?: (request: DecisionOutgoing) => Promise<MaskedDecisionRequest>
  /** `<session>/llm` — the session's trace directory, when tracing is available. */
  traceDir?: string
  /** The conversation, carried on every trace entry. */
  sessionId?: string
  /** The host could not resolve this session: send nothing (fail closed). */
  blocked?: boolean
}

export type DecisionEgressResolver = (sessionId: string) => Promise<DecisionEgressContext | undefined>

let resolver: DecisionEgressResolver | undefined

/** Installed once by the host (SessionManager); tests leave it unset or pass their own seam. */
export function setDecisionEgressResolver(next: DecisionEgressResolver | undefined): void {
  resolver = next
}

/**
 * Resolve the egress context for a session.
 *
 * Throws when the host cannot answer (a masking runtime that will not open) — the caller fails
 * closed. With a host installed, a missing or unknown session is `blocked`, never "masking off":
 * an unknown session is not evidence that the switch is off.
 */
export async function resolveDecisionEgress(sessionId?: string): Promise<DecisionEgressContext | undefined> {
  if (!resolver) return undefined
  if (!sessionId) return { blocked: true }
  const context = await resolver(sessionId)
  return context ?? { blocked: true }
}

/**
 * Mask a request before it is sent. Never throws; `ok: false` means "do not call the provider".
 *
 * Both halves are masked: the state, and the question instructions/criteria — task descriptions
 * and agent-written questions carry user text too.
 */
export async function maskDecisionRequest(
  egress: DecisionEgressContext | undefined,
  request: DecisionOutgoing,
  log?: (line: string) => void,
): Promise<MaskedDecisionRequest> {
  if (!egress?.maskRequest) return { ok: true, request }
  try {
    return await egress.maskRequest(request)
  } catch (error) {
    log?.(`[decision] masking failed: ${error instanceof Error ? error.message : String(error)}`)
    return { ok: false, message: 'Could not mask the request before sending it to the decision model.' }
  }
}

/** One decision call, as the trace records it. `state` / `questions` are already masked. */
export interface DecisionCallTrace {
  feature: string
  provider: string
  model: string
  state: DecisionState
  questions: Record<string, unknown>
  answers?: Record<string, unknown>
  usage?: { inputTokens: number; outputTokens: number }
  latencyMs?: number
  /** The `decisions.jsonl` line this call produced, when there is one. */
  decisionId?: string
  error?: { kind: string; message: string }
}

/**
 * Record one decision call in the session trace (fire-and-forget: evidence, not a dependency).
 *
 * The body holds both sides of the call — the masked state and questions that were sent, and the
 * typed answers that came back. Option keys and probabilities only; a decision never returns prose.
 */
export function traceDecisionCall(egress: DecisionEgressContext | undefined, event: DecisionCallTrace): void {
  const dir = egress?.traceDir
  if (!dir) return
  const body = Buffer.from(
    JSON.stringify({
      feature: event.feature,
      provider: event.provider,
      model: event.model,
      ...(event.decisionId ? { decisionId: event.decisionId } : {}),
      state: event.state,
      questions: event.questions,
      ...(event.answers ? { answers: event.answers } : {}),
      ...(event.usage ? { usage: event.usage } : {}),
      ...(event.latencyMs !== undefined ? { latencyMs: Math.round(event.latencyMs) } : {}),
      ...(event.error ? { error: event.error } : {}),
    }),
  )
  void appendDecision(
    body,
    {
      backend: 'host',
      origin: 'decision',
      model: event.model,
      decisionFeature: event.feature,
      ...(event.decisionId ? { decisionId: event.decisionId } : {}),
      ...(egress?.sessionId ? { sessionId: egress.sessionId } : {}),
    },
    { dir },
  ).catch(() => undefined)
}
