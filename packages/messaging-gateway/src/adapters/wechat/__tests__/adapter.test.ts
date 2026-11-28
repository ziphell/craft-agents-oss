/**
 * WeChatAdapter behaviour against a mocked iLink.
 *
 * The cases here are the ones that fail silently in production:
 *   - the poll cursor not advancing (messages replay),
 *   - a reply sent without its `context_token` (lands nowhere),
 *   - a dead bot token being retried forever instead of asking for a re-scan,
 *   - inbound media forwarded as ciphertext because the key was missing.
 */

import { afterEach, describe, expect, it } from 'bun:test'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { IncomingMessage } from '../../../types'
import { WeChatAdapter } from '../index'
import { encryptAes128Ecb } from '../media'

const KEY_HEX = '00112233445566778899aabbccddeeff'
const KEY = Buffer.from(KEY_HEX, 'hex')

interface RecordedCall {
  url: string
  body: Record<string, unknown> | null
}

type RouteResult = Response | Promise<Response>
type Route = (call: RecordedCall, init: RequestInit | undefined) => RouteResult

const originalFetch = globalThis.fetch
const cleanups: Array<() => void> = []

afterEach(() => {
  globalThis.fetch = originalFetch
  for (const cleanup of cleanups.splice(0)) cleanup()
})

function json(body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json', ...headers },
  })
}

/** A request that stays open until the caller aborts — mimics the real long poll. */
function pendingUntilAbort(init: RequestInit | undefined): Promise<Response> {
  return new Promise<Response>((_resolve, reject) => {
    const signal = init?.signal
    if (!signal) return
    if (signal.aborted) {
      reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
      return
    }
    signal.addEventListener('abort', () => {
      reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
    })
  })
}

function installFetch(routes: Array<{ match: string; route: Route }>): RecordedCall[] {
  const calls: RecordedCall[] = []
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    const url = String(input)
    let body: Record<string, unknown> | null = null
    if (typeof init?.body === 'string') {
      try {
        body = JSON.parse(init.body) as Record<string, unknown>
      } catch {
        body = null
      }
    }
    const call: RecordedCall = { url, body }
    calls.push(call)
    for (const entry of routes) {
      if (url.includes(entry.match)) return entry.route(call, init)
    }
    throw new Error(`unexpected fetch: ${url}`)
  }) as typeof fetch
  return calls
}

function tempStateDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'wechat-adapter-test-'))
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function credentials(): string {
  return JSON.stringify({ botToken: 'bot-token-1', ilinkBotId: 'bot-1' })
}

async function waitFor(predicate: () => boolean, timeoutMs = 3_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error('waitFor timed out')
}

function inboundMessage(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    message_type: 1,
    from_user_id: 'u1',
    message_id: 'm1',
    context_token: 'ctx-1',
    item_list: [{ type: 1, text_item: { text: '你好' } }],
    ...overrides,
  }
}

