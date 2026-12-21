import { describe, it, expect, beforeEach, afterEach } from 'bun:test'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import type { SessionHeader } from '../types'
import { getHeaderMetadataSignature, mergeHeaderWithExternalMetadata, sessionPersistenceQueue } from '../persistence-queue'
import { patchSessionHeaderFile } from '../jsonl'
import { getSessionFilePath, updateSessionMetadata } from '../storage'

function makeHeader(overrides: Partial<SessionHeader> = {}): SessionHeader {
  return {
    id: 's1',
    workspaceRootPath: '~/.craft-agent/workspaces/ws',
    createdAt: 1,
    lastUsedAt: 2,
    messageCount: 0,
    tokenUsage: {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheCreationTokens: 0,
      totalTokens: 0,
      costUsd: 0,
      contextTokens: 0,
    },
    ...overrides,
  }
}

describe('session persistence header conflict helpers', () => {
  it('metadata signature ignores non-metadata fields', () => {
    const a = makeHeader({ name: 'A', lastUsedAt: 100 })
    const b = makeHeader({ name: 'A', lastUsedAt: 999, messageCount: 42 })

    expect(getHeaderMetadataSignature(a)).toBe(getHeaderMetadataSignature(b))
  })

  it('metadata signature changes when metadata changes', () => {
    const a = makeHeader({ name: 'A', labels: ['x'] })
    const b = makeHeader({ name: 'B', labels: ['x'] })

    expect(getHeaderMetadataSignature(a)).not.toBe(getHeaderMetadataSignature(b))
  })

  it('merge preserves external metadata while keeping local computed fields', () => {
    const local = makeHeader({
      name: 'Local Name',
      labels: ['local'],
      isFlagged: false,
      sessionStatus: 'todo',
      permissionMode: 'allow-all',
      hasUnread: true,
      lastReadMessageId: 'm-local',
      messageCount: 99,
      lastUsedAt: 500,
    })

    const disk = makeHeader({
      name: 'Disk Name',
      labels: ['disk'],
      isFlagged: true,
      sessionStatus: 'needs-review',
      permissionMode: 'safe',
      hasUnread: false,
      lastReadMessageId: 'm-disk',
      messageCount: 1,
      lastUsedAt: 50,
    })

    const merged = mergeHeaderWithExternalMetadata(local, disk)

    expect(merged.name).toBe('Disk Name')
    expect(merged.labels).toEqual(['disk'])
    expect(merged.isFlagged).toBe(true)
    expect(merged.sessionStatus).toBe('needs-review')
    expect(merged.permissionMode).toBe('safe')
    expect(merged.hasUnread).toBe(false)
    expect(merged.lastReadMessageId).toBe('m-disk')

    // Local computed/runtime persistence fields remain local
    expect(merged.messageCount).toBe(99)
    expect(merged.lastUsedAt).toBe(500)
  })

  it('startup scenario: external metadata differs from local signature', () => {
    const local = makeHeader({ name: 'Local Name', labels: ['local'] })
    const disk = makeHeader({ name: 'External Name', labels: ['external'] })

    const localSig = getHeaderMetadataSignature(local)
    const diskSig = getHeaderMetadataSignature(disk)

    // This is the condition used by persistence queue at startup:
    // no previousSig yet, disk differs from local → preserve external metadata.
    const hasExternalMetadataChange = diskSig !== localSig
      && (undefined === undefined || diskSig !== undefined)

    expect(hasExternalMetadataChange).toBe(true)

    const merged = mergeHeaderWithExternalMetadata(local, disk)
    expect(merged.name).toBe('External Name')
    expect(merged.labels).toEqual(['external'])
  })
})

