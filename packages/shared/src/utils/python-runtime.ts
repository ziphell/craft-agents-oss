/**
 * App-level Python runtime.
 *
 * The interpreter ships inside the app (`resources/python/<platform>-<arch>/`); this
 * module turns it into one writable venv under the config directory, used by the
 * script tools (`transform_data`, `script_sandbox`, automations) and offered to
 * shells only as a fallback when the machine has no usable Python of its own.
 *
 * Why a venv instead of running the shipped interpreter directly:
 * - the shipped tree lives inside signed app files (macOS) or a read-only mount
 *   (Linux AppImage), so `pip install` cannot write there;
 * - app upgrades replace the shipped tree — a venv is rebuilt when its base path
 *   changes, while pip-installed packages stay in the config directory.
 *
 * Nothing here downloads anything at runtime.
 */

import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { resolveBundledPython } from '@craft-agent/session-tools-core';
import { CONFIG_DIR } from '../config/paths.ts';

/** Marker recording which bundled interpreter the venv was created from. */
const BASE_MARKER = '.craft-python-base';

export interface PythonRuntime {
  /** True when the venv interpreter exists and can be put on PATH. */
  ready: boolean;
  /** Interpreter inside the app-level venv (empty when not ready). */
  python: string;
  /** Directory to put on PATH: `<venv>/bin` or `<venv>/Scripts` (empty when not ready). */
  binDir: string;
  venvDir: string;
  /** Bundled interpreter the venv was built from, when one was found. */
  basePython: string | null;
  /** Why the runtime is not ready (for logs; not shown to the agent). */
  error?: string;
}

export interface EnsurePythonRuntimeOptions {
  /** Config root that holds the venv; defaults to the app's CONFIG_DIR. */
  configDir?: string;
  /** Override the bundled interpreter lookup (tests). */
  basePython?: string | null;
  /** Test seam for venv creation. */
  createVenv?: (basePython: string, venvDir: string) => { status: number | null; stderr: string };
}

export interface AppPythonPaths {
  venvDir: string;
  binDir: string;
  venvPython: string;
}

/** Where the app-level venv lives and which interpreter inside it to run. */
export function appPythonPaths(
  configDir: string = CONFIG_DIR,
  platform: NodeJS.Platform = process.platform,
): AppPythonPaths {
  const venvDir = join(configDir, 'pyenv');
  const win = platform === 'win32';
  const binDir = win ? join(venvDir, 'Scripts') : join(venvDir, 'bin');
  const venvPython = join(binDir, win ? 'python.exe' : 'python3');
  return { venvDir, binDir, venvPython };
}

function defaultCreateVenv(
  basePython: string,
  venvDir: string,
): { status: number | null; stderr: string } {
  // `--without-pip` keeps creation fast (~0.1s vs ~5s for ensurepip); the venv sees the
  // bundled interpreter's pip through system-site-packages and our pip entry points
  // wrap `python -m pip`, so installs still land in the venv.
  const result = spawnSync(
    basePython,
    ['-m', 'venv', '--without-pip', '--system-site-packages', venvDir],
    {
      encoding: 'utf-8',
      timeout: 120_000,
      windowsHide: true,
    },
  );
  const errorText = result.error ? `\n${result.error.message}` : '';
  return { status: result.status, stderr: `${result.stderr ?? ''}${errorText}` };
}

/** Identify the Python major.minor shipped at `basePython` (e.g. `python312.dll` / `python3.12`). */
function pythonVersionTag(basePython: string): string {
  try {
    if (process.platform === 'win32') {
      const dll = readdirSync(dirname(basePython)).find((name) => /^python\d+\.dll$/i.test(name));
      return dll ?? '';
    }
    const libDir = join(dirname(basePython), '..', 'lib');
    const dir = existsSync(libDir)
      ? readdirSync(libDir).find((name) => /^python3\.\d+$/.test(name))
      : undefined;
    return dir ?? '';
  } catch {
    return '';
  }
}

function runtimeMarker(basePython: string): string {
  return `${basePython}|${pythonVersionTag(basePython)}`;
}

/**
 * The venv is created without pip entry points; expose `pip`/`pip3` as thin wrappers
 * around the venv interpreter's `python -m pip` (which resolves the bundled pip via
 * system-site-packages and installs into the venv).
 */
