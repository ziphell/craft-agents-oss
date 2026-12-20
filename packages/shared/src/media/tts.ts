/**
 * The file side of speech synthesis: settings, key, and one request to Volcengine.
 *
 * `tts.json` holds only what the person chose (voice, model, language, speed, instructions). The
 * wire itself is provider knowledge kept in `tts-config.ts`, and the key lives in the credential
 * store — the same split recognition and understanding use.
 *
 * Volcengine's one-way HTTP streaming route answers JSONL: `ready`, then `audio` events carrying
 * Base64 chunks, optional `alignment` events with word timestamps, and a final `final`. Chunks are
 * concatenated in order; the word times become the cue clock the timeline tool can use.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { CONFIG_DIR } from '../config/paths.ts'
import {
  DEFAULT_TTS_CONFIG,
  normalizeTtsConfig,
  resolveOpenAiSpeechEndpoint,
  resolveVolcengineTtsEndpoint,
  ttsProvider,
  ttsVoice,
  type TtsConfig,
} from './tts-config.ts'
import { readTtsSecret } from './secrets.ts'

export type { TtsConfig } from './tts-config.ts'

export const TTS_CONFIG_FILE = 'tts.json'

export function ttsConfigPath(): string {
  return join(CONFIG_DIR, TTS_CONFIG_FILE)
}

/** The settings, read from disk. */
export function readTtsConfig(): { config: TtsConfig; problem?: string } {
  const path = ttsConfigPath()
  if (!existsSync(path)) return { config: DEFAULT_TTS_CONFIG }
  try {
    return { config: normalizeTtsConfig(JSON.parse(readFileSync(path, 'utf8'))) }
  } catch (error) {
    return {
      config: DEFAULT_TTS_CONFIG,
      problem: `${path} 读不了：${error instanceof Error ? error.message : String(error)}`,
    }
  }
}

/**
 * Whether the workspace has configured a synthesizer at all.
 *
 * A missing `tts.json` is the default: the `tts_tool` door is not offered, and nothing about
 * speech synthesis sits in the model's tool list. Saving the settings file is the opt-in.
 */
export function ttsReady(): boolean {
  return existsSync(ttsConfigPath())
}

export function writeTtsConfig(config: TtsConfig): TtsConfig {
  const path = ttsConfigPath()
  mkdirSync(dirname(path), { recursive: true })
  const normalized = normalizeTtsConfig(config)
  writeFileSync(path, `${JSON.stringify(normalized, null, 2)}\n`, 'utf8')
  return normalized
}

/** One word and where it sits in the synthesized audio, in seconds. */
export interface TtsWord {
  word: string
  start: number
  end: number
}

export interface TtsSynthesisInput {
  text: string
  /** Ask the provider for word timings as well; 火山 returns them on its streaming route. */
  wantTimestamps?: boolean
  /** Overrides the saved voice / model / language / speed / instructions for this request. */
  voiceId?: string
  model?: string
  language?: string
  speed?: number
  instructions?: string[]
  config?: TtsConfig
  /** Injected by a test, so a run does not depend on the machine's keychain. */
  apiKey?: string | null
  fetchImpl?: typeof fetch
  signal?: AbortSignal
}

export interface TtsSynthesisResult {
  ok: boolean
  /** The encoded audio (`mp3`), ready to write to a file. */
  audio?: Uint8Array
  format?: 'mp3'
  /** Seconds of audio, when the provider reported word timings. */
  duration?: number
  /** Word-level alignment, when the provider returned it. */
  words?: TtsWord[]
  message?: string
  facts?: { provider: string; voiceId: string; model: string }
}

const fail = (message: string): TtsSynthesisResult => ({ ok: false, message })

/** One JSONL line from Volcengine, as much of it as this caller reads. */
interface StreamEvent {
  event?: string
  audio?: string
  words?: Array<{ word?: string; startTime?: number; endTime?: number }>
  error?: { message?: string; code?: string; type?: string }
  message?: string
}

