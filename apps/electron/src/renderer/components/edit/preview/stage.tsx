/**
 * The player's picture — a canvas that paints the composition, not a stack of DOM elements.
 *
 * This is the preview half of the same painter the exporter uses (`canvas-compositor`): at each
 * moment it asks the shared code to draw the picture under the playhead, its transition and the
 * overlays, with frames coming from hidden media elements (`frame-source`). Because the moment is
 * read from `MasterTimelineClock`, pausing on a timestamp shows the frame the file will contain.
 *
 * Overlays are still selectable: a click is turned into composition coordinates and tested against
 * each overlay's box, topmost first. The selection is outlined on the canvas.
 */

import * as React from 'react'
import {
  overlaysAt,
  resolveOverlayBox,
  type EditOverlay,
  type OverlayBox,
} from '@craft-agent/shared/timeline/overlay'
import type { EditDocument } from '@craft-agent/shared/timeline/document'
import {
  drawComposition,
  type MotionFrameSource,
  type Picture,
  type RenderClip,
} from '@craft-agent/shared/timeline/canvas-compositor'
import { renderClipsOf, renderItemsOf } from '@craft-agent/shared/timeline/render-clips'
import { FrameSourcePool } from './frame-source'
import {
  NO_GUIDES,
  resizeBox,
  sameGuides,
  snapBox,
  snapResizeBox,
  type DragMode,
  type SnapGuides,
  type SnapTargets,
} from './geometry'

export interface PreviewStageProps {
  doc: EditDocument
  /** Timeline seconds, read from the master clock. */
  time: number
  playing: boolean
  /** Project-relative source → playable URL. */
  urlOf: (src: string) => string | null
  selectedOverlay: string | null
  /** Every selected overlay, for outlining a multi-selection on the picture. */
  selectedOverlays?: readonly string[]
  onSelectOverlay: (id: string | null) => void
  /** Motion component frames, when the surface hosts them. */
  motionOf?: MotionFrameSource
  /**
   * CSS family resolver for project fonts: the loaded FontFace alias once `ensureTimelineFonts`
   * succeeded, or the catalog family while previewing with a warning.
   */
  fontFamilyOf?: (family: string | undefined) => string
  /** A box being dragged on the picture: published live, committed when the gesture ends. */
  onOverlayBox?: (id: string, box: OverlayBox) => void
  onOverlayBoxEnd?: () => void
  /** Escape during a picture drag: revert the live preview to where the gesture began. */
  onOverlayDragCancel?: () => void
  /** Composition guides over the picture (thirds, safe frames). Preview only, never exported. */
  showGuides?: boolean
  /** The editor's snap toggle; off means drags never snap (Alt still suspends it per gesture). */
  snap?: boolean
  /** Called with a message when a frame cannot be painted, and null once it paints again. */
  onRenderError?: (message: string | null) => void
  /** Cmd/Ctrl-click on a layer toggles it in or out of the multi-selection. */
  onToggleOverlay?: (id: string) => void
  /** Double-click on a text layer asks the editor to open its words. */
  onEditOverlayText?: (id: string) => void
  /** Right-click on a layer opens its context menu. */
  onOverlayContextMenu?: (overlay: EditOverlay, event: React.MouseEvent<HTMLCanvasElement>) => void
  /** Eyedropper: a click on the picture reports the colour under it instead of touching layers. */
  pickingColor?: boolean
  onPickColor?: (hex: string) => void
}

/** How close (in display pixels) a pointer must be to an edge to grab it. */
const HANDLE_PX = 9

/** How close (in display pixels) a dragged edge must be to a guide before it snaps. */
const SNAP_PX = 8

/** Which handle (or the body) the pointer is on, in normalized coordinates. */
function modeAt(box: OverlayBox, x: number, y: number, width: number, height: number): DragMode | null {
  const px = HANDLE_PX / Math.max(1, width)
  const py = HANDLE_PX / Math.max(1, height)
  const left = box.x
  const right = box.x + box.w
  const top = box.y
  const bottom = box.y + box.h
  if (x < left - px || x > right + px || y < top - py || y > bottom + py) return null
  const vertical = Math.abs(y - top) <= py ? 'n' : Math.abs(y - bottom) <= py ? 's' : ''
  const horizontal = Math.abs(x - left) <= px ? 'w' : Math.abs(x - right) <= px ? 'e' : ''
  if (vertical && horizontal) return `${vertical}${horizontal}` as DragMode
  if (vertical) return vertical
  if (horizontal) return horizontal
  return x >= left && x <= right && y >= top && y <= bottom ? 'move' : null
}

