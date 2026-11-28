/**
 * WeChat iLink bot transport — plain HTTPS, no SDK.
 *
 * iLink is the bot platform behind a personal WeChat account: the bot is
 * bound by scanning a QR code from the phone, and messages then arrive over a
 * long poll. Nothing here needs a public callback URL, which is why this
 * channel fits the desktop app the same way Telegram's polling does.
 *
 * Wire shape (all JSON, all `POST` unless noted):
 *
 *   GET  /ilink/bot/get_bot_qrcode?bot_type=3      → { qrcode, qrcode_img_content }
 *   GET  /ilink/bot/get_qrcode_status?qrcode=…     → { status, bot_token?, ilink_bot_id? }
 *   POST /ilink/bot/getupdates                     → { msgs, get_updates_buf, longpolling_timeout_ms }
 *   POST /ilink/bot/sendmessage                    → { ret: 0 }
 *   POST /ilink/bot/getuploadurl                   → { upload_full_url?, upload_param? }
 *
 * Errors are reported in the body as `ret` / `errcode` with HTTP 200, so every
 * call goes through `assertOk()` rather than relying on the status code.
 */

import type { MessagingLogger } from '../../types'

export const DEFAULT_WECHAT_BASE_URL = 'https://ilinkai.weixin.qq.com'
export const DEFAULT_WECHAT_CDN_BASE_URL = 'https://novac2c.cdn.weixin.qq.com/c2c'
/**
 * Client profile advertised to iLink. `2.2.0` maps to
 * `iLink-App-ClientVersion: 131584`, the profile the reference
 * implementation was validated against. Keep both in one place — the integer
 * is derived from this string, not hard-coded alongside it.
 */
export const DEFAULT_WECHAT_CHANNEL_VERSION = '2.2.0'
export const DEFAULT_WECHAT_ILINK_APP_ID = 'bot'
/** iLink `bot_type` for the personal-account bot (`3`). */
export const DEFAULT_WECHAT_QR_BOT_TYPE = 3

const DEFAULT_LONGPOLL_TIMEOUT_SEC = 35
const API_TIMEOUT_MS = 15_000
const CDN_TIMEOUT_MS = 30_000
/**
 * The status endpoint may hold the request while the phone is being scanned,
 * so this has to be generous — a short timeout reads as "binding failed".
 */
const QR_TIMEOUT_MS = 35_000

const NOOP_LOGGER: MessagingLogger = {
  info: () => {},
  warn: () => {},
  error: () => {},
  child: () => NOOP_LOGGER,
}

/**
 * Credentials for one bound WeChat bot.
 *
 * `botToken` is the only required field; everything else is captured at bind
 * time (or left to the defaults) and exists so a future iLink revision can be
 * absorbed by editing config instead of shipping code.
 */
export interface WeChatCredentials {
  botToken: string
  /** iLink bot id — display identity, also the QR re-bind target. */
  ilinkBotId?: string
  /** The WeChat account the bot is bound to (iLink user id). */
  ilinkUserId?: string
  /**
   * Base URL learned from the QR confirmation. iLink may answer a status poll
   * with `redirect_host`; the confirmed `baseurl` is the authority for that
   * bot, so it travels with the credentials instead of being re-derived.
   */
  baseUrl?: string
  cdnBaseUrl?: string
  channelVersion?: string
  /** Optional `SKRouteTag` header (iLink routing experiments). */
  routeTag?: string
}

export class IlinkApiError extends Error {
  constructor(
    readonly operation: string,
    readonly ret: number,
    readonly errcode: number | undefined,
    detail: string,
  ) {
    super(`WeChat ${operation} failed: ret=${ret}${errcode !== undefined ? ` errcode=${errcode}` : ''} ${detail}`.trim())
    this.name = 'IlinkApiError'
  }
}

export interface IlinkEnvelope {
  ret?: number
  errcode?: number
  errmsg?: string
  msg?: string
}

/**
 * True when iLink reports the bot session as dead.
 *
 * `-14` is the documented "token invalidated" code (a newer QR binding on the
 * same WeChat account replaces this one). `-2` with the literal message
 * "unknown error" is the same condition arriving through a different path —
 * the reference implementation hits both, so treating only `-14` as expiry
 * leaves the channel hot-looping against a dead session.
 */
