/**
 * Where a remembered window may be put, on the displays that exist right now.
 *
 * The window state file keeps a rectangle in the DIP space of whatever display the window was on
 * when the app last saved it. That space is not stable across a display change: a monitor unplugged,
 * an RDP session opened with fewer screens, or the same screen picking a different scale factor
 * leaves the saved rectangle somewhere that no longer exists — on Windows that is a window larger
 * than every screen (the default size was drawn for another scale) and positioned so that part of it
 * hangs off the edge. Nothing about that rectangle is a decision the person can make again, so it is
 * fitted here rather than restored as-is.
 *
 * Deliberately free of Electron imports: the rules are arithmetic over rectangles, and the caller
 * reads the displays (`screen.getAllDisplays`) and hands them in. That is what lets them be tested
 * without a window.
 */

/** A rectangle in DIPs — a display's work area, or a window's bounds. */
export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** How much of two rectangles is common, in square DIPs; 0 when they only touch or miss. */
export function intersectionArea(a: Rect, b: Rect): number {
  const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x))
  const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
  return width * height
}

/**
 * The display a saved window belongs to: the one it covers most of, and the fallback when it covers
 * none (the display it was on is gone).
 */
export function bestWorkAreaFor(bounds: Rect, workAreas: readonly Rect[], fallback: Rect): Rect {
  let best = fallback
  let bestArea = 0
  for (const area of workAreas) {
    const shared = intersectionArea(bounds, area)
    if (shared > bestArea) {
      best = area
      bestArea = shared
    }
  }
  return best
}

/** Whether a rectangle is wholly inside one of the displays — the case a fit leaves alone. */
export function boundsFitOnSomeDisplay(bounds: Rect, workAreas: readonly Rect[]): boolean {
  if (!isUsable(bounds)) return false
  return workAreas.some(
    (area) =>
      bounds.x >= area.x &&
      bounds.y >= area.y &&
      bounds.x + bounds.width <= area.x + area.width &&
      bounds.y + bounds.height <= area.y + area.height,
  )
}

/**
 * The bounds a window may be given: no bigger than the display it belongs to, and wholly inside it.
 *
 * A window that covers part of a display keeps the corner it had, moved just far enough to fit; one
 * that overlaps nothing is centered on the display it most likely came from (or the primary, when it
 * covered nothing at all). A saved size that is missing or nonsense becomes the display's own size —
 * a window with no width is not a smaller window, it is an invisible one.
 *
 * `minimum` is the window's own floor (its `minWidth`/`minHeight`): a rectangle smaller than that
 * cannot be applied, and the window would grow past the corner this placed — past the display edge —
 * if it were ignored.
 */
export function fitBoundsToWorkAreas(
  bounds: Rect,
  workAreas: readonly Rect[],
  fallback: Rect,
  minimum?: { width: number; height: number },
): Rect {
  const area = bestWorkAreaFor(bounds, workAreas, fallback)
  const width = fitSize(bounds.width, area.width, minimum?.width)
  const height = fitSize(bounds.height, area.height, minimum?.height)
  if (intersectionArea(bounds, area) > 0) {
    return {
      x: clamp(Math.round(bounds.x), area.x, area.x + area.width - width),
      y: clamp(Math.round(bounds.y), area.y, area.y + area.height - height),
      width,
      height,
    }
  }
  return {
    x: area.x + Math.round((area.width - width) / 2),
    y: area.y + Math.round((area.height - height) / 2),
    width,
    height,
  }
}

function fitSize(size: number, available: number, floor = 1): number {
  const least = Math.max(1, Number.isFinite(floor) ? Math.round(floor) : 1)
  const most = Math.max(least, available)
  if (!Number.isFinite(size) || size <= 0) return most
  return Math.min(Math.max(least, Math.round(size)), most)
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min
  return Math.min(Math.max(value, min), max)
}

function isUsable(bounds: Rect): boolean {
  return (
    Number.isFinite(bounds.x) &&
    Number.isFinite(bounds.y) &&
    Number.isFinite(bounds.width) &&
    Number.isFinite(bounds.height) &&
    bounds.width > 0 &&
    bounds.height > 0
  )
}
