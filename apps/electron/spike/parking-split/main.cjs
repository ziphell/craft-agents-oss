/**
 * Spike — does a parking window have to be **split in two** when we start throttling background tabs?
 *
 * The production design parks every non-active tab in one shown-but-transparent window, with every
 * view `backgroundThrottling: false`. The proposal is: let tabs throttle, keep only the tabs an
 * agent works on live. Electron's docs then raise a doubt:
 *
 *   "When at least one webContents displayed in a single browserWindow has disabled
 *    `backgroundThrottling` then frames will be drawn and swapped for the whole window and other
 *    webContents displayed by it."
 *
 * If that is true for sibling views, one live tab keeps the whole parking window busy and the fix
 * is **two** parking windows (a warm one, and a cold one). If it is not, one window is enough.
 *
 * Scenarios, all with the same 6 animated pages at the same size:
 *
 *   idle                    no windows at all (baseline)
 *   single-all-live         current behaviour: one window, nothing throttled
 *   single-one-live         one window, view0 live (raised), the rest throttled
 *   single-all-throttled    one window, everything throttled (only the top view is visible)
 *   split-one-live          two windows: view0 live in one, the rest throttled in the other
 *   single-all-frozen       one window, everything frozen via CDP (the ceiling)
 *   single-one-live#2       repeat, to see drift
 *   split-one-live#2        repeat, to see drift
 *   idle-end                teardown baseline
 *
 * The two controls that answer the question:
 *   - `single-one-live` vs `single-all-throttled`: same number of *visible* views (one), the only
 *     difference is that one covered sibling is unthrottled. If GPU is much higher, one live view
 *     is energising the whole window.
 *   - `split-one-live` vs `single-one-live`: if splitting drops GPU, the window rule is real.
 *
 * Measured per scenario:
 *   - per view: rAF frames/sec, setInterval ticks/sec, visibilityState, innerWidth
 *   - app.getAppMetrics(): GPU process CPU%, tab CPU%, GPU process working set
 *   - Windows counters: `GPU Engine(*engtype_3D).UtilizationPercentage` for this app's PIDs, and
 *     `GPUProcessMemory` dedicated/shared bytes. (Read through CIM so the counter names are not
 *     localisation-dependent.)
 *
 * Run from the repo root:
 *   node_modules/electron/dist/electron.exe apps/electron/spike/parking-split
 *
 * Windows, Electron 39. Results are written next to this file as `parking-split.report.json`.
 */
const { app, BrowserWindow, WebContentsView, screen } = require('electron')
const http = require('http')
const fs = require('fs')
const path = require('path')
const { spawn } = require('child_process')

// The app's own switch, taken from `index.ts`: Chromium stops producing frames for a covered window.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')

const PAGES = 6
const WINDOW_MS = 3000
const SETTLE_MS = 3000
const MEASURE_MS = 3000

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

app.on('window-all-closed', () => {})

/**
 * A page that animates on the compositor and counts its own frames.
 *
 * The layers are full-size gradients moved with `transform` (compositor work, cheap on the main
 * thread); the canvas is small on purpose — the question is whether a *renderer* keeps drawing, and
 * a heavy raster would swamp the compositing signal with main-thread CPU.
 */
