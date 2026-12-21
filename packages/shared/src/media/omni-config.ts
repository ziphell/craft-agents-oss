/**
 * Where recordings are understood: one omni model, chosen for the whole workspace.
 *
 * Understanding is not a chat connection's job — the model that listens (and reads short video)
 * answers `understand_tool` and nothing else, so it keeps its own small file
 * (`~/.craft-agent/omni.json`) and its own key, the same way recognition keeps `asr.json`.
 *
 * Omni models are few, and every one we target speaks the same wire — OpenAI-style
 * `chat/completions` with `input_audio` / `video_url` — so the providers are written down here as
 * presets rather than discovered. The OpenAI-compatible entry is the escape hatch: a relay, or a
 * local server (vLLM and the like), whose address the person may set and whose key is usually
 * empty.
 *
 * This module is deliberately pure: the settings page imports it, and nothing here touches the
 * disk. Reading and writing live in `omni.ts`.
 */

/**
 * How much one request may carry, per provider.
 *
 * These are the provider's own ceilings, not our preference: Ark takes a far larger audio body
 * than DashScope's compatible mode, whose 10 MB base64 string binds first. Sizes are raw file
 * bytes except `mediaBase64Bytes`, which is the encoded string a provider actually rejects —
 * base64 grows a file by 4/3, so a 7.5 MB file becomes a 10 MB string.
 */
/**
 * What the model accepts besides text.
 *
 * Understanding no longer borrows a vision connection: the model configured here answers every
 * route, so whether it hears, sees, or both is part of its definition. The presets are full omni
 * models; an OpenAI-compatible server may be a multimodal model without an audio path, and the
 * person declares that instead of the request discovering it with a 400.
 */
export interface OmniInputs {
  /** The model accepts `input_audio`. */
  audio: boolean
  /** The model accepts `image_url` frames. */
  images: boolean
}

export interface OmniLimits {
  /** Longest single media string, base64-encoded (also what per-image checks use). */
  mediaBase64Bytes: number
  /** Raw audio file. */
  audioBytes: number
  /**
   * How much audio one request may carry, in milliseconds.
   *
   * A provider cap, or a stricter product one: DashScope accepts three hours but only 10 MB of
   * base64, so past half an hour the soundtrack would have to drop to 8 kbps to fit. Thirty
   * minutes keeps it at 32 kbps, which is the quality this tool is for.
   */
  maxAudioMs: number
  /** Whole JSON request body. */
  bodyBytes: number
}

const MB = 1024 * 1024
const MINUTE = 60_000

/**
 * What an unknown wire gets: the strictest provider we target (DashScope's compatible mode).
 *
 * Being conservative there refuses a request Ark would have taken, which is the safe direction —
 * the other one spends an upload to learn the provider said no.
 */
export const DEFAULT_OMNI_LIMITS: OmniLimits = {
  mediaBase64Bytes: 10 * MB,
  audioBytes: (10 * MB * 3) / 4,
  maxAudioMs: 30 * MINUTE,
  bodyBytes: 64 * MB,
}

