import { describe, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  askOmniModel,
  evaluateUnderstandCapabilities,
  omniPayloadProblem,
  pickVisionConnection,
  OMNI_MAX_AUDIO_BYTES,
  OMNI_MAX_MEDIA_BASE64_BYTES,
} from '../workspace-model.ts'

const connections = [
  { slug: 'a', models: [{ id: 'text-only', supportsImages: false }] },
  { slug: 'b', models: [{ id: 'vision', supportsImages: true }] },
  { slug: 'c', models: [{ id: 'other' }] },
]

describe('which model answers a picture question', () => {
  test('a named connection wins even if it cannot see', () => {
    expect(pickVisionConnection(connections, 'c')?.slug).toBe('c')
  })

  test('otherwise the first that says it can see images', () => {
    expect(pickVisionConnection(connections)?.slug).toBe('b')
  })

  test('a declared vision model counts as able to see', () => {
    expect(
      pickVisionConnection([
        connections[0]!,
        { slug: 'd', visionModel: 'vision-1', models: [{ id: 'vision-1' }] },
      ])?.slug,
    ).toBe('d')
  })

  test('with nothing that can see, the first connection is still better than nothing', () => {
    expect(pickVisionConnection([connections[0]!, connections[2]!])?.slug).toBe('a')
  })

  test('no connections at all is null, not a crash', () => {
    expect(pickVisionConnection([])).toBeNull()
  })
})

describe('what understand can do', () => {
  test('a configured model carries the modalities it declares', () => {
    expect(
      evaluateUnderstandCapabilities({ omni: true, audio: true, images: true, asr: false }),
    ).toEqual({ omni: true, audio: true, images: true, asr: false })
  })

  test('a modality does not outlive the model that carries it', () => {
    // No chat connection can stand in for the multimodal model.
    expect(
      evaluateUnderstandCapabilities({ omni: false, audio: true, images: true, asr: true }),
    ).toMatchObject({ omni: false, audio: false, images: false })
  })

  test('an image-only model does not claim to hear', () => {
    expect(
      evaluateUnderstandCapabilities({ omni: true, audio: false, images: true, asr: true }).audio,
    ).toBe(false)
  })
})

describe('how much media one omni request may carry', () => {
  test('an audio over the ceiling is refused', () => {
    expect(omniPayloadProblem({ audioBytes: OMNI_MAX_AUDIO_BYTES + 1 })).toContain('音频')
  })

  test('a soundtrack at the ceiling is accepted', () => {
    expect(omniPayloadProblem({ audioBytes: OMNI_MAX_AUDIO_BYTES })).toBeUndefined()
  })

  test('an image whose base64 string is over 10 MB is refused', () => {
    expect(
      omniPayloadProblem({ largestImageChars: OMNI_MAX_MEDIA_BASE64_BYTES + 1 }),
    ).toContain('单张图片')
  })

  test('the combined base64 body stays under the request ceiling', () => {
    // A soundtrack at the media ceiling is already a 10 MB string; 55 MB of images no longer fits.
    expect(
      omniPayloadProblem({ audioBytes: OMNI_MAX_AUDIO_BYTES, imageChars: 55 * 1024 * 1024 }),
    ).toContain('媒体合计')
  })

  test('a small soundtrack with a prompt passes', () => {
    expect(
      omniPayloadProblem({ audioBytes: 5 * 1024 * 1024, instructionChars: 200 }),
    ).toBeUndefined()
  })

  test('a provider with a larger budget accepts what the strictest one refuses', () => {
    const audio = { audioBytes: 20 * 1024 * 1024 }
    // No limits passed: the strictest budget (DashScope) refuses it.
    expect(omniPayloadProblem(audio)).toContain('音频')
    // Ark's own budget takes it.
    expect(
      omniPayloadProblem(audio, {
        mediaBase64Bytes: 50 * 1024 * 1024,
        audioBytes: 25 * 1024 * 1024,
        maxAudioMs: 120 * 60_000,
        bodyBytes: 64 * 1024 * 1024,
      }),
    ).toBeUndefined()
  })
})

