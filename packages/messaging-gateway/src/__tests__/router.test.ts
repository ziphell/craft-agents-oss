/**
 * Router tests — focused on attachment forwarding.
 *
 * Covers:
 *   - text-only messages forward to sessionManager.sendMessage unchanged
 *     (regression guard for the Phase-3 rewrite).
 *   - attachments with `localPath` are materialized to FileAttachment[]
 *     and forwarded.
 *   - attachments missing `localPath` are silently dropped.
 *   - caption-less attachments still produce a send with empty text.
 *   - unbound channels fall through to Commands.handle.
 */

import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Router } from '../router'
import { BindingStore } from '../binding-store'
import type { Commands } from '../commands'
import type { IncomingMessage, PlatformAdapter } from '../types'

// Minimal 1×1 red PNG — small, valid, triggers image-type detection.
const TINY_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

let storeDir: string
let fileDir: string

beforeEach(() => {
  storeDir = mkdtempSync(join(tmpdir(), 'router-store-'))
  fileDir = mkdtempSync(join(tmpdir(), 'router-files-'))
})

afterEach(() => {
  rmSync(storeDir, { recursive: true, force: true })
  rmSync(fileDir, { recursive: true, force: true })
})

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function writeTinyPng(): string {
  const path = join(fileDir, 'tiny.png')
  writeFileSync(path, Buffer.from(TINY_PNG_B64, 'base64'))
  return path
}

function baseMsg(overrides: Partial<IncomingMessage> = {}): IncomingMessage {
  return {
    platform: 'telegram',
    channelId: 'chat-1',
    messageId: '1',
    senderId: 'user-1',
    text: 'hello',
    timestamp: Date.now(),
    raw: {},
    ...overrides,
  }
}

function makeFakeAdapter(): PlatformAdapter {
  // Only sendText is exercised by Router (for error branch); rest are unused.
  const noop = async () => {
    throw new Error('unused')
  }
  return {
    platform: 'telegram',
    capabilities: {
      messageEditing: true,
      inlineButtons: true,
      maxButtons: 10,
      maxMessageLength: 4096,
      markdown: 'v2',
      webhookSupport: false,
    },
    initialize: noop,
    destroy: noop,
    isConnected: () => true,
    onMessage: () => {},
    onButtonPress: () => {},
    sendText: mock(async () => ({ platform: 'telegram', channelId: 'chat-1', messageId: 'm' })),
    editMessage: noop,
    sendButtons: noop,
    sendTyping: async () => {},
    sendFile: noop,
  } as unknown as PlatformAdapter
}

function makeFakeSessionManager(
  sessionPath?: string,
): { sendMessage: ReturnType<typeof mock>; getSessionPath?: () => string | null } {
  return {
    sendMessage: mock(async () => {}),
    ...(sessionPath ? { getSessionPath: () => sessionPath } : {}),
  }
}

function makeFakeCommands(): { handle: ReturnType<typeof mock> } {
  return { handle: mock(async () => {}) }
}

