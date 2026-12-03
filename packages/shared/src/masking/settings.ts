/**
 * The shape a user's masking settings arrive in, and the checks before they are used.
 *
 * Everything here is about **refusing**, because the input is a settings file that a
 * person edits by hand: a regex that does not compile, a one-character term, a type
 * that is not a type, a list with ten thousand entries. None of those should reach the
 * pipeline, and none of them should fail silently either — each one comes back in
 * `issues` with enough detail for a settings panel to point at the row that is wrong.
 *
 * Precedence is the one the design already fixed (§7): `session → project → workspace →
 * global`, resolved **per field**, so a session that only turns masking on still gets
 * the workspace's term list. A missing field is `undefined`, never `false`; that is what
 * makes "not specified" distinguishable from "switched off".
 */
import { termsDetector } from './terms.ts';
import { patternDetector, type CustomPattern } from './patterns.ts';
import type { EntityType } from './types.ts';

export type ImageMaskStyleSetting = 'fill' | 'placeholder';

/**
 * How a PDF is handed over while masking is on.
 *
 * `text` is the default: extract the pages' text, mask the text, lose the layout. `image`
 * keeps the layout at the cost of tokens — every page becomes a rasterised page that has
 * to be masked itself.
 */
export type PdfMaskMode = 'text' | 'image';

export const PDF_PAGE_WIDTH = { min: 600, max: 2400, default: 1240 } as const;

export interface MaskingSettings {
  /** Off unless somebody said on. No implicit switch, per §7. */
  enabled: boolean;
  terms: readonly string[];
  patterns: readonly CustomPattern[];
  /** What a picture is replaced with: a block, or the placeholder written in its place. */
  imageStyle: ImageMaskStyleSetting;
  /**
   * Whether a tool's `description` is masked with the full detector stack.
   *
   * A grey area on purpose: the description teaches the model *how* to use a tool, and a term
   * list containing a common word can turn it into placeholders. The tool's name and schema are
   * never touched, so the call still works — what is lost is the prose. Defaults to `true`,
   * because a description is still text leaving the machine.
   */
  maskToolDescriptions: boolean;
  /** PDF: its text or its page images. Same switch, one decision. */
  pdf: PdfMaskMode;
  /** Rasterised page width in pixels; read only when `pdf: 'image'` (A4 ≈ 1240 at 150 dpi). */
  pdfPageWidth: number;
}

export type MaskingSettingsInput = Partial<{
  enabled: boolean;
  terms: readonly string[];
  patterns: readonly CustomPattern[];
  imageStyle: ImageMaskStyleSetting;
  maskToolDescriptions: boolean;
  pdf: PdfMaskMode;
  pdfPageWidth: number;
}>;

export interface SettingsIssue {
  field: keyof MaskingSettings;
  reason:
    | 'wrong-type'
    | 'too-short'
    | 'too-long'
    | 'too-many'
    | 'out-of-range'
    | 'invalid-regex'
    | 'unknown-type'
    | 'unknown-flag';
  detail?: string;
}

export interface NormalizedSettings {
  settings: MaskingSettings;
  issues: SettingsIssue[];
}

export const DEFAULT_MASKING_SETTINGS: MaskingSettings = {
  enabled: false,
  terms: [],
  patterns: [],
  imageStyle: 'fill',
  maskToolDescriptions: true,
  pdf: 'text',
  pdfPageWidth: PDF_PAGE_WIDTH.default,
};

/** Caps exist so a settings page cannot store something the pipeline then chokes on. */
export const LIMITS = {
  terms: 500,
  termLength: 100,
  patterns: 50,
  patternLength: 300,
} as const;

const ENTITY_TYPES: readonly EntityType[] = ['PER', 'ORG', 'ADR', 'PHN', 'EML', 'IDN', 'BNK', 'PWD', 'TRM'];
const isEntityType = (value: unknown): value is EntityType =>
  typeof value === 'string' && (ENTITY_TYPES as readonly string[]).includes(value);

/** Only `i` changes meaning for a mask; `g`/`d` are added by the detector. */
const ALLOWED_FLAGS = /^[imsu]*$/;

function normalizeTerms(input: unknown, issues: SettingsIssue[]): string[] {
  if (input === undefined) return [];
  if (!Array.isArray(input)) {
    issues.push({ field: 'terms', reason: 'wrong-type' });
    return [];
  }
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of input) {
    if (typeof raw !== 'string') {
      issues.push({ field: 'terms', reason: 'wrong-type', detail: String(raw) });
      continue;
    }
    const term = raw.trim();
    if (term.length > LIMITS.termLength) {
      issues.push({ field: 'terms', reason: 'too-long', detail: term.slice(0, 24) });
      continue;
    }
    const key = term.toLowerCase();
    if (seen.has(key)) continue;
    // Length is the one rule that cannot be relaxed: a one-character CJK term masks
    // every sentence containing it.
    seen.add(key);
    out.push(term);
  }
  if (out.length > LIMITS.terms) {
    issues.push({ field: 'terms', reason: 'too-many', detail: `${out.length} > ${LIMITS.terms}` });
    return out.slice(0, LIMITS.terms);
  }
  return out;
}

