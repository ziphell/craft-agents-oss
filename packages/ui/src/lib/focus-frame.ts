/**
 * Hand keyboard focus to the page inside a frame.
 *
 * A preview frame runs in an opaque-origin sandbox, so the host cannot reach into its document —
 * but focusing the frame element (and its window when the browser allows it) lets the page receive
 * keys right away, with no click inside first. `preventScroll` keeps the focus call from moving the
 * overlay that holds the frame.
 */
export function focusFrame(frame: HTMLIFrameElement | null): void {
  if (!frame) return
  try {
    frame.focus({ preventScroll: true })
  } catch {
    try {
      frame.focus()
    } catch {
      /* a frame that cannot take focus leaves the keyboard where it was */
    }
  }
  try {
    frame.contentWindow?.focus()
  } catch {
    /* opaque-origin frames may refuse the window call; the element call above is the main path */
  }
}
