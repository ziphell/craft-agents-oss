/**
 * Rewrite the strings inside a parsed request body.
 *
 * Two rules, and they are different on purpose (design §5 "结构安全"):
 *
 * - **Protocol envelope**: parse, walk the string leaves, skip the keys that
 *   describe the protocol (`type`, `role`, `tool_use_id`, …), and let
 *   `JSON.stringify` handle escaping. Never string-replace the raw JSON: it can
 *   hit syntax, hit a bare scalar, and it has to re-implement `\\` escaping.
 * - **Tool payload**: no skipping. There `name` is just a field.
 */
import { PROTOCOL_SKIP_KEYS } from './types.ts';

export interface WalkOptions {
  /** Keys whose values are left untouched entirely. */
  skipKeys?: ReadonlySet<string>;
  /** Also skip values below this depth (0 = the root object's own strings). */
  maxDepth?: number;
}

/**
 * Apply `fn` to every string leaf, returning a new value. Objects are rebuilt
 * rather than mutated, so callers keep their original body intact.
 */
export function mapStrings<T>(value: T, fn: (s: string) => string, options: WalkOptions = {}): T {
  const skip = options.skipKeys ?? PROTOCOL_SKIP_KEYS;
  const maxDepth = options.maxDepth ?? Number.POSITIVE_INFINITY;

  const walk = (node: unknown, key: string, depth: number): unknown => {
    if (typeof node === 'string') {
      if (depth > maxDepth || skip.has(key)) return node;
      return fn(node);
    }
    if (Array.isArray(node)) return node.map((item) => walk(item, key, depth + 1));
    if (node && typeof node === 'object') {
      if (depth > maxDepth) return node;
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        out[k] = walk(v, k, depth + 1);
      }
      return out;
    }
    return node;
  };

  return walk(value, '', 0) as T;
}

/**
 * Every string leaf as `{ path, value }`, in document order.
 *
 * Useful for a "what would be sent" preview without rebuilding the body.
 */
export function collectStrings(
  value: unknown,
  options: WalkOptions = {},
): Array<{ path: string; value: string }> {
  const skip = options.skipKeys ?? PROTOCOL_SKIP_KEYS;
  const out: Array<{ path: string; value: string }> = [];

  const walk = (node: unknown, path: string, key: string, depth: number): void => {
    if (typeof node === 'string') {
      if (!skip.has(key)) out.push({ path, value: node });
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((item, i) => walk(item, `${path}[${i}]`, key, depth + 1));
      return;
    }
    if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        walk(v, path ? `${path}.${k}` : k, k, depth + 1);
      }
    }
  };

  walk(value, '', '', 0);
  return out;
}
