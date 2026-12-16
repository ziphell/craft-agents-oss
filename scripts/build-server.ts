#!/usr/bin/env bun
/**
 * Build script for standalone Craft Agent server.
 *
 * Assembles a self-contained distribution directory with all runtime
 * dependencies, resources, and platform-specific binaries.
 *
 * Usage:
 *   bun run scripts/build-server.ts
 *   bun run scripts/build-server.ts --platform=linux --arch=x64
 *   bun run scripts/build-server.ts --platform=linux --arch=arm64 --compress
 *
 * Options:
 *   --platform       Target platform: darwin, linux (default: current)
 *   --arch           Target architecture: x64, arm64 (default: current)
 *   --output         Output directory (default: dist/server)
 *   --compress       Create .tar.gz archive after assembly
 *   --skip-download  Skip Bun/Python downloads (use existing if present)
 *   --help           Show help
 */

process.on('uncaughtException', (error) => {
  console.error('\n  Build failed (uncaught):', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('\n  Build failed (unhandled):', reason);
  process.exit(1);
});

import { parseArgs } from 'util';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import {
  existsSync,
  mkdirSync,
  rmSync,
  copyFileSync,
  cpSync,
  lstatSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  chmodSync,
  symlinkSync,
} from 'fs';
import { $ } from 'bun';
import {
  type Platform,
  type Arch,
  type BuildConfig,
  BUN_VERSION,
  PYTHON_VERSION,
  NODE_VERSION,
  downloadBun,
  downloadPython,
  downloadNode,
  buildSubprocessServers,
  getPlatformKey,
} from './build/common';
import { buildInterceptorBundle, stagePiSubprocess, PI_SERVER_DIRNAME } from './build/pi-subprocess';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type ServerPlatform = 'darwin' | 'linux';

interface ServerBuildConfig {
  platform: ServerPlatform;
  arch: Arch;
  rootDir: string;
  electronDir: string;  // Source of resources
  outputDir: string;
  compress: boolean;
  skipDownload: boolean;
  version: string;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function showHelp(): void {
  console.log(`
Standalone server build script for Craft Agent

Usage:
  bun run scripts/build-server.ts [options]

Options:
  --platform=<platform>  Target platform: darwin, linux
                         (default: ${process.platform})
  --arch=<arch>          Target architecture: x64, arm64
                         (default: ${process.arch === 'arm64' ? 'arm64' : 'x64'})
  --output=<path>        Output directory (default: dist/server)
  --compress             Create .tar.gz after assembly
  --skip-download        Reuse existing Bun/Python binaries
  --assets-only          Stage resources/ only, then stop (no Bun/Python download, no bundles)
  --help                 Show this help message

Examples:
  # Build for current platform
  bun run scripts/build-server.ts

  # Build Linux x64 tarball
  bun run scripts/build-server.ts --platform=linux --arch=x64 --compress

  # Build Linux ARM64 tarball
  bun run scripts/build-server.ts --platform=linux --arch=arm64 --compress
`);
}

// ---------------------------------------------------------------------------
// Resource assembly
// ---------------------------------------------------------------------------

/** What a binary is, as far as packaging cares: container format and CPU. */
function describeBinary(file: string): { format: 'elf' | 'macho' | 'pe' | 'unknown'; arch: string } {
  let head: Buffer;
  try {
    head = readFileSync(file).subarray(0, 20);
  } catch {
    return { format: 'unknown', arch: 'unknown' };
  }
  if (head[0] === 0x7f && head[1] === 0x45 && head[2] === 0x4c && head[3] === 0x46) {
    const machine = head.readUInt16LE(18);
    const arch = machine === 0x3e ? 'x64' : machine === 0xb7 ? 'arm64' : `machine-0x${machine.toString(16)}`;
    return { format: 'elf', arch };
  }
  if (head[0] === 0xcf && head[1] === 0xfa && head[2] === 0xed && head[3] === 0xfe) {
    // cputype at offset 4: CPU_TYPE_ARM64 = 0x0100000c
    return { format: 'macho', arch: head.readUInt32LE(4) === 0x0100000c ? 'arm64' : 'x64' };
  }
  if (head[0] === 0x4d && head[1] === 0x5a) return { format: 'pe', arch: 'unknown' };
  return { format: 'unknown', arch: 'unknown' };
}

function assembleResources(config: ServerBuildConfig): void {
  const { electronDir, outputDir, platform, arch } = config;
  const srcResources = join(electronDir, 'resources');
  const destResources = join(outputDir, 'resources');

  console.log('  Copying docs, themes, permissions, tool-icons...');
  // `drawio` is fetched rather than committed; when it is present the web UI's editor is
  // served from the server's own `/drawio/` (see server-core/webui/drawio.ts), so it travels
  // with the rest of the resources. Absent, the editor reports itself as not installed.
  //
  // `models` carries the Silero VAD model (~1.8 MB) that local speech recognition uses to split a
  // recording on silence. Without it transcription still works, but the whole file is one chunk.
  for (const dir of ['docs', 'themes', 'permissions', 'tool-icons', 'drawio', 'xmind', 'models']) {
    const src = join(srcResources, dir);
    if (existsSync(src)) {
      cpSync(src, join(destResources, dir), { recursive: true });
    }
  }

  /**
   * The office feature is not a desktop-only feature: the hub serves the editors at `/office/` on its
   * own origin (`server-core/handlers/rpc/office.ts`), and the agent's document tools (`docx_tool` and friends) spawn
   * `resources/cli/genoffice.cjs` through whichever runtime the host runs on (`Bun` here).
   *
   * Two of these carry their own `node_modules` — `office-engine` (jszip, pdf-lib, pdfium.wasm) and
   * `cli` (jsdom, for Word/Markdown documents). Both are build artifacts rather than installs, which
   * is why `.dockerignore` makes an exception for exactly those two paths.
   */
  console.log('  Copying the office editors, the engine and the command line...');
  for (const dir of ['office', 'office-engine', 'cli']) {
    const src = join(srcResources, dir);
    if (existsSync(src)) {
      cpSync(src, join(destResources, dir), { recursive: true });
    } else {
      console.warn(
        `  ⚠ ${dir} is not built — documents will not open on this server.\n` +
          `    bun scripts/build-office-assets.ts${dir === 'office-engine' ? ' && bun scripts/build-office-engine.ts' : ''}`,
      );
    }
  }

  /**
   * The workbook sidecar, for the **target** platform and architecture, not the build host's.
   *
   * `office-native` holds one binary per platform and `workbook.ts` looks for a fixed name
   * (`xlsx-sidecar`, or `xlsx-sidecar.exe` on Windows), so whatever the checkout holds is what every
   * package would get. Copying it blindly is how an amd64 hub ends up with an `Exec format error` at
   * the first workbook open — a failure that appears in production instead of at build time. So the
   * file is inspected before it is staged: ELF vs Mach-O, and x86-64 vs arm64 inside an ELF.
   *
   * GenOffice publishes a Linux **amd64** build only (`.AppImage`, `amd64.deb`, `x86_64.rpm`), so an
   * arm64 hub has no prebuilt to take; cargo is the only route there.
   */
  const sidecarName = 'xlsx-sidecar';
  const sidecarSrc = join(srcResources, 'office-native', sidecarName);
  const wantedArch = arch === 'arm64' ? 'arm64' : 'x64';
  const wantedFormat = platform === 'darwin' ? 'macho' : 'elf';
  if (!existsSync(sidecarSrc)) {
    console.warn(
      `  ⚠ office-native/${sidecarName} is missing — this server cannot open a .xlsx (reading formulas,\n` +
        `    ranges, or a saved workbook relies on it). Take the ${platform}/${wantedArch} one from a\n` +
        `    GenOffice installer: bun scripts/build-office-native.ts --from <extracted installer>`,
    );
  } else {
    const found = describeBinary(sidecarSrc);
    const matches = found.format === wantedFormat && (found.format !== 'elf' || found.arch === wantedArch);
    if (!matches) {
      console.warn(
        `  ⚠ office-native/${sidecarName} is ${found.format}/${found.arch}, but this build targets\n` +
          `    ${platform}/${wantedArch}. Not staged — a wrong binary fails at the first workbook open\n` +
          `    with "Exec format error", not here. Provide the right one:\n` +
          `    bun scripts/build-office-native.ts --from <extracted installer>`,
      );
    } else {
      mkdirSync(join(destResources, 'office-native'), { recursive: true });
      const sidecarDest = join(destResources, 'office-native', sidecarName);
      copyFileSync(sidecarSrc, sidecarDest);
      // `copyFileSync` does not carry mode bits, and the host spawns this file directly.
      if (process.platform !== 'win32') chmodSync(sidecarDest, 0o755);
      console.log(`  Workbook sidecar staged (${sidecarName}, ${found.format}/${found.arch})`);
    }
  }

  // The command-line tools (Bun bundles + sharp/onnxruntime beside them) and their wrappers: the
  // hub's agent finds them by name the same way the desktop one does. `bun run build:cli-tools` is
  // what produces `cli-tools/dist`; a build without it ships the wrappers and no tools behind them,
  // so say so here rather than at the first agent call.
  const cliTools = join(srcResources, 'cli-tools', 'dist');
  if (existsSync(cliTools)) {
    // The bundles carry everything except the native packages, which resolve through
    // `node_modules` upward. A server already stages sharp for its own headless image work, so the
    // CLI must **not** bring a second copy: `/app/resources/cli-tools/dist/img-tool.mjs` walks up to
    // `/app/node_modules` and finds it. (A desktop package has no node_modules, which is why the
    // copy exists at all.) `onnxruntime-node`, used only by `img-tool text`, has no such upstream
    // copy — it ships with the CLI even when sharp is shared.
    const serverHasSharp = existsSync(join(outputDir, 'node_modules', 'sharp'));
    // `sherpa-onnx-node` and its per-platform package are already staged for the server itself, so
    // `asr-tool.mjs` resolves them by walking up to `/app/node_modules` — the same reason sharp is
    // shared instead of copied twice.
    const serverHasSherpa = existsSync(join(outputDir, 'node_modules', 'sherpa-onnx-node'));
    const cliDest = join(destResources, 'cli-tools', 'dist');
    mkdirSync(cliDest, { recursive: true });
    // Entry by entry rather than a filtered recursive copy: the only decision is “does this
    // directory bring `node_modules` with it”, and comparing one entry name says that without
    // depending on which separator the platform hands back.
    for (const entry of readdirSync(cliTools, { withFileTypes: true })) {
      if (entry.name === 'node_modules') {
        const modulesDest = join(cliDest, 'node_modules');
        mkdirSync(modulesDest, { recursive: true });
        for (const module of readdirSync(join(cliTools, 'node_modules'), { withFileTypes: true })) {
          if (serverHasSharp && (module.name === 'sharp' || module.name === '@img')) continue;
          if (serverHasSherpa && module.name.startsWith('sherpa-onnx-')) continue;
          cpSync(join(cliTools, 'node_modules', module.name), join(modulesDest, module.name), { recursive: true, force: true });
        }
        continue;
      }
      cpSync(join(cliTools, entry.name), join(cliDest, entry.name), { recursive: true, force: true });
    }
    console.log(
      `  Command-line tools staged (resources/cli-tools/dist${serverHasSharp ? ', sharp shared with the server' : ', sharp included'}${serverHasSherpa ? ', sherpa shared with the server' : ', sherpa included'}, onnxruntime included)`,
    );
  } else {
    console.warn('  ⚠ cli-tools are not built — run `bun run build:cli-tools` before packaging');
  }
  const wrappers = join(srcResources, 'bin');
  if (existsSync(wrappers)) {
    // The destination is created here rather than later: this loop runs before the block that used
    // to make it, and `copyFileSync` throws ENOENT when the parent directory is absent — which is
    // how a linux packaging run died on `bin/craft-agent` before it ever reached electron-builder.
    mkdirSync(join(destResources, 'bin'), { recursive: true });
    for (const entry of readdirSync(wrappers, { withFileTypes: true })) {
      if (entry.isDirectory()) continue;
      copyFileSync(join(wrappers, entry.name), join(destResources, 'bin', entry.name));
    }
  }

  // Config defaults
  const configDefaults = join(srcResources, 'config-defaults.json');
  if (existsSync(configDefaults)) {
    copyFileSync(configDefaults, join(destResources, 'config-defaults.json'));
  }

  // Python scripts (skip tests/)
  console.log('  Copying Python scripts...');
  const scriptsDir = join(srcResources, 'scripts');
  const destScripts = join(destResources, 'scripts');
  mkdirSync(destScripts, { recursive: true });
  if (existsSync(scriptsDir)) {
    for (const entry of readdirSync(scriptsDir)) {
      if (entry === 'tests') continue;
      const src = join(scriptsDir, entry);
      const stat = lstatSync(src);
      if (stat.isFile()) {
        copyFileSync(src, join(destScripts, entry));
      }
    }
  }

  // Shell wrappers for doc tools (not .cmd files — those are Windows-only)
  console.log('  Copying doc tool wrappers...');
  const binDir = join(destResources, 'bin');
  mkdirSync(binDir, { recursive: true });
  const srcBin = join(srcResources, 'bin');
  if (existsSync(srcBin)) {
    for (const entry of readdirSync(srcBin)) {
      const src = join(srcBin, entry);
      const stat = lstatSync(src);
      // Only copy files (not platform directories), skip .cmd
      if (stat.isFile() && !entry.endsWith('.cmd')) {
        copyFileSync(src, join(binDir, entry));
      }
    }
  }

}

// ---------------------------------------------------------------------------
// Pi subprocess and its runtime companions
// ---------------------------------------------------------------------------

/**
 * Stage everything the spawned `pi-agent-server` resolves at runtime.
 *
 * The generated entry script runs with `CRAFT_IS_PACKAGED=true`, so
 * `runtime-resolver.ts` derives two locations from the app root, and both have
 * to exist:
 *
 *   resources/pi-agent-server/index.js  (+ worker, package.json, node_modules/@silvia-odwyer)
 *   dist/interceptor.cjs
 *
 * Without the first group the server cannot run Pi sessions at all (and would
 * drop every image if it could); without the interceptor the subprocess still
 * starts but silently loses tool-metadata injection and API error capture.
 *
 * `buildSubprocessServers` produces the bundle; {@link stagePiSubprocess} moves it together
 * with everything it resolves at runtime. Both live in scripts/build/pi-subprocess.ts, the
 * same module the Electron build stages through.
 */
function stagePiRuntime(config: ServerBuildConfig): void {
  const { rootDir, outputDir } = config;
  const bundle = join(rootDir, 'packages', 'pi-agent-server', 'dist', 'index.js');

  if (!existsSync(bundle)) {
    console.warn(`  Warning: Pi agent server not found at ${bundle}. Pi SDK sessions will not work.`);
    return;
  }

  stagePiSubprocess({ bundle, destDir: join(outputDir, 'resources', PI_SERVER_DIRNAME) });
  console.log(`  Pi subprocess staged (resources/${PI_SERVER_DIRNAME}/ + worker + image codec)`);

  buildInterceptorBundle({ rootDir, outfile: join(outputDir, 'dist', 'interceptor.cjs') });
  console.log('  Interceptor bundle staged (dist/interceptor.cjs)');
}

// ---------------------------------------------------------------------------
// Python — the **script** runtime
//
// Not for the agent's tools: those are Bun bundles (`resources/cli-tools`,
// `bun run build:cli-tools`) and need nothing but Bun. Python is here because a
// person's own scripts run through it (`transform_data`, an automation script).
// The server builds its app-level venv from this bundled interpreter at startup,
// so nothing is downloaded on the server's machine.
// ---------------------------------------------------------------------------

function directorySizeBytes(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) total += directorySizeBytes(full);
    else total += lstatSync(full).size;
  }
  return total;
}

