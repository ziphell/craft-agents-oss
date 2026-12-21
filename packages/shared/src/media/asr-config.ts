/**
 * Where recordings are turned into text.
 *
 * Recognition has two sides: the ONNX models on this machine, run by `asr-tool`, or a cloud wire
 * reached with the person's own key. That is a different kind of thing from a media generation
 * channel — the provider is a fixed wire, not a list of accounts — so it keeps its own small file
 * (`~/.craft-agent/asr.json`) and its own key instead of living inside `media-channels.json`.
 *
 * This module is deliberately pure: the settings page imports it, and nothing here touches the
 * disk. Reading and writing live in `asr.ts`.
 */

import { cleanBaseUrl } from './base-url.ts'

/** Where recognition runs. */
export type AsrMode = 'local' | 'cloud'

/**
 * The cloud recognisers this app calls, wire and all.
 *
 * Recognition is not a generation channel: nobody adds a speech account in Settings › Media
 * channels, and the vendor's resource id is provider knowledge rather than a person's choice. So
 * the wires live here, beside the settings that use them.
 *
 * Two wires are offered: MiniMax's hosted recogniser (speaker separation and timestamps in one
 * upload) and an OpenAI-compatible server (CrispASR and the like, usually on this machine and
 * usually keyless). The first entry is what a cloud mode with no chosen provider lands on; an old
 * settings file that named a provider this app no longer calls settles on it too.
 */
export const ASR_CLOUD_PROVIDERS = [
  {
    id: 'minimax',
    name: 'MiniMax 语音识别',
    docs: 'https://platform.minimax.cn/docs/api-reference/speech-to-text',
    // Hosted: one multipart upload, verbose_json carries segments with speaker labels.
    baseUrl: 'https://api.minimax.cn',
    submitPath: '/v1/speech_to_text',
    auth: { header: 'Authorization', prefix: 'Bearer ' },
    model: 'asr-1.0',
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

/** The wire ceiling of MiniMax's recogniser: one upload of at most 500 seconds / 50 MB. */
export const MINIMAX_ASR_LIMITS = {
  maxSeconds: 500,
  maxBytes: 50 * 1024 * 1024,
} as const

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
   * Optional API base URL override for the chosen wire (a gateway or proxy) — a host, `/v1`, or
   * the full endpoint. Empty uses the provider's official address. The settings form clears it
   * when the provider changes so one vendor's address never rides along to another.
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

/** The BCP-47 hints MiniMax's recogniser takes; `auto` lets it detect or mix languages. */
export const ASR_MINIMAX_LANGUAGES = [
  'auto',
  'zh',
  'yue',
  'ja',
  'ko',
  'th',
  'vi',
  'id',
  'ms',
  'fil',
  'en',
  'fr',
  'de',
  'es',
  'it',
  'pt',
  'pl',
  'ru',
  'uk',
  'ar',
  'tr',
] as const

/** The language options a wire offers; the local engine and an OpenAI-compatible server share the short list. */
export function asrLanguagesFor(provider: string | undefined): readonly string[] {
  return provider === 'minimax' ? ASR_MINIMAX_LANGUAGES : ASR_LANGUAGES
}

const text = (value: unknown): string | undefined => {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  return trimmed || undefined
}

/** A provider by id, or null for a name this app does not know how to call. */
export function asrCloudProvider(value: string | undefined) {
  const wanted = value?.trim()
  return ASR_CLOUD_PROVIDERS.find((provider) => provider.id === wanted) ?? null
}

/**
 * Join a base URL with a wire's submit path without repeating its own `/v1`.
 *
 * The wire's path already carries `/v1/...`, while OpenAI's docs describe the base as ending in `/v1`.
 * A full endpoint pasted as the base is kept as written.
 */
export function asrEndpoint(baseUrl: string, submitPath: string): string {
  const base = baseUrl.replace(/\/+$/, '')
  if (submitPath.startsWith('/v1/') && /\/v1$/.test(base)) return `${base}${submitPath.slice(3)}`
  if (base.toLowerCase().endsWith(submitPath.toLowerCase())) return base
  return `${base}${submitPath}`
}

/** The exact URL a cloud recogniser will POST to; undefined for an unknown provider. */
export function asrCloudEndpoint(
  providerId: string | undefined,
  baseUrl?: string,
): string | undefined {
  const provider = asrCloudProvider(providerId)
  if (!provider) return undefined
  return asrEndpoint(cleanBaseUrl(baseUrl) ?? provider.baseUrl, provider.submitPath)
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
          ...(baseUrl ? { baseUrl } : {}),
          ...(model ? { model } : {}),
          ...(cloudLanguage ? { language: cloudLanguage } : {}),
        }
      : {},
  }
}
