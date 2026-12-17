/**
 * Audio generation with Seed-Audio 1.5 on 火山方舟 (Ark Content Generation API).
 *
 * The file side (`audio.json`) opts the workspace in; the Ark API key lives in the credential
 * store. One synchronous request returns the audio URL (24 h) and, when asked, an SRT URL — both
 * are downloaded here so the caller only ever sees bytes. Only the non-video tasks are wired:
 * text-to-audio and multimodal reference-to-audio (audio, image or a fixed speaker id), plus the
 * audio-separation task. Video references, dubbing and TOS uploads are deliberately absent.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, extname, join } from 'node:path'
import { CONFIG_DIR } from '../config/paths.ts'
import {
  DEFAULT_AUDIO_CONFIG,
  audioGenerationEndpoint,
  normalizeAudioConfig,
  SEED_AUDIO_FORMATS,
  SEED_AUDIO_LIMITS,
  SEED_AUDIO_MODEL,
  SEED_AUDIO_PROVIDER,
  SEED_AUDIO_SAMPLE_RATES,
  type AudioConfig,
  type SeedAudioFormat,
} from './audio-config.ts'
import { readAudioSecret } from './secrets.ts'

export const AUDIO_CONFIG_FILE = 'audio.json'

export function audioConfigPath(): string {
  return join(CONFIG_DIR, AUDIO_CONFIG_FILE)
}

/** The settings, read from disk. */
export function readAudioConfig(): { config: AudioConfig; problem?: string } {
  const path = audioConfigPath()
  if (!existsSync(path)) return { config: DEFAULT_AUDIO_CONFIG }
  try {
    return { config: normalizeAudioConfig(JSON.parse(readFileSync(path, 'utf8'))) }
  } catch (error) {
    return {
      config: DEFAULT_AUDIO_CONFIG,
      problem: `${path} 读不了：${error instanceof Error ? error.message : String(error)}`,
    }
  }
}

/**
 * Whether the workspace has opted into audio generation. A missing `audio.json` keeps `audio_tool`
 * out of the tool surface entirely; saving the settings file is the opt-in.
 */
export function audioReady(): boolean {
  return existsSync(audioConfigPath())
}

export function writeAudioConfig(config: AudioConfig): AudioConfig {
  const path = audioConfigPath()
  mkdirSync(dirname(path), { recursive: true })
  const normalized = normalizeAudioConfig(config)
  writeFileSync(path, `${JSON.stringify(normalized, null, 2)}\n`, 'utf8')
  return normalized
}

const fail = (message: string): { ok: false; message: string } => ({ ok: false, message })

class InputError extends Error {}

const IMAGE_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
  '.gif': 'image/gif',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
}

function audioDataUri(source: string, maxBytes: number, label: string): string {
  const trimmed = source.trim()
  if (!existsSync(trimmed)) throw new InputError(`${label} 不存在：${trimmed}。`)
  const ext = extname(trimmed).toLowerCase()
  if (ext !== '.wav' && ext !== '.mp3') {
    throw new InputError(`${label} 只支持 wav 或 mp3：${trimmed}。`)
  }
  const bytes = readFileSync(trimmed)
  if (bytes.byteLength > maxBytes) {
    throw new InputError(
      `${label} 超过 ${Math.round(maxBytes / 1024 / 1024)} MB 上限：${trimmed}。`,
    )
  }
  // The API accepts `wav` and `mp3` subtypes only — `audio/mpeg` is rejected as unsupported.
  const mime = ext === '.wav' ? 'audio/wav' : 'audio/mp3'
  return `data:${mime};base64,${bytes.toString('base64')}`
}

function imageDataUri(source: string, maxBytes: number): string {
  const trimmed = source.trim()
  if (!existsSync(trimmed)) throw new InputError(`参考图片不存在：${trimmed}。`)
  const ext = extname(trimmed).toLowerCase()
  const mime = IMAGE_MIME[ext]
  if (!mime) throw new InputError(`参考图片格式不支持：${ext || trimmed}。`)
  const bytes = readFileSync(trimmed)
  if (bytes.byteLength > maxBytes) {
    throw new InputError(`参考图片超过 ${Math.round(maxBytes / 1024 / 1024)} MB 上限：${trimmed}。`)
  }
  return `data:${mime};base64,${bytes.toString('base64')}`
}

/** The preset-speaker reference the wire expects for a voice id. */
export function speakerUrl(voiceId: string): string {
  const value = voiceId.trim()
  return /^speaker:\/\//i.test(value) ? value : `speaker://${value}`
}

