import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { handleTimelineTool } from '../timeline.ts'
import { setTimelineSnapshot } from '@craft-agent/shared/timeline/snapshot'
import type { SessionToolContext } from '../../context.ts'

let workspace = ''
let project = ''
const timelinesOf = () => join(workspace, 'timelines')

beforeEach(() => {
  workspace = mkdtempSync(join(tmpdir(), 'craft-timeline-motion-'))
  project = join(workspace, 'projects', 'p1')
  mkdirSync(project, { recursive: true })
  writeFileSync(
    join(project, 'config.json'),
    JSON.stringify({ id: 'p1', slug: 'p1', name: '项目', createdAt: 0, updatedAt: 0 }),
  )
})

afterEach(() => {
  rmSync(workspace, { recursive: true, force: true })
})

const ctx = (workingDirectory: string | undefined) =>
  ({
    sessionId: 's1',
    workspacePath: workspace,
    workingDirectory,
    getSessionInfo: () => ({ projectId: 'p1', workingDirectory }),
  }) as unknown as SessionToolContext

const textOf = (result: { content: { type: string; text?: string }[] }) =>
  result.content.map((part) => part.text ?? '').join('\n')

const writeComponent = (dir: string, manifest: unknown, code?: string) => {
  mkdirSync(join(dir, 'templates', 'film'), { recursive: true })
  writeFileSync(join(dir, 'templates', 'film', 'component.json'), JSON.stringify(manifest, null, 2))
  writeFileSync(
    join(dir, 'templates', 'film', 'component.js'),
    code ?? 'window.CraftMotion.define({ async mount() {}, renderFrame() {}, dispose() {} })',
  )
}

const MANIFEST = {
  version: 1,
  contentParams: [
    { key: 'headline', type: 'string', default: '默认' },
    { key: 'points', type: 'list', default: ['卖点'] },
    { key: 'pace', type: 'number', min: 0.5, max: 2, default: 1 },
  ],
  params: [{ key: 'curve', type: 'enum', options: ['ease', 'linear'], default: 'ease' }],
}

