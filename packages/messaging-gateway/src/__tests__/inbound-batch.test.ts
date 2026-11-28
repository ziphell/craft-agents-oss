/**
 * InboundBatcher — the burst a person sent, delivered as the one turn they meant.
 *
 * The windows are shortened here (tens of milliseconds) so the tests run fast; what is asserted is
 * the shape of the merge and which timer decides the flush, not the production numbers.
 */

import { describe, expect, it } from 'bun:test'
import { DEFAULT_BURST_WINDOWS, InboundBatcher, burstWindowsFor, type BurstWindows } from '../inbound-batch'
import type { IncomingMessage, IncomingAttachment, PlatformType } from '../types'

const FAST: BurstWindows = { windowMs: 20, fileOnlyWindowMs: 120, maxHoldMs: 400 }

function msg(overrides: Partial<IncomingMessage> = {}): IncomingMessage {
  return {
    platform: 'wechat',
    channelId: 'peer-1',
    messageId: 'm1',
    senderId: 'wxid-1',
    text: '',
    timestamp: 1_700_000_000_000,
    raw: { id: 'm1' },
    ...overrides,
  }
}

function photo(fileId: string): IncomingAttachment {
  return { type: 'photo', fileId, fileName: `${fileId}.jpg`, localPath: `/tmp/${fileId}.jpg` }
}

function makeBatcher(options: { windows?: BurstWindows | null; platform?: PlatformType } = {}) {
  const delivered: IncomingMessage[] = []
  const batcher = new InboundBatcher({
    windowsFor: () =>
      options.windows === undefined ? FAST : options.windows,
    now: () => Date.now(),
  })
  const deliver = async (message: IncomingMessage) => {
    delivered.push(message)
  }
  return { batcher, delivered, deliver }
}

const settle = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('InboundBatcher: what a burst becomes', () => {
  it('merges files sent back to back into one message with every attachment', async () => {
    const { batcher, delivered, deliver } = makeBatcher()

    await batcher.push(msg({ messageId: 'm1', attachments: [photo('a')] }), deliver)
    await batcher.push(msg({ messageId: 'm2', attachments: [photo('b')] }), deliver)
    await batcher.push(msg({ messageId: 'm3', attachments: [photo('c')] }), deliver)
    expect(delivered).toHaveLength(0)

    // Files with no words yet: the long window, because the instruction is typed after the file.
    await settle(200)
    expect(delivered).toHaveLength(1)
    expect(delivered[0]!.attachments?.map((a) => a.fileId)).toEqual(['a', 'b', 'c'])
    // The newest event's id is the one a reply has to answer to.
    expect(delivered[0]!.messageId).toBe('m3')
  })

  it('folds the instruction typed after the files into the same turn', async () => {
    const { batcher, delivered, deliver } = makeBatcher()

    await batcher.push(msg({ messageId: 'm1', attachments: [photo('a')] }), deliver)
    await batcher.push(msg({ messageId: 'm2', attachments: [photo('b')] }), deliver)
    await batcher.push(msg({ messageId: 'm3', text: '看下这几张' }), deliver)

    await settle(60)
    expect(delivered).toHaveLength(1)
    expect(delivered[0]!.text).toBe('看下这几张')
    expect(delivered[0]!.attachments).toHaveLength(2)
  })

  it('folds files sent after the instruction into it, in the order the person sent them', async () => {
    const { batcher, delivered, deliver } = makeBatcher()

    await batcher.push(msg({ messageId: 'm1', text: '看下这几张' }), deliver)
    await batcher.push(msg({ messageId: 'm2', attachments: [photo('a')] }), deliver)
    await batcher.push(msg({ messageId: 'm3', text: '第二句' }), deliver)

    await settle(60)
    expect(delivered).toHaveLength(1)
    expect(delivered[0]!.text).toBe('看下这几张\n第二句')
    expect(delivered[0]!.attachments).toHaveLength(1)
  })

  it('keeps the first event identity the reply routes with when later events carry none', async () => {
    const { batcher, delivered, deliver } = makeBatcher()

    await batcher.push(msg({ messageId: 'm1', text: 'first', senderName: 'Ryan' }), deliver)
    await batcher.push(msg({ messageId: '', text: 'second', senderName: undefined }), deliver)

    await settle(60)
    expect(delivered[0]!.messageId).toBe('m1')
    expect(delivered[0]!.senderName).toBe('Ryan')
  })

  it('caps the attachments one burst can carry', async () => {
    const { batcher, delivered, deliver } = makeBatcher()

    for (let i = 0; i < 30; i += 1) {
      await batcher.push(msg({ messageId: `m${i}`, attachments: [photo(`p${i}`)] }), deliver)
    }

    await settle(160)
    expect(delivered).toHaveLength(1)
    expect(delivered[0]!.attachments).toHaveLength(20)
  })
})

