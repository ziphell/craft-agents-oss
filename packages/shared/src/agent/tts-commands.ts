/**
 * `tts_tool` — one door for turning text into a speech file.
 *
 * The provider is the workspace's own (`tts.json` + its key), so this door never asks which vendor
 * to call. A missing key is named here, in the place the person can act on it, rather than being
 * papered over with a silent empty file.
 *
 * The output is an mp3 the conversation can put on a timeline's audio track (`timeline_tool apply
 * add_clip`) or hand to anything else. `synthesize` is the only command that writes; `voices`
 * and `help` are read-only.
 */

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readTtsConfig } from '../media/tts.ts'
import { MINIMAX_VOICES, TTS_VOICES, ttsProvider, type TtsConfig, type TtsVoice } from '../media/tts-config.ts'
import { runTtsSynthesis } from './tts-runner.ts'
import { resolveContentFolders, resolveFilePath, type ContentFolders } from './content-paths.ts'
import { tokenizeCommand, type BrowserCommandResult } from './command-cli.ts'
import type { TraceDrillDownEvent, TraceEgressEvent } from './trace-hook.ts'
import { TTS_INLINE_TAGS_HELP, TTS_MINIMAX_INLINE_TAGS_HELP } from './tts-inline-tags.ts'

export interface TtsCommandArgs {
  command: string | string[]
  workspaceRootPath?: string | undefined
  sessionId?: string | undefined
  sessionWorkingDirectory?: string | undefined
  projectId?: string | undefined
  getSessionInfo?: (() => { projectId?: string; workingDirectory?: string } | null) | undefined
  /** Injected by tests, so a run does not depend on the machine's keychain or network. */
  config?: TtsConfig
  apiKey?: string | null
  fetchImpl?: typeof fetch
  /** Mask PII before the script leaves for the provider; the callback is identity when off. */
  maskText?: (text: string) => Promise<string>
  /** Whether masking is on, so the answer can say the script was masked. */
  maskingEnabled?: boolean
  /** Report the cloud hand-off at the moment it happens. */
  onEgress?: (event: TraceEgressEvent) => void
  /** Report the synthesis call itself as a trace drill-down. */
  onDrillDown?: (event: TraceDrillDownEvent) => void
  /** The span that asked, when this is part of a larger operation. */
  traceParentId?: string
  /** The tool call this belongs to, so the trace nests under it. */
  traceParentToolUseId?: string
  toolName?: string
}

const say = (output: string, failed = false): BrowserCommandResult => ({
  output: failed ? `Error: ${output}` : output,
  appendReleaseHint: failed,
})

const valueOf = (tokens: string[], flag: string): string | undefined => {
  const index = tokens.indexOf(flag)
  const value = index >= 0 ? tokens[index + 1] : undefined
  return value && !value.startsWith('--') ? value : undefined
}

function rootsOf(args: TtsCommandArgs): { roots: ContentFolders } | { error: string } {
  const info = args.getSessionInfo?.()
  const resolved = resolveContentFolders({
    sessionId: args.sessionId,
    workspaceRootPath: args.workspaceRootPath,
    projectId: args.projectId ?? info?.projectId,
    workingDirectory: args.sessionWorkingDirectory ?? info?.workingDirectory,
    hostFolder:
      args.sessionWorkingDirectory ?? info?.workingDirectory ?? args.workspaceRootPath,
  })
  return resolved.ok ? { roots: resolved.roots } : { error: resolved.error }
}

const HELP = [
  "tts_tool — one script into one speech file, with the workspace's configured provider.",
  '',
  '  synthesize (--text-file <path> | --text "…" | <path>) [--out <path>] [--srt [<path>]]',
  '             [--voice <id>] [--speed 0.5-2] [--json]',
  '                                        write an mp3 (default under this conversation’s assets/);',
  '                                        prefer --text-file for long scripts, so the text is',
  '                                        read here once instead of repeated in every call;',
  '                                        --srt writes SubRip beside the audio (or at <path>) from',
  '                                        sentence or word timings; --json returns the path, duration,',
  '                                        cues and written SRT',
  '  voices [--search <text>] [--language <code>] [--limit <n>]',
  '                                        the voices this app offers; 30 per page by default,',
  '                                        narrowed by text or the voice’s own language',
  '  help [topic]                          this reference',
  '',
  'Only mp3 is produced. The person’s saved voice and speed are the defaults; a flag overrides one',
  'for this call. The provider detects the spoken language from the text. The answer names the',
  'path, length and voice that was used.',
].join('\n')

