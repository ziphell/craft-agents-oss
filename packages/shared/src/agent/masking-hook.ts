/**
 * The one call an agent makes before it hands a prompt to its backend.
 *
 * Three jobs, each in the place that can actually decide it:
 *
 * - **Read the switch.** `session.masking` is the per-session override; absent means off.
 *   Nothing here guesses, and a session that never turned masking on pays one property read.
 * - **Own the runtime.** Opening it loads `masking.map` and, from then on, every mask writes
 *   back. Cached per session directory so a turn with five model calls loads the map once.
 * - **Refuse rather than degrade.** `maskPrompt` throws `MaskingError` when masking is on and
 *   a field could not be masked; the caller must not send. With the switch off it returns
 *   `undefined`, and the caller sends as it always did.
 */
import { createHash } from 'node:crypto';
import type { Detector } from '../masking/detect.ts';
import { MaskingRuntime } from '../masking/runtime.ts';
import { maskingCodec } from '../masking/codec.ts';
import { resolveMaskingSettings, type MaskingSettings, type MaskingSettingsInput } from '../masking/settings.ts';

export interface MaskPromptRequest {
  /** `sessions/<id>` — where `masking.map` lives. */
  sessionDir: string;
  /** The session's own override, straight from `config.session?.masking`. */
  settings?: MaskingSettingsInput;
  text: string;
  systemPrompt?: string;
  /** Model layer, when the caller built one. */
  ner?: Detector;
}

export interface MaskedPrompt {
  text: string;
  systemPrompt?: string;
  /** What was masked, for the turn's report. */
  spans: number;
}

const runtimes = new Map<string, Promise<MaskingRuntime>>();

/** Same session directory → same runtime (and therefore the same map) for the process. */
async function runtimeFor(sessionDir: string, settings: ReturnType<typeof resolveMaskingSettings>['settings'], ner?: Detector): Promise<MaskingRuntime> {
  const existing = runtimes.get(sessionDir);
  if (existing) return existing;
  const opening = MaskingRuntime.open({ dir: sessionDir, settings, codec: maskingCodec(), ...(ner ? { ner } : {}) });
  runtimes.set(sessionDir, opening);
  try {
    return await opening;
  } catch (error) {
    runtimes.delete(sessionDir);
    throw error;
  }
}

/**
 * The runtime for a session directory, or `undefined` when the switch is off.
 *
 * Shared with `maskPrompt` so a turn that masks its prompt and its system prompt loads the
 * map once. Throws when masking is on but the map or the model cannot be opened.
 */
export async function getSessionRuntime(
  sessionDir: string,
  settingsInput?: MaskingSettingsInput,
  ner?: Detector,
): Promise<MaskingRuntime | undefined> {
  const { settings } = resolveMaskingSettings({ session: settingsInput });
  if (!settings.enabled) return undefined;
  return runtimeFor(sessionDir, settings, ner);
}

/** Drop a session's cached runtime — after a map change, or when a test is done with it. */
export function forgetMaskingRuntime(sessionDir: string): void {
  runtimes.delete(sessionDir);
}

/**
 * Mask a prompt for egress.
 *
 * Returns `undefined` when masking is off — the caller then sends exactly what it built.
 * Throws when masking is on and the text could not be masked; the throw is the refusal.
 */
export async function maskPrompt(request: MaskPromptRequest): Promise<MaskedPrompt | undefined> {
  const { settings } = resolveMaskingSettings({ session: request.settings });
  if (!settings.enabled) return undefined;

  const runtime = await runtimeFor(request.sessionDir, settings, request.ner);
  const text = await runtime.maskText(request.text);
  const systemPrompt = request.systemPrompt ? await runtime.maskText(request.systemPrompt) : undefined;

  return {
    text: String(text.masked),
    ...(systemPrompt ? { systemPrompt: String(systemPrompt.masked) } : {}),
    spans: text.spans.length + (systemPrompt?.spans.length ?? 0),
  };
}

/** A short, non-reversible fingerprint of the settings — for restart signatures and audits. */
export function maskingSettingsFingerprint(settings?: MaskingSettingsInput | MaskingSettings): string {
  if (!settings) return 'off';
  return createHash('sha256')
    .update(JSON.stringify({ enabled: settings.enabled ?? false, terms: settings.terms ?? [], patterns: settings.patterns ?? [], imageStyle: settings.imageStyle ?? 'fill', pdf: settings.pdf ?? 'text', pdfPageWidth: settings.pdfPageWidth ?? 1240 }))
    .digest('hex')
    .slice(0, 16);
}
