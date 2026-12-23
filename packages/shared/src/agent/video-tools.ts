/**
 * `video_tool` — single-file media transforms (trim / split / compress / crop / mute / extract-audio).
 *
 * Beside `recording_tool` (read/analyse). Lossless commands run in Node via MediaBunny; picture
 * transforms reuse the timeline export host (WebCodecs). No ffmpeg.
 */

import { tool } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import { TOOL_DESCRIPTIONS } from '@craft-agent/session-tools-core';
import type { BrowserPaneFns } from './browser-pane.ts';
import type { RecordingFns } from '../recording/cli-fns.ts';
import { executeVideoToolCommand } from './video-commands.ts';

type ContentBlock = { type: 'text'; text: string };

function errorResponse(message: string): { content: ContentBlock[]; isError: true } {
  return {
    content: [{ type: 'text', text: `Error: ${message}` }],
    isError: true,
  };
}

export interface VideoToolOptions {
  workspaceRootPath?: string;
  sessionId?: string;
  /** Live read: a conversation moved into a project resolves its files there next call. */
  getSessionInfo?: () => { projectId?: string; workingDirectory?: string } | null;
  getBrowserPaneFns?: () => BrowserPaneFns | undefined;
  getRecordingFns?: () => RecordingFns | undefined;
  /** What this machine can do, as the brief the model reads. */
  description?: string;
}

/** `video_tool` — one command per call. */
export function createVideoTools(options: VideoToolOptions) {
  return [
    tool(
      'video_tool',
      options.description ?? (TOOL_DESCRIPTIONS as Record<string, string>).video_tool ?? 'Change one media file.',
      {
        command: z.union([z.string(), z.array(z.string())]).describe(
          'Video command as a string (e.g., "trim demo.mp4 --from 2s --to 6s --out cut.mp4") or array. One command per call — batches are not supported here.',
        ),
      },
      async (args) => {
        try {
          const decoder = options.getBrowserPaneFns?.() ?? options.getRecordingFns?.();
          const session = options.getSessionInfo?.();
          // Commands that never decode (trim/split/compress/crop/mute/--copy) work on any host;
          // the command body names the missing decoder when extract-audio needs one.
          const result = await executeVideoToolCommand({
            command: args.command,
            fns: (decoder ?? {}) as BrowserPaneFns,
            sessionId: options.sessionId ?? '',
            ...(options.workspaceRootPath ? { workspaceRootPath: options.workspaceRootPath } : {}),
            ...(session?.projectId ? { projectId: session.projectId } : {}),
            ...(session?.workingDirectory ? { sessionWorkingDirectory: session.workingDirectory } : {}),
          });
          return { content: [{ type: 'text' as const, text: result.output }] };
        } catch (error) {
          return errorResponse(error instanceof Error ? error.message : String(error));
        }
      },
    ),
  ];
}
