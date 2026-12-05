import { describe, expect, it } from 'bun:test';

import { maskForRequest, inspectForLeaks } from '../pipeline.ts';
import { termsDetector } from '../terms.ts';
import { proseRanges } from '../prose.ts';

const salt = new TextEncoder().encode('session-salt');

describe('maskForRequest', () => {
  it('masks structured values and reports no residual', async () => {
    const result = await maskForRequest('手机号 13800138000，邮箱 a@b.com。', { salt });
    expect(result.masked).toMatch(/^手机号 ⟦PHN-[0-9A-Z]{4,}⟧，邮箱 ⟦EML-[0-9A-Z]{4,}⟧。$/);
    expect(result.spans.map((s) => s.type)).toEqual(['PHN', 'EML']);
    expect(result.residual).toEqual([]);
    expect(result.added).toHaveLength(2);
  });

  it('sends a disabled type as typed and does not count it as residual', async () => {
    const text = 'Call 13800138000 now';
    const result = await maskForRequest(text, { types: { PHN: false } });
    expect(result.masked).toBe(text);
    expect(result.spans).toEqual([]);
    expect(result.residual).toEqual([]);
  });

  it('reports a residual when a structured value survives the masking', async () => {
    // a detector set that only knows the user's terms: the phone number is left alone
    const result = await maskForRequest('星云科技 联系人 13800138000', {
      salt,
      detectors: [{ name: 'terms', detector: termsDetector(['星云科技']) }],
    });
    expect(result.masked).toContain('13800138000');
    expect(result.residual.map((s) => s.type)).toEqual(['PHN']);
  });

  it('puts user terms in the numbered placeholders, not the text', async () => {
    const result = await maskForRequest('客户 星云科技 的对接人是张伟', { salt, terms: ['星云科技'] });
    expect(result.masked).not.toContain('星云科技');
    expect(result.spans.map((s) => s.type)).toEqual(['TRM']);
  });

  it('keeps ids stable: masking twice is byte for byte the same', async () => {
    const first = await maskForRequest('手机号 13800138000', { salt });
    const second = await maskForRequest(first.masked, { salt, map: first.map });
    expect(second.masked).toBe(first.masked);
    expect(second.added).toEqual([]);
  });

  it('surfaces the terms it refused', async () => {
    const result = await maskForRequest('李四 在 星云科技', { salt, terms: ['李', '星云科技'] });
    expect(result.rejectedTerms).toEqual([{ term: '李', reason: 'too-short' }]);
    expect(result.spans.map((s) => s.type)).toEqual(['TRM']);
  });

  it('reports what a lower layer found but could not use', async () => {
    const fakeNer = { detect: () => [{ start: 0, end: 11, type: 'PHN' as const }] };
    const result = await maskForRequest('13800138000', { salt, ner: fakeNer });
    // the model's span is contained in the regex one → merged, nothing dropped
    expect(result.merged).toHaveLength(1);
    expect(result.dropped).toHaveLength(0);
    expect(result.residual).toEqual([]);
  });

  it('inspects without masking', async () => {
    const report = await inspectForLeaks('手机号 13800138000', { terms: ['星云科技'] });
    expect(report.spans.map((s) => s.type)).toEqual(['PHN']);
  });
});

describe('inline bytes are excluded from detection', () => {
  const withImage = (payload: string) => `截图如下 data:image/png;base64,${payload} 请查收`;

  it('does not treat a digit run inside an inline image as an id card', async () => {
    const payload = `AAAA110101199003071234BBBB`;
    const text = withImage(payload);
    const result = await maskForRequest(text, { salt });
    expect(result.spans).toEqual([]);
    expect(String(result.masked)).toBe(text);
    expect(result.residual).toEqual([]);
  });

  it('still masks the prose around a picture', async () => {
    const text = `电话 13800138000。${withImage('AAAA110101199003071234BBBB')}`;
    const result = await maskForRequest(text, { salt });
    expect(result.spans.map((s) => s.type)).toEqual(['PHN']);
    expect(result.masked).toContain('⟦PHN-');
    expect(result.masked).toContain('data:image/png;base64,AAAA110101199003071234BBBB');
  });

  it('reports prose ranges around an inline payload', () => {
    const text = withImage('QUJD'.repeat(80));
    const ranges = proseRanges(text);
    expect(ranges).toHaveLength(2);
    expect(text.slice(ranges[0]![0], ranges[0]![1])).toBe('截图如下 ');
    expect(text.slice(ranges[1]![0], ranges[1]![1])).toBe(' 请查收');
  });
});
