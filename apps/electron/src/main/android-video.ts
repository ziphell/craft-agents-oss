/**
 * What a config packet says the picture is.
 *
 * scrcpy's stream header names a size once, at the start. After a rotation its encoder restarts
 * and the new size exists only in the new SPS — the picture's size, the control channel's
 * coordinate space and a recording's track size all have to be read from here. The pane manager
 * and the recorder ask the same question, so they ask it in one place.
 */

import { h264ParseConfiguration } from '@yume-chan/scrcpy'

/** The codec string WebCodecs and mp4 both understand, from the SPS's own bytes. */
export function codecString(
  profile: number | undefined,
  compatibility: number | undefined,
  level: number | undefined,
): string {
  if (
    typeof profile !== 'number' ||
    typeof compatibility !== 'number' ||
    typeof level !== 'number'
  ) {
    return 'avc1.42C020'
  }
  return (
    'avc1.' +
    [profile, compatibility, level]
      .map((value) => (value | 0).toString(16).padStart(2, '0').toUpperCase())
      .join('')
  )
}

export interface TrackConfig {
  width: number
  height: number
  codec: string
}

/**
 * Read the parameter sets a config packet carries.
 *
 * `null` for a packet with no usable SPS/PPS: callers then keep the last good description rather
 * than guessing a size.
 */
export function trackFromConfig(data: Uint8Array): TrackConfig | null {
  try {
    const parsed = h264ParseConfiguration(data)
    if (!(parsed.croppedWidth > 0) || !(parsed.croppedHeight > 0)) return null
    return {
      width: parsed.croppedWidth,
      height: parsed.croppedHeight,
      codec: codecString(parsed.profileIndex, parsed.constraintSet, parsed.levelIndex),
    }
  } catch {
    return null
  }
}
