import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { getSessionFilePath } from '@craft-agent/shared/sessions/storage'
import { SessionManager, createManagedSession } from './SessionManager.ts'

// Regression test for the High-severity finding in eb81086e:
//
//   sendMessage's `{ accepted, messageId }` ack contract was returning before
//   the user message hit disk because `persistSession` only enqueues with a
//   500ms debounce. A crash inside the debounce window after ack would lose
//   the message.
//
// The fix added `await this.flushSession(managed.id)` between persistSession
// and onAck. This test locks that ordering by reading the session file from
// inside the onAck callback and asserting the user message is already there.

describe('sendMessage durability', () => {
  let tmpRoot: string
  let sm: SessionManager

  beforeEach(() => {
    tmpRoot = mkdtempSync(join(tmpdir(), 'sm-durability-'))
    sm = new SessionManager()
  })

  afterEach(() => {
    rmSync(tmpRoot, { recursive: true, force: true })
  })

  function buildSession(id: string) {
    const workspace = {
      id: 'ws_test',
      name: 'Test Workspace',
      rootPath: tmpRoot,
      createdAt: Date.now(),
    }
    const managed = createManagedSession(
      { id, name: 'durability test' },
      workspace as never,
      { messagesLoaded: true },
    )
    ;(sm as unknown as { sessions: Map<string, unknown> }).sessions.set(id, managed)
    return managed
  }

  function readPersistedMessageIds(sessionId: string): string[] {
    const path = getSessionFilePath(tmpRoot, sessionId)
    if (!existsSync(path)) return []
    const lines = readFileSync(path, 'utf-8').trim().split('\n')
    // First line is the header, remaining lines are messages.
    return lines.slice(1).map(l => JSON.parse(l)).map(m => m.id as string)
  }

  it('user message is on disk before onAck fires (normal branch)', async () => {
    const sessionId = 'durability-normal'
    buildSession(sessionId)

    let ackedMessageId: string | null = null
    let onDiskAtAck = false

    // sendMessage continues past the ack into agent-init, which would throw
    // because we haven't called `setSessionPlatform()` in this minimal test
    // harness. That's fine — we only care about the persist+flush+ack ordering
    // that happens before agent-init. Catch the post-ack rejection.
    await sm
      .sendMessage(
        sessionId,
        'hello',
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        (messageId) => {
          ackedMessageId = messageId
          onDiskAtAck = readPersistedMessageIds(sessionId).includes(messageId)
        },
      )
      .catch(() => { /* expected post-ack agent-init failure */ })

    expect(ackedMessageId).not.toBeNull()
    expect(onDiskAtAck).toBe(true)
  })

  it('user message is on disk before onAck fires (mid-stream / queued branch)', async () => {
    const sessionId = 'durability-midstream'
    const managed = buildSession(sessionId)
    // Force the mid-stream branch. Agent is null, so redirect() falls back to
    // false and the queue path runs.
    managed.isProcessing = true

    let ackedMessageId: string | null = null
    let onDiskAtAck = false

    await sm.sendMessage(
      sessionId,
      'queued message',
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      (messageId) => {
        ackedMessageId = messageId
        onDiskAtAck = readPersistedMessageIds(sessionId).includes(messageId)
      },
    )

    expect(ackedMessageId).not.toBeNull()
    expect(onDiskAtAck).toBe(true)
  })

  it('flushSession waits only for the pass covering its call, not for later saves to drain', async () => {
    const sessionId = 'flush-bounded'
    const managed = buildSession(sessionId)
    const sessionManager = sm as unknown as {
      maskStoredSession: (m: unknown, snapshot: unknown) => Promise<unknown>
      persistSession: (m: unknown) => void
      flushSession: (id: string) => Promise<void>
    }

    // Hold every masking pass on a gate the test opens by hand.
    const gates: Array<() => void> = []
    sessionManager.maskStoredSession = async (_m, snapshot) => {
      await new Promise<void>((resolve) => gates.push(resolve))
      return snapshot
    }
    const nextGate = async (): Promise<() => void> => {
      while (gates.length === 0) await new Promise((r) => setTimeout(r, 0))
      return gates.shift()!
    }
    const persist = (content: string) => {
      managed.messages.push({ id: `m-${content}`, role: 'user', content, timestamp: Date.now() } as never)
      sessionManager.persistSession(managed)
    }

    persist('one')
    const gate1 = await nextGate() // pass 1 is running

    persist('two')
    const flushed = sessionManager.flushSession(sessionId)

    gate1()
    const gate2 = await nextGate() // pass 2 covers 'two'

    // A save arriving while the covering pass runs belongs to pass 3 — flush must not wait for it.
    persist('three')
    gate2()

    const outcome = await Promise.race([
      flushed.then(() => 'flushed'),
      new Promise<string>((resolve) => setTimeout(() => resolve('timeout'), 300)),
    ])
    expect(outcome).toBe('flushed')
    // Pass 3 is still parked on its gate, and what landed on disk covers 'two'.
    expect(gates.length).toBe(1)
    expect(readPersistedMessageIds(sessionId)).toContain('m-two')

    // Let the parked pass finish so no state outlives the test.
    gates.shift()?.()
    await sessionManager.flushSession(sessionId)
  })
})