describe('InboundBatcher: which timer decides', () => {
  it('waits the long window when the burst is files with no words yet', async () => {
    const { batcher, delivered, deliver } = makeBatcher()

    await batcher.push(msg({ attachments: [photo('a')] }), deliver)
    await settle(70) // past the short window, inside the file-only one
    expect(delivered).toHaveLength(0)

    await settle(120)
    expect(delivered).toHaveLength(1)
  })

  it('does not wait the long window once the burst carries words', async () => {
    const { batcher, delivered, deliver } = makeBatcher()

    await batcher.push(msg({ text: 'hi' }), deliver)
    await settle(60)
    expect(delivered).toHaveLength(1)
  })

  it('treats a voice bubble as carrying its own instruction', async () => {
    const { batcher, delivered, deliver } = makeBatcher()

    await batcher.push(
      msg({ attachments: [{ type: 'voice', fileId: 'v1', localPath: '/tmp/v1.silk' }] }),
      deliver,
    )
    await settle(60) // short window, not the file-only one
    expect(delivered).toHaveLength(1)
  })

  it('never holds a burst past maxHoldMs, even while new events keep coming', async () => {
    const { batcher, delivered, deliver } = makeBatcher({
      windows: { windowMs: 100, fileOnlyWindowMs: 100, maxHoldMs: 120 },
    })

    for (let i = 0; i < 6; i += 1) {
      await batcher.push(msg({ messageId: `m${i}`, text: `part ${i}` }), deliver)
      await settle(40)
    }

    await settle(80)
    expect(delivered.length).toBeGreaterThan(0)
    expect(delivered[0]!.text.startsWith('part 0')).toBe(true)
  })
})

describe('InboundBatcher: commands and other channels', () => {
  it('flushes the buffered burst before a command runs in that conversation', async () => {
    const { batcher, delivered, deliver } = makeBatcher()

    await batcher.push(msg({ messageId: 'm1', text: '看一下', attachments: [photo('a')] }), deliver)
    expect(delivered).toHaveLength(0)

    await batcher.flushFor(msg({ text: "/new" }))
    expect(delivered).toHaveLength(1)
    expect(delivered[0]!.text).toBe('看一下')
  })

  it('keeps conversations apart', async () => {
    const { batcher, delivered, deliver } = makeBatcher()

    await batcher.push(msg({ channelId: 'peer-1', text: 'one' }), deliver)
    await batcher.push(msg({ channelId: 'peer-2', text: 'two' }), deliver)

    await settle(60)
    expect(delivered.map((m) => m.text).sort()).toEqual(['one', 'two'])
  })

  it('delivers a platform that is not batched straight through, before the caller continues', async () => {
    const { batcher, delivered, deliver } = makeBatcher({ windows: null })

    await batcher.push(msg({ platform: 'telegram', text: 'now' }), deliver)

    // No waiting, no timer: the await is the delivery, as it was before batching existed.
    expect(delivered).toHaveLength(1)
  })

  it('delivers pending bursts on shutdown instead of dropping them', async () => {
    const { batcher, delivered, deliver } = makeBatcher()

    await batcher.push(msg({ text: 'about to stop' }), deliver)
    await batcher.flushAll()
    expect(delivered).toHaveLength(1)
  })
})

describe('InboundBatcher: which channels batch', () => {
  it('batches the two channels that deliver a burst per action', () => {
    expect(burstWindowsFor('wechat')).toEqual(DEFAULT_BURST_WINDOWS)
    expect(burstWindowsFor('wecom')).toEqual(DEFAULT_BURST_WINDOWS)
  })

  it('leaves the channels that deliver one message per action alone', () => {
    expect(burstWindowsFor('telegram')).toBeNull()
    expect(burstWindowsFor('whatsapp')).toBeNull()
    expect(burstWindowsFor('lark')).toBeNull()
  })
})
