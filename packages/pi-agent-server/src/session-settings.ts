/**
 * Pi SDK settings for Craft-embedded sessions.
 *
 * `createAgentSession` defaults to `SettingsManager.create(cwd, agentDir)`, which
 * merges the *working directory's* `.pi/settings.json` (project scope, trusted by
 * default) on top of `agentDir/settings.json`, and persists every SDK-side
 * settings write (e.g. `setModel` → defaultProvider/defaultModel) into the
 * session's `.pi-agent/` folder. Neither is wanted here: Craft owns model,
 * thinking level and compaction for its sessions, a repo checked out as the
 * working directory must not be able to flip retry/compaction/tool defaults,
 * and nothing should be written next to the session transcript.
 *
 * The in-memory manager starts from the SDK defaults and pins the retry policy
 * explicitly. The main process surfaces the resulting `auto_retry_*` events —
 * see `packages/shared/src/agent/backend/pi/event-adapter.ts`.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { SettingsManager } from '@earendil-works/pi-coding-agent';
import { LLM_QUERY_TIMEOUT_MS } from '../../shared/src/agent/llm-tool.ts';
import { stripPiPrefix, type CustomEndpointModelConfig } from './custom-endpoint-models.ts';

type PiSettings = NonNullable<Parameters<typeof SettingsManager.inMemory>[0]>;

/**
 * Auto-compaction threshold, as a share of the model's window kept in reserve.
 *
 * The SDK default (16,384 tokens) only fires above 98% on a 1M window. That leaves
 * the model working at 85–99% for the whole tail of a long session, where it keeps
 * concluding on its own that the context is used up — and the wrap-up turns it
 * writes then survive the next compaction and reinforce the belief. Reserving 12%
 * moves the trigger to ~88%, before that stretch begins.
 */
export const COMPACTION_RESERVE_RATIO = 0.12;

/** Never go below the SDK's own reserve for small windows (128K, 200K). */
export const DEFAULT_COMPACTION_RESERVE_TOKENS = 16_384;

/** What the host knows about the models a session may run, used to size the reserve. */
export interface CraftPiCompactionHints {
  /** The connection's model list; entries carrying a `contextWindow` get a scaled reserve. */
  models?: CustomEndpointModelConfig[];
  /** Providers the same model id can resolve to (`piAuthProvider`, plus `custom-endpoint`). */
  providers?: (string | undefined)[];
}

/**
 * Per-model reserves, keyed the way the SDK looks them up: `${provider}/${id}`.
 * Unknown models fall through to the SDK default, so a switch to a model we know
 * nothing about keeps today's behaviour instead of guessing a window.
 */
function buildCompactionModelOverrides(
  hints?: CraftPiCompactionHints,
): Record<string, { reserveTokens: number }> {
  const overrides: Record<string, { reserveTokens: number }> = {};
  const providers = new Set<string>(['custom-endpoint']);
  for (const provider of hints?.providers ?? []) {
    if (provider) providers.add(provider);
  }

  for (const model of hints?.models ?? []) {
    if (typeof model === 'string') continue;
    const window = model.contextWindow;
    if (!window || !Number.isFinite(window) || window <= 0) continue;
    const reserveTokens = Math.max(
      DEFAULT_COMPACTION_RESERVE_TOKENS,
      Math.round(window * COMPACTION_RESERVE_RATIO),
    );
    const id = stripPiPrefix(model.id);
    for (const provider of providers) {
      overrides[`${provider}/${id}`] = { reserveTokens };
    }
  }

  return overrides;
}

export type CraftPiSessionPurpose = 'main' | 'ephemeral';

/**
 * Finish inside the host RPC timeout so the subprocess has time to serialize a
 * targeted result and the host can clear its pending request before its own
 * deadline fires.
 */
export const CRAFT_PI_EPHEMERAL_QUERY_DEADLINE_MS = LLM_QUERY_TIMEOUT_MS - 5_000;

/**
 * Main-chat retry policy for transient provider/transport errors.
 *
 * Agent-level (`AgentSession._prepareRetry`, classifier `isRetryableAssistantError`
 * in pi-ai): re-runs a failed assistant turn with exponential backoff
 * `baseDelayMs * 2^(attempt-1)`. Four retries wait 2 s + 4 s + 8 s + 16 s ≈ 30 s.
 *
 * Provider-level (`retryProviderRequest` in pi-ai): pre-stream retries for
 * 408/409/429/5xx honoring `retry-after` up to `maxRetryDelayMs`, mirroring the
 * OpenAI/Anthropic SDK default of 2. (Pi SDK default: 0.)
 */
