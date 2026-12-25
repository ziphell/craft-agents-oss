import { describe, expect, test } from 'bun:test'
import { encodeGif } from '../gif.ts'

/** Minimal GIF89a reader used only to prove the writer's bytes decode back to what went in. */
function decodeGif(bytes: Uint8Array) {
  let pos = 0
  const u8 = () => bytes[pos++]!
  const u16 = () => {
    const value = bytes[pos]! | (bytes[pos + 1]! << 8)
    pos += 2
    return value
  }
  const header = String.fromCharCode(...bytes.slice(0, 6))
  pos = 6
  const width = u16()
  const height = u16()
  const packed = u8()
  u8() // background
  u8() // aspect
  if ((packed & 0x80) === 0) throw new Error('expected a global colour table')
  const paletteSize = 1 << ((packed & 0x07) + 1)
  const palette = bytes.slice(pos, pos + paletteSize * 3)
  pos += paletteSize * 3

  let loop: number | null = null
  const frames: Array<{
    delay: number
    disposal: number
    transparentIndex: number
    width: number
    height: number
    pixels: number[]
  }> = []
  let pending: { delay: number; disposal: number; transparentIndex: number } | null = null
  const readSubBlocks = () => {
    const parts: number[] = []
    while (true) {
      const size = u8()
      if (size === 0) break
      for (let i = 0; i < size; i += 1) parts.push(bytes[pos++]!)
    }
    return parts
  }
  while (pos < bytes.length) {
    const marker = u8()
    if (marker === 0x3b) break
    if (marker === 0x21) {
      const label = u8()
      if (label === 0xf9) {
        const size = u8()
        const block: number[] = []
        for (let i = 0; i < size; i += 1) block.push(u8())
        expect(u8()).toBe(0)
        pending = {
          disposal: (block[0]! >> 2) & 7,
          delay: block[1]! | (block[2]! << 8),
          transparentIndex: block[0]! & 1 ? block[3]! : -1,
        }
      } else if (label === 0xff) {
        const size = u8()
        const id = String.fromCharCode(...bytes.slice(pos, pos + size))
        pos += size
        const sub = readSubBlocks()
        if (id === 'NETSCAPE2.0' && sub[0] === 1) loop = sub[1]! | (sub[2]! << 8)
      } else {
        readSubBlocks()
      }
      continue
    }
    if (marker === 0x2c) {
      const x = u16()
      const y = u16()
      const w = u16()
      const h = u16()
      const imagePacked = u8()
      expect(x).toBe(0)
      expect(y).toBe(0)
      expect(imagePacked & 0x80).toBe(0)
      const minCodeSize = u8()
      const compressed = readSubBlocks()
      const pixels = lzwDecode(compressed, minCodeSize, w * h)
      frames.push({
        delay: pending?.delay ?? 0,
        disposal: pending?.disposal ?? 0,
        transparentIndex: pending?.transparentIndex ?? -1,
        width: w,
        height: h,
        pixels,
      })
      pending = null
      continue
    }
    throw new Error(`unexpected block 0x${marker.toString(16)} at ${pos - 1}`)
  }
  return { header, width, height, palette, loop, frames }
}

function lzwDecode(bytes: number[], minCodeSize: number, expectedLength: number): number[] {
  const clear = 1 << minCodeSize
  const end = clear + 1
  let codeSize = minCodeSize + 1
  let dict: number[][] = []
  const reset = () => {
    dict = []
    for (let i = 0; i < clear; i += 1) dict[i] = [i]
    dict[clear] = []
    dict[end] = []
    codeSize = minCodeSize + 1
  }
  reset()
  let bit = 0
  const read = () => {
    let value = 0
    for (let i = 0; i < codeSize; i += 1) {
      const byteIndex = (bit + i) >> 3
      const bitIndex = (bit + i) & 7
      value |= ((bytes[byteIndex] ?? 0) >> bitIndex) & 1 ? 1 << i : 0
    }
    bit += codeSize
    return value
  }
  const out: number[] = []
  let previous: number[] | null = null
  while (true) {
    const code = read()
    if (code === clear) {
      reset()
      previous = null
      continue
    }
    if (code === end) break
    let entry: number[]
    if (code < dict.length && dict[code]!.length > 0) entry = dict[code]!
    else if (code === dict.length && previous) entry = [...previous, previous[0]!]
    else throw new Error(`bad LZW code ${code}`)
    out.push(...entry)
    if (previous) {
      if (dict.length < 4096) {
        dict.push([...previous, entry[0]!])
        if (dict.length === 1 << codeSize && codeSize < 12) codeSize += 1
      }
    }
    previous = entry
  }
  expect(out.length).toBe(expectedLength)
  return out
}

