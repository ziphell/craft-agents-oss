/**
 * The per-frame measurements behind picture-change analysis.
 *
 * Pure functions over RGBA pixels, shared by the recording sampler (which runs them inside the
 * decoding page) and the timeline analyser (which runs them in Node over rendered frames). They are
 * self-contained on purpose: the sampler serialises their source into the page script, so each one
 * must only use its parameters and literals — no module-level helpers or closures.
 */

export interface MotionGrid {
  gw: number
  gh: number
}

/** The downscaled luma grid's shape for a frame — ~32 cells on the longer edge. */
export function motionGridSize(width: number, height: number): MotionGrid {
  return {
    gw: width >= height ? 32 : Math.max(4, Math.round((32 * width) / height)),
    gh: width >= height ? Math.max(4, Math.round((32 * height) / width)) : 32,
  }
}

export interface MotionFeatures {
  /** Full-resolution luma (0..255). */
  gray: Uint8Array
  /** Mean luma, 0..1. */
  brightness: number
  /** Mean RGB of the frame, 0..255 — compact colour signal for the timeline. */
  rgb: [number, number, number]
  /** 128-bin HSV histogram, normalised. */
  hist: Float64Array
  /** Luma averaged into the `gw × gh` grid. */
  luma: Float32Array
}

/** Reduce one RGBA frame to the numbers every pair comparison reads. */
export function motionFeatures(
  pixels: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  gw: number,
  gh: number,
): MotionFeatures {
  const total = width * height
  const gray = new Uint8Array(total)
  let brightSum = 0
  let redSum = 0
  let greenSum = 0
  let blueSum = 0
  for (let i = 0, p = 0; i < total; i += 1, p += 4) {
    const rp = pixels[p]!
    const gp = pixels[p + 1]!
    const bp = pixels[p + 2]!
    const g = (rp * 77 + gp * 150 + bp * 29) >> 8
    gray[i] = g
    brightSum += g
    redSum += rp
    greenSum += gp
    blueSum += bp
  }
  const brightness = total ? brightSum / (255 * total) : 0
  const rgb: [number, number, number] = total
    ? [Math.round(redSum / total), Math.round(greenSum / total), Math.round(blueSum / total)]
    : [0, 0, 0]

  const hist = new Float64Array(128)
  let counted = 0
  const pixelStep = total > 40000 ? 2 : 1
  for (let i = 0, p = 0; i < total; i += 1, p += 4) {
    if (i % pixelStep !== 0) continue
    const r = pixels[p]! / 255
    const g = pixels[p + 1]! / 255
    const b = pixels[p + 2]! / 255
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const d = max - min
    const s = max === 0 ? 0 : d / max
    const v = max
    let hb = 0
    if (s >= 0.15 && d > 1e-6) {
      let h = 0
      if (max === r) h = ((g - b) / d) % 6
      else if (max === g) h = (b - r) / d + 2
      else h = (r - g) / d + 4
      if (h < 0) h += 6
      hb = Math.floor((h * 8) / 6) % 8
    }
    const sb = Math.min(3, Math.floor(s * 4))
    const vb = Math.min(3, Math.floor(v * 4))
    hist[hb * 16 + sb * 4 + vb]! += 1
    counted += 1
  }
  if (counted > 0) for (let i = 0; i < 128; i += 1) hist[i]! /= counted

  const luma = new Float32Array(gw * gh)
  const counts = new Float32Array(gw * gh)
  for (let y = 0; y < height; y += 1) {
    const gy = Math.min(gh - 1, Math.floor((y * gh) / height))
    for (let x = 0; x < width; x += 1) {
      const gx = Math.min(gw - 1, Math.floor((x * gw) / width))
      const cell = gy * gw + gx
      luma[cell]! += gray[y * width + x]!
      counts[cell]! += 1
    }
  }
  for (let i = 0; i < luma.length; i += 1) if (counts[i]! > 0) luma[i]! /= counts[i]!
  return { gray, brightness, rgb, hist, luma }
}

/** Mean absolute luma difference, 0..1. */
export function motionMad(a: Uint8Array, b: Uint8Array): number {
  let sum = 0
  for (let i = 0; i < a.length; i += 1) sum += Math.abs(a[i]! - b[i]!)
  const value = a.length ? sum / (a.length * 255) : 0
  return value < 0 ? 0 : value > 1 ? 1 : value
}

/** HSV histogram chi-square distance, 0..1. */
export function motionHistDistance(a: Float64Array, b: Float64Array): number {
  let sum = 0
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i]!
    const y = b[i]!
    if (x + y > 0) sum += ((x - y) * (x - y)) / (x + y)
  }
  const value = sum * 0.5
  return value < 0 ? 0 : value > 1 ? 1 : value
}

/** Structural similarity of the downscaled luma grids, 0..1. */
export function motionSsim(a: Float32Array, b: Float32Array, gw: number, gh: number): number {
  const w = Math.min(4, gw, gh)
  const windowStep = Math.max(1, Math.floor(w / 2))
  const C1 = 6.5025
  const C2 = 58.5225
  let total = 0
  let windows = 0
  for (let y = 0; y + w <= gh; y += windowStep) {
    for (let x = 0; x + w <= gw; x += windowStep) {
      let sumA = 0
      let sumB = 0
      let sumAA = 0
      let sumBB = 0
      let sumAB = 0
      for (let dy = 0; dy < w; dy += 1) {
        for (let dx = 0; dx < w; dx += 1) {
          const index = (y + dy) * gw + x + dx
          const va = a[index]!
          const vb = b[index]!
          sumA += va
          sumB += vb
          sumAA += va * va
          sumBB += vb * vb
          sumAB += va * vb
        }
      }
      const cnt = w * w
      const muA = sumA / cnt
      const muB = sumB / cnt
      const varA = Math.max(0, sumAA / cnt - muA * muA)
      const varB = Math.max(0, sumBB / cnt - muB * muB)
      const cov = sumAB / cnt - muA * muB
      total += ((2 * muA * muB + C1) * (2 * cov + C2)) / ((muA * muA + muB * muB + C1) * (varA + varB + C2))
      windows += 1
    }
  }
  if (!windows) return 1
  const value = total / windows
  return value < 0 ? 0 : value > 1 ? 1 : value
}