/** `--speed` / `--loudness` use 0.5–2.0; the wire's rate is -50…100 (100 ≈ 2×, -50 ≈ 0.5×). */
function rateOf(value: number, flag: string): number {
  if (!Number.isFinite(value) || value < 0.5 || value > 2) {
    throw new InputError(`${flag} must be between 0.5 and 2.0.`)
  }
  return Math.max(-50, Math.min(100, Math.round((value - 1) * 100)))
}

interface SeedAudioResponse {
  content?: {
    audios?: Array<{ url?: string; type?: string; description?: string }>
    subtitles?: Array<{ format?: string; url?: string }>
  }
  usage?: { duration_ms?: number; final_duration_ms?: number }
  error?: { code?: string; message?: string }
  message?: string
}

export interface SeedAudioGenerateInput {
  prompt: string
  /** A fixed speaker: bare speaker id, `speaker://…` or `file://…`. */
  voiceId?: string
  /** Local wav/mp3 paths or http(s) URLs; up to 6 with the voice. */
  referenceAudios?: string[]
  /** A local image path or http(s) URL; cannot be mixed with audio references. */
  referenceImage?: string
  format?: SeedAudioFormat
  sampleRate?: number
  /** 0.5–2.0 → `audio_config.speech_rate`. */
  speed?: number
  /** 0.5–2.0 → `audio_config.loudness_rate`. */
  loudness?: number
  /** -12…12 → `audio_config.pitch_rate`. */
  pitch?: number
  /** Ask for `subtitles.srt` and return its text. */
  wantSubtitles?: boolean
  config?: AudioConfig
  /** Injected by a test, so a run does not depend on disk or the network. */
  apiKey?: string | null
  fetchImpl?: typeof fetch
  signal?: AbortSignal
}

export interface SeedAudioResult {
  ok: boolean
  audio?: Uint8Array
  format?: SeedAudioFormat
  /** Seconds of generated audio, when the provider reported usage. */
  duration?: number
  /** The sentence-level SRT the provider returned, when asked. */
  srt?: string
  message?: string
  facts?: { provider: 'seed-audio'; model: string; voiceId?: string }
}

type CallResult = { ok: true; payload: SeedAudioResponse } | { ok: false; message: string }

async function callGeneration(
  fetchImpl: typeof fetch,
  apiKey: string,
  endpoint: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<CallResult> {
  let response: Response
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    })
  } catch (error) {
    return fail(`音频生成请求失败：${error instanceof Error ? error.message : String(error)}`)
  }

  const raw = await response.text().catch(() => '')
  let payload: SeedAudioResponse | null = null
  try {
    const parsed: unknown = JSON.parse(raw)
    payload = parsed && typeof parsed === 'object' ? (parsed as SeedAudioResponse) : null
  } catch {
    payload = null
  }

  if (!response.ok) {
    const said = payload?.error?.message ?? payload?.message ?? raw.trim().slice(0, 300)
    return fail(
      `音频生成失败（HTTP ${response.status}）：${said || '服务没有给出原因'}。` +
        (response.status === 401 || response.status === 403
          ? '检查方舟 API Key 是否有效、模型是否已开通。'
          : ''),
    )
  }
  if (payload?.error?.message) return fail(`音频生成失败：${payload.error.message}。`)
  return { ok: true, payload: payload ?? {} }
}

async function downloadBytes(
  url: string,
  fetchImpl: typeof fetch,
  label: string,
  signal?: AbortSignal,
): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; message: string }> {
  try {
    const response = await fetchImpl(url, { ...(signal ? { signal } : {}) })
    if (!response.ok) return fail(`下载${label}失败（HTTP ${response.status}）。`)
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (bytes.byteLength === 0) return fail(`${label}为空。`)
    return { ok: true, bytes }
  } catch (error) {
    return fail(`下载${label}失败：${error instanceof Error ? error.message : String(error)}`)
  }
}

function durationOf(payload: SeedAudioResponse): number | undefined {
  const ms = payload.usage?.final_duration_ms ?? payload.usage?.duration_ms
  return typeof ms === 'number' && Number.isFinite(ms) && ms > 0 ? ms / 1000 : undefined
}

const validateFormat = (format: SeedAudioFormat | undefined): SeedAudioFormat => {
  const value = format ?? 'mp3'
  if (!(SEED_AUDIO_FORMATS as readonly string[]).includes(value)) {
    throw new InputError(`不支持的输出格式：${value}。支持 mp3 或 wav。`)
  }
  return value
}

/**
 * One generation: text-to-audio, or reference audio/image with an optional fixed speaker. The
 * audio and (when asked) SRT are downloaded before returning; the provider's URLs live 24 h.
 */