const solid = (width: number, height: number, r: number, g: number, b: number, a: number) => {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < data.length; i += 4) data.set([r, g, b, a], i)
  return data
}

const colorAt = (palette: Uint8Array, index: number) => [
  palette[index * 3],
  palette[index * 3 + 1],
  palette[index * 3 + 2],
]

describe('GIF encoder', () => {
  test('writes a transparent animated GIF89a that decodes back to the frames', () => {
    const width = 4
    const height = 4
    const first = solid(width, height, 220, 40, 40, 255)
    // Top-left pixel transparent.
    first.set([0, 0, 0, 0], 0)
    const second = solid(width, height, 40, 80, 220, 255)
    const bytes = encodeGif(
      width,
      height,
      [
        { data: first, delayMs: 50 },
        { data: second, delayMs: 100 },
      ],
      { loop: 0 },
    )
    const gif = decodeGif(bytes)
    expect(gif.header).toBe('GIF89a')
    expect(gif.width).toBe(width)
    expect(gif.height).toBe(height)
    expect(gif.loop).toBe(0)
    expect(gif.frames.length).toBe(2)

    const [frame0, frame1] = gif.frames
    expect(frame0!.disposal).toBe(2)
    expect(frame0!.transparentIndex).toBe(255)
    expect(frame0!.delay).toBe(5)
    expect(frame1!.delay).toBe(10)
    expect(frame0!.pixels[0]).toBe(255)
    expect(colorAt(gif.palette, frame0!.pixels[1]!)).toEqual([220, 40, 40])
    expect(colorAt(gif.palette, frame1!.pixels[0]!)).toEqual([40, 80, 220])
  })

  test('quantises a gradient into at most 255 colours and keeps transparency', () => {
    const width = 32
    const height = 32
    const gradient = new Uint8ClampedArray(width * height * 4)
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4
        gradient.set([x * 8, y * 8, 128, x === 0 && y === 0 ? 0 : 255], i)
      }
    }
    const bytes = encodeGif(width, height, [{ data: gradient, delayMs: 40 }], { loop: -1 })
    const gif = decodeGif(bytes)
    expect(gif.loop).toBeNull()
    expect(gif.frames.length).toBe(1)
    expect(gif.frames[0]!.pixels[0]).toBe(255)
    // Every opaque pixel maps to a real palette entry, and the palette has at most 255 colours.
    const used = new Set(gif.frames[0]!.pixels.filter((index) => index !== 255))
    expect(used.size).toBeLessThanOrEqual(255)
    expect(used.size).toBeGreaterThan(1)
    for (const index of used) expect(index).toBeLessThan(255)
  })

  test('still writes a valid GIF when every pixel is transparent', () => {
    const width = 2
    const height = 2
    const bytes = encodeGif(width, height, [
      { data: solid(width, height, 0, 0, 0, 0), delayMs: 20 },
    ])
    const gif = decodeGif(bytes)
    expect(gif.frames[0]!.pixels).toEqual([255, 255, 255, 255])
  })

  test('rejects empty or mismatched input', () => {
    expect(() => encodeGif(2, 2, [])).toThrow()
    expect(() => encodeGif(2, 2, [{ data: new Uint8ClampedArray(4), delayMs: 40 }])).toThrow()
  })
})
