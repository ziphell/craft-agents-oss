/**
 * The Pi subprocess and the companions it needs at runtime — built and staged
 * from one place so no build path can ship a bundle without them.
 *
 * `resolveBackendRuntimePaths` (runtime-resolver.ts) derives everything the
 * spawned `pi-agent-server` is handed from the app root, and no host ever
 * overrides `interceptorBundlePath` — so when the app is packaged there are
 * exactly five entries, at exactly these paths:
 *
 *   <appRoot>/resources/pi-agent-server/index.js               — the bundle
 *   <appRoot>/resources/pi-agent-server/package.json           — `{"type":"module"}` for it
 *   <appRoot>/resources/pi-agent-server/image-resize-worker.js — the SDK's resize worker
 *   <appRoot>/resources/pi-agent-server/node_modules/@silvia-odwyer/photon-node/ — image codec
 *   <appRoot>/dist/interceptor.cjs                             — the `--require` preload
 *
 * They have to travel together, and each failure is silent:
 *
 *   - the bundle and the worker are ESM, and `index.js` outside a `type: module` scope is read
 *     as CJS by Node builds that do not sniff module syntax. The desktop is saved by the app
 *     root's own `"type": "module"`, but the hub's distribution root has no such field — so the
 *     package.json is written here for both.
 *   - a bundle without its worker does not fail: `resizeImage` falls back to resizing on the
 *     main thread, where a 4 MB JPEG blocks the JSONL loop for ~2 s.
 *   - a bundle without the photon package replaces every image attachment with
 *     "[Image omitted: could not be resized below the inline image size limit.]";
 *   - without the interceptor the subprocess starts fine but loses tool-metadata
 *     injection and API error capture (`pi-agent.ts` preloads it only if it exists).
 *
 * Both Pi bundles are built with `@silvia-odwyer/photon-node` external. Bundling it inlines a
 * build-machine `__dirname` into the artifact, and patching that literal afterwards is the one
 * piece of text surgery minification kept breaking — a real package beside the bundle has no
 * such problem.
 *
 * Callers: `scripts/electron-build-main.ts` (the Electron installer),
 * `scripts/build-server.ts` (the standalone server) and — for the interceptor
 * bundle — `apps/electron/scripts/build-win.ps1`, whose parallel build does not
 * go through electron-build-main. Dev needs neither: it is unpackaged, so the
 * resolver reads the interceptor from the monorepo source directly.
 *
 * Run directly to (re)build just the interceptor or the resize worker:
 *
 *     bun scripts/build/pi-subprocess.ts interceptor apps/electron/dist/interceptor.cjs
 *     bun scripts/build/pi-subprocess.ts worker dist/image-resize-worker.js
 */

import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';

/** Directory name the packaged runtime resolves the bundle from (`resources/<this>/`). */
export const PI_SERVER_DIRNAME = 'pi-agent-server';

/** The bundle's resize worker, which the SDK spawns relative to `import.meta.url`. */
export const RESIZE_WORKER_FILENAME = 'image-resize-worker.js';

/**
 * The image codec the Pi SDK loads at runtime.
 *
 * Kept out of the bundle (`--external`) and staged as a real package instead: the package reads
 * `photon_rs_bg.wasm` relative to its own `__dirname`, which is only correct when that directory
 * exists. Bundling it inlines a build-machine path, and patching that path afterwards is exactly
 * the kind of text surgery a minified artifact breaks silently.
 */
export const PHOTON_PACKAGE_DIR = join('node_modules', '@silvia-odwyer', 'photon-node');

/** The interceptor entry, relative to the repo root. */
export const INTERCEPTOR_SOURCE = join('packages', 'shared', 'src', 'unified-network-interceptor.ts');

/** Where the Electron installer's copy of the interceptor bundle belongs, relative to the repo root. */
export const ELECTRON_INTERCEPTOR_OUTFILE = join('apps', 'electron', 'dist', 'interceptor.cjs');

const ROOT_DIR = join(import.meta.dir, '..', '..');

