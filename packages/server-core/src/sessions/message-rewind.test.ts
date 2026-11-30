/**
 * Rewind: cutting a transcript without leaving the model remembering the cut.
 *
 * The JSONL is a transcript; the model's memory is the provider's SDK session. So
 * `rewindTo` has to do two things at once — drop the rows *and* re-point the
 * session at a fork of its own SDK session taken at the last surviving assistant
 * turn. These tests cover the half that runs without a provider: the cut, the
 * fork parameters, the anchor sidecar and the one broadcast. A session with no
 * surviving anchor must refuse rather than continue on a context that still
 * holds the removed text.
 */

import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { resolveBackendContext } from '@craft-agent/shared/agent/backend'
import { ensureSessionDir, getSessionPath, saveSession } from '@craft-agent/shared/sessions'
import { SessionManager, createManagedSession } from './SessionManager.ts'

/** The sidecar the session's provider reads its cut points from. */
function anchorFileFor(provider: string): { file: string; entry: (sdkSessionId: string, turnId: string) => unknown } {
  return provider === 'pi'
    ? { file: 'pi-turn-anchors.json', entry: (_sdk, turnId) => turnId }
    : { file: 'claude-turn-anchors.json', entry: (sdk, turnId) => ({ sdkSessionId: sdk, sdkMessageUuid: turnId }) }
}

