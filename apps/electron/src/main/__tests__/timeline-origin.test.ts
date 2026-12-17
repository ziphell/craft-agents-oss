import { afterAll, describe, expect, it } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerTimelineOrigin, serveTimelineOriginRequest } from '../timeline-origin'

const BUNDLE = mkdtempSync(join(tmpdir(), 'craft-timeline-origin-'))
mkdirSync(join(BUNDLE, 'assets'), { recursive: true })
writeFileSync(join(BUNDLE, 'index.tlml.html'), '<!doctype html><title>t</title>')
writeFileSync(join(BUNDLE, 'timeline-runtime.js'), 'console.log("runtime")')
const clip = Buffer.alloc(100)
for (let index = 0; index < clip.length; index += 1) clip[index] = index
writeFileSync(join(BUNDLE, 'assets', 'clip.mp4'), clip)

const ORIGIN = registerTimelineOrigin(BUNDLE)
const request = (url: string, init?: RequestInit) => serveTimelineOriginRequest(new Request(url, init))

afterAll(() => rmSync(BUNDLE, { recursive: true, force: true }))

describe('timeline origin (craft-local://timeline-…)', () => {
  it('serves the source, runtime and bundle assets from the folder root', async () => {
    const page = await request(`${ORIGIN}/index.tlml.html`)
    expect(page?.status).toBe(200)
    expect(page?.headers.get('content-type')).toBe('text/html; charset=utf-8')
    expect(await page!.text()).toContain('<title>t</title>')

    const runtime = await request(`${ORIGIN}/timeline-runtime.js`)
    expect(runtime?.status).toBe(200)
    expect(await runtime!.text()).toBe('console.log("runtime")')

    const video = await request(`${ORIGIN}/assets/clip.mp4`)
    expect(video?.status).toBe(200)
    expect(video?.headers.get('content-type')).toBe('video/mp4')
    expect(video?.headers.get('accept-ranges')).toBe('bytes')
  })

  it('answers byte ranges for seeking', async () => {
    const part = await request(`${ORIGIN}/assets/clip.mp4`, { headers: { range: 'bytes=10-19' } })
    expect(part?.status).toBe(206)
    expect(part?.headers.get('content-range')).toBe('bytes 10-19/100')
    expect(Buffer.from(await part!.arrayBuffer())).toEqual(clip.subarray(10, 20))
  })

  it('keeps requests inside the bundle folder and ignores other origins', async () => {
    expect((await request(`${ORIGIN}/%2e%2e%2fsecret.txt`))?.status).toBe(403)
    expect((await request(`${ORIGIN}/missing.js`))?.status).toBe(404)
    expect(await request('craft-local://someone-else/index.tlml.html')).toBeNull()
    expect((await request(`${ORIGIN}/index.tlml.html`, { method: 'POST' }))?.status).toBe(405)
  })
})
