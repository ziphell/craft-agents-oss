/**
 * WeCom text limits.
 *
 * The platform caps a reply at 20480 **UTF-8 bytes**, not characters — a
 * Chinese reply hits that ceiling after ~6.8k characters, a third of what the
 * character count suggests. Splitting by `String.length` therefore produces
 * messages the server silently truncates (or rejects), with the cut landing
 * mid-character. Everything here works on bytes and never splits a character.
 */

const TRUNCATION_MARKER = '\n\n…（已截断）'

/** How many bytes `text` occupies on the wire. */
export function byteLength(text: string): number {
  return Buffer.byteLength(text, 'utf-8')
}

/**
 * Trim `text` to fit `limit` bytes. A clipped string ends with a marker so the
 * reader knows the answer was cut rather than finished.
 */
export function clipToByteLimit(text: string, limit: number): string {
  if (byteLength(text) <= limit) return text
  const budget = Math.max(0, limit - byteLength(TRUNCATION_MARKER))
  // Slice by code points so a surrogate pair is never split in half.
  let used = 0
  let out = ''
  for (const char of text) {
    const size = Buffer.byteLength(char, 'utf-8')
    if (used + size > budget) break
    used += size
    out += char
  }
  return out + TRUNCATION_MARKER
}

/**
 * Split `text` into chunks that each fit `limit` bytes, preferring newline
 * boundaries so markdown structure survives the split. Used when a caller has
 * to deliver more than one message instead of clipping.
 */
export function splitByByteLimit(text: string, limit: number): string[] {
  if (limit <= 0) return [text]
  if (byteLength(text) <= limit) return text.length > 0 ? [text] : []

  const chunks: string[] = []
  let current = ''
  let currentBytes = 0

  const push = () => {
    if (current.length > 0) chunks.push(current)
    current = ''
    currentBytes = 0
  }

  for (const line of text.split('\n')) {
    const lineWithNewline = current.length > 0 ? `\n${line}` : line
    const size = Buffer.byteLength(lineWithNewline, 'utf-8')
    if (currentBytes + size <= limit) {
      current += lineWithNewline
      currentBytes += size
      continue
    }

    push()
    // A single line longer than the budget is cut at a character boundary.
    if (byteLength(line) > limit) {
      let piece = ''
      let pieceBytes = 0
      for (const char of line) {
        const charBytes = Buffer.byteLength(char, 'utf-8')
        if (pieceBytes + charBytes > limit) {
          chunks.push(piece)
          piece = ''
          pieceBytes = 0
        }
        piece += char
        pieceBytes += charBytes
      }
      current = piece
      currentBytes = pieceBytes
    } else {
      current = line
      currentBytes = Buffer.byteLength(line, 'utf-8')
    }
  }
  push()
  return chunks
}

/**
 * Group messages reach the bot as `@BotName the actual text`, and the bot's
 * display name may contain spaces ("craft agent"), so a naive `^@\S+` would
 * leave the tail of the name behind — the agent then answers a half-eaten
 * greeting.
 *
 * When the bot's name is known (users can set it once in the connect dialog)
 * that exact prefix is removed. Otherwise the first token is dropped, which is
 * right for one-word names and is the same fallback other integrations use.
 *
 * Only the leading mention is touched: a later `@` addresses another member.
 */
export function stripLeadingMention(text: string, botName?: string): string {
  const trimmed = text.trimStart()
  if (botName && botName.trim()) {
    const prefix = `@${botName.trim()}`
    if (trimmed.startsWith(prefix)) return trimmed.slice(prefix.length).trim()
  }
  return trimmed.replace(/^@\S+\s*/, '').trim()
}