export async function generateSeedAudio(input: SeedAudioGenerateInput): Promise<SeedAudioResult> {
  const prompt = input.prompt.trim()
  if (!prompt) return fail('没有可生成的提示词。')
  if (prompt.length > SEED_AUDIO_LIMITS.promptChars) {
    return fail('这段提示词超过 1 万字符的上限：请精简或分段生成。')
  }

  const references = (input.referenceAudios ?? []).map((entry) => entry.trim()).filter(Boolean)
  const voice = input.voiceId?.trim()
  if (input.referenceImage && (voice || references.length > 0)) {
    return fail('参考图片不能和参考音频或音色同时传入。')
  }
  const counting = references.length + (voice ? 1 : 0)
  if (counting > SEED_AUDIO_LIMITS.referenceAudios) {
    return fail(`参考音频最多 ${SEED_AUDIO_LIMITS.referenceAudios} 段（含音色）。`)
  }

  let format: SeedAudioFormat
  let speechRate: number | undefined
  let loudnessRate: number | undefined
  let audioContent: Array<Record<string, unknown>>
  let audioConfig: Record<string, number>
  try {
    format = validateFormat(input.format)
    if (
      input.sampleRate !== undefined &&
      !(SEED_AUDIO_SAMPLE_RATES as readonly number[]).includes(input.sampleRate)
    ) {
      throw new InputError(`--sample-rate 只能是 ${SEED_AUDIO_SAMPLE_RATES.join(' / ')}。`)
    }
    if (input.pitch !== undefined && (!Number.isFinite(input.pitch) || input.pitch < -12 || input.pitch > 12)) {
      throw new InputError('--pitch must be between -12 and 12.')
    }
    speechRate = input.speed !== undefined ? rateOf(input.speed, '--speed') : undefined
    loudnessRate = input.loudness !== undefined ? rateOf(input.loudness, '--loudness') : undefined

    audioContent = [{ type: 'text', text: prompt }]
    if (voice) {
      audioContent.push({
        type: 'audio_url',
        audio_url: { url: speakerUrl(voice) },
        role: 'reference_audio',
      })
    }
    for (const source of references) {
      audioContent.push({
        type: 'audio_url',
        audio_url: {
          url: audioDataUri(source, SEED_AUDIO_LIMITS.referenceAudioBytes, '参考音频'),
        },
        role: 'reference_audio',
      })
    }
    if (input.referenceImage) {
      audioContent.push({
        type: 'image_url',
        image_url: {
          url: imageDataUri(input.referenceImage, SEED_AUDIO_LIMITS.referenceImageBytes),
        },
        role: 'reference_image',
      })
    }
    audioConfig = {
      ...(input.sampleRate !== undefined ? { sample_rate: input.sampleRate } : {}),
      ...(speechRate !== undefined ? { speech_rate: speechRate } : {}),
      ...(loudnessRate !== undefined ? { loudness_rate: loudnessRate } : {}),
      ...(input.pitch !== undefined ? { pitch_rate: Math.round(input.pitch) } : {}),
    }
  } catch (error) {
    if (error instanceof InputError) return fail(error.message)
    throw error
  }

  const apiKey = input.apiKey !== undefined ? input.apiKey : await readAudioSecret(SEED_AUDIO_PROVIDER)
  if (!apiKey) return fail('Seed-Audio 音频生成还没有 API Key：在 设置 → 语音 里填上方舟 API Key。')

  const fetchImpl = input.fetchImpl ?? fetch
  const config = input.config ?? readAudioConfig().config
  const body: Record<string, unknown> = {
    model: SEED_AUDIO_MODEL,
    content: audioContent,
    output_format: format,
    ...(Object.keys(audioConfig).length > 0 ? { audio_config: audioConfig } : {}),
    ...(input.wantSubtitles ? { include: ['subtitles.srt'] } : {}),
    watermark: false,
  }
  const call = await callGeneration(fetchImpl, apiKey, audioGenerationEndpoint(config), body, input.signal)
  if (!call.ok) return call

  const audioUrl = call.payload.content?.audios?.find((entry) => typeof entry.url === 'string' && entry.url)?.url
  if (!audioUrl) return fail('Seed-Audio 没有返回音频地址。')
  const downloaded = await downloadBytes(audioUrl, fetchImpl, '生成音频', input.signal)
  if (!downloaded.ok) return downloaded

  let srt: string | undefined
  if (input.wantSubtitles) {
    const subtitles = call.payload.content?.subtitles ?? []
    const entry =
      subtitles.find((item) => item.format === 'srt' && item.url) ??
      subtitles.find((item) => item.url)
    if (entry?.url) {
      try {
        const response = await fetchImpl(entry.url, { ...(input.signal ? { signal: input.signal } : {}) })
        if (response.ok) {
          const text = await response.text()
          if (text.trim()) srt = text
        }
      } catch {
        // The audio is the artifact; a failed subtitle fetch just leaves the SRT unwritten.
      }
    }
  }

  const duration = durationOf(call.payload)
  return {
    ok: true,
    audio: downloaded.bytes,
    format,
    ...(duration !== undefined ? { duration } : {}),
    ...(srt ? { srt } : {}),
    facts: {
      provider: 'seed-audio',
      model: SEED_AUDIO_MODEL,
      ...(voice ? { voiceId: speakerUrl(voice) } : {}),
    },
  }
}

