import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { LOOP_MAX_ROUNDS, type LoopVerdictLine } from '@craft-agent/shared/projects'
import { SessionManager, createManagedSession } from './SessionManager.ts'

// Loop mode: after a turn ends naturally with nothing queued, the server forks the conversation
// into a hidden judge session and lets its verdict decide whether the next round starts. A turn
// the person stopped, an error, a queued message, a mode change or the round cap keeps the loop
// from continuing — and anything the person does while the judge runs voids its answer.

type StopReason = 'complete' | 'interrupted' | 'error' | 'timeout'

describe('loop mode auto-continuation', () => {
  let tmpRoot: string
  let sm: SessionManager

  beforeEach(() => {
    tmpRoot = mkdtempSync(join(tmpdir(), 'sm-loop-'))
    sm = new SessionManager()
  })

  afterEach(() => {
    rmSync(tmpRoot, { recursive: true, force: true })
  })

  function buildSession(id: string, opts?: { mode?: 'goal' | 'loop' }) {
    const workspace = { id: 'ws_test', name: 'Test Workspace', rootPath: tmpRoot, createdAt: Date.now() }
    const managed = createManagedSession({ id, name: 'loop test' }, workspace as never, { messagesLoaded: true })
    managed.mode = opts?.mode ?? 'loop'
    managed.messages = [{
      id: 'm1',
      role: 'assistant',
      content: 'Worked on it.',
      timestamp: Date.now(),
    }] as never
    ;(sm as unknown as { sessions: Map<string, unknown> }).sessions.set(id, managed)
    return managed
  }

  function spyOnSendMessage() {
    const calls: Array<{ id: string; msg: string; hidden?: boolean; origin?: string }> = []
    ;(sm as unknown as {
      sendMessage: (id: string, msg: string, a?: unknown, s?: unknown, opts?: { hidden?: boolean; origin?: string }) => Promise<void>
    }).sendMessage = async (id, msg, _a, _s, opts) => {
      calls.push({ id, msg, hidden: opts?.hidden, origin: opts?.origin })
    }
    return calls
  }

  /** Replace the hidden judge fork with a scripted answer; returns the number of judge runs. */
  function stubJudge(answer: (managed: ReturnType<typeof buildSession>) => LoopVerdictLine | null | Promise<LoopVerdictLine | null>) {
    let calls = 0
    ;(sm as unknown as {
      runLoopJudge: (m: ReturnType<typeof buildSession>, finalMessageId: string) => Promise<LoopVerdictLine | null>
    }).runLoopJudge = async (managed) => {
      calls += 1
      return await answer(managed)
    }
    return () => calls
  }

  function schedule(
    managed: ReturnType<typeof buildSession>,
    reason: StopReason,
    opts: { stoppedByUser?: boolean; finalMessageId?: string | undefined } = {},
  ) {
    const stoppedByUser = opts.stoppedByUser ?? false
    const finalMessageId = 'finalMessageId' in opts ? opts.finalMessageId : 'm1'
    ;(sm as unknown as {
      scheduleLoopContinuation: (m: unknown, r: StopReason, s: boolean, id: string | undefined) => void
    }).scheduleLoopContinuation(managed, reason, stoppedByUser, finalMessageId)
  }

  const flush = (ms = 0) => new Promise<void>(resolve => setTimeout(resolve, ms))

  it('continues with a hidden system message carrying the round and what the judge said is left', async () => {
    const managed = buildSession('loop-continue')
    stubJudge(() => ({ verdict: 'continue', note: 'update the tests' }))
    const calls = spyOnSendMessage()

    schedule(managed, 'complete')
    await flush()

    expect(managed.loopRounds).toBe(1)
    expect(calls.length).toBe(1)
    expect(calls[0]!.hidden).toBe(true)
    expect(calls[0]!.origin).toBe('system')
    expect(calls[0]!.msg).toContain('<loop round="1" of="10">')
    expect(calls[0]!.msg).toContain('Still left to do: update the tests')
    // A visible line tells the person a round is under way, carrying what the judge named.
    expect(managed.messages.some(m => m.role === 'info' && m.content.includes('Loop continues — round 1 of 10: update the tests'))).toBe(true)
  })

  it('continues when the judge gave no verdict line', async () => {
    const managed = buildSession('loop-no-verdict')
    stubJudge(() => null)
    const calls = spyOnSendMessage()

    schedule(managed, 'complete')
    await flush()

    expect(calls.length).toBe(1)
    expect(calls[0]!.msg).toContain('<loop round="1" of="10">')
    expect(calls[0]!.msg).not.toContain('Still left to do:')
  })

  it('stops on DONE and BLOCKED and resets the round counter', async () => {
    const done = buildSession('loop-done')
    const blocked = buildSession('loop-blocked')
    done.loopRounds = 3
    stubJudge((managed) => managed.id === 'loop-done'
      ? { verdict: 'done' }
      : { verdict: 'blocked', note: 'need the API key' })
    const calls = spyOnSendMessage()

    schedule(done, 'complete')
    schedule(blocked, 'complete')
    await flush()

    expect(calls).toEqual([])
    expect(done.loopRounds).toBeUndefined()
    expect(blocked.loopRounds).toBeUndefined()
    // Both endings leave a visible note saying why the loop stopped.
    expect(done.messages.some(m => m.role === 'info' && m.content.includes('Loop finished'))).toBe(true)
    expect(blocked.messages.some(m => m.role === 'info' && m.content.includes('waiting for you: need the API key'))).toBe(true)
  })

  it('does not judge after a stop, an error, a non-empty queue, another mode, or without a new reply', async () => {
    const stopped = buildSession('loop-stopped')
    const errored = buildSession('loop-errored')
    const queued = buildSession('loop-queued')
    const goalSession = buildSession('loop-goal', { mode: 'goal' })
    const unattended = buildSession('loop-unattended')
    ;(unattended as unknown as { triggeredBy: string }).triggeredBy = 'automation'
    const noReply = buildSession('loop-no-reply')
    ;(queued as unknown as { messageQueue: unknown[] }).messageQueue = [{ message: 'person message' }]
    const judgeRuns = stubJudge(() => ({ verdict: 'continue' }))
    const calls = spyOnSendMessage()

    schedule(stopped, 'complete', { stoppedByUser: true })
    schedule(errored, 'error')
    schedule(queued, 'complete')
    schedule(goalSession, 'complete')
    schedule(unattended, 'complete')
    schedule(noReply, 'complete', { finalMessageId: undefined })
    await flush()

    expect(judgeRuns()).toBe(0)
    expect(calls).toEqual([])
  })

  it('judges the last round and stops at the cap with a visible note', async () => {
    const capped = buildSession('loop-capped')
    capped.loopRounds = LOOP_MAX_ROUNDS
    stubJudge(() => ({ verdict: 'continue', note: 'still unfinished' }))
    const calls = spyOnSendMessage()

    schedule(capped, 'complete')
    await flush()

    expect(calls).toEqual([])
    expect(capped.loopRounds).toBeUndefined()
    expect(capped.messages.some(m => m.role === 'info' && m.content.includes(`Loop stopped after ${LOOP_MAX_ROUNDS} rounds`))).toBe(true)
  })

  it('discards a verdict when the conversation moved while the judge was running', async () => {
    const managed = buildSession('loop-moved')
    stubJudge(() => ({ verdict: 'continue', note: 'more to do' }))
    const calls = spyOnSendMessage()

    schedule(managed, 'complete')
    // The person sends a message / switches mode / stops before the judge answers.
    managed.loopJudgeToken = (managed.loopJudgeToken ?? 0) + 1
    await flush()

    expect(calls).toEqual([])
    expect(managed.loopRounds).toBeUndefined()
  })

  it('discards a verdict when a new turn or a queued message appeared meanwhile', async () => {
    const newTurn = buildSession('loop-new-turn')
    const queued = buildSession('loop-late-queue')
    stubJudge(() => ({ verdict: 'continue' }))
    const calls = spyOnSendMessage()

    schedule(newTurn, 'complete')
    schedule(queued, 'complete')
    newTurn.processingGeneration += 1
    ;(queued as unknown as { messageQueue: unknown[] }).messageQueue = [{ message: 'person message' }]
    await flush()

    expect(calls).toEqual([])
    expect(newTurn.loopRounds).toBeUndefined()
    expect(queued.loopRounds).toBeUndefined()
  })
})
