/**
 * `android_tool`'s host half — what the tool contract is implemented with.
 *
 * Three sources, each used for what it alone can do:
 *
 * - the **pane manager** for input, because it owns the scrcpy control channel (a real pointer
 *   stream, and the lease that stops two drivers fighting over one phone);
 * - the **accessibility helper** for the element tree and for non-ASCII text, because neither adb
 *   nor scrcpy can produce a node list or type Chinese;
 * - **adb** for launching a package and for a still frame, which are device operations with no
 *   message on the control channel.
 *
 * An agent session has no viewer, so it opens its own capture and keeps it for the session. That
 * capture is the same one a person's pane joins — one capture, many viewers.
 *
 * ## One space: the logical screen
 *
 * Everything is in the phone's **logical** pixels — a fact about the device, not about the video.
 * A `screenshot` is scaled to that size, a `snapshot`'s bounds are converted into it from the
 * device pixels the accessibility tree prints, and `tap`/`swipe` send logical points.
 *
 * The encoded picture is deliberately *not* the space. An encoder aligns its output (a 780-row
 * screen arrives as 776), and letting that define the coordinate system would mean a change in
 * capture policy silently changes what every number means. The single conversion — logical → the
 * picture — lives in the pane manager, so neither a tool nor a viewer has to know.
 */

import { spawn } from 'node:child_process'
import { nativeImage } from 'electron'
import type {
  AndroidAttachedDevice,
  AndroidElement,
  AndroidFinishedRecording,
  AndroidPaneFns,
  AndroidSnapshot,
  AndroidStartRecordingResult,
} from '@craft-agent/shared/agent/android-pane-fns'
import { writeScreenshotBytes } from '@craft-agent/shared/agent/screenshot-file'
import { androidPaneManager } from './android-pane-manager'
import { androidHelper } from './android-helper'
import { adbExec, readDisplayMetrics, resolveAdbBinary } from './android-adb'
import { mainLog } from './logger'

/** Elements kept per snapshot; past this the answer is too long to be useful. */
const MAX_ELEMENTS = 200

interface Bounds {
  left: number
  top: number
  right: number
  bottom: number
}

interface Size {
  width: number
  height: number
}

interface Point {
  x: number
  y: number
}

function parseBounds(value: string): Bounds | null {
  const match = value.match(/\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/)
  if (!match) return null
  const [, left, top, right, bottom] = match
  return {
    left: Number(left),
    top: Number(top),
    right: Number(right),
    bottom: Number(bottom),
  }
}

function attribute(tag: string, name: string): string {
  const match = tag.match(new RegExp(`${name}="([^"]*)"`))
  return match ? match[1]! : ''
}

/** A short, stable role: `android.widget.Button` → `Button`, `android.view.ViewGroup` → `ViewGroup`. */
function shortRole(className: string): string {
  if (!className) return 'Node'
  const tail = className.split('.').pop() ?? className
  return tail.replace(/^X?ViewGroup$/, 'Group')
}

/**
 * Read the tree the helper dumped into elements, in device pixels.
 *
 * The dump is Android's own `AccessibilityNodeInfo` serialization, so attributes are always
 * quoted and always in the same shape; text that matters is `text` or `content-desc`, and an
 * element is worth listing when it is clickable, editable, or says something.
 *
 * `display` is the furthest edge any node reached — the screen the tree was laid out in. It is
 * the device-pixel space; the caller converts it along with the bounds.
 */
function elementsFromTree(
  xml: string,
  query?: string,
): { elements: AndroidElement[]; truncated: boolean; display: { width: number; height: number } } {
  const elements: AndroidElement[] = []
  const needle = query?.toLowerCase()
  let truncated = false
  let displayWidth = 0
  let displayHeight = 0

  for (const match of xml.matchAll(/<node[^>]*>/g)) {
    const tag = match[0]
    const bounds = parseBounds(attribute(tag, 'bounds'))
    if (!bounds) continue
    // Every node counts toward the display, including ones not worth listing.
    displayWidth = Math.max(displayWidth, bounds.right)
    displayHeight = Math.max(displayHeight, bounds.bottom)
    const text = attribute(tag, 'text') || attribute(tag, 'content-desc')
    const clickable = attribute(tag, 'clickable') === 'true'
    const editable = attribute(tag, 'editable') === 'true'
    const listed = text.length > 0 || clickable || editable
    if (!listed) continue
    if (needle && !`${text} ${attribute(tag, 'resource-id')} ${attribute(tag, 'class')}`.toLowerCase().includes(needle)) {
      continue
    }
    if (elements.length >= MAX_ELEMENTS) {
      truncated = true
      break
    }
    elements.push({
      ref: `e${elements.length + 1}`,
      role: shortRole(attribute(tag, 'class')),
      text: text.replace(/\s+/g, ' ').trim(),
      bounds: [bounds.left, bounds.top, bounds.right, bounds.bottom],
      clickable,
      editable,
    })
  }
  return { elements, truncated, display: { width: displayWidth, height: displayHeight } }
}

