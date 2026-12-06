/**
 * The shape a user's masking settings arrive in, and the checks before they are used.
 *
 * Everything here is about **refusing**, because the input is a settings file that a
 * person edits by hand: a one-character term, a page width outside the range, a list with
 * ten thousand entries. None of those should reach the pipeline, and none of them should
 * fail silently either — each one comes back in `issues` with enough detail for a settings
 * panel to point at the row that is wrong.
 *
 * Precedence is the one the design already fixed (§7): `session → project → workspace →
 * global`, resolved **per field**, so a session that only turns masking on still gets
 * the workspace's term list. A missing field is `undefined`, never `false`; that is what
 * makes "not specified" distinguishable from "switched off".
 */
import { termsDetector } from './terms.ts';
import { MASKABLE_ENTITY_TYPES, type MaskableEntityType } from './types.ts';

/**
 * How wide a page is rasterised when it has to be sent as a picture.
 *
 * Only pages without a usable text layer (scans, picture-only pages) are drawn; a page with
 * prose leaves as masked text. 1240 px is A4 at roughly 150 dpi.
 */
export const PDF_PAGE_WIDTH = { min: 600, max: 2400, default: 1240 } as const;

export interface MaskingSettings {
  /** Off unless somebody said on. No implicit switch, per §7. */
  enabled: boolean;
  terms: readonly string[];
  /** Which detected entity types are replaced. Every key is present after resolution. */
  types: Readonly<Record<MaskableEntityType, boolean>>;
  /**
   * Cover the whole seal on a picture, not just the PII spans detected inside it.
   *
   * A seal is a layout object whose text is often curved and unreadable; detecting its text
   * would leave the rest of the stamp visible. `true` is the safe default. Turning it off
   * keeps only the PII spans, at the cost of leaving unrecognized seal text in the picture.
   */
  seal: boolean;
  /**
   * Keep raw audio off cloud routes while masking is on.
   *
   * Audio cannot be masked: cloud speech recognition and a remote omni model receive the original
   * sound, including anything said in it. On by default; turning it off is the explicit choice that
   * lets those routes run while text and pictures stay masked.
   */
  audioFiltering: boolean;
  /** Rasterised page width in pixels, read only for pages that have no text layer. */
  pdfPageWidth: number;
}

export type MaskingSettingsInput = {
  enabled?: boolean;
  /**
   * Per-term overrides: display value → enabled.
   *
   * The record is merged per term across layers, so a project can disable one workspace
   * term without dropping the rest of the inherited list. A legacy `string[]` means every
   * listed term is enabled.
   */
  terms?: TermOverrides | readonly string[];
  /** Per-type switches. Missing means enabled; a project overrides one type at a time. */
  types?: TypeOverrides;
  /** Whole-seal coverage. Missing inherits; `false` leaves only PII spans. */
  seal?: boolean;
  /** Raw audio may leave for cloud ASR / a remote omni model. Missing inherits; default on. */
  audioFiltering?: boolean;
  pdfPageWidth?: number;
};

/** One layer's per-term overrides. `false` is a term this layer switches off. */
export type TermOverrides = Readonly<Record<string, boolean>>;

/** One layer's per-type switches. `false` means "send this kind as typed". */
export type TypeOverrides = Readonly<Partial<Record<MaskableEntityType, boolean>>>;

/** The key two spellings of one term share: NFKC plus case folding. */
export function canonicalTerm(value: string): string {
  return value.trim().normalize('NFKC').toLowerCase();
}

export interface SettingsIssue {
  field: keyof MaskingSettings;
  reason:
    | 'wrong-type'
    | 'too-short'
    | 'too-long'
    | 'too-many'
    | 'out-of-range';
  detail?: string;
}

export interface NormalizedSettings {
  settings: MaskingSettings;
  issues: SettingsIssue[];
}

const ALL_TYPES_ENABLED = Object.fromEntries(
  MASKABLE_ENTITY_TYPES.map((type) => [type, true]),
) as Record<MaskableEntityType, boolean>;

