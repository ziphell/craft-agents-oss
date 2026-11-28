/**
 * WeChatAdapter — personal WeChat bot over the iLink bot platform.
 *
 * Transport: HTTPS long poll (`/ilink/bot/getupdates`). No SDK, no webhook, no
 * public URL — the same operating shape as the Telegram adapter, which is why
 * this channel suits a desktop app.
 *
 * What this platform cannot do, and therefore what the capability flags say:
 *   - sent messages cannot be edited  → `messageEditing: false`
 *     (the renderer then posts one final bubble instead of streaming edits,
 *     which is also the default `responseMode` for this platform)
 *   - no inline buttons              → `inlineButtons: false`
 *     (approvals fall back to the app, like WhatsApp)
 *   - markdown is not rendered       → `markdown: 'wechat-plain'`
 *
 * Reply routing is the one non-obvious rule: iLink sends a `context_token`
 * with every inbound message and expects it back on the reply. It is cached
 * per peer and persisted, because after a restart a missing token means the
 * reply either lands in the wrong conversation or is dropped outright.
 */

import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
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
import { splitMessage, stripMarkdown } from './format'
import {
  DEFAULT_WECHAT_CHANNEL_VERSION,
  IlinkApiError,
  WeChatIlinkClient,
  parseWeChatCredentials,
  type WeChatCredentials,
} from './ilink'
import {
  buildCdnUploadUrl,
  decryptAes128Ecb,
  encodeOutboundMediaAesKey,
  encryptAes128Ecb,
  encryptedSize,
  extensionForMime,
  md5Hex,
  newMediaKey,
  parseAesKeyCandidate,
  safeMediaFilename,
  sniffImage,
} from './media'
import {
  emptyWeChatState,
  loadWeChatState,
  saveWeChatState,
  type WeChatChannelState,
} from './state'

/** Matches the shared attachment ceiling; larger blobs are rejected downstream anyway. */
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024

/** iLink renders plain text bubbles; long replies are split at this size. */
const TEXT_LIMIT = 2000

/** iLink's `item_list[].type`. */
const ITEM_TEXT = 1
const ITEM_IMAGE = 2
const ITEM_VOICE = 3
const ITEM_FILE = 4

/** iLink's `getuploadurl.media_type`. */
const UPLOAD_IMAGE = 1
const UPLOAD_FILE = 3

/** Floor between polls — an empty answer returns instantly and would busy-loop. */
const MIN_POLL_INTERVAL_MS = 1_000
const RETRY_DELAY_MS = 5_000
const MAX_CONSECUTIVE_FAILURES = 5
const SEND_ATTEMPTS = 3

/**
 * Attachment batching. A message carrying files waits this long for more files
 * from the same chat; a text message closes the batch immediately, so
 * "send file, then say what you want" still lands as one turn. Text-only
 * messages never wait.
 */
const DEFAULT_BATCH_WINDOW_MS = 1_500
const MAX_BATCH_ATTACHMENTS = 12
/** Ceiling for a batch that keeps growing (a slow forward of many files). */
const MAX_BATCH_HOLD_MS = 10_000

const NOOP_LOGGER: MessagingLogger = {
  info: () => {},
  warn: () => {},
  error: () => {},
  child: () => NOOP_LOGGER,
}

/** Extra adapter options the registry passes through `initialize()`. */
export interface WeChatAdapterConfig extends PlatformConfig {
  /** Messaging storage directory — holds `wechat-state.json`. */
  stateDir?: string
  /**
   * How long an attachment-bearing message waits for siblings, ms.
   * WeChat has no album id (unlike Telegram's media_group_id), so forwarding
   * three files arrives as three messages; without this window each one becomes
   * its own turn — three replies and three model calls for one intent.
   */
  batchWindowMs?: number
  /** iLink invalidated the token; a fresh QR binding is required. */
  onSessionExpired?: () => void
  /** Connectivity flipped (successful poll vs. repeated failures). */
  onConnectionChanged?: (connected: boolean) => void
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** iLink reports a dead reply session on send with the same codes as on poll. */
function isStaleSessionError(err: unknown): boolean {
  if (!(err instanceof IlinkApiError)) return false
  return err.ret === -14 || err.errcode === -14 || err.ret === -2 || err.errcode === -2
}

/** Messages merged while waiting out the batching window. */
interface PendingBatch {
  chatId: string
  senderId: string
  messageId: string
  texts: string[]
  attachments: IncomingAttachment[]
  /** When the first message of this batch arrived (for the max-hold ceiling). */
  firstAt: number
  lastRaw: unknown
  timer: ReturnType<typeof setTimeout> | null
}

interface InboundMedia {
  kind: 'image' | 'file' | 'voice'
  url: string
  aesKey: Buffer | null
  fileName: string
  mimeType: string
}

export class WeChatAdapter implements PlatformAdapter {
  readonly platform = 'wechat' as const
  readonly capabilities: AdapterCapabilities = {
    messageEditing: false,
    inlineButtons: false,
    maxButtons: 0,
    maxMessageLength: TEXT_LIMIT,
    markdown: 'wechat-plain',
    // Polling only: no HTTP route is wired for iLink callbacks.
    webhookSupport: false,
  }

