/**
 * Locate the shared timeline browser runtimes shipped with the app.
 *
 * A source/bun run resolves the sibling files beside this module; a bundled Electron or server
 * build has no `import.meta.url` path into the monorepo, so it also checks the staged
 * `<resources>/timeline/` copy, the bundled-assets root and the working tree layouts.
 */

import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { getBundledAssetsDir } from '../utils/paths.ts'

export const TIMELINE_RUNTIME_FILE = 'timeline-runtime.js'
export const TIMELINE_THREE_RUNTIME_FILE = 'timeline-three.js'

export function sharedTimelineRuntimePath(filename: string): string | null {
  const candidates: string[] = []
  try {
    candidates.push(fileURLToPath(new URL(`./runtime/${filename}`, import.meta.url)))
  } catch {
    /* CJS bundle: import.meta.url is unavailable */
  }
  const bundled = getBundledAssetsDir('timeline')
  if (bundled) candidates.push(join(bundled, filename))
  const envRoot = process.env.CRAFT_BUNDLED_ASSETS_ROOT?.trim()
  if (envRoot) {
    candidates.push(join(envRoot, 'packages', 'shared', 'src', 'timeline', 'runtime', filename))
    candidates.push(join(envRoot, 'resources', 'timeline', filename))
  }
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath
  if (resourcesPath) {
    candidates.push(join(resourcesPath, 'app.asar', 'dist', 'resources', 'timeline', filename))
    candidates.push(join(resourcesPath, 'app', 'dist', 'resources', 'timeline', filename))
  }
  candidates.push(join(process.cwd(), 'packages', 'shared', 'src', 'timeline', 'runtime', filename))
  candidates.push(join(process.cwd(), 'apps', 'electron', 'resources', 'timeline', filename))
  return candidates.find((candidate) => existsSync(candidate)) ?? null
}
