import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { isAbsolute, join, resolve } from 'node:path';

export interface ResolvedScriptRuntime {
  command: string;
  argsPrefix: string[];
  /** Extra environment for the child (kept for callers that merge it into the spawn env). */
  env: NodeJS.ProcessEnv;
  source: 'env' | 'bundled' | 'path';
}

export interface ResolveScriptRuntimeContext {
  /**
   * Whether host app is packaged. Defaults to CRAFT_IS_PACKAGED=1.
   * In packaged mode, PATH fallback is blocked by default.
   */
  isPackaged?: boolean;

  /**
   * Optional explicit app root path (usually Electron app.getAppPath()).
   */
  appRootPath?: string;

  /**
   * Optional explicit resources base used by Electron startup.
   * Typically:
   * - packaged: <process.resourcesPath>/app
   * - dev: <repo>/apps/electron
   */
  resourcesBasePath?: string;
}

/**
 * Windows PATH entries for Python are often pyenv-win `.bat` shims (or extensionless
 * shims) that `spawn` cannot start directly. Ask the shim for the real interpreter it
 * would run and use that executable.
 */
function probeWindowsPythonExecutable(): string | null {
  const comspec = process.env.ComSpec || 'cmd.exe';
  for (const candidate of ['python3', 'python']) {
    // Feed the probe from stdin so cmd.exe needs no quoting for the Python source.
    const probe = spawnSync(comspec, ['/d', '/c', `${candidate} -`], {
      input: 'import sys; sys.stdout.write(sys.executable)',
      encoding: 'utf8',
      windowsHide: true,
      timeout: 10_000,
    });
    const resolved = probe.stdout?.trim();
    if (probe.status === 0 && resolved && existsSync(resolved)) {
      return resolved;
    }
  }
  return null;
}

function resolveBinaryOnPath(binary: string): string | null {
  const checker = process.platform === 'win32' ? 'where' : 'which';
  const result = spawnSync(checker, [binary], { encoding: 'utf8' });

  if (result.status === 0) {
    const matches = (result.stdout ?? '')
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean);
    for (const match of matches) {
      if (!existsSync(match)) continue;
      // Only real .exe files are argv-spawnable on Windows (.bat/.cmd need a shell).
      if (process.platform === 'win32' && !/\.exe$/i.test(match)) continue;
      return match;
    }
  }

  if (process.platform === 'win32') {
    return probeWindowsPythonExecutable();
  }

  return null;
}

function firstExistingPath(candidates: string[]): string | null {
  for (const candidate of candidates) {
    if (!candidate) continue;
    const resolvedCandidate = resolve(candidate);
    if (existsSync(resolvedCandidate)) {
      return resolvedCandidate;
    }
  }
  return null;
}

function inferPackagedMode(ctx?: ResolveScriptRuntimeContext): boolean {
  if (typeof ctx?.isPackaged === 'boolean') return ctx.isPackaged;
  // Both encodings are live: Electron main sets '1' at startup but re-sets
  // 'true' at app-ready (the logger/headless contract). Accepting only '1'
  // silently disabled packaged-mode hardening after app-ready.
  return process.env.CRAFT_IS_PACKAGED === '1' || process.env.CRAFT_IS_PACKAGED === 'true';
}

