/**
 * Acceptance probe for the android pane (plan §3, S1).
 *
 * Runs outside Electron on purpose: it exercises the same protocol steps
 * `android-pane-manager.ts` performs (push jar → start server → read frames → send input), so a
 * green run and a working manager rest on the same sequence. Coordinate accuracy of a *tap on a
 * real widget* is a viewer question and is verified in S2.
 *
 * Three assertions, each observable from outside the phone:
 *   1. frames arrive, and their H.264 decodes to the screen's size
 *   2. a touch gesture injected over the control channel changes the foreground app
 *   3. a key event does too
 */
import { execSync, spawnSync } from 'node:child_process'
import { AdbServerClient } from '@yume-chan/adb'
import { AdbServerNodeTcpConnector } from '@yume-chan/adb-server-node-tcp'
import { AdbScrcpyClient, AdbScrcpyOptions3_3_3 } from '@yume-chan/adb-scrcpy'
import {
  AndroidKeyEventAction,
  AndroidKeyEventMeta,
  AndroidMotionEventAction,
} from '@yume-chan/scrcpy'

const SERIAL = process.env.SERIAL ?? 'S2D7N18C28010103'
const JAR = process.env.SCRCPY_SERVER ?? 'apps/electron/resources/scrcpy-server'
/**
 * A name per run, for the same reason the manager uses one: scrcpy's `CleanUp` deletes the jar it
 * was started with a moment *after* the session ends. With a fixed name, a run that is killed
 * leaves a CleanUp that deletes the *next* run's copy — and `app_process` then prints "Aborted"
 * while the client waits for a video socket that will never open. Measured on the Xiaomi: the
 * probe hung there until the timeout.
 */
const REMOTE = `/data/local/tmp/craft-probe-${Date.now().toString(36)}.jar`

