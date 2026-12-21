/**
 * Detection.
 *
 * Two layers, deliberately separate:
 *
 * - **Regex** owns the structured types (phone, email, id card, bank card,
 *   secrets). Deterministic, no model, no false positives worth arguing about.
 * - **A model** would own names, organisations and addresses. It is not wired in
 *   yet: `onnxruntime-node` is not a dependency of this package, and the 12.3 MB
 *   int8 weights live in research/pii-masking. `Detector` is the seam.
 *
 * `detectChunked` exists already because the offset arithmetic is where a
 * detector silently loses (or shifts) an entity, and that is worth pinning down
 * before any model is involved.
 */
import type { EntityType, Span } from './types.ts';

/** Options a caller may pass down to a detector for one `detect` call. */
export interface DetectOptions {
  /** Fired when the caller no longer needs the result; loops should stop between chunks. */
  signal?: AbortSignal;
}

export interface Detector {
  detect(text: string, options?: DetectOptions): Span[] | Promise<Span[]>;
}

/** A detector that answers immediately — the regex layer, and test doubles. */
export interface SyncDetector extends Detector {
  detect(text: string): Span[];
}

interface RegexRule {
  type: EntityType;
  pattern: RegExp;
}

/** Ordered: the first rule to claim a range wins, so id numbers beat bank cards. */
const REGEX_RULES: readonly RegexRule[] = [
  // 17 digits + a check character.
  { type: 'IDN', pattern: /(?<!\d)\d{17}[\dXx](?!\d)/g },
  { type: 'EML', pattern: /[A-Za-z0-9_.+\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)+/g },
  // Mobile, or a landline with an area code.
  { type: 'PHN', pattern: /(?<!\d)(?:1[3-9]\d{9}|0\d{2,3}-\d{7,8})(?!\d)/g },
  // `password: …`, `token: …`, `密钥=…` — the value, not the word before it.
  {
    type: 'PWD',
    pattern:
      /(?:(?:password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key|密码|口令|密钥|令牌)\s*[:=：]\s*)([^\s,;"'）)]{6,})/gi,
  },
  // 16–19 digits that pass Luhn; anything else that long is a reference number.
  { type: 'BNK', pattern: /(?<!\d)\d{16,19}(?!\d)/g },
];

export function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let digit = digits.charCodeAt(digits.length - 1 - i) - 48;
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

/** A plausible birth date inside the id, which is what separates it from a long number. */
export function plausibleIdCard(id: string): boolean {
  const year = Number(id.slice(6, 10));
  const month = Number(id.slice(10, 12));
  const day = Number(id.slice(12, 14));
  return year >= 1900 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31;
}

/**
 * The structured layer. Claims ranges in rule order; a later rule cannot take a
 * range an earlier one already holds.
 */
export const regexDetector: SyncDetector = {
  detect(text: string): Span[] {
    const taken: Array<[number, number]> = [];
    const spans: Span[] = [];
    const free = (s: number, e: number): boolean =>
      !taken.some(([a, b]) => s < b && a < e);

    for (const rule of REGEX_RULES) {
      for (const match of text.matchAll(rule.pattern)) {
        if (match.index === undefined) continue;
        // A capturing group (the secret value) narrows the span to the value.
        const value = match[1] ?? match[0];
        const start = match.index + match[0].lastIndexOf(value);
        const end = start + value.length;
        if (!free(start, end)) continue;

        if (rule.type === 'BNK' && !luhn(value)) continue;
        if (rule.type === 'IDN' && !plausibleIdCard(value)) continue;

        taken.push([start, end]);
        spans.push({ start, end, type: rule.type, score: 1 });
      }
    }
    return spans.sort((a, b) => a.start - b.start);
  },
};

/**
 * Split text into ranges the detector will see one at a time.
 *
 * Newlines first, then a hard split: a chunk boundary that lands inside an
 * entity is the one thing that silently loses it, so chunks stay small and the
 * caller keeps them under the model's token limit.
 */
export function chunkRanges(text: string, size = 400): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let pos = 0;
  for (const line of text.split('\n')) {
    const start = pos;
    const end = pos + line.length;
    pos = end + 1;
    let i = start;
    while (i < end) {
      const j = Math.min(i + size, end);
      out.push([i, j]);
      i = j;
    }
  }
  return out;
}

/**
 * Run a detector over chunks and shift what it reports back into whole-text
 * offsets. Detectors work in chunk coordinates; forgetting the shift is how a
 * masked name ends up over the wrong characters.
 */
export async function detectChunked(
  text: string,
  detector: Detector,
  size = 400,
): Promise<Span[]> {
  const spans: Span[] = [];
  for (const [start, end] of chunkRanges(text, size)) {
    const chunk = text.slice(start, end);
    if (!chunk.trim()) continue;
    for (const span of await detector.detect(chunk)) {
      const s = span.start + start;
      const e = span.end + start;
      if (e <= text.length && e > s) {
        spans.push({ ...span, start: s, end: e });
      }
    }
  }
  return spans.sort((a, b) => a.start - b.start);
}

/** Convenience: every detector, run in order, deduplicated by range. */
export async function detectAll(text: string, detectors: readonly Detector[]): Promise<Span[]> {
  const out: Span[] = [];
  const seen = new Set<string>();
  for (const detector of detectors) {
    for (const span of await detector.detect(text)) {
      const key = `${span.start}:${span.end}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(span);
    }
  }
  return out.sort((a, b) => a.start - b.start);
}
