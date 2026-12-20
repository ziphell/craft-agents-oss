/**
 * LLM Tool (call_llm)
 *
 * Session-scoped tool that enables the main agent to invoke secondary LLM calls
 * for specialized subtasks like summarization, classification, extraction, and analysis.
 *
 * Key features:
 * - Attachment-based file loading (agent passes paths, tool loads content)
 * - Line range support for large files
 * - Predefined output formats + custom JSON Schema (native structured output)
 * - Parallel execution support (multiple calls run simultaneously)
 * - Comprehensive validation with actionable error messages
 *
 * All calls are delegated to the agent backend's queryLlm() implementation.
 */

import { readFile, mkdtemp, mkdir, rename, rm, writeFile } from 'fs/promises';
import { existsSync, realpathSync, statSync } from 'fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { runCliTool } from '../utils/cli-tool.ts';
import { llmThreadFooter } from './llm-thread.ts';

// ============================================================================
// QUERY INTERFACES (used by agent backends to implement queryFn)
// ============================================================================

/**
 * One image in a request, with where it sits in a recording when it came from one.
 *
 * The prompt text names the offsets too (an ordered list, one per image) so every backend can
 * pair an image with a moment by position alone; `timestampMs` is the same fact on the data
 * side, for a backend that can interleave it (Claude can) instead of re-reading the text.
 */
export interface LLMQueryImage {
  /** Base64, without a `data:` prefix. */
  data: string;
  /** e.g. `image/jpeg`. */
  mimeType: string;
  /** Position in the recording, ms from its start. */
  timestampMs?: number;
}

/**
 * Request passed to the agent-native queryFn callback.
 * The prompt includes serialized file content (attachments are pre-processed by the tool).
 */
export interface LLMQueryRequest {
  /** Full prompt including serialized file content */
  prompt: string;
  /**
   * Images to send with the prompt, in order.
   *
   * A recording becomes a sequence of frames the model can look at; this is that sequence. An
   * empty array is the same as omitting it.
   */
  images?: LLMQueryImage[];
  /** Optional system prompt */
  systemPrompt?: string;
  /** Model to use; omitted means the backend's fast-model default */
  model?: string;
  /** Max output tokens */
  maxTokens?: number;
  /** Sampling temperature 0-1 */
  temperature?: number;
  /** Structured output JSON schema — backends handle natively when possible */
  outputSchema?: Record<string, unknown>;
  /**
   * Continue an existing thread: the handle an earlier result carried. The model answers with
   * that thread's earlier prompts, answers and attachments in view; attachments given now are
   * added to the new turn. Omitted means a fresh, independent call.
   */
  threadId?: string;
  /**
   * How this call appears in the trace. `call_llm` unless a door that resolves its own model
   * (`understand_tool`) asks to be filed as itself, or an internal one-shot utility call (`mini`)
   * that must not leave a thread behind.
   */
  traceOrigin?: 'call_llm' | 'understand' | 'mini';
  /** The span this call belongs under, when the caller already opened one. */
  traceParentId?: string;
}

/**
 * Result from an agent-native queryFn callback.
 */
export interface LLMQueryResult {
  text: string;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  /** Non-fatal warning attached to a partially-successful result (e.g. SDK stopped at max_turns). */
  warning?: string;
  /**
   * Handle of the thread this call belongs to — pass it as `thread` to a later `call_llm` to
   * continue. Absent when this backend (or stub) could not keep the conversation.
   */
  threadId?: string;
}

/**
 * The agent-native query callback, as the registry holds it.
 *
 * Named once because both call_llm doors share it: the Claude tool handler and the Pi
 * pre-execution pipeline.
 */
export type LlmQueryFn = (request: LLMQueryRequest) => Promise<LLMQueryResult>;

/**
 * Unified timeout for secondary LLM calls (call_llm and mini-completion flows).
 * Keep this consistent across backends to avoid model-specific timeout behavior.
 */
export const LLM_QUERY_TIMEOUT_MS = 120000;

// ============================================================================
// UTILITY: TIMEOUT HELPER
// Races a promise against a timeout, cleaning up the timer on completion
// ============================================================================

export function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeoutPromise = new Promise<T>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer!));
}

// ============================================================================
// CONSTANTS
// ============================================================================

