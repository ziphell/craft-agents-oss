/**
 * A recording cut into pieces, sent one at a time, and put back together.
 *
 * This is the route for an engine that caps one upload. A piece may come back as plain text — its
 * clock is then rebuilt from where the cut fell — or with its own segment clocks and speaker
 * labels, which are shifted onto the recording. The cut is the same silence detection the local
 * engine uses, so a hosted engine's answer arrives in the same envelope as a local one and the
 * caller never learns which side a transcript came from.
 */

import { anchoredSegments, joinTexts, type PlannedChunk } from './audio-chunks.ts'
import { decodeRecordingSamples, pcm16Wav, planRecordingChunks, resampleSamples } from './local-sherpa.ts'
import { MediaFailure } from './types.ts'

/** One piece, as the recogniser receives it. */
export interface ChunkRequest {
  /** The piece as a stand-alone 16-bit PCM WAV. */
  bytes: Uint8Array
  sampleRate: number
  index: number
  /** Where the piece starts in the recording, in seconds. */
  startSeconds: number
  seconds: number
}

/** One spoken stretch with its clock, as a recogniser that reports them hands it back. */
export interface ChunkUtterance {
  startMs: number
  endMs: number
  text: string
  speaker?: string
}

/** A piece's answer: a plain transcript, or one that carries its own clocks and speakers. */
export interface ChunkTranscript {
  text: string
  utterances?: readonly ChunkUtterance[]
}

export type ChunkAnswer = string | ChunkTranscript

export interface ChunkedAsrOptions {
  audioPath: string
  /**
   * The engine's own ceiling for one request. A piece is padded on both sides, so it is cut a
   * little short of this rather than at it. Defaults to 110 seconds.
   */
  maxChunkSeconds?: number
  /** The request body's own ceiling; a byte ceiling binds harder than seconds on high rates. */
  maxChunkBytes?: number
  /**
   * The sample rates the engine accepts. A recording at any other rate is resampled to the first
   * entry rather than sent and refused — linear, so a last resort for an unusual rate, not a habit.
   */
  acceptsSampleRates?: readonly number[]
  /** How many pieces may be in flight. The provider's own concurrency is the real ceiling. */
  concurrency?: number
  /** Extra attempts for a piece the provider itself called retryable. */
  retries?: number
  /** A self-contained model directory, for the silence detector. */
  root?: string
  recognize: (request: ChunkRequest) => Promise<ChunkAnswer>
  signal?: AbortSignal
}

export interface ChunkedAsrResult {
  text: string
  utterances: ChunkUtterance[]
  durationMs?: number
  /** How many pieces were sent — worth saying in a log. */
  chunks: number
  /** Pieces no attempt could read. Their words are missing; the rest of the answer is not. */
  failed: number
  /** True when silence did the cutting, rather than a guessed length. */
  vad: boolean
}

const DEFAULT_MAX_CHUNK_SECONDS = 110
/** 8 MiB, the ceiling a hosted recogniser typically puts on one upload. */
const DEFAULT_MAX_CHUNK_BYTES = 8 * 1024 * 1024
const DEFAULT_CONCURRENCY = 4
const DEFAULT_RETRIES = 2

export async function transcribeInChunks(options: ChunkedAsrOptions): Promise<ChunkedAsrResult> {
  const decoded = await decodeRecordingSamples(options.audioPath)
  try {
    const prepared = await prepareForWire(
      decoded.samples,
      decoded.sampleRate,
      options.acceptsSampleRates,
    )
    // 16-bit mono is two bytes a sample, so the byte ceiling is a sample ceiling whatever the rate.
    const byteSeconds = Math.floor(
      (options.maxChunkBytes ?? DEFAULT_MAX_CHUNK_BYTES) / 2 / prepared.sampleRate,
    )
    const seconds = Math.min(options.maxChunkSeconds ?? DEFAULT_MAX_CHUNK_SECONDS, byteSeconds)
    const plan = await planRecordingChunks({
      samples: prepared.samples,
      sampleRate: prepared.sampleRate,
      maxChunkSeconds: Math.max(1, seconds),
      ...(options.root ? { root: options.root } : {}),
    })
    return transcribePieces(plan.chunks, prepared.sampleRate, {
      recognize: options.recognize,
      ...(options.concurrency !== undefined ? { concurrency: options.concurrency } : {}),
      ...(options.retries !== undefined ? { retries: options.retries } : {}),
      ...(options.signal ? { signal: options.signal } : {}),
      vad: plan.vad,
    })
  } finally {
    decoded.done()
  }
}

/**
 * Send pieces that are already cut, and put their words back on the cut.
 *
 * Separate from the decoding so the half that can go wrong over a network — ordering, retries,
 * one bad piece — is a thing a test can drive without a model or a recording.
 */
