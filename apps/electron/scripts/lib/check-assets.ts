/**
 * What a build needs on disk, checked in one place.
 *
 * Two callers ask this, and they ask slightly differently on purpose:
 *
 * - `validate-assets.ts` (`bun run build:validate`, the last step of `bun run build`) is the gate:
 *   anything `required` missing fails the build.
 * - `copy-assets.ts` runs it right after copying `resources/` → `dist/resources/` and only
 *   **reports** the optional blocks, because a build without the office editors is a legitimate
 *   build (the editors' origin answers "not installed in this build" per app) and turning that into
 *   a hard failure would make `bun run build` unusable on a machine that never fetched GenOffice.
 *
 * That distinction is the whole point of the module: before it existed, `build:validate` pointed at
 * a file that had never been written, so `bun run build` failed at its last step and nobody could
 * tell whether the assets were fine.
 */

import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

export interface AssetCheck {
  /** What is being checked, as a person reads it in a build log. */
  label: string
  /** Absolute path that was looked at. */
  path: string
  ok: boolean
  /** Required for `build:validate`; a missing optional block is reported, never failed. */
  required: boolean
  /** How to produce it, when it is missing. */
  hint?: string
}

const fileExists = (path: string): boolean => {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

const directoryExists = (path: string): boolean => {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

/** A JSON object, or `null` when the file is missing or is not one. */
function readJsonObject(path: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(readFileSync(path, 'utf8'))
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/**
 * The protocol number exists twice — in the helper's Java and in this build's TypeScript — and the
 * two must agree.
 *
 * Bumping one is invisible until someone types: the phone answers every ping while the host refuses
 * every call, so the picture works and text does not (measured: the helper shipped as 3 while the
 * host still said 2). Cheaper to fail here than to explain a badge that says "Craft 输入法" over a
 * phone where typing is dead.
 */
function helperProtocolCheck(electronDir: string): AssetCheck {
  const label = 'helper protocol (java ↔ host)'
  const javaPath = join(
    electronDir,
    '..',
    'android-helper',
    'app',
    'src',
    'main',
    'java',
    'com',
    'craftagent',
    'helper',
    'CraftAccessibilityService.java',
  )
  const hostPath = join(electronDir, 'src', 'main', 'android-helper.ts')
  try {
    const java = /PROTOCOL_VERSION\s*=\s*(\d+)/.exec(readFileSync(javaPath, 'utf8'))?.[1]
    const host = /HELPER_PROTOCOL\s*=\s*(\d+)/.exec(readFileSync(hostPath, 'utf8'))?.[1]
    if (java === undefined || host === undefined) {
      return { label, path: hostPath, ok: false, required: true, hint: 'one of the constants moved' }
    }
    return {
      label,
      path: hostPath,
      ok: java === host,
      required: true,
      hint: `java says ${java}, host says ${host} — bump both, then rebuild the APK`,
    }
  } catch (error) {
    return { label, path: hostPath, ok: false, required: true, hint: String(error) }
  }
}

/**
 * The helper APK and its manifest are one fact in two files.
 *
 * The app reads the manifest to decide whether the phone's copy is old enough to replace, so a
 * stale pair judges an upgrade on the wrong version; a hash that no longer describes the bytes
 * cannot be checked at all. This is the only place the pair is verified — packaging never rebuilds
 * it (see `apps/android-helper/build_apk.sh`).
 */
function helperPairCheck(apkPath: string, manifestPath: string, versionFile: string): AssetCheck {
  const label = 'resources/accessibility-helper.apk ↔ json'
  if (!fileExists(apkPath) || !fileExists(manifestPath)) {
    return { label, path: manifestPath, ok: false, required: true, hint: 'bun run android:helper:build' }
  }

  const manifest = readJsonObject(manifestPath)
  if (!manifest) {
    return {
      label,
      path: manifestPath,
      ok: false,
      required: true,
      hint: 'accessibility-helper.json is not a JSON object — bun run android:helper:build',
    }
  }

  const problems: string[] = []
  try {
    const digest = createHash('sha256').update(readFileSync(apkPath)).digest('hex')
    if (manifest.sha256 !== digest) {
      problems.push(`sha256 manifest ${String(manifest.sha256)} != apk ${digest}`)
    }
  } catch (error) {
    problems.push(`cannot hash the APK: ${String(error)}`)
  }

  try {
    const source = readFileSync(versionFile, 'utf8')
    const versionCode = source.match(/versionCode\s*=\s*(\d+)/)?.[1]
    const versionName = source.match(/versionName\s*=\s*"([^"]*)"/)?.[1]
    if (versionCode && String(manifest.version_code) !== versionCode) {
      problems.push(`version_code manifest ${String(manifest.version_code)} != module ${versionCode}`)
    }
    if (versionName && manifest.version_name !== versionName) {
      problems.push(`version_name manifest ${String(manifest.version_name)} != module ${versionName}`)
    }
  } catch {
    problems.push('cannot read apps/android-helper/app/build.gradle.kts')
  }

  return {
    label,
    path: manifestPath,
    ok: problems.length === 0,
    required: true,
    ...(problems.length > 0
      ? { hint: `${problems.join('; ')} — run: bun run android:helper:build` }
      : {}),
  }
}

/**
 * Every path this build reads from `resources/`, as a list.
 *
 * `electronDir` is `apps/electron` (the directory the build scripts run from), so the two roots are
 * `resources/` and `dist/`.
 */
export function checkAssets(electronDir: string): AssetCheck[] {
  const resources = join(electronDir, 'resources')
  const dist = join(electronDir, 'dist')
  const checks: AssetCheck[] = []
  const addPath = (label: string, path: string, required: boolean, hint?: string) =>
    checks.push({ label, path, ok: fileExists(path) || directoryExists(path), required, hint })

  // ── the app itself ──
  addPath('dist/main.cjs', join(dist, 'main.cjs'), true, 'bun run electron:build:main')
  addPath('dist/renderer/index.html', join(dist, 'renderer', 'index.html'), true, 'bun run electron:build:renderer')
  // The WebUI the server hands to browser and phone clients. Nothing on the desktop reads it, so a
  // package without it works perfectly on a Mac/PC and answers `404 Web UI is not built` on a
  // phone — required here so a release fails instead of shipping that.
  addPath(
    'dist/resources/webui/index.html',
    join(dist, 'resources', 'webui', 'index.html'),
    true,
    'bun run electron:build:assets',
  )

  // ── assets the Bun tools read by name ──
  addPath('cli-tools/img-tool.mjs', join(resources, 'cli-tools', 'dist', 'img-tool.mjs'), true, 'bun run build:cli-tools')
  addPath('cli-tools/ical-tool.mjs', join(resources, 'cli-tools', 'dist', 'ical-tool.mjs'), true, 'bun run build:cli-tools')
  addPath('cli-tools/asr-tool.mjs', join(resources, 'cli-tools', 'dist', 'asr-tool.mjs'), true, 'bun run build:cli-tools')
  // The OCR models `img-tool text` reads — each file, not just the folder, so a half-staged
  // `models/ocr` (one model missing) is caught too. Optional for a plain build: every other
  // img-tool command runs without them and the fetch needs the network. `--strict`, which the
  // release scripts run, does fail on a missing optional block, so a package whose "Read text"
  // cannot work is not shipped.
  for (const file of ['det.onnx', 'rec.onnx', 'dict.txt']) {
    addPath(
      `cli-tools/models/ocr/${file}`,
      join(resources, 'cli-tools', 'dist', 'models', 'ocr', file),
      false,
      'bun run fetch:ocr-models && bun run build:cli-tools',
    )
  }
  // The layout model `img-tool layout` reads. Required: masking an attached picture refuses
  // the turn without it, so a package that cannot answer would silently turn the feature off.
  addPath(
    'cli-tools/models/layout/layout.onnx',
    join(resources, 'cli-tools', 'dist', 'models', 'layout', 'layout.onnx'),
    true,
    'bun run fetch:ocr-models && bun run build:cli-tools',
  )
  addPath('pi-agent-server/index.js', join(resources, 'pi-agent-server', 'index.js'), false, 'staged by electron:build:main')
  // The image codec the Pi SDK loads beside its bundle. Without it every image
  // attachment (and every `call_llm` image) is replaced by "[Image omitted: …]"
  // with no error anywhere, so a missing copy has to fail the build.
  addPath(
    'pi-agent-server/photon-node',
    join(resources, 'pi-agent-server', 'node_modules', '@silvia-odwyer', 'photon-node', 'photon_rs_bg.wasm'),
    true,
    'staged by electron:build:main (scripts/build/pi-subprocess.ts)',
  )

  // ── assets every build carries ──
  addPath('resources/docs', join(resources, 'docs'), true)
  addPath('resources/themes', join(resources, 'themes'), true)
  addPath('resources/permissions/default.json', join(resources, 'permissions', 'default.json'), true)
  addPath('resources/tool-icons', join(resources, 'tool-icons'), true)
  addPath('resources/config-defaults.json', join(resources, 'config-defaults.json'), true)

  // ── bundled runtimes ──
  // Python runs the **scripts a person writes**, not the agent's own tools (those are the Bun
  // bundles above). electron-builder only logs `file source doesn't exist` for a missing
  // `extraResources` source and packages without it, so a missing Python has to fail here —
  // otherwise the package is built and "no Python runtime" is discovered at run time instead.
  const hostPlatform = process.platform === 'win32' ? 'win32' : process.platform === 'linux' ? 'linux' : 'darwin'
  const hostArch = process.arch === 'arm64' ? 'arm64' : 'x64'
  const pythonName = hostPlatform === 'win32' ? 'python.exe' : 'python3'
  const pythonRel = hostPlatform === 'win32'
    ? `python/${hostPlatform}-${hostArch}/${pythonName}`
    : `python/${hostPlatform}-${hostArch}/bin/${pythonName}`
  addPath(
    `resources/${pythonRel}`,
    join(resources, ...pythonRel.split('/')),
    true,
    `bun run fetch:python ${hostPlatform} ${hostArch}`,
  )

  // adb is how the Android pane reaches a phone. electron-builder drops a missing
  // `extraResources` source silently, so its absence has to fail here too — otherwise the
  // package is built and the pane only works on machines that already have platform-tools.
  // macOS ships one universal binary in `bin/darwin`; Windows and Linux are x64.
  const adbDir = hostPlatform === 'darwin' ? 'darwin' : `${hostPlatform}-x64`
  const adbName = hostPlatform === 'win32' ? 'adb.exe' : 'adb'
  addPath(
    `resources/bin/${adbDir}/${adbName}`,
    join(resources, 'bin', adbDir, adbName),
    true,
    `bun run fetch:adb ${hostPlatform}`,
  )
  if (hostPlatform === 'win32') {
    // adb.exe does not run without these two; a half-staged win32 dir is not a usable one.
    for (const dll of ['AdbWinApi.dll', 'AdbWinUsbApi.dll']) {
      addPath(
        `resources/bin/${adbDir}/${dll}`,
        join(resources, 'bin', adbDir, dll),
        true,
        `bun run fetch:adb win32`,
      )
    }
  }

  // ── the Android helper pair ──
  // scrcpy-server and the accessibility helper are **pinned artifacts**, not something packaging
  // builds: the APK is produced deliberately (`bun run android:helper:build`) and committed with
  // its manifest, so a Windows and a macOS package read the same bytes. These checks are what stops
  // a package from silently shipping without them, or with a pair that disagree.
  addPath(
    'resources/scrcpy-server',
    join(resources, 'scrcpy-server'),
    true,
    'restore the pinned scrcpy 3.3.3 server',
  )
  const helperApk = join(resources, 'accessibility-helper.apk')
  const helperManifest = join(resources, 'accessibility-helper.json')
  addPath(
    'resources/accessibility-helper.apk',
    helperApk,
    true,
    'bun run android:helper:build',
  )
  addPath(
    'resources/accessibility-helper.json',
    helperManifest,
    true,
    'bun run android:helper:build',
  )
  checks.push(
    helperPairCheck(
      helperApk,
      helperManifest,
      join(electronDir, '..', 'android-helper', 'app', 'build.gradle.kts'),
    ),
  )
  checks.push(helperProtocolCheck(electronDir))

  // ── local speech recognition: optional, and only the tiny VAD model ships ──
  // Without it a recording is transcribed as one chunk: subtitles still come out, their boundaries
  // just stop following the pauses. The ASR model itself (SenseVoice) is the
  // person's own, placed under ~/.craft-agent/models.
  addPath(
    'models/silero_vad.onnx',
    join(resources, 'models', 'silero_vad.onnx'),
    false,
    'bun run fetch:sherpa-vad',
  )

  // ── the office editors: optional, and each one is a separate install ──
  for (const app of ['docs', 'sheets', 'slides', 'pdf']) {
    addPath(
      `office/${app}`,
      join(resources, 'office', app, 'index.html'),
      false,
      'bun scripts/build-office-assets.ts (needs a GenOffice checkout)',
    )
  }
  addPath(
    'office-engine/pptx.cjs',
    join(resources, 'office-engine', 'pptx.cjs'),
    false,
    'bun scripts/fetch-genoffice-source.ts && bun scripts/build-office-engine.ts',
  )
  addPath(
    'office-engine/pdfium.wasm',
    join(resources, 'office-engine', 'node_modules', '@embedpdf', 'pdfium', 'dist', 'pdfium.wasm'),
    false,
    'bun scripts/build-office-engine.ts',
  )
  addPath(
    'office-native/xlsx-sidecar',
    join(resources, 'office-native', process.platform === 'win32' ? 'xlsx-sidecar.exe' : 'xlsx-sidecar'),
    false,
    'copy a prebuilt sidecar from a GenOffice release',
  )
  addPath(
    'cli/genoffice.cjs',
    join(resources, 'cli', 'genoffice.cjs'),
    false,
    'bun scripts/build-office-assets.ts (the document tools spawn it)',
  )

  return checks
}

/** `✓ label` / `✗ label — hint`, one per line. */
export function formatChecks(checks: readonly AssetCheck[]): string[] {
  return checks.map((check) => {
    if (check.ok) return `  ✓ ${check.label}`
    const mark = check.required ? '✗' : '·'
    return `  ${mark} ${check.label} — missing${check.hint ? `; ${check.hint}` : ''}`
  })
}
