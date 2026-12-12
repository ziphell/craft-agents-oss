/**
 * Can the app's cut / copy / paste reach an input inside a preview frame?
 *
 * The menu is the app's own React dropdown, so opening it takes focus out of the iframe. The two
 * candidate fixes are measured here against the real frame the preview uses (a sandboxed
 * `craft-local://` page, opaque origin):
 *
 *   A. remember `params.frame`, focus the element in it, then `webContents.paste()` / `cut()`
 *   B. read the clipboard, splice the value in the frame, dispatch `input`
 *
 * Facts reported:
 *   a-paste      the input's value after A (the marker means the command reached the frame)
 *   a-cut        clipboard after A's `cut()` — the marker text means it did
 *   a-nofocus    where A's paste lands when the *host* document has focus instead
 *   b-value      the value after B's splice
 *   b-input      whether a real `input` event was seen by the page
 *
 * Build and run (from the repo root):
 *   bunx esbuild apps/electron/spike/frame-edit-probe.ts --bundle --platform=node --format=cjs \
 *     --external:electron --outfile=apps/electron/spike/frame-edit-probe.cjs
 *   (cd apps/electron && ../../node_modules/electron/dist/electron.exe spike/frame-edit-probe.cjs)
 */
import { app, BrowserWindow, clipboard, session } from 'electron'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerPrivilegedSchemes } from '../src/main/thumbnail-protocol'
import { registerLocalOriginHandler } from '../src/main/local-origin-router'
import { registerHtmlOrigin } from '../src/main/html-origin'

const MARKER = 'MARKER-FROM-CLIPBOARD'

registerPrivilegedSchemes()
app.on('window-all-closed', () => {})
process.on('uncaughtException', (error) => {
  console.log('[probe] uncaught', error)
  app.exit(2)
})

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

app.whenReady().then(async () => {
  registerLocalOriginHandler(session.defaultSession)
  // The probe writes to the real clipboard; what was there is put back on the way out.
  const clipboardBefore = clipboard.readText()

  const dir = mkdtempSync(join(tmpdir(), 'frame-edit-probe-'))
  mkdirSync(dir, { recursive: true })
  writeFileSync(
    join(dir, 'page.html'),
    `<!doctype html><html><body style="margin:0">
       <input id="inp" value="hello world" style="width:300px">
       <script>
         window.__inputs = 0
         document.getElementById('inp').addEventListener('input', () => { window.__inputs++ })
       </script>
     </body></html>`,
  )

  const host = join(dir, 'host.html')
  writeFileSync(
    host,
    `<!doctype html><html><body style="margin:0;background:#eee">
       <input id="own" value="" style="width:200px">
       <iframe id="f" src="${registerHtmlOrigin(dir)}/page.html"
               sandbox="allow-scripts allow-forms" style="width:600px;height:120px;border:0"></iframe>
     </body></html>`,
  )

  const win = new BrowserWindow({ show: false, width: 700, height: 260 })
  await win.loadFile(host)
  await wait(1200)

  const wc = win.webContents
  const frame = wc.mainFrame.frames[0]
  const facts: Record<string, unknown> = { frameUrl: frame?.url ?? '(none)' }
  if (!frame) {
    console.log('[probe] facts:', JSON.stringify(facts, null, 2))
    app.exit(1)
    return
  }

  const valueInFrame = () => frame.executeJavaScript(`document.getElementById('inp').value`)
  const inputCount = () => frame.executeJavaScript(`window.__inputs`)
  const focusInFrame = (start: number, end: number) =>
    frame.executeJavaScript(`(() => {
      const el = document.getElementById('inp')
      el.focus()
      el.setSelectionRange(${start}, ${end})
      return document.activeElement === el
    })()`)

  // ── A: focus the element in the frame, then the editing command ──
  clipboard.writeText(MARKER)
  facts.focusedA = await focusInFrame(5, 5)
  wc.paste()
  await wait(250)
  facts['a-paste'] = await valueInFrame()

  facts.focusedCut = await focusInFrame(0, 5)
  clipboard.writeText('(before cut)')
  wc.cut()
  await wait(250)
  facts['a-cut'] = { text: clipboard.readText(), length: clipboard.readText().length }
  facts['a-cut-value'] = await valueInFrame()

  // Copy, the same way: what the field had selected after the cut.
  facts.focusedCopy = await focusInFrame(0, 5)
  clipboard.writeText('(before copy)')
  wc.copy()
  await wait(250)
  facts['a-copy'] = clipboard.readText()

  // ── A without refocusing: the host document has focus instead ──
  await wc.executeJavaScript(`document.getElementById('own').focus()`)
  clipboard.writeText(`${MARKER}-2`)
  wc.paste()
  await wait(250)
  facts['a-nofocus'] = {
    own: await wc.executeJavaScript(`document.getElementById('own').value`),
    frame: await valueInFrame(),
  }

  // ── A as the menu would use it: the host had focus (the menu took it), then refocus the frame ──
  clipboard.writeText(`${MARKER}-3`)
  facts.focusedAgain = await focusInFrame(0, 0)
  wc.paste()
  await wait(250)
  facts['a-refocus'] = {
    frame: await valueInFrame(),
    own: await wc.executeJavaScript(`document.getElementById('own').value`),
  }

  // ── B: clipboard straight into the frame's value ──
  clipboard.writeText('B-VALUE')
  facts['b-value'] = await frame.executeJavaScript(`(() => {
    const el = document.getElementById('inp')
    const text = 'B-VALUE'
    const start = 0, end = 5
    el.value = el.value.slice(0, start) + text + el.value.slice(end)
    el.setSelectionRange(start + text.length, start + text.length)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    return el.value
  })()`)
  await wait(100)
  facts['b-input'] = await inputCount()

  console.log('\n[probe] facts:', JSON.stringify(facts, null, 2))
  // Electron on Windows is a GUI subsystem process: its stdout is not the parent console's, so the
  // answer is also written where the caller can read it.
  const out = join(tmpdir(), 'frame-edit-probe.out.json')
  writeFileSync(out, JSON.stringify(facts, null, 2))
  console.log('[probe] written to', out)
  clipboard.writeText(clipboardBefore)
  app.exit(0)
})
