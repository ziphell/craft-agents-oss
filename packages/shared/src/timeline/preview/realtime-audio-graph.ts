/**
 * The preview's sound — OpenReel's `RealtimeAudioGraph`, over a timeline document.
 *
 * Nothing is played by a media element. Every sounding clip is decoded once into an `AudioBuffer`,
 * then a `AudioBufferSourceNode` is scheduled ahead of the clock, exactly like the exporter mixes
 * it: same source window (`in` + `clipSourceTime`), same speed (`playbackRate`), same fades and
 * automation (`clipGainAt`), same tone chain (`createAudioEffectChain`). Because scheduling is
 * against the audio context's own clock, the picture (which reads that clock) and the sound cannot
 * drift.
 *
 * The shape is the one OpenReel ships:
 *
 * - a **0.2 s look-ahead**, topped up every 100 ms, so a clip that starts just after the current
 *   frame is already queued instead of arriving a tick late;
 * - **seek stops every source** and re-schedules from the new moment;
 * - **one gain node per track** carries mute/solo, so toggling them never restarts a source;
 * - each clip has its **own tone chain and gain envelope**, so a volume slider or an EQ change is
 *   a parameter write, not a re-schedule.
 *
 * The graph owns no time. It asks `MasterTimelineClock` for the moment and the `AudioContext` for
 * the moment to start at. Before a transport starts, callers `await prepare()` so the clips about
 * to sound are decoded: starting the clock first would let it run past a cold decode and skip the
 * head of those clips.
 *
 * Shared by the NLE preview and the browser timeline preview (`timeline-runtime.js`) so both hear
 * the document the same way the exporter renders it.
 */

import {
  audioTransitionHalves,
  clipSoundGainAt,
  clipSpeed,
  durationOf,
  itemsOf,
  masterFadeGainAt,
  trackAudible,
  trackSoundSpan,
  type EditClip,
  type EditDocument,
  type EditTrack,
} from '../document.ts'
import { resolveOverlayVolume } from '../overlay.ts'
import type { AudioEffect } from '../audio-effects.ts'
import {
  cachedMastered,
  gateWindowCurve,
  masteredChannels,
  masteringFingerprint,
  responseFingerprint,
  type MasteredInfo,
} from '../audio-mastering.ts'
import { createAudioEffectChain, type AudioEffectChain } from '../audio-effects-web.ts'
import type { MasterTimelineClock } from './master-clock.ts'

const IMAGE = /\.(png|jpe?g|webp|gif|avif|bmp|tiff?)$/i

/** How far ahead sources are queued, in seconds. */
const LOOK_AHEAD = 0.2
/** How often the look-ahead is topped up, in milliseconds. */
const TICK = 100

/** One moment of the envelope, in clip-local seconds. */
interface GainPoint {
  time: number
  value: number
}

/** A clip (or a media overlay) that can make sound, flattened out of the document. */
interface SoundItem {
  key: string
  trackId: string
  src: string
  /** Timeline seconds. */
  start: number
  duration: number
  /** Source offset at the clip's head. */
  in: number
  speed: number
  effect?: AudioEffect
  /** Timing only; a change means the queued source must be replaced. */
  signature: string
  /** The envelope itself; a change only re-writes the gain, no restart. */
  envelope: string
  points: GainPoint[]
  gainAt: (offset: number) => number
}

interface Scheduled {
  item: SoundItem
  source: AudioBufferSourceNode
  tone: AudioEffectChain
  gain: GainNode
  /** Noise gate and make-up gain, when the clip asks for them. */
  gate?: GainNode
  makeup?: GainNode
  /** Timeline moment the source's head sits at. */
  start: number
  /** Clip-local seconds already behind the source when it was queued. */
  offset: number
}

const clampOffset = (offset: number, duration: number) =>
  Math.min(duration, Math.max(0, offset))

/**
 * Breakpoints of a clip's gain: the ends, the fade edges, every automation keyframe, and the
 * midpoint between two of them. Sampling the midpoint keeps the product of two ramps (a fade over
 * an automation curve) close to the real thing without evaluating the function per frame.
 */