async function downloadPythonForServer(config: ServerBuildConfig): Promise<void> {
  const { platform, arch, outputDir, skipDownload } = config;
  const platformKey = getPlatformKey(platform, arch);
  const binName = platform === 'win32' ? 'python.exe' : 'python3';
  const destDir = join(outputDir, 'resources', 'python', platformKey);

  if (skipDownload && existsSync(join(destDir, binName))) {
    console.log('  Python already present, skipping download');
    return;
  }

  // Use common.ts downloadPython which writes to electronDir/resources/python/<platform-arch>/
  const electronPythonDir = join(config.electronDir, 'resources', 'python', platformKey);
  const electronPython = join(electronPythonDir, binName);

  if (!existsSync(electronPython)) {
    const buildConfig: BuildConfig = {
      platform,
      arch,
      upload: false,
      uploadLatest: false,
      uploadScript: false,
      rootDir: config.rootDir,
      electronDir: config.electronDir,
    };
    await downloadPython(buildConfig);
  }

  if (!existsSync(join(electronPythonDir, binName))) {
    throw new Error(`Python interpreter not found after download at ${electronPythonDir}`);
  }

  rmSync(destDir, { recursive: true, force: true });
  mkdirSync(dirname(destDir), { recursive: true });
  cpSync(electronPythonDir, destDir, { recursive: true });
  if (platform !== 'win32' && process.platform !== 'win32') {
    await $`chmod a+x ${join(destDir, 'bin', 'python3')}`.quiet();
  }
  console.log(`  Python installed (${(directorySizeBytes(destDir) / 1024 / 1024).toFixed(1)} MB)`);
}

