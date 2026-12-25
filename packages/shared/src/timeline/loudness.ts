/**
 * Loudness of a decoded source, measured the way broadcast delivery measures it — ITU-R BS.1770-4 /
 * EBU R128: gated programme loudness in LUFS, inter-sample true peak in dBTP, and the EBU Tech 3342
 * loudness range in LU.
 *
 * Unlike the RMS envelope in `audio.ts` (which answers "where are the beats"), this is an absolute
 * measurement: K-weighting (a +4 dB high shelf into an RLB high-pass), 400 ms blocks with 100 ms
 * hops, a -70 LUFS absolute gate and a -10 LU relative gate. The same signal read on any host gives
 * the same number — a 997 Hz stereo sine at -23 dBFS peak reads -23.0 LUFS.
 *
 * True peak is the analytic peak recovered by 4× oversampling with a Kaiser-windowed sinc (16 source
 * samples each side), not just the largest stored sample — two files that clip identically in the
 * converter can differ by a dB or more between the two.
 *
 * Pure functions only: no WebAudio, no DOM, no Node. Channels beyond the first two are ignored; the
 * timeline mixes stereo, and stereo is what the weights below assume.
 */

/** How close to a loudness target counts as on target, in LU (±0.5 LU is the delivery tolerance). */
export const LOUDNESS_TOLERANCE_LU = 0.5

/** The -0.691 dB offset in the BS.1770 loudness formula, with channel weights of 1.0 for L/R. */
const LUFS_OFFSET = -0.691
/** Blocks at or below this loudness never count toward programme loudness. */
const ABSOLUTE_GATE_LUFS = -70
/** The relative gate sits this many LU below the ungated programme loudness. */
const RELATIVE_GATE_LU = 10
/** The LRA relative gate sits this many LU below the ungated 3 s windows. */
const RANGE_GATE_LU = 20
/** One gating block: 400 ms, decided every 100 ms (75% overlap, as the standard says). */
const MOMENTARY_SECONDS = 0.4
const HOP_SECONDS = 0.1
/** Short-term windows for max short-term loudness and the range: 3 s, decided every 100 ms. */
const SHORT_TERM_SECONDS = 3

/** Inter-sample peak recovery: 4× oversampling, the oversampling factor BS.1770 names. */
const OVERSAMPLE = 4
/** Source samples kept on each side of the interpolated point. */
const TRUE_PEAK_HALF_TAPS = 16
/** Kaiser window shape — about 40 dB of stop-band attenuation at this length. */
const TRUE_PEAK_BETA = 6

/** One measured loudness against the target it was asked to hit. */
export interface LoudnessTargetVerdict {
  /** Requested integrated loudness in LUFS. */
  target: number
  /** Measured integrated loudness; null when the source has no measurable block (silence). */
  measured: number | null
  /** measured − target in LU; null when nothing could be measured. */
  deviationLu: number | null
  /** True when the measurement is within ±0.5 LU of the target. */
  withinTolerance: boolean
}

/** Compare a measured integrated loudness with a delivery target — one formula for every door. */
export function judgeLoudnessTarget(target: number, measured: number | null): LoudnessTargetVerdict {
  if (measured === null || !Number.isFinite(measured)) {
    return { target, measured: null, deviationLu: null, withinTolerance: false }
  }
  const deviationLu = round2(measured - target)
  return { target, measured, deviationLu, withinTolerance: Math.abs(deviationLu) <= LOUDNESS_TOLERANCE_LU }
}

export interface LoudnessReport {
  /** Seconds measured. */
  duration: number
  sampleRate: number
  /** Channels used: the first two of the source. */
  channels: number
  /** Gated programme loudness (LUFS); null when no block clears the -70 LUFS gate (silence). */
  integratedLufs: number | null
  /** Loudest 400 ms block (LUFS); null on silence or shorter than one block. */
  maxMomentaryLufs: number | null
  /** Loudest 3 s window (LUFS); null when shorter than 3 s or silent. */
  maxShortTermLufs: number | null
  /** EBU Tech 3342 loudness range (LU); null when there are no gated 3 s windows. */
  loudnessRangeLu: number | null
  /** Inter-sample true peak (dBTP); null on silence. */
  truePeakDbtp: number | null
  /** Largest stored sample (dBFS); null on silence. */
  samplePeakDbfs: number | null
}

interface Biquad {
  b0: number
  b1: number
  b2: number
  a1: number
  a2: number
}