/**
 * Residual MAD after the best pan/zoom shift, divided by unshifted MAD, 0..1.
 *
 * Low means the same geometry moved coherently (a whip pan or dolly); a cut or dissolve has no
 * single shift that maps one frame onto the other, so its value stays close to 1.
 */
export function motionAligned(a: Float32Array, b: Float32Array, gw: number, gh: number): number {
  // No nested function expressions here: this function is serialised into the decoding page via
  // toString(), and a bundler that injects its own naming helper inside a function would leave the
  // page script calling an undefined module-scope symbol.
  const count = a.length
  let meanA = 0
  let meanB = 0
  for (let i = 0; i < count; i += 1) {
    meanA += a[i]!
    meanB += b[i]!
  }
  meanA /= Math.max(1, count)
  meanB /= Math.max(1, count)
  let varianceA = 0
  let varianceB = 0
  for (let i = 0; i < count; i += 1) {
    const da = a[i]! - meanA
    const db = b[i]! - meanB
    varianceA += da * da
    varianceB += db * db
  }
  const sdA = Math.sqrt(varianceA / Math.max(1, count)) || 1
  const sdB = Math.sqrt(varianceB / Math.max(1, count)) || 1
  const na = new Float32Array(count)
  const nb = new Float32Array(count)
  let rawSum = 0
  for (let i = 0; i < count; i += 1) {
    const va = (a[i]! - meanA) / sdA
    const vb = (b[i]! - meanB) / sdB
    na[i] = va
    nb[i] = vb
    rawSum += Math.abs(va - vb)
  }
  const rawMad = rawSum / Math.max(1, count)
  if (rawMad < 0.02) return 1
  const cx = (gw - 1) / 2
  const cy = (gh - 1) / 2
  const maxShift = Math.max(2, Math.floor(Math.min(gw, gh) / 3))
  const scales = [0.55, 0.65, 0.75, 0.85, 0.95, 1, 1.08, 1.18, 1.3, 1.45, 1.65, 1.9]
  let best = rawMad
  for (const scale of scales) {
    const inv = 1 / scale
    for (let dy = -maxShift; dy <= maxShift; dy += 1) {
      for (let dx = -maxShift; dx <= maxShift; dx += 1) {
        if (scale === 1 && dx === 0 && dy === 0) continue
        let sum = 0
        let n = 0
        for (let y = 0; y < gh; y += 2) {
          const yy = Math.round(cy + (y - cy) * inv + dy)
          if (yy < 0 || yy >= gh) continue
          for (let x = 0; x < gw; x += 2) {
            const xx = Math.round(cx + (x - cx) * inv + dx)
            if (xx < 0 || xx >= gw) continue
            sum += Math.abs(na[yy * gw + xx]! - nb[y * gw + x]!)
            n += 1
          }
        }
        if (n > 0) {
          const mad = sum / n
          if (mad < best) best = mad
        }
      }
    }
    if (best <= rawMad * 0.25) {
      const ratio = best / rawMad
      return ratio < 0 ? 0 : ratio > 1 ? 1 : ratio
    }
  }
  const ratio = best / rawMad
  return ratio < 0 ? 0 : ratio > 1 ? 1 : ratio
}

export interface MotionSamplePlan {
  times: number[]
  stride: number
  widened: boolean
}

/**
 * Sample moments for `analyze` mode: the interval asked for when it fits the ceiling, or evenly
 * spread over the whole range when it does not — never the first `ceiling` moments and then stop.
 */
export function planMotionSampleTimes(
  rangeStartMs: number,
  rangeEndMs: number,
  stepMs: number,
  ceilingFrames: number,
): MotionSamplePlan {
  const span = Math.max(0, rangeEndMs - rangeStartMs)
  const step = Math.max(stepMs, 1)
  const ceiling = Math.max(1, Math.round(ceilingFrames))
  const stride = Math.max(step, Math.ceil(span / ceiling) || step)
  const times: number[] = []
  if (stride > step) {
    for (let i = 0; i < ceiling; i += 1) {
      times.push(rangeStartMs + (span * i) / Math.max(1, ceiling - 1))
    }
  } else {
    for (let t = rangeStartMs; t <= rangeEndMs; t += stride) times.push(t)
    // Always append the tail when the grid leaves more than 1ms: the old
    // half-stride threshold silently dropped the end of non-multiple ranges.
    if (times.length && rangeEndMs - times[times.length - 1]! > 1) {
      times.push(rangeEndMs)
    }
  }
  // A tail within one stride of the last grid sample can push the count one
  // over the ceiling; thin evenly, keeping first and tail, so callers never
  // get more samples than they asked for.
  let widened = stride > step
  if (times.length > ceiling) {
    const thinned: number[] = []
    for (let i = 0; i < ceiling; i += 1) {
      const idx = ceiling === 1 ? 0 : Math.round((i * (times.length - 1)) / (ceiling - 1))
      const at = times[idx]!
      if (!thinned.includes(at)) thinned.push(at)
    }
    return { times: thinned, stride, widened: true }
  }
  return { times, stride, widened }
}
