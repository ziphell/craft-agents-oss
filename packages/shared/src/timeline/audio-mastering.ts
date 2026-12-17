/**
 * Two cheap mastering passes a talking-head cut actually needs: even loudness, and less hiss.
 *
 * **Normalise** measures the decoded source once and applies a constant gain so the clip sits near
 * `NORMALIZE_TARGET_DB` RMS. It is not a broadcast LUFS meter — no K-weighting, no gating — but it
 * makes two recordings from different microphones comparable, and it is the same number in the
 * preview and the export because both read this module.
 *
 * **Denoise** is a downward expander, not spectral repair: it measures the level in short blocks,
 * opens to 1 above a threshold and settles to a floor below it, with slow attack/release. That
 * removes steady hiss between sentences; it does not remove noise under a voice. The curve is
 * computed from the source once and applied as a gain curve, so the renderer and the exporter
 * produce the same samples.
 *
 * Pure functions only: no WebAudio, no DOM. The callers build the nodes.
 */

/** RMS the normaliser aims for, in dBFS. Quiet enough for dialogue, loud enough for phones. */
export const NORMALIZE_TARGET_DB = -18
/** Below this block level the gate closes, in dBFS. */
export const GATE_THRESHOLD_DB = -45
/** How far the gate closes, in dBFS. */
export const GATE_FLOOR_DB = -18
/** One gate decision is made per this many seconds of source. */
export const GATE_BLOCK_SECONDS = 0.02
/** How quickly the gate opens when a block crosses the threshold, and how slowly it settles back. */
const GATE_ATTACK = 0.55
const GATE_RELEASE = 0.08

const dbToGain = (db: number): number => 10 ** (db / 20)
const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/** RMS of a whole buffer (all channels), with a stride so a long file stays quick to measure. */
export function audioRms(channels: readonly ArrayLike<number>[]): number {
  let sum = 0
  let counted = 0
  for (const channel of channels) {
    // Every fourth sample is 1/4 of the work and the same answer to two decimal places.
    for (let index = 0; index < channel.length; index += 4) {
      const sample = channel[index] ?? 0
      sum += sample * sample
      counted += 1
    }
  }
  return counted > 0 ? Math.sqrt(sum / counted) : 0
}

/** The constant gain that brings `rms` to the target, clamped to ±12 dB. */
export function normalizationGain(rms: number): number {
  if (!(rms > 1e-6)) return 1
  return clamp(dbToGain(NORMALIZE_TARGET_DB) / rms, dbToGain(-12), dbToGain(12))
}

/**
 * A gain curve for the noise gate, one value per 20 ms of source. The curve is what the caller
 * schedules; it is deliberately independent of playback speed (the caller resamples it).
 */
export function noiseGateCurve(
  channels: readonly ArrayLike<number>[],
  sampleRate = 48000,
): Float32Array {
  const frames = channels.reduce((longest, channel) => Math.max(longest, channel.length), 0)
  const block = Math.max(1, Math.round(GATE_BLOCK_SECONDS * Math.max(1, sampleRate)))
  const count = Math.max(1, Math.ceil(frames / block))
  const threshold = dbToGain(GATE_THRESHOLD_DB)
  const floor = dbToGain(GATE_FLOOR_DB)
  const curve = new Float32Array(count)
  let gain = 1
  for (let index = 0; index < count; index += 1) {
    const start = index * block
    const end = Math.min(frames, start + block)
    let sum = 0
    let counted = 0
    for (let frame = start; frame < end; frame += 1) {
      let peak = 0
      for (const channel of channels) {
        const value = Math.abs(channel[frame] ?? 0)
        if (value > peak) peak = value
      }
      sum += peak * peak
      counted += 1
    }
    const rms = counted > 0 ? Math.sqrt(sum / counted) : 0
    const target = rms >= threshold ? 1 : floor
    // Open quickly so a word is not clipped; close slowly so the tail is not chopped.
    gain += (target - gain) * (target > gain ? GATE_ATTACK : GATE_RELEASE)
    curve[index] = gain
  }
  return curve
}

