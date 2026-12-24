/**
 * The browser runtime of a timeline source (`index.tlml.html`).
 *
 * The page itself is the source: `<timeline>…</timeline>` holds the composition, and this script
 * compiles that markup with the same compiler the tool uses and paints frames with the same
 * `drawComposition` the exporter and snapshot use. Opening the HTML file is therefore the preview —
 * no server, no build step (relative media and this script load from the file's own folder).
 *
 * Addressable time: `#t=12.5` seeks to 12.5 seconds on load and on hashchange; `window.__timeline`
 * exposes `applyFrame(frame)`, `seek(seconds)`, `play()`, `pause()`, `duration`, `fps`.
 */

import {
  clipSoundGainAt,
  clipSourceTime,
  clipSpeed,
  durationOf,
  masterFadeGainAt,
  trackAudible,
  type EditDocument,
} from '../document.ts'
import { drawComposition, type Picture } from '../canvas-compositor.ts'
import { isStill, renderClipsOf, renderItemsOf, type RenderClip } from '../render-clips.ts'
import { compileTimelineSource, SOURCE_SCRIPT_TYPE, type SourceIssue } from '../source.ts'
import { resolveOverlayVolume, type EditOverlay } from '../overlay.ts'
import { resolveAudioEffect, type AudioEffect } from '../audio-effects.ts'
import { parseMotionComponentManifest } from '../motion-component.ts'
import { builtinMotionSource } from '../builtin-motion.ts'
import { MotionHost, type MotionComponentSource } from '../motion-host.ts'
import { timelineMediaUrl } from './media-url.ts'
import { timelineFrameSizeMessage } from '../frame-size.ts'
import { ensureTimelineFonts, loadedFontFamilyCss } from '../font-loader.ts'
import { timelineFontCss } from '../fonts.ts'
import { createAudioEffectChain, type AudioEffectChain } from '../audio-effects-web.ts'
import {
  cachedMastered,
  GATE_BLOCK_SECONDS,
  GATE_FLOOR_DB,
  GATE_THRESHOLD_DB,
  gateGainAt,
  masteredChannels,
  masteringFingerprint,
  normalizationGain,
  responseFingerprint,
} from '../audio-mastering.ts'
import { MasterTimelineClock, PLAY_START_LEAD } from '../preview/master-clock.ts'
import { RealtimeAudioGraph } from '../preview/realtime-audio-graph.ts'

export interface TimelineHandle {
  readonly doc: EditDocument
  readonly duration: number
  readonly fps: number
  readonly frameCount: number
  readonly time: number
  readonly playing: boolean
  readonly volume: number
  applyFrame(frame: number): Promise<void>
  seek(seconds: number): Promise<void>
  play(): void
  pause(): void
  setVolume(volume: number): void
}

declare global {
  interface Window {
    __timeline?: TimelineHandle
  }
}

function showIssues(issues: SourceIssue[]): void {
  const pre = document.createElement('pre')
  pre.style.cssText =
    'white-space:pre-wrap;font:13px/1.6 ui-monospace,SFMono-Regular,Consolas,monospace;padding:16px 20px;color:#ff8a8a;background:#15151b;margin:0'
  const lines = ['This timeline source did not compile:']
  for (const issue of issues) {
    lines.push(`· ${issue.severity} [${issue.code}]${issue.line ? ` line ${issue.line}` : ''}: ${issue.message}`)
    if (issue.hint) lines.push(`    hint: ${issue.hint}`)
    if (issue.example) lines.push(`    example: ${issue.example}`)
  }
  pre.textContent = lines.join('\n')
  document.body.innerHTML = ''
  document.body.appendChild(pre)
}

/** One hidden `<video>` per source, seeked to the exact source moment before a frame is painted. */
class VideoBank {
  private readonly entries = new Map<string, { el: HTMLVideoElement; ready: Promise<void>; playBlocked: boolean }>()
  /** Video sources asked for in the frame being painted; any others pause when it finishes. */
  private readonly used = new Set<string>()
  /** Paused seeks coalesced to one per element per animation frame (latest target wins). */
  private readonly pendingSeeks = new Map<HTMLVideoElement, number>()
  private seekRaf: number | null = null
  /** A element decoded a frame (first load or a seek settled): ask for a redraw of the newest time. */
  onFrameReady: (() => void) | null = null

  private entry(key: string, url: string): { el: HTMLVideoElement; ready: Promise<void>; playBlocked: boolean } {
    const existing = this.entries.get(key)
    if (existing) return existing
    const el = document.createElement('video')
    el.preload = 'auto'
    el.muted = true
    el.playsInline = true
    el.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;left:-9999px;top:-9999px'
    document.body.appendChild(el)
    const ready = new Promise<void>((resolve) => {
      let settled = false
      const done = () => {
        if (settled) return
        settled = true
        el.removeEventListener('loadedmetadata', done)
        el.removeEventListener('error', done)
        resolve()
      }
      el.addEventListener('loadedmetadata', done)
      el.addEventListener('error', done)
      setTimeout(done, 4000)
    })
    const notify = () => this.onFrameReady?.()
    el.addEventListener('loadeddata', notify)
    el.addEventListener('seeked', notify)
    el.src = url
    const created = { el, ready, playBlocked: false }
    this.entries.set(key, created)
    return created
  }

  /** Start collecting the sources a frame asks for. */
  beginFrame(): void {
    this.used.clear()
  }

  /** Pause video that this frame did not draw: a clip that left the picture must not keep decoding. */
  endFrame(): void {
    for (const [key, { el }] of this.entries) {
      if (!this.used.has(key) && !el.paused) el.pause()
    }
  }

  pauseAll(): void {
    for (const { el } of this.entries.values()) {
      if (!el.paused) el.pause()
    }
  }

  /**
   * Queue a paused seek for the next animation frame, so a drag that paints several times within
   * one frame asks each video for its newest position once. An element already seeking is left to
   * its `seeked` event, which asks for a redraw that re-queues the newest target.
   */
  private requestSeek(el: HTMLVideoElement, target: number): void {
    if (Math.abs(el.currentTime - target) <= 0.0005) {
      this.pendingSeeks.delete(el)
      return
    }
    this.pendingSeeks.set(el, target)
    if (this.seekRaf === null) {
      this.seekRaf = requestAnimationFrame(() => this.flushSeeks())
    }
  }