/** 火山 and MiniMax each read their own inline tag set; an OpenAI-compatible wire would speak brackets. */
const HELP_INLINE_TAGS: Record<'volcengine' | 'minimax', string> = {
  volcengine: [
    '',
    '火山 Seed TTS 3.0: the text may embed inline tags like [happy] or [laughs] for mood, pace,',
    'pitch, volume or an inserted sound; they are not read aloud. `help inline-tags` lists the 82',
    'tags and the rules for writing them.',
  ].join('\n'),
  minimax: [
    '',
    'MiniMax (speech-2.8 models): the text may embed parenthesised inline tags like (laughs) or (sighs)',
    'for an inserted sound; they are not read aloud. `help inline-tags` lists the 19 tags and the',
    'rules for writing them.',
  ].join('\n'),
}

const LANGUAGE_ALIASES: Record<string, readonly string[]> = {
  // Every Chinese-language voice, dialects included — the same scope `--language zh` has on a
  // catalogue whose hints read "中文 (普通话)" / "中文 (粤语)".
  zh: ['中文', '普通话', '粤语', '长沙话', '河南话', '四川话'],
  yue: ['粤语'],
  en: ['英文', '英语'],
  ja: ['日文', '日语'],
  ko: ['韩文', '韩语'],
  es: ['西班牙文', '西班牙语'],
  pt: ['葡萄牙文', '葡萄牙语'],
  fr: ['法文', '法语'],
  de: ['德文', '德语'],
  ru: ['俄文', '俄语'],
}

const DEFAULT_VOICE_LIMIT = 30

/** A page of a voice catalogue, narrowed by free text and/or a language code. */
function voicesPage(
  catalogue: readonly TtsVoice[],
  tokens: string[],
): { lines: string[]; matched: number; more: number } | { error: string } {
  const search = valueOf(tokens, '--search')?.trim()
  const language = valueOf(tokens, '--language')?.trim()
  const limitRaw = valueOf(tokens, '--limit')
  let limit = Math.min(DEFAULT_VOICE_LIMIT, catalogue.length)
  if (limitRaw !== undefined) {
    const value = Number(limitRaw)
    if (!Number.isFinite(value) || value < 1) return { error: '--limit must be a positive number.' }
    limit = Math.min(catalogue.length, Math.floor(value))
  }
  const matches = catalogue.filter((voice) => {
    const hay = `${voice.id} ${voice.name} ${voice.hint ?? ''}`.toLowerCase()
    if (search && !hay.includes(search.toLowerCase())) return false
    if (language) {
      const wanted = language.toLowerCase()
      const aliases = LANGUAGE_ALIASES[wanted] ?? [wanted]
      if (!aliases.some((alias) => hay.includes(alias))) return false
    }
    return true
  })
  const shown = matches.slice(0, limit)
  return {
    lines: shown.map(
      (voice) => `${voice.id} — ${voice.name}${voice.hint ? ` (${voice.hint})` : ''}`,
    ),
    matched: matches.length,
    more: matches.length - shown.length,
  }
}

