/**
 * Cross-platform main process build script
 * Loads .env and passes OAuth defines to esbuild
 */

import { spawn } from "bun";
import { existsSync, readFileSync, statSync, mkdirSync, copyFileSync } from "fs";
import { dirname, join } from "path";
import { buildInterceptorBundle, stagePiSubprocess } from "./build/pi-subprocess";

const ROOT_DIR = join(import.meta.dir, "..");
const DIST_DIR = join(ROOT_DIR, "apps/electron/dist");
const OUTPUT_FILE = join(DIST_DIR, "main.cjs");
const INTERCEPTOR_OUTPUT = join(DIST_DIR, "interceptor.cjs");
/**
 * The win `files:` section loads the interceptor (and its sibling modules) from
 * `apps/electron/packages/shared/src/` — a staged copy, not the workspace
 * source. Staging keeps `electron:dist:win` self-sufficient; without it the
 * package only has whatever `build-win.ps1` copied on an earlier run.
 */
const INTERCEPTOR_STAGING_DIR = join(ROOT_DIR, "apps/electron/packages/shared/src");
const INTERCEPTOR_MODULES = [
  "unified-network-interceptor.ts",
  "interceptor-common.ts",
  "feature-flags.ts",
  "interceptor-request-utils.ts",
];
const SESSION_TOOLS_CORE_DIR = join(ROOT_DIR, "packages/session-tools-core");
const PI_AGENT_SERVER_DIR = join(ROOT_DIR, "packages/pi-agent-server");
// Distinct from the server's `dist/index.js` (bun target): the two artifacts are not
// interchangeable, and a checkout may build either one at any time.
const PI_AGENT_SERVER_OUTPUT = join(PI_AGENT_SERVER_DIR, "dist/index.electron.js");
/**
 * Where the packager reads the subprocess from.
 *
 * `electron-builder.yml` ships `resources/pi-agent-server/**` (relative to
 * `apps/electron`) and the packaged app resolves exactly that file
 * (`runtime-resolver.ts`: `<appRoot>/resources/pi-agent-server/index.js`).
 * Staging it here — right after the build — means `electron:build` and every
 * `electron:dist:*` script package the bundle they just produced, instead of
 * whatever copy happened to be left in `resources/` by an earlier run.
 */
const PI_AGENT_SERVER_STAGED = join(ROOT_DIR, "apps/electron/resources/pi-agent-server/index.js");
const WA_WORKER_DIR = join(ROOT_DIR, "packages/messaging-whatsapp-worker");
const WA_WORKER_SOURCE = join(WA_WORKER_DIR, "src/worker.ts");
const WA_WORKER_OUTPUT = join(WA_WORKER_DIR, "dist/worker.cjs");
const COMPUTER_USE_WORKER_SOURCE = join(ROOT_DIR, "apps/electron/src/main/computer-use-worker.ts");
const COMPUTER_USE_WORKER_OUTPUT = join(DIST_DIR, "computer-use-worker.cjs");

// Load .env file if it exists
function loadEnvFile(): void {
  const envPath = join(ROOT_DIR, ".env");
  if (existsSync(envPath)) {
    const content = readFileSync(envPath, "utf-8");
    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith("#")) {
        const eqIndex = trimmed.indexOf("=");
        if (eqIndex > 0) {
          const key = trimmed.slice(0, eqIndex).trim();
          let value = trimmed.slice(eqIndex + 1).trim();
          if ((value.startsWith('"') && value.endsWith('"')) ||
              (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
          }
          process.env[key] = value;
        }
      }
    }
  }
}

