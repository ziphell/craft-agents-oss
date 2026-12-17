/**
 * Pi Session Tool Proxy Definitions
 *
 * Thin wrapper around the canonical tool definitions in @craft-agent/session-tools-core.
 * Adds the `mcp__session__` prefix that the Pi SDK expects.
 */

import {
  getToolDefsAsJsonSchema,
  SESSION_TOOL_NAMES,
  type JsonSchemaToolDef,
} from '@craft-agent/session-tools-core';
import { FEATURE_FLAGS } from '../../../feature-flags.ts';
import { isDecisionFeatureActive } from '../../../decisions/resolve.ts';

export type SessionToolProxyDef = JsonSchemaToolDef;

export { SESSION_TOOL_NAMES };

/**
 * Which of the two MCP source families this conversation was offered.
 *
 * Passed through to the canonical filter so the Pi backend advertises exactly the list Claude
 * does: a conversation whose sources publish no resources is offered no resource tools on either
 * backend, and the same for prompts.
 */
export interface SourceDoorFlags {
  resources: boolean;
  prompts: boolean;
}

export function getSessionToolProxyDefs(
  hasProject?: boolean,
  hasDevices?: boolean,
  sourceDoors?: SourceDoorFlags,
  briefCapabilities?: readonly string[],
): SessionToolProxyDef[] {
  return getToolDefsAsJsonSchema({
    prefix: 'mcp__session__',
    includeDeveloperFeedback: FEATURE_FLAGS.developerFeedback,
    // Same gate as the Claude path (session-scoped-tools.ts): advertise `decide`
    // only while the decision layer is on.
    includeDecide: isDecisionFeatureActive('decideTool'),
    // A conversation without a project is not offered media/library/cut tools.
    hasProject,
    // A hub that has never paired a machine is not offered the device door.
    hasDevices,
    // Same two gates as the Claude factory: no published resources, no resource tools.
    hasSourceResources: sourceDoors?.resources,
    hasSourcePrompts: sourceDoors?.prompts,
    // Same capability paragraphs as the Claude factory, so both advertise the same brief.
    briefCapabilities,
  });
}
