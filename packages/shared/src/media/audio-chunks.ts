/**
 * Cutting a recording where the speaker paused, and putting words back on the clock.
 *
 * Pure on purpose — no decoding, no sherpa, no HTTP. These are the parts that go wrong in
 * interesting ways (a chunk that straddles a breath, a sentence timed into silence), so they are
 * the parts a test can hold still.
 *
 * Two kinds of engine come through here. One answers with per-token timestamps and needs only the
 * cut. The other answers with a chunk of text and nothing else; its sentences are placed by
 * `anchoredSegments`, which knows where the speech is because the cut told it.
 */

/** A stretch of speech, in samples. `0` is the first sample of the buffer being described. */
export interface SpeechSpan {
  start: number
  end: number
}

/** What silence detection hands over: the samples it kept, and where they began. */
export interface VadeChunk {
  samples: Float32Array
  start: number
}

/** A piece handed to a model: padded at both ends, and knowing where its own speech lies. */
export interface PlannedChunk {
  /** Where this buffer starts, in samples from the start of the recording. */
  start: number
  samples: Float32Array
  /** The speech inside `samples`, in samples from the start of *this* buffer. */
  speech: SpeechSpan[]
}

/** A line of subtitle, in seconds from the start of the recording. */
export interface AsrCue {
  start: number
  end: number
  text: string
}

/** A breath shorter than this is joined across rather than cut at. */
export const VAD_MERGE_GAP_SECONDS = 1.2

/**
 * Speech detection trips just after the voice starts and releases just before it ends, so a cut
 * at its own boundaries clips the first and last phoneme of the chunk. Both sides get padding.
 */
export const VAD_PRE_PADDING_SECONDS = 0.25
export const VAD_POST_PADDING_SECONDS = 0.45

export interface MergeOptions {
  /**
   * The longest a chunk's own speech may run, in samples. A breath is normally joined across, but
   * not when joining would push the chunk past this: the breath becomes the cut instead, which is
   * the last place a word can be split. Padding is not counted, so a chunk may end up this long
   * plus the two padding runs.
   *
   * An engine with a request ceiling (a hosted API that takes 120 seconds at a time) sets this;
   * one that decodes locally and has no ceiling leaves it out.
   */
  maxChunkSamples?: number
}

const capOf = (options: MergeOptions): number =>
  options.maxChunkSamples && options.maxChunkSamples > 0
    ? Math.round(options.maxChunkSamples)
    : Number.POSITIVE_INFINITY

const round2 = (value: number): number => Number(value.toFixed(2))

/**
 * Join chunks separated by a breath, then give each one the padding its cut removed.
 *
 * Merging first keeps a chunk's internal timeline equal to the original recording: the gap is
 * filled with silence rather than dropped, so a timestamp inside the chunk still points at the
 * right second.
 *
 * Where two padded neighbours would overlap — which happens exactly when they were joined by a
 * breath short enough that the padding of one reaches into the other — the cut goes at the middle
 * of the real gap, so neither side hears the other's words twice.
 */
export function padAndMerge(
  chunks: readonly VadeChunk[],
  totalSamples: number,
  sampleRate: number,
  options: MergeOptions = {},
): PlannedChunk[] {
  const { chunks: joined, speech } = mergeJoined(chunks, sampleRate, capOf(options))
  const pre = Math.round(VAD_PRE_PADDING_SECONDS * sampleRate)
  const post = Math.round(VAD_POST_PADDING_SECONDS * sampleRate)

  const planned: PlannedChunk[] = joined.map((chunk, index) => {
    const start = Math.max(0, chunk.start - pre)
    const end = Math.min(totalSamples, chunk.start + chunk.samples.length + post)
    const shift = chunk.start - start
    const buffer = new Float32Array(Math.max(0, end - start))
    const keep = Math.max(0, Math.min(chunk.samples.length, buffer.length - shift))
    buffer.set(chunk.samples.subarray(0, keep), shift)
    return {
      start,
      samples: buffer,
      speech: (speech[index] ?? []).map((span) => ({
        start: span.start + shift,
        end: span.end + shift,
      })),
    }
  })

  for (let index = 1; index < planned.length; index += 1) {
    const previous = planned[index - 1]!
    const current = planned[index]!
    const previousEnd = previous.start + previous.samples.length
    if (current.start >= previousEnd) continue

    const previousRaw = joined[index - 1]!
    const rawEnd = previousRaw.start + previousRaw.samples.length
    const boundary = Math.max(
      current.start,
      Math.min(previousEnd, Math.round((rawEnd + joined[index]!.start) / 2)),
    )
    planned[index - 1] = cutBefore(previous, boundary)
    planned[index] = cutFrom(current, boundary)
  }

  return planned
}

