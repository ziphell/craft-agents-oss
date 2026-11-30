/**
 * LLM Connections
 *
 * Named provider configurations that users can add, configure, and switch between.
 * Each session is pinned to a connection on its first agent creation (so ambient
 * config drift can't re-route it), but the user can explicitly switch it later.
 * Workspaces can set a default connection.
 */

// Import model types and lists from centralized registry
// NOTE: Pi SDK functions (getPiModelsForAuthProvider, getAllPiModels) are NOT imported
// here because @earendil-works/pi-ai transitively pulls in @aws-sdk which uses Node.js
// `stream` module — breaking the Vite renderer build. Instead, Pi model resolution is
// injected at app startup via registerPiModelResolver().
import {
  type ModelDefinition,
  ANTHROPIC_MODELS,
  normalizeDeprecatedModelId,
} from './models';
import type { CredentialManager } from '../credentials/manager.ts';

// ============================================================
// Pi Model Resolver (dependency injection to avoid Pi SDK in renderer)
// ============================================================

type PiModelResolver = (piAuthProvider?: string) => ModelDefinition[];
let _piModelResolver: PiModelResolver = () => [];

/**
 * Register the Pi model resolver function.
 * Must be called from main process at app startup (before any Pi connections are used).
 * This avoids pulling @earendil-works/pi-ai into the renderer bundle.
 */
export function registerPiModelResolver(resolver: PiModelResolver): void {
  _piModelResolver = resolver;
}

// ============================================================
// Types
// ============================================================

/**
 * Provider type determines which backend/SDK implementation to use.
 * This is separate from auth mechanism - a provider may support multiple auth types.
 *
 * - 'anthropic': Direct Anthropic API (api.anthropic.com) — uses Claude Agent SDK
 * - 'pi': Pi unified LLM API (20+ providers via @earendil-works/pi-ai)
 * - 'pi_compat': Pi with custom endpoint (Ollama, self-hosted models, Anthropic-compat endpoints)
 *
 * Legacy values (bedrock, vertex, anthropic_compat) are migrated on startup
 * by migrateLegacyProviderTypes() in storage.ts.
 */
export type LlmProviderType =
  | 'anthropic'
  | 'pi'
  | 'pi_compat';

/**
 * @deprecated Use LlmProviderType instead. Kept for migration compatibility.
 */
export type LlmConnectionType = 'anthropic' | 'openai' | 'openai-compat';

/**
 * Authentication mechanism for the connection.
 * Determines the UI pattern, credential storage format, and how credentials are passed.
 *
 * Simple token auth:
 * - 'api_key': Single API key field, fixed endpoint known
 * - 'api_key_with_endpoint': API key + custom endpoint URL fields
 * - 'bearer_token': Single bearer token (different header than API key)
 *
 * OAuth flows (browser redirect):
 * - 'oauth': Browser OAuth flow, provider determined by providerType
 *
 * Cloud provider auth:
 * - 'iam_credentials': AWS-style (Access Key + Secret Key + Region)
 * - 'service_account_file': GCP-style JSON file upload
 * - 'environment': Auto-detect from environment variables
 *
 * No auth:
 * - 'none': No authentication required (local models like Ollama)
 */
export type LlmAuthType =
  | 'api_key'
  | 'api_key_with_endpoint'
  | 'oauth'
  | 'iam_credentials'
  | 'bearer_token'
  | 'service_account_file'
  | 'environment'
  | 'none';

/**
 * Ownership mode for a connection's model list.
 * - automaticallySyncedFromProvider: provider defaults are synced automatically.
 * - userDefined3Tier: user-picked Best/Balanced/Fast list is preserved.
 */
export type ModelSelectionMode = 'automaticallySyncedFromProvider' | 'userDefined3Tier';

/**
 * Protocol for custom API endpoints.
 * Determines which streaming adapter the Pi SDK uses for requests.
 */
export type CustomEndpointApi = 'openai-completions' | 'anthropic-messages';

/**
 * Custom endpoint protocol config.
 * Set when user configures an arbitrary API endpoint (Ollama, DashScope, vLLM, etc.).
 *
 * Deliberately only carries things that belong to the **endpoint**: which
 * adapter speaks to it, and headers its gateway needs. Model capabilities
 * (`supportsImages`, context window, …) live per model inside `models[]` —
 * one endpoint commonly serves models with different capabilities, and a
 * connection-level default would then be silently inherited by a model that
 * does not have it.
 */
export interface CustomEndpointConfig {
  api: CustomEndpointApi;
  /**
   * Output-token cap for every model on this endpoint (positive integer; default
   * CUSTOM_ENDPOINT_MODEL_DEFAULTS.maxTokens). An arbitrary endpoint cannot be queried
   * for its real limit, so a gateway that rejects a large `max_tokens` needs this to be
   * lowered; Pi also bounds compaction summaries by it, so a long session that fails to
   * compact needs it raised. A per-model `maxTokens` still wins over this.
   */
  maxTokens?: number;
  /**
   * Extra request headers for every request to this endpoint (gateway tokens,
   * routing hints, tenant ids). Values are sent as-is.
   */
  headers?: Record<string, string>;
}

/**
 * Thinking levels a custom endpoint model accepts, mapped to provider-specific
 * values; `null` marks a level as unsupported. Mirrors the Pi SDK's
 * `ThinkingLevelMap` so it can be forwarded untouched.
 */
export type CustomEndpointThinkingLevelMap = Partial<
  Record<'off' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max', string | null>
>;

/** Per-million-token pricing for a custom endpoint model; unset rates stay 0. */
export interface CustomEndpointModelCost {
  input?: number;
  output?: number;
  cacheRead?: number;
  cacheWrite?: number;
  /** Request-wide pricing tiers, forwarded to the SDK untouched. */
  tiers?: Array<{
    inputTokensAbove: number;
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
  }>;
}

/**
 * Per-model parameters for a custom endpoint (`pi_compat`) model.
 *
 * This one shape is what a user hand-writes in `config.json`
 * (`llmConnections[].models[]`), what the UI edits, and what pi-agent-server
 * forwards to the Pi SDK. It used to exist as several near-identical local
 * copies with different field sets, which is exactly how parameters silently
 * disappeared between the file and the SDK — keep it single.
 *
 * Everything is optional: an unset parameter falls back to
 * `buildCustomEndpointModelDef`'s default.
 */
export interface CustomEndpointModelParams {
  /** Display name; defaults to the id. */
  name?: string;
  /**
   * Whether the model accepts image input. Defaults to **true** — a custom
   * endpoint is assumed capable until the user says otherwise, so an explicit
   * `false` is what disables it. Both the SDK registration and the send-time
   * attachment filter read this same per-model value.
   */
  supportsImages?: boolean;
  /**
   * Whether the model has a thinking/reasoning mode. Defaults to **true**, same
   * rule as `supportsImages` (an explicit `false` turns it off).
   *
   * This is the user-facing name, and the only one a config file should carry:
   * it is what the picker reads (to grey out the thinking control) and what
   * `buildCustomEndpointModelDef` translates into the SDK's `reasoning` flag at
   * the single boundary where the SDK's shape is produced.
   */
  supportsThinking?: boolean;
  /** Max context window in tokens. */
  contextWindow?: number;
  /** Max output tokens per request. */
  maxTokens?: number;
  /** Pricing, when the user knows it (cost display is not wired up today). */
  cost?: CustomEndpointModelCost;
  /** Extra request headers for this model. */
  headers?: Record<string, string>;
  /**
   * Compatibility overrides for endpoints that deviate from the OpenAI /
   * Anthropic spec (`maxTokensField`, `supportsDeveloperRole`, …). Passed
   * through to the SDK, so its full key set is available without this codebase
   * enumerating it.
   */
  compat?: Record<string, unknown>;
  /** Which thinking levels the model accepts. */
  thinkingLevelMap?: CustomEndpointThinkingLevelMap;
}

/** A custom endpoint model entry as stored in a connection's `models[]`. */
export interface CustomEndpointModelEntry extends CustomEndpointModelParams {
  id: string;
  // Display-only fields. They live on the stored entry (the picker reads them)
  // but are never forwarded to the SDK — they are deliberately absent from
  // CUSTOM_ENDPOINT_MODEL_PARAM_SPECS below.
  shortName?: string;
  description?: string;
  descriptionKey?: string;
}

