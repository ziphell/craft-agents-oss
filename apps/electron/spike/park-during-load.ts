/**
 * Spike — closing the browser window on a page that is still arriving: **what does the pending
 * `loadURL` answer, and which part of the window's teardown is the one that ends it?**
 *
 * The report that sent us here: a page was opening in the browser window (`http://www.github.com`)
 * and the person closed the window while it was still loading. The window closed, and a toast said
 * "Failed to create browser window" — with `ERR_FAILED (-2) loading '…'` underneath. Nothing was
 * wrong with the address; the window it was loading for was gone. `navigate` treated that as a
 * failed navigation and the renderer reported it as a browser that could not be created.
 *
 * The window's teardown does several things that can end a load in flight
 * (`browser-pane-manager.ts`), and the question is what each hands the pending `loadURL`:
 *
 *   A  **hide the window, nothing else** — does a load survive its window going away? (a window is
 *      hidden, not destroyed, so the page's own load should keep running)
 *   B  **`stop()` it** — what `hide()` does for the tab on screen before hiding, to avoid a
 *      Chromium compositor assertion. Measured: `ERR_ABORTED` (-3).
 *   C  **move its view to another window** — what parking does when a hidden window's tab goes to
 *      the parking window. Measured: the load can finish; the move is not by itself a failure.
 *   D  **close its page** — what closing the last tab, or the window entirely, does (`detachTab`,
 *      `finalizeDestroyedInstance`). Measured: `ERR_FAILED` (-2) — the code the report saw.
 *
 * The answer the app needs is the same for all of them: the window went away, so there is no
 * verdict to give about the address (`navigate` answers where the tab is). The report lands in
 * `park-during-load.report.json`; the codes are what the spike is for, not a pass/fail.
 *
 * Build + run (from the repo root):
 *   bunx esbuild apps/electron/spike/park-during-load.ts --bundle --platform=node --format=cjs \
 *     --external:electron --outfile=apps/electron/spike/park-during-load.cjs
 *   node_modules/.bin/electron.exe apps/electron/spike/park-during-load.cjs
 */
import { app, BrowserWindow, WebContentsView } from 'electron'
import { createServer, type Server } from 'node:http'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ACT_AFTER_MS = 400
const PAGE_TOTAL_MS = 3_000

type Rejection = { message: string; errno: number | null; code: string; url: string } | null
type Result = { scenario: string; action: string; loadURL: 'resolved' | 'rejected'; rejection: Rejection }

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** A page whose document keeps arriving for `PAGE_TOTAL_MS`, so the load is in flight throughout. */
async function slowServer(): Promise<{ server: Server; port: number }> {
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html' })
    res.write('<!doctype html><html><body><h1>slow</h1>')
    setTimeout(() => res.end('<p>done</p></body></html>'), PAGE_TOTAL_MS)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : 0
  return { server, port }
}

function readRejection(error: unknown): Rejection {
  const fields = error as { message?: string; errno?: number; code?: string; url?: string } | null
  return {
    message: fields?.message ?? String(error),
    errno: typeof fields?.errno === 'number' ? fields.errno : null,
    code: fields?.code ?? '',
    url: fields?.url ?? '',
  }
}

/**
 * One scenario: a window showing a page that is loading, the action under test at 400ms, and the
 * answer the pending `loadURL` gives.
 */
async function scenario(
  name: string,
  actionDescription: string,
  act: (view: WebContentsView, win: BrowserWindow, parked: BrowserWindow) => void,
  port: number,
): Promise<Result> {
  const win = new BrowserWindow({ show: true, width: 600, height: 400 })
  const view = new WebContentsView()
  win.contentView.addChildView(view)
  view.setBounds({ x: 0, y: 0, width: 600, height: 400 })
  // The app's parking window is shown on no display; what matters here is only that it is another
  // window the view can be handed to.
  const parked = new BrowserWindow({ show: false, width: 600, height: 400 })

  const loading = view.webContents.loadURL(`http://127.0.0.1:${port}/`)
  setTimeout(() => act(view, win, parked), ACT_AFTER_MS)

  let result: Result
  try {
    await loading
    result = { scenario: name, action: actionDescription, loadURL: 'resolved', rejection: null }
  } catch (error) {
    result = { scenario: name, action: actionDescription, loadURL: 'rejected', rejection: readRejection(error) }
  }

  // The pages are closed by name before their windows: a window being destroyed does not close the
  // `WebContentsView`s inside it (the same rule `finalizeDestroyedInstance` follows).
  try { view.webContents.close() } catch {}
  parked.destroy()
  win.destroy()
  return result
}

app.whenReady().then(async () => {
  const { server, port } = await slowServer()
  const results: Result[] = []

  try {
    results.push(await scenario(
      'window-hidden',
      'win.hide() only — no stop, no move',
      (_view, win) => win.hide(),
      port,
    ))

    results.push(await scenario(
      'load-stopped',
      'webContents.stop() — what hide() does before hiding',
      (view) => view.webContents.stop(),
      port,
    ))

    results.push(await scenario(
      'view-parked',
      'the view moved to another window — what parking does',
      (view, _win, parked) => parked.contentView.addChildView(view),
      port,
    ))

    results.push(await scenario(
      'page-closed',
      'webContents.close() — what closing the last tab, or the window entirely, does',
      (view) => view.webContents.close(),
      port,
    ))
  } finally {
    server.close()
  }

  for (const result of results) {
    console.log(`[park-during-load] ${result.scenario}: loadURL ${result.loadURL}`, result.rejection ?? '')
  }
  const out = join(__dirname, 'park-during-load.report.json')
  writeFileSync(out, JSON.stringify({ electron: process.versions.electron, chrome: process.versions.chrome, results }, null, 2))
  console.log(`[park-during-load] report written to ${out}`)

  app.quit()
})

// Every window is the probe's own; letting the last one close must not end the run early.
app.on('window-all-closed', () => {})
