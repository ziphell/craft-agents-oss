// =============================================================================
// Protocol re-exports (channels, DTOs, events, wire types)
// =============================================================================
export * from "@craft-agent/shared/protocol";

// =============================================================================
// Package re-exports (convenience for renderer imports)
// =============================================================================

// Core types
import type {
  Message as CoreMessage,
  MessageRole as CoreMessageRole,
  TypedError,
  TokenUsage as CoreTokenUsage,
  WorkspaceInfo as CoreWorkspaceInfo,
  Workspace as CoreWorkspace,
  SessionMetadata as CoreSessionMetadata,
  StoredAttachment as CoreStoredAttachment,
  ContentBadge,
  ToolDisplayMeta,
  AnnotationV1,
} from "@craft-agent/core/types";

// Mode types from dedicated subpath export (avoids pulling in SDK)
import type { PermissionMode } from "@craft-agent/shared/agent/modes";
export type { PermissionMode };
export { PERMISSION_MODE_CONFIG } from "@craft-agent/shared/agent/modes";

// Thinking level types
import type { ThinkingLevel } from "@craft-agent/shared/agent/thinking-levels";
export type { ThinkingLevel };
export {
  THINKING_LEVELS,
  DEFAULT_THINKING_LEVEL,
} from "@craft-agent/shared/agent/thinking-levels";

export type {
  CoreMessage as Message,
  CoreMessageRole as MessageRole,
  TypedError,
  CoreTokenUsage as TokenUsage,
  CoreWorkspaceInfo as WorkspaceInfo,
  CoreWorkspace as Workspace,
  CoreSessionMetadata as SessionMetadata,
  CoreStoredAttachment as StoredAttachment,
  ContentBadge,
  ToolDisplayMeta,
  AnnotationV1,
};

// Auth types for onboarding
import type { AuthState, SetupNeeds } from "@craft-agent/shared/auth/types";
import type { AuthType } from "@craft-agent/shared/config/types";
import type {
  ClientConfig,
  RemoteConnection,
} from "@craft-agent/shared/config/client-config";
export type { AuthState, SetupNeeds, AuthType, ClientConfig, RemoteConnection };

// Credential health types
import type {
  CredentialHealthStatus,
  CredentialHealthIssue,
  CredentialHealthIssueType,
} from "@craft-agent/shared/credentials/types";
export type {
  CredentialHealthStatus,
  CredentialHealthIssue,
  CredentialHealthIssueType,
};

// Source types for session source selection
import type {
  LoadedSource,
  FolderSourceConfig,
  SourceConnectionStatus,
} from "@craft-agent/shared/sources/types";
export type { LoadedSource, FolderSourceConfig, SourceConnectionStatus };

// Skill types
import type {
  LoadedSkill,
  SkillMetadata,
} from "@craft-agent/shared/skills/types";
export type { LoadedSkill, SkillMetadata };

// Resource bundle types (cross-workspace export/import)
import type {
  ExportResourcesOptions,
  ExportResult,
  ResourceImportMode,
  ResourceBundle,
  ResourceImportResult,
} from "@craft-agent/shared/resources";
export type {
  ExportResourcesOptions,
  ExportResult,
  ResourceImportMode,
  ResourceBundle,
  ResourceImportResult,
};

// LLM connection types
import type {
  LlmConnection,
  LlmConnectionWithStatus,
  LlmAuthType,
  LlmProviderType,
  NetworkProxyMode,
  NetworkProxySettings,
  BrowserProfile,
  WebSearchProviderPreference,
  WebFetchMode,
} from "@craft-agent/shared/config";
export type {
  LlmConnection,
  LlmConnectionWithStatus,
  LlmAuthType,
  LlmProviderType,
  NetworkProxyMode,
  NetworkProxySettings,
  WebSearchProviderPreference,
  WebFetchMode,
};
import type {
  DecisionLayerFeature,
  DecisionLayerSettings,
  DecisionLayerSettingsPatch,
  DecisionLayerStatus,
  DecisionProviderId,
  DecisionServerProbe,
  DecisionTestResult,
  DecisionToggleUsage,
} from "@craft-agent/shared/decisions";
export type {
  DecisionLayerFeature,
  DecisionLayerSettings,
  DecisionLayerSettingsPatch,
  DecisionLayerStatus,
  DecisionProviderId,
  DecisionServerProbe,
  DecisionTestResult,
  DecisionToggleUsage,
};

// =============================================================================
// GUI-only types (not used by server/handler code)
// =============================================================================

/**
 * Browser toolbar window IPC channels (preload <-> BrowserPaneManager).
 * Kept separate from RPC_CHANNELS because these are scoped to toolbar windows.
 */
export const BROWSER_TOOLBAR_CHANNELS = {
  NAVIGATE: "browser-toolbar:navigate",
  GO_BACK: "browser-toolbar:go-back",
  GO_FORWARD: "browser-toolbar:go-forward",
  RELOAD: "browser-toolbar:reload",
  STOP: "browser-toolbar:stop",
  OPEN_MENU: "browser-toolbar:open-menu",
  HIDE: "browser-toolbar:hide",
  DESTROY: "browser-toolbar:destroy",
  STATE_UPDATE: "browser-toolbar:state-update",
  THEME_COLOR: "browser-toolbar:theme-color",
  /** Manage this window's own tabs from the strip it draws: switch, close, add. */
  TABS: "browser-toolbar:tabs",
} as const;

/** Tool icon mapping entry from tool-icons.json (with icon resolved to data URL) */
export interface ToolIconMapping {
  id: string;
  displayName: string;
  /** Data URL of the icon (e.g., data:image/png;base64,...) */
  iconDataUrl: string;
  commands: string[];
}

/**
 * Browser pane creation options
 */
/**
 * The page a create / open actually landed on.
 *
 * An address opened on a server is not on this machine's screen, so the caller that asked for
 * it also has to be able to *show* it: the viewer needs the window and the tab, not just the
 * fact that the call succeeded.
 */
export interface BrowserOpenedPage {
  instanceId: string;
  /** Null when the window has no tab to show — nothing to watch, but the page did open. */
  tabId: string | null;
}

export interface BrowserPaneCreateOptions {
  id?: string;
  show?: boolean;
  bindToSessionId?: string;
  /**
   * Which profile's window to open, by id.
   *
   * The window is the profile (one per workspace and profile), so this says *which* window
   * the person asked for. Left out, the workspace's own answer is used — the same window
   * "Open browser" has always brought up.
   */
  profileId?: string;
  /**
   * Give me a tab to use, opening the window if it is not up yet.
   *
   * *A* tab, not *another* tab: a window that has never been used already holds the
   * blank tab this is asking for, so its own tab is the answer and nothing is added
   * beside it — otherwise "New tab" on a browser that was not open yet would come up
   * with two identical blank tabs. A window that is in use gets a real new
   * tab. The rail's own `+` is the other intent and does not come through here: there
   * a person is looking at the window and asking for one more tab.
   */
  newTab?: boolean;
}

/**
 * Manage one browser window's own tabs from the main window.
 *
 * The window is named because a tab only means something inside one; the action is one
 * of five because the five verbs sit together, and `tabId` is absent only for `new`,
 * which has no target yet.
 */
export interface BrowserPaneTabAction {
  instanceId: string;
  /**
   * `activate` / `close` / `new` manage the tabs. `release` is the person dismissing their
   * own half of a locked tab's overlay: the purple ring, the dim and the input shield go away
   * so they can work in the page, while the agent's hold — and every agent-to-agent rule that
   * reads it — stays exactly as it was. `acknowledge` says the person has opened the tab, so
   * the "driven, not working here" dot goes.
   */
  action: "activate" | "close" | "new" | "release" | "acknowledge";
  tabId?: string;
}

/**
 * Empty-state launch request from the browser empty-state renderer.
 */
export interface BrowserEmptyStateLaunchPayload {
  route: string;
  token?: string;
}

/**
 * Result of browser empty-state launch handling.
 */
export interface BrowserEmptyStateLaunchResult {
  ok: boolean;
  handled: boolean;
  reason?: string;
}

export type TransportMode = "local" | "remote";

export type TransportConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "failed";

export type TransportConnectionErrorKind =
  "auth" | "scope" | "protocol" | "timeout" | "network" | "server" | "unknown";

export interface TransportConnectionError {
  kind: TransportConnectionErrorKind;
  message: string;
  code?: string;
}

export interface TransportCloseInfo {
  code?: number;
  reason?: string;
  wasClean?: boolean;
}

export interface TransportConnectionState {
  mode: TransportMode;
  status: TransportConnectionStatus;
  url: string;
  attempt: number;
  nextRetryInMs?: number;
  lastError?: TransportConnectionError;
  lastClose?: TransportCloseInfo;
  updatedAt: number;
}

// =============================================================================
// ElectronAPI — type-safe IPC API exposed to renderer
// =============================================================================

// Re-import types for ElectronAPI
import type {
  WorkspaceInfo,
  Workspace,
  SessionMetadata,
  StoredAttachment as StoredAttachmentType,
} from "@craft-agent/core/types";

// Import protocol types used by ElectronAPI (they come through the `export *` above,
// but we need them in scope for the interface definition)
import type {
  Session,
  UnreadSummary,
  CreateSessionOptions,
  TaskValidationResultDto,
  TaskCreateRequest,
  TaskCreateResult,
  TaskGenerateRequest,
  TaskGenerateAck,
  TaskGenerateResult,
  TaskRunRequest,
  TaskRunSnapshotDto,
  TaskGetResult,
  TaskResultsDto,
  FileAttachment,
  SendMessageOptions,
  SessionEvent,
  PermissionResponseOptions,
  CredentialResponse,
  SessionCommand,
  ShareResult,
  RewindResult,
  RefreshTitleResult,
  FileSearchResult,
  SessionSearchResult,
  LlmConnectionSetup,
  TestLlmConnectionParams,
  TestLlmConnectionResult,
  SkillFile,
  SessionFile,
  OAuthResult,
  McpToolsResult,
  GitBashStatus,
  ClaudeOAuthResult,
  UpdateInfo,
  WorkspaceSettings,
  PermissionModeState,
  BrowserInstanceInfo,
  BrowserLoadError,
  BrowserStreamFrame,
  BrowserStreamInput,
  BrowserCaretRect,
  BrowserStreamStartRequest,
  BrowserStreamStartResult,
  AndroidDeviceInfo,
  AndroidDeviceDiagnostics,
  AndroidDiagnostics,
  AndroidHelperSetupResult,
  AndroidPaneStatus,
  AndroidControlChanged,
  AndroidPhoneStateChanged,
  AndroidDevicesChanged,
  AndroidStreamFrame,
  AndroidPaneRecordStart,
  AndroidPaneRecordStop,
  AndroidHelperState,
  AndroidInputRefusal,
  AndroidInputResult,
  AndroidTextSetupResult,
  AndroidStreamInput,
  AndroidStreamStartRequest,
  AndroidStreamStartResult,
  DesktopStreamFrame,
  DesktopStreamInput,
  DesktopStreamStateEvent,
  DesktopStreamStartResult,
  BrowserToolbarAction,
  DeepLinkNavigation,
  TestAutomationPayload,
  TestAutomationResult,
  WindowCloseRequest,
  DirectoryListingResult,
  RemoteSessionTransferPayload,
  ImportRemoteSessionTransferResult,
  SessionConversation,
  NewConversationResult,
  ConnectedClientInfo,
  DeviceTokenInfo,
} from "@craft-agent/shared/protocol";

/** One device `device_tool` can name — also what Server → Devices lists. */
export type { DeviceToolInfo } from "@craft-agent/shared/agent/device-tool";
import type { DeviceToolInfo } from "@craft-agent/shared/agent/device-tool";

/**
 * What one window is connected to.
 *
 * Connection is a **window** property, not an install-wide mode: a window can be local while
 * another one talks to a hub. The saved connection holds the URL and token; a window carries the
 * resolved target for as long as it is open.
 */
export interface RemoteWindowTarget {
  /** The saved connection this window was opened on. */
  connectionId: string;
  /** Resolved from the saved connection when the window is created or restored. */
  url: string;
  token: string;
  workspaceId?: string;
  /** Display name of the hub, when known (shown in the tray and the title). */
  name?: string;
}

/** This window's connection state, read by the server settings page and Connect to Server… */
export interface ClientModeInfo {
  /** Every server this app can open a window on. */
  connections: RemoteConnection[];
  /** The remote server **this window** is connected to (`null` = this window is local). */
  running: RemoteWindowTarget | null;
  /** Server Mode is enabled in the local config. */
  serverEnabled: boolean;
}

export interface ClientModeTestResult {
  ok: boolean;
  error?: string;
  serverVersion?: string;
  /** What the tested credential may do, reported by the hub's handshake. */
  scope?: "client" | "device" | "both";
}

/** One saved server's reachability right now (`unknown` = no link yet). */
export interface RemoteConnectionStatus {
  id: string;
  status: TransportConnectionStatus | "unknown";
  /** What the saved credential may do; `null` until the link has handshaken. */
  scope?: "client" | "device" | "both" | null;
}

/** Stable identity of this install, as advertised on the WS handshake. */
export interface ClientIdentity {
  deviceId: string;
  name: string;
  platform: string;
}

/**
 * A right click a preview frame reported, in window viewport pixels.
 *
 * The app's React tree never sees a sandboxed frame's events, so main forwards what the click was
 * on — an address, a picture, or both — for the renderer to open its own menu at that point.
 */
