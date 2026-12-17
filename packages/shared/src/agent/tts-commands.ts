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

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { readTtsConfig, synthesizeSpeech } from '../media/tts.ts'
import { TTS_VOICES, ttsProvider, type TtsConfig } from '../media/tts-config.ts'
import { probeTimelineSources } from '../timeline/probe-node.ts'
import { formatSrt } from '../timeline/srt.ts'
import { resolveContentFolders, resolveFilePath, type ContentFolders } from './content-paths.ts'
import { tokenizeCommand, type BrowserCommandResult } from './command-cli.ts'
import type { TraceDrillDownEvent, TraceEgressEvent } from './trace-hook.ts'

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
  '  synthesize (--text-file <path> | --text "…" | <path>) [--out <path>] [--srt <path>]',
  '             [--voice <id>] [--language auto|zh|en|…] [--speed 0.5-2]',
  '             [--instructions "温柔自然,…"]',
  '                                        write an mp3 (default under this conversation’s assets/);',
  '                                        prefer --text-file for long scripts, so the text is',
  '                                        read here once instead of repeated in every call',
  '  voices                                the voices this app offers',
  '  help                                  this reference',
  '',
  'Only mp3 is produced. The person’s saved voice, speed and language are the defaults; a flag',
  'overrides one for this call. The answer names the path, length and voice that was used.',
].join('\n')

