/**
 * `audio_tool` — one door for Seed-Audio 1.5 on 火山方舟 (Ark).
 *
 * The model generates a whole audio clip from a prompt: dialogue, performance, music, sound
 * effects and ambience together. That is why it is its own tool beside `tts_tool` — the input is a
 * prompt, not a script; the voice is described in the prompt or pinned by a preset voice id; and
 * the result is one audio file plus optional subtitles. The tool surface only takes local files;
 * how they reach the provider (base64) stays inside.
 *
 * Commands: `generate` (text-to-audio and audio/image references) and `separate` (audio separation).
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { readAudioConfig, generateSeedAudio, separateSeedAudio } from '../media/audio.ts'
import {
  SEED_AUDIO_FORMATS,
  SEED_AUDIO_MODEL,
  SEED_AUDIO_PROVIDER,
  SEED_AUDIO_SAMPLE_RATES,
  type AudioConfig,
  type SeedAudioFormat,
} from '../media/audio-config.ts'
import { SEED_AUDIO_VOICES } from '../media/seed-audio-voices.ts'
import { probeTimelineSources } from '../timeline/probe-node.ts'
import { resolveContentFolders, resolveFilePath, type ContentFolders } from './content-paths.ts'
import { tokenizeCommand, type BrowserCommandResult } from './command-cli.ts'
import type { TraceDrillDownEvent, TraceEgressEvent } from './trace-hook.ts'

export interface AudioCommandArgs {
  command: string | string[]
  workspaceRootPath?: string | undefined
  sessionId?: string | undefined
  sessionWorkingDirectory?: string | undefined
  projectId?: string | undefined
  getSessionInfo?: (() => { projectId?: string; workingDirectory?: string } | null) | undefined
  /** Injected by tests, so a run does not depend on the machine's settings or network. */
  config?: AudioConfig
  apiKey?: string | null
  fetchImpl?: typeof fetch
  maskText?: (text: string) => Promise<string>
  maskingEnabled?: boolean
  onEgress?: (event: TraceEgressEvent) => void
  onDrillDown?: (event: TraceDrillDownEvent) => void
  traceParentId?: string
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

/** Every non-flag value after all occurrences of a repeatable flag. */
const valuesOf = (tokens: string[], flag: string): string[] => {
  const values: string[] = []
  for (let index = 0; index < tokens.length; index += 1) {
    if (tokens[index] !== flag) continue
    const next = tokens[index + 1]
    if (next && !next.startsWith('--')) {
      values.push(next)
      index += 1
    }
  }
  return values
}

function rootsOf(args: AudioCommandArgs): { roots: ContentFolders } | { error: string } {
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
  'audio_tool — one prompt into one audio clip with Doubao Seed-Audio 1.5 on Volcano Engine Ark.',
  '',
  '  generate (--prompt-file <path> | --prompt "…" | <path>)',
  '           [--out <path>] [--format mp3|wav] [--sample-rate 44100]',
  '           [--voice <voice_id>]',
  '           [--ref-audio <file>]... [--ref-image <file>]',
  '           [--speed 0.5-2] [--loudness 0.5-2] [--pitch -12..12]',
  '           [--srt [<path>]] [--json]',
  '                                        write one audio file (default assets/audio-<id>.<ext>);',
  '                                        the prompt names the lines, speaker, mood and any music/',
  '                                        sound effects — the model never invents dialogue',
  '  separate --audio <file> (--prompt-file <path> | --prompt "…")',
  '           [--out-dir <dir>] [--format mp3|wav] [--sample-rate 44100] [--json]',
  '                                        split one recording into up to 6 tracks (speaker / sfx /',
  '                                        bgm / composite); the prompt says how to split or group',
  '  voices [--search <text>] [--limit <n>]',
  '                                        preset voice ids for --voice; a voice described in the',
  '                                        prompt needs no id',
  '  help [prompt|separate]                 this reference; `help prompt` — generation prompt',
  '                                        rules; `help separate` — audio separation prompt rules',
  '',
  'Single clip ≤ 6 min; prompt ≤ 10000 characters; mp3 or wav.',
  'A fixed speaker or reference audio takes the reference-audio task; a reference image cannot be',
  'mixed with audio. The Ark API key is set in Settings → Speech.',
].join('\n')