export async function executeTtsToolCommand(args: TtsCommandArgs): Promise<BrowserCommandResult> {
  const tokens = Array.isArray(args.command) ? args.command : tokenizeCommand(args.command ?? '')
  const verb = tokens[0]?.toLowerCase()

  if (!verb || verb === 'help' || verb === '--help' || verb === '-h') {
    const config = args.config ?? readTtsConfig().config
    if (tokens[1]?.toLowerCase() === 'inline-tags') {
      if (config.provider === 'volcengine') return say(TTS_INLINE_TAGS_HELP)
      if (config.provider === 'minimax') return say(TTS_MINIMAX_INLINE_TAGS_HELP)
      return say(
        'The configured OpenAI-compatible provider has no inline tags: brackets in the script would be read aloud.',
      )
    }
    return say(
      config.provider === 'volcengine' || config.provider === 'minimax'
        ? `${HELP}${HELP_INLINE_TAGS[config.provider]}`
        : HELP,
    )
  }
  if (verb === 'voices') {
    const config = args.config ?? readTtsConfig().config
    if (config.provider === 'openai') {
      return say(
        'An OpenAI-compatible server names its own voices: pass one with --voice (e.g. alloy). ' +
          `Configured default: ${config.voiceId}.`,
      )
    }
    const narrower = 'Narrow with --search <text> or --language <code>, or raise --limit <n>.'
    if (config.provider === 'minimax') {
      const page = voicesPage(MINIMAX_VOICES, tokens)
      if ('error' in page) return say(page.error, true)
      if (page.matched === 0) return say('No MiniMax voice matches that search.')
      return say(
        `MiniMax 系统音色 — ${page.matched} of ${MINIMAX_VOICES.length} (pass one with --voice):\n` +
          page.lines.join('\n') +
          (page.more > 0 ? `\n… ${page.more} more. ${narrower}` : ''),
      )
    }
    const page = voicesPage(TTS_VOICES, tokens)
    if ('error' in page) return say(page.error, true)
    if (page.matched === 0) return say('No voice matches that search.')
    return say(
      `火山 Seed TTS 3.0 音色 — ${page.matched} of ${TTS_VOICES.length} (pass one with --voice):\n` +
        page.lines.join('\n') +
        (page.more > 0 ? `\n… ${page.more} more. ${narrower}` : ''),
    )
  }
  if (verb !== 'synthesize') {
    return say(`Unknown command "${tokens[0]}". Commands: synthesize, voices, help.`, true)
  }

  const resolvedRoots = rootsOf(args)
  if ('error' in resolvedRoots) return say(resolvedRoots.error, true)
  const roots = resolvedRoots.roots

  const textFile = valueOf(tokens, '--text-file') ?? valueOf(tokens, '--file')
  let text = valueOf(tokens, '--text') ?? ''
  if (textFile) {
    const resolved = resolveFilePath(textFile, roots)
    if (!resolved.ok) return say(resolved.error, true)
    if (!existsSync(resolved.path)) return say(`No file at ${resolved.path}.`, true)
    text = readFileSync(resolved.path, 'utf8')
  }
  // A positional is the script, unless it names an existing text file — the long-script path.
  const positional = tokens[1] && !tokens[1].startsWith('--') ? tokens[1] : undefined
  if (!text && positional) {
    const asFile = resolveFilePath(positional, roots)
    if (asFile.ok && existsSync(asFile.path) && /\.(txt|md|srt|text)$/i.test(asFile.path)) {
      text = readFileSync(asFile.path, 'utf8')
    } else {
      text = positional
    }
  }
  if (!text.trim()) {
    return say('synthesize needs --text-file <path>, --text "…", or the text itself.', true)
  }

  const outRaw = valueOf(tokens, '--out')
  let outPath: string
  if (outRaw) {
    const resolved = resolveFilePath(outRaw, roots)
    if (!resolved.ok) return say(resolved.error, true)
    outPath = resolved.path
    if (!outPath.toLowerCase().endsWith('.mp3')) {
      return say('tts writes .mp3 — name the output .mp3.', true)
    }
  } else {
    outPath = join(roots.sessionDir, 'assets', `tts-${Date.now().toString(36)}.mp3`)
  }

  const wantsSrt = tokens.includes('--srt')
  const srtRaw = wantsSrt ? valueOf(tokens, '--srt') : undefined
  let srtPath: string | null = null
  if (wantsSrt) {
    if (srtRaw) {
      const resolved = resolveFilePath(srtRaw, roots)
      if (!resolved.ok) return say(resolved.error, true)
      srtPath = resolved.path
      if (!srtPath.toLowerCase().endsWith('.srt')) {
        return say('--srt writes SubRip — name the file .srt.', true)
      }
    } else {
      srtPath = outPath.replace(/\.mp3$/i, '.srt')
    }
  }

  const voiceId = valueOf(tokens, '--voice')
  const speedRaw = valueOf(tokens, '--speed')
  const speed = speedRaw === undefined ? undefined : Number(speedRaw)
  if (speed !== undefined && (!Number.isFinite(speed) || speed < 0.5 || speed > 2)) {
    return say('--speed must be between 0.5 and 2.0.', true)
  }
  const effectiveConfig = args.config ?? readTtsConfig().config
  const toolName = args.toolName ?? 'tts_tool'
  const providerName = ttsProvider(effectiveConfig.provider)?.name ?? '火山 Seed TTS'
  const startedAt = Date.now()
  let spoken = text
  const result = await runTtsSynthesis({
    text,
    outPath,
    ...(srtPath ? { srtPath, wantTimestamps: true } : {}),
    ...(args.config ? { config: args.config } : {}),
    ...(args.apiKey !== undefined ? { apiKey: args.apiKey } : {}),
    ...(args.fetchImpl ? { fetchImpl: args.fetchImpl } : {}),
    ...(voiceId ? { voiceId } : {}),
    ...(speed !== undefined ? { speed } : {}),
    ...(args.maskingEnabled ? { maskingEnabled: true } : {}),
    ...(args.maskText ? { maskText: args.maskText } : {}),
    // The script is about to leave for the provider; report the hand-off with the masked size,
    // never the text itself (a masked script can still carry sensitive context).
    onReady: (maskedText) => {
      spoken = maskedText
      args.onEgress?.({
        toolName,
        target: 'web',
        input: {
          command: 'synthesize',
          provider: providerName,
          model: effectiveConfig.model,
          ...(voiceId ? { voice: voiceId } : {}),
          chars: maskedText.length,
          ...(args.maskingEnabled ? { masked: true } : {}),
        },
      })
    },
  })

  const parent = {
    ...(args.traceParentId ? { parentRequestId: args.traceParentId } : {}),
    ...(args.traceParentToolUseId ? { parentToolUseId: args.traceParentToolUseId } : {}),
  }
  const report = (fields: { responseText?: string; error?: string }) => {
    args.onDrillDown?.({
      origin: 'tts',
      toolName,
      model: effectiveConfig.model,
      prompt: `synthesize ${spoken.length} chars (${voiceId ?? effectiveConfig.voiceId})`,
      ...fields,
      ms: Date.now() - startedAt,
      ...parent,
    })
  }

  if (!result.ok) {
    const message = result.message ?? '语音合成失败。'
    report({ error: message })
    return say(message, true)
  }

  const writtenPath = result.audioPath ?? outPath
  const duration = result.duration ?? 0
  const cues = result.cues ?? []
  let srtNote = ''
  if (srtPath) {
    if (result.srtWritten) srtNote = ` SRT: ${result.srtPath ?? srtPath}.`
    else if (result.srtError) srtNote = ` SRT not written: ${result.srtError}.`
    else srtNote = ' SRT not written: the provider returned no timing data.'
  }

  report({
    responseText:
      `wrote ${writtenPath} (${duration > 0 ? `${duration.toFixed(2)}s` : 'length unknown'})` + srtNote,
  })
  const voice = result.voice ?? voiceId ?? 'the configured voice'
  if (tokens.includes('--json')) {
    return say(
      JSON.stringify(
        {
          audio: writtenPath,
          format: result.format ?? 'mp3',
          ...(duration > 0 ? { duration } : {}),
          voice,
          ...(result.provider ? { provider: result.provider } : {}),
          ...(cues.length > 0
            ? { cues: cues.map((cue) => ({ start: cue.start, end: cue.end, text: cue.text })) }
            : {}),
          ...(result.srtWritten ? { srt: result.srtPath ?? srtPath } : {}),
        },
        null,
        2,
      ),
    )
  }
  return say(
    `Wrote ${writtenPath} — ${spoken.trim().length} chars` +
      (duration > 0 ? `, ${duration.toFixed(2)}s` : ', length unknown') +
      `, voice ${voice} (${providerName}).` +
      srtNote +
      (args.maskingEnabled ? ' PII masked before synthesis.' : ''),
  )
}
