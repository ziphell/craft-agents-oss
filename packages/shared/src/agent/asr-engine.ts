/**
 * The transcription engine behind two doors.
 *
 * `asr_tool` and `understand_tool` both need "this audio file, as words". What differs is only
 * how they ask and what they do with the answer: the tool parses a command and formats a reply,
 * understand feeds the words into a model question. So the route decision (local engine vs cloud
 * provider), the provider/key wiring and the masking refusal live here — once — and each door
 * keeps its own surface.
 *
 * The engine never formats a reply and never writes a transcript file: it returns the same
 * `AsrResult` the adapters already use, and the door decides what the caller sees.
 */

import { readFileSync } from 'node:fs'
import {
  asrCloudChannel,
  asrCloudProvider,
  MINIMAX_ASR_LIMITS,
  MediaFailure,
  mimeOfFile,
  QWEN_ASR_LIMITS,
  QWEN_AUDIO_MIME,
  qwenAsrCapabilities,
  readAsrCloudSecret,
  readAsrConfig,
  transcribeInChunks,
  transcribeMinimaxOverApi,
  transcribeOpenAiOverApi,
  transcribeQwenOverApi,
  type AsrConfig,
  type AsrResult,
} from '../media/index.ts'
import { runBundledCliTool } from '../media/local-cli.ts'
import { probeTimelineSources } from '../timeline/probe-node.ts'
import type { TraceDrillDownEvent, TraceEgressEvent } from './trace-hook.ts'

export interface TranscribeRequest {
  path: string
  /**
   * The file the caller named, when `path` is a temporary audio extraction of it.
   *
   * Only reporting uses this: trace prompts and the egress hand-off should say "video.mp4", not
   * the temp WAV the decoder wrote.
   */
  sourcePath?: string
  /** Injected by a test, so a run does not depend on the machine's `asr.json`. */
  config?: AsrConfig
  /** Injected by a test: the key for the chosen provider. `null` means "there is none". */
  cloudKey?: string | null
  language?: string
  /**
   * Force speaker labels on or off for this call. Omitted follows the saved setting, which is off
   * unless the person enabled it — subtitles do not need speakers. Qwen asks the service for
   * diarization; MiniMax always separates and the labels are dropped here while off. Routes that
   * cannot separate speakers refuse an explicit on.
   */
  speakers?: boolean
  /** Cloud recognition is refused while masking is on; local recognition still runs. */
  maskingEnabled?: boolean
  /**
   * Whether raw audio is kept off cloud routes. Missing means on; `false` is the person's explicit
   * choice to allow cloud recognition even though masking is on.
   */
  audioFiltering?: boolean
  fetchImpl?: typeof fetch
  /** Working directory for the local engine — the conversation's own folder. */
  cwd?: string
  /** Which door asked (`asr_tool` / `understand_tool`); used for the trace entries. */
  toolName?: string
  /** Report the cloud hand-off at the moment it happens. */
  onEgress?: (event: TraceEgressEvent) => void
  /** Report the recognition call itself — local or cloud — as a trace drill-down. */
  onDrillDown?: (event: TraceDrillDownEvent) => void
  /** The span that asked for this transcription, when it is part of a larger operation. */
  traceParentId?: string
  /** The tool call this transcription belongs to, when the tool itself is the parent. */
  traceParentToolUseId?: string
}

export interface TranscribeFacts {
  channel: string
  model?: string
}

export type TranscribeOutcome =
  | { ok: true; result: AsrResult; facts: TranscribeFacts }
  | { ok: false; message: string }

const fail = (message: string): TranscribeOutcome => ({ ok: false, message })

/** A recording's length in seconds, or null when the container cannot be probed. */
async function recordingSeconds(path: string): Promise<number | null> {
  try {
    const [info] = await probeTimelineSources([path])
    return typeof info?.duration === 'number' && info.duration > 0 ? info.duration : null
  } catch {
    return null
  }
}

