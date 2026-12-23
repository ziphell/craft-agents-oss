/**
 * `video_tool` on the **pi** backend: lossless commands run in Node even when the host has no
 * browser/decoder, while re-encoding commands name the missing renderer.
 */
import { afterEach, describe, expect, it } from 'bun:test'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PiAgent } from '../pi-agent.ts'
import type { BackendConfig } from '../backend/types.ts'
import {
  mergeSessionScopedToolCallbacks,
  unregisterSessionScopedToolCallbacks,
} from '../session-scoped-tool-callback-registry.ts'
import { setTimelineExportHost } from '../../timeline/export-host.ts'

const SESSION_ID = 'session-video-tool'
const FIXTURE = join(import.meta.dir, 'fixtures', 'tiny.mp4')

function createConfig(): BackendConfig {
  return {
    provider: 'pi',
    workspace: { id: 'ws-test', name: 'Test Workspace', rootPath: '/tmp/craft-agent-test' } as any,
    session: {
      id: SESSION_ID,
      workspaceRootPath: '/tmp/craft-agent-test',
      createdAt: Date.now(),
      lastUsedAt: Date.now(),
    } as any,
    isHeadless: true,
  }
}

afterEach(() => {
  unregisterSessionScopedToolCallbacks(SESSION_ID)
  setTimelineExportHost(null)
})

describe('video_tool on the pi backend', () => {
  it('runs a lossless mute without any decoder', async () => {
    mergeSessionScopedToolCallbacks(SESSION_ID, {})
    const dir = mkdtempSync(join(tmpdir(), 'craft-pi-video-'))
    try {
      const out = join(dir, 'muted.mp4')
      const agent = new PiAgent(createConfig())
      const result = await (agent as any).executeSessionTool('video_tool', {
        command: ['mute', FIXTURE, '--out', out],
      })
      expect(result.isError).toBe(false)
      expect(result.content).toContain('audio track removed')
      expect(existsSync(out)).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('names the missing renderer for compress', async () => {
    mergeSessionScopedToolCallbacks(SESSION_ID, {})
    const agent = new PiAgent(createConfig())
    const result = await (agent as any).executeSessionTool('video_tool', {
      command: ['compress', FIXTURE, '--width', '32', '--out', join(tmpdir(), 'never-written.mp4')],
    })
    expect(result.isError).toBe(true)
    expect(result.content).toContain('no renderer')
  })
})
