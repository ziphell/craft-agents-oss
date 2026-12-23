import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { executeAsrToolCommand } from '../asr-commands.ts'
import type { AsrConfig } from '../../media/index.ts'

let dir = ''

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'craft-asr-'))
  // A workspace folder, so `assets/` has somewhere to live.
  writeFileSync(join(dir, 'config.json'), '{}')
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

const asrConfig = (mode: 'local' | 'cloud', cloud: AsrConfig['cloud'] = {}): AsrConfig => ({
  version: 1,
  mode,
  local: {},
  cloud,
})

describe('asr_tool', () => {
  it('cloud transcription sends the recording in one request and writes an SRT', async () => {
    mkdirSync(join(dir, 'assets'), { recursive: true })
    const recording = join(dir, 'assets', 'a.wav')
    writeFileSync(recording, 'not-really-wav')

    let calls = 0
    const fetchImpl = (async () => {
      calls += 1
      return new Response(
        JSON.stringify({
          text: 'hello world',
          duration: 1.2,
          segments: [{ start: 0, end: 1.2, text: 'hello world' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as unknown as typeof fetch

    const out = join(dir, 'assets', 'a.srt')
    const result = await executeAsrToolCommand({
      command: ['transcribe', recording, '--out', out],
      workspaceRootPath: dir,
      config: asrConfig('cloud', { provider: 'openai' }),
      cloudKey: 'k',
      fetchImpl,
    })

    expect(result.output).toContain('Wrote')
    expect(calls).toBe(1)
    const srt = readFileSync(out, 'utf8')
    expect(srt).toContain('00:00:00,000 --> 00:00:01,200')
    expect(srt).toContain('hello world')
  })

  it('files the recognition call under the span that asked for it', async () => {
    mkdirSync(join(dir, 'assets'), { recursive: true })
    const recording = join(dir, 'assets', 'a.wav')
    writeFileSync(recording, 'not-really-wav')

    const fetchImpl = (async () =>
      new Response(
        JSON.stringify({
          text: 'hello world',
          duration: 1.2,
          segments: [{ start: 0, end: 1.2, text: 'hello world' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as unknown as typeof fetch

    const drills: Array<{ origin: string; parentRequestId?: string; prompt: string }> = []
    await executeAsrToolCommand({
      command: ['transcribe', recording],
      workspaceRootPath: dir,
      config: asrConfig('cloud', { provider: 'openai' }),
      cloudKey: 'k',
      fetchImpl,
      onDrillDown: (event) => drills.push(event),
      traceParentId: 'q_parent',
    })

    expect(drills).toHaveLength(1)
    expect(drills[0]!.origin).toBe('asr')
    expect(drills[0]!.parentRequestId).toBe('q_parent')
    expect(drills[0]!.prompt).toContain('transcribe')
  })

  it('refuses cloud transcription under masking before any request', async () => {
    mkdirSync(join(dir, 'assets'), { recursive: true })
    const recording = join(dir, 'assets', 'a.wav')
    writeFileSync(recording, 'not-really-wav')

    let calls = 0
    const fetchImpl = (async () => {
      calls += 1
      return new Response('', { status: 200 })
    }) as unknown as typeof fetch

    const result = await executeAsrToolCommand({
      command: ['transcribe', recording],
      workspaceRootPath: dir,
      config: asrConfig('cloud', { provider: 'openai' }),
      cloudKey: 'k',
      fetchImpl,
      maskingEnabled: true,
    })

    expect(result.output).toContain('拦截音频已开启')
    expect(calls).toBe(0)
  })

  it('allows cloud transcription under masking when audio filtering is off', async () => {
    mkdirSync(join(dir, 'assets'), { recursive: true })
    const recording = join(dir, 'assets', 'a2.wav')
    writeFileSync(recording, 'not-really-wav')

    let calls = 0
    const fetchImpl = (async () => {
      calls += 1
      return new Response(JSON.stringify({ text: 'hello', duration: 1 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }) as unknown as typeof fetch

    const result = await executeAsrToolCommand({
      command: ['transcribe', recording],
      workspaceRootPath: dir,
      config: asrConfig('cloud', { provider: 'openai' }),
      cloudKey: 'k',
      fetchImpl,
      maskingEnabled: true,
      audioFiltering: false,
    })

    expect(calls).toBe(1)
    expect(result.output).toContain('hello')
  })

  it('refuses an output name it cannot write, before spending a request', async () => {
    const recording = join(dir, 'a.wav')
    writeFileSync(recording, 'not-really-wav')
    let calls = 0
    const fetchImpl = (async () => {
      calls += 1
      return new Response('', { status: 200 })
    }) as unknown as typeof fetch

    const out = join(dir, 'a.docx')
    const result = await executeAsrToolCommand({
      command: ['transcribe', recording, '--out', out],
      workspaceRootPath: dir,
      config: asrConfig('cloud', { provider: 'openai' }),
      cloudKey: 'k',
      fetchImpl,
    })

    expect(result.output).toContain('.txt')
    expect(result.output).toContain('.srt')
    expect(calls).toBe(0)
    expect(existsSync(out)).toBe(false)

    const asked = await executeAsrToolCommand({
      command: ['transcribe', recording, '--out', join(dir, 'a.srt'), '--format', 'xml'],
      workspaceRootPath: dir,
      config: asrConfig('cloud', { provider: 'openai' }),
      cloudKey: 'k',
      fetchImpl,
    })
    expect(asked.output).toContain('--format')
    expect(calls).toBe(0)
  })

  it('MiniMax uploads in one request and answers JSON with speaker labels when asked', async () => {
    mkdirSync(join(dir, 'assets'), { recursive: true })
    const recording = join(dir, 'assets', 'meeting.wav')
    writeFileSync(recording, 'not-really-wav')

    let seenUrl = ''
    let seenLanguage = ''
    let seenModel = ''
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      seenUrl = String(url)
      seenLanguage = new Headers(init?.headers).get('language') ?? ''
      seenModel = String((init?.body as FormData).get('model') ?? '')
      return new Response(
        JSON.stringify({
          text: '你好。再见。',
          duration: 1.8,
          n_speakers: 2,
          segments: [
            { id: 0, start: 0.1, end: 0.9, speaker: 'S1', text: '你好。' },
            { id: 1, start: 1.0, end: 1.8, speaker: 'S2', text: '再见。' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as unknown as typeof fetch

    const result = await executeAsrToolCommand({
      command: ['transcribe', recording, '--format', 'json', '--speakers', 'on'],
      workspaceRootPath: dir,
      config: asrConfig('cloud', { provider: 'minimax', language: 'zh' }),
      cloudKey: 'k',
      fetchImpl,
    })

    expect(seenUrl).toBe('https://api.minimax.cn/v1/speech_to_text')
    expect(seenLanguage).toBe('zh')
    expect(seenModel).toBe('asr-1.0')
    const payload = JSON.parse(result.output) as {
      utterances: Array<{ startMs: number; endMs: number; text: string; speaker?: string }>
      channel?: string
    }
    expect(payload.channel).toBe('MiniMax 语音识别')
    expect(payload.utterances).toEqual([
      { startMs: 100, endMs: 900, text: '你好。', speaker: 'S1' },
      { startMs: 1000, endMs: 1800, text: '再见。', speaker: 'S2' },
    ])
  })

  it('Qwen-Audio-ASR builds the workspace host, sends the audio as JSON, and answers with sentences', async () => {
    mkdirSync(join(dir, 'assets'), { recursive: true })
    const recording = join(dir, 'assets', 'meeting.wav')
    writeFileSync(recording, 'not-really-wav')

    let seenUrl = ''
    let seenAuth: string | null = 'unset'
    let seenBody: {
      model?: string
      input?: { messages?: Array<{ content?: Array<{ input_audio?: { data?: string } }> }> }
      parameters?: Record<string, unknown>
    } | undefined
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      seenUrl = String(url)
      seenAuth = new Headers(init?.headers).get('Authorization')
      seenBody = JSON.parse(String(init?.body)) as typeof seenBody
      return new Response(
        JSON.stringify({
          output: {
            text: '你好。再见。',
            sentence: { sentence_id: 1, begin_time: 100, end_time: 1800, text: '你好。再见。', sentence_end: true },
          },
          usage: { duration: 1.8 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as unknown as typeof fetch

    const result = await executeAsrToolCommand({
      command: ['transcribe', recording, '--format', 'json'],
      workspaceRootPath: dir,
      config: asrConfig('cloud', { provider: 'qwen', workspaceId: 'llm-1', language: 'zh' }),
      cloudKey: 'k',
      fetchImpl,
    })

    expect(seenUrl).toBe(
      'https://llm-1.cn-beijing.maas.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation',
    )
    expect(seenAuth).toBe('Bearer k')
    expect(seenBody?.model).toBe('qwen-audio-3.1-asr-flash')
    expect(seenBody?.input?.messages?.[0]?.content?.[0]?.input_audio?.data).toBe(
      `data:audio/wav;base64,${Buffer.from('not-really-wav').toString('base64')}`,
    )
    expect(seenBody?.parameters).toEqual({ format: 'wav', language_hints: ['zh'] })
    const payload = JSON.parse(result.output) as {
      text: string
      utterances: Array<{ startMs: number; endMs: number; text: string }>
      channel?: string
    }
    expect(payload.channel).toBe('通义千问语音识别')
    expect(payload.text).toBe('你好。再见。')
    expect(payload.utterances).toEqual([
      { startMs: 100, endMs: 1800, text: '你好。再见。' },
    ])
  })

  it('Qwen uses a custom gateway endpoint and model name as written', async () => {
    mkdirSync(join(dir, 'assets'), { recursive: true })
    const recording = join(dir, 'assets', 'meeting.wav')
    writeFileSync(recording, 'not-really-wav')

    let seenUrl = ''
    let seenModel = ''
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      seenUrl = String(url)
      seenModel = (JSON.parse(String(init?.body)) as { model?: string }).model ?? ''
      return new Response(
        JSON.stringify({
          output: {
            text: '你好。',
            sentence: { sentence_id: 1, begin_time: 0, end_time: 900, text: '你好。', sentence_end: true },
          },
          usage: { duration: 0.9 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as unknown as typeof fetch

    const result = await executeAsrToolCommand({
      command: ['transcribe', recording, '--format', 'json'],
      workspaceRootPath: dir,
      config: asrConfig('cloud', {
        provider: 'qwen',
        baseUrl: 'https://maas-api.st1.2345.cn/api/v1/services/aigc/multimodal-generation/generation',
        model: 'dashscope/qwen-audio-3.1-asr-flash',
      }),
      cloudKey: 'k',
      fetchImpl,
    })

    expect(seenUrl).toBe(
      'https://maas-api.st1.2345.cn/api/v1/services/aigc/multimodal-generation/generation',
    )
    expect(seenModel).toBe('dashscope/qwen-audio-3.1-asr-flash')
    const payload = JSON.parse(result.output) as { model?: string; text: string }
    expect(payload.model).toBe('dashscope/qwen-audio-3.1-asr-flash')
    expect(payload.text).toBe('你好。')
  })

  it('Qwen 3.0 refuses --speakers on and ignores the diarization setting', async () => {
    mkdirSync(join(dir, 'assets'), { recursive: true })
    const recording = join(dir, 'assets', 'meeting.wav')
    writeFileSync(recording, 'not-really-wav')
    let calls = 0
    let parameters: Record<string, unknown> | undefined
    const fetchImpl = (async (_url: string, init?: RequestInit) => {
      calls += 1
      parameters = (JSON.parse(String(init?.body)) as { parameters?: Record<string, unknown> })
        .parameters
      return new Response(
        JSON.stringify({ output: { text: '你好。', sentence: { sentence_id: 1, begin_time: 0, end_time: 900, text: '你好。', sentence_end: true } } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as unknown as typeof fetch

    const refused = await executeAsrToolCommand({
      command: ['transcribe', recording, '--format', 'json', '--speakers', 'on'],
      workspaceRootPath: dir,
      config: asrConfig('cloud', {
        provider: 'qwen',
        workspaceId: 'llm-1',
        model: 'qwen-audio-3.0-asr-flash',
      }),
      cloudKey: 'k',
      fetchImpl,
    })
    const saved = await executeAsrToolCommand({
      command: ['transcribe', recording, '--format', 'json'],
      workspaceRootPath: dir,
      config: asrConfig('cloud', {
        provider: 'qwen',
        workspaceId: 'llm-1',
        model: 'qwen-audio-3.0-asr-flash',
        speakerLabels: true,
      }),
      cloudKey: 'k',
      fetchImpl,
    })

    expect(refused.output).toContain('不支持说话人分离')
    expect(calls).toBe(1)
    expect(parameters).toEqual({ format: 'wav' })
    expect(saved.output).toContain('你好。')
  })

  it('--speakers on enables Qwen diarization over the saved setting and drops the language hint', async () => {
    mkdirSync(join(dir, 'assets'), { recursive: true })
    const recording = join(dir, 'assets', 'meeting.wav')
    writeFileSync(recording, 'not-really-wav')

    let parameters: Record<string, unknown> | undefined
    const fetchImpl = (async (_url: string, init?: RequestInit) => {
      parameters = (JSON.parse(String(init?.body)) as { parameters?: Record<string, unknown> })
        .parameters
      return new Response(
        JSON.stringify({
          output: {
            text: '你好。再见。',
            sentences: [
              { sentence_id: 1, begin_time: 0, end_time: 900, text: '你好。', speaker_id: 0 },
              { sentence_id: 2, begin_time: 1000, end_time: 1900, text: '再见。', speaker_id: 1 },
            ],
          },
          usage: { duration: 1.9 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as unknown as typeof fetch

    const result = await executeAsrToolCommand({
      command: ['transcribe', recording, '--format', 'json', '--language', 'zh', '--speakers', 'on'],
      workspaceRootPath: dir,
      config: asrConfig('cloud', { provider: 'qwen', workspaceId: 'llm-1', language: 'zh' }),
      cloudKey: 'k',
      fetchImpl,
    })

    expect(parameters).toEqual({ format: 'wav', speaker_diarization_enabled: true })
    const payload = JSON.parse(result.output) as {
      utterances: Array<{ startMs: number; endMs: number; text: string; speaker?: string }>
    }
    expect(payload.utterances).toEqual([
      { startMs: 0, endMs: 900, text: '你好。', speaker: 'S1' },
      { startMs: 1000, endMs: 1900, text: '再见。', speaker: 'S2' },
    ])
  })

  it('MiniMax drops the speaker labels it always computes unless speakers are asked for', async () => {
    mkdirSync(join(dir, 'assets'), { recursive: true })
    const recording = join(dir, 'assets', 'meeting.wav')
    writeFileSync(recording, 'not-really-wav')

    const fetchImpl = (async () =>
      new Response(
        JSON.stringify({
          text: '你好。再见。',
          duration: 1.8,
          n_speakers: 2,
          segments: [
            { id: 0, start: 0.1, end: 0.9, speaker: 'S1', text: '你好。' },
            { id: 1, start: 1.0, end: 1.8, speaker: 'S2', text: '再见。' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as unknown as typeof fetch

    const result = await executeAsrToolCommand({
      command: ['transcribe', recording, '--format', 'json'],
      workspaceRootPath: dir,
      config: asrConfig('cloud', { provider: 'minimax' }),
      cloudKey: 'k',
      fetchImpl,
    })

    const payload = JSON.parse(result.output) as {
      utterances: Array<{ startMs: number; endMs: number; text: string; speaker?: string }>
    }
    expect(payload.utterances).toEqual([
      { startMs: 100, endMs: 900, text: '你好。' },
      { startMs: 1000, endMs: 1800, text: '再见。' },
    ])
  })

  it('refuses --speakers on where the route cannot separate speakers, before any request', async () => {
    const recording = join(dir, 'a.wav')
    writeFileSync(recording, 'not-really-wav')
    let calls = 0
    const fetchImpl = (async () => {
      calls += 1
      return new Response('', { status: 200 })
    }) as unknown as typeof fetch

    const refused = await executeAsrToolCommand({
      command: ['transcribe', recording, '--speakers', 'on'],
      workspaceRootPath: dir,
      config: asrConfig('cloud', { provider: 'openai' }),
      cloudKey: 'k',
      fetchImpl,
    })
    const malformed = await executeAsrToolCommand({
      command: ['transcribe', recording, '--speakers', 'maybe'],
      workspaceRootPath: dir,
      config: asrConfig('cloud', { provider: 'minimax' }),
      cloudKey: 'k',
      fetchImpl,
    })

    expect(refused.output).toContain('不区分说话人')
    expect(malformed.output).toContain('--speakers must be on or off')
    expect(calls).toBe(0)
  })

  it('an OpenAI-compatible server needs no key and uses the address and model it was given', async () => {
    mkdirSync(join(dir, 'assets'), { recursive: true })
    const recording = join(dir, 'assets', 'crisp.wav')
    writeFileSync(recording, 'not-really-wav')

    let seenUrl = ''
    let seenAuth: string | null = 'unset'
    let seenModel = ''
    let seenLanguage = ''
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      seenUrl = String(url)
      seenAuth = new Headers(init?.headers).get('Authorization')
      const form = init?.body as FormData
      seenModel = String(form.get('model') ?? '')
      seenLanguage = String(form.get('language') ?? '')
      return new Response(
        JSON.stringify({
          text: 'hello world',
          duration: 1.2,
          segments: [{ start: 0, end: 1.2, text: 'hello world' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as unknown as typeof fetch

    const out = join(dir, 'assets', 'crisp.srt')
    const result = await executeAsrToolCommand({
      command: ['transcribe', recording, '--out', out],
      workspaceRootPath: dir,
      config: asrConfig('cloud', {
        provider: 'openai',
        baseUrl: 'http://127.0.0.1:9000',
        model: 'large-v3',
        language: 'zh',
      }),
      cloudKey: null,
      fetchImpl,
    })

    expect(seenUrl).toBe('http://127.0.0.1:9000/v1/audio/transcriptions')
    expect(seenAuth).toBeNull()
    expect(seenModel).toBe('large-v3')
    // No --language flag: the language saved in Settings is the one sent.
    expect(seenLanguage).toBe('zh')
    expect(result.output).toContain('Wrote')
    expect(readFileSync(out, 'utf8')).toContain('00:00:00,000 --> 00:00:01,200')
  })

  it('answers with the JSON envelope when --format json is asked for', async () => {
    mkdirSync(join(dir, 'assets'), { recursive: true })
    const recording = join(dir, 'assets', 'c2.wav')
    writeFileSync(recording, 'not-really-wav')
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ text: 'hello world', duration: 1.2 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as unknown as typeof fetch

    const result = await executeAsrToolCommand({
      command: ['transcribe', recording, '--format', 'json'],
      workspaceRootPath: dir,
      config: asrConfig('cloud', { provider: 'openai' }),
      cloudKey: 'k',
      fetchImpl,
    })

    const payload = JSON.parse(result.output) as {
      ok: boolean
      text: string
      utterances: unknown[]
      durationMs?: number
      channel?: string
    }
    expect(payload).toMatchObject({
      ok: true,
      text: 'hello world',
      utterances: [],
      channel: 'OpenAI 兼容',
    })
    expect(payload.durationMs).toBe(1200)
  })

  it('answers with the SRT body when --format srt is asked for, without a file', async () => {
    mkdirSync(join(dir, 'assets'), { recursive: true })
    const recording = join(dir, 'assets', 'c3.wav')
    writeFileSync(recording, 'not-really-wav')
    const fetchImpl = (async () =>
      new Response(
        JSON.stringify({
          text: 'hello world',
          duration: 1.2,
          segments: [{ start: 0, end: 1.2, text: 'hello world' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as unknown as typeof fetch

    const result = await executeAsrToolCommand({
      command: ['transcribe', recording, '--format', 'srt'],
      workspaceRootPath: dir,
      config: asrConfig('cloud', { provider: 'openai' }),
      cloudKey: 'k',
      fetchImpl,
    })

    expect(result.output).toContain('00:00:00,000 --> 00:00:01,200')
    expect(result.output).toContain('hello world')
  })

  it('refuses cloud transcription when the saved provider is not one this app calls', async () => {
    mkdirSync(join(dir, 'assets'), { recursive: true })
    const recording = join(dir, 'assets', 'e.wav')
    writeFileSync(recording, 'not-really-wav')
    const result = await executeAsrToolCommand({
      command: ['transcribe', recording],
      workspaceRootPath: dir,
      config: asrConfig('cloud', { provider: 'deepseek' as never }),
      cloudKey: null,
    })
    expect(result.output).toContain('没有配置服务商')
  })

  it('separates a video soundtrack before transcribing it', async () => {
    mkdirSync(join(dir, 'assets'), { recursive: true })
    const video = join(dir, 'assets', 'clip.mp4')
    writeFileSync(video, 'not-really-mp4')

    let separatedTo = ''
    const fns = {
      extractAudio: async ({ path, out }: { path: string; out: string }) => {
        expect(path).toBe(video)
        separatedTo = out
        writeFileSync(out, 'wav-bytes')
        return { path: out, durationMs: 1_200, sampleRate: 16_000, byteLength: 9 }
      },
    }

    let calls = 0
    const fetchImpl = (async () => {
      calls += 1
      return new Response(
        JSON.stringify({
          text: 'hello world',
          duration: 1.2,
          segments: [{ start: 0, end: 1.2, text: 'hello world' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }) as unknown as typeof fetch

    const egressed: unknown[] = []
    const result = await executeAsrToolCommand({
      command: ['transcribe', video],
      workspaceRootPath: dir,
      config: asrConfig('cloud', { provider: 'openai' }),
      cloudKey: 'k',
      fetchImpl,
      fns,
      onEgress: (event) => egressed.push((event.input as { file?: string } | undefined)?.file),
    })

    expect(result.output).toContain('hello world')
    expect(calls).toBe(1)
    expect(separatedTo).toMatch(/\.wav$/)
    // The temp WAV is cleaned up, and the hand-off still names the file the caller asked about.
    expect(existsSync(separatedTo)).toBe(false)
    expect(egressed[0]).toBe(video)
  })

  it('refuses a video when this host has no decoder', async () => {
    mkdirSync(join(dir, 'assets'), { recursive: true })
    const video = join(dir, 'assets', 'clip.mp4')
    writeFileSync(video, 'not-really-mp4')
    const result = await executeAsrToolCommand({
      command: ['transcribe', video],
      workspaceRootPath: dir,
      config: asrConfig('cloud', { provider: 'openai' }),
      cloudKey: 'k',
    })
    expect(result.output).toContain('没有视频解码器')
    expect(result.output).toContain('video_tool extract-audio')
  })
})
