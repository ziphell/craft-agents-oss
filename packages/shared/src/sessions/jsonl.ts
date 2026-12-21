/**
 * JSONL Session Storage
 *
 * Helpers for reading/writing sessions in JSONL format.
 * Format: Line 1 = SessionHeader, Lines 2+ = StoredMessage (one per line)
 */

import { openSync, readSync, closeSync, readFileSync, writeFileSync, renameSync, unlinkSync } from 'fs';
import { open, readFile } from 'fs/promises';
import { dirname } from 'path';
import type { SessionHeader, StoredSession, StoredMessage, SessionTokenUsage } from './types.ts';
import type { PermissionMode } from '../agent/mode-types.ts';
import { parsePermissionMode } from '../agent/mode-types.ts';
import { toPortablePath, expandPath, normalizePath } from '../utils/paths.ts';
import { debug } from '../utils/debug.ts';
import { safeJsonParse } from '../utils/files.ts';
import { pickSessionFields } from './utils.ts';

// ============================================================
// Session Path Portability
// ============================================================

const SESSION_PATH_TOKEN = '{{SESSION_PATH}}';

/** A path spelled the way it appears inside a JSON string. */
function jsonEscaped(path: string): string {
  return path.replaceAll('\\', '\\\\');
}

/**
 * The token form of a path the app itself wrote into this session's folder.
 *
 * Only the folder prefix is replaced; the rest of the path keeps the spelling it already had, so
 * expanding the token gives back the same string. A sibling folder that merely starts with the
 * same characters is not this folder and is left alone.
 */
function tokenizeSessionPath(value: string | undefined, sessionDir: string): string | undefined {
  if (!value) return value;
  for (const prefix of [sessionDir, normalizePath(sessionDir)]) {
    if (!value.startsWith(prefix)) continue;
    const rest = value.slice(prefix.length);
    if (rest === '' || rest[0] === '\\' || rest[0] === '/') {
      return SESSION_PATH_TOKEN + rest;
    }
  }
  return value;
}

/**
 * Make the app's own path fields in a message portable.
 *
 * Message text (`content`, `toolResult`, …) is the record of what was said and is stored as
 * written. Rewriting it would put a path in the file that neither the model wrote nor the disk
 * has — and on Windows, mixing a normalized prefix with the written remainder produces a path
 * that exists nowhere. The fields here are pointers the app created itself, so the session
 * folder is the one thing that may be swapped for a token.
 */
export function makeSessionMessagePortable<T extends StoredMessage>(message: T, sessionDir: string): T {
  if (!message.attachments?.length) return message;
  return {
    ...message,
    attachments: message.attachments.map(attachment => ({
      ...attachment,
      storedPath: tokenizeSessionPath(attachment.storedPath, sessionDir) ?? attachment.storedPath,
      thumbnailPath: tokenizeSessionPath(attachment.thumbnailPath, sessionDir),
      markdownPath: tokenizeSessionPath(attachment.markdownPath, sessionDir),
    })),
  } as T;
}

/** Same for the header: the plan file is the one path of its that lives in the session folder. */
export function makeSessionHeaderPortable<T extends SessionHeader>(header: T, sessionDir: string): T {
  const pending = header.pendingPlanExecution;
  if (!pending?.planPath) return header;
  return {
    ...header,
    pendingPlanExecution: {
      ...pending,
      planPath: tokenizeSessionPath(pending.planPath, sessionDir) ?? pending.planPath,
    },
  } as T;
}

/**
 * Expand the portable session path token back to an absolute path.
 * Applied before JSON.parse so all path references resolve correctly at runtime.
 *
 * The token stands for the folder, so it is expanded to that folder spelled the way the folder
 * is spelled here — never normalized. A normalized prefix beside a written-out remainder is a
 * path nobody wrote, and on Windows not one the disk has.
 */
export function expandSessionPath(jsonLine: string, sessionDir: string): string {
  if (!jsonLine.includes(SESSION_PATH_TOKEN)) return jsonLine;
  return jsonLine.replaceAll(SESSION_PATH_TOKEN, jsonEscaped(sessionDir));
}