const CURSORS: Record<DragMode, string> = {
  move: 'move',
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  nw: 'nwse-resize',
  se: 'nwse-resize',
}

export function PreviewStage({
  doc,
  time,
  playing,
  urlOf,
  selectedOverlay,
  selectedOverlays,
  onSelectOverlay,
  motionOf,
  onOverlayBox,
  onOverlayBoxEnd,
  onOverlayDragCancel,
  fontFamilyOf,
  showGuides,
  snap = true,
  onRenderError,
  onToggleOverlay,
  onEditOverlayText,
  onOverlayContextMenu,
  pickingColor,
  onPickColor,
}: PreviewStageProps) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null)
  const hostRef = React.useRef<HTMLDivElement | null>(null)
  const poolRef = React.useRef<FrameSourcePool | null>(null)
  /** Bumped when a source finishes decoding, so a paused frame is painted once it exists. */
  const [ready, bump] = React.useReducer((value: number) => value + 1, 0)
  /**
   * The newest draw waiting to run. Draws are serialized so a slow async frame (a motion worker or
   * a source still loading) can never paint over a newer moment, and a fast drag coalesces to the
   * latest moment instead of queueing every pointer move.
   */
  const drawRef = React.useRef<(() => Promise<void>) | null>(null)
  const drawingRef = React.useRef(false)
  /** Derived document views change only with `doc`, not with the playhead. */
  const clips = React.useMemo(() => renderClipsOf(doc), [doc])
  const overlays = React.useMemo(() => renderItemsOf(doc), [doc])
  const items = React.useMemo(() => renderItemsOf(doc), [doc])
  /** Layers on a locked track: selectable to inspect, but never dragged, resized or given handles. */
  const lockedIds = React.useMemo(() => {
    const ids = new Set<string>()
    for (const track of doc.tracks) {
      if (!track.locked) continue
      for (const item of track.items) ids.add(item.id)
    }
    return ids
  }, [doc])
  const drag = React.useRef<{
    id: string
    mode: DragMode
    x: number
    y: number
    box: OverlayBox
    /** Every box moved by this gesture: a free drag moves the visible selection as one group. */
    group: Array<{ id: string; box: OverlayBox }>
    width: number
    height: number
    /** The media source's own shape, for a locked resize; undefined for text. */
    aspect?: number
    /** Removes the Escape listener when the gesture ends. */
    detach: () => void
  } | null>(null)
  const [cursor, setCursor] = React.useState('default')
  /** Lines the box being dragged has snapped to, painted until the pointer is released. */
  const [guides, setGuides] = React.useState<SnapGuides>(NO_GUIDES)
  /** Last reported paint failure, so a steady stream of good frames does not re-report null. */
  const renderErrorRef = React.useRef<string | null>(null)

  // Layout effects: the pool exists before the first draw, and a resent canvas (after a size
  // change clears its bitmap) is repainted before the browser paints the empty frame.
  React.useLayoutEffect(() => {
    const host = hostRef.current
    if (!host) return
    const pool = new FrameSourcePool(host, bump)
    poolRef.current = pool
    return () => {
      pool.dispose()
      poolRef.current = null
    }
  }, [])

  React.useLayoutEffect(() => {
    const canvas = canvasRef.current
    const pool = poolRef.current
    if (!canvas || !pool) return
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) return

    const pictureOf = (clip: RenderClip, local: number): Picture | null => {
      const url = urlOf(clip.path)
      return url ? pool.picture(clip, local, url) : null
    }
    const overlayPictureOf = (overlay: EditOverlay, local: number): Picture | null => {
      if (!overlay.src) return null
      const url = urlOf(overlay.src)
      return url ? pool.overlayPicture(overlay, local, url) : null
    }

    drawRef.current = async () => {
      pool.setPlaying(playing)
      try {
        await drawComposition({
          ctx,
          canvas,
          clips,
          overlays,
          time,
          pictureOf,
          overlayPictureOf,
          ...(motionOf ? { motionOf } : {}),
          ...(fontFamilyOf ? { fontFamilyOf } : {}),
        })
        if (showGuides) drawFrameGuides(ctx, canvas)
        const outlined =
          selectedOverlays && selectedOverlays.length > 0
            ? selectedOverlays
            : selectedOverlay
              ? [selectedOverlay]
              : []
        drawSelection(ctx, canvas, items, time, outlined, selectedOverlay, lockedIds)
        drawSnapGuides(ctx, canvas, guides)
        if (renderErrorRef.current !== null) {
          renderErrorRef.current = null
          onRenderError?.(null)
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (renderErrorRef.current !== message) {
          renderErrorRef.current = message
          onRenderError?.(message)
        }
      } finally {
        pool.finish()
      }
    }
    if (drawingRef.current) return
    drawingRef.current = true
    void (async () => {
      try {
        while (drawRef.current) {
          const task = drawRef.current
          drawRef.current = null
          await task()
        }
      } finally {
        drawingRef.current = false
      }
    })()
  }, [doc, clips, overlays, items, time, playing, urlOf, selectedOverlay, selectedOverlays, ready, motionOf, fontFamilyOf, showGuides, guides, onRenderError, lockedIds])

  /** The selected overlay, when it is actually on screen at this moment. */
  const activeSelected = React.useMemo(() => {
    if (!selectedOverlay) return null
    const overlay = items.find((item) => item.id === selectedOverlay)
    if (!overlay) return null
    if (time < overlay.start || time >= overlay.start + overlay.duration) return null
    return overlay
  }, [items, selectedOverlay, time])

  /**
   * Lines a drag snaps to: the frame edges and centre, the composition guides while they are on,
   * and the other boxes on screen — never the boxes being dragged.
   */
  const snapTargetsFor = (ids: readonly string[]): SnapTargets => {
    const ignored = new Set(ids)
    const x = [0, 0.5, 1]
    const y = [0, 0.5, 1]
    if (showGuides) {
      for (const fraction of [1 / 3, 2 / 3]) {
        x.push(fraction)
        y.push(fraction)
      }
      for (const inset of [0.05, 0.1]) {
        x.push(inset, 1 - inset)
        y.push(inset, 1 - inset)
      }
    }
    for (const overlay of overlaysAt(overlays, time)) {
      if (ignored.has(overlay.id)) continue
      const box = resolveOverlayBox(overlay)
      x.push(box.x, box.x + box.w / 2, box.x + box.w)
      y.push(box.y, box.y + box.h / 2, box.y + box.h)
    }
    return { x, y }
  }

  const pointOf = (
    event: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>,
  ) => {
    const rect = event.currentTarget.getBoundingClientRect()
    return {
      rect,
      x: rect.width ? (event.clientX - rect.left) / rect.width : 0,
      y: rect.height ? (event.clientY - rect.top) / rect.height : 0,
    }
  }

  /** The topmost overlay under a composition point, if any. */
  const overlayAt = (x: number, y: number): EditOverlay | null => {
    const stack = overlaysAt(overlays, time)
    for (let index = stack.length - 1; index >= 0; index -= 1) {
      const overlay = stack[index]!
      const box = resolveOverlayBox(overlay)
      if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) return overlay
    }
    return null
  }

  /** The boxes a drag moves: a free drag moves the whole visible selection as one group. */
  const dragGroupFor = (
    primary: EditOverlay,
    primaryBox: OverlayBox,
    mode: DragMode,
  ): Array<{ id: string; box: OverlayBox }> => {
    if (mode !== 'move' || !selectedOverlays || selectedOverlays.length === 0) {
      return [{ id: primary.id, box: primaryBox }]
    }
    const ids = new Set(selectedOverlays)
    ids.add(primary.id)
    const active = new Map(overlaysAt(overlays, time).map((overlay) => [overlay.id, overlay]))
    const group: Array<{ id: string; box: OverlayBox }> = []
    for (const id of ids) {
      if (lockedIds.has(id)) continue
      const overlay = active.get(id)
      if (!overlay) continue
      group.push({ id, box: id === primary.id ? primaryBox : resolveOverlayBox(overlay) })
    }
    return group.length > 0 ? group : [{ id: primary.id, box: primaryBox }]
  }

  const startDrag = (
    overlay: EditOverlay,
    mode: DragMode,
    event: React.PointerEvent<HTMLCanvasElement>,
    rect: DOMRect,
    box: OverlayBox,
    groupBoxes?: Array<{ id: string; box: OverlayBox }>,
  ) => {
    if (lockedIds.has(overlay.id)) return
    event.currentTarget.setPointerCapture(event.pointerId)
    setGuides(NO_GUIDES)
    const canvas = event.currentTarget
    const pointerId = event.pointerId
    const group =
      groupBoxes?.filter((entry) => !lockedIds.has(entry.id)) ??
      dragGroupFor(overlay, box, mode)
    const detach = () => window.removeEventListener('keydown', onEscape, true)
    function onEscape(keyEvent: KeyboardEvent) {
      if (keyEvent.key !== 'Escape') return
      keyEvent.preventDefault()
      keyEvent.stopPropagation()
      drag.current = null
      detach()
      setGuides(NO_GUIDES)
      if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId)
      onOverlayDragCancel?.()
    }
    window.addEventListener('keydown', onEscape, true)
    // A picture-in-picture resizes around its material's shape; a text box is free.
    const mediaUrl =
      overlay.kind === 'media' && overlay.src ? urlOf(overlay.src) : null
    drag.current = {
      id: overlay.id,
      mode,
      x: event.clientX,
      y: event.clientY,
      box,
      group: group.length > 0 ? group : [{ id: overlay.id, box }],
      width: rect.width,
      height: rect.height,
      ...(mediaUrl ? { aspect: poolRef.current?.aspectOf(mediaUrl) ?? undefined } : {}),
      detach,
    }
    event.preventDefault()
  }

  const pointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return
    const { rect, x, y } = pointOf(event)
    if (!rect.width || !rect.height) return
    // Eyedropper: sample what is painted under the pointer, without selecting or dragging a layer.
    if (pickingColor && onPickColor) {
      event.preventDefault()
      const canvas = event.currentTarget
      const ctx = canvas.getContext('2d')
      const px = Math.min(canvas.width - 1, Math.max(0, Math.floor(x * canvas.width)))
      const py = Math.min(canvas.height - 1, Math.max(0, Math.floor(y * canvas.height)))
      const data = ctx?.getImageData(px, py, 1, 1).data
      if (data) {
        const hex = `#${[data[0], data[1], data[2]].map((c) => (c ?? 0).toString(16).padStart(2, '0')).join('')}`
        onPickColor(hex)
      }
      return
    }
    const overlayUnder = overlayAt(x, y)
    // Cmd/Ctrl-click toggles a layer in the selection, the same chord the timeline lanes use.
    if ((event.metaKey || event.ctrlKey) && onToggleOverlay && overlayUnder) {
      event.preventDefault()
      onToggleOverlay(overlayUnder.id)
      return
    }
    // A selected box is grabbable: its body moves it, its eight edges resize it.
    if (activeSelected && onOverlayBox && !lockedIds.has(activeSelected.id)) {
      const box = resolveOverlayBox(activeSelected)
      const mode = modeAt(box, x, y, rect.width, rect.height)
      if (mode) {
        startDrag(activeSelected, mode, event, rect, box)
        return
      }
    }
    // Otherwise the topmost box under the pointer is selected — and, because a press-and-drag is
    // one gesture in an NLE, starts moving in the same press even when it was not selected yet.
    if (overlayUnder) {
      const inSelection = (selectedOverlays ?? []).includes(overlayUnder.id)
      if (!inSelection) onSelectOverlay(overlayUnder.id)
      if (onOverlayBox && !lockedIds.has(overlayUnder.id)) {
        const box = resolveOverlayBox(overlayUnder)
        // A newly picked layer drags alone; a layer already in a multi-selection drags the group.
        startDrag(
          overlayUnder,
          'move',
          event,
          rect,
          box,
          inSelection ? undefined : [{ id: overlayUnder.id, box }],
        )
      }
      return
    }
    onSelectOverlay(null)
  }

  const pointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const held = drag.current
    if (!held) {
      const { rect, x, y } = pointOf(event)
      let nextCursor = 'default'
      if (activeSelected && !lockedIds.has(activeSelected.id)) {
        const mode = modeAt(resolveOverlayBox(activeSelected), x, y, rect.width, rect.height)
        if (mode) nextCursor = CURSORS[mode]
      }
      if (nextCursor === 'default') {
        const hovered = overlayAt(x, y)
        if (hovered && !lockedIds.has(hovered.id)) nextCursor = 'move'
      }
      if (nextCursor !== cursor) setCursor(nextCursor)
      return
    }
    const dx = (event.clientX - held.x) / Math.max(1, held.width)
    const dy = (event.clientY - held.y) / Math.max(1, held.height)
    if (held.mode === 'move') {
      // The group's bounding box is what snaps; one shared delta keeps the spacing and the frame
      // bounds. A single layer is the same calculation with a one-box group.
      const left = Math.min(...held.group.map((entry) => entry.box.x))
      const top = Math.min(...held.group.map((entry) => entry.box.y))
      const right = Math.max(...held.group.map((entry) => entry.box.x + entry.box.w))
      const bottom = Math.max(...held.group.map((entry) => entry.box.y + entry.box.h))
      const maxX = Math.max(0, 1 - (right - left))
      const maxY = Math.max(0, 1 - (bottom - top))
      const raw: OverlayBox = {
        x: Math.min(maxX, Math.max(0, left + dx)),
        y: Math.min(maxY, Math.max(0, top + dy)),
        w: right - left,
        h: bottom - top,
      }
      let target = raw
      if (snap && !event.altKey) {
        // Alt suspends snapping for this drag; frame, guides and other boxes are the targets.
        const snapped = snapBox(
          raw,
          snapTargetsFor(held.group.map((entry) => entry.id)),
          SNAP_PX / Math.max(1, held.width),
          SNAP_PX / Math.max(1, held.height),
        )
        target = snapped.box
        setGuides((previous) => (sameGuides(previous, snapped.guides) ? previous : snapped.guides))
      } else {
        setGuides((previous) => (previous.x.length > 0 || previous.y.length > 0 ? NO_GUIDES : previous))
      }
      const deltaX = target.x - left
      const deltaY = target.y - top
      for (const entry of held.group) {
        onOverlayBox?.(entry.id, {
          ...entry.box,
          x: entry.box.x + deltaX,
          y: entry.box.y + deltaY,
        })
      }
      return
    }
    // Holding Shift drops the media aspect lock for a free box (the painter mats it).
    const aspect = event.shiftKey ? undefined : held.aspect
    const box = resizeBox(held.mode, held.box, dx, dy, aspect)
    if (snap && !event.altKey) {
      const snapped = snapResizeBox(
        box,
        held.mode,
        aspect,
        snapTargetsFor([held.id]),
        SNAP_PX / Math.max(1, held.width),
        SNAP_PX / Math.max(1, held.height),
      )
      onOverlayBox?.(held.id, snapped.box)
      setGuides((previous) => (sameGuides(previous, snapped.guides) ? previous : snapped.guides))
      return
    }
    setGuides((previous) => (previous.x.length > 0 || previous.y.length > 0 ? NO_GUIDES : previous))
    onOverlayBox?.(held.id, box)
  }

  const pointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const held = drag.current
    if (!held) return
    held.detach()
    drag.current = null
    setGuides((previous) => (previous.x.length > 0 || previous.y.length > 0 ? NO_GUIDES : previous))
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    onOverlayBoxEnd?.()
  }

  const handleDoubleClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onEditOverlayText) return
    const { rect, x, y } = pointOf(event)
    if (!rect.width || !rect.height) return
    const overlay = overlayAt(x, y)
    if (!overlay || (overlay.kind !== 'text' && overlay.kind !== 'caption')) return
    event.preventDefault()
    onEditOverlayText(overlay.id)
  }

  const handleContextMenu = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onOverlayContextMenu) return
    const { rect, x, y } = pointOf(event)
    if (!rect.width || !rect.height) return
    const overlay = overlayAt(x, y)
    if (!overlay) return
    event.preventDefault()
    onOverlayContextMenu(overlay, event)
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center">
      {/* No width/height in CSS: a replaced element keeps its intrinsic (composition) shape and
          these caps fit it inside the player, so the picture never stretches to the panel. */}
      <canvas
        ref={canvasRef}
        width={doc.settings.width}
        height={doc.settings.height}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={pointerUp}
        onDoubleClick={handleDoubleClick}
        onContextMenu={handleContextMenu}
        style={{
          cursor: pickingColor ? 'crosshair' : cursor,
          aspectRatio: `${doc.settings.width} / ${doc.settings.height}`,
        }}
        className="block max-h-full max-w-full rounded-[2px] bg-black ring-1 ring-white/15"
      />
      {/* Off-screen frame sources. One element per file; nothing here is visible. */}
      <div
        ref={hostRef}
        aria-hidden
        className="pointer-events-none absolute left-0 top-0 h-px w-px overflow-hidden opacity-0"
      />
    </div>
  )
}

