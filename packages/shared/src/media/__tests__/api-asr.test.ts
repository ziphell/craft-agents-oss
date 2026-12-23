import { describe, expect, test } from 'bun:test'
import {
  transcribeMinimaxOverApi,
  transcribeOpenAiOverApi,
  transcribeQwenOverApi,
} from '../providers/api-asr.ts'
import { MediaFailure } from '../types.ts'

type Init = { headers?: Record<string, string>; body?: unknown }

const bytes = new Uint8Array([1, 2, 3])

const json = (body: unknown, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json', ...headers },
  })

describe('OpenAI-compatible speech to text', () => {
  test('takes the file as multipart, reads verbose segments, and sends no key when there is none', async () => {
    let sent: FormData | undefined
    let auth: string | undefined
    const fetchImpl = (async (_url: string, init?: Init) => {
      sent = init?.body as FormData
      auth = init?.headers?.Authorization
      return json({
        text: '你好。再见。',
        duration: 1.8,
        segments: [
          { start: 0, end: 0.9, text: '你好。' },
          { start: 0.9, end: 1.8, text: '再见。' },
        ],
      })
    }) as unknown as typeof fetch

    const result = await transcribeOpenAiOverApi({
      baseUrl: 'http://127.0.0.1:8080',
      apiKey: '',
      bytes,
      mimeType: 'audio/wav',
      fileName: 'a.wav',
      language: 'zh',
      fetch: fetchImpl,
    })

    expect(auth).toBeUndefined()
    expect(sent?.get('model')).toBe('whisper-1')
    expect(sent?.get('response_format')).toBe('verbose_json')
    expect(sent?.get('language')).toBe('zh')
    expect(result.text).toBe('你好。再见。')
    expect(result.utterances).toEqual([
      { startMs: 0, endMs: 900, text: '你好。' },
      { startMs: 900, endMs: 1800, text: '再见。' },
    ])
    expect(result.durationMs).toBe(1800)
    expect(result.via).toBe('openai-asr')
  })

  test('sends the key when one was configured', async () => {
    let auth = ''
    const fetchImpl = (async (_url: string, init?: Init) => {
      auth = init?.headers?.Authorization ?? ''
      return json({ text: 'x' })
    }) as unknown as typeof fetch

    await transcribeOpenAiOverApi({
      baseUrl: 'https://asr.test',
      apiKey: 'k',
      auth: { header: 'Authorization', prefix: 'Bearer ' },
      bytes,
      mimeType: 'audio/wav',
      fileName: 'a.wav',
      fetch: fetchImpl,
    })

    expect(auth).toBe('Bearer k')
  })

  test('a base that already ends in /v1 does not double the segment', async () => {
    let seen = ''
    const fetchImpl = (async (url: string) => {
      seen = String(url)
      return json({ text: 'x' })
    }) as unknown as typeof fetch

    await transcribeOpenAiOverApi({
      baseUrl: 'https://api.openai.com/v1/',
      apiKey: 'k',
      bytes,
      mimeType: 'audio/wav',
      fileName: 'a.wav',
      fetch: fetchImpl,
    })

    expect(seen).toBe('https://api.openai.com/v1/audio/transcriptions')
  })

  test('names the server error instead of reporting an empty transcript', async () => {
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ error: { message: 'model is required' } }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      })) as unknown as typeof fetch

    const error = await transcribeOpenAiOverApi({
      baseUrl: 'https://asr.test',
      apiKey: '',
      bytes,
      mimeType: 'audio/wav',
      fileName: 'a.wav',
      fetch: fetchImpl,
    }).catch((reason) => reason)

    expect(error).toBeInstanceOf(MediaFailure)
    expect(error.retryable).toBe(false)
    expect(error.message).toContain('model is required')
  })
})

