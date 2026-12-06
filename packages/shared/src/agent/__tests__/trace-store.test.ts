import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { mkdtemp, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  appendResponse,
  appendTrace,
  appendTool,
  grepTrace,
  listTrace,
  pruneSession,
  sessionUsage,
  readTrace,
  type TraceStoreOptions,
} from '../trace-store.ts';

let dir = '';

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'craft-trace-'));
});

afterEach(async () => {
  const names = await readdir(dir).catch(() => [] as string[]);
  await Promise.all(names.map((n) => unlink(join(dir, n)).catch(() => undefined)));
  const bodies = await readdir(join(dir, 'bodies')).catch(() => [] as string[]);
  await Promise.all(bodies.map((n) => unlink(join(dir, 'bodies', n)).catch(() => undefined)));
});

const at = (iso: string) => () => new Date(iso);
const options = (overrides: Partial<TraceStoreOptions> = {}): TraceStoreOptions => ({
  dir,
  now: at('2026-12-03T10:00:00Z'),
  ...overrides,
});

/** A body shaped like an agent request: stable prefix, growing tail. */
const bodyOf = (turn: number): Buffer => {
  const system = '系统提示：'.repeat(400);
  const tools = JSON.stringify({ names: Array.from({ length: 12 }, (_, i) => `tool_${i}`) });
  const history = Array.from({ length: turn }, (_, i) => `第${i}轮：${'内容'.repeat(40)}`).join('');
  return Buffer.from(JSON.stringify({ system, tools, messages: history, turn }));
};

