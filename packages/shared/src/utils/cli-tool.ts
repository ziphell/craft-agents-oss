/**
 * Running one of the bundled command-line tools from a host process.
 *
 * The tools are bundles in `resources/cli-tools/dist`; only their native packages sit beside
 * them. A caller that wants one runs it in a child process rather than importing it: the work these
 * tools do (decoding audio, reading OCR, re-encoding a phone photo) is CPU-bound and synchronous,
 * and doing it in a conversation's process would stop every other conversation for as long as it
 * took.
 *
 * This lives in `shared` because two layers need it: the server (attachments, panels) and the
 * agent itself (`call_llm` normalising a picture before it is sent to a model).
 */

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'
import { getBundledAssetsDir } from './paths'

/** Where the tool bundles live: the environment's answer first, then the app's own resources. */
export function cliToolsDir(): string | null {
  const configured = process.env.CRAFT_CLI_TOOLS?.trim()
  if (configured) return configured
  return getBundledAssetsDir('cli-tools/dist') ?? null
}

/**
 * The runtime that runs a bundle, and the arguments it needs before the file.
 *
 * The desktop app runs its Electron binary as Node (`ELECTRON_RUN_AS_NODE`), so the tools ship
 * without a separate runtime. A headless server *is* Bun, so its own executable is the answer.
 * `CRAFT_BUN` remains an explicit developer override; `argsPrefix` exists because Bun takes
 * `run <file>` while Node does not.
 */
export interface CliRuntime {
  command: string
  argsPrefix: string[]
  /** Extra environment for the child (e.g. `ELECTRON_RUN_AS_NODE`). */
  env: NodeJS.ProcessEnv
}

export function cliRuntime(): CliRuntime {
  const configured = process.env.CRAFT_BUN?.trim()
  if (configured) return { command: configured, argsPrefix: ['run'], env: {} }

  // Electron ships a Node and is already in the installation. The flag is what makes
  // `process.execPath` run a script instead of starting a second copy of the app.
  if (typeof process.versions?.electron === 'string') {
    return {
      command: process.execPath,
      argsPrefix: [],
      env: { ELECTRON_RUN_AS_NODE: '1' },
    }
  }

  const self = basename(process.execPath).toLowerCase()
  if (self.startsWith('bun')) return { command: process.execPath, argsPrefix: ['run'], env: {} }
  if (self.startsWith('node')) return { command: process.execPath, argsPrefix: [], env: {} }

  return { command: 'bun', argsPrefix: ['run'], env: {} }
}

export interface CliRun {
  ok: boolean
  stdout: string
  stderr: string
  /** A sentence for the caller when the tool could not be run at all. */
  message?: string
}

/**
 * Run a bundle to completion.
 *
 * Never throws: a missing build, a crash and a timeout are all answers a settings page or a canvas
 * can render, and each says which one it was.
 */
export function runCliTool(
  name: string,
  args: readonly string[],
  options: { timeoutMs?: number; cwd?: string } = {},
): Promise<CliRun> {
  const dir = cliToolsDir()
  const file = dir ? join(dir, `${name}.mjs`) : null
  if (!file || !existsSync(file)) {
    return Promise.resolve({
      ok: false,
      stdout: '',
      stderr: '',
      message: `${name} is not built in this installation. Run \`bun run build:cli-tools\` and restart.`,
    })
  }

  const timeoutMs = options.timeoutMs ?? 30 * 60 * 1000
  const runtime = cliRuntime()
  return new Promise((resolve) => {
    const child = spawn(runtime.command, [...runtime.argsPrefix, file, ...args], {
      cwd: options.cwd,
      env: { ...process.env, ...runtime.env },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    })
    let stdout = ''
    let stderr = ''
    let settled = false
    const finish = (result: CliRun) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }
    const timer = setTimeout(() => {
      child.kill()
      finish({
        ok: false,
        stdout,
        stderr,
        message: `${name} took longer than ${Math.round(timeoutMs / 60000)} minutes and was stopped.`,
      })
    }, timeoutMs)

    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8')
    })
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8')
    })
    child.on('error', (error) => {
      finish({ ok: false, stdout, stderr, message: `${name} could not start: ${error.message}` })
    })
    child.on('close', (code) => {
      if (code === 0) {
        finish({ ok: true, stdout, stderr })
        return
      }
      const reason = stderr.trim().split(/\r?\n/).filter(Boolean).pop()
      finish({
        ok: false,
        stdout,
        stderr,
        message: reason || `${name} exited with code ${code ?? 'unknown'}.`,
      })
    })
  })
}
