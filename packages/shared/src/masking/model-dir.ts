/**
 * Where the on-device PII model lives.
 *
 * The same four places, in the same order, as the ONNX runtime next door: what the caller
 * passed, an environment override, the packaged copy, then the checkout. The packaged copy
 * is what ships (`resources/pii-models/electra-kd`, staged by `scripts/stage-pii-model.ts`);
 * the checkout path is what makes `bun test` and a dev run work without packaging anything.
 *
 * A missing model is thrown, never degraded away: a detector that starts with no weights
 * and reports "no entities found" is the failure mode this whole layer exists to prevent.
 */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

const REQUIRED = ['model_int8.onnx', 'tokenizer.json'] as const;

const isModelDir = (dir: string | undefined): dir is string =>
  Boolean(dir) && REQUIRED.every((file) => existsSync(join(dir as string, file)));

/**
 * The checkout's model directory, found by walking up from the app root / cwd.
 *
 * `import.meta.dir` is Bun-only and is an empty object in the Electron main's CJS bundle,
 * which made esbuild warn on every build. Walking up is runtime-neutral: it works in the
 * packaged app, a dev checkout, and `bun test` without bundler support.
 */
function findCheckoutModelDir(): string | undefined {
  let dir = process.env.CRAFT_APP_ROOT?.trim() || process.cwd();
  for (let level = 0; level < 6; level++) {
    const candidate = join(dir, 'research', 'pii-masking', 'models', 'electra-kd');
    if (existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return undefined;
}

/** Candidate directories, most specific first. Exported for tests and for diagnostics. */
export function piiModelCandidates(explicit?: string): string[] {
  const override = process.env.CRAFT_PII_MODEL_DIR?.trim();
  const resources = (process as { resourcesPath?: string }).resourcesPath ?? '';
  const roots = [resources, resources ? `${resources}/app` : ''].filter(Boolean);
  const packaged = roots.map((root) => `${root}/resources/pii-models/electra-kd`);
  const checkout = findCheckoutModelDir() ?? '';
  return [explicit, override, ...packaged, checkout].filter((p): p is string => Boolean(p));
}

/**
 * Resolve the model directory, or explain why none was found.
 *
 * The error lists every candidate — the usual cause is "packaged build without running the
 * staging script", and the message should say so instead of leaving someone to guess.
 */
export function resolvePiiModelDir(explicit?: string): string {
  return pickModelDir(piiModelCandidates(explicit));
}

/**
 * The first candidate that actually holds both files, or a refusal that lists them all.
 *
 * Separated from the candidate list so the refusal is testable: from a checkout the list
 * always ends at a real model, and "not found" would otherwise be unreachable in a test.
 */
export function pickModelDir(candidates: readonly string[]): string {
  for (const dir of candidates) {
    if (isModelDir(dir)) return dir;
  }
  throw new Error(
    `PII model not found. Looked in: ${candidates.join('; ')}. ` +
      'Run `bun run stage:pii-model` before packaging.',
  );
}
