/**
 * A hidden, sandboxed frame that runs project motion components' Workers.
 *
 * A timeline bundle is a workspace document: its `templates/<id>/component.js` is executable code.
 * In the Web UI the editor page carries the user's session, so a Blob Worker created by that page
 * would inherit the app origin and could call the hub's RPC with the session cookie. Instead the
 * Worker is created inside an opaque-origin frame (`sandbox="allow-scripts"`, no
 * `allow-same-origin`), which has none of that authority; the parent page relays the same messages
 * and `ImageBitmap` frames it already exchanged with the worker.
 *
 * Component assets are not relayed: the parent hands the sandbox a hub `assetBase` carrying the
 * scoped `?preview=` token (the same token the card player uses), so the worker's own fetch of
 * `resolveAsset()` URLs still works without the session cookie.
 *
 * Only Web UI uses this; Electron windows keep the direct same-renderer worker.
 */

import type { MotionWorkerHandle } from '@craft-agent/shared/timeline/motion-host'

/** Runs inside the opaque frame: owns Workers and forwards their messages to the parent. */
const FRAME_SCRIPT = `
(function () {
  'use strict'
  var workers = Object.create(null)

  function collect(value, out, seen) {
    if (!value || typeof value !== 'object') return
    if (
      value instanceof ArrayBuffer ||
      (typeof ImageBitmap !== 'undefined' && value instanceof ImageBitmap) ||
      (typeof MessagePort !== 'undefined' && value instanceof MessagePort) ||
      (typeof OffscreenCanvas !== 'undefined' && value instanceof OffscreenCanvas)
    ) {
      if (out.indexOf(value) === -1) out.push(value)
      return
    }
    if (seen.indexOf(value) !== -1) return
    seen.push(value)
    try {
      for (var key of Object.keys(value)) collect(value[key], out, seen)
    } catch (_) {}
  }

  function reply(message, transfer) {
    try {
      parent.postMessage(message, '*', transfer || [])
    } catch (_) {
      parent.postMessage(message, '*')
    }
  }

  window.addEventListener('message', function (event) {
    if (event.source !== parent) return
    var message = event.data
    if (!message || typeof message !== 'object') return
    if (message.type === 'create') {
      var id = message.id
      try {
        var url = URL.createObjectURL(new Blob([message.script], { type: 'text/javascript' }))
        var worker = new Worker(url)
        workers[id] = { worker: worker, url: url }
        worker.onmessage = function (event) {
          var transfer = []
          collect(event.data, transfer, [])
          reply({ craftMotion: 'message', id: id, data: event.data }, transfer)
        }
        worker.onerror = function (event) {
          reply({ craftMotion: 'error', id: id, message: (event && event.message) || 'motion worker failed' })
        }
      } catch (error) {
        reply({ craftMotion: 'error', id: id, message: String((error && error.message) || error) })
      }
      return
    }
    if (message.type === 'post') {
      var entry = workers[message.id]
      if (!entry) return
      var transferables = []
      collect(message.data, transferables, [])
      try {
        entry.worker.postMessage(message.data, transferables)
      } catch (error) {
        try { entry.worker.postMessage(message.data) } catch (_) {}
      }
      return
    }
    if (message.type === 'terminate') {
      var gone = workers[message.id]
      if (!gone) return
      delete workers[message.id]
      try { gone.worker.terminate() } catch (_) {}
      try { URL.revokeObjectURL(gone.url) } catch (_) {}
    }
  })

  reply({ craftMotion: 'ready' })
})()
`

const SANDBOX_DOC = `<!doctype html><html><head><meta charset="utf-8"></head><body><script>${FRAME_SCRIPT}</scr` + `ipt></body></html>`

let nextWorkerId = 1

export class MotionSandbox {
  private readonly frame: HTMLIFrameElement
  private readonly workers = new Map<number, MotionWorkerHandle>()
  private readonly queue: Array<{ message: unknown; transfer?: Transferable[] }> = []
  private ready = false
  private disposed = false

  private readonly onWindowMessage = (event: MessageEvent): void => {
    if (this.disposed || event.source !== this.frame.contentWindow) return
    const message = event.data as {
      craftMotion?: string
      id?: number
      data?: unknown
      message?: string
    } | null
    if (!message || typeof message !== 'object') return
    if (message.craftMotion === 'ready') {
      this.ready = true
      for (const item of this.queue.splice(0)) {
        try {
          this.frame.contentWindow?.postMessage(item.message, '*', item.transfer ?? [])
        } catch {
          /* the frame went away */
        }
      }
      return
    }
    if (typeof message.id !== 'number') return
    const handle = this.workers.get(message.id)
    if (!handle) return
    if (message.craftMotion === 'message') {
      handle.onMessage?.(message.data)
    } else if (message.craftMotion === 'error') {
      handle.onError?.(message.message || 'motion worker failed')
    }
  }

  constructor() {
    this.frame = document.createElement('iframe')
    this.frame.setAttribute('sandbox', 'allow-scripts')
    this.frame.setAttribute('aria-hidden', 'true')
    this.frame.tabIndex = -1
    this.frame.style.cssText =
      'position:fixed;left:-10000px;top:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none'
    window.addEventListener('message', this.onWindowMessage)
    this.frame.srcdoc = SANDBOX_DOC
    ;(document.body ?? document.documentElement).appendChild(this.frame)
  }

  createWorker(script: string): MotionWorkerHandle {
    const id = nextWorkerId++
    const handle: MotionWorkerHandle = {
      onMessage: null,
      onError: null,
      postMessage: (message, transfer) => this.post({ type: 'post', id, data: message }, transfer),
      terminate: () => {
        this.workers.delete(id)
        this.post({ type: 'terminate', id })
      },
    }
    this.workers.set(id, handle)
    this.post({ type: 'create', id, script })
    return handle
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    window.removeEventListener('message', this.onWindowMessage)
    this.workers.clear()
    this.queue.length = 0
    this.frame.remove()
  }

  private post(message: unknown, transfer?: Transferable[]): void {
    if (this.disposed) return
    if (!this.ready || !this.frame.contentWindow) {
      this.queue.push({ message, transfer })
      return
    }
    try {
      this.frame.contentWindow.postMessage(message, '*', transfer ?? [])
    } catch {
      /* the frame went away */
    }
  }
}
