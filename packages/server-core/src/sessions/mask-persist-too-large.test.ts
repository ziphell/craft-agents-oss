import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { getSessionFilePath } from '@craft-agent/shared/sessions/storage'
import {
  DEFAULT_MASKING_SETTINGS,
  MASK_REFUSED,
  MaskingRuntime,
  type MaskCodec,
} from '@craft-agent/shared/masking'
import { SessionManager, createManagedSession } from './SessionManager.ts'

// Regression test for the silent-loss bug:
//
//   A single message field over the masking inspection bound (200k chars) made
//   `maskStoredSession` throw, which dropped the whole snapshot before it was
//   queued. Because the masked-message cache is only filled on success, every
//   later save of that session failed the same way — the session silently
//   stopped persisting for good. Now the offending field is stored as the
//   visible `⟦MASK-REFUSED⟧` marker and the rest of the snapshot still lands.

/** Identity codec: this test is about persistence, not cryptography. */
const codec: MaskCodec = {
  encode: (b) => Buffer.from(b),
  decode: (b) => Buffer.from(b),
}

describe('persisting a session with an oversized message', () => {
  let tmpRoot: string
  let sm: SessionManager

  beforeEach(() => {
    tmpRoot = mkdtempSync(join(tmpdir(), 'sm-mask-large-'))
    sm = new SessionManager()
  })

  afterEach(() => {
    rmSync(tmpRoot, { recursive: true, force: true })
  })

  it('redacts the oversized field, writes the snapshot, and later saves keep landing', async () => {
    const sessionId = 'too-large-persist'
    const workspace = {
      id: 'ws_test',
      name: 'Test Workspace',
      rootPath: tmpRoot,
      createdAt: Date.now(),
    }
    const managed = createManagedSession(
      { id: sessionId, name: 'too large' },
      workspace as never,
      { messagesLoaded: true },
    )
    const sessions = (sm as unknown as { sessions: Map<string, unknown> }).sessions
    sessions.set(sessionId, managed)

    // A runtime with the model layer off (regex + terms only): the too-large rule does not
    // depend on the detector, so this does not need the ONNX model.
    const settings = {
      ...DEFAULT_MASKING_SETTINGS,
      enabled: true,
      terms: ['星云科技'],
    }
    const dir = join(tmpRoot, 'sessions', sessionId)
    mkdirSync(dir, { recursive: true })
    const runtime = await MaskingRuntime.open({ dir, settings, codec })
    const manager = sm as unknown as {
      maskingContextFor: (m: unknown) => Promise<{ settings: unknown; runtime: unknown }>
      persistSession: (m: unknown) => void
      flushSession: (id: string) => Promise<void>
    }
    manager.maskingContextFor = async () => ({ settings, runtime })

    const big = `构建日志 at 星云科技: ${'a'.repeat(200_010)}`
    managed.messages.push(
      { id: 'm-user', role: 'user', content: '先看看 星云科技', timestamp: 1 } as never,
      { id: 'm-tool', role: 'tool', content: 'Running Bash...', toolName: 'Bash', toolUseId: 't1', toolResult: big, timestamp: 2 } as never,
      { id: 'm-after', role: 'user', content: '继续', timestamp: 3 } as never,
    )

    manager.persistSession(managed)
    await manager.flushSession(sessionId)

    const file = getSessionFilePath(tmpRoot, sessionId)
    const raw = readFileSync(file, 'utf-8')
    const lines = raw.trim().split('\n')
    const stored = lines.slice(1).map((line) => JSON.parse(line))
    expect(stored.map((m) => m.id)).toEqual(['m-user', 'm-tool', 'm-after'])

    const tool = stored.find((m) => m.id === 'm-tool')
    expect(tool.toolResult).toBe(MASK_REFUSED)
    // Nothing plaintext — neither the huge text nor a term the runtime masks — reaches the disk.
    expect(raw).not.toContain('星云科技')
    expect(raw).not.toContain('a'.repeat(100))

    // The session keeps persisting afterwards: the refusal neither dropped the save for good
    // nor left a message that fails every future pass.
    managed.messages.push({ id: 'm-later', role: 'user', content: '后来的消息', timestamp: 4 } as never)
    manager.persistSession(managed)
    await manager.flushSession(sessionId)

    const after = readFileSync(file, 'utf-8').trim().split('\n').slice(1).map((line) => JSON.parse(line))
    expect(after.map((m) => m.id)).toEqual(['m-user', 'm-tool', 'm-after', 'm-later'])
    expect(after.find((m) => m.id === 'm-tool').toolResult).toBe(MASK_REFUSED)
  })
})
