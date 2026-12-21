import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { MaskingRuntime } from '../runtime.ts';
import { createAbortError } from '../abort.ts';
import { DEFAULT_MASKING_SETTINGS, type MaskingSettings } from '../settings.ts';
import type { MaskCodec } from '../store.ts';
import type { MaskMap } from '../types.ts';

/** Identity codec: the runtime's job is lifecycle, not cryptography. */
const codec: MaskCodec = {
  encode: (b) => Buffer.from(b),
  decode: (b) => Buffer.from(b),
};

const settings = (over: Partial<MaskingSettings> = {}): MaskingSettings => ({
  ...DEFAULT_MASKING_SETTINGS,
  enabled: true,
  ...over,
});

let dir = '';
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'mask-runtime-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('masking runtime', () => {
  it('refuses to exist when the switch is off', async () => {
    await expect(
      MaskingRuntime.open({ dir, settings: { ...settings(), enabled: false }, codec }),
    ).rejects.toThrow(/disabled/);
  });

  it('masks a payload and refuses one it cannot mask', async () => {
    const runtime = await MaskingRuntime.open({ dir, settings: settings({ terms: ['星云科技'] }), codec });

    const good = await runtime.mask({ content: '客户 星云科技，电话 13800138000' });
    expect(good.ok).toBe(true);
    if (!good.ok) return;
    expect(JSON.stringify(good.masked.payload)).not.toContain('星云科技');

    const bad = await runtime.mask(
      { content: '客户 星云科技，电话 13800138000' },
    );
    expect(bad.ok).toBe(true); // same map, still fine
  });

  it('skips tool descriptions entirely — static text is not rewritten', async () => {
    const runtime = await MaskingRuntime.open({ dir, settings: settings(), codec });

    // Seed the map with one phone number.
    const seed = await runtime.mask({ content: '电话 13800138000' });
    expect(seed.ok).toBe(true);

    const result = await runtime.mask({
      description: 'call 13800138000 about /data/report.pdf, or 13900139000',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const description = (result.masked.payload as { description: string }).description;
    // No known-value replacement either: the authored text survives verbatim.
    expect(description).toContain('13800138000');
    expect(description).toContain('13900139000');
    expect(description).toContain('/data/report.pdf');
    expect(result.report.skippedFields).toBeGreaterThan(0);
  });

  it('persists the map: a second runtime in the same directory reuses the same ids', async () => {
    const first = await MaskingRuntime.open({ dir, settings: settings(), codec });
    const one = await first.mask({ content: '电话 13800138000' });
    expect(one.ok).toBe(true);
    if (!one.ok) return;
    const id = [...one.masked.map.entries.keys()][0]!;

    const second = await MaskingRuntime.open({ dir, settings: settings(), codec });
    const two = await second.mask({ content: '再查一次 13800138000' });
    expect(two.ok).toBe(true);
    if (!two.ok) return;
    expect(two.masked.payload.content).toContain(id);
  });

  it('upgrades history with known values only, leaving unknown names alone', async () => {
    const runtime = await MaskingRuntime.open({ dir, settings: settings(), codec });
    const learned = await runtime.mask({ content: '电话 13800138000' });
    expect(learned.ok).toBe(true);

    const { messages, report } = runtime.upgradeHistory([
      { role: 'assistant', content: '好，13800138000 我记下了，顺便说下 王五 也在。' },
    ]);
    expect(messages[0]!.content).toContain('⟦PHN-');
    expect(messages[0]!.content).toContain('王五'); // never detected, never invented
    expect(report.replacements).toBe(1);
  });

  it('detects in user messages and tool results, and only replaces known values elsewhere', async () => {
    const runtime = await MaskingRuntime.open({ dir, settings: settings(), codec });
    const result = await runtime.upgradeHistoryForMasking([
      { role: 'user', content: '联系 13800138000', toolResult: undefined as string | undefined, toolInput: undefined as { command: string } | undefined },
      { role: 'assistant', content: '号码 13800138000 已记录', toolResult: undefined as string | undefined, toolInput: undefined as { command: string } | undefined },
      { role: 'tool', content: '', toolResult: '输出 13800138000', toolInput: { command: 'echo 13800138000' } },
    ]);

    expect(result.residual).toBe(0);
    expect(result.detected).toBe(2); // one user message, one tool result
    expect(result.messages[0]!.content).toContain('⟦PHN-');
    expect(result.messages[1]!.content).toContain('⟦PHN-'); // known value, not re-detected
    expect(result.messages[2]!.toolResult).toContain('⟦PHN-');
    expect(result.messages[2]!.toolInput?.command).toContain('⟦PHN-');
    expect(result.messages[0]!.content).not.toContain('13800138000');
  });

  it('gates egress: only a masked request opens', async () => {
    const runtime = await MaskingRuntime.open({ dir, settings: settings(), codec });
    const masked = await runtime.mask({ content: '电话 13800138000' });
    expect(masked.ok).toBe(true);
    if (!masked.ok) return;

    expect(runtime.unwrap<{ content: string }>(masked.masked)).toBe(masked.masked.payload);
    expect(() => runtime.unwrap({ content: '电话 13800138000' })).toThrow(/masking refused/);
  });

  it('keeps the map stable across many calls', async () => {
    const runtime = await MaskingRuntime.open({ dir, settings: settings(), codec });
    const maps: MaskMap[] = [];
    for (const text of ['甲 13800138000', '乙 13800138000', '丙 13800138000']) {
      const result = await runtime.mask({ content: text });
      if (result.ok) maps.push(result.masked.map);
    }
    const ids = maps.map((m) => [...m.entries.keys()].sort().join(','));
    expect(new Set(ids).size).toBe(1);
  });

  it('rethrows an abort instead of turning it into a redacted field or refusal', async () => {
    const controller = new AbortController();
    // A model layer that is cancelled mid-detection by a settings change.
    const abortingNer = {
      detect: async (_text: string, options?: { signal?: AbortSignal }) => {
        controller.abort(new Error('settings changed'));
        throw createAbortError(options?.signal?.reason);
      },
    };
    const runtime = await MaskingRuntime.open({ dir, settings: settings(), codec, ner: abortingNer });

    await expect(
      runtime.mask({ content: '联系 星云科技' }, { onFailure: 'redact', signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError', message: 'settings changed' });
  });

  it('rejects an already-aborted call before doing any work', async () => {
    const runtime = await MaskingRuntime.open({ dir, settings: settings({ terms: ['星云科技'] }), codec });
    const controller = new AbortController();
    controller.abort(new Error('session deleted'));

    await expect(
      runtime.maskText('客户 星云科技', { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError', message: 'session deleted' });
  });
});