/** The omni providers this app calls, wire and all. */
export const OMNI_PROVIDERS = [
  {
    id: 'volcengine',
    name: '火山引擎（Doubao Seed）',
    docs: 'https://www.volcengine.com/docs/82379/1520757',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    models: ['doubao-seed-2-1-lite-260915'],
    // Ark's base64 route: 25 MB of audio, 120 minutes, a 64 MB request body.
    limits: {
      mediaBase64Bytes: 50 * MB,
      audioBytes: 25 * MB,
      maxAudioMs: 120 * MINUTE,
      bodyBytes: 64 * MB,
    },
    // Chat API takes the bare base64 string in `input_audio.data`; only its Responses API takes a
    // `data:` URI (in `audio_url`).
    audioDataUri: false,
    inputs: { audio: true, images: true },
  },
  {
    id: 'bailian',
    name: '阿里云百炼（Qwen Omni）',
    docs: 'https://docs.bailian.console.aliyun.com/zh/model-studio/qwen-api-via-openai-chat-completions',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    // `qwen3.8-omni-flash` is the one that fits this tool: 3 hours of audio, multiple media in
    // one request. Qwen3-Omni-Flash is deliberately absent — 20 minutes of audio and "text plus a
    // single medium", so it cannot take frames and a soundtrack together.
    models: ['qwen3.8-omni-flash'],
    // Compatible mode rejects a base64 media string at 10 MB; the file ceilings follow from that.
    limits: DEFAULT_OMNI_LIMITS,
    // Qwen's compatible mode is the exception to the standard: it wants `input_audio.data` as a
    // full `data:audio/...;base64,...` URI rather than the bare base64 string.
    audioDataUri: true,
    inputs: { audio: true, images: true },
  },
  {
    id: 'openai',
    name: 'OpenAI 兼容',
    docs: '',
    // A server on this machine that speaks OpenAI's chat completions with audio/video parts (vLLM
    // and the like); the person may point this at a relay instead.
    baseUrl: 'http://127.0.0.1:8000/v1',
    // No catalogue: the server names its own model.
    models: [] as string[],
    // Nothing is known about a server we have never seen, so the strictest budget applies.
    limits: DEFAULT_OMNI_LIMITS,
    // OpenAI's Chat Completions standard puts the bare base64 string in `input_audio.data` with
    // `format` beside it; the escape hatch follows that, so it works with standard servers
    // (including Ark-style ones). Qwen's data-URI exception lives on the Bailian preset.
    audioDataUri: false,
    // A server we have never seen: assume it is what the section says it is until the person
    // declares otherwise.
    inputs: { audio: true, images: true },
  },
] as const

export type OmniProvider = (typeof OMNI_PROVIDERS)[number]['id']

/**
 * The default "provider": the connection this conversation is already on.
 *
 * It is the `call_llm` model, not a second one — text and frames, no native audio. Picking a real
 * provider below replaces it outright; there is no fallback from a provider to this model.
 */
export const CONNECTED_PROVIDER = 'connection' as const
export type OmniProviderChoice = OmniProvider | typeof CONNECTED_PROVIDER

export interface OmniConfig {
  version: 1
  /**
   * Which model answers understanding. Absent or `connection` means the conversation's own
   * connection (like `call_llm`); a preset replaces it, and an unknown name falls back to the
   * connected model rather than guessing a wire.
   */
  provider?: OmniProviderChoice
  /**
   * The API base URL; empty means the provider's default (the selected vendor's endpoint, or the
   * local OpenAI-compatible server). A preset may be pointed at a relay or another region.
   */
  baseUrl?: string
  /**
   * The model id. On a preset provider it defaults to the first catalogue entry and may be
   * overridden with any id the server answers to; on the OpenAI-compatible wire it is required.
   */
  model?: string
  /**
   * OpenAI-compatible only: send `input_audio.data` as a Base64 Data URL
   * (`data:audio/...;base64,...`, what DashScope's compatible mode wants) instead of the bare
   * base64 string. Absent means the provider's own default (bare base64 on the standard wire); a
   * preset provider's own definition wins.
   */
  audioDataUri?: boolean
  /**
   * OpenAI-compatible only: whether the server's model accepts `input_audio`. Absent means yes;
   * a preset provider's own definition wins.
   */
  inputAudio?: boolean
  /**
   * OpenAI-compatible only: whether the server's model accepts pictures (`image_url`). Absent
   * means yes; a preset provider's own definition wins.
   */
  inputImages?: boolean
  /**
   * OpenAI-compatible only: how much soundtrack one request may carry, in seconds. Absent means
   * the wire's own budget (thirty minutes). A local model with a short native window — Gemma 4's
   * thirty seconds, for example — declares it here, and a longer window takes the transcript
   * route instead of being sent and silently truncated.
   */
  maxAudioSeconds?: number
}

/** What a person who has configured nothing gets: this conversation's connected model. */
export const DEFAULT_OMNI_CONFIG: OmniConfig = { version: 1, provider: CONNECTED_PROVIDER }

/** Whether understanding asks the conversation's own connection instead of a configured provider. */
export function omniConfigUsesConnection(config: OmniConfig): boolean {
  return config.provider === undefined || config.provider === CONNECTED_PROVIDER
}