describe('trace store', () => {
  it('records a tool execution against its request without joining the delta chain', async () => {
    const request = await appendTrace(bodyOf(1), {}, options());
    const tool = await appendTool(
      request!.id,
      Buffer.from(JSON.stringify({ input: { file_path: '/work/a.md' }, result: 'ok' })),
      { toolName: 'Read', toolUseId: 'u1', toolStatus: 'ok', toolMs: 12 },
      options(),
    );
    expect(tool!.kind).toBe('tool');
    expect(tool!.for).toBe(request!.id);
    expect(tool!.toolName).toBe('Read');

    const next = await appendTrace(bodyOf(2), {}, options());
    expect(next!.base).toBe(request!.id); // the tool entry is not a base

    const read = await readTrace(dir);
    expect(read.map((r) => r.entry.kind ?? 'request')).toEqual(['request', 'tool', 'request']);
  });

  it('lists the index newest first without touching bodies', async () => {
    for (let turn = 1; turn <= 3; turn += 1) {
      const entry = await appendTrace(bodyOf(turn), { model: 'm', addedText: `turn ${turn}` }, options());
      expect(entry).toBeDefined();
    }

    // Remove every body: a list must still answer, because it reads the index alone.
    const bodies = await readdir(join(dir, 'bodies'));
    await Promise.all(bodies.map((name) => unlink(join(dir, 'bodies', name))));

    const list = await listTrace(dir, { limit: 2 });
    expect(list.total).toBe(3);
    expect(list.entries.map((entry) => entry.addedText)).toEqual(['turn 3', 'turn 2']);
    // The overview is frame-level: the page size does not shrink it.
    expect(list.summary.requests).toBe(3);
    expect(list.summary.models).toEqual(['m']);
  });

  it('treats a subagent run and its answer as the subagent origin', async () => {
    const turn = await appendTrace(bodyOf(1), { addedText: 'main turn' }, options());
    const agent = await appendTrace(
      bodyOf(2),
      { origin: 'subagent', parentToolUseId: 'toolu_task', agentId: 'agent-1' },
      options(),
    );
    await appendResponse(agent!.id, Buffer.from('{}'), { status: 'ok' }, options());

    const runs = await listTrace(dir, { origin: 'subagent', limit: 10 });
    expect(runs.total).toBe(2);
    expect(runs.entries.map((entry) => entry.kind ?? 'request')).toEqual(['response', 'request']);
    expect(runs.entries[1]!.agentId).toBe('agent-1');
    expect(turn).toBeDefined();
  });

  it('filters by span kind and resolved origin, leaving the summary whole', async () => {
    const turn = await appendTrace(bodyOf(1), { addedText: 'main turn' }, options());
    await appendResponse(turn!.id, Buffer.from('{}'), { status: 'ok' }, options());
    const drill = await appendTrace(
      bodyOf(2),
      { origin: 'call_llm', parentRequestId: turn!.id, addedText: 'inner' },
      options(),
    );
    await appendResponse(drill!.id, Buffer.from('{}'), { status: 'ok' }, options());

    const requests = await listTrace(dir, { kind: 'request', limit: 10 });
    expect(requests.total).toBe(2);
    expect(requests.summary.requests).toBe(2);

    // A response has no origin of its own: it belongs to the request it answers.
    const main = await listTrace(dir, { origin: 'main', limit: 10 });
    expect(main.total).toBe(2);
    expect(main.entries.map((entry) => entry.kind ?? 'request')).toEqual(['response', 'request']);

    const inner = await listTrace(dir, { origin: 'call_llm', limit: 10 });
    expect(inner.total).toBe(2);
    expect(inner.entries.map((entry) => entry.kind ?? 'request')).toEqual(['response', 'request']);
  });

  it('stores the first body whole and the rest as prefix shares, rebuilding exactly', async () => {
    const bodies = [bodyOf(1), bodyOf(2), bodyOf(3)];
    const entries = [];
    for (const [i, b] of bodies.entries()) {
      const entry = await appendTrace(b, { model: 'deepseek-flash', addedText: `turn ${i}` }, options());
      expect(entry).toBeDefined();
      entries.push(entry!);
    }
    expect(entries[0]!.full).toBe(true);
    expect(entries[1]!.full).toBe(false);
    expect(entries[1]!.keep).toBeGreaterThan(0);

    const read = await readTrace(dir);
    expect(read.map((r) => r.body.length)).toEqual(bodies.map((b) => b.length));
    for (const [i, r] of read.entries()) expect(Buffer.compare(r.body, bodies[i]!)).toBe(0);
  });

  it('falls back to a whole body when the prefix moves (compaction, new system prompt)', async () => {
    await appendTrace(bodyOf(3), { addedText: 'a' }, options());
    const rewritten = Buffer.from(JSON.stringify({ system: '完全不同的一段系统提示'.repeat(200), messages: 'x'.repeat(200) }));
    const second = await appendTrace(rewritten, { addedText: 'b' }, options());
    expect(second!.full).toBe(true);

    const read = await readTrace(dir);
    expect(Buffer.compare(read[1]!.body, rewritten)).toBe(0);
  });

  it('writes a checkpoint every N turns even when the prefix would have matched', async () => {
    const bodies = Array.from({ length: 7 }, (_, i) => bodyOf(i + 1));
    const entries = [];
    for (const b of bodies) entries.push((await appendTrace(b, {}, options({ checkpointEvery: 3 })))!);
    const fulls = entries.map((e) => e.full);
    expect(fulls[0]).toBe(true);
    expect(fulls.filter(Boolean).length).toBeGreaterThanOrEqual(3);

    const read = await readTrace(dir);
    for (const [i, r] of read.entries()) expect(Buffer.compare(r.body, bodies[i]!)).toBe(0);
  });

  it('starts each day with a whole body, so pruning a day cannot orphan a delta', async () => {
    await appendTrace(bodyOf(1), { addedText: 'd1' }, options({ now: at('2026-12-01T09:00:00Z') }));
    await appendTrace(bodyOf(2), { addedText: 'd1b' }, options({ now: at('2026-12-01T10:00:00Z') }));
    const day2a = await appendTrace(bodyOf(3), { addedText: 'd2' }, options({ now: at('2026-12-02T09:00:00Z') }));
    const day2b = await appendTrace(bodyOf(4), { addedText: 'd2b' }, options({ now: at('2026-12-02T10:00:00Z') }));
    expect(day2a!.full).toBe(true);
    expect(day2b!.full).toBe(false);

    const pruned = await pruneSession(dir, { keepDays: 1, now: at('2026-12-02T20:00:00Z') });
    expect(pruned.deletedDays).toEqual(['2026-12-01']);

    const read = await readTrace(dir);
    expect(read).toHaveLength(2);
    for (const r of read) expect(r.body.length).toBeGreaterThan(0);
    expect(Buffer.compare(read[1]!.body, bodyOf(4))).toBe(0);
  });

  it('searches bodies that the index alone cannot answer', async () => {
    const first = Buffer.from(`早期上下文${'填充'.repeat(300)} MARK-ZZZ-1 结尾`);
    await appendTrace(first, { addedText: '本轮只新增了一点点' }, options());
    await appendTrace(Buffer.concat([first, Buffer.from('，再追加一句')]), { addedText: '第二轮' }, options());

    // the marker is in the oldest body, and in neither index line
    const index = await readFile(join(dir, '2026-12-03.jsonl'), 'utf8');
    expect(index.includes('MARK-ZZZ-1')).toBe(false);

    const hits = await grepTrace(dir, 'MARK-ZZZ-1');
    expect(hits.length).toBeGreaterThanOrEqual(1);
    expect(hits[0]!.snippet).toContain('MARK-ZZZ-1');
  });

  it('refuses to hand back a body whose bytes were tampered with', async () => {
    const entry = await appendTrace(bodyOf(2), {}, options());
    const file = join(dir, 'bodies', `${entry!.id}.zst`);
    await writeFile(file, Buffer.from('not the body'));

    const read = await readTrace(dir);
    expect(read).toHaveLength(0);
  });

  it('writes nothing when the switch is off', async () => {
    expect(await appendTrace(bodyOf(1), {}, options({ enabled: false }))).toBeUndefined();
    expect(await readTrace(dir)).toHaveLength(0);
  });

  it('drops whole days when the size cap is hit and keeps the rest readable', async () => {
    await appendTrace(bodyOf(1), {}, options({ now: at('2026-12-01T09:00:00Z') }));
    await appendTrace(bodyOf(1), {}, options({ now: at('2026-12-02T09:00:00Z') }));
    await appendTrace(bodyOf(1), {}, options({ now: at('2026-12-03T09:00:00Z') }));

    const pruned = await pruneSession(dir, { maxBytes: 1, now: at('2026-12-03T20:00:00Z') });
    expect(pruned.deletedDays.length).toBeGreaterThan(0);
    const read = await readTrace(dir);
    for (const r of read) expect(Buffer.compare(r.body, bodyOf(1))).toBe(0);
  });

  it('keeps the index line small: addedText in, body out', async () => {
    const body = Buffer.alloc(200_000, 1);
    const entry = await appendTrace(body, { addedText: 'tiny' }, options());
    const index = await readFile(join(dir, '2026-12-03.jsonl'), 'utf8');
    expect(index.length).toBeLessThan(1200);
    expect(entry!.storedBytes).toBeLessThan(body.length);
  });

  it('never splits a day into several index files', async () => {
    for (let i = 0; i < 40; i += 1) {
      await appendTrace(Buffer.alloc(50_000, i % 251), { addedText: `t${i}` }, options());
    }
    expect((await readdir(dir)).filter((n) => n.endsWith('.jsonl'))).toEqual(['2026-12-03.jsonl']);
  });

  it('deletes nothing unless asked, and reports what the session is using', async () => {
    const a = await appendTrace(bodyOf(1), {}, options({ now: at('2026-12-01T09:00:00Z') }));
    await appendTrace(bodyOf(2), {}, options({ now: at('2026-12-03T09:00:00Z') }));

    const untouched = await pruneSession(dir, { now: at('2026-12-03T20:00:00Z') });
    expect(untouched.deletedDays).toEqual([]);
    expect((await readTrace(dir)).length).toBe(2);

    const usage = await sessionUsage(dir);
    expect(usage.entries).toBe(2);
    expect(usage.days).toBe(2);
    expect(usage.bytes).toBeGreaterThan(0);
    expect(a).toBeDefined();
  });

  it('keeps today and yesterday when asked for two days', async () => {
    await appendTrace(bodyOf(1), {}, options({ now: at('2026-12-01T09:00:00Z') }));
    await appendTrace(bodyOf(1), {}, options({ now: at('2026-12-02T09:00:00Z') }));
    await appendTrace(bodyOf(1), {}, options({ now: at('2026-12-03T09:00:00Z') }));

    const pruned = await pruneSession(dir, { keepDays: 2, now: at('2026-12-03T20:00:00Z') });
    expect(pruned.deletedDays).toEqual(['2026-12-01']);
    expect((await readTrace(dir)).length).toBe(2);
  });
});

