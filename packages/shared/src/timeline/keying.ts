/**
 * Chroma key — the 抠像 part of the 滤镜 tab.
 *
 * The screen colour is cut out by chroma distance, so a lower track (or the ground) shows through.
 * The decision is made on the YCbCr chroma plane (BT.601 full range): brightness does not change
 * chroma, so a shadowed part of the screen keys the same as a lit one. Pixels are edited in place
 * on the clip's own layer — the same place masks and regional blur work — so the preview, the
 * snapshot and the exporter share one definition of what is cut and what is kept.
 */

/**
 * A clip's screen colour, stored as the values that make the cut.
 *
 * `similarity` and `softness` are fractions of the chroma plane's 128-unit excursion from luma:
 * a pixel closer to the key than `similarity` is cut, and the next `softness` beyond it fades
 * from cut to kept (the edge). `spill` pulls the screen colour's tint out of the kept pixels
 * near the edge — the green fringe on a jacket or a strand of hair.
 */
export interface ChromaKey {
  /** Screen colour as `#rrggbb`. */
  color: string
  /** 0..1 — chroma distance that still counts as screen. */
  similarity: number
  /** 0..1 — width of the soft edge beyond `similarity`. */
  softness: number
  /** 0..1 — how strongly the screen tint is pulled out of kept pixels. */
  spill: number
}

export const CHROMA_KEY_DEFAULTS = {
  color: '#00ff00',
  similarity: 0.25,
  softness: 0.1,
  spill: 0.5,
} as const

/** The key reduced to the numbers the pixel pass needs. */
export interface ResolvedChromaKey {
  keyCb: number
  keyCr: number
  similarity: number
  /** `similarity + softness` — beyond this a pixel is fully kept. */
  outer: number
  spill: number
}

/** How far past the cut (in chroma units) spill suppression still reaches. */
const SPILL_REACH = 0.4

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))
const finite = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined

/** `#rgb` or `#rrggbb` → channels; anything else is null. */
export function parseHexColor(value: unknown): { r: number; g: number; b: number } | null {
  if (typeof value !== 'string') return null
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim())
  if (!match) return null
  const hex = match[1]!
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  }
}

/** Canonical `#rrggbb`, or null when the value is not a colour. */
export function normalizeHexColor(value: unknown): string | null {
  const rgb = parseHexColor(value)
  if (!rgb) return null
  return `#${[rgb.r, rgb.g, rgb.b].map((c) => c.toString(16).padStart(2, '0')).join('')}`
}

/** Fill in the defaults and clamp; undefined when there is no usable screen colour. */
export function normalizeChromaKey(raw: unknown): ChromaKey | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const value = raw as Record<string, unknown>
  const color = normalizeHexColor(value.color)
  if (!color) return undefined
  return {
    color,
    similarity: clamp01(finite(value.similarity) ?? CHROMA_KEY_DEFAULTS.similarity),
    softness: clamp01(finite(value.softness) ?? CHROMA_KEY_DEFAULTS.softness),
    spill: clamp01(finite(value.spill) ?? CHROMA_KEY_DEFAULTS.spill),
  }
}

export function resolveChromaKey(key?: ChromaKey): ResolvedChromaKey | null {
  if (!key) return null
  const rgb = parseHexColor(key.color)
  if (!rgb) return null
  const similarity = clamp01(finite(key.similarity) ?? CHROMA_KEY_DEFAULTS.similarity)
  const softness = clamp01(finite(key.softness) ?? CHROMA_KEY_DEFAULTS.softness)
  const spill = clamp01(finite(key.spill) ?? CHROMA_KEY_DEFAULTS.spill)
  return {
    // Same integer BT.601 chroma as the pixel loop, so the key's own colour measures exactly 0.
    keyCb: (-43 * rgb.r - 85 * rgb.g + 128 * rgb.b + 128) >> 8,
    keyCr: (128 * rgb.r - 107 * rgb.g - 21 * rgb.b + 128) >> 8,
    similarity,
    outer: Math.min(2, similarity + softness),
    spill,
  }
}

/**
 * Key one RGBA buffer in place. Kept for a pixel close to the key: alpha becomes 0, then ramps
 * back to the source alpha across the soft band; and while `spill` is on, the chroma of kept
 * pixels within reach of the key is scaled towards luma, which drops the screen tint without
 * touching their brightness.
 */
export function chromaKeyPixels(data: Uint8ClampedArray, resolved: ResolvedChromaKey): void {
  const { keyCb, keyCr, similarity, outer, spill } = resolved
  const band = outer - similarity
  const spillRange = outer + (spill > 0 ? SPILL_REACH : 0)
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3]!
    if (alpha === 0) continue
    const r = data[i]!
    const g = data[i + 1]!
    const b = data[i + 2]!
    const y = (77 * r + 150 * g + 29 * b + 128) >> 8
    const cb = (-43 * r - 85 * g + 128 * b + 128) >> 8
    const cr = (128 * r - 107 * g - 21 * b + 128) >> 8
    const dcb = cb - keyCb
    const dcr = cr - keyCr
    const distance = Math.sqrt(dcb * dcb + dcr * dcr) / 128
    if (distance <= similarity) {
      data[i + 3] = 0
      continue
    }
    if (distance < outer) {
      data[i + 3] = alpha * ((distance - similarity) / band)
    }
    if (spill > 0 && distance < spillRange) {
      const reach = 1 - (distance - similarity) / (spillRange - similarity)
      const keep = 1 - spill * clamp01(reach)
      const ncb = cb * keep
      const ncr = cr * keep
      data[i] = y + 1.402 * ncr
      data[i + 1] = y - 0.344136 * ncb - 0.714136 * ncr
      data[i + 2] = y + 1.772 * ncb
    }
  }
}

/** Run the key over a painted clip layer. A context without pixel access (a recording stand-in) is left alone. */
export function applyChromaKey(
  ctx: CanvasRenderingContext2D,
  key: ChromaKey,
  width: number,
  height: number,
): void {
  const resolved = resolveChromaKey(key)
  if (!resolved) return
  if (typeof ctx.getImageData !== 'function' || typeof ctx.putImageData !== 'function') return
  const image = ctx.getImageData(0, 0, width, height)
  chromaKeyPixels(image.data, resolved)
  ctx.putImageData(image, 0, 0)
}
