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
import {
  loadLlmThreadManifest,
  llmThreadNotFoundMessage,
  llmThreadUnreadableMessage,
  newLlmThreadId,
  readLlmThreadTurn,
  writeLlmThreadManifest,
  writeLlmThreadTurn,
  type LlmThreadManifest,
  type LlmThreadTurn,
} from '../agent/llm-thread.ts'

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

/** One message in an omni conversation, exactly as it went on the wire. */
export interface OmniMessage {
  role: 'user' | 'assistant'
  content: unknown
}

export interface OmniModelRequest {
  /**
   * Stable context about the recording — everything that does not change from question to
   * question (facts, window, masking note, transcript). It rides before the media, so the prefix
   * in front of the media stays byte-identical and a provider's prefix cache can match it. Empty
   * on a plain follow-up, where nothing new is attached.
   */
  instruction: string
  /**
   * The question, sent last — after the frames and the soundtrack. Kept apart from `instruction`
   * so changing the question never touches the prefix the media sits in. Omitted by callers whose
   * instruction is already the whole message.
   */
  question?: string
  /**
   * Continue from an earlier answer: the handle that answer's result carried. Every call
   * creates a new answer node pointing at it, and its own (new) handle is returned; continuing
   * from an older handle branches. Omitted starts a fresh chain.
   */
  threadId?: string
  /**
   * Where this conversation's threads live (`<sessionDir>/threads`). The omni wire is stateless,
   * so each turn is frozen there and reloaded on a follow-up; absent means the call is one-shot
   * and no handle is kept.
   */
  threadRoot?: string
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
  /** Handle of the thread this answer belongs to — pass it back as `threadId` to continue. */
  threadId?: string
}

const AUDIO_MIME: Record<NonNullable<OmniModelRequest['audio']>['format'], string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
}

type OmniAudioFormat = NonNullable<OmniModelRequest['audio']>['format']

/** Protocol-neutral pieces of one omni user turn as stored on disk. */
type OmniStoredPart =
  | { kind: 'text'; text: string }
  | { kind: 'image'; mimeType: string; data: string }
  | { kind: 'image-url'; url: string }
  | { kind: 'audio'; format: OmniAudioFormat; data: string }

/** Assemble today's turn as protocol-neutral parts (media kept as raw base64 payloads). */
function storedPartsFor(request: OmniModelRequest): OmniStoredPart[] {
  const parts: OmniStoredPart[] = []
  if (request.instruction) parts.push({ kind: 'text', text: request.instruction })
  for (const image of request.images ?? []) {
    // The moment goes immediately before its picture, the way the providers' own video examples
    // are written — a local pair reads more reliably than a timeline list far above the images.
    if (typeof image !== 'string' && image.atMs !== undefined) {
      parts.push({ kind: 'text', text: `${(image.atMs / 1000).toFixed(2)} second` })
    }
    const url = typeof image === 'string' ? image : image.url
    const dataUrl = /^data:([^;]+);base64,([\s\S]*)$/.exec(url)
    if (dataUrl) parts.push({ kind: 'image', mimeType: dataUrl[1]!, data: dataUrl[2]! })
    else parts.push({ kind: 'image-url', url })
  }
  if (request.audio) {
    parts.push({
      kind: 'audio',
      format: request.audio.format,
      data: Buffer.from(request.audio.data).toString('base64'),
    })
  }
  if (request.question) parts.push({ kind: 'text', text: request.question })
  return parts
}

/**
 * Build wire content for one turn from its protocol-neutral parts. This is the only place that
 * knows the provider conventions: a `data:` URI vs bare base64 soundtrack follows the provider
 * answering now, while the stored base64 payload is untouched. The same provider rebuilds the
 * identical content (prefix cache intact); a switched provider only adapts the wrapper.
 */
function wireContentFromStored(stored: unknown, audioDataUri: boolean): unknown[] | undefined {
  if (!Array.isArray(stored)) return undefined
  const content: unknown[] = []
  for (const raw of stored) {
    if (!raw || typeof raw !== 'object') return undefined
    const part = raw as {
      kind?: unknown
      text?: unknown
      mimeType?: unknown
      data?: unknown
      url?: unknown
      format?: unknown
    }
    if (part.kind === 'text') {
      if (typeof part.text !== 'string') return undefined
      content.push({ type: 'text', text: part.text })
      continue
    }
    if (part.kind === 'image') {
      if (typeof part.mimeType !== 'string' || typeof part.data !== 'string') return undefined
      content.push({
        type: 'image_url',
        image_url: { url: `data:${part.mimeType};base64,${part.data}` },
      })
      continue
    }
    if (part.kind === 'image-url') {
      if (typeof part.url !== 'string') return undefined
      content.push({ type: 'image_url', image_url: { url: part.url } })
      continue
    }
    if (part.kind === 'audio') {
      if (typeof part.format !== 'string' || !(part.format in AUDIO_MIME) || typeof part.data !== 'string') {
        return undefined
      }
      const format = part.format as OmniAudioFormat
      content.push({
        type: 'input_audio',
        input_audio: {
          // The standard Chat API (Ark, OpenAI-compatible) wants the bare string; DashScope is the
          // exception and wants a data URI. The provider decides.
          data: audioDataUri ? `data:${AUDIO_MIME[format]};base64,${part.data}` : part.data,
          format,
        },
      })
      continue
    }
    return undefined
  }
  return content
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
  const threadRoot = request.threadRoot?.trim() || undefined
  const parentId = request.threadId?.trim()

  // Continue from a saved answer node; an unknown or unreadable handle is refused rather than
  // silently starting a fresh chain.
  let parent: LlmThreadManifest | undefined
  if (parentId) {
    parent = threadRoot ? await loadLlmThreadManifest(threadRoot, parentId) : undefined
    if (!parent || parent.engine !== 'omni') {
      return { ok: false, message: llmThreadNotFoundMessage(parentId) }
    }
  }

  return askOmniModelTurn(request, parent, threadRoot)
}

