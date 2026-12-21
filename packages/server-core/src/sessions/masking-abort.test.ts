import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { getSessionFilePath } from '@craft-agent/shared/sessions/storage'
import {
  createAbortError,
  DEFAULT_MASKING_SETTINGS,
  type MaskingSettings,
} from '@craft-agent/shared/masking'
import { SessionManager, createManagedSession } from './SessionManager.ts'

// Cooperative cancellation: long masking work (a save pass, a transcript upgrade) stops
// between model chunks when its session is deleted or its masking settings change, instead of
// running to completion under old settings. Aborting is an `AbortError`, never a masking
// refusal, so nothing is written and the save loop re-runs with the new settings.

describe('cooperative cancellation of masking work', () => {
  let tmpRoot: string
  let sm: SessionManager

  beforeEach(() => {
    tmpRoot = mkdtempSync(join(tmpdir(), 'sm-mask-abort-'))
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

  function registerManaged(sessionId: string, overrides?: Record<string, unknown>) {
    const managed = createManagedSession(
      { id: sessionId, name: 'test', createdAt: 1, lastUsedAt: 1 } as never,
      workspace() as never,
      overrides as never,
    )
    ;(sm as unknown as { sessions: Map<string, unknown> }).sessions.set(sessionId, managed)
    return managed
  }

  function seedHeader(sessionId: string, extra: Record<string, unknown> = {}) {
    const file = getSessionFilePath(tmpRoot, sessionId)
    mkdirSync(dirname(file), { recursive: true })
    const header = {
      id: sessionId,
      workspaceRootPath: tmpRoot,
      name: 'test',
      createdAt: 1,
      lastUsedAt: 1,
      messageCount: 0,
      tokenUsage: { inputTokens: 0, outputTokens: 0, totalTokens: 0, contextTokens: 0, costUsd: 0 },
      ...extra,
    }
    writeFileSync(file, JSON.stringify(header) + '\n', 'utf-8')
    return file
  }

  /** A task that runs until its signal aborts, then rejects with an AbortError. */
  function abortable(signal: AbortSignal): Promise<never> {
    return new Promise((_, reject) => {
      const fail = () => reject(createAbortError(signal.reason))
      if (signal.aborted) fail()
      else signal.addEventListener('abort', fail, { once: true })
    })
  }

  type ManagerInternals = {
    runMaskingWork: <T>(sessionId: string, task: (signal: AbortSignal) => Promise<T>) => Promise<T>
    persistSession: (managed: unknown) => void
    flushSession: (sessionId: string) => Promise<void>
    maskingContextFor: (managed: unknown) => Promise<{ settings: MaskingSettings; runtime: unknown }>
  }

  it('turning a session masking setting off stops its in-flight masking work', async () => {
    const id = 'abort-setting'
    seedHeader(id)
    registerManaged(id)
    const manager = sm as unknown as ManagerInternals

    let started!: () => void
    const startedP = new Promise<void>((resolve) => { started = resolve })
    const work = manager.runMaskingWork(id, (signal) => {
      started()
      return abortable(signal)
    })
    await startedP

    sm.setSessionMasking(id, false)

    await expect(work).rejects.toMatchObject({
      name: 'AbortError',
      message: 'session masking setting changed',
    })
    // Let the fire-and-forget header patch settle before the temp dir goes away.
    await new Promise((resolve) => setTimeout(resolve, 10))
  })

  it('deleting a session stops its in-flight masking work', async () => {
    const id = 'abort-delete'
    seedHeader(id)
    registerManaged(id)
    const manager = sm as unknown as ManagerInternals

    let started!: () => void
    const startedP = new Promise<void>((resolve) => { started = resolve })
    const work = manager.runMaskingWork(id, (signal) => {
      started()
      return abortable(signal)
    })
    await startedP

    await sm.deleteSession(id)

    await expect(work).rejects.toMatchObject({ name: 'AbortError', message: 'session deleted' })
    expect((sm as unknown as { sessions: Map<string, unknown> }).sessions.has(id)).toBe(false)
  })

  it('workspace masking setting changes stop work for that workspace only', async () => {
    const otherRoot = mkdtempSync(join(tmpdir(), 'sm-mask-abort-b-'))
    try {
      const sessions = (sm as unknown as { sessions: Map<string, unknown> }).sessions
      const a = createManagedSession(
        { id: 'abort-ws-a', name: 'a', createdAt: 1, lastUsedAt: 1 } as never,
        workspace() as never,
      )
      const b = createManagedSession(
        { id: 'abort-ws-b', name: 'b', createdAt: 1, lastUsedAt: 1 } as never,
        { ...workspace(), id: 'ws_other', rootPath: otherRoot } as never,
      )
      sessions.set('abort-ws-a', a)
      sessions.set('abort-ws-b', b)
      const manager = sm as unknown as ManagerInternals
      const workA = manager.runMaskingWork('abort-ws-a', (signal) => abortable(signal))
      const workB = manager.runMaskingWork('abort-ws-b', (signal) => abortable(signal))

      sm.abortWorkspaceMaskingWork(tmpRoot)

      await expect(workA).rejects.toMatchObject({
        name: 'AbortError',
        message: 'masking settings changed',
      })
      let bSettled = false
      void workB.then(
        () => { bSettled = true },
        () => { bSettled = true },
      )
      await new Promise((resolve) => setTimeout(resolve, 10))
      expect(bSettled).toBe(false)

      sm.abortWorkspaceMaskingWork(otherRoot)
      await expect(workB).rejects.toMatchObject({
        name: 'AbortError',
        message: 'masking settings changed',
      })
    } finally {
      rmSync(otherRoot, { recursive: true, force: true })
    }
  })

  it('a save pass stopped by a settings change re-runs and still writes', async () => {
    const id = 'abort-retry'
    const file = seedHeader(id)
    const managed = registerManaged(id, { messagesLoaded: true })
    managed.messages.push({ id: 'm1', role: 'user', content: '客户张伟', timestamp: 1 } as never)
    const manager = sm as unknown as ManagerInternals

    let started!: () => void
    const startedP = new Promise<void>((resolve) => { started = resolve })
    let calls = 0
    let firstSignal: AbortSignal | undefined
    const settings: MaskingSettings = { ...DEFAULT_MASKING_SETTINGS, enabled: true }
    const map = { salt: new Uint8Array(32), entries: new Map() }
    const runtime = {
      map,
      async mask(payload: unknown, options?: { signal?: AbortSignal }) {
        calls++
        if (calls === 1) {
          firstSignal = options?.signal
          started()
          return abortable(options!.signal!)
        }
        return {
          ok: true,
          masked: { payload, map },
          report: { failedFields: [], tooLarge: 0, residual: [], errors: 0 },
        }
      },
      async maskText(text: string) {
        return { masked: text, map }
      },
      async maskLines(texts: string[]) {
        return texts.map((text) => ({ masked: text, map }))
      },
    }
    manager.maskingContextFor = async () => ({ settings, runtime })

    manager.persistSession(managed)
    await startedP

    sm.setSessionMasking(id, false)
    await manager.flushSession(id)

    expect(firstSignal?.aborted).toBe(true)
    expect(calls).toBeGreaterThanOrEqual(2)
    expect(readFileSync(file, 'utf-8')).toContain('"id":"m1"')
  })
})
