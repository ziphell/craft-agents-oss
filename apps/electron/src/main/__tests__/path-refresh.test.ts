import { describe, expect, it } from 'bun:test';
import {
  expandWindowsEnvVars,
  extractLoginShellPath,
  parseRegistryPath,
  LOGIN_PATH_BEGIN,
  LOGIN_PATH_END,
} from '../path-refresh';

describe('parseRegistryPath', () => {
  it('reads REG_EXPAND_SZ values', () => {
    const output = [
      '',
      'HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment',
      '    Path    REG_EXPAND_SZ    %SystemRoot%\\system32;C:\\Program Files\\Git\\cmd',
      '',
    ].join('\r\n');
    expect(parseRegistryPath(output)).toBe('%SystemRoot%\\system32;C:\\Program Files\\Git\\cmd');
  });

  it('reads REG_SZ values', () => {
    const output = '    Path    REG_SZ    C:\\tools\\bin\r\n';
    expect(parseRegistryPath(output)).toBe('C:\\tools\\bin');
  });

  it('returns null when the value is absent', () => {
    expect(parseRegistryPath('ERROR: The system was unable to find the specified registry key or value.')).toBeNull();
  });
});

describe('expandWindowsEnvVars', () => {
  it('expands %VAR% case-insensitively', () => {
    const env = { SystemRoot: 'C:\\Windows', USERPROFILE: 'C:\\Users\\me' };
    expect(
      expandWindowsEnvVars('%SystemRoot%\\system32;%userprofile%\\bin;%MISSING%\\x', env),
    ).toBe('C:\\Windows\\system32;C:\\Users\\me\\bin;%MISSING%\\x');
  });

  it('leaves values without references untouched', () => {
    expect(expandWindowsEnvVars('C:\\Windows\\system32', {})).toBe('C:\\Windows\\system32');
  });
});

describe('extractLoginShellPath', () => {
  it('reads PATH between the markers amid shell startup noise', () => {
    const output = `noise\n${LOGIN_PATH_BEGIN}/opt/homebrew/bin:/usr/bin:/bin${LOGIN_PATH_END}\nmore\n`;
    expect(extractLoginShellPath(output)).toBe('/opt/homebrew/bin:/usr/bin:/bin');
  });

  it('returns null when markers are missing or the value is empty', () => {
    expect(extractLoginShellPath('no markers here')).toBeNull();
    expect(extractLoginShellPath(`${LOGIN_PATH_BEGIN}${LOGIN_PATH_END}`)).toBeNull();
  });
});
