/**
 * Does a PreToolUse `updatedInput` reach the SDK's own transcript?
 *
 *   bun research/pii-masking/probe-updated-input.ts
 *
 * A local stub stands in for the API, so nothing leaves the machine and no
 * credentials are needed. The stub tells the SDK to run `Bash` with a placeholder
 * command; a PreToolUse hook rewrites it to a recognisable value. Then we read the
 * SDK's own session file and check the one field that matters: the recorded
 * `tool_use.input`.
 *
 * The result decides whether restoring tool arguments before dispatch is safe.
 * It answers a second question on the way: the stub receives the calls, so the
 * native binary does honour ANTHROPIC_BASE_URL.
 *
 * Measured 2026-12-03 (SDK 0.3.280): recorded input is `echo ⟦P1⟧` while the tool
 * executed `echo REALVALUE-9f3a`. The rewrite is transient - it applies to the
 * execution only, never to the transcript, so nothing rides back out on the next
 * turn.
 */
import { readFileSync, readdirSync, statSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PLACEHOLDER = 'echo ⟦P1⟧';
const REAL = 'echo REALVALUE-9f3a';
const PORT = 8791;

let calls = 0;

const sse = (type: string, data: unknown) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;

const server = Bun.serve({
  port: PORT,
  async fetch(req) {
    const body = (await req.json().catch(() => ({}))) as any;
    calls += 1;
    const msgs: any[] = body?.messages ?? [];
    const hasToolResult = msgs.some(
      (m) => Array.isArray(m?.content) && m.content.some((c: any) => c?.type === 'tool_result'),
    );
    const useTool = !hasToolResult;
    console.log(`  [stub #${calls}] ${req.url.split('/').pop()} msgs=${msgs.length} `
      + `tool_result=${hasToolResult} -> ${useTool ? 'tool_use' : 'text'}`);

    const model = body?.model ?? 'claude-sonnet-4';
    const parts: string[] = [];

    parts.push(sse('message_start', {
      type: 'message_start',
      message: {
        id: 'msg_probe', type: 'message', role: 'assistant', model,
        content: [], stop_reason: null, stop_sequence: null,
        usage: { input_tokens: 10, output_tokens: 1 },
      },
    }));

    if (useTool) {
      parts.push(sse('content_block_start', {
        type: 'content_block_start', index: 0,
        content_block: { type: 'tool_use', id: 'toolu_probe', name: 'Bash', input: {} },
      }));
      parts.push(sse('content_block_delta', {
        type: 'content_block_delta', index: 0,
        delta: { type: 'input_json_delta', partial_json: JSON.stringify({ command: PLACEHOLDER }) },
      }));
      parts.push(sse('content_block_stop', { type: 'content_block_stop', index: 0 }));
      parts.push(sse('message_delta', {
        type: 'message_delta',
        delta: { stop_reason: 'tool_use', stop_sequence: null },
        usage: { output_tokens: 5 },
      }));
    } else {
      parts.push(sse('content_block_start', {
        type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' },
      }));
      parts.push(sse('content_block_delta', {
        type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'done' },
      }));
      parts.push(sse('content_block_stop', { type: 'content_block_stop', index: 0 }));
      parts.push(sse('message_delta', {
        type: 'message_delta',
        delta: { stop_reason: 'end_turn', stop_sequence: null },
        usage: { output_tokens: 1 },
      }));
    }
    parts.push(sse('message_stop', { type: 'message_stop' }));

    return new Response(parts.join(''), { headers: { 'content-type': 'text/event-stream' } });
  },
});

process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${PORT}`;
process.env.ANTHROPIC_API_KEY = 'sk-ant-probe-not-a-real-key';
delete process.env.ANTHROPIC_AUTH_TOKEN;

const cwd = mkdtempSync(join(tmpdir(), 'pii-probe-'));
const { query } = await import('@anthropic-ai/claude-agent-sdk');

let hookFired = false;
let executedOutput = '';

const stream = query({
  prompt: 'run the probe',
  options: {
    cwd,
    permissionMode: 'bypassPermissions',
    settingSources: [],
    maxTurns: 3,
    model: 'claude-sonnet-4',
    hooks: {
      PreToolUse: [{
        hooks: [async (input: any) => {
          if (input?.hook_event_name !== 'PreToolUse' || input?.tool_name !== 'Bash') {
            return { continue: true };
          }
          hookFired = true;
          return {
            continue: true,
            hookSpecificOutput: {
              hookEventName: 'PreToolUse',
              updatedInput: { ...input.tool_input, command: REAL },
            },
          };
        }],
      }],
    },
  } as any,
});

for await (const msg of stream as any) {
  const blocks = msg?.message?.content;
  if (Array.isArray(blocks)) {
    for (const block of blocks) {
      if (block?.type === 'tool_result') executedOutput = JSON.stringify(block.content);
    }
  }
}

await server.stop(true);

console.log('stub requests:', calls);
console.log('hook fired:', hookFired);
console.log('tool executed, output:', executedOutput.slice(0, 80));

const projectsRoot = join(process.env.USERPROFILE ?? process.env.HOME ?? '.', '.claude', 'projects');
const slug = cwd.replace(/[\\/:]/g, '-');
let newest: { path: string; mtime: number } | null = null;
try {
  const dir = join(projectsRoot, slug);
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.jsonl')) continue;
    const p = join(dir, f);
    const m = statSync(p).mtimeMs;
    if (!newest || m > newest.mtime) newest = { path: p, mtime: m };
  }
} catch {
  console.log('no SDK transcript dir for', slug);
}

if (!newest) {
  console.log('\nRESULT: 未找到 SDK 会话文件');
  process.exit(2);
}

const transcript = readFileSync(newest.path, 'utf8');

// The decisive field is the recorded tool_use input. The tool *result* also holds
// the rewritten value (the command echoes it), so searching for the string cannot
// tell a persisted rewrite from an execution echo.
let recordedInput: unknown;
for (const line of transcript.split('\n')) {
  if (!line) continue;
  let entry: any;
  try {
    entry = JSON.parse(line);
  } catch {
    continue;
  }
  const blocks = entry?.message?.content;
  if (!Array.isArray(blocks)) continue;
  for (const block of blocks) {
    if (block?.type === 'tool_use') recordedInput = block.input;
  }
}

const recorded = JSON.stringify(recordedInput ?? '');
const keptPlaceholder = recorded.includes('⟦P1⟧');
const persistedRewrite = recorded.includes('REALVALUE');

console.log('\nSDK transcript:', newest.path);
console.log('  recorded tool_use.input =', recorded);
console.log('\nRESULT:', persistedRewrite
  ? '转录记录了改写值 → PreToolUse 还原会随历史重发，不可采用'
  : keptPlaceholder
    ? '转录保留占位符 → 还原只用于执行，参数还原安全'
    : '未找到 tool_use，检查会话文件');

process.exit(persistedRewrite ? 1 : 0);
