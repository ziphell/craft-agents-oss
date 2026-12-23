/**
 * Two cheap mastering passes a talking-head cut actually needs: even loudness, and less hiss.
 *
 * **Normalise** measures the decoded source once and applies a constant gain so the clip sits near
 * `NORMALIZE_TARGET_DB` RMS. It is not a broadcast LUFS meter — no K-weighting, no gating — but it
 * makes two recordings from different microphones comparable, and it is the same number in the
 * preview and the export because both read this module.
 *
 * **Denoise** is a downward expander, not spectral repair: it measures the level in short blocks,
 * opens to 1 above a threshold and settles to a floor below it, with slow attack/release. That
 * removes steady hiss between sentences; it does not remove noise under a voice. The curve is
 * computed from the source once and applied as a gain curve, so the renderer and the exporter
 * produce the same samples.
 *
 * Pure functions only: no WebAudio, no DOM. The callers build the nodes.
 */

/** RMS the normaliser aims for, in dBFS. Quiet enough for dialogue, loud enough for phones. */
export const NORMALIZE_TARGET_DB = -18
/** Below this block level the gate closes, in dBFS. */
export const GATE_THRESHOLD_DB = -45
/** How far the gate closes, in dBFS. */
export const GATE_FLOOR_DB = -18
/** One gate decision is made per this many seconds of source. */
export const GATE_BLOCK_SECONDS = 0.02
/** How quickly the gate opens when a block crosses the threshold, and how slowly it settles back. */
const GATE_ATTACK = 0.55
const GATE_RELEASE = 0.08

const dbToGain = (db: number): number => 10 ** (db / 20)
const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/** RMS of a whole buffer (all channels), with a stride so a long file stays quick to measure. */
export function audioRms(channels: readonly ArrayLike<number>[]): number {
  let sum = 0
  let counted = 0
  for (const channel of channels) {
    // Every fourth sample is 1/4 of the work and the same answer to two decimal places.
    for (let index = 0; index < channel.length; index += 4) {
      const sample = channel[index] ?? 0
      sum += sample * sample
      counted += 1
    }
  }
  return counted > 0 ? Math.sqrt(sum / counted) : 0
}

/** The constant gain that brings `rms` to the target, clamped to ±12 dB. */
export function normalizationGain(rms: number): number {
  if (!(rms > 1e-6)) return 1
  return clamp(dbToGain(NORMALIZE_TARGET_DB) / rms, dbToGain(-12), dbToGain(12))
}

/**
 * A gain curve for the noise gate, one value per 20 ms of source. The curve is what the caller
 * schedules; it is deliberately independent of playback speed (the caller resamples it).
 */
export function noiseGateCurve(
  channels: readonly ArrayLike<number>[],
  sampleRate = 48000,
): Float32Array {
  const frames = channels.reduce((longest, channel) => Math.max(longest, channel.length), 0)
  const block = Math.max(1, Math.round(GATE_BLOCK_SECONDS * Math.max(1, sampleRate)))
  const count = Math.max(1, Math.ceil(frames / block))
  const threshold = dbToGain(GATE_THRESHOLD_DB)
  const floor = dbToGain(GATE_FLOOR_DB)
  const curve = new Float32Array(count)
  let gain = 1
  for (let index = 0; index < count; index += 1) {
    const start = index * block
    const end = Math.min(frames, start + block)
    let sum = 0
    let counted = 0
    for (let frame = start; frame < end; frame += 1) {
      let peak = 0
      for (const channel of channels) {
        const value = Math.abs(channel[frame] ?? 0)
        if (value > peak) peak = value
      }
      sum += peak * peak
      counted += 1
    }
    const rms = counted > 0 ? Math.sqrt(sum / counted) : 0
    const target = rms >= threshold ? 1 : floor
    // Open quickly so a word is not clipped; close slowly so the tail is not chopped.
    gain += (target - gain) * (target > gain ? GATE_ATTACK : GATE_RELEASE)
    curve[index] = gain
  }
  return curve
}

/**
 * The same RMS and gate curve, measured in streaming chunks instead of whole channel arrays.
 *
 * Feed decoded packets with their source frame offset; memory stays proportional to the gate curve
 * (one float per 20 ms) rather than to the decoded audio. Results match {@link audioRms} and
 * {@link noiseGateCurve} for the same samples.
 */
