import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { canonicalModelInput, inspectModelInput, modelInputText, traceModelInput, type ModelInput } from '../model-input-trace.ts';
import { readTrace, type TraceStoreOptions } from '../trace-store.ts';

let dir = '';

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'craft-model-trace-'));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true }).catch(() => undefined);
});

const options = (): TraceStoreOptions => ({ dir, now: () => new Date('2026-12-03T10:00:00Z') });

const masked: ModelInput = {
  backend: 'pi',
  model: 'deepseek-flash',
  systemPrompt: '你是助手。姓名：⟦PER-7QX2M⟧ 不得外传。',
  addedText: '帮我看看这条记录',
  messages: [
    { role: 'user', content: '电话 ⟦PHN-RXQJ5⟧，邮箱 ⟦EML-ZFMGQ⟧' },
    { role: 'tool', content: [{ type: 'text', text: '读取完成' }] },
  ],
};

const leaked: ModelInput = {
  backend: 'claude',
  model: 'claude-opus-4-7',
  systemPrompt: '你是助手。',
  addedText: '看看这个客户',
  messages: [{ role: 'user', content: '手机号 13800138000，身份证 110101199003071234' }],
};

describe('model input trace', () => {
  it('captures the payload the model receives, images included, byte for byte', async () => {
    const image = `data:image/jpeg;base64,${'A'.repeat(200_000)}`;
    const input: ModelInput = {
      ...masked,
      messages: [...masked.messages, { role: 'user', content: [{ type: 'image', source: { type: 'base64', data: image } }] }],
    };
    const entry = await traceModelInput(input, options());
    expect(entry).toBeDefined();

    const [read] = await readTrace(dir);
    expect(Buffer.compare(read!.body, canonicalModelInput(input))).toBe(0);
    // the base64 survives into the stored body: the reader can look at the picture
    expect(read!.body.toString('utf8')).toContain(image.slice(0, 80));
    expect(read!.body.length).toBeGreaterThan(200_000);
  });

  it('counts placeholders by type', async () => {
    const entry = await traceModelInput(masked, options());
    expect(entry!.placeholders).toEqual({ PER: 1, PHN: 1, EML: 1 });
  });

  it('stores the body as given and derives nothing from its content', async () => {
    const entry = await traceModelInput(leaked, options());
    expect(entry!.placeholders).toBeUndefined();

    // Even a structured value is just bytes here: the trace records, it does not re-audit.
    const [read] = await readTrace(dir);
    expect(read!.body.toString('utf8')).toContain('13800138000');
  });

  it('records the tool surface and the previous turn with both mask sides', async () => {
    const input: ModelInput = {
      ...masked,
      tools: [
        {
          name: 'mcp__session__SubmitPlan',
          source: 'session',
          description: 'Submit a plan',
          inputSchema: { type: 'object', properties: { plan: { type: 'string' } } },
        },
        { name: 'Bash', source: 'builtin' },
      ],
      previousToolCalls: [
        {
          toolUseId: 't_1',
          toolName: 'Read',
          status: 'ok',
          masked: { input: { file_path: '/tmp/⟦PER-7QX2M⟧.pdf' }, result: '⟦PER-7QX2M⟧' },
          actual: { input: { file_path: '/tmp/周敏.pdf' }, result: '周敏' },
        },
      ],
    };

    const body = canonicalModelInput(input).toString('utf8');
    // Stable tools sit before the messages so prefix sharing keeps them in the shared prefix;
    // the previous turn changes each time, so it sits last.
    expect(body.indexOf('"tools"')).toBeLessThan(body.indexOf('"messages"'));
    expect(body.indexOf('"messages"')).toBeLessThan(body.indexOf('"previousToolCalls"'));
    // The masked copy is the default reading; the plaintext snapshot rides beside it.
    expect(body).toContain('"masked":{');
    expect(body).toContain('"actual":{');
    expect(body).toContain('/tmp/周敏.pdf');
    expect(body).toContain('/tmp/⟦PER-7QX2M⟧.pdf');
  });

  it('files a drill-down under its parent without polluting the model body', async () => {
    const entry = await traceModelInput(
      { ...masked, origin: 'call_llm', parentRequestId: 'q_parent' },
      options(),
    );
    expect(entry!.origin).toBe('call_llm');
    expect(entry!.parentRequestId).toBe('q_parent');

    const [read] = await readTrace(dir);
    // The body is the inner model input; the linkage lives only in the index row.
    expect(read!.body.toString('utf8')).not.toContain('parentRequestId');
    expect(read!.body.toString('utf8')).not.toContain('call_llm');
  });

  it('shares the prefix across turns and still rebuilds each model input exactly', async () => {
    const turn = (n: number): ModelInput => ({
      ...masked,
      addedText: `第 ${n} 轮`,
      messages: [...masked.messages, { role: 'assistant', content: `回答 ${n}` }, { role: 'user', content: `追问 ${n}` }],
    });
    for (let n = 1; n <= 6; n += 1) await traceModelInput(turn(n), options());
    const read = await readTrace(dir);
    expect(read).toHaveLength(6);
    for (const [i, r] of read.entries()) expect(Buffer.compare(r.body, canonicalModelInput(turn(i + 1)))).toBe(0);
  });

  it('keeps the added text in the index so a turn can be found without reconstructing', async () => {
    await traceModelInput({ ...masked, addedText: '找这个：MARK-Q' }, options());
    const index = await readFile(join(dir, '2026-12-03.jsonl'), 'utf8');
    expect(index).toContain('MARK-Q');
    // and the body (which is in bodies/, not the index) is not in the index line
    expect(index.includes('电话 ⟦PHN-RXQJ5⟧')).toBe(false);
  });

  it('inspects without writing anything', async () => {
    const report = inspectModelInput(leaked);
    expect(report.placeholders).toEqual({});
    expect(report.chars).toBeGreaterThan(0);
    expect(await readdir(dir)).toHaveLength(0);
  });

  it('reads text out of blocks the same way the model does', () => {
    const input: ModelInput = {
      backend: 'claude',
      systemPrompt: 'S',
      messages: [
        { role: 'assistant', content: [{ type: 'text', text: 'A' }, { type: 'tool_use', input: { path: '/x' } }] },
        { role: 'user', content: [{ type: 'tool_result', content: 'B' }] },
      ],
    };
    const text = modelInputText(input);
    expect(text).toContain('S');
    expect(text).toContain('A');
    expect(text).toContain('/x');
    expect(text).toContain('B');
  });
});
