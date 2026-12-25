/**
 * Channel map — maps ElectronAPI method names to IPC channels.
 *
 * Derived from preload/index.ts. This is the single source of truth for
 * the method→channel mapping used by buildClientApi().
 */

import { RPC_CHANNELS } from "../shared/types";
import type { ChannelMap } from "./build-api";

function invoke(channel: string, transform?: (result: any) => any) {
  return { type: "invoke" as const, channel, ...(transform && { transform }) };
}

function listener(channel: string) {
  return { type: "listener" as const, channel };
}

export const CHANNEL_MAP = {
  // Session management
  getSessions: invoke(RPC_CHANNELS.sessions.GET),
  getUnreadSummary: invoke(RPC_CHANNELS.sessions.GET_UNREAD_SUMMARY),
  markAllSessionsRead: invoke(RPC_CHANNELS.sessions.MARK_ALL_READ),
  getSessionMessages: invoke(RPC_CHANNELS.sessions.GET_MESSAGES),
  searchSessionMessages: invoke(RPC_CHANNELS.sessions.SEARCH_MESSAGES),
  getSessionQuestions: invoke(RPC_CHANNELS.sessions.GET_QUESTIONS),
  createSession: invoke(RPC_CHANNELS.sessions.CREATE),
  deleteSession: invoke(RPC_CHANNELS.sessions.DELETE),
  sendMessage: invoke(RPC_CHANNELS.sessions.SEND_MESSAGE),
  newConversation: invoke(RPC_CHANNELS.sessions.NEW_CONVERSATION),
  listConversations: invoke(RPC_CHANNELS.sessions.LIST_CONVERSATIONS),
  switchConversation: invoke(RPC_CHANNELS.sessions.SWITCH_CONVERSATION),
  cancelProcessing: invoke(RPC_CHANNELS.sessions.CANCEL),
  cancelQueuedMessage: invoke(RPC_CHANNELS.sessions.CANCEL_QUEUED_MESSAGE),
  sendQueuedMessageNow: invoke(RPC_CHANNELS.sessions.SEND_QUEUED_MESSAGE_NOW),
  killShell: invoke(RPC_CHANNELS.sessions.KILL_SHELL),
  getTaskOutput: invoke(RPC_CHANNELS.tasks.GET_OUTPUT),

  // Tasks (Conductor)
  validateTask: invoke(RPC_CHANNELS.tasks.VALIDATE),
  createTask: invoke(RPC_CHANNELS.tasks.CREATE),
  generateTask: invoke(RPC_CHANNELS.tasks.GENERATE),
  runTask: invoke(RPC_CHANNELS.tasks.RUN),
  pauseTask: invoke(RPC_CHANNELS.tasks.PAUSE),
  resumeTask: invoke(RPC_CHANNELS.tasks.RESUME),
  stopTask: invoke(RPC_CHANNELS.tasks.STOP),
  getTask: invoke(RPC_CHANNELS.tasks.GET),
  listTasks: invoke(RPC_CHANNELS.tasks.LIST),
  getTaskResults: invoke(RPC_CHANNELS.tasks.GET_RESULTS),
  resolveTaskApproval: invoke(RPC_CHANNELS.tasks.RESOLVE_APPROVAL),
  onTaskGenerated: listener(RPC_CHANNELS.tasks.GENERATED),
  respondToPermission: invoke(RPC_CHANNELS.sessions.RESPOND_TO_PERMISSION),
  respondToCredential: invoke(RPC_CHANNELS.sessions.RESPOND_TO_CREDENTIAL),
  sessionCommand: invoke(RPC_CHANNELS.sessions.COMMAND),
  exportSession: invoke(RPC_CHANNELS.sessions.EXPORT),
  importSession: invoke(RPC_CHANNELS.sessions.IMPORT),
  exportRemoteSessionTransfer: invoke(
    RPC_CHANNELS.sessions.EXPORT_REMOTE_TRANSFER,
  ),
  importRemoteSessionTransfer: invoke(
    RPC_CHANNELS.sessions.IMPORT_REMOTE_TRANSFER,
  ),
  getPendingPlanExecution: invoke(
    RPC_CHANNELS.sessions.GET_PENDING_PLAN_EXECUTION,
  ),
  getSessionPermissionModeState: invoke(
    RPC_CHANNELS.sessions.GET_PERMISSION_MODE_STATE,
  ),

  // Event listeners
  onSessionEvent: listener(RPC_CHANNELS.sessions.EVENT),
  onUnreadSummaryChanged: listener(
    RPC_CHANNELS.sessions.UNREAD_SUMMARY_CHANGED,
  ),

  // Transport reliability
  onReconnected: listener("__transport:reconnected"),

  // Workspace management
  getWorkspaces: invoke(RPC_CHANNELS.workspaces.GET),
  /** This machine's list regardless of where the window is (LOCAL_ONLY, through the router). */
  getLocalWorkspaces: invoke(RPC_CHANNELS.workspaces.GET),
  createWorkspace: invoke(RPC_CHANNELS.workspaces.CREATE),
  checkWorkspaceSlug: invoke(RPC_CHANNELS.workspaces.CHECK_SLUG),

  // Server-level workspace operations (REMOTE_ELIGIBLE)
  getServerWorkspaces: invoke(RPC_CHANNELS.server.GET_WORKSPACES),
  createServerWorkspace: invoke(RPC_CHANNELS.server.CREATE_WORKSPACE),
  removeWorkspace: invoke(RPC_CHANNELS.server.REMOVE_WORKSPACE),

  // Window management
  getWindowWorkspace: invoke(RPC_CHANNELS.window.GET_WORKSPACE),
  getWindowMode: invoke(RPC_CHANNELS.window.GET_MODE),
  openWorkspace: invoke(RPC_CHANNELS.window.OPEN_WORKSPACE),
  openSessionInNewWindow: invoke(
    RPC_CHANNELS.window.OPEN_SESSION_IN_NEW_WINDOW,
  ),
  openFileWindow: invoke(RPC_CHANNELS.window.OPEN_FILE_WINDOW),
  switchWorkspace: invoke(RPC_CHANNELS.window.SWITCH_WORKSPACE),
  closeWindow: invoke(RPC_CHANNELS.window.CLOSE),
  confirmCloseWindow: invoke(RPC_CHANNELS.window.CONFIRM_CLOSE),
  cancelCloseWindow: invoke(RPC_CHANNELS.window.CANCEL_CLOSE),
  onCloseRequested: listener(RPC_CHANNELS.window.CLOSE_REQUESTED),
  setTrafficLightsVisible: invoke(RPC_CHANNELS.window.SET_TRAFFIC_LIGHTS),

  // File operations
  asrConfig: invoke(RPC_CHANNELS.asr.CONFIG),
  asrConfigSave: invoke(RPC_CHANNELS.asr.CONFIG_SAVE),
  asrModels: invoke(RPC_CHANNELS.asr.MODELS),
  asrDownload: invoke(RPC_CHANNELS.asr.DOWNLOAD),
  asrDownloadStatus: invoke(RPC_CHANNELS.asr.DOWNLOAD_STATUS),
  asrDownloadCancel: invoke(RPC_CHANNELS.asr.DOWNLOAD_CANCEL),
  asrTranscribe: invoke(RPC_CHANNELS.asr.TRANSCRIBE),
  omniConfig: invoke(RPC_CHANNELS.omni.CONFIG),
  omniConfigSave: invoke(RPC_CHANNELS.omni.CONFIG_SAVE),
  ttsConfig: invoke(RPC_CHANNELS.tts.CONFIG),
  ttsConfigSave: invoke(RPC_CHANNELS.tts.CONFIG_SAVE),
  ttsSynthesize: invoke(RPC_CHANNELS.tts.SYNTHESIZE),
  audioConfig: invoke(RPC_CHANNELS.audio.CONFIG),
  audioConfigSave: invoke(RPC_CHANNELS.audio.CONFIG_SAVE),
  imgOcr: invoke(RPC_CHANNELS.img.OCR),
  traceUsage: invoke(RPC_CHANNELS.trace.USAGE),
  tracePrune: invoke(RPC_CHANNELS.trace.PRUNE),
  traceList: invoke(RPC_CHANNELS.trace.LIST),
  traceEntry: invoke(RPC_CHANNELS.trace.ENTRY),
  traceSearch: invoke(RPC_CHANNELS.trace.SEARCH),
  readFile: invoke(RPC_CHANNELS.file.READ),
  readFileDataUrl: invoke(RPC_CHANNELS.file.READ_DATA_URL),
  readFilePreviewDataUrl: invoke(RPC_CHANNELS.file.READ_PREVIEW_DATA_URL),
  readFileBinary: invoke(RPC_CHANNELS.file.READ_BINARY),
  checkFilePath: invoke(RPC_CHANNELS.file.CHECK_PATH),
  getHtmlOrigin: invoke(RPC_CHANNELS.file.GET_HTML_ORIGIN),
  writeFile: invoke(RPC_CHANNELS.file.WRITE),
  writeFileBinary: invoke(RPC_CHANNELS.file.WRITE_BINARY),
  deleteEdit: invoke(RPC_CHANNELS.file.DELETE_EDIT),
  openFileDialog: invoke(RPC_CHANNELS.file.OPEN_DIALOG),
  saveFileDialog: invoke(RPC_CHANNELS.file.SAVE_DIALOG),
  readFileAttachment: invoke(RPC_CHANNELS.file.READ_ATTACHMENT),
  readUserAttachment: invoke(RPC_CHANNELS.file.READ_USER_ATTACHMENT),
  storeAttachment: invoke(RPC_CHANNELS.file.STORE_ATTACHMENT),
  generateThumbnail: invoke(RPC_CHANNELS.file.GENERATE_THUMBNAIL),

  // Theme
  getSystemTheme: invoke(RPC_CHANNELS.theme.GET_SYSTEM_PREFERENCE),
  onSystemThemeChange: listener(RPC_CHANNELS.theme.SYSTEM_CHANGED),

  // System
  getVersions: invoke(RPC_CHANNELS.system.VERSIONS),
  getHomeDir: invoke(RPC_CHANNELS.system.HOME_DIR),
  isDebugMode: invoke(RPC_CHANNELS.system.IS_DEBUG_MODE),

  // Auto-update
  checkForUpdates: invoke(RPC_CHANNELS.update.CHECK),
  getUpdateInfo: invoke(RPC_CHANNELS.update.GET_INFO),
  installUpdate: invoke(RPC_CHANNELS.update.INSTALL),
  dismissUpdate: invoke(RPC_CHANNELS.update.DISMISS),
  getDismissedUpdateVersion: invoke(RPC_CHANNELS.update.GET_DISMISSED),
  onUpdateAvailable: listener(RPC_CHANNELS.update.AVAILABLE),
  onUpdateDownloadProgress: listener(RPC_CHANNELS.update.DOWNLOAD_PROGRESS),

  // Release notes
  getReleaseNotes: invoke(RPC_CHANNELS.releaseNotes.GET),
  getLatestReleaseVersion: invoke(RPC_CHANNELS.releaseNotes.GET_LATEST_VERSION),

  // Shell operations
  openUrl: invoke(RPC_CHANNELS.shell.OPEN_URL),
  openFile: invoke(RPC_CHANNELS.shell.OPEN_FILE),
  openFileInSystemBrowser: invoke(RPC_CHANNELS.shell.OPEN_FILE_IN_SYSTEM_BROWSER),
  showInFolder: invoke(RPC_CHANNELS.shell.SHOW_IN_FOLDER),
  copyFileToClipboard: invoke(RPC_CHANNELS.shell.COPY_FILE),
  copyImageToClipboard: invoke(RPC_CHANNELS.shell.COPY_IMAGE),
  copyImageUrlToClipboard: invoke(RPC_CHANNELS.shell.COPY_IMAGE_URL),

  // Menu event listeners
  onMenuNewChat: listener(RPC_CHANNELS.menu.NEW_CHAT),
  onMenuOpenSettings: listener(RPC_CHANNELS.menu.OPEN_SETTINGS),
  onMenuKeyboardShortcuts: listener(RPC_CHANNELS.menu.KEYBOARD_SHORTCUTS),
  onMenuToggleFocusMode: listener(RPC_CHANNELS.menu.TOGGLE_FOCUS_MODE),
  onMenuToggleSidebar: listener(RPC_CHANNELS.menu.TOGGLE_SIDEBAR),

  // Deep link
  onDeepLinkNavigate: listener(RPC_CHANNELS.deeplink.NAVIGATE),

  // Auth
  showLogoutConfirmation: invoke(RPC_CHANNELS.auth.SHOW_LOGOUT_CONFIRMATION),
  showDeleteSessionConfirmation: invoke(
    RPC_CHANNELS.auth.SHOW_DELETE_SESSION_CONFIRMATION,
  ),
  logout: invoke(RPC_CHANNELS.auth.LOGOUT),
  getCredentialHealth: invoke(RPC_CHANNELS.credentials.HEALTH_CHECK),

  // Onboarding
  getAuthState: invoke(RPC_CHANNELS.onboarding.GET_AUTH_STATE),
  getSetupNeeds: invoke(
    RPC_CHANNELS.onboarding.GET_AUTH_STATE,
    (r) => r.setupNeeds,
  ),
  startWorkspaceMcpOAuth: invoke(RPC_CHANNELS.onboarding.START_MCP_OAUTH),
  startClaudeOAuth: invoke(RPC_CHANNELS.onboarding.START_CLAUDE_OAUTH),
  exchangeClaudeCode: invoke(RPC_CHANNELS.onboarding.EXCHANGE_CLAUDE_CODE),
  hasClaudeOAuthState: invoke(RPC_CHANNELS.onboarding.HAS_CLAUDE_OAUTH_STATE),
  clearClaudeOAuthState: invoke(
    RPC_CHANNELS.onboarding.CLEAR_CLAUDE_OAUTH_STATE,
  ),
  deferSetup: invoke(RPC_CHANNELS.onboarding.DEFER_SETUP),

  // ChatGPT OAuth
  startChatGptOAuth: invoke(RPC_CHANNELS.chatgpt.START_OAUTH),
  cancelChatGptOAuth: invoke(RPC_CHANNELS.chatgpt.CANCEL_OAUTH),
  getChatGptAuthStatus: invoke(RPC_CHANNELS.chatgpt.GET_AUTH_STATUS),
  chatGptLogout: invoke(RPC_CHANNELS.chatgpt.LOGOUT),

  // GitHub Copilot OAuth
  startCopilotOAuth: invoke(RPC_CHANNELS.copilot.START_OAUTH),
  cancelCopilotOAuth: invoke(RPC_CHANNELS.copilot.CANCEL_OAUTH),
  getCopilotAuthStatus: invoke(RPC_CHANNELS.copilot.GET_AUTH_STATUS),
  copilotLogout: invoke(RPC_CHANNELS.copilot.LOGOUT),
  onCopilotDeviceCode: listener(RPC_CHANNELS.copilot.DEVICE_CODE),

  // Server info (REMOTE_ELIGIBLE)
  getServerHomeDir: invoke(RPC_CHANNELS.server.HOME_DIR),
  getConnectedDevices: invoke(RPC_CHANNELS.server.GET_DEVICES),
  setDeviceAlias: invoke(RPC_CHANNELS.server.SET_DEVICE_ALIAS),
  forgetDevice: invoke(RPC_CHANNELS.server.FORGET_DEVICE),
  listDeviceTokens: invoke(RPC_CHANNELS.server.LIST_DEVICE_TOKENS),
  createDeviceToken: invoke(RPC_CHANNELS.server.CREATE_DEVICE_TOKEN),
  removeDeviceToken: invoke(RPC_CHANNELS.server.REMOVE_DEVICE_TOKEN),
  setDeviceTokenScope: invoke(RPC_CHANNELS.server.SET_DEVICE_TOKEN_SCOPE),
  restartServer: invoke(RPC_CHANNELS.server.RESTART),

  // Server mode configuration
  getServerConfig: invoke(RPC_CHANNELS.settings.GET_SERVER_CONFIG),
  setServerConfig: invoke(RPC_CHANNELS.settings.SET_SERVER_CONFIG),
  getServerStatus: invoke(RPC_CHANNELS.settings.GET_SERVER_STATUS),

  // Settings - API Setup
  setupLlmConnection: invoke(RPC_CHANNELS.settings.SETUP_LLM_CONNECTION),
  testLlmConnectionSetup: invoke(
    RPC_CHANNELS.settings.TEST_LLM_CONNECTION_SETUP,
  ),
  getDefaultThinkingLevel: invoke(
    RPC_CHANNELS.settings.GET_DEFAULT_THINKING_LEVEL,
  ),
  setDefaultThinkingLevel: invoke(
    RPC_CHANNELS.settings.SET_DEFAULT_THINKING_LEVEL,
  ),
  getNetworkProxySettings: invoke(RPC_CHANNELS.settings.GET_NETWORK_PROXY),
  setNetworkProxySettings: invoke(RPC_CHANNELS.settings.SET_NETWORK_PROXY),

  // Pi provider discovery
  getPiApiKeyProviders: invoke(RPC_CHANNELS.pi.GET_API_KEY_PROVIDERS),
  getPiProviderBaseUrl: invoke(RPC_CHANNELS.pi.GET_PROVIDER_BASE_URL),
  getPiProviderModels: invoke(RPC_CHANNELS.pi.GET_PROVIDER_MODELS),

  // Session-specific model
  getSessionModel: invoke(RPC_CHANNELS.sessions.GET_MODEL),
  setSessionModel: invoke(RPC_CHANNELS.sessions.SET_MODEL),

  // Workspace Settings
  getWorkspaceSettings: invoke(RPC_CHANNELS.workspace.SETTINGS_GET),
  updateWorkspaceSetting: invoke(RPC_CHANNELS.workspace.SETTINGS_UPDATE),

  // Folder dialog
  openFolderDialog: invoke(RPC_CHANNELS.dialog.OPEN_FOLDER),

  // Filesystem search
  searchFiles: invoke(RPC_CHANNELS.fs.SEARCH),

  // Server filesystem browsing (remote mode)
  listServerDirectory: invoke(RPC_CHANNELS.fs.LIST_DIRECTORY),

  // Does a path still exist as a directory on the server? (composer guard for a
  // conversation whose picked working directory was removed)
  checkServerDirectory: invoke(RPC_CHANNELS.fs.CHECK_DIRECTORY),

  // Debug logging
  debugLog: invoke(RPC_CHANNELS.debug.LOG),

  // User Preferences
  readPreferences: invoke(RPC_CHANNELS.preferences.READ),
  writePreferences: invoke(RPC_CHANNELS.preferences.WRITE),

  // Session Drafts
  getDraft: invoke(RPC_CHANNELS.drafts.GET),
  setDraft: invoke(RPC_CHANNELS.drafts.SET),
  deleteDraft: invoke(RPC_CHANNELS.drafts.DELETE),
  getAllDrafts: invoke(RPC_CHANNELS.drafts.GET_ALL),

  // Session Info Panel
  getSessionFiles: invoke(RPC_CHANNELS.sessions.GET_FILES),
  getSessionNotes: invoke(RPC_CHANNELS.sessions.GET_NOTES),
  setSessionNotes: invoke(RPC_CHANNELS.sessions.SET_NOTES),
  watchSessionFiles: invoke(RPC_CHANNELS.sessions.WATCH_FILES),
  unwatchSessionFiles: invoke(RPC_CHANNELS.sessions.UNWATCH_FILES),
  onSessionFilesChanged: listener(RPC_CHANNELS.sessions.FILES_CHANGED),

  // Project files (workspace-level)
  watchProjectFiles: invoke(RPC_CHANNELS.projects.WATCH_FILES),
  unwatchProjectFiles: invoke(RPC_CHANNELS.projects.UNWATCH_FILES),
  onProjectFilesChanged: listener(RPC_CHANNELS.projects.FILES_CHANGED),

  // A file the office hosts wrote (an agent save). Absolute path, unlike the project watcher's
  // relative one, so a preview can tell whether it is the file it drew.
  onOfficeFileWritten: listener(RPC_CHANNELS.office.FILE_WRITTEN),

  // Sources
  getSources: invoke(RPC_CHANNELS.sources.GET),
  createSource: invoke(RPC_CHANNELS.sources.CREATE),
  deleteSource: invoke(RPC_CHANNELS.sources.DELETE),
  startSourceOAuth: invoke(RPC_CHANNELS.sources.START_OAUTH),
  saveSourceCredentials: invoke(RPC_CHANNELS.sources.SAVE_CREDENTIALS),
  getSourcePermissionsConfig: invoke(RPC_CHANNELS.sources.GET_PERMISSIONS),
  getWorkspacePermissionsConfig: invoke(RPC_CHANNELS.workspace.GET_PERMISSIONS),
  getDefaultPermissionsConfig: invoke(RPC_CHANNELS.permissions.GET_DEFAULTS),
  onDefaultPermissionsChanged: listener(
    RPC_CHANNELS.permissions.DEFAULTS_CHANGED,
  ),
  getMcpTools: invoke(RPC_CHANNELS.sources.GET_MCP_TOOLS),

  // Session content search
  searchSessionContent: invoke(RPC_CHANNELS.sessions.SEARCH_CONTENT),

  // OAuth (server-owned credentials)
  oauthRevoke: invoke(RPC_CHANNELS.oauth.REVOKE),

  // Sources change listener
  onSourcesChanged: listener(RPC_CHANNELS.sources.CHANGED),

  // Skills
  getSkills: invoke(RPC_CHANNELS.skills.GET),
  getSkillFiles: invoke(RPC_CHANNELS.skills.GET_FILES),
  deleteSkill: invoke(RPC_CHANNELS.skills.DELETE),
  openSkillInEditor: invoke(RPC_CHANNELS.skills.OPEN_EDITOR),
  openSkillInFinder: invoke(RPC_CHANNELS.skills.OPEN_FINDER),
  onSkillsChanged: listener(RPC_CHANNELS.skills.CHANGED),

  // Statuses
  listStatuses: invoke(RPC_CHANNELS.statuses.LIST),
  reorderStatuses: invoke(RPC_CHANNELS.statuses.REORDER),
  onStatusesChanged: listener(RPC_CHANNELS.statuses.CHANGED),

  // Labels
  listLabels: invoke(RPC_CHANNELS.labels.LIST),
  createLabel: invoke(RPC_CHANNELS.labels.CREATE),
  deleteLabel: invoke(RPC_CHANNELS.labels.DELETE),
  onLabelsChanged: listener(RPC_CHANNELS.labels.CHANGED),

  // LLM connections change listener
  onLlmConnectionsChanged: listener(RPC_CHANNELS.llmConnections.CHANGED),

  // Views
  listViews: invoke(RPC_CHANNELS.views.LIST),
  saveViews: invoke(RPC_CHANNELS.views.SAVE),

  // Tool icon mappings
  getToolIconMappings: invoke(RPC_CHANNELS.toolIcons.GET_MAPPINGS),

  // Workspace images
  readWorkspaceImage: invoke(RPC_CHANNELS.workspace.READ_IMAGE),
  writeWorkspaceImage: invoke(RPC_CHANNELS.workspace.WRITE_IMAGE),

  // Theme
  getAppTheme: invoke(RPC_CHANNELS.theme.GET_APP),
  loadPresetThemes: invoke(RPC_CHANNELS.theme.GET_PRESETS),
  loadPresetTheme: invoke(RPC_CHANNELS.theme.LOAD_PRESET),
  getColorTheme: invoke(RPC_CHANNELS.theme.GET_COLOR_THEME),
  setColorTheme: invoke(RPC_CHANNELS.theme.SET_COLOR_THEME),
  getWorkspaceColorTheme: invoke(RPC_CHANNELS.theme.GET_WORKSPACE_COLOR_THEME),
  setWorkspaceColorTheme: invoke(RPC_CHANNELS.theme.SET_WORKSPACE_COLOR_THEME),
  getAllWorkspaceThemes: invoke(RPC_CHANNELS.theme.GET_ALL_WORKSPACE_THEMES),
  getLogoUrl: invoke(RPC_CHANNELS.logo.GET_URL),
  onAppThemeChange: listener(RPC_CHANNELS.theme.APP_CHANGED),
  broadcastThemePreferences: invoke(RPC_CHANNELS.theme.BROADCAST_PREFERENCES),
  onThemePreferencesChange: listener(RPC_CHANNELS.theme.PREFERENCES_CHANGED),
  broadcastWorkspaceThemeChange: invoke(
    RPC_CHANNELS.theme.BROADCAST_WORKSPACE_THEME,
  ),
  onWorkspaceThemeChange: listener(RPC_CHANNELS.theme.WORKSPACE_THEME_CHANGED),

  // Notifications
  showNotification: invoke(RPC_CHANNELS.notification.SHOW),
  getNotificationsEnabled: invoke(RPC_CHANNELS.notification.GET_ENABLED),
  setNotificationsEnabled: invoke(RPC_CHANNELS.notification.SET_ENABLED),

  // Input settings
  getSendMessageKey: invoke(RPC_CHANNELS.input.GET_SEND_MESSAGE_KEY),
  setSendMessageKey: invoke(RPC_CHANNELS.input.SET_SEND_MESSAGE_KEY),
  getSpellCheck: invoke(RPC_CHANNELS.input.GET_SPELL_CHECK),
  setSpellCheck: invoke(RPC_CHANNELS.input.SET_SPELL_CHECK),

  // Power settings
  getKeepAwakeWhileRunning: invoke(RPC_CHANNELS.power.GET_KEEP_AWAKE),
  setKeepAwakeWhileRunning: invoke(RPC_CHANNELS.power.SET_KEEP_AWAKE),

  // Appearance settings
  getRichToolDescriptions: invoke(
    RPC_CHANNELS.appearance.GET_RICH_TOOL_DESCRIPTIONS,
  ),
  setRichToolDescriptions: invoke(
    RPC_CHANNELS.appearance.SET_RICH_TOOL_DESCRIPTIONS,
  ),

  // Tools settings
  getBrowserToolEnabled: invoke(RPC_CHANNELS.tools.GET_BROWSER_TOOL_ENABLED),
  setBrowserToolEnabled: invoke(RPC_CHANNELS.tools.SET_BROWSER_TOOL_ENABLED),
  getComputerUseEnabled: invoke(RPC_CHANNELS.tools.GET_COMPUTER_USE_ENABLED),
  setComputerUseEnabled: invoke(RPC_CHANNELS.tools.SET_COMPUTER_USE_ENABLED),
  getAndroidUseEnabled: invoke(RPC_CHANNELS.tools.GET_ANDROID_USE_ENABLED),
  setAndroidUseEnabled: invoke(RPC_CHANNELS.tools.SET_ANDROID_USE_ENABLED),
  getWebSearchProvider: invoke(RPC_CHANNELS.tools.GET_WEB_SEARCH_PROVIDER),
  setWebSearchProvider: invoke(RPC_CHANNELS.tools.SET_WEB_SEARCH_PROVIDER),
  getWebSearchEnabled: invoke(RPC_CHANNELS.tools.GET_WEB_SEARCH_ENABLED),
  setWebSearchEnabled: invoke(RPC_CHANNELS.tools.SET_WEB_SEARCH_ENABLED),
  getWebFetchEnabled: invoke(RPC_CHANNELS.tools.GET_WEB_FETCH_ENABLED),
  setWebFetchEnabled: invoke(RPC_CHANNELS.tools.SET_WEB_FETCH_ENABLED),
  getWebFetchMode: invoke(RPC_CHANNELS.tools.GET_WEB_FETCH_MODE),
  setWebFetchMode: invoke(RPC_CHANNELS.tools.SET_WEB_FETCH_MODE),
  getDeepSeekSearchKeyStatus: invoke(
    RPC_CHANNELS.tools.GET_DEEPSEEK_SEARCH_KEY_STATUS,
  ),
  setDeepSeekSearchKey: invoke(RPC_CHANNELS.tools.SET_DEEPSEEK_SEARCH_KEY),
  getDeepSeekFetchKeyStatus: invoke(
    RPC_CHANNELS.tools.GET_DEEPSEEK_FETCH_KEY_STATUS,
  ),
  setDeepSeekFetchKey: invoke(RPC_CHANNELS.tools.SET_DEEPSEEK_FETCH_KEY),

  // Prompt caching & context
  getExtendedPromptCache: invoke(
    RPC_CHANNELS.caching.GET_EXTENDED_PROMPT_CACHE,
  ),
  setExtendedPromptCache: invoke(
    RPC_CHANNELS.caching.SET_EXTENDED_PROMPT_CACHE,
  ),
  getEnable1MContext: invoke(RPC_CHANNELS.caching.GET_ENABLE_1M_CONTEXT),
  setEnable1MContext: invoke(RPC_CHANNELS.caching.SET_ENABLE_1M_CONTEXT),

  // RTK token optimization
  getRtkEnabled: invoke(RPC_CHANNELS.rtk.GET_ENABLED),
  setRtkEnabled: invoke(RPC_CHANNELS.rtk.SET_ENABLED),
  getRtkStatus: invoke(RPC_CHANNELS.rtk.GET_STATUS),
  getRtkGain: invoke(RPC_CHANNELS.rtk.GET_GAIN),

  // Decision model (Jev)
  getDecisionLayerSettings: invoke(RPC_CHANNELS.decisions.GET_SETTINGS),
  setDecisionLayerSettings: invoke(RPC_CHANNELS.decisions.SET_SETTINGS),
  getDecisionLayerStatus: invoke(RPC_CHANNELS.decisions.GET_STATUS),
  setDecisionApiKey: invoke(RPC_CHANNELS.decisions.SET_API_KEY),
  deleteDecisionApiKey: invoke(RPC_CHANNELS.decisions.DELETE_API_KEY),
  testDecisionConnection: invoke(RPC_CHANNELS.decisions.TEST),
  probeDecisionServer: invoke(RPC_CHANNELS.decisions.PROBE_SERVER),
  getDecisionUsage: invoke(RPC_CHANNELS.decisions.GET_USAGE),

  // Badge
  refreshBadge: invoke(RPC_CHANNELS.badge.REFRESH),
  setDockIconWithBadge: invoke(RPC_CHANNELS.badge.SET_ICON),
  onBadgeDraw: listener(RPC_CHANNELS.badge.DRAW),
  onBadgeDrawWindows: listener(RPC_CHANNELS.badge.DRAW_WINDOWS),

  // Window focus
  getWindowFocusState: invoke(RPC_CHANNELS.window.GET_FOCUS_STATE),
  onWindowFocusChange: listener(RPC_CHANNELS.window.FOCUS_STATE),
  getWindowMaximizedState: invoke(RPC_CHANNELS.window.GET_MAXIMIZED_STATE),
  onWindowMaximizedChange: listener(RPC_CHANNELS.window.MAXIMIZED_STATE),
  onNotificationNavigate: listener(RPC_CHANNELS.notification.NAVIGATE),

  // Git
  getGitBranch: invoke(RPC_CHANNELS.git.GET_BRANCH),
  checkGitBash: invoke(RPC_CHANNELS.gitbash.CHECK),
  browseForGitBash: invoke(RPC_CHANNELS.gitbash.BROWSE),
  setGitBashPath: invoke(RPC_CHANNELS.gitbash.SET_PATH),

  // Menu actions
  menuQuit: invoke(RPC_CHANNELS.menu.QUIT),
  menuNewWindow: invoke(RPC_CHANNELS.menu.NEW_WINDOW),
  menuMinimize: invoke(RPC_CHANNELS.menu.MINIMIZE),
  menuMaximize: invoke(RPC_CHANNELS.menu.MAXIMIZE),
  menuZoomIn: invoke(RPC_CHANNELS.menu.ZOOM_IN),
  menuZoomOut: invoke(RPC_CHANNELS.menu.ZOOM_OUT),
  menuZoomReset: invoke(RPC_CHANNELS.menu.ZOOM_RESET),
  menuToggleDevTools: invoke(RPC_CHANNELS.menu.TOGGLE_DEV_TOOLS),
  menuUndo: invoke(RPC_CHANNELS.menu.UNDO),
  menuRedo: invoke(RPC_CHANNELS.menu.REDO),
  menuCut: invoke(RPC_CHANNELS.menu.CUT),
  menuCopy: invoke(RPC_CHANNELS.menu.COPY),
  menuPaste: invoke(RPC_CHANNELS.menu.PASTE),
  menuSelectAll: invoke(RPC_CHANNELS.menu.SELECT_ALL),

  // Browser profiles — the named cookie jars a window can be signed into
  "browserProfiles.list": invoke(RPC_CHANNELS.browserProfiles.LIST),
  "browserProfiles.create": invoke(RPC_CHANNELS.browserProfiles.CREATE),
  "browserProfiles.rename": invoke(RPC_CHANNELS.browserProfiles.RENAME),
  "browserProfiles.delete": invoke(RPC_CHANNELS.browserProfiles.DELETE),
  "browserProfiles.resolve": invoke(RPC_CHANNELS.browserProfiles.RESOLVE),

  // Browser pane management
  "browserPane.create": invoke(RPC_CHANNELS.browserPane.CREATE),
  "browserPane.destroy": invoke(RPC_CHANNELS.browserPane.DESTROY),
  "browserPane.list": invoke(RPC_CHANNELS.browserPane.LIST),
  "browserPane.navigate": invoke(RPC_CHANNELS.browserPane.NAVIGATE),
  "browserPane.openFile": invoke(RPC_CHANNELS.browserPane.OPEN_FILE),
  "browserPane.openUrl": invoke(RPC_CHANNELS.browserPane.OPEN_URL),
  "browserPane.goBack": invoke(RPC_CHANNELS.browserPane.GO_BACK),
  "browserPane.goForward": invoke(RPC_CHANNELS.browserPane.GO_FORWARD),
  "browserPane.reload": invoke(RPC_CHANNELS.browserPane.RELOAD),
  "browserPane.stop": invoke(RPC_CHANNELS.browserPane.STOP),
  "browserPane.focus": invoke(RPC_CHANNELS.browserPane.FOCUS),
  "browserPane.tabAction": invoke(RPC_CHANNELS.browserPane.TAB_ACTION),
  "browserPane.resizeViewport": invoke(
    RPC_CHANNELS.browserPane.RESIZE_VIEWPORT,
  ),
  "browserPane.streamStart": invoke(RPC_CHANNELS.browserPane.STREAM_START),
  "browserPane.streamStop": invoke(RPC_CHANNELS.browserPane.STREAM_STOP),
  "browserPane.streamControl": invoke(RPC_CHANNELS.browserPane.STREAM_CONTROL),
  "browserPane.streamInput": invoke(RPC_CHANNELS.browserPane.STREAM_INPUT),
  "browserPane.streamCaret": invoke(RPC_CHANNELS.browserPane.STREAM_CARET),
  "browserPane.onStreamFrame": listener(RPC_CHANNELS.browserPane.STREAM_FRAME),
  "browserPane.onStreamEnded": listener(RPC_CHANNELS.browserPane.STREAM_ENDED),
  // Android pane: the phone on this machine, watched as a pane (same rules as a browser stream).
  "androidPane.status": invoke(RPC_CHANNELS.androidPane.STATUS),
  "androidPane.diagnose": invoke(RPC_CHANNELS.androidPane.DIAGNOSE),
  "androidPane.setupHelper": invoke(RPC_CHANNELS.androidPane.SETUP_HELPER),
  "androidPane.openImeSettings": invoke(RPC_CHANNELS.androidPane.OPEN_IME_SETTINGS),
  "androidPane.openAccessibilitySettings": invoke(
    RPC_CHANNELS.androidPane.OPEN_ACCESSIBILITY_SETTINGS,
  ),
  "androidPane.openTextSetup": invoke(RPC_CHANNELS.androidPane.OPEN_TEXT_SETUP),
  "androidPane.streamStart": invoke(RPC_CHANNELS.androidPane.STREAM_START),
  "androidPane.streamStop": invoke(RPC_CHANNELS.androidPane.STREAM_STOP),
  "androidPane.recordStart": invoke(RPC_CHANNELS.androidPane.RECORD_START),
  "androidPane.recordStop": invoke(RPC_CHANNELS.androidPane.RECORD_STOP),
  "androidPane.streamInput": invoke(RPC_CHANNELS.androidPane.STREAM_INPUT),
  "androidPane.onStreamFrame": listener(RPC_CHANNELS.androidPane.STREAM_FRAME),
  "androidPane.onStreamEnded": listener(RPC_CHANNELS.androidPane.STREAM_ENDED),
  "androidPane.onControlChanged": listener(
    RPC_CHANNELS.androidPane.CONTROL_CHANGED,
  ),
  "androidPane.onDevicesChanged": listener(
    RPC_CHANNELS.androidPane.DEVICES_CHANGED,
  ),
  "androidPane.onStateChanged": listener(RPC_CHANNELS.androidPane.STATE_CHANGED),
  // Desktop pane: this machine's desktop, watched as a pane (same rules as the phone stream).
  "desktopPane.streamStart": invoke(RPC_CHANNELS.desktopPane.STREAM_START),
  "desktopPane.streamStop": invoke(RPC_CHANNELS.desktopPane.STREAM_STOP),
  "desktopPane.streamInput": invoke(RPC_CHANNELS.desktopPane.STREAM_INPUT),
  "desktopPane.onStreamFrame": listener(RPC_CHANNELS.desktopPane.STREAM_FRAME),
  "desktopPane.onStreamEnded": listener(RPC_CHANNELS.desktopPane.STREAM_ENDED),
  "desktopPane.onStreamState": listener(RPC_CHANNELS.desktopPane.STREAM_STATE),
  "browserPane.emptyStateLaunch": invoke(RPC_CHANNELS.browserPane.LAUNCH),
  "browserPane.onStateChanged": listener(
    RPC_CHANNELS.browserPane.STATE_CHANGED,
  ),
  "browserPane.onRemoved": listener(RPC_CHANNELS.browserPane.REMOVED),
  "browserPane.onInteracted": listener(RPC_CHANNELS.browserPane.INTERACTED),
  "browserProfiles.onChanged": listener(RPC_CHANNELS.browserProfiles.CHANGED),
  "browserPane.onToolbarAction": listener(
    RPC_CHANNELS.browserPane.TOOLBAR_ACTION,
  ),

  // LLM Connections
  listLlmConnections: invoke(RPC_CHANNELS.llmConnections.LIST),
  listLlmConnectionsWithStatus: invoke(
    RPC_CHANNELS.llmConnections.LIST_WITH_STATUS,
  ),
  getLlmConnection: invoke(RPC_CHANNELS.llmConnections.GET),
  getLlmConnectionApiKey: invoke(RPC_CHANNELS.llmConnections.GET_API_KEY),
  saveLlmConnection: invoke(RPC_CHANNELS.llmConnections.SAVE),
  deleteLlmConnection: invoke(RPC_CHANNELS.llmConnections.DELETE),
  testLlmConnection: invoke(RPC_CHANNELS.llmConnections.TEST),
  setDefaultLlmConnection: invoke(RPC_CHANNELS.llmConnections.SET_DEFAULT),
  setWorkspaceDefaultLlmConnection: invoke(
    RPC_CHANNELS.llmConnections.SET_WORKSPACE_DEFAULT,
  ),

  // Projects
  getProjects: invoke(RPC_CHANNELS.projects.GET),
  getProject: invoke(RPC_CHANNELS.projects.GET_ONE),
  getProjectPlans: invoke(RPC_CHANNELS.projects.PLANS),
  getProjectFiles: invoke(RPC_CHANNELS.projects.FILES),
  createProject: invoke(RPC_CHANNELS.projects.CREATE),
  updateProject: invoke(RPC_CHANNELS.projects.UPDATE),
  deleteProject: invoke(RPC_CHANNELS.projects.DELETE),
  listProjectAssets: invoke(RPC_CHANNELS.projects.LIST_ASSETS),
  uploadProjectAsset: invoke(RPC_CHANNELS.projects.UPLOAD_ASSET),
  deleteProjectAsset: invoke(RPC_CHANNELS.projects.DELETE_ASSET),
  getProjectLibrary: invoke(RPC_CHANNELS.projects.LIBRARY),
  updateProjectAssetMeta: invoke(RPC_CHANNELS.projects.UPDATE_ASSET_META),
  onProjectsChanged: listener(RPC_CHANNELS.projects.CHANGED),

  // Cuts — media picked outside the workspace, recorded for the media host
  allowTimelineMedia: invoke(RPC_CHANNELS.timelines.ALLOW_MEDIA),
  duplicateTimeline: invoke(RPC_CHANNELS.timelines.DUPLICATE),
  getTimelinePoster: invoke(RPC_CHANNELS.timelines.POSTER),
  getTimelinePlayerUrl: invoke(RPC_CHANNELS.timelines.PLAYER_URL),
  importTimelineCover: invoke(RPC_CHANNELS.timelines.IMPORT_COVER),
  timelineCoverFromFrame: invoke(RPC_CHANNELS.timelines.COVER_FROM_FRAME),
  removeTimelineCover: invoke(RPC_CHANNELS.timelines.REMOVE_COVER),
  ensureTimelineCover: invoke(RPC_CHANNELS.timelines.ENSURE_COVER),
  exportTimelineCover: invoke(RPC_CHANNELS.timelines.EXPORT_COVER),
  listEditExportJobs: invoke(RPC_CHANNELS.timeline.EXPORT_JOBS),
  cancelEditExportJob: invoke(RPC_CHANNELS.timeline.EXPORT_CANCEL),

  getDrawioOrigin: invoke(RPC_CHANNELS.drawio.GET_ORIGIN),
  getXmindOrigin: invoke(RPC_CHANNELS.xmind.GET_ORIGIN),
  getOfficeOrigin: invoke(RPC_CHANNELS.office.GET_ORIGIN),
  exportOfficePdf: invoke(RPC_CHANNELS.office.EXPORT_PDF),
  exportOfficePages: invoke(RPC_CHANNELS.office.EXPORT_PAGES),
  officeDeck: invoke(RPC_CHANNELS.office.DECK),
  officeWorkbook: invoke(RPC_CHANNELS.office.WORKBOOK),
  officePdf: invoke(RPC_CHANNELS.office.PDF),

  // Tweaks
  getTweaks: invoke(RPC_CHANNELS.tweaks.GET),
  getTweak: invoke(RPC_CHANNELS.tweaks.GET_ONE),
  updateTweak: invoke(RPC_CHANNELS.tweaks.UPDATE),
  deleteTweak: invoke(RPC_CHANNELS.tweaks.DELETE),
  exportTweaks: invoke(RPC_CHANNELS.tweaks.EXPORT),
  onTweaksChanged: listener(RPC_CHANNELS.tweaks.CHANGED),

  // Craft Bot — the assistant's own conversation, and the tasks it hands to workspaces.
  // No file channel on purpose: a task's files are touched by the delegated session.
  getBotSession: invoke(RPC_CHANNELS.bot.SESSION),
  getBotTasks: invoke(RPC_CHANNELS.bot.TASKS),
  getBotTaskResult: invoke(RPC_CHANNELS.bot.RESULT),
  cancelBotTask: invoke(RPC_CHANNELS.bot.CANCEL),
  onBotChanged: listener(RPC_CHANNELS.bot.CHANGED),

  // Creations (derived from transcripts + the filesystem — read-only by construction)
  getCreations: invoke(RPC_CHANNELS.creations.LIST),
  getCreationThumbnail: invoke(RPC_CHANNELS.creations.THUMBNAIL),
  onCreationsChanged: listener(RPC_CHANNELS.creations.CHANGED),
  exportCreation: invoke(RPC_CHANNELS.creations.EXPORT),
  getCreationVersions: invoke(RPC_CHANNELS.creations.VERSIONS),
  saveCreationVersion: invoke(RPC_CHANNELS.creations.SAVE_VERSION),

  // Who is editing what (the document tool reads it before overwriting a file)
  setDocumentOpen: invoke(RPC_CHANNELS.office.SET_DOCUMENT_OPEN),
  setDocumentDirty: invoke(RPC_CHANNELS.office.SET_DOCUMENT_DIRTY),

  // Pages

  // Automations
  getAutomations: invoke(RPC_CHANNELS.automations.GET),
  testAutomation: invoke(RPC_CHANNELS.automations.TEST),
  setAutomationEnabled: invoke(RPC_CHANNELS.automations.SET_ENABLED),
  duplicateAutomation: invoke(RPC_CHANNELS.automations.DUPLICATE),
  deleteAutomation: invoke(RPC_CHANNELS.automations.DELETE),
  getAutomationHistory: invoke(RPC_CHANNELS.automations.GET_HISTORY),
  getAutomationLastExecuted: invoke(RPC_CHANNELS.automations.GET_LAST_EXECUTED),
  replayAutomation: invoke(RPC_CHANNELS.automations.REPLAY),
  onAutomationsChanged: listener(RPC_CHANNELS.automations.CHANGED),

  // Resources (cross-workspace export/import)
  exportResources: invoke(RPC_CHANNELS.resources.EXPORT),
  importResources: invoke(RPC_CHANNELS.resources.IMPORT),

  // Messaging gateway
  getMessagingConfig: invoke(RPC_CHANNELS.messaging.GET_CONFIG),
  updateMessagingConfig: invoke(RPC_CHANNELS.messaging.UPDATE_CONFIG),
  testTelegramToken: invoke(RPC_CHANNELS.messaging.TEST_TELEGRAM),
  saveTelegramToken: invoke(RPC_CHANNELS.messaging.SAVE_TELEGRAM),
  testLarkCredentials: invoke(RPC_CHANNELS.messaging.TEST_LARK),
  testWeComCredentials: invoke(RPC_CHANNELS.messaging.TEST_WECOM),
  saveWeComCredentials: invoke(RPC_CHANNELS.messaging.SAVE_WECOM),
  saveLarkCredentials: invoke(RPC_CHANNELS.messaging.SAVE_LARK),
  disconnectMessagingPlatform: invoke(RPC_CHANNELS.messaging.DISCONNECT),
  forgetMessagingPlatform: invoke(RPC_CHANNELS.messaging.FORGET),
  getMessagingBindings: invoke(RPC_CHANNELS.messaging.GET_BINDINGS),
  generateMessagingPairingCode: invoke(RPC_CHANNELS.messaging.GENERATE_CODE),
  generateMessagingSupergroupCode: invoke(
    RPC_CHANNELS.messaging.GENERATE_SUPERGROUP_CODE,
  ),
  getMessagingSupergroup: invoke(RPC_CHANNELS.messaging.GET_SUPERGROUP),
  unbindMessagingSupergroup: invoke(RPC_CHANNELS.messaging.UNBIND_SUPERGROUP),
  unbindMessagingSession: invoke(RPC_CHANNELS.messaging.UNBIND),
  unbindMessagingBinding: invoke(RPC_CHANNELS.messaging.UNBIND_BINDING),
  onMessagingBindingChanged: listener(RPC_CHANNELS.messaging.BINDING_CHANGED),
  onMessagingPlatformStatus: listener(RPC_CHANNELS.messaging.PLATFORM_STATUS),
  startWhatsAppConnect: invoke(RPC_CHANNELS.messaging.WA_START_CONNECT),
  submitWhatsAppPhone: invoke(RPC_CHANNELS.messaging.WA_SUBMIT_PHONE),
  onWhatsAppEvent: listener(RPC_CHANNELS.messaging.WA_UI_EVENT),
  startWechatQrLogin: invoke(RPC_CHANNELS.messaging.WECHAT_QR_START),
  getWechatQrStatus: invoke(RPC_CHANNELS.messaging.WECHAT_QR_STATUS),
  cancelWechatQrLogin: invoke(RPC_CHANNELS.messaging.WECHAT_QR_CANCEL),

  // Messaging access control (Phase 3)
  getMessagingPlatformOwners: invoke(
    RPC_CHANNELS.messaging.GET_PLATFORM_OWNERS,
  ),
  setMessagingPlatformOwners: invoke(
    RPC_CHANNELS.messaging.SET_PLATFORM_OWNERS,
  ),
  getMessagingPlatformAccessMode: invoke(
    RPC_CHANNELS.messaging.GET_PLATFORM_ACCESS_MODE,
  ),
  setMessagingPlatformAccessMode: invoke(
    RPC_CHANNELS.messaging.SET_PLATFORM_ACCESS_MODE,
  ),
  getMessagingPendingSenders: invoke(
    RPC_CHANNELS.messaging.GET_PENDING_SENDERS,
  ),
  dismissMessagingPendingSender: invoke(
    RPC_CHANNELS.messaging.DISMISS_PENDING_SENDER,
  ),
  allowMessagingPendingSender: invoke(
    RPC_CHANNELS.messaging.ALLOW_PENDING_SENDER,
  ),
  setMessagingBindingAccess: invoke(RPC_CHANNELS.messaging.SET_BINDING_ACCESS),
  onMessagingPendingChanged: listener(RPC_CHANNELS.messaging.PENDING_CHANGED),
} satisfies ChannelMap;
