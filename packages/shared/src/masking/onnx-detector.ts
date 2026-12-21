/**
 * The model layer: a 12.3M Chinese encoder that finds person, organisation and
 * address spans. Weights and provenance live in research/pii-masking/models.
 *
 * Kept out of `index.ts` on purpose. It pulls two native modules
 * (`onnxruntime-node`, `@anush008/tokenizers`), and nothing that renders should
 * ever load it — only the main process does, at the construction points.
 *
 * Chunking happens here rather than in `detectChunked`, because the limit is
 * tokens, not characters: the encoder was trained at 128 and is run at 250.
 */
import { availableParallelism, cpus } from 'node:os';
import { chunkRanges, type DetectOptions, type Detector } from './detect.ts';
import { resolvePiiModelDir } from './model-dir.ts';
import type { EntityType, Span } from './types.ts';
import { createAbortError, throwIfAborted } from './abort.ts';

/** The head's classes, in the order the model was exported with. */
export const MODEL_LABELS = [
  'O',
  'B-person', 'I-person', 'E-person', 'S-person',
  'B-address', 'I-address', 'E-address', 'S-address',
  'B-organization', 'I-organization', 'E-organization', 'S-organization',
] as const;

const TYPE_BY_LABEL: Record<string, EntityType> = {
  person: 'PER',
  organization: 'ORG',
  address: 'ADR',
};

/** Logical cores of this machine, for callers that do not pass one. */
function logicalCores(): number {
  return typeof availableParallelism === 'function' ? availableParallelism() : cpus().length;
}

/**
 * Default intra-op threads for the model session.
 *
 * Masking runs inside the main process, next to everything the app needs to stay responsive.
 * Four threads (the runtime default we used to ask for) put a whole 4-core laptop or a 25%
 * slice of a 16-core one under constant load while a long transcript masks. One thread per
 * four logical cores, capped at two, keeps that slice small; a chunk-heavy pass takes roughly
 * 1.3–1.8x longer, which the larger chunk cache absorbs for repeated text.
 *
 * Note: the model is Chinese-trained but still tags English names/organisations, so every
 * non-empty chunk goes through it — there is no language shortcut.
 */
export function defaultDetectorThreads(cores: number = logicalCores()): number {
  return Math.min(2, Math.max(1, Math.floor(cores / 4)));
}

export interface TokenizerLike {
  encode(text: string): Promise<{
    getIds(): ArrayLike<number | bigint>;
    getOffsets(): Array<[number, number]>;
  }>;
}

export interface OrtLike {
  InferenceSession: {
    create(path: string, options?: Record<string, unknown>): Promise<{
      run(feeds: Record<string, unknown>): Promise<Record<string, { data: ArrayLike<number>; dims: readonly number[] }>>;
    }>;
  };
  Tensor: new (type: string, data: BigInt64Array, dims: number[]) => unknown;
}

/**
 * Where a packaged app keeps its copy of the runtime.
 *
 * The app already ships `onnxruntime-node` 1.31.1 inside `resources/cli-tools` (the OCR
 * tool pulls it in). Adding a second 66 MB copy to `app/node_modules` just so a bare
 * `import('onnxruntime-node')` resolves is not worth it, so the loader tries normal
 * resolution first and then these candidates.
 *
 * Both layouts are listed because the packaged tree puts cli-tools under `app/resources`
 * on Windows and Linux and directly under `resources` on macOS.
 */
function ortCandidates(): string[] {
  const override = process.env.CRAFT_ONNXRUNTIME_DIR?.trim();
  const resources = (process as { resourcesPath?: string }).resourcesPath ?? '';
  const roots = [resources, resources ? `${resources}/app` : ''].filter(Boolean);
  const candidates = roots.map((root) => `${root}/resources/cli-tools/dist/node_modules/onnxruntime-node`);
  return [override, ...candidates].filter((p): p is string => Boolean(p));
}

/**
 * Load the ONNX runtime: injected, then normal resolution, then the packaged copy.
 *
 * A runtime that cannot be found is thrown, never degraded away — the caller decides
 * whether "no model layer" is acceptable, and the design says it usually is not.
 */
async function loadOrt(explicit: OrtLike | undefined): Promise<OrtLike> {
  if (explicit) return explicit;
  const failures: string[] = [];
  try {
    return (await import('onnxruntime-node')) as unknown as OrtLike;
  } catch (error) {
    failures.push((error as Error).message);
  }
  const { pathToFileURL } = await import('node:url');
  for (const dir of ortCandidates()) {
    try {
      const loaded = (await import(pathToFileURL(`${dir}/dist/index.js`).href)) as unknown as OrtLike;
      if (loaded?.InferenceSession) return loaded;
      failures.push(`${dir}: loaded but exposes no InferenceSession`);
    } catch (error) {
      failures.push(`${dir}: ${(error as Error).message}`);
    }
  }
  throw new Error(`onnxruntime-node is not available, so the model layer cannot run. Tried: ${failures.join('; ')}`);
}

