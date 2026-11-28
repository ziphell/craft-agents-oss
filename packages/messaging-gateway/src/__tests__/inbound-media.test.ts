/**
 * Inbound media: what a chat platform hands us, made usable before the model sees it.
 *
 * The bundled tools are replaced by a runner that records the command and writes the file the real
 * one would, so what is asserted here is the decision — which format goes through `normalize`, which
 * through `convert`, which is left alone — not sharp's decoding.
 */

import { afterEach, describe, expect, it } from 'bun:test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { CliRun } from '@craft-agent/shared/utils/cli-tool'
import {
  VOICE_NOT_TRANSCRIBED_NOTE,
  prepareInboundImage,
  sniffImageFile,
  type ToolRunner,
} from '../inbound-media'

const dirs: string[] = []

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function scratch(): string {
  const dir = mkdtempSync(join(tmpdir(), 'inbound-media-test-'))
  dirs.push(dir)
  return dir
}

const HEIC = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x18]),
  Buffer.from('ftypheic', 'ascii'),
  Buffer.alloc(16),
])
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(20)])
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(8)])
const BMP = Buffer.concat([Buffer.from('BM', 'ascii'), Buffer.alloc(20)])

function write(name: string, bytes: Buffer): string {
  const path = join(scratch(), name)
  writeFileSync(path, bytes)
  return path
}

/** A runner that answers like the real tool and writes a JPEG where `-o` asked. */
function fakeRunner(answer: { changed?: boolean; ok?: boolean; message?: string }, calls: string[][]) {
  const runner: ToolRunner = async (_name, args): Promise<CliRun> => {
    calls.push([...args])
    const outIndex = args.indexOf('-o')
    if (answer.ok !== false && outIndex >= 0) writeFileSync(args[outIndex + 1]!, JPEG)
    return {
      ok: answer.ok ?? true,
      stdout: JSON.stringify({ changed: answer.changed ?? true }),
      stderr: '',
      ...(answer.message ? { message: answer.message } : {}),
    }
  }
  return runner
}

describe('inbound media: sniffing', () => {
  it('names a picture by its bytes rather than by what the platform called it', async () => {
    const path = write('wechat-image.bin', HEIC)
    expect(await sniffImageFile(path)).toEqual({ ext: '.heic', mime: 'image/heic' })
  })

  it('returns null for a file that is not a picture', async () => {
    const path = write('report.zip', Buffer.from('PK\u0003\u0004', 'binary'))
    expect(await sniffImageFile(path)).toBeNull()
  })
})

describe('inbound media: which pictures are re-encoded', () => {
  it('normalises HEIC — the container no vision API accepts', async () => {
    const calls: string[][] = []
    const path = write('IMG_0001.HEIC', HEIC)

    const prepared = await prepareInboundImage(
      { path, name: 'IMG_0001.HEIC' },
      undefined,
      { runTool: fakeRunner({ changed: true }, calls) },
    )

    expect(calls[0]?.slice(0, 2)).toEqual(['normalize', path])
    expect(prepared?.changed).toBe(true)
    expect(prepared?.mimeType).toBe('image/jpeg')
    // The name follows the bytes, so the file the model is handed is a .jpg it will open.
    expect(prepared?.name).toBe('IMG_0001.jpg')
    await prepared?.cleanup()
  })

  it('normalises JPEG so an EXIF orientation is baked in', async () => {
    const calls: string[][] = []
    const path = write('photo.jpg', JPEG)

    const prepared = await prepareInboundImage({ path, name: 'photo.jpg' }, undefined, {
      runTool: fakeRunner({ changed: true }, calls),
    })

    expect(calls).toHaveLength(1)
    expect(calls[0]?.[0]).toBe('normalize')
    expect(prepared?.changed).toBe(true)
    await prepared?.cleanup()
  })

  it('keeps the original bytes when the picture is already right', async () => {
    const calls: string[][] = []
    const path = write('photo.jpg', JPEG)

    const prepared = await prepareInboundImage({ path, name: 'photo.jpg' }, undefined, {
      runTool: fakeRunner({ changed: false }, calls),
    })

    // The tool says nothing had to change: no re-encode, no quality loss, same name.
    expect(prepared?.changed).toBe(false)
    expect(prepared?.path).toBe(path)
    expect(prepared?.name).toBe('photo.jpg')
  })

  it('converts a BMP, which sharp reads and no provider accepts', async () => {
    const calls: string[][] = []
    const path = write('screenshot.bmp', BMP)

    const prepared = await prepareInboundImage({ path, name: 'screenshot.bmp' }, undefined, {
      runTool: fakeRunner({}, calls),
    })

    expect(calls[0]).toEqual(['convert', path, '--format', 'jpeg', '-o', expect.any(String)])
    expect(prepared?.name).toBe('screenshot.jpg')
    await prepared?.cleanup()
  })

  it('does not spawn a tool for a PNG', async () => {
    const calls: string[][] = []
    const path = write('shot.png', PNG)

    const prepared = await prepareInboundImage({ path, name: 'shot.png' }, undefined, {
      runTool: fakeRunner({}, calls),
    })

    expect(calls).toHaveLength(0)
    expect(prepared?.changed).toBe(false)
    expect(prepared?.mimeType).toBe('image/png')
  })

  it('leaves a non-picture alone', async () => {
    const calls: string[][] = []
    const path = write('notes.txt', Buffer.from('hello'))

    const prepared = await prepareInboundImage({ path, name: 'notes.txt' }, undefined, {
      runTool: fakeRunner({}, calls),
    })

    expect(prepared).toBeNull()
    expect(calls).toHaveLength(0)
  })
})

describe('inbound media: a build without the tools', () => {
  it('keeps the bytes the platform sent instead of failing the message', async () => {
    const path = write('IMG_0002.HEIC', HEIC)

    const prepared = await prepareInboundImage({ path, name: 'IMG_0002.HEIC' }, undefined, {
      runTool: async () => ({
        ok: false,
        stdout: '',
        stderr: '',
        message: 'img-tool is not built in this installation.',
      }),
    })

    // Nothing to use: the caller keeps the attachment as it arrived.
    expect(prepared).toBeNull()
  })
})

describe('inbound media: what a voice bubble with no words says', () => {
  it('names the situation in the conversation rather than sending an unreadable file', () => {
    expect(VOICE_NOT_TRANSCRIBED_NOTE).toContain('语音')
    expect(VOICE_NOT_TRANSCRIBED_NOTE).toContain('文字')
  })
})
