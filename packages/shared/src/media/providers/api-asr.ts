/**
 * Speech recognition over HTTP — three wires, one answer shape.
 *
 * - **Qwen-Audio-ASR** (Bailian) takes a JSON request with the audio as a Base64 Data URI and
 *   answers sentence/word clocks (SSE is enabled so every finished sentence is collected);
 *   speaker labels and dialect keeping are opt-in model parameters.
 * - **MiniMax** (`/v1/speech_to_text`) takes one multipart upload and answers `verbose_json` with
 *   segments, segment clocks and speaker labels; the language hint travels as a request header.
 * - **OpenAI-compatible** servers (CrispASR, vLLM, relays…) take the bytes as
 *   `multipart/form-data`, and usually need no key when they run on this machine.
 *
 * The bytes go up with the request, so no recording has to be hosted at a public address
 * first and there is no submit/query pair to keep in step.
 */

import { asrEndpoint } from '../asr-config.ts'
import { MediaFailure } from '../types.ts'

export interface AsrUtterance {
  startMs: number
  endMs: number
  text: string
  /** Who spoke it (`S1`, `S2`…), when the provider separates speakers. */
  speaker?: string
}

export interface AsrResult {
  text: string
  utterances: AsrUtterance[]
  /** The recording's length in milliseconds, when the provider measured it. */
  durationMs?: number
  /** Which call chain answered — worth saying out loud in a log. */
  via: string
  /** The provider found no speech; an empty transcript is the honest answer, not a failure. */
  silent: boolean
}

/** A recording handed to a provider that wants it as a multipart file part. */
export interface AsrUploadRequest {
  baseUrl: string
  apiKey: string
  submitPath?: string
  model?: string
  auth?: { header: string; prefix?: string }
  /** A language hint (`zh`, `en`, `yue`…); empty lets the provider detect it. */
  language?: string
  fileName: string
  bytes: Uint8Array
  mimeType: string
  fetch?: typeof fetch
  timeoutMs?: number
  signal?: AbortSignal
}

/** The auth header a wire asked for, with the Bearer prefix a key expects. */
function authOf(request: { apiKey: string; auth?: { header: string; prefix?: string } }): Record<string, string> {
  const header = request.auth?.header ?? 'Authorization'
  const prefix = request.auth?.prefix ?? (header.toLowerCase() === 'authorization' ? 'Bearer ' : '')
  return { [header]: `${prefix}${request.apiKey}` }
}

const textOf = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

const numberAt = (row: Record<string, unknown>, ...keys: string[]): number | undefined => {
  for (const key of keys) {
    const value = row[key]
    if (typeof value === 'number' && Number.isFinite(value)) return value
  }
  return undefined
}

/**
 * Segments as milliseconds.
 *
 * The OpenAI shape documents start/end without a unit; its `duration` is seconds. A span that fits
 * inside the recording twice over is seconds, anything larger is already milliseconds — that keeps
 * both readings working without a per-server flag.
 */
const spanMs = (start: number, end: number, durationSeconds?: number): [number, number] => {
  const asSeconds = durationSeconds === undefined || end <= durationSeconds * 2
  return asSeconds
    ? [Math.round(start * 1000), Math.round(end * 1000)]
    : [Math.round(start), Math.round(end)]
}

const DEFAULT_OPENAI_PATH = '/v1/audio/transcriptions'
const DEFAULT_OPENAI_MODEL = 'whisper-1'

/**
 * An OpenAI-compatible transcription server: one multipart request, `verbose_json` for the cues.
 *
 * The key is optional: a server on this machine usually has none, and sending an empty `Bearer `
 * would be a refusal invented here rather than by the server. `model` is sent when the wire names
 * one; CrispASR ignores it, while vLLM-style servers require their own name.
 */
