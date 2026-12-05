/**
 * Session Options Types
 *
 * Type definitions and helpers for session-scoped settings.
 * The actual hook is in AppShellContext.tsx as useSessionOptionsFor().
 *
 * ADDING A NEW SESSION OPTION:
 * 1. Add field to SessionOptions interface below
 * 2. Update defaultSessionOptions
 * 3. Add UI control in FreeFormInput.tsx (or wherever needed)
 */

import type { PermissionMode } from '../../shared/types'
import type { ThinkingLevel } from '@craft-agent/shared/agent/thinking-levels'
import { DEFAULT_THINKING_LEVEL } from '@craft-agent/shared/agent/thinking-levels'

/**
 * All session-scoped options in one place.
 */
export interface SessionOptions {
  /** Permission mode ('safe', 'ask', 'guarded', 'allow-all') */
  permissionMode: PermissionMode
  /** Monotonic version from backend permission mode state (used to ignore stale events) */
  permissionModeVersion?: number
  /** Mode before the last change (an approved plan leaving Explore returns to Guarded from it) */
  previousPermissionMode?: PermissionMode
  /** Session-level thinking level — sticky, persisted. See {@link ThinkingLevel}. */
  thinkingLevel: ThinkingLevel
  /**
   * This conversation's effective privacy filter. Seeded from the server's resolved value
   * (session → project → workspace) and written back as a session override.
   */
  maskingEnabled: boolean
  /** Which layer decided the effective switch; 'session' means this conversation overrides. */
  maskingSource: MaskingSource
  /** What the switch would be without this conversation's override — restored by "reset". */
  maskingInheritedEnabled: boolean
  /** The layer that inherited switch comes from. */
  maskingInheritedSource: MaskingInheritedSource
}

export type MaskingSource = 'session' | 'project' | 'workspace' | 'default'
export type MaskingInheritedSource = 'project' | 'workspace' | 'default'

/** Default values for new sessions */
export const defaultSessionOptions: SessionOptions = {
  permissionMode: 'ask', // Default to ask mode (prompt for permissions)
  thinkingLevel: DEFAULT_THINKING_LEVEL, // Default to 'medium' level
  maskingEnabled: false, // Off unless the session/workspace says otherwise
  maskingSource: 'default',
  maskingInheritedEnabled: false,
  maskingInheritedSource: 'default',
}

/** Type for partial updates to session options */
export type SessionOptionUpdates = Partial<SessionOptions> & {
  /** Drop this conversation's masking override and follow project/workspace again. */
  maskingReset?: boolean
}

/** Helper to merge session options with updates */
export function mergeSessionOptions(
  current: SessionOptions | undefined,
  updates: SessionOptionUpdates
): SessionOptions {
  return {
    ...defaultSessionOptions,
    ...current,
    ...updates,
  }
}

