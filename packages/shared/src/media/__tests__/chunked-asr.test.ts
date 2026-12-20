import { describe, expect, it } from 'bun:test'
import { transcribePieces, type ChunkRequest, type PlannedChunk } from '../index.ts'
import { MediaFailure } from '../types.ts'

const rate = 16_000
const at = (seconds: number): number => Math.round(seconds * rate)

/** A piece as the planner would hand it over: speech from its first sample to its last. */
const piece = (startSeconds: number, seconds: number): PlannedChunk => ({
  start: at(startSeconds),
  samples: new Float32Array(at(seconds)).fill(0.5),
  speech: [{ start: 0, end: at(seconds) }],
})

const refused = (retryable: boolean): MediaFailure =>
  new MediaFailure('transcribe', '服务繁忙', { code: 'provider_rejected', retryable })

describe('sending pieces that are already cut', () => {
  it('keeps the answers in the order the pieces went out', async () => {
    const pieces = [piece(0, 2), piece(2, 2), piece(4, 2)]
    // The last piece answers first: completion order must not decide the transcript.
    const delays = [30, 15, 0]
    const result = await transcribePieces(pieces, rate, {
      concurrency: 3,
      recognize: async (request: ChunkRequest) => {
        await new Promise((resolve) => setTimeout(resolve, delays[request.index] ?? 0))
        return `第${request.index + 1}句。`
      },
    })

    expect(result.text).toBe('第1句。第2句。第3句。')
    expect(result.chunks).toBe(3)
    expect(result.failed).toBe(0)
  })

  it('asks again when the provider said the failure was its own', async () => {
    let attempts = 0
    const result = await transcribePieces([piece(0, 2)], rate, {
      retries: 2,
      recognize: async () => {
        attempts += 1
        if (attempts < 3) throw refused(true)
        return '第三次成功。'
      },
    })

    expect(attempts).toBe(3)
    expect(result.text).toBe('第三次成功。')
  })

  it('does not ask again when the request itself was wrong', async () => {
    let attempts = 0
    const failure = refused(false)
    const run = transcribePieces([piece(0, 2)], rate, {
      retries: 2,
      recognize: async () => {
        attempts += 1
        throw failure
      },
    })

    await expect(run).rejects.toThrow('服务繁忙')
    expect(attempts).toBe(1)
  })

  it('loses one piece, not the transcript', async () => {
    const result = await transcribePieces([piece(0, 2), piece(2, 2), piece(4, 2)], rate, {
      concurrency: 1,
      retries: 0,
      recognize: async (request: ChunkRequest) => {
        if (request.index === 1) throw refused(false)
        return `第${request.index + 1}句。`
      },
    })

    expect(result.text).toBe('第1句。第3句。')
    expect(result.failed).toBe(1)
    expect(result.utterances).toHaveLength(2)
  })

  it('sends a piece as a 16-bit PCM WAV that stands on its own', async () => {
    let seen: ChunkRequest | undefined
    await transcribePieces([piece(0, 1)], rate, {
      recognize: async (request) => {
        seen = request
        return '好。'
      },
    })

    expect(seen?.sampleRate).toBe(rate)
    expect(seen?.seconds).toBe(1)
    expect(String.fromCharCode(...seen!.bytes.subarray(0, 4))).toBe('RIFF')
    // 1 s of mono 16-bit audio plus the 44-byte header.
    expect(seen!.bytes.length).toBe(at(1) * 2 + 44)
  })

  it('never has more pieces in flight than it was allowed', async () => {
    let inFlight = 0
    let peak = 0
    await transcribePieces([piece(0, 1), piece(1, 1), piece(2, 1), piece(3, 1)], rate, {
      concurrency: 2,
      recognize: async () => {
        inFlight += 1
        peak = Math.max(peak, inFlight)
        await new Promise((resolve) => setTimeout(resolve, 10))
        inFlight -= 1
        return '好。'
      },
    })

    expect(peak).toBeLessThanOrEqual(2)
  })

  it('says nothing at all about a recording that carried no audio', async () => {
    const result = await transcribePieces([], rate, {
      recognize: async () => 'unreachable',
    })

    expect(result.text).toBe('')
    expect(result.chunks).toBe(0)
    expect(result.utterances).toEqual([])
  })

  it('keeps a piece’s own clocks and speakers, and keeps speakers distinct across pieces', async () => {
    const result = await transcribePieces([piece(0, 2), piece(2, 2)], rate, {
      concurrency: 2,
      recognize: async (request) => ({
        text: request.index === 0 ? '第一句。' : '第二句。',
        utterances: [
          {
            startMs: 100,
            endMs: 900,
            text: request.index === 0 ? '第一句。' : '第二句。',
            speaker: 'S1',
          },
        ],
      }),
    })

    expect(result.text).toBe('第一句。第二句。')
    expect(result.utterances).toEqual([
      { startMs: 100, endMs: 900, text: '第一句。', speaker: 'S1 (chunk 1)' },
      { startMs: 2100, endMs: 2900, text: '第二句。', speaker: 'S1 (chunk 2)' },
    ])
    expect(result.durationMs).toBe(2900)
  })
})
