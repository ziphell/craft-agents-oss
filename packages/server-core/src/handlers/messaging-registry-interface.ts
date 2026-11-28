/**
 * IMessagingGatewayRegistry — abstract interface for messaging gateway access.
 *
 * RPC handlers in server-core program against this interface;
 * the concrete MessagingGatewayRegistry satisfies it at runtime.
 */

export interface MessagingBindingInfo {
  id: string
  workspaceId: string
  sessionId: string
  platform: string
  channelId: string
  /** Telegram supergroup forum topic id; undefined for DMs / non-Telegram. */
  threadId?: number
  channelName?: string
  enabled: boolean
  createdAt: number
  /**
   * Per-binding access policy. Optional for back-compat with legacy clients
   * that don't yet display this field. Phase 3 wires the renderer.
   */
  accessMode?: 'inherit' | 'allow-list' | 'open'
  allowedSenderIds?: string[]
}

/** Payload for rendering a WeChat binding QR code. */
export interface WeChatQrStartInfo {
  sessionId: string
  /**
   * Scannable liteapp URL (`qrcode_img_content`). Rendering the raw hex token
   * instead produces a code WeChat rejects with a network error.
   */
  qrPayload: string
  /** Unix-ms expiry of this code. */
  expiresAt: number
}

export type WeChatQrSessionStatus = 'wait' | 'scaned' | 'expired' | 'confirmed' | 'error'

export interface WeChatQrStatusInfo {
  status: WeChatQrSessionStatus
  error?: string
  /**
   * Current code payload. Present while the session is live, because an
   * expired code is replaced server-side and the dialog has to re-render the
   * new one instead of showing a stale image.
   */
  qrPayload?: string
  /** True once credentials were applied and the channel started. */
  connected?: boolean
}

/**
 * Workspace-level Telegram supergroup configuration. Set by pairing the
 * workspace to a supergroup via the new `/pair <code>` workspace flow;
 * unset via `unbindWorkspaceSupergroup`.
 */
export interface MessagingSupergroupInfo {
  chatId: string
  title: string
  capturedAt: number
}

export interface MessagingPlatformRuntimeInfo {
  platform: string
  configured: boolean
  connected: boolean
  state: 'disconnected' | 'connecting' | 'connected' | 'reconnect_required' | 'error'
  identity?: string
  lastError?: string
  updatedAt: number
}

/**
 * A user authorised to drive the workspace's bot at the platform level.
 * Mirrors `PlatformOwner` in `@craft-agent/messaging-gateway` — kept here
 * to avoid the renderer / RPC layer importing the gateway package directly.
 */
export interface MessagingPlatformOwnerInfo {
  userId: string
  displayName?: string
  username?: string
  addedAt: number
}

/**
 * Why a sender ended up in the pending list. Drives the UI's "Allow" button
 * label and the gateway's promotion semantics.
 */
export type MessagingPendingRejectReason = 'not-owner' | 'not-on-binding-allowlist'

/**
 * A sender the gateway recently rejected. Surfaces in Settings → Messaging
 * as "Pending requests".
 */
export interface MessagingPendingSenderInfo {
  platform: string
  userId: string
  displayName?: string
  username?: string
  lastAttemptAt: number
  attemptCount: number
  /** Why the sender was rejected. Optional for back-compat with persisted
   *  entries written by an earlier build that lacked the field. */
  reason?: MessagingPendingRejectReason
  /** Binding context (only for 'not-on-binding-allowlist' rejects). */
  bindingId?: string
  sessionId?: string
  channelId?: string
  threadId?: number
}

export type MessagingPlatformAccessMode = 'open' | 'owner-only'

export type MessagingBindingAccessMode = 'inherit' | 'allow-list' | 'open'

