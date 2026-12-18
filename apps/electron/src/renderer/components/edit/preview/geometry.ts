/**
 * Pure geometry for dragging boxes on the preview picture: resize with aspect lock and clamping,
 * plus the snapping rules. Kept free of React and the DOM so the alignment behaviour can be
 * tested without a browser.
 */

import type { OverlayBox } from '@craft-agent/shared/timeline/overlay'

export type DragMode = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

/** The smallest a box can be resized to, as a fraction of the frame. */
export const RESIZE_MIN = 0.02

export const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

export type SnapGuides = { x: readonly number[]; y: readonly number[] }
export const NO_GUIDES: SnapGuides = { x: [], y: [] }
export interface SnapTargets {
  x: readonly number[]
  y: readonly number[]
}

/** The nearest line within `threshold`, so a snap always picks the closest candidate. */
function nearestLine(value: number, lines: readonly number[], threshold: number): number | null {
  let best: number | null = null
  for (const line of lines) {
    const distance = Math.abs(line - value)
    if (distance > threshold) continue
    if (best === null || distance < Math.abs(line - best)) best = line
  }
  return best
}

/** A guide on the very edge of the frame would be drawn on the border; keep it for interior lines. */
function guidesOf(x: number | null, y: number | null): SnapGuides {
  return {
    x: x !== null && x > 0.005 && x < 0.995 ? [x] : [],
    y: y !== null && y > 0.005 && y < 0.995 ? [y] : [],
  }
}

/** Snap a moved box's edges and centre to the frame and neighbour lines within the threshold. */
export function snapBox(
  box: OverlayBox,
  targets: SnapTargets,
  thresholdX: number,
  thresholdY: number,
): { box: OverlayBox; guides: SnapGuides } {
  const snapAxis = (start: number, size: number, lines: readonly number[], threshold: number) => {
    const candidates = [start, start + size / 2, start + size]
    let best: { delta: number; line: number } | null = null
    for (const line of lines) {
      for (const candidate of candidates) {
        const delta = line - candidate
        if (Math.abs(delta) <= threshold && (!best || Math.abs(delta) < Math.abs(best.delta))) {
          best = { delta, line }
        }
      }
    }
    return best
  }
  const sx = snapAxis(box.x, box.w, targets.x, thresholdX)
  const sy = snapAxis(box.y, box.h, targets.y, thresholdY)
  const x = Math.min(Math.max(0, 1 - box.w), Math.max(0, box.x + (sx?.delta ?? 0)))
  const y = Math.min(Math.max(0, 1 - box.h), Math.max(0, box.y + (sy?.delta ?? 0)))
  return { box: { x, y, w: box.w, h: box.h }, guides: guidesOf(sx?.line ?? null, sy?.line ?? null) }
}

/**
 * Snap the edges a resize gesture is dragging.
 *
 * Free resizes snap each dragged edge independently. An aspect-locked resize (a media box) keeps
 * its source's shape: a corner snaps on the closer axis (falling back to the other when the first
 * would leave the frame), and a snap is accepted only when the resulting box still fits.
 */
export function snapResizeBox(
  box: OverlayBox,
  mode: Exclude<DragMode, 'move'>,
  aspect: number | undefined,
  targets: SnapTargets,
  thresholdX: number,
  thresholdY: number,
): { box: OverlayBox; guides: SnapGuides } {
  let next = { ...box }
  let guideX: number | null = null
  let guideY: number | null = null
  const horizontal = mode.includes('e') || mode.includes('w')
  const vertical = mode.includes('n') || mode.includes('s')
  const locked = aspect !== undefined && aspect > 0

  if (locked) {
    const ratio = aspect!
    // Build a shape-preserving box for a new width, anchored on the edges the handle does not move.
    const fromWidth = (width: number): OverlayBox | null => {
      if (width < RESIZE_MIN) return null
      const height = width / ratio
      if (height < RESIZE_MIN) return null
      const x = mode.includes('w') ? next.x + next.w - width : next.x
      const y = mode.includes('n') ? next.y + next.h - height : next.y
      if (x < -1e-9 || y < -1e-9 || x + width > 1 + 1e-9 || y + height > 1 + 1e-9) return null
      return { x, y, w: width, h: height }
    }
    const fromHeight = (height: number): OverlayBox | null =>
      height < RESIZE_MIN ? null : fromWidth(height * ratio)

    const horizontalLine = horizontal
      ? nearestLine(mode.includes('e') ? next.x + next.w : next.x, targets.x, thresholdX)
      : null
    const verticalLine = vertical
      ? nearestLine(mode.includes('s') ? next.y + next.h : next.y, targets.y, thresholdY)
      : null
    const horizontalEdge = mode.includes('e') ? next.x + next.w : next.x
    const verticalEdge = mode.includes('s') ? next.y + next.h : next.y
    const candidates: Array<{
      box: OverlayBox
      distance: number
      guideX: number | null
      guideY: number | null
    }> = []
    if (horizontalLine !== null) {
      const width = mode.includes('e') ? horizontalLine - next.x : next.x + next.w - horizontalLine
      const box = fromWidth(width)
      if (box) {
        candidates.push({
          box,
          distance: Math.abs(horizontalLine - horizontalEdge),
          guideX: horizontalLine,
          guideY: null,
        })
      }
    }
    if (verticalLine !== null) {
      const height = mode.includes('s') ? verticalLine - next.y : next.y + next.h - verticalLine
      const box = fromHeight(height)
      if (box) {
        candidates.push({
          box,
          distance: Math.abs(verticalLine - verticalEdge),
          guideX: null,
          guideY: verticalLine,
        })
      }
    }
    // A corner may catch on either axis; the closer edge wins, and the other axis is the fallback
    // when the first one would push the locked box out of the frame.
    candidates.sort((left, right) => left.distance - right.distance)
    const best = candidates[0]
    if (best) {
      next = best.box
      guideX = best.guideX
      guideY = best.guideY
    }
    return { box: next, guides: guidesOf(guideX, guideY) }
  } else {
    if (mode.includes('w')) {
      const right = next.x + next.w
      const line = nearestLine(next.x, targets.x, thresholdX)
      if (line !== null && line >= 0 && right - line >= RESIZE_MIN) {
        next = { ...next, x: line, w: right - line }
        guideX = line
      }
    } else if (mode.includes('e')) {
      const line = nearestLine(next.x + next.w, targets.x, thresholdX)
      if (line !== null && line <= 1 && line - next.x >= RESIZE_MIN) {
        next = { ...next, w: line - next.x }
        guideX = line
      }
    }
    if (mode.includes('n')) {
      const bottom = next.y + next.h
      const line = nearestLine(next.y, targets.y, thresholdY)
      if (line !== null && line >= 0 && bottom - line >= RESIZE_MIN) {
        next = { ...next, y: line, h: bottom - line }
        guideY = line
      }
    } else if (mode.includes('s')) {
      const line = nearestLine(next.y + next.h, targets.y, thresholdY)
      if (line !== null && line <= 1 && line - next.y >= RESIZE_MIN) {
        next = { ...next, h: line - next.y }
        guideY = line
      }
    }
  }
  return { box: next, guides: guidesOf(guideX, guideY) }
}

