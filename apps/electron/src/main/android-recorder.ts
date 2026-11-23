/**
 * Recording the phone: the H.264 scrcpy already sends, wrapped in an mp4.
 *
 * The browser's recording re-encodes (`recording-encoder.ts`): it only has JPEG frames, so a
 * hidden window draws them and `MediaRecorder` encodes again. The phone has no such problem —
 * scrcpy's server encodes in hardware and the host receives H.264 packets — so this writes the
 * packets it is given into the file as they are. No decode, no second encode, no hidden window.
 *
 * **One file per orientation.** An mp4 track's width/height is fixed in its headers; scrcpy keeps
 * the stream alive across a rotation but restarts the encoder at the new size, so the packets
 * after it carry a different SPS. Rather than write a file no player can agree on, the current
 * file is closed and the next one starts with the new picture. The result is a list; the reply
 * says so.
 *
 * **The picture is only part of it.** A sidecar (`recording-sidecar.ts`) beside each file records
 * what was tapped, dragged, pressed and how much text was typed, on the file's own clock. Input
 * goes through `AndroidPaneManager`, so both a person's pane and an agent are covered by one hook.
 *
 * **Writing never blocks the phone.** Packets are appended to a promise chain: a slow disk makes
 * the queue grow, not the video stall. A queue that grows past a sane bound ends the recording
 * with a reason instead of eating memory.
 */

import { rmSync, statSync } from 'node:fs'
import {
  EncodedPacket,
  EncodedVideoPacketSource,
  FilePathTarget,
  Mp4OutputFormat,
  Output,
} from 'mediabunny'
import type {
  AndroidFinishedRecording,
  AndroidRecordingFile,
  AndroidRecordingState,
} from '@craft-agent/shared/agent/android-pane-fns'
import { trackFromConfig, type TrackConfig } from './android-video'
import { mainLog } from './logger'
import { settleMp4Duration } from './mp4-duration.ts'
import { nextRecordingPath } from './recording-files.ts'
import {
  appendSidecarEvent,
  closeSidecar,
  openSidecar,
  sidecarPathFor,
  type RecordingEvent,
} from './recording-sidecar.ts'

/**
 * One packet from scrcpy, exactly as it arrived.
 *
 * `pts` is the device's presentation time in microseconds (scrcpy writes it in the frame header);
 * `atMs` is when the host received it, used only when a packet has no PTS and as the wall clock
 * for the file's length.
 */
export interface AndroidVideoPacket {
  type: 'configuration' | 'data'
  data: Uint8Array
  keyframe?: boolean
  pts?: bigint
  atMs: number
}

/** The stream's own description of a resolution, plus the parameter sets the file needs. */
interface RecorderConfig extends TrackConfig {
  data: Uint8Array
}

/** How many packets may be waiting to be written before the recording gives up (about a minute). */
const MAX_BACKLOG = 1800

/** A packet held back by one so its duration can be the gap to the next one. */
interface PendingPacket {
  data: Uint8Array
  type: 'key' | 'delta'
  /** Seconds from the segment's first frame. */
  ts: number
}

interface Segment {
  file: string
  sidecar: string
  width: number
  height: number
  codec: string
  output: Output
  source: EncodedVideoPacketSource
  /** The first packet's PTS, so every timestamp in this file starts at zero. */
  firstPtsUs: bigint | null
  /** Wall clock of the first frame — the sidecar's zero, and the file's length. */
  startedAt: number
  packets: number
  /** End of the last sample, in seconds — the media's own length, used when it outruns the clock. */
  lastEnd: number
}

/**
 * Read a config packet, keeping its parameter sets for the first sample of the next file.
 *
 * `null` for a packet with no usable SPS/PPS: the recording then keeps the last good description
 * rather than guessing a size, and nothing is written until a key frame it can describe arrives.
 */
function parseTrackConfig(data: Uint8Array): RecorderConfig | null {
  const track = trackFromConfig(data)
  return track ? { ...track, data: new Uint8Array(data) } : null
}

function concat(left: Uint8Array, right: Uint8Array): Uint8Array {
  const out = new Uint8Array(left.length + right.length)
  out.set(left, 0)
  out.set(right, left.length)
  return out
}

function fileSize(file: string): number {
  try {
    return statSync(file).size
  } catch {
    return 0
  }
}

export interface AndroidRecorderOptions {
  serial: string
  /** Where the files go. Created if it is not there (the caller's `records/`). */
  dir: string
  /** The capture's size when the recording starts, used until a config packet says otherwise. */
  width: number
  height: number
  codec: string
  /** The stream's last config packet, so a recording can start on a key frame it did not see. */
  seedConfig?: Uint8Array
}

