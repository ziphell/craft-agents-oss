/**
 * The audit log: what left this machine, one JSON line at a time.
 *
 * Shape of it, and why:
 *
 * - **One file per UTC day** (`2026-12-03.jsonl`). Retention is a delete, not a
 *   rewrite: dropping a day is `unlink`, so pruning can never lose a line that was
 *   being appended. That is the whole reason it is not one growing file with a
 *   size rotation.
 * - **Default retention is one day** (`retentionDays: 1` = today; yesterday is
 *   dropped). The log is for answering "what did we just send", not for keeping a
 *   history of somebody's documents.
 * - **No values, ever.** A request records the *masked* body's sha256 and size;
 *   `MaskedBody` is a brand only `maskText` can produce, so passing the
 *   pre-mask text to `append` is a type error rather than a review comment.
 * - **Hash chained within a day.** Each line carries `seq` and `prev` — the sha256
 *   of the previous line exactly as written. A file whose chain breaks has been
 *   edited. Chains do not cross files: a pruned day would otherwise leave the next
 *   day's first line pointing at something that no longer exists.
 *
 * Writes are fire-and-forget in spirit: a failed append is reported, never thrown
 * into the caller's request path.
 */
import { appendFile, mkdir, open, readdir, readFile, stat, unlink } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';

/**
 * Text that only the masking path can hand out.
 *
 * `MaskedBody` is a `string` at runtime, so every existing call site keeps working;
 * the brand exists so `append` can refuse plaintext at compile time.
 */
export type MaskedBody = string & { readonly __maskedBody: unique symbol };

/** The one place a value becomes a `MaskedBody`. `maskText().text` is the usual source. */
export function asMaskedBody(text: string): MaskedBody {
  return text as MaskedBody;
}

export type AuditKind = 'request' | 'span' | 'restore' | 'leak-suspect' | 'config';

export interface AuditRequest {
  kind: 'request';
  /** Caller-chosen id; span/restore/leak lines point at it. */
  id: string;
  sessionId: string;
  turn?: number;
  backend?: string;
  connection?: string;
  model?: string;
  masking: {
    on: boolean;
    style?: 'fill' | 'placeholder';
    spans: number;
    byType?: Record<string, number>;
    byDetector?: Record<string, number>;
    /** Image regions that had to become blocks because a placeholder did not fit. */
    fellBack?: number;
  };
  body: {
    bytes: number;
    sha256: string;
    /** Only when the caller wants the masked body kept: it must be a `MaskedBody`. */
    masked?: MaskedBody;
    blocks?: Record<string, number>;
  };
  response?: {
    status: number;
    ms: number;
    tokIn?: number;
    tokOut?: number;
    cacheRead?: number;
  };
}

export interface AuditSpan {
  kind: 'span';
  request: string;
  /** Placeholder id, never the value. */
  id: string;
  type: string;
  len: number;
  detector: string;
  score?: number;
}

export interface AuditRestore {
  kind: 'restore';
  request: string;
  tool: string;
  /** How many placeholders were turned back into values for execution. */
  count: number;
}

export interface AuditLeakSuspect {
  kind: 'leak-suspect';
  request: string;
  reason: string;
  count: number;
}

export interface AuditConfig {
  kind: 'config';
  masking: boolean;
  imageStyle?: 'fill' | 'placeholder';
  /** sha256 of the term list, so a change is visible without keeping the terms. */
  termsDigest?: string;
}

export type AuditEvent = AuditRequest | AuditSpan | AuditRestore | AuditLeakSuspect | AuditConfig;

/** An event as written: the caller's fields plus the chain. */
export type AuditLine = AuditEvent & {
  seq: number;
  ts: string;
  /** sha256 of the previous line, or null on the first line of a file. */
  prev: string | null;
};

export interface AuditOptions {
  /** Directory holding the per-day files. */
  dir: string;
  /** Days kept, counting today. `1` keeps today only; `0` keeps nothing. */
  retentionDays?: number;
  /** Hard cap across files, applied after retention. 0 disables the cap. */
  maxTotalBytes?: number;
  /** `off` means no writes and no pruning — the switch, not the delete. */
  enabled?: boolean;
  now?: () => Date;
}

export const DEFAULT_RETENTION_DAYS = 1;
export const DEFAULT_MAX_TOTAL_BYTES = 200 * 1024 * 1024;

const DAY_FILE = /^(\d{4}-\d{2}-\d{2})(?:\.(\d+))?\.jsonl$/;

const sha256 = (input: string | Buffer): string => createHash('sha256').update(input).digest('hex');

/** UTC date, because a file name that jumps by time zone is a file name nobody can sort. */
export function dayStamp(at: Date): string {
  return at.toISOString().slice(0, 10);
}

const startOfUtcDay = (at: Date): Date =>
  new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));

/** The last line of a file, read from the tail so a large day is not loaded whole. */
async function lastLine(file: string): Promise<{ text: string; line: AuditLine } | undefined> {
  const info = await stat(file).catch(() => undefined);
  if (!info || info.size === 0) return undefined;
  const handle = await open(file, 'r');
  try {
    const window = Math.min(info.size, 64 * 1024);
    const buffer = Buffer.alloc(window);
    await handle.read(buffer, 0, window, info.size - window);
    const text = buffer.toString('utf8').replace(/\n$/, '');
    const at = text.lastIndexOf('\n');
    const tail = at >= 0 ? text.slice(at + 1) : text;
    try {
      return { text: tail, line: JSON.parse(tail) as AuditLine };
    } catch {
      return undefined;
    }
  } finally {
    await handle.close();
  }
}