export class MasteringMeter {
  private readonly sampleRate: number
  private readonly block: number
  private readonly threshold = dbToGain(GATE_THRESHOLD_DB)
  private readonly floor = dbToGain(GATE_FLOOR_DB)
  private gate = 1
  private readonly curve: number[] = []
  private blockIndex = -1
  private blockSum = 0
  private blockCount = 0
  private sumSq = 0
  private rmsCount = 0

  constructor(sampleRate = 48000) {
    this.sampleRate = Math.max(1, sampleRate)
    this.block = Math.max(1, Math.round(GATE_BLOCK_SECONDS * this.sampleRate))
  }

  /** Feed planar channel data starting at `startFrame` on the source timeline. */
  add(channels: readonly ArrayLike<number>[], startFrame = 0): void {
    const frames = channels.reduce((longest, channel) => Math.max(longest, channel.length), 0)
    for (let index = 0; index < frames; index += 1) {
      const frame = startFrame + index
      if (frame < 0) continue
      // Stride 4 matches `audioRms`.
      if (frame % 4 === 0) {
        for (const channel of channels) {
          const value = channel[index] ?? 0
          this.sumSq += value * value
          this.rmsCount += 1
        }
      }
      const blockIndex = Math.floor(frame / this.block)
      if (blockIndex !== this.blockIndex) {
        if (this.blockIndex >= 0) this.flushBlock()
        // Frames missing from the stream are silence to the gate, like zeros in a full buffer.
        while (this.blockIndex < blockIndex - 1) {
          this.blockIndex += 1
          this.flushBlock()
        }
        this.blockIndex = blockIndex
      }
      let peak = 0
      for (const channel of channels) {
        const value = Math.abs(channel[index] ?? 0)
        if (value > peak) peak = value
      }
      this.blockSum += peak * peak
      this.blockCount += 1
    }
  }

  finish(): { rms: number; gate: Float32Array } {
    if (this.blockCount > 0) this.flushBlock()
    if (this.curve.length === 0) this.flushBlock()
    return {
      rms: this.rmsCount > 0 ? Math.sqrt(this.sumSq / this.rmsCount) : 0,
      gate: Float32Array.from(this.curve),
    }
  }

  private flushBlock(): void {
    const rms = this.blockCount > 0 ? Math.sqrt(this.blockSum / this.blockCount) : 0
    const target = rms >= this.threshold ? 1 : this.floor
    this.gate += (target - this.gate) * (target > this.gate ? GATE_ATTACK : GATE_RELEASE)
    this.curve.push(this.gate)
    this.blockSum = 0
    this.blockCount = 0
  }
}

/** Loudness and gate curve measured from one source. */
export interface MasteredInfo {
  gain: number
  gate: Float32Array
}

/** How a source is identified for cached mastering measurements. */
export interface MasteringSourceFingerprint {
  src: string
  /** File byte size, Last-Modified or ETag when the host provided them. */
  size?: string | null
  modified?: string | null
  etag?: string | null
  sampleRate: number
  duration?: number
  channels?: number
}

/** Stable key for `gain` / `gate` caches: path + file version + decode format. */
export function masteringFingerprint(source: MasteringSourceFingerprint): string {
  return [
    source.src,
    source.size ?? '',
    source.modified ?? '',
    source.etag ?? '',
    source.sampleRate,
    source.duration === undefined ? '' : Math.round(source.duration * 1000),
    source.channels ?? '',
  ].join('|')
}

/** Read the version headers of a fetched source, when its scheme exposes them. */
export function responseFingerprint(response: Response): {
  size: string | null
  modified: string | null
  etag: string | null
} {
  return {
    size: response.headers.get('content-length'),
    modified: response.headers.get('last-modified'),
    etag: response.headers.get('etag'),
  }
}

const MASTERED_CACHE_LIMIT = 32
const masteredCache = new Map<string, MasteredInfo>()

/** A previously measured source, oldest entries evicted beyond the limit. */
export function cachedMastered(key: string): MasteredInfo | undefined {
  const info = masteredCache.get(key)
  if (!info) return undefined
  masteredCache.delete(key)
  masteredCache.set(key, info)
  return info
}

export function storeMastered(key: string, info: MasteredInfo): void {
  masteredCache.delete(key)
  masteredCache.set(key, info)
  while (masteredCache.size > MASTERED_CACHE_LIMIT) {
    const oldest = masteredCache.keys().next().value
    if (oldest === undefined) break
    masteredCache.delete(oldest)
  }
}

export function clearMasteringCache(): void {
  masteredCache.clear()
  inFlightMastering.clear()
}

