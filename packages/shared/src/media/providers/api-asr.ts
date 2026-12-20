/**
 * Speech recognition over HTTP — two wires, one answer shape.
 *
 * - **MiniMax** (`/v1/speech_to_text`) takes one multipart upload and answers `verbose_json` with
 *   segments, segment clocks and speaker labels; the language hint travels as a request header.
 * - **OpenAI-compatible** servers (CrispASR, vLLM, relays…) take the bytes as
 *   `multipart/form-data`, and usually need no key when they run on this machine.
 *
 * The bytes go up with the request, so no recording has to be hosted at a public address
 * first and there is no submit/query pair to keep in step.
 */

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
 * The address to POST to.
 *
 * The wire's path already carries `/v1/audio/transcriptions`, while OpenAI's docs and SDKs describe
 * the base as `https://api.openai.com/v1`. Joining those two literally would ask for `/v1/v1/...`,
 * so a base that already ends in the path's own `/v1` hands that segment over instead of repeating
 * it.
 */
function endpointOf(baseUrl: string, path: string): string {
  const base = baseUrl.replace(/\/+$/, '')
  if (path.startsWith('/v1/') && /\/v1$/.test(base)) return `${base}${path.slice(3)}`
  if (base.toLowerCase().endsWith(path.toLowerCase())) return base
  return `${base}${path}`
}

/**
 * An OpenAI-compatible transcription server: one multipart request, `verbose_json` for the cues.
 *
 * The key is optional: a server on this machine usually has none, and sending an empty `Bearer `
 * would be a refusal invented here rather than by the server. `model` is sent when the wire names
 * one; CrispASR ignores it, while vLLM-style servers require their own name.
 */
export async function transcribeOpenAiOverApi(request: AsrUploadRequest): Promise<AsrResult> {
  const fetchImpl = request.fetch ?? fetch
  const url = endpointOf(request.baseUrl, request.submitPath ?? DEFAULT_OPENAI_PATH)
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
  const url = endpointOf(request.baseUrl, request.submitPath ?? DEFAULT_MINIMAX_PATH)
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
