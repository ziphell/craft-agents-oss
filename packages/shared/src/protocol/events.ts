/**
 * Typed event map for server → client push channels.
 * Keys are channel string literals, values are argument tuples.
 */

import type { ThemeOverrides } from '../config/index'
import type { LoadedSource } from '../sources/types'
import type { LoadedSkill } from '../skills/types'
import type { LoadedProject } from '../projects/types'
import type { TweakSummary } from '../tweaks/summary'
import type { CreationsSnapshot } from '../creations/types'
import type { MediaTaskEvent } from '../media/tasks'
import type { CanvasChange } from '../canvas/store'
import { RPC_CHANNELS } from './channels'
import type {
  SessionEvent,
  UnreadSummary,
  UpdateInfo,
  BrowserInstanceInfo,
  BrowserStreamFrame,
  AndroidStreamFrame,
  AndroidPaneStatus,
  AndroidControlChanged,
  AndroidPhoneStateChanged,
  AndroidDevicesChanged,
  DeepLinkNavigation,
  TaskGenerateResult,
} from './dto'

export interface BroadcastEventMap {
  // Session events (workspace-scoped via broadcastToWorkspace)
  [RPC_CHANNELS.sessions.EVENT]: [event: SessionEvent]
  [RPC_CHANNELS.sessions.UNREAD_SUMMARY_CHANGED]: [summary: UnreadSummary]
  [RPC_CHANNELS.sessions.FILES_CHANGED]: [sessionId: string]

  // Domain change broadcasts (global via broadcastToAll)
  [RPC_CHANNELS.sources.CHANGED]: [workspaceId: string, sources: LoadedSource[]]
  [RPC_CHANNELS.labels.CHANGED]: [workspaceId: string]
  [RPC_CHANNELS.statuses.CHANGED]: [workspaceId: string]
  [RPC_CHANNELS.automations.CHANGED]: [workspaceId: string]
  [RPC_CHANNELS.skills.CHANGED]: [workspaceId: string, skills: LoadedSkill[]]
  [RPC_CHANNELS.projects.CHANGED]: [workspaceId: string, projects: LoadedProject[]]
  [RPC_CHANNELS.tweaks.CHANGED]: [workspaceId: string, tweaks: TweakSummary[]]
  /** Sent when a session transcript grew: a turn finished writing, so the library may have grown. */
  [RPC_CHANNELS.creations.CHANGED]: [workspaceId: string, snapshot: CreationsSnapshot]
  [RPC_CHANNELS.tasks.GENERATED]: [workspaceId: string, result: TaskGenerateResult]
  [RPC_CHANNELS.projects.FILES_CHANGED]: [workspaceId: string, file: string | null]
  /** A generation task moved: submitted, still running, landed, failed. The board that asked reads it. */
  [RPC_CHANNELS.media.TASK_CHANGED]: [workspaceId: string, event: MediaTaskEvent]
  /** A file the office hosts wrote: an agent's save, so a view of it knows the copy it drew is old. */
  [RPC_CHANNELS.office.FILE_WRITTEN]: [path: string]
  /** A cut is rendering: the encoder's own 0..1, sent to the client that started the job. */
  [RPC_CHANNELS.reel.EXPORT_PROGRESS]: [progress: { jobId: string; ratio: number }]
  /** A canvas moved — applied by someone, undone, redone, or its viewport written. */
  [RPC_CHANNELS.canvas.CHANGED]: [workspaceId: string, change: CanvasChange]
  [RPC_CHANNELS.llmConnections.CHANGED]: []
  [RPC_CHANNELS.permissions.DEFAULTS_CHANGED]: [value: null]

  // Theme broadcasts (global)
  [RPC_CHANNELS.theme.APP_CHANGED]: [theme: ThemeOverrides | null]
  [RPC_CHANNELS.theme.SYSTEM_CHANGED]: [isDark: boolean]
  [RPC_CHANNELS.theme.PREFERENCES_CHANGED]: [preferences: { mode: string; colorTheme: string; font: string }]
  [RPC_CHANNELS.theme.WORKSPACE_THEME_CHANGED]: [data: { workspaceId: string; themeId: string | null }]