function eventOf(line: string): StreamEvent | null {
  try {
    const parsed = JSON.parse(line) as StreamEvent
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

interface OpenAiTtsSynthesis {
  /** `undefined` means the default local-compatible endpoint. */
  baseUrl?: string
  /** Empty for a server on this machine that asks for no key. */
  apiKey: string
  model: string
  voice: string
  text: string
  speed: number
  instructions: string[]
  fetchImpl: typeof fetch
  signal?: AbortSignal
}

/**
 * An OpenAI-compatible speech endpoint: one JSON request, audio bytes back.
 *
 * `openai` is the wire, not the vendor: a local server (vLLM, Kokoro, a relay) can answer the same
 * `/audio/speech` shape and ask for no key. The base may already end in `/v1` or even in
 * `/audio/speech`, so the URL is joined without doubling a segment.
 */
async function synthesizeOpenAiCompatible(
  input: OpenAiTtsSynthesis,
): Promise<TtsSynthesisResult> {
  const url = resolveOpenAiSpeechEndpoint(input.baseUrl)
  const body = {
    model: input.model,
    input: input.text,
    voice: input.voice,
    response_format: 'mp3',
    speed: input.speed,
    ...(input.instructions.length > 0 ? { instructions: input.instructions.join('，') } : {}),
  }

  let response: Response
  try {
    response = await input.fetchImpl(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(input.apiKey ? { Authorization: `Bearer ${input.apiKey}` } : {}),
      },
      body: JSON.stringify(body),
      ...(input.signal ? { signal: input.signal } : {}),
    })
  } catch (error) {
    return fail(`语音合成请求失败：${error instanceof Error ? error.message : String(error)}`)
  }

  if (!response.ok) {
    const raw = await response.text().catch(() => '')
    let message = raw.trim().slice(0, 300)
    try {
      const parsed = JSON.parse(raw) as { error?: { message?: unknown }; message?: unknown }
      const said = parsed.error?.message ?? parsed.message
      if (typeof said === 'string') message = said
    } catch {
      // Not every compatible server answers with JSON.
    }
    return fail(
      `语音合成失败（HTTP ${response.status}）：${message || '服务没有给出原因'}。`,
    )
  }

  try {
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (bytes.byteLength === 0) return fail('语音合成没有返回音频。')
    return {
      ok: true,
      audio: bytes,
      format: 'mp3',
      facts: { provider: 'openai', voiceId: input.voice, model: input.model },
    }
  } catch (error) {
    return fail(`读取音频失败：${error instanceof Error ? error.message : String(error)}`)
  }
}

/**
 * One synthesis, streamed and reassembled.
 *
 * `enable_subtitle` is on because the timeline tool wants the word clock: it is how a voice-over gets
 * a real duration and, when asked, captions that line up with the speech. A provider that omits
 * alignment still returns audio; the caller then measures the file instead.
 */
