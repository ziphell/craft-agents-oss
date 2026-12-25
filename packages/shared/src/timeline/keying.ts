/**
 * Chroma key — the 抠像 part of the 滤镜 tab.
 *
 * The screen colour is cut out by chroma distance, so a lower track (or the ground) shows through.
 * The decision is made on the YCbCr chroma plane (BT.601 full range): brightness does not change
 * chroma, so a shadowed part of the screen keys the same as a lit one. Pixels are edited in place
 * on the clip's own layer — the same place masks and regional blur work — so the preview, the
 * snapshot and the exporter share one definition of what is cut and what is kept.
 *
 * A plain cut leaves two edge problems, handled here:
 *  - A pixel on the silhouette is a mix of subject and screen colour. It is only partly
 *    transparent, so its colour is unmixed from the screen colour (C = αF + (1-α)B → F) instead
 *    of surviving as an opaque green fringe.
 *  - Pixels just inside the cut still lean toward the screen hue. `spill` removes the part of
 *    their chroma pointing along that hue (directional despill, leaving other hues alone), and
 *    fully transparent pixels get zeroed RGB so rescaling or muxing never bleeds green back in.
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
  keyR: number
  keyG: number
  keyB: number
  keyCb: number
  keyCr: number
  /** Length of the key's chroma vector — the screen hue's excursion from luma. */
  keyLen: number
  similarity: number
  /** `similarity + softness` — beyond this a pixel is fully kept. */
  outer: number
  spill: number
}

/** How far past the cut (in chroma units) edge contamination is hunted for. */
const SPILL_REACH = 0.45

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))
const clamp255 = (value: number): number => Math.min(255, Math.max(0, value))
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
  // Same integer BT.601 chroma as the pixel loop, so the key's own colour measures exactly 0.
  const keyCb = (-43 * rgb.r - 85 * rgb.g + 128 * rgb.b + 128) >> 8
  const keyCr = (128 * rgb.r - 107 * rgb.g - 21 * rgb.b + 128) >> 8
  return {
    keyR: rgb.r,
    keyG: rgb.g,
    keyB: rgb.b,
    keyCb,
    keyCr,
    keyLen: Math.sqrt(keyCb * keyCb + keyCr * keyCr) || 1,
    similarity,
    outer: Math.min(2, similarity + softness),
    spill,
  }
}

/**
 * Key one RGBA buffer in place.
 *
 * A pixel closer to the key than `similarity` is cut; across the next `softness` its alpha fades
 * from cut to kept. Within reach of the cut, chroma pointing along the screen hue means the pixel
 * is still mixed with the screen, so its alpha is lowered by that fraction and its colour is
 * unmixed from the screen colour; `spill` then pulls the remaining screen-hue chroma out of the
 * recovered foreground. Cut pixels are written as (0, 0, 0, 0).
 *
 * When `width` and `height` describe the buffer, the pass finds the box of non-transparent pixels
 * first and only touches that box — a scaled sticker or picture-in-picture clip in a 1080p frame
 * costs its own area, not the whole canvas. The scan is one byte per pixel and transparent pixels
 * are skipped by the key anyway, so the shortcut is exact.
 */
