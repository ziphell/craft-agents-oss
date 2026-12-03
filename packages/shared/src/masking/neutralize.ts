/**
 * Bringing a stored transcript under masking, without re-deciding anything.
 *
 * The message array is walked as data — `mapStrings` rebuilds it instead of mutating —
 * so the same pass reaches every place a value can hide:
 *
 * - `content` strings and text blocks (user and assistant alike);
 * - `tool_use.input` (a path, a command, a JSON argument);
 * - `tool_result.content` (stdout, filenames, error messages).
 *
 * Protocol keys are skipped by `walk.ts`'s own rule, which is the right boundary: `role`,
 * `type` and `tool_use_id` are structure, and rewriting them breaks the request.
 */
import { PROTOCOL_SKIP_KEYS } from './types.ts';
import { mapStrings, type WalkOptions } from './walk.ts';
import { addReport, emptyReport, replaceKnownValues, type NeutralizeReport, type ReplaceOptions } from './replace.ts';
import type { MaskMap } from './types.ts';

export interface NeutralizeOptions extends ReplaceOptions {
  /** Defaults to the protocol keys plus the byte and URL fields below. */
  walk?: WalkOptions;
}

/**
 * Keys whose value is bytes, never prose.
 *
 * Base64 lives in named fields — `image.source.data`, `input_audio.data`, `file.file_data`,
 * a provider's `b64_json` — so the rewrite skips them by key. A URL is not one of these:
 * it is a string like any other, and leaving it out of this set means a name inside a link
 * is still reachable, which is the safer side of the trade.
 *
 * Cost: a *text* field literally named `data` is not rewritten. That is the cheaper
 * mistake — a missed replacement shows up in the report, a corrupted picture shows up as a
 * model that cannot see.
 */
export const BYTE_KEYS: ReadonlySet<string> = new Set(['data', 'file_data', 'b64_json', 'base64', 'bytes', 'blob']);

const DEFAULT_SKIP: ReadonlySet<string> = new Set([...PROTOCOL_SKIP_KEYS, ...BYTE_KEYS]);

export interface NeutralizeResult<T> {
  messages: T;
  report: NeutralizeReport;
}

/**
 * Replace every known value in every string leaf of `messages`.
 *
 * Idempotent: values already inside `⟦…⟧` are left alone, so running the upgrade twice
 * (the retry path after a failed write) produces the same bytes.
 */
export function neutralizeMessages<T>(messages: T, map: MaskMap, options: NeutralizeOptions = {}): NeutralizeResult<T> {
  const report = emptyReport();
  const replaceOptions: ReplaceOptions = {
    ...(options.minLength !== undefined ? { minLength: options.minLength } : {}),
    ...(options.maxReplacements !== undefined ? { maxReplacements: options.maxReplacements } : {}),
  };

  const rewritten = mapStrings(
    messages,
    (text) => {
      const result = replaceKnownValues(text, map, replaceOptions);
      addReport(report, result);
      return result.text;
    },
    options.walk ?? { skipKeys: DEFAULT_SKIP },
  );

  return { messages: rewritten, report };
}

/** One string, for callers that already know what they are rewriting. */
export { replaceKnownValues } from './replace.ts';