export function isSessionExpired(data: IlinkEnvelope | null | undefined): boolean {
  if (!data) return false
  if (data.ret === -14 || data.errcode === -14) return true
  if (data.ret === -2 || data.errcode === -2) {
    return String(data.errmsg ?? data.msg ?? '').toLowerCase() === 'unknown error'
  }
  return false
}

function describeEnvelope(data: IlinkEnvelope): string {
  return data.errmsg ?? data.msg ?? 'unknown error'
}

function assertOk(data: IlinkEnvelope, operation: string): void {
  const ret = data.ret
  if (ret === 0 || ret === undefined) return
  throw new IlinkApiError(operation, ret, data.errcode, describeEnvelope(data))
}

/**
 * `"2.2.0" → 131584`. iLink reads the client profile as a packed
 * major/minor/patch integer; a malformed config value degrades to zero rather
 * than throwing, so a typo cannot take the channel down.
 */
export function clientVersionNumber(version: string): number {
  const parts = version.split('.').map((part) => {
    const value = Number.parseInt(part.trim(), 10)
    return Number.isFinite(value) ? Math.max(0, Math.min(value, 0xff)) : 0
  })
  const [major = 0, minor = 0, patch = 0] = parts
  return (major << 16) | (minor << 8) | patch
}

/**
 * Per-request client instance id. iLink expects the header on every call; the
 * value only has to be a base64-encoded uint32.
 */
function wechatUin(): string {
  return Buffer.from(String(Math.floor(Math.random() * 0xffffffff)), 'utf-8').toString('base64')
}

export function parseWeChatCredentials(token: string | undefined): WeChatCredentials {
  if (!token) throw new Error('WeChat credentials are missing — bind the bot with a QR scan first')
  let parsed: unknown
  try {
    parsed = JSON.parse(token)
  } catch {
    throw new Error('WeChat credentials are not valid JSON')
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('WeChat credentials must be a JSON object')
  }

  const raw = parsed as Record<string, unknown>
  // Accept both the camelCase shape this app writes and the snake_case shape
  // the iLink status endpoint returns, so credentials can be pasted by hand.
  const pick = (camel: string, snake: string): string | undefined => {
    const value = raw[camel] ?? raw[snake]
    return typeof value === 'string' && value.trim() ? value.trim() : undefined
  }

  const botToken = pick('botToken', 'bot_token')
  if (!botToken) throw new Error('WeChat credentials are missing `botToken`')

  return {
    botToken,
    ilinkBotId: pick('ilinkBotId', 'ilink_bot_id'),
    ilinkUserId: pick('ilinkUserId', 'ilink_user_id'),
    baseUrl: pick('baseUrl', 'baseurl'),
    cdnBaseUrl: pick('cdnBaseUrl', 'cdn_base_url'),
    channelVersion: pick('channelVersion', 'channel_version'),
    routeTag: pick('routeTag', 'route_tag'),
  }
}

export interface GetUpdatesResult {
  messages: Record<string, unknown>[]
  cursor: string
  /** Server-advised long-poll window, ms. */
  longpollMs?: number
  sessionExpired: boolean
  ret: number
  errcode?: number
  errmsg?: string
}

export interface UploadRequest {
  filekey: string
  /** 1 = image, 3 = file (see `UploadMediaType` in the wire protocol). */
  mediaType: number
  toUserId: string
  rawsize: number
  rawfilemd5: string
  filesize: number
  /** 32-char hex of the AES-128 key. */
  aeskey: string
  noNeedThumb?: boolean
}

export interface UploadTicket {
  uploadFullUrl?: string
  uploadParam?: string
}

export interface WeChatQrCode {
  /** Hex token handed back to `get_qrcode_status`. */
  qrcode: string
  /**
   * Scannable payload (`qrcode_img_content`) — a liteapp URL. A QR rendered
   * from the hex token instead is unscannable and fails on the phone with a
   * network error, so this field is required, not best-effort.
   */
  payload: string
}

export type WeChatQrStatusName = 'wait' | 'scaned' | 'expired' | 'confirmed' | 'error'

