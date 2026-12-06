/**
 * Turning a masked transcript back into the one the person wrote.
 *
 * The opposite of masking is not "detect and un-detect" — it is a dictionary lookup, and the
 * dictionary is the map that was kept while masking was on. Everything that can be resolved is
 * resolved; anything the map does not know stays a placeholder and is counted, because a count is
 * the only honest report: the value is gone, and pretending otherwise would be worse than saying
 * so.
 *
 * This is why the map is the one thing that cannot be thrown away. A masked picture can be
 * recomputed from its pixels; a masked name cannot be recomputed from anything.
 */
import { unmaskText } from './mask.ts';
import { restoreValues } from './restore.ts';
import type { MaskMap } from './types.ts';

/** The fields that masking rewrites, in any message-shaped object. */
export interface MaskableFields {
  content?: string;
  toolResult?: string;
  toolIntent?: string;
  toolInput?: Record<string, unknown>;
  /** Attachment display names are prose; their paths are the app's index and stay literal. */
  attachments?: Array<{ name?: string }>;
}

const PLACEHOLDER = /⟦[A-Z]{2,4}(?:-[A-Z0-9]+)?⟧/g;

export function countPlaceholders(fields: MaskableFields): number {
  const count = (text: string | undefined): number => (text ? (text.match(PLACEHOLDER) ?? []).length : 0);
  return (
    count(fields.content) +
    count(fields.toolResult) +
    count(fields.toolIntent) +
    (fields.toolInput ? count(JSON.stringify(fields.toolInput)) : 0) +
    (fields.attachments ? fields.attachments.reduce((sum, a) => sum + count(a.name), 0) : 0)
  );
}

export interface RestoredTranscript<T extends MaskableFields> {
  messages: T[];
  /** Messages whose text changed, i.e. that carried at least one placeholder. */
  restored: number;
  /** Placeholders the map could not resolve, left exactly as they were. */
  unresolved: number;
}

export function restoreTranscript<T extends MaskableFields>(messages: readonly T[], map: MaskMap): RestoredTranscript<T> {
  let restored = 0;
  let unresolved = 0;
  const out = messages.map((message) => {
    const next: T = { ...message };
    if (next.content) next.content = unmaskText(next.content, map).text;
    if (next.toolResult) next.toolResult = unmaskText(next.toolResult, map).text;
    if (next.toolIntent) next.toolIntent = unmaskText(next.toolIntent, map).text;
    if (next.toolInput) next.toolInput = restoreValues(next.toolInput, map).value;
    if (next.attachments) {
      next.attachments = next.attachments.map((attachment) =>
        attachment.name ? { ...attachment, name: unmaskText(attachment.name, map).text } : attachment,
      );
    }

    const left = countPlaceholders(next);
    unresolved += left;
    if (left !== countPlaceholders(message)) restored += 1;
    return next;
  });
  return { messages: out, restored, unresolved };
}
