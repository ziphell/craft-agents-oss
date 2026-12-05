/**
 * Fail the build when the runtimes we ship cannot produce a trace body.
 *
 * `trace-store` uses `node:zlib` zstd (Node >= 22.15 / Bun >= 1.3.14). The server is pinned to
 * Bun 1.3.14 and the desktop app to Electron 39+, but a downgrade should stop the build rather
 * than silently drop every trace write.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { zstdCompressSync } from 'node:zlib'

if (typeof zstdCompressSync !== 'function') {
  throw new Error(
    `Build runtime lacks node:zlib zstd (need Node >= 22.15 / Bun >= 1.3.14); got ${process.version}`,
  )
}

// Bun does not publish the exact release that first exposed `node:zlib` zstd. 1.3.14 is the
// version this repo pins and verifies (Dockerfile.server), so that is the floor we enforce.
if (typeof Bun !== 'undefined') {
  const [major = 0, minor = 0, patch = 0] = Bun.version.split('.').map(Number)
  const belowFloor =
    major < 1 || (major === 1 && (minor < 3 || (minor === 3 && patch < 14)))
  if (belowFloor) {
    throw new Error(`Bun ${Bun.version} is below the verified zstd floor (1.3.14)`)
  }
}

const electronPkg = join(process.cwd(), 'node_modules', 'electron', 'package.json')
if (existsSync(electronPkg)) {
  const { version } = JSON.parse(readFileSync(electronPkg, 'utf8')) as { version?: string }
  const major = Number(String(version).split('.')[0])
  if (!Number.isFinite(major) || major < 39) {
    throw new Error(
      `Electron ${version ?? 'unknown'} bundles a Node without zstd; require electron >= 39`,
    )
  }
  console.log(`zstd guard OK (electron ${version}, build ${process.version})`)
} else {
  console.log(`zstd guard OK (build ${process.version}; electron not installed)`)
}