const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'heif', 'avif'];
/** Formats whose stored pixels may not be the ones a viewer shows, so they go through `normalize`. */
const NEEDS_NORMALIZING = new Set(['jpg', 'jpeg', 'webp', 'heic', 'heif', 'avif']);
/** Containers no vision API accepts: if they cannot be converted, there is nothing to send. */
const MUST_TRANSCODE = new Set(['heic', 'heif', 'avif']);

// Limits - chosen to balance capability with reasonable resource usage
const MAX_FILE_LINES = 2000;
const MAX_FILE_BYTES = 500_000; // 500KB per text file

// ============================================================================
// PREDEFINED OUTPUT FORMATS
// These provide structured output schemas for common use cases
// ============================================================================

export const OUTPUT_FORMATS = {
  summary: {
    type: 'object' as const,
    properties: {
      summary: { type: 'string', description: 'Concise summary' },
      key_points: { type: 'array', items: { type: 'string' }, description: 'Main points' },
      word_count: { type: 'number', description: 'Approximate word count of source' },
    },
    required: ['summary', 'key_points'],
  },
  classification: {
    type: 'object' as const,
    properties: {
      category: { type: 'string', description: 'Primary category' },
      confidence: { type: 'number', description: 'Confidence 0-1' },
      reasoning: { type: 'string', description: 'Why this classification' },
    },
    required: ['category', 'confidence', 'reasoning'],
  },
  extraction: {
    type: 'object' as const,
    properties: {
      items: { type: 'array', items: { type: 'object' }, description: 'Extracted items' },
      count: { type: 'number', description: 'Number of items found' },
    },
    required: ['items', 'count'],
  },
  analysis: {
    type: 'object' as const,
    properties: {
      findings: { type: 'array', items: { type: 'string' }, description: 'Key findings' },
      issues: { type: 'array', items: { type: 'string' }, description: 'Problems found' },
      recommendations: { type: 'array', items: { type: 'string' }, description: 'Suggested actions' },
    },
    required: ['findings'],
  },
  comparison: {
    type: 'object' as const,
    properties: {
      similarities: { type: 'array', items: { type: 'string' } },
      differences: { type: 'array', items: { type: 'string' } },
      verdict: { type: 'string', description: 'Overall comparison result' },
    },
    required: ['similarities', 'differences', 'verdict'],
  },
  validation: {
    type: 'object' as const,
    properties: {
      valid: { type: 'boolean', description: 'Whether input is valid' },
      errors: { type: 'array', items: { type: 'string' }, description: 'Validation errors' },
      warnings: { type: 'array', items: { type: 'string' }, description: 'Warnings' },
    },
    required: ['valid', 'errors', 'warnings'],
  },
};

// ============================================================================
// SHARED PRE-EXECUTION PIPELINE (used by Codex/Copilot PreToolUse intercepts)
// Validates input, processes attachments, resolves schema, builds LLMQueryRequest
// ============================================================================

export interface BuildCallLlmOptions {
  /** Backend name for error messages (e.g., "Claude", "Pi") */
  backendName: string;
  /** Session directory for resolving relative attachment paths */
  sessionPath?: string;
  /**
   * Lazy resolver for the connection's vision model. Same contract as
   * {@link LLMToolOptions.getImageModel}: consulted only when the call carries
   * images; `undefined` refuses images.
   */
  getImageModel?: () => string | undefined;
  /**
   * Mask text this tool read **from disk** — attachment contents, never the model's own words.
   *
   * The prompt and the arguments are already placeholders; masking them again changes nothing.
   * A file is different: its contents are plaintext, they have never been through a masking layer,
   * and they leave for a second model (often at another vendor).
   */
  maskText?: (text: string) => Promise<string>;
  /**
   * Mask one image before it is added to the request. The agent supplies this when the
   * session's masking switch is on; absent means send the picture as it is.
   */
  maskImage?: MaskImageFn;
  /**
   * Roots an absolute attachment path is allowed to come from (the workspace, normally).
   * With this set, an absolute path outside the session directory and these roots is
   * refused — the model can otherwise name any file on the machine.
   */
  allowedAttachmentRoots?: readonly string[];
  /**
   * Fingerprint of the masking settings in force, when the caller can name them. With it,
   * prepared attachment parts (read, normalised, masked) are cached under the session folder;
   * without it the cache stays off, so an ad-hoc masker can never reuse another call's output.
   */
  getMaskingFingerprint?: () => string;
}

