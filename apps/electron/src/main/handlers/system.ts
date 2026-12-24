import { dirname, isAbsolute, join } from 'path'
import { realpath, stat } from 'node:fs/promises'
import { homedir } from 'os'
import { execFile, execSync } from 'child_process'
import { promisify } from 'util'
import { pathToFileURL } from 'node:url'
import { RPC_CHANNELS } from '@craft-agent/shared/protocol'
import { getGitBashPath, setGitBashPath, clearGitBashPath } from '@craft-agent/shared/config'
import { classifyExternalUrl, formatBlockedUrlError, isBrowserUrl } from '@craft-agent/shared/utils/url-safety'
import { isUsableGitBashPath, validateGitBashPath } from '@craft-agent/server-core/services'
import { validateFilePath, getWorkspaceAllowedDirs, resolveWorkspacePath } from '@craft-agent/server-core/handlers'
import type { RpcServer } from '@craft-agent/server-core/transport'
import type { NativeImage } from 'electron'
import type { HandlerDeps } from './handler-deps'
import { applyDefaultZoom } from '../zoom'
import { registerHtmlOrigin } from '../html-origin'
import { runEditCommand } from '../editable-frame'
import {
  requestClientOpenExternal,
  requestClientOpenPath,
  requestClientShowInFolder,
  requestClientOpenFileDialog,
} from '@craft-agent/server-core/transport'

export const CORE_HANDLED_CHANNELS = [
  RPC_CHANNELS.theme.GET_SYSTEM_PREFERENCE,
  RPC_CHANNELS.system.VERSIONS,
  RPC_CHANNELS.system.HOME_DIR,
  RPC_CHANNELS.system.IS_DEBUG_MODE,
  RPC_CHANNELS.debug.LOG,
  RPC_CHANNELS.shell.OPEN_URL,
  RPC_CHANNELS.shell.OPEN_FILE,
  RPC_CHANNELS.shell.SHOW_IN_FOLDER,
  RPC_CHANNELS.releaseNotes.GET,
  RPC_CHANNELS.releaseNotes.GET_LATEST_VERSION,
  RPC_CHANNELS.git.GET_BRANCH,
  RPC_CHANNELS.gitbash.CHECK,
  RPC_CHANNELS.gitbash.BROWSE,
  RPC_CHANNELS.gitbash.SET_PATH,
] as const

export const GUI_HANDLED_CHANNELS = [
  RPC_CHANNELS.shell.COPY_FILE,
  RPC_CHANNELS.shell.COPY_IMAGE,
  RPC_CHANNELS.shell.COPY_IMAGE_URL,
  // Desktop-only: the system browser and the origin a drawn preview resolves against. Both are
  // LOCAL_ONLY channels, so they are answered here by the GUI profile — the server that owns
  // this machine's Electron — not by the core profile a hub runs.
  RPC_CHANNELS.shell.OPEN_FILE_IN_SYSTEM_BROWSER,
  RPC_CHANNELS.file.GET_HTML_ORIGIN,
  RPC_CHANNELS.update.CHECK,
  RPC_CHANNELS.update.GET_INFO,
  RPC_CHANNELS.update.INSTALL,
  RPC_CHANNELS.update.DISMISS,
  RPC_CHANNELS.update.GET_DISMISSED,
  RPC_CHANNELS.badge.REFRESH,
  RPC_CHANNELS.badge.SET_ICON,
  RPC_CHANNELS.window.GET_FOCUS_STATE,
  RPC_CHANNELS.window.GET_MAXIMIZED_STATE,
  RPC_CHANNELS.notification.SHOW,
  RPC_CHANNELS.notification.GET_ENABLED,
  RPC_CHANNELS.notification.SET_ENABLED,
  RPC_CHANNELS.menu.QUIT,
  RPC_CHANNELS.menu.NEW_WINDOW,
  RPC_CHANNELS.menu.MINIMIZE,
  RPC_CHANNELS.menu.MAXIMIZE,
  RPC_CHANNELS.menu.ZOOM_IN,
  RPC_CHANNELS.menu.ZOOM_OUT,
  RPC_CHANNELS.menu.ZOOM_RESET,
  RPC_CHANNELS.menu.TOGGLE_DEV_TOOLS,
  RPC_CHANNELS.menu.UNDO,
  RPC_CHANNELS.menu.REDO,
  RPC_CHANNELS.menu.CUT,
  RPC_CHANNELS.menu.COPY,
  RPC_CHANNELS.menu.PASTE,
  RPC_CHANNELS.menu.SELECT_ALL,
] as const

