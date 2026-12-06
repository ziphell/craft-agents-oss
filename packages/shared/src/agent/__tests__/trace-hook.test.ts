import { afterEach, describe, expect, it } from 'bun:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  classifyToolEgress,
  flushTraceWrites,
  traceCompaction,
  traceReply,
  traceRequest,
  traceTool,
  traceToolEgress,
} from '../trace-hook.ts';
import { readTrace } from '../trace-store.ts';

let dir = '';
const temp = async (): Promise<string> => {
  dir = await mkdtemp(join(tmpdir(), 'trace-hook-'));
  return dir;
};

afterEach(async () => {
  if (dir) await rm(dir, { recursive: true, force: true });
});

describe('classifyToolEgress', () => {
  it('records every session tool, filing local ones under `local`', () => {
    expect(classifyToolEgress('call_llm')).toBe('llm');
    expect(classifyToolEgress('mcp__session__call_llm')).toBe('llm');

    // Local decoders are still recorded, but as the local surface.
    expect(classifyToolEgress('recording_tool')).toBe('local');
    expect(classifyToolEgress('mcp__session__recording_tool')).toBe('local');
    // Asking a model is its own door, so its surface is fixed.
    expect(classifyToolEgress('understand_tool')).toBe('llm');
    expect(classifyToolEgress('mcp__session__understand_tool')).toBe('llm');

    // Bookkeeping is recorded too; nothing can be missed by forgetting a roster entry.
    expect(classifyToolEgress('mcp__session__SubmitPlan')).toBe('local');
    expect(classifyToolEgress('SubmitPlan')).toBe('local');

    // Registry metadata refines the surface where the tool really leaves.
    expect(classifyToolEgress('mcp__session__decide')).toBe('llm');
    expect(classifyToolEgress('mcp__session__source_list_resources')).toBe('mcp');
    expect(classifyToolEgress('mcp__session__source_oauth_trigger')).toBe('web');
    expect(classifyToolEgress('mcp__session__browser_tool')).toBe('web');
    // Cloud vs local ASR cannot be decided from the name/input; the handler adds the web entry.
    expect(classifyToolEgress('mcp__session__asr_tool')).toBe('local');
  });

  it('keeps the source and built-in rules', () => {
    expect(classifyToolEgress('mcp__linear__createIssue')).toBe('mcp');
    expect(classifyToolEgress('Read')).toBe('file');
    // Pi names its built-ins lowercase; the same behaviour must get the same surface.
    expect(classifyToolEgress('read')).toBe('file');
    expect(classifyToolEgress('write')).toBe('file');
    expect(classifyToolEgress('edit')).toBe('file');
    expect(classifyToolEgress('grep')).toBe('file');
    expect(classifyToolEgress('find')).toBe('file');
    expect(classifyToolEgress('ls')).toBe('file');
    expect(classifyToolEgress('WebSearch')).toBe('web');
    // Local built-ins are recorded too: their results enter the next request.
    expect(classifyToolEgress('Bash')).toBe('local');
    expect(classifyToolEgress('bash')).toBe('local');
    expect(classifyToolEgress('TodoWrite')).toBe('local');
    expect(classifyToolEgress('Task')).toBe('local');
  });
});

