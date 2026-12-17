/**
 * Packing a 剪映 OTIOZ — a plain ZIP whose root holds `content.otio` and optional `media/`.
 *
 * `content.otio` is UTF-8 JSON; media files are stored as-is (deflating an already-compressed mp4
 * buys nothing). All paths are relative to the ZIP root, which is what 剪映 expects.
 */

import { strToU8, zipSync, type ZippableFile } from 'fflate'

export interface OtiozMediaEntry {
  /** Path from the ZIP root, e.g. `media/a.mp4`. */
  zipPath: string
  data: Uint8Array
}

export function buildOtioz(content: Record<string, unknown>, media: readonly OtiozMediaEntry[]): Uint8Array {
  const entries: Record<string, ZippableFile> = {
    'content.otio': strToU8(JSON.stringify(content, null, 2)),
  }
  for (const file of media) {
    entries[file.zipPath] = [file.data, { level: 0 }]
  }
  return zipSync(entries, { level: 6 })
}