export interface OnnxDetectorOptions {
  /**
   * Directory holding `model_int8.onnx` and `tokenizer.json`. Omitted means
   * `resolvePiiModelDir()` — the packaged copy, then the checkout.
   */
  modelDir?: string;
  /** Injected in tests; loaded lazily otherwise. */
  ort?: OrtLike;
  tokenizer?: TokenizerLike;
  /** Intra-op threads for the session. Default: `defaultDetectorThreads()` (1–2). */
  threads?: number;
  /**
   * Tokens per forward pass.
   *
   * 128 — the length the encoder was trained at. Measured on the committed
   * weights: a name at the tail of a chunk is found up to ~125 characters and
   * lost from ~166. The model does not generalise past its trained window, so a
   * larger budget buys nothing and costs recall.
   */
  maxTokens?: number;
  /**
   * How many decoded chunks to remember, keyed by their exact text.
   *
   * Correctness is unchanged — the model is deterministic, so the same chunk always decodes
   * to the same spans — and this is where most of the time goes: a conversation re-sends the
   * same system prompt every turn, and the overlap between chunks makes the same text appear
   * more than once within a single call. `0` disables it.
   *
   * 4096 chunks (~0.5 MB of text) is sized to keep a whole system prompt plus the newest
   * messages resident across turns; 512 was evicted by one long prompt and re-ran the prompt
   * every turn.
   */
  chunkCacheSize?: number;
  /** Characters per chunk. Chinese runs ~1 token per character, so this stays under the cap. */
  chunkSize?: number;
  /** Characters of the next chunk repeated at the end, so a name on a boundary survives. */
  overlap?: number;
  minScore?: number;
}

/** Softmax over the 13 logits of one token, returning (argmax, probability). */
function argmaxWithProbability(row: ArrayLike<number>, offset: number, size: number): [number, number] {
  let best = 0;
  let bestValue = -Infinity;
  for (let i = 0; i < size; i += 1) {
    const value = row[offset + i] as number;
    if (value > bestValue) {
      bestValue = value;
      best = i;
    }
  }
  let total = 0;
  for (let i = 0; i < size; i += 1) total += Math.exp((row[offset + i] as number) - bestValue);
  return [best, total > 0 ? 1 / total : 0];
}

/**
 * BIOES → spans.
 *
 * Tokens with `start === end` are the special tokens, and an offset that steps
 * backwards would splice two pieces of the same word together; both are skipped.
 */
function decode(
  labels: readonly number[],
  offsets: Array<[number, number]>,
  probabilities: readonly number[],
  limit: number,
): Array<{ start: number; end: number; type: EntityType; score: number }> {
  const out: Array<{ start: number; end: number; type: EntityType; score: number }> = [];
  let open: { start: number; end: number; type: EntityType; score: number } | null = null;
  let lastEnd = -1;

  const flush = (): void => {
    if (open && open.end > open.start) out.push(open);
    open = null;
  };

  for (let i = 0; i < labels.length && i < limit; i += 1) {
    const [start, end] = offsets[i]!;
    if (start === end || start < lastEnd) continue;
    lastEnd = end;

    const label = MODEL_LABELS[labels[i]!] ?? 'O';
    if (label === 'O') {
      flush();
      continue;
    }
    const prefix = label.slice(0, 1);
    const type = TYPE_BY_LABEL[label.slice(2)]!;
    const score = probabilities[i] ?? 0;

    if (prefix === 'B' || prefix === 'S' || !open || open.type !== type) {
      flush();
      open = { start, end, type, score };
    } else {
      open.end = end;
      open.score = Math.min(open.score, score);
    }
    if (prefix === 'E' || prefix === 'S') flush();
  }
  flush();
  return out;
}

/**
 * Build the detector. The session is created once and reused: loading costs
 * ~160 ms, and masking runs on every turn.
 */
