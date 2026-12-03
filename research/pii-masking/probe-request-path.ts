/**
 * Throwaway probe: can a masking layer sit on the interceptor's request path?
 *
 *   bun research/pii-masking/probe-request-path.ts
 *
 * Answers what the design depends on:
 *   1. does the interceptor hand us every request body, parsed and re-serialisable?
 *   2. does tool output (tool_result) arrive through the same body?
 *   3. can we unmask the SSE stream when the network splits it anywhere - mid-line,
 *      mid-JSON, and mid-placeholder?
 */
process.env.ANTHROPIC_BASE_URL = 'https://api.example.test';
delete process.env.CRAFT_INTERCEPTOR_DISABLE_AUTO_INSTALL;

const MASK: Record<string, string> = { '周敏': '⟦P1⟧', '王鸿雁': '⟦P2⟧' };
const UNMASK: Record<string, string> = { '⟦P1⟧': '周敏', '⟦P2⟧': '王鸿雁' };

let upstreamBody: any = null;

const SSE_LINES = [
  'event: message_start',
  'data: {"type":"message_start","message":{"id":"m1","type":"message","role":"assistant","model":"x","content":[],"stop_reason":null,"stop_sequence":null,"usage":{"input_tokens":1,"output_tokens":1}}}',
  '',
  'event: content_block_start',
  'data: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}',
  '',
  // first placeholder is split across two deltas on purpose
  'event: content_block_delta',
  'data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"存款人是⟦P"}}',
  '',
  'event: content_block_delta',
  'data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"1⟧，另一人是⟦P2⟧。"}}',
  '',
  'event: content_block_stop',
  'data: {"type":"content_block_stop","index":0}',
  '',
  'event: message_stop',
  'data: {"type":"message_stop"}',
  '',
  '',
].join('\n');

const SSE = SSE_LINES;

/** Split into deliberately hostile chunks: every 7 bytes. Cuts lines and JSON. */
function hostileChunks(text: string, size = 7): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out;
}

globalThis.fetch = (async (_url: any, init: any) => {
  upstreamBody = JSON.parse(init.body);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const enc = new TextEncoder();
      for (const chunk of hostileChunks(SSE)) controller.enqueue(enc.encode(chunk));
      controller.close();
    },
  });
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}) as typeof fetch;

await import('../../packages/shared/src/unified-network-interceptor.ts'); // installs itself
const intercepted = globalThis.fetch;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function maskText(s: string): string {
  let out = s;
  for (const [k, v] of Object.entries(MASK)) out = out.split(k).join(v);
  return out;
}

function walk(node: any): any {
  if (typeof node === 'string') return maskText(node);
  if (Array.isArray(node)) return node.map(walk);
  if (node && typeof node === 'object') {
    const out: any = {};
    for (const [k, v] of Object.entries(node)) out[k] = walk(v);
    return out;
  }
  return node;
}

globalThis.fetch = (async (url: any, init: any) => {
  const masked = walk(JSON.parse(init.body));
  const res = await intercepted(url, { ...init, body: JSON.stringify(masked) });
  if (!(res.headers.get('content-type') ?? '').includes('text/event-stream')) return res;

  // Two independent buffers: complete SSE lines, and a trailing partial placeholder.
  let lineBuf = '';
  let hold = '';

  const unmaskText = (s: string): string => {
    let buf = hold + s;
    hold = '';
    const partial = buf.match(/⟦[^⟧]*$/);
    if (partial) {
      hold = partial[0];
      buf = buf.slice(0, -partial[0].length);
    }
    for (const [k, v] of Object.entries(UNMASK)) buf = buf.split(k).join(v);
    return buf;
  };

  const rewrite = (line: string): string => {
    if (!line.startsWith('data: ')) return line;
    let payload: any;
    try {
      payload = JSON.parse(line.slice(6));
    } catch {
      return line; // not JSON (e.g. [DONE]); leave untouched
    }
    if (payload?.delta?.type === 'text_delta' && typeof payload.delta.text === 'string') {
      payload.delta.text = unmaskText(payload.delta.text);
      return 'data: ' + JSON.stringify(payload);
    }
    if (payload?.delta?.type === 'input_json_delta' && typeof payload.delta.partial_json === 'string') {
      // tool arguments stream as JSON fragments; unmask inside the escaped string
      payload.delta.partial_json = unmaskText(payload.delta.partial_json);
      return 'data: ' + JSON.stringify(payload);
    }
    return line;
  };

  const transformed = res.body!.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        lineBuf += decoder.decode(chunk, { stream: true });
        const lines = lineBuf.split('\n');
        lineBuf = lines.pop() ?? ''; // last piece may be a partial line
        if (lines.length === 0) return;
        const out = lines.map(rewrite).join('\n') + '\n';
        controller.enqueue(encoder.encode(out));
      },
      flush(controller) {
        const tail = lineBuf;
        lineBuf = '';
        if (!tail) return;
        controller.enqueue(encoder.encode(rewrite(tail) + '\n'));
      },
    }),
  );
  return new Response(transformed, { status: res.status, headers: res.headers });
}) as typeof fetch;

const requestBody = {
  model: 'claude-sonnet-4',
  max_tokens: 64,
  system: '你正在协助处理案卷，当事人周敏的资料见附件。',
  messages: [
    { role: 'user', content: [{ type: 'text', text: '请总结这份材料。' }] },
    { role: 'assistant', content: [{ type: 'tool_use', id: 'tu1', name: 'Read', input: { path: '/case/周敏.txt' } }] },
    {
      role: 'user',
      content: [{ type: 'tool_result', tool_use_id: 'tu1', content: '庭审记录：王鸿雁称……手机 13812345678。' }],
    },
  ],
};

const res = await globalThis.fetch('https://api.example.test/v1/messages', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(requestBody),
});
const text = await res.text();
const sent = JSON.stringify(upstreamBody);

// Concatenate what a real client would accumulate from the deltas.
let streamed = '';
for (const line of text.split('\n')) {
  if (!line.startsWith('data: ')) continue;
  try {
    const payload = JSON.parse(line.slice(6));
    if (payload?.delta?.text) streamed += payload.delta.text;
  } catch {
    /* ignore */
  }
}

const checks: Array<[string, boolean]> = [
  ['1 请求体被拦截并重写', upstreamBody !== null],
  ['2 系统提示里的姓名换成占位符', sent.includes('⟦P1⟧') && !sent.includes('周敏')],
  ['3 tool_result 在同一 body 里被掩码', sent.includes('⟦P2⟧') && !sent.includes('王鸿雁')],
  ['4 tool_use.input 也被掩码', sent.includes('/case/⟦P1⟧.txt')],
  ['5 tool_use_id 未被误改', sent.includes('"tool_use_id":"tu1"')],
  ['6 逐字节切分后 SSE 结构仍完好', text.includes('event: message_stop') && (text.match(/data: /g) ?? []).length === 6],
  ['7 还原后的整句正确', streamed === '存款人是周敏，另一人是王鸿雁。'],
  ['8 输出里不残留占位符', !streamed.includes('⟦')],
];

let failed = 0;
for (const [name, ok] of checks) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failed += 1;
}

console.log('\n上游 system：', upstreamBody?.system);
console.log('上游 tool_result：', upstreamBody?.messages?.[2]?.content?.[0]?.content);
console.log('客户端拼接：', JSON.stringify(streamed));
console.log('SSE 分块数：', hostileChunks(SSE).length, '（每块 7 字节）');

if (failed) {
  console.log(`\n${failed} 项未通过`);
  process.exit(1);
}
console.log('\n全部通过');
