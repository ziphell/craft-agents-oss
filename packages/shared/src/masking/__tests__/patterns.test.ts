import { describe, expect, it } from 'bun:test';

import { patternDetector } from '../patterns.ts';

describe('custom patterns', () => {
  it('masks the whole match when there is no capture group', () => {
    const d = patternDetector([{ pattern: '[A-Z]{2}-[0-9]{4}' }]);
    const text = '见 HT-2026 与 AB-1234';
    expect(d.detect(text).map((s) => text.slice(s.start, s.end))).toEqual(['HT-2026', 'AB-1234']);
  });

  it('masks the capture group when there is one, so the label stays readable', () => {
    const d = patternDetector([{ pattern: '(?:合同编号)\\s*[:：]?\\s*([A-Za-z0-9-]{4,})' }]);
    const text = '合同编号：HT-2026-1103';
    const [span] = d.detect(text);
    expect(text.slice(span!.start, span!.end)).toBe('HT-2026-1103');
  });

  it('reports a pattern that does not compile instead of dropping it', () => {
    const d = patternDetector([{ pattern: '(unclosed' }, { pattern: '' }]);
    expect(d.patterns).toHaveLength(0);
    expect(d.rejected.map((r) => r.reason).sort()).toEqual(['empty', 'invalid']);
    expect((d.rejected[0]?.message ?? '').length).toBeGreaterThan(0);
  });

  it('adds the global flag itself, so every match is found', () => {
    const d = patternDetector([{ pattern: 'X-[0-9]+' }]);
    expect(d.detect('X-1 与 X-2 与 X-3')).toHaveLength(3);
  });

  it('skips zero-length and absurdly long matches', () => {
    const zero = patternDetector([{ pattern: '\\b' }]);
    expect(zero.detect('abc def')).toEqual([]);
    const greedy = patternDetector([{ pattern: '[\\s\\S]{600}' }]);
    expect(greedy.detect('x'.repeat(700))).toEqual([]);
  });

  it('prefers the longer match when two patterns land on the same place', () => {
    const d = patternDetector([{ pattern: 'HT-2026' }, { pattern: 'HT-2026-1103' }]);
    const [span] = d.detect('单号 HT-2026-1103');
    expect(span!.end - span!.start).toBe(12);
  });

  it('honours the requested type', () => {
    const d = patternDetector([{ pattern: 'PRJ-[0-9]+', type: 'ORG' }]);
    expect(d.detect('PRJ-77')[0]!.type).toBe('ORG');
  });
});
