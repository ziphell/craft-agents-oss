/**
 * Putting one edited sheet back into a workbook.
 *
 * The editor (`simple-mind-map`) holds one map at a time and its xmind writer exports one sheet.
 * A multi-canvas workbook therefore cannot be written back from the editor's export alone: doing
 * so would replace the file with the one sheet that was open. This merges the exported sheet's
 * tree into the sheet it came from and keeps every other sheet, its id, its theme and the
 * workbook's resources.
 *
 * What it cannot keep is what the editor never modelled: a relationship inside the edited sheet
 * still points at an id the editor's export does not write, and a style it does not understand
 * is not in the tree it hands back. The guide says so; the other sheets are safe, which is the
 * part a person would lose without this function.
 */

import { parseXmind } from './parse.ts'
import { serializeXmind } from './write.ts'

/** Merge the one-sheet export into the workbook it came from. */
export function mergeEditedSheet(
  originalBytes: Uint8Array,
  savedBytes: Uint8Array,
  sheetTitle: string | undefined,
): Uint8Array {
  const original = parseXmind(originalBytes)
  const saved = parseXmind(savedBytes)
  const source = saved.sheets[0]
  if (!source) return savedBytes
  if (original.sheets.length <= 1) return savedBytes

  const target =
    (sheetTitle ? original.sheets.find((sheet) => sheet.title === sheetTitle) : undefined) ??
    original.sheets[0]
  if (!target) return savedBytes

  target.rootTopic = source.rootTopic
  if (source.theme && Object.keys(source.theme).length > 0) target.theme = source.theme

  // Images the editor added live in the export; a resource the original already has is the same
  // image and is left alone.
  for (const [name, data] of saved.resources) {
    if (!original.resources.has(name)) original.resources.set(name, data)
  }

  return serializeXmind(original)
}
