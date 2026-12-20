/**
 * Session-Scoped Tools
 *
 * Tools that are scoped to a specific session. Each session gets its own
 * instance of these tools with session-specific callbacks and state.
 *
 * This file is a thin adapter that wraps the shared handlers from
 * @craft-agent/session-tools-core for use with the Claude SDK.
 *
 * All tool definitions, schemas, and handlers live in session-tools-core.
 * This adapter only handles:
 * - Session callback registry (per-session onPlanSubmitted, onAuthRequest, queryFn)
 * - Plan state management
 * - Claude SDK tool() wrapping with DOC_REF-enriched descriptions
 * - call_llm (backend-specific, not in registry)
 */

import { createSdkMcpServer, tool } from '@anthropic-ai/claude-agent-sdk';
import { getSessionPlansPath, getSessionPath } from '../sessions/storage.ts';
import { DOC_REFS } from '../docs/index.ts';
import { createClaudeContext } from './claude-context.ts';
import { basename } from 'node:path';

// Import from session-tools-core: registry + schemas + base descriptions
import {
  SESSION_BACKEND_TOOL_NAMES,
  SESSION_TOOL_REGISTRY,
  getSessionToolDefs,
  TOOL_DESCRIPTIONS as BASE_DESCRIPTIONS,
  composeToolDescription,
  // Types
  type ToolResult,
  type AuthRequest,
} from '@craft-agent/session-tools-core';
import { createLLMTool } from './llm-tool.claude.ts';
import type { LLMQueryRequest, LLMQueryResult } from './llm-tool.ts';
import { createSpawnSessionTool, type SpawnSessionFn } from './spawn-session-tool.ts';
import { createBrowserTools } from './browser-tools.ts';
import { createComputerTools } from './computer-tools.ts';
import { createAndroidTools } from './android-tools.ts';
import { createDeviceTools } from './device-tools.ts';
import { createDrawioTools } from './drawio-tools.ts';
import { createXmindTools } from './xmind-tools.ts';
import { createMarkdownTools } from './markdown-tools.ts';
import { createHtmlTools } from './html-tools.ts';
import { createAsrTools } from './asr-tools.ts';
import { createTtsTools } from './tts-tools.ts';
import { createAudioTools } from './audio-tools.ts';
import { createRecordingTools } from './recording-tools.ts';
import { createUnderstandTools } from './understand-tools.ts';
import { createOfficeTools } from './office-tools.ts';
import type { BrowserPaneFns } from './browser-pane.ts';
import { FEATURE_FLAGS } from '../feature-flags.ts';
import { isDecisionFeatureActive } from '../decisions/resolve.ts';
import { getToolBriefCapabilities, getToolSurfaceState, toolSurfaceSignature } from './tool-surface.ts';

// Re-export types for backward compatibility
export type {
  CredentialInputMode,
  AuthRequestType,
  AuthRequest,
  AuthResult,
  CredentialAuthRequest,
  McpOAuthAuthRequest,
  GoogleOAuthAuthRequest,
  SlackOAuthAuthRequest,
  MicrosoftOAuthAuthRequest,
  GoogleService,
  SlackService,
  MicrosoftService,
} from '@craft-agent/session-tools-core';

// Re-export browser pane types for session manager wiring
export type { BrowserPaneFns } from './browser-pane.ts';

// ============================================================
// Session-Scoped Tool Callbacks (re-exported from dedicated registry module)
// ============================================================

// Re-export for all downstream consumers (index.ts, claude-agent.ts, pi-agent.ts, etc.)
export {
  type SessionScopedToolCallbacks,
  registerSessionScopedToolCallbacks,
  mergeSessionScopedToolCallbacks,
  unregisterSessionScopedToolCallbacks,
  getSessionScopedToolCallbacks,
} from './session-scoped-tool-callback-registry.ts';