  private flushSeeks(): void {
    this.seekRaf = null
    for (const [el, target] of [...this.pendingSeeks]) {
      if (el.seeking) continue
      this.pendingSeeks.delete(el)
      if (Math.abs(el.currentTime - target) <= 0.0005) continue
      try {
        el.currentTime = target
      } catch {
        /* ignore */
      }
    }
  }

  private async waitForFrame(el: HTMLVideoElement): Promise<void> {
    if (el.readyState >= 2) return
    await new Promise<void>((resolve) => {
      const done = () => resolve()
      el.addEventListener('loadeddata', done, { once: true })
      setTimeout(done, 800)
    })
  }

  async frame(
    key: string,
    url: string,
    sourceTime: number,
    options?: { playing?: boolean; rate?: number },
  ): Promise<Picture | null> {
    const entry = this.entry(key, url)
    const { el, ready } = entry
    await ready
    this.used.add(key)
    const maxTime = Math.max(0, (Number.isFinite(el.duration) ? el.duration : 0) - 0.001)
    const target = Math.min(Math.max(0, sourceTime), maxTime)

    if (options?.playing && !entry.playBlocked) {
      this.pendingSeeks.delete(el)
      // Playback: let the element decode continuously and correct only when it drifts off the
      // timeline clock; seeking every frame is what made a playing video lag behind its sound.
      const rate = Math.min(16, Math.max(0.1, options.rate ?? 1))
      if (Math.abs(el.playbackRate - rate) > 1e-3) el.playbackRate = rate
      if (el.paused) {
        if (Math.abs(el.currentTime - target) > 0.05) {
          try {
            el.currentTime = target
          } catch {
            /* not seekable yet — the next frames try again */
          }
        }
        void el.play().catch(() => {
          entry.playBlocked = true
        })
      } else if (Math.abs(el.currentTime - target) > 0.2) {
        try {
          el.currentTime = target
        } catch {
          /* ignore */
        }
      }
      await this.waitForFrame(el)
    } else {
      if (!el.paused) el.pause()
      // Scrub / paused: ask for the time but do not wait for the seek — draw whatever frame is
      // already decoded now, and the element's `seeked` event asks for a redraw of the newest
      // target. This is what keeps dragging as responsive as a native video scrubber.
      // A freshly loaded element may sit at HAVE_METADATA until it is asked for a time; a 1 ms
      // nudge makes the browser decode and paint the first frame without playing.
      const wanted = target === 0 && el.readyState < 2 ? Math.min(0.001, maxTime) : target
      this.requestSeek(el, wanted)
    }

    if (el.videoWidth === 0 || el.videoHeight === 0) return null
    return {
      width: el.videoWidth,
      height: el.videoHeight,
      draw: (ctx, x, y, w, h) => ctx.drawImage(el, x, y, w, h),
    }
  }
}

interface AudioSource {
  key: string
  url: string
  /** Seconds into the source at the current timeline moment. */
  sourceTime: number
  /** 0..1, already includes volume, fades, automation and overlay rules. */
  volume: number
  rate: number
  /** Clip tone (highpass / three bands / compressor); omitted means untouched. */
  tone?: AudioEffect
}

interface MasteredInfo {
  /** Constant make-up gain that brings the source near -18 dBFS RMS. */
  gain: number
  /** Noise-gate gain curve, one value per 20 ms of source. */
  gate: Float32Array
}

interface AudioGraph {
  chain: AudioEffectChain
  gate?: ScriptProcessorNode
  analyser?: AnalyserNode
  makeup: GainNode
}

interface GateFallbackState {
  gain: number
  sum: number
  count: number
}

interface AudioEntry {
  el: HTMLAudioElement
  graph?: AudioGraph
  gateCurve: Float32Array | null
  gateFallback: GateFallbackState
  rmsEstimate: number
  makeupEstimate: number
  rmsBuffer?: Float32Array<ArrayBuffer>
  /** The clip/overlay gain before the player's own volume control is applied. */
  baseVolume: number
}

/**
 * One hidden `<audio>` per sounding source, kept in step with the timeline clock.
 *
 * Only used for a `file://` page, where the browser refuses `fetch` on neighbouring files and so
 * the WebAudio graph cannot decode them. Served pages (app browser, hub, preview cards) decode
 * into buffers through `RealtimeAudioGraph`.
 */
class MediaElementAudioBank {
  private readonly entries = new Map<string, AudioEntry>()
  private readonly mastered = new Map<string, MasteredInfo | 'pending' | 'failed'>()
  private masterVolume = 1
  constructor(private readonly ctx: AudioContext) {}

  setVolume(volume: number): void {
    this.masterVolume = Math.min(1, Math.max(0, Number.isFinite(volume) ? volume : 1))
    for (const entry of this.entries.values()) this.applyEntryVolume(entry)
  }

  private applyEntryVolume(entry: AudioEntry): void {
    entry.el.volume = Math.min(1, Math.max(0, entry.baseVolume * this.masterVolume))
  }

  private context(): AudioContext {
    return this.ctx
  }

  /**
   * Measure a source once: the same RMS gain and gate curve the panel preview and the exporter
   * compute from the decoded buffer (`audio-mastering.ts`). Fetched over `file://` this can be
   * refused by the browser; the real-time fallbacks in the graph cover that case.
   */
  prefetch(urls: readonly string[]): void {
    for (const url of urls) this.decode(url)
  }

