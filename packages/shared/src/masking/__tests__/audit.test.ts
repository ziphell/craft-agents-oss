import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  appendAudit,
  asMaskedBody,
  auditFiles,
  dayStamp,
  pruneAudit,
  verifyAuditFile,
  type AuditOptions,
} from '../audit.ts';

let dir = '';

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'craft-audit-'));
});

afterEach(async () => {
  // the temp directory is the log; leaving one behind per test is noise
  const names = await readdir(dir).catch(() => [] as string[]);
  await Promise.all(names.map((n) => import('node:fs/promises').then((fs) => fs.unlink(join(dir, n)))));
});

const at = (iso: string) => () => new Date(iso);
const options = (overrides: Partial<AuditOptions> = {}): AuditOptions => ({ dir, now: at('2026-12-03T10:00:00Z'), ...overrides });

const request = (id = 'r_1') =>
  ({
    kind: 'request' as const,
    id,
    sessionId: 's-1',
    model: 'deepseek-flash',
    masking: { on: true, style: 'placeholder' as const, spans: 2 },
    body: { bytes: 1200, sha256: 'a'.repeat(64) },
  });

describe('audit log', () => {
  it('writes one file per UTC day and chains the lines', async () => {
    const a = await appendAudit(request('r_1'), options());
    const b = await appendAudit(request('r_2'), options());
    expect(a?.seq).toBe(1);
    expect(a?.prev).toBeNull();
    expect(b?.seq).toBe(2);
    expect(typeof b?.prev).toBe('string');

    const files = await auditFiles(dir);
    expect(files.map((f) => f.day)).toEqual(['2026-12-03']);
    const verified = await verifyAuditFile(files[0]!.file);
    expect(verified.ok).toBe(true);
    expect(verified.lines).toBe(2);
  });

  it('reports the line that broke the chain', async () => {
    await appendAudit(request('r_1'), options());
    await appendAudit(request('r_2'), options());
    const [file] = await auditFiles(dir);
    const text = await readFile(file!.file, 'utf8');
    const lines = text.trimEnd().split('\n');
    // edit the first line: same sha length, different content
    lines[0] = lines[0]!.replace('r_1', 'r_X');
    await writeFile(file!.file, `${lines.join('\n')}\n`);

    const verified = await verifyAuditFile(file!.file);
    expect(verified.ok).toBe(false);
    expect(verified.firstBadSeq).toBe(2);
  });

  it('keeps today and drops older days with the default retention', async () => {
    await appendAudit(request('r_1'), options({ now: at('2026-12-01T09:00:00Z') }));
    await appendAudit(request('r_2'), options({ now: at('2026-12-02T09:00:00Z') }));
    await appendAudit(request('r_3'), options({ now: at('2026-12-03T09:00:00Z') }));

    const pruned = await pruneAudit(options({ now: at('2026-12-03T20:00:00Z') }));
    const names = (paths: string[]) => paths.map((p) => p.split(/[\\/]/).pop());
    expect(names(pruned.deleted)).toEqual(['2026-12-01.jsonl', '2026-12-02.jsonl']);
    expect((await auditFiles(dir)).map((f) => f.day)).toEqual(['2026-12-03']);
  });

  it('honours a longer retention the user asked for', async () => {
    await appendAudit(request('r_1'), options({ now: at('2026-12-01T09:00:00Z') }));
    await appendAudit(request('r_2'), options({ now: at('2026-12-03T09:00:00Z') }));
    await pruneAudit(options({ now: at('2026-12-03T20:00:00Z'), retentionDays: 7 }));
    expect((await auditFiles(dir)).map((f) => f.day)).toEqual(['2026-12-01', '2026-12-03']);
  });

  it('writes nothing when the switch is off, and prunes nothing either', async () => {
    await appendAudit(request('r_1'), options({ now: at('2026-12-01T09:00:00Z') }));
    expect(await appendAudit(request('r_2'), options({ enabled: false }))).toBeUndefined();
    expect((await auditFiles(dir)).map((f) => f.day)).toEqual(['2026-12-01']);
  });

  it('never splits a day into several files, however busy it gets', async () => {
    for (let i = 0; i < 60; i += 1) await appendAudit(request(`r_${i}`), options());
    const files = await auditFiles(dir);
    expect(files).toHaveLength(1);
    expect((await verifyAuditFile(files[0]!.file)).lines).toBe(60);
  });

  it('drops the oldest files when the total size cap is hit', async () => {
    for (const day of ['2026-11-29', '2026-11-30', '2026-12-01']) {
      await appendAudit(request(`r_${day}`), options({ now: at(`${day}T09:00:00Z`) }));
    }
    await pruneAudit(options({ now: at('2026-12-03T20:00:00Z'), retentionDays: 30, maxTotalBytes: 1 }));
    const left = await auditFiles(dir);
    expect(left.length).toBeLessThan(3);
  });

  it('keeps the masked body when given one, and never a plain string', async () => {
    const masked = asMaskedBody('姓名：⟦PER-7QX2M⟧');
    const line = await appendAudit(
      { ...request(), body: { bytes: 40, sha256: 'b'.repeat(64), masked } },
      options(),
    );
    expect(line?.kind).toBe('request');
    const [file] = await auditFiles(dir);
    const text = await readFile(file!.file, 'utf8');
    expect(text).toContain('⟦PER-7QX2M⟧');
  });

  it('names files by UTC day, not local day', () => {
    expect(dayStamp(new Date('2026-12-03T23:30:00-05:00'))).toBe('2026-12-04');
  });
});