export const DEFAULT_MASKING_SETTINGS: MaskingSettings = {
  enabled: false,
  terms: [],
  types: ALL_TYPES_ENABLED,
  seal: true,
  audioFiltering: true,
  pdfPageWidth: PDF_PAGE_WIDTH.default,
};

/** Caps exist so a settings page cannot store something the pipeline then chokes on. */
export const LIMITS = {
  terms: 500,
  termLength: 100,
} as const;

/**
 * One layer's terms, validated and folded so two spellings of the same term are one entry.
 * `false` is preserved: it is how a project disables a workspace term.
 */
function normalizeTermOverrides(input: unknown, issues: SettingsIssue[]): Record<string, boolean> {
  if (input === undefined) return {};
  const out: Record<string, boolean> = {};
  const seen = new Set<string>();
  let overflowed = false;

  const add = (raw: unknown, enabled: boolean) => {
    if (typeof raw !== 'string') {
      issues.push({ field: 'terms', reason: 'wrong-type', detail: String(raw) });
      return;
    }
    const term = raw.trim();
    if (!term) return;
    if (term.length > LIMITS.termLength) {
      issues.push({ field: 'terms', reason: 'too-long', detail: term.slice(0, 24) });
      return;
    }
    const key = canonicalTerm(term);
    if (seen.has(key)) return;
    if (Object.keys(out).length >= LIMITS.terms) {
      if (!overflowed) {
        issues.push({ field: 'terms', reason: 'too-many' });
        overflowed = true;
      }
      return;
    }
    seen.add(key);
    out[term] = enabled;
  };

  if (Array.isArray(input)) {
    // Legacy shape: every listed term was enabled.
    for (const term of input) add(term, true);
    return out;
  }
  if (typeof input !== 'object' || input === null) {
    issues.push({ field: 'terms', reason: 'wrong-type' });
    return out;
  }
  for (const [value, enabled] of Object.entries(input as Record<string, unknown>)) {
    if (typeof enabled !== 'boolean') {
      issues.push({ field: 'terms', reason: 'wrong-type', detail: value });
      add(value, true);
      continue;
    }
    add(value, enabled);
  }
  return out;
}

/** A layer's terms as a record, without validating: used while resolving layers. */
function readTermRecord(input: MaskingSettingsInput['terms']): Record<string, boolean> {
  if (!input) return {};
  if (Array.isArray(input)) return Object.fromEntries(input.map((term) => [term, true]));
  return { ...(input as TermOverrides) };
}

/** One layer's type switches, validated. Unknown keys are ignored. */
function normalizeTypeOverrides(input: unknown, issues: SettingsIssue[]): TypeOverrides {
  if (input === undefined) return {};
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    issues.push({ field: 'types', reason: 'wrong-type' });
    return {};
  }
  const out: Partial<Record<MaskableEntityType, boolean>> = {};
  for (const type of MASKABLE_ENTITY_TYPES) {
    const value = (input as Record<string, unknown>)[type];
    if (value === undefined) continue;
    if (typeof value !== 'boolean') {
      issues.push({ field: 'types', reason: 'wrong-type', detail: type });
      continue;
    }
    out[type] = value;
  }
  return out;
}

/** The full map a runtime uses: every type present, missing means enabled. */
function resolvedTypes(input: unknown, issues: SettingsIssue[]): Record<MaskableEntityType, boolean> {
  const overrides = normalizeTypeOverrides(input, issues);
  return Object.fromEntries(
    MASKABLE_ENTITY_TYPES.map((type) => [type, overrides[type] ?? true]),
  ) as Record<MaskableEntityType, boolean>;
}

