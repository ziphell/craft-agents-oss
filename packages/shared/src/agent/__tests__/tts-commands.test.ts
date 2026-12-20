import { describe, expect, test } from 'bun:test'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { executeTtsToolCommand } from '../tts-commands.ts'
import { DEFAULT_TTS_CONFIG } from '../../media/tts-config.ts'

function streamResponse(lines: string[]): Response {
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
    ok: true,
    status: 200,
    body: { getReader: () => reader },
    text: async () => '',
  } as unknown as Response
}

const encoder = (value: unknown): string => JSON.stringify(value)

describe('tts_tool', () => {
  test('synthesize writes an mp3 and names it', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-tts-command-'))
    try {
      const audio = Buffer.from([1, 2, 3, 4]).toString('base64')
      const response = streamResponse([
        encoder({ event: 'ready' }),
        encoder({ event: 'audio', audio }),
        encoder({
          event: 'alignment',
          words: [{ word: '你好', startTime: 0, endTime: 0.8 }],
        }),
        encoder({ event: 'final', reason: 'TTS_STREAM_FINAL_REASON_CLOSED' }),
      ])

      const result = await executeTtsToolCommand({
        command: ['synthesize', '--text', '你好', '--out', 'voice.mp3'],
        sessionWorkingDirectory: dir,
        config: DEFAULT_TTS_CONFIG,
        apiKey: 'test-key',
        fetchImpl: (async () => response) as unknown as typeof fetch,
      })

      expect(result.appendReleaseHint).toBe(false)
      const out = join(dir, 'voice.mp3')
      expect(existsSync(out)).toBe(true)
      expect(Array.from(readFileSync(out))).toEqual([1, 2, 3, 4])
      expect(result.output).toContain(out)
      expect(result.output).toContain('0.80s')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('reads the script from a file and masks PII before it leaves', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-tts-file-'))
    try {
      writeFileSync(join(dir, 'script.txt'), '电话 13800138000，欢迎咨询')
      let body: Record<string, unknown> = {}
      const events: unknown[] = []
      const audio = Buffer.from([1]).toString('base64')
      const response = streamResponse([
        encoder({ event: 'ready' }),
        encoder({ event: 'audio', audio }),
        encoder({ event: 'alignment', words: [{ word: '电话', startTime: 0, endTime: 0.5 }] }),
        encoder({ event: 'final', reason: 'TTS_STREAM_FINAL_REASON_CLOSED' }),
      ])

      const result = await executeTtsToolCommand({
        command: ['synthesize', '--text-file', 'script.txt', '--out', 'voice.mp3'],
        sessionWorkingDirectory: dir,
        config: DEFAULT_TTS_CONFIG,
        apiKey: 'test-key',
        maskText: async (text) => text.replace(/\d{11}/g, '***'),
        maskingEnabled: true,
        onEgress: (event) => events.push(event),
        onDrillDown: (event) => events.push(event),
        fetchImpl: (async (_url: string, init?: RequestInit) => {
          body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
          return response
        }) as unknown as typeof fetch,
      })

      expect(result.appendReleaseHint).toBe(false)
      expect(body.text).toBe('电话 ***，欢迎咨询')
      expect(result.output).toContain('PII masked')
      expect(events[0]).toMatchObject({
        toolName: 'tts_tool',
        target: 'web',
        input: { masked: true },
      })
      expect(events[1]).toMatchObject({ origin: 'tts', toolName: 'tts_tool' })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('a masking failure refuses instead of sending the raw script', async () => {
    const result = await executeTtsToolCommand({
      command: ['synthesize', '--text', '电话 13800138000'],
      sessionWorkingDirectory: tmpdir(),
      config: DEFAULT_TTS_CONFIG,
      apiKey: 'test-key',
      maskText: async () => {
        throw new Error('masking runtime unavailable')
      },
      maskingEnabled: true,
    })
    expect(result.appendReleaseHint).toBe(true)
    expect(result.output).toContain('PII 掩码失败')
  })

  test('masking on with no masking capability fails closed', async () => {
    const result = await executeTtsToolCommand({
      command: ['synthesize', '--text', '你好'],
      sessionWorkingDirectory: tmpdir(),
      config: DEFAULT_TTS_CONFIG,
      apiKey: 'test-key',
      maskingEnabled: true,
    })
    expect(result.appendReleaseHint).toBe(true)
    expect(result.output).toContain('没有提供掩码能力')
  })

  test('--srt follows 火山 word timings and --json returns the length, cues and SRT path', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-tts-words-'))
    try {
      const audio = Buffer.from([1]).toString('base64')
      const response = streamResponse([
        encoder({ event: 'ready' }),
        encoder({ event: 'audio', audio }),
        encoder({
          event: 'alignment',
          words: [
            { word: '你好', startTime: 0, endTime: 0.5 },
            { word: '。', startTime: 0.5, endTime: 0.6 },
            { word: '再见', startTime: 0.8, endTime: 1.4 },
          ],
        }),
        encoder({ event: 'final', reason: 'TTS_STREAM_FINAL_REASON_CLOSED' }),
      ])

      const result = await executeTtsToolCommand({
        command: [
          'synthesize',
          '--text',
          '你好。再见',
          '--out',
          'voice.mp3',
          '--srt',
          '--json',
        ],
        sessionWorkingDirectory: dir,
        config: DEFAULT_TTS_CONFIG,
        apiKey: 'test-key',
        fetchImpl: (async () => response) as unknown as typeof fetch,
      })

      expect(result.appendReleaseHint).toBe(false)
      const json = JSON.parse(result.output)
      expect(json).toMatchObject({
        audio: join(dir, 'voice.mp3'),
        format: 'mp3',
        duration: 1.4,
        srt: join(dir, 'voice.srt'),
        cues: [
          { start: 0, end: 0.6, text: '你好。' },
          { start: 0.8, end: 1.4, text: '再见' },
        ],
      })
      expect(json.voice).toBeTruthy()
      const srt = readFileSync(join(dir, 'voice.srt'), 'utf8')
      expect(srt).toContain('00:00:00,000 --> 00:00:00,600')
      expect(srt).toContain('你好。')
      expect(srt).toContain('00:00:00,800 --> 00:00:01,400')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('help shows inline-tag guidance per provider and none for OpenAI-compatible', async () => {
    const volcano = await executeTtsToolCommand({ command: 'help', config: DEFAULT_TTS_CONFIG })
    expect(volcano.output).toContain('inline tags')
    expect(volcano.output).toContain('help inline-tags')

    const minimaxConfig = {
      ...DEFAULT_TTS_CONFIG,
      provider: 'minimax' as const,
      model: 'speech-2.8-hd',
      voiceId: 'female-shaonv',
    }
    const minimax = await executeTtsToolCommand({ command: 'help', config: minimaxConfig })
    expect(minimax.output).toContain('inline tags')
    expect(minimax.output).toContain('(laughs)')

    const minimaxTopic = await executeTtsToolCommand({
      command: ['help', 'inline-tags'],
      config: minimaxConfig,
    })
    expect(minimaxTopic.output).toContain('(laughs)')
    expect(minimaxTopic.output).toContain('speech-2.8-hd')
    expect(minimaxTopic.output).not.toContain('[happy]')

    const openaiConfig = {
      ...DEFAULT_TTS_CONFIG,
      provider: 'openai' as const,
      baseUrl: 'http://127.0.0.1:8000/v1',
      model: 'tts-1',
      voiceId: 'alloy',
    }
    const openai = await executeTtsToolCommand({ command: 'help', config: openaiConfig })
    expect(openai.output).not.toContain('inline tags')

    const topic = await executeTtsToolCommand({
      command: ['help', 'inline-tags'],
      config: DEFAULT_TTS_CONFIG,
    })
    expect(topic.output).toContain('[happy]')
    expect(topic.output).toContain('[very low pitch]')
    expect(topic.output).toContain('[laughs]')
    expect(topic.output).toContain('82')

    const openaiTopic = await executeTtsToolCommand({
      command: ['help', 'inline-tags'],
      config: openaiConfig,
    })
    expect(openaiTopic.output).toContain('has no inline tags')
  })

  test('voices lists the catalogue; an unknown command is refused', async () => {
    const voices = await executeTtsToolCommand({ command: 'voices' })
    expect(voices.appendReleaseHint).toBe(false)
    expect(voices.output).toContain('火山 Seed TTS 3.0 音色')
    expect(voices.output).toContain('multi_female_tuanzi_v3_uranus_bigtts')
    // A page, not the full 66-voice catalogue.
    expect(voices.output).toContain('more.')

    const chinese = await executeTtsToolCommand({ command: ['voices', '--language', 'zh', '--limit', '100'] })
    expect(chinese.output).toContain('multi_female_tuanzi_v3_uranus_bigtts')
    expect(chinese.output).toContain('multi_female_sichuandialectfemalevoicedb_3_v3_uranus_bigtts')
    expect(chinese.output).not.toContain('multi_male_jamie_v3_uranus_bigtts')

    const minimax = await executeTtsToolCommand({
      command: 'voices',
      config: { ...DEFAULT_TTS_CONFIG, provider: 'minimax', model: 'speech-2.8-hd', voiceId: 'female-shaonv' },
    })
    expect(minimax.output).toContain('MiniMax 系统音色')
    expect(minimax.output).toContain('female-shaonv')
    expect(minimax.output).toContain('少女音色')
    // The agent gets a page, not all 201 voices.
    expect(minimax.output).not.toContain('Portuguese_AngryMan')

    const filtered = await executeTtsToolCommand({
      command: ['voices', '--language', 'en', '--limit', '3'],
      config: { ...DEFAULT_TTS_CONFIG, provider: 'minimax', model: 'speech-2.8-hd', voiceId: 'female-shaonv' },
    })
    expect(filtered.output).toContain('Santa_Claus')
    expect(filtered.output).not.toContain('male-qn-qingse')
    expect(filtered.output).toContain('16 of 201')

    const searched = await executeTtsToolCommand({
      command: ['voices', '--search', 'yujie'],
      config: { ...DEFAULT_TTS_CONFIG, provider: 'minimax', model: 'speech-2.8-hd', voiceId: 'female-shaonv' },
    })
    expect(searched.output).toContain('female-yujie')
    expect(searched.output).not.toContain('male-qn-qingse')

    const unknown = await executeTtsToolCommand({ command: 'speak hi' })
    expect(unknown.appendReleaseHint).toBe(true)
    expect(unknown.output).toContain('Unknown command')
  })

  test('a missing key is named before writing anything', async () => {
    const result = await executeTtsToolCommand({
      command: ['synthesize', '--text', '你好'],
      sessionWorkingDirectory: tmpdir(),
      config: DEFAULT_TTS_CONFIG,
      apiKey: null,
    })
    expect(result.appendReleaseHint).toBe(true)
    expect(result.output).toContain('API Key')
  })
})