// Get build-time defines for esbuild (OAuth, Sentry DSN, etc.)
// NOTE: Sentry source map upload is intentionally disabled for the main process.
// To enable in the future, add @sentry/esbuild-plugin. See apps/electron/CLAUDE.md.
// NOTE: Google OAuth credentials are NOT baked into the build - users provide their own
// via source config. See README_FOR_OSS.md for setup instructions.
function getBuildDefines(): string[] {
  const definedVars = [
    "SLACK_OAUTH_CLIENT_ID",
    "SLACK_OAUTH_CLIENT_SECRET",
    "MICROSOFT_OAUTH_CLIENT_ID",
    "MICROSOFT_OAUTH_CLIENT_SECRET",
    "SENTRY_ELECTRON_INGEST_URL",
    "CRAFT_DEV_RUNTIME",
  ];

  return definedVars.map((varName) => {
    const value = process.env[varName] || "";
    return `--define:process.env.${varName}="${value}"`;
  });
}

// Wait for file to stabilize (no size changes)
async function waitForFileStable(filePath: string, timeoutMs = 10000): Promise<boolean> {
  const startTime = Date.now();
  let lastSize = -1;
  let stableCount = 0;

  while (Date.now() - startTime < timeoutMs) {
    if (!existsSync(filePath)) {
      await Bun.sleep(100);
      continue;
    }

    const stats = statSync(filePath);
    if (stats.size === lastSize) {
      stableCount++;
      if (stableCount >= 3) {
        return true;
      }
    } else {
      stableCount = 0;
      lastSize = stats.size;
    }

    await Bun.sleep(100);
  }

  return false;
}

// Verify a JavaScript file is syntactically valid
async function verifyJsFile(filePath: string): Promise<{ valid: boolean; error?: string }> {
  if (!existsSync(filePath)) {
    return { valid: false, error: "File does not exist" };
  }

  const stats = statSync(filePath);
  if (stats.size === 0) {
    return { valid: false, error: "File is empty" };
  }

  const proc = spawn({
    cmd: ["node", "--check", filePath],
    stdout: "pipe",
    stderr: "pipe",
  });

  const stderr = await new Response(proc.stderr).text();
  const exitCode = await proc.exited;

  if (exitCode !== 0) {
    return { valid: false, error: stderr || "Syntax error" };
  }

  return { valid: true };
}

// Verify Session Tools Core package exists (raw TypeScript, bundled by consumers)
// No build step needed - it exports TypeScript directly like other packages
function verifySessionToolsCore(): void {
  console.log("🔍 Verifying Session Tools Core...");

  // Verify source exists
  const sourceFile = join(SESSION_TOOLS_CORE_DIR, "src/index.ts");
  if (!existsSync(sourceFile)) {
    console.error("❌ Session tools core source not found at", sourceFile);
    process.exit(1);
  }

  console.log("✅ Session tools core verified");
}

// Build the unified network interceptor (bundled CJS loaded via --require into Node-based SDK subprocesses)
function buildInterceptor(): void {
  console.log("🔌 Building unified network interceptor...");

  buildInterceptorBundle({ rootDir: ROOT_DIR, outfile: INTERCEPTOR_OUTPUT });

  // Stage the TS sources the packaged app loads at runtime (electron-builder's
  // `files:` list references them under apps/electron/packages/shared/src/).
  mkdirSync(INTERCEPTOR_STAGING_DIR, { recursive: true });
  for (const moduleFile of INTERCEPTOR_MODULES) {
    const source = join(ROOT_DIR, "packages/shared/src", moduleFile);
    if (!existsSync(source)) {
      console.error("❌ Interceptor module not found at", source);
      process.exit(1);
    }
    copyFileSync(source, join(INTERCEPTOR_STAGING_DIR, moduleFile));
  }

  console.log("✅ Interceptor built and staged successfully");
}

