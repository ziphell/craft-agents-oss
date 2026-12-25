import { describe, expect, test } from 'bun:test'
import {
  AUDIO_EFFECT_PRESETS,
  AUDIO_EFFECT_PRESET_IDS,
  audioEffectPresetOf,
  isNeutralAudioEffect,
  normalizeAudioEffect,
  resolveAudioEffect,
} from '../audio-effects.ts'

describe('audio tone — EQ and a compressor', () => {
  test('neutral means untouched, and missing values resolve to neutral', () => {
    expect(isNeutralAudioEffect(resolveAudioEffect())).toBe(true)
    expect(resolveAudioEffect({ bass: 3 })).toEqual({
      highpass: 0,
      lowpass: 0,
      bass: 3,
      mid: 0,
      treble: 0,
      compress: false,
      threshold: -24,
      ratio: 4,
      attack: 0.003,
      release: 0.25,
      normalize: false,
      denoise: false,
    })
    expect(isNeutralAudioEffect(resolveAudioEffect({ compress: true }))).toBe(false)
    expect(isNeutralAudioEffect(resolveAudioEffect({ normalize: true }))).toBe(false)
    expect(isNeutralAudioEffect(resolveAudioEffect({ denoise: true }))).toBe(false)
  })

  test('values are clamped to what a filter can hear', () => {
    const wide = resolveAudioEffect({ highpass: 9000, lowpass: 50, bass: 40, mid: -40, treble: 12 })
    expect(wide.highpass).toBe(500)
    expect(wide.lowpass).toBe(500)
    expect(wide.bass).toBe(12)
    expect(wide.mid).toBe(-12)
    expect(wide.treble).toBe(12)
    const high = resolveAudioEffect({ lowpass: 90000 })
    expect(high.lowpass).toBe(20000)
  })

  test('compressor parameters tune the compressor and switch it on', () => {
    const tuned = resolveAudioEffect({ threshold: -18, ratio: 8, attack: 0.01, release: 0.4 })
    expect(tuned.compress).toBe(true)
    expect(tuned.threshold).toBe(-18)
    expect(tuned.ratio).toBe(8)
    expect(tuned.attack).toBe(0.01)
    expect(tuned.release).toBe(0.4)
    expect(isNeutralAudioEffect(tuned)).toBe(false)

    const clamped = resolveAudioEffect({ threshold: -200, ratio: 90, attack: -1, release: 9 })
    expect(clamped.threshold).toBe(-60)
    expect(clamped.ratio).toBe(20)
    expect(clamped.attack).toBe(0)
    expect(clamped.release).toBe(2)

    // An explicit false wins over leftover parameters, so turning it off stays off.
    const off = resolveAudioEffect({ compress: false, ratio: 8 })
    expect(off.compress).toBe(false)
  })

  test('a hand-written tone drops neutral values, and an empty one is no tone', () => {
    expect(normalizeAudioEffect({ highpass: 0, bass: 0, mid: 2.5, treble: 0 })).toEqual({ mid: 2.5 })
    expect(normalizeAudioEffect({ highpass: 0, bass: 0, compress: false })).toBeUndefined()
    expect(normalizeAudioEffect({ highpass: 120, compress: true })).toEqual({
      highpass: 120,
      compress: true,
    })
    expect(normalizeAudioEffect({ normalize: true, denoise: true })).toEqual({
      normalize: true,
      denoise: true,
    })
    expect(normalizeAudioEffect({ lowpass: 0, ratio: 4, threshold: -24 })).toBeUndefined()
    expect(normalizeAudioEffect({ lowpass: 8000, ratio: 6, threshold: -18 })).toEqual({
      lowpass: 8000,
      threshold: -18,
      ratio: 6,
    })
    expect(normalizeAudioEffect({ compress: false, ratio: 6 })).toEqual({
      compress: false,
      ratio: 6,
    })
    expect(normalizeAudioEffect(null)).toBeUndefined()
  })

  test('presets round-trip through normalisation and read as custom once tweaked', () => {
    expect(audioEffectPresetOf(resolveAudioEffect())).toBeNull()
    for (const id of AUDIO_EFFECT_PRESET_IDS) {
      const preset = AUDIO_EFFECT_PRESETS[id]
      expect(audioEffectPresetOf(resolveAudioEffect(preset))).toBe(id)
      expect(resolveAudioEffect(normalizeAudioEffect(preset))).toEqual(resolveAudioEffect(preset))
    }
    const tweaked = { ...AUDIO_EFFECT_PRESETS.voice, treble: 6 }
    expect(audioEffectPresetOf(resolveAudioEffect(tweaked))).toBeNull()
  })
})