/** BS.1770 K-weighting: the high-shelf "head" stage followed by the RLB high-pass. */
export function kWeighting(sampleRate: number): { shelf: Biquad; highpass: Biquad } {
  const rate = Math.max(1, sampleRate)
  // Stage 1 — high shelf. Parameters are the analog prototype the standard's 48 kHz table comes
  // from; evaluating them per rate keeps every sample rate on the same curve.
  const shelfF0 = 1681.974450955533
  const shelfGain = 3.999843853973347
  const shelfQ = 0.7071752369554196
  const k = Math.tan((Math.PI * shelfF0) / rate)
  const vh = 10 ** (shelfGain / 20)
  const vb = vh ** 0.4996667741545416
  const a0 = 1 + k / shelfQ + k * k
  const shelf: Biquad = {
    b0: (vh + (vb * k) / shelfQ + k * k) / a0,
    b1: (2 * (k * k - vh)) / a0,
    b2: (vh - (vb * k) / shelfQ + k * k) / a0,
    a1: (2 * (k * k - 1)) / a0,
    a2: (1 - k / shelfQ + k * k) / a0,
  }
  // Stage 2 — RLB high-pass.
  const passF0 = 38.13547087602444
  const passQ = 0.5003270373238773
  const p = Math.tan((Math.PI * passF0) / rate)
  const d0 = 1 + p / passQ + p * p
  const highpass: Biquad = {
    b0: 1,
    b1: -2,
    b2: 1,
    a1: (2 * (p * p - 1)) / d0,
    a2: (1 - p / passQ + p * p) / d0,
  }
  return { shelf, highpass }
}

/** Sum of squared K-weighted samples per hop, for the first `hops` hops of one channel. */
function hopEnergies(
  channel: ArrayLike<number>,
  filters: { shelf: Biquad; highpass: Biquad },
  hop: number,
  hops: number,
): Float64Array {
  const { shelf, highpass } = filters
  const out = new Float64Array(hops)
  const frames = Math.min(channel.length, hops * hop)
  let shelfA = 0
  let shelfB = 0
  let passA = 0
  let passB = 0
  let bucket = 0
  let sum = 0
  let inBucket = 0
  for (let index = 0; index < frames; index += 1) {
    const x = channel[index] ?? 0
    // Transposed direct form II for both stages; state is per channel.
    const y1 = shelf.b0 * x + shelfA
    shelfA = shelf.b1 * x - shelf.a1 * y1 + shelfB
    shelfB = shelf.b2 * x - shelf.a2 * y1
    const y2 = highpass.b0 * y1 + passA
    passA = highpass.b1 * y1 - highpass.a1 * y2 + passB
    passB = highpass.b2 * y1 - highpass.a2 * y2
    sum += y2 * y2
    inBucket += 1
    if (inBucket === hop) {
      out[bucket] = sum
      bucket += 1
      sum = 0
      inBucket = 0
    }
  }
  return out
}

/** BS.1770 loudness of a mean-square power: -0.691 + 10 log10(z). */
const loudnessOf = (power: number): number =>
  power > 0 ? LUFS_OFFSET + 10 * Math.log10(power) : Number.NEGATIVE_INFINITY

/** Mean power of a selected set of blocks, or NaN when none are selected. */
function meanPower(powers: Float64Array, keep: (index: number) => boolean): number {
  let sum = 0
  let count = 0
  for (let index = 0; index < powers.length; index += 1) {
    if (!keep(index)) continue
    sum += powers[index] ?? 0
    count += 1
  }
  return count > 0 ? sum / count : Number.NaN
}

/** Linear-interpolated percentile of an ascending array, `fraction` in 0..1. */
function percentile(sorted: Float64Array, fraction: number): number {
  if (sorted.length === 0) return Number.NaN
  if (sorted.length === 1) return sorted[0] ?? Number.NaN
  const position = (sorted.length - 1) * fraction
  const low = Math.floor(position)
  const high = Math.min(sorted.length - 1, low + 1)
  const weight = position - low
  return (sorted[low] ?? 0) + ((sorted[high] ?? 0) - (sorted[low] ?? 0)) * weight
}

/** Modified Bessel function of the first kind, order 0 — the Kaiser window's own function. */
function besselI0(x: number): number {
  let sum = 1
  let term = 1
  const half = x / 2
  for (let k = 1; k < 50; k += 1) {
    term *= (half / k) * (half / k)
    sum += term
    if (term < sum * 1e-12) break
  }
  return sum
}

