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
  WecomCard,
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
  readonly cards: WecomCard[] = []
  readonly cardUpdates: WecomCard[] = []
  readonly streamCards: Array<{ content: string; card: WecomCard }> = []
  cardUpdateError: Error | null = null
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

  async replyStreamWithCard(
    _frame: WecomFrame,
    _streamId: string,
    content: string,
    _finish = false,
    options?: { templateCard?: WecomCard },
  ): Promise<unknown> {
    this.streamCards.push({ content, card: options?.templateCard as WecomCard })
    return {}
  }

  async replyTemplateCard(_frame: WecomFrame, card: WecomCard): Promise<unknown> {
    this.cards.push(card)
    return {}
  }

  async updateTemplateCard(_frame: WecomFrame, card: WecomCard): Promise<unknown> {
    if (this.cardUpdateError) throw this.cardUpdateError
    this.cardUpdates.push(card)
    return {}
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

function lastPushedCard(client: FakeClient): Record<string, unknown> {
  const push = client.pushes.at(-1)
  return (push?.body?.template_card ?? {}) as Record<string, unknown>
}

const credentials = JSON.stringify({ botId: 'bot-1', secret: 'secret-1' })
const tempDirs: string[] = []

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

async function makeAdapter(
  options: { authFails?: boolean; streamError?: Error; streamFinishDebounceMs?: number } = {},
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
    streamFinishDebounceMs: options.streamFinishDebounceMs ?? 20,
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

      // The renderer says nothing on this path, so the safety timer closes
      // the stream on silence.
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

  it('finishes the stream as soon as the run ends, without waiting for quiet', async () => {
    const { adapter, client } = await makeAdapter({ streamFinishDebounceMs: 60_000 })
    try {
      client.emit('message.text', frameFor(textBody()))
      await until(() => client.listeners.get('message.text') !== undefined)

      const sent = await adapter.sendText('user-1', '💭 thinking…')
      await adapter.finishMessage('user-1', sent.messageId)

      const closing = client.streamCalls.filter((call) => call.finish)
      expect(closing).toHaveLength(1)
      expect(closing[0]).toMatchObject({ streamId: sent.messageId, content: '💭 thinking…' })
    } finally {
      await adapter.destroy()
    }
  })

  it('keeps one bubble across a quiet gap instead of opening a new one', async () => {
    const { adapter, client } = await makeAdapter({ streamFinishDebounceMs: 60_000 })
    try {
      client.emit('message.text', frameFor(textBody()))
      await until(() => client.listeners.get('message.text') !== undefined)

      // A gap between tool events is normal work. Closing on a short gap made
      // the next status unable to edit the finished stream and post a new
      // message, which is how one run used to become a bubble per tool.
      const sent = await adapter.sendText('user-1', '🔧 Probe resource help…')
      await new Promise((resolve) => setTimeout(resolve, 60))
      await adapter.editMessage('user-1', sent.messageId, '🔧 Probe leaf help…')

      const updates = client.streamCalls.filter((call) => !call.finish)
      expect(updates).toHaveLength(2)
      expect(new Set(updates.map((call) => call.streamId))).toEqual(new Set([sent.messageId]))
      expect(client.streamCalls.some((call) => call.finish)).toBe(false)
    } finally {
      await adapter.destroy()
    }
  })

  it('ignores a finish for a message it does not own', async () => {
    const { adapter, client } = await makeAdapter()
    try {
      client.emit('message.text', frameFor(textBody()))
      await until(() => client.listeners.get('message.text') !== undefined)

      await adapter.finishMessage('user-1', 'someone-elses-id')
      expect(client.streamCalls).toHaveLength(0)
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

describe('WeComAdapter: interactive cards', () => {
  it('sends a button card and returns its task id', async () => {
    const { adapter, client } = await makeAdapter()
    try {
      client.emit('message.text', frameFor(textBody()))
      await until(() => client.listeners.has('message.text'))

      const sent = await adapter.sendButtons('user-1', '是否允许执行这条命令？', [
        { id: 'perm:allow:r1', label: '✅ 允许' },
        { id: 'perm:deny:r1', label: '❌ 拒绝' },
      ])

      expect(client.cards).toHaveLength(1)
      const card = client.cards[0] as {
        card_type: string
        task_id: string
        button_list: Array<{ text: string; key: string }>
      }
      expect(card.card_type).toBe('button_interaction')
      expect(card.button_list.map((b) => b.key)).toEqual(['perm:allow:r1', 'perm:deny:r1'])
      expect(card.task_id).toBe(sent.messageId)
    } finally {
      await adapter.destroy()
    }
  })

  it('splits heading and body so the title is not repeated', async () => {
    const { adapter, client } = await makeAdapter()
    try {
      client.emit('message.text', frameFor(textBody()))
      await until(() => client.listeners.has('message.text'))

      const planText = ['📝 *Plan ready for review*', '', '# 计划：新建文件', '- 步骤一'].join('\n')
      await adapter.sendButtons('user-1', planText, [
        { id: 'plan:accept:t', label: '✅ Accept plan' },
        { id: 'plan:compact:t', label: '♻️ Accept & compact' },
      ])

      // Body goes out as a rendered stream; the card keeps the heading only, so
      // nothing is printed twice.
      expect(client.streamCalls.some((call) => call.content.includes('# 计划：新建文件'))).toBe(true)
      const card = lastPushedCard(client) as {
        main_title?: { title?: string }
        sub_title_text?: string
        button_list: Array<{ text: string }>
      }
      expect(card.main_title?.title).toBe('📝 Plan ready for review')
      expect(card.sub_title_text).toBeUndefined()
      // Two different actions must not render as the same label.
      expect(card.button_list.map((b) => b.text)).toEqual(['✅ Accept plan', '♻️ Accept & compact'])
    } finally {
      await adapter.destroy()
    }
  })

  it('strips markdown syntax from card fields, which render as plain text', async () => {
    const { adapter, client } = await makeAdapter()
    try {
      client.emit('message.text', frameFor(textBody()))
      await until(() => client.listeners.has('message.text'))

      // Structured text now goes out as a rendered stream; the card carries the
      // heading only. What must hold either way: no raw syntax reaches the
      // person — the stream renders it, the card never shows it.
      const plan = ['# 计划：新建 a.txt', '', '## 目标', '在会话目录创建文件 `a.txt`，内容见 **下图**'].join('\n')
      await adapter.sendButtons('user-1', plan, [{ id: 'plan:accept:t', label: '通过' }])

      expect(client.streamCalls.some((call) => call.content.includes('# 计划：新建 a.txt'))).toBe(true)
      const card = lastPushedCard(client) as { main_title?: { title?: string }; sub_title_text?: string }
      expect(card.main_title?.title).toBe('计划：新建 a.txt')
      expect(card.sub_title_text).toBeUndefined()
    } finally {
      await adapter.destroy()
    }
  })

  it('sends a structured body as a rendered stream with a button-only card', async () => {
    const { adapter, client } = await makeAdapter()
    try {
      client.emit('message.text', frameFor(textBody()))
      await until(() => client.listeners.has('message.text'))

      const plan = ['📝 *Plan ready for review*', '', '# 计划：新建 a.txt', '', '## 目标', '- 步骤一'].join('\n')
      const sent = await adapter.sendButtons('user-1', plan, [
        { id: 'plan:accept:t', label: '✅ Accept plan' },
      ])

      // Two messages, deliberately: the body is a stream message (markdown is
      // rendered there), the card is pushed on its own because an attached card
      // was dropped by the platform on a real device.
      expect(client.streamCalls.some((call) => call.content.includes('# 计划：新建 a.txt'))).toBe(true)
      const card = lastPushedCard(client) as {
        main_title?: { title?: string }
        sub_title_text?: string
        button_list: Array<{ key: string }>
      }
      expect(card.sub_title_text).toBeUndefined()
      expect(card.button_list.map((b) => b.key)).toEqual(['plan:accept:t'])
      expect(sent.messageId.length).toBeGreaterThan(0)
    } finally {
      await adapter.destroy()
    }
  })

  it('keeps short prompts as a single card', async () => {
    const { adapter, client } = await makeAdapter()
    try {
      client.emit('message.text', frameFor(textBody()))
      await until(() => client.listeners.has('message.text'))

      await adapter.sendButtons('user-1', '是否允许执行这条命令？', [
        { id: 'perm:allow:r1', label: '✅ 允许' },
      ])
      expect(client.streamCards).toHaveLength(0)
      expect(client.cards).toHaveLength(1)
    } finally {
      await adapter.destroy()
    }
  })

  it('keeps at most six buttons', async () => {
    const { adapter, client } = await makeAdapter()
    try {
      client.emit('message.text', frameFor(textBody()))
      await until(() => client.listeners.has('message.text'))

      const buttons = Array.from({ length: 9 }, (_, i) => ({ id: `b${i}`, label: `B${i}` }))
      await adapter.sendButtons('user-1', '选一个', buttons)
      const card = client.cards[0] as { button_list: Array<{ key: string }> }
      expect(card.button_list).toHaveLength(6)
    } finally {
      await adapter.destroy()
    }
  })

  it('acknowledges a click before the decision finishes, and never rewrites the card', async () => {
    const client = new FakeClient()
    const adapter = new WeComAdapter()
    const presses: Array<{ buttonId: string; channelId: string; messageId: string }> = []
    let updatesAtHandlerEntry = -1
    // Holder object so the resolver can be called from the test body without
    // TypeScript narrowing it to `null`.
    const gate: { release?: () => void } = {}
    const waiting = new Promise<void>((resolve) => {
      gate.release = resolve
    })

    adapter.onButtonPress(async (press) => {
      updatesAtHandlerEntry = client.cardUpdates.length
      presses.push({ buttonId: press.buttonId, channelId: press.channelId, messageId: press.messageId })
      await waiting
    })

    await adapter.initialize({
      token: credentials,
      clientFactory: () => client,
      streamFinishDebounceMs: 20,
    })

    try {
      client.emit('message.text', frameFor(textBody({ chattype: 'group', chatid: 'chat-7' })))
      await until(() => client.listeners.has('message.text'))

      const sent = await adapter.sendButtons('chat-7', '批准计划？', [
        { id: 'plan:accept:t1', label: '通过' },
      ])

      client.emit('event.template_card_event', {
        headers: { req_id: 'req-click' },
        body: {
          msgid: 'ev-1',
          chattype: 'group',
          chatid: 'chat-7',
          from: { userid: 'user-1' },
          msgtype: 'event',
          event: { eventtype: 'template_card_event', event_key: 'plan:accept:t1', task_id: sent.messageId },
        },
      })

      // The acknowledgement must already be on the wire when the handler
      // starts — WeCom closes the update window after five seconds.
      await until(() => presses.length > 0)
      expect(updatesAtHandlerEntry).toBe(1)
      expect((client.cardUpdates[0] as { sub_title_text?: string }).sub_title_text).toContain('已收到')
      expect(presses[0]).toMatchObject({
        buttonId: 'plan:accept:t1',
        channelId: 'chat-7',
        messageId: sent.messageId,
      })

      gate.release?.()
      // WeCom closes the reply window within seconds, so a late "done" rewrite
      // would be rejected (846604) — the card must stay as acknowledged.
      await new Promise((resolve) => setTimeout(resolve, 30))
      expect(client.cardUpdates).toHaveLength(1)
    } finally {
      await adapter.destroy()
    }
  })

  it('reads the click from the real payload shape (nested under event)', async () => {
    // Captured from a live WeCom click: the SDK's typings say `event_key` sits
    // on `event`, but the wire nests it one level deeper. Getting this wrong
    // made every tap a no-op.
    const { adapter, client } = await makeAdapter()
    const pressed: string[] = []
    adapter.onButtonPress(async (press) => {
      pressed.push(press.buttonId)
    })

    try {
      client.emit('message.text', frameFor(textBody()))
      await until(() => client.listeners.has('message.text'))
      const sent = await adapter.sendButtons('user-1', '批准？', [
        { id: 'perm:allow:pi-1', label: 'Allow' },
      ])

      client.emit('event.template_card_event', {
        headers: { req_id: 'req-click' },
        body: {
          msgid: 'ev-2',
          chattype: 'single',
          from: { userid: 'user-1' },
          msgtype: 'event',
          event: {
            eventtype: 'template_card_event',
            template_card_event: {
              card_type: 'button_interaction',
              event_key: 'perm:allow:pi-1',
              task_id: sent.messageId,
            },
          },
        },
      })

      await until(() => pressed.length > 0)
      expect(pressed).toEqual(['perm:allow:pi-1'])
    } finally {
      await adapter.destroy()
    }
  })

  it('still delivers the decision when the card cannot be updated', async () => {
    const { adapter, client } = await makeAdapter()
    const pressed: string[] = []
    adapter.onButtonPress(async (press) => {
      pressed.push(press.buttonId)
    })
    client.cardUpdateError = new Error('update window closed')

    try {
      client.emit('message.text', frameFor(textBody()))
      await until(() => client.listeners.has('message.text'))
      const sent = await adapter.sendButtons('user-1', '批准？', [{ id: 'plan:accept:t2', label: '通过' }])

      client.emit('event.template_card_event', {
        headers: { req_id: 'req-click' },
        body: {
          chattype: 'single',
          from: { userid: 'user-1' },
          event: { eventtype: 'template_card_event', event_key: 'plan:accept:t2', task_id: sent.messageId },
        },
      })

      await until(() => pressed.length > 0)
      expect(pressed).toEqual(['plan:accept:t2'])
    } finally {
      await adapter.destroy()
    }
  })

  it('leaves a stale card alone instead of rewriting an expired frame', async () => {
    const { adapter, client } = await makeAdapter()
    try {
      client.emit('message.text', frameFor(textBody()))
      await until(() => client.listeners.has('message.text'))
      const sent = await adapter.sendButtons('user-1', '批准？', [{ id: 'a', label: 'A' }])

      // Must not throw and must not attempt an update the platform will reject.
      await adapter.clearButtons('user-1', sent.messageId)
      expect(client.cardUpdates).toHaveLength(0)
    } finally {
      await adapter.destroy()
    }
  })
})
