/**
 * Speech made from text — a seam the agent runtime fills.
 *
 * The reel handler must stay dependency-light (it is imported where the renderer can reach it),
 * while the TTS provider lives with the credentials and the network. So the handler asks this
 * seam and the agent side answers, exactly like snapshot, export and transcription.
 *
 * A host with no synthesizer leaves it unset and `reel_tool voice` refuses in words.
 */

export interface ReelSynthesizeInput {
  /** The conversation asking; the provider is workspace-level, so this is for tracing only. */
  sessionId: string
  workspaceRootPath: string
  text: string
  voiceId?: string
  model?: string
  language?: string
  /** 0.5–2.0. */
  speed?: number
  instructions?: string[]
  /** Ask for sentence timings as well, so captions can follow the actual speech. */
  wantTimestamps?: boolean
}

export interface ReelSynthesizedSentence {
  start: number
  end: number
  text: string
}

export interface ReelSynthesizedWord {
  word: string
  start: number
  end: number
}

export interface ReelSynthesizeResult {
  ok: boolean
  /** Encoded audio, ready to write to a file. */
  audio?: Uint8Array
  format?: 'mp3'
  /** Seconds of audio, when the provider reported word timings. */
  duration?: number
  /** Word-level alignment, when the provider returned it. */
  words?: ReelSynthesizedWord[]
  /** Sentence clocks, when the provider returned them (Bailian streaming). */
  sentences?: ReelSynthesizedSentence[]
  /** The voice that was actually used. */
  voice?: string
  message?: string
}

export type ReelSynthesizer = (input: ReelSynthesizeInput) => Promise<ReelSynthesizeResult>

let installed: ReelSynthesizer | null = null

/** Give the reel tool a synthesizer, or take it away on a host that has none. */
export function setReelSynthesizer(synthesizer: ReelSynthesizer | null): void {
  installed = synthesizer
}

/** The synthesizer in force, or null when this host cannot speak. */
export function reelSynthesizer(): ReelSynthesizer | null {
  return installed
}
