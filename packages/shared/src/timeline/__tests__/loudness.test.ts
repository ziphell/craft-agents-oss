import { describe, expect, test } from 'bun:test'
import {
  judgeLoudnessTarget,
  kWeighting,
  LoudnessMeter,
  LOUDNESS_TOLERANCE_LU,
  measureLoudness,
} from '../loudness.ts'

const RATE = 48000

/** A sine at `amplitude` (peak, 0..1), `seconds` long. */
function sine(
  frequency: number,
  seconds: number,
  amplitude = 1,
  rate = RATE,
  phase = 0,
): Float32Array {
  const frames = Math.round(seconds * rate)
  const out = new Float32Array(frames)
  for (let index = 0; index < frames; index += 1) {
    out[index] = amplitude * Math.sin((2 * Math.PI * frequency * index) / rate + phase)
  }
  return out
}

const stereo = (mono: Float32Array): Float32Array[] => [mono, mono.slice()]
const peakAmp = (dbfs: number): number => 10 ** (dbfs / 20)

describe('loudness — BS.1770 programme loudness, true peak and range', () => {
  test('K-weighting at 48 kHz is the ITU table', () => {
    const { shelf, highpass } = kWeighting(48000)
    expect(shelf.b0).toBeCloseTo(1.53512485958697, 6)
    expect(shelf.b1).toBeCloseTo(-2.69169618940638, 6)
    expect(shelf.b2).toBeCloseTo(1.19839281085285, 6)
    expect(shelf.a1).toBeCloseTo(-1.69065929318241, 6)
    expect(shelf.a2).toBeCloseTo(0.73248077421585, 6)
    expect(highpass.b0).toBe(1)
    expect(highpass.b1).toBe(-2)
    expect(highpass.b2).toBe(1)
    expect(highpass.a1).toBeCloseTo(-1.99004745483398, 6)
    expect(highpass.a2).toBeCloseTo(0.99007225036621, 6)
  })

  test('a 997 Hz stereo sine at -23 dBFS reads -23 LUFS (EBU calibration)', () => {
    const report = measureLoudness(stereo(sine(997, 5, peakAmp(-23))), RATE)
    expect(report.integratedLufs).toBeCloseTo(-23.0, 1)
    expect(report.maxMomentaryLufs).toBeCloseTo(-23.0, 1)
    expect(report.maxShortTermLufs).toBeCloseTo(-23.0, 1)
    expect(report.samplePeakDbfs).toBeCloseTo(-23.0, 1)
    expect(report.truePeakDbtp).toBeCloseTo(-23.0, 1)
    expect(report.duration).toBe(5)
    expect(report.channels).toBe(2)
  })

  test('a full-scale 997 Hz sine in one channel reads about -3 LUFS', () => {
    const report = measureLoudness([sine(997, 3, 1)], RATE)
    expect(report.integratedLufs).toBeCloseTo(-3.01, 1)
    expect(report.channels).toBe(1)
  })

  test('silence has no loudness and no peaks', () => {
    const report = measureLoudness([new Float32Array(RATE), new Float32Array(RATE)], RATE)
    expect(report.integratedLufs).toBeNull()
    expect(report.maxMomentaryLufs).toBeNull()
    expect(report.maxShortTermLufs).toBeNull()
    expect(report.loudnessRangeLu).toBeNull()
    expect(report.truePeakDbtp).toBeNull()
    expect(report.samplePeakDbfs).toBeNull()
  })

  test('a quiet passage below the relative gate does not drag programme loudness down', () => {
    const loud = sine(997, 5, peakAmp(-23))
    const quiet = sine(997, 5, peakAmp(-40))
    const joined = new Float32Array(loud.length + quiet.length)
    joined.set(loud, 0)
    joined.set(quiet, loud.length)
    const report = measureLoudness(stereo(joined), RATE)
    // Ungated, the pair would sit near -25.9 LUFS; the relative gate keeps the loud part.
    expect(report.integratedLufs).toBeCloseTo(-23.0, 0)
    // The 3 s windows still see both levels, so the range spans the 17 LU gap.
    expect(report.loudnessRangeLu).toBeCloseTo(17, 0)
    expect(report.maxShortTermLufs).toBeCloseTo(-23.0, 1)
  })

  test('a very quiet passage is also dropped by the -20 LU range gate', () => {
    const loud = sine(997, 10, peakAmp(-23))
    const faint = sine(997, 10, peakAmp(-60))
    const joined = new Float32Array(loud.length + faint.length)
    joined.set(loud, 0)
    joined.set(faint, loud.length)
    const report = measureLoudness(stereo(joined), RATE)
    expect(report.integratedLufs).toBeCloseTo(-23.0, 0)
    // The -60 dBFS stretch is gone from the range; only windows straddling the join remain.
    expect(report.loudnessRangeLu ?? 0).toBeLessThan(6)
  })

  test('true peak finds the inter-sample peak the stored samples miss', () => {
    // fs/4 at 45°: every stored sample is ±0.7071 (-3.01 dBFS) while the wave itself reaches 1.0.
    const frames = RATE * 2
    const channel = new Float32Array(frames)
    for (let index = 0; index < frames; index += 1) {
      channel[index] = Math.sin((2 * Math.PI * (RATE / 4) * index) / RATE + Math.PI / 4)
    }
    const report = measureLoudness([channel], RATE)
    expect(report.samplePeakDbfs).toBeCloseTo(-3.01, 1)
    expect(report.truePeakDbtp).toBeCloseTo(0, 0)
    expect(report.truePeakDbtp ?? -99).toBeGreaterThan(-0.5)
  })

  test('true peak matches the sample peak for a low frequency sine', () => {
    const report = measureLoudness(stereo(sine(100, 2, peakAmp(-6))), RATE)
    expect(report.samplePeakDbfs).toBeCloseTo(-6, 1)
    expect(report.truePeakDbtp).toBeCloseTo(-6, 1)
  })

  test('sources shorter than one block report peaks but no loudness', () => {
    const report = measureLoudness(stereo(sine(997, 0.2, peakAmp(-12))), RATE)
    expect(report.integratedLufs).toBeNull()
    expect(report.maxMomentaryLufs).toBeNull()
    expect(report.samplePeakDbfs).toBeCloseTo(-12, 1)
  })

  test('empty input answers an empty report instead of throwing', () => {
    const report = measureLoudness([], RATE)
    expect(report.duration).toBe(0)
    expect(report.integratedLufs).toBeNull()
  })
})

