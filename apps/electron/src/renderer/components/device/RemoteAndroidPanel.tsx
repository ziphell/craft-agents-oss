/**
 * The phone overlay.
 *
 * Same treatment the remote browser gets: a fullscreen layer over the app, portalled to `body`,
 * with the window's own caption buttons stepping aside while it is up (the counted request every
 * overlay makes). The viewer inside owns the stream's lifetime, so closing this is what stops it.
 */

import { useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useAtomValue, useSetAtom } from 'jotai'
import { releaseWindowControlsHidden, requestWindowControlsHidden, usePlatform } from '@craft-agent/ui'
import { androidViewOpenAtom, closeAndroidViewAtom } from '@/atoms/android-pane'
import { focusedSessionIdAtom } from '@/atoms/panel-stack'
import { sessionAtomFamily } from '@/atoms/sessions'
import { AndroidStreamViewer } from './AndroidStreamViewer'

export function RemoteAndroidPanel() {
  const isOpen = useAtomValue(androidViewOpenAtom)
  const close = useSetAtom(closeAndroidViewAtom)
  const { onSetTrafficLightsVisible } = usePlatform()

  // The phone belongs to the focused conversation, like its browser window: switching chats
  // switches which phone this pane shows, rather than leaving the last chat's phone on screen.
  const sessionId = useAtomValue(focusedSessionIdAtom)
  const session = useAtomValue(sessionAtomFamily(sessionId ?? ''))

  // The platform actions object is rebuilt whenever App's callbacks change identity, so the ask is
  // read through a ref and the effect keys off `isOpen` alone — the same reason the overlay base
  // does it: an identity change mid-overlay would flash the caption buttons.
  const setTrafficLightsVisible = useRef(onSetTrafficLightsVisible)
  useEffect(() => {
    setTrafficLightsVisible.current = onSetTrafficLightsVisible
  }, [onSetTrafficLightsVisible])

  useLayoutEffect(() => {
    if (!isOpen) return
    if (requestWindowControlsHidden()) setTrafficLightsVisible.current?.(false)
    return () => {
      if (releaseWindowControlsHidden()) setTrafficLightsVisible.current?.(true)
    }
  }, [isOpen])

  if (!isOpen) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col bg-black">
      <AndroidStreamViewer
        onClose={close}
        sessionId={sessionId}
        serial={sessionId ? session?.androidSerial ?? null : null}
      />
    </div>,
    document.body,
  )
}
