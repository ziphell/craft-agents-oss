/**
 * Build one motion component's readable `src/` into its classic `component.js`.
 *
 * Usage:
 *   bun run motion:build-component <timeline-bundle>/templates/<id>
 *
 * Reads `src/index.ts`, `src/index.tsx`, `src/index.js` or falls back to an existing
 * `component.ts` / `component.js`; bundles TypeScript/multi-file sources with esbuild into a
 * classic IIFE that runs in a Worker (no `import`, no module CORS). `three` is not bundled here —
 * Three components use the shared `timeline-three.js` runtime through global `THREE` / `host.THREE`.
 */

import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { build } from 'esbuild'

const target = process.argv[2]
if (!target) {
  console.error('Usage: bun run motion:build-component <timeline-bundle>/templates/<id>')
  process.exit(1)
}

const dir = resolve(target)
if (!existsSync(dir) || !statSync(dir).isDirectory()) {
  console.error(`Not a component directory: ${dir}`)
  process.exit(1)
}

const candidates = ['src/index.ts', 'src/index.tsx', 'src/index.js', 'component.ts', 'component.js']
const entry = candidates.map((name) => join(dir, name)).find((path) => existsSync(path))
if (!entry) {
  console.error(`No entry found in ${dir}. Expected one of: ${candidates.join(', ')}`)
  process.exit(1)
}

const manifestPath = join(dir, 'component.json')
const manifest = existsSync(manifestPath)
  ? (JSON.parse(readFileSync(manifestPath, 'utf8')) as { three?: boolean; contentParams?: unknown })
  : null
if (manifest?.three === true) {
  console.log('Note: Three components use global THREE / host.THREE from timeline-three.js; do not bundle three.')
}

await build({
  entryPoints: [entry],
  outfile: join(dir, 'component.js'),
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  minify: false,
  legalComments: 'none',
  logLevel: 'info',
})

console.log(`Built ${join(dirname(entry), '..', 'component.js')} from ${entry}`)
