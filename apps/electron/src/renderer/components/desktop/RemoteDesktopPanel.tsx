/**
 * The desktop overlay.
 *
 * Same treatment as the phone and remote-browser overlays: a fullscreen layer over the app,
 * portalled to `body`, with the window's caption buttons stepping aside while it is up. The
 * viewer inside owns the stream's lifetime, so closing this is what stops it.
 */

import { useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useAtomValue, useSetAtom } from 'jotai'
import { releaseWindowControlsHidden, requestWindowControlsHidden, usePlatform } from '@craft-agent/ui'
import { desktopViewOpenAtom, closeDesktopViewAtom } from '@/atoms/desktop-pane'
import { DesktopStreamViewer } from './DesktopStreamViewer'

export function RemoteDesktopPanel() {
  const isOpen = useAtomValue(desktopViewOpenAtom)
  const close = useSetAtom(closeDesktopViewAtom)
  const { onSetTrafficLightsVisible } = usePlatform()

  // The platform actions object is rebuilt whenever App's callbacks change identity, so the ask is
  // read through a ref and the effect keys off `isOpen` alone.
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
      <DesktopStreamViewer onClose={close} />
    </div>,
    document.body,
  )
}
