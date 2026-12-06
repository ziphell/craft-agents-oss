import { afterEach, describe, expect, it } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createSession } from '../storage.ts';

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe('createSession masking inheritance', () => {
  it('persists the masking override it was given (spawn/fork inheritance)', async () => {
    const root = await mkdtemp(join(tmpdir(), 'session-mask-'));
    roots.push(root);

    const session = await createSession(root, {
      name: 'child',
      masking: { enabled: true, terms: ['客户名'] },
    });

    expect(session.masking).toEqual({ enabled: true, terms: ['客户名'] });
  });

  it('leaves masking unset so the workspace/project defaults stay dynamic', async () => {
    const root = await mkdtemp(join(tmpdir(), 'session-mask-'));
    roots.push(root);

    const session = await createSession(root, { name: 'ordinary' });

    expect(session.masking).toBeUndefined();
  });
});