  private client: WeChatIlinkClient | null = null
  private credentials: WeChatCredentials | null = null
  private state: WeChatChannelState = emptyWeChatState()
  private stateDir: string | null = null
  private messageHandler: ((msg: IncomingMessage) => Promise<void>) | null = null
  private buttonHandler: ((press: ButtonPress) => Promise<void>) | null = null
  private log: MessagingLogger = NOOP_LOGGER
  private onSessionExpired: (() => void) | null = null
  private onConnectionChanged: ((connected: boolean) => void) | null = null

  private running = false
  private connected = false
  private destroyed = false
  private failureCount = 0
  private pollTimeoutSec = 35
  private pollTask: Promise<void> | null = null
  private pollAbort: AbortController | null = null

  private batchWindowMs = DEFAULT_BATCH_WINDOW_MS
  /** Open batches keyed by chat — one per peer, merged while the window runs. */
  private readonly batches = new Map<string, PendingBatch>()
  /**
   * Per-chat dispatch chain. Ordering is kept per chat; the chain is never
   * awaited by the poll loop, so a long turn cannot stall polling.
   */
  private readonly dispatchQueues = new Map<string, Promise<void>>()

  // -- lifecycle ------------------------------------------------------

  async initialize(config: PlatformConfig): Promise<void> {
    const cfg = config as WeChatAdapterConfig
    this.log = cfg.logger ?? NOOP_LOGGER
    this.credentials = parseWeChatCredentials(config.token)
    this.stateDir = typeof cfg.stateDir === 'string' && cfg.stateDir ? cfg.stateDir : null
    this.state = this.stateDir ? loadWeChatState(this.stateDir) : emptyWeChatState()
    this.onSessionExpired = typeof cfg.onSessionExpired === 'function' ? cfg.onSessionExpired : null
    this.onConnectionChanged =
      typeof cfg.onConnectionChanged === 'function' ? cfg.onConnectionChanged : null
    this.batchWindowMs =
      typeof cfg.batchWindowMs === 'number' && cfg.batchWindowMs >= 0
        ? cfg.batchWindowMs
        : DEFAULT_BATCH_WINDOW_MS

    this.destroyed = false
    this.running = true
    this.connected = true
    this.failureCount = 0
    this.pollAbort = new AbortController()
    this.client = new WeChatIlinkClient(this.credentials, this.log)

    this.log.info('[wechat] channel starting', {
      event: 'wechat_starting',
      ilinkBotId: this.credentials.ilinkBotId,
      baseUrl: this.client.resolvedBaseUrl,
      channelVersion: this.credentials.channelVersion ?? DEFAULT_WECHAT_CHANNEL_VERSION,
      hasCursor: this.state.cursor.length > 0,
      knownPeers: Object.keys(this.state.contextTokens).length,
    })

    this.pollTask = this.pollLoop()
  }

  async destroy(): Promise<void> {
    this.destroyed = true
    this.running = false
    this.connected = false
    this.flushAllBatches()
    this.pollAbort?.abort()
    const task = this.pollTask
    this.pollTask = null
    this.pollAbort = null
    if (task) {
      // The in-flight long poll rejects on abort; swallow it — shutdown is not
      // a failure worth surfacing.
      await task.catch(() => {})
    }
    this.client = null
    this.log.info('[wechat] channel stopped', { event: 'wechat_stopped' })
  }