function makeRouter() {
  const store = new BindingStore(storeDir)
  store.bind('ws1', 'sess-A', 'telegram', 'chat-1')
  const sessionManager = makeFakeSessionManager()
  const commands = makeFakeCommands()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const router = new Router(sessionManager as any, store, commands as unknown as Commands)
  return { router, store, sessionManager, commands }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Router', () => {
  it('forwards a text-only bound message to sendMessage', async () => {
    const { router, sessionManager } = makeRouter()
    await router.route(makeFakeAdapter(), baseMsg({ text: 'hi there' }))
    expect(sessionManager.sendMessage).toHaveBeenCalledTimes(1)
    const args = sessionManager.sendMessage.mock.calls[0]!
    expect(args[0]).toBe('sess-A') // sessionId
    expect(args[1]).toBe('hi there') // message
    expect(args[2]).toBeUndefined() // fileAttachments
  })

  it('materializes a localPath attachment into FileAttachment[]', async () => {
    const { router, sessionManager } = makeRouter()
    const pngPath = writeTinyPng()
    await router.route(
      makeFakeAdapter(),
      baseMsg({
        text: 'what is this?',
        attachments: [
          {
            type: 'photo',
            fileId: 'abc',
            fileName: 'my-photo.png',
            mimeType: 'image/png',
            localPath: pngPath,
          },
        ],
      }),
    )
    expect(sessionManager.sendMessage).toHaveBeenCalledTimes(1)
    const args = sessionManager.sendMessage.mock.calls[0]!
    const fileAttachments = args[2] as Array<{
      type: string
      name: string
      base64?: string
    }>
    expect(fileAttachments).toHaveLength(1)
    const first = fileAttachments[0]!
    expect(first.type).toBe('image')
    expect(first.name).toBe('my-photo.png')
    expect(first.base64 && first.base64.length).toBeGreaterThan(0)
  })

  it('copies an inbound attachment into the session and sets storedPath', async () => {
    // Both agent backends only put an attachment in front of the model when
    // `storedPath` is set; without it the file silently never reaches the
    // prompt even though the adapter handed it over successfully.
    const sessionDir = mkdtempSync(join(tmpdir(), 'router-session-'))
    try {
      const store = new BindingStore(storeDir)
      store.bind('ws1', 'sess-A', 'wechat', 'chat-9')
      const sessionManager = makeFakeSessionManager(sessionDir)
      const router = new Router(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        sessionManager as any,
        store,
        makeFakeCommands() as unknown as Commands,
      )

      const zipPath = join(fileDir, '报告.zip')
      writeFileSync(zipPath, Buffer.from('PK binary body'))

      await router.route(
        makeFakeAdapter(),
        baseMsg({
          platform: 'wechat',
          channelId: 'chat-9',
          text: '',
          attachments: [
            { type: 'document', fileId: 'f1', fileName: '报告.zip', localPath: zipPath },
          ],
        }),
      )

      expect(sessionManager.sendMessage).toHaveBeenCalledTimes(1)
      const attachments = sessionManager.sendMessage.mock.calls[0]![2] as Array<{
        name: string
        storedPath?: string
      }>
      expect(attachments).toHaveLength(1)
      const stored = attachments[0]!.storedPath
      expect(stored).toContain(join(sessionDir, 'attachments'))
      expect(stored && existsSync(stored)).toBe(true)
      expect(stored && readFileSync(stored).equals(readFileSync(zipPath))).toBe(true)
      expect(attachments[0]!.name).toBe('报告.zip')
    } finally {
      rmSync(sessionDir, { recursive: true, force: true })
    }
  })

  it('drops attachments that have no localPath', async () => {
    const { router, sessionManager } = makeRouter()
    await router.route(
      makeFakeAdapter(),
      baseMsg({
        text: 'x',
        attachments: [{ type: 'photo', fileId: 'abc' }],
      }),
    )
    expect(sessionManager.sendMessage).toHaveBeenCalledTimes(1)
    const args = sessionManager.sendMessage.mock.calls[0]!
    expect(args[2]).toBeUndefined()
  })

  it('forwards caption-less attachments with empty text', async () => {
    const { router, sessionManager } = makeRouter()
    const pngPath = writeTinyPng()
    await router.route(
      makeFakeAdapter(),
      baseMsg({
        text: '',
        attachments: [
          { type: 'photo', fileId: 'abc', localPath: pngPath },
        ],
      }),
    )
    expect(sessionManager.sendMessage).toHaveBeenCalledTimes(1)
    const args = sessionManager.sendMessage.mock.calls[0]!
    expect(args[1]).toBe('')
    const fa = args[2] as unknown[]
    expect(fa).toHaveLength(1)
  })

  it('routes unbound channels to Commands.handle', async () => {
    const { router, sessionManager, commands } = makeRouter()
    await router.route(
      makeFakeAdapter(),
      baseMsg({ channelId: 'unbound-channel', text: '/help' }),
    )
    expect(sessionManager.sendMessage).not.toHaveBeenCalled()
    expect(commands.handle).toHaveBeenCalledTimes(1)
  })

  // -------------------------------------------------------------------------
  // Telegram supergroup forum topics — Phase A
  // -------------------------------------------------------------------------

  it('routes the same chatId + different threadIds to the per-topic session', async () => {
    // Two topics in the same supergroup → two distinct sessions
    const store = new BindingStore(storeDir)
    store.bind('ws1', 'sess-Topic5', 'telegram', '-1001', undefined, undefined, 5)
    store.bind('ws1', 'sess-Topic7', 'telegram', '-1001', undefined, undefined, 7)

    const sessionManager = makeFakeSessionManager()
    const commands = makeFakeCommands()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const router = new Router(sessionManager as any, store, commands as unknown as Commands)
    const adapter = makeFakeAdapter()

    await router.route(adapter, baseMsg({ channelId: '-1001', threadId: 5, text: 'hi from t5' }))
    await router.route(adapter, baseMsg({ channelId: '-1001', threadId: 7, text: 'hi from t7' }))

    expect(sessionManager.sendMessage).toHaveBeenCalledTimes(2)
    expect(sessionManager.sendMessage.mock.calls[0]?.[0]).toBe('sess-Topic5')
    expect(sessionManager.sendMessage.mock.calls[1]?.[0]).toBe('sess-Topic7')
  })

  it('falls through to Commands when message lands in an unbound topic', async () => {
    const store = new BindingStore(storeDir)
    // Only topic 5 is bound; topic 7 inbound has no binding
    store.bind('ws1', 'sess-A', 'telegram', '-1001', undefined, undefined, 5)
    const sessionManager = makeFakeSessionManager()
    const commands = makeFakeCommands()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const router = new Router(sessionManager as any, store, commands as unknown as Commands)

    await router.route(makeFakeAdapter(), baseMsg({ channelId: '-1001', threadId: 7, text: '/help' }))
    expect(sessionManager.sendMessage).not.toHaveBeenCalled()
    expect(commands.handle).toHaveBeenCalledTimes(1)
  })
})

