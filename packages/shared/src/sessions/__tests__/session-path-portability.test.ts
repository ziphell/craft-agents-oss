import { describe, it, expect } from 'bun:test'
import type { SessionHeader, StoredMessage } from '../types'
import { expandSessionPath, makeSessionHeaderPortable, makeSessionMessagePortable } from '../jsonl'

const WINDOWS_SESSION_DIR = 'C:\\Users\\Ryan\\.craft-agent\\workspaces\\ws\\sessions\\261209-rapid-chrome'
const POSIX_SESSION_DIR = '/Users/ryan/.craft-agent/workspaces/ws/sessions/261209-rapid-chrome'

function message(overrides: Partial<StoredMessage> = {}): StoredMessage {
  return { id: 'm1', type: 'assistant', content: '', ...overrides }
}

function stored(sessionDir: string, value: StoredMessage): StoredMessage {
  return JSON.parse(expandSessionPath(JSON.stringify(value), sessionDir)) as StoredMessage
}

describe('session path portability', () => {
  it('leaves message text exactly as written', () => {
    const content = `![图](${WINDOWS_SESSION_DIR}\\data\\sample.png)`
    const original = message({ content })

    const portable = makeSessionMessagePortable(original, WINDOWS_SESSION_DIR)
    const restored = stored(WINDOWS_SESSION_DIR, portable)

    expect(portable.content).toBe(content)
    expect(restored.content).toBe(content)
  })

  it('leaves forward-slash text in a message alone', () => {
    const content = '![图](C:/Users/Ryan/.craft-agent/workspaces/ws/sessions/261209-rapid-chrome/data/sample.png)'
    const original = message({ content })

    const portable = makeSessionMessagePortable(original, WINDOWS_SESSION_DIR)

    expect(portable.content).toBe(content)
    expect(JSON.stringify(portable)).toContain(content)
  })

  it('does not copy a message with nothing of its own to make portable', () => {
    const original = message({ content: 'hello' })
    expect(makeSessionMessagePortable(original, WINDOWS_SESSION_DIR)).toBe(original)
  })

  it('tokenizes attachment pointers and restores them unchanged', () => {
    const storedPath = `${WINDOWS_SESSION_DIR}\\attachments\\a.png`
    const thumbnailPath = `${WINDOWS_SESSION_DIR}\\attachments\\a.thumb.png`
    const original = message({
      type: 'user',
      content: 'see attached',
      attachments: [{
        id: 'a',
        type: 'image',
        name: 'a.png',
        mimeType: 'image/png',
        size: 1,
        storedPath,
        thumbnailPath,
      }],
    })

    const portable = makeSessionMessagePortable(original, WINDOWS_SESSION_DIR)
    const line = JSON.stringify(portable)

    expect(line).toContain('{{SESSION_PATH}}')
    expect(line).not.toContain('Users')
    expect(portable.attachments?.[0]?.storedPath).toBe('{{SESSION_PATH}}\\attachments\\a.png')

    const restored = JSON.parse(expandSessionPath(line, WINDOWS_SESSION_DIR)) as StoredMessage
    expect(restored.attachments?.[0]?.storedPath).toBe(storedPath)
    expect(restored.attachments?.[0]?.thumbnailPath).toBe(thumbnailPath)
  })

  it('does not tokenize a sibling folder that shares the prefix', () => {
    const sibling = `${WINDOWS_SESSION_DIR}2\\attachments\\a.png`
    const original = message({
      type: 'user',
      content: '',
      attachments: [{
        id: 'a',
        type: 'image',
        name: 'a.png',
        mimeType: 'image/png',
        size: 1,
        storedPath: sibling,
      }],
    })

    const portable = makeSessionMessagePortable(original, WINDOWS_SESSION_DIR)

    expect(portable.attachments?.[0]?.storedPath).toBe(sibling)
  })

  it('tokenizes the same fields on POSIX without touching anything else', () => {
    const storedPath = `${POSIX_SESSION_DIR}/attachments/a.png`
    const original = message({
      type: 'user',
      content: `[a](${POSIX_SESSION_DIR}/data/sample.md)`,
      attachments: [{
        id: 'a',
        type: 'image',
        name: 'a.png',
        mimeType: 'image/png',
        size: 1,
        storedPath,
      }],
    })

    const portable = makeSessionMessagePortable(original, POSIX_SESSION_DIR)

    expect(portable.content).toBe(original.content)
    expect(portable.attachments?.[0]?.storedPath).toBe('{{SESSION_PATH}}/attachments/a.png')
    expect(stored(POSIX_SESSION_DIR, portable).attachments?.[0]?.storedPath).toBe(storedPath)
  })

  it('expands a legacy token to the folder spelled as the folder is, never mixed', () => {
    const line = '{"id":"m","type":"assistant","content":"![x]({{SESSION_PATH}}\\\\data\\\\sample.png)"}'

    const expanded = expandSessionPath(line, WINDOWS_SESSION_DIR)
    const parsed = JSON.parse(expanded) as StoredMessage

    expect(expanded).not.toContain('{{SESSION_PATH}}')
    expect(parsed.content).toBe(`![x](${WINDOWS_SESSION_DIR}\\data\\sample.png)`)
  })

  it('tokenizes and restores the header plan path', () => {
    const planPath = `${WINDOWS_SESSION_DIR}\\plans\\a.plan.md`
    const header = {
      id: 's1',
      workspaceRootPath: '~/.craft-agent/workspaces/ws',
      createdAt: 1,
      lastUsedAt: 2,
      messageCount: 0,
      tokenUsage: {
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        costUsd: 0,
        contextTokens: 0,
      },
      pendingPlanExecution: { planPath, awaitingCompaction: false },
    } as SessionHeader

    const portable = makeSessionHeaderPortable(header, WINDOWS_SESSION_DIR)
    expect(portable.pendingPlanExecution?.planPath).toBe('{{SESSION_PATH}}\\plans\\a.plan.md')

    const restored = JSON.parse(expandSessionPath(JSON.stringify(portable), WINDOWS_SESSION_DIR)) as SessionHeader
    expect(restored.pendingPlanExecution?.planPath).toBe(planPath)
  })
})
