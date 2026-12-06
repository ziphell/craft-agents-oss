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
import { createOnnxDetector } from '../masking/onnx-detector.ts';
import { MaskingRuntime } from '../masking/runtime.ts';
import { maskingCodec } from '../masking/codec.ts';
import { MaskStore } from '../masking/store.ts';
import type { MaskMap } from '../masking/types.ts';
import { resolveMaskingSettings, type MaskingSettings, type MaskingSettingsInput, type TermOverrides } from '../masking/settings.ts';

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
/** Fingerprint of the settings each cached runtime was opened with. */
const runtimeSignatures = new Map<string, string>();

/**
 * The model layer, created once per process and only when masking is on.
 *
 * Without it the stack is regex, patterns and terms — which finds phone numbers and the person's
 * own word list, and **no names at all**. Every session would open its own 12 MB model, so the
 * instance is shared; a failure to load is thrown rather than degraded away, because "masking on,
 * names not detected" is the silent hole this feature exists to close.
 */
let modelLayer: Promise<Detector> | undefined;
function defaultModelLayer(): Promise<Detector> {
  modelLayer ??= createOnnxDetector({}).catch((error: unknown) => {
    modelLayer = undefined; // retry on the next call instead of caching the failure
    throw error;
  });
  return modelLayer;
}
/** Display-only map readers for sessions whose switch is off now. One decrypt per directory. */
const displayStores = new Map<string, Promise<MaskStore>>();

/** Same session directory → same runtime (and therefore the same map) for the process. */
async function runtimeFor(sessionDir: string, settings: ReturnType<typeof resolveMaskingSettings>['settings'], ner?: Detector): Promise<MaskingRuntime> {
  const signature = maskingSettingsFingerprint(settings);
  const existing = runtimes.get(sessionDir);
  if (existing) {
    try {
      const runtime = await existing;
      if (runtimeSignatures.get(sessionDir) === signature) return runtime;
    } catch {
      // A cached open that failed is replaced below rather than staying poisoned.
    }
    // The switch, the term list or a per-type toggle changed under a live runtime. Keeping
    // it would mask the next turn with the old settings until the app restarted.
    forgetMaskingRuntime(sessionDir);
  }
  // The detector is additive: a caller that passed one keeps it (tests), otherwise the shared
  // on-device model is created on first use.
  const detector = ner ?? (await defaultModelLayer());
  const opening = MaskingRuntime.open({ dir: sessionDir, settings, codec: maskingCodec(), ner: detector });
  runtimes.set(sessionDir, opening);
  runtimeSignatures.set(sessionDir, signature);
  try {
    return await opening;
  } catch (error) {
    runtimes.delete(sessionDir);
    runtimeSignatures.delete(sessionDir);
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
  runtimeSignatures.delete(sessionDir);
  displayStores.delete(sessionDir);
}

/**
 * The session's map for display, whether or not the switch is on now.
 *
 * A transcript that was upgraded while masking was on keeps its placeholders after the
 * switch is turned off, and the person must still read the real values. There is no map
 * file when nothing was ever masked; that is not an error, it just means nothing to restore.
 */
export type MaskMapRead =
  | { state: 'ok'; map: MaskMap }
  /** No map file: nothing in this session was ever masked, so nothing needs restoring. */
  | { state: 'none' }
  /** A map file is there but cannot be opened — the values in it are out of reach. */
  | { state: 'unreadable'; reason: string };

/**
 * The session's map for display, and **why** it is missing when it is.
 *
 * "No map" and "a map nobody can open" used to be the same `undefined`. They are not the same
 * thing at all: the first means the transcript is already what the person typed, the second means
 * every placeholder in it is permanently unreadable. Anything that shows a transcript has to be
 * able to tell those apart, or the person is left staring at `⟦PER-…⟧` with no explanation.
 */
export async function readSessionMaskMap(sessionDir: string): Promise<MaskMapRead> {
  const runtime = runtimes.get(sessionDir);
  if (runtime) {
    try {
      return { state: 'ok', map: (await runtime).map };
    } catch (error) {
      return { state: 'unreadable', reason: error instanceof Error ? error.message : String(error) };
    }
  }

  let store = displayStores.get(sessionDir);
  if (!store) {
    store = MaskStore.open(sessionDir, maskingCodec(), { createIfMissing: false });
    displayStores.set(sessionDir, store);
  }
  try {
    const opened = await store;
    return { state: 'ok', map: opened.map };
  } catch (error) {
    // A failure is not a result: do not let it sit in the cache, or fixing the key file would
    // need a restart.
    displayStores.delete(sessionDir);
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return { state: 'none' };
    return { state: 'unreadable', reason: error instanceof Error ? error.message : String(error) };
  }
}

/** The map, when there is one to read. Callers that only draw keep using this. */
export async function getSessionMaskMap(sessionDir: string): Promise<MaskMap | undefined> {
  const read = await readSessionMaskMap(sessionDir);
  return read.state === 'ok' ? read.map : undefined;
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
  return fingerprintFor(settings, true)
}

/**
 * The same fingerprint for the **text** history cache.
 *
 * `seal` and `pdfPageWidth` only change how a picture is rasterised or covered; they cannot
 * change a text mask. Including them would make a seal toggle re-run detection over the whole
 * stored transcript for no reason.
 */
export function maskingTextSettingsFingerprint(settings?: MaskingSettingsInput | MaskingSettings): string {
  return fingerprintFor(settings, false)
}

function fingerprintFor(settings: MaskingSettingsInput | MaskingSettings | undefined, imageSettings: boolean): string {
  if (!settings) return 'off';
  // A stored layer may hold per-term overrides; the fingerprint only cares about the enabled
  // terms, and sorts them so two orders of the same list produce the same signature.
  const terms = Array.isArray(settings.terms)
    ? settings.terms
    : Object.entries((settings.terms ?? {}) as TermOverrides)
        .filter(([, on]) => on)
        .map(([value]) => value);
  const types = Object.entries(settings.types ?? {}).sort(([a], [b]) => a.localeCompare(b));
  return createHash('sha256')
    .update(JSON.stringify({
      enabled: settings.enabled ?? false,
      terms: [...terms].sort(),
      types,
      ...(imageSettings ? { seal: settings.seal ?? true, pdfPageWidth: settings.pdfPageWidth ?? 1240 } : {}),
    }))
    .digest('hex')
    .slice(0, 16);
}