export const CRAFT_PI_RETRY_SETTINGS = {
  enabled: true,
  maxRetries: 4,
  baseDelayMs: 2_000,
  provider: {
    maxRetries: 2,
    maxRetryDelayMs: 60_000,
  },
} as const;

/**
 * Smaller retry budget for utility sessions (`call_llm`, titles, summaries).
 *
 * These calls have an end-to-end 120-second RPC budget and a 115-second child
 * deadline. In the worst configured case, provider-directed sleeps consume at
 * most 60 seconds (two 10-second sleeps in each of three agent attempts) and
 * agent backoff consumes another 6 seconds, leaving headroom for request and
 * cleanup latency.
 */
export const CRAFT_PI_EPHEMERAL_RETRY_SETTINGS = {
  enabled: true,
  maxRetries: 2,
  baseDelayMs: 2_000,
  provider: {
    maxRetries: 2,
    maxRetryDelayMs: 10_000,
  },
} as const;

export const CRAFT_PI_EPHEMERAL_MAX_BACKOFF_MS =
  CRAFT_PI_EPHEMERAL_RETRY_SETTINGS.provider.maxRetries *
    CRAFT_PI_EPHEMERAL_RETRY_SETTINGS.provider.maxRetryDelayMs *
    (CRAFT_PI_EPHEMERAL_RETRY_SETTINGS.maxRetries + 1) +
  CRAFT_PI_EPHEMERAL_RETRY_SETTINGS.baseDelayMs *
    (2 ** CRAFT_PI_EPHEMERAL_RETRY_SETTINGS.maxRetries - 1);

/**
 * Resolve Git Bash for the Pi Bash tool on Windows.
 *
 * The Pi SDK resolves the shell itself (`getShellConfig`): an explicit
 * `shellPath`, then `%ProgramFiles%\Git\bin\bash.exe`, then `bash.exe` on PATH.
 * It does not know about per-user installs (`%LOCALAPPDATA%\Programs\Git`, the
 * Git for Windows default) — the same gap the Claude SDK path fixed via
 * `CLAUDE_CODE_GIT_BASH_PATH`. Craft's onboarding already detects and persists a
 * usable bash path; the host surfaces it to this subprocess through that env var.
 *
 * Returns `undefined` off Windows or when nothing exists, so the SDK's own
 * resolution (including the PATH lookup) stays in charge.
 */
export function resolveGitBashPath(): string | undefined {
  if (process.platform !== 'win32') return undefined;

  const candidates = [
    process.env.CLAUDE_CODE_GIT_BASH_PATH,
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Programs', 'Git', 'bin', 'bash.exe'),
    process.env.ProgramFiles && join(process.env.ProgramFiles, 'Git', 'bin', 'bash.exe'),
    process.env['ProgramFiles(x86)'] && join(process.env['ProgramFiles(x86)'], 'Git', 'bin', 'bash.exe'),
  ];

  return candidates.find((candidate): candidate is string => !!candidate && existsSync(candidate));
}

/** Settings applied to one Pi session, isolated from project/global Pi files. */
export function buildCraftPiSettings(
  purpose: CraftPiSessionPurpose = 'main',
  compactionHints?: CraftPiCompactionHints,
): PiSettings {
  const retry = purpose === 'ephemeral'
    ? CRAFT_PI_EPHEMERAL_RETRY_SETTINGS
    : CRAFT_PI_RETRY_SETTINGS;
  const modelOverrides = buildCompactionModelOverrides(compactionHints);

  return {
    // Deliver all steers pending at a turn boundary in one model call.
    steeringMode: 'all',
    retry: {
      enabled: retry.enabled,
      maxRetries: retry.maxRetries,
      baseDelayMs: retry.baseDelayMs,
      provider: { ...retry.provider },
    },
    // PiAgent re-asserts auto-compaction on every subprocess start
    // (requestSetAutoCompaction(true)); keep the SDK default explicit here so
    // the intent is visible next to the retry policy.
    compaction: {
      enabled: true,
      ...(Object.keys(modelOverrides).length > 0 && { modelOverrides }),
    },
  };
}

/**
 * Fresh in-memory settings manager for one Pi session. Cheap to create; not
 * shared between the main session and `queryLlm` ephemeral sessions so a
 * `setModel` on one can never leak a "default model" into the other.
 */
export function createCraftSettingsManager(
  purpose: CraftPiSessionPurpose = 'main',
  compactionHints?: CraftPiCompactionHints,
): SettingsManager {
  return SettingsManager.inMemory(buildCraftPiSettings(purpose, compactionHints));
}
