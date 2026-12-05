/**
 * Put real values back into a tool call's arguments.
 *
 * The model only ever saw placeholders, so a path or command it wrote is a placeholder
 * too. The tool must receive the real value — but the SDK transcript keeps the placeholder
 * (PreToolUse's `updatedInput` is execution-only), which is what keeps a restored value out
 * of the model's history.
 *
 * No key is skipped: `input.name` in a tool payload is content, not protocol.
 */
import { unmaskText } from './mask.ts';
import type { MaskMap } from './types.ts';
import { mapStrings } from './walk.ts';

export interface RestoreResult<T> {
  value: T;
  /** Placeholders the map does not know — invented or mangled by the model. */
  unknown: string[];
  /** Placeholders whose type was rewritten; the id still resolves them. */
  typeMismatch: string[];
}

export function restoreValues<T>(value: T, map: MaskMap): RestoreResult<T> {
  const unknown = new Set<string>();
  const typeMismatch = new Set<string>();

  const restored = mapStrings(
    value,
    (text) => {
      const result = unmaskText(text, map);
      for (const item of result.unknown) unknown.add(item);
      for (const item of result.typeMismatch) typeMismatch.add(item);
      return result.text;
    },
    { skipKeys: new Set() },
  );

  return { value: restored, unknown: [...unknown], typeMismatch: [...typeMismatch] };
}
