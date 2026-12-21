/**
 * The timeline's one clock — `AudioContext.currentTime`, ported from OpenReel's
 * `MasterTimelineClock`.
 *
 * A preview has two things that must agree: the picture under the playhead and the sound that is
 * already scheduled. Wall-clock RAF time and the audio context drift apart, so the audio clock is
 * the truth here: every frame asks this class, and the audio graph schedules against the same
 * `currentTime`. Pausing stores the moment; seeking resets it; nobody else keeps a second time.
 *
 * The clock is deliberately tiny: play / pause / seek / subscribe. Duration is a limit, not a
 * property — the document owns it, the clock only stops at it.
 *
 * `play(lead)` starts the transport a short lead ahead of now (see `PLAY_START_LEAD`): sources are
 * scheduled at that anchor, so the first buffer has a scheduling margin instead of starting in the
 * same tick the clock reads. While the lead runs, `time` holds at the starting moment.
 */

export type ClockListener = (time: number, playing: boolean) => void

/**
 * How far ahead of the request the transport anchors its first step, in seconds.
 *
 * A `AudioBufferSourceNode.start()` at the exact `currentTime` of a timer callback can already be
 * late by the callback's own latency; a short lead absorbs that without being heard as a delay.
 */
export const PLAY_START_LEAD = 0.05

export class MasterTimelineClock {
  readonly context: AudioContext
  private offset = 0
  private startedAt = 0
  private running = false
  private limit = Number.POSITIVE_INFINITY
  private listeners = new Set<ClockListener>()
  private frame = 0

  constructor(context?: AudioContext) {
    this.context = context ?? new AudioContext()
  }

  /** The moment the timeline is at, in seconds. */
  get time(): number {
    if (!this.running) return this.offset
    const elapsed = Math.max(0, this.context.currentTime - this.startedAt)
    return Math.min(this.limit, this.offset + elapsed)
  }

  get playing(): boolean {
    return this.running
  }

  /** Where the clock stops — the cut's own duration. */
  setLimit(seconds: number): void {
    this.limit = Math.max(0.1, seconds)
  }

  /**
   * The audio context moment at which the timeline reaches `timelineTime`, while running.
   *
   * Scheduling against this rather than `context.currentTime` keeps sources anchored to the same
   * start moment as the transport — including the lead before the clock's first step.
   */
  contextTimeOf(timelineTime: number): number {
    if (!this.running) return this.context.currentTime
    return this.startedAt + (timelineTime - this.offset)
  }

  async play(leadSeconds = 0): Promise<void> {
    if (this.running) return
    if (this.context.state === 'suspended') await this.context.resume()
    // Replaying from the very end starts over, like every player.
    if (this.offset >= this.limit - 1e-6) this.offset = 0
    this.startedAt = this.context.currentTime + Math.max(0, leadSeconds)
    this.running = true
    this.emit()
    this.tick()
  }

  pause(): void {
    if (!this.running) return
    this.offset = this.time
    this.running = false
    cancelAnimationFrame(this.frame)
    this.emit()
  }

  seek(seconds: number): void {
    this.offset = Math.min(this.limit, Math.max(0, seconds))
    this.startedAt = this.context.currentTime
    this.emit()
  }

  /** Listeners are told the time every frame while playing, and on every state change. */
  subscribe(listener: ClockListener): () => void {
    this.listeners.add(listener)
    listener(this.time, this.running)
    return () => this.listeners.delete(listener)
  }

  private emit(): void {
    for (const listener of this.listeners) listener(this.time, this.running)
  }

  private tick = (): void => {
    if (!this.running) return
    if (this.time >= this.limit - 1e-6) {
      this.offset = this.limit
      this.running = false
      this.emit()
      return
    }
    this.emit()
    this.frame = requestAnimationFrame(this.tick)
  }
}
