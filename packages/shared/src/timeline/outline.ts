/**
 * Sticker outline — the 描边 part of the 滤镜 tab.
 *
 * A stroke drawn around the clip's visible silhouette, in a colour and thickness the caller picks.
 * It lives on the clip's own layer in the same place the chroma key and masks work, so the preview,
 * the snapshot and the exporter share one definition of the edge.
 *
 * The shape is measured with an exact Euclidean distance transform over the layer's alpha mask
 * (alpha >= 0.5 is subject): every pixel within `width` of the subject gets the stroke behind it,
 * then the original picture is composited on top with straight alpha, so soft subject edges keep
 * their own colour instead of being replaced by the stroke. Distances are in composition pixels, so
 * the stroke keeps its on-screen thickness while the clip moves or scales.
 */

import { normalizeHexColor, parseHexColor, type PixelContext } from './keying.ts'

export interface ClipOutline {
  /** Stroke colour as `#rrggbb`. */
  color: string
  /** Stroke thickness in composition pixels; 0 means no stroke. */
  width: number
}

export const OUTLINE_DEFAULTS = {
  color: '#ffffff',
  width: 4,
} as const

/** Upper bound for the stroke thickness, in composition pixels. */
export const OUTLINE_MAX_WIDTH = 200

/** The outline reduced to the numbers the pixel pass needs. */
export interface ResolvedOutline {
  r: number
  g: number
  b: number
  width: number
}

const clampWidth = (value: number): number =>
  Math.min(OUTLINE_MAX_WIDTH, Math.max(0, value))

const finite = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined

/** Fill in the defaults and clamp; undefined when there is no usable stroke. */
export function normalizeOutline(raw: unknown): ClipOutline | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const value = raw as Record<string, unknown>
  let color: string | null
  if (value.color === undefined) color = OUTLINE_DEFAULTS.color
  else color = normalizeHexColor(value.color)
  if (!color) return undefined
  const width = clampWidth(finite(value.width) ?? OUTLINE_DEFAULTS.width)
  if (width <= 0) return undefined
  return { color, width }
}

export function resolveOutline(outline?: ClipOutline): ResolvedOutline | null {
  if (!outline) return null
  const rgb = parseHexColor(outline.color)
  if (!rgb) return null
  const width = clampWidth(finite(outline.width) ?? OUTLINE_DEFAULTS.width)
  if (!(width > 0)) return null
  return { r: rgb.r, g: rgb.g, b: rgb.b, width }
}

/**
 * One-dimensional squared distance transform (Felzenszwalb & Huttenlocher): the lower envelope of
 * parabolas rooted at every index, in linear time. `d[q]` is the smallest `f[r] + (q - r)^2`.
 */
function edt1d(f: Float64Array, d: Float64Array, v: Int32Array, z: Float64Array, n: number): void {
  let k = 0
  v[0] = 0
  z[0] = -Infinity
  z[1] = Infinity
  for (let q = 1; q < n; q += 1) {
    let s = 0
    while (true) {
      const r = v[k]!
      s = (f[q]! + q * q - f[r]! - r * r) / (2 * (q - r))
      if (s <= z[k]!) k -= 1
      else break
    }
    k += 1
    v[k] = q
    z[k] = s
    z[k + 1] = Infinity
  }
  k = 0
  for (let q = 0; q < n; q += 1) {
    while (z[k + 1]! < q) k += 1
    const r = v[k]!
    d[q] = (q - r) * (q - r) + f[r]!
  }
}

/**
 * Draw a stroke around the visible pixels of one straight-alpha RGBA buffer, in place.
 *
 * Only the box around the subject (padded by the stroke) is touched, so a small sticker on a large
 * canvas does not pay for the whole frame. The stroke is composited *behind* the picture: a soft
 * subject edge blends with the stroke colour, and fully transparent pixels outside the stroke stay
 * untouched.
 */
export function outlinePixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  resolved: ResolvedOutline,
): void {
  const stroke = resolved.width
  if (!(stroke > 0) || width <= 0 || height <= 0) return
  const maskAlpha = 128

  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y += 1) {
    const row = y * width
    for (let x = 0; x < width; x += 1) {
      if (data[(row + x) * 4 + 3]! < maskAlpha) continue
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  if (maxX < 0) return

  const pad = Math.ceil(stroke + 1)
  const x0 = Math.max(0, minX - pad)
  const y0 = Math.max(0, minY - pad)
  const x1 = Math.min(width - 1, maxX + pad)
  const y1 = Math.min(height - 1, maxY + pad)
  const bw = x1 - x0 + 1
  const bh = y1 - y0 + 1

  const INF = 1e12
  const longest = Math.max(bw, bh)
  const f = new Float64Array(longest)
  const d = new Float64Array(longest)
  const v = new Int32Array(longest)
  const z = new Float64Array(longest + 1)
  // Squared distance to the nearest subject pixel, row pass then column pass.
  const grid = new Float64Array(bw * bh)
  for (let y = 0; y < bh; y += 1) {
    const row = (y0 + y) * width + x0
    for (let x = 0; x < bw; x += 1) f[x] = data[(row + x) * 4 + 3]! >= maskAlpha ? 0 : INF
    edt1d(f, d, v, z, bw)
    for (let x = 0; x < bw; x += 1) grid[y * bw + x] = d[x]!
  }
  for (let x = 0; x < bw; x += 1) {
    for (let y = 0; y < bh; y += 1) f[y] = grid[y * bw + x]!
    edt1d(f, d, v, z, bh)
    for (let y = 0; y < bh; y += 1) grid[y * bw + x] = d[y]!
  }

  const { r: or, g: og, b: ob } = resolved
  for (let y = 0; y < bh; y += 1) {
    const row = (y0 + y) * width + x0
    for (let x = 0; x < bw; x += 1) {
      const distance = Math.sqrt(grid[y * bw + x]!)
      let outlineAlpha = stroke + 0.5 - distance
      if (outlineAlpha <= 0) continue
      if (outlineAlpha > 1) outlineAlpha = 1
      const i = (row + x) * 4
      const subjectAlpha = data[i + 3]! / 255
      // A fully opaque subject pixel hides the stroke behind it.
      if (subjectAlpha >= 1) continue
      // Subject over stroke, straight alpha: A = sa + oa(1 - sa), C = (Cs·sa + Co·oa(1 - sa)) / A.
      const outAlpha = subjectAlpha + outlineAlpha * (1 - subjectAlpha)
      if (outAlpha <= 0) continue
      const strokeShare = outlineAlpha * (1 - subjectAlpha)
      data[i] = Math.round((data[i]! * subjectAlpha + or * strokeShare) / outAlpha)
      data[i + 1] = Math.round((data[i + 1]! * subjectAlpha + og * strokeShare) / outAlpha)
      data[i + 2] = Math.round((data[i + 2]! * subjectAlpha + ob * strokeShare) / outAlpha)
      data[i + 3] = Math.round(outAlpha * 255)
    }
  }
}

/** Run the outline over a painted clip layer. A context without pixel access is left alone. */
export function applyOutline(
  ctx: PixelContext,
  outline: ClipOutline,
  width: number,
  height: number,
): void {
  const resolved = resolveOutline(outline)
  if (!resolved) return
  if (typeof ctx.getImageData !== 'function' || typeof ctx.putImageData !== 'function') return
  const image = ctx.getImageData(0, 0, width, height)
  outlinePixels(image.data, width, height, resolved)
  ctx.putImageData(image, 0, 0)
}