function clipPoints(
  doc: EditDocument,
  track: EditTrack,
  clip: EditClip,
  docDuration: number,
): GainPoint[] {
  const duration = clip.duration
  const times = new Set<number>([0, duration])
  const addEdge = (local: number) => {
    if (local > 0 && local < duration) times.add(local)
  }
  const fadeIn = Math.max(0, clip.fade?.fadeIn ?? 0)
  const fadeOut = Math.max(0, clip.fade?.fadeOut ?? 0)
  if (fadeIn > 0 && fadeIn < duration) times.add(fadeIn)
  if (fadeOut > 0 && duration - fadeOut > 0) times.add(duration - fadeOut)
  for (const point of clip.automation ?? []) {
    if (point.time > 0 && point.time < duration) times.add(point.time)
  }
  // Sound crossfades, the track's own fades and the whole-cut fade all bend the same curve.
  const crossfade = audioTransitionHalves(track, clip)
  if (crossfade.fadeIn > 0) addEdge(crossfade.fadeIn)
  if (crossfade.fadeOut > 0) addEdge(duration - crossfade.fadeOut)
  const span = trackSoundSpan(track)
  if (span && track.fade) {
    if (track.fade.fadeIn > 0) addEdge(span.start + track.fade.fadeIn - clip.start)
    if (track.fade.fadeOut > 0) addEdge(span.end - track.fade.fadeOut - clip.start)
  }
  if (doc.settings.masterFade) {
    if (doc.settings.masterFade.fadeIn > 0) addEdge(doc.settings.masterFade.fadeIn - clip.start)
    if (doc.settings.masterFade.fadeOut > 0) {
      addEdge(docDuration - doc.settings.masterFade.fadeOut - clip.start)
    }
  }
  const sorted = [...times].sort((left, right) => left - right)
  const points: GainPoint[] = []
  const valueAt = (time: number) => clipSoundGainAt(doc, track, clip, clip.start + time)
  for (const [index, time] of sorted.entries()) {
    points.push({ time, value: valueAt(time) })
    const next = sorted[index + 1]
    if (next !== undefined) {
      const mid = (time + next) / 2
      points.push({ time: mid, value: valueAt(mid) })
    }
  }
  return points
}

/** The envelope key: any of these changing means the written curve is stale. */
const envelopeKey = (
  doc: EditDocument,
  track: EditTrack,
  clip: EditClip,
  docDuration: number,
) =>
  `${clip.muted ? 'm' : (clip.volume ?? 1)}|${clip.fade?.fadeIn ?? 0}|${clip.fade?.fadeOut ?? 0}|${JSON.stringify(clip.automation ?? null)}|${JSON.stringify(clip.audioTransition ?? null)}|${track.volume ?? 1}|${JSON.stringify(track.fade ?? null)}|${JSON.stringify(doc.settings.masterFade ?? null)}|${docDuration}`

/** A clip's timing: the source, the window, the source offset and the rate. */
const timingKey = (clip: EditClip) =>
  `${clip.src}|${clip.start}|${clip.in}|${clip.duration}|${clipSpeed(clip)}|${
    clip.audioEffect?.normalize === true
  }|${clip.audioEffect?.denoise === true}`

const hasSound = (track: EditTrack, clip: EditClip) =>
  track.kind === 'audio' || !IMAGE.test(clip.src)

export class RealtimeAudioGraph {
  private readonly context: AudioContext
  private readonly master: GainNode
  private readonly trackGains = new Map<string, GainNode>()
  private readonly active = new Map<string, Scheduled>()
  /** Decoded sound, keyed by project-relative source path. `null` means "no decodable sound". */
  private readonly buffers = new Map<string, AudioBuffer | null>()
  private readonly decoding = new Map<string, Promise<AudioBuffer | null>>()
  /** Per-source loudness and gate curve; `null` records a failed measurement. */
  private readonly mastered = new Map<string, MasteredInfo | null>()
  private readonly sourceKeys = new Map<string, string>()
  private readonly mastering = new Map<string, Promise<MasteredInfo | null>>()
  private readonly wantedMastering = new Set<string>()
  private doc: EditDocument | null = null
  private urlOf: (src: string) => string | null = () => null
  private playing = false
  private timer: ReturnType<typeof setInterval> | null = null
  private lastScheduled = 0

  constructor(private readonly clock: MasterTimelineClock) {
    this.context = clock.context
    this.master = this.context.createGain()
    this.master.connect(this.context.destination)
  }