export const HANDLED_CHANNELS = [
  ...CORE_HANDLED_CHANNELS,
  ...GUI_HANDLED_CHANNELS,
] as const

const execFileAsync = promisify(execFile)

/**
 * Put a file on the desktop's clipboard, as a file its file manager can paste.
 *
 * Each desktop keeps file copies in its own format, and Electron's byte clipboard writes one
 * format name at a time: macOS reads a `public.file-url`, Linux a URI list. Windows keeps a file
 * drop list (CF_HDROP) that Electron does not write by name, so the one PowerShell call that puts
 * that same list on it is used instead.
 */
async function copyFileToFileClipboard(filePath: string): Promise<void> {
  // Loaded here rather than at module top: this module is imported by tests that have no Electron
  // runtime, and only a real copy needs the desktop clipboard.
  const { clipboard, ClipboardItem } = require('electron') as typeof import('electron')
  const url = pathToFileURL(filePath).toString()
  if (process.platform === 'darwin') {
    // macOS's pasted file is its own pasteboard format, not a standard MIME type — Electron 45
    // exposes raw platform formats under its `osclipboard` name, with the bytes as the payload.
    await clipboard.write([
      new ClipboardItem({
        'electron application/osclipboard;format="public.file-url"': new Blob([url]),
      }),
    ])
    return
  }
  if (process.platform === 'win32') {
    // `Get-Item -LiteralPath` keeps a name with `[` or a quote intact; piping the item makes
    // `Set-Clipboard` write the file drop list rather than the name as text.
    const literal = filePath.replace(/'/g, "''")
    await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', `Get-Item -LiteralPath '${literal}' | Set-Clipboard`],
      { windowsHide: true },
    )
    return
  }
  await clipboard.write([new ClipboardItem({ 'text/uri-list': `${url}\r\n` })])
}

/**
 * Put a picture on the desktop's clipboard, as a PNG other apps can paste.
 *
 * Electron 45's clipboard is the W3C one: a write is a list of `ClipboardItem`s whose payloads are
 * `Blob`s, and the promise resolves once the data is on the clipboard.
 */
async function writeImageToClipboard(image: NativeImage): Promise<void> {
  const { clipboard, ClipboardItem } = require('electron') as typeof import('electron')
  const png = image.toPNG()
  await clipboard.write([
    new ClipboardItem({ 'image/png': new Blob([new Uint8Array(png)], { type: 'image/png' }) }),
  ])
}

/**
 * Put a picture on the desktop's clipboard, as a bitmap other apps can paste.
 *
 * `nativeImage` reads the formats Chromium decodes (PNG, JPEG); an image it cannot read is
 * reported rather than leaving the clipboard holding nothing.
 */
async function copyImageToClipboard(filePath: string): Promise<void> {
  const { nativeImage } = require('electron') as typeof import('electron')
  const image = nativeImage.createFromPath(filePath)
  if (image.isEmpty()) throw new Error('This image format cannot be copied')
  await writeImageToClipboard(image)
}

/**
 * Put an online picture on the clipboard.
 *
 * Fetched here rather than by the renderer: a page's own `fetch` is subject to CORS, and a picture
 * an `<img>` can draw is still one the page cannot read. `net.fetch` is the app's network stack, so
 * the proxy settings apply, and only an http(s) address is fetched.
 */
async function copyImageUrlToClipboard(url: string): Promise<void> {
  if (!isBrowserUrl(url)) throw new Error('Only http and https images can be copied')
  const { nativeImage, net } = require('electron') as typeof import('electron')
  const response = await net.fetch(url)
  if (!response.ok) throw new Error(`The image could not be downloaded (HTTP ${response.status})`)
  const buffer = Buffer.from(await response.arrayBuffer())
  const image = nativeImage.createFromBuffer(buffer)
  if (image.isEmpty()) throw new Error('This image format cannot be copied')
  await writeImageToClipboard(image)
}