  // Update broadcasts (global)
  [RPC_CHANNELS.update.AVAILABLE]: [info: UpdateInfo]
  [RPC_CHANNELS.update.DOWNLOAD_PROGRESS]: [progress: number]

  // Badge broadcasts (global)
  [RPC_CHANNELS.badge.DRAW]: [data: { count: number; iconDataUrl: string }]
  [RPC_CHANNELS.badge.DRAW_WINDOWS]: [data: { count: number }]

  // Window events (per-window)
  [RPC_CHANNELS.window.FOCUS_STATE]: [isFocused: boolean]
  [RPC_CHANNELS.window.MAXIMIZED_STATE]: [isMaximized: boolean]
  [RPC_CHANNELS.window.CLOSE_REQUESTED]: []

  // Browser pane events (global)
  [RPC_CHANNELS.browserPane.STATE_CHANGED]: [info: BrowserInstanceInfo]
  [RPC_CHANNELS.browserPane.REMOVED]: [id: string]
  [RPC_CHANNELS.browserPane.INTERACTED]: [id: string]
  /** Profile registry or an inherited default changed; conversation resolution may differ now. */
  [RPC_CHANNELS.browserProfiles.CHANGED]: []
  /** One frame, to the single client that is watching that tab (docs/requirements/browser-view-streaming.md). */
  [RPC_CHANNELS.browserPane.STREAM_FRAME]: [frame: BrowserStreamFrame]
  /** The watched stream ended on its own — the tab or window is gone. */
  [RPC_CHANNELS.browserPane.STREAM_ENDED]: [streamId: string, reason: string]

  // Android pane events (frames to the one client watching; control changes broadcast)
  /** One frame of the phone's screen — H.264, same subscription rule as a browser tab. */
  [RPC_CHANNELS.androidPane.STREAM_FRAME]: [frame: AndroidStreamFrame]
  /** The stream ended on its own — the device was unplugged, the capture died, or the lease moved. */
  [RPC_CHANNELS.androidPane.STREAM_ENDED]: [streamId: string, reason: string]
  /** The phone's pointer changed hands; every pane on that serial reacts. */
  [RPC_CHANNELS.androidPane.CONTROL_CHANGED]: [event: AndroidControlChanged]
  [RPC_CHANNELS.androidPane.STATE_CHANGED]: [event: AndroidPhoneStateChanged]
  /** The attached phone list settled; panes re-read `status`. */
  [RPC_CHANNELS.androidPane.DEVICES_CHANGED]: [event: AndroidDevicesChanged]
  /** Device presence and who is driving it, for a pane that is open without a stream. */
  [RPC_CHANNELS.androidPane.STATUS]: [status: AndroidPaneStatus]

  // Navigation events (per-window)
  [RPC_CHANNELS.notification.NAVIGATE]: [data: { workspaceId: string; sessionId: string }]
  [RPC_CHANNELS.deeplink.NAVIGATE]: [navigation: DeepLinkNavigation]

  // Copilot device code event
  [RPC_CHANNELS.copilot.DEVICE_CODE]: [data: { userCode: string; verificationUri: string }]

  // Menu events (per-window, no payload)
  [RPC_CHANNELS.menu.NEW_CHAT]: []
  [RPC_CHANNELS.menu.OPEN_SETTINGS]: []
  [RPC_CHANNELS.menu.KEYBOARD_SHORTCUTS]: []
  [RPC_CHANNELS.menu.TOGGLE_FOCUS_MODE]: []
  [RPC_CHANNELS.menu.TOGGLE_SIDEBAR]: []

  // Messaging gateway broadcasts
  [RPC_CHANNELS.messaging.BINDING_CHANGED]: [workspaceId: string]
  [RPC_CHANNELS.messaging.PLATFORM_STATUS]: [workspaceId: string, platform: string, connected: boolean]
}
