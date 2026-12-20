/**
 * Tests for `understand_tool` follow-ups on a thread.
 *
 * Covers the tool layer shared by both engines: the handle footer, a follow-up that reads no new
 * media, routing by handle kind (`media-` → configured omni provider, `llm-` → conversation's
 * model), and refusal of media arguments alongside a thread.
 */
import { describe, expect, it } from 'bun:test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { BrowserPaneFns } from '../browser-pane.ts'
import { executeUnderstandTool } from '../understand-tool.ts'
import type { OmniModelRequest } from '../../media/workspace-model.ts'
import type { LLMQueryRequest, LLMQueryResult } from '../llm-tool.ts'

const CAPABILITIES = { omni: true, audio: true, images: true, asr: true, connected: true }

const stubFns = {
  sampleVideo: (async () => {
    throw new Error('no decoder in this test')
  }) as unknown as BrowserPaneFns['sampleVideo'],
  extractAudio: async () => {
    throw new Error('no decoder in this test')
  },
} as unknown as Pick<BrowserPaneFns, 'sampleVideo' | 'extractAudio'>

describe('understand_tool threads', () => {
  it('ends an answer with the thread handle and continues with the thread alone', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'understand-thread-'))
    try {
      const image = join(dir, 'a.png')
      writeFileSync(image, Buffer.from([0x89, 0x50, 0x4e, 0x47]))
      const seen: OmniModelRequest[] = []
      const ask = async (request: OmniModelRequest) => {
        seen.push(request)
        return {
          ok: true,
          text: seen.length === 1 ? 'A chart.' : 'A line chart.',
          model: 'omni-1',
          threadId: 'media-1234abcd',
        }
      }

      const first = await executeUnderstandTool({
        path: image,
        prompt: 'What is shown?',
        capabilities: CAPABILITIES,
        fns: stubFns,
        ask,
      })
      expect(first.output).toContain('A chart.')
      expect(first.output).toContain('— thread media-1234abcd')

      const followUp = await executeUnderstandTool({
        thread: 'media-1234abcd',
        prompt: 'Which kind of chart?',
        capabilities: CAPABILITIES,
        fns: stubFns,
        ask,
      })
      expect(followUp.output).toContain('A line chart.')
      expect(followUp.output).toContain('— thread media-1234abcd')
      expect(seen).toHaveLength(2)
      expect(seen[1]!).toMatchObject({
        instruction: '',
        question: 'Which kind of chart?',
        threadId: 'media-1234abcd',
      })
      // No new media is read or sent for a follow-up.
      expect(seen[1]!.images).toBeUndefined()
      expect(seen[1]!.audio).toBeUndefined()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('refuses media arguments alongside a thread', async () => {
    let asked = false
    const result = await executeUnderstandTool({
      thread: 'media-1234abcd',
      path: '/tmp/other.png',
      prompt: 'Look again?',
      fns: stubFns,
      ask: async () => {
        asked = true
        return { ok: true, text: 'never' }
      },
    })
    expect(asked).toBe(false)
    expect(result.output).toContain('线程追问只问线程里已有的内容')
  })

  it('a connected thread resumes the conversation model with the handle and only the question', async () => {
    const seen: LLMQueryRequest[] = []
    const queryFn = async (request: LLMQueryRequest): Promise<LLMQueryResult> => {
      seen.push(request)
      return { text: 'A man in red.', model: 'mini', threadId: request.threadId }
    }
    const result = await executeUnderstandTool({
      thread: 'llm-1234abcd',
      prompt: 'Who is in red?',
      capabilities: CAPABILITIES,
      fns: stubFns,
      getQueryFn: () => queryFn,
    })
    expect(result.output).toContain('A man in red.')
    expect(result.output).toContain('— thread llm-1234abcd')
    expect(seen).toHaveLength(1)
    expect(seen[0]!.prompt).toBe('Who is in red?')
    expect(seen[0]!.threadId).toBe('llm-1234abcd')
    expect(seen[0]!.traceOrigin).toBe('understand')
    expect(seen[0]!.images).toBeUndefined()
  })

  it('refuses a connected follow-up when the conversation has no model connection', async () => {
    const result = await executeUnderstandTool({
      thread: 'llm-1234abcd',
      prompt: 'Who?',
      capabilities: CAPABILITIES,
      fns: stubFns,
    })
    expect(result.output).toContain('没有可用的模型连接')
  })

  it('refuses an unknown handle with a clear message', async () => {
    const result = await executeUnderstandTool({
      thread: 'nope-1',
      prompt: 'Hi?',
      capabilities: CAPABILITIES,
      fns: stubFns,
    })
    expect(result.output).toContain('is no longer active')
  })
})