function normalizePatterns(input: unknown, issues: SettingsIssue[]): CustomPattern[] {
  if (input === undefined) return [];
  if (!Array.isArray(input)) {
    issues.push({ field: 'patterns', reason: 'wrong-type' });
    return [];
  }
  const out: CustomPattern[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') {
      issues.push({ field: 'patterns', reason: 'wrong-type', detail: String(raw) });
      continue;
    }
    const candidate = raw as Record<string, unknown>;
    const pattern = typeof candidate.pattern === 'string' ? candidate.pattern.trim() : '';
    if (!pattern) {
      issues.push({ field: 'patterns', reason: 'wrong-type' });
      continue;
    }
    if (pattern.length > LIMITS.patternLength) {
      issues.push({ field: 'patterns', reason: 'too-long', detail: pattern.slice(0, 24) });
      continue;
    }
    const flags = typeof candidate.flags === 'string' ? candidate.flags : '';
    if (!ALLOWED_FLAGS.test(flags)) {
      issues.push({ field: 'patterns', reason: 'unknown-flag', detail: flags });
      continue;
    }
    if (candidate.type !== undefined && !isEntityType(candidate.type)) {
      issues.push({ field: 'patterns', reason: 'unknown-type', detail: String(candidate.type) });
      continue;
    }
    const spec: CustomPattern = {
      pattern,
      ...(flags ? { flags } : {}),
      ...(candidate.type ? { type: candidate.type as EntityType } : {}),
      ...(typeof candidate.label === 'string' ? { label: candidate.label.slice(0, 60) } : {}),
    };
    // Compiling here is the difference between "saved" and "works": a settings page
    // that stores a broken regex has stored a lie.
    const probe = patternDetector([spec]);
    if (probe.rejected.length > 0) {
      issues.push({ field: 'patterns', reason: 'invalid-regex', detail: pattern.slice(0, 40) });
      continue;
    }
    out.push(spec);
  }
  if (out.length > LIMITS.patterns) {
    issues.push({ field: 'patterns', reason: 'too-many', detail: `${out.length} > ${LIMITS.patterns}` });
    return out.slice(0, LIMITS.patterns);
  }
  return out;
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
  const imageStyle: ImageMaskStyleSetting =
    raw.imageStyle === 'fill' || raw.imageStyle === 'placeholder'
      ? raw.imageStyle
      : DEFAULT_MASKING_SETTINGS.imageStyle;
  if (raw.imageStyle !== undefined && imageStyle !== raw.imageStyle) {
    issues.push({ field: 'imageStyle', reason: 'wrong-type', detail: String(raw.imageStyle) });
  }

  const maskToolDescriptions =
    typeof raw.maskToolDescriptions === 'boolean'
      ? raw.maskToolDescriptions
      : DEFAULT_MASKING_SETTINGS.maskToolDescriptions;
  if (raw.maskToolDescriptions !== undefined && typeof raw.maskToolDescriptions !== 'boolean') {
    issues.push({ field: 'maskToolDescriptions', reason: 'wrong-type' });
  }

  const pdf: PdfMaskMode = raw.pdf === 'image' || raw.pdf === 'text' ? raw.pdf : DEFAULT_MASKING_SETTINGS.pdf;
  if (raw.pdf !== undefined && pdf !== raw.pdf) {
    issues.push({ field: 'pdf', reason: 'wrong-type', detail: String(raw.pdf) });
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

  const terms = normalizeTerms(raw.terms, issues);
  // Report terms the detector itself would refuse (a one-character CJK term), even
  // though they stay in the list: the settings page has to be able to explain it.
  for (const rejected of termsDetector(terms).rejected) {
    issues.push({ field: 'terms', reason: 'too-short', detail: rejected.term });
  }

  return {
    settings: {
      enabled,
      terms,
      patterns: normalizePatterns(raw.patterns, issues),
      imageStyle,
      maskToolDescriptions,
      pdf,
      pdfPageWidth,
    },
    issues,
  };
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
 * Resolve the four layers **per field**.
 *
 * A session that only flips `enabled` still inherits the workspace's term list, and a
 * layer that does not mention `imageStyle` cannot silently reset it to the default.
 */
export function resolveMaskingSettings(layers: SettingsLayers): NormalizedSettings & { from: Partial<Record<keyof MaskingSettings, SettingsLayer>> } {
  const issues: SettingsIssue[] = [];
  const resolved: Record<string, unknown> = {};
  const from: Partial<Record<keyof MaskingSettings, SettingsLayer>> = {};

  for (const layer of ORDER) {
    const input = layers[layer];
    if (!input) continue;
    for (const field of [
      'enabled',
      'terms',
      'patterns',
      'imageStyle',
      'maskToolDescriptions',
      'pdf',
      'pdfPageWidth',
    ] as const) {
      if (input[field] === undefined) continue;
      if (resolved[field] !== undefined) continue; // an earlier layer already decided
      resolved[field] = input[field];
      from[field] = layer;
    }
  }

  const normalized = normalizeMaskingSettings(resolved);
  return { ...normalized, issues: [...issues, ...normalized.issues], from };
}