export interface BrowserContextMenuRequest {
  x: number;
  y: number;
  linkURL: string;
  srcURL: string;
  mediaType: 'none' | 'image' | 'audio' | 'video' | 'canvas' | 'file' | 'plugin';
  /** A picture the click named, when its address was the preview's own served origin. */
  filePath: string;
  /**
   * The link the picture sits inside, when its address was the preview's own served origin.
   *
   * An image wrapped in `<a href="page.html">` reports both subjects; the menu keeps both, the
   * way Chrome does, instead of choosing one for the person.
   */
  linkFilePath: string;
}

/**
 * A right click on selected text, reported by main.
 *
 * The app's own menu answers it: a composer, a message, a document and a sandboxed frame all have
 * a selection, and only the last of them is somewhere React cannot listen.
 */
export interface BrowserTextMenuRequest {
  x: number;
  y: number;
  text: string;
  editable: boolean;
  /**
   * The same selection as markup, when the frame could provide it. Copying offers both, the way
   * the browser's own copy does, so a paste into a rich editor keeps what the page looked like.
   * Empty when the frame is gone or the selection has no markup.
   */
  html: string;
}

/**
 * A right click inside a browser page, as the browser window's chrome document needs it.
 *
 * The page is a native view the chrome does not share a document with, so the click is captured in
 * the main process and handed to the chrome, which draws the menu. `x`/`y` are already the chrome
 * document's coordinates — the page's own click plus the page's place in the window.
 */
export interface BrowserPageContextMenuRequest {
  x: number;
  y: number;
  /** The address of the document the click was in. */
  pageURL: string;
  linkURL: string;
  linkText: string;
  /** The media's address — a picture, a video or an audio file; `http(s)`, `file:` or `data:` only. Other schemes have no bytes to copy. */
  srcURL: string;
  mediaType: 'none' | 'image' | 'audio' | 'video' | 'canvas' | 'file' | 'plugin';
  selectionText: string;
  isEditable: boolean;
  canCut: boolean;
  canCopy: boolean;
  canPaste: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  /** Whether the picture has bytes the main process can put on the clipboard. */
  canCopyImage: boolean;
  /**
   * Whether this page can be shown as source.
   *
   * False on a source view itself: the tab is already the source, and a row that reopened it would
   * only make another copy of the same page.
   */
  canViewSource: boolean;
  /** Developer builds only: inspect the element at the click. */
  canInspect: boolean;
}

/**
 * What the page's context menu can be asked to do.
 *
 * Only names travel back: the click's own facts stay in the main process, so a menu item cannot
 * turn into an instruction to open an address the page never named.
 */
export type BrowserPageContextMenuAction =
  | 'copy'
  | 'cut'
  | 'paste'
  | 'copy-link'
  | 'open-link'
  | 'open-link-system'
  | 'copy-image'
  | 'copy-image-address'
  | 'open-image'
  | 'copy-page-address'
  | 'open-page-system'
  | 'view-source'
  | 'back'
  | 'forward'
  | 'reload'
  | 'inspect';

/**
 * What a path is, alongside whether it may be read.
 *
 * `exists` and `isDirectory` are answered even when the boundary refuses the path: the person is
 * shown the real path before deciding, and a click still needs to know whether it is a folder.
 *
 * `path` is the path the host will actually use — what a Windows shell's `/c/…`, a relative name,
 * or a `~` resolved to. Copying a path must copy this, not the spelling the message used.
 */
export type PathCheckResult = { exists: boolean; isDirectory: boolean; path?: string } & (
  | { ok: true }
  | { ok: false; reason: 'sensitive' | 'outside' | 'other'; message?: string }
);

export interface ElectronAPI {
  // Session management
  getSessions(): Promise<Session[]>;
  getUnreadSummary(): Promise<UnreadSummary>;
  markAllSessionsRead(workspaceId: string): Promise<void>;
  /**
   * One conversation, with its messages.
   *
   * `page` asks for the newest N messages (`before` = the oldest id you already
   * hold, to walk backwards). Omitted, the whole history is returned — the
   * behaviour every existing caller relies on.
   */
  getSessionMessages(
    sessionId: string,
    page?: {
      limit?: number;
      before?: string;
      include?: string;
      minQuestions?: number;
    },
  ): Promise<Session | null>;
  /**
   * Where `query` occurs in a conversation — over its whole history, not just
   * the page this client holds.
   */
  /**
   * Every question in a conversation (id + opening text), for the turn rail.
   * Covers the whole history, not just the loaded page.
   */
  getSessionQuestions(
    sessionId: string,
  ): Promise<{ id: string; text: string }[]>;
  searchSessionMessages(
    sessionId: string,
    query: string,
  ): Promise<{
    total: number;
    hits: { id: string; role: string; count: number; index: number }[];
    limited: boolean;
  }>;
  createSession(
    workspaceId: string,
    options?: CreateSessionOptions,
  ): Promise<Session>;
  deleteSession(sessionId: string): Promise<void>;
  sendMessage(
    sessionId: string,
    message: string,
    attachments?: FileAttachment[],
    storedAttachments?: StoredAttachmentType[],
    options?: SendMessageOptions,
  ): Promise<void>;
  /**
   * Replace the live conversation with a fresh one (the `/reset` command). Rejects while a turn
   * runs. `withSummary` first summarizes the stretch being archived and carries it into the new one.
   */
  newConversation(sessionId: string, options?: { withSummary?: boolean }): Promise<NewConversationResult>;
  /** Every stretch of a session's conversation, newest first. */
  listConversations(sessionId: string): Promise<SessionConversation[]>;
  /** Make an archived conversation the live one again. Rejects while a turn runs. */
  switchConversation(
    sessionId: string,
    conversationId: string,
  ): Promise<SessionConversation>;
  cancelProcessing(sessionId: string, silent?: boolean): Promise<void>;
  cancelQueuedMessage(
    sessionId: string,
    messageId: string,
    content?: string,
  ): Promise<{ cancelled: boolean }>;
  sendQueuedMessageNow(
    sessionId: string,
    messageId: string,
  ): Promise<{
    sent: boolean;
    reason?: "not-processing" | "not-queued" | "compacting";
  }>;
  killShell(
    sessionId: string,
    shellId: string,
  ): Promise<{ success: boolean; error?: string }>;
  getTaskOutput(taskId: string): Promise<string | null>;

  // Tasks (Conductor)
  validateTask(
    workspaceId: string,
    yaml: string,
  ): Promise<TaskValidationResultDto>;
  createTask(
    workspaceId: string,
    req: TaskCreateRequest,
  ): Promise<TaskCreateResult>;
  generateTask(
    workspaceId: string,
    req: TaskGenerateRequest,
  ): Promise<TaskGenerateAck>;
  /** Async generate result (or error), keyed by orchestratorSessionId. Subscribe before/after generateTask. */
  onTaskGenerated(
    callback: (workspaceId: string, result: TaskGenerateResult) => void,
  ): () => void;
  runTask(
    workspaceId: string,
    req: TaskRunRequest,
  ): Promise<TaskRunSnapshotDto>;
  pauseTask(workspaceId: string, slug: string, runId: string): Promise<void>;
  resumeTask(workspaceId: string, slug: string, runId: string): Promise<void>;
  stopTask(workspaceId: string, slug: string, runId: string): Promise<void>;
  getTask(
    workspaceId: string,
    slug: string,
    runId?: string,
  ): Promise<TaskGetResult>;
  listTasks(workspaceId: string): Promise<string[]>;
  getTaskResults(
    workspaceId: string,
    slug: string,
    runId?: string,
  ): Promise<TaskResultsDto>;
  /** Answer a `kind: approval` gate node (a step a person decides, not a session). */
  resolveTaskApproval(
    workspaceId: string,
    slug: string,
    runId: string,
    nodeId: string,
    approved: boolean,
    note?: string,
  ): Promise<TaskRunSnapshotDto>;

  respondToPermission(
    sessionId: string,
    requestId: string,
    allowed: boolean,
    alwaysAllow: boolean,
    options?: PermissionResponseOptions,
  ): Promise<boolean>;
  respondToCredential(
    sessionId: string,
    requestId: string,
    response: CredentialResponse,
  ): Promise<boolean>;

  // Consolidated session command handler
  sessionCommand(
    sessionId: string,
    command: Extract<
      SessionCommand,
      { type: "markPendingPlanExecutionDispatched" }
    >,
  ): Promise<boolean>;
  sessionCommand(
    sessionId: string,
    command: Exclude<
      SessionCommand,
      { type: "markPendingPlanExecutionDispatched" }
    >,
  ): Promise<
    | void
    | ShareResult
    | RefreshTitleResult
    | RewindResult
    | { count: number }
    | { reordered: boolean }
  >;

  // Server info (REMOTE_ELIGIBLE — returns data from whichever server owns the workspace)
  getServerHomeDir(): Promise<string>;

  // Server mode configuration
  getServerConfig(): Promise<
    import("@craft-agent/shared/config/server-config").ServerConfig
  >;
  setServerConfig(
    config: import("@craft-agent/shared/config/server-config").ServerConfig,
  ): Promise<void>;
  getServerStatus(): Promise<
    import("@craft-agent/shared/config/server-config").ServerStatus
  >;
  /** Restart the server this window is on (the hub, in a remote window). */
  restartServer(): Promise<{ ok: boolean }>;
  /** Devices other than this machine that this hub can drive (one row per machine). */
  getConnectedDevices(): Promise<DeviceToolInfo[]>;
  /** Set the person's own name for a device (`null` clears it); the agent accepts it in calls. */
  setDeviceAlias(
    deviceId: string,
    alias: string | null,
  ): Promise<DeviceToolInfo>;
  /** Forget an offline device record. */
  forgetDevice(deviceId: string): Promise<void>;
  /** Device slots on this hub — pending ones included. */
  listDeviceTokens(): Promise<DeviceTokenInfo[]>;
  /** Create a slot; the token comes back once and is never stored in plaintext. */
  createDeviceToken(
    label?: string,
    scope?: "client" | "device" | "both",
  ): Promise<{ token: string; entry: DeviceTokenInfo }>;
  /** Delete a slot (drops any connection authenticated with it). */
  removeDeviceToken(tokenId: string): Promise<boolean>;
  /** Change what a device slot may do — e.g. drop to `device` to revoke its remote access. */
  setDeviceTokenScope(
    tokenId: string,
    scope: "client" | "device" | "both",
  ): Promise<boolean>;

  // Remote connections (per window — direct IPC, works while connected to a remote server)
  getClientMode(): Promise<ClientModeInfo>;
  /** Add or update a server this app can open windows on. */
  saveRemoteConnection(connection: RemoteConnection): Promise<RemoteConnection>;
  removeRemoteConnection(connectionId: string): Promise<void>;
  /** Open a window on a saved server, on `workspaceId` when given. */
  connectToRemoteConnection(
    connectionId: string,
    workspaceId?: string,
  ): Promise<void>;
  testClientModeConnection(
    serverUrl: string,
    token: string,
  ): Promise<ClientModeTestResult>;
  /**
   * Browse a **saved server's** filesystem, whichever server this window is on.
   *
   * Workspace creation is two-level (host, then folder): the host may be a server this window is
   * not connected to, so these take the connection explicitly instead of riding the window's client.
   */
  listRemoteDirectories(
    connectionId: string,
    dirPath: string,
    options?: { includeFiles?: boolean },
  ): Promise<DirectoryListingResult>;
  getRemoteHomeDir(connectionId: string): Promise<string>;
  /**
   * The workspaces a saved server owns — the second level of the workspace dropdown.
   * `denied` means the link is up but its credential may not drive the hub, so the list was refused.
   */
  listRemoteWorkspaces(
    connectionId: string,
  ): Promise<{ workspaces: WorkspaceInfo[]; denied: boolean }>;
  /** Reachability of every saved server, shown next to its name. */
  getRemoteConnectionStatuses(): Promise<RemoteConnectionStatus[]>;
  /**
   * Name this window's title. Only remote windows use it: their workspace is on the hub, so the
   * main process cannot resolve its name; `null` hands the title back to the automatic rule.
   */
  setWindowTitle(title: string | null): Promise<void>;
  checkRemoteWorkspaceSlug(
    connectionId: string,
    slug: string,
  ): Promise<{ exists: boolean; path: string }>;
  /** Register a workspace on that server. Opening an existing folder there is the same call. */
  createRemoteWorkspace(
    connectionId: string,
    folderPath: string,
    name: string,
  ): Promise<Workspace>;
  /** Open a window connected to the saved remote server (or the one this window is on). */
  openRemoteWindow(workspaceId?: string): Promise<void>;
  /**
   * Switch **this** remote window to another workspace on its hub, in place.
   *
   * The window and its connection stay; only the workspace the connection speaks for changes —
   * a remote folder re-opened in the same window. Throws when this window is not a remote one
   * (a local window switches with `switchWorkspace`).
   */
  switchRemoteWorkspace(workspaceId: string): Promise<void>;
  /**
   * Point **this** window at a saved server, in place.
   *
   * Works from a local window as well: the hub connection is built and this window becomes a
   * remote one, the way VS Code reconnects a window to another host without opening a second one.
   */
  switchRemoteServer(connectionId: string, workspaceId?: string): Promise<void>;
  /**
   * Bring **this** window back to this machine's server, in place.
   *
   * The inverse of `switchRemoteServer`: the hub connection is released and the window answers
   * from this machine again. Throws when the window is already local.
   */
  switchLocalWorkspace(workspaceId: string): Promise<void>;
  /**
   * This machine's workspaces, whatever this window is currently on.
   *
   * `getWorkspaces` answers for the window's own server (the hub, in a remote window); the
   * workspace dropdown needs this one to offer "back to this machine".
   */
  getLocalWorkspaces(): Promise<Workspace[]>;
  /** Open a window on this machine's own server. */
  openLocalWindow(): Promise<void>;
  /** Electron webContents id of this window — used to mark "this window" in client lists. */
  getWebContentsId(): number;
  /** This install's stable device identity — used to mark "this device" in browser-host pickers. */
  getClientIdentity(): ClientIdentity;
  /**
   * Where this window now points: a saved server (edited, joined, or switched to) or `null` when
   * it is on this machine again. The transport has already been re-pointed; this only tells the
   * renderer which scope its UI should answer for.
   */
  onRemoteTargetChanged(
    callback: (target: RemoteWindowTarget | null) => void,
  ): () => void;