export function chromaKeyPixels(
  data: Uint8ClampedArray,
  resolved: ResolvedChromaKey,
  width?: number,
  height?: number,
): void {
  const { keyR, keyG, keyB, keyCb, keyCr, keyLen, similarity, outer, spill } = resolved
  const band = outer - similarity
  const reach = outer + SPILL_REACH
  const ux = keyCb / keyLen
  const uy = keyCr / keyLen
  // A shadow across the screen is the screen colour multiplied down: its brightness changes,
  // its chromaticity (colour ratios) does not. Chroma distance alone sees that as "different
  // from the key" and leaves a ghost shadow; chromaticity brings it back to the cut.
  const keySum = keyR + keyG + keyB
  const shadowTol = keySum > 0 ? similarity * 0.12 : 0
  const shadowTolSq = shadowTol * shadowTol
  const kr = keySum > 0 ? keyR / keySum : 0
  const kg = keySum > 0 ? keyG / keySum : 0
  const kb = keySum > 0 ? keyB / keySum : 0

  const grid =
    width !== undefined &&
    height !== undefined &&
    width > 0 &&
    height > 0 &&
    width * height * 4 === data.length
  const cols = grid ? width! : data.length / 4
  const rows = grid ? height! : 1
  // Distances are compared in squared 0..255 chroma units; sqrt runs only near the edge.
  const simSq = (similarity * 128) ** 2
  const outerSq = (outer * 128) ** 2
  const reachSq = (reach * 128) ** 2
  const maxMagnitudeSq = (keyLen * 1.15) ** 2

  let x0 = 0
  let y0 = 0
  let x1 = cols - 1
  let y1 = rows - 1
  if (grid) {
    let minX = cols
    let minY = rows
    let maxX = -1
    let maxY = -1
    for (let y = 0; y < rows; y += 1) {
      const row = y * cols
      for (let x = 0; x < cols; x += 1) {
        if (data[(row + x) * 4 + 3] === 0) continue
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
    if (maxX < 0) return
    x0 = minX
    y0 = minY
    x1 = maxX
    y1 = maxY
  }

  for (let y = y0; y <= y1; y += 1) {
    const rowStart = (y * cols + x0) * 4
    const rowEnd = (y * cols + x1) * 4 + 3
    for (let i = rowStart; i <= rowEnd; i += 4) {
      const alphaIn = data[i + 3]!
      if (alphaIn === 0) continue
      const r = data[i]!
      const g = data[i + 1]!
      const b = data[i + 2]!

      // 0) Screen colour itself: the chroma distance alone cuts it, skipping the colour-ratio
      // divisions below (the common case across most of a green screen).
      const cb = (-43 * r - 85 * g + 128 * b + 128) >> 8
      const cr = (128 * r - 107 * g - 21 * b + 128) >> 8
      const dcb = cb - keyCb
      const dcr = cr - keyCr
      const d2 = dcb * dcb + dcr * dcr
      if (d2 <= simSq) {
        data[i] = 0
        data[i + 1] = 0
        data[i + 2] = 0
        data[i + 3] = 0
        continue
      }

      // 1) Shadowed screen: same colour ratios as the key, any brightness → cut.
      if (shadowTolSq > 0) {
        const sum = r + g + b
        if (sum > 0) {
          const dr = r / sum - kr
          const dg = g / sum - kg
          const db = b / sum - kb
          if (dr * dr + dg * dg + db * db <= shadowTolSq) {
            data[i] = 0
            data[i + 1] = 0
            data[i + 2] = 0
            data[i + 3] = 0
            continue
          }
        }
      }

      // 2) Soft band alpha from the chroma distance.
      let alpha: number
      if (d2 >= outerSq) alpha = 1
      else alpha = (Math.sqrt(d2) / 128 - similarity) / band

      // 3) Screen-hue contamination: a pixel mixed with the screen keeps part of the key's chroma
      // direction. Near the cut, and no more saturated than the screen itself, that fraction is
      // its screen share, so open the alpha up.
      const proj = cb * ux + cr * uy
      const near = d2 <= reachSq
      if (alpha > 0 && near && proj > 0) {
        if (cb * cb + cr * cr <= maxMagnitudeSq) {
          const ratio = Math.min(1, proj / keyLen)
          const edge = 1 - ratio
          if (edge < alpha) alpha = edge
        }
      }

      if (alpha <= 0.02) {
        data[i] = 0
        data[i + 1] = 0
        data[i + 2] = 0
        data[i + 3] = 0
        continue
      }

      // 4) Colour decontamination: C = αF + (1-α)B → F = (C - (1-α)B) / α.
      let rr = r
      let gg = g
      let bb = b
      if (alpha < 0.999) {
        const inv = 1 - alpha
        rr = clamp255((r - inv * keyR) / alpha)
        gg = clamp255((g - inv * keyG) / alpha)
        bb = clamp255((b - inv * keyB) / alpha)
      }

      // 5) Directional despill on the recovered foreground: remove the chroma pointing along the
      // screen hue; other hues (orange, red, yellow) have a negative projection and are untouched.
      if (spill > 0 && (alpha < 0.999 || (near && proj > 0))) {
        const luma = 0.299 * rr + 0.587 * gg + 0.114 * bb
        const fcb = (bb - luma) * 0.564
        const fcr = (rr - luma) * 0.713
        const fp = fcb * ux + fcr * uy
        if (fp > 0) {
          const mag = Math.sqrt(fcb * fcb + fcr * fcr)
          const align = mag > 0 ? fp / mag : 0
          const remove = fp * spill * align
          const ncb = fcb - ux * remove
          const ncr = fcr - uy * remove
          rr = clamp255(luma + 1.402 * ncr)
          gg = clamp255(luma - 0.344136 * ncb - 0.714136 * ncr)
          bb = clamp255(luma + 1.772 * ncb)
        }
      }

      data[i] = rr
      data[i + 1] = gg
      data[i + 2] = bb
      data[i + 3] = alpha * alphaIn
    }
  }
}

/**
 * The slice of a 2D context the key needs, written structurally so a Node-side host (typechecking
 * without DOM libs) can import this module; a real `CanvasRenderingContext2D` satisfies it.
 */
export interface PixelContext {
  getImageData?(x: number, y: number, width: number, height: number): { data: Uint8ClampedArray }
  putImageData?(image: { data: Uint8ClampedArray }, x: number, y: number): void
}

/** Run the key over a painted clip layer. A context without pixel access (a recording stand-in) is left alone. */
export function applyChromaKey(
  ctx: PixelContext,
  key: ChromaKey,
  width: number,
  height: number,
): void {
  const resolved = resolveChromaKey(key)
  if (!resolved) return
  if (typeof ctx.getImageData !== 'function' || typeof ctx.putImageData !== 'function') return
  const image = ctx.getImageData(0, 0, width, height)
  chromaKeyPixels(image.data, resolved, width, height)
  ctx.putImageData(image, 0, 0)
}
