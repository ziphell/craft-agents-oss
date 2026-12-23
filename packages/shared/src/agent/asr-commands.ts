/**
 * `asr_tool` — one door for reading a recording into words.
 *
 * The person chooses where recognition happens (`Settings › Speech`): on this machine through the
 * bundled `asr-tool`, or through a cloud provider with its own key. This door follows that choice
 * and never picks the other side on its own — uploading a recording is a decision, not a fallback.
 * When the chosen side cannot run, the answer names the side and the reason.
 *
 * Speaking text into a file is not here: synthesis costs an account, so it lives behind
 * `tts_tool synthesize` (the account speech door).
 */

import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { srtOf, type AsrConfig, type AsrResult } from '../media/index.ts'
import type { BrowserPaneFns } from './browser-pane.ts'
import {
  resolveContentFolders,
  resolveFilePath,
  type ContentFolders,
} from './content-paths.ts'
import { tokenizeCommand, normalizeCommandArg, type BrowserCommandResult } from './command-cli.ts'
import { transcribeRecording, type TranscribeFacts, type TranscribeOutcome } from './asr-engine.ts'
import type { TraceDrillDownEvent, TraceEgressEvent } from './trace-hook.ts'

/**
 * Containers whose soundtrack has to be separated before recognition.
 *
 * Anything else is handed to the engine as it is: a WAV/MP3/Ogg is already audio, and a format
 * this list does not know may still be readable by the local engine or ffmpeg.
 */
const VIDEO_EXTENSIONS = new Set(['mp4', 'm4v', 'mov', 'webm', 'mkv', 'avi', 'ts', 'mts', 'm2ts', '3gp'])

function isVideoPath(path: string): boolean {
  const extension = path.split('.').pop()?.toLowerCase() ?? ''
  return VIDEO_EXTENSIONS.has(extension)
}

const say = (output: string, failed = false): BrowserCommandResult => ({
  output: failed ? `Error: ${output}` : output,
  appendReleaseHint: failed,
})

const valueOf = (tokens: string[], flag: string): string | undefined => {
  const index = tokens.indexOf(flag)
  return index >= 0 ? tokens[index + 1] : undefined
}

const positionalAfter = (tokens: string[], command: string): string[] => {
  const index = tokens.indexOf(command)
  const rest = index >= 0 ? tokens.slice(index + 1) : tokens
  const values: string[] = []
  for (let cursor = 0; cursor < rest.length; cursor += 1) {
    const token = rest[cursor]!
    if (token.startsWith('--')) {
      cursor += 1
      continue
    }
    values.push(token)
  }
  return values
}

export function asrHelp(): string {
  return `Read an audio or video file into words.

\`transcribe <file> [--out <path>] [--format text|srt|json] [--language <code>] [--speakers on|off]\`

\`transcribe\` prints the words; \`--out\` writes them (.txt, .md, .srt or .json — the name decides,
and \`--format\` overrides it). Without \`--out\` the reply is text by default, or SRT/JSON when
\`--format\` asks for it.

wav and mp3 are read everywhere; other containers only where the receiving side can decode them
(the local engine uses ffmpeg on PATH; an OpenAI-compatible server depends on that server). A
video is read too: its soundtrack is separated here first, by the same Chromium decoder
\`video_tool extract-audio\` uses, and the temp WAV is what gets recognized. On a host without that
decoder, take the sound out first with \`video_tool extract-audio <file> --out words.wav\`.

\`--language\` is a hint for the local engine and for cloud recognition: \`auto\` or a code. The
local model knows zh, en, ja, ko, yue; Qwen cloud takes its own codes (zh, en, ja, ko, vi, th, id,
ms, tl, hi, ar, fr, de, es, pt, ru, it, nl, tr, … — the full list is in Settings); MiniMax cloud
also takes th, vi, id, ms, fil, fr, de, es, it, pt, pl, ru, uk, ar, tr.

\`--speakers on|off\` controls speaker labels (\`S1\`, \`S2\`… on each utterance in \`--format json\`
or \`--out transcript.json\`; text and SRT carry no labels). Off by default — subtitles need none;
turn it on when who-said-what matters. Omitted follows the saved setting; Qwen ignores \`--language\`
while on, MiniMax keeps the S1/S2 it always computes. On-device recognition and an OpenAI-compatible
server cannot separate speakers — \`--speakers on\` is refused there. Long recordings are cut on
silence and reassembled around the provider's limit (Qwen 5 min, MiniMax 500 s).`
}

