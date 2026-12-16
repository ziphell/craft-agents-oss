/**
 * Read the OS base PATH for the environment snapshot.
 *
 * Windows: merge the machine + user registry PATH values (new installers append
 * there). macOS/Linux: ask the person's login shell, which is where .zshrc/.bashrc
 * exports (nvm, pyenv, cargo, …) end up. Both are meant to run in the background on
 * a TTL — never synchronously on the command path.
 */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const LOGIN_PATH_BEGIN = '__CRAFT_LOGIN_PATH_BEGIN__';
export const LOGIN_PATH_END = '__CRAFT_LOGIN_PATH_END__';

/** Extract PATH from `reg query <key> /v Path` output, or null when absent. */
export function parseRegistryPath(output: string): string | null {
  const match = output.match(/^\s*Path\s+REG_(?:EXPAND_)?SZ\s+(.*)$/im);
  const value = match?.[1]?.trim();
  return value ? value : null;
}

/** Expand `%VAR%` references using `env` (case-insensitive, Windows semantics). */
export function expandWindowsEnvVars(
  value: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  if (!value.includes('%')) return value;
  const lookup = new Map<string, string>();
  for (const [key, entry] of Object.entries(env)) {
    if (typeof entry === 'string') lookup.set(key.toLowerCase(), entry);
  }
  return value.replace(/%([^%]+)%/g, (whole, name: string) => lookup.get(name.toLowerCase()) ?? whole);
}

/** Extract the PATH printed by the login shell command below. */
export function extractLoginShellPath(output: string): string | null {
  const start = output.lastIndexOf(LOGIN_PATH_BEGIN);
  if (start < 0) return null;
  const rest = output.slice(start + LOGIN_PATH_BEGIN.length);
  const end = rest.indexOf(LOGIN_PATH_END);
  if (end < 0) return null;
  const value = rest.slice(0, end).trim();
  return value.length > 0 ? value : null;
}

async function queryRegistryPath(key: string): Promise<string | null> {
  try {
    const result = await execFileAsync(
      'reg.exe',
      ['query', key, '/v', 'Path'],
      { encoding: 'utf8', windowsHide: true, timeout: 3_000 },
    ) as { stdout: string };
    return parseRegistryPath(String(result.stdout));
  } catch {
    return null;
  }
}

/**
 * Machine PATH followed by User PATH, expanded. Null when neither key answers
 * (caller keeps the previous snapshot).
 */
export async function readWindowsBasePath(
  env: NodeJS.ProcessEnv = process.env,
): Promise<string | null> {
  const [machine, user] = await Promise.all([
    queryRegistryPath('HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment'),
    queryRegistryPath('HKCU\\Environment'),
  ]);
  const values = [machine, user]
    .filter((value): value is string => !!value)
    .map((value) => expandWindowsEnvVars(value, env))
    .filter((value) => value.length > 0);
  return values.length > 0 ? values.join(';') : null;
}

/** Ask the login shell for its PATH (macOS / Linux). */
export async function readLoginShellBasePath(): Promise<string | null> {
  if (process.platform === 'win32') return null;
  const shell = process.env.SHELL || (process.platform === 'darwin' ? '/bin/zsh' : '/bin/bash');
  const env: NodeJS.ProcessEnv = {
    APPLE_SUPPRESS_DEVELOPER_TOOL_POPUP: '1',
    GIT_TERMINAL_PROMPT: '0',
    TERM: 'xterm-256color',
    SHELL: shell,
  };
  for (const key of ['HOME', 'USER', 'TMPDIR'] as const) {
    const value = process.env[key];
    if (value) env[key] = value;
  }
  try {
    const result = await execFileAsync(
      shell,
      ['-l', '-i', '-c', `printf '${LOGIN_PATH_BEGIN}%s${LOGIN_PATH_END}' "$PATH"`],
      { encoding: 'utf8', timeout: 5_000, env },
    ) as { stdout: string };
    return extractLoginShellPath(String(result.stdout));
  } catch {
    return null;
  }
}
