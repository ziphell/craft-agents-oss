/**
 * Commercial-safe fonts for timeline text: load them into the browser and prove they can draw the text.
 *
 * Timeline styles name a **commercial-safe catalog id** (`noto-sans-sc`, …). Before a renderer
 * draws a text overlay, this module:
 *
 * 1. rejects any value that is not a catalog id (restricted system families, CSS stacks, generic names);
 * 2. reads `<fontDirectory>/<id>.ttf` (or `.otf`) through the caller's reader — or, when that file
 *    is absent, resolves the same catalog font from this machine's installed fonts (思源黑体 /
 *    Noto Sans SC …), so the project does not have to copy a font the system already has;
 * 3. parses the font file's `cmap` and rejects the render if a visible character has no glyph
 *    (an installed system copy has no file to parse; the browser shapes it directly).
 *
 * A missing font (no file and not installed) or a missing glyph in a project file is an error —
 * restricted families such as Microsoft YaHei / PingFang are refused before this module runs.
 * Project files are registered under a unique FontFace alias (`CraftTimelineFont-<id>`) so a
 * locally installed font of the same name can never stand in for the file; `loadedFontFamilyCss`
 * refuses ids that were not loaded.
 */

import {
  DEFAULT_FONT_ID,
  projectFontAlias,
  projectFontError,
  projectFontIdOf,
  quoteFontFamily,
  resolveProjectFontId,
  safeFontOf,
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
  coverage?: FontCoverage
  path: string
  /** Owned copy of the font file, so it can be handed to a motion worker as an ArrayBuffer. */
  bytes?: Uint8Array<ArrayBuffer>
  /** CSS family of the installed system copy, when no project font file was needed. */
  systemFamily?: string
}

const FONT_EXTENSIONS = ['.ttf', '.otf'] as const

/** Fonts already loaded into this document, keyed by project font id. */
const loaded = new Map<string, LoadedFont>()
/** In-flight loads, so two overlays naming one font share a single read/parse. */
const pending = new Map<string, Promise<LoadedFont>>()

const joinPath = (directory: string, file: string): string =>
  `${directory.replace(/[\\/]+$/, '')}/${file}`

/** Candidate CSS families a catalog font may be installed under: family, aliases, then label. */
function catalogFamilyNames(id: string): string[] {
  const font = safeFontOf(id)
  if (!font) return []
  return [...new Set([font.family, ...font.aliases, font.label])]
}

/**
 * A commercial-safe catalog font installed on this machine, when the browser can resolve it.
 *
 * The project file under `<fontDirectory>` is preferred; this is the second source so a cut can
 * name 思源黑体 / Noto Sans SC without copying the file into `timelines/fonts/`. Canvas text
 * silently falls back for a missing family, so availability is measured against generic families
 * and only a width difference counts as installed. Restricted families never reach this function —
 * `collectTimelineFontNeeds` refuses anything that is not a catalog id first.
 */
function systemFamilyOf(id: string): string | undefined {
  if (typeof document === 'undefined') return undefined
  const context = document.createElement('canvas').getContext('2d')
  if (!context) return undefined
  const sample = 'mmmmmmmmmmlliWw汉字测试0123456789'
  const generics = ['monospace', 'serif', 'sans-serif']
  const baseWidths = generics.map((generic) => {
    context.font = `72px ${generic}`
    return context.measureText(sample).width
  })
  for (const family of catalogFamilyNames(id)) {
    const installed = generics.some((generic, index) => {
      context.font = `72px ${quoteFontFamily(family)}, ${generic}`
      return Math.abs(context.measureText(sample).width - baseWidths[index]!) > 0.01
    })
    if (installed) return family
  }
  return undefined
}

async function loadProjectFont(id: string, reader: TimelineFontReader): Promise<LoadedFont> {
  const known = loaded.get(id)
  if (known) return known
  const inFlight = pending.get(id)
  if (inFlight) return inFlight
  const task = (async (): Promise<LoadedFont> => {
    const directory = reader.fontDirectory?.trim() ?? ''
    let bytes: Uint8Array | null = null
    let path = ''
    if (directory) {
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
    }
    if (!bytes) {
      // No project file (or no directory given): an installed copy of the same commercial-safe
      // font is next best, and still better than refusing a renderer that simply received no path.
      const systemFamily = systemFamilyOf(id)
      if (!systemFamily) {
        const font = safeFontOf(id)
        const where = directory
          ? `put ${id}.ttf (or ${id}.otf) in ${directory}`
          : 'no font directory was given (expected <workspace>/timelines/fonts)'
        throw new Error(
          `Project font "${id}" is missing: ${where}` +
            (font ? `, or install "${font.family}" (${font.label}) on this machine. ` : '. ') +
            'Text is not rendered with a fallback font.',
        )
      }
      const entry: LoadedFont = { path: systemFamily, systemFamily }
      loaded.set(id, entry)
      return entry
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
    // A system-installed copy has no bytes to read a cmap from; the browser shapes it directly.
    if (!font.coverage) continue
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
  /** Absent when the font resolved from a system-installed copy instead of a project file. */
  bytes?: Uint8Array<ArrayBuffer>
  coverage?: FontCoverage
  /** CSS family of the installed system copy, when no project font file was used. */
  systemFamily?: string
}

/** Load (or reuse) one project font resource without requiring a DOM FontFace. */
export async function loadProjectFontResource(
  idOrValue: string | undefined | null,
  reader: TimelineFontReader,
): Promise<ProjectFontResource> {
  const id = resolveProjectFontId(idOrValue)
  const font = await loadProjectFont(id, reader)
  return {
    id,
    path: font.path,
    ...(font.bytes ? { bytes: font.bytes } : {}),
    ...(font.coverage ? { coverage: font.coverage } : {}),
    ...(font.systemFamily ? { systemFamily: font.systemFamily } : {}),
  }
}

/**
 * CSS family for a text overlay — only for project fonts loaded by `ensureTimelineFonts`.
 *
 * Throws when the font was not loaded, so a renderer cannot accidentally ask the browser for a
 * system font with the catalog family name. A font that resolved from an installed system copy
 * names that family; a project font file uses the unique FontFace alias registered for it.
 */
export function loadedFontFamilyCss(value?: string | null): string {
  const id = resolveProjectFontId(value)
  const font = loaded.get(id)
  if (!font) {
    throw new Error(
      `Project font "${id}" is not loaded; call ensureTimelineFonts before drawing — ` +
        'system font fallback is disabled.',
    )
  }
  return quoteFontFamily(font.systemFamily ?? projectFontAlias(id))
}
