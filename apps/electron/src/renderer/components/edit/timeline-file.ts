/**
 * The renderer's timeline file: the text source (`index.tlml.html`) of a timeline bundle.
 *
 * Both sides of the editor go through these two functions, so the panel edits the same source the
 * agent's `timeline_tool` does.
 */

import type { EditDocument } from '@craft-agent/shared/timeline/document'
import { compileTimelineSource, printTimelineSource } from '@craft-agent/shared/timeline/source'

export const isTimelineSourcePath = (path: string): boolean => /(^|[\\/])index\.tlml\.html$/i.test(path)

export const timelineBundleDir = (path: string): string => path.replace(/[\\/][^\\/]*$/, '')

export const timelineDirName = (path: string): string => {
  const parts = path.split(/[\\/]/)
  return parts.at(-1) ?? path
}

const separatorOf = (path: string): string => (path.includes('\\') ? '\\' : '/')

const isAbsolutePath = (path: string): boolean => /^[\\/]/.test(path) || /^[A-Za-z]:[\\/]/.test(path)

/** Resolve a source path the way the compiler does on disk: relative to the bundle folder. */
export function resolveTimelineSrc(dir: string, src: string): string {
  if (isAbsolutePath(src)) return src
  const sep = separatorOf(dir)
  const driveMatch = /^[A-Za-z]:/.exec(dir)
  const drive = driveMatch ? driveMatch[0] : dir.startsWith('/') ? '/' : ''
  const base = drive ? dir.slice(drive.length) : dir
  const out: string[] = []
  for (const part of [...base.split(/[\\/]/), ...src.split(/[\\/]/)]) {
    if (!part || part === '.') continue
    if (part === '..') {
      out.pop()
      continue
    }
    out.push(part)
  }
  return drive === '/' ? `/${out.join(sep)}` : `${drive}${out.join(sep)}`
}

/** Paths under the bundle folder are written relative to it; others are left untouched. */
export function relativeTimelineSrc(dir: string, src: string): string {
  if (!isAbsolutePath(src)) return src
  const sep = separatorOf(dir)
  const dirNorm = `${dir.replace(/[\\/]+$/, '')}${sep}`
  const srcNorm = src.replace(/[\\/]/g, sep)
  if (!srcNorm.startsWith(dirNorm)) return src
  return srcNorm.slice(dirNorm.length).split(sep).join('/')
}

function relativizeForSource(doc: EditDocument, dir: string): EditDocument {
  return {
    ...doc,
    ...(doc.cover ? { cover: relativeTimelineSrc(dir, doc.cover) } : {}),
    tracks: doc.tracks.map((track) => ({
      ...track,
      clips: track.clips.map((clip) => ({ ...clip, src: relativeTimelineSrc(dir, clip.src) })),
      items: track.items.map((item) =>
        item.kind === 'media' && item.src ? { ...item, src: relativeTimelineSrc(dir, item.src) } : item,
      ),
    })),
  }
}

function sourceNameOf(text: string, path: string): string {
  const title = /<title>([^<]*)<\/title>/i.exec(text)
  if (title && title[1]?.trim()) return title[1].trim()
  return timelineDirName(timelineBundleDir(path))
}

/** Read a timeline document from the text of its source. */
export function readTimelineFileText(text: string, path: string): EditDocument {
  const dir = timelineBundleDir(path)
  const compiled = compileTimelineSource(text, {
    name: sourceNameOf(text, path),
    resolveSrc: (src) => resolveTimelineSrc(dir, src),
  })
  if (!compiled.ok || !compiled.doc) {
    const first = compiled.issues.find((issue) => issue.severity === 'error') ?? compiled.issues[0]
    throw new Error(
      `The timeline source does not compile${first ? ` [${first.code}]${first.line ? ` line ${first.line}` : ''}: ${first.message}` : ''}`,
    )
  }
  return compiled.doc
}

/** The text to write back to the timeline's source file. */
export function writeTimelineFileText(doc: EditDocument, path: string): string {
  return printTimelineSource(relativizeForSource(doc, timelineBundleDir(path)))
}

/** The bundle's `tl.json` mirror, brought in step with a source save (revision, title, updatedAt). */
export function timelineManifestText(path: string, doc: EditDocument, existingText: string | null): string {
  const dir = timelineBundleDir(path)
  let existing: Record<string, unknown> = {}
  if (existingText) {
    try {
      const parsed: unknown = JSON.parse(existingText)
      if (parsed && typeof parsed === 'object') existing = parsed as Record<string, unknown>
    } catch {
      /* a broken mirror is rewritten from what we know */
    }
  }
  const now = Date.now()
  const manifest = {
    format: 'tl.project@1',
    id: typeof existing.id === 'string' && existing.id ? existing.id : `tl_${Math.random().toString(16).slice(2, 10)}`,
    slug: typeof existing.slug === 'string' && existing.slug ? existing.slug : timelineDirName(dir),
    title: doc.name,
    createdAt: typeof existing.createdAt === 'number' ? existing.createdAt : now,
    updatedAt: now,
    revision: doc.revision,
  }
  return `${JSON.stringify(manifest, null, 2)}\n`
}