// Build the Pi Agent Server (subprocess for Pi SDK sessions)
// Optional: skips if package directory is missing (e.g., not synced to OSS).
async function buildPiAgentServer(): Promise<void> {
  if (!existsSync(join(PI_AGENT_SERVER_DIR, "src"))) {
    console.log("⏭️  Pi agent server skipped (package not found)");
    return;
  }

  console.log("🥧 Building Pi Agent Server...");

  // Ensure dist directory exists
  const distDir = join(PI_AGENT_SERVER_DIR, "dist");
  if (!existsSync(distDir)) {
    mkdirSync(distDir, { recursive: true });
  }

  // Use --target=node --format=esm because this subprocess is executed by the app's own
  // Electron binary as Node (`ELECTRON_RUN_AS_NODE`), and the Pi SDK
  // (@earendil-works/pi-coding-agent) is ESM-only. A `--target=bun` artifact emits
  // `import.meta.require`, which is a function only under Bun and throws under Node.
  //
  // `--outdir` rather than `--outfile`: minification makes the bundler emit the native
  // `sherpa-onnx-*.node` it inlines otherwise, and an artifact cannot be written next to an
  // `--outfile` target. The bundle is copied to `index.electron.js` afterwards.
  const proc = spawn({
    cmd: [
      "bun", "build",
      join(PI_AGENT_SERVER_DIR, "src/index.ts"),
      "--outdir", join(PI_AGENT_SERVER_DIR, "dist"),
      "--target", "node",
      "--format", "esm",
      "--minify",
      "--keep-names",
      "--external", "koffi",
      // Electron-provided / Electron-main-only modules. This subprocess runs on
      // Electron's Node and every caller already treats them as absent (`try { … } catch {}`),
      // so bundling them can only add weight — and a build-machine path, because the bundler
      // inlines their `__dirname`.
      "--external", "electron",
      "--external", "electron-log",
      // The image codec reads its wasm relative to its own directory; it is staged beside the
      // bundle as a real package instead (scripts/build/pi-subprocess.ts).
      "--external", "@silvia-odwyer/photon-node",
    ],
    cwd: ROOT_DIR,
    stdout: "inherit",
    stderr: "inherit",
  });

  const exitCode = await proc.exited;

  if (exitCode !== 0) {
    console.error("❌ Pi agent server build failed with exit code", exitCode);
    process.exit(exitCode);
  }

  // Verify output exists
  copyFileSync(join(PI_AGENT_SERVER_DIR, "dist", "index.js"), PI_AGENT_SERVER_OUTPUT);
  if (!existsSync(PI_AGENT_SERVER_OUTPUT)) {
    console.error("❌ Pi agent server output not found at", PI_AGENT_SERVER_OUTPUT);
    process.exit(1);
  }

  // Stage it where electron-builder copies it from, so the installer ships this
  // build. Without this step `electron:dist:win` (which does not run
  // build-win.ps1) packages a stale copy — or nothing at all.
  // Copy the bundle into `resources/pi-agent-server/` and bring the wasm with
  // it, repairing the build-machine path the bundler inlined. Both halves are
  // required for image attachments to reach the model on another machine — see
  // scripts/build/pi-subprocess.ts.
  stagePiSubprocess({ bundle: PI_AGENT_SERVER_OUTPUT, destDir: dirname(PI_AGENT_SERVER_STAGED) });
  console.log("✅ Pi agent server built and staged to", PI_AGENT_SERVER_STAGED);
}