/** Group raw segments into decodes, skipping the sound two overlapping segments share. */
function mergeJoined(
  chunks: readonly VadeChunk[],
  sampleRate: number,
  cap: number,
): { chunks: VadeChunk[]; speech: SpeechSpan[][] } {
  const mergeGap = Math.round(VAD_MERGE_GAP_SECONDS * sampleRate)
  const joined: VadeChunk[] = []
  const speech: SpeechSpan[][] = []

  for (const chunk of chunks) {
    const index = joined.length - 1
    const previous = joined[index]
    if (previous) {
      const previousEnd = previous.start + previous.samples.length
      const gap = chunk.start - previousEnd
      const reach = chunk.start + chunk.samples.length - previous.start
      if (gap <= mergeGap && reach <= cap) {
        // A negative gap means the two segments overlap; skip the repeated sound instead of
        // letting the decoder hear it twice.
        const skip = gap < 0 ? Math.min(-gap, chunk.samples.length) : 0
        const silence = gap > 0 ? gap : 0
        const at = previous.samples.length + silence
        const buffer = new Float32Array(at + chunk.samples.length - skip)
        buffer.set(previous.samples, 0)
        buffer.set(chunk.samples.subarray(skip), at)
        speech[index]!.push({ start: at, end: at + chunk.samples.length - skip })
        joined[index] = { samples: buffer, start: previous.start }
        continue
      }
    }
    joined.push({ samples: new Float32Array(chunk.samples), start: chunk.start })
    speech.push([{ start: 0, end: chunk.samples.length }])
  }

  return { chunks: joined, speech }
}

/** The part of `chunk` before `boundary` (an absolute sample position). */
function cutBefore(chunk: PlannedChunk, boundary: number): PlannedChunk {
  const length = Math.max(0, Math.min(chunk.samples.length, boundary - chunk.start))
  return {
    start: chunk.start,
    samples: chunk.samples.slice(0, length),
    speech: chunk.speech
      .map((span) => ({ start: Math.min(length, span.start), end: Math.min(length, span.end) }))
      .filter((span) => span.end > span.start),
  }
}

/** The part of `chunk` from `boundary` on, with its own speech re-based to the new start. */
function cutFrom(chunk: PlannedChunk, boundary: number): PlannedChunk {
  const shift = Math.max(0, Math.min(chunk.samples.length, boundary - chunk.start))
  return {
    start: chunk.start + shift,
    samples: chunk.samples.slice(shift),
    speech: chunk.speech
      .map((span) => ({
        start: Math.max(0, span.start - shift),
        end: Math.min(chunk.samples.length, span.end) - shift,
      }))
      .filter((span) => span.end > span.start),
  }
}

