/**
 * QR binding state machine.
 *
 * The failure worth pinning: a phone-side expiry must transparently fetch a
 * new code (a few times), and a redirect during "scanned" must keep polling the
 * same code against the new host. Getting either wrong leaves the dialog stuck
 * at "等待扫码" with no error to show.
 */

import { afterEach, describe, expect, it } from 'bun:test'
import { WeChatQrSessions } from '../wechat_qr'

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
})

interface Call {
  url: string
}

function installFetch(handler: (url: string, count: number) => unknown): Call[] {
  const calls: Call[] = []
  let qrCount = 0
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0]) => {
    const url = String(input)
    calls.push({ url })
    if (url.includes('/ilink/bot/get_bot_qrcode')) {
      qrCount += 1
      return new Response(
        JSON.stringify({ ret: 0, qrcode: `code-${qrCount}`, qrcode_img_content: `https://lite/${qrCount}` }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      )
    }
    return new Response(JSON.stringify(handler(url, qrCount)), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })
  }) as typeof fetch
  return calls
}

describe('WeChatQrSessions', () => {
  it('walks wait → scaned → confirmed and yields credentials', async () => {
    let statusPoll = 0
    const calls = installFetch(() => {
      statusPoll += 1
      if (statusPoll === 1) return { status: 'wait' }
      if (statusPoll === 2) return { status: 'scaned' }
      return {
        status: 'confirmed',
        bot_token: 'bot-token-x',
        ilink_bot_id: 'bot-id-x',
        ilink_user_id: 'wxid-x',
        baseurl: 'https://ilinkai.weixin.qq.com/',
      }
    })

    const sessions = new WeChatQrSessions()
    const started = await sessions.start()
    expect(started.status).toBe('wait')
    expect(started.qrPayload).toBe('https://lite/1')

    const scanned = await sessions.poll(started.sessionId)
    expect(scanned?.status).toBe('wait')

    const afterScan = await sessions.poll(started.sessionId)
    expect(afterScan?.status).toBe('scaned')

    const confirmed = await sessions.poll(started.sessionId)
    expect(confirmed?.status).toBe('confirmed')
    expect(confirmed?.credentials).toMatchObject({
      botToken: 'bot-token-x',
      ilinkBotId: 'bot-id-x',
      ilinkUserId: 'wxid-x',
      // Trailing slash trimmed so callers can join paths directly.
      baseUrl: 'https://ilinkai.weixin.qq.com',
    })

    // Terminal state answers from memory: polling again must not hit iLink.
    const before = calls.length
    await sessions.poll(started.sessionId)
    expect(calls.length).toBe(before)
  })

  it('follows scaned_but_redirect onto the returned host', async () => {
    const calls = installFetch(() => ({
      status: 'scaned_but_redirect',
      redirect_host: 'ilinkai2.weixin.qq.com',
    }))

    const sessions = new WeChatQrSessions()
    const started = await sessions.start()
    const redirected = await sessions.poll(started.sessionId)
    expect(redirected?.status).toBe('scaned')

    const next = await sessions.poll(started.sessionId)
    expect(next?.status).toBe('scaned')
    expect(calls.at(-1)?.url.startsWith('https://ilinkai2.weixin.qq.com/')).toBe(true)
  })

  it('refreshes an expired code and counts the refresh', async () => {
    installFetch(() => ({ status: 'expired' }))
    const sessions = new WeChatQrSessions()
    const started = await sessions.start()

    const refreshed = await sessions.poll(started.sessionId)
    expect(refreshed?.status).toBe('wait')
    expect(refreshed?.refreshCount).toBe(1)
    expect(refreshed?.qrPayload).toBe('https://lite/2')
  })

  it('gives up after repeated expiries instead of looping forever', async () => {
    installFetch(() => ({ status: 'expired' }))
    const sessions = new WeChatQrSessions()
    const started = await sessions.start()

    let session = await sessions.poll(started.sessionId)
    for (let i = 0; i < 4; i += 1) {
      session = await sessions.poll(started.sessionId)
    }
    expect(session?.status).toBe('error')
    expect(session?.error).toContain('过期')
  })

  it('reports a cancelled scan as an error the dialog can show', async () => {
    installFetch(() => ({ status: 'canceled' }))
    const sessions = new WeChatQrSessions()
    const started = await sessions.start()
    const result = await sessions.poll(started.sessionId)
    expect(result?.status).toBe('error')
    expect(result?.error).toContain('canceled')
  })

  it('survives a timed-out status poll instead of failing the binding', async () => {
    let polls = 0
    globalThis.fetch = (async (input: Parameters<typeof fetch>[0]) => {
      const url = String(input)
      if (url.includes('/ilink/bot/get_bot_qrcode')) {
        return new Response(JSON.stringify({ ret: 0, qrcode: 'code-1', qrcode_img_content: 'https://lite/1' }), {
          status: 200,
        })
      }
      polls += 1
      // First status poll times out (fetch rejects), second answers normally.
      if (polls === 1) throw new Error('The operation was aborted due to timeout')
      return new Response(JSON.stringify({ status: 'wait' }), { status: 200 })
    }) as typeof fetch

    const sessions = new WeChatQrSessions()
    const started = await sessions.start()

    const afterTimeout = await sessions.poll(started.sessionId)
    expect(afterTimeout?.status).toBe('wait')
    expect(afterTimeout?.error).toBeUndefined()

    const recovered = await sessions.poll(started.sessionId)
    expect(recovered?.status).toBe('wait')
  })

  it('retries the QR fetch when iLink answers without the scannable payload', async () => {
    let qrCalls = 0
    globalThis.fetch = (async (input: Parameters<typeof fetch>[0]) => {
      const url = String(input)
      if (url.includes('/ilink/bot/get_bot_qrcode')) {
        qrCalls += 1
        // First answer is the half-answer iLink is known to produce.
        if (qrCalls === 1) {
          return new Response(JSON.stringify({ ret: 0, qrcode: 'code-only' }), { status: 200 })
        }
        return new Response(
          JSON.stringify({ ret: 0, qrcode: 'code-ok', qrcode_img_content: 'https://lite/ok' }),
          { status: 200 },
        )
      }
      throw new Error(`unexpected fetch: ${url}`)
    }) as typeof fetch

    const sessions = new WeChatQrSessions()
    const started = await sessions.start()
    expect(started.qrPayload).toBe('https://lite/ok')
    expect(qrCalls).toBe(2)
  })
})