/**
 * The path an open may use.
 *
 * `trusted` is the person's answer after being told a link points outside the read boundary or
 * at a sensitive file. The path is still resolved and realpathed — an open must address a real
 * file — but the policy that refused it is skipped. Only the link menu passes it, and only
 * after that confirmation.
 */
async function openedPath(
  deps: HandlerDeps,
  path: string,
  workspaceId: string | null | undefined,
  trusted?: boolean,
): Promise<string> {
  const resolved = resolveWorkspacePath(path, workspaceId)
  if (!trusted) {
    return validateFilePath(resolved, getWorkspaceAllowedDirs(workspaceId, { sessionManager: deps.sessionManager }))
  }
  return realpath(isAbsolute(resolved) ? resolved : join(process.cwd(), resolved))
}

export function registerSystemCoreHandlers(server: RpcServer, deps: HandlerDeps): void {
  const windowManager = deps.windowManager

  // Get system theme preference (dark = true, light = false)
  server.handle(RPC_CHANNELS.theme.GET_SYSTEM_PREFERENCE, async () => {
    return deps.platform.systemDarkMode?.() ?? false
  })

  // Get runtime versions (previously handled locally in preload via process.versions)
  server.handle(RPC_CHANNELS.system.VERSIONS, async () => {
    return {
      node: process.versions.node,
      chrome: process.versions.chrome,
      electron: process.versions.electron,
    }
  })

  // Get user's home directory
  server.handle(RPC_CHANNELS.system.HOME_DIR, async () => {
    return homedir()
  })

  // Check if running in debug mode (from source)
  server.handle(RPC_CHANNELS.system.IS_DEBUG_MODE, async () => {
    return !deps.platform.isPackaged
  })

  // Release notes
  server.handle(RPC_CHANNELS.releaseNotes.GET, async () => {
    const { getCombinedReleaseNotes } = require('@craft-agent/shared/release-notes') as typeof import('@craft-agent/shared/release-notes')
    return getCombinedReleaseNotes()
  })

  server.handle(RPC_CHANNELS.releaseNotes.GET_LATEST_VERSION, async () => {
    const { getLatestReleaseVersion } = require('@craft-agent/shared/release-notes') as typeof import('@craft-agent/shared/release-notes')
    return getLatestReleaseVersion()
  })

  // Get git branch for a directory (returns null if not a git repo or git unavailable)
  server.handle(RPC_CHANNELS.git.GET_BRANCH, async (_ctx, dirPath: string) => {
    try {
      const branch = execSync('git rev-parse --abbrev-ref HEAD', {
        cwd: dirPath,
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
        timeout: 5000,
      }).trim()
      return branch || null
    } catch {
      return null
    }
  })

  // Git Bash detection and configuration (Windows only)
  server.handle(RPC_CHANNELS.gitbash.CHECK, async () => {
    const platform = process.platform as 'win32' | 'darwin' | 'linux'

    if (platform !== 'win32') {
      return { found: true, path: null, platform }
    }

    const commonPaths = [
      'C:\\Program Files\\Git\\bin\\bash.exe',
      'C:\\Program Files (x86)\\Git\\bin\\bash.exe',
      join(process.env.LOCALAPPDATA || '', 'Programs', 'Git', 'bin', 'bash.exe'),
      join(process.env.PROGRAMFILES || '', 'Git', 'bin', 'bash.exe'),
    ]

    const persistedPath = getGitBashPath()
    if (persistedPath) {
      if (await isUsableGitBashPath(persistedPath)) {
        process.env.CLAUDE_CODE_GIT_BASH_PATH = persistedPath.trim()
        return { found: true, path: persistedPath, platform }
      }
      clearGitBashPath()
    }

    for (const bashPath of commonPaths) {
      if (await isUsableGitBashPath(bashPath)) {
        process.env.CLAUDE_CODE_GIT_BASH_PATH = bashPath
        setGitBashPath(bashPath)
        return { found: true, path: bashPath, platform }
      }
    }

    try {
      const result = execSync('where bash', {
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
        timeout: 5000,
      }).trim()
      const firstPath = result.split('\n')[0]?.trim()
      if (firstPath && firstPath.toLowerCase().includes('git') && await isUsableGitBashPath(firstPath)) {
        process.env.CLAUDE_CODE_GIT_BASH_PATH = firstPath
        setGitBashPath(firstPath)
        return { found: true, path: firstPath, platform }
      }
    } catch {
      // where command failed
    }

    delete process.env.CLAUDE_CODE_GIT_BASH_PATH
    return { found: false, path: null, platform }
  })

  server.handle(RPC_CHANNELS.gitbash.BROWSE, async (ctx) => {
    const result = await requestClientOpenFileDialog(server, ctx.clientId, {
      title: 'Select bash.exe',
      filters: [{ name: 'Executable', extensions: ['exe'] }],
      properties: ['openFile'],
      defaultPath: 'C:\\Program Files\\Git\\bin',
    })

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }

    return result.filePaths[0]
  })

  server.handle(RPC_CHANNELS.gitbash.SET_PATH, async (_ctx, bashPath: string) => {
    const validation = await validateGitBashPath(bashPath)
    if (!validation.valid) {
      return { success: false, error: validation.error }
    }

    setGitBashPath(validation.path)
    process.env.CLAUDE_CODE_GIT_BASH_PATH = validation.path
    return { success: true }
  })

  // Debug logging from renderer -> main log file (fire-and-forget, no response)
  server.handle(RPC_CHANNELS.debug.LOG, async (_ctx, ...args: unknown[]) => {
    deps.platform.logger.info('[renderer]', ...args)
  })

  // Shell operations - open URL in external browser (or handle craftagents:// internally)
  server.handle(RPC_CHANNELS.shell.OPEN_URL, async (ctx, url: string) => {
    deps.platform.logger.info('[OPEN_URL] Received request:', url)
    try {
      const classification = classifyExternalUrl(url)
      if (classification.kind === 'dangerous') {
        throw new Error(formatBlockedUrlError(classification))
      }

      // Handle craftagents:// URLs internally via deep link handler (GUI only)
      if (classification.kind === 'internal-deeplink') {
        if (!windowManager) return
        deps.platform.logger.info('[OPEN_URL] Handling as deep link')
        const { handleDeepLink } = await import('../deep-link')
        const resolver = (wcId: number) => windowManager.getClientIdForWindow(wcId)
        const result = await handleDeepLink(url, windowManager, server.push.bind(server), resolver, ctx.clientId)
        deps.platform.logger.info('[OPEN_URL] Deep link result:', result)
        return
      }

      const result = await requestClientOpenExternal(server, ctx.clientId, url)
      if (!result.opened) {
        deps.platform.logger.error(`[OPEN_URL] Client capability failed: ${result.error}`)
        throw new Error(`Cannot open URL on client: ${result.error}`)
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      deps.platform.logger.error('openUrl error:', message)
      throw new Error(`Failed to open URL: ${message}`)
    }
  })

  server.handle(RPC_CHANNELS.shell.OPEN_FILE, async (ctx, path: string, trusted?: boolean) => {
    try {
      const workspaceId = ctx.workspaceId ?? deps.windowManager?.getWorkspaceForWindow(ctx.webContentsId!)
      const safePath = await openedPath(deps, path, workspaceId, trusted)
      const result = await requestClientOpenPath(server, ctx.clientId, safePath)
      if (result.error) throw new Error(result.error)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      deps.platform.logger.error('openFile error:', message)
      throw new Error(`Failed to open file: ${message}`)
    }
  })

  server.handle(RPC_CHANNELS.shell.SHOW_IN_FOLDER, async (ctx, path: string, trusted?: boolean) => {
    try {
      const workspaceId = ctx.workspaceId ?? deps.windowManager?.getWorkspaceForWindow(ctx.webContentsId!)
      const resolved = resolveWorkspacePath(path, workspaceId)
      // `trusted` is the same user answer the open action takes: the person was shown the real
      // path and chose to act on it from the menu. Resolve only; do not re-run the boundary.
      const safePath = trusted ? resolved : await validateFilePath(resolved, getWorkspaceAllowedDirs(workspaceId, { sessionManager: deps.sessionManager }))
      // "Show in the file manager" opens the folder that holds the item. When the item is no longer
      // there — a link to a file that has been deleted — that folder is still the honest answer, so
      // the action keeps working instead of selecting nothing.
      const info = await stat(safePath).catch(() => null)
      if (!info) {
        await requestClientOpenPath(server, ctx.clientId, dirname(safePath))
        return
      }
      await requestClientShowInFolder(server, ctx.clientId, safePath)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      deps.platform.logger.error('showInFolder error:', message)
      throw new Error(`Failed to show in folder: ${message}`)
    }
  })
}

