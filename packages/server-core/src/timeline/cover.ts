/**
 * Timeline covers.
 *
 * A cut's cover is either the image its document names (`EditDocument.cover`, usually `cover.jpg`
 * in the bundle — placed by an upload or a captured frame) or, when none is named, the first frame
 * of the cut. The first-frame cover is derived data, so it is cached under `<bundle>/frames/cover.jpg`
 * and regenerated when the source file changes.
 *
 * Rendering uses the same `timelineSnapshot()` seam as `timeline_tool poster`: the desktop app
 * installs its hidden-window painter, a headless hub its render host, and a host with neither
 * refuses in words.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { copyFile, mkdir, readFile, stat, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join, resolve } from 'node:path'
import {
  clipsOf,
  durationOf,
  firstPictureTime,
  itemsOf,
  type EditDocument,
} from '@craft-agent/shared/timeline/document'
import { compileTimelineSource } from '@craft-agent/shared/timeline/source'
import { timelineSnapshot } from '@craft-agent/shared/timeline/snapshot'
import { builtinMotionManifests, builtinMotionSource } from '@craft-agent/shared/timeline/builtin-motion'
import {
  parseMotionComponentManifest,
  type MotionComponentSource,
} from '@craft-agent/shared/timeline/motion-component'

const COVER_EXT = /^\.(jpe?g|png|webp|bmp|gif)$/i
const COVER_FILE = /^cover\.(jpe?g|png|webp|bmp|gif)$/i
const MAX_COVER_BYTES = 30 * 1024 * 1024
const COVER_MAX_EDGE = 1280

type LoadResult =
  | { ok: true; doc: EditDocument; bundleDir: string; sourceText: string }
  | { ok: false; message: string }

const nameOfSource = (sourceHtml: string, bundleDir: string): string =>
  /<title>([^<]*)<\/title>/i.exec(sourceHtml)?.[1]?.trim() || basename(bundleDir)

function readMotionManifests(bundleDir: string): ReturnType<typeof builtinMotionManifests> {
  const manifests = builtinMotionManifests()
  const dir = join(bundleDir, 'templates')
  if (!existsSync(dir)) return manifests
  try {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      try {
        const parsed = parseMotionComponentManifest(
          JSON.parse(readFileSync(join(dir, entry.name, 'component.json'), 'utf8')),
        )
        if (parsed.manifest) manifests[entry.name] = parsed.manifest
      } catch {
        /* a bad manifest is reported by `check`; the cover still draws without it */
      }
    }
  } catch {
    /* unreadable templates/ — same */
  }
  return manifests
}

function readMotionSources(bundleDir: string): Record<string, MotionComponentSource> {
  const sources: Record<string, MotionComponentSource> = {}
  const manifests = readMotionManifests(bundleDir)
  const sep = bundleDir.includes('\\') ? '\\' : '/'
  const root = bundleDir.replace(/[\\/]+$/, '')
  const assetBaseOf = (folder: string): string =>
    `craft-local://media/?path=${encodeURIComponent(`${folder.replace(/[\\/]+$/, '')}${sep}`)}`
  let threeCode: string | undefined
  try {
    const threePath = join(bundleDir, 'timeline-three.js')
    if (existsSync(threePath)) threeCode = readFileSync(threePath, 'utf8')
  } catch {
    threeCode = undefined
  }
  for (const [id, manifest] of Object.entries(manifests)) {
    const builtin = builtinMotionSource(id)
    if (builtin) {
      sources[id] = {
        ...builtin,
        assetBase: assetBaseOf(root),
        ...(manifest.three === true && threeCode ? { threeCode } : {}),
      }
      continue
    }
    try {
      const code = readFileSync(join(bundleDir, 'templates', id, 'component.js'), 'utf8')
      sources[id] = {
        manifest,
        code,
        assetBase: assetBaseOf(join(root, 'templates', id)),
        ...(manifest.three === true && threeCode ? { threeCode } : {}),
      }
    } catch {
      /* missing entry: the frame omits the component */
    }
  }
  return sources
}