// Build the WhatsApp worker (Baileys-backed subprocess spawned by WhatsAppAdapter)
async function buildWhatsAppWorker(): Promise<void> {
  if (!existsSync(WA_WORKER_SOURCE)) {
    console.log("⏭️  WhatsApp worker skipped (package not found)");
    return;
  }

  console.log("📨 Building WhatsApp worker...");

  const workerDistDir = join(WA_WORKER_DIR, "dist");
  if (!existsSync(workerDistDir)) {
    mkdirSync(workerDistDir, { recursive: true });
  }

  // Baileys is bundled INTO worker.cjs (not external) so the packaged app is
  // self-contained. Dynamic `import('@whiskeysockets/baileys')` is resolved
  // at bundle time because the specifier is a literal.
  const proc = spawn({
    cmd: [
      "bun", "run", "esbuild",
      WA_WORKER_SOURCE,
      "--bundle",
      "--platform=node",
      "--format=cjs",
      "--target=node20",
      `--outfile=${WA_WORKER_OUTPUT}`,
      "--external:electron",
      // Baileys' runtime-optional features — wrapped in try/catch at the
      // call site and not used by Craft Agent (we send text + documents, no
      // link previews, no inline image processing, no terminal QR).
      "--external:link-preview-js",
      "--external:qrcode-terminal",
      "--external:jimp",
    ],
    cwd: ROOT_DIR,
    stdout: "inherit",
    stderr: "inherit",
  });

  const exitCode = await proc.exited;
  if (exitCode !== 0) {
    console.error("❌ WhatsApp worker build failed with exit code", exitCode);
    process.exit(exitCode);
  }

  if (!existsSync(WA_WORKER_OUTPUT)) {
    console.error("❌ WhatsApp worker output not found at", WA_WORKER_OUTPUT);
    process.exit(1);
  }

  console.log("✅ WhatsApp worker built successfully");
}

// Build the desktop driver's utility process. The native driver is loaded at run time from
// app/node_modules (an OS call that blocks — an RDP disconnect, an unresponsive target — must not
// freeze the main process); see apps/electron/src/main/computer-use-process-driver.ts.
async function buildComputerUseWorker(): Promise<void> {
  if (!existsSync(COMPUTER_USE_WORKER_SOURCE)) {
    console.log("⏭️  Desktop driver worker skipped (source not found)");
    return;
  }

  console.log("🖥️  Building desktop driver worker...");

  const proc = spawn({
    cmd: [
      "bun", "run", "esbuild",
      COMPUTER_USE_WORKER_SOURCE,
      "--bundle",
      "--platform=node",
      "--format=cjs",
      "--target=node20",
      `--outfile=${COMPUTER_USE_WORKER_OUTPUT}`,
      "--external:electron",
      // Native-backed package: resolved from app/node_modules beside the bundle at run time.
      "--external:@trycua/cua-driver",
    ],
    cwd: ROOT_DIR,
    stdout: "inherit",
    stderr: "inherit",
  });

  const exitCode = await proc.exited;
  if (exitCode !== 0) {
    console.error("❌ Desktop driver worker build failed with exit code", exitCode);
    process.exit(exitCode);
  }

  if (!existsSync(COMPUTER_USE_WORKER_OUTPUT)) {
    console.error("❌ Desktop driver worker output not found at", COMPUTER_USE_WORKER_OUTPUT);
    process.exit(1);
  }

  console.log("✅ Desktop driver worker built successfully");
}