function normalizePermissionMode(value: unknown): PermissionMode | undefined {
  if (typeof value !== 'string') return undefined;
  return parsePermissionMode(value) ?? undefined;
}

function normalizeHeaderPermissionModes<T extends SessionHeader>(header: T): T {
  const permissionMode = normalizePermissionMode(header.permissionMode);
  const previousPermissionMode = normalizePermissionMode(header.previousPermissionMode);

  if (permissionMode) {
    header.permissionMode = permissionMode;
  } else {
    delete (header as Partial<SessionHeader>).permissionMode;
  }

  if (previousPermissionMode) {
    header.previousPermissionMode = previousPermissionMode;
  } else {
    delete (header as Partial<SessionHeader>).previousPermissionMode;
  }

  return header;
}

/**
 * Parse a session header line. Shared by plain JSONL and compressed archives.
 */
export function parseSessionHeader(firstLine: string, sessionDir: string): SessionHeader | null {
  try {
    const parsed = safeJsonParse(expandSessionPath(firstLine, sessionDir)) as SessionHeader;
    return normalizeHeaderPermissionModes(parsed);
  } catch (error) {
    debug('[jsonl] Failed to parse session header:', error);
    return null;
  }
}

/**
 * Read only the header (first line) from a session.jsonl file.
 * Uses low-level fs to read minimal bytes for fast list loading.
 */
export function readSessionHeader(sessionFile: string): SessionHeader | null {
  try {
    const fd = openSync(sessionFile, 'r');
    const buffer = Buffer.alloc(8192); // 8KB is plenty for metadata header
    const bytesRead = readSync(fd, buffer, 0, 8192, 0);
    closeSync(fd);

    const content = buffer.toString('utf-8', 0, bytesRead);
    const firstNewline = content.indexOf('\n');
    const firstLine = firstNewline > 0 ? content.slice(0, firstNewline) : content;
    return parseSessionHeader(firstLine, dirname(sessionFile));
  } catch (error) {
    debug('[jsonl] Failed to read session header:', sessionFile, error);
    return null;
  }
}

/**
 * Read full session from JSONL file.
 * Parses header and all message lines.
 */
export function readSessionJsonl(sessionFile: string): StoredSession | null {
  try {
    const content = readFileSync(sessionFile, 'utf-8');
    const lines = content.split('\n').filter(Boolean);

    const firstLine = lines[0];
    if (!firstLine) return null;

    const sessionDir = dirname(sessionFile);
    const header = normalizeHeaderPermissionModes(
      safeJsonParse(expandSessionPath(firstLine, sessionDir)) as SessionHeader
    );
    // Parse messages resiliently: skip lines that fail to parse (e.g. truncated by crash)
    // rather than losing the entire session's messages.
    // Expand session path tokens before parsing so embedded paths resolve correctly.
    const expandedMessageLines = lines.slice(1).map(line => expandSessionPath(line, sessionDir));
    const messages = parseMessagesResilient(expandedMessageLines);

    // Migration: For sessions created before sdkCwd was added, use workingDirectory as fallback.
    // This is correct because the old code used workingDirectory for SDK's cwd parameter.
    const workingDir = header.workingDirectory ? expandPath(header.workingDirectory) : undefined;
    const sdkCwd = header.sdkCwd ? expandPath(header.sdkCwd) : workingDir;

    return {
      ...pickSessionFields(header),
      // Path expansion for portable paths
      workspaceRootPath: expandPath(header.workspaceRootPath),
      workingDirectory: workingDir,
      sdkCwd,
      // Runtime fields
      messages,
      tokenUsage: header.tokenUsage,
    } as StoredSession;
  } catch (error) {
    debug('[jsonl] Failed to read session:', sessionFile, error);
    return null;
  }
}

/**
 * Write session to JSONL format using atomic write (write-to-temp-then-rename).
 * Prevents file corruption if the process crashes mid-write: either the old
 * file remains intact or the new file is fully written. Never a partial file.
 *
 * Line 1: Header with pre-computed metadata
 * Lines 2+: Messages (one per line)
 */
