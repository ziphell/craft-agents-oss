/**
 * What actually leaves the machine, and in which field?
 *
 *   bun research/pii-masking/probe-outbound-surface.ts
 *
 * A local stub stands in for the API, so nothing leaves the machine and no
 * credentials are needed. The session is driven to touch several content channels
 * (system prompt, user turn, a tool's stdout, a file's contents, an attachment
 * block), each carrying a unique marker. Then every captured request body is
 * walked and we report, per marker, which JSON paths it reached.
 *
 * This is how the "four construction points are the whole surface" claim gets
 * checked against reality instead of against someone's reading of the code.
 */
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 8792;
const OUT = join(process.cwd(), 'research', 'pii-masking', '.work', 'outbound-bodies.jsonl');

const rnd = () => Math.random().toString(36).slice(2, 8).toUpperCase();
const MARK = {
  system: `MEMO-${rnd()}`,
  user: `USERMSG-${rnd()}`,
  attach: `ATTACH-${rnd()}`,
  bash: `TOOLOUT-${rnd()}`,
  file: `FILECONTENT-${rnd()}`,
};

const bodies: any[] = [];
const sse = (type: string, data: unknown) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;

function reply(model: string, block: 'bash' | 'read' | 'text'): string {
  const parts = [sse('message_start', {
    type: 'message_start',
    message: {
      id: 'msg_probe', type: 'message', role: 'assistant', model,
      content: [], stop_reason: null, stop_sequence: null,
      usage: { input_tokens: 10, output_tokens: 1 },
    },
  })];

  if (block === 'text') {
    parts.push(sse('content_block_start', {
      type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' },
    }));
    parts.push(sse('content_block_delta', {
      type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'ok' },
    }));
    parts.push(sse('content_block_stop', { type: 'content_block_stop', index: 0 }));
  } else {
    const name = block === 'bash' ? 'Bash' : 'Read';
    const input = block === 'bash'
      ? { command: `echo ${MARK.bash}` }
      : { file_path: process.env.PROBE_FILE };
    parts.push(sse('content_block_start', {
      type: 'content_block_start', index: 0,
      content_block: { type: 'tool_use', id: `toolu_${block}`, name, input: {} },
    }));
    parts.push(sse('content_block_delta', {
      type: 'content_block_delta', index: 0,
      delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) },
    }));
    parts.push(sse('content_block_stop', { type: 'content_block_stop', index: 0 }));
  }
  parts.push(sse('message_delta', {
    type: 'message_delta',
    delta: { stop_reason: block === 'text' ? 'end_turn' : 'tool_use', stop_sequence: null },
    usage: { output_tokens: 5 },
  }));
  parts.push(sse('message_stop', { type: 'message_stop' }));
  return parts.join('');
}

let calls = 0;
const server = Bun.serve({
  port: PORT,
  async fetch(req) {
    const raw = await req.text().catch(() => '');
    calls += 1;
    let body: any = null;
    try { body = raw ? JSON.parse(raw) : null; } catch { body = null; }
    if (!body || !body.messages) {
      console.log(`  [stub #${calls}] ${req.url.split('/').pop()} (no body) -> skipped`);
      return new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json' } });
    }

    const msgs: any[] = body.messages ?? [];
    const toolResults = msgs.flatMap((m) =>
      Array.isArray(m?.content) ? m.content.filter((c: any) => c?.type === 'tool_result') : []);
    const usedTools = toolResults.length;
    bodies.push(body);

    const model = body?.model ?? 'claude-sonnet-4';
    const next = usedTools === 0 ? 'bash' : usedTools === 1 ? 'read' : 'text';
    console.log(`  [stub #${calls}] msgs=${msgs.length} tool_results=${usedTools} -> ${next}`);

    return new Response(reply(model, next), { headers: { 'content-type': 'text/event-stream' } });
  },
});

// A file whose contents carry a marker — the Read tool will return it.
const cwd = mkdtempSync(join(tmpdir(), 'pii-surface-'));
const filePath = join(cwd, 'note.txt');
writeFileSync(filePath, `内部记录：${MARK.file}\n`, 'utf8');
process.env.PROBE_FILE = filePath;

process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${PORT}`;
process.env.ANTHROPIC_API_KEY = 'sk-ant-probe-not-a-real-key';
delete process.env.ANTHROPIC_AUTH_TOKEN;

const { query } = await import('@anthropic-ai/claude-agent-sdk');

const stream = query({
  prompt: `总结一下。${MARK.user} [附注：${MARK.attach}]`,
  options: {
    cwd,
    permissionMode: 'bypassPermissions',
    settingSources: [],
    maxTurns: 6,
    model: 'claude-sonnet-4',
    systemPrompt: [`你是测试助手。项目记忆：${MARK.system}`, '工作目录提示'],
  } as any,
});

const seen: string[] = [];
for await (const msg of stream as any) {
  seen.push(`${msg?.type}${msg?.subtype ? '/' + msg.subtype : ''}`);
  if (msg?.type === 'result' && msg?.is_error) console.log('  sdk error:', msg.subtype, msg.result);
}
console.log('  messages:', [...new Set(seen)].join(', '));

await server.stop(true);

mkdirSync(join(process.cwd(), 'research', 'pii-masking', '.work'), { recursive: true });
writeFileSync(OUT, bodies.map((b) => JSON.stringify(b)).join('\n'), 'utf8');

/** Walk a value and collect the paths whose string contains `needle`. */
function paths(value: unknown, needle: string, path = '$'): string[] {
  if (typeof value === 'string') return value.includes(needle) ? [path] : [];
  if (Array.isArray(value)) return value.flatMap((v, i) => paths(v, needle, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .flatMap(([k, v]) => paths(v, needle, `${path}.${k}`));
  }
  return [];
}

console.log(`\n捕获 ${bodies.length} 个请求体 -> ${OUT}\n`);
console.log('| 内容来源 | 标记 | 出现在哪些字段 |');
console.log('|---|---|---|');
for (const [label, needle] of Object.entries(MARK)) {
  const hits = new Set<string>();
  for (const b of bodies) {
    for (const p of paths(b, needle)) {
      // collapse array indices so the table stays readable
      hits.add(p.replace(/\[\d+\]/g, '[]'));
    }
  }
  const where = hits.size ? [...hits].join('<br>') : '**未出现**';
  console.log(`| ${label} | \`${needle}\` | ${where} |`);
}

const leaked = Object.entries(MARK).filter(([, needle]) =>
  bodies.some((b) => paths(b, needle).length > 0));
console.log(`\n${leaked.length}/${Object.keys(MARK).length} 个标记出现在外发内容里`);