/**
 * The same RMS and gate curve, measured in streaming chunks instead of whole channel arrays.
 *
 * Feed decoded packets with their source frame offset; memory stays proportional to the gate curve
 * (one float per 20 ms) rather than to the decoded audio. Results match {@link audioRms} and
 * {@link noiseGateCurve} for the same samples.
 */
export class MasteringMeter {
  private readonly sampleRate: number
  private readonly block: number
  private readonly threshold = dbToGain(GATE_THRESHOLD_DB)
  private readonly floor = dbToGain(GATE_FLOOR_DB)
  private gate = 1
  private readonly curve: number[] = []
  private blockIndex = -1
  private blockSum = 0
  private blockCount = 0
  private sumSq = 0
  private rmsCount = 0

  constructor(sampleRate = 48000) {
    this.sampleRate = Math.max(1, sampleRate)
    this.block = Math.max(1, Math.round(GATE_BLOCK_SECONDS * this.sampleRate))
  }

  /** Feed planar channel data starting at `startFrame` on the source timeline. */
  add(channels: readonly ArrayLike<number>[], startFrame = 0): void {
    const frames = channels.reduce((longest, channel) => Math.max(longest, channel.length), 0)
    for (let index = 0; index < frames; index += 1) {
      const frame = startFrame + index
      if (frame < 0) continue
      // Stride 4 matches `audioRms`.
      if (frame % 4 === 0) {
        for (const channel of channels) {
          const value = channel[index] ?? 0
          this.sumSq += value * value
          this.rmsCount += 1
        }
      }
      const blockIndex = Math.floor(frame / this.block)
      if (blockIndex !== this.blockIndex) {
        if (this.blockIndex >= 0) this.flushBlock()
        // Frames missing from the stream are silence to the gate, like zeros in a full buffer.
        while (this.blockIndex < blockIndex - 1) {
          this.blockIndex += 1
          this.flushBlock()
        }
        this.blockIndex = blockIndex
      }
      let peak = 0
      for (const channel of channels) {
        const value = Math.abs(channel[index] ?? 0)
        if (value > peak) peak = value
      }
      this.blockSum += peak * peak
      this.blockCount += 1
    }
  }

  finish(): { rms: number; gate: Float32Array } {
    if (this.blockCount > 0) this.flushBlock()
    if (this.curve.length === 0) this.flushBlock()
    return {
      rms: this.rmsCount > 0 ? Math.sqrt(this.sumSq / this.rmsCount) : 0,
      gate: Float32Array.from(this.curve),
    }
  }

  private flushBlock(): void {
    const rms = this.blockCount > 0 ? Math.sqrt(this.blockSum / this.blockCount) : 0
    const target = rms >= this.threshold ? 1 : this.floor
    this.gate += (target - this.gate) * (target > this.gate ? GATE_ATTACK : GATE_RELEASE)
    this.curve.push(this.gate)
    this.blockSum = 0
    this.blockCount = 0
  }
}

/** The gate gain at a source second; linear between the curve's 20 ms points. */
export function gateGainAt(curve: Float32Array, seconds: number): number {
  if (curve.length === 0) return 1
  const position = clamp(seconds / GATE_BLOCK_SECONDS, 0, curve.length - 1)
  const index = Math.floor(position)
  const next = Math.min(curve.length - 1, index + 1)
  const progress = position - index
  return (curve[index] ?? 1) + ((curve[next] ?? 1) - (curve[index] ?? 1)) * progress
}

/**
 * Resample a source-time gate curve for a scheduled window.
 *
 * `fromSource`/`toSource` are source seconds at the head and tail of the window; the result has
 * `samplesPerSecond` values per **timeline** second, ready for `setValueCurveAtTime`.
 */
export function gateWindowCurve(
  curve: Float32Array,
  fromSource: number,
  toSource: number,
  timelineSeconds: number,
  samplesPerSecond = 50,
): Float32Array {
  const count = Math.max(2, Math.ceil(Math.max(0, timelineSeconds) * samplesPerSecond) + 1)
  const span = toSource - fromSource
  const out = new Float32Array(count)
  for (let index = 0; index < count; index += 1) {
    const progress = index / (count - 1)
    out[index] = gateGainAt(curve, fromSource + span * progress)
  }
  return out
}
