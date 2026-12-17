/**
 * Speech made from text — a seam the agent runtime fills.
 *
 * The timeline handler must stay dependency-light (it is imported where the renderer can reach it),
 * while the TTS provider lives with the credentials and the network. The runtime answers this seam
 * with the same synthesis runner `tts_tool` uses — masking, provider call, written file, measured
 * duration, cues and optional SRT all happen there — and the timeline tool only places the result.
 *
 * A host with no synthesizer leaves it unset and `timeline_tool voice` refuses in words.
 */

export interface TimelineSynthesizeInput {
  /** The conversation asking; masking and tracing are read for this session. */
  sessionId: string
  workspaceRootPath: string
  text: string
  /** Where the runner writes the mp3. */
  outPath: string
  voiceId?: string
  model?: string
  language?: string
  /** 0.5–2.0. */
  speed?: number
  instructions?: string[]
  /** Ask for sentence/word timings so captions can follow the actual speech. */
  wantTimestamps?: boolean
  /** Timeline seconds added to the provider's clocks (the voice's `start`). */
  start?: number
  /** Optional local .srt path written from the same cues. */
  srtPath?: string
  /** Split the script across the audio when the provider returns no timings. */
  allowEstimatedCues?: boolean
}

/** One timed line in timeline seconds. */
export interface TimelineSynthesizedCue {
  start: number
  end: number
  text: string
}

export interface TimelineSynthesizeResult {
  ok: boolean
  message?: string
  /** The file that was written. */
  audioPath?: string
  format?: 'mp3'
  duration?: number
  /** Cues in timeline seconds (telemetry clocks plus `start`). */
  cues?: TimelineSynthesizedCue[]
  /** The voice that was actually used. */
  voice?: string
  srtPath?: string
  srtWritten?: boolean
  srtError?: string
  masked?: boolean
}

export type TimelineSynthesizer = (input: TimelineSynthesizeInput) => Promise<TimelineSynthesizeResult>

let installed: TimelineSynthesizer | null = null

/** Give the timeline tool a synthesizer, or take it away on a host that has none. */
export function setTimelineSynthesizer(synthesizer: TimelineSynthesizer | null): void {
  installed = synthesizer
}

/** The synthesizer in force, or null when this host cannot speak. */
export function timelineSynthesizer(): TimelineSynthesizer | null {
  return installed
}
