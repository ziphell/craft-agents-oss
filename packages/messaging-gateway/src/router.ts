/**
 * Router — routes inbound messages from platform adapters to sessions.
 *
 * Looks up the ChannelBinding for (platform, channelId).
 * If found → access-control gate, then resolves any `IncomingAttachment.localPath`
 * entries to `FileAttachment`s via `readFileAttachment()` and forwards to
 * SessionManager.
 * If not found → delegates to Commands for /bind, /new, etc. (Commands
 * applies its own pre-binding access gate.)
 */

import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { ISessionManager } from '@craft-agent/server-core/handlers'
import { readFileAttachment } from '@craft-agent/shared/utils'
import type { FileAttachment } from '@craft-agent/shared/protocol'
import {
  evaluateBindingAccess,
  executeRejection,
  type AccessRejectReason,
} from './access-control'
import {
  VOICE_NOT_TRANSCRIBED_NOTE,
  prepareInboundImage,
  transcribeInboundVoice,
} from './inbound-media'
import type { BindingStore } from './binding-store'
import type { Commands } from './commands'
import type { PendingSendersStore } from './pending-senders'
import type {
  IncomingMessage,
  MessagingConfig,
  MessagingLogger,
  PlatformAdapter,
} from './types'

const NOOP_LOGGER: MessagingLogger = {
  info: () => {},
  warn: () => {},
  error: () => {},
  child: () => NOOP_LOGGER,
}

export interface RouterDeps {
  /** Reads the workspace's current MessagingConfig. Called per-message
   *  so config edits take effect without restart. */
  getWorkspaceConfig: () => MessagingConfig
  /** Optional pending-senders store; rejected attempts are recorded here so
   *  the Settings UI can surface them with one-click "Allow" buttons. */
  pendingStore?: PendingSendersStore
  /**
   * The two steps applied to what a platform handed us: a picture made readable by a model, and a
   * voice bubble turned into words. Overridable so a test can assert the wiring without the
   * bundled tools; production uses the real ones.
   */
  media?: {
    prepareImage?: typeof prepareInboundImage
    transcribeVoice?: typeof transcribeInboundVoice
  }
  /**
   * Answers whether a session is mid-turn. Defaults to the session manager's own `isProcessing`.
   * Overridable so a test can pose the question without a whole session.
   */
  isSessionBusy?: (sessionId: string) => Promise<boolean>
}

/**
 * What a person sees when the agent is still working on the previous message.
 *
 * A chat has no queue the person can see, so queueing a second message silently turns one slow
 * answer into a run of stale replies sent minutes after their question. Dropping it and saying so
 * is honest, and re-sending is one gesture away.
 */
export const BUSY_NOTICE =
  'Still working on the previous message — please send that again once the current answer is done.'

export class Router {
  private readonly deps: RouterDeps
  private readonly recentRejectReplies = new Map<string, number>()

  constructor(
    private readonly sessionManager: ISessionManager,
    private readonly bindingStore: BindingStore,
    private readonly commands: Commands,
    private readonly log: MessagingLogger = NOOP_LOGGER,
    deps: RouterDeps = { getWorkspaceConfig: () => ({ enabled: false, platforms: {} }) },
  ) {
    this.deps = deps
  }