describe('rewindTo', () => {
  let tmpRoot: string
  let sm: SessionManager
  let events: Array<Record<string, unknown>>

  beforeEach(() => {
    tmpRoot = mkdtempSync(join(tmpdir(), 'sm-rewind-'))
    sm = new SessionManager()
    events = []
    sm.setEventSink((_channel, _target, event) => events.push(event as Record<string, unknown>))
  })

  afterEach(() => {
    rmSync(tmpRoot, { recursive: true, force: true })
  })

  async function seedSession(id: string) {
    const workspace = { id: 'ws-test', name: 'Test Workspace', rootPath: tmpRoot, createdAt: Date.now() }
    const managed = createManagedSession({ id, name: 'rewind test' }, workspace as never, {
      messagesLoaded: true,
    })
    managed.messages = [
      { id: 'm1', role: 'user', content: 'first', timestamp: 1 } as never,
      { id: 'm2', role: 'assistant', content: 'answer', timestamp: 2 } as never,
      { id: 'm3', role: 'user', content: 'second', timestamp: 3 } as never,
      { id: 'm4', role: 'assistant', content: 'answer 2', timestamp: 4 } as never,
    ]
    managed.sdkSessionId = 'sdk-old'
    managed.conversationId = id
    managed.conversationStartedAt = Date.now()
    managed.tokenUsage = { inputTokens: 10, outputTokens: 10, totalTokens: 20, contextTokens: 20, costUsd: 0 }
    ;(sm as unknown as { sessions: Map<string, unknown> }).sessions.set(id, managed)

    ensureSessionDir(tmpRoot, id)
    await saveSession({
      id,
      workspaceRootPath: tmpRoot,
      createdAt: managed.createdAt ?? Date.now(),
      lastUsedAt: Date.now(),
      conversationId: id,
      conversationStartedAt: managed.conversationStartedAt,
      sdkSessionId: 'sdk-old',
      messages: managed.messages.map(message => ({ ...message, type: message.role })),
    } as never)

    return managed
  }

  /** Write anchors for `ids` into whichever sidecar this session's provider reads. */
  function seedAnchors(id: string, ids: string[]): { file: string; path: string } {
    const provider = resolveBackendContext({}).provider
    const { file, entry } = anchorFileFor(provider)
    const sessionPath = getSessionPath(tmpRoot, id)
    mkdirSync(join(sessionPath, 'meta'), { recursive: true })
    const path = join(sessionPath, 'meta', file)
    const anchors: Record<string, unknown> = {}
    ids.forEach((messageId, index) => {
      anchors[messageId] = entry('sdk-old', provider === 'pi' ? `entry-${index}` : `msg_${index}abc`)
    })
    writeFileSync(path, JSON.stringify({ version: 1, anchors }), 'utf-8')
    return { file, path }
  }

  function readAnchors(path: string): Record<string, unknown> {
    if (!existsSync(path)) return {}
    return (JSON.parse(readFileSync(path, 'utf-8')) as { anchors: Record<string, unknown> }).anchors
  }

  it('cuts the transcript, forks the SDK session at the last surviving turn, and broadcasts once', async () => {
    const id = 'rewind-1'
    const managed = await seedSession(id)
    const anchors = seedAnchors(id, ['m2', 'm4'])

    const result = await sm.rewindTo(id, 'm3')

    expect(result).toEqual({ removedCount: 2, messageCount: 2, forked: true, degraded: false })
    expect(managed.messages.map(message => message.id)).toEqual(['m1', 'm2'])

    // The next turn must fork the session's own SDK context at m2 …
    expect(managed.sdkSessionId).toBeUndefined()
    expect(managed.branchContextStrategy).toBe('sdk-fork')
    expect(managed.branchFromSdkSessionId).toBe('sdk-old')
    expect(managed.branchFromSdkTurnId).toBeDefined()
    // … and the derived list row follows the shorter transcript.
    expect(managed.messageCount).toBe(2)
    expect(managed.lastFinalMessageId).toBe('m2')

    // The removed turn's anchor must not survive: a later fork would resume past the cut.
    const remaining = readAnchors(anchors.path)
    expect(Object.keys(remaining)).toEqual(['m2'])

    const rewinds = events.filter(event => event.type === 'transcript_rewound')
    expect(rewinds).toHaveLength(1)
    expect(rewinds[0]).toMatchObject({ sessionId: id, fromMessageId: 'm3', removedCount: 2, forked: true })
  }, 20000)

  it('empties the transcript without a fork when the cut is the first message', async () => {
    const id = 'rewind-first'
    const managed = await seedSession(id)

    const result = await sm.rewindTo(id, 'm1')

    expect(result).toEqual({ removedCount: 4, messageCount: 0, forked: false, degraded: false })
    expect(managed.messages).toEqual([])
    expect(managed.sdkSessionId).toBeUndefined()
    expect(managed.branchFromSdkSessionId).toBeUndefined()
    expect(managed.branchFromSdkTurnId).toBeUndefined()
  }, 20000)

  it('refuses while a turn is running', async () => {
    const id = 'rewind-busy'
    const managed = await seedSession(id)
    managed.isProcessing = true

    await expect(sm.rewindTo(id, 'm2')).rejects.toMatchObject({ code: 'CONVERSATION_UNAVAILABLE' })
    expect(managed.messages).toHaveLength(4)
    managed.isProcessing = false
  })

  it('re-primes from the kept transcript when no anchor survives the cut', async () => {
    const id = 'rewind-no-anchor'
    const managed = await seedSession(id)
    // No sidecar at all: an imported conversation, a replaced SDK lineage, a pruned uuid — the kept
    // transcript is still the whole truth, so the cut goes through and the next turn is seeded.
    const result = await sm.rewindTo(id, 'm3')

    expect(result).toEqual({ removedCount: 2, messageCount: 2, forked: false, degraded: true })
    expect(managed.messages.map(message => message.id)).toEqual(['m1', 'm2'])
    expect(managed.branchContextStrategy).toBe('seeded-fresh-session')
    expect(events.filter(event => event.type === 'transcript_rewound')).toHaveLength(1)
  }, 20000)

  it('rejects a message that is not in this conversation', async () => {
    const id = 'rewind-missing'
    await seedSession(id)

    await expect(sm.rewindTo(id, 'nope')).rejects.toMatchObject({ code: 'REWIND_UNAVAILABLE' })
  })

  it('deleteMessage removes the message and everything after it', async () => {
    const id = 'delete-tail'
    const managed = await seedSession(id)
    seedAnchors(id, ['m2', 'm4'])

    const result = await sm.deleteMessage(id, 'm3')

    expect(result).toEqual({ removedCount: 2, messageCount: 2, forked: true, degraded: false })
    expect(managed.messages.map(message => message.id)).toEqual(['m1', 'm2'])
    expect(events.filter(event => event.type === 'transcript_rewound')).toHaveLength(1)
  }, 20000)

  it('deleteMessage rejects an unknown message and a busy session', async () => {
    const id = 'delete-guards'
    const managed = await seedSession(id)

    await expect(sm.deleteMessage(id, 'nope')).rejects.toMatchObject({ code: 'REWIND_UNAVAILABLE' })

    managed.isProcessing = true
    await expect(sm.deleteMessage(id, 'm3')).rejects.toMatchObject({ code: 'CONVERSATION_UNAVAILABLE' })
    expect(managed.messages).toHaveLength(4)
    managed.isProcessing = false
  })

  it('editAndResend only accepts a question with content and leaves state intact when it refuses', async () => {
    const id = 'edit-guards'
    const managed = await seedSession(id)
    seedAnchors(id, ['m2', 'm4'])

    // An answer is not a question.
    await expect(sm.editAndResend(id, 'm2', 'new words')).rejects.toMatchObject({ code: 'REWIND_UNAVAILABLE' })
    // Nor is an empty edit on a message that had no attachment to keep.
    await expect(sm.editAndResend(id, 'm3', '   ')).rejects.toMatchObject({ code: 'REWIND_UNAVAILABLE' })
    // A missing message.
    await expect(sm.editAndResend(id, 'nope', 'new words')).rejects.toMatchObject({ code: 'REWIND_UNAVAILABLE' })

    expect(managed.messages).toHaveLength(4)
    expect(managed.sdkSessionId).toBe('sdk-old')
    expect(events.filter(event => event.type === 'transcript_rewound')).toHaveLength(0)
  }, 20000)

  it('editAndResend refuses while a turn is running', async () => {
    const id = 'edit-busy'
    const managed = await seedSession(id)
    managed.isProcessing = true

    await expect(sm.editAndResend(id, 'm3', 'new words')).rejects.toMatchObject({
      code: 'CONVERSATION_UNAVAILABLE',
    })
    managed.isProcessing = false
  })
})