/** Read bytes from adb — `screencap -p` writes a PNG, which no string encoding survives. */
function adbBytes(args: string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    void (async () => {
      const binary = await resolveAdbBinary()
      if (!binary) {
        reject(new Error('adb is unavailable, so the screen cannot be captured.'))
        return
      }
      const child = spawn(binary, args, { windowsHide: true })
      const chunks: Buffer[] = []
      let stderr = ''
      child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk))
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString()
      })
      child.once('error', reject)
      child.once('close', (code) => {
        if (code === 0 && chunks.length > 0) resolve(Buffer.concat(chunks))
        else reject(new Error(stderr.trim() || `adb exited with ${code}`))
      })
    })()
  })
}

/**
 * One set of fns per session.
 *
 * The agent asks for these on **every** tool call, so a fresh closure per call would open a new
 * capture each time: the first becomes the controller, every later one a watcher whose input is
 * refused ("another session is driving"). Caching by session keeps one capture — and the
 * controller lease — for the conversation that is actually driving, and gives the switch/quit
 * paths one handle to stop.
 */
const sessionFns = new Map<string, AndroidPaneFns>()

export function createAndroidPaneFns(options: {
  sessionId: string
  /** The phone this conversation picked; read per call, because the session is the source of truth. */
  getSerial: () => string | undefined
  /** Record a pick made with `use`, so this conversation (and its pane) follow it. */
  bindDevice: (serial: string | null) => Promise<void>
}): AndroidPaneFns {
  const existing = sessionFns.get(options.sessionId)
  if (existing) return existing
  const fns = buildAndroidPaneFns(options)
  sessionFns.set(options.sessionId, fns)
  return fns
}

/** End one conversation's capture (not a person's phone pane, which has its own stream). */
export async function releaseAndroidSession(sessionId: string): Promise<void> {
  const fns = sessionFns.get(sessionId)
  if (!fns) return
  sessionFns.delete(sessionId)
  await fns.stop().catch(() => {})
}

/** End every conversation's capture; app quit and the feature switch both use this. */
export async function releaseAndroidSessions(): Promise<void> {
  for (const sessionId of [...sessionFns.keys()]) {
    await releaseAndroidSession(sessionId)
  }
}

