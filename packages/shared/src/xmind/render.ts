/**
 * The renderer seam: who draws a `.xmind` when a tool asks for a picture.
 *
 * A mind map is drawn by `simple-mind-map`, which needs a DOM. The tool body runs wherever the
 * conversation runs — the desktop's main process, a hub's server — so it cannot own a window. This
 * module is the one answer both hosts install, the same way `officePageCapture` answers "draw me
 * page 3": the command asks, the process that owns a renderer draws, and the bytes come back.
 *
 * - **Desktop**: `apps/electron/src/main/index.ts` installs `renderXmindPoster`, the hidden window
 *   the creations posters already use.
 * - **Hub**: `packages/server/src/xmind-capture.ts` installs a spawn of the staged launcher
 *   (`craft-headless-export --xmind …`), because Playwright cannot run inside the hub process.
 *
 * Uninstalled is a legitimate state: `xmind_tool render` then refuses in words instead of failing
 * somewhere deeper.
 */

/** What a renderer is asked for: the workbook, and the sheet to draw when it is not the first. */
export interface XmindRenderRequest {
  /** Where the workbook lives — a hub's launcher reads it from disk. */
  path: string
  /** The same file's bytes, already read by the caller. */
  bytes: Uint8Array
  sheet?: string
}

/** A PNG of the workbook's cover, or null when the editor drew nothing. */
export type XmindRender = (request: XmindRenderRequest) => Promise<Uint8Array | null>

let installed: XmindRender | null = null

/** Install the host's renderer, or take it away with `null`. */
export function setXmindRender(render: XmindRender | null): void {
  installed = render
}

/** The renderer this host installed, or null when it has none. */
export function xmindRender(): XmindRender | null {
  return installed
}
