/**
 * A picture that fits a reply, downscaled the way `Read` does it.
 *
 * The API's ceiling is 5 MB once an image is base64-encoded; base64 inflates by 4/3, so the raw
 * bytes may be at most `IMAGE_LIMITS.MAX_RAW_SIZE` (~3.9 MB). `Read` treats an oversized file the
 * same way: shrink it rather than hand the model something the API will refuse. A tall page shot
 * can cross that line at a large `--height`, so the reply gets the same treatment instead of
 * silently dropping the picture.
 *
 * The order is `Read`'s: downscale the longest edge to the optimal 1568 px, re-encode as PNG, and
 * fall back to JPEG at 90 then 75 quality if the PNG still does not fit. `null` means it could not
 * be made small enough (or this host has no image renderer), and the caller says so.
 */

import { IMAGE_LIMITS } from '../utils/files.ts'
import { loadSharp } from '../masking/sharp-runtime.ts'

export interface FittedImage {
  /** base64 of the fitted picture, ready for a tool reply. */
  data: string
  mimeType: 'image/png' | 'image/jpeg'
  sizeBytes: number
}

/** The longest edge `Read` targets before the byte fallbacks run. */
const OPTIMAL_EDGE = IMAGE_LIMITS.OPTIMAL_EDGE

export async function fitImageForReply(buffer: Buffer): Promise<FittedImage | null> {
  // Already a reply-sized PNG (the caller renders pages as PNG): nothing to do.
  if (buffer.length <= IMAGE_LIMITS.MAX_RAW_SIZE) {
    return { data: buffer.toString('base64'), mimeType: 'image/png', sizeBytes: buffer.length }
  }

  try {
    const sharp = await loadSharp()
    const metadata = await sharp(buffer).metadata()
    if (!metadata.width || !metadata.height) return null

    const maxEdge = Math.max(metadata.width, metadata.height)
    const scale = maxEdge > OPTIMAL_EDGE ? OPTIMAL_EDGE / maxEdge : 1
    const width = Math.max(1, Math.round(metadata.width * scale))
    const height = Math.max(1, Math.round(metadata.height * scale))
    const sized = () => sharp(buffer).resize(width, height, { fit: 'inside' })

    // PNG keeps text crisp; JPEG is the fallback for a page that is simply too many pixels.
    let output = await sized().png().toBuffer()
    let mimeType: FittedImage['mimeType'] = 'image/png'
    if (output.length > IMAGE_LIMITS.MAX_RAW_SIZE) {
      output = await sized().jpeg({ quality: IMAGE_LIMITS.JPEG_QUALITY_HIGH }).toBuffer()
      mimeType = 'image/jpeg'
    }
    if (output.length > IMAGE_LIMITS.MAX_RAW_SIZE) {
      output = await sized().jpeg({ quality: IMAGE_LIMITS.JPEG_QUALITY_FALLBACK }).toBuffer()
    }
    if (output.length > IMAGE_LIMITS.MAX_RAW_SIZE) return null

    return { data: output.toString('base64'), mimeType, sizeBytes: output.length }
  } catch {
    // No sharp, or bytes that are not a picture: the caller's own message is the answer.
    return null
  }
}
