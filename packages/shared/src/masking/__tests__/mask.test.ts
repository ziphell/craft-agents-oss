import { describe, expect, it } from 'bun:test';

import { regexDetector } from '../detect.ts';
import { maskText, unmaskText } from '../mask.ts';
import { placeholder, placeholderPattern, type MaskMap, type Span } from '../types.ts';
import { mapStrings } from '../walk.ts';

const salt = new Uint8Array(32).fill(3);
const empty: MaskMap = { salt, entries: new Map() };

const person = (text: string, value: string, type: 'PER' | 'ORG' = 'PER'): Span => {
  const start = text.indexOf(value);
  return { start, end: start + value.length, type, score: 1 };
};

describe('maskText', () => {
  it('1. is idempotent: masking twice is byte-identical, and adds nothing the second time', () => {
    const text = '当事人周敏，电话 13812345678。';
    const first = maskText(text, empty, regexDetector.detect(text));
    expect(first.added.length).toBeGreaterThan(0);

    // Same spans, applied again: they now sit on placeholders, so nothing happens.
    const again = maskText(first.text, first.map, regexDetector.detect(text));
    expect(again.text).toBe(first.text);
    expect(again.added).toEqual([]);
    expect(again.map.entries.size).toBe(first.map.entries.size);
  });

  it('5. gives one id to an entity that appears ten times', () => {
    const text = Array.from({ length: 10 }, () => '周敏').join('、');
    const spans = [...text.matchAll(/周敏/g)].map((m) => ({
      start: m.index!,
      end: m.index! + 2,
      type: 'PER' as const,
      score: 1,
    }));
    const result = maskText(text, empty, spans);
    expect(result.added).toHaveLength(1);
    expect(result.map.entries.size).toBe(1);
    const id = result.added[0]!;
    expect(result.text.match(new RegExp(placeholder('PER', id).replace(/[⟦⟧]/g, (c) => `\\${c}`), 'g')))
      .toHaveLength(10);
  });

  it('leaves non-span text untouched and keeps document order', () => {
    const text = '甲方：周敏；乙方：李四。';
    const result = maskText(text, empty, [person(text, '周敏'), person(text, '李四')]);
    expect(result.text.startsWith('甲方：⟦PER-')).toBe(true);
    expect(result.text.endsWith('⟧。')).toBe(true);
    expect(result.text).toContain('；乙方：⟦PER-');
  });

  it('skips overlapping spans instead of double-replacing', () => {
    const text = '周敏敏';
    const result = maskText(text, empty, [
      { start: 0, end: 3, type: 'PER', score: 1 },
      { start: 1, end: 3, type: 'PER', score: 1 },
    ]);
    expect(result.map.entries.size).toBe(1);
    expect([...result.map.entries.values()][0]!.value).toBe('周敏敏');
  });

  it('ignores spans that are out of bounds instead of throwing', () => {
    const result = maskText('短', empty, [{ start: 0, end: 99, type: 'PER' }]);
    expect(result.text).toBe('短');
    expect(result.map.entries.size).toBe(0);
  });
});

describe('unmaskText', () => {
  it('3. restores by id even when the model rewrote the type', () => {
    const masked = maskText('周敏同意', empty, [person('周敏同意', '周敏')]);
    const id = masked.added[0]!;
    // The model "helpfully" decided it was an organisation.
    const mangled = masked.text.replace(`⟦PER-${id}⟧`, `⟦ORG-${id}⟧`);
    const result = unmaskText(mangled, masked.map);
    expect(result.text).toBe('周敏同意');
    expect(result.typeMismatch).toEqual([`⟦ORG-${id}⟧`]);
    expect(result.unknown).toEqual([]);
  });

  it('4. leaves a placeholder with a missing character alone, and reports it', () => {
    const masked = maskText('周敏同意', empty, [person('周敏同意', '周敏')]);
    const id = masked.added[0]!;
    const truncated = masked.text.replace(`⟦PER-${id}⟧`, `⟦PER-${id.slice(0, -1)}⟧`);
    const result = unmaskText(truncated, masked.map);
    expect(result.text).toBe(truncated);
    expect(result.unknown).toHaveLength(1);
  });

  it('reports an invented id without guessing', () => {
    const result = unmaskText('存款人是⟦PER-ZZZZZ⟧。', empty);
    expect(result.text).toBe('存款人是⟦PER-ZZZZZ⟧。');
    expect(result.unknown).toEqual(['⟦PER-ZZZZZ⟧']);
  });

  it('round-trips a realistic sentence', () => {
    const text = '供货方周敏，邮箱 zhoumin@dinghui.com，电话 13812345678，身份证 310101199003078451。';
    const masked = maskText(text, empty, regexDetector.detect(text));
    // Names are the model layer's job; only the structured values are masked here.
    expect(masked.text).toContain('周敏');
    expect(masked.text).not.toContain('13812345678');
    expect(masked.text).not.toContain('310101199003078451');
    expect(masked.text).not.toContain('zhoumin@dinghui.com');
    const back = unmaskText(masked.text, masked.map);
    expect(back.text).toBe(text);
    expect(back.unknown).toEqual([]);
  });
});

describe('walk', () => {
  it('7. masks content leaves and leaves protocol keys alone', () => {
    const masked = maskText('周敏 13812345678', empty, [
      person('周敏 13812345678', '周敏'),
      ...regexDetector.detect('周敏 13812345678'),
    ]);

    const body = {
      type: 'text',
      role: 'user',
      tool_use_id: 'tu1',
      model: 'claude-sonnet-4',
      content: [{ type: 'tool_result', content: '周敏 13812345678' }],
    };

    const rebuilt = mapStrings(body, (value) =>
      masked.map.entries.size > 0 && value === body.content[0]!.content
        ? maskText(value, masked.map, [
            person(value, '周敏'),
            ...regexDetector.detect(value),
          ]).text
        : value);

    expect(rebuilt.type).toBe('text');
    expect(rebuilt.role).toBe('user');
    expect(rebuilt.tool_use_id).toBe('tu1');
    expect(rebuilt.model).toBe('claude-sonnet-4');
    expect(rebuilt.content[0]!.type).toBe('tool_result');
    expect(rebuilt.content[0]!.content).toContain('⟦PER-');
    expect(rebuilt.content[0]!.content).not.toContain('13812345678');
  });

  it('8. leaves bare scalars alone — and masking a JSON payload as text does break it', () => {
    // Structured path: a number stays a number, so the envelope survives.
    const envelope = mapStrings({ phone: 13812345678, note: 'x' }, () => 'MASKED');
    expect(envelope.phone).toBe(13812345678);

    // Payload path: a tool result is a *string*. Masking it as text is what we do,
    // and a bare scalar in it stops being valid JSON. Locked here on purpose —
    // this is a known consequence, not a bug to be "fixed" by letting the number out.
    const payload = '{"phone": 13812345678}';
    const masked = maskText(payload, empty, regexDetector.detect(payload));
    expect(masked.text).toBe('{"phone": ⟦PHN-' + masked.added[0] + '⟧}');
    expect(() => JSON.parse(masked.text)).toThrow();
  });

  it('does not re-mask a string that already holds a placeholder', () => {
    const pattern = placeholderPattern();
    expect(pattern.test('⟦PER-7QX2⟧')).toBe(true);
    // A fresh pattern each call, so the shared-regex lastIndex trap cannot bite.
    expect(placeholderPattern().test('⟦PER-7QX2⟧')).toBe(true);
  });
});