describe('MiniMax speech to text', () => {
  test('uploads the file as multipart, sends the language header, and reads speakers and clocks', async () => {
    let seenUrl = ''
    let seenHeaders: Record<string, string> | undefined
    let form: FormData | undefined
    const fetchImpl = (async (url: string, init?: Init) => {
      seenUrl = String(url)
      seenHeaders = init?.headers
      form = init?.body as FormData
      return json({
        text: '嘎嘎会，可以，这把稳了。来检查一下，读下题。',
        duration: 12.744,
        n_speakers: 2,
        segments: [
          { id: 0, start: 0.1, end: 1.66, speaker: 'S1', text: '嘎嘎会，可以，这把稳了。' },
          { id: 1, start: 2, end: 6.1, speaker: 'S2', text: '来检查一下，读下题。' },
        ],
      })
    }) as unknown as typeof fetch

    const result = await transcribeMinimaxOverApi({
      baseUrl: 'https://api.minimax.cn',
      apiKey: 'k',
      language: 'zh',
      bytes,
      fileName: 'a.wav',
      mimeType: 'audio/wav',
      fetch: fetchImpl,
    })

    expect(seenUrl).toBe('https://api.minimax.cn/v1/speech_to_text')
    expect(seenHeaders?.Authorization).toBe('Bearer k')
    expect(seenHeaders?.language).toBe('zh')
    expect(form?.get('model')).toBe('asr-1.0')
    expect(form?.get('response_format')).toBe('verbose_json')
    expect(form?.get('file')).toBeInstanceOf(Blob)
    expect(result.text).toBe('嘎嘎会，可以，这把稳了。来检查一下，读下题。')
    expect(result.utterances).toEqual([
      { startMs: 100, endMs: 1660, text: '嘎嘎会，可以，这把稳了。', speaker: 'S1' },
      { startMs: 2000, endMs: 6100, text: '来检查一下，读下题。', speaker: 'S2' },
    ])
    expect(result.durationMs).toBe(12744)
    expect(result.via).toBe('minimax-asr')
    expect(result.silent).toBe(false)
  })

  test('omits the language header for auto and accepts a base that ends in /v1 or the full endpoint', async () => {
    const urls: string[] = []
    let seenHeaders: Record<string, string> | undefined
    const fetchImpl = (async (url: string, init?: Init) => {
      urls.push(String(url))
      seenHeaders = init?.headers
      return json({ text: 'x', duration: 1 })
    }) as unknown as typeof fetch

    for (const baseUrl of [
      'https://api.minimax.cn/v1',
      'https://api.minimax.cn/v1/speech_to_text',
    ]) {
      await transcribeMinimaxOverApi({
        baseUrl,
        apiKey: 'k',
        language: 'auto',
        bytes,
        fileName: 'a.wav',
        mimeType: 'audio/wav',
        fetch: fetchImpl,
      })
    }

    expect(urls).toEqual([
      'https://api.minimax.cn/v1/speech_to_text',
      'https://api.minimax.cn/v1/speech_to_text',
    ])
    expect(seenHeaders?.language).toBeUndefined()
  })

  test('names the provider message on an error and marks a busy service retryable', async () => {
    const bad = (async () =>
      new Response(JSON.stringify({ error: { message: 'audio too long' } }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      })) as unknown as typeof fetch
    const busy = (async () =>
      new Response(JSON.stringify({ error: { message: 'busy' } }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      })) as unknown as typeof fetch

    const rejected = await transcribeMinimaxOverApi({
      baseUrl: 'https://api.minimax.cn',
      apiKey: 'k',
      bytes,
      fileName: 'a.wav',
      mimeType: 'audio/wav',
      fetch: bad,
    }).catch((reason) => reason)
    const throttled = await transcribeMinimaxOverApi({
      baseUrl: 'https://api.minimax.cn',
      apiKey: 'k',
      bytes,
      fileName: 'a.wav',
      mimeType: 'audio/wav',
      fetch: busy,
    }).catch((reason) => reason)

    expect(rejected).toBeInstanceOf(MediaFailure)
    expect(rejected.retryable).toBe(false)
    expect(rejected.message).toContain('audio too long')
    expect(throttled).toBeInstanceOf(MediaFailure)
    expect(throttled.retryable).toBe(true)
  })
})

