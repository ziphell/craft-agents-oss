/**
 * Renders a cut — **not bound to the wall clock**.
 *
 * This is the difference between recording and encoding. `MediaRecorder` follows real time: a
 * thirty-second cut takes thirty seconds, and every pause for loading the next source is written
 * into the film. Here each frame is decoded from its source, drawn at the composition's own
 * timestamp, and handed to `VideoEncoder` through MediaBunny — so the file's length is the
 * timeline's own length, gaps included, and the export runs as fast as decoding allows.
 *
 * Sound is mixed, not captured: every audio-bearing clip (sound tracks, and the audio inside video
 * clips) is decoded on demand and rendered in short chunks through `OfflineAudioContext`, with the
 * same `start` / `in` / `duration` the document holds. The chunks go into one audio track. A cut
 * with no decodable sound encodes silent.
 *
 * Two details are ported from OpenReel because they decide whether the result is right:
 *
 * - **codec probing** — `getFirstEncodableVideoCodec` / `getFirstEncodableAudioCodec` pick what
 *   this machine can actually encode, instead of assuming H.264/AAC.
 * - **AAC priming** — the encoder's delay is measured and written into the MP4's edit list, so the
 *   sound starts where the picture does. See `edit-export-timing.ts`.
 *
 * Two doors drive the same renderer, so a film comes out the same wherever it was started:
 *
 * - the Electron hidden window (`apps/electron/src/main/edit-export-page.ts`, bundled separately
 *   because it imports MediaBunny), whose bridge is the preload's `window.editExport`;
 * - the Web UI tab (`browser-export.ts`), which reads sources from `/api/media` and writes the
 *   file to the person's own disk.
 *
 * Either way the bridge supplies source bytes and receives output chunks with their absolute file
 * offset (a muxer seeks — it does not only append), progress and, on failure, an error.
 */

import {
  ALL_FORMATS,
  AudioBufferSource,
  AudioSampleSink,
  CanvasSource,
  CustomSource,
  getFirstEncodableAudioCodec,
  getFirstEncodableVideoCodec,
  Input,
  Mp4OutputFormat,
  Output,
  Quality,
  QUALITY_HIGH,
  StreamTarget,
  VideoSampleSink,
  WebMOutputFormat,
  type AudioCodec,
  type InputAudioTrack,
  type VideoCodec,
  type VideoSample,
} from 'mediabunny'
import { createMp3Encoder } from 'wasm-media-encoders'
import { applyMp4AudioTiming, measureAacPriming } from '../../../main/edit-export-timing'
import { automationGainAt, type VolumePoint } from '../../../../../../packages/shared/src/timeline/ducking'
import {
  clipSourceTime,
  type BlendMode,
  type ClipTransform,
  type CropRect,
  type EditMask,
  type TransformKeyframe,
  type TransitionKind,
} from '../../../../../../packages/shared/src/timeline/document'
import type { EditOverlay } from '../../../../../../packages/shared/src/timeline/overlay'
import {
  drawComposition,
  type Picture,
} from '../../../../../../packages/shared/src/timeline/canvas-compositor'
import {
  MotionHost,
  type MotionComponentSource,
  type MotionWorkerFactory,
} from '../../../../../../packages/shared/src/timeline/motion-host'
import type { ClipEffect } from '../../../../../../packages/shared/src/timeline/effects'
import { encodeGif, type GifFrame } from '../../../../../../packages/shared/src/timeline/gif'
import { encodeAnimatedWebp, type WebpFrame } from '../../../../../../packages/shared/src/timeline/webp'
import type { AudioEffect } from '../../../../../../packages/shared/src/timeline/audio-effects'
import { createAudioEffectChain } from '../../../../../../packages/shared/src/timeline/audio-effects-web'
import {
  MasteringMeter,
  gateWindowCurve,
  normalizationGain,
} from '../../../../../../packages/shared/src/timeline/audio-mastering'
import { LoudnessMeter, LOUDNESS_TOLERANCE_LU } from '../../../../../../packages/shared/src/timeline/loudness'
import { PEAK_LIMITER_CEILING_DB, PeakLimiter } from '../../../../../../packages/shared/src/timeline/peak-limiter'
import type { ExportLoudness } from '../../../../../../packages/shared/src/timeline/export-host'
import {
  ensureTimelineFonts,
  loadedFontFamilyCss,
} from '../../../../../../packages/shared/src/timeline/font-loader'

export interface ExportClip {
  path: string
  in: number
  duration: number
  /** Where this piece sits on the timeline. The render keeps the gaps. */
  start: number
  kind: 'video' | 'image' | 'audio'
  /** Higher tracks paint above lower ones; transparent areas let the lower picture show through. */
  track: number
  /** 0..1; omitted means full. */
  volume?: number
  /** The clip's own sound is off — a detached audio clip is what plays instead. */
  muted?: boolean
  /** Seconds of fade at each end of the clip's sound. */
  fadeIn?: number
  fadeOut?: number
  /** Extra edge ramps from a sound crossfade (incoming head, outgoing tail). */
  audioFadeIn?: number
  audioFadeOut?: number
  /** The track's own fade over its audible span, folded into this clip's mix. */
  trackFadeIn?: number
  trackFadeOut?: number
  trackStart?: number
  trackEnd?: number
  /** Volume keyframes inside the clip (ducking and hand-written automation). */
  automation?: VolumePoint[]
  /** Placement of the picture inside the composition. */
  transform?: ClipTransform
  /** 0..1; omitted means fully opaque. */
  opacity?: number
  /** Placement over time; when present it replaces `transform`/`opacity`. */
  keyframes?: TransformKeyframe[]
  /** A window onto the source, in fractions of its frame. */
  crop?: CropRect
  /** A held frame: the source time stays at `in`. */
  freeze?: true
  /** Colour grading; the same filter string the preview puts on the canvas. */
  effect?: ClipEffect
  /** Tone of this clip's own sound; the preview builds the same chain. */
  audioEffect?: AudioEffect
  /** Playback speed; the picture and its sound both run at this rate. */
  speed?: number
  /** How the picture blends with what is below it; omitted means normal. */
  blendMode?: BlendMode
  /** The transition that brings this clip in from the clip immediately before it. */
  transition?: { kind: TransitionKind; duration: number }
  /**
   * The track is hidden: only its picture is dropped, its sound is still mixed unless the clip
   * itself is muted. A legacy hidden sound track arrives with `muted: true`.
   */
  hidden?: boolean
  /** Shape masks over this clip, applied after its transform. */
  masks?: EditMask[]
}

