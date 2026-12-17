/**
 * Installing a 剪映 / CapCut draft, from the tool layer.
 *
 * The draft JSON is pure shared code (`./jianying.ts`); the desktop editor's draft folder and its
 * scaffold are a machine concern, installed by the app. The tool layer has files but no app, so it
 * asks through this seam — the same shape `snapshot` and `export` use. A host with no installer
 * leaves it unset and the command refuses in words.
 */

export type TimelineJianyingFlavor = 'jianying' | 'capcut'

export interface TimelineJianyingRequest {
  draftName: string
  flavor: TimelineJianyingFlavor
  content: Record<string, unknown>
  meta: Record<string, unknown>
  /** Absolute source paths, and the file names they take inside the draft's `Resources/`. */
  media: Array<{ srcPath: string; destName: string }>
}

export interface TimelineJianyingResult {
  ok: boolean
  path?: string
  message?: string
}

export type TimelineJianyingHost = (request: TimelineJianyingRequest) => Promise<TimelineJianyingResult>

let installed: TimelineJianyingHost | null = null

/** Give the tools a way to install a draft, or take it away (`null`) on a host that cannot. */
export function setTimelineJianyingHost(host: TimelineJianyingHost | null): void {
  installed = host
}

/** The installer in force, or null when this host has none. */
export function timelineJianyingHost(): TimelineJianyingHost | null {
  return installed
}