const PROMPT_HELP = [
  'Seed-Audio 1.5 — writing the prompt',
  '',
  'The prompt is the script and the stage direction in one text. The model does not invent lines:',
  'write every line you want spoken, in quotes or after 说道：. For music or ambience alone no lines',
  'are needed.',
  '',
  '- Keep every spoken line verbatim (words, names, numbers, order, repeats); only lightly adjust',
  '  performance punctuation. Never add spoken filler for a sigh/laugh — put it outside the quotes.',
  '- Do not infer unstated traits from a name or line; with reference audio write @音频N and keep',
  '  its number/role, never renumber.',
  '- Language and speaker: state the language and the speaker — gender, age, timbre, delivery. E.g.',
  '  旁白（约40岁的女性，温润自然的女中音，普通话，吐字清晰）说道：“出发那天，我只带走了一只箱子。”',
  '- Mood and pace: say how each part is delivered — 语速慢、平缓、柔和, 音量增大, 笑声 / 叹息 etc.',
  '- Music and sound effects: describe style, mood, when each enters and leaves — 开头响起钢琴和弦乐，',
  '  句首伴随一声水滴声，结尾响起风铃. Dry narration stays dry; pure music stays instrumental.',
  '- Timing: put [开始秒:结束秒] before a line only when the user gave those times or asked to design',
  '  a timeline; a total duration alone does not authorize splitting into segments (max 6 min).',
  '- Multiple speakers: each audio reference in content order is @音频N — `--voice` (if given)',
  '  is @音频1, then `--ref-audio` files in flag order as @音频2, @音频3 …; bind speakers to their',
  '  @音频N explicitly.',
  '- Reference image (TI2A): `--ref-image <file>` matches the pictured person\'s voice; prompt still',
  '  names the speaker and writes lines/delivery; cannot be combined with audio or a voice.',
  '- Keep the prompt under 10000 characters; plain descriptive language, not SSML. Do not invent',
  '  materials, counts or BPM the user did not give.',
  '- Pick the lightest granularity that works: simple description → sound script → [start:end]',
  '  timeline. Examples for T2A, reference audio, preset voice, 3-speaker timeline with BGM and',
  '  single-voice pause/emotion control are in the full guide.',
  '',
  'Full guide: ~/.craft-agent/docs/seed-audio-1-5.md.',
  'Audio separation is separate: `help separate`, guide ~/.craft-agent/docs/seed-audio-1-5-separate.md.',
].join('\n')

const SEPARATE_HELP = [
  'Seed-Audio 1.5 — writing an audio separation prompt',
  '',
  '`separate` extracts tracks from one existing recording (up to 6). The prompt says which tracks',
  'to return; track types are speaker / sfx / bgm / composite.',
  '',
  '- One target per track, positive first: `从原音频分出音轨：①…；②…`. Keep conditional tracks',
  '  ("如有 BGM 另给一轨，没有则不用"); do not split or merge differently from what was asked.',
  '  If the user only names sounds to remove, ask what each track should keep.',
  '- Use audible features only: gender/age/pitch/timbre/accent or quoted lines for speakers;',
  '  material + action + texture for sfx. Never clothing, colour or screen position.',
  '- Quotes are anchors: keep them verbatim (no punctuation changes, not re-performed). For one',
  '  speaker in a long recording list all their lines; list exact lines to keep only those.',
  '- Same person across calm/scream/phone stays one track; requested breathing/coughs/laughter join',
  '  that speaker\'s track. No new lines, no re-voicing, no added style or sfx.',
  '- Music: say whether singing is included ("包含……演唱部分"); plain background music is',
  '  instrumental. Keep the user\'s grouping when merging voice + BGM.',
  '- Ambience / sfx: name the specific sound and its acoustic action, not a broad "环境音" or',
  '  object name. Long recordings: cut into 45–60 s segments for better results.',
  '',
  'Example: 从原音频分出音轨：①女生人声；②男生人声；如有背景音乐，另给一条背景音乐轨，没有',
  '则不用。保持原录音的台词、先后与表演，不新增声音。',
  '',
  'Full guide: ~/.craft-agent/docs/seed-audio-1-5-separate.md.',
].join('\n')

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim())
}

/** Resolve a local file path inside the conversation/workspace. URLs are not accepted. */
function resolveSource(
  value: string,
  roots: ContentFolders,
): { ok: true; value: string } | { ok: false; message: string } {
  const trimmed = value.trim()
  if (isHttpUrl(trimmed)) return { ok: false, message: '只接受本地文件，请传本地文件路径。' }
  const resolved = resolveFilePath(trimmed, roots)
  if (!resolved.ok) return { ok: false, message: resolved.error }
  if (!existsSync(resolved.path)) return { ok: false, message: `No file at ${resolved.path}.` }
  return { ok: true, value: resolved.path }
}