describe('WeChatAdapter: inbound', () => {
  it('maps a text message, caches the context token and persists the cursor', async () => {
    const stateDir = tempStateDir()
    let updates = 0
    installFetch([
      {
        match: '/ilink/bot/getupdates',
        route: (_call, init) => {
          updates += 1
          if (updates === 1) {
            return json({ ret: 0, msgs: [inboundMessage()], get_updates_buf: 'cursor-1' })
          }
          return pendingUntilAbort(init)
        },
      },
    ])

    const adapter = new WeChatAdapter()
    const received: IncomingMessage[] = []
    adapter.onMessage(async (msg) => {
      received.push(msg)
    })

    await adapter.initialize({ token: credentials(), stateDir })
    try {
      await waitFor(() => received.length > 0)
      expect(received[0]).toMatchObject({
        platform: 'wechat',
        channelId: 'u1',
        senderId: 'u1',
        messageId: 'm1',
        text: '你好',
      })
    } finally {
      await adapter.destroy()
    }

    const state = JSON.parse(readFileSync(join(stateDir, 'wechat-state.json'), 'utf-8')) as {
      cursor: string
      contextTokens: Record<string, string>
    }
    expect(state.cursor).toBe('cursor-1')
    expect(state.contextTokens['u1']).toBe('ctx-1')
  })

  it('uses the voice transcript instead of downloading audio', async () => {
    const stateDir = tempStateDir()
    let updates = 0
    installFetch([
      {
        match: '/ilink/bot/getupdates',
        route: (_call, init) => {
          updates += 1
          if (updates === 1) {
            return json({
              ret: 0,
              msgs: [
                inboundMessage({
                  item_list: [{ type: 3, voice_item: { text: '语音转写结果' } }],
                }),
              ],
            })
          }
          return pendingUntilAbort(init)
        },
      },
    ])

    const adapter = new WeChatAdapter()
    const received: IncomingMessage[] = []
    adapter.onMessage(async (msg) => {
      received.push(msg)
    })
    await adapter.initialize({ token: credentials(), stateDir })
    try {
      await waitFor(() => received.length > 0)
      expect(received[0]?.text).toBe('语音转写结果')
      expect(received[0]?.attachments ?? []).toHaveLength(0)
    } finally {
      await adapter.destroy()
    }
  })

  it('drops an image whose AES key is missing instead of forwarding ciphertext', async () => {
    const stateDir = tempStateDir()
    let updates = 0
    installFetch([
      {
        match: '/ilink/bot/getupdates',
        route: (_call, init) => {
          updates += 1
          if (updates === 1) {
            return json({
              ret: 0,
              msgs: [
                inboundMessage({
                  item_list: [
                    { type: 1, text_item: { text: '看这张图' } },
                    { type: 2, image_item: { media: { full_url: 'https://cdn.example/img' } } },
                  ],
                }),
              ],
            })
          }
          return pendingUntilAbort(init)
        },
      },
      { match: 'cdn.example/img', route: () => new Response(Buffer.from('ciphertext'), { status: 200 }) },
    ])

    const adapter = new WeChatAdapter()
    const received: IncomingMessage[] = []
    adapter.onMessage(async (msg) => {
      received.push(msg)
    })
    await adapter.initialize({ token: credentials(), stateDir })
    try {
      await waitFor(() => received.length > 0)
      expect(received[0]?.text).toBe('看这张图')
      expect(received[0]?.attachments ?? []).toHaveLength(0)
    } finally {
      await adapter.destroy()
    }
  })

  it('decrypts an image and hands the session a local file', async () => {
    const stateDir = tempStateDir()
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from('fake png body'),
    ])
    const ciphertext = encryptAes128Ecb(png, KEY)

    let updates = 0
    installFetch([
      {
        match: '/ilink/bot/getupdates',
        route: (_call, init) => {
          updates += 1
          if (updates === 1) {
            return json({
              ret: 0,
              msgs: [
                inboundMessage({
                  item_list: [
                    {
                      type: 2,
                      image_item: { aeskey: KEY_HEX, media: { full_url: 'https://cdn.example/img' } },
                    },
                  ],
                }),
              ],
            })
          }
          return pendingUntilAbort(init)
        },
      },
      { match: 'cdn.example/img', route: () => new Response(ciphertext, { status: 200 }) },
    ])

    const adapter = new WeChatAdapter()
    const received: IncomingMessage[] = []
    adapter.onMessage(async (msg) => {
      received.push(msg)
    })
    await adapter.initialize({ token: credentials(), stateDir })
    try {
      await waitFor(() => received.some((msg) => (msg.attachments ?? []).length > 0))
      const attachment = received[0]?.attachments?.[0]
      expect(attachment?.type).toBe('photo')
      expect(attachment?.mimeType).toBe('image/png')
      expect(attachment?.fileSize).toBe(png.length)
      expect(attachment?.localPath && existsSync(attachment.localPath)).toBe(true)
    } finally {
      await adapter.destroy()
    }
  })
})

