import type { CanvasNode } from '@craft-agent/shared/canvas/document'

/** AABB box of a node — optionally overridden by live drag/resize gesture offsets. */
export interface LiveBox {
  x: number
  y: number
  w: number
  h: number
}

export interface Viewport {
  x: number
  y: number
  scale: number
}

/** Screen point → canvas (world) point, through viewport's translate+scale.
 *  Zero DOM queries: callers pass pre-fetched viewport + board rect. */
export function screenToWorld(
  clientX: number,
  clientY: number,
  viewport: Viewport,
  boardRect: { left: number; top: number },
): { x: number; y: number } {
  return {
    x: (clientX - boardRect.left - viewport.x) / viewport.scale,
    y: (clientY - boardRect.top - viewport.y) / viewport.scale,
  }
}

/** Canvas (world) point → board-local screen point (for overlay positioning). */
export function worldToScreen(
  x: number,
  y: number,
  viewport: Viewport,
): { x: number; y: number } {
  return {
    x: x * viewport.scale + viewport.x,
    y: y * viewport.scale + viewport.y,
  }
}

/** Legacy wrapper — kept so existing callers compile during incremental migration. */
export function toCanvasPoint(
  event: MouseEvent | React.MouseEvent | PointerEvent,
  viewport: Viewport,
  board: HTMLDivElement | null,
): { x: number; y: number } {
  if (!board) return { x: 0, y: 0 }
  const rect = board.getBoundingClientRect()
  return screenToWorld(event.clientX, event.clientY, viewport, rect)
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * One end of a wire: the point on a card's border, and the direction out of the card.
 *
 * `nx`/`ny` is a unit normal, so a control point is "this far out along the normal" — which is
 * what makes a curve leave its card perpendicular instead of sliding across the face.
 */
export interface WireEnd {
  x: number
  y: number
  nx: number
  ny: number
}

/**
 * The two ends of a wire: **out of the source's right edge, into the target's left edge**.
 *
 * The relation has a direction — a file is an output, a draft is something that consumes inputs —
 * so the ports do not move to face each other. An output is always on the right, an input always
 * on the left, the way a node graph is drawn; a wire whose target sits to the left therefore
 * loops back around, which is the honest picture of "this card is a source for that one".
 *
 * `nx`/`ny` is a unit normal, so the control points leave along the port's own axis instead of
 * sliding across the card's face.
 */
export function wireEnds(a: LiveBox, b: LiveBox): { from: WireEnd; to: WireEnd } {
  return {
    from: { x: a.x + a.w, y: a.y + a.h / 2, nx: 1, ny: 0 },
    to: { x: b.x, y: b.y + b.h / 2, nx: -1, ny: 0 },
  }
}

/**
 * The bend of a wire: room to leave the output and come back into the input.
 *
 * Forwards, the bend is half the run — the usual reading of a graph edge. Backwards (a draft that
 * sits to the left of the file feeding it) the wire has to turn around, and a bend keyed to the
 * horizontal span would throw both turns outside the panel: the line would leave the picture on
 * one side and come back from the other with nothing in between. There it is keyed to the vertical
 * gap instead, so the turn stays close and the whole loop is visible.
 */
function wireBend(from: WireEnd, to: WireEnd): number {
  const spanX = Math.abs(to.x - from.x)
  const spanY = Math.abs(to.y - from.y)
  if (to.x < from.x) return clamp(spanY * 0.35 + 40, 40, 120)
  return clamp(spanX * 0.5 + spanY * 0.2, 28, 260)
}

/** Everything the path, the label and the endpoint dots need, computed once. */
export function wireCurve(a: LiveBox, b: LiveBox) {
  const { from, to } = wireEnds(a, b)
  const bend = wireBend(from, to)
  return {
    from,
    to,
    c1: { x: from.x + from.nx * bend, y: from.y + from.ny * bend },
    c2: { x: to.x + to.nx * bend, y: to.y + to.ny * bend },
  }
}

/** Cubic bezier path between two cards, out of one facing side and into the other. */
export function wirePath(a: LiveBox, b: LiveBox): string {
  const { from, to, c1, c2 } = wireCurve(a, b)
  return `M ${from.x} ${from.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${to.x} ${to.y}`
}

/** The point at t=0.5 on that same curve — where the reference badge sits. */
export function wireMidpoint(a: LiveBox, b: LiveBox): { x: number; y: number } {
  const { from, to, c1, c2 } = wireCurve(a, b)
  return {
    x: (from.x + 3 * c1.x + 3 * c2.x + to.x) / 8,
    y: (from.y + 3 * c1.y + 3 * c2.y + to.y) / 8,
  }
}

/** Overflow-aware wheel gate: returns true if the target element can still scroll in delta direction. */
export function wheelStaysInside(
  target: EventTarget | null,
  board: HTMLElement | null,
  deltaY: number,
  deltaX: number,
): boolean {
  if (!(target instanceof Element)) return false
  const stop = board ?? null
  let element: Element | null = target
  while (element && element !== stop) {
    const style = getComputedStyle(element)
    const roomY = /auto|scroll/.test(style.overflowY) && element.scrollHeight > element.clientHeight + 1
    if (roomY) {
      const atTop = element.scrollTop <= 0
      const atEnd = element.scrollTop + element.clientHeight >= element.scrollHeight - 1
      if ((deltaY < 0 && !atTop) || (deltaY > 0 && !atEnd)) return true
    }
    const roomX = /auto|scroll/.test(style.overflowX) && element.scrollWidth > element.clientWidth + 1
    if (roomX) {
      const atStart = element.scrollLeft <= 0
      const atEnd = element.scrollLeft + element.clientWidth >= element.scrollWidth - 1
      if ((deltaX < 0 && !atStart) || (deltaX > 0 && !atEnd)) return true
    }
    element = element.parentElement
  }
  return false
}

/** Compute the live box of a node, accounting for any active drag/resize gesture. */
export function liveBox(
  node: CanvasNode,
  dragging: boolean,
  dragDx: number,
  dragDy: number,
  resizing: boolean,
  resizeBox: LiveBox | null,
): LiveBox {
  if (resizing && resizeBox) return resizeBox
  return {
    x: node.x + (dragging ? dragDx : 0),
    y: node.y + (dragging ? dragDy : 0),
    w: node.w,
    h: node.h,
  }
}
