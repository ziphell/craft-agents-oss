import { describe, expect, it } from 'bun:test';

import { isMaskedRequest, maskPayload, unwrapMasked } from '../payload.ts';
import { termsDetector } from '../terms.ts';
import type { MaskMap } from '../types.ts';

const salt = new TextEncoder().encode('payload-test');

const mapWith = (entries: Array<[id: string, value: string, type: 'PER' | 'PHN' | 'TRM']>): MaskMap => ({
  salt,
  entries: new Map(entries.map(([id, value, type]) => [id, { value, type }])),
});

const EMPTY: MaskMap = { salt, entries: new Map() };

describe('maskPayload', () => {
  it('runs the detectors over prose fields', async () => {
    const payload = {
      model: 'deepseek-flash',
      system: '客户 张伟 的资料',
      messages: [{ role: 'user', content: [{ type: 'text', text: '电话 13800138000' }] }],
    };
    const result = await maskPayload(payload, { map: EMPTY, terms: ['张伟'] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const masked = result.masked.payload;
    const report = result.report;

    expect(masked.system).not.toContain('张伟');
    expect(masked.messages[0]!.content[0]!.text).not.toContain('13800138000');
    expect(report.prose).toBe(2);
    expect(report.residual).toEqual([]);
    expect(report.errors).toBe(0);
  });

  it('only replaces known values in tool arguments, so a command keeps working', async () => {
    const map = mapWith([['BBBBB', '张伟', 'PER']]);
    const payload = {
      messages: [
        {
          role: 'assistant',
          content: [{ type: 'tool_use', id: 't1', name: 'bash', input: { command: 'grep 张伟 /tmp/张伟.log' } }],
        },
      ],
    };
    const result = await maskPayload(payload, { map });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const masked = result.masked.payload;
    const report = result.report;

    expect(masked.messages[0]!.content[0]!.input.command).toBe('grep ⟦PER-BBBBB⟧ /tmp/⟦PER-BBBBB⟧.log');
    // no detector ran on that string, so nothing new was discovered there
    expect(report.prose).toBe(0);
    expect(report.known).toBeGreaterThan(0);
  });

  it('skips bytes and protocol, and counts them', async () => {
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const payload = {
      model: 'deepseek-flash',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/png', data: png } },
            { type: 'text', text: '看看这张图' },
          ],
        },
      ],
    };
    const result = await maskPayload(payload, { map: EMPTY });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const masked = result.masked.payload;
    const report = result.report;

    const [image, text] = masked.messages[0]!.content as Array<Record<string, any>>;
    expect(image!.source.data).toBe(png);
    expect(image!.source.media_type).toBe('image/png');
    expect(text!.text).toBe('看看这张图');
    expect(report.skippedFields).toBeGreaterThanOrEqual(3); // type, media_type, data
    expect(report.errors).toBe(0);
  });

  it('falls back to known-value replacement for an unknown field instead of skipping it', async () => {
    const map = mapWith([['CCCCC', '星云科技', 'TRM']]);
    const payload = { future_field: '客户是星云科技', nested: { deeper: '星云科技' } };
    const result = await maskPayload(payload, { map });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const masked = result.masked.payload;
    expect(masked.future_field).toBe('客户是⟦TRM-CCCCC⟧');
    expect((masked as any).nested.deeper).toBe('⟦TRM-CCCCC⟧');
  });

  it('refuses a prose field too large to inspect, instead of degrading quietly', async () => {
    const map = mapWith([['CCCCC', '星云科技', 'TRM']]);
    const payload = { content: `${'填充'.repeat(200)} 星云科技` };
    const result = await maskPayload(payload, { map, maxProseChars: 100 });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.failure.code).toBe('MASKING_TOO_LARGE');
    expect(result.failure.field).toBe('content');
    expect(result.report.tooLarge).toBe(1);
  });

  it('never mutates the input and never throws on odd shapes', async () => {
    const payload = { messages: [{ role: 'user', content: '张伟' }], weird: [1, null, true, { deep: '张伟' }] };
    const before = JSON.stringify(payload);
    const map = mapWith([['BBBBB', '张伟', 'PER']]);
    const result = await maskPayload(payload, { map });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const masked = result.masked.payload;
    const report = result.report;

    expect(JSON.stringify(payload)).toBe(before);
    expect(masked.messages[0]!.content).not.toBe('张伟');
    expect((masked.weird[3] as any).deep).toBe('⟦PER-BBBBB⟧');
    expect(report.errors).toBe(0);
  });

  it('keeps the map it built, so the next call reuses the same ids', async () => {
    const first = await maskPayload({ content: '电话 13800138000' }, { map: EMPTY });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = await maskPayload({ content: '再查 13800138000' }, { map: first.masked.map });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.masked.payload.content).toContain(String(first.masked.payload.content.slice(-9)));
  });
});