/** One outbound image, already masked when the session asked for it. */
export type MaskImageFn = (data: string, mimeType: string) => Promise<{ data: string; mimeType: string }>;

/**
 * Shared pre-execution pipeline for call_llm PreToolUse intercepts.
 * Validates input, processes attachments, resolves schema, and builds an LLMQueryRequest
 * ready to be passed to the backend's queryLlm().
 *
 * Used by PiAgent's call_llm intercept path.
 */
export async function buildCallLlmRequest(
  input: Record<string, unknown>,
  options: BuildCallLlmOptions
): Promise<LLMQueryRequest> {
  const prompt = input.prompt as string;
  if (!prompt?.trim()) {
    throw new Error('Prompt is required and cannot be empty.');
  }

  // Process attachments
  const textParts: string[] = [];
  const images: LLMQueryImage[] = [];
  const attachments = input.attachments as Array<string | { path: string; startLine?: number; endLine?: number }> | undefined;

  // Images are accepted only when the connection's vision model is resolvable.
  // Otherwise the historical refusal stands (nothing on this connection can see).
  const imageModel = options.getImageModel?.();

  if (attachments?.length) {
    for (let i = 0; i < attachments.length; i++) {
      const result = await prepareCallLlmAttachment(attachments[i]!, i, {
        sessionPath: options.sessionPath,
        getImageModel: options.getImageModel,
        maskText: options.maskText,
        maskImage: options.maskImage,
        allowedAttachmentRoots: options.allowedAttachmentRoots,
        getMaskingFingerprint: options.getMaskingFingerprint,
        maskFilename: true,
      });
      if (result.type === 'error') {
        throw new Error(result.message);
      }
      if (result.type === 'image-not-supported') {
        throw new Error(
          `Attachment ${i + 1}: Image attachments are not supported in ${options.backendName} mode. Use text files only.`
        );
      }
      if (result.type === 'image') {
        images.push({ data: result.data, mimeType: result.mimeType });
        continue;
      }
      if (result.type === 'text') {
        // The filename is text too — it can carry a person's name. The full path is not sent.
        textParts.push(`<file path="${result.maskedFilename}">\n${result.content}\n</file>`);
      }
    }
  }

  textParts.push(prompt);

  // A picture routes to the vision model so it reaches something that can read
  // it; a text-only call leaves the model to the backend's fast-model default.
  const model = images.length > 0 ? imageModel : undefined;

  // The schema instruction rides at the end of the user message, not in the system prompt: the
  // system prompt must stay identical from call to call (and across turns of a thread) so a
  // provider's prefix cache can match it, while the schema is an explicit per-call choice.
  const systemPrompt = (input.systemPrompt as string) || '';
  const outputFormat = input.outputFormat as string | undefined;
  const outputSchema = input.outputSchema as Record<string, unknown> | undefined;

  let schema: Record<string, unknown> | null = null;
  if (outputSchema) {
    schema = outputSchema;
  } else if (outputFormat && OUTPUT_FORMATS[outputFormat as keyof typeof OUTPUT_FORMATS]) {
    schema = OUTPUT_FORMATS[outputFormat as keyof typeof OUTPUT_FORMATS];
  }

  if (schema) {
    const schemaJson = JSON.stringify(schema, null, 2);
    textParts.push(
      `You MUST respond with valid JSON matching this schema:\n${schemaJson}\n\nRespond with ONLY the JSON object, no other text or markdown formatting.`
    );
  }

  const rawThread = input.thread;
  if (rawThread !== undefined && (typeof rawThread !== 'string' || !rawThread.trim())) {
    throw new Error('thread must be a non-empty handle from an earlier call_llm result.');
  }
  const threadId = typeof rawThread === 'string' ? rawThread.trim() : undefined;

  return {
    prompt: textParts.join('\n\n'),
    systemPrompt: systemPrompt || undefined,
    model,
    maxTokens: input.maxTokens as number | undefined,
    temperature: input.temperature as number | undefined,
    outputSchema: schema ?? undefined,
    ...(images.length > 0 ? { images } : {}),
    ...(threadId ? { threadId } : {}),
  };
}