  /** Re-read the document. Cheap unless a clip's timing actually changed. */
  apply(doc: EditDocument, urlOf: (src: string) => string | null): void {
    this.doc = doc
    this.urlOf = urlOf
    const items = this.itemsOf(doc)
    this.wantedMastering.clear()
    for (const item of items.values()) {
      if (item.effect && (item.effect.normalize === true || item.effect.denoise === true)) {
        this.wantedMastering.add(item.src)
      }
    }

    // One gain per track: mute and solo are live switches, not re-schedules. `overlay` is the
    // lane media overlays share; it is not a document track, so it is never collected.
    const tracks = new Set([...doc.tracks.map((track) => track.id), 'overlay'])
    for (const track of doc.tracks) {
      const gain = this.trackGain(track.id)
      const audible = trackAudible(doc, track)
      if (Math.abs(gain.gain.value - (audible ? 1 : 0)) > 1e-6) {
        this.ramp(gain.gain, audible ? 1 : 0)
      }
    }
    for (const [trackId, gain] of this.trackGains) {
      if (tracks.has(trackId)) continue
      gain.disconnect()
      this.trackGains.delete(trackId)
    }

    for (const item of items.values()) {
      if (!IMAGE.test(item.src)) this.ensureBuffer(item.src)
    }
    for (const src of this.wantedMastering) {
      if (this.buffers.has(src) && !this.mastered.has(src)) void this.ensureMastering(src)
    }

    let restart = false
    for (const [key, entry] of this.active) {
      const item = items.get(key)
      if (!item || item.signature !== entry.item.signature) {
        this.stop(entry)
        this.active.delete(key)
        restart = true
        continue
      }
      entry.tone.update(item.effect)
      if (item.envelope !== entry.item.envelope) {
        entry.item = item
        this.writeEnvelope(entry)
      }
    }
    if (restart && this.playing) this.lastScheduled = Math.min(this.lastScheduled, this.clock.time)
  }

  /**
   * Decode the sound the transport is about to need, so the first play does not skip a cold head.
   *
   * Only the clips that overlap the look-ahead from the clock's current moment are awaited; long
   * sources are fetched and decoded in the background by `apply()`, and one that is still decoding
   * when it starts later joins at the current moment like any late source.
   */
  async prepare(): Promise<void> {
    if (!this.doc) return
    const now = this.clock.time
    const until = now + LOOK_AHEAD
    const items = [...this.itemsOf(this.doc).values()].filter(
      (item) => item.start <= until && item.start + item.duration > now,
    )
    const pending: Promise<AudioBuffer | null>[] = []
    for (const item of items) {
      if (this.buffers.has(item.src)) continue
      this.ensureBuffer(item.src)
      const decoding = this.decoding.get(item.src)
      if (decoding) pending.push(decoding)
    }
    if (pending.length > 0) await Promise.all(pending)
    const mastering: Promise<MasteredInfo | null>[] = []
    for (const item of items) {
      if (!item.effect || (item.effect.normalize !== true && item.effect.denoise !== true)) continue
      if (this.mastered.has(item.src)) continue
      const task = this.ensureMastering(item.src)
      if (task) mastering.push(task)
    }
    if (mastering.length > 0) await Promise.all(mastering)
  }

  /** Start scheduling from the clock's current moment. The clock must already be running. */
  play(): void {
    if (this.playing) return
    this.playing = true
    this.lastScheduled = this.clock.time
    this.tick()
    this.timer = setInterval(() => this.tick(), TICK)
  }

  /** Stop every queued source. Silence is immediate; nothing is left to ring out. */
  pause(): void {
    this.playing = false
    if (this.timer !== null) {
      clearInterval(this.timer)
      this.timer = null
    }
    this.stopAll()
  }

  /** A seek replaces everything that was queued: the old moment is no longer wanted. */
  seek(time: number): void {
    this.lastScheduled = time
    if (!this.playing) return
    this.stopAll()
    this.tick()
  }

  /** Preview loudness only — it never touches the document or the export. */
  setVolume(volume: number): void {
    this.ramp(this.master.gain, Math.min(1, Math.max(0, volume)))
  }

  dispose(): void {
    this.pause()
    for (const gain of this.trackGains.values()) gain.disconnect()
    this.trackGains.clear()
    this.buffers.clear()
    this.decoding.clear()
    this.mastered.clear()
    this.sourceKeys.clear()
    this.mastering.clear()
    this.wantedMastering.clear()
    this.master.disconnect()
  }

  // ── Scheduling ──────────────────────────────────────────────────────────────────────────────

  private tick = (): void => {
    if (!this.playing || !this.clock.playing || !this.doc) return
    const now = this.clock.time
    const until = now + LOOK_AHEAD
    if (until <= this.lastScheduled) return

    let blocked = false
    for (const item of this.itemsOf(this.doc).values()) {
      if (this.active.has(item.key)) continue
      if (item.start > until || item.start + item.duration <= this.lastScheduled) continue
      const buffer = this.bufferFor(item.src)
      if (!buffer) continue
      if (
        item.effect &&
        (item.effect.normalize === true || item.effect.denoise === true) &&
        !this.mastered.has(item.src)
      ) {
        void this.ensureMastering(item.src)
        blocked = true
        continue
      }
      this.schedule(item, buffer)
    }
    if (!blocked) this.lastScheduled = until
  }