export interface SeedAudioSeparateInput {
  /** What to separate or how to group the tracks; required by the API. */
  prompt: string
  /** One local wav/mp3 path (≤ 90 MB) or an http(s) URL. */
  audio: string
  format?: SeedAudioFormat
  sampleRate?: number
  config?: AudioConfig
  apiKey?: string | null
  fetchImpl?: typeof fetch
  signal?: AbortSignal
}

export interface SeedAudioTrack {
  type: string
  description?: string
  audio: Uint8Array
}

export interface SeedAudioSeparateResult {
  ok: boolean
  tracks?: SeedAudioTrack[]
  format?: SeedAudioFormat
  duration?: number
  message?: string
  facts?: { provider: 'seed-audio'; model: string }
}

/** Audio separation: one recording in, up to six tracks (speaker / sfx / bgm / composite) out. */
export async function separateSeedAudio(
  input: SeedAudioSeparateInput,
): Promise<SeedAudioSeparateResult> {
  const prompt = input.prompt.trim()
  if (!prompt) return fail('音频分轨需要一段提示词，说明要拆成哪些音轨。')
  if (prompt.length > SEED_AUDIO_LIMITS.promptChars) {
    return fail('这段提示词超过 1 万字符的上限：请精简或分段生成。')
  }

  let format: SeedAudioFormat
  let source: string
  try {
    format = validateFormat(input.format)
    if (
      input.sampleRate !== undefined &&
      !(SEED_AUDIO_SAMPLE_RATES as readonly number[]).includes(input.sampleRate)
    ) {
      throw new InputError(`--sample-rate 只能是 ${SEED_AUDIO_SAMPLE_RATES.join(' / ')}。`)
    }
    source = audioDataUri(input.audio, SEED_AUDIO_LIMITS.separateAudioBytes, '待分轨音频')
  } catch (error) {
    if (error instanceof InputError) return fail(error.message)
    throw error
  }

  const apiKey = input.apiKey !== undefined ? input.apiKey : await readAudioSecret(SEED_AUDIO_PROVIDER)
  if (!apiKey) return fail('Seed-Audio 音频生成还没有 API Key：在 设置 → 语音 里填上方舟 API Key。')

  const fetchImpl = input.fetchImpl ?? fetch
  const config = input.config ?? readAudioConfig().config
  const body: Record<string, unknown> = {
    model: SEED_AUDIO_MODEL,
    content: [
      { type: 'text', text: prompt },
      { type: 'audio_url', audio_url: { url: source }, role: 'separate_audio' },
    ],
    output_format: format,
    ...(input.sampleRate !== undefined ? { audio_config: { sample_rate: input.sampleRate } } : {}),
    watermark: false,
  }
  const call = await callGeneration(fetchImpl, apiKey, audioGenerationEndpoint(config), body, input.signal)
  if (!call.ok) return call

  const entries = (call.payload.content?.audios ?? []).filter(
    (entry): entry is { url: string; type?: string; description?: string } =>
      typeof entry.url === 'string' && entry.url.length > 0,
  )
  if (entries.length === 0) return fail('Seed-Audio 没有返回任何音轨。')

  const tracks: SeedAudioTrack[] = []
  for (const entry of entries) {
    const downloaded = await downloadBytes(entry.url, fetchImpl, '音轨', input.signal)
    if (!downloaded.ok) return downloaded
    tracks.push({
      type: entry.type?.trim() || 'track',
      ...(entry.description?.trim() ? { description: entry.description.trim() } : {}),
      audio: downloaded.bytes,
    })
  }
  const duration = durationOf(call.payload)
  return {
    ok: true,
    tracks,
    format,
    ...(duration !== undefined ? { duration } : {}),
    facts: { provider: 'seed-audio', model: SEED_AUDIO_MODEL },
  }
}




