import { afterEach, describe, expect, it } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ensureCraftPythonShim,
  ensurePythonFallbackShims,
  pythonFallbackShimsDir,
  runtimeShimsDir,
} from '../runtime-shims.ts';

describe('runtime-shims', () => {
  const roots: string[] = [];

  function tempConfigDir(): string {
    const dir = mkdtempSync(join(tmpdir(), 'craft-runtime-shims-'));
    roots.push(dir);
    return dir;
  }

  afterEach(() => {
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('writes craft-python pointing at the app venv interpreter', () => {
    const configDir = tempConfigDir();
    const pythonPath = process.platform === 'win32'
      ? 'C:\\Users\\me\\AppData\\Roaming\\Craft\\pyenv\\Scripts\\python.exe'
      : '/Users/me/Library/Application Support/Craft/pyenv/bin/python3';

    const dir = ensureCraftPythonShim(pythonPath, { configDir });
    expect(dir).toBe(runtimeShimsDir(configDir));

    const shim = join(dir, 'craft-python');
    expect(existsSync(shim)).toBe(true);
    const content = readFileSync(shim, 'utf-8');
    expect(content).toContain(`target='${pythonPath}'`);
    expect(content).toContain('unset PYTHONHOME');
    expect(content).toContain('PYTHONNOUSERSITE=1');
    expect(content).toContain('PYTHONUTF8=1');
    expect(content).toContain('PYTHONIOENCODING=utf-8');
    expect(content).toContain('exec "$target" "$@"');

    if (process.platform === 'win32') {
      const cmd = join(dir, 'craft-python.cmd');
      expect(existsSync(cmd)).toBe(true);
      const cmdContent = readFileSync(cmd, 'utf-8');
      expect(cmdContent).toContain(`"${pythonPath}" %*`);
      expect(cmdContent).toContain('set "PYTHONHOME="');
      expect(cmdContent).toContain('set "PYTHONNOUSERSITE=1"');
      expect(cmdContent).toContain('set "PYTHONUTF8=1"');
      // Git Bash/MSYS get /c/... via cygpath; WSL gets /mnt/c/...
      expect(content).toContain('cygpath -u');
      expect(content).toContain('/mnt/$drive');
      // WSL interop only forwards variables listed in WSLENV
      expect(content).toContain('WSLENV=');
    } else {
      expect(statSync(shim).mode & 0o111).not.toBe(0);
    }
  });

  it('writes python/python3 fallback wrappers with the same env hygiene', () => {
    const configDir = tempConfigDir();
    const pythonPath = process.platform === 'win32'
      ? 'C:\\Users\\me\\AppData\\Roaming\\Craft\\pyenv\\Scripts\\python.exe'
      : '/Users/me/Library/Application Support/Craft/pyenv/bin/python3';

    const dir = ensurePythonFallbackShims(pythonPath, { configDir });
    expect(dir).toBe(pythonFallbackShimsDir(configDir));
    for (const name of ['python', 'python3']) {
      const shim = join(dir, name);
      expect(existsSync(shim)).toBe(true);
      const content = readFileSync(shim, 'utf-8');
      expect(content).toContain('unset PYTHONHOME');
      expect(content).toContain('PYTHONNOUSERSITE=1');
      expect(content).toContain('PYTHONUTF8=1');
      expect(content).toContain(`target='${pythonPath}'`);
      if (process.platform === 'win32') {
        expect(existsSync(join(dir, `${name}.cmd`))).toBe(true);
      }
    }
  });
});
