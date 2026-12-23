/**
 * Lossless track copy — take a video's sound out, or remove its sound, without re-encoding.
 *
 * MediaBunny parses and writes containers in plain Node (the same library `probe-node` reads
 * headers with), so this runs in the host process: no hidden window, no ffmpeg, and every encoded
 * packet goes from the source container into the new one untouched. What comes out is the same
 * codecs at the same quality, minus the tracks that were left out.
 *
 * The output extension picks the container. A container that cannot hold a source's codec is
 * refused by name before anything is written, because the remedy is choosing another container,
 * not transcoding.
 */

import { existsSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { dirname, extname, resolve } from 'node:path'
import {
  ALL_FORMATS,
  AdtsOutputFormat,
  Conversion,
  FilePathSource,
  FilePathTarget,
  FlacOutputFormat,
  Input,
  MkvOutputFormat,
  MovOutputFormat,
  Mp4OutputFormat,
  Mp3OutputFormat,
  MpegTsOutputFormat,
  OggOutputFormat,
  Output,
  WavOutputFormat,
  WebMOutputFormat,
  type InputAudioTrack,
  type InputTrack,
  type InputVideoTrack,
  type MediaCodec,
  type OutputFormat,
} from 'mediabunny'

/** Which stream family the new file keeps; `all` copies both and only trims. */
export type RemuxKeep = 'video' | 'audio' | 'all'

export interface RemuxRecordingOptions {
  /** The source file. */
  path: string
  /** Where the new file lands; its extension picks the container. */
  out: string
  keep: RemuxKeep
  /** Start of the trimmed window, in milliseconds. Omitted/0 starts at the beginning. */
  trimStartMs?: number
  /** End of the trimmed window, in milliseconds. Omitted means to the end. */
  trimEndMs?: number
}

export interface RemuxRecordingResult {
  path: string
  /** Size of the file written, in bytes. */
  bytes: number
  durationMs: number
  /** The codec of the primary kept track (for example `avc` or `aac`). */
  codec: string
  /** How many tracks of the kept kind(s) were written. */
  tracks: number
  /** How many tracks of the other kind were left out. */
  droppedTracks: number
  width?: number
  height?: number
  sampleRate?: number
  channels?: number
}

const CONTAINERS: Record<string, () => OutputFormat> = {
  '.mp4': () => new Mp4OutputFormat(),
  '.m4v': () => new Mp4OutputFormat(),
  '.m4a': () => new Mp4OutputFormat(),
  '.mov': () => new MovOutputFormat(),
  '.webm': () => new WebMOutputFormat(),
  '.mkv': () => new MkvOutputFormat(),
  '.mp3': () => new Mp3OutputFormat(),
  '.wav': () => new WavOutputFormat(),
  '.ogg': () => new OggOutputFormat(),
  '.oga': () => new OggOutputFormat(),
  '.flac': () => new FlacOutputFormat(),
  '.aac': () => new AdtsOutputFormat(),
  '.ts': () => new MpegTsOutputFormat(),
  '.mts': () => new MpegTsOutputFormat(),
  '.m2ts': () => new MpegTsOutputFormat(),
}

const CODEC_NAMES: Record<string, string> = {
  avc: 'H.264',
  hevc: 'HEVC',
  vp8: 'VP8',
  vp9: 'VP9',
  av1: 'AV1',
  prores: 'ProRes',
  aac: 'AAC',
  mp3: 'MP3',
  opus: 'Opus',
  vorbis: 'Vorbis',
  flac: 'FLAC',
  ac3: 'AC-3',
  eac3: 'E-AC-3',
}

/** How a codec reads in a reply: `avc` → `H.264`, an unknown one stays its own name. */
export function codecLabel(codec: string): string {
  if (CODEC_NAMES[codec]) return CODEC_NAMES[codec]
  return codec.startsWith('pcm-') || codec === 'ulaw' || codec === 'alaw' ? 'PCM' : codec.toUpperCase()
}

/** Container names for an extension, in the words a refusal uses. */
const CONTAINER_HINT = '.mp4, .m4v, .m4a, .mov, .webm, .mkv, .mp3, .wav, .ogg, .flac, .aac, .ts'

/** Container extensions that can hold picture; used by video trim/split output naming. */
export const VIDEO_CONTAINER_EXTENSIONS = new Set([
  '.mp4',
  '.m4v',
  '.mov',
  '.webm',
  '.mkv',
  '.ts',
  '.mts',
  '.m2ts',
])

function samePath(left: string, right: string): boolean {
  const a = resolve(left)
  const b = resolve(right)
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}

/**
 * Copy one stream family (or both with `keep: 'all'`) into a new file, optionally trimming to a
 * time window. The copy is bit-for-bit: packets are moved between containers, never decoded or
 * re-encoded.
 */
export async function remuxRecording(
  options: RemuxRecordingOptions,
): Promise<RemuxRecordingResult> {
  const { path, out, keep, trimStartMs, trimEndMs } = options
  if (!existsSync(path)) throw new Error(`No recording at ${path}.`)
  if (samePath(path, out)) {
    throw new Error(
      '--out must be a different file than the input — this writes a new file and leaves the source as it is.',
    )
  }

  const extension = extname(out).toLowerCase()
  const makeFormat = CONTAINERS[extension]
  if (!makeFormat) {
    throw new Error(
      `Cannot tell the container for "${out}" — use an extension this can write: ${CONTAINER_HINT}.`,
    )
  }
  const format = makeFormat()

  const startMs = Math.max(0, trimStartMs ?? 0)
  const hasTrim = startMs > 0 || trimEndMs !== undefined
  if (trimStartMs !== undefined && trimStartMs < 0) throw new Error('--from must be >= 0.')
  if (hasTrim && trimEndMs !== undefined && trimEndMs <= startMs) {
    throw new Error(`Empty trim window: ${startMs / 1000}s–${trimEndMs / 1000}s.`)
  }

  const input = new Input({ formats: ALL_FORMATS, source: new FilePathSource(path) })
  const output = new Output({ format, target: new FilePathTarget(out) })
  try {
    const videoTracks = await input.getVideoTracks()
    const audioTracks = await input.getAudioTracks()

    if (keep === 'video') {
      if (videoTracks.length === 0) {
        throw new Error(`No video track in ${path} — this file has no picture to copy.`)
      }
      if (audioTracks.length === 0) {
        throw new Error(`No audio track in ${path} — there is nothing to remove.`)
      }
    } else if (keep === 'audio') {
      if (audioTracks.length === 0) {
        throw new Error(`No audio track in ${path} — there is nothing to separate.`)
      }
    } else if (videoTracks.length === 0 && audioTracks.length === 0) {
      throw new Error(`No video or audio track in ${path}.`)
    }

    const keptTracks: InputTrack[] =
      keep === 'video' ? videoTracks : keep === 'audio' ? audioTracks : [...videoTracks, ...audioTracks]
    const droppedTracks: InputTrack[] =
      keep === 'video' ? audioTracks : keep === 'audio' ? videoTracks : []

    const limits = format.getSupportedTrackCounts()
    if (keep === 'video' || keep === 'all') {
      const limit = limits.video.max
      if (videoTracks.length > limit) {
        throw new Error(
          `A ${extension} file holds at most ${limit} video track${limit === 1 ? '' : 's'}; ${path} has ${videoTracks.length}.`,
        )
      }
    }
    if (keep === 'audio' || keep === 'all') {
      const limit = limits.audio.max
      if (audioTracks.length > limit) {
        throw new Error(
          `A ${extension} file holds at most ${limit} audio track${limit === 1 ? '' : 's'}; ${path} has ${audioTracks.length}.`,
        )
      }
    }

    const codecs: MediaCodec[] = []
    let firstVideoCodec: MediaCodec | null = null
    let firstAudioCodec: MediaCodec | null = null
    for (const track of keptTracks) {
      const codec = await track.getCodec()
      const kind = track.isVideoTrack() ? 'video' : 'audio'
      if (!codec) throw new Error(`Could not read the ${kind} codec of ${path}.`)
      const supported: readonly string[] =
        track.isVideoTrack() ? format.getSupportedVideoCodecs() : format.getSupportedAudioCodecs()
      if (!supported.includes(codec)) {
        const sourceExtension = extname(path).toLowerCase()
        throw new Error(
          `A ${extension} file cannot hold ${codecLabel(codec)} ${kind}. ` +
            `Use a container that supports it${sourceExtension && sourceExtension !== extension ? ` — the source's own ${sourceExtension} works` : ''}.`,
        )
      }
      codecs.push(codec)
      if (track.isVideoTrack() && !firstVideoCodec) firstVideoCodec = codec
      if (!track.isVideoTrack() && !firstAudioCodec) firstAudioCodec = codec
    }

    const sourceDuration =
      (await input.getDurationFromMetadata(undefined, { skipLiveWait: true })) ??
      (await input.computeDuration(undefined, { skipLiveWait: true }))
    let trim: { start?: number; end?: number } | undefined
    let outputDurationSeconds = sourceDuration
    if (hasTrim) {
      let endMs = trimEndMs
      if (endMs === undefined) {
        endMs =
          Number.isFinite(sourceDuration) && sourceDuration > 0
            ? Math.round(sourceDuration * 1000)
            : undefined
      }
      if (endMs !== undefined && sourceDuration > 0 && endMs > sourceDuration * 1000) {
        endMs = Math.round(sourceDuration * 1000)
      }
      if (endMs === undefined || endMs <= startMs) {
        throw new Error(`Empty trim window: ${startMs / 1000}s–${(endMs ?? startMs) / 1000}s.`)
      }
      trim = { start: startMs / 1000, end: endMs / 1000 }
      outputDurationSeconds = (endMs - startMs) / 1000
    }

    const conversion = await Conversion.init({
      input,
      output,
      tracks: 'all',
      // The kept family is copied as-is; the other one is explicitly discarded.
      ...(keep === 'video'
        ? { audio: { discard: true } }
        : keep === 'audio'
          ? { video: { discard: true } }
          : {}),
      ...(trim ? { trim } : {}),
      copy: { mode: 'forced', shiftTolerance: Infinity },
      showWarnings: false,
    })

    if (!conversion.isValid) {
      const problem = conversion.discardedTracks.find((entry) => entry.reason !== 'discarded_by_user')
      if (problem) {
        const kind = problem.track.isVideoTrack() ? 'video' : 'audio'
        switch (problem.reason) {
          case 'cannot_copy':
            throw new Error(
              `The ${kind} track in ${path} cannot be copied untouched into ${extension}. Use a container that can.`,
            )
          case 'unknown_source_codec':
            throw new Error(`Could not read the ${kind} codec of ${path}.`)
          case 'max_track_count_of_type_reached':
            throw new Error(`A ${extension} file cannot hold this ${kind} track.`)
          default:
            throw new Error(
              `The ${kind} track in ${path} could not be written to ${extension} (${problem.reason}).`,
            )
        }
      }
      throw new Error(`Could not copy ${path} into ${extension}.`)
    }

    mkdirSync(dirname(out), { recursive: true })
    try {
      await conversion.execute()
    } catch (error) {
      if (output.state === 'started' || output.state === 'finalizing') {
        await output.cancel().catch(() => undefined)
      }
      rmSync(out, { force: true })
      throw error
    }

    const result: RemuxRecordingResult = {
      path: out,
      bytes: statSync(out).size,
      durationMs: Math.round((Number.isFinite(outputDurationSeconds) ? outputDurationSeconds : 0) * 1000),
      codec: firstVideoCodec ?? firstAudioCodec ?? codecs[0]!,
      tracks: keptTracks.length,
      droppedTracks: droppedTracks.length,
    }
    if (videoTracks.length > 0) {
      const video = videoTracks[0] as InputVideoTrack
      result.width = await video.getDisplayWidth()
      result.height = await video.getDisplayHeight()
    }
    if (audioTracks.length > 0) {
      const audio = audioTracks[0] as InputAudioTrack
      result.sampleRate = await audio.getSampleRate()
      result.channels = await audio.getNumberOfChannels()
    }
    return result
  } finally {
    input.dispose()
  }
}
