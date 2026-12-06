import { describe, expect, it } from 'bun:test';

import { restoreTranscript } from '../transcript.ts';
import type { MaskMap } from '../types.ts';

const map = {
  salt: new Uint8Array([1, 2, 3]),
  entries: new Map([
    ['RT273', { id: 'RT273', type: 'PER' as const, value: '张伟' }],
    ['RP09N', { id: 'RP09N', type: 'PHN' as const, value: '13800138000' }],
  ]),
} as unknown as MaskMap;

describe('restoreTranscript', () => {
  it('puts the values back and reports nothing unresolved', () => {
    const { messages, restored, unresolved } = restoreTranscript(
      [
        { content: '客户 ⟦PER-RT273⟧，电话 ⟦PHN-RP09N⟧' },
        { content: '好的，我记下了' },
        { toolResult: '文件：⟦TRM-XXXXX⟧', toolInput: { path: '/客户/⟦PER-RT273⟧.docx' } },
      ],
      map,
    );
    expect(messages[0]!.content).toBe('客户 张伟，电话 13800138000');
    expect(messages[1]!.content).toBe('好的，我记下了');
    expect(messages[2]!.toolResult).toBe('文件：⟦TRM-XXXXX⟧'); // not in the map: left alone
    expect(messages[2]!.toolInput).toEqual({ path: '/客户/张伟.docx' });
    expect(restored).toBe(2);
    expect(unresolved).toBe(1);
  });

  it('restores attachment names but leaves their paths literal', () => {
    const { messages, restored } = restoreTranscript(
      [
        {
          content: 'see attachment',
          attachments: [{ name: '⟦PER-RT273⟧-合同.pdf', storedPath: '/a/⟦PER-RT273⟧-合同.pdf' }],
        },
      ] as any,
      map,
    );
    expect(messages[0]!.attachments?.[0]?.name).toBe('张伟-合同.pdf');
    expect((messages[0]!.attachments?.[0] as { storedPath?: string }).storedPath).toBe(
      '/a/⟦PER-RT273⟧-合同.pdf',
    );
    expect(restored).toBe(1);
  });

  it('does not invent anything for a placeholder the map never saw', () => {
    const { messages, restored, unresolved } = restoreTranscript([{ content: '⟦ORG-ZZZZZ⟧' }], map);
    expect(messages[0]!.content).toBe('⟦ORG-ZZZZZ⟧');
    expect(restored).toBe(0);
    expect(unresolved).toBe(1);
  });
});
