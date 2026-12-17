import { describe, expect, it } from 'bun:test'
import { handleInterrupted, handleComplete } from '../session'
import { handleTextDelta, handleTextComplete } from '../text'
import type { SessionState, InterruptedEvent, CompleteEvent, TextDeltaEvent, TextCompleteEvent } from '../../types'

function makeState(messages: any[]): SessionState {
  return {
    session: {
      id: 'session-1',
      messages,
      lastMessageAt: Date.now(),
      isProcessing: true,
    } as any,
    streaming: null,
  }
}

describe('handleInterrupted (#616)', () => {
  describe('user-initiated stop (event.message present)', () => {
    it('removes queued bubbles AND emits restore_input', () => {
      const state = makeState([
        { id: 'msg-1', role: 'user', content: 'first' },
        { id: 'msg-2', role: 'user', content: 'queued one', isQueued: true },
        { id: 'msg-3', role: 'user', content: 'queued two', isQueued: true },
      ])

      const event: InterruptedEvent = {
        type: 'interrupted',
        sessionId: 'session-1',
        message: { id: 'info-1', role: 'info', content: 'Response interrupted', timestamp: 0 } as any,
        queuedMessages: ['queued one', 'queued two'],
      }

      const next = handleInterrupted(state, event)

      // queued bubbles dropped
      const ids = next.state.session.messages.map(m => m.id)
      expect(ids).not.toContain('msg-2')
      expect(ids).not.toContain('msg-3')
      // info message appended
      expect(ids).toContain('info-1')
      // restore_input effect emitted with combined text
      expect(next.effects).toEqual([
        { type: 'restore_input', text: 'queued one\n\nqueued two' },
      ])
      // isProcessing cleared
      expect(next.state.session.isProcessing).toBe(false)
    })

    it('still works when no queued bubbles exist', () => {
      const state = makeState([
        { id: 'msg-1', role: 'user', content: 'first' },
      ])
      const event: InterruptedEvent = {
        type: 'interrupted',
        sessionId: 'session-1',
        message: { id: 'info-1', role: 'info', content: 'Response interrupted', timestamp: 0 } as any,
      }

      const next = handleInterrupted(state, event)
      expect(next.effects).toEqual([])
      expect(next.state.session.messages.map(m => m.id)).toContain('info-1')
    })
  })

  describe('silent redirect (event.message absent)', () => {
    it('KEEPS queued bubbles in chat and does NOT emit restore_input (#616 fix)', () => {
      const state = makeState([
        { id: 'msg-1', role: 'user', content: 'first' },
        { id: 'msg-2', role: 'user', content: 'queued during run', isQueued: true },
      ])

      const event: InterruptedEvent = {
        type: 'interrupted',
        sessionId: 'session-1',
        // no message field — silent redirect
        queuedMessages: ['queued during run'],
      }

      const next = handleInterrupted(state, event)

      // queued bubble must remain so the user sees it
      const ids = next.state.session.messages.map(m => m.id)
      expect(ids).toContain('msg-2')
      // no info bubble appended
      expect(ids).not.toContain('info-1')
      // critically: no restore_input effect — backend will auto-replay
      expect(next.effects).toEqual([])
      // isProcessing still gets cleared
      expect(next.state.session.isProcessing).toBe(false)
    })

    it('marks running tools as interrupted regardless of redirect type', () => {
      const state = makeState([
        { id: 'tool-1', role: 'tool', toolStatus: 'executing', toolResult: undefined },
      ])
      const event: InterruptedEvent = {
        type: 'interrupted',
        sessionId: 'session-1',
      }

      const next = handleInterrupted(state, event)
      const tool = next.state.session.messages[0] as any
      expect(tool.toolStatus).toBe('error')
      expect(tool.toolResult).toBe('Interrupted')
      expect(tool.isError).toBe(true)
    })
  })

  it('always strips transient status messages', () => {
    const state = makeState([
      { id: 'msg-1', role: 'user', content: 'hi' },
      { id: 'status-1', role: 'status', content: 'thinking…' },
    ])
    const event: InterruptedEvent = {
      type: 'interrupted',
      sessionId: 'session-1',
    }

    const next = handleInterrupted(state, event)
    const ids = next.state.session.messages.map(m => m.id)
    expect(ids).not.toContain('status-1')
    expect(ids).toContain('msg-1')
  })
})