export async function transcribePieces(
  pieces: readonly PlannedChunk[],
  sampleRate: number,
  options: {
    recognize: (request: ChunkRequest) => Promise<ChunkAnswer>
    concurrency?: number
    retries?: number
    signal?: AbortSignal
    vad?: boolean
  },
): Promise<ChunkedAsrResult> {
  const work = pieces.filter((chunk) => chunk.samples.length > 0)
  if (!work.length) {
    return { text: '', utterances: [], chunks: 0, failed: 0, vad: options.vad ?? false }
  }

  const outcomes = await mapWithLimit(
    work,
    Math.max(1, options.concurrency ?? DEFAULT_CONCURRENCY),
    (chunk, index) =>
      withRetries(
        () =>
          options.recognize({
            bytes: new Uint8Array(pcm16Wav(chunk.samples, sampleRate)),
            sampleRate,
            index,
            startSeconds: chunk.start / sampleRate,
            seconds: chunk.samples.length / sampleRate,
          }),
        options.retries ?? DEFAULT_RETRIES,
        options.signal,
      ),
  )

  const segments = []
  const rich: ChunkUtterance[] = []
  const parts: string[] = []
  let failed = 0
  let firstError: unknown
  for (let index = 0; index < work.length; index += 1) {
    const outcome = outcomes[index]!
    if (!outcome.ok) {
      failed += 1
      firstError ??= outcome.error
      continue
    }
    const value = outcome.value
    if (typeof value === 'string') {
      const anchored = anchoredSegments(value, work[index]!, sampleRate)
      segments.push(...anchored)
      parts.push(...anchored.map((segment) => segment.text))
      continue
    }
    parts.push(value.text)
    const offset = (work[index]!.start / sampleRate) * 1000
    for (const utterance of value.utterances ?? []) {
      // A speaker label is local to the piece it came from; with several pieces the chunk number
      // keeps `S1` from one piece apart from `S1` in another instead of claiming one identity.
      const speaker = utterance.speaker
      rich.push({
        startMs: Math.round(offset + utterance.startMs),
        endMs: Math.round(offset + utterance.endMs),
        text: utterance.text,
        ...(speaker
          ? { speaker: work.length > 1 ? `${speaker} (chunk ${index + 1})` : speaker }
          : {}),
      })
    }
  }

  // Every piece failing is not a partial transcript, it is a broken call — the reason travels.
  if (failed === work.length) {
    throw firstError instanceof Error
      ? firstError
      : new MediaFailure('transcribe', '所有分段都没有识别成功。', { code: 'provider_rejected' })
  }

  const utterances: ChunkUtterance[] = [
    ...segments.map((segment) => ({
      startMs: Math.round(segment.start * 1000),
      endMs: Math.round(segment.end * 1000),
      text: segment.text,
    })),
    ...rich,
  ].sort((left, right) => left.startMs - right.startMs)
  const lastEnd = utterances.reduce((max, item) => Math.max(max, item.endMs), 0)
  return {
    text: joinTexts(parts),
    utterances,
    durationMs:
      lastEnd > 0
        ? Math.round(lastEnd)
        : Math.round((work[work.length - 1]!.samples.length / sampleRate) * 1000),
    chunks: work.length,
    failed,
    vad: options.vad ?? false,
  }
}

/**
 * The recording at a rate the wire takes.
 *
 * Nothing happens at a rate the engine already accepts: resampling speech it did not ask for only
 * makes it worse. The conversion exists for the odd source (96 kHz, 11.025 kHz) that would other-
 * wise be answered with a rejection.
 */
async function prepareForWire(
  samples: Float32Array,
  sampleRate: number,
  accepts: readonly number[] | undefined,
): Promise<{ samples: Float32Array; sampleRate: number }> {
  const target = accepts?.[0]
  if (!target || !accepts?.length || accepts.includes(sampleRate)) {
    return { samples, sampleRate }
  }
  return { samples: await resampleSamples(samples, sampleRate, target), sampleRate: target }
}

type Outcome<T> = { ok: true; value: T } | { ok: false; error: unknown }

/** Run a worker over every item, a few at a time, keeping the answers in order. */
async function mapWithLimit<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<Array<Outcome<R>>> {
  const outcomes: Array<Outcome<R>> = new Array(items.length)
  let cursor = 0

  const run = async (): Promise<void> => {
    for (;;) {
      const index = cursor
      cursor += 1
      if (index >= items.length) return
      try {
        outcomes[index] = { ok: true, value: await worker(items[index]!, index) }
      } catch (error) {
        outcomes[index] = { ok: false, error }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run))
  return outcomes
}

/**
 * Try again only when the provider said the failure was its own.
 *
 * A busy service is worth another attempt; a rejected upload is not — repeating it would just
 * spend the same money on the same refusal.
 */
async function withRetries<T>(run: () => Promise<T>, retries: number, signal?: AbortSignal): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await run()
    } catch (error) {
      const retryable = error instanceof MediaFailure && error.retryable && !signal?.aborted
      if (!retryable || attempt >= retries) throw error
      await sleep(400 * 2 ** attempt + Math.random() * 200, signal)
    }
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new MediaFailure('transcribe', '转写已取消。', { code: 'network' }))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(new MediaFailure('transcribe', '转写已取消。', { code: 'network' }))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