/**
 * The text a `call_llm` result shows the agent: the answer, and — when the backend can continue
 * it — the thread handle a follow-up passes back as `thread`.
 */
export function renderCallLlmText(result: LLMQueryResult): string {
  const footer = result.threadId ? `\n\n${llmThreadFooter(result.threadId)}` : '';
  if (!result.text && !result.warning) return `(Model returned empty response)${footer}`;
  const body = result.warning
    ? `[Partial result — ${result.warning}]\n\n${result.text || '(no text produced before stop)'}`
    : result.text;
  return `${body}${footer}`;
}

// ============================================================================
// HELPER: SUMMARIZE FILE SECTION
// Analyzes a section of a file to provide hints about its content
// Used in error messages when files are too large
// ============================================================================

function summarizeSection(lines: string[], start: number, end: number): string {
  const section = lines.slice(start, Math.min(end, lines.length));
  if (section.length === 0) return '(empty)';

  // Pattern matching to identify content types in this section
  const patterns = {
    imports: /^(import|from|require|use)\b/,
    exports: /^export\b/,
    functions: /^(async\s+)?(function|const\s+\w+\s*=.*=>|def\s+|fn\s+)/,
    classes: /^(class|struct|interface|type)\s+/,
    tests: /^(describe|it|test|def test_)\b/,
    comments: /^(\/\/|\/\*|#|"""|''')/,
    config: /^[\s]*["']?\w+["']?\s*[:=]/,
  };

  const found: string[] = [];
  for (const [name, pattern] of Object.entries(patterns)) {
    if (section.some(l => pattern.test(l.trim()))) {
      found.push(name);
    }
  }

  return found.length ? found.join(', ') : 'code/text';
}

// ============================================================================
// HELPER: ESCAPE XML SPECIAL CHARACTERS
// Prevents issues when filenames are embedded in XML-like tags
// ============================================================================

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// ============================================================================
// HELPER: CHECK IF CONTENT APPEARS TO BE BINARY
// Binary files often contain null bytes - check first chunk
// ============================================================================

function isBinaryContent(content: string): boolean {
  // Check first 8KB for null bytes (common indicator of binary data)
  const checkLength = Math.min(content.length, 8192);
  for (let i = 0; i < checkLength; i++) {
    if (content.charCodeAt(i) === 0) {
      return true;
    }
  }
  return false;
}

// ============================================================================
// HELPER: VALIDATE AND PROCESS ATTACHMENT
// Handles file/image loading with validation and error reporting
// ============================================================================

export interface AttachmentInput {
  path: string;
  startLine?: number;
  endLine?: number;
}

type AttachmentResult =
  | { type: 'text'; content: string; filename: string; bytes: number }
  | { type: 'image'; base64: string; mediaType: string; bytes: number }
  | { type: 'error'; message: string };

/**
 * The bytes to hand a model: upright, and in a container the API accepts.
 *
 * A phone photo is often HEIC (which every vision API rejects) or a JPEG whose pixels are stored
 * sideways with `Orientation=6/8` (which no API promises to honour). `img-tool normalize` decodes
 * and bakes the direction in — the same command the app uses when a photo is attached — so the
 * model sees the picture a person sees instead of trusting each provider's decoder.
 *
 * Returns null when the tool cannot run or the picture is already right; the caller then keeps the
 * original bytes, which is exactly today's behaviour.
 */
async function normalizeImageForModel(
  filePath: string,
): Promise<{ base64: string; mimeType: string; bytes: number } | null> {
  const dir = await mkdtemp(path.join(tmpdir(), 'craft-image-'));
  const output = path.join(dir, 'normalized.jpg');
  try {
    const run = await runCliTool('img-tool', ['normalize', filePath, '-o', output], { timeoutMs: 120_000 });
    if (!run.ok) return null;
    const answer = JSON.parse(run.stdout) as { changed?: boolean };
    if (answer.changed !== true) return null;
    const buffer = await readFile(output);
    return { base64: buffer.toString('base64'), mimeType: 'image/jpeg', bytes: buffer.byteLength };
  } catch {
    return null;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Real path when it exists, otherwise the absolute path; Windows comparisons fold case. */
function canonicalPath(target: string): string {
  let resolved: string
  try {
    resolved = realpathSync(target)
  } catch {
    resolved = path.resolve(target)
  }
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

/** True when `child` is `root` itself or lives under it (symlinks resolved). */
function isWithinRoot(child: string, root: string): boolean {
  const rel = path.relative(canonicalPath(root), canonicalPath(child))
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel))
}

export async function processAttachment(
  input: string | AttachmentInput,
  index: number,
  basePath?: string,
  allowedRoots?: readonly string[],
): Promise<AttachmentResult> {
  // Normalize input to AttachmentInput format
  const attachment: AttachmentInput = typeof input === 'string'
    ? { path: input }
    : input;

  let { path: filePath, startLine, endLine } = attachment;

  // Resolve relative paths against basePath (session directory)
  if (basePath && filePath && !path.isAbsolute(filePath) && !filePath.startsWith('~')) {
    filePath = path.resolve(basePath, filePath);
  }
  // basename() understands both separators, so Windows paths yield the bare
  // filename instead of the whole path (which split('/') would have produced).
  const filename = path.basename(filePath) || filePath;
  const safeFilename = escapeXml(filename); // Escape for use in XML-like tags

  // --- Validate path exists and is a file ---
  if (!filePath || typeof filePath !== 'string') {
    return { type: 'error', message: `Attachment ${index + 1}: Invalid path (got ${typeof filePath})` };
  }

  if (!existsSync(filePath)) {
    return { type: 'error', message: `Attachment ${index + 1}: File not found: ${filePath}` };
  }

  // --- Get file stats with error handling for permission issues and broken symlinks ---
  let stats;
  try {
    stats = statSync(filePath);
  } catch (err) {
    if (err instanceof Error) {
      if (err.message.includes('EACCES') || err.message.includes('permission')) {
        return { type: 'error', message: `Attachment ${index + 1}: Permission denied reading "${safeFilename}". Check file permissions.` };
      }
      if (err.message.includes('ENOENT') || err.message.includes('ELOOP')) {
        return { type: 'error', message: `Attachment ${index + 1}: Broken symlink or file moved: ${filePath}` };
      }
      return { type: 'error', message: `Attachment ${index + 1}: Cannot access "${safeFilename}": ${err.message}` };
    }
    return { type: 'error', message: `Attachment ${index + 1}: Cannot access "${safeFilename}"` };
  }

  if (stats.isDirectory()) {
    return { type: 'error', message: `Attachment ${index + 1}: "${safeFilename}" is a directory, not a file. Use Glob to find files in directories.` };
  }

  // Absolute paths are model-chosen. Keep them inside the conversation and the workspace
  // (symlinks resolved) so `call_llm` cannot read arbitrary files on the machine.
  if (allowedRoots && path.isAbsolute(filePath)) {
    const roots = [basePath, ...allowedRoots].filter((root): root is string => Boolean(root));
    if (!roots.some((root) => isWithinRoot(filePath, root))) {
      return {
        type: 'error',
        message: `Attachment ${index + 1}: Path is outside this conversation and workspace: "${safeFilename}". Pass a path inside the workspace or the conversation folder.`,
      };
    }
  }

  const ext = filePath.split('.').pop()?.toLowerCase() || '';
  const isImage = IMAGE_EXTENSIONS.includes(ext);

  // --- Validate line range params ---
  if ((startLine !== undefined || endLine !== undefined) && isImage) {
    return { type: 'error', message: `Attachment ${index + 1}: Line ranges not supported for images. Remove startLine/endLine.` };
  }

  if (startLine !== undefined && (typeof startLine !== 'number' || startLine < 1 || !Number.isInteger(startLine))) {
    return { type: 'error', message: `Attachment ${index + 1}: startLine must be a positive integer (got ${startLine})` };
  }

  if (endLine !== undefined && (typeof endLine !== 'number' || endLine < 1 || !Number.isInteger(endLine))) {
    return { type: 'error', message: `Attachment ${index + 1}: endLine must be a positive integer (got ${endLine})` };
  }

  if (startLine !== undefined && endLine !== undefined && startLine > endLine) {
    return { type: 'error', message: `Attachment ${index + 1}: startLine (${startLine}) cannot be greater than endLine (${endLine})` };
  }

  // --- Validate line range size isn't too large ---
  if (startLine !== undefined && endLine !== undefined) {
    const rangeSize = endLine - startLine + 1;
    if (rangeSize > MAX_FILE_LINES) {
      return { type: 'error', message: `Attachment ${index + 1}: Line range too large (${rangeSize} lines, max ${MAX_FILE_LINES}). Reduce the range or split into multiple calls.` };
    }
  }

  // --- Process image ---
  if (isImage) {
    const maxImageBytes = 5_000_000; // 5MB
    if (stats.size > maxImageBytes) {
      const sizeMB = (stats.size / 1_000_000).toFixed(1);
      return { type: 'error', message: `Attachment ${index + 1}: Image too large (${sizeMB}MB, max ${maxImageBytes / 1_000_000}MB): ${safeFilename}` };
    }

    try {
      // HEIC (no vision API takes it) and the formats whose pixels may be stored sideways (EXIF
      // `Orientation`) are re-encoded upright first. A picture that is already right comes back
      // unchanged, and a tool that cannot run leaves the bytes alone — today's behaviour.
      const normalized = NEEDS_NORMALIZING.has(ext) ? await normalizeImageForModel(filePath) : null;
      if (normalized) {
        if (normalized.bytes > maxImageBytes) {
          const sizeMB = (normalized.bytes / 1_000_000).toFixed(1);
          return { type: 'error', message: `Attachment ${index + 1}: Image is still too large after conversion (${sizeMB}MB, max ${maxImageBytes / 1_000_000}MB): ${safeFilename}` };
        }
        return { type: 'image', base64: normalized.base64, mediaType: normalized.mimeType, bytes: normalized.bytes };
      }
      if (MUST_TRANSCODE.has(ext)) {
        return {
          type: 'error',
          message: `Attachment ${index + 1}: "${safeFilename}" is ${ext.toUpperCase()}, which images sent to a model cannot be. It could not be converted here — rebuild the bundled tools (\`bun run build:cli-tools\`) or save it as JPEG.`,
        };
      }

      const imageData = await readFile(filePath);
      const base64 = imageData.toString('base64');
      const mediaType = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
      return { type: 'image', base64, mediaType, bytes: stats.size };
    } catch (err) {
      return { type: 'error', message: `Attachment ${index + 1}: Failed to read image "${safeFilename}": ${err instanceof Error ? err.message : err}` };
    }
  }

  // --- Process text file ---

  // Pre-read size check: fail fast for huge files without loading them
  // Note: This is a byte count check, not line count - we still need to read to count lines
  if (stats.size > MAX_FILE_BYTES && startLine === undefined && endLine === undefined) {
    const sizeKB = Math.round(stats.size / 1024);
    return {
      type: 'error',
      message: `Attachment ${index + 1}: File too large (${sizeKB}KB, max ${MAX_FILE_BYTES / 1000}KB).

Use a line range to select a portion:
  { path: "${filePath}", startLine: 1, endLine: 500 }

Tip: Try reading a smaller section first to understand the file structure.`,
    };
  }

  try {
    const content = await readFile(filePath, 'utf-8');

    // Check for binary content (null bytes indicate binary)
    if (isBinaryContent(content)) {
      return { type: 'error', message: `Attachment ${index + 1}: "${safeFilename}" appears to be a binary file, not text. Only text files and images (png, jpg, gif, webp) are supported.` };
    }

    // Check for empty or whitespace-only files
    if (content.trim().length === 0) {
      return { type: 'error', message: `Attachment ${index + 1}: "${safeFilename}" is empty or contains only whitespace. Nothing to process.` };
    }

    const lines = content.split('\n');
    const totalLines = lines.length;

    // If line range specified, extract it
    if (startLine !== undefined || endLine !== undefined) {
      const start = (startLine || 1) - 1;
      const end = endLine || lines.length;

      if (start >= lines.length) {
        return { type: 'error', message: `Attachment ${index + 1}: startLine (${startLine}) exceeds file length (${totalLines} lines)` };
      }

      const slice = lines.slice(start, end);
      const rangeNote = `[Lines ${start + 1}-${Math.min(end, totalLines)} of ${totalLines}]`;
      const sliceContent = slice.join('\n');
      return { type: 'text', content: `${rangeNote}\n${sliceContent}`, filename: safeFilename, bytes: Buffer.byteLength(sliceContent, 'utf-8') };
    }

    // Check size limits for files without explicit range (line count check)
    if (lines.length > MAX_FILE_LINES) {
      const sizeInfo = `${totalLines} lines, ${Math.round(content.length / 1024)}KB`;

      // Build helpful section breakdown to guide line range selection
      const sections: string[] = [];
      const chunkSize = Math.ceil(totalLines / 4);
      for (let i = 0; i < 4 && i * chunkSize < totalLines; i++) {
        const start = i * chunkSize;
        const end = Math.min((i + 1) * chunkSize, totalLines);
        const summary = summarizeSection(lines, start, end);
        sections.push(`  Lines ${start + 1}-${end}: ${summary}`);
      }

      return {
        type: 'error',
        message: `Attachment ${index + 1}: File too large (${sizeInfo}, max ${MAX_FILE_LINES} lines).

Use a line range to select a portion:
  { path: "${filePath}", startLine: 1, endLine: 500 }

File structure (${totalLines} lines total):
${sections.join('\n')}`,
      };
    }

    return { type: 'text', content, filename: safeFilename, bytes: Buffer.byteLength(content, 'utf-8') };
  } catch (err) {
    // Handle read errors (permission issues, etc.)
    if (err instanceof Error) {
      if (err.message.includes('EACCES') || err.message.includes('permission')) {
        return { type: 'error', message: `Attachment ${index + 1}: Permission denied reading "${safeFilename}". Check file permissions.` };
      }
      return { type: 'error', message: `Attachment ${index + 1}: Failed to read file "${safeFilename}": ${err.message}` };
    }
    return { type: 'error', message: `Attachment ${index + 1}: Failed to read file "${safeFilename}"` };
  }
}

// ============================================================
// PREPARED ATTACHMENT CACHE
// ============================================================

export type PreparedCallLlmAttachment =
  | { type: 'text'; content: string; filename: string; maskedFilename: string; bytes: number }
  | { type: 'image'; data: string; mimeType: string; bytes: number }
  | { type: 'image-not-supported' }
  | { type: 'error'; message: string };

interface CachedCallLlmAttachmentText {
  version: 1;
  kind: 'text';
  content: string;
  filename: string;
  maskedFilename: string;
  bytes: number;
}

interface CachedCallLlmAttachmentImage {
  version: 1;
  kind: 'image';
  data: string;
  mimeType: string;
  bytes: number;
}

type CachedCallLlmAttachment = CachedCallLlmAttachmentText | CachedCallLlmAttachmentImage;

export interface PrepareCallLlmAttachmentOptions {
  sessionPath?: string;
  getImageModel?: () => string | undefined;
  maskText?: (text: string) => Promise<string>;
  maskImage?: MaskImageFn;
  allowedAttachmentRoots?: readonly string[];
  /** Present means prepared parts may be cached; absent keeps the cache off. */
  getMaskingFingerprint?: () => string;
  /** Whether the display filename goes through `maskText` too (the shared pipeline does). */
  maskFilename?: boolean;
}

function callLlmAttachmentCachePath(sessionPath: string, key: string): string {
  return path.join(sessionPath, 'threads', 'prepared', 'call-llm', `${key}.json`);
}

function callLlmAttachmentCacheTarget(
  input: string | AttachmentInput,
  options: PrepareCallLlmAttachmentOptions,
): { sessionPath: string; key: string } | undefined {
  if (!options.getMaskingFingerprint || !options.sessionPath || !existsSync(options.sessionPath)) {
    return undefined;
  }
  const attachment: AttachmentInput = typeof input === 'string' ? { path: input } : input;
  let filePath = attachment.path;
  if (filePath && !path.isAbsolute(filePath) && !filePath.startsWith('~')) {
    filePath = path.resolve(options.sessionPath, filePath);
  }
  let stats;
  try {
    stats = statSync(filePath);
  } catch {
    return undefined;
  }
  if (stats.isDirectory()) return undefined;
  try {
    const key = createHash('sha256')
      .update(
        JSON.stringify([
          'call-llm/attachment/v1',
          options.sessionPath,
          filePath,
          `${stats.size}:${Math.round(stats.mtimeMs)}`,
          attachment.startLine ?? null,
          attachment.endLine ?? null,
          options.getMaskingFingerprint(),
          options.maskFilename === true,
          options.allowedAttachmentRoots ?? [],
        ]),
      )
      .digest('hex');
    return { sessionPath: options.sessionPath, key };
  } catch {
    return undefined;
  }
}

function isCachedCallLlmAttachment(value: unknown): value is CachedCallLlmAttachment {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Partial<CachedCallLlmAttachment>;
  if (entry.version !== 1) return false;
  if (entry.kind === 'text') {
    return (
      typeof entry.content === 'string' &&
      typeof entry.filename === 'string' &&
      typeof entry.maskedFilename === 'string' &&
      typeof entry.bytes === 'number'
    );
  }
  if (entry.kind === 'image') {
    return (
      typeof entry.data === 'string' &&
      typeof entry.mimeType === 'string' &&
      typeof entry.bytes === 'number'
    );
  }
  return false;
}

async function readCachedCallLlmAttachment(
  sessionPath: string,
  key: string,
): Promise<CachedCallLlmAttachment | undefined> {
  try {
    const parsed: unknown = JSON.parse(
      await readFile(callLlmAttachmentCachePath(sessionPath, key), 'utf8'),
    );
    return isCachedCallLlmAttachment(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

async function writeCachedCallLlmAttachment(
  sessionPath: string,
  key: string,
  entry: CachedCallLlmAttachment,
): Promise<void> {
  try {
    const target = callLlmAttachmentCachePath(sessionPath, key);
    await mkdir(path.dirname(target), { recursive: true });
    const temp = `${target}.${process.pid}.${randomBytes(3).toString('hex')}.tmp`;
    await writeFile(temp, JSON.stringify(entry), 'utf8');
    await rename(temp, target);
  } catch {
    // A cache is an optimisation: never fail the call because it could not be written.
  }
}

/**
 * Read, normalise and mask one `call_llm` attachment, reusing the prepared result for the same
 * file and media inputs.
 *
 * The second independent question about the same attachment should neither pay HEIC conversion
 * and masking again nor risk a byte changing in front of the question: the cached entry is the
 * exact content that went out the first time, so the provider's prefix cache still matches.
 * Only valid when the caller named its masking settings; the mapping lives under the session's
 * `threads/prepared/` folder and follows the same bundle/watch exclusions as the thread store.
 */
export async function prepareCallLlmAttachment(
  input: string | AttachmentInput,
  index: number,
  options: PrepareCallLlmAttachmentOptions,
): Promise<PreparedCallLlmAttachment> {
  const target = callLlmAttachmentCacheTarget(input, options);
  if (target) {
    const cached = await readCachedCallLlmAttachment(target.sessionPath, target.key);
    if (cached) {
      if (cached.kind === 'image') {
        if (!options.getImageModel?.()) return { type: 'image-not-supported' };
        return { type: 'image', data: cached.data, mimeType: cached.mimeType, bytes: cached.bytes };
      }
      return {
        type: 'text',
        content: cached.content,
        filename: cached.filename,
        maskedFilename: cached.maskedFilename,
        bytes: cached.bytes,
      };
    }
  }

  const result = await processAttachment(input, index, options.sessionPath, options.allowedAttachmentRoots);
  if (result.type === 'error') return result;

  if (result.type === 'image') {
    if (!options.getImageModel?.()) return { type: 'image-not-supported' };
    const masked = options.maskImage
      ? await options.maskImage(result.base64, result.mediaType)
      : { data: result.base64, mimeType: result.mediaType };
    if (target) {
      await writeCachedCallLlmAttachment(target.sessionPath, target.key, {
        version: 1,
        kind: 'image',
        data: masked.data,
        mimeType: masked.mimeType,
        bytes: result.bytes,
      });
    }
    return { type: 'image', data: masked.data, mimeType: masked.mimeType, bytes: result.bytes };
  }

  const content = options.maskText ? await options.maskText(result.content) : result.content;
  const maskedFilename =
    options.maskFilename && options.maskText
      ? await options.maskText(result.filename)
      : result.filename;
  if (target) {
    await writeCachedCallLlmAttachment(target.sessionPath, target.key, {
      version: 1,
      kind: 'text',
      content,
      filename: result.filename,
      maskedFilename,
      bytes: result.bytes,
    });
  }
  return { type: 'text', content, filename: result.filename, maskedFilename, bytes: result.bytes };
}
