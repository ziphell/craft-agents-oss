import { spawn, type ChildProcess } from 'node:child_process';

/**
 * Kill a script process together with anything it spawned.
 *
 * A script can spawn long-lived children. Signalling only the direct child on
 * Windows leaves them running and holding the stdio pipes open, which hangs
 * the close event; Unix callers spawn detached so the process-group kill covers
 * the tree.
 */
export function killProcessTree(
  child: ChildProcess,
  signal: NodeJS.Signals = 'SIGKILL',
): void {
  if (child.pid == null) {
    try { child.kill(signal); } catch { /* already gone */ }
    return;
  }
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
    return;
  }
  try {
    process.kill(-child.pid, signal);
  } catch {
    try { child.kill(signal); } catch { /* already gone */ }
  }
}
