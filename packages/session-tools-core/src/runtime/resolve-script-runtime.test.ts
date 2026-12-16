import { describe, it, expect } from 'bun:test';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { resolveBundledPython, resolveScriptRuntime } from './resolve-script-runtime.ts';

function bundledPythonPath(root: string): string {
  const key = `${process.platform}-${process.arch}`;
  return process.platform === 'win32'
    ? join(root, 'resources', 'python', key, 'python.exe')
    : join(root, 'resources', 'python', key, 'bin', 'python3');
}

function withEnv<T>(overrides: Record<string, string | undefined>, fn: () => T): T {
  const saved = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(overrides)) {
    saved.set(key, process.env[key]);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    return fn();
  } finally {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

describe('resolveScriptRuntime', () => {
  it('prefers CRAFT_PYTHON', () => {
    withEnv({ CRAFT_PYTHON: '/tmp/custom-python' }, () => {
      const resolved = resolveScriptRuntime({ isPackaged: false });
      expect(resolved.command).toBe('/tmp/custom-python');
      expect(resolved.argsPrefix).toEqual([]);
      expect(resolved.source).toBe('env');
    });
  });

  it('rejects bare CRAFT_PYTHON command in packaged mode', () => {
    withEnv({ CRAFT_PYTHON: 'python3' }, () => {
      expect(() => resolveScriptRuntime({ isPackaged: true })).toThrow(
        'do not allow PATH-based runtime resolution'
      );
    });
  });

  it('rejects a missing CRAFT_PYTHON path in packaged mode', () => {
    withEnv({ CRAFT_PYTHON: join(tmpdir(), 'craft-no-such-python-xyz') }, () => {
      expect(() => resolveScriptRuntime({ isPackaged: true })).toThrow(
        'does not exist'
      );
    });
  });

  it('finds the bundled Python under resources/python', () => {
    const base = mkdtempSync(join(tmpdir(), 'runtime-resolver-'));
    const pythonPath = bundledPythonPath(base);
    mkdirSync(join(pythonPath, '..'), { recursive: true });
    writeFileSync(pythonPath, '');

    withEnv({ CRAFT_PYTHON: undefined }, () => {
      expect(resolveBundledPython({ resourcesBasePath: base })).toBe(pythonPath);

      const resolved = resolveScriptRuntime({ isPackaged: true, resourcesBasePath: base });
      expect(resolved.command).toBe(pythonPath);
      expect(resolved.argsPrefix).toEqual([]);
      expect(resolved.env).toEqual({});
      expect(resolved.source).toBe('bundled');
    });
  });

  it('reports a missing bundled Python in packaged mode', () => {
    const base = mkdtempSync(join(tmpdir(), 'runtime-resolver-empty-'));

    withEnv(
      {
        CRAFT_PYTHON: undefined,
        CRAFT_RESOURCES_BASE: undefined,
        CRAFT_APP_ROOT: undefined,
        CRAFT_BUNDLED_ASSETS_ROOT: undefined,
        CRAFT_RESOURCES_PATH: undefined,
      },
      () => {
        expect(() => resolveScriptRuntime({ isPackaged: true, resourcesBasePath: base })).toThrow(
          'Python runtime unavailable in packaged app'
        );
      }
    );
  });
});
