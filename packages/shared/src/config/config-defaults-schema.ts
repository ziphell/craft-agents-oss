/**
 * TypeScript types for config-defaults.json
 *
 * Source of truth: apps/electron/resources/config-defaults.json
 * This file only defines types - the actual defaults come from the bundled JSON.
 */

import type { PermissionMode } from '../agent/mode-manager.ts';
import type { ThinkingLevel } from '../agent/thinking-levels.ts';

export interface ConfigDefaults {
  version: string;
  description: string;
  defaults: {
    notificationsEnabled: boolean;
    colorTheme: string;
    sendMessageKey: 'enter' | 'cmd-enter';
    spellCheck: boolean;
    keepAwakeWhileRunning: boolean;
    richToolDescriptions: boolean;
    extendedPromptCache: boolean;
    browserToolEnabled: boolean;
    /**
     * Let the agent read and operate this computer's windows (`computer_tool`).
     * Off by default: driving a desktop needs OS-level grants (Accessibility /
     * Screen Recording on macOS), and a person should opt in before any prompt
     * appears. While off the tool is not advertised at all.
     */
    computerUseEnabled: boolean;
    /** Drive the phone attached to this machine (default: false). */
    androidUseEnabled: boolean;
    /**
     * Allow remote agents to reach into this browser window themselves: `browser_tool evaluate
     * <expression>`, `pick`, and fetching a url through the window's own session (the request a
     * captured article's images are brought down with, which carries the person's cookies).
     * When false, the local dispatcher rejects with `BROWSER_REMOTE_EVALUATE_BLOCKED` or
     * `BROWSER_REMOTE_FETCH_BLOCKED`.
     */
    allowRemoteEvaluate: boolean;
  };
  workspaceDefaults: {
    thinkingLevel: ThinkingLevel;
    permissionMode: PermissionMode;
    cyclablePermissionModes: PermissionMode[];
    localMcpServers: {
      enabled: boolean;
    };
  };
}
