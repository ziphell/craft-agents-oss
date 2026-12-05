import { describe, expect, it } from 'bun:test';

import { maskForRequest } from '../pipeline.ts';
import { restoreValues } from '../restore.ts';
import { placeholder } from '../types.ts';

const text = '周敏的号码是 13800138000';
const masked = await maskForRequest(text, {
  salt: new TextEncoder().encode('restore-salt'),
  terms: ['周敏'],
});
const map = masked.map;
const phoneEntry = [...map.entries.entries()].find(([, entry]) => entry.type === 'PHN');
const personEntry = [...map.entries.entries()].find(([, entry]) => entry.type === 'TRM');
const phonePlaceholder = phoneEntry ? placeholder('PHN', phoneEntry[0]) : '';
const personPlaceholder = personEntry ? placeholder('TRM', personEntry[0]) : '';

describe('restoreValues', () => {
  it('puts real values back in every nested string leaf', () => {
    const result = restoreValues(
      {
        command: `cat ${personPlaceholder}.docx`,
        args: { path: `${personPlaceholder}.docx`, note: `call ${phonePlaceholder}` },
      },
      map,
    );
    expect(result.value).toEqual({
      command: 'cat 周敏.docx',
      args: { path: '周敏.docx', note: 'call 13800138000' },
    });
    expect(result.unknown).toEqual([]);
  });

  it('restores a id whose type the model rewrote, and reports it', () => {
    const wrongType = phonePlaceholder.replace('PHN-', 'ORG-');
    const result = restoreValues({ command: wrongType }, map);
    expect(result.value).toEqual({ command: '13800138000' });
    expect(result.typeMismatch).toEqual([wrongType]);
  });

  it('leaves an unknown placeholder in place and reports it', () => {
    const invented = '⟦PER-ZZZZZ⟧';
    const result = restoreValues({ path: invented }, map);
    expect(result.value).toEqual({ path: invented });
    expect(result.unknown).toEqual([invented]);
  });

  it('does not skip keys that happen to be protocol words in a tool payload', () => {
    const result = restoreValues({ type: personPlaceholder, name: personPlaceholder }, map);
    expect(result.value).toEqual({ type: '周敏', name: '周敏' });
  });
});
