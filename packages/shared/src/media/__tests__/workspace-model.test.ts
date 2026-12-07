import { describe, expect, test } from 'bun:test'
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
