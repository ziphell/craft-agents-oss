/**
 * Reading a timeline bundle from disk: the source compiles to a document, and the bundle's
 * `templates/` and `timeline-three.js` become the motion sources a renderer needs.
 *
 * Shared by `timeline_tool` (which owns the command surface) and the tools that accept a timeline
 * as an input (understand): both have to resolve a path to the same document and the same frame
 * renderer inputs.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import { compileTimelineSource, SOURCE_FILENAME } from './source.ts'
import type { EditDocument } from './document.ts'
import {
  parseMotionComponentManifest,
  type MotionComponentManifest,
  type MotionComponentSource,
} from './motion-component.ts'
import { builtinMotionManifests, builtinMotionSource } from './builtin-motion.ts'
import { sharedTimelineRuntimePath } from './runtime-files.ts'

export interface BundleMotionIssue {
  severity: 'error'
  code: string
  path: string
  message: string
  hint?: string
}

export const isTimelineBundleSourcePath = (path: string): boolean =>
  /(^|[\\/])index\.tlml\.html$/i.test(path)

/** A directory holding `index.tlml.html` becomes that source file; anything else is left as given. */
export function canonicalTimelineSourcePath(path: string): string {
  try {
    if (existsSync(path) && statSync(path).isDirectory() && existsSync(join(path, SOURCE_FILENAME))) {
      return join(path, SOURCE_FILENAME)
    }
  } catch {
    /* not a directory — leave the path as given */
  }
  return path
}

/**
 * Motion components in one bundle: `templates/<id>/component.json` (+ `component.js`).
 *
 * Issues are returned separately so `check` can report every bad manifest before compiling, while
 * readers can still compile with the valid subset (an unknown component then fails clearly).
 */
export function readBundleMotionComponents(bundleDir: string): {
  components: Record<string, MotionComponentManifest>
  issues: BundleMotionIssue[]
} {
  const dir = join(bundleDir, 'templates')
  // Built-ins are always available (`builtin/<id>`); project components live in templates/.
  const components: Record<string, MotionComponentManifest> = builtinMotionManifests()
  const issues: BundleMotionIssue[] = []
  if (!existsSync(dir)) return { components, issues }
  let entries: Array<{ name: string; directory: boolean }> = []
  try {
    entries = readdirSync(dir, { withFileTypes: true }).map((entry) => ({
      name: String(entry.name),
      directory: entry.isDirectory(),
    }))
  } catch (error) {
    issues.push({
      severity: 'error',
      code: 'motion-templates-unreadable',
      path: 'templates',
      message: `Could not read templates/: ${(error as Error).message}`,
    })
    return { components, issues }
  }
  for (const entry of entries) {
    if (!entry.directory) continue
    const id = entry.name
    const manifestPath = join(dir, id, 'component.json')
    const entryPath = join(dir, id, 'component.js')
    if (!existsSync(manifestPath)) {
      issues.push({
        severity: 'error',
        code: 'motion-manifest-missing',
        path: `templates/${id}/component.json`,
        message: `Motion component "${id}" has no component.json.`,
        hint: 'Add component.json with a contentParams array; see docs/design/timeline-animation-templates-plan.md.',
      })
      continue
    }
    if (!existsSync(entryPath)) {
      issues.push({
        severity: 'error',
        code: 'motion-entry-missing',
        path: `templates/${id}/component.js`,
        message: `Motion component "${id}" has no component.js.`,
        hint: 'Add the classic script that calls CraftMotion.define({ mount, renderFrame, dispose }).',
      })
    }
    try {
      const parsed = parseMotionComponentManifest(JSON.parse(readFileSync(manifestPath, 'utf8')))
      for (const issue of parsed.issues) {
        issues.push({
          severity: 'error',
          code: issue.code,
          path: issue.path ? `templates/${id}/component.json#${issue.path}` : `templates/${id}/component.json`,
          message: issue.message,
          ...(issue.hint ? { hint: issue.hint } : {}),
        })
      }
      if (parsed.manifest) components[id] = parsed.manifest
    } catch (error) {
      issues.push({
        severity: 'error',
        code: 'motion-manifest-invalid-json',
        path: `templates/${id}/component.json`,
        message: `component.json is not valid JSON: ${(error as Error).message}`,
      })
    }
  }
  return { components, issues }
}

/** Valid manifests plus their `component.js` text, ready for snapshot/export hosts. */
export function readBundleMotionSources(bundleDir: string): Record<string, MotionComponentSource> {
  const sources: Record<string, MotionComponentSource> = {}
  const { components } = readBundleMotionComponents(bundleDir)
  const sep = bundleDir.includes('\\') ? '\\' : '/'
  const root = bundleDir.replace(/[\\/]+$/, '')
  let threeCode: string | undefined
  try {
    const threePath = [root, 'timeline-three.js'].join(sep)
    if (existsSync(threePath)) threeCode = readFileSync(threePath, 'utf8')
    if (!threeCode) {
      const shared = sharedTimelineRuntimePath('timeline-three.js')
      if (shared) threeCode = readFileSync(shared, 'utf8')
    }
  } catch {
    threeCode = undefined
  }
  for (const [id, manifest] of Object.entries(components)) {
    const builtin = builtinMotionSource(id)
    if (builtin) {
      // Built-ins have no component folder of their own: their asset params name files in the
      // timeline bundle (`assets/photo.jpg`), so the base is the bundle root.
      sources[id] = {
        ...builtin,
        assetBase: `craft-local://media/?path=${encodeURIComponent(`${root}${sep}`)}`,
        ...(manifest.three === true && threeCode ? { threeCode } : {}),
      }
      continue
    }
    try {
      const code = readFileSync([root, 'templates', ...id.split('/'), 'component.js'].join(sep), 'utf8')
      sources[id] = {
        manifest,
        code,
        assetBase: `craft-local://media/?path=${encodeURIComponent(`${[root, 'templates', ...id.split('/')].join(sep)}${sep}`)}`,
        ...(manifest.three === true && threeCode ? { threeCode } : {}),
      }
    } catch {
      /* missing entry: check reports it; the frame simply omits the component */
    }
  }
  return sources
}

/** The timeline's name as printed in the source's `<title>` (falls back when absent). */
export function bundleSourceTitle(html: string): string | null {
  const match = /<title>([\s\S]*?)<\/title>/i.exec(html)
  const text = match?.[1]?.trim()
  if (!text) return null
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
}

/** Compile a bundle's source file to a document; throws with the first error on a bad source. */
export function readTimelineBundleDoc(sourcePath: string): EditDocument {
  const dir = dirname(sourcePath)
  const html = readFileSync(sourcePath, 'utf8')
  const compiled = compileTimelineSource(html, {
    name: bundleSourceTitle(html) ?? basename(dir),
    resolveSrc: (src) => (isAbsolute(src) ? src : resolve(dir, src)),
    motionComponents: readBundleMotionComponents(dir).components,
  })
  if (!compiled.ok || !compiled.doc) {
    const first = compiled.issues.find((issue) => issue.severity === 'error') ?? compiled.issues[0]
    throw new Error(
      `source error${first ? ` [${first.code}]${first.line ? ` line ${first.line}` : ''}: ${first.message}` : ''}`,
    )
  }
  return compiled.doc
}
