/**
 * Tests for the window-bounds fitting rules.
 *
 * The rules are arithmetic over rectangles — the caller reads the displays — so these run with no
 * Electron window at all: the numbers below are the DIP work areas the real `screen` would report.
 */
import { describe, it, expect } from 'bun:test'
import {
  bestWorkAreaFor,
  clampOversizedWindow,
  fitBoundsToWorkAreas,
  intersectionArea,
} from '../window-bounds'

/** The laptop the app was last quit on, on the left. */
const LAPTOP = { x: 0, y: 0, width: 1102, height: 827 }
/** A second screen to its right, whose scale made the DIP space narrower. */
const SECOND = { x: 1102, y: 0, width: 1706, height: 960 }

describe('window bounds', () => {
  it('leaves a window that already fits its display exactly where it was', () => {
    const bounds = { x: 120, y: 80, width: 900, height: 700 }
    expect(fitBoundsToWorkAreas(bounds, [LAPTOP], LAPTOP)).toEqual(bounds)
  })

  it('shrinks a window larger than the display to the work area', () => {
    // A rectangle saved on a wider display, restored on this one.
    const bounds = { x: 603, y: 378, width: 1441, height: 912 }
    expect(fitBoundsToWorkAreas(bounds, [LAPTOP], LAPTOP)).toEqual({
      x: 0,
      y: 0,
      width: 1102,
      height: 827,
    })
  })

  it('moves a window that hangs off the edge back inside, keeping its corner where it can', () => {
    const bounds = { x: 700, y: 500, width: 1101, height: 778 }
    const fitted = fitBoundsToWorkAreas(bounds, [LAPTOP], LAPTOP)
    expect(fitted).toEqual({ x: 1, y: 49, width: 1101, height: 778 })
    expect(fitted.x + fitted.width).toBeLessThanOrEqual(LAPTOP.x + LAPTOP.width)
    expect(fitted.y + fitted.height).toBeLessThanOrEqual(LAPTOP.y + LAPTOP.height)
  })

  it('brings a window from a display that is gone onto the primary one, centered', () => {
    // Saved on a screen to the right that this launch does not have.
    const bounds = { x: 1200, y: 40, width: 1000, height: 700 }
    const fitted = fitBoundsToWorkAreas(bounds, [LAPTOP], LAPTOP)
    expect(fitted).toEqual({
      x: Math.round((LAPTOP.width - 1000) / 2),
      y: Math.round((LAPTOP.height - 700) / 2),
      width: 1000,
      height: 700,
    })
  })

  it('belongs to the display it covers most of, not the first one in the list', () => {
    const mostlyLeft = { x: 800, y: 100, width: 400, height: 400 }
    expect(bestWorkAreaFor(mostlyLeft, [LAPTOP, SECOND], LAPTOP)).toBe(LAPTOP)
    const mostlyRight = { x: 1200, y: 100, width: 900, height: 400 }
    expect(bestWorkAreaFor(mostlyRight, [LAPTOP, SECOND], LAPTOP)).toBe(SECOND)
  })

  it('fits a window that straddles two displays wholly onto the one it belongs to', () => {
    const straddling = { x: 1000, y: 100, width: 900, height: 700 }
    const fitted = fitBoundsToWorkAreas(straddling, [LAPTOP, SECOND], LAPTOP)
    // It covers more of the second display (800 of 900 px), so it is placed there, in full.
    expect(fitted.width).toBe(900)
    expect(fitted.x).toBeGreaterThanOrEqual(SECOND.x)
    expect(fitted.x + fitted.width).toBeLessThanOrEqual(SECOND.x + SECOND.width)
  })

  it('turns a missing or nonsense size into the display size', () => {
    const fitted = fitBoundsToWorkAreas({ x: 10, y: 10, width: 0, height: 0 }, [LAPTOP], LAPTOP)
    expect(fitted).toEqual({ x: 0, y: 0, width: LAPTOP.width, height: LAPTOP.height })
  })

  it('respects the window’s own floor, so the window cannot grow back past the edge', () => {
    // A rectangle smaller than the window's min size: the window would grow, and growing from a
    // clamped corner would put its right/bottom edge past the display.
    const fitted = fitBoundsToWorkAreas(
      { x: 1000, y: 700, width: 200, height: 150 },
      [LAPTOP],
      LAPTOP,
      { width: 800, height: 600 },
    )
    expect(fitted).toEqual({ x: 302, y: 227, width: 800, height: 600 })
  })

  it('measures how much two rectangles share', () => {
    expect(intersectionArea({ x: 0, y: 0, width: 100, height: 100 }, { x: 50, y: 50, width: 100, height: 100 })).toBe(2500)
    expect(intersectionArea({ x: 0, y: 0, width: 100, height: 100 }, { x: 200, y: 0, width: 100, height: 100 })).toBe(0)
  })

  /**
   * The clamp a **move** goes through, which is not a fit: spanning displays is the desktop's own
   * behaviour and a person doing it means it, so only the shape no move can mean is answered.
   */
  describe('clamping a window after a move', () => {
    const LEFT = { x: 0, y: 0, width: 1920, height: 1080 }
    const RIGHT = { x: 1920, y: 0, width: 1920, height: 1080 }

    it('answers for a window bigger than the whole desktop', () => {
      // What crossing the boundary between two displays of different scale can compound into: a
      // window with no edge left on any screen.
      const clamped = clampOversizedWindow({ x: 100, y: 50, width: 5800, height: 3200 }, [LEFT, RIGHT])
      // Capped to the desktop on both axes; the corner moves only as far as that cap requires.
      expect(clamped).toEqual({ x: 0, y: 0, width: 3840, height: 1080 })
    })

    it('keeps the axis that was right, so a window spanning two screens stays spanning them', () => {
      // Wide enough for both screens, too tall for any: only the height is repaired.
      const clamped = clampOversizedWindow({ x: 0, y: 40, width: 3000, height: 2000 }, [LEFT, RIGHT])
      expect(clamped).toEqual({ x: 0, y: 0, width: 3000, height: 1080 })
    })

    it('leaves a window spanning two displays alone', () => {
      // Wider than either screen, which is exactly what a drag across a boundary produces.
      const spanning = { x: 900, y: 100, width: 3000, height: 900 }
      expect(clampOversizedWindow(spanning, [LEFT, RIGHT])).toBeNull()
    })

    it('leaves a window that fits its display exactly alone', () => {
      const fits = { x: 0, y: 0, width: LAPTOP.width, height: LAPTOP.height }
      expect(clampOversizedWindow(fits, [LAPTOP])).toBeNull()
    })

    it('does nothing when no display is reported at all', () => {
      // Nothing to fit against: the OS's answer is the only one there is, and writing a rectangle
      // against a screen that does not exist is how a window ends up nowhere.
      expect(clampOversizedWindow({ x: 5000, y: 5000, width: 4000, height: 3000 }, [])).toBeNull()
    })
  })
})