  // App lifecycle
  relaunchApp(): Promise<void>;
  removeWorkspace(workspaceId: string): Promise<boolean>;

  // Appearance → Default zoom (percent). Main process stores and applies it; Electron only.
  getDefaultZoomLevel(): Promise<number>;
  setDefaultZoomLevel(level: number): Promise<number>;

  // Remote session transfer (main-process orchestrated, supports chunked upload)
  transferSessionToWorkspace(
    sessionId: string,
    targetWorkspaceId: string,
    sessionIndex?: number,
    sessionCount?: number,
  ): Promise<{ sessionId: string }>;
  onTransferProgress(
    callback: (progress: {
      sessionIndex: number;
      sessionCount: number;
      chunkSent: number;
      chunkTotal: number;
    }) => void,
  ): () => void;

  // Session export/import (cross-workspace transfer)
  exportSession(sessionId: string): Promise<unknown>;
  importSession(
    targetWorkspaceId: string,
    bundle: unknown,
    mode: "move" | "fork",
  ): Promise<{ sessionId: string; warnings?: string[] }>;
  exportRemoteSessionTransfer(
    sessionId: string,
  ): Promise<RemoteSessionTransferPayload>;
  importRemoteSessionTransfer(
    targetWorkspaceId: string,
    payload: RemoteSessionTransferPayload,
  ): Promise<ImportRemoteSessionTransferResult>;

  // Pending plan execution (for reload recovery)
  getPendingPlanExecution(
    sessionId: string,
  ): Promise<{
    planPath: string;
    draftInputSnapshot?: string;
    awaitingCompaction: boolean;
    executionDispatched: boolean;
  } | null>;
  // Permission mode reconciliation
  getSessionPermissionModeState(
    sessionId: string,
  ): Promise<PermissionModeState | null>;

  // Workspace management
  getWorkspaces(): Promise<Workspace[]>;
  createWorkspace(folderPath: string, name: string): Promise<Workspace>;
  checkWorkspaceSlug(slug: string): Promise<{ exists: boolean; path: string }>;

  // Server-level workspace operations (for remote window discovery)
  getServerWorkspaces(): Promise<WorkspaceInfo[]>;
  createServerWorkspace(name: string): Promise<WorkspaceInfo>;

  // Window management
  getWindowWorkspace(): Promise<string | null>;
  getWindowMode(): Promise<string | null>;
  openWorkspace(workspaceId: string): Promise<void>;
  openSessionInNewWindow(workspaceId: string, sessionId: string): Promise<void>;
  /** Open a file in a window of its own, or focus the one already showing it. */
  openFileWindow(workspaceId: string, filePath: string): Promise<void>;
  /** A file's own window has painted its preview; main can show the window now. */
  fileWindowReady(): void;
  switchWorkspace(workspaceId: string): Promise<void>;
  closeWindow(): Promise<void>;
  confirmCloseWindow(): Promise<void>;
  /** Cancel a pending close request (renderer handled it by closing a modal/panel). */
  cancelCloseWindow(): Promise<void>;
  /** Listen for close requests and receive source metadata. Returns cleanup function. */
  onCloseRequested(callback: (request: WindowCloseRequest) => void): () => void;
  /** Show/hide macOS traffic light buttons (for fullscreen overlays) */
  setTrafficLightsVisible(visible: boolean): Promise<void>;

  // Event listeners
  onSessionEvent(callback: (event: SessionEvent) => void): () => void;
  onUnreadSummaryChanged(
    callback: (summary: UnreadSummary) => void,
  ): () => void;

  /** Speech to text: settings, models, and one recording read back as words. */
  asrConfig(): Promise<{
    config: import("@craft-agent/shared/media").AsrConfig;
    path: string;
    problem?: string;
    /** Whether the cloud provider already has a key in the credential store. */
    hasKey: boolean;
  }>;
  asrConfigSave(request: {
    config: import("@craft-agent/shared/media").AsrConfig;
    /** A key typed in the form; omitted or empty keeps the stored one. */
    apiKey?: string;
    /** Forget the stored key for the chosen provider. */
    clearKey?: boolean;
  }): Promise<{
    ok: boolean;
    config?: import("@craft-agent/shared/media").AsrConfig;
    hasKey?: boolean;
    message?: string;
  }>;
  asrModels(): Promise<{
    root: string;
    models: Array<{ id: string; dir: string }>;
    /** The model a transcription would use; `null` when nothing is installed. */
    chosen: { id: string } | null;
    vad: boolean;
    /** What the app can fetch by itself, and whether it is already in `root`. */
    downloads: Array<{
      id: string;
      title: string;
      bytes: number;
      installed: boolean;
    }>;
    /** The hosts a download may come from. */
    mirrors: Array<{
      id: import("@craft-agent/shared/media").ModelMirror;
      label: string;
    }>;
  }>;
  asrDownload(request?: {
    modelId?: string;
    mirror?: import("@craft-agent/shared/media").ModelMirror;
  }): Promise<{
    status: import("@craft-agent/shared/media").ModelDownloadStatus;
  }>;
  asrDownloadStatus(): Promise<{
    status: import("@craft-agent/shared/media").ModelDownloadStatus;
  }>;
  asrDownloadCancel(): Promise<{
    status: import("@craft-agent/shared/media").ModelDownloadStatus;
  }>;
  /** The workspace's omni model: settings, and the key status of the chosen provider. */
  omniConfig(): Promise<{
    config: import("@craft-agent/shared/media").OmniConfig;
    path: string;
    problem?: string;
    /** Whether the chosen provider already has a key in the credential store. */
    hasKey: boolean;
  }>;
  omniConfigSave(request: {
    config: import("@craft-agent/shared/media").OmniConfig;
    /** A key typed in the form; omitted or empty keeps the stored one. */
    apiKey?: string;
    /** Forget the stored key for the chosen provider. */
    clearKey?: boolean;
  }): Promise<{
    ok: boolean;
    config?: import("@craft-agent/shared/media").OmniConfig;
    hasKey?: boolean;
    message?: string;
  }>;
  /** The workspace's speech synthesizer: settings, and whether the key is stored. */
  ttsConfig(): Promise<{
    config: import("@craft-agent/shared/media").TtsConfig;
    path: string;
    problem?: string;
    hasKey: boolean;
  }>;
  ttsConfigSave(request: {
    config: import("@craft-agent/shared/media").TtsConfig;
    /** A key typed in the form; omitted or empty keeps the stored one. */
    apiKey?: string;
    /** Forget the stored key. */
    clearKey?: boolean;
  }): Promise<{
    ok: boolean;
    config?: import("@craft-agent/shared/media").TtsConfig;
    hasKey?: boolean;
    message?: string;
  }>;
  /** Audio generation (Seed-Audio 1.5 on 火山方舟): settings, and whether the Ark key is stored. */
  audioConfig(): Promise<{
    config: import("@craft-agent/shared/media").AudioConfig;
    path: string;
    problem?: string;
    hasKey: boolean;
  }>;
  audioConfigSave(request: {
    config: import("@craft-agent/shared/media").AudioConfig;
    /** A key typed in the form; omitted or empty keeps the stored one. */
    apiKey?: string;
    /** Forget the stored key. */
    clearKey?: boolean;
  }): Promise<{
    ok: boolean;
    config?: import("@craft-agent/shared/media").AudioConfig;
    hasKey?: boolean;
    message?: string;
  }>;
  /** The panel's "配音": one script into an mp3 at a path inside the workspace. */
  ttsSynthesize(request: {
    text: string;
    outPath: string;
    voiceId?: string;
    speed?: number;
  }): Promise<{
    ok: boolean;
    path?: string;
    duration?: number;
    voice?: string;
    message?: string;
  }>;
  /** One recording's words — `asr_tool transcribe` behind a card's button, so local or cloud is the person's setting. */
  asrTranscribe(request: {
    audioPath: string;
    /** `zh`, `en`, `ja`… Omitted means "let the model decide". */
    language?: string;
  }): Promise<{
    ok: boolean;
    text?: string;
    /** Subtitles built from the same sentence timings; present on every successful run. */
    srt?: string;
    model?: string;
    message?: string;
  }>;
  /**
   * The session's request trace (`sessions/<id>/llm`): what it is using, and clearing it.
   *
   * It is always being written, so these are the only two questions a panel has. Both answer
   * with the usage *after* the call, so a panel does not have to guess what changed.
   */
  traceUsage(sessionId: string): Promise<{
    ok: boolean
    usage?: { entries: number; days: number; bytes: number }
    message?: string
  }>
  /** The index of a session's trace, newest first, for the panel's list. */
  traceList(request: {
    sessionId: string
    limit?: number
    kind?: 'request' | 'response' | 'tool' | 'egress' | 'compaction' | 'decision'
    origin?: 'main' | 'call_llm' | 'mini' | 'understand' | 'ask_model' | 'asr' | 'tts' | 'audio' | 'subagent' | 'compaction' | 'decision'
  }): Promise<{
    ok: boolean
    entries?: Array<{
      id: string
      for?: string
      kind: 'request' | 'response' | 'tool' | 'egress' | 'compaction' | 'decision'
      ts: string
      model?: string
      backend?: string
      origin?: 'main' | 'call_llm' | 'mini' | 'understand' | 'ask_model' | 'asr' | 'tts' | 'audio' | 'subagent' | 'compaction' | 'decision'
      parentRequestId?: string
      /** On a drill-down opened inside a tool call: the model's `tool_use` id. */
      parentToolUseId?: string
      /** Reserved: the subagent run that produced this entry (not written yet). */
      agentId?: string
      /** Reserved: the subagent run that spawned it (not written yet). */
      parentAgentId?: string
      /** Reserved: the conversation this entry belongs to (not written yet). */
      sessionId?: string
      /** Reserved: the conversation that spawned this one (not written yet). */
      parentSessionId?: string
      bytes: number
      addedText?: string
      placeholders?: Record<string, number>
      status?: string
      stopReason?: string
      ms?: number
      usage?: { tokIn?: number; tokOut?: number; cacheRead?: number; cacheWrite?: number }
      egressTarget?: 'file' | 'mcp' | 'llm' | 'web' | 'local'
      /** On a spawn_session tool entry: the conversation it created. */
      childSessionId?: string
      compactionTrigger?: 'manual' | 'auto'
      tokensBefore?: number
      tokensAfter?: number
      /** On a decision entry: which host feature asked, and the decisions.jsonl record it produced. */
      decisionFeature?: string
      decisionId?: string
      preview: string
    }>
    /** Entries matching the filter, before the page cap. */
    total?: number
    /** Frame-level totals over the whole index; independent of page and filter. */
    summary?: {
      requests: number
      models: string[]
      lastTs?: string
      placeholders: Record<string, number>
      cacheRead?: number
    }
    message?: string
  }>
  /** One entry's body; image bytes are kept so the panel can draw the picture. */
  traceEntry(request: { sessionId: string; id: string }): Promise<{
    ok: boolean
    id?: string
    kind?: 'request' | 'response' | 'tool' | 'egress' | 'compaction' | 'decision'
    ts?: string
    text?: string
    message?: string
  }>

  /** Full-text search inside one session's trace: which turn said it. */
  traceSearch(request: { sessionId: string; query: string; limit?: number }): Promise<{
    ok: boolean
    hits?: Array<{ id: string; ts: string; model?: string; snippet: string }>
    message?: string
  }>

  tracePrune(request: {
    sessionId: string
    /** Keep the most recent N days (`1` = today, `0`/omitted = everything). */
    keepDays?: number
    /** Runaway guard, applied after the age rule. */
    maxBytes?: number
  }): Promise<{
    ok: boolean
    deletedDays?: string[]
    usage?: { entries: number; days: number; bytes: number }
    message?: string
  }>

