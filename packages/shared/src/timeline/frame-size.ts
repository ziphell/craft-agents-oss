/**
 * The cut's frame size, reported by its player page to the frame that holds it.
 *
 * The player runs in a sandboxed iframe and knows the compiled document (`settings.width/height`);
 * its host only knows the page's address, so the page says once how big its picture is and the card
 * or overlay holds it in a box of that ratio instead of guessing 16:9.
 */

export const TIMELINE_FRAME_MESSAGE = 'timeline:frame-size'

export interface TimelineFrameSize {
  width: number
  height: number
}

/** What the player page sends to its parent. */
export function timelineFrameSizeMessage(width: number, height: number): {
  type: typeof TIMELINE_FRAME_MESSAGE
  width: number
  height: number
} {
  return { type: TIMELINE_FRAME_MESSAGE, width, height }
}

/** Read a message from the player page, or null for anything else on `message`. */
export function readTimelineFrameSize(data: unknown): TimelineFrameSize | null {
  if (!data || typeof data !== 'object') return null
  const message = data as Record<string, unknown>
  if (message.type !== TIMELINE_FRAME_MESSAGE) return null
  const width = Number(message.width)
  const height = Number(message.height)
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null
  return { width, height }
}
