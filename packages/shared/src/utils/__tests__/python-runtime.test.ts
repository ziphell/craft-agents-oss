import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  appPythonPaths,
  applyPythonRuntimeEnv,
  ensureAppPythonRuntime,
} from '../python-runtime.ts';

describe('python-runtime', () => {
  let root: string;
  let configDir: string;
  let basePath: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'craft-python-runtime-'));
    configDir = join(root, 'config');
    basePath = join(root, 'bundled-python');
    writeFileSync(basePath, 'fake interpreter');
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  function fakeCreateVenv(calls: string[]) {
    return (base: string, venvDir: string) => {
      calls.push(base);
      const paths = appPythonPaths(configDir);
      mkdirSync(paths.binDir, { recursive: true });
      writeFileSync(paths.venvPython, 'fake venv python');
      return { status: 0, stderr: '' };
    };
  }

  it('builds the venv once and reuses it while the base is unchanged', () => {
    const calls: string[] = [];
    const createVenv = fakeCreateVenv(calls);

    const first = ensureAppPythonRuntime({ configDir, basePython: basePath, createVenv });
    expect(first.ready).toBe(true);
    expect(first.python).toBe(appPythonPaths(configDir).venvPython);
    expect(calls).toEqual([basePath]);

    const second = ensureAppPythonRuntime({ configDir, basePython: basePath, createVenv });
    expect(second.ready).toBe(true);
    expect(calls).toHaveLength(1);
    expect(readFileSync(join(configDir, 'pyenv', '.craft-python-base'), 'utf-8').trim().startsWith(basePath)).toBe(true);
  });

  it('rebuilds the venv when the base interpreter path changes', () => {
    const calls: string[] = [];
    const createVenv = fakeCreateVenv(calls);

    ensureAppPythonRuntime({ configDir, basePython: basePath, createVenv });
    const nextBase = join(root, 'new-bundled-python');
    writeFileSync(nextBase, 'new interpreter');

    const rebuilt = ensureAppPythonRuntime({ configDir, basePython: nextBase, createVenv });
    expect(rebuilt.ready).toBe(true);
    expect(calls).toEqual([basePath, nextBase]);
  });

  it('gives pip entry points the same Python env hygiene as craft-python', () => {
    const runtime = ensureAppPythonRuntime({
      configDir,
      basePython: basePath,
      createVenv: fakeCreateVenv([]),
    });
    const pipScript = readFileSync(join(runtime.binDir, 'pip'), 'utf-8');
    expect(pipScript).toContain('unset PYTHONHOME');
    expect(pipScript).toContain('PYTHONNOUSERSITE=1');
    expect(pipScript).toContain('PYTHONUTF8=1');
    expect(pipScript).toContain('PYTHONIOENCODING=utf-8');
    if (process.platform === 'win32') {
      const cmd = readFileSync(join(runtime.binDir, 'pip.cmd'), 'utf-8');
      expect(cmd).toContain('set "PYTHONHOME="');
      expect(cmd).toContain('set "PYTHONNOUSERSITE=1"');
    }
  });

  it('refreshes pip entry points when reusing an existing venv', () => {
    const calls: string[] = [];
    const createVenv = fakeCreateVenv(calls);
    const runtime = ensureAppPythonRuntime({ configDir, basePython: basePath, createVenv });
    const pipFile = join(runtime.binDir, 'pip');
    writeFileSync(pipFile, 'stale wrapper');

    ensureAppPythonRuntime({ configDir, basePython: basePath, createVenv });
    expect(calls).toHaveLength(1);
    expect(readFileSync(pipFile, 'utf-8')).toContain('PYTHONNOUSERSITE=1');
  });

  it('reports not ready when no bundled interpreter exists', () => {
    const runtime = ensureAppPythonRuntime({
      configDir,
      basePython: join(root, 'missing-python'),
      createVenv: fakeCreateVenv([]),
    });
    expect(runtime.ready).toBe(false);
    expect(runtime.error).toContain('not found');
  });

  it('surfaces venv creation failures', () => {
    const runtime = ensureAppPythonRuntime({
      configDir,
      basePython: basePath,
      createVenv: () => ({ status: 1, stderr: 'venv is sad' }),
    });
    expect(runtime.ready).toBe(false);
    expect(runtime.error).toContain('venv is sad');
    expect(existsSync(appPythonPaths(configDir).venvPython)).toBe(false);
  });

  it('exposes CRAFT_PYTHON without touching shell PATH or VIRTUAL_ENV', () => {
    const calls: string[] = [];
    const runtime = ensureAppPythonRuntime({
      configDir,
      basePython: basePath,
      createVenv: fakeCreateVenv(calls),
    });
    const saved = {
      CRAFT_PYTHON: process.env.CRAFT_PYTHON,
      VIRTUAL_ENV: process.env.VIRTUAL_ENV,
      PATH: process.env.PATH,
    };
    try {
      process.env.PATH = '/usr/bin';
      delete process.env.VIRTUAL_ENV;
      expect(applyPythonRuntimeEnv(runtime)).toBe(true);
      expect(process.env.CRAFT_PYTHON).toBe(runtime.python);
      // User/developer environment stays untouched; the snapshot decides the shell PATH fallback.
      expect(process.env.VIRTUAL_ENV).toBeUndefined();
      expect(process.env.PATH).toBe('/usr/bin');
    } finally {
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