  /** Read the words on a picture on this machine (`img-tool text`). */
  imgOcr(request: {
    imagePath: string;
    /** Longest side sent to the detector; 960 by default. Larger helps very small text. */
    maxSide?: number;
  }): Promise<{
    ok: boolean;
    text?: string;
    /** Every detected line, with the box it sat in. */
    lines?: Array<{
      text: string;
      confidence: number;
      box: { x: number; y: number; width: number; height: number };
    }>;
    engine?: string;
    width?: number;
    height?: number;
    message?: string;
  }>;
  // File operations
  /** Read a UTF-8 file. `maxBytes` reads only the head, for a thumbnail of a large text file. */
  readFile(path: string, maxBytes?: number, trusted?: boolean): Promise<string>;
  /** Read a file as binary data (Uint8Array) */
  readFileBinary(path: string, trusted?: boolean): Promise<Uint8Array>;
  /** Read a file as a data URL (data:{mime};base64,...) for binary preview (images, PDFs) */
  readFileDataUrl(path: string, trusted?: boolean): Promise<string>;
  /**
   * Whether a path is readable: the same boundary the reads use. `sensitive` (a key, `.env`) and
   * `outside` (not in the allowed folders) are the two answers a person may overrule after being
   * asked; `other` is a malformed path.
   *
   * The same answer carries what the path *is* — whether it exists at all, and whether it is a
   * folder — because a click has to decide between a preview, a folder, and "not there" before
   * reading anything.
   */
  checkFilePath(path: string): Promise<PathCheckResult>;
  /**
   * The origin a document's own folder is served at, for a preview's `<base>`. Null where this
   * host cannot serve one (the file is on another machine, or there is no file behind the text).
   */
  getHtmlOrigin(path: string): Promise<string | null>;
  /** Read an image file as a size-bounded preview data URL for lightweight thumbnail rendering. */
  readFilePreviewDataUrl(path: string, maxSize?: number): Promise<string>;
  /** Write UTF-8 content to a file. Bounded by this workspace's own folders. */
  writeFile(path: string, content: string): Promise<{ path: string }>;
  /**
   * Write bytes to a file. The same boundary as `writeFile` — documents (docx/xlsx/pptx) are
   * archives rather than text, so the office editors save through this one.
   */
  /** `overwrite` is the answer to a refusal: the file changed on disk, and the person said save anyway. */
  writeFileBinary(
    path: string,
    data: Uint8Array,
    overwrite?: boolean,
  ): Promise<{ path: string }>;
  /** Remove a timeline bundle (`timelines/<slug>/`). Refuses every other file. */
  deleteEdit(path: string): Promise<{ path: string }>;
  /** Let the media host serve media a person picked for a cut from outside the workspace. */
  allowTimelineMedia(paths: string[]): Promise<void>;
  /** Copy a timeline bundle beside the original; `title` names the copy. */
  duplicateTimeline(path: string, title?: string): Promise<{ path: string; name: string }>;
  /** Card poster for a cut: its custom cover, else its first frame (cached; `refresh` re-renders it). */
  getTimelinePoster(path: string, refresh?: boolean): Promise<{ dataUrl: string } | null>;
  /** A cut's playable address (craft-local timeline origin, else the hub's folder route), or null. */
  getTimelinePlayerUrl(path: string): Promise<{ url: string; mode: 'craft-local' | 'http'; route?: string } | null>;
  /** Copy a chosen image into the bundle as its cover (`cover.<ext>`). */
  importTimelineCover(path: string, sourceImage: string): Promise<{ ok: boolean; cover?: string; message?: string }>;
  /** Capture the cut at `at` (timeline seconds) as `cover.jpg`. */
  timelineCoverFromFrame(path: string, at: number): Promise<{ ok: boolean; cover?: string; message?: string }>;
  /** Delete the bundle's own cover image files. */
  removeTimelineCover(path: string): Promise<{ ok: boolean; message?: string }>;
  /** Resolve the cover in force, ensuring the first-frame cache exists. */
  ensureTimelineCover(path: string): Promise<{ ok: boolean; path?: string; custom?: boolean; message?: string }>;
  /** Save the cover in force to a path the person picks. */
  exportTimelineCover(path: string): Promise<{ canceled: boolean; path?: string; message?: string }>;
  /** Export tasks the timeline panel started in this workspace, newest first. */
  listEditExportJobs(): Promise<{ jobs: import('@craft-agent/shared/timeline/export-host').TimelineExportJob[] }>;
  /** Stop a queued or running timeline panel export task. */
  cancelEditExportJob(jobId: string): Promise<{ ok: boolean }>;
  openFileDialog(): Promise<string[]>;
  /**
   * Where to put a copy — `null` when the person cancelled.
   *
   * The document editors ask for this before a "Save As" or a redaction copy: the host writes to a
   * filesystem, and only a dialog can say which one a person means.
   */
  saveFileDialog(spec: {
    title?: string;
    defaultPath?: string;
    filters?: Array<{ name: string; extensions: string[] }>;
  }): Promise<{ canceled: boolean; filePath: string | null }>;
  readFileAttachment(path: string): Promise<FileAttachment | null>;
  /** Re-read a user-attached file by absolute path (bypasses workspace-dir validation).
   *  Used only by draft hydration for paths the user explicitly picked via OS dialog / drag. */
  readUserAttachment(path: string): Promise<FileAttachment | null>;
  storeAttachment(
    sessionId: string,
    attachment: FileAttachment,
  ): Promise<
    import("../../../../packages/core/src/types/index.ts").StoredAttachment
  >;
  generateThumbnail(base64: string, mimeType: string): Promise<string | null>;
  /** Returns the absolute filesystem path for a File (only works for file-picker / OS-drag Files). */
  getFilePath(file: File): string | null;

  // Filesystem search (for @ mention file selection)
  searchFiles(basePath: string, query: string): Promise<FileSearchResult[]>;

  // Server filesystem browsing (remote mode)
  listServerDirectory(
    dirPath: string,
    options?: { includeFiles?: boolean },
  ): Promise<DirectoryListingResult>;
  /** Whether `dirPath` currently exists as a directory on the server. */
  checkServerDirectory(dirPath: string): Promise<boolean>;
  // Debug: send renderer logs to main process log file
  debugLog(...args: unknown[]): void;

  // Theme
  getSystemTheme(): Promise<boolean>;
  onSystemThemeChange(callback: (isDark: boolean) => void): () => void;

  // System
  getVersions(): { node: string; chrome: string; electron: string };
  /** Returns the renderer host environment without going through RPC. */
  getRuntimeEnvironment(): "electron" | "web";
  getHomeDir(): Promise<string>;
  isDebugMode(): Promise<boolean>;

  // Transport connection status (preload-local, not RPC channels)
  getTransportConnectionState(): Promise<TransportConnectionState>;
  onTransportConnectionStateChanged(
    callback: (state: TransportConnectionState) => void,
  ): () => void;
  reconnectTransport(): Promise<void>;

  /** Fired after a WebSocket reconnect. isStale=true means buffer was evicted — full refresh needed. */
  onReconnected(callback: (isStale: boolean) => void): () => void;

  /** Check whether the server registered a handler for a given RPC channel. */
  isChannelAvailable(channel: string): boolean;

  // Auto-update
  checkForUpdates(): Promise<UpdateInfo>;
  getUpdateInfo(): Promise<UpdateInfo>;
  installUpdate(): Promise<void>;
  dismissUpdate(version: string): Promise<void>;
  getDismissedUpdateVersion(): Promise<string | null>;
  onUpdateAvailable(callback: (info: UpdateInfo) => void): () => void;
  onUpdateDownloadProgress(callback: (progress: number) => void): () => void;

  // Release notes
  getReleaseNotes(): Promise<string>;
  getLatestReleaseVersion(): Promise<string | undefined>;

  // System warnings (startup checks)
  getSystemWarnings(): Promise<{
    vcredistMissing: boolean;
    downloadUrl?: string;
  }>;

  // Shell operations
  openUrl(url: string): Promise<void>;
  /** `trusted` is the person's confirmation after being told the path is outside the boundary. */
  openFile(path: string, trusted?: boolean): Promise<void>;
  /** Open a file or folder as a `file://` page in the person's own browser. */
  openFileInSystemBrowser(path: string, trusted?: boolean): Promise<void>;
  showInFolder(path: string, trusted?: boolean): Promise<void>;
  /** Put the file itself on the OS clipboard, as a file the file manager can paste. */
  copyFileToClipboard(path: string, trusted?: boolean): Promise<void>;
  /** Put the image itself on the OS clipboard, as a picture other apps can paste. */
  copyImageToClipboard(path: string, trusted?: boolean): Promise<void>;
  /** Download an http(s) picture and put it on the OS clipboard. */
  copyImageUrlToClipboard(url: string): Promise<void>;

  // Menu event listeners
  onMenuNewChat(callback: () => void): () => void;
  onMenuOpenSettings(callback: () => void): () => void;
  onMenuKeyboardShortcuts(callback: () => void): () => void;
  onMenuToggleFocusMode(callback: () => void): () => void;
  onMenuToggleSidebar(callback: () => void): () => void;

  // Deep link navigation listener (for external craftagents:// URLs)
  onDeepLinkNavigate(callback: (nav: DeepLinkNavigation) => void): () => void;

  // Auth
  showLogoutConfirmation(): Promise<boolean>;
  showDeleteSessionConfirmation(name: string): Promise<boolean>;
  logout(): Promise<void>;

  // Credential health check (startup validation)
  getCredentialHealth(): Promise<CredentialHealthStatus>;

  // Onboarding
  getAuthState(): Promise<AuthState>;
  getSetupNeeds(): Promise<SetupNeeds>;
  startWorkspaceMcpOAuth(
    mcpUrl: string,
  ): Promise<OAuthResult & { clientId?: string }>;
  // Claude OAuth (two-step flow)
  startClaudeOAuth(): Promise<{
    success: boolean;
    authUrl?: string;
    error?: string;
  }>;
  exchangeClaudeCode(
    code: string,
    connectionSlug: string,
  ): Promise<ClaudeOAuthResult>;
  hasClaudeOAuthState(): Promise<boolean>;
  clearClaudeOAuthState(): Promise<{ success: boolean }>;
  /** Defer onboarding setup — user chose "Setup later" */
  deferSetup(): Promise<{ success: boolean }>;

  // ChatGPT OAuth (for Codex chatgptAuthTokens mode)
  startChatGptOAuth(
    connectionSlug: string,
  ): Promise<{ success: boolean; error?: string }>;
  cancelChatGptOAuth(): Promise<{ success: boolean }>;
  getChatGptAuthStatus(
    connectionSlug: string,
  ): Promise<{
    authenticated: boolean;
    expiresAt?: number;
    hasRefreshToken?: boolean;
  }>;
  chatGptLogout(connectionSlug: string): Promise<{ success: boolean }>;

  // GitHub Copilot OAuth
  startCopilotOAuth(
    connectionSlug: string,
  ): Promise<{ success: boolean; error?: string }>;
  cancelCopilotOAuth(): Promise<{ success: boolean }>;
  getCopilotAuthStatus(
    connectionSlug: string,
  ): Promise<{ authenticated: boolean }>;
  copilotLogout(connectionSlug: string): Promise<{ success: boolean }>;
  onCopilotDeviceCode(
    callback: (data: { userCode: string; verificationUri: string }) => void,
  ): () => void;

  /** Unified LLM connection setup */
  setupLlmConnection(
    setup: LlmConnectionSetup,
  ): Promise<{ success: boolean; error?: string }>;
  /** Unified connection test — spawns a lightweight agent subprocess to validate credentials */
  testLlmConnectionSetup(
    params: TestLlmConnectionParams,
  ): Promise<TestLlmConnectionResult>;
  // Pi provider discovery (main process only — Pi SDK can't run in renderer)
  getPiApiKeyProviders(): Promise<
    Array<{ key: string; label: string; placeholder: string }>
  >;
  getPiProviderBaseUrl(provider: string): Promise<string | undefined>;
  getPiProviderModels(
    provider: string,
  ): Promise<{
    models: Array<{
      id: string;
      name: string;
      costInput: number;
      costOutput: number;
      contextWindow: number;
      reasoning: boolean;
    }>;
    totalCount: number;
  }>;

  // Session-specific model (overrides global)
  getSessionModel(
    sessionId: string,
    workspaceId: string,
  ): Promise<string | null>;
  setSessionModel(
    sessionId: string,
    workspaceId: string,
    model: string | null,
    connection?: string,
  ): Promise<void>;

  // Workspace Settings (per-workspace configuration)
  getWorkspaceSettings(workspaceId: string): Promise<WorkspaceSettings | null>;
  updateWorkspaceSetting<K extends keyof WorkspaceSettings>(
    workspaceId: string,
    key: K,
    value: WorkspaceSettings[K],
  ): Promise<void>;

  // Folder dialog
  openFolderDialog(): Promise<string | null>;
  /**
   * Pick a folder on **this** machine, bypassing the window's (possibly remote) transport.
   *
   * The saved-server list and its device permissions belong to this install, so the folder it
   * authorizes must be chosen here even when the window is showing another server.
   */
  openLocalFolderDialog(): Promise<string | null>;

  // User Preferences
  readPreferences(): Promise<{
    content: string;
    exists: boolean;
    path: string;
  }>;
  writePreferences(
    content: string,
  ): Promise<{ success: boolean; error?: string }>;

  // Session Drafts (persisted composer state — text + attachment refs)
  getDraft(
    sessionId: string,
  ): Promise<import("@craft-agent/shared/config").SessionDraft | null>;
  setDraft(
    sessionId: string,
    draft: import("@craft-agent/shared/config").SessionDraft,
  ): Promise<void>;
  deleteDraft(sessionId: string): Promise<void>;
  getAllDrafts(): Promise<
    Record<string, import("@craft-agent/shared/config").SessionDraft>
  >;

  // Session Info Panel
  getSessionFiles(sessionId: string): Promise<SessionFile[]>;
  getSessionNotes(sessionId: string): Promise<string>;
  setSessionNotes(sessionId: string, content: string): Promise<void>;
  watchSessionFiles(sessionId: string): Promise<void>;
  unwatchSessionFiles(): Promise<void>;
  onSessionFilesChanged(callback: (sessionId: string) => void): () => void;

