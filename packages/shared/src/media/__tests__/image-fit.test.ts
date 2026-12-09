import { describe, expect, it } from 'bun:test'
import { randomBytes } from 'node:crypto'
import sharp from 'sharp'
import { fitImageForReply } from '../image-fit.ts'
import { IMAGE_LIMITS } from '../../utils/files.ts'

/**
 * A page shot is drawn at whatever height the caller asked for, so a tall one can cross the API's
 * image ceiling. `Read` answers that by shrinking the picture; `shot` does the same, and a picture
 * that already fits must come back untouched.
 */
describe('fitImageForReply', () => {
  it('downscales an oversized page until it fits a reply', async () => {
    const width = 2400
    const height = 2400
    const png = await sharp(randomBytes(width * height * 3), {
      raw: { width, height, channels: 3 },
    })
      .png()
      .toBuffer()
    expect(png.length).toBeGreaterThan(IMAGE_LIMITS.MAX_RAW_SIZE)

    const fitted = await fitImageForReply(png)
    expect(fitted).not.toBeNull()
    expect(fitted!.sizeBytes).toBeLessThanOrEqual(IMAGE_LIMITS.MAX_RAW_SIZE)

    const meta = await sharp(Buffer.from(fitted!.data, 'base64')).metadata()
    expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBeLessThanOrEqual(IMAGE_LIMITS.OPTIMAL_EDGE)
  })

  it('leaves a picture that already fits exactly as it was', async () => {
    const png = await sharp({
      create: { width: 200, height: 120, channels: 3, background: '#ffffff' },
    })
      .png()
      .toBuffer()

    const fitted = await fitImageForReply(png)
    expect(fitted).not.toBeNull()
    expect(fitted!.data).toBe(png.toString('base64'))
    expect(fitted!.mimeType).toBe('image/png')
    expect(fitted!.sizeBytes).toBe(png.length)
  })

  it('answers null for bytes that are not a picture', async () => {
    const huge = Buffer.alloc(IMAGE_LIMITS.MAX_RAW_SIZE + 1, 0x41)
    expect(await fitImageForReply(huge)).toBeNull()
  })
})
