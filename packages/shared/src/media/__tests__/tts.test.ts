import { describe, expect, test } from 'bun:test'
import { synthesizeSpeech } from '../tts.ts'
import {
  BAILIAN_MODELS,
  DEFAULT_TTS_CONFIG,
  bailianVoices,
  defaultBailianVoice,
  normalizeTtsConfig,
  type TtsConfig,
} from '../tts-config.ts'

/** A minimal Volcengine streaming response: one read, then done. */
function streamResponse(lines: string[], status = 200, detail = ''): Response {
  const payload = `${lines.join('\n')}\n`
  let sent = false
  const reader = {
    read: async () => {
      if (sent) return { done: true, value: undefined }
      sent = true
      return { done: false, value: new TextEncoder().encode(payload) }
    },
  }
  return {
    ok: status >= 200 && status < 300,
    status,
    body: { getReader: () => reader },
    text: async () => detail,
  } as unknown as Response
}

const encoder = (value: unknown): string => JSON.stringify(value)

describe('synthesizeSpeech', () => {
  test('reads audio chunks and word alignment from the JSONL stream', async () => {
    const audio = Buffer.from([1, 2, 3, 4]).toString('base64')
    const response = streamResponse([
      encoder({ event: 'ready' }),
      encoder({ event: 'audio', audio }),
      encoder({
        event: 'alignment',
        text: '你好',
        words: [
          { word: '你', startTime: 0, endTime: 0.5 },
          { word: '好', startTime: 0.5, endTime: 1.2 },
        ],
      }),
      encoder({ event: 'final', is_final: true, reason: 'TTS_STREAM_FINAL_REASON_CLOSED' }),
    ])

    const result = await synthesizeSpeech({
      text: '你好',
      config: DEFAULT_TTS_CONFIG,
      apiKey: 'test-key',
      fetchImpl: (async () => response) as unknown as typeof fetch,
    })

    expect(result.ok).toBe(true)
    expect(Array.from(result.audio ?? [])).toEqual([1, 2, 3, 4])
    expect(result.duration).toBe(1.2)
    expect(result.words).toHaveLength(2)
    expect(result.facts?.voiceId).toBe(DEFAULT_TTS_CONFIG.voiceId)
  })

  test('delegates to Bailian and downloads the audio URL it returns', async () => {
    const audio = new Uint8Array([9, 8, 7])
    let body: Record<string, unknown> = {}
    const calls: string[] = []
    const fetchImpl = async (url: string, init?: RequestInit) => {
      calls.push(url)
      if (url.includes('/SpeechSynthesizer')) {
        body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              output: { audio: { url: 'https://cdn.example/out.mp3' } },
              usage: { characters: 2 },
            }),
        } as unknown as Response
      }
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => audio.buffer,
      } as unknown as Response
    }
    const config: TtsConfig = {
      ...DEFAULT_TTS_CONFIG,
      provider: 'bailian',
      workspaceId: 'ws-abc',
      region: 'cn-beijing',
      model: 'qwen-audio-3.0-tts-flash',
      voiceId: 'longanhuan_v3.6',
      language: 'zh',
    }

    const result = await synthesizeSpeech({
      text: '你好',
      config,
      apiKey: 'test-key',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })

    expect(result.ok).toBe(true)
    expect(Array.from(result.audio ?? [])).toEqual([9, 8, 7])
    expect(result.facts).toMatchObject({
      provider: 'bailian',
      model: 'qwen-audio-3.0-tts-flash',
      voiceId: 'longanhuan_v3.6',
    })
    expect(body).toMatchObject({
      model: 'qwen-audio-3.0-tts-flash',
      input: {
        text: '你好',
        voice: 'longanhuan_v3.6',
        format: 'mp3',
        sample_rate: 48_000,
        rate: 1,
        language_hints: ['zh'],
      },
    })
    expect(calls[0]).toBe(
      'https://ws-abc.cn-beijing.maas.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer',
    )
    expect(calls[1]).toBe('https://cdn.example/out.mp3')
  })

  test('plus models are offered and default to a voice they own', () => {
    expect(BAILIAN_MODELS).toContain('qwen-audio-3.1-tts-plus')
    expect(BAILIAN_MODELS).toContain('qwen-audio-3.0-tts-plus')
    for (const model of ['qwen-audio-3.1-tts-plus', 'qwen-audio-3.0-tts-plus']) {
      const voice = defaultBailianVoice(model)
      expect(bailianVoices(model).map((entry) => entry.id)).toContain(voice)
      const normalized = normalizeTtsConfig({ provider: 'bailian', model, workspaceId: 'ws' })
      expect(normalized.model).toBe(model)
      expect(normalized.voiceId).toBe(voice)
    }
  })

  test('Bailian without a workspace id is refused in words', async () => {
    const result = await synthesizeSpeech({
      text: '你好',
      config: { ...DEFAULT_TTS_CONFIG, provider: 'bailian' },
      apiKey: 'test-key',
    })
    expect(result.ok).toBe(false)
    expect(result.message).toContain('WorkspaceId')
  })

  test('an OpenAI-compatible endpoint posts JSON and returns audio bytes without a key', async () => {
    const audio = new Uint8Array([4, 5, 6])
    let seenUrl = ''
    let seenHeaders: Record<string, string> | undefined
    let seenBody: unknown
    const fetchImpl = async (url: string, init?: RequestInit) => {
      seenUrl = url
      seenHeaders = init?.headers as Record<string, string>
      seenBody = init?.body
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => audio.buffer,
      } as unknown as Response
    }
    const config: TtsConfig = {
      ...DEFAULT_TTS_CONFIG,
      provider: 'openai',
      baseUrl: 'http://127.0.0.1:8000/v1',
      model: 'tts-1',
      voiceId: 'alloy',
    }

    const result = await synthesizeSpeech({
      text: '你好',
      config,
      apiKey: null,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })

    expect(result.ok).toBe(true)
    expect(Array.from(result.audio ?? [])).toEqual([4, 5, 6])
    expect(result.facts).toMatchObject({ provider: 'openai', model: 'tts-1', voiceId: 'alloy' })
    expect(seenUrl).toBe('http://127.0.0.1:8000/v1/audio/speech')
    expect(seenHeaders?.Authorization).toBeUndefined()
    const body = JSON.parse(String(seenBody)) as Record<string, unknown>
    expect(body).toMatchObject({
      model: 'tts-1',
      input: '你好',
      voice: 'alloy',
      response_format: 'mp3',
      speed: 1,
    })
  })

  test('Volcengine request pins the 82-tag tier and keeps the voice settings', async () => {
    const audio = Buffer.from([1, 2]).toString('base64')
    let seenBody: Record<string, unknown> = {}
    const fetchImpl = async (_url: string, init?: RequestInit) => {
      seenBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
      return streamResponse([
        encoder({ event: 'ready' }),
        encoder({ event: 'audio', audio }),
        encoder({ event: 'final', is_final: true, reason: 'TTS_STREAM_FINAL_REASON_CLOSED' }),
      ])
    }

    const result = await synthesizeSpeech({
      text: '你好',
      speed: 1.2,
      instructions: ['温柔自然'],
      config: DEFAULT_TTS_CONFIG,
      apiKey: 'test-key',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })

    expect(result.ok).toBe(true)
    expect(seenBody).toMatchObject({
      text: '你好',
      model_id: 'doubao-seed-tts-3.0',
      enable_subtitle: true,
      output_format: { format: 'mp3', sample_rate: 48_000, bit_rate: 160_000 },
      voice_settings: { speed: 1.2, instructions: ['温柔自然'], fidelity_boost: false },
    })
  })

  test('a missing key is named in words before any request is made', async () => {
    const result = await synthesizeSpeech({
      text: '你好',
      config: DEFAULT_TTS_CONFIG,
      apiKey: null,
    })
    expect(result.ok).toBe(false)
    expect(result.message).toContain('API Key')
  })

  test('an HTTP error carries the provider’s own sentence', async () => {
    const response = streamResponse(
      [encoder({ event: 'error', error: { message: 'invalid voice id' } })],
      400,
      JSON.stringify({ event: 'error', error: { message: 'invalid voice id' } }),
    )
    const result = await synthesizeSpeech({
      text: '你好',
      config: DEFAULT_TTS_CONFIG,
      apiKey: 'test-key',
      fetchImpl: (async () => response) as unknown as typeof fetch,
    })
    expect(result.ok).toBe(false)
    expect(result.message).toContain('invalid voice id')
  })

  test('empty text is refused without spending a request', async () => {
    const result = await synthesizeSpeech({ text: '   ', apiKey: 'test-key' })
    expect(result.ok).toBe(false)
    expect(result.message).toContain('no text')
  })
})
