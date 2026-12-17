/**
 * Speech recognition over HTTP — two wires, one answer shape.
 *
 * - **DeepSeek** takes one short multipart upload per request and answers with words and a
 *   duration, no clock; `chunked-asr` places the words on the cuts.
 * - **OpenAI-compatible** servers (CrispASR, vLLM, relays…) take the same bytes as
 *   `multipart/form-data`, and usually need no key when they run on this machine.
 *
 * Both hand the bytes up with the request, so no recording has to be hosted at a public address
 * first and there is no submit/query pair to keep in step.
 */

import { MediaFailure } from '../types.ts'

export interface AsrUtterance {
  startMs: number
  endMs: number
  text: string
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

const DEFAULT_DEEPSEEK_PATH = '/v1/tools/asr'

/**
 * DeepSeek's speech recognition: one multipart upload, one answer, no task to poll.
 *
 * Its shape is OpenAI's but not its parameters — the endpoint takes a `file` part and nothing else.
 * No model id, no `response_format`, and no language hint: it detects what it hears. It also takes
 * only 16-bit PCM WAV or Ogg Opus, which is why the caller decodes before it gets here.
 *
 * What it does not report is a clock. The answer is the words and how long the audio ran; placing
 * those words in time is the caller's job (`chunked-asr` does it from the cut).
 */
export async function transcribeDeepseekOverApi(request: {
  baseUrl: string
  apiKey: string
  bytes: Uint8Array
  submitPath?: string
  fileName?: string
  timeoutMs?: number
  fetch?: typeof fetch
  signal?: AbortSignal
}): Promise<{ text: string; durationMs?: number }> {
  const fetchImpl = request.fetch ?? fetch
  const url = `${request.baseUrl.replace(/\/+$/, '')}${request.submitPath ?? DEFAULT_DEEPSEEK_PATH}`
  const form = new FormData()
  // A fresh copy gives the Blob an ArrayBuffer of its own; the caller's view may be a slice.
  form.append(
    'file',
    new Blob([new Uint8Array(request.bytes)], { type: 'audio/wav' }),
    request.fileName ?? 'audio.wav',
  )

  const timeoutMs = request.timeoutMs ?? 3 * 60 * 1000
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const signal = request.signal ?? controller.signal

  let response: Response
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: request.apiKey ? { Authorization: `Bearer ${request.apiKey}` } : {},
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
    // The documented failures are 400 (not WAV/Opus), 408 (slow upload), 413 (over 8 MiB), 429
    // (too many in flight), 503 (busy) and 504 (recognition timed out). Only the last four are the
    // service's own weather; the first three are this request being wrong and would be wrong again.
    const retryable = [408, 429, 503, 504].includes(response.status)
    const detail = await response.text().catch(() => '')
    let message = detail.slice(0, 200)
    try {
      const parsed = JSON.parse(detail) as { error?: { message?: unknown }; message?: unknown }
      const said = parsed.error?.message ?? parsed.message
      if (typeof said === 'string') message = said
    } catch {
      // Not every answer is JSON; the text it did send is still the useful part.
    }
    throw new MediaFailure(
      'transcribe',
      `识别服务拒绝：HTTP ${response.status}${message ? ` — ${message}` : ''}`,
      { code: retryable ? 'provider_rejected' : 'invalid_request', retryable },
    )
  }

