import { describe, expect, it } from 'bun:test';

import { ClaudeAgent } from '../claude-agent.ts';
import { MASK_REFUSED } from '../../masking/payload.ts';

/** The two dependencies `maskToolOutput` reads; the rest of the class is not needed. */
function agentWith(runtime: unknown): any {
  const agent = Object.create(ClaudeAgent.prototype) as any;
  agent.guardLargeMcpToolOutput = async () => ({ continue: true });
  agent.sessionMasking = async () => runtime;
  return agent;
}

const input = (response: unknown) => ({
  hook_event_name: 'PostToolUse' as const,
  tool_name: 'Read',
  tool_response: response,
});

describe('Claude tool-result masking', () => {
  it('replaces the model-visible text with the masked text', async () => {
    const agent = agentWith({
      maskText: async () => ({ masked: 'Call ⟦PHN-7QX2M⟧', residual: [] }),
    });
    const output = await agent.maskToolOutput(input('Call 13800138000'));
    expect(output.hookSpecificOutput.updatedToolOutput).toBe('Call ⟦PHN-7QX2M⟧');
  });

  it('withholds the result instead of sending plaintext when a residual survives', async () => {
    const agent = agentWith({
      maskText: async () => ({
        masked: 'Call 13800138000',
        residual: [{ start: 5, end: 16, type: 'PHN' }],
      }),
    });
    const output = await agent.maskToolOutput(input('Call 13800138000'));
    expect(output.hookSpecificOutput.updatedToolOutput).toBe(MASK_REFUSED);
  });

  it('leaves the result alone when masking is off', async () => {
    const agent = agentWith(undefined);
    const output = await agent.maskToolOutput(input('Call 13800138000'));
    expect(output.hookSpecificOutput).toBeUndefined();
  });
});