  isConnected(): boolean {
    return this.connected
  }

  /** Display identity for the Settings row. */
  getIdentity(): string | undefined {
    return this.credentials?.ilinkBotId ?? this.credentials?.ilinkUserId
  }

  onMessage(handler: (msg: IncomingMessage) => Promise<void>): void {
    this.messageHandler = handler
  }

  onButtonPress(handler: (press: ButtonPress) => Promise<void>): void {
    // iLink has no inline buttons; kept so the router wiring is uniform.
    this.buttonHandler = handler
  }

  // -- inbound --------------------------------------------------------

  private async pollLoop(): Promise<void> {
    while (this.running) {
      const startedAt = Date.now()
      const client = this.client
      if (!client) return

      try {
        const result = await client.getUpdates(
          this.state.cursor,
          this.pollTimeoutSec,
          this.pollAbort?.signal,
        )
        if (!this.running || this.destroyed) return

        if (result.sessionExpired) {
          await this.handleSessionExpired('poll')
          return
        }

        this.markConnected(true)
        this.failureCount = 0

        if (result.ret !== 0) {
          this.log.warn('[wechat] getupdates rejected', {
            event: 'wechat_poll_rejected',
            ret: result.ret,
            errcode: result.errcode,
            errmsg: result.errmsg,
          })
          await sleep(RETRY_DELAY_MS)
          continue
        }

        if (result.longpollMs) {
          // Follow the server's own hold window; a shorter client timeout turns
          // every quiet moment into a spurious network error.
          this.pollTimeoutSec = Math.max(5, Math.round(result.longpollMs / 1000))
        }

        for (const raw of result.messages) {
          try {
            await this.handleUpdate(raw)
          } catch (err) {
            this.log.error('[wechat] failed to handle inbound message', {
              event: 'wechat_inbound_failed',
              messageId: String(raw.message_id ?? raw.msg_id ?? ''),
              error: err instanceof Error ? err.message : String(err),
            })
          }
        }

        if (result.cursor && result.cursor !== this.state.cursor) {
          this.state.cursor = result.cursor
          this.persistState()
        }

        const elapsed = Date.now() - startedAt
        if (elapsed < MIN_POLL_INTERVAL_MS) await sleep(MIN_POLL_INTERVAL_MS - elapsed)
      } catch (err) {
        if (!this.running || this.destroyed) return
        if (err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError')) {
          // A timed-out long poll is normal when the server holds longer than
          // the client waits; retry immediately rather than backing off.
          continue
        }
        this.failureCount += 1
        this.log.warn('[wechat] poll failed', {
          event: 'wechat_poll_failed',
          failureCount: this.failureCount,
          error: err instanceof Error ? err.message : String(err),
        })
        if (this.failureCount >= MAX_CONSECUTIVE_FAILURES) this.markConnected(false)
        await sleep(RETRY_DELAY_MS)
      }
    }
  }

  private markConnected(connected: boolean): void {
    if (this.connected === connected) return
    this.connected = connected
    this.onConnectionChanged?.(connected)
  }

  /**
   * iLink invalidated the token: a newer QR binding on the same WeChat account
   * replaced it. Retrying is pointless — stop the loop and ask for a re-scan.
   */
  private async handleSessionExpired(source: 'poll' | 'send'): Promise<void> {
    this.running = false
    this.markConnected(false)
    this.state.cursor = ''
    this.persistState()
    this.log.error('[wechat] bot token is no longer valid; re-bind with a QR scan', {
      event: 'wechat_token_expired',
      source,
      ilinkBotId: this.credentials?.ilinkBotId,
    })
    this.onSessionExpired?.()
  }

