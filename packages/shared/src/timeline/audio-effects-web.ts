/**
 * The WebAudio half of a clip's tone: a low-cut, three shelves, a low-pass and a compressor.
 *
 * Kept apart from `audio-effects.ts` because that module is compiled for Node too (the agent reads
 * the same document), where the WebAudio globals do not exist. The preview builds this chain once
 * per scheduled clip; the exporter builds it once per sound per chunk. Same numbers, same order.
 */

import { AUDIO_BANDS, AUDIO_COMPRESSOR, resolveAudioEffect, type AudioEffect } from './audio-effects.ts'

export interface AudioEffectChain {
  /** Feed the source in here. */
  input: AudioNode
  /** Connect this to the gain stage (or straight to the destination). */
  output: AudioNode
  /** Re-point every filter at a new tone. Cheap: no nodes are rebuilt. */
  update: (effect?: AudioEffect) => void
}

/** A transparent compressor setting used while `compress` is off. */
const COMPRESSOR_OFF = { threshold: 0, knee: 0, ratio: 1, attack: 0.003, release: 0.25 }

/**
 * Build the chain: low-cut, low shelf, mid peak, high shelf, low-pass, compressor. The compressor
 * is always present but transparent while switched off, so toggling never rebuilds the graph.
 */
export function createAudioEffectChain(
  context: BaseAudioContext,
  effect?: AudioEffect,
): AudioEffectChain {
  const highpass = context.createBiquadFilter()
  highpass.type = 'highpass'
  highpass.Q.value = 0.707

  const low = context.createBiquadFilter()
  low.type = 'lowshelf'
  low.frequency.value = AUDIO_BANDS.low

  const mid = context.createBiquadFilter()
  mid.type = 'peaking'
  mid.frequency.value = AUDIO_BANDS.mid
  mid.Q.value = AUDIO_BANDS.midQ

  const high = context.createBiquadFilter()
  high.type = 'highshelf'
  high.frequency.value = AUDIO_BANDS.high

  const lowpass = context.createBiquadFilter()
  lowpass.type = 'lowpass'
  lowpass.Q.value = 0.707

  const compressor = context.createDynamicsCompressor()

  highpass.connect(low)
  low.connect(mid)
  mid.connect(high)
  high.connect(lowpass)
  lowpass.connect(compressor)

  const update = (next?: AudioEffect) => {
    const value = resolveAudioEffect(next)
    // A filter at 20 Hz / above hearing is off, not bypassed: the frequency edge is silence to us.
    const nyquist = context.sampleRate > 0 ? context.sampleRate / 2 : 20000
    highpass.frequency.value = value.highpass > 0 ? Math.min(value.highpass, nyquist) : 20
    low.gain.value = value.bass
    mid.gain.value = value.mid
    high.gain.value = value.treble
    lowpass.frequency.value =
      value.lowpass > 0 ? Math.min(value.lowpass, nyquist) : Math.min(20000, nyquist)
    if (value.compress) {
      compressor.threshold.value = value.threshold
      compressor.knee.value = AUDIO_COMPRESSOR.knee
      compressor.ratio.value = value.ratio
      compressor.attack.value = value.attack
      compressor.release.value = value.release
    } else {
      compressor.threshold.value = COMPRESSOR_OFF.threshold
      compressor.knee.value = COMPRESSOR_OFF.knee
      compressor.ratio.value = COMPRESSOR_OFF.ratio
      compressor.attack.value = COMPRESSOR_OFF.attack
      compressor.release.value = COMPRESSOR_OFF.release
    }
  }
  update(effect)

  return { input: highpass, output: compressor, update }
}
