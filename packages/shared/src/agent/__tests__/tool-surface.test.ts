/**
 * The shared tool-surface snapshot both backends gate on.
 *
 * Doors with an explicit switch follow the switch; doors without one are off until something has
 * been configured, then latched on. The latch is what lets a definition change exactly once (the
 * on-demand part) while later pairing/account/offline changes leave the cached prompt prefix alone.
 */

import { afterEach, describe, expect, it } from 'bun:test'
import {
  clearToolSurfaceState,
  filterSessionToolDefsForSurface,
  getToolSurfaceState,
  releaseToolSurfaceForCompaction,
  setAndroidHostState,
  setComputerHostState,
  switchDoorOffered,
  toolSurfaceSignature,
  type ToolSurfaceState,
} from '../tool-surface.ts'
import {
  clearBrowserHostState,
  clearRecordingHostState,
  setBrowserHostState,
  setRecordingHostState,
} from '../browser-host-state.ts'
import {
  registerSessionScopedToolCallbacks,
  unregisterSessionScopedToolCallbacks,
} from '../session-scoped-tool-callback-registry.ts'

const SESSION = 'tool-surface-test'

function baseState(overrides: Partial<ToolSurfaceState> = {}): ToolSurfaceState {
  return {
    browser: false,
    recording: false,
    computer: false,
    android: false,
    devices: false,
    asr: false,
    tts: false,
    audio: false,
    understand: false,
    sourceResources: false,
    sourcePrompts: false,
    ...overrides,
  }
}

describe('toolSurfaceSignature', () => {
  it('is stable for the same surface', () => {
    expect(toolSurfaceSignature(baseState({ browser: true, android: true })))
      .toBe(toolSurfaceSignature(baseState({ browser: true, android: true })))
  })

  it('changes when any single door changes', () => {
    const off = toolSurfaceSignature(baseState())
    expect(toolSurfaceSignature(baseState({ browser: true }))).not.toBe(off)
    expect(toolSurfaceSignature(baseState({ recording: true }))).not.toBe(off)
    expect(toolSurfaceSignature(baseState({ computer: true }))).not.toBe(off)
    expect(toolSurfaceSignature(baseState({ android: true }))).not.toBe(off)
    expect(toolSurfaceSignature(baseState({ devices: true }))).not.toBe(off)
    expect(toolSurfaceSignature(baseState({ asr: true }))).not.toBe(off)
    expect(toolSurfaceSignature(baseState({ tts: true }))).not.toBe(off)
    expect(toolSurfaceSignature(baseState({ audio: true }))).not.toBe(off)
    expect(toolSurfaceSignature(baseState({ understand: true }))).not.toBe(off)
    expect(toolSurfaceSignature(baseState({ sourceResources: true }))).not.toBe(off)
    expect(toolSurfaceSignature(baseState({ sourcePrompts: true }))).not.toBe(off)
  })

  it('tells the two source families apart', () => {
    // Separate doors, because a server usually publishes one family or the other: the signature
    // must change for each independently or half the definition changes go unnoticed.
    expect(toolSurfaceSignature(baseState({ sourceResources: true })))
      .not.toBe(toolSurfaceSignature(baseState({ sourcePrompts: true })))
  })
})

