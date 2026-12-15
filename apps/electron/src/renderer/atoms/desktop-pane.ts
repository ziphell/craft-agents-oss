/**
 * Desktop pane atoms — whether this machine's desktop overlay is up in this window.
 *
 * Same shape as the phone pane: a single overlay flag, nothing persisted. Closing the pane stops
 * its stream and gives the desktop lease back.
 */

import { atom } from 'jotai'

/** True while the desktop overlay is up in this window. */
export const desktopViewOpenAtom = atom(false)

/** Open it. The viewer starts its stream once it is mounted. */
export const openDesktopViewAtom = atom(null, (_get, set) => {
  set(desktopViewOpenAtom, true)
})

/** Close it — the viewer stops the stream on the way out. */
export const closeDesktopViewAtom = atom(null, (_get, set) => {
  set(desktopViewOpenAtom, false)
})
