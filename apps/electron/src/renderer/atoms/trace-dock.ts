/**
 * Whether the request trace is docked at the window's right edge.
 *
 * There is one dock, and it follows the **focused panel**: switching panels switches whose trace
 * is shown, so a second conversation can never silently steal — or leave behind — another's dock.
 * Which session that is comes from `focusedSessionIdAtom`, not from this atom.
 */

import { atom } from 'jotai'

export const traceDockOpenAtom = atom(false)