describe('regenerateLastTurn', () => {
  let tmpRoot: string
  let sm: SessionManager

  beforeEach(() => {
    tmpRoot = mkdtempSync(join(tmpdir(), 'sm-regenerate-'))
    sm = new SessionManager()
  })

  afterEach(() => {
    rmSync(tmpRoot, { recursive: true, force: true })
  })

  it('refuses a conversation with no question to re-run', async () => {
    const id = 'regen-empty'
    const workspace = { id: 'ws-test', name: 'Test Workspace', rootPath: tmpRoot, createdAt: Date.now() }
    const managed = createManagedSession({ id, name: 'regen test' }, workspace as never, {
      messagesLoaded: true,
    })
    managed.messages = [{ id: 'a1', role: 'assistant', content: 'hi', timestamp: 1 } as never]
    ;(sm as unknown as { sessions: Map<string, unknown> }).sessions.set(id, managed)
    ensureSessionDir(tmpRoot, id)

    await expect(sm.regenerateLastTurn(id)).rejects.toMatchObject({ code: 'REWIND_UNAVAILABLE' })
  })

  it('refuses while a turn is running', async () => {
    const id = 'regen-busy'
    const workspace = { id: 'ws-test', name: 'Test Workspace', rootPath: tmpRoot, createdAt: Date.now() }
    const managed = createManagedSession({ id, name: 'regen busy' }, workspace as never, {
      messagesLoaded: true,
    })
    managed.messages = [{ id: 'u1', role: 'user', content: 'hello', timestamp: 1 } as never]
    managed.isProcessing = true
    ;(sm as unknown as { sessions: Map<string, unknown> }).sessions.set(id, managed)
    ensureSessionDir(tmpRoot, id)

    await expect(sm.regenerateLastTurn(id)).rejects.toMatchObject({ code: 'CONVERSATION_UNAVAILABLE' })
  })
})

