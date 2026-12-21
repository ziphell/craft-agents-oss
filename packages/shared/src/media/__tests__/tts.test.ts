import { describe, expect, test } from 'bun:test'
import { synthesizeSpeech } from '../tts.ts'
import {
  DEFAULT_TTS_CONFIG,
  OPENAI_TTS_DEFAULT_BASE_URL,
  VOLCENGINE_TTS_DEFAULT_BASE_URL,
  normalizeTtsConfig,
  resolveMinimaxTtsEndpoint,
  resolveOpenAiSpeechEndpoint,
  resolveVolcengineTtsEndpoint,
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

    let seenHeaders: Record<string, string> | undefined
    const result = await synthesizeSpeech({
      text: '你好',
      config: DEFAULT_TTS_CONFIG,
      apiKey: 'test-key',
      fetchImpl: (async (_url: string, init?: RequestInit) => {
        seenHeaders = init?.headers as Record<string, string>
        return response
      }) as unknown as typeof fetch,
    })

    expect(result.ok).toBe(true)
    expect(Array.from(result.audio ?? [])).toEqual([1, 2, 3, 4])
    expect(result.duration).toBe(1.2)
    expect(result.words).toHaveLength(2)
    expect(result.facts?.voiceId).toBe(DEFAULT_TTS_CONFIG.voiceId)
    expect(seenHeaders).toMatchObject({
      'Content-Type': 'application/json',
      'X-Api-Key': 'test-key',
      Authorization: 'Bearer test-key',
    })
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

  test('MiniMax posts t2a_v2 JSON, decodes hex audio and reads the length', async () => {
    let seenUrl = ''
    let seenAuth = ''
    let seenBody: Record<string, unknown> = {}
    const fetchImpl = async (url: string, init?: RequestInit) => {
      seenUrl = url
      seenAuth = new Headers(init?.headers).get('Authorization') ?? ''
      seenBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            data: { audio: '070809' },
            extra_info: { audio_length: 1500 },
            base_resp: { status_code: 0, status_msg: 'success' },
          }),
      } as unknown as Response
    }
    const config: TtsConfig = {
      ...DEFAULT_TTS_CONFIG,
      provider: 'minimax',
      model: 'speech-2.8-hd',
      voiceId: 'female-shaonv',
      speed: 1.2,
    }

    const result = await synthesizeSpeech({
      text: '你好',
      config,
      apiKey: 'k',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })

    expect(result.ok).toBe(true)
    expect(Array.from(result.audio ?? [])).toEqual([7, 8, 9])
    expect(result.duration).toBe(1.5)
    expect(result.facts).toMatchObject({
      provider: 'minimax',
      voiceId: 'female-shaonv',
      model: 'speech-2.8-hd',
    })
    expect(seenUrl).toBe('https://api.minimax.cn/v1/t2a_v2')
    expect(seenAuth).toBe('Bearer k')
    expect(seenBody).toMatchObject({
      model: 'speech-2.8-hd',
      text: '你好',
      voice_setting: { voice_id: 'female-shaonv', speed: 1.2, vol: 1, pitch: 0 },
      audio_setting: { format: 'mp3', sample_rate: 32_000, channel: 1 },
      output_format: 'hex',
    })
    // No language is guessed or passed; the provider detects it from the text.
    expect(seenBody).not.toHaveProperty('language_boost')
  })

  test('a fresh MiniMax config defaults to the cheaper speech-2.8-turbo model', () => {
    const config = normalizeTtsConfig({ provider: 'minimax' })
    expect(config.model).toBe('speech-2.8-turbo')
    expect(config.voiceId).toBe('male-qn-qingse')
  })

  test('a saved voice id outside the catalogue is kept, not reset to the default', () => {
    expect(
      normalizeTtsConfig({ provider: 'volcengine', voiceId: 'S_cloned_voice' }).voiceId,
    ).toBe('S_cloned_voice')
    expect(
      normalizeTtsConfig({ provider: 'minimax', voiceId: 'my_designed_voice' }).voiceId,
    ).toBe('my_designed_voice')
    expect(normalizeTtsConfig({ provider: 'volcengine', voiceId: '   ' }).voiceId).toBe(
      DEFAULT_TTS_CONFIG.voiceId,
    )
  })

  test('MiniMax reports a base_resp failure and accepts a custom base URL', async () => {
    let seenUrl = ''
    const fetchImpl = async (url: string) => {
      seenUrl = String(url)
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({ base_resp: { status_code: 1004, status_msg: '鉴权失败' } }),
      } as unknown as Response
    }
    const result = await synthesizeSpeech({
      text: '你好',
      config: { ...DEFAULT_TTS_CONFIG, provider: 'minimax', baseUrl: 'https://gateway.example/v1' },
      apiKey: 'k',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    expect(seenUrl).toBe('https://gateway.example/v1/t2a_v2')
    expect(result.ok).toBe(false)
    expect(result.message).toContain('鉴权失败')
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
      voice_settings: { speed: 1.2, fidelity_boost: false },
    })
    expect(seenBody.voice_settings).not.toHaveProperty('instructions')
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

  test('Volcengine uses a configured baseUrl override', async () => {
    const audio = Buffer.from([1]).toString('base64')
    let seenUrl = ''
    const fetchImpl = async (url: string) => {
      seenUrl = String(url)
      return streamResponse([
        encoder({ event: 'ready' }),
        encoder({ event: 'audio', audio }),
        encoder({ event: 'final', is_final: true, reason: 'TTS_STREAM_FINAL_REASON_CLOSED' }),
      ])
    }
    const result = await synthesizeSpeech({
      text: '你好',
      config: { ...DEFAULT_TTS_CONFIG, baseUrl: 'https://gateway.example/api/v3' },
      apiKey: 'k',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    expect(result.ok).toBe(true)
    expect(seenUrl).toBe(
      `https://gateway.example/api/v3/text-to-speech/${encodeURIComponent(DEFAULT_TTS_CONFIG.voiceId)}/streaming`,
    )
  })

})

describe('TTS endpoint resolution', () => {
  test('Volcengine accepts host, /api/v3, /text-to-speech, full endpoint and {voice}', () => {
    expect(resolveVolcengineTtsEndpoint(undefined, 'voice_1')).toBe(
      `${VOLCENGINE_TTS_DEFAULT_BASE_URL}/api/v3/text-to-speech/voice_1/streaming`,
    )
    expect(resolveVolcengineTtsEndpoint('gateway.example/api/v3/', 'voice_1')).toBe(
      'https://gateway.example/api/v3/text-to-speech/voice_1/streaming',
    )
    expect(
      resolveVolcengineTtsEndpoint('https://gateway.example/api/v3/text-to-speech', 'voice_1'),
    ).toBe('https://gateway.example/api/v3/text-to-speech/voice_1/streaming')
    expect(
      resolveVolcengineTtsEndpoint(
        'https://gateway.example/proxy/v3/text-to-speech/voice_1/streaming',
        'voice_1',
      ),
    ).toBe('https://gateway.example/proxy/v3/text-to-speech/voice_1/streaming')
    expect(
      resolveVolcengineTtsEndpoint('https://gateway.example/api/v3/text-to-speech/{voice}/streaming', 'a/b'),
    ).toBe('https://gateway.example/api/v3/text-to-speech/a%2Fb/streaming')
    expect(resolveVolcengineTtsEndpoint('http://127.0.0.1:9000', 'v')).toBe(
      'http://127.0.0.1:9000/api/v3/text-to-speech/v/streaming',
    )
  })

  test('MiniMax accepts a host, /v1 or the full endpoint', () => {
    expect(resolveMinimaxTtsEndpoint(undefined)).toBe('https://api.minimax.cn/v1/t2a_v2')
    expect(resolveMinimaxTtsEndpoint('https://gw.example')).toBe('https://gw.example/v1/t2a_v2')
    expect(resolveMinimaxTtsEndpoint('https://gw.example/v1')).toBe('https://gw.example/v1/t2a_v2')
    expect(resolveMinimaxTtsEndpoint('https://gw.example/v1/t2a_v2')).toBe(
      'https://gw.example/v1/t2a_v2',
    )
  })

  test('OpenAI accepts host, /v1, /audio, full path and adds a missing scheme', () => {
    expect(resolveOpenAiSpeechEndpoint(undefined)).toBe(
      `${OPENAI_TTS_DEFAULT_BASE_URL}/audio/speech`,
    )
    expect(resolveOpenAiSpeechEndpoint('http://127.0.0.1:8000/v1')).toBe(
      'http://127.0.0.1:8000/v1/audio/speech',
    )
    expect(resolveOpenAiSpeechEndpoint('http://127.0.0.1:8000')).toBe(
      'http://127.0.0.1:8000/v1/audio/speech',
    )
    expect(resolveOpenAiSpeechEndpoint('https://gw.example/v1/audio')).toBe(
      'https://gw.example/v1/audio/speech',
    )
    expect(resolveOpenAiSpeechEndpoint('https://gw.example/v1/audio/speech')).toBe(
      'https://gw.example/v1/audio/speech',
    )
    expect(resolveOpenAiSpeechEndpoint('127.0.0.1:8000/v1')).toBe(
      'http://127.0.0.1:8000/v1/audio/speech',
    )
  })
})