export interface ExportJob {
  clips: ExportClip[]
  /** Subtitles, styled text and picture-in-picture boxes above the tracks. */
  overlays: EditOverlay[]
  /**
   * Media overlays on hidden overlay tracks: not painted, but a sound-carrying one is still mixed
   * like `overlays` (its own `muted` / `volume` decides).
   */
  audioOverlays?: EditOverlay[]
  width: number
  height: number
  fps: number
  /**
   * Whole cut length in seconds, hidden tracks included. Omitted by callers that only send a flat
   * clip/overlay list; the longest visible item decides the film then.
   */
  duration?: number
  /** Delivery bitrate in bits per second; absent means `quality` decides. */
  videoBitrate?: number
  /** Named quality tier when no explicit bitrate was asked for. */
  quality?: 'low' | 'medium' | 'high' | 'very-high'
  /**
   * `mp4` (H.264 + AAC), `webm` (VP9 + Opus), `mp3` (sound only, LAME through WASM — a bare
   * frame stream, so nothing is muxed), `gif` (a transparent animated sticker, 1-bit alpha,
   * encoded in memory from the same frames) or `webp` (the same sticker with 8-bit alpha, each
   * frame encoded by the canvas and wrapped in a WebP animation container). The caller names the
   * file, so it picks this.
   */
  container: 'mp4' | 'webm' | 'mp3' | 'gif' | 'webp'
  /**
   * Mix the sound and write no picture — the same timeline, as an audio file (`.m4a` in an MP4
   * container). The picture loop is skipped entirely, so the export costs only the audio render.
   * `mp3` implies this: an MP3 cannot carry a picture.
   */
  audioOnly?: boolean
  /**
   * Keep the alpha channel: the ground is cleared instead of painted black and WebM's VP9/VP8
   * alpha side data is written, so the file can be reused as a transparent overlay layer (keyed
   * people over virtual scenes). Only WebM carries alpha; other containers reject it.
   */
  transparent?: boolean
  /** Motion component sources referenced by `overlays`. */
  motionComponents?: Record<string, MotionComponentSource>
  /** Absolute directory holding the project's font files (`<id>.ttf` / `<id>.otf`). */
  fontDirectory?: string
  /** Whole-cut sound fade from `settings.masterFade`. */
  masterFade?: { fadeIn: number; fadeOut: number }
  /** Integrated loudness target in LUFS; when set the mix is gain-matched and peak-limited. */
  loudnessTarget?: number
}

/** What a finished render reports back besides the bytes it streamed to the bridge. */
export interface ExportReport {
  /** Present when the job asked for a loudness target: what the rendered sound came out as. */
  loudness?: ExportLoudness
}

/** Where source bytes come from and where the finished chunks go. */
export interface ExportBridge {
  sendChunk: (bytes: Uint8Array, position: number) => void
  progress: (ratio: number) => void
  readFile: (path: string) => Promise<Uint8Array<ArrayBuffer>>
  fileSize: (path: string) => Promise<number>
  readFileRange: (path: string, start: number, end: number) => Promise<Uint8Array>
}

/** The error a cancelled render throws, so a caller can tell cancel from failure. */
export function exportAbortError(): Error {
  const error = new Error('the export was cancelled')
  error.name = 'AbortError'
  return error
}

/**
 * Decoded frames for one stream, read in order from a single decoder.
 *
 * Asking the sink for a timestamp one frame at a time (`getSample`) restarts a decoder from the
 * nearest keyframe on every call — thirty-odd milliseconds a frame. `samples(start)` keeps one
 * decoder streaming and yields the same frame for a timestamp (the last one at or before it,
 * holding the edge frames), so a timeline that only moves forward costs one decode per frame.
 */
class VideoFrameReader {
  private iterator: AsyncGenerator<VideoSample, void, unknown> | null = null
  private current: VideoSample | null = null
  private peek: VideoSample | null = null
  private lastRequested = -Infinity
  private ended = false

  constructor(private readonly sink: VideoSampleSink) {}

  async frameAt(time: number): Promise<VideoSample | null> {
    if (time < this.lastRequested - 1e-6) {
      // A stream that asks for an earlier moment starts over from there.
      await this.reset()
      this.lastRequested = time
    } else {
      this.lastRequested = Math.max(this.lastRequested, time)
    }
    if (!this.iterator) {
      this.iterator = this.sink.samples(Math.max(0, time))
      const first = await this.iterator.next()
      if (first.done) {
        this.ended = true
        return null
      }
      this.current = first.value
    }
    // Hold the last frame at or before `time`: advance only while the next frame is not later.
    while (!this.ended) {
      if (!this.peek) {
        const next = await this.iterator.next()
        if (next.done) {
          this.ended = true
          break
        }
        this.peek = next.value
      }
      if (this.peek.timestamp <= time + 1e-6) {
        this.current?.close()
        this.current = this.peek
        this.peek = null
      } else {
        break
      }
    }
    // A stream whose first frame is still ahead of the requested moment has no frame there.
    return this.current && this.current.timestamp <= time + 1e-6 ? this.current : null
  }

  async dispose(): Promise<void> {
    await this.reset()
  }

  private async reset(): Promise<void> {
    this.peek?.close()
    this.peek = null
    this.current?.close()
    this.current = null
    const iterator = this.iterator
    this.iterator = null
    this.ended = false
    if (iterator) await iterator.return()
  }
}

/** A still picture, as opposed to a clip with frames. */
const STILL = /\.(png|jpe?g|webp|gif|avif|bmp|svg)$/i

/**
 * Why a source cannot be read, in words a caller can act on.
 *
 * MediaBunny's own message names the codec at best; what the caller needs is the file and the
 * remedy. The decoder is Chromium's, so the limits are Chromium's: HEVC needs a hardware decoder
 * and ProRes is not read at all.
 */
function undecodable(path: string, error: unknown): Error {
  const why = error instanceof Error ? error.message : String(error)
  return new Error(
    `${path}: ${why}. Chromium reads H.264/VP9 and most MOV; HEVC needs a hardware decoder, ` +
      'and ProRes is not supported — convert the source to H.264 MP4 and export again.',
  )
}

/** Byte-for-byte equality of two RGBA frames (used to collapse held GIF/WebP frames). */
function sameFrame(left: Uint8ClampedArray, right: Uint8ClampedArray): boolean {
  if (left.length !== right.length) return false
  for (let i = 0; i < left.length; i += 1) {
    if (left[i] !== right[i]) return false
  }
  return true
}

/**
 * Ceiling for an in-memory animated image: GIF and WebP collect every frame before encoding, so a
 * long or high-resolution cut would otherwise hold gigabytes of RGBA. 40M pixels is ~160 MB of
 * raw frames; longer cuts belong in a video container.
 */
const MAX_ANIMATED_FRAMES = 600
const MAX_ANIMATED_PIXELS = 40_000_000

function assertAnimatedBudget(kind: string, frameCount: number, width: number, height: number): void {
  if (frameCount > MAX_ANIMATED_FRAMES || frameCount * width * height > MAX_ANIMATED_PIXELS) {
    throw new Error(
      `this cut is too long for an animated ${kind} (${frameCount} frames at ${width}×${height}); shorten the range or export WebM/MP4`,
    )
  }
}

/** The gain at a clip-relative moment: linear fade in, linear fade out, whichever is lower. */
function fadeGainAt(
  volume: number,
  duration: number,
  fadeIn: number,
  fadeOut: number,
  local: number,
): number {
  const inValue = fadeIn > 0 ? Math.min(1, Math.max(0, local / fadeIn)) : 1
  const outValue = fadeOut > 0 ? Math.min(1, Math.max(0, (duration - local) / fadeOut)) : 1
  return volume * Math.min(inValue, outValue)
}

