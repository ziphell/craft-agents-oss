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
): { on: string[]; off: string[] } {
  const script = `
    const { getSessionScopedTools } = await import(${JSON.stringify(SESSION_TOOLS_PATH)});
    const build = (agentEditing) => Object.keys(
      getSessionScopedTools('session-test', ${JSON.stringify(workspaceRoot)}, 'ws-test', true, agentEditing)
        .instance._registeredTools,
    ).sort();
    console.log(JSON.stringify({ on: build(true), off: build(false) }));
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
  let off: string[] = []

  beforeAll(() => {
    const { configDir, workspaceRoot } = setupConfigDir()
    const built = registeredToolNames(configDir, workspaceRoot)
    names = built.on
    off = built.off
  }, 30_000)

  it('registers every document door, not just the name in the parity list', () => {
    expect(names).toEqual(expect.arrayContaining([...OFFICE_TOOL_NAMES]))
  })

  it('registers the doors that need no switch or host capability', () => {
    expect(names).toEqual(expect.arrayContaining(['drawio_tool', 'xmind_tool', 'markdown_tool', 'html_tool']))
  })

  it('offers the cutting door only when the project turned it on', () => {
    expect(names).toContain('reel_tool')
    expect(off).not.toContain('reel_tool')
  })
})
