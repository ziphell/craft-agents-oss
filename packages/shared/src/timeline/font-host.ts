/**
 * Which font families the render host has installed.
 *
 * The timeline handler stays dependency-light, so it asks this seam instead of running OS font
 * enumeration itself. The desktop main process and the hub's render host fill it; a host that
 * cannot list fonts answers with `available: false` rather than pretending none are installed.
 */

export interface TimelineFontProbeResult {
  /** False when this host cannot enumerate fonts at all. */
  available: boolean
  /** Family names the host reports (as the OS exposes them). */
  families: string[]
  message?: string
}

export type TimelineFontProbe = () => Promise<TimelineFontProbeResult>

let installed: TimelineFontProbe | null = null

/** Give the tools a way to list installed font families, or take it away (`null`). */
export function setTimelineFontProbe(probe: TimelineFontProbe | null): void {
  installed = probe
}

/** The font probe in force, or null when this host has none. */
export function timelineFontProbe(): TimelineFontProbe | null {
  return installed
}