export async function loadTimelineForCover(sourcePath: string): Promise<LoadResult> {
  try {
    const sourceText = await readFile(sourcePath, 'utf-8')
    const bundleDir = dirname(sourcePath)
    const compiled = compileTimelineSource(sourceText, {
      name: nameOfSource(sourceText, bundleDir),
      resolveSrc: (src) => (isAbsolute(src) ? src : resolve(bundleDir, src)),
      motionComponents: readMotionManifests(bundleDir),
    })
    if (!compiled.ok || !compiled.doc) {
      const first = compiled.issues.find((issue) => issue.severity === 'error') ?? compiled.issues[0]
      return { ok: false, message: first?.message ?? 'The timeline source does not compile.' }
    }
    return { ok: true, doc: compiled.doc, bundleDir, sourceText }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  }
}

const bundleDirOfSource = (sourcePath: string): string => dirname(sourcePath)

/**
 * One snapshot render at a time. A grid may ask for several first-frame covers at once; each
 * snapshot opens its own hidden painter window, so they queue behind one another instead of
 * competing for the same machine.
 */
let renderQueue: Promise<unknown> = Promise.resolve()
const serialized = <T>(task: () => Promise<T>): Promise<T> => {
  const run = renderQueue.then(task, task)
  renderQueue = run.catch(() => undefined)
  return run
}

const resolveDocPath = (bundleDir: string, value: string): string =>
  isAbsolute(value) ? value : resolve(bundleDir, value)

const renderFrame = async (
  sourcePath: string,
  doc: EditDocument,
  bundleDir: string,
  at: number,
  outPath: string,
): Promise<{ ok: true; path: string } | { ok: false; message: string }> => {
  const render = timelineSnapshot()
  if (!render) return { ok: false, message: 'No frame renderer is available on this host.' }
  await mkdir(dirname(outPath), { recursive: true })
  const result = await serialized(() =>
    render({
      document: doc,
      at: Math.max(0, at),
      outPath,
      maxEdge: COVER_MAX_EDGE,
      pathOf: (src) => resolveDocPath(bundleDir, src),
      motionComponents: readMotionSources(bundleDir),
    }),
  )
  if (!result.ok) return { ok: false, message: result.message ?? 'Could not draw that frame.' }
  return { ok: true, path: outPath }
}

/** The first frame of the cut, rendered to and cached at `<bundle>/frames/cover.jpg`. */
export async function ensureAutoCover(
  sourcePath: string,
  options: { refresh?: boolean } = {},
): Promise<{ ok: true; path: string } | { ok: false; message: string; empty?: boolean }> {
  const loaded = await loadTimelineForCover(sourcePath)
  if (!loaded.ok) return loaded
  const { doc, bundleDir } = loaded
  const outPath = join(bundleDir, 'frames', 'cover.jpg')
  if (clipsOf(doc).length === 0 && itemsOf(doc).length === 0) {
    // Deleting every clip removes the default cover too: clear the cached first frame so the card
    // returns to its no-cover state instead of resurrecting an old picture.
    await unlink(outPath).catch(() => undefined)
    return { ok: false, empty: true, message: 'This timeline is empty.' }
  }
  if (!options.refresh) {
    try {
      const [sourceInfo, coverInfo] = await Promise.all([stat(sourcePath), stat(outPath)])
      if (coverInfo.size > 0 && coverInfo.mtimeMs >= sourceInfo.mtimeMs) {
        return { ok: true, path: outPath }
      }
    } catch {
      /* no cache yet */
    }
  }
  const total = durationOf(doc)
  const moment = Math.min(Math.max(0, firstPictureTime(doc)), Math.max(0, total - 0.001))
  return renderFrame(sourcePath, doc, bundleDir, moment, outPath)
}

/** The cover in force: the document's own image when it exists, else the first-frame rendering. */
export async function effectiveCover(
  sourcePath: string,
  refresh = false,
): Promise<{ ok: true; path: string; custom: boolean } | { ok: false; message: string }> {
  const loaded = await loadTimelineForCover(sourcePath)
  if (!loaded.ok) return loaded
  if (loaded.doc.cover) {
    const coverPath = resolveDocPath(loaded.bundleDir, loaded.doc.cover)
    if (existsSync(coverPath)) return { ok: true, path: coverPath, custom: true }
  }
  const auto = await ensureAutoCover(sourcePath, { refresh })
  if (!auto.ok) return { ok: false, message: auto.message }
  return { ok: true, path: auto.path, custom: false }
}