// ---------------------------------------------------------------------------
// Bun runtime — download into output dir
// ---------------------------------------------------------------------------

async function downloadBunForServer(config: ServerBuildConfig): Promise<void> {
  const { platform, arch, outputDir, skipDownload } = config;
  const runtimeDir = join(outputDir, 'vendor', 'bun');
  const bunDest = join(runtimeDir, 'bun');

  if (skipDownload && existsSync(bunDest)) {
    console.log('  Bun already present, skipping download');
    return;
  }

  // Reuse the copy downloaded for the Electron build. `bunDest` lives in the output
  // directory, which is wiped at the start of every run, so it can never act as the
  // cache — without this each package run re-downloaded and re-verified ~35 MB.
  // The cached file is checked against the target platform/arch: a linux-x64 Bun
  // must not be copied into a darwin build.
  const electronBunPath = join(config.electronDir, 'vendor', 'bun', 'bun');
  const wantedFormat = platform === 'darwin' ? 'macho' : 'elf';
  const cached = existsSync(electronBunPath) ? describeBinary(electronBunPath) : null;
  if (cached && cached.format === wantedFormat && cached.arch === arch) {
    console.log(`  Using cached Bun (${platform}-${arch})`);
  } else {
    const buildConfig: BuildConfig = {
      platform,
      arch,
      upload: false,
      uploadLatest: false,
      uploadScript: false,
      rootDir: config.rootDir,
      electronDir: config.electronDir,
    };
    await downloadBun(buildConfig);
  }

  if (!existsSync(electronBunPath)) {
    throw new Error(`Bun binary not found after download at ${electronBunPath}`);
  }

  mkdirSync(runtimeDir, { recursive: true });
  copyFileSync(electronBunPath, bunDest);
  await $`chmod +x ${bunDest}`.quiet();
  console.log(`  Bun runtime installed (${(lstatSync(bunDest).size / 1024 / 1024).toFixed(1)} MB)`);
}