describe('rewindTo — a compacted conversation', () => {
  let tmpRoot: string
  let sm: SessionManager
  let events: Array<Record<string, unknown>>

  beforeEach(() => {
    tmpRoot = mkdtempSync(join(tmpdir(), 'sm-rewind-compact-'))
    sm = new SessionManager()
    events = []
    sm.setEventSink((_channel, _target, event) => events.push(event as Record<string, unknown>))
  })

  afterEach(() => {
    rmSync(tmpRoot, { recursive: true, force: true })
  })

  /** m1..m4 as usual, plus the marker a compaction leaves in the transcript after m2. */
  async function seedCompactedSession(id: string, anchored: string[] = ["m4"]) {
    const workspace = { id: 'ws-test', name: 'Test Workspace', rootPath: tmpRoot, createdAt: Date.now() }
    const managed = createManagedSession({ id, name: 'compacted' }, workspace as never, {
      messagesLoaded: true,
    })
    managed.messages = [
      { id: 'm1', role: 'user', content: 'first', timestamp: 1 } as never,
      { id: 'm2', role: 'assistant', content: 'answer', timestamp: 2 } as never,
      {
        id: 'c1',
        role: 'info',
        content: 'Compacted Conversation',
        statusType: 'compaction_complete',
        timestamp: 3,
      } as never,
      { id: 'm3', role: 'user', content: 'second', timestamp: 4 } as never,
      { id: 'm4', role: 'assistant', content: 'answer 2', timestamp: 5 } as never,
    ]
    managed.sdkSessionId = 'sdk-old'
    managed.conversationId = id
    managed.conversationStartedAt = Date.now()
    ;(sm as unknown as { sessions: Map<string, unknown> }).sessions.set(id, managed)

    ensureSessionDir(tmpRoot, id)
    await saveSession({
      id,
      workspaceRootPath: tmpRoot,
      createdAt: managed.createdAt ?? Date.now(),
      lastUsedAt: Date.now(),
      conversationId: id,
      conversationStartedAt: managed.conversationStartedAt,
      sdkSessionId: 'sdk-old',
      messages: managed.messages.map(message => ({ ...message, type: message.role })),
    } as never)

    const provider = resolveBackendContext({}).provider
    const { file, entry } = anchorFileFor(provider)
    const sessionPath = getSessionPath(tmpRoot, id)
    mkdirSync(join(sessionPath, 'meta'), { recursive: true })
    writeFileSync(
      join(sessionPath, 'meta', file),
      JSON.stringify({
        version: 1,
        anchors: Object.fromEntries(anchored.map(turn => [turn, entry('sdk-old', `msg_${turn}abc`)])),
      }),
      'utf-8',
    )
    return managed
  }

  it('refuses to cut into the part that only exists as a summary, and changes nothing', async () => {
    const id = 'compact-1'
    const managed = await seedCompactedSession(id)
    const before = managed.messages.map(message => message.id)

    await expect(sm.rewindTo(id, 'm2')).rejects.toThrow(/compacted into a summary/)
    // The message the cut was asked for is before the boundary, so nothing moved.
    expect(managed.messages.map(message => message.id)).toEqual(before)
    expect(managed.sdkSessionId).toBe('sdk-old')
    expect(events.filter(event => event.type === 'transcript_rewound')).toHaveLength(0)
  })

  it('refuses at the marker itself — that turn is the summary', async () => {
    const id = 'compact-2'
    await seedCompactedSession(id)
    await expect(sm.rewindTo(id, 'c1')).rejects.toThrow(/compacted into a summary/)
  })

  it('allows a cut after the compaction, and points the branch field at a surviving turn', async () => {
    const id = 'compact-3'
    const managed = await seedCompactedSession(id, ['m2', 'm4'])

    const result = await sm.rewindTo(id, 'm4')
    expect(result.forked).toBe(true)
    expect(managed.messages.map(message => message.id)).toEqual(['m1', 'm2', 'c1', 'm3'])
    // `branchFromMessageId` is the turn the session continues from (m2 has no anchor here, so the
    // cut at m4 forked at m4's own anchor) — never the removed message.
    expect(managed.branchFromMessageId).not.toBe('m4')
    expect(managed.branchFromMessageId).toBe('m2')
  })
})