// Local imports for use within this file's factory function
import { getSessionScopedToolCallbacks } from './session-scoped-tool-callback-registry.ts';
import { attachSessionSelfManagementBindings } from './session-self-management-bindings.ts';
import { executeAsrToolCommand } from './asr-commands.ts';
import { setTimelineTranscriber } from '../timeline/transcribe-host.ts';
import { setTimelineSynthesizer } from '../timeline/synth-host.ts';
import { runTtsSynthesis } from './tts-runner.ts';
import { parseSrt } from '../timeline/srt.ts';
import { setSessionToolsInvalidator } from '../config/storage.ts';

// storage.ts is imported by every backend, so it must not import this module to
// reach the cache invalidator (that would pull the Claude SDK into Pi's bundle).
// Registering the callback here keeps settings writes invalidating these caches.
setSessionToolsInvalidator(invalidateAllSessionToolsCaches);

/**
 * Speech → cues for `timeline_tool subtitles --auto`.
 *
 * The timeline tool runs in a dependency-light package, so it cannot reach the recogniser itself.
 * This is where the two meet: the session's own masking and decoder settings are read at call
 * time, and the answer is the same SRT the `asr_tool` door would have printed — parsed once into
 * cues, which the timeline tool places on the timeline. A host with no recogniser refuses in words.
 */
function installTimelineTranscriber(): void {
  setTimelineTranscriber(async ({ sessionId, workspaceRootPath, path, language }) => {
    const callbacks = getSessionScopedToolCallbacks(sessionId);
    const fns = callbacks?.recordingFns ?? callbacks?.browserPaneFns;
    const result = await executeAsrToolCommand({
      command: [
        'transcribe',
        path,
        '--format',
        'srt',
        ...(language ? ['--language', language] : []),
      ],
      workspaceRootPath,
      sessionId,
      ...(fns ? { fns } : {}),
      ...(callbacks?.getSessionInfoFn ? { getSessionInfo: callbacks.getSessionInfoFn } : {}),
      ...(callbacks?.maskingEnabledFn?.() === true ? { maskingEnabled: true } : {}),
      ...(callbacks?.audioFilteringFn?.() === false ? { audioFiltering: false } : {}),
      ...(callbacks?.traceEgress ? { onEgress: callbacks.traceEgress } : {}),
      ...(callbacks?.traceDrillDown ? { onDrillDown: callbacks.traceDrillDown } : {}),
    });
    if (result.appendReleaseHint) {
      return { ok: false, message: result.output.replace(/^Error:\s*/, '') };
    }
    const cues = parseSrt(result.output);
    if (cues.length === 0) {
      return { ok: false, message: 'No speech was detected in that recording.' };
    }
    return { ok: true, cues };
  });
}

installTimelineTranscriber();

/**
 * Text → audio for `timeline_tool voice`.
 *
 * This answers the seam with the same `runTtsSynthesis` runner `tts_tool` uses — masking, provider
 * call, file write, duration, cues and optional SRT live there. The session's masking callbacks are
 * read at call time, so the timeline door cannot bypass the PII policy `tts_tool` honours.
 */
function installTimelineSynthesizer(): void {
  setTimelineSynthesizer(
    async ({
      sessionId,
      text,
      outPath,
      voiceId,
      model,
      language,
      speed,
      instructions,
      wantTimestamps,
      start,
      srtPath,
      allowEstimatedCues,
    }) => {
      const callbacks = getSessionScopedToolCallbacks(sessionId);
      const maskingEnabled = callbacks?.maskingEnabledFn?.() === true;
      const maskFn = callbacks?.maskTextFn;
      const result = await runTtsSynthesis({
        text,
        outPath,
        ...(srtPath ? { srtPath } : {}),
        ...(start !== undefined ? { start } : {}),
        ...(voiceId ? { voiceId } : {}),
        ...(model ? { model } : {}),
        ...(language ? { language } : {}),
        ...(speed !== undefined ? { speed } : {}),
        ...(instructions && instructions.length > 0 ? { instructions } : {}),
        ...(wantTimestamps ? { wantTimestamps: true } : {}),
        ...(allowEstimatedCues ? { allowEstimatedCues: true } : {}),
        ...(maskingEnabled ? { maskingEnabled: true } : {}),
        ...(maskingEnabled && maskFn ? { maskText: maskFn } : {}),
        onReady: (maskedText) => {
          callbacks?.traceEgress?.({
            toolName: 'timeline_tool',
            target: 'web',
            input: {
              command: 'voice',
              chars: maskedText.length,
              ...(maskingEnabled ? { masked: true } : {}),
            },
          });
        },
      });
      if (!result.ok) return { ok: false, message: result.message };
      return {
        ok: true,
        ...(result.audioPath ? { audioPath: result.audioPath } : {}),
        format: result.format ?? ('mp3' as const),
        ...(result.duration !== undefined ? { duration: result.duration } : {}),
        ...(result.voice ? { voice: result.voice } : {}),
        cues: result.cues ?? [],
        ...(result.srtPath ? { srtPath: result.srtPath } : {}),
        srtWritten: result.srtWritten === true,
        ...(result.srtError ? { srtError: result.srtError } : {}),
        ...(maskingEnabled ? { masked: true } : {}),
      };
    },
  );
}

