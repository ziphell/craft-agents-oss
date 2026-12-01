import { describe, expect, it } from 'bun:test'
import {
  anchoredSegments,
  padAndMerge,
  proportionalCues,
  sentenceParts,
  splitAtCeiling,
  VAD_POST_PADDING_SECONDS,
  VAD_PRE_PADDING_SECONDS,
  type PlannedChunk,
} from '../index.ts'

const rate = 16_000
const at = (seconds: number): number => Math.round(seconds * rate)
const speech = (seconds: number): Float32Array => new Float32Array(at(seconds)).fill(0.5)

describe('cutting for an engine with a ceiling', () => {
  it('is one piece when nothing caps it', () => {
    // Two 15-second segments with no gap between them: silence detection forced the cut, and
    // merging puts them straight back together.
    const planned = padAndMerge(
      [
        { samples: speech(15), start: 0 },
        { samples: speech(15), start: at(15) },
      ],
      at(60),
      rate,
    )

    expect(planned).toHaveLength(1)
    expect(planned[0]!.samples.length).toBe(at(30) + at(VAD_POST_PADDING_SECONDS))
  })

  it('cuts continuous speech at the ceiling instead of sending it whole', () => {
    // This is the case that made the ceiling necessary: without one, a speaker who never pauses
    // ends up as a single request, which a hosted engine refuses outright.
    const pairs = [
      { samples: speech(15), start: 0 },
      { samples: speech(15), start: at(15) },
    ]
    const planned = padAndMerge(pairs, at(60), rate, { maxChunkSamples: at(20) })

    expect(planned.length).toBeGreaterThan(1)
    for (const piece of planned) {
      const spanned = piece.speech.length
        ? piece.speech[piece.speech.length - 1]!.end - piece.speech[0]!.start
        : 0
      expect(spanned).toBeLessThanOrEqual(at(20))
    }
    // Neighbours are adjacent, not overlapping: one word is not sent twice.
    for (let index = 1; index < planned.length; index += 1) {
      expect(planned[index]!.start).toBeGreaterThanOrEqual(
        planned[index - 1]!.start + planned[index - 1]!.samples.length,
      )
    }
  })

  it('breaks at a breath when the breath is where the ceiling falls', () => {
    const planned = padAndMerge(
      [
        { samples: speech(10), start: 0 },
        { samples: speech(10), start: at(10.4) },
      ],
      at(30),
      rate,
      { maxChunkSamples: at(15) },
    )

    expect(planned).toHaveLength(2)
    // The cut lands in the middle of the 0.4 s breath, not mid-word.
    expect(planned[0]!.start + planned[0]!.samples.length).toBe(Math.round(at(10.2)))
  })

  it('gives each neighbour half the breath instead of padding into it', () => {
    const planned = padAndMerge(
      [
        { samples: speech(5), start: 0 },
        { samples: speech(5), start: at(5.3) },
      ],
      at(20),
      rate,
      { maxChunkSamples: at(6) },
    )

    expect(planned).toHaveLength(2)
    const first = planned[0]!
    const second = planned[1]!
    expect(first.start + first.samples.length).toBe(second.start)
    // 0.3 s of a 0.7 s padding budget: the boundary is the middle of it, not the full padding.
    expect(second.start - first.start).toBe(at(5.15))
  })

  it('cuts evenly when nothing knew where the speech was', () => {
    // No detector: one piece, no speech map. The ceiling still has to hold, or a hosted engine
    // refuses the request outright.
    const whole = [{ start: 0, samples: speech(300), speech: [{ start: 0, end: at(300) }] }]
    const pieces = splitAtCeiling(whole, at(100))

    expect(pieces).toHaveLength(3)
    for (const piece of pieces) expect(piece.samples.length).toBeLessThanOrEqual(at(100))
    // Each piece knows only that it is all speech — which is true, we just cannot see where.
    expect(pieces[0]!.speech).toEqual([{ start: 0, end: at(100) }])
    expect(pieces[1]!.start).toBe(at(100))
  })

  it('leaves a piece alone when it already fits', () => {
    const planned = padAndMerge([{ samples: speech(5), start: 0 }], at(10), rate)
    expect(splitAtCeiling(planned, at(100))).toEqual(planned)
  })
})

