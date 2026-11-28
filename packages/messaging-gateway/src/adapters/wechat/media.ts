/**
 * WeChat iLink media primitives.
 *
 * iLink never exposes plaintext media. Every image / file / voice blob is
 * AES-128-ECB encrypted with a per-message key, and the two directions differ
 * in where that key comes from:
 *
 *   - inbound:  the key travels with the item (`image_item.aeskey`,
 *               `media.aes_key`) as hex or as base64-of-hex;
 *   - outbound: we mint a fresh 16-byte key per upload and ship it inside
 *               `media.aes_key` as base64 of the key's hex text.
 *
 * Wire sizes are block-rounded, so `encryptedSize()` is what the API expects
 * in `filesize` while `rawsize` stays the plaintext length. Getting that pair
 * wrong makes iLink accept the upload and then drop the message silently.
 */

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

/** AES-128 key length in bytes. iLink media keys are always this size. */
export const MEDIA_KEY_BYTES = 16

/** AES block size in bytes — also the PKCS#7 padding granularity. */
const AES_BLOCK_BYTES = 16

export function isValidMediaKey(key: Buffer): boolean {
  return key.length === MEDIA_KEY_BYTES
}

/** Mint a fresh per-upload media key. */
export function newMediaKey(): Buffer {
  return randomBytes(MEDIA_KEY_BYTES)
}

function assertUsableKey(key: Buffer): void {
  if (!isValidMediaKey(key)) {
    throw new Error(`WeChat media keys are 16 bytes (got ${key.length})`)
  }
}

/**
 * PKCS#7-pad and encrypt. `null` IV is required for ECB — Node throws on any
 * other value, so the call is deliberately explicit here.
 */
export function encryptAes128Ecb(plaintext: Buffer, key: Buffer): Buffer {
  assertUsableKey(key)
  const cipher = createCipheriv('aes-128-ecb', key, null)
  return Buffer.concat([cipher.update(plaintext), cipher.final()])
}

/**
 * Decrypt and strip PKCS#7 padding. Throws when the ciphertext length is not
 * block-aligned or the padding is invalid — both mean "wrong key", which the
 * caller must treat as a dropped attachment rather than storing the ciphertext.
 */
export function decryptAes128Ecb(ciphertext: Buffer, key: Buffer): Buffer {
  assertUsableKey(key)
  const decipher = createDecipheriv('aes-128-ecb', key, null)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()])
}

/** Ciphertext size iLink expects for a given plaintext size. */
export function encryptedSize(plaintextSize: number): number {
  if (plaintextSize < 0) throw new Error('plaintextSize must be non-negative')
  return (Math.floor(plaintextSize / AES_BLOCK_BYTES) + 1) * AES_BLOCK_BYTES
}

export function md5Hex(content: Buffer): string {
  return createHash('md5').update(content).digest('hex')
}

/**
 * Outbound encoding: base64 of the key's *hex text*, not base64 of the raw
 * bytes. iLink decodes the payload and parses it as hex, so base64-of-bytes
 * produces a key mismatch that only shows up as a broken image on the phone.
 */
export function encodeOutboundMediaAesKey(key: Buffer): string {
  assertUsableKey(key)
  return Buffer.from(key.toString('hex'), 'utf-8').toString('base64')
}

/**
 * Decode iLink's base64 key blob: base64 of either the raw 16 bytes or the
 * 32-char hex text (file/voice media uses the latter).
 */
export function decodeBase64MediaAesKey(value: string): Buffer | null {
  const candidate = value.trim()
  if (!candidate) return null
  const padded = candidate + '='.repeat((4 - (candidate.length % 4)) % 4)

  for (const decode of [
    () => Buffer.from(padded, 'base64'),
    () => Buffer.from(padded.replace(/-/g, '+').replace(/_/g, '/'), 'base64'),
  ]) {
    let decoded: Buffer
    try {
      decoded = decode()
    } catch {
      continue
    }
    if (decoded.length === MEDIA_KEY_BYTES) return decoded

    const asText = decoded.toString('utf-8').trim()
    if (!/^[0-9a-fA-F]{32}$/.test(asText)) continue
    const key = Buffer.from(asText, 'hex')
    if (isValidMediaKey(key)) return key
  }
  return null
}