  private async handleUpdate(raw: Record<string, unknown>): Promise<void> {
    // 1 = inbound. Anything else is an echo of our own send.
    if (raw.message_type !== 1) return

    const chatId = String(raw.from_user_id ?? raw.ilink_user_id ?? '').trim()
    if (!chatId) return

    const messageId = String(raw.message_id ?? raw.msg_id ?? '').trim()

    // Cache the reply token BEFORE dispatching: the agent may answer within
    // milliseconds, and a reply without the token cannot be routed.
    const contextToken = String(raw.context_token ?? '').trim()
    if (contextToken && this.state.contextTokens[chatId] !== contextToken) {
      this.state.contextTokens[chatId] = contextToken
      this.persistState()
    }

    const text = this.extractText(raw)
    const attachments = await this.extractAttachments(raw, messageId)
    if (!text.trim() && attachments.length === 0) return

    const message: IncomingMessage = {
      platform: 'wechat',
      channelId: chatId,
      messageId: messageId || `wechat-${Date.now()}`,
      senderId: chatId,
      text,
      ...(attachments.length > 0 ? { attachments } : {}),
      timestamp: Date.now(),
      raw,
    }

    // Hand off without awaiting: the caller (poll loop) must keep fetching,
    // otherwise one long turn delays every later message by its duration.
    this.accept(message)
  }

  /**
   * Route one parsed message into the per-chat pipeline.
   *
   * Attachment-bearing messages wait `batchWindowMs` for siblings so a
   * multi-file forward becomes one turn; a text message closes the batch at
   * once; text alone goes straight through.
   */
  private accept(msg: IncomingMessage): void {
    const hasAttachments = (msg.attachments?.length ?? 0) > 0
    const existing = this.batches.get(msg.channelId)

    if (!hasAttachments) {
      if (existing) {
        this.mergeIntoBatch(existing, msg, false)
        this.flushBatch(msg.channelId)
      } else {
        this.enqueue(msg)
      }
      return
    }

    if (existing) {
      this.mergeIntoBatch(existing, msg, true)
      return
    }

    const batch: PendingBatch = {
      chatId: msg.channelId,
      senderId: msg.senderId,
      messageId: msg.messageId,
      texts: msg.text.trim() ? [msg.text.trim()] : [],
      attachments: [...(msg.attachments ?? [])],
      firstAt: Date.now(),
      lastRaw: msg.raw,
      timer: null,
    }
    this.batches.set(msg.channelId, batch)
    this.scheduleFlush(batch)
  }

  private mergeIntoBatch(batch: PendingBatch, msg: IncomingMessage, restartWindow: boolean): void {
    const text = msg.text.trim()
    if (text) batch.texts.push(text)
    if (msg.attachments?.length) {
      for (const attachment of msg.attachments) {
        if (batch.attachments.length >= MAX_BATCH_ATTACHMENTS) break
        batch.attachments.push(attachment)
      }
    }
    batch.messageId = msg.messageId || batch.messageId
    batch.lastRaw = msg.raw
    if (restartWindow) this.scheduleFlush(batch)
  }

  private scheduleFlush(batch: PendingBatch): void {
    if (batch.timer) clearTimeout(batch.timer)
    const remainingHold = Math.max(0, MAX_BATCH_HOLD_MS - (Date.now() - batch.firstAt))
    const delay = Math.min(this.batchWindowMs, remainingHold)
    batch.timer = setTimeout(() => this.flushBatch(batch.chatId), delay)
    // A pending batch must not keep the process alive on shutdown.
    batch.timer.unref?.()
  }

  private flushBatch(chatId: string): void {
    const batch = this.batches.get(chatId)
    if (!batch) return
    this.batches.delete(chatId)
    if (batch.timer) clearTimeout(batch.timer)

    this.enqueue({
      platform: 'wechat',
      channelId: batch.chatId,
      messageId: batch.messageId,
      senderId: batch.senderId,
      text: batch.texts.join('\n'),
      ...(batch.attachments.length > 0 ? { attachments: batch.attachments } : {}),
      timestamp: batch.firstAt,
      raw: batch.lastRaw,
    })
  }

  private flushAllBatches(): void {
    for (const chatId of [...this.batches.keys()]) this.flushBatch(chatId)
  }

  /**
   * Append to the chat's dispatch chain without awaiting it. Two messages from
   * one peer stay in order; messages from different peers run independently.
   */
  private enqueue(msg: IncomingMessage): void {
    const previous = this.dispatchQueues.get(msg.channelId) ?? Promise.resolve()
    const next = previous
      .catch(() => {})
      .then(() => this.messageHandler?.(msg))
      .catch((err: unknown) => {
        this.log.error('[wechat] inbound dispatch failed', {
          event: 'wechat_dispatch_failed',
          channelId: msg.channelId,
          messageId: msg.messageId,
          error: err instanceof Error ? err.message : String(err),
        })
      })
    this.dispatchQueues.set(msg.channelId, next)
    void next.finally(() => {
      if (this.dispatchQueues.get(msg.channelId) === next) {
        this.dispatchQueues.delete(msg.channelId)
      }
    })
  }

