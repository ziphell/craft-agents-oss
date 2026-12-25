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
import type { UnderstandMode, UnderstandSampling } from './understand-media.ts';
import type { LlmQueryFn } from './llm-tool.ts';

/**
 * The SDK's schema is built here, with this package's zod: the registry's copy is zod v3 (it also
 * feeds the JSON Schema), and the SDK takes zod v4. The two describe the same fields.
 */
const UnderstandToolShape = {
  path: z.union([z.string(), z.array(z.string()).max(20)]).optional().describe('What to read: one recording, a timeline (folder with index.tlml.html, that file, or a timeline_tool list id), one image, or up to 20 images. Relative paths count from the conversation folder; a recording, audio file or timeline is one per call. Omit on a follow-up that names a thread.'),
  prompt: z.string().describe('The question to answer. Name the moment or detail you care about; to ask about one stretch, pass from/to instead of describing it in prose (e.g. a narrow window around a candidate from recording_tool analyze, with fps 8–10, for a closer look).'),
  thread: z.string().min(1).optional().describe('Handle of an earlier answer (the "— thread …" footer) to ask a follow-up about the same recording or images from that turn onward. Pass it when the new question needs the earlier context — the prior answer, or the media already read in that thread; pass an earlier handle to branch from that answer, leaving other branches unchanged. A thread replays the whole earlier conversation and can hit the request-size limit, so omit `thread` when the question needs none of it (repeat path instead). Omit path and the media options on a follow-up.'),
  mode: z.enum(['auto', 'frames-audio', 'audio', 'frames', 'transcript', 'transcript-frames']).optional()
    .describe('Name the route; omit for auto — the highest-fidelity route the settings allow.'),
  sampling: z.enum(['auto', 'changes', 'timeline']).optional()
    .describe(
      'Fallback frame selection when the local change measurement finds no strong window. ' +
        'auto (default): uniform under a minute, movement-based above; ' +
        'changes: movement-only (not cut detection; may skip a slow drift); ' +
        'timeline: uniform. When change windows are measured, frames are placed there (start/peak/end) ' +
        'plus even or fps filling. First and last frames are always included.',
    ),
  fps: z.number().min(0.1).max(10).optional()
    .describe('Frame density 0.1–10: one frame every 1/fps seconds, also the local change measurement rate (default 2 = one sample every 0.5s). Without `frames`, the ceiling grows to fit (up to 24). Best with sampling=timeline.'),
  from: z.number().min(0).optional()
    .describe('Start of the inspection window, in seconds (decimals OK). Narrowing to a stretch is the cheapest way to get a detailed look; frame times stay on the recording clock. Both boundary moments are included (closed window), unlike a clip range.'),
  to: z.number().min(0).optional()
    .describe('End of the inspection window, in seconds (decimals OK). Omit for the end. The closing moment is included — an inspection window is [from, to], not a half-open export range.'),
  frames: z.union([z.number().int().min(0).max(24), z.literal('off')]).optional()
    .describe('Frame ceiling: default grows with length (one per 3s, 6–24 frames); explicit 1–24 for dense action or cuts; "off" ignores the picture. More frames cost more tokens.'),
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
  /** Whether this session's masking switch is on — raw media is kept local when it is. */
  getAudioFiltering?: () => boolean;
  /** The conversation's `call_llm` callback: the model used in the default connected mode. */
  getQueryFn?: () => LlmQueryFn | undefined;
  /** The connection's vision model, for frames in connected mode. */
  getImageModel?: () => string | undefined;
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
          // A decoder is needed: the route may read frames or take the sound out first.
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
            prompt: `understand ${Array.isArray(args.path) ? args.path.join(', ') : (args.path ?? '')}: ${args.prompt ?? ''}`,
            toolName: 'understand_tool',
            ...(toolUseId ? { parentToolUseId: toolUseId } : {}),
          });
          try {
            const result = await executeUnderstandTool({
              ...(args.path !== undefined ? { path: args.path } : {}),
              ...(args.thread ? { thread: args.thread } : {}),
              prompt: args.prompt,
              ...(args.frames !== undefined ? { frames: args.frames } : {}),
              ...(args.audio !== undefined ? { audio: args.audio } : {}),
              ...(args.mode ? { mode: args.mode as UnderstandMode } : {}),
              ...(args.sampling ? { sampling: args.sampling as UnderstandSampling } : {}),
              ...(args.fps !== undefined ? { fps: args.fps } : {}),
              ...(args.from !== undefined ? { from: args.from } : {}),
              ...(args.to !== undefined ? { to: args.to } : {}),
              fns: decoder as Pick<BrowserPaneFns, 'sampleVideo' | 'extractAudio'>,
              sessionId: options.sessionId ?? '',
              ...(options.workspaceRootPath ? { workspaceRootPath: options.workspaceRootPath } : {}),
              ...(session?.projectId ? { projectId: session.projectId } : {}),
              ...(session?.workingDirectory ? { sessionWorkingDirectory: session.workingDirectory } : {}),
              ...(masking ? { masking } : {}),
              ...(options.getAudioFiltering?.() === false ? { audioFiltering: false } : {}),
              ...(options.getQueryFn ? { getQueryFn: options.getQueryFn } : {}),
              ...(options.getImageModel ? { getImageModel: options.getImageModel } : {}),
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
