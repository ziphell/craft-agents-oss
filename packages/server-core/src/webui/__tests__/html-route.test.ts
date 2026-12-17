import { afterAll, describe, expect, it } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { HTML_PREVIEW_ROUTE_BASE, encodePreviewFolder } from '@craft-agent/shared/html-preview'
import { serveHtmlRoute } from '../html'

/**
 * A previewed page's folder on the hub's origin — the `<base>` a drawn page points at.
 *
 * The root is injected (`HtmlRouteOptions.root`) so a test names its own directory: the real one is
 * a `~/.craft-agent/workspaces` a test must not write into.
 */
const ROOT = mkdtempSync(join(tmpdir(), 'craft-html-route-'))
const PAGE_DIR = join(ROOT, 'workspace', 'session', 'data')
const OUTSIDE = mkdtempSync(join(tmpdir(), 'craft-html-outside-'))
const SVG = '<svg xmlns="http://www.w3.org/2000/svg"></svg>'

mkdirSync(PAGE_DIR, { recursive: true })
writeFileSync(join(PAGE_DIR, 'report.html'), '<!doctype html><title>report</title>')
writeFileSync(join(PAGE_DIR, 'style.css'), '#heading { color: red }')
writeFileSync(join(PAGE_DIR, 'pic.svg'), SVG)
writeFileSync(join(OUTSIDE, 'secret.txt'), 'not yours')

const address = (folder: string, relative: string) =>
  `${HTML_PREVIEW_ROUTE_BASE}/${encodePreviewFolder(folder)}/${relative}`

const request = (url: string, init?: RequestInit) =>
  serveHtmlRoute(new Request(`http://hub.test${url}`, init), url, { root: ROOT })

afterAll(() => {
  rmSync(ROOT, { recursive: true, force: true })
  rmSync(OUTSIDE, { recursive: true, force: true })
})

describe('serveHtmlRoute', () => {
  it('serves a sibling the page names relatively', async () => {
    const response = await request(address(PAGE_DIR, 'style.css'))
    expect(response?.status).toBe(200)
    expect(response?.headers.get('content-type')).toBe('text/css; charset=utf-8')
    expect(response?.headers.get('cache-control')).toBe('no-store')
    expect(response?.headers.get('x-content-type-options')).toBe('nosniff')
    expect(await response!.text()).toBe('#heading { color: red }')
  })

  it('picks the content type by extension, so a picture is decoded rather than sniffed', async () => {
    const response = await request(address(PAGE_DIR, 'pic.svg'))
    expect(response?.headers.get('content-type')).toBe('image/svg+xml')
  })

  it('answers HEAD without a body', async () => {
    const response = await request(address(PAGE_DIR, 'pic.svg'), { method: 'HEAD' })
    expect(response?.status).toBe(200)
    expect(response?.headers.get('content-length')).toBe(String(Buffer.byteLength(SVG)))
    expect(response?.headers.get('accept-ranges')).toBe('bytes')
    expect(await response!.text()).toBe('')
  })

  it('serves a byte range, so a timeline video in the folder can seek', async () => {
    const bytes = Buffer.alloc(100)
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = index
    writeFileSync(join(PAGE_DIR, 'clip.mp4'), bytes)
    const url = address(PAGE_DIR, 'clip.mp4')
    const part = await request(url, { headers: { range: 'bytes=10-19' } })
    expect(part?.status).toBe(206)
    expect(part?.headers.get('content-type')).toBe('video/mp4')
    expect(part?.headers.get('content-range')).toBe('bytes 10-19/100')
    expect(part?.headers.get('content-length')).toBe('10')
    expect(Buffer.from(await part!.arrayBuffer())).toEqual(bytes.subarray(10, 20))

    const head = await request(url, { method: 'HEAD', headers: { range: 'bytes=90-' } })
    expect(head?.status).toBe(206)
    expect(head?.headers.get('content-range')).toBe('bytes 90-99/100')
    expect(head?.headers.get('content-length')).toBe('10')
  })

  it('refuses a folder outside the root, whatever it is spelled like', async () => {
    const response = await request(address(OUTSIDE, 'secret.txt'))
    expect(response?.status).toBe(403)
  })

  it('keeps a request inside the folder it names', async () => {
    const response = await request(address(PAGE_DIR, '../report.html'))
    expect(response?.status).toBe(403)
    const encoded = await request(address(PAGE_DIR, '%2e%2e%2freport.html'))
    expect(encoded?.status).toBe(403)
  })

  it('has no index and no listing at the folder itself', async () => {
    const response = await request(`${HTML_PREVIEW_ROUTE_BASE}/${encodePreviewFolder(PAGE_DIR)}/`)
    expect(response?.status).toBe(404)
  })

  it('404s a name that is not there', async () => {
    const response = await request(address(PAGE_DIR, 'missing.css'))
    expect(response?.status).toBe(404)
  })

  it('answers GET and HEAD only', async () => {
    const response = await request(address(PAGE_DIR, 'style.css'), { method: 'POST' })
    expect(response?.status).toBe(405)
  })

  it('ignores every other address', async () => {
    expect(await request('/api/media?path=x')).toBeNull()
    expect(await request('/index.html')).toBeNull()
  })
})