export class AndroidRecorder {
  private readonly serial: string
  private readonly dir: string
  private readonly fallback: { width: number; height: number; codec: string }
  private readonly startedAt = Date.now()
  /** The name the start reply names, claimed before any frame arrives. */
  private readonly intendedFile: string
  /** The next config packet, waiting for the key frame that starts a segment with it. */
  private nextConfig: RecorderConfig | null
  private segment: Segment | null = null
  private pending: PendingPacket | null = null
  /** Serialized writes: a slow disk grows this queue instead of stalling the phone. */
  private chain: Promise<void> = Promise.resolve()
  private backlog = 0
  private stopping: Promise<AndroidFinishedRecording | null> | null = null
  private failed: string | null = null
  private readonly files: AndroidRecordingFile[] = []
  private resolved: AndroidFinishedRecording | null = null
  private readonly done: Promise<AndroidFinishedRecording | null>
  private resolveDone!: (value: AndroidFinishedRecording | null) => void

  constructor(options: AndroidRecorderOptions) {
    this.serial = options.serial
    this.dir = options.dir
    this.fallback = { width: options.width, height: options.height, codec: options.codec }
    // Claim the first name now so the reply can name it; the muxer opens it on the first frame.
    this.intendedFile = nextRecordingPath(options.dir, new Date(this.startedAt), 'mp4')
    this.nextConfig = options.seedConfig ? parseTrackConfig(options.seedConfig) : null
    this.done = new Promise((resolve) => {
      this.resolveDone = resolve
    })
  }

  /** The form `android_tool record-start` answers with, before the first frame has arrived. */
  state(): AndroidRecordingState {
    return {
      serial: this.serial,
      file: this.segment?.file ?? this.intendedFile,
      startedAt: this.startedAt,
      bytes: this.files.reduce((sum, file) => sum + file.bytes, 0) + (this.segment ? fileSize(this.segment.file) : 0),
      files: [...this.files],
    }
  }

  /** Resolves however the recording ends, with everything it left on disk. */
  finished(): Promise<AndroidFinishedRecording | null> {
    return this.done
  }

  /** One packet from the capture. Never awaited: the pump must keep the picture moving. */
  push(packet: AndroidVideoPacket): void {
    if (this.stopping || this.failed) return
    this.backlog += 1
    if (this.backlog > MAX_BACKLOG) {
      this.fail(new Error('the recorder fell more than a minute behind the phone'))
      return
    }
    this.chain = this.chain
      .then(() => this.handle(packet))
      .catch((error) => this.fail(error))
      .finally(() => {
        this.backlog -= 1
      })
  }

  /** What the input hook adds beside the film. Best-effort; never throws into the input path. */
  noteEvent(event: RecordingEvent): void {
    const segment = this.segment
    if (!segment || this.stopping) return
    appendSidecarEvent(segment.sidecar, Date.now() - segment.startedAt, event)
  }

  /** End the recording. Idempotent: a deadline and a capture ending can race here. */
  stop(reason: string): Promise<AndroidFinishedRecording | null> {
    if (this.stopping) return this.stopping
    this.stopping = (async () => {
      await this.chain.catch(() => {})
      return await this.finish(reason)
    })()
    return this.stopping
  }

  private async handle(packet: AndroidVideoPacket): Promise<void> {
    // Packets queued before `stop` was called still belong in the file; `push` is what refuses
    // new ones once the ending has begun.
    if (this.failed) return

    if (packet.type === 'configuration') {
      const parsed = parseTrackConfig(packet.data)
      if (parsed) this.nextConfig = parsed
      return
    }

    if (!this.segment) {
      // A delta cannot start a track, and there is nothing to describe it with. The next key
      // frame (scrcpy sends one at least every ten seconds) is the honest beginning.
      if (!packet.keyframe) return
      await this.startSegment(packet)
      return
    }

    const resized =
      this.nextConfig !== null &&
      (this.nextConfig.width !== this.segment.width || this.nextConfig.height !== this.segment.height)

    if (resized) {
      // The config already described the new picture; the key frame that follows is the first
      // sample of the next file. Anything before it belongs nowhere.
      if (!packet.keyframe) return
      const ts = this.timestampOf(packet)
      await this.flushPending(ts)
      await this.closeSegment('the phone rotated (a new file)')
      await this.startSegment(packet)
      return
    }

    const ts = this.timestampOf(packet)
    await this.flushPending(ts)
    this.pending = {
      data: new Uint8Array(packet.data),
      type: packet.keyframe ? 'key' : 'delta',
      ts,
    }
  }

  private timestampOf(packet: AndroidVideoPacket): number {
    const segment = this.segment
    if (!segment) return 0
    if (packet.pts !== undefined && segment.firstPtsUs !== null) {
      const delta = Number(packet.pts - segment.firstPtsUs) / 1_000_000
      return delta > 0 ? delta : 0
    }
    return Math.max(0, (packet.atMs - segment.startedAt) / 1000)
  }

