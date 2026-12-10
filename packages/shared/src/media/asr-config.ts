/**
 * Where recordings are turned into text.
 *
 * Recognition has two sides: the ONNX models on this machine, run by `asr-tool`, or one cloud
 * provider reached with the person's own key. That is a different kind of thing from a media
 * generation channel — the provider is a fixed wire, not a list of accounts — so it keeps its own
 * small file (`~/.craft-agent/asr.json`) and its own key instead of living inside
 * `media-channels.json`.
 *
 * This module is deliberately pure: the settings page imports it, and nothing here touches the
 * disk. Reading and writing live in `asr.ts`.
 */

/** Where recognition runs. */
export type AsrMode = 'local' | 'cloud'

/**
 * The cloud recognisers this app calls, wire and all.
 *
 * Recognition is not a generation channel: nobody adds a speech account in Settings › Media
 * channels, and the vendor's resource id is provider knowledge rather than a person's choice. So
 * the wires live here, beside the settings that use them.
 *
 * The first entry is what a person gets when they switch to cloud without choosing one. DeepSeek
 * is the default: it is on sale, it is cheap, and its per-request ceiling is handled here rather
 * than by the recording. Doubao's hosted flash tier retired, so it is no longer offered; an old
 * settings file that named it settles on the first wire. The OpenAI-compatible wire is a server
 * on this machine (CrispASR and the like), whose address the person may set and whose key is
 * usually empty.
 */
export const ASR_CLOUD_PROVIDERS = [
  {
    id: 'deepseek',
    name: 'DeepSeek 语音识别',
    docs: 'https://api-docs.deepseek.com/zh-cn/guides/asr/',
    baseUrl: 'https://api.deepseek.com',
    // One upload, one answer — but a short one: 120 seconds and 8 MB per request, and no clock in
    // the reply. `chunked-asr` cuts the recording to fit and puts the words back on the cut.
    submitPath: '/v1/tools/asr',
    auth: { header: 'Authorization', prefix: 'Bearer ' },
    // The endpoint takes no model id; empty means "the wire's own".
    model: '',
  },
  {
    id: 'bailian',
    name: '阿里云百炼（Qwen-Audio-ASR）',
    docs: 'https://docs.bailian.console.aliyun.com/zh/model-studio/non-realtime-speech-recognition-user-guide',
    // Built from the business workspace id; the region decides the host. A settings file that has
    // no workspace id cannot resolve this wire, which is refused where the request is made.
    baseUrl: '',
    submitPath: '/api/v1/services/aigc/multimodal-generation/generation',
    auth: { header: 'Authorization', prefix: 'Bearer ' },
    model: 'qwen-audio-3.1-asr-flash',
  },
  {
    id: 'openai',
    name: 'OpenAI 兼容',
    docs: 'https://platform.openai.com/docs/api-reference/audio/createTranscription',
    // A server on this machine that speaks OpenAI's transcription API (CrispASR and the like);
    // the person may point this at vLLM or a relay instead.
    baseUrl: 'http://127.0.0.1:8080',
    submitPath: '/v1/audio/transcriptions',
    auth: { header: 'Authorization', prefix: 'Bearer ' },
    model: 'whisper-1',
  },
] as const

/** The Bailian ASR models this app offers. 3.1 adds native polish and speaker labels. */
export const ASR_BAILIAN_MODELS = ['qwen-audio-3.1-asr-flash', 'qwen-audio-3.0-asr-flash'] as const
export const ASR_BAILIAN_REGIONS = ['cn-beijing', 'ap-southeast-1'] as const
export type AsrBailianRegion = (typeof ASR_BAILIAN_REGIONS)[number]
/** Bailian's language hints; `auto` lets the model detect. */
export const ASR_BAILIAN_LANGUAGES = ['auto', 'zh', 'en', 'ja', 'ko'] as const

export type AsrCloudProvider = (typeof ASR_CLOUD_PROVIDERS)[number]['id']

/** A provider's wire, with the key and the address/model it will actually call. */
export type AsrCloudWire = Omit<(typeof ASR_CLOUD_PROVIDERS)[number], 'baseUrl' | 'model'> & {
  baseUrl: string
  model: string
  apiKey?: string
}

