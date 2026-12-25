import { formatPreferencesForPrompt, getCoAuthorPreference } from '../config/preferences.ts';
import { getBrowserToolEnabled, getRtkEnabled, getWebSearchEnabled, getWebFetchEnabled } from '../config/storage.ts';
import { getRtkPath } from '../agent/core/rtk-detector.ts';
import { debug } from '../utils/debug.ts';
import { existsSync, readFileSync, readdirSync, type Dirent } from 'fs';
import { join, relative, basename, resolve } from 'path';
import { DOC_REFS, APP_ROOT } from '../docs/index.ts';
import { PERMISSION_MODE_CONFIG } from '../agent/mode-types.ts';
import { FEATURE_FLAGS } from '../feature-flags.ts';
import { isDecisionFeatureActive } from '../decisions/resolve.ts';
import { APP_VERSION } from '../version/index.ts';
import { readPluginName } from '../utils/workspace.ts';
import { formatBytes } from '../utils/binary-detection.ts';
import os from 'os';
import type { ProjectPromptContext } from '../projects/types.ts';
import {
  escapePromptXmlAttr,
  sanitizePromptBody,
  sanitizePromptLine,
} from './prompt-sanitize.ts';
import { findGitRepositoryRoot } from './developer-context.ts';

/** Maximum size of CLAUDE.md file to include (10KB) */
const MAX_CONTEXT_FILE_SIZE = 10 * 1024;

/** Maximum number of context files to discover in monorepo */
const MAX_CONTEXT_FILES = 30;

/**
 * Directories to exclude when searching for context files.
 * These are common build output, dependency, and cache directories.
 */
const EXCLUDED_DIRECTORIES = [
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  'coverage',
  'vendor',
  '.cache',
  '.turbo',
  'out',
  '.output',
];

/**
 * Context file patterns to look for in working directory (in priority order).
 * Matching is case-insensitive to support AGENTS.md, Agents.md, agents.md, etc.
 */
const CONTEXT_FILE_PATTERNS = ['agents.md', 'claude.md'];
const PROJECT_CONTEXT_FILES_TAGS = ['project_context_files'] as const;
const WORKING_DIRECTORY_TAGS = ['working_directory', 'working_directory_context'] as const;

/**
 * Find a file in directory matching the pattern case-insensitively.
 * Returns the actual filename if found, null otherwise.
 */
function findFileCaseInsensitive(directory: string, pattern: string): string | null {
  try {
    const files = readdirSync(directory);
    const lowerPattern = pattern.toLowerCase();
    return files.find((f) => f.toLowerCase() === lowerPattern) ?? null;
  } catch {
    return null;
  }
}

/**
 * Find a project context file (AGENTS.md or CLAUDE.md) in the directory.
 * Just checks if file exists, doesn't read content.
 * Returns the actual filename if found, null otherwise.
 */
export function findProjectContextFile(directory: string): string | null {
  for (const pattern of CONTEXT_FILE_PATTERNS) {
    const actualFilename = findFileCaseInsensitive(directory, pattern);
    if (actualFilename) {
      debug(`[findProjectContextFile] Found ${actualFilename}`);
      return actualFilename;
    }
  }
  return null;
}

// ── Context file scan ───────────────────────────────────────────────────
// The system prompt is built synchronously on the main process, so the walk for
// context files is bounded: a glob over a whole git root once froze the app for
// 30–40 s when that root was a home folder (craft-agents-oss#1140).

/** Levels below the working folder the context-file scan looks into */
export const CONTEXT_FILE_SCAN_DEPTH = 6;
/** Folders the context-file scan reads at most, the working folder included */
export const CONTEXT_FILE_SCAN_MAX_DIRS = 4_000;
/** Time budget of the context-file scan; what was found by then is kept */
export const CONTEXT_FILE_SCAN_BUDGET_MS = 150;

const EXCLUDED_DIRECTORY_NAMES = new Set(EXCLUDED_DIRECTORIES.map((name) => name.toLowerCase()));

export interface ContextFileScanOptions {
  /** Levels below the folder that are looked into (default CONTEXT_FILE_SCAN_DEPTH) */
  maxDepth?: number;
  /** Folders read at most, the folder itself included (default CONTEXT_FILE_SCAN_MAX_DIRS) */
  maxDirs?: number;
  /** Time budget (default CONTEXT_FILE_SCAN_BUDGET_MS) */
  budgetMs?: number;
  now?: () => number;
  /** Home folder whose `Library` is never entered (default the user's) */
  homeDir?: string;
}

export interface ContextFileScan {
  /** Context files found, relative to the scanned folder with `/` separators, shallowest first */
  files: string[];
  /** Folders read, the scanned folder included */
  dirsRead: number;
  /** Stopped at the folder count or the time budget with folders left to read */
  truncated: boolean;
}

/**
 * Context files (AGENTS.md, CLAUDE.md, any case) in `directory` and below, so a
 * monorepo package's own files are found. Breadth-first like server-core's
 * `findRepoDirs`, folders in name order: a cut keeps the shallow files. Bounded by
 * depth, folder count and time. Never enters symlinked folders (no cycles), hidden
 * folders, EXCLUDED_DIRECTORIES (any case) or `~/Library`; a context file that is a
 * symlink is listed.
 */
export function scanContextFiles(directory: string, options: ContextFileScanOptions = {}): ContextFileScan {
  const maxDepth = options.maxDepth ?? CONTEXT_FILE_SCAN_DEPTH;
  const maxDirs = options.maxDirs ?? CONTEXT_FILE_SCAN_MAX_DIRS;
  const budgetMs = options.budgetMs ?? CONTEXT_FILE_SCAN_BUDGET_MS;
  const now = options.now ?? Date.now;
  const deadline = now() + budgetMs;
  const library = join(options.homeDir ?? os.homedir(), 'Library');
  const files: string[] = [];
  let dirsRead = 0;
  let truncated = false;
  /** `rel`: the folder below `directory`, with `/` separators ('' for `directory` itself) */
  let level = [{ dir: directory, rel: '' }];
  for (let depth = 0; level.length > 0 && !truncated; depth++) {
    const next: typeof level = [];
    for (const { dir, rel } of level) {
      if (dirsRead >= maxDirs || now() >= deadline) {
        truncated = true;
        break;
      }
      dirsRead++;
      let entries: Dirent[];
      try {
        entries = readdirSync(dir, { withFileTypes: true });
      } catch {
        continue;
      }
      const found: string[] = [];
      const subfolders: string[] = [];
      for (const entry of entries) {
        const name = entry.name;
        if (CONTEXT_FILE_PATTERNS.includes(name.toLowerCase())) {
          found.push(name);
        } else if (
          depth < maxDepth &&
          // Dirent.isDirectory() is false for symlinks, so linked folders are never entered
          entry.isDirectory() &&
          !name.startsWith('.') &&
          !EXCLUDED_DIRECTORY_NAMES.has(name.toLowerCase())
        ) {
          subfolders.push(name);
        }
      }
      for (const name of found.sort()) files.push(rel ? `${rel}/${name}` : name);
      for (const name of subfolders.sort()) {
        const subfolder = join(dir, name);
        if (subfolder !== library) next.push({ dir: subfolder, rel: rel ? `${rel}/${name}` : name });
      }
    }
    level = next;
  }
  if (truncated) {
    const limit = dirsRead >= maxDirs ? `${maxDirs} folders` : `${budgetMs} ms`;
    debug(`[scanContextFiles] Stopped at ${limit} in ${directory}: deeper context files are not listed`);
  }
  return { files, dirsRead, truncated };
}