export interface WeChatQrStatus {
  status: WeChatQrStatusName
  /** Raw status string from iLink, including ones we do not model. */
  raw: string
  /** Present for `scaned_but_redirect`: poll the same code against this host. */
  redirectBaseUrl?: string
  /** Present once `confirmed`. */
  credentials?: WeChatCredentials
  error?: string
}

export class WeChatIlinkClient {
  private readonly baseUrl: string
  private readonly cdnBaseUrl: string
  private readonly channelVersion: string
  private readonly ilinkAppId = DEFAULT_WECHAT_ILINK_APP_ID
  private readonly log: MessagingLogger

  constructor(
    private readonly credentials: WeChatCredentials,
    log: MessagingLogger = NOOP_LOGGER,
  ) {
    this.baseUrl = (credentials.baseUrl ?? DEFAULT_WECHAT_BASE_URL).replace(/\/+$/, '')
    this.cdnBaseUrl = (credentials.cdnBaseUrl ?? DEFAULT_WECHAT_CDN_BASE_URL).replace(/\/+$/, '')
    this.channelVersion = credentials.channelVersion ?? DEFAULT_WECHAT_CHANNEL_VERSION
    this.log = log
  }

  get resolvedBaseUrl(): string {
    return this.baseUrl
  }

  private commonHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'iLink-App-Id': this.ilinkAppId,
      'iLink-App-ClientVersion': String(clientVersionNumber(this.channelVersion)),
      'X-WECHAT-UIN': wechatUin(),
    }
    if (this.credentials.routeTag) headers['SKRouteTag'] = this.credentials.routeTag
    return headers
  }

  private authHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${this.credentials.botToken}`,
      AuthorizationType: 'ilink_bot_token',
      ...this.commonHeaders(),
    }
  }

  private baseInfo(): Record<string, string> {
    return { channel_version: this.channelVersion }
  }

  private async requestJson(
    path: string,
    payload: Record<string, unknown>,
    timeoutMs: number,
    operation: string,
    externalSignal?: AbortSignal,
  ): Promise<IlinkEnvelope & Record<string, unknown>> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: this.authHeaders(),
      body: JSON.stringify(payload),
      signal: externalSignal
        ? AbortSignal.any([AbortSignal.timeout(timeoutMs), externalSignal])
        : AbortSignal.timeout(timeoutMs),
    })
    if (!res.ok) {
      throw new Error(`WeChat ${operation} failed: HTTP ${res.status} ${res.statusText}`)
    }
    const data = (await res.json()) as unknown
    if (!data || typeof data !== 'object') {
      throw new Error(`WeChat ${operation} returned a non-object response`)
    }
    return data as IlinkEnvelope & Record<string, unknown>
  }

  /**
   * One long-poll round. The HTTP timeout deliberately exceeds the server's
   * own hold window: a poll that times out first is indistinguishable from a
   * network failure and would retry into a loop.
   */
  async getUpdates(
    cursor: string,
    timeoutSec = DEFAULT_LONGPOLL_TIMEOUT_SEC,
    signal?: AbortSignal,
  ): Promise<GetUpdatesResult> {
    const deadlineMs = Math.max(timeoutSec * 1000 + 5_000, 10_000)
    const data = (await this.requestJson(
      '/ilink/bot/getupdates',
      { get_updates_buf: cursor, base_info: this.baseInfo() },
      deadlineMs,
      'getupdates',
      signal,
    )) as IlinkEnvelope & {
      msgs?: unknown
      get_updates_buf?: unknown
      longpolling_timeout_ms?: unknown
    }

    const expired = isSessionExpired(data)
    const rawMessages = Array.isArray(data.msgs) ? data.msgs : []
    const messages = rawMessages.filter(
      (item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object',
    )

    const nextCursor = typeof data.get_updates_buf === 'string' ? data.get_updates_buf : cursor
    const longpollMs =
      typeof data.longpolling_timeout_ms === 'number' && data.longpolling_timeout_ms > 0
        ? data.longpolling_timeout_ms
        : undefined

    return {
      messages,
      cursor: nextCursor,
      ...(longpollMs !== undefined ? { longpollMs } : {}),
      sessionExpired: expired,
      ret: typeof data.ret === 'number' ? data.ret : 0,
      ...(typeof data.errcode === 'number' ? { errcode: data.errcode } : {}),
      ...(typeof data.errmsg === 'string' ? { errmsg: data.errmsg } : {}),
    }
  }

  /** Send one already-built `msg` object. Caller owns `item_list`. */
  async sendMessage(msg: Record<string, unknown>): Promise<void> {
    const data = await this.requestJson(
      '/ilink/bot/sendmessage',
      { msg, base_info: this.baseInfo() },
      API_TIMEOUT_MS,
      'sendmessage',
    )
    assertOk(data, 'sendmessage')
  }

  async getUploadUrl(request: UploadRequest): Promise<UploadTicket> {
    const payload: Record<string, unknown> = {
      filekey: request.filekey,
      media_type: request.mediaType,
      to_user_id: request.toUserId,
      rawsize: request.rawsize,
      rawfilemd5: request.rawfilemd5,
      filesize: request.filesize,
      aeskey: request.aeskey,
    }
    if (request.noNeedThumb) payload.no_need_thumb = true

    const data = (await this.requestJson(
      '/ilink/bot/getuploadurl',
      { ...payload, base_info: this.baseInfo() },
      API_TIMEOUT_MS,
      'getuploadurl',
    )) as IlinkEnvelope & { upload_full_url?: unknown; upload_param?: unknown }

    assertOk(data, 'getuploadurl')
    const ticket: UploadTicket = {}
    if (typeof data.upload_full_url === 'string' && data.upload_full_url.trim()) {
      ticket.uploadFullUrl = data.upload_full_url.trim()
    }
    if (typeof data.upload_param === 'string' && data.upload_param.trim()) {
      ticket.uploadParam = data.upload_param.trim()
    }
    return ticket
  }

  /**
   * PUT the ciphertext at `url`. iLink answers with `x-encrypted-param`, which
   * must replace `upload_param` in the outgoing media descriptor — losing it
   * makes the upload succeed and the message arrive as a broken attachment.
   */
  async uploadCiphertext(url: string, body: Buffer, contentType: string): Promise<string | null> {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      // `Buffer` is not a valid `BodyInit` under the shared lib config; a
      // Uint8Array view of the same bytes is, and copies nothing meaningful.
      body: new Uint8Array(body),
      signal: AbortSignal.timeout(CDN_TIMEOUT_MS),
    })
    if (!res.ok) {
      throw new Error(`WeChat CDN upload failed: HTTP ${res.status} ${res.statusText}`)
    }
    return res.headers.get('x-encrypted-param')
  }

  async downloadMedia(url: string): Promise<Buffer> {
    const res = await fetch(url, { signal: AbortSignal.timeout(CDN_TIMEOUT_MS) })
    if (!res.ok) {
      throw new Error(`WeChat CDN download failed: HTTP ${res.status} ${res.statusText}`)
    }
    return Buffer.from(await res.arrayBuffer())
  }

  get cdnBase(): string {
    return this.cdnBaseUrl
  }
}

// ---------------------------------------------------------------------------
// QR binding (no bot token yet — these calls are unauthenticated)
// ---------------------------------------------------------------------------

function qrHeaders(): Record<string, string> {
  return {
    'iLink-App-Id': DEFAULT_WECHAT_ILINK_APP_ID,
    'iLink-App-ClientVersion': String(clientVersionNumber(DEFAULT_WECHAT_CHANNEL_VERSION)),
  }
}

/**
 * Fetch a fresh QR code. iLink frequently fails or half-answers the first
 * request (object without `qrcode_img_content`), so transient failures are
 * retried; a response missing either field is treated as a failure rather than
 * rendered as a fallback QR.
 */
export async function fetchWeChatQrCode(opts?: {
  botType?: number
  baseUrl?: string
  attempts?: number
  log?: MessagingLogger
}): Promise<WeChatQrCode> {
  const baseUrl = (opts?.baseUrl ?? DEFAULT_WECHAT_BASE_URL).replace(/\/+$/, '')
  const botType = opts?.botType ?? DEFAULT_WECHAT_QR_BOT_TYPE
  const attempts = Math.max(1, opts?.attempts ?? 4)
  const log = opts?.log ?? NOOP_LOGGER

  let lastError: Error | null = null
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const url = `${baseUrl}/ilink/bot/get_bot_qrcode?bot_type=${botType}`
      const res = await fetch(url, { headers: qrHeaders(), signal: AbortSignal.timeout(QR_TIMEOUT_MS) })
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`)
      const data = (await res.json()) as IlinkEnvelope & { qrcode?: unknown; qrcode_img_content?: unknown }
      if (typeof data.ret === 'number' && data.ret !== 0) {
        throw new Error(`ret=${data.ret} ${describeEnvelope(data)}`)
      }
      const qrcode = typeof data.qrcode === 'string' ? data.qrcode.trim() : ''
      const payload = typeof data.qrcode_img_content === 'string' ? data.qrcode_img_content.trim() : ''
      if (!qrcode) throw new Error('response did not include `qrcode`')
      if (!payload) throw new Error('response did not include `qrcode_img_content`')
      return { qrcode, payload }
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err))
      log.warn('[wechat] QR fetch attempt failed', {
        event: 'wechat_qr_fetch_failed',
        attempt: attempt + 1,
        attempts,
        error: lastError.message,
      })
      if (attempt < attempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, 1_500 * (attempt + 1)))
      }
    }
  }
  throw lastError ?? new Error('iLink QR fetch failed')
}

