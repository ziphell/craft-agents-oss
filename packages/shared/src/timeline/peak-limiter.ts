/**
 * A look-ahead peak limiter for the export's loudness-normalised mix.
 *
 * Works on float PCM in place, one rendered chunk at a time. The gain curve never lets a stored
 * sample past `ceiling`: it ramps down across the look-ahead window ahead of a peak (a reverse
 * pass over the required gains) and recovers exponentially afterwards (a forward pass). The
 * release state and the next chunk's head carry the curve across chunk boundaries, so slicing the
 * mix into chunks does not change the result.
 *
 * Pure sample maths, no WebAudio: the exporter runs it after its offline mix, and the normalised
 * take is export-only — the preview stays mixed as it plays.
 */

/** The sample ceiling a normalised export is limited to, in dBFS. */
export const PEAK_LIMITER_CEILING_DB = -1
const DEFAULT_CEILING_DB = PEAK_LIMITER_CEILING_DB
const DEFAULT_LOOKAHEAD_SECONDS = 0.005
const DEFAULT_RELEASE_SECONDS = 0.05

export interface PeakLimiterOptions {
  /** Sample ceiling in dBFS; omitted means -1. */
  ceilingDb?: number
  /** How far ahead of a peak the gain starts ramping down; omitted means 5 ms. */
  lookaheadSeconds?: number
  /** Exponential recovery time after a peak; omitted means 50 ms. */
  releaseSeconds?: number
}

export class PeakLimiter {
  private readonly ceiling: number
  private readonly lookahead: number
  private readonly attackStep: number
  private readonly releaseCoef: number
  /** Current gain, carried from chunk to chunk. */
  private gain = 1

  constructor(sampleRate: number, options: PeakLimiterOptions = {}) {
    const rate = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 48_000
    const ceilingDb = options.ceilingDb ?? DEFAULT_CEILING_DB
    this.ceiling = 10 ** (ceilingDb / 20)
    const lookaheadSeconds = Math.max(0, options.lookaheadSeconds ?? DEFAULT_LOOKAHEAD_SECONDS)
    this.lookahead = Math.max(1, Math.round(rate * lookaheadSeconds))
    this.attackStep = 1 / this.lookahead
    const releaseSeconds = Math.max(0, options.releaseSeconds ?? DEFAULT_RELEASE_SECONDS)
    this.releaseCoef = releaseSeconds > 0 ? 1 - Math.exp(-1 / (releaseSeconds * rate)) : 1
  }

  /**
   * Limit one chunk in place. `next` is the following chunk's channels: its head supplies the
   * look-ahead this chunk's tail needs (omitted for the final chunk).
   */
  process(channels: Float32Array[], next?: readonly Float32Array[]): void {
    const frames = channels.reduce((longest, channel) => Math.max(longest, channel.length), 0)
    if (frames === 0) return
    const span = frames + this.lookahead
    const peakAt = (index: number): number => {
      let peak = 0
      const source = index < frames ? channels : next
      const offset = index < frames ? index : index - frames
      if (!source) return 0
      for (const channel of source) {
        const value = Math.abs(channel[offset] ?? 0)
        if (value > peak) peak = value
      }
      return peak
    }
    // Gain each sample needs to stay inside the ceiling.
    const required = new Float64Array(span)
    for (let index = 0; index < span; index += 1) {
      const peak = peakAt(index)
      required[index] = peak > this.ceiling ? this.ceiling / peak : 1
    }
    // Reverse pass: going forward the gain may rise at most `attackStep` per sample, so the ramp
    // down has already started when a peak arrives.
    const allowed = new Float64Array(span)
    allowed[span - 1] = required[span - 1]!
    for (let index = span - 2; index >= 0; index -= 1) {
      allowed[index] = Math.min(required[index]!, allowed[index + 1]! + this.attackStep)
    }
    // Forward pass: follow the allowed curve down at once, release back toward 1 exponentially.
    for (let index = 0; index < frames; index += 1) {
      const target = allowed[index]!
      let gain = this.gain
      if (target < gain) gain = target
      else gain = gain + (1 - gain) * this.releaseCoef
      if (gain > target) gain = target
      this.gain = gain
      for (const channel of channels) {
        const value = channel[index]
        if (value !== undefined) channel[index] = value * gain
      }
    }
  }
}