describe('how the soundtrack is sent', () => {
  const ask = async (audioDataUri: boolean) => {
    let body: { messages?: Array<{ content?: Array<{ type?: string; input_audio?: { data?: string; format?: string } }> }> }
      | undefined
    await askOmniModel({
      instruction: 'What is said?',
      audio: { data: new Uint8Array([1, 2, 3]), format: 'mp3' },
      audioDataUri,
      endpoint: { baseUrl: 'http://127.0.0.1:9/v1/chat/completions', apiKey: '', model: 'm' },
      fetchImpl: (async (_url: string, init?: { body?: string }) => {
        body = JSON.parse(String(init?.body))
        return { ok: true, json: async () => ({ choices: [{ message: { content: 'ok' } }] }) }
      }) as unknown as typeof fetch,
    })
    return body!.messages![0]!.content!.find((part) => part.type === 'input_audio')!.input_audio!
  }

  test('Ark’s Chat API takes the bare base64 string', async () => {
    expect(await ask(false)).toEqual({ data: 'AQID', format: 'mp3' })
  })

  test('DashScope’s compatible mode takes a data URI', async () => {
    expect(await ask(true)).toEqual({ data: 'data:audio/mpeg;base64,AQID', format: 'mp3' })
  })
})

describe('how a frame is sent', () => {
  test('its moment is a text part right before the picture', async () => {
    let body:
      | { messages?: Array<{ content?: Array<{ type?: string; text?: string; image_url?: { url?: string } }> }> }
      | undefined

    const answer = await askOmniModel({
      instruction: 'What happens?',
      images: [
        { url: 'data:image/jpeg;base64,AAA', atMs: 0 },
        { url: 'data:image/jpeg;base64,BBB', atMs: 2_400 },
      ],
      endpoint: { baseUrl: 'http://127.0.0.1:9/v1/chat/completions', apiKey: '', model: 'm' },
      fetchImpl: (async (_url: string, init?: { body?: string }) => {
        body = JSON.parse(String(init?.body))
        return { ok: true, json: async () => ({ choices: [{ message: { content: 'ok' } }] }) }
      }) as unknown as typeof fetch,
    })

    expect(answer.ok).toBe(true)
    const content = body!.messages![0]!.content!
    // text, 0.0 second + picture, 2.4 second + picture
    expect(content.map((part) => part.type)).toEqual(['text', 'text', 'image_url', 'text', 'image_url'])
    // A picture keeps its `data:` URI — only `input_audio.data` is provider-dependent.
    expect(content.filter((part) => part.type === 'image_url').map((part) => part.image_url!.url)).toEqual([
      'data:image/jpeg;base64,AAA',
      'data:image/jpeg;base64,BBB',
    ])
    expect(content.map((part) => part.text).filter(Boolean)).toEqual([
      'What happens?',
      '0.0 second',
      '2.4 second',
    ])
  })

  test('the question rides last, after the media, so the prefix stays identical across questions', async () => {
    const bodies: Array<{ messages?: Array<{ content?: Array<{ type?: string; text?: string; image_url?: { url?: string } }> }> }> = []
    const ask = async (question: string) => {
      await askOmniModel({
        instruction: 'The recording is 5s long.',
        question,
        images: [{ url: 'data:image/jpeg;base64,AAA', atMs: 0 }],
        endpoint: { baseUrl: 'http://127.0.0.1:9/v1/chat/completions', apiKey: '', model: 'm' },
        fetchImpl: (async (_url: string, init?: { body?: string }) => {
          bodies.push(JSON.parse(String(init?.body)))
          return { ok: true, json: async () => ({ choices: [{ message: { content: 'ok' } }] }) }
        }) as unknown as typeof fetch,
      })
    }

    await ask('What happens?')
    await ask('Who is on screen?')

    const first = bodies[0]!.messages![0]!.content!
    const second = bodies[1]!.messages![0]!.content!
    // [stable context, 0.0 second, picture, question]
    expect(first.map((part) => part.type)).toEqual(['text', 'text', 'image_url', 'text'])
    expect(first.at(-1)).toEqual({ type: 'text', text: 'What happens?' })
    expect(second.at(-1)).toEqual({ type: 'text', text: 'Who is on screen?' })
    // Everything in front of the question is byte-identical.
    expect(second.slice(0, -1)).toEqual(first.slice(0, -1))
  })
})