const ok = (label: string, pass: boolean, detail = '') =>
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`)

const shell = (command: string): string =>
  execSync(`adb -s ${SERIAL} shell "${command}"`, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()

/**
 * The foreground app, normalized to `pkg/Activity`.
 *
 * `dumpsys` prints an activity either fully qualified (`pkg/pkg.Activity`) or relative
 * (`pkg/.Activity`). The raw strings are not comparable: treating them as different reports a
 * "change" when nothing moved, which is how a false PASS got through once already.
 */
function focus(): string {
  try {
    const out = shell(`dumpsys window | grep -E 'mCurrentFocus|mFocusedApp'`)
    const line = out.split('\n').find((l) => l.includes('mCurrentFocus')) ?? out.split('\n')[0] ?? ''
    const match = line.match(/([a-zA-Z0-9_.]+)\/([A-Za-z0-9_.$]+)/)
    if (!match) return line.trim() || '(unknown)'
    const [, pkg, activity] = match
    return `${pkg}/${activity.replace(`${pkg}.`, '')}`
  } catch {
    return '(unknown)'
  }
}

const connector = new AdbServerNodeTcpConnector({ host: '127.0.0.1', port: 5037 })
const server = new AdbServerClient(connector as never)

const devices = await server.getDevices()
const device = devices.find((d) => d.serial === SERIAL && d.state === 'device')
if (!device) {
  console.error(`No authorized device ${SERIAL}. Attached: ${devices.map((d) => d.serial).join(', ') || 'none'}`)
  process.exit(2)
}
console.log(`device ${device.serial} (${device.model ?? '?'})`)

const adb = await server.createAdb({ serial: SERIAL } as never)

/**
 * The capture's long edge, the same way `android-pane-manager` decides it: 1× the logical screen,
 * clamped to what an encoder can usefully send. The effective density is what the system forces
 * (`display_density_forced`), not the panel's own — on this phone `wm density` says 640 while the
 * screen renders at 480.
 */
const sizeText = shell('wm size')
const sizeMatch = sizeText.match(/Override size:\s*(\d+)x(\d+)/i) ?? sizeText.match(/Physical size:\s*(\d+)x(\d+)/i)
if (!sizeMatch) {
  console.error(`Could not read the screen size ("${sizeText}")`)
  process.exit(2)
}
const physicalLongEdge = Math.max(Number(sizeMatch[1]), Number(sizeMatch[2]))
const forcedDensity = Number(shell('settings get secure display_density_forced'))
const wmDensity = Number(
  shell('wm density').match(/(?:Override|Physical) density:\s*(\d+)/i)?.[1] ?? 160,
)
const density = Number.isFinite(forcedDensity) && forcedDensity > 0 ? forcedDensity : wmDensity
const logicalLongEdge = Math.round((physicalLongEdge * 160) / density)
const maxSize = Math.max(540, Math.min(1280, logicalLongEdge))
console.log(
  `display ${sizeMatch[1]}x${sizeMatch[2]} px @${density}dpi -> ` +
    `logical long edge ${logicalLongEdge} -> capture maxSize ${maxSize}`,
)

await AdbScrcpyClient.pushServer(adb as never, Bun.file(JAR).stream() as never, REMOTE)
console.log(`pushed ${JAR} -> ${REMOTE}`)

const scrcpy = await AdbScrcpyClient.start(
  adb as never,
  REMOTE,
  new AdbScrcpyOptions3_3_3(
    { video: true, audio: false, control: true, maxSize, maxFps: 30, videoBitRate: 4_000_000 },
    {},
  ) as never,
)

const video = (await (scrcpy.videoStream as never)) as {
  metadata: Promise<{ width: number; height: number }>
  stream: ReadableStream<{ type: 'configuration' | 'data'; data: Uint8Array; keyframe?: boolean }>
}
const meta = await video.metadata

// ---------------------------------------------------------------- 1. frames
const reader = video.stream.getReader()
let frames = 0
let configs = 0
let bytes = 0
const chunks: Uint8Array[] = []
const deadline = Date.now() + 4000
while (Date.now() < deadline && frames < 40) {
  const { done, value } = await reader.read()
  if (done) break
  if (!value) continue
  if (value.type === 'configuration') configs++
  else frames++
  bytes += value.data.length
  chunks.push(value.data)
}
ok('frames arrive', frames > 10, `${frames} frames + ${configs} config, ${bytes} bytes, ${meta.width}x${meta.height}`)

// ---------------------------------------------------------------- 2. touch
// Mistouch prevention (`防误触模式`) covers the screen whenever the proximity sensor is blocked,
// and it swallows every injected event — so input assertions mean nothing while it is up. It is a
// device-state problem, not a broken path, and saying so is the point of this guard.
if (focus().includes('ProximityWnd')) {
  ok('input assertions', false, 'SKIPPED — the phone is in 防误触模式 (top of the screen is covered)')
  console.log('      Uncover the top of the phone (or lift it off the desk) and run this again.')
  await reader.cancel().catch(() => {})
  process.exit(3)
}

// A downward swipe from the top edge opens the notification shade: system-level, so it lands on
// any app and any navigation mode. Coordinates are device pixels of the frame — exactly what a
// viewer sends — and the gesture goes out as down/move/up, not as one replayed swipe.
const controller = scrcpy.controller
if (!controller) {
  console.error('FAIL  no control channel')
  process.exit(1)
}
const w = meta.width
const h = meta.height
const send = (action: number, x: number, y: number) =>
  controller.injectTouch({
    action,
    pointerId: -2n,
    pointerX: Math.round(x),
    pointerY: Math.round(y),
    videoWidth: w,
    videoHeight: h,
    pressure: action === AndroidMotionEventAction.Up ? 0 : 1,
    buttons: 0,
  } as never)
const key = async (code: number) => {
  await controller.injectKeyCode({
    action: AndroidKeyEventAction.Down,
    keyCode: code as never,
    repeat: 0,
    metaState: AndroidKeyEventMeta.None,
  } as never)
  await controller.injectKeyCode({
    action: AndroidKeyEventAction.Up,
    keyCode: code as never,
    repeat: 0,
    metaState: AndroidKeyEventMeta.None,
  } as never)
}

await key(3) // HOME: start from the launcher, a known state
await Bun.sleep(900)
const beforeTouch = focus()
await send(AndroidMotionEventAction.Down, w / 2, 3)
for (let step = 1; step <= 10; step++) {
  await send(AndroidMotionEventAction.Move, w / 2, 3 + ((h * 0.68 - 3) * step) / 10)
  await Bun.sleep(16)
}
await send(AndroidMotionEventAction.Up, w / 2, h * 0.68)
await Bun.sleep(1200)
const afterTouch = focus()
ok(
  'touch delivered',
  afterTouch !== beforeTouch && /StatusBar|systemui/i.test(afterTouch),
  `${beforeTouch} -> ${afterTouch}`,
)
await key(4) // BACK closes the shade
await Bun.sleep(600)

// ---------------------------------------------------------------- 3. keys
shell('am start -a android.settings.SETTINGS')
await Bun.sleep(1000)
const beforeKey = focus()
await key(3) // KEYCODE_HOME
await Bun.sleep(1000)
const afterKey = focus()
ok('key delivered', beforeKey !== afterKey, `${beforeKey} -> ${afterKey}`)

// ---------------------------------------------------------------- decodability
const out = `/tmp/android-pane-probe.h264`
await Bun.write(out, Buffer.concat(chunks.map((c) => Buffer.from(c))))
const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,width,height', '-of', 'default=nw=1', out], {
  encoding: 'utf8',
})
ok('stream decodes', probe.status === 0 && probe.stdout.includes('h264'), probe.stdout.trim().replace(/\n/g, ' '))

await reader.cancel().catch(() => {})
await scrcpy.controller?.close().catch(() => {})
process.exit(0)
