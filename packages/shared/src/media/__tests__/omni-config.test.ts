import { describe, expect, test } from 'bun:test'
import {
  DEFAULT_OMNI_LIMITS,
  normalizeOmniConfig,
  omniProvider,
  omniWire,
} from '../omni-config.ts'
import { omniConfigProblem, omniReady, omniUsesConnection } from '../omni.ts'

describe('the omni provider presets', () => {
  test('a known id resolves, an unknown one does not', () => {
    expect(omniProvider('volcengine')?.id).toBe('volcengine')
    expect(omniProvider('bailian')?.id).toBe('bailian')
    expect(omniProvider('openai')?.id).toBe('openai')
    expect(omniProvider('dashscope')).toBeNull()
    expect(omniProvider(undefined)).toBeNull()
  })

  test('each provider keeps its own upload budget', () => {
    // Ark takes far more audio than DashScope's compatible mode, whose 10 MB string binds first.
    expect(omniWire({ version: 1, provider: 'volcengine' })?.limits.audioBytes).toBe(25 * 1024 * 1024)
    expect(omniWire({ version: 1, provider: 'bailian' })?.limits).toEqual(DEFAULT_OMNI_LIMITS)
    // An unknown wire is held to the strictest budget.
    expect(omniWire({ version: 1, provider: 'openai', model: 'm' })?.limits).toEqual(DEFAULT_OMNI_LIMITS)
  })

  test('each provider keeps its own audio length', () => {
    // Ark takes two hours; DashScope is held to half an hour so the soundtrack stays at 32 kbps.
    expect(omniWire({ version: 1, provider: 'volcengine' })?.limits.maxAudioMs).toBe(120 * 60_000)
    expect(omniWire({ version: 1, provider: 'bailian' })?.limits.maxAudioMs).toBe(30 * 60_000)
  })

  test('a local model can declare a shorter listening window', () => {
    // Gemma 4 hears thirty seconds per request; the ceiling only tightens the wire's own budget.
    expect(
      omniWire({ version: 1, provider: 'openai', model: 'm', maxAudioSeconds: 30 })?.limits.maxAudioMs,
    ).toBe(30_000)
    expect(
      omniWire({ version: 1, provider: 'openai', model: 'm', maxAudioSeconds: 60 * 60 })?.limits.maxAudioMs,
    ).toBe(DEFAULT_OMNI_LIMITS.maxAudioMs)
    // A preset is defined by its own wire; the field does not apply.
    expect(
      omniWire({ version: 1, provider: 'volcengine', maxAudioSeconds: 30 })?.limits.maxAudioMs,
    ).toBe(120 * 60_000)
  })

  test('the audio data form follows the provider, and the OpenAI-compatible wire can switch it', () => {
    // The standard Chat API takes the bare base64 string; DashScope's compatible mode is the
    // exception and takes a Base64 Data URL.
    expect(omniWire({ version: 1, provider: 'volcengine' })?.audioDataUri).toBe(false)
    expect(omniWire({ version: 1, provider: 'bailian' })?.audioDataUri).toBe(true)
    expect(omniWire({ version: 1, provider: 'openai', model: 'm' })?.audioDataUri).toBe(false)
    // A Bailian-style relay can opt into Data URI on the escape hatch; presets keep their own.
    expect(omniWire({ version: 1, provider: 'openai', model: 'm', audioDataUri: true })?.audioDataUri).toBe(true)
    expect(
      omniWire({ version: 1, provider: 'volcengine', audioDataUri: true })?.audioDataUri,
    ).toBe(false)
    expect(
      omniWire({ version: 1, provider: 'bailian', audioDataUri: false })?.audioDataUri,
    ).toBe(true)
  })

  test('the presets accept both sound and frames', () => {
    expect(omniWire({ version: 1, provider: 'volcengine' })?.inputs).toEqual({ audio: true, images: true })
    expect(omniWire({ version: 1, provider: 'bailian' })?.inputs).toEqual({ audio: true, images: true })
  })

  test('the OpenAI-compatible wire declares what the server takes, defaulting to both', () => {
    expect(omniWire({ version: 1, provider: 'openai', model: 'm' })?.inputs).toEqual({
      audio: true,
      images: true,
    })
    expect(
      omniWire({ version: 1, provider: 'openai', model: 'm', inputAudio: false })?.inputs,
    ).toEqual({ audio: false, images: true })
    expect(
      omniWire({
        version: 1,
        provider: 'openai',
        model: 'm',
        inputAudio: false,
        inputImages: false,
      })?.inputs,
    ).toEqual({ audio: false, images: false })
  })
})