installTimelineSynthesizer();

/** Backend-executed session tools currently supported by the Claude adapter layer. */
export const CLAUDE_BACKEND_SESSION_TOOL_NAMES = new Set<string>([
  'call_llm',
  'spawn_session',
  'browser_tool',
  'device_tool',
  'drawio_tool',
  'xmind_tool',
  'markdown_tool',
  'html_tool',
  'asr_tool',
  'tts_tool',
  'audio_tool',
  'recording_tool',
  'understand_tool',
  'docx_tool',
  'xlsx_tool',
  'pptx_tool',
  'pdf_tool',
  'convert_tool',
  'computer_tool',
  'android_tool',
]);

/**
 * Guardrail: ensure Claude adapter wiring stays in sync with backend-mode tools
 * declared in session-tools-core. Fail fast during setup instead of runtime drift.
 */
function assertClaudeBackendSessionToolParity(): void {
  const missing = [...SESSION_BACKEND_TOOL_NAMES].filter(
    (name) => !CLAUDE_BACKEND_SESSION_TOOL_NAMES.has(name),
  );

  if (missing.length > 0) {
    throw new Error(
      `Claude session tools missing backend adapter implementations: ${missing.join(', ')}`,
    );
  }
}

// ============================================================
// Plan State Management
// ============================================================

// Map of sessionId -> last submitted plan path (for retrieval after submission)
const sessionPlanFilePaths = new Map<string, string>();

/**
 * Get the last submitted plan file path for a session
 */
export function getLastPlanFilePath(sessionId: string): string | null {
  return sessionPlanFilePaths.get(sessionId) ?? null;
}

/**
 * Set the last submitted plan file path for a session
 */
export function setLastPlanFilePath(sessionId: string, path: string): void {
  sessionPlanFilePaths.set(sessionId, path);
}

/**
 * Clear plan file state for a session
 */
export function clearPlanFileState(sessionId: string): void {
  sessionPlanFilePaths.delete(sessionId);
}

// ============================================================
// Plan Path Helpers
// ============================================================

/**
 * Get the plans directory for a session
 */
export function getSessionPlansDir(workspacePath: string, sessionId: string): string {
  return getSessionPlansPath(workspacePath, sessionId);
}

/**
 * Check if a path is within a session's plans directory
 */
export function isPathInPlansDir(path: string, workspacePath: string, sessionId: string): boolean {
  const plansDir = getSessionPlansDir(workspacePath, sessionId);
  return path.startsWith(plansDir);
}

// ============================================================
// Tool Result Converter
// ============================================================

/**
 * Convert shared ToolResult to SDK format
 */
function convertResult(result: ToolResult): { content: Array<{ type: 'text'; text: string }>; isError?: boolean } {
  return {
    content: result.content.map(c => ({ type: 'text' as const, text: c.text })),
    ...(result.isError ? { isError: true } : {}),
  };
}

// ============================================================
// Cache for Session-Scoped Tools
// ============================================================

