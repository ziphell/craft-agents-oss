/**
 * WeComAdapter — WeCom (企业微信) intelligent bot over the official
 * `@wecom/aibot-node-sdk` WebSocket long connection.
 *
 * Transport notes that shape this file:
 *   - The bot connects **out** to `wss://openws.work.weixin.qq.com`; there is no
 *     public callback URL, so this runs in-process like Lark's WSClient.
 *   - Replies are addressed by the inbound frame's `req_id`, not by a chat id.
 *     Every inbound message is therefore remembered per chat, and a reply
 *     reuses that frame. When the frame is gone (a long turn, or a proactive
 *     push from an automation) the adapter falls back to `sendMessage`, which
 *     is the only channel the platform allows outside a reply window.
 *   - A reply can be *updated*: `replyStream(frame, streamId, …)` rewrites the
 *     same bubble. That is why `messageEditing` is true here — the renderer's
 *     `progress` mode maps onto it one-to-one, unlike WeChat. The flip side is
 *     that a finished stream is final, so the renderer closes it explicitly
 *     (`finishMessage`) when a run ends instead of letting it time out.
 *   - Content is capped at 20480 **bytes** (not characters), so text is clipped
 *     or split by UTF-8 byte budget, never by string length.
 */

import { randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { WSClient } from '@wecom/aibot-node-sdk'
import type {
  AdapterCapabilities,
  ButtonPress,
  IncomingAttachment,
  IncomingMessage,
  InlineButton,
  MessagingLogger,
  PlatformAdapter,
  PlatformConfig,
  SendOptions,
  SentMessage,
} from '../../types'
import {
  describeWecomError,
  parseWeComCredentials,
  wecomRequest,
  type WecomClient,
  type WecomClientFactory,
  type WeComCredentials,
  type WecomFrame,
  type WecomMessageBody,
  type WecomTemplateCardEventBody,
  type WecomButtonCard,
  type WecomCard,
} from './client'
import { clipToByteLimit, stripLeadingMention } from './format'

/** WeCom renders at most six buttons per card. */
export const WECOM_MAX_BUTTONS = 6
/** Card text fields are advisory limits; clip so the card never fails to render. */
const CARD_TITLE_MAX = 26
const CARD_SUBTITLE_MAX = 112
/**
 * WeCom suggests ≤10 characters for a button, but truncating to that made
 * "✅ Accept plan" and "♻️ Accept & compact" render as two identical buttons.
 * A longer label is accepted and merely wraps, so keep it readable.
 */
const BUTTON_LABEL_MAX = 20

/** Platform cap for one reply, in UTF-8 bytes. */
export const WECOM_MAX_CONTENT_BYTES = 20480
/** The renderer splits by characters; keep CJK (3 bytes each) under the cap. */
const TEXT_LIMIT_CHARS = 6_000
/**
 * Safety net only: how long a stream may sit untouched before it is closed.
 *
 * The renderer closes the bubble itself through `finishMessage` when the run
 * ends, which is the path that matters. This timer exists for runs whose
 * `complete` never arrives (a crashed turn, a gateway restart), and it must be
 * long: closing on a short gap tore one agent run into one bubble per tool —
 * a stream cannot be edited after it is finished, so every later status opened
 * a new message. A gap between events is normal work, not the end of a run.
 */
const STREAM_FINISH_DEBOUNCE_MS = 3 * 60_000
/** A reply frame older than this is treated as unusable; push instead. */
const REPLY_WINDOW_MS = 4 * 60_000
const AUTH_TIMEOUT_MS = 20_000
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024

const NOOP_LOGGER: MessagingLogger = {
  info: () => {},
  warn: () => {},
  error: () => {},
  child: () => NOOP_LOGGER,
}

export interface WeComAdapterConfig extends PlatformConfig {
  /** Override the WebSocket endpoint (tests, or a pinned host). */
  wsUrl?: string
  /** Injection point for tests — defaults to the official SDK client. */
  clientFactory?: WecomClientFactory
  /** How long to wait for further updates before closing a reply stream. */
  streamFinishDebounceMs?: number
  /** The bot was disconnected because another connection took over. */
  onTakenOver?: () => void
  /** Connectivity flipped (authenticated vs. dropped). */
  onConnectionChanged?: (connected: boolean) => void
}

/** Per-chat reply state: the frame to reply on and the stream being built. */
interface ChatReplyState {
  frame: WecomFrame
  receivedAt: number
  streamId: string
  lastText: string
  finished: boolean
  finishTimer: ReturnType<typeof setTimeout> | null
}

const defaultClientFactory: WecomClientFactory = (options) => {
  const client = new WSClient({
    botId: options.botId,
    secret: options.secret,
    // The bot is meant to stay connected; the SDK handles backoff.
    maxReconnectAttempts: -1,
    ...(options.wsUrl ? { wsUrl: options.wsUrl } : {}),
    logger: {
      debug: () => {},
      info: (message: string) => options.log.info(`[wecom:sdk] ${message}`),
      warn: (message: string) => options.log.warn(`[wecom:sdk] ${message}`),
      error: (message: string) => options.log.error(`[wecom:sdk] ${message}`),
    },
  })
  return client as unknown as WecomClient
}

export class WeComAdapter implements PlatformAdapter {
  readonly platform = 'wecom' as const
  readonly capabilities: AdapterCapabilities = {
    // `replyStream` rewrites the same bubble, so the renderer may keep editing.
    messageEditing: true,
    inlineButtons: true,
    /** WeCom renders at most six buttons on a `button_interaction` card. */
    maxButtons: WECOM_MAX_BUTTONS,
    maxMessageLength: TEXT_LIMIT_CHARS,
    markdown: 'wecom-markdown',
    webhookSupport: false,
  }

  private client: WecomClient | null = null
  private credentials: WeComCredentials | null = null
  private messageHandler: ((msg: IncomingMessage) => Promise<void>) | null = null
  private buttonHandler: ((press: ButtonPress) => Promise<void>) | null = null
  private log: MessagingLogger = NOOP_LOGGER
  private connected = false
  private destroyed = false
  private onConnectionChanged: ((connected: boolean) => void) | null = null
  private onTakenOver: (() => void) | null = null
  private finishDebounceMs = STREAM_FINISH_DEBOUNCE_MS
  private readonly chats = new Map<string, ChatReplyState>()
  /** Wall-clock of the last frame we could still reply on, per chat. */
  private readonly lastFrameAt = new Map<string, number>()
  /**
   * Cards we sent, keyed by `task_id`. A click must be acknowledged on the
   * event's own frame within five seconds, and the acknowledgement is an
   * update of this exact card.
   */
  private readonly cards = new Map<string, { card: WecomButtonCard; frame: WecomFrame; chatId: string }>()

  async initialize(config: PlatformConfig): Promise<void> {
    const cfg = config as WeComAdapterConfig
    this.log = cfg.logger ?? NOOP_LOGGER
    this.credentials = parseWeComCredentials(config.token)
    this.onConnectionChanged =
      typeof cfg.onConnectionChanged === 'function' ? cfg.onConnectionChanged : null
    this.onTakenOver = typeof cfg.onTakenOver === 'function' ? cfg.onTakenOver : null
    this.finishDebounceMs =
      typeof cfg.streamFinishDebounceMs === 'number' && cfg.streamFinishDebounceMs >= 0
        ? cfg.streamFinishDebounceMs
        : STREAM_FINISH_DEBOUNCE_MS
    this.destroyed = false

    const factory = cfg.clientFactory ?? defaultClientFactory
    const client = factory({
      botId: this.credentials.botId,
      secret: this.credentials.secret,
      log: this.log,
      ...(typeof cfg.wsUrl === 'string' && cfg.wsUrl ? { wsUrl: cfg.wsUrl } : {}),
    })
    this.client = client
    this.wireClient(client)

    const authenticated = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('WeCom did not authenticate in time (check bot id / secret)')),
        AUTH_TIMEOUT_MS,
      )
      client.on('authenticated', () => {
        clearTimeout(timer)
        resolve()
      })
      client.on('error', (err: unknown) => {
        clearTimeout(timer)
        reject(err instanceof Error ? err : new Error(String(err)))
      })
    })

    client.connect()
    try {
      await authenticated
    } catch (err) {
      await this.destroy().catch(() => {})
      throw err
    }

    this.markConnected(true)
    this.log.info('[wecom] channel connected', {
      event: 'wecom_connected',
      botId: this.credentials.botId,
    })
  }

  async destroy(): Promise<void> {
    this.destroyed = true
    for (const state of this.chats.values()) {
      if (state.finishTimer) clearTimeout(state.finishTimer)
    }
    this.chats.clear()
    this.lastFrameAt.clear()
    this.cards.clear()
    this.markConnected(false)
    try {
      this.client?.disconnect()
    } catch {
      // Shutdown must not fail because the socket was already gone.
    }
    this.client = null
  }

  isConnected(): boolean {
    return this.connected
  }

  /** Display identity for the Settings row. */
  getIdentity(): string | undefined {
    return this.credentials?.botId
  }

  onMessage(handler: (msg: IncomingMessage) => Promise<void>): void {
    this.messageHandler = handler
  }

  onButtonPress(handler: (press: ButtonPress) => Promise<void>): void {
    // Template cards have buttons, but they are not a reply surface this
    // gateway drives; approvals fall back to the app.
    this.buttonHandler = handler
  }

  // -- event wiring ---------------------------------------------------

  private wireClient(client: WecomClient): void {
    client.on('message', (frame: WecomFrame) => {
      void this.handleInbound(frame, 'message')
    })
    for (const kind of ['text', 'mixed', 'image', 'file', 'voice', 'video'] as const) {
      client.on(`message.${kind}`, (frame: WecomFrame) => {
        void this.handleInbound(frame, `message.${kind}`)
      })
    }

    client.on('authenticated', () => this.markConnected(true))
    client.on('connected', () =>
      this.log.info('[wecom] websocket opened, authenticating', { event: 'wecom_ws_open' }),
    )
    client.on('disconnected', (reason: string) => {
      this.markConnected(false)
      this.log.warn('[wecom] connection dropped', {
        event: 'wecom_disconnected',
        reason,
      })
    })
    client.on('reconnecting', (attempt: number) => {
      this.log.info('[wecom] reconnecting', { event: 'wecom_reconnecting', attempt })
    })
    client.on('error', (err: unknown) => {
      this.log.error('[wecom] client error', {
        event: 'wecom_client_error',
        error: describeWecomError(err),
      })
    })
    client.on('event.template_card_event', (frame: WecomFrame) => {
      this.handleCardClick(frame)
    })

    client.on('event.disconnected_event', () => {
      // Another client (another workspace, or open-webui) authenticated with
      // the same bot id. Reconnecting would fight it in a loop.
      this.markConnected(false)
      this.log.error('[wecom] disconnected: another connection took over this bot', {
        event: 'wecom_taken_over',
        botId: this.credentials?.botId,
      })
      this.onTakenOver?.()
    })
  }

  private handleInbound(frame: WecomFrame, source: string): Promise<void> | undefined {
    const body = frame.body
    if (!body || typeof body !== 'object') return undefined
    return this.dispatch(body as WecomMessageBody, frame).catch((err) => {
      this.log.error('[wecom] failed to handle inbound message', {
        event: 'wecom_inbound_failed',
        source,
        messageId: (body as WecomMessageBody).msgid,
        error: describeWecomError(err),
      })
    })
  }

  private async dispatch(body: WecomMessageBody, frame: WecomFrame): Promise<void> {
    const chatId = this.resolveChatId(body)
    if (!chatId) return

    // Cache the reply frame before anything else: a reply can only be sent on
    // it, and the agent may answer within milliseconds.
    this.lastFrameAt.set(chatId, Date.now())
    const rawText = this.extractText(body)
    // In a group the platform prefixes the mention; in a single chat it never
    // appears, and stripping there would eat a legitimate leading @name.
    const text =
      body.chattype === 'group'
        ? stripLeadingMention(rawText, this.credentials?.displayName)
        : rawText
    const attachments = await this.extractAttachments(body)

    if (!text.trim() && attachments.length === 0) return

    const current = this.chats.get(chatId)
    if (current?.finishTimer) clearTimeout(current.finishTimer)
    if (current) {
      // A new message closes the previous stream so the old bubble stops
      // spinning; the next reply starts a fresh one.
      void this.finishStream(chatId, current)
    }
    this.chats.delete(chatId)

    const message: IncomingMessage = {
      platform: 'wecom',
      channelId: chatId,
      messageId: String(body.msgid ?? `wecom-${Date.now()}`),
      senderId: String(body.from?.userid ?? chatId),
      text,
      ...(attachments.length > 0 ? { attachments } : {}),
      timestamp: typeof body.create_time === 'number' ? body.create_time * 1000 : Date.now(),
      raw: { frame, body },
    }

    // Cache before handing off: a handler that replies synchronously would
    // otherwise find no frame and fall back to a push for its very first
    // answer.
    this.frameFor.set(chatId, { frame, at: Date.now() })

    await this.messageHandler?.(message)
  }

  private readonly frameFor = new Map<string, { frame: WecomFrame; at: number }>()

  /** Group chats reply to `chatid`; a single chat replies to the user id. */
  private resolveChatId(body: WecomMessageBody): string | null {
    if (body.chattype === 'group' && body.chatid) return body.chatid
    const userId = body.from?.userid
    return userId ? userId : null
  }

  private extractText(body: WecomMessageBody): string {
    switch (body.msgtype) {
      case 'text':
        return body.text?.content ?? ''
      case 'voice':
        // The platform already transcribed the audio.
        return body.voice?.content ?? ''
      case 'mixed': {
        const parts: string[] = []
        for (const item of body.mixed?.msg_item ?? []) {
          if (item.msgtype === 'text' && item.text?.content) parts.push(item.text.content)
        }
        return parts.join('\n')
      }
      default:
        return ''
    }
  }

  private async extractAttachments(body: WecomMessageBody): Promise<IncomingAttachment[]> {
    const client = this.client
    if (!client) return []

    const wanted: Array<{ url: string; aeskey?: string; type: IncomingAttachment['type']; name: string }> = []
    if (body.msgtype === 'image' && body.image?.url) {
      wanted.push({ url: body.image.url, aeskey: body.image.aeskey, type: 'photo', name: 'wecom-image' })
    } else if (body.msgtype === 'file' && body.file?.url) {
      wanted.push({ url: body.file.url, aeskey: body.file.aeskey, type: 'document', name: 'wecom-file' })
    } else if (body.msgtype === 'video' && body.video?.url) {
      wanted.push({ url: body.video.url, aeskey: body.video.aeskey, type: 'video', name: 'wecom-video' })
    } else if (body.msgtype === 'mixed') {
      for (const item of body.mixed?.msg_item ?? []) {
        if (item.msgtype === 'image' && item.image?.url) {
          wanted.push({ url: item.image.url, aeskey: item.image.aeskey, type: 'photo', name: 'wecom-image' })
        }
      }
    }

    const out: IncomingAttachment[] = []
    for (const [index, item] of wanted.entries()) {
      try {
        const { buffer, filename } = await client.downloadFile(item.url, item.aeskey)
        if (buffer.byteLength > MAX_ATTACHMENT_BYTES) {
          this.log.warn('[wecom] attachment too large, dropping', {
            event: 'wecom_attachment_too_large',
            bytes: buffer.byteLength,
          })
          continue
        }
        const name = filename ?? `${item.name}-${index}${extensionForAttachment(item.type)}`
        const localPath = join(
          tmpdir(),
          `craft-agent-messaging-${randomUUID().slice(0, 8)}${extname(name) || extensionForAttachment(item.type)}`,
        )
        writeFileSync(localPath, buffer)
        out.push({
          type: item.type,
          fileId: item.url,
          fileName: name,
          fileSize: buffer.byteLength,
          localPath,
        })
      } catch (err) {
        this.log.error('[wecom] attachment download failed', {
          event: 'wecom_attachment_failed',
          error: describeWecomError(err),
        })
      }
    }
    return out
  }

  // -- outbound -------------------------------------------------------

  private stateFor(chatId: string): ChatReplyState | null {
    const entry = this.frameFor.get(chatId)
    if (!entry) return null
    if (Date.now() - entry.at > REPLY_WINDOW_MS) return null
    return {
      frame: entry.frame,
      receivedAt: entry.at,
      streamId: randomUUID(),
      lastText: '',
      finished: false,
      finishTimer: null,
    }
  }

  async sendText(channelId: string, text: string, _opts?: SendOptions): Promise<SentMessage> {
    const client = this.requireClient()
    const clipped = clipToByteLimit(text, WECOM_MAX_CONTENT_BYTES)

    const state = this.chats.get(channelId) ?? this.stateFor(channelId)
    if (!state) {
      // No frame to reply on (long turn, or an automation push): the only
      // available channel is a proactive markdown message.
      await wecomRequest('sendMessage', () =>
        client.sendMessage(channelId, { msgtype: 'markdown', markdown: { content: clipped } }),
      )
      return { platform: 'wecom', channelId, messageId: `wecom-push-${Date.now()}` }
    }

    this.chats.set(channelId, state)
    state.lastText = clipped
    await this.streamUpdate(client, channelId, state, clipped, false)
    this.scheduleFinish(channelId, state)
    return { platform: 'wecom', channelId, messageId: state.streamId }
  }

  /**
   * Close the evolving bubble because the run ended.
   *
   * WeCom finishes a stream exactly once and refuses further edits to it, so
   * the close has to happen on the renderer's `complete` rather than on a
   * quiet gap. After this the next run's first status opens a new bubble,
   * which is correct: one message per answer.
   */
  async finishMessage(channelId: string, messageId: string): Promise<void> {
    const state = this.chats.get(channelId)
    if (!state || state.streamId !== messageId) return
    await this.finishStream(channelId, state)
  }

  async editMessage(
    channelId: string,
    messageId: string,
    text: string,
    _opts?: SendOptions,
  ): Promise<void> {
    const client = this.requireClient()
    const state = this.chats.get(channelId)
    if (!state || state.streamId !== messageId) {
      // Not a message we own (or the stream already closed) — send fresh.
      await this.sendText(channelId, text)
      return
    }
    const clipped = clipToByteLimit(text, WECOM_MAX_CONTENT_BYTES)
    state.lastText = clipped
    await this.streamUpdate(client, channelId, state, clipped, false)
    this.scheduleFinish(channelId, state)
  }

  private async streamUpdate(
    client: WecomClient,
    chatId: string,
    state: ChatReplyState,
    content: string,
    finish: boolean,
  ): Promise<void> {
    try {
      await wecomRequest('replyStream', () =>
        client.replyStream(state.frame, state.streamId, content, finish),
      )
    } catch (err) {
      if (finish) {
        // Closing a stream that is already gone is not worth escalating.
        this.log.warn('[wecom] failed to close stream', {
          event: 'wecom_stream_close_failed',
          chatId,
          error: describeWecomError(err),
        })
        return
      }
      // The reply window or the frame went stale mid-turn: fall back to a
      // proactive message so the answer still reaches the user.
      this.log.warn('[wecom] stream update failed, falling back to push', {
        event: 'wecom_stream_fallback',
        chatId,
        error: describeWecomError(err),
      })
      await wecomRequest('sendMessage', () =>
        client.sendMessage(chatId, { msgtype: 'markdown', markdown: { content } }),
      )
      state.finished = true
    }
  }

  /**
   * Close the stream after a quiet period. The renderer has no "final text"
   * signal for us — it either edits until done or sends once — so closing on
   * silence is what stops the phone showing a spinner on a finished answer.
   */
  private scheduleFinish(chatId: string, state: ChatReplyState): void {
    if (state.finishTimer) clearTimeout(state.finishTimer)
    state.finishTimer = setTimeout(() => {
      void this.finishStream(chatId, state)
    }, this.finishDebounceMs)
    state.finishTimer.unref?.()
  }

  private async finishStream(chatId: string, state: ChatReplyState): Promise<void> {
    if (state.finished) return
    state.finished = true
    if (state.finishTimer) {
      clearTimeout(state.finishTimer)
      state.finishTimer = null
    }
    const client = this.client
    if (!client) return
    await this.streamUpdate(client, chatId, state, state.lastText, true)
    if (this.chats.get(chatId) === state) this.chats.delete(chatId)
  }

  async sendFile(
    channelId: string,
    file: Buffer,
    filename: string,
    caption?: string,
    _opts?: SendOptions,
  ): Promise<SentMessage> {
    const client = this.requireClient()
    const isImage = /\.(png|jpe?g|gif|webp|bmp)$/i.test(filename)
    const mediaType = isImage ? 'image' : 'file'

    const uploaded = await wecomRequest('uploadMedia', () =>
      client.uploadMedia(file, { type: mediaType, filename }),
    )

    const frame = this.frameFor.get(channelId)
    const fresh = frame && Date.now() - frame.at <= REPLY_WINDOW_MS
    if (fresh && frame) {
      await wecomRequest('replyMedia', () => client.replyMedia(frame.frame, mediaType, uploaded.media_id))
    } else {
      await wecomRequest('sendMedia', () =>
        client.sendMediaMessage(channelId, mediaType, uploaded.media_id),
      )
    }

    if (caption && caption.trim()) await this.sendText(channelId, caption)

    return { platform: 'wecom', channelId, messageId: uploaded.media_id }
  }

  /**
   * Send an interactive card with up to six buttons.
   *
   * The card is the only surface WeCom offers for a tappable decision, and it
   * must be addressed by `task_id` afterwards (a card can only be replied to
   * once, but it can be *updated* as often as the reply window allows).
   */
  async sendButtons(
    channelId: string,
    text: string,
    buttons: InlineButton[],
    _opts?: SendOptions,
  ): Promise<SentMessage> {
    const client = this.requireClient()
    const usable = buttons.slice(0, WECOM_MAX_BUTTONS)
    if (buttons.length > usable.length) {
      this.log.warn('[wecom] card supports at most six buttons; extras dropped', {
        event: 'wecom_buttons_truncated',
        given: buttons.length,
        kept: usable.length,
      })
    }
    if (usable.length === 0) throw new Error('WeCom cards need at least one button')

    const taskId = `craft-${randomUUID()}`.slice(0, 120)
    const cardButtons = usable.map((button) => ({
      text: clipChars(button.label, BUTTON_LABEL_MAX),
      key: button.id,
    }))

    // Card fields are plain text, so structured markdown (a plan) would show
    // its own syntax. When the body is structured or long, the text goes out as
    // a *stream* message — which WeCom does render — and the card carries only
    // the title and the buttons.
    const heading = plainText(firstLine(text))
    const flatBody = plainText(restAfterFirstLine(text))
    const structured = looksStructured(text) || flatBody.length > CARD_SUBTITLE_MAX

    const entry = this.frameFor.get(channelId)
    const fresh = entry && Date.now() - entry.at <= REPLY_WINDOW_MS

    if (structured) {
      const card: WecomButtonCard = {
        card_type: 'button_interaction',
        task_id: taskId,
        ...(heading ? { main_title: { title: clipChars(heading, CARD_TITLE_MAX) } } : {}),
        button_list: cardButtons,
      }

      // Two messages, on purpose. `replyStreamWithCard` looks like the tidy
      // option (one reply carrying rendered markdown *and* the card), but on a
      // real device the platform rendered the stream and dropped the card —
      // while a standalone `template_card` push is accepted (errcode 0) and is
      // what the user can actually tap. Rendering wins over tidiness.
      this.log.info('[wecom] structured body sent as markdown + separate card', {
        event: 'wecom_stream_card_split',
        taskId,
      })
      await this.sendText(channelId, text)
      const ack = await wecomRequest('sendMessage', () =>
        client.sendMessage(channelId, { msgtype: 'template_card', template_card: card }),
      )
      this.log.info('[wecom] card push ack', {
        event: 'wecom_card_push_ack',
        taskId,
        ack: JSON.stringify(ack ?? {}).slice(0, 200),
      })
      // Register the card so a tap can be acknowledged in place: the ack is
      // sent on the *click's* frame, so a push-only card still needs to be
      // known here for its content.
      this.cards.set(taskId, {
        card,
        frame: entry?.frame ?? ({ headers: { req_id: '' } } as WecomFrame),
        chatId: channelId,
      })

      return { platform: 'wecom', channelId, messageId: taskId }
    }

    const card: WecomButtonCard = {
      card_type: 'button_interaction',
      task_id: taskId,
      ...(heading ? { main_title: { title: clipChars(heading, CARD_TITLE_MAX) } } : {}),
      ...(flatBody ? { sub_title_text: clipChars(flatBody, CARD_SUBTITLE_MAX) } : {}),
      button_list: cardButtons,
    }

    if (fresh && entry) {
      await wecomRequest('replyTemplateCard', () => client.replyTemplateCard(entry.frame, card))
      this.cards.set(taskId, { card, frame: entry.frame, chatId: channelId })
    } else {
      // Outside the reply window the card goes out proactively.
      await wecomRequest('sendMessage', () =>
        client.sendMessage(channelId, { msgtype: 'template_card', template_card: card }),
      )
      // No frame to update it with later; a click still routes, it just cannot
      // be acknowledged in place.
    }

    return { platform: 'wecom', channelId, messageId: taskId }
  }

  /**
   * Handle a button click.
   *
   * WeCom expects the card to be acknowledged on the *event's* frame within
   * five seconds, while the decision itself may take a minute of agent work —
   * so the acknowledgement is sent first and the handler runs after it.
   */
  private handleCardClick(frame: WecomFrame): void {
    const body = (frame.body ?? {}) as WecomTemplateCardEventBody
    // Wire shape nests the click under `event.template_card_event`; the SDK
    // types claim it is flat. Read the nested one first.
    const click = body.event?.template_card_event ?? body.event
    const taskId = String(click?.task_id ?? '')
    const buttonId = String(click?.event_key ?? '')
    const chatId =
      body.chattype === 'group' && body.chatid ? body.chatid : String(body.from?.userid ?? '')
    if (!buttonId || !chatId) {
      // The SDK's typings put `event_key` on `event`, but the wire payload is
      // not always shaped that way — log what actually arrived so the mapping
      // can be corrected instead of guessed.
      this.log.warn('[wecom] template card event without a button or chat', {
        event: 'wecom_card_event_incomplete',
        taskId,
        chatId,
        payload: JSON.stringify(frame.body ?? {}).slice(0, 600),
      })
      return
    }

    void (async () => {
      // The only update the platform allows: WeCom closes the reply window on
      // this event within about five seconds (a later call fails with 846604
      // "websocket request expired"), so the acknowledgement is sent now and
      // nothing tries to rewrite the card afterwards. The outcome reaches the
      // user as the agent's own reply, which follows the decision anyway.
      await this.updateCard(frame, taskId, '⏳ 已收到，正在处理…')
      try {
        await this.buttonHandler?.({
          platform: 'wecom',
          channelId: chatId,
          messageId: taskId,
          senderId: String(body.from?.userid ?? chatId),
          buttonId,
        })
      } catch (err) {
        this.log.error('[wecom] card decision handler failed', {
          event: 'wecom_card_handler_failed',
          taskId,
          error: describeWecomError(err),
        })
      }
    })()
  }

  /**
   * Replace the card's subtitle. Failures are soft: the decision has already
   * been delivered, and a cosmetic update must not turn into an error.
   */
  private async updateCard(frame: WecomFrame, taskId: string, subtitle: string): Promise<void> {
    const client = this.client
    const stored = this.cards.get(taskId)
    if (!client || !stored) return
    const updated: WecomButtonCard = { ...stored.card, sub_title_text: subtitle }
    try {
      await client.updateTemplateCard(frame, updated)
      this.cards.set(taskId, { ...stored, card: updated })
    } catch (err) {
      this.log.warn('[wecom] card update failed', {
        event: 'wecom_card_update_failed',
        taskId,
        error: describeWecomError(err),
      })
    }
  }

  /**
   * Deliberately a no-op.
   *
   * A card can only be rewritten through the frame it was sent on, and by the
   * time a decision goes stale that frame is long expired (WeCom answers
   * 846604 "websocket request expired"). Retrying only spams the log, so the
   * card keeps its buttons — a tap on a stale card is harmless because the
   * gateway resolves each request id once.
   */
  async clearButtons(_channelId: string, messageId: string, _opts?: SendOptions): Promise<void> {
    if (this.cards.delete(messageId)) {
      this.log.info('[wecom] card left with its buttons (platform cannot rewrite an expired frame)', {
        event: 'wecom_card_clear_skipped',
        taskId: messageId,
      })
    }
  }

  async sendTyping(_channelId: string, _opts?: SendOptions): Promise<void> {
    // No typing indicator on the bot API.
  }

  private requireClient(): WecomClient {
    if (!this.client) throw new Error('WeCom adapter not initialized')
    return this.client
  }

  private markConnected(connected: boolean): void {
    if (this.connected === connected) return
    this.connected = connected
    this.onConnectionChanged?.(connected)
  }
}

