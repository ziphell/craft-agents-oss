/**
 * AudioClipPlayer — the audio player for conversation blocks and the full-screen preview.
 *
 * A native `<audio>` element starts playing while the output device is still coming up: on the
 * first play after the device has been silent the opening moments can be lost, and a replay
 * (device already warm) sounds whole. This player decodes the clip and starts an
 * `AudioBufferSourceNode` a short lead ahead on the `AudioContext`'s own clock. That clock only
 * advances once the device is actually rendering, so the first sample cannot fall behind the
 * playhead — the same rule the timeline preview uses.
 *
 * The bytes are fetched from the same served URL as before; when they cannot be read or decoded
 * (a remote host without CORS, an unsupported codec), it falls back to a native `<audio controls>`
 * element so the clip stays playable.
 */

import * as React from 'react'
import { Loader2, Pause, Play, Volume2, VolumeX } from 'lucide-react'
import { cn } from '../../lib/utils'

/** How far ahead of the context's "now" the first source is anchored, in seconds. */
const START_LEAD = 0.05

let sharedAudioContext: AudioContext | null = null

/** One context for every clip player; a second one would fight it for the same output device. */
function audioContext(): AudioContext | null {
  if (sharedAudioContext) return sharedAudioContext
  if (typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  try {
    sharedAudioContext = new Ctor()
    return sharedAudioContext
  } catch {
    return null
  }
}

function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return `${minutes}:${String(rest).padStart(2, '0')}`
}

export interface AudioClipPlayerProps {
  /** The served URL of the clip (`mediaUrl(path)`, or a public https address). */
  src: string
  className?: string
  /** Where playback starts, in seconds. Read once on mount. */
  initialTime?: number
  /** Play/pause flips, so a host can keep the player mounted while it plays. */
  onPlayingChange?: (playing: boolean) => void
  /** The place the clip is at when paused, seeked, finished (0) or removed. */
  onTimeChange?: (seconds: number) => void
}

