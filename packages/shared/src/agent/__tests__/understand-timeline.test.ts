/**
 * `understand_tool` on a timeline project: frames come from the timeline renderer, not an export.
 */
import { afterEach, describe, expect, it } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadSharp } from '../../masking/sharp-runtime.ts'
import { setTimelineSnapshot } from '../../timeline/snapshot.ts'
import { executeUnderstandTool } from '../understand-tool.ts'
import type { BrowserPaneFns } from '../browser-pane.ts'
import type { OmniModelRequest } from '../../media/workspace-model.ts'

const CAPABILITIES = { omni: true, audio: true, images: true, asr: true, connected: true }

const SOURCE = `<!doctype html>
<meta charset="utf-8">
<title>预告</title>
<timeline width="640" height="360" fps="30">
  <track kind="video">
    <clip id="a" src="assets/a.mp4" at="0s" for="4s"/>
  </track>
</timeline>
`

const stubFns = {
  sampleVideo: (async () => {
    throw new Error('the recording decoder should not be used for a timeline')
  }) as unknown as BrowserPaneFns['sampleVideo'],
  extractAudio: async () => {
    throw new Error('no recording decoder in this test')
  },
} as unknown as Pick<BrowserPaneFns, 'sampleVideo' | 'extractAudio'>

describe('understand_tool on a timeline', () => {
  afterEach(() => setTimelineSnapshot(null))

  it('renders frames from the timeline folder without exporting', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'understand-timeline-'))
    try {
      writeFileSync(join(dir, 'index.tlml.html'), SOURCE, 'utf8')
      const sharp = await loadSharp()
      const red = await sharp({ create: { width: 64, height: 36, channels: 4, background: { r: 230, g: 20, b: 20, alpha: 1 } } })
        .jpeg({ quality: 95 })
        .toBuffer()
      const blue = await sharp({ create: { width: 64, height: 36, channels: 4, background: { r: 20, g: 40, b: 230, alpha: 1 } } })
        .jpeg({ quality: 95 })
        .toBuffer()
      const asked: number[] = []
      setTimelineSnapshot(async (input) => {
        asked.push(input.at)
        writeFileSync(input.outPath, input.at < 2 ? red : blue)
        return { ok: true, path: input.outPath, width: 64, height: 36 }
      })
      const seen: OmniModelRequest[] = []
      const result = await executeUnderstandTool({
        path: dir,
        prompt: 'What happens in this cut?',
        audio: false,
        capabilities: CAPABILITIES,
        fns: stubFns,
        ask: async (request) => {
          seen.push(request)
          return { ok: true, text: 'A red card cuts to blue.', model: 'omni-1', threadId: 'media-1234abcd' }
        },
      })
      expect(result.output).toContain('A red card cuts to blue.')
      expect(result.output).toContain('— thread media-1234abcd')
      expect(asked.length).toBeGreaterThan(1)
      expect(asked[0]).toBe(0)
      expect(seen[0]!.images?.length ?? 0).toBeGreaterThan(1)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('resolves a timeline id from the workspace timelines folder', async () => {
    const workspace = mkdtempSync(join(tmpdir(), 'understand-timeline-ws-'))
    try {
      const cutDir = join(workspace, 'timelines', '预告')
      mkdirSync(cutDir, { recursive: true })
      writeFileSync(join(cutDir, 'index.tlml.html'), SOURCE, 'utf8')
      setTimelineSnapshot(async (input) => {
        const sharp = await loadSharp()
        const img = await sharp({ create: { width: 64, height: 36, channels: 4, background: { r: 30, g: 120, b: 60, alpha: 1 } } })
          .jpeg({ quality: 95 })
          .toBuffer()
        writeFileSync(input.outPath, img)
        return { ok: true, path: input.outPath, width: 64, height: 36 }
      })
      const result = await executeUnderstandTool({
        path: '预告',
        workspaceRootPath: workspace,
        prompt: 'What colour is it?',
        audio: false,
        capabilities: CAPABILITIES,
        fns: stubFns,
        ask: async () => ({ ok: true, text: 'Green.', model: 'omni-1', threadId: 'media-id00' }),
      })
      expect(result.output).toContain('Green.')
    } finally {
      rmSync(workspace, { recursive: true, force: true })
    }
  })

  it('reports a compile error instead of handing the HTML to the decoder', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'understand-timeline-bad-'))
    try {
      writeFileSync(join(dir, 'index.tlml.html'), '<timeline><track kind="video">', 'utf8')
      const result = await executeUnderstandTool({
        path: dir,
        prompt: 'What is this?',
        capabilities: CAPABILITIES,
        fns: stubFns,
        ask: async () => ({ ok: true, text: 'never', model: 'omni-1' }),
      })
      expect(result.output).toContain('Could not read timeline')
      expect(result.output).not.toContain('What is this?')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
