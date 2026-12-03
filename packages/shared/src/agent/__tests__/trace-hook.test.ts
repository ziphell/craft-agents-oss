import { afterEach, describe, expect, it } from 'bun:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { traceReply, traceRequest } from '../trace-hook.ts';
import { readTrace } from '../trace-store.ts';

let dir = '';
const temp = async (): Promise<string> => {
  dir = await mkdtemp(join(tmpdir(), 'trace-hook-'));
  return dir;
};

afterEach(async () => {
  if (dir) await rm(dir, { recursive: true, force: true });
});

describe('trace hook', () => {
  it('writes by default, and only an explicit false (or CRAFT_TRACE_REQUESTS=0) stops it', async () => {
    const sessionDir = await temp();
    const id = await traceRequest({ sessionDir, backend: 'pi' }, { messages: [{ role: 'user', content: 'x' }] });
    expect(id).toMatch(/^q_/);

    process.env.CRAFT_TRACE_REQUESTS = '0';
    const silent = await traceRequest({ sessionDir, backend: 'pi' }, { messages: [{ role: 'user', content: 'y' }] });
    delete process.env.CRAFT_TRACE_REQUESTS;
    expect(silent).toBeUndefined();
    expect(await readTrace(join(sessionDir, 'llm'))).toHaveLength(1);
  });

  it('writes nothing when switched off', async () => {
    const sessionDir = await temp();
    const id = await traceRequest({ sessionDir, backend: 'pi', enabled: false }, { messages: [{ role: 'user', content: 'x' }] });
    expect(id).toBeUndefined();
    expect(await readTrace(join(sessionDir, 'llm'))).toHaveLength(0);
  });

  it('records the request and the reply under the same id', async () => {
    const sessionDir = await temp();
    const id = await traceRequest(
      { sessionDir, backend: 'pi', model: 'deepseek-flash', enabled: true },
      { messages: [{ role: 'user', content: '姓名 ⟦PER-7QX2M⟧' }], systemPrompt: '你是助手', addedText: '看看这份' },
    );
    expect(id).toMatch(/^q_/);

    await traceReply(
      { sessionDir, backend: 'pi', enabled: true },
      { requestId: id, message: { role: 'assistant', content: '好的' }, status: 'ok', stopReason: 'end_turn', usage: { tokIn: 12, tokOut: 3 } },
    );

    const entries = await readTrace(join(sessionDir, 'llm'));
    expect(entries).toHaveLength(2);
    expect(entries[0]!.entry.kind ?? 'request').toBe('request');
    expect(entries[1]!.entry.kind).toBe('response');
    expect(entries[1]!.entry.for).toBe(id);
    expect(entries[1]!.entry.response?.stopReason).toBe('end_turn');
    // the request body is the model-facing text, not the person's
    expect(entries[0]!.body.toString('utf8')).toContain('⟦PER-7QX2M⟧');
  });

  it('never throws when the directory is unusable', async () => {
    const sessionDir = join(tmpdir(), 'does', 'not', 'exist', String(Date.now()));
    await expect(
      traceRequest({ sessionDir, backend: 'claude', enabled: true }, { messages: [{ role: 'user', content: 'x' }] }),
    ).resolves.toBeString();
  });

  it('keeps the added text in the index so a turn is findable with rg', async () => {
    const sessionDir = await temp();
    await traceRequest({ sessionDir, backend: 'pi', enabled: true }, { messages: [{ role: 'user', content: 'x' }], addedText: 'MARK-QQB' });
    const index = await readFile(join(sessionDir, 'llm', `${new Date().toISOString().slice(0, 10)}.jsonl`), 'utf8');
    expect(index).toContain('MARK-QQB');
  });
});
