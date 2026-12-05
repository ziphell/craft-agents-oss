/**
 * What actually left the machine, stored without keeping fifty copies of the context.
 *
 * An agent loop re-sends the same prefix every turn, so the bodies form an
 * append-only sequence and the honest encoding of that is a **prefix share**: the
 * first body of a day is stored whole, every later one as `(base, keep, append)`
 * where `base[0..keep)` is the previous body. Reconstruction is exact — a slice and
 * a concat, not a similarity match — and every entry carries the sha256 of the whole
 * body, so a wrong reconstruction is an error rather than a plausible-looking lie.
 *
 * Two shapes are deliberate:
 *
 * - **One chain per UTC day, and a day always starts whole.** Pruning is per day, so
 *   a delta can never point at a body that was deleted: the failure mode where a
 *   log still exists but reconstructs to garbage is designed out rather than
 *   avoided by ordering.
 * - **Bodies live outside the index** (`bodies/<id>.zst`): one body can be megabytes
 *   of base64, while an index line has to stay greppable. The text a turn added
 *   rides in the index, so "which turn mentioned this" is a plain `rg`; full-body
 *   search is `grepTrace`, which reconstructs.
 */
import { appendFile, mkdir, readFile, readdir, stat, unlink, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
// zstd is a hard requirement, not an optimization we degrade away from. Electron 39's Node and
// the Bun server both sit above Node 22.15, where `node:zlib` gained zstd.
import { constants, zstdCompressSync, zstdDecompressSync } from 'node:zlib';
import { dirname, join } from 'node:path';

if (typeof zstdCompressSync !== 'function' || typeof zstdDecompressSync !== 'function') {
  throw new Error(
    `trace-store requires Node's built-in zstd (Node >= 22.15 / Bun >= 1.3.14); this runtime is ${process.version}. ` +
      'Upgrade the runtime instead of silently writing a trace with no bodies.',
  );
}

/**
 * Level 6 on real trace bodies matches or slightly beats gzip 6, while the write stays off the
 * request's critical path. The default level 3 was measurably larger than gzip on JSON payloads.
 */
const ZSTD_LEVEL = 6;
const compress = (buf: Buffer): Buffer =>
  zstdCompressSync(buf, { params: { [constants.ZSTD_c_compressionLevel]: ZSTD_LEVEL } });

export interface TraceStoreOptions {
  /** `sessions/<id>/llm` — the log lives and dies with the session. */
  dir: string;
  /** Store a whole body at least this often, on top of the day boundary. */
  checkpointEvery?: number;
  /** Below this, compressing a fragment costs more than it saves. */
  compressMinBytes?: number;
  enabled?: boolean;
  now?: () => Date;
  /** Use this entry id instead of minting one, so a reply can pair before the write lands. */
  id?: string;
  /**
   * Whether the body came out of masking. `false` skips the residual scan: an unmasked request
   * has nothing to count, and scanning the whole conversation is not free.
   */
  masked?: boolean;
}

export interface TraceMeta {
  model?: string;
  url?: string;
  backend?: string;
  /** Provider-reported cache hit; a drop to 0 means the prefix moved. */
  cacheRead?: number;
  /** The text this turn added, so the index alone can answer content searches. */
  addedText?: string;
  /** How many placeholders the model will read, by type. Request-side only. */
  placeholders?: Record<string, number>;
  /** Structured values still visible in the outbound text. Expected 0. */
  residual?: number;
  /** Which kinds survived, for the ones that are not 0. */
  residualTypes?: Record<string, number>;
  /** On a tool entry: the call it belongs to, and how it ended. */
  toolName?: string;
  toolUseId?: string;
  toolStatus?: 'ok' | 'error' | 'interrupted';
  toolMs?: number;
  /** On an egress entry: which surface the tool call left through. */
  egressTarget?: 'file' | 'mcp' | 'llm' | 'web';
}

export interface TraceEntry extends TraceMeta {
  /** `request` (default), `response`, a `tool` execution, or a tool's `egress`. */
  kind?: 'request' | 'response' | 'tool' | 'egress';
  /** On a response: the `id` of the request it answers. */
  for?: string;
  /** On a response: how the stream ended, and what it cost. */
  response?: TraceResponseMeta;
  id: string;
  ts: string;
  seq: number;
  /** UTC day of the index file this entry lives in. */
  day: string;
  /** Size of the whole body, before sharing. */
  bytes: number;
  sha256: string;
  /** True when this entry's fragment is the whole body. */
  full: boolean;
  /** For a delta: the entry whose body this one extends. */
  base?: string;
  /** For a delta: how many bytes of the base are kept. */
  keep?: number;
  /** Bytes on disk for the fragment (compressed when it was worth it). */
  storedBytes: number;
}

export const DEFAULT_CHECKPOINT_EVERY = 25;
export const DEFAULT_COMPRESS_MIN_BYTES = 4096;
/** No age limit by default: the trace lives in the session directory and dies with it. */
export const DEFAULT_TRACE_RETENTION_DAYS = 0;
/** A guard against a runaway loop, not a budget: 500 MB is weeks of ordinary use. */
export const DEFAULT_TRACE_MAX_TOTAL_BYTES = 500 * 1024 * 1024;

const INDEX_FILE = /^(\d{4}-\d{2}-\d{2})\.jsonl$/;
const sha256 = (buf: Buffer): string => createHash('sha256').update(buf).digest('hex');
const dayStamp = (at: Date): string => at.toISOString().slice(0, 10);
const bodyPath = (dir: string, id: string): string => join(dir, 'bodies', `${id}.zst`);

/** zstd frame magic, `28 B5 2F FD`. A fragment below the compression threshold stays raw. */
const ZSTD_MAGIC = 0xfd2fb528;
const isZstd = (raw: Buffer): boolean => raw.length >= 4 && raw.readUInt32LE(0) === ZSTD_MAGIC;
const decode = (raw: Buffer): Buffer => (isZstd(raw) ? zstdDecompressSync(raw) : raw);

interface CachedIndexFile {
  mtimeMs: number;
  size: number;
  entries: TraceEntry[];
}

const MAX_CACHED_INDEX_FILES = 64;
const MAX_CACHED_BODIES = 2;
const MAX_CACHED_BODY_BYTES = 12 * 1024 * 1024;

const indexFileCache = new Map<string, CachedIndexFile>();
const bodyCache = new Map<string, { id: string; body: Buffer }>();

/**
 * Parse one day file, reusing the result while its bytes are unchanged.
 *
 * The writer appends to the newest file every turn, so that one re-parses; the older days do
 * not, and a session that spans a week would otherwise re-parse all of them on every read.
 */
async function readIndexFile(path: string): Promise<TraceEntry[]> {
  const info = await stat(path).catch(() => undefined);
  if (!info) return [];
  const cached = indexFileCache.get(path);
  if (cached && cached.mtimeMs === info.mtimeMs && cached.size === info.size) {
    indexFileCache.delete(path);
    indexFileCache.set(path, cached);
    return cached.entries;
  }
  const text = await readFile(path, 'utf8').catch(() => '');
  const entries: TraceEntry[] = [];
  for (const raw of text.split('\n')) {
    if (!raw.trim()) continue;
    try {
      entries.push(JSON.parse(raw) as TraceEntry);
    } catch {
      // a torn last line is a crash, not a reason to lose the day
    }
  }
  indexFileCache.delete(path);
  indexFileCache.set(path, { mtimeMs: info.mtimeMs, size: info.size, entries });
  if (indexFileCache.size > MAX_CACHED_INDEX_FILES) {
    const oldest = indexFileCache.keys().next().value;
    if (oldest) indexFileCache.delete(oldest);
  }
  return entries;
}

async function readIndex(dir: string): Promise<TraceEntry[]> {
  const names = await readdir(dir).catch(() => [] as string[]);
  const out: TraceEntry[] = [];
  for (const name of names.filter((n) => INDEX_FILE.test(n)).sort()) {
    out.push(...(await readIndexFile(join(dir, name))));
  }
  return out.sort((a, b) => (a.day === b.day ? a.seq - b.seq : a.day < b.day ? -1 : 1));
}

/** The previous body is immutable once written; keep the last one per session, briefly. */
function rememberedBody(dir: string, id: string | undefined): Buffer | undefined {
  if (!id) return undefined;
  const cached = bodyCache.get(dir);
  if (cached?.id !== id) return undefined;
  bodyCache.delete(dir);
  bodyCache.set(dir, cached);
  return cached.body;
}

function rememberBody(dir: string, id: string, body: Buffer): void {
  bodyCache.delete(dir);
  if (body.length > MAX_CACHED_BODY_BYTES) return;
  bodyCache.set(dir, { id, body });
  if (bodyCache.size > MAX_CACHED_BODIES) {
    const oldest = bodyCache.keys().next().value;
    if (oldest) bodyCache.delete(oldest);
  }
}

function forgetDir(dir: string): void {
  bodyCache.delete(dir);
  for (const path of [...indexFileCache.keys()]) {
    if (dirname(path) === dir) indexFileCache.delete(path);
  }
}

const writeQueues = new Map<string, Promise<unknown>>();

/**
 * Serialize writes per directory.
 *
 * A request trace is now written after its send (so it is not on the critical path) while the
 * reply can arrive before that write lands. Without a queue the two would read the same index,
 * mint the same `seq`, and append out of order.
 */
function enqueueWrite<T>(dir: string, task: () => Promise<T>): Promise<T> {
  const previous = writeQueues.get(dir) ?? Promise.resolve();
  const run = previous.then(task, task);
  writeQueues.set(dir, run.catch(() => undefined));
  return run;
}

/** Wait for every queued write; tests use this to see a settled directory. */
export async function flushTraceWrites(): Promise<void> {
  await Promise.all([...writeQueues.values()]);
}

/** Longest common prefix, eight bytes at a time so a 30 MB body is not a stall. */
const commonPrefix = (a: Buffer, b: Buffer): number => {
  const limit = Math.min(a.length, b.length);
  let i = 0;
  while (i + 8 <= limit) {
    if (a.readBigUInt64LE(i) !== b.readBigUInt64LE(i)) break;
    i += 8;
  }
  while (i < limit && a[i] === b[i]) i += 1;
  return i;
};

interface Fragment {
  fragment: Buffer;
  full: boolean;
  keep?: number;
  base?: string;
}

/**
 * Decide how this body is stored.
 *
 * A prefix that changed wholesale — compaction, a new date stamp in the system
 * prompt, a different tool list — is not worth encoding as a delta, so the test is
 * on the *retained share*, not on an absolute byte count.
 */
function chooseFragment(
  body: Buffer,
  previous: Buffer | undefined,
  previousId: string | undefined,
  checkpointEvery: number,
  sinceFull: number,
  deltaSinceFull: number,
  fullPayloadSize: number,
): Fragment {
  // `sinceFull` counts the deltas already stored after the last whole body; this one
  // would be number `sinceFull + 1`, so the checkpoint lands exactly every N.
  if (!previous || !previousId || sinceFull + 1 >= checkpointEvery) {
    return { fragment: body, full: true };
  }
  // A chain of deltas must never cost more than the body it reconstructs. This is
  // what keeps a screenshot from being re-copied at every checkpoint: the image
  // enters the prefix once, and every later delta is text.
  if (fullPayloadSize > 0 && deltaSinceFull >= fullPayloadSize) {
    return { fragment: body, full: true };
  }
  const keep = commonPrefix(previous, body);
  if (keep < body.length * 0.5) return { fragment: body, full: true };
  return { fragment: body.subarray(keep), full: false, keep, base: previousId };
}

/** Rebuild one body from its chain; `undefined` when the chain or the hash is broken. */
async function readBody(dir: string, entries: TraceEntry[], id: string): Promise<Buffer | undefined> {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const chain: TraceEntry[] = [];
  let cursor = byId.get(id);
  let guard = 0;
  while (cursor) {
    chain.unshift(cursor);
    if (cursor.full) break;
    if (!cursor.base) return undefined;
    cursor = byId.get(cursor.base);
    guard += 1;
    if (guard > 10_000) return undefined;
  }
  const first = chain[0];
  if (!first?.full) return undefined; // the base was pruned: say so instead of guessing

  let body: Buffer | undefined;
  for (const entry of chain) {
    const raw = await readFile(bodyPath(dir, entry.id)).catch(() => undefined);
    if (!raw) return undefined;
    const fragment = decode(raw);
    body = body === undefined ? fragment : Buffer.concat([body.subarray(0, entry.keep ?? 0), fragment]);
  }

  const last = chain[chain.length - 1]!;
  if (!body || sha256(body) !== last.sha256) return undefined;
  return body;
}

/**
 * Store one outbound body.
 *
 * Returns the index entry, or `undefined` when the log is off or the write failed: a
 * trace must never fail the request it describes.
 */
async function appendTraceNow(
  body: Buffer,
  meta: TraceMeta,
  options: TraceStoreOptions,
): Promise<TraceEntry | undefined> {
  if (options.enabled === false) return undefined;
  const now = (options.now ?? (() => new Date()))();
  const day = dayStamp(now);
  await mkdir(join(options.dir, 'bodies'), { recursive: true }).catch(() => undefined);

  const entries = await readIndex(options.dir);
  const dayEntries = entries.filter((e) => e.day === day);
  // A response, a tool execution or a tool egress is a different shape of body, so none can be
  // a base: the delta chain is requests only.
  const sameDay = dayEntries.filter((e) => e.kind !== 'response' && e.kind !== 'tool' && e.kind !== 'egress');
  const last = sameDay[sameDay.length - 1];

  let sinceFull = 0;
  let deltaSinceFull = 0;
  for (let i = sameDay.length - 1; i >= 0; i -= 1) {
    if (sameDay[i]!.full) break;
    sinceFull += 1;
    deltaSinceFull += sameDay[i]!.storedBytes;
  }

  const minBytes = options.compressMinBytes ?? DEFAULT_COMPRESS_MIN_BYTES;
  // Compress the whole body once; it is reused when this entry turns out to be a checkpoint.
  const compressedFull = body.length >= minBytes ? compress(body) : body;
  const fullPayloadSize = compressedFull.length;

  // Only the previous entry of the same day can be a base: chains never cross a day.
  const previous = last
    ? (rememberedBody(options.dir, last.id) ?? (await readBody(options.dir, entries, last.id)))
    : undefined;
  const { fragment, full, keep, base } = chooseFragment(
    body,
    previous,
    last?.id,
    options.checkpointEvery ?? DEFAULT_CHECKPOINT_EVERY,
    sinceFull,
    deltaSinceFull,
    fullPayloadSize,
  );

  const payload = full ? compressedFull : fragment.length >= minBytes ? compress(fragment) : fragment;

  const entry: TraceEntry = {
    ...meta,
    id: options.id ?? `q_${randomUUID().slice(0, 8)}`,
    ts: now.toISOString(),
    seq: (dayEntries[dayEntries.length - 1]?.seq ?? 0) + 1,
    day,
    bytes: body.length,
    sha256: sha256(body),
    full,
    storedBytes: payload.length,
    ...(base ? { base, keep } : {}),
  };

  try {
    await writeFile(bodyPath(options.dir, entry.id), payload);
    await appendFile(join(options.dir, `${day}.jsonl`), `${JSON.stringify(entry)}\n`, 'utf8');
    rememberBody(options.dir, entry.id, body);
  } catch {
    return undefined;
  }
  return entry;
}

/** Queue one request body; serialized per directory so `seq` and appends stay ordered. */
export function appendTrace(
  body: Buffer,
  meta: TraceMeta,
  options: TraceStoreOptions,
): Promise<TraceEntry | undefined> {
  return enqueueWrite(options.dir, () => appendTraceNow(body, meta, options));
}

export interface TraceResponseMeta {
  /** `ok` means the stream ended with its own terminator; anything else is reported. */
  status?: 'ok' | 'error' | 'truncated';
  stopReason?: string;
  ms?: number;
  /** How many times the provider was asked before this one landed. */
  attempts?: number;
  usage?: { tokIn?: number; tokOut?: number; cacheRead?: number; cacheWrite?: number };
  toolCalls?: number;
  /** Set when a tool call's JSON never parsed: the entry is still recorded. */
  parseErrors?: number;
}

/**
 * Record what the model answered, against the request that asked.
 *
 * The response body is the *assembled* message (what both backends already hand us as
 * a finished object), never the SSE deltas: a trace is for reading and comparing, and
 * a delta stream is a transport detail. It is stored whole — chaining responses would
 * save nothing and would put them in a chain that pruning could orphan.
 */
async function appendResponseNow(
  requestId: string,
  body: Buffer,
  meta: TraceResponseMeta,
  options: TraceStoreOptions,
): Promise<TraceEntry | undefined> {
  if (options.enabled === false) return undefined;
  const now = (options.now ?? (() => new Date()))();
  const day = dayStamp(now);
  await mkdir(join(options.dir, 'bodies'), { recursive: true }).catch(() => undefined);

  const dayEntries = (await readIndex(options.dir)).filter((e) => e.day === day);
  const minBytes = options.compressMinBytes ?? DEFAULT_COMPRESS_MIN_BYTES;
  const payload = body.length >= minBytes ? compress(body) : body;
  const entry: TraceEntry = {
    kind: 'response',
    for: requestId,
    response: meta,
    id: `a_${randomUUID().slice(0, 8)}`,
    ts: now.toISOString(),
    seq: (dayEntries[dayEntries.length - 1]?.seq ?? 0) + 1,
    day,
    bytes: body.length,
    sha256: sha256(body),
    full: true,
    storedBytes: payload.length,
  };

  try {
    await writeFile(bodyPath(options.dir, entry.id), payload);
    await appendFile(join(options.dir, `${day}.jsonl`), `${JSON.stringify(entry)}
`, 'utf8');
  } catch {
    return undefined;
  }
  return entry;
}

/** Queue one response body; serialized per directory with the request it answers. */
export function appendResponse(
  requestId: string,
  body: Buffer,
  meta: TraceResponseMeta,
  options: TraceStoreOptions,
): Promise<TraceEntry | undefined> {
  return enqueueWrite(options.dir, () => appendResponseNow(requestId, body, meta, options));
}

/**
 * Record one tool execution — its result — against the request that asked for it.
 *
 * Written when the tool finishes — or when a stop interrupts it — rather than waiting for the
 * next model request, which a stopped conversation never makes.
 */
async function appendToolNow(
  kind: 'tool' | 'egress',
  idPrefix: string,
  requestId: string | undefined,
  body: Buffer,
  meta: TraceMeta,
  options: TraceStoreOptions,
): Promise<TraceEntry | undefined> {
  if (options.enabled === false) return undefined;
  const now = (options.now ?? (() => new Date()))();
  const day = dayStamp(now);
  await mkdir(join(options.dir, 'bodies'), { recursive: true }).catch(() => undefined);
  const dayEntries = (await readIndex(options.dir)).filter((e) => e.day === day);
  const minBytes = options.compressMinBytes ?? DEFAULT_COMPRESS_MIN_BYTES;
  const payload = body.length >= minBytes ? compress(body) : body;
  const entry: TraceEntry = {
    ...meta,
    kind,
    ...(requestId ? { for: requestId } : {}),
    id: `${idPrefix}_${randomUUID().slice(0, 8)}`,
    ts: now.toISOString(),
    seq: (dayEntries[dayEntries.length - 1]?.seq ?? 0) + 1,
    day,
    bytes: body.length,
    sha256: sha256(body),
    full: true,
    storedBytes: payload.length,
  };

  try {
    await writeFile(bodyPath(options.dir, entry.id), payload);
    await appendFile(join(options.dir, `${day}.jsonl`), `${JSON.stringify(entry)}\n`, 'utf8');
  } catch {
    return undefined;
  }
  return entry;
}

/** Queue one tool execution; it never joins the request delta chain. */
export function appendTool(
  requestId: string | undefined,
  body: Buffer,
  meta: TraceMeta,
  options: TraceStoreOptions,
): Promise<TraceEntry | undefined> {
  return enqueueWrite(options.dir, () => appendToolNow('tool', 't', requestId, body, meta, options));
}

/** Queue one tool egress (what was handed to the tool implementation); also chain-free. */
export function appendEgress(
  requestId: string | undefined,
  body: Buffer,
  meta: TraceMeta,
  options: TraceStoreOptions,
): Promise<TraceEntry | undefined> {
  return enqueueWrite(options.dir, () => appendToolNow('egress', 'e', requestId, body, meta, options));
}

export interface TraceReadResult {
  entry: TraceEntry;
  body: Buffer;
}

export interface TraceListResult {
  entries: TraceEntry[];
  total: number;
}

/**
 * The index alone — newest first, capped.
 *
 * A list is a set of rows, not bodies. Reading it through `readTrace` would decompress and
 * reconstruct every body in the session (megabytes once images are involved) just to fill a
 * preview, and the trace panel asks for the list on a timer. This stays O(index).
 */
export async function listTrace(dir: string, limit = 200): Promise<TraceListResult> {
  const all = await readIndex(dir);
  const cap = Math.max(1, Math.min(500, limit));
  return { entries: all.slice(-cap).reverse(), total: all.length };
}

/** Every entry, oldest first, with its body rebuilt. `id` narrows it to one. */
export async function readTrace(dir: string, options: { id?: string } = {}): Promise<TraceReadResult[]> {
  const entries = await readIndex(dir);
  if (options.id) return only(await readOne(dir, entries, options.id));
  const out: TraceReadResult[] = [];
  let cachedId: string | undefined;
  let cachedBody: Buffer | undefined;

  for (const entry of entries) {
    if (entry.base && entry.base === cachedId && cachedBody) {
      const raw = await readFile(bodyPath(dir, entry.id)).catch(() => undefined);
      if (!raw) continue;
      const body = Buffer.concat([cachedBody.subarray(0, entry.keep ?? 0), decode(raw)]);
      if (sha256(body) !== entry.sha256) continue;
      cachedBody = body;
      cachedId = entry.id;
      out.push({ entry, body });
      continue;
    }
    const body = await readBody(dir, entries, entry.id);
    if (!body) continue;
    cachedBody = body;
    cachedId = entry.id;
    out.push({ entry, body });
  }
  return out;
}

const only = (result: TraceReadResult | undefined): TraceReadResult[] => (result ? [result] : []);

async function readOne(
  dir: string,
  entries: TraceEntry[],
  id: string,
): Promise<TraceReadResult | undefined> {
  const entry = entries.find((e) => e.id === id);
  if (!entry) return undefined;
  const body = await readBody(dir, entries, id);
  return body ? { entry, body } : undefined;
}

export interface TraceHit {
  id: string;
  ts: string;
  model?: string;
  /** Offset of the match in the reconstructed body. */
  at: number;
  snippet: string;
}

/**
 * Search the full bodies rather than the index.
 *
 * This is the price of prefix sharing: an external `rg` only sees the added text, so
 * a search across everything has to reconstruct. It walks the day in order and keeps
 * the last body, so a session of deltas costs one base decompression, not one per
 * entry.
 */
export async function grepTrace(dir: string, pattern: string, options: { limit?: number } = {}): Promise<TraceHit[]> {
  const entries = await readIndex(dir);
  const hits: TraceHit[] = [];
  let heldId: string | undefined;
  let held: Buffer | undefined;

  for (const entry of entries) {
    if (entry.base && entry.base === heldId && held) {
      const raw = await readFile(bodyPath(dir, entry.id)).catch(() => undefined);
      if (!raw) continue;
      const body = Buffer.concat([held.subarray(0, entry.keep ?? 0), decode(raw)]);
      if (sha256(body) !== entry.sha256) continue;
      held = body;
      heldId = entry.id;
    } else {
      const body = await readBody(dir, entries, entry.id);
      if (!body) continue;
      held = body;
      heldId = entry.id;
    }

    const text = held.toString('utf8');
    const at = text.indexOf(pattern);
    if (at < 0) continue;
    hits.push({
      id: entry.id,
      ts: entry.ts,
      model: entry.model,
      at,
      snippet: text.slice(Math.max(0, at - 60), at + 140).replace(/\s+/g, ' '),
    });
    if (options.limit && hits.length >= options.limit) break;
  }
  return hits;
}

/**
 * Delete whole days outside the window, then whole days by size.
 *
 * Whole days only: every day starts with a full body, so no order of deletion can
 * leave a delta orphaned.
 */
export interface SessionUsage {
  entries: number;
  days: number;
  bytes: number;
}

/** What this session's trace is using, for the settings panel or a CLI. */
export async function sessionUsage(dir: string): Promise<SessionUsage> {
  const entries = await readIndex(dir);
  let bytes = 0;
  for (const entry of entries) {
    bytes += (await stat(bodyPath(dir, entry.id)).catch(() => ({ size: 0 }))).size;
  }
  const names = await readdir(dir).catch(() => [] as string[]);
  const indexBytes = (
    await Promise.all(names.filter((n) => INDEX_FILE.test(n)).map((n) => stat(join(dir, n)).catch(() => ({ size: 0 }))))
  ).reduce((sum, info) => sum + info.size, 0);
  return { entries: entries.length, days: new Set(entries.map((e) => e.day)).size, bytes: bytes + indexBytes };
}

/**
 * Delete whole days, oldest first.
 *
 * Whole days only, and only ever through this function: every day starts with a full
 * body, so a day is the smallest thing that can be removed without leaving a delta
 * pointing at bytes that are gone. Deleting `bodies/<id>.zst` by hand does not fail
 * loudly — it makes one entry permanently unreadable, which is the one outcome this
 * store must not produce.
 *
 * `keepDays` counts the most recent days to keep (`1` = today only, `0` = everything).
 * `maxBytes` is the runaway guard, applied after the age rule.
 */
async function pruneSessionNow(
  dir: string,
  options: { keepDays?: number; maxBytes?: number; now?: () => Date } = {},
): Promise<{ deletedDays: string[]; usage: SessionUsage }> {
  const keepDays = options.keepDays ?? 0;
  const maxBytes = options.maxBytes ?? DEFAULT_TRACE_MAX_TOTAL_BYTES;
  const now = (options.now ?? (() => new Date()))();

  const cutoff = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  cutoff.setUTCDate(cutoff.getUTCDate() - Math.max(0, keepDays - 1));
  const oldestKept = dayStamp(cutoff);

  const entries = await readIndex(dir);
  const days = [...new Set(entries.map((e) => e.day))].sort();
  const deletedDays: string[] = [];

  const entriesOf = (day: string): TraceEntry[] => entries.filter((e) => e.day === day);
  const sizeOfDay = async (day: string): Promise<number> => {
    let total = 0;
    for (const entry of entriesOf(day)) {
      total += (await stat(bodyPath(dir, entry.id)).catch(() => ({ size: 0 }))).size;
    }
    return total;
  };
  const dropDay = async (day: string): Promise<void> => {
    for (const entry of entriesOf(day)) {
      await unlink(bodyPath(dir, entry.id)).catch(() => undefined);
      // Pre-zstd leftovers: never read, but clearing a day should not leave them behind.
      await unlink(join(dir, 'bodies', `${entry.id}.gz`)).catch(() => undefined);
    }
    await unlink(join(dir, `${day}.jsonl`)).catch(() => undefined);
    deletedDays.push(day);
  };

  if (keepDays > 0) {
    for (const day of days) if (day < oldestKept) await dropDay(day);
  }

  if (maxBytes > 0) {
    const kept = days.filter((d) => !deletedDays.includes(d));
    let total = 0;
    for (const day of kept) total += await sizeOfDay(day);
    for (const day of kept) {
      if (total <= maxBytes) break;
      total -= await sizeOfDay(day);
      await dropDay(day);
    }
  }

  const usage = await sessionUsage(dir);
  forgetDir(dir);
  return { deletedDays, usage };
}

/** Queue a prune behind any pending write, so it never deletes a body mid-append. */
export function pruneSession(
  dir: string,
  options: { keepDays?: number; maxBytes?: number; now?: () => Date } = {},
): Promise<{ deletedDays: string[]; usage: SessionUsage }> {
  return enqueueWrite(dir, () => pruneSessionNow(dir, options));
}
