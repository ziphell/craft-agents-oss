/**
 * The desktop driver, in a process of its own.
 *
 * The driver's native layer talks to the OS window server / accessibility stack (on Windows:
 * UI Automation, GDI, DWM; on macOS: AX, ScreenCaptureKit). Those calls can block indefinitely
 * when an RDP session is disconnected or the target application stops responding, and when the
 * driver runs inside the main process that blocks the Electron event loop — the whole app
 * freezes. Running it here means a hung call only stalls this process, which the host kills on
 * timeout and replaces.
 *
 * The host (`computer-use-process-driver.ts`) owns the lifecycle and timeout; this file only
 * forwards one method call at a time to the driver.
 */

import {
  decodeValue,
  encodeValue,
  type DriverRequest,
  type DriverResponse,
} from './computer-use-driver-protocol'

interface ParentPort {
  on(event: 'message', listener: (message: unknown) => void): unknown
  postMessage(message: unknown): void
}

/** The surface `ComputerUseManager` uses; anything else is refused rather than guessed at. */
const METHODS = new Set([
  'isAvailable',
  'metadata',
  'startSession',
  'endSession',
  'listWindows',
  'getWindowState',
  'callTool',
  'shutdown',
])

function findParentPort(): ParentPort | null {
  const electronPort = (process as unknown as { parentPort?: ParentPort }).parentPort
  if (electronPort) return electronPort
  try {
    // Hosts without Electron's utilityProcess (a Node worker, e.g. in a test) still work.
    const nodePort = (require('node:worker_threads') as typeof import('node:worker_threads')).parentPort
    return (nodePort as unknown as ParentPort) ?? null
  } catch {
    return null
  }
}

let driverPromise: Promise<any> | null = null

function getDriver(): Promise<any> {
  if (!driverPromise) {
    driverPromise = (async () => {
      const sdk: any = await import('@trycua/cua-driver')
      return await sdk.CuaDriver.create({})
    })()
  }
  return driverPromise
}

async function answer(port: ParentPort, request: DriverRequest): Promise<void> {
  const { id, method } = request
  const args = Array.isArray(request.args) ? request.args : []
  try {
    if (!METHODS.has(method)) throw new Error(`The desktop driver has no "${method}" method.`)
    const driver = await getDriver()
    const value = await (driver[method] as (...a: unknown[]) => unknown)(...args)
    port.postMessage(encodeValue({ id, ok: true, value } satisfies DriverResponse))
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error ?? '')
    port.postMessage(encodeValue({
      id,
      ok: false,
      error: message || 'The desktop driver refused the command.',
    } satisfies DriverResponse))
  }
}

const port = findParentPort()

if (port) {
  let queue: Promise<void> = Promise.resolve()
  port.on('message', (event: unknown) => {
    const message = event && typeof event === 'object' && 'data' in event
      ? (event as { data: unknown }).data
      : event
    const request = decodeValue(message) as DriverRequest
    // Calls keep arrival order, so a lease replayed after a restart can never overtake the
    // command that follows it.
    queue = queue.then(() => answer(port, request))
  })
}
