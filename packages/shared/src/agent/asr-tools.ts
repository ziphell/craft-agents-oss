/**
 * `asr_tool` — recordings into words.
 *
 * The route is the person's setting (`Settings › Speech`): this machine, or an account. Keeping the
 * choice behind one door is what lets the agent ask for "the words" without having to know which
 * side will do the work. Speaking text into a file is an account job, so it is `media_tool`'s.
 */

import { tool } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import { TOOL_DESCRIPTIONS } from '@craft-agent/session-tools-core';
import { executeAsrToolCommand } from './asr-commands.ts';
import { toolUseIdFromSdkExtra } from './trace-hook.ts';
import type { TraceDrillDownEvent, TraceEgressEvent } from './trace-hook.ts';
import type { BrowserPaneFns } from './browser-pane.ts';

type ContentBlock = { type: 'text'; text: string };

export interface AsrToolOptions {
  workspaceRootPath?: string;
  sessionId?: string;
  getSessionInfo?: () => { projectId?: string; workingDirectory?: string } | null;
  /** Whether this session's masking switch is on — cloud recognition is refused when it is. */
  getMaskingEnabled?: () => boolean;
  /** Whether raw audio is kept off cloud routes. Missing means on. */
  getAudioFiltering?: () => boolean;
  /** The decoder to separate a video's soundtrack with — the same one `recording_tool` uses. */
  getBrowserPaneFns?: () => BrowserPaneFns | undefined;
  getRecordingFns?: () => Pick<BrowserPaneFns, 'extractAudio'> | undefined;
  /** Report a cloud hand-off at the moment it happens. */
  onEgress?: (event: TraceEgressEvent) => void;
  /** Report the recognition call (local or cloud) as a trace drill-down. */
  onDrillDown?: (event: TraceDrillDownEvent) => void;
  /** What this machine / account pair can do, as the brief the model reads. */
  description?: string;
}

export function createAsrTools(options: AsrToolOptions) {
  return [
    tool(
      'asr_tool',
      options.description ?? (TOOL_DESCRIPTIONS as Record<string, string>).asr_tool ?? 'Speech to text.',
      {
        command: z.union([z.string(), z.array(z.string())]).describe(
          'Speech command as a string (e.g., "transcribe words.wav") or array. One command per call.',
        ),
      },
      async (args, extra) => {
        try {
          // The recognition span belongs under this tool call, not beside it.
          const toolUseId = toolUseIdFromSdkExtra(extra);
          const fns = options.getBrowserPaneFns?.() ?? options.getRecordingFns?.();
          const result = await executeAsrToolCommand({
            command: args.command,
            ...(fns ? { fns } : {}),
            ...(options.workspaceRootPath ? { workspaceRootPath: options.workspaceRootPath } : {}),
            ...(options.sessionId ? { sessionId: options.sessionId } : {}),
            ...(options.getSessionInfo ? { getSessionInfo: options.getSessionInfo } : {}),
            ...(options.getMaskingEnabled?.() === true ? { maskingEnabled: true } : {}),
            ...(options.getAudioFiltering?.() === false ? { audioFiltering: false } : {}),
            ...(options.onEgress ? { onEgress: options.onEgress } : {}),
            ...(options.onDrillDown ? { onDrillDown: options.onDrillDown } : {}),
            ...(toolUseId ? { traceParentToolUseId: toolUseId } : {}),
          });
          const content: ContentBlock[] = [{ type: 'text' as const, text: result.output }];
          return { content };
        } catch (error) {
          return {
            content: [{ type: 'text' as const, text: `Error: ${error instanceof Error ? error.message : String(error)}` }],
            isError: true,
          };
        }
      },
    ),
  ];
}