  async route(adapter: PlatformAdapter, msg: IncomingMessage): Promise<void> {
    // Threads (Telegram supergroup forum topics) participate in the binding
    // lookup key, so two topics in the same supergroup route to different
    // sessions even though they share `chat.id`.
    const binding = this.bindingStore.findByChannel(msg.platform, msg.channelId, msg.threadId)

    if (binding) {
      const verdict = evaluateBindingAccess({
        msg,
        workspaceConfig: this.deps.getWorkspaceConfig(),
        binding,
      })
      if (!verdict.allow) {
        await this.handleReject(adapter, msg, verdict.reason, {
          bindingId: binding.id,
          sessionId: binding.sessionId,
        })
        return
      }

      // One conversation, one turn at a time: a message that arrives while the agent is still
      // answering the previous one is dropped where the person can see it, rather than queued into
      // a reply they have already moved past.
      if (await this.isSessionBusy(binding.sessionId)) {
        await this.rejectBusy(adapter, msg, binding.sessionId)
        return
      }

      try {
        const resolved = await this.resolveAttachments(msg, binding.sessionId)
        // An empty array would read as "this message has attachments; here are none".
        const fileAttachments = resolved?.files.length ? resolved.files : undefined
        // A transcribed voice bubble is text: the words belong in the message, not as a file the
        // model cannot open. A bubble that could not be read says so where the person is looking.
        const text = [msg.text, ...(resolved?.voiceNotes ?? [])]
          .map((part) => part.trim())
          .filter(Boolean)
          .join('\n')
        this.log.info('routing inbound chat message to session', {
          event: 'message_routed',
          platform: msg.platform,
          channelId: msg.channelId,
          threadId: msg.threadId,
          sessionId: binding.sessionId,
          bindingId: binding.id,
          attachmentCount: fileAttachments?.length ?? 0,
        })
        await this.sessionManager.sendMessage(
          binding.sessionId,
          text,
          fileAttachments,
          undefined, // storedAttachments (handled by session layer)
          undefined, // SendMessageOptions
        )
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : 'Unknown error'
        this.log.error('failed to route inbound chat message', {
          event: 'message_route_failed',
          platform: msg.platform,
          channelId: msg.channelId,
          threadId: msg.threadId,
          sessionId: binding.sessionId,
          bindingId: binding.id,
          error: err,
        })
        await adapter.sendText(
          msg.channelId,
          `Failed to send message to session: ${errorMsg}`,
          { threadId: msg.threadId },
        )
      }
      return
    }

    this.log.info('routing inbound chat message to command handler', {
      event: 'message_unbound',
      platform: msg.platform,
      channelId: msg.channelId,
      threadId: msg.threadId,
      messageId: msg.messageId,
    })
    await this.commands.handle(adapter, msg)
  }

  /**
   * Common reject path for both bound (this file) and pre-binding (Commands)
   * gating. Delegates to the shared `executeRejection` so text and button
   * paths behave identically.
   */
  async handleReject(
    adapter: PlatformAdapter,
    msg: IncomingMessage,
    reason: AccessRejectReason,
    extra?: { bindingId?: string; sessionId?: string },
  ): Promise<void> {
    await executeRejection(
      adapter,
      msg,
      reason,
      {
        recentRejectReplies: this.recentRejectReplies,
        ...(this.deps.pendingStore ? { pendingStore: this.deps.pendingStore } : {}),
      },
      this.log,
      extra,
    )
  }

  /**
   * Convert adapter-emitted `IncomingAttachment[]` into the session's
   * `FileAttachment[]` shape. Adapters that download the blob to disk
   * populate `localPath`; we wrap it with `readFileAttachment()` which
   * handles image→base64 / pdf→base64 / text→utf-8 encoding.
   *
   * Attachments without a `localPath`, or whose file can't be read, are
   * silently skipped — the upstream adapter already logged/notified on
   * download failure, so re-surfacing here would double up.
   */
  private async resolveAttachments(
    msg: IncomingMessage,
    sessionId: string,
  ): Promise<{ files: FileAttachment[]; voiceNotes: string[] } | undefined> {
    if (!msg.attachments?.length) return undefined
    // Older hosts (and test doubles) may not implement the path accessor; the
    // attachment still reaches the session, it just stays outside the workspace.
    const sessionPath =
      typeof this.sessionManager.getSessionPath === 'function'
        ? this.sessionManager.getSessionPath(sessionId)
        : null
    const built: FileAttachment[] = []
    const voiceNotes: string[] = []

    for (const a of msg.attachments) {
      if (!a.localPath) continue

      // A voice bubble is not a file the model can read: it is either words (already transcribed by
      // the platform or by the person's speech-to-text door) or an unreadable container. Copying it
      // into the session first is what lets the ASR door accept the path at all.
      if (a.type === 'voice' || a.type === 'audio') {
        const stored = sessionPath
          ? this.storeAttachment(sessionPath, a.localPath, a.fileName ?? basename(a.localPath), msg, sessionId)
          : a.localPath
        const transcribeVoice = this.deps.media?.transcribeVoice ?? transcribeInboundVoice
        const transcript = await transcribeVoice(
          { path: stored, sessionPath: sessionPath ?? '', mimeType: a.mimeType },
          this.log,
        )
        if (transcript) {
          voiceNotes.push(`[Voice] ${transcript}`)
          continue
        }
        voiceNotes.push(VOICE_NOT_TRANSCRIBED_NOTE)
        const att = readFileAttachment(stored) as FileAttachment | null
        if (att) {
          att.storedPath = stored
          built.push(att)
        }
        continue
      }

      // Pictures go through the same normaliser the desktop upload path uses: HEIC/AVIF/TIFF are
      // re-encoded as JPEG and an EXIF orientation is baked into the pixels, because a provider
      // either refuses the container or shows the picture sideways.
      const prepareImage = this.deps.media?.prepareImage ?? prepareInboundImage
      const prepared = await prepareImage(
        { path: a.localPath, name: a.fileName ?? basename(a.localPath), mimeType: a.mimeType },
        this.log,
      )
      try {
        const sourcePath = prepared?.path ?? a.localPath
        const name = prepared?.name ?? a.fileName ?? basename(a.localPath)
        const att = readFileAttachment(sourcePath) as FileAttachment | null
        if (!att) continue
        att.name = name
        if (prepared?.changed) att.mimeType = prepared.mimeType

        // Both agent backends surface an attachment to the model only through
        // `storedPath` (+ a `[Stored at: …]` line it can hand to Read). An
        // adapter's temp file has no storedPath, so the attachment reached this
        // point and then vanished from the prompt — "我发了文件，模型说没收到".
        // Copying it into the session also puts it inside the workspace, which is
        // what makes it readable at all.
        if (sessionPath) {
          att.storedPath = this.storeAttachment(sessionPath, sourcePath, name, msg, sessionId)
        }

        built.push(att)
      } finally {
        await prepared?.cleanup()
      }
    }

    if (built.length === 0 && voiceNotes.length === 0) return undefined
    return { files: built, voiceNotes }
  }

