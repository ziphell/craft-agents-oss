/**
 * The sound's tone — a low-cut, a low-pass, three shelves and a compressor, applied to one clip's
 * own audio.
 *
 * This module holds the **shape and its numbers**: what a tone is, how it resolves, and where the
 * bands sit. The WebAudio nodes live in `audio-effects-web.ts`, because the shared package is also
 * compiled for Node (the agent), where `AudioNode` does not exist. Both the panel and the exporter
 * call the same chain builder, so what you hear is what is written.
 *
 * Nothing here normalises loudness — a person set the gain, and it stays set.
 */

export interface AudioEffect {
  /** Low-cut in Hz: rumble and handling noise below it disappear. 0 or omitted is off. */
  highpass?: number
  /** High-cut in Hz: hiss and harshness above it disappear. 0 or omitted is off. */
  lowpass?: number
  /** Low / mid / high gain in dB, -12..12. 0 is untouched. */
  bass?: number
  mid?: number
  treble?: number
  /** A compressor, to even out speech. Any compressor parameter also switches it on. */
  compress?: boolean
  /** Compressor threshold in dB, -60..0 (default -24). */
  threshold?: number
  /** Compressor ratio, 1..20 (default 4). */
  ratio?: number
  /** Compressor attack in seconds, 0..1 (default 0.003). */
  attack?: number
  /** Compressor release in seconds, 0..2 (default 0.25). */
  release?: number
  /** Bring the clip to a common RMS, so two recordings sit at the same level. */
  normalize?: boolean
  /** Gate steady hiss between sentences (a downward expander, not spectral repair). */
  denoise?: boolean
}

export interface ResolvedAudioEffect {
  highpass: number
  lowpass: number
  bass: number
  mid: number
  treble: number
  compress: boolean
  threshold: number
  ratio: number
  attack: number
  release: number
  normalize: boolean
  denoise: boolean
}

/** Compressor values when it is on; the same numbers the preview and the export share. */
export const AUDIO_COMPRESSOR = { threshold: -24, knee: 30, ratio: 4, attack: 0.003, release: 0.25 } as const

export const NEUTRAL_AUDIO_EFFECT: ResolvedAudioEffect = {
  highpass: 0,
  lowpass: 0,
  bass: 0,
  mid: 0,
  treble: 0,
  compress: false,
  threshold: AUDIO_COMPRESSOR.threshold,
  ratio: AUDIO_COMPRESSOR.ratio,
  attack: AUDIO_COMPRESSOR.attack,
  release: AUDIO_COMPRESSOR.release,
  normalize: false,
  denoise: false,
}

/** Where the three shelves sit. One place, so the preview and the export cannot disagree. */
export const AUDIO_BANDS = { low: 180, mid: 1200, high: 6000, midQ: 1 } as const

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const finite = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined

const COMPRESSOR_KEYS = ['threshold', 'ratio', 'attack', 'release'] as const
const COMPRESSOR_RANGES = {
  threshold: [-60, 0],
  ratio: [1, 20],
  attack: [0, 1],
  release: [0, 2],
} as const satisfies Record<(typeof COMPRESSOR_KEYS)[number], readonly [number, number]>

export function resolveAudioEffect(effect?: AudioEffect): ResolvedAudioEffect {
  if (!effect) return NEUTRAL_AUDIO_EFFECT
  const hasCompressorParam = COMPRESSOR_KEYS.some((key) => effect[key] !== undefined)
  return {
    highpass: effect.highpass ? clamp(effect.highpass, 20, 500) : 0,
    lowpass: effect.lowpass ? clamp(effect.lowpass, 500, 20000) : 0,
    bass: clamp(effect.bass ?? 0, -12, 12),
    mid: clamp(effect.mid ?? 0, -12, 12),
    treble: clamp(effect.treble ?? 0, -12, 12),
    compress: effect.compress === true || (effect.compress !== false && hasCompressorParam),
    threshold: clamp(effect.threshold ?? AUDIO_COMPRESSOR.threshold, ...COMPRESSOR_RANGES.threshold),
    ratio: clamp(effect.ratio ?? AUDIO_COMPRESSOR.ratio, ...COMPRESSOR_RANGES.ratio),
    attack: clamp(effect.attack ?? AUDIO_COMPRESSOR.attack, ...COMPRESSOR_RANGES.attack),
    release: clamp(effect.release ?? AUDIO_COMPRESSOR.release, ...COMPRESSOR_RANGES.release),
    normalize: effect.normalize === true,
    denoise: effect.denoise === true,
  }
}

