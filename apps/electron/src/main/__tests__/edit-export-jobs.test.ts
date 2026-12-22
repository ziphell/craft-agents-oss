import { describe, expect, mock, test } from 'bun:test'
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

mock.module('../edit-export', () => ({
  exportCutToFile: async (input: TimelineExportInput) => {
    calls.input = input
    await new Promise<void>((resolve) => {
      calls.release = resolve
    })
    return { ok: true, path: input.outPath, duration: 1 }
  },
  exportPlanToFile: async () => ({ ok: true }),
}))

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
  })
})
