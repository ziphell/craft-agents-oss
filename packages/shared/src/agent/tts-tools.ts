/**
 * `tts_tool` — text into a speech file.
 *
 * The provider is the workspace's own speech setting, so the tool has no provider choice to make:
 * the person configured one voice and key, and that is what answers. The door is offered only
 * after that configuration exists (`ttsReady` + the tool surface), so a workspace that never set
 * speech synthesis up pays neither for the brief nor for a tool that can only refuse.
 */

import { tool } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import { TOOL_DESCRIPTIONS } from '@craft-agent/session-tools-core';
import { executeTtsToolCommand } from './tts-commands.ts';
import { toolUseIdFromSdkExtra, type TraceDrillDownEvent, type TraceEgressEvent } from './trace-hook.ts';
import type { TtsConfig } from '../media/tts-config.ts';

type ContentBlock = { type: 'text'; text: string };

export interface TtsToolOptions {
  workspaceRootPath?: string;
  sessionId?: string;
  getSessionInfo?: () => { projectId?: string; workingDirectory?: string } | null;
  /** Injected by tests, so a run does not depend on the machine's settings or network. */
  config?: TtsConfig;
  apiKey?: string | null;
  fetchImpl?: typeof fetch;
  /** Whether this session's masking switch is on — a cloud voice call is another egress. */
  getMaskingEnabled?: () => boolean;
  /** Mask text before it leaves; a throw is the refusal (fail closed). */
  maskText?: (text: string) => Promise<string>;
  /** Report the cloud hand-off at the moment it happens. */
  onEgress?: (event: TraceEgressEvent) => void;
  /** Report the synthesis call as a trace drill-down. */
  onDrillDown?: (event: TraceDrillDownEvent) => void;
  /** What this machine / account pair can do, as the brief the model reads. */
  description?: string;
}

export function createTtsTools(options: TtsToolOptions) {
  return [
    tool(
      'tts_tool',
      options.description ??
        (TOOL_DESCRIPTIONS as Record<string, string>).tts_tool ??
        'Text to speech.',
      {
        command: z.union([z.string(), z.array(z.string())]).describe(
          'Speech command as a string (e.g., "synthesize --text \\"你好\\" --out assets/voice.mp3") or array. One command per call.',
        ),
      },
      async (args, extra) => {
        try {
          const toolUseId = toolUseIdFromSdkExtra(extra);
          const maskingEnabled = options.getMaskingEnabled?.() === true;
          const result = await executeTtsToolCommand({
            command: args.command,
            ...(options.workspaceRootPath ? { workspaceRootPath: options.workspaceRootPath } : {}),
            ...(options.sessionId ? { sessionId: options.sessionId } : {}),
            ...(options.getSessionInfo ? { getSessionInfo: options.getSessionInfo } : {}),
            ...(options.config ? { config: options.config } : {}),
            ...(options.apiKey !== undefined ? { apiKey: options.apiKey } : {}),
            ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
            ...(maskingEnabled ? { maskingEnabled: true } : {}),
            ...(maskingEnabled && options.maskText ? { maskText: options.maskText } : {}),
            ...(options.onEgress ? { onEgress: options.onEgress } : {}),
            ...(options.onDrillDown ? { onDrillDown: options.onDrillDown } : {}),
            ...(toolUseId ? { traceParentToolUseId: toolUseId } : {}),
          });
          const content: ContentBlock[] = [{ type: 'text' as const, text: result.output }];
          return result.appendReleaseHint
            ? { content, isError: true }
            : { content };
        } catch (error) {
          return {
            content: [
              {
                type: 'text' as const,
                text: `Error: ${error instanceof Error ? error.message : String(error)}`,
              },
            ],
            isError: true,
          };
        }
      },
    ),
  ];
}
