import { describe, expect, it } from 'bun:test'
import { logicalToDevice, logicalToPicture } from '../android-pane-manager'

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

/**
 * The third space, and the one that was missing.
 *
 * `dispatchGesture` draws in **device pixels**. The viewer, the tool and the manager all speak
 * logical ones. On the Huawei those numbers are one factor apart from the encoder's, which hid the
 * mistake; on the Xiaomi they differ by 2.75× and every accessibility tap landed near the top-left
 * corner (用户报告). Kept here because it is arithmetic nobody should have to re-derive.
 */
describe('logicalToDevice', () => {
  it('scales a logical point onto the real panel', () => {
    // Measured on the Xiaomi M2011J18C: 880×2640 panel at 440dpi → 320×960 logical.
    const xiaomi = { deviceWidth: 880, deviceHeight: 2640, logicalWidth: 320, logicalHeight: 960 }
    expect(logicalToDevice(0, 0, xiaomi)).toEqual({ x: 0, y: 0 })
    expect(logicalToDevice(160, 480, xiaomi)).toEqual({ x: 440, y: 1320 })
    expect(logicalToDevice(320, 960, xiaomi)).toEqual({ x: 880, y: 2640 })
  })

  it('is the identity when the panel and the logical screen agree', () => {
    const same = { deviceWidth: 320, deviceHeight: 960, logicalWidth: 320, logicalHeight: 960 }
    expect(logicalToDevice(123, 456, same)).toEqual({ x: 123, y: 456 })
  })

  it('does not divide by zero when the logical size is unknown', () => {
    const unknown = { deviceWidth: 880, deviceHeight: 2640, logicalWidth: 0, logicalHeight: 0 }
    expect(logicalToDevice(100, 200, unknown)).toEqual({ x: 100, y: 200 })
  })
})