export function writeSessionJsonl(sessionFile: string, session: StoredSession): void {
  const header = createSessionHeader(session);
  const sessionDir = dirname(sessionFile);

  const lines = [
    JSON.stringify(makeSessionHeaderPortable(header, sessionDir)),
    ...session.messages.map(m => JSON.stringify(makeSessionMessagePortable(m, sessionDir))),
  ];

  const tmpFile = sessionFile + '.tmp';
  writeFileSync(tmpFile, lines.join('\n') + '\n');
  // On Windows, rename fails if target exists. Delete first for cross-platform compatibility.
  try { unlinkSync(sessionFile); } catch { /* ignore if doesn't exist */ }
  renameSync(tmpFile, sessionFile);
}

/**
 * Patch metadata fields on the header line of a session file, leaving every message line exactly
 * as it is on disk.
 *
 * A metadata change (status, labels, read state, name, ...) used to go through a whole-session
 * save, which rebuilt and re-masked the entire transcript. Here the message lines stay
 * byte-for-byte untouched — they may already be masked — so a one-field change costs one copy
 * of the file and no detection. Keys set to `undefined` are removed from the header.
 *
 * Returns the header that was written, or null when the file or its header cannot be read.
 */
export function patchSessionHeaderFile(sessionFile: string, patch: Record<string, unknown>): SessionHeader | null {
  let raw: Buffer;
  try {
    raw = readFileSync(sessionFile);
  } catch {
    return null;
  }
  const newline = raw.indexOf(0x0a);
  const headerText = (newline >= 0 ? raw.subarray(0, newline) : raw).toString('utf-8');
  if (!headerText.trim()) return null;

  const sessionDir = dirname(sessionFile);
  const header = parseSessionHeader(headerText, sessionDir);
  if (!header) return null;

  const next = { ...header } as Record<string, unknown>;
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) delete next[key];
    else next[key] = value;
  }
  const patched = makeSessionHeaderPortable(next as unknown as SessionHeader, sessionDir);
  const line = JSON.stringify(patched);
  // Message lines are kept as raw bytes — never decoded, parsed, re-serialized or masked here.
  const rest = newline >= 0 ? raw.subarray(newline) : Buffer.from('\n', 'utf-8');

  const tmpFile = sessionFile + '.tmp';
  try {
    writeFileSync(tmpFile, Buffer.concat([Buffer.from(line, 'utf-8'), rest]));
    try { unlinkSync(sessionFile); } catch { /* ignore if it doesn't exist */ }
    renameSync(tmpFile, sessionFile);
    return patched;
  } catch (error) {
    debug('[jsonl] Failed to patch session header:', sessionFile, error);
    try { unlinkSync(tmpFile); } catch { /* best effort */ }
    return null;
  }
}

/**
 * Create a SessionHeader from a StoredSession.
 * Pre-computes messageCount, preview, and lastMessageRole for fast list loading.
 * Uses pickSessionFields() to ensure all persistent fields are included.
 */
export function createSessionHeader(session: StoredSession): SessionHeader {
  return {
    ...pickSessionFields(session),
    // Path conversion for portability
    workspaceRootPath: toPortablePath(session.workspaceRootPath),
    // Override lastUsedAt with current timestamp (save time, not original)
    lastUsedAt: Date.now(),
    // Pre-computed fields
    messageCount: session.messages.length,
    lastMessageRole: extractLastMessageRole(session.messages),
    preview: extractPreview(session.messages),
    tokenUsage: session.tokenUsage,
    lastFinalMessageId: extractLastFinalMessageId(session.messages),
  } as SessionHeader;
}

/**
 * Extract the role of the last message for badge display.
 * Only returns roles that are meaningful for UI display (user, assistant, plan, tool, error).
 */
function extractLastMessageRole(messages: StoredMessage[]): SessionHeader['lastMessageRole'] {
  const lastMessage = messages[messages.length - 1];
  if (!lastMessage) return undefined;
  // Map message types to the subset we care about for display
  const role = lastMessage.type;
  if (role === 'user' || role === 'assistant' || role === 'plan' || role === 'tool' || role === 'error') {
    return role;
  }
  return undefined;
}

