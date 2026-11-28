/**
 * WeChat inbound scheduling — the two properties that decide how the channel
 * *feels*:
 *
 *   1. Polling never waits for a turn. A reply takes tens of seconds; if the
 *      poll loop awaited it, every later message would sit on iLink's side
 *      until the previous answer finished (observed as ~50s gaps between two
 *      forwarded files).
 *   2. Sibling attachments merge. WeChat has no album id, so forwarding three
 *      files arrives as three messages; without a window each becomes its own
 *      turn — three replies for one intent.
 *
 * Text-only messages stay instant, and a text message closes an open batch.
 */

import { afterEach, describe, expect, it } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { IncomingMessage } from '../../../types'
import { WeChatAdapter } from '../index'
import { encryptAes128Ecb } from '../media'

const KEY_HEX = '00112233445566778899aabbccddeeff'
const KEY = Buffer.from(KEY_HEX, 'hex')
const PNG_HEAD = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('body'),
])

const originalFetch = globalThis.fetch
const cleanups: Array<() => void> = []

afterEach(() => {
  globalThis.fetch = originalFetch
  for (const cleanup of cleanups.splice(0)) cleanup()
})

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

function pendingUntilAbort(init: RequestInit | undefined): Promise<Response> {
  return new Promise<Response>((_resolve, reject) => {
    const signal = init?.signal
    if (!signal) return
    const fail = () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
    if (signal.aborted) return fail()
    signal.addEventListener('abort', fail)
  })
}

interface Harness {
  updates: number
  adapter: WeChatAdapter
  received: IncomingMessage[]
  stateDir: string
}

function harness(handler: (msg: IncomingMessage) => Promise<void>, batchWindowMs = 40): Harness {
  const stateDir = mkdtempSync(join(tmpdir(), 'wechat-batch-'))
  cleanups.push(() => rmSync(stateDir, { recursive: true, force: true }))
  const h: Harness = { updates: 0, adapter: new WeChatAdapter(), received: [], stateDir }
  h.adapter.onMessage(async (msg) => {
    h.received.push(msg)
    await handler(msg)
  })
  return h
}

function textMessage(id: string, text: string): Record<string, unknown> {
  return {
    message_type: 1,
    from_user_id: 'u1',
    message_id: id,
    context_token: `ctx-${id}`,
    item_list: [{ type: 1, text_item: { text } }],
  }
}

function fileMessage(id: string, name: string): Record<string, unknown> {
  const ciphertext = encryptAes128Ecb(PNG_HEAD, KEY)
  return {
    message_type: 1,
    from_user_id: 'u1',
    message_id: id,
    context_token: `ctx-${id}`,
    item_list: [
      {
        type: 4,
        file_item: {
          file_name: name,
          media: { full_url: `https://cdn.example/${id}`, aes_key: Buffer.from(KEY_HEX).toString('base64') },
        },
      },
    ],
    __ciphertext: ciphertext,
  }
}

/** Serve one getupdates page, then hang (like a real long poll). */
function serveOnce(messages: Record<string, unknown>[], cursor: string, h: Harness): void {
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    const url = String(input)
    if (url.includes('/ilink/bot/getupdates')) {
      h.updates += 1
      if (h.updates === 1) return json({ ret: 0, msgs: messages, get_updates_buf: cursor })
      return pendingUntilAbort(init)
    }
    if (url.includes('cdn.example/')) {
      const id = url.split('/').pop() ?? ''
      const source = messages.find((m) => m.message_id === id)
      const body = (source?.__ciphertext as Buffer | undefined) ?? PNG_HEAD
      return new Response(body, { status: 200 })
    }
    if (url.includes('/ilink/bot/sendmessage')) return json({ ret: 0 })
    throw new Error(`unexpected fetch: ${url}`)
  }) as typeof fetch
}

async function until(predicate: () => boolean, timeoutMs = 3_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error('timed out waiting for condition')
}

const credentials = JSON.stringify({ botToken: 'token', ilinkBotId: 'bot' })

