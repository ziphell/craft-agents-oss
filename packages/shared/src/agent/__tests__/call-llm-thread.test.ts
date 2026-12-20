/**
 * Tests for `call_llm` threads: the handle a result carries and the follow-up that continues it.
 *
 * Covers the pieces both backends share: the shared thread store/lookup, request building,
 * the tool's thread pass-through and the handle footer, and the result renderer.
 */
import { describe, expect, it } from 'bun:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildCallLlmRequest, renderCallLlmText, type LLMQueryRequest, type LLMQueryResult } from '../llm-tool.ts'
import { createLLMTool } from '../llm-tool.claude.ts'
import {
  isSafeLlmThreadId,
  loadLlmThreadManifest,
  newLlmThreadId,
  readLlmThreadTurn,
  writeLlmThreadManifest,
  writeLlmThreadTurn,
} from '../llm-thread.ts'

describe('renderCallLlmText', () => {
  it('leaves a result without a handle exactly as before', () => {
    expect(renderCallLlmText({ text: 'Clean response.' })).toBe('Clean response.')
  })

  it('ends the answer with the thread handle', () => {
    expect(renderCallLlmText({ text: 'Answer.', threadId: 'llm-3f2a' })).toBe(
      'Answer.\n\n— thread llm-3f2a',
    )
  })

  it('keeps the partial-result prefix and still shows the handle', () => {
    const text = renderCallLlmText({
      text: 'Draft.',
      warning: 'stopped at max turns',
      threadId: 'llm-3f2a',
    })
    expect(text.startsWith('[Partial result — stopped at max turns]')).toBe(true)
    expect(text.endsWith('\n\n— thread llm-3f2a')).toBe(true)
  })
})

describe('buildCallLlmRequest with a thread', () => {
  it('forwards the handle as threadId, trimmed', async () => {
    const request = await buildCallLlmRequest(
      { prompt: 'And the third one?', thread: '  llm-3f2a  ' },
      { backendName: 'Test' },
    )
    expect(request.threadId).toBe('llm-3f2a')
    expect(request.prompt).toBe('And the third one?')
  })

  it('adds new attachments to the follow-up turn', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'call-llm-thread-'))
    try {
      const file = join(dir, 'extra.txt')
      await writeFile(file, 'one more fact', 'utf8')
      const request = await buildCallLlmRequest(
        { prompt: 'Compare with that', attachments: [file], thread: 'llm-3f2a' },
        { backendName: 'Test', sessionPath: dir },
      )
      expect(request.threadId).toBe('llm-3f2a')
      expect(request.prompt).toContain('one more fact')
      expect(request.prompt).toContain('Compare with that')
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('refuses an empty handle', async () => {
    await expect(
      buildCallLlmRequest({ prompt: 'hi', thread: '   ' }, { backendName: 'Test' }),
    ).rejects.toThrow('thread must be a non-empty handle')
  })
})

