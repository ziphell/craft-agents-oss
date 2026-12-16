import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import {
  applyTextEncodingEnv,
  basePathProvidesPython,
  configureEnvSnapshot,
  getChildEnv,
  getEnvSnapshot,
  getSnapshotProxyEnv,
  setEnvBasePath,
  setProxyEnvOverlay,
} from '../env-snapshot.ts';

const PROXY_KEYS = ['HTTP_PROXY', 'http_proxy', 'HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy', 'NO_PROXY', 'no_proxy'] as const;

describe('env-snapshot', () => {
  const savedPath = process.env.PATH;
  const savedProxies: Record<string, string | undefined> = {};

  beforeEach(() => {
    process.env.PATH = ['/usr/bin', '/bin'].join(delimiter);
    for (const key of PROXY_KEYS) {
      savedProxies[key] = process.env[key];
      delete process.env[key];
    }
    configureEnvSnapshot({
      basePath: ['/usr/bin', '/bin'].join(delimiter),
      overlayPathEntries: ['/overlay'],
      fallbackPathEntries: [],
      proxy: {},
    });
  });

  afterEach(() => {
    configureEnvSnapshot({ proxy: {}, fallbackPathEntries: [] });
    if (savedPath === undefined) delete process.env.PATH;
    else process.env.PATH = savedPath;
    for (const key of PROXY_KEYS) {
      const value = savedProxies[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('puts overlay entries first and dedupes against the base PATH', () => {
    const snapshot = getEnvSnapshot();
    expect(snapshot.path).toBe(['/overlay', '/usr/bin', '/bin'].join(delimiter));
    expect(process.env.PATH).toBe(snapshot.path);

    configureEnvSnapshot({
      basePath: ['/custom', '/usr/bin'].join(delimiter),
      overlayPathEntries: ['/overlay', '/custom'],
    });
    expect(getEnvSnapshot().path).toBe(['/overlay', '/custom', '/usr/bin'].join(delimiter));
  });

  it('bumps the version only when the effective value changes', () => {
    const start = getEnvSnapshot().version;

    expect(setEnvBasePath(['/usr/bin', '/bin'].join(delimiter))).toBe(false);
    expect(getEnvSnapshot().version).toBe(start);

    expect(setEnvBasePath(['/usr/bin', '/bin', '/new'].join(delimiter))).toBe(true);
    expect(getEnvSnapshot().version).toBe(start + 1);

    expect(setProxyEnvOverlay({ HTTPS_PROXY: 'http://proxy:8080' })).toBe(true);
    const afterProxy = getEnvSnapshot().version;
    expect(afterProxy).toBe(start + 2);

    expect(setProxyEnvOverlay({ HTTPS_PROXY: 'http://proxy:8080' })).toBe(false);
    expect(getEnvSnapshot().version).toBe(afterProxy);
  });

  it('writes proxy overlay into process.env and removes keys it no longer manages', () => {
    setProxyEnvOverlay({
      HTTP_PROXY: 'http://p:8080',
      http_proxy: 'http://p:8080',
      NO_PROXY: 'localhost',
    });
    expect(process.env.HTTP_PROXY).toBe('http://p:8080');
    expect(process.env.NO_PROXY).toBe('localhost');
    expect(getSnapshotProxyEnv()).toEqual({
      HTTP_PROXY: 'http://p:8080',
      http_proxy: 'http://p:8080',
      NO_PROXY: 'localhost',
    });

    setProxyEnvOverlay({ HTTPS_PROXY: 'https://p:8443' });
    expect(process.env.HTTP_PROXY).toBeUndefined();
    expect(process.env.NO_PROXY).toBeUndefined();
    expect(process.env.HTTPS_PROXY).toBe('https://p:8443');
  });

  it('preserves inherited proxy env it did not manage', () => {
    process.env.HTTP_PROXY = 'http://inherited:1';
    setProxyEnvOverlay({ HTTPS_PROXY: 'http://managed:2' });
    expect(process.env.HTTP_PROXY).toBe('http://inherited:1');
  });

  it('restores an inherited proxy value when it stops managing that key', () => {
    process.env.HTTPS_PROXY = 'http://inherited:1';
    setProxyEnvOverlay({ HTTPS_PROXY: 'http://managed:2' });
    expect(process.env.HTTPS_PROXY).toBe('http://managed:2');

    setProxyEnvOverlay({});
    expect(process.env.HTTPS_PROXY).toBe('http://inherited:1');
  });

  it('surfaces fallback entries only when the base PATH has no usable Python', () => {
    const dir = mkdtempSync(join(tmpdir(), 'craft-env-snapshot-'));
    try {
      configureEnvSnapshot({
        basePath: dir,
        overlayPathEntries: ['/overlay'],
        fallbackPathEntries: ['/fallback'],
        proxy: {},
      });
      expect(getEnvSnapshot().path).toBe(['/overlay', '/fallback', dir].join(delimiter));

      // A user Python appears in the base PATH: our fallback must disappear.
      const pythonPath = join(dir, process.platform === 'win32' ? 'python.exe' : 'python3');
      writeFileSync(pythonPath, '');
      if (process.platform !== 'win32') chmodSync(pythonPath, 0o755);

      const before = getEnvSnapshot().version;
      expect(setEnvBasePath(dir)).toBe(true);
      expect(getEnvSnapshot().path).toBe(['/overlay', dir].join(delimiter));
      expect(getEnvSnapshot().version).toBe(before + 1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('recognizes Windows pyenv-style shims as a usable user Python', () => {
    const dirs: string[] = [];
    try {
      for (const name of ['python.bat', 'python3']) {
        const dir = mkdtempSync(join(tmpdir(), 'craft-env-python-shim-'));
        dirs.push(dir);
        expect(basePathProvidesPython(dir, 'win32')).toBe(false);
        writeFileSync(join(dir, name), '');
        expect(basePathProvidesPython(dir, 'win32')).toBe(true);
      }
    } finally {
      for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
    }
  });

  it('builds child env from the snapshot with extra overrides', () => {
    setProxyEnvOverlay({ HTTPS_PROXY: 'http://p:8080' });
    const env = getChildEnv({ CRAFT_SESSION_DIR: '/tmp/s', EXTRA: 'hi', HTTP_PROXY: undefined });
    const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
    expect(env[pathKey]).toBe(getEnvSnapshot().path);
    expect(env.HTTPS_PROXY).toBe('http://p:8080');
    expect(env.CRAFT_SESSION_DIR).toBe('/tmp/s');
    expect(env.EXTRA).toBe('hi');
    expect(env.HTTP_PROXY).toBeUndefined();
    expect(env.PYTHONUTF8).toBe('1');
    expect(env.PYTHONIOENCODING).toBe('utf-8');
  });

  it('fills in UTF-8 text defaults only when the locale is missing or C/POSIX', () => {
    const darwin = applyTextEncodingEnv<Record<string, string | undefined>>({}, 'darwin');
    expect(darwin).toEqual({
      LANG: 'en_US.UTF-8',
      LC_CTYPE: 'en_US.UTF-8',
      PYTHONUTF8: '1',
      PYTHONIOENCODING: 'utf-8',
    });

    const linux = applyTextEncodingEnv<Record<string, string | undefined>>(
      { LANG: 'C', LC_ALL: 'POSIX' },
      'linux',
    );
    expect(linux.LANG).toBe('C.UTF-8');
    expect(linux.LC_CTYPE).toBe('C.UTF-8');
    expect(linux.LC_ALL).toBe('C.UTF-8');

    const preserved = applyTextEncodingEnv<Record<string, string | undefined>>(
      { LANG: 'zh_CN.UTF-8', LC_ALL: 'fr_FR.UTF-8', PYTHONUTF8: '0' },
      'linux',
    );
    expect(preserved.LANG).toBe('zh_CN.UTF-8');
    expect(preserved.LC_CTYPE).toBe('fr_FR.UTF-8');
    expect(preserved.LC_ALL).toBe('fr_FR.UTF-8');
    expect(preserved.PYTHONUTF8).toBe('1');

    // Windows env keys are case-insensitive.
    const windows = applyTextEncodingEnv<Record<string, string | undefined>>({ Lang: 'C' }, 'win32');
    expect(windows.LANG).toBe('C.UTF-8');
    expect(windows.Lang).toBeUndefined();
  });
});
