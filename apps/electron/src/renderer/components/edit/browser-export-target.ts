/**
 * Where a Web UI browser export goes on the person's disk.
 *
 * Kept apart from `browser-export.ts` so the panel can import it without pulling MediaBunny into
 * the editor bundle: `showSaveFilePicker` has to be called synchronously from the click, before
 * any dynamic import or other await spends the browser's user activation.
 *
 * File System Access (`showSaveFilePicker` → `FileSystemWritableFileStream`) writes chunks at their
 * absolute offsets and keeps a large export out of memory. Browsers without it get a plain
 * download instead (`handle: null`).
 */

import type { ExportJob } from './export-core'

export type ExportContainer = ExportJob['container']

/** The sliver of the File System Access API this door touches. */
export interface WritableFileLike {
  write(chunk: { type: 'write'; position: number; data: Uint8Array }): Promise<void>
  close(): Promise<void>
  abort(): Promise<void>
}

export interface FileHandleLike {
  name?: string
  createWritable(): Promise<WritableFileLike>
}

type SaveFilePicker = (options: {
  suggestedName?: string
  types?: Array<{ description?: string; accept: Record<string, string[]> }>
}) => Promise<FileHandleLike>

export interface BrowserExportTarget {
  fileName: string
  /** Absent when this browser has no save picker and the file goes out as a download. */
  handle: FileHandleLike | null
  container: ExportContainer
}

export const EXPORT_MIME: Record<ExportContainer, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  gif: 'image/gif',
  webp: 'image/webp',
}

const EXPORT_EXTENSION: Record<ExportContainer, string> = {
  mp4: '.mp4',
  webm: '.webm',
  mp3: '.mp3',
  gif: '.gif',
  webp: '.webp',
}

/**
 * Ask where the film goes — or, without a save picker, decide to download it.
 *
 * Must be called while the click's user activation is still live: call it before any other await.
 * `null` means the person closed the picker.
 */
export async function chooseBrowserExportTarget(
  suggestedName: string,
  container: ExportContainer,
): Promise<BrowserExportTarget | null> {
  const extension = EXPORT_EXTENSION[container]
  const fileName = suggestedName.toLowerCase().endsWith(extension)
    ? suggestedName
    : `${suggestedName}${extension}`
  const api = window as unknown as { showSaveFilePicker?: SaveFilePicker }
  if (typeof api.showSaveFilePicker !== 'function') {
    return { fileName, handle: null, container }
  }
  try {
    const handle = await api.showSaveFilePicker({
      suggestedName: fileName,
      types: [
        {
          description: container.toUpperCase(),
          accept: { [EXPORT_MIME[container]]: [extension] },
        },
      ],
    })
    return { fileName: handle.name || fileName, handle, container }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null
    throw error
  }
}