// ---------------------------------------------------------------------------
// Node runtime — the runtime every child process uses
//
// The hub itself still runs on Bun. Node travels with it because the Pi bundle is built with
// `--target node`, and a Node-target bundle does not run on Bun (its inlined undici trips over
// Bun's webidl); the command-line tools and a person's own scripts are spawned as Node
// processes for the same reason.
// ---------------------------------------------------------------------------

async function stageNodeForServer(config: ServerBuildConfig): Promise<void> {
  const { platform, arch, outputDir, skipDownload } = config;
  const destDir = join(outputDir, 'vendor', 'node', 'bin');
  const dest = join(destDir, 'node');

  if (skipDownload && existsSync(dest)) {
    console.log('  Node already present, skipping download');
    return;
  }

  // There is no cached Node to borrow from the Electron build — the desktop runs on its own
  // Electron binary — so a cross-arch build downloads the target's archive: the host binary is
  // the wrong platform, and that mistake only surfaces on the deployed machine as "Exec format
  // error".
  const cached = join(config.electronDir, 'vendor', 'node', getPlatformKey(platform, arch), 'node');

  if (!existsSync(cached)) {
    const buildConfig: BuildConfig = {
      platform,
      arch,
      upload: false,
      uploadLatest: false,
      uploadScript: false,
      rootDir: config.rootDir,
      electronDir: config.electronDir,
    };
    await downloadNode(buildConfig);
  }

  if (!existsSync(cached)) {
    throw new Error(`Node binary not found after download at ${cached}`);
  }

  mkdirSync(destDir, { recursive: true });
  copyFileSync(cached, dest);
  await $`chmod +x ${dest}`.quiet();
  console.log(`  Node runtime installed (${(lstatSync(dest).size / 1024 / 1024).toFixed(1)} MB)`);
}

// ---------------------------------------------------------------------------
// Production node_modules
// ---------------------------------------------------------------------------

/**
 * Recursively resolve and copy a package and its entire dependency tree.
 * Reads each package's package.json to discover transitive deps.
 */
function copyDependencyTree(
  dep: string,
  srcModules: string,
  destModules: string,
  visited: Set<string>,
): void {
  if (visited.has(dep)) return;
  visited.add(dep);

  const src = join(srcModules, dep);
  if (!existsSync(src)) return;

  // Ensure scope directory exists
  if (dep.startsWith('@')) {
    const scope = dep.split('/')[0]!;
    mkdirSync(join(destModules, scope), { recursive: true });
  }

  const dest = join(destModules, dep);
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(src, dest, { recursive: true, dereference: true });

  // Recurse into dependencies
  const pkgPath = join(src, 'package.json');
  if (existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
      for (const childDep of Object.keys(pkg.dependencies || {})) {
        copyDependencyTree(childDep, srcModules, destModules, visited);
      }
    } catch {
      // Skip if package.json is malformed
    }
  }
}

