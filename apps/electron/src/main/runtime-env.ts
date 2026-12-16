/**
 * Desktop host side of the environment snapshot: initialize PATH + overlay, then
 * refresh the OS base PATH in the background on a TTL. Proxy updates arrive through
 * `network-proxy.ts` → `env-snapshot.setSystemProxyEnv()`.
 */

import { configureEnvSnapshot, setEnvBasePath } from '@craft-agent/shared/config/env-snapshot';
import { mainLog } from './logger';
import { readLoginShellBasePath, readWindowsBasePath } from './path-refresh';

const PATH_REFRESH_INTERVAL_MS = process.platform === 'win32' ? 7_000 : 20_000;

let refreshTimer: NodeJS.Timeout | null = null;
let refreshing = false;

export interface StartRuntimeEnvOptions {
  /** OS base PATH captured before our overlay entries were added. */
  basePath?: string;
  /** Entries we own and always keep first (resources/bin, …). */
  overlayPathEntries: string[];
  /**
   * Fallback entries (the app's Python venv bin) exposed only when the OS base
   * PATH has no usable Python of its own.
   */
  fallbackPathEntries?: string[];
}

/** Initialize the snapshot (applying it to process.env) and schedule PATH refreshes. */
export function startRuntimeEnv(options: StartRuntimeEnvOptions): void {
  configureEnvSnapshot({
    ...(options.basePath !== undefined ? { basePath: options.basePath } : {}),
    overlayPathEntries: options.overlayPathEntries,
    ...(options.fallbackPathEntries !== undefined ? { fallbackPathEntries: options.fallbackPathEntries } : {}),
  });

  if (refreshTimer) return;

  const schedule = (delayMs: number) => {
    refreshTimer = setTimeout(async () => {
      await refreshRuntimeEnvPath();
      schedule(PATH_REFRESH_INTERVAL_MS);
    }, delayMs);
    refreshTimer.unref?.();
  };
  // First pass shortly after launch; the launch-time env is already current.
  schedule(1_500);
}

/**
 * Read the OS base PATH and merge it under the overlay. Safe to call repeatedly:
 * unchanged values do not bump the snapshot version. Single-flight; failures keep
 * the previous snapshot.
 */
export async function refreshRuntimeEnvPath(): Promise<boolean> {
  if (refreshing) return false;
  refreshing = true;
  try {
    const nextBase = process.platform === 'win32'
      ? await readWindowsBasePath()
      : await readLoginShellBasePath();
    if (!nextBase) return false;
    const changed = setEnvBasePath(nextBase);
    if (changed) {
      mainLog.info('[env] PATH refreshed from OS environment');
    }
    return changed;
  } catch (error) {
    mainLog.debug(`[env] PATH refresh failed: ${String(error)}`);
    return false;
  } finally {
    refreshing = false;
  }
}