/** Model markup (`<|zh|>`, `<|HAPPY|>`) is not words; runs of space collapse to one. */
export function cleanText(value: string): string {
  return value
    .replace(/<\|[^>]*?\|>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Where a sentence may end: the punctuation both the models and the subtitles agree on. */
export const SENTENCE_END = /[。！？!?；;]$/

/** A sentence is a run of text up to punctuation, punctuation kept. */
export function sentenceParts(text: string): string[] {
  const parts = text.match(/[^。！？!?；;]+[。！？!?；;]?/g)?.map((part) => part.trim()).filter(Boolean)
  if (parts?.length) return parts
  return text.trim() ? [text.trim()] : []
}

/** Join recognised chunks without inserting spaces between CJK characters. */
export function joinTexts(parts: readonly string[]): string {
  return parts.reduce((text, part) => {
    if (!text) return part
    return /[A-Za-z0-9]$/.test(text) && /^[A-Za-z0-9]/.test(part) ? `${text} ${part}` : `${text}${part}`
  }, '')
}

/**
 * Sentences spread evenly across a span of time.
 *
 * The fallback of last resort: nothing said where the speech is, so characters are shared out by
 * length. A worse timeline than `anchoredSegments` gives, but one that still produces subtitles.
 */
export function proportionalCues(text: string, durationSeconds: number, offsetSeconds = 0): AsrCue[] {
  const parts = sentenceParts(text)
  if (!parts.length) return []
  const total = parts.reduce((sum, part) => sum + [...part].length, 0) || 1
  let consumed = 0
  return parts.map((part) => {
    const length = [...part].length
    const start = durationSeconds * (consumed / total)
    consumed += length
    const end = durationSeconds * (consumed / total)
    return {
      start: round2(offsetSeconds + start),
      end: round2(offsetSeconds + Math.max(start + 0.02, end)),
      text: part,
    }
  })
}

/**
 * Sentences placed on the words the cut heard, for an engine that answers without timestamps.
 *
 * The chunk's speech spans are real: silence detection gave them. So the words are spread over
 * *speech time* — the spans laid end to end, silence excluded — and each boundary is mapped back
 * through the spans to a real position. Whatever the model returned, no cue starts in a silence,
 * and a cue that crosses a breath ends where the next phrase actually starts.
 *
 * Inside one span nothing localises a sentence any better than its length; that is the cost of an
 * engine that reports text and no clock, and it is bounded by how long one span runs.
 */
export function anchoredSegments(text: string, chunk: PlannedChunk, sampleRate: number): AsrCue[] {
  const clean = cleanText(text)
  if (!clean) return []
  const durationSeconds = chunk.samples.length / sampleRate
  const speech = chunk.speech.filter((span) => span.end > span.start)
  if (!speech.length) return proportionalCues(clean, durationSeconds, chunk.start / sampleRate)

  const totalSpeech = speech.reduce((sum, span) => sum + (span.end - span.start), 0)
  /**
   * Speech time in, real time out: the mapping that keeps cues out of the silences.
   *
   * A boundary that falls exactly on the end of a phrase is ambiguous, and which side it belongs to
   * is what `edge` settles: the end of a cue stays with the phrase that was just spoken, while the
   * start of one moves on to the phrase that follows. Without that, a cue either trails through a
   * silence or starts inside one.
   */
  const atSpeechTime = (virtual: number, edge: 'start' | 'end'): number => {
    let remaining = Math.max(0, Math.min(totalSpeech, virtual))
    for (let index = 0; index < speech.length; index += 1) {
      const span = speech[index]!
      const length = span.end - span.start
      if (remaining < length) return span.start + remaining
      if (remaining === length) {
        const next = speech[index + 1]
        if (edge === 'start' && next) return next.start
        return span.end
      }
      remaining -= length
    }
    return speech[speech.length - 1]!.end
  }

  const parts = sentenceParts(clean)
  const total = parts.reduce((sum, part) => sum + [...part].length, 0) || 1
  const minimum = Math.round(0.02 * sampleRate)
  let consumed = 0
  return parts.map((part) => {
    const length = [...part].length
    const start = atSpeechTime((consumed / total) * totalSpeech, 'start')
    consumed += length
    const end = atSpeechTime((consumed / total) * totalSpeech, 'end')
    return {
      start: round2((chunk.start + start) / sampleRate),
      end: round2((chunk.start + Math.max(start + minimum, end)) / sampleRate),
      text: part,
    }
  })
}

/**
 * Cut anything still too long, when nothing knew where the speech was.
 *
 * Without a silence detector the planner has one piece for the whole recording and no idea where
 * the words are, so the cuts land wherever the ceiling falls — worse than a pause, a cut can split
 * a syllable. It is still the difference between a request an engine accepts and one it refuses,
 * and the piece reports its whole span as speech because that is all that is known.
 */
export function splitAtCeiling(
  chunks: readonly PlannedChunk[],
  maxSamples: number,
): PlannedChunk[] {
  if (!(maxSamples > 0)) return [...chunks]
  const pieces: PlannedChunk[] = []
  for (const chunk of chunks) {
    const count = Math.ceil(chunk.samples.length / maxSamples)
    if (count <= 1) {
      pieces.push(chunk)
      continue
    }
    const each = Math.ceil(chunk.samples.length / count)
    for (let index = 0; index < count; index += 1) {
      const from = index * each
      const to = Math.min(chunk.samples.length, from + each)
      if (to <= from) continue
      const samples = chunk.samples.slice(from, to)
      pieces.push({
        start: chunk.start + from,
        samples,
        speech: [{ start: 0, end: samples.length }],
      })
    }
  }
  return pieces
}
