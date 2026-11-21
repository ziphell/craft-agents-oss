/**
 * The tool surface a conversation is offered, as one host-agnostic snapshot.
 *
 * Which doors the agent gets is not fixed at spawn. A person can turn the browser or the desktop
 * off in Settings, and a headless hub has no browser at all. Both backends have to notice the same
 * change, on the next turn, or they drift: Claude would drop a tool while Pi kept advertising it.
 *
 * So the decision lives here, once, and each backend consumes it in its own way: Claude folds the
 * signature into its tool-cache key (`session-scoped-tools.ts`), Pi rebuilds its proxy defs before
 * every prompt (`pi-agent.ts`). No Electron import belongs here — a host's browser and decoder
 * answer through `browser-host-state`.
 *
 * Two rules decide membership:
 * - A door with an explicit switch (browser, desktop, phone) has **two** gates: the host must be
 *   able to serve it at all, and then the person's switch must be on. A headless server has no
 *   browser, desktop or phone provider, so those doors stay out however the switches are set.
 * - A door with no switch (devices, media accounts, speech setup) is off until something has been
 *   configured, then on. That first appearance is the only definition change; afterwards the latch
 *   keeps the door through forget/remove/offline changes, so the cached prompt prefix survives.
 */

import {
  getAndroidUseEnabled,
  getBrowserToolEnabled,
  getComputerUseEnabled,
} from '../config/storage.ts'
import {
  getBrowserHostState,
  getRecordingHostState,
} from './browser-host-state.ts'
import { getSessionScopedToolCallbacks } from './session-scoped-tool-callback-registry.ts'
import { readMediaChannels, isLegacyChatChannel } from '../media/channels.ts'
import { asrReady } from '../media/asr.ts'

export interface ToolSurfaceState {
  /** `browser_tool`: the switch is on *and* this host has a browser to drive. */
  browser: boolean
  /** `recording_tool`: this host can decode frames, whether or not a pane exists. */
  recording: boolean
  /** `computer_tool`: this host has a desktop provider *and* the person turned the door on. */
  computer: boolean
  /** `android_tool`: this host has a phone provider *and* the person turned the door on. */
  android: boolean
  /** `device_tool`: a device has been paired at some point during this session. */
  devices: boolean
  /** `media_tool`: an account has been configured at some point during this session. */
  media: boolean
  /** `asr_tool`: speech recognition has been set up at some point during this session. */
  asr: boolean
}

/**
 * The first gate for the desktop and phone doors: whether this host injected a provider at all.
 *
 * `SessionManager` sets both at session setup from the providers it was given — the Electron app
 * injects them, a headless server does not. `undefined` is "not told" and keeps the door, matching
 * the browser's host answer; a host that has a provider but no driver / no attached phone still
 * answers at call time.
 */
const computerHostStates = new Map<string, boolean>()
const androidHostStates = new Map<string, boolean>()

export function setComputerHostState(sessionId: string, hasDesktop: boolean): void {
  computerHostStates.set(sessionId, hasDesktop)
}

export function getComputerHostState(sessionId: string): boolean | undefined {
  return computerHostStates.get(sessionId)
}

export function setAndroidHostState(sessionId: string, hasPhoneHost: boolean): void {
  androidHostStates.set(sessionId, hasPhoneHost)
}

export function getAndroidHostState(sessionId: string): boolean | undefined {
  return androidHostStates.get(sessionId)
}

/** Sessions that have already had a device / media account / speech setup during their lifetime. */
const deviceToolLatches = new Set<string>()
const mediaToolLatches = new Set<string>()
const asrToolLatches = new Set<string>()

/**
 * On the first answer that says "there is something", remember it for the rest of the session.
 *
 * This is what makes the door on-demand without making it flicker: pairing a first device or adding
 * a first account brings the tool in, and later forgetting/removing/reconnecting never takes it out
 * again. The single 0→1 transition is the accepted definition change; everything after it is
 * invisible to the cached prompt prefix.
 */
function latch(sessionId: string, seen: Set<string>, present: boolean): boolean {
  if (present) seen.add(sessionId)
  return seen.has(sessionId)
}

/** Drop the host answers and latches for a session that is going away. */
export function clearToolSurfaceState(sessionId: string): void {
  computerHostStates.delete(sessionId)
  androidHostStates.delete(sessionId)
  deviceToolLatches.delete(sessionId)
  mediaToolLatches.delete(sessionId)
  asrToolLatches.delete(sessionId)
}

/**
 * Read once per turn.
 *
 * Nothing here is "unknown": a door without a switch is off until it has been configured once, so
 * a machine that never paired a device or added an account does not pay for the door's brief.
 */
export function getToolSurfaceState(sessionId: string): ToolSurfaceState {
  const hasBrowser = getBrowserHostState(sessionId) !== false
  const hasDevices = getSessionScopedToolCallbacks(sessionId)?.hasDevicesFn?.() ?? false
  // "Configured" is the account record, not its enabled state, kind or model: those are exactly the
  // changes the latch exists to ignore.
  const hasMediaAccount = readMediaChannels().channels.some((channel) => !isLegacyChatChannel(channel))
  return {
    browser: getBrowserToolEnabled() && hasBrowser,
    recording: getRecordingHostState(sessionId) ?? hasBrowser,
    computer: getComputerUseEnabled() && getComputerHostState(sessionId) !== false,
    android: getAndroidUseEnabled() && getAndroidHostState(sessionId) !== false,
    devices: latch(sessionId, deviceToolLatches, hasDevices),
    media: latch(sessionId, mediaToolLatches, hasMediaAccount),
    asr: latch(sessionId, asrToolLatches, asrReady()),
  }
}

/**
 * A comparable signature of a surface.
 *
 * The three latched fields flip at most once per session; the rest are switches and host capability.
 * Nothing else a conversation can be offered changes its definition.
 */
export function toolSurfaceSignature(state: ToolSurfaceState): string {
  return [
    state.browser ? 'browser' : '-',
    state.recording ? 'recording' : '-',
    state.computer ? 'computer' : '-',
    state.android ? 'android' : '-',
    state.devices ? 'devices' : '-',
    state.media ? 'media' : '-',
    state.asr ? 'asr' : '-',
  ].join('|')
}

/** The signature for one session's current surface. */
export function getToolSurfaceSignature(sessionId: string): string {
  return toolSurfaceSignature(getToolSurfaceState(sessionId))
}