/** One layer, validated. Anything unrecognized falls back to the safe default. */
export function normalizeMaskingSettings(input: unknown): NormalizedSettings {
  const issues: SettingsIssue[] = [];
  if (input === undefined || input === null) return { settings: DEFAULT_MASKING_SETTINGS, issues };
  if (typeof input !== 'object' || Array.isArray(input)) {
    issues.push({ field: 'enabled', reason: 'wrong-type' });
    return { settings: DEFAULT_MASKING_SETTINGS, issues };
  }

  const raw = input as Record<string, unknown>;
  const enabled = typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_MASKING_SETTINGS.enabled;
  if (raw.enabled !== undefined && typeof raw.enabled !== 'boolean') {
    issues.push({ field: 'enabled', reason: 'wrong-type' });
  }
  const seal = typeof raw.seal === 'boolean' ? raw.seal : DEFAULT_MASKING_SETTINGS.seal;
  if (raw.seal !== undefined && typeof raw.seal !== 'boolean') {
    issues.push({ field: 'seal', reason: 'wrong-type' });
  }
  const audioFiltering =
    typeof raw.audioFiltering === 'boolean'
      ? raw.audioFiltering
      : DEFAULT_MASKING_SETTINGS.audioFiltering;
  if (raw.audioFiltering !== undefined && typeof raw.audioFiltering !== 'boolean') {
    issues.push({ field: 'audioFiltering', reason: 'wrong-type' });
  }
  // Clamped rather than refused: a stored 3000 is a typo, not a reason to stop masking.
  const wanted =
    typeof raw.pdfPageWidth === 'number' && Number.isFinite(raw.pdfPageWidth)
      ? Math.round(raw.pdfPageWidth)
      : PDF_PAGE_WIDTH.default;
  const pdfPageWidth = Math.min(PDF_PAGE_WIDTH.max, Math.max(PDF_PAGE_WIDTH.min, wanted));
  if (raw.pdfPageWidth !== undefined && pdfPageWidth !== raw.pdfPageWidth) {
    issues.push({ field: 'pdfPageWidth', reason: 'out-of-range', detail: String(raw.pdfPageWidth) });
  }

  const termOverrides = normalizeTermOverrides(raw.terms, issues);
  const terms = Object.entries(termOverrides)
    .filter(([, on]) => on)
    .map(([value]) => value);
  // Report terms the detector itself would refuse (a one-character CJK term), even
  // though they stay in the list: the settings page has to be able to explain it.
  for (const rejected of termsDetector(terms).rejected) {
    issues.push({ field: 'terms', reason: 'too-short', detail: rejected.term });
  }

  return {
    settings: {
      enabled,
      terms,
      types: resolvedTypes(raw.types, issues),
      seal,
      audioFiltering,
      pdfPageWidth,
    },
    issues,
  };
}

/**
 * Validate one stored layer without filling defaults: what the caller sent is what is stored.
 * `false` term entries are preserved so a project can disable one workspace term.
 */
export function normalizeMaskingOverride(input: unknown): { settings: MaskingSettingsInput; issues: SettingsIssue[] } {
  const issues: SettingsIssue[] = [];
  const settings: MaskingSettingsInput = {};
  if (input === undefined || input === null) return { settings, issues };
  if (typeof input !== 'object' || Array.isArray(input)) {
    issues.push({ field: 'enabled', reason: 'wrong-type' });
    return { settings, issues };
  }
  const raw = input as Record<string, unknown>;

  if (raw.enabled !== undefined) {
    if (typeof raw.enabled === 'boolean') settings.enabled = raw.enabled;
    else issues.push({ field: 'enabled', reason: 'wrong-type' });
  }

  if (raw.terms !== undefined) {
    const terms = normalizeTermOverrides(raw.terms, issues);
    if (Object.keys(terms).length > 0) settings.terms = terms;
  }

  if (raw.types !== undefined) {
    const types = normalizeTypeOverrides(raw.types, issues);
    if (Object.keys(types).length > 0) settings.types = types;
  }

  if (raw.seal !== undefined) {
    if (typeof raw.seal === 'boolean') settings.seal = raw.seal;
    else issues.push({ field: 'seal', reason: 'wrong-type' });
  }

  if (raw.audioFiltering !== undefined) {
    if (typeof raw.audioFiltering === 'boolean') settings.audioFiltering = raw.audioFiltering;
    else issues.push({ field: 'audioFiltering', reason: 'wrong-type' });
  }

  if (raw.pdfPageWidth !== undefined) {
    if (typeof raw.pdfPageWidth === 'number' && Number.isFinite(raw.pdfPageWidth)) {
      const wanted = Math.round(raw.pdfPageWidth);
      const clamped = Math.min(PDF_PAGE_WIDTH.max, Math.max(PDF_PAGE_WIDTH.min, wanted));
      if (clamped !== wanted) {
        issues.push({ field: 'pdfPageWidth', reason: 'out-of-range', detail: String(raw.pdfPageWidth) });
      }
      settings.pdfPageWidth = clamped;
    } else {
      issues.push({ field: 'pdfPageWidth', reason: 'wrong-type' });
    }
  }

  return { settings, issues };
}