let phasesCache: Float64Array[] | null = null

/**
 * Polyphase interpolation kernels for phases 1..OVERSAMPLE-1 (phase 0 is the stored sample).
 * Each kernel has `2 * TRUE_PEAK_HALF_TAPS + 1` taps, indexed from `d = -half` to `+half`, and is
 * normalised so DC passes at unity on every phase.
 */
function truePeakPhases(): Float64Array[] {
  if (phasesCache) return phasesCache
  const half = TRUE_PEAK_HALF_TAPS
  const reach = half * OVERSAMPLE
  const norm = besselI0(TRUE_PEAK_BETA)
  const phases: Float64Array[] = []
  for (let phase = 1; phase < OVERSAMPLE; phase += 1) {
    const taps = new Float64Array(half * 2 + 1)
    let sum = 0
    for (let d = -half; d <= half; d += 1) {
      const offset = d * OVERSAMPLE + phase
      if (Math.abs(offset) > reach) continue
      // Position in source samples: d + phase/OVERSAMPLE.
      const u = offset / OVERSAMPLE
      const sinc = u === 0 ? 1 : Math.sin(Math.PI * u) / (Math.PI * u)
      const ratio = offset / reach
      const window = besselI0(TRUE_PEAK_BETA * Math.sqrt(Math.max(0, 1 - ratio * ratio))) / norm
      const value = sinc * window
      taps[d + half] = value
      sum += value
    }
    if (sum !== 0) for (let index = 0; index < taps.length; index += 1) taps[index] = (taps[index] ?? 0) / sum
    phases.push(taps)
  }
  phasesCache = phases
  return phases
}

/** Largest interpolated magnitude one phase sees in one channel. */
function phasePeak(channel: ArrayLike<number>, taps: Float64Array, half: number): number {
  const length = channel.length
  const span = half * 2 + 1
  let peak = 0
  for (let n = 0; n < length; n += 1) {
    let y = 0
    if (n >= half && n + half < length) {
      const base = n - half
      for (let k = 0; k < span; k += 1) {
        y += channel[base + k]! * taps[k]!
      }
    } else {
      for (let k = 0; k < span; k += 1) {
        const index = n - half + k
        if (index < 0 || index >= length) continue
        y += (channel[index] ?? 0) * (taps[k] ?? 0)
      }
    }
    const magnitude = y < 0 ? -y : y
    if (magnitude > peak) peak = magnitude
  }
  return peak
}

/** Inter-sample peak of the used channels, never below the largest stored sample. */
function truePeakOf(channels: readonly ArrayLike<number>[], samplePeak: number): number {
  let peak = samplePeak
  for (const taps of truePeakPhases()) {
    for (const channel of channels) {
      const seen = phasePeak(channel, taps, TRUE_PEAK_HALF_TAPS)
      if (seen > peak) peak = seen
    }
  }
  return peak
}

const round2 = (value: number): number => Math.round(value * 100) / 100
const round3 = (value: number): number => Math.round(value * 1000) / 1000

/** A dB value rounded to two places, or null when the amplitude was zero. */
const toDb = (amplitude: number, round: (value: number) => number): number | null =>
  amplitude > 0 ? round(20 * Math.log10(amplitude)) : null

/**
 * Measure one decoded source.
 *
 * `channels` are the raw decoded samples (float, -1..1) at `sampleRate`; only the first two
 * channels are used. Nothing throws on odd input — an empty or silent source answers null fields.
 */