/**
 * Scan all .ts files in a directory tree for import/require statements
 * and return the set of external npm package names (not relative paths,
 * not node: builtins, not workspace @craft-agent/* packages).
 */
function scanImports(dir: string): Set<string> {
  const packages = new Set<string>();
  // Match: import ... from 'pkg', require('pkg'), import('pkg')
  const importRe = /(?:from\s+['"]|require\s*\(\s*['"]|import\s*\(\s*['"])([^'"]+)['"]/g;

  function walk(d: string): void {
    if (!existsSync(d)) return;
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, entry.name);
      if (entry.isDirectory() && entry.name !== 'node_modules' && entry.name !== 'tests' && entry.name !== '__tests__') {
        walk(full);
      } else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.js'))) {
        const content = readFileSync(full, 'utf-8');
        let match: RegExpExecArray | null;
        while ((match = importRe.exec(content)) !== null) {
          const spec = match[1]!;
          // Skip relative imports, node: builtins, workspace packages
          if (spec.startsWith('.') || spec.startsWith('node:') || spec.startsWith('@craft-agent/')) continue;
          // Extract package name (handle scoped: @scope/name)
          const parts = spec.split('/');
          const pkgName = spec.startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0]!;
          packages.add(pkgName);
        }
      }
    }
  }

  walk(dir);
  return packages;
}

function copyProductionDeps(config: ServerBuildConfig): void {
  const { rootDir, outputDir, platform, arch } = config;
  const srcModules = join(rootDir, 'node_modules');
  const destModules = join(outputDir, 'node_modules');

  // Track all copied packages to avoid duplicates
  const copied = new Set<string>();

  // -------------------------------------------------------------------------
  // 1. Scan source code for ALL external imports across server packages
  //    This catches everything — declared deps, undeclared deps, transitive
  //    imports that happen to work due to hoisting. No more whack-a-mole.
  // -------------------------------------------------------------------------
  // messaging-gateway is included so its runtime deps (grammy, etc.) land in node_modules.
  // messaging-whatsapp-worker is intentionally OMITTED: Baileys and its transitive deps
  // are bundled directly into packages/messaging-whatsapp-worker/dist/worker.cjs by
  // scripts/build-wa-worker.ts — pulling them into node_modules would duplicate the tree.
  const SERVER_PACKAGES = ['server', 'server-core', 'shared', 'core', 'session-tools-core', 'messaging-gateway'];

  const allImports = new Set<string>();
  for (const pkg of SERVER_PACKAGES) {
    const pkgSrc = join(rootDir, 'packages', pkg, 'src');
    const imports = scanImports(pkgSrc);
    for (const imp of imports) allImports.add(imp);
  }
  console.log(`  Found ${allImports.size} external packages referenced in source`);

  // Also include declared dependencies (catches deps used only at runtime / dynamically)
  for (const pkg of SERVER_PACKAGES) {
    const pkgJsonPath = join(rootDir, 'packages', pkg, 'package.json');
    if (!existsSync(pkgJsonPath)) continue;
    try {
      const pkgJson = JSON.parse(readFileSync(pkgJsonPath, 'utf-8'));
      for (const [dep, version] of Object.entries(pkgJson.dependencies || {}) as [string, string][]) {
        if (typeof version === 'string' && version.startsWith('workspace:')) continue;
        allImports.add(dep);
      }
      // Also peer dependencies (they're real runtime deps)
      for (const dep of Object.keys(pkgJson.peerDependencies || {})) {
        allImports.add(dep);
      }
    } catch { /* skip */ }
  }

  // Copy each discovered package and its full transitive dependency tree
  for (const dep of allImports) {
    copyDependencyTree(dep, srcModules, destModules, copied);
  }
  console.log(`  Source imports + declared deps: ${copied.size} packages`);

  // -------------------------------------------------------------------------
  // 2. Platform-specific native binaries (optionalDependencies, not in dep trees)
  // -------------------------------------------------------------------------
  // NOTE on `@anthropic-ai/claude-agent-sdk-<platform>-<arch>`: since SDK
  // 0.2.113 the SDK ships only sdk.mjs in the main package; the native
  // `claude` binary lives in this per-platform optional dep. The server runs
  // on its host platform/arch so we ship only the matching one.
  const sdkPlatformPkg = platform === 'win32'
    ? `@anthropic-ai/claude-agent-sdk-win32-${arch}`
    : `@anthropic-ai/claude-agent-sdk-${platform}-${arch}`;

  // sherpa-onnx-node is a thin wrapper; the native addon lives in the per-platform package.
  const sherpaPlatformPkg = `sherpa-onnx-${platform === 'win32' ? 'win' : platform}-${arch}`;

  const PLATFORM_DEPS = [
    `@img/sharp-${platform === 'darwin' ? 'darwin' : 'linux'}-${arch}`,
    `@img/sharp-libvips-${platform === 'darwin' ? 'darwin' : 'linux'}-${arch}`,
    '@img/colour',
    sdkPlatformPkg,
    sherpaPlatformPkg,
    '@vscode/ripgrep',
  ];

  for (const dep of PLATFORM_DEPS) {
    if (copied.has(dep)) continue;
    const src = join(srcModules, dep);
    if (!existsSync(src)) {
      console.log(`  Skipping ${dep} (not installed for current platform)`);
      continue;
    }
    if (dep.startsWith('@')) {
      const scope = dep.split('/')[0]!;
      mkdirSync(join(destModules, scope), { recursive: true });
    }
    mkdirSync(dirname(join(destModules, dep)), { recursive: true });
    cpSync(src, join(destModules, dep), { recursive: true, dereference: true });
    copied.add(dep);
  }

  console.log(`  Total: ${copied.size} packages copied to node_modules`);
}

