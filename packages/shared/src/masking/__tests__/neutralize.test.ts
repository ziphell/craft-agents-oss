import { describe, expect, it } from 'bun:test';

import { neutralizeMessages } from '../neutralize.ts';
import { replaceKnownValues } from '../replace.ts';
import { maskForRequest } from '../pipeline.ts';
import type { EntityType, MaskMap } from '../types.ts';

/** A map built by hand, so the test is about rewriting and not about detection. */
const mapWith = (entries: Array<[id: string, value: string, type: EntityType]>): MaskMap => ({
  salt: new Uint8Array(32),
  entries: new Map(entries.map(([id, value, type]) => [id, { value, type }])),
});

const PHONE = mapWith([['AAAAA', '13800138000', 'PHN']]);
const PERSON = mapWith([['BBBBB', '张伟', 'PER']]);
const BOTH = mapWith([
  ['AAAAA', '13800138000', 'PHN'],
  ['BBBBB', '张伟', 'PER'],
]);

describe('replaceKnownValues', () => {
  it('replaces a known value with its own placeholder', () => {
    const out = replaceKnownValues('再确认一下 13800138000 是否有效', PHONE);
    expect(out.text).toBe('再确认一下 ⟦PHN-AAAAA⟧ 是否有效');
    expect(out.replacements).toBe(1);
    expect(out.ids).toEqual(['AAAAA']);
  });

  it('leaves an existing placeholder alone, and still replaces its neighbour', () => {
    const out = replaceKnownValues('⟦PER-BBBBB⟧ 的电话是 13800138000', BOTH);
    expect(out.text).toBe('⟦PER-BBBBB⟧ 的电话是 ⟦PHN-AAAAA⟧');
    expect(out.replacements).toBe(1);
  });

  it('replaces the longest value first', () => {
    const map = mapWith([
      ['CCCCC', '星云科技', 'TRM'],
      ['DDDDD', '星云', 'TRM'],
    ]);
    const out = replaceKnownValues('北京星云科技有限公司', map);
    expect(out.text).toBe('北京⟦TRM-CCCCC⟧有限公司');
    expect(out.replacements).toBe(1);
  });

  it('skips a value too short to be safe, and reports it', () => {
    const map = mapWith([
      ['EEEEE', '李', 'TRM'],
      ['BBBBB', '张伟', 'PER'],
    ]);
    const out = replaceKnownValues('李明与张伟', map);
    expect(out.text).toBe('李明与⟦PER-BBBBB⟧');
    expect(out.skipped).toEqual(['李']);
  });

  it('is idempotent', () => {
    const once = replaceKnownValues('张伟 13800138000', BOTH);
    const twice = replaceKnownValues(once.text, BOTH);
    expect(twice.text).toBe(once.text);
    expect(twice.replacements).toBe(0);
  });
});

describe('neutralizeMessages', () => {
  it('covers assistant text, tool arguments and tool results in one pass', () => {
    const history = [
      { role: 'user', content: '客户是张伟，电话 13800138000' },
      { role: 'assistant', content: '好的，张伟的联系方式我记下了。' },
      { role: 'assistant', content: [{ type: 'tool_use', id: 't1', name: 'Read', input: { path: '/客户/张伟.docx' } }] },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: '张伟.docx: 13800138000' }] },
    ];

    const { messages, report } = neutralizeMessages(history, BOTH);
    const json = JSON.stringify(messages);

    expect(json).not.toContain('张伟');
    expect(json).not.toContain('13800138000');
    expect(json).toContain('/客户/⟦PER-BBBBB⟧.docx');
    // structure untouched
    expect(json).toContain('"tool_use_id":"t1"');
    expect(json).toContain('"name":"Read"');
    expect(report.replacements).toBeGreaterThanOrEqual(6);
    expect(report.ids.sort()).toEqual(['AAAAA', 'BBBBB']);
  });

  it('does not mutate the input', () => {
    const history = [{ role: 'user', content: '张伟在这里' }];
    const { messages } = neutralizeMessages(history, PERSON);
    expect(history[0]!.content).toBe('张伟在这里');
    expect(messages[0]!.content).toBe('⟦PER-BBBBB⟧在这里');
  });

  it('is safe to run twice, which is what makes the upgrade retryable', () => {
    const history = [{ role: 'user', content: '张伟 13800138000' }];
    const once = neutralizeMessages(history, BOTH);
    const twice = neutralizeMessages(once.messages, BOTH);
    expect(JSON.stringify(twice.messages)).toBe(JSON.stringify(once.messages));
    expect(twice.report.replacements).toBe(0);
  });

  it('agrees with the masker: what maskForRequest hid can be found again by the rewrite', async () => {
    const salt = new TextEncoder().encode('integration');
    const terms = ['星云科技'];
    const first = await maskForRequest('客户 星云科技，电话 13800138000', { salt, terms });
    expect(first.spans.length).toBe(2);

    // a history line that still says the same things in the clear
    const line = '星云科技的电话是 13800138000';
    const { messages } = neutralizeMessages([{ role: 'assistant', content: line }], first.map);

    // the rewrite must produce exactly what masking that line with the same map produces
    const again = await maskForRequest(line, { salt, map: first.map, terms });
    expect(messages[0]!.content).toBe(again.masked);
    expect(again.residual).toEqual([]);
  });
});

