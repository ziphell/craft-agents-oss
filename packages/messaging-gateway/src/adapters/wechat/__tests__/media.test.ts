/**
 * Media + text primitives for the WeChat channel.
 *
 * These two modules carry the failure modes that are expensive to debug from
 * the chat side: a wrong AES envelope shows up as a broken image on the phone
 * (no error anywhere), and un-stripped markdown shows up as literal asterisks.
 * Both are cheaper to pin here than to rediscover on a device.
 */

import { describe, expect, it } from 'bun:test'
import {
  MEDIA_KEY_BYTES,
  buildCdnUploadUrl,
  decodeBase64MediaAesKey,
  decryptAes128Ecb,
  encodeOutboundMediaAesKey,
  encryptedSize,
  encryptAes128Ecb,
  extensionForMime,
  md5Hex,
  newMediaKey,
  parseAesKeyCandidate,
  safeMediaFilename,
  sniffImage,
} from '../media'
import { splitMessage, stripMarkdown } from '../format'

const KEY_HEX = '00112233445566778899aabbccddeeff'
const KEY = Buffer.from(KEY_HEX, 'hex')

describe('wechat media: AES-128-ECB envelope', () => {
  it('round-trips a payload and pads to the next block', () => {
    const plaintext = Buffer.from('微信 iLink 附件载荷', 'utf-8')
    const ciphertext = encryptAes128Ecb(plaintext, KEY)

    expect(ciphertext.length).toBe(encryptedSize(plaintext.length))
    expect(ciphertext.length).toBeGreaterThan(plaintext.length)
    expect(decryptAes128Ecb(ciphertext, KEY).equals(plaintext)).toBe(true)
  })

  it('pads an already-block-aligned payload with a full block', () => {
    const plaintext = Buffer.alloc(16, 0x41)
    const ciphertext = encryptAes128Ecb(plaintext, KEY)
    expect(ciphertext.length).toBe(32)
    expect(decryptAes128Ecb(ciphertext, KEY).equals(plaintext)).toBe(true)
  })

  it('rejects keys that are not 16 bytes', () => {
    expect(() => encryptAes128Ecb(Buffer.from('x'), Buffer.alloc(8))).toThrow(/16 bytes/)
    expect(() => decryptAes128Ecb(Buffer.alloc(16), Buffer.alloc(32))).toThrow(/16 bytes/)
  })

  it('fails loudly when the ciphertext is not block aligned', () => {
    expect(() => decryptAes128Ecb(Buffer.alloc(20), KEY)).toThrow()
  })

  it('computes iLink wire sizes', () => {
    expect(encryptedSize(0)).toBe(16)
    expect(encryptedSize(1)).toBe(16)
    expect(encryptedSize(15)).toBe(16)
    expect(encryptedSize(16)).toBe(32)
    expect(encryptedSize(1000)).toBe(1008)
  })

  it('mints distinct 16-byte keys and stable md5 digests', () => {
    const a = newMediaKey()
    const b = newMediaKey()
    expect(a.length).toBe(MEDIA_KEY_BYTES)
    expect(a.equals(b)).toBe(false)
    expect(md5Hex(Buffer.from('abc'))).toBe('900150983cd24fb0d6963f7d28e17f72')
  })
})

describe('wechat media: AES key encodings', () => {
  it('encodes outbound keys as base64 of the hex text', () => {
    const encoded = encodeOutboundMediaAesKey(KEY)
    expect(Buffer.from(encoded, 'base64').toString('utf-8')).toBe(KEY_HEX)
  })

  it('parses a raw 32-char hex key', () => {
    expect(parseAesKeyCandidate(KEY_HEX, true)?.equals(KEY)).toBe(true)
    expect(parseAesKeyCandidate(KEY_HEX, false)?.equals(KEY)).toBe(true)
  })

  it('parses base64-of-hex (the file/voice layout)', () => {
    const encoded = encodeOutboundMediaAesKey(KEY)
    expect(parseAesKeyCandidate(encoded, false)?.equals(KEY)).toBe(true)
  })

  it('parses base64-of-raw-bytes', () => {
    const encoded = KEY.toString('base64')
    expect(parseAesKeyCandidate(encoded, false)?.equals(KEY)).toBe(true)
  })

  it('returns null for unusable input instead of throwing', () => {
    expect(parseAesKeyCandidate(undefined)).toBeNull()
    expect(parseAesKeyCandidate('')).toBeNull()
    expect(parseAesKeyCandidate('not-a-key')).toBeNull()
    expect(parseAesKeyCandidate(Buffer.alloc(8))).toBeNull()
  })

  it('exposes the base64 helper used internally', () => {
    expect(decodeBase64MediaAesKey(encodeOutboundMediaAesKey(KEY))?.equals(KEY)).toBe(true)
  })
})