// ---------------------------------------------------------------------------
// Inbound media: what the router does with a picture and a voice bubble
// ---------------------------------------------------------------------------

describe('Router — inbound media', () => {
  it('stores the normalised picture, not the file the platform sent', async () => {
    const store = new BindingStore(storeDir)
    store.bind('ws1', 'sess-A', 'telegram', 'chat-1')
    const sessionPath = mkdtempSync(join(tmpdir(), 'router-session-'))
    const sessionManager = makeFakeSessionManager(sessionPath)
    const commands = makeFakeCommands()
    const normalisedPath = join(fileDir, 'normalized.jpg')
    writeFileSync(normalisedPath, Buffer.from(TINY_PNG_B64, 'base64'))

    const prepareImage = mock(async () => ({
      path: normalisedPath,
      name: 'IMG_0001.jpg',
      mimeType: 'image/jpeg',
      changed: true,
      cleanup: async () => {},
    }))

    const router = new Router(
      sessionManager as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      store,
      commands as unknown as Commands,
      undefined,
      { getWorkspaceConfig: () => ({ enabled: true, platforms: {} }), media: { prepareImage } },
    )

    const heicPath = join(fileDir, 'IMG_0001.HEIC')
    writeFileSync(heicPath, Buffer.alloc(32, 7))
    await router.route(
      makeFakeAdapter(),
      baseMsg({
        text: '这是什么',
        attachments: [
          { type: 'photo', fileId: 'p1', fileName: 'IMG_0001.HEIC', mimeType: 'image/heic', localPath: heicPath },
        ],
      }),
    )

    expect(prepareImage).toHaveBeenCalledTimes(1)
    const attachments = sessionManager.sendMessage.mock.calls[0]![2] as Array<{
      name: string
      mimeType: string
      storedPath: string
    }>
    expect(attachments).toHaveLength(1)
    expect(attachments[0]!.name).toBe('IMG_0001.jpg')
    expect(attachments[0]!.mimeType).toBe('image/jpeg')
    expect(attachments[0]!.storedPath).toContain(join(sessionPath, 'attachments'))
    expect(existsSync(attachments[0]!.storedPath)).toBe(true)
    rmSync(sessionPath, { recursive: true, force: true })
  })

  it('adds a transcript to the message instead of forwarding an audio file', async () => {
    const store = new BindingStore(storeDir)
    store.bind('ws1', 'sess-A', 'telegram', 'chat-1')
    const sessionPath = mkdtempSync(join(tmpdir(), 'router-session-'))
    const sessionManager = makeFakeSessionManager(sessionPath)
    const commands = makeFakeCommands()
    const transcribeVoice = mock(async () => '把这份报告总结成三点')

    const router = new Router(
      sessionManager as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      store,
      commands as unknown as Commands,
      undefined,
      { getWorkspaceConfig: () => ({ enabled: true, platforms: {} }), media: { transcribeVoice } },
    )

    const voicePath = join(fileDir, 'voice.wav')
    writeFileSync(voicePath, Buffer.alloc(16, 1))
    await router.route(
      makeFakeAdapter(),
      baseMsg({
        text: '',
        attachments: [{ type: 'voice', fileId: 'v1', fileName: 'voice.wav', localPath: voicePath }],
      }),
    )

    expect(transcribeVoice).toHaveBeenCalledTimes(1)
    const [sessionId, text, attachments] = sessionManager.sendMessage.mock.calls[0]!
    expect(sessionId).toBe('sess-A')
    expect(text).toBe('[Voice] 把这份报告总结成三点')
    // The words are the message; the audio is not attached to a prompt that cannot hear it.
    expect(attachments).toBeUndefined()
    rmSync(sessionPath, { recursive: true, force: true })
  })
})

