/**
 * One speech synthesis run, shared by `tts_tool` and `timeline_tool voice`.
 *
 * The two doors differ in what they do around the call — one writes a speech asset, the other
 * places it on a timeline and lays captions — but the work is the same: mask the script when the
 * session asks, call the workspace's provider, write the mp3, measure it, turn its timings into
 * cues, and optionally write a local .srt. Keeping that here means masking, error wording and
 * cue rules cannot drift between the two doors.
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { synthesizeSpeech, type TtsConfig } from '../media/tts.ts'
import { cuesFromWords, formatSrt, type SubtitleCue } from '../timeline/srt.ts'
import { probeTimelineSources } from '../timeline/probe-node.ts'

export interface TtsRunOptions {
  text: string
  /** Where the mp3 is written. The runner creates the folder. */
  outPath: string
  /** Where the cues' SubRip is written, when asked. */
  srtPath?: string
  /** Timeline seconds added to every provider clock (0 for a standalone file). */
  start?: number
  voiceId?: string
  model?: string
  language?: string
  speed?: number
  instructions?: string[]
  /** Ask the provider for sentence/word clocks. */
  wantTimestamps?: boolean
  /** Split the script across the audio when the provider returns no timings. */
  allowEstimatedCues?: boolean
  config?: TtsConfig
  apiKey?: string | null
  fetchImpl?: typeof fetch
  maskingEnabled?: boolean
  maskText?: (text: string) => Promise<string>
  /** Called after masking, right before the text leaves for the provider. */
  onReady?: (maskedText: string) => void
}

export interface TtsRunResult {
  ok: boolean
  message?: string
  audioPath?: string
  format?: 'mp3'
  duration?: number
  voice?: string
  provider?: string
  /** Timing cues in timeline seconds (audio-local plus `start`). */
  cues?: SubtitleCue[]
  srtPath?: string
  srtWritten?: boolean
  srtError?: string
  /** The script as actually sent (masked when masking was on). */
  spoken?: string
}

/** One synthesis with masking, file write, duration measurement, cues and optional SubRip. */
export async function runTtsSynthesis(options: TtsRunOptions): Promise<TtsRunResult> {
  if (options.maskingEnabled === true && !options.maskText) {
    return { ok: false, message: '会话开启了 PII 掩码，但这个宿主没有提供掩码能力：未发送。' }
  }
  let spoken = options.text
  if (options.maskText) {
    try {
      spoken = await options.maskText(options.text)
    } catch (error) {
      return {
        ok: false,
        message: `PII 掩码失败，未发送：${error instanceof Error ? error.message : String(error)}`,
      }
    }
  }
  if (!spoken.trim()) return { ok: false, message: 'PII masking left no text to speak.' }
  options.onReady?.(spoken)

  const result = await synthesizeSpeech({
    text: spoken,
    ...(options.wantTimestamps ? { wantTimestamps: true } : {}),
    ...(options.config ? { config: options.config } : {}),
    ...(options.apiKey !== undefined ? { apiKey: options.apiKey } : {}),
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    ...(options.voiceId ? { voiceId: options.voiceId } : {}),
    ...(options.model ? { model: options.model } : {}),
    ...(options.language ? { language: options.language } : {}),
    ...(options.speed !== undefined ? { speed: options.speed } : {}),
    ...(options.instructions && options.instructions.length > 0
      ? { instructions: options.instructions }
      : {}),
  })
  if (!result.ok || !result.audio) {
    return { ok: false, message: result.message ?? '语音合成失败。', spoken }
  }

  try {
    mkdirSync(dirname(options.outPath), { recursive: true })
    writeFileSync(options.outPath, result.audio)
  } catch (error) {
    return {
      ok: false,
      spoken,
      message: `Could not write ${options.outPath}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    }
  }

  let duration = result.duration ?? 0
  if (!(duration > 0)) {
    try {
      const [info] = await probeTimelineSources([options.outPath])
      duration = info?.duration ?? 0
    } catch {
      // The door above decides whether an unknown length is fatal.
    }
  }

  const offset = options.start ?? 0
  let cues: SubtitleCue[] = []
  if (result.sentences && result.sentences.length > 0) {
    cues = result.sentences.map((sentence) => ({
      start: offset + sentence.start,
      end: offset + sentence.end,
      text: sentence.text,
    }))
  } else if (result.words && result.words.length > 0) {
    cues = cuesFromWords(result.words).map((cue) => ({
      start: offset + cue.start,
      end: offset + cue.end,
      text: cue.text,
    }))
  } else if (options.allowEstimatedCues === true && duration > 0) {
    const lines = spoken
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
    const total = lines.reduce((sum, line) => sum + line.length, 0) || 1
    let cursor = offset
    for (const line of lines) {
      const span = (line.length / total) * duration
      cues.push({ start: cursor, end: cursor + span, text: line })
      cursor += span
    }
  }

  let srtWritten = false
  let srtError: string | undefined
  if (options.srtPath && cues.length > 0) {
    try {
      mkdirSync(dirname(options.srtPath), { recursive: true })
      writeFileSync(options.srtPath, `${formatSrt(cues)}\n`)
      srtWritten = true
    } catch (error) {
      srtError = error instanceof Error ? error.message : String(error)
    }
  }

  return {
    ok: true,
    audioPath: options.outPath,
    format: result.format ?? 'mp3',
    ...(duration > 0 ? { duration } : {}),
    ...(result.facts?.voiceId ?? options.voiceId
      ? { voice: result.facts?.voiceId ?? options.voiceId }
      : {}),
    ...(result.facts?.provider ? { provider: result.facts.provider } : {}),
    cues,
    ...(srtWritten && options.srtPath ? { srtPath: options.srtPath } : {}),
    srtWritten,
    ...(srtError ? { srtError } : {}),
    spoken,
  }
}
