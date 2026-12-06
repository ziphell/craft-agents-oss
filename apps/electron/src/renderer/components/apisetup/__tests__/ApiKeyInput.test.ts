import { describe, expect, it } from 'bun:test'
import {
  resolveCustomEndpointPayload,
  resolvePiAuthProviderForSubmit,
  resolvePresetStateForBaseUrlChange,
} from '../submit-helpers'
import { pickTierDefaults, resolveTierModels, tierSlotCount } from '../tier-models'

const MODELS = [
  { id: 'pi/zai-best', name: 'Best', costInput: 10, costOutput: 20, contextWindow: 200000, reasoning: true },
  { id: 'pi/zai-balanced', name: 'Balanced', costInput: 5, costOutput: 10, contextWindow: 200000, reasoning: true },
  { id: 'pi/zai-fast', name: 'Fast', costInput: 1, costOutput: 2, contextWindow: 128000, reasoning: false },
]

describe('ApiKeyInput tier hydration helpers', () => {
  it('resolveTierModels keeps saved tier selections when all are valid', () => {
    const saved = ['pi/zai-fast', 'pi/zai-balanced', 'pi/zai-best']
    const resolved = resolveTierModels(MODELS, saved)

    expect(resolved).toEqual({
      best: 'pi/zai-fast',
      default_: 'pi/zai-balanced',
      cheap: 'pi/zai-best',
    })
  })

  it('resolveTierModels preserves duplicate tiers when saved models are valid', () => {
    const saved = ['pi/zai-best', 'pi/zai-best', 'pi/zai-fast']
    const resolved = resolveTierModels(MODELS, saved)

    expect(resolved).toEqual({
      best: 'pi/zai-best',
      default_: 'pi/zai-best',
      cheap: 'pi/zai-fast',
    })
  })

  it('resolveTierModels falls back per-slot for invalid/missing saved values', () => {
    const resolved = resolveTierModels(MODELS, ['pi/zai-best', 'pi/not-real'])
    const defaults = pickTierDefaults(MODELS)

    expect(resolved).toEqual({
      best: 'pi/zai-best',
      default_: defaults.default_,
      cheap: defaults.cheap,
    })
  })

  // DeepSeek only has two models, so its three tiers always save with duplicate
  // ids and storage collapses them. A collapsed list must not be re-guessed: the
  // user picked Flash, not the "balanced default" V4 Pro.
  const DEEPSEEK = [
    { id: 'pi/deepseek-v4-pro', name: 'DeepSeek V4 Pro', costInput: 1.32, costOutput: 3.96, contextWindow: 1000000, reasoning: true },
    { id: 'pi/deepseek-flash', name: 'DeepSeek V4.1 Flash', costInput: 0.3, costOutput: 1.2, contextWindow: 1000000, reasoning: true },
  ]

  it('repeats the sole saved model across missing tiers instead of guessing', () => {
    const resolved = resolveTierModels(DEEPSEEK, ['pi/deepseek-flash'], 'pi/deepseek-flash')

    expect(resolved).toEqual({
      best: 'pi/deepseek-flash',
      default_: 'pi/deepseek-flash',
      cheap: 'pi/deepseek-flash',
    })
  })

  it('keeps the Fast tier from fastModel after a collapsed save', () => {
    const resolved = resolveTierModels(DEEPSEEK, ['pi/deepseek-v4-pro'], 'pi/deepseek-flash')

    expect(resolved).toEqual({
      best: 'pi/deepseek-v4-pro',
      default_: 'pi/deepseek-v4-pro',
      cheap: 'pi/deepseek-flash',
    })
  })

  it('tierSlotCount drops the Balanced slot when the catalog has fewer than 3 models', () => {
    expect(tierSlotCount(0)).toBe(1)
    expect(tierSlotCount(1)).toBe(1)
    expect(tierSlotCount(2)).toBe(2)
    expect(tierSlotCount(3)).toBe(3)
    expect(tierSlotCount(30)).toBe(3)
  })
})

describe('resolvePiAuthProviderForSubmit', () => {
  it('preserves the last non-custom provider when custom endpoint mode is selected', () => {
    expect(resolvePiAuthProviderForSubmit('custom', 'openai')).toBe('openai')
  })

  it('defaults custom endpoint mode to anthropic routing when none was selected yet', () => {
    expect(resolvePiAuthProviderForSubmit('custom', null)).toBe('anthropic')
  })

  it('passes through non-custom presets unchanged', () => {
    expect(resolvePiAuthProviderForSubmit('google', 'anthropic')).toBe('google')
  })
})