async function main(): Promise<void> {
  loadEnvFile();

  // Ensure dist directory exists
  if (!existsSync(DIST_DIR)) {
    mkdirSync(DIST_DIR, { recursive: true });
  }

  // Verify session tools core exists (shared utilities for session-scoped tools)
  verifySessionToolsCore();

  // Build Pi agent server (subprocess for Pi SDK sessions)
  await buildPiAgentServer();

  // Build unified network interceptor (CJS bundle for Node.js --require)
  await buildInterceptor();

  // Build WhatsApp worker (Baileys subprocess — optional package)
  await buildWhatsAppWorker();

  // Build desktop driver worker (utility process — optional package at run time)
  await buildComputerUseWorker();

  const buildDefines = getBuildDefines();

  console.log("🔨 Building main process...");

  const proc = spawn({
    cmd: [
      "bun", "run", "esbuild",
      "apps/electron/src/main/index.ts",
      "--bundle",
      "--platform=node",
      "--format=cjs",
      // Halves the file (32.8 → 16.4 MB measured after the markitdown removal) and takes ~2 MB off
      // what the installer compresses (gzip 5.6 → 3.6 MB). `--keep-names` is not decoration: a few
      // libraries key off `Function#name` / `constructor.name` (error labels, model adapters), and
      // losing them fails at runtime, not at build time. Stack frames are the cost; dev reads source.
      "--minify",
      "--keep-names",
      "--outfile=apps/electron/dist/main.cjs",
      "--external:electron",
      // Claude Agent SDK is pure ESM (sdk.mjs) and calls `createRequire(import.meta.url)`
      // at module init. esbuild's CJS bundling leaves the synthesized `import_meta.url`
      // undefined for inner ESM modules, which throws ERR_INVALID_ARG_VALUE on load.
      // Externalize so Node loads the SDK natively as ESM (with a real import.meta.url).
      // Electron 39 ships Node 22.x which supports require() of ESM without TLA, so the
      // bundled main.cjs's `require('@anthropic-ai/claude-agent-sdk')` works.
      "--external:@anthropic-ai/claude-agent-sdk",
      // koffi is a native FFI (used on Windows only). Keep it external so Node
      // loads the .node at runtime rather than esbuild bundling it; the packaged
      // app ships it via the win extraResources entry in electron-builder.yml.
      "--external:koffi",
      // Desktop driver (`computer_tool`): native-backed and optional, loaded at run time from
      // app/node_modules (electron-builder extraResources), never bundled into main.cjs.
      "--external:@trycua/cua-driver",
      // sharp draws masking overlays and is the hub's image processor (`platform-headless`), both
      // reached by **dynamic** imports. The package has no `app/node_modules`; the installer
      // excludes it and `resources/cli-tools` carries the copy that `masking/sharp-runtime.ts`
      // resolves at run time. Without this, esbuild inlines the module into the single-file CJS
      // bundle anyway: 129 KB of JS whose native half cannot load there.
      "--external:sharp",
      // The on-device PII model layer's native half. `onnx-detector.ts` imports them lazily and
      // only the main process constructs a detector; their `.node` binaries cannot be bundled,
      // so Node resolves them at runtime.
      "--external:onnxruntime-node",
      "--external:@anush008/tokenizers",
      // Replace grammY's bundled polyfills (node-fetch@2 + abort-controller@3)
      // with native Node globals. esbuild otherwise renames the polyfill's
      // `class AbortSignal` to `_AbortSignal` to dodge collision with the
      // global, which then breaks node-fetch@2's `constructor.name` check and
      // fails every Telegram API call with a TypeError.
      "--alias:node-fetch=./apps/electron/src/main/shims/node-fetch.cjs",
      "--alias:abort-controller=./apps/electron/src/main/shims/abort-controller.cjs",
      ...buildDefines,
    ],
    cwd: ROOT_DIR,
    stdout: "inherit",
    stderr: "inherit",
  });

  const exitCode = await proc.exited;

  if (exitCode !== 0) {
    console.error("❌ esbuild failed with exit code", exitCode);
    process.exit(exitCode);
  }

  // Wait for file to stabilize
  console.log("⏳ Waiting for file to stabilize...");
  const stable = await waitForFileStable(OUTPUT_FILE);

  if (!stable) {
    console.error("❌ Output file did not stabilize");
    process.exit(1);
  }

  // Verify the output
  console.log("🔍 Verifying build output...");
  const verification = await verifyJsFile(OUTPUT_FILE);

  if (!verification.valid) {
    console.error("❌ Build verification failed:", verification.error);
    process.exit(1);
  }

  // Timeline runtime bundles copied from `packages/shared` so `timeline_tool create/preview`
  // can place them beside a bundle even in a packaged app (no monorepo paths at runtime).
  const runtimeDir = join(ROOT_DIR, "packages/shared/src/timeline/runtime");
  const stagedRuntimeDir = join(ROOT_DIR, "apps/electron/resources/timeline");
  mkdirSync(stagedRuntimeDir, { recursive: true });
  for (const name of ["timeline-runtime.js", "timeline-three.js"]) {
    const source = join(runtimeDir, name);
    if (existsSync(source)) copyFileSync(source, join(stagedRuntimeDir, name));
  }
  console.log("✅ Build complete and verified (timeline runtime staged)");
  process.exit(0);
}

main();