describe('Qwen-Audio-ASR speech to text', () => {
  test('posts the audio as a JSON Data URI, collects every finished sentence from SSE, and reads the usage', async () => {
    let seenUrl = ''
    let seenHeaders: Record<string, string> | undefined
    let sent: {
      model?: string
      input?: { messages?: Array<{ content?: Array<{ input_audio?: { data?: string } }> }> }
      parameters?: Record<string, unknown>
    } | undefined
    const events = [
      {
        output: {
          sentence: { sentence_id: 1, begin_time: 120, end_time: null, text: '第一句', sentence_end: false },
          text: '第一句',
        },
      },
      {
        output: {
          sentence: { sentence_id: 1, begin_time: 120, end_time: 2000, text: '第一句。', sentence_end: true },
          text: '第一句。',
        },
      },
      {
        output: {
          sentence: { sentence_id: 2, begin_time: 2100, end_time: 4000, text: '第二句。', sentence_end: true },
          text: '第一句。第二句。',
        },
        usage: { duration: 4, input_tokens: 10, output_tokens: 5 },
      },
    ]
    const fetchImpl = (async (url: string, init?: Init) => {
      seenUrl = String(url)
      seenHeaders = init?.headers
      sent = JSON.parse(String(init?.body)) as typeof sent
      const stream = events.map((event) => `data:${JSON.stringify(event)}`).join('\n\n')
      return new Response(`${stream}\n\n`, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      })
    }) as unknown as typeof fetch

    const result = await transcribeQwenOverApi({
      baseUrl: 'https://llm-1.cn-beijing.maas.aliyuncs.com',
      apiKey: 'k',
      language: 'zh',
      bytes,
      fileName: 'a.wav',
      mimeType: 'audio/wav',
      format: 'wav',
      fetch: fetchImpl,
    })

    expect(seenUrl).toBe(
      'https://llm-1.cn-beijing.maas.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation',
    )
    expect(seenHeaders?.Authorization).toBe('Bearer k')
    expect(seenHeaders?.['X-DashScope-SSE']).toBe('enable')
    expect(sent?.model).toBe('qwen-audio-3.1-asr-flash')
    expect(sent?.input?.messages?.[0]?.content?.[0]?.input_audio?.data).toBe(
      `data:audio/wav;base64,${Buffer.from(bytes).toString('base64')}`,
    )
    expect(sent?.parameters).toEqual({ format: 'wav', language_hints: ['zh'] })
    expect(result.text).toBe('第一句。第二句。')
    expect(result.utterances).toEqual([
      { startMs: 120, endMs: 2000, text: '第一句。' },
      { startMs: 2100, endMs: 4000, text: '第二句。' },
    ])
    expect(result.durationMs).toBe(4000)
    expect(result.via).toBe('qwen-asr')
    expect(result.silent).toBe(false)
  })

  test('reads a whole-JSON answer with speaker labels and sends the diarization switch instead of a hint', async () => {
    let sent: { parameters?: Record<string, unknown> } | undefined
    const fetchImpl = (async (_url: string, init?: Init) => {
      sent = JSON.parse(String(init?.body)) as typeof sent
      return json({
        output: {
          text: '你好。再见。',
          sentences: [
            { sentence_id: 1, begin_time: 0, end_time: 1000, text: '你好。', speaker_id: 0 },
            { sentence_id: 2, begin_time: 1000, end_time: 1900, text: '再见。', speaker_id: 1 },
          ],
        },
        usage: { duration: 1.9 },
      })
    }) as unknown as typeof fetch

    const result = await transcribeQwenOverApi({
      baseUrl: 'https://llm-1.cn-beijing.maas.aliyuncs.com',
      apiKey: 'k',
      language: 'zh',
      speakerDiarization: true,
      keepDialect: true,
      bytes,
      fileName: 'a.wav',
      mimeType: 'audio/wav',
      format: 'wav',
      sampleRate: 16000,
      fetch: fetchImpl,
    })

    expect(sent?.parameters).toEqual({
      format: 'wav',
      sample_rate: '16000',
      speaker_diarization_enabled: true,
      keep_dialect: true,
    })
    expect(result.utterances).toEqual([
      { startMs: 0, endMs: 1000, text: '你好。', speaker: 'S1' },
      { startMs: 1000, endMs: 1900, text: '再见。', speaker: 'S2' },
    ])
    expect(result.durationMs).toBe(1900)
  })

  test('names the rejection, marks throttling retryable, and catches an error inside a 200 body', async () => {
    const rejecting = (async () =>
      new Response(JSON.stringify({ code: 'InvalidParameter', message: 'format mismatch' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      })) as unknown as typeof fetch
    const busy = (async () =>
      new Response(JSON.stringify({ message: 'too many requests' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      })) as unknown as typeof fetch
    const errorInBody = (async () =>
      json({ code: 'InvalidApiKey', message: 'bad key' })) as unknown as typeof fetch

    const rejected = await transcribeQwenOverApi({
      baseUrl: 'https://qwen.test',
      apiKey: 'k',
      bytes,
      fileName: 'a.wav',
      mimeType: 'audio/wav',
      format: 'wav',
      fetch: rejecting,
    }).catch((reason) => reason)
    const throttled = await transcribeQwenOverApi({
      baseUrl: 'https://qwen.test',
      apiKey: 'k',
      bytes,
      fileName: 'a.wav',
      mimeType: 'audio/wav',
      format: 'wav',
      fetch: busy,
    }).catch((reason) => reason)
    const failed = await transcribeQwenOverApi({
      baseUrl: 'https://qwen.test',
      apiKey: 'k',
      bytes,
      fileName: 'a.wav',
      mimeType: 'audio/wav',
      format: 'wav',
      fetch: errorInBody,
    }).catch((reason) => reason)

    expect(rejected).toBeInstanceOf(MediaFailure)
    expect(rejected.retryable).toBe(false)
    expect(rejected.message).toContain('format mismatch')
    expect(throttled).toBeInstanceOf(MediaFailure)
    expect(throttled.retryable).toBe(true)
    expect(failed).toBeInstanceOf(MediaFailure)
    expect(failed.message).toContain('bad key')
  })
})