describe('a switch that is on never fails quietly', () => {
  const boom = {
    detect: () => {
      throw new Error('model exploded');
    },
  };

  it('refuses the payload when a detector throws, and never echoes the text', async () => {
    const payload = { content: '客户 张伟，电话 13800138000' };
    const result = await maskPayload(payload, { map: EMPTY, ner: boom });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.failure.code).toBe('MASKING_FAILED');
    expect(result.failure.field).toBe('content');
    expect(result.failure.message).not.toContain('张伟');
    expect(result.failure.message).not.toContain('13800138000');
    expect(result.report.errors).toBe(1);
  });

  it('refuses when a structured value survived masking', async () => {
    // terms-only detectors: the phone number is not a term, so it stays readable
    const payload = { content: '星云科技 联系人 13800138000' };
    const result = await maskPayload(payload, {
      map: EMPTY,
      detectors: [{ name: 'terms', detector: termsDetector(['星云科技']) }],
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.failure.code).toBe('MASKING_RESIDUAL');
    expect(result.report.residual.map((s) => s.type)).toEqual(['PHN']);
  });

  it('gives the model a visible marker instead, when the caller chose to keep going', async () => {
    const payload = { content: '星云科技 联系人 13800138000', other: '保留这句' };
    const result = await maskPayload(payload, {
      map: EMPTY,
      onFailure: 'redact',
      detectors: [{ name: 'terms', detector: termsDetector(['星云科技']) }],
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.masked.payload.content).toBe('⟦MASK-REFUSED⟧');
    expect(result.masked.payload.other).toBe('保留这句');
    expect(result.report.failedFields).toEqual(['content']);
  });

  it('an all-clear payload reports nothing failed', async () => {
    const result = await maskPayload({ content: '电话 13800138000' }, { map: EMPTY });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.report.failedFields).toEqual([]);
    expect(result.report.errors).toBe(0);
    expect(result.report.residual).toEqual([]);
  });
});

describe('the egress credential', () => {
  it('is minted by maskPayload and carries the map and the audit id', async () => {
    const result = await maskPayload({ content: '电话 13800138000' }, { map: EMPTY });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(isMaskedRequest(result.masked)).toBe(true);
    expect(result.masked.requestId).toMatch(/^m_/);
    expect(result.masked.map).toBeDefined();
    expect(result.masked.spans.length).toBe(1);
  });

  it('cannot be forged: a hand-built look-alike is refused when masking is required', () => {
    const fake = { payload: { content: '张伟' }, map: EMPTY };
    expect(isMaskedRequest(fake)).toBe(false);
    expect(() => unwrapMasked(fake, { required: true })).toThrow('masking refused');
  });

  it('passes the payload through when masking is not required', () => {
    const raw = { content: '张伟' };
    expect(unwrapMasked<typeof raw>(raw, { required: false })).toBe(raw);
  });

  it('opens the real credential', async () => {
    const result = await maskPayload({ content: '电话 13800138000' }, { map: EMPTY });
    if (!result.ok) return;
    const sent = unwrapMasked(result.masked as any, { required: true }) as { content: string };
    expect(sent.content).toContain('⟦PHN-');
    expect(sent.content).not.toContain('13800138000');
  });

  it('keeps the refusal free of the text it refused', async () => {
    const boom = { detect: () => { throw new Error('x'); } };
    const result = await maskPayload({ content: '张伟 13800138000' }, { map: EMPTY, ner: boom });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(JSON.stringify({ ...result.failure, message: result.failure.message })).not.toContain('张伟');
  });
});

describe('tool descriptions are a switch', () => {
  const payload = { tools: [{ name: 'search', description: '查询 星云科技 的客户 ⟦PER-AAAAA⟧' }] };

  it('runs the detectors by default (prose tier)', async () => {
    const result = await maskPayload(payload, { map: EMPTY, terms: ['星云科技'] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.masked.payload.tools[0]!.description).not.toContain('星云科技');
    expect(result.report.prose).toBe(1);
  });

  it('only replaces known values when the switch is off — a tool stays usable', async () => {
    const map = mapWith([['BBBBB', '星云科技', 'TRM']]);
    const result = await maskPayload(payload, { map, terms: ['星云科技'], descriptions: 'known' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // already-known value replaced, nothing new detected, description stays prose
    expect(result.masked.payload.tools[0]!.description).toContain('⟦TRM-BBBBB⟧');
    expect(result.report.prose).toBe(0);
    expect(result.report.known).toBeGreaterThan(0);
    // the tool name is never touched either way
    expect(result.masked.payload.tools[0]!.name).toBe('search');
  });

  it('leaves a description untouched when skipped — static text is not rewritten', async () => {
    const map = mapWith([['BBBBB', '星云科技', 'TRM']]);
    const result = await maskPayload(payload, { map, terms: ['星云科技'], descriptions: 'skip' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // Not detected and not known-value replaced: the description is exactly what was authored.
    expect(result.masked.payload.tools[0]!.description).toBe('查询 星云科技 的客户 ⟦PER-AAAAA⟧');
    expect(result.report.prose).toBe(0);
    expect(result.report.skippedFields).toBeGreaterThan(0);
    expect(result.masked.payload.tools[0]!.name).toBe('search');
  });
});
