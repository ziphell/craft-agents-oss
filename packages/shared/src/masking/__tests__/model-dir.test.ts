import { afterEach, describe, expect, it } from 'bun:test';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { pickModelDir, piiModelCandidates, resolvePiiModelDir } from '../model-dir.ts';

const previous = process.env.CRAFT_PII_MODEL_DIR;

afterEach(() => {
  if (previous === undefined) delete process.env.CRAFT_PII_MODEL_DIR;
  else process.env.CRAFT_PII_MODEL_DIR = previous;
});

/** A directory that looks like a model dir to the resolver. */
async function fakeModelDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'pii-model-'));
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'model_int8.onnx'), 'x');
  await writeFile(join(dir, 'tokenizer.json'), '{}');
  return dir;
}

describe('pii model directory', () => {
  it('prefers what the caller passed', async () => {
    const dir = await fakeModelDir();
    expect(resolvePiiModelDir(dir)).toBe(dir);
  });

  it('honours the environment override, which is how a packaged build is exercised', async () => {
    const dir = await fakeModelDir();
    process.env.CRAFT_PII_MODEL_DIR = dir;
    expect(resolvePiiModelDir()).toBe(dir);
  });

  it('falls back to the checkout, so tests and a dev run need no packaging', () => {
    delete process.env.CRAFT_PII_MODEL_DIR;
    const resolved = resolvePiiModelDir();
    expect(resolved.replaceAll('\\', '/')).toContain('research/pii-masking/models/electra-kd');
  });

  it('skips a half-staged directory instead of using it', async () => {
    const empty = await mkdtemp(join(tmpdir(), 'pii-model-empty-'));
    process.env.CRAFT_PII_MODEL_DIR = empty;
    // it is a candidate, but it is not usable, so the checkout wins
    expect(piiModelCandidates().includes(empty)).toBe(true);
    expect(resolvePiiModelDir()).not.toBe(empty);
  });

  it('refuses, naming every place it looked, when nothing is usable', async () => {
    const empty = await mkdtemp(join(tmpdir(), 'pii-model-empty-'));
    expect(() => pickModelDir([empty, join(empty, 'nope')])).toThrow(/PII model not found/);
    expect(() => pickModelDir([empty])).toThrow(empty);
  });
});