export async function createOnnxDetector(options: OnnxDetectorOptions): Promise<Detector> {
  const { join } = await import('node:path');
  const ort = await loadOrt(options.ort);
  const modelDir = resolvePiiModelDir(options.modelDir);

  let tokenizer = options.tokenizer;
  if (!tokenizer) {
    const { Tokenizer } = await import('@anush008/tokenizers');
    tokenizer = Tokenizer.fromFile(join(modelDir, 'tokenizer.json')) as unknown as TokenizerLike;
  }

  const session = await ort.InferenceSession.create(join(modelDir, 'model_int8.onnx'), {
    intraOpNumThreads: options.threads ?? defaultDetectorThreads(),
  });

  // Chunk → spans *relative to the chunk*. Reused across calls and across the overlapping
  // tail of a neighbouring chunk, which is the same text and therefore the same answer.
  const cacheLimit = options.chunkCacheSize ?? 4096;
  const chunkCache = new Map<string, Span[]>();
  const cacheGet = (key: string): Span[] | undefined => {
    const hit = chunkCache.get(key);
    if (hit) {
      // Refresh recency: Map preserves insertion order, so re-inserting moves it to the end.
      chunkCache.delete(key);
      chunkCache.set(key, hit);
    }
    return hit;
  };
  const cacheSet = (key: string, value: Span[]): void => {
    if (cacheLimit <= 0) return;
    chunkCache.set(key, value);
    while (chunkCache.size > cacheLimit) {
      const oldest = chunkCache.keys().next().value;
      if (oldest === undefined) break;
      chunkCache.delete(oldest);
    }
  };

  const maxTokens = options.maxTokens ?? 128;
  const chunkSize = options.chunkSize ?? 120;
  const overlap = options.overlap ?? 24;
  const minScore = options.minScore ?? 0;

  /**
   * Where to cut a chunk that is over budget: the last sentence boundary near the
   * middle, so a name is not sliced in half. Falls back to the midpoint for text
   * with no punctuation at all.
   */
  const SENTENCE_END = new Set(['。', '！', '？', '；', '.', '!', '?', ';', '\n']);
  const splitPoint = (text: string, from: number, to: number): number => {
    const middle = from + Math.floor((to - from) / 2);
    for (let back = middle; back > from; back -= 1) {
      if (SENTENCE_END.has(text[back - 1] ?? '')) return back;
    }
    for (let ahead = middle; ahead < to; ahead += 1) {
      if (SENTENCE_END.has(text[ahead] ?? '')) return ahead + 1;
    }
    return middle;
  };

  const detectNow = async (text: string, signal?: AbortSignal): Promise<Span[]> => {
    const spans: Span[] = [];
    const seen = new Set<string>();
    // Each range carries a tail of the next chunk, so an entity that straddles a
    // boundary is seen whole at least once.
    const pending: Array<[number, number]> = chunkRanges(text, chunkSize).map(
      ([from, to]) => [from, Math.min(text.length, to + overlap)] as [number, number],
    );

    // A chunk is only kept once it fits the token budget. Characters and tokens
    // are not the same unit — 400 characters of Chinese is ~410 tokens, so a
    // character-sized chunk would silently lose its tail.
    while (pending.length > 0) {
      // Cancellation is honoured between chunks: a chunk is a few milliseconds of inference,
      // so the caller waits at most one of them after aborting.
      throwIfAborted(signal);
      const [from, to] = pending.pop()!;
      const chunk = text.slice(from, to);
      if (!chunk.trim()) continue;

      const cached = cacheGet(chunk);
      if (cached) {
        for (const span of cached) {
          const key = `${span.start + from}:${span.end + from}`;
          if (seen.has(key)) continue;
          seen.add(key);
          spans.push({ ...span, start: span.start + from, end: span.end + from });
        }
        continue;
      }

      const encoding = await tokenizer!.encode(chunk);
      const rawIds = Array.from(encoding.getIds());
      const offsets = encoding.getOffsets();
      if (rawIds.length > maxTokens && to - from > 1) {
        const cut = splitPoint(text, from, to);
        pending.push([from, cut], [cut, to]);
        continue;
      }
      const limit = Math.min(rawIds.length, maxTokens);
      if (limit === 0) continue;

      throwIfAborted(signal);
      const ids = BigInt64Array.from(rawIds.slice(0, limit).map((id) => BigInt(id)));
      const mask = BigInt64Array.from(new Array(limit).fill(1n));
      const output = await session.run({
        input_ids: new ort.Tensor('int64', ids, [1, limit]),
        attention_mask: new ort.Tensor('int64', mask, [1, limit]),
      });

      const logits = Object.values(output)[0]!;
      const width = MODEL_LABELS.length;
      const labels: number[] = [];
      const probabilities: number[] = [];
      for (let i = 0; i < limit; i += 1) {
        const [label, probability] = argmaxWithProbability(logits.data, i * width, width);
        labels.push(label);
        probabilities.push(probability);
      }

      const decoded: Span[] = [];
      for (const span of decode(labels, offsets, probabilities, limit)) {
        if (span.score < minScore) continue;
        decoded.push(span);
        // The overlap can surface the same span twice; the key is exact because
        // the same characters always decode to the same offsets.
        const key = `${span.start + from}:${span.end + from}`;
        if (seen.has(key)) continue;
        seen.add(key);
        spans.push({
          start: span.start + from,
          end: span.end + from,
          type: span.type,
          score: span.score,
        });
      }
      cacheSet(chunk, decoded);
    }

    return spans.sort((a, b) => a.start - b.start);
  };

  // One detection at a time per detector: every caller (prompt masking, persist masking, a
  // background transcript upgrade, several sessions) shares this one ONNX session, and
  // overlapping runs only time-slice the same threads and slow each other down. Queuing them
  // keeps per-call latency predictable and the thread pool busy on one piece of work.
  let detectChain: Promise<void> = Promise.resolve();

  return {
    detect(text: string, options?: DetectOptions): Promise<Span[]> {
      const signal = options?.signal;
      if (signal?.aborted) return Promise.reject(createAbortError(signal.reason));
      const run = detectChain.then(() => {
        // Skip the work entirely when the abort arrived while this call waited its turn.
        throwIfAborted(signal);
        return detectNow(text, signal);
      });
      // The chain must survive a rejected call so later detections still run.
      detectChain = run.then(() => undefined, () => undefined);
      return run;
    },
  };
}