export function AudioClipPlayer({
  src,
  className,
  initialTime = 0,
  onPlayingChange,
  onTimeChange,
}: AudioClipPlayerProps) {
  const [loading, setLoading] = React.useState(true)
  const [failed, setFailed] = React.useState(false)
  const [playing, setPlaying] = React.useState(false)
  const [position, setPosition] = React.useState(initialTime)
  const [duration, setDuration] = React.useState(0)
  const [muted, setMuted] = React.useState(false)
  const [dragPosition, setDragPosition] = React.useState<number | null>(null)

  const bufferRef = React.useRef<AudioBuffer | null>(null)
  const durationRef = React.useRef(0)
  const positionRef = React.useRef(initialTime)
  const playingRef = React.useRef(false)
  const endedRef = React.useRef(false)
  const mutedRef = React.useRef(false)
  const dragRef = React.useRef<number | null>(null)
  const sourceRef = React.useRef<AudioBufferSourceNode | null>(null)
  const gainRef = React.useRef<GainNode | null>(null)
  const startedAtRef = React.useRef(0)
  const offsetRef = React.useRef(0)
  const rafRef = React.useRef<number | null>(null)
  const intentRef = React.useRef(0)
  const mountedRef = React.useRef(true)
  const initialTimeRef = React.useRef(initialTime)

  const onPlayingChangeRef = React.useRef(onPlayingChange)
  onPlayingChangeRef.current = onPlayingChange
  const onTimeChangeRef = React.useRef(onTimeChange)
  onTimeChangeRef.current = onTimeChange

  const setPlayingState = (next: boolean) => {
    playingRef.current = next
    setPlaying(next)
    onPlayingChangeRef.current?.(next)
  }

  const cancelTicker = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }

  /** The moment the clip is at right now (context clock while playing, stored place otherwise). */
  const currentTimeOf = (): number => {
    if (!playingRef.current) return positionRef.current
    const ctx = audioContext()
    if (!ctx) return positionRef.current
    const elapsed = Math.max(0, ctx.currentTime - startedAtRef.current)
    return Math.min(durationRef.current, offsetRef.current + elapsed)
  }

  const stopSource = () => {
    const source = sourceRef.current
    sourceRef.current = null
    if (!source) return
    source.onended = null
    try {
      source.stop()
    } catch {
      // Already ended on its own.
    }
    source.disconnect()
  }

  const ensureGain = (ctx: AudioContext): GainNode => {
    if (!gainRef.current) {
      const gain = ctx.createGain()
      gain.gain.value = mutedRef.current ? 0 : 1
      gain.connect(ctx.destination)
      gainRef.current = gain
    }
    return gainRef.current
  }

  const tick = () => {
    if (!playingRef.current) return
    const next = currentTimeOf()
    if (next >= durationRef.current - 1e-3) {
      finishAtEnd()
      return
    }
    if (Math.abs(next - positionRef.current) >= 0.05) {
      positionRef.current = next
      setPosition(next)
    }
    rafRef.current = requestAnimationFrame(tick)
  }

  /** Start (or restart) the source at `offset`, anchored to the context clock with a lead. */
  const beginAt = async (offset: number, intent: number) => {
    const buffer = bufferRef.current
    const ctx = audioContext()
    if (!buffer || !ctx) {
      setFailed(true)
      return
    }
    stopSource()
    cancelTicker()
    if (ctx.state !== 'running') {
      try {
        await ctx.resume()
      } catch {
        if (intent === intentRef.current && mountedRef.current) {
          setPlayingState(false)
          setFailed(true)
        }
        return
      }
    }
    // A pause, seek or unmount may have landed while the context was resuming.
    if (intent !== intentRef.current || !mountedRef.current || bufferRef.current !== buffer) return

    const gain = ensureGain(ctx)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(gain)
    const startAt = ctx.currentTime + START_LEAD
    const safeOffset = Math.min(Math.max(0, offset), Math.max(0, buffer.duration - 0.001))
    source.start(startAt, safeOffset)
    source.onended = () => {
      if (sourceRef.current === source) finishAtEnd()
    }
    sourceRef.current = source
    startedAtRef.current = startAt
    offsetRef.current = safeOffset
    positionRef.current = safeOffset
    endedRef.current = false
    setPosition(safeOffset)
    setPlayingState(true)
    rafRef.current = requestAnimationFrame(tick)
  }

  function finishAtEnd() {
    if (!playingRef.current) return
    stopSource()
    cancelTicker()
    endedRef.current = true
    positionRef.current = durationRef.current
    setPosition(durationRef.current)
    setPlayingState(false)
    onTimeChangeRef.current?.(0)
  }

  const pause = () => {
    if (!playingRef.current) return
    intentRef.current += 1
    const at = Math.min(currentTimeOf(), durationRef.current)
    stopSource()
    cancelTicker()
    endedRef.current = false
    positionRef.current = at
    setPosition(at)
    setPlayingState(false)
    onTimeChangeRef.current?.(at)
  }

  const seekTo = (seconds: number) => {
    if (durationRef.current <= 0) return
    const target = Math.min(Math.max(0, seconds), Math.max(0, durationRef.current - 0.001))
    endedRef.current = false
    if (playingRef.current) {
      const intent = ++intentRef.current
      offsetRef.current = target
      positionRef.current = target
      setPosition(target)
      void beginAt(target, intent)
      return
    }
    positionRef.current = target
    setPosition(target)
    onTimeChangeRef.current?.(target)
  }

  const togglePlay = () => {
    if (playingRef.current) {
      pause()
      return
    }
    if (!bufferRef.current) return
    let from = positionRef.current
    if (!(from > 0 && from < durationRef.current - 0.05)) from = 0
    void beginAt(from, ++intentRef.current)
  }

  const toggleMute = () => {
    const next = !mutedRef.current
    mutedRef.current = next
    setMuted(next)
    const ctx = audioContext()
    const gain = gainRef.current
    if (ctx && gain) {
      const now = ctx.currentTime
      gain.gain.cancelScheduledValues(now)
      gain.gain.setValueAtTime(gain.gain.value, now)
      gain.gain.linearRampToValueAtTime(next ? 0 : 1, now + 0.02)
    }
  }

  // Decode the clip once: the buffer is what lets playback anchor to the audio clock.
  React.useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    bufferRef.current = null
    durationRef.current = 0
    endedRef.current = false
    positionRef.current = initialTimeRef.current
    setLoading(true)
    setFailed(false)
    setDuration(0)
    setPosition(initialTimeRef.current)
    void (async () => {
      try {
        const response = await fetch(src, { signal: controller.signal })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const bytes = await response.arrayBuffer()
        const ctx = audioContext()
        if (!ctx) throw new Error('AudioContext is not available')
        const buffer = await ctx.decodeAudioData(bytes)
        if (cancelled) return
        bufferRef.current = buffer
        durationRef.current = buffer.duration
        // A place a breath from the start or the end is the start, like any player.
        const remembered = Math.max(0, initialTimeRef.current)
        const start =
          remembered >= 0.5 && remembered < buffer.duration - 0.25 ? remembered : 0
        positionRef.current = start
        setDuration(buffer.duration)
        setPosition(start)
        setLoading(false)
      } catch (error) {
        if (cancelled) return
        if ((error as { name?: string } | null)?.name === 'AbortError') return
        setLoading(false)
        setFailed(true)
      }
    })()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [src])

  // Stop the sound and leave the place behind when the player goes away.
  React.useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      intentRef.current += 1
      const wasPlaying = playingRef.current
      const at = currentTimeOf()
      stopSource()
      cancelTicker()
      playingRef.current = false
      if (durationRef.current > 0) {
        if (endedRef.current) onTimeChangeRef.current?.(0)
        else if (wasPlaying) onTimeChangeRef.current?.(Math.min(at, durationRef.current))
        else if (positionRef.current > 0) onTimeChangeRef.current?.(positionRef.current)
      }
      gainRef.current?.disconnect()
      gainRef.current = null
    }
  }, [])

  const commitScrub = () => {
    const value = dragRef.current
    if (value === null) return
    dragRef.current = null
    setDragPosition(null)
    seekTo(value)
  }
  const commitScrubRef = React.useRef(commitScrub)
  commitScrubRef.current = commitScrub

  React.useEffect(() => {
    if (dragPosition === null) return
    const finish = () => commitScrubRef.current()
    window.addEventListener('pointerup', finish, { once: true })
    window.addEventListener('pointercancel', finish, { once: true })
    return () => {
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
    }
  }, [dragPosition])

  if (failed) {
    // A source this browser will not decode into a buffer may still play as a plain element.
    return (
      <audio
        src={src}
        controls
        controlsList="nodownload noremoteplayback"
        preload="metadata"
        className={cn('w-full', className)}
        onPlay={() => onPlayingChangeRef.current?.(true)}
        onPause={() => onPlayingChangeRef.current?.(false)}
        onEnded={() => onPlayingChangeRef.current?.(false)}
      />
    )
  }

  const shown = dragPosition ?? position
  return (
    <div className={cn('flex w-full items-center gap-2.5', className)}>
      <button
        type="button"
        onClick={togglePlay}
        disabled={loading}
        aria-label={playing ? 'Pause' : 'Play'}
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
          'bg-primary text-primary-foreground transition-opacity hover:opacity-90',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
        )}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : playing ? (
          <Pause className="h-4 w-4" />
        ) : (
          <Play className="h-4 w-4 translate-x-[1px]" />
        )}
      </button>
      <div className="min-w-0 flex-1">
        <input
          type="range"
          min={0}
          max={Math.max(duration, 0.01)}
          step={0.01}
          value={Math.min(shown, Math.max(duration, 0.01))}
          disabled={loading || duration <= 0}
          aria-label="Seek"
          onChange={(event) => {
            const value = Number(event.target.value)
            dragRef.current = value
            setDragPosition(value)
          }}
          onKeyUp={() => commitScrubRef.current()}
          onBlur={() => commitScrubRef.current()}
          className="block w-full cursor-pointer accent-primary disabled:cursor-default disabled:opacity-50"
        />
        <div className="mt-0.5 flex items-center justify-between text-[11px] tabular-nums text-muted-foreground">
          <span>
            {formatClock(shown)} / {formatClock(duration)}
          </span>
        </div>
      </div>
      <button
        type="button"
        onClick={toggleMute}
        aria-label={muted ? 'Unmute' : 'Mute'}
        className={cn(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground',
          'transition-colors hover:bg-muted hover:text-foreground',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        )}
      >
        {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      </button>
    </div>
  )
}
