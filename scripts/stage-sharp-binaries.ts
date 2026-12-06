#!/usr/bin/env bun
/**
 * Ensure the `@img` packages a target build needs are present in the ROOT node_modules.
 *
 * `sharp` loads its native half from `@img/sharp-<platform>-<arch>` (plus a separate
 * `@img/sharp-libvips-<platform>-<arch>` on darwin/linux). Bun — like npm — only installs the
 * host's optional dependency, so building an x64 DMG on an arm64 machine, or packaging both mac
 * arches from one checkout, would stage an arm64 sharp into an x64 app and fail at run time with
 * `Could not load the sharp module using the darwin-x64 runtime`.
 *
 * This cross-fetches the target packages with `npm pack`, the same way
 * `stage-claude-sdk-binaries.ts` handles the Claude native binary. Versions come from sharp's own
 * `optionalDependencies`, so they cannot drift from the installed runtime.
 *
 * Usage: bun run scripts/stage-sharp-binaries.ts <darwin|win32|linux> [arch...]
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { $ } from 'bun'

const ROOT_DIR = join(import.meta.dir, '..')
const IMG_DIR = join(ROOT_DIR, 'node_modules', '@img')
const SHARP_MANIFEST = join(ROOT_DIR, 'node_modules', 'sharp', 'package.json')

interface SharpManifest {
  version?: string
  optionalDependencies?: Record<string, string>
}

function readManifest(): SharpManifest {
  if (!existsSync(SHARP_MANIFEST)) {
    throw new Error('sharp is not installed; run `bun install` from the repository root first')
  }
  return JSON.parse(readFileSync(SHARP_MANIFEST, 'utf8')) as SharpManifest
}

/**
 * The packages this target needs, with the exact versions sharp was installed with.
 *
 * Windows has no separate libvips package (it is linked into `sharp-win32-*`), so it simply
 * drops out when the manifest has no entry for it.
 */
function desiredPackages(
  platform: string,
  arch: string,
  dependencies: Record<string, string>,
): Array<{ name: string; version: string }> {
  const names = [`@img/sharp-${platform}-${arch}`, `@img/sharp-libvips-${platform}-${arch}`]
  return names.flatMap((name) => {
    const version = dependencies[name]
    return version ? [{ name, version }] : []
  })
}

async function fetchPackage(name: string, version: string, dest: string): Promise<void> {
  const tmp = mkdtempSync(join(tmpdir(), 'sharp-bin-'))
  try {
    console.log(`  fetching ${name}@${version} via npm pack...`)
    await $`npm pack ${name}@${version} --pack-destination ${tmp}`.quiet()
    const tarball = readdirSync(tmp).find((file) => file.endsWith('.tgz'))
    if (!tarball) throw new Error(`npm pack produced no tarball for ${name}`)
    await $`tar -xzf ${join(tmp, tarball)} -C ${tmp}`.quiet()

    rmSync(dest, { recursive: true, force: true })
    mkdirSync(dest, { recursive: true })
    cpSync(join(tmp, 'package'), dest, { recursive: true, dereference: true })
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

async function main(): Promise<void> {
  const [platform, ...archArgs] = process.argv.slice(2)
  if (!platform) {
    throw new Error('Usage: bun run scripts/stage-sharp-binaries.ts <darwin|win32|linux> [arch...]')
  }
  const arches = archArgs.length ? archArgs : platform === 'darwin' ? ['arm64', 'x64'] : ['x64']
  const { optionalDependencies = {} } = readManifest()

  for (const arch of arches) {
    for (const { name, version } of desiredPackages(platform, arch, optionalDependencies)) {
      const dirName = name.replace('@img/', '')
      const dest = join(IMG_DIR, dirName)
      // The libvips package has no binding of its own; the sharp package's `.node` is the marker
      // that a copy is complete (a truncated tarball leaves the directory but not the binary).
      const isVips = dirName.startsWith('sharp-libvips-')
      const binding = join(dest, 'lib', `${dirName}.node`)
      const hasBinding = isVips || existsSync(binding)

      if (existsSync(dest) && hasBinding) {
        console.log(`✓ ${name} already staged`)
        continue
      }
      await fetchPackage(name, version, dest)
      if (!existsSync(dest)) throw new Error(`${name} staged but ${dest} is missing`)
      if (!isVips && !existsSync(binding)) {
        throw new Error(`${name} staged but the native binding is missing at ${binding}`)
      }
      console.log(`✓ ${name} staged`)
    }
  }
}

await main()