/** One transcript through whichever route the person configured. */
export async function transcribeRecording(request: TranscribeRequest): Promise<TranscribeOutcome> {
  const config = request.config ?? readAsrConfig().config
  const toolName = request.toolName ?? 'asr_tool'
  // The flag wins; a cloud wire falls back to the language saved in Settings. The local engine
  // keeps its own default, so a cloud setting never changes how local recognition reads a file.
  const cloudLanguage = request.language ?? (config.mode === 'cloud' ? config.cloud.language : undefined)
  const parent = {
    ...(request.traceParentId ? { parentRequestId: request.traceParentId } : {}),
    ...(request.traceParentToolUseId ? { parentToolUseId: request.traceParentToolUseId } : {}),
  }
  const displayPath = request.sourcePath ?? request.path
  const prompt = (channel: string): string => `transcribe ${displayPath} (${channel})`
  const drillDown = (fields: {
    channel: string
    model?: string
    responseText?: string
    error?: string
    startedAt: number
  }): void => {
    request.onDrillDown?.({
      origin: 'asr',
      toolName,
      ...(fields.model ? { model: fields.model } : {}),
      prompt: prompt(fields.channel),
      ...parent,
      ...(fields.responseText !== undefined ? { responseText: fields.responseText } : {}),
      ...(fields.error !== undefined ? { error: fields.error } : {}),
      ms: Date.now() - fields.startedAt,
    })
  }

  if (request.maskingEnabled && request.audioFiltering !== false && config.mode === 'cloud') {
    return fail('拦截音频已开启：音频不会发给云端语音识别。改用本机识别，或在隐私设置里关闭「拦截音频」。')
  }

  if (config.mode === 'local') {
    if (request.speakers === true) {
      return fail('本机识别不区分说话人：去掉 --speakers on，或改成云端识别。')
    }
    const startedAt = Date.now()
    const run = await runBundledCliTool(
      'asr-tool',
      [
        'transcribe',
        request.path,
        // Structured, so the door can answer text / SRT / JSON from one result shape.
        '--format',
        'json',
        ...(request.language ? ['--language', request.language] : []),
      ],
      { ...(request.cwd ? { cwd: request.cwd } : {}) },
    )
    if (!run.ok) {
      const message = run.message ?? run.stderr.trim() ?? 'Speech recognition failed.'
      drillDown({ channel: 'local', error: message, startedAt })
      return fail(message)
    }
    let parsed: { text?: unknown; utterances?: unknown; durationMs?: unknown; model?: unknown }
    try {
      parsed = JSON.parse(run.stdout) as typeof parsed
    } catch {
      const message = '本地识别返回了无法解析的结果。'
      drillDown({ channel: 'local', error: message, startedAt })
      return fail(message)
    }
    const text = typeof parsed.text === 'string' ? parsed.text : ''
    const utterances = Array.isArray(parsed.utterances)
      ? (parsed.utterances as AsrResult['utterances'])
      : []
    const model = typeof parsed.model === 'string' ? parsed.model : undefined
    const result: AsrResult = {
      text,
      utterances,
      ...(typeof parsed.durationMs === 'number' ? { durationMs: parsed.durationMs } : {}),
      via: 'local',
      silent: text.trim().length === 0,
    }
    drillDown({ channel: 'local', ...(model ? { model } : {}), responseText: text, startedAt })
    return { ok: true, result, facts: { channel: 'local', ...(model ? { model } : {}) } }
  }

  const provider = asrCloudProvider(config.cloud.provider)
  if (!provider) {
    return fail('语音识别被设成云端，却没有配置服务商。请在设置 › 语音 › 语音识别里保存一次，或改成本地。')
  }
  const key = request.cloudKey !== undefined ? request.cloudKey : await readAsrCloudSecret(provider.id)
  const ready = asrCloudChannel(config, key ?? undefined)
  if (!ready) {
    return fail(
      `「${provider.name}」还需要填写业务空间 ID：在设置 › 语音 › 语音识别里填一次。`,
    )
  }
  const apiKey = ready.apiKey?.trim() ?? ''
  // A server on this machine usually has no key; the hosted wire always needs one.
  if (!apiKey && ready.id !== 'openai') {
    return fail(`云端识别还没有密钥：在设置 › 语音 › 语音识别里为「${provider.name}」填一次。`)
  }

  // Qwen 3.0 has no speaker separation; asking for it is refused before the audio leaves.
  if (
    ready.id === 'qwen' &&
    request.speakers === true &&
    !qwenAsrCapabilities(ready.model).speakerLabels
  ) {
    return fail(
      `当前模型「${ready.model}」不支持说话人分离（需要 qwen-audio-3.1 及以上）：去掉 --speakers on，或换回默认模型。`,
    )
  }

  // The audio is about to leave for the cloud provider; report it at the hand-off.
  request.onEgress?.({
    toolName,
    target: 'web',
    input: { command: 'transcribe', provider: provider.name, model: ready.model, file: displayPath },
  })

  const startedAt = Date.now()
  try {
    // Qwen-Audio-ASR: one sync JSON call returns the whole transcript and the sentence clocks.
    // Anything over its 5 minute / 2 GB ceiling — or in a container the service does not name in
    // its `format` list — is cut on silence into 16 kHz WAV pieces and each piece is shifted back.
    if (ready.id === 'qwen') {
      const bytes = new Uint8Array(readFileSync(request.path))
      const fileName = request.path.split(/[\\/]/).pop() ?? 'recording'
      const language = cloudLanguage && cloudLanguage !== 'auto' ? cloudLanguage : undefined
      const extension = request.path.split('.').pop()?.toLowerCase() ?? ''
      const format = extension in QWEN_AUDIO_MIME ? extension : undefined
      const seconds = await recordingSeconds(request.path)
      const overCeiling =
        bytes.byteLength > QWEN_ASR_LIMITS.maxBytes ||
        (seconds !== null && seconds > QWEN_ASR_LIMITS.maxSeconds - 20) ||
        !format
      const capabilities = qwenAsrCapabilities(ready.model)
      const speakerDiarization =
        (request.speakers ?? (config.cloud.speakerLabels === true)) && capabilities.speakerLabels
      const call = (input: {
        bytes: Uint8Array
        fileName: string
        format: string
        mimeType: string
        sampleRate?: number
      }) =>
        transcribeQwenOverApi({
          baseUrl: ready.baseUrl,
          apiKey,
          model: ready.model,
          ...(ready.submitPath ? { submitPath: ready.submitPath } : {}),
          ...(language ? { language } : {}),
          ...(speakerDiarization ? { speakerDiarization: true } : {}),
          bytes: input.bytes,
          fileName: input.fileName,
          mimeType: input.mimeType,
          format: input.format,
          ...(input.sampleRate !== undefined ? { sampleRate: input.sampleRate } : {}),
          ...(request.fetchImpl ? { fetch: request.fetchImpl } : {}),
        })
      let result: AsrResult
      if (!overCeiling && format) {
        result = await call({
          bytes,
          fileName,
          format,
          mimeType: QWEN_AUDIO_MIME[format]!,
        })
      } else {
        const chunked = await transcribeInChunks({
          audioPath: request.path,
          maxChunkSeconds: QWEN_ASR_LIMITS.maxSeconds - 20,
          recognize: async (chunk) => {
            const piece = await call({
              bytes: chunk.bytes,
              fileName: `chunk-${chunk.index + 1}.wav`,
              format: 'wav',
              mimeType: 'audio/wav',
              sampleRate: chunk.sampleRate,
            })
            return { text: piece.text, utterances: piece.utterances }
          },
        })
        result = {
          text: chunked.text,
          utterances: chunked.utterances,
          ...(chunked.durationMs !== undefined ? { durationMs: chunked.durationMs } : {}),
          via: 'qwen-asr',
          silent: chunked.text.length === 0,
        }
      }
      drillDown({ channel: provider.name, model: ready.model, responseText: result.text, startedAt })
      return { ok: true, result, facts: { channel: provider.name, model: ready.model } }
    }

    // MiniMax: one multipart upload returns segments with clocks and speaker labels. Anything
    // over its 500 s / 50 MB ceiling is cut on silence and each piece is shifted back on.
    if (ready.id === 'minimax') {
      const bytes = new Uint8Array(readFileSync(request.path))
      const fileName = request.path.split(/[\\/]/).pop() ?? 'recording'
      const language = cloudLanguage && cloudLanguage !== 'auto' ? cloudLanguage : undefined
      const seconds = await recordingSeconds(request.path)
      const overCeiling =
        bytes.byteLength > MINIMAX_ASR_LIMITS.maxBytes ||
        (seconds !== null && seconds > MINIMAX_ASR_LIMITS.maxSeconds - 20)
      let result: AsrResult
      if (!overCeiling) {
        result = await transcribeMinimaxOverApi({
          baseUrl: ready.baseUrl,
          apiKey,
          model: ready.model,
          ...(ready.submitPath ? { submitPath: ready.submitPath } : {}),
          ...(language ? { language } : {}),
          bytes,
          fileName,
          mimeType: mimeOfFile(request.path),
          ...(request.fetchImpl ? { fetch: request.fetchImpl } : {}),
        })
      } else {
        const chunked = await transcribeInChunks({
          audioPath: request.path,
          maxChunkSeconds: MINIMAX_ASR_LIMITS.maxSeconds - 20,
          maxChunkBytes: MINIMAX_ASR_LIMITS.maxBytes,
          acceptsSampleRates: [16000],
          recognize: async (chunk) => {
            const piece = await transcribeMinimaxOverApi({
              baseUrl: ready.baseUrl,
              apiKey,
              model: ready.model,
              ...(ready.submitPath ? { submitPath: ready.submitPath } : {}),
              ...(language ? { language } : {}),
              bytes: chunk.bytes,
              fileName: `chunk-${chunk.index + 1}.wav`,
              mimeType: 'audio/wav',
              ...(request.fetchImpl ? { fetch: request.fetchImpl } : {}),
            })
            return { text: piece.text, utterances: piece.utterances }
          },
        })
        result = {
          text: chunked.text,
          utterances: chunked.utterances,
          ...(chunked.durationMs !== undefined ? { durationMs: chunked.durationMs } : {}),
          via: 'minimax-asr',
          silent: chunked.text.length === 0,
        }
      }
      // MiniMax's verbose_json always separates speakers. Labels are kept only when asked for
      // (flag or saved setting) and dropped here otherwise, so subtitles and plain transcripts
      // read the same as a provider without them.
      const wantSpeakers = request.speakers ?? (config.cloud.speakerLabels === true)
      if (!wantSpeakers) {
        result = {
          ...result,
          utterances: result.utterances.map((line) => ({
            startMs: line.startMs,
            endMs: line.endMs,
            text: line.text,
          })),
        }
      }
      drillDown({ channel: provider.name, model: ready.model, responseText: result.text, startedAt })
      return { ok: true, result, facts: { channel: provider.name, model: ready.model } }
    }

    // An OpenAI-compatible server takes the file in the request and owns its model list.
    if (ready.id === 'openai') {
      if (request.speakers === true) {
        return fail('OpenAI 兼容服务不区分说话人：去掉 --speakers on，或改用通义千问、MiniMax。')
      }
      const result = await transcribeOpenAiOverApi({
        baseUrl: ready.baseUrl,
        apiKey,
        model: ready.model,
        ...(ready.auth ? { auth: ready.auth } : {}),
        ...(ready.submitPath ? { submitPath: ready.submitPath } : {}),
        ...(cloudLanguage && cloudLanguage !== 'auto' ? { language: cloudLanguage } : {}),
        fileName: request.path.split(/[\\/]/).pop() ?? 'recording',
        bytes: new Uint8Array(readFileSync(request.path)),
        mimeType: mimeOfFile(request.path),
        ...(request.fetchImpl ? { fetch: request.fetchImpl } : {}),
      })
      drillDown({ channel: provider.name, model: ready.model, responseText: result.text, startedAt })
      return { ok: true, result, facts: { channel: provider.name, model: ready.model } }
    }

    // The provider list is closed; a wire this build does not know is a settings file from
    // another version, not a route to improvise.
    return fail(`不支持的云端识别服务：${provider.name}。`)
  } catch (error) {
    const message =
      error instanceof MediaFailure
        ? error.message
        : `云端识别失败：${error instanceof Error ? error.message : String(error)}`
    drillDown({ channel: provider.name, model: ready.model, error: message, startedAt })
    return fail(message)
  }
}
