/**
 * A burst of messages from one conversation, delivered to the agent as one turn.
 *
 * Chat platforms do not deliver "what the person meant" — they deliver events. Forward three photos
 * and WeChat sends three messages; type the instruction afterwards and it is a fourth, seconds
 * later. Handed to the agent one at a time, that is a turn with no instruction, then a turn that
 * says "look at these" with no pictures in it. The merge happens here, above the adapters, so a
 * channel does not have to reimplement it: whatever arrives inside the window is folded into one
 * message and sent when the conversation goes quiet.
 *
 * The windows come from what people actually do:
 *
 * - **1.5 s of silence** ends a burst. Text and files merge the same way, because the order people
 *   send them in is not stable ("看下这几张" then the photos; or the photos, then the sentence).
 * - **5 s when the burst is files and nothing else.** A file goes first and the instruction is
 *   typed after it — the longest gap in the normal flow — so a file-only burst waits longer before
 *   deciding the person meant to send a file with no words.
 * - **Voice keeps the short window**: the recording already carries the instruction, and nobody
 *   types a follow-up for it.
 *
 * A burst is never held longer than `maxHoldMs` from its first event, so a person sending something
 * every two seconds still gets an answer. Commands (`/new`, `/pair`) never wait: the gateway delivers
 * them immediately and flushes whatever was buffered in that conversation first.
 */

import type { IncomingMessage, MessagingLogger, PlatformType } from './types'

export interface BurstWindows {
  /** Silence after the newest event that ends a burst. */
  windowMs: number
  /** Same, for a burst that holds files but no words yet. */
  fileOnlyWindowMs: number
  /** Hard ceiling from the first event of the burst. */
  maxHoldMs: number
}

/** What WeChat and WeCom get: the burst is the normal way a person sends. */
export const DEFAULT_BURST_WINDOWS: BurstWindows = {
  windowMs: 1500,
  fileOnlyWindowMs: 5000,
  maxHoldMs: 20_000,
}

/**
 * Platforms whose messages arrive one-per-action, where a burst is not a thing a person does.
 * They keep today's behaviour exactly: one message in, one turn immediately.
 */
const BATCHED_PLATFORMS: ReadonlySet<PlatformType> = new Set<PlatformType>(['wechat', 'wecom'])

export function burstWindowsFor(platform: PlatformType): BurstWindows | null {
  return BATCHED_PLATFORMS.has(platform) ? DEFAULT_BURST_WINDOWS : null
}

/** A 20-photo album is already a crowd; past this the rest are dropped rather than merged forever. */
const MAX_BURST_ATTACHMENTS = 20

type Deliver = (message: IncomingMessage) => Promise<void>

interface Burst {
  key: string
  firstAt: number
  message: IncomingMessage
  timer: NodeJS.Timeout | null
  /** Where the merged message goes; the newest push owns it, the burst keeps it. */
  deliver: Deliver | null
}

export interface InboundBatcherOptions {
  /** `null` = this platform is not batched and is delivered as it arrives. */
  windowsFor?: (platform: PlatformType) => BurstWindows | null
  log?: MessagingLogger
  now?: () => number
}

const NOOP_LOG: MessagingLogger = {
  info: () => {},
  warn: () => {},
  error: () => {},
  child: () => NOOP_LOG,
}

function burstKey(msg: IncomingMessage): string {
  return `${msg.platform}:${msg.channelId}:${msg.threadId ?? ''}`
}

/** Fold one event into the burst it belongs to, keeping the first event's identity. */
function mergeInto(target: IncomingMessage, incoming: IncomingMessage): void {
  const text = incoming.text.trim()
  if (text) target.text = target.text.trim() ? `${target.text}\n${incoming.text}` : incoming.text

  if (incoming.attachments?.length) {
    const held = target.attachments ?? []
    const room = MAX_BURST_ATTACHMENTS - held.length
    if (room > 0) target.attachments = [...held, ...incoming.attachments.slice(0, room)]
  }

  // The newest event's id is the one a reply has to answer to (iLink's context token and WeCom's
  // msgid both ride on it); an empty field on a later event must not wipe what the first carried.
  if (incoming.messageId) target.messageId = incoming.messageId
  if (incoming.senderId) target.senderId = incoming.senderId
  if (incoming.senderName) target.senderName = incoming.senderName
  if (incoming.raw !== undefined) target.raw = incoming.raw
}

