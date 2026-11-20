/**
 * The adb this app uses — one place that decides which binary, which server, and how to say
 * what is wrong.
 *
 * Two decisions here were measured, not chosen:
 *
 * 1. **One server, on the default port.** A second adb server on a private port cannot see a
 *    phone another server already holds — USB access is exclusive. Measured: with the phone
 *    attached and a server on 5037, a server started on 5038 listed zero devices. So a private
 *    port would make the pane report "no device" while `adb devices` shows one.
 * 2. **The person's adb wins, ours is the fallback.** Pointing a newer bundled client at an older
 *    running server makes adb kill and restart that server — which is somebody's Android Studio
 *    losing its connection. A machine that already has adb should keep using it; the bundled copy
 *    exists so a machine without platform-tools can work at all.
 */

import { homedir } from 'node:os'
import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import net from 'node:net'
import { mainLog } from './logger'

const execFileAsync = promisify(execFile) as (
  file: string,
  args: string[],
  options: { timeout?: number; windowsHide?: boolean; encoding?: 'utf8' },
) => Promise<{ stdout: string; stderr: string }>

/** Every adb client in this app talks to this server. */
export const ADB_PORT = 5037

/** True once *this process* started the server, so quitting can stop only what it started. */
let startedByUs = false
/** Resolution happens once: it probes the machine, which is not free. */
let resolved: { binary: string | null; source: 'env' | 'path' | 'sdk' | 'bundled' | null } | null =
  null

function executables(): { exe: string; platformDirs: string[] } {
  const exe = process.platform === 'win32' ? 'adb.exe' : 'adb'
  // arch first, then the bare platform name — the macOS build is a universal binary, so one
  // directory serves both arches there.
  const platformDirs = [
    `${process.platform}-${process.arch}`,
    process.platform,
    ...(process.platform === 'linux' ? ['linux-x64'] : []),
  ]
  return { exe, platformDirs }
}

function bundledCandidates(): string[] {
  const { exe, platformDirs } = executables()
  const roots = [
    process.resourcesPath ? join(process.resourcesPath, 'bin') : null,
    join(__dirname, 'resources', 'bin'),
    join(__dirname, '../resources', 'bin'),
  ].filter((root): root is string => Boolean(root))
  return roots.flatMap((root) => platformDirs.map((dir) => join(root, dir, exe)))
}

function sdkCandidates(): string[] {
  const { exe } = executables()
  const roots = [process.env.ANDROID_SDK_ROOT, process.env.ANDROID_HOME].filter(
    (root): root is string => Boolean(root),
  )
  return [
    ...roots.map((root) => join(root, 'platform-tools', exe)),
    join(homedir(), 'AppData', 'Local', 'Android', 'Sdk', 'platform-tools', exe),
    join(homedir(), 'Library', 'Android', 'sdk', 'platform-tools', exe),
    join(homedir(), 'Android', 'Sdk', 'platform-tools', exe),
  ]
}

/** Whether a command name resolves on PATH, without trusting `existsSync` with a bare name. */
async function onPath(name: string): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = spawn(name, ['version'], { stdio: 'ignore', windowsHide: true })
    probe.once('error', () => resolve(false))
    probe.once('close', (code) => resolve(code === 0))
  })
}

/**
 * Which adb to run.
 *
 * Order is deliberate: an explicit override, then the machine's own, then an SDK, then the copy
 * shipped with the app. Returns `null` only when nothing anywhere can run adb.
 */
export async function resolveAdbBinary(): Promise<string | null> {
  if (resolved) return resolved.binary

  const override = process.env.ANDROID_ADB_PATH
  if (override && existsSync(override)) {
    resolved = { binary: override, source: 'env' }
    return override
  }
  if (await onPath('adb')) {
    resolved = { binary: 'adb', source: 'path' }
    return 'adb'
  }
  const sdk = sdkCandidates().find((candidate) => existsSync(candidate))
  if (sdk) {
    resolved = { binary: sdk, source: 'sdk' }
    return sdk
  }
  const bundled = bundledCandidates().find((candidate) => existsSync(candidate))
  resolved = { binary: bundled ?? null, source: bundled ? 'bundled' : null }
  return resolved.binary
}

/** What is wrong with adb right now, in a sentence — or `null` when nothing is. */
export async function adbProblem(): Promise<string | null> {
  const binary = await resolveAdbBinary()
  if (!binary) {
    return (
      'adb was not found on this computer, so the phone cannot be reached. Install Android ' +
      'platform-tools, or set ANDROID_ADB_PATH to an adb executable.'
    )
  }
  if (await serverListening()) return null
  try {
    await ensureServer()
    return null
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

function serverListening(): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port: ADB_PORT })
    const done = (value: boolean) => {
      socket.destroy()
      resolve(value)
    }
    socket.once('connect', () => done(true))
    socket.once('error', () => done(false))
    socket.setTimeout(1500, () => done(false))
  })
}

