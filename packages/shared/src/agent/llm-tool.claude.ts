/**
 * LLM Tool (call_llm) — Claude SDK adapter
 *
 * The `tool()` wrapper, its schema definitions and the tool handler factory
 * live here because they are the only part of `llm-tool.ts` that depends on
 * `@anthropic-ai/claude-agent-sdk`. Pi only imports `buildCallLlmRequest` from
 * `llm-tool.ts`, so keeping the SDK edge in this file keeps the SDK out of the
 * Pi bundle.
 *
 * This file may import from `llm-tool.ts`, never the other way around: a reverse
 * import would put this file (and the SDK) back on Pi's import graph.
 */

import { tool } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import { getDefaultSummarizationModel } from '../config/models.ts';
import {
  OUTPUT_FORMATS,
  prepareCallLlmAttachment,
  renderCallLlmText,
  type LlmQueryFn,
  type LLMQueryImage,
  type MaskImageFn,
} from './llm-tool.ts';

// Tool result type - matches what the SDK expects
type ToolResult = {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
};

// Limits - chosen to balance capability with reasonable resource usage
const MAX_ATTACHMENTS = 20;
const MAX_TOTAL_CONTENT_BYTES = 2_000_000; // 2MB total across all attachments
const MAX_TOTAL_IMAGE_BYTES = 20_000_000; // 20MB total across all image attachments

// ============================================================================
// HELPER: ERROR RESPONSE
// Creates a standardized error response with isError flag
// ============================================================================

function errorResponse(message: string): ToolResult {
  return {
    content: [{ type: 'text', text: `Error: ${message}` }],
    isError: true,
  };
}

// ============================================================================
// SCHEMA DEFINITIONS
// ============================================================================

const AttachmentSchema = z.union([
  z.string().describe('Simple file path'),
  z.object({
    path: z.string().describe('File path'),
    startLine: z.number().int().min(1).optional().describe('First line to include (1-indexed)'),
    endLine: z.number().int().min(1).optional().describe('Last line to include (1-indexed)'),
  }).describe('File path with optional line range for large files'),
]);

const OutputSchemaParam = z.object({
  type: z.literal('object'),
  properties: z.record(z.string(), z.unknown()),
  required: z.array(z.string()).optional(),
}).describe('JSON Schema for structured output');

// ============================================================================
// MAIN TOOL FACTORY
// ============================================================================

export interface LLMToolOptions {
  sessionId: string;
  /** Session directory for resolving relative attachment paths */
  sessionPath?: string;
  /**
   * Lazy resolver for the agent-native query callback.
   * Called at execution time to get the current callback from the session registry.
   * Each backend implements queryLlm() with native structured output support.
   */
  getQueryFn: () => LlmQueryFn | undefined;
  /**
   * Lazy resolver for the connection's vision model (see `resolveImageModel` in
   * `@craft-agent/shared/config`). Consulted only when the call carries image
   * attachments.
   *
   * `undefined` means no image-capable model can be resolved — images are then
   * refused with the same message as before (the connection has nothing that
   * can read them). Resolved at execution time like `getQueryFn`, because the
   * session may switch connection or model between calls.
   */
  getImageModel?: () => string | undefined;
  /**
   * Resolve the session's image masker at execution time. Absent means the switch is off,
   * and pictures are sent exactly as read.
   */
  getMaskImageFn?: () => MaskImageFn | undefined;
  /**
   * Mask text this tool read **from disk** — attachment contents, never the model's own words.
   *
   * The prompt and the arguments are already placeholders; masking them again changes nothing.
   * A file is different: its contents are plaintext, they have never been through a masking layer,
   * and they leave for a second model (often at another vendor).
   */
  maskText?: (text: string) => Promise<string>;
  /**
   * Roots an absolute attachment path is allowed to come from (the workspace, normally).
   * With this set, an absolute path outside the session directory and these roots is refused.
   */
  allowedAttachmentRoots?: readonly string[];
  /**
   * Fingerprint of the masking settings in force, when the caller can name them. With it,
   * prepared attachment parts (read, normalised, masked) are cached under the session folder;
   * without it the cache stays off.
   */
  getMaskingFingerprint?: () => string;
}

