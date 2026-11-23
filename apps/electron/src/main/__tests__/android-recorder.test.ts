import { describe, expect, it } from 'bun:test'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ALL_FORMATS, FilePathSource, Input } from 'mediabunny'
import { AndroidRecorder, type AndroidVideoPacket } from '../android-recorder'

/**
 * The recorder writes packets, not pictures: a hardware encoder already made them.
 *
 * These tests use the smallest valid SPS that names a size (the muxer does not decode frames,
 * it only needs the parameter sets and the timing), so what they prove is the part this file
 * owns: the track is the size the SPS says, a size change is a new file, the sidecar is written,
 * and a recording with no frame leaves nothing behind.
 */

function bits(): {
  u: (value: number, length: number) => void
  ue: (value: number) => void
  bytes: () => Uint8Array
} {
  const out: number[] = []
  const u = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i -= 1) out.push((value >> i) & 1)
  }
  const ue = (value: number) => {
    const v = value + 1
    const len = Math.floor(Math.log2(v))
    for (let i = 0; i < len; i += 1) out.push(0)
    u(v, len + 1)
  }
  return {
    u,
    ue,
    bytes: () => {
      // rbsp_stop_one_bit, then pad to a byte.
      out.push(1)
      while (out.length % 8 !== 0) out.push(0)
      const data = new Uint8Array(out.length / 8)
      out.forEach((bit, index) => {
        if (bit) data[index >> 3]! |= 0x80 >> (index & 7)
      })
      return data
    },
  }
}

/** A baseline SPS for a size that is a multiple of 16, with cropping to the exact size. */
function sps(width: number, height: number): Uint8Array {
  const writer = bits()
  writer.ue(0) // seq_parameter_set_id
  writer.ue(0) // log2_max_frame_num_minus4
  writer.ue(0) // pic_order_cnt_type
  writer.ue(0) // log2_max_pic_order_cnt_lsb_minus4
  writer.ue(1) // max_num_ref_frames
  writer.u(0, 1) // gaps_in_frame_num_value_allowed_flag

  const widthMbs = Math.ceil(width / 16)
  const heightMbs = Math.ceil(height / 16)
  writer.ue(widthMbs - 1)
  writer.ue(heightMbs - 1)
  writer.u(1, 1) // frame_mbs_only_flag
  writer.u(1, 1) // direct_8x8_inference_flag

  const cropRight = (widthMbs * 16 - width) / 2
  const cropBottom = (heightMbs * 16 - height) / 2
  if (cropRight > 0 || cropBottom > 0) {
    writer.u(1, 1) // frame_cropping_flag
    writer.ue(0) // left
    writer.ue(cropRight)
    writer.ue(0) // top
    writer.ue(cropBottom)
  } else {
    writer.u(0, 1)
  }
  writer.u(0, 1) // vui_parameters_present_flag

  const payload = writer.bytes()
  // Start code + NAL header (nal_ref_idc = 3, type = 7) + profile 66 / constraint 0xC0 / level 30.
  return Uint8Array.from([0, 0, 0, 1, 0x67, 66, 0xc0, 30, ...payload])
}

function config(width: number, height: number): Uint8Array {
  const s = sps(width, height)
  const pps = Uint8Array.from([0, 0, 0, 1, 0x68, 0xce, 0x38, 0x80])
  const out = new Uint8Array(s.length + pps.length)
  out.set(s, 0)
  out.set(pps, s.length)
  return out
}

const KEY = Uint8Array.from([0, 0, 0, 1, 0x65, 0x88, 0x84])
const DELTA = Uint8Array.from([0, 0, 0, 1, 0x41, 0x9a])

function packet(
  type: AndroidVideoPacket['type'],
  data: Uint8Array,
  options: { keyframe?: boolean; pts?: bigint; atMs: number },
): AndroidVideoPacket {
  return {
    type,
    data,
    ...(options.keyframe ? { keyframe: true } : {}),
    ...(options.pts !== undefined ? { pts: options.pts } : {}),
    atMs: options.atMs,
  }
}

function withDir<T>(run: (dir: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), 'android-recorder-'))
  return run(dir).finally(() => rmSync(dir, { recursive: true, force: true }))
}

async function trackOf(file: string): Promise<{ width: number; height: number; duration: number } | null> {
  const input = new Input({ source: new FilePathSource(file), formats: ALL_FORMATS })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track) return null
    return {
      width: track.codedWidth,
      height: track.codedHeight,
      duration: await track.computeDuration(),
    }
  } finally {
    input.dispose()
  }
}