export async function executeTtsToolCommand(args: TtsCommandArgs): Promise<BrowserCommandResult> {
  const tokens = Array.isArray(args.command) ? args.command : tokenizeCommand(args.command ?? '')
  const verb = tokens[0]?.toLowerCase()

  if (!verb || verb === 'help' || verb === '--help' || verb === '-h') {
    return say(HELP)
  }
  if (verb === 'voices') {
    const config = args.config ?? readTtsConfig().config
    if (config.provider === 'bailian') {
      return say(
        'Bailian voices are model-specific: pass a voice id from the console. 3.0 voices use the ' +
          `_v3.6 suffix, 3.1 voices _v3.1 (configured default: ${config.voiceId}).`,
      )
    }
    if (config.provider === 'openai') {
      return say(
        'An OpenAI-compatible server names its own voices: pass one with --voice (e.g. alloy). ' +
          `Configured default: ${config.voiceId}.`,
      )
    }
    return say(
      TTS_VOICES.map((voice) => `${voice.id} — ${voice.name}${voice.hint ? ` (${voice.hint})` : ''}`).join(
        '\n',
      ),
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

  // PII: a cloud voice provider is another egress. Masking happens before anything leaves, and a
  // masking failure is a refusal — never a silent send of the raw script. A session with masking
  // on but no masking capability refuses too: fail closed, not open.
  if (args.maskingEnabled === true && !args.maskText) {
    return say('会话开启了 PII 掩码，但这个宿主没有提供掩码能力：未发送。', true)
  }
  let spoken = text
  if (args.maskText) {
    try {
      spoken = await args.maskText(text)
    } catch (error) {
      return say(
        `PII 掩码失败，未发送：${error instanceof Error ? error.message : String(error)}`,
        true,
      )
    }
  }
  if (!spoken.trim()) return say('PII masking left no text to speak.', true)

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

  const srtRaw = valueOf(tokens, '--srt')
  let srtPath: string | null = null
  if (srtRaw) {
    const resolved = resolveFilePath(srtRaw, roots)
    if (!resolved.ok) return say(resolved.error, true)
    srtPath = resolved.path
    if (!srtPath.toLowerCase().endsWith('.srt')) {
      return say('--srt writes SubRip — name the file .srt.', true)
    }
  }

  const voiceId = valueOf(tokens, '--voice')
  const language = valueOf(tokens, '--language')
  const model = valueOf(tokens, '--model')
  const speedRaw = valueOf(tokens, '--speed')
  const speed = speedRaw === undefined ? undefined : Number(speedRaw)
  if (speed !== undefined && (!Number.isFinite(speed) || speed < 0.5 || speed > 2)) {
    return say('--speed must be between 0.5 and 2.0.', true)
  }
  const instructions = (valueOf(tokens, '--instructions') ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)

  const toolName = args.toolName ?? 'tts_tool'
  const providerName = ttsProvider(args.config?.provider ?? 'volcengine')?.name ?? '火山 Seed TTS'
  // The script is about to leave for the provider; report the hand-off with the masked size, never
  // the text itself (a masked script can still carry sensitive context).
  args.onEgress?.({
    toolName,
    target: 'web',
    input: {
      command: 'synthesize',
      provider: providerName,
      ...(model ? { model } : {}),
      ...(voiceId ? { voice: voiceId } : {}),
      chars: spoken.length,
      ...(args.maskingEnabled ? { masked: true } : {}),
    },
  })

  const startedAt = Date.now()
  const result = await synthesizeSpeech({
    text: spoken,
    // Bailian only returns sentence clocks on its streaming route; `--srt` switches it there.
    ...(srtPath ? { wantTimestamps: true } : {}),
    ...(args.config ? { config: args.config } : {}),
    ...(args.apiKey !== undefined ? { apiKey: args.apiKey } : {}),
    ...(args.fetchImpl ? { fetchImpl: args.fetchImpl } : {}),
    ...(voiceId ? { voiceId } : {}),
    ...(model ? { model } : {}),
    ...(language ? { language } : {}),
    ...(speed !== undefined ? { speed } : {}),
    ...(instructions.length > 0 ? { instructions } : {}),
  })

  const parent = {
    ...(args.traceParentId ? { parentRequestId: args.traceParentId } : {}),
    ...(args.traceParentToolUseId ? { parentToolUseId: args.traceParentToolUseId } : {}),
  }
  const report = (fields: { responseText?: string; error?: string }) => {
    args.onDrillDown?.({
      origin: 'tts',
      toolName,
      model: model ?? args.config?.model ?? 'doubao-seed-tts-3.0',
      prompt: `synthesize ${spoken.length} chars (${voiceId ?? args.config?.voiceId ?? 'configured voice'})`,
      ...fields,
      ms: Date.now() - startedAt,
      ...parent,
    })
  }

  if (!result.ok || !result.audio) {
    const message = result.message ?? '语音合成失败。'
    report({ error: message })
    return say(message, true)
  }

  try {
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, result.audio)
  } catch (error) {
    const message = `Could not write ${outPath}: ${error instanceof Error ? error.message : String(error)}`
    report({ error: message })
    return say(message, true)
  }

  let duration = result.duration ?? 0
  if (!(duration > 0)) {
    try {
      const [info] = await probeTimelineSources([outPath])
      duration = info?.duration ?? 0
    } catch {
      // The answer says the length is unknown; the file is still the artifact.
    }
  }
  let srtNote = ''
  if (srtPath) {
    if (result.sentences && result.sentences.length > 0) {
      try {
        mkdirSync(dirname(srtPath), { recursive: true })
        writeFileSync(srtPath, `${formatSrt(result.sentences)}\n`)
        srtNote = ` SRT: ${srtPath}.`
      } catch (error) {
        srtNote = ` SRT not written: ${error instanceof Error ? error.message : String(error)}.`
      }
    } else {
      srtNote = ' SRT not written: the provider returned no sentence timings.'
    }
  }

  report({
    responseText:
      `wrote ${outPath} (${duration > 0 ? `${duration.toFixed(2)}s` : 'length unknown'})` + srtNote,
  })
  const voice = result.facts?.voiceId ?? voiceId ?? 'the configured voice'
  return say(
    `Wrote ${outPath} — ${spoken.trim().length} chars` +
      (duration > 0 ? `, ${duration.toFixed(2)}s` : ', length unknown') +
      `, voice ${voice} (${providerName}).` +
      srtNote +
      (args.maskingEnabled ? ' PII masked before synthesis.' : ''),
  )
}