function pageHtml(index) {
  const hue = (index * 57) % 360
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;width:100%;height:100%;overflow:hidden;background:hsl(${hue} 60% 18%)}
    .layer{position:absolute;left:-30%;top:-30%;width:160%;height:160%;
      background:radial-gradient(circle at 30% 30%, hsl(${hue} 90% 60%), transparent 55%),
                 linear-gradient(135deg, hsl(${(hue + 90) % 360} 80% 45%), transparent 70%);
      will-change:transform;mix-blend-mode:screen}
    .a{animation:spin 4s linear infinite}
    .b{animation:spin 6s linear infinite reverse}
    .c{animation:pulse 2.4s ease-in-out infinite}
    @keyframes spin{from{transform:rotate(0deg) translateX(8%)}to{transform:rotate(360deg) translateX(8%)}}
    @keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.25)}}
    canvas{position:absolute;left:0;top:0;width:100%;height:100%}
    #label{position:absolute;left:16px;top:16px;font:14px monospace;color:#fff;z-index:2}
  </style></head><body>
    <div class="layer a"></div><div class="layer b"></div><div class="layer c"></div>
    <canvas id="c"></canvas><div id="label">page-${index}</div>
    <script>
      window.__frames = 0;
      window.__ticks = 0;
      window.__resizes = 0;
      const canvas = document.getElementById('c');
      const ctx = canvas.getContext('2d');
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      function size() {
        canvas.width = Math.max(1, Math.floor(innerWidth * dpr));
        canvas.height = Math.max(1, Math.floor(innerHeight * dpr));
      }
      size();
      addEventListener('resize', () => { window.__resizes++; size(); });
      setInterval(() => { window.__ticks++; }, 100);
      (function loop(t) {
        window.__frames++;
        const w = canvas.width, h = canvas.height;
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        for (let i = 0; i < 24; i++) {
          const a = (t || 0) / 900 + i;
          ctx.fillRect(w / 2 + Math.cos(a) * w * 0.3, h / 2 + Math.sin(a * 1.3) * h * 0.3, 18 * dpr, 18 * dpr);
        }
        requestAnimationFrame(loop);
      })(0);
    </script>
  </body></html>`
}

function makeParkingWindow(width, height) {
  const area = screen.getPrimaryDisplay().workArea
  const win = new BrowserWindow({
    x: area.x,
    y: area.y,
    width,
    height,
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
  return win
}

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`timeout after ${ms}ms (${label})`)), ms)),
  ])
}

/** Read what every page believes about itself, in one round trip per page. */
async function readViews(views) {
  return Promise.all(
    views.map(async (entry) => {
      const base = {
        label: entry.label,
        throttled: entry.throttled,
        frozen: entry.frozen === true,
        pid: entry.wc.getProcessId(),
      }
      // A frozen page's JS is stopped: asking it anything would hang until the timeout.
      if (entry.frozen) {
        return { ...base, frames: null, ticks: null, resizes: null, visibility: 'frozen', hidden: true, innerWidth: null, innerHeight: null }
      }
      try {
        const state = await withTimeout(entry.wc.executeJavaScript(`({
          frames: window.__frames,
          ticks: window.__ticks,
          resizes: window.__resizes,
          visibility: document.visibilityState,
          hidden: document.hidden,
          innerWidth: window.innerWidth,
          innerHeight: window.innerHeight,
        })`), 1500, entry.label)
        return { ...base, ...state }
      } catch (error) {
        return { ...base, error: String(error && error.message ? error.message : error) }
      }
    }),
  )
}

/**
 * Sample this app's GPU engine utilisation and GPU memory through CIM.
 *
 * `Win32_PerfFormattedData_GPUPerformanceCounters_*` is not localised (unlike the perf-counter
 * paths), and its instance `Name` carries the PID, so other apps' GPU work can be excluded.
 * Resolves to null when the class is unavailable (old Windows, remote session without GPU).
 */
function sampleGpu(ms, pids) {
  const pattern = `(${pids.join('|')})`
  const script = `
