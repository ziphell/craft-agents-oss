/**
 * The frame an editing command should act on, for one window.
 *
 * A right click inside a preview opens the app's own menu, and that menu lives in the app's
 * document — so opening it takes focus out of the iframe. `webContents.cut()` / `copy()` /
 * `paste()` act on whichever frame is **focused**, which by then is the app's, and the text would
 * land in the wrong document.
 *
 * So the frame the click landed in is remembered here, and focused again immediately before the
 * command runs. Measured on a sandboxed `craft-local` page: with that step the paste lands in the
 * field that was clicked; without it, it lands in the app's own document.
 *
 * A `WeakMap` keyed by the window's `WebContents`: nothing to clean up when a window closes, and a
 * right click anywhere else forgets the last frame (`forgetEditableFrame`).
 */

import type { WebContents, WebFrameMain } from 'electron'

const remembered = new WeakMap<WebContents, WebFrameMain>()

/** The frame this window's next editing command should act on. */
export function rememberEditableFrame(contents: WebContents, frame: WebFrameMain): void {
  remembered.set(contents, frame)
}

/** This click was not in a preview's field: the next command belongs to the app's own document. */
export function forgetEditableFrame(contents: WebContents): void {
  remembered.delete(contents)
}

/** The frame remembered for this window, or null when the command belongs to the app. */
export function editableFrameFor(contents: WebContents): WebFrameMain | null {
  return remembered.get(contents) ?? null
}

/**
 * Run an editing command where the person last clicked.
 *
 * Both menus that offer cut/copy/paste — the app's own, and the browser's page menu — are drawn in
 * a document other than the one being edited, and opening either one moves focus away. So the frame
 * the click landed in is focused again first; its `activeElement` is still the field that was
 * clicked. Measured on a sandboxed `craft-local://` page (see `spike/frame-edit-probe.ts`).
 */
export async function runEditCommand(
  contents: WebContents,
  action: 'cut' | 'copy' | 'paste',
): Promise<void> {
  const frame = editableFrameFor(contents)
  if (frame) {
    await frame
      .executeJavaScript('(() => { const el = document.activeElement; if (el && el.focus) el.focus(); return true })()')
      .catch(() => undefined)
    forgetEditableFrame(contents)
  }
  if (action === 'cut') contents.cut()
  else if (action === 'copy') contents.copy()
  else contents.paste()
}
