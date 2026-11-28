/**
 * WeComAdapter against a fake SDK client.
 *
 * The behaviours worth pinning are the ones a real device cannot easily show:
 *   - a reply is addressed by the inbound frame's req_id, so the adapter must
 *     remember a frame per chat and fall back to a push when it is gone;
 *   - a reply is *updated* in place (`replyStream`), and must eventually be
 *     closed or the phone keeps a spinner on a finished answer;
 *   - `disconnected_event` means another client took the bot — retrying would
 *     fight it, so the adapter stops and asks for a decision.
 */

import { afterEach, describe, expect, it } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { IncomingMessage } from '../../../types'
import { WeComAdapter, WECOM_MAX_CONTENT_BYTES } from '../index'
import type {
  WecomClient,
  WecomFrame,
  WecomUploadOptions,
  WecomClientFactory,
} from '../client'

// ---------------------------------------------------------------------------
// Fake SDK client
// ---------------------------------------------------------------------------

type Listener = (...args: never[]) => void

class FakeClient implements WecomClient {
  readonly listeners = new Map<string, Set<Listener>>()
  readonly streamCalls: Array<{ streamId: string; content: string; finish: boolean; reqId: string }> = []
  readonly pushes: Array<{ chatid: string; body: Record<string, unknown> }> = []
  readonly media: Array<{ chatid: string; mediaType: string; mediaId: string }> = []
  uploads = 0
  disconnected = false
  authFails = false
  streamError: Error | null = null
  downloadBuffer = Buffer.from('file-bytes')

  on(event: string, listener: Listener): unknown {
    const set = this.listeners.get(event) ?? new Set<Listener>()
    set.add(listener)
    this.listeners.set(event, set)
    return this
  }

  emit(event: string, ...args: unknown[]): void {
    for (const listener of this.listeners.get(event) ?? []) {
      ;(listener as (...a: unknown[]) => void)(...args)
    }
  }

  connect(): unknown {
    queueMicrotask(() => {
      if (this.authFails) this.emit('error', new Error('invalid bot id/secret'))
      else this.emit('authenticated')
    })
    return this
  }

  disconnect(): void {
    this.disconnected = true
  }

  async replyStream(
    frame: WecomFrame,
    streamId: string,
    content: string,
    finish = false,
  ): Promise<unknown> {
    if (this.streamError) throw this.streamError
    this.streamCalls.push({ streamId, content, finish, reqId: frame.headers.req_id })
    return {}
  }

  async sendMessage(chatid: string, body: Record<string, unknown>): Promise<unknown> {
    this.pushes.push({ chatid, body })
    return {}
  }

  async uploadMedia(_buffer: Buffer, _options: WecomUploadOptions): Promise<{ media_id: string }> {
    this.uploads += 1
    return { media_id: `media-${this.uploads}` }
  }

  async replyMedia(frame: WecomFrame, mediaType: string, mediaId: string): Promise<unknown> {
    this.media.push({ chatid: frame.headers.req_id, mediaType, mediaId })
    return {}
  }

  async sendMediaMessage(chatid: string, mediaType: string, mediaId: string): Promise<unknown> {
    this.media.push({ chatid, mediaType, mediaId })
    return {}
  }

  async downloadFile(): Promise<{ buffer: Buffer; filename?: string }> {
    return { buffer: this.downloadBuffer, filename: 'report.pdf' }
  }
}

function frameFor(body: Record<string, unknown>, reqId = 'req-1'): WecomFrame {
  return { headers: { req_id: reqId }, body, cmd: 'aibot_msg_callback' }
}

function textBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    msgid: 'msg-1',
    aibotid: 'bot-1',
    chattype: 'single',
    from: { userid: 'user-1' },
    msgtype: 'text',
    text: { content: '你好' },
    create_time: 1_700_000_000,
    ...overrides,
  }
}

const credentials = JSON.stringify({ botId: 'bot-1', secret: 'secret-1' })
const tempDirs: string[] = []

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

async function makeAdapter(
  options: { authFails?: boolean; streamError?: Error } = {},
): Promise<{ adapter: WeComAdapter; client: FakeClient; received: IncomingMessage[] }> {
  const client = new FakeClient()
  if (options.authFails) client.authFails = true
  if (options.streamError) client.streamError = options.streamError

  const factory: WecomClientFactory = () => client
  const adapter = new WeComAdapter()
  const received: IncomingMessage[] = []
  adapter.onMessage(async (msg) => {
    received.push(msg)
  })

  await adapter.initialize({
    token: credentials,
    clientFactory: factory,
    streamFinishDebounceMs: 20,
  })
  return { adapter, client, received }
}