export interface MessagingConfigInfo {
  enabled: boolean
  /**
   * Per-platform config. Telegram may carry optional `supergroup`,
   * `accessMode`, and `owners` fields; other platforms only use `enabled`.
   */
  platforms: Record<
    string,
    | {
        enabled: boolean
        supergroup?: MessagingSupergroupInfo
        accessMode?: MessagingPlatformAccessMode
        owners?: MessagingPlatformOwnerInfo[]
      }
    | undefined
  >
  runtime: Record<string, MessagingPlatformRuntimeInfo | undefined>
}

export interface IMessagingGatewayRegistry {
  /** Get bindings for a workspace. */
  getBindings(workspaceId: string): MessagingBindingInfo[]

  /** Get messaging config and runtime state for a workspace. */
  getConfig(workspaceId: string): MessagingConfigInfo | null

  /** Update messaging config for a workspace. */
  updateConfig(workspaceId: string, config: Partial<MessagingConfigInfo>): Promise<void>

  /** Generate a pairing code for binding a session to a chat. */
  generatePairingCode(workspaceId: string, sessionId: string, platform: string): { code: string; expiresAt: number; botUsername?: string }

  /**
   * Generate a pairing code that, when typed in a Telegram supergroup,
   * registers that supergroup at the workspace level. Phase A of the topics
   * feature — currently Telegram-only.
   */
  generateSupergroupPairingCode(
    workspaceId: string,
    platform: string,
  ): { code: string; expiresAt: number; botUsername?: string }

  /** Read the workspace's currently paired Telegram supergroup, if any. */
  getWorkspaceSupergroup(workspaceId: string): MessagingSupergroupInfo | null

  /** Unbind the workspace from its currently paired Telegram supergroup. */
  unbindWorkspaceSupergroup(workspaceId: string): Promise<void>

  /**
   * Bind a freshly-spawned automation session to a Telegram forum topic in
   * the paired supergroup (creating the topic if it doesn't exist yet).
   * Best-effort — returns a discriminated result instead of throwing so
   * callers can log + continue without blocking the session.
   */
  bindAutomationSession(args: {
    workspaceId: string
    sessionId: string
    topicName: string
  }): Promise<
    | { ok: true; chatId: string; threadId: number; reused: boolean }
    | {
        ok: false
        reason: 'invalid-name' | 'no-supergroup' | 'no-adapter' | 'topic-create-failed'
        error?: string
      }
  >

  /**
   * Drop a cached automation topic entry. Does not delete the Telegram topic
   * itself. Useful when an automation is renamed/removed and the user wants
   * the next use of the same name to create a fresh topic.
   */
  removeAutomationTopic(workspaceId: string, topicName: string): Promise<void>

  /** Unbind all bindings for a session, optionally limited to one platform. */
  unbindSession(workspaceId: string, sessionId: string, platform?: string): void

  /** Unbind one specific binding row by ID. */
  unbindBinding(workspaceId: string, bindingId: string): boolean

  /** Test a Telegram bot token. */
  testTelegramToken(token: string): Promise<{ success: boolean; botName?: string; botUsername?: string; error?: string }>

  /** Save Telegram token and (re)initialize the adapter. */
  saveTelegramToken(workspaceId: string, token: string): Promise<void>

  /**
   * Test Lark/Feishu credentials by exchanging them for a tenant access
   * token. Domain selects which Open Platform to talk to.
   */
  testLarkCredentials(creds: {
    appId: string
    appSecret: string
    domain: 'lark' | 'feishu'
  }): Promise<{ success: boolean; botName?: string; error?: string }>

  /** Save Lark/Feishu credentials and (re)initialize the adapter. */
  saveLarkCredentials(workspaceId: string, creds: {
    appId: string
    appSecret: string
    domain: 'lark' | 'feishu'
  }): Promise<void>

  /**
   * Verify a WeCom bot id + secret. There is no HTTP probe for bots — this
   * authenticates a real WebSocket and disconnects again.
   */
  testWeComCredentials(creds: {
    botId: string
    secret: string
    displayName?: string
  }): Promise<{ success: boolean; botId?: string; error?: string }>

