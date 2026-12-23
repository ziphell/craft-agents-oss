import { describe, expect, it, afterEach } from 'bun:test'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import {
  ASR_LANGUAGES,
  ASR_MINIMAX_LANGUAGES,
  ASR_QWEN_LANGUAGES,
  asrCloudEndpoint,
  asrLanguagesFor,
  normalizeAsrConfig,
  qwenAsrCapabilities,
  type AsrConfig,
} from '../asr-config.ts'
import { asrCloudChannel, asrConfigProblem, asrReady, srtOf } from '../asr.ts'

const roots: string[] = []
const tempRoot = (): string => {
  const root = mkdtempSync(join(tmpdir(), 'craft-asr-'))
  roots.push(root)
  return root
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

const config = (overrides: Partial<AsrConfig> = {}): AsrConfig => ({
  version: 1,
  mode: 'local',
  local: {},
  cloud: {},
  ...overrides,
})

describe('speech settings on disk', () => {
  it('keeps only the fields it understands, trimmed', () => {
    expect(
      normalizeAsrConfig({
        version: 9,
        mode: 'cloud',
        local: { modelDir: '  /models  ', modelId: ' sensevoice ', language: ' zh ', extra: true },
        cloud: { provider: ' openai ', model: ' large-v3 ', baseUrl: 'https://x', extra: true },
      }),
    ).toEqual({
      version: 1,
      mode: 'cloud',
      local: { modelDir: '/models', modelId: 'sensevoice', language: 'zh' },
      cloud: { provider: 'openai', baseUrl: 'https://x', model: 'large-v3' },
    })
  })

  it('treats a blank or broken file as the defaults', () => {
    expect(normalizeAsrConfig(undefined)).toEqual(config())
    expect(normalizeAsrConfig({ local: { modelDir: '   ' } })).toEqual(config())
  })

  it('settles a cloud mode on the provider it can call, keeping the address fields', () => {
    expect(
      normalizeAsrConfig({
        mode: 'cloud',
        cloud: {
          provider: 'openai-asr',
          model: 'whisper',
          baseUrl: 'http://127.0.0.1:9000',
          language: 'zh',
        },
      }),
    ).toEqual(
      config({
        mode: 'cloud',
        cloud: {
          // Qwen is the first cloud wire, so an old provider name settles on it.
          provider: 'qwen',
          baseUrl: 'http://127.0.0.1:9000',
          model: 'whisper',
          language: 'zh',
        },
      }),
    )
  })

  it('offers the languages the local models know', () => {
    expect([...ASR_LANGUAGES]).toEqual(['auto', 'zh', 'en', 'ja', 'ko', 'yue'])
  })

  it('offers MiniMax its full BCP-47 list and keeps the short list for the local and OpenAI wires', () => {
    expect(ASR_MINIMAX_LANGUAGES).toContain('yue')
    for (const code of ['th', 'vi', 'fil', 'fr', 'de', 'ru', 'uk', 'ar', 'tr']) {
      expect(ASR_MINIMAX_LANGUAGES as readonly string[]).toContain(code)
    }
    expect(asrLanguagesFor('minimax')).toBe(ASR_MINIMAX_LANGUAGES)
    expect(asrLanguagesFor('qwen')).toBe(ASR_QWEN_LANGUAGES)
    expect(ASR_QWEN_LANGUAGES).toContain('zh')
    expect(ASR_QWEN_LANGUAGES).not.toContain('yue')
    expect(asrLanguagesFor('openai')).toBe(ASR_LANGUAGES)
    expect(asrLanguagesFor(undefined)).toBe(ASR_LANGUAGES)
  })
})

describe('Qwen model capabilities', () => {
  it('treats 3.0 as lacking speaker separation and dialect keeping, and everything else as having them', () => {
    expect(qwenAsrCapabilities('qwen-audio-3.1-asr-flash')).toEqual({
      speakerLabels: true,
      keepDialect: true,
    })
    expect(qwenAsrCapabilities('dashscope/qwen-audio-3.1-asr-flash')).toEqual({
      speakerLabels: true,
      keepDialect: true,
    })
    expect(qwenAsrCapabilities('qwen-audio-3.0-asr-flash')).toEqual({
      speakerLabels: false,
      keepDialect: false,
    })
    expect(qwenAsrCapabilities('my-gateway-alias')).toEqual({
      speakerLabels: true,
      keepDialect: true,
    })
  })
})

describe('what is wrong with the local engine', () => {
  it('names a directory that is not there', () => {
    expect(asrConfigProblem(config({ local: { modelDir: '/nope/nowhere' } }))).toContain(
      '模型目录不存在',
    )
  })

  it('says a directory holds no model yet', () => {
    const root = tempRoot()
    expect(asrConfigProblem(config({ local: { modelDir: root } }))).toContain('没有找到本地模型')
  })

  it('accepts a SenseVoice directory, and names a model that is not in it', () => {
    const root = tempRoot()
    const model = join(root, 'sensevoice')
    mkdirSync(model, { recursive: true })
    writeFileSync(join(model, 'model.int8.onnx'), 'x')
    writeFileSync(join(model, 'tokens.txt'), 'x')

    expect(asrConfigProblem(config({ local: { modelDir: root } }))).toBeUndefined()
    expect(
      asrConfigProblem(config({ local: { modelDir: root, modelId: 'other-model' } })),
    ).toContain('other-model')
  })
})

describe('when the speech door is offered', () => {
  it('needs a local model that is actually installed', () => {
    const empty = tempRoot()
    expect(asrReady(config({ local: { modelDir: empty } }))).toBe(false)

    const model = join(empty, 'sensevoice')
    mkdirSync(model, { recursive: true })
    writeFileSync(join(model, 'model.int8.onnx'), 'x')
    writeFileSync(join(model, 'tokens.txt'), 'x')
    expect(asrReady(config({ local: { modelDir: empty } }))).toBe(true)
  })

  it('accepts cloud recognition as soon as a provider is chosen', () => {
    expect(asrReady(config({ mode: 'cloud' }))).toBe(false)
    expect(asrReady(config({ mode: 'cloud', cloud: { provider: 'minimax' } }))).toBe(true)
    expect(asrReady(config({ mode: 'cloud', cloud: { provider: 'qwen' } }))).toBe(false)
    expect(
      asrReady(config({ mode: 'cloud', cloud: { provider: 'qwen', workspaceId: 'llm-1' } })),
    ).toBe(true)
  })
})

describe('the cloud side', () => {
  it('needs a provider, not a local model', () => {
    expect(asrConfigProblem(config({ mode: 'cloud' }))).toContain('没有选择服务商')
    expect(asrConfigProblem(config({ mode: 'cloud', cloud: { provider: 'minimax' } }))).toBeUndefined()
  })

  it('asks Qwen for a workspace id, or an address that already carries one', () => {
    expect(
      asrConfigProblem(config({ mode: 'cloud', cloud: { provider: 'qwen' } })),
    ).toContain('业务空间 ID')
    expect(
      asrConfigProblem(
        config({ mode: 'cloud', cloud: { provider: 'qwen', workspaceId: 'llm-1' } }),
      ),
    ).toBeUndefined()
    expect(
      asrConfigProblem(
        config({
          mode: 'cloud',
          cloud: { provider: 'qwen', baseUrl: 'https://llm-1.ap-southeast-1.maas.aliyuncs.com' },
        }),
      ),
    ).toBeUndefined()
  })

  it('is null when no provider was chosen — never a fallback', () => {
    expect(asrCloudChannel(config({ mode: 'cloud' }))).toBeNull()
  })

  it('builds the Qwen host from the workspace id, takes a custom model, and takes an override', () => {
    const channel = asrCloudChannel(
      config({
        mode: 'cloud',
        cloud: {
          provider: 'qwen',
          workspaceId: 'llm-1',
          model: 'dashscope/qwen-audio-3.1-asr-flash',
          speakerLabels: true,
        },
      }),
      'k-1',
    )
    expect(channel).toMatchObject({
      id: 'qwen',
      name: '通义千问语音识别',
      baseUrl: 'https://llm-1.cn-beijing.maas.aliyuncs.com',
      submitPath: '/api/v1/services/aigc/multimodal-generation/generation',
      model: 'dashscope/qwen-audio-3.1-asr-flash',
      apiKey: 'k-1',
    })
    expect(
      asrCloudChannel(
        config({ mode: 'cloud', cloud: { provider: 'qwen', workspaceId: 'llm-1' } }),
      )?.model,
    ).toBe('qwen-audio-3.1-asr-flash')
    expect(
      asrCloudChannel(config({ mode: 'cloud', cloud: { provider: 'qwen', workspaceId: 'llm-1' } }))
        ?.baseUrl,
    ).toBe('https://llm-1.cn-beijing.maas.aliyuncs.com')
    expect(
      asrCloudChannel(
        config({
          mode: 'cloud',
          cloud: { provider: 'qwen', workspaceId: 'llm-1', baseUrl: 'https://gateway.example' },
        }),
      ),
    ).toMatchObject({ baseUrl: 'https://gateway.example' })
    expect(
      asrCloudChannel(config({ mode: 'cloud', cloud: { provider: 'qwen' } })),
    ).toBeNull()
  })

  it('keeps the MiniMax model fixed and lets its address be overridden', () => {
    const channel = asrCloudChannel(
      config({
        mode: 'cloud',
        cloud: {
          provider: 'minimax',
          baseUrl: 'https://gateway.example',
          model: 'large-v3',
        },
      }),
      'k-1',
    )
    expect(channel).toMatchObject({
      id: 'minimax',
      name: 'MiniMax 语音识别',
      baseUrl: 'https://gateway.example',
      submitPath: '/v1/speech_to_text',
      model: 'asr-1.0',
      apiKey: 'k-1',
    })
    expect(asrCloudChannel(config({ mode: 'cloud', cloud: { provider: 'minimax' } }))).toMatchObject({
      baseUrl: 'https://api.minimax.cn',
    })
  })

  it('lets the OpenAI-compatible wire name its own address, model, and no key', () => {
    const channel = asrCloudChannel(
      config({
        mode: 'cloud',
        cloud: { provider: 'openai', baseUrl: 'http://127.0.0.1:9000', model: 'large-v3' },
      }),
    )
    expect(channel).toMatchObject({
      id: 'openai',
      baseUrl: 'http://127.0.0.1:9000',
      submitPath: '/v1/audio/transcriptions',
      model: 'large-v3',
    })
    expect(channel?.apiKey).toBeUndefined()
  })

  it('falls back to the wire default when no model was typed', () => {
    const channel = asrCloudChannel(config({ mode: 'cloud', cloud: { provider: 'openai' } }))
    expect(channel).toMatchObject({ baseUrl: 'http://127.0.0.1:8080', model: 'whisper-1' })
  })
})

describe('cloud endpoint preview', () => {
  it('resolves each wire default and accepts a host, /v1 or the full endpoint', () => {
    expect(
      asrCloudEndpoint('qwen', undefined, 'llm-1'),
    ).toBe(
      'https://llm-1.cn-beijing.maas.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation',
    )
    expect(
      asrCloudEndpoint(
        'qwen',
        'https://maas-api.st1.2345.cn/api/v1/services/aigc/multimodal-generation/generation',
      ),
    ).toBe('https://maas-api.st1.2345.cn/api/v1/services/aigc/multimodal-generation/generation')
    expect(asrCloudEndpoint('qwen')).toBeUndefined()
    expect(asrCloudEndpoint('minimax')).toBe('https://api.minimax.cn/v1/speech_to_text')
    expect(asrCloudEndpoint('minimax', 'https://gateway.example/v1')).toBe(
      'https://gateway.example/v1/speech_to_text',
    )
    expect(asrCloudEndpoint('openai')).toBe('http://127.0.0.1:8080/v1/audio/transcriptions')
    expect(asrCloudEndpoint('openai', 'http://127.0.0.1:9000/v1')).toBe(
      'http://127.0.0.1:9000/v1/audio/transcriptions',
    )
    expect(asrCloudEndpoint('openai', 'http://127.0.0.1:9000/v1/audio/transcriptions')).toBe(
      'http://127.0.0.1:9000/v1/audio/transcriptions',
    )
    expect(asrCloudEndpoint('unknown')).toBeUndefined()
  })
})

describe('subtitles', () => {
  it('writes one cue per sentence, with SRT timestamps', () => {
    expect(
      srtOf({
        text: 'one two',
        utterances: [
          { startMs: 0, endMs: 1250, text: 'one' },
          { startMs: 1250, endMs: 3_723_456, text: ' two ' },
        ],
      }),
    ).toBe('1\n00:00:00,000 --> 00:00:01,250\none\n\n2\n00:00:01,250 --> 01:02:03,456\ntwo')
  })

  it('falls back to one whole-file cue when no timings came back', () => {
    expect(srtOf({ text: 'hello', utterances: [], durationMs: 2000 })).toBe(
      '1\n00:00:00,000 --> 00:00:02,000\nhello',
    )
  })
})
