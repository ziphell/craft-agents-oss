/**
 * Session Self-Management Bindings
 *
 * Attaches the session-scoped tool properties (session management, tasks,
 * messaging, tweaks, decide) to a SessionToolContext using
 * Object.defineProperty with non-memoized lazy getters. Each access resolves
 * the callback from the session-scoped tool callback registry at call time,
 * so late merges and callback replacements are immediately visible without
 * recreating the context.
 *
 * Used by both the Claude and Pi agent paths to ensure a single binding
 * implementation — the root cause of #511 was that PiAgent's context was
 * missing these bindings entirely.
 *
 * Design rules:
 * - Each getter calls getSessionScopedToolCallbacks() fresh — NO memoization
 * - Returns undefined when the callback is missing — NO no-ops, NO fake data
 * - getSessionInfo is the only field that wraps (for sid ?? sessionId defaulting)
 * - All other fields return the raw registry callback directly (signatures match)
 */

import type { SessionToolContext } from '@craft-agent/session-tools-core';
import { getSessionScopedToolCallbacks } from './session-scoped-tool-callback-registry.ts';

/**
 * Attach session self-management bindings to a SessionToolContext.
 *
 * Defines lazy getters for the session-management callbacks (labels, status,
 * archive, list/info, resolve helpers), messaging, createTask, tweaks,
 * and decide.
 *
 * @param context - The SessionToolContext to augment (mutated in place)
 * @param sessionId - The session ID for registry lookup and getSessionInfo defaulting
 */
export function attachSessionSelfManagementBindings(
  context: SessionToolContext,
  sessionId: string,
): void {
  // Direct pass-through bindings — signatures match, no wrapping needed.
  // Each getter resolves fresh from the registry on every access.

  Object.defineProperty(context, 'setSessionLabels', {
    get() {
      return getSessionScopedToolCallbacks(sessionId)?.setSessionLabelsFn;
    },
    configurable: true,
    enumerable: true,
  });

  Object.defineProperty(context, 'setSessionStatus', {
    get() {
      return getSessionScopedToolCallbacks(sessionId)?.setSessionStatusFn;
    },
    configurable: true,
    enumerable: true,
  });

  Object.defineProperty(context, 'archiveSession', {
    get() {
      return getSessionScopedToolCallbacks(sessionId)?.archiveSessionFn;
    },
    configurable: true,
    enumerable: true,
  });

  Object.defineProperty(context, 'listSessions', {
    get() {
      return getSessionScopedToolCallbacks(sessionId)?.listSessionsFn;
    },
    configurable: true,
    enumerable: true,
  });

  // listBackgroundTasks defaults sid → sessionId (like getSessionInfo)
  Object.defineProperty(context, 'listBackgroundTasks', {
    get() {
      const fn = getSessionScopedToolCallbacks(sessionId)?.listBackgroundTasksFn;
      if (!fn) return undefined;
      return (sid?: string) => fn(sid ?? sessionId);
    },
    configurable: true,
    enumerable: true,
  });

  Object.defineProperty(context, 'resolveLabels', {
    get() {
      return getSessionScopedToolCallbacks(sessionId)?.resolveLabelsFn;
    },
    configurable: true,
    enumerable: true,
  });

  Object.defineProperty(context, 'resolveStatus', {
    get() {
      return getSessionScopedToolCallbacks(sessionId)?.resolveStatusFn;
    },
    configurable: true,
    enumerable: true,
  });

  Object.defineProperty(context, 'sendAgentMessage', {
    get() {
      return getSessionScopedToolCallbacks(sessionId)?.sendAgentMessageFn;
    },
    configurable: true,
    enumerable: true,
  });

  Object.defineProperty(context, 'activateSourceInSession', {
    get() {
      return getSessionScopedToolCallbacks(sessionId)?.activateSourceInSessionFn;
    },
    configurable: true,
    enumerable: true,
  });

  Object.defineProperty(context, 'createTask', {
    get() {
      return getSessionScopedToolCallbacks(sessionId)?.createTaskFn;
    },
    configurable: true,
    enumerable: true,
  });

  Object.defineProperty(context, 'tweaks', {
    get() {
      return getSessionScopedToolCallbacks(sessionId)?.tweaks;
    },
    configurable: true,
    enumerable: true,
  });

  Object.defineProperty(context, 'decide', {
    get() {
      return getSessionScopedToolCallbacks(sessionId)?.decide;
    },
    configurable: true,
    enumerable: true,
  });

  Object.defineProperty(context, 'decide', {
    get() {
      return getSessionScopedToolCallbacks(sessionId)?.decide;
    },
    configurable: true,
    enumerable: true,
  });

  // getSessionInfo needs wrapping to default sid → sessionId
  Object.defineProperty(context, 'getSessionInfo', {
    get() {
      const fn = getSessionScopedToolCallbacks(sessionId)?.getSessionInfoFn;
      if (!fn) return undefined;
      return (sid?: string) => fn(sid ?? sessionId);
    },
    configurable: true,
    enumerable: true,
  });

  // A background job settles long after the tool call returned, so this is resolved at *call*
  // time by the closure the tool hands the render host — not read once when the context is built.
  // MCP source resources & prompts: the pool and the enabled-slug set are read at call time,
  // so a source enabled mid-session answers immediately.
  Object.defineProperty(context, 'mcpSources', {
    get() {
      return getSessionScopedToolCallbacks(sessionId)?.mcpSources;
    },
    configurable: true,
    enumerable: true,
  });

  Object.defineProperty(context, 'notifyBackgroundResult', {
    get() {
      return getSessionScopedToolCallbacks(sessionId)?.notifyBackgroundResultFn;
    },
    configurable: true,
    enumerable: true,
  });
}