describe('trace hook', () => {
  it('writes a body only while the switch is on', async () => {
    const sessionDir = await temp();
    const id = await traceRequest({ sessionDir, backend: 'pi' }, { messages: [{ role: 'user', content: 'x' }] });
    expect(id).toMatch(/^q_/);

    process.env.CRAFT_TRACE_REQUESTS = '0';
    const silent = await traceRequest({ sessionDir, backend: 'pi' }, { messages: [{ role: 'user', content: 'y' }] });
    delete process.env.CRAFT_TRACE_REQUESTS;
    expect(silent).toMatch(/^q_/);
    await flushTraceWrites();
    // Only the enabled turn has a body.
    expect(await readTrace(join(sessionDir, 'llm'))).toHaveLength(1);
  });

  it('writes nothing when switched off but still returns an id', async () => {
    const sessionDir = await temp();
    const id = await traceRequest({ sessionDir, backend: 'pi', enabled: false }, { messages: [{ role: 'user', content: 'x' }] });
    expect(id).toMatch(/^q_/);
    await flushTraceWrites();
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

  it('names the tool call a drill-down belongs to', async () => {
    const sessionDir = await temp();
    const id = await traceRequest(
      { sessionDir, backend: 'claude', enabled: true },
      {
        origin: 'understand',
        parentToolUseId: 'toolu_1',
        messages: [{ role: 'user', content: 'understand the clip' }],
      },
    );
    await flushTraceWrites();

    const entry = (await readTrace(join(sessionDir, 'llm'))).find((item) => item.entry.id === id)?.entry;
    expect(entry?.parentToolUseId).toBe('toolu_1');
  });

  it('carries the reserved span identity fields without using them yet', async () => {
    const sessionDir = await temp();
    const id = await traceRequest(
      { sessionDir, backend: 'claude', enabled: true },
      {
        messages: [{ role: 'user', content: 'x' }],
        agentId: 'agent-1',
        parentAgentId: 'agent-0',
        sessionId: 'sess-1',
        parentSessionId: 'sess-0',
      },
    );
    await flushTraceWrites();

    const entry = (await readTrace(join(sessionDir, 'llm'))).find((item) => item.entry.id === id)?.entry;
    expect(entry?.agentId).toBe('agent-1');
    expect(entry?.parentAgentId).toBe('agent-0');
    expect(entry?.sessionId).toBe('sess-1');
    expect(entry?.parentSessionId).toBe('sess-0');
  });

  it('stamps every entry with the conversation and links a spawned child', async () => {
    const sessionDir = await temp();
    const options = {
      sessionDir,
      backend: 'claude' as const,
      enabled: true,
      sessionId: 'sess-parent',
      parentSessionId: 'sess-grandparent',
    };
    const requestId = await traceRequest(options, {
      messages: [{ role: 'user', content: 'spawn it' }],
    });
    await traceTool(options, {
      requestId,
      toolName: 'mcp__session__spawn_session',
      toolUseId: 'toolu_spawn',
      result: JSON.stringify({ sessionId: 'sess-child', status: 'started' }),
    });
    await traceReply(options, {
      requestId,
      message: { role: 'assistant', content: 'started' },
      status: 'ok',
    });
    await flushTraceWrites();

    const entries = await readTrace(join(sessionDir, 'llm'));
    const request = entries.find((item) => item.entry.id === requestId)?.entry;
    const tool = entries.find((item) => item.entry.kind === 'tool')?.entry;
    const reply = entries.find((item) => item.entry.kind === 'response')?.entry;

    expect(request?.sessionId).toBe('sess-parent');
    expect(request?.parentSessionId).toBe('sess-grandparent');
    expect(tool?.sessionId).toBe('sess-parent');
    expect(tool?.childSessionId).toBe('sess-child');
    // Responses carry the same identity at the entry level, so a filter need not walk `for`.
    expect(reply?.sessionId).toBe('sess-parent');
    expect(reply?.parentSessionId).toBe('sess-grandparent');
  });

  it('records a compaction boundary without letting it become a request prefix', async () => {
    const sessionDir = await temp();
    const first = await traceRequest(
      { sessionDir, backend: 'pi', enabled: true },
      { messages: [{ role: 'user', content: 'A'.repeat(80) }] },
    );
    await flushTraceWrites();
    await traceCompaction(
      { sessionDir, backend: 'pi', enabled: true },
      { parentRequestId: first, trigger: 'auto', tokensBefore: 900, tokensAfter: 120, summary: 'the earlier turns' },
    );
    const second = await traceRequest(
      { sessionDir, backend: 'pi', enabled: true },
      { messages: [{ role: 'user', content: 'B'.repeat(80) }] },
    );
    await flushTraceWrites();

    const entries = await readTrace(join(sessionDir, 'llm'));
    const compaction = entries.find((entry) => entry.entry.kind === 'compaction');
    expect(compaction?.entry.for).toBe(first);
    expect(compaction?.entry.origin).toBe('compaction');
    expect(compaction?.entry.compactionTrigger).toBe('auto');
    expect(compaction?.entry.tokensBefore).toBe(900);
    expect(compaction?.entry.tokensAfter).toBe(120);
    expect(compaction?.body.toString('utf8')).toContain('the earlier turns');
    // A boundary is not a request: the next turn is still stored whole, not on top of it.
    expect(entries.find((entry) => entry.entry.id === second)?.entry.full).toBe(true);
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
    await flushTraceWrites();
    const index = await readFile(join(sessionDir, 'llm', `${new Date().toISOString().slice(0, 10)}.jsonl`), 'utf8');
    expect(index).toContain('MARK-QQB');
  });

  it('records the egress hand-off and the reply in the trace', async () => {
    const sessionDir = await temp();
    const id = await traceRequest(
      { sessionDir, backend: 'pi', model: 'deepseek-flash', enabled: true },
      { messages: [{ role: 'user', content: '姓名 ⟦PER-7QX2M⟧' }], addedText: '看看这份' },
    );
    await flushTraceWrites();
    await traceToolEgress(
      { sessionDir, backend: 'pi', enabled: true },
      {
        requestId: id,
        toolName: 'mcp__linear__createIssue',
        toolUseId: 't_1',
        input: { title: '周敏' },
        maskedInput: { title: '⟦PER-7QX2M⟧' },
      },
    );
    await traceReply(
      { sessionDir, backend: 'pi', enabled: true },
      { requestId: id, message: { role: 'assistant', content: 'ok' }, status: 'ok', ms: 5, usage: { tokIn: 3, tokOut: 1 } },
    );

    const entries = await readTrace(join(sessionDir, 'llm'));
    const kinds = entries.map((entry) => entry.entry.kind ?? 'request');
    expect(kinds).toContain('request');
    expect(kinds).toContain('egress');
    expect(kinds).toContain('response');
    const egress = entries.find((entry) => entry.entry.kind === 'egress');
    expect(egress?.entry.egressTarget).toBe('mcp');
    expect(egress?.entry.toolName).toBe('mcp__linear__createIssue');
    const egressBody = JSON.parse(egress!.body.toString('utf8')) as Record<string, unknown>;
    expect(egressBody.input).toEqual({ title: '周敏' });
    expect(egressBody.maskedInput).toEqual({ title: '⟦PER-7QX2M⟧' });
  });

  it('records a tool call with both the actual and the model-facing values', async () => {
    const sessionDir = await temp();
    const id = await traceRequest(
      { sessionDir, backend: 'pi', enabled: true },
      { messages: [{ role: 'user', content: '姓名 ⟦PER-7QX2M⟧' }] },
    );
    await flushTraceWrites();
    await traceTool(
      { sessionDir, backend: 'pi', enabled: true },
      {
        requestId: id,
        toolName: 'Read',
        toolUseId: 't_2',
        input: { file_path: '/tmp/周敏.pdf' },
        maskedInput: { file_path: '/tmp/⟦PER-7QX2M⟧.pdf' },
        result: '周敏，13800138000',
        modelResult: '⟦PER-7QX2M⟧，⟦PHN-8ZK3Q⟧',
        status: 'ok',
      },
    );

    const entries = await readTrace(join(sessionDir, 'llm'));
    const tool = entries.find((entry) => entry.entry.kind === 'tool');
    expect(tool?.entry.toolName).toBe('Read');
    expect(tool?.entry.toolUseId).toBe('t_2');
    const body = JSON.parse(tool!.body.toString('utf8')) as Record<string, unknown>;
    expect(body.input).toEqual({ file_path: '/tmp/周敏.pdf' });
    expect(body.maskedInput).toEqual({ file_path: '/tmp/⟦PER-7QX2M⟧.pdf' });
    expect(body.result).toBe('周敏，13800138000');
    expect(body.modelResult).toBe('⟦PER-7QX2M⟧，⟦PHN-8ZK3Q⟧');
  });
});