/**
 * How a per-model parameter is presented in the connection editor.
 *
 * This table is the **only** place the parameter list is written down: the UI
 * renders its controls from it, and {@link toCustomEndpointModels} forwards
 * exactly these keys. Adding a parameter therefore means editing this table and
 * the forwarding chain — never the editor component, and never a second list
 * that can drift out of sync with the first.
 */
export interface CustomEndpointModelParamSpec {
  key: keyof CustomEndpointModelParams;
  label: string;
  control: 'text' | 'number' | 'switch' | 'key-value' | 'json' | 'thinking-levels';
  /** Placeholder or unit hint shown next to the control. */
  hint?: string;
  /**
   * One-click values for a `number` control, e.g. the token sizes endpoints are
   * actually sold at. The label is written out rather than derived from the
   * value, because these numbers are quoted in KiB (131072 = "128k") but the
   * round figure 1000000 = "1M" is quoted in decimal.
   */
  presets?: Array<{ label: string; value: number }>;
}

export const CUSTOM_ENDPOINT_MODEL_PARAM_SPECS: CustomEndpointModelParamSpec[] = [
  { key: 'name', label: 'Display name', control: 'text', hint: 'defaults to the id' },
  { key: 'supportsImages', label: 'Image input', control: 'switch' },
  { key: 'supportsThinking', label: 'Thinking', control: 'switch' },
  {
    key: 'contextWindow',
    label: 'Context window',
    control: 'number',
    hint: 'tokens',
    presets: [
      { label: '128k', value: 131_072 },
      { label: '256k', value: 262_144 },
      { label: '1M', value: 1_000_000 },
    ],
  },
  {
    key: 'maxTokens',
    label: 'Max output',
    control: 'number',
    hint: 'tokens per request',
    presets: [
      { label: '8k', value: 8_192 },
      { label: '128k', value: 131_072 },
      { label: '384k', value: 393_216 },
    ],
  },
  { key: 'cost', label: 'Cost', control: 'json', hint: '{"input":0,"output":0}' },
  { key: 'headers', label: 'Request headers', control: 'key-value' },
  { key: 'compat', label: 'Compatibility', control: 'json', hint: '{"maxTokensField":"max_tokens"}' },
  { key: 'thinkingLevelMap', label: 'Thinking levels', control: 'thinking-levels' },
];

/**
 * Fallbacks for a `pi_compat` parameter the user did not set.
 *
 * Declared here rather than inside the SDK-side builder because two consumers
 * need the same numbers: the builder for a model that has no value, and the
 * editor, which starts a new row from them so the effective configuration is
 * visible instead of implicit.
 */
export const CUSTOM_ENDPOINT_MODEL_DEFAULTS = {
  contextWindow: 1_000_000,
  maxTokens: 393_216,
} as const;

/**
 * Whether an entry sets any forwardable parameter.
 *
 * Entries without parameters are stored and sent as a bare id, which keeps
 * `config.json` readable and the IPC payload small.
 */
export function customEndpointEntryHasParams(entry: CustomEndpointModelEntry | string): boolean {
  if (typeof entry === 'string') return false;
  return CUSTOM_ENDPOINT_MODEL_PARAM_SPECS.some(spec => entry[spec.key] !== undefined);
}

/**
 * Ids that appear more than once in a model list.
 *
 * A connection's `models[]` is keyed by id at every consumer: storage
 * de-duplicates on save, pi-agent-server registers them in a Set and keeps
 * per-model overrides in a Map. A repeated id therefore means the three views
 * disagree (editor shows both, disk keeps the first, the SDK lets the last
 * override win), so the editor refuses it rather than letting one row vanish.
 */
export function findDuplicateModelIds(entries: ConnectionModelEntry[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const entry of entries) {
    const id = (typeof entry === 'string' ? entry : entry.id).trim();
    if (!id) continue;
    if (seen.has(id)) duplicates.add(id);
    else seen.add(id);
  }
  return [...duplicates];
}

/**
 * A custom endpoint model as carried through `config.json` and over IPC:
 * either a bare id (no parameter overrides) or the id plus parameters.
 */
export type CustomEndpointModelConfig = string | CustomEndpointModelEntry;

/**
 * Any entry that can appear in a connection's `models[]`.
 *
 * The stored shape is deliberately loose, because three writers put three
 * different things there: a built-in provider stores full `ModelDefinition`s,
 * a custom endpoint stores only the parameters the user actually set
 * ({@link CustomEndpointModelEntry}), and a bare id means "no override at all".
 */
export type ConnectionModelEntry = ModelDefinition | CustomEndpointModelEntry | string;

/**
 * LLM Connection configuration.
 * Stored in config.llmConnections array.
 */
/**
 * Behavior when a message arrives while the agent is still streaming.
 * - 'steer': deliver it into the in-flight turn when the backend can.
 * - 'queue': hold it and replay as its own turn after the current one finishes.
 */
export type MidStreamBehavior = 'steer' | 'queue';

export interface LlmConnection {
  /** URL-safe identifier (e.g., 'anthropic-api', 'ollama-local') */
  slug: string;

  /** Display name shown in UI (e.g., 'Anthropic (API Key)', 'Ollama') */
  name: string;

  /** Provider type determines backend/SDK implementation */
  providerType: LlmProviderType;

  /**
   * @deprecated Use providerType instead. Kept for migration compatibility.
   * Will be removed in a future version.
   */
  type?: LlmConnectionType;

  /** Custom base URL (required for *_compat providers, optional override for others) */
  baseUrl?: string;

  /** Authentication mechanism */
  authType: LlmAuthType;

  /**
   * Override available models (for custom endpoints that don't support model listing).
   *
   * Three shapes are valid and all three appear in the wild: a bare id (nothing
   * to override), a registry `ModelDefinition` (built-in providers), or a
   * custom-endpoint entry carrying just the parameters that were set. Only
   * `id` is required — everything else is an optional parameter.
   */
  models?: ConnectionModelEntry[];

  /** Default model for this connection */
  defaultModel?: string;

  /**
   * Explicitly chosen small/fast model — the one used for title generation,
   * summarization and mini agents. Absent means "not picked": a built-in catalog
   * then answers with {@link guessSmallModelId} ("haiku" / "mini" / "flash",
   * otherwise the last entry), a custom endpoint with {@link defaultModel}.
   */
  fastModel?: string;

  /**
   * Explicitly chosen model used to read **images** — the one `call_llm` reaches
   * for when it is handed pictures. It is the preferred candidate of {@link resolveImageModel};
   * absent means "not picked", and the connection's small / current model
   * answer instead if they can see (see that function for the full chain).
   *
   * Distinct from {@link fastModel}: that one means "cheap", this one means
   * "can see". A single id may legitimately hold both roles.
   */
  visionModel?: string;

  /**
   * Explicitly chosen **omni / audio-capable** model — the one `call_llm` reaches
   * for when it is handed a recording (and, later, a short video). Separate from
   * `visionModel` because the two capabilities rarely live on the same model.
   *
   * Absent means "not picked": audio attachments are refused with a sentence
   * naming this role rather than guessing a model that may not accept audio.
   */
  omniModel?: string;

  /**
   * Ownership mode for the model list.
   * - automaticallySyncedFromProvider: provider defaults are kept in sync.
   * - userDefined3Tier: preserve user-selected Best/Balanced/Fast list.
   */
  modelSelectionMode?: ModelSelectionMode;

  /**
   * Pi auth provider name (e.g., 'anthropic', 'openai', 'github-copilot').
   * Determines which provider credential Pi SDK uses for LLM calls.
   * Only relevant for 'pi' providerType connections.
   */
  piAuthProvider?: string;

  /**
   * Custom endpoint protocol config.
   * Set when user configures an arbitrary API endpoint (Ollama, DashScope, vLLM, etc.).
   * Determines which streaming adapter the Pi SDK uses for requests.
   */
  customEndpoint?: CustomEndpointConfig;

  /** How a message sent mid-turn is delivered; resolved via {@link resolveMidStreamBehavior}. */
  midStreamBehavior?: MidStreamBehavior;

  // --- Resolved Anthropic OAuth identity (issue #838) ---
  // Captured from the token-exchange response; lets the UI flag two Claude
  // connections that resolve to the same underlying account. All optional and
  // fail-soft — absent identity simply means nothing is shown.
  oauthAccountUuid?: string;
  oauthAccountEmail?: string;
  oauthOrganizationUuid?: string;
  oauthOrganizationName?: string;
  oauthProfileVerifiedAt?: number; // epoch ms

  // --- Timestamps ---