describe('trace responses', () => {
  it('records an answer against its request without joining the delta chain', async () => {
    const req = await appendTrace(bodyOf(1), { addedText: 'q' }, options());
    const answer = Buffer.from(JSON.stringify([{ role: 'assistant', content: '好的，我看看。' }]));
    const res = await appendResponse(req!.id, answer, { status: 'ok', stopReason: 'end_turn', usage: { tokOut: 12 } }, options());

    expect(res!.kind).toBe('response');
    expect(res!.for).toBe(req!.id);
    expect(res!.full).toBe(true);
    expect(res!.response?.stopReason).toBe('end_turn');

    // the next request still chains off the previous *request*, not off the response
    const next = await appendTrace(bodyOf(2), { addedText: 'q2' }, options());
    expect(next!.base).toBe(req!.id);

    const read = await readTrace(dir);
    expect(read.map((r) => r.entry.kind ?? 'request')).toEqual(['request', 'response', 'request']);
    expect(Buffer.compare(read[1]!.body, answer)).toBe(0);
  });

  it('records every attempt of a retried turn, in order', async () => {
    const req = await appendTrace(bodyOf(1), {}, options());
    await appendResponse(req!.id, Buffer.from('{"attempt":1}'), { status: 'truncated' }, options());
    await appendResponse(req!.id, Buffer.from('{"attempt":2}'), { status: 'ok' }, options());

    const answers = (await readTrace(dir)).filter((r) => r.entry.kind === 'response');
    expect(answers.map((a) => a.body.toString())).toEqual(['{"attempt":1}', '{"attempt":2}']);
    expect(answers[0]!.entry.response?.status).toBe('truncated');
  });

  it('stores a large answer out of the index line', async () => {
    const req = await appendTrace(bodyOf(1), {}, options());
    const big = Buffer.from(JSON.stringify([{ role: 'assistant', content: 'x'.repeat(300_000) }]));
    const res = await appendResponse(req!.id, big, { status: 'ok' }, options());

    const index = await readFile(join(dir, '2026-12-03.jsonl'), 'utf8');
    expect(index).not.toContain('x'.repeat(1000));
    expect(res!.storedBytes).toBeLessThan(big.length / 10);
    const read = await readTrace(dir, { id: res!.id });
    expect(Buffer.compare(read[0]!.body, big)).toBe(0);
  });

  it('searches answers as well as requests', async () => {
    const req = await appendTrace(bodyOf(1), {}, options());
    await appendResponse(req!.id, Buffer.from(JSON.stringify([{ role: 'assistant', content: 'ANSWER-MARK-7' }])), {}, options());
    const hits = await grepTrace(dir, 'ANSWER-MARK-7');
    expect(hits).toHaveLength(1);
  });
});