  private extractText(raw: Record<string, unknown>): string {
    const items = Array.isArray(raw.item_list) ? raw.item_list : []
    const parts: string[] = []

    for (const item of items) {
      if (!item || typeof item !== 'object') continue
      const entry = item as Record<string, unknown>
      if (entry.type !== ITEM_TEXT) continue
      const textItem = entry.text_item
      if (!textItem || typeof textItem !== 'object') continue
      const value = (textItem as Record<string, unknown>).text
      if (typeof value === 'string' && value.trim()) parts.push(value.trim())
    }
    if (parts.length > 0) return parts.join('\n')

    // A voice bubble often carries the platform's own transcript; using it
    // avoids downloading SILK audio and running speech-to-text.
    for (const item of items) {
      if (!item || typeof item !== 'object') continue
      const entry = item as Record<string, unknown>
      if (entry.type !== ITEM_VOICE) continue
      const voiceItem = entry.voice_item
      if (!voiceItem || typeof voiceItem !== 'object') continue
      const value = (voiceItem as Record<string, unknown>).text
      if (typeof value === 'string' && value.trim()) return value.trim()
    }
    return ''
  }

  private describeMediaItem(entry: Record<string, unknown>, messageId: string): InboundMedia | null {
    const type = entry.type
    if (type !== ITEM_IMAGE && type !== ITEM_FILE && type !== ITEM_VOICE) return null

    const payloadKey = type === ITEM_IMAGE ? 'image_item' : type === ITEM_FILE ? 'file_item' : 'voice_item'
    const payload = entry[payloadKey]
    if (!payload || typeof payload !== 'object') return null
    const payloadRecord = payload as Record<string, unknown>

    const media = payloadRecord.media
    if (!media || typeof media !== 'object') return null
    const mediaRecord = media as Record<string, unknown>

    const fullUrl = typeof mediaRecord.full_url === 'string' ? mediaRecord.full_url.trim() : ''
    if (!fullUrl) return null

    // iLink keeps the image key on the item (hex); file/voice keys live on
    // `media.aes_key` as base64. Try both, in the order the layout implies.
    const keys =
      type === ITEM_IMAGE
        ? [payloadRecord.aeskey, mediaRecord.aes_key, mediaRecord.aesKey]
        : [payloadRecord.aeskey, mediaRecord.aes_key, mediaRecord.aes_key_hex]
    let aesKey: Buffer | null = null
    for (const candidate of keys) {
      aesKey = parseAesKeyCandidate(candidate, type === ITEM_IMAGE)
      if (aesKey) break
    }

    if (type === ITEM_IMAGE) {
      return {
        kind: 'image',
        url: fullUrl,
        aesKey,
        fileName: safeMediaFilename('wechat-image', '.bin', messageId),
        mimeType: 'image/*',
      }
    }

    if (type === ITEM_FILE) {
      const name = typeof payloadRecord.file_name === 'string' ? payloadRecord.file_name.trim() : ''
      const ext = name ? extname(name) : '.bin'
      return {
        kind: 'file',
        url: fullUrl,
        aesKey,
        fileName: name || safeMediaFilename('wechat-file', ext, messageId),
        mimeType: 'application/octet-stream',
      }
    }

    return {
      kind: 'voice',
      url: fullUrl,
      aesKey,
      fileName: safeMediaFilename('wechat-voice', '.silk', messageId),
      mimeType: 'audio/silk',
    }
  }