  /** Timestamp when connection was created */
  createdAt: number;

  /** Timestamp when connection was last used */
  lastUsedAt?: number;
}

/**
 * LLM Connection with authentication status.
 * Used by UI to show which connections are ready to use.
 */
export interface LlmConnectionWithStatus extends LlmConnection {
  /** Whether the connection has valid credentials */
  isAuthenticated: boolean;

  /** Error message if authentication check failed */
  authError?: string;

  /** Whether this is the global default connection */
  isDefault?: boolean;
}

/**
 * Update payload accepted by `updateLlmConnection`.
 *
 * Merge semantics — the UI is only ever a view over the same file a user can
 * hand-edit, so a save must never destroy what the UI does not know about:
 *
 * - a key that is **absent** from the payload is left untouched;
 * - an explicit **`null`** deletes the key from the stored connection;
 * - `models[]` entries are merged **by id** (a bare string id keeps whatever
 *   per-model parameters are already on disk for that id, an object entry
 *   wins as the writer's full intent);
 * - `customEndpoint` is shallow-merged, so a writer that only knows the
 *   protocol cannot drop the rest of the endpoint config.
 */
export type LlmConnectionUpdate = {
  [K in keyof Omit<LlmConnection, 'slug'>]?: LlmConnection[K] | null;
};

// ============================================================
// Helpers
// ============================================================

/**
 * Returns true when `modelId` must NOT be used as the mini/summarization model
 * given the current auth flavor.
 *
 * - `codex-mini-latest` is always denied (Pi SDK rejects it outright).
 * - When `piAuthProvider === 'openai-codex'` (ChatGPT Plus/Pro OAuth or
 *   ChatGPT-JWT API key), all `*codex-mini*` variants (e.g. `gpt-5.1-codex-mini`)
 *   are denied — the ChatGPT backend refuses them with: "The '<model>' model is
 *   not supported when using Codex with a ChatGPT account."
 *   A regular OpenAI API key uses provider `'openai'`, which is unaffected.
 */
export function isDeniedMiniModelId(modelId: string, piAuthProvider?: string): boolean {
  const bare = modelId.startsWith('pi/') ? modelId.slice(3) : modelId;
  if (bare === 'codex-mini-latest') return true;
  if (piAuthProvider === 'openai-codex' && bare.includes('codex-mini')) return true;
  return false;
}

/**
 * Name-based guess for the small/fast model: "haiku" for Anthropic, "mini" /
 * "flash" for Pi, all three for aggregator providers; the last allowed entry
 * when nothing matches.
 *
 * **Built-in catalogs only.** A custom endpoint's model list is the user's own,
 * so its names carry no signal — there is nothing to guess, and the caller
 * follows the connection's default model instead.
 *
 * Exported because the connection editor pre-selects this answer: a field that
 * showed something other than the model actually in use would be worse than
 * having no field.
 */
export function guessSmallModelId(
  connection: Pick<LlmConnection, 'models' | 'providerType' | 'piAuthProvider'>,
): string | undefined {
  if (isCompatProvider(connection.providerType)) return undefined;
  if (!connection.models || connection.models.length === 0) return undefined;

  const toId = (m: ConnectionModelEntry) => typeof m === 'string' ? m : m.id;

  const toSearchStr = (m: ConnectionModelEntry) =>
    typeof m === 'string' ? m.toLowerCase() : `${m.id} ${m.name ?? ''} ${m.shortName ?? ''}`.toLowerCase();

  const isAllowedModel = (m: ConnectionModelEntry): boolean =>
    !isDeniedMiniModelId(toId(m), connection.piAuthProvider);

  const keywords: string[] = [];
  if (isAnthropicProvider(connection.providerType)) {
    keywords.push('haiku');
  } else if (isPiProvider(connection.providerType)) {
    keywords.push('mini', 'flash');
  } else {
    // Aggregator providers (copilot, etc.) — try all common small-model keywords
    keywords.push('mini', 'haiku', 'flash');
  }

  const match = connection.models.find(m =>
    isAllowedModel(m) && keywords.some(k => toSearchStr(m).includes(k)));
  if (match) return toId(match);

  // Nothing matched by name: last allowed model, otherwise final entry.
  const fallback = [...connection.models].reverse().find(isAllowedModel);
  return fallback ? toId(fallback) : toId(connection.models[connection.models.length - 1]!);
}

/**
 * Get the mini/utility model ID for a connection.
 *
 * `fastModel` when the user picked one; otherwise the name-based guess for a
 * built-in catalog ({@link guessSmallModelId}) and the connection's
 * `defaultModel` for a custom endpoint.
 *
 * Auth-flavor-aware: a pick the user's `piAuthProvider` would reject is treated
 * as unusable. See {@link isDeniedMiniModelId}.
 *
 * Used for mini agent, title generation, and mini completions.
 */
export function getMiniModel(
  connection: Pick<LlmConnection, 'models' | 'providerType' | 'piAuthProvider' | 'fastModel' | 'defaultModel'>,
): string | undefined {
  return findSmallModel(connection);
}

/**
 * Get the summarization model ID for a connection.
 * Same logic as getMiniModel(), but separate so summarization and mini agent
 * models can diverge independently.
 *
 * Used for response summarization and API tool summarization.
 */
export function getSummarizationModel(
  connection: Pick<LlmConnection, 'models' | 'providerType' | 'piAuthProvider' | 'fastModel' | 'defaultModel'>,
): string | undefined {
  return findSmallModel(connection);
}

/**
 * Small-model resolution. Shared implementation for getMiniModel() and
 * getSummarizationModel().
 *
 * `fastModel` is an explicit pick and nothing else: when it is missing, the
 * guess (built-in catalogs) or `defaultModel` (custom endpoints) answers. A pick
 * that names nothing usable — row deleted, or rejected by the auth flavor —
 * behaves as if it were missing rather than as an error, so the connection keeps
 * working and the editor can still show the stale value for the user to fix.
 */
function findSmallModel(
  connection: Pick<LlmConnection, 'models' | 'providerType' | 'piAuthProvider' | 'fastModel' | 'defaultModel'>,
): string | undefined {
  const pick = connection.fastModel?.trim();

  if (pick) {
    const toId = (m: ConnectionModelEntry) => typeof m === 'string' ? m : m.id;
    const namesAKnownModel =
      !connection.models?.length || connection.models.some(m => toId(m).trim() === pick);
    if (namesAKnownModel && !isDeniedMiniModelId(pick, connection.piAuthProvider)) {
      return pick;
    }
  }

  return guessSmallModelId(connection)
    ?? connection.defaultModel?.trim()
    ?? lastAllowedModelId(connection);
}

/** Trailing fallback: the last entry the auth flavor does not reject outright. */
function lastAllowedModelId(
  connection: Pick<LlmConnection, 'models' | 'piAuthProvider'>,
): string | undefined {
  if (!connection.models || connection.models.length === 0) return undefined;
  const toId = (m: ConnectionModelEntry) => typeof m === 'string' ? m : m.id;
  const isAllowed = (m: ConnectionModelEntry) => !isDeniedMiniModelId(toId(m), connection.piAuthProvider);
  const lastAllowed = [...connection.models].reverse().find(isAllowed);
  return lastAllowed ? toId(lastAllowed) : toId(connection.models[connection.models.length - 1]!);
}

/**
 * Display-only mask for a stored API key, e.g. `sk-oct-••••••••5503`.
 *
 * A masked value is **not** a credential, and this is the only place that knows
 * the convention. Use {@link isMaskedCredential} wherever a submitted value
 * could be one: the setup handler must not store it over the real key, and an
 * edit form showing it must read an untouched field as "keep the stored key"
 * rather than testing or saving the mask (which the endpoint rejects as an
 * invalid header value).
 */
export function maskCredential(key: string): string {
  return key.length > 15 ? `${key.slice(0, 7)}••••••••${key.slice(-4)}` : '••••••••';
}

/** Whether a value is a {@link maskCredential} placeholder rather than a key. */
export function isMaskedCredential(value: string | null | undefined): boolean {
  return !!value?.includes('••');
}

/**
 * Generate a URL-safe slug from a display name.
 * @param name - Display name to convert
 * @returns URL-safe slug
 */
export function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Check if a slug is valid (URL-safe, non-empty).
 * @param slug - Slug to validate
 * @returns true if valid
 */
export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$/.test(slug);
}

