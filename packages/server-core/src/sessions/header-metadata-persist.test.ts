import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { getSessionFilePath, sessionPersistenceQueue } from '@craft-agent/shared/sessions/storage'
import { DEFAULT_MASKING_SETTINGS, type MaskingSettings } from '@craft-agent/shared/masking'
import { SessionManager, createManagedSession } from './SessionManager.ts'

// Regression tests for the masking-on-metadata write path:
//
//   Metadata changes (status, labels, read state, name, ...) used to go through a
//   full snapshot save, which hydrated and re-masked the whole transcript whenever
//   masking was on. On a long old session that pegged the main process for minutes.
//   These lock in that a metadata change now patches only the header line:
//   message lines stay byte-for-byte as they are on disk, nothing is hydrated,
//   and the masking runtime is never invoked.

describe('metadata-only writes leave the transcript alone', () => {
  let tmpRoot: string
  let sm: SessionManager

  beforeEach(() => {
    tmpRoot = mkdtempSync(join(tmpdir(), 'sm-header-meta-'))
    sm = new SessionManager()
  })

  afterEach(() => {
    rmSync(tmpRoot, { recursive: true, force: true })
  })

  function workspace() {
    return {
      id: 'ws_test',
      name: 'Test Workspace',
      rootPath: tmpRoot,
      createdAt: Date.now(),
    }
  }

  function seedSessionFile(
    sessionId: string,
    extraHeader: Record<string, unknown>,
    messageLines: string[],
  ) {
    const file = getSessionFilePath(tmpRoot, sessionId)
    mkdirSync(dirname(file), { recursive: true })
    const header = {
      id: sessionId,
      workspaceRootPath: tmpRoot,
      name: 'original',
      sessionStatus: 'todo',
      createdAt: 1,
      lastUsedAt: 1,
      messageCount: messageLines.length,
      tokenUsage: { inputTokens: 0, outputTokens: 0, totalTokens: 0, contextTokens: 0, costUsd: 0 },
      ...extraHeader,
    }
    writeFileSync(file, [JSON.stringify(header), ...messageLines].join('\n') + '\n', 'utf-8')
    return { file, header, messageLines }
  }

  function registerManaged(sessionId: string, head: Record<string, unknown>, overrides?: Record<string, unknown>) {
    const managed = createManagedSession(
      { id: sessionId, name: 'original', sessionStatus: 'todo', createdAt: 1, lastUsedAt: 1, ...head } as never,
      workspace() as never,
      overrides as never,
    )
    ;(sm as unknown as { sessions: Map<string, unknown> }).sessions.set(sessionId, managed)
    return managed
  }

  /** Masking enabled, with a runtime that records every call it receives. */
  function stubMasking() {
    const calls = { mask: 0, maskText: 0, maskLines: 0 }
    const settings: MaskingSettings = { ...DEFAULT_MASKING_SETTINGS, enabled: true }
    const map = { salt: new Uint8Array(32), entries: new Map() }
    const runtime = {
      map,
      async mask(payload: unknown) {
        calls.mask++
        return { ok: true, masked: { payload, map }, report: { failedFields: [], tooLarge: 0, residual: [], errors: 0 } }
      },
      async maskText(text: string) {
        calls.maskText++
        return { masked: text, map }
      },
      async maskLines(texts: string[]) {
        calls.maskLines++
        return texts.map((text) => ({ masked: text, map }))
      },
    }
    ;(sm as unknown as { maskingContextFor: (m: unknown) => Promise<unknown> }).maskingContextFor = async () => ({
      settings,
      runtime,
    })
    return calls
  }

  it('a cold session metadata change updates the header without hydrating or masking', async () => {
    const id = 'cold-header-only'
    const seed = seedSessionFile(id, {}, [
      JSON.stringify({ id: 'm1', type: 'user', content: '客户张伟 13800138000', timestamp: 1 }),
      JSON.stringify({ id: 'm2', type: 'assistant', content: '收到 ⟦PER-AAAAA⟧', timestamp: 2 }),
    ])
    const managed = registerManaged(id, {})
    const calls = stubMasking()

    await sm.setSessionStatus(id, 'done')

    const lines = readFileSync(seed.file, 'utf-8').split('\n').filter(Boolean)
    expect(JSON.parse(lines[0]!).sessionStatus).toBe('done')
    // Message lines are byte-for-byte unchanged (nothing rewritten, re-masked or normalized).
    expect(lines.slice(1)).toEqual(seed.messageLines)
    // The cold transcript was never loaded into memory and the masking model never ran.
    expect(managed.messagesLoaded).toBe(false)
    expect(managed.messages).toHaveLength(0)
    expect(calls).toEqual({ mask: 0, maskText: 0, maskLines: 0 })
  })

  it('a warm session keeps its masked message lines on disk when metadata changes', async () => {
    const id = 'warm-masked-lines'
    const seed = seedSessionFile(id, { transcriptMasked: true }, [
      JSON.stringify({ id: 'm1', type: 'user', content: '⟦PER-AAAAA⟧ 的秘密', timestamp: 1 }),
    ])
    // Memory holds the plaintext, as it always does.
    const managed = registerManaged(id, { transcriptMasked: true }, { messagesLoaded: true })
    managed.messages.push({ id: 'm1', role: 'user', content: '张伟 的秘密', timestamp: 1 } as never)
    const calls = stubMasking()

    await sm.renameSession(id, 'renamed')

    const lines = readFileSync(seed.file, 'utf-8').split('\n').filter(Boolean)
    expect(JSON.parse(lines[0]!).name).toBe('renamed')
    expect(lines[1]).toBe(seed.messageLines[0]!)
    expect(readFileSync(seed.file, 'utf-8')).not.toContain('张伟')
    expect(calls).toEqual({ mask: 0, maskText: 0, maskLines: 0 })
  })

  it('an external metadata change is folded into a pending write instead of re-masking', async () => {
    const id = 'external-cold'
    const seed = seedSessionFile(id, {}, [
      JSON.stringify({ id: 'm1', type: 'user', content: '⟦PER-AAAAA⟧', timestamp: 1 }),
    ])
    const managed = registerManaged(id, {})
    const calls = stubMasking()

    // A debounced full snapshot taken before the external edit is still waiting to write.
    sessionPersistenceQueue.enqueue({
      id,
      workspaceRootPath: tmpRoot,
      name: 'original',
      sessionStatus: 'todo',
      createdAt: 1,
      lastUsedAt: 1,
      messages: [{ id: 'm1', type: 'user', content: '⟦PER-AAAAA⟧', timestamp: 1 }],
      tokenUsage: { inputTokens: 0, outputTokens: 0, totalTokens: 0, contextTokens: 0, costUsd: 0 },
    } as never)

    // What the watcher sees when another writer already changed the header on disk.
    const applyExternal = (sm as unknown as {
      applyExternalSessionMetadata: (m: unknown, header: unknown) => boolean
    }).applyExternalSessionMetadata.bind(sm)
    const changed = applyExternal(managed, {
      name: 'original',
      labels: ['edited'],
      isFlagged: false,
      sessionStatus: 'done',
      projectId: undefined,
      mode: undefined,
      kanbanColumn: undefined,
    })
    expect(changed).toBe(true)

    await sessionPersistenceQueue.flush(id)

    const lines = readFileSync(seed.file, 'utf-8').trim().split('\n')
    const header = JSON.parse(lines[0]!)
    expect(header.sessionStatus).toBe('done')
    expect(header.labels).toEqual(['edited'])
    expect(lines.slice(1)).toEqual(seed.messageLines)
    expect(managed.sessionStatus).toBe('done')
    expect(calls).toEqual({ mask: 0, maskText: 0, maskLines: 0 })
  })

  it('falls back to a full write when the session has no file yet', async () => {
    const id = 'no-file-yet'
    registerManaged(id, {}, { messagesLoaded: true })
    // No masking stub: the temp workspace has no masking config, so the write is plain.
    await sm.setSessionStatus(id, 'done')

    const file = getSessionFilePath(tmpRoot, id)
    expect(existsSync(file)).toBe(true)
    const header = JSON.parse(readFileSync(file, 'utf-8').split('\n')[0]!)
    expect(header.sessionStatus).toBe('done')
  })
})
