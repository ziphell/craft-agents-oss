import { describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import {
  abandonExportDir,
  createExportDir,
  exportScratchRoot,
  releaseExport,
  storeExport,
  sweepExportOrphans,
} from './export-store'

const oldTime = new Date(Date.now() - 2 * 60 * 60 * 1000)

const ageDir = (dir: string): void => {
  utimesSync(dir, oldTime, oldTime)
}

describe('export scratch store', () => {
  test('abandonExportDir removes a half-published directory', () => {
    const dir = createExportDir()
    writeFileSync(join(dir, 'film.mp4'), 'half')
    expect(existsSync(dir)).toBe(true)
    abandonExportDir(dir)
    expect(existsSync(dir)).toBe(false)
  })

  test('sweepExportOrphans drops aged orphans but keeps pending, live and fresh directories', () => {
    // Start the sweeper before making the fixtures so its initial sweep cannot race them.
    const pending = createExportDir()
    const liveDir = createExportDir()
    const liveFile = join(liveDir, 'film.mp4')
    writeFileSync(liveFile, 'film')
    const live = storeExport({ path: liveFile, name: 'film.mp4', mime: 'video/mp4' })

    const root = exportScratchRoot()
    const orphanOld = join(root, `orphan-old-${randomUUID()}`)
    const orphanFresh = join(root, `orphan-fresh-${randomUUID()}`)
    const strayFile = join(root, `stray-${randomUUID()}.txt`)
    mkdirSync(orphanOld, { recursive: true })
    writeFileSync(join(orphanOld, 'part.mp4'), 'partial')
    mkdirSync(orphanFresh, { recursive: true })
    writeFileSync(join(orphanFresh, 'part.mp4'), 'fresh partial')
    writeFileSync(strayFile, 'not a directory')
    // Pending and live directories are protected even if they look old.
    ageDir(pending)
    ageDir(liveDir)
    ageDir(orphanOld)
    ageDir(strayFile)

    try {
      sweepExportOrphans()

      expect(existsSync(orphanOld)).toBe(false)
      expect(existsSync(orphanFresh)).toBe(true)
      expect(existsSync(strayFile)).toBe(true)
      expect(existsSync(pending)).toBe(true)
      expect(existsSync(liveDir)).toBe(true)
    } finally {
      abandonExportDir(pending)
      abandonExportDir(orphanFresh)
      rmSync(strayFile, { force: true })
      releaseExport(live.id)
    }
    expect(existsSync(liveDir)).toBe(false)
  })
})
