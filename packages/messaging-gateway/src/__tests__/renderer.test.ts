/**
 * Renderer tests — covers the three response modes.
 *
 *   - `streaming`: legacy behaviour, each text_complete finalises its own
 *     message; backwards-compatibility target.
 *   - `progress`: new default; single evolving message per run, intermediate
 *     text dropped, tool status reflected in-place.
 *   - `final_only`: silent until `complete`; single send with accumulated
 *     final text, no send if buffer is empty.
 *
 * Permissions and errors are mode-agnostic and tested separately.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, jest } from 'bun:test'
import { i18n } from '@craft-agent/shared/i18n'
import { Renderer, type SessionEvent } from '../renderer'
import {
  DEFAULT_BINDING_CONFIG,
  type AdapterCapabilities,
  type ChannelBinding,
  type PlatformAdapter,
  type SentMessage,
  type BindingConfig,
  type ResponseMode,
} from '../types'

// ---------------------------------------------------------------------------
// Language
// ---------------------------------------------------------------------------

// The words in a bubble come from the app's language now (the gateway translates them), so these
// assertions — which are about the wording a Chinese user sees — pin it. `afterAll` restores the
// default for any test file that runs after this one in the same process.
beforeAll(async () => {
  await i18n.changeLanguage('zh-Hans')
})

afterAll(async () => {
  await i18n.changeLanguage('en')
})

// ---------------------------------------------------------------------------
// Fake adapter
// ---------------------------------------------------------------------------

interface Call {
  kind: 'sendText' | 'editMessage' | 'sendButtons' | 'sendTyping'
  channelId: string
  messageId?: string
  text?: string
}

function makeAdapter(
  capabilities: Partial<AdapterCapabilities> = {},
): PlatformAdapter & { calls: Call[] } {
  const calls: Call[] = []
  let nextId = 1

  const caps: AdapterCapabilities = {
    messageEditing: true,
    inlineButtons: true,
    maxButtons: 3,
    maxMessageLength: 4096,
    markdown: 'v2',
    webhookSupport: false,
    ...capabilities,
  }

  const adapter: PlatformAdapter & { calls: Call[] } = {
    platform: 'telegram',
    capabilities: caps,
    calls,
    async initialize() {},
    async destroy() {},
    isConnected() {
      return true
    },
    onMessage() {},
    onButtonPress() {},
    async sendText(channelId: string, text: string): Promise<SentMessage> {
      const messageId = String(nextId++)
      calls.push({ kind: 'sendText', channelId, text, messageId })
      return { platform: 'telegram', channelId, messageId }
    },
    async editMessage(channelId: string, messageId: string, text: string): Promise<void> {
      calls.push({ kind: 'editMessage', channelId, messageId, text })
    },
    async sendButtons(channelId: string, text: string): Promise<SentMessage> {
      const messageId = String(nextId++)
      calls.push({ kind: 'sendButtons', channelId, text, messageId })
      return { platform: 'telegram', channelId, messageId }
    },
    async sendTyping(channelId: string): Promise<void> {
      calls.push({ kind: 'sendTyping', channelId })
    },
    async sendFile(channelId: string): Promise<SentMessage> {
      const messageId = String(nextId++)
      return { platform: 'telegram', channelId, messageId }
    },
  }

  return adapter
}

// ---------------------------------------------------------------------------
// Fixture helpers
// ---------------------------------------------------------------------------

function makeBinding(overrides: Partial<BindingConfig> = {}): ChannelBinding {
  return {
    id: 'bind-1',
    workspaceId: 'ws-1',
    sessionId: 'sess-1',
    platform: 'telegram',
    channelId: 'chan-1',
    enabled: true,
    createdAt: Date.now(),
    config: { ...DEFAULT_BINDING_CONFIG, ...overrides },
  }
}

async function play(
  renderer: Renderer,
  binding: ChannelBinding,
  adapter: PlatformAdapter,
  events: SessionEvent[],
): Promise<void> {
  for (const ev of events) {
    await renderer.handle(ev, binding, adapter)
  }
}

const ev = {
  delta: (s: string, turnId?: string): SessionEvent => ({
    type: 'text_delta',
    sessionId: 's',
    delta: s,
    ...(turnId ? { turnId } : {}),
  }),
  discard: (turnId: string): SessionEvent => ({
    type: 'text_discard',
    sessionId: 's',
    turnId,
  }),
  retryBackoff: (message: string): SessionEvent => ({
    type: 'retry',
    sessionId: 's',
    phase: 'backoff',
    message,
  }),
  retryActive: (): SessionEvent => ({ type: 'retry', sessionId: 's', phase: 'active' }),
  retryEnd: (): SessionEvent => ({ type: 'retry', sessionId: 's', phase: 'end' }),
  intermediate: (text: string): SessionEvent => ({
    type: 'text_complete',
    sessionId: 's',
    text,
    isIntermediate: true,
  }),
  final: (text: string): SessionEvent => ({
    type: 'text_complete',
    sessionId: 's',
    text,
    isIntermediate: false,
  }),
  // text_complete without an explicit isIntermediate flag — simulates
  // backends that don't set the field (older events or non-Claude agents).
  completeText: (text: string, turnId?: string): SessionEvent => ({
    type: 'text_complete',
    sessionId: 's',
    text,
    ...(turnId ? { turnId } : {}),
  }),
  toolStart: (displayName?: string): SessionEvent => ({
    type: 'tool_start',
    sessionId: 's',
    toolName: 'read',
    toolUseId: 'u1',
    toolInput: {},
    toolDisplayName: displayName,
  }),
  toolResult: (): SessionEvent => ({
    type: 'tool_result',
    sessionId: 's',
    toolUseId: 'u1',
    toolName: 'read',
    result: 'ok',
  }),
  complete: (): SessionEvent => ({ type: 'complete', sessionId: 's' }),
}

// ---------------------------------------------------------------------------
// progress mode (default)
// ---------------------------------------------------------------------------

describe('Renderer — progress mode (default)', () => {
  let renderer: Renderer
  beforeEach(() => {
    renderer = new Renderer()
  })

  it('happy path: tool run → evolving bubble → final text edit', async () => {
    const adapter = makeAdapter()
    const binding = makeBinding() // default = progress
    await play(renderer, binding, adapter, [
      ev.toolStart('Read'),
      ev.toolResult(),
      ev.final('The answer is 42.'),
      ev.complete(),
    ])

    // Exactly one send (the initial bubble) + edits for status transitions + final.
    const sends = adapter.calls.filter((c) => c.kind === 'sendText')
    expect(sends.length).toBe(1)
    expect(sends[0]!.text).toBe('🔧 正在执行第 1 步…')

    const edits = adapter.calls.filter((c) => c.kind === 'editMessage')
    // tool_result keeps the step label; only the final answer is an edit.
    expect(edits.map((e) => e.text)).toEqual(['The answer is 42.'])
  })

  it('counts steps instead of naming the tools', async () => {
    const adapter = makeAdapter()
    const binding = makeBinding() // showToolActivity defaults to false
    await play(renderer, binding, adapter, [
      ev.toolStart('Probe resource help'),
      ev.toolResult(),
      ev.toolStart('Probe leaf help'),
      ev.toolResult(),
    ])

    const labels = adapter.calls
      .filter((c) => c.kind === 'sendText' || c.kind === 'editMessage')
      .map((c) => c.text ?? '')
    expect(labels).toEqual(['🔧 正在执行第 1 步…', '🔧 正在执行第 2 步…'])
    expect(labels.some((l) => l.includes('Probe'))).toBe(false)
  })

  it('shows the tool name only when the binding asks for tool activity', async () => {
    const adapter = makeAdapter()
    const binding = makeBinding({ showToolActivity: true })
    await play(renderer, binding, adapter, [ev.toolStart('Probe leaf help'), ev.complete()])

    const first = adapter.calls.find((c) => c.kind === 'sendText')
    expect(first?.text).toBe('🔧 Probe leaf help…')
  })

  it('text-only run: one send + one edit with final', async () => {
    const adapter = makeAdapter()
    const binding = makeBinding()
    await play(renderer, binding, adapter, [
      ev.delta('hello '),
      ev.delta('world'),
      ev.final('hello world'),
      ev.complete(),
    ])

    const sends = adapter.calls.filter((c) => c.kind === 'sendText')
    const edits = adapter.calls.filter((c) => c.kind === 'editMessage')
    expect(sends.length).toBe(1)
    expect(sends[0]!.text).toBe('💭 正在处理…')
    expect(edits.length).toBe(1)
    expect(edits[0]!.text).toBe('hello world')
  })

  it('drops intermediate text — never appears in any message', async () => {
    const adapter = makeAdapter()
    const binding = makeBinding()
    await play(renderer, binding, adapter, [
      ev.intermediate('I am thinking about the question'),
      ev.toolStart('Read'),
      ev.toolResult(),
      ev.final('Final: 42'),
      ev.complete(),
    ])

    const all = adapter.calls
      .filter((c) => c.kind === 'sendText' || c.kind === 'editMessage')
      .map((c) => c.text ?? '')
    expect(all.some((t) => t.includes('I am thinking'))).toBe(false)
    expect(all.some((t) => t.includes('Final: 42'))).toBe(true)
  })

  it('degrades to single send on complete for adapters without edit support', async () => {
    const adapter = makeAdapter({ messageEditing: false })
    const binding = makeBinding()
    await play(renderer, binding, adapter, [
      ev.toolStart('Read'),
      ev.toolResult(),
      ev.final('The answer is 42.'),
      ev.complete(),
    ])

    const sends = adapter.calls.filter((c) => c.kind === 'sendText')
    const edits = adapter.calls.filter((c) => c.kind === 'editMessage')
    // Bubble is posted (status only, cannot edit) + one final send via complete.
    expect(edits.length).toBe(0)
    expect(sends.map((s) => s.text)).toEqual(['🔧 正在执行第 1 步…', 'The answer is 42.'])
  })

  it('falls back to a fresh message when the final edit fails (edit window expired)', async () => {
    const adapter = makeAdapter()
    // Simulate a platform whose edit window closed under a long-lived bubble
    // (Lark): every in-place edit is rejected.
    adapter.editMessage = async () => {
      throw new Error('lark edit expired')
    }
    const binding = makeBinding()
    await play(renderer, binding, adapter, [
      ev.toolStart('Read'),
      ev.final('The answer is 42.'),
      ev.complete(),
    ])

    const sends = adapter.calls.filter((c) => c.kind === 'sendText')
    // Status bubble + the final answer re-posted as a new message (not stranded).
    expect(sends.map((s) => s.text)).toEqual(['🔧 正在执行第 1 步…', 'The answer is 42.'])
  })

  it('tool-terminated run with no non-intermediate final → falls back to last assistant text', async () => {
    const adapter = makeAdapter()
    const binding = makeBinding()
    // Automation pattern: agent narrates, calls a tool to deliver its result,
    // and never emits a clean non-intermediate final text_complete.
    await play(renderer, binding, adapter, [
      ev.intermediate('Sending the report now.'),
      ev.toolStart('SendTelegram'),
      ev.toolResult(),
      ev.complete(),
    ])

    const edits = adapter.calls.filter((c) => c.kind === 'editMessage')
    const sends = adapter.calls.filter((c) => c.kind === 'sendText')
    // Must NOT be left frozen on a status label; the last assistant text wins.
    expect(edits.at(-1)!.text).toBe('Sending the report now.')
    expect(sends[0]!.text).toBe('💭 正在处理…')
  })

  it('still leaves status in place when the run produced no assistant text at all', async () => {
    const adapter = makeAdapter()
    const binding = makeBinding()
    await play(renderer, binding, adapter, [
      ev.toolStart('Read'),
      ev.toolResult(),
      ev.complete(),
    ])
    const all = adapter.calls
      .filter((c) => c.kind === 'sendText' || c.kind === 'editMessage')
      .map((c) => c.text ?? '')
    // No empty-string edit on complete (would trip Telegram "not modified").
    expect(all.every((t) => t.length > 0)).toBe(true)
  })

  it('collapses redundant status edits (one edit for the whole run)', async () => {
    const adapter = makeAdapter()
    const binding = makeBinding()
    await play(renderer, binding, adapter, [
      ev.toolStart('Read'),
      ev.toolResult(),
      ev.toolResult(), // duplicate → no edit at all
      ev.final('done'), // text_complete → keeps the step label
      ev.complete(),
    ])

    const edits = adapter.calls.filter((c) => c.kind === 'editMessage')
    // Only the final answer is written: the step label is already up.
    expect(edits.length).toBe(1)
    expect(edits[0]!.text).toBe('done')
  })
})

// ---------------------------------------------------------------------------
// final_only mode
// ---------------------------------------------------------------------------

describe('Renderer — closing a stream-based bubble', () => {
  it('closes the progress bubble exactly once, when the run completes', async () => {
    const renderer = new Renderer()
    const adapter = makeAdapter()
    const finished: Array<{ channelId: string; messageId: string }> = []
    adapter.finishMessage = async (channelId, messageId) => {
      finished.push({ channelId, messageId })
    }
    const binding = makeBinding()

    await play(renderer, binding, adapter, [
      ev.toolStart('Read'),
      ev.toolResult(),
      ev.toolStart('Edit'),
      ev.toolResult(),
      ev.final('Done.'),
      ev.complete(),
    ])

    const bubble = adapter.calls.find((c) => c.kind === 'sendText')
    expect(bubble).toBeDefined()
    // One run, one bubble: the run's tool churn must not open more messages.
    expect(adapter.calls.filter((c) => c.kind === 'sendText')).toHaveLength(1)
    expect(finished).toEqual([{ channelId: binding.channelId, messageId: bubble!.messageId! }])
  })

  it('closes the bubble before a permission prompt, and a later run opens a new one', async () => {
    const renderer = new Renderer()
    const adapter = makeAdapter()
    const finished: string[] = []
    adapter.finishMessage = async (_channelId, messageId) => {
      finished.push(messageId)
    }
    const binding = makeBinding({ approvalChannel: 'chat' })

    await play(renderer, binding, adapter, [
      ev.toolStart('Bash'),
      {
        type: 'permission_request',
        sessionId: 's',
        request: { requestId: 'r1', toolName: 'bash', description: 'run tests' },
      } as SessionEvent,
      ev.toolStart('Bash'),
      ev.final('ok'),
      ev.complete(),
    ])

    // First bubble closed when the prompt went out; second one at complete.
    expect(finished).toHaveLength(2)
    expect(finished[0]).not.toBe(finished[1])
    expect(adapter.calls.filter((c) => c.kind === 'sendText')).toHaveLength(2)
    expect(adapter.calls.filter((c) => c.kind === 'sendButtons')).toHaveLength(1)
  })

  it('closes the bubble when a run ends in an error', async () => {
    const renderer = new Renderer()
    const adapter = makeAdapter()
    const finished: string[] = []
    adapter.finishMessage = async (_channelId, messageId) => {
      finished.push(messageId)
    }
    const binding = makeBinding()

    await play(renderer, binding, adapter, [
      ev.toolStart('Read'),
      { type: 'error', sessionId: 's', error: 'boom' } as SessionEvent,
    ])

    const bubble = adapter.calls.find((c) => c.kind === 'sendText')
    expect(finished).toEqual([bubble!.messageId!])
  })

  it('leaves a bubble open when the final edit fails, and closes the message it posts instead', async () => {
    const renderer = new Renderer()
    const adapter = makeAdapter()
    adapter.editMessage = async () => {
      throw new Error('message cannot be edited')
    }
    const finished: string[] = []
    adapter.finishMessage = async (_channelId, messageId) => {
      finished.push(messageId)
    }
    const binding = makeBinding()

    await play(renderer, binding, adapter, [ev.toolStart('Read'), ev.final('答案'), ev.complete()])

    const sends = adapter.calls.filter((c) => c.kind === 'sendText')
    expect(sends).toHaveLength(2)
    // The replacement message is a stream too, so it must be closed as well.
    expect(finished).toContain(sends[1]!.messageId!)
  })
})

describe('Renderer — final_only mode', () => {
  let renderer: Renderer
  beforeEach(() => {
    renderer = new Renderer()
  })

  it('happy path: silent until complete, one send with concatenated final text', async () => {
    const adapter = makeAdapter()
    const binding = makeBinding({ responseMode: 'final_only' as ResponseMode })
    await play(renderer, binding, adapter, [
      ev.toolStart('Read'),
      ev.toolResult(),
      ev.final('Part 1.'),
      ev.final('Part 2.'),
      ev.complete(),
    ])

    const sends = adapter.calls.filter((c) => c.kind === 'sendText')
    const edits = adapter.calls.filter((c) => c.kind === 'editMessage')
    expect(edits.length).toBe(0)
    expect(sends.length).toBe(1)
    expect(sends[0]!.text).toBe('Part 1.\n\nPart 2.')
  })

  it('empty completion: no send at all', async () => {
    const adapter = makeAdapter()
    const binding = makeBinding({ responseMode: 'final_only' as ResponseMode })
    await play(renderer, binding, adapter, [ev.toolStart('Read'), ev.toolResult(), ev.complete()])
    expect(adapter.calls.length).toBe(0)
  })

  it('tool-terminated run with only intermediate text → still sends the last assistant text', async () => {
    const adapter = makeAdapter()
    const binding = makeBinding({ responseMode: 'final_only' as ResponseMode })
    await play(renderer, binding, adapter, [
      ev.intermediate('Here is the summary you asked for.'),
      ev.toolStart('SendTelegram'),
      ev.toolResult(),
      ev.complete(),
    ])

    const sends = adapter.calls.filter((c) => c.kind === 'sendText')
    expect(sends.length).toBe(1)
    expect(sends[0]!.text).toBe('Here is the summary you asked for.')
  })

  it('non-intermediate final is preferred over earlier intermediate text', async () => {
    const adapter = makeAdapter()
    const binding = makeBinding({ responseMode: 'final_only' as ResponseMode })
    await play(renderer, binding, adapter, [
      ev.intermediate('thinking out loud'),
      ev.final('The real answer.'),
      ev.complete(),
    ])

    const sends = adapter.calls.filter((c) => c.kind === 'sendText')
    expect(sends.length).toBe(1)
    expect(sends[0]!.text).toBe('The real answer.')
  })

  it('treats text_complete without isIntermediate as final (backwards compat)', async () => {
    const adapter = makeAdapter()
    const binding = makeBinding({ responseMode: 'final_only' as ResponseMode })
    await play(renderer, binding, adapter, [ev.completeText('legacy-shape-text'), ev.complete()])

    const sends = adapter.calls.filter((c) => c.kind === 'sendText')
    expect(sends.length).toBe(1)
    expect(sends[0]!.text).toBe('legacy-shape-text')
  })
})

// ---------------------------------------------------------------------------
// streaming mode (legacy — regression guard)
// ---------------------------------------------------------------------------

describe('Renderer — streaming mode (legacy)', () => {
  let renderer: Renderer
  beforeEach(() => {
    jest.useFakeTimers()
    renderer = new Renderer()
  })
  afterEach(() => {
    jest.clearAllTimers()
    jest.useRealTimers()
  })

  it('each text_complete finalises its own message (legacy behaviour)', async () => {
    const adapter = makeAdapter()
    const binding = makeBinding({ responseMode: 'streaming' as ResponseMode })
    await play(renderer, binding, adapter, [
      ev.delta('first'),
      ev.completeText('first'),
      ev.delta('second'),
      ev.completeText('second'),
      ev.complete(),
    ])

    const sends = adapter.calls.filter((c) => c.kind === 'sendText')
    // Two separate messages, one per text_complete cycle.
    expect(sends.length).toBe(2)
    expect(sends[0]!.text).toBe('first')
    expect(sends[1]!.text).toBe('second')
  })

  it('folds intermediate text_complete into a single bubble (no per-turn fragmentation)', async () => {
    const adapter = makeAdapter()
    const binding = makeBinding({ responseMode: 'streaming' as ResponseMode })
    await play(renderer, binding, adapter, [
      ev.delta('one', 't1'),
      ev.intermediate('one'),
      ev.delta('two', 't2'),
      ev.intermediate('two'),
      ev.delta('three', 't3'),
      ev.final('three'),
      ev.complete(),
    ])

    const sends = adapter.calls.filter((c) => c.kind === 'sendText')
    const edits = adapter.calls.filter((c) => c.kind === 'editMessage')
    // One message for the whole run — intermediate turns edit the same bubble
    // instead of starting a fresh one each round-trip.
    expect(sends).toHaveLength(1)
    expect(edits.map((e) => e.messageId)).toEqual([
      sends[0]!.messageId,
      sends[0]!.messageId,
      sends[0]!.messageId,
    ])
    expect(edits.map((e) => e.text)).toEqual(['one', 'two', 'three'])
  })

  it('drops a buffered failed attempt and sends only the recovered answer without editing', async () => {
    const adapter = makeAdapter({ messageEditing: false })
    const binding = makeBinding({ responseMode: 'streaming' as ResponseMode })

    await play(renderer, binding, adapter, [
      ev.delta('Failed ', 'attempt-0'),
      ev.delta('partial', 'attempt-0'),
      ev.discard('attempt-0'),
      ev.retryBackoff('Retrying in 2s…'),
      ev.retryActive(),
      ev.delta('Recovered ', 'attempt-1'),
      ev.delta('answer', 'attempt-1'),
      { type: 'text_complete', sessionId: 's', turnId: 'attempt-1' },
      ev.retryEnd(),
      ev.complete(),
    ])

    expect(adapter.calls.filter((call) => call.kind === 'editMessage')).toHaveLength(0)
    expect(
      adapter.calls.filter((call) => call.kind === 'sendText').map((call) => call.text),
    ).toEqual(['Recovered answer'])
  })

  it('reuses a posted partial for discard, retry status, and recovered output', async () => {
    const adapter = makeAdapter()
    const binding = makeBinding({ responseMode: 'streaming' as ResponseMode })
    const backoff = 'Connection Error. Retrying in 2s…'

    await play(renderer, binding, adapter, [
      ev.delta('Failed', 'attempt-0'),
      ev.delta(' partial', 'attempt-0'),
      ev.discard('attempt-0'),
    ])
    // The failed attempt's scheduled edit must not reappear after discard.
    jest.advanceTimersByTime(10_000)
    await play(renderer, binding, adapter, [
      ev.retryBackoff(backoff),
      ev.retryActive(),
      ev.delta('Recovered ', 'attempt-1'),
      ev.delta('answer', 'attempt-1'),
    ])
    // A retained message ID must restart periodic editing for the recovered
    // stream rather than waiting for text_complete to replace the status.
    jest.advanceTimersByTime(10_000)
    await Promise.resolve()
    await Promise.resolve()
    await play(renderer, binding, adapter, [
      { type: 'text_complete', sessionId: 's', text: '', turnId: 'attempt-1' },
      ev.retryEnd(),
      ev.complete(),
    ])

    const sends = adapter.calls.filter((call) => call.kind === 'sendText')
    const edits = adapter.calls.filter((call) => call.kind === 'editMessage')
    expect(sends).toHaveLength(1)
    expect(sends[0]).toMatchObject({ messageId: '1', text: 'Failed' })
    expect(edits.map((call) => call.messageId)).toEqual(['1', '1', '1', '1'])
    expect(edits.map((call) => call.text)).toEqual([
      '⚠️ 回复未完成，已丢弃。',
      backoff,
      '💭 正在处理…',
      'Recovered answer',
    ])
  })

  it('ignores a stale discard and preserves completed output', async () => {
    const adapter = makeAdapter()
    const binding = makeBinding({ responseMode: 'streaming' as ResponseMode })

    await play(renderer, binding, adapter, [
      ev.delta('Earlier partial', 'completed-turn'),
      ev.completeText('Earlier completed', 'completed-turn'),
      ev.delta('Keep this', 'current-turn'),
      ev.discard('older-turn'),
      ev.completeText('Keep this completed', 'current-turn'),
      ev.complete(),
    ])

    const sends = adapter.calls.filter((call) => call.kind === 'sendText')
    const edits = adapter.calls.filter((call) => call.kind === 'editMessage')
    expect(sends.map((call) => call.messageId)).toEqual(['1', '2'])
    expect(edits).toEqual([
      {
        kind: 'editMessage',
        channelId: 'chan-1',
        messageId: '1',
        text: 'Earlier completed',
      },
      {
        kind: 'editMessage',
        channelId: 'chan-1',
        messageId: '2',
        text: 'Keep this completed',
      },
    ])
  })

  it('replaces a running retry placeholder before surfacing terminal failure', async () => {
    const adapter = makeAdapter()
    const binding = makeBinding({ responseMode: 'streaming' as ResponseMode })

    await play(renderer, binding, adapter, [
      ev.delta('Failed partial', 'attempt-0'),
      ev.discard('attempt-0'),
      ev.retryBackoff('Retrying…'),
      ev.retryActive(),
      ev.retryEnd(),
      { type: 'error', sessionId: 's', error: 'provider unavailable' },
      ev.complete(),
    ])
    jest.advanceTimersByTime(10_000)

    const sends = adapter.calls.filter((call) => call.kind === 'sendText')
    const edits = adapter.calls.filter((call) => call.kind === 'editMessage')
    expect(edits.at(-1)).toMatchObject({
      messageId: '1',
      text: '⚠️ 回复未完成，已丢弃。',
    })
    expect(edits.at(-1)?.text).not.toBe('💭 正在处理…')
    expect(sends.at(-1)?.text).toBe('❌ provider unavailable')
  })
})

// ---------------------------------------------------------------------------
// Legacy config coercion (no responseMode field on BindingConfig)
// ---------------------------------------------------------------------------

describe('Renderer — legacy config coercion', () => {
  it('streamResponses=true with no responseMode → streaming behaviour', async () => {
    const renderer = new Renderer()
    const adapter = makeAdapter()
    const binding = makeBinding()
    // Simulate a legacy binding (responseMode field absent).
    ;(binding.config as Partial<BindingConfig>).responseMode = undefined
    binding.config.streamResponses = true

    await play(renderer, binding, adapter, [ev.completeText('hi'), ev.complete()])

    const sends = adapter.calls.filter((c) => c.kind === 'sendText')
    expect(sends.length).toBe(1)
    expect(sends[0]!.text).toBe('hi')
  })

  it('streamResponses=false with no responseMode → final_only behaviour', async () => {
    const renderer = new Renderer()
    const adapter = makeAdapter()
    const binding = makeBinding()
    ;(binding.config as Partial<BindingConfig>).responseMode = undefined
    binding.config.streamResponses = false

    await play(renderer, binding, adapter, [
      ev.toolStart('Read'),
      ev.toolResult(),
      ev.final('done'),
      ev.complete(),
    ])

    const sends = adapter.calls.filter((c) => c.kind === 'sendText')
    const edits = adapter.calls.filter((c) => c.kind === 'editMessage')
    expect(edits.length).toBe(0)
    expect(sends.length).toBe(1)
    expect(sends[0]!.text).toBe('done')
  })
})

// ---------------------------------------------------------------------------
// Permissions and errors (mode-agnostic)
// ---------------------------------------------------------------------------

describe('Renderer — permissions and errors', () => {
  it('permission_request sends buttons in chat channel', async () => {
    const renderer = new Renderer()
    const adapter = makeAdapter()
    const binding = makeBinding({ approvalChannel: 'chat' })
    await renderer.handle(
      {
        type: 'permission_request',
        sessionId: 's',
        request: {
          requestId: 'r1',
          toolName: 'bash',
          description: 'run tests',
        },
      } as SessionEvent,
      binding,
      adapter,
    )
    const buttons = adapter.calls.filter((c) => c.kind === 'sendButtons')
    expect(buttons.length).toBe(1)
  })

  it('permission_request fires recordPermissionMessage with the rendering binding, requestId, messageId', async () => {
    const recorded: Array<{ bindingId: string; sessionId: string; requestId: string; messageId: string }> = []
    const renderer = new Renderer({
      recordPermissionMessage: (b, requestId, messageId) => {
        recorded.push({
          bindingId: b.id,
          sessionId: b.sessionId,
          requestId,
          messageId,
        })
      },
    })
    const adapter = makeAdapter()
    const binding = makeBinding({ approvalChannel: 'chat' })
    await renderer.handle(
      {
        type: 'permission_request',
        sessionId: 's',
        request: {
          requestId: 'r1',
          toolName: 'bash',
          description: 'run tests',
        },
      } as SessionEvent,
      binding,
      adapter,
    )

    expect(recorded).toHaveLength(1)
    expect(recorded[0]?.bindingId).toBe(binding.id)
    expect(recorded[0]?.sessionId).toBe(binding.sessionId)
    expect(recorded[0]?.requestId).toBe('r1')
    expect(recorded[0]?.messageId).toBeTruthy()
  })

  it('error event emits ❌ message and resets state', async () => {
    const renderer = new Renderer()
    const adapter = makeAdapter()
    const binding = makeBinding()
    await play(renderer, binding, adapter, [
      ev.toolStart('Read'),
      { type: 'error', sessionId: 's', error: 'boom' } as SessionEvent,
      ev.complete(), // should be a no-op after reset
    ])
    const sends = adapter.calls.filter((c) => c.kind === 'sendText')
    // First send: the progress bubble. Second send: the error message.
    expect(sends.length).toBe(2)
    expect(sends[1]!.text).toContain('❌')
    expect(sends[1]!.text).toContain('boom')
  })
})


describe('Renderer — WhatsApp desktop-only approvals', () => {
  it('permission_request on WhatsApp sends an informational desktop-only message', async () => {
    const renderer = new Renderer()
    const adapter = makeAdapter({ inlineButtons: false, messageEditing: false, markdown: 'whatsapp' })
    ;(adapter as any).platform = 'whatsapp'
    const binding = {
      ...makeBinding({ approvalChannel: 'chat' }),
      platform: 'whatsapp' as const,
      channelId: 'wa-1',
    }

    await renderer.handle(
      {
        type: 'permission_request',
        sessionId: 's',
        request: {
          requestId: 'r1',
          toolName: 'bash',
          description: 'run tests',
        },
      } as SessionEvent,
      binding,
      adapter,
    )

    expect(adapter.calls.filter((c) => c.kind === 'sendButtons')).toHaveLength(0)
    const sends = adapter.calls.filter((c) => c.kind === 'sendText')
    expect(sends).toHaveLength(1)
    expect(sends[0]!.text).toContain('desktop app')
  })

  it('plan_submitted on WhatsApp sends an informational desktop-only message', async () => {
    const renderer = new Renderer()
    const adapter = makeAdapter({ inlineButtons: false, messageEditing: false, markdown: 'whatsapp' })
    ;(adapter as any).platform = 'whatsapp'
    const binding = {
      ...makeBinding(),
      platform: 'whatsapp' as const,
      channelId: 'wa-1',
    }

    await renderer.handle(
      {
        type: 'plan_submitted',
        sessionId: 's',
        message: { id: 'm1', role: 'assistant', content: 'Plan ready' } as any,
      } as SessionEvent,
      binding,
      adapter,
    )

    const sends = adapter.calls.filter((c) => c.kind === 'sendText')
    expect(sends).toHaveLength(1)
    expect(sends[0]!.text).toContain('plan is ready')
    expect(sends[0]!.text).toContain('desktop app')
  })
})
