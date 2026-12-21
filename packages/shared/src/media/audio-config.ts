/**
 * Where audio is generated: Doubao Seed-Audio 1.5 on 火山方舟 (Ark), the one wire `audio_tool` speaks.
 *
 * Unlike speech synthesis (`tts.json`), there is one provider here and the generation parameters
 * travel per call (`--speed`, `--ref-audio`, …). The model defaults to Seed-Audio 1.5 and can be
 * overridden in Settings for compatible deployments. `audio.json` exists to opt in — saving the
 * settings file is what offers the tool — while the Ark API key lives in the credential store beside
 * the other speech keys. This module is deliberately pure.
 */

import { cleanBaseUrl } from './base-url.ts'

/** The default model `audio_tool` calls. */
export const SEED_AUDIO_MODEL = 'doubao-seed-audio-1-5-261128'

/**
 * Content Generation API base; the handler is `POST /contents/generations`. Used when `audio.json`
 * carries no `baseUrl` override (a third-party gateway can be configured in Settings).
 */
export const SEED_AUDIO_BASE_URL = 'https://ark.cn-beijing.volces.com/api/v3'

/** Credential-store name for the Ark API key. */
export const SEED_AUDIO_PROVIDER = 'seed-audio'

export const SEED_AUDIO_DOCS = 'https://docs.volcengine.com/docs/ark/seed-audio-1-5?lang=zh'

/** Output formats the tool writes; the wire also offers pcm/ogg_opus, which the tool does not. */
export const SEED_AUDIO_FORMATS = ['mp3', 'wav'] as const
export type SeedAudioFormat = (typeof SEED_AUDIO_FORMATS)[number]

export const SEED_AUDIO_SAMPLE_RATES = [8000, 16000, 24000, 32000, 44100, 48000] as const

/** Limits the API enforces, checked where a local file or prompt is read. */
export const SEED_AUDIO_LIMITS = {
  promptChars: 10_000,
  /** Reference audio files per generation request. */
  referenceAudios: 6,
  referenceAudioBytes: 15 * 1024 * 1024,
  referenceImageBytes: 10 * 1024 * 1024,
  /** Audio separation takes one recording, up to 90 MB. */
  separateAudioBytes: 90 * 1024 * 1024,
} as const

export interface AudioConfig {
  version: 1
  /** Optional API root override (e.g. `https://gateway.example.com/api/v3`); empty means 火山方舟. */
  baseUrl?: string
  /** Optional model id override; empty means `SEED_AUDIO_MODEL`. */
  model?: string
}

export const DEFAULT_AUDIO_CONFIG: AudioConfig = { version: 1 }

/** A file on disk read as the settings this app understands; unknown keys are dropped. */
export function normalizeAudioConfig(value: unknown): AudioConfig {
  const source = (value ?? {}) as Record<string, unknown>
  const baseUrl = cleanBaseUrl(typeof source.baseUrl === 'string' ? source.baseUrl : undefined)
  const model = typeof source.model === 'string' ? source.model.trim() : ''
  return {
    version: 1,
    ...(baseUrl ? { baseUrl } : {}),
    ...(model ? { model } : {}),
  }
}

/** The API root in effect for these settings, without a trailing slash. */
export function audioBaseUrl(config?: Pick<AudioConfig, 'baseUrl'>): string {
  return cleanBaseUrl(config?.baseUrl) ?? SEED_AUDIO_BASE_URL
}

/** The model id in effect for these settings. */
export function audioModel(config?: Pick<AudioConfig, 'model'>): string {
  return config?.model?.trim() || SEED_AUDIO_MODEL
}

/** The generation endpoint; a pasted full `/contents/generations` URL is used as-is. */
export function audioGenerationEndpoint(config?: Pick<AudioConfig, 'baseUrl'>): string {
  const base = audioBaseUrl(config)
  return /\/contents\/generations$/i.test(base) ? base : `${base}/contents/generations`
}
