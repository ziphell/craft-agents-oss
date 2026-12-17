/**
 * `audio_tool` — Seed-Audio 1.5 on 火山方舟: one prompt into one audio clip.
 *
 * Its own door beside `tts_tool`: the model takes a prompt (dialogue + performance + music/sfx),
 * not a script and a voice catalogue, and answers with downloadable audio and optional subtitles.
 * The door is offered only after `audio.json` exists (`audioReady` + the tool surface), so a
 * workspace that never set it up pays neither for the brief nor for a tool that could only refuse.
 */

import { tool } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import { TOOL_DESCRIPTIONS } from '@craft-agent/session-tools-core';
import { executeAudioToolCommand } from './audio-commands.ts';
import { toolUseIdFromSdkExtra, type TraceDrillDownEvent, type TraceEgressEvent } from './trace-hook.ts';
import type { AudioConfig } from '../media/audio-config.ts';

type ContentBlock = { type: 'text'; text: string };

export interface AudioToolOptions {
  workspaceRootPath?: string;
  sessionId?: string;
  getSessionInfo?: () => { projectId?: string; workingDirectory?: string } | null;
  /** Injected by tests, so a run does not depend on the machine's settings or network. */
  config?: AudioConfig;
  apiKey?: string | null;
  fetchImpl?: typeof fetch;
  /** Whether this session's masking switch is on — a cloud audio call is another egress. */
  getMaskingEnabled?: () => boolean;
  /** Mask text before it leaves; a throw is the refusal (fail closed). */
  maskText?: (text: string) => Promise<string>;
  /** Report the cloud hand-off at the moment it happens. */
  onEgress?: (event: TraceEgressEvent) => void;
  /** Report the generation call as a trace drill-down. */
  onDrillDown?: (event: TraceDrillDownEvent) => void;
  /** What this machine / account pair can do, as the brief the model reads. */
  description?: string;
}

export function createAudioTools(options: AudioToolOptions) {
  return [
    tool(
      'audio_tool',
      options.description ??
        (TOOL_DESCRIPTIONS as Record<string, string>).audio_tool ??
        'Generate an audio clip from a prompt.',
      {
        command: z.union([z.string(), z.array(z.string())]).describe(
          'Audio command as a string (e.g., "generate --prompt \\"旁白说道：你好\\" --out assets/clip.mp3") or array. One command per call.',
        ),
      },
      async (args, extra) => {
        try {
          const toolUseId = toolUseIdFromSdkExtra(extra);
          const maskingEnabled = options.getMaskingEnabled?.() === true;
          const result = await executeAudioToolCommand({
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