async function askOmniModelTurn(
  request: OmniModelRequest,
  parent: LlmThreadManifest | undefined,
  threadRoot: string | undefined,
): Promise<OmniModelAnswer> {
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
      instructionChars: request.instruction.length + (request.question?.length ?? 0),
    },
    limits,
  )
  if (problem) return { ok: false, message: problem }

  const url = /\/chat\/completions$/.test(endpoint.baseUrl)
    ? endpoint.baseUrl
    : `${endpoint.baseUrl.replace(/\/+$/, '')}/chat/completions`
  // Stable context first, media next, the question last: the prefix stays identical across
  // questions about the same recording, so providers can reuse their cached prefix.
  const storedParts = storedPartsFor(request)
  const content = wireContentFromStored(storedParts, audioDataUri)
  if (!content) return { ok: false, message: '请求内容无法构造。' }

  // The lineage is the parent chain of immutable answer nodes; each node's stored turn is read
  // back and rebuilt into wire content with the same parts/strings/order, and today's turn is
  // appended after the chain — the prefix in front stays byte-identical.
  const history: OmniMessage[] = []
  if (parent && threadRoot) {
    const chain: LlmThreadManifest[] = []
    const seen = new Set<string>()
    let cursorId: string | undefined = parent.id
    while (cursorId) {
      if (seen.has(cursorId)) {
        return { ok: false, message: llmThreadUnreadableMessage(parent.id) }
      }
      seen.add(cursorId)
      const node: LlmThreadManifest | undefined =
        cursorId === parent.id ? parent : await loadLlmThreadManifest(threadRoot, cursorId)
      if (!node || node.engine !== 'omni' || !node.turn) {
        return { ok: false, message: llmThreadUnreadableMessage(parent.id) }
      }
      chain.unshift(node)
      cursorId = node.parentId
    }
    for (const node of chain) {
      const turn = await readLlmThreadTurn(threadRoot, node.id, node.turn!)
      const userContent = turn ? wireContentFromStored(turn.user, audioDataUri) : undefined
      if (!turn || !userContent) {
        return { ok: false, message: llmThreadUnreadableMessage(parent.id) }
      }
      history.push(
        { role: 'user', content: userContent },
        { role: 'assistant', content: turn.assistant },
      )
    }
  }
  const messages: OmniMessage[] = [...history, { role: 'user', content }]
  if (parent) {
    // The wire has no server-side conversation: the whole body is re-sent, so the provider's
    // whole-body ceiling applies to the accumulated turns, not just this one.
    const totalBytes = Buffer.byteLength(JSON.stringify(messages), 'utf8')
    if (totalBytes > limits.bodyBytes) {
      return {
        ok: false,
        message:
          `这次追问连同之前的对话约 ${megabytes(totalBytes)}，超过单次请求的 ${megabytes(limits.bodyBytes)} 上限：` +
          '新开一个线程再问。',
      }
    }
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
        messages,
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
    const threadId = await persistOmniTurn(
      threadRoot,
      parent?.id,
      { user: storedParts, assistant: text },
      Date.now(),
    )
    return { ok: true, text, model: endpoint.model, ...(threadId ? { threadId } : {}) }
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

/**
 * Write one finished exchange as a new immutable answer node pointing at its parent. The turn
 * file stores the protocol-neutral parts (raw base64 media payloads included), never a
 * provider-shaped wire body; the wire layer rebuilds content from them. Losing the write must
 * not lose the answer; earlier nodes are untouched either way.
 */
async function persistOmniTurn(
  threadRoot: string | undefined,
  parentId: string | undefined,
  turn: LlmThreadTurn,
  now: number,
): Promise<string | undefined> {
  if (!threadRoot) return undefined
  try {
    const threadId = newLlmThreadId('media')
    const ref = await writeLlmThreadTurn(threadRoot, threadId, turn)
    await writeLlmThreadManifest(threadRoot, {
      version: 1,
      id: threadId,
      ...(parentId ? { parentId } : {}),
      engine: 'omni',
      createdAt: now,
      turn: ref,
    })
    return threadId
  } catch {
    return undefined
  }
}