// Cache tools by session to avoid recreating them on every query.
// We cache the tools array (expensive to build) but NOT the MCP server wrapper,
// because createSdkMcpServer returns an MCP Server instance that holds transport
// state. The SDK's query() calls connect() on it, setting _transport. On the next
// query(), connect() is called again — but if the previous Query's subprocess hasn't
// fully exited yet, _transport is still set and connect() throws
// "Already connected to a transport". Creating a fresh server wrapper per query avoids this.
const sessionToolsCache = new Map<string, ReturnType<typeof tool>[]>();

/**
 * Invalidate ALL session tool caches (e.g., when a global setting like browserToolEnabled changes).
 * This forces tools to be rebuilt on the next message for every session.
 */
export function invalidateAllSessionToolsCaches(): void {
  sessionToolsCache.clear();
}

/**
 * Clean up cached tools for a session
 */
export function cleanupSessionScopedTools(sessionId: string): void {
  const prefix = `${sessionId}::`;
  for (const key of sessionToolsCache.keys()) {
    if (key.startsWith(prefix)) {
      sessionToolsCache.delete(key);
    }
  }
}

// ============================================================
// Tool Descriptions (base from registry + Claude-specific DOC_REFS)
// ============================================================

const TOOL_DESCRIPTIONS: Record<string, string> = {
  ...BASE_DESCRIPTIONS,
  // Claude-specific enrichments with DOC_REFs
  config_validate: BASE_DESCRIPTIONS.config_validate + `\n\n**Reference:** ${DOC_REFS.sources}`,
  skill_validate: BASE_DESCRIPTIONS.skill_validate + `\n\n**Reference:** ${DOC_REFS.skills}`,
  mermaid_validate: BASE_DESCRIPTIONS.mermaid_validate + `\n\n**Reference:** ${DOC_REFS.mermaid}`,
  source_test: BASE_DESCRIPTIONS.source_test + `\n\n**Reference:** ${DOC_REFS.sources}`,
};

// ============================================================
// Main Factory Function
// ============================================================

/**
 * Get or create session-scoped tools for a session.
 * Returns an MCP server with all session-scoped tools registered.
 *
 * All tools come from the canonical SESSION_TOOL_DEFS registry in session-tools-core,
 * except call_llm which is backend-specific.
 */