describe('late text after interruption', () => {
  const delta = (text: string, turnId = 'turn-1'): TextDeltaEvent => ({
    type: 'text_delta',
    sessionId: 'session-1',
    delta: text,
    turnId,
  })

  it('continues the interrupted message instead of opening a second one', () => {
    // Stop arrives between delta batches: `interrupted` closes the open message,
    // then the server drains the last queued tokens. They are the same reply.
    let state: SessionState = {
      session: {
        id: 'session-1',
        messages: [{ id: 'u1', role: 'user', content: 'question', timestamp: 1 }],
        lastMessageAt: 1,
        isProcessing: true,
      } as any,
      streaming: null,
    }
    state = handleTextDelta(state, delta('First half. '))
    state = handleInterrupted(state, {
      type: 'interrupted',
      sessionId: 'session-1',
      message: { id: 'info-1', role: 'info', content: 'Response interrupted', timestamp: 2 } as any,
    }).state
    state = handleTextDelta(state, delta('Last words.'))
    state = handleComplete(state, { type: 'complete', sessionId: 'session-1' } as CompleteEvent).state

    const assistants = state.session.messages.filter(m => m.role === 'assistant')
    expect(assistants).toHaveLength(1)
    expect(assistants[0]).toMatchObject({
      content: 'First half. Last words.',
      isStreaming: false,
      isPending: false,
    })
  })

  it('keeps a late delta for the interrupted turn out of the new turn', () => {
    let state: SessionState = {
      session: {
        id: 'session-1',
        messages: [{ id: 'u1', role: 'user', content: 'question', timestamp: 1 }],
        lastMessageAt: 1,
        isProcessing: true,
      } as any,
      streaming: null,
    }
    state = handleTextDelta(state, delta('Old reply ', 'turn-old'))
    // Send now: silent redirect, then the queued message starts a new turn.
    state = handleInterrupted(state, {
      type: 'interrupted',
      sessionId: 'session-1',
    }).state
    state = handleTextDelta(state, delta('new reply ', 'turn-new'))
    state = handleTextDelta(state, delta('tail', 'turn-old'))

    const [oldMsg, newMsg] = state.session.messages.filter(m => m.role === 'assistant')
    expect(oldMsg).toMatchObject({ turnId: 'turn-old', content: 'Old reply tail' })
    expect(newMsg).toMatchObject({ turnId: 'turn-new', content: 'new reply ', isStreaming: true })
  })

  it('does not let a late text_complete overwrite another turn’s open message', () => {
    let state: SessionState = {
      session: {
        id: 'session-1',
        messages: [{ id: 'u1', role: 'user', content: 'question', timestamp: 1 }],
        lastMessageAt: 1,
        isProcessing: true,
      } as any,
      streaming: null,
    }
    state = handleTextDelta(state, delta('Old reply', 'turn-old'))
    state = handleInterrupted(state, {
      type: 'interrupted',
      sessionId: 'session-1',
    }).state
    state = handleTextDelta(state, delta('new reply ', 'turn-new'))
    state = handleTextComplete(state, {
      type: 'text_complete',
      sessionId: 'session-1',
      text: 'Old reply, complete',
      isIntermediate: false,
      turnId: 'turn-old',
    } as TextCompleteEvent)

    const [oldMsg, newMsg] = state.session.messages.filter(m => m.role === 'assistant')
    expect(oldMsg).toMatchObject({ turnId: 'turn-old', content: 'Old reply, complete' })
    expect(newMsg).toMatchObject({ turnId: 'turn-new', content: 'new reply ', isStreaming: true })
  })
})
