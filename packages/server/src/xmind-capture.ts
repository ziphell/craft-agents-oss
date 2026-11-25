/**
 * The hub's mind-map render: a `.xmind` photographed by the launcher.
 *
 * `xmind_tool render` asks the shared seam (`setXmindRender`) for a picture; on the desktop the
 * answer is a hidden window, and here it is the same child process the office pages are captured
 * in — `playwright-core` imports under Bun and then hangs on `chromium.launch()`, so the browser
 * lives outside this process. `--xmind` is that child's verb.
 */

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setXmindRender, type XmindRender, type XmindRenderRequest } from '@craft-agent/shared/xmind'

export interface CliXmindOptions {
  /** The launcher. On the image this is `resources/render-host/craft-headless-export`. */
  command: string
  /** Arguments the command takes before its verb — how a test runs the bundle on node. */
  prefixArgs?: string[]
  timeoutMs?: number
}

/** The envelope `craft-headless-export` prints, as far as this file cares about it. */
interface XmindEnvelope {
  status?: string
  output_path?: string
  error?: string
  message?: string
}

export function createCliXmindRender(options: CliXmindOptions): XmindRender {
  const timeoutMs = options.timeoutMs ?? 120_000

  return async (input: XmindRenderRequest) => {
    const scratch = await mkdtemp(join(tmpdir(), 'craft-xmind-render-'))
    const target = join(scratch, 'mind-map.png')
    try {
      await run(options, [
        '--xmind',
        input.path,
        '--out',
        target,
        ...(input.sheet ? ['--sheet', input.sheet] : []),
        '--json',
      ], timeoutMs)
      // Success is a file, not a word: "the render finished" and "there is a picture" are two
      // different claims, and the second is the one the caller can act on.
      if (!existsSync(target)) throw new Error('The mind-map editor wrote no picture.')
      return new Uint8Array(await readFile(target))
    } finally {
      await rm(scratch, { recursive: true, force: true }).catch(() => undefined)
    }
  }
}

/** Install the render, or take it away when this host has no launcher. */
export function configureXmindRender(launcher: string | null): void {
  setXmindRender(launcher ? createCliXmindRender({ command: launcher }) : null)
}

function run(options: CliXmindOptions, args: string[], timeoutMs: number): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(options.command, [...(options.prefixArgs ?? []), ...args], {
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      reject(new Error(`Drawing this mind map took longer than ${Math.round(timeoutMs / 1000)}s.`))
    }, timeoutMs)

    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8')
    })
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8')
    })
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(new Error(`The mind-map renderer could not be started: ${error.message}`))
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      const envelope = parseEnvelope(stdout)
      if (envelope?.status === 'ok') return resolve()
      reject(
        new Error(
          envelope?.message ??
            envelope?.error ??
            (stderr.trim()
              ? stderr.trim().split('\n').slice(-2).join(' ')
              : `the mind-map renderer exited with code ${code}`),
        ),
      )
    })
  })
}

/** The last JSON object a process printed — the launcher's envelope, or one of its lines. */
function parseEnvelope(text: string): XmindEnvelope | null {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean)
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index]!
    if (!line.startsWith('{')) continue
    try {
      return JSON.parse(line) as XmindEnvelope
    } catch {
      // A line that only looks like JSON is not the answer; keep looking upwards.
    }
  }
  return null
}