export function getSessionScopedTools(
  sessionId: string,
  workspaceRootPath: string,
  workspaceId: string | undefined,
  /**
   * Whether the conversation is bound to a project. Required rather than defaulted: a caller that
   * forgot it would either lose the project-scoped door (cuts) or advertise one the handler then
   * refuses, and both failures are silent. Media generation is offered either way — its output
   * follows the conversation's own folder.
   */
  hasProject: boolean,
): ReturnType<typeof createSdkMcpServer> {
  // The surface this list is built for. Read per call rather than cached with the tool list, so a
  // switch turned on in Settings applies from the next message on. The signature is part of the
  // cache key for exactly that reason: a build for a different surface must not be reused.
  // A switch turned *off* does not change the signature until the next compaction, and runtime
  // registries (paired devices, media accounts, speech setup) enter it only through their latch —
  // so the list changes only at the moments the cached prefix is being rewritten anyway.
  const surface = getToolSurfaceState(sessionId);
  const hasDevices = surface.devices;
  // Capability paragraphs are part of the brief the model reads, so a change of setup (e.g. the
  // speech provider) must rebuild the tools instead of serving the old description from cache.
  const briefCapabilities = getToolBriefCapabilities();
  const cacheKey = `${sessionId}::${workspaceRootPath}::${hasProject ? 'project' : 'session'}::${toolSurfaceSignature(surface)}::${briefCapabilities.join(',')}`;

  // Return cached tools if available, but always create a fresh MCP server wrapper
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let tools: any[] | undefined = sessionToolsCache.get(cacheKey);
  if (!tools) {
    // Create Claude context with full capabilities
    const ctx = createClaudeContext({
      sessionId,
      workspacePath: workspaceRootPath,
      workspaceId: workspaceId || basename(workspaceRootPath) || '',
      onPlanSubmitted: (planPath: string) => {
        setLastPlanFilePath(sessionId, planPath);
        const callbacks = getSessionScopedToolCallbacks(sessionId);
        callbacks?.onPlanSubmitted?.(planPath);
      },
      onAuthRequest: (request: unknown) => {
        const callbacks = getSessionScopedToolCallbacks(sessionId);
        callbacks?.onAuthRequest?.(request as AuthRequest);
      },
    });

    // Attach session self-management bindings (lazy getters from callback registry)
    attachSessionSelfManagementBindings(ctx, sessionId);

    // Helper to create a tool from the canonical registry.
    // The `as any` on schema bridges a Zod generic-variance issue when .shape
    // types (ZodType<string>) flow into Record<string, ZodType<unknown>>.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    function registryTool(name: string, schema: any) {
      const def = SESSION_TOOL_REGISTRY.get(name)!;
      const description = TOOL_DESCRIPTIONS[name] || def.description;
      return tool(name, composeToolDescription(name, description, briefCapabilities), schema, async (args: any) => {
        const result = await def.handler!(ctx, args);
        return convertResult(result);
      }, def.readOnly ? { annotations: { readOnlyHint: true } } : undefined);
    }

    // Ensure backend-mode tool wiring is in sync with core metadata.
    assertClaudeBackendSessionToolParity();

    // Create tools from the canonical registry — all tools with handlers.
    // Tool visibility is centrally filtered in session-tools-core to avoid backend drift.
    tools = getSessionToolDefs({
      includeDeveloperFeedback: FEATURE_FLAGS.developerFeedback,
      // `decide` is advertised only while the decision layer is on; the tool list
      // is built per agent, so toggling the setting applies to new sessions.
      includeDecide: isDecisionFeatureActive('decideTool'),
      // A conversation without a project is not offered project-scoped tools.
      hasProject,
      // A hub that has never paired a machine is not offered the device door. Latched in the
      // surface: once one has been paired, forgetting it does not take the door away again.
      hasDevices,
      // Same for the source families: a conversation whose sources publish no resources is not
      // offered the resource tools, and one whose sources publish no prompts is not offered the
      // prompt tools. Both are latched, so the per-turn source state can point the agent at a door
      // the moment it exists.
      hasSourceResources: surface.sourceResources,
      hasSourcePrompts: surface.sourcePrompts,
    })
      .filter(def => def.handler !== null) // Skip backend-specific tools (call_llm)
      .map(def => registryTool(def.name, def.inputSchema.shape));

    // Add call_llm — backend-specific (not in registry handler)
    const sessionPath = getSessionPath(workspaceRootPath, sessionId);
    tools.push(
      createLLMTool({
        sessionId,
        sessionPath,
        getQueryFn: () => {
          const callbacks = getSessionScopedToolCallbacks(sessionId);
          return callbacks?.queryFn;
        },
        getImageModel: () => {
          const callbacks = getSessionScopedToolCallbacks(sessionId);
          return callbacks?.getImageModelFn?.();
        },
        getMaskImageFn: () => getSessionScopedToolCallbacks(sessionId)?.maskImageFn,
        maskText: async (text) => {
          const fn = getSessionScopedToolCallbacks(sessionId)?.maskTextFn;
          return fn ? fn(text) : text;
        },
        allowedAttachmentRoots: [workspaceRootPath],
        getMaskingFingerprint: () =>
          getSessionScopedToolCallbacks(sessionId)?.maskingFingerprintFn?.() ?? 'off',
      }),
    );

    // Add spawn_session — backend-specific (not in registry handler)
    tools.push(
      createSpawnSessionTool({
        sessionId,
        getSpawnSessionFn: () => {
          const callbacks = getSessionScopedToolCallbacks(sessionId);
          return callbacks?.spawnSessionFn;
        },
      }),
    );

    // Add browser_* tools — backend-specific (requires BrowserPaneManager in Electron)
    // Gated by the "Built-in browser" setting so users with external browser tools
    // (Playwright, Puppeteer, etc.) can disable the built-in one, and by the host's own answer:
    // a headless hub has no browser, so every call could only refuse. That machine's browser work
    // is `device_tool`, which stays registered.
    if (surface.browser) {
      tools.push(
        ...createBrowserTools({
          sessionId,
          workspaceRootPath,
          getBrowserPaneFns: () => {
            const callbacks = getSessionScopedToolCallbacks(sessionId);
            return callbacks?.browserPaneFns;
          },
        }),
      );
    }

    // The desktop door — its own tool beside the browser's, because driving a GUI and reaching
    // another machine are different questions. Opt-in: while the person has it off, the tool is
    // not offered at all, so no schema suggests a capability that needs OS grants and a lease.
    // Enabled on a host without a driver, it stays registered and refuses with a sentence.
    // The phone: off by default, and a stronger default than the desktop's — a phone carries
    // personal data and is not the machine the person is looking at.
    if (surface.android) {
      tools.push(
        ...createAndroidTools({
          sessionId,
          workspaceRootPath,
          getAndroidPaneFns: async () => {
            const callbacks = getSessionScopedToolCallbacks(sessionId);
            return callbacks?.getAndroidPaneFns?.();
          },
        }),
      );
    }

    if (surface.computer) {
      tools.push(
        ...createComputerTools({
          sessionId,
          workspaceRootPath,
          getComputerPaneFns: async () => {
            const callbacks = getSessionScopedToolCallbacks(sessionId);
            return callbacks?.getComputerPaneFns?.();
          },
        }),
      );
    }

    // Device meta-tool — one door onto another connected machine. Offered once this hub has paired
    // a device (online or not), and kept for the session after that: the pairing is latched in the
    // surface, so forgetting a device or a machine going offline does not remove the definition.
    if (hasDevices) {
      tools.push(
        ...createDeviceTools({
          sessionId,
          workspaceRootPath,
          getDeviceFns: () => {
            const callbacks = getSessionScopedToolCallbacks(sessionId);
            return callbacks?.deviceFns;
          },
        }),
      );
    }

    // Frames out of a recording are decoded by Chromium — the app's browser in a hidden window, or
    // a hub's render host — and diagrams are drawn by the app's own drawio (another hidden window,
    // or the same render host). Both are on this runtime,
    // but neither is the browser door, so neither follows the "Built-in browser" setting: what they
    // need is the engine behind the pane, which a runtime either has or has not. A door without it
    // refuses by name.
    //
    // Media and recognition are offered once this machine has (or has had) something behind them.
    // The surface latches the first appearance, so adding, disabling or removing an account later
    // does not change the list — and a machine that never set either up does not pay for the briefs.
    tools.push(
      // The document doors — five tools, one dispatcher. Each is its own door so a session pays
      // for the format it holds rather than four it does not (see `office-domains.ts`).
      ...createOfficeTools({
        sessionId,
        workspaceRootPath,
        getSessionInfo: () => {
          const callbacks = getSessionScopedToolCallbacks(sessionId);
          return callbacks?.getSessionInfoFn?.() ?? null;
        },
      }),
      ...createHtmlTools({
        sessionId,
        workspaceRootPath,
        getSessionInfo: () => {
          const callbacks = getSessionScopedToolCallbacks(sessionId);
          return callbacks?.getSessionInfoFn?.() ?? null;
        },
        applyEdit: (path, edit) => {
          const callbacks = getSessionScopedToolCallbacks(sessionId);
          return callbacks?.officeApplyEditFn?.(path, edit) ?? Promise.resolve(null);
        },
      }),
      // Recognition is not an account door and not a decoder: it follows the person's choice of
      // where transcription runs, on either side of the same door.
      ...(surface.asr
        ? createAsrTools({
            workspaceRootPath,
            sessionId,
            getSessionInfo: () => {
              const callbacks = getSessionScopedToolCallbacks(sessionId);
              return callbacks?.getSessionInfoFn?.() ?? null;
            },
            getMaskingEnabled: () => getSessionScopedToolCallbacks(sessionId)?.maskingEnabledFn?.() === true,
            getAudioFiltering: () => getSessionScopedToolCallbacks(sessionId)?.audioFilteringFn?.() !== false,
            // A video's soundtrack is separated with the same decoder `recording_tool` reads.
            getBrowserPaneFns: () => getSessionScopedToolCallbacks(sessionId)?.browserPaneFns,
            getRecordingFns: () => getSessionScopedToolCallbacks(sessionId)?.recordingFns,
            onEgress: (event) => getSessionScopedToolCallbacks(sessionId)?.traceEgress?.(event),
            onDrillDown: (event) => getSessionScopedToolCallbacks(sessionId)?.traceDrillDown?.(event),
          })
        : []),
      // Speech synthesis is the mirror of recognition: the same "configured at least once" gate,
      // and with no configuration at all the door is not registered — a default workspace pays
      // neither for its brief nor for a tool that could only say "not configured".
      ...(surface.tts
        ? createTtsTools({
            description: composeToolDescription(
              'tts_tool',
              BASE_DESCRIPTIONS.tts_tool,
              briefCapabilities,
            ),
            workspaceRootPath,
            sessionId,
            getSessionInfo: () => {
              const callbacks = getSessionScopedToolCallbacks(sessionId);
              return callbacks?.getSessionInfoFn?.() ?? null;
            },
            // A cloud voice call is an egress: mask the script when the session asks, and report
            // the hand-off where the runtime can see it.
            getMaskingEnabled: () =>
              getSessionScopedToolCallbacks(sessionId)?.maskingEnabledFn?.() === true,
            maskText: (text) => {
              const fn = getSessionScopedToolCallbacks(sessionId)?.maskTextFn;
              return fn ? fn(text) : Promise.resolve(text);
            },
            onEgress: (event) => getSessionScopedToolCallbacks(sessionId)?.traceEgress?.(event),
            onDrillDown: (event) =>
              getSessionScopedToolCallbacks(sessionId)?.traceDrillDown?.(event),
          })
        : []),
      // Audio generation (Seed-Audio 1.5): its own door beside speech synthesis, with the same
      // opt-in latch (`audio.json`) and the same masking/trace callbacks before anything leaves.
      ...(surface.audio
        ? createAudioTools({
            workspaceRootPath,
            sessionId,
            getSessionInfo: () => {
              const callbacks = getSessionScopedToolCallbacks(sessionId);
              return callbacks?.getSessionInfoFn?.() ?? null;
            },
            getMaskingEnabled: () =>
              getSessionScopedToolCallbacks(sessionId)?.maskingEnabledFn?.() === true,
            maskText: (text) => {
              const fn = getSessionScopedToolCallbacks(sessionId)?.maskTextFn;
              return fn ? fn(text) : Promise.resolve(text);
            },
            onEgress: (event) => getSessionScopedToolCallbacks(sessionId)?.traceEgress?.(event),
            onDrillDown: (event) =>
              getSessionScopedToolCallbacks(sessionId)?.traceDrillDown?.(event),
          })
        : []),
      // Decoding is Chromium's, so a host needs a browser to offer this door — but not a *pane*.
      // A desktop answers with a hidden window of its own, a hub with the render host it staged;
      // `getRecordingHostState` is the host's answer, and the old pane rule covers a caller that has
      // not said (`undefined`).
      ...(surface.recording
        ? createRecordingTools({
            workspaceRootPath,
            sessionId,
            getSessionInfo: () => {
              const callbacks = getSessionScopedToolCallbacks(sessionId);
              return callbacks?.getSessionInfoFn?.() ?? null;
            },
            getBrowserPaneFns: () => getSessionScopedToolCallbacks(sessionId)?.browserPaneFns,
            getRecordingFns: () => getSessionScopedToolCallbacks(sessionId)?.recordingFns,
            getMasking: () => {
              const callbacks = getSessionScopedToolCallbacks(sessionId);
              if (callbacks?.maskingEnabledFn?.() !== true) return undefined;
              return {
                ...(callbacks.maskImageFn ? { maskImage: callbacks.maskImageFn } : {}),
                ...(callbacks.maskTextFn ? { maskText: callbacks.maskTextFn } : {}),
              };
            },
          })
        : []),
      // Asking a model about a recording is a different surface from decoding it: it needs the
      // decoder and, separately, a configured multimodal model. Without the model the door is not
      // registered at all — there is exactly one model it could ask.
      ...(surface.recording && surface.understand
        ? createUnderstandTools({
            workspaceRootPath,
            sessionId,
            getSessionInfo: () => {
              const callbacks = getSessionScopedToolCallbacks(sessionId);
              return callbacks?.getSessionInfoFn?.() ?? null;
            },
            getBrowserPaneFns: () => getSessionScopedToolCallbacks(sessionId)?.browserPaneFns,
            getRecordingFns: () => getSessionScopedToolCallbacks(sessionId)?.recordingFns,
            getMasking: () => {
              const callbacks = getSessionScopedToolCallbacks(sessionId);
              if (callbacks?.maskingEnabledFn?.() !== true) return undefined;
              return {
                ...(callbacks.maskImageFn ? { maskImage: callbacks.maskImageFn } : {}),
                ...(callbacks.maskTextFn ? { maskText: callbacks.maskTextFn } : {}),
              };
            },
            onEgress: (event) => getSessionScopedToolCallbacks(sessionId)?.traceEgress?.(event),
            onDrillDown: (event) => getSessionScopedToolCallbacks(sessionId)?.traceDrillDown?.(event),
            getAudioFiltering: () => getSessionScopedToolCallbacks(sessionId)?.audioFilteringFn?.() !== false,
            // The default mode asks this conversation's own model, exactly as `call_llm` does.
            getQueryFn: () => getSessionScopedToolCallbacks(sessionId)?.queryFn,
            getImageModel: () => getSessionScopedToolCallbacks(sessionId)?.getImageModelFn?.(),
            onDrillDownStart: (event) =>
              getSessionScopedToolCallbacks(sessionId)?.traceDrillDownStart?.(event) ?? Promise.resolve(undefined),
            onDrillDownEnd: (event) => getSessionScopedToolCallbacks(sessionId)?.traceDrillDownEnd?.(event),
          })
        : []),
      ...createMarkdownTools({
        sessionId,
        workspaceRootPath,
        getSessionInfo: () => {
          const callbacks = getSessionScopedToolCallbacks(sessionId);
          return callbacks?.getSessionInfoFn?.() ?? null;
        },
        applyEdit: (path, edit) => {
          const callbacks = getSessionScopedToolCallbacks(sessionId);
          return callbacks?.officeApplyEditFn?.(path, edit) ?? Promise.resolve(null);
        },
      }),
      ...createDrawioTools({
        sessionId,
        workspaceRootPath,
        getSessionInfo: () => {
          const callbacks = getSessionScopedToolCallbacks(sessionId);
          return callbacks?.getSessionInfoFn?.() ?? null;
        },
        getBrowserPaneFns: () => {
          const callbacks = getSessionScopedToolCallbacks(sessionId);
          return callbacks?.browserPaneFns;
        },
        // A hub has no pane to draw in: this is the launcher that drives the same drawio in a
        // headless browser, and it is what makes `drawio_tool` work with nobody signed in.
        getDrawioFns: () => getSessionScopedToolCallbacks(sessionId)?.drawioRenderFns,
      }),
      // A mind map is a file with a JSON document inside; reading and editing it needs the disk,
      // not a window. The tool is the same on the desktop and on a hub.
      ...createXmindTools({
        sessionId,
        workspaceRootPath,
        getSessionInfo: () => {
          const callbacks = getSessionScopedToolCallbacks(sessionId);
          return callbacks?.getSessionInfoFn?.() ?? null;
        },
      }),
    );

    sessionToolsCache.set(cacheKey, tools);
  }

  // Always create a fresh MCP server wrapper to avoid "Already connected to a transport"
  // race condition when queries are sent back-to-back (see comment on sessionToolsCache).
  return createSdkMcpServer({
    name: 'session',
    version: '1.0.0',
    tools,
  });
}
