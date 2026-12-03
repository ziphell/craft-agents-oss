import type { AgentProvider, LlmAuthType } from '@craft-agent/shared/agent/backend'
import { isCompatProvider, modelSupportsImages, resolveImageModel, toCustomEndpointModels, type LlmConnection } from '@craft-agent/shared/config'
import type { FileAttachment } from '@craft-agent/shared/protocol'

export interface BackendRuntimeSignatureInput {
  connection: LlmConnection | null
  provider: AgentProvider
  authType?: LlmAuthType
  resolvedModel: string
  /**
   * Fingerprint of the session's masking settings.
   *
   * Part of the signature because masking changes what the subprocess sends: with a stable
   * signature a switch flipped mid-session would only change a flag, and the live agent would
   * keep sending as it did before.
   */
  masking?: string
}

export interface ModelAttachmentFilterResult {
  /** Attachments safe to pass to the model, or undefined when none remain. */
  attachments?: FileAttachment[]
  /** Image attachments intentionally omitted from the model payload. */
  omittedImages: FileAttachment[]
}

function definedObject<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj).filter(([, value]) => value !== undefined))
}

/**
 * Runtime-relevant shape of a connection's custom models, sorted for a stable
 * signature. Uses the shared projection so a newly supported per-model
 * parameter automatically drifts the signature (and therefore forces the
 * dispose + recreate path) instead of being silently ignored here.
 *
 * A custom endpoint's id list *is* its registered model set, so every entry
 * counts there. A built-in provider's catalog belongs to the SDK, and only the
 * per-model parameters we overlay change anything — dropping the id-only
 * entries keeps a synced catalog from churning this signature.
 */
function normalizeCustomModels(connection: LlmConnection): unknown[] {
  return toCustomEndpointModels(connection.models)
    .filter(entry => isCompatProvider(connection.providerType) || typeof entry !== 'string')
    .map(entry => (typeof entry === 'string' ? { id: entry } : { ...entry }))
    .sort((a, b) => a.id.localeCompare(b.id))
}

/**
 * Build a stable signature over the fields that the `update_runtime_config`
 * IPC envelope cannot safely propagate to a live subprocess. When this
 * signature drifts, the in-place refresh path must be skipped in favour of
 * a clean dispose + recreate so the new auth/provider routing actually takes
 * effect.
 *
 * Concretely, `update_runtime_config` (see `pi-agent.ts:requestRuntimeConfigUpdate`
 * and the matching handler at `pi-agent-server/src/index.ts:handleUpdateRuntimeConfig`)
 * carries `model, providerType, authType, baseUrl, customEndpoint, customModels` —
 * but NOT `piAuthProvider`, and switching `slug`/`providerType`/`authType` mid-life
 * pulls in credential routing and provider-registry state the subprocess doesn't
 * fully reset on a runtime update.
 */
export function buildRestartRequiredSignature(input: BackendRuntimeSignatureInput): string {
  const { connection, provider, authType, masking } = input
  return JSON.stringify(definedObject({
    provider,
    authType,
    masking,
    slug: connection?.slug,
    providerType: connection?.providerType,
    piAuthProvider: connection?.piAuthProvider,
  }))
}

/**
 * Build a stable signature for config fields that affect an already-created
 * backend runtime. Metadata such as `lastUsedAt` is intentionally omitted.
 */
export function buildBackendRuntimeSignature(input: BackendRuntimeSignatureInput): string {
  const { connection, provider, authType, resolvedModel, masking } = input

  const connectionShape = connection
    ? definedObject({
        slug: connection.slug,
        providerType: connection.providerType,
        authType: connection.authType,
        defaultModel: connection.defaultModel,
        fastModel: connection.fastModel,
        // Per-model parameters reach the runtime for every connection type —
        // `update_runtime_config` carries them for a built-in provider too, and
        // `resolvePiModel` applies them on top of the SDK's own definition. So
        // they belong in the signature for every connection type as well.
        models: normalizeCustomModels(connection),
        ...(isCompatProvider(connection.providerType)
          ? {
              baseUrl: connection.baseUrl,
              piAuthProvider: connection.piAuthProvider,
              customEndpoint: connection.customEndpoint
                ? definedObject({
                    api: connection.customEndpoint.api,
                    headers: connection.customEndpoint.headers,
                    maxTokens: connection.customEndpoint.maxTokens,
                  })
                : undefined,
            }
          : {}),
      })
    : null

  return JSON.stringify(definedObject({
    provider,
    authType,
    resolvedModel,
    connection: connectionShape,
  }))
}

export function isImageAttachment(attachment: Pick<FileAttachment, 'type' | 'mimeType'>): boolean {
  return attachment.type === 'image' || attachment.mimeType?.startsWith('image/') === true
}

/**
 * Enforce the saved image capability at send time. The session can still
 * persist/display image attachments, but they are not passed to a model whose
 * entry says `supportsImages: false` — even if an older subprocess still has
 * vision-capable registry state.
 *
 * The model entry is the only gate: it applies whatever the connection type,
 * and anything unset stays "supported" (see `modelSupportsImages`).
 */
export function filterAttachmentsForModelInput(
  attachments: FileAttachment[] | undefined,
  connection: LlmConnection | null,
  modelId: string,
): ModelAttachmentFilterResult {
  if (!attachments?.length) return { attachments, omittedImages: [] }
  if (!connection) return { attachments, omittedImages: [] }
  if (modelSupportsImages(connection, modelId)) return { attachments, omittedImages: [] }

  // The main model cannot see images. If the session can route them to a
  // vision-capable model, keep a "path shell" for each image (path kept, pixels
  // dropped) so the agent learns there is a picture and where it is — that is
  // what lets it hand the file to call_llm. With nothing that can see, the
  // images are dropped entirely, exactly as before.
  const imageModel = resolveImageModel(connection, modelId)

  const modelAttachments: FileAttachment[] = []
  const omittedImages: FileAttachment[] = []

  for (const attachment of attachments) {
    if (isImageAttachment(attachment)) {
      omittedImages.push(attachment)
      if (imageModel) {
        modelAttachments.push({
          type: attachment.type,
          path: attachment.path,
          name: attachment.name,
          mimeType: attachment.mimeType,
          size: attachment.size,
          ...(attachment.storedPath ? { storedPath: attachment.storedPath } : {}),
          ...(attachment.markdownPath ? { markdownPath: attachment.markdownPath } : {}),
        })
      }
    } else {
      modelAttachments.push(attachment)
    }
  }

  return {
    attachments: modelAttachments.length > 0 ? modelAttachments : undefined,
    omittedImages,
  }
}