interface PromptAndPaths {
  tokens: string[]
  prompt: string
}

/** A local audio file's duration in seconds, or null when the container cannot be read. */
async function audioDurationOf(path: string): Promise<number | null> {
  try {
    const [info] = await probeTimelineSources([path])
    return typeof info?.duration === 'number' && info.duration > 0 ? info.duration : null
  } catch {
    return null
  }
}

function readPrompt(tokens: string[], roots: ContentFolders): PromptAndPaths | { error: string } {
  const promptFile = valueOf(tokens, '--prompt-file') ?? valueOf(tokens, '--file')
  let prompt = valueOf(tokens, '--prompt') ?? ''
  if (promptFile) {
    const resolved = resolveFilePath(promptFile, roots)
    if (!resolved.ok) return { error: resolved.error }
    if (!existsSync(resolved.path)) return { error: `No file at ${resolved.path}.` }
    prompt = readFileSync(resolved.path, 'utf8')
  }
  const positional = tokens[1] && !tokens[1].startsWith('--') ? tokens[1] : undefined
  if (!prompt && positional) {
    const asFile = resolveFilePath(positional, roots)
    if (asFile.ok && existsSync(asFile.path) && /\.(txt|md|text)$/i.test(asFile.path)) {
      prompt = readFileSync(asFile.path, 'utf8')
    } else {
      prompt = positional
    }
  }
  if (!prompt.trim()) {
    return { error: 'needs --prompt-file <path>, --prompt "…", or the prompt itself.' }
  }
  return { tokens, prompt }
}

function parseFormat(raw: string | undefined): SeedAudioFormat | { error: string } {
  const value = (raw ?? 'mp3').toLowerCase()
  if (!(SEED_AUDIO_FORMATS as readonly string[]).includes(value)) {
    return { error: `--format must be one of ${SEED_AUDIO_FORMATS.join(' / ')}.` }
  }
  return value as SeedAudioFormat
}

function parseSampleRate(raw: string | undefined): number | undefined | { error: string } {
  if (raw === undefined) return undefined
  const value = Number(raw)
  if (!(SEED_AUDIO_SAMPLE_RATES as readonly number[]).includes(value)) {
    return { error: `--sample-rate must be one of ${SEED_AUDIO_SAMPLE_RATES.join(' / ')}.` }
  }
  return value
}

function parseNumber(
  raw: string | undefined,
  flag: string,
  min: number,
  max: number,
): number | undefined | { error: string } {
  if (raw === undefined) return undefined
  const value = Number(raw)
  if (!Number.isFinite(value) || value < min || value > max) {
    return { error: `${flag} must be between ${min} and ${max}.` }
  }
  return value
}

async function maskPrompt(
  args: AudioCommandArgs,
  prompt: string,
): Promise<{ ok: true; text: string } | { ok: false; message: string }> {
  if (args.maskingEnabled === true && !args.maskText) {
    return {
      ok: false,
      message: '会话开启了 PII 掩码，但这个宿主没有提供掩码能力：未发送。',
    }
  }
  if (!args.maskText) return { ok: true, text: prompt }
  try {
    const text = await args.maskText(prompt)
    if (!text.trim()) return { ok: false, message: 'PII masking left no text to generate.' }
    return { ok: true, text }
  } catch (error) {
    return {
      ok: false,
      message: `PII 掩码失败，未发送：${error instanceof Error ? error.message : String(error)}`,
    }
  }
}

const safeFilePart = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'track'