/**
 * Get credential key for an LLM connection.
 * Format: llm::{slug}::{credentialType}
 *
 * @param slug - Connection slug
 * @param credentialType - Type of credential ('api_key' or 'oauth_token')
 * @returns Credential key string
 */
export function getLlmCredentialKey(slug: string, credentialType: 'api_key' | 'oauth_token'): string {
  return `llm::${slug}::${credentialType}`;
}

/**
 * Credential storage type for each auth mechanism.
 */
export type LlmCredentialStorageType =
  | 'api_key'           // Single token stored as value
  | 'oauth_token'       // OAuth tokens (access, refresh, expiry)
  | 'iam_credentials'   // AWS-style (accessKeyId, secretAccessKey, region)
  | 'service_account'   // JSON file contents
  | null;               // No storage needed (environment or none)

/**
 * Map LlmAuthType to credential storage type.
 * Determines how credentials are stored in the credential manager.
 *
 * @param authType - LLM auth type
 * @returns Credential storage type or null if no credential storage needed
 */
export function authTypeToCredentialStorageType(authType: LlmAuthType): LlmCredentialStorageType {
  switch (authType) {
    case 'api_key':
    case 'api_key_with_endpoint':
    case 'bearer_token':
      return 'api_key';
    case 'oauth':
      return 'oauth_token';
    case 'iam_credentials':
      return 'iam_credentials';
    case 'service_account_file':
      return 'service_account';
    case 'environment':
    case 'none':
      return null;
  }
}

/**
 * @deprecated Use authTypeToCredentialStorageType instead.
 * Kept for backwards compatibility during migration.
 */
export function authTypeToCredentialType(authType: LlmAuthType): 'api_key' | 'oauth_token' | null {
  const storageType = authTypeToCredentialStorageType(authType);
  if (storageType === 'api_key' || storageType === 'oauth_token') {
    return storageType;
  }
  return null;
}

/**
 * Check if an auth type requires a custom endpoint URL.
 * @param authType - LLM auth type
 * @returns true if endpoint URL field should be shown in UI
 */
export function authTypeRequiresEndpoint(authType: LlmAuthType): boolean {
  return authType === 'api_key_with_endpoint';
}

/**
 * Check if a provider type is a "compat" provider.
 * Compat providers use custom endpoints and require explicit model lists.
 * @param providerType - Provider type to check
 * @returns true if this is a compat provider (pi_compat)
 */
export function isCompatProvider(providerType: LlmProviderType): boolean {
  return providerType === 'pi_compat';
}

/**
 * Check if a provider type uses the Anthropic Claude Agent SDK.
 * Only direct Anthropic API connections use the Claude SDK.
 * @param providerType - Provider type to check
 * @returns true if this provider uses the Anthropic SDK
 */
export function isAnthropicProvider(providerType: LlmProviderType): boolean {
  return providerType === 'anthropic';
}

/**
 * Check if a connection points to a local model runtime (loopback URL).
 */
export function isLocalConnection(conn: Pick<LlmConnection, 'baseUrl'>): boolean {
  if (!conn.baseUrl?.trim()) return false;
  try {
    const hostname = new URL(conn.baseUrl.trim()).hostname;
    const h = hostname.startsWith('[') && hostname.endsWith(']') ? hostname.slice(1, -1) : hostname;
    return h === 'localhost' || h === '127.0.0.1' || h === '::1';
  } catch {
    return false;
  }
}

/**
 * Check if a provider type uses Pi unified API.
 * @param providerType - Provider type to check
 * @returns true if this provider uses Pi
 */
export function isPiProvider(providerType: LlmProviderType): boolean {
  return providerType === 'pi' || providerType === 'pi_compat';
}

/**
 * Return a new LlmConnection with the given model's `supportsImages` override set.
 *
 * Centralizes the string-vs-object normalization for `connection.models[]`:
 *   - string entry → promoted to `{ id, name, shortName, supportsImages: enabled }`
 *   - object entry → only `supportsImages` is updated
 *   - model not in array → connection returned unchanged (defensive)
 *
 * Pure function — does not mutate the input. Storage round-trip is handled
 * upstream via `saveLlmConnection`. The stored object form for custom-endpoint
 * models is `{ id, name?, shortName?, contextWindow?, supportsImages? }`
 * (passthrough-validated by the storage schema). `name` and `shortName` default
 * to the model's `id` when promoting so that downstream renderer surfaces that
 * read `m.name` (the trigger button display, picker row labels) keep showing a
 * label after the toggle promotes a string entry. The `ModelDefinition` cast
 * matches the existing shape produced by `ApiKeyInput.tsx` and the Pi driver.
 */
export function setModelSupportsImages(
  connection: LlmConnection,
  modelId: string,
  enabled: boolean,
): LlmConnection {
  if (!connection.models) return connection;
  const idOf = (m: ConnectionModelEntry) => (typeof m === 'string' ? m : m.id);
  const idx = connection.models.findIndex(m => idOf(m) === modelId);
  if (idx === -1) return connection;

  const entry = connection.models[idx]!;
  const nextEntry =
    typeof entry === 'string'
      ? { id: entry, name: entry, shortName: entry, supportsImages: enabled }
      : { ...entry, supportsImages: enabled };

  const nextModels = connection.models.slice();
  nextModels[idx] = nextEntry as ModelDefinition;
  return { ...connection, models: nextModels };
}

/**
 * The model entry's explicit image capability, or `undefined` when it says nothing.
 *
 * Callers that need a positive statement (rather than the permissive default) use this directly.
 */
function imageSupportOf(
  connection: Pick<LlmConnection, 'models'>,
  modelId: string,
): boolean | undefined {
  const entry = connection.models?.find(m =>
    (typeof m === 'string' ? m : m.id) === modelId,
  );
  if (entry && typeof entry !== 'string' && typeof entry.supportsImages === 'boolean') {
    return entry.supportsImages;
  }
  return undefined;
}

/**
 * Resolve whether a given model on a connection accepts image input.
 *
 * The model entry is the only place this can be set, and an explicit value
 * always wins — `true` and `false` alike, whatever the connection type. Only
 * when the entry says nothing do we fall back to "supported", because built-in
 * catalogs are owned upstream (Pi SDK's bundled provider definitions,
 * Anthropic's API) and we have no better information there.
 *
 * This mirrors {@link modelSupportsThinking} exactly, and matches what the SDK
 * is told (`buildCustomEndpointModelDef` defaults `input` to
 * `['text', 'image']`), so the picker, the pre-flight banner and the request
 * agree.
 */
export function modelSupportsImages(
  connection: Pick<LlmConnection, 'models'>,
  modelId: string,
): boolean {
  return imageSupportOf(connection, modelId) ?? true;
}

/**
 * Explicitly picked vision model, if it is usable.
 *
 * Returns the stored `visionModel` only when it is still one of the
 * connection's models and its entry says it accepts images; otherwise
 * `undefined`. Three cases collapse to "no pick": unset, an id no longer in
 * the list, and a pick the user has themselves flagged `supportsImages: false`
 * (a contradiction we refuse to act on rather than send images into a 400).
 *
 * The name-based guess is deliberately **not** applied here — a built-in
 * catalog carries no reliable "can see" signal, and guessing is exactly what
 * {@link resolveImageModel} avoids.
 */
export function getVisionModel(
  connection: Pick<LlmConnection, 'models' | 'visionModel'>,
): string | undefined {
  const pick = connection.visionModel?.trim();
  if (!pick) return undefined;
  const namesAKnownModel =
    !connection.models?.length || connection.models.some(m => (typeof m === 'string' ? m : m.id).trim() === pick);
  if (!namesAKnownModel) return undefined;
  if (!modelSupportsImages(connection, pick)) return undefined;
  return pick;
}

/**
 * Whether a connection's wire can carry an omni call.
 *
 * Omni audio/video is sent as an OpenAI-style `chat/completions` body
 * (`input_audio` / `video_url`), so only an OpenAI-compatible endpoint can
 * serve it. Anthropic-protocol connections — built-in or a custom endpoint
 * that speaks `anthropic-messages` — cannot, whatever model is picked.
 *
 * Kept here beside the other role resolvers so the settings UI, the picker and
 * the request itself agree; the omni role means "listens", and a connection
 * that cannot listen treats the pick as no pick rather than failing later.
 */
export function canServeOmni(connection: {
  providerType?: string;
  customEndpoint?: { api?: string };
  piAuthProvider?: string;
}): boolean {
  if (connection.customEndpoint?.api?.includes('anthropic')) return false;
  if (connection.piAuthProvider === 'anthropic') return false;
  if (connection.providerType === 'anthropic') return false;
  return true;
}

