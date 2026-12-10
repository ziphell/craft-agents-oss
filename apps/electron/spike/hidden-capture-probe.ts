/**
 * Spike — can a **hidden** window's page be captured where it is, on this platform?
 *
 * `canCaptureHiddenWindows` answers two questions at once today: whether a shot should ask the
 * window first instead of CDP, and whether a hidden-but-shown window still *holds* its tab
 * (`tabHome`). The second one changed meaning after the parking design and the structural liveness
 * rule, so the constant has to be re-measured rather than inherited: the 39-era answer
 * (`capture-methods.cjs`) said Windows refuses a hidden window, and the Electron 45 spike run only
 * showed that a tab already parked in the parking window can be shot — not that a hidden *person's*
 * window can be.
 *
 * One window, one WebContentsView, four states, and for each: the view's own `capturePage`, CDP's
 * `Page.captureScreenshot`, the page's `visibilityState`, and rAF frames over 500ms. A path that
 * does not answer inside the bound is recorded as such; that is the fact the constant is about.
 *
 * Build + run (from the repo root):
 *   bunx esbuild apps/electron/spike/hidden-capture-probe.ts --bundle --platform=node --format=cjs \
 *     --external:electron --outfile=apps/electron/spike/hidden-capture-probe.cjs
 *   node_modules/.bin/electron.exe apps/electron/spike/hidden-capture-probe.cjs
 *
 * The report lands next to this file (`hidden-capture.report.json`).
 */
import { app, BrowserWindow, WebContentsView, type NativeImage } from 'electron'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** The app's own switch (`index.ts`): Chromium stops drawing a window it judges fully covered. */
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')
app.on('window-all-closed', () => {})

const CAPTURE_TIMEOUT_MS = 3_000
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const PAGE = `data:text/html;charset=UTF-8,${encodeURIComponent(`<!doctype html>
<html><head><style>html,body{margin:0;width:100%;height:100%;background:#0000ff;overflow:hidden}</style></head>
<body><script>
window.__f = 0;
(function loop(){ window.__f += 1; requestAnimationFrame(loop) })();
</script></body></html>`)}`

async function bounded<T>(label: string, promise: Promise<T>): Promise<T | string> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const bound = new Promise<string>((resolve) => {
    timer = setTimeout(() => resolve(`${label} did not answer in ${CAPTURE_TIMEOUT_MS}ms`), CAPTURE_TIMEOUT_MS)
  })
  try {
    return await Promise.race([promise, bound])
  } catch (error) {
    return `${label} failed: ${error instanceof Error ? error.message : String(error)}`
  } finally {
    if (timer) clearTimeout(timer)
  }
}

function describe(image: NativeImage | string): string {
  if (typeof image === 'string') return image
  if (image.isEmpty()) return 'empty image'
  const size = image.getSize()
  return `${size.width}x${size.height}`
}

async function main(): Promise<void> {
  const win = new BrowserWindow({ show: false, width: 900, height: 620 })
  const view = new WebContentsView({ webPreferences: {} })
  win.contentView.addChildView(view)
  view.setBounds({ x: 0, y: 0, width: 900, height: 620 })
  await view.webContents.loadURL(PAGE)
  await sleep(400)

  const rows: Array<Record<string, unknown>> = []
  const observe = async (state: string): Promise<void> => {
    const wc = view.webContents
    const viaPage = await bounded('capturePage', wc.capturePage())
    let cdp: Promise<string>
    try {
      if (!wc.debugger.isAttached()) wc.debugger.attach('1.3')
      cdp = wc.debugger
        .sendCommand('Page.captureScreenshot', { format: 'png' })
        .then((result: { data: string }) => `${Math.round((result.data.length * 3) / 4)} bytes`)
    } catch (error) {
      cdp = Promise.resolve(`debugger unavailable: ${error instanceof Error ? error.message : String(error)}`)
    }
    const frames = await bounded(
      'rAF',
      wc.executeJavaScript('(async () => { const start = window.__f; await new Promise((r) => setTimeout(r, 500)); return window.__f - start })()'),
    )
    const visibility = await bounded('visibility', wc.executeJavaScript('[document.visibilityState, document.hidden]'))
    rows.push({
      state,
      windowVisible: win.isVisible(),
      windowMinimized: win.isMinimized(),
      capturePage: describe(viaPage as NativeImage | string),
      cdp: await bounded('cdp', cdp),
      framesIn500ms: frames,
      visibility,
    })
  }

  await observe('never-shown')
  win.show()
  await sleep(800)
  await observe('shown')
  win.hide()
  await sleep(800)
  await observe('hidden-after-show')
  win.show()
  await sleep(500)
  win.minimize()
  await sleep(800)
  await observe('minimized')
  win.restore()
  await sleep(300)
  win.destroy()

  const report = { electron: process.versions.electron, chromium: process.versions.chrome, platform: process.platform, rows }
  writeFileSync(join(__dirname, 'hidden-capture.report.json'), JSON.stringify(report, null, 2), 'utf8')
  console.log(JSON.stringify(report, null, 1))
  app.quit()
}

app.whenReady().then(main).catch((error) => {
  console.error('probe failed:', error)
  app.exit(1)
})
