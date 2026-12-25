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

  test('a configured model override and base URL reach the request and the answer', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-audio-model-'))
    try {
      let seenUrl = ''
      let seenBody: Record<string, unknown> = {}
      const fetchImpl = async (url: string, init?: RequestInit) => {
        if (String(url).endsWith('/contents/generations')) {
          seenUrl = String(url)
          seenBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
          return jsonResponse({
            content: { audios: [{ url: 'https://cdn.example/o.mp3' }] },
          })
        }
        return audioResponse(new Uint8Array([7]))
      }
      const config = normalizeAudioConfig({
        version: 1,
        baseUrl: 'https://gateway.example/api/v3/',
        model: '  custom-audio-model  ',
      })
      expect(config.model).toBe('custom-audio-model')
      expect(normalizeAudioConfig({ version: 1, model: '   ' })).toEqual({ version: 1 })

      const result = await executeAudioToolCommand({
        command: ['generate', '--prompt', '旁白说道：你好', '--out', 'g.mp3', '--json'],
        sessionWorkingDirectory: dir,
        config,
        apiKey: 'k',
        fetchImpl: fetchImpl as unknown as typeof fetch,
      })

      expect(result.appendReleaseHint).toBe(false)
      expect(seenUrl).toBe('https://gateway.example/api/v3/contents/generations')
      expect(seenBody.model).toBe('custom-audio-model')
      const parsed = JSON.parse(result.output) as { model: string; audio: string; format: string }
      expect(parsed).toMatchObject({
        model: 'custom-audio-model',
        audio: join(dir, 'g.mp3'),
        format: 'mp3',
      })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('checks reference material and keeps help/prompt available without separate', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-audio-refs-'))
    try {
      writeFileSync(join(dir, 'voice.wav'), Buffer.from([0, 1, 2]))
      writeFileSync(join(dir, 'face.png'), Buffer.from([1]))
      let called = false
      const fetchImpl = (async () => {
        called = true
        return jsonResponse({})
      }) as unknown as typeof fetch

      const pair = await executeAudioToolCommand({
        command: [
          'generate',
          '--prompt',
          '旁白说道：你好',
          '--ref-audio',
          'voice.wav',
          '--ref-image',
          'face.png',
        ],
        sessionWorkingDirectory: dir,
        config: DEFAULT_AUDIO_CONFIG,
        apiKey: 'ark-key',
        fetchImpl,
      })
      expect(pair.appendReleaseHint).toBe(true)
      expect(pair.output).toContain('参考图片')
      expect(called).toBe(false)

      const separate = await executeAudioToolCommand({ command: ['separate', '--audio', 'voice.wav'] })
      expect(separate.appendReleaseHint).toBe(true)
      expect(separate.output).toContain('Unknown command')

      const help = await executeAudioToolCommand({ command: 'help' })
      expect(help.output).toContain('generate')
      expect(help.output).not.toContain('separate')
      const promptHelp = await executeAudioToolCommand({ command: ['help', 'prompt'] })
      expect(promptHelp.output).toContain('@音频1')
      expect(promptHelp.output).toContain('seed-audio-1-5.md')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