function getDirSize(dir: string): number {
  let size = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isFile()) {
      size += lstatSync(fullPath).size;
    } else if (entry.isDirectory()) {
      size += getDirSize(fullPath);
    }
  }
  return size;
}

// ---------------------------------------------------------------------------
// Workspace packages
// ---------------------------------------------------------------------------

function copyWorkspacePackages(config: ServerBuildConfig): void {
  const { rootDir, outputDir } = config;

  // messaging-whatsapp-worker is included so dist/worker.cjs (built in step 4) ships.
  // The worker is spawned as a Node subprocess against that file at runtime; see
  // CRAFT_MESSAGING_WA_WORKER env resolution in packages/server/src/index.ts.
  const packages = [
    'server',
    'server-core',
    'shared',
    'core',
    'session-tools-core',
    'messaging-gateway',
    'messaging-whatsapp-worker',
  ];

  for (const pkg of packages) {
    const src = join(rootDir, 'packages', pkg);
    const dest = join(outputDir, 'packages', pkg);

    if (!existsSync(src)) {
      console.warn(`  Warning: package ${pkg} not found`);
      continue;
    }

    mkdirSync(dest, { recursive: true });

    // Copy package.json
    copyFileSync(join(src, 'package.json'), join(dest, 'package.json'));

    // Copy tsconfig.json if present
    const tsconfig = join(src, 'tsconfig.json');
    if (existsSync(tsconfig)) {
      copyFileSync(tsconfig, join(dest, 'tsconfig.json'));
    }

    // Copy src/ directory
    const srcDir = join(src, 'src');
    if (existsSync(srcDir)) {
      cpSync(srcDir, join(dest, 'src'), { recursive: true });
    }

    // Copy dist/ directory if present (built artifacts like the WhatsApp worker or pi-agent-server)
    const distDir = join(src, 'dist');
    if (existsSync(distDir)) {
      cpSync(distDir, join(dest, 'dist'), {
        recursive: true,
        // `bun build --minify` also emits the native `sherpa-onnx-*.node` it would otherwise
        // inline. The Pi subprocess never loads it — speech runs through the hub's own tool
        // bundles — so shipping it would be a megabyte of dead weight.
        filter: (entry) => !/sherpa-onnx-[^/\\]+\.node$/.test(entry),
      });
      // A parallel Electron build in the same checkout writes a second, identically-targeted
      // bundle to this directory; staging both would add ~35 MB nobody here loads.
      rmSync(join(dest, 'dist', 'index.electron.js'), { force: true });
    }
  }
}

// ---------------------------------------------------------------------------
// Root config files for workspace resolution
// ---------------------------------------------------------------------------