function buildAndroidPaneFns(options: {
  sessionId: string
  getSerial: () => string | undefined
  bindDevice: (serial: string | null) => Promise<void>
}): AndroidPaneFns {
  /** The capture this session drives; opened on first use, kept while the session lives. */
  let streamId: string | null = null
  /** The serial the current capture belongs to, so a target change cannot reuse the wrong stream. */
  let captureSerial: string | null = null
  /** Element tokens from the last snapshot, in logical pixels — the only valid ones. */
  let tokens = new Map<string, Bounds>()
  /** The logical screen the last snapshot/screenshot described. */
  let space: Size | null = null
  /** The encoded picture's size; only the pane manager's conversion reads it. */
  let capture: Size | null = null

  /**
   * What the session acts on: its saved choice, else the only authorized phone.
   *
   * With several attached and none chosen this is `null` — the tool refuses to guess, because
   * driving the wrong phone is not a recoverable mistake.
   */
  function pick(ready: AndroidAttachedDevice[]): string | null {
    const target = options.getSerial()?.trim() || null
    if (target) return ready.some((device) => device.serial === target) ? target : null
    return ready.length === 1 ? ready[0]!.serial : null
  }

  async function serial(): Promise<string> {
    // Cheap on the happy path: the device watcher's list, not a fresh `status()` (which also reads
    // the display metrics) on every one of the several resolutions inside one tool command.
    let devices = await androidPaneManager.currentDevices()
    let ready = devices.filter((device) => device.state === 'device')
    const target = options.getSerial()?.trim() || null

    if (target && !ready.some((device) => device.serial === target)) {
      // The watcher snapshot can be a few hundred ms old. Confirm before refusing so a just-added
      // phone is not reported missing.
      devices = await androidPaneManager.listDevices()
      ready = devices.filter((device) => device.state === 'device')
    }

    if (target && !ready.some((device) => device.serial === target)) {
      // Say which state it is actually in: "not attached" for an unauthorized phone sends the
      // person looking at the cable when the answer is on the phone's screen.
      const attached = devices.find((device) => device.serial === target)
      if (attached) {
        throw new Error(
          `Phone ${target} is attached but ${attached.state}. Authorize USB debugging on it, ` +
            'then try again.',
        )
      }
      throw new Error(
        `Phone ${target} is no longer attached. Run status, then choose one with: use <serial>.`,
      )
    }

    const chosen = pick(ready)
    if (chosen) {
      // The only-phone fallback is a target this conversation has now acted on. Remember it, so
      // plugging a different phone later cannot silently become the phone this work continues on.
      if (!target) await options.bindDevice(chosen)
      return chosen
    }

    if (ready.length > 1) {
      throw new Error(
        `${ready.length} phones are attached (${ready.map((device) => device.serial).join(', ')}). ` +
          'Choose one first: use <serial>.',
      )
    }
    // Nothing usable: `status` is where the precise reason (unauthorized, no adb, …) lives.
    const status = await androidPaneManager.status()
    throw new Error(status.problem ?? 'No Android device is attached.')
  }

  /** The logical screen — the space every coordinate is in. Read from the device. */
  async function logicalSpace(): Promise<Size> {
    // The cached space belongs to the orientation it was read in. A rotation changes the logical
    // screen (the axes swap), and this cheap fact is how the cache finds out without two adb
    // reads per call.
    if (streamId && capture) {
      const current = androidPaneManager.streamSpace(streamId)
      if (current && (current.width !== capture.width || current.height !== capture.height)) {
        capture = current
        space = null
        // Tokens were minted in the old space; after a rotation they point at the wrong place.
        tokens.clear()
      }
    }
    if (space) return space
    const metrics = await readDisplayMetrics(await serial())
    space = { width: metrics.logicalWidth, height: metrics.logicalHeight }
    return space
  }

  async function session(): Promise<string> {
    const device = await serial()
    if (streamId && captureSerial === device) {
      // A capture can end underneath us when the device watcher notices the phone was removed.
      // Reuse only a stream that still exists; otherwise open a fresh one for the same target.
      if (androidPaneManager.isStreamActive(streamId)) return streamId
      streamId = null
      capture = null
      captureSerial = null
    }
    // The target changed (or the capture ended): give the old phone back before opening another.
    if (streamId) {
      await androidPaneManager.stop(streamId).catch(() => {})
      streamId = null
      capture = null
      captureSerial = null
    }
    // An agent has no viewer, so the capture exists for its own sake: no frames are drawn, but the
    // control channel and the lease are real, which is what makes input follow the finger.
    const started = await androidPaneManager.start({
      serial: device,
      clientId: `agent:${options.sessionId}`,
      onFrame: () => {},
      onEnded: () => {
        streamId = null
        capture = null
        captureSerial = null
      },
    })
    streamId = started.streamId
    captureSerial = started.serial
    // `started.width/height` are the **logical** screen (the manager's answer to every caller),
    // not the encoded picture's size. Input is converted inside the manager, never here.
    capture = { width: started.width, height: started.height }
    return started.streamId
  }

  async function touch(action: 'down' | 'up', x: number, y: number): Promise<void> {
    await androidPaneManager.input(await session(), { type: 'touch', action, x, y })
  }

  return {
    async devices() {
      // One adb read, no metrics and no capture: the turn-start check only needs to know which
      // phones are attached and in what state.
      return await androidPaneManager.listDevices()
    },

    async status() {
      const status = await androidPaneManager.status()
      const ready = status.devices.filter((device) => device.state === 'device')
      const chosen = pick(ready)
      const selected = chosen ? ready.find((device) => device.serial === chosen) ?? null : null
      // A chosen phone that is not the manager's sole ready device needs its own metrics/helper
      // state — read them so `status` describes the phone this session will actually act on.
      const metrics =
        selected && selected.serial !== status.serial
          ? await readDisplayMetrics(selected.serial).catch(() => null)
          : null
      // One state, the same one the pane shows: 'off' and 'outdated' are different problems and
      // only one of them is fixed by installing.
      const helper = selected
        ? await androidHelper.helperState(selected.serial).catch(() => "off" as const)
        : null
      const helperReady = helper === "ready"
      const imeSelected = selected
        ? await androidHelper.imeSelected(selected.serial).catch(() => false)
        : false
      // Whether the pointer is a pointer. A phone that refuses injected events (MIUI without
      // USB-debugging security settings) still takes taps and drags, but through the accessibility
      // service: one gesture at a time, straight lines only, and keys limited to back/home/recents.
      // An agent that does not know this aims a drag it cannot land.
      const input = selected
        ? (await androidHelper.canInjectEvents(selected.serial).catch(() => true))
          ? ("controller" as const)
          : ("helper" as const)
        : null
      return {
        serial: selected?.serial ?? null,
        model: selected?.model ?? null,
        devices: status.devices,
        // The space coordinates are in: the logical screen.
        width: selected ? (capture?.width ?? metrics?.logicalWidth ?? status.width) : null,
        height: selected ? (capture?.height ?? metrics?.logicalHeight ?? status.height) : null,
        physicalWidth: selected ? (metrics?.width ?? status.physicalWidth) : null,
        physicalHeight: selected ? (metrics?.height ?? status.physicalHeight) : null,
        density: selected ? (metrics?.density ?? status.density) : null,
        helper,
        helperReady,
        input,
        // How text will reach the phone. `craft` needs both halves: the method selected *and* the
        // helper answering, because the commit travels through the helper's server. `system` is the
        // phone's own keyboard, where some fields refuse text and the keyboard covers the screen.
        keyboard: selected ? (imeSelected && helperReady ? "craft" : "system") : null,
        problem: ready.length === 0 ? status.problem : null,
        capturing: selected !== null && streamId !== null && captureSerial === selected.serial,
      }
    },

    async useDevice(serial) {
      const status = await androidPaneManager.status()
      const device = status.devices.find((entry) => entry.serial === serial)
      if (!device) {
        const attached = status.devices.map((entry) => entry.serial).join(', ')
        throw new Error(`No phone with serial ${serial}. Attached: ${attached || 'none'}.`)
      }
      if (device.state !== 'device') {
        throw new Error(`Phone ${serial} is ${device.state}; authorize USB debugging on it first.`)
      }
      if (streamId && captureSerial !== serial) {
        await androidPaneManager.stop(streamId).catch(() => {})
        streamId = null
        capture = null
        captureSerial = null
      }
      // Tokens and the screenshot's logical space belong to the old phone's screen.
      tokens.clear()
      space = null
      // Persist the pick with the conversation: the pane follows the same phone from now on, and
      // a reopened chat still drives it after a reconnect.
      await options.bindDevice(serial)
      return { serial, model: device.model }
    },

    async snapshot({ query }): Promise<AndroidSnapshot> {
      const device = await serial()
      await androidHelper.ensure(device)
      // One read of the tree and one of the display: the tree is in device pixels, and the
      // density is what turns them into the logical space a screenshot uses.
      const [dump, metrics] = await Promise.all([
        androidHelper.snapshotXml(device),
        readDisplayMetrics(device),
      ])
      // The tree is in device pixels; the space is the logical screen. The ratio comes from the
      // display itself (`logical / panel`), so nothing depends on density being read correctly.
      const size = { width: metrics.logicalWidth, height: metrics.logicalHeight }
      const scaleX = metrics.width > 0 ? size.width / metrics.width : 1
      const scaleY = metrics.height > 0 ? size.height / metrics.height : 1
      const { elements, truncated } = elementsFromTree(dump, query)

      const scaled = elements.map((element) => ({
        ...element,
        bounds: [
          Math.round(element.bounds[0] * scaleX),
          Math.round(element.bounds[1] * scaleY),
          Math.round(element.bounds[2] * scaleX),
          Math.round(element.bounds[3] * scaleY),
        ] as [number, number, number, number],
      }))
      tokens = new Map(scaled.map((element) => [element.ref, boundsOf(element)]))
      space = size

      return { width: size.width, height: size.height, elements: scaled, truncated }
    },

    async screenshot({ out, baseDir }) {
      const device = await serial()
      // `screencap` answers at device pixels; the still is scaled to the **logical screen**, which
      // is the space everything else is in. On this phone that is an exact third (2340/3 = 780),
      // so the image carries no distortion at all — unlike the live stream, which the encoder
      // aligned to 776 and the manager compensates for when it sends a point.
      const [png, size] = await Promise.all([
        adbBytes(['-s', device, 'exec-out', 'screencap', '-p']),
        logicalSpace(),
      ])

      const decoded = nativeImage.createFromBuffer(png)
      const resized = decoded.isEmpty()
        ? null
        : decoded.resize({ width: size.width, height: size.height, quality: 'best' })
      const bytes = resized && !resized.isEmpty() ? resized.toPNG() : png
      space = size

      if (out) {
        // The same `--out` rules every other door follows (`screenshot-file.ts`): a directory
        // receives the next free `screenshot-NNNN.png`, an explicit file is written exactly there
        // (its extension corrected to the real format), and a relative path counts from the
        // conversation's own folder. The picture is always PNG here — `screencap` gives one and
        // nothing re-encodes.
        const path = writeScreenshotBytes(bytes, 'image/png', out, baseDir)
        mainLog.info(`android screenshot written to ${path} (${size.width}x${size.height}, logical size)`)
        return { path, width: size.width, height: size.height }
      }
      return {
        image: {
          data: bytes.toString('base64'),
          mimeType: 'image/png' as const,
          sizeBytes: bytes.length,
        },
        width: size.width,
        height: size.height,
      }
    },

    async tap(target) {
      let logical: Point
      let label: string
      if ('ref' in target) {
        const bounds = tokens.get(target.ref)
        if (!bounds) {
          throw new Error(`No element ${target.ref}. Call snapshot first — tokens do not survive it.`)
        }
        logical = {
          x: Math.round((bounds.left + bounds.right) / 2),
          y: Math.round((bounds.top + bounds.bottom) / 2),
        }
        label = `${target.ref} (${logical.x},${logical.y})`
      } else {
        logical = target
        label = `${target.x},${target.y}`
      }
      const point = logical
      await touch('down', point.x, point.y)
      await touch('up', point.x, point.y)
      return `Tapped ${label}`
    },

    async swipe(from, to, durationMs = 300) {
      // The control channel takes a pointer stream; a swipe is that stream with moves between the
      // ends. `adb shell input` could only replay it after the finger lifted, which is why it is
      // not used here.
      const id = await session()
      const start = from
      const end = to
      await androidPaneManager.input(id, { type: 'touch', action: 'down', x: start.x, y: start.y })
      const steps = Math.max(4, Math.round(durationMs / 16))
      for (let step = 1; step <= steps; step++) {
        const ratio = step / steps
        await androidPaneManager.input(id, {
          type: 'touch',
          action: 'move',
          x: start.x + (end.x - start.x) * ratio,
          y: start.y + (end.y - start.y) * ratio,
        })
        await new Promise((resolve) => setTimeout(resolve, 16))
      }
      await androidPaneManager.input(id, { type: 'touch', action: 'up', x: end.x, y: end.y })
    },

    async typeText(text) {
      const device = await serial()
      await androidHelper.typeText(device, text)
    },

    async prepareHelper() {
      const device = await serial()
      const alreadyReady = androidHelper.status(device).ready
      await androidHelper.ensure(device)
      return { installed: !alreadyReady }
    },

    async pressKey(key) {
      const id = await session()
      const known = ['back', 'home', 'recents', 'power', 'enter', 'del'] as const
      if (!(known as readonly string[]).includes(key)) {
        throw new Error(`Unknown key "${key}". One of: ${known.join(', ')}.`)
      }
      await androidPaneManager.pressKey(id, key as (typeof known)[number])
    },

    async launch(packageName) {
      const device = await serial()
      // `monkey` is the launch-by-package path that needs no activity name.
      await adbExec([
        '-s',
        device,
        'shell',
        `monkey -p ${packageName} -c android.intent.category.LAUNCHER 1`,
      ])
    },

    async stop() {
      if (!streamId) return
      await androidPaneManager.stop(streamId)
      streamId = null
      capture = null
      captureSerial = null
    },

    async startRecording({
      dir,
      ttlMs,
    }: {
      dir: string
      ttlMs: number
    }): Promise<AndroidStartRecordingResult> {
      // Recording is bound to this session's capture, so opening it is part of asking.
      const id = await session()
      return await androidPaneManager.startRecording(id, { dir, ttlMs })
    },

    async stopRecording(): Promise<AndroidFinishedRecording | null> {
      if (!streamId) return null
      return await androidPaneManager.stopRecording(streamId)
    },
  }
}

function boundsOf(element: AndroidElement): Bounds {
  const [left, top, right, bottom] = element.bounds
  return { left, top, right, bottom }
}

/** PNG's IHDR holds the size — 24 bytes in, so a capture can be described without decoding it. */
function readPngSize(png: Buffer): { width: number; height: number } {
  if (png.length < 24) return { width: 0, height: 0 }
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) }
}