/**
 * Parse one media key candidate, accepting raw bytes, 32-char hex, or the
 * base64 wrappers above. `preferHex` matters for image items, where the key
 * sits in a field that iLink fills with hex.
 */
export function parseAesKeyCandidate(value: unknown, preferHex = false): Buffer | null {
  if (Buffer.isBuffer(value)) return isValidMediaKey(value) ? value : null
  if (!(typeof value === 'string') || !value.trim()) return null

  const raw = value.trim()
  const fromHex = (): Buffer | null => {
    if (!/^[0-9a-fA-F]{32}$/.test(raw)) return null
    const key = Buffer.from(raw, 'hex')
    return isValidMediaKey(key) ? key : null
  }
  const fromBase64 = (): Buffer | null => decodeBase64MediaAesKey(raw)

  const parsers = preferHex ? [fromHex, fromBase64] : [fromBase64, fromHex]
  for (const parse of parsers) {
    const key = parse()
    if (key) return key
  }
  return null
}

/**
 * Fallback upload URL used when `getuploadurl` answers with only an
 * `upload_param` (no `upload_full_url`). Both query values are fully encoded —
 * the param is base64 and routinely carries `+` / `=`.
 */
export function buildCdnUploadUrl(cdnBaseUrl: string, uploadParam: string, filekey: string): string {
  return (
    `${cdnBaseUrl.replace(/\/+$/, '')}/upload` +
    `?encrypted_query_param=${encodeURIComponent(uploadParam)}` +
    `&filekey=${encodeURIComponent(filekey)}`
  )
}

/**
 * Build a filename for a media blob. iLink round-trips the `filekey` through
 * CDN query strings, so path separators would corrupt the request.
 */
export function safeMediaFilename(prefix: string, extension: string, messageId?: string): string {
  const ext = extension ? (extension.startsWith('.') ? extension : `.${extension}`) : ''
  const safeId = (messageId || 'msg').replace(/[/\\]/g, '_').replace(/[^\w.@-]/g, '_')
  return `${prefix}-${safeId}${ext}`
}

export interface SniffedImage {
  ext: string
  mime: string
}

/** HEIC/HEIF/AVIF brands share the ISO-BMFF `ftyp` box. */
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

/**
 * Name an inbound image by what its bytes actually are. iLink labels every
 * image `image/*`, and phone cameras ship HEIC, so trusting the declared type
 * means handing the model a `.bin` it cannot read.
 */
export function sniffImage(content: Buffer): SniffedImage | null {
  if (content.length >= 8 && content.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { ext: '.png', mime: 'image/png' }
  }
  if (content.length >= 3 && content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' }
  }
  if (content.length >= 6) {
    const head = content.subarray(0, 6).toString('ascii')
    if (head === 'GIF87a' || head === 'GIF89a') return { ext: '.gif', mime: 'image/gif' }
  }
  if (content.length >= 2 && content[0] === 0x42 && content[1] === 0x4d) {
    return { ext: '.bmp', mime: 'image/bmp' }
  }
  if (content.length >= 12 && content.subarray(0, 4).toString('ascii') === 'RIFF' && content.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { ext: '.webp', mime: 'image/webp' }
  }
  if (content.length >= 12 && content.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = content.subarray(8, 12).toString('ascii')
    return ISO_BMFF_BRANDS[brand] ?? null
  }
  return null
}

/** Extension for a mime type, used when the sender gave us none. */
const MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/heic': '.heic',
  'application/pdf': '.pdf',
  'application/zip': '.zip',
  'audio/mpeg': '.mp3',
  'audio/wav': '.wav',
  'audio/silk': '.silk',
  'video/mp4': '.mp4',
}

export function extensionForMime(mimeType: string | undefined): string {
  if (!mimeType) return '.bin'
  return MIME_EXT[mimeType.toLowerCase()] ?? '.bin'
}