export async function executeAudioToolCommand(
  args: AudioCommandArgs,
): Promise<BrowserCommandResult> {
  const tokens = Array.isArray(args.command) ? args.command : tokenizeCommand(args.command ?? '')
  const verb = tokens[0]?.toLowerCase()

  if (!verb || verb === 'help' || verb === '--help' || verb === '-h') {
    const topic = tokens[1]?.toLowerCase()
    if (topic === 'prompt') return say(PROMPT_HELP)
    if (topic === 'separate') return say(SEPARATE_HELP)
    return say(HELP)
  }

  if (verb === 'voices') {
    const search = valueOf(tokens, '--search')?.trim().toLowerCase()
    const limitRaw = valueOf(tokens, '--limit')
    const limit = limitRaw === undefined ? 60 : Math.max(1, Math.min(SEED_AUDIO_VOICES.length, Number(limitRaw) || 60))
    const matches = search
      ? SEED_AUDIO_VOICES.filter((voice) =>
          `${voice.id} ${voice.name} ${voice.hint ?? ''}`.toLowerCase().includes(search),
        )
      : SEED_AUDIO_VOICES
    if (matches.length === 0) return say(`No preset speaker matches "${search}".`)
    const shown = matches.slice(0, limit)
    const lines = shown.map(
      (voice) => `${voice.id} — ${voice.name}${voice.hint ? ` (${voice.hint})` : ''}`,
    )
    const more = matches.length - shown.length
    return say(
      `${SEED_AUDIO_VOICES.length} preset voice ids (pass one with --voice — ` +
        `describing the voice in the prompt needs no id)` +
        (search ? ` — ${matches.length} match "${search}"` : '') +
        ':\n' +
        lines.join('\n') +
        (more > 0 ? `\n… ${more} more; narrow with --search <text> or --limit <n>.` : ''),
    )
  }

  if (verb !== 'generate' && verb !== 'separate') {
    return say(`Unknown command "${tokens[0]}". Commands: generate, separate, voices, help.`, true)
  }

  const resolvedRoots = rootsOf(args)
  if ('error' in resolvedRoots) return say(resolvedRoots.error, true)
  const roots = resolvedRoots.roots

  const promptResult = readPrompt(tokens, roots)
  if ('error' in promptResult) return say(promptResult.error, true)
  const masked = await maskPrompt(args, promptResult.prompt)
  if (!masked.ok) return say(masked.message, true)
  const prompt = masked.text

  const formatResult = parseFormat(valueOf(tokens, '--format'))
  if (typeof formatResult !== 'string') return say(formatResult.error, true)
  const format = formatResult

  const sampleRateResult = parseSampleRate(valueOf(tokens, '--sample-rate'))
  if (sampleRateResult !== undefined && typeof sampleRateResult !== 'number') {
    return say(sampleRateResult.error, true)
  }
  const sampleRate = sampleRateResult

  const toolName = args.toolName ?? 'audio_tool'
  const parent = {
    ...(args.traceParentId ? { parentRequestId: args.traceParentId } : {}),
    ...(args.traceParentToolUseId ? { parentToolUseId: args.traceParentToolUseId } : {}),
  }
  const report = (
    fields: { responseText?: string; error?: string },
    startedAt: number,
  ): void => {
    args.onDrillDown?.({
      origin: 'audio',
      toolName,
      model: SEED_AUDIO_MODEL,
      prompt: `${verb} ${prompt.length} chars`,
      ...fields,
      ms: Date.now() - startedAt,
      ...parent,
    })
  }

  if (verb === 'generate') {
    const speedResult = parseNumber(valueOf(tokens, '--speed'), '--speed', 0.5, 2)
    if (speedResult !== undefined && typeof speedResult !== 'number') {
      return say(speedResult.error, true)
    }
    const loudnessResult = parseNumber(valueOf(tokens, '--loudness'), '--loudness', 0.5, 2)
    if (loudnessResult !== undefined && typeof loudnessResult !== 'number') {
      return say(loudnessResult.error, true)
    }
    const pitchResult = parseNumber(valueOf(tokens, '--pitch'), '--pitch', -12, 12)
    if (pitchResult !== undefined && typeof pitchResult !== 'number') {
      return say(pitchResult.error, true)
    }

    const voiceId = valueOf(tokens, '--voice')?.trim() || undefined

    const referenceAudios: string[] = []
    for (const raw of valuesOf(tokens, '--ref-audio')) {
      const resolved = resolveSource(raw, roots)
      if (!resolved.ok) return say(resolved.message, true)
      referenceAudios.push(resolved.value)
    }
    let referenceImage: string | undefined
    const refImageRaw = valueOf(tokens, '--ref-image')?.trim()
    if (refImageRaw) {
      const resolved = resolveSource(refImageRaw, roots)
      if (!resolved.ok) return say(resolved.message, true)
      referenceImage = resolved.value
    }
    if (referenceImage && (voiceId || referenceAudios.length > 0)) {
      return say('参考图片不能和参考音频或音色同时传入。', true)
    }
    if (referenceAudios.length > 0) {
      const durations = await Promise.all(referenceAudios.map(audioDurationOf))
      let total = 0
      for (let index = 0; index < referenceAudios.length; index += 1) {
        const duration = durations[index]
        if (duration == null) continue
        if (duration < 2 - 0.05 || duration > 30 + 0.05) {
          return say(
            `参考音频时长需在 2–30 秒之间：${referenceAudios[index]}（${duration.toFixed(1)}s）。`,
            true,
          )
        }
        total += duration
      }
      if (total > 180 + 1) {
        return say(`参考音频总时长不能超过 180 秒（当前约 ${Math.round(total)} 秒）。`, true)
      }
    }

    const outRaw = valueOf(tokens, '--out')
    let outPath: string
    if (outRaw) {
      const resolved = resolveFilePath(outRaw, roots)
      if (!resolved.ok) return say(resolved.error, true)
      outPath = resolved.path
      if (!outPath.toLowerCase().endsWith(`.${format}`)) {
        return say(`audio_tool writes .${format} with --format ${format} — name the output .${format}.`, true)
      }
    } else {
      const extension = format === 'wav' ? 'wav' : 'mp3'
      outPath = join(roots.sessionDir, 'assets', `audio-${Date.now().toString(36)}.${extension}`)
    }

    let srtPath: string | null = null
    if (tokens.includes('--srt')) {
      const srtRaw = valueOf(tokens, '--srt')
      if (srtRaw) {
        if (!srtRaw.toLowerCase().endsWith('.srt')) {
          return say('--srt writes SubRip — name the file .srt.', true)
        }
        const resolved = resolveFilePath(srtRaw, roots)
        if (!resolved.ok) return say(resolved.error, true)
        srtPath = resolved.path
      } else {
        srtPath = outPath.replace(/\.(mp3|wav)$/i, '.srt')
      }
    }

    args.onEgress?.({
      toolName,
      target: 'web',
      input: {
        command: 'generate',
        provider: 'Seed-Audio 1.5 (Volcano Engine Ark)',
        model: SEED_AUDIO_MODEL,
        ...(voiceId ? { voice: voiceId } : {}),
        chars: prompt.length,
        ...(args.maskingEnabled ? { masked: true } : {}),
      },
    })

    const startedAt = Date.now()
    const result = await generateSeedAudio({
      prompt,
      ...(voiceId ? { voiceId } : {}),
      ...(referenceAudios.length > 0 ? { referenceAudios } : {}),
      ...(referenceImage ? { referenceImage } : {}),
      format,
      ...(sampleRate !== undefined ? { sampleRate } : {}),
      ...(typeof speedResult === 'number' ? { speed: speedResult } : {}),
      ...(typeof loudnessResult === 'number' ? { loudness: loudnessResult } : {}),
      ...(typeof pitchResult === 'number' ? { pitch: pitchResult } : {}),
      ...(srtPath ? { wantSubtitles: true } : {}),
      ...(args.config ? { config: args.config } : {}),
      ...(args.apiKey !== undefined ? { apiKey: args.apiKey } : {}),
      ...(args.fetchImpl ? { fetchImpl: args.fetchImpl } : {}),
    })
    if (!result.ok || !result.audio) {
      const message = result.message ?? '音频生成失败。'
      report({ error: message }, startedAt)
      return say(message, true)
    }

    try {
      mkdirSync(dirname(outPath), { recursive: true })
      writeFileSync(outPath, result.audio)
    } catch (error) {
      const message = `Could not write ${outPath}: ${error instanceof Error ? error.message : String(error)}`
      report({ error: message }, startedAt)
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
    let srtWritten = false
    if (srtPath) {
      if (result.srt && result.srt.trim()) {
        try {
          mkdirSync(dirname(srtPath), { recursive: true })
          writeFileSync(srtPath, result.srt.endsWith('\n') ? result.srt : `${result.srt}\n`)
          srtNote = ` SRT: ${srtPath}.`
          srtWritten = true
        } catch (error) {
          srtNote = ` SRT not written: ${error instanceof Error ? error.message : String(error)}.`
        }
      } else {
        srtNote = ' SRT not written: the provider returned no subtitle.'
      }
    }

    report(
      {
        responseText:
          `wrote ${outPath} (${duration > 0 ? `${duration.toFixed(2)}s` : 'length unknown'})` +
          srtNote,
      },
      startedAt,
    )

    if (tokens.includes('--json')) {
      return say(
        JSON.stringify(
          {
            audio: outPath,
            format,
            ...(duration > 0 ? { duration } : {}),
            provider: SEED_AUDIO_PROVIDER,
            model: SEED_AUDIO_MODEL,
            ...(voiceId ? { voice: voiceId } : {}),
            ...(srtWritten ? { srt: srtPath } : {}),
          },
          null,
          2,
        ),
      )
    }
    return say(
      `Wrote ${outPath} — ${prompt.trim().length} chars prompt, ` +
        (duration > 0 ? `${duration.toFixed(2)}s` : 'length unknown') +
        `, ${format} (Seed-Audio 1.5).` +
        srtNote +
        (args.maskingEnabled ? ' PII masked before generation.' : ''),
    )
  }

  // separate
  const audioRaw = valueOf(tokens, '--audio')
  if (!audioRaw) return say('separate needs --audio <file>.', true)
  const audioSource = resolveSource(audioRaw, roots)
  if (!audioSource.ok) return say(audioSource.message, true)
  const audioDuration = await audioDurationOf(audioSource.value)
  if (audioDuration != null && (audioDuration < 2 - 0.05 || audioDuration > 360 + 0.05)) {
    return say(
      `待分轨音频时长需在 2–360 秒之间（当前 ${audioDuration.toFixed(1)}s）。`,
      true,
    )
  }

  const outDirRaw = valueOf(tokens, '--out-dir')
  let outDir: string
  if (outDirRaw) {
    const resolved = resolveFilePath(outDirRaw, roots)
    if (!resolved.ok) return say(resolved.error, true)
    outDir = resolved.path
  } else {
    outDir = join(roots.sessionDir, 'assets')
  }

  args.onEgress?.({
    toolName,
    target: 'web',
    input: {
      command: 'separate',
      provider: 'Seed-Audio 1.5 (Volcano Engine Ark)',
      model: SEED_AUDIO_MODEL,
      chars: prompt.length,
      ...(args.maskingEnabled ? { masked: true } : {}),
    },
  })

  const startedAt = Date.now()
  const result = await separateSeedAudio({
    prompt,
    audio: audioSource.value,
    format,
    ...(sampleRate !== undefined ? { sampleRate } : {}),
    ...(args.config ? { config: args.config } : {}),
    ...(args.apiKey !== undefined ? { apiKey: args.apiKey } : {}),
    ...(args.fetchImpl ? { fetchImpl: args.fetchImpl } : {}),
  })
  if (!result.ok || !result.tracks || result.tracks.length === 0) {
    const message = result.message ?? '音频分轨失败。'
    report({ error: message }, startedAt)
    return say(message, true)
  }

  const extension = format === 'wav' ? 'wav' : 'mp3'
  const inputName = basename(audioSource.value, extname(audioSource.value))
  const base = `separate-${safeFilePart(inputName)}-${Date.now().toString(36)}`
  const used = new Map<string, number>()
  const written: Array<{ path: string; type: string; description?: string }> = []
  try {
    mkdirSync(outDir, { recursive: true })
    for (const track of result.tracks) {
      const type = safeFilePart(track.type)
      const count = (used.get(type) ?? 0) + 1
      used.set(type, count)
      const path = join(outDir, `${base}-${type}${count > 1 ? `-${count}` : ''}.${extension}`)
      writeFileSync(path, track.audio)
      written.push({
        path,
        type: track.type,
        ...(track.description ? { description: track.description } : {}),
      })
    }
  } catch (error) {
    const message = `Could not write the separated tracks: ${error instanceof Error ? error.message : String(error)}`
    report({ error: message }, startedAt)
    return say(message, true)
  }

  report(
    { responseText: `wrote ${written.length} tracks under ${outDir}` },
    startedAt,
  )
  if (tokens.includes('--json')) {
    return say(
      JSON.stringify(
        {
          provider: SEED_AUDIO_PROVIDER,
          model: SEED_AUDIO_MODEL,
          format,
          ...(result.duration !== undefined ? { duration: result.duration } : {}),
          tracks: written,
        },
        null,
        2,
      ),
    )
  }
  return say(
    `Wrote ${written.length} tracks (${format}, Seed-Audio 1.5):\n` +
      written
        .map(
          (track) =>
            `${track.path} — ${track.type}${track.description ? ` (${track.description})` : ''}`,
        )
        .join('\n') +
      (args.maskingEnabled ? '\nPII masked before generation.' : ''),
  )
}