/**
 * Extract the ID of the last final (non-intermediate) assistant message.
 * Used for unread detection in session list without loading all messages.
 */
function extractLastFinalMessageId(messages: StoredMessage[]): string | undefined {
  // Walk backwards to find the last assistant message that isn't intermediate
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg?.type === 'assistant' && !msg.isIntermediate) {
      return msg.id;
    }
  }
  return undefined;
}

/**
 * Extract preview from first user message.
 * Sanitizes by stripping special blocks and normalizing whitespace.
 * Returns first 150 chars.
 */
function extractPreview(messages: StoredMessage[]): string | undefined {
  const firstUserMessage = messages.find(m => m.type === 'user');
  if (!firstUserMessage?.content) return undefined;

  // Sanitize: strip special blocks, tags, and bracket mentions, normalize whitespace
  const sanitized = firstUserMessage.content
    .replace(/<edit_request>[\s\S]*?<\/edit_request>/g, '') // Strip entire edit_request blocks
    .replace(/<[^>]+>/g, '')     // Strip remaining XML/HTML tags
    .replace(/\[skill:(?:[\w-]+:)?[\w-]+\]/g, '')   // Strip [skill:...] mentions
    .replace(/\[source:[\w-]+\]/g, '')              // Strip [source:...] mentions
    .replace(/\[file:[^\]]+\]/g, '')                // Strip [file:...] mentions
    .replace(/\[folder:[^\]]+\]/g, '')              // Strip [folder:...] mentions
    .replace(/\s+/g, ' ')        // Collapse whitespace (including newlines)
    .trim();

  return sanitized.substring(0, 150) || undefined;
}

/**
 * Async version of readSessionHeader for parallel I/O.
 * Uses fs/promises for non-blocking reads.
 */
export async function readSessionHeaderAsync(sessionFile: string): Promise<SessionHeader | null> {
  try {
    const handle = await open(sessionFile, 'r');
    try {
      const buffer = Buffer.alloc(8192);
      const { bytesRead } = await handle.read(buffer, 0, 8192, 0);
      const content = buffer.toString('utf-8', 0, bytesRead);
      const firstNewline = content.indexOf('\n');
      const firstLine = firstNewline > 0 ? content.slice(0, firstNewline) : content;
      const parsed = safeJsonParse(expandSessionPath(firstLine, dirname(sessionFile))) as SessionHeader;
      return normalizeHeaderPermissionModes(parsed);
    } finally {
      await handle.close();
    }
  } catch (error) {
    debug('[jsonl] Failed to read session header async:', sessionFile, error);
    return null;
  }
}

/**
 * Read only messages from a JSONL file (skips header).
 * Used for lazy loading when session is selected.
 * Resilient to corrupted/truncated lines (skips them instead of failing entirely).
 */
export function readSessionMessages(sessionFile: string): StoredMessage[] {
  try {
    const content = readFileSync(sessionFile, 'utf-8');
    const lines = content.split('\n').filter(Boolean);
    // Skip first line (header), expand session path tokens, parse rest as messages resiliently
    const sessionDir = dirname(sessionFile);
    const expandedLines = lines.slice(1).map(line => expandSessionPath(line, sessionDir));
    return parseMessagesResilient(expandedLines);
  } catch (error) {
    debug('[jsonl] Failed to read session messages:', sessionFile, error);
    return [];
  }
}

/**
 * Parse message lines resiliently: skip lines that fail JSON.parse
 * (e.g. truncated by a crash mid-write) rather than losing all messages.
 */
function parseMessagesResilient(lines: string[]): StoredMessage[] {
  const messages: StoredMessage[] = [];
  for (const line of lines) {
    try {
      messages.push(JSON.parse(line) as StoredMessage);
    } catch {
      // Corrupted/truncated line (likely from a crash during write).
      // Skip it and continue — losing one message is better than losing all.
      debug('[jsonl] Skipping corrupted message line (truncated?):', line.substring(0, 100));
    }
  }
  return messages;
}