const text = (value: unknown): string | undefined => {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  return trimmed || undefined
}

/** A provider by id, or null for a name this app does not know how to call. */
export function omniProvider(value: string | undefined) {
  const wanted = value?.trim()
  return OMNI_PROVIDERS.find((provider) => provider.id === wanted) ?? null
}

/**
 * The wire these settings resolve to: the base URL, model and size budget a request will use.
 *
 * Null means not configured — the caller falls back to the vision/transcript routes rather than
 * guessing a provider. Every provider takes the person's address when given, or its own default;
 * the same goes for a preset's model id, which may be overridden outside its catalogue.
 */
export function omniWire(
  config: OmniConfig,
): {
  provider: OmniProvider
  baseUrl: string
  model: string
  limits: OmniLimits
  /** Whether `input_audio.data` carries a `data:` URI or the bare base64 string. */
  audioDataUri: boolean
  /** What this model accepts besides text. */
  inputs: OmniInputs
} | null {
  const provider = omniProvider(config.provider)
  if (!provider) return null
  const openai = provider.id === 'openai'
  const baseUrl = config.baseUrl?.trim() || provider.baseUrl
  const model = config.model?.trim() || provider.models[0] || ''
  // A preset is what it is; the escape hatch is the one place a person declares capability.
  const inputs: OmniInputs = openai
    ? { audio: config.inputAudio !== false, images: config.inputImages !== false }
    : provider.inputs
  // A model's own listening window can only tighten the wire's budget, never exceed it.
  const maxAudioSeconds =
    openai && typeof config.maxAudioSeconds === 'number' && Number.isFinite(config.maxAudioSeconds)
      ? Math.floor(Math.min(config.maxAudioSeconds, provider.limits.maxAudioMs / 1000))
      : undefined
  const limits =
    maxAudioSeconds !== undefined && maxAudioSeconds > 0
      ? { ...provider.limits, maxAudioMs: maxAudioSeconds * 1000 }
      : provider.limits
  return {
    provider: provider.id,
    baseUrl,
    model,
    limits,
    audioDataUri: openai ? (config.audioDataUri ?? provider.audioDataUri) : provider.audioDataUri,
    inputs,
  }
}

/** A file on disk read as the settings this app understands; unknown keys are dropped. */
export function normalizeOmniConfig(value: unknown): OmniConfig {
  const source = (value ?? {}) as Record<string, unknown>
  const rawProvider = text(source.provider)
  // An absent or unknown name is the connected model: the safe default, never a guessed wire.
  const provider: OmniProviderChoice =
    rawProvider === CONNECTED_PROVIDER ? CONNECTED_PROVIDER : (omniProvider(rawProvider)?.id ?? CONNECTED_PROVIDER)
  const baseUrl = text(source.baseUrl)
  const model = text(source.model)
  const audioDataUri = typeof source.audioDataUri === 'boolean' ? source.audioDataUri : undefined
  const inputAudio = typeof source.inputAudio === 'boolean' ? source.inputAudio : undefined
  const inputImages = typeof source.inputImages === 'boolean' ? source.inputImages : undefined
  const maxAudioSeconds =
    typeof source.maxAudioSeconds === 'number' && Number.isFinite(source.maxAudioSeconds) && source.maxAudioSeconds > 0
      ? Math.floor(source.maxAudioSeconds)
      : undefined
  return {
    version: 1,
    provider,
    // Kept across providers so switching away and back does not lose them; only the
    // OpenAI-compatible wire reads the address, the audio format, the two capability flags and
    // the audio ceiling, and a preset reads its own catalogue entry and definition.
    ...(baseUrl ? { baseUrl } : {}),
    ...(model ? { model } : {}),
    ...(audioDataUri !== undefined ? { audioDataUri } : {}),
    ...(inputAudio !== undefined ? { inputAudio } : {}),
    ...(inputImages !== undefined ? { inputImages } : {}),
    ...(maxAudioSeconds !== undefined ? { maxAudioSeconds } : {}),
  }
}