describe('rewindTo — no fork point left', () => {
  let tmpRoot: string
  let sm: SessionManager
  let events: Array<Record<string, unknown>>

  beforeEach(() => {
    tmpRoot = mkdtempSync(join(tmpdir(), 'sm-rewind-degraded-'))
    sm = new SessionManager()
    events = []
    sm.setEventSink((_channel, _target, event) => events.push(event as Record<string, unknown>))
  })

  afterEach(() => {
    rmSync(tmpRoot, { recursive: true, force: true })
  })

  /** A conversation with messages and an SDK session, but no anchor sidecar at all. */
  async function seedSessionWithoutAnchors(id: string) {
    const workspace = { id: 'ws-test', name: 'Test Workspace', rootPath: tmpRoot, createdAt: Date.now() }
    const managed = createManagedSession({ id, name: 'no anchors' }, workspace as never, {
      messagesLoaded: true,
    })
    managed.messages = [
      { id: 'm1', role: 'user', content: 'first', timestamp: 1 } as never,
      { id: 'm2', role: 'assistant', content: 'answer', timestamp: 2 } as never,
      { id: 'm3', role: 'user', content: 'second', timestamp: 3 } as never,
      { id: 'm4', role: 'assistant', content: 'answer 2', timestamp: 4 } as never,
    ]
    managed.sdkSessionId = 'sdk-old'
    managed.conversationId = id
    managed.conversationStartedAt = Date.now()
    ;(sm as unknown as { sessions: Map<string, unknown> }).sessions.set(id, managed)

    ensureSessionDir(tmpRoot, id)
    await saveSession({
      id,
      workspaceRootPath: tmpRoot,
      createdAt: managed.createdAt ?? Date.now(),
      lastUsedAt: Date.now(),
      conversationId: id,
      conversationStartedAt: managed.conversationStartedAt,
      sdkSessionId: 'sdk-old',
      messages: managed.messages.map(message => ({ ...message, type: message.role })),
    } as never)
    return managed
  }

  it('re-primes from the kept transcript instead of refusing, and says it did', async () => {
    const id = 'degraded-1'
    const managed = await seedSessionWithoutAnchors(id)

    const result = await sm.rewindTo(id, 'm3')

    expect(result).toEqual({ removedCount: 2, messageCount: 2, forked: false, degraded: true })
    expect(managed.messages.map(message => message.id)).toEqual(['m1', 'm2'])
    expect(managed.sdkSessionId).toBeUndefined()
    // The seed path a Branch falls back to: strategy set, seed not yet applied, no fork lineage.
    expect(managed.branchContextStrategy).toBe('seeded-fresh-session')
    expect(managed.branchSeedApplied).toBe(false)
    expect(managed.branchFromSdkSessionId).toBeUndefined()

    const rewinds = events.filter(event => event.type === 'transcript_rewound')
    expect(rewinds).toHaveLength(1)
    expect(rewinds[0]).toMatchObject({ degraded: true, forked: false })
  })

  it('still refuses when the kept part is a compaction summary — a seed would re-inflate it', async () => {
    const id = 'degraded-2'
    const managed = await seedSessionWithoutAnchors(id)
    // A compaction marker sits inside the kept region (before the cut at m4).
    managed.messages.splice(2, 0, {
      id: 'c1',
      role: 'info',
      content: 'Compacted Conversation',
      statusType: 'compaction_complete',
      timestamp: 3,
    } as never)

    await expect(sm.rewindTo(id, 'm4')).rejects.toThrow(/compaction summary/)
    expect(managed.messages).toHaveLength(5)
  })
})