export class InboundBatcher {
  private readonly bursts = new Map<string, Burst>()
  /** Per-conversation delivery chain: two bursts never run at the same time. */
  private readonly chains = new Map<string, Promise<void>>()
  private readonly log: MessagingLogger
  private readonly now: () => number
  private readonly windowsFor: (platform: PlatformType) => BurstWindows | null

  constructor(options: InboundBatcherOptions = {}) {
    this.log = options.log ?? NOOP_LOG
    this.now = options.now ?? Date.now
    this.windowsFor = options.windowsFor ?? burstWindowsFor
  }

  /**
   * Hand one inbound message to the batcher. It is delivered now, or when the burst is quiet.
   *
   * The `await` resolves when a platform that is *not* batched has been routed, so the caller keeps
   * exactly the behaviour it had before batching existed; for a batched platform it resolves as
   * soon as the message is buffered, because the answer comes later by design.
   */
  async push(msg: IncomingMessage, deliver: Deliver): Promise<void> {
    const windows = this.windowsFor(msg.platform)
    if (!windows) {
      await deliver(msg)
      return
    }

    const key = burstKey(msg)
    const existing = this.bursts.get(key)
    if (existing) {
      mergeInto(existing.message, msg)
      this.schedule(existing, windows, deliver)
      return
    }

    const burst: Burst = {
      key,
      firstAt: this.now(),
      message: { ...msg },
      timer: null,
      deliver: null,
    }
    this.bursts.set(key, burst)
    this.schedule(burst, windows, deliver)
  }

  /**
   * Deliver what is buffered for one conversation right away, and resolve once it has been routed.
   *
   * Awaiting matters at the two call sites: a command that arrives mid-burst has to run *after* the
   * message it interrupts, and `stop()` has to see the burst through before the process goes away.
   */
  async flush(key: string): Promise<void> {
    const burst = this.bursts.get(key)
    if (!burst) return
    this.bursts.delete(key)
    if (burst.timer) clearTimeout(burst.timer)
    if (burst.deliver) await this.deliverNow(key, burst.message, burst.deliver)
  }

  /** Deliver everything buffered — used on shutdown so a burst is not lost with the process. */
  async flushAll(): Promise<void> {
    await Promise.all([...this.bursts.keys()].map((key) => this.flush(key)))
  }

  /** Flush the conversation this message belongs to. */
  async flushFor(msg: IncomingMessage): Promise<void> {
    await this.flush(burstKey(msg))
  }

  private schedule(burst: Burst, windows: BurstWindows, deliver: Deliver): void {
    burst.deliver = deliver
    if (burst.timer) clearTimeout(burst.timer)
    const delay = this.delayFor(burst, windows)
    burst.timer = setTimeout(() => void this.flush(burst.key), delay)
    // A pending burst must not keep the process alive on shutdown.
    burst.timer.unref?.()
  }

  private delayFor(burst: Burst, windows: BurstWindows): number {
    const held = this.now() - burst.firstAt
    const files = burst.message.attachments ?? []
    const hasText = burst.message.text.trim().length > 0
    // A voice bubble is not a file waiting for its instruction — it carries the instruction.
    const fileOnly =
      files.length > 0 && !hasText && files.some((a) => a.type !== 'voice' && a.type !== 'audio')
    const wanted = fileOnly ? windows.fileOnlyWindowMs : windows.windowMs
    return Math.max(0, Math.min(wanted, windows.maxHoldMs - held))
  }

  private deliverNow(key: string, msg: IncomingMessage, deliver: Deliver): Promise<void> {
    const previous = this.chains.get(key) ?? Promise.resolve()
    const next = previous
      .catch(() => {})
      .then(() => deliver(msg))
      .catch((err: unknown) => {
        this.log.error('inbound delivery failed', {
          event: 'inbound_delivery_failed',
          platform: msg.platform,
          channelId: msg.channelId,
          messageId: msg.messageId,
          error: err instanceof Error ? err.message : String(err),
        })
      })
    this.chains.set(key, next)
    void next.finally(() => {
      if (this.chains.get(key) === next) this.chains.delete(key)
    })
    return next
  }
}
