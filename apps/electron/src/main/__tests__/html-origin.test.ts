import { afterAll, describe, expect, it } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { labelFromHost } from '@craft-agent/shared/local-origin'
import { registerHtmlOrigin, serveHtmlRequest } from '../html-origin'

/**
 * A previewed page's folder on `craft-local://`.
 *
 * Two things are pinned here, and both are about being a *site* rather than a file: what an address
 * that is not a file means (a folder's `index.html`, then the folder's own entry), and who may read
 * the answer (this origin, and the drawn frames that have none).
 */
const SITE = mkdtempSync(join(tmpdir(), 'craft-html-origin-'))
const OUTSIDE = mkdtempSync(join(tmpdir(), 'craft-html-origin-outside-'))

mkdirSync(join(SITE, 'about'), { recursive: true })
mkdirSync(join(SITE, 'assets'), { recursive: true })
writeFileSync(join(SITE, 'index.html'), '<!doctype html><title>home</title>')
writeFileSync(join(SITE, 'about', 'index.html'), '<!doctype html><title>about</title>')
writeFileSync(join(SITE, 'style.css'), '#x { color: red }')
writeFileSync(join(SITE, 'assets', 'app.js'), 'console.log(1)')
writeFileSync(join(OUTSIDE, 'secret.txt'), 'not yours')

const ORIGIN = registerHtmlOrigin(SITE)
const LABEL = labelFromHost(new URL(ORIGIN).host)!

/** What a browser asks for when it navigates. */
const asDocument = (path: string, init: RequestInit = {}) =>
  serveHtmlRequest(new Request(`${ORIGIN}${path}`, { headers: { accept: 'text/html' }, ...init }))

/** What a stylesheet, script or picture asks for. */
const asAsset = (path: string, init: RequestInit = {}) =>
  serveHtmlRequest(new Request(`${ORIGIN}${path}`, { headers: { accept: '*/*' }, ...init }))

afterAll(() => {
  rmSync(SITE, { recursive: true, force: true })
  rmSync(OUTSIDE, { recursive: true, force: true })
})

describe('serveHtmlRequest — what an address means', () => {
  it('serves a file as itself', async () => {
    const css = await asAsset('/style.css')
    expect(css?.status).toBe(200)
    expect(css?.headers.get('content-type')).toBe('text/css; charset=utf-8')
    expect(await css!.text()).toBe('#x { color: red }')
  })

  it('answers a folder with its index', async () => {
    const root = await asDocument('/')
    expect(await root!.text()).toContain('home')
    const about = await asDocument('/about/')
    expect(await about!.text()).toContain('about')
  })

  it('answers a route that was never a file with the folder’s own entry', async () => {
    const route = await asDocument('/docs/getting-started')
    expect(route?.status).toBe(200)
    expect(await route!.text()).toContain('home')
  })

  it('never answers a missing script with a document', async () => {
    expect((await asAsset('/missing.js'))?.status).toBe(404)
    expect((await asAsset('/docs/getting-started'))?.status).toBe(404)
  })

  it('keeps a request inside the folder it names', async () => {
    // A literal `..` never reaches the host: the URL parser normalizes it into the folder, where
    // that name does not exist. An encoded one survives parsing, and the fence is what refuses it.
    expect((await asAsset('/../secret.txt'))?.status).toBe(404)
    expect((await asAsset('/%2e%2e%2fsecret.txt'))?.status).toBe(403)
  })

  it('keeps the type’s own headers', async () => {
    const js = await asAsset('/assets/app.js')
    expect(js?.headers.get('content-type')).toBe('text/javascript; charset=utf-8')
    expect(js?.headers.get('cache-control')).toBe('no-store')
    expect(js?.headers.get('x-content-type-options')).toBe('nosniff')
  })
})

describe('serveHtmlRequest — who may read it', () => {
  it('sends no wildcard, so another page cannot read the folder', async () => {
    const response = await asAsset('/style.css', { headers: { accept: '*/*', origin: 'https://evil.example' } })
    expect(response?.headers.get('access-control-allow-origin')).toBeNull()
  })

  it('answers the opaque frames the app draws', async () => {
    const response = await asAsset('/style.css', { headers: { accept: '*/*', origin: 'null' } })
    expect(response?.headers.get('access-control-allow-origin')).toBe('null')
    expect(response?.headers.get('vary')).toBe('origin')
  })

  it('answers the page’s own origin', async () => {
    const response = await asAsset('/style.css', {
      headers: { accept: '*/*', origin: `craft-local://${LABEL}` },
    })
    expect(response?.headers.get('access-control-allow-origin')).toBe(`craft-local://${LABEL}`)
  })

  it('sends nothing for a plain same-origin request, which needs no answer', async () => {
    expect((await asAsset('/style.css'))?.headers.get('access-control-allow-origin')).toBeNull()
  })
})
