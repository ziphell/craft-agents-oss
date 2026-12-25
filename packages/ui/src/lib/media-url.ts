/**
 * The URL a workspace media file is played from.
 *
 * A media element needs an address it can **seek** — refresh, scrub, sample a frame — and neither a
 * data URL nor base64 gives it one. So the file is served instead, and which server depends on
 * where the window's workspace lives:
 *
 * - a **local window** is answered by this app (`craft-local://media/`);
 * - a **remote window's** workspace is on its hub, so the same local origin proxies the hub's
 *   `/api/media` (the player is a client asset, like drawio's editor — the bytes are the
 *   workspace's). The `window` parameter tells main which hub credential to use; the token never
 *   reaches the page;
 * - a **web UI tab** is itself served by the hub, so it asks `/api/media` on its own origin.
 *
 * The path is absolute (a project folder plus `assets/x.mp4`); the server checks it against the
 * workspaces root, so this helper only has to say which door to knock on.
 */

/**
 * The desktop window's id, or `null` in a Web UI tab.
 *
 * Electron's preload reports the window's real id; the Web UI's API adapter answers `-1`. That is
 * the window's identity rather than how its page was loaded, so a packaged build and the dev
 * server take the same door, and the Web UI keeps its own.
 */
function desktopWindowId(): number | null {
  if (typeof window === 'undefined') return null
  try {
    const api = (window as unknown as { electronAPI?: { getWebContentsId?: () => number } }).electronAPI
    const id = api?.getWebContentsId?.()
    return typeof id === 'number' && id > 0 ? id : null
  } catch {
    return null
  }
}

export function mediaUrl(path: string): string {
  const windowId = desktopWindowId()
  const query = `path=${encodeURIComponent(path)}${windowId !== null ? `&window=${windowId}` : ''}`
  return windowId !== null ? `craft-local://media/?${query}` : `/api/media?${query}`
}
