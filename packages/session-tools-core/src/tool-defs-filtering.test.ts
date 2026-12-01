import { describe, it, expect } from 'bun:test';
import {
  SESSION_TOOL_DEFS,
  getSessionToolDefs,
  getSessionToolNames,
  getSessionToolRegistry,
  getSessionSafeAllowedToolNames,
  getSessionSafeBlockedToolNames,
  getToolDefsAsJsonSchema,
} from './tool-defs.ts';

describe('session tool filtering helpers', () => {
  it('excludes developer feedback tool when includeDeveloperFeedback is false', () => {
    const defs = getSessionToolDefs({ includeDeveloperFeedback: false });
    const names = defs.map(d => d.name);

    expect(names.includes('send_developer_feedback')).toBe(false);
  });

  it('includes developer feedback tool when includeDeveloperFeedback is true', () => {
    const defs = getSessionToolDefs({ includeDeveloperFeedback: true });
    const names = defs.map(d => d.name);

    expect(names.includes('send_developer_feedback')).toBe(true);
  });

  it('hides the decide tool unless includeDecide is true', () => {
    expect(getSessionToolDefs().some(d => d.name === 'decide')).toBe(false);
    expect(getSessionToolDefs({ includeDeveloperFeedback: true }).some(d => d.name === 'decide')).toBe(false);
    expect(getSessionToolDefs({ includeDecide: false }).some(d => d.name === 'decide')).toBe(false);
    expect(getSessionToolDefs({ includeDecide: true }).some(d => d.name === 'decide')).toBe(true);
    expect(getToolDefsAsJsonSchema({ prefix: 'mcp__session__' }).some(d => d.name === 'mcp__session__decide')).toBe(false);
    expect(getToolDefsAsJsonSchema({ prefix: 'mcp__session__', includeDecide: true }).some(d => d.name === 'mcp__session__decide')).toBe(true);
    // Unfiltered constants still know the tool so backends can execute it once advertised.
    expect(SESSION_TOOL_DEFS.some(d => d.name === 'decide' && d.executionMode === 'registry' && d.readOnly === true)).toBe(true);
  });

  it('hides project-scoped tools when the conversation has no project', () => {
    const projectNames = ['reel_tool'];
    const without = getSessionToolDefs({ hasProject: false }).map(d => d.name);
    const withProject = getSessionToolDefs({ hasProject: true }).map(d => d.name);

    for (const name of projectNames) {
      expect(without.includes(name)).toBe(false);
      expect(withProject.includes(name)).toBe(true);
    }
    // Media generation follows the conversation's content root, so it is offered either way.
    expect(without.includes('media_tool')).toBe(true);
    // A caller that does not know the binding keeps the tools (tests, hosts).
    expect(getSessionToolDefs().some(d => d.name === 'media_tool')).toBe(true);
    expect(
      getToolDefsAsJsonSchema({ prefix: 'mcp__session__', hasProject: false }).some(
        d => d.name === 'mcp__session__reel_tool',
      ),
    ).toBe(false);
  });

  it('hides the device door on a hub that has never paired a device', () => {
    const without = getSessionToolDefs({ hasDevices: false }).map(d => d.name);
    const withDevices = getSessionToolDefs({ hasDevices: true }).map(d => d.name);

    expect(without.includes('device_tool')).toBe(false);
    expect(withDevices.includes('device_tool')).toBe(true);
    // A caller that does not know the pairing state keeps the tool (tests, hosts).
    expect(getSessionToolDefs().some(d => d.name === 'device_tool')).toBe(true);
    expect(
      getToolDefsAsJsonSchema({ prefix: 'mcp__session__', hasDevices: false }).some(
        d => d.name === 'mcp__session__device_tool',
      ),
    ).toBe(false);
  });

  it('hides each source family unless its sources publish something', () => {
    const RESOURCE_TOOLS = ['source_list_resources', 'source_read_resource'];
    const PROMPT_TOOLS = ['source_list_prompts', 'source_get_prompt'];
    const names = (options?: Parameters<typeof getSessionToolDefs>[0]) => getSessionToolDefs(options).map(d => d.name);

    // Neither family published anything: all four doors stay out — the common case, since most
    // MCP servers publish resources and prompts never.
    const none = names({ hasSourceResources: false, hasSourcePrompts: false });
    for (const name of [...RESOURCE_TOOLS, ...PROMPT_TOOLS]) expect(none.includes(name)).toBe(false);

    // A server that publishes prompts only gets the prompt pair, not the resource pair.
    const promptsOnly = names({ hasSourceResources: false, hasSourcePrompts: true });
    for (const name of PROMPT_TOOLS) expect(promptsOnly.includes(name)).toBe(true);
    for (const name of RESOURCE_TOOLS) expect(promptsOnly.includes(name)).toBe(false);

    // And the other way round: a docs server publishing guides, no prompts.
    const resourcesOnly = names({ hasSourceResources: true, hasSourcePrompts: false });
    for (const name of RESOURCE_TOOLS) expect(resourcesOnly.includes(name)).toBe(true);
    for (const name of PROMPT_TOOLS) expect(resourcesOnly.includes(name)).toBe(false);

    // A caller that does not know (tests, a host without an MCP pool) keeps all four.
    const unknown = names();
    for (const name of [...RESOURCE_TOOLS, ...PROMPT_TOOLS]) expect(unknown.includes(name)).toBe(true);
  });

  it('name set and registry stay aligned for filtered output', () => {
    const names = getSessionToolNames({ includeDeveloperFeedback: false });
    const registry = getSessionToolRegistry({ includeDeveloperFeedback: false });

    expect(registry.has('send_developer_feedback')).toBe(false);
    expect(names.has('send_developer_feedback')).toBe(false);

    for (const name of names) {
      expect(registry.has(name)).toBe(true);
    }
  });

  it('json schema conversion respects includeDeveloperFeedback filter', () => {
    const defs = getToolDefsAsJsonSchema({ includeDeveloperFeedback: false });
    const names = defs.map(d => d.name);

    expect(names.includes('send_developer_feedback')).toBe(false);
  });

  it('all canonical session tools declare safeMode metadata', () => {
    for (const def of SESSION_TOOL_DEFS) {
      expect(def.safeMode === 'allow' || def.safeMode === 'block').toBe(true);
    }
  });

  it('safe-mode helper sets classify expected tools', () => {
    const allowed = getSessionSafeAllowedToolNames();
    const blocked = getSessionSafeBlockedToolNames();

    expect(allowed.has('send_developer_feedback')).toBe(true);
    expect(allowed.has('call_llm')).toBe(true);
    expect(allowed.has('browser_tool')).toBe(true);
    expect(allowed.has('script_sandbox')).toBe(true);
    // decide only reads and judges; Explore-safe once it is advertised
    expect(getSessionSafeAllowedToolNames({ includeDecide: true }).has('decide')).toBe(true);

    expect(blocked.has('source_oauth_trigger')).toBe(true);
    expect(blocked.has('source_credential_prompt')).toBe(true);
    expect(blocked.has('spawn_session')).toBe(true);
  });

  it('safe-mode helpers support MCP prefixing', () => {
    const allowedPrefixed = getSessionSafeAllowedToolNames({ prefix: 'mcp__session__' });
    const blockedPrefixed = getSessionSafeBlockedToolNames({ prefix: 'mcp__session__' });

    expect(allowedPrefixed.has('mcp__session__send_developer_feedback')).toBe(true);
    expect(allowedPrefixed.has('mcp__session__call_llm')).toBe(true);
    expect(allowedPrefixed.has('mcp__session__script_sandbox')).toBe(true);
    expect(blockedPrefixed.has('mcp__session__source_oauth_trigger')).toBe(true);
    expect(blockedPrefixed.has('mcp__session__spawn_session')).toBe(true);
  });
});