  /** Whether the session is mid-turn right now. */
  private async isSessionBusy(sessionId: string): Promise<boolean> {
    if (this.deps.isSessionBusy) return this.deps.isSessionBusy(sessionId)
    try {
      // `limit: 1` keeps this to a header read: the flag lives on the session, not on its history.
      const session = await this.sessionManager.getSession(sessionId, { limit: 1 })
      return session?.isProcessing === true
    } catch {
      return false
    }
  }

  /** Tell the person why their message will not be answered, and drop it. */
  private async rejectBusy(
    adapter: PlatformAdapter,
    msg: IncomingMessage,
    sessionId: string,
  ): Promise<void> {
    this.log.info('inbound dropped — the session is still answering the previous message', {
      event: 'message_dropped_busy',
      platform: msg.platform,
      channelId: msg.channelId,
      sessionId,
      messageId: msg.messageId,
    })
    try {
      await adapter.sendText(msg.channelId, BUSY_NOTICE, { threadId: msg.threadId })
    } catch (err) {
      this.log.warn('could not tell the sender the agent is busy', {
        event: 'busy_notice_failed',
        platform: msg.platform,
        channelId: msg.channelId,
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }

  /**
   * Put an inbound file inside the session, where the agent can read it.
   *
   * Returns the source path unchanged when the copy fails: the attachment still
   * reaches the conversation, it just stays outside the workspace.
   */
  private storeAttachment(
    sessionPath: string,
    sourcePath: string,
    name: string,
    msg: IncomingMessage,
    sessionId: string,
  ): string {
    try {
      return copyIntoSession(sessionPath, sourcePath, name)
    } catch (err) {
      this.log.warn('failed to store inbound attachment in session', {
        event: 'attachment_store_failed',
        platform: msg.platform,
        sessionId,
        attachment: name,
        error: err instanceof Error ? err.message : String(err),
      })
      return sourcePath
    }
  }
}

/**
 * Copy an adapter's temp file into the session's `attachments/` directory.
 *
 * The name is kept (it is what the model sees) but stripped of path
 * separators and Windows-reserved characters, and prefixed with a timestamp so
 * two sends of the same filename do not overwrite each other.
 */
function copyIntoSession(sessionPath: string, sourcePath: string, name: string): string {
  const dir = join(sessionPath, 'attachments')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const safeName = name.replace(/[\/:*?"<>|]/g, '_').slice(-120) || 'attachment'
  const target = join(dir, `${Date.now()}-${safeName}`)
  copyFileSync(sourcePath, target)
  return target
}