/**
 * Bundle the network interceptor to a single CJS file.
 *
 * `--bundle` makes it self-contained (only Node builtins stay external), which
 * is what lets it be `--require`d by the subprocess from anywhere with no
 * node_modules beside it.
 */
export function buildInterceptorBundle(opts: { rootDir: string; outfile: string }): void {
  const { rootDir, outfile } = opts;
  const source = join(rootDir, INTERCEPTOR_SOURCE);

  if (!existsSync(source)) {
    throw new Error(`pi-subprocess: interceptor source not found at ${source}`);
  }

  mkdirSync(dirname(outfile), { recursive: true });

  const proc = spawnSync(
    'bun',
    ['run', 'esbuild', source, '--bundle', '--platform=node', '--format=cjs', `--outfile=${outfile}`],
    // A bare `bun` needs the shell on Windows.
    { cwd: rootDir, stdio: 'inherit', shell: process.platform === 'win32' },
  );

  if (proc.status !== 0 || !existsSync(outfile)) {
    throw new Error(`pi-subprocess: interceptor build failed (exit ${proc.status ?? 'null'}) → ${outfile}`);
  }
}

/**
 * The Pi SDK's resize worker entry.
 *
 * Read from the package manifest rather than `createRequire().resolve` or a hard-coded path: the
 * package exports only `import` conditions, so CJS resolution cannot find it, and hoisting may
 * have placed it either at the root or beside the Pi package.
 */
function resolveResizeWorkerSource(): string {
  const packageJson = join('node_modules', '@earendil-works', 'pi-coding-agent', 'package.json');

  for (const base of [ROOT_DIR, join(ROOT_DIR, 'packages', 'pi-agent-server')]) {
    const manifest = join(base, packageJson);
    if (!existsSync(manifest)) continue;

    const pkg = JSON.parse(readFileSync(manifest, 'utf8')) as {
      exports?: Record<string, string | { import?: string }>
      main?: string
    };
    const root = pkg.exports?.['.'];
    const entry = typeof root === 'string' ? root : root?.import ?? pkg.main;
    if (!entry) continue;

    const source = join(dirname(manifest), dirname(entry), 'utils', RESIZE_WORKER_FILENAME);
    if (existsSync(source)) return source;
  }

  throw new Error(
    `pi-subprocess: ${RESIZE_WORKER_FILENAME} not found — is @earendil-works/pi-coding-agent installed?`,
  );
}

/**
 * Bundle the SDK's resize worker for Node.
 *
 * Image decoding and encoding are CPU-bound — a 4 MB JPEG takes ~2 s — and in the main bundle
 * that time is spent with the JSONL event loop blocked, which stalls streaming, aborts and tool
 * dispatch. Shipping this entry beside the bundle is what lets the SDK keep the work on a worker
 * thread; without it `resizeImage` silently falls back to resizing in-process.
 *
 * `@silvia-odwyer/photon-node` stays external here too; the worker resolves it from the
 * `node_modules` staged beside the bundle.
 */
export function buildPiResizeWorker(opts: { outfile: string }): string {
  const source = resolveResizeWorkerSource();
  mkdirSync(dirname(opts.outfile), { recursive: true });

  const proc = spawnSync(
    'bun',
    [
      'build', source,
      '--outfile', opts.outfile,
      '--target', 'node',
      '--format', 'esm',
      '--minify',
      '--keep-names',
      '--external', '@silvia-odwyer/photon-node',
    ],
    // A bare `bun` needs the shell on Windows.
    { cwd: ROOT_DIR, stdio: 'inherit', shell: process.platform === 'win32' },
  );

  if (proc.status !== 0 || !existsSync(opts.outfile)) {
    throw new Error(
      `pi-subprocess: resize worker build failed (exit ${proc.status ?? 'null'}) → ${opts.outfile}`,
    );
  }

  return opts.outfile;
}

