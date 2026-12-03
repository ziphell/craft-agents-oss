/**
 * Request-side masking.
 *
 * The app keeps plaintext; the model only ever sees `⟦PER-7QX2⟧`; tool arguments
 * are restored for execution and never for the transcript. Design and the rules
 * behind them: docs/design/pii-masking-design.md.
 *
 * Nothing here touches the agent or the network — that wiring comes at P1.
 */
export type { EntityType, MaskEntries, MaskEntry, MaskMap, Span } from './types.ts';
export { PLACEHOLDER_SOURCE, PROTOCOL_SKIP_KEYS, placeholder, placeholderPattern } from './types.ts';

export { allocateId, DEFAULT_ID_LENGTH, deriveId } from './ids.ts';

export { containsPlaceholder, maskText, unmaskText, type MaskResult, type UnmaskResult } from './mask.ts';

export { collectStrings, mapStrings, type WalkOptions } from './walk.ts';

export {
  chunkRanges,
  detectAll,
  detectChunked,
  luhn,
  plausibleIdCard,
  regexDetector,
  type Detector,
  type SyncDetector,
} from './detect.ts';

export { aesGcmCodec, MASK_MAP_FILENAME, MaskStore, type MaskCodec } from './store.ts';

export {
  defaultLayers,
  inspectForLeaks,
  maskForRequest,
  type MaskPipelineOptions,
  type MaskPipelineResult,
} from './pipeline.ts';

export {
  composeDetectors,
  detectWithLayers,
  type DetectorLayer,
  type DroppedSpan,
  type LayerResult,
} from './compose.ts';

export {
  DEFAULT_MASKING_SETTINGS,
  LIMITS as MASKING_LIMITS,
  normalizeMaskingSettings,
  resolveMaskingSettings,
  type ImageMaskStyleSetting,
  type MaskingSettings,
  type MaskingSettingsInput,
  type NormalizedSettings,
  type SettingsIssue,
  type SettingsLayer,
  type SettingsLayers,
} from './settings.ts';

export { maskingCodec } from './codec.ts';

export { MaskingRuntime, type MaskingRuntimeOptions } from './runtime.ts';

export { pickModelDir, piiModelCandidates, resolvePiiModelDir } from './model-dir.ts';

export {
  isMaskedRequest,
  MASK_REFUSED,
  MaskingError,
  maskPayload,
  unwrapMasked,
  type MaskedRequest,
  PROSE_KEYS,
  type MaskPayloadResult,
  type MaskingFailureCode,
  type PayloadMaskOptions,
  type PayloadMaskReport,
} from './payload.ts';

export { isPayload, payloadRanges, proseRanges, type Range } from './prose.ts';

export {
  neutralizeMessages,
  type NeutralizeOptions,
  type NeutralizeResult,
} from './neutralize.ts';

export {
  addReport,
  emptyReport,
  replaceKnownValues,
  type NeutralizeReport,
  type ReplaceOptions,
  type ReplaceResult,
} from './replace.ts';

export {
  patternDetector,
  type CustomPattern,
  type PatternDetector,
  type RejectedPattern,
} from './patterns.ts';

export { termsDetector, type RejectedTerm, type TermDetector, type TermDetectorOptions } from './terms.ts';

export { createOnnxDetector, MODEL_LABELS, type OnnxDetectorOptions } from './onnx-detector.ts';

export {
  appendAudit,
  asMaskedBody,
  auditFiles,
  dayStamp,
  DEFAULT_MAX_TOTAL_BYTES,
  DEFAULT_RETENTION_DAYS,
  newAuditRequestId,
  pruneAudit,
  verifyAuditDir,
  verifyAuditFile,
  type AuditConfig,
  type AuditEvent,
  type AuditLeakSuspect,
  type AuditLine,
  type AuditOptions,
  type AuditRequest,
  type AuditRestore,
  type AuditSpan,
  type AuditVerification,
  type MaskedBody,
} from './audit.ts';

export {
  maskImage,
  type ImageBox,
  type ImageMaskOptions,
  type ImageMaskRegion,
  type ImageMaskResult,
  type ImageMaskStyle,
} from './image.ts';