describe('where the speech is inside a piece', () => {
  const piece = (
    startSeconds: number,
    seconds: number,
    speechStart: number,
    speechEnd: number,
  ): PlannedChunk => ({
    start: at(startSeconds),
    samples: speech(seconds),
    speech: [{ start: at(speechStart), end: at(speechEnd) }],
  })

  it('keeps a chunk from starting before its own padding', () => {
    const planned = padAndMerge([{ samples: speech(2), start: at(2) }], at(10), rate)
    const only = planned[0]!

    expect(only.start).toBe(at(2 - VAD_PRE_PADDING_SECONDS))
    // The speech sits 0.25 s into the padded buffer, which is exactly the padding.
    expect(only.speech[0]!.start).toBe(at(VAD_PRE_PADDING_SECONDS))
    expect(only.speech[0]!.end).toBe(at(VAD_PRE_PADDING_SECONDS + 2))
  })

  it('places the first sentence on the speech, not on the silence before it', () => {
    // 1.75–4.45 s of buffer, speech 2–4 s, two sentences of equal length.
    const cues = anchoredSegments('第一句。第二句。', piece(1.75, 2.7, 0.25, 2.25), rate)

    expect(cues).toHaveLength(2)
    expect(cues[0]!.start).toBe(2)
    expect(cues[0]!.end).toBe(3)
    expect(cues[1]!.start).toBe(3)
    expect(cues[1]!.end).toBe(4)
    for (const cue of cues) expect(cue.start).toBeGreaterThanOrEqual(2)
  })

  it('never puts a cue boundary inside a silence between two phrases', () => {
    // Speech 0–1 s and 3–4 s: a 2-second hole in the middle.
    const chunk: PlannedChunk = {
      start: 0,
      samples: speech(4),
      speech: [
        { start: 0, end: at(1) },
        { start: at(3), end: at(4) },
      ],
    }
    const cues = anchoredSegments('第一句。第二句。', chunk, rate)

    expect(cues[0]!.start).toBe(0)
    expect(cues[0]!.end).toBe(1)
    // The second sentence starts where the second phrase starts, not in the hole.
    expect(cues[1]!.start).toBe(3)
    expect(cues[1]!.end).toBe(4)
  })

  it('spreads over the whole piece when nothing said where the speech was', () => {
    const chunk: PlannedChunk = { start: at(1), samples: speech(4), speech: [] }
    const cues = anchoredSegments('一。二。', chunk, rate)

    expect(cues).toHaveLength(2)
    expect(cues[0]!.start).toBe(1)
    expect(cues[1]!.end).toBe(5)
  })
})

describe('sentences, before anything knows the time', () => {
  it('splits on the punctuation a transcript ends a sentence with', () => {
    expect(sentenceParts('你好。今天怎么样？还行！')).toEqual(['你好。', '今天怎么样？', '还行！'])
  })

  it('keeps an unpunctuated answer whole rather than losing it', () => {
    expect(sentenceParts('没有标点的一句话')).toEqual(['没有标点的一句话'])
    expect(sentenceParts('   ')).toEqual([])
  })

  it('shares time out by how much each sentence says', () => {
    // Six characters of text (punctuation counts) over six seconds: the short sentence gets a
    // third of the time, the long one the rest.
    const cues = proportionalCues('一。二二二。', 6)
    expect(cues[0]).toEqual({ start: 0, end: 2, text: '一。' })
    expect(cues[1]).toEqual({ start: 2, end: 6, text: '二二二。' })
  })

  it('gives a cue a length even when the arithmetic rounds it to nothing', () => {
    const cues = proportionalCues('好。好。好。好。好。好。好。好。', 0)
    for (const cue of cues) expect(cue.end).toBeGreaterThan(cue.start)
  })
})