  const payload = (await response.json().catch(() => ({}))) as {
    text?: unknown
    duration_ms?: unknown
  }
  return {
    text: textOf(payload.text),
    ...(typeof payload.duration_ms === 'number' && Number.isFinite(payload.duration_ms)
      ? { durationMs: Math.round(payload.duration_ms) }
      : {}),
  }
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
  return path.startsWith('/v1/') && /\/v1$/.test(base) ? `${base}${path.slice(3)}` : `${base}${path}`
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

interface BailianSentence {
  sentence_id?: number
  sentence_end?: boolean
  begin_time?: number
  end_time?: number
  text?: string
}

interface BailianPayload {
  code?: string
  message?: string
  output?: {
    text?: string
    sentence?: BailianSentence
    sentences?: BailianSentence[]
  }
  usage?: { duration?: number }
}

/**
 * 百炼 Qwen-Audio-ASR: one Data-URI request, streamed sentence events back.
 *
 * The audio is base64 inside the JSON body (there is no multipart route), and the sentence clocks
 * only arrive in SSE events. Collecting `sentence_end` events gives the cues a caption or a timeline
 * needs; the running `output.text` is the final transcript. The provider caps synchronous input at
 * five minutes, which the error hint says when it refuses.
 */
export async function transcribeBailianOverApi(request: {
  baseUrl: string
  apiKey: string
  model: string
  bytes: Uint8Array
  fileName: string
  mimeType: string
  format: string
  language?: string
  timeoutMs?: number
  fetch?: typeof fetch
  signal?: AbortSignal
}): Promise<AsrResult> {
  const fetchImpl = request.fetch ?? fetch
  const url = `${request.baseUrl.replace(/\/+$/, '')}/api/v1/services/aigc/multimodal-generation/generation`
  const dataUri = `data:${request.mimeType};base64,${Buffer.from(request.bytes).toString('base64')}`
  const body = {
    model: request.model,
    input: {
      messages: [
        {
          role: 'user',
          content: [{ type: 'input_audio', input_audio: { data: dataUri } }],
        },
      ],
    },
    parameters: {
      format: request.format,
      ...(request.language && request.language !== 'auto'
        ? { language_hints: [request.language] }
        : {}),
    },
  }

  const timeoutMs = request.timeoutMs ?? 10 * 60 * 1000
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const signal = request.signal ?? controller.signal

  let response: Response
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${request.apiKey}`,
        'X-DashScope-SSE': 'enable',
      },
      body: JSON.stringify(body),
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
    let message = detail.slice(0, 300)
    try {
      const parsed = JSON.parse(detail) as { code?: unknown; message?: unknown }
      if (typeof parsed.message === 'string') message = parsed.message
    } catch {
      // Not every refusal is JSON; the text it did send is still the useful part.
    }
    throw new MediaFailure(
      'transcribe',
      `识别服务拒绝：HTTP ${response.status}${message ? ` — ${message}` : ''}` +
        (response.status === 400
          ? '（百炼同步识别单次上限 5 分钟 / 2 GB；更长的音频请分段后重试。）'
          : ''),
      { code: 'provider_rejected', retryable: response.status >= 500 },
    )
  }

  const reader = response.body?.getReader()
  if (!reader) throw new MediaFailure('transcribe', '百炼没有返回可读的识别结果。', { code: 'invalid_request' })

  const sentences = new Map<number, AsrUtterance>()
  let text = ''
  let durationMs: number | undefined
  let failure: string | null = null
  let sawData = false
  let rawAll = ''
  const decoder = new TextDecoder()
  let buffer = ''

  const handle = (line: string): void => {
    if (!line.startsWith('data:')) return
    sawData = true
    const raw = line.slice(5).trim()
    if (!raw || raw === '[DONE]') return
    let payload: BailianPayload
    try {
      const parsed: unknown = JSON.parse(raw)
      if (!parsed || typeof parsed !== 'object') return
      payload = parsed as BailianPayload
    } catch {
      return
    }
    if (payload.code) {
      failure = payload.message ?? payload.code
      return
    }
    if (typeof payload.output?.text === 'string' && payload.output.text.trim()) {
      text = payload.output.text.trim()
    }
    const list = payload.output?.sentences ?? (payload.output?.sentence ? [payload.output.sentence] : [])
    for (const sentence of list) {
      if (!sentence || sentence.sentence_end === false) continue
      const transcript = typeof sentence.text === 'string' ? sentence.text.trim() : ''
      if (!transcript) continue
      const id = typeof sentence.sentence_id === 'number' ? sentence.sentence_id : sentences.size
      const start = Number(sentence.begin_time) || 0
      const end = Number(sentence.end_time) || start
      sentences.set(id, { startMs: Math.round(start), endMs: Math.round(Math.max(start, end)), text: transcript })
    }
    if (typeof payload.usage?.duration === 'number' && Number.isFinite(payload.usage.duration)) {
      durationMs = Math.round(payload.usage.duration * 1000)
    }
  }

  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      const piece = decoder.decode(value, { stream: true })
      rawAll += piece
      buffer += piece
      let newline = buffer.indexOf('\n')
      while (newline >= 0) {
        const line = buffer.slice(0, newline).replace(/\r$/, '')
        buffer = buffer.slice(newline + 1)
        if (line) handle(line)
        newline = buffer.indexOf('\n')
      }
    }
    if (buffer.trim()) handle(buffer)
  } catch (error) {
    if (signal.aborted) {
      throw new MediaFailure('transcribe', '识别已取消。', { code: 'cancelled' })
    }
    throw new MediaFailure(
      'transcribe',
      `读取识别结果失败：${error instanceof Error ? error.message : String(error)}`,
      { code: 'network', retryable: true },
    )
  }

  // A provider that ignored the SSE header answers one JSON document; read it the same way.
  if (!sawData && rawAll.trim()) {
    try {
      const parsed: unknown = JSON.parse(rawAll)
      if (parsed && typeof parsed === 'object') {
        const payload = parsed as BailianPayload
        if (payload.code) failure = payload.message ?? payload.code
        if (typeof payload.output?.text === 'string') text = payload.output.text.trim()
        const list =
          payload.output?.sentences ?? (payload.output?.sentence ? [payload.output.sentence] : [])
        for (const sentence of list) {
          const transcript = typeof sentence.text === 'string' ? sentence.text.trim() : ''
          if (!transcript) continue
          const start = Number(sentence.begin_time) || 0
          const end = Number(sentence.end_time) || start
          sentences.set(sentences.size, {
            startMs: Math.round(start),
            endMs: Math.round(Math.max(start, end)),
            text: transcript,
          })
        }
        if (typeof payload.usage?.duration === 'number') {
          durationMs = Math.round(payload.usage.duration * 1000)
        }
      }
    } catch {
      // Not JSON and not SSE: the empty transcript below is the honest answer.
    }
  }

  if (failure) throw new MediaFailure('transcribe', failure, { code: 'provider_rejected' })

  const utterances = [...sentences.values()].sort((left, right) => left.startMs - right.startMs)
  if (!text) text = utterances.map((line) => line.text).join('')
  if (durationMs === undefined && utterances.length > 0) {
    durationMs = utterances[utterances.length - 1]!.endMs
  }
  return {
    text,
    utterances,
    ...(durationMs !== undefined ? { durationMs } : {}),
    via: 'bailian-asr',
    silent: text.length === 0,
  }
}