function extensionForAttachment(type: IncomingAttachment['type']): string {
  switch (type) {
    case 'photo':
      return '.jpg'
    case 'video':
      return '.mp4'
    case 'voice':
      return '.silk'
    default:
      return '.bin'
  }
}

/** First line of a multi-line message, for a card title. */
function firstLine(text: string): string {
  return text.split('\n').find((line) => line.trim().length > 0)?.trim() ?? ''
}

/** True when the text carries markdown structure worth rendering. */
function looksStructured(text: string): boolean {
  return /(^|\n)\s*(#{1,6}\s|[-*+]\s|\d+\.\s|>\s|```)/.test(text)
}

/** Everything after the first non-empty line, trimmed. */
function restAfterFirstLine(text: string): string {
  const lines = text.split('\n')
  const index = lines.findIndex((line) => line.trim().length > 0)
  return index === -1 ? '' : lines.slice(index + 1).join('\n').trim()
}

/**
 * Flatten markdown for a card field.
 *
 * WeCom renders markdown only in `stream` / `markdown` messages; template card
 * fields are plain text. Handing them structured markdown shows the syntax
 * itself (`# 计划`, `` `file.txt` ``, `**bold**`), which reads like a rendering
 * bug to the person looking at it. Structure is kept with line breaks and a
 * leading "•" where a bullet mattered.
 */
function plainText(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```\w*/g, '')) // fences: keep the code
    .replace(/^#{1,6}\s+/gm, '') // headings
    .replace(/^>\s?/gm, '') // quotes
    .replace(/^\s*[-*+]\s+/gm, '• ') // bullets
    .replace(/\*\*(.+?)\*\*/g, '$1') // bold
    .replace(/(^|\s)[*_](\S(?:.*?\S)?)[*_](?=\s|$)/g, '$1$2') // italics
    .replace(/~~(.+?)~~/g, '$1')
    .replace(/`([^`\n]+)`/g, '$1') // inline code
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // links
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Clip by characters without splitting a surrogate pair. */
function clipChars(text: string, max: number): string {
  const chars = [...text]
  return chars.length <= max ? text : `${chars.slice(0, Math.max(0, max - 1)).join('')}…`
}