export function measureLoudness(
  channels: readonly ArrayLike<number>[],
  sampleRate: number,
): LoudnessReport {
  const rate = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 0
  const used = channels.slice(0, 2).filter((channel) => channel && channel.length >= 0)
  const frames = used.reduce((longest, channel) => Math.max(longest, channel.length), 0)
  const duration = rate > 0 ? frames / rate : 0
  const empty: LoudnessReport = {
    duration: round3(duration),
    sampleRate: rate,
    channels: used.length,
    integratedLufs: null,
    maxMomentaryLufs: null,
    maxShortTermLufs: null,
    loudnessRangeLu: null,
    truePeakDbtp: null,
    samplePeakDbfs: null,
  }
  if (!(rate > 0) || used.length === 0 || frames === 0) return empty

  // Peaks are read on the raw signal — true peak is not K-weighted.
  let samplePeak = 0
  for (const channel of used) {
    for (let index = 0; index < channel.length; index += 1) {
      const value = Math.abs(channel[index] ?? 0)
      if (value > samplePeak) samplePeak = value
    }
  }
  const truePeak = truePeakOf(used, samplePeak)
  const samplePeakDbfs = toDb(samplePeak, round2)
  const truePeakDbtp = toDb(truePeak, round2)

  const hop = Math.max(1, Math.round(rate * HOP_SECONDS))
  const hops = Math.floor(frames / hop)
  const momentaryHops = Math.round(MOMENTARY_SECONDS / HOP_SECONDS)
  const shortTermHops = Math.round(SHORT_TERM_SECONDS / HOP_SECONDS)
  if (hops < momentaryHops) {
    return { ...empty, samplePeakDbfs, truePeakDbtp }
  }

  // Hop energies summed over channels; channel weights are 1.0 for left and right.
  const filters = kWeighting(rate)
  const hopEnergy = new Float64Array(hops)
  for (const channel of used) {
    const energies = hopEnergies(channel, filters, hop, hops)
    for (let index = 0; index < hops; index += 1) hopEnergy[index] = (hopEnergy[index] ?? 0) + (energies[index] ?? 0)
  }

  /** Sliding mean-square powers over `windowHops` hops, one entry per hop-advanced window. */
  const windowPowers = (windowHops: number): Float64Array => {
    const count = hops - windowHops + 1
    const powers = new Float64Array(Math.max(0, count))
    if (count <= 0) return powers
    const divisor = windowHops * hop
    let running = 0
    for (let index = 0; index < windowHops; index += 1) running += hopEnergy[index] ?? 0
    powers[0] = running / divisor
    for (let start = 1; start < count; start += 1) {
      running += (hopEnergy[start + windowHops - 1] ?? 0) - (hopEnergy[start - 1] ?? 0)
      powers[start] = running / divisor
    }
    return powers
  }

  // Programme loudness: absolute gate, then the relative gate measured on what survived.
  const momentary = windowPowers(momentaryHops)
  let maxMomentary: number | null = null
  for (let index = 0; index < momentary.length; index += 1) {
    const lufs = loudnessOf(momentary[index] ?? 0)
    if (Number.isFinite(lufs) && (maxMomentary === null || lufs > maxMomentary)) maxMomentary = lufs
  }
  const absoluteGate = (index: number): boolean =>
    loudnessOf(momentary[index] ?? 0) > ABSOLUTE_GATE_LUFS
  const ungatedPower = meanPower(momentary, absoluteGate)
  let integratedLufs: number | null = null
  if (Number.isFinite(ungatedPower)) {
    const relativeThreshold = loudnessOf(ungatedPower) - RELATIVE_GATE_LU
    const threshold = Math.max(ABSOLUTE_GATE_LUFS, relativeThreshold)
    const gatedPower = meanPower(momentary, (index) => loudnessOf(momentary[index] ?? 0) > threshold)
    if (Number.isFinite(gatedPower)) integratedLufs = loudnessOf(gatedPower)
  }

  // Short-term windows: the loudest 3 s, and the gated 10th–95th percentile span (LRA).
  let maxShortTerm: number | null = null
  let loudnessRangeLu: number | null = null
  if (hops >= shortTermHops) {
    const shortTerm = windowPowers(shortTermHops)
    const values: number[] = []
    for (let index = 0; index < shortTerm.length; index += 1) {
      const lufs = loudnessOf(shortTerm[index] ?? 0)
      if (!Number.isFinite(lufs)) continue
      if (maxShortTerm === null || lufs > maxShortTerm) maxShortTerm = lufs
      if (lufs > ABSOLUTE_GATE_LUFS) values.push(lufs)
    }
    if (values.length > 0) {
      const powers = shortTerm
      const ungated = meanPower(powers, (index) => loudnessOf(powers[index] ?? 0) > ABSOLUTE_GATE_LUFS)
      const threshold = Math.max(ABSOLUTE_GATE_LUFS, loudnessOf(ungated) - RANGE_GATE_LU)
      const kept = values.filter((lufs) => lufs > threshold)
      const sorted = Float64Array.from(kept).sort()
      if (sorted.length > 0) {
        loudnessRangeLu = percentile(sorted, 0.95) - percentile(sorted, 0.1)
      }
    }
  }

  return {
    duration: round3(duration),
    sampleRate: rate,
    channels: used.length,
    integratedLufs: integratedLufs === null ? null : round2(integratedLufs),
    maxMomentaryLufs: maxMomentary === null ? null : round2(maxMomentary),
    maxShortTermLufs: maxShortTerm === null ? null : round2(maxShortTerm),
    loudnessRangeLu: loudnessRangeLu === null ? null : round2(loudnessRangeLu),
    truePeakDbtp,
    samplePeakDbfs,
  }
}