  // Project files (workspace-level)
  watchProjectFiles(): Promise<void>;
  unwatchProjectFiles(): Promise<void>;
  onProjectFilesChanged(
    callback: (workspaceId: string, file: string | null) => void,
  ): () => void;

  /**
   * A link clicked where React cannot see it — a sandboxed preview frame navigates the top
   * window, so main catches it and hands the URL here. The renderer decides where it opens.
   */
  onBrowserOpenLink(callback: (url: string) => void): () => void;

  /**
   * A right click inside a frame the app's React tree cannot see (a sandboxed preview): main
   * reports the link or picture under the pointer so the renderer can open its own menu there.
   */
  onBrowserContextMenu(callback: (menu: BrowserContextMenuRequest) => void): () => void;

  /**
   * A right click on selected text, in a face with no menu of its own (the composer) or in a frame
   * the app's React tree cannot see (a sandboxed preview). The renderer answers with its copy menu.
   */
  onBrowserTextMenu(callback: (menu: BrowserTextMenuRequest) => void): () => void;

  // Sources
  getSources(workspaceId: string): Promise<LoadedSource[]>;
  createSource(
    workspaceId: string,
    config: Partial<FolderSourceConfig>,
  ): Promise<FolderSourceConfig>;
  deleteSource(workspaceId: string, sourceSlug: string): Promise<void>;
  startSourceOAuth(
    workspaceId: string,
    sourceSlug: string,
  ): Promise<{ success: boolean; error?: string }>;
  saveSourceCredentials(
    workspaceId: string,
    sourceSlug: string,
    credential: string,
  ): Promise<void>;
  getSourcePermissionsConfig(
    workspaceId: string,
    sourceSlug: string,
  ): Promise<import("@craft-agent/shared/agent").PermissionsConfigFile | null>;
  getWorkspacePermissionsConfig(
    workspaceId: string,
  ): Promise<import("@craft-agent/shared/agent").PermissionsConfigFile | null>;
  getDefaultPermissionsConfig(): Promise<{
    config: import("@craft-agent/shared/agent").PermissionsConfigFile | null;
    path: string;
  }>;
  getMcpTools(workspaceId: string, sourceSlug: string): Promise<McpToolsResult>;

  // OAuth (server-owned credentials, client-orchestrated flow)
  performOAuth(args: {
    sourceSlug: string;
    sessionId?: string;
    authRequestId?: string;
  }): Promise<{ success: boolean; error?: string; email?: string }>;
  oauthRevoke(sourceSlug: string): Promise<{ success: boolean }>;

  // Session content search (full-text search via ripgrep)
  searchSessionContent(
    workspaceId: string,
    query: string,
    searchId?: string,
  ): Promise<SessionSearchResult[]>;

  // Sources change listener (live updates when sources are added/removed)
  onSourcesChanged(
    callback: (workspaceId: string, sources: LoadedSource[]) => void,
  ): () => void;

  // Default permissions change listener (live updates when default.json changes)
  onDefaultPermissionsChanged(callback: () => void): () => void;

  // Skills
  getSkills(
    workspaceId: string,
    workingDirectory?: string,
  ): Promise<LoadedSkill[]>;
  getSkillFiles?(workspaceId: string, skillSlug: string): Promise<SkillFile[]>;
  deleteSkill(workspaceId: string, skillSlug: string): Promise<void>;
  openSkillInEditor(workspaceId: string, skillSlug: string): Promise<void>;
  openSkillInFinder(workspaceId: string, skillSlug: string): Promise<void>;

  // Skills change listener (live updates when skills are added/removed/modified)
  onSkillsChanged(
    callback: (workspaceId: string, skills: LoadedSkill[]) => void,
  ): () => void;

  // Statuses (workspace-scoped)
  listStatuses(
    workspaceId: string,
  ): Promise<import("@craft-agent/shared/statuses").StatusConfig[]>;
  reorderStatuses(workspaceId: string, orderedIds: string[]): Promise<void>;
  onStatusesChanged(callback: (workspaceId: string) => void): () => void;

  // Labels (workspace-scoped)
  listLabels(
    workspaceId: string,
  ): Promise<import("@craft-agent/shared/labels").LabelConfig[]>;
  createLabel(
    workspaceId: string,
    input: import("@craft-agent/shared/labels").CreateLabelInput,
  ): Promise<import("@craft-agent/shared/labels").LabelConfig>;
  deleteLabel(
    workspaceId: string,
    labelId: string,
  ): Promise<{ stripped: number }>;
  onLabelsChanged(callback: (workspaceId: string) => void): () => void;

  // LLM connections change listener
  onLlmConnectionsChanged(callback: () => void): () => void;

  // Views (workspace-scoped, stored in views.json)
  listViews(
    workspaceId: string,
  ): Promise<import("@craft-agent/shared/views").ViewConfig[]>;
  saveViews(
    workspaceId: string,
    views: import("@craft-agent/shared/views").ViewConfig[],
  ): Promise<void>;

  // Generic workspace image loading/saving
  readWorkspaceImage(
    workspaceId: string,
    relativePath: string,
  ): Promise<string>;
  writeWorkspaceImage(
    workspaceId: string,
    relativePath: string,
    base64: string,
    mimeType: string,
  ): Promise<void>;

  // Tool icon mappings
  getToolIconMappings(): Promise<ToolIconMapping[]>;

  // Theme (app-level default)
  getAppTheme(): Promise<import("@config/theme").ThemeOverrides | null>;
  loadPresetThemes(): Promise<import("@config/theme").PresetTheme[]>;
  loadPresetTheme(
    themeId: string,
  ): Promise<import("@config/theme").PresetTheme | null>;
  getColorTheme(): Promise<string>;
  setColorTheme(themeId: string): Promise<void>;
  getWorkspaceColorTheme(workspaceId: string): Promise<string | null>;
  setWorkspaceColorTheme(
    workspaceId: string,
    themeId: string | null,
  ): Promise<void>;
  getAllWorkspaceThemes(): Promise<Record<string, string | undefined>>;

  // Theme change listeners
  onAppThemeChange(
    callback: (theme: import("@config/theme").ThemeOverrides | null) => void,
  ): () => void;

  // Logo URL resolution
  getLogoUrl(serviceUrl: string, provider?: string): Promise<string | null>;

  // Notifications
  showNotification(
    title: string,
    body: string,
    workspaceId: string,
    sessionId: string,
  ): Promise<void>;
  getNotificationsEnabled(): Promise<boolean>;
  setNotificationsEnabled(enabled: boolean): Promise<void>;

  // Input settings
  getSendMessageKey(): Promise<"enter" | "cmd-enter">;
  setSendMessageKey(key: "enter" | "cmd-enter"): Promise<void>;
  getSpellCheck(): Promise<boolean>;
  setSpellCheck(enabled: boolean): Promise<void>;

  // Power settings
  getKeepAwakeWhileRunning(): Promise<boolean>;
  setKeepAwakeWhileRunning(enabled: boolean): Promise<void>;

  // Tools settings
  getBrowserToolEnabled(): Promise<boolean>;
  setBrowserToolEnabled(enabled: boolean): Promise<void>;
  getComputerUseEnabled(): Promise<boolean>;
  setComputerUseEnabled(enabled: boolean): Promise<void>;
  /** Whether a conversation may drive the phone on this machine (default: false). */
  getAndroidUseEnabled(): Promise<boolean>;
  setAndroidUseEnabled(enabled: boolean): Promise<void>;
  getWebSearchProvider(): Promise<WebSearchProviderPreference>;
  setWebSearchProvider(preference: WebSearchProviderPreference): Promise<void>;
  getWebSearchEnabled(): Promise<boolean>;
  setWebSearchEnabled(enabled: boolean): Promise<void>;
  getWebFetchEnabled(): Promise<boolean>;
  setWebFetchEnabled(enabled: boolean): Promise<void>;
  getWebFetchMode(): Promise<WebFetchMode>;
  setWebFetchMode(mode: WebFetchMode): Promise<void>;
  getDeepSeekSearchKeyStatus(): Promise<boolean>;
  setDeepSeekSearchKey(apiKey: string): Promise<void>;
  getDeepSeekFetchKeyStatus(): Promise<boolean>;
  setDeepSeekFetchKey(apiKey: string): Promise<void>;

  // Appearance settings
  getRichToolDescriptions(): Promise<boolean>;
  setRichToolDescriptions(enabled: boolean): Promise<void>;

  // Prompt caching & context
  getExtendedPromptCache(): Promise<boolean>;
  setExtendedPromptCache(enabled: boolean): Promise<void>;
  getEnable1MContext(): Promise<boolean>;
  setEnable1MContext(enabled: boolean): Promise<void>;

  // RTK token optimization
  getRtkEnabled(): Promise<boolean>;
  setRtkEnabled(enabled: boolean): Promise<void>;
  getRtkStatus(opts?: {
    forceRecheck?: boolean;
  }): Promise<{
    installed: boolean;
    path: string | null;
    version: string | null;
    outdated: boolean;
    minSafeVersion: string;
    foundPath: string | null;
    updateCommand: string;
  }>;
  getRtkGain(): Promise<{
    totalCommands: number;
    totalInput: number;
    totalOutput: number;
    totalSaved: number;
    avgSavingsPct: number;
    totalTimeMs: number;
    avgTimeMs: number;
  } | null>;

  // Decision model (Jev / TypeSafe System One) — opt-in decision layer
  getDecisionLayerSettings(): Promise<DecisionLayerSettings>;
  setDecisionLayerSettings(
    patch: DecisionLayerSettingsPatch,
  ): Promise<DecisionLayerSettings>;
  getDecisionLayerStatus(): Promise<DecisionLayerStatus>;
  setDecisionApiKey(
    provider: DecisionProviderId,
    apiKey: string,
  ): Promise<void>;
  deleteDecisionApiKey(provider: DecisionProviderId): Promise<boolean>;
  testDecisionConnection(options?: {
    settings?: DecisionLayerSettingsPatch;
    apiKey?: string;
  }): Promise<DecisionTestResult>;
  /** GET {baseUrl}/health of the configured local decision server (Laya / custom). Never rejects for network errors. */
  probeDecisionServer(options?: {
    baseUrl?: string;
  }): Promise<DecisionServerProbe>;
  /** Per-feature checks, failures and changes over the last 7 days (from decisions.jsonl). */
  getDecisionUsage(): Promise<
    Partial<Record<DecisionLayerFeature, DecisionToggleUsage>>
  >;

  // Network proxy settings
  getNetworkProxySettings(): Promise<NetworkProxySettings | undefined>;
  setNetworkProxySettings(settings: NetworkProxySettings): Promise<void>;

  refreshBadge(): Promise<void>;
  setDockIconWithBadge(dataUrl: string, count?: number): Promise<void>;
  onBadgeDraw(
    callback: (data: { count: number; iconDataUrl: string }) => void,
  ): () => void;
  onBadgeDrawWindows(callback: (data: { count: number }) => void): () => void;
  getWindowFocusState(): Promise<boolean>;
  onWindowFocusChange(callback: (isFocused: boolean) => void): () => void;
  /** Whether this window is maximized — the app draws the Windows caption buttons itself. */
  getWindowMaximizedState(): Promise<boolean>;
  onWindowMaximizedChange(callback: (isMaximized: boolean) => void): () => void;
  onNotificationNavigate(
    callback: (data: { workspaceId: string; sessionId: string }) => void,
  ): () => void;

  // Theme preferences sync across windows
  broadcastThemePreferences(preferences: {
    mode: string;
    colorTheme: string;
    font: string;
  }): Promise<void>;
  onThemePreferencesChange(
    callback: (preferences: {
      mode: string;
      colorTheme: string;
      font: string;
    }) => void,
  ): () => void;

  // Workspace theme sync across windows
  broadcastWorkspaceThemeChange(
    workspaceId: string,
    themeId: string | null,
  ): Promise<void>;
  onWorkspaceThemeChange(
    callback: (data: { workspaceId: string; themeId: string | null }) => void,
  ): () => void;

  // Git operations
  getGitBranch(dirPath: string): Promise<string | null>;

  // Git Bash (Windows)
  checkGitBash(): Promise<GitBashStatus>;
  browseForGitBash(): Promise<string | null>;
  setGitBashPath(path: string): Promise<{ success: boolean; error?: string }>;

  // Menu actions (from renderer to main)
  menuQuit(): Promise<void>;
  menuNewWindow(): Promise<void>;
  menuMinimize(): Promise<void>;
  menuMaximize(): Promise<void>;
  menuZoomIn(): Promise<void>;
  menuZoomOut(): Promise<void>;
  menuZoomReset(): Promise<void>;
  menuToggleDevTools(): Promise<void>;
  menuUndo(): Promise<void>;
  menuRedo(): Promise<void>;
  menuCut(): Promise<void>;
  menuCopy(): Promise<void>;
  menuPaste(): Promise<void>;
  menuSelectAll(): Promise<void>;

