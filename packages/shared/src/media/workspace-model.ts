/**
 * One question, answered by the workspace's own AI connection.
 *
 * Media generation does not own a chat model. Reading a picture back into words, or turning a
 * brief into text, is the same job the agent's `call_llm` does — so it asks the connection the
 * person already configured, with the model roles that connection already declares:
 * `visionModel` for pictures, `fastModel` for cheap text, `defaultModel` otherwise.
 *
 * Two wire shapes are covered, because those are the two the app's connections use: OpenAI-style
 * `chat/completions` and Anthropic's `messages`. Which one is a property of the connection.
 */

import { getCredentialManager } from '../credentials/index.ts'
import { loadStoredConfig } from '../config/index.ts'
import { speaksOpenAiWire, resolveImageModel, type LlmConnection } from '../config/llm-connections.ts'
import { asrConfigProblem, readAsrConfig } from './asr.ts'
import { omniUsesConnection, readOmniConfig } from './omni.ts'
import { DEFAULT_OMNI_LIMITS, omniProvider, omniWire, type OmniLimits } from './omni-config.ts'
import { readOmniSecret } from './secrets.ts'

export interface WorkspaceModelAnswer {
  ok: boolean
  text?: string
  /** Which model answered — worth saying, because it may not be the one they thought. */
  model?: string
  connection?: string
  message?: string
}

export interface ConnectionShape {
  slug: string
  name?: string
  baseUrl?: string
  providerType?: string
  defaultModel?: string
  fastModel?: string
  visionModel?: string
  piAuthProvider?: string
  models?: Array<{ id: string; supportsImages?: boolean }>
  customEndpoint?: { api?: string }
  authType?: string
}

/** The connection to ask: a named one, the first that can see images, then the default. */
export function pickVisionConnection(connections: ConnectionShape[], preferred?: string): ConnectionShape | null {
  if (preferred) {
    const named = connections.find((connection) => connection.slug === preferred)
    if (named) return named
  }
  // The vision chain only: the omni role means "reads sound and video", and a person who wants an
  // omni model to read pictures names it as `visionModel`.
  const seesImages = (connection: ConnectionShape) =>
    Boolean(connection.visionModel?.trim()) ||
    (connection.models ?? []).some((model) => model.supportsImages)
  return connections.find(seesImages) ?? connections[0] ?? null
}

/** The default connection for text-only calls — any configured connection will do. */
export function pickDefaultConnection(connections: ConnectionShape[], preferred?: string): ConnectionShape | null {
  if (preferred) {
    const named = connections.find((connection) => connection.slug === preferred)
    if (named) return named
  }
  return connections[0] ?? null
}

/** A stored connection, as the capability helpers see it. */
const asConnection = (connection: ConnectionShape): LlmConnection => connection as unknown as LlmConnection

/**
 * The model a connection uses for this kind of question.
 *
 * Pictures go through the same capability chain `call_llm` uses, so a main/default model that can
 * see is used with no extra configuration; text falls back the old way.
 */
function modelOf(connection: ConnectionShape, hasImage: boolean): string {
  if (hasImage) return resolveImageModel(asConnection(connection)) ?? ''
  const preferred = connection.fastModel
  return preferred?.trim() || connection.defaultModel?.trim() || connection.models?.[0]?.id || ''
}

function baseOf(connection: ConnectionShape): string {
  const base = (connection.baseUrl ?? '').replace(/\/+$/, '')
  if (!base) return ''
  // Connection base URLs are stored without `/v1` in some setups and with it in others.
  return /\/v\d+$/.test(base) ? base : `${base}/v1`
}

function wireShape(connection: ConnectionShape): 'anthropic' | 'openai' {
  // One rule for both questions: only an OpenAI-compatible wire can carry media in the body.
  return speaksOpenAiWire(connection) ? 'openai' : 'anthropic'
}