/** Files of the log, oldest first, with their day and roll index. */
export async function auditFiles(dir: string): Promise<Array<{ file: string; day: string; roll: number }>> {
  const names = await readdir(dir).catch(() => [] as string[]);
  const out: Array<{ file: string; day: string; roll: number }> = [];
  for (const name of names) {
    const match = DAY_FILE.exec(name);
    if (!match) continue;
    out.push({ file: join(dir, name), day: match[1]!, roll: Number(match[2] ?? 0) });
  }
  return out.sort((a, b) => (a.day === b.day ? a.roll - b.roll : a.day < b.day ? -1 : 1));
}

/**
 * Delete days outside the retention window, then trim by total size.
 *
 * The size cap exists even when the user asks for `forever`: a log that fills the
 * disk is a worse failure than a log that forgot last month.
 */
export async function pruneAudit(options: AuditOptions): Promise<{ deleted: string[]; bytes: number }> {
  const retentionDays = options.retentionDays ?? DEFAULT_RETENTION_DAYS;
  const maxTotalBytes = options.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES;
  const now = (options.now ?? (() => new Date()))();

  const cutoff = startOfUtcDay(now);
  cutoff.setUTCDate(cutoff.getUTCDate() - Math.max(0, retentionDays - 1));
  const oldestKeptDay = dayStamp(cutoff);

  const files = await auditFiles(options.dir);
  const deleted: string[] = [];
  const kept: Array<{ file: string; size: number }> = [];

  for (const entry of files) {
    if (retentionDays <= 0 || entry.day < oldestKeptDay) {
      await unlink(entry.file).catch(() => undefined);
      deleted.push(entry.file);
      continue;
    }
    const size = (await stat(entry.file).catch(() => undefined))?.size ?? 0;
    kept.push({ file: entry.file, size });
  }

  let total = kept.reduce((sum, f) => sum + f.size, 0);
  for (let i = 0; i < kept.length && maxTotalBytes > 0 && total > maxTotalBytes; i += 1) {
    const file = kept[i]!;
    await unlink(file.file).catch(() => undefined);
    deleted.push(file.file);
    total -= file.size;
  }

  return { deleted, bytes: Math.max(0, total) };
}

/**
 * Append one event to today's file.
 *
 * Returns the line as written, or `undefined` when the log is switched off or the
 * write failed — the caller's request must never fail because its audit trail did.
 */
export async function appendAudit(
  event: AuditEvent,
  options: AuditOptions,
): Promise<AuditLine | undefined> {
  if (options.enabled === false) return undefined;

  const now = (options.now ?? (() => new Date()))();
  await mkdir(options.dir, { recursive: true }).catch(() => undefined);

  const day = dayStamp(now);
  // One file per day, never split: an audit line is a few hundred bytes, so a busy day
  // stays greppable and there is nothing for a size rotation to protect.
  const file = join(options.dir, `${day}.jsonl`);

  const tail = await lastLine(file);
  const line: AuditLine = {
    ...event,
    seq: (tail?.line.seq ?? 0) + 1,
    ts: now.toISOString(),
    prev: tail ? sha256(tail.text) : null,
  };

  try {
    await appendFile(file, `${JSON.stringify(line)}\n`, 'utf8');
  } catch {
    return undefined;
  }
  return line;
}

export interface AuditVerification {
  ok: boolean;
  lines: number;
  /** First line whose `prev` does not match the line before it. */
  firstBadSeq?: number;
  firstBadReason?: string;
}

/**
 * Walk a file and check the chain.
 *
 * A file is self-contained: `prev: null` on line 1, and every later line must hash
 * the exact bytes of the one before it. Editing, reordering or dropping a line
 * breaks it at the point it happened.
 */
export async function verifyAuditFile(file: string): Promise<AuditVerification> {
  const text = await readFile(file, 'utf8').catch(() => '');
  const lines = text.split('\n').filter((l) => l.length > 0);
  let previous: string | undefined;
  let expectedSeq = 1;

  for (const raw of lines) {
    let parsed: AuditLine;
    try {
      parsed = JSON.parse(raw) as AuditLine;
    } catch {
      return { ok: false, lines: lines.length, firstBadSeq: expectedSeq, firstBadReason: 'unparseable line' };
    }
    if (parsed.seq !== expectedSeq) {
      return { ok: false, lines: lines.length, firstBadSeq: parsed.seq, firstBadReason: `expected seq ${expectedSeq}` };
    }
    const want = previous === undefined ? null : sha256(previous);
    if (parsed.prev !== want) {
      return { ok: false, lines: lines.length, firstBadSeq: parsed.seq, firstBadReason: 'prev does not match previous line' };
    }
    previous = raw;
    expectedSeq += 1;
  }

  return { ok: true, lines: lines.length };
}

/** Every file, oldest first, verified. The shape a CLI prints. */
export async function verifyAuditDir(dir: string): Promise<Array<{ file: string; result: AuditVerification }>> {
  const files = await auditFiles(dir);
  const out: Array<{ file: string; result: AuditVerification }> = [];
  for (const entry of files) out.push({ file: entry.file, result: await verifyAuditFile(entry.file) });
  return out;
}

/** A request id a span/restore line can point at. */
export const newAuditRequestId = (): string => `r_${randomUUID().slice(0, 8)}`;
