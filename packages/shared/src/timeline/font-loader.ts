/**
 * Project fonts for timeline text: load them into the browser and prove they can draw the text.
 *
 * Timeline styles name **project font ids** (`noto-sans-sc`, …). Before a renderer draws a text
 * overlay, this module:
 *
 * 1. rejects any value that is not a project font id (system families, CSS stacks, generic names);
 * 2. reads `<fontDirectory>/<id>.ttf` (or `.otf`) through the caller's reader;
 * 3. parses the font's `cmap` and rejects the render if a visible character has no glyph.
 *
 * A missing font or a missing glyph is an error — never a silent fallback to a system font, which
 * on Chinese systems is often a proprietary family. Loaded fonts are registered under a unique
 * FontFace alias (`CraftTimelineFont-<id>`) so a locally installed font of the same name can never
 * be picked instead; `loadedFontFamilyCss` refuses ids that were not loaded.
 */

import {
  DEFAULT_FONT_ID,
  projectFontAlias,
  projectFontError,
  projectFontIdOf,
  quoteFontFamily,
  resolveProjectFontId,
} from './fonts.ts'
import {
  describeMissingGlyphs,
  missingTextCodePoints,
  readFontCoverage,
  type FontCoverage,
} from './font-coverage.ts'
import { isTextOverlay, type EditOverlay } from './overlay.ts'

export interface TimelineFontReader {
  /** Absolute directory (or base URL) holding the project font files. */
  fontDirectory: string
  /** Read a file by absolute path/URL (media URL in the panel, the bridge in an export page). */
  readFile: (absolutePath: string) => Promise<Uint8Array>
}

interface LoadedFont {
  coverage: FontCoverage
  path: string
  /** Owned copy of the font file, so it can be handed to a motion worker as an ArrayBuffer. */
  bytes: Uint8Array<ArrayBuffer>
}

const FONT_EXTENSIONS = ['.ttf', '.otf'] as const

/** Fonts already loaded into this document, keyed by project font id. */
const loaded = new Map<string, LoadedFont>()
/** In-flight loads, so two overlays naming one font share a single read/parse. */
const pending = new Map<string, Promise<LoadedFont>>()

const joinPath = (directory: string, file: string): string =>
  `${directory.replace(/[\\/]+$/, '')}/${file}`

async function loadProjectFont(id: string, reader: TimelineFontReader): Promise<LoadedFont> {
  const known = loaded.get(id)
  if (known) return known
  const inFlight = pending.get(id)
  if (inFlight) return inFlight
  const task = (async (): Promise<LoadedFont> => {
    const directory = reader.fontDirectory?.trim()
    if (!directory) {
      throw new Error(
        `Project font "${id}" needs a font directory (expected <workspace>/timelines/fonts).`,
      )
    }
    let bytes: Uint8Array | null = null
    let path = ''
    for (const extension of FONT_EXTENSIONS) {
      const candidate = joinPath(directory, `${id}${extension}`)
      try {
        const found = await reader.readFile(candidate)
        if (found.byteLength > 0) {
          bytes = found
          path = candidate
          break
        }
      } catch {
        /* try the next extension */
      }
    }
    if (!bytes) {
      throw new Error(
        `Project font "${id}" is missing: put ${id}.ttf (or ${id}.otf) in ${directory}. ` +
          'Text is not rendered with a fallback font.',
      )
    }
    let coverage: FontCoverage
    try {
      coverage = readFontCoverage(bytes)
    } catch (error) {
      throw new Error(
        `Project font "${id}" at ${path} could not be read: ${
          error instanceof Error ? error.message : String(error)
        }`,
      )
    }
    try {
      if (typeof document !== 'undefined' && typeof FontFace === 'function') {
        const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
        const face = new FontFace(projectFontAlias(id), buffer as ArrayBuffer)
        await face.load()
        ;(document.fonts as unknown as { add(face: FontFace): void }).add(face)
      }
    } catch (error) {
      throw new Error(
        `Project font "${id}" at ${path} could not be loaded in this browser: ${
          error instanceof Error ? error.message : String(error)
        }`,
      )
    }
    const owned = new Uint8Array(bytes.byteLength)
    owned.set(bytes)
    const entry: LoadedFont = { coverage, path, bytes: owned }
    loaded.set(id, entry)
    return entry
  })()
  pending.set(id, task)
  try {
    return await task
  } finally {
    pending.delete(id)
  }
}

/** Visible text per project font id a set of overlays needs. Throws on non-project font ids. */
export function collectTimelineFontNeeds(overlays: readonly EditOverlay[]): Map<string, string[]> {
  const needs = new Map<string, string[]>()
  for (const overlay of overlays) {
    if (!isTextOverlay(overlay)) continue
    const raw = overlay.style?.fontFamily
    let id = DEFAULT_FONT_ID
    if (raw && raw.trim()) {
      const resolved = projectFontIdOf(raw)
      if (!resolved) throw new Error(projectFontError(raw))
      id = resolved
    }
    const text = overlay.text ?? ''
    if (!text.trim()) continue
    const list = needs.get(id) ?? []
    list.push(text)
    needs.set(id, list)
  }
  return needs
}

/**
 * Load every project font the overlays name and check it covers all their visible text.
 *
 * Resolves when the renderer may draw; rejects with an actionable message otherwise.
 */
export async function ensureTimelineFonts(
  overlays: readonly EditOverlay[],
  reader: TimelineFontReader,
): Promise<void> {
  const needs = collectTimelineFontNeeds(overlays)
  for (const [id, texts] of needs) {
    const font = await loadProjectFont(id, reader)
    const missing: string[] = []
    for (const text of texts) {
      for (const char of missingTextCodePoints(font.coverage, text)) {
        if (!missing.includes(char)) missing.push(char)
      }
    }
    if (missing.length > 0) {
      throw new Error(
        `Project font "${id}" has no glyph for ${describeMissingGlyphs(missing)}. ` +
          'Change the text or the font — the render is refused rather than falling back to a system font.',
      )
    }
  }
}

/** Raw bytes + glyph coverage of a project font, for hosts that draw in their own worker. */
export interface ProjectFontResource {
  id: string
  path: string
  bytes: Uint8Array<ArrayBuffer>
  coverage: FontCoverage
}

/** Load (or reuse) one project font resource without requiring a DOM FontFace. */
export async function loadProjectFontResource(
  idOrValue: string | undefined | null,
  reader: TimelineFontReader,
): Promise<ProjectFontResource> {
  const id = resolveProjectFontId(idOrValue)
  const font = await loadProjectFont(id, reader)
  return { id, path: font.path, bytes: font.bytes, coverage: font.coverage }
}

/**
 * CSS family for a text overlay — only for project fonts loaded by `ensureTimelineFonts`.
 *
 * Throws when the font was not loaded, so a renderer cannot accidentally ask the browser for a
 * system font with the catalog family name.
 */
export function loadedFontFamilyCss(value?: string | null): string {
  const id = resolveProjectFontId(value)
  if (!loaded.has(id)) {
    throw new Error(
      `Project font "${id}" is not loaded; call ensureTimelineFonts before drawing — ` +
        'system font fallback is disabled.',
    )
  }
  return quoteFontFamily(projectFontAlias(id))
}
