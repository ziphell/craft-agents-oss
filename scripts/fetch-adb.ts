#!/usr/bin/env bun
/**
 * Stage adb into `apps/electron/resources/bin/<platform>/`, where `electron-builder.yml` picks it
 * up through the per-platform `extraResources` block and the packaged app resolves it
 * (`android-adb.ts`'s `bundledCandidates`).
 *
 * Why this step exists at all: `electron-builder` does **not** fail on a missing
 * `extraResources` source — it logs `file source doesn't exist` and ships the artifact without
 * it. Without this, a clean checkout would produce a package whose phone pane only works on
 * machines that happen to have platform-tools installed.
 *
 * adb comes from the host's Android SDK when this build packages the host platform, and from
 * Google's stable platform-tools archive otherwise (cross-builds). macOS gets one universal
 * binary in `bin/darwin`; the Windows and Linux packages are x64.
 *
 * Usage: bun run scripts/fetch-adb.ts [darwin|win32|linux]
 *   platform defaults to the host platform.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { getAdbPlatformDir, stageAdb, type Platform } from './build/common'

const ROOT_DIR = join(import.meta.dir, '..')
const ELECTRON_DIR = join(ROOT_DIR, 'apps', 'electron')

const PLATFORMS: readonly Platform[] = ['darwin', 'win32', 'linux']

function hostPlatform(): Platform {
  if (process.platform === 'darwin') return 'darwin'
  if (process.platform === 'win32') return 'win32'
  if (process.platform === 'linux') return 'linux'
  throw new Error(`unsupported host platform ${process.platform}`)
}

const requested = process.argv[2]
if (requested && !PLATFORMS.includes(requested as Platform)) {
  throw new Error(`unknown platform "${requested}" — expected one of ${PLATFORMS.join(', ')}`)
}
const platform = (requested as Platform | undefined) ?? hostPlatform()

await stageAdb({
  platform,
  arch: process.arch === 'arm64' ? 'arm64' : 'x64',
  upload: false,
  uploadLatest: false,
  uploadScript: false,
  rootDir: ROOT_DIR,
  electronDir: ELECTRON_DIR,
})

const adbName = platform === 'win32' ? 'adb.exe' : 'adb'
const staged = join(ELECTRON_DIR, 'resources', 'bin', getAdbPlatformDir(platform), adbName)
if (!existsSync(staged)) {
  throw new Error(`adb was not staged at ${staged}`)
}
console.log(`✓ adb ${getAdbPlatformDir(platform)} staged — ${staged}`)
