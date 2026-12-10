import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { isAbsolute, join, resolve } from 'node:path';

export type ScriptRuntimeLanguage = 'python3' | 'node';

export interface ResolvedScriptRuntime {
  command: string;
  argsPrefix: string[];
  /** Extra environment for the child (e.g. `ELECTRON_RUN_AS_NODE`). */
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

function resolveBinaryOnPath(binary: string): string | null {
  const checker = process.platform === 'win32' ? 'where' : 'which';
  const result = spawnSync(checker, [binary], { encoding: 'utf8' });

  if (result.status !== 0) {
    return null;
  }

  const firstMatch = result.stdout
    ?.split(/\r?\n/)
    .map(line => line.trim())
    .find(Boolean);

  return firstMatch ?? null;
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

/**
 * Absolute path of the Bun executable running this process, when there is one.
 *
 * On Windows, PATH commonly exposes only `bun`/`bun.cmd` shims, which an argv
 * spawn (no shell) cannot execute — it fails with ENOENT. When the host is
 * itself Bun (`bun run`, `bun test`), our own executable is the reliable answer.
 */
function currentBunExecutable(): string | null {
  const bunVersion = (process.versions as Record<string, string | undefined>).bun;
  if (!bunVersion) return null;
  const execPath = process.execPath;
  return execPath && existsSync(execPath) ? execPath : null;
}

function getPlatformRuntimeDir(): string {
  return `${process.platform}-${process.arch}`;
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

function resolveBundledUv(ctx?: ResolveScriptRuntimeContext): string | null {
  const binary = process.platform === 'win32' ? 'uv.exe' : 'uv';
  const platformDir = getPlatformRuntimeDir();
  const resourcesBase = resolveResourcesBase(ctx);
  const appRoot = resolveAppRoot(ctx);

  const resourcesPath = getProcessResourcesPath();

  return firstExistingPath([
    resourcesBase ? join(resourcesBase, 'resources', 'bin', platformDir, binary) : '',
    appRoot ? join(appRoot, 'resources', 'bin', platformDir, binary) : '',
    resourcesPath ? join(resourcesPath, 'app', 'resources', 'bin', platformDir, binary) : '',
  ]);
}

function resolveBundledNode(ctx?: ResolveScriptRuntimeContext): string | null {
  const binary = process.platform === 'win32' ? 'node.exe' : 'node';
  const resourcesBase = resolveResourcesBase(ctx);
  const appRoot = resolveAppRoot(ctx);

  return firstExistingPath([
    resourcesBase ? join(resourcesBase, 'vendor', 'node', binary) : '',
    appRoot ? join(appRoot, 'vendor', 'node', binary) : '',
  ]);
}

function resolveBundledBun(ctx?: ResolveScriptRuntimeContext): string | null {
  const binary = process.platform === 'win32' ? 'bun.exe' : 'bun';
  const resourcesBase = resolveResourcesBase(ctx);
  const appRoot = resolveAppRoot(ctx);

  return firstExistingPath([
    resourcesBase ? join(resourcesBase, 'vendor', 'bun', binary) : '',
    appRoot ? join(appRoot, 'vendor', 'bun', binary) : '',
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
 * Bun, from the environment's override, the build's staged copy, or PATH (dev only).
 *
 * Kept only as the fallback for `node` on a Bun host (the headless server). The desktop app
 * runs its own Electron binary as Node instead; see {@link resolveScriptRuntime}.
 */
function resolveBunRuntime(
  ctx: ResolveScriptRuntimeContext | undefined,
  isPackaged: boolean,
): ResolvedScriptRuntime | null {
  if (process.env.CRAFT_BUN) {
    const cmd = isPackaged
      ? validatePackagedEnvRuntime(process.env.CRAFT_BUN, 'Bun')
      : process.env.CRAFT_BUN;
    return { command: cmd, argsPrefix: [], env: {}, source: 'env' };
  }

  const bundledBun = resolveBundledBun(ctx);
  if (bundledBun) {
    return { command: bundledBun, argsPrefix: [], env: {}, source: 'bundled' };
  }

  if (!isPackaged) {
    const selfBun = currentBunExecutable();
    if (selfBun) {
      return { command: selfBun, argsPrefix: [], env: {}, source: 'path' };
    }

    const bunPath = resolveBinaryOnPath('bun');
    if (bunPath) {
      return { command: bunPath, argsPrefix: [], env: {}, source: 'path' };
    }
  }

  return null;
}

/**
 * Resolve runtime command and fixed argument prefix for script execution tools.
 *
 * Resolution order:
 * - env override (CRAFT_UV / CRAFT_NODE)
 * - Electron's own binary as Node (desktop)
 * - bundled binary path (when available)
 * - PATH fallback (dev only)
 * - Bun host fallback for `node` (headless server)
 */
export function resolveScriptRuntime(
  language: ScriptRuntimeLanguage,
  ctx?: ResolveScriptRuntimeContext,
): ResolvedScriptRuntime {
  const isPackaged = inferPackagedMode(ctx);

  if (language === 'python3') {
    if (process.env.CRAFT_UV) {
      const cmd = isPackaged
        ? validatePackagedEnvRuntime(process.env.CRAFT_UV, 'Python/uv')
        : process.env.CRAFT_UV;

      return {
        command: cmd,
        argsPrefix: ['run', '--python', '3.12'],
        env: {},
        source: 'env',
      };
    }

    const bundledUv = resolveBundledUv(ctx);
    if (bundledUv) {
      return {
        command: bundledUv,
        argsPrefix: ['run', '--python', '3.12'],
        env: {},
        source: 'bundled',
      };
    }

    if (!isPackaged) {
      const uvPath = resolveBinaryOnPath('uv');
      if (uvPath) {
        return {
          command: uvPath,
          argsPrefix: ['run', '--python', '3.12'],
          env: {},
          source: 'path',
        };
      }
    }

    throw new Error(
      isPackaged
        ? 'Python runtime unavailable in packaged app: uv was not found in env or bundled resources.'
        : 'Python runtime unavailable: uv was not found. Configure CRAFT_UV or install uv on PATH.'
    );
  }

  if (language === 'node') {
    if (process.env.CRAFT_NODE) {
      const cmd = isPackaged
        ? validatePackagedEnvRuntime(process.env.CRAFT_NODE, 'Node')
        : process.env.CRAFT_NODE;
      return { command: cmd, argsPrefix: [], env: {}, source: 'env' };
    }

    // The desktop app is Electron: it already ships a Node (`process.execPath`), and running
    // that binary with `ELECTRON_RUN_AS_NODE` is what makes it a script runner rather than a
    // second copy of the app. Preferred over any Bun an old checkout may still have on disk.
    if (typeof process.versions?.electron === 'string') {
      return {
        command: process.execPath,
        argsPrefix: [],
        env: { ELECTRON_RUN_AS_NODE: '1' },
        source: 'bundled',
      };
    }

    const bundledNode = resolveBundledNode(ctx);
    if (bundledNode) {
      return { command: bundledNode, argsPrefix: [], env: {}, source: 'bundled' };
    }

    if (!isPackaged) {
      const nodePath = resolveBinaryOnPath('node');
      if (nodePath) {
        return { command: nodePath, argsPrefix: [], env: {}, source: 'path' };
      }
    }

    // No Node: fall back to Bun, which executes Node code. This is the headless-server layout.
    const bunFallback = resolveBunRuntime(ctx, isPackaged);
    if (bunFallback) return bunFallback;

    throw new Error(
      isPackaged
        ? 'No JavaScript runtime in packaged app: neither Node nor Bun was found in env or bundled resources.'
        : 'No JavaScript runtime: configure CRAFT_NODE or CRAFT_BUN, or install node or bun on PATH.'
    );
  }

  throw new Error(`Unsupported script runtime: ${language as string}`);
}