export function sameGuides(left: SnapGuides, right: SnapGuides): boolean {
  return (
    left.x.length === right.x.length &&
    left.y.length === right.y.length &&
    left.x.every((value, index) => value === right.x[index]) &&
    left.y.every((value, index) => value === right.y[index])
  )
}

/** A resized box, kept inside the frame and never smaller than 2% of it. */
export function resizeBox(
  mode: DragMode,
  box: OverlayBox,
  dx: number,
  dy: number,
  aspect?: number,
): OverlayBox {
  if (mode === 'move') {
    // The whole box stays inside the frame, so a layer can never be dragged out of reach.
    const maxX = Math.max(0, 1 - box.w)
    const maxY = Math.max(0, 1 - box.h)
    return {
      x: Math.min(maxX, Math.max(0, box.x + dx)),
      y: Math.min(maxY, Math.max(0, box.y + dy)),
      w: box.w,
      h: box.h,
    }
  }

  // A media box keeps its source's shape: growing one axis grows the other, so the picture never
  // gains letterbox bars. Shift during the drag drops the lock (free resize with a matte).
  if (aspect && aspect > 0) {
    let width = box.w
    if (mode.includes('e')) width = box.w + dx
    else if (mode.includes('w')) width = box.w - dx
    let height = box.h
    if (mode.includes('s')) height = box.h + dy
    else if (mode.includes('n')) height = box.h - dy
    const fromHeight = height * aspect
    const horizontal = mode.includes('e') || mode.includes('w')
    const vertical = mode.includes('n') || mode.includes('s')
    if (horizontal && vertical) {
      // A corner follows whichever axis the pointer moved further.
      width = Math.abs(width - box.w) >= Math.abs(fromHeight - box.w) ? width : fromHeight
    } else if (vertical) {
      width = fromHeight
    }
    width = Math.max(RESIZE_MIN, width)
    let h = Math.max(RESIZE_MIN, width / aspect)
    let x = mode.includes('w') ? box.x + box.w - width : box.x
    let y = mode.includes('n') ? box.y + box.h - h : box.y
    // Keep the box in frame without breaking the shape.
    if (x < 0) {
      width += x
      x = 0
      h = width / aspect
    }
    if (y < 0) {
      h += y
      y = 0
      width = h * aspect
    }
    if (x + width > 1) {
      width = 1 - x
      h = width / aspect
    }
    if (y + h > 1) {
      h = 1 - y
      width = h * aspect
    }
    if (width < RESIZE_MIN || h < RESIZE_MIN) return box
    return { x, y, w: width, h }
  }

  let { x, y, w, h } = box
  if (mode.includes('w')) {
    const left = Math.min(clamp01(box.x + dx), box.x + box.w - RESIZE_MIN)
    x = left
    w = box.x + box.w - left
  }
  if (mode.includes('e')) {
    w = Math.min(Math.max(RESIZE_MIN, box.w + dx), 1 - box.x)
  }
  if (mode.includes('n')) {
    const top = Math.min(clamp01(box.y + dy), box.y + box.h - RESIZE_MIN)
    y = top
    h = box.y + box.h - top
  }
  if (mode.includes('s')) {
    h = Math.min(Math.max(RESIZE_MIN, box.h + dy), 1 - box.y)
  }
  return { x, y, w, h }
}