  private decode(url: string): void {
    if (this.mastered.has(url)) return
    const ctx = this.context()
    if (!ctx) {
      this.mastered.set(url, 'failed')
      return
    }
    this.mastered.set(url, 'pending')
    void fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response
          .arrayBuffer()
          .then((bytes) => ({ bytes, headers: responseFingerprint(response) }))
      })
      .then(({ bytes, headers }) =>
        ctx.decodeAudioData(bytes).then((buffer) => ({ buffer, headers })),
      )
      .then(async ({ buffer, headers }) => {
        const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) =>
          buffer.getChannelData(index),
        )
        const key = masteringFingerprint({
          src: url,
          ...headers,
          sampleRate: buffer.sampleRate,
          duration: buffer.duration,
          channels: buffer.numberOfChannels,
        })
        const info =
          cachedMastered(key) ?? (await masteredChannels(key, channels, buffer.sampleRate))
        if (this.mastered.get(url) === 'pending') this.mastered.set(url, info)
      })
      .catch(() => {
        if (this.mastered.get(url) === 'pending') this.mastered.set(url, 'failed')
      })
  }

  private masteredInfo(url: string): MasteredInfo | null {
    const entry = this.mastered.get(url)
    return entry && typeof entry === 'object' ? entry : null
  }

  private ensureGraph(entry: AudioEntry, tone: AudioEffect): AudioGraph | null {
    if (entry.graph) return entry.graph
    const ctx = this.context()
    if (!ctx) return null
    try {
      const value = resolveAudioEffect(tone)
      const source = ctx.createMediaElementSource(entry.el)
      const chain = createAudioEffectChain(ctx, tone)
      source.connect(chain.input)
      let tail: AudioNode = chain.output

      let gate: ScriptProcessorNode | undefined
      if (value.denoise) {
        gate = ctx.createScriptProcessor(1024, 2, 2)
        gate.onaudioprocess = (event) => {
          const input = event.inputBuffer
          const output = event.outputBuffer
          const channels = output.numberOfChannels
          const curve = entry.gateCurve
          const sampleRate = input.sampleRate
          if (curve) {
            // The measured curve is in source seconds; follow `currentTime` so speed carries it.
            const start = entry.el.currentTime
            const step = (entry.el.playbackRate / sampleRate)
            for (let channel = 0; channel < channels; channel += 1) {
              const inData = input.getChannelData(Math.min(channel, input.numberOfChannels - 1))
              const out = output.getChannelData(channel)
              for (let index = 0; index < out.length; index += 1) {
                out[index] = inData[index]! * gateGainAt(curve, start + index * step)
              }
            }
            return
          }
          // Fallback when the source could not be decoded: the same downward expander, run per
          // 20 ms block with the same thresholds and attack/release smoothing as `noiseGateCurve`.
          const state = entry.gateFallback
          const threshold = 10 ** (GATE_THRESHOLD_DB / 20)
          const floor = 10 ** (GATE_FLOOR_DB / 20)
          const block = Math.max(1, Math.round(GATE_BLOCK_SECONDS * sampleRate))
          for (let index = 0; index < input.length; index += 1) {
            let peak = 0
            for (let channel = 0; channel < channels; channel += 1) {
              const v = Math.abs(
                input.getChannelData(Math.min(channel, input.numberOfChannels - 1))[index] ?? 0,
              )
              if (v > peak) peak = v
            }
            state.sum += peak * peak
            state.count += 1
            if (state.count >= block) {
              const rms = Math.sqrt(state.sum / state.count)
              const target = rms >= threshold ? 1 : floor
              state.gain += (target - state.gain) * (target > state.gain ? 0.55 : 0.08)
              state.sum = 0
              state.count = 0
            }
            for (let channel = 0; channel < channels; channel += 1) {
              const inData = input.getChannelData(Math.min(channel, input.numberOfChannels - 1))
              output.getChannelData(channel)[index] = inData[index]! * state.gain
            }
          }
        }
        tail.connect(gate)
        tail = gate
      }

      let analyser: AnalyserNode | undefined
      if (value.normalize) {
        analyser = ctx.createAnalyser()
        analyser.fftSize = 2048
        tail.connect(analyser)
        tail = analyser
      }

      const makeup = ctx.createGain()
      makeup.gain.value = 1
      tail.connect(makeup)
      makeup.connect(ctx.destination)
      entry.graph = {
        chain,
        ...(gate ? { gate } : {}),
        ...(analyser ? { analyser } : {}),
        makeup,
      }
      return entry.graph
    } catch {
      return null
    }
  }

  private syncMastering(entry: AudioEntry, graph: AudioGraph, tone: AudioEffect, url: string): void {
    const value = resolveAudioEffect(tone)
    const info = this.masteredInfo(url)
    if (graph.gate) entry.gateCurve = info ? info.gate : null

    if (!value.normalize) {
      graph.makeup.gain.value = 1
      return
    }
    if (info) {
      entry.makeupEstimate = info.gain
      graph.makeup.gain.value = info.gain
      return
    }
    // No decoded buffer (yet): estimate loudness from the live signal and move the make-up gain toward
    // the same -18 dBFS target, clamped to ±12 dB by `normalizationGain`.
    const analyser = graph.analyser
    if (!analyser) {
      graph.makeup.gain.value = 1
      return
    }
    if (!entry.rmsBuffer || entry.rmsBuffer.length !== analyser.fftSize) {
      entry.rmsBuffer = new Float32Array(analyser.fftSize)
    }
    analyser.getFloatTimeDomainData(entry.rmsBuffer)
    let sum = 0
    for (let index = 0; index < entry.rmsBuffer.length; index += 1) {
      const sample = entry.rmsBuffer[index] ?? 0
      sum += sample * sample
    }
    const rms = Math.sqrt(sum / entry.rmsBuffer.length)
    entry.rmsEstimate = entry.rmsEstimate > 0 ? entry.rmsEstimate + (rms - entry.rmsEstimate) * 0.08 : rms
    const target = normalizationGain(entry.rmsEstimate)
    entry.makeupEstimate += (target - entry.makeupEstimate) * 0.08
    graph.makeup.gain.value = entry.makeupEstimate
  }

  private entry(key: string, url: string): AudioEntry {
    let entry = this.entries.get(key)
    if (!entry) {
      const el = document.createElement('audio')
      el.preload = 'auto'
      entry = {
        el,
        gateCurve: null,
        gateFallback: { gain: 1, sum: 0, count: 0 },
        rmsEstimate: 0,
        makeupEstimate: 1,
        baseVolume: 1,
      }
      this.entries.set(key, entry)
    }
    // Served media is cross-origin to a sandboxed preview frame; the clip tone graph
    // (`createMediaElementSource`) reads silence from an element that did not ask for CORS.
    if (/^(https?|craft-local):/i.test(url) && entry.el.crossOrigin !== 'anonymous') {
      entry.el.crossOrigin = 'anonymous'
    }
    if (entry.el.src !== url) entry.el.src = url
    return entry
  }

  sync(active: AudioSource[], playing: boolean): void {
    const keep = new Set(active.map((source) => source.key))
    for (const [key, entry] of this.entries) {
      if (!keep.has(key)) entry.el.pause()
    }
    if (!playing) {
      for (const entry of this.entries.values()) entry.el.pause()
      return
    }
    const ctx = this.context()
    if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => undefined)
    for (const source of active) {
      const entry = this.entry(source.key, source.url)
      const { el } = entry
      entry.baseVolume = Math.min(1, Math.max(0, source.volume))
      this.applyEntryVolume(entry)
      const rate = Math.min(16, Math.max(0.1, source.rate))
      if (Math.abs(el.playbackRate - rate) > 1e-3) el.playbackRate = rate
      const tone = source.tone
      if (tone) {
        const value = resolveAudioEffect(tone)
        if (value.normalize || value.denoise) this.decode(source.url)
        const graph = this.ensureGraph(entry, tone)
        if (graph) {
          graph.chain.update(tone)
          this.syncMastering(entry, graph, tone, source.url)
        }
      } else if (entry.graph) {
        entry.graph.chain.update(undefined)
        entry.graph.makeup.gain.value = 1
      }
      const drift = Math.abs(el.currentTime - source.sourceTime)
      if (el.paused || drift > 0.25) {
        try {
          el.currentTime = source.sourceTime
        } catch {
          /* not seekable yet — the next tick retries */
        }
        if (source.volume > 0) void el.play().catch(() => undefined)
      }
    }
  }

  pauseAll(): void {
    for (const entry of this.entries.values()) entry.el.pause()
  }
}