describe('timeline_tool motion components', () => {
  test('adds and updates a motion overlay with typed params, validates files and round-trips', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 动画' })
    const dir = join(timelinesOf(), '动画')
    writeComponent(dir, MANIFEST)

    const added = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--file',
        dir,
        '--ops',
        JSON.stringify([
          {
            op: 'add_overlay',
            overlay: {
              kind: 'motion',
              componentId: 'film',
              componentVersion: 1,
              start: 0,
              duration: 6,
              seed: 7,
              params: { headline: '蓝蝶', points: ['滑动调节', '实时反馈'], pace: 1.2 },
            },
          },
        ]),
      ],
    })
    expect(added.isError).toBeFalsy()

    const source = readFileSync(join(dir, 'index.tlml.html'), 'utf8')
    expect(source).toContain('<motion id="')
    expect(source).toContain('component="film"')
    expect(source).toContain('seed="7"')

    const checked = await handleTimelineTool(ctx(project), { command: `check --file ${dir} --json` })
    const report = JSON.parse(textOf(checked))
    expect(report.ok).toBe(true)
    expect(report.summary.items).toBe(1)

    const state = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: `state --file ${dir} --json` }))) as {
      tracks: Array<{ kind: string; items: Array<{ id: string; kind: string; componentId?: string; params?: Record<string, unknown> }> }>
    }
    const overlay = state.tracks.flatMap((track) => track.items).find((item) => item.kind === 'motion')
    expect(overlay?.componentId).toBe('film')
    expect(overlay?.params).toEqual({
      headline: '蓝蝶',
      points: ['滑动调节', '实时反馈'],
      pace: 1.2,
    })

    // Params patch by key: only headLine changes, the rest stay.
    const updated = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--file',
        dir,
        '--ops',
        JSON.stringify([{ op: 'update_overlay', id: overlay!.id, change: { params: { headline: '新文案' } } }]),
      ],
    })
    expect(updated.isError).toBeFalsy()
    const secondCheck = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: `check --file ${dir} --json` })))
    expect(secondCheck.ok).toBe(true)
  })

  test('check reports manifest, component and parameter errors', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 动画' })
    const dir = join(timelinesOf(), '动画')
    // No templates/film at all → unknown component.
    let result = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--file',
        dir,
        '--ops',
        JSON.stringify([{ op: 'add_overlay', overlay: { kind: 'motion', componentId: 'film', start: 0, duration: 2 } }]),
      ],
    })
    // apply writes only after compiling the source, so an unknown component is refused up front.
    expect(result.isError).toBeTruthy()

    writeComponent(dir, { params: [] })
    result = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--file',
        dir,
        '--ops',
        JSON.stringify([{ op: 'add_overlay', overlay: { kind: 'motion', componentId: 'film', start: 0, duration: 2 } }]),
      ],
    })
    expect(result.isError).toBeTruthy()
    const text = textOf(result)
    expect(text).toContain('contentParams')

    writeComponent(dir, MANIFEST)
    const ok = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--file',
        dir,
        '--ops',
        JSON.stringify([{ op: 'add_overlay', overlay: { kind: 'motion', componentId: 'film', start: 0, duration: 2 } }]),
      ],
    })
    expect(ok.isError).toBeFalsy()
    expect(existsSync(join(dir, 'templates', 'film', 'component.js'))).toBe(true)
  })

  test('check validates motion assets and warns on non-deterministic APIs; component list prints schemas', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 动画' })
    const dir = join(timelinesOf(), '动画')
    const manifest = {
      version: 1,
      contentParams: [
        { key: 'headline', type: 'string', default: '蓝蝶' },
        { key: 'glowAsset', label: '光晕素材', type: 'asset', default: 'assets/glow.png' },
      ],
    }
    writeComponent(
      dir,
      manifest,
      'window.CraftMotion.define({ mount(){ this.now = Date.now() }, renderFrame(){ Math.random(); requestAnimationFrame(()=>{}) }, dispose(){} })',
    )
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--file',
        dir,
        '--ops',
        JSON.stringify([
          { op: 'add_overlay', overlay: { kind: 'motion', componentId: 'film', start: 0, duration: 2 } },
        ]),
      ],
    })
    const missing = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: `check --file ${dir} --json` })))
    expect(missing.ok).toBe(false)
    expect(missing.issues.map((issue: { code: string }) => issue.code)).toContain('motion-asset-missing')

    mkdirSync(join(dir, 'templates', 'film', 'assets'), { recursive: true })
    writeFileSync(join(dir, 'templates', 'film', 'assets', 'glow.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]))
    const report = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: `check --file ${dir} --json` })))
    expect(report.ok).toBe(true)
    const codes = report.issues.map((issue: { code: string }) => issue.code)
    expect(codes).toContain('motion-wall-clock')
    expect(codes).toContain('motion-free-raf')
    expect(codes).toContain('motion-unseeded-random')

    const listed = await handleTimelineTool(ctx(project), { command: `component list --file ${dir}` })
    expect(listed.isError).toBeFalsy()
    expect(textOf(listed)).toContain('film  [Canvas2D]')
    expect(textOf(listed)).toContain('content  headline: string = "蓝蝶"')
    expect(textOf(listed)).toContain('content  glowAsset: asset = "assets/glow.png" — 光晕素材')

    const asJson = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: `component list --file ${dir} --json` })))
    const film = asJson.components.find((entry: { id: string }) => entry.id === 'film')
    expect(film.builtin).toBe(false)
    expect(film.contentParams.map((def: { key: string }) => def.key)).toEqual(['headline', 'glowAsset'])
    expect(asJson.components.some((entry: { id: string; builtin: boolean }) => entry.id === 'builtin/title-rise' && entry.builtin)).toBe(true)
  })

  test('built-in components need no bundle files and flow into snapshot hosts', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 内置' })
    const dir = join(timelinesOf(), '内置')
    const added = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--file',
        dir,
        '--ops',
        JSON.stringify([
          {
            op: 'add_overlay',
            overlay: {
              kind: 'motion',
              componentId: 'builtin/title-rise',
              start: 0,
              duration: 4,
              params: { headline: '内置标题', rise: 48 },
            },
          },
          {
            op: 'add_overlay',
            overlay: { kind: 'motion', componentId: 'builtin/glass-card-three', start: 4, duration: 5 },
          },
        ]),
      ],
    })
    expect(added.isError).toBeFalsy()

    const report = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: `check --file ${dir} --json` })))
    expect(report.ok).toBe(true)
    expect(report.issues).toEqual([])

    const listed = textOf(await handleTimelineTool(ctx(project), { command: `component list --file ${dir}` }))
    expect(listed).toContain('builtin/title-rise  [Canvas2D] · builtin')
    expect(listed).toContain('builtin/glass-card-three  [Three.js] · builtin')

    let seen: Record<string, { code: string; manifest: { three?: boolean }; threeCode?: string }> | undefined
    setTimelineSnapshot(async (input) => {
      seen = input.motionComponents as typeof seen
      return { ok: true, path: input.outPath, width: 1920, height: 1080 }
    })
    try {
      const snap = await handleTimelineTool(ctx(project), {
        command: ['snapshot', '--file', dir, '--at', '1', '--out', join(dir, 'still.jpg')],
      })
      expect(snap.isError).toBeFalsy()
      expect(seen?.['builtin/title-rise']?.code).toContain('CraftMotion.define')
      expect(seen?.['builtin/glass-card-three']?.manifest.three).toBe(true)
      // The shared Three runtime comes from the build/source fallback even when the bundle has none.
      expect(seen?.['builtin/glass-card-three']?.threeCode?.length ?? 0).toBeGreaterThan(100_000)
    } finally {
      setTimelineSnapshot(null)
    }
  })
})
