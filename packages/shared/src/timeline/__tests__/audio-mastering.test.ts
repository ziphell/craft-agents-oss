import { describe, expect, test } from 'bun:test'
import {
  MasteringMeter,
  audioRms,
  cachedMastered,
  clearMasteringCache,
  gateGainAt,
  gateWindowCurve,
  masteredChannels,
  masteringFingerprint,
  noiseGateCurve,
  normalizationGain,
} from '../audio-mastering.ts'

const constant = (value: number, seconds: number, sampleRate = 48000) =>
  new Float32Array(Math.round(seconds * sampleRate)).fill(value)

describe('mastering — even loudness and a noise gate', () => {
  test('RMS measures a constant source, and the normaliser aims at -18 dBFS', () => {
    expect(audioRms([constant(0.5, 1)])).toBeCloseTo(0.5, 4)
    expect(audioRms([constant(0, 1)])).toBe(0)
    // -18 dBFS ≈ 0.126; a source at 0.5 needs about -12 dB of make-up.
    expect(normalizationGain(0.5)).toBeCloseTo(0.2518, 3)
    // A silent source is left alone instead of boosted to noise.
    expect(normalizationGain(0)).toBe(1)
  })

  test('the gate closes on silence and opens on speech-level sound', () => {
    const sampleRate = 48000
    const silence = constant(0.001, 0.5, sampleRate)
    const speech = constant(0.2, 0.5, sampleRate)
    const channels = [new Float32Array([...silence, ...speech])]
    const curve = noiseGateCurve(channels, sampleRate)

    expect(gateGainAt(curve, 0.45)).toBeLessThan(0.5)
    expect(gateGainAt(curve, 0.9)).toBeGreaterThan(0.9)
  })

  test('a window curve has both ends and a value per sample', () => {
    const curve = noiseGateCurve([constant(0.2, 1)], 48000)
    const window = gateWindowCurve(curve, 0, 0.5, 0.5, 50)
    expect(window.length).toBe(26)
    expect(window[0]).toBeCloseTo(gateGainAt(curve, 0), 5)
    expect(window[window.length - 1]).toBeCloseTo(gateGainAt(curve, 0.5), 5)
  })

  test('the streaming meter matches the whole-buffer measurement chunk for chunk', () => {
    const sampleRate = 44100
    const frames = Math.round(1.234 * sampleRate)
    const left = new Float32Array(frames)
    const right = new Float32Array(frames)
    for (let index = 0; index < frames; index += 1) {
      const seconds = index / sampleRate
      const level = seconds < 0.4 ? 0.001 : seconds < 0.9 ? 0.25 : 0.02
      left[index] = Math.sin(2 * Math.PI * 330 * seconds) * level
      right[index] = Math.cos(2 * Math.PI * 550 * seconds) * level * 0.8
    }
    const expectedCurve = noiseGateCurve([left, right], sampleRate)
    const expectedRms = audioRms([left, right])

    for (const chunkFrames of [1, 137, 1024, 4096]) {
      const meter = new MasteringMeter(sampleRate)
      for (let start = 0; start < frames; start += chunkFrames) {
        const end = Math.min(frames, start + chunkFrames)
        meter.add([left.subarray(start, end), right.subarray(start, end)], start)
      }
      const { rms, gate } = meter.finish()
      expect(rms).toBeCloseTo(expectedRms, 10)
      expect(gate.length).toBe(expectedCurve.length)
      for (let index = 0; index < gate.length; index += 1) {
        expect(gate[index]).toBeCloseTo(expectedCurve[index]!, 6)
      }
    }
  })

  test('masteredChannels measures off-thread in chunks, matches the reference and caches by fingerprint', async () => {
    clearMasteringCache()
    const sampleRate = 44100
    const frames = Math.round(0.8 * sampleRate)
    const left = new Float32Array(frames)
    const right = new Float32Array(frames)
    for (let index = 0; index < frames; index += 1) {
      const seconds = index / sampleRate
      const level = seconds < 0.3 ? 0.001 : 0.22
      left[index] = Math.sin(2 * Math.PI * 330 * seconds) * level
      right[index] = Math.cos(2 * Math.PI * 550 * seconds) * level * 0.8
    }
    const key = masteringFingerprint({
      src: 'assets/voice.wav',
      size: '12345',
      modified: 'Tue, 01 Dec 2026 00:00:00 GMT',
      sampleRate,
      duration: 0.8,
      channels: 2,
    })
    const info = await masteredChannels(key, [left, right], sampleRate, {
      useWorker: false,
      chunkSeconds: 0.07,
    })
    expect(info.gain).toBeCloseTo(normalizationGain(audioRms([left, right])), 8)
    const expectedCurve = noiseGateCurve([left, right], sampleRate)
    expect(info.gate.length).toBe(expectedCurve.length)
    for (let index = 0; index < info.gate.length; index += 1) {
      expect(info.gate[index]).toBeCloseTo(expectedCurve[index]!, 6)
    }
    expect(cachedMastered(key)?.gain).toBe(info.gain)
    const second = await masteredChannels(key, [left, right], sampleRate, { useWorker: false })
    expect(second).toBe(info)
    // A different file version is a different key.
    const otherKey = masteringFingerprint({
      src: 'assets/voice.wav',
      size: '999',
      modified: 'Tue, 01 Dec 2026 00:00:00 GMT',
      sampleRate,
      duration: 0.8,
      channels: 2,
    })
    expect(otherKey).not.toBe(key)
    expect(cachedMastered(otherKey)).toBeUndefined()
    clearMasteringCache()
  })
})