/**
 * Explicitly picked omni model, if it is usable.
 *
 * Two checks, the same shape as {@link getVisionModel}: the connection's wire must be able to
 * carry audio, and the pick must still be one of its listed models. The second catches a pick left
 * behind after the model list changed, or a configuration written outside Settings. There is no
 * per-model "accepts audio" flag to consult, so only membership is checked — the wire is the real
 * capability constraint.
 */
export function getOmniModel(
  connection: {
    omniModel?: string;
    models?: Array<string | { id: string }>;
    providerType?: string;
    customEndpoint?: { api?: string };
    piAuthProvider?: string;
  },
): string | undefined {
  const pick = connection.omniModel?.trim();
  if (!pick) return undefined;
  if (!canServeOmni(connection)) return undefined;
  const namesAKnownModel =
    !connection.models?.length || connection.models.some(m => (typeof m === 'string' ? m : m.id).trim() === pick);
  if (!namesAKnownModel) return undefined;
  return pick;
}

/**
 * Which model reads images / video frames when one is needed and the caller
 * named none.
 *
 * A capability-checked candidate chain — the first entry that can actually see
 * wins, so the callers never hand pictures to a model that cannot accept them
 * (the failure this replaces was a provider 400):
 *
 *   1. `visionModel` ({@link getVisionModel}) — the explicit pick;
 *   2. the connection's small model ({@link getMiniModel}) — the small role means "cheap", so it
 *      is trusted only where the metadata is definite. On a custom endpoint an unmarked entry is
 *      still a "yes": this app builds that model's definition with image input on by default
 *      (`buildCustomEndpointModelDef`), so the request carries the picture either way. A built-in
 *      catalog is owned upstream, where an absent flag is no evidence — only `true` counts;
 *   3. `mainModel` — the model this session is actually on (falling back to the
 *      connection's `defaultModel`). This is what makes "the main model can
 *      see, the small one cannot" work with no extra configuration.
 *
 * The omni role is deliberately **not** a candidate: it means "reads sound and
 * video", and a picture question belongs to the vision chain. A person who
 * wants an omni model to read pictures names it as `visionModel` — one id may
 * legitimately hold both roles.
 *
 * `undefined` means no candidate can see — the caller (`call_llm`) then rejects a picture it cannot
 * read rather than handing it to a model that will answer about nothing.
 */
export function resolveImageModel(
  connection: LlmConnection,
  mainModel?: string,
): string | undefined {
  const explicit = getVisionModel(connection);
  if (explicit) return explicit;

  const small = getMiniModel(connection);
  if (small) {
    const smallSees = isCompatProvider(connection.providerType)
      ? modelSupportsImages(connection, small)
      : imageSupportOf(connection, small) === true;
    if (smallSees) return small;
  }

  const main = mainModel?.trim() || connection.defaultModel?.trim();
  if (main && modelSupportsImages(connection, main)) return main;
  return undefined;
}

/**
 * Resolve whether a model has a thinking/reasoning mode.
 *
 * Same rule as {@link modelSupportsImages}: only an explicit `false` turns it
 * off; unset means supported — which is what the SDK is told
 * (`reasoning: overrides?.supportsThinking ?? true`).
 */
export function modelSupportsThinking(entry: ConnectionModelEntry | undefined): boolean {
  const explicit = entry && typeof entry !== 'string' ? entry.supportsThinking : undefined;
  return explicit ?? true;
}

/**
 * Context window written on the connection's model entry, if any.
 *
 * This is the **model layer**, and it is read first: for a custom endpoint it
 * is exactly the value we register with the SDK
 * (`buildCustomEndpointModelDef`), so it is available before the SDK has
 * reported a usage event — and the static registry never knows custom models at
 * all. Built-in connections store registry-derived entries, so reading them
 * first cannot disagree with the registry unless the user edited the list on
 * purpose.
 */
export function modelContextWindow(
  connection: Pick<LlmConnection, 'models'> | null | undefined,
  modelId: string,
): number | undefined {
  const entry = connection?.models?.find(m =>
    (typeof m === 'string' ? m : m.id) === modelId,
  );
  if (!entry || typeof entry === 'string') return undefined;
  return typeof entry.contextWindow === 'number' ? entry.contextWindow : undefined;
}

/**
 * Project a connection's `models[]` into the payload pi-agent-server registers
 * with the Pi SDK.
 *
 * Single projection for every writer (the Pi driver, SessionManager's runtime
 * refresh) so the forwarded field set cannot drift between them, and it reads
 * the parameter list from {@link CUSTOM_ENDPOINT_MODEL_PARAM_SPECS} so the
 * editor and the wire cannot disagree either.
 *
 * Entries that carry no forwardable parameter collapse to a bare id string —
 * that keeps the IPC payload small and lets pi-agent-server tell "no override"
 * apart from "explicitly empty".
 */
export function toCustomEndpointModels(
  models: LlmConnection['models'],
): Array<CustomEndpointModelEntry | string> {
  return (models ?? []).map(model => {
    if (typeof model === 'string') return model;

    const params: Record<string, unknown> = {};
    const source = model as unknown as Record<string, unknown>;
    for (const spec of CUSTOM_ENDPOINT_MODEL_PARAM_SPECS) {
      const value = source[spec.key];
      if (value !== undefined) params[spec.key] = value;
    }

    return Object.keys(params).length > 0
      ? ({ id: model.id, ...params } as CustomEndpointModelEntry)
      : model.id;
  });
}

/**
 * Get the default model list for a provider type from the registry.
 * For *_compat providers, returns empty array - those should use connection.models instead.
 *
 * @param providerType - Provider type
 * @param piAuthProvider - Optional Pi auth provider for filtering Pi models
 * @returns Model list from registry, or empty array for compat providers
 */
export function getModelsForProviderType(providerType: LlmProviderType, piAuthProvider?: string): ModelDefinition[] {
  // Compat providers require explicit model lists from the connection
  if (isCompatProvider(providerType)) {
    return [];
  }

  // Pi: fetch models via registered resolver (avoids Pi SDK import in renderer)
  if (providerType === 'pi') {
    return _piModelResolver(piAuthProvider);
  }

  // Anthropic uses Claude models with bare Anthropic IDs.
  return ANTHROPIC_MODELS;
}

/**
 * Get the default model list for a connection's provider type.
 * Unlike getModelsForProviderType(), this handles compat providers by returning
 * the appropriate compat-prefixed model IDs instead of an empty array.
 *
 * Use this whenever you need to populate or backfill a connection's models.
 *
 * @param providerType - Provider type from the connection
 * @param piAuthProvider - Optional Pi auth provider for filtering Pi models
 * @returns Default model list (ModelDefinition[] for standard, string[] for compat)
 */
/**
 * Preferred default model IDs per Pi auth provider.
 * The Pi SDK returns models in arbitrary order (alphabetical by ID), which means
 * deprecated models like claude-3-5-haiku-20241022 can end up first.
 * This map ensures getDefaultModelForConnection() picks a modern, capable model.
 *
 * Format: bare model IDs (without pi/ prefix). Matched against pi/{id} or pi/{id}-*.
 */
