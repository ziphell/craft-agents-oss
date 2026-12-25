/**
 * Animated WebP assembly from per-frame still WebP images.
 *
 * WebP keeps eight bits of alpha and compresses much better than GIF, which is what sticker
 * platforms like Telegram want and what keeps a white outline smooth while it moves. The browser
 * has no animated-WebP encoder, but it does encode a still WebP (lossy VP8 + ALPH, or VP8L) from
 * a canvas natively. So each animation frame is encoded by the canvas and this module only wraps
 * the frame bitstreams in a WebP animation container (VP8X + ANIM + ANMF), dropping the per-frame
 * ICC profile and colour metadata that would otherwise ride along in every frame.
 *
 * Every frame is written full-canvas with blending off (`do not blend`), so transparent pixels in
 * a frame replace the previous frame instead of accumulating — the same "restore to transparency"
 * behaviour GIF gets from disposal 2.
 */

export interface WebpFrame {
  /** A complete still WebP file (RIFF…WEBP) for one frame, as a canvas encoder produced it. */
  data: Uint8Array
  /** How long this frame stays on screen, in milliseconds. */
  delayMs: number
}

export interface AnimatedWebpOptions {
  /** 0 loops forever (default); n plays the animation n times. */
  loop?: number
  /** Whether any frame carries alpha; inferred from the frames when omitted. */
  alpha?: boolean
}

const MAX_DIMENSION = 1 << 24
const MAX_DURATION_MS = (1 << 24) - 1

/** Growable little-endian byte writer. */
class Writer {
  private buffer = new Uint8Array(4096)
  private length = 0

  private ensure(extra: number): void {
    const needed = this.length + extra
    if (needed <= this.buffer.length) return
    let size = this.buffer.length * 2
    while (size < needed) size *= 2
    const next = new Uint8Array(size)
    next.set(this.buffer.subarray(0, this.length))
    this.buffer = next
  }

  u8(value: number): void {
    this.ensure(1)
    this.buffer[this.length++] = value & 0xff
  }

  u16(value: number): void {
    this.u8(value)
    this.u8(value >> 8)
  }

  u24(value: number): void {
    this.u8(value)
    this.u8(value >> 8)
    this.u8(value >> 16)
  }

  u32(value: number): void {
    this.u24(value)
    this.u8(value >>> 24)
  }

  setU32(offset: number, value: number): void {
    this.buffer[offset] = value & 0xff
    this.buffer[offset + 1] = (value >> 8) & 0xff
    this.buffer[offset + 2] = (value >> 16) & 0xff
    this.buffer[offset + 3] = (value >>> 24) & 0xff
  }

  ascii(text: string): void {
    for (let i = 0; i < text.length; i += 1) this.u8(text.charCodeAt(i))
  }

  bytes(values: Uint8Array): void {
    this.ensure(values.length)
    this.buffer.set(values, this.length)
    this.length += values.length
  }

  get size(): number {
    return this.length
  }

  finish(): Uint8Array {
    return this.buffer.slice(0, this.length)
  }
}

interface Chunk {
  fourcc: string
  payload: Uint8Array
}

function fourccAt(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(bytes[offset]!, bytes[offset + 1]!, bytes[offset + 2]!, bytes[offset + 3]!)
}

function u32At(bytes: Uint8Array, offset: number): number {
  return (bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16) | (bytes[offset + 3]! << 24)) >>> 0
}

/** Read the RIFF chunks of one still WebP file. */
function readChunks(file: Uint8Array): Chunk[] {
  if (file.length < 12 || fourccAt(file, 0) !== 'RIFF' || fourccAt(file, 8) !== 'WEBP') {
    throw new Error('expected a WebP still image (RIFF…WEBP)')
  }
  const declared = u32At(file, 4)
  const limit = Math.min(file.length, 8 + declared)
  const chunks: Chunk[] = []
  let pos = 12
  while (pos + 8 <= limit) {
    const fourcc = fourccAt(file, pos)
    const size = u32At(file, pos + 4)
    const start = pos + 8
    if (start + size > file.length) throw new Error(`truncated WebP chunk ${fourcc}`)
    chunks.push({ fourcc, payload: file.subarray(start, start + size) })
    pos = start + size + (size & 1)
  }
  return chunks
}

