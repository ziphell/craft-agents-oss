/**
 * Does `call_llm` carry file contents into the prompt?
 *
 *   bun research/pii-masking/probe-call-llm.ts
 *
 * `call_llm` is a second outbound path: a tool whose prompt we assemble and hand
 * to the same SDK `query()`. If the attachments are inlined as text, masking has
 * to run over the *built* prompt rather than the caller's `prompt` argument, or
 * the file's contents travel unmasked.
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { buildCallLlmRequest } from '../../packages/shared/src/agent/llm-tool.ts';

const marker = `FILECONTENT-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
const userMarker = `USERPROMPT-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

const dir = mkdtempSync(join(tmpdir(), 'pii-call-llm-'));
const file = join(dir, '交接-周敏.txt');
writeFileSync(file, `庭审记录：${marker}\n当事人周敏，电话 13812345678。\n`, 'utf8');

const request = await buildCallLlmRequest(
  { prompt: `总结这份材料。${userMarker}`, attachments: [file] },
  { backendName: 'probe' },
);

const prompt = request.prompt ?? '';
const checks: Array<[string, boolean]> = [
  ['1 调用方的 prompt 进入外发文本', prompt.includes(userMarker)],
  ['2 附件正文被内联进 prompt', prompt.includes(marker)],
  ['3 文件名也随 <file path> 一起外发', prompt.includes('交接-周敏')],
  ['4 结构化号码原样在 prompt 里（此层不做正则）', prompt.includes('13812345678')],
];

let failed = 0;
for (const [name, ok] of checks) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failed += 1;
}

console.log('\n--- 外发 prompt（截断）---');
console.log(prompt.slice(0, 400));
console.log('--- 长度:', prompt.length, '字符');
console.log('--- images:', (request.images ?? []).length);

process.exit(failed ? 1 : 0);