  private schedule(item: SoundItem, buffer: AudioBuffer): void {
    const now = this.clock.time
    const offset = clampOffset(now - item.start, item.duration)
    const remaining = item.duration - offset
    if (remaining <= 0) return

    const sourceOffset = item.in + offset * item.speed
    if (sourceOffset >= buffer.duration - 1e-4) return

    const source = this.context.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = item.speed

    const tone = createAudioEffectChain(this.context, item.effect)
    const gain = this.context.createGain()
    source.connect(tone.input)

    // Mastering: the gate reads a curve measured from the source, and the make-up gain brings the
    // clip to the same RMS as its neighbours. Both are the numbers the exporter uses.
    const info = this.mastered.get(item.src)
    let tail: AudioNode = tone.output
    let gate: GainNode | undefined
    let makeup: GainNode | undefined
    if (item.effect?.denoise === true && info) {
      gate = this.context.createGain()
      tail.connect(gate)
      tail = gate
    }
    if (item.effect?.normalize === true && info) {
      makeup = this.context.createGain()
      makeup.gain.value = info.gain
      tail.connect(makeup)
      tail = makeup
    }
    tail.connect(gain)
    gain.connect(this.trackGain(item.trackId))

    // How much of the source is still playable at this rate, in timeline seconds.
    const playable = Math.min(remaining, (buffer.duration - sourceOffset) / item.speed)
    // Anchored to the transport rather than `currentTime`: the clock may still be inside its start
    // lead, and the source must begin exactly when the transport reaches its moment.
    const startAt = this.clock.contextTimeOf(Math.max(now, item.start))
    source.start(startAt, sourceOffset)
    source.stop(startAt + playable)
    if (gate && info) {
      gate.gain.setValueCurveAtTime(
        gateWindowCurve(
          info.gate,
          sourceOffset,
          sourceOffset + playable * item.speed,
          playable,
        ),
        startAt,
        playable,
      )
    }

    const entry: Scheduled = {
      item,
      source,
      tone,
      gain,
      ...(gate ? { gate } : {}),
      ...(makeup ? { makeup } : {}),
      start: item.start,
      offset,
    }
    this.writeEnvelope(entry)

    source.onended = () => {
      if (this.active.get(item.key) !== entry) return
      this.active.delete(item.key)
      this.release(entry)
    }
    this.active.set(item.key, entry)
  }

  /** Write the fade/automation curve onto the clip's own gain, from the moment it is at. */
  private writeEnvelope(entry: Scheduled): void {
    const { item, gain } = entry
    const now = this.clock.time
    const offset = clampOffset(now - item.start, item.duration)
    const at = this.clock.contextTimeOf(Math.max(now, item.start))
    gain.gain.cancelScheduledValues(at)
    gain.gain.setValueAtTime(item.gainAt(offset), at)
    for (const point of item.points) {
      if (point.time <= offset) continue
      gain.gain.linearRampToValueAtTime(point.value, at + (point.time - offset))
    }
  }

  private itemsOf(doc: EditDocument): Map<string, SoundItem> {
    const items = new Map<string, SoundItem>()
    const docDuration = durationOf(doc)
    for (const track of doc.tracks) {
      for (const clip of track.clips) {
        if (!hasSound(track, clip)) continue
        items.set(clip.id, {
          key: clip.id,
          trackId: track.id,
          src: clip.src,
          start: clip.start,
          duration: clip.duration,
          in: clip.in,
          speed: clipSpeed(clip),
          effect: clip.audioEffect,
          signature: timingKey(clip),
          envelope: envelopeKey(doc, track, clip, docDuration),
          points: clipPoints(doc, track, clip, docDuration),
          gainAt: (offset) => clipSoundGainAt(doc, track, clip, clip.start + offset),
        })
      }
    }
    // A media overlay's box can carry sound too; it is mixed like a clip on its own lane.
    // Hiding a track drops its picture only: a hidden overlay's sound still mixes unless the
    // overlay itself is muted — the same rule the exporter follows.
    for (const overlay of itemsOf(doc)) {
      if (overlay.kind !== 'media' || !overlay.src || IMAGE.test(overlay.src)) continue
      const volume = resolveOverlayVolume(overlay)
      const start = overlay.start
      const duration = overlay.duration
      const master = (time: number) => masterFadeGainAt(doc.settings, time, docDuration)
      const times = new Set<number>([0, duration])
      if (doc.settings.masterFade?.fadeIn) {
        const edge = doc.settings.masterFade.fadeIn - start
        if (edge > 0 && edge < duration) times.add(edge)
      }
      if (doc.settings.masterFade?.fadeOut) {
        const edge = docDuration - doc.settings.masterFade.fadeOut - start
        if (edge > 0 && edge < duration) times.add(edge)
      }
      const sorted = [...times].sort((left, right) => left - right)
      const points: GainPoint[] = sorted.map((time) => ({
        time,
        value: volume * master(start + time),
      }))
      items.set(`overlay:${overlay.id}`, {
        key: `overlay:${overlay.id}`,
        trackId: 'overlay',
        src: overlay.src,
        start,
        duration,
        in: overlay.in ?? 0,
        speed: 1,
        signature: `${overlay.src}|${start}|${overlay.in ?? 0}|${duration}|1`,
        envelope: `${volume}|${JSON.stringify(doc.settings.masterFade ?? null)}|${docDuration}`,
        points,
        gainAt: (offset) => volume * master(start + offset),
      })
    }
    return items
  }