export async function synthesizeSpeech(input: TtsSynthesisInput): Promise<TtsSynthesisResult> {
  const config = input.config ?? readTtsConfig().config
  const provider = ttsProvider(config.provider)
  if (!provider) return fail(`Unknown speech provider "${config.provider}".`)

  const text = input.text.trim()
  if (!text) return fail('There is no text to speak.')
  if (text.length > 10_000) {
    return fail('这段文本超过 1 万字符的上限：请分段合成，再按顺序拼接。')
  }

  const requestedVoice = input.voiceId?.trim() || config.voiceId
  const model = input.model?.trim() || config.model || provider.defaultModel
  const language = input.language?.trim() || config.language
  const speed = Math.min(2, Math.max(0.5, input.speed ?? config.speed))
  const instructions = (input.instructions ?? config.instructions)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
    .slice(0, 4)

  const apiKey =
    input.apiKey !== undefined ? input.apiKey : await readTtsSecret(provider.id)
  // A compatible server on this machine usually has no key; the hosted wires always need one.
  if (provider.id !== 'openai' && !apiKey) {
    return fail(
      `${provider.name} 语音合成还没有 API Key：在 设置 → 语音合成 里填上，然后再合成。`,
    )
  }
  const key = apiKey ?? ''

  const fetchImpl = input.fetchImpl ?? fetch
  if (provider.id === 'openai') {
    return synthesizeOpenAiCompatible({
      baseUrl: config.baseUrl,
      apiKey: key,
      model,
      voice: requestedVoice,
      text,
      speed,
      instructions,
      fetchImpl,
      ...(input.signal ? { signal: input.signal } : {}),
    })
  }

  // Volcengine below: the voice must belong to its catalogue.
  const voiceId = ttsVoice(input.voiceId)?.id ?? requestedVoice
  const endpoint = resolveVolcengineTtsEndpoint(config.baseUrl, voiceId)
  const body = {
    text,
    model_id: model,
    ...(language && language !== 'auto' ? { language_code: language } : {}),
    output_format: { format: 'mp3', sample_rate: 48_000, bit_rate: 160_000 },
    voice_settings: {
      speed,
      // The server default is true (36 closed-set tags only); false opens the full 82-tag set.
      fidelity_boost: false,
      ...(instructions.length > 0 ? { instructions } : {}),
    },
    enable_subtitle: true,
  }

  let response: Response
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Api-Key': key },
      body: JSON.stringify(body),
      ...(input.signal ? { signal: input.signal } : {}),
    })
  } catch (error) {
    return fail(`语音合成请求失败：${error instanceof Error ? error.message : String(error)}`)
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    const parsed = eventOf(detail.trim().split('\n').pop() ?? '')
    const why = parsed?.error?.message ?? parsed?.message ?? detail.trim().slice(0, 300)
    return fail(
      `语音合成失败（HTTP ${response.status}）：${why || '服务没有给出原因'}。` +
        (response.status === 401 || response.status === 403 ? '检查 API Key 是否有效、音色是否已开通。' : ''),
    )
  }

  const reader = response.body?.getReader()
  if (!reader) return fail('语音合成没有返回可读的音频流。')

  const chunks: Uint8Array[] = []
  const words: TtsWord[] = []
  let failure: string | null = null

  const handle = (line: string): void => {
    const event = eventOf(line)
    if (!event) return
    if (event.event === 'audio' && typeof event.audio === 'string') {
      if (event.audio) chunks.push(new Uint8Array(Buffer.from(event.audio, 'base64')))
      return
    }
    if (event.event === 'alignment' && Array.isArray(event.words)) {
      for (const word of event.words) {
        const value = typeof word.word === 'string' ? word.word : ''
        const start = Number(word.startTime)
        const end = Number(word.endTime)
        if (!value || !Number.isFinite(start) || !Number.isFinite(end)) continue
        words.push({ word: value, start, end })
      }
      return
    }
    if (event.event === 'error') {
      failure = event.error?.message ?? event.message ?? '语音合成返回了错误。'
    }
  }

  const decoder = new TextDecoder()
  let buffer = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let newline = buffer.indexOf('\n')
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim()
        buffer = buffer.slice(newline + 1)
        if (line) handle(line)
        newline = buffer.indexOf('\n')
      }
    }
    if (buffer.trim()) handle(buffer)
  } catch (error) {
    if (input.signal?.aborted) return fail('语音合成已取消。')
    return fail(`读取音频流失败：${error instanceof Error ? error.message : String(error)}`)
  }

  if (failure) return fail(failure)
  if (chunks.length === 0) return fail('语音合成没有返回音频。')

  const size = chunks.reduce((total, chunk) => total + chunk.byteLength, 0)
  const audio = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    audio.set(chunk, offset)
    offset += chunk.byteLength
  }
  const duration = words.length > 0 ? words[words.length - 1]!.end : undefined
  return {
    ok: true,
    audio,
    format: 'mp3',
    ...(duration !== undefined ? { duration } : {}),
    ...(words.length > 0 ? { words } : {}),
    facts: { provider: provider.id, voiceId, model },
  }
}
