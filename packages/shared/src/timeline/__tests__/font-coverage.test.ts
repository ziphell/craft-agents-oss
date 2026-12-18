import { describe, expect, test } from 'bun:test'
import {
  describeMissingGlyphs,
  missingTextCodePoints,
  readFontCoverage,
} from '../font-coverage.ts'

/** A minimal TrueType file whose only table is a format-12 Unicode cmap. */
function syntheticFont(groups: Array<[number, number, number]>): Uint8Array {
  const subtable = 16 + groups.length * 12
  const cmapLength = 12 + subtable
  const bytes = new Uint8Array(28 + cmapLength)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, 0x00010000)
  view.setUint16(4, 1)
  bytes.set(new TextEncoder().encode('cmap'), 12)
  view.setUint32(20, 28)
  view.setUint32(24, cmapLength)
  // cmap header
  view.setUint16(28, 0)
  view.setUint16(30, 1)
  view.setUint16(32, 3)
  view.setUint16(34, 10)
  view.setUint32(36, 12)
  // format 12 subtable
  const sub = 40
  view.setUint16(sub, 12)
  view.setUint32(sub + 4, subtable)
  view.setUint32(sub + 12, groups.length)
  groups.forEach(([start, end, glyph], index) => {
    const at = sub + 16 + index * 12
    view.setUint32(at, start)
    view.setUint32(at + 4, end)
    view.setUint32(at + 8, glyph)
  })
  return bytes
}

describe('font cmap coverage', () => {
  const font = readFontCoverage(
    syntheticFont([
      [0x20, 0x7e, 1],
      [0x4f60, 0x597d, 200],
    ]),
  )

  test('answers whether a code point has a real glyph', () => {
    expect(font.covers(0x20)).toBe(true)
    expect(font.covers(0x41)).toBe(true)
    expect(font.covers(0x4f60)).toBe(true)
    expect(font.covers(0x597d)).toBe(true)
    expect(font.covers(0x1f600)).toBe(false)
  })

  test('lists only visible missing characters, ignoring whitespace and joiners', () => {
    const missing = missingTextCodePoints(font, '你好 a 😀\n\u200d')
    expect(missing).toEqual(['😀'])
    expect(describeMissingGlyphs(missing)).toContain('U+1F600')
  })

  test('rejects non-sfnt and WOFF containers with actionable messages', () => {
    expect(() => readFontCoverage(new Uint8Array([1, 2, 3]))).toThrow('too small')
    const woff = new Uint8Array(16)
    woff.set(new TextEncoder().encode('wOF2'), 0)
    expect(() => readFontCoverage(woff)).toThrow('WOFF')
  })
})