  /**
   * Browser profiles — the named Chromium sessions a browser window can be signed into.
   *
   * `default` is always present and cannot be removed: it owns the session every login lived in
   * before profiles existed.
   */
  browserProfiles: {
    list(): Promise<BrowserProfile[]>;
    create(name: string): Promise<BrowserProfile>;
    rename(id: string, name: string): Promise<void>;
    delete(id: string): Promise<void>;
    /**
     * Which profile a conversation works in — its own pick, and what it would inherit.
     * `sessionProfileId` is null when the conversation follows its project or workspace.
     */
    resolve(sessionId: string): Promise<{
      sessionProfileId: string | null;
      /** The conversation's own pick was deleted; unnamed browser commands will be refused. */
      sessionProfileInvalid: boolean;
      projectProfileId: string | null;
      workspaceDefaultProfileId: string | null;
      effectiveProfileId: string;
    }>;
    /** The registry or an inherited default changed; re-list and re-resolve. Returns cleanup. */
    onChanged(callback: () => void): () => void;
  };

  // Browser pane management
  browserPane: {
    create(input?: string | BrowserPaneCreateOptions): Promise<string>;
    destroy(id: string): Promise<void>;
    list(): Promise<BrowserInstanceInfo[]>;
    navigate(id: string, url: string): Promise<{ url: string; title: string }>;
    /**
     * Open a local file as a page, in a new tab of the workspace's browser window.
     *
     * A path, not a URL: main turns it into the file's own address (see the channel).
     * The app's browser window is the surface the agent can keep working on — `browser_tool`
     * drives tabs, not frames inside this app.
     */
    openFile(
      path: string,
      sessionId?: string | null,
      trusted?: boolean,
    ): Promise<BrowserOpenedPage>;
    /**
     * Open a link as a page, in a new tab of the workspace's browser window.
     *
     * Where a link the person clicked goes by default — see `openInAppBrowser` in their
     * preferences, which is what the caller reads before choosing this over `openUrl`. Its
     * sibling for a file is `openFile`.
     *
     * `sessionId` is the conversation the click came from, when there was one: it picks the
     * profile, so a conversation that overrides the workspace profile keeps the page in its
     * own window (the one its `browser_tool` commands work in). Omitted — a link clicked
     * outside any conversation — falls back to the workspace's default profile.
     */
    openUrl(url: string, sessionId?: string | null): Promise<BrowserOpenedPage>;
    goBack(id: string): Promise<void>;
    goForward(id: string): Promise<void>;
    reload(id: string): Promise<void>;
    stop(id: string): Promise<void>;
    focus(id: string): Promise<void>;
    /** Manage this window's tabs: switch, close, add (see `BrowserPaneTabAction`). */
    tabAction(input: BrowserPaneTabAction): Promise<void>;
    /**
     * Give one tab's page a viewport — the size a viewer draws it at.
     *
     * Optional `tabId` names a background tab; it is sized where it lives and the person's
     * window is left alone. The answer is the size the view actually ended up with, because
     * OS window floors can refuse part of the request (see `resizeViewport`).
     */
    resizeViewport(
      id: string,
      width: number,
      height: number,
      tabId?: string,
    ): Promise<{ width: number; height: number }>;
    /**
     * Watch one tab from outside its window — a viewer in webui, or another machine.
     *
     * Frames arrive on `onStreamFrame`, only to the client that asked (docs/requirements/browser-view-streaming.md).
     * One capture per tab, one stream per viewer: a second viewer joins the same capture rather
     * than starting another. A tab that is being recorded is refused — the recorder owns a
     * second CDP session, and the manager does not hand out a viewer on top of it.
     */
    streamStart(
      input: BrowserStreamStartRequest,
    ): Promise<BrowserStreamStartResult>;
    streamStop(streamId: string): Promise<void>;
    /**
     * Whether this viewer may send input to the tab it is watching.
     *
     * Input is refused until the viewer has control. A free tab is claimed as soon as the
     * stream exists, so this is a permission check rather than a step a person has to perform.
     * A tab an agent holds is refused while that hold lasts — unless the person has dismissed
     * their own half of the lock (`overlayDismissed`), which unlocks input without touching
     * the agent's claim. Control ends with the stream; there is no "give back" step.
     */
    streamControl(streamId: string, controlled: boolean): Promise<void>;
    /** Pointer/keyboard back to the tab being watched. Coordinates are the tab's CSS pixels. */
    streamInput(streamId: string, events: BrowserStreamInput[]): Promise<void>;
    /**
     * Where the caret is in the watched tab, in that tab's CSS pixels.
     *
     * A viewer's invisible input parks its IME candidate window at this point, which is the only
     * way to put it where the person is actually typing: the caret belongs to a field on the
     * server. `null` when nothing editable has focus (or the stream is gone).
     */
    streamCaret(streamId: string): Promise<BrowserCaretRect | null>;
    /** Frames for the stream this client started. Returns cleanup. */
    onStreamFrame(callback: (frame: BrowserStreamFrame) => void): () => void;
    /**
     * The stream ended without being asked — its tab or window is gone, or capture stopped.
     * A viewer that does nothing here stays on the last frame it received.
     */
    onStreamEnded(
      callback: (streamId: string, reason: string) => void,
    ): () => void;
    emptyStateLaunch(
      payload: BrowserEmptyStateLaunchPayload,
    ): Promise<BrowserEmptyStateLaunchResult>;
    onStateChanged(callback: (info: BrowserInstanceInfo) => void): () => void;
    onRemoved(callback: (id: string) => void): () => void;
    onInteracted(callback: (id: string) => void): () => void;
    /** Actions forwarded from a browser panel's own toolbar (pick / apply). */
    onToolbarAction(
      callback: (action: BrowserToolbarAction) => void,
    ): () => void;
  };

  /**
   * The phone attached to this machine, as a pane.
   *
   * A sibling of `browserPane`, not of the device link: the frames are produced on this machine
   * and travel to the one client that asked, because a phone screen is somebody's screen.
   */
  androidPane: {
    /** Device presence and who is driving it, for a pane open without a stream. */
    status(): Promise<AndroidPaneStatus>;
    /** The settings page's device check: adb, USB, authorization, and the helper's state. */
    diagnose(): Promise<AndroidDiagnostics>;
    /** Install the accessibility helper now, or leave a copy in the phone's Downloads. */
    setupHelper(serial: string): Promise<AndroidHelperSetupResult>;
    /** Open the phone's input-method settings, where a person can switch it by hand. */
    openImeSettings(serial: string): Promise<boolean>;
    /** Open the phone's page for this accessibility service, where its switch is. */
    openAccessibilitySettings(serial: string): Promise<boolean>;
    /**
     * Take the phone to the next step for text — the installer, or the accessibility switch —
     * chosen from its own state. Called from a button, never on failure.
     */
    openTextSetup(serial: string): Promise<AndroidTextSetupResult>;
    /** Watch the phone. A missing `serial` means the only attached device. */
    streamStart(
      input: AndroidStreamStartRequest,
    ): Promise<AndroidStreamStartResult>;
    streamStop(streamId: string): Promise<void>;
    /**
     * The person's record button: this client's own picture into the app's records folder.
     * The agent's `android_tool record-start` is a different door (a conversation's file).
     */
    recordStart(streamId: string): Promise<AndroidPaneRecordStart>;
    recordStop(streamId: string): Promise<AndroidPaneRecordStop | null>;
    /** Pointer/keyboard/text back to the phone. Coordinates are device pixels of the frame. */
    /**
     * Send input. A refusal comes back as a token rather than a thrown error: it is an answer
     * about the phone, and the pane is what says it in the person's language.
     */
    streamInput(streamId: string, events: AndroidStreamInput[]): Promise<AndroidInputResult>;
    /** Frames for the stream this client started. Returns cleanup. */
    onStreamFrame(callback: (frame: AndroidStreamFrame) => void): () => void;
    /** The stream ended without being asked — the device was unplugged, or capture died. */
    onStreamEnded(
      callback: (streamId: string, reason: string) => void,
    ): () => void;
    /** The phone's pointer changed hands: an agent took it, or it was released/promoted. */
    /** Follow what the pane shows about the phone: keyboard, helper, and screen state. */
    onStateChanged(callback: (event: AndroidPhoneStateChanged) => void): () => void;
    onControlChanged(
      callback: (event: AndroidControlChanged) => void,
    ): () => void;
    /** The attached phone list changed; re-read `status` before deciding what to show. */
    onDevicesChanged(
      callback: (event: AndroidDevicesChanged) => void,
    ): () => void;
  };

  /**
   * This machine's desktop, watched as a pane (the entry in the top bar beside the phone).
   *
   * Frames are JPEG of the primary display at 1× logical pixels and go only to the client that
   * asked; input events are in those same pixels. Same subscription rules as the phone pane.
   */
  desktopPane: {
    streamStart(): Promise<DesktopStreamStartResult>;
    streamStop(streamId: string): Promise<void>;
    streamInput(streamId: string, events: DesktopStreamInput[]): Promise<void>;
    /** Frames for the stream this client started. Returns cleanup. */
    onStreamFrame(callback: (frame: DesktopStreamFrame) => void): () => void;
    /** The stream ended without being asked — capture died, or the lease moved. */
    onStreamEnded(
      callback: (streamId: string, reason: string) => void,
    ): () => void;
    /** The stream is recovering from a driver crash (reconnecting), or back to live. */
    onStreamState(callback: (event: DesktopStreamStateEvent) => void): () => void;
  };

  // LLM Connections (provider configurations)
  listLlmConnections(): Promise<LlmConnection[]>;
  listLlmConnectionsWithStatus(): Promise<LlmConnectionWithStatus[]>;
  getLlmConnection(slug: string): Promise<LlmConnection | null>;
  getLlmConnectionApiKey(slug: string): Promise<string | null>;
  saveLlmConnection(
    connection: LlmConnection,
  ): Promise<{ success: boolean; error?: string }>;
  deleteLlmConnection(
    slug: string,
  ): Promise<{ success: boolean; error?: string }>;
  testLlmConnection(
    slug: string,
  ): Promise<{ success: boolean; error?: string }>;
  setDefaultLlmConnection(
    slug: string,
  ): Promise<{ success: boolean; error?: string }>;
  getDefaultThinkingLevel(): Promise<ThinkingLevel>;
  setDefaultThinkingLevel(
    level: ThinkingLevel,
  ): Promise<{ success: boolean; error?: string }>;
  setWorkspaceDefaultLlmConnection(
    workspaceId: string,
    slug: string | null,
  ): Promise<{ success: boolean; error?: string }>;

  // Projects (workspace-scoped)
  getProjects(workspaceId: string): Promise<unknown>;
  getProject(
    workspaceId: string,
    projectIdOrSlug: string,
  ): Promise<unknown | null>;
  /** Plans this project's conversations wrote, newest first. Files stay in their session folders. */
  getProjectPlans(
    workspaceId: string,
    projectSlug: string,
  ): Promise<import("@craft-agent/shared/sessions").SessionPlanFile[]>;
  /** Recursive file tree of a project's own folder (project files tab in the session info panel). */
  getProjectFiles(
    workspaceId: string,
    projectSlug: string,
  ): Promise<SessionFile[]>;
  createProject(
    workspaceId: string,
    input: import("@craft-agent/shared/projects/types").CreateProjectInput,
  ): Promise<import("@craft-agent/shared/projects/types").ProjectConfig>;
  updateProject(
    workspaceId: string,
    projectSlug: string,
    patch: Partial<
      Omit<
        import("@craft-agent/shared/projects/types").ProjectConfig,
        "id" | "slug" | "createdAt"
      >
    >,
  ): Promise<import("@craft-agent/shared/projects/types").ProjectConfig>;
  deleteProject(workspaceId: string, projectSlug: string): Promise<void>;
  listProjectAssets(workspaceId: string, projectSlug: string): Promise<unknown>;
  /** The project's asset library — every file on disk, annotated by its tags and note. */
  getProjectLibrary(
    workspaceId: string,
    projectSlug: string,
  ): Promise<import("@craft-agent/shared/projects").ProjectLibrarySnapshot>;
  /** Change one asset's tags or note. The file is not touched; the path is project-relative. */
  updateProjectAssetMeta(
    workspaceId: string,
    projectSlug: string,
    assetPath: string,
    patch: {
      tags?: string[];
      note?: string;
    },
  ): Promise<import("@craft-agent/shared/projects").ProjectLibrarySnapshot>;
  uploadProjectAsset(
    workspaceId: string,
    projectSlug: string,
    input: {
      filename: string;
      base64?: string;
      text?: string;
      sourcePath?: string;
      link?: boolean;
    },
  ): Promise<import("@craft-agent/shared/projects/types").ProjectAsset>;
  deleteProjectAsset(
    workspaceId: string,
    projectSlug: string,
    filename: string,
  ): Promise<void>;
  onProjectsChanged(
    callback: (workspaceId: string, projects: unknown) => void,
  ): () => void;

  // drawio (the app's own bundled editor, served at an origin of its own)
  /**
   * The origin the bundled editor is served at. Rejects when the bundle is not
   * installed, or when this host cannot serve an origin at all.
   */
  getDrawioOrigin(): Promise<string>;

  /**
   * The origin the vendored mind-map editor is served at. Rejects when the build is not
   * installed, or when this host cannot serve an origin at all.
   */
  getXmindOrigin(): Promise<string>;

  /**
   * The origin the vendored GenOffice editors are served at. Rejects when the build is not
   * installed, or when this host cannot serve an origin at all.
   */
  getOfficeOrigin(): Promise<string>;

  /** Print a document to PDF beside itself (or at an explicit path); answers the file written. */
  exportOfficePdf(path: string, outPath?: string): Promise<{ path: string }>;