export const PI_PREFERRED_DEFAULTS: Record<string, string[]> = {
  // TODO(opus-4.6-sunset): drop 'claude-opus-4-6' from anthropic and amazon-bedrock
  // when Opus 4.6 is deprecated.
  // Opus 5.5 (in the Pi catalog since SDK 0.87.1) is the default for new
  // connections, matching the Claude Agent SDK path; older Opus generations follow.
  anthropic: ['claude-opus-5-5', 'claude-opus-5', 'claude-opus-4-8', 'claude-opus-4-7', 'claude-opus-4-6', 'claude-fable-5-1', 'claude-fable-5', 'claude-sonnet-5', 'claude-sonnet-4-6', 'claude-haiku-4-5'],
  // GPT-6 Astra entered the Pi catalog in SDK 0.85.1 for both the API-key and
  // the ChatGPT-account (openai-codex) flows; new connections default to it.
  openai: ['gpt-6-astra', 'gpt-5.6-sol', 'gpt-5.6-terra', 'gpt-5.6-luna', 'gpt-5.5', 'gpt-5.2', 'gpt-5.1', 'gpt-5', 'o4-mini', 'o3', 'gpt-4o'],
  'openai-codex': ['gpt-6-astra', 'gpt-5.6-sol', 'gpt-5.6-terra', 'gpt-5.6-luna', 'gpt-5.5', 'gpt-5.2', 'gpt-5.1', 'gpt-5', 'o4-mini', 'o3', 'gpt-4o'],
  // Stable models first so the connection-setup test (which uses
  // getDefaultModelForConnection) lands on a reliable model.
  // gemini-3-pro-preview and gemini-3.1-pro-preview are intermittently
  // unresponsive on generateContent — verified against the live API in
  // April 2026 — and are deliberately excluded from defaults.
  google: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-3-flash-preview', 'gemini-3.1-flash-lite-preview'],
  // Pi 0.86.0 replaced the retired `deepseek-v4-flash` alias (and the experimental
  // vision variant) with `deepseek-flash`; stored ids migrate via DEPRECATED_MODEL_REPLACEMENTS.
  deepseek: ['deepseek-v4-pro', 'deepseek-flash'],
  // Kimi has no mini/flash-named model, so findSmallModel falls back to the
  // last entry of the connection's model list; keep the cheaper K2.6 second
  // so 3-tier setups get a sensible summarizer default.
  moonshotai: ['kimi-k3', 'kimi-k2.6'],
  'moonshotai-cn': ['kimi-k3', 'kimi-k2.6'],
  'github-copilot': ['claude-sonnet-4-6', 'gpt-5', 'o4-mini', 'claude-haiku-4-5'],
  'amazon-bedrock': ['claude-opus-5-5', 'claude-opus-5', 'claude-opus-4-8', 'claude-opus-4-7', 'claude-opus-4-6', 'claude-sonnet-5', 'claude-sonnet-4-6', 'claude-haiku-4-5'],
};

export function getDefaultModelsForConnection(providerType: LlmProviderType, piAuthProvider?: string): Array<ModelDefinition | string> {
  if (providerType === 'pi') {
    const models = _piModelResolver(piAuthProvider);
    // Sort preferred defaults first so getDefaultModelForConnection picks a modern model.
    // For Bedrock models, the Pi SDK returns IDs like pi/us.anthropic.claude-opus-4-8
    // but preferred defaults use bare IDs (claude-opus-4-8). We match via both direct
    // comparison and reverse Bedrock ID mapping.
    const preferred = (piAuthProvider && PI_PREFERRED_DEFAULTS[piAuthProvider]) || [];
    if (preferred.length > 0) {
      // Rank of a catalog entry among the preferred defaults. Unranked entries
      // sort after every preferred model, keeping the SDK's catalog order.
      const UNRANKED = preferred.length
      const matchIndex = (candidate: string): number =>
        preferred.findIndex(p => candidate === p || candidate.startsWith(`${p}-`))
      const preferredRank = (id: string): number => {
        const bare = id.startsWith('pi/') ? id.slice(3) : id
        // Deprecated IDs normalize to their replacement for stored-config
        // migration. Rank them explicitly as unranked: fromBedrockNativeId()
        // below applies the same normalization, and letting a retired snapshot
        // (e.g. claude-opus-4-5-20251101) inherit its replacement's rank made
        // the stable sort pick it as the connection default.
        if (normalizeDeprecatedModelId(bare) !== bare) return UNRANKED
        // Direct match (non-Bedrock providers)
        const direct = matchIndex(bare)
        if (direct >= 0) return direct
        // Bedrock: reverse-map the native inference-profile ID to bare, then match
        const reversed = fromBedrockNativeId(bare)
        const viaBedrock = reversed !== bare ? matchIndex(reversed) : -1
        return viaBedrock >= 0 ? viaBedrock : UNRANKED
      }
      models.sort((a, b) => preferredRank(a.id) - preferredRank(b.id));
    }
    return models;
  }
  if (providerType === 'pi_compat') return [];  // Dynamic — user specifies
  // anthropic
  return ANTHROPIC_MODELS;
}

/**
 * Get the default model ID for a connection's provider type.
 * Derived from the first entry in getDefaultModelsForConnection() — single source of truth.
 *
 * @param providerType - Provider type from the connection
 * @param piAuthProvider - Optional Pi auth provider for filtering Pi models
 * @returns Default model ID string
 */
export function getDefaultModelForConnection(providerType: LlmProviderType, piAuthProvider?: string): string {
  const models = getDefaultModelsForConnection(providerType, piAuthProvider);
  const first = models[0];
  if (!first) return '';  // Dynamic provider — no default
  return typeof first === 'string' ? first : first.id;
}

/**
 * Resolve the effective LLM connection slug from available fallbacks.
 *
 * Single source of truth for the fallback chain used everywhere in the UI:
 *   1. Explicit session connection (pinned on first agent creation)
 *   2. Workspace-level default override
 *   3. Global default (isDefault flag on a connection)
 *   4. First available connection
 *
 * @param sessionConnection  - Per-session connection slug (session.llmConnection)
 * @param workspaceDefault   - Workspace-level default connection slug
 * @param connections        - All available connections (with status metadata)
 * @returns The resolved slug, or undefined when no connections exist
 */
export function resolveEffectiveConnectionSlug(
  sessionConnection: string | undefined,
  workspaceDefault: string | undefined,
  connections: Pick<LlmConnectionWithStatus, 'slug' | 'isDefault'>[],
): string | undefined {
  return sessionConnection
    ?? workspaceDefault
    ?? connections.find(c => c.isDefault)?.slug
    ?? connections[0]?.slug
}

/**
 * Check if a session's locked connection is unavailable (deleted/removed).
 * Returns true only when a session has an explicit llmConnection that doesn't
 * match any current connection. Sessions without a stored connection (using
 * the fallback chain) are never "unavailable".
 *
 * @param sessionConnection - Per-session connection slug (session.llmConnection)
 * @param connections - All available connections
 * @returns true if the session's connection no longer exists
 */
export function isSessionConnectionUnavailable(
  sessionConnection: string | undefined,
  connections: Pick<LlmConnectionWithStatus, 'slug'>[],
): boolean {
  if (!sessionConnection) return false
  return !connections.some(c => c.slug === sessionConnection)
}

/**
 * Check if an auth type uses browser OAuth flow.
 * @param authType - LLM auth type
 * @returns true if OAuth browser flow should be triggered
 */
export function authTypeIsOAuth(authType: LlmAuthType): boolean {
  return authType === 'oauth';
}

/**
 * Check if a provider supports a given auth type.
 * Returns valid combinations for the type system.
 *
 * @param providerType - Provider type
 * @param authType - Auth type to check
 * @returns true if this is a valid combination
 */
export function isValidProviderAuthCombination(
  providerType: LlmProviderType,
  authType: LlmAuthType
): boolean {
  const validCombinations: Record<LlmProviderType, LlmAuthType[]> = {
    anthropic: ['api_key', 'oauth'],
    pi: ['api_key', 'oauth', 'iam_credentials', 'environment', 'none'],
    pi_compat: ['api_key_with_endpoint', 'none'],
  };

  return validCombinations[providerType]?.includes(authType) ?? false;
}

/**
 * Maps bare Anthropic model IDs → Bedrock cross-region inference profile IDs.
 * Uses US inference profiles (us.*) — required for on-demand throughput with
 * newer Claude models. Direct model IDs (anthropic.claude-*) are rejected
 * by Bedrock with "Retry your request with the ID or ARN of an inference profile".
 *
 * Source: Pi SDK registry (models.generated.js) — us.* variants
 */