export async function transcribeOpenAiOverApi(request: AsrUploadRequest): Promise<AsrResult> {
  const fetchImpl = request.fetch ?? fetch
  const url = asrEndpoint(request.baseUrl, request.submitPath ?? DEFAULT_OPENAI_PATH)
  const form = new FormData()
  const model = request.model?.trim() || DEFAULT_OPENAI_MODEL
  form.append('model', model)
  // A fresh copy gives the Blob an ArrayBuffer of its own; the caller's view may be a slice.
  form.append(
    'file',
    new Blob([new Uint8Array(request.bytes)], { type: request.mimeType }),
    request.fileName,
  )
  form.append('response_format', 'verbose_json')
  if (request.language && request.language !== 'auto') form.append('language', request.language)

  const timeoutMs = request.timeoutMs ?? 10 * 60 * 1000
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const signal = request.signal ?? controller.signal

  let response: Response
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: request.apiKey ? authOf(request) : {},
      body: form,
      signal,
    })
  } catch (error) {
    throw new MediaFailure(
      'transcribe',
      controller.signal.aborted
        ? `${Math.round(timeoutMs / 1000)} 秒内没有结果。`
        : `连不上识别服务：${error instanceof Error ? error.message : String(error)}`,
      { code: 'network', retryable: true },
    )
  } finally {
    clearTimeout(timer)
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    let message = detail.slice(0, 200)
    try {
      const parsed = JSON.parse(detail) as { error?: { message?: unknown } }
      if (typeof parsed.error?.message === 'string') message = parsed.error.message
    } catch {
      // Not every server answers with JSON; the text it did send is still the useful part.
    }
    throw new MediaFailure(
      'transcribe',
      `识别服务拒绝：HTTP ${response.status}${message ? ` — ${message}` : ''}`,
      { code: 'provider_rejected', retryable: response.status >= 500 },
    )
  }

  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>
  const durationSeconds = typeof payload.duration === 'number' ? payload.duration : undefined
  const segments = Array.isArray(payload.segments) ? payload.segments : []
  const utterances: AsrUtterance[] = []
  for (const segment of segments) {
    if (!segment || typeof segment !== 'object') continue
    const row = segment as Record<string, unknown>
    const text = textOf(row.text)
    if (!text) continue
    const [startMs, endMs] = spanMs(
      numberAt(row, 'start') ?? 0,
      numberAt(row, 'end') ?? 0,
      durationSeconds,
    )
    utterances.push({ startMs, endMs, text })
  }

  const text = textOf(payload.text) || utterances.map((line) => line.text).join('')
  return {
    text,
    utterances,
    ...(durationSeconds !== undefined ? { durationMs: Math.round(durationSeconds * 1000) } : {}),
    via: 'openai-asr',
    silent: text.length === 0,
  }
}

const DEFAULT_MINIMAX_PATH = '/v1/speech_to_text'
const DEFAULT_MINIMAX_MODEL = 'asr-1.0'

export interface MinimaxAsrRequest {
  baseUrl: string
  apiKey: string
  model?: string
  submitPath?: string
  /** A BCP-47 hint (`zh`, `yue`, `en`…); empty or `auto` lets the model detect/mix. */
  language?: string
  bytes: Uint8Array
  fileName: string
  mimeType: string
  timeoutMs?: number
  fetch?: typeof fetch
  signal?: AbortSignal
}

interface MinimaxTranscribePayload {
  text?: unknown
  duration?: unknown
  segments?: unknown
  error?: { message?: unknown }
  base_resp?: { status_code?: unknown; status_msg?: unknown }
  message?: unknown
}

/**
 * MiniMax speech to text: one multipart upload, `verbose_json` for segments, their clocks and
 * speaker labels (`S1`, `S2`…). A hint about the spoken language goes in the `language` header.
 */