describe('bytes are skipped by key, not by shape', () => {
  it('leaves a data URL byte for byte, even when a mapped value appears inside it', () => {
    const map = mapWith([['FFFFF', 'QUJD', 'TRM']]);
    const url = `data:image/png;base64,${'QUJD'.repeat(400)}`;
    const out = replaceKnownValues(url, map);
    expect(out.text).toBe(url);
    expect(out.replacements).toBe(0);
  });

  it('still rewrites a long tool result, which is prose', () => {
    const map = mapWith([['BBBBB', '张伟', 'PER']]);
    const text = `${'文件内容。'.repeat(500)}结尾出现张伟`;
    const out = replaceKnownValues(text, map);
    expect(out.text).toContain('⟦PER-BBBBB⟧');
    expect(out.replacements).toBe(1);
  });
});

describe('multimodal bytes', () => {
  /** RIFF/WAV header — WAV and WebP share the `UklGR` prefix. */
  const wav = `UklGR${'iQAAABhXQVZF'.repeat(4)}`;
  /** 1x1 PNG: 96 base64 characters. */
  const tiny =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  it('leaves an omni model’s audio input alone (skipped by key)', () => {
    const map = mapWith([['FFFFF', 'UklGR', 'TRM']]);
    const history = [{ role: 'user', content: [{ type: 'input_audio', input_audio: { data: wav, format: 'wav' } }] }];
    const { messages } = neutralizeMessages(history, map);
    expect((messages[0] as any).content[0].input_audio.data).toBe(wav);
  });

  it('leaves a tiny image alone without needing a length heuristic', () => {
    const map = mapWith([['FFFFF', 'iVBOR', 'TRM']]);
    const history = [
      { role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: tiny } }] },
    ];
    const { messages } = neutralizeMessages(history, map);
    expect((messages[0] as any).content[0].source.data).toBe(tiny);
  });

  it('leaves file_data alone, and a data URL under image_url', () => {
    const map = mapWith([['FFFFF', 'QUJD', 'TRM']]);
    const url = `data:image/png;base64,${'QUJD'.repeat(30)}`;
    const history = [
      { role: 'user', content: [{ type: 'image_url', image_url: { url } }] },
      { role: 'user', content: [{ type: 'file', file_data: tiny, filename: 'a.png' }] },
    ];
    const { messages } = neutralizeMessages(history, map);
    expect((messages[0] as any).content[0].image_url.url).toBe(url);
    expect((messages[1] as any).content[0].file_data).toBe(tiny);
  });

  it('keeps the prose next to a byte field', () => {
    const map = mapWith([['BBBBB', '张伟', 'PER']]);
    const history = [{ role: 'user', content: [{ type: 'text', text: '这是张伟的录音' }, { type: 'input_audio', input_audio: { data: wav } }] }];
    const { messages } = neutralizeMessages(history, map);
    expect((messages[0] as any).content[0].text).toBe('这是⟦PER-BBBBB⟧的录音');
    expect((messages[0] as any).content[1].input_audio.data).toBe(wav);
  });
});
