/**
 * Explicit runtime helper exposed to conversation shells as a named command.
 *
 * We deliberately do not put the app's Python venv on PATH ahead of the user's own
 * interpreters. Instead the host writes a wrapper in a config-owned shim directory
 * that is added to PATH:
 *
 * - `craft-python` → the app's bundled/venv interpreter (same one the script tools use)
 *
 * The agent is told about this in the system prompt (`craft-python -m pip`, …), so
 * normal `python3` resolution still follows the user's own environment.
 */

import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CONFIG_DIR } from '../config/paths.ts';

export interface RuntimeShimOptions {
  /** Root that holds the shims directory; defaults to the app's CONFIG_DIR. */
  configDir?: string;
}

/** Directory put on PATH so the `craft-python` helper name resolves. */
export function runtimeShimsDir(configDir: string = CONFIG_DIR): string {
  return join(configDir, 'shims');
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/**
 * Shell snippet assigning `target` to an executable path.
 *
 * On Windows the same shim runs under several shells that do not accept a raw
 * drive path in `exec`: Git Bash/MSYS/Cygwin need `/c/...` (`cygpath -u`) and
 * WSL needs `/mnt/c/...` to reach the Windows binary. `.cmd` shims take the
 * untouched Windows path.
 */
function shellTargetScript(target: string): string {
  if (process.platform !== 'win32') {
    return `target=${shellQuote(target)}`;
  }
  return [
    `target=${shellQuote(target)}`,
    `case "$target" in`,
    `  [A-Za-z]:*)`,
    `    posix=$(printf '%s' "$target" | sed 's|\\\\|/|g')`,
    `    drive=$(printf '%s' "$posix" | cut -c1 | tr 'A-Z' 'a-z')`,
    `    rest=$(printf '%s' "$posix" | cut -c4-)`,
    `    if command -v cygpath >/dev/null 2>&1; then`,
    `      target=$(cygpath -u "$posix")`,
    `    elif [ -d "/mnt/$drive" ]; then`,
    `      target="/mnt/$drive/$rest"`,
    `    else`,
    `      target="/$drive/$rest"`,
    `    fi`,
    `    ;;`,
    `esac`,
  ].join('\n');
}

function writeShim(file: string, content: string): void {
  mkdirSync(dirname(file), { recursive: true });
  let existing: string | null = null;
  try {
    existing = readFileSync(file, 'utf-8');
  } catch {
    existing = null;
  }
  if (existing !== content) writeFileSync(file, content, 'utf-8');
  if (process.platform !== 'win32') {
    try {
      chmodSync(file, 0o755);
    } catch {
      // Best effort; the file may still be executable through mount defaults.
    }
  }
}

/** Windows needs a .cmd wrapper for cmd/PowerShell and an extensionless sh for Git Bash. */
function writeWindowsShims(dir: string, name: string, shellBody: string, cmdBody: string): void {
  writeShim(join(dir, name), shellBody);
  writeShim(join(dir, `${name}.cmd`), cmdBody);
}

/** Shell env hygiene shared by every Python wrapper we generate. */
function pythonShellEnv(forwardToWsl: boolean): string {
  const lines = [
    'unset PYTHONHOME',
    'PYTHONNOUSERSITE=1',
    'PYTHONUTF8=1',
    'PYTHONIOENCODING=utf-8',
    'export PYTHONNOUSERSITE PYTHONUTF8 PYTHONIOENCODING',
  ];
  // A WSL shell reaches the Windows interpreter through interop, which only forwards
  // variables listed in WSLENV; Git Bash ignores the extra variable.
  if (forwardToWsl) {
    lines.push('WSLENV="${WSLENV:+$WSLENV:}PYTHONNOUSERSITE:PYTHONUTF8:PYTHONIOENCODING"', 'export WSLENV');
  }
  return lines.join('\n');
}

const PYTHON_CMD_ENV = '@echo off\r\nset "PYTHONHOME="\r\nset "PYTHONNOUSERSITE=1"\r\nset "PYTHONUTF8=1"\r\nset "PYTHONIOENCODING=utf-8"\r\n';

function writePythonWrapper(dir: string, name: string, pythonPath: string): void {
  const shellBody = `#!/bin/sh\n${shellTargetScript(pythonPath)}\n${pythonShellEnv(process.platform === 'win32')}\nexec "$target" "$@"\n`;
  if (process.platform === 'win32') {
    const windowsPath = pythonPath.replace(/%/g, '%%');
    writeWindowsShims(dir, name, shellBody, `${PYTHON_CMD_ENV}"${windowsPath}" %*\r\n`);
  } else {
    writeShim(join(dir, name), shellBody);
  }
}

/** Directory holding `python` / `python3` wrappers used only as the PATH fallback. */
export function pythonFallbackShimsDir(configDir: string = CONFIG_DIR): string {
  return join(configDir, 'python-fallback');
}

/**
 * Create `craft-python` → the app-level venv interpreter. Returns the shims dir.
 */
export function ensureCraftPythonShim(
  pythonPath: string,
  options: RuntimeShimOptions = {},
): string {
  const dir = runtimeShimsDir(options.configDir);
  writePythonWrapper(dir, 'craft-python', pythonPath);
  return dir;
}

/**
 * Create `python` / `python3` wrappers for the fallback PATH entry, so a bare
 * `python3` in a shell without any system Python gets the same env hygiene as
 * `craft-python` (clears PYTHONHOME, forces UTF-8, hides user site-packages).
 */
export function ensurePythonFallbackShims(
  pythonPath: string,
  options: RuntimeShimOptions = {},
): string {
  const dir = pythonFallbackShimsDir(options.configDir);
  for (const name of ['python', 'python3']) writePythonWrapper(dir, name, pythonPath);
  return dir;
}
