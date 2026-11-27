import { describe, expect, it } from 'bun:test'
import { MediaFailure, generateMedia, type MediaChannel } from '../index.ts'

const channel: MediaChannel = {
  id: 'relay',
  name: '中转',
  protocol: 'openai-image',
  baseUrl: 'https://api.test/v1',
  apiKey: 'k',
  kind: 'image',
  models: ['image-1'],
  defaultModel: 'image-1',
  options: { size: ['1024x1024', '1024x1536'], ratio: ['16:9', '9:16'] },
}

describe('a synchronous request is checked before it is sent', () => {
  it('refuses a ratio the channel does not offer without calling the provider', async () => {
    let called = false
    const fetchImpl = (async () => {
      called = true
      return new Response('{}')
    }) as unknown as typeof fetch

    try {
      await generateMedia({
        channel,
        prompt: 'a wave',
        params: { ratio: '4:3' },
        fetch: fetchImpl,
      })
      throw new Error('expected the request to be refused')
    } catch (error) {
      expect(error).toBeInstanceOf(MediaFailure)
      expect((error as MediaFailure).code).toBe('invalid_request')
      expect((error as MediaFailure).field).toBe('ratio')
    }
    expect(called).toBe(false)
  })

  it('accepts a size the channel offered and reaches the provider', async () => {
    let called = false
    const fetchImpl = (async () => {
      called = true
      return new Response(
        JSON.stringify({ data: [{ b64_json: Buffer.from('png').toString('base64') }] }),
        { headers: { 'content-type': 'application/json' } },
      )
    }) as unknown as typeof fetch

    const result = await generateMedia({
      channel,
      prompt: 'a wave',
      params: { size: '1024x1024' },
      fetch: fetchImpl,
    })

    expect(called).toBe(true)
    expect(result.bytes.byteLength).toBeGreaterThan(0)
  })

  it('sends a size outside the suggestions, because a size list is open', async () => {
    let called = false
    const fetchImpl = (async () => {
      called = true
      return new Response(
        JSON.stringify({ data: [{ b64_json: Buffer.from('png').toString('base64') }] }),
        { headers: { 'content-type': 'application/json' } },
      )
    }) as unknown as typeof fetch

    await generateMedia({
      channel,
      prompt: 'a wave',
      params: { size: '2048x2048' },
      fetch: fetchImpl,
    })

    expect(called).toBe(true)
  })
})

describe('a voice the vendor wants in the path', () => {
  it('fills the path segment from the chosen voice and keeps it out of the body', async () => {
    const seen: { url?: string; body?: Record<string, unknown> } = {}
    const line =
      [
        JSON.stringify({
          event: 'audio',
          audio: Buffer.from(new Uint8Array([0x49, 0x44, 0x33, 1, 2, 3, 4, 5, 6, 7, 8, 9])).toString('base64'),
        }),
        JSON.stringify({ event: 'final', is_final: true }),
      ].join('\n') + '\n'
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      seen.url = url
      seen.body = JSON.parse(String(init?.body)) as Record<string, unknown>
      return new Response(new TextEncoder().encode(line), {
        status: 200,
        headers: { 'content-type': 'text/plain' },
      })
    }) as unknown as typeof fetch

    const tts: MediaChannel = {
      id: 'tts3',
      name: '豆包 3.0',
      protocol: 'openai-image',
      baseUrl: 'https://voice.test',
      apiKey: 'k',
      kind: 'tts',
      submitPath: '/api/v3/text-to-speech/{voice}/streaming',
      bodyShape: 'volcengine-tts-3',
      responseShape: 'jsonl',
      models: ['doubao-seed-tts-3.0'],
      defaultModel: 'doubao-seed-tts-3.0',
      paramSpecs: [
        {
          key: 'voice',
          type: 'select',
          options: ['multi_female_tuanzi_v3_uranus_bigtts'],
          default: 'multi_female_tuanzi_v3_uranus_bigtts',
          allowCustom: true,
        },
      ],
    }

    const result = await generateMedia({ channel: tts, prompt: '你好', fetch: fetchImpl })

    expect(seen.url).toBe(
      'https://voice.test/api/v3/text-to-speech/multi_female_tuanzi_v3_uranus_bigtts/streaming',
    )
    expect(seen.body?.text).toBe('你好')
    expect(seen.body?.model_id).toBe('doubao-seed-tts-3.0')
    expect(seen.body).not.toHaveProperty('voice')
    expect(result.bytes.byteLength).toBeGreaterThan(0)
  })
})