const BEDROCK_MODEL_MAP: Record<string, string> = {
  'claude-opus-5-5': 'us.anthropic.claude-opus-5-5',
  'claude-opus-5': 'us.anthropic.claude-opus-5',
  'claude-opus-4-8': 'us.anthropic.claude-opus-4-8',
  'claude-opus-4-7': 'us.anthropic.claude-opus-4-7',
  'claude-fable-5-1': 'us.anthropic.claude-fable-5-1',
  'claude-fable-5': 'us.anthropic.claude-fable-5',
  'claude-sonnet-5': 'us.anthropic.claude-sonnet-5',
  'claude-sonnet-4-6': 'us.anthropic.claude-sonnet-4-6',
  'claude-haiku-4-5-20251001': 'us.anthropic.claude-haiku-4-5-20251001-v1:0',
  // Older models (for migration of existing connections)
  'claude-opus-4-6': 'us.anthropic.claude-opus-4-6-v1',
  'claude-opus-4-5-20251101': 'us.anthropic.claude-opus-4-5-20251101-v1:0',
  'claude-sonnet-4-5-20250929': 'us.anthropic.claude-sonnet-4-5-20250929-v1:0',
  // Also map base IDs (without region prefix) to US inference profiles
  'anthropic.claude-opus-5-5': 'us.anthropic.claude-opus-5-5',
  'anthropic.claude-opus-5': 'us.anthropic.claude-opus-5',
  'anthropic.claude-opus-4-8': 'us.anthropic.claude-opus-4-8',
  'anthropic.claude-opus-4-7': 'us.anthropic.claude-opus-4-7',
  'anthropic.claude-opus-4-6-v1': 'us.anthropic.claude-opus-4-6-v1',
  'anthropic.claude-fable-5-1': 'us.anthropic.claude-fable-5-1',
  'anthropic.claude-fable-5': 'us.anthropic.claude-fable-5',
  'anthropic.claude-sonnet-5': 'us.anthropic.claude-sonnet-5',
  'anthropic.claude-sonnet-4-6': 'us.anthropic.claude-sonnet-4-6',
  'anthropic.claude-haiku-4-5-20251001-v1:0': 'us.anthropic.claude-haiku-4-5-20251001-v1:0',
  'anthropic.claude-opus-4-5-20251101-v1:0': 'us.anthropic.claude-opus-4-5-20251101-v1:0',
  'anthropic.claude-sonnet-4-5-20250929-v1:0': 'us.anthropic.claude-sonnet-4-5-20250929-v1:0',
}

/** Reverse map: all known Bedrock ID variants → bare Anthropic ID */
const BEDROCK_REVERSE_MAP: Record<string, string> = {
  // US inference profiles
  'us.anthropic.claude-opus-5-5': 'claude-opus-5-5',
  'us.anthropic.claude-opus-5': 'claude-opus-5',
  'us.anthropic.claude-opus-4-8': 'claude-opus-4-8',
  'us.anthropic.claude-fable-5-1': 'claude-fable-5-1',
  'us.anthropic.claude-fable-5': 'claude-fable-5',
  'us.anthropic.claude-opus-4-7': 'claude-opus-4-7',
  'us.anthropic.claude-opus-4-7-v1': 'claude-opus-4-7',
  'us.anthropic.claude-sonnet-5': 'claude-sonnet-5',
  'us.anthropic.claude-sonnet-4-6': 'claude-sonnet-4-6',
  'us.anthropic.claude-haiku-4-5-20251001-v1:0': 'claude-haiku-4-5-20251001',
  'us.anthropic.claude-opus-4-6-v1': 'claude-opus-4-6',
  'us.anthropic.claude-opus-4-5-20251101-v1:0': 'claude-opus-4-5-20251101',
  'us.anthropic.claude-sonnet-4-5-20250929-v1:0': 'claude-sonnet-4-5-20250929',
  // EU inference profiles
  'eu.anthropic.claude-opus-5-5': 'claude-opus-5-5',
  'eu.anthropic.claude-opus-5': 'claude-opus-5',
  'eu.anthropic.claude-opus-4-8': 'claude-opus-4-8',
  'eu.anthropic.claude-fable-5-1': 'claude-fable-5-1',
  'eu.anthropic.claude-fable-5': 'claude-fable-5',
  'eu.anthropic.claude-opus-4-7': 'claude-opus-4-7',
  'eu.anthropic.claude-opus-4-7-v1': 'claude-opus-4-7',
  'eu.anthropic.claude-sonnet-5': 'claude-sonnet-5',
  'eu.anthropic.claude-sonnet-4-6': 'claude-sonnet-4-6',
  'eu.anthropic.claude-haiku-4-5-20251001-v1:0': 'claude-haiku-4-5-20251001',
  'eu.anthropic.claude-opus-4-6-v1': 'claude-opus-4-6',
  'eu.anthropic.claude-opus-4-5-20251101-v1:0': 'claude-opus-4-5-20251101',
  'eu.anthropic.claude-sonnet-4-5-20250929-v1:0': 'claude-sonnet-4-5-20250929',
  // Global inference profiles
  'global.anthropic.claude-opus-5-5': 'claude-opus-5-5',
  'global.anthropic.claude-opus-5': 'claude-opus-5',
  'global.anthropic.claude-opus-4-8': 'claude-opus-4-8',
  'global.anthropic.claude-fable-5-1': 'claude-fable-5-1',
  'global.anthropic.claude-fable-5': 'claude-fable-5',
  'global.anthropic.claude-opus-4-7': 'claude-opus-4-7',
  'global.anthropic.claude-opus-4-7-v1': 'claude-opus-4-7',
  'global.anthropic.claude-sonnet-5': 'claude-sonnet-5',
  'global.anthropic.claude-sonnet-4-6': 'claude-sonnet-4-6',
  'global.anthropic.claude-haiku-4-5-20251001-v1:0': 'claude-haiku-4-5-20251001',
  'global.anthropic.claude-opus-4-6-v1': 'claude-opus-4-6',
  // Base IDs (no region prefix)
  'anthropic.claude-opus-5-5': 'claude-opus-5-5',
  'anthropic.claude-opus-5': 'claude-opus-5',
  'anthropic.claude-opus-4-8': 'claude-opus-4-8',
  'anthropic.claude-fable-5-1': 'claude-fable-5-1',
  'anthropic.claude-fable-5': 'claude-fable-5',
  'anthropic.claude-opus-4-7': 'claude-opus-4-7',
  'anthropic.claude-opus-4-7-v1': 'claude-opus-4-7',
  'anthropic.claude-sonnet-5': 'claude-sonnet-5',
  'anthropic.claude-sonnet-4-6': 'claude-sonnet-4-6',
  'anthropic.claude-haiku-4-5-20251001-v1:0': 'claude-haiku-4-5-20251001',
  'anthropic.claude-opus-4-6-v1': 'claude-opus-4-6',
  'anthropic.claude-opus-4-5-20251101-v1:0': 'claude-opus-4-5-20251101',
  'anthropic.claude-sonnet-4-5-20250929-v1:0': 'claude-sonnet-4-5-20250929',
}

/**
 * Derive the Bedrock inference profile region prefix from an AWS region string.
 * Returns 'us', 'eu', or 'us' (default fallback for regions without inference profiles).
 */
export function deriveBedrockRegionPrefix(awsRegion?: string): string {
  if (!awsRegion) return 'us'
  if (awsRegion.startsWith('eu-')) return 'eu'
  // US regions and all others (ap-*, me-*, etc.) use US inference profiles
  return 'us'
}

/**
 * Map a bare Anthropic model ID to its Bedrock-native equivalent.
 * Uses the specified region prefix (default: 'us') for inference profile IDs.
 * Pass-through if already native or unknown.
 */
export function toBedrockNativeId(modelId: string, regionPrefix?: string): string {
  const normalizedModelId = normalizeDeprecatedModelId(modelId)
  const nativeId = BEDROCK_MODEL_MAP[normalizedModelId]
  if (!nativeId) return normalizedModelId
  if (!regionPrefix || regionPrefix === 'us') return nativeId
  // BEDROCK_MODEL_MAP stores us.* variants — swap the region prefix
  return nativeId.replace(/^us\./, `${regionPrefix}.`)
}

/** Map a Bedrock-native model ID back to its bare Anthropic equivalent. Pass-through if already bare or unknown. */
export function fromBedrockNativeId(modelId: string): string {
  const normalizedModelId = normalizeDeprecatedModelId(modelId)
  return BEDROCK_REVERSE_MAP[normalizedModelId] ?? normalizedModelId
}

/**
 * Normalize a model ID for Bedrock storage/usage.
 * Strips pi/ prefix and maps bare Anthropic IDs to Bedrock-native format.
 * Idempotent — already-native IDs pass through unchanged.
 */
export function normalizeBedrockModelId(
  modelId: string | undefined,
  regionPrefix?: string,
): string {
  if (!modelId) return '';
  const bare = modelId.startsWith('pi/') ? modelId.slice(3) : modelId
  return toBedrockNativeId(bare, regionPrefix)
}

// ============================================================
// Migration Helpers
// ============================================================

/**
 * Migrate legacy connection type to new provider type.
 * Used during config migration.
 *
 * @param legacyType - Legacy LlmConnectionType value
 * @returns New LlmProviderType value
 */
export function migrateConnectionType(legacyType: LlmConnectionType): LlmProviderType {
  switch (legacyType) {
    case 'anthropic':
      return 'anthropic';
    case 'openai':
      return 'pi';
    case 'openai-compat':
      return 'pi_compat';
  }
}