export function isNeutralAudioEffect(effect: ResolvedAudioEffect): boolean {
  return (
    effect.highpass === 0 &&
    effect.lowpass === 0 &&
    effect.bass === 0 &&
    effect.mid === 0 &&
    effect.treble === 0 &&
    !effect.compress &&
    !effect.normalize &&
    !effect.denoise
  )
}

/**
 * One-tap tone presets — the common starting points a person picks before fine-tuning.
 *
 * Each one is a whole `AudioEffect`: applying it replaces the clip's tone, and the panel shows the
 * preset only while every resolved field still matches, so a manual tweak reads as custom.
 */
export const AUDIO_EFFECT_PRESETS = {
  voice: { highpass: 80, bass: -2, mid: 2, treble: 2, compress: true, normalize: true },
  music: { bass: 2, treble: 1, normalize: true },
  sfx: { highpass: 60, treble: 2, normalize: true },
} as const satisfies Record<string, AudioEffect>

export type AudioEffectPreset = keyof typeof AUDIO_EFFECT_PRESETS

export const AUDIO_EFFECT_PRESET_IDS = Object.keys(AUDIO_EFFECT_PRESETS) as AudioEffectPreset[]

const RESOLVED_KEYS = [
  'highpass',
  'lowpass',
  'bass',
  'mid',
  'treble',
  'compress',
  'threshold',
  'ratio',
  'attack',
  'release',
  'normalize',
  'denoise',
] as const satisfies readonly (keyof ResolvedAudioEffect)[]

/** Which preset the resolved tone is exactly, or null for a custom (or untouched) sound. */
export function audioEffectPresetOf(effect: ResolvedAudioEffect): AudioEffectPreset | null {
  for (const id of AUDIO_EFFECT_PRESET_IDS) {
    const preset = resolveAudioEffect(AUDIO_EFFECT_PRESETS[id])
    if (RESOLVED_KEYS.every((key) => preset[key] === effect[key])) return id
  }
  return null
}

/** A hand-written tone becomes a usable one; values at neutral are dropped. */
export function normalizeAudioEffect(raw: unknown): AudioEffect | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const value = raw as Record<string, unknown>
  const effect: AudioEffect = {}

  const highpass = finite(value.highpass)
  if (highpass !== undefined && highpass > 0) effect.highpass = clamp(highpass, 20, 500)
  const lowpass = finite(value.lowpass)
  if (lowpass !== undefined && lowpass > 0) effect.lowpass = clamp(lowpass, 500, 20000)
  for (const key of ['bass', 'mid', 'treble'] as const) {
    const gain = finite(value[key])
    if (gain !== undefined && gain !== 0) effect[key] = clamp(gain, -12, 12)
  }
  const parameters: Partial<Pick<AudioEffect, 'threshold' | 'ratio' | 'attack' | 'release'>> = {}
  for (const key of COMPRESSOR_KEYS) {
    const rawValue = finite(value[key])
    if (rawValue === undefined) continue
    const [min, max] = COMPRESSOR_RANGES[key]
    const clamped = clamp(rawValue, min, max)
    if (clamped !== AUDIO_COMPRESSOR[key]) parameters[key] = clamped
  }
  const hasParameters = Object.keys(parameters).length > 0
  if (value.compress === true) effect.compress = true
  else if (value.compress === false && hasParameters) effect.compress = false
  Object.assign(effect, parameters)
  if (value.normalize === true) effect.normalize = true
  if (value.denoise === true) effect.denoise = true
  return Object.keys(effect).length > 0 ? effect : undefined
}
