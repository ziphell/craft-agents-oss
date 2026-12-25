import { describe, expect, test } from 'bun:test'
import { PeakLimiter } from '../peak-limiter.ts'

const RATE = 48000
const ceilingOf = (db: number): number => 10 ** (db / 20)

function sine(frequency: number, seconds: number, amplitude: number): Float32Array {
  const frames = Math.round(seconds * RATE)
  const out = new Float32Array(frames)
  for (let index = 0; index < frames; index += 1) {
    out[index] = amplitude * Math.sin((2 * Math.PI * frequency * index) / RATE)
  }
  return out
}

const stereo = (mono: Float32Array): Float32Array[] => [mono, mono.slice()]
const maxAbs = (channels: Float32Array[]): number =>
  channels.reduce(
    (peak, channel) => channel.reduce((seen, value) => Math.max(seen, Math.abs(value)), peak),
    0,
  )

describe('PeakLimiter — export peak ceiling', () => {
  test('a signal below the ceiling passes through untouched', () => {
    const channels = stereo(sine(440, 0.5, 0.5))
    const original = channels.map((channel) => channel.slice())
    new PeakLimiter(RATE).process(channels)
    for (let channel = 0; channel < channels.length; channel += 1) {
      for (let index = 0; index < channels[channel]!.length; index += 1) {
        expect(channels[channel]![index]).toBeCloseTo(original[channel]![index]!, 5)
      }
    }
  })

  test('a loud signal is held at the ceiling and still reaches it', () => {
    const ceiling = ceilingOf(-1)
    const channels = stereo(sine(220, 1, 1.6))
    new PeakLimiter(RATE).process(channels)
    expect(maxAbs(channels)).toBeLessThanOrEqual(ceiling + 1e-6)
    expect(maxAbs(channels)).toBeGreaterThan(ceiling * 0.98)
  })

  test('chunked limiting matches limiting the whole signal', () => {
    const whole = stereo(sine(220, 2, 1.8))
    new PeakLimiter(RATE).process(whole)
    const source = stereo(sine(220, 2, 1.8))
    const chunkFrames = Math.round(RATE * 0.7)
    const pieces: Float32Array[][] = []
    for (let start = 0; start < source[0]!.length; start += chunkFrames) {
      pieces.push(source.map((channel) => channel.slice(start, start + chunkFrames)))
    }
    const limiter = new PeakLimiter(RATE)
    for (const [index, piece] of pieces.entries()) limiter.process(piece, pieces[index + 1])
    // Stitch the processed pieces back together in order.
    const chunked = [new Float32Array(source[0]!.length), new Float32Array(source[0]!.length)]
    let offset = 0
    for (const piece of pieces) {
      for (let channel = 0; channel < source.length; channel += 1) {
        chunked[channel]!.set(piece[channel]!, offset)
      }
      offset += piece[0]!.length
    }
    for (let channel = 0; channel < source.length; channel += 1) {
      for (let index = 0; index < source[channel]!.length; index += 1) {
        expect(Math.abs(chunked[channel]![index]! - whole[channel]![index]!)).toBeLessThan(1e-5)
      }
    }
  })

  test('the ceiling option changes where limiting starts', () => {
    const channels = stereo(sine(220, 0.5, 0.7))
    new PeakLimiter(RATE, { ceilingDb: -6 }).process(channels)
    expect(maxAbs(channels)).toBeLessThanOrEqual(ceilingOf(-6) + 1e-6)
    expect(maxAbs(channels)).toBeGreaterThan(ceilingOf(-6) * 0.98)
  })
})
