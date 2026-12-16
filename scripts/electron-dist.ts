#!/usr/bin/env bun
/**
 * Generic `electron:dist` — build + package for the CURRENT platform.
 *
 * Deliberately host-platform + host-arch only. `electron-builder --config …`
 * on its own builds every arch listed in the config, but the staged Python and
 * `adb` binaries are single-arch — one artifact would then carry the other
 * arch's copy. Keeping the staged binaries and the artifact in step removes
 * that whole failure mode.
 *
 * electron-builder skips a missing `extraResources` source silently, so an
 * unstaged Python would produce a package that reports no Python runtime instead
 * of failing the build. adb is staged by the same rule — without it the packaged
 * phone pane can only work on a machine that already has platform-tools.
 *
 * Use `electron:dist:mac` / `electron:dist:win` / `electron:dist:linux` for
 * explicit (possibly cross-arch) builds.
 */
import { $ } from 'bun'
import { join } from 'node:path'

const ROOT_DIR = join(import.meta.dir, '..')
const ELECTRON_DIR = join(ROOT_DIR, 'apps', 'electron')

const platform = process.platform === 'darwin'
  ? 'darwin'
  : process.platform === 'win32'
    ? 'win32'
    : 'linux'
const arch = process.arch === 'arm64' ? 'arm64' : 'x64'

// Stage the matching Python and adb (cached — reused offline when already present).
await $`bun run scripts/fetch-python.ts ${platform} ${arch}`.cwd(ROOT_DIR)
await $`bun run scripts/fetch-adb.ts ${platform}`.cwd(ROOT_DIR)

const platformFlag = platform === 'darwin' ? '--mac' : platform === 'win32' ? '--win' : '--linux'
const archFlag = arch === 'arm64' ? '--arm64' : '--x64'

await $`npx electron-builder --config electron-builder.yml ${platformFlag} ${archFlag}`.cwd(ELECTRON_DIR)
