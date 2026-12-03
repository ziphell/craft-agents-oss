import { beforeAll, describe, expect, it } from 'bun:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { createOnnxDetector } from '../onnx-detector.ts';
import type { Detector } from '../detect.ts';

// The committed weights, five levels up from packages/shared/src/masking/__tests__.
const MODEL_DIR = join(import.meta.dir, '..', '..', '..', '..', '..', 'research', 'pii-masking', 'models', 'electra-kd');
const available = existsSync(join(MODEL_DIR, 'model_int8.onnx'));

let detector: Detector;

beforeAll(async () => {
  if (!available) return;
  detector = await createOnnxDetector({ modelDir: MODEL_DIR, threads: 4 });
});

const found = async (text: string): Promise<Array<[string, string]>> => {
  const spans = await detector.detect(text);
  return spans.map((s) => [s.type, text.slice(s.start, s.end)]);
};

describe.skipIf(!available)('onnx detector', () => {
  it('finds a person name', async () => {
    const text = '甲方法定代表人周敏，联系电话 13812345678。';
    expect(await found(text)).toContainEqual(['PER', '周敏']);
  });

  it('finds a person name and an organisation in one sentence', async () => {
    const text = '乙方由欧阳明月负责对接杭州云栖数据服务有限公司。';
    const spans = await found(text);
    expect(spans.some(([type, value]) => type === 'PER' && value.includes('欧阳明月'))).toBe(true);
    expect(spans.some(([type, value]) => type === 'ORG' && value.includes('云栖'))).toBe(true);
  });

  it('returns offsets that slice back to the value it reported', async () => {
    const text = '本合同由上海鼎晖智能科技有限公司与陈立言签署。';
    const spans = await detector.detect(text);
    expect(spans.length).toBeGreaterThan(0);
    for (const span of spans) {
      expect(span.end).toBeGreaterThan(span.start);
      expect(span.end).toBeLessThanOrEqual(text.length);
      expect(text.slice(span.start, span.end).trim()).toBe(text.slice(span.start, span.end));
    }
  });

  it('finds nothing in a sentence with no entities', async () => {
    expect(await found('本季度营收同比增长 12.7%，毛利率提升至 43.2%。')).toEqual([]);
  });

  it('keeps a name whole when it sits near a chunk boundary', async () => {
    const filler = '本次统计口径与上季度保持一致，明细见附表。';
    const text = `${filler.repeat(12)}周敏${filler.repeat(12)}`;
    const spans = await detector.detect(text);
    const people = spans.filter((s) => s.type === 'PER');
    expect(people.length).toBeGreaterThan(0);
    for (const span of people) {
      expect(text.slice(span.start, span.end)).not.toContain('本次');
    }
  });

  it('finds a name at the tail of a long document, because chunks stay inside the trained window', async () => {
    const filler = '各业务条线需在本月底前提交季度总结与预算说明，技术团队完成了迁移方案的第三轮评审。';
    const text = `${filler.repeat(8)}周敏`;
    expect(text.length).toBeGreaterThan(300);
    const spans = await detector.detect(text);
    expect(spans.some((s) => s.type === 'PER' && text.slice(s.start, s.end) === '周敏')).toBe(true);
  });

  it('documents the cliff: one wide pass loses the tail, which is why the budget is 128', async () => {
    // Measured on these weights: a name at the tail is found up to ~125 characters
    // from the chunk start and lost from ~166. The encoder was trained at 128 tokens
    // and does not generalise past it, so "as much as fits" is the wrong default.
    // This test exists so that raising the budget fails loudly instead of quietly
    // costing recall.
    const wide = await createOnnxDetector({
      modelDir: MODEL_DIR,
      threads: 2,
      maxTokens: 512,
      chunkSize: 2000,
      overlap: 0,
    });
    const filler = '各业务条线需在本月底前提交季度总结与预算说明，技术团队完成了迁移方案的第三轮评审。';
    const long = `${filler.repeat(8)}周敏`;
    const spans = await wide.detect(long);
    expect(spans.some((s) => s.type === 'PER' && long.slice(s.start, s.end) === '周敏')).toBe(false);
  });
});

describe('chunk cache', () => {
  it('returns exactly what the model returns — the cache is a memo, not a shortcut', async () => {
    const text = '客户张伟，电话 13800138000。联系人欧阳明月，地址北京市海淀区中关村大街27号院。'
    const plain = await createOnnxDetector({ modelDir: MODEL_DIR, threads: 4, chunkCacheSize: 0 })
    const cached = await createOnnxDetector({ modelDir: MODEL_DIR, threads: 4 })

    const a = await plain.detect(text)
    const b = await cached.detect(text)
    // second call must be byte-identical too: same input, same deterministic answer
    const c = await cached.detect(text)

    expect(b).toEqual(a)
    expect(c).toEqual(a)
    expect(a.length).toBeGreaterThan(0)
  })

  it('is reused across calls, so a repeated text stops paying for inference', async () => {
    const det = await createOnnxDetector({ modelDir: MODEL_DIR, threads: 4 })
    const text = '张伟的电话是 13800138000。'.repeat(20)

    await det.detect(text) // warm
    const t0 = performance.now()
    const again = await det.detect(text)
    const warm = performance.now() - t0

    expect(again.length).toBeGreaterThan(0)
    // Warm, it is memo lookups plus offsets; cold it is tens of inferences.
    expect(warm).toBeLessThan(50)
  })
})
