/**
 * Tests for the window-bounds fitting rules.
 *
 * The rules are arithmetic over rectangles — the caller reads the displays — so these run with no
 * Electron window at all: the numbers below are the DIP work areas the real `screen` would report.
 */
import { describe, it, expect } from 'bun:test'
import {
  bestWorkAreaFor,
  boundsFitOnSomeDisplay,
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

  it('says whether a window fits somewhere, which is what a runtime change asks', () => {
    expect(boundsFitOnSomeDisplay({ x: 1200, y: 40, width: 800, height: 600 }, [LAPTOP, SECOND])).toBe(true)
    expect(boundsFitOnSomeDisplay({ x: 1200, y: 40, width: 800, height: 600 }, [LAPTOP])).toBe(false)
    // A window hanging over an edge fits nowhere, even though most of it is on a display.
    expect(boundsFitOnSomeDisplay({ x: 700, y: 500, width: 900, height: 600 }, [LAPTOP])).toBe(false)
    // Larger than every display.
    expect(boundsFitOnSomeDisplay({ x: 0, y: 0, width: 2000, height: 1000 }, [LAPTOP, SECOND])).toBe(false)
  })

  it('measures how much two rectangles share', () => {
    expect(intersectionArea({ x: 0, y: 0, width: 100, height: 100 }, { x: 50, y: 50, width: 100, height: 100 })).toBe(2500)
    expect(intersectionArea({ x: 0, y: 0, width: 100, height: 100 }, { x: 200, y: 0, width: 100, height: 100 })).toBe(0)
  })
})