/** A selected overlay gets a thin outline on the canvas, the counterpart of the old DOM border. */
function drawSelection(
  ctx: CanvasRenderingContext2D,
  canvas: { width: number; height: number },
  overlays: readonly EditOverlay[],
  time: number,
  selected: readonly string[],
  primary: string | null,
  locked?: ReadonlySet<string>,
): void {
  if (selected.length === 0) return
  ctx.save()
  const size = Math.max(6, canvas.width / 150)
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  ctx.lineWidth = Math.max(2, canvas.width / 500)
  const boxes: Array<{ id: string; x: number; y: number; w: number; h: number }> = []
  for (const id of selected) {
    const overlay = overlays.find((item) => item.id === id)
    if (!overlay) continue
    if (time < overlay.start || time >= overlay.start + overlay.duration) continue
    const box = resolveOverlayBox(overlay)
    const rect = {
      id,
      x: box.x * canvas.width,
      y: box.y * canvas.height,
      w: box.w * canvas.width,
      h: box.h * canvas.height,
    }
    boxes.push(rect)
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h)
  }
  // Handles belong to the overlay a pointer can actually grab, so a multi-selection never draws
  // handles that do nothing and a locked layer keeps its outline only.
  const single = boxes.length === 1 ? boxes[0] : undefined
  const handles =
    (primary !== null && !locked?.has(primary) ? boxes.find((box) => box.id === primary) : undefined) ??
    (single && !locked?.has(single.id) ? single : null)
  if (!handles) {
    ctx.restore()
    return
  }
  // The same eight points the pointer can grab, so the affordance is visible.
  const left = handles.x
  const top = handles.y
  const right = handles.x + handles.w
  const bottom = handles.y + handles.h
  const points: Array<[number, number]> = [
    [left, top],
    [(left + right) / 2, top],
    [right, top],
    [left, (top + bottom) / 2],
    [right, (top + bottom) / 2],
    [left, bottom],
    [(left + right) / 2, bottom],
    [right, bottom],
  ]
  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  for (const [x, y] of points) {
    ctx.fillRect(x - size / 2, y - size / 2, size, size)
  }
  ctx.restore()
}

