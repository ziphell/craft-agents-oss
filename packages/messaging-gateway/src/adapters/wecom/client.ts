/**
 * WeCom transport contract.
 *
 * The adapter never talks to the SDK directly: it talks to `WecomClient`,
 * which is the slice of `@wecom/aibot-node-sdk`'s `WSClient` this channel
 * actually uses. Two reasons:
 *
 *   - tests can drive a fake client (auth failure, takeover, stream expiry)
 *     without a WebSocket;
 *   - a future SDK revision that reshapes a method fails at the factory, not
 *     in the middle of a conversation.
 */

import type { MessagingLogger } from '../../types'

/** Credentials for one bound bot: the admin page gives out an id + secret. */
export interface WeComCredentials {
  botId: string
  secret: string
  /**
   * The bot's display name as it appears in WeCom. Used only to strip the
   * `@name` prefix from group messages, where the name may contain spaces.
   */
  displayName?: string
  /** Optional endpoint override (pinned host, or a test server). */
  wsUrl?: string
}

/** Frame shape the SDK hands to listeners; replies must echo `headers.req_id`. */
export interface WecomFrame {
  headers: { req_id: string; [key: string]: unknown }
  body?: unknown
  cmd?: string
  errcode?: number
  errmsg?: string
  [key: string]: unknown
}

export interface WecomTextContent {
  content: string
}

export interface WecomMediaContent {
  url: string
  aeskey?: string
}

export interface WecomMixedItem {
  msgtype: 'text' | 'image'
  text?: WecomTextContent
  image?: WecomMediaContent
}

/** Inbound message body, narrowed to the fields this channel reads. */
export interface WecomMessageBody {
  msgid?: string
  aibotid?: string
  chatid?: string
  chattype?: 'single' | 'group'
  from?: { userid?: string }
  create_time?: number
  msgtype?: string
  text?: WecomTextContent
  voice?: WecomTextContent
  image?: WecomMediaContent
  file?: WecomMediaContent
  video?: WecomMediaContent
  mixed?: { msg_item?: WecomMixedItem[] }
  [key: string]: unknown
}

export interface WecomUploadOptions {
  type: 'file' | 'image' | 'voice' | 'video'
  filename: string
}

export interface WecomUploadResult {
  media_id: string
}

/**
 * The subset of `WSClient` this adapter depends on. Methods return `unknown`
 * because the adapter only awaits them; it never reads the receipt frame.
 */
export interface WecomClient {
  connect(): unknown
  disconnect(): void
  on(event: string, listener: (...args: never[]) => void): unknown
  replyStream(
    frame: WecomFrame,
    streamId: string,
    content: string,
    finish?: boolean,
  ): Promise<unknown>
  sendMessage(chatid: string, body: Record<string, unknown>): Promise<unknown>
  uploadMedia(buffer: Buffer, options: WecomUploadOptions): Promise<WecomUploadResult>
  replyTemplateCard(frame: WecomFrame, card: WecomCard): Promise<unknown>
  /**
   * One reply that carries rendered markdown *and* a card. This is how a
   * structured body (a plan) can look right while keeping the buttons —
   * `template_card` fields are plain text, a stream message is not.
   */
  replyStreamWithCard?(
    frame: WecomFrame,
    streamId: string,
    content: string,
    finish?: boolean,
    options?: { templateCard?: WecomCard },
  ): Promise<unknown>
  updateTemplateCard(frame: WecomFrame, card: WecomCard, userids?: string[]): Promise<unknown>
  replyMedia(frame: WecomFrame, mediaType: string, mediaId: string): Promise<unknown>
  sendMediaMessage(chatid: string, mediaType: string, mediaId: string): Promise<unknown>
  downloadFile(url: string, aesKey?: string): Promise<{ buffer: Buffer; filename?: string }>
  readonly isConnected?: boolean
}

export interface WecomClientFactoryOptions {
  botId: string
  secret: string
  wsUrl?: string
  log: MessagingLogger
}

export type WecomClientFactory = (options: WecomClientFactoryOptions) => WecomClient

export function parseWeComCredentials(token: string | undefined): WeComCredentials {
  if (!token) throw new Error('WeCom credentials are missing — connect the bot first')
  let parsed: unknown
  try {
    parsed = JSON.parse(token)
  } catch {
    throw new Error('WeCom credentials are not valid JSON')
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('WeCom credentials must be a JSON object')
  }

  const raw = parsed as Record<string, unknown>
  // Accept the snake_case shape the API examples use so credentials can be
  // pasted by hand as well as written by the connect dialog.
  const pick = (camel: string, snake: string): string | undefined => {
    const value = raw[camel] ?? raw[snake]
    return typeof value === 'string' && value.trim() ? value.trim() : undefined
  }

  const botId = pick('botId', 'bot_id')
  const secret = pick('secret', 'bot_secret')
  if (!botId) throw new Error('WeCom credentials are missing `botId`')
  if (!secret) throw new Error('WeCom credentials are missing `secret`')

  const wsUrl = pick('wsUrl', 'ws_url')
  const displayName = pick('displayName', 'display_name')
  return { botId, secret, ...(wsUrl ? { wsUrl } : {}), ...(displayName ? { displayName } : {}) }
}

/**
 * Wrap one SDK call so a failure names the operation. The SDK rejects with
 * plain `Error`s whose message often carries only a code, which is unreadable
 * in the Settings row without the context.
 */
export async function wecomRequest<T>(operation: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (err) {
    throw new Error(`WeCom ${operation} failed: ${describeWecomError(err)}`)
  }
}

export function describeWecomError(err: unknown): string {
  if (err instanceof Error) return err.message || err.name
  if (typeof err === 'string') return err
  try {
    return JSON.stringify(err)
  } catch {
    return String(err)
  }
}

/**
 * True when a frame is the server's "another connection replaced you" notice.
 * That must not be retried: the other side holds the bot now.
 */
export function isDisconnectedEvent(frame: WecomFrame | undefined): boolean {
  const body = frame?.body as { event?: { eventtype?: string } } | undefined
  return body?.event?.eventtype === 'disconnected_event'
}

/**
 * The slice of WeCom's `template_card` this channel builds.
 *
 * `button_interaction` is the only card type used: it renders 1–6 buttons and
 * reports a click as `event.template_card_event` carrying the pressed button's
 * `key`, which maps onto `ButtonPress.buttonId`.
 */
export interface WecomButtonCard {
  card_type: 'button_interaction'
  /** Required and unique per bot; also how an update finds the card. */
  task_id: string
  main_title?: { title?: string; desc?: string }
  sub_title_text?: string
  button_list: Array<{ text: string; key: string; style?: number }>
}

/** Card used to close the interaction (`clearButtons`). */
export interface WecomNoticeCard {
  card_type: 'text_notice'
  task_id: string
  main_title?: { title?: string }
  sub_title_text?: string
}

/** Any card this channel sends or updates. */
export type WecomCard = WecomButtonCard | WecomNoticeCard

/**
 * A click arrives as `body.event`. The SDK's typings put `event_key` and
 * `task_id` directly on `event`, but the wire payload nests them one level
 * deeper under `event.template_card_event` — verified against a real click.
 * Both shapes are accepted so either can be read without guessing.
 */
export interface WecomTemplateCardEventBody {
  chatid?: string
  chattype?: 'single' | 'group'
  from?: { userid?: string }
  event?: {
    eventtype?: string
    event_key?: string
    task_id?: string
    template_card_event?: { card_type?: string; event_key?: string; task_id?: string }
  }
}