describe('WeChatAdapter: attachment batching', () => {
  it('merges two files sent back to back into one turn', async () => {
    const h = harness(async () => {})
    serveOnce([fileMessage('f1', 'a.html'), fileMessage('f2', 'b.zip')], 'cur-1', h)

    await h.adapter.initialize({ token: credentials, stateDir: h.stateDir, batchWindowMs: 40 })
    try {
      await until(() => h.received.length > 0)
      // Give the window a chance to (wrongly) fire a second dispatch.
      await new Promise((resolve) => setTimeout(resolve, 60))
      expect(h.received).toHaveLength(1)
      expect(h.received[0]?.attachments).toHaveLength(2)
      expect(h.received[0]?.attachments?.map((a) => a.fileName)).toEqual(['a.html', 'b.zip'])
    } finally {
      await h.adapter.destroy()
    }
  })

  it('lets a following text close the batch immediately', async () => {
    const h = harness(async () => {})
    serveOnce([fileMessage('f1', 'a.html'), textMessage('t1', '帮我总结一下')], 'cur-1', h)

    await h.adapter.initialize({ token: credentials, stateDir: h.stateDir, batchWindowMs: 5_000 })
    try {
      // The text arrives inside a 5s window; the batch must not wait it out.
      await until(() => h.received.length > 0, 1_000)
      expect(h.received).toHaveLength(1)
      expect(h.received[0]?.text).toBe('帮我总结一下')
      expect(h.received[0]?.attachments).toHaveLength(1)
    } finally {
      await h.adapter.destroy()
    }
  })

  it('does not delay text-only messages', async () => {
    const h = harness(async () => {})
    serveOnce([textMessage('t1', '第一句'), textMessage('t2', '第二句')], 'cur-1', h)

    await h.adapter.initialize({ token: credentials, stateDir: h.stateDir, batchWindowMs: 5_000 })
    try {
      await until(() => h.received.length === 2, 1_000)
      expect(h.received.map((m) => m.text)).toEqual(['第一句', '第二句'])
    } finally {
      await h.adapter.destroy()
    }
  })

  it('flushes an open batch on destroy instead of dropping it', async () => {
    const h = harness(async () => {})
    serveOnce([fileMessage('f1', 'a.html')], 'cur-1', h)

    await h.adapter.initialize({ token: credentials, stateDir: h.stateDir, batchWindowMs: 5_000 })
    await until(() => h.updates >= 1)
    // Let the media pipeline (download → decrypt → temp file) settle so the
    // message is actually inside a batch when destroy runs.
    await new Promise((resolve) => setTimeout(resolve, 150))
    await h.adapter.destroy()
    await until(() => h.received.length === 1, 1_000)
    expect(h.received[0]?.attachments).toHaveLength(1)
  })
})

describe('WeChatAdapter: polling is not blocked by a turn', () => {
  it('keeps polling and persists the cursor while a reply is still generating', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'wechat-nonblock-'))
    cleanups.push(() => rmSync(stateDir, { recursive: true, force: true }))
    let updates = 0

    globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
      const url = String(input)
      if (url.includes('/ilink/bot/getupdates')) {
        updates += 1
        if (updates === 1) return json({ ret: 0, msgs: [textMessage('t1', '慢任务')], get_updates_buf: 'cur-1' })
        if (updates === 2) return json({ ret: 0, msgs: [], get_updates_buf: 'cur-2' })
        return pendingUntilAbort(init)
      }
      throw new Error(`unexpected fetch: ${url}`)
    }) as typeof fetch

    const adapter = new WeChatAdapter()
    let started = 0
    adapter.onMessage(() => {
      started += 1
      // A turn that never finishes — the old implementation wedged here.
      return new Promise<void>(() => {})
    })

    await adapter.initialize({ token: credentials, stateDir })
    try {
      await until(() => updates >= 2)
      const state = JSON.parse(readFileSync(join(stateDir, 'wechat-state.json'), 'utf-8')) as { cursor: string }
      expect(state.cursor).toBe('cur-2')
      expect(started).toBe(1)
    } finally {
      await adapter.destroy()
    }
  })
})