export type SettingsLayer = 'session' | 'project' | 'workspace' | 'global';

export interface SettingsLayers {
  session?: MaskingSettingsInput;
  project?: MaskingSettingsInput;
  workspace?: MaskingSettingsInput;
  global?: MaskingSettingsInput;
}

const ORDER: readonly SettingsLayer[] = ['session', 'project', 'workspace', 'global'];

/**
 * Resolve the four layers **per field**, and **per term** for the custom list.
 *
 * A session that only flips `enabled` still inherits the workspace's term list; a project
 * that disables one term keeps the rest of that list; a project that switches off one
 * entity type leaves the other types alone; and a layer that does not mention
 * `pdfPageWidth` cannot silently reset it to the default.
 */
export function resolveMaskingSettings(layers: SettingsLayers): NormalizedSettings & {
  from: Partial<Record<keyof MaskingSettings, SettingsLayer>>;
  termFrom: Record<string, SettingsLayer>;
} {
  const issues: SettingsIssue[] = [];
  const resolved: Record<string, unknown> = {};
  const from: Partial<Record<keyof MaskingSettings, SettingsLayer>> = {};
  const termFrom: Record<string, SettingsLayer> = {};

  // Whole-value fields: the nearest layer that mentions one decides it.
  for (const layer of ORDER) {
    const input = layers[layer];
    if (!input) continue;
    for (const field of ['enabled', 'seal', 'audioFiltering', 'pdfPageWidth'] as const) {
      if (input[field] === undefined) continue;
      if (resolved[field] !== undefined) continue; // an earlier layer already decided
      resolved[field] = input[field];
      from[field] = layer;
    }
  }

  // Terms: nearest layer wins per term, so one override does not drop the inherited list.
  const decisions = new Map<string, { value: string; enabled: boolean }>();
  for (const layer of ORDER) {
    const input = layers[layer];
    if (!input?.terms) continue;
    for (const [value, enabled] of Object.entries(readTermRecord(input.terms))) {
      const key = canonicalTerm(value);
      if (decisions.has(key)) continue;
      const term = value.trim();
      decisions.set(key, { value: term, enabled });
      termFrom[term] = layer;
      from.terms ??= layer;
    }
  }
  resolved.terms = [...decisions.values()]
    .filter((entry) => entry.enabled)
    .map((entry) => entry.value);

  // Types: nearest layer wins per type; the final normalize fills the rest with `true`.
  const typeDecisions: Partial<Record<MaskableEntityType, boolean>> = {};
  for (const layer of ORDER) {
    const input = layers[layer];
    if (!input?.types) continue;
    for (const type of MASKABLE_ENTITY_TYPES) {
      if (input.types[type] === undefined) continue;
      if (typeDecisions[type] !== undefined) continue;
      typeDecisions[type] = input.types[type];
      from.types ??= layer;
    }
  }
  resolved.types = typeDecisions;

  const normalized = normalizeMaskingSettings(resolved);
  return { ...normalized, issues: [...issues, ...normalized.issues], from, termFrom };
}
