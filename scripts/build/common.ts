/**
 * Common build utilities shared across all platforms
 */

import { $ } from 'bun';
import { execSync } from 'child_process';
import {
  existsSync,
  mkdirSync,
  rmSync,
  copyFileSync,
  cpSync,
  lstatSync,
  readdirSync,
} from 'fs';
import { homedir } from 'os';
import { dirname, join } from 'path';
import { createHash } from 'crypto';

export type Platform = 'darwin' | 'win32' | 'linux';
export type Arch = 'x64' | 'arm64';

export interface BuildConfig {
  platform: Platform;
  arch: Arch;
  upload: boolean;
  uploadLatest: boolean;
  uploadScript: boolean;
  rootDir: string;
  electronDir: string;
}

/**
 * Bun version to bundle with the app.
 * Update this when upgrading Bun. Check latest at: https://github.com/oven-sh/bun/releases
 * This should match or be close to the version used in CI (setup-bun action).
 */
export const BUN_VERSION = 'bun-v1.3.14';

/**
 * Pinned CPython + python-build-standalone release to bundle with the app.
 * Update both together from https://github.com/astral-sh/python-build-standalone/releases
 */
export const PYTHON_VERSION = '3.12.16';
export const PYTHON_BUILD_TAG = '20261211';

/**
 * Get platform key for resources/bin folder naming.
 */
export function getPlatformKey(platform: Platform, arch: Arch): string {
  return `${platform}-${arch}`;
}

/**
 * Get the Bun download filename for a platform/arch combination
 */
export function getBunDownloadName(platform: Platform, arch: Arch): string {
  const archMap: Record<Arch, string> = {
    x64: 'x64',
    arm64: 'aarch64',
  };

  const platformMap: Record<Platform, string> = {
    darwin: 'darwin',
    win32: 'windows',
    linux: 'linux',
  };

  const bunArch = archMap[arch];
  const bunPlatform = platformMap[platform];

  // Windows and Linux x64 use baseline build for broader CPU compatibility (no AVX2 requirement)
  if ((platform === 'win32' || platform === 'linux') && arch === 'x64') {
    return `bun-${bunPlatform}-x64-baseline`;
  }

  return `bun-${bunPlatform}-${bunArch}`;
}

/**
 * Get the python-build-standalone target triple for a platform/arch combination.
 */
export function getPythonTriple(platform: Platform, arch: Arch): string {
  if (platform === 'darwin' && arch === 'arm64') return 'aarch64-apple-darwin';
  if (platform === 'darwin' && arch === 'x64') return 'x86_64-apple-darwin';
  if (platform === 'linux' && arch === 'arm64') return 'aarch64-unknown-linux-gnu';
  if (platform === 'linux' && arch === 'x64') return 'x86_64-unknown-linux-gnu';
  if (platform === 'win32' && arch === 'arm64') return 'aarch64-pc-windows-msvc';
  if (platform === 'win32' && arch === 'x64') return 'x86_64-pc-windows-msvc';

  throw new Error(`Unsupported Python target: ${platform}-${arch}`);
}

/**
 * Release artifact filename for the stripped install-only CPython build.
 */
export function getPythonAssetName(platform: Platform, arch: Arch): string {
  return `cpython-${PYTHON_VERSION}+${PYTHON_BUILD_TAG}-${getPythonTriple(platform, arch)}-install_only_stripped.tar.gz`;
}

/**
 * Verify SHA256 checksum of a file
 */
export async function verifySha256(filePath: string, expectedHash: string): Promise<boolean> {
  const file = Bun.file(filePath);
  const buffer = await file.arrayBuffer();
  const hash = createHash('sha256').update(Buffer.from(buffer)).digest('hex');
  return hash.toLowerCase() === expectedHash.toLowerCase();
}

/**
 * Download and verify Bun binary
 * Uses curl for downloads (more reliable in CI than fetch + Bun.write)
 */