describe('resolvePresetStateForBaseUrlChange', () => {
  it('keeps a picked Custom when the typed URL matches a listed provider', () => {
    // DeepSeek's own endpoint, entered as a custom model — switching to the
    // built-in DeepSeek provider would drop the custom endpoint config.
    expect(resolvePresetStateForBaseUrlChange({
      matchedPreset: 'deepseek',
      activePreset: 'custom',
      activePresetHasEmptyUrl: true,
      lastNonCustomPreset: 'anthropic',
    })).toEqual({
      activePreset: 'custom',
      lastNonCustomPreset: 'anthropic',
    })
  })

  it('keeps Custom when the typed URL matches an endpoint preset too', () => {
    expect(resolvePresetStateForBaseUrlChange({
      matchedPreset: 'openrouter',
      activePreset: 'custom',
      activePresetHasEmptyUrl: true,
      lastNonCustomPreset: null,
    })).toEqual({
      activePreset: 'custom',
      lastNonCustomPreset: null,
    })
  })

  it('still follows the URL between provider presets', () => {
    expect(resolvePresetStateForBaseUrlChange({
      matchedPreset: 'deepseek',
      activePreset: 'openai',
      activePresetHasEmptyUrl: false,
      lastNonCustomPreset: 'openai',
    })).toEqual({
      activePreset: 'deepseek',
      lastNonCustomPreset: 'deepseek',
    })
  })

  it('preserves provider routing when editing a provider with an empty default URL', () => {
    expect(resolvePresetStateForBaseUrlChange({
      matchedPreset: 'custom',
      activePreset: 'azure-openai-responses',
      activePresetHasEmptyUrl: true,
      lastNonCustomPreset: 'azure-openai-responses',
    })).toEqual({
      activePreset: 'azure-openai-responses',
      lastNonCustomPreset: 'azure-openai-responses',
    })
  })

  it('falls back to custom while keeping the most recent matched provider', () => {
    expect(resolvePresetStateForBaseUrlChange({
      matchedPreset: 'custom',
      activePreset: 'openrouter',
      activePresetHasEmptyUrl: false,
      lastNonCustomPreset: 'openrouter',
    })).toEqual({
      activePreset: 'custom',
      lastNonCustomPreset: 'openrouter',
    })
  })
})

describe('resolveCustomEndpointPayload', () => {
  const BRANDED = new Set(['manifest'])

  it('routes branded openai-compat presets through openai-completions regardless of toggle', () => {
    expect(resolveCustomEndpointPayload({
      activePreset: 'manifest',
      baseUrl: 'https://app.manifest.build/v1',
      customApi: 'anthropic-messages',
      brandedOpenAiCompatPresets: BRANDED,
      fallbackPiAuthProvider: undefined,
    })).toEqual({
      customEndpoint: { api: 'openai-completions' },
      piAuthProvider: 'openai',
    })
  })

  it('honors the protocol toggle for the generic custom preset', () => {
    expect(resolveCustomEndpointPayload({
      activePreset: 'custom',
      baseUrl: 'https://my-endpoint.example.com',
      customApi: 'anthropic-messages',
      brandedOpenAiCompatPresets: BRANDED,
      fallbackPiAuthProvider: undefined,
    })).toEqual({
      customEndpoint: { api: 'anthropic-messages' },
      piAuthProvider: 'anthropic',
    })
  })

  it('returns no customEndpoint for a standard preset, passing through the fallback piAuth', () => {
    expect(resolveCustomEndpointPayload({
      activePreset: 'openrouter',
      baseUrl: 'https://openrouter.ai/api/v1',
      customApi: 'openai-completions',
      brandedOpenAiCompatPresets: BRANDED,
      fallbackPiAuthProvider: 'openrouter',
    })).toEqual({
      customEndpoint: undefined,
      piAuthProvider: 'openrouter',
    })
  })

  it('treats branded preset with empty URL as non-custom (no customEndpoint)', () => {
    expect(resolveCustomEndpointPayload({
      activePreset: 'manifest',
      baseUrl: '',
      customApi: 'openai-completions',
      brandedOpenAiCompatPresets: BRANDED,
      fallbackPiAuthProvider: undefined,
    })).toEqual({
      customEndpoint: undefined,
      piAuthProvider: undefined,
    })
  })
})