/** Composition guides over the picture: rule of thirds, action safe (5%) and title safe (10%). */
function drawFrameGuides(
  ctx: CanvasRenderingContext2D,
  canvas: { width: number; height: number },
): void {
  const { width, height } = canvas
  ctx.save()
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'
  ctx.lineWidth = Math.max(1, width / 1400)
  const dash = Math.max(4, width / 160)
  ctx.setLineDash([dash, dash])
  ctx.beginPath()
  for (const fraction of [1 / 3, 2 / 3]) {
    ctx.moveTo(width * fraction, 0)
    ctx.lineTo(width * fraction, height)
    ctx.moveTo(0, height * fraction)
    ctx.lineTo(width, height * fraction)
  }
  ctx.stroke()
  ctx.setLineDash([])
  ctx.strokeStyle = 'rgba(255,255,255,0.34)'
  for (const inset of [0.05, 0.1]) {
    ctx.strokeRect(width * inset, height * inset, width * (1 - inset * 2), height * (1 - inset * 2))
  }
  ctx.restore()
}

/** Lines the dragged box just snapped to — cyan like a standard NLE's smart guides. */
function drawSnapGuides(
  ctx: CanvasRenderingContext2D,
  canvas: { width: number; height: number },
  guides: SnapGuides,
): void {
  if (guides.x.length === 0 && guides.y.length === 0) return
  ctx.save()
  ctx.strokeStyle = 'rgba(56,189,248,0.95)'
  ctx.lineWidth = Math.max(1.5, canvas.width / 700)
  ctx.beginPath()
  for (const x of guides.x) {
    ctx.moveTo(x * canvas.width, 0)
    ctx.lineTo(x * canvas.width, canvas.height)
  }
  for (const y of guides.y) {
    ctx.moveTo(0, y * canvas.height)
    ctx.lineTo(canvas.width, y * canvas.height)
  }
  ctx.stroke()
  ctx.restore()
}