export async function transcribeMinimaxOverApi(request: MinimaxAsrRequest): Promise<AsrResult> {
  const fetchImpl = request.fetch ?? fetch
  const url = asrEndpoint(request.baseUrl, request.submitPath ?? DEFAULT_MINIMAX_PATH)
  const form = new FormData()
  form.append('model', request.model?.trim() || DEFAULT_MINIMAX_MODEL)
  // A fresh copy gives the Blob an ArrayBuffer of its own; the caller's view may be a slice.
  form.append(
    'file',
    new Blob([new Uint8Array(request.bytes)], { type: request.mimeType }),
    request.fileName,
  )
  form.append('response_format', 'verbose_json')
  form.append('timestamp_level', 'sentence')

  const language = request.language?.trim()
  const headers: Record<string, string> = { Authorization: `Bearer ${request.apiKey}` }
  if (language && language !== 'auto') headers.language = language

  const timeoutMs = request.timeoutMs ?? 10 * 60 * 1000
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const signal = request.signal ?? controller.signal

  let response: Response
  try {
    response = await fetchImpl(url, { method: 'POST', headers, body: form, signal })
  } catch (error) {
    throw new MediaFailure(
      'transcribe',
      controller.signal.aborted
        ? `${Math.round(timeoutMs / 1000)} 秒内没有结果。`
        : `连不上识别服务：${error instanceof Error ? error.message : String(error)}`,
      { code: 'network', retryable: true },
    )
  } finally {
    clearTimeout(timer)
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    let message = detail.slice(0, 200)
    try {
      const parsed = JSON.parse(detail) as MinimaxTranscribePayload
      const said =
        (typeof parsed.error?.message === 'string' && parsed.error.message) ||
        (typeof parsed.base_resp?.status_msg === 'string' && parsed.base_resp.status_msg) ||
        (typeof parsed.message === 'string' && parsed.message)
      if (said) message = said
    } catch {
      // Not every refusal is JSON; the text it did send is still the useful part.
    }
    const retryable = response.status >= 500 || response.status === 429
    throw new MediaFailure(
      'transcribe',
      `识别服务拒绝：HTTP ${response.status}${message ? ` — ${message}` : ''}`,
      { code: retryable ? 'provider_rejected' : 'invalid_request', retryable },
    )
  }

  const payload = (await response.json().catch(() => ({}))) as MinimaxTranscribePayload
  if (typeof payload.error?.message === 'string' && payload.error.message) {
    throw new MediaFailure('transcribe', `识别服务拒绝：${payload.error.message}`, {
      code: 'provider_rejected',
    })
  }
  if (
    payload.base_resp &&
    typeof payload.base_resp.status_code === 'number' &&
    payload.base_resp.status_code !== 0
  ) {
    const said =
      typeof payload.base_resp.status_msg === 'string' && payload.base_resp.status_msg
        ? payload.base_resp.status_msg
        : `状态码 ${payload.base_resp.status_code}`
    throw new MediaFailure('transcribe', `识别服务拒绝：${said}`, { code: 'provider_rejected' })
  }

  const durationSeconds =
    typeof payload.duration === 'number' && Number.isFinite(payload.duration)
      ? payload.duration
      : undefined
  const utterances: AsrUtterance[] = []
  if (Array.isArray(payload.segments)) {
    for (const segment of payload.segments) {
      if (!segment || typeof segment !== 'object') continue
      const row = segment as Record<string, unknown>
      const text = textOf(row.text)
      if (!text) continue
      const [startMs, endMs] = spanMs(
        numberAt(row, 'start') ?? 0,
        numberAt(row, 'end') ?? 0,
        durationSeconds,
      )
      const speaker = textOf(row.speaker)
      utterances.push({ startMs, endMs, text, ...(speaker ? { speaker } : {}) })
    }
  }

  const text = textOf(payload.text) || utterances.map((line) => line.text).join('')
  return {
    text,
    utterances,
    ...(durationSeconds !== undefined ? { durationMs: Math.round(durationSeconds * 1000) } : {}),
    via: 'minimax-asr',
    silent: text.length === 0,
  }
}

/** The formats Qwen-Audio-ASR reads, with the media type its Base64 Data URI must carry. */
export const QWEN_AUDIO_MIME: Record<string, string> = {
  aac: 'audio/aac',
  amr: 'audio/amr',
  avi: 'video/x-msvideo',
  flac: 'audio/flac',
  flv: 'video/x-flv',
  m4a: 'audio/mp4',
  mkv: 'video/x-matroska',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  mp4: 'video/mp4',
  mpeg: 'video/mpeg',
  ogg: 'audio/ogg',
  opus: 'audio/opus',
  wav: 'audio/wav',
  webm: 'video/webm',
  wma: 'audio/x-ms-wma',
  wmv: 'video/x-ms-wmv',
}

