import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  DecisionError,
  DecisionRecorder,
  normalizeDecisionLayerSettings,
  readDecisionLog,
  resolveDecisionEndpoint,
  type DecisionClientResolution,
  type DecisionRecord,
  type DecisionRequest,
  type DecisionResult,
} from '@craft-agent/shared/decisions'
import { DECISION_COLD_AFTER_MS, DECISION_COLD_DEADLINE_MS, openDecisionPoint } from './decision-point'
import { setDecisionEgressResolver } from './egress'
import { flushTraceWrites, listTrace, readTrace } from '@craft-agent/shared/agent'

const REQUEST: DecisionRequest = { state: { message: 'hi' }, questions: { q: { type: 'noul', instructions: 'Is it a greeting?' } } }

// Before: every call ran under the 1.5 s default, and the calls after idle were the ones that timed out.
describe('cold-start deadline', () => {
  let dir: string
  let recorder: DecisionRecorder
  // Ahead of the real clock, so warmth left by other test files (real clock) reads as long idle.
  let clock: number
  const seen: number[] = []
  let failNext = false

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'decision-point-'))
    recorder = new DecisionRecorder({ path: join(dir, 'decisions.jsonl') })
    clock = Date.now() + 10 * 24 * 3600_000
    seen.length = 0
    failNext = false
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  // A distinct provider per test keeps the process-wide warmth from leaking between tests.
  function open(provider: 'laya' | 'custom', maxDeadlineMs?: number) {
    const resolveClient = async (): Promise<DecisionClientResolution> => {
      const settings = normalizeDecisionLayerSettings({ enabled: true, provider, baseUrl: 'http://127.0.0.1:9', features: { turnOutcome: true } })
      const endpoint = resolveDecisionEndpoint(settings)
      const client = {
        decide: async (request: DecisionRequest): Promise<DecisionResult> => {
          seen.push(request.deadlineMs!)
          if (failNext) { failNext = false; throw new DecisionError('timeout', 'slow') }
          return { model: 'm', modelReported: true, requestedModel: 'm', answers: { q: { type: 'noul', noul: 0.9 } }, usage: { inputTokens: 1, outputTokens: 0 }, latencyMs: 5, state: { sha256: 'x', bytes: 2, truncated: false } }
        },
      }
      return { ok: true, value: { client: client as never, settings, provider, endpoint, keySource: 'none' } }
    }
    return openDecisionPoint({ feature: 'turnOutcome', record: 'turn_outcome', resolveClient, recorder, now: () => clock, maxDeadlineMs })
  }

  it('gives the first call after idle the longer deadline, and warm calls the configured one', async () => {
    const decide = (await open('laya'))!
    await decide(REQUEST)                       // never answered: cold
    clock += 10_000
    await decide(REQUEST)                       // 10 s later: warm
    clock += DECISION_COLD_AFTER_MS
    await decide(REQUEST)                       // 30 s since the last answer: cold again
    expect(seen).toEqual([DECISION_COLD_DEADLINE_MS, 1500, DECISION_COLD_DEADLINE_MS])

    await recorder.flush()
    const records = (await readDecisionLog(recorder.path)) as DecisionRecord[]
    expect(records.map(r => r.coldStart ?? false)).toEqual([true, false, true])
  })

  it('stays under the point\'s cap, and a failed call does not count as warm', async () => {
    const decide = (await open('custom', 2_000))!
    failNext = true
    expect(await decide(REQUEST)).toBeNull()
    clock += 1_000
    await decide(REQUEST)                       // still cold: the failure did not warm it
    clock += 1_000
    await decide(REQUEST)
    expect(seen).toEqual([2_000, 2_000, 1500])
  })
})

// The decision model is an outbound call like any other: what leaves must be masked, and the
// call must be visible in the session's trace.
describe('decision egress', () => {
  let dir: string
  let recorder: DecisionRecorder
  const answers: DecisionResult = {
    model: 'm', modelReported: true, requestedModel: 'm',
    answers: { q: { type: 'noul', noul: 0.9 } },
    usage: { inputTokens: 3, outputTokens: 0 }, latencyMs: 7,
    state: { sha256: 'x', bytes: 2, truncated: false },
  }

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'decision-egress-'))
    recorder = new DecisionRecorder({ path: join(dir, 'decisions.jsonl') })
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  function resolveWith(onDecide: (request: DecisionRequest) => Promise<DecisionResult>) {
    return async (): Promise<DecisionClientResolution> => {
      const settings = normalizeDecisionLayerSettings({ enabled: true, provider: 'laya', baseUrl: 'http://127.0.0.1:9', features: { turnOutcome: true } })
      const endpoint = resolveDecisionEndpoint(settings)
      return { ok: true, value: { client: { decide: onDecide } as never, settings, provider: 'laya', endpoint, keySource: 'none' } }
    }
  }

  it('masks the state before it leaves, and traces the masked call', async () => {
    const seen: DecisionRequest[] = []
    const traceDir = join(dir, 'llm')
    const decide = (await openDecisionPoint({
      feature: 'turnOutcome',
      record: 'turn_outcome',
      sessionId: 'sess-1',
      resolveClient: resolveWith(async (request) => { seen.push(request); return answers }),
      recorder,
      egress: {
        sessionId: 'sess-1',
        traceDir,
        maskRequest: async (request) => ({ ok: true, request: { ...request, state: { message: '⟦PER-1⟧' } } }),
      },
    }))!

    expect(await decide(REQUEST)).not.toBeNull()
    // The client (and therefore the provider) never sees the plaintext.
    expect(seen[0]!.state).toEqual({ message: '⟦PER-1⟧' })

    await flushTraceWrites()
    const { entries } = await listTrace(traceDir, {})
    const decision = entries.find((entry) => entry.kind === 'decision')!
    expect(decision.origin).toBe('decision')
    expect(decision.decisionFeature).toBe('turn_outcome')
    expect(decision.decisionId).toBeTruthy()

    const [read] = await readTrace(traceDir, { id: decision.id })
    const body = JSON.parse(read!.body.toString('utf8')) as Record<string, unknown>
    expect(body.state).toEqual({ message: '⟦PER-1⟧' })
    expect(body.answers).toBeTruthy()
    expect(body.feature).toBe('turn_outcome')
  })

  it('does not call the provider when the state cannot be masked', async () => {
    const seen: DecisionRequest[] = []
    const decide = (await openDecisionPoint({
      feature: 'turnOutcome',
      record: 'turn_outcome',
      sessionId: 'sess-1',
      resolveClient: resolveWith(async (request) => { seen.push(request); return answers }),
      recorder,
      egress: { sessionId: 'sess-1', maskRequest: async () => ({ ok: false, message: 'no masker' }) },
    }))!

    expect(await decide(REQUEST)).toBeNull()
    expect(seen).toHaveLength(0)
  })

  it('fails closed when a host is installed and the point names no session', async () => {
    const seen: DecisionRequest[] = []
    setDecisionEgressResolver(async () => ({}))
    try {
      const decide = await openDecisionPoint({
        feature: 'turnOutcome',
        record: 'turn_outcome',
        resolveClient: resolveWith(async (request) => { seen.push(request); return answers }),
        recorder,
      })
      expect(decide).toBeNull()
      expect(seen).toHaveLength(0)
    } finally {
      setDecisionEgressResolver(undefined)
    }
  })
})