export interface AsrLocalSettings {
  /** Empty means `~/.craft-agent/models` (see `localSherpaRoot`). */
  modelDir?: string
  /** Empty means the first usable model found under the root. */
  modelId?: string
  /** A hint for the model: `auto` lets SenseVoice decide, otherwise `zh` / `en` / `ja` / `ko` / `yue`. */
  language?: string
}

export interface AsrCloudSettings {
  /** The provider a key was saved under; the wire itself is provider knowledge. */
  provider?: AsrCloudProvider
  /**
   * The address of the OpenAI-compatible server; empty means its default on this machine. Fixed
   * wires ignore it: a fixed wire must not become another vendor's wire because a URL was left
   * behind.
   */
  baseUrl?: string
  /**
   * The model id the OpenAI-compatible server answers to; empty means `whisper-1`. CrispASR
   * ignores the id, while vLLM-style servers may require their own.
   */
  model?: string
  /**
   * A language hint for cloud recognition (`auto` lets the service detect it). Each wire maps it to
   * what it understands; empty means the provider's own default.
   */
  language?: string
  /** Bailian only: the business workspace id (the endpoint subdomain). */
  workspaceId?: string
  /** Bailian only: which regional endpoint. */
  region?: AsrBailianRegion
}

export interface AsrConfig {
  version: 1
  mode: AsrMode
  local: AsrLocalSettings
  cloud: AsrCloudSettings
}

/** What a person who has configured nothing gets: local recognition, language auto. */
export const DEFAULT_ASR_CONFIG: AsrConfig = { version: 1, mode: 'local', local: {}, cloud: {} }

/** The languages the local models are known by; `auto` is SenseVoice's own detection. */
export const ASR_LANGUAGES = ['auto', 'zh', 'en', 'ja', 'ko', 'yue'] as const

const text = (value: unknown): string | undefined => {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  return trimmed || undefined
}

/** A provider by id, or null for a name this app does not know how to call. */
export function asrCloudProvider(value: string | undefined) {
  const wanted = value?.trim()
  return ASR_CLOUD_PROVIDERS.find((provider) => provider.id === wanted) ?? null
}

/** A file on disk read as the settings this app understands; unknown keys are dropped. */
export function normalizeAsrConfig(value: unknown): AsrConfig {
  const source = (value ?? {}) as {
    mode?: unknown
    local?: Record<string, unknown>
    cloud?: Record<string, unknown>
  }
  const local = (source.local ?? {}) as Record<string, unknown>
  const cloud = (source.cloud ?? {}) as Record<string, unknown>
  const modelDir = text(local.modelDir)
  const modelId = text(local.modelId)
  const language = text(local.language)
  const mode = source.mode === 'cloud' ? 'cloud' : 'local'
  // A cloud mode always names a wire: an old settings file that chose a provider this app no longer
  // calls settles on the first one, and a missing key is reported where the request is made.
  const provider = asrCloudProvider(text(cloud.provider)) ?? (mode === 'cloud' ? ASR_CLOUD_PROVIDERS[0] : null)
  const baseUrl = text(cloud.baseUrl)
  const model = text(cloud.model)
  const cloudLanguage = text(cloud.language)
  const workspaceId = text(cloud.workspaceId)
  const region =
    cloud.region === 'ap-southeast-1' || cloud.region === 'cn-beijing'
      ? (cloud.region as AsrBailianRegion)
      : undefined
  return {
    version: 1,
    mode,
    local: {
      ...(modelDir ? { modelDir } : {}),
      ...(modelId ? { modelId } : {}),
      ...(language ? { language } : {}),
    },
    cloud: provider
      ? {
          provider: provider.id,
          // Kept across providers so switching away and back does not lose them; only the
          // OpenAI-compatible wire reads the address, model and language hint — DeepSeek detects
          // the language itself.
          ...(baseUrl ? { baseUrl } : {}),
          ...(model ? { model } : {}),
          ...(cloudLanguage ? { language: cloudLanguage } : {}),
          ...(workspaceId ? { workspaceId } : {}),
          ...(region ? { region } : {}),
        }
      : {},
  }
}