describe('getToolSurfaceState', () => {
  afterEach(() => {
    clearBrowserHostState(SESSION)
    clearRecordingHostState(SESSION)
    clearToolSurfaceState(SESSION)
    unregisterSessionScopedToolCallbacks(SESSION)
  })

  it('a host that says it has no browser loses the browser door', () => {
    setBrowserHostState(SESSION, false)
    expect(getToolSurfaceState(SESSION).browser).toBe(false)
  })

  it('recording follows the decoder, not the browser door', () => {
    setBrowserHostState(SESSION, false)
    setRecordingHostState(SESSION, true)
    const state = getToolSurfaceState(SESSION)
    expect(state.browser).toBe(false)
    expect(state.recording).toBe(true)
  })

  it('falls back to the browser host when the decoder was not told', () => {
    setBrowserHostState(SESSION, false)
    expect(getToolSurfaceState(SESSION).recording).toBe(false)
  })

  it('a host with no desktop provider never offers the desktop door, whatever the switch says', () => {
    setComputerHostState(SESSION, false)
    expect(getToolSurfaceState(SESSION).computer).toBe(false)
  })

  it('a host with no phone provider never offers the phone door, whatever the switch says', () => {
    setAndroidHostState(SESSION, false)
    expect(getToolSurfaceState(SESSION).android).toBe(false)
  })

  it('a host with no device registry has never paired anything', () => {
    clearToolSurfaceState(SESSION)
    unregisterSessionScopedToolCallbacks(SESSION)
    expect(getToolSurfaceState(SESSION).devices).toBe(false)
  })

  it('latches the device door on first pairing and keeps it after forgetting', () => {
    clearToolSurfaceState(SESSION)
    let paired = false
    registerSessionScopedToolCallbacks(SESSION, { hasDevicesFn: () => paired })

    expect(getToolSurfaceState(SESSION).devices).toBe(false)

    paired = true
    expect(getToolSurfaceState(SESSION).devices).toBe(true)

    // Forgetting the last device is not a definition change: the door stays for this session.
    paired = false
    expect(getToolSurfaceState(SESSION).devices).toBe(true)
  })

  it('compaction re-judges a latched door that is gone', () => {
    clearToolSurfaceState(SESSION)
    let paired = true
    registerSessionScopedToolCallbacks(SESSION, { hasDevicesFn: () => paired })
    expect(getToolSurfaceState(SESSION).devices).toBe(true)

    paired = false
    expect(getToolSurfaceState(SESSION).devices).toBe(true)

    releaseToolSurfaceForCompaction(SESSION)
    expect(getToolSurfaceState(SESSION).devices).toBe(false)
  })

  it('compaction keeps a latched door whose resource is still there', () => {
    clearToolSurfaceState(SESSION)
    registerSessionScopedToolCallbacks(SESSION, { hasDevicesFn: () => true })
    expect(getToolSurfaceState(SESSION).devices).toBe(true)

    releaseToolSurfaceForCompaction(SESSION)
    expect(getToolSurfaceState(SESSION).devices).toBe(true)
  })

  it('opens each source family only once its connect-time probe has found something', () => {
    clearToolSurfaceState(SESSION)
    // The probe is fire-and-forget at connect, so the first turn usually sees no counts: the door
    // has to wait for the answer rather than be assumed open.
    let resources = false
    const prompts = false
    registerSessionScopedToolCallbacks(SESSION, {
      hasSourceResourcesFn: () => resources,
      hasSourcePromptsFn: () => prompts,
    })

    expect(getToolSurfaceState(SESSION).sourceResources).toBe(false)
    expect(getToolSurfaceState(SESSION).sourcePrompts).toBe(false)

    // The probe lands between turns; the next read opens only the family that was found.
    resources = true
    expect(getToolSurfaceState(SESSION).sourceResources).toBe(true)
    expect(getToolSurfaceState(SESSION).sourcePrompts).toBe(false)

    // Removing the source does not close the door mid-conversation...
    resources = false
    expect(getToolSurfaceState(SESSION).sourceResources).toBe(true)

    // ...and compaction is what re-judges it.
    releaseToolSurfaceForCompaction(SESSION)
    expect(getToolSurfaceState(SESSION).sourceResources).toBe(false)
    expect(getToolSurfaceState(SESSION).sourcePrompts).toBe(false)
  })

  it('keeps the source doors when no pool has registered the callbacks', () => {
    // A host without an MCP pool (tests, a headless host) must keep the tools it has always had:
    // only a pool that looked and found nothing may hide them.
    clearToolSurfaceState(SESSION)
    unregisterSessionScopedToolCallbacks(SESSION)
    expect(getToolSurfaceState(SESSION).sourceResources).toBe(true)
    expect(getToolSurfaceState(SESSION).sourcePrompts).toBe(true)
  })
})

describe('doors in the tool list', () => {
  const defs = [
    { name: 'mcp__session__recording_tool' },
    { name: 'mcp__session__video_tool' },
    { name: 'mcp__session__understand_tool' },
  ]

  it('offers understand_tool only with a decoder and a model to ask', () => {
    // Decoding alone is not enough: the tool has exactly one model to ask.
    expect(
      filterSessionToolDefsForSurface(defs, baseState({ recording: true, understand: false })).map(
        (def) => def.name,
      ),
    ).toEqual(['mcp__session__recording_tool', 'mcp__session__video_tool'])
    expect(
      filterSessionToolDefsForSurface(defs, baseState({ recording: true, understand: true })).map(
        (def) => def.name,
      ),
    ).toEqual(['mcp__session__recording_tool', 'mcp__session__video_tool', 'mcp__session__understand_tool'])
  })

  it('does not offer either door without a decoder', () => {
    expect(
      filterSessionToolDefsForSurface(
        defs,
        baseState({ recording: false, understand: true }),
      ),
    ).toEqual([])
  })
})

describe('switch doors', () => {
  it('the switch brings the door in, and turning it off does not take it out', () => {
    const seen = new Set<string>()

    expect(switchDoorOffered(SESSION, seen, false, true)).toBe(false)

    // On: the deliberate request lands on the next read.
    expect(switchDoorOffered(SESSION, seen, true, true)).toBe(true)

    // Off again: remembered until compaction, so the cached prefix is not rewritten.
    expect(switchDoorOffered(SESSION, seen, false, true)).toBe(true)
  })

  it('a host that cannot serve the door never gets it, even if the switch is on', () => {
    const seen = new Set<string>()
    expect(switchDoorOffered(SESSION, seen, true, false)).toBe(false)
    expect(seen.has(SESSION)).toBe(false)
  })

  it('the host gate also wins over an earlier memory', () => {
    const seen = new Set<string>(['tool-surface-test'])
    expect(switchDoorOffered(SESSION, seen, true, false)).toBe(false)
  })
})
