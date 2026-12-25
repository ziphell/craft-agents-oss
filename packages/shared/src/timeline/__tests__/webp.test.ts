import { describe, expect, test } from 'bun:test'
import { encodeAnimatedWebp } from '../webp.ts'

/** Build the chunk layout Chromium's canvas encoder emits (VP8X + ICCP + optional ALPH + VP8). */
function stillWebp(options: { alpha?: boolean; lossless?: boolean; payload?: number[] } = {}): Uint8Array {
  const chunks: Array<{ fourcc: string; payload: number[] }> = [
    { fourcc: 'VP8X', payload: [options.alpha ? 0x10 : 0x00, 0, 0, 0, 3, 0, 0, 3, 0, 0] },
    { fourcc: 'ICCP', payload: [1, 2, 3, 4, 5, 6, 7, 8] },
  ]
  if (options.alpha) chunks.push({ fourcc: 'ALPH', payload: [9, 8, 7, 6, 5] })
  chunks.push({
    fourcc: options.lossless ? 'VP8L' : 'VP8 ',
    payload: options.payload ?? [0x2f, 1, 2, 3, 4],
  })
  const bytes: number[] = []
  for (const chunk of chunks) {
    for (const char of chunk.fourcc) bytes.push(char.charCodeAt(0))
    const size = chunk.payload.length
    bytes.push(size & 0xff, (size >> 8) & 0xff, (size >> 16) & 0xff, (size >> 24) & 0xff)
    bytes.push(...chunk.payload)
    if (size & 1) bytes.push(0)
  }
  const riff = bytes.length + 4
  return new Uint8Array([
    0x52, 0x49, 0x46, 0x46, // RIFF
    riff & 0xff, (riff >> 8) & 0xff, (riff >> 16) & 0xff, (riff >> 24) & 0xff,
    0x57, 0x45, 0x42, 0x50, // WEBP
    ...bytes,
  ])
}

interface Chunk {
  fourcc: string
  payload: Uint8Array
}

function chunksOf(bytes: Uint8Array): Chunk[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const out: Chunk[] = []
  let pos = 12
  while (pos + 8 <= bytes.length) {
    const fourcc = String.fromCharCode(bytes[pos]!, bytes[pos + 1]!, bytes[pos + 2]!, bytes[pos + 3]!)
    const size = view.getUint32(pos + 4, true)
    out.push({ fourcc, payload: bytes.subarray(pos + 8, pos + 8 + size) })
    pos += 8 + size + (size & 1)
  }
  return out
}

const u24 = (bytes: Uint8Array, offset: number) =>
  bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16)

describe('animated WebP assembly', () => {
  test('wraps canvas still frames in VP8X + ANIM + ANMF, dropping per-frame ICC profiles', () => {
    const frameA = stillWebp({ alpha: true, payload: [1, 2, 3, 4, 5] })
    const frameB = stillWebp({ alpha: true, payload: [6, 7, 8, 9, 10, 11] })
    const bytes = encodeAnimatedWebp(
      256,
      256,
      [
        { data: frameA, delayMs: 50 },
        { data: frameB, delayMs: 70 },
      ],
      { loop: 0 },
    )
    const chunks = chunksOf(bytes)
    expect(chunks.map((chunk) => chunk.fourcc)).toEqual(['VP8X', 'ANIM', 'ANMF', 'ANMF'])

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    expect(view.getUint32(4, true)).toBe(bytes.length - 8)

    const vp8x = chunks[0]!.payload
    expect(vp8x[0]).toBe(0x12) // animation + alpha
    expect(u24(vp8x, 4)).toBe(255) // canvas width - 1
    expect(u24(vp8x, 7)).toBe(255) // canvas height - 1

    const anim = chunks[1]!.payload
    expect(Array.from(anim.slice(0, 4))).toEqual([0, 0, 0, 0])
    expect(anim[4]! | (anim[5]! << 8)).toBe(0)

    const frame0 = chunks[2]!.payload
    expect(u24(frame0, 0)).toBe(0)
    expect(u24(frame0, 3)).toBe(0)
    expect(u24(frame0, 6)).toBe(255)
    expect(u24(frame0, 9)).toBe(255)
    expect(u24(frame0, 12)).toBe(50)
    expect(frame0[15]).toBe(0x02) // blending off, disposal none
    const inner = chunksOf(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, ...frame0.subarray(16)]))
    expect(inner.map((chunk) => chunk.fourcc)).toEqual(['ALPH', 'VP8 '])
    expect(Array.from(inner[1]!.payload)).toEqual([1, 2, 3, 4, 5])

    const frame1 = chunks[3]!.payload
    expect(u24(frame1, 12)).toBe(70)
    const inner1 = chunksOf(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, ...frame1.subarray(16)]))
    expect(Array.from(inner1[1]!.payload)).toEqual([6, 7, 8, 9, 10, 11])
  })

  test('keeps lossless VP8L frames and omits the alpha flag when nothing is transparent', () => {
    const bytes = encodeAnimatedWebp(4, 4, [{ data: stillWebp({ lossless: true, alpha: false }), delayMs: 40 }], {
      loop: 3,
    })
    const chunks = chunksOf(bytes)
    expect(chunks[0]!.payload[0]).toBe(0x02)
    expect(chunks[1]!.payload[4]! | (chunks[1]!.payload[5]! << 8)).toBe(3)
    const inner = chunksOf(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, ...chunks[2]!.payload.subarray(16)]))
    expect(inner.map((chunk) => chunk.fourcc)).toEqual(['VP8L'])
  })

  test('rejects empty input, bad dimensions and non-still frames', () => {
    expect(() => encodeAnimatedWebp(4, 4, [])).toThrow()
    expect(() => encodeAnimatedWebp(0, 4, [{ data: stillWebp(), delayMs: 10 }])).toThrow()
    expect(() => encodeAnimatedWebp(4, 4, [{ data: new Uint8Array([1, 2, 3]), delayMs: 10 }])).toThrow()
    const animated = encodeAnimatedWebp(4, 4, [{ data: stillWebp(), delayMs: 10 }])
    expect(() => encodeAnimatedWebp(4, 4, [{ data: animated, delayMs: 10 }])).toThrow()
  })
})
