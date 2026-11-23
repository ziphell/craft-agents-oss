/**
 * Where a recording's file goes, and what it is called.
 *
 * Two recorders write into a conversation's `records/`: a browser tab's (JPEG frames through a
 * hidden window, `tab-recorder.ts`) and a phone's (H.264 straight from scrcpy,
 * `android-recorder.ts`). The naming is a convention both share — one directory of recordings
 * should sort the same way whoever made them.
 */

import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * `records/20260918-143012.mp4` — named by the moment it started, which is what a person
 * looking at a directory of recordings can actually use to find one. A name already taken
 * gets a suffix rather than being overwritten: two recordings of the same demo are two
 * recordings.
 *
 * Picking the name **is** claiming it: the file is created here with `wx`, so two recordings
 * in the same second cannot choose the same one and no earlier recording is ever truncated.
 * (Asking "is it there?" and creating it afterwards leaves exactly that gap.)
 */
export function nextRecordingPath(dir: string, at: Date, extension: string): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  const stem =
    `${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}` +
    `-${pad(at.getHours())}${pad(at.getMinutes())}${pad(at.getSeconds())}`

  for (let suffix = 1; ; suffix += 1) {
    const name = suffix === 1 ? `${stem}.${extension}` : `${stem}-${suffix}.${extension}`
    const candidate = join(dir, name)
    try {
      writeFileSync(candidate, '', { flag: 'wx' })
      return candidate
    } catch {
      // Taken — try the next suffix. (`existsSync` is not the check: what it would ask
      // about is a file this very loop just made.)
    }
  }
}
