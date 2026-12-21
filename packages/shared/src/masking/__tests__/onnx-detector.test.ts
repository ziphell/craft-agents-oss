import { beforeAll, describe, expect, it } from 'bun:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { createOnnxDetector, defaultDetectorThreads } from '../onnx-detector.ts';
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

  it('detects names in pure-English text too — no language gate', async () => {
    // Regression: the encoder is Chinese-trained, but it still tags English names and
    // organisations. A "no CJK → skip the model" shortcut would let these through unmasked.
    const text = 'Contact: Alice Johnson, CEO of Acme Corporation.'
    const spans = await detector.detect(text)
    const found = spans.map((s) => [s.type, text.slice(s.start, s.end)] as const)
    expect(found.some(([, value]) => value.includes('Alice Johnson'))).toBe(true)
    expect(found.some(([, value]) => value.includes('Acme Corporation'))).toBe(true)
  })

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

describe('main-process guardrails', () => {
  function fakeOrt() {
    const state = { runs: 0, active: 0, maxActive: 0, delayMs: 0 }
    const ort = {
      InferenceSession: {
        create: async () => ({
          run: async (feeds: Record<string, { dims: number[] }>) => {
            state.runs += 1
            state.active += 1
            state.maxActive = Math.max(state.maxActive, state.active)
            if (state.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, state.delayMs))
            state.active -= 1
            const limit = feeds.input_ids!.dims[1]!
            const width = 13
            return { logits: { data: new Float32Array(limit * width), dims: [1, limit, width] } }
          },
        }),
      },
      Tensor: class {
        constructor(
          public type: string,
          public data: unknown,
          public dims: number[],
        ) {}
      },
    }
    return { ort, state }
  }

  it('derives a conservative default thread count from the machine', () => {
    expect(defaultDetectorThreads(1)).toBe(1)
    expect(defaultDetectorThreads(2)).toBe(1)
    expect(defaultDetectorThreads(4)).toBe(1)
    expect(defaultDetectorThreads(8)).toBe(2)
    expect(defaultDetectorThreads(16)).toBe(2)
    expect(defaultDetectorThreads(64)).toBe(2)
  })

  it('runs one detection at a time even when callers overlap', async () => {
    const { ort, state } = fakeOrt()
    state.delayMs = 15
    const det = await createOnnxDetector({ modelDir: MODEL_DIR, ort: ort as never })
    await Promise.all([
      det.detect('甲方法定代表人周敏签署合同。'),
      det.detect('乙方由欧阳明月负责对接杭州云栖。'),
      det.detect('本合同由陈立言签署。'),
    ])
    expect(state.runs).toBeGreaterThanOrEqual(3)
    expect(state.maxActive).toBe(1)
  })

  it('keeps a repeated prompt resident across more than 512 unique chunks', async () => {
    const { ort, state } = fakeOrt()
    const det = await createOnnxDetector({ modelDir: MODEL_DIR, ort: ort as never })
    const prompt = '系统提示：甲方法定代表人周敏签署合同。'

    await det.detect(prompt)
    expect(state.runs).toBeGreaterThan(0)
    const runsAfterPrompt = state.runs

    // More unique chunks than the old 512-entry cache could hold.
    for (let i = 0; i < 600; i += 1) {
      await det.detect(`第${i}号记录由陈立言签署。`)
    }
    const runsBeforeRepeat = state.runs

    await det.detect(prompt)
    // The prompt's chunk is still cached: no new inference.
    expect(state.runs).toBe(runsBeforeRepeat)
    expect(runsAfterPrompt).toBeGreaterThan(0)
  })

  it('stops between chunks when its signal aborts', async () => {
    const { ort, state } = fakeOrt()
    const controller = new AbortController()
    let firstRun = true
    const abortingOrt = {
      InferenceSession: {
        create: async () => ({
          run: async (feeds: Record<string, { dims: number[] }>) => {
            state.runs += 1
            if (firstRun) {
              firstRun = false
              controller.abort(new Error('settings changed'))
            }
            const limit = feeds.input_ids!.dims[1]!
            const width = 13
            return { logits: { data: new Float32Array(limit * width), dims: [1, limit, width] } }
          },
        }),
      },
      Tensor: ort.Tensor,
    }
    const det = await createOnnxDetector({ modelDir: MODEL_DIR, ort: abortingOrt as never })
    const text = Array.from({ length: 20 }, (_, i) => `第${i}条记录由陈立言签署合同并提交审批。`).join('\n')

    await expect(det.detect(text, { signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
      message: 'settings changed',
    })
    // Stopped at the next chunk boundary instead of processing the remaining ones.
    expect(state.runs).toBe(1)
  })

  it('rejects an already-aborted call without running a chunk', async () => {
    const { ort, state } = fakeOrt()
    const det = await createOnnxDetector({ modelDir: MODEL_DIR, ort: ort as never })
    const controller = new AbortController()
    controller.abort()

    await expect(
      det.detect('甲方法定代表人周敏签署合同。', { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(state.runs).toBe(0)
  })
})
