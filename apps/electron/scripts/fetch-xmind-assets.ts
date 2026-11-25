/**
 * Fetch the mind-map editor this app serves at its own origin.
 *
 * The editor is `simple-mind-map` (MIT). Its prebuilt ESM bundle is the whole application
 * surface we need — the canvas, commands, xmind import/export — and is fetched rather than
 * committed, the same way drawio is: it is a vendored dependency, not source.
 *
 *   bun scripts/fetch-xmind-assets.ts [--version 0.14.0-fix.3] [--check] [--force]
 *
 * The CSS is the library's own, not a copy. `simpleMindMap.esm.min.js` is the pinned release;
 * the shell document and the bridge that talk to this app are app code and live in
 * `@craft-agent/shared/xmind/editor-shell`.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const DEFAULT_VERSION = '0.14.0-fix.3'
const OUT_DIR = join(import.meta.dir, '..', 'resources', 'xmind')
const STAMP_FILE = join(OUT_DIR, '.xmind-assets.json')

const versionArg = process.argv.indexOf('--version')
const VERSION = versionArg >= 0 ? (process.argv[versionArg + 1] ?? DEFAULT_VERSION) : DEFAULT_VERSION
const CHECK = process.argv.includes('--check')
const FORCE = process.argv.includes('--force')

const BASE = `https://unpkg.com/simple-mind-map@${VERSION}`
const FILES = [
  { name: 'simpleMindMap.esm.min.js', path: 'dist/simpleMindMap.esm.min.js' },
  { name: 'simpleMindMap.esm.min.css', path: 'dist/simpleMindMap.esm.min.css' },
  // The npm package omits the licence file; the repository keeps it at the root.
  { name: 'LICENSE', url: 'https://raw.githubusercontent.com/wanglin2/mind-map/main/LICENSE' },
]

function stamp(): string {
  return JSON.stringify({ package: 'simple-mind-map', version: VERSION, files: FILES.map((file) => file.name) }, null, 2)
}

function upToDate(): boolean {
  if (!existsSync(STAMP_FILE)) return false
  try {
    return JSON.parse(readFileSync(STAMP_FILE, 'utf8')).version === VERSION
  } catch {
    return false
  }
}

async function download(file: (typeof FILES)[number]): Promise<Uint8Array> {
  const url = file.url ?? `${BASE}/${file.path}`
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url} answered HTTP ${response.status}`)
  return new Uint8Array(await response.arrayBuffer())
}

async function main(): Promise<number> {
  if (CHECK) {
    const missing = FILES.filter((file) => !existsSync(join(OUT_DIR, file.name)))
    if (!upToDate() || missing.length > 0) {
      console.error(`xmind assets missing or stale${missing.length ? `: ${missing.map((file) => file.name).join(', ')}` : ''}`)
      console.error('Run: bun scripts/fetch-xmind-assets.ts')
      return 1
    }
    console.log(`✓ xmind assets (simple-mind-map ${VERSION})`)
    return 0
  }

  if (upToDate() && !FORCE) {
    console.log(`xmind assets already at ${VERSION} — pass --force to refetch`)
    return 0
  }

  mkdirSync(OUT_DIR, { recursive: true })
  let bytes = 0
  for (const file of FILES) {
    process.stdout.write(`fetching ${file.name} … `)
    const data = await download(file)
    writeFileSync(join(OUT_DIR, file.name), data)
    bytes += data.byteLength
    console.log(`${(data.byteLength / 1024 / 1024).toFixed(1)} MB`)
  }
  writeFileSync(STAMP_FILE, stamp(), 'utf8')
  console.log(`✓ resources/xmind — ${(bytes / 1024 / 1024).toFixed(1)} MB (simple-mind-map ${VERSION}, MIT)`)
  return 0
}

main()
  .then((code) => {
    process.exitCode = code
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
