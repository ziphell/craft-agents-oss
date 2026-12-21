import { describe, expect, test } from 'bun:test'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { executeAudioToolCommand } from '../audio-commands.ts'
import { DEFAULT_AUDIO_CONFIG, normalizeAudioConfig } from '../../media/audio-config.ts'

const jsonResponse = (payload: unknown, status = 200): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(payload),
    json: async () => payload,
  }) as unknown as Response

const audioResponse = (bytes: Uint8Array): Response =>
  ({
    ok: true,
    status: 200,
    arrayBuffer: async () => new Uint8Array(bytes).buffer,
  }) as unknown as Response

const textResponse = (text: string): Response =>
  ({
    ok: true,
    status: 200,
    text: async () => text,
  }) as unknown as Response

describe('audio_tool', () => {
  test('generate writes an mp3 and SRT and sends the mapped request', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-audio-gen-'))
    try {
      const calls: Array<{ url: string; init?: RequestInit }> = []
      const fetchImpl = async (url: string, init?: RequestInit) => {
        calls.push({ url: String(url), init })
        if (String(url).endsWith('/contents/generations')) {
          return jsonResponse({
            content: {
              audios: [{ url: 'https://cdn.example/out.mp3' }],
              subtitles: [{ format: 'srt', url: 'https://cdn.example/out.srt' }],
            },
            usage: { duration_ms: 2400, final_duration_ms: 2500 },
          })
        }
        if (String(url).endsWith('/out.mp3')) return audioResponse(new Uint8Array([1, 2, 3, 4]))
        return textResponse('1\n00:00:00,000 --> 00:00:02,500\n你好\n')
      }

      const result = await executeAudioToolCommand({
        command: [
          'generate',
          '--prompt',
          '旁白说道：“你好。”',
          '--out',
          'clip.mp3',
          '--speed',
          '1.5',
          '--loudness',
          '0.8',
          '--pitch',
          '3',
          '--sample-rate',
          '24000',
          '--srt',
        ],
        sessionWorkingDirectory: dir,
        config: DEFAULT_AUDIO_CONFIG,
        apiKey: 'ark-key',
        fetchImpl: fetchImpl as unknown as typeof fetch,
      })

      expect(result.appendReleaseHint).toBe(false)
      expect(Array.from(readFileSync(join(dir, 'clip.mp3')))).toEqual([1, 2, 3, 4])
      expect(readFileSync(join(dir, 'clip.srt'), 'utf8')).toContain('你好')
      expect(result.output).toContain('2.50s')
      expect(result.output).toContain('SRT:')

      const post = calls.find((call) => call.url.endsWith('/contents/generations'))!
      expect(post.url).toBe('https://ark.cn-beijing.volces.com/api/v3/contents/generations')
      expect((post.init?.headers as Record<string, string>).Authorization).toBe('Bearer ark-key')
      const body = JSON.parse(String(post.init?.body)) as Record<string, unknown>
      expect(body).toMatchObject({
        model: 'doubao-seed-audio-1-5-261128',
        content: [{ type: 'text', text: '旁白说道：“你好。”' }],
        output_format: 'mp3',
        audio_config: { sample_rate: 24000, speech_rate: 50, loudness_rate: -20, pitch_rate: 3 },
        include: ['subtitles.srt'],
        watermark: false,
      })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('generate sends local reference audio', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-audio-ref-'))
    try {
      writeFileSync(join(dir, 'voice.wav'), Buffer.from([0, 1, 2]))
      writeFileSync(join(dir, 'voice.mp3'), Buffer.from([3, 4, 5]))
      let body: Record<string, unknown> = {}
      const fetchImpl = async (url: string, init?: RequestInit) => {
        if (String(url).endsWith('/contents/generations')) {
          body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
          return jsonResponse({ content: { audios: [{ url: 'https://cdn.example/a.mp3' }] } })
        }
        return audioResponse(new Uint8Array([9]))
      }

      const result = await executeAudioToolCommand({
        command: [
          'generate',
          '--prompt',
          '[0.0s:2.0s]“你好”',
          '--out',
          'a.mp3',
          '--ref-audio',
          'voice.wav',
          '--ref-audio',
          'voice.mp3',
        ],
        sessionWorkingDirectory: dir,
        config: DEFAULT_AUDIO_CONFIG,
        apiKey: 'ark-key',
        fetchImpl: fetchImpl as unknown as typeof fetch,
      })

      expect(result.appendReleaseHint).toBe(false)
      const content = body.content as Array<Record<string, unknown>>
      expect(content).toHaveLength(3)
      expect((content[1] as { audio_url: { url: string } }).audio_url.url).toStartWith(
        'data:audio/wav;base64,',
      )
      expect((content[2] as { audio_url: { url: string } }).audio_url.url).toStartWith(
        'data:audio/mp3;base64,',
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('refuses an image mixed with audio before any request', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-audio-mix-'))
    try {
      writeFileSync(join(dir, 'face.png'), Buffer.from([1]))
      writeFileSync(join(dir, 'voice.mp3'), Buffer.from([2]))
      let called = false
      const result = await executeAudioToolCommand({
        command: [
          'generate',
          '--prompt',
          '旁白说道：你好',
          '--ref-audio',
          'voice.mp3',
          '--ref-image',
          'face.png',
        ],
        sessionWorkingDirectory: dir,
        config: DEFAULT_AUDIO_CONFIG,
        apiKey: 'ark-key',
        fetchImpl: (async () => {
          called = true
          return jsonResponse({})
        }) as unknown as typeof fetch,
      })
      expect(result.appendReleaseHint).toBe(true)
      expect(result.output).toContain('参考图片')
      expect(called).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('a missing key is named before any request, and masking is applied to the prompt', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-audio-mask-'))
    try {
      const missing = await executeAudioToolCommand({
        command: ['generate', '--prompt', '你好', '--out', 'x.mp3'],
        sessionWorkingDirectory: dir,
        config: DEFAULT_AUDIO_CONFIG,
        apiKey: null,
      })
      expect(missing.appendReleaseHint).toBe(true)
      expect(missing.output).toContain('API Key')

      let sentPrompt = ''
      const fetchImpl = async (url: string, init?: RequestInit) => {
        if (String(url).endsWith('/contents/generations')) {
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            content: Array<{ text?: string }>
          }
          sentPrompt = body.content[0]?.text ?? ''
          return jsonResponse({ content: { audios: [{ url: 'https://cdn.example/m.mp3' }] } })
        }
        return audioResponse(new Uint8Array([1]))
      }
      const masked = await executeAudioToolCommand({
        command: ['generate', '--prompt', '电话 13800138000', '--out', 'm.mp3'],
        sessionWorkingDirectory: dir,
        config: DEFAULT_AUDIO_CONFIG,
        apiKey: 'ark-key',
        maskingEnabled: true,
        maskText: async (text) => text.replace(/\d{11}/g, '***'),
        fetchImpl: fetchImpl as unknown as typeof fetch,
      })
      expect(masked.appendReleaseHint).toBe(false)
      expect(sentPrompt).toBe('电话 ***')
      expect(masked.output).toContain('PII masked')

      const noMasker = await executeAudioToolCommand({
        command: ['generate', '--prompt', '你好', '--out', 'm2.mp3'],
        sessionWorkingDirectory: dir,
        config: DEFAULT_AUDIO_CONFIG,
        apiKey: 'ark-key',
        maskingEnabled: true,
      })
      expect(noMasker.appendReleaseHint).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('separate writes every returned track; voices is gone and help prints the prompt guides', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-audio-sep-'))
    try {
      writeFileSync(join(dir, 'mix.wav'), Buffer.from([0, 1]))
      const fetchImpl = async (url: string) => {
        if (String(url).endsWith('/contents/generations')) {
          return jsonResponse({
            content: {
              audios: [
                { url: 'https://cdn.example/speaker.mp3', type: 'speaker' },
                { url: 'https://cdn.example/bgm.mp3', type: 'bgm', description: '轻音乐' },
              ],
            },
            usage: { final_duration_ms: 1200 },
          })
        }
        if (String(url).endsWith('speaker.mp3')) return audioResponse(new Uint8Array([1]))
        return audioResponse(new Uint8Array([2]))
      }
      const result = await executeAudioToolCommand({
        command: [
          'separate',
          '--audio',
          'mix.wav',
          '--prompt',
          '分离人声和背景音乐',
          '--json',
        ],
        sessionWorkingDirectory: dir,
        config: DEFAULT_AUDIO_CONFIG,
        apiKey: 'ark-key',
        fetchImpl: fetchImpl as unknown as typeof fetch,
      })
      expect(result.appendReleaseHint).toBe(false)
      const parsed = JSON.parse(result.output) as {
        tracks: Array<{ path: string; type: string; description?: string }>
      }
      expect(parsed.tracks).toHaveLength(2)
      expect(parsed.tracks[0]!.type).toBe('speaker')
      expect(parsed.tracks[1]!.description).toBe('轻音乐')
      for (const track of parsed.tracks) expect(existsSync(track.path)).toBe(true)
      expect(readFileSync(parsed.tracks[0]!.path)).toEqual(Buffer.from([1]))

      const voices = await executeAudioToolCommand({ command: ['voices'] })
      expect(voices.appendReleaseHint).toBe(true)
      expect(voices.output).toContain('Unknown command')
      const promptHelp = await executeAudioToolCommand({ command: ['help', 'prompt'] })
      expect(promptHelp.output).toContain('Seed-Audio 1.5')
      expect(promptHelp.output).toContain('@音频1')
      const separateHelp = await executeAudioToolCommand({ command: ['help', 'separate'] })
      expect(separateHelp.output).toContain('从原音频')
      expect(separateHelp.output).toContain('seed-audio-1-5-separate.md')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('reference audio and separation check the provider duration limits', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-audio-duration-'))
    try {
      const oneSecondWav = (): Buffer => {
        const rate = 8000
        const dataSize = rate * 2
        const buffer = Buffer.alloc(44 + dataSize)
        buffer.write('RIFF', 0)
        buffer.writeUInt32LE(36 + dataSize, 4)
        buffer.write('WAVE', 8)
        buffer.write('fmt ', 12)
        buffer.writeUInt32LE(16, 16)
        buffer.writeUInt16LE(1, 20)
        buffer.writeUInt16LE(1, 22)
        buffer.writeUInt32LE(rate, 24)
        buffer.writeUInt32LE(rate * 2, 28)
        buffer.writeUInt16LE(2, 32)
        buffer.writeUInt16LE(16, 34)
        buffer.write('data', 36)
        buffer.writeUInt32LE(dataSize, 40)
        return buffer
      }
      writeFileSync(join(dir, 'short.wav'), oneSecondWav())
      let called = false
      const fetchImpl = (async () => {
        called = true
        return jsonResponse({})
      }) as unknown as typeof fetch

      const tooShortRef = await executeAudioToolCommand({
        command: ['generate', '--prompt', '旁白说道：你好', '--ref-audio', 'short.wav'],
        sessionWorkingDirectory: dir,
        apiKey: 'ark-key',
        fetchImpl,
      })
      expect(tooShortRef.appendReleaseHint).toBe(true)
      expect(tooShortRef.output).toContain('2–30')

      const tooShortSeparate = await executeAudioToolCommand({
        command: ['separate', '--audio', 'short.wav', '--prompt', '分出人声'],
        sessionWorkingDirectory: dir,
        apiKey: 'ark-key',
        fetchImpl,
      })
      expect(tooShortSeparate.appendReleaseHint).toBe(true)
      expect(tooShortSeparate.output).toContain('2–360')
      expect(called).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('a configured base URL override points both generate and separate at the gateway', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-audio-baseurl-'))
    try {
      writeFileSync(join(dir, 'mix.wav'), Buffer.from([0, 1]))
      const generationUrls: string[] = []
      const fetchImpl = async (url: string) => {
        if (String(url).endsWith('/contents/generations')) {
          generationUrls.push(String(url))
          return jsonResponse({
            content: { audios: [{ url: 'https://cdn.example/o.mp3', type: 'speaker' }] },
          })
        }
        return audioResponse(new Uint8Array([1]))
      }
      const config = { version: 1 as const, baseUrl: 'https://gateway.example/api/v3/' }

      const generated = await executeAudioToolCommand({
        command: ['generate', '--prompt', '旁白说道：你好', '--out', 'g.mp3'],
        sessionWorkingDirectory: dir,
        config,
        apiKey: 'k',
        fetchImpl: fetchImpl as unknown as typeof fetch,
      })
      expect(generated.appendReleaseHint).toBe(false)

      const separated = await executeAudioToolCommand({
        command: ['separate', '--audio', 'mix.wav', '--prompt', '分出人声'],
        sessionWorkingDirectory: dir,
        config,
        apiKey: 'k',
        fetchImpl: fetchImpl as unknown as typeof fetch,
      })
      expect(separated.appendReleaseHint).toBe(false)
      expect(generationUrls).toEqual([
        'https://gateway.example/api/v3/contents/generations',
        'https://gateway.example/api/v3/contents/generations',
      ])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('reference material accepts local files only, not URLs', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-audio-url-'))
    try {
      const result = await executeAudioToolCommand({
        command: ['generate', '--prompt', '旁白说道：你好', '--ref-audio', 'https://example.com/a.mp3'],
        sessionWorkingDirectory: dir,
        apiKey: 'ark-key',
        fetchImpl: (async () => {
          throw new Error('should not fetch')
        }) as unknown as typeof fetch,
      })
      expect(result.appendReleaseHint).toBe(true)
      expect(result.output).toContain('只接受本地文件')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('a configured model override is sent and reported by generate and separate', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-audio-model-'))
    try {
      writeFileSync(join(dir, 'mix.wav'), Buffer.from([0, 1]))
      const bodies: Array<Record<string, unknown>> = []
      const fetchImpl = async (url: string, init?: RequestInit) => {
        if (String(url).endsWith('/contents/generations')) {
          bodies.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>)
          return jsonResponse({
            content: { audios: [{ url: 'https://cdn.example/out.mp3', type: 'speaker' }] },
          })
        }
        return audioResponse(new Uint8Array([7]))
      }
      const config = normalizeAudioConfig({ version: 1, model: '  custom-audio-model  ' })
      expect(config.model).toBe('custom-audio-model')
      expect(normalizeAudioConfig({ version: 1, model: '   ' })).toEqual({ version: 1 })

      const generated = await executeAudioToolCommand({
        command: ['generate', '--prompt', '旁白说道：你好', '--out', 'g.mp3', '--json'],
        sessionWorkingDirectory: dir,
        config,
        apiKey: 'k',
        fetchImpl: fetchImpl as unknown as typeof fetch,
      })
      expect(generated.appendReleaseHint).toBe(false)
      expect(bodies[0]?.model).toBe('custom-audio-model')
      expect((JSON.parse(generated.output) as { model: string }).model).toBe('custom-audio-model')

      const separated = await executeAudioToolCommand({
        command: ['separate', '--audio', 'mix.wav', '--prompt', '分出人声', '--json'],
        sessionWorkingDirectory: dir,
        config,
        apiKey: 'k',
        fetchImpl: fetchImpl as unknown as typeof fetch,
      })
      expect(separated.appendReleaseHint).toBe(false)
      expect(bodies[1]?.model).toBe('custom-audio-model')
      expect((JSON.parse(separated.output) as { model: string }).model).toBe('custom-audio-model')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