/** How much of the timeline one audio render covers. Long cuts do not become one huge buffer. */
const AUDIO_CHUNK_SECONDS = 15
const SAMPLE_RATE = 48_000
const CHANNELS = 2

/**
 * Render one flattened cut into whatever the bridge's `sendChunk` writes to.
 *
 * Shared by the Electron hidden window and the Web UI tab, so both doors encode the same frames
 * with the same settings. A failure rejects; the caller reports it through its own door.
 */
export async function renderExportJob(
  job: ExportJob,
  bridge: ExportBridge,
  options: { signal?: AbortSignal; createMotionWorker?: MotionWorkerFactory } = {},
): Promise<ExportReport> {
  const throwIfAborted = (): void => {
    if (options.signal?.aborted) throw exportAbortError()
  }
  const transparent = job.transparent === true
  if (transparent && job.container !== 'webm') {
    throw new Error(
      job.container === 'gif' || job.container === 'webp'
        ? `${job.container} export is already transparent; drop the transparent flag`
        : 'a transparent export needs the WebM container (VP9/VP8 alpha); MP4 has no alpha channel',
    )
  }
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(2, Math.round(job.width))
  canvas.height = Math.max(2, Math.round(job.height))
  // Rasterize on the CPU: an accelerated canvas hands WebCodecs a GPU snapshot whose raster work
  // can still be in flight, which showed up as occasional corrupted macroblocks near the bottom
  // of a frame. Software rasterization finishes every draw before `new VideoFrame(canvas)`.
  const ctx = canvas.getContext('2d', { alpha: transparent, willReadFrequently: true })
  if (!ctx) throw new Error('this window has no 2d canvas')
  if (transparent) {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
  } else {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  /** Sound only: the picture loop is empty, so no frame is ever drawn or encoded. */
  const audioOnly = job.audioOnly === true || job.container === 'mp3'

  // The document's own length when the plan carried it: a hidden overlay's tail still occupies
  // the timeline, so the film keeps the duration the player shows (trailing black/silence).
  // Use the same millisecond timebase as the timeline: a sliced range such as 5.6 - 4.6 must not
  // carry binary float error into the frame count (that would add a trailing frame).
  const rawDuration = Math.max(
    job.duration ?? 0,
    job.clips.reduce((end, clip) => Math.max(end, clip.start + clip.duration), 0),
    job.overlays.reduce((end, overlay) => Math.max(end, overlay.start + overlay.duration), 0),
    (job.audioOverlays ?? []).reduce(
      (end, overlay) => Math.max(end, overlay.start + overlay.duration),
      0,
    ),
  )
  const durationMs = Math.round(rawDuration * 1000)
  const duration = durationMs / 1000
  if (duration <= 0) throw new Error('this cut has no duration')
  // Text is drawn only after every project font is loaded and proven to cover its glyphs; a
  // missing font or glyph fails the export instead of falling back to a system font.
  if (!audioOnly) {
    await ensureTimelineFonts(job.overlays, {
      fontDirectory: job.fontDirectory ?? '',
      readFile: (absolutePath) => bridge.readFile(absolutePath),
    })
  }
  const inputs: Input[] = []
  /** Set once the muxer exists, so an aborted or failed render releases its encoders. */
  let activeOutput: Output | null = null
  let outputFinalized = false

  try {
    /** One MediaBunny input per source file, read in ranges instead of loaded whole. */
    const mediaInputs = new Map<string, Promise<Input>>()
    const inputOf = (path: string): Promise<Input> => {
      const known = mediaInputs.get(path)
      if (known) return known
      const opening = (async () => {
        const input = new Input({
          formats: ALL_FORMATS,
          source: new CustomSource({
            getSize: () => bridge.fileSize(path),
            read: (start, end) => bridge.readFileRange(path, start, end),
            prefetchProfile: 'fileSystem',
          }),
        })
        inputs.push(input)
        return input
      })()
      mediaInputs.set(path, opening)
      return opening
    }

    interface AudioTrackInfo {
      track: InputAudioTrack
      sampleRate: number
      channels: number
      /** Source duration from the container metadata, when it says. */
      duration: number | null
    }
    const audioTracks = new Map<string, Promise<AudioTrackInfo | null>>()
    const audioInfoOf = (path: string): Promise<AudioTrackInfo | null> => {
      const known = audioTracks.get(path)
      if (known) return known
      const opening = (async (): Promise<AudioTrackInfo | null> => {
        try {
          const input = await inputOf(path)
          const track = await input.getPrimaryAudioTrack()
          if (!track || !(await track.canDecode())) return null
          const [sampleRate, channels, duration] = await Promise.all([
            track.getSampleRate(),
            track.getNumberOfChannels(),
            track.getDurationFromMetadata().catch(() => null),
          ])
          if (!(sampleRate > 0) || !(channels > 0)) return null
          return { track, sampleRate, channels, duration }
        } catch {
          // A source without a decodable audio track is silent, not a failed export.
          return null
        }
      })()
      audioTracks.set(path, opening)
      return opening
    }

    const mastering = new Map<string, Promise<{ gain: number; gate: Float32Array } | null>>()
    /** Loudness and gate curve, measured once in a streaming pass only if an effect asks for it. */
    const masteringOf = (path: string): Promise<{ gain: number; gate: Float32Array } | null> => {
      const known = mastering.get(path)
      if (known) return known
      const opening = (async () => {
        const info = await audioInfoOf(path)
        if (!info) return null
        try {
          const meter = new MasteringMeter(info.sampleRate)
          for await (const sample of new AudioSampleSink(info.track).samples()) {
            try {
              const frames = sample.numberOfFrames
              if (frames <= 0) continue
              const channels = Array.from({ length: sample.numberOfChannels }, (_, index) => {
                const plane = new Float32Array(frames)
                sample.copyTo(plane, { planeIndex: index, format: 'f32-planar' })
                return plane
              })
              meter.add(channels, Math.round(sample.timestamp * info.sampleRate))
            } finally {
              sample.close()
            }
          }
          const { rms, gate } = meter.finish()
          return { gain: normalizationGain(rms), gate }
        } catch {
          return null
        }
      })()
      mastering.set(path, opening)
      return opening
    }

    /** Decode just the decoded-audio span `[start, end)` of a source, at its native sample rate. */
    const audioSegmentOf = async (
      path: string,
      start: number,
      end: number,
    ): Promise<AudioBuffer | null> => {
      if (!(end > start)) return null
      const info = await audioInfoOf(path)
      if (!info) return null
      const rate = info.sampleRate
      const length = Math.max(1, Math.ceil((end - start) * rate))
      try {
        const segment = new AudioBuffer({ length, numberOfChannels: info.channels, sampleRate: rate })
        let wrote = false
        for await (const sample of new AudioSampleSink(info.track).samples(Math.max(0, start), end)) {
          try {
            const frames = sample.numberOfFrames
            if (frames <= 0 || sample.sampleRate !== rate) continue
            const sampleStart = sample.timestamp
            const sampleEnd = sampleStart + frames / rate
            const lo = Math.max(start, 0, sampleStart)
            const hi = Math.min(end, sampleEnd)
            if (hi <= lo) continue
            const sourceOffset = Math.round((lo - sampleStart) * rate)
            const destOffset = Math.round((lo - start) * rate)
            const count = Math.min(
              Math.round((hi - lo) * rate),
              frames - sourceOffset,
              length - destOffset,
            )
            if (count <= 0) continue
            for (let channel = 0; channel < Math.min(info.channels, sample.numberOfChannels); channel += 1) {
              const plane = new Float32Array(count)
              sample.copyTo(plane, {
                planeIndex: channel,
                format: 'f32-planar',
                frameOffset: sourceOffset,
                frameCount: count,
              })
              segment.copyToChannel(plane, channel, destOffset)
            }
            wrote = true
          } finally {
            sample.close()
          }
        }
        return wrote ? segment : null
      } catch {
        return null
      }
    }

    // ── Sound: decode each chunk's range on demand, then mix in chunks ───────────────────────
    /** One sound source on the timeline: a clip's own audio, or a picture-in-picture's. */
    interface Sound {
      path: string
      start: number
      in: number
      duration: number
      volume: number
      fadeIn: number
      fadeOut: number
      audioFadeIn: number
      audioFadeOut: number
      trackFadeIn: number
      trackFadeOut: number
      trackStart?: number
      trackEnd?: number
      automation?: VolumePoint[]
      audioEffect?: AudioEffect
      speed: number
    }
    const sounds: Sound[] = [
      ...job.clips
        .filter((clip) => clip.kind !== 'image' && !clip.muted && (clip.volume ?? 1) > 0)
        .map((clip) => ({
          path: clip.path,
          start: clip.start,
          in: clip.in,
          duration: clip.duration,
          volume: Math.min(1, Math.max(0, clip.volume ?? 1)),
          fadeIn: Math.max(0, clip.fadeIn ?? 0),
          fadeOut: Math.max(0, clip.fadeOut ?? 0),
          audioFadeIn: Math.max(0, clip.audioFadeIn ?? 0),
          audioFadeOut: Math.max(0, clip.audioFadeOut ?? 0),
          trackFadeIn: Math.max(0, clip.trackFadeIn ?? 0),
          trackFadeOut: Math.max(0, clip.trackFadeOut ?? 0),
          ...(clip.trackStart !== undefined ? { trackStart: clip.trackStart } : {}),
          ...(clip.trackEnd !== undefined ? { trackEnd: clip.trackEnd } : {}),
          speed: Math.min(100, Math.max(0.1, clip.speed ?? 1)),
          ...(clip.automation?.length ? { automation: clip.automation } : {}),
          ...(clip.audioEffect ? { audioEffect: clip.audioEffect } : {}),
        })),
      // A picture-in-picture carries sound only when it says so; the panel keeps it silent by
      // default, so an added box never talks over the picture unexpectedly. Hidden overlay tracks
      // only drop their picture: a sound-carrying box there is mixed from `audioOverlays`.
      ...([...job.overlays, ...(job.audioOverlays ?? [])])
        .filter(
          (overlay) =>
            overlay.kind === 'media' &&
            !!overlay.src &&
            !STILL.test(overlay.src) &&
            overlay.muted === false &&
            (overlay.volume ?? 1) > 0,
        )
        .map((overlay) => ({
          path: overlay.src!,
          start: overlay.start,
          in: overlay.in ?? 0,
          duration: overlay.duration,
          volume: Math.min(1, Math.max(0, overlay.volume ?? 1)),
          fadeIn: 0,
          fadeOut: 0,
          audioFadeIn: 0,
          audioFadeOut: 0,
          trackFadeIn: 0,
          trackFadeOut: 0,
          speed: 1,
        })),
    ]
    // Sound is rendered only after the encoder is ready: short chunks go into the audio track, so
    // neither a long cut nor a long source is ever held as one giant buffer.
    let audioFrames = 0
    // A high playback speed consumes more source seconds per timeline second; shorten the chunk
    // so one chunk never asks for more than half a minute of source audio.
    const MAX_AUDIO_SOURCE_SECONDS = 30
    const audioChunkSeconds = Math.max(
      0.25,
      Math.min(
        AUDIO_CHUNK_SECONDS,
        MAX_AUDIO_SOURCE_SECONDS / Math.max(1, ...sounds.map((sound) => sound.speed)),
      ),
    )

    let hasAudibleSound = false
    for (const sound of sounds) {
      if (await audioInfoOf(sound.path)) {
        hasAudibleSound = true
        break
      }
    }
    if (audioOnly && !hasAudibleSound) {
      throw new Error('This cut has no sound to export — unmute a clip or add audio first.')
    }

    /**
     * One short slice of the mix, rendered offline.
     *
     * Shared by both audio paths: the muxed track (MP4/WebM) and the bare MP3 stream, so a change
     * to gain, effect or speed reaches both.
     */
    const renderSoundChunk = async (start: number, length: number): Promise<AudioBuffer> => {
      throwIfAborted()
      const offline = new OfflineAudioContext(
        CHANNELS,
        Math.max(1, Math.ceil(length * SAMPLE_RATE)),
        SAMPLE_RATE,
      )
      for (const sound of sounds) {
        const from = Math.max(sound.start, start)
        const to = Math.min(sound.start + sound.duration, start + length)
        if (to <= from) continue
        const info = await audioInfoOf(sound.path)
        if (!info) continue
        const offset = Math.max(0, sound.in + (from - sound.start) * sound.speed)
        const requested = to - from
        const playable =
          info.duration !== null
            ? Math.min(requested, Math.max(0, (info.duration - offset) / sound.speed))
            : requested
        if (playable <= 0.01) continue
        const segment = await audioSegmentOf(sound.path, offset, offset + playable * sound.speed)
        if (!segment) continue
        const actualPlayable = Math.min(playable, segment.duration / sound.speed)
        if (actualPlayable <= 0.01) continue

        const gain = offline.createGain()
        const masterAt = (time: number) => {
          const fadeIn = Math.max(0, job.masterFade?.fadeIn ?? 0)
          const fadeOut = Math.max(0, job.masterFade?.fadeOut ?? 0)
          const inValue = fadeIn > 0 ? Math.min(1, Math.max(0, time / fadeIn)) : 1
          const outValue = fadeOut > 0 ? Math.min(1, Math.max(0, (duration - time) / fadeOut)) : 1
          return Math.min(inValue, outValue)
        }
        const levelAt = (time: number) => {
          const local = time - sound.start
          const clip = fadeGainAt(sound.volume, sound.duration, sound.fadeIn, sound.fadeOut, local)
          const crossIn =
            sound.audioFadeIn > 0 ? Math.min(1, Math.max(0, local / sound.audioFadeIn)) : 1
          const crossOut =
            sound.audioFadeOut > 0
              ? Math.min(1, Math.max(0, (sound.duration - local) / sound.audioFadeOut))
              : 1
          const track =
            sound.trackStart !== undefined && sound.trackEnd !== undefined
              ? fadeGainAt(
                  1,
                  sound.trackEnd - sound.trackStart,
                  sound.trackFadeIn,
                  sound.trackFadeOut,
                  time - sound.trackStart,
                )
              : 1
          return (
            clip *
            Math.min(crossIn, crossOut) *
            track *
            masterAt(time) *
            automationGainAt(sound.automation, local)
          )
        }
        gain.gain.setValueAtTime(levelAt(from), from - start)
        // Fade edges, crossfades, track/master fades and keyframes inside this chunk become ramp
        // targets; a chunk boundary re-schedules the level, so the envelope stays continuous.
        const edges = [
          ...(sound.fadeIn > 0 ? [sound.start + sound.fadeIn] : []),
          ...(sound.fadeOut > 0 ? [sound.start + sound.duration - sound.fadeOut] : []),
          ...(sound.audioFadeIn > 0 ? [sound.start + sound.audioFadeIn] : []),
          ...(sound.audioFadeOut > 0 ? [sound.start + sound.duration - sound.audioFadeOut] : []),
          ...(sound.trackFadeIn > 0 && sound.trackStart !== undefined
            ? [sound.trackStart + sound.trackFadeIn]
            : []),
          ...(sound.trackFadeOut > 0 && sound.trackEnd !== undefined
            ? [sound.trackEnd - sound.trackFadeOut]
            : []),
          ...(job.masterFade?.fadeIn ? [job.masterFade.fadeIn] : []),
          ...(job.masterFade?.fadeOut ? [duration - job.masterFade.fadeOut] : []),
          ...(sound.automation ?? []).map((point) => sound.start + point.time),
        ]
          .filter((time) => time > from && time < to)
          .sort((left, right) => left - right)
        for (const time of edges) {
          gain.gain.linearRampToValueAtTime(levelAt(time), time - start)
        }
        gain.connect(offline.destination)
        const node = offline.createBufferSource()
        node.buffer = segment
        // Varispeed, the same as the preview: the pitch follows the speed.
        node.playbackRate.value = sound.speed
        // The tone chain sits between the source and the gain stage, exactly as in the preview.
        const chain = createAudioEffectChain(offline, sound.audioEffect)
        node.connect(chain.input)
        let tail: AudioNode = chain.output
        const needsMastering =
          sound.audioEffect?.denoise === true || sound.audioEffect?.normalize === true
        const mastered = needsMastering ? await masteringOf(sound.path) : null
        let gate: GainNode | undefined
        if (sound.audioEffect?.denoise === true && mastered) {
          gate = offline.createGain()
          tail.connect(gate)
          tail = gate
        }
        if (sound.audioEffect?.normalize === true && mastered) {
          const makeup = offline.createGain()
          makeup.gain.value = mastered.gain
          tail.connect(makeup)
          tail = makeup
        }
        tail.connect(gain)
        if (gate && mastered) {
          gate.gain.setValueCurveAtTime(
            gateWindowCurve(
              mastered.gate,
              offset,
              offset + actualPlayable * sound.speed,
              actualPlayable,
            ),
            from - start,
            actualPlayable,
          )
        }
        // The segment starts where `offset` points, so its own offset is zero; `duration` is in
        // the buffer's own seconds, so a speeded clip asks for `playable × speed` of source.
        node.start(from - start, 0, actualPlayable * sound.speed)
      }
      return offline.startRendering()
    }

    /** One chunk's channels as writable views over its own samples. */
    const channelsOf = (chunk: AudioBuffer): Float32Array[] =>
      Array.from({ length: chunk.numberOfChannels }, (_, index) => chunk.getChannelData(index))
    /** Largest stored sample across channels (linear amplitude). */
    const channelPeakOf = (channels: readonly Float32Array[]): number => {
      let peak = 0
      for (const channel of channels) {
        for (let index = 0; index < channel.length; index += 1) {
          const magnitude = Math.abs(channel[index] ?? 0)
          if (magnitude > peak) peak = magnitude
        }
      }
      return peak
    }
    /** Amplitude as dBFS, rounded to two decimals; null for silence. */
    const dbOf = (amplitude: number): number | null =>
      amplitude > 0 ? Math.round(20 * Math.log10(amplitude) * 100) / 100 : null

    /**
     * Emit the mixed sound chunk by chunk, in order, reporting progress between two ratios and
     * answering what the rendered sound came out as when a loudness target was asked for.
     *
     * Without a loudness target it is one pass: the mix exactly as it plays. With one it measures
     * the mix's gated loudness first (streaming, so never one big buffer), then renders it again
     * with the make-up gain that lands it on the target and a look-ahead peak limiter at -1 dBFS.
     * A mix whose gained peaks stay under the ceiling cannot be touched by the limiter, so that
     * take is exact and goes straight to the encoder. When the limiter does clamp peaks the result
     * can land under the target: that take is measured first (without emitting) and the gain
     * corrected — at most twice — before the final take is handed to the encoder and measured for
     * the report. A silent mix has nothing to measure and goes out untouched.
     */
    const forEachSoundChunk = async (
      emit: (chunk: AudioBuffer, start: number, length: number) => Promise<void> | void,
      progressFrom: number,
      progressTo: number,
    ): Promise<ExportLoudness | undefined> => {
      const ranges: Array<{ start: number; length: number }> = []
      for (let start = 0; start < duration; start += audioChunkSeconds) {
        ranges.push({ start, length: Math.min(audioChunkSeconds, duration - start) })
      }
      const report = (ratio: number) =>
        bridge.progress(
          progressFrom + (progressTo - progressFrom) * Math.max(0, Math.min(1, ratio)),
        )
      const target = job.loudnessTarget
      if (target === undefined) {
        for (const [index, range] of ranges.entries()) {
          throwIfAborted()
          await emit(await renderSoundChunk(range.start, range.length), range.start, range.length)
          report((index + 1) / ranges.length)
        }
        return undefined
      }
      // Pass 1: the mix as it plays — its gated loudness and its peak.
      const mixMeter = new LoudnessMeter(SAMPLE_RATE)
      let mixPeak = 0
      for (const [index, range] of ranges.entries()) {
        throwIfAborted()
        const channels = channelsOf(await renderSoundChunk(range.start, range.length))
        mixMeter.add(channels)
        const peak = channelPeakOf(channels)
        if (peak > mixPeak) mixPeak = peak
        report(((index + 1) / ranges.length) * 0.35)
      }
      const measured = ranges.length > 0 ? mixMeter.integratedLufs() : null
      if (measured === null) {
        // Silence (or no ranges): nothing to normalize, send the mix as it is.
        for (const [index, range] of ranges.entries()) {
          throwIfAborted()
          await emit(await renderSoundChunk(range.start, range.length), range.start, range.length)
          report((index + 1) / ranges.length)
        }
        return undefined
      }
      const ceiling = 10 ** (PEAK_LIMITER_CEILING_DB / 20)
      let gain = 10 ** ((target - measured) / 20)

      /** One complete take of the normalized mix: gain, limiter, and a measurement of what came out. */
      const renderNormalised = async (
        takeGain: number,
        deliver: ((chunk: AudioBuffer, start: number, length: number) => Promise<void> | void) | null,
        progressAt: (ratio: number) => void,
      ): Promise<{ integratedLufs: number | null; samplePeakDbfs: number | null }> => {
        const meter = new LoudnessMeter(SAMPLE_RATE)
        const limiter = new PeakLimiter(SAMPLE_RATE)
        let peak = 0
        let done = 0
        const applyGain = (chunk: AudioBuffer): void => {
          if (takeGain === 1) return
          for (const channel of channelsOf(chunk)) {
            for (let index = 0; index < channel.length; index += 1) {
              channel[index] = (channel[index] ?? 0) * takeGain
            }
          }
        }
        const finishChunk = async (
          entry: { chunk: AudioBuffer; start: number; length: number },
          lookAhead: readonly Float32Array[] | undefined,
        ): Promise<void> => {
          limiter.process(channelsOf(entry.chunk), lookAhead)
          const channels = channelsOf(entry.chunk)
          meter.add(channels)
          const seen = channelPeakOf(channels)
          if (seen > peak) peak = seen
          if (deliver) await deliver(entry.chunk, entry.start, entry.length)
          done += 1
          progressAt(done / ranges.length)
        }
        // One chunk is held back so its tail can look into the next chunk's head; the gain curve
        // is continuous across the seam, and the last chunk flushes with no look-ahead.
        let pending: { chunk: AudioBuffer; start: number; length: number } | null = null
        for (const range of ranges) {
          throwIfAborted()
          const chunk = await renderSoundChunk(range.start, range.length)
          applyGain(chunk)
          const previous = pending
          pending = { chunk, start: range.start, length: range.length }
          if (previous) await finishChunk(previous, channelsOf(chunk))
        }
        if (pending) await finishChunk(pending, undefined)
        return { integratedLufs: meter.integratedLufs(), samplePeakDbfs: dbOf(peak) }
      }

      // The limiter only touches a take whose gained peaks poke past the ceiling; unclamped it is
      // exact by construction, so it needs no trial. Clamped takes are measured, corrected and
      // re-measured before anything is emitted to the encoder.
      let progressCursor = 0.35
      if (mixPeak * gain > ceiling) {
        for (let attempt = 0; attempt < 2; attempt += 1) {
          const span = 0.05
          const trial = await renderNormalised(gain, null, (ratio) =>
            report(progressCursor + ratio * span),
          )
          progressCursor += span
          if (trial.integratedLufs === null) break
          const offBy = target - trial.integratedLufs
          if (Math.abs(offBy) <= LOUDNESS_TOLERANCE_LU) break
          gain *= 10 ** (offBy / 20)
        }
      }
      const final = await renderNormalised(gain, emit, (ratio) =>
        report(progressCursor + ratio * (1 - progressCursor)),
      )
      return { target, integratedLufs: final.integratedLufs, samplePeakDbfs: final.samplePeakDbfs }
    }

    // ── MP3: a bare frame stream, so LAME writes the file directly ────────────────────────────
    // No muxer is involved: each encoded frame is appended at its own offset.
    if (job.container === 'mp3') {
      const encoder = await createMp3Encoder()
      encoder.configure({ sampleRate: SAMPLE_RATE, channels: CHANNELS, bitrate: 128 })
      let position = 0
      const write = (bytes: Uint8Array): void => {
        if (bytes.length === 0) return
        // The encoder owns the view it returns; copy before the next call replaces it.
        const copy = bytes.slice()
        bridge.sendChunk(copy, position)
        position += copy.length
      }
      const loudness = await forEachSoundChunk(
        (chunk) => {
          const left = chunk.getChannelData(0)
          const right = chunk.numberOfChannels > 1 ? chunk.getChannelData(1) : left
          write(encoder.encode([left, right]))
        },
        0,
        0.98,
      )
      write(encoder.finalize())
      bridge.progress(1)
      return loudness ? { loudness } : {}
    }

    // ── Frame sources: shared by the video loop and the GIF writer ───────────────────────────
    const frame = 1 / Math.max(1, job.fps)
    const sinks = new Map<string, Promise<VideoSampleSink | null>>()
    const bitmaps = new Map<string, Promise<ImageBitmap | null>>()
    const readers = new Map<object, Promise<VideoFrameReader | null>>()
    const openReaders = new Set<VideoFrameReader>()

    const sinkOf = (path: string): Promise<VideoSampleSink | null> => {
      const known = sinks.get(path)
      if (known) return known
      const opening = (async () => {
        try {
          const input = await inputOf(path)
          const track = await input.getPrimaryVideoTrack()
          return track ? new VideoSampleSink(track) : null
        } catch (error) {
          throw undecodable(path, error)
        }
      })()
      sinks.set(path, opening)
      return opening
    }

    const bitmapOf = (path: string): Promise<ImageBitmap | null> => {
      const known = bitmaps.get(path)
      if (known) return known
      const opening = (async () => {
        try {
          return await createImageBitmap(new Blob([await bridge.readFile(path)]))
        } catch (error) {
          throw undecodable(path, error)
        }
      })()
      bitmaps.set(path, opening)
      return opening
    }

    const imagePicture = async (path: string): Promise<Picture | null> => {
      const bitmap = await bitmapOf(path)
      return bitmap
        ? {
            width: bitmap.width,
            height: bitmap.height,
            draw: (target, x, y, width, height) => target.drawImage(bitmap, x, y, width, height),
          }
        : null
    }

    /** One stream's frame reader: the clip or overlay object itself is the stream's identity. */
    const readerFor = (owner: object, path: string): Promise<VideoFrameReader | null> => {
      const known = readers.get(owner)
      if (known) return known
      const opening = (async () => {
        const sink = await sinkOf(path)
        if (!sink) return null
        const reader = new VideoFrameReader(sink)
        openReaders.add(reader)
        return reader
      })()
      readers.set(owner, opening)
      return opening
    }

    /** One decoded frame as a `Picture`, so the shared compositor can paint it. */
    const videoPicture = async (owner: object, path: string, sourceTime: number): Promise<Picture | null> => {
      const reader = await readerFor(owner, path)
      const sample = reader ? await reader.frameAt(sourceTime) : null
      if (!sample) return null
      return {
        width: sample.displayWidth,
        height: sample.displayHeight,
        draw: (target, x, y, width, height) => sample.draw(target, x, y, width, height),
      }
    }

    const motionHostRef: { current: MotionHost | null } = { current: null }
    const motionOf = job.motionComponents
      ? async (overlay: EditOverlay, local: number): Promise<Picture | null> => {
          if (!motionHostRef.current) {
            motionHostRef.current = new MotionHost({
              width: canvas.width,
              height: canvas.height,
              components: job.motionComponents!,
              fontReader: {
                fontDirectory: job.fontDirectory ?? '',
                readFile: (absolutePath) => bridge.readFile(absolutePath),
              },
              ...(options.createMotionWorker ? { createWorker: options.createMotionWorker } : {}),
              onFailure: ({ componentId, kind, message }) => {
                console.warn(`[edit-export] motion ${componentId} (${kind}): ${message}`)
              },
            })
          }
          return motionHostRef.current.frame(
            {
              id: overlay.id,
              componentId: overlay.componentId,
              params: overlay.params,
              seed: overlay.seed,
            },
            local,
          )
        }
      : undefined

    // ── GIF: transparent animated sticker, encoded from RGBA frames in memory ────────────────
    if (job.container === 'gif') {
      const gifCanvas = document.createElement('canvas')
      gifCanvas.width = canvas.width
      gifCanvas.height = canvas.height
      // Alpha stays on: the ground is cleared, not painted, and the GIF writer reads the alpha.
      const gifCtx = gifCanvas.getContext('2d', { alpha: true, willReadFrequently: true })
      if (!gifCtx) throw new Error('this window has no 2d canvas')
      const gifFrames: GifFrame[] = []
      const gifFrameCount = Math.max(1, Math.ceil((durationMs * job.fps) / 1000 - 1e-6))
      assertAnimatedBudget('GIF', gifFrameCount, gifCanvas.width, gifCanvas.height)
      try {
        for (let index = 0; index < gifFrameCount; index += 1) {
          throwIfAborted()
          const time = index / job.fps
          await drawComposition({
            ctx: gifCtx,
            canvas: gifCanvas,
            clips: job.clips,
            overlays: job.overlays,
            time,
            bufferMotion: false,
            background: 'transparent',
            pictureOf: (clip, local) =>
              clip.kind === 'image'
                ? imagePicture(clip.path)
                : videoPicture(clip, clip.path, clipSourceTime(clip, local)),
            overlayPictureOf: (overlay, local) => {
              if (!overlay.src) return null
              const sourceTime = (overlay.in ?? 0) + local
              return STILL.test(overlay.src)
                ? imagePicture(overlay.src)
                : videoPicture(overlay, overlay.src, sourceTime)
            },
            ...(motionOf ? { motionOf } : {}),
            fontFamilyOf: loadedFontFamilyCss,
          })
          const image = gifCtx.getImageData(0, 0, gifCanvas.width, gifCanvas.height)
          const data = new Uint8ClampedArray(image.data)
          const previous = gifFrames[gifFrames.length - 1]
          // Identical consecutive frames collapse into one longer delay, so a held still stays
          // one frame instead of fifteen copies of itself.
          if (previous && sameFrame(previous.data, data)) previous.delayMs += frame * 1000
          else gifFrames.push({ data, delayMs: frame * 1000 })
          bridge.progress(0.02 + ((index + 1) / gifFrameCount) * 0.93)
        }
      } finally {
        motionHostRef.current?.dispose()
        await Promise.allSettled([...openReaders].map((reader) => reader.dispose()))
        const loadedBitmaps = await Promise.allSettled([...bitmaps.values()])
        for (const loaded of loadedBitmaps) {
          if (loaded.status === 'fulfilled') loaded.value?.close()
        }
      }
      bridge.progress(0.95)
      const encoded = encodeGif(gifCanvas.width, gifCanvas.height, gifFrames, { loop: 0 })
      bridge.sendChunk(encoded, 0)
      bridge.progress(1)
      return {}
    }

    // ── WebP: the same transparent sticker with eight bits of alpha ──────────────────────────
    if (job.container === 'webp') {
      const webpCanvas = document.createElement('canvas')
      webpCanvas.width = canvas.width
      webpCanvas.height = canvas.height
      const webpCtx = webpCanvas.getContext('2d', { alpha: true, willReadFrequently: true })
      if (!webpCtx) throw new Error('this window has no 2d canvas')
      // The canvas's native WebP encoder gives VP8+ALPH per frame; the shared assembler wraps
      // those bitstreams in the animation container. Quality follows the export tier.
      const webpQuality =
        job.quality === 'low'
          ? 0.6
          : job.quality === 'medium'
            ? 0.75
            : job.quality === 'very-high'
              ? 0.95
              : 0.86
      const encodeStill = (): Promise<Uint8Array> =>
        new Promise((resolve, reject) => {
          webpCanvas.toBlob(
            (blob) => {
              if (!blob) {
                reject(new Error('this window cannot encode WebP'))
                return
              }
              blob.arrayBuffer().then((buffer) => resolve(new Uint8Array(buffer)), reject)
            },
            'image/webp',
            webpQuality,
          )
        })
      const webpFrames: WebpFrame[] = []
      const webpFrameCount = Math.max(1, Math.ceil((durationMs * job.fps) / 1000 - 1e-6))
      assertAnimatedBudget('WebP', webpFrameCount, webpCanvas.width, webpCanvas.height)
      /** Previous frame's RGBA only, for collapsing identical frames without retaining every frame. */
      let webpLastPixels: Uint8ClampedArray | null = null
      try {
        for (let index = 0; index < webpFrameCount; index += 1) {
          throwIfAborted()
          const time = index / job.fps
          await drawComposition({
            ctx: webpCtx,
            canvas: webpCanvas,
            clips: job.clips,
            overlays: job.overlays,
            time,
            bufferMotion: false,
            background: 'transparent',
            pictureOf: (clip, local) =>
              clip.kind === 'image'
                ? imagePicture(clip.path)
                : videoPicture(clip, clip.path, clipSourceTime(clip, local)),
            overlayPictureOf: (overlay, local) => {
              if (!overlay.src) return null
              const sourceTime = (overlay.in ?? 0) + local
              return STILL.test(overlay.src)
                ? imagePicture(overlay.src)
                : videoPicture(overlay, overlay.src, sourceTime)
            },
            ...(motionOf ? { motionOf } : {}),
            fontFamilyOf: loadedFontFamilyCss,
          })
          const image = webpCtx.getImageData(0, 0, webpCanvas.width, webpCanvas.height)
          const data = new Uint8ClampedArray(image.data)
          if (webpLastPixels && sameFrame(webpLastPixels, data)) {
            const last = webpFrames[webpFrames.length - 1]!
            last.delayMs += frame * 1000
          } else {
            const still = await encodeStill()
            webpFrames.push({ data: still, delayMs: frame * 1000 })
            webpLastPixels = data
          }
          bridge.progress(0.02 + ((index + 1) / webpFrameCount) * 0.93)
        }
      } finally {
        motionHostRef.current?.dispose()
        await Promise.allSettled([...openReaders].map((reader) => reader.dispose()))
        const loadedBitmaps = await Promise.allSettled([...bitmaps.values()])
        for (const loaded of loadedBitmaps) {
          if (loaded.status === 'fulfilled') loaded.value?.close()
        }
      }
      bridge.progress(0.95)
      const encoded = encodeAnimatedWebp(webpCanvas.width, webpCanvas.height, webpFrames, {
        loop: 0,
        alpha: true,
      })
      bridge.sendChunk(encoded, 0)
      bridge.progress(1)
      return {}
    }

    // ── Container, and what this machine can encode into it ──────────────────────────────────
    // A holder rather than a plain `let`: the callback runs inside the muxer, and TypeScript's
    // control-flow narrowing would otherwise think this stays null after `finalize()`.
    const movie: { current: { bytes: Uint8Array; position: number } | null } = { current: null }
    const format =
      job.container === 'webm'
        ? new WebMOutputFormat()
        : new Mp4OutputFormat({
            fastStart: false,
            onMoov: (bytes, position) => {
              movie.current = { bytes, position }
            },
          })

    // Preference order first, then anything else the format can mux — this is the same “probe,
    // never assume” rule OpenReel uses, so a machine without H.264 still exports. A transparent
    // WebM only offers VP9/VP8: the alpha side data is defined for those codecs.
    const videoPreference =
      job.container !== 'webm' ? ['avc', 'hevc', 'av1', 'vp9'] : transparent ? ['vp9', 'vp8'] : ['vp9', 'vp8', 'av1']
    const supportedVideo = format.getSupportedVideoCodecs()
    const videoCandidates = [
      ...(videoPreference.filter((codec) => supportedVideo.includes(codec as VideoCodec)) as VideoCodec[]),
      ...(transparent ? [] : supportedVideo.filter((codec) => !videoPreference.includes(codec))),
    ]
    // An explicit bitrate is a promise about the file; a tier is a promise about the look.
    // `preferBitrate` keeps a named tier predictable instead of silently switching to a quantizer.
    const videoQuality =
      job.videoBitrate !== undefined
        ? new Quality({ bitrate: job.videoBitrate })
        : job.quality
          ? new Quality({ quality: job.quality, preferBitrate: true })
          : QUALITY_HIGH
    // An audio-only job never asks the machine for a picture codec.
    let videoCodec: VideoCodec | null = null
    if (!audioOnly) {
      videoCodec = await getFirstEncodableVideoCodec(videoCandidates, {
        width: canvas.width,
        height: canvas.height,
        frameRate: job.fps,
        quality: videoQuality,
      })
      if (!videoCodec) {
        throw new Error(
          `This machine cannot encode ${job.container.toUpperCase()} at ${canvas.width}×${canvas.height}. Try WebM.`,
        )
      }
    }

    let audioCodec: AudioCodec | null = null
    if (hasAudibleSound) {
      const audioPreference = job.container === 'webm' ? ['opus', 'vorbis', 'aac', 'mp3'] : ['aac', 'mp3', 'opus', 'vorbis']
      const supportedAudio = format.getSupportedAudioCodecs() as AudioCodec[]
      const audioCandidates = [
        ...(audioPreference.filter((codec) => supportedAudio.includes(codec as AudioCodec)) as AudioCodec[]),
        ...supportedAudio.filter((codec) => !audioPreference.includes(codec)),
      ]
      audioCodec = await getFirstEncodableAudioCodec(audioCandidates, {
        numberOfChannels: CHANNELS,
        sampleRate: SAMPLE_RATE,
        quality: QUALITY_HIGH,
      })
      if (!audioCodec) {
        throw new Error(`This machine cannot encode audio for ${job.container.toUpperCase()}.`)
      }
    }

    // AAC priming is a property of this machine's encoder. A probe that cannot verify itself
    // only costs the correction, not the export.
    let audioPriming: number | null = null
    if (audioCodec === 'aac' && job.container !== 'webm') {
      try {
        audioPriming = await measureAacPriming({ sampleRate: SAMPLE_RATE, channels: CHANNELS })
      } catch (error) {
        console.warn('[edit-export] audio priming could not be measured:', error)
      }
    }

    // ── Picture: one frame per output moment ──────────────────────────────────────────────────
    // An audio-only job renders no frames at all; the loop below is simply empty.
    // Range/output duration is half-open [0, duration): an exact frame boundary covers `n` frames,
    // never `n + 1`; the epsilon is in frame units and only absorbs float error.
    const frames = audioOnly
      ? 0
      : Math.max(1, Math.ceil((durationMs * job.fps) / 1000 - 1e-6))

    // ── Output: sound is submitted before the first frame, as OpenReel does ───────────────────
    const writable = new WritableStream<{ type: 'write'; data: Uint8Array; position: number }>({
      write(chunk) {
        bridge.sendChunk(chunk.data, chunk.position)
      },
    })
    const output = new Output({
      format,
      target: new StreamTarget(writable, { chunked: true }),
    })
    activeOutput = output
    const videoSource = videoCodec
      ? new CanvasSource(canvas, {
          codec: videoCodec,
          quality: videoQuality,
          ...(transparent ? { alpha: 'keep' as const } : {}),
        })
      : null
    const audioSource = audioCodec
      ? new AudioBufferSource({ codec: audioCodec, quality: QUALITY_HIGH })
      : null
    if (videoSource) output.addVideoTrack(videoSource, { frameRate: job.fps })
    if (audioSource) output.addAudioTrack(audioSource)
    await output.start()

    let loudness: ExportLoudness | undefined
    if (audioSource) {
      // Sound first, as OpenReel's backend does: the muxer sees the audio track complete before
      // the first picture frame.
      loudness = await forEachSoundChunk(
        async (chunk) => {
          await audioSource.add(chunk)
          audioFrames += chunk.length
        },
        audioOnly ? 0 : 0.01,
        audioOnly ? 0.98 : 0.05,
      )
    }

    try {
      for (let index = 0; index < frames; index += 1) {
        throwIfAborted()
        const time = index / job.fps
        // The same painter the preview uses; only where a frame comes from differs.
        await drawComposition({
          ctx,
          canvas,
          clips: job.clips,
          overlays: job.overlays,
          time,
          // Nothing watches this canvas: skip the preview's back buffer so every frame is drawn
          // straight onto the canvas that is snapshotted for the encoder.
          bufferMotion: false,
          ...(transparent ? { background: 'transparent' as const } : {}),
          pictureOf: (clip, local) =>
            clip.kind === 'image'
              ? imagePicture(clip.path)
              : videoPicture(clip, clip.path, clipSourceTime(clip, local)),
          overlayPictureOf: (overlay, local) => {
            if (!overlay.src) return null
            const sourceTime = (overlay.in ?? 0) + local
            return STILL.test(overlay.src)
              ? imagePicture(overlay.src)
              : videoPicture(overlay, overlay.src, sourceTime)
          },
          ...(motionOf ? { motionOf } : {}),
          fontFamilyOf: loadedFontFamilyCss,
        })

        // `add` resolving is the backpressure signal: it waits until the encoder and the muxer are
        // ready for another frame, so a long export does not pile up frames in memory.
        if (videoSource) await videoSource.add(time, frame)
        bridge.progress(0.05 + ((index + 1) / frames) * 0.95)
      }
    } finally {
      motionHostRef.current?.dispose()
      await Promise.allSettled([...openReaders].map((reader) => reader.dispose()))
      const loadedBitmaps = await Promise.allSettled([...bitmaps.values()])
      for (const loaded of loadedBitmaps) {
        if (loaded.status === 'fulfilled') loaded.value?.close()
      }
    }

    videoSource?.close()
    audioSource?.close()
    await output.finalize()
    outputFinalized = true

    // The MP4 was written with the encoder's own delay; tell players to skip it.
    if (audioPriming !== null && movie.current && audioFrames > 0) {
      try {
        const corrected = applyMp4AudioTiming(movie.current.bytes, audioPriming, SAMPLE_RATE, audioFrames)
        bridge.sendChunk(corrected, movie.current.position)
      } catch (error) {
        console.warn('[edit-export] audio timing could not be corrected:', error)
      }
    }

    bridge.progress(1)
    return loudness ? { loudness } : {}
  } finally {
    if (activeOutput && !outputFinalized) {
      await activeOutput.cancel().catch(() => undefined)
    }
    for (const input of inputs) {
      try {
        input.dispose()
      } catch {
        /* already released with the page */
      }
    }
  }
}