/** The installed image codec, wherever the package manager put it. */
function resolvePhotonPackageDir(): string {
  for (const base of [ROOT_DIR, join(ROOT_DIR, 'packages', 'pi-agent-server')]) {
    const dir = join(base, PHOTON_PACKAGE_DIR);
    if (existsSync(join(dir, 'package.json'))) return dir;
  }
  throw new Error(`pi-subprocess: ${PHOTON_PACKAGE_DIR} not found — install it before building; without it every image attachment is dropped for the model`);
}

/**
 * A load check on the staged layout.
 *
 * Minification is the one build step that can turn working source into a file that fails to
 * parse or initialize, and the failure otherwise surfaces on the first session. Closing stdin
 * makes the server exit by itself; a non-zero exit means the artifact is not shippable.
 */
function verifyStagedBundle(destDir: string): void {
  const proc = spawnSync('node', [join(destDir, 'index.js')], {
    cwd: destDir,
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 30_000,
  });

  // No `node` on this build host: the staged artifact is still correct, just unverified.
  if (proc.error && (proc.error as NodeJS.ErrnoException).code === 'ENOENT') {
    console.warn('  ⚠ node not found on PATH — skipped the staged bundle load check');
    return;
  }

  if (proc.status !== 0) {
    const stderr = proc.stderr?.toString().trim().slice(-800) ?? '';
    throw new Error(`pi-subprocess: staged bundle failed to start (exit ${proc.status ?? 'null'})\n${stderr}`);
  }
}

/**
 * Move a built bundle, its worker and the image codec into `destDir`.
 *
 * Everything the subprocess resolves at runtime has to sit beside it, because a packaged install
 * carries no application `node_modules`:
 *
 *   index.js                          the bundle
 *   package.json                      `{"type":"module"}` for it
 *   image-resize-worker.js            the SDK's resize worker
 *   node_modules/@silvia-odwyer/photon-node/   image codec + its wasm
 */
export function stagePiSubprocess(opts: { bundle: string; destDir: string }): void {
  const { bundle, destDir } = opts;

  if (!existsSync(bundle)) {
    throw new Error(`pi-subprocess: bundle not found at ${bundle}`);
  }

  mkdirSync(destDir, { recursive: true });
  copyFileSync(bundle, join(destDir, 'index.js'));
  // `index.js` is ESM, and module type comes from the nearest package.json. Node 22.12+ sniffs
  // the syntax, but older runtimes (and `--no-experimental-detect-module`) read a `.js` as CJS
  // and fail on the first `import` — so state it instead of relying on inference.
  writeFileSync(join(destDir, 'package.json'), `${JSON.stringify({ type: 'module' }, null, 2)}\n`);

  // The codec keeps its own `__dirname`, so it travels as a package rather than as a patched
  // literal. Both bundles resolve it from here.
  cpSync(resolvePhotonPackageDir(), join(destDir, PHOTON_PACKAGE_DIR), { recursive: true, force: true });

  // The resize worker the SDK spawns beside the bundle.
  buildPiResizeWorker({ outfile: join(destDir, RESIZE_WORKER_FILENAME) });

  verifyStagedBundle(destDir);
}

if (import.meta.main) {
  const [, , command, target] = process.argv;
  const outfile = target
    ? (isAbsolute(target) ? target : resolve(process.cwd(), target))
    : undefined;

  try {
    if (command === 'interceptor') {
      const bundle = outfile ?? join(ROOT_DIR, ELECTRON_INTERCEPTOR_OUTFILE);
      buildInterceptorBundle({ rootDir: ROOT_DIR, outfile: bundle });
      console.log(`🛡️  Interceptor bundle built: ${bundle}`);
    } else if (command === 'worker') {
      const bundle = buildPiResizeWorker({
        outfile: outfile ?? join(ROOT_DIR, 'packages', 'pi-agent-server', 'dist', RESIZE_WORKER_FILENAME),
      });
      console.log(`🖼️  Resize worker built: ${bundle}`);
    } else {
      console.error('usage: bun scripts/build/pi-subprocess.ts <interceptor|worker> [<outfile>]');
      process.exit(1);
    }
  } catch (error) {
    console.error(`❌ ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