export function createLLMTool(options: LLMToolOptions) {
  // sessionId captured in closure for potential future use (logging, rate limiting per session)
  const { sessionId: _sessionId } = options;

  return tool(
    'call_llm',
    `Invoke a secondary LLM for focused subtasks. Use for:
- Cost optimization: the session's fast model answers, not the main one
- Structured output: JSON schema compliance via native backend support
- Parallel processing: call multiple times in one message - all run simultaneously
- Context isolation: process content without polluting main context

Put text/content directly in the 'prompt' parameter. Do NOT pass inline text via attachments.
Only use 'attachments' for existing file paths on disk - the tool loads file content automatically.
Images are supported: give an image's file path and a model that can see reads it (the connection's vision model, or this model when it can see). Use this when the image cannot be sent to you directly. A recording (audio/video) is \`understand_tool\`'s job.
Each result ends with a thread handle; pass it as 'thread' when a follow-up needs that thread's earlier turns or attachments (systemPrompt stays fixed per thread; pass an earlier handle to branch from that answer) — a thread replays the whole earlier conversation, costing more tokens and risking the request-size limit. For a question that needs none of the earlier context, even about the same files, make a fresh call without 'thread' and pass the attachments again.
For large files (>2000 lines), use {path, startLine, endLine} to select a portion.`,
    {
      prompt: z.string().min(1, 'Prompt cannot be empty')
        .describe('Instructions for the LLM'),

      attachments: z.array(AttachmentSchema).max(MAX_ATTACHMENTS).optional()
        .describe(`File paths on disk (max ${MAX_ATTACHMENTS}). NOT for inline text — put text in prompt instead. Use {path, startLine, endLine} for large files.`),

      systemPrompt: z.string().optional()
        .describe('Optional system prompt'),

      maxTokens: z.number().int().min(1).max(64000).optional()
        .describe('Max output tokens (1-64000). Defaults to 4096'),

      temperature: z.number().min(0).max(1).optional()
        .describe('Sampling temperature 0-1'),

      outputFormat: z.enum(['summary', 'classification', 'extraction', 'analysis', 'comparison', 'validation']).optional()
        .describe('Predefined output format'),

      outputSchema: OutputSchemaParam.optional()
        .describe('Custom JSON Schema for structured output'),

      thread: z.string().min(1).optional()
        .describe('Handle of an earlier answer (the "— thread …" footer) to continue from. Pass it when the new prompt needs that thread\'s earlier context — its prompts, answers or attachments; pass an earlier handle to branch from that answer instead of the latest, leaving other branches unchanged. A thread replays the whole earlier conversation, costing more tokens and risking the request-size limit, so omit `thread` when the question needs none of it (pass attachments again).'),
    },
    async (args) => {
      // ========================================
      // VALIDATION PHASE
      // ========================================

      if (!args.prompt?.trim()) {
        return errorResponse('Prompt is required and cannot be empty.');
      }

      if (args.outputFormat && args.outputSchema) {
        return errorResponse(
          'Cannot use both outputFormat and outputSchema.\n\n' +
          'Options:\n' +
          '1. Use outputFormat for predefined schemas (summary, classification, etc.)\n' +
          '2. Use outputSchema for custom JSON Schema'
        );
      }

      // ========================================
      // RESOLVE QUERY FUNCTION
      // ========================================

      const queryFn = options.getQueryFn();

      if (!queryFn) {
        return errorResponse(
          'No authentication configured for call_llm.\n\n' +
          'Sign in with your AI provider to use this tool.'
        );
      }

      // ========================================
      // PROCESS ATTACHMENTS
      // ========================================

      const textParts: string[] = [];
      const images: LLMQueryImage[] = [];
      let totalContentBytes = 0;
      let totalImageBytes = 0;

      // Images are accepted only when the connection's vision model is resolvable.
      // No such model -> keep the historical refusal, so an unconfigured setup behaves
      // exactly as before (nothing on this connection can see the picture).
      const imageModel = options.getImageModel?.();
      const maskImage = options.getMaskImageFn?.();

      if (args.attachments?.length) {
        for (let i = 0; i < args.attachments.length; i++) {
          const attachment = args.attachments[i]!;
          const result = await prepareCallLlmAttachment(attachment, i, {
            sessionPath: options.sessionPath,
            getImageModel: options.getImageModel,
            maskText: options.maskText,
            maskImage,
            allowedAttachmentRoots: options.allowedAttachmentRoots,
            getMaskingFingerprint: options.getMaskingFingerprint,
            maskFilename: false,
          });

          if (result.type === 'error') {
            return errorResponse(result.message);
          }

          if (result.type === 'image-not-supported') {
            return errorResponse(
              `Attachment ${i + 1}: Image attachments are not supported. Use text files only.`
            );
          }

          if (result.type === 'image') {
            totalImageBytes += Buffer.byteLength(result.data, 'base64');
            if (totalImageBytes > MAX_TOTAL_IMAGE_BYTES) {
              return errorResponse(
                `Total image size exceeds ${MAX_TOTAL_IMAGE_BYTES / 1_000_000}MB limit.\n\n` +
                'Options:\n' +
                '1. Send fewer images\n' +
                '2. Compress them first\n' +
                '3. Split into multiple call_llm calls'
              );
            }
            images.push({ data: result.data, mimeType: result.mimeType });
            continue;
          }

          if (result.type === 'text') {
            totalContentBytes += result.bytes;

            if (totalContentBytes > MAX_TOTAL_CONTENT_BYTES) {
              return errorResponse(
                `Total attachment size exceeds ${MAX_TOTAL_CONTENT_BYTES / 1_000_000}MB limit.\n\n` +
                'Options:\n' +
                '1. Use line ranges to reduce content: {path: "...", startLine: X, endLine: Y}\n' +
                '2. Split into multiple call_llm calls\n' +
                '3. Remove some attachments'
              );
            }

            // Read from disk: values the model has never seen, so they go through masking.
            textParts.push(`<file path="${result.filename}">\n${result.content}\n</file>`);
          }
        }
      }

      textParts.push(args.prompt);

      // ========================================
      // EXECUTE QUERY
      // ========================================

      // A follow-up without new pictures keeps the thread's model — switching it would only throw
      // away the prefix the provider cached. Pictures still route to the vision model.
      const thread = args.thread?.trim() || undefined;
      const model = images.length > 0
        ? imageModel!
        : thread
          ? undefined
          : getDefaultSummarizationModel();
      const schema = args.outputSchema || (args.outputFormat ? OUTPUT_FORMATS[args.outputFormat] : null);

      try {
        const result = await queryFn({
          prompt: textParts.join('\n\n'),
          systemPrompt: args.systemPrompt || undefined,
          ...(model ? { model } : {}),
          maxTokens: args.maxTokens,
          temperature: args.temperature,
          outputSchema: schema ? (schema as Record<string, unknown>) : undefined,
          ...(images.length > 0 ? { images } : {}),
          ...(thread ? { threadId: thread } : {}),
        });

        return { content: [{ type: 'text' as const, text: renderCallLlmText(result) }] };
      } catch (error) {
        if (error instanceof Error) {
          return errorResponse(`call_llm failed: ${error.message}`);
        }
        throw error;
      }
    },
    { annotations: { readOnlyHint: true } }
  );
}