/**
 * Make sure a server is answering, starting one if nothing is.
 *
 * A server that is already listening is used as it is — killing and restarting somebody's adb
 * (because this build's client is newer) would take their editor's device connection with it.
 */
export async function ensureServer(): Promise<void> {
  if (await serverListening()) return
  const binary = await resolveAdbBinary()
  if (!binary) throw new Error((await adbProblem()) ?? 'adb is unavailable')

  mainLog.info(`starting adb server via ${binary}`)
  await execFileAsync(binary, ['start-server'], { timeout: 25_000, windowsHide: true })
  startedByUs = true
  for (let attempt = 0; attempt < 50; attempt++) {
    if (await serverListening()) return
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(
    'adb started but never began listening. Another program may be holding port 5037; close it ' +
      'and try again.',
  )
}

/** Stop the server — only if this process started it. */
export async function stopServer(): Promise<void> {
  if (!startedByUs) return
  const binary = await resolveAdbBinary()
  if (!binary) return
  await execFileAsync(binary, ['kill-server'], { timeout: 10_000, windowsHide: true }).catch(
    () => {},
  )
  startedByUs = false
}

/** Run adb and return its stdout. Every call names the server port explicitly. */
export async function adbExec(args: string[]): Promise<string> {
  const binary = await resolveAdbBinary()
  if (!binary) throw new Error((await adbProblem()) ?? 'adb is unavailable')
  const { stdout } = await execFileAsync(binary, ['-P', String(ADB_PORT), ...args], {
    encoding: 'utf8',
    timeout: 25_000,
    windowsHide: true,
  })
  return stdout.trim()
}

/** Run one command on a device. The whole command is one argument so the device shell keeps it. */
export async function adbShell(serial: string, command: string): Promise<string> {
  return adbExec(['-s', serial, 'shell', command])
}

/** 160 dpi is Android's baseline: `logical = physical * 160 / density`. */
export const DENSITY_BASE = 160

/**
 * The phone's screen, in both spaces.
 *
 * The logical numbers are the ones every tool speaks: a screenshot is taken at this size and a tap
 * names a point in it. They are one reading of the *effective* display, so two adb commands can
 * disagree and still be right:
 *
 * - **`wm size`** prints the panel and, when the device is set to another resolution, an override.
 *   The override is what is on screen, so it wins.
 * - **`wm density`** has the same trap, and on the Huawei it is the *worse* one: `wm density`
 *   reports 640 (the panel's own), while the system actually renders at 480 — measured, the phone
 *   says `w360dp`. `settings get secure display_density_forced` carries the real 480, so it wins
 *   over `wm density`. Reading `wm density` alone produced a 270 dp screen for a 360 dp phone.
 */
export interface DisplayMetrics {
  /** Device pixels (an override wins), which is what a raw `screencap` returns. */
  width: number
  height: number
  /** Effective dpi; 160 means 1× logical. */
  density: number
  /** 1× logical pixels (`physical * 160 / density`), the space screenshots and taps use. */
  logicalWidth: number
  logicalHeight: number
}

function positiveInt(value: string | undefined): number | null {
  if (!value) return null
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

/** `wm size` / `wm density`, preferring an override over the panel's own numbers. */
export async function readDisplayMetrics(serial: string): Promise<DisplayMetrics> {
  const [sizeOut, densityOut, forcedOut] = await Promise.all([
    adbShell(serial, 'wm size'),
    adbShell(serial, 'wm density'),
    adbShell(serial, 'settings get secure display_density_forced').catch(() => ''),
  ])

  const sizeMatch =
    sizeOut.match(/Override size:\s*(\d+)x(\d+)/i) ?? sizeOut.match(/Physical size:\s*(\d+)x(\d+)/i)
  const width = positiveInt(sizeMatch?.[1])
  const height = positiveInt(sizeMatch?.[2])
  if (!width || !height) {
    throw new Error(`Could not read the screen size from ${serial} ("${sizeOut.trim()}").`)
  }

  const densityMatch =
    densityOut.match(/Override density:\s*(\d+)/i) ??
    densityOut.match(/Physical density:\s*(\d+)/i)
  // The forced setting is the effective density; `wm density` can still name the panel's.
  const density =
    positiveInt(forcedOut.trim()) ?? positiveInt(densityMatch?.[1]) ?? DENSITY_BASE

  return {
    width,
    height,
    density,
    logicalWidth: Math.round((width * DENSITY_BASE) / density),
    logicalHeight: Math.round((height * DENSITY_BASE) / density),
  }
}
