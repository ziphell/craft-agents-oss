import { describe, expect, mock, test } from 'bun:test'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { TimelineExportInput } from '@craft-agent/shared/timeline/export-host'
import { emptyDocument } from '@craft-agent/shared/timeline/document'

interface Calls {
  input?: TimelineExportInput
  release?: () => void
}

const calls: Calls = {}
/** Read through a function so the test keeps the nullable type after resetting the holder. */
const currentCalls = (): Calls => calls

let planResult: { ok: boolean; cancelled?: boolean; message?: string } = { ok: true }

mock.module('../edit-export', () => ({
  exportCutToFile: async (input: TimelineExportInput) => {
    calls.input = input
    await new Promise<void>((resolve) => {
      calls.release = resolve
    })
    return { ok: true, path: input.outPath, duration: 1 }
  },
  exportPlanToFile: async () => planResult,
}))

const CONFIG_DIR = mkdtempSync(join(tmpdir(), 'craft-edit-export-jobs-config-'))
process.env.CRAFT_CONFIG_DIR = CONFIG_DIR

const { timelineExportJobs } = await import('../edit-export-jobs')

const waitFor = async (predicate: () => boolean): Promise<void> => {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if (predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  throw new Error('timed out waiting for the export job')
}

describe('timelineExportJobs.start', () => {
  test('passes the project font directory and motion sources on to the exporter', async () => {
    calls.input = undefined
    calls.release = undefined
    const motionComponents = { 'builtin/title-rise': { manifest: {}, code: '' } }
    const job = timelineExportJobs.start({
      sessionId: 'session-1',
      document: emptyDocument('cut'),
      name: 'cut',
      outPath: join(tmpdir(), 'craft-edit-export-jobs-test.mp4'),
      container: 'mp4',
      pathOf: (src) => src,
      motionComponents: motionComponents as never,
      fontDirectory: 'C:/workspace/timelines/fonts',
    })

    await waitFor(() => currentCalls().input !== undefined && currentCalls().release !== undefined)
    const seen = currentCalls()
    expect(seen.input?.fontDirectory).toBe('C:/workspace/timelines/fonts')
    expect(seen.input?.motionComponents).toEqual(motionComponents as never)

    seen.release?.()
    await waitFor(() => timelineExportJobs.status(job.id)?.status === 'completed')

    // The metadata journal mirrors the finished row so a restart can still answer for it.
    const recordPath = join(CONFIG_DIR, 'export-jobs', 'desktop', `${job.id}.json`)
    expect(existsSync(recordPath)).toBe(true)
    const record = JSON.parse(readFileSync(recordPath, 'utf8')) as { status?: string; outPath?: string }
    expect(record.status).toBe('completed')
    expect(record.outPath).toBe(job.outPath)
  })
})

describe('timelineExportJobs.startPlan', () => {
  for (const outcome of [
    { ok: false, cancelled: true, name: 'cancelled' },
    { ok: false, message: 'encoder failed', name: 'failed' },
  ]) {
    test(`${outcome.name}: an existing film stays untouched and no .part remains`, async () => {
      const dir = mkdtempSync(join(tmpdir(), 'craft-edit-export-jobs-part-'))
      try {
        const outPath = join(dir, 'film.mp4')
        writeFileSync(outPath, 'old film')
        planResult = { ok: outcome.ok, ...(outcome.cancelled ? { cancelled: true } : {}), ...(outcome.message ? { message: outcome.message } : {}) }
        const finished = new Promise<{ ok: boolean; cancelled?: boolean }>((resolve) => {
          timelineExportJobs.startPlan!({
            sessionId: 'session-part',
            name: 'film',
            outPath,
            container: 'mp4',
            plan: {} as never,
            onFinished: (result) => resolve(result),
          })
        })
        const result = await finished
        expect(result.ok).toBe(false)
        expect(result.cancelled === true).toBe(outcome.cancelled === true)
        expect(readFileSync(outPath, 'utf8')).toBe('old film')
        expect(existsSync(`${outPath}.part`)).toBe(false)
      } finally {
        planResult = { ok: true }
        rmSync(dir, { recursive: true, force: true })
      }
    })
  }
})