/**
 * The `file://` fallback engine: element-backed sound following the shared clock.
 *
 * Same interface as `RealtimeAudioGraph` so the transport does not know which one is running.
 */
class ElementAudioEngine {
  private readonly bank: MediaElementAudioBank
  private stop: (() => void) | null = null
  private prefetched = false

  constructor(
    context: AudioContext,
    private readonly clock: MasterTimelineClock,
    private readonly sourcesAt: (time: number) => AudioSource[],
    private readonly masteredUrls: ReadonlySet<string>,
  ) {
    this.bank = new MediaElementAudioBank(context)
  }

  async prepare(): Promise<void> {
    if (this.prefetched) return
    this.prefetched = true
    if (this.masteredUrls.size > 0) this.bank.prefetch([...this.masteredUrls])
  }

  setVolume(volume: number): void {
    this.bank.setVolume(volume)
  }

  play(): void {
    if (this.stop) return
    this.bank.sync(this.sourcesAt(this.clock.time), true)
    this.stop = this.clock.subscribe((time, running) => {
      if (running) this.bank.sync(this.sourcesAt(time), true)
    })
  }

  pause(): void {
    this.stop?.()
    this.stop = null
    this.bank.pauseAll()
  }

  seek(_time: number): void {
    // The next clock frame moves each element to the new place (drift > 0.25 s).
    if (this.stop) this.bank.sync(this.sourcesAt(this.clock.time), true)
  }

  dispose(): void {
    this.pause()
  }
}