describe('following up on an omni thread', () => {
  const endpoint = { baseUrl: 'http://127.0.0.1:9/v1/chat/completions', apiKey: '', model: 'm' }

  test('each answer is a new node; continuing from an earlier one branches', async () => {
    const threadRoot = mkdtempSync(join(tmpdir(), 'omni-threads-'))
    try {
      const bodies: Array<{ messages?: Array<{ role?: string; content?: unknown }> }> = []
      const fetchImpl = (async (_url: string, init?: { body?: string }) => {
        bodies.push(JSON.parse(String(init?.body)))
        return {
          ok: true,
          json: async () => ({ choices: [{ message: { content: `answer ${bodies.length}` } }] }),
        }
      }) as unknown as typeof fetch

      const first = await askOmniModel({
        instruction: 'The recording is 5s long.',
        question: 'What happens?',
        images: [{ url: 'data:image/jpeg;base64,AAAA', atMs: 0 }],
        audio: { data: new Uint8Array([1, 2, 3]), format: 'mp3' },
        endpoint,
        threadRoot,
        fetchImpl,
      })
      expect(first.ok).toBe(true)
      expect(first.threadId).toMatch(/^media-[0-9a-f]{8}$/)
      // The exchange was persisted as an immutable node: protocol-neutral parts with raw base64
      // payloads, not a provider-shaped wire body.
      const firstNodeDir = join(threadRoot, first.threadId!)
      expect(readdirSync(firstNodeDir).sort()).toEqual(['thread.json', 'turn.json'])
      const firstTurnRaw = readFileSync(join(firstNodeDir, 'turn.json'), 'utf8')
      expect(firstTurnRaw).not.toContain('data:image/')
      expect(firstTurnRaw).not.toContain('image_url')
      expect(firstTurnRaw).toContain('"kind":"image"')
      expect(firstTurnRaw).toContain('"data":"AAAA"')
      expect(firstTurnRaw).toContain('"kind":"audio"')
      expect(firstTurnRaw).toContain('"data":"AQID"')
      const firstManifestRaw = readFileSync(join(threadRoot, first.threadId!, 'thread.json'), 'utf8')
      expect(JSON.parse(firstManifestRaw).parentId).toBeUndefined()

      // A follow-up only knows the parent handle and the thread root — lineage comes from disk.
      const followUp = await askOmniModel({
        instruction: '',
        question: 'Who is on screen?',
        threadId: first.threadId!,
        endpoint,
        threadRoot,
        fetchImpl,
      })
      expect(followUp.ok).toBe(true)
      expect(followUp.threadId).toBeTruthy()
      expect(followUp.threadId).not.toBe(first.threadId)
      expect(followUp.text).toBe('answer 2')
      expect(
        JSON.parse(readFileSync(join(threadRoot, followUp.threadId!, 'thread.json'), 'utf8')).parentId,
      ).toBe(first.threadId)

      const firstMessages = bodies[0]!.messages!
      const secondMessages = bodies[1]!.messages!
      // [earlier user turn (frozen), earlier answer, new question]
      expect(secondMessages).toHaveLength(3)
      expect(secondMessages[0]).toEqual(firstMessages[0])
      expect(secondMessages[1]).toEqual({ role: 'assistant', content: 'answer 1' })
      expect(secondMessages[2]).toEqual({
        role: 'user',
        content: [{ type: 'text', text: 'Who is on screen?' }],
      })
      // The prefix in front of the new question is byte-identical to the first request.
      expect(JSON.stringify(secondMessages.slice(0, 2))).toBe(
        JSON.stringify([
          firstMessages[0],
          { role: 'assistant', content: 'answer 1' },
        ]),
      )

      // Branch: continuing from the first answer again creates a sibling node; the earlier
      // branch and the parent stay exactly as they were.
      const branch = await askOmniModel({
        instruction: '',
        question: 'What colour is it?',
        threadId: first.threadId!,
        endpoint,
        threadRoot,
        fetchImpl,
      })
      expect(branch.ok).toBe(true)
      expect(branch.threadId).not.toBe(first.threadId)
      expect(branch.threadId).not.toBe(followUp.threadId)
      expect(
        JSON.parse(readFileSync(join(threadRoot, branch.threadId!, 'thread.json'), 'utf8')).parentId,
      ).toBe(first.threadId)
      const branchMessages = bodies[2]!.messages!
      expect(branchMessages).toHaveLength(3)
      expect(branchMessages[0]).toEqual(firstMessages[0])
      expect(branchMessages[1]).toEqual({ role: 'assistant', content: 'answer 1' })
      expect(branchMessages[2]).toEqual({
        role: 'user',
        content: [{ type: 'text', text: 'What colour is it?' }],
      })
      expect(readFileSync(join(threadRoot, first.threadId!, 'thread.json'), 'utf8')).toBe(firstManifestRaw)
    } finally {
      rmSync(threadRoot, { recursive: true, force: true })
    }
  })

  test('re-wraps historical audio for a provider that wants a data URI, keeping the payload', async () => {
    const threadRoot = mkdtempSync(join(tmpdir(), 'omni-threads-'))
    try {
      const bodies: Array<{ messages?: Array<{ content?: Array<Record<string, unknown>> }> }> = []
      const fetchImpl = (async (_url: string, init?: { body?: string }) => {
        bodies.push(JSON.parse(String(init?.body)))
        return {
          ok: true,
          json: async () => ({ choices: [{ message: { content: `answer ${bodies.length}` } }] }),
        }
      }) as unknown as typeof fetch

      const first = await askOmniModel({
        instruction: 'The recording is 5s long.',
        question: 'What is said?',
        audio: { data: new Uint8Array([1, 2, 3]), format: 'mp3' },
        endpoint,
        threadRoot,
        fetchImpl,
      })
      expect(first.ok).toBe(true)
      // Ark-style provider: bare base64 in the frozen turn.
      expect(JSON.stringify(bodies[0]!.messages![0]!.content)).toContain('"data":"AQID"')

      const followUp = await askOmniModel({
        instruction: '',
        question: 'Who said it?',
        threadId: first.threadId!,
        endpoint,
        threadRoot,
        audioDataUri: true,
        fetchImpl,
      })
      expect(followUp.ok).toBe(true)
      const replayedAudio = bodies[1]!.messages![0]!.content!.find(
        (part) => part.type === 'input_audio',
      ) as { input_audio?: { data?: string; format?: string } }
      // DashScope-style provider: the wrapper changes, the base64 payload does not.
      expect(replayedAudio.input_audio?.data).toBe('data:audio/mpeg;base64,AQID')
      expect(replayedAudio.input_audio?.format).toBe('mp3')
    } finally {
      rmSync(threadRoot, { recursive: true, force: true })
    }
  })

  test('refuses an unknown handle instead of silently starting a fresh thread', async () => {
    const threadRoot = mkdtempSync(join(tmpdir(), 'omni-threads-'))
    try {
      const result = await askOmniModel({
        instruction: '',
        question: 'Anyone there?',
        threadId: 'media-deadbeef',
        endpoint,
        threadRoot,
        fetchImpl: (async () => {
          throw new Error('must not reach the provider')
        }) as unknown as typeof fetch,
      })
      expect(result.ok).toBe(false)
      expect(result.message).toContain('no longer active')
    } finally {
      rmSync(threadRoot, { recursive: true, force: true })
    }
  })
})

describe('how long an answer may be', () => {
  test('the default leaves room for a full answer, and the caller can override it', async () => {
    let body: { max_tokens?: number } | undefined
    const run = async (maxTokens?: number) => {
      await askOmniModel({
        instruction: 'What is said?',
        ...(maxTokens !== undefined ? { maxTokens } : {}),
        endpoint: { baseUrl: 'http://127.0.0.1:9/v1/chat/completions', apiKey: '', model: 'm' },
        fetchImpl: (async (_url: string, init?: { body?: string }) => {
          body = JSON.parse(String(init?.body))
          return { ok: true, json: async () => ({ choices: [{ message: { content: 'ok' } }] }) }
        }) as unknown as typeof fetch,
      })
      return body!.max_tokens
    }

    expect(await run()).toBe(4096)
    expect(await run(1024)).toBe(1024)
  })
})