export async function downloadBun(config: BuildConfig): Promise<void> {
  const { platform, arch, electronDir } = config;
  const bunDownload = getBunDownloadName(platform, arch);
  const vendorDir = join(electronDir, 'vendor', 'bun');

  console.log(`Downloading Bun ${BUN_VERSION} for ${platform}-${arch}...`);

  // Create vendor directory
  mkdirSync(vendorDir, { recursive: true });

  // Create temp directory
  const tempDir = join(electronDir, '.bun-download-temp');
  mkdirSync(tempDir, { recursive: true });

  try {
    const zipUrl = `https://github.com/oven-sh/bun/releases/download/${BUN_VERSION}/${bunDownload}.zip`;
    const checksumUrl = `https://github.com/oven-sh/bun/releases/download/${BUN_VERSION}/SHASUMS256.txt`;

    // Download files using curl (more reliable in CI than fetch + Bun.write)
    const zipPath = join(tempDir, `${bunDownload}.zip`);
    const checksumPath = join(tempDir, 'SHASUMS256.txt');

    console.log(`  Downloading ${zipUrl}...`);
    await $`curl -fsSL --retry 3 --retry-delay 2 -o ${zipPath} ${zipUrl}`;
    console.log('  Download complete');

    console.log('  Downloading checksums...');
    await $`curl -fsSL --retry 3 --retry-delay 2 -o ${checksumPath} ${checksumUrl}`;

    // Verify checksum
    console.log('  Verifying checksum...');
    const checksumContent = await Bun.file(checksumPath).text();
    const expectedHash = checksumContent
      .split('\n')
      .find((line) => line.includes(`${bunDownload}.zip`))
      ?.split(' ')[0];

    if (!expectedHash) {
      throw new Error(`Checksum not found for ${bunDownload}.zip`);
    }

    const isValid = await verifySha256(zipPath, expectedHash);
    if (!isValid) {
      throw new Error('Checksum verification failed!');
    }
    console.log('  Checksum verified ✓');

    // Extract. The extraction tool depends on the HOST this runs on, not the
    // target: `unzip` exists on macOS/Linux, while Windows ships PowerShell and
    // has no `unzip`. (Cross-platform: building a Linux artifact on a Windows
    // host would still extract with PowerShell, which is correct.)
    console.log('  Extracting...');
    if (process.platform === 'win32') {
      const proc = Bun.spawn(
        [
          'powershell.exe', '-NoProfile', '-NonInteractive', '-Command',
          `Expand-Archive -LiteralPath '${zipPath}' -DestinationPath '${tempDir}' -Force`,
        ],
        { stdout: 'inherit', stderr: 'inherit' },
      );
      if ((await proc.exited) !== 0) throw new Error('Expand-Archive failed');
    } else {
      await $`unzip -o ${zipPath} -d ${tempDir}`.quiet();
    }

    // Copy binary
    const bunBinary = platform === 'win32' ? 'bun.exe' : 'bun';
    const sourcePath = join(tempDir, bunDownload, bunBinary);
    const destPath = join(vendorDir, bunBinary);

    copyFileSync(sourcePath, destPath);

    // Make executable on Unix (skip when the running host is Windows)
    if (platform !== 'win32' && process.platform !== 'win32') {
      await $`chmod +x ${destPath}`.quiet();
    }

    console.log(`  Bun installed to ${destPath} ✓`);
  } finally {
    // Cleanup temp directory
    rmSync(tempDir, { recursive: true, force: true });
  }
}

/**
 * Find the first matching file recursively under a directory.
 */
function findFileRecursive(root: string, fileName: string): string | null {
  const entries = readdirSync(root, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(root, entry.name);
    if (entry.isFile() && entry.name === fileName) {
      return fullPath;
    }
    if (entry.isDirectory()) {
      const nested = findFileRecursive(fullPath, fileName);
      if (nested) return nested;
    }
  }
  return null;
}

/**
 * Download and verify the bundled Python (python-build-standalone, stripped) and stage its
 * unpacked tree at `resources/python/<platform>-<arch>/`. The interpreter sits at
 * `bin/python3` (Unix symlinks included) or `python.exe` (Windows) directly under that dir.
 */