  private trackGain(trackId: string): GainNode {
    const known = this.trackGains.get(trackId)
    if (known) return known
    const gain = this.context.createGain()
    gain.connect(this.master)
    this.trackGains.set(trackId, gain)
    return gain
  }

  private ramp(param: AudioParam, value: number): void {
    const now = this.context.currentTime
    param.cancelScheduledValues(now)
    param.setValueAtTime(param.value, now)
    param.linearRampToValueAtTime(value, now + 0.02)
  }

  // ── Decoding ────────────────────────────────────────────────────────────────────────────────

  /**
   * The sound inside one source, decoded once. `null` means Chromium could not decode it (an
   * image, or a container with no readable audio track) — that source stays silent, and asking
   * again is free.
   */
  private bufferFor(src: string): AudioBuffer | null {
    if (this.buffers.has(src)) return this.buffers.get(src) ?? null
    this.ensureBuffer(src)
    return null
  }

  private ensureBuffer(src: string): void {
    if (this.buffers.has(src) || this.decoding.has(src)) return
    const url = this.urlOf(src)
    if (!url) {
      this.buffers.set(src, null)
      return
    }
    const promise = fetch(url)
      .then((response) =>
        response
          .arrayBuffer()
          .then((bytes) => ({ bytes, headers: responseFingerprint(response) })),
      )
      .then(({ bytes, headers }) =>
        this.context.decodeAudioData(bytes).then((buffer) => ({ buffer, headers })),
      )
      .then(({ buffer, headers }) => {
        const key = masteringFingerprint({
          src,
          ...headers,
          sampleRate: buffer.sampleRate,
          duration: buffer.duration,
          channels: buffer.numberOfChannels,
        })
        this.sourceKeys.set(src, key)
        const cached = cachedMastered(key)
        if (cached) this.mastered.set(src, cached)
        this.buffers.set(src, buffer)
        this.decoding.delete(src)
        // Measure only when a clip asks for normalize / denoise; the first frame does not wait.
        if (this.wantedMastering.has(src) && !this.mastered.has(src)) {
          void this.ensureMastering(src)
        }
        return buffer
      })
      .catch(() => {
        this.buffers.set(src, null)
        this.decoding.delete(src)
        return null
      })
    this.decoding.set(src, promise)
  }

  /** Measure (or reuse) a source's loudness and gate curve off the main thread. */
  private ensureMastering(src: string): Promise<MasteredInfo | null> {
    if (this.mastered.has(src)) return Promise.resolve(this.mastered.get(src) ?? null)
    const existing = this.mastering.get(src)
    if (existing) return existing
    const key = this.sourceKeys.get(src)
    const buffer = this.buffers.get(src)
    if (!key || !buffer) return Promise.resolve(null)
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) =>
      buffer.getChannelData(index),
    )
    const task = masteredChannels(key, channels, buffer.sampleRate)
      .then((info) => {
        this.mastered.set(src, info)
        this.mastering.delete(src)
        return info
      })
      .catch(() => {
        this.mastered.set(src, null)
        this.mastering.delete(src)
        return null
      })
    this.mastering.set(src, task)
    return task
  }

  // ── Teardown ────────────────────────────────────────────────────────────────────────────────

  private stop(entry: Scheduled): void {
    entry.source.onended = null
    try {
      entry.source.stop()
    } catch {
      // Already stopped by the end of its own buffer.
    }
    this.release(entry)
  }

  private release(entry: Scheduled): void {
    entry.source.disconnect()
    entry.tone.output.disconnect()
    entry.gate?.disconnect()
    entry.makeup?.disconnect()
    entry.gain.disconnect()
  }

  private stopAll(): void {
    for (const entry of this.active.values()) this.stop(entry)
    this.active.clear()
  }
}
