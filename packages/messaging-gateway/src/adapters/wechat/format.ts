/**
 * Text formatting for the WeChat channel.
 *
 * iLink delivers plain text bubbles — no markdown renderer, no rich-text
 * blocks, no editing. A reply that still contains `**bold**` or fenced code
 * shows the asterisks and backticks verbatim on the phone, so the agent's
 * markdown is flattened before sending. The transformation mirrors the
 * behaviour of the Open WebUI WeChat channel so both front-ends read alike.
 */

const FENCED_CODE_BLOCK = /```(\w*)\n([\s\S]*?)```/g
const INLINE_CODE = /`([^`\n]+)`/g

/**
 * Markdown → plain text. Structure is preserved with plain characters
 * (bullets, blank lines) instead of markers, because the phone cannot tell a
 * bullet from a literal `-`.
 */
export function stripMarkdown(text: string): string {
  let out = text.replace(FENCED_CODE_BLOCK, (_match, _lang: string, code: string) => code)
  out = out.replace(INLINE_CODE, '$1')
  out = out.replace(/\*\*(.+?)\*\*/g, '$1')
  out = out.replace(/\*(.+?)\*/g, '$1')
  out = out.replace(/~~(.+?)~~/g, '$1')
  out = out.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
  out = out.replace(/^#{1,6}\s+/gm, '')
  out = out.replace(/^\s*[-*+]\s+/gm, '• ')
  out = out.replace(/^\s*\d+\.\s+/gm, '')
  out = out.replace(/^>\s?/gm, '')
  return out.trim()
}

/**
 * Split a message into bubbles that fit the platform limit.
 *
 * Splitting prefers a newline, then a space, then a hard cut — a mid-word cut
 * is the last resort because it reads as a typo. Never returns an empty chunk.
 */
export function splitMessage(text: string, limit: number): string[] {
  if (limit <= 0) return [text]
  if (text.length <= limit) return text.length > 0 ? [text] : []

  const chunks: string[] = []
  let rest = text
  while (rest.length > limit) {
    const window = rest.slice(0, limit)
    const breakAt = (() => {
      const newline = window.lastIndexOf('\n')
      if (newline > limit * 0.5) return newline + 1
      const space = window.lastIndexOf(' ')
      if (space > limit * 0.5) return space + 1
      return limit
    })()
    chunks.push(rest.slice(0, breakAt))
    rest = rest.slice(breakAt)
  }
  if (rest.length > 0) chunks.push(rest)
  return chunks
}