  /** One PNG per page of a document, into a folder (default: craft-export beside it). */
  exportOfficePages(
    path: string,
    outDir?: string,
  ): Promise<{ files: string[] }>;

  /** What this work looked like before its last few changes, newest first. */
  getCreationVersions(
    workspaceId: string,
    path: string,
  ): Promise<Array<{ id: string; at: number; bytes: number }>>;
  /** Put one of those versions on disk — a copy, never an overwrite of the current file. */
  saveCreationVersion(
    workspaceId: string,
    path: string,
    id: string,
  ): Promise<{ canceled: boolean; path?: string; error?: string }>;

  /** The deck editor’s method table: the document lives in main, so its calls land there. */
  officeDeck(method: string, args: unknown[]): Promise<unknown>;

  /** The workbook editor’s method table: the document is parsed by a sidecar process. */
  officeWorkbook(method: string, args: unknown[]): Promise<unknown>;

  /** The pdf editor’s method table. */
  officePdf(method: string, args: unknown[]): Promise<unknown>;

  // Tweaks (standing edits, authored by the agent — the UI only reads and toggles)
  getTweaks(
    workspaceId: string,
  ): Promise<import("@craft-agent/shared/tweaks").TweakSummary[]>;
  getTweak(
    workspaceId: string,
    tweakSlug: string,
  ): Promise<import("@craft-agent/shared/tweaks").TweakDetails | null>;
  /** The switch, plus name/description/patterns. Returns the updated details. */
  updateTweak(
    workspaceId: string,
    tweakSlug: string,
    patch: import("@craft-agent/shared/tweaks").UpdateTweakPatch,
  ): Promise<import("@craft-agent/shared/tweaks").TweakDetails | null>;
  deleteTweak(workspaceId: string, tweakSlug: string): Promise<void>;
  /** Build the loadable extension into a folder the person picked. */
  exportTweaks(
    workspaceId: string,
    destParent: string,
    tweakSlug: string,
    overwrite?: boolean,
  ): Promise<import("@craft-agent/shared/tweaks").TweaksExportResult>;
  onTweaksChanged(
    callback: (
      workspaceId: string,
      tweaks: import("@craft-agent/shared/tweaks").TweakSummary[],
    ) => void,
  ): () => void;

  // Craft Bot — the cross-workspace assistant
  /**
   * The assistant's own conversation, created on first use.
   *
   * The newest session in its workspace, not a remembered id: deleting that conversation should
   * start a fresh one, not fail.
   */
  getBotSession(): Promise<import("@craft-agent/shared/protocol").BotSession>;
  /** Tasks it dispatched, across every workspace (derived from child sessions). */
  getBotTasks(
    botSessionId?: string,
  ): Promise<import("@craft-agent/shared/protocol").BotTask[]>;
  getBotTaskResult(
    sessionId: string,
    options?: { artifacts?: boolean },
  ): Promise<import("@craft-agent/shared/protocol").BotTaskResult>;
  cancelBotTask(
    sessionId: string,
    slug?: string,
    runId?: string,
  ): Promise<{ sessionId: string; cancelled: boolean }>;
  /**
   * Pushed when a delegated task changed state, so the panel can refresh on an event instead of on
   * a timer. The payload names the task; the answer is `getBotTasks` again.
   */
  onBotChanged(
    callback: (event: {
      sessionId: string;
      parentSessionId: string;
      type: string;
    }) => void,
  ): () => void;

  // Creations (the works an agent produced — derived from transcripts, never stored)
  /**
   * The workspace's works, newest first.
   *
   * There is no create/delete: a work is its file. Calling this again *is* the refresh — sessions
   * whose transcript grew are re-read; the rest come from the cache.
   */
  getCreations(
    workspaceId: string,
    query?: import("@craft-agent/shared/creations/types").CreationsQuery,
  ): Promise<import("@craft-agent/shared/creations/types").CreationsSnapshot>;
  /**
   * A poster for one work, as a data URL (null when the host has no renderer, or cannot draw it).
   *
   * Only the path is named: size, mtime and format are read on the host, because they are the
   * cache key — a client that could state them could keep a stale picture looking fresh.
   */
  getCreationThumbnail(
    workspaceId: string,
    path: string,
    refresh?: boolean,
  ): Promise<{ dataUrl: string } | null>;
  /**
   * Write a work out as another format. The person picks where; a cancelled dialog answers
   * `{ canceled: true }` and nothing is written.
   */
  exportCreation(
    workspaceId: string,
    path: string,
    target: "pdf" | "docx" | "md",
  ): Promise<{ canceled: boolean; path?: string; error?: string }>;
  /** Register (or drop) a document an editor is showing. Answers whether it is open now. */
  setDocumentOpen(path: string, open: boolean): Promise<boolean>;
  /** Say whether an editor showing this file holds unsaved changes. */
  setDocumentDirty(path: string, dirty: boolean): Promise<boolean>;
  /**
   * A hub (or this machine's server) asking the page to replace one span in the editor showing a
   * document. The page answers with `respondOfficeEdit`.
   */
  onOfficeEditRequest(
    handler: (
      id: number,
      payload: {
        path: string;
        edit: { from: number; to: number; expectedText: string; text: string };
      },
    ) => void,
  ): () => void;
  respondOfficeEdit(
    id: number,
    result: { ok: boolean; message?: string },
  ): void;
  /**
   * A host asking the page to save what an editor is holding, so the file the agent reads next is
   * the one on screen. The page answers with `respondDocumentFlush`.
   */
  onDocumentFlushRequest(
    handler: (id: number, path: string) => void,
  ): () => void;
  respondDocumentFlush(
    id: number,
    result: { ok: boolean; message?: string },
  ): void;
  /**
   * A document the office hosts just wrote — an agent's save, a conversion. Absolute path, so a
   * preview or an editor showing that file knows the copy it drew is older than the disk.
   */
  onOfficeFileWritten(callback: (path: string) => void): () => void;
  /** Pushed when a session transcript grew, carrying the fresh list. */
  onCreationsChanged(
    callback: (
      workspaceId: string,
      snapshot: import("@craft-agent/shared/creations/types").CreationsSnapshot,
    ) => void,
  ): () => void;

  /**
   * Fetch a hub-produced file and put it where the person asks.
   *
   * Electron: a native save dialog, then a streamed download from the window's hub. Web: the
   * browser's own download of the same URL.
   */
  saveProducedFile(download: {
    id: string;
    name: string;
    mime: string;
    size: number;
  }): Promise<{ canceled: true } | { canceled: false; path: string }>;

  /**
   * Copy a media file to a path the person picks.
   *
   * The bytes come from the same served answer the player uses, so a remote window's file is
   * fetched from its hub and a local one is read from disk; the workspace whitelist still applies.
   */
  saveMediaCopy(
    path: string,
  ): Promise<{ canceled: true } | { canceled: false; path: string }>;

  // Automations
  getAutomations(workspaceId: string): Promise<unknown>;

  // Automation testing (manual trigger)
  testAutomation(payload: TestAutomationPayload): Promise<TestAutomationResult>;

  // Automation state management
  setAutomationEnabled(
    workspaceId: string,
    eventName: string,
    matcherIndex: number,
    enabled: boolean,
  ): Promise<void>;
  duplicateAutomation(
    workspaceId: string,
    eventName: string,
    matcherIndex: number,
  ): Promise<void>;
  deleteAutomation(
    workspaceId: string,
    eventName: string,
    matcherIndex: number,
  ): Promise<void>;
  getAutomationHistory(
    workspaceId: string,
    automationId: string,
    limit?: number,
  ): Promise<
    Array<{
      id: string;
      ts: number;
      ok: boolean;
      sessionId?: string;
      prompt?: string;
      error?: string;
      skipped?: string;
      webhook?: {
        method: string;
        url: string;
        statusCode: number;
        durationMs: number;
        attempts?: number;
        error?: string;
        responseBody?: string;
      };
    }>
  >;
  getAutomationLastExecuted(
    workspaceId: string,
  ): Promise<Record<string, number>>;
  replayAutomation(
    workspaceId: string,
    automationId: string,
    eventName: string,
  ): Promise<{
    results: Array<{
      type: string;
      url: string;
      statusCode: number;
      success: boolean;
      error?: string;
      duration: number;
    }>;
  }>;

  // Automations change listener
  onAutomationsChanged(callback: (workspaceId: string) => void): () => void;

  // Language
  changeLanguage(lang: string): Promise<void>;

  // Resources (cross-workspace export/import)
  exportResources(
    workspaceId: string,
    options: ExportResourcesOptions,
  ): Promise<ExportResult>;
  importResources(
    workspaceId: string,
    bundle: ResourceBundle,
    mode: ResourceImportMode,
  ): Promise<ResourceImportResult>;

  // Messaging gateway — workspaceId is taken from the client handshake (ctx.workspaceId)
  getMessagingConfig(): Promise<{
    enabled: boolean;
    platforms: Record<
      string,
      | {
          enabled: boolean;
          accessMode?: MessagingPlatformAccessMode;
          owners?: MessagingPlatformOwnerInfo[];
        }
      | undefined
    >;
    runtime: Record<string, MessagingPlatformRuntimeInfo | undefined>;
  } | null>;
  updateMessagingConfig(config: Record<string, unknown>): Promise<void>;
  testTelegramToken(
    token: string,
  ): Promise<{
    success: boolean;
    botName?: string;
    botUsername?: string;
    error?: string;
  }>;
  saveTelegramToken(token: string): Promise<void>;
  testLarkCredentials(creds: {
    appId: string;
    appSecret: string;
    domain: "lark" | "feishu";
  }): Promise<{ success: boolean; botName?: string; error?: string }>;
  saveLarkCredentials(creds: {
    appId: string;
    appSecret: string;
    domain: "lark" | "feishu";
  }): Promise<void>;
  // WeCom (企业微信) intelligent bot
  testWeComCredentials(creds: {
    botId: string;
    secret: string;
    displayName?: string;
  }): Promise<{ success: boolean; botId?: string; error?: string }>;
  saveWeComCredentials(creds: {
    botId: string;
    secret: string;
    displayName?: string;
  }): Promise<void>;
  disconnectMessagingPlatform(platform: string): Promise<void>;
  forgetMessagingPlatform(platform: string): Promise<void>;
  getMessagingBindings(): Promise<
    Array<{
      id: string;
      workspaceId: string;
      sessionId: string;
      platform: string;
      channelId: string;
      threadId?: number;
      channelName?: string;
      enabled: boolean;
      createdAt: number;
      accessMode?: MessagingBindingAccessMode;
      allowedSenderIds?: string[];
    }>
  >;
  generateMessagingPairingCode(
    sessionId: string,
    platform: string,
  ): Promise<{ code: string; expiresAt: number; botUsername?: string }>;
  /** Telegram supergroup pairing — returns a code typed in the supergroup to capture its chatId. */
  generateMessagingSupergroupCode(
    platform: string,
  ): Promise<{ code: string; expiresAt: number; botUsername?: string }>;
  /** Read the workspace's currently paired Telegram supergroup, if any. */
  getMessagingSupergroup(): Promise<{
    chatId: string;
    title: string;
    capturedAt: number;
  } | null>;
  /** Forget the paired Telegram supergroup (existing topic bindings stay on disk but stop matching). */
  unbindMessagingSupergroup(): Promise<{ success: boolean }>;
  unbindMessagingSession(sessionId: string, platform?: string): Promise<void>;
  unbindMessagingBinding(bindingId: string): Promise<{ success: boolean }>;
  onMessagingBindingChanged(
    callback: (workspaceId: string) => void,
  ): () => void;
  onMessagingPlatformStatus(
    callback: (
      workspaceId: string,
      platform: string,
      status: MessagingPlatformRuntimeInfo,
    ) => void,
  ): () => void;
  // WhatsApp (subprocess-based Baileys adapter)
  startWhatsAppConnect(): Promise<{ success: boolean }>;
  submitWhatsAppPhone(phoneNumber: string): Promise<{ success: boolean }>;
  onWhatsAppEvent(
    callback: (payload: {
      workspaceId: string;
      event: WhatsAppUiEvent;
    }) => void,
  ): () => void;
  // WeChat (iLink) QR binding
  startWechatQrLogin(): Promise<{
    sessionId: string;
    qrPayload: string;
    expiresAt: number;
  }>;
  getWechatQrStatus(sessionId: string): Promise<{
    status: "wait" | "scaned" | "expired" | "confirmed" | "error";
    error?: string;
    qrPayload?: string;
    connected?: boolean;
  }>;
  cancelWechatQrLogin(sessionId: string): Promise<{ success: boolean }>;
  // Messaging access control (Phase 3)
  getMessagingPlatformOwners(
    platform: string,
  ): Promise<MessagingPlatformOwnerInfo[]>;
  setMessagingPlatformOwners(
    platform: string,
    owners: MessagingPlatformOwnerInfo[],
  ): Promise<MessagingPlatformOwnerInfo[]>;
  getMessagingPlatformAccessMode(
    platform: string,
  ): Promise<MessagingPlatformAccessMode>;
  setMessagingPlatformAccessMode(
    platform: string,
    mode: MessagingPlatformAccessMode,
  ): Promise<{ success: boolean }>;
  getMessagingPendingSenders(
    platform?: string,
  ): Promise<MessagingPendingSenderInfo[]>;
  dismissMessagingPendingSender(
    platform: string,
    userId: string,
    opts?: { reason?: MessagingPendingRejectReason; bindingId?: string },
  ): Promise<{ success: boolean }>;
  allowMessagingPendingSender(
    platform: string,
    userId: string,
    entryKey?: { reason?: MessagingPendingRejectReason; bindingId?: string },
  ): Promise<{ owners: MessagingPlatformOwnerInfo[]; bindingId?: string }>;
  setMessagingBindingAccess(
    bindingId: string,
    access: { mode: MessagingBindingAccessMode; allowedSenderIds?: string[] },
  ): Promise<{ success: boolean }>;
  onMessagingPendingChanged(
    callback: (workspaceId: string) => void,
  ): () => void;
}