export async function downloadPython(config: BuildConfig): Promise<void> {
  const { platform, arch, electronDir } = config;
  const platformKey = getPlatformKey(platform, arch);
  const assetName = getPythonAssetName(platform, arch);
  const binName = platform === 'win32' ? 'python.exe' : 'python3';
  const targetDir = join(electronDir, 'resources', 'python', platformKey);
  const targetBinary = join(targetDir, binName);

  // Skip when already provisioned
  if (existsSync(targetBinary)) {
    console.log(`Python already present at ${targetDir}`);
    return;
  }

  console.log(`Downloading Python ${PYTHON_VERSION} for ${platformKey}...`);

  const tempDir = join(electronDir, '.python-download-temp');
  rmSync(tempDir, { recursive: true, force: true });
  mkdirSync(tempDir, { recursive: true });

  try {
    const releaseBase = `https://github.com/astral-sh/python-build-standalone/releases/download/${PYTHON_BUILD_TAG}`;
    const assetUrl = `${releaseBase}/${assetName}`;
    const sumsUrl = `${releaseBase}/SHA256SUMS`;

    const assetPath = join(tempDir, assetName);
    const sumsPath = join(tempDir, 'SHA256SUMS');
    const extractDir = join(tempDir, 'extract');

    console.log(`  Downloading ${assetUrl}...`);
    await $`curl -fsSL --retry 3 --retry-delay 2 -o ${assetPath} ${assetUrl}`;

    console.log('  Downloading checksums...');
    await $`curl -fsSL --retry 3 --retry-delay 2 -o ${sumsPath} ${sumsUrl}`;

    console.log('  Verifying checksum...');
    const sumsContent = await Bun.file(sumsPath).text();
    const hash = sumsContent
      .split(/\r?\n/)
      .map((line) => line.trim().split(/\s+/))
      .find((parts) => parts[1]?.replace(/^\*/, '') === assetName)?.[0];
    if (!hash) {
      throw new Error(`Checksum not found for ${assetName}`);
    }
    if (!(await verifySha256(assetPath, hash))) {
      throw new Error('Python checksum verification failed');
    }
    console.log('  Checksum verified ✓');

    mkdirSync(extractDir, { recursive: true });
    await $`tar -xzf ${assetPath} -C ${extractDir}`;

    const extractedRoot = join(extractDir, 'python');
    if (!existsSync(join(extractedRoot, binName))) {
      throw new Error(`Unable to locate python/ in extracted archive at ${extractedRoot}`);
    }

    rmSync(targetDir, { recursive: true, force: true });
    mkdirSync(dirname(targetDir), { recursive: true });
    cpSync(extractedRoot, targetDir, { recursive: true });

    if (platform !== 'win32' && process.platform !== 'win32') {
      // `tar` keeps modes, but make sure the interpreter stays executable however the copy ran.
      await $`chmod a+x ${targetBinary}`.quiet();
    }

    if (platform === 'win32') {
      // The Windows distribution ships python.exe only; add python3.exe so the agent's usual
      // `python3` command works in our shells without a separate shim.
      copyFileSync(targetBinary, join(targetDir, 'python3.exe'));
    }

    console.log(`  Python installed to ${targetDir} ✓`);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

/**
 * Node.js version to ship with the standalone server.
 *
 * Pinned rather than read from the build host: these scripts run under Bun, where
 * `process.versions.node` reports Bun's own compatibility number (24.x today) — not a version
 * anyone can download. The major matches the Node installed by `Dockerfile.server`, so the two
 * distributions agree.
 * Update this when upgrading Node. Check latest at: https://nodejs.org/dist
 */
export const NODE_VERSION = '22.23.1';

/**
 * Get the Node.js release archive name for a platform/arch combination.
 *
 * Node names Windows `win`, and ships `.zip` there instead of `.tar.gz`.
 */
export function getNodeDownloadName(platform: Platform, arch: Arch, version: string): string {
  const platformMap: Record<Platform, string> = { darwin: 'darwin', linux: 'linux', win32: 'win' };
  const ext = platform === 'win32' ? 'zip' : 'tar.gz';
  return `node-v${version}-${platformMap[platform]}-${arch}.${ext}`;
}

/**
 * Download and verify a Node.js runtime, installed to `vendor/node/<platform-arch>/node(.exe)`.
 *
 * Cross-builds need the target's archive; the host's own binary is the wrong platform, and that
 * only shows up on the deployed machine as "Exec format error".
 */
export async function downloadNode(config: BuildConfig): Promise<void> {
  const { platform, arch, electronDir } = config;
  const nodeDownload = getNodeDownloadName(platform, arch, NODE_VERSION);
  const nodeBinary = platform === 'win32' ? 'node.exe' : 'node';
  const targetDir = join(electronDir, 'vendor', 'node', getPlatformKey(platform, arch));
  const targetPath = join(targetDir, nodeBinary);

  // Skip when already provisioned
  if (existsSync(targetPath)) {
    console.log(`Node already present at ${targetPath}`);
    return;
  }

  console.log(`Downloading Node ${NODE_VERSION} for ${platform}-${arch}...`);

  mkdirSync(targetDir, { recursive: true });
  const tempDir = join(electronDir, '.node-download-temp');
  rmSync(tempDir, { recursive: true, force: true });
  mkdirSync(tempDir, { recursive: true });

  try {
    const baseUrl = `https://nodejs.org/dist/v${NODE_VERSION}`;
    const assetUrl = `${baseUrl}/${nodeDownload}`;
    const checksumUrl = `${baseUrl}/SHASUMS256.txt`;

    const assetPath = join(tempDir, nodeDownload);
    const checksumPath = join(tempDir, 'SHASUMS256.txt');

    console.log(`  Downloading ${assetUrl}...`);
    await $`curl -fsSL --retry 3 --retry-delay 2 -o ${assetPath} ${assetUrl}`;

    console.log('  Downloading checksums...');
    await $`curl -fsSL --retry 3 --retry-delay 2 -o ${checksumPath} ${checksumUrl}`;

    console.log('  Verifying checksum...');
    const checksumContent = await Bun.file(checksumPath).text();
    // SHASUMS256.txt lines are `<hash>  <filename>`.
    const expectedHash = checksumContent
      .split('\n')
      .find((line) => line.trim().endsWith(nodeDownload))
      ?.trim()
      .split(/\s+/)[0];

    if (!expectedHash) {
      throw new Error(`Checksum not found for ${nodeDownload}`);
    }
    if (!(await verifySha256(assetPath, expectedHash))) {
      throw new Error('Node checksum verification failed');
    }
    console.log('  Checksum verified ✓');

    const extractDir = join(tempDir, 'extract');
    mkdirSync(extractDir, { recursive: true });

    if (nodeDownload.endsWith('.zip')) {
      await $`powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -LiteralPath '${assetPath}' -DestinationPath '${extractDir}' -Force"`;
    } else {
      await $`tar -xzf ${assetPath} -C ${extractDir}`;
    }

    // The archive has one root directory: `bin/node` on Unix, `node.exe` at the root on Windows.
    const archiveRoot = nodeDownload.replace(/\.(tar\.gz|zip)$/, '');
    const extracted = platform === 'win32'
      ? join(extractDir, archiveRoot, nodeBinary)
      : join(extractDir, archiveRoot, 'bin', nodeBinary);

    if (!existsSync(extracted)) {
      throw new Error(`Unable to locate ${nodeBinary} in extracted archive at ${extracted}`);
    }

    copyFileSync(extracted, targetPath);
    if (platform !== 'win32') {
      await $`chmod +x ${targetPath}`.quiet();
    }

    console.log(`  Node installed to ${targetPath} ✓`);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

/**
 * Where staged adb lives under `resources/bin`.
 *
 * macOS carries one universal binary, so its directory is just `darwin`; the Windows and Linux
 * packages this build ships are x64. `android-adb.ts` resolves `bin/<platform>-<arch>` first and
 * `bin/<platform>` second, and `electron-builder.yml` copies to exactly these directory names.
 */
export function getAdbPlatformDir(platform: Platform): string {
  return platform === 'darwin' ? 'darwin' : `${platform}-x64`;
}

/** The files that make adb runnable on a platform, copied out of `platform-tools`. */
const ADB_FILE_NAMES: Record<Platform, readonly string[]> = {
  darwin: ['adb', 'NOTICE.txt'],
  linux: ['adb', 'NOTICE.txt'],
  win32: ['adb.exe', 'AdbWinApi.dll', 'AdbWinUsbApi.dll', 'NOTICE.txt'],
};

/**
 * platform-tools is host-specific, so a cross-build downloads the *target's* archive.
 *
 * Google publishes no checksum next to this stable URL (the checksums live in the repository XML,
 * which changes with every release), so unlike Bun/Python there is nothing to verify against. A local
 * SDK copy is preferred whenever this build runs on the platform it packages.
 */
const ADB_PLATFORM_TOOLS_URL: Record<Platform, string> = {
  darwin: 'https://dl.google.com/android/repository/platform-tools-latest-darwin.zip',
  linux: 'https://dl.google.com/android/repository/platform-tools-latest-linux.zip',
  win32: 'https://dl.google.com/android/repository/platform-tools-latest-windows.zip',
};

/** The host's own platform-tools directory, or `null` when this machine has no adb. */
function hostAdbDir(): string | null {
  const override = process.env.ANDROID_ADB_PATH;
  if (override && existsSync(override)) return dirname(override);

  const exe = process.platform === 'win32' ? 'adb.exe' : 'adb';
  try {
    const found = execSync(process.platform === 'win32' ? 'where adb' : 'which adb', {
      encoding: 'utf8',
    })
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean);
    if (found && existsSync(found)) return dirname(found);
  } catch {
    // No adb on PATH is normal; the SDK candidates below are the next answer.
  }

  const roots = [
    process.env.ANDROID_SDK_ROOT,
    process.env.ANDROID_HOME,
    join(homedir(), 'AppData', 'Local', 'Android', 'Sdk'),
    join(homedir(), 'Library', 'Android', 'sdk'),
    join(homedir(), 'Android', 'Sdk'),
  ].filter((root): root is string => Boolean(root));

  for (const root of roots) {
    const dir = join(root, 'platform-tools');
    if (existsSync(join(dir, exe))) return dir;
  }
  return null;
}

/** Copy the runnable pieces of `platform-tools` from one directory to another. */
function copyAdbFiles(sourceDir: string, targetDir: string, platform: Platform): string | null {
  const adbName = platform === 'win32' ? 'adb.exe' : 'adb';
  let copied: string | null = null;
  for (const name of ADB_FILE_NAMES[platform]) {
    const source = join(sourceDir, name);
    if (!existsSync(source)) continue;
    const target = join(targetDir, name);
    copyFileSync(source, target);
    if (name === adbName) copied = target;
  }
  return copied;
}

/**
 * Stage adb into `resources/bin/<platform>` so the packaged app can reach a phone.
 *
 * Skipped when already staged, which is what makes a local release build offline after the first
 * run. `electron-builder` only logs a missing `extraResources` source, so a package without adb
 * would otherwise be built and the failure discovered when someone opens the phone pane.
 */
export async function stageAdb(config: BuildConfig): Promise<void> {
  const { platform, electronDir } = config;
  const adbName = platform === 'win32' ? 'adb.exe' : 'adb';
  const targetDir = join(electronDir, 'resources', 'bin', getAdbPlatformDir(platform));
  const targetPath = join(targetDir, adbName);

  if (existsSync(targetPath)) {
    console.log(`adb already present at ${targetPath}`);
    return;
  }

  const hostPlatform: Platform =
    process.platform === 'darwin' ? 'darwin' : process.platform === 'win32' ? 'win32' : 'linux';

  if (platform === hostPlatform) {
    const local = hostAdbDir();
    if (local) {
      mkdirSync(targetDir, { recursive: true });
      copyAdbFiles(local, targetDir, platform);
      console.log(`✓ adb staged from ${local} — ${targetPath}`);
      return;
    }
  }

  console.log(`Downloading Android platform-tools for ${platform}...`);
  const tempDir = join(electronDir, '.adb-download-temp');
  rmSync(tempDir, { recursive: true, force: true });
  mkdirSync(tempDir, { recursive: true });

  try {
    const url = ADB_PLATFORM_TOOLS_URL[platform];
    const zipPath = join(tempDir, 'platform-tools.zip');
    const extractDir = join(tempDir, 'extract');
    mkdirSync(extractDir, { recursive: true });

    console.log(`  Downloading ${url}...`);
    await $`curl -fsSL --retry 3 --retry-delay 2 -o ${zipPath} ${url}`;

    console.log('  Extracting...');
    if (process.platform === 'win32') {
      await $`powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -LiteralPath '${zipPath}' -DestinationPath '${extractDir}' -Force"`;
    } else {
      await $`unzip -o ${zipPath} -d ${extractDir}`.quiet();
    }

    const extracted = findFileRecursive(extractDir, adbName);
    if (!extracted) {
      throw new Error(`Unable to locate ${adbName} in ${url}`);
    }

    mkdirSync(targetDir, { recursive: true });
    copyAdbFiles(dirname(extracted), targetDir, platform);
    if (platform !== 'win32' && process.platform !== 'win32') {
      await $`chmod +x ${targetPath}`.quiet();
    }
    console.log(`✓ adb installed to ${targetPath}`);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

/**
 * Clean previous build artifacts
 */
export function cleanBuildArtifacts(config: BuildConfig): void {
  const { electronDir } = config;

  console.log('Cleaning previous builds...');

  const foldersToClean = [
    join(electronDir, 'vendor'),
    join(electronDir, 'node_modules', '@anthropic-ai'),
    join(electronDir, 'packages'),
    join(electronDir, 'release'),
  ];

  for (const folder of foldersToClean) {
    if (existsSync(folder)) {
      rmSync(folder, { recursive: true, force: true });
    }
  }
}

/**
 * Install dependencies
 * On Windows, uses hoisted linker to avoid .bun symlink directory
 */
export async function installDependencies(config: BuildConfig): Promise<void> {
  const { rootDir, platform } = config;

  if (platform === 'win32') {
    // Use hoisted linker on Windows - Bun's default isolated mode creates
    // node_modules/.bun/ with symlinks that esbuild can't traverse on Windows
    // ("Access is denied" errors with junction points)
    // Hoisted mode creates flat npm-style node_modules without .bun
    console.log('Installing dependencies (Windows hoisted mode)...');
    await $`cd ${rootDir} && bun install --linker=hoisted`.quiet();
  } else {
    console.log('Installing dependencies...');
    await $`cd ${rootDir} && bun install`.quiet();
  }
}

/**
 * Per-platform optional-dep package name for the native `claude` binary.
 * Since SDK 0.2.113 the SDK ships only `sdk.mjs` + types; the native CLI
 * lives in a per-arch sibling package (`@anthropic-ai/claude-agent-sdk-{platform}-{arch}`).
 */
function platformBinaryPkg(config: BuildConfig): string {
  const { platform, arch } = config;
  if (platform === 'darwin') return `claude-agent-sdk-darwin-${arch}`;
  if (platform === 'win32') return `claude-agent-sdk-win32-${arch}`;
  if (platform === 'linux') return `claude-agent-sdk-linux-${arch}`;
  throw new Error(`Unsupported platform for SDK binary lookup: ${platform}`);
}

function nativeBinaryName(config: BuildConfig): string {
  return config.platform === 'win32' ? 'claude.exe' : 'claude';
}

/**
 * Copy SDK from root node_modules:
 *   1. The thin core (`claude-agent-sdk`) — universal sdk.mjs + types.
 *   2. The matching arch's binary package, staged at the stable alias
 *      `claude-agent-sdk-binary/` so electron-builder.yml stays arch-agnostic
 *      and the runtime resolver finds the binary regardless of host arch.
 */
export function copySDK(config: BuildConfig): void {
  const { rootDir, electronDir } = config;
  const sdkScope = join(electronDir, 'node_modules', '@anthropic-ai');

  const sdkSource = join(rootDir, 'node_modules', '@anthropic-ai', 'claude-agent-sdk');
  const sdkDest = join(sdkScope, 'claude-agent-sdk');

  if (!existsSync(sdkSource)) {
    throw new Error(`SDK core not found at ${sdkSource}. Run 'bun install' first.`);
  }

  console.log('Copying SDK core...');
  mkdirSync(sdkScope, { recursive: true });
  if (existsSync(sdkDest)) {
    rmSync(sdkDest, { recursive: true, force: true });
  }
  cpSync(sdkSource, sdkDest, { recursive: true, dereference: true });

  const pkg = platformBinaryPkg(config);
  const binSource = join(rootDir, 'node_modules', '@anthropic-ai', pkg);
  if (!existsSync(binSource)) {
    throw new Error(
      `SDK native binary package not found at ${binSource}. ` +
      `For cross-arch builds run \`npm pack @anthropic-ai/${pkg}@<sdk-version>\` ` +
      `to fetch it, or use the platform build script (build-dmg.sh / build-linux.sh / build-win.ps1) ` +
      `which handles the cross-fetch automatically.`,
    );
  }

  const aliasDest = join(sdkScope, 'claude-agent-sdk-binary');
  console.log(`Staging SDK native binary (${pkg}) as claude-agent-sdk-binary alias...`);
  if (existsSync(aliasDest)) {
    rmSync(aliasDest, { recursive: true, force: true });
  }
  cpSync(binSource, aliasDest, { recursive: true, dereference: true });
}

/**
 * Verify the native binary was copied correctly (real file, expected size).
 * Since SDK 0.2.113 the binary is ~210 MB; anything under 50 MB is suspect.
 */
export function verifySDKCopy(config: BuildConfig): void {
  const { electronDir } = config;
  const binaryPath = join(
    electronDir,
    'node_modules', '@anthropic-ai', 'claude-agent-sdk-binary',
    nativeBinaryName(config),
  );

  if (!existsSync(binaryPath)) {
    throw new Error(`SDK verification failed: native binary not found at ${binaryPath}`);
  }

  const stats = lstatSync(binaryPath);
  if (stats.isSymbolicLink()) {
    throw new Error('SDK verification failed: native binary is a symlink (should be real file)');
  }

  const size = stats.size;
  if (size < 50_000_000) {
    throw new Error(`SDK verification failed: native binary too small (${size} bytes, expected ~210 MB)`);
  }

  console.log(`  SDK copy verified: native binary is ${(size / 1024 / 1024).toFixed(1)} MB`);
}

/**
 * Copy @vscode/ripgrep into the staged node_modules. Replaces the previous
 * `vendor/ripgrep/<platform>/rg` shipped by the SDK before 0.2.113.
 */
export function copyRipgrep(config: BuildConfig): void {
  const { rootDir, electronDir } = config;
  const rgSource = join(rootDir, 'node_modules', '@vscode', 'ripgrep');
  const binaryName = config.platform === 'win32' ? 'rg.exe' : 'rg';
  const rgBinary = join(rgSource, 'bin', binaryName);

  if (!existsSync(rgSource) || !existsSync(rgBinary)) {
    throw new Error(
      `@vscode/ripgrep not installed or postinstall did not run. ` +
      `Run 'bun install' and 'bun pm trust @vscode/ripgrep'.`,
    );
  }

  const rgScope = join(electronDir, 'node_modules', '@vscode');
  const rgDest = join(rgScope, 'ripgrep');
  console.log('Copying @vscode/ripgrep...');
  mkdirSync(rgScope, { recursive: true });
  if (existsSync(rgDest)) {
    rmSync(rgDest, { recursive: true, force: true });
  }
  cpSync(rgSource, rgDest, { recursive: true, dereference: true });
}

/**
 * Copy network interceptor source files (Anthropic — runs under Bun via --preload)
 */
export function copyInterceptor(config: BuildConfig): void {
  const { rootDir, electronDir } = config;

  const sharedSrcDir = join('packages', 'shared', 'src');
  const sourceDir = join(rootDir, sharedSrcDir);
  const destDir = join(electronDir, sharedSrcDir);

  const interceptorSource = join(sourceDir, 'unified-network-interceptor.ts');
  if (!existsSync(interceptorSource)) {
    throw new Error(`Interceptor not found at ${interceptorSource}`);
  }

  console.log('Copying interceptor...');
  mkdirSync(destDir, { recursive: true });
  copyFileSync(interceptorSource, join(destDir, 'unified-network-interceptor.ts'));

  // Also copy shared infrastructure (imported by unified-network-interceptor.ts at runtime)
  const commonSource = join(sourceDir, 'interceptor-common.ts');
  if (existsSync(commonSource)) {
    copyFileSync(commonSource, join(destDir, 'interceptor-common.ts'));
  }

  // Copy request utilities (imported by unified-network-interceptor.ts)
  const requestUtilsSource = join(sourceDir, 'interceptor-request-utils.ts');
  if (existsSync(requestUtilsSource)) {
    copyFileSync(requestUtilsSource, join(destDir, 'interceptor-request-utils.ts'));
  }

  // Copy feature flags (imported by unified-network-interceptor.ts for fast mode / source templates)
  const featureFlagsSource = join(sourceDir, 'feature-flags.ts');
  if (existsSync(featureFlagsSource)) {
    copyFileSync(featureFlagsSource, join(destDir, 'feature-flags.ts'));
  }
}

/**
 * Verify the unified interceptor CJS bundle exists (runs under Node.js via --require)
 * Built by `bun run build:interceptor` into apps/electron/dist/
 */
export function copyInterceptorBundle(config: BuildConfig): void {
  const { electronDir } = config;

  const source = join(electronDir, 'dist', 'interceptor.cjs');
  if (!existsSync(source)) {
    console.warn('Warning: Interceptor bundle not found at', source, '— tool metadata will be unavailable for Pi sessions');
    return;
  }

  // Already in dist/ which is included in the packaged app — just verify it exists
  console.log('Interceptor bundle verified at:', source);
}

/**
 * Map our Platform type to koffi's directory naming convention.
 * koffi uses: darwin_arm64, darwin_x64, linux_x64, win32_x64, etc.
 */
function koffiPlatformDir(platform: Platform, arch: Arch): string {
  return `${platform}_${arch}`;
}

/**
 * Copy Pi Agent Server to packaged app resources.
 *
 * The bun build uses --external koffi so the bare import resolves through
 * node_modules at runtime. We copy the koffi npm package next to index.js
 * with only the target platform's native binary (~4MB instead of ~80MB).
 */
export function copyPiAgentServer(config: BuildConfig): void {
  const { rootDir, electronDir, platform, arch } = config;

  const piSourceDir = join(rootDir, 'packages', 'pi-agent-server', 'dist');
  const piDestDir = join(electronDir, 'resources', 'pi-agent-server');

  if (!existsSync(join(piSourceDir, 'index.js'))) {
    console.warn(`Warning: Pi agent server not found at ${piSourceDir}/index.js. Pi SDK sessions will not work.`);
    return;
  }

  console.log('Copying Pi Agent Server...');
  mkdirSync(piDestDir, { recursive: true });

  // 1. Copy index.js
  copyFileSync(join(piSourceDir, 'index.js'), join(piDestDir, 'index.js'));

  // 2. Copy koffi npm package (external import, resolved via node_modules at runtime)
  const koffiSource = join(rootDir, 'node_modules', 'koffi');

  if (!existsSync(koffiSource)) {
    console.warn('  Warning: koffi not found in node_modules. Pi SDK sessions may not work.');
    return;
  }

  const koffiDest = join(piDestDir, 'node_modules', 'koffi');
  mkdirSync(koffiDest, { recursive: true });

  // Copy koffi JS files
  for (const entry of ['package.json', 'index.js', 'indirect.js', 'index.d.ts', 'lib']) {
    const src = join(koffiSource, entry);
    if (existsSync(src)) {
      cpSync(src, join(koffiDest, entry), { recursive: true });
    }
  }

  // Copy only the target platform's native binary
  const targetDir = koffiPlatformDir(platform, arch);
  const nativeSrc = join(koffiSource, 'build', 'koffi', targetDir);
  const nativeDest = join(koffiDest, 'build', 'koffi', targetDir);

  if (existsSync(nativeSrc)) {
    mkdirSync(nativeDest, { recursive: true });
    cpSync(nativeSrc, nativeDest, { recursive: true });
    const size = lstatSync(join(nativeSrc, readdirSync(nativeSrc)[0])).size;
    console.log(`  Copied index.js + koffi/${targetDir} (${(size / 1024 / 1024).toFixed(1)}MB)`);
  } else {
    console.warn(`  Warning: koffi native binary not found for ${targetDir}`);
    cpSync(join(koffiSource, 'build'), join(koffiDest, 'build'), { recursive: true });
    console.log('  Copied index.js + koffi (all platforms as fallback)');
  }
}

/**
 * Build the Pi agent server subprocess.
 * Shared across all platforms to avoid drift.
 */
export function buildSubprocessServers(config: BuildConfig): void {
  const { rootDir } = config;

  const piDir = join(rootDir, 'packages', 'pi-agent-server');
  const piOut = join(piDir, 'dist', 'index.js');

  console.log('Building Pi agent server...');

  // Both hosts run the Pi subprocess on Node — the desktop on Electron's Node, the hub on its
  // bundled one — so this is one artifact, not two. `--format=esm` is required, not stylistic:
  // the Pi SDK is ESM-only and reads `import.meta.url` while it initializes
  // (`pi-coding-agent/dist/config.js`), which esbuild empties in a CJS bundle
  // ("import.meta is not available with the cjs output format").
  // koffi is marked external because it's a native N-API module — bun can't inline .node binaries
  // and inlining its JS breaks the native binary resolution paths.
  // electron / electron-log are Electron-main-only: every caller treats them as absent, so
  // bundling them can only inline a build-machine __dirname.
  // `@silvia-odwyer/photon-node` is external for the same reason: it reads its wasm relative to
  // its own directory, which only exists as a real package. `stagePiSubprocess` ships it.
  // Optional: skip if package directory is missing (e.g., not synced to OSS).
  if (existsSync(join(piDir, 'src'))) {
    mkdirSync(join(piDir, 'dist'), { recursive: true });
    execSync(
      `bun build ${join(piDir, 'src', 'index.ts')} --outdir ${join(piDir, 'dist')} --target node --format esm --minify --keep-names --external koffi --external electron --external electron-log --external @silvia-odwyer/photon-node`,
      { cwd: rootDir, stdio: 'inherit', shell: true }
    );
    if (!existsSync(piOut)) {
      throw new Error(`Pi agent server output not found at ${piOut}`);
    }
  } else {
    console.warn('Warning: Pi agent server package not found. Pi SDK sessions will not work.');
  }
}

/**
 * Build the WhatsApp worker subprocess (Baileys + Node runtime bundle).
 * Output ships as an extraResource at resources/messaging-whatsapp-worker/worker.cjs
 * and is spawned by WhatsAppAdapter. See electron-builder.yml `extraResources`.
 */
export function buildWhatsAppWorker(config: BuildConfig): void {
  const { rootDir } = config;
  const workerOut = join(rootDir, 'packages', 'messaging-whatsapp-worker', 'dist', 'worker.cjs');

  console.log('Building WhatsApp worker...');

  execSync('bun run build:wa-worker', { cwd: rootDir, stdio: 'inherit', shell: true });

  if (!existsSync(workerOut)) {
    throw new Error(`WhatsApp worker output not found at ${workerOut}`);
  }
}

/**
 * Verify the Pi agent server is present in packaged resources.
 */
export function verifySubprocessServersExist(config: BuildConfig): void {
  const { electronDir } = config;

  const piPath = join(electronDir, 'resources', 'pi-agent-server', 'index.js');

  if (!existsSync(piPath)) {
    console.warn(`Warning: Pi agent server not found at ${piPath}. Pi SDK sessions will not work.`);
  }
}

/**
 * Build the Electron app (main, preload, renderer)
 */
export async function buildElectronApp(config: BuildConfig): Promise<void> {
  const { rootDir } = config;

  console.log('Building Electron app...');
  await $`cd ${rootDir} && bun run electron:build`;
}

/**
 * Create manifest.json for upload
 */
export async function createManifest(config: BuildConfig): Promise<string> {
  const { rootDir, electronDir } = config;

  const packageJson = await Bun.file(join(electronDir, 'package.json')).json();
  const version = packageJson.version;

  const uploadDir = join(rootDir, '.build', 'upload');
  mkdirSync(uploadDir, { recursive: true });

  const manifestPath = join(uploadDir, 'manifest.json');
  await Bun.write(manifestPath, JSON.stringify({ version }, null, 2));

  console.log(`Created manifest.json (version: ${version})`);
  return version;
}

/**
 * Upload to S3
 */
export async function uploadToS3(config: BuildConfig): Promise<void> {
  const { rootDir, upload, uploadLatest, uploadScript } = config;

  if (!upload) return;

  // Check for required env vars
  const required = [
    'S3_VERSIONS_BUCKET_ENDPOINT',
    'S3_VERSIONS_BUCKET_ACCESS_KEY_ID',
    'S3_VERSIONS_BUCKET_SECRET_ACCESS_KEY',
  ];

  const missing = required.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing S3 credentials: ${missing.join(', ')}`);
  }

  console.log('\n=== Uploading to S3 ===');

  const flags = ['--electron'];
  if (uploadLatest) flags.push('--latest');
  if (uploadScript) flags.push('--script');

  await $`cd ${rootDir} && bun run scripts/upload.ts ${flags}`;

  console.log('Upload complete ✓');
}

/**
 * Load environment variables from .env file
 */
export async function loadEnvFile(config: BuildConfig): Promise<void> {
  const envPath = join(config.rootDir, '.env');

  if (existsSync(envPath)) {
    const content = await Bun.file(envPath).text();
    for (const line of content.split('\n')) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith('#')) {
        const [key, ...valueParts] = trimmed.split('=');
        if (key && valueParts.length > 0) {
          const value = valueParts.join('=').replace(/^["']|["']$/g, '');
          process.env[key] = value;
        }
      }
    }
  }
}

/**
 * Get output artifact name for a platform/arch
 */
export function getArtifactName(platform: Platform, arch: Arch): string {
  switch (platform) {
    case 'darwin':
      return `Craft-Agents-${arch}.dmg`;
    case 'win32':
      return `Craft-Agents-${arch}.exe`;
    case 'linux':
      return `Craft-Agents-${arch}.AppImage`;
  }
}
