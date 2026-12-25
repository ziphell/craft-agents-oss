/**
 * The export page's half of the wire.
 *
 * One job in, chunks and progress out. The page is ours, hidden, and loads no remote content, so
 * this bridge is the whole of what it can reach.
 */
import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('editExport', {
  sendChunk: (bytes: Uint8Array, position: number): void => {
    ipcRenderer.send('edit-export:chunk', { data: bytes, position })
  },
  progress: (ratio: number): void => {
    ipcRenderer.send('edit-export:progress', ratio)
  },
  finish: (message: string | null): void => {
    ipcRenderer.send('edit-export:done', message)
  },
  /** What the sound came out as, when the job asked for a loudness target. */
  loudness: (loudness: unknown): void => {
    ipcRenderer.send('edit-export:loudness', loudness)
  },
  /** The job, structured-cloned instead of being embedded in a script string. */
  job: (): Promise<unknown> => ipcRenderer.invoke('edit-export:job'),
  /** Read a source file as bytes. A `file://` page cannot fetch its own neighbours. */
  readFile: (path: string): Promise<Uint8Array> => ipcRenderer.invoke('edit-export:read', path),
  /** Size of a source file, for ranged reading without loading it whole. */
  fileSize: (path: string): Promise<number> => ipcRenderer.invoke('edit-export:size', path),
  /** Bytes `[start, end)` of a source file. */
  readFileRange: (path: string, start: number, end: number): Promise<Uint8Array> =>
    ipcRenderer.invoke('edit-export:read-range', path, start, end),
})