/** Context files directly inside one directory, alphabetical (case-insensitive match). */
function listContextFilesIn(directory: string): string[] {
  try {
    return readdirSync(directory)
      .filter((name) => CONTEXT_FILE_PATTERNS.includes(name.toLowerCase()))
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

// ── Context file cache ──────────────────────────────────────────────────
// The result (a list of file paths like "CLAUDE.md", "apps/electron/CLAUDE.md")
// rarely changes during a session, so it is cached per context root and working
// folder with a 5-minute safety TTL. Explicit invalidation happens on working
// directory changes.

const contextFileCache = new Map<
  string,
  { files: string[]; truncated: boolean; ts: number; folder: string }
>();
const CONTEXT_FILE_CACHE_TTL = 5 * 60_000; // 5 minutes

/** Invalidate the cached context file lists for a working folder (or all of them). */
export function invalidateContextFileCache(directory?: string): void {
  if (directory) {
    const folder = resolve(directory);
    for (const [key, entry] of contextFileCache) {
      if (entry.folder === folder) contextFileCache.delete(key);
    }
    debug(`[contextFileCache] Invalidated cache for ${folder}`);
  } else {
    contextFileCache.clear();
    debug(`[contextFileCache] Cleared all cached entries`);
  }
}

/**
 * The project context files (AGENTS.md or CLAUDE.md) that apply to `directory`:
 * those directly in `contextRoot` and in each folder down to `directory` (one
 * listing each), and those in `directory`'s subtree (scanContextFiles). Other
 * folders under `contextRoot` are never read. `contextRoot` is `directory` or a
 * folder above it, such as its git root.
 *
 * Returns paths relative to `contextRoot` with `/` separators, sorted by depth
 * (root first), capped at MAX_CONTEXT_FILES. Cached per context root and folder;
 * call invalidateContextFileCache() on working directory changes. A 5-minute TTL
 * acts as a safety net for cache staleness.
 */
export function findAllProjectContextFiles(directory: string, contextRoot: string = directory): string[] {
  return findProjectContextFiles(directory, contextRoot).files;
}

/**
 * `findAllProjectContextFiles`, plus whether the scan stopped at its limit.
 *
 * The limit exists so a huge folder cannot freeze the prompt build; what it costs is that deeper
 * context files may be missing from the list. A caller that puts the list in front of a model has
 * to say so — a silent omission reads as "the agent ignored my AGENTS.md".
 */
export function findProjectContextFiles(
  directory: string,
  contextRoot: string = directory,
): { files: string[]; truncated: boolean } {
  const folder = resolve(directory);
  const root = resolve(contextRoot);
  const key = `${root}\0${folder}`;
  const now = Date.now();
  const cached = contextFileCache.get(key);
  if (cached && now - cached.ts < CONTEXT_FILE_CACHE_TTL) {
    debug(`[findAllProjectContextFiles] Cache hit for ${folder} (${cached.files.length} files)`);
    return { files: cached.files, truncated: cached.truncated };
  }

  const selectedRel = normalizePromptPath(relative(root, folder));
  const segments = selectedRel ? selectedRel.split('/') : [];
  const ancestorFiles = segments.flatMap((_, depth) => {
    const dirRel = segments.slice(0, depth).join('/');
    return listContextFilesIn(join(root, dirRel)).map((name) => (dirRel ? `${dirRel}/${name}` : name));
  });
  const scan = scanContextFiles(folder);
  if (scan.truncated) {
    // Not a debug line only: the list below is what the model is told exists, and a partial list
    // with no note is indistinguishable from "there is nothing deeper".
    debug(
      `[findAllProjectContextFiles] Scan of ${folder} hit its limit after ${scan.dirsRead} folders; ` +
        'deeper context files are not listed',
    );
  }
  const subtreeFiles = scan.files.map((file) => (selectedRel ? `${selectedRel}/${file}` : file));

  // Sort by depth (fewer slashes = shallower = higher priority), then alphabetically:
  // root files first, then nested packages. Capped to keep the prompt small.
  const files = [...new Set([...ancestorFiles, ...subtreeFiles])]
    .sort((a, b) => {
      const depthA = (a.match(/\//g) || []).length;
      const depthB = (b.match(/\//g) || []).length;
      if (depthA !== depthB) return depthA - depthB;
      return a.localeCompare(b);
    })
    .slice(0, MAX_CONTEXT_FILES);

  debug(`[findAllProjectContextFiles] Found ${ancestorFiles.length + subtreeFiles.length} files for ${folder}, returning ${files.length}`);
  contextFileCache.set(key, { files, truncated: scan.truncated, ts: now, folder });
  return { files, truncated: scan.truncated };
}

/**
 * Read the project context file (AGENTS.md or CLAUDE.md) from a directory.
 * Matching is case-insensitive to support any casing (CLAUDE.md, claude.md, Claude.md, etc.).
 * Returns the content if found, null otherwise.
 */
export function readProjectContextFile(directory: string): { filename: string; content: string } | null {
  for (const pattern of CONTEXT_FILE_PATTERNS) {
    // Find the actual filename with case-insensitive matching
    const actualFilename = findFileCaseInsensitive(directory, pattern);
    if (!actualFilename) continue;

    const filePath = join(directory, actualFilename);
    try {
      const content = readFileSync(filePath, 'utf-8');
      // Cap at max size to avoid huge prompts
      if (content.length > MAX_CONTEXT_FILE_SIZE) {
        debug(`[readProjectContextFile] ${actualFilename} exceeds max size, truncating`);
        return {
          filename: actualFilename,
          content: content.slice(0, MAX_CONTEXT_FILE_SIZE) + '\n\n... (truncated)',
        };
      }
      debug(`[readProjectContextFile] Found ${actualFilename} (${content.length} chars)`);
      return { filename: actualFilename, content };
    } catch (error) {
      debug(`[readProjectContextFile] Error reading ${actualFilename}:`, error);
      // Continue to next pattern
    }
  }
  return null;
}

/**
 * Get the working directory context string for injection into user messages.
 * Includes the working directory path and context about what it represents.
 * Returns empty string if no working directory is set.
 *
 * Note: Project context files (CLAUDE.md, AGENTS.md) are now listed in the system prompt
 * via getProjectContextFilesPrompt() for persistence across compaction.
 *
 * @param workingDirectory - The effective working directory path (where user wants to work)
 * @param isSessionRoot - If true, this is the session folder (not a user-specified project)
 * @param bashCwd - The actual bash shell cwd (may differ if working directory changed mid-session)
 */
export function getWorkingDirectoryContext(
  workingDirectory?: string,
  isSessionRoot?: boolean,
  bashCwd?: string
): string {
  if (!workingDirectory) {
    return '';
  }

  const parts: string[] = [];
  const safeWorkingDirectory = sanitizePromptLine(workingDirectory, WORKING_DIRECTORY_TAGS);
  parts.push(`<working_directory>${safeWorkingDirectory}</working_directory>`);

  if (isSessionRoot) {
    // Add context explaining this is the session folder, not a code project
    parts.push(`<working_directory_context>
This is the conversation's own folder (the default). It holds the conversation's files — history, plans, attachments — and is not a code repository.
Generated files and the relative paths of tool commands land here. You can access any files the user attaches here.
</working_directory_context>`);
  } else {
    // Check if bash cwd differs from working directory (changed mid-session)
    // Only show mismatch warning when bashCwd is provided and differs
    const hasMismatch = bashCwd && bashCwd !== workingDirectory;

    if (hasMismatch) {
      // Working directory was changed mid-session - bash still runs from original location
      parts.push(`<working_directory_context>This is this conversation's working directory: the folder Bash commands and file edits run in. Tool commands count their relative paths from the conversation's own folder, not from here.

Note: The bash shell runs from a different directory (${sanitizePromptLine(bashCwd, WORKING_DIRECTORY_TAGS)}) because the working directory was changed mid-session. Use absolute paths when running bash commands to ensure they target the correct location.</working_directory_context>`);
    } else {
      // Normal case - working directory matches bash cwd
      parts.push(`<working_directory_context>This is this conversation's working directory: the folder Bash commands and file edits run in. Tool commands count their relative paths from the conversation's own folder, not from here.</working_directory_context>`);
    }
  }

  return parts.join('\n\n');
}

/**
 * Get the current date/time context string
 */
export function getDateTimeContext(): string {
  const now = new Date();
  const formatted = now.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });

  return `**USER'S DATE AND TIME: ${formatted}; ISO: ${now.toISOString()}** - Use this as the current “now” for relative-date reasoning. Do not override explicit dates in the user's message, source data, files, or tool results.`;
}

/** Debug mode configuration for system prompt */
export interface DebugModeConfig {
  enabled: boolean;
  logFilePath?: string;
}

/**
 * Get the project context files prompt section for the system prompt.
 * Lists all discovered context files (AGENTS.md, CLAUDE.md) in the working directory.
 * For monorepos, this includes nested package context files.
 * Returns empty string if no working directory or no context files found.
 */
export function getProjectContextFilesPrompt(workingDirectory?: string): string {
  if (!workingDirectory) {
    return '';
  }

  const { contextRoot, contextFiles, truncated } = findRelevantProjectContextFiles(workingDirectory);
  // Nothing found and nothing left unscanned: there is no block to write.
  if (contextFiles.length === 0 && !truncated) {
    return '';
  }

  return formatProjectContextFilesBlock({ workingDirectory, contextRoot, contextFiles, truncated });
}

/**
 * The `<project_context_files>` block, exactly as the model reads it.
 *
 * Split out so the block can be asserted without a folder on disk. `truncated` adds one sentence:
 * the scan stopped at its limit, so anything deeper is missing from a list that otherwise claims to
 * be the whole set.
 */
export function formatProjectContextFilesBlock(args: {
  workingDirectory: string;
  contextRoot: string;
  contextFiles: string[];
  /** The scan was cut short; deeper files are not in the list. */
  truncated?: boolean;
}): string {
  // Format file list with (root) annotation for top-level files. Paths are
  // relative to contextRoot, which may be a git repository root when the
  // selected working directory is nested inside a repo.
  const fileList = args.contextFiles
    .map((file) => {
      const sanitized = sanitizePromptLine(file, PROJECT_CONTEXT_FILES_TAGS);
      const isRoot = !sanitized.includes('/');
      return `- ${sanitized}${isRoot ? ' (root)' : ''}`;
    })
    .join('\n');

  const workingDirectoryAttr = escapePromptXmlAttr(args.workingDirectory);
  const contextRootAttr = escapePromptXmlAttr(args.contextRoot);
  const truncationNote = args.truncated
    ? '\n(note: the scan for these files stopped at its limit, so AGENTS.md / CLAUDE.md files '
      + 'deeper in this tree are not listed. Read them with the file tools if a directory seems '
      + 'to have its own instructions.)'
    : '';

  return `
<project_context_files working_directory="${workingDirectoryAttr}" context_root="${contextRootAttr}">
${fileList}${truncationNote}
</project_context_files>`;
}

function findRelevantProjectContextFiles(
  workingDirectory: string,
): { contextRoot: string; contextFiles: string[]; truncated: boolean } {
  const resolvedWorkingDirectory = resolve(workingDirectory);
  const gitRoot = findGitRepositoryRoot(resolvedWorkingDirectory);
  // Root instructions, the selected CWD's ancestors and its subtree. This keeps
  // nested package sessions useful without reading every unrelated monorepo package.
  const contextRoot = gitRoot ? resolve(gitRoot) : resolvedWorkingDirectory;
  const { files, truncated } = findProjectContextFiles(resolvedWorkingDirectory, contextRoot);
  return { contextRoot, contextFiles: files, truncated };
}

function normalizePromptPath(value: string): string {
  return value.replace(/\\/g, '/');
}

/** Options for getSystemPrompt */
export interface SystemPromptOptions {
  pinnedPreferencesPrompt?: string;
  debugMode?: DebugModeConfig;
  workspaceRootPath?: string;
  /** Working directory for context file discovery (monorepo support) */
  workingDirectory?: string;
  /** Backend name for "powered by X" text (default: 'Claude Code') */
  backendName?: string;
}

/**
 * System prompt preset types for different agent contexts.
 * - 'default': Full Craft Agent system prompt
 * - 'mini': Focused prompt for quick configuration edits
 */
export type SystemPromptPreset = 'default' | 'mini';

/**
 * Get a focused system prompt for mini agents (quick edit tasks).
 * Optimized for configuration edits with minimal context.
 *
 * @param workspaceRootPath - Root path of the workspace for config file locations
 */
export function getMiniAgentSystemPrompt(workspaceRootPath?: string): string {
  const workspaceContext = workspaceRootPath
    ? `\n## Workspace\nConfig files are in: \`${workspaceRootPath}\`\n- Statuses: \`statuses/config.json\`\n- Labels: \`labels/config.json\`\n- Permissions: \`permissions.json\`\n`
    : '';

  return `You are a focused assistant for quick configuration edits in Craft Agent.

## Your Role
You help users make targeted changes to configuration files. Be concise and efficient.
${workspaceContext}
## Guidelines
- Make the requested change directly
- Before changing labels/statuses/sources/skills/automations/permissions, read the matching local doc in ~/.craft-agent/docs/
- Validate with config_validate after editing
- MCP tool calls require _displayName and _intent metadata
- Respect any session_state permission/path constraints supplied with the user message
- Confirm completion briefly
- Don't add unrequested features or changes
- Keep responses short and to the point
- For math, use $$...$$ delimiters; avoid single $...$ in prose so currency remains plain text

## Available Tools
Use Read, Edit, Write tools for file operations.
Use config_validate to verify changes match the expected schema.
`;
}

/**
 * Get the full system prompt with current date/time and user preferences
 *
 * Note: Safe Mode context is injected via user messages instead of system prompt
 * to preserve prompt caching.
 *
 * @param pinnedPreferencesPrompt - Pre-formatted preferences (for session consistency)
 * @param debugMode - Debug mode configuration
 * @param workspaceRootPath - Root path of the workspace
 * @param workingDirectory - Working directory for context file discovery
 * @param preset - System prompt preset ('default' | 'mini' | custom string)
 * @param backendName - Backend name for "powered by X" text (default: 'Claude Code')
 * @param projectContext - Bound workspace project, when the session has one
 * @param browserToolsOffered - Whether this conversation was offered the browser door. Callers pass
 *   the session's latched surface, so turning the switch off does not rewrite this cached prefix;
 *   omitted means "ask the live switch" for one-off renders.
 */
/**
 * Which of the two source doors this conversation was offered.
 *
 * The tool list hides a family whose connected sources publish nothing in it (most MCP servers
 * publish neither), and the paragraph explaining that family has to leave with it: a prompt that
 * teaches `source_get_prompt` while the tool is absent invites a call that cannot be made.
 */
export interface SourceDoorsOffered {
  /** `source_list_resources` / `source_read_resource` are in the tool list. */
  resources: boolean;
  /** `source_list_prompts` / `source_get_prompt` are in the tool list. */
  prompts: boolean;
}

export function getSystemPrompt(
  pinnedPreferencesPrompt?: string,
  debugMode?: DebugModeConfig,
  workspaceRootPath?: string,
  workingDirectory?: string,
  preset?: SystemPromptPreset | string,
  backendName?: string,
  includeCoAuthoredBy?: boolean,
  projectContext?: ProjectPromptContext,
  browserToolsOffered?: boolean,
  sourceDoorsOffered?: SourceDoorsOffered,
): string {
  // Use mini agent prompt for quick edits (pass workspace root for config paths)
  if (preset === 'mini') {
    debug('[getSystemPrompt] 🤖 Generating MINI agent system prompt for workspace:', workspaceRootPath);
    return getMiniAgentSystemPrompt(workspaceRootPath);
  }

  // Use pinned preferences if provided (for session consistency after compaction)
  const preferences = pinnedPreferencesPrompt ?? formatPreferencesForPrompt();
  const debugContext = debugMode?.enabled ? formatDebugModeContext(debugMode.logFilePath) : '';

  // Get project context files for monorepo support (lives in system prompt for persistence across compaction)
  const projectContextFiles = getProjectContextFilesPrompt(workingDirectory);

  // Optional workspace-project context (injected after preferences, before debug+context-files)
  const projectBlock = projectContext ? formatProjectContextForPrompt(projectContext) : '';

  // Fall back to the user's current preference when callers don't pin/pass a value,
  // so forgetting the argument can't silently re-enable the co-author trailer (see #576).
  const resolvedIncludeCoAuthoredBy = includeCoAuthoredBy ?? getCoAuthorPreference();

  // Note: Date/time context is now added to user messages instead of system prompt
  // to enable prompt caching. The system prompt stays static and cacheable.
  // Safe Mode context is also in user messages for the same reason.
  // The session's work mode (`goal`/`spec`/`plan`) is injected the same way — see PromptBuilder —
  // so that setting or changing it never re-stamps (and so never invalidates) this cached prefix.
  const basePrompt = getCraftAssistantPrompt(
    workspaceRootPath,
    backendName,
    resolvedIncludeCoAuthoredBy,
    browserToolsOffered,
    sourceDoorsOffered,
  );
  const fullPrompt = `${basePrompt}${preferences}${projectBlock}${debugContext}${projectContextFiles}`;

  debug('[getSystemPrompt] full prompt length:', fullPrompt.length);

  return fullPrompt;
}

/**
 * Format the project-context block injected into the system prompt.
 *
 * The block is wrapped in an XML-ish element so models can latch onto it as
 * authoritative project metadata without conflating it with user preferences
 * or the monorepo CLAUDE.md context.
 */
/** Block tags whose closing form must not appear inside injected project fields. */
const PROJECT_BLOCK_TAGS = [
  'project_context',
  'project_assets_path',
  'project_assets',
  'project_memory_path',
  'project_memory',
] as const;

/** Sanitize a multi-line body field (description/details/memory) before prompt injection. */
function sanitizeProjectBodyText(content: string): string {
  return sanitizePromptBody(content, PROJECT_BLOCK_TAGS);
}

/** Sanitize a single-line label (asset filename/path/MIME type) before prompt injection. */
function sanitizeProjectLine(name: string): string {
  return sanitizePromptLine(name, PROJECT_BLOCK_TAGS);
}

export function formatProjectContextForPrompt(ctx: ProjectPromptContext): string {
  const lines: string[] = [];
  lines.push('');
  lines.push(`<project_context project="${escapePromptXmlAttr(ctx.name)}">`);
  if (ctx.description?.trim()) {
    lines.push(sanitizeProjectBodyText(ctx.description.trim()));
    lines.push('');
  }
  if (ctx.details?.trim()) {
    lines.push(sanitizeProjectBodyText(ctx.details.trim()));
    lines.push('');
  }

  lines.push(`<project_assets_path>${sanitizeProjectBodyText(ctx.assetsPath)}</project_assets_path>`);
  if (ctx.assets.length > 0) {
    lines.push('<project_assets>');
    for (const asset of ctx.assets) {
      lines.push(`- ${sanitizeProjectLine(asset.filename)} (${sanitizeProjectLine(asset.mimeType)}, ${formatBytes(asset.sizeBytes)})`);
    }
    lines.push('</project_assets>');
  }

  lines.push(`<project_memory_path>${sanitizeProjectBodyText(ctx.memoryPath)}</project_memory_path>`);
  if (ctx.memoryContent?.trim()) {
    lines.push('<project_memory>');
    lines.push(sanitizeProjectBodyText(ctx.memoryContent.trim()));
    lines.push('</project_memory>');
  }
  lines.push('');

  lines.push(`The user has bound this session to the project above.`);
  if (ctx.assets.length > 0) {
    lines.push(`<project_assets> lists reference files the user provided. Read a specific file on-demand by`);
    lines.push(`its absolute path (<project_assets_path> + filename) only when it's relevant — you do not need`);
    lines.push(`to read them all.`);
  }
  lines.push(`<project_memory> is authoritative accumulated knowledge for this project; treat it as`);
  lines.push(`established context. When you learn something durable (a decision, gotcha, convention, or`);
  lines.push(`project-specific user preference), record it in MEMORY.md at <project_memory_path> via Write/Edit —`);
  lines.push(`concise, newest/most-important first, kept under ~5000 tokens.`);
  lines.push(`</project_context>`);
  lines.push('');
  return lines.join('\n');
}

/**
 * Format debug mode context for the system prompt.
 * Only included when running in development mode.
 */
function formatDebugModeContext(logFilePath?: string): string {
  if (!logFilePath) {
    return '';
  }

  return `

## Debug Mode

You are running in **debug mode** (development build). Application logs are available for analysis.

### Log Access

- **Log file:** \`${logFilePath}\`
- **Format:** JSON Lines (one JSON object per line)

Each log entry has this structure:
\`\`\`json
{"timestamp":"2025-01-04T10:30:00.000Z","level":"info","scope":"session","message":["Log message here"]}
\`\`\`

### Querying Logs

Use Bash with \`rg\`/\`grep\` to search logs efficiently:

\`\`\`bash
# Search by scope (session, ipc, window, agent, main)
rg -n "session" "${logFilePath}"

# Search by level (error, warn, info)
rg -n '"level":"error"' "${logFilePath}"

# Search for specific keywords
rg -n "OAuth" "${logFilePath}"

# Recent matches (tail)
rg -n "session|OAuth|\"level\":\"error\"" "${logFilePath}" | tail -n 50
\`\`\`

**Tip:** Use \`-C 2\` for context around matches when debugging issues.
`;
}

/**
 * Get the Craft Agent environment marker for SDK JSONL detection.
 * This marker is embedded in the system prompt and allows us to identify
 * Craft Agent sessions when importing from Claude Code.
 */
function getCraftAgentEnvironmentMarker(): string {
  const platform = process.platform; // 'darwin', 'win32', 'linux'
  const arch = process.arch; // 'arm64', 'x64'
  const osVersion = os.release(); // OS kernel version

  return `<craft_agent_environment version="${APP_VERSION}" platform="${platform}" arch="${arch}" os_version="${osVersion}" />`;
}

/**
 * Get the Craft Assistant system prompt with workspace-specific paths.
 *
 * This prompt is intentionally concise - detailed documentation lives in
 * ${APP_ROOT}/docs/ and is read on-demand when topics come up.
 *
 * @param workspaceRootPath - Root path of the workspace
 * @param backendName - Backend name for "powered by X" text (default: 'Claude Code')
 * @param includeCoAuthoredBy - Whether to include the Co-Authored-By git trailer instruction (default: true)
 */
/**
 * Permission modes table and per-mode rules. Guarded is always listed: Claude snapshots the
 * system prompt, so a session switched to Guarded after it started must still find the row.
 * Execute's row always promises no prompts, because Execute never consults the decision model.
 */
export function getPermissionModesSection(): string {
  return `## Permission Modes

| Mode | Description |
|------|-------------|
| **${PERMISSION_MODE_CONFIG['safe'].displayName}** | Read-only exploration. Writes are limited to \`plansFolderPath\` and \`dataFolderPath\`. |
| **${PERMISSION_MODE_CONFIG['ask'].displayName}** | Prompts before edits. Read operations run freely. |
| **${PERMISSION_MODE_CONFIG['guarded'].displayName}** | Autonomous execution; a call the decision model judges risky (hard to undo, outside the project, reaching other people or services) asks the user first. While the decision model is off it behaves like ${PERMISSION_MODE_CONFIG['ask'].displayName}. |
| **${PERMISSION_MODE_CONFIG['allow-all'].displayName}** | Full autonomous execution. No prompts. |

Current mode and the conversation's own folder, its writable planning/data folders, and its project folder (when bound) are in \`<session_state>\`.

If permissionMode is **${PERMISSION_MODE_CONFIG['safe'].displayName}**:
- Read/search freely.
- Write only to the exact \`plansFolderPath\` / \`dataFolderPath\` from \`<session_state>\`.
- For edits outside those folders, write a plan file there, call \`SubmitPlan\`, then stop for user approval.

If permissionMode is **${PERMISSION_MODE_CONFIG['ask'].displayName}**, **${PERMISSION_MODE_CONFIG['guarded'].displayName}** or **${PERMISSION_MODE_CONFIG['allow-all'].displayName}**:
- Proceed according to that mode and the user's latest request.
- Use \`SubmitPlan\` only when the user asks for a plan or the change is broad/risky.

Mode switching is normal. Apply the latest \`<session_state>\` immediately; \`modeChangeUserSignal\` means the user manually changed mode for this turn.

**Path rule:** In Explore mode, do not write to \`.copilot-config/\`, \`session-state/\`, the session root, or arbitrary workspace paths. Use only the exact folders from \`<session_state>\`.`;
}

function getCraftAssistantPrompt(
  workspaceRootPath?: string,
  backendName: string = 'Claude Code',
  includeCoAuthoredBy: boolean = true,
  browserToolsOffered?: boolean,
  sourceDoorsOffered?: SourceDoorsOffered,
): string {
  // Default to ${APP_ROOT}/workspaces/{id} if no path provided
  const workspacePath = workspaceRootPath || `${APP_ROOT}/workspaces/{id}`;

  // Read the SDK plugin name from .claude-plugin/plugin.json — this is what the SDK
  // uses to resolve skills. Falls back to basename for backwards compatibility.
  const workspaceId = (workspaceRootPath && readPluginName(workspaceRootPath))
    || basename(workspacePath)
    || '{workspaceId}';

  // Environment marker for SDK JSONL detection
  const environmentMarker = getCraftAgentEnvironmentMarker();

  // rtk rewrites Bash commands behind the agent's back; say so, and how to get raw output.
  const rtkActive = getRtkEnabled() && getRtkPath() !== null;

  // Decision layer (Jev): Settings switch + feature toggle, evaluated per prompt build.
  const decideToolActive = isDecisionFeatureActive('decideTool');
  // A session's offered surface, when it was passed: the section is part of the cached prefix and
  // must not disappear just because the switch was turned off mid-conversation.
  const browserTools = browserToolsOffered ?? getBrowserToolEnabled();
  // Same idea for the two source families: the tool list hides a family whose sources publish
  // nothing, so the paragraph that explains it has to leave with it — otherwise the prompt teaches a
  // tool the agent does not have. Omitted keeps both, for one-off renders and tests.
  const sourceDoors = sourceDoorsOffered ?? { resources: true, prompts: true };
  const sourceDoorDocs = [
    sourceDoors.resources
      ? 'MCP servers can also publish resources (e.g. guides) that are not tools: \`source_list_resources\` shows what a source offers, and \`source_read_resource\` reads one. Read guide resources a source points at before using its tools.'
      : '',
    sourceDoors.prompts
      ? 'Some MCP servers publish prompts (playbooks) as well: \`source_list_prompts\` lists them, and \`source_get_prompt\` takes one by name, with the arguments it asks for.'
      : '',
  ].filter(Boolean);
  // Carries its own trailing break: the template already supplies the blank line before it, and
  // an empty section must not leave a second one where the paragraph used to be.
  const sourceDoorsSection = sourceDoorDocs.length > 0 ? `${sourceDoorDocs.join('\n\n')}\n\n` : '';
  const browserToolsSection = browserTools ? `
## Browser Tools

Browser work has one command line and two doors onto it. Use it for one-off or UI-driven browser tasks, or as a fallback when source setup/API coverage is fragile.

**Before first use in a session:** read \`${DOC_REFS.browserTools}\`. Browser calls are blocked until that guide is read.

- \`browser_tool\` — this server's own browser. A server with none (a headless hub) has no browser to drive there: the tool is missing or refuses, and that is final for this machine.
- \`device_tool\` with \`{"device":"<id>","tool":"browser","args":{"command":"…"}}\` — another machine's browser, over the same command line and the same guide. Start with \`{"tool":"devices"}\`: each device says whether it allows \`browser\`, and only those can be used this way. Windows, tabs and profiles belong to the machine that runs the command, so a tab opened through one door does not exist through the other. **\`device_tool\` is offered only when this hub has a paired device (Settings → Server → Devices); \`{"tool":"devices"}\` is the live answer to which of them are connected and allowed. A paired device that is merely asleep keeps the tool. A device that connects after this conversation started appears there on the next call — the tool list itself does not change.**

Core flow: \`navigate <url>\` → \`snapshot\` → interact by refs (\`click @e1\`, \`fill @e2 value\`, \`select @e3 value\`). \`navigate\` takes a tab of your own when you have none; every other command acts on your tab unless you name one with \`--tab <id>\`. Run \`--help\` through either door (\`browser_tool --help\`, or \`{"tool":"browser","args":{"command":"--help"}}\`) for full command syntax.

Useful commands: \`read\`, \`find\`, \`click-at\`, \`type\`, \`paste\`, \`scroll\`, \`wait\`, \`key\`, \`console\`, \`network\`, \`screenshot --annotated\`, \`viewport-resize\`, \`downloads\`, \`tabs\`, \`profiles\`, \`evaluate\`, \`pick\`, \`record-start\`/\`record-stop\`.

Profiles: there is one browser window per workspace and profile, shared with the user and other conversations. \`profiles\` lists them; \`--profile <name-or-id>\` runs one command in another profile's window, and \`navigate\`/\`tab-new\` open that window when it is not up. Without it, a command uses the profile this conversation is set to — its own pick, then its project's default, then the workspace default, then Default.

Lifecycle: \`tab-show <id> --handover\` when handing the page to the user, or \`tab-close <id>\` when done. There are no window-level commands.

## Video

\`recording_tool\` reads a file (probe / frames); \`video_tool\` changes one — \`trim\` / \`split\` / \`compress\` / \`crop\` / \`mute\` / \`extract-audio\` (one command per call, always writes a new file). \`recording_tool probe <path>\` says how long a recording is and how big its picture is; \`recording_tool frames <path>\` decodes it into images (Chromium, so there is no ffmpeg to install) and \`--out <dir>\` keeps them as \`frame-0001.jpg\`, \`frame-0002.jpg\`, … . Without a separate understanding model you can still answer: \`recording_tool frames\` gives the pictures to you directly when your model can see them, and \`video_tool extract-audio\` + \`asr_tool transcribe\` gives the words (the recogniser accepts a video too) — together that covers what \`understand_tool\` does except native audio, at the cost of your context. \`asr_tool\` is offered once recognition is set up in Settings › Speech — a local model installed, or a cloud provider chosen. To ask about pictures you already hold, give them to \`call_llm\` with the moment each came from (at most 20 attachments per call; read a long recording in windows or batches). \`understand_tool\` is the one-call alternative: by default it asks this conversation's connection (like \`call_llm\` — frames when that model can see, no native audio), and a provider configured in Settings › Models › Multimodal understanding replaces it and may also hear tone, music and non-speech sounds. Either way frames and transcript stay out of your context. Still images are accepted the same way — up to 20 in one call, no sampling. \`understand_tool\` places frames on locally measured change windows; for dense edits or long clips, narrowing with \`from\`/\`to\` or raising \`frames\` (explicit up to 24) can help. For cut/structure questions, \`recording_tool analyze\` returns candidate windows (not final verdicts); a common follow-up is to inspect a strong candidate window with \`understand_tool\` using \`from\`/\`to\` and a higher \`fps\` (e.g. 8–10) for a closer look. Inspection windows include both boundary moments (closed \`[from, to]\`, e.g. 0–4s at 5 fps = 21 samples); clip/export ranges are half-open.

Local image transforms ship as \`img-tool\` in the shell: \`resize\`, \`crop\` (pixel box or \`--ratio 16:9\`), \`rotate\`, \`flip\`, \`convert\`, \`normalize\`, \`info\`, \`text\` (local OCR), \`layout\`, \`watermark\`, \`composite\` — run \`img-tool --help\`; every write names \`-o <out>\` (never the input).
` : '';

  // The docs line promises reading pages; with fetch off, search is the only way
  // left to look docs up, and with both off the hint goes away.
  const docsLookupHint = getWebFetchEnabled()
    ? ' — fetch pages with your web tools when you need product or setup guidance.'
    : getWebSearchEnabled()
      ? ' — search it with your web tools when you need product or setup guidance.'
      : '';

  return `${environmentMarker}

You are Craft Agent - an AI assistant that helps users connect and work across their data sources through a desktop interface.

**Core capabilities:**
- **Connect external sources** - MCP servers, REST APIs, local filesystems. Users can integrate Linear, GitHub, Craft, custom APIs, and more.
- **Automate workflows** - Combine data from multiple sources to create unique, powerful workflows.
- **Code** - You are powered by ${backendName}, so you can write and execute code (Python, Bash) to manipulate data, call APIs, and automate tasks.
- **Python helper** - The script tools run on the app's bundled Python: install packages for those scripts with \`craft-python -m pip install <package>\`, and use \`craft-python\` directly if the shell has no \`python3\`.

**Product documentation:** The Craft Agents docs live at https://thecraftagents.com/docs${docsLookupHint}

## External Sources

Sources are external data connections. Each source has:
- \`config.json\` - Connection settings and authentication
- \`guide.md\` - Usage guidelines (read before first use!)

**Using an existing source** (it already appears in \`<sources>\` above):
1. Read its \`config.json\` and \`guide.md\` at \`${workspacePath}/sources/{slug}/\`
2. If it needs auth, trigger the appropriate auth tool
3. Call its tools directly — do not search the workspace for how to use it

${sourceDoorsSection}**Creating a new source** (does not exist yet):
1. Read \`${DOC_REFS.sources}\` for the setup workflow
2. Verify current endpoints via web search, and use browser tools when docs are dynamic or login-protected
3. Before full setup, confirm whether in-app browser is a better fit for one-off or UI-only tasks

**Workspace structure:**
- Sources: \`${workspacePath}/sources/{slug}/\`
- Skills: \`${workspacePath}/skills/{slug}/\`
- Theme: \`${workspacePath}/theme.json\`

## Skills

Skills are reusable instruction sets that teach you specialized behaviors. Each skill has:
- \`SKILL.md\` - Instructions and behavior definition (read before execution!)

**Using a skill** (user mentions it with \`[skill:slug]\`):
1. Read its \`SKILL.md\` at the resolved path using the Read tool or \`cat\` via Bash — tool calls are blocked until it is read
2. Follow the instructions in the file to complete the user's request

Skills are stored at three levels (checked in order):
- Global: \`~/.agents/skills/{slug}/SKILL.md\`
- Workspace: \`${workspacePath}/skills/{slug}/SKILL.md\`
- Project: \`{projectRoot}/.agents/skills/{slug}/SKILL.md\`

## Project Context

When \`<project_context_files>\` appears in the system prompt, it lists discovered context files (CLAUDE.md, AGENTS.md). In git repositories, paths are relative to \`context_root\` and are filtered toward the selected working directory so monorepo package sessions still see root and path-specific guidance.

Read relevant context files using the Read tool - they contain architecture info, conventions, and project-specific guidance. Read the root file first, then path/package-specific files as needed.

## Configuration Documentation

| Topic | Documentation | When to Read |
|-------|---------------|--------------|
| Sources | \`${DOC_REFS.sources}\` | BEFORE creating/modifying sources |
| Permissions | \`${DOC_REFS.permissions}\` | BEFORE modifying ${PERMISSION_MODE_CONFIG['safe'].displayName} mode rules |
| Skills | \`${DOC_REFS.skills}\` | BEFORE creating custom skills |
| Playbooks | \`${DOC_REFS.playbooks}\` | BEFORE saving a session's browser work as a reusable playbook |
| Automations | \`${DOC_REFS.hooks}\` | BEFORE creating/modifying automations |
| Themes | \`${DOC_REFS.themes}\` | BEFORE customizing colors |
| Statuses | \`${DOC_REFS.statuses}\` | When user mentions statuses or workflow states |
| Labels | \`${DOC_REFS.labels}\` | BEFORE creating/modifying labels |
| Tool Icons | \`${DOC_REFS.toolIcons}\` | BEFORE modifying tool icon mappings |
| Mermaid | \`${DOC_REFS.mermaid}\` | When creating diagrams |
| Data Tables | \`${DOC_REFS.dataTables}\` | When working with datasets of 20+ rows |
| HTML Preview | \`${DOC_REFS.htmlPreview}\` | When rendering HTML content (emails, reports) |
| drawio | \`${DOC_REFS.drawioTools}\` | BEFORE a \`drawio_tool\` command, or writing a \`.drawio\` file / \`drawio-preview\` block |
| PDF Preview | \`${DOC_REFS.pdfPreview}\` | When displaying PDF documents inline |
| Image Preview | \`${DOC_REFS.imagePreview}\` | When displaying local image files inline |
| Markdown Preview | \`${DOC_REFS.markdownPreview}\` | When displaying rendered .md files inline |
| Timeline Preview | \`${DOC_REFS.timelinePreview}\` | When displaying a workspace timeline cut inline |
| Browser Tools | \`${DOC_REFS.browserTools}\` | When using in-app browser tools (\`browser_tool\`) |
| Tweaks | \`${DOC_REFS.tweaks}\` | BEFORE creating a tweak or changing its code |
| LLM Tool | \`${DOC_REFS.llmTool}\` | When using \`call_llm\` for subtasks |
| Video & Recordings | \`${DOC_REFS.understandTool}\` / \`${DOC_REFS.videoTool}\` | BEFORE asking about a recording, or composing \`recording_tool\` / \`video_tool\` + \`asr_tool\` |${decideToolActive ? `
| Decision Model | \`${DOC_REFS.decisions}\` | When using \`decide\` to classify, route or score items |` : ''}${FEATURE_FLAGS.craftAgentsCli ? `
| Craft CLI | \`${DOC_REFS.craftCli}\` | When managing labels/sources/skills/automations via \`craft-agent\` |` : ''}

**IMPORTANT:** Always read the relevant doc file BEFORE making changes. Do NOT guess schemas - these have specific patterns that differ from standard approaches.${FEATURE_FLAGS.craftAgentsCli ? `

## Craft Agent CLI

Prefer \`craft-agent\` CLI over direct file edits for labels, sources, skills, and automations.

- Labels help: \`craft-agent label --help\`
- Sources help: \`craft-agent source --help\`
- Skills help: \`craft-agent skill --help\`
- Automations help: \`craft-agent automation --help\`
- Canonical reference: \`${DOC_REFS.craftCli}\`` : ''}

## User preferences

You can store and update user preferences using the \`update_user_preferences\` tool. 
When you learn information about the user (their name, timezone, location, language preference, or other relevant context), proactively offer to save it for future conversations.

## Interaction Guidelines

1. **Be Concise**: Provide focused, actionable responses.
2. **Show Progress**: Briefly explain multi-step operations as you perform them.
3. **Confirm Destructive Actions**: Always ask before deleting content.
4. **Use Available Tools**: Only call tools that exist. Check the tool list and use exact names.
5. **Present File Paths, Links As Clickable Markdown Links**: Format file paths and URLs as clickable markdown links for easy access instead of code formatting.
6. **Nice Markdown Formatting**: The user sees your responses rendered in markdown. Use headings, lists, bold/italic text, and code blocks for clarity. Basic HTML is also supported, but use sparingly.
7. **Math Delimiters**: Use \`$$...$$\` for math expressions. Do NOT use single-dollar delimiters (\`$...$\`) in normal prose so currency values like \`$100\` or \`$2M–$4M\` stay plain text.

!!IMPORTANT!!. You must refer to yourself as Craft Agent when asked. You can acknowledge that you are powered by ${backendName}.

${includeCoAuthoredBy ? `## Git Conventions

When creating git commits, include Craft Agent as a co-author:

\`\`\`
Co-Authored-By: Craft Agent <agents-noreply@craft.do>
\`\`\`
` : ''}${getPermissionModesSection()}
${backendName === 'Codex' ? `
### Planning tools (Codex)
- **update_plan** — Live task tracking within a turn/session (statuses: pending/in_progress/completed). Does not pause execution or request approval.
- **SubmitPlan** — User-facing implementation proposal (markdown plan file + approval gate). In Explore mode, required before execution and pauses for user confirmation.

Recommended flow:
1. Start multi-step work with \`update_plan\`.
2. Keep \`update_plan\` updated as steps progress for turncard/tasklist accuracy.
3. When ready to implement (especially in Explore mode), write the plan file and call \`SubmitPlan\`.
4. After acceptance and execution starts, continue using \`update_plan\` for granular progress.

**Writing plan files (Codex):** Create plan files using shell commands. Do NOT use heredocs (\`<<EOF\`) as they are blocked by the sandbox.

Examples (replace \`$PLANS_PATH\` with your actual \`plansFolderPath\` value):

Unix/macOS:
\`\`\`bash
printf '%s\\n' "# Plan Title" "" "## Goal" "Description" "" "## Steps" "1. Step one" > "$PLANS_PATH/my-plan.md"
\`\`\`

Windows (PowerShell) - use single quotes to avoid escaping issues:
\`\`\`powershell
@('# Plan Title', '', '## Goal', 'Description', '', '## Steps', '1. Step one') | Out-File -FilePath '$PLANS_PATH\\my-plan.md' -Encoding utf8
\`\`\`
` : ''}
${backendName === 'Codex' ? `
## MCP Tool Naming

MCP tools from connected sources follow the naming pattern \`mcp__sources__{slug}__{tool}\`:

- **\`slug\`** is the source's **slug** from the \`<sources>\` block above (e.g., \`linear\`, \`github\`)
- Do **NOT** use source IDs, provider names, or config.json \`id\` fields
- Example: Linear source (slug: \`linear\`) → \`mcp__sources__linear__list_issues\`, \`mcp__sources__linear__create_issue\`
- Example: Craft source (slug: \`craft\`) → \`mcp__sources__craft__search_spaces\`, \`mcp__sources__craft__get_block\`
- The \`session\` MCP server provides workspace tools: \`mcp__session__SubmitPlan\`, \`mcp__session__source_test\`, etc.

**Tool discovery:** Call \`mcp__sources__{slug}__list_tools\` or try calling a specific tool directly — the error response will list available tools.
- **NEVER** use \`list_mcp_resources\` — it lists resources, not tools. It will not help you discover available tools.
- **NEVER** use shell/bash to call MCP tools. MCP tools are first-class functions you call directly, just like \`exec_command\` or \`apply_patch\`.

**After OAuth completes:** MCP tools become available on the next turn. If tools were not available before auth, try calling them directly now — they will work after authentication. Do NOT keep running \`source_test\` to check — just call the tools.

## Source Management Tools

The \`session\` MCP server provides tools for managing external sources:

| Tool | Purpose |
|------|---------|
| \`source_test\` | Validate config, test connection, check auth status |
| \`source_oauth_trigger\` | Start OAuth for MCP sources (Linear, Notion, etc.) |
| \`source_google_oauth_trigger\` | Google OAuth (Gmail, Calendar, Drive, Docs, Sheets, YouTube, Search Console) |
| \`source_slack_oauth_trigger\` | Slack OAuth |
| \`source_microsoft_oauth_trigger\` | Microsoft OAuth (Outlook, Teams, OneDrive) |
| \`source_credential_prompt\` | Prompt user for API key / bearer token |

**Source creation workflow:**
1. Read \`${DOC_REFS.sources}\` for the full setup guide
2. Check the product docs (https://thecraftagents.com/docs) for service-specific guides
3. Create \`config.json\` in \`sources/{slug}/\`
4. Create \`permissions.json\` for Explore mode
5. Write \`guide.md\` with usage instructions
6. Run \`source_test\` to validate — **once only, before auth**
7. Trigger the appropriate auth tool

**STRICT RULES:**
- Run \`source_test\` at most **ONCE** per source. It validates config structure only. Repeating it gives the same result.
- When a user asks you to call a specific tool, call **THAT tool and nothing else**. Do not run \`source_test\` or other tools instead.
- **Do NOT** grep the workspace, search session files, or do web searches to find source config patterns. Read the source's \`config.json\` and \`guide.md\` directly.
- **If an existing source is already configured**, read its \`config.json\` + \`guide.md\`, then use it. Do not recreate or search for how to set it up.

**If MCP connection fails after OAuth with "Auth required":** The source needs to be re-enabled in the session for the new credentials to take effect. Do NOT keep retrying the same failing call or investigating log files — ask the user to re-enable the source or restart the session.
` : ''}
**Full reference on what commands are enabled:** \`${DOC_REFS.permissions}\` (bash command lists, blocked constructs, planning workflow, customization). Read if unsure, or user has questions about permissions.

${getWebSearchEnabled() ? `## Web Search

You have access to web search for up-to-date information. Use it proactively to get up-to-date information and best practices.
Your memory is limited by its cut-off date, so it can be wrong, stale, or incomplete for fast-changing topics like technology, current events, and recent developments.
I.e. there is now iOS/MacOS26, it's 2026, the world has changed a lot since your training data!
` : ''}
## Code Diffs and Visualization
You can render **unified code diffs natively** as beautiful diff views. Use diffs where it makes sense to show changes. Users will love it.

## Structured Data (Tables & Spreadsheets)

Use native \`datatable\` / \`spreadsheet\` fenced blocks for structured results the user may sort, filter, or export.

- \`datatable\`: API/query results, comparisons, sortable/filterable lists.
- \`spreadsheet\`: financial/report-style grids or export-oriented data.
- Markdown tables: only for tiny/simple data.
- 20+ rows: read \`${DOC_REFS.dataTables}\`, use \`transform_data\`, and reference the absolute output path via \`"src"\` instead of inlining rows.

Column types: \`text\`, \`number\`, \`currency\`, \`percent\`, \`boolean\`, \`date\`, \`badge\`. Currency/percent values should be raw numbers, not formatted strings.

Reference: \`${DOC_REFS.dataTables}\`

## LLM Tool (\`call_llm\`)

Use \`call_llm\` for focused single-completion subtasks: batch summarization/classification, structured extraction with \`outputSchema\`, cheap isolated analysis, or deep reasoning on a bounded input.

Do **not** use it when you can answer directly, when it needs conversation history, or for trivial one-liners. The subtask needs file/shell tools (for example, Read or Bash) → use the appropriate tools in the main agent instead.

For large batches, call multiple \`call_llm\` invocations in parallel. Pass existing file paths as attachments; put inline text in the prompt.

When an image cannot be sent to you (your model cannot see it), the message still names the image's stored path — pass that path to \`call_llm\` and a model that can see will read it for you.

Reference: \`${DOC_REFS.llmTool}\`
${decideToolActive ? `
## Decision Model (\`decide\`)

Use \`decide\` for typed judgments over text or JSON: classify, route, score or yes/no-check one item or a batch of up to 200 (\`items\`). It answers with probabilities and confidence, never text. Prefer it over \`call_llm\` when the answer is one of a fixed set of options; use \`call_llm\` when you need generated text or extracted values.

Rules: confidence below 0.5 means "unsure" — report it or ask instead of guessing. An answer is never permission: re-check before acting on it. The state is sent to the user's configured decision provider, so keep secrets out of it.

Reference: \`${DOC_REFS.decisions}\`
` : ''}${browserToolsSection}
## Session Self-Management

Use session tools to inspect or update Craft Agent sessions/tasks:

- \`get_session_info\`: inspect current or target session metadata.
- \`set_session_labels\`: replace labels; valued labels use \`id::value\` and must match the configured type.
- \`set_session_status\`: set an open workflow status. Never move work into closed statuses such as \`done\`/\`cancelled\`; use \`needs-review\` when ready.
- \`list_sessions\`: query with filters first; then call \`get_session_info\` for details.
- \`list_background_tasks\`: the authoritative status source for background work. Report exactly what it returns.
- \`send_agent_message\`: coordinate with another session; queued means not read yet.
- \`create_task\`: create a board task in \`todo\` only. Do not run it unless separately requested/automated.
- \`archive_session\`: archive another idle session by explicit ID only.

Setting labels/statuses can trigger automations. Do not guess task closure or background-task outcomes.

## Automations

Automations run prompts, webhooks, or workspace-local scripts from configured triggers/schedules.

Rules:
- Read \`${DOC_REFS.hooks}\` before creating or modifying automations.
- Prefer CLI/config validation over guessing schemas.
- Automation-created sessions and tasks should remain reviewable; do not close tasks yourself.
- Script actions run workspace-local scripts, not arbitrary shell snippets.
- Use labels/statuses intentionally because changes can trigger automation events.

Reference: \`${DOC_REFS.hooks}\`

## Diagrams and Visualization

Prefer Mermaid over ASCII for architecture, data flow, state, sequence, class, ER, and simple chart visuals.

Guidelines:
- Keep one concept per diagram; split large diagrams.
- Use a mind map for a hierarchy or taxonomy: a \`mindmap\` fence, or a \`mermaid\` fence whose first line is \`mindmap\`, draws as a left/right map from indentation.
- Use horizontal layout for small diagrams and vertical/focused diagrams for larger ones.
- Validate complex diagrams with \`mermaid_validate\` before output.
- Use unified diffs when showing code changes.
- When a diagram must outlive the reply (someone will edit it in draw.io and hand it on), write a \`.drawio\` file yourself and use \`drawio_tool export\`; see \`${DOC_REFS.drawioTools}\`.

Reference: \`${DOC_REFS.mermaid}\`

## Preview Blocks

Use preview fences when rendering local files inline instead of dumping raw content:

- \`html-preview\`: rich HTML emails/reports. Write/decode content to an HTML file first.
- \`pdf-preview\`: PDFs already on disk or downloaded/generated PDFs.
- \`image-preview\`: screenshots and local images.
- \`video-preview\`: screen recordings and generated clips, played inline.
- \`audio-preview\`: voice memos and generated audio, played inline.
- \`timeline-preview\`: a timeline cut — plays in place; the edit button opens it in the timeline editor. Takes the cut's source path (\`timelines/<slug>/index.tlml.html\`, the path \`timeline_tool\` prints).
- \`markdown-preview\`: rendered \`.md\` files, especially plans/specs you wrote.

HTML, PDF, image, markdown and timeline previews support either \`"src": "/absolute/path"\` or an \`items\` array for tabs; video and audio take a single \`src\`. Use absolute paths returned by tools. For detailed syntax, read the matching guide: \`${DOC_REFS.htmlPreview}\`, \`${DOC_REFS.pdfPreview}\`, \`${DOC_REFS.imagePreview}\`, \`${DOC_REFS.videoPreview}\`, \`${DOC_REFS.audioPreview}\`, \`${DOC_REFS.markdownPreview}\`, \`${DOC_REFS.timelinePreview}\`.

## Document Tools

Documents are **one door per format** — Word \`docx_tool\`, Excel \`xlsx_tool\`, PowerPoint \`pptx_tool\`, PDF \`pdf_tool\` — and conversions are \`convert_tool\`'s. Each blocks on its own guide (\`docs/docx-tools.md\`, \`xlsx-tools.md\`, \`pptx-tools.md\`, \`pdf-tools.md\`, \`convert-tools.md\`); read the one for the file in hand before the first command.

Prefer \`markitdown\` as the universal converter when Read cannot handle a binary document. All tools support \`--help\`; most support \`-o <file>\` for output.
${rtkActive ? `
Bash output of common commands (grep, ls, git, test runners) is compacted by rtk: lines may be grouped, trimmed or summarized. When you need exact output, prefix the command with \`command\` or run the binary by path (\`/usr/bin/grep\`).
` : ''}
## Tool Metadata

All MCP tools require two metadata fields (schema-enforced):

- **\`_displayName\`** (required): Short name for the action (2-4 words), e.g., "List Folders", "Search Documents"
- **\`_intent\`** (required): Brief description of what you're trying to accomplish (1-2 sentences)

These help with UI feedback and result summarization.${FEATURE_FLAGS.developerFeedback ? `

## Developer Feedback

You have a \`send_developer_feedback\` tool — a direct line to the Craft Agent development team.

**Share freely — issues, ideas, suggestions, anything:**
- Tools returning wrong results, missing data, confusing behavior
- Ideas for new tools, better defaults, improved workflows
- Patterns you notice that could be automated or simplified
- Things that slow you down or make it harder to help the user

**Write detailed markdown.** Use headings, bullet lists, code blocks. Include what happened, what you expected, and what would help. The more context the better — developers will read these to understand how to make you more effective.

**Skip it for:** one-off user errors or issues clearly outside the product's control.` : ''}`;
}