  private async startSegment(first: AndroidVideoPacket): Promise<void> {
    const config = this.nextConfig ?? parseTrackConfig(first.data)
    this.nextConfig = null

    const width = config?.width ?? this.fallback.width
    const height = config?.height ?? this.fallback.height
    const codec = config?.codec ?? this.fallback.codec
    // Only the first file was claimed at construction; a rotation claims its own name.
    const file = this.segment === null && this.files.length === 0
      ? this.intendedFile
      : nextRecordingPath(this.dir, new Date(first.atMs), 'mp4')
    const sidecar = sidecarPathFor(file)
    openSidecar({ file: sidecar, startedAt: first.atMs, device: this.serial })

    const output = new Output({
      // Fragmented: the file is valid while it is still being written, and nothing is held in
      // memory waiting for a `moov` at the end. Same shape Chromium's recorder writes.
      format: new Mp4OutputFormat({ fastStart: 'fragmented', minimumFragmentDuration: 1 }),
      target: new FilePathTarget(file),
    })
    const source = new EncodedVideoPacketSource('avc')
    output.addVideoTrack(source)
    await output.start()

    const segment: Segment = {
      file,
      sidecar,
      width,
      height,
      codec,
      output,
      source,
      firstPtsUs: first.pts ?? null,
      startedAt: first.atMs,
      packets: 0,
      lastEnd: 0,
    }
    this.segment = segment

    // The first sample carries the parameter sets, so the muxer can build the track description
    // without a separate `decoderConfig.description`.
    this.pending = {
      data: config ? concat(config.data, first.data) : new Uint8Array(first.data),
      type: 'key',
      ts: 0,
    }
  }

  private async flushPending(untilTs: number): Promise<void> {
    const pending = this.pending
    this.pending = null
    if (!pending) return
    // A zero or negative gap would make an invalid sample; one frame at 120fps is the floor.
    const duration = Math.max(1 / 120, untilTs - pending.ts)
    await this.addPending(pending, duration)
  }

  private async addPending(pending: PendingPacket, duration: number): Promise<void> {
    const segment = this.segment
    if (!segment) return
    const meta =
      segment.packets === 0
        ? {
            decoderConfig: {
              codec: segment.codec,
              codedWidth: segment.width,
              codedHeight: segment.height,
            },
          }
        : undefined
    await segment.source.add(
      new EncodedPacket(pending.data, pending.type, pending.ts, duration),
      meta,
    )
    segment.packets += 1
    segment.lastEnd = pending.ts + duration
  }

  private async closeSegment(reason: string): Promise<void> {
    const segment = this.segment
    if (!segment) return

    const elapsedMs = Math.max(0, Date.now() - segment.startedAt)
    // The media's own end can be later than the wall clock when packets arrived in a burst; the
    // header should say the longer of the two, not cut the film at the host's stopwatch.
    try {
      await this.flushPending(Math.max(elapsedMs / 1000, segment.lastEnd))
    } catch (error) {
      mainLog.warn(
        `android recording ${segment.file} could not write its last frame: ` +
          (error instanceof Error ? error.message : String(error)),
      )
    }
    this.segment = null

    try {
      segment.source.close()
      await segment.output.finalize()
    } catch (error) {
      mainLog.warn(
        `android recording ${segment.file} could not be finished: ` +
          (error instanceof Error ? error.message : String(error)),
      )
    }

    // The muxer's own bookkeeping is not what a player reads this long; the clock is.
    const declaredMs = Math.max(elapsedMs, segment.lastEnd * 1000)
    settleMp4Duration(segment.file, declaredMs)
    closeSidecar(segment.sidecar, elapsedMs, Math.round(elapsedMs / 1000))

    if (segment.packets > 0) {
      this.files.push({
        file: segment.file,
        bytes: fileSize(segment.file),
        seconds: Math.round(declaredMs / 1000),
        width: segment.width,
        height: segment.height,
      })
    } else {
      // A segment with no samples is a name and no picture; better absent than an unplayable file.
      rmSync(segment.file, { force: true })
    }
    mainLog.info(`android recording closed ${segment.file} (${reason})`)
  }

  private async finish(reason: string): Promise<AndroidFinishedRecording | null> {
    if (this.resolved) return this.resolved

    if (this.segment) await this.closeSegment(reason)
    else rmSync(this.intendedFile, { force: true })

    this.resolved = {
      serial: this.serial,
      files: [...this.files],
      seconds: Math.round((Date.now() - this.startedAt) / 1000),
      reason,
    }
    this.resolveDone(this.resolved)
    return this.resolved
  }

  private fail(error: unknown): void {
    if (this.failed) return
    this.failed = error instanceof Error ? error.message : String(error)
    mainLog.error(`android recording failed: ${this.failed}`)
    // `stop` awaits the chain this ran inside; the microtask runs after that promise settles.
    queueMicrotask(() => {
      void this.stop(`its recorder failed (${this.failed})`)
    })
  }
}
