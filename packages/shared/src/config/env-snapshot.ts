/**
 * The host's effective environment snapshot: PATH + proxy variables.
 *
 * Long-lived child processes (Pi / Claude subprocesses, shell sessions, MCP stdio
 * servers) take their environment when they are spawned. This module is the single
 * place that decides what that environment is, and bumps `version` whenever the
 * effective value actually changes — the session layer uses the version to rotate
 * stale subprocesses at the next turn boundary.
 *
 * Only PATH and proxy variables are managed here. Nothing else is refreshed from the
 * OS (secrets and user tokens stay as the process inherited them at launch).
 */

import { accessSync, constants, existsSync, statSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { getNetworkProxySettings } from './storage.ts';

export interface EnvSnapshot {
  /** Bumped only when the effective PATH or proxy overlay changes. */
  version: number;
  /** Effective PATH: overlay entries (first) + OS base PATH (deduped). */
  path: string;
  proxy: Record<string, string>;
}

interface SnapshotState {
  initialized: boolean;
  version: number;
  basePath: string;
  overlayEntries: string[];
  fallbackEntries: string[];
  effectivePath: string;
  pathKey: string;
  systemProxyEnv: Record<string, string>;
  proxyOverlay: Record<string, string>;
  managedProxyKeys: Set<string>;
}

const state: SnapshotState = {
  initialized: false,
  version: 1,
  basePath: '',
  overlayEntries: [],
  fallbackEntries: [],
  effectivePath: '',
  pathKey: 'PATH',
  systemProxyEnv: {},
  proxyOverlay: {},
  managedProxyKeys: new Set(),
};

/** Values a proxy key had before the snapshot first managed it (restored when released). */
const baselineProxyValues = new Map<string, string | undefined>();

function detectPathKey(env: NodeJS.ProcessEnv = process.env): string {
  return Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
}

function pathCompareKey(entry: string, platform: NodeJS.Platform = process.platform): string {
  const trimmed = entry.replace(/[\\/]+$/, '');
  return platform === 'win32' ? trimmed.toLowerCase() : trimmed;
}

function splitPath(value: string | undefined): string[] {
  if (!value) return [];
  return value.split(delimiter).filter((entry) => entry.length > 0);
}

function normalizePathForCompare(value: string): string {
  return splitPath(value).map((entry) => pathCompareKey(entry)).join('\0');
}

function dedupePathEntries(
  entries: readonly string[],
  platform: NodeJS.Platform = process.platform,
): string {
  const merged: string[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const trimmed = entry.replace(/[\\/]+$/, '');
    if (!trimmed) continue;
    const key = pathCompareKey(trimmed, platform);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(entry);
  }
  return merged.join(delimiter);
}

/** Effective PATH: our overlay entries first, then the OS base PATH, deduped. */
export function mergePathEntries(
  overlay: readonly string[],
  basePath: string,
  platform: NodeJS.Platform = process.platform,
): string {
  return dedupePathEntries([...overlay, ...splitPath(basePath)], platform);
}

function isExecutableFile(filePath: string, platform: NodeJS.Platform): boolean {
  try {
    if (!statSync(filePath).isFile()) return false;
    if (platform === 'win32') return true;
    accessSync(filePath, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Whether the OS base PATH already resolves to a usable Python. Used to decide if
 * the app's bundled Python should join PATH as a fallback: when the machine has its
 * own Python (pyenv/conda/Homebrew/system), we stay out of the way entirely.
 */
export function basePathProvidesPython(
  basePath: string,
  platform: NodeJS.Platform = process.platform,
): boolean {
  // Windows: native installs ship .exe, pyenv-win installs extensionless shims
  // (Git Bash) and .bat shims (cmd/PowerShell); all count as a usable user Python.
  const candidates = platform === 'win32'
    ? ['python.exe', 'python3.exe', 'python.bat', 'python3.bat', 'python.cmd', 'python3.cmd', 'python', 'python3']
    : ['python3'];
  for (const rawDir of splitPath(basePath)) {
    const dir = rawDir.replace(/^"|"$/g, '');
    if (!dir) continue;
    // Windows Store aliases are stubs that open the Store instead of running Python.
    if (platform === 'win32' && /(^|[\\/])WindowsApps([\\/]|$)/i.test(dir)) continue;
    for (const name of candidates) {
      const candidate = join(dir, name);
      if (platform === 'darwin' && candidate === '/usr/bin/python3') {
        // The system stub only works when Command Line Tools / Xcode is installed.
        const hasDevTools = existsSync('/Library/Developer/CommandLineTools/usr/bin/python3')
          || existsSync('/Applications/Xcode.app/Contents/Developer/usr/bin/python3');
        if (!hasDevTools) continue;
      }
      if (isExecutableFile(candidate, platform)) return true;
    }
  }
  return false;
}

/**
 * Compose the effective PATH. When the user already has a Python on PATH we never
 * inject ours; when they don't, the fallback entries come first (so they beat broken
 * stubs such as macOS's `/usr/bin/python3` or the Windows Store alias).
 */
function computeEffectivePath(
  basePath: string,
  overlay: readonly string[],
  fallback: readonly string[],
  platform: NodeJS.Platform = process.platform,
): string {
  const hasUserPython = basePathProvidesPython(basePath, platform);
  const entries = hasUserPython
    ? [...overlay, ...splitPath(basePath)]
    : [...overlay, ...fallback, ...splitPath(basePath)];
  return dedupePathEntries(entries, platform);
}

function ensureInitialized(): void {
  if (state.initialized) return;
  state.pathKey = detectPathKey(process.env);
  state.basePath = process.env[state.pathKey] ?? '';
  state.effectivePath = computeEffectivePath(
    state.basePath,
    state.overlayEntries,
    state.fallbackEntries,
  );
  state.initialized = true;
}

function normalizeProxyVars(vars: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(vars)) {
    if (typeof value === 'string' && value.length > 0) out[key] = value;
  }
  return out;
}

function proxyMapsEqual(a: Record<string, string>, b: Record<string, string>): boolean {
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every((key) => a[key] === b[key]);
}

/** Mirrors the previous `getProxyEnvVars()` in `proxy-env.ts`. */
export function computeProxyEnvFromSettings(): Record<string, string> {
  const settings = getNetworkProxySettings();
  if (settings?.mode === 'system') return normalizeProxyVars(state.systemProxyEnv);
  if (settings?.mode !== 'custom') return {};

  const env: Record<string, string> = {};
  if (settings.httpProxy) {
    env.HTTP_PROXY = settings.httpProxy;
    env.http_proxy = settings.httpProxy;
  }
  if (settings.httpsProxy) {
    env.HTTPS_PROXY = settings.httpsProxy;
    env.https_proxy = settings.httpsProxy;
  }
  if (settings.noProxy) {
    env.NO_PROXY = settings.noProxy;
    env.no_proxy = settings.noProxy;
  }
  // Fallback for tools that only read ALL_PROXY; prefer the HTTPS proxy when both differ.
  const allProxy = settings.httpsProxy || settings.httpProxy;
  if (allProxy) {
    env.ALL_PROXY = allProxy;
    env.all_proxy = allProxy;
  }
  return env;
}

function applyPathToProcessEnv(): void {
  const key = detectPathKey(process.env);
  state.pathKey = key;
  process.env[key] = state.effectivePath;
}

function applyProxyOverlayToProcessEnv(next: Record<string, string>): void {
  for (const key of state.managedProxyKeys) {
    if (!(key in next)) {
      const original = baselineProxyValues.get(key);
      if (original === undefined) delete process.env[key];
      else process.env[key] = original;
      baselineProxyValues.delete(key);
    }
  }
  // Capture baselines before writing anything: on Windows process.env is
  // case-insensitive, so reading `http_proxy` after setting `HTTP_PROXY` would
  // see our own value.
  for (const key of Object.keys(next)) {
    if (!state.managedProxyKeys.has(key)) {
      baselineProxyValues.set(key, process.env[key]);
    }
  }
  for (const [key, value] of Object.entries(next)) {
    process.env[key] = value;
  }
  state.managedProxyKeys = new Set(Object.keys(next));
  state.proxyOverlay = { ...next };
}

export interface ConfigureEnvSnapshotOptions {
  /** OS base PATH to keep under our overlay entries. Defaults to current process PATH. */
  basePath?: string;
  /** Entries our host owns (resources/bin, …), always first. */
  overlayPathEntries?: string[];
  /**
   * Fallback entries (the app’s Python venv bin) used only when the OS base PATH
   * has no Python of its own — so project/developer Pythons always win.
   */
  fallbackPathEntries?: string[];
  /** Initial proxy overlay (usually computed from settings at startup). */
  proxy?: Record<string, string>;
}

/**
 * Initialize (or reconfigure) the snapshot and mirror it into `process.env`, so any
 * spawn that simply inherits `process.env` sees the same values.
 */
export function configureEnvSnapshot(options: ConfigureEnvSnapshotOptions = {}): EnvSnapshot {
  ensureInitialized();

  const pathChanged = options.basePath !== undefined
    || options.overlayPathEntries !== undefined
    || options.fallbackPathEntries !== undefined;
  const nextBase = options.basePath ?? state.basePath;
  const nextOverlay = options.overlayPathEntries ?? state.overlayEntries;
  const nextFallback = options.fallbackPathEntries ?? state.fallbackEntries;
  const nextEffective = computeEffectivePath(nextBase, nextOverlay, nextFallback);
  const effectiveChanged = normalizePathForCompare(nextEffective) !== normalizePathForCompare(state.effectivePath);
  if (pathChanged || effectiveChanged) {
    state.basePath = nextBase;
    state.overlayEntries = [...nextOverlay];
    state.fallbackEntries = [...nextFallback];
    if (effectiveChanged) {
      state.effectivePath = nextEffective;
    }
  }
  applyPathToProcessEnv();

  let proxyChanged = false;
  if (options.proxy !== undefined) {
    const next = normalizeProxyVars(options.proxy);
    if (!proxyMapsEqual(next, state.proxyOverlay)) {
      applyProxyOverlayToProcessEnv(next);
      proxyChanged = true;
    }
  }

  if (effectiveChanged || proxyChanged) {
    state.version += 1;
  }

  return getEnvSnapshot();
}

/**
 * Replace the OS base PATH (overlay stays in front). Returns true when the effective
 * PATH changed (and the snapshot version was bumped).
 */
export function setEnvBasePath(basePath: string): boolean {
  ensureInitialized();
  const nextEffective = computeEffectivePath(
    basePath,
    state.overlayEntries,
    state.fallbackEntries,
  );
  if (normalizePathForCompare(nextEffective) === normalizePathForCompare(state.effectivePath)) {
    state.basePath = basePath;
    return false;
  }
  state.basePath = basePath;
  state.effectivePath = nextEffective;
  applyPathToProcessEnv();
  state.version += 1;
  return true;
}

/** Replace the effective proxy variables. Returns true when they changed. */
export function setProxyEnvOverlay(vars: Record<string, string>): boolean {
  ensureInitialized();
  const next = normalizeProxyVars(vars);
  if (proxyMapsEqual(next, state.proxyOverlay)) return false;
  applyProxyOverlayToProcessEnv(next);
  state.version += 1;
  return true;
}

/** Recompute the proxy overlay from stored settings + the system proxy answer. */
export function refreshProxyEnvFromSettings(): boolean {
  return setProxyEnvOverlay(computeProxyEnvFromSettings());
}

/**
 * Record the OS proxy answer (Electron main resolves it through Chromium) and
 * refresh the effective proxy overlay when `system` mode is active.
 */
export function setSystemProxyEnv(env: Record<string, string>): boolean {
  state.systemProxyEnv = normalizeProxyVars(env);
  return refreshProxyEnvFromSettings();
}

/** Effective proxy variables currently in the snapshot (copy). */
export function getSnapshotProxyEnv(): Record<string, string> {
  ensureInitialized();
  return { ...state.proxyOverlay };
}

/** Live proxy variables for compatibility (settings + last system answer). */
export function getProxyEnvVars(): Record<string, string> {
  return computeProxyEnvFromSettings();
}

export function getEnvSnapshot(): EnvSnapshot {
  ensureInitialized();
  return {
    version: state.version,
    path: state.effectivePath,
    proxy: { ...state.proxyOverlay },
  };
}

export function getEnvSnapshotVersion(): number {
  ensureInitialized();
  return state.version;
}

function readEnvKey(
  env: Record<string, string | undefined>,
  key: string,
  platform: NodeJS.Platform,
): string | undefined {
  if (platform !== 'win32') return env[key];
  const match = Object.keys(env).find((candidate) => candidate.toLowerCase() === key.toLowerCase());
  return match ? env[match] : undefined;
}

function writeEnvKey(
  env: Record<string, string | undefined>,
  key: string,
  value: string,
  platform: NodeJS.Platform,
): void {
  if (platform === 'win32') {
    for (const candidate of Object.keys(env)) {
      if (candidate.toLowerCase() === key.toLowerCase()) delete env[candidate];
    }
  }
  env[key] = value;
}

function isUtf8Locale(value: string | undefined): boolean {
  return /utf-?8/i.test(value ?? '');
}

function isMissingOrCLocale(value: string | undefined): boolean {
  const normalized = (value ?? '').trim().toUpperCase();
  return normalized === '' || normalized === 'C' || normalized === 'POSIX';
}

function resolveUtf8LocaleFallback(
  env: Record<string, string | undefined>,
  platform: NodeJS.Platform,
): string {
  const inheritedUtf8 = [
    readEnvKey(env, 'LC_ALL', platform),
    readEnvKey(env, 'LC_CTYPE', platform),
    readEnvKey(env, 'LANG', platform),
  ].find(isUtf8Locale);
  return inheritedUtf8 ?? (platform === 'darwin' ? 'en_US.UTF-8' : 'C.UTF-8');
}

/**
 * Give child processes UTF-8 text defaults: GUI launches often inherit a missing or
 * C/POSIX locale (so ls/wc turn non-ASCII names into "?" on macOS), and Python
 * defaults to the ANSI code page on Windows. Callers can still override via `extra`.
 */
export function applyTextEncodingEnv<T extends Record<string, string | undefined>>(
  env: T,
  platform: NodeJS.Platform = process.platform,
): T {
  const fallbackLocale = resolveUtf8LocaleFallback(env, platform);
  if (isMissingOrCLocale(readEnvKey(env, 'LANG', platform))) {
    writeEnvKey(env, 'LANG', fallbackLocale, platform);
  }
  if (isMissingOrCLocale(readEnvKey(env, 'LC_CTYPE', platform))) {
    writeEnvKey(env, 'LC_CTYPE', fallbackLocale, platform);
  }
  const lcAll = readEnvKey(env, 'LC_ALL', platform);
  if (lcAll !== undefined && isMissingOrCLocale(lcAll)) {
    writeEnvKey(env, 'LC_ALL', fallbackLocale, platform);
  }
  writeEnvKey(env, 'PYTHONUTF8', '1', platform);
  writeEnvKey(env, 'PYTHONIOENCODING', 'utf-8', platform);
  return env;
}

/**
 * Build a child environment from the current snapshot. Extra entries override; an
 * explicit `undefined` removes the key.
 */
export function getChildEnv(extra?: Record<string, string | undefined>): NodeJS.ProcessEnv {
  ensureInitialized();
  const env: NodeJS.ProcessEnv = { ...process.env };
  const pathKey = detectPathKey(env);
  if (state.effectivePath.length > 0) env[pathKey] = state.effectivePath;
  for (const [key, value] of Object.entries(state.proxyOverlay)) {
    env[key] = value;
  }
  applyTextEncodingEnv(env);
  for (const [key, value] of Object.entries(extra ?? {})) {
    if (value === undefined) delete env[key];
    else env[key] = value;
  }
  return env;
}

/** Exposed for path-related tests without touching module state. */
export function getSnapshotBasePath(): string {
  ensureInitialized();
  return state.basePath;
}
