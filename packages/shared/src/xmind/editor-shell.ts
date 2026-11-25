/**
 * The document the mind-map editor frame loads, and the bridge that makes it this app's.
 *
 * Both halves are app code, not the vendored editor's: the shell is a page with a toolbar, and
 * the bridge is the only script that knows `craft-xmind/v1`. The editor itself is
 * `simple-mind-map`, served beside these two files from the same origin.
 *
 * The frame owns the document while it is open. The bridge reads a workbook into the editor,
 * hands the editor's own `getData()` back out through the library's xmind writer, and reports
 * dirty state so the host can ask before losing it.
 */

export const XMIND_BRIDGE_PROTOCOL = 'craft-xmind/v1'
export const XMIND_EDITOR_PATH = '/__craft/editor.html'
export const XMIND_BRIDGE_PATH = '/__craft/bridge.js'

/** Its own origin, inline styles for the shell, and no network. */
export const XMIND_SHELL_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

function baseOf(base: string): string {
  const trimmed = base.trim()
  if (!trimmed || trimmed === '/') return ''
  return `/${trimmed.replace(/^\/+|\/+$/g, '')}`
}

export function xmindEditorShellDocument(base = ''): string {
  const prefix = baseOf(base)
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Mind map</title>
  <link rel="stylesheet" href="${prefix}/simpleMindMap.esm.min.css">
  <style>
    html, body { height: 100%; margin: 0; background: #f7f7f8; color: #171717; font-family: "SF Pro Text", "PingFang SC", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
    #shell { display: flex; flex-direction: column; height: 100%; }
    #toolbar { display: flex; align-items: center; gap: 4px; padding: 6px 8px; background: #fff; border-bottom: 1px solid rgba(23,23,23,.12); flex: 0 0 auto; }
    #toolbar button { appearance: none; border: 1px solid transparent; background: transparent; color: #52525b; border-radius: 6px; padding: 4px 8px; font: 500 12px/18px inherit; cursor: pointer; }
    #toolbar button:hover { background: #efeff2; color: #171717; }
    #toolbar .spacer { flex: 1 1 auto; }
    #toolbar .dirty { color: #b45309; font: 500 12px/18px inherit; margin-left: 8px; display: none; }
    #toolbar .dirty[data-on="true"] { display: inline; }
    #mindMapContainer { flex: 1 1 auto; min-height: 0; width: 100%; }
    #mindMapContainer * { margin: 0; padding: 0; }
    #error { display: none; padding: 16px; color: #b91c1c; font: 400 13px/20px inherit; white-space: pre-wrap; }
    #error[data-on="true"] { display: block; }
    body[data-readonly="true"] #toolbar { display: none; }
  </style>
</head>
<body>
  <div id="shell">
    <div id="toolbar">
      <button type="button" data-command="INSERT_CHILD_NODE" title="Add a child">Child</button>
      <button type="button" data-command="INSERT_NODE" title="Add a sibling">Sibling</button>
      <button type="button" data-command="REMOVE_NODE" title="Delete the selected topic">Delete</button>
      <span class="spacer"></span>
      <button type="button" data-command="BACK" title="Undo">Undo</button>
      <button type="button" data-command="FORWARD" title="Redo">Redo</button>
      <button type="button" data-action="fit" title="Fit the map">Fit</button>
      <button type="button" data-action="save" title="Save">Save</button>
      <span class="dirty" id="dirty">Unsaved</span>
    </div>
    <div id="error"></div>
    <div id="mindMapContainer"></div>
  </div>
  <script type="module" src="${prefix}${XMIND_BRIDGE_PATH}"></script>
</body>
</html>`
}

/**
 * The bridge, as one module.
 *
 * It is a string rather than a file under the vendored directory because it is app code: the
 * vendored directory is refetched and pruned, and a bridge living inside it would disappear on
 * the next fetch. The host serves this at `XMIND_BRIDGE_PATH`.
 */
export function xmindEditorBridgeScript(base = ''): string {
  const prefix = baseOf(base)
  return `import MindMap from '${prefix}/simpleMindMap.esm.min.js'

const PROTOCOL = '${XMIND_BRIDGE_PROTOCOL}'
const el = document.getElementById('mindMapContainer')
const errorEl = document.getElementById('error')
const dirtyEl = document.getElementById('dirty')
const readonly = new URLSearchParams(location.search).get('readonly') === '1'
let mindMap = null
let fileName = 'mind map.xmind'
let activeSheet = ''
let dirty = false
let suppressDirty = true
let fitOnRender = true

document.body.dataset.readonly = readonly ? 'true' : 'false'

function post(message, transfer = []) {
  parent.postMessage({ protocol: PROTOCOL, ...message }, '*', transfer)
}

function showError(message) {
  errorEl.textContent = message
  errorEl.dataset.on = 'true'
  post({ type: 'error', message })
}

function markDirty() {
  if (suppressDirty || dirty) return
  dirty = true
  dirtyEl.dataset.on = 'true'
  post({ type: 'dirty', dirty: true })
}

/**
 * A poster wants the map as large as the canvas allows; fit only ever shrinks.
 *
 * Measured from the drawn node group rather than from the document model: what a reader sees is
 * the picture's bounds, and the container in the card is smaller than the one the editor opened
 * with. A six-node map is a stamp in the middle of a white card otherwise.
 */
function cover() {
  const view = mindMap && mindMap.view
  const group = el.querySelector('.smm-node-container')
  if (!view || !group) return
  const box = el.getBoundingClientRect()
  const now = group.getBoundingClientRect()
  if (!box.width || !box.height || !now.width || !now.height) return
  const pad = Math.round(Math.min(box.width, box.height) * 0.07)
  const availWidth = Math.max(1, box.width - pad * 2)
  const availHeight = Math.max(1, box.height - pad * 2)
  const ratio = Math.min(availWidth / now.width, availHeight / now.height)
  const current = view.getTransformData().state.scale || 1
  view.setScale(Math.max(0.05, Math.min(current * ratio, 6)))
  const after = group.getBoundingClientRect()
  view.translateXY(
    box.left + (box.width - after.width) / 2 - after.left,
    box.top + (box.height - after.height) / 2 - after.top,
  )
}

function create(data) {
  if (mindMap) {
    suppressDirty = true
    fitOnRender = true
    mindMap.setData(data)
    return
  }
  mindMap = new MindMap({
    el,
    data,
    readonly,
    layout: 'mindMap',
    theme: 'default',
  })
  mindMap.on('data_change', markDirty)
  mindMap.on('node_tree_render_end', () => {
    suppressDirty = false
    post({ type: 'rendered' })
    if (fitOnRender && mindMap.view) {
      fitOnRender = false
      mindMap.view.fit()
    }
  })
}

async function load(message) {
  try {
    errorEl.dataset.on = 'false'
    fileName = message.fileName || fileName
    const bytes = message.bytes instanceof ArrayBuffer
      ? new Uint8Array(message.bytes)
      : new Uint8Array(message.bytes || [])
    const file = new File([bytes], fileName, { type: 'application/octet-stream' })
    let sheets = []
    const data = await MindMap.xmind.parseXmindFile(file, (content) => {
      sheets = content.map((sheet) => sheet.title)
      return content.find((sheet) => sheet.title === message.sheet) || content[0]
    })
    if (!sheets.length) sheets = [fileName]
    activeSheet = message.sheet || sheets[0] || ''
    post({ type: 'sheets', sheets })
    create(data)
    dirty = false
    dirtyEl.dataset.on = 'false'
    post({ type: 'loaded', fileName, readOnly: readonly })
  } catch (error) {
    showError(error instanceof Error ? error.message : String(error))
  }
}

async function save() {
  if (!mindMap) return
  try {
    const data = mindMap.getData()
    const blob = await MindMap.xmind.transformToXmind(data, fileName)
    const bytes = await blob.arrayBuffer()
    dirty = false
    dirtyEl.dataset.on = 'false'
    post({ type: 'saved', bytes, sheet: activeSheet }, [bytes])
  } catch (error) {
    showError(error instanceof Error ? error.message : String(error))
  }
}

window.addEventListener('message', (event) => {
  const message = event.data
  if (!message || message.protocol !== PROTOCOL) return
  if (message.type === 'load') return void load(message)
  if (message.type === 'save') return void save()
  if (message.type === 'cover') {
    cover()
    return
  }
  if (message.type === 'command' && mindMap) {
    try {
      mindMap.execCommand(message.command, ...(message.args || []))
    } catch (error) {
      showError(error instanceof Error ? error.message : String(error))
    }
    return
  }
  if (message.type === 'theme' && mindMap && message.theme) {
    try {
      mindMap.setTheme(message.theme)
    } catch {
      /* an unknown theme is not worth an error banner */
    }
  }
})

document.querySelectorAll('[data-command]').forEach((button) => {
  button.addEventListener('click', () => {
    if (!mindMap) return
    try {
      mindMap.execCommand(button.dataset.command)
    } catch (error) {
      showError(error instanceof Error ? error.message : String(error))
    }
  })
})

document.querySelectorAll('[data-action]').forEach((button) => {
  button.addEventListener('click', () => {
    if (!mindMap) return
    if (button.dataset.action === 'save') return void save()
    if (button.dataset.action === 'fit' && mindMap.view) mindMap.view.fit()
  })
})

// A frame that has not been handed a file yet still draws a blank map, so opening the window
// never shows an empty box while the bytes are on their way.
create({ data: { text: 'Mind map' }, children: [] })

post({ type: 'ready' })
`
}