  /** Save WeCom credentials and (re)initialize the adapter. */
  saveWeComCredentials(workspaceId: string, creds: {
    botId: string
    secret: string
    displayName?: string
  }): Promise<void>

  /** Disable a platform for a workspace, preserving WhatsApp auth state unless forgotten separately. */
  disconnectPlatform(workspaceId: string, platform: string): Promise<void>

  /** Disable a platform and forget its local auth/device state when supported. */
  forgetPlatform(workspaceId: string, platform: string): Promise<void>

  /**
   * Start the WhatsApp connect flow (spawns the worker, emits QR or pairing-code
   * prompts via WA_UI_EVENT). Throws if WhatsApp support is not configured.
   */
  startWhatsAppConnect(workspaceId: string): Promise<void>

  /**
   * Submit a phone number to the running WhatsApp worker to request a pairing
   * code. Must be called after startWhatsAppConnect.
   */
  submitWhatsAppPhone(workspaceId: string, phoneNumber: string): Promise<void>

  // -------------------------------------------------------------------------
  // WeChat (iLink) — QR binding
  // -------------------------------------------------------------------------

  /**
   * Start a QR binding session for the workspace's WeChat channel. Returns the
   * payload to render as a QR code; the user scans it from the phone.
   */
  startWechatQrLogin(workspaceId: string): Promise<WeChatQrStartInfo>

  /**
   * Advance one QR session. On `confirmed` the credentials are stored and the
   * channel starts, so a single call both reports and applies the binding.
   */
  getWechatQrStatus(workspaceId: string, sessionId: string): Promise<WeChatQrStatusInfo>

  /** Drop an in-flight QR session (dialog closed / user cancelled). */
  cancelWechatQrLogin(workspaceId: string, sessionId: string): void

  // -------------------------------------------------------------------------
  // Access control (Phase 2/3)
  // -------------------------------------------------------------------------

  /** Read the platform's owners list (workspace-scoped). */
  getPlatformOwners(workspaceId: string, platform: string): MessagingPlatformOwnerInfo[]

  /** Replace the platform's owners list. */
  setPlatformOwners(
    workspaceId: string,
    platform: string,
    owners: MessagingPlatformOwnerInfo[],
  ): MessagingPlatformOwnerInfo[]

  /** Read the workspace's platform-level access policy. */
  getPlatformAccessMode(workspaceId: string, platform: string): MessagingPlatformAccessMode

  /** Set the workspace's platform-level access policy. */
  setPlatformAccessMode(
    workspaceId: string,
    platform: string,
    mode: MessagingPlatformAccessMode,
  ): void

  /**
   * List senders the gateway recently rejected. Surfaces in Settings →
   * Messaging as "Pending requests". Optional `platform` filter.
   */
  getPendingSenders(workspaceId: string, platform?: string): MessagingPendingSenderInfo[]

  /** Drop a pending sender without promoting them. */
  dismissPendingSender(workspaceId: string, platform: string, userId: string): boolean

  /**
   * Allow a pending sender. Branches on the entry's `reason`:
   * - `'not-owner'` → adds to platform owners.
   * - `'not-on-binding-allowlist'` → appends to that binding's allow-list
   *   (does NOT touch workspace owners).
   *
   * `entryKey` lets the UI target a specific row when a sender has
   * multiple pending rows (e.g. workspace + binding-level rejects).
   * Throws when the entry can't be found or the targeted binding has
   * been unbound between reject and Allow.
   */
  allowPendingSender(
    workspaceId: string,
    platform: string,
    userId: string,
    entryKey?: { reason?: MessagingPendingRejectReason; bindingId?: string },
  ): { owners: MessagingPlatformOwnerInfo[]; bindingId?: string }

  /** Update the access policy on a single binding. */
  setBindingAccess(
    workspaceId: string,
    bindingId: string,
    access: { mode: MessagingBindingAccessMode; allowedSenderIds?: string[] },
  ): void
}
