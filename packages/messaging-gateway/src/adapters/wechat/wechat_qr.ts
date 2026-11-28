/**
 * QR binding sessions for the WeChat channel.
 *
 * A WeChat bot is bound by scanning a code from the phone — there is no token
 * to paste. iLink drives this as a small state machine:
 *
 *   wait ──▶ scaned ──▶ confirmed
 *     │          └─ scaned_but_redirect → keep polling, same code, other host
 *     └─ expired → fetch a fresh code (a few times, then give up)
 *
 * This module owns only that machine. It never persists credentials itself;
 * the registry writes them to the credential store on `confirmed` and then
 * starts the adapter.
 */

import { randomUUID } from 'node:crypto'
import type { MessagingLogger } from '../../types'
import {
  fetchWeChatQrCode,
  pollWeChatQrStatus,
  type WeChatCredentials,
  type WeChatQrStatusName,
} from './ilink'

const NOOP_LOGGER: MessagingLogger = {
  info: () => {},
  warn: () => {},
  error: () => {},
  child: () => NOOP_LOGGER,
}

/** A QR code is good for a few minutes; past that the phone rejects it. */
const QR_TTL_MS = 8 * 60 * 1000
/** How many times an expired code is silently replaced before we surface it. */
const MAX_EXPIRED_REFRESH = 3
/**
 * Consecutive failed status polls tolerated before the session is failed.
 * iLink's status call can time out on a slow network while the binding is
 * still in progress; one timeout must not kill a scan the user already did.
 */
const MAX_POLL_ERRORS = 5

export interface WeChatQrSession {
  sessionId: string
  status: WeChatQrStatusName
  /** Liteapp URL to render as the QR image. */
  qrPayload?: string
  error?: string
  /** Set once `status === 'confirmed'`. */
  credentials?: WeChatCredentials
  expiresAt: number
  refreshCount: number
}

interface InternalSession extends WeChatQrSession {
  /** Hex token fed back to `get_qrcode_status` (not the QR payload). */
  qrcode: string
  /** Host to poll against — may be replaced by `scaned_but_redirect`. */
  baseUrl: string
  /** Consecutive transport failures; reset on any successful poll. */
  pollErrors: number
}

function view(session: InternalSession): WeChatQrSession {
  return {
    sessionId: session.sessionId,
    status: session.status,
    ...(session.qrPayload ? { qrPayload: session.qrPayload } : {}),
    ...(session.error ? { error: session.error } : {}),
    ...(session.credentials ? { credentials: session.credentials } : {}),
    expiresAt: session.expiresAt,
    refreshCount: session.refreshCount,
  }
}

export class WeChatQrSessions {
  private readonly sessions = new Map<string, InternalSession>()
  private readonly log: MessagingLogger

  constructor(log: MessagingLogger = NOOP_LOGGER) {
    this.log = log.child({ component: 'wechat-qr' })
  }

  /** Drop finished/expired sessions so a long-lived app does not accumulate them. */
  private prune(now = Date.now()): void {
    for (const [id, session] of this.sessions) {
      const terminal = session.status === 'confirmed' || session.status === 'error'
      if (terminal && now - session.expiresAt > 0) this.sessions.delete(id)
      else if (now > session.expiresAt + QR_TTL_MS) this.sessions.delete(id)
    }
  }

  async start(): Promise<WeChatQrSession> {
    this.prune()
    const code = await fetchWeChatQrCode({ log: this.log })
    const session: InternalSession = {
      sessionId: randomUUID(),
      status: 'wait',
      qrPayload: code.payload,
      qrcode: code.qrcode,
      baseUrl: '',
      expiresAt: Date.now() + QR_TTL_MS,
      refreshCount: 0,
      pollErrors: 0,
    }
    this.sessions.set(session.sessionId, session)
    this.log.info('QR binding session started', {
      event: 'wechat_qr_started',
      sessionId: session.sessionId,
    })
    return view(session)
  }

  get(sessionId: string): WeChatQrSession | null {
    const session = this.sessions.get(sessionId)
    return session ? view(session) : null
  }

  cancel(sessionId: string): void {
    this.sessions.delete(sessionId)
  }

  /**
   * Poll one status step. Terminal sessions answer from memory, so a renderer
   * polling every couple of seconds cannot hammer iLink after confirmation.
   */
  async poll(sessionId: string): Promise<WeChatQrSession | null> {
    const session = this.sessions.get(sessionId)
    if (!session) return null

    if (session.status === 'confirmed' || session.status === 'error') return view(session)

    if (Date.now() > session.expiresAt) {
      session.status = 'error'
      session.error = '二维码已过期，请重新发起绑定'
      return view(session)
    }

    let status
    try {
      status = await pollWeChatQrStatus(session.qrcode, session.baseUrl || undefined)
      session.pollErrors = 0
    } catch (err) {
      session.pollErrors += 1
      this.log.warn('QR status poll failed', {
        event: 'wechat_qr_poll_failed',
        sessionId,
        attempt: session.pollErrors,
        error: err instanceof Error ? err.message : String(err),
      })
      if (session.pollErrors >= MAX_POLL_ERRORS) {
        session.status = 'error'
        session.error = '无法连接 iLink 查询扫码状态，请检查网络后重试'
      }
      return view(session)
    }

    if (status.redirectBaseUrl) {
      session.baseUrl = status.redirectBaseUrl
      this.log.info('QR status redirected to another host', {
        event: 'wechat_qr_redirect',
        sessionId,
        baseUrl: status.redirectBaseUrl,
      })
    }

    if (status.status === 'expired') {
      session.refreshCount += 1
      if (session.refreshCount > MAX_EXPIRED_REFRESH) {
        session.status = 'error'
        session.error = '二维码多次过期，请重新发起绑定'
        return view(session)
      }
      const code = await fetchWeChatQrCode({ log: this.log })
      session.qrcode = code.qrcode
      session.qrPayload = code.payload
      session.baseUrl = ''
      session.status = 'wait'
      session.expiresAt = Date.now() + QR_TTL_MS
      this.log.info('QR code refreshed after expiry', {
        event: 'wechat_qr_refreshed',
        sessionId,
        refreshCount: session.refreshCount,
      })
      return view(session)
    }

    if (status.status === 'confirmed') {
      session.status = 'confirmed'
      session.credentials = status.credentials
      this.log.info('QR binding confirmed', {
        event: 'wechat_qr_confirmed',
        sessionId,
        ilinkBotId: status.credentials?.ilinkBotId,
      })
      return view(session)
    }

    if (status.status === 'error') {
      session.status = 'error'
      session.error = status.error ?? `扫码流程结束：${status.raw}`
      return view(session)
    }

    session.status = status.status
    return view(session)
  }
}