/**
 * One QR status poll. `scaned_but_redirect` means the phone was scanned by a
 * shard that wants the poll to continue elsewhere — the caller must keep the
 * same code but switch hosts, otherwise the binding hangs at "scanned".
 */
export async function pollWeChatQrStatus(qrcode: string, baseUrl?: string): Promise<WeChatQrStatus> {
  const base = (baseUrl ?? DEFAULT_WECHAT_BASE_URL).replace(/\/+$/, '')
  const res = await fetch(`${base}/ilink/bot/get_qrcode_status?qrcode=${encodeURIComponent(qrcode)}`, {
    headers: qrHeaders(),
    signal: AbortSignal.timeout(QR_TIMEOUT_MS),
  })
  if (!res.ok) {
    throw new Error(`iLink get_qrcode_status failed: HTTP ${res.status} ${res.statusText}`)
  }
  const data = (await res.json()) as IlinkEnvelope & Record<string, unknown>
  const raw = String(data.status ?? 'wait').trim().toLowerCase()

  if (raw === 'scaned_but_redirect') {
    const host = typeof data.redirect_host === 'string' ? data.redirect_host.trim() : ''
    return {
      status: 'scaned',
      raw,
      ...(host ? { redirectBaseUrl: `https://${host.replace(/^https?:\/\//, '')}` } : {}),
    }
  }

  if (raw === 'expired') return { status: 'expired', raw }

  if (raw === 'confirmed') {
    const botToken = typeof data.bot_token === 'string' ? data.bot_token.trim() : ''
    if (!botToken) {
      return { status: 'error', raw, error: '扫码已确认，但微信未返回 bot_token' }
    }
    return {
      status: 'confirmed',
      raw,
      credentials: {
        botToken,
        ...(typeof data.ilink_bot_id === 'string' && data.ilink_bot_id.trim()
          ? { ilinkBotId: data.ilink_bot_id.trim() }
          : {}),
        ...(typeof data.ilink_user_id === 'string' && data.ilink_user_id.trim()
          ? { ilinkUserId: data.ilink_user_id.trim() }
          : {}),
        ...(typeof data.baseurl === 'string' && data.baseurl.trim()
          ? { baseUrl: data.baseurl.trim().replace(/\/+$/, '') }
          : {}),
      },
    }
  }

  if (raw === 'scaned' || raw === 'wait') return { status: raw, raw }

  if (['canceled', 'cancelled', 'invalid', 'failed', 'error'].includes(raw)) {
    return { status: 'error', raw, error: `扫码流程结束：${raw}` }
  }

  // Unmodelled status (e.g. a future state) — keep polling.
  return { status: 'wait', raw }
}