/** The image bitstream chunks of a still WebP, with per-frame metadata stripped. */
function frameBitstream(file: Uint8Array): { chunks: Chunk[]; alpha: boolean } {
  const chunks = readChunks(file)
  if (chunks.some((chunk) => chunk.fourcc === 'ANIM' || chunk.fourcc === 'ANMF')) {
    throw new Error('a WebP animation frame must be a still image, not another animation')
  }
  const kept = chunks.filter(
    (chunk) => chunk.fourcc === 'ALPH' || chunk.fourcc === 'VP8 ' || chunk.fourcc === 'VP8L',
  )
  if (!kept.some((chunk) => chunk.fourcc === 'VP8 ' || chunk.fourcc === 'VP8L')) {
    throw new Error('WebP frame has no image bitstream (VP8 / VP8L)')
  }
  // ALPH must precede VP8; keep the encoder's order (ALPH comes first already) but be explicit
  // for hand-made inputs.
  const alpha = kept.filter((chunk) => chunk.fourcc === 'ALPH')
  const image = kept.filter((chunk) => chunk.fourcc !== 'ALPH')
  return { chunks: [...alpha, ...image], alpha: alpha.length > 0 }
}

function writeChunk(out: Writer, fourcc: string, payload: Uint8Array): void {
  out.ascii(fourcc)
  out.u32(payload.length)
  out.bytes(payload)
  if (payload.length & 1) out.u8(0)
}

/**
 * Assemble still WebP frames into an animated WebP (VP8X + ANIM + ANMF, full-canvas frames,
 * no blending). Throws when a frame is not a usable still WebP or the frames are empty.
 */
export function encodeAnimatedWebp(
  width: number,
  height: number,
  frames: readonly WebpFrame[],
  options: AnimatedWebpOptions = {},
): Uint8Array {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new Error('encodeAnimatedWebp needs a positive integer width and height')
  }
  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    throw new Error(`encodeAnimatedWebp dimensions must be at most ${MAX_DIMENSION}`)
  }
  if (frames.length === 0) throw new Error('encodeAnimatedWebp needs at least one frame')
  const loop = Math.min(0xffff, Math.max(0, Math.round(options.loop ?? 0)))
  const parsed = frames.map((frame) => {
    const { chunks, alpha } = frameBitstream(frame.data)
    if (!Number.isFinite(frame.delayMs) || frame.delayMs < 0) {
      throw new Error('encodeAnimatedWebp frame delayMs must be a non-negative number')
    }
    return {
      chunks,
      alpha,
      duration: Math.min(MAX_DURATION_MS, Math.round(frame.delayMs)),
    }
  })
  const alpha = options.alpha ?? parsed.some((frame) => frame.alpha)

  const out = new Writer()
  out.ascii('RIFF')
  out.u32(0) // patched with the final file size below
  out.ascii('WEBP')

  // VP8X: animation flag + (any alpha) flag; 24-bit canvas size minus one.
  const flags = 0x02 | (alpha ? 0x10 : 0)
  const vp8x = new Writer()
  vp8x.u8(flags)
  vp8x.u24(0)
  vp8x.u24(width - 1)
  vp8x.u24(height - 1)
  writeChunk(out, 'VP8X', vp8x.finish())

  // ANIM: transparent background (B,G,R,A = 0) and the loop count.
  const anim = new Writer()
  anim.u32(0)
  anim.u16(loop)
  writeChunk(out, 'ANIM', anim.finish())

  for (const frame of parsed) {
    const anmf = new Writer()
    // Frame X / Frame Y are stored divided by two; full-canvas frames sit at the origin.
    anmf.u24(0)
    anmf.u24(0)
    anmf.u24(width - 1)
    anmf.u24(height - 1)
    anmf.u24(frame.duration)
    // Disposal 0 (none) + blending 1 (do not blend): a full frame overwrites the canvas,
    // including its transparent pixels.
    anmf.u8(0x02)
    for (const chunk of frame.chunks) writeChunk(anmf, chunk.fourcc, chunk.payload)
    writeChunk(out, 'ANMF', anmf.finish())
  }

  const finished = out.finish()
  // RIFF size counts everything after the 8-byte "RIFF"+size header.
  const view = new DataView(finished.buffer, finished.byteOffset, finished.byteLength)
  view.setUint32(4, finished.length - 8, true)
  return finished
}