export function registerSystemGuiHandlers(server: RpcServer, deps: HandlerDeps): void {
  const { sessionManager } = deps
  const windowManager = deps.windowManager

  /**
   * The file itself on the clipboard, so it can be pasted into a file manager or a mail window.
   *
   * The path goes through the same gate as every other way in, and must be something that is
   * there: a copy of a file that does not exist is not a copy. A remote window's file is on the
   * hub — the renderer refuses that before asking, since this runs on the local machine.
   */
  server.handle(RPC_CHANNELS.shell.COPY_FILE, async (ctx, path: string, trusted?: boolean) => {
    try {
      const workspaceId = ctx.workspaceId ?? windowManager?.getWorkspaceForWindow(ctx.webContentsId!)
      const resolved = resolveWorkspacePath(path, workspaceId)
      const safePath = trusted ? resolved : await validateFilePath(resolved, getWorkspaceAllowedDirs(workspaceId, { sessionManager }))
      const info = await stat(safePath).catch(() => null)
      if (!info) throw new Error(`Not found: ${path}`)
      await copyFileToFileClipboard(safePath)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      deps.platform.logger.error('copyFileToClipboard error:', message)
      throw new Error(`Failed to copy file: ${message}`)
    }
  })

  /**
   * The picture itself on the clipboard, so it can be pasted into a message or an image editor.
   * Same gate as every other way in; a path that is not there has nothing to copy.
   */
  server.handle(RPC_CHANNELS.shell.COPY_IMAGE, async (ctx, path: string, trusted?: boolean) => {
    try {
      const workspaceId = ctx.workspaceId ?? windowManager?.getWorkspaceForWindow(ctx.webContentsId!)
      const resolved = resolveWorkspacePath(path, workspaceId)
      const safePath = trusted ? resolved : await validateFilePath(resolved, getWorkspaceAllowedDirs(workspaceId, { sessionManager }))
      const info = await stat(safePath).catch(() => null)
      if (!info) throw new Error(`Not found: ${path}`)
      await copyImageToClipboard(safePath)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      deps.platform.logger.error('copyImageToClipboard error:', message)
      throw new Error(`Failed to copy image: ${message}`)
    }
  })

  /** An online picture on the clipboard — the same answer as a local one, downloaded first. */
  server.handle(RPC_CHANNELS.shell.COPY_IMAGE_URL, async (_ctx, url: string) => {
    try {
      await copyImageUrlToClipboard(url)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      deps.platform.logger.error('copyImageUrlToClipboard error:', message)
      throw new Error(`Failed to copy image: ${message}`)
    }
  })

  // Auto-update handlers
  server.handle(RPC_CHANNELS.update.CHECK, async () => {
    const { checkForUpdates } = await import('../auto-update')
    return checkForUpdates({ autoDownload: true })
  })

  server.handle(RPC_CHANNELS.update.GET_INFO, async () => {
    const { getUpdateInfo } = await import('../auto-update')
    return getUpdateInfo()
  })

  server.handle(RPC_CHANNELS.update.INSTALL, async () => {
    const { installUpdate } = await import('../auto-update')
    return installUpdate()
  })

  server.handle(RPC_CHANNELS.update.DISMISS, async (_ctx, version: string) => {
    const { setDismissedUpdateVersion } = await import('@craft-agent/shared/config')
    setDismissedUpdateVersion(version)
  })

  server.handle(RPC_CHANNELS.update.GET_DISMISSED, async () => {
    const { getDismissedUpdateVersion } = await import('@craft-agent/shared/config')
    return getDismissedUpdateVersion()
  })

  // Menu actions from renderer (for unified Craft menu)
  server.handle(RPC_CHANNELS.menu.QUIT, async () => {
    deps.platform.quit?.()
  })

  server.handle(RPC_CHANNELS.menu.NEW_WINDOW, async (ctx) => {
    if (!windowManager) return
    const webContentsId = ctx.webContentsId!
    const workspaceId = ctx.workspaceId ?? windowManager.getWorkspaceForWindow(webContentsId)
    if (!workspaceId) return
    // Remote is a window property: a new window from a remote window stays on that server.
    const remote = windowManager.getRemoteForWindow(webContentsId)
    windowManager.createWindow({ workspaceId, ...(remote ? { remote } : {}) })
  })

  server.handle(RPC_CHANNELS.menu.MINIMIZE, async (ctx) => {
    if (!windowManager) return
    const win = windowManager.getWindowByWebContentsId(ctx.webContentsId!)
    win?.minimize()
  })

  server.handle(RPC_CHANNELS.menu.MAXIMIZE, async (ctx) => {
    if (!windowManager) return
    const win = windowManager.getWindowByWebContentsId(ctx.webContentsId!)
    if (win) {
      if (win.isMaximized()) {
        win.unmaximize()
      } else {
        win.maximize()
      }
    }
  })

  server.handle(RPC_CHANNELS.menu.ZOOM_IN, async (ctx) => {
    if (!windowManager) return
    const win = windowManager.getWindowByWebContentsId(ctx.webContentsId!)
    if (win) {
      const currentZoom = win.webContents.getZoomFactor()
      win.webContents.setZoomFactor(Math.min(currentZoom + 0.1, 3.0))
    }
  })

  server.handle(RPC_CHANNELS.menu.ZOOM_OUT, async (ctx) => {
    if (!windowManager) return
    const win = windowManager.getWindowByWebContentsId(ctx.webContentsId!)
    if (win) {
      const currentZoom = win.webContents.getZoomFactor()
      win.webContents.setZoomFactor(Math.max(currentZoom - 0.1, 0.5))
    }
  })

  server.handle(RPC_CHANNELS.menu.ZOOM_RESET, async (ctx) => {
    if (!windowManager) return
    const win = windowManager.getWindowByWebContentsId(ctx.webContentsId!)
    // View → Reset Zoom goes back to the default zoom, not necessarily 100%.
    if (win) applyDefaultZoom(win.webContents)
  })

  server.handle(RPC_CHANNELS.menu.TOGGLE_DEV_TOOLS, async (ctx) => {
    if (!windowManager) return
    const win = windowManager.getWindowByWebContentsId(ctx.webContentsId!)
    win?.webContents.toggleDevTools()
  })

  server.handle(RPC_CHANNELS.menu.UNDO, async (ctx) => {
    if (!windowManager) return
    const win = windowManager.getWindowByWebContentsId(ctx.webContentsId!)
    win?.webContents.undo()
  })

  server.handle(RPC_CHANNELS.menu.REDO, async (ctx) => {
    if (!windowManager) return
    const win = windowManager.getWindowByWebContentsId(ctx.webContentsId!)
    win?.webContents.redo()
  })

  server.handle(RPC_CHANNELS.menu.CUT, async (ctx) => {
    if (!windowManager) return
    const win = windowManager.getWindowByWebContentsId(ctx.webContentsId!)
    if (win) await runEditCommand(win.webContents, 'cut')
  })

  server.handle(RPC_CHANNELS.menu.COPY, async (ctx) => {
    if (!windowManager) return
    const win = windowManager.getWindowByWebContentsId(ctx.webContentsId!)
    if (win) await runEditCommand(win.webContents, 'copy')
  })

  server.handle(RPC_CHANNELS.menu.PASTE, async (ctx) => {
    if (!windowManager) return
    const win = windowManager.getWindowByWebContentsId(ctx.webContentsId!)
    if (win) await runEditCommand(win.webContents, 'paste')
  })

  server.handle(RPC_CHANNELS.menu.SELECT_ALL, async (ctx) => {
    if (!windowManager) return
    const win = windowManager.getWindowByWebContentsId(ctx.webContentsId!)
    win?.webContents.selectAll()
  })

  // Notifications
  server.handle(RPC_CHANNELS.notification.SHOW, async (_ctx, title: string, body: string, workspaceId: string, sessionId: string) => {
    const { showNotification } = await import('../notifications')
    showNotification(title, body, workspaceId, sessionId)
  })

  server.handle(RPC_CHANNELS.notification.GET_ENABLED, async () => {
    const { getNotificationsEnabled } = await import('@craft-agent/shared/config/storage')
    return getNotificationsEnabled()
  })

  server.handle(RPC_CHANNELS.notification.SET_ENABLED, async (_ctx, enabled: boolean) => {
    const { setNotificationsEnabled } = await import('@craft-agent/shared/config/storage')
    setNotificationsEnabled(enabled)

    if (enabled) {
      const { showNotification } = await import('../notifications')
      showNotification('Notifications enabled', 'You will be notified when tasks complete.', '', '')
    }
  })

  // Badge and window focus
  server.handle(RPC_CHANNELS.badge.REFRESH, async () => {
    try {
      await sessionManager.waitForInit()
    } catch {
      // continue
    }
    sessionManager.refreshBadge()
  })

  server.handle(RPC_CHANNELS.badge.SET_ICON, async (_ctx, dataUrl: string, count?: number) => {
    const { setDockIconWithBadge } = await import('../notifications')
    setDockIconWithBadge(dataUrl, count)
  })

  server.handle(RPC_CHANNELS.window.GET_FOCUS_STATE, async () => {
    const { isAnyWindowFocused } = require('../notifications')
    return isAnyWindowFocused()
  })

  // Whether the calling window is maximized. The app draws the Windows caption buttons itself
  // (`window-manager.ts` drops the OS overlay), so the maximize button has to say which of the two
  // it is, and a window that mounts after the last change asks rather than waits for an event.
  server.handle(RPC_CHANNELS.window.GET_MAXIMIZED_STATE, async (ctx) => {
    if (!windowManager) return false
    return windowManager.getWindowByWebContentsId(ctx.webContentsId!)?.isMaximized() ?? false
  })

  /**
   * The origin a previewed document's folder is served at.
   *
   * A drawn preview has no address of its own, so its relative references resolve against the app
   * instead of the file's folder. The renderer asks for this before building the frame and writes
   * it as the document's `<base>`. The folder is the document's own, taken after the same path
   * check every read uses; a refusal is `null` rather than an error, because a preview can always
   * fall back to drawing without a base.
   */
  server.handle(RPC_CHANNELS.file.GET_HTML_ORIGIN, async (ctx, path: string) => {
    try {
      const workspaceId = ctx.workspaceId ?? windowManager?.getWorkspaceForWindow(ctx.webContentsId!)
      const safePath = await validateFilePath(resolveWorkspacePath(path, workspaceId), getWorkspaceAllowedDirs(workspaceId, { sessionManager }))
      return registerHtmlOrigin(dirname(safePath))
    } catch (error) {
      deps.platform.logger.debug('getHtmlOrigin skipped:', error instanceof Error ? error.message : String(error))
      return null
    }
  })

  /**
   * Open a file or folder as a `file://` page in the person's own browser.
   *
   * `OPEN_URL` refuses `file:` on purpose (it is a local-file vector); this is the one path that
   * is allowed to build one, and only after the same boundary check the file opener uses.
   */
  server.handle(RPC_CHANNELS.shell.OPEN_FILE_IN_SYSTEM_BROWSER, async (ctx, path: string, trusted?: boolean) => {
    try {
      const workspaceId = ctx.workspaceId ?? windowManager?.getWorkspaceForWindow(ctx.webContentsId!)
      const safePath = await openedPath(deps, path, workspaceId, trusted)
      const openExternal = deps.platform.openExternal
      if (!openExternal) throw new Error('The system browser opener is unavailable.')
      await openExternal(pathToFileURL(safePath).toString())
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      deps.platform.logger.error('openFileInSystemBrowser error:', message)
      throw new Error(`Failed to open file in browser: ${message}`)
    }
  })
}

export function registerSystemHandlers(server: RpcServer, deps: HandlerDeps): void {
  registerSystemCoreHandlers(server, deps)
  registerSystemGuiHandlers(server, deps)
}
