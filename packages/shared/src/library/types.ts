/**
 * The asset library: which files a project has, and what people and agents say about them.
 *
 * Two facts live in two places on purpose:
 *
 * - **Which assets exist** is read from the folder, every time. Nothing in this file lists them.
 * - **What they mean** — tags, a note — is a small index beside the project's assets. An entry
 *   never asserts that its file exists.
 *
 * That split is what makes the library safe to hand to a second writer. A person can drop a file
 * in, rename one, or delete one with Explorer open; the next read shows the new file untagged and
 * simply forgets the missing one instead of reporting damage. Only the meaning is stored, and only
 * meaning can go stale.
 */

export type AssetKind = 'text' | 'image' | 'video' | 'audio' | 'other'

/**
 * What the asset is right now.
 *
 * The library lists the files it can see, so an asset here is `ready`; `missing` is kept for a
 * caller that merges records the folder does not have. Generation tasks and notes are not this
 * library's business: the agent owns them, and a generated file is an ordinary file here.
 */
export type AssetStatus = 'ready' | 'missing'

/** Who touched an entry last. The library is written by people and by agents, so this is shown. */
export type AssetAuthor = 'human' | 'agent'

export interface LibraryEntry {
  /** Free-form. A `dimension:value` tag (`角色:小美`) is how a facet is expressed. */
  tags: string[]
  note?: string
  by?: AssetAuthor
  at?: number
}

export interface LibraryDoc {
  schemaVersion: 1
  /**
   * Keyed by a project-relative path with `/` (`assets/photo.png`).
   *
   * A path is the one spelling for a file, wherever it is pointed at from.
   */
  entries: Record<string, LibraryEntry>
}

/** What the folder says about a file. Read from disk; never persisted in the index. */
export interface AssetFileInfo {
  /** Project-relative path with `/`. */
  path: string
  sizeBytes: number
  modifiedAt: number
}

/**
 * An asset record: a path, what it is now, and what people said about it.
 *
 * `sizeBytes` and `modifiedAt` are 0 when the file is not present; `status` is the honest answer
 * to "is there a file?" — the record does not disappear just because the file did.
 */
export interface LibraryAsset extends AssetFileInfo {
  name: string
  kind: AssetKind
  status: AssetStatus
  tags: string[]
  note: string
}

export interface TagFacet {
  /** The part before the first `:`. Empty for a plain tag. */
  dimension: string
  values: string[]
}

/**
 * The library index, beside the files it describes: `<asset root>/assets/.index.json`.
 *
 * A dotfile inside `assets/` for two reasons — `scanAssets` skips dot entries, so the index is
 * never listed as an asset, and a person browsing the folder does not see it. The filesystem's
 * own atomic-write temp names are dot-prefixed too, so a write never flashes as an asset.
 */
export const LIBRARY_FILE_NAME = '.index.json'
export const LIBRARY_SCHEMA_VERSION = 1

export const emptyLibraryDoc = (): LibraryDoc => ({
  schemaVersion: LIBRARY_SCHEMA_VERSION,
  entries: {},
})