const DEFAULT_QWEN_PATH = '/api/v1/services/aigc/multimodal-generation/generation'
const DEFAULT_QWEN_MODEL = 'qwen-audio-3.1-asr-flash'

export interface QwenAsrRequest {
  baseUrl: string
  apiKey: string
  model?: string
  submitPath?: string
  /** A language code (`zh`, `en`…); empty or `auto` lets the model detect it. */
  language?: string
  /** Keep dialect wording instead of turning it into standard Mandarin (3.1 only). */
  keepDialect?: boolean
  /** Label speakers as `S1`, `S2`… (3.1 only; the language hint is ignored while on). */
  speakerDiarization?: boolean
  bytes: Uint8Array
  fileName: string
  /** The media type the Data URI names (`audio/wav`, `audio/mpeg`…). */
  mimeType: string
  /** The `format` parameter: the file's actual container (`wav`, `mp3`, `mp4`…). */
  format: string
  /** The audio's sample rate in Hz, when the caller knows it. */
  sampleRate?: number
  timeoutMs?: number
  fetch?: typeof fetch
  signal?: AbortSignal
}

interface QwenSentenceRow {
  sentence_id?: unknown
  begin_time?: unknown
  end_time?: unknown
  text?: unknown
  speaker_id?: unknown
  [key: string]: unknown
}

/**
 * Qwen-Audio-ASR: one JSON request, the audio as a Base64 Data URI.
 *
 * SSE is always enabled and the response is parsed line by line: a finished sentence is only
 * guaranteed to appear while the stream runs (`output.sentence` is the current one in a single
 * response), so collecting each `sentence_end` sentence is what keeps the timeline whole. With
 * speaker labels on, `output.sentences` carries every sentence so far and replaces the map.
 */
