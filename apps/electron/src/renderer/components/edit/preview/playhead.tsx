/**
 * The playhead as a tiny external store, so moving it does not re-render the whole editor.
 *
 * The preview stage, the transport timecode and the timeline marker subscribe to this store and
 * update every frame; `EditSurface` only re-renders at a low rate for the panels that show
 * playhead-derived values (inspector sliders, split state), so scrubbing and playback stay smooth
 * even with the full editor mounted.
 */

import * as React from 'react'
import { PreviewStage, type PreviewStageProps } from './stage'

export interface PlayheadStore {
  get(): number
  set(value: number): void
  subscribe(listener: () => void): () => void
}

export function createPlayheadStore(initial = 0): PlayheadStore {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set(next: number) {
      if (next === value) return
      value = next
      for (const listener of listeners) listener()
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

export function timecode(seconds: number, fps: number): string {
  const rate = Math.max(1, Math.round(fps) || 1)
  const total = Math.max(0, seconds)
  const whole = Math.floor(total)
  const frames = Math.min(rate - 1, Math.floor((total - whole) * rate))
  const hours = Math.floor(whole / 3600)
  const minutes = Math.floor((whole % 3600) / 60)
  const secs = whole % 60
  return [hours, minutes, secs, frames]
    .map((value) => String(value).padStart(2, '0'))
    .join(':')
}

/** The preview canvas, repainted on the store's every change. */
export function PlayheadPreviewStage({
  playhead,
  ...props
}: Omit<PreviewStageProps, 'time'> & { playhead: PlayheadStore }) {
  const time = React.useSyncExternalStore(playhead.subscribe, playhead.get)
  return <PreviewStage {...props} time={time} />
}

export function PlayheadTimecode({
  playhead,
  fps,
  className,
}: {
  playhead: PlayheadStore
  fps: number
  className?: string
}) {
  const time = React.useSyncExternalStore(playhead.subscribe, playhead.get)
  return <span className={className}>{timecode(time, fps)}</span>
}

/** The timeline's line + draggable head, following the store without re-rendering its parent. */
export function PlayheadMarker({
  playhead,
  pxPerSecond,
  total,
  label,
  onPointerDown,
}: {
  playhead: PlayheadStore
  pxPerSecond: number
  total: number
  label: string
  onPointerDown: (event: React.PointerEvent<HTMLElement>) => void
}) {
  const time = React.useSyncExternalStore(playhead.subscribe, playhead.get)
  return (
    <div
      className="group pointer-events-none absolute bottom-0 left-0 top-0 z-20 w-0 will-change-transform"
      style={{ transform: `translate3d(calc(0.375rem + ${time * pxPerSecond}px), 0, 0)` }}
    >
      {/* The whole line is the grab surface, not just the 10px head: pressing it anywhere
          starts a scrub, so moving the playhead never needs a second press. */}
      <div
        className="pointer-events-auto absolute bottom-0 left-0 top-0 w-2 -translate-x-1/2 cursor-ew-resize active:cursor-ew-resize"
        onPointerDown={onPointerDown}
      />
      <div className="pointer-events-none absolute bottom-0 left-0 top-2.5 w-[2px] -translate-x-1/2 bg-foreground" />
      {/* The head is in flow and sticky so it stays on the ruler row while the tracks scroll
          vertically; the line above still spans the whole stack. */}
      <div
        role="slider"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={Math.round(total * 100) / 100}
        aria-valuenow={Math.round(time * 100) / 100}
        tabIndex={0}
        className="pointer-events-auto sticky top-0 h-3.5 w-2.5 -translate-x-1/2 cursor-ew-resize rounded-b-sm rounded-t-[2px] bg-foreground ring-1 ring-background/60 hover:brightness-110 active:cursor-ew-resize"
        onPointerDown={onPointerDown}
      />
    </div>
  )
}