export interface MessagingPlatformRuntimeInfo {
  platform: string;
  configured: boolean;
  connected: boolean;
  state:
    | "disconnected"
    | "connecting"
    | "connected"
    | "reconnect_required"
    | "error";
  identity?: string;
  lastError?: string;
  updatedAt: number;
}

/**
 * Workspace-level access policy for a messaging platform.
 * Mirrors the canonical type in `@craft-agent/messaging-gateway`.
 */
export type MessagingPlatformAccessMode = "open" | "owner-only";

/** Per-binding access policy. */
export type MessagingBindingAccessMode = "inherit" | "allow-list" | "open";

export interface MessagingPlatformOwnerInfo {
  userId: string;
  displayName?: string;
  username?: string;
  addedAt: number;
}

export type MessagingPendingRejectReason =
  "not-owner" | "not-on-binding-allowlist";

export interface MessagingPendingSenderInfo {
  platform: string;
  userId: string;
  displayName?: string;
  username?: string;
  lastAttemptAt: number;
  attemptCount: number;
  reason?: MessagingPendingRejectReason;
  bindingId?: string;
  sessionId?: string;
  channelId?: string;
  threadId?: number;
}

/** Event payloads broadcast from the WhatsApp subprocess to the UI. */
export type WhatsAppUiEvent =
  | { type: "qr"; qr: string }
  | { type: "pairing_code"; code: string }
  | { type: "connected"; jid?: string; name?: string }
  | { type: "disconnected"; loggedOut: boolean; reason?: string }
  | { type: "unavailable"; reason: string; message: string }
  | { type: "error"; message: string };

// =============================================================================
// Navigation types (renderer-only)
// =============================================================================

/**
 * Right sidebar panel types
 */
export type RightSidebarPanel =
  { type: "files"; path?: string } | { type: "history" } | { type: "none" };

/**
 * Session filter options
 */
export type SessionFilter =
  | { kind: "allSessions" }
  | { kind: "flagged" }
  | { kind: "state"; stateId: string }
  | { kind: "label"; labelId: string }
  | { kind: "view"; viewId: string }
  | { kind: "archived" };

/**
 * Settings subpage options - re-exported from settings-registry (single source of truth)
 */
export type { SettingsSubpage } from "./settings-registry";
import {
  isValidSettingsSubpage,
  type SettingsSubpage,
} from "./settings-registry";

/**
 * Sessions navigation state
 */
export interface SessionsNavigationState {
  navigator: "sessions";
  filter: SessionFilter;
  details: { type: "session"; sessionId: string } | null;
  rightSidebar?: RightSidebarPanel;
  /**
   * Presentation mode for the sessions navigator. `'board'` renders the Kanban
   * board (all sessions, grouped into To Do / In Progress / Done columns) in the
   * content area instead of the list + chat. Absent/`'list'` is the default.
   */
  viewMode?: "list" | "board";
}

/**
 * Source type filter for sources navigation
 */
export interface SourceFilter {
  kind: "type";
  sourceType: "api" | "mcp" | "local" | "web" | "email";
}

/**
 * Automation type filter for automations navigation
 */
export interface AutomationFilter {
  kind: "type";
  automationType: "scheduled" | "event" | "agentic";
}

/**
 * Sources navigation state
 */
export interface SourcesNavigationState {
  navigator: "sources";
  filter?: SourceFilter;
  details: { type: "source"; sourceSlug: string } | null;
  rightSidebar?: RightSidebarPanel;
}

/**
 * Settings navigation state
 *
 * `subpage: null` means the bare `settings` route — navigator-only view in compact
 * mode. On desktop, the content panel falls back to the App design so it isn't empty.
 * Sources/Skills/Automations use `details: null` for the same purpose.
 */
export interface SettingsNavigationState {
  navigator: "settings";
  subpage: SettingsSubpage | null;
  rightSidebar?: RightSidebarPanel;
}

/**
 * Skills navigation state
 */
export interface SkillsNavigationState {
  navigator: "skills";
  details: { type: "skill"; skillSlug: string } | null;
  rightSidebar?: RightSidebarPanel;
}

/**
 * Automations navigation state
 */
export interface AutomationsNavigationState {
  navigator: "automations";
  filter?: AutomationFilter;
  details: { type: "automation"; automationId: string } | null;
  rightSidebar?: RightSidebarPanel;
}

/**
 * Projects navigation state
 */
export interface ProjectsNavigationState {
  navigator: "projects";
  details: { type: "project"; projectSlug: string } | null;
  rightSidebar?: RightSidebarPanel;
}

/**
 * Tweaks navigation state
 *
 * Bare `tweaks` (details: null) shows the library list — it never
 * auto-selects one, and the middle navigator collapses while a tweaks route is active.
 */
export interface TweaksNavigationState {
  navigator: "tweaks";
  details: { type: "tweak"; tweakSlug: string } | null;
  rightSidebar?: RightSidebarPanel;
}

/**
 * The 时间线 (cuts) view — workspace-level timeline bundles.
 *
 * Like Creations, one screen: the selected cut is view state rather than a route, because a file
 * name is not a URL segment. Every conversation can be on it; nothing here is project-scoped.
 */
export interface TimelinesNavigationState {
  navigator: "timelines";
  details: null;
  rightSidebar?: RightSidebarPanel;
}

/**
 * Creations — the library of works an agent produced.
 *
 * It has no detail view of its own: a work *is* a file, and opening one goes to that file's own
 * overlay (or the bundled editor for its format). The middle navigator collapses while this is
 * active.
 */
export interface CreationsNavigationState {
  navigator: "creations";
  details: null;
  rightSidebar?: RightSidebarPanel;
}

/**
 * Craft Bot — the assistant's conversation and the tasks it dispatched.
 *
 * A navigator, not a workspace: the window keeps the workspace it was showing, and a dispatched
 * task opens in the workspace it runs in. Nothing here routes into a session, so `details` is null.
 */
export interface BotNavigationState {
  navigator: "bot";
  details: null;
  rightSidebar?: RightSidebarPanel;
}

/**
 * Unified navigation state
 */
export type NavigationState =
  | SessionsNavigationState
  | SourcesNavigationState
  | SettingsNavigationState
  | SkillsNavigationState
  | AutomationsNavigationState
  | ProjectsNavigationState
  | TweaksNavigationState
  | TimelinesNavigationState
  | CreationsNavigationState
  | BotNavigationState;

export const isSessionsNavigation = (
  state: NavigationState,
): state is SessionsNavigationState => state.navigator === "sessions";

export const isSourcesNavigation = (
  state: NavigationState,
): state is SourcesNavigationState => state.navigator === "sources";

export const isSettingsNavigation = (
  state: NavigationState,
): state is SettingsNavigationState => state.navigator === "settings";

export const isSkillsNavigation = (
  state: NavigationState,
): state is SkillsNavigationState => state.navigator === "skills";

export const isAutomationsNavigation = (
  state: NavigationState,
): state is AutomationsNavigationState => state.navigator === "automations";

export const isProjectsNavigation = (
  state: NavigationState,
): state is ProjectsNavigationState => state.navigator === "projects";

export const isTweaksNavigation = (
  state: NavigationState,
): state is TweaksNavigationState => state.navigator === "tweaks";

export const isTimelinesNavigation = (
  state: NavigationState,
): state is TimelinesNavigationState => state.navigator === "timelines";

export const isCreationsNavigation = (
  state: NavigationState,
): state is CreationsNavigationState => state.navigator === "creations";

export const isBotNavigation = (
  state: NavigationState,
): state is BotNavigationState => state.navigator === "bot";

export const DEFAULT_NAVIGATION_STATE: NavigationState = {
  navigator: "sessions",
  filter: { kind: "allSessions" },
  details: null,
};

export const getNavigationStateKey = (state: NavigationState): string => {
  if (state.navigator === "sources") {
    if (state.details) {
      return `sources/source/${state.details.sourceSlug}`;
    }
    return "sources";
  }
  if (state.navigator === "skills") {
    if (state.details?.type === "skill") {
      return `skills/skill/${state.details.skillSlug}`;
    }
    return "skills";
  }
  if (state.navigator === "automations") {
    if (state.details?.type === "automation") {
      return `automations/automation/${state.details.automationId}`;
    }
    return "automations";
  }
  if (state.navigator === "projects") {
    if (state.details?.type === "project") {
      return `projects/project/${state.details.projectSlug}`;
    }
    return "projects";
  }
  if (state.navigator === "tweaks") {
    if (state.details?.type === "tweak") {
      return `tweaks/tweak/${state.details.tweakSlug}`;
    }
    return "tweaks";
  }
  if (state.navigator === "timelines") {
    return "timelines";
  }
  if (state.navigator === "creations") {
    return "creations";
  }
  if (state.navigator === "bot") {
    return "bot";
  }
  if (state.navigator === "settings") {
    if (state.subpage === null) return "settings";
    return `settings:${state.subpage}`;
  }
  // Chats
  const f = state.filter;
  let base: string;
  if (f.kind === "state") base = `state:${f.stateId}`;
  else if (f.kind === "label") base = `label:${f.labelId}`;
  else if (f.kind === "view") base = `view:${f.viewId}`;
  else base = f.kind;
  if (state.details) {
    return `${base}/chat/${state.details.sessionId}`;
  }
  return base;
};

export const parseNavigationStateKey = (
  key: string,
): NavigationState | null => {
  // Handle sources
  if (key === "sources") return { navigator: "sources", details: null };
  if (key.startsWith("sources/source/")) {
    const sourceSlug = key.slice(15);
    if (sourceSlug) {
      return { navigator: "sources", details: { type: "source", sourceSlug } };
    }
    return { navigator: "sources", details: null };
  }

  // Handle skills
  if (key === "skills") return { navigator: "skills", details: null };
  if (key.startsWith("skills/skill/")) {
    const skillSlug = key.slice(13);
    if (skillSlug) {
      return { navigator: "skills", details: { type: "skill", skillSlug } };
    }
    return { navigator: "skills", details: null };
  }

  // Handle automations
  if (key === "automations") return { navigator: "automations", details: null };
  if (key.startsWith("automations/automation/")) {
    const automationId = key.slice(23);
    if (automationId) {
      return {
        navigator: "automations",
        details: { type: "automation", automationId },
      };
    }
    return { navigator: "automations", details: null };
  }

  // Handle projects
  if (key === "projects") return { navigator: "projects", details: null };
  if (key.startsWith("projects/project/")) {
    const projectSlug = key.slice(17);
    if (projectSlug) {
      return {
        navigator: "projects",
        details: { type: "project", projectSlug },
      };
    }
    return { navigator: "projects", details: null };
  }

  // Handle tweaks
  if (key === "tweaks") return { navigator: "tweaks", details: null };
  if (key.startsWith("tweaks/tweak/")) {
    const tweakSlug = key.slice(13);
    if (tweakSlug) {
      return { navigator: "tweaks", details: { type: "tweak", tweakSlug } };
    }
    return { navigator: "tweaks", details: null };
  }

  // Handle the 时间线 view (one screen, selected cut is view state)
  if (key === "timelines") return { navigator: "timelines", details: null };

  // Handle creations (one screen, so the key is the whole state)
  if (key === "creations") return { navigator: "creations", details: null };

  // Handle Craft Bot (one screen too)
  if (key === "bot") return { navigator: "bot", details: null };

  // Handle settings
  if (key === "settings") return { navigator: "settings", subpage: null };
  if (key.startsWith("settings:")) {
    const subpage = key.slice(9);
    if (isValidSettingsSubpage(subpage)) {
      return { navigator: "settings", subpage };
    }
  }

  // Handle sessions
  const parseSessionsKey = (
    filterKey: string,
    sessionId?: string,
  ): NavigationState | null => {
    let filter: SessionFilter;
    if (filterKey === "allSessions") filter = { kind: "allSessions" };
    else if (filterKey === "flagged") filter = { kind: "flagged" };
    else if (filterKey === "archived") filter = { kind: "archived" };
    else if (filterKey.startsWith("state:")) {
      const stateId = filterKey.slice(6);
      if (!stateId) return null;
      filter = { kind: "state", stateId };
    } else if (filterKey.startsWith("label:")) {
      const labelId = filterKey.slice(6);
      if (!labelId) return null;
      filter = { kind: "label", labelId };
    } else if (filterKey.startsWith("view:")) {
      const viewId = filterKey.slice(5);
      if (!viewId) return null;
      filter = { kind: "view", viewId };
    } else {
      return null;
    }
    return {
      navigator: "sessions",
      filter,
      details: sessionId ? { type: "session", sessionId } : null,
    };
  };

  // Check for session details
  if (key.includes("/session/")) {
    const [filterPart, , sessionId] = key.split("/");
    return parseSessionsKey(filterPart, sessionId);
  }

  // Simple filter key
  return parseSessionsKey(key);
};

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}