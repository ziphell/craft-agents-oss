import * as React from 'react'
import { readTimelineFrameSize } from '@craft-agent/shared/timeline/frame-size'

/**
 * The cut's frame size, as its player page reports it.
 *
 * The page runs in an opaque-origin frame, so its host cannot read the document's `settings` — the
 * page says once what shape its picture has, and the host holds it at that ratio. Only messages
 * coming from the frame being held are heard; a reload (a different page) starts over at `null`,
 * which lets the caller keep its own default until the first report.
 */
export function useTimelineFrameSize(
  iframeRef: React.RefObject<HTMLIFrameElement | null>,
  key?: string | null,
): { width: number; height: number } | null {
  const [size, setSize] = React.useState<{ width: number; height: number } | null>(null)

  React.useEffect(() => {
    setSize(null)
  }, [key])

  // Layout effect: the listener is in place before the frame's first script task can run, so a
  // player page that boots fast cannot report before anyone is listening.
  React.useLayoutEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return
      const reported = readTimelineFrameSize(event.data)
      if (!reported) return
      setSize((previous) =>
        previous && previous.width === reported.width && previous.height === reported.height
          ? previous
          : reported,
      )
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [iframeRef])

  return size
}
