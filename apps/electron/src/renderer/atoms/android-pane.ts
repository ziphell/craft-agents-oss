/**
 * Android pane atoms — whether the phone is up in this window.
 *
 * Deliberately tiny: unlike the browser pane there is no instance registry, because a machine has
 * one phone attached and the manager already serialises it behind a lease. All this needs to say
 * is "the overlay is open", and that survives nothing — a restart has no phone session to rejoin.
 */

import { atom } from 'jotai'

/** True while the phone overlay is up in this window. */
export const androidViewOpenAtom = atom(false)

/** Open it. The pane reports its own device state once it is up. */
export const openAndroidViewAtom = atom(null, (_get, set) => {
  set(androidViewOpenAtom, true)
})

/** Close it — the viewer stops the stream on the way out. */
export const closeAndroidViewAtom = atom(null, (_get, set) => {
  set(androidViewOpenAtom, false)
})