describe('header-only metadata persistence', () => {
  let root = ''
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'persist-queue-'))
  })
  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  function seedSession(sessionId: string, extraHeader: Record<string, unknown> = {}) {
    const file = getSessionFilePath(root, sessionId)
    mkdirSync(dirname(file), { recursive: true })
    const header = {
      id: sessionId,
      workspaceRootPath: root,
      name: 'original',
      sessionStatus: 'todo',
      createdAt: 1,
      lastUsedAt: 1,
      messageCount: 2,
      tokenUsage: { inputTokens: 0, outputTokens: 0, totalTokens: 0, contextTokens: 0, costUsd: 0 },
      ...extraHeader,
    }
    // Message lines deliberately contain fields/spacing a rebuild would not reproduce byte-for-byte.
    const messages = [
      JSON.stringify({ id: 'm1', type: 'user', content: '客户张伟 13800138000', timestamp: 1, note: 'keep  spaces' }),
      JSON.stringify({ id: 'm2', type: 'assistant', content: '⟦PER-AAAAA⟧ 已经处理', timestamp: 2 }),
    ]
    writeFileSync(file, [JSON.stringify(header), ...messages].join('\n') + '\n', 'utf-8')
    return { file, messages }
  }

  it('patchSessionHeaderFile updates only the header line and keeps message lines identical', () => {
    const { file, messages } = seedSession('patch-1', { hidden: true })

    const patched = patchSessionHeaderFile(file, { sessionStatus: 'done', labels: ['x'], hidden: undefined })
    expect(patched?.sessionStatus).toBe('done')

    const raw = readFileSync(file, 'utf-8')
    const lines = raw.split('\n')
    expect(lines.slice(1).filter(Boolean)).toEqual(messages)
    const header = JSON.parse(lines[0]!)
    expect(header.sessionStatus).toBe('done')
    expect(header.labels).toEqual(['x'])
    expect('hidden' in header).toBe(false)
    // Derived fields that only a message rebuild would recompute stay as they were.
    expect(header.messageCount).toBe(2)
    expect(raw.endsWith('\n')).toBe(true)
  })

  it('updateSessionMetadata is header-only and can clear fields', async () => {
    const { file, messages } = seedSession('meta-1', { hasUnread: true, lastReadMessageId: 'm1' })

    await updateSessionMetadata(root, 'meta-1', { sessionStatus: 'done', labels: ['x'] })
    await updateSessionMetadata(root, 'meta-1', { hasUnread: undefined, lastReadMessageId: undefined })

    const lines = readFileSync(file, 'utf-8').split('\n').filter(Boolean)
    expect(lines.slice(1)).toEqual(messages)
    const header = JSON.parse(lines[0]!)
    expect(header.sessionStatus).toBe('done')
    expect(header.labels).toEqual(['x'])
    expect('hasUnread' in header).toBe(false)
    expect('lastReadMessageId' in header).toBe(false)
  })

  it('a header patch and a debounced full write do not lose either change', async () => {
    const { file } = seedSession('merge-1')

    sessionPersistenceQueue.enqueue({
      id: 'merge-1',
      workspaceRootPath: root,
      name: 'from snapshot',
      sessionStatus: 'todo',
      createdAt: 1,
      lastUsedAt: 1,
      messages: [{ id: 'm9', type: 'user', content: '⟦PER-BBBBB⟧', timestamp: 9 }],
      tokenUsage: { inputTokens: 0, outputTokens: 0, totalTokens: 0, contextTokens: 0, costUsd: 0 },
    } as never)

    const ok = await sessionPersistenceQueue.patchHeader('merge-1', root, { sessionStatus: 'done' })
    expect(ok).toBe(true)
    await sessionPersistenceQueue.flush('merge-1')

    const lines = readFileSync(file, 'utf-8').trim().split('\n')
    const header = JSON.parse(lines[0]!)
    expect(header.sessionStatus).toBe('done')
    // The snapshot's message line is on disk (and its plaintext sibling is not).
    expect(lines.slice(1).map((l) => JSON.parse(l).id)).toEqual(['m9'])
    expect(readFileSync(file, 'utf-8')).not.toContain('客户张伟')
  })
})
