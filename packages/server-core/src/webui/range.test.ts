import { describe, expect, test } from 'bun:test'
import { parseByteRange } from './range'

describe('parseByteRange', () => {
  test('parses closed, open-ended and suffix single ranges', () => {
    expect(parseByteRange('bytes=2-5', 10)).toEqual({ start: 2, end: 5 })
    expect(parseByteRange('bytes=7-', 10)).toEqual({ start: 7, end: 9 })
    expect(parseByteRange('bytes=5-999', 10)).toEqual({ start: 5, end: 9 })
    expect(parseByteRange('bytes=-3', 10)).toEqual({ start: 7, end: 9 })
    expect(parseByteRange('bytes=-999', 10)).toEqual({ start: 0, end: 9 })
    expect(parseByteRange('BYTES=0-0', 10)).toEqual({ start: 0, end: 0 })
  })

  test('ignores absent, foreign and multi-range headers', () => {
    expect(parseByteRange(null, 10)).toBeNull()
    expect(parseByteRange('', 10)).toBeNull()
    expect(parseByteRange('items=0-1', 10)).toBeNull()
    expect(parseByteRange('bytes=0-1,4-5', 10)).toBeNull()
    expect(parseByteRange('bytes=abc', 10)).toBeNull()
    expect(parseByteRange('bytes=-', 10)).toBeNull()
  })

  test('flags unsatisfiable ranges', () => {
    expect(parseByteRange('bytes=10-', 10)).toBe('unsatisfiable')
    expect(parseByteRange('bytes=9-3', 10)).toBe('unsatisfiable')
    expect(parseByteRange('bytes=-0', 10)).toBe('unsatisfiable')
    expect(parseByteRange('bytes=0-', 0)).toBe('unsatisfiable')
  })
})
