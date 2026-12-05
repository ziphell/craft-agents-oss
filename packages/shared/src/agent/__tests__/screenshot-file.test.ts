/**
 * The `--out` rules every screenshot door shares.
 *
 * The browser, the desktop and the phone all write through `screenshot-file.ts`; these tests pin
 * the two halves a caller notices: a directory gets a numbered name that does not replace an
 * earlier capture, while an explicitly named file is written exactly there (its extension
 * corrected to what the bytes really are).
 */

import { afterEach, describe, expect, it } from 'bun:test'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { screenshotOutputPath, writeScreenshotBytes } from '../screenshot-file'

const roots: string[] = []

function workspace(): string {
  const dir = mkdtempSync(join(tmpdir(), 'screenshot-file-'))
  roots.push(dir)
  return dir
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

describe('screenshot output paths', () => {
  it('numbers files in a directory so an earlier capture is not replaced', () => {
    const root = workspace()
    const dir = join(root, 'shots')
    const bytes = Uint8Array.from([1, 2, 3])

    const first = writeScreenshotBytes(bytes, 'image/png', dir, root)
    const second = writeScreenshotBytes(bytes, 'image/png', dir, root)

    expect(first).toBe(join(dir, 'screenshot-0001.png'))
    expect(second).toBe(join(dir, 'screenshot-0002.png'))
    expect(existsSync(first)).toBe(true)
    expect(existsSync(second)).toBe(true)
  })

  it('writes an explicitly named file there and overwrites it next time', () => {
    const root = workspace()
    const file = join(root, 'demo.png')

    writeScreenshotBytes(Uint8Array.from([1]), 'image/png', file, root)
    writeScreenshotBytes(Uint8Array.from([2]), 'image/png', file, root)

    expect(readFileSync(file)).toEqual(Buffer.from([2]))
  })

  it('corrects the extension to the real format', () => {
    const root = workspace()
    const path = screenshotOutputPath(join(root, 'demo.jpg'), 'image/png', root)
    expect(path).toBe(join(root, 'demo.png'))
  })

  it('counts a relative path from the session folder', () => {
    const root = workspace()
    mkdirSync(join(root, 'shots'))
    expect(screenshotOutputPath('shots', 'image/jpeg', root)).toBe(
      join(root, 'shots', 'screenshot-0001.jpg'),
    )
  })

  it('refuses a relative path when there is no session folder', () => {
    expect(() => screenshotOutputPath('shots/demo.png', 'image/png')).toThrow(/not absolute/)
  })

  it('uses the extension of an existing file rather than inventing a name', () => {
    const root = workspace()
    const file = join(root, 'already.jpeg')
    writeFileSync(file, 'x')
    expect(screenshotOutputPath(file, 'image/jpeg', root)).toBe(file)
  })
})