export async function transcribeQwenOverApi(request: QwenAsrRequest): Promise<AsrResult> {
  const fetchImpl = request.fetch ?? fetch
  const url = asrEndpoint(request.baseUrl, request.submitPath ?? DEFAULT_QWEN_PATH)
  const model = request.model?.trim() || DEFAULT_QWEN_MODEL
  const language = request.language?.trim()
  const parameters: Record<string, unknown> = { format: request.format }
  if (request.sampleRate !== undefined) parameters.sample_rate = String(request.sampleRate)
  if (request.speakerDiarization) parameters.speaker_diarization_enabled = true
  if (request.keepDialect) parameters.keep_dialect = true
  // Speaker separation disables language hints on the service side; not sending one says so.
  if (language && language !== 'auto' && !request.speakerDiarization) {
    parameters.language_hints = [language]
  }
  const dataUri = `data:${request.mimeType};base64,${Buffer.from(request.bytes).toString('base64')}`
  const body = JSON.stringify({
    model,
    input: {
      messages: [
        {
          role: 'user',
          content: [{ type: 'input_audio', input_audio: { data: dataUri } }],
        },
      ],
    },
    parameters,
  })

  const timeoutMs = request.timeoutMs ?? 10 * 60 * 1000
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const signal = request.signal ?? controller.signal

  let response: Response
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${request.apiKey}`,
        'Content-Type': 'application/json',
        // Streaming so every finished sentence is reported, not only the last one.
        'X-DashScope-SSE': 'enable',
      },
      body,
      signal,
    })
  } catch (error) {
    clearTimeout(timer)
    throw new MediaFailure(
      'transcribe',
      controller.signal.aborted
        ? `${Math.round(timeoutMs / 1000)} 秒内没有结果。`
        : `连不上识别服务：${error instanceof Error ? error.message : String(error)}`,
      { code: 'network', retryable: true },
    )
  }

  try {
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      let message = detail.slice(0, 200)
      try {
        const parsed = JSON.parse(detail) as { error?: { message?: unknown }; message?: unknown }
        const said =
          (typeof parsed.error?.message === 'string' && parsed.error.message) ||
          (typeof parsed.message === 'string' && parsed.message)
        if (said) message = said
      } catch {
        // Not every refusal is JSON; the text it did send is still the useful part.
      }
      const retryable = response.status >= 500 || response.status === 429
      throw new MediaFailure(
        'transcribe',
        `识别服务拒绝：HTTP ${response.status}${message ? ` — ${message}` : ''}`,
        { code: retryable ? 'provider_rejected' : 'invalid_request', retryable },
      )
    }

    let raw: string
    try {
      raw = await response.text()
    } catch (error) {
      throw new MediaFailure(
        'transcribe',
        controller.signal.aborted
          ? `${Math.round(timeoutMs / 1000)} 秒内没有结果。`
          : `读取识别结果失败：${error instanceof Error ? error.message : String(error)}`,
        { code: 'network', retryable: true },
      )
    }

    const events: Array<Record<string, unknown>> = []
    const contentType = response.headers?.get('content-type') ?? ''
    if (contentType.includes('text/event-stream') || raw.trimStart().startsWith('data:')) {
      for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim()
        if (!trimmed.startsWith('data:')) continue
        const chunk = trimmed.slice(5).trim()
        if (!chunk || chunk === '[DONE]') continue
        try {
          const parsed = JSON.parse(chunk)
          if (parsed && typeof parsed === 'object') events.push(parsed as Record<string, unknown>)
        } catch {
          // A keep-alive or non-JSON line is not an answer; the lines that parse carry the words.
        }
      }
    } else {
      try {
        const parsed = JSON.parse(raw)
        if (parsed && typeof parsed === 'object') events.push(parsed as Record<string, unknown>)
      } catch {
        // An unparseable body leaves no events; it is reported as an empty transcript below.
      }
    }

    let latestText = ''
    let durationSeconds: number | undefined
    const sentences = new Map<string, AsrUtterance>()
    const addSentence = (value: unknown, fallbackId: number): void => {
      if (!value || typeof value !== 'object') return
      const row = value as QwenSentenceRow
      const sentenceText = textOf(row.text)
      if (!sentenceText) return
      const id = numberAt(row, 'sentence_id') ?? fallbackId
      const startMs = numberAt(row, 'begin_time') ?? 0
      const endMs = numberAt(row, 'end_time') ?? startMs
      const speakerId = numberAt(row, 'speaker_id')
      sentences.set(`s${id}`, {
        startMs: Math.round(startMs),
        endMs: Math.round(endMs),
        text: sentenceText,
        ...(speakerId !== undefined ? { speaker: `S${speakerId + 1}` } : {}),
      })
    }

    for (const event of events) {
      // A failure inside a 200 body names itself instead of passing as "no speech".
      const failure = event.error as { message?: unknown } | undefined
      const said =
        (typeof failure?.message === 'string' && failure.message) ||
        (typeof event.code === 'string' && event.code && typeof event.message === 'string'
          ? event.message
          : '')
      if (said && !event.output) {
        throw new MediaFailure('transcribe', `识别服务拒绝：${said}`, {
          code: 'provider_rejected',
        })
      }

      const output = event.output as Record<string, unknown> | undefined
      if (output && typeof output === 'object') {
        if (typeof output.text === 'string') latestText = output.text
        if (Array.isArray(output.sentences)) {
          sentences.clear()
          output.sentences.forEach((row, index) => addSentence(row, index + 1))
        } else if (output.sentence) {
          addSentence(output.sentence, sentences.size + 1)
        }
      }
      const usage = event.usage as Record<string, unknown> | undefined
      if (usage && typeof usage.duration === 'number' && Number.isFinite(usage.duration)) {
        durationSeconds = usage.duration
      }
    }

    const utterances = [...sentences.values()].sort((left, right) => left.startMs - right.startMs)
    const text = textOf(latestText) || utterances.map((line) => line.text).join('')
    const lastEnd = utterances.reduce((max, line) => Math.max(max, line.endMs), 0)
    const durationMs =
      durationSeconds !== undefined
        ? Math.round(durationSeconds * 1000)
        : lastEnd > 0
          ? Math.round(lastEnd)
          : undefined
    return {
      text,
      utterances,
      ...(durationMs !== undefined ? { durationMs } : {}),
      via: 'qwen-asr',
      silent: text.length === 0,
    }
  } finally {
    clearTimeout(timer)
  }
}