export async function coverPoster(
  sourcePath: string,
  refresh = false,
): Promise<{ dataUrl: string } | null> {
  try {
    const cover = await effectiveCover(sourcePath, refresh)
    if (!cover.ok) return null
    const bytes = await readFile(cover.path)
    const ext = extname(cover.path).slice(1).toLowerCase()
    const mime =
      ext === 'png'
        ? 'image/png'
        : ext === 'webp'
          ? 'image/webp'
          : ext === 'gif'
            ? 'image/gif'
            : ext === 'bmp'
              ? 'image/bmp'
              : 'image/jpeg'
    return { dataUrl: `data:${mime};base64,${bytes.toString('base64')}` }
  } catch {
    return null
  }
}

async function removeCoverFiles(bundleDir: string, keep?: string): Promise<void> {
  try {
    for (const entry of readdirSync(bundleDir, { withFileTypes: true })) {
      if (!entry.isFile() || !COVER_FILE.test(entry.name)) continue
      if (keep && entry.name === keep) continue
      await unlink(join(bundleDir, entry.name)).catch(() => undefined)
    }
  } catch {
    /* nothing to clean */
  }
}

/** Capture the moment at `at` (timeline seconds) as `cover.jpg` inside the bundle. */
export async function captureCoverFrame(
  sourcePath: string,
  at: number,
): Promise<{ ok: boolean; cover?: string; message?: string }> {
  const loaded = await loadTimelineForCover(sourcePath)
  if (!loaded.ok) return loaded
  const { doc, bundleDir } = loaded
  if (clipsOf(doc).length === 0 && itemsOf(doc).length === 0) {
    return { ok: false, message: 'This timeline is empty.' }
  }
  const total = durationOf(doc)
  const moment = Math.min(Math.max(0, Number.isFinite(at) ? at : 0), Math.max(0, total - 0.001))
  const outPath = join(bundleDir, 'cover.jpg')
  const rendered = await renderFrame(sourcePath, doc, bundleDir, moment, outPath)
  if (!rendered.ok) return { ok: false, message: rendered.message }
  await removeCoverFiles(bundleDir, 'cover.jpg')
  return { ok: true, cover: 'cover.jpg' }
}

/** Copy a chosen image into the bundle as `cover.<ext>` (keeping only this one cover file). */
export async function importCoverFile(
  sourcePath: string,
  sourceImage: string,
): Promise<{ ok: boolean; cover?: string; message?: string }> {
  const ext = extname(sourceImage).toLowerCase()
  if (!COVER_EXT.test(ext)) {
    return { ok: false, message: 'The cover must be an image file (jpg, png, webp, bmp or gif).' }
  }
  try {
    const info = await stat(sourceImage)
    if (!info.isFile()) return { ok: false, message: 'The chosen path is not a file.' }
    if (info.size > MAX_COVER_BYTES) return { ok: false, message: 'That image is larger than 30 MB.' }
    const bundleDir = bundleDirOfSource(sourcePath)
    const coverName = `cover${ext === '.jpeg' ? '.jpg' : ext}`
    await copyFile(sourceImage, join(bundleDir, coverName))
    await removeCoverFiles(bundleDir, coverName)
    return { ok: true, cover: coverName }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  }
}

export async function clearCoverFiles(sourcePath: string): Promise<{ ok: boolean; message?: string }> {
  try {
    await removeCoverFiles(bundleDirOfSource(sourcePath))
    return { ok: true }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  }
}

export async function writeEffectiveCover(
  sourcePath: string,
  outPath: string,
): Promise<{ ok: boolean; path?: string; message?: string }> {
  const cover = await effectiveCover(sourcePath)
  if (!cover.ok) return { ok: false, message: cover.message }
  try {
    await mkdir(dirname(outPath), { recursive: true })
    await writeFile(outPath, await readFile(cover.path))
    return { ok: true, path: outPath }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  }
}

export function coverDefaultName(sourcePath: string): { base: string; ext: string; bundleDir: string } {
  const bundleDir = bundleDirOfSource(sourcePath)
  let base = basename(bundleDir)
  try {
    const text = readFileSync(sourcePath, 'utf8')
    const title = /<title>([^<]*)<\/title>/i.exec(text)?.[1]?.trim()
    if (title) base = title
  } catch {
    /* fall back to folder name */
  }
  const safe = base.replace(/[\\/:*?"<>|]/g, '_').trim() || 'timeline'
  return { base: safe, ext: 'jpg', bundleDir }
}