/**
 * Gated programme loudness of a mix that arrives in pieces — the exporter measures one rendered
 * chunk at a time, so the whole mix never has to exist in memory.
 *
 * Same BS.1770 maths as `measureLoudness`, with the filter memory and gate blocks carried across
 * `add` calls: any slicing of a signal reads the same integrated loudness as measuring it whole.
 */
export class LoudnessMeter {
  private readonly hop: number
  private readonly momentaryHops: number
  private readonly filters: { shelf: Biquad; highpass: Biquad }
  /** Filter memory per channel: shelfA, shelfB, passA, passB. */
  private readonly memory = new Float64Array(8)
  private readonly windowEnergy: Float64Array
  private windowFilled = 0
  private windowCursor = 0
  private bucketFrames = 0
  private bucketSum = 0
  private readonly blockPowers: number[] = []

  constructor(sampleRate: number) {
    const rate = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 48_000
    this.filters = kWeighting(rate)
    this.hop = Math.max(1, Math.round(rate * HOP_SECONDS))
    this.momentaryHops = Math.round(MOMENTARY_SECONDS / HOP_SECONDS)
    this.windowEnergy = new Float64Array(this.momentaryHops)
  }

  /** Add the next piece of the mix, one array per channel. Only the first two channels count. */
  add(channels: readonly ArrayLike<number>[]): void {
    const used = channels.slice(0, 2)
    if (used.length === 0) return
    const frames = used.reduce((longest, channel) => Math.max(longest, channel.length), 0)
    const { shelf, highpass } = this.filters
    const memory = this.memory
    for (let index = 0; index < frames; index += 1) {
      for (let channel = 0; channel < used.length; channel += 1) {
        const x = used[channel]?.[index] ?? 0
        const base = channel * 4
        const y1 = shelf.b0 * x + memory[base]!
        memory[base] = shelf.b1 * x - shelf.a1 * y1 + memory[base + 1]!
        memory[base + 1] = shelf.b2 * x - shelf.a2 * y1
        const y2 = highpass.b0 * y1 + memory[base + 2]!
        memory[base + 2] = highpass.b1 * y1 - highpass.a1 * y2 + memory[base + 3]!
        memory[base + 3] = highpass.b2 * y1 - highpass.a2 * y2
        this.bucketSum += y2 * y2
      }
      this.bucketFrames += 1
      if (this.bucketFrames === this.hop) {
        this.pushHop(this.bucketSum)
        this.bucketSum = 0
        this.bucketFrames = 0
      }
    }
  }

  private pushHop(energy: number): void {
    this.windowEnergy[this.windowCursor] = energy
    this.windowCursor = (this.windowCursor + 1) % this.momentaryHops
    if (this.windowFilled < this.momentaryHops) this.windowFilled += 1
    if (this.windowFilled < this.momentaryHops) return
    let sum = 0
    for (let index = 0; index < this.windowEnergy.length; index += 1) sum += this.windowEnergy[index]!
    this.blockPowers.push(sum / (this.momentaryHops * this.hop))
  }

  /** Gated programme loudness (LUFS) measured so far; null until one full block exists. */
  integratedLufs(): number | null {
    if (this.blockPowers.length === 0) return null
    let ungatedSum = 0
    let ungatedCount = 0
    for (const power of this.blockPowers) {
      if (loudnessOf(power) > ABSOLUTE_GATE_LUFS) {
        ungatedSum += power
        ungatedCount += 1
      }
    }
    if (ungatedCount === 0) return null
    const threshold = Math.max(
      ABSOLUTE_GATE_LUFS,
      loudnessOf(ungatedSum / ungatedCount) - RELATIVE_GATE_LU,
    )
    let gatedSum = 0
    let gatedCount = 0
    for (const power of this.blockPowers) {
      if (loudnessOf(power) > threshold) {
        gatedSum += power
        gatedCount += 1
      }
    }
    if (gatedCount === 0) return null
    return round2(loudnessOf(gatedSum / gatedCount))
  }
}
