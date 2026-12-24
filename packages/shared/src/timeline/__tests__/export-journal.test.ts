import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { existsSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  EXPORT_JOURNAL_TTL_MS,
  exportJournalDir,
  pruneExportJournal,
  reconcileExportJournal,
  saveExportJournal,
} from '../export-journal'
import type { TimelineExportJob } from '../export-host'

let previousConfigDir: string | undefined
let configDir = ''

beforeEach(() => {
  previousConfigDir = process.env.CRAFT_CONFIG_DIR
  configDir = mkdtempSync(join(tmpdir(), 'craft-export-journal-'))
  process.env.CRAFT_CONFIG_DIR = configDir
})

afterEach(() => {
  if (previousConfigDir === undefined) delete process.env.CRAFT_CONFIG_DIR
  else process.env.CRAFT_CONFIG_DIR = previousConfigDir
  rmSync(configDir, { recursive: true, force: true })
})

const makeJob = (overrides: Partial<TimelineExportJob> = {}): TimelineExportJob => ({
  id: `export-${randomUUID()}`,
  sessionId: 'session-1',
  name: 'film',
  outPath: join(configDir, 'film.mp4'),
  container: 'mp4',
  audioOnly: false,
  status: 'running',
  startedAt: 1000,
  ...overrides,
})

describe('export journal', () => {
  test('keeps an active row and its .part while another live process owns it', () => {
    const scope = 'live'
    const job = makeJob()
    const part = `${job.outPath}.part`
    writeFileSync(part, 'partial')
    saveExportJournal(scope, job, 4242)

    const rows = reconcileExportJournal(scope, {
      currentPid: 1,
      pidAlive: (pid) => pid === 4242,
      now: 2000,
    })
    expect(rows).toEqual([])
    expect(existsSync(part)).toBe(true)
    expect(existsSync(exportJournalDir(scope))).toBe(true)
  })

  test('marks a dead or reused-pid active row failed and removes its .part, keeping the film', () => {
    const scope = 'stale'
    const job = makeJob()
    const part = `${job.outPath}.part`
    writeFileSync(part, 'partial')
    writeFileSync(job.outPath, 'old film')
    saveExportJournal(scope, job, 4242)

    for (const [currentPid, pidAlive] of [
      [1, () => false],
      [4242, () => true], // pid reused by this process: hydration happens before it starts any job
    ] as const) {
      const rows = reconcileExportJournal(scope, { currentPid, pidAlive, now: 5000 })
      expect(rows).toHaveLength(1)
      expect(rows[0]?.status).toBe('failed')
      expect(rows[0]?.message).toContain('interrupted')
      expect(existsSync(part)).toBe(false)
      expect(readFileSync(job.outPath, 'utf8')).toBe('old film')
      const saved = JSON.parse(readFileSync(join(exportJournalDir(scope), `${job.id}.json`), 'utf8'))
      expect(saved.status).toBe('failed')
    }
  })

  test('hydrates recent finished rows and prunes rows past the retention window', () => {
    const scope = 'retention'
    const now = 10_000_000
    const recent = makeJob({ id: 'export-recent', status: 'completed', completedAt: now - 1000 })
    const old = makeJob({ id: 'export-old', status: 'failed', completedAt: now - EXPORT_JOURNAL_TTL_MS - 1 })
    const active = makeJob({ id: 'export-active', status: 'running', startedAt: now - EXPORT_JOURNAL_TTL_MS * 3 })
    saveExportJournal(scope, recent, process.pid)
    saveExportJournal(scope, old, process.pid)
    saveExportJournal(scope, active, process.pid)

    const rows = reconcileExportJournal(scope, { currentPid: process.pid, now, pidAlive: () => false })
    const ids = rows.map((row) => row.id).sort()
    // The never-finished row was reconciled to failed at `now` (still recent); the old finished row is gone.
    expect(ids).toEqual(['export-active', 'export-recent'])
    expect(rows.find((row) => row.id === 'export-active')?.status).toBe('failed')
    expect(existsSync(join(exportJournalDir(scope), 'export-old.json'))).toBe(false)

    const completedAt = now - 1000
    saveExportJournal(scope, { ...recent, completedAt }, process.pid)
    pruneExportJournal(scope, completedAt + EXPORT_JOURNAL_TTL_MS + 1)
    expect(existsSync(join(exportJournalDir(scope), 'export-recent.json'))).toBe(false)
    expect(existsSync(join(exportJournalDir(scope), 'export-active.json'))).toBe(true)
  })
})
