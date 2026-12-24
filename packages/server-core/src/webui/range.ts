/**
 * Byte-range parsing shared by the hub's file routes (`/api/media`, `/api/html`, `/api/exports`).
 *
 * One range per request: a single `bytes=start-end`, `bytes=start-` or suffix `bytes=-n` is
 * honoured (clamped to the file); an unsatisfiable range answers `'unsatisfiable'` so the route
 * can reply 416 with `Content-Range: bytes *\/size`; anything else (no header, another unit,
 * malformed or multi-range) returns `null` and the route serves the whole file as before.
 */
export type ByteRange = { start: number; end: number }

export function parseByteRange(header: string | null, size: number): ByteRange | 'unsatisfiable' | null {
  if (!header) return null
  const raw = header.trim().toLowerCase()
  if (!raw.startsWith('bytes=')) return null
  const spec = raw.slice('bytes='.length).trim()
  if (!spec || spec.includes(',')) return null
  const match = /^(\d*)-(\d*)$/.exec(spec)
  if (!match) return null
  const first = match[1] ?? ''
  const second = match[2] ?? ''
  if (first === '' && second === '') return null
  if (size <= 0) return 'unsatisfiable'
  if (first === '') {
    const suffix = Number(second)
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return 'unsatisfiable'
    return { start: Math.max(0, size - suffix), end: size - 1 }
  }
  const start = Number(first)
  if (!Number.isSafeInteger(start) || start < 0 || start >= size) return 'unsatisfiable'
  let end = second === '' ? size - 1 : Number(second)
  if (!Number.isSafeInteger(end) || end < start) return 'unsatisfiable'
  if (end >= size) end = size - 1
  return { start, end }
}