$pattern = '${pattern}'
$end = [DateTimeOffset]::Now.ToUnixTimeMilliseconds() + ${ms}
while ([DateTimeOffset]::Now.ToUnixTimeMilliseconds() -lt $end) {
  $now = [DateTimeOffset]::Now.ToUnixTimeMilliseconds()
  $engines = @(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -match $pattern })
  $sum3d = ($engines | Where-Object { $_.Name -like '*engtype_3D*' } | Measure-Object -Property UtilizationPercentage -Sum).Sum
  $sumAll = ($engines | Measure-Object -Property UtilizationPercentage -Sum).Sum
  $mem = @(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUProcessMemory -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -match $pattern })
  $dedicated = ($mem | Measure-Object -Property DedicatedUsage -Sum).Sum
  $shared = ($mem | Measure-Object -Property SharedUsage -Sum).Sum
  Write-Output ("$now," + [double]$sum3d + "," + [double]$sumAll + "," + [double]$dedicated + "," + [double]$shared)
  Start-Sleep -Milliseconds 400
}
`
  return new Promise((resolve) => {
    let stdout = ''
    let stderr = ''
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      resolve(value)
    }
    let child
    try {
      child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true })
    } catch {
      finish(null)
      return
    }
    child.stdout.on('data', (chunk) => { stdout += chunk.toString() })
    child.stderr.on('data', (chunk) => { stderr += chunk.toString() })
    child.on('error', () => finish(null))
    child.on('close', () => {
      const rows = []
      for (const line of stdout.split(/\r?\n/)) {
        const match = line.trim().match(/^(\d+),([\d.]+),([\d.]+),([\d.]+),([\d.]+)$/)
        if (!match) continue
        rows.push({
          at: Number(match[1]),
          gpu3d: Number(match[2]),
          gpuAll: Number(match[3]),
          dedicatedBytes: Number(match[4]),
          sharedBytes: Number(match[5]),
        })
      }
      if (rows.length === 0) {
        finish({ rows: [], error: stderr.trim().split(/\r?\n/).slice(-1)[0] || 'no GPU counter rows' })
        return
      }
      finish({ rows })
    })
  })
}

function average(values) {
  if (values.length === 0) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function mb(bytes) {
  return bytes === null || bytes === undefined ? null : Math.round(bytes / 1048576)
}

async function measure(views, label) {
  await sleep(SETTLE_MS)

  const beforeMetrics = app.getAppMetrics()
  const pids = new Set([process.pid, ...beforeMetrics.map((metric) => metric.pid)])
  for (const entry of views) pids.add(entry.wc.getProcessId())

  const gpuPromise = sampleGpu(MEASURE_MS, [...pids])
  const before = await readViews(views)
  const startedAt = Date.now()

  const metricSamples = []
  while (Date.now() - startedAt < MEASURE_MS) {
    await sleep(300)
    metricSamples.push(app.getAppMetrics())
  }

  const after = await readViews(views)
  const elapsed = (Date.now() - startedAt) / 1000
  const gpu = await gpuPromise

  const viewRows = before.map((start, index) => {
    const end = after[index]
    const frames = end && typeof end.frames === 'number' && typeof start.frames === 'number'
      ? Math.max(0, end.frames - start.frames)
      : null
    const ticks = end && typeof end.ticks === 'number' && typeof start.ticks === 'number'
      ? Math.max(0, end.ticks - start.ticks)
      : null
    return {
      label: start.label,
      pid: start.pid,
      throttled: start.throttled,
      frozen: start.frozen === true,
      visibility: end ? end.visibility : null,
      hidden: end ? end.hidden : null,
      innerWidth: end ? end.innerWidth : null,
      innerHeight: end ? end.innerHeight : null,
      fps: frames === null ? null : Math.round((frames / elapsed) * 10) / 10,
      ticksPerSec: ticks === null ? null : Math.round((ticks / elapsed) * 10) / 10,
      error: end ? end.error || start.error || null : start.error || null,
    }
  })

  const gpuCpu = []
  const tabCpu = []
  let gpuWorkingSet = null
  let viewCpu = new Map()
  for (const metrics of metricSamples) {
    const gpuProcess = metrics.find((metric) => metric.type === 'GPU')
    if (gpuProcess && gpuProcess.cpu) gpuCpu.push(gpuProcess.cpu.percentCPUUsage || 0)
    let tabs = 0
    for (const metric of metrics) {
      if (metric.type === 'Tab' && metric.cpu) tabs += metric.cpu.percentCPUUsage || 0
      if (metric.type === 'Tab') viewCpu.set(metric.pid, Math.max(viewCpu.get(metric.pid) || 0, metric.cpu ? metric.cpu.percentCPUUsage || 0 : 0))
    }
    tabCpu.push(tabs)
    if (gpuProcess && gpuProcess.memory) gpuWorkingSet = gpuProcess.memory.workingSetSize
  }
  for (const row of viewRows) {
    if (viewCpu.has(row.pid)) row.cpuPct = Math.round(viewCpu.get(row.pid) * 10) / 10
  }

  const gpu3d = gpu && gpu.rows.length ? gpu.rows.map((row) => row.gpu3d) : []
  const gpuAll = gpu && gpu.rows.length ? gpu.rows.map((row) => row.gpuAll) : []
  const dedicated = gpu && gpu.rows.length ? gpu.rows.map((row) => row.dedicatedBytes) : []
  const shared = gpu && gpu.rows.length ? gpu.rows.map((row) => row.sharedBytes) : []

  return {
    label,
    windows: new Set(views.map((entry) => entry.group)).size,
    viewCount: views.length,
    viewRows,
    gpuCpuPct: Math.round(average(gpuCpu) * 10) / 10,
    tabCpuPct: Math.round(average(tabCpu) * 10) / 10,
    gpuWorkingSetMb: gpuWorkingSet === null ? null : Math.round(gpuWorkingSet / 1024),
    gpu3dPctAvg: gpu3d.length ? Math.round(average(gpu3d) * 10) / 10 : null,
    gpu3dPctMax: gpu3d.length ? Math.round(Math.max(...gpu3d) * 10) / 10 : null,
    gpuAllPctAvg: gpuAll.length ? Math.round(average(gpuAll) * 10) / 10 : null,
    gpuDedicatedMbAvg: dedicated.length ? mb(average(dedicated)) : null,
    gpuSharedMbAvg: shared.length ? mb(average(shared)) : null,
    gpuSamples: gpu ? gpu.rows.length : 0,
    gpuError: gpu && gpu.error ? gpu.error : null,
  }
}

/**
 * Build the scenario, load the pages, measure, then tear everything down.
 *
 * `spec` is one entry per page: `{ group, throttled, frozen, raised }`. Pages in the same group share
 * a parking window; a scenario with two groups is the "split" design.
 */
async function runScenario(name, spec, urls) {
  const groups = new Map()
  const windows = []
  const views = []

  for (const group of new Set(spec.map((entry) => entry.group))) {
    const win = makeParkingWindow(urls.width, urls.height)
    groups.set(group, win)
    windows.push(win)
  }

  for (let index = 0; index < spec.length; index += 1) {
    const entry = spec[index]
    const view = new WebContentsView({
      webPreferences: {
        backgroundThrottling: entry.throttled,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    })
    view.setBounds({ x: 0, y: 0, width: urls.width, height: urls.height })
    groups.get(entry.group).contentView.addChildView(view)
    views.push({
      label: `v${index}`,
      group: entry.group,
      throttled: entry.throttled,
      frozen: entry.frozen === true,
      view,
      wc: view.webContents,
    })
  }

  await Promise.all(views.map((entry, index) => entry.wc.loadURL(urls.list[index])))

  for (let index = 0; index < spec.length; index += 1) {
    if (spec[index].raised) groups.get(spec[index].group).contentView.addChildView(views[index].view)
  }

  for (const win of windows) {
    win.showInactive()
    win.moveTop()
  }

  if (spec.some((entry) => entry.frozen)) {
    for (const entry of views) {
      if (!entry.frozen) continue
      try {
        entry.wc.debugger.attach('1.3')
        await entry.wc.debugger.sendCommand('Page.setWebLifecycleState', { state: 'frozen' })
      } catch (error) {
        entry.freezeError = String(error && error.message ? error.message : error)
      }
    }
  }

  let result
  try {
    result = await measure(views, name)
    result.freezeErrors = views.filter((entry) => entry.freezeError).map((entry) => ({ label: entry.label, error: entry.freezeError }))
  } finally {
    for (const entry of views) {
      try {
        if (entry.frozen && !entry.wc.isDestroyed()) {
          await entry.wc.debugger.sendCommand('Page.setWebLifecycleState', { state: 'active' }).catch(() => {})
          if (entry.wc.debugger.isAttached()) entry.wc.debugger.detach()
        }
      } catch {}
      try {
        if (!entry.wc.isDestroyed()) entry.wc.close()
      } catch {}
    }
    for (const win of windows) {
      try {
        if (!win.isDestroyed()) win.destroy()
      } catch {}
    }
    await sleep(800)
  }

  return result
}

function specAllLive() {
  return Array.from({ length: PAGES }, (_, index) => ({ group: 'a', throttled: false, raised: index === PAGES - 1 }))
}

function specOneLive() {
  return Array.from({ length: PAGES }, (_, index) => ({ group: 'a', throttled: index !== 0, raised: index === 0 }))
}

function specAllThrottled() {
  return Array.from({ length: PAGES }, (_, index) => ({ group: 'a', throttled: true, raised: index === PAGES - 1 }))
}

function specSplitOneLive() {
  return Array.from({ length: PAGES }, (_, index) => (
    index === 0
      ? { group: 'a', throttled: false, raised: true }
      : { group: 'b', throttled: true, raised: index === PAGES - 1 }
  ))
}

function specAllFrozen() {
  return Array.from({ length: PAGES }, (_, index) => ({ group: 'a', throttled: true, frozen: true, raised: index === PAGES - 1 }))
}

function printTable(results) {
  const header = 'scenario'.padEnd(24)
    + 'win'.padEnd(5) + 'gpuCpu%'.padEnd(9) + 'tabCpu%'.padEnd(9)
    + 'gpu3d%'.padEnd(9) + 'gpu3dMax'.padEnd(10) + 'gpuAll%'.padEnd(9)
    + 'gpuWS'.padEnd(8) + 'dedMb'.padEnd(8) + 'shaMb'.padEnd(8) + 'fps (per view)'
  console.log('\n' + header)
  for (const row of results) {
    const fps = row.viewRows.map((view) => `${view.label}=${view.fps === null ? '?' : view.fps}`).join(' ')
    console.log(
      row.label.padEnd(24)
      + String(row.windows).padEnd(5)
      + String(row.gpuCpuPct ?? '-').padEnd(9)
      + String(row.tabCpuPct ?? '-').padEnd(9)
      + String(row.gpu3dPctAvg ?? '-').padEnd(9)
      + String(row.gpu3dPctMax ?? '-').padEnd(10)
      + String(row.gpuAllPctAvg ?? '-').padEnd(9)
      + String(row.gpuWorkingSetMb ?? '-').padEnd(8)
      + String(row.gpuDedicatedMbAvg ?? '-').padEnd(8)
      + String(row.gpuSharedMbAvg ?? '-').padEnd(8)
      + fps,
    )
  }
}

app.whenReady().then(async () => {
  const results = []
  let server
  try {
    if (process.env.SPIKE_GPU_ONLY === '1') {
      console.log('SPIKE_ARGV ' + JSON.stringify(process.argv))
      console.log('SPIKE_SWITCHES ' + JSON.stringify({
        disableGpu: app.commandLine.hasSwitch('disable-gpu'),
        disableGpuCompositing: app.commandLine.hasSwitch('disable-gpu-compositing'),
        disableSoftwareRasterizer: app.commandLine.hasSwitch('disable-software-rasterizer'),
        ignoreGpuBlocklist: app.commandLine.hasSwitch('ignore-gpu-blocklist'),
        useAngle: app.commandLine.getSwitchValue('use-angle'),
      }))
      console.log('SPIKE_GPU ' + JSON.stringify(app.getGPUFeatureStatus()))
      try {
        console.log('SPIKE_GPUINFO ' + JSON.stringify(await app.getGPUInfo('complete')))
      } catch (error) {
        console.log('SPIKE_GPUINFO_ERROR ' + String(error))
      }
      return
    }
    const area = screen.getPrimaryDisplay().workArea
    const width = Math.min(1100, area.width)
    const height = Math.min(900, area.height)

    server = http.createServer((request, response) => {
      const host = (request.headers.host || '').split(':')[0]
      const index = Number(host.split('.')[3]) - 1
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      response.end(pageHtml(Number.isFinite(index) && index >= 0 ? index : 0))
    })
    await new Promise((resolve) => server.listen(0, '0.0.0.0', resolve))
    const port = server.address().port
    const urls = {
      width,
      height,
      list: Array.from({ length: PAGES }, (_, index) => `http://127.0.0.${index + 1}:${port}/`),
    }

    console.log('SPIKE_GPU ' + JSON.stringify(app.getGPUFeatureStatus()))
    console.log(`SPIKE_SETUP viewport=${width}x${height} scale=${screen.getPrimaryDisplay().scaleFactor} pages=${PAGES}`)

    const idle = await measure([], 'idle')
    results.push(idle)

    results.push(await runScenario('single-all-live', specAllLive(), urls))
    results.push(await runScenario('single-one-live', specOneLive(), urls))
    results.push(await runScenario('single-all-throttled', specAllThrottled(), urls))
    results.push(await runScenario('split-one-live', specSplitOneLive(), urls))
    results.push(await runScenario('single-all-frozen', specAllFrozen(), urls))
    results.push(await runScenario('single-one-live#2', specOneLive(), urls))
    results.push(await runScenario('split-one-live#2', specSplitOneLive(), urls))

    await sleep(800)
    const idleEnd = await measure([], 'idle-end')
    results.push(idleEnd)

    printTable(results)

    const reportPath = path.join(__dirname, 'parking-split.report.json')
    fs.writeFileSync(reportPath, JSON.stringify({
      at: new Date().toISOString(),
      platform: process.platform,
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      scaleFactor: screen.getPrimaryDisplay().scaleFactor,
      viewport: { width, height },
      pages: PAGES,
      gpuFeatureStatus: app.getGPUFeatureStatus(),
      results,
    }, null, 1))
    console.log('SPIKE_REPORT ' + reportPath)
    console.log('SPIKE_DONE')
  } catch (error) {
    console.log('SPIKE_ERROR ' + (error && error.stack ? error.stack : String(error)))
    process.exitCode = 1
  } finally {
    if (server) server.close()
    app.quit()
  }
})