export async function askWorkspaceModel(request: {
  /** Pictures, in order — data URLs or public URLs. All of them are sent. */
  images?: string[]
  /** What to answer; required — there is no built-in prompt. */
  instruction: string
  /** Prefer a particular connection (a workspace may have several). */
  connectionSlug?: string
  /** An explicit model, when the caller knows which reader it wants. */
  model?: string
  fetchImpl?: typeof fetch
  timeoutMs?: number
  maxTokens?: number
  /** System prompt for text-only calls. */
  systemPrompt?: string
}): Promise<WorkspaceModelAnswer> {
  const imageUrls = [...(request.images ?? [])]
  const hasImage = imageUrls.length > 0
  const stored = loadStoredConfig()
  const connections = (stored?.llmConnections ?? []) as ConnectionShape[]
  const connection = hasImage
    ? pickVisionConnection(connections, request.connectionSlug)
    : pickDefaultConnection(connections, request.connectionSlug)
  if (!connection) {
    return {
      ok: false,
      message: hasImage
        ? '这个工作区还没有配置大模型（设置 → 模型），没法反推提示词。'
        : '这个工作区还没有配置大模型（设置 → 模型），没法生成文本。',
    }
  }
  const model = request.model?.trim() || modelOf(connection, hasImage)
  if (!model) return { ok: false, message: `连接「${connection.name ?? connection.slug}」没有模型。` }

  const apiKey = await getCredentialManager().getLlmApiKey(connection.slug)
  if (!apiKey) {
    return {
      ok: false,
      message: `连接「${connection.name ?? connection.slug}」没有密钥：在设置里补上，然后重试。`,
    }
  }

  const base = baseOf(connection)
  if (!base) {
    return { ok: false, message: `连接「${connection.name ?? connection.slug}」没有地址。` }
  }

  const fetchImpl = request.fetchImpl ?? fetch
  const timeoutMs = request.timeoutMs ?? 90_000
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const instruction = request.instruction.trim()
  if (!instruction) return { ok: false, message: '需要一句 prompt：想让它回答什么？' }
  const shape = wireShape(connection)
  const maxTokens = request.maxTokens ?? (hasImage ? 1024 : 2048)

  try {
    // Build the messages payload — vision content array for images, plain text otherwise. The
    // instruction is the caller's and is always present: there is no built-in describe prompt.
    let messages: Array<{ role: 'system' | 'user'; content: unknown }>
    if (hasImage) {
      messages = [
        {
          role: 'user',
          content: [
            { type: 'text' as const, text: instruction },
            ...imageUrls.map((url) =>
              shape === 'anthropic'
                ? {
                    type: 'image' as const,
                    source: {
                      type: 'base64' as const,
                      media_type: url.slice(5).split(';')[0] || 'image/png',
                      data: url.split(',')[1] ?? '',
                    },
                  }
                : { type: 'image_url' as const, image_url: { url } },
            ),
          ],
        },
      ]
    } else {
      messages = []
      if (request.systemPrompt?.trim()) messages.push({ role: 'system', content: request.systemPrompt.trim() })
      messages.push({ role: 'user', content: instruction })
    }

    const response =
      shape === 'anthropic'
        ? await fetchImpl(`${base}/messages`, {
            method: 'POST',
            headers: {
              'x-api-key': apiKey,
              'anthropic-version': '2023-06-01',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model,
              max_tokens: maxTokens,
              messages,
            }),
            signal: controller.signal,
          })
        : await fetchImpl(`${base}/chat/completions`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model,
              messages,
              max_tokens: maxTokens,
            }),
            signal: controller.signal,
          })

    if (!response.ok) {
      const body = await response.text().catch(() => '')
      return {
        ok: false,
        message:
          response.status === 401 || response.status === 403
            ? `模型「${model}」的密钥被拒绝`
            : `模型「${model}」返回 HTTP ${response.status} ${body.slice(0, 160)}`,
        model,
        connection: connection.slug,
      }
    }

    const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null
    const text =
      shape === 'anthropic'
        ? ((payload?.content as Array<{ type?: string; text?: string }> | undefined) ?? [])
            .filter((part) => part.type === 'text')
            .map((part) => part.text ?? '')
            .join('')
        : (() => {
            const choices = (payload?.choices as Array<{ message?: { content?: unknown } }> | undefined) ?? []
            const content = choices[0]?.message?.content
            if (typeof content === 'string') return content
            if (Array.isArray(content)) {
              return content
                .map((part) =>
                  part && typeof part === 'object' && 'text' in part
                    ? String((part as { text?: unknown }).text ?? '')
                    : '',
                )
                .join('')
            }
            return ''
          })()

    const cleaned = text.trim().replace(/^["'“”]+|["'“”]+$/g, '').trim()
    if (!cleaned) return { ok: false, message: `模型「${model}」没有给出内容`, model }
    return { ok: true, text: cleaned, model, connection: connection.slug }
  } catch (error) {
    return {
      ok: false,
      message:
        controller.signal.aborted
          ? `模型「${model}」在 ${Math.round(timeoutMs / 1000)} 秒内没有回答`
          : `连不上模型「${model}」：${error instanceof Error ? error.message : String(error)}`,
      model,
      connection: connection.slug,
    }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * What the person's settings can currently do for `understand`.
 *
 * Every route belongs to the one multimodal model configured in the workspace; nothing here looks
 * at chat connections, so a call cannot silently borrow another connection's vision model.
 */
export interface UnderstandCapabilities {
  /** A model is available to ask; every `understand` route needs this. */
  omni: boolean
  /** That model accepts the soundtrack. */
  audio: boolean
  /** That model accepts pictures/frames. */
  images: boolean
  /** Speech-to-text is configured (local model installed, or a cloud provider chosen). */
  asr: boolean
  /**
   * Understanding asks this conversation's own connection (the default) rather than a configured
   * provider. It is the `call_llm` model: no native audio, frames when it can see.
   */
  connected?: boolean
}

/** The capability decision, once the media settings are known. */
export function evaluateUnderstandCapabilities(readiness: {
  omni: boolean
  audio: boolean
  images: boolean
  asr: boolean
  connected?: boolean
}): UnderstandCapabilities {
  // Without a model there is nothing to route to, so a modality cannot outlive it.
  return {
    omni: readiness.omni,
    audio: readiness.omni && readiness.audio,
    images: readiness.omni && readiness.images,
    asr: readiness.asr,
    ...(readiness.connected ? { connected: true } : {}),
  }
}

/**
 * Read once per `understand`, so a strategy is chosen from what is actually configured.
 *
 * `connected`/`connectedImages` describe the conversation's own connection: they only matter in
 * the default mode, where understanding is `call_llm`'s model — no native audio, frames when that
 * connection has a vision model.
 */
export function understandCapabilities(
  options: { connected?: boolean; connectedImages?: boolean } = {},
): UnderstandCapabilities {
  let asr = false
  try {
    asr = asrConfigProblem(readAsrConfig().config) === undefined
  } catch {
    asr = false
  }
  let config = null
  try {
    config = readOmniConfig().config
  } catch {
    config = null
  }
  if (!config || omniUsesConnection(config)) {
    return evaluateUnderstandCapabilities({
      omni: options.connected !== false,
      audio: false,
      images: options.connectedImages === true,
      asr,
      connected: true,
    })
  }
  const wire = omniWire(config)
  return evaluateUnderstandCapabilities({
    omni: Boolean(wire?.model),
    audio: wire?.inputs.audio ?? false,
    images: wire?.inputs.images ?? false,
    asr,
  })
}

/**
 * Whether a connection's endpoint is on this machine.
 *
 * Only loopback counts. A private-LAN endpoint still receives the bytes over the network, so the
 * masking policy treats it like any other remote model; a person who wants that opt-in can add
 * one later without weakening the default.
 */
export function isLocalBaseUrl(baseUrl?: string): boolean {
  if (!baseUrl?.trim()) return false
  try {
    const host = new URL(baseUrl).hostname.toLowerCase().replace(/^\[|\]$/g, '')
    return host === 'localhost' || host === '::1' || host === '0.0.0.0' || /^127\./.test(host)
  } catch {
    return false
  }
}

/** Which media roles resolve to a model on this machine, for the masking policy. */
export interface UnderstandLocality {
  /** The omni endpoint is local, so raw audio/video do not leave the machine. */
  omniLocal: boolean
}

export function understandLocality(): UnderstandLocality {
  let wire: ReturnType<typeof omniWire> = null
  try {
    wire = omniWire(readOmniConfig().config)
  } catch {
    wire = null
  }
  return { omniLocal: wire ? isLocalBaseUrl(wire.baseUrl) : false }
}

/**
 * What the configured omni model can take of one recording, for `understand`.
 *
 * Two hours at 32 kbps would be 28.8 MB, larger than any provider takes, so the caller picks a
 * bitrate that fits `bytes` — and refuses a length past `maxMs` rather than compressing it into
 * something too degraded to answer from.
 */
export interface OmniAudioBudget {
  bytes: number
  maxMs: number
  /** The provider's display name, for the sentence that explains a length refusal. */
  providerName?: string
}

export function omniAudioBudget(): OmniAudioBudget {
  try {
    const wire = omniWire(readOmniConfig().config)
    if (wire) {
      const provider = omniProvider(wire.provider)
      return {
        bytes: wire.limits.audioBytes,
        maxMs: wire.limits.maxAudioMs,
        ...(provider ? { providerName: provider.name } : {}),
      }
    }
  } catch {
    // An unreadable settings file is the same as none: the conservative budget applies.
  }
  return { bytes: DEFAULT_OMNI_LIMITS.audioBytes, maxMs: DEFAULT_OMNI_LIMITS.maxAudioMs }
}

/** A resolved endpoint, for callers that already found the connection (a host, or a test). */
export interface OmniEndpoint {
  /** Full chat-completions URL or a base that ends before `/chat/completions`. */
  baseUrl: string
  apiKey: string
  model: string
}

export interface OmniModelRequest {
  /** What to answer about the recording. */
  instruction: string
  /**
   * Frames, in time order.
   *
   * A frame with `atMs` is sent the way the providers' own video examples are written: a small
   * text part naming the moment immediately before the picture, so the model reads "2.4 second"
   * and that image as one thing instead of matching a distance list against a row of pictures.
   */
  images?: Array<string | { url: string; atMs?: number }>
  /** The recording's sound, compressed. */
  audio?: { data: Uint8Array; format: 'mp3' | 'wav' | 'm4a' | 'aac' }
  /** Explicit model id; otherwise the omni settings' pick. */
  model?: string
  /** Already resolved — skips config and the credential store. */
  endpoint?: OmniEndpoint
  /**
   * Whether `input_audio.data` is a `data:` URI. Resolved from the provider when omitted: Ark's
   * Chat API takes the bare base64 string, DashScope's compatible mode a full data URI.
   */
  audioDataUri?: boolean
  fetchImpl?: typeof fetch
  timeoutMs?: number
  maxTokens?: number
}

export interface OmniModelAnswer {
  ok: boolean
  text?: string
  model?: string
  message?: string
}

const AUDIO_MIME: Record<NonNullable<OmniModelRequest['audio']>['format'], string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
}

/**
 * The strictest provider's ceilings, as plain numbers.
 *
 * `omniPayloadProblem` takes a provider's own budget, so these are only the floor: the numbers an
 * unknown wire is held to. They also bound our product caps — `understand`'s 30-minute soundtrack
 * — so the tool behaves the same whoever is configured.
 */
export const OMNI_MAX_MEDIA_BASE64_BYTES = DEFAULT_OMNI_LIMITS.mediaBase64Bytes
export const OMNI_MAX_AUDIO_BYTES = DEFAULT_OMNI_LIMITS.audioBytes
/** The request-body ceiling; the per-media limits above bind first on every provider we target. */
export const OMNI_MAX_BODY_BYTES = DEFAULT_OMNI_LIMITS.bodyBytes

function megabytes(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** Bytes a file occupies once base64-encoded into the JSON body. */
function base64Bytes(bytes: number): number {
  return Math.ceil(bytes / 3) * 4
}

/**
 * Whether this request cannot be sent as described, and the sentence to say instead.
 *
 * The size ceilings are the configured provider's budget, checked before any credential or
 * network work: a request that would be rejected, or cost a long upload, should never reach the
 * provider.
 */
export function omniPayloadProblem(
  payload: {
    audioBytes?: number
    /** Length of the image data URLs / public URLs, in characters. */
    imageChars?: number
    /** Longest single image, in characters — providers cap each base64 string, not only the total. */
    largestImageChars?: number
    /** Length of the instruction, in characters. */
    instructionChars?: number
  },
  limits: OmniLimits = DEFAULT_OMNI_LIMITS,
): string | undefined {
  if (payload.audioBytes && payload.audioBytes > limits.audioBytes) {
    return (
      `音频 ${megabytes(payload.audioBytes)}，超过单次请求的 ${megabytes(limits.audioBytes)}：` +
      '压成 MP3 或剪短后再试。'
    )
  }
  if (payload.largestImageChars && payload.largestImageChars > limits.mediaBase64Bytes) {
    return (
      `单张图片的编码后大小约 ${megabytes(payload.largestImageChars)}，` +
      `超过单次请求的 ${megabytes(limits.mediaBase64Bytes)}：换一张更小的图片。`
    )
  }
  const body =
    base64Bytes(payload.audioBytes ?? 0) +
    (payload.imageChars ?? 0) +
    (payload.instructionChars ?? 0)
  if (body > limits.bodyBytes) {
    return (
      `这次请求的媒体合计约 ${megabytes(body)}，超过单次请求的 ${megabytes(limits.bodyBytes)} 上限：` +
      '去掉一些引用再试。'
    )
  }
  return undefined
}

function chatText(payload: Record<string, unknown> | null): string {
  const choices = (payload?.choices as Array<{ message?: { content?: unknown } }> | undefined) ?? []
  const content = choices[0]?.message?.content
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        part && typeof part === 'object' && 'text' in part ? String((part as { text?: unknown }).text ?? '') : '',
      )
      .join('')
  }
  return ''
}