describe('WeChatAdapter: outbound', () => {
  it('strips markdown and sends one text bubble with the cached context token', async () => {
    const stateDir = tempStateDir()
    // Seed a peer token the way a previous inbound message would have.
    writeFileSync(
      join(stateDir, 'wechat-state.json'),
      JSON.stringify({ cursor: '', contextTokens: { u1: 'ctx-seeded' } }),
      'utf-8',
    )

    const calls = installFetch([
      { match: '/ilink/bot/getupdates', route: (_call, init) => pendingUntilAbort(init) },
      { match: '/ilink/bot/sendmessage', route: () => json({ ret: 0 }) },
    ])

    const adapter = new WeChatAdapter()
    await adapter.initialize({ token: credentials(), stateDir })
    try {
      const sent = await adapter.sendText('u1', '**加粗** 正文')
      expect(sent.platform).toBe('wechat')
      expect(sent.messageId.length).toBeGreaterThan(0)
    } finally {
      await adapter.destroy()
    }

    const send = calls.find((call) => call.url.includes('/ilink/bot/sendmessage'))
    const msg = send?.body?.msg as Record<string, unknown>
    expect(msg?.to_user_id).toBe('u1')
    expect(msg?.message_type).toBe(2)
    expect(msg?.context_token).toBe('ctx-seeded')
    const items = msg?.item_list as Array<Record<string, unknown>>
    expect(items[0]?.type).toBe(1)
    expect((items[0]?.text_item as Record<string, unknown>)?.text).toBe('加粗 正文')
  })

  it('retries without the context token when iLink reports a stale session', async () => {
    const stateDir = tempStateDir()
    writeFileSync(
      join(stateDir, 'wechat-state.json'),
      JSON.stringify({ cursor: '', contextTokens: { u1: 'ctx-stale' } }),
      'utf-8',
    )

    let expired = 0
    let sendAttempts = 0
    const calls = installFetch([
      { match: '/ilink/bot/getupdates', route: (_call, init) => pendingUntilAbort(init) },
      {
        match: '/ilink/bot/sendmessage',
        route: () => {
          sendAttempts += 1
          return json(sendAttempts === 1 ? { ret: -14, errmsg: 'session expired' } : { ret: 0 })
        },
      },
    ])

    const adapter = new WeChatAdapter()
    await adapter.initialize({
      token: credentials(),
      stateDir,
      onSessionExpired: () => {
        expired += 1
      },
    })
    try {
      await adapter.sendText('u1', '再来一条')
      await waitFor(() => expired > 0)
    } finally {
      await adapter.destroy()
    }

    const sends = calls.filter((call) => call.url.includes('/ilink/bot/sendmessage'))
    expect(sends).toHaveLength(2)
    expect((sends[0]?.body?.msg as Record<string, unknown>)?.context_token).toBe('ctx-stale')
    expect((sends[1]?.body?.msg as Record<string, unknown>)?.context_token).toBeUndefined()
  })

  it('splits a long reply into several bubbles', async () => {
    const stateDir = tempStateDir()
    const calls = installFetch([
      { match: '/ilink/bot/getupdates', route: (_call, init) => pendingUntilAbort(init) },
      { match: '/ilink/bot/sendmessage', route: () => json({ ret: 0 }) },
    ])

    const adapter = new WeChatAdapter()
    await adapter.initialize({ token: credentials(), stateDir })
    try {
      await adapter.sendText('u1', 'x'.repeat(4_100))
    } finally {
      await adapter.destroy()
    }

    const sends = calls.filter((call) => call.url.includes('/ilink/bot/sendmessage'))
    expect(sends).toHaveLength(3)
    for (const call of sends) {
      const items = (call.body?.msg as Record<string, unknown>).item_list as Array<Record<string, unknown>>
      const text = (items[0]?.text_item as Record<string, unknown>).text as string
      expect(text.length).toBeLessThanOrEqual(2000)
    }
  })

  it('rejects capabilities the platform does not have', async () => {
    const stateDir = tempStateDir()
    installFetch([{ match: '/ilink/bot/getupdates', route: (_call, init) => pendingUntilAbort(init) }])

    const adapter = new WeChatAdapter()
    await adapter.initialize({ token: credentials(), stateDir })
    try {
      await expect(adapter.editMessage('u1', 'm1', 'x')).rejects.toThrow(/cannot edit/)
      await expect(adapter.sendButtons('u1', 'x', [])).rejects.toThrow(/inline buttons/)
      await expect(adapter.sendTyping('u1')).resolves.toBeUndefined()
    } finally {
      await adapter.destroy()
    }
  })
})

describe('WeChatAdapter: dead bot token', () => {
  it('stops polling and reports expiry exactly once', async () => {
    const stateDir = tempStateDir()
    installFetch([
      { match: '/ilink/bot/getupdates', route: () => json({ ret: -14, errmsg: 'invalid session' }) },
    ])

    const adapter = new WeChatAdapter()
    let expired = 0
    await adapter.initialize({
      token: credentials(),
      stateDir,
      onSessionExpired: () => {
        expired += 1
      },
    })
    try {
      await waitFor(() => expired > 0)
      expect(adapter.isConnected()).toBe(false)
    } finally {
      await adapter.destroy()
    }

    // The cursor is cleared so a re-bind starts from "now" rather than
    // replaying the history the dead session had already delivered.
    const state = JSON.parse(readFileSync(join(stateDir, 'wechat-state.json'), 'utf-8')) as { cursor: string }
    expect(state.cursor).toBe('')
    expect(expired).toBe(1)
  })
})