function boot(): void {
  // The source lives verbatim in a `<script type="text/tlml">` block: bare `<track>` is a void
  // HTML element and `<clip/>` is not, so DOM markup would be rewritten before we could read it.
  const sourceEl = document.querySelector(`script[type="${SOURCE_SCRIPT_TYPE}"]`)
  const sourceText = sourceEl?.textContent ?? ''
  if (!sourceText.trim()) {
    showIssues([
      {
        severity: 'error',
        code: 'missing-source',
        message: `This page has no <script type="${SOURCE_SCRIPT_TYPE}"> block holding the timeline.`,
        hint: 'Keep the timeline markup inside that script block, as index.tlml.html does.',
      },
    ])
    return
  }
  const compiled = compileTimelineSource(sourceText, { name: document.title || 'timeline' })
  if (!compiled.ok || !compiled.doc) {
    showIssues(compiled.issues)
    return
  }
  const doc = compiled.doc

  // Tell a host frame the cut's own shape so the card/overlay holds it at that ratio rather than
  // guessing one; a page opened on its own has no parent to tell.
  if (window.parent !== window) {
    window.parent.postMessage(timelineFrameSizeMessage(doc.settings.width, doc.settings.height), '*')
  }

  const clips = renderClipsOf(doc)
  const overlays = renderItemsOf(doc)
  const duration = durationOf(doc)
  const fps = doc.settings.frameRate
  const frameCount = Math.max(1, Math.round(duration * fps))
  // Show the volume control only when the timeline can actually sound (audio/video clips or an
  // unmuted picture-in-picture; a still-only cut needs none).
  const hasSound = doc.tracks.some((track) => {
    if (!trackAudible(doc, track)) return false
    for (const clip of track.clips) {
      if (clip.muted || (clip.volume ?? 1) <= 0 || isStill(clip.src)) continue
      if (track.kind === 'audio' || track.kind === 'video') return true
    }
    for (const item of track.items) {
      if (
        item.kind === 'media' &&
        item.src &&
        item.muted === false &&
        (item.volume ?? 1) > 0 &&
        !isStill(item.src)
      ) {
        return true
      }
    }
    return false
  })

  window.__timeline = undefined as unknown as TimelineHandle
  // Full-viewport column: the stage takes whatever height is left after a fixed-height bar, so
  // play/pause never changes the player's size (no glyph metrics, scrollbar or layout jump).
  document.documentElement.style.height = '100%'
  document.documentElement.style.overflow = 'hidden'
  document.body.style.cssText = 'margin:0;height:100%;overflow:hidden;background:#171717'

  const player = document.createElement('div')
  player.id = 'timeline-player'
  player.style.cssText =
    'position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-height:0;background:#171717'
  const style = document.createElement('style')
  style.textContent =
    '#timeline-player button:hover{background:#2a2a36!important}' +
    '#timeline-player button:active{background:#343442!important}' +
    '#timeline-player button:focus-visible,#timeline-player input:focus-visible{outline:2px solid #e5484d;outline-offset:2px}' +
    '#timeline-player input[type=range]{cursor:pointer;height:20px;margin:0;padding:0}' +
    '#timeline-player input[type=range]::-webkit-slider-thumb{cursor:grab}' +
    '@media(max-width:540px){#timeline-player .tl-time{display:none!important}}' +
    '@media(max-width:420px){#timeline-player .tl-volume{width:56px!important}}'
  document.head.appendChild(style)

  const canvas = document.createElement('canvas')
  canvas.width = doc.settings.width
  canvas.height = doc.settings.height
  // The stage is a flex-centering box; the canvas keeps its intrinsic aspect ratio and fits
  // inside it (letterboxed, never stretched, never changing size when the bar updates).
  canvas.style.cssText =
    'display:block;max-width:100%;max-height:100%;width:auto;height:auto;background:#000;border-radius:2px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.15)'
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    showIssues([{ severity: 'error', code: 'no-canvas', message: 'This browser gave no 2d canvas context.' }])
    return
  }

  const bar = document.createElement('div')
  bar.style.cssText =
    'flex:0 0 44px;height:44px;box-sizing:border-box;display:flex;align-items:center;gap:10px;padding:0 12px;background:#15151b;border-top:1px solid #262631;color:#d8d8e0;font:12px/1 system-ui,-apple-system,"Segoe UI",sans-serif;user-select:none'
  const playButton = document.createElement('button')
  playButton.type = 'button'
  playButton.textContent = '▶'
  playButton.setAttribute('aria-label', 'Play')
  playButton.title = 'Play / pause (Space)'
  playButton.style.cssText =
    'flex:0 0 auto;width:34px;height:26px;box-sizing:border-box;padding:0;display:inline-flex;align-items:center;justify-content:center;line-height:1;border:1px solid #2e2e3a;border-radius:6px;background:#20202a;color:#e8e8f0;cursor:pointer;font:12px/1 system-ui,-apple-system,"Segoe UI",sans-serif;transition:background .12s'
  const scrubber = document.createElement('input')
  scrubber.type = 'range'
  scrubber.min = '0'
  scrubber.max = String(Math.max(0.001, duration))
  scrubber.step = String(1 / fps)
  scrubber.value = '0'
  scrubber.setAttribute('aria-label', 'Timeline position')
  scrubber.style.cssText = 'flex:1 1 auto;min-width:60px;accent-color:#e5484d'
  const timeLabel = document.createElement('span')
  timeLabel.className = 'tl-time'
  // Fixed width + tabular digits: the readout grows and shrinks with the clock without moving
  // the scrubber or changing the bar height.
  timeLabel.style.cssText =
    'flex:0 0 auto;width:18ch;text-align:right;font-variant-numeric:tabular-nums;color:#a8a8b4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'
  bar.append(playButton, scrubber, timeLabel)

  let volumeButton: HTMLButtonElement | null = null
  let volumeSlider: HTMLInputElement | null = null
  if (hasSound) {
    const volumeGroup = document.createElement('div')
    volumeGroup.style.cssText = 'flex:0 0 auto;display:flex;align-items:center;gap:6px'
    volumeButton = document.createElement('button')
    volumeButton.type = 'button'
    volumeButton.textContent = '🔊'
    volumeButton.setAttribute('aria-label', 'Mute')
    volumeButton.title = 'Mute / unmute'
    volumeButton.style.cssText =
      'flex:0 0 auto;width:30px;height:26px;box-sizing:border-box;padding:0;display:inline-flex;align-items:center;justify-content:center;line-height:1;border:1px solid #2e2e3a;border-radius:6px;background:#20202a;color:#e8e8f0;cursor:pointer;font:13px/1 system-ui,-apple-system,"Segoe UI",sans-serif;transition:background .12s'
    volumeSlider = document.createElement('input')
    volumeSlider.type = 'range'
    volumeSlider.className = 'tl-volume'
    volumeSlider.min = '0'
    volumeSlider.max = '1'
    volumeSlider.step = '0.01'
    volumeSlider.value = '1'
    volumeSlider.setAttribute('aria-label', 'Volume')
    volumeSlider.style.cssText =
      'flex:0 1 82px;width:82px;min-width:48px;max-width:96px;accent-color:#e5484d'
    volumeGroup.append(volumeButton, volumeSlider)
    bar.append(volumeGroup)
  }

  const stage = document.createElement('div')
  stage.style.cssText =
    'flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden;padding:8px;box-sizing:border-box;background:#171717'
  stage.appendChild(canvas)
  player.append(stage, bar)
  document.body.innerHTML = ''
  document.body.append(player)

  const baseUrl = document.baseURI
  const hrefOrigin = (() => {
    try {
      return new URL(location.href).origin
    } catch {
      return location.origin
    }
  })()
  const pageOrigin = /^(https?|craft-local):$/i.test(location.protocol)
    ? (location.origin && location.origin !== 'null' ? location.origin : hrefOrigin)
    : null
  /** A sandboxed preview frame carries its hub credential as `?preview=` (see preview-token.ts). */
  const previewToken = new URLSearchParams(location.search).get('preview') ?? ''
  const pageHttpOrigin = pageOrigin && /^https?:$/i.test(location.protocol) && pageOrigin !== 'null' ? pageOrigin : null
  /** Append the preview token to the hub's own URLs — never to another origin, where it would leak. */
  const withPreview = (url: string): string => {
    if (!previewToken) return url
    try {
      const resolved = new URL(url, baseUrl)
      if (!pageHttpOrigin || resolved.origin !== pageHttpOrigin) return url
      resolved.searchParams.set('preview', previewToken)
      return resolved.href
    } catch {
      return url
    }
  }
  const urlOf = (path: string): string => withPreview(timelineMediaUrl(path, baseUrl, pageOrigin))

  // Catalog fonts live beside the timeline folder (`<workspace>/timelines/fonts/`) or resolve from
  // the same commercial-safe font installed on this machine; missing fonts/glyphs are shown as
  // errors, never rendered via restricted system fonts.
  let fontsSettled = false
  const runtimeScript = Array.from(document.scripts).find((script) =>
    /\/timeline-runtime\.js(\?|$)/.test(script.src),
  )
  const timelineBase = runtimeScript?.src ? new URL('./', runtimeScript.src) : baseUrl
  const fontsBase = new URL('../fonts/', timelineBase).href
  const readFontFile = async (path: string): Promise<Uint8Array> => {
    const response = await fetch(withPreview(path))
    if (!response.ok) throw new Error(`font request failed: ${response.status}`)
    return new Uint8Array(await response.arrayBuffer())
  }
  const fontReader = { fontDirectory: fontsBase, readFile: readFontFile }
  // The standalone page is a preview: a missing font is a visible warning and a fallback render,
  // never an exported film (export refuses the same problem).
  let fontFallback = false
  let fontWarningBanner: HTMLDivElement | null = null
  const showFontWarning = (message: string): void => {
    if (!fontWarningBanner) {
      fontWarningBanner = document.createElement('div')
      // Overlay, not a flow item: a warning appearing mid-playback must not resize the player.
      fontWarningBanner.style.cssText =
        'position:absolute;left:0;right:0;top:0;z-index:5;padding:8px 12px;background:#f59e0b;color:#111;font:12px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;white-space:pre-wrap;pointer-events:none'
      player.appendChild(fontWarningBanner)
    }
    fontWarningBanner.textContent = `Preview is using a fallback font (export is refused): ${message}`
  }
  let fontsReady: Promise<void> | null = null
  const loadFonts = (): Promise<void> => {
    if (!fontsReady) {
      fontsReady = ensureTimelineFonts(overlays, fontReader).catch((error) => {
        fontFallback = true
        showFontWarning(error instanceof Error ? error.message : String(error))
      })
    }
    return fontsReady
  }

  const images = new Map<string, Promise<HTMLImageElement | null>>()
  const loadImage = (url: string): Promise<HTMLImageElement | null> => {
    const known = images.get(url)
    if (known) return known
    const loading = new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => resolve(null)
      img.src = url
    })
    images.set(url, loading)
    return loading
  }
  const stillPicture = async (url: string): Promise<Picture | null> => {
    const img = await loadImage(url)
    if (!img) return null
    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      draw: (target, x, y, w, h) => target.drawImage(img, x, y, w, h),
    }
  }

  /**
   * The transport's clock is the audio context's own time, the same clock the NLE preview reads:
   * picture and scheduled sound are two projections of one number, so they cannot drift.
   */
  const clock = new MasterTimelineClock()
  clock.setLimit(duration)
  /** Element-backed sound inputs, used only by the `file://` fallback engine. */
  const audioSourcesAt = (time: number): AudioSource[] => {
    const active: AudioSource[] = []
    for (const track of doc.tracks) {
      if (!trackAudible(doc, track)) continue
      for (const clip of track.clips) {
        if (time < clip.start || time >= clip.start + clip.duration) continue
        const gain = clipSoundGainAt(doc, track, clip, time)
        if (gain <= 0) continue
        active.push({
          key: `clip:${track.id}:${clip.id}`,
          url: urlOf(clip.src),
          sourceTime: clipSourceTime(clip, time - clip.start),
          volume: gain,
          rate: clipSpeed(clip),
          ...(clip.audioEffect ? { tone: clip.audioEffect } : {}),
        })
      }
      for (const item of track.items) {
        if (item.kind !== 'media' || !item.src) continue
        if (time < item.start || time >= item.start + item.duration) continue
        const volume = resolveOverlayVolume(item) * masterFadeGainAt(doc.settings, time, duration)
        if (volume <= 0) continue
        active.push({
          key: `overlay:${item.id}`,
          url: urlOf(item.src),
          sourceTime: (item.in ?? 0) + (time - item.start),
          volume,
          rate: 1,
        })
      }
    }
    return active
  }

  // Normalize/denoise sources for the element fallback decode on the first play; the WebAudio
  // graph decodes every sounding source into a buffer on mount (through `apply` below).
  const masteredUrls = new Set<string>()
  for (const track of doc.tracks) {
    for (const clip of track.clips) {
      const tone = clip.audioEffect
      if (tone && (tone.normalize === true || tone.denoise === true)) masteredUrls.add(urlOf(clip.src))
    }
  }

  /**
   * Sound runs through the same decoded-buffer graph the NLE preview and the exporter use. A
   * `file://` page cannot `fetch` its neighbour files, so only there the elements stay.
   */
  const audio: RealtimeAudioGraph | ElementAudioEngine =
    location.protocol === 'file:'
      ? new ElementAudioEngine(clock.context, clock, audioSourcesAt, masteredUrls)
      : new RealtimeAudioGraph(clock)
  if (audio instanceof RealtimeAudioGraph) audio.apply(doc, urlOf)

  let volume = 1
  let lastNonZeroVolume = 1
  const setVolume = (next: number): void => {
    const value = Math.min(1, Math.max(0, Number.isFinite(next) ? next : 1))
    volume = value
    if (value > 0) lastNonZeroVolume = value
    audio.setVolume(value)
    if (volumeSlider && Math.abs(Number(volumeSlider.value) - value) > 1e-4) {
      volumeSlider.value = String(value)
    }
    if (volumeButton) {
      volumeButton.textContent = value === 0 ? '🔇' : value < 0.5 ? '🔉' : '🔊'
      volumeButton.setAttribute('aria-label', value === 0 ? 'Unmute' : 'Mute')
      volumeButton.title = value === 0 ? 'Unmute' : 'Mute'
    }
  }
  if (volumeSlider) {
    volumeSlider.addEventListener('input', () => setVolume(Number(volumeSlider.value)))
    volumeSlider.addEventListener('change', () => setVolume(Number(volumeSlider.value)))
  }
  if (volumeButton) {
    volumeButton.addEventListener('click', () => {
      setVolume(volume === 0 ? lastNonZeroVolume || 1 : 0)
    })
  }
  setVolume(1)

  const videos = new VideoBank()
  const pictureOf = async (clip: RenderClip, local: number): Promise<Picture | null> => {
    if (clip.kind === 'audio' || clip.hidden) return null
    const url = urlOf(clip.path)
    if (clip.kind === 'image') return stillPicture(url)
    const sourceTime = clip.freeze ? clip.in : clipSourceTime(clip, local)
    return videos.frame(`clip:${clip.track}:${clip.start}:${clip.path}`, url, sourceTime, {
      playing: playing && !clip.freeze,
      rate: clipSpeed(clip),
    })
  }
  const overlayPictureOf = async (overlay: EditOverlay, local: number): Promise<Picture | null> => {
    if (overlay.kind !== 'media' || !overlay.src) return null
    const url = urlOf(overlay.src)
    if (isStill(overlay.src)) return stillPicture(url)
    return videos.frame(`overlay:${overlay.id}`, url, (overlay.in ?? 0) + local, {
      playing,
      rate: 1,
    })
  }

  // Motion components: load only the ids this document references, then host them in workers.
  const motionIds = new Set(
    doc.tracks.flatMap((track) =>
      track.items.flatMap((item) =>
        item.kind === 'motion' && item.componentId ? [item.componentId] : [],
      ),
    ),
  )
  const loadMotionComponents = async (): Promise<Record<string, MotionComponentSource>> => {
    const components: Record<string, MotionComponentSource> = {}
    await Promise.all(
      [...motionIds].map(async (id) => {
        const builtin = builtinMotionSource(id)
        if (builtin) {
          // Built-in components have no templates/<id>/ folder; their asset params name files in
          // the timeline bundle, so relative paths resolve against the page's own folder.
          components[id] = { ...builtin, assetBase: withPreview(new URL('./', baseUrl).href) }
          return
        }
        const base = new URL(`${id.split('/').map(encodeURIComponent).join('/')}/`, new URL('templates/', baseUrl)).href
        try {
          const [manifestResponse, codeResponse] = await Promise.all([
            fetch(withPreview(`${base}component.json`)),
            fetch(withPreview(`${base}component.js`)),
          ])
          if (!manifestResponse.ok || !codeResponse.ok) return
          const parsed = parseMotionComponentManifest(await manifestResponse.json())
          if (!parsed.manifest) return
          components[id] = {
            manifest: parsed.manifest,
            code: await codeResponse.text(),
            assetBase: withPreview(base),
          }
        } catch {
          /* Missing/unreadable component: overlay renders nothing; `check` reports it. */
        }
      }),
    )
    // The shared Three runtime is loaded only when a referenced component declares `three: true`.
    const needsThree = Object.values(components).some((source) => source.manifest.three === true)
    if (needsThree) {
      try {
        const response = await fetch(withPreview(new URL('../timeline-three.js', new URL('templates/', baseUrl)).href))
        if (response.ok) {
          const threeCode = await response.text()
          for (const source of Object.values(components)) {
            if (source.manifest.three === true) source.threeCode = threeCode
          }
        }
      } catch {
        /* Missing Three runtime: three components render nothing; check reports it. */
      }
    }
    return components
  }
  const motionComponents = motionIds.size > 0 ? loadMotionComponents() : Promise.resolve({})
  let motionHost: MotionHost | null = null
  const motionOf = async (overlay: EditOverlay, local: number): Promise<Picture | null> => {
    if (!motionHost) {
      const components = await motionComponents
      motionHost = new MotionHost({
        width: doc.settings.width,
        height: doc.settings.height,
        components,
        fontReader,
        allowFontFallback: true,
        onFailure: (info) => {
          if (info.kind === 'font-fallback') {
            showFontWarning(info.message)
            return
          }
          console.warn(`[motion] ${info.componentId} ${info.kind}: ${info.message}`)
        },
      })
      motionHost.prune(
        doc.tracks.flatMap((track) =>
          track.items.flatMap((item) => (item.kind === 'motion' ? [item.id] : [])),
        ),
      )
    }
    return motionHost.frame(
      {
        id: overlay.id,
        componentId: overlay.componentId,
        params: overlay.params,
        seed: overlay.seed,
      },
      local,
    )
  }

  let current = 0
  let playing = false
  /** Bumped on every play/pause so a start still waiting for buffers cannot start a newer stop. */
  let startToken = 0
  let chain: Promise<void> = Promise.resolve()
  /** True while the scrubber is being dragged: its thumb follows the pointer, not drawn frames. */
  let scrubbing = false
  /** The newest time asked to be drawn (play tick or scrubber); a fast stream coalesces to it. */
  let pendingTime: number | null = null
  let drawScheduled = false
  let lastHashWrite = 0
  /** Set when a scrub is released so the last drained frame writes the hash even inside its throttle. */
  let forceFinalHash = false

  const clampTime = (t: number): number => Math.min(Math.max(0, t), Math.max(0, duration - 1e-3))

  const writeHash = (t: number, force = false): void => {
    const now = performance.now()
    if (!force && now - lastHashWrite < (playing ? 450 : 150)) return
    lastHashWrite = now
    try {
      const next = `#t=${t.toFixed(2)}`
      if (location.hash !== next) history.replaceState(null, '', next)
    } catch {
      /* file:// pages in some browsers refuse history writes — the seek still happened */
    }
  }

  let lastLabelAt = 0
  const updateUi = (): void => {
    // While a scrub is still draining, the newest target owns the thumb; repainting it with an
    // older drawn frame would snap it back under the pointer.
    if (!scrubbing && (playing || pendingTime === null)) scrubber.value = String(current)
    const now = performance.now()
    if (playing && now - lastLabelAt < 100) return
    lastLabelAt = now
    timeLabel.textContent = `${current.toFixed(2)}s / ${duration.toFixed(2)}s · f${Math.round(current * fps)}`
  }

  const drawAt = async (t: number): Promise<void> => {
    const time = clampTime(t)
    if (!fontsSettled) {
      await loadFonts()
      fontsSettled = true
    }
    videos.beginFrame()
    try {
      await drawComposition({
        ctx,
        canvas,
        clips,
        overlays,
        time,
        pictureOf,
        overlayPictureOf,
        ...(motionIds.size > 0 ? { motionOf } : {}),
        fontFamilyOf: fontFallback ? timelineFontCss : loadedFontFamilyCss,
      })
    } finally {
      videos.endFrame()
    }
    current = time
    updateUi()
    const final = forceFinalHash && !playing && !scrubbing && pendingTime === null
    writeHash(time, final)
    if (final) forceFinalHash = false
  }

  const enqueue = (task: () => Promise<void>): Promise<void> => {
    chain = chain.then(task, task)
    return chain
  }

  /**
   * Draw the newest requested position, not every position passed through: a play tick and a
   * scrubber drag both only record their time, and the queued task takes the latest when free.
   */
  const scheduleDraw = (time: number): Promise<void> => {
    pendingTime = time
    if (drawScheduled) return chain
    drawScheduled = true
    return enqueue(async () => {
      try {
        while (pendingTime !== null) {
          const target = pendingTime
          pendingTime = null
          await drawAt(target)
        }
      } finally {
        drawScheduled = false
      }
    })
  }

  // A seek that settled (or a first frame that arrived) paints the newest paused position without
  // the scrubber having to wait for it on every drag move. A newer scrub target already queued is
  // left alone: it is newer than `current` and will ask for its own frame.
  videos.onFrameReady = () => {
    if (!playing && pendingTime === null) void scheduleDraw(current)
  }

  const stopPlay = (): void => {
    startToken += 1
    playing = false
    pendingTime = null
    audio.pause()
    videos.pauseAll()
    clock.pause()
    playButton.textContent = '▶'
    playButton.setAttribute('aria-label', 'Play')
    updateUi()
    writeHash(current, true)
  }

  const startPlay = (): void => {
    if (playing || duration <= 0) return
    scrubbing = false
    const from = current >= duration - 1e-3 ? 0 : current
    clock.seek(from)
    playing = true
    const token = ++startToken
    playButton.textContent = '⏸'
    playButton.setAttribute('aria-label', 'Pause')
    void (async () => {
      try {
        // Warm the sound before the transport moves: a cold decode must not eat the cut's head.
        await audio.prepare()
        if (!playing || token !== startToken) return
        await clock.play(PLAY_START_LEAD)
        if (!playing) {
          clock.pause()
          return
        }
        if (token !== startToken) return
        audio.play()
      } catch {
        if (token === startToken) stopPlay()
      }
    })()
  }

  // The clock is the transport: its frames draw the picture, and stopping at the cut's end (or on
  // a pause) is where playback unwinds.
  clock.subscribe((time, running) => {
    if (running) {
      void scheduleDraw(time)
      return
    }
    if (!playing) return
    // The clock stopped itself at the end of the cut; paint the last frame, then unwind.
    void scheduleDraw(time).then(() => stopPlay())
  })

  playButton.addEventListener('click', () => {
    if (playing) stopPlay()
    else startPlay()
  })
  /** Text entry keeps Space for typing — the transport takes it everywhere else. */
  const takesTypedSpace = (el: HTMLElement | null): boolean => {
    if (!el) return false
    if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true
    if (el.tagName !== 'INPUT') return false
    const type = (el as HTMLInputElement).type
    return type !== 'range' && type !== 'checkbox' && type !== 'radio' && type !== 'button'
  }
  document.addEventListener('keydown', (event) => {
    if (event.code !== 'Space' || event.repeat || event.defaultPrevented) return
    if (takesTypedSpace(event.target as HTMLElement | null)) return
    // A focused scrubber or button keeps Space for the transport: without this, Space on the
    // range input is swallowed by the input itself and the cut stops responding after a seek.
    event.preventDefault()
    if (playing) stopPlay()
    else startPlay()
  })
  const endScrub = (): void => {
    if (!scrubbing) return
    scrubbing = false
    updateUi()
    forceFinalHash = true
    if (!drawScheduled && pendingTime === null) {
      writeHash(current, true)
      forceFinalHash = false
    }
  }
  scrubber.addEventListener('pointerdown', () => {
    scrubbing = true
  })
  window.addEventListener('pointerup', endScrub)
  window.addEventListener('pointercancel', endScrub)
  scrubber.addEventListener('change', endScrub)
  scrubber.addEventListener('blur', endScrub)
  scrubber.addEventListener('input', () => {
    if (playing) stopPlay()
    scrubbing = true
    const time = Number(scrubber.value)
    void scheduleDraw(time)
    timeLabel.textContent = `${time.toFixed(2)}s / ${duration.toFixed(2)}s · f${Math.round(time * fps)}`
  })

  const seekFromHash = (): void => {
    const match = /(?:^|[#&])t=(\d+(?:\.\d+)?)/.exec(location.hash)
    if (!match) return
    const t = Number(match[1])
    if (Number.isFinite(t)) void enqueue(() => drawAt(t))
  }
  window.addEventListener('hashchange', fixHashListener)

  function fixHashListener(): void {
    seekFromHash()
  }

  // `?autoplay=1` starts playback once the first frame is on screen — what a card that mounts
  // this page on a press of its play button asks for. A browser that refuses still leaves the
  // play button in the bar.
  const autoplay = /^(1|true|yes)$/i.test(new URLSearchParams(location.search).get('autoplay') ?? '')
  const ready = enqueue(() => drawAt(0))
    .then(seekFromHash)
    .then(() => {
      if (autoplay) startPlay()
    })
    .catch(() => undefined)

  const handle: TimelineHandle = {
    doc,
    duration,
    fps,
    frameCount,
    get time() {
      return current
    },
    get playing() {
      return playing
    },
    get volume() {
      return volume
    },
    setVolume,
    applyFrame: (frame: number) => enqueue(() => drawAt(frame / fps)),
    seek: (seconds: number) => {
      const target = clampTime(seconds)
      if (playing) {
        clock.seek(target)
        audio.seek(target)
      }
      return enqueue(() => drawAt(target))
    },
    play: startPlay,
    pause: stopPlay,
  }
  window.__timeline = handle

  void ready
  document.documentElement.setAttribute('data-timeline-ready', '1')
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true })
  } else {
    boot()
  }
}