const inFlightMastering = new Map<string, Promise<MasteredInfo>>()

/** How many frames one slice copies before yielding / posting to the worker. */
const ANALYSIS_CHUNK_SECONDS = 0.5

const WORKER_SOURCE = [
  'const GATE_BLOCK_SECONDS = 0.02;',
  'const THRESHOLD = 10 ** (-45 / 20);',
  'const FLOOR = 10 ** (-18 / 20);',
  'const ATTACK = 0.55;',
  'const RELEASE = 0.08;',
  'let meter = null;',
  'function start(sampleRate) {',
  '  const rate = Math.max(1, sampleRate || 48000);',
  '  meter = { block: Math.max(1, Math.round(GATE_BLOCK_SECONDS * rate)), gate: 1, curve: [], blockIndex: -1, blockSum: 0, blockCount: 0, sumSq: 0, rmsCount: 0 };',
  '}',
  'function flush() {',
  '  const m = meter;',
  '  const rms = m.blockCount > 0 ? Math.sqrt(m.blockSum / m.blockCount) : 0;',
  '  const target = rms >= THRESHOLD ? 1 : FLOOR;',
  '  m.gate += (target - m.gate) * (target > m.gate ? ATTACK : RELEASE);',
  '  m.curve.push(m.gate);',
  '  m.blockSum = 0;',
  '  m.blockCount = 0;',
  '}',
  'function add(channels, startFrame) {',
  '  const m = meter;',
  '  let frames = 0;',
  '  for (const channel of channels) frames = Math.max(frames, channel.length);',
  '  for (let index = 0; index < frames; index += 1) {',
  '    const frame = startFrame + index;',
  '    if (frame < 0) continue;',
  '    if (frame % 4 === 0) {',
  '      for (const channel of channels) {',
  '        const value = channel[index] || 0;',
  '        m.sumSq += value * value;',
  '        m.rmsCount += 1;',
  '      }',
  '    }',
  '    const blockIndex = Math.floor(frame / m.block);',
  '    if (blockIndex !== m.blockIndex) {',
  '      if (m.blockIndex >= 0) flush();',
  '      while (m.blockIndex < blockIndex - 1) { m.blockIndex += 1; flush(); }',
  '      m.blockIndex = blockIndex;',
  '    }',
  '    let peak = 0;',
  '    for (const channel of channels) {',
  '      const value = Math.abs(channel[index] || 0);',
  '      if (value > peak) peak = value;',
  '    }',
  '    m.blockSum += peak * peak;',
  '    m.blockCount += 1;',
  '  }',
  '}',
  'self.onmessage = (event) => {',
  '  const message = event.data;',
  '  if (message.type === "start") { start(message.sampleRate); return; }',
  '  if (message.type === "chunk") { add(message.channels, message.startFrame); return; }',
  '  if (message.type === "finish") {',
  '    const m = meter;',
  '    if (m.blockCount > 0) flush();',
  '    if (m.curve.length === 0) flush();',
  '    const rms = m.rmsCount > 0 ? Math.sqrt(m.sumSq / m.rmsCount) : 0;',
  '    const gate = Float32Array.from(m.curve);',
  '    self.postMessage({ type: "result", rms, gate }, [gate.buffer]);',
  '  }',
  '};',
].join('\n')

function sliceChannels(
  channels: readonly ArrayLike<number>[],
  start: number,
  end: number,
): Float32Array[] {
  const slices: Float32Array[] = []
  for (const channel of channels) {
    const slice = new Float32Array(end - start)
    for (let index = start; index < end; index += 1) slice[index - start] = channel[index] ?? 0
    slices.push(slice)
  }
  return slices
}

async function yieldToHost(): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, 0))
}

