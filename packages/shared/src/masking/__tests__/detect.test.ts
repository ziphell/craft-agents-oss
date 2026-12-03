import { describe, expect, it } from 'bun:test';

import { chunkRanges, detectChunked, luhn, plausibleIdCard, regexDetector, type Detector } from '../detect.ts';

describe('chunking', () => {
  it('6. shifts chunk-local spans back to whole-text offsets', async () => {
    // The detector reports the first two characters of whatever chunk it sees.
    const firstTwo: Detector = {
      detect: (chunk) => [{ start: 0, end: 2, type: 'PER', score: 1 }],
    };
    const text = '0123456789';
    const spans = await detectChunked(text, firstTwo, 4);

    expect(spans.map((s) => [s.start, s.end, text.slice(s.start, s.end)])).toEqual([
      [0, 2, '01'],
      [4, 6, '45'],
      [8, 10, '89'],
    ]);
  });

  it('6. keeps every entity on its own characters across a 40k document', async () => {
    // Entities sit at many different distances from a chunk boundary; an offset
    // bug shows up as a span that slices into the wrong characters.
    const line = '本季度营收同比增长百分之十二点七，毛利率提升至百分之四十三。';
    const marks = ['13812345678', 'a.b@c.com', '310101199003078451'];
    const lines: string[] = [];
    for (let i = 0; lines.join('').length < 40_000; i += 1) {
      lines.push(i % 7 === 0 ? `${line}${marks[i % marks.length]!}` : line);
    }
    const text = lines.join('\n');

    const spans = await detectChunked(text, regexDetector, 400);
    expect(spans.length).toBeGreaterThan(10);

    for (const span of spans) {
      const slice = text.slice(span.start, span.end);
      if (span.type === 'PHN') expect(slice).toMatch(/^1[3-9][0-9]{9}$/);
      if (span.type === 'EML') expect(slice).toBe('a.b@c.com');
      if (span.type === 'IDN') expect(slice).toBe('310101199003078451');
    }

    // The same entities detected in one pass must agree with the chunked run.
    const wholePass = regexDetector.detect(text).map((s) => s.start).sort((a, b) => a - b);
    const chunkedPass = spans.map((s) => s.start).sort((a, b) => a - b);
    expect(chunkedPass).toEqual(wholePass);
  });

  it('covers every character exactly once, so nothing falls between chunks', () => {
    const text = 'a'.repeat(10);
    const ranges = chunkRanges(text, 4);
    let cursor = 0;
    for (const [start, end] of ranges) {
      expect(start).toBe(cursor);
      cursor = end;
    }
    expect(cursor).toBe(text.length);
  });

  it('drops a span a detector reported past the end of the text', async () => {
    const overrun: Detector = { detect: () => [{ start: 0, end: 500, type: 'PER' }] };
    expect(await detectChunked('短', overrun, 10)).toEqual([]);
  });
});

describe('regexDetector', () => {
  const types = (text: string) => regexDetector.detect(text).map((s) => [s.type, text.slice(s.start, s.end)]);

  it('finds a mobile number and an email', () => {
    // Document order, not rule order: the detector sorts by position.
    expect(types('电话 13812345678，邮箱 a.b@c.com')).toEqual([
      ['PHN', '13812345678'],
      ['EML', 'a.b@c.com'],
    ]);
  });

  it('accepts an id card only when the birth date inside it is plausible', () => {
    expect(types('身份证 310101199003078451')).toEqual([['IDN', '310101199003078451']]);
    expect(types('编号 310101199099078451')).toEqual([]);
    expect(plausibleIdCard('310101199003078451')).toBe(true);
    expect(plausibleIdCard('310101199099078451')).toBe(false);
  });

  it('accepts a bank card only when Luhn holds', () => {
    expect(luhn('4111111111111111')).toBe(true);
    expect(luhn('4111111111111112')).toBe(false);
    expect(types('卡号 4111111111111111')).toEqual([['BNK', '4111111111111111']]);
    expect(types('卡号 4111111111111112')).toEqual([]);
  });

  it('claims an 18-digit id card before the bank rule can see it', () => {
    const found = types('310101199003078451');
    expect(found).toHaveLength(1);
    expect(found[0]![0]).toBe('IDN');
  });

  it('masks the secret value, not the word that introduces it', () => {
    expect(types('password: hunter2abc')).toEqual([['PWD', 'hunter2abc']]);
    expect(types('api_key = sk-ant-1234567')).toEqual([['PWD', 'sk-ant-1234567']]);
  });

  it('finds nothing in prose that only mentions numbers', () => {
    expect(types('本季度营收 12.7%，同比增长 3 个百分点。')).toEqual([]);
  });
});