describe('wechat media: CDN + filenames', () => {
  it('encodes both query values', () => {
    const url = buildCdnUploadUrl('https://cdn.example/c2c/', 'a+b=c/d', 'craft-image-1.jpg')
    expect(url.startsWith('https://cdn.example/c2c/upload?')).toBe(true)
    expect(url).toContain('encrypted_query_param=a%2Bb%3Dc%2Fd')
    expect(url).toContain('filekey=craft-image-1.jpg')
  })

  it('sanitises message ids that carry separators', () => {
    expect(safeMediaFilename('wechat-image', 'jpg', 'a/b\\c')).toBe('wechat-image-a_b_c.jpg')
    expect(safeMediaFilename('wechat-file', '.pdf')).toBe('wechat-file-msg.pdf')
  })

  it('maps mime types to extensions', () => {
    expect(extensionForMime('image/png')).toBe('.png')
    expect(extensionForMime(undefined)).toBe('.bin')
    expect(extensionForMime('application/x-unknown')).toBe('.bin')
  })
})

describe('wechat media: image sniffing', () => {
  it('recognises the formats phones actually send', () => {
    expect(sniffImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]))).toEqual({
      ext: '.png',
      mime: 'image/png',
    })
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toEqual({ ext: '.jpg', mime: 'image/jpeg' })
    expect(sniffImage(Buffer.from('GIF89a......', 'ascii'))).toEqual({ ext: '.gif', mime: 'image/gif' })
  })

  it('recognises ISO-BMFF brands (HEIC / AVIF)', () => {
    const heic = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic', 'ascii')])
    expect(sniffImage(heic)).toEqual({ ext: '.heic', mime: 'image/heic' })

    const avif = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypavif', 'ascii')])
    expect(sniffImage(avif)).toEqual({ ext: '.avif', mime: 'image/avif' })
  })

  it('returns null for unknown bytes', () => {
    expect(sniffImage(Buffer.from('plain text', 'utf-8'))).toBeNull()
  })
})

describe('wechat formatting', () => {
  it('strips markdown markers but keeps structure', () => {
    const input = [
      '# 标题',
      '',
      '**加粗** 和 *斜体* 与 ~~删除~~',
      '- 项目一',
      '- 项目二',
      '',
      '> 引用',
      '',
      '[链接](https://example.com)',
      '',
      '```ts',
      'const a = 1',
      '```',
      '',
      '行内 `code` 结束',
    ].join('\n')

    const plain = stripMarkdown(input)
    expect(plain).not.toContain('**')
    expect(plain).not.toContain('```')
    expect(plain).not.toContain('# 标题')
    expect(plain).toContain('标题')
    expect(plain).toContain('• 项目一')
    expect(plain).toContain('const a = 1')
    expect(plain).toContain('链接')
    expect(plain).not.toContain('https://example.com')
    expect(plain).toContain('行内 code 结束')
  })

  it('splits long replies preferring newlines and never emits empty chunks', () => {
    const chunks = splitMessage('a'.repeat(2500), 2000)
    expect(chunks.length).toBe(2)
    expect(chunks.every((chunk) => chunk.length > 0)).toBe(true)

    const lines = Array.from({ length: 40 }, (_, i) => `第 ${i} 行内容`).join('\n')
    const split = splitMessage(lines, 100)
    expect(split.every((chunk) => chunk.length <= 100)).toBe(true)
    expect(split.join('')).toBe(lines)
  })

  it('returns no chunks for an empty string', () => {
    expect(splitMessage('', 100)).toEqual([])
  })
})
