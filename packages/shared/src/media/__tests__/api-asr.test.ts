import { describe, expect, test } from 'bun:test'
import {
  transcribeBailianOverApi,
  transcribeDeepseekOverApi,
  transcribeOpenAiOverApi,
} from '../providers/api-asr.ts'
import { MediaFailure } from '../types.ts'

type Init = { headers?: Record<string, string>; body?: unknown }

const bytes = new Uint8Array([1, 2, 3])

const json = (body: unknown, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json', ...headers },
  })

/** One SSE body: each event is one `data:` line. */
function sse(lines: string[]): Response {
  const payload = lines.map((line) => `data: ${line}\n\n`).join('')
  let sent = false
  const reader = {
    read: async () => {
      if (sent) return { done: true, value: undefined }
      sent = true
      return { done: false, value: new TextEncoder().encode(payload) }
    },
  }
  return {
    ok: true,
    status: 200,
    body: { getReader: () => reader },
    text: async () => payload,
  } as unknown as Response
}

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

describe('Bailian Qwen-Audio-ASR', () => {
  test('sends a Data URI and reads sentence clocks from the SSE stream', async () => {
    let seenUrl = ''
    let seen: Init = {}
    const fetchImpl = (async (url: string, init?: Init) => {
      seenUrl = url
      seen = init ?? {}
      return sse([
        JSON.stringify({
          output: {
            text: '你好。',
            sentence: {
              sentence_id: 1,
              sentence_end: true,
              begin_time: 100,
              end_time: 900,
              text: '你好。',
            },
          },
        }),
        JSON.stringify({
          output: {
            text: '你好。再见。',
            sentence: {
              sentence_id: 2,
              sentence_end: true,
              begin_time: 1000,
              end_time: 1800,
              text: '再见。',
            },
          },
          usage: { duration: 2 },
        }),
      ])
    }) as unknown as typeof fetch

    const result = await transcribeBailianOverApi({
      baseUrl: 'https://ws-abc.cn-beijing.maas.aliyuncs.com',
      apiKey: 'k',
      model: 'qwen-audio-3.1-asr-flash',
      bytes,
      fileName: 'a.wav',
      mimeType: 'audio/wav',
      format: 'wav',
      language: 'zh',
      fetch: fetchImpl,
    })

    expect(seenUrl).toContain('/api/v1/services/aigc/multimodal-generation/generation')
    expect(seen.headers?.['X-DashScope-SSE']).toBe('enable')
    expect(seen.headers?.Authorization).toBe('Bearer k')
    const body = JSON.parse(String(seen.body)) as {
      model: string
      input: { messages: Array<{ content: Array<{ input_audio: { data: string } }> }> }
    }
    expect(body.model).toBe('qwen-audio-3.1-asr-flash')
    expect(body.input.messages[0]?.content[0]?.input_audio.data.startsWith('data:audio/wav;base64,')).toBe(
      true,
    )
    expect(result.text).toBe('你好。再见。')
    expect(result.utterances).toEqual([
      { startMs: 100, endMs: 900, text: '你好。' },
      { startMs: 1000, endMs: 1800, text: '再见。' },
    ])
    expect(result.durationMs).toBe(2000)
    expect(result.via).toBe('bailian-asr')
  })
})

describe('DeepSeek recognition', () => {
  const answer = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

  const base = { baseUrl: 'https://api.deepseek.test', apiKey: 'k', bytes }

  test('uploads one file part and reads the words and the length', async () => {
    const calls: Array<{ url: string; init?: Init }> = []
    const fetchImpl = (async (url: string, init?: Init) => {
      calls.push({ url, ...(init ? { init } : {}) })
      return answer({ request_id: 'r', text: '上海今天天气怎么样？', duration_ms: 3200 })
    }) as unknown as typeof fetch

    const result = await transcribeDeepseekOverApi({ ...base, fetch: fetchImpl })

    expect(calls).toHaveLength(1)
    expect(calls[0]!.url).toBe('https://api.deepseek.test/v1/tools/asr')
    expect(calls[0]!.init?.headers).toEqual({ Authorization: 'Bearer k' })
    const form = calls[0]!.init?.body as FormData
    expect(form).toBeInstanceOf(FormData)
    expect(form.get('file')).toBeInstanceOf(Blob)
    // The endpoint takes a file and nothing else: no model id, no response_format, no language.
    expect([...form.keys()]).toEqual(['file'])
    expect(result).toEqual({ text: '上海今天天气怎么样？', durationMs: 3200 })
  })

  test('sends no Authorization header when there is no key', async () => {
    let headers: Record<string, string> | undefined
    const fetchImpl = (async (_url: string, init?: Init) => {
      headers = init?.headers
      return answer({ text: 'x' })
    }) as unknown as typeof fetch

    await transcribeDeepseekOverApi({ ...base, apiKey: '', fetch: fetchImpl })
    expect(headers).toEqual({})
  })

  test('calls a busy service retryable and a bad upload final', async () => {
    const busy = (async () => answer({ message: '服务繁忙' }, 503)) as unknown as typeof fetch
    const tooBig = (async () => answer({ error: { message: 'file too large' } }, 413)) as unknown as typeof fetch

    const retryable = await transcribeDeepseekOverApi({ ...base, fetch: busy }).catch((error) => error)
    const final = await transcribeDeepseekOverApi({ ...base, fetch: tooBig }).catch((error) => error)

    expect(retryable).toBeInstanceOf(MediaFailure)
    expect(retryable.retryable).toBe(true)
    expect(retryable.message).toContain('服务繁忙')
    expect(final.retryable).toBe(false)
    expect(final.message).toContain('file too large')
  })
})