describe('AndroidRecorder', () => {
  it('writes the SPS size and keeps the media timeline', async () => {
    await withDir(async (dir) => {
      const started = Date.now()
      const recorder = new AndroidRecorder({
        serial: 'test',
        dir,
        width: 360,
        height: 780,
        codec: 'avc1.42001E',
      })
      recorder.push(packet('configuration', config(360, 780), { atMs: started }))
      recorder.push(packet('data', KEY, { keyframe: true, pts: 0n, atMs: started }))
      recorder.push(packet('data', DELTA, { pts: 33_333n, atMs: started + 33 }))
      recorder.push(packet('data', DELTA, { pts: 66_666n, atMs: started + 66 }))

      const finished = await recorder.stop('asked')
      expect(finished?.files).toHaveLength(1)
      const file = finished!.files[0]!
      expect(existsSync(file.file)).toBe(true)
      expect(statSync(file.file).size).toBeGreaterThan(0)

      const track = await trackOf(file.file)
      expect(track).not.toBeNull()
      expect(track!.width).toBe(360)
      expect(track!.height).toBe(780)
      // 3 frames of ~33ms, from the media's own clock (the wall clock in a test is ~0).
      expect(track!.duration).toBeGreaterThan(0.05)
    })
  })

  it('starts a new file when the picture changes size', async () => {
    await withDir(async (dir) => {
      const started = Date.now()
      const recorder = new AndroidRecorder({
        serial: 'test',
        dir,
        width: 360,
        height: 780,
        codec: 'avc1.42001E',
      })
      recorder.push(packet('configuration', config(360, 780), { atMs: started }))
      recorder.push(packet('data', KEY, { keyframe: true, pts: 0n, atMs: started }))
      recorder.push(packet('data', DELTA, { pts: 33_333n, atMs: started + 33 }))

      // The phone turned: a new SPS, then the key frame at the new size.
      recorder.push(packet('configuration', config(780, 360), { atMs: started + 66 }))
      recorder.push(packet('data', KEY, { keyframe: true, pts: 66_666n, atMs: started + 66 }))
      recorder.push(packet('data', DELTA, { pts: 99_999n, atMs: started + 99 }))

      const finished = await recorder.stop('asked')
      expect(finished?.files).toHaveLength(2)
      const first = finished!.files[0]!
      const second = finished!.files[1]!
      expect(first.file).not.toBe(second.file)
      expect([first.width, first.height]).toEqual([360, 780])
      expect([second.width, second.height]).toEqual([780, 360])
      expect(existsSync(`${first.file.replace(/\.mp4$/, '')}.events.jsonl`)).toBe(true)
      expect(existsSync(`${second.file.replace(/\.mp4$/, '')}.events.jsonl`)).toBe(true)
    })
  })

  it('writes input events beside the film, without text', async () => {
    await withDir(async (dir) => {
      const started = Date.now()
      const recorder = new AndroidRecorder({
        serial: 'test',
        dir,
        width: 360,
        height: 780,
        codec: 'avc1.42001E',
      })
      recorder.push(packet('configuration', config(360, 780), { atMs: started }))
      recorder.push(packet('data', KEY, { keyframe: true, pts: 0n, atMs: started }))
      // The segment is created on the chain; give it a turn before writing beside it.
      await new Promise((resolve) => setTimeout(resolve, 30))

      recorder.noteEvent({ type: 'tap', x: 12, y: 34 })
      recorder.noteEvent({ type: 'swipe', from: { x: 1, y: 2 }, to: { x: 3, y: 4 }, durationMs: 200 })
      recorder.noteEvent({ type: 'key', key: 'back' })
      recorder.noteEvent({ type: 'type', chars: 7 })

      const finished = await recorder.stop('asked')
      const sidecar = `${finished!.files[0]!.file.replace(/\.mp4$/, '')}.events.jsonl`
      const lines = readFileSync(sidecar, 'utf-8').trim().split('\n').map((line) => JSON.parse(line))
      expect(lines.map((line) => line.type)).toEqual(['start', 'tap', 'swipe', 'key', 'type', 'stop'])
      expect(lines.find((line) => line.type === 'type')).not.toHaveProperty('text')
      expect(lines.find((line) => line.type === 'type').chars).toBe(7)
      expect(lines[0].device).toBe('test')
    })
  })

  it('can start from the last config the stream sent', async () => {
    await withDir(async (dir) => {
      // A phone whose ROM refuses the control channel cannot be asked for a key frame, so the
      // stream's earlier config is what describes the picture.
      const started = Date.now()
      const recorder = new AndroidRecorder({
        serial: 'test',
        dir,
        width: 360,
        height: 780,
        codec: 'avc1.42001E',
        seedConfig: config(360, 780),
      })
      recorder.push(packet('data', KEY, { keyframe: true, pts: 1000n, atMs: started }))
      recorder.push(packet('data', DELTA, { pts: 34_333n, atMs: started + 33 }))

      const finished = await recorder.stop('asked')
      expect(finished?.files).toHaveLength(1)
      expect([finished!.files[0]!.width, finished!.files[0]!.height]).toEqual([360, 780])
    })
  })

  it('leaves no empty file when the screen never sends a picture', async () => {
    await withDir(async (dir) => {
      const recorder = new AndroidRecorder({
        serial: 'test',
        dir,
        width: 360,
        height: 780,
        codec: 'avc1.42001E',
      })
      const intended = recorder.state().file
      const finished = await recorder.stop('asked')
      expect(finished?.files).toHaveLength(0)
      expect(existsSync(intended)).toBe(false)
    })
  })
})