describe('LoudnessMeter — streaming programme loudness', () => {
  const chunked = (channels: Float32Array[], frames: number): LoudnessMeter => {
    const meter = new LoudnessMeter(RATE)
    for (let start = 0; start < channels[0]!.length; start += frames) {
      meter.add(channels.map((channel) => channel.subarray(start, start + frames)))
    }
    return meter
  }

  test('adding a signal in pieces reads the same loudness as measuring it whole', () => {
    const signal = stereo(sine(997, 5, peakAmp(-23)))
    const whole = measureLoudness(signal, RATE).integratedLufs
    // Chunks deliberately not aligned to the 100 ms hop.
    const streamed = chunked(signal, Math.round(RATE * 0.37)).integratedLufs()
    expect(whole).toBeCloseTo(-23.0, 1)
    expect(streamed).toBeCloseTo(whole ?? 0, 1)
  })

  test('the relative gate holds across chunk boundaries', () => {
    const loud = sine(997, 5, peakAmp(-23))
    const quiet = sine(997, 5, peakAmp(-40))
    const joined = new Float32Array(loud.length + quiet.length)
    joined.set(loud, 0)
    joined.set(quiet, loud.length)
    const whole = measureLoudness(stereo(joined), RATE).integratedLufs
    const streamed = chunked(stereo(joined), RATE * 3).integratedLufs()
    expect(streamed).toBeCloseTo(whole ?? 0, 1)
    expect(streamed).toBeCloseTo(-23.0, 0)
  })

  test('short or silent input has no programme loudness', () => {
    expect(new LoudnessMeter(RATE).integratedLufs()).toBeNull()
    const short = new LoudnessMeter(RATE)
    short.add(stereo(sine(997, 0.2, peakAmp(-12))))
    expect(short.integratedLufs()).toBeNull()
    const silent = new LoudnessMeter(RATE)
    silent.add([new Float32Array(RATE), new Float32Array(RATE)])
    expect(silent.integratedLufs()).toBeNull()
  })
})

describe('judgeLoudnessTarget — measured loudness against its delivery target', () => {
  test('on target within ±0.5 LU, off target beyond it', () => {
    expect(judgeLoudnessTarget(-14, -14)).toEqual({
      target: -14,
      measured: -14,
      deviationLu: 0,
      withinTolerance: true,
    })
    expect(judgeLoudnessTarget(-14, -13.5).withinTolerance).toBe(true)
    expect(judgeLoudnessTarget(-14, -14.6)).toEqual({
      target: -14,
      measured: -14.6,
      deviationLu: -0.6,
      withinTolerance: false,
    })
    expect(judgeLoudnessTarget(-14, -13.4).deviationLu).toBe(0.6)
    expect(judgeLoudnessTarget(-14, -13.4).withinTolerance).toBe(false)
    // The tolerance is the shared constant the exporter and the tools quote.
    expect(LOUDNESS_TOLERANCE_LU).toBe(0.5)
  })

  test('nothing measurable (silence) is never on target', () => {
    expect(judgeLoudnessTarget(-14, null)).toEqual({
      target: -14,
      measured: null,
      deviationLu: null,
      withinTolerance: false,
    })
  })
})
