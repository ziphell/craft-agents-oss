/**
 * A project's asset library, on disk.
 *
 * The library is two facts joined at read time:
 *
 * - **the files** — every file under the project's `assets/`, listed recursively, hidden entries
 *   skipped. These are the materials of the work, not the app's own state, which is why
 *   `config.json` and `MEMORY.md` are not here. A legacy `.gen.json` sidecar is ignored.
 * - **the meaning** — `<assets>/.index.json`, a small index of tags and notes keyed by a path
 *   relative to the project root. It sits beside the files it describes, and being a dotfile it is
 *   neither listed as an asset nor shown to a person browsing the folder.
 *
 * Nothing in the index is allowed to assert that a file exists: a deleted file is simply not
 * listed, and an unannotated file is simply untagged. That is what lets a person move files in
 * Explorer without the library calling it damage.
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import {
  LIBRARY_FILE_NAME,
  emptyLibraryDoc,
  mergeRegistry,
  readLibraryFile,
  tagFacets,
  withNote,
  withTags,
  withoutEntry,
  writeLibraryFile,
  type AssetAuthor,
  type AssetFileInfo,
  type LibraryAsset,
  type LibraryDoc,
  type TagFacet,
} from '../library/index.ts'
import { atomicWriteFileSync } from '../utils/files.ts'
import { debug } from '../utils/debug.ts'
import { getProjectPath } from './storage.ts'

/** The folder whose files are the project's assets. */
const ASSET_ROOT = 'assets'

/** Sidecars an older build left beside a file. They describe an asset; they are not one. */
const SIDECAR_SUFFIXES = ['.gen.json', '.task.json']

/** Where a root's library index lives: `<asset root>/assets/.index.json`. */
export function getLibraryFilePath(rootDir: string): string {
  return join(rootDir, ASSET_ROOT, LIBRARY_FILE_NAME)
}

export function getProjectLibraryFilePath(workspaceRootPath: string, projectSlug: string): string {
  return getLibraryFilePath(getProjectPath(workspaceRootPath, projectSlug))
}

function walk(dir: string, prefix: string, into: AssetFileInfo[]): void {
  let items
  try {
    items = readdirSync(dir, { withFileTypes: true })
  } catch {
    // A folder nobody made yet, or one removed while we read it, holds no assets. It is not an
    // error: the library's first state is empty.
    return
  }

  for (const item of items) {
    if (item.name.startsWith('.')) continue
    const path = join(dir, item.name)
    const relative = `${prefix}/${item.name}`
    if (item.isDirectory()) {
      walk(path, relative, into)
      continue
    }
    if (!item.isFile()) continue
    if (SIDECAR_SUFFIXES.some((suffix) => item.name.endsWith(suffix))) continue
    try {
      const stats = statSync(path)
      into.push({ path: relative, sizeBytes: stats.size, modifiedAt: stats.mtimeMs })
    } catch (error) {
      debug('[projectLibrary] Failed to stat asset:', path, error)
    }
  }
}

/** Every file the library shows, without any tags applied. */
export function scanAssets(rootDir: string): AssetFileInfo[] {
  const files: AssetFileInfo[] = []
  walk(join(rootDir, ASSET_ROOT), ASSET_ROOT, files)
  return files
}

export function scanProjectAssets(workspaceRootPath: string, projectSlug: string): AssetFileInfo[] {
  return scanAssets(getProjectPath(workspaceRootPath, projectSlug))
}

export interface LibraryRead {
  doc: LibraryDoc
  /** A problem worth telling a person about, when the index could not be read as written. */
  warning?: string
}

export function readLibrary(rootDir: string): LibraryRead {
  const file = getLibraryFilePath(rootDir)
  if (!existsSync(file)) return { doc: emptyLibraryDoc() }
  try {
    const result = readLibraryFile(readFileSync(file, 'utf8'))
    return result.ok ? { doc: result.doc } : { doc: result.doc, warning: result.message }
  } catch (error) {
    return {
      doc: emptyLibraryDoc(),
      warning: `The library index could not be read: ${(error as Error).message}`,
    }
  }
}

export function readProjectLibrary(
  workspaceRootPath: string,
  projectSlug: string,
): LibraryRead {
  return readLibrary(getProjectPath(workspaceRootPath, projectSlug))
}

export interface LibrarySnapshot {
  assets: LibraryAsset[]
  facets: TagFacet[]
  warning?: string
}

/** The asset registry: the files in `assets/` and the index entries people wrote. */
export function listLibrary(rootDir: string): LibrarySnapshot {
  const { doc, warning } = readLibrary(rootDir)
  const assets = mergeRegistry({ files: scanAssets(rootDir), doc })
  return { assets, facets: tagFacets(assets), warning }
}

export function listProjectLibrary(
  workspaceRootPath: string,
  projectSlug: string,
): LibrarySnapshot {
  return listLibrary(getProjectPath(workspaceRootPath, projectSlug))
}

/**
 * Read, change, write.
 *
 * The whole file is rewritten because tags are keys on a small map and a person adds one at a
 * time. A malformed index is refused rather than replaced: silently discarding what somebody
 * wrote is worse than asking them to look at it.
 *
 * Reading never creates anything; only a write does, which is what keeps a read from leaving an
 * empty `assets/` folder behind in every conversation that merely looked.
 */
function updateLibrary(rootDir: string, change: (doc: LibraryDoc) => LibraryDoc): LibraryDoc {
  const read = readLibrary(rootDir)
  if (read.warning) throw new Error(read.warning)
  const next = change(read.doc)
  const dir = join(rootDir, ASSET_ROOT)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  atomicWriteFileSync(getLibraryFilePath(rootDir), writeLibraryFile(next))
  return next
}

export function setAssetTags(
  rootDir: string,
  assetPath: string,
  tags: readonly string[],
  author: AssetAuthor = 'human',
): LibraryDoc {
  return updateLibrary(rootDir, (doc) => withTags(doc, assetPath, tags, author))
}

export function setProjectAssetTags(
  workspaceRootPath: string,
  projectSlug: string,
  assetPath: string,
  tags: readonly string[],
  author: AssetAuthor = 'human',
): LibraryDoc {
  return setAssetTags(getProjectPath(workspaceRootPath, projectSlug), assetPath, tags, author)
}

export function setAssetNote(
  rootDir: string,
  assetPath: string,
  note: string,
  author: AssetAuthor = 'human',
): LibraryDoc {
  return updateLibrary(rootDir, (doc) => withNote(doc, assetPath, note, author))
}

export function setProjectAssetNote(
  workspaceRootPath: string,
  projectSlug: string,
  assetPath: string,
  note: string,
  author: AssetAuthor = 'human',
): LibraryDoc {
  return setAssetNote(getProjectPath(workspaceRootPath, projectSlug), assetPath, note, author)
}

/** Forget an asset's tags and note. The file is never touched. */
export function forgetAsset(rootDir: string, assetPath: string): LibraryDoc {
  return updateLibrary(rootDir, (doc) => withoutEntry(doc, assetPath))
}

export function forgetProjectAsset(
  workspaceRootPath: string,
  projectSlug: string,
  assetPath: string,
): LibraryDoc {
  return forgetAsset(getProjectPath(workspaceRootPath, projectSlug), assetPath)
}

/** The old names, kept for callers that speak of a project rather than any asset folder. */
export type ProjectLibraryRead = LibraryRead
export type ProjectLibrarySnapshot = LibrarySnapshot
