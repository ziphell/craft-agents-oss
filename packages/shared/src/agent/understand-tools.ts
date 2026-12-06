/**
 * `understand_tool` — asking a model about a recording, as a door of its own.
 *
 * The decoder and the model are two different surfaces, so the tool that decodes (`recording_tool`)
 * and the tool that asks (`understand_tool`) are two doors. This file is the Claude-side factory;
 * Pi dispatches the same command through `executeUnderstandTool`.
 */

import { tool } from '@anthropic-ai/claude-agent-sdk';
import { TOOL_DESCRIPTIONS } from '@craft-agent/session-tools-core';
import { z } from 'zod';
import { executeUnderstandTool } from './understand-tool.ts';
import { toolUseIdFromSdkExtra } from './trace-hook.ts';
import type { BrowserPaneFns } from './browser-pane.ts';
import type { RecordingFns } from '../recording/cli-fns.ts';
import type { UnderstandMode } from './understand-media.ts';

/**
 * The SDK's schema is built here, with this package's zod: the registry's copy is zod v3 (it also
 * feeds the JSON Schema), and the SDK takes zod v4. The two describe the same five fields.
 */
const UnderstandToolShape = {
  path: z.string().describe('The recording to read: a video or a screen capture. A relative path counts from the conversation folder.'),
  prompt: z.string().describe('The question to answer about the recording.'),
  mode: z.enum(['auto', 'video', 'frames-audio', 'audio', 'frames', 'transcript', 'transcript-frames']).optional()
    .describe('Name the route; omit for auto — the highest-fidelity route the settings allow.'),
  frames: z.union([z.number().int().min(0).max(12), z.literal('off')]).optional()
    .describe('How many frames to read (default 4, max 12), or "off" to ignore the picture.'),
  audio: z.boolean().optional().describe('false ignores the soundtrack.'),
};

// Tool result type - matches MCP CallToolResult content blocks
type ToolResult = {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
};

function errorResponse(message: string): ToolResult {
  return {
    content: [{ type: 'text', text: `Error: ${message}` }],
    isError: true,
  };
}

export interface UnderstandToolOptions {
  workspaceRootPath?: string;
  sessionId?: string;
  /** Live read: a conversation moved into a project resolves its files there next call. */
  getSessionInfo?: () => { projectId?: string; workingDirectory?: string } | null;
  /** The pane's runtime: decoding is Chromium's, in a hidden window of its own. */
  getBrowserPaneFns?: () => BrowserPaneFns | undefined;
  /** A decoder that is not a pane — a hub's render host. */
  getRecordingFns?: () => RecordingFns | undefined;
  /**
   * Egress masking for the frames this door sends and for a transcript routed to cloud ASR.
   * Absent means the session's masking switch is off.
   */
  getMasking?: () => {
    maskImage?: (data: string, mimeType: string) => Promise<{ data: string; mimeType: string }>;
    maskText?: (text: string) => Promise<string>;
  } | undefined;
  /** Injected by a test so the model call does not reach the network. */
  fetchImpl?: typeof fetch;
  /** Report the model hand-off at the moment it happens. */
  onEgress?: (event: import('./trace-hook.ts').TraceEgressEvent) => void;
  /** Report the inner model call, so it becomes a drill-down in the trace. */
  onDrillDown?: (event: import('./trace-hook.ts').TraceDrillDownEvent) => void;
  /** Open the span that wraps the whole operation, so its inner calls nest under it. */
  onDrillDownStart?: (event: import('./trace-hook.ts').TraceDrillDownStart) => Promise<string | undefined>;
  /** Close the wrapper span. */
  onDrillDownEnd?: (event: import('./trace-hook.ts').TraceDrillDownEnd) => void;
}

/** `understand_tool` — one question about a recording, answered by the person's models. */
export function createUnderstandTools(options: UnderstandToolOptions) {
  return [
    tool(
      'understand_tool',
      TOOL_DESCRIPTIONS.understand_tool,
      UnderstandToolShape,
      async (args, extra) => {
        try {
          // A decoder is still needed: the route may read frames or take the sound out first.
          const decoder = options.getBrowserPaneFns?.() ?? options.getRecordingFns?.();
          if (!decoder) {
            return errorResponse(
              'Asking about a recording needs a decoder: frames are decoded by Chromium — ' +
                'the desktop app’s hidden window, or a hub’s render host. This host has neither.',
            );
          }
          const session = options.getSessionInfo?.();
          const masking = options.getMasking?.();
          // One span for the whole operation: the route may make more than one model call
          // (speech recognition, then the answer), and both belong under this tool, not flat
          // under the turn. The tool entry is written when the call ends, so the span names the
          // call by its `tool_use` id and the panel resolves it to the tool entry.
          const startedAt = Date.now();
          const toolUseId = toolUseIdFromSdkExtra(extra);
          const spanId = await options.onDrillDownStart?.({
            origin: 'understand',
            prompt: `understand ${args.path}: ${args.prompt}`,
            toolName: 'understand_tool',
            ...(toolUseId ? { parentToolUseId: toolUseId } : {}),
          });
          try {
            const result = await executeUnderstandTool({
              path: args.path,
              prompt: args.prompt,
              ...(args.frames !== undefined ? { frames: args.frames } : {}),
              ...(args.audio !== undefined ? { audio: args.audio } : {}),
              ...(args.mode ? { mode: args.mode as UnderstandMode } : {}),
              fns: decoder as Pick<BrowserPaneFns, 'sampleVideo' | 'extractAudio'>,
              sessionId: options.sessionId ?? '',
              ...(options.workspaceRootPath ? { workspaceRootPath: options.workspaceRootPath } : {}),
              ...(session?.projectId ? { projectId: session.projectId } : {}),
              ...(session?.workingDirectory ? { sessionWorkingDirectory: session.workingDirectory } : {}),
              ...(masking ? { masking } : {}),
              ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
              ...(options.onEgress ? { onEgress: options.onEgress } : {}),
              ...(options.onDrillDown ? { onDrillDown: options.onDrillDown } : {}),
              ...(spanId ? { traceParentId: spanId } : {}),
            });
            if (spanId) {
              options.onDrillDownEnd?.({
                requestId: spanId,
                responseText: result.output,
                ms: Date.now() - startedAt,
              });
            }
            return { content: [{ type: 'text' as const, text: result.output }], isError: false };
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            if (spanId) {
              options.onDrillDownEnd?.({ requestId: spanId, error: message, ms: Date.now() - startedAt });
            }
            return errorResponse(message);
          }
        } catch (error) {
          return errorResponse(error instanceof Error ? error.message : String(error));
        }
      },
    ),
  ];
}
