/**
 * Host side of the isolated desktop driver (all Electron platforms).
 *
 * Why a process: the driver's native layer talks to the OS window server / accessibility stack
 * (UIA, GDI, AX) and can block — an RDP session that is disconnected, a target app that stopped
 * pumping its message loop, a locked desktop. Embedded in the main process that takes the
 * Electron event loop with it and the entire app freezes. In a utility process a hung call costs
 * one helper process: every call carries a timeout, the wedged process is killed and the next
 * call starts a fresh one.
 *
 * The proxy exposes the same method names and shapes as `CuaDriver`, so `ComputerUseManager`
 * talks to it unchanged.
 */

import { join } from 'node:path'
import { utilityProcess, type UtilityProcess } from 'electron'
import {
  decodeValue,
  encodeValue,
  type DriverRequest,
  type DriverResponse,
} from './computer-use-driver-protocol'

/** A healthy driver call answers in well under a second; a minute-long wait is a hang. */
export const DRIVER_CALL_TIMEOUT_MS = 15_000

interface PendingCall {
  method: string
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  timer: NodeJS.Timeout
}

export interface ProcessDriverOptions {
  log?: (message: string, details?: Record<string, unknown>) => void
  timeoutMs?: number
  /** Override for tests; defaults to the bundled worker beside this file. */
  workerPath?: string
}

export function createProcessDriver(options: ProcessDriverOptions = {}): any {
  const log = options.log ?? (() => {})
  const timeoutMs = options.timeoutMs ?? DRIVER_CALL_TIMEOUT_MS
  const workerPath = options.workerPath ?? join(__dirname, 'computer-use-worker.cjs')

  let child: UtilityProcess | null = null
  let starting: Promise<UtilityProcess> | null = null
  let activeSession: string | null = null
  let nextId = 1
  const pending = new Map<number, PendingCall>()

  const timeoutError = (method: string) => new Error(
    `The desktop driver stopped responding (${method} took over ${Math.round(timeoutMs / 1000)}s). ` +
    'The remote desktop may be disconnected; it was restarted, so try again once the screen is back.',
  )

  const failPending = (makeError: (call: PendingCall) => Error) => {
    for (const call of pending.values()) {
      clearTimeout(call.timer)
      call.reject(makeError(call))
    }
    pending.clear()
  }

  const stopChild = () => {
    const proc = child
    child = null
    if (!proc) return
    try {
      proc.kill()
    } catch { /* already gone */ }
  }

  const send = (proc: UtilityProcess, method: string, args: unknown[]): Promise<unknown> =>
    new Promise((resolve, reject) => {
      const id = nextId++
      const timer = setTimeout(() => {
        if (!pending.has(id)) return
        // The native call is wedged (typically an RDP disconnect leaves UIA/GDI waiting for a
        // desktop that is not there). Kill the process rather than leave the desktop held; the
        // next command starts a fresh one.
        log('computer-use: driver call timed out', { method, timeoutMs })
        stopChild()
        failPending((call) => timeoutError(call.method))
      }, timeoutMs)
      pending.set(id, { method, resolve, reject, timer })
      try {
        proc.postMessage(encodeValue({ id, method, args } satisfies DriverRequest))
      } catch (error) {
        clearTimeout(timer)
        pending.delete(id)
        reject(error instanceof Error ? error : new Error(String(error)))
      }
    })

  const forkChild = (): UtilityProcess => {
    const proc = utilityProcess.fork(workerPath, [], { serviceName: 'Craft Desktop Driver' })
    proc.on('message', (message: unknown) => {
      if (child !== proc) return
      let response: DriverResponse
      try {
        response = decodeValue(message) as DriverResponse
      } catch {
        return
      }
      if (!response || typeof response !== 'object' || typeof response.id !== 'number') return
      const call = pending.get(response.id)
      if (!call) return
      pending.delete(response.id)
      clearTimeout(call.timer)
      if (response.ok) call.resolve(response.value)
      else call.reject(new Error(response.error || 'The desktop driver refused the command.'))
    })
    proc.on('exit', (code: number) => {
      if (child !== proc) return
      child = null
      log('computer-use: driver process exited', { code })
      failPending(() => new Error(
        'The desktop driver exited unexpectedly. It will be restarted on the next command.',
      ))
    })
    return proc
  }

  const waitForSpawn = (proc: UtilityProcess): Promise<void> =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('The desktop driver process did not start in time.'))
      }, timeoutMs)
      proc.once('spawn', () => {
        clearTimeout(timer)
        resolve()
      })
      proc.once('exit', (code: number) => {
        clearTimeout(timer)
        reject(new Error(`The desktop driver process exited while starting (code ${code}).`))
      })
    })

  const ensureChild = async (): Promise<UtilityProcess> => {
    if (child) return child
    if (!starting) {
      starting = (async () => {
        const proc = forkChild()
        child = proc
        try {
          await waitForSpawn(proc)
        } catch (error) {
          if (child === proc) child = null
          try {
            proc.kill()
          } catch { /* already gone */ }
          throw error
        }
        if (activeSession) {
          // A fresh driver has no lease. Re-apply the one this proxy holds so "one desktop, one
          // session" survives a restart after a hang.
          try {
            await send(proc, 'startSession', [{ session: activeSession }])
          } catch (error) {
            log('computer-use: could not restore the driver lease after restart', { error: String(error) })
            if (child !== proc) throw error
          }
        }
        return proc
      })().finally(() => {
        starting = null
      })
    }
    return starting
  }

  const call = (method: string, args: unknown[]): Promise<any> =>
    ensureChild().then((proc) => send(proc, method, args))

  return {
    isAvailable: () => call('isAvailable', []),
    metadata: () => call('metadata', []),
    startSession: async (input?: { session?: string }) => {
      // A label is a desktop lease to replay after a restart; `startSession({})` (the implicit
      // session) carries none and must not overwrite the lease this proxy is holding.
      const session = typeof input?.session === 'string' && input.session ? input.session : null
      if (child) {
        const result = await call('startSession', [input ?? {}])
        if (session) activeSession = session
        return result
      }
      // No process yet: record the lease first so the fresh process starts with it instead of
      // receiving two startSession calls.
      if (session) activeSession = session
      await ensureChild()
      return {}
    },
    endSession: async (input?: { session?: string }) => {
      activeSession = null
      // A wedged process has already been killed — do not spawn a new one just to end a lease
      // that died with it.
      if (!child) return {}
      return call('endSession', [input ?? {}])
    },
    listWindows: (input: unknown) => call('listWindows', [input]),
    getWindowState: (input: unknown) => call('getWindowState', [input]),
    callTool: (name: string, argumentsJson: string) => call('callTool', [name, argumentsJson]),
    shutdown: async () => {
      activeSession = null
      stopChild()
      failPending(() => new Error('The desktop driver was shut down.'))
    },
  }
}