  private async extractAttachments(
    raw: Record<string, unknown>,
    messageId: string,
  ): Promise<IncomingAttachment[]> {
    const client = this.client
    if (!client) return []
    const items = Array.isArray(raw.item_list) ? raw.item_list : []
    const out: IncomingAttachment[] = []

    for (const item of items) {
      if (!item || typeof item !== 'object') continue
      const descriptor = this.describeMediaItem(item as Record<string, unknown>, messageId)
      if (!descriptor) continue

      try {
        const ciphertext = await client.downloadMedia(descriptor.url)
        if (ciphertext.byteLength > MAX_ATTACHMENT_BYTES) {
          this.log.warn('[wechat] inbound attachment too large, dropping', {
            event: 'wechat_attachment_too_large',
            kind: descriptor.kind,
            bytes: ciphertext.byteLength,
          })
          continue
        }
        if (!descriptor.aesKey) {
          // Never hand ciphertext to the session: it would be stored as a file
          // no parser can read, and the model would blame the user's input.
          this.log.warn('[wechat] inbound media missing its AES key, dropping', {
            event: 'wechat_media_key_missing',
            kind: descriptor.kind,
            messageId,
          })
          continue
        }

        const plaintext = decryptAes128Ecb(ciphertext, descriptor.aesKey)

        let fileName = descriptor.fileName
        let mimeType = descriptor.mimeType
        if (descriptor.kind === 'image') {
          const sniffed = sniffImage(plaintext)
          if (sniffed) {
            fileName = safeMediaFilename('wechat-image', sniffed.ext, messageId)
            mimeType = sniffed.mime
          } else {
            mimeType = 'application/octet-stream'
          }
        }

        const localPath = join(
          tmpdir(),
          `craft-agent-messaging-${randomBytes(8).toString('hex')}${extname(fileName) || extensionForMime(mimeType)}`,
        )
        writeFileSync(localPath, plaintext)

        out.push({
          // Shared attachment taxonomy predates this adapter: images are
          // `photo`, arbitrary files are `document`.
          type: descriptor.kind === 'image' ? 'photo' : descriptor.kind === 'file' ? 'document' : 'voice',
          fileId: descriptor.url,
          fileName,
          mimeType,
          fileSize: plaintext.byteLength,
          localPath,
        })
      } catch (err) {
        this.log.error('[wechat] inbound media failed', {
          event: 'wechat_media_failed',
          kind: descriptor.kind,
          messageId,
          error: err instanceof Error ? err.message : String(err),
        })
      }
    }
    return out
  }

  // -- outbound -------------------------------------------------------

  private requireClient(): WeChatIlinkClient {
    if (!this.client) throw new Error('WeChat adapter not initialized')
    return this.client
  }

  /**
   * Send one item bubble and return the id we generated for it. iLink does not
   * echo a server-side message id back on `sendmessage`, so the client id is
   * the only stable handle — and it is what a reply-ordering bug would need.
   */
  private async sendItem(
    client: WeChatIlinkClient,
    chatId: string,
    itemType: number,
    itemBody: Record<string, unknown>,
  ): Promise<string> {
    const clientId = `craft_${Date.now()}_${randomBytes(2).toString('hex')}`
    const msg: Record<string, unknown> = {
      from_user_id: '',
      to_user_id: chatId,
      client_id: clientId,
      message_type: 2,
      message_state: 2,
      item_list: [{ type: itemType, ...itemBody }],
    }

    const contextToken = this.state.contextTokens[chatId]
    if (contextToken) msg.context_token = contextToken

    try {
      await this.withRetry(() => client.sendMessage(msg))
      return clientId
    } catch (err) {
      // A stale context token is recoverable: iLink still accepts token-less
      // sends, so the reply arrives (possibly as a fresh conversation) instead
      // of being lost. A dead *bot* token is not — surface it.
      if (contextToken && isStaleSessionError(err)) {
        delete msg.context_token
        delete this.state.contextTokens[chatId]
        this.persistState()
        await this.withRetry(() => client.sendMessage(msg))
        void this.handleSessionExpired('send')
        return clientId
      }
      throw err
    }
  }

  private async withRetry<T>(operation: () => Promise<T>): Promise<T> {
    let lastError: unknown
    for (let attempt = 0; attempt < SEND_ATTEMPTS; attempt += 1) {
      try {
        return await operation()
      } catch (err) {
        lastError = err
        // A business error (`ret != 0`) is deterministic — resending the same
        // payload cannot change the answer. Only transport failures are worth
        // another attempt, and retrying here would also hide the stale-token
        // fallback in `sendItem`.
        if (err instanceof IlinkApiError) throw err
        if (attempt < SEND_ATTEMPTS - 1) await sleep(1_000 * 2 ** attempt)
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError))
  }

