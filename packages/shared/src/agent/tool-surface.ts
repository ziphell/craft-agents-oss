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
 * - A door with no switch (devices, speech setup) is off until something has been
 *   configured, then on. That first appearance is the only definition change; afterwards the latch
 *   keeps the door through forget/remove/offline changes, so the cached prompt prefix survives.
 *
 * Both kinds stay in once they are in. A switch does not take its door out either: dropping a tool
 * (and its system-prompt section) mid-conversation rewrites the cached prefix. So the switch only
 * *adds*, and the door leaves at the next compaction — the one moment a definition change is free.
 * Until then the call itself refuses while the switch is off, so "off" still means off.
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
import { asrReady } from '../media/asr.ts'
import { omniReady, omniUsesConnection } from '../media/omni.ts'
import { readTtsConfig, ttsReady } from '../media/tts.ts'
import { audioReady } from '../media/audio.ts'
import { TOOL_BRIEF_CAPABILITY } from '@craft-agent/session-tools-core'

export interface ToolSurfaceState {
  /** `browser_tool`: the switch is on (or was, earlier in this session) and this host has a browser. */
  browser: boolean
  /** `recording_tool`: this host can decode frames, whether or not a pane exists. */
  recording: boolean
  /** `computer_tool`: this host has a desktop provider *and* the switch is on (or was). */
  computer: boolean
  /** `android_tool`: this host has a phone provider *and* the switch is on (or was). */
  android: boolean
  /** `device_tool`: a device has been paired at some point during this session. */
  devices: boolean
  /** `asr_tool`: speech recognition has been set up at some point during this session. */
  asr: boolean
  /** `tts_tool`: speech synthesis has been configured at some point during this session. */
  tts: boolean
  /** `audio_tool`: audio generation (Seed-Audio 1.5) has been configured during this session. */
  audio: boolean
  /**
   * `understand_tool`: a multimodal model has been configured at some point during this session.
   * Without one the door is not registered at all — the tool has exactly one model to ask.
   */
  understand: boolean
  /**
   * `source_list_resources` / `source_read_resource`: a connected source published resources (or
   * resource templates) at some point during this session.
   *
   * Judged per family, not per "any MCP source exists": most servers publish neither, and a door
   * that can only answer "nothing here" is a question the agent has to decide whether to ask. The
   * counts come from the connect-time probe (see `McpClientPool.hasResources`).
   */
  sourceResources: boolean
  /** `source_list_prompts` / `source_get_prompt`: same, for a source that published prompts. */
  sourcePrompts: boolean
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

/** Sessions that have already had a device / speech setup during their lifetime. */
const deviceToolLatches = new Set<string>()
const asrToolLatches = new Set<string>()
const ttsToolLatches = new Set<string>()
const audioToolLatches = new Set<string>()
const understandToolLatches = new Set<string>()
const sourceResourceToolLatches = new Set<string>()
const sourcePromptToolLatches = new Set<string>()

/** Sessions whose switch already brought a browser / desktop / phone door in. */
const browserToolLatches = new Set<string>()
const computerToolLatches = new Set<string>()
const androidToolLatches = new Set<string>()

/**
 * On the first answer that says "there is something", remember it for the rest of the session.
 *
 * This is what makes the door on-demand without making it flicker: pairing a first device brings
 * the tool in, and later forgetting/removing/reconnecting never takes it out
 * again. The single 0→1 transition is the accepted definition change; everything after it is
 * invisible to the cached prompt prefix.
 */
function latch(sessionId: string, seen: Set<string>, present: boolean): boolean {
  if (present) seen.add(sessionId)
  return seen.has(sessionId)
}

/**
 * A switch-controlled door: the switch brings it in, and compaction is what takes it out.
 *
 * Turning the switch on is a deliberate request, so the door appears on the next read. Turning it
 * off does not remove it: the tool list and the system-prompt section are part of the cached
 * prefix, and rewriting them mid-conversation throws that cache away. The door leaves at the next
 * compaction, when the prefix is already being rewritten. Until then the tool refuses at call time
 * while the switch is off, so the surface can be stale without the feature being on.
 *
 * The host gate stays absolute in both directions: a host that cannot serve the door never offers
 * it, whatever the switch or an earlier memory says.
 */
export function switchDoorOffered(sessionId: string, seen: Set<string>, switchOn: boolean, hostServes: boolean): boolean {
  if (!hostServes) return false
  if (switchOn) seen.add(sessionId)
  return seen.has(sessionId)
}

/**
 * Let every door be judged again. Called when a conversation is compacted.
 *
 * Compaction rewrites the prefix, so this is the only moment a definition may be taken away for
 * free. Doors whose switch is still on, or whose device/account/speech is still configured, come
 * straight back on the next read; only the ones that are genuinely off or gone disappear.
 */
export function releaseToolSurfaceForCompaction(sessionId: string): void {
  browserToolLatches.delete(sessionId)
  computerToolLatches.delete(sessionId)
  androidToolLatches.delete(sessionId)
  deviceToolLatches.delete(sessionId)
  asrToolLatches.delete(sessionId)
  ttsToolLatches.delete(sessionId)
  audioToolLatches.delete(sessionId)
  understandToolLatches.delete(sessionId)
  sourceResourceToolLatches.delete(sessionId)
  sourcePromptToolLatches.delete(sessionId)
}

/** Drop the host answers and latches for a session that is going away. */
export function clearToolSurfaceState(sessionId: string): void {
  computerHostStates.delete(sessionId)
  androidHostStates.delete(sessionId)
  releaseToolSurfaceForCompaction(sessionId)
}

/**
 * Read once per turn.
 *
 * Nothing here is "unknown": a door without a switch is off until it has been configured once, so
 * a machine that never paired a device does not pay for the door's brief.
 */
export function getToolSurfaceState(sessionId: string): ToolSurfaceState {
  const hasBrowser = getBrowserHostState(sessionId) !== false
  const callbacks = getSessionScopedToolCallbacks(sessionId)
  const hasDevices = callbacks?.hasDevicesFn?.() ?? false
  // `!== false`, not `?? false`: a host with no MCP pool (tests, a host that never registered the
  // callbacks) keeps the tools it has always had. Only a pool that looked and found nothing hides
  // them, and only until the next source publishes something.
  const hasSourceResources = callbacks?.hasSourceResourcesFn?.() !== false
  const hasSourcePrompts = callbacks?.hasSourcePromptsFn?.() !== false
  return {
    browser: switchDoorOffered(sessionId, browserToolLatches, getBrowserToolEnabled(), hasBrowser),
    recording: getRecordingHostState(sessionId) ?? hasBrowser,
    computer: switchDoorOffered(sessionId, computerToolLatches, getComputerUseEnabled(), getComputerHostState(sessionId) !== false),
    android: switchDoorOffered(sessionId, androidToolLatches, getAndroidUseEnabled(), getAndroidHostState(sessionId) !== false),
    devices: latch(sessionId, deviceToolLatches, hasDevices),
    asr: latch(sessionId, asrToolLatches, asrReady()),
    // No `tts.json` is the default and keeps the door out entirely; saving the settings brings it
    // in, and compaction is the only thing that takes it away again.
    tts: latch(sessionId, ttsToolLatches, ttsReady()),
    // Same opt-in as speech synthesis: saving `audio.json` is what brings the door in.
    audio: latch(sessionId, audioToolLatches, audioReady()),
    // The default is the conversation's own model, which every session already has; a configured
    // provider takes over from it, and a half-written one is not a door.
    understand: latch(sessionId, understandToolLatches, omniUsesConnection() || omniReady()),
    // Latched like the other unswitched doors: a source publishing its first resource opens it on
    // the next message, and only a compaction closes it again.
    sourceResources: latch(sessionId, sourceResourceToolLatches, hasSourceResources),
    sourcePrompts: latch(sessionId, sourcePromptToolLatches, hasSourcePrompts),
  }
}

/**
 * Capabilities that add optional paragraphs to session-tool briefs this turn.
 *
 * Read live, not latched: switching the speech provider changes the brief on the next prompt, and
 * a session whose provider cannot read inline tags never sees that paragraph. Both backends call
 * this, so their tool lists agree.
 */
export function getToolBriefCapabilities(): string[] {
  const capabilities: string[] = []
  const provider = readTtsConfig().config.provider
  if (provider === 'volcengine') {
    capabilities.push(TOOL_BRIEF_CAPABILITY.ttsVolcengineInlineTags)
  } else if (provider === 'minimax') {
    capabilities.push(TOOL_BRIEF_CAPABILITY.ttsMinimaxInlineTags)
  }
  return capabilities
}

/**
 * A comparable signature of a surface.
 *
 * A field only reaches "on" at most once per conversation segment: a switch adding its door, or a
 * resource appearing for the first time. It can only go back to "off" at a compaction release.
 * Nothing else a conversation can be offered changes its definition.
 */
export function toolSurfaceSignature(state: ToolSurfaceState): string {
  return [
    state.browser ? 'browser' : '-',
    state.recording ? 'recording' : '-',
    state.computer ? 'computer' : '-',
    state.android ? 'android' : '-',
    state.devices ? 'devices' : '-',
    state.asr ? 'asr' : '-',
    state.tts ? 'tts' : '-',
    state.audio ? 'audio' : '-',
    state.understand ? 'understand' : '-',
    state.sourceResources ? 'source-resources' : '-',
    state.sourcePrompts ? 'source-prompts' : '-',
  ].join('|')
}

/** The signature for one session's current surface. */
export function getToolSurfaceSignature(sessionId: string): string {
  return toolSurfaceSignature(getToolSurfaceState(sessionId))
}

/** Which of the five switch/host-gated doors a tool list was built with. */
export type SurfaceDoors = Pick<
  ToolSurfaceState,
  'browser' | 'computer' | 'android' | 'recording' | 'asr' | 'tts' | 'audio' | 'understand'
>;

/**
 * Drop the doors this surface was not offered.
 *
 * Both backends build their proxy defs from the canonical registry, which lists every door; this is
 * the one filter that makes a list match the surface. Claude applies it to the actual tool list
 * *and* to the trace snapshot, so the snapshot answers "what was injected" rather than "what could
 * have been"; Pi applies it before every prompt registration.
 */
export function filterSessionToolDefsForSurface<T extends { name: string }>(defs: T[], surface: SurfaceDoors): T[] {
  return defs.filter((def) => {
    switch (def.name) {
      case 'mcp__session__browser_tool':
        return surface.browser
      case 'mcp__session__computer_tool':
        return surface.computer
      case 'mcp__session__android_tool':
        return surface.android
      case 'mcp__session__recording_tool':
        return surface.recording
      case 'mcp__session__video_tool':
        return surface.recording
      case 'mcp__session__understand_tool':
        // Decoding is a host capability; asking needs a model. Both must be there.
        return surface.recording && surface.understand
      case 'mcp__session__asr_tool':
        return surface.asr
      case 'mcp__session__tts_tool':
        return surface.tts
      case 'mcp__session__audio_tool':
        return surface.audio
      default:
        return true
    }
  })
}