function createRootConfig(config: ServerBuildConfig): void {
  const { outputDir, version } = config;

  // Root package.json with workspaces (Bun resolves @craft-agent/* through this)
  const rootPkg = {
    name: 'craft-server-dist',
    version,
    private: true,
    workspaces: ['packages/*'],
  };
  writeFileSync(join(outputDir, 'package.json'), JSON.stringify(rootPkg, null, 2) + '\n');

  // Root tsconfig.json for path resolution
  const rootTsconfig = {
    compilerOptions: {
      target: 'ESNext',
      module: 'ESNext',
      moduleResolution: 'bundler',
      paths: {
        '@craft-agent/server-core/*': ['./packages/server-core/src/*'],
        '@craft-agent/shared/*': ['./packages/shared/src/*'],
        '@craft-agent/core/*': ['./packages/core/src/*'],
        '@craft-agent/session-tools-core/*': ['./packages/session-tools-core/src/*'],
      },
    },
  };
  writeFileSync(join(outputDir, 'tsconfig.json'), JSON.stringify(rootTsconfig, null, 2) + '\n');

  // Create workspace symlinks in node_modules/@craft-agent/
  // Bun needs these to resolve workspace package imports at runtime
  const scopeDir = join(outputDir, 'node_modules', '@craft-agent');
  mkdirSync(scopeDir, { recursive: true });

  const packagesDir = join(outputDir, 'packages');
  if (existsSync(packagesDir)) {
    for (const pkg of readdirSync(packagesDir)) {
      const pkgJsonPath = join(packagesDir, pkg, 'package.json');
      if (!existsSync(pkgJsonPath)) continue;

      try {
        const pkgJson = JSON.parse(readFileSync(pkgJsonPath, 'utf-8'));
        const name: string = pkgJson.name || '';
        if (name.startsWith('@craft-agent/')) {
          const shortName = name.replace('@craft-agent/', '');
          const linkPath = join(scopeDir, shortName);
          const target = join('..', '..', 'packages', pkg);
          if (!existsSync(linkPath)) {
            symlinkSync(target, linkPath, 'dir');
            console.log(`  Symlink: ${name} -> packages/${pkg}`);
          }
        }
      } catch {
        // Skip if package.json is malformed
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Entry scripts
// ---------------------------------------------------------------------------

function createEntryScripts(config: ServerBuildConfig): void {
  const { outputDir } = config;
  const binDir = join(outputDir, 'bin');
  mkdirSync(binDir, { recursive: true });

  // bin/craft-server — main entry wrapper
  const craftServer = `#!/bin/sh
set -e

# Resolve the distribution root
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(dirname "$SCRIPT_DIR")"

# Set environment for resource resolution
export CRAFT_BUNDLED_ASSETS_ROOT="$ROOT"
export CRAFT_IS_PACKAGED=true
export CRAFT_APP_ROOT="$ROOT"
export CRAFT_RESOURCES_PATH="$ROOT/resources"

# Command-line tools: Bun bundles (no Python involved).
export CRAFT_CLI_TOOLS="$ROOT/resources/cli-tools/dist"
# Python script runtime ships at resources/python/<platform>-<arch>/ and the server builds
# its app-level venv there at startup.

# Prepend the bundled runtimes and resource bin to PATH (doc tool wrappers, child processes)
export PATH="$ROOT/vendor/node/bin:$ROOT/resources/bin:$ROOT/vendor/bun:$PATH"

# Use bundled Bun runtime
exec "$ROOT/vendor/bun/bun" run "$ROOT/packages/server/src/index.ts" "$@"
`;
  writeFileSync(join(binDir, 'craft-server'), craftServer);

  // start.sh — convenience entry
  const startSh = `#!/bin/sh
# Craft Agent Server — convenience entry point
DIR="$(cd "$(dirname "$0")" && pwd)"
exec "$DIR/bin/craft-server" "$@"
`;
  writeFileSync(join(outputDir, 'start.sh'), startSh);

  // install.sh — setup + optional systemd
  const installSh = `#!/bin/bash
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"

echo "=== Craft Agent Server Setup ==="
echo ""

# Make binaries executable
chmod +x "$DIR/bin/craft-server" "$DIR/start.sh"
[ -f "$DIR/vendor/bun/bun" ] && chmod +x "$DIR/vendor/bun/bun"
[ -f "$DIR/vendor/node/bin/node" ] && chmod +x "$DIR/vendor/node/bin/node"

# Make doc tool wrappers executable
for wrapper in "$DIR/resources/bin/"*; do
  [ -f "$wrapper" ] && chmod +x "$wrapper"
done

echo "Binaries configured."

# Generate token if not set
if [ -z "\${CRAFT_SERVER_TOKEN:-}" ]; then
  TOKEN=\$(openssl rand -hex 32)
  cat > "$DIR/.env" <<ENVFILE
CRAFT_SERVER_TOKEN=$TOKEN

# TLS — uncomment and set paths to enable wss://
# CRAFT_RPC_TLS_CERT=/path/to/cert.pem
# CRAFT_RPC_TLS_KEY=/path/to/key.pem
# CRAFT_RPC_TLS_CA=/path/to/ca.pem
ENVFILE
  echo ""
  echo "Generated server token (saved to $DIR/.env)"
else
  TOKEN="\$CRAFT_SERVER_TOKEN"
  echo ""
  echo "Using CRAFT_SERVER_TOKEN from environment."
fi

# Systemd installation
if [ "\${1:-}" = "--systemd" ]; then
  if [ "\$(id -u)" -ne 0 ]; then
    echo "Error: --systemd requires root. Run with sudo."
    exit 1
  fi

  SERVICE_USER="\${CRAFT_USER:-\$(logname 2>/dev/null || echo craft)}"
  SERVICE_FILE="/etc/systemd/system/craft-server.service"

  cat > "$SERVICE_FILE" <<UNIT
[Unit]
Description=Craft Agent Server
After=network.target

[Service]
Type=simple
User=$SERVICE_USER
WorkingDirectory=$DIR
EnvironmentFile=$DIR/.env
Environment=CRAFT_RPC_HOST=127.0.0.1
Environment=CRAFT_RPC_PORT=9100
ExecStart=$DIR/bin/craft-server
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT

  systemctl daemon-reload
  systemctl enable craft-server

  echo ""
  echo "Systemd service installed."
  echo "  Start:   sudo systemctl start craft-server"
  echo "  Status:  sudo systemctl status craft-server"
  echo "  Logs:    journalctl -u craft-server -f"
  echo ""
  exit 0
fi

echo ""
echo "Quick start:"
echo "  CRAFT_SERVER_TOKEN=$TOKEN $DIR/start.sh"
echo ""
echo "Or with systemd:"
echo "  sudo $DIR/install.sh --systemd"
echo ""
`;
  writeFileSync(join(outputDir, 'install.sh'), installSh);

  // Make scripts executable at build time
  for (const script of [
    join(binDir, 'craft-server'),
    join(outputDir, 'start.sh'),
    join(outputDir, 'install.sh'),
  ]) {
    chmodSync(script, 0o755);
  }
}

// ---------------------------------------------------------------------------
// Docker
// ---------------------------------------------------------------------------

function createDockerFiles(config: ServerBuildConfig): void {
  const { outputDir, version } = config;

  const dockerfile = `FROM oven/bun:1.3-slim

WORKDIR /app

# Copy pre-assembled server distribution
COPY . .

# Make binaries executable
RUN chmod +x bin/craft-server vendor/bun/bun vendor/node/bin/node && \\
    for f in resources/bin/*; do [ -f "$f" ] && chmod +x "$f"; done

ENV CRAFT_IS_PACKAGED=true
ENV CRAFT_BUNDLED_ASSETS_ROOT=/app
ENV CRAFT_APP_ROOT=/app
ENV CRAFT_RESOURCES_PATH=/app/resources
ENV CRAFT_CLI_TOOLS=/app/resources/cli-tools/dist
ENV CRAFT_RPC_HOST=0.0.0.0
ENV CRAFT_RPC_PORT=9100
ENV PATH="/app/vendor/node/bin:/app/resources/bin:/app/vendor/bun:\${PATH}"

EXPOSE 9100

ENTRYPOINT ["/app/bin/craft-server"]
`;
  writeFileSync(join(outputDir, 'Dockerfile'), dockerfile);

  const dockerCompose = `version: "3.8"
services:
  craft-server:
    build: .
    ports:
      - "9100:9100"
    environment:
      - CRAFT_SERVER_TOKEN=\${CRAFT_SERVER_TOKEN:?Set CRAFT_SERVER_TOKEN}
      - CRAFT_RPC_PORT=9100
      # TLS — uncomment to enable wss://
      # - CRAFT_RPC_TLS_CERT=/certs/cert.pem
      # - CRAFT_RPC_TLS_KEY=/certs/key.pem
    volumes:
      - craft-data:/root/.craft-agent
      # TLS — mount cert directory
      # - ./certs:/certs:ro
    restart: unless-stopped

volumes:
  craft-data:
`;
  writeFileSync(join(outputDir, 'docker-compose.yml'), dockerCompose);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      platform: { type: 'string', default: process.platform },
      arch: { type: 'string', default: process.arch === 'arm64' ? 'arm64' : 'x64' },
      output: { type: 'string', default: 'dist/server' },
      compress: { type: 'boolean', default: false },
      'skip-download': { type: 'boolean', default: false },
      'assets-only': { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
    allowPositionals: true,
  });

  if (values.help) {
    showHelp();
    process.exit(0);
  }

  const platform = values.platform as ServerPlatform;
  if (platform !== 'darwin' && platform !== 'linux') {
    console.error(`Unsupported platform: ${platform}. Use darwin or linux.`);
    process.exit(1);
  }

  const arch = values.arch as Arch;
  if (arch !== 'x64' && arch !== 'arm64') {
    console.error(`Unsupported arch: ${arch}. Use x64 or arm64.`);
    process.exit(1);
  }

  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const rootDir = dirname(scriptDir);
  const electronDir = join(rootDir, 'apps', 'electron');

  if (!existsSync(join(rootDir, 'package.json'))) {
    console.error('Must run from the repository root');
    process.exit(1);
  }

  // Read version from electron package.json
  const electronPkg = JSON.parse(readFileSync(join(electronDir, 'package.json'), 'utf-8'));
  const version: string = electronPkg.version;

  const outputDir = join(rootDir, values.output!);

  const config: ServerBuildConfig = {
    platform,
    arch,
    rootDir,
    electronDir,
    outputDir,
    compress: values.compress ?? false,
    skipDownload: values['skip-download'] ?? false,
    version,
  };

  console.log(`=== Building Craft Agent Server ${version} for ${platform}-${arch} ===`);
  console.log(`  Output: ${outputDir}`);

  // Step 1: Clean
  console.log('\n[1/8] Cleaning output directory...');
  if (existsSync(outputDir)) {
    rmSync(outputDir, { recursive: true, force: true });
  }
  mkdirSync(outputDir, { recursive: true });

  // `--assets-only`: stage `resources/` and stop. A build host wants to know whether the office
  // editors are actually present before spending the download and bundle steps on a package that
  // would ship without them.
  if (values['assets-only']) {
    console.log('\n[1/8] Assembling resources only (--assets-only)...');
    assembleResources(config);
    console.log('\nAssets staged. Stopping (--assets-only).');
    return;
  }

  // Step 2: Download the runtimes — Bun for this process, Node for everything it spawns
  console.log(`\n[2/8] Downloading Bun ${BUN_VERSION} and Node ${NODE_VERSION}...`);
  await downloadBunForServer(config);
  await stageNodeForServer(config);

  // Step 3: Download Python
  console.log(`\n[3/8] Downloading Python ${PYTHON_VERSION}...`);
  await downloadPythonForServer(config);

  // Step 4: Build the Pi agent server subprocess
  console.log('\n[4/8] Building the Pi agent server...');
  const buildConfig: BuildConfig = {
    platform,
    arch,
    upload: false,
    uploadLatest: false,
    uploadScript: false,
    rootDir,
    electronDir,
  };
  buildSubprocessServers(buildConfig);

  // Stage the subprocess and its companions where the packaged runtime resolves them.
  stagePiRuntime(config);

  // Build the WhatsApp worker bundle. Must happen before copyWorkspacePackages
  // so dist/worker.cjs exists when we copy the messaging-whatsapp-worker package.
  // The bundle embeds Baileys + transitive deps; see scripts/build-wa-worker.ts.
  console.log('  Building WhatsApp worker bundle...');
  await $`bun run ${join(rootDir, 'scripts', 'build-wa-worker.ts')}`.cwd(rootDir);

  // Step 5: Assemble resources
  console.log('\n[5/8] Assembling resources...');
  assembleResources(config);

  // Step 6: Copy production node_modules
  console.log('\n[6/8] Copying production dependencies...');
  copyProductionDeps(config);

  // Step 7: Copy workspace packages
  console.log('\n[7/8] Copying workspace packages...');
  copyWorkspacePackages(config);
  createRootConfig(config);

  // Step 8: Create entry scripts + Docker files
  console.log('\n[8/8] Creating entry scripts...');
  createEntryScripts(config);
  createDockerFiles(config);

  // Calculate total size
  const totalSize = getDirSize(outputDir);
  console.log(`\n  Assembly complete: ${(totalSize / 1024 / 1024).toFixed(0)} MB`);

  // Compress if requested
  if (config.compress) {
    const archiveName = `craft-server-${version}-${platform}-${arch}.tar.gz`;
    const archivePath = join(dirname(outputDir), archiveName);
    console.log(`\nCompressing to ${archiveName}...`);
    await $`tar -czf ${archivePath} -C ${outputDir} .`;
    const archiveSize = lstatSync(archivePath).size;
    console.log(`  Archive: ${(archiveSize / 1024 / 1024).toFixed(0)} MB`);
    console.log(`  Path: ${archivePath}`);
  }

  console.log('\n  Build completed successfully!');
  console.log(`\nQuick start:`);
  console.log(`  CRAFT_SERVER_TOKEN=<secret> ${outputDir}/start.sh`);
}

main();