function getProcessResourcesPath(): string | undefined {
  return (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
}

function resolveResourcesBase(ctx?: ResolveScriptRuntimeContext): string | null {
  const explicit = ctx?.resourcesBasePath || process.env.CRAFT_RESOURCES_BASE;
  if (explicit) return resolve(explicit);

  const resourcesPath = getProcessResourcesPath();
  if (resourcesPath) {
    const packagedCandidate = join(resourcesPath, 'app');
    if (existsSync(packagedCandidate)) return packagedCandidate;
  }

  return null;
}

function resolveAppRoot(ctx?: ResolveScriptRuntimeContext): string | null {
  const explicit = ctx?.appRootPath || process.env.CRAFT_APP_ROOT;
  return explicit ? resolve(explicit) : null;
}

function bundledPythonRelativePath(): string[] {
  const platformKey = `${process.platform}-${process.arch}`;
  return process.platform === 'win32'
    ? ['python', platformKey, 'python.exe']
    : ['python', platformKey, 'bin', 'python3'];
}

/**
 * Absolute path of the Python interpreter shipped with the app, if this install carries one.
 *
 * Layout: `resources/python/<platform>-<arch>/` — the interpreter is `python.exe` at the
 * root on Windows and `bin/python3` on Unix. Looked up under the same roots the bundled
 * assets and runtime resolvers use.
 */
export function resolveBundledPython(ctx?: ResolveScriptRuntimeContext): string | null {
  const rel = bundledPythonRelativePath();
  const resourcesBase = resolveResourcesBase(ctx);
  const appRoot = resolveAppRoot(ctx);
  const bundledAssetsRoot = process.env.CRAFT_BUNDLED_ASSETS_ROOT?.trim();
  const resourcesPathEnv = process.env.CRAFT_RESOURCES_PATH?.trim();
  const resourcesPath = getProcessResourcesPath();

  return firstExistingPath([
    resourcesBase ? join(resourcesBase, 'resources', ...rel) : '',
    appRoot ? join(appRoot, 'resources', ...rel) : '',
    bundledAssetsRoot ? join(bundledAssetsRoot, 'resources', ...rel) : '',
    resourcesPathEnv ? join(resourcesPathEnv, ...rel) : '',
    resourcesPath ? join(resourcesPath, 'app', 'resources', ...rel) : '',
  ]);
}

function validatePackagedEnvRuntime(command: string, label: string): string {
  const hasPathSeparator = command.includes('/') || command.includes('\\');

  if (!isAbsolute(command) && !hasPathSeparator) {
    throw new Error(
      `${label} runtime from env is not an absolute/bundled path (${command}). ` +
      'Packaged builds do not allow PATH-based runtime resolution. Configure an absolute CRAFT_* path or ship a bundled runtime.'
    );
  }

  const resolvedCommand = resolve(command);
  if (!existsSync(resolvedCommand)) {
    throw new Error(
      `${label} runtime from env does not exist: ${resolvedCommand}. ` +
      'Configure a valid absolute CRAFT_* path or ship a bundled runtime.'
    );
  }

  return resolvedCommand;
}

/**
 * Resolve the Python interpreter used by the script execution tools.
 *
 * Resolution order:
 * - `CRAFT_PYTHON` (the app-level venv interpreter the host prepares at startup)
 * - the bundled Python shipped under `resources/python/<platform>-<arch>/`
 * - PATH fallback (`python3`/`python`) in non-packaged runs only
 *
 * Script tools run Python only. Nothing is downloaded at run time: the interpreter is
 * part of the app, and the host builds the writable venv from it.
 */
export function resolveScriptRuntime(
  ctx?: ResolveScriptRuntimeContext,
): ResolvedScriptRuntime {
  const isPackaged = inferPackagedMode(ctx);

  const envPython = process.env.CRAFT_PYTHON?.trim();
  if (envPython) {
    const cmd = isPackaged ? validatePackagedEnvRuntime(envPython, 'Python') : envPython;

    return {
      command: cmd,
      argsPrefix: [],
      env: {},
      source: 'env',
    };
  }

  const bundledPython = resolveBundledPython(ctx);
  if (bundledPython) {
    return {
      command: bundledPython,
      argsPrefix: [],
      env: {},
      source: 'bundled',
    };
  }

  if (!isPackaged) {
    const pythonPath = resolveBinaryOnPath('python3') ?? resolveBinaryOnPath('python');
    if (pythonPath) {
      return {
        command: pythonPath,
        argsPrefix: [],
        env: {},
        source: 'path',
      };
    }
  }

  throw new Error(
    isPackaged
      ? 'Python runtime unavailable in packaged app: the bundled Python interpreter was not found.'
      : 'Python runtime unavailable: install python3 on PATH, configure CRAFT_PYTHON, or stage the bundled Python (bun run fetch:python).'
  );
}
