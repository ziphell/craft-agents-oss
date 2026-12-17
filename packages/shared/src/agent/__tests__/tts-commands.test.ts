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

/** A Bailian SSE body: each event is one `data:` line. */
function sseResponse(lines: string[]): Response {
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

  test('--srt uses Bailian streaming timings and writes SubRip beside the audio', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-tts-srt-'))
    try {
      const words = [
        { text: '第', begin_time: 0, end_time: 200 },
        { text: '一', begin_time: 200, end_time: 400 },
        { text: '句', begin_time: 400, end_time: 600 },
      ]
      const response = sseResponse([
        encoder({ output: { type: 'sentence-begin', original_text: '第一句', sentence: { index: 0 } } }),
        encoder({
          output: {
            type: 'sentence-synthesis',
            sentence: { index: 0, words },
            audio: { data: Buffer.from([1, 2]).toString('base64') },
          },
        }),
        encoder({
          output: {
            type: 'sentence-end',
            sentence: { index: 0, words },
            finish_reason: 'stop',
          },
        }),
      ])
      const config = {
        ...DEFAULT_TTS_CONFIG,
        provider: 'bailian' as const,
        workspaceId: 'ws-abc',
        region: 'cn-beijing' as const,
        model: 'qwen-audio-3.0-tts-flash',
        voiceId: 'longanhuan_v3.6',
        language: 'zh',
      }

      const result = await executeTtsToolCommand({
        command: ['synthesize', '--text', '第一句', '--out', 'voice.mp3', '--srt', 'voice.srt'],
        sessionWorkingDirectory: dir,
        config,
        apiKey: 'test-key',
        fetchImpl: (async () => response) as unknown as typeof fetch,
      })

      expect(result.appendReleaseHint).toBe(false)
      expect(Array.from(readFileSync(join(dir, 'voice.mp3')))).toEqual([1, 2])
      const srt = readFileSync(join(dir, 'voice.srt'), 'utf8')
      expect(srt).toContain('00:00:00,000 --> 00:00:00,600')
      expect(srt).toContain('第一句')
      expect(result.output).toContain('SRT:')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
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

  test('help shows inline-tag guidance for 火山 and 百炼 only, each with its own tag set', async () => {
    const volcano = await executeTtsToolCommand({ command: 'help', config: DEFAULT_TTS_CONFIG })
    expect(volcano.output).toContain('inline tags')
    expect(volcano.output).toContain('help inline-tags')

    const bailianConfig = {
      ...DEFAULT_TTS_CONFIG,
      provider: 'bailian' as const,
      workspaceId: 'ws-abc',
      model: 'qwen-audio-3.0-tts-flash',
      voiceId: 'longanhuan_v3.6',
    }
    const bailian = await executeTtsToolCommand({ command: 'help', config: bailianConfig })
    expect(bailian.output).toContain('inline tags')
    expect(bailian.output).toContain('help inline-tags')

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

    const bailianTopic = await executeTtsToolCommand({
      command: ['help', 'inline-tags'],
      config: bailianConfig,
    })
    expect(bailianTopic.output).toContain('[excited]')
    expect(bailianTopic.output).toContain('[laughing]')
    expect(bailianTopic.output).toContain('[deep and loud shouting]')
    expect(bailianTopic.output).toContain('[whispers]')
    expect(bailianTopic.output).toContain('30 tags')
    expect(bailianTopic.output).not.toContain('[happy]')

    const openaiTopic = await executeTtsToolCommand({
      command: ['help', 'inline-tags'],
      config: openaiConfig,
    })
    expect(openaiTopic.output).toContain('has no inline tags')
  })

  test('voices lists the catalogue; an unknown command is refused', async () => {
    const voices = await executeTtsToolCommand({ command: 'voices' })
    expect(voices.appendReleaseHint).toBe(false)
    expect(voices.output).toContain('multi_female_tuanzi_v3_uranus_bigtts')

    const bailian = await executeTtsToolCommand({
      command: 'voices',
      config: {
        ...DEFAULT_TTS_CONFIG,
        provider: 'bailian',
        workspaceId: 'ws-abc',
        model: 'qwen-audio-3.1-tts-flash',
        voiceId: 'longanhuan_v3.1',
      },
    })
    expect(bailian.output).toContain('qwen-audio-3.1-tts-flash system voices')
    expect(bailian.output).toContain('longanlingxin_v3.1')
    expect(bailian.output).toContain('qwen-audio-3.1-tts-flash-hiraya_tl')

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
