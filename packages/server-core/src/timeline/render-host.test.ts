import { describe, expect, test } from 'bun:test'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { addOverlay, emptyDocument } from '@craft-agent/shared/timeline/document'
import { timelineExportHost, type TimelineExportJob } from '@craft-agent/shared/timeline/export-host'
import { installRenderHostTimelineHosts } from './render-host'

const fakeLauncher = (logPath: string): string => {
  const scriptPath = join(tmpdir(), `craft-render-host-fake-${Date.now().toString(36)}.mjs`)
  writeFileSync(
    scriptPath,
    [
      "import { readFileSync, writeFileSync } from 'node:fs'",
      'const argv = process.argv.slice(2)',
      "const job = JSON.parse(readFileSync(argv[argv.indexOf('--timeline-export') + 1], 'utf8'))",
      `writeFileSync(${JSON.stringify(logPath)}, JSON.stringify(job))`,
      "const out = argv[argv.indexOf('--out') + 1]",
      "writeFileSync(out, 'fake film')",
      "process.stdout.write(JSON.stringify({ command: 'timeline-export', status: 'ok', output_path: out, duration: 1 }) + '\\n')",
    ].join('\n'),
    'utf8',
  )
  return scriptPath
}

describe('render host timeline export', () => {
  test('writes the project font directory into the render job for a cut with text', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-render-host-test-'))
    const previousConfigDir = process.env.CRAFT_CONFIG_DIR
    process.env.CRAFT_CONFIG_DIR = join(dir, 'config')
    const logPath = join(dir, 'job.log.json')
    const launcher = fakeLauncher(logPath)
    const restore = installRenderHostTimelineHosts({
      command: process.execPath,
      prefixArgs: [launcher],
    })
    try {
      const host = timelineExportHost()
      expect(host).not.toBeNull()
      const document = addOverlay(emptyDocument('cut'), {
        kind: 'text',
        text: 'hello',
        start: 0,
        duration: 2,
      })
      const fontDirectory = join(dir, 'timelines', 'fonts')
      const finished = new Promise<TimelineExportJob>((resolve) => {
        host!.start({
          sessionId: 'session-1',
          name: 'cut',
          document,
          outPath: join(dir, 'out.mp4'),
          container: 'mp4',
          pathOf: (src) => src,
          fontDirectory,
          onFinished: resolve,
        })
      })
      const job = await finished
      expect(job.status).toBe('completed')
      const posted = JSON.parse(readFileSync(logPath, 'utf8')) as {
        fontDirectory?: string
        overlays?: Array<{ text?: string }>
      }
      expect(posted.fontDirectory).toBe(fontDirectory)
      expect(posted.overlays?.[0]?.text).toBe('hello')
    } finally {
      restore()
      if (previousConfigDir === undefined) delete process.env.CRAFT_CONFIG_DIR
      else process.env.CRAFT_CONFIG_DIR = previousConfigDir
      rmSync(dir, { recursive: true, force: true })
      rmSync(launcher, { force: true })
    }
  })
})

/** A launcher that behaves like the real CLI: writes `<out>.part`, then either fails or hangs. */
const partLauncher = (mode: 'fail' | 'hang'): string => {
  const scriptPath = join(tmpdir(), `craft-render-host-part-${mode}-${Date.now().toString(36)}.mjs`)
  writeFileSync(
    scriptPath,
    [
      "import { writeFileSync } from 'node:fs'",
      'const argv = process.argv.slice(2)',
      "const out = argv[argv.indexOf('--out') + 1]",
      "writeFileSync(out + '.part', 'half written')",
      mode === 'fail'
        ? "process.stdout.write(JSON.stringify({ command: 'timeline-export', status: 'error', code: 'export_failed', message: 'encoder failed' }) + '\n')"
        : 'setInterval(() => {}, 1000)',
    ].join('\n'),
    'utf8',
  )
  return scriptPath
}

describe('render host timeline export partial files', () => {
  for (const mode of ['fail', 'hang'] as const) {
    test(`${mode}: a failed or cancelled export leaves the existing film alone and sweeps the .part`, async () => {
      const dir = mkdtempSync(join(tmpdir(), 'craft-render-host-part-test-'))
      const previousConfigDir = process.env.CRAFT_CONFIG_DIR
      process.env.CRAFT_CONFIG_DIR = join(dir, 'config')
      const launcher = partLauncher(mode)
      const restore = installRenderHostTimelineHosts({
        command: process.execPath,
        prefixArgs: [launcher],
      })
      try {
        const host = timelineExportHost()
        expect(host).not.toBeNull()
        const outPath = join(dir, 'out.mp4')
        writeFileSync(outPath, 'old film')
        const partPath = `${outPath}.part`
        const finished = new Promise<TimelineExportJob>((resolve) => {
          const job = host!.start({
            sessionId: 'session-part',
            name: 'cut',
            document: emptyDocument('cut'),
            outPath,
            container: 'mp4',
            pathOf: (src) => src,
            onFinished: resolve,
          })
          if (mode === 'hang') {
            const timer = setInterval(() => {
              if (!existsSync(partPath)) return
              clearInterval(timer)
              host!.cancel(job.id)
            }, 10)
          }
        })
        const job = await finished
        expect(job.status).toBe(mode === 'hang' ? 'cancelled' : 'failed')
        expect(readFileSync(outPath, 'utf8')).toBe('old film')
        expect(existsSync(partPath)).toBe(false)
      } finally {
        restore()
        if (previousConfigDir === undefined) delete process.env.CRAFT_CONFIG_DIR
        else process.env.CRAFT_CONFIG_DIR = previousConfigDir
        rmSync(dir, { recursive: true, force: true })
        rmSync(launcher, { force: true })
      }
    })
  }
})