/**
 * How long an omni answer may be.
 *
 * Enough for an unhurried answer even when the model thinks before speaking; a thin cap turns
 * "answer about this clip" into a truncated sentence. Providers that default lower are outvoted
 * on purpose — the caller still overrides it per request.
 */
const DEFAULT_OMNI_MAX_TOKENS = 4096

/**
 * Ask the omni model about a recording — one chat completion, audio and frames in the content.
 *
 * The shape is the OpenAI one DashScope's compatible mode speaks: `input_audio` for the recording,
 * `image_url` for frames, and a text instruction. It is deliberately not the agent backend: Claude
 * Code and the pi adapters do not carry audio, so a listening question has its own wire.
 */
export async function askOmniModel(request: OmniModelRequest): Promise<OmniModelAnswer> {
  let endpoint = request.endpoint
  // The size budget belongs to the provider: Ark takes a much larger body than DashScope's
  // compatible mode. It is resolved with the wire below and the check runs after that, so a
  // request the configured provider would accept is never refused by another one's ceiling.
  let limits: OmniLimits = DEFAULT_OMNI_LIMITS
  let audioDataUri = request.audioDataUri ?? false

  if (!endpoint) {
    // The workspace's omni settings: one provider, its model, and the key saved under its id.
    const wire = omniWire(readOmniConfig().config)
    if (!wire) {
      return {
        ok: false,
        message:
          '这个工作区还没有配置能理解音频/视频的模型：在 设置 → 模型 → 多模态理解 里选一个服务商（例如火山引擎或阿里云百炼），再试。',
      }
    }
    limits = wire.limits
    audioDataUri = request.audioDataUri ?? wire.audioDataUri
    const model = request.model?.trim() || wire.model
    if (!model) {
      return {
        ok: false,
        message: '多模态理解还没有填模型名：在 设置 → 模型 → 多模态理解 里补上，或用一个显式的模型名。',
      }
    }
    // A local OpenAI-compatible server usually has no key; the cloud presets require one.
    const apiKey = (await readOmniSecret(wire.provider)) ?? ''
    if (!apiKey && wire.provider !== 'openai') {
      return {
        ok: false,
        message: `多模态理解（${wire.provider}）还没有密钥：在 设置 → 模型 → 多模态理解 里补上，然后重试。`,
      }
    }
    endpoint = { baseUrl: `${wire.baseUrl.replace(/\/+$/, '')}/chat/completions`, apiKey, model }
  }

  const imageUrls = (request.images ?? []).map((image) => (typeof image === 'string' ? image : image.url))
  const imageChars = imageUrls.map((url) => url.length)
  const problem = omniPayloadProblem(
    {
      audioBytes: request.audio?.data.byteLength,
      imageChars: imageChars.reduce((sum, chars) => sum + chars, 0),
      largestImageChars: imageChars.length ? Math.max(...imageChars) : undefined,
      instructionChars: request.instruction.length,
    },
    limits,
  )
  if (problem) return { ok: false, message: problem }

  const url = /\/chat\/completions$/.test(endpoint.baseUrl)
    ? endpoint.baseUrl
    : `${endpoint.baseUrl.replace(/\/+$/, '')}/chat/completions`
  const content: unknown[] = [{ type: 'text', text: request.instruction }]
  for (const image of request.images ?? []) {
    // The moment goes immediately before its picture, the way the providers' own video examples
    // are written — a local pair reads more reliably than a timeline list far above the images.
    if (typeof image !== 'string' && image.atMs !== undefined) {
      content.push({ type: 'text', text: `${(image.atMs / 1000).toFixed(1)} second` })
    }
    content.push({ type: 'image_url', image_url: { url: typeof image === 'string' ? image : image.url } })
  }
  if (request.audio) {
    const base64 = Buffer.from(request.audio.data).toString('base64')
    content.push({
      type: 'input_audio',
      input_audio: {
        // Ark's Chat API wants the bare string; DashScope wants a data URI. The provider decides.
        data: audioDataUri ? `data:${AUDIO_MIME[request.audio.format]};base64,${base64}` : base64,
        format: request.audio.format,
      },
    })
  }

  const fetchImpl = request.fetchImpl ?? fetch
  const timeoutMs = request.timeoutMs ?? 5 * 60 * 1000
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      // A local OpenAI-compatible server may have no key at all; an empty one is not sent.
      headers: {
        ...(endpoint.apiKey ? { Authorization: `Bearer ${endpoint.apiKey}` } : {}),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: endpoint.model,
        messages: [{ role: 'user', content }],
        max_tokens: request.maxTokens ?? DEFAULT_OMNI_MAX_TOKENS,
      }),
      signal: controller.signal,
    })

    if (!response.ok) {
      const body = await response.text().catch(() => '')
      return {
        ok: false,
        model: endpoint.model,
        message:
          response.status === 401 || response.status === 403
            ? `模型「${endpoint.model}」的密钥被拒绝`
            : `模型「${endpoint.model}」返回 HTTP ${response.status} ${body.slice(0, 200)}`,
      }
    }

    const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null
    const text = chatText(payload).trim().replace(/^["'“”]+|["'“”]+$/g, '').trim()
    if (!text) {
      return {
        ok: false,
        model: endpoint.model,
        message: `模型「${endpoint.model}」没有给出内容`,
      }
    }
    return {
      ok: true,
      text,
      model: endpoint.model,
    }
  } catch (error) {
    return {
      ok: false,
      model: endpoint.model,
      message: controller.signal.aborted
        ? `模型「${endpoint.model}」在 ${Math.round(timeoutMs / 1000)} 秒内没有回答`
        : `连不上模型「${endpoint.model}」：${error instanceof Error ? error.message : String(error)}`,
    }
  } finally {
    clearTimeout(timer)
  }
}
