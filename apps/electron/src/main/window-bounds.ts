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

/**
 * The bounds a window may keep after a move, or `null` when its own are fine.
 *
 * A window is free to **span displays**: that is the desktop's own behaviour, and a person dragging
 * one across a boundary means it. So this is not a fit to one screen — the only shape a move cannot
 * mean is a window bigger than the **desktop itself**, every display together. That is what a
 * scale-factor change can compound into when a window crosses the boundary between two displays
 * that scale differently: the desktop rescales it once per crossing, the size multiplies, and the
 * window ends up with no edge left on screen to grab.
 *
 * Such a window is capped to the desktop — each axis on its own, so a width that was right is kept
 * — and pulled back inside it. Everything else is returned as `null`, so the caller writes nothing:
 * an ordinary drag, across screens or not, costs one comparison.
 */
export function clampOversizedWindow(
  bounds: Rect,
  workAreas: readonly Rect[],
  minimum?: { width: number; height: number },
): Rect | null {
  if (workAreas.length === 0) return null
  const desk = desktopArea(workAreas)
  if (bounds.width <= desk.width && bounds.height <= desk.height) return null
  const width = fitSize(bounds.width, desk.width, minimum?.width)
  const height = fitSize(bounds.height, desk.height, minimum?.height)
  return {
    x: clamp(Math.round(bounds.x), desk.x, desk.x + desk.width - width),
    y: clamp(Math.round(bounds.y), desk.y, desk.y + desk.height - height),
    width,
    height,
  }
}

/** The rectangle every display together covers — the desktop a window may occupy. */
function desktopArea(workAreas: readonly Rect[]): Rect {
  const left = Math.min(...workAreas.map((area) => area.x))
  const top = Math.min(...workAreas.map((area) => area.y))
  const right = Math.max(...workAreas.map((area) => area.x + area.width))
  const bottom = Math.max(...workAreas.map((area) => area.y + area.height))
  return { x: left, y: top, width: right - left, height: bottom - top }
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min
  return Math.min(Math.max(value, min), max)
}