function rootsOf(args: {
  workspaceRootPath?: string
  sessionId?: string
  sessionWorkingDirectory?: string
  projectId?: string
  getSessionInfo?: () => { projectId?: string; workingDirectory?: string } | null
}): { roots: ContentFolders } | { error: string } {
  const info = args.getSessionInfo?.()
  const resolved = resolveContentFolders({
    sessionId: args.sessionId,
    workspaceRootPath: args.workspaceRootPath,
    projectId: args.projectId ?? info?.projectId,
    workingDirectory: args.sessionWorkingDirectory ?? info?.workingDirectory,
    // A host running this outside a conversation names the folder it uses instead.
    hostFolder: args.sessionWorkingDirectory ?? info?.workingDirectory ?? args.workspaceRootPath,
  })
  return resolved.ok ? { roots: resolved.roots } : { error: resolved.error }
}

/** What `--out` asks for: its extension, unless `--format` says otherwise. */
function transcriptFormat(outPath: string, format?: string): 'text' | 'srt' | 'json' {
  const named = format?.trim().toLowerCase()
  if (named === 'srt' || named === 'json' || named === 'text') return named
  const extension = outPath.split('.').pop()?.toLowerCase()
  if (extension === 'srt') return 'srt'
  if (extension === 'json') return 'json'
  return 'text'
}

/**
 * The one JSON envelope both routes answer with.
 *
 * Local and cloud sentences are the same fact — a span and its words — so they are the same shape
 * and the same unit (milliseconds). A caller never needs to ask which side produced it.
 */
function transcriptJson(result: AsrResult, facts: TranscribeFacts): string {
  return JSON.stringify(
    {
      ok: true,
      text: result.text,
      utterances: result.utterances,
      ...(result.durationMs !== undefined ? { durationMs: result.durationMs } : {}),
      ...(facts.model ? { model: facts.model } : {}),
      channel: facts.channel,
      via: result.via,
    },
    null,
    2,
  )
}

/** The transcript as the caller asked for it: plain words, cues, or the provider's own answer. */
function writeTranscript(
  path: string,
  result: AsrResult,
  format: 'text' | 'srt' | 'json',
  facts: TranscribeFacts,
): string {
  mkdirSync(dirname(path), { recursive: true })
  const body =
    format === 'srt'
      ? srtOf(result)
      : format === 'json'
        ? transcriptJson(result, facts)
        : result.text
  writeFileSync(path, `${body}\n`)
  return `Wrote ${path} — ${result.text.length} characters, ${format} · ${facts.channel}.`
}

export interface AsrCommandArgs {
  command: string | string[]
  workspaceRootPath?: string | undefined
  sessionId?: string | undefined
  sessionWorkingDirectory?: string | undefined
  projectId?: string | undefined
  getSessionInfo?: (() => { projectId?: string; workingDirectory?: string } | null) | undefined
  fetchImpl?: typeof fetch
  /** Injected by a test, so a run does not depend on the machine's `asr.json`. */
  config?: AsrConfig
  /** Injected by a test: the key for the chosen provider. `null` means "there is none". */
  cloudKey?: string | null
  /**
   * The decoder this host has, for separating a video's soundtrack. The same capability
   * `video_tool extract-audio` uses; absent means an audio file is read as it is and a video is
   * refused with a sentence naming that door.
   */
  fns?: Pick<BrowserPaneFns, 'extractAudio'>
  /**
   * Whether this session's masking switch is on. Cloud recognition is another egress, so a
   * masked session must not send the recording to it; local recognition still runs.
   */
  maskingEnabled?: boolean
  /**
   * Whether raw audio is kept off cloud routes. Missing means on; `false` lets a masked session
   * explicitly send the recording to cloud recognition (the transcript is still masked).
   */
  audioFiltering?: boolean
  /** Report the cloud hand-off at the moment it happens; local recognition never calls it. */
  onEgress?: (event: TraceEgressEvent) => void
  /** Report the recognition call — local or cloud — as a trace drill-down. */
  onDrillDown?: (event: TraceDrillDownEvent) => void
  /** The span that asked for this transcription, when it is part of a larger operation. */
  traceParentId?: string
  /** The tool call this transcription belongs to, when the tool itself is the parent. */
  traceParentToolUseId?: string
}