function ensurePipEntryPoints(paths: AppPythonPaths): void {
  // Same env hygiene as the craft-python shim: a host PYTHONHOME would point the
  // interpreter at the wrong stdlib, and ~/.local packages must not shadow the venv's.
  const shHeader = '#!/bin/sh\nunset PYTHONHOME\nPYTHONNOUSERSITE=1\nPYTHONUTF8=1\nPYTHONIOENCODING=utf-8\nexport PYTHONNOUSERSITE PYTHONUTF8 PYTHONIOENCODING\n';
  if (process.platform !== 'win32') {
    const script = `${shHeader}exec "$(dirname "$0")/python3" -m pip "$@"\n`;
    for (const name of ['pip', 'pip3']) {
      const file = join(paths.binDir, name);
      writeFileSync(file, script, 'utf-8');
      chmodSync(file, 0o755);
    }
    return;
  }

  // Git Bash finds the extensionless shell script; cmd/PowerShell use the .cmd wrapper.
  const shellScript = `${shHeader}exec "$(dirname "$0")/python.exe" -m pip "$@"\n`;
  const cmdScript = '@echo off\r\nset "PYTHONHOME="\r\nset "PYTHONNOUSERSITE=1"\r\nset "PYTHONUTF8=1"\r\nset "PYTHONIOENCODING=utf-8"\r\n"%~dp0python.exe" -m pip %*\r\n';
  for (const name of ['pip', 'pip3']) {
    writeFileSync(join(paths.binDir, name), shellScript, 'utf-8');
    writeFileSync(join(paths.binDir, `${name}.cmd`), cmdScript, 'utf-8');
  }
}

function venvMatchesBase(markerPath: string, venvPython: string, basePython: string): boolean {
  try {
    return existsSync(venvPython) && readFileSync(markerPath, 'utf-8').trim() === runtimeMarker(basePython);
  } catch {
    return false;
  }
}

/**
 * Ensure the app-level venv exists for the bundled Python, rebuilding it when its
 * base interpreter path changed (app upgrade, Linux AppImage remount).
 */
export function ensureAppPythonRuntime(options: EnsurePythonRuntimeOptions = {}): PythonRuntime {
  const configDir = options.configDir ?? CONFIG_DIR;
  const paths = appPythonPaths(configDir);
  const basePython = options.basePython !== undefined ? options.basePython : resolveBundledPython();

  if (!basePython || !existsSync(basePython)) {
    return {
      ready: false,
      python: '',
      binDir: '',
      venvDir: paths.venvDir,
      basePython: basePython ?? null,
      error: basePython
        ? `Bundled Python not found at ${basePython}`
        : 'Bundled Python is not staged in this build',
    };
  }

  const markerPath = join(paths.venvDir, BASE_MARKER);
  if (!venvMatchesBase(markerPath, paths.venvPython, basePython)) {
    const createVenv = options.createVenv ?? defaultCreateVenv;
    rmSync(paths.venvDir, { recursive: true, force: true });
    mkdirSync(dirname(paths.venvDir), { recursive: true });

    const created = createVenv(basePython, paths.venvDir);
    if (created.status !== 0 || !existsSync(paths.venvPython)) {
      return {
        ready: false,
        python: '',
        binDir: '',
        venvDir: paths.venvDir,
        basePython,
        error: `Creating the Python environment failed: ${created.stderr.trim() || `exit ${created.status}`}`,
      };
    }

    writeFileSync(markerPath, runtimeMarker(basePython), 'utf-8');
  }

  // Keep the helper entry points in sync even when an existing venv is reused, so
  // venvs created by older versions pick up alias/script updates.
  if (process.platform === 'win32') {
    // Windows venvs ship python.exe only; the agent habitually types `python3`.
    const alias = join(paths.binDir, 'python3.exe');
    if (!existsSync(alias)) copyFileSync(paths.venvPython, alias);
  }
  ensurePipEntryPoints(paths);

  return {
    ready: true,
    python: paths.venvPython,
    binDir: paths.binDir,
    venvDir: paths.venvDir,
    basePython,
  };
}

/**
 * Expose the app's Python to internal script tools via `CRAFT_PYTHON`.
 *
 * PATH and `VIRTUAL_ENV` are deliberately left alone: developer Pythons on PATH
 * (pyenv/conda/project venvs) must keep winning in shell sessions, and exporting
 * `VIRTUAL_ENV` globally would make tools like `uv pip` target our venv instead of
 * the project's environment. The shell PATH fallback is handled by the environment
 * snapshot (`env-snapshot.ts`), which only surfaces this venv when the machine has
 * no usable Python of its own.
 */
export function applyPythonRuntimeEnv(runtime: PythonRuntime): boolean {
  if (!runtime.ready) return false;
  process.env.CRAFT_PYTHON = runtime.python;
  return true;
}

/** Convenience: ensure the runtime and expose it to this process's children. */
export function preparePythonRuntimeEnv(options: EnsurePythonRuntimeOptions = {}): PythonRuntime {
  const runtime = ensureAppPythonRuntime(options);
  applyPythonRuntimeEnv(runtime);
  return runtime;
}