async function analyzeInWorker(
  channels: readonly ArrayLike<number>[],
  sampleRate: number,
  chunkFrames: number,
): Promise<{ rms: number; gate: Float32Array } | null> {
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return null
  }
  const create = (URL as unknown as { createObjectURL?: (blob: Blob) => string }).createObjectURL
  if (typeof create !== 'function') return null
  let url = ''
  let worker: Worker | null = null
  try {
    url = create.call(URL, new Blob([WORKER_SOURCE], { type: 'text/javascript' }))
    worker = new Worker(url)
  } catch {
    if (url) URL.revokeObjectURL(url)
    return null
  }
  try {
    return await new Promise<{ rms: number; gate: Float32Array }>((resolve, reject) => {
      worker!.onmessage = (event: MessageEvent) => {
        const data = event.data as { type?: string; rms?: number; gate?: Float32Array }
        if (data?.type === 'result' && typeof data.rms === 'number' && data.gate) {
          resolve({ rms: data.rms, gate: data.gate })
        }
      }
      worker!.onerror = () => reject(new Error('mastering worker failed'))
      worker!.postMessage({ type: 'start', sampleRate })
      const frames = channels.reduce((longest, channel) => Math.max(longest, channel.length), 0)
      const pump = async () => {
        for (let start = 0; start < frames; start += chunkFrames) {
          const end = Math.min(frames, start + chunkFrames)
          const slices = sliceChannels(channels, start, end)
          worker!.postMessage(
            { type: 'chunk', channels: slices, startFrame: start },
            slices.map((slice) => slice.buffer),
          )
          await yieldToHost()
        }
        worker!.postMessage({ type: 'finish' })
      }
      void pump().catch(reject)
    })
  } catch {
    return null
  } finally {
    worker?.terminate()
    URL.revokeObjectURL(url)
  }
}

async function analyzeChunked(
  channels: readonly ArrayLike<number>[],
  sampleRate: number,
  chunkFrames: number,
): Promise<{ rms: number; gate: Float32Array }> {
  const meter = new MasteringMeter(sampleRate)
  const frames = channels.reduce((longest, channel) => Math.max(longest, channel.length), 0)
  for (let start = 0; start < frames; start += chunkFrames) {
    const end = Math.min(frames, start + chunkFrames)
    meter.add(sliceChannels(channels, start, end), start)
    await yieldToHost()
  }
  return meter.finish()
}

/**
 * Measure normalized gain and gate curve from decoded channels without blocking a frame.
 *
 * Chunks are copied and sent to a Web Worker when one is available; otherwise the same
 * `MasteringMeter` runs in slices with yields between them. The results match `audioRms` /
 * `noiseGateCurve` and are cached by `key` (see {@link masteringFingerprint}).
 */
export async function masteredChannels(
  key: string,
  channels: readonly ArrayLike<number>[],
  sampleRate: number,
  options: { useWorker?: boolean; chunkSeconds?: number } = {},
): Promise<MasteredInfo> {
  const cached = cachedMastered(key)
  if (cached) return cached
  const existing = inFlightMastering.get(key)
  if (existing) return existing
  const chunkFrames = Math.max(
    1,
    Math.round(Math.max(1, sampleRate) * (options.chunkSeconds ?? ANALYSIS_CHUNK_SECONDS)),
  )
  const task = (async (): Promise<MasteredInfo> => {
    const measured =
      options.useWorker === false
        ? null
        : await analyzeInWorker(channels, sampleRate, chunkFrames)
    const result = measured ?? (await analyzeChunked(channels, sampleRate, chunkFrames))
    const info: MasteredInfo = { gain: normalizationGain(result.rms), gate: result.gate }
    storeMastered(key, info)
    return info
  })()
  inFlightMastering.set(key, task)
  try {
    return await task
  } finally {
    inFlightMastering.delete(key)
  }
}

/** The gate gain at a source second; linear between the curve's 20 ms points. */
export function gateGainAt(curve: Float32Array, seconds: number): number {
  if (curve.length === 0) return 1
  const position = clamp(seconds / GATE_BLOCK_SECONDS, 0, curve.length - 1)
  const index = Math.floor(position)
  const next = Math.min(curve.length - 1, index + 1)
  const progress = position - index
  return (curve[index] ?? 1) + ((curve[next] ?? 1) - (curve[index] ?? 1)) * progress
}

/**
 * Resample a source-time gate curve for a scheduled window.
 *
 * `fromSource`/`toSource` are source seconds at the head and tail of the window; the result has
 * `samplesPerSecond` values per **timeline** second, ready for `setValueCurveAtTime`.
 */
export function gateWindowCurve(
  curve: Float32Array,
  fromSource: number,
  toSource: number,
  timelineSeconds: number,
  samplesPerSecond = 50,
): Float32Array {
  const count = Math.max(2, Math.ceil(Math.max(0, timelineSeconds) * samplesPerSecond) + 1)
  const span = toSource - fromSource
  const out = new Float32Array(count)
  for (let index = 0; index < count; index += 1) {
    const progress = index / (count - 1)
    out[index] = gateGainAt(curve, fromSource + span * progress)
  }
  return out
}
