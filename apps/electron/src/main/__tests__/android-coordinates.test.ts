import { describe, expect, it } from 'bun:test'
import { logicalToPicture } from '../android-pane-manager'

/**
 * The conversion that can silently double-scale.
 *
 * The control message declares its own space (`videoWidth × videoHeight`) and the phone maps that
 * onto the real screen. If the numbers were ever sent in one space while that size named another,
 * every point would be scaled twice — a tiny error that grows towards the bottom and looks like a
 * slightly-off tap rather than a bug.
 */
describe('logicalToPicture', () => {
  // Measured on a Huawei LYA-AL00: 1080×2340 panel, density 480 → 360×780 logical, encoder 360×776.
  const session = { width: 360, height: 776, logicalWidth: 360, logicalHeight: 780 }

  it('maps the logical screen onto the picture it was encoded at', () => {
    expect(logicalToPicture(0, 0, session)).toEqual({ x: 0, y: 0 })
    expect(logicalToPicture(360, 780, session)).toEqual({ x: 360, y: 776 })
  })

  it('is the inverse of the encoder alignment, not a second application of it', () => {
    // 780 rows arrived as 776: the last logical row is the last picture row, not 776 × (776/780).
    expect(logicalToPicture(0, 780, session).y).toBe(776)
    // Halfway is halfway, in either space.
    expect(logicalToPicture(0, 390, session).y).toBe(388)
  })

  it('is the identity when the picture and the screen agree', () => {
    const square = { width: 360, height: 780, logicalWidth: 360, logicalHeight: 780 }
    expect(logicalToPicture(123, 456, square)).toEqual({ x: 123, y: 456 })
  })

  it('does not divide by a missing logical size', () => {
    // A session whose metrics were not read yet must not produce NaN or Infinity.
    const unknown = { width: 360, height: 776, logicalWidth: 0, logicalHeight: 0 }
    expect(logicalToPicture(100, 200, unknown)).toEqual({ x: 100, y: 200 })
  })
})
