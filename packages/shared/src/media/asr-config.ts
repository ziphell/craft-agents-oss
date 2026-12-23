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

/** One cloud recogniser's wire: where it lives, how it authenticates, and which model answers. */
export interface AsrCloudProviderSpec {
  readonly id: 'qwen' | 'minimax' | 'openai'
  readonly name: string
  readonly docs: string
  /** Default origin; empty when the origin itself carries the account's workspace id. */
  readonly baseUrl: string
  /** A host pattern with `{workspaceId}` for wires whose origin is per workspace. */
  readonly workspaceBaseUrl?: string
  readonly submitPath: string
  readonly auth: { readonly header: string; readonly prefix: string }
  readonly model: string
}

/**
 * The cloud recognisers this app calls, wire and all.
 *
 * Recognition is not a generation channel: nobody adds a speech account in Settings › Media
 * channels, and the vendor's resource id is provider knowledge rather than a person's choice. So
 * the wires live here, beside the settings that use them.
 *
 * Three wires are offered: Qwen-Audio-ASR on Bailian (sync JSON with sentence/word timestamps,
 * optional speaker labels) and MiniMax's hosted recogniser (speaker separation and timestamps in
 * one multipart upload) both read the person's own key, while an OpenAI-compatible server
 * (CrispASR and the like, usually on this machine and usually keyless) takes an address. The first
 * entry is what a cloud mode with no chosen provider lands on; an old settings file that named a
 * provider this app no longer calls settles on it too.
 */
export const ASR_CLOUD_PROVIDERS: readonly AsrCloudProviderSpec[] = [
  {
    id: 'qwen',
    name: '通义千问语音识别',
    docs: 'https://help.aliyun.com/zh/model-studio/qwen-audio-asr-http-api',
    // The host is workspace-scoped: https://{workspaceId}.cn-beijing.maas.aliyuncs.com, so the
    // address is built from the workspace id the person saves (or a full baseUrl override).
    baseUrl: '',
    workspaceBaseUrl: 'https://{workspaceId}.cn-beijing.maas.aliyuncs.com',
    submitPath: '/api/v1/services/aigc/multimodal-generation/generation',
    auth: { header: 'Authorization', prefix: 'Bearer ' },
    model: 'qwen-audio-3.1-asr-flash',
  },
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
]

/** The wire ceiling of Qwen-Audio-ASR's sync call: one upload of at most 5 minutes / 2 GB. */
export const QWEN_ASR_LIMITS = {
  maxSeconds: 300,
  maxBytes: 2 * 1024 ** 3,
} as const

/** The wire ceiling of MiniMax's recogniser: one upload of at most 500 seconds / 50 MB. */
export const MINIMAX_ASR_LIMITS = {
  maxSeconds: 500,
  maxBytes: 50 * 1024 * 1024,
} as const

export type AsrCloudProvider = AsrCloudProviderSpec['id']

/** A provider's wire, with the key and the address/model it will actually call. */
export type AsrCloudWire = Omit<AsrCloudProviderSpec, 'baseUrl' | 'model'> & {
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
   * The Bailian workspace id some wires live under (Qwen-Audio-ASR's host starts with it). The
   * settings form clears it when the provider changes so one vendor's workspace never rides along
   * to another.
   */
  workspaceId?: string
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
  /**
   * Whether the provider labels who spoke each sentence (`S1`, `S2`…). Only Qwen-Audio-ASR offers
   * this as an opt-in; off keeps its language hint and dialect handling working.
   */
  speakerLabels?: boolean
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

/** The language codes Qwen-Audio-ASR takes as hints; `auto` lets it detect the language itself. */
export const ASR_QWEN_LANGUAGES = [
  'auto',
  'zh',
  'en',
  'ja',
  'ko',
  'vi',
  'th',
  'id',
  'ms',
  'tl',
  'hi',
  'ar',
  'fr',
  'de',
  'es',
  'pt',
  'ru',
  'it',
  'nl',
  'sv',
  'da',
  'fi',
  'no',
  'el',
  'pl',
  'cs',
  'hu',
  'ro',
  'bg',
  'hr',
  'sk',
  'tr',
  'fa',
  'mr',
  'ml',
  'ne',
  'ky',
  'az',
  'ka',
  'hy',
  'sl',
  'sq',
  'et',
  'lv',
  'lt',
  'ca',
  'eu',
  'gl',
  'or',
  'dv',
  'as',
  'kmr',
  'tig',
  'fy',
  'ba',
  'be',
  'tt',
  'ia',
  'mhr',
  'tok',
] as const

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
  if (provider === 'qwen') return ASR_QWEN_LANGUAGES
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
 * What a Qwen-Audio-ASR model id promises.
 *
 * A gateway may prefix or alias the id (`dashscope/qwen-audio-3.1-asr-flash`), and 3.1 is the
 * model that added speaker separation and dialect keeping — 3.0 ignores both parameters. The wire
 * decides by name: anything that names `qwen-audio-3.0` lacks them, everything else (3.1 or an
 * alias that hides the version) is assumed to have them.
 */
export function qwenAsrCapabilities(model: string | undefined): {
  speakerLabels: boolean
  keepDialect: boolean
} {
  const id = model?.trim().toLowerCase() ?? ''
  const legacy = /qwen-audio-3\.0/.test(id)
  return { speakerLabels: !legacy, keepDialect: !legacy }
}

/**
 * The origin a provider's wire lives at, or empty when its address still needs a workspace id.
 *
 * A saved `baseUrl` override wins — that is how a gateway, a proxy, or a Singapore workspace is
 * pointed at. Otherwise the provider's own host applies; for Qwen that host starts with the
 * Bailian workspace id, so without one there is no address to call yet.
 */
export function asrCloudBaseUrl(
  provider: AsrCloudProviderSpec,
  settings: Pick<AsrCloudSettings, 'baseUrl' | 'workspaceId'>,
): string {
  const override = cleanBaseUrl(settings.baseUrl)
  if (override) return override
  if (provider.workspaceBaseUrl) {
    const workspaceId = settings.workspaceId?.trim()
    return workspaceId ? provider.workspaceBaseUrl.replace('{workspaceId}', workspaceId) : ''
  }
  return provider.baseUrl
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

/** The exact URL a cloud recogniser will POST to; undefined for an unknown provider or a missing workspace id. */
export function asrCloudEndpoint(
  providerId: string | undefined,
  baseUrl?: string,
  workspaceId?: string,
): string | undefined {
  const provider = asrCloudProvider(providerId)
  if (!provider) return undefined
  const resolved = asrCloudBaseUrl(provider, {
    ...(baseUrl ? { baseUrl } : {}),
    ...(workspaceId ? { workspaceId } : {}),
  })
  if (!resolved) return undefined
  return asrEndpoint(resolved, provider.submitPath)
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
  const workspaceId = text(cloud.workspaceId)
  const baseUrl = text(cloud.baseUrl)
  const model = text(cloud.model)
  const cloudLanguage = text(cloud.language)
  const speakerLabels = cloud.speakerLabels === true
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
          ...(workspaceId ? { workspaceId } : {}),
          ...(baseUrl ? { baseUrl } : {}),
          ...(model ? { model } : {}),
          ...(cloudLanguage ? { language: cloudLanguage } : {}),
          ...(speakerLabels ? { speakerLabels: true } : {}),
        }
      : {},
  }
}
