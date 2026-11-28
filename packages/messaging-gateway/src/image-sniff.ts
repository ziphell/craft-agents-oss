/**
 * What an inbound image actually is, read from its first bytes.
 *
 * Chat platforms label every picture `image/*` and phone cameras ship HEIC, so a name built from
 * the declared type is a guess — and a file named `.bin` is a file no model will look at. Sniffing
 * the magic (and the ISO-BMFF brand, where HEIC/HEIF/AVIF live) is what lets the router name the
 * file correctly and decide whether it has to be re-encoded before the agent sees it.
 *
 * The list mirrors what phones and desktop clients actually send, not every format that exists:
 * a format not named here is left alone and keeps the name the adapter gave it.
 */

export interface SniffedImage {
  /** Extension with the dot, so it can be appended to a file name directly. */
  ext: string
  mime: string
}

/** HEIC/HEIF/AVIF share the ISO-BMFF `ftyp` box; the major brand at offset 8 says which. */
const ISO_BMFF_BRANDS: Record<string, SniffedImage> = {
  heic: { ext: '.heic', mime: 'image/heic' },
  heix: { ext: '.heic', mime: 'image/heic' },
  hevc: { ext: '.heic', mime: 'image/heic' },
  hevx: { ext: '.heic', mime: 'image/heic' },
  heim: { ext: '.heic', mime: 'image/heic' },
  heis: { ext: '.heic', mime: 'image/heic' },
  hevm: { ext: '.heic', mime: 'image/heic' },
  hevs: { ext: '.heic', mime: 'image/heic' },
  mif1: { ext: '.heif', mime: 'image/heif' },
  msf1: { ext: '.heif', mime: 'image/heif' },
  avif: { ext: '.avif', mime: 'image/avif' },
  avis: { ext: '.avif', mime: 'image/avif' },
}

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const TIFF_LE = Buffer.from([0x49, 0x49, 0x2a, 0x00])
const TIFF_BE = Buffer.from([0x4d, 0x4d, 0x00, 0x2a])

/** Name an inbound image by its bytes; `null` means "not a picture I recognise". */
export function sniffImage(content: Buffer): SniffedImage | null {
  if (content.length >= 8 && content.subarray(0, 8).equals(PNG_MAGIC)) {
    return { ext: '.png', mime: 'image/png' }
  }
  if (content.length >= 3 && content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' }
  }
  if (content.length >= 6) {
    const head = content.subarray(0, 6).toString('ascii')
    if (head === 'GIF87a' || head === 'GIF89a') return { ext: '.gif', mime: 'image/gif' }
  }
  // BMP and TIFF are recognised so they can be named (and then converted); no vision API reads them.
  if (content.length >= 2 && content[0] === 0x42 && content[1] === 0x4d) {
    return { ext: '.bmp', mime: 'image/bmp' }
  }
  if (
    content.length >= 4 &&
    (content.subarray(0, 4).equals(TIFF_LE) || content.subarray(0, 4).equals(TIFF_BE))
  ) {
    return { ext: '.tiff', mime: 'image/tiff' }
  }
  if (
    content.length >= 12 &&
    content.subarray(0, 4).toString('ascii') === 'RIFF' &&
    content.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp' }
  }
  if (content.length >= 12 && content.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = content.subarray(8, 12).toString('ascii')
    return ISO_BMFF_BRANDS[brand] ?? null
  }
  return null
}