// ---------------------------------------------------------------------------
// One turn at a time: a message that arrives mid-answer is dropped, and said so
// ---------------------------------------------------------------------------

describe('Router — a session that is still answering', () => {
  function makeAdapterWithText(): {
    adapter: PlatformAdapter
    sendText: ReturnType<typeof mock>
  } {
    const sendText = mock(async () => ({ platform: 'telegram', channelId: 'chat-1', messageId: 'm' }))
    const adapter = { ...makeFakeAdapter(), sendText } as unknown as PlatformAdapter
    return { adapter, sendText }
  }

  it('drops the message and tells the sender, instead of queueing a stale turn', async () => {
    const store = new BindingStore(storeDir)
    store.bind('ws1', 'sess-A', 'telegram', 'chat-1')
    const sessionManager = makeFakeSessionManager()
    const commands = makeFakeCommands()
    const router = new Router(
      sessionManager as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      store,
      commands as unknown as Commands,
      undefined,
      {
        getWorkspaceConfig: () => ({ enabled: true, platforms: {} }),
        isSessionBusy: async () => true,
      },
    )
    const { adapter, sendText } = makeAdapterWithText()

    await router.route(adapter, baseMsg({ text: '再问一句' }))

    expect(sessionManager.sendMessage).not.toHaveBeenCalled()
    expect(sendText.mock.calls[0]?.[0]).toBe('chat-1')
    expect(String(sendText.mock.calls[0]?.[1])).toContain('Still working on the previous message')
  })

  it('routes normally once the previous answer is done', async () => {
    const store = new BindingStore(storeDir)
    store.bind('ws1', 'sess-A', 'telegram', 'chat-1')
    const sessionManager = makeFakeSessionManager()
    const commands = makeFakeCommands()
    const router = new Router(
      sessionManager as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      store,
      commands as unknown as Commands,
      undefined,
      {
        getWorkspaceConfig: () => ({ enabled: true, platforms: {} }),
        isSessionBusy: async () => false,
      },
    )
    const { adapter, sendText } = makeAdapterWithText()

    await router.route(adapter, baseMsg({ text: '下一句' }))

    expect(sessionManager.sendMessage).toHaveBeenCalledTimes(1)
    expect(sendText).not.toHaveBeenCalled()
  })

  it('does not ask a session that does not exist', async () => {
    // Unbound channel: the command handler answers, and no busy check runs.
    const store = new BindingStore(storeDir)
    const sessionManager = makeFakeSessionManager()
    const commands = makeFakeCommands()
    const isSessionBusy = mock(async () => true)
    const router = new Router(
      sessionManager as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      store,
      commands as unknown as Commands,
      undefined,
      { getWorkspaceConfig: () => ({ enabled: true, platforms: {} }), isSessionBusy },
    )

    await router.route(makeFakeAdapter(), baseMsg({ text: '/help' }))
    expect(isSessionBusy).not.toHaveBeenCalled()
    expect(commands.handle).toHaveBeenCalledTimes(1)
  })
})
