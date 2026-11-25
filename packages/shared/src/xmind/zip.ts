/**
 * The zip half of a `.xmind` file.
 *
 * A `.xmind` is a plain zip, so the only rule here is: **read every entry, write every entry
 * back**. Images and the thumbnail live beside the JSON and are not ours to drop; a save that
 * writes only `content.json` produces a file whose pictures are gone. `fflate` works in the
 * main process, the hub and a renderer, which is why it is used rather than a Node-only reader.
 */

import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'

export type ZipEntries = Record<string, Uint8Array>

/** Every file in the archive, by its path inside it. */
export function readZip(bytes: Uint8Array): ZipEntries {
  return unzipSync(bytes)
}

/** Build an archive from entries. Order is preserved, which matters for `manifest.json`. */
export function writeZip(entries: ZipEntries): Uint8Array {
  return zipSync(entries, { level: 6 })
}

/** A text entry, or null when the archive has no such file. */
export function readText(entries: ZipEntries, name: string): string | null {
  const data = entries[name]
  return data ? strFromU8(data) : null
}

/** A JSON entry, or null when it is absent. A malformed one throws — a document that cannot be
 * read is not the same as one without that file. */
export function readJson<T>(entries: ZipEntries, name: string): T | null {
  const text = readText(entries, name)
  if (text === null) return null
  return JSON.parse(text) as T
}

/** Put a JSON value into the archive, replacing whatever was there. */
export function writeJson(entries: ZipEntries, name: string, value: unknown): void {
  entries[name] = strToU8(JSON.stringify(value))
}

/** Put text into the archive. */
export function writeText(entries: ZipEntries, name: string, value: string): void {
  entries[name] = strToU8(value)
}

/** The entries that are not one of the three JSON files — resources, thumbnails, attachments. */
export function resourceEntries(entries: ZipEntries): Array<[string, Uint8Array]> {
  const reserved = new Set(['content.json', 'metadata.json', 'manifest.json'])
  return Object.entries(entries).filter(([name]) => !reserved.has(name))
}
