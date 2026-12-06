/**
 * The picture renderer, loaded where the package actually keeps it.
 *
 * `sharp` is a native module: it cannot live inside the single-file CJS bundle the desktop ships,
 * and a packaged app has no `app/node_modules`. What it does carry is the copy `build:cli-tools`
 * stages beside `img-tool` (`resources/cli-tools/dist/node_modules/sharp`), so the loader tries
 * normal resolution first and then that copy — the same rule `onnx-detector.ts` follows for the
 * ONNX runtime.
 *
 * Loading is lazy on purpose. At module scope it would make every host that merely imports
 * `@craft-agent/shared/masking` — including the Electron main bundle, through `SessionManager` —
 * require sharp before the window opens, and an installed app would die with
 * `Cannot find module 'sharp'`.
 */

type Sharp = typeof import('sharp');

let cached: Promise<Sharp> | undefined;

/**
 * Candidate directories, most specific first. Exported for diagnostics and tests.
 *
 * `CRAFT_CLI_TOOLS` is the directory the Electron main process advertises (and the Pi subprocess
 * inherits); the `resourcesPath` roots cover a packaged install whose env is not set yet, with both
 * layouts because Windows/Linux put app files under `resources/app` and macOS ships them there too.
 */
export function sharpCandidates(): string[] {
  const override = process.env.CRAFT_SHARP_DIR?.trim();
  const cliTools = process.env.CRAFT_CLI_TOOLS?.trim();
  const resources = (process as { resourcesPath?: string }).resourcesPath ?? '';
  const roots = [resources, resources ? `${resources}/app` : ''].filter(Boolean);
  const packaged = roots.map((root) => `${root}/resources/cli-tools/dist/node_modules/sharp`);
  return [override, cliTools ? `${cliTools}/node_modules/sharp` : '', ...packaged].filter(
    (candidate): candidate is string => Boolean(candidate),
  );
}

async function resolveSharp(): Promise<Sharp> {
  const failures: string[] = [];
  try {
    return (await import('sharp')).default;
  } catch (error) {
    failures.push((error as Error).message);
  }

  const { pathToFileURL } = await import('node:url');
  for (const dir of sharpCandidates()) {
    try {
      const loaded = (await import(pathToFileURL(`${dir}/lib/index.js`).href)) as {
        default?: Sharp;
      };
      const sharp = loaded.default;
      if (typeof sharp === 'function') return sharp;
      failures.push(`${dir}: loaded but is not the sharp function`);
    } catch (error) {
      failures.push(`${dir}: ${(error as Error).message}`);
    }
  }

  throw new Error(`sharp is not available, so picture masking cannot run. Tried: ${failures.join('; ')}`);
}

/** Load sharp once. Callers await this inside functions, never at module scope. */
export function loadSharp(): Promise<Sharp> {
  cached ??= resolveSharp();
  return cached;
}
