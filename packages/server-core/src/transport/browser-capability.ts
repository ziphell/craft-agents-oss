/**
 * Wire protocol for the `client:browser:invoke` capability.
 *
 * The remote `RemoteBrowserPaneManager` packages an `IBrowserPaneManager`
 * method call into a `BrowserCapabilityRequest` and the local dispatcher
 * (Electron main IPC) executes it on the real `BrowserPaneManager`.
 *
 * See docs/adr-transport-locality.md for the locality boundary definition.
 */

import type { TabBelongsTo } from '@craft-agent/shared/protocol'

/**
 * Names map 1:1 to `IBrowserPaneManager` methods.
 * Positional `args` carry the method's arguments in declaration order.
 */
export type BrowserCapabilityMethod =
  // Lifecycle / instances
  | 'createForSession'
  | 'getOrCreateForSession'
  | 'destroyInstance'
  | 'destroyForSession'
  | 'getInstance'
  | 'listInstances'
  // Tabs
  | 'createTab'
  | 'activateTab'
  | 'setSessionTab'
  | 'closeTab'
  | 'assignTab'
  | 'listTabs'
  | 'unbindAllForSession'
  | 'setAgentControl'
  | 'clearAgentControl'
  | 'clearAgentControlForInstance'
  | 'clearVisualsForSession'
  | 'focus'
  // Navigation
  | 'navigate'
  | 'goBack'
  | 'goForward'
  | 'reload'
  // Interaction
  | 'getAccessibilitySnapshot'
  | 'clickElement'
  | 'clickAtCoordinates'
  | 'drag'
  | 'fillElement'
  | 'typeText'
  | 'selectOption'
  | 'sendKey'
  | 'scroll'
  | 'waitFor'
  | 'evaluate'
  | 'fetchResource'
  | 'pickElement'
  // Persistent injection
  | 'addInitScript'
  | 'clearInitScripts'
  // Video frames
  | 'extractVideoFrames'
  // A recording's sound, as a WAV
  | 'extractAudio'
  // Recording a tab for a conversation
  | 'startRecordingForSession'
  | 'stopRecordingForSession'
  | 'waitForRecordingEnd'
  | 'endRecordingsForSession'
  // Diagrams
  | 'renderDrawio'
  // Clipboard
  | 'setClipboard'
  | 'getClipboard'
  // Capture / introspection
  | 'screenshot'
  | 'screenshotRegion'
  | 'printPdf'
  | 'getConsoleLogs'
  | 'getNetworkLogs'
  | 'resizeViewport'
  | 'getDownloads'
  | 'uploadFile'
  | 'dropFiles'
  | 'detectSecurityChallenge'

export interface BrowserCapabilityRequest {
  /** Protocol version. Always `1` for now; bumped on breaking shape changes. */
  v: 1
  method: BrowserCapabilityMethod
  /** Positional args matching `IBrowserPaneManager[method]` signature. */
  args: unknown[]
  /** Owning session — who is asking, and whose cursor and driven-by mark a tab is written under. */
  sessionId: string
  /** Owning workspace — the boundary a call may act inside. */
  workspaceId: string
  /**
   * The browser profile the caller works in — which cookie jar a new tab or window lands in.
   *
   * Routing context next to `sessionId`/`workspaceId`, and resolved on **this** side because the
   * desktop client cannot read a session: the conversation's own pick, its workspace's default, then
   * the built-in profile. Absent means "the desktop side's default", which is what a person's own new
   * tab means.
   */
  profileId?: string
  /**
   * The **work** the asking session is part of.
   *
   * Identity next to `sessionId` rather than in `args`, for the same reason `createTab`'s
   * `by` is stamped by the dispatcher rather than read from the wire: a tab's
   * `belongsTo` has to be the caller's own work, and a request that named somebody else's
   * would be writing a tab's declaration on their behalf. A session that is part of no
   * task is its own work — so this is `{ kind: 'session', sessionId }` for an ordinary
   * conversation, and the task's node for a Conductor child.
   */
  work: TabBelongsTo
  /**
   * The tab of the window this call acts on, when the caller resolved one.
   *
   * Routing context, next to `sessionId` and `workspaceId` rather than in `args`, because
   * it says the same kind of thing: not *what* to do but *where*. The caller resolves it
   * with `pickCommandTarget` — the conversation's own cursor tab — and refuses the command
   * when it has none rather than falling back to the tab on screen. It passes the id here, so
   * the dispatcher never has to guess from what the person happens to be looking at. Absent
   * means the tab on screen: a caller with no routing (the person's own toolbar calls never
   * come through here at all) and the commands that are about a window rather than a tab.
   */
  tabId?: string
}

/**
 * Wire shape for `screenshot` / `screenshotRegion` results.
 *
 * The local `BrowserScreenshotResult` carries a Node `Buffer` for `imageBuffer`,
 * which doesn't survive structured cloning over WS. The dispatcher converts
 * `Buffer → Uint8Array` here, and `RemoteBrowserPaneManager` converts it back.
 */
/** Wire shape for `printPdf`: bytes rather than a `Buffer`, which does not survive structured clone. */
export interface PdfResultWire {
  pdfBytes: Uint8Array | number[] | ArrayBufferLike
  bytes: number
}

export interface ScreenshotResultWire {
  imageFormat: 'png' | 'jpeg'
  /** Pixel size of the image, in CSS pixels (1:1 with `click-at` coordinates). */
  imageWidth: number
  imageHeight: number
  imageBytes: Uint8Array
  metadata?: Record<string, unknown>
}