async function until(predicate: () => boolean, timeoutMs = 2_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  throw new Error('timed out waiting for condition')
}

// ---------------------------------------------------------------------------

describe('WeComAdapter: inbound', () => {
  it('maps a single-chat text message to the sender id', async () => {
    const { adapter, client, received } = await makeAdapter()
    try {
      client.emit('message.text', frameFor(textBody()))
      await until(() => received.length > 0)
      expect(received[0]).toMatchObject({
        platform: 'wecom',
        channelId: 'user-1',
        senderId: 'user-1',
        messageId: 'msg-1',
        text: '你好',
      })
    } finally {
      await adapter.destroy()
    }
  })

  it('uses the group chat id for group messages', async () => {
    const { adapter, client, received } = await makeAdapter()
    try {
      client.emit('message.text', frameFor(textBody({ chattype: 'group', chatid: 'chat-9' })))
      await until(() => received.length > 0)
      expect(received[0]?.channelId).toBe('chat-9')
    } finally {
      await adapter.destroy()
    }
  })

  it('turns a mixed message into text plus an attachment', async () => {
    const { adapter, client, received } = await makeAdapter()
    try {
      client.emit(
        'message.mixed',
        frameFor(
          textBody({
            msgtype: 'mixed',
            text: undefined,
            mixed: {
              msg_item: [
                { msgtype: 'text', text: { content: '看图' } },
                { msgtype: 'image', image: { url: 'https://cdn/img', aeskey: 'key' } },
              ],
            },
          }),
        ),
      )
      await until(() => received.length > 0)
      expect(received[0]?.text).toBe('看图')
      expect(received[0]?.attachments).toHaveLength(1)
      expect(received[0]?.attachments?.[0]).toMatchObject({ type: 'photo', fileName: 'report.pdf' })
    } finally {
      await adapter.destroy()
    }
  })

  it('strips the @mention prefix in groups but not in single chats', async () => {
    const { adapter, client, received } = await makeAdapter()
    try {
      client.emit(
        'message.text',
        frameFor(textBody({ chattype: 'group', chatid: 'chat-9', text: { content: '@机器人 看下日报' } })),
      )
      client.emit(
        'message.text',
        frameFor(textBody({ msgid: 'msg-2', text: { content: '@某人 这是单聊' } })),
      )
      await until(() => received.length === 2)
      expect(received[0]?.text).toBe('看下日报')
      // A single chat never carries the bot mention, so an @name there is content.
      expect(received[1]?.text).toBe('@某人 这是单聊')
    } finally {
      await adapter.destroy()
    }
  })

  it('uses the voice transcript as text', async () => {
    const { adapter, client, received } = await makeAdapter()
    try {
      client.emit(
        'message.voice',
        frameFor(textBody({ msgtype: 'voice', text: undefined, voice: { content: '语音转写' } })),
      )
      await until(() => received.length > 0)
      expect(received[0]?.text).toBe('语音转写')
      expect(received[0]?.attachments ?? []).toHaveLength(0)
    } finally {
      await adapter.destroy()
    }
  })
})

