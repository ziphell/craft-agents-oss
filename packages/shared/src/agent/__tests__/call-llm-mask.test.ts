import { describe, expect, it } from 'bun:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { buildCallLlmRequest } from '../llm-tool.ts';

describe('call_llm and what leaves for the second model', () => {
  it('masks the file it read, and leaves the prompt alone', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'call-llm-'));
    const file = join(dir, '张伟-form.txt');
    await writeFile(file, '姓名 张伟，电话 13800138000', 'utf8');
    try {
      const masked: string[] = [];
      const request = await buildCallLlmRequest(
        {
          // What the model wrote — it has only ever seen placeholders, so this must not change.
          prompt: '请总结 ⟦PER-RT273⟧ 的登记表',
          attachments: [file],
        },
        {
          backendName: 'test',
          sessionPath: dir,
          maskText: async (text) => {
            masked.push(text);
            return text.replace('张伟', '⟦PER-RT273⟧').replace('13800138000', '⟦PHN-RP09N⟧');
          },
        },
      );
      // The file content and its filename both went through masking...
      expect(masked).toHaveLength(2);
      expect(request.prompt).toContain('⟦PER-RT273⟧');
      expect(request.prompt).not.toContain('张伟');
      expect(request.prompt).not.toContain('13800138000');
      // ...and the model's own words were not handed to the masker at all.
      expect(request.prompt).toContain('请总结 ⟦PER-RT273⟧ 的登记表');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