  async sendText(channelId: string, text: string, _opts?: SendOptions): Promise<SentMessage> {
    const client = this.requireClient()
    const plain = stripMarkdown(text)
    const chunks = splitMessage(plain, TEXT_LIMIT)
    let lastId = ''

    for (const chunk of chunks) {
      lastId = await this.sendItem(client, channelId, ITEM_TEXT, { text_item: { text: chunk } })
    }

    return {
      platform: 'wechat',
      channelId,
      messageId: lastId || `wechat-${Date.now()}`,
    }
  }

  async sendFile(
    channelId: string,
    file: Buffer,
    filename: string,
    caption?: string,
    _opts?: SendOptions,
  ): Promise<SentMessage> {
    const client = this.requireClient()
    const sniffed = sniffImage(file)
    const isImage = sniffed !== null
    const contentType = sniffed?.mime ?? 'application/octet-stream'

    const messageId = await this.sendMedia(
      client,
      channelId,
      isImage ? 'image' : 'file',
      file,
      filename,
      contentType,
    )

    if (caption && caption.trim()) {
      await this.sendText(channelId, caption)
    }

    return { platform: 'wechat', channelId, messageId }
  }

  private async sendMedia(
    client: WeChatIlinkClient,
    chatId: string,
    kind: 'image' | 'file',
    content: Buffer,
    filename: string,
    contentType: string,
  ): Promise<string> {
    const key = newMediaKey()
    const ext = kind === 'image' ? (sniffImage(content)?.ext ?? '.jpg') : (extname(filename) || '.bin')
    const filekey = safeMediaFilename(kind === 'image' ? 'craft-image' : 'craft-file', ext)
    const plaintextMd5 = md5Hex(content)

    const ticket = await client.getUploadUrl({
      filekey,
      mediaType: kind === 'image' ? UPLOAD_IMAGE : UPLOAD_FILE,
      toUserId: chatId,
      rawsize: content.length,
      rawfilemd5: plaintextMd5,
      filesize: encryptedSize(content.length),
      aeskey: key.toString('hex'),
      noNeedThumb: true,
    })

    const uploadUrl =
      ticket.uploadFullUrl ??
      (ticket.uploadParam ? buildCdnUploadUrl(client.cdnBase, ticket.uploadParam, filekey) : null)
    if (!uploadUrl) throw new Error('iLink getuploadurl returned neither upload_full_url nor upload_param')

    const ciphertext = encryptAes128Ecb(content, key)
    const downloadParam = await client.uploadCiphertext(uploadUrl, ciphertext, contentType)

    const media: Record<string, unknown> = {
      aes_key: encodeOutboundMediaAesKey(key),
      encrypt_type: 1,
    }
    // The CDN's `x-encrypted-param` supersedes the ticket param; without it the
    // message is accepted and arrives as a broken attachment.
    const queryParam = downloadParam ?? ticket.uploadParam
    if (queryParam) media.encrypt_query_param = queryParam

    if (kind === 'image') {
      return this.sendItem(client, chatId, ITEM_IMAGE, {
        image_item: { media, mid_size: ciphertext.length },
      })
    }
    return this.sendItem(client, chatId, ITEM_FILE, {
      file_item: {
        media,
        file_name: filename,
        md5: plaintextMd5,
        len: String(content.length),
      },
    })
  }

  async editMessage(
    _channelId: string,
    _messageId: string,
    _text: string,
    _opts?: SendOptions,
  ): Promise<void> {
    throw new Error('WeChat cannot edit a sent message')
  }

  async sendButtons(
    _channelId: string,
    _text: string,
    _buttons: InlineButton[],
    _opts?: SendOptions,
  ): Promise<SentMessage> {
    throw new Error('WeChat does not support inline buttons')
  }

  async sendTyping(_channelId: string, _opts?: SendOptions): Promise<void> {
    // No typing indicator on the bot API; deliberately silent rather than an
    // error, because the renderer calls this on every run start.
  }

  // -- state ----------------------------------------------------------

  private persistState(): void {
    if (!this.stateDir) return
    try {
      saveWeChatState(this.stateDir, this.state)
    } catch (err) {
      this.log.warn('[wechat] failed to persist channel state', {
        event: 'wechat_state_save_failed',
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }
}