describe('createLLMTool thread wiring', () => {
  function buildTool(queryFn: (req: LLMQueryRequest) => Promise<LLMQueryResult>, imageModel?: string) {
    return createLLMTool({
      sessionId: 'test-session',
      getQueryFn: () => queryFn,
      ...(imageModel ? { getImageModel: () => imageModel } : {}),
    })
  }

  function args(overrides: Partial<Parameters<ReturnType<typeof buildTool>['handler']>[0]>) {
    return {
      prompt: 'x',
      attachments: undefined,
      systemPrompt: undefined,
      maxTokens: undefined,
      temperature: undefined,
      outputFormat: undefined,
      outputSchema: undefined,
      thread: undefined,
      ...overrides,
    }
  }

  it('shows the handle from the backend result at the end of the output', async () => {
    const tool = buildTool(async () => ({ text: 'An answer.', threadId: 'llm-3f2a' }))
    const resp = await tool.handler(args({ prompt: 'First question' }), {})
    const text = (resp.content[0] as { text: string }).text
    expect(text).toBe('An answer.\n\n— thread llm-3f2a')
  })

  it('passes thread through and lets the thread keep its model (no model override)', async () => {
    const seen: LLMQueryRequest[] = []
    const tool = buildTool(async (request) => {
      seen.push(request)
      return { text: 'Follow-up answer.', threadId: request.threadId }
    })
    await tool.handler(args({ prompt: 'Follow-up' , thread: 'llm-3f2a' }), {})
    expect(seen[0]!.threadId).toBe('llm-3f2a')
    expect(seen[0]!.model).toBeUndefined()
  })

  it('a one-shot call still picks the summarization model and sends no threadId', async () => {
    const seen: LLMQueryRequest[] = []
    const tool = buildTool(async (request) => {
      seen.push(request)
      return { text: 'ok' }
    })
    await tool.handler(args({ prompt: 'One-shot' }), {})
    expect(seen[0]!.threadId).toBeUndefined()
    expect(seen[0]!.model).toBeDefined()
  })

  it('a follow-up that adds a picture routes to the vision model and keeps the thread', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'call-llm-thread-img-'))
    try {
      const image = join(dir, 'shot.png')
      await writeFile(image, Buffer.from([0x89, 0x50, 0x4e, 0x47]))
      const seen: LLMQueryRequest[] = []
      const tool = buildTool(
        async (request) => {
          seen.push(request)
          return { text: 'Saw it.', threadId: request.threadId }
        },
        'vision-1',
      )
      await tool.handler(
        args({ prompt: 'What changed?', attachments: [image], thread: 'llm-3f2a' }),
        {},
      )
      expect(seen[0]!.model).toBe('vision-1')
      expect(seen[0]!.threadId).toBe('llm-3f2a')
      expect(seen[0]!.images).toHaveLength(1)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe('persisted thread files', () => {
  it('makes opaque handles', () => {
    expect(newLlmThreadId()).toMatch(/^llm-[0-9a-f]{8}$/)
  })

  it('round-trips an answer node and its frozen turn, and detects a tampered turn', async () => {
    const root = mkdtempSync(join(tmpdir(), 'thread-store-'))
    try {
      const turn = { user: [{ type: 'text', text: 'context' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAA' } }], assistant: 'answer' }
      const ref = await writeLlmThreadTurn(root, 'media-1234abcd', turn)
      await writeLlmThreadManifest(root, {
        version: 1,
        id: 'media-1234abcd',
        parentId: 'media-root0000',
        engine: 'omni',
        createdAt: 1,
        turn: ref,
      })
      const manifest = await loadLlmThreadManifest(root, 'media-1234abcd')
      expect(manifest?.parentId).toBe('media-root0000')
      expect(manifest?.turn).toEqual(ref)
      expect(await readLlmThreadTurn(root, 'media-1234abcd', ref)).toEqual(turn)

      // Flipping one byte of the stored file must be reported, not silently replayed.
      const turnFile = join(root, 'media-1234abcd', ref.file)
      const bytes = readFileSync(turnFile)
      bytes[Math.floor(bytes.length / 2)]! ^= 0xff
      writeFileSync(turnFile, bytes)
      expect(await readLlmThreadTurn(root, 'media-1234abcd', ref)).toBeUndefined()
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('keeps a saved node regardless of how long it sat idle', async () => {
    const root = mkdtempSync(join(tmpdir(), 'thread-store-'))
    try {
      await writeLlmThreadManifest(root, {
        version: 1,
        id: 'llm-aaaaaaa1',
        engine: 'claude',
        createdAt: 1,
        sdkSessionId: 'sdk-1',
        systemPrompt: 'p',
      })
      expect(await loadLlmThreadManifest(root, 'llm-aaaaaaa1')).toBeDefined()
      expect(await loadLlmThreadManifest(root, 'llm-missing')).toBeUndefined()
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('refuses handles and turn files that could escape the thread folder', async () => {
    expect(isSafeLlmThreadId('../etc')).toBe(false)
    expect(isSafeLlmThreadId('llm-3f2a1b2c')).toBe(true)
    const root = mkdtempSync(join(tmpdir(), 'thread-store-'))
    try {
      expect(await loadLlmThreadManifest(root, '../escape')).toBeUndefined()
      expect(
        await readLlmThreadTurn(root, 'media-1234abcd', {
          file: '../thread.json',
          bytes: 0,
          sha256: '',
        }),
      ).toBeUndefined()
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
