import { describe, expect, it } from 'bun:test'
import { handleComplete } from '../session'
import type { CompleteEvent, SessionState } from '../../types'
import type { Message } from '../../../../shared/types'

function completeEvent(): CompleteEvent {
  return { type: 'complete', sessionId: 's1' } as CompleteEvent
}

function makeState(messages: Message[]): SessionState {
  return {
    session: {
      id: 's1',
      workspaceId: 'w1',
      messages,
      lastMessageAt: Date.now(),
      isProcessing: true,
    } as any,
    streaming: { content: 'half a sentence', turnId: 't1' },
  }
}

describe('handleComplete — assistant text fail-safe', () => {
  it('finalizes a message whose text_complete never arrived', () => {
    // A dropped final event leaves the streamed text marked pending. `complete`
    // still arrives, and the turn must end with that text as its response
    // rather than keeping a live "Thinking…" row forever.
    const partial: Message = {
      id: 'm1',
      role: 'assistant',
      content: 'Here is the first half',
      timestamp: 1,
      isStreaming: true,
      isPending: true,
      turnId: 't1',
    }

    const { state } = handleComplete(makeState([partial]), completeEvent())

    expect(state.session.isProcessing).toBe(false)
    expect(state.streaming).toBeNull()
    expect(state.session.messages[0]).toMatchObject({
      id: 'm1',
      content: 'Here is the first half',
      isStreaming: false,
      isPending: false,
    })
  })

  it('settles a truncated fragment with the complete event’s final text', () => {
    // text_complete never arrived (dropped while the window was hidden and the
    // replay window no longer covered it), so the message still holds only the
    // part its deltas reached.
    const partial: Message = {
      id: 'm1',
      role: 'assistant',
      content: 'Here is the first half',
      timestamp: 1,
      isStreaming: true,
      isPending: true,
      turnId: 't1',
    }

    const complete = {
      ...completeEvent(),
      finalText: 'Here is the first half, and here is the rest.',
    }

    const { state } = handleComplete(makeState([partial]), complete)

    expect(state.session.messages[0]).toMatchObject({
      id: 'm1',
      content: 'Here is the first half, and here is the rest.',
      isStreaming: false,
      isPending: false,
    })
  })

  it('does not overwrite a fragment the final text does not extend', () => {
    // A late delta opened a second message after the real reply was settled.
    // Its text is not a prefix of this turn’s final text, so patching it would
    // print the whole reply twice.
    const lateFragment: Message = {
      id: 'm2',
      role: 'assistant',
      content: 'the rest of the sentence.',
      timestamp: 2,
      isStreaming: true,
      isPending: true,
      turnId: 't1',
    }

    const complete = {
      ...completeEvent(),
      finalText: 'Here is the first half, and here is the rest.',
    }

    const { state } = handleComplete(makeState([lateFragment]), complete)

    expect(state.session.messages[0]).toMatchObject({
      id: 'm2',
      content: 'the rest of the sentence.',
      isStreaming: false,
      isPending: false,
    })
  })

  it('leaves a finished message untouched', () => {
    const finished: Message = {
      id: 'm1',
      role: 'assistant',
      content: 'Done.',
      timestamp: 1,
      isStreaming: false,
      isPending: false,
    }

    const { state } = handleComplete(makeState([finished]), completeEvent())

    expect(state.session.messages[0]).toBe(finished)
  })

  it('keeps intermediate commentary intermediate so it stays an activity', () => {
    const commentary: Message = {
      id: 'm1',
      role: 'assistant',
      content: 'Checking the files…',
      timestamp: 1,
      isStreaming: true,
      isPending: true,
      isIntermediate: true,
      turnId: 't1',
    }

    const { state } = handleComplete(makeState([commentary]), completeEvent())

    expect(state.session.messages[0]).toMatchObject({
      isStreaming: false,
      isPending: false,
      isIntermediate: true,
    })
  })
})

describe('handleComplete — per-turn usage', () => {
  const usage = {
    inputTokens: 419_000,
    outputTokens: 1_200,
    cacheReadTokens: 400_000,
    costUsd: 0.42,
  }

  it('stamps usage on the final response, never on a tool/thinking step', () => {
    const commentary: Message = {
      id: 'm1',
      role: 'assistant',
      content: 'Checking the files…',
      timestamp: 1,
      isIntermediate: true,
      turnId: 't1',
    }
    const response: Message = {
      id: 'm2',
      role: 'assistant',
      content: 'Done.',
      timestamp: 2,
      turnId: 't1',
    }

    const { state } = handleComplete(makeState([commentary, response]), {
      ...completeEvent(),
      usage,
    })

    expect(state.session.messages[1]?.usage).toEqual(usage)
    expect(state.session.messages[0]?.usage).toBeUndefined()
  })

  it('does nothing when the event carries no usage', () => {
    // A turn that ended on a tool call has no new final response; the previous
    // turn's figure must not be replaced by this turn's absence of one.
    const earlier: Message = {
      id: 'm1',
      role: 'assistant',
      content: 'Earlier reply',
      timestamp: 1,
      usage: { inputTokens: 10, outputTokens: 2 },
    }
    const toolStep: Message = {
      id: 'm2',
      role: 'assistant',
      content: 'Checking…',
      timestamp: 2,
      isIntermediate: true,
      turnId: 't2',
    }

    const { state } = handleComplete(makeState([earlier, toolStep]), completeEvent())

    expect(state.session.messages[0]?.usage).toEqual({ inputTokens: 10, outputTokens: 2 })
    expect(state.session.messages[1]?.usage).toBeUndefined()
  })
})