describe('WeComAdapter: streaming replies', () => {
  it('replies on the inbound frame and closes the stream once quiet', async () => {
    const { adapter, client } = await makeAdapter()
    try {
      client.emit('message.text', frameFor(textBody(), 'req-42'))
      await until(() => adapter.isConnected())

      const sent = await adapter.sendText('user-1', '答案')
      expect(sent.messageId.length).toBeGreaterThan(0)
      expect(client.streamCalls).toHaveLength(1)
      expect(client.streamCalls[0]).toMatchObject({ content: '答案', finish: false, reqId: 'req-42' })

      // The renderer never says "final", so silence closes the stream.
      await until(() => client.streamCalls.some((call) => call.finish))
      const closing = client.streamCalls.find((call) => call.finish)
      expect(closing?.content).toBe('答案')
      expect(closing?.streamId).toBe(sent.messageId)
    } finally {
      await adapter.destroy()
    }
  })

  it('edits in place while the stream is open', async () => {
    const { adapter, client } = await makeAdapter()
    try {
      client.emit('message.text', frameFor(textBody()))
      await until(() => client.listeners.get('message.text') !== undefined)

      const sent = await adapter.sendText('user-1', '第一版')
      await adapter.editMessage('user-1', sent.messageId, '第二版')

      const updates = client.streamCalls.filter((call) => !call.finish)
      expect(updates.map((call) => call.content)).toEqual(['第一版', '第二版'])
      expect(new Set(updates.map((call) => call.streamId)).size).toBe(1)
    } finally {
      await adapter.destroy()
    }
  })

  it('starts a new stream when the message id is not ours', async () => {
    const { adapter, client } = await makeAdapter()
    try {
      client.emit('message.text', frameFor(textBody()))
      await until(() => client.listeners.get('message.text') !== undefined)

      await adapter.editMessage('user-1', 'some-other-id', '新消息')
      const updates = client.streamCalls.filter((call) => !call.finish)
      expect(updates).toHaveLength(1)
      expect(updates[0]?.content).toBe('新消息')
    } finally {
      await adapter.destroy()
    }
  })

  it('falls back to a push when the stream cannot be updated', async () => {
    const { adapter, client } = await makeAdapter({ streamError: new Error('req_id expired') })
    try {
      client.emit('message.text', frameFor(textBody()))
      await until(() => client.listeners.get('message.text') !== undefined)

      await adapter.sendText('user-1', '兜底消息')
      expect(client.pushes).toHaveLength(1)
      expect(client.pushes[0]?.chatid).toBe('user-1')
      expect(JSON.stringify(client.pushes[0]?.body)).toContain('兜底消息')
    } finally {
      await adapter.destroy()
    }
  })

  it('pushes proactively when no inbound frame exists', async () => {
    const { adapter, client } = await makeAdapter()
    try {
      await adapter.sendText('user-1', '自动化推送')
      expect(client.streamCalls).toHaveLength(0)
      expect(client.pushes).toHaveLength(1)
      expect(JSON.stringify(client.pushes[0]?.body)).toContain('自动化推送')
    } finally {
      await adapter.destroy()
    }
  })

  it('keeps a reply within the platform byte budget', async () => {
    const { adapter, client } = await makeAdapter()
    try {
      client.emit('message.text', frameFor(textBody()))
      await until(() => client.listeners.get('message.text') !== undefined)

      await adapter.sendText('user-1', '汉'.repeat(20_000))
      const sent = client.streamCalls[0]?.content ?? ''
      expect(Buffer.byteLength(sent, 'utf-8')).toBeLessThanOrEqual(WECOM_MAX_CONTENT_BYTES)
      expect(sent.endsWith('（已截断）')).toBe(true)
    } finally {
      await adapter.destroy()
    }
  })
})

describe('WeComAdapter: attachment uploads', () => {
  it('uploads then replies with the media id', async () => {
    const { adapter, client } = await makeAdapter()
    try {
      client.emit('message.text', frameFor(textBody()))
      await until(() => client.listeners.get('message.text') !== undefined)

      const sent = await adapter.sendFile('user-1', Buffer.from('pdf'), 'report.pdf')
      expect(client.uploads).toBe(1)
      expect(client.media).toHaveLength(1)
      expect(client.media[0]?.mediaId).toBe('media-1')
      expect(sent.messageId).toBe('media-1')
    } finally {
      await adapter.destroy()
    }
  })
})

describe('WeComAdapter: connection semantics', () => {
  it('rejects initialize when the bot refuses the credentials', async () => {
    await expect(makeAdapter({ authFails: true })).rejects.toThrow(/invalid bot id/)
  })

  it('stops and reports a takeover instead of reconnecting', async () => {
    const client = new FakeClient()
    const adapter = new WeComAdapter()
    let takenOver = 0
    await adapter.initialize({
      token: credentials,
      clientFactory: () => client,
      onTakenOver: () => {
        takenOver += 1
      },
    })
    try {
      client.emit('event.disconnected_event', {
        headers: { req_id: 'req-ev' },
        body: { msgtype: 'event', event: { eventtype: 'disconnected_event' } },
      })
      await until(() => takenOver > 0)
      expect(adapter.isConnected()).toBe(false)
    } finally {
      await adapter.destroy()
    }
  })
})

describe('WeComAdapter: credential parsing', () => {
  it('accepts both camelCase and the API snake_case shape', async () => {
    const { parseWeComCredentials } = await import('../client')
    expect(parseWeComCredentials(JSON.stringify({ botId: 'a', secret: 'b' }))).toEqual({
      botId: 'a',
      secret: 'b',
    })
    expect(parseWeComCredentials(JSON.stringify({ bot_id: 'a', bot_secret: 'b' }))).toEqual({
      botId: 'a',
      secret: 'b',
    })
    expect(() => parseWeComCredentials(JSON.stringify({ botId: 'a' }))).toThrow(/secret/)
    expect(() => parseWeComCredentials('')).toThrow(/missing/)
  })
})
