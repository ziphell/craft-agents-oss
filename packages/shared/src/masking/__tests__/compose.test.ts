import { describe, expect, it } from 'bun:test';

import { composeDetectors, detectWithLayers } from '../compose.ts';
import { regexDetector } from '../detect.ts';
import { termsDetector } from '../terms.ts';

describe('terms detector', () => {
  it('finds a CJK term wherever it appears', () => {
    const d = termsDetector(['星云科技']);
    expect(d.detect('客户简称：星云科技，对接人不变。')).toEqual([{ start: 5, end: 9, type: 'TRM', score: 1 }]);
  });

  it('ignores a term that sits inside a longer latin word', () => {
    const d = termsDetector(['Ark'])
    expect(d.detect('Arkanoid 是另一个项目')).toEqual([])
    expect(d.detect('部署到 Ark 集群')).toEqual([{ start: 4, end: 7, type: 'TRM', score: 1 }])
  })

  it('folds case and full-width forms, and still returns offsets into the original', () => {
    const d = termsDetector(['13800138000', 'ARK-Stream']);
    const text = '号码 １３８００１３８０００，集群 ark-stream。';
    const spans = d.detect(text);
    expect(spans).toHaveLength(2);
    expect(text.slice(spans[0]!.start, spans[0]!.end)).toBe('１３８００１３８０００');
    expect(text.slice(spans[1]!.start, spans[1]!.end)).toBe('ark-stream');
  });

  it('refuses terms too short to be safe, and says which', () => {
    const d = termsDetector(['李', 'ab', '王小明']);
    expect(d.terms).toEqual(['王小明']);
    expect(d.rejected).toEqual([
      { term: '李', reason: 'too-short' },
      { term: 'ab', reason: 'too-short' },
    ]);
    expect(d.detect('李白和 ab 都在这里')).toEqual([]);
  });

  it('prefers the longest term when two overlap', () => {
    const d = termsDetector(['星云', '星云科技']);
    expect(d.detect('北京星云科技有限公司')).toEqual([{ start: 2, end: 6, type: 'TRM', score: 1 }]);
  });

  it('is stable when the same term is listed twice with different case', () => {
    const d = termsDetector(['Ark-Stream', 'ark-stream']);
    expect(d.terms).toHaveLength(1);
    expect(d.detect('Ark-Stream 与 ark-stream')).toHaveLength(2);
  });
});

describe('detector composition', () => {
  const phone = { start: 4, end: 15, type: 'PHN' as const, score: 1 };

  it('lets regex win over a model span that covers the same characters', async () => {
    const fakeNer = { detect: () => [{ start: 3, end: 15, type: 'ORG' as const }] };
    const result = await detectWithLayers('手机号 13800138000', [
      { name: 'regex', detector: regexDetector },
      { name: 'ner', detector: fakeNer },
    ]);
    // the model's span only *contains* the phone: the range widens, the label stays PHN
    expect(result.spans).toEqual([{ start: 3, end: 15, type: 'PHN', score: 1 }]);
    expect(result.dropped).toEqual([]);
    expect(result.merged).toHaveLength(1);
  });

  it('lets a user term win over the model', async () => {
    const fakeNer = { detect: () => [{ start: 0, end: 4, type: 'ORG' as const }] };
    const result = await detectWithLayers('星云科技公司', [
      { name: 'regex', detector: regexDetector },
      { name: 'terms', detector: termsDetector(['星云科技']) },
      { name: 'ner', detector: fakeNer },
    ]);
    expect(result.spans).toEqual([{ start: 0, end: 4, type: 'TRM', score: 1 }]);
    expect(result.dropped).toEqual([]);
  });

  it('drops a span whole rather than clipping it', async () => {
    const partial = { detect: () => [{ start: 8, end: 20, type: 'PER' as const }] };
    const result = await detectWithLayers('手机号 13800138000 张伟', [
      { name: 'regex', detector: regexDetector },
      { name: 'ner', detector: partial },
    ]);
    // the NER span starts inside the phone number: keeping the tail would mask "000 张伟"
    expect(result.spans.map((s) => s.type)).toEqual(['PHN']);
  });

  it('ignores spans outside the text and empty ranges', async () => {
    const junk = { detect: () => [{ start: -1, end: 3, type: 'PER' as const }, { start: 4, end: 4, type: 'PER' as const }] };
    const result = await detectWithLayers('abcdef', [{ name: 'junk', detector: junk }]);
    expect(result.spans).toEqual([]);
  });

  it('exposes the layers as a plain detector', async () => {
    const detector = composeDetectors([
      { name: 'regex', detector: regexDetector },
      { name: 'terms', detector: termsDetector(['星云科技']) },
    ]);
    const spans = await detector.detect('星云科技 联系人 13800138000');
    expect(spans.map((s) => s.type).sort()).toEqual(['PHN', 'TRM']);
  });

  it('widens to the union when a term sits inside a larger entity', async () => {
    // found on the real registration form: masking only 星云科技 left 北京…有限公司 readable
    const fakeNer = { detect: () => [{ start: 0, end: 10, type: 'ORG' as const }] };
    const text = '北京星云科技有限公司';
    const result = await detectWithLayers(text, [
      { name: 'terms', detector: termsDetector(['星云科技']) },
      { name: 'ner', detector: fakeNer },
    ]);
    // the whole name is masked; the label is the layer the user trusted most
    expect(result.spans).toEqual([{ start: 0, end: 10, type: 'TRM', score: 1 }]);
    expect(result.merged).toHaveLength(1);
  });

  it('widens to the union the other way round, when the model finds a fragment', async () => {
    const fragment = { detect: () => [{ start: 6, end: 13, type: 'ORG' as const }] };
    const text = '中国工商银行北京中关村支行';
    const result = await detectWithLayers(text, [
      { name: 'terms', detector: termsDetector(['北京中关村']) },
      { name: 'ner', detector: fragment },
    ]);
    expect(result.spans.map((s) => [s.start, s.end])).toEqual([[6, 13]]);
  });

  it('treats identical ranges as one span, named by the earlier layer', async () => {
    const same = { detect: () => [{ start: 0, end: 4, type: 'ORG' as const }] };
    const result = await detectWithLayers('星云科技股份有限公司', [
      { name: 'terms', detector: termsDetector(['星云科技']) },
      { name: 'ner', detector: same },
    ]);
    expect(result.spans).toEqual([{ start: 0, end: 4, type: 'TRM', score: 1 }]);
    expect(result.dropped).toEqual([]);
  });
});