export async function executeAsrToolCommand(args: AsrCommandArgs): Promise<BrowserCommandResult> {
  const commandArg = normalizeCommandArg(args.command)
  const tokens = Array.isArray(commandArg) ? commandArg : tokenizeCommand(commandArg)
  const command = tokens[0]?.toLowerCase()
  if (!command || command === 'help' || command === '--help' || command === '-h') {
    return say(asrHelp())
  }

  const resolvedRoots = rootsOf(args)
  if ('error' in resolvedRoots) return say(resolvedRoots.error, true)
  const roots = resolvedRoots.roots

  if (command === 'transcribe') {
    const inputRaw = positionalAfter(tokens, 'transcribe')[0]
    if (!inputRaw) return say('transcribe needs a recording: transcribe <file> [--out <path>].', true)
    const input = resolveFilePath(inputRaw, roots)
    if (!input.ok) return say(input.error, true)
    if (!existsSync(input.path)) return say(`No file at ${input.path}.`, true)

    const outRaw = valueOf(tokens, '--out')
    const out = outRaw ? resolveFilePath(outRaw, roots) : null
    if (out && !out.ok) return say(out.error, true)
    // What a transcript can be written as. The name is the contract, not a suggestion: a file this
    // door cannot format is refused rather than filled with words under a name that promises
    // something else.
    if (out?.ok) {
      const extension = out.path.split('.').pop()?.toLowerCase()
      if (extension !== 'txt' && extension !== 'md' && extension !== 'srt' && extension !== 'json') {
        return say('--out must name a .txt, .md, .srt or .json file.', true)
      }
    }
    const format = valueOf(tokens, '--format')
    const namedFormat = format?.trim().toLowerCase()
    if (namedFormat && namedFormat !== 'text' && namedFormat !== 'srt' && namedFormat !== 'json') {
      return say('--format must be text, srt or json.', true)
    }
    // The flag wins; the engine falls back to the cloud language saved in Settings.
    const language = valueOf(tokens, '--language')
    const speakersAt = tokens.indexOf('--speakers')
    let speakers: boolean | undefined
    if (speakersAt >= 0) {
      const speakersRaw = tokens[speakersAt + 1]?.trim().toLowerCase()
      if (speakersRaw === 'on' || speakersRaw === 'true') speakers = true
      else if (speakersRaw === 'off' || speakersRaw === 'false') speakers = false
      else return say('--speakers must be on or off.', true)
    }

    // A video is not something a recogniser reads. Separate its soundtrack here, with the same
    // Chromium decoder `video_tool extract-audio` uses, and recognize the temp WAV instead.
    let audioPath = input.path
    let temporary: string | null = null
    if (isVideoPath(input.path)) {
      if (!args.fns) {
        return say(
          '这个文件是视频，但这台机器没有视频解码器：先用 `video_tool extract-audio <file> --out words.wav` ' +
            '取出音轨，再转写 words.wav。',
          true,
        )
      }
      temporary = join(tmpdir(), `craft-asr-${process.pid}-${Date.now()}.wav`)
      try {
        await args.fns.extractAudio({ path: input.path, out: temporary })
        audioPath = temporary
      } catch (error) {
        try {
          unlinkSync(temporary)
        } catch {
          // Nothing was written; the sentence below is the answer.
        }
        return say(
          `取不出这段视频的音轨：${error instanceof Error ? error.message : String(error)}。` +
            '先用 `video_tool extract-audio <file> --out words.wav` 取出音轨再试。',
          true,
        )
      }
    }

    let outcome: TranscribeOutcome
    try {
      outcome = await transcribeRecording({
        path: audioPath,
        ...(temporary ? { sourcePath: input.path } : {}),
        ...(args.config ? { config: args.config } : {}),
        ...(args.cloudKey !== undefined ? { cloudKey: args.cloudKey } : {}),
        ...(language ? { language } : {}),
        ...(speakers !== undefined ? { speakers } : {}),
        ...(args.maskingEnabled ? { maskingEnabled: true } : {}),
        ...(args.audioFiltering === false ? { audioFiltering: false } : {}),
        ...(args.fetchImpl ? { fetchImpl: args.fetchImpl } : {}),
        cwd: roots.sessionDir,
        toolName: 'asr_tool',
        ...(args.onEgress ? { onEgress: args.onEgress } : {}),
        ...(args.onDrillDown ? { onDrillDown: args.onDrillDown } : {}),
        ...(args.traceParentId ? { traceParentId: args.traceParentId } : {}),
        ...(args.traceParentToolUseId ? { traceParentToolUseId: args.traceParentToolUseId } : {}),
      })
    } finally {
      if (temporary) {
        try {
          unlinkSync(temporary)
        } catch {
          // A leftover temp file is not a failed transcript.
        }
      }
    }
    if (!outcome.ok) return say(outcome.message, true)

    const answer = (result: AsrResult, facts: TranscribeFacts) => {
      if (out && out.ok) {
        return say(writeTranscript(out.path, result, transcriptFormat(out.path, format), facts))
      }
      if (result.silent) return say('No speech was detected in that recording.')
      // Without a file the reply is still the caller's choice: text by default, JSON or SRT on
      // request. Subtitles are text, so they need no file to be returned.
      const wanted = transcriptFormat('', format)
      if (wanted === 'srt') return say(srtOf(result))
      if (wanted === 'json') return say(transcriptJson(result, facts))
      return say(result.text)
    }
    return answer(outcome.result, outcome.facts)
  }

  return say(`Unknown command "${tokens[0]}". Commands: transcribe. \`help\` prints every flag.`, true)
}
