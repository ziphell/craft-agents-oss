/**
 * The hidden window that renders a cut on the host.
 *
 * The renderer itself lives in `apps/electron/src/renderer/components/edit/export-core.ts` because
 * the Web UI tab runs the exact same code in the person's browser; this page only supplies the
 * preload bridge (`window.editExport`) and the `window.__render` entry the host awaits.
 *
 * Bundled separately (`scripts/electron-build-export-page.ts`, render-host `build-cli.mjs`) because
 * it imports MediaBunny; the host loads it from `edit-export-page.js`.
 *
 * The bridge: bytes in (a `file://` page cannot `fetch` its own neighbours), chunks out (with
 * their file offset, because a muxer writes into a file rather than appending blindly), progress,
 * done.
 */

import {
  renderExportJob,
  type ExportBridge,
  type ExportJob,
} from '../renderer/components/edit/export-core'
import type { ExportLoudness } from '@craft-agent/shared/timeline/export-host'

interface Bridge extends ExportBridge {
  finish: (message: string | null) => void
  job: () => Promise<ExportJob>
  /** Optional: what the sound came out as, when the job asked for a loudness target. */
  loudness?: (loudness: ExportLoudness) => void
}

declare global {
  interface Window {
    editExport: Bridge
    __render: () => Promise<void>
  }
}

const bridge = () => window.editExport

window.__render = async () => {
  const current = bridge()
  try {
    const job = await current.job()
    if (!job) throw new Error('the export job did not reach the renderer')
    const report = await renderExportJob(job, current)
    if (report.loudness) current.loudness?.(report.loudness)
    current.finish(null)
  } catch (error) {
    // The host awaits this promise, so rejecting is what makes a failure a failure even when the
    // separate `done` message loses the race with the end of this call.
    current.finish(error instanceof Error ? error.message : String(error))
    throw error
  }
}