/**
 * Migrate legacy auth type to new auth type.
 * Determines new auth type based on legacy type + connection context.
 *
 * @param legacyAuthType - Legacy auth type ('api_key' | 'oauth' | 'none')
 * @param hasCustomEndpoint - Whether connection has a custom baseUrl
 * @returns New LlmAuthType value
 */
export function migrateAuthType(
  legacyAuthType: 'api_key' | 'oauth' | 'none',
  hasCustomEndpoint: boolean
): LlmAuthType {
  switch (legacyAuthType) {
    case 'api_key':
      // If has custom endpoint, use api_key_with_endpoint
      return hasCustomEndpoint ? 'api_key_with_endpoint' : 'api_key';
    case 'oauth':
      return 'oauth';
    case 'none':
      return 'none';
  }
}

// ============================================================
// Auth Environment Variable Resolution
// ============================================================

const CLAUDE_BEDROCK_ROUTING_ENV_KEYS = [
  'CLAUDE_CODE_USE_BEDROCK',
  'AWS_BEARER_TOKEN_BEDROCK',
  'ANTHROPIC_BEDROCK_BASE_URL',
] as const

const CLAUDE_BEDROCK_ROUTING_ENV_KEY_SET = new Set<string>(
  CLAUDE_BEDROCK_ROUTING_ENV_KEYS,
)

const MANAGED_ANTHROPIC_AUTH_ENV_KEYS = [
  'ANTHROPIC_API_KEY',
  'CLAUDE_CODE_OAUTH_TOKEN',
  'ANTHROPIC_BASE_URL',
  ...CLAUDE_BEDROCK_ROUTING_ENV_KEYS,
  'AWS_REGION',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_SESSION_TOKEN',
] as const

function getRuntimeEnvValue(key: string): string | undefined {
  if (typeof process === 'undefined' || !process?.env) {
    return undefined
  }
  return process.env[key]
}

const MANAGED_ANTHROPIC_AUTH_ENV_BASELINE: Record<string, string | undefined> =
  Object.fromEntries(
    MANAGED_ANTHROPIC_AUTH_ENV_KEYS.map((key) => [
      key,
      CLAUDE_BEDROCK_ROUTING_ENV_KEY_SET.has(key)
        ? undefined
        : getRuntimeEnvValue(key),
    ]),
  )

export function clearClaudeBedrockRoutingEnvVars(
  targetEnv: Record<string, string | undefined> = process.env,
): void {
  for (const key of CLAUDE_BEDROCK_ROUTING_ENV_KEYS) {
    delete targetEnv[key]
  }
}

export function resetManagedAnthropicAuthEnvVars(): void {
  if (typeof process === 'undefined' || !process?.env) {
    return
  }

  for (const key of MANAGED_ANTHROPIC_AUTH_ENV_KEYS) {
    const originalValue = MANAGED_ANTHROPIC_AUTH_ENV_BASELINE[key]
    if (originalValue === undefined) {
      delete process.env[key]
    } else {
      process.env[key] = originalValue
    }
  }
}

/**
 * Result of resolving auth env vars for an LLM connection.
 */
export interface ResolvedAuthEnvVars {
  /** Environment variables to set (e.g., ANTHROPIC_API_KEY, CLAUDE_CODE_OAUTH_TOKEN) */
  envVars: Record<string, string>;
  /** Whether credentials were successfully resolved */
  success: boolean;
  /** Warning message if auth resolution encountered issues */
  warning?: string;
}

/**
 * Resolve authentication environment variables for an LLM connection.
 *
 * Provider-agnostic: switches on providerType to determine which env vars
 * to set and how to retrieve credentials. Shared by:
 * - `SessionManager.reinitializeAuth()` (applies to process.env)
 * - `ClaudeAgent.postInit()` (applies to process.env + envOverrides)
 *
 * Providers that handle auth internally (openai, copilot, pi) return
 * empty envVars — their auth is managed in postInit() via native mechanisms.
 *
 * @param connection - The LLM connection config
 * @param connectionSlug - Connection slug for credential lookup
 * @param credentialManager - Credential manager instance
 * @param getValidOAuthToken - Function to get a valid (refreshed) OAuth token
 * @returns Resolved env vars and status
 */
export async function resolveAuthEnvVars(
  connection: LlmConnection,
  connectionSlug: string,
  credentialManager: CredentialManager,
  getValidOAuthToken: (slug: string) => Promise<{ accessToken?: string | null }>,
): Promise<ResolvedAuthEnvVars> {
  const envVars: Record<string, string> = {};

  // Only Anthropic-SDK-based providers use env var auth
  // OpenAI (Codex), Copilot, and Pi handle auth internally in their postInit()
  if (!isAnthropicProvider(connection.providerType)) {
    return { envVars, success: true };
  }

  // Set base URL if configured
  if (connection.baseUrl) {
    envVars.ANTHROPIC_BASE_URL = connection.baseUrl;
  }

  const authType = connection.authType;

  if (authType === 'api_key' || authType === 'api_key_with_endpoint' || authType === 'bearer_token') {
    const apiKey = await credentialManager.getLlmApiKey(connectionSlug);
    if (apiKey) {
      envVars.ANTHROPIC_API_KEY = apiKey;
    } else if (connection.baseUrl) {
      // Keyless provider (e.g. Ollama)
      envVars.ANTHROPIC_API_KEY = 'not-needed';
    } else {
      return { envVars, success: false, warning: `No API key found for: ${connectionSlug}` };
    }
  } else if (authType === 'oauth') {
    if (connection.providerType === 'anthropic') {
      // Anthropic OAuth uses getValidClaudeOAuthToken which handles token refresh
      const tokenResult = await getValidOAuthToken(connectionSlug);
      if (tokenResult.accessToken) {
        envVars.CLAUDE_CODE_OAUTH_TOKEN = tokenResult.accessToken;
      } else {
        return { envVars, success: false, warning: `Failed to get OAuth token for: ${connectionSlug}` };
      }
    } else {
      // Fallback OAuth path (should not be reached after legacy migration)
      const llmOAuth = await credentialManager.getLlmOAuth(connectionSlug);
      if (llmOAuth?.accessToken) {
        envVars.CLAUDE_CODE_OAUTH_TOKEN = llmOAuth.accessToken;
      } else {
        return { envVars, success: false, warning: `No OAuth token found for: ${connectionSlug}` };
      }
    }
  } else if (authType === 'environment') {
    // Environment auth — credentials come from process.env, nothing to inject
    return { envVars, success: true };
  }

  return { envVars, success: true };
}

/**
 * Migrate a legacy LlmConnection to the new format.
 * Creates a new connection object with providerType instead of type.
 *
 * @param legacy - Legacy connection with 'type' field
 * @returns Migrated connection with 'providerType' field
 */
export function migrateLlmConnection(legacy: {
  slug: string;
  name: string;
  type: LlmConnectionType;
  baseUrl?: string;
  authType: 'api_key' | 'oauth' | 'none';
  models?: ModelDefinition[];
  defaultModel?: string;
  createdAt: number;
  lastUsedAt?: number;
}): LlmConnection {
  const providerType = migrateConnectionType(legacy.type);
  const hasCustomEndpoint = !!legacy.baseUrl && legacy.type !== 'anthropic';
  const authType = migrateAuthType(legacy.authType, hasCustomEndpoint);

  return {
    slug: legacy.slug,
    name: legacy.name,
    providerType,
    type: legacy.type, // Keep for backwards compatibility
    baseUrl: legacy.baseUrl,
    authType,
    models: legacy.models,
    defaultModel: legacy.defaultModel,
    createdAt: legacy.createdAt,
    lastUsedAt: legacy.lastUsedAt,
  };
}

/** The per-provider default when a connection predates `midStreamBehavior`. */
export function defaultMidStreamBehavior(providerType: LlmProviderType): MidStreamBehavior {
  return providerType === 'anthropic' ? 'queue' : 'steer';
}

/** Read the effective mid-stream behavior for a connection. */
export function resolveMidStreamBehavior(
  connection: Pick<LlmConnection, 'midStreamBehavior' | 'providerType'>,
): MidStreamBehavior {
  if (connection.midStreamBehavior === 'steer' || connection.midStreamBehavior === 'queue') {
    return connection.midStreamBehavior;
  }
  return defaultMidStreamBehavior(connection.providerType);
}
