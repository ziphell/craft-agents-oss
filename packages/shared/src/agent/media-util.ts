/** Small shared formatting helpers for the media doors. */

/** A duration as a person reads it: `6.5s`, `1m 5s`. */
export function durationText(ms: number): string {
  const seconds = ms / 1000
  if (seconds < 60) return `${Number(seconds.toFixed(1))}s`
  const minutes = Math.floor(seconds / 60)
  const rest = Number((seconds - minutes * 60).toFixed(1))
  return rest === 0 ? `${minutes}m` : `${minutes}m ${rest}s`
}
