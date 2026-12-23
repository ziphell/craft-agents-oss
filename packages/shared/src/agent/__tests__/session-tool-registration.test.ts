import { beforeAll, describe, expect, it } from 'bun:test'
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { OFFICE_TOOL_NAMES } from '@craft-agent/session-tools-core'

/**
 * The Claude factory has to register the doors the system prompt promises.
 *
 * `assertClaudeBackendSessionToolParity` only compares the hand-written name list with the core
 * registry, so a factory that never called a door's `create*Tools` passed it — which is how the five
 * document tools were advertised in the prompt and missing from the tool list. This test builds the
 * session server for real (in a subprocess, with its own config dir) and reads back what it
 * registered.
 */
const REPO_ROOT = resolve(import.meta.dir, '../../../../..')
const SESSION_TOOLS_PATH = pathToFileURL(join(import.meta.dir, '..', 'session-scoped-tools.ts')).href
const CALLBACK_REGISTRY_PATH = pathToFileURL(join(import.meta.dir, '..', 'session-scoped-tool-callback-registry.ts')).href
const CONFIG_DEFAULTS_PATH = join(REPO_ROOT, 'apps/electron/resources/config-defaults.json')

function setupConfigDir(): { configDir: string; workspaceRoot: string } {
  const configDir = mkdtempSync(join(tmpdir(), 'craft-agent-session-tools-'))
  const workspaceRoot = join(configDir, 'workspace')
  mkdirSync(workspaceRoot, { recursive: true })
  copyFileSync(CONFIG_DEFAULTS_PATH, join(configDir, 'config-defaults.json'))
  writeFileSync(
    join(configDir, 'config.json'),
    JSON.stringify({
      workspaces: [],
      activeWorkspaceId: null,
      activeSessionId: null,
      // Every door with a switch set explicitly, so the surface under test does not depend on
      // whichever defaults a developer happens to have.
      browserToolEnabled: true,
      computerUseEnabled: false,
      androidUseEnabled: false,
    }, null, 2),
    'utf-8',
  )
  return { configDir, workspaceRoot }
}

/** Build the Claude session server in a subprocess and answer the tool names it registered. */
function registeredToolNames(
  configDir: string,
  workspaceRoot: string,
): { names: string[]; sourceDoorsClosed: string[] } {
  const script = `
    const { getSessionScopedTools } = await import(${JSON.stringify(SESSION_TOOLS_PATH)});
    const { registerSessionScopedToolCallbacks } = await import(${JSON.stringify(CALLBACK_REGISTRY_PATH)});
    const names = Object.keys(
      getSessionScopedTools('session-test', ${JSON.stringify(workspaceRoot)}, 'ws-test', true)
        .instance._registeredTools,
    ).sort();
    // A session whose pool looked and found nothing: both source families must leave the list.
    registerSessionScopedToolCallbacks('session-no-publish', {
      hasSourceResourcesFn: () => false,
      hasSourcePromptsFn: () => false,
    });
    const sourceDoorsClosed = Object.keys(
      getSessionScopedTools('session-no-publish', ${JSON.stringify(workspaceRoot)}, 'ws-test', true)
        .instance._registeredTools,
    ).sort();
    console.log(JSON.stringify({ names, sourceDoorsClosed }));
  `
  const run = Bun.spawnSync([process.execPath, '--eval', script], {
    env: { ...process.env, CRAFT_CONFIG_DIR: configDir },
    stdout: 'pipe',
    stderr: 'pipe',
  })
  if (run.exitCode !== 0) {
    throw new Error(`session tool build failed (exit ${run.exitCode})\nstderr:\n${run.stderr.toString()}`)
  }
  return JSON.parse(run.stdout.toString().trim())
}

describe('Claude session tool registration', () => {
  let names: string[] = []
  let sourceDoorsClosed: string[] = []

  beforeAll(() => {
    const { configDir, workspaceRoot } = setupConfigDir()
    const built = registeredToolNames(configDir, workspaceRoot)
    names = built.names
    sourceDoorsClosed = built.sourceDoorsClosed
  }, 30_000)

  it('registers every document door, not just the name in the parity list', () => {
    expect(names).toEqual(expect.arrayContaining([...OFFICE_TOOL_NAMES]))
  })

  it('registers the doors that need no switch or host capability', () => {
    expect(names).toEqual(expect.arrayContaining(['drawio_tool', 'xmind_tool', 'markdown_tool', 'html_tool']))
  })

  it('offers the cutting door to every conversation, workspace-level cuts', () => {
    expect(names).toContain('timeline_tool')
  })

  it('registers the media doors together: recording (read) and video (change)', () => {
    expect(names).toEqual(expect.arrayContaining(['recording_tool', 'video_tool']))
  })

  it('keeps the source doors for a host that never registered a pool', () => {
    // No callbacks registered for this session at all: unknown is not "nothing", so they stay.
    expect(names).toEqual(expect.arrayContaining([
      'source_list_resources',
      'source_read_resource',
      'source_list_prompts',
      'source_get_prompt',
    ]))
  })

  it('drops each source family whose pool found nothing', () => {
    expect(sourceDoorsClosed).not.toContain('source_list_resources')
    expect(sourceDoorsClosed).not.toContain('source_read_resource')
    expect(sourceDoorsClosed).not.toContain('source_list_prompts')
    expect(sourceDoorsClosed).not.toContain('source_get_prompt')
    // Everything else is untouched: the gate is per family, not a tool-list rewrite.
    expect(sourceDoorsClosed).toEqual(expect.arrayContaining(['browser_tool', 'drawio_tool', 'list_sessions']))
  })
})