describe('what the settings resolve to', () => {
  test('the connected default has no workspace wire, and that is not a problem', () => {
    expect(omniWire({ version: 1 })).toBeNull()
    expect(omniConfigProblem({ version: 1 })).toBeUndefined()
    expect(omniReady({ version: 1 })).toBe(false)
    expect(omniUsesConnection({ version: 1 })).toBe(true)
  })

  test('a real provider replaces the connected model outright', () => {
    expect(omniUsesConnection({ version: 1, provider: 'bailian' })).toBe(false)
    expect(omniWire({ version: 1, provider: 'connection' })).toBeNull()
  })

  test('a preset fills its own base URL and first catalogue model', () => {
    const wire = omniWire({ version: 1, provider: 'bailian' })
    expect(wire?.baseUrl).toBe('https://dashscope.aliyuncs.com/compatible-mode/v1')
    expect(wire?.model).toBe('qwen3.8-omni-flash')
    expect(omniReady({ version: 1, provider: 'bailian' })).toBe(true)
  })

  test('a picked model overrides the catalogue default', () => {
    const wire = omniWire({ version: 1, provider: 'volcengine', model: 'doubao-seed-2-0-mini-260428' })
    expect(wire?.model).toBe('doubao-seed-2-0-mini-260428')
  })

  test('a preset takes a custom base URL, or its own when empty', () => {
    expect(
      omniWire({ version: 1, provider: 'volcengine', baseUrl: ' https://proxy.example.com/api/v3 ' })
        ?.baseUrl,
    ).toBe('https://proxy.example.com/api/v3')
    expect(omniWire({ version: 1, provider: 'bailian', baseUrl: '   ' })?.baseUrl).toBe(
      'https://dashscope.aliyuncs.com/compatible-mode/v1',
    )
    expect(omniWire({ version: 1, provider: 'openai', model: 'm' })?.baseUrl).toBe(
      'http://127.0.0.1:8000/v1',
    )
  })

  test('a preset takes a model id outside its catalogue', () => {
    expect(omniWire({ version: 1, provider: 'bailian', model: 'qwen3.5-omni-plus' })?.model).toBe(
      'qwen3.5-omni-plus',
    )
    expect(omniWire({ version: 1, provider: 'volcengine', model: 'ep-20260101-custom' })?.model).toBe(
      'ep-20260101-custom',
    )
  })

  test('the OpenAI-compatible wire takes the person’s address, or its local default', () => {
    expect(omniWire({ version: 1, provider: 'openai', model: 'omni', baseUrl: ' http://10.0.0.2:8000/v1 ' })?.baseUrl)
      .toBe('http://10.0.0.2:8000/v1')
    expect(omniWire({ version: 1, provider: 'openai', model: 'omni' })?.baseUrl).toBe('http://127.0.0.1:8000/v1')
  })

  test('the OpenAI-compatible wire without a model is half-written: named, not silent', () => {
    const config = { version: 1 as const, provider: 'openai' as const }
    expect(omniWire(config)?.model).toBe('')
    expect(omniConfigProblem(config)).toContain('模型名')
    expect(omniReady(config)).toBe(false)
  })
})

describe('a file on disk read as settings', () => {
  test('unknown keys are dropped, and an unknown provider falls back to the connected model', () => {
    expect(normalizeOmniConfig({ provider: 'dashscope', model: 'x', what: 1 })).toEqual({
      version: 1,
      provider: 'connection',
      model: 'x',
    })
    expect(normalizeOmniConfig({})).toEqual({ version: 1, provider: 'connection' })
  })

  test('empty strings settle on absent', () => {
    expect(normalizeOmniConfig({ provider: ' bailian ', baseUrl: '  ', model: '' })).toEqual({
      version: 1,
      provider: 'bailian',
    })
  })

  test('capability flags survive only as booleans', () => {
    expect(
      normalizeOmniConfig({ provider: 'openai', model: 'm', inputAudio: false, inputImages: 'no' }),
    ).toEqual({ version: 1, provider: 'openai', model: 'm', inputAudio: false })
  })

  test('the audio format survives only as a boolean', () => {
    expect(normalizeOmniConfig({ provider: 'openai', model: 'm', audioDataUri: true })).toEqual({
      version: 1,
      provider: 'openai',
      model: 'm',
      audioDataUri: true,
    })
    expect(normalizeOmniConfig({ provider: 'openai', model: 'm', audioDataUri: false })).toEqual({
      version: 1,
      provider: 'openai',
      model: 'm',
      audioDataUri: false,
    })
    expect(normalizeOmniConfig({ provider: 'openai', model: 'm', audioDataUri: 'true' })).toEqual({
      version: 1,
      provider: 'openai',
      model: 'm',
    })
  })

  test('the audio ceiling survives as a positive whole number of seconds', () => {
    expect(
      normalizeOmniConfig({ provider: 'openai', model: 'm', maxAudioSeconds: 30 }),
    ).toEqual({ version: 1, provider: 'openai', model: 'm', maxAudioSeconds: 30 })
    expect(
      normalizeOmniConfig({ provider: 'openai', model: 'm', maxAudioSeconds: 30.9 }),
    ).toEqual({ version: 1, provider: 'openai', model: 'm', maxAudioSeconds: 30 })
    expect(normalizeOmniConfig({ provider: 'openai', model: 'm', maxAudioSeconds: 0 })).toEqual({
      version: 1,
      provider: 'openai',
      model: 'm',
    })
    expect(normalizeOmniConfig({ provider: 'openai', model: 'm', maxAudioSeconds: '30' })).toEqual({
      version: 1,
      provider: 'openai',
      model: 'm',
    })
  })
})
