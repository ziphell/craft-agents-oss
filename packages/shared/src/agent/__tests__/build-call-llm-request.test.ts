/**
 * Tests for buildCallLlmRequest() — the shared pre-execution pipeline
 * used by PiAgent's call_llm PreToolUse intercept.
 *
 * Tests cover input validation, attachment processing, schema injection,
 * and vision-model routing for image attachments.
 */
import { describe, it, expect } from 'bun:test';
import { buildCallLlmRequest } from '../llm-tool.ts';
import { join } from 'path';
import { writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'node:os';

// ============================================================
// Test fixtures
// ============================================================

const TMP_DIR = join(import.meta.dir, '__tmp_build_call_llm__');

function setupFixtures() {
  mkdirSync(TMP_DIR, { recursive: true });
  writeFileSync(join(TMP_DIR, 'test.ts'), 'const x = 1;\nconst y = 2;\n');
  writeFileSync(join(TMP_DIR, 'empty.ts'), '');
  writeFileSync(join(TMP_DIR, 'image.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47])); // PNG header
}

function cleanupFixtures() {
  rmSync(TMP_DIR, { recursive: true, force: true });
}

// ============================================================
// Tests
// ============================================================

describe('buildCallLlmRequest()', () => {
  // Setup/teardown
  setupFixtures();
  // Note: cleanup at end of file via process.on

  // --- Validation ---

  it('throws on empty prompt', async () => {
    await expect(
      buildCallLlmRequest({ prompt: '' }, { backendName: 'Test' })
    ).rejects.toThrow('Prompt is required');
  });

  it('throws on whitespace-only prompt', async () => {
    await expect(
      buildCallLlmRequest({ prompt: '   ' }, { backendName: 'Test' })
    ).rejects.toThrow('Prompt is required');
  });

  it('throws on missing prompt', async () => {
    await expect(
      buildCallLlmRequest({} as Record<string, unknown>, { backendName: 'Test' })
    ).rejects.toThrow('Prompt is required');
  });

  // --- Basic request ---

  it('builds request from prompt-only input', async () => {
    const result = await buildCallLlmRequest(
      { prompt: 'Summarize this' },
      { backendName: 'Test' }
    );
    expect(result.prompt).toBe('Summarize this');
    expect(result.systemPrompt).toBeUndefined();
    expect(result.model).toBeUndefined();
  });

  it('passes through systemPrompt', async () => {
    const result = await buildCallLlmRequest(
      { prompt: 'test', systemPrompt: 'Be concise' },
      { backendName: 'Test' }
    );
    expect(result.systemPrompt).toContain('Be concise');
  });

  it('passes through maxTokens and temperature', async () => {
    const result = await buildCallLlmRequest(
      { prompt: 'test', maxTokens: 1000, temperature: 0.5 },
      { backendName: 'Test' }
    );
    expect(result.maxTokens).toBe(1000);
    expect(result.temperature).toBe(0.5);
  });

  // --- Attachments ---

  it('processes text file attachments', async () => {
    const result = await buildCallLlmRequest(
      { prompt: 'Summarize', attachments: [join(TMP_DIR, 'test.ts')] },
      { backendName: 'Test' }
    );
    expect(result.prompt).toContain('<file path="test.ts">');
    expect(result.prompt).toContain('const x = 1;');
    expect(result.prompt).toContain('Summarize');
  });

  it('refuses an absolute attachment outside the session and allowed roots', async () => {
    await expect(
      buildCallLlmRequest(
        { prompt: 'Summarize', attachments: [join(TMP_DIR, 'test.ts')] },
        {
          backendName: 'Test',
          sessionPath: join(TMP_DIR, 'session'),
          allowedAttachmentRoots: [join(TMP_DIR, 'workspace')],
        },
      ),
    ).rejects.toThrow(/outside this conversation and workspace/);
  });

  it('accepts an absolute attachment inside an allowed root', async () => {
    const result = await buildCallLlmRequest(
      { prompt: 'Summarize', attachments: [join(TMP_DIR, 'test.ts')] },
      { backendName: 'Test', sessionPath: join(TMP_DIR, 'session'), allowedAttachmentRoots: [TMP_DIR] },
    );
    expect(result.prompt).toContain('const x = 1;');
  });

  it('rejects image attachments', async () => {
    await expect(
      buildCallLlmRequest(
        { prompt: 'test', attachments: [join(TMP_DIR, 'image.png')] },
        { backendName: 'Codex' }
      )
    ).rejects.toThrow('Image attachments are not supported in Codex mode');
  });

  it('accepts an image when a vision model is resolvable, and routes it there', async () => {
    const result = await buildCallLlmRequest(
      { prompt: 'What is in this?', attachments: [join(TMP_DIR, 'image.png')] },
      { backendName: 'Test', getImageModel: () => 'vision-1' }
    );
    expect(result.model).toBe('vision-1');
    expect(result.images?.length).toBe(1);
  });

  it('masks an image before it is added to the request', async () => {
    const seen: string[] = [];
    const result = await buildCallLlmRequest(
      { prompt: 'What is in this?', attachments: [join(TMP_DIR, 'image.png')] },
      {
        backendName: 'Test',
        getImageModel: () => 'vision-1',
        maskImage: async (_data, mimeType) => {
          seen.push(mimeType);
          return { data: 'MASKED', mimeType: 'image/png' };
        },
      }
    );
    expect(seen).toEqual(['image/png']);
    expect(result.images?.[0]).toEqual({ data: 'MASKED', mimeType: 'image/png' });
  });

  it('rejects missing file attachments', async () => {
    await expect(
      buildCallLlmRequest(
        { prompt: 'test', attachments: ['/nonexistent/file.ts'] },
        { backendName: 'Test' }
      )
    ).rejects.toThrow('File not found');
  });

  it('reuses prepared text content for a second question about the same file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'call-llm-cache-'));
    try {
      const session = join(dir, 'session');
      mkdirSync(session, { recursive: true });
      const file = join(dir, 'notes.txt');
      writeFileSync(file, 'Customer 张伟 called.', 'utf8');
      const masked: string[] = [];
      const options = {
        backendName: 'Test',
        sessionPath: session,
        maskText: async (text: string) => {
          masked.push(text);
          return text.replace('张伟', '⟦PER-1⟧');
        },
        getMaskingFingerprint: () => 'mask-a',
      };

      const first = await buildCallLlmRequest({ prompt: 'Summarize', attachments: [file] }, options);
      expect(masked).toHaveLength(2);
      expect(first.prompt).toContain('⟦PER-1⟧');

      const second = await buildCallLlmRequest({ prompt: 'List issues', attachments: [file] }, options);
      expect(masked).toHaveLength(2);
      expect(second.prompt).toContain('⟦PER-1⟧');
      expect(second.prompt).toContain('List issues');
      const prefix = first.prompt.slice(0, first.prompt.indexOf('Summarize'));
      expect(second.prompt.startsWith(prefix)).toBe(true);

      // A different masking fingerprint cannot reuse content masked under the old rules.
      await buildCallLlmRequest(
        { prompt: 'Again', attachments: [file] },
        { ...options, getMaskingFingerprint: () => 'mask-b' },
      );
      expect(masked.length).toBe(4);

      // A changed file is a new input.
      writeFileSync(file, 'Customer 张伟 called twice.', 'utf8');
      await buildCallLlmRequest({ prompt: 'After edit', attachments: [file] }, options);
      expect(masked.length).toBe(6);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('reuses masked image bytes for a second question about the same image', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'call-llm-image-cache-'));
    try {
      const session = join(dir, 'session');
      mkdirSync(session, { recursive: true });
      const image = join(dir, 'shot.png');
      writeFileSync(image, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
      let masks = 0;
      const options = {
        backendName: 'Test',
        sessionPath: session,
        getImageModel: () => 'vision-1',
        getMaskingFingerprint: () => 'image-mask-a',
        maskImage: async (data: string, mimeType: string) => {
          masks += 1;
          return { data: `MASKED:${data}`, mimeType };
        },
      };

      const first = await buildCallLlmRequest({ prompt: 'Describe', attachments: [image] }, options);
      expect(masks).toBe(1);
      expect(first.model).toBe('vision-1');

      const second = await buildCallLlmRequest({ prompt: 'What colour?', attachments: [image] }, options);
      expect(masks).toBe(1);
      expect(second.model).toBe('vision-1');
      expect(second.images).toEqual(first.images);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // --- Schema injection ---

  it('appends outputFormat schema instruction to the end of the prompt, not the systemPrompt', async () => {
    const result = await buildCallLlmRequest(
      { prompt: 'test', outputFormat: 'summary' },
      { backendName: 'Test' }
    );
    expect(result.systemPrompt).toBeUndefined();
    expect(result.prompt).toContain('JSON');
    expect(result.prompt).toContain('summary');
    expect(result.prompt).toContain('key_points');
    // The schema instruction is a suffix: the question stays ahead of it.
    expect(result.prompt.indexOf('test')).toBeLessThan(result.prompt.indexOf('JSON'));
  });

  it('appends custom outputSchema instruction to the end of the prompt', async () => {
    const schema = {
      type: 'object',
      properties: { name: { type: 'string' } },
      required: ['name'],
    };
    const result = await buildCallLlmRequest(
      { prompt: 'test', outputSchema: schema },
      { backendName: 'Test' }
    );
    expect(result.systemPrompt).toBeUndefined();
    expect(result.prompt).toContain('"name"');
    expect(result.prompt).toContain('JSON');
  });

  it('leaves the systemPrompt untouched when a schema is chosen', async () => {
    const result = await buildCallLlmRequest(
      { prompt: 'test', systemPrompt: 'Custom instructions', outputFormat: 'classification' },
      { backendName: 'Test' }
    );
    expect(result.systemPrompt).toBe('Custom instructions');
    expect(result.systemPrompt).not.toContain('category');
    expect(result.prompt).toContain('category');
  });

  it('keeps systemPrompt and attachment prefix identical across calls with different prompts and schemas', async () => {
    const base = {
      systemPrompt: 'Custom instructions',
      attachments: [join(TMP_DIR, 'test.ts')],
    };
    const first = await buildCallLlmRequest(
      { ...base, prompt: 'Summarize', outputFormat: 'summary' },
      { backendName: 'Test' }
    );
    const second = await buildCallLlmRequest(
      { ...base, prompt: 'List the issues', outputFormat: 'analysis' },
      { backendName: 'Test' }
    );
    expect(second.systemPrompt).toBe(first.systemPrompt);
    // Everything in front of the question is byte-identical.
    const prefix = first.prompt.slice(0, first.prompt.indexOf('Summarize'));
    expect(prefix).toContain('<file path="test.ts">');
    expect(second.prompt.startsWith(prefix)).toBe(true);
  });

  it('includes outputSchema in returned request from outputFormat', async () => {
    const result = await buildCallLlmRequest(
      { prompt: 'test', outputFormat: 'summary' },
      { backendName: 'Test' }
    );
    expect(result.outputSchema).toBeDefined();
    expect((result.outputSchema as Record<string, unknown>).type).toBe('object');
  });

  it('includes custom outputSchema in returned request', async () => {
    const schema = {
      type: 'object',
      properties: { name: { type: 'string' } },
      required: ['name'],
    };
    const result = await buildCallLlmRequest(
      { prompt: 'test', outputSchema: schema },
      { backendName: 'Test' }
    );
    expect(result.outputSchema).toEqual(schema);
  });

  it('does not include outputSchema when no schema specified', async () => {
    const result = await buildCallLlmRequest(
      { prompt: 'test' },
      { backendName: 'Test' }
    );
    expect(result.outputSchema).toBeUndefined();
  });
});

// Cleanup
process.on('exit', () => {
  try { cleanupFixtures(); } catch {}
});
