/**
 * Spike — is a **partially covered** page `visible` to Chromium (and therefore unthrottled)?
 *
 * The parking design asks whether several working tabs can share one window by offsetting them a
 * little, so each one has a strip exposed and is honestly `visible`, instead of being forced
 * visible by `backgroundThrottling: false` while fully covered.
 *
 * Two pages of the same size in one shown-but-transparent (`opacity: 0`) window:
 *   - A is the page we measure, at (0, 0), below;
 *   - B is the cover, at (x, x), above.
 *
 * For x = 0 A is fully covered (the control). For x > 0 a strip of A is exposed along its top and
 * left edges. Both are `backgroundThrottling: true`; if Chromium counts any exposed region as
 * visible, A should report `visible` and keep painting at a nonzero frame rate for every x > 0.
 *
 * Run from the repo root:
 *   node_modules/electron/dist/electron.exe apps/electron/spike/parking-offset
 */
const { app, BrowserWindow, WebContentsView, screen } = require('electron')
const http = require('http')

app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')

const W = 900
const H = 700
const MAX_X = 32

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

app.on('window-all-closed', () => {})

function pageHtml(index) {
  const hue = (index * 70) % 360
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;width:100%;height:100%;overflow:hidden;background:hsl(${hue} 60% 20%)}
    .layer{position:absolute;left:0;top:0;width:100%;height:100%;
      background:radial-gradient(circle at 30% 30%, hsl(${hue} 90% 60%), transparent 60%);
      will-change:transform;animation:spin 4s linear infinite}
    @keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
    #label{position:absolute;left:12px;top:12px;font:14px monospace;color:#fff;z-index:2}
  </style></head><body>
    <div class="layer"></div><div id="label">page-${index}</div>
    <script>
      window.__frames = 0;
      window.__ticks = 0;
      setInterval(() => { window.__ticks++; }, 100);
      (function loop() { window.__frames++; requestAnimationFrame(loop) })();
    </script>
  </body></html>`
}

async function read(page) {
  return page.wc.executeJavaScript(`({
    frames: window.__frames,
    ticks: window.__ticks,
    visibility: document.visibilityState,
    hidden: document.hidden,
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
  })`)
}

async function measure(page, ms = 1500) {
  const before = await read(page)
  await sleep(ms)
  const after = await read(page)
  const elapsed = ms / 1000
  return {
    framesPerSec: Math.round(((after.frames - before.frames) / elapsed) * 10) / 10,
    ticksPerSec: Math.round(((after.ticks - before.ticks) / elapsed) * 10) / 10,
    visibility: after.visibility,
    hidden: after.hidden,
    innerWidth: after.innerWidth,
    innerHeight: after.innerHeight,
  }
}

app.whenReady().then(async () => {
  let server
  try {
    server = http.createServer((request, response) => {
      const host = (request.headers.host || '').split(':')[0]
      const index = Math.max(0, Number(host.split('.')[3]) - 1) || 0
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      response.end(pageHtml(index))
    })
    await new Promise((resolve) => server.listen(0, '0.0.0.0', resolve))
    const port = server.address().port
    const urlA = `http://127.0.0.2:${port}/`
    const urlB = `http://127.0.0.3:${port}/`

    const area = screen.getPrimaryDisplay().workArea
    const win = new BrowserWindow({
      x: area.x,
      y: area.y,
      width: W + MAX_X,
      height: H + MAX_X,
      show: false,
      frame: false,
      enableLargerThanScreen: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      focusable: false,
      hasShadow: false,
      title: '',
      backgroundColor: '#000000',
    })
    win.setOpacity(0)
    win.setIgnoreMouseEvents(true)
    win.showInactive()

    const viewA = new WebContentsView({ webPreferences: { backgroundThrottling: true, sandbox: true, contextIsolation: true } })
    const viewB = new WebContentsView({ webPreferences: { backgroundThrottling: true, sandbox: true, contextIsolation: true } })
    viewA.setBounds({ x: 0, y: 0, width: W, height: H })
    viewB.setBounds({ x: 0, y: 0, width: W, height: H })
    // The production page views are rounded (`PANEL_RADIUS_INNER`); the corner must not be the only
    // exposed part, or the strip would be transparent.
    viewA.setBorderRadius(10)
    viewB.setBorderRadius(10)
    win.contentView.addChildView(viewA)
    win.contentView.addChildView(viewB)

    await Promise.all([viewA.webContents.loadURL(urlA), viewB.webContents.loadURL(urlB)])
    win.moveTop()
    const pageA = { wc: viewA.webContents, label: 'A' }
    await sleep(1500)

    const rows = []
    for (const offset of [0, 1, 2, 4, 8, 16, 24, MAX_X]) {
      viewB.setBounds({ x: offset, y: offset, width: W, height: H })
      await sleep(600)
      rows.push({ offset, ...(await measure(pageA)) })
      console.log('SPIKE_ROW ' + JSON.stringify({ offset, ...rows[rows.length - 1] }))
    }

    // Control: the same fully covered geometry, but A is not allowed to be throttled. This is what
    // the current implementation relies on, and what the offset proposal would like to avoid.
    viewB.setBounds({ x: 0, y: 0, width: W, height: H })
    viewA.webContents.setBackgroundThrottling(false)
    await sleep(600)
    const forced = await measure(pageA)
    rows.push({ offset: '0 (forced visible)', ...forced })
    console.log('SPIKE_ROW ' + JSON.stringify({ offset: '0 (forced visible)', ...forced }))

    console.log('\noffset        visibility hidden  fps    ticks/s  innerSize')
    for (const row of rows) {
      console.log(
        `${String(row.offset).padEnd(14)}${String(row.visibility).padEnd(11)}${String(row.hidden).padEnd(8)}`
        + `${String(row.framesPerSec).padEnd(7)}${String(row.ticksPerSec).padEnd(9)}${row.innerWidth}x${row.innerHeight}`,
      )
    }
    console.log('SPIKE_DONE')

    viewA.webContents.close()
    viewB.webContents.close()
    win.destroy()
    server.close()
    app.quit()
  } catch (error) {
    console.log('SPIKE_ERROR ' + (error && error.stack ? error.stack : String(error)))
    if (server) server.close()
    app.exit(1)
  }
})
