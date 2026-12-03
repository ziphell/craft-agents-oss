/**
 * Probe: what a masking layer can see on the outbound path.
 *
 *   bun research/pii-masking/probe-request-path.ts
 *
 * Desensitisation protects what leaves the process, so this only checks the
 * request direction. The response is deliberately not transformed here:
 *
 *   - the tool arguments have to be restored before a tool runs, and that happens
 *     in a PreToolUse hook via `updatedInput` (the SDK supports it; this repo
 *     already rewrites tool input that way at claude-agent.ts:1379);
 *   - the text a person reads is restored once, when the assistant message is
 *     complete. Doing it in the SSE stream buys nothing and costs line buffering,
 *     a held-back partial placeholder, and per-event JSON parsing.
 *
 * What this proves, in order: the body is parsed and re-serialisable; the system
 * prompt, tool_result and tool_use.input all travel in that one body; identifiers
 * survive a naive string walk untouched.
 */
process.env.ANTHROPIC_BASE_URL = 'https://api.example.test';
delete process.env.CRAFT_INTERCEPTOR_DISABLE_AUTO_INSTALL;

const MASK: Record<string, string> = { '周敏': '⟦P1⟧', '王鸿雁': '⟦P2⟧' };

let upstreamBody: any = null;

globalThis.fetch = (async (_url: any, init: any) => {
  upstreamBody = JSON.parse(init.body);
  return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;

await import('../../packages/shared/src/unified-network-interceptor.ts'); // installs itself
const intercepted = globalThis.fetch;

function maskText(value: string): string {
  let out = value;
  for (const [real, token] of Object.entries(MASK)) out = out.split(real).join(token);
  return out;
}

function walk(node: any): any {
  if (typeof node === 'string') return maskText(node);
  if (Array.isArray(node)) return node.map(walk);
  if (node && typeof node === 'object') {
    const out: any = {};
    for (const [key, value] of Object.entries(node)) out[key] = walk(value);
    return out;
  }
  return node;
}

globalThis.fetch = (async (url: any, init: any) => {
  const masked = walk(JSON.parse(init.body));
  return intercepted(url, { ...init, body: JSON.stringify(masked) });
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

await globalThis.fetch('https://api.example.test/v1/messages', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(requestBody),
});

const sent = JSON.stringify(upstreamBody);
const checks: Array<[string, boolean]> = [
  ['1 请求体被拦截并重写', upstreamBody !== null],
  ['2 系统提示里的姓名换成占位符', sent.includes('⟦P1⟧') && !sent.includes('周敏')],
  ['3 tool_result 在同一 body 里被掩码', sent.includes('⟦P2⟧') && !sent.includes('王鸿雁')],
  ['4 tool_use.input 也被掩码', sent.includes('/case/⟦P1⟧.txt')],
  ['5 tool_use_id 未被误伤', sent.includes('"tool_use_id":"tu1"')],
  ['6 结构化号码未被正则会话误改（此层不做结构化）', sent.includes('13812345678')],
];

let failed = 0;
for (const [name, ok] of checks) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failed += 1;
}

console.log('\n上游 system：', upstreamBody?.system);
console.log('上游 tool_result：', upstreamBody?.messages?.[2]?.content?.[0]?.content);
console.log('上游 tool_use.input：', JSON.stringify(upstreamBody?.messages?.[1]?.content?.[0]?.input));

if (failed) {
  console.log(`\n${failed} 项未通过`);
  process.exit(1);
}
console.log('\n全部通过');
