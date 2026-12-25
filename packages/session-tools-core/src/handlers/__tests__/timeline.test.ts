import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { strFromU8, unzipSync } from 'fflate'
import { tmpdir } from 'os'
import { join } from 'path'
import { handleTimelineTool } from '../timeline.ts'
import { setTimelineSnapshot } from '@craft-agent/shared/timeline/snapshot'
import { setTimelineExportHost, type TimelineExportJob } from '@craft-agent/shared/timeline/export-host'
import { setTimelineCraftOriginResolver, setTimelinePreviewOriginResolver } from '@craft-agent/shared/timeline/preview-host'
import { setTimelineProbe } from '@craft-agent/shared/timeline/probe'
import { setTimelineFontProbe } from '@craft-agent/shared/timeline/font-host'
import { setTimelineAudio } from '@craft-agent/shared/timeline/audio'
import { setTimelineJianyingHost } from '@craft-agent/shared/timeline/jianying-host'
import { itemsOf, type EditDocument } from '@craft-agent/shared/timeline/document'
import type { SessionToolContext } from '../../context.ts'

/** The workspace root; the project lives at `<workspace>/projects/p1`, cuts at `<workspace>/timelines`. */
let workspace = ''
let project = ''
const timelinesOf = () => join(workspace, 'timelines')
/** Relative handles in a conversation resolve against its own session folder. */
const sessionOf = () => join(workspace, 'sessions', 's1')
/** Media named inside timeline ops resolves against the timeline bundle first. */
const bundleAssetsOf = () => join(timelinesOf(), '预告', 'assets')

beforeEach(() => {
  workspace = mkdtempSync(join(tmpdir(), 'craft-timeline-tool-'))
  project = join(workspace, 'projects', 'p1')
  mkdirSync(project, { recursive: true })
  // A conversation is bound to a project by **id**, and the workspace registry is what resolves it;
  // a `config.json` sitting in a folder is not a binding (see `projectFolderOf`).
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

describe('timeline_tool outside a project', () => {
  let room = ''

  beforeEach(() => {
    room = mkdtempSync(join(tmpdir(), 'craft-timeline-room-'))
  })

  afterEach(() => rmSync(room, { recursive: true, force: true }))

  test('creates a cut at the workspace level, with no project binding', async () => {
    const result = await handleTimelineTool(
      { sessionId: 's2', workspacePath: room, workingDirectory: room } as unknown as SessionToolContext,
      { command: 'create --name 预告' },
    )
    expect(result.isError).toBeFalsy()
    expect(existsSync(join(room, 'timelines', '预告', 'index.tlml.html'))).toBe(true)
  })
})

describe('timeline_tool help', () => {
  test('the short reference points at `help all`, which carries every op shape', async () => {
    const short = textOf(await handleTimelineTool(ctx(project), { command: 'help' }))
    expect(short).toContain('help all')
    expect(short).toContain('settings.frameRate')
    expect(short).not.toContain('"op": "add_track"')

    const full = textOf(await handleTimelineTool(ctx(project), { command: 'help all' }))
    expect(full).toContain('"op": "add_track"')
    expect(full).toContain('"op": "set_transition"')
  })

  test('an unknown command names itself and shows the short reference', async () => {
    const result = textOf(await handleTimelineTool(ctx(project), { command: 'nonsense' }))
    expect(result).toContain('Unknown command "nonsense"')
    expect(result).toContain('help all')
  })
})

describe('timeline_tool create', () => {
  test('creates a bundle at timelines/<slug>/ with the settings the caller chose', async () => {
    const result = await handleTimelineTool(ctx(project), { command: 'create --name 预告 --fps 24' })
    expect(result.isError).toBeFalsy()

    const dir = join(timelinesOf(), '预告')
    expect(existsSync(join(dir, 'index.tlml.html'))).toBe(true)
    expect(existsSync(join(dir, 'tl.json'))).toBe(false)
    expect(existsSync(join(dir, 'timeline-runtime.js'))).toBe(true)
    expect(existsSync(join(dir, 'timeline-three.js'))).toBe(true)
    const source = readFileSync(join(dir, 'index.tlml.html'), 'utf8')
    expect(source).toContain('<script type="text/tlml" id="timeline-source">')
    expect(source).toContain('<timeline width="1920" height="1080" fps="24">')

    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: `state --file ${dir} --json` }))) as {
      revision: number
      name: string
      settings: { width: number; height: number; frameRate: number }
      tracks: Array<{ id: string; kind: string; clips: unknown[]; items: unknown[] }>
    }
    expect(doc.revision).toBe(0)
    expect(doc.name).toBe('预告')
    expect(doc.settings).toEqual({ width: 1920, height: 1080, frameRate: 24 })
    expect(doc.tracks).toEqual([
      { id: 'video-1', kind: 'video', clips: [], items: [] },
    ])
  })

  test('--name chooses the folder, and a vertical size can be set in the same call', async () => {
    const result = await handleTimelineTool(ctx(project), {
      command: 'create --name 竖屏 --width 1080 --height 1920',
    })
    expect(result.isError).toBeFalsy()
    expect(existsSync(join(timelinesOf(), '竖屏', 'index.tlml.html'))).toBe(true)

    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --timeline 竖屏 --json' })))
    expect(doc.name).toBe('竖屏')
    expect(doc.settings).toEqual({ width: 1080, height: 1920, frameRate: 30 })
  })

  test('refuses a folder flag: the folder comes from --name', async () => {
    const result = await handleTimelineTool(ctx(project), {
      command: `create --name 文件夹 --path ${join(timelinesOf(), '文件夹')}`,
    })
    expect(result.isError).toBe(true)
    expect(textOf(result)).toContain('--name')
    expect(existsSync(join(timelinesOf(), '文件夹'))).toBe(false)
  })

  test('refuses to overwrite a cut that is already there', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const again = await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    expect(again.isError).toBe(true)
    expect(textOf(again)).toContain('already exists')
  })

  test('a created cut is the one state applies to, and a clip lands in it', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const applied = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]',
      ],
    })
    expect(applied.isError).toBeFalsy()

    const state = await handleTimelineTool(ctx(project), { command: 'state --json' })
    const doc = JSON.parse(textOf(state))
    expect(doc.revision).toBe(1)
    expect(doc.tracks[0].clips).toHaveLength(1)
    expect(doc.tracks[0].clips[0].src).toBe(join(bundleAssetsOf(), 'a.mp4'))

    const list = await handleTimelineTool(ctx(project), { command: 'list' })
    expect(textOf(list)).toContain('rev 1')
  })

  test('adds a sound track and places a clip on it by id', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const applied = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_track","kind":"audio"},{"op":"add_clip","src":"assets/music.mp3","duration":5,"trackId":"audio-1"}]',
      ],
    })
    expect(applied.isError).toBeFalsy()

    const state = await handleTimelineTool(ctx(project), { command: 'state --json' })
    const doc = JSON.parse(textOf(state))
    const audio = doc.tracks.find((track: { id: string }) => track.id === 'audio-1')
    expect(audio.kind).toBe('audio')
    expect(audio.clips[0].src).toBe(join(bundleAssetsOf(), 'music.mp3'))
    // The picture track is untouched by a sound clip.
    expect(doc.tracks[0].clips).toEqual([])
  })

  test('refuses a clip aimed at a track that does not exist', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const applied = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":2,"trackId":"nope"}]'],
    })
    expect(applied.isError).toBe(true)
    expect(textOf(applied)).toContain('no track nope')
  })

  test('adds a subtitle, edits it, then removes it — the agent edits the same overlays the panel shows', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const added = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_overlay","overlay":{"kind":"caption","text":"第一句","start":0,"duration":2,"preset":"subtitle"}}]',
      ],
    })
    expect(added.isError).toBeFalsy()

    const state = await handleTimelineTool(ctx(project), { command: 'state --json' })
    const doc = JSON.parse(textOf(state))
    expect(itemsOf(doc)).toHaveLength(1)
    expect(itemsOf(doc)[0].text).toBe('第一句')
    expect(itemsOf(doc)[0].preset).toBe('subtitle')
    const overlayId = itemsOf(doc)[0].id

    const changed = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"update_overlay","id":"${overlayId}","change":{"text":"改过的","start":1}}]`,
      ],
    })
    expect(changed.isError).toBeFalsy()
    const after = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(itemsOf(after)[0].text).toBe('改过的')
    expect(itemsOf(after)[0].start).toBe(1)

    const removed = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"remove_overlay","id":"${overlayId}"}]`],
    })
    expect(removed.isError).toBeFalsy()
    const empty = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(itemsOf(empty)).toEqual([])
  })

  test('adds a picture-in-picture overlay with its own box', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const added = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_overlay","overlay":{"kind":"media","src":"assets/face.mp4","start":1,"duration":3,"box":{"x":0.7,"y":0.1,"w":0.2,"h":0.2}}}]',
      ],
    })
    expect(added.isError).toBeFalsy()

    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(itemsOf(doc)[0]).toMatchObject({
      kind: 'media',
      src: join(bundleAssetsOf(), 'face.mp4'),
      start: 1,
      duration: 3,
      box: { x: 0.7, y: 0.1, w: 0.2, h: 0.2 },
    })
  })

  test('an .srt from speech recognition lands on the subtitle track, and comes back out as SRT', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    mkdirSync(sessionOf(), { recursive: true })
    writeFileSync(
      join(sessionOf(), 'voice.srt'),
      '1\n00:00:01,000 --> 00:00:03,000\n第一句\n\n2\n00:00:04,000 --> 00:00:05,500\n第二句\n',
    )

    const added = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_subtitles","path":"voice.srt"}]'],
    })
    expect(added.isError).toBeFalsy()

    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(itemsOf(doc)).toHaveLength(2)
    expect(itemsOf(doc)[0]).toMatchObject({
      kind: 'caption',
      preset: 'subtitle',
      text: '第一句',
      start: 1,
      duration: 2,
    })
    expect(itemsOf(doc)[1]).toMatchObject({ text: '第二句', start: 4, duration: 1.5 })

    const printed = await handleTimelineTool(ctx(project), { command: 'subtitles' })
    expect(printed.isError).toBeFalsy()
    expect(textOf(printed)).toContain('1\n00:00:01,000 --> 00:00:03,000\n第一句')

    const written = await handleTimelineTool(ctx(project), { command: 'subtitles --out subs/预告.srt' })
    expect(written.isError).toBeFalsy()
    const srt = readFileSync(join(sessionOf(), 'subs', '预告.srt'), 'utf8')
    expect(srt).toContain('2\n00:00:04,000 --> 00:00:05,500\n第二句')

    // SRT is the one envelope; WebVTT is refused rather than written under a name that lies.
    const vtt = await handleTimelineTool(ctx(project), { command: 'subtitles --format vtt' })
    expect(vtt.isError).toBe(true)
    expect(textOf(vtt)).toContain('SRT')

    const named = await handleTimelineTool(ctx(project), { command: 'subtitles --out subs/预告.vtt' })
    expect(named.isError).toBe(true)
    expect(textOf(named)).toContain('.srt')
  })

  test('cues from a JSON transcript take a preset and a style', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const added = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_subtitles","cues":[{"start":0,"end":2,"text":"你好"}],"style":{"fontSize":54}}]',
      ],
    })
    expect(added.isError).toBeFalsy()

    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(itemsOf(doc)[0]).toMatchObject({
      kind: 'caption',
      preset: 'subtitle',
      text: '你好',
      style: { fontSize: 54 },
    })
  })

  test('a file with no cues is refused, and nothing is written', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const refused = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_subtitles","srt":"这不是字幕"}]'],
    })
    expect(refused.isError).toBe(true)
    expect(textOf(refused)).toContain('found no cues')

    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.revision).toBe(0)
    expect(itemsOf(doc)).toEqual([])
  })

  test('every clip has its own sound, and a video can give it to an audio clip', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4,"volume":0.8}]'],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clipId = doc.tracks[0].clips[0].id
    expect(doc.tracks[0].clips[0].volume).toBe(0.8)

    const muted = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_audio","id":"${clipId}","muted":true}]`],
    })
    expect(muted.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].muted).toBe(true)

    const detached = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"detach_audio","id":"${clipId}"}]`],
    })
    expect(detached.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const audio = doc.tracks.find((track: { kind: string }) => track.kind === 'audio')
    expect(audio.clips).toHaveLength(1)
    expect(audio.clips[0]).toMatchObject({ src: join(bundleAssetsOf(), 'a.mp4'), start: 0, in: 0, duration: 4, volume: 0.8 })

    // Detaching again would double the sound, so it is refused.
    const again = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"detach_audio","id":"${clipId}"}]`],
    })
    expect(again.isError).toBe(true)
    expect(textOf(again)).toContain('already')
  })

  test('a picture-in-picture can be given sound; a text overlay cannot', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_overlay","overlay":{"kind":"media","src":"assets/face.mp4","start":0,"duration":3}}]',
      ],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const overlayId = itemsOf(doc).find((item) => item.kind === 'media')!.id

    const sound = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_audio","id":"${overlayId}","volume":0.5,"muted":false}]`],
    })
    expect(sound.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(itemsOf(doc).find((item) => item.kind === 'media')).toMatchObject({ volume: 0.5, muted: false })

    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_overlay","overlay":{"kind":"text","text":"你好","start":0,"duration":2}}]',
      ],
    })
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const textId = itemsOf(doc).find((item) => item.kind === 'text')!.id
    const refused = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_audio","id":"${textId}","muted":true}]`],
    })
    expect(refused.isError).toBe(true)
    expect(textOf(refused)).toContain('has no sound')
  })

  test('fades and track mute/solo are the same controls the panel shows', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clipId = doc.tracks[0].clips[0].id

    const faded = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_fade","id":"${clipId}","fadeIn":0.5,"fadeOut":0.8}]`],
    })
    expect(faded.isError).toBeFalsy()

    const quiet = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"set_track_audio","trackId":"video-1","muted":true}]'],
    })
    expect(quiet.isError).toBeFalsy()

    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].fade).toEqual({ fadeIn: 0.5, fadeOut: 0.8 })
    expect(doc.tracks[0].muted).toBe(true)

    const state = textOf(await handleTimelineTool(ctx(project), { command: 'state' }))
    expect(state).toContain('· muted')
    expect(state).toContain('fade 0.50/0.80s')

    const negative = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_fade","id":"${clipId}","fadeIn":-1}]`],
    })
    expect(negative.isError).toBe(true)
    expect(textOf(negative)).toContain('>= 0')
  })

  test('volume keyframes — how ducking is stored — are writable by the agent', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/bgm.mp3","duration":5}]'],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clipId = doc.tracks[0].clips[0].id

    const keyed = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_automation","id":"${clipId}","points":[{"time":0,"value":1},{"time":2,"value":0.4}]}]`,
      ],
    })
    expect(keyed.isError).toBeFalsy()

    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].automation).toEqual([
      { time: 0, value: 1 },
      { time: 2, value: 0.4 },
    ])
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'state' }))).toContain('2 keyframes')

    const cleared = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"clear_ducking","id":"${clipId}"}]`],
    })
    expect(cleared.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].automation).toBeUndefined()
  })

  test('transform and clip operations are writable by the agent', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clipId = doc.tracks[0].clips[0].id

    const transformed = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_transform","id":"${clipId}","x":0.1,"scale":1.2,"opacity":0.8}]`,
      ],
    })
    expect(transformed.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].transform).toEqual({ x: 0.1, y: 0, scale: 1.2, rotation: 0, radius: 0 })
    expect(doc.tracks[0].clips[0].opacity).toBe(0.8)

    const duplicated = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"duplicate_clip","id":"${clipId}"}]`],
    })
    expect(duplicated.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips).toHaveLength(2)

    // The first clip goes; the copy that sat after it moves to the start.
    const rippled = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"ripple_delete","id":"${clipId}"}]`],
    })
    expect(rippled.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips).toHaveLength(1)
    expect(doc.tracks[0].clips[0].start).toBe(0)
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'state' }))).toContain('transform')
  })

  test('a transition needs an adjacent predecessor, and is written on the incoming clip', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/b.mp4","duration":3}]'],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const secondId = doc.tracks[0].clips[1].id
    expect(doc.tracks[0].clips[1].start).toBe(4)

    const set = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_transition","id":"${secondId}","kind":"crossfade","duration":1}]`,
      ],
    })
    expect(set.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[1].transition).toEqual({ kind: 'crossfade', duration: 1 })
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'state' }))).toContain('· transition')

    // Centred on the cut, so it may not outrun the shorter neighbour (3s here); the reply says so.
    const clamped = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_transition","id":"${secondId}","kind":"crossfade","duration":10}]`,
      ],
    })
    expect(clamped.isError).toBeFalsy()
    expect(textOf(clamped)).toContain('Note:')
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[1].transition).toEqual({ kind: 'crossfade', duration: 3 })

    // A clip at 20s has nothing right before it.
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/c.mp4","duration":2,"start":20}]'],
    })
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const loneId = doc.tracks[0].clips[2].id
    const refused = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_transition","id":"${loneId}","kind":"dip-black","duration":0.5}]`,
      ],
    })
    expect(refused.isError).toBe(true)
    expect(textOf(refused)).toContain('adjacent')
  })

  test('sound crossfades, track mix and whole-cut fade are agent-writable and visible in state', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_track","kind":"audio"},' +
          '{"op":"add_clip","src":"assets/bgm-1.mp3","duration":4,"trackId":"audio-1"},' +
          '{"op":"add_clip","src":"assets/bgm-2.mp3","duration":4,"trackId":"audio-1"}]',
      ],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const track = doc.tracks.find((candidate: { id: string }) => candidate.id === 'audio-1')
    const secondId = track.clips[1].id
    const applied = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'set_audio_transition', id: secondId, kind: 'crossfade', duration: 1 },
          { op: 'set_track_audio', trackId: 'audio-1', volume: 0.8, fadeIn: 0.5, fadeOut: 2 },
          { op: 'set_master_fade', fadeIn: 0.8, fadeOut: 1.5 },
        ]),
      ],
    })
    expect(applied.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.settings.masterFade).toEqual({ fadeIn: 0.8, fadeOut: 1.5 })
    const audio = doc.tracks.find((candidate: { id: string }) => candidate.id === 'audio-1')
    expect(audio.volume).toBe(0.8)
    expect(audio.fade).toEqual({ fadeIn: 0.5, fadeOut: 2 })
    expect(audio.clips[1].audioTransition).toEqual({ kind: 'crossfade', duration: 1 })
    const state = textOf(await handleTimelineTool(ctx(project), { command: 'state' }))
    expect(state).toContain('master fade 0.80/1.50s')
    expect(state).toContain('vol 80%')
    expect(state).toContain('audio-transition crossfade 30f')

    // Centred on the cut: it may not exceed twice the shorter neighbour (4s → 8s), and says so.
    const clamped = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([{ op: 'set_audio_transition', id: secondId, duration: 10 }]),
      ],
    })
    expect(clamped.isError).toBeFalsy()
    expect(textOf(clamped)).toContain('Note:')
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(
      doc.tracks.find((candidate: { id: string }) => candidate.id === 'audio-1').clips[1].audioTransition,
    ).toEqual({ kind: 'crossfade', duration: 8 })

    const cleared = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'clear_audio_transition', id: secondId },
          { op: 'set_master_fade', fadeIn: 0, fadeOut: 0 },
        ]),
      ],
    })
    expect(cleared.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(
      doc.tracks.find((candidate: { id: string }) => candidate.id === 'audio-1').clips[1].audioTransition,
    ).toBeUndefined()
    expect(doc.settings.masterFade).toBeUndefined()

    // A lone clip cannot have a crossfade until something precedes it on its track.
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/lone.mp3","duration":2,"start":20,"trackId":"audio-1"}]'],
    })
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const loneId = doc.tracks.find((candidate: { id: string }) => candidate.id === 'audio-1').clips[2].id
    const refused = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([{ op: 'set_audio_transition', id: loneId, duration: 0.5 }]),
      ],
    })
    expect(refused.isError).toBe(true)
    expect(textOf(refused)).toContain('adjacent')
  })

  test('tracks can be hidden, locked and reordered — and a lock refuses clip edits', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clipId = doc.tracks[0].clips[0].id

    const named = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"set_track","trackId":"video-1","hidden":true}]',
      ],
    })
    expect(named.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].hidden).toBe(true)
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'state' }))).toContain('· hidden')

    // A second track arrives above the first; moving the first after it raises the first.
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_track","kind":"video"}]'],
    })
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks.map((track: { id: string }) => track.id)).toEqual([
      'video-1',
      'video-2',
    ])
    const moved = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"move_track","trackId":"video-1","index":1}]'],
    })
    expect(moved.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks.map((track: { id: string }) => track.id)).toEqual([
      'video-2',
      'video-1',
    ])

    // Locking video-1 refuses a clip edit on it, and unlocking restores the write.
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"set_track","trackId":"video-1","locked":true}]'],
    })
    const blocked = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_audio","id":"${clipId}","volume":0.5}]`,
      ],
    })
    expect(blocked.isError).toBe(true)
    expect(textOf(blocked)).toContain('locked')

    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"set_track","trackId":"video-1","locked":false}]'],
    })
    const allowed = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_audio","id":"${clipId}","volume":0.5}]`],
    })
    expect(allowed.isError).toBeFalsy()
  })

  test('a track can be removed with its clips, but the cut keeps a video track', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_track","kind":"video"}]'],
    })
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_clip","src":"assets/b.mp4","duration":2,"trackId":"video-2"}]',
      ],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks).toHaveLength(2)

    const removed = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"remove_track","trackId":"video-2"}]'],
    })
    expect(removed.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks.map((track: { id: string }) => track.id)).toEqual(['video-1'])
    expect(doc.tracks[0].clips).toHaveLength(1)

    // The picture must have somewhere to live: the last video track is refused.
    const last = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"remove_track","trackId":"video-1"}]'],
    })
    expect(last.isError).toBe(true)
    expect(textOf(last)).toContain('only video track')
  })

  test('cut_at cuts every track at a beat grid in one write', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })

    const cut = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"cut_at","times":[1,2,3,3.02]}]'],
    })
    expect(cut.isError).toBeFalsy()
    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips.map((clip: { start: number }) => clip.start)).toEqual([0, 1, 2, 3])

    // A grid that lands on no clip is refused instead of writing nothing.
    const empty = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"cut_at","times":[99]}]'],
    })
    expect(empty.isError).toBe(true)
    expect(textOf(empty)).toContain('no clip')
  })

  test('a colour grade is writable, shown in state, and can be cleared', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clipId = doc.tracks[0].clips[0].id

    const graded = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_effect","id":"${clipId}","preset":"mono"}]`],
    })
    expect(graded.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].effect).toEqual({ preset: 'mono' })
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'state' }))).toContain('· effect')

    // A value on top of the preset pins that number; the preset still names the look.
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_effect","id":"${clipId}","brightness":1.2}]`],
    })
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].effect.brightness).toBeCloseTo(1.2)
    expect(doc.tracks[0].clips[0].effect.preset).toBe('mono')

    // An unknown preset is refused rather than silently ignored.
    const unknown = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_effect","id":"${clipId}","preset":"wobble"}]`],
    })
    expect(unknown.isError).toBe(true)

    const cleared = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_effect","id":"${clipId}","clear":true}]`],
    })
    expect(cleared.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].effect).toBeUndefined()
  })

  test('fcpxml prints or writes the timeline for another editor', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })

    const printed = await handleTimelineTool(ctx(project), { command: 'fcpxml' })
    expect(printed.isError).toBeFalsy()
    expect(textOf(printed)).toContain('<fcpxml version="1.9">')
    // Sources are absolute, because the file is read outside the project.
    expect(textOf(printed)).toContain('file:///')

    const written = await handleTimelineTool(ctx(project), { command: 'fcpxml --out exports/cut.fcpxml' })
    expect(written.isError).toBeFalsy()
    expect(existsSync(join(sessionOf(), 'exports', 'cut.fcpxml'))).toBe(true)
  })

  test('a clip tone merges, shows in state, and clears', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clipId = doc.tracks[0].clips[0].id

    const toned = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_audio_effect","id":"${clipId}","highpass":120,"compress":true}]`,
      ],
    })
    expect(toned.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].audioEffect).toEqual({ highpass: 120, compress: true })
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'state' }))).toContain('· tone')

    // A second write merges instead of replacing the first.
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_audio_effect","id":"${clipId}","bass":-3.5}]`],
    })
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].audioEffect).toEqual({
      highpass: 120,
      compress: true,
      bass: -3.5,
    })

    // Low-pass and compressor shaping merge in the same way.
    const shaped = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_audio_effect","id":"${clipId}","lowpass":8000,"threshold":-18,"ratio":6,"attack":0.01,"release":0.4}]`,
      ],
    })
    expect(shaped.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].audioEffect).toEqual({
      highpass: 120,
      compress: true,
      bass: -3.5,
      lowpass: 8000,
      threshold: -18,
      ratio: 6,
      attack: 0.01,
      release: 0.4,
    })

    const cleared = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_audio_effect","id":"${clipId}","clear":true}]`],
    })
    expect(cleared.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].audioEffect).toBeUndefined()
  })

  test('speed is writable, keeps the source window and ripples by default', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_clip","src":"assets/a.mp4","duration":4},{"op":"add_clip","src":"assets/b.mp4","duration":2}]',
      ],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clipId = doc.tracks[0].clips[0].id

    const fast = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_speed","id":"${clipId}","speed":2}]`],
    })
    expect(fast.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    // The source window is kept, so the timeline piece halves.
    expect(doc.tracks[0].clips[0].speed).toBe(2)
    expect(doc.tracks[0].clips[0].duration).toBe(2)
    // The rest of the track follows, so the packed cut stays packed.
    expect(doc.tracks[0].clips[1].start).toBe(2)
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'state' }))).toContain('· 2x')

    const alone = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_speed","id":"${clipId}","speed":4,"ripple":false}]`],
    })
    expect(alone.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].duration).toBe(1)
    expect(doc.tracks[0].clips[1].start).toBe(2)

    const invalid = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_speed","id":"${clipId}","speed":0}]`],
    })
    expect(invalid.isError).toBe(true)
  })

  test('speed is refused on a still and on a held frame', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_clip","src":"assets/poster.png","duration":2},{"op":"add_clip","src":"assets/a.mp4","duration":4}]',
      ],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const stillId = doc.tracks[0].clips[0].id as string
    const clipId = doc.tracks[0].clips[1].id as string

    const still = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_speed","id":"${stillId}","speed":2}]`],
    })
    expect(still.isError).toBe(true)
    expect(textOf(still)).toContain('still')

    const frozen = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"freeze_frame","id":"${clipId}","at":3,"duration":1}]`],
    })
    expect(frozen.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const hold = doc.tracks[0].clips.find((clip: { freeze?: boolean }) => clip.freeze)
    const held = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_speed","id":"${hold.id}","speed":2}]`],
    })
    expect(held.isError).toBe(true)
    expect(textOf(held)).toContain('held frame')
  })
})

describe('timeline_tool trim_clip edges', () => {
  afterEach(() => setTimelineProbe(null))

  const cut = async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    return doc.tracks[0].clips[0].id as string
  }

  test('head/tail are timeline seconds and respect speed', async () => {
    const id = await cut()
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_speed","id":"${id}","speed":2}]`],
    })
    const applied = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"trim_clip","id":"${id}","head":0.5,"tail":0.2}]`],
    })
    expect(applied.isError).toBeFalsy()
    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clip = doc.tracks[0].clips[0]
    expect(clip.start).toBeCloseTo(0.5)
    // Half a timeline second of a 2x piece is one source second.
    expect(clip.in).toBeCloseTo(1)
    expect(clip.duration).toBeCloseTo(1.3)
  })

  test('refuses to mix edges with the raw window, or to trim the piece away', async () => {
    const id = await cut()
    const mixed = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"trim_clip","id":"${id}","head":1,"in":2}]`],
    })
    expect(mixed.isError).toBe(true)
    expect(textOf(mixed)).toContain('not both')

    const whole = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"trim_clip","id":"${id}","head":2,"tail":2}]`],
    })
    expect(whole.isError).toBe(true)
    expect(textOf(whole)).toContain('shorter than')
  })

  test('refuses a window that runs past the source', async () => {
    const id = await cut()
    setTimelineProbe(async (paths) => paths.map((path) => ({ path, duration: 4 })))

    const over = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"trim_clip","id":"${id}","in":2,"duration":3}]`],
    })
    expect(over.isError).toBe(true)
    expect(textOf(over)).toContain('past the source')
    expect(textOf(over)).toContain('4.00s')

    const fits = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"trim_clip","id":"${id}","in":1,"duration":3}]`],
    })
    expect(fits.isError).toBeFalsy()
  })

  test('counts speed when measuring the window', async () => {
    const id = await cut()
    setTimelineProbe(async (paths) => paths.map((path) => ({ path, duration: 4 })))
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_speed","id":"${id}","speed":2}]`],
    })

    // 1s in + 2s × 2 = 5s of material, but the file is 4s.
    const over = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"trim_clip","id":"${id}","in":1,"duration":2}]`],
    })
    expect(over.isError).toBe(true)
    expect(textOf(over)).toContain('× 2x')

    const fits = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"trim_clip","id":"${id}","in":1,"duration":1.5}]`],
    })
    expect(fits.isError).toBeFalsy()
  })
})

describe('timeline_tool probe', () => {
  afterEach(() => setTimelineProbe(null))

  test('reads duration, shape and frame count from the host', async () => {
    setTimelineProbe(async (paths) =>
      paths.map((path) => ({
        path,
        duration: 12.5,
        width: 1920,
        height: 1080,
        fps: 29.97,
        frameCount: 375,
        codec: 'avc',
        hasAudio: true,
      })),
    )

    const result = await handleTimelineTool(ctx(project), { command: 'probe --src assets/a.mp4' })
    expect(result.isError).toBeFalsy()
    expect(textOf(result)).toContain('12.500s')
    expect(textOf(result)).toContain('1920×1080')
    expect(textOf(result)).toContain('29.970fps')
    expect(textOf(result)).toContain('375 frames')
    expect(textOf(result)).toContain('avc')
  })

  test('refuses in words on a host with no probe, and calls images stills', async () => {
    const missing = await handleTimelineTool(ctx(project), { command: 'probe --src assets/a.mp4' })
    expect(missing.isError).toBe(true)
    expect(textOf(missing)).toContain('探测器')

    const still = await handleTimelineTool(ctx(project), { command: 'probe --src assets/poster.png' })
    expect(still.isError).toBeFalsy()
    expect(textOf(still)).toContain('still image')
  })
})

describe('timeline_tool subtitle batches', () => {
  const withSubtitles = async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          {
            op: 'add_subtitles',
            cues: [
              { start: 0, end: 2, text: '第一句' },
              { start: 2, end: 4, text: '第二句 AI' },
            ],
          },
          {
            op: 'add_overlay',
            overlay: { kind: 'text', text: '标题', start: 0, duration: 2, preset: 'title' },
          },
        ]),
      ],
    })
  }

  test('shift and replace move dialogue, never the title', async () => {
    await withSubtitles()
    const applied = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'shift_subtitles', by: 0.5 },
          { op: 'replace_subtitle_text', find: 'ai', replace: '人工智能' },
        ]),
      ],
    })
    expect(applied.isError).toBeFalsy()

    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(itemsOf(doc)[0].start).toBe(0.5)
    expect(itemsOf(doc)[1].start).toBe(2.5)
    expect(itemsOf(doc)[1].text).toBe('第二句 人工智能')
    expect(itemsOf(doc)[2].start).toBe(0)
    expect(itemsOf(doc)[2].text).toBe('标题')
  })

  test('clear_subtitles removes the old transcript in range, then entirely — a retake in two ops', async () => {
    await withSubtitles()

    const ranged = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"clear_subtitles","from":2}]'],
    })
    expect(ranged.isError).toBeFalsy()
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(itemsOf(doc).map((overlay) => overlay.text)).toEqual(['第一句', '标题'])

    const rest = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"clear_subtitles"}]'],
    })
    expect(rest.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(itemsOf(doc).map((overlay) => overlay.text)).toEqual(['标题'])

    // Nothing left to clear is refused instead of writing an empty batch.
    const empty = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"clear_subtitles"}]'],
    })
    expect(empty.isError).toBe(true)
    expect(textOf(empty)).toContain('no subtitle overlays')
  })

  test('dedupe keeps the longer copy and style applies to every subtitle', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    // Overlaps come from an older file (writes now refuse them): hand the source a duplicate pair
    // to prove the cleanup op still repairs existing documents.
    writeFileSync(
      join(timelinesOf(), '预告', 'index.tlml.html'),
      '<timeline width="1080" height="1920" fps="30">' +
        '<track kind="video"></track>' +
        '<track kind="caption">' +
        '<cue preset="subtitle" at="1s" for="1s">重复</cue>' +
        '<cue preset="subtitle" at="1.01s" for="0.4s">重复</cue>' +
        '</track>' +
        '<track kind="text"><title at="0s" for="2s" preset="title">标题</title></track>' +
        '</timeline>',
    )

    const applied = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'dedupe_subtitles', window: 0.05 },
          { op: 'style_subtitles', style: { fontSize: 60, color: '#ffe066' } },
        ]),
      ],
    })
    expect(applied.isError).toBeFalsy()

    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const subtitles = itemsOf(doc).filter((overlay: { preset?: string }) => overlay.preset === 'subtitle')
    expect(subtitles).toHaveLength(1)
    expect(subtitles[0].duration).toBe(1)
    expect(subtitles[0]!.style!.fontSize).toBe(60)
    const title = itemsOf(doc).find((overlay) => overlay.text === '标题')
    expect(title!.style).toBeUndefined()
  })

  test('a second caption track is another language: batches, move_overlay and SRT can name one track', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const added = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'add_track', kind: 'caption' },
          { op: 'add_track', kind: 'caption' },
          { op: 'add_subtitles', cues: [{ start: 0, end: 2, text: '你好' }] },
          { op: 'add_subtitles', trackId: 'caption-2', cues: [{ start: 3, end: 5, text: 'Hello' }] },
        ]),
      ],
    })
    expect(added.isError).toBeFalsy()

    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const chinese = itemsOf(doc).find((overlay: { text?: string }) => overlay.text === '你好')
    expect(doc.tracks.find((track: { items: Array<{ text?: string }> }) =>
      track.items.some((item) => item.text === '你好'),
    ).id).toBe('caption-1')
    expect(doc.tracks.find((track: { items: Array<{ text?: string }> }) =>
      track.items.some((item) => item.text === 'Hello'),
    ).id).toBe('caption-2')

    // One track exports as one language, not a merged file.
    const srt = textOf(await handleTimelineTool(ctx(project), { command: 'subtitles --track caption-2' }))
    expect(srt).toContain('Hello')
    expect(srt).not.toContain('你好')

    const moved = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([{ op: 'move_overlay', id: chinese!.id, trackId: 'caption-2' }]),
      ],
    })
    expect(moved.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks.find((track: { items: Array<{ id: string }> }) =>
      track.items.some((item) => item.id === chinese!.id),
    ).id).toBe('caption-2')

    // A batch scoped to the track leaves the other language alone; then clears just that track.
    const cleared = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"clear_subtitles","trackId":"caption-2"}]'],
    })
    expect(cleared.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(itemsOf(doc)).toHaveLength(0)

    const wrongTrack = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_subtitles","trackId":"video-1","cues":[{"start":0,"end":1,"text":"x"}]}]',
      ],
    })
    expect(wrongTrack.isError).toBe(true)
    expect(textOf(wrongTrack)).toContain('caption track')
  })

  test('a template supplies the look, and an unknown id is refused', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const applied = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_overlay","overlay":{"template":"impact","text":"第 1 集","start":0,"duration":2}}]',
      ],
    })
    expect(applied.isError).toBeFalsy()

    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(itemsOf(doc)[0]!.text).toBe('第 1 集')
    expect(itemsOf(doc)[0]!.style!.fontSize).toBe(120)
    expect(itemsOf(doc)[0]!.animation!.preset).toBe('scale')

    const bad = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_overlay","overlay":{"template":"nope","start":0,"duration":2}}]',
      ],
    })
    expect(bad.isError).toBe(true)
    expect(textOf(bad)).toContain('unknown text template')
  })
})

describe('timeline_tool composition size', () => {
  test('set_settings scales typography, and rescale:false changes the canvas alone', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_overlay","overlay":{"kind":"text","text":"字","start":0,"duration":2,"style":{"fontSize":46}}}]',
      ],
    })

    const applied = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"set_settings","width":1080,"height":1920}]'],
    })
    expect(applied.isError).toBeFalsy()
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.settings).toEqual({ width: 1080, height: 1920, frameRate: 30 })
    // 1920 / 1080 by the height, so the words keep their share of the frame.
    expect(itemsOf(doc)[0]!.style!.fontSize).toBeCloseTo(81.8)

    const alone = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"set_settings","width":1920,"height":1080,"rescale":false}]',
      ],
    })
    expect(alone.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.settings.width).toBe(1920)
    expect(itemsOf(doc)[0]!.style!.fontSize).toBeCloseTo(81.8)
  })
})

describe('frame-accurate batches', () => {
  test('clip times snap to the grid, and a frame-rate change re-grids them', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_clip","src":"assets/a.mp4","duration":1.13,"start":0.17,"in":0.11}]',
      ],
    })

    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].start).toBeCloseTo(5 / 30)
    expect(doc.tracks[0].clips[0].in).toBeCloseTo(0.11)
    expect(doc.tracks[0].clips[0].duration).toBeCloseTo(34 / 30)

    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"set_settings","frameRate":24}]'],
    })
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].duration).toBeCloseTo(27 / 24)
    expect(doc.tracks[0].clips[0].in).toBeCloseTo(0.11)
  })
})

describe('timeline_tool snapshot', () => {
  afterEach(() => setTimelineSnapshot(null))

  test('refuses in words on a host with no renderer', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    const result = await handleTimelineTool(ctx(project), { command: 'snapshot --at 1' })
    expect(result.isError).toBe(true)
    expect(textOf(result)).toContain('渲染器')
  })

  test('asks the host for the frame and answers where it landed', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })

    const asked: { at?: number; outPath?: string; src?: string; maxEdge?: number } = {}
    setTimelineSnapshot(async (input) => {
      asked.at = input.at
      asked.outPath = input.outPath
      asked.src = input.pathOf('assets/a.mp4')
      asked.maxEdge = input.maxEdge
      return { ok: true, path: input.outPath, width: 960, height: 540 }
    })

    const result = await handleTimelineTool(ctx(project), { command: 'snapshot --at 1.5 --max-edge 960' })
    expect(result.isError).toBeFalsy()
    expect(asked.at).toBe(1.5)
    expect(asked.maxEdge).toBe(960)
    expect(asked.src?.endsWith('a.mp4')).toBe(true)
    // The frame lands beside the cut by default, named for the moment.
    expect(asked.outPath).toBe(join(timelinesOf(), 'frames', '预告-1.500.jpg'))
    expect(textOf(result)).toContain(asked.outPath!)
    expect(textOf(result)).toContain('960×540')
  })

  test('--transparent asks for a transparent PNG and names the default file .png', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 贴纸' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    const asked: { transparent?: boolean; outPath?: string } = {}
    setTimelineSnapshot(async (input) => {
      asked.transparent = input.transparent
      asked.outPath = input.outPath
      return { ok: true, path: input.outPath, width: 960, height: 540 }
    })
    const result = await handleTimelineTool(ctx(project), { command: 'snapshot --at 1 --transparent' })
    expect(result.isError).toBeFalsy()
    expect(asked.transparent).toBe(true)
    expect(asked.outPath).toBe(join(timelinesOf(), 'frames', '贴纸-1.000.png'))
    expect(textOf(result)).toContain('transparent PNG')

    const wrongName = await handleTimelineTool(ctx(project), {
      command: 'snapshot --at 1 --transparent --out frames/a.jpg',
    })
    expect(wrongName.isError).toBe(true)
    expect(textOf(wrongName)).toContain('PNG')
  })

  test('--format webp writes a transparent WebP and --transparent rejects jpeg', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 贴纸' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    const asked: { transparent?: boolean; format?: string; outPath?: string } = {}
    setTimelineSnapshot(async (input) => {
      asked.transparent = input.transparent
      asked.format = input.format
      asked.outPath = input.outPath
      return { ok: true, path: input.outPath, width: 960, height: 540 }
    })
    const result = await handleTimelineTool(ctx(project), {
      command: 'snapshot --at 1 --transparent --format webp',
    })
    expect(result.isError).toBeFalsy()
    expect(asked.transparent).toBe(true)
    expect(asked.format).toBe('webp')
    expect(asked.outPath).toBe(join(timelinesOf(), 'frames', '贴纸-1.000.webp'))
    expect(textOf(result)).toContain('transparent WebP')

    const conflict = await handleTimelineTool(ctx(project), {
      command: 'snapshot --at 1 --transparent --format jpeg',
    })
    expect(conflict.isError).toBe(true)
    expect(textOf(conflict)).toContain('--format png or webp')

    const badFormat = await handleTimelineTool(ctx(project), {
      command: 'snapshot --at 1 --format bmp',
    })
    expect(badFormat.isError).toBe(true)

    // The output extension picks the encoding when --format is not stated, and conflicts refuse.
    const pngName = await handleTimelineTool(ctx(project), {
      command: 'snapshot --at 1 --out frames/still.png',
    })
    expect(pngName.isError).toBeFalsy()
    expect(asked.format).toBe('png')
    expect(asked.transparent).toBeUndefined()

    const webpName = await handleTimelineTool(ctx(project), {
      command: 'snapshot --at 1 --transparent --out frames/still.webp',
    })
    expect(webpName.isError).toBeFalsy()
    expect(asked.format).toBe('webp')
    expect(asked.transparent).toBe(true)

    const mismatch = await handleTimelineTool(ctx(project), {
      command: 'snapshot --at 1 --format webp --out frames/still.png',
    })
    expect(mismatch.isError).toBe(true)
    expect(textOf(mismatch)).toContain('WebP')
  })

  test('refuses a moment past the end instead of drawing a black frame', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    setTimelineSnapshot(async (input) => ({ ok: true, path: input.outPath, width: 960, height: 540 }))

    const result = await handleTimelineTool(ctx(project), { command: 'snapshot --at 9' })
    expect(result.isError).toBe(true)
    expect(textOf(result)).toContain('4.00s long')
  })

  test('--clip --edge names the boundary frame and the source second it drew', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const id = doc.tracks[0].clips[0].id as string
    const asked: number[] = []
    setTimelineSnapshot(async (input) => {
      asked.push(input.at)
      return { ok: true, path: input.outPath, width: 960, height: 540 }
    })

    const first = await handleTimelineTool(ctx(project), {
      command: ['snapshot', '--clip', id, '--edge', 'first'],
    })
    expect(first.isError).toBeFalsy()
    expect(textOf(first)).toContain('first frame')
    expect(textOf(first)).toContain('source 0.000s')
    expect(asked[0]).toBe(0)

    const last = await handleTimelineTool(ctx(project), {
      command: ['snapshot', '--clip', id, '--edge', 'last'],
    })
    expect(last.isError).toBeFalsy()
    expect(textOf(last)).toContain('last frame')
    // Sampled just inside the piece, so the decoder's last frame is the one drawn.
    expect(asked[1]).toBeCloseTo(3.999, 3)
    expect(textOf(last)).toContain(join(timelinesOf(), 'frames', `预告-${id}-last.jpg`))
  })

  test('--edge needs --clip, and --clip does not mix with --at', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    setTimelineSnapshot(async (input) => ({ ok: true, path: input.outPath, width: 960, height: 540 }))

    const orphan = await handleTimelineTool(ctx(project), { command: 'snapshot --edge last' })
    expect(orphan.isError).toBe(true)
    expect(textOf(orphan)).toContain('--edge needs --clip')

    const both = await handleTimelineTool(ctx(project), { command: 'snapshot --at 1 --clip clip-x' })
    expect(both.isError).toBe(true)
    expect(textOf(both)).toContain('not both')
  })
})

describe('timeline_tool analyze', () => {
  afterEach(() => setTimelineSnapshot(null))

  const cut = async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
  }

  test('refuses in words on a host with no renderer', async () => {
    await cut()
    const result = await handleTimelineTool(ctx(project), { command: 'analyze' })
    expect(result.isError).toBe(true)
    expect(textOf(result)).toContain('渲染器')
  })

  test('measures a cut from rendered frames and answers the same analysis JSON shape', async () => {
    await cut()
    const sharp = (await import('sharp')).default
    const solid = {
      red: await sharp({ create: { width: 64, height: 64, channels: 4, background: { r: 230, g: 20, b: 20, alpha: 1 } } })
        .jpeg({ quality: 95 })
        .toBuffer(),
      blue: await sharp({ create: { width: 64, height: 64, channels: 4, background: { r: 20, g: 40, b: 230, alpha: 1 } } })
        .jpeg({ quality: 95 })
        .toBuffer(),
    }
    const asked: number[] = []
    setTimelineSnapshot(async (input) => {
      asked.push(input.at)
      writeFileSync(input.outPath, input.at < 2 ? solid.red : solid.blue)
      return { ok: true, path: input.outPath, width: 64, height: 64 }
    })
    const result = await handleTimelineTool(ctx(project), { command: ['analyze', '--fps', '5'] })
    expect(result.isError).toBeFalsy()
    const answer = JSON.parse(textOf(result)) as {
      ok: boolean
      name: string
      picture: { width: number; height: number }
      samples: number
      cuts: Array<{ type: string; tMs: number }>
      peaks: unknown[]
    }
    expect(answer.ok).toBe(true)
    expect(answer.name).toBe('预告')
    expect(answer.picture).toEqual({ width: 1920, height: 1080 })
    expect(answer.samples).toBe(21)
    expect(answer.hintCuts.length).toBeGreaterThanOrEqual(1)
    expect(answer.hintCuts[0]!.heuristicType).toBe('hard_cut')
    expect(asked[0]).toBe(0)
  })

  test('validates the window and ranges', async () => {
    await cut()
    setTimelineSnapshot(async (input) => ({ ok: true, path: input.outPath, width: 64, height: 64 }))
    const badWindow = await handleTimelineTool(ctx(project), { command: 'analyze --from 3 --to 1' })
    expect(badWindow.isError).toBe(true)
    expect(textOf(badWindow)).toContain('--from < --to')
    const badFps = await handleTimelineTool(ctx(project), { command: 'analyze --fps 50' })
    expect(badFps.isError).toBe(true)
    expect(textOf(badFps)).toContain('--fps')
  })

  test('names a timeline by its id as well as by path', async () => {
    await cut()
    const state = await handleTimelineTool(ctx(project), { command: 'state --timeline 预告 --json' })
    expect(state.isError).toBeFalsy()
    expect(JSON.parse(textOf(state)).name).toBe('预告')
    // `--file` still resolves an existing timeline for older calls.
    const legacy = await handleTimelineTool(ctx(project), { command: 'state --file 预告 --json' })
    expect(legacy.isError).toBeFalsy()
    setTimelineSnapshot(async (input) => ({ ok: true, path: input.outPath, width: 64, height: 64 }))
    const analyzed = await handleTimelineTool(ctx(project), { command: 'analyze --timeline 预告 --fps 1' })
    // The mock frame has no JPEG bytes, so decoding refuses — but the id resolved and frames were drawn.
    expect(textOf(analyzed)).not.toContain('No timeline at')
    expect(textOf(analyzed)).not.toContain('is not a timeline source')
  })
})

describe('timeline_tool export', () => {
  afterEach(() => setTimelineExportHost(null))

  const cut = async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
  }

  const job = (overrides: Partial<TimelineExportJob> = {}): TimelineExportJob => ({
    id: 'export-1',
    sessionId: 's1',
    name: '预告',
    outPath: join(timelinesOf(), 'exports', '预告-x.mp4'),
    container: 'mp4',
    audioOnly: false,
    status: 'running',
    startedAt: Date.now(),
    ...overrides,
  })

  test('refuses in words on a host with no encoder', async () => {
    await cut()
    const result = await handleTimelineTool(ctx(project), { command: 'export' })
    expect(result.isError).toBe(true)
    expect(textOf(result)).toContain('渲染器')
  })

  test('starts a job and answers at once, without waiting for the file', async () => {
    await cut()
    const asked: { outPath?: string; container?: string; audioOnly?: boolean; src?: string; sessionId?: string } = {}
    setTimelineExportHost({
      start: (input) => {
        asked.outPath = input.outPath
        asked.container = input.container
        asked.audioOnly = input.audioOnly
        asked.src = input.pathOf('assets/a.mp4')
        asked.sessionId = input.sessionId
        return job({ outPath: input.outPath, container: input.container, name: input.name })
      },
      status: () => null,
      list: () => [],
      cancel: () => false,
    })

    const result = await handleTimelineTool(ctx(project), { command: 'export' })
    expect(result.isError).toBeFalsy()
    expect(textOf(result)).toContain('Rendering started')
    expect(textOf(result)).toContain('export-1')
    expect(asked.sessionId).toBe('s1')
    expect(asked.container).toBe('mp4')
    expect(asked.audioOnly).toBeUndefined()
    expect(asked.outPath?.startsWith(join(timelinesOf(), 'exports'))).toBe(true)
    expect(asked.outPath?.endsWith('.mp4')).toBe(true)
    expect(asked.src?.endsWith('a.mp4')).toBe(true)
  })

  test('--container gif renders a transparent sticker with the sticker preset', async () => {
    await cut()
    const asked: Array<{
      container?: string
      outPath?: string
      options?: unknown
      audioOnly?: boolean
      transparent?: boolean
    }> = []
    setTimelineExportHost({
      start: (input) => {
        asked.push({
          container: input.container,
          outPath: input.outPath,
          options: input.options,
          audioOnly: input.audioOnly,
          transparent: input.transparent,
        })
        return job({ outPath: input.outPath, container: input.container, name: input.name })
      },
      status: () => null,
      list: () => [],
      cancel: () => false,
    })
    const result = await handleTimelineTool(ctx(project), {
      command: 'export --container gif --preset sticker',
    })
    expect(result.isError).toBeFalsy()
    expect(asked[0]?.container).toBe('gif')
    expect(asked[0]?.outPath?.endsWith('.gif')).toBe(true)
    expect(asked[0]?.options).toMatchObject({ width: 512, height: 512, fps: 15 })
    expect(textOf(result)).toContain('gif')

    // Naming the file `.gif` picks the container without a flag.
    await handleTimelineTool(ctx(project), { command: 'export --out exports/x.gif' })
    expect(asked[1]?.container).toBe('gif')

    const conflict = await handleTimelineTool(ctx(project), {
      command: 'export --container gif --audio-only',
    })
    expect(conflict.isError).toBe(true)

    // WebP is the same sticker with 8-bit alpha; `.webp` picks it without a flag.
    const webp = await handleTimelineTool(ctx(project), {
      command: 'export --container webp --preset sticker-small',
    })
    expect(webp.isError).toBeFalsy()
    expect(asked[2]?.container).toBe('webp')
    expect(asked[2]?.outPath?.endsWith('.webp')).toBe(true)
    expect(asked[2]?.options).toMatchObject({ width: 240, height: 240, fps: 12 })
    expect(textOf(webp)).toContain('webp')

    await handleTimelineTool(ctx(project), { command: 'export --out exports/x.webp' })
    expect(asked[3]?.container).toBe('webp')

    // `--transparent` keeps the alpha channel for WebM overlays; MP4 refuses it.
    const alpha = await handleTimelineTool(ctx(project), {
      command: 'export --container webm --transparent --out exports/cut.webm',
    })
    expect(alpha.isError).toBeFalsy()
    expect(asked[4]?.container).toBe('webm')
    expect(asked[4]?.transparent).toBe(true)
    expect(textOf(alpha)).toContain('(transparent)')

    const opaqueWebm = await handleTimelineTool(ctx(project), {
      command: 'export --container webm --out exports/opaque.webm',
    })
    expect(opaqueWebm.isError).toBeFalsy()
    expect(asked[5]?.container).toBe('webm')
    expect(asked[5]?.transparent).toBeUndefined()

    const mp4 = await handleTimelineTool(ctx(project), {
      command: 'export --container mp4 --transparent',
    })
    expect(mp4.isError).toBe(true)
    expect(textOf(mp4)).toContain('MP4 has no alpha channel')

    const gifAlpha = await handleTimelineTool(ctx(project), {
      command: 'export --container gif --transparent',
    })
    expect(gifAlpha.isError).toBe(true)
    expect(textOf(gifAlpha)).toContain('already transparent')
  })

  test('a preset sets the delivery spec; explicit numbers win over it', async () => {
    await cut()
    const asked: Array<{ options?: unknown; outPath?: string }> = []
    setTimelineExportHost({
      start: (input) => {
        asked.push({ options: input.options, outPath: input.outPath })
        return job({ outPath: input.outPath, container: input.container, name: input.name })
      },
      status: () => null,
      list: () => [],
      cancel: () => false,
    })

    const result = await handleTimelineTool(ctx(project), { command: 'export --preset vertical' })
    expect(result.isError).toBeFalsy()
    expect(asked[0]?.options).toMatchObject({
      width: 1080,
      height: 1920,
      fps: 30,
      bitrate: 6_000_000,
    })

    await handleTimelineTool(ctx(project), {
      command: 'export --preset vertical --width 720 --fps 60 --bitrate 3000',
    })
    expect(asked[1]?.options).toMatchObject({
      width: 720,
      height: 1920,
      fps: 60,
      bitrate: 3_000_000,
    })
  })

  test('a comma list of presets renders one file per delivery spec', async () => {
    await cut()
    const asked: Array<{ options?: unknown; outPath?: string }> = []
    setTimelineExportHost({
      start: (input) => {
        asked.push({ options: input.options, outPath: input.outPath })
        return job({
          id: `export-${asked.length}`,
          outPath: input.outPath,
          container: input.container,
          name: input.name,
        })
      },
      status: () => null,
      list: () => [],
      cancel: () => false,
    })

    const result = await handleTimelineTool(ctx(project), { command: 'export --preset vertical,square' })
    expect(result.isError).toBeFalsy()
    expect(asked).toHaveLength(2)
    expect(asked[0]?.outPath).toContain('-vertical')
    expect(asked[1]?.outPath).toContain('-square')
    expect(textOf(result)).toContain('2 versions')
  })

  test('an unknown preset is named back with the choices', async () => {
    await cut()
    setTimelineExportHost({
      start: () => job(),
      status: () => null,
      list: () => [],
      cancel: () => false,
    })

    const result = await handleTimelineTool(ctx(project), { command: 'export --preset tiktok' })
    expect(result.isError).toBe(true)
    expect(textOf(result)).toContain('Unknown --preset tiktok')
    expect(textOf(result)).toContain('vertical')
  })

  test('the name decides the container when none is stated', async () => {
    await cut()
    const asked: { outPath?: string; container?: string; audioOnly?: boolean } = {}
    setTimelineExportHost({
      start: (input) => {
        asked.outPath = input.outPath
        asked.container = input.container
        asked.audioOnly = input.audioOnly
        return job({ outPath: input.outPath, container: input.container })
      },
      status: () => null,
      list: () => [],
      cancel: () => false,
    })

    await handleTimelineTool(ctx(project), { command: 'export --out drafts/clip.webm' })
    expect(asked.container).toBe('webm')
    expect(asked.outPath).toBe(join(sessionOf(), 'drafts', 'clip.webm'))

    // MP3 is sound only, whatever the flags say.
    await handleTimelineTool(ctx(project), { command: 'export --out drafts/voice.mp3' })
    expect(asked.container).toBe('mp3')
    expect(asked.audioOnly).toBe(true)

    // Naming the file `.m4a` means the sound-only render, and a WebM container cannot be `.m4a`.
    await handleTimelineTool(ctx(project), { command: 'export --out drafts/voice.m4a' })
    expect(asked.container).toBe('mp4')
    expect(asked.audioOnly).toBe(true)

    await handleTimelineTool(ctx(project), { command: 'export --audio-only --container webm' })
    expect(asked.container).toBe('mp4')
    expect(asked.audioOnly).toBe(true)
    expect(asked.outPath?.endsWith('.m4a')).toBe(true)
  })

  test('--status answers for one job, and lists the conversation’s jobs without an id', async () => {
    const finished = job({ status: 'completed', duration: 4 })
    setTimelineExportHost({
      start: () => job(),
      status: (id) => (id === 'export-1' ? finished : null),
      list: () => [finished],
      cancel: () => false,
    })

    const one = await handleTimelineTool(ctx(project), { command: 'export --status export-1' })
    expect(one.isError).toBeFalsy()
    expect(textOf(one)).toContain('completed')
    expect(textOf(one)).toContain(finished.outPath)
    expect(textOf(one)).toContain('4.0s of timeline')

    const all = await handleTimelineTool(ctx(project), { command: 'export --status' })
    expect(textOf(all)).toContain('export-1')

    const missing = await handleTimelineTool(ctx(project), { command: 'export --status export-9' })
    expect(missing.isError).toBe(true)

    // A job id from another conversation is not this conversation's to read.
    setTimelineExportHost({
      start: () => job(),
      status: () => job({ sessionId: 's-other' }),
      list: () => [],
      cancel: () => false,
    })
    const foreign = await handleTimelineTool(ctx(project), { command: 'export --status export-1' })
    expect(foreign.isError).toBe(true)
  })

  test('--status reports a cancelled job as cancelled, not failed', async () => {
    setTimelineExportHost({
      start: () => job(),
      status: () => job({ status: 'cancelled' }),
      list: () => [],
      cancel: () => false,
    })
    const result = await handleTimelineTool(ctx(project), { command: 'export --status export-1' })
    expect(textOf(result)).toContain('cancelled')
    expect(textOf(result)).toContain('no file was kept')
  })

  test('--cancel stops a running job, and refuses one that already ended', async () => {
    const cancelled: string[] = []
    setTimelineExportHost({
      start: () => job(),
      status: (id) => (id === 'export-1' ? job() : job({ id: 'export-2', status: 'completed' })),
      list: () => [],
      cancel: (id) => {
        cancelled.push(id)
        return true
      },
    })

    const stopped = await handleTimelineTool(ctx(project), { command: 'export --cancel export-1' })
    expect(stopped.isError).toBeFalsy()
    expect(textOf(stopped)).toContain('Cancelling export-1')
    expect(cancelled).toEqual(['export-1'])

    const done = await handleTimelineTool(ctx(project), { command: 'export --cancel export-2' })
    expect(done.isError).toBe(true)
    expect(textOf(done)).toContain('already completed')
    // A finished job is never handed to the host to stop.
    expect(cancelled).toEqual(['export-1'])
  })

  test('--cancel needs an id', async () => {
    setTimelineExportHost({
      start: () => job(),
      status: () => null,
      list: () => [],
      cancel: () => false,
    })
    const result = await handleTimelineTool(ctx(project), { command: 'export --cancel' })
    expect(result.isError).toBe(true)
    expect(textOf(result)).toContain('needs a job id')
  })

  test('--status reports how far a running encode has got', async () => {
    setTimelineExportHost({
      start: () => job(),
      status: () => job({ progress: 0.43 }),
      list: () => [],
      cancel: () => false,
    })
    const result = await handleTimelineTool(ctx(project), { command: 'export --status export-1' })
    expect(textOf(result)).toContain('43%')
  })

  test('a finished job wakes the conversation through the notifier', async () => {
    await cut()
    let finish: ((settled: TimelineExportJob) => void) | undefined
    setTimelineExportHost({
      start: (input) => {
        finish = input.onFinished
        return job({ outPath: input.outPath })
      },
      status: () => null,
      list: () => [],
      cancel: () => false,
    })

    const notified: string[] = []
    const waking = {
      ...(ctx(project) as unknown as Record<string, unknown>),
      notifyBackgroundResult: (message: string) => notified.push(message),
    } as unknown as SessionToolContext

    await handleTimelineTool(waking, { command: 'export' })
    expect(finish).toBeDefined()
    finish!(job({ status: 'completed', duration: 4 }))

    expect(notified).toHaveLength(1)
    expect(notified[0]).toContain('clip-export-completed')
    expect(notified[0]).toContain(job().outPath)
    expect(notified[0]).toContain('4.0s of timeline')

    // A failure wakes it too, and says the cut is untouched.
    finish!(job({ status: 'failed', message: 'encoder died' }))
    expect(notified[1]).toContain('clip-export-failed')
    expect(notified[1]).toContain('encoder died')
  })

  test('bake renders the cut and writes a one-clip timeline when the job lands', async () => {
    await cut()
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_marker","time":1.5,"name":"高潮"}]'],
    })
    let finish: ((settled: TimelineExportJob) => void) | undefined
    let asked: { document?: unknown; container?: string; outPath?: string } = {}
    setTimelineExportHost({
      start: (input) => {
        finish = input.onFinished
        asked = { document: input.document, container: input.container, outPath: input.outPath }
        return job({ outPath: input.outPath, container: input.container, name: input.name })
      },
      status: () => null,
      list: () => [],
      cancel: () => false,
    })

    const notified: string[] = []
    const waking = {
      ...(ctx(project) as unknown as Record<string, unknown>),
      notifyBackgroundResult: (message: string) => notified.push(message),
    } as unknown as SessionToolContext

    const started = await handleTimelineTool(waking, { command: 'bake --name baked-cut' })
    expect(started.isError).toBeFalsy()
    expect(textOf(started)).toContain('Bake started')
    expect(textOf(started)).toContain('export-1')
    expect(asked.container).toBe('mp4')
    expect(asked.outPath?.endsWith('.mp4')).toBe(true)
    expect(asked.outPath).toContain('baked')
    expect(finish).toBeDefined()

    const bakedFile = join(timelinesOf(), 'exports', '预告-baked.mp4')
    finish!(job({ status: 'completed', duration: 4, outPath: bakedFile }))

    const dir = join(timelinesOf(), 'baked-cut')
    expect(existsSync(join(dir, 'index.tlml.html'))).toBe(true)
    expect(existsSync(join(dir, 'timeline-runtime.js'))).toBe(true)
    const state = JSON.parse(
      textOf(await handleTimelineTool(ctx(project), { command: `state --file ${dir} --json` })),
    )
    expect(state.tracks).toHaveLength(1)
    expect(state.tracks[0].clips).toHaveLength(1)
    expect(state.tracks[0].clips[0]).toMatchObject({
      id: 'clip-baked',
      start: 0,
      in: 0,
      duration: 4,
      markers: [{ time: 1.5, name: '高潮' }],
    })
    expect(state.tracks[0].clips[0].src).toBe(bakedFile)
    expect(state.masks).toBeUndefined()
    expect(notified).toHaveLength(1)
    expect(notified[0]).toContain('clip-export-completed')
    expect(notified[0]).toContain(bakedFile)
    expect(notified[0]).toContain('baked-cut')

    // A second bake with the same name is refused before any render starts.
    const again = await handleTimelineTool(waking, {
      command: [
        'bake',
        '--file',
        join(timelinesOf(), '预告', 'index.tlml.html'),
        '--name',
        'baked-cut',
      ],
    })
    expect(again.isError).toBe(true)
    expect(textOf(again)).toContain('already exists')
  })
})

describe('timeline_tool add_clip without a stated duration', () => {
  afterEach(() => setTimelineProbe(null))

  test('the host reads it from the container, once for the whole batch', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const asked: string[][] = []
    setTimelineProbe(async (paths) => {
      asked.push(paths)
      return paths.map((path) => ({ path, duration: 3.5 }))
    })

    const applied = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_clip","src":"assets/a.mp4"},{"op":"add_clip","src":"assets/a.mp4","start":4}]',
      ],
    })
    expect(applied.isError).toBeFalsy()

    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips.map((clip: { duration: number }) => clip.duration)).toEqual([3.5, 3.5])
    // One probe, one entry per distinct source.
    expect(asked).toHaveLength(1)
    expect(asked[0]).toHaveLength(1)
    expect(asked[0]![0]!.endsWith('a.mp4')).toBe(true)
  })

  test('says why a source could not be read', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    setTimelineProbe(async (paths) =>
      paths.map((path) => ({ path, duration: null, message: 'no container header' })),
    )

    const applied = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/broken.mov"}]'],
    })
    expect(applied.isError).toBe(true)
    expect(textOf(applied)).toContain('could not read how long')
    expect(textOf(applied)).toContain('no container header')
  })

  test('an omitted duration is the rest of the file after in', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    setTimelineProbe(async (paths) => paths.map((path) => ({ path, duration: 4 })))

    const applied = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","in":1}]'],
    })
    expect(applied.isError).toBeFalsy()
    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].in).toBe(1)
    expect(doc.tracks[0].clips[0].duration).toBe(3)
  })

  test('refuses a window past the source, and a non-numeric in or start', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    setTimelineProbe(async (paths) => paths.map((path) => ({ path, duration: 4 })))

    const over = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":5}]'],
    })
    expect(over.isError).toBe(true)
    expect(textOf(over)).toContain('past the source')

    const badIn = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":2,"in":"oops"}]'],
    })
    expect(badIn.isError).toBe(true)
    expect(textOf(badIn)).toContain('in must be')

    const badStart = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":2,"start":"oops"}]'],
    })
    expect(badStart.isError).toBe(true)
    expect(textOf(badStart)).toContain('start must be')
  })
})

describe('timeline_tool placement keyframes', () => {
  const withClip = async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    return doc.tracks[0].clips[0].id as string
  }

  test('writes, reports and clears them', async () => {
    const id = await withClip()
    const applied = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_keyframes","id":"${id}","keyframes":[` +
          '{"time":0,"transform":{"scale":1}},' +
          '{"time":2.5,"transform":{"scale":1.4,"x":0.2},"opacity":0.5}]}]',
      ],
    })
    expect(applied.isError).toBeFalsy()

    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const frames = doc.tracks[0].clips[0].keyframes as Array<{
      time: number
      transform: { scale: number }
      opacity?: number
    }>
    expect(frames.map((frame) => frame.time)).toEqual([0, 2.5])
    expect(frames[1]!.transform.scale).toBe(1.4)
    expect(frames[1]!.opacity).toBe(0.5)
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'state' }))).toContain(
      'placement keyframes',
    )

    const cleared = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"clear_keyframes","id":"${id}"}]`],
    })
    expect(cleared.isError).toBeFalsy()
    const after = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(after.tracks[0].clips[0].keyframes).toBeUndefined()
  })

  test('stores easing on the arriving keyframe and refuses an unknown curve', async () => {
    const id = await withClip()
    const applied = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_keyframes","id":"${id}","keyframes":[` +
          '{"time":0,"transform":{"scale":1}},' +
          '{"time":3,"transform":{"scale":1.3},"easing":"ease-in-out"}]}]',
      ],
    })
    expect(applied.isError).toBeFalsy()
    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].keyframes[1].easing).toBe('ease-in-out')

    const bad = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_keyframes","id":"${id}","keyframes":[{"time":0,"transform":{"scale":1},"easing":"bounce"}]}]`,
      ],
    })
    expect(bad.isError).toBe(true)
    expect(textOf(bad)).toContain('easing')
  })

  test('refuses an empty list and a keyframe with no usable time', async () => {
    const id = await withClip()
    const empty = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_keyframes","id":"${id}","keyframes":[]}]`],
    })
    expect(empty.isError).toBe(true)
    expect(textOf(empty)).toContain('at least one keyframe')

    const bad = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_keyframes","id":"${id}","keyframes":[{"time":-1,"transform":{"scale":1}}]}]`,
      ],
    })
    expect(bad.isError).toBe(true)
    expect(textOf(bad)).toContain('time')
  })
})

describe('timeline_tool crop and picture-in-picture frame', () => {
  test('a crop is written, reported and cleared', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    const initial = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const id = initial.tracks[0].clips[0].id

    const cropped = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_crop","id":"${id}","x":0.1,"y":0,"w":0.8,"h":1}]`],
    })
    expect(cropped.isError).toBeFalsy()

    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].crop).toEqual({ x: 0.1, y: 0, w: 0.8, h: 1 })
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'state' }))).toContain('· crop')

    const cleared = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_crop","id":"${id}","clear":true}]`],
    })
    expect(cleared.isError).toBeFalsy()
    const after = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(after.tracks[0].clips[0].crop).toBeUndefined()
  })

  test('a picture-in-picture frame is written, reported and cleared', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const added = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_overlay","overlay":{"kind":"media","src":"assets/pip.mp4","start":0,"duration":2}}]',
      ],
    })
    expect(added.isError).toBeFalsy()

    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const overlayId = itemsOf(doc)[0].id

    const framed = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_overlay_frame","id":"${overlayId}","width":8,"color":"#ffcc00","radius":0.2}]`,
      ],
    })
    expect(framed.isError).toBeFalsy()

    const after = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(itemsOf(after)[0].frame).toEqual({ width: 8, color: '#ffcc00', radius: 0.2 })
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'state' }))).toContain('frame 8px')

    const cleared = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_overlay_frame","id":"${overlayId}","clear":true}]`],
    })
    expect(cleared.isError).toBeFalsy()
    const final = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(itemsOf(final)[0].frame).toBeUndefined()
  })

  test('a frame on a text overlay is ignored', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_overlay","overlay":{"kind":"text","text":"你好","start":0,"duration":1}}]'],
    })
    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const result = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_overlay_frame","id":"${itemsOf(doc)[0].id}","width":6}]`],
    })
    // Accepted, but a text overlay has no picture to frame — nothing is stored.
    expect(result.isError).toBeFalsy()
    const after = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(itemsOf(after)[0].frame).toBeUndefined()
  })
})

describe('timeline_tool freeze frame', () => {
  const cut = async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    return doc.tracks[0].clips[0].id as string
  }

  test('splits the clip, inserts a silent still and ripples the track', async () => {
    const id = await cut()
    const applied = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"freeze_frame","id":"${id}","at":2,"duration":1.5}]`],
    })
    expect(applied.isError).toBeFalsy()

    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clips = doc.tracks[0].clips as Array<{
      start: number
      duration: number
      in: number
      freeze?: boolean
      muted?: boolean
    }>
    expect(clips.map((clip) => clip.start)).toEqual([0, 2, 3.5])
    expect(clips.map((clip) => clip.duration)).toEqual([2, 1.5, 2])
    expect(clips[1]!.freeze).toBe(true)
    expect(clips[1]!.muted).toBe(true)
    expect(clips[1]!.in).toBe(2)
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'state' }))).toContain('· freeze')
  })

  test('ripples the whole cut by default, captions and sound included', async () => {
    const id = await cut()
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'add_track', kind: 'audio' },
          { op: 'add_clip', src: 'assets/music.mp3', duration: 8, start: 0, trackId: 'audio-1' },
          {
            op: 'add_overlay',
            overlay: { kind: 'text', text: '字幕', start: 3, duration: 1, preset: 'subtitle' },
          },
        ]),
      ],
    })

    const applied = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"freeze_frame","id":"${id}","at":2,"duration":1}]`],
    })
    expect(applied.isError).toBeFalsy()

    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect((doc.tracks[0].clips as Array<{ start: number }>).map((clip) => clip.start)).toEqual([0, 2, 3])
    // A bed that began before the hold stays continuous.
    expect(
      (doc.tracks.find((track: { kind: string }) => track.kind === 'audio') as {
        clips: Array<{ start: number }>
      }).clips[0].start,
    ).toBe(0)
    // A caption after the hold moves with the picture it belongs to.
    expect(itemsOf(doc)[0].start).toBe(4)
  })

  test('ripple: track moves only the frozen lane, and an unknown mode is refused', async () => {
    const id = await cut()
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          {
            op: 'add_overlay',
            overlay: { kind: 'text', text: '字幕', start: 3, duration: 1, preset: 'subtitle' },
          },
        ]),
      ],
    })
    const applied = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"freeze_frame","id":"${id}","at":2,"duration":1,"ripple":"track"}]`,
      ],
    })
    expect(applied.isError).toBeFalsy()
    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(itemsOf(doc)[0].start).toBe(3)

    const bad = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"freeze_frame","id":"${id}","at":1,"duration":1,"ripple":"cut"}]`,
      ],
    })
    expect(bad.isError).toBe(true)
    expect(textOf(bad)).toContain('ripple')
  })

  test('refuses a moment on an edge and a duration that is not positive', async () => {
    const id = await cut()
    const edge = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"freeze_frame","id":"${id}","at":0,"duration":1}]`],
    })
    expect(edge.isError).toBe(true)
    expect(textOf(edge)).toContain('edges')

    const zero = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"freeze_frame","id":"${id}","at":2,"duration":0}]`],
    })
    expect(zero.isError).toBe(true)
    expect(textOf(zero)).toContain('duration')
  })
})

/** A click track: a quiet floor with a sharp attack every half second at 120 BPM. */
const clickRms = (seconds = 10, bpm = 120, step = 0.01) => {
  const count = Math.round(seconds / step)
  const rms = new Float32Array(count).fill(0.02)
  for (let time = 0.5; time < seconds; time += 60 / bpm) {
    const index = Math.round(time / step)
    rms[index] = 1
    if (index + 1 < count) rms[index + 1] = 0.35
    if (index + 2 < count) rms[index + 2] = 0.15
  }
  return rms
}

describe('timeline_tool beats — the pulse of a source', () => {
  afterEach(() => setTimelineAudio(null))

  test('answers tempo, a grid and downbeats; --clip moves them onto the timeline', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_clip","src":"assets/music.mp3","duration":4,"start":2}]',
      ],
    })
    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clipId = doc.tracks[0].clips[0].id

    setTimelineAudio(async () => ({
      ok: true,
      levels: { duration: 10, bucketSeconds: 0.01, rms: clickRms() },
    }))

    const plain = textOf(await handleTimelineTool(ctx(project), { command: 'beats --src assets/music.mp3' }))
    expect(plain).toContain('120 BPM')
    expect(plain).toContain('beats (source s):')
    expect(plain).toContain('source seconds')

    const mapped = JSON.parse(
      textOf(
        await handleTimelineTool(ctx(project), {
          command: `beats --src assets/music.mp3 --clip ${clipId} --json`,
        }),
      ),
    )
    expect(mapped.timebase).toBe('timeline')
    expect(mapped.bpm).toBe(120)
    expect(mapped.beats[0].time).toBeGreaterThanOrEqual(2)
    expect(mapped.beats[mapped.beats.length - 1].time).toBeLessThanOrEqual(6)
    expect(mapped.downbeats.length).toBeGreaterThan(0)
  })

  test('refuses in words on a host with no decoder', async () => {
    setTimelineAudio(null)
    const refused = await handleTimelineTool(ctx(project), { command: 'beats --src assets/music.mp3' })
    expect(refused.isError).toBe(true)
    expect(textOf(refused)).toContain('音频解码器')
  })
})

describe('timeline_tool loudness — how loud a source is', () => {
  afterEach(() => setTimelineAudio(null))

  const report = {
    duration: 12.5,
    sampleRate: 48000,
    channels: 2,
    integratedLufs: -14.2,
    maxMomentaryLufs: -12.1,
    maxShortTermLufs: -13.4,
    loudnessRangeLu: 4.6,
    truePeakDbtp: -1.1,
    samplePeakDbfs: -1.3,
  }

  test('answers the BS.1770 numbers, as text or --json', async () => {
    setTimelineAudio(async () => ({
      ok: true,
      levels: { duration: 12.5, bucketSeconds: 0.01, rms: new Float32Array(8), loudness: report },
    }))

    const plain = textOf(await handleTimelineTool(ctx(project), { command: 'loudness --src assets/music.mp3' }))
    expect(plain).toContain('integrated -14.2 LUFS')
    expect(plain).toContain('true peak -1.1 dBTP')
    expect(plain).toContain('loudness range 4.6 LU')

    const json = JSON.parse(
      textOf(await handleTimelineTool(ctx(project), { command: 'loudness --src assets/music.mp3 --json' })),
    )
    expect(json.source).toEndWith('music.mp3')
    expect(json.integratedLufs).toBe(-14.2)
    expect(json.truePeakDbtp).toBe(-1.1)
    expect(json.loudnessRangeLu).toBe(4.6)
  })

  test('--target compares the measurement with a delivery target', async () => {
    setTimelineAudio(async () => ({
      ok: true,
      levels: { duration: 12.5, bucketSeconds: 0.01, rms: new Float32Array(8), loudness: report },
    }))

    const onTarget = textOf(
      await handleTimelineTool(ctx(project), { command: 'loudness --src assets/music.mp3 --target -14' }),
    )
    expect(onTarget).toContain('Loudness target -14 LUFS — on target')

    const off = textOf(
      await handleTimelineTool(ctx(project), { command: 'loudness --src assets/music.mp3 --target -16' }),
    )
    expect(off).toContain('off by +1.8 LU')

    const json = JSON.parse(
      textOf(
        await handleTimelineTool(ctx(project), {
          command: 'loudness --src assets/music.mp3 --target -16 --json',
        }),
      ),
    )
    expect(json.target).toBe(-16)
    expect(json.deviationLu).toBe(1.8)
    expect(json.withinTolerance).toBe(false)

    const bad = await handleTimelineTool(ctx(project), {
      command: 'loudness --src assets/music.mp3 --target 3',
    })
    expect(bad.isError).toBe(true)
    expect(textOf(bad)).toContain('--target')
  })

  test('names a decoder that reports no loudness instead of inventing numbers', async () => {
    setTimelineAudio(async () => ({
      ok: true,
      levels: { duration: 3, bucketSeconds: 0.01, rms: new Float32Array(8) },
    }))
    const refused = await handleTimelineTool(ctx(project), { command: 'loudness --src assets/music.mp3' })
    expect(refused.isError).toBe(true)
    expect(textOf(refused)).toContain('响度')
  })

  test('needs --src and refuses a still picture', async () => {
    const missing = await handleTimelineTool(ctx(project), { command: 'loudness' })
    expect(missing.isError).toBe(true)
    expect(textOf(missing)).toContain('--src')

    const still = await handleTimelineTool(ctx(project), { command: 'loudness --src assets/cover.png' })
    expect(still.isError).toBe(true)
    expect(textOf(still)).toContain('no sound to measure')
  })
})

describe('timeline_tool auto_edit — 卡点 arrangement in one op', () => {
  test('fills a video track from a beat grid, taking the sources in turn', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const beats = [0.5, 1, 1.5, 2].map((time, index) => ({ time, strength: 1, index }))
    const applied = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          {
            op: 'auto_edit',
            trackId: 'video-1',
            mode: 'beats',
            sources: [
              { src: 'assets/a.mp4', duration: 5 },
              { src: 'assets/b.mp4', duration: 5 },
            ],
            beats,
            minClipDuration: 0.3,
            maxClipDuration: 10,
          },
        ]),
      ],
    })
    expect(applied.isError).toBeFalsy()
    expect(textOf(applied)).toContain('auto_edit placed 4 clip(s)')

    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips.map((clip: { start: number }) => clip.start)).toEqual([0, 0.5, 1, 1.5])
    expect(doc.tracks[0].clips.map((clip: { src: string }) => clip.src)).toEqual([
      join(bundleAssetsOf(), 'a.mp4'),
      join(bundleAssetsOf(), 'b.mp4'),
      join(bundleAssetsOf(), 'a.mp4'),
      join(bundleAssetsOf(), 'b.mp4'),
    ])
  })

  test('downbeats mode uses one cut per bar and replaces the track', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/old.mp4","duration":9}]'],
    })
    const applied = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          {
            op: 'auto_edit',
            trackId: 'video-1',
            mode: 'downbeats',
            sources: [{ src: 'assets/a.mp4', duration: 8 }],
            downbeats: [0, 2, 4, 6],
          },
        ]),
      ],
    })
    expect(applied.isError).toBeFalsy()

    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips.map((clip: { start: number }) => clip.start)).toEqual([0, 2, 4])
    expect(
      doc.tracks[0].clips.every((clip: { src: string }) => clip.src === join(bundleAssetsOf(), 'a.mp4')),
    ).toBe(true)
  })

  test('needs beat data and a source with a duration', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const noBeats = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"auto_edit","trackId":"video-1","sources":[{"src":"assets/a.mp4","duration":5}]}]',
      ],
    })
    expect(noBeats.isError).toBe(true)
    expect(textOf(noBeats)).toContain('beats')

    const noSource = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"auto_edit","trackId":"video-1","beats":[0,1,2]}]',
      ],
    })
    expect(noSource.isError).toBe(true)
    expect(textOf(noSource)).toContain('sources')
  })
})

describe('timeline_tool beat cutting and ducking — the panel\'s one-click edits', () => {
  afterEach(() => setTimelineAudio(null))

  test('cut_on_beats cuts every track at the selected clip’s grid', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/music.mp3","duration":4}]'],
    })
    const before = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clipId = before.tracks[0].clips[0].id
    setTimelineAudio(async () => ({
      ok: true,
      levels: { duration: 10, bucketSeconds: 0.01, rms: clickRms() },
    }))

    const applied = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"cut_on_beats","id":"${clipId}","mode":"beats"}]`],
    })
    expect(applied.isError).toBeFalsy()
    const after = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(after.tracks[0].clips.length).toBeGreaterThan(2)
    expect(after.tracks[0].clips.every((clip: { src: string }) => clip.src.endsWith('music.mp3'))).toBe(true)
  })

  test('apply_ducking bakes the envelope onto the ducked clip', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_clip","src":"assets/music.mp3","duration":4},{"op":"add_track","kind":"audio"},' +
          '{"op":"add_clip","src":"assets/voice.mp3","duration":4,"trackId":"audio-1"}]',
      ],
    })
    const before = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const musicId = before.tracks[0].clips[0].id
    setTimelineAudio(async () => ({
      ok: true,
      levels: { duration: 10, bucketSeconds: 0.01, rms: clickRms() },
    }))

    const applied = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"apply_ducking","id":"${musicId}","sourceTrackId":"audio-1","preset":"moderate"}]`,
      ],
    })
    expect(applied.isError).toBeFalsy()
    const after = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const ducked = after.tracks[0].clips.find((clip: { id: string }) => clip.id === musicId)
    expect(ducked.ducking.sourceTrackId).toBe('audio-1')
    expect(ducked.automation.length).toBeGreaterThan(1)
  })
})

describe('timeline_tool markers and a range export', () => {
  afterEach(() => setTimelineExportHost(null))

  test('a marker is added, listed by state, and removed by id', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })

    const added = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_marker","time":3,"name":"第二章"},{"op":"add_marker","time":1}]',
      ],
    })
    expect(added.isError).toBeFalsy()
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.markers.map((marker: { time: number }) => marker.time)).toEqual([1, 3])
    expect(doc.markers[1].name).toBe('第二章')
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'state' }))).toContain('(marker)')

    const renamed = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"rename_marker","markerId":"${doc.markers[1].id}","name":"尾声"}]`,
      ],
    })
    expect(renamed.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.markers[1].name).toBe('尾声')

    const removed = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"remove_marker","markerId":"${doc.markers[0].id}"}]`],
    })
    expect(removed.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.markers).toHaveLength(1)

    const unknown = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"remove_marker","markerId":"marker-nope"}]'],
    })
    expect(unknown.isError).toBe(true)
    expect(textOf(unknown)).toContain('no marker')
  })

  test('export --from/--to hands the renderer a slice that starts at 0', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    let seen: EditDocument | undefined
    setTimelineExportHost({
      start: (input) => {
        seen = input.document
        return {
          id: 'export-range',
          sessionId: input.sessionId,
          name: input.name,
          outPath: input.outPath,
          container: input.container,
          audioOnly: input.audioOnly ?? false,
          status: 'running',
          startedAt: Date.now(),
        }
      },
      status: () => null,
      list: () => [],
      cancel: () => false,
    })

    const result = await handleTimelineTool(ctx(project), { command: 'export --from 1 --to 3' })
    expect(result.isError).toBeFalsy()
    expect(textOf(result)).toContain('1.00s–3.00s')
    const clip = seen!.tracks[0]!.clips[0]!
    expect(clip.start).toBe(0)
    expect(clip.in).toBe(1)
    expect(clip.duration).toBe(2)

    const backwards = await handleTimelineTool(ctx(project), { command: 'export --from 3 --to 1' })
    expect(backwards.isError).toBe(true)
    expect(textOf(backwards)).toContain('--from')
  })
})

describe('timeline_tool masks', () => {
  test('set_mask writes one shape per clip, updates it in place, and clears it', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clipId = doc.tracks[0].clips[0].id

    const added = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_mask","id":"${clipId}","shape":"ellipse","x":0.3,"y":0.2,"width":0.4,"height":0.6,"feather":20,"inverted":true}]`,
      ],
    })
    expect(added.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.masks).toHaveLength(1)
    expect(doc.masks[0]).toMatchObject({
      clipId,
      shape: 'ellipse',
      x: 0.3,
      y: 0.2,
      width: 0.4,
      height: 0.6,
      feather: 20,
      combine: 'subtract',
      inverted: true,
    })
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'state' }))).toContain('(mask/ellipse)')
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'state' }))).toContain('· subtract')

    // The combine spelling is accepted alongside the legacy flag, and intersect sticks.
    const combined = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_mask","id":"${clipId}","shape":"ellipse","combine":"intersect"}]`],
    })
    expect(combined.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.masks[0]).toMatchObject({ combine: 'intersect', inverted: false })
    const badCombine = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_mask","id":"${clipId}","shape":"ellipse","combine":"xor"}]`],
    })
    expect(badCombine.isError).toBe(true)
    expect(textOf(badCombine)).toContain('set_mask.combine')

    const maskId = doc.masks[0].id
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_mask","id":"${clipId}","shape":"rectangle","feather":4}]`,
      ],
    })
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.masks).toHaveLength(1)
    expect(doc.masks[0].id).toBe(maskId)
    expect(doc.masks[0].shape).toBe('rectangle')

    const cleared = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"clear_mask","id":"${clipId}"}]`],
    })
    expect(cleared.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.masks).toBeUndefined()
  })

  test('an unknown shape is refused whole', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const result = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_mask","id":"${doc.tracks[0].clips[0].id}","shape":"heart"}]`,
      ],
    })
    expect(result.isError).toBe(true)
    expect(textOf(result)).toContain('rectangle, ellipse or polygon')
  })

  test('mask keyframes animate the box, and an empty list keeps it still', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clipId = doc.tracks[0].clips[0].id

    const animated = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_mask","id":"${clipId}","shape":"ellipse","keyframes":[` +
          `{"time":0,"x":0.1,"y":0.1,"width":0.3,"height":0.3},` +
          `{"time":2,"x":0.4,"y":0.2,"width":0.3,"height":0.3,"opacity":0.6,"easing":"ease-in-out"}]}]`,
      ],
    })
    expect(animated.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.masks[0].keyframes).toHaveLength(2)
    expect(doc.masks[0].keyframes[1]).toMatchObject({ time: 2, x: 0.4, opacity: 0.6, easing: 'ease-in-out' })
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'state' }))).toContain('2 keyframes')

    const held = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_mask","id":"${clipId}","shape":"ellipse","keyframes":[]}]`,
      ],
    })
    expect(held.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.masks[0].keyframes).toBeUndefined()

    const badEasing = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_mask","id":"${clipId}","shape":"ellipse","keyframes":[` +
          `{"time":0,"x":0.1,"y":0.1,"width":0.3,"height":0.3,"easing":"bounce"}]}]`,
      ],
    })
    expect(badEasing.isError).toBe(true)
    expect(textOf(badEasing)).toContain('linear, ease-in, ease-out or ease-in-out')
  })
})

describe('timeline_tool mirror, regional blur and audio mastering', () => {
  test('flipX mirrors a clip and can be turned off', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clipId = doc.tracks[0].clips[0].id

    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_transform","id":"${clipId}","flipX":true}]`],
    })
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].transform.flipX).toBe(true)

    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_transform","id":"${clipId}","flipX":false}]`],
    })
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].transform).toBeUndefined()
  })

  test('regions survive a grade edit and clearRegions keeps the grade', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clipId = doc.tracks[0].clips[0].id

    const added = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_effect","id":"${clipId}","regions":[{"x":0.68,"y":0.04,"w":0.28,"h":0.1,"mode":"blur","strength":18}]}]`,
      ],
    })
    expect(added.isError).toBeFalsy()
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'state' }))).toContain('+1 region(s)')

    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_effect","id":"${clipId}","brightness":1.2}]`],
    })
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].effect.regions).toHaveLength(1)
    expect(doc.tracks[0].clips[0].effect.brightness).toBeCloseTo(1.2)

    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_effect","id":"${clipId}","clearRegions":true}]`],
    })
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].effect.regions).toBeUndefined()
    expect(doc.tracks[0].clips[0].effect.brightness).toBeCloseTo(1.2)
  })

  test('normalise and denoise merge into the tone and clear with it', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clipId = doc.tracks[0].clips[0].id

    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_audio_effect","id":"${clipId}","normalize":true,"denoise":true}]`,
      ],
    })
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].audioEffect).toEqual({ normalize: true, denoise: true })
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'state' }))).toContain('+denoise')

    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_audio_effect","id":"${clipId}","clear":true}]`],
    })
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].audioEffect).toBeUndefined()
  })
})

describe('timeline_tool chroma key', () => {
  test('set_effect sets, updates and clears a key next to the grade, and state/vocabulary show it', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 绿幕' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clipId = doc.tracks[0].clips[0].id

    const added = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_effect","id":"${clipId}","brightness":1.1,"key":{"color":"#00C040","similarity":0.3}}]`,
      ],
    })
    expect(added.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].effect.key).toEqual({
      color: '#00c040',
      similarity: 0.3,
      softness: 0.1,
      spill: 0.5,
    })
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'state' }))).toContain('+key')

    // A grade edit keeps the key; a key edit keeps the grade.
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_effect","id":"${clipId}","contrast":1.2}]`],
    })
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].effect.key.color).toBe('#00c040')
    expect(doc.tracks[0].clips[0].effect.contrast).toBeCloseTo(1.2)

    // Updating only the softness keeps the colour and the other values.
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_effect","id":"${clipId}","key":{"softness":0.2}}]`],
    })
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].effect.key).toEqual({
      color: '#00c040',
      similarity: 0.3,
      softness: 0.2,
      spill: 0.5,
    })

    // clearKey drops only the key.
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_effect","id":"${clipId}","clearKey":true}]`],
    })
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].effect.key).toBeUndefined()
    expect(doc.tracks[0].clips[0].effect.contrast).toBeCloseTo(1.2)

    const vocabulary = JSON.parse(
      textOf(await handleTimelineTool(ctx(project), { command: 'vocabulary --json' })),
    )
    expect(vocabulary.chromaKey.defaults.color).toBe('#00ff00')
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'vocabulary' }))).toContain(
      'chroma key',
    )
  })

  test('a key without a usable colour or with out-of-range numbers is refused', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 绿幕' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clipId = doc.tracks[0].clips[0].id

    const noColor = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_effect","id":"${clipId}","key":{"similarity":0.3}}]`],
    })
    expect(noColor.isError).toBe(true)
    expect(textOf(noColor)).toContain('set_effect.key.color')

    const badColor = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_effect","id":"${clipId}","key":{"color":"green"}}]`],
    })
    expect(badColor.isError).toBe(true)

    const outOfRange = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_effect","id":"${clipId}","key":{"color":"#00ff00","similarity":2}}]`,
      ],
    })
    expect(outOfRange.isError).toBe(true)
    expect(textOf(outOfRange)).toContain('0..1')
  })
})

describe('timeline_tool sticker outline', () => {
  test('set_effect sets, updates and clears an outline next to the key, and state/vocabulary show it', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 表情包' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clipId = doc.tracks[0].clips[0].id

    const added = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_effect","id":"${clipId}","key":{"color":"#00ff00"},"outline":{"width":10}}]`,
      ],
    })
    expect(added.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].effect.outline).toEqual({ color: '#ffffff', width: 10 })
    expect(doc.tracks[0].clips[0].effect.key.color).toBe('#00ff00')
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'state' }))).toContain('+outline')

    // Updating only the colour keeps the width and the key; a key edit keeps the outline.
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_effect","id":"${clipId}","outline":{"color":"#000"}}]`],
    })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_effect","id":"${clipId}","key":{"softness":0.2}}]`],
    })
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].effect.outline).toEqual({ color: '#000000', width: 10 })
    expect(doc.tracks[0].clips[0].effect.key.softness).toBe(0.2)

    // clearOutline drops only the outline.
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_effect","id":"${clipId}","clearOutline":true}]`],
    })
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(doc.tracks[0].clips[0].effect.outline).toBeUndefined()
    expect(doc.tracks[0].clips[0].effect.key.color).toBe('#00ff00')

    const vocabulary = JSON.parse(
      textOf(await handleTimelineTool(ctx(project), { command: 'vocabulary --json' })),
    )
    expect(vocabulary.outline.defaults).toEqual({ color: '#ffffff', width: 8 })
    expect(textOf(await handleTimelineTool(ctx(project), { command: 'vocabulary' }))).toContain(
      'outline:',
    )
  })

  test('an outline with a bad colour or out-of-range width is refused', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 表情包' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const clipId = doc.tracks[0].clips[0].id

    const badColor = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_effect","id":"${clipId}","outline":{"color":"white"}}]`],
    })
    expect(badColor.isError).toBe(true)
    expect(textOf(badColor)).toContain('set_effect.outline.color')

    const wide = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_effect","id":"${clipId}","outline":{"width":500}}]`],
    })
    expect(wide.isError).toBe(true)
    expect(textOf(wide)).toContain('0..200')

    const both = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        `[{"op":"set_effect","id":"${clipId}","outline":{"width":4},"clearOutline":true}]`,
      ],
    })
    expect(both.isError).toBe(true)
  })
})

describe('timeline_tool jianying — a 剪映 / CapCut draft', () => {
  afterEach(() => setTimelineJianyingHost(null))

  const withClip = async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
  }

  test('refuses in words on a host with no installer', async () => {
    await withClip()
    const result = await handleTimelineTool(ctx(project), { command: 'jianying' })
    expect(result.isError).toBe(true)
    expect(textOf(result)).toContain('剪映')
  })

  test('builds the draft, sends absolute media paths and answers where it was installed', async () => {
    await withClip()
    const request: {
      draftName?: string
      flavor?: string
      content?: Record<string, unknown>
      meta?: Record<string, unknown>
      media?: Array<{ srcPath: string; destName: string }>
    } = {}
    setTimelineJianyingHost(async (input) => {
      Object.assign(request, input)
      return { ok: true, path: '/drafts/预告' }
    })

    const result = await handleTimelineTool(ctx(project), { command: 'jianying --flavor capcut --name 成片' })
    expect(result.isError).toBeFalsy()
    expect(request.flavor).toBe('capcut')
    expect(request.draftName).toBe('成片')
    expect(request.content?.canvas_config).toBeDefined()
    expect(request.meta?.draft_name).toBe('成片')
    expect(request.media?.length).toBe(1)
    // Media travel as absolute paths — 剪映 resolves them absolutely.
    expect(request.media?.[0]?.srcPath).toBe(join(bundleAssetsOf(), 'a.mp4'))
    expect(textOf(result)).toContain('/drafts/预告')
    expect(textOf(result)).toContain('CapCut')
  })

  test('an empty cut is said plainly rather than written as a blank draft', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    setTimelineJianyingHost(async () => ({ ok: true, path: '/drafts/空' }))
    const result = await handleTimelineTool(ctx(project), { command: 'jianying' })
    expect(result.isError).toBeFalsy()
    expect(textOf(result)).toContain('no clips')
  })
})

describe('timeline_tool jianying-otio — a 剪映 OTIO package', () => {
  const withMedia = async () => {
    mkdirSync(join(sessionOf(), 'assets'), { recursive: true })
    writeFileSync(join(sessionOf(), 'assets', 'a.mp4'), new Uint8Array([1, 2, 3, 4]))
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
  }

  test('writes content.otio and media into an otioz and reports where it landed', async () => {
    await withMedia()
    const out = join(sessionOf(), 'exports', '预告.otioz')
    const result = await handleTimelineTool(ctx(project), { command: ['jianying-otio', '--out', out] })
    expect(result.isError).toBeFalsy()
    expect(existsSync(out)).toBe(true)

    const entries = unzipSync(new Uint8Array(readFileSync(out)))
    expect(Object.keys(entries).sort()).toEqual(['content.otio', 'media/a.mp4'])
    const content = JSON.parse(strFromU8(entries['content.otio']!)) as {
      OTIO_SCHEMA: string
      metadata: { jianying: { canvas: { width: number; height: number } } }
      tracks: { children: Array<{ kind: string; children: Array<Record<string, any>> }> }
    }
    expect(content.OTIO_SCHEMA).toBe('Timeline.1')
    expect(content.metadata.jianying.canvas).toMatchObject({ width: 1920, height: 1080 })
    expect(content.tracks.children[0]!.children[0]!.media_reference.target_url).toBe('media/a.mp4')
    expect(textOf(result)).toContain(out)
    expect(textOf(result)).toContain('剪映')
  })

  test('defaults to timelines/exports/<name>.otioz', async () => {
    await withMedia()
    const result = await handleTimelineTool(ctx(project), { command: 'jianying-otio' })
    expect(result.isError).toBeFalsy()
    const out = join(timelinesOf(), 'exports', '预告.otioz')
    expect(existsSync(out)).toBe(true)
    expect(textOf(result)).toContain(out)
  })

  test('a missing source file fails in words instead of writing an incomplete package', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/missing.mp4","duration":4}]'],
    })
    const out = join(sessionOf(), 'exports', 'missing.otioz')
    const result = await handleTimelineTool(ctx(project), { command: ['jianying-otio', '--out', out] })
    expect(result.isError).toBe(true)
    expect(textOf(result)).toContain('Could not write')
    expect(existsSync(out)).toBe(false)
  })

  test('an empty cut is said plainly rather than written as a blank package', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const result = await handleTimelineTool(ctx(project), { command: 'jianying-otio' })
    expect(result.isError).toBeFalsy()
    expect(textOf(result)).toContain('no clips')
  })
})

describe('timeline_tool blend, takes and generation', () => {
  const stateDoc = async (): Promise<EditDocument> =>
    JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))

  test('sets blend modes on clips and overlays, and normal clears them', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'add_clip', src: 'assets/a.mp4', duration: 4 },
          { op: 'add_overlay', overlay: { kind: 'text', id: 'title-1', text: '标题', start: 0, duration: 2 } },
        ]),
      ],
    })
    const first = await stateDoc()
    const clipId = first.tracks[0]!.clips[0]!.id

    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'set_blend_mode', id: clipId, mode: 'screen' },
          { op: 'set_blend_mode', id: 'title-1', mode: 'difference' },
        ]),
      ],
    })
    const screened = await stateDoc()
    expect(screened.tracks[0]!.clips[0]!.blendMode).toBe('screen')
    expect(itemsOf(screened)[0]!.blendMode).toBe('difference')

    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'set_blend_mode', id: clipId, mode: 'normal' },
          { op: 'set_blend_mode', id: 'title-1', mode: 'normal' },
        ]),
      ],
    })
    const cleared = await stateDoc()
    expect(cleared.tracks[0]!.clips[0]!.blendMode).toBeUndefined()
    expect(itemsOf(cleared)[0]!.blendMode).toBeUndefined()

    const bad = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', `[{"op":"set_blend_mode","id":"${clipId}","mode":"melt"}]`],
    })
    expect(bad.isError).toBe(true)
    expect(textOf(bad)).toContain('set_blend_mode.mode')
  })

  test('adds, switches and removes clip takes without touching timing', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4,"start":1}]'],
    })
    const clipId = (await stateDoc()).tracks[0]!.clips[0]!.id

    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'add_clip_take', id: clipId, src: 'assets/b.mp4' },
          { op: 'set_clip_take', id: clipId, src: 'assets/b.mp4' },
        ]),
      ],
    })
    const swapped = (await stateDoc()).tracks[0]!.clips[0]!
    expect(swapped.src).toBe(join(bundleAssetsOf(), 'b.mp4'))
    expect(swapped.takes).toEqual([join(bundleAssetsOf(), 'a.mp4')])
    expect(swapped.start).toBe(1)
    expect(swapped.duration).toBe(4)

    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([{ op: 'remove_clip_take', id: clipId, src: 'assets/a.mp4' }]),
      ],
    })
    expect((await stateDoc()).tracks[0]!.clips[0]!.takes).toBeUndefined()
  })

  test('records and clears generation provenance', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    const clipId = (await stateDoc()).tracks[0]!.clips[0]!.id

    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          {
            op: 'set_generation',
            id: clipId,
            prompt: '海边日落',
            model: 'seedream-4.0',
            params: { seed: 42 },
            references: ['assets/ref.png'],
          },
        ]),
      ],
    })
    const recorded = (await stateDoc()).tracks[0]!.clips[0]!.generation!
    expect(recorded).toEqual({
      prompt: '海边日落',
      model: 'seedream-4.0',
      params: { seed: 42 },
      references: [join(bundleAssetsOf(), 'ref.png')],
    })

    const bad = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([{ op: 'set_generation', id: clipId, params: ['not', 'object'] }]),
      ],
    })
    expect(bad.isError).toBe(true)

    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', JSON.stringify([{ op: 'set_generation', id: clipId, clear: true }])],
    })
    expect((await stateDoc()).tracks[0]!.clips[0]!.generation).toBeUndefined()
  })
})

describe('timeline_tool clip markers and animation presets', () => {
  const stateDoc = async (): Promise<EditDocument> =>
    JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))

  test('adds, updates, lists and removes source-time clip markers', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4,"in":10}]'],
    })
    const clipId = (await stateDoc()).tracks[0]!.clips[0]!.id

    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          {
            op: 'add_clip_marker',
            id: clipId,
            time: 12.5,
            name: '回头',
            comment: '再收紧',
            color: 'red',
          },
          { op: 'add_clip_marker', id: clipId, time: 11, duration: 1.5, name: '口播' },
        ]),
      ],
    })
    const added = (await stateDoc()).tracks[0]!.clips[0]!.markers!
    expect(added.map((marker) => [marker.time, marker.name])).toEqual([
      [11, '口播'],
      [12.5, '回头'],
    ])
    expect(added[0]!.duration).toBe(1.5)
    const markerId = added[1]!.id

    // State lists each marker with its id so update/remove can address it.
    const state = textOf(await handleTimelineTool(ctx(project), { command: 'state' }))
    expect(state).toContain(markerId)
    expect(state).toContain('marker')

    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          {
            op: 'update_clip_marker',
            id: clipId,
            markerId,
            time: 7,
            duration: null,
            name: '最佳镜头',
            color: 'blue',
          },
        ]),
      ],
    })
    const updated = (await stateDoc()).tracks[0]!.clips[0]!.markers!
    const changed = updated.find((marker) => marker.id === markerId)!
    expect(changed).toMatchObject({ time: 7, name: '最佳镜头', comment: '再收紧', color: 'blue' })
    expect(changed.duration).toBeUndefined()

    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([{ op: 'remove_clip_marker', id: clipId, markerId }]),
      ],
    })
    expect((await stateDoc()).tracks[0]!.clips[0]!.markers).toHaveLength(1)

    const bad = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'add_clip_marker', id: clipId, time: 1, color: 'melt' },
          { op: 'remove_clip_marker', id: clipId, markerId: 'nope' },
        ]),
      ],
    })
    expect(bad.isError).toBe(true)
  })

  test('applies and clears animation presets as ordinary keyframes', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    const clipId = (await stateDoc()).tracks[0]!.clips[0]!.id

    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'set_clip_animation', id: clipId, preset: 'fade-in', inDuration: 0.5 },
        ]),
      ],
    })
    const frames = (await stateDoc()).tracks[0]!.clips[0]!.keyframes!
    expect(frames).toHaveLength(2)
    expect(frames[0]).toMatchObject({ time: 0, opacity: 0 })
    expect(frames[1]).toMatchObject({ opacity: 1, easing: 'ease-out' })

    // `none` removes the animation but leaves the static transform alone.
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([{ op: 'set_clip_animation', id: clipId, preset: 'none' }]),
      ],
    })
    expect((await stateDoc()).tracks[0]!.clips[0]!.keyframes).toBeUndefined()

    const bad = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([{ op: 'set_clip_animation', id: clipId, preset: 'explode' }]),
      ],
    })
    expect(bad.isError).toBe(true)
    expect(textOf(bad)).toContain('set_clip_animation.preset')
  })
})

describe('timeline_tool check and vocabulary', () => {
  test('vocabulary lists the format names in text and JSON', async () => {
    const short = textOf(await handleTimelineTool(ctx(project), { command: 'vocabulary' }))
    expect(short).toContain('tracks: video, audio, caption, text, graphics')
    expect(short).toContain('transitions:')
    expect(short).toContain('crossfade')

    const json = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'vocabulary --json' })))
    expect(json.format.source).toBe('index.tlml.html')
    expect(json.format.manifest).toBeUndefined()
    expect(json.tracks.itemTrackKinds).toEqual(['caption', 'text', 'graphics'])
    expect(json.transitions.map((item: { kind: string }) => item.kind)).toContain('crossfade')
    expect(json.keyframeEasings).toContain('ease-out')
    expect(json.maskShapes).toEqual(['rectangle', 'ellipse', 'polygon'])
    expect(json.exportPresets.map((item: { id: string }) => item.id)).toContain('vertical')
    expect(json.ops).toContain('add_clip')
    expect(json.commands).toContain('check')
    expect(json.commandCatalog.map((entry: { op: string }) => entry.op).sort()).toEqual(
      [...json.ops].sort(),
    )
    const addClipSpec = json.commandCatalog.find((entry: { op: string }) => entry.op === 'add_clip')
    expect(addClipSpec.fields.src).toMatchObject({ type: 'string', required: true })
    expect(addClipSpec.fields.volume).toMatchObject({ type: 'number', min: 0, max: 1, default: 1 })
    expect(addClipSpec.example).toMatchObject({ op: 'add_clip', src: 'assets/a.mp4' })
    expect(short).toContain('commandCatalog')
  })

  test('check passes a clean timeline and reports a missing source with a hint', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    mkdirSync(join(sessionOf(), 'assets'), { recursive: true })
    writeFileSync(join(sessionOf(), 'assets', 'a.mp4'), Buffer.from([0]))
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })

    const ok = textOf(await handleTimelineTool(ctx(project), { command: 'check' }))
    expect(ok).toContain('OK')
    expect(ok).toContain('1 clip(s)')

    rmSync(join(sessionOf(), 'assets', 'a.mp4'))
    const report = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: ['check', '--json'] })))
    expect(report.ok).toBe(false)
    const issue = report.issues.find((item: { code: string }) => item.code === 'missing-source')
    expect(issue).toBeDefined()
    expect(issue.severity).toBe('error')
    expect(issue.hint).toContain('Move the file back')
  })

  test('check reports a broken source as a teachable issue rather than throwing', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const path = join(timelinesOf(), '预告', 'index.tlml.html')
    writeFileSync(path, '<timeline><bogus/></timeline>')
    const result = await handleTimelineTool(ctx(project), { command: 'check --json' })
    expect(result.isError).toBeFalsy()
    const report = JSON.parse(textOf(result))
    expect(report.ok).toBe(false)
    expect(report.issues[0].code).toBe('unknown-element')
    expect(report.issues[0].hint).toBeTruthy()
  })

  test('check flags overlapping items on one item track', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    writeFileSync(
      join(timelinesOf(), '预告', 'index.tlml.html'),
      '<timeline width="1080" height="1920" fps="30">' +
        '<track kind="video"></track>' +
        '<track kind="caption">' +
        '<cue at="0s" for="2s">第一句</cue><cue at="1s" for="2s">第二句</cue>' +
        '</track>' +
        '</timeline>',
    )
    const report = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'check --json' })))
    const issue = report.issues.find((item: { code: string }) => item.code === 'item-overlap')
    expect(issue).toBeDefined()
    expect(issue.severity).toBe('warning')
    expect(issue.hint).toContain('another track')
  })

  test('check validates project font files and glyph coverage without rendering', async () => {
    /** Minimal TrueType file with one format-12 Unicode cmap. */
    const makeFont = (groups: Array<[number, number, number]>): Buffer => {
      const subtable = 16 + groups.length * 12
      const cmapLength = 12 + subtable
      const buffer = Buffer.alloc(28 + cmapLength)
      buffer.writeUInt32BE(0x00010000, 0)
      buffer.writeUInt16BE(1, 4)
      buffer.write('cmap', 12, 'ascii')
      buffer.writeUInt32BE(28, 20)
      buffer.writeUInt32BE(cmapLength, 24)
      buffer.writeUInt16BE(1, 30)
      buffer.writeUInt16BE(3, 32)
      buffer.writeUInt16BE(10, 34)
      buffer.writeUInt32BE(12, 36)
      const sub = 40
      buffer.writeUInt16BE(12, sub)
      buffer.writeUInt32BE(subtable, sub + 4)
      buffer.writeUInt32BE(groups.length, sub + 12)
      groups.forEach(([start, end, glyph], index) => {
        const at = sub + 16 + index * 12
        buffer.writeUInt32BE(start, at)
        buffer.writeUInt32BE(end, at + 4)
        buffer.writeUInt32BE(glyph, at + 8)
      })
      return buffer
    }

    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'add_overlay', overlay: { kind: 'text', text: '你好', start: 0, duration: 2 } },
        ]),
      ],
    })
    const fontsDir = join(timelinesOf(), 'fonts')
    mkdirSync(fontsDir, { recursive: true })

    const missing = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'check --json' })))
    expect(missing.ok).toBe(false)
    const missingFont = missing.issues.find((item: { code: string }) => item.code === 'missing-font')
    expect(missingFont?.path).toBe('fonts/noto-sans-sc')
    expect(missingFont?.hint).toContain('timelines/fonts/')

    // A font covering 你 but not 好 must be reported as a missing glyph, not a fallback.
    writeFileSync(join(fontsDir, 'noto-sans-sc.ttf'), makeFont([[0x4f60, 0x4f60, 10]]))
    const gap = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'check --json' })))
    expect(gap.ok).toBe(false)
    expect(gap.issues.some((item: { code: string }) => item.code === 'missing-font')).toBe(false)
    const glyph = gap.issues.find((item: { code: string }) => item.code === 'missing-glyph')
    expect(glyph?.message).toContain('U+597D')
    expect(glyph?.path).toContain('style.fontFamily')

    writeFileSync(join(fontsDir, 'noto-sans-sc.ttf'), makeFont([[0x4f60, 0x597d, 10]]))
    const clean = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'check --json' })))
    expect(clean.ok).toBe(true)
    expect(clean.issues.some((item: { code: string }) => item.code === 'missing-glyph')).toBe(false)
  })

  test('check accepts a commercial-safe catalog font installed on this machine without a file', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'add_overlay', overlay: { kind: 'text', text: '你好', start: 0, duration: 2 } },
        ]),
      ],
    })
    setTimelineFontProbe(async () => ({ available: true, families: ['Noto Sans SC'] }))
    try {
      const report = JSON.parse(
        textOf(await handleTimelineTool(ctx(project), { command: 'check --json' })),
      )
      expect(report.ok).toBe(true)
      expect(report.issues.some((item: { code: string }) => item.code === 'missing-font')).toBe(
        false,
      )
    } finally {
      setTimelineFontProbe(null)
    }
  })

  test('writes refuse items that overlap on the same track', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const addTwo = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'add_overlay', overlay: { kind: 'caption', text: '一', start: 0, duration: 2 } },
          { op: 'add_overlay', overlay: { kind: 'caption', text: '二', start: 1, duration: 2 } },
        ]),
      ],
    })
    expect(addTwo.isError).toBe(true)
    expect(textOf(addTwo)).toContain('cannot overlap')
    let doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(itemsOf(doc)).toHaveLength(0)

    const added = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'add_overlay', overlay: { kind: 'caption', id: 'c1', text: '一', start: 0, duration: 2 } },
          { op: 'add_overlay', overlay: { kind: 'caption', id: 'c2', text: '三', start: 3, duration: 2 } },
          { op: 'add_overlay', overlay: { kind: 'text', id: 't1', text: '二', start: 0, duration: 2 } },
          { op: 'add_track', kind: 'caption' },
        ]),
      ],
    })
    expect(added.isError).toBeFalsy()
    doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))

    const movedInto = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([{ op: 'update_overlay', id: 'c1', change: { start: 2.5 } }]),
      ],
    })
    expect(movedInto.isError).toBe(true)
    expect(textOf(movedInto)).toContain('cannot overlap')

    const placedOther = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'add_overlay', overlay: { kind: 'caption', id: 'c3', text: '四', start: 0, duration: 2, trackId: 'caption-2' } },
        ]),
      ],
    })
    expect(placedOther.isError).toBeFalsy()
    const movedTrack = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([{ op: 'move_overlay', id: 'c1', trackId: 'caption-2' }]),
      ],
    })
    expect(movedTrack.isError).toBe(true)
    expect(textOf(movedTrack)).toContain('cannot overlap')
  })

  test('fonts lists the commercial-safe catalog with installed status', async () => {
    const withoutHost = JSON.parse(
      textOf(await handleTimelineTool(ctx(project), { command: 'fonts --json' })),
    )
    expect(withoutHost.available).toBe(false)
    expect(withoutHost.message).toBeTruthy()
    expect(withoutHost.fonts.some((font: { id: string }) => font.id === 'smiley-sans')).toBe(true)
    expect(
      withoutHost.fonts.find((font: { id: string }) => font.id === 'noto-sans-sc')?.default,
    ).toBe(true)
    expect(withoutHost.fonts.some((font: { id: string }) => font.id === 'alibaba-puhuiti')).toBe(
      true,
    )
    expect(
      withoutHost.fonts.every(
        (font: { installed: boolean | null }) => font.installed === null,
      ),
    ).toBe(true)

    setTimelineFontProbe(async () => ({
      available: true,
      families: ['Noto Sans SC', 'Smiley Sans', 'Microsoft YaHei'],
    }))
    const report = JSON.parse(
      textOf(await handleTimelineTool(ctx(project), { command: 'fonts --json' })),
    )
    expect(report.available).toBe(true)
    const byId = new Map(
      report.fonts.map((font: { id: string; installed: boolean }) => [font.id, font.installed]),
    )
    expect(byId.get('noto-sans-sc')).toBe(true)
    expect(byId.get('smiley-sans')).toBe(true)
    expect(byId.get('lxgw-wenkai')).toBe(false)
    expect(report.fonts.some((font: { family: string }) => font.family === 'Microsoft YaHei')).toBe(
      false,
    )
    const human = textOf(await handleTimelineTool(ctx(project), { command: 'fonts' }))
    expect(human).toContain('思源黑体')
    expect(human).toContain('installed')
    setTimelineFontProbe(null)
  })

  test('templates lists looks with categories, usage hints and font needs', async () => {
    const report = JSON.parse(
      textOf(await handleTimelineTool(ctx(project), { command: 'templates --json' })),
    )
    expect(report.categories).toEqual(['subtitle', 'title', 'label', 'promo', 'utility'])
    expect(report.templates).toHaveLength(46)
    const sticker = report.templates.find((template: { id: string }) => template.id === 'sticker-tilt')
    expect(sticker).toMatchObject({
      label: '倾斜贴纸标签',
      category: 'label',
    })
    expect(sticker.when).toContain('贴纸')
    expect(sticker.requiresFont).toContain('alibaba-puhuiti')
    expect(sticker.tags).toContain('促销')

    const subtitles = JSON.parse(
      textOf(
        await handleTimelineTool(ctx(project), {
          command: 'templates --category subtitle --json',
        }),
      ),
    )
    expect(subtitles.templates.length).toBeGreaterThan(0)
    expect(
      subtitles.templates.every(
        (template: { category: string }) => template.category === 'subtitle',
      ),
    ).toBe(true)

    const human = textOf(await handleTimelineTool(ctx(project), { command: 'templates' }))
    expect(human).toContain('[subtitle]')
    expect(human).toContain('clean-sub')
    expect(human).toContain('add_subtitles')

    const bad = await handleTimelineTool(ctx(project), { command: 'templates --category nope' })
    expect(bad.isError).toBe(true)
    expect(textOf(bad)).toContain('Unknown template category')
  })

  test('restricted fonts are refused on writes and flagged by check', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const overlay = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          {
            op: 'add_overlay',
            overlay: {
              kind: 'text',
              text: '标题',
              start: 0,
              duration: 2,
              style: { fontFamily: 'Microsoft YaHei' },
            },
          },
        ]),
      ],
    })
    expect(overlay.isError).toBe(true)
    expect(textOf(overlay)).toContain('restricted')

    const subtitles = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          {
            op: 'add_subtitles',
            cues: [{ start: 0, end: 2, text: '你好' }],
            style: { fontFamily: '苹方-简' },
          },
        ]),
      ],
    })
    expect(subtitles.isError).toBe(true)
    expect(textOf(subtitles)).toContain('restricted')

    const track = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'add_track', kind: 'caption', style: { fontFamily: 'FZLanTingHeiS-R-GB' } },
        ]),
      ],
    })
    expect(track.isError).toBe(true)

    writeFileSync(
      join(timelinesOf(), '预告', 'index.tlml.html'),
      '<timeline width="1080" height="1920" fps="30">' +
        '<track kind="video"></track>' +
        '<track kind="caption">' +
        '<cue preset="subtitle" at="0s" for="2s" font-family="Microsoft YaHei">你好</cue>' +
        '</track>' +
        '</timeline>',
    )
    const report = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'check --json' })))
    const issue = report.issues.find((item: { code: string }) => item.code === 'restricted-font')
    expect(issue).toBeDefined()
    expect(issue.severity).toBe('error')
    expect(issue.path).toContain('style.fontFamily')
  })

  test('add_track/set_track carry language and style, and add_subtitles carries box/animation', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const readDoc = async (): Promise<EditDocument> =>
      JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const added = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'add_track', kind: 'caption' },
          {
            op: 'add_track',
            kind: 'caption',
            language: 'en',
            style: { fontSize: 36, color: '#ffe066' },
          },
          {
            op: 'add_subtitles',
            trackId: 'caption-2',
            cues: [{ start: 0, end: 2, text: 'Hello' }],
            box: { x: 0.08, y: 0.88, w: 0.84, h: 0.08 },
            animation: { preset: 'fade' },
            opacity: 0.9,
          },
        ]),
      ],
    })
    expect(added.isError).toBeFalsy()
    let doc = await readDoc()
    let track = doc.tracks.find((candidate) => candidate.id === 'caption-2')
    expect(track).toMatchObject({
      language: 'en',
      style: { fontSize: 36, color: '#ffe066' },
    })
    expect(track?.items[0]).toMatchObject({
      text: 'Hello',
      box: { x: 0.08, y: 0.88, w: 0.84, h: 0.08 },
      animation: { preset: 'fade' },
      opacity: 0.9,
    })

    const changed = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'set_track', trackId: 'caption-2', language: 'zh', style: { fontSize: 44 } },
        ]),
      ],
    })
    expect(changed.isError).toBeFalsy()
    doc = await readDoc()
    track = doc.tracks.find((candidate) => candidate.id === 'caption-2')
    expect(track).toMatchObject({
      language: 'zh',
      style: { fontSize: 44, color: '#ffe066' },
    })

    const cleared = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([{ op: 'set_track', trackId: 'caption-2', language: null, style: null }]),
      ],
    })
    expect(cleared.isError).toBeFalsy()
    doc = await readDoc()
    track = doc.tracks.find((candidate) => candidate.id === 'caption-2')
    expect(track?.language).toBeUndefined()
    expect(track?.style).toBeUndefined()
  })

  test('shape overlays land on graphics and follow the same one-item-per-lane rule', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const readDoc = async (): Promise<EditDocument> =>
      JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    const added = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          {
            op: 'add_overlay',
            overlay: {
              id: 'arrow-1',
              kind: 'shape',
              shape: 'arrow',
              start: 0,
              duration: 2,
              box: { x: 0.2, y: 0.5, w: 0.3, h: 0.08 },
              fill: '#ff3b30',
              stroke: { width: 6, color: '#ffffff' },
              rotate: -15,
            },
          },
        ]),
      ],
    })
    expect(added.isError).toBeFalsy()
    const doc = await readDoc()
    const graphics = doc.tracks.find((track) => track.kind === 'graphics')
    expect(graphics?.items[0]).toMatchObject({
      id: 'arrow-1',
      kind: 'shape',
      shape: 'arrow',
      box: { x: 0.2, y: 0.5, w: 0.3, h: 0.08 },
      fill: '#ff3b30',
      stroke: { width: 6, color: '#ffffff' },
      rotate: -15,
    })

    const overlap = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          {
            op: 'add_overlay',
            overlay: {
              kind: 'shape',
              shape: 'rect',
              start: 1,
              duration: 2,
              box: { x: 0.1, y: 0.1, w: 0.2, h: 0.2 },
            },
          },
        ]),
      ],
    })
    expect(overlap.isError).toBe(true)
    expect(textOf(overlap)).toContain('cannot overlap')
  })

  test('add_subtitles can start from a template and override it', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const result = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          {
            op: 'add_subtitles',
            template: 'bilingual-sub',
            cues: [{ start: 0, end: 2, text: 'Hello' }],
            style: { color: '#ffe066' },
          },
        ]),
      ],
    })
    expect(result.isError).toBeFalsy()
    const doc = JSON.parse(
      textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })),
    ) as EditDocument
    const cue = itemsOf(doc).find((item) => item.text === 'Hello')
    expect(cue).toMatchObject({
      kind: 'caption',
      preset: 'subtitle',
      box: { x: 0.08, y: 0.86, w: 0.84, h: 0.09 },
      style: { fontSize: 32, color: '#ffe066' },
      animation: { preset: 'fade' },
    })
  })

  test('add_subtitles rejects a transcript whose cues overlap on one track', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const result = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          {
            op: 'add_subtitles',
            cues: [
              { start: 0, end: 2, text: '第一句' },
              { start: 1, end: 3, text: '第二句' },
            ],
          },
        ]),
      ],
    })
    expect(result.isError).toBe(true)
    expect(textOf(result)).toContain('cannot overlap')
    const doc = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))
    expect(itemsOf(doc)).toHaveLength(0)
  })

  test('add_subtitles maps source cues through sourceClipId window and speed', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    mkdirSync(join(sessionOf(), 'assets'), { recursive: true })
    writeFileSync(join(sessionOf(), 'assets', 'a.mp4'), Buffer.from([0]))
    const first = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'add_clip', src: 'assets/a.mp4', start: 2, in: 1, duration: 4 },
        ]),
      ],
    })
    expect(first.isError).toBeFalsy()
    let doc = JSON.parse(
      textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })),
    ) as EditDocument
    const clipId = doc.tracks[0]!.clips[0]!.id
    const mapped = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          {
            op: 'add_subtitles',
            sourceClipId: clipId,
            cues: [
              { start: 0, end: 1, text: '窗口前' },
              { start: 0.5, end: 2.5, text: '第一句' },
              { start: 4, end: 6, text: '第二句' },
              { start: 6, end: 7, text: '窗口后' },
            ],
          },
        ]),
      ],
    })
    expect(mapped.isError).toBeFalsy()
    doc = JSON.parse(
      textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })),
    ) as EditDocument
    const cues = itemsOf(doc).filter((overlay) => overlay.kind === 'caption')
    expect(cues.map((cue) => [cue.text, cue.start, cue.duration])).toEqual([
      ['第一句', 2, 1.5],
      ['第二句', 5, 1],
    ])
  })

  test('add_subtitles sourceClipId maps through clip speed', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    mkdirSync(join(sessionOf(), 'assets'), { recursive: true })
    writeFileSync(join(sessionOf(), 'assets', 'a.mp4'), Buffer.from([0]))
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([{ op: 'add_clip', src: 'assets/a.mp4', start: 1, duration: 4 }]),
      ],
    })
    let doc = JSON.parse(
      textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })),
    ) as EditDocument
    const clipId = doc.tracks[0]!.clips[0]!.id
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([{ op: 'set_speed', id: clipId, speed: 2, ripple: false }]),
      ],
    })
    // Speed 2 halves the timeline length: source [0, 4] plays over timeline [1, 3].
    const after = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          {
            op: 'add_subtitles',
            sourceClipId: clipId,
            cues: [{ start: 1, end: 3, text: '倍速句' }],
          },
        ]),
      ],
    })
    expect(after.isError).toBeFalsy()
    doc = JSON.parse(
      textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })),
    ) as EditDocument
    const sped = itemsOf(doc).find((overlay) => overlay.text === '倍速句')
    expect(sped).toMatchObject({ start: 1.5, duration: 1 })
  })

  test('add_subtitles refuses a missing sourceClipId or cues outside its window', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const missing = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          {
            op: 'add_subtitles',
            sourceClipId: 'clip-9',
            cues: [{ start: 0, end: 1, text: '你好' }],
          },
        ]),
      ],
    })
    expect(missing.isError).toBe(true)
    expect(textOf(missing)).toContain('no clip clip-9')

    mkdirSync(join(sessionOf(), 'assets'), { recursive: true })
    writeFileSync(join(sessionOf(), 'assets', 'a.mp4'), Buffer.from([0]))
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([{ op: 'add_clip', src: 'assets/a.mp4', start: 0, in: 10, duration: 2 }]),
      ],
    })
    const doc = JSON.parse(
      textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })),
    ) as EditDocument
    const clipId = doc.tracks[0]!.clips[0]!.id
    const outside = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          {
            op: 'add_subtitles',
            sourceClipId: clipId,
            cues: [{ start: 0, end: 1, text: '窗口外' }],
          },
        ]),
      ],
    })
    expect(outside.isError).toBe(true)
    expect(textOf(outside)).toContain('source window')
  })

  test('check flags overlapping clips on one track', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    mkdirSync(join(sessionOf(), 'assets'), { recursive: true })
    writeFileSync(join(sessionOf(), 'assets', 'a.mp4'), Buffer.from([0]))
    writeFileSync(join(sessionOf(), 'assets', 'b.mp4'), Buffer.from([0]))
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        '[{"op":"add_clip","src":"assets/a.mp4","duration":4},{"op":"add_clip","src":"assets/b.mp4","start":2,"duration":2,"trackId":"video-1"}]',
      ],
    })
    const report = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'check --json' })))
    expect(report.issues.some((item: { code: string }) => item.code === 'overlap')).toBe(true)
  })
})

describe('timeline_tool storyboard', () => {
  afterEach(() => setTimelineSnapshot(null))

  test('refuses in words on a host with no renderer', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    mkdirSync(join(sessionOf(), 'assets'), { recursive: true })
    writeFileSync(join(sessionOf(), 'assets', 'a.mp4'), Buffer.from([0]))
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    const result = await handleTimelineTool(ctx(project), { command: 'storyboard' })
    expect(result.isError).toBe(true)
    expect(textOf(result)).toContain('渲染器')
  })

  test('draws frames every N seconds and writes one HTML contact sheet', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    mkdirSync(join(sessionOf(), 'assets'), { recursive: true })
    writeFileSync(join(sessionOf(), 'assets', 'a.mp4'), Buffer.from([0]))
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":5}]'],
    })

    const asked: number[] = []
    setTimelineSnapshot(async (input) => {
      asked.push(input.at)
      writeFileSync(input.outPath, Buffer.from([0xff, 0xd8, 0xff]))
      return { ok: true, path: input.outPath, width: 480, height: 270 }
    })

    const result = await handleTimelineTool(ctx(project), { command: 'storyboard --every 2' })
    expect(result.isError).toBeFalsy()
    expect(textOf(result)).toContain('Storyboard —')

    const htmlPath = join(timelinesOf(), 'frames', '预告-storyboard.html')
    expect(existsSync(htmlPath)).toBe(true)
    const html = readFileSync(htmlPath, 'utf8')
    expect(html).toContain('<!doctype html>')
    expect(html).toContain('预告')
    expect(html.match(/<figure>/g)?.length).toBe(asked.length)
    expect(html).toContain('0.00s')
    expect(html).toContain('frame-01-0.00s.jpg')
    expect(asked[0]).toBe(0)
    expect(asked.at(-1)).toBeGreaterThan(4.9)
  })

  test('--json reports the html path and every frame', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    mkdirSync(join(sessionOf(), 'assets'), { recursive: true })
    writeFileSync(join(sessionOf(), 'assets', 'a.mp4'), Buffer.from([0]))
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":3}]'],
    })
    setTimelineSnapshot(async (input) => {
      writeFileSync(input.outPath, Buffer.from([0xff, 0xd8, 0xff]))
      return { ok: true, path: input.outPath, width: 480, height: 270 }
    })
    const report = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'storyboard --json' })))
    expect(report.ok).toBe(true)
    expect(report.html).toContain('预告-storyboard.html')
    expect(report.frames.length).toBeGreaterThan(0)
    expect(report.frames[0].at).toBe(0)
    expect(existsSync(report.frames[0].path)).toBe(true)
  })
})

describe('timeline_tool preview', () => {
  test('copies the runtime beside a bundle source and answers its path/URL', async () => {
    const dir = join(timelinesOf(), 'demo')
    mkdirSync(dir, { recursive: true })
    writeFileSync(
      join(dir, 'index.tlml.html'),
      `<!doctype html><meta charset="utf-8"><title>Demo</title>
<script src="timeline-runtime.js"></script>
<timeline width="640" height="360" fps="30">
  <track kind="video"><clip src="assets/a.mp4" at="0s" for="2s"/></track>
  <track kind="caption"><cue at="0.1s" for="1s">你好</cue></track>
</timeline>`,
    )

    const result = await handleTimelineTool(ctx(project), { command: `preview --file ${dir} --json` })
    expect(result.isError).toBeFalsy()
    const report = JSON.parse(textOf(result))
    expect(report.ok).toBe(true)
    expect(report.source).toBe(join(dir, 'index.tlml.html'))
    expect(existsSync(join(dir, 'timeline-runtime.js'))).toBe(true)
    expect(report.url.startsWith('file://')).toBe(true)
    expect(report.runtime).toBe(join(dir, 'timeline-runtime.js'))
  })

  test('refuses an invalid source with teachable issues', async () => {
    const dir = join(timelinesOf(), 'bad')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'index.tlml.html'), '<timeline><track kind="video"><clip src="a.mp4" at="0s" for="2s" sparkle="1"/></track></timeline>')
    const result = await handleTimelineTool(ctx(project), { command: `preview --file ${dir}` })
    expect(result.isError).toBe(true)
    expect(textOf(result)).toContain('source did not compile')
    expect(textOf(result)).toContain('unknown-attribute')
    expect(textOf(result)).toContain('hint:')
  })

  test('on a hub with a public WebUI address, preview answers the same-origin HTTP URL', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const previousWs = process.env.CRAFT_WEBUI_WS_URL
    const previousUrl = process.env.CRAFT_WEBUI_URL
    process.env.CRAFT_WEBUI_WS_URL = 'wss://hub.example.com/craft/ws'
    delete process.env.CRAFT_WEBUI_URL
    try {
      const result = await handleTimelineTool(ctx(project), { command: `preview --file ${join(timelinesOf(), '预告')} --json` })
      expect(result.isError).toBeFalsy()
      const report = JSON.parse(textOf(result))
      expect(report.mode).toBe('http')
      expect(report.url.startsWith('https://hub.example.com/craft/api/html/')).toBe(true)
      expect(report.url.endsWith('/index.tlml.html')).toBe(true)
      expect(report.fileUrl.startsWith('file://')).toBe(true)
      const human = textOf(await handleTimelineTool(ctx(project), { command: `preview --file ${join(timelinesOf(), '预告')}` }))
      expect(human).toContain('https://hub.example.com/craft/api/html/')
      expect(human).not.toContain('File URL:')
    } finally {
      if (previousWs === undefined) delete process.env.CRAFT_WEBUI_WS_URL
      else process.env.CRAFT_WEBUI_WS_URL = previousWs
      if (previousUrl === undefined) delete process.env.CRAFT_WEBUI_URL
      else process.env.CRAFT_WEBUI_URL = previousUrl
    }
  })

  test('preview uses the running HTTP host origin registered by the host', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const previousWs = process.env.CRAFT_WEBUI_WS_URL
    const previousUrl = process.env.CRAFT_WEBUI_URL
    delete process.env.CRAFT_WEBUI_WS_URL
    delete process.env.CRAFT_WEBUI_URL
    setTimelinePreviewOriginResolver(() => 'http://127.0.0.1:4567/')
    try {
      const result = await handleTimelineTool(ctx(project), { command: `preview --file ${join(timelinesOf(), '预告')} --json` })
      expect(result.isError).toBeFalsy()
      const report = JSON.parse(textOf(result))
      expect(report.mode).toBe('http')
      expect(report.url.startsWith('http://127.0.0.1:4567/api/html/')).toBe(true)
      expect(report.url.endsWith('/index.tlml.html')).toBe(true)
    } finally {
      setTimelinePreviewOriginResolver(null)
      if (previousWs === undefined) delete process.env.CRAFT_WEBUI_WS_URL
      else process.env.CRAFT_WEBUI_WS_URL = previousWs
      if (previousUrl === undefined) delete process.env.CRAFT_WEBUI_URL
      else process.env.CRAFT_WEBUI_URL = previousUrl
    }
  })

  test('preview also answers the app browser craft-local URL when the desktop registers one', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    setTimelineCraftOriginResolver(() => 'craft-local://timeline-abc12345')
    try {
      const result = await handleTimelineTool(ctx(project), { command: `preview --file ${join(timelinesOf(), '预告')} --json` })
      expect(result.isError).toBeFalsy()
      const report = JSON.parse(textOf(result))
      expect(report.craftUrl).toBe('craft-local://timeline-abc12345/index.tlml.html')
      const human = textOf(await handleTimelineTool(ctx(project), { command: `preview --file ${join(timelinesOf(), '预告')}` }))
      expect(human).toContain('App browser: craft-local://timeline-abc12345/index.tlml.html')
    } finally {
      setTimelineCraftOriginResolver(null)
    }
  })

  test('the printed source is playable by the browser runtime', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    mkdirSync(join(sessionOf(), 'assets'), { recursive: true })
    writeFileSync(join(sessionOf(), 'assets', 'a.mp4'), Buffer.from([0]))
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    const result = await handleTimelineTool(ctx(project), { command: 'preview --json' })
    expect(result.isError).toBeFalsy()
    const report = JSON.parse(textOf(result))
    expect(report.source).toBe(join(timelinesOf(), '预告', 'index.tlml.html'))
    const printed = readFileSync(report.source, 'utf8')
    expect(printed).toContain('<script type="text/tlml" id="timeline-source">')
    expect(printed).toContain('<clip')
    expect(existsSync(join(timelinesOf(), '预告', 'timeline-runtime.js'))).toBe(true)
  })
})

describe('timeline bundles (timelines/<slug>/index.tlml.html)', () => {
  test('create builds index.tlml.html and timeline-runtime.js, with no manifest file', async () => {
    const result = await handleTimelineTool(ctx(project), {
      command: 'create --name demo --width 640 --height 360 --fps 24',
    })
    expect(result.isError).toBeFalsy()
    const dir = join(timelinesOf(), 'demo')
    expect(existsSync(join(dir, 'tl.json'))).toBe(false)
    expect(existsSync(join(dir, 'index.tlml.html'))).toBe(true)
    expect(existsSync(join(dir, 'timeline-runtime.js'))).toBe(true)

    const source = readFileSync(join(dir, 'index.tlml.html'), 'utf8')
    expect(source).toContain('<title>demo</title>')
    expect(source).toContain('<timeline width="640" height="360" fps="24">')
    expect(source).toContain('src="timeline-runtime.js"')
  })

  test('list, state and apply treat a bundle source as a timeline and bump revision in the source', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name demo --bundle' })
    const listed = textOf(await handleTimelineTool(ctx(project), { command: 'list' }))
    expect(listed).toContain('demo')
    expect(listed).toContain('rev 0')

    mkdirSync(join(sessionOf(), 'assets'), { recursive: true })
    writeFileSync(join(sessionOf(), 'assets', 'a.mp4'), Buffer.from([0]))
    const dir = join(timelinesOf(), 'demo')
    const applied = await handleTimelineTool(ctx(project), {
      command: ['apply', '--file', dir, '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":2}]'],
    })
    expect(applied.isError).toBeFalsy()

    const state = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: ['state', '--file', dir, '--json'] })))
    expect(state.revision).toBe(1)
    expect(state.tracks[0].clips).toHaveLength(1)

    const source = readFileSync(join(dir, 'index.tlml.html'), 'utf8')
    expect(source).toContain('revision="1"')
    expect(source).toContain('<clip')
    expect(source).toContain('for="2s"')
  })

  test('check validates a bundle source and can be previewed by path', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name demo --bundle' })
    const checked = textOf(await handleTimelineTool(ctx(project), { command: `check --file ${join(timelinesOf(), 'demo')}` }))
    expect(checked).toContain('OK')

    const previewed = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'preview --json' })))
    expect(previewed.source).toBe(join(timelinesOf(), 'demo', 'index.tlml.html'))
    expect(existsSync(join(timelinesOf(), 'demo', 'timeline-runtime.js'))).toBe(true)
  })

  test('writing a bundle back keeps masks, media overlays, effects, automation and audio tone', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name rich --bundle' })
    const dir = join(timelinesOf(), 'rich')
    mkdirSync(join(sessionOf(), 'assets'), { recursive: true })
    const assetA = join(sessionOf(), 'assets', 'a.mp4')
    const assetB = join(sessionOf(), 'assets', 'b.mp4')
    writeFileSync(assetA, Buffer.from([0]))
    writeFileSync(assetB, Buffer.from([0]))
    writeFileSync(
      join(dir, 'index.tlml.html'),
      `<!doctype html><meta charset="utf-8"><title>rich</title>
<script src="timeline-runtime.js"></script>
<timeline width="640" height="360" fps="30">
  <track kind="video" id="video-1">
    <clip id="c1" src="${assetA.replace(/\\/g, '/')}" at="0s" for="3s" speed="1.5" flip-x="true" crop-x="0.1" crop-y="0.1" crop-w="0.5" crop-h="0.5" volume="0.4" fade-in="0.2s" fade-out="0.3s">
      <keyframe at="0s" scale="1.1" easing="ease-out"/>
      <automation><gain at="0.5s" value="0.2"/></automation>
      <effect preset="cinema" brightness="0.9"><region x="0.1" y="0.1" w="0.2" h="0.2" mode="mosaic" strength="12"/></effect>
      <audio-effect highpass="120" bass="2" compress="true"/>
    </clip>
  </track>
  <track kind="graphics" id="graphics-1">
    <media id="pip-1" src="${assetB.replace(/\\/g, '/')}" at="0s" for="1s" x="0.7" y="0.05" w="0.25" h="0.25" volume="0.5" muted="false" frame-width="4" frame-color="#f00"/>
  </track>
  <marker id="m1" at="1s" name="cue"/>
  <mask id="k1" clip="c1" shape="polygon" x="0.1" y="0.1" w="0.4" h="0.4" inverted="true" opacity="0.8">
    <point x="0.5" y="0"/><point x="1" y="0.5"/><point x="0" y="0.5"/>
    <mask-keyframe at="0s" x="0.1" y="0.1" w="0.4" h="0.4"/>
  </mask>
</timeline>`,
    )

    // Any write rewrites the source from the compiled document; nothing outside the old subset may vanish.
    const applied = await handleTimelineTool(ctx(project), {
      command: ['apply', '--file', dir, '--ops', '[{"op":"add_marker","time":2,"name":"second"}]'],
    })
    expect(applied.isError).toBeFalsy()

    const state = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: [`state`, '--file', dir, '--json'].join(' ') })))
    const clip = state.tracks[0].clips[0]
    expect(clip.speed).toBe(1.5)
    expect(clip.transform.flipX).toBe(true)
    expect(clip.crop).toEqual({ x: 0.1, y: 0.1, w: 0.5, h: 0.5 })
    expect(clip.fade).toEqual({ fadeIn: 0.2, fadeOut: 0.3 })
    expect(clip.automation).toEqual([{ time: 0.5, value: 0.2 }])
    expect(clip.effect).toMatchObject({ preset: 'cinema', brightness: 0.9 })
    expect(clip.effect.regions).toHaveLength(1)
    expect(clip.effect.regions[0]).toMatchObject({ mode: 'mosaic', strength: 12 })
    expect(clip.audioEffect).toMatchObject({ highpass: 120, bass: 2, compress: true })
    expect(clip.keyframes).toHaveLength(1)

    const graphics = state.tracks.find((track: { kind: string }) => track.kind === 'graphics')
    expect(graphics.items[0]).toMatchObject({
      id: 'pip-1',
      kind: 'media',
      volume: 0.5,
      muted: false,
      frame: { width: 4, color: '#f00' },
    })

    expect(state.masks).toHaveLength(1)
    expect(state.masks[0]).toMatchObject({
      id: 'k1',
      clipId: 'c1',
      shape: 'polygon',
      combine: 'subtract',
      inverted: true,
      opacity: 0.8,
    })
    expect(state.masks[0].points).toHaveLength(3)
    expect(state.masks[0].keyframes).toHaveLength(1)
    expect(state.markers.map((marker: { id: string }) => marker.id)).toEqual(['m1', expect.any(String)])
  })

  test('the source is the one revision both writers see', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name revs --bundle' })
    const dir = join(timelinesOf(), 'revs')
    const source = `<!doctype html>
<title>revs</title>
<script type="text/tlml" id="timeline-source">
<timeline width="640" height="360" fps="30" revision="5">
  <track kind="video" id="video-1"></track>
</timeline>
</script>`
    writeFileSync(join(dir, 'index.tlml.html'), source)

    const state = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: `state --file ${dir} --json` })))
    expect(state.revision).toBe(5)

    const applied = await handleTimelineTool(ctx(project), {
      command: [`apply`, '--file', dir, '--ops', '[{"op":"add_marker","time":1}]'].join(' '),
    })
    expect(applied.isError).toBeFalsy()
    const after = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: `state --file ${dir} --json` })))
    expect(after.revision).toBe(6)
    expect(readFileSync(join(dir, 'index.tlml.html'), 'utf8')).toContain('revision="6"')
  })

  test('a direct hand edit of the source (same revision) is kept by the next apply', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name hand --bundle' })
    const dir = join(timelinesOf(), 'hand')
    mkdirSync(join(sessionOf(), 'assets'), { recursive: true })
    const asset = join(sessionOf(), 'assets', 'a.mp4')
    writeFileSync(asset, Buffer.from([0]))
    writeFileSync(
      join(dir, 'index.tlml.html'),
      `<!doctype html>
<title>hand</title>
<script type="text/tlml" id="timeline-source">
<timeline width="640" height="360" fps="30" revision="0">
  <track kind="video" id="video-1">
    <clip id="c1" src="${asset.replace(/\\/g, '/')}" at="0s" for="4s"/>
  </track>
</timeline>
</script>`,
    )

    // Someone edits the source by hand: the clip is trimmed to 2s, revision left at 0.
    const edited = readFileSync(join(dir, 'index.tlml.html'), 'utf8').replace('for="4s"', 'for="2s"')
    writeFileSync(join(dir, 'index.tlml.html'), edited)

    const applied = await handleTimelineTool(ctx(project), {
      command: [`apply`, '--file', dir, '--ops', '[{"op":"add_marker","time":1}]'].join(' '),
    })
    expect(applied.isError).toBeFalsy()

    const state = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: `state --file ${dir} --json` })))
    expect(state.tracks[0].clips[0].duration).toBe(2)
    expect(state.markers).toHaveLength(1)
    expect(state.revision).toBe(1)
  })
})

describe('timeline_tool poster and export fidelity', () => {
  test('poster is snapshot with a cover-file default name at 0s', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    mkdirSync(join(sessionOf(), 'assets'), { recursive: true })
    writeFileSync(join(sessionOf(), 'assets', 'a.mp4'), Buffer.from([0]))
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    setTimelineSnapshot(async (input) => ({ ok: true, path: input.outPath, width: 1920, height: 1080 }))
    const result = await handleTimelineTool(ctx(project), { command: 'poster' })
    expect(result.isError).toBeFalsy()
    expect(textOf(result)).toContain('poster-0.000.jpg')
    setTimelineSnapshot(null)
  })

  test('fcpxml --out appends the fidelity report', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    mkdirSync(join(sessionOf(), 'assets'), { recursive: true })
    writeFileSync(join(sessionOf(), 'assets', 'a.mp4'), Buffer.from([0]))
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'],
    })
    const out = join(timelinesOf(), 'exports', 'x.fcpxml')
    const result = await handleTimelineTool(ctx(project), { command: `fcpxml --out ${out}` })
    expect(result.isError).toBeFalsy()
    const text = textOf(result)
    expect(text).toContain('Wrote')
    expect(text).toContain('Fidelity —')
    expect(existsSync(out)).toBe(true)
  })
})

describe('timeline_tool apply diff, --dry-run and --json', () => {
  const addClip = '[{"op":"add_clip","src":"assets/a.mp4","duration":4}]'

  const diffOf = (receipt: string): string => {
    const marker = 'Source diff (index.tlml.html):\n'
    const start = receipt.indexOf(marker)
    expect(start).toBeGreaterThanOrEqual(0)
    const rest = receipt.slice(start + marker.length)
    const end = rest.indexOf('\nTimeline times are seconds')
    return end === -1 ? rest : rest.slice(0, end)
  }

  const stateOf = async () =>
    JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' }))) as {
      revision: number
      tracks: Array<{ id: string; clips: Array<{ id: string }> }>
    }

  test('apply answers the diff it wrote, with the revision bump masked out', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const applied = await handleTimelineTool(ctx(project), { command: ['apply', '--ops', addClip] })
    expect(applied.isError).toBeFalsy()
    const receipt = textOf(applied)
    expect(receipt).toContain('now revision 1')
    const diff = diffOf(receipt)
    expect(diff).toContain('@@ ')
    expect(diff).toContain('+    <clip id="clip-')
    expect(diff).toContain('a.mp4')
    expect(diff).toContain('<track kind="video" id="video-1">')
    // The revision attribute is the write itself, not a change to show.
    expect(diff).not.toContain('revision=')
  })

  test('a change to an existing clip shows as - / + lines', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), { command: ['apply', '--ops', addClip] })
    const clipId = (await stateOf()).tracks[0]!.clips[0]!.id
    const applied = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', JSON.stringify([{ op: 'set_transform', id: clipId, scale: 1.5 }])],
    })
    expect(applied.isError).toBeFalsy()
    const diff = diffOf(textOf(applied))
    expect(diff).toMatch(/^-.*<clip id="/m)
    expect(diff).toMatch(/^\+.*<clip id="/m)
    expect(diff).toContain('scale="1.5"')
  })

  test('--dry-run answers the diff without writing; the real batch then writes the same change', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), { command: ['apply', '--ops', addClip] })
    const clipId = (await stateOf()).tracks[0]!.clips[0]!.id
    const ops = JSON.stringify([{ op: 'set_transform', id: clipId, scale: 1.5 }])

    const dry = await handleTimelineTool(ctx(project), { command: ['apply', '--ops', ops, '--dry-run'] })
    expect(dry.isError).toBeFalsy()
    const dryReceipt = textOf(dry)
    expect(dryReceipt).toContain('Dry run')
    expect(dryReceipt).toContain('Nothing was written')
    const dryDiff = diffOf(dryReceipt)
    expect(dryDiff).toContain('scale="1.5"')
    expect((await stateOf()).revision).toBe(1)

    const real = await handleTimelineTool(ctx(project), { command: ['apply', '--ops', ops] })
    expect(real.isError).toBeFalsy()
    expect(diffOf(textOf(real))).toBe(dryDiff)
    expect((await stateOf()).revision).toBe(2)
  })

  test('--json returns the structured receipt (and the dry-run shape)', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const dry = JSON.parse(
      textOf(await handleTimelineTool(ctx(project), { command: ['apply', '--ops', addClip, '--dry-run', '--json'] })),
    )
    expect(dry).toMatchObject({ ok: true, dryRun: true, changed: true, revision: 0, wouldBeRevision: 1, applied: 1 })
    expect(dry.diff).toContain('@@ ')
    expect(dry.diff).toContain('+    <clip id=')
    expect(dry.createdIds.clips).toHaveLength(1)
    expect((await stateOf()).revision).toBe(0)

    const real = JSON.parse(
      textOf(await handleTimelineTool(ctx(project), { command: ['apply', '--ops', addClip, '--json'] })),
    )
    expect(real).toMatchObject({ ok: true, dryRun: false, changed: true, revision: 1, applied: 1 })
    expect(real.diff).toContain('+    <clip id=')
    expect(real.createdIds.clips).toHaveLength(1)
    expect(real.createdIds.clips[0]).toMatch(/^clip-/)
    expect(Array.isArray(real.notes)).toBe(true)
    expect((await stateOf()).revision).toBe(1)
  })

  test('a batch that changes nothing writes nothing and bumps no revision', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const result = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', JSON.stringify([{ op: 'rename', name: '预告' }])],
    })
    expect(result.isError).toBeFalsy()
    expect(textOf(result)).toContain('No change')
    expect(textOf(result)).toContain('still revision 0')
    expect((await stateOf()).revision).toBe(0)

    const json = JSON.parse(
      textOf(
        await handleTimelineTool(ctx(project), {
          command: ['apply', '--ops', JSON.stringify([{ op: 'rename', name: '预告' }]), '--json'],
        }),
      ),
    )
    expect(json).toMatchObject({ ok: true, changed: false, revision: 0, diff: '' })
  })

  test('a failing op says which one it was', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const failed = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'rename', name: '另一个名字' },
          { op: 'move_clip', id: 'missing', start: 1 },
        ]),
      ],
    })
    expect(failed.isError).toBe(true)
    expect(textOf(failed)).toContain('op index 1 (move_clip)')
  })
})

describe('timeline_tool ergonomics fixes', () => {
  afterEach(() => setTimelineSnapshot(null))

  const stateOf = async (): Promise<EditDocument> =>
    JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'state --json' })))

  test('an argv array serialised as JSON text is still parsed as argv', async () => {
    const result = await handleTimelineTool(ctx(project), { command: '["help","all"]' })
    expect(result.isError).toBeFalsy()
    expect(textOf(result)).toContain('"op": "add_overlay"')
  })

  test('apply --ops accepts an absolute path in @, including a quoted one', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    const opsFile = join(project, 'ops-1.json')
    writeFileSync(opsFile, JSON.stringify([{ op: 'rename', name: '改过' }]))
    const result = await handleTimelineTool(ctx(project), { command: `apply --ops @"${opsFile}"` })
    expect(result.isError).toBeFalsy()
    expect((await stateOf()).name).toBe('改过')
  })

  test('add_clip resolves a relative source against the timeline bundle first', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    mkdirSync(bundleAssetsOf(), { recursive: true })
    writeFileSync(join(bundleAssetsOf(), 'music.wav'), Buffer.from([1]))
    const applied = await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'add_track', kind: 'audio' },
          { op: 'add_clip', src: 'assets/music.wav', duration: 2, trackId: 'audio-1' },
        ]),
      ],
    })
    expect(applied.isError).toBeFalsy()
    const audio = (await stateOf()).tracks.find((track) => track.id === 'audio-1')
    expect(audio?.clips[0]?.src).toBe(join(bundleAssetsOf(), 'music.wav'))
  })

  test('add_track honours an explicit index, and an empty last video track can be removed', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_track","kind":"graphics"}]'],
    })
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_track","kind":"graphics","index":1}]'],
    })
    expect((await stateOf()).tracks.map((track) => track.id)).toEqual([
      'video-1',
      'graphics-2',
      'graphics-1',
    ])

    const removed = await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"remove_track","trackId":"video-1"}]'],
    })
    expect(removed.isError).toBeFalsy()
    expect((await stateOf()).tracks.some((track) => track.id === 'video-1')).toBe(false)

    // A clip still has a lane to land on after the empty picture track was dropped.
    await handleTimelineTool(ctx(project), {
      command: ['apply', '--ops', '[{"op":"add_clip","src":"assets/a.mp4","duration":1}]'],
    })
    expect((await stateOf()).tracks.some((track) => track.kind === 'video')).toBe(true)
  })

  test('component list works without a timeline and includes built-ins', async () => {
    const result = await handleTimelineTool(ctx(project), { command: 'component list' })
    expect(result.isError).toBeFalsy()
    expect(textOf(result)).toContain('builtin/kinetic-title')
    expect(textOf(result)).toContain('builtin/particle-text')
    expect(textOf(result)).toContain('Built-in motion components')

    const json = JSON.parse(
      textOf(await handleTimelineTool(ctx(project), { command: 'component list --json' })),
    )
    const textSpec = json.components.find((entry: { id: string }) => entry.id === 'builtin/particle-text')
    expect(textSpec.three).toBe(true)
    expect(textSpec.params.find((entry: { key: string }) => entry.key === 'fontFamily')).toMatchObject({
      default: 'noto-sans-sc',
    })
    expect(textSpec.contentParams.find((entry: { key: string }) => entry.key === 'text')).toMatchObject({
      default: 'CRAFT',
    })
  })

  test('vocabulary and help all document motion overlay fields and examples', async () => {
    const json = JSON.parse(
      textOf(await handleTimelineTool(ctx(project), { command: 'vocabulary --json' })),
    )
    const override = json.commandCatalog.find((entry: { op: string }) => entry.op === 'add_overlay')
    expect(override.fields.overlay.description).toContain('componentId')
    expect(override.fields.overlay.description).toContain('params')
    expect(override.example.overlay.kind).toBe('motion')
    expect(json.builtinMotion).toContain('builtin/kinetic-title')

    const full = textOf(await handleTimelineTool(ctx(project), { command: 'help all' }))
    expect(full).toContain('"componentId": "builtin/kinetic-title"')

    const short = textOf(await handleTimelineTool(ctx(project), { command: 'help' }))
    expect(short).toContain('componentId')
    expect(short).toContain('entrance rhythm')
    expect(short).toContain('kinetic-title 1.2s')
  })

  test('motion overlays keep their animation and report it in state', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'add_track', kind: 'graphics' },
          {
            op: 'add_overlay',
            overlay: {
              kind: 'motion',
              componentId: 'builtin/kinetic-title',
              params: { duration: 1.2 },
              start: 0,
              duration: 2.4,
              trackId: 'graphics-1',
              animation: { preset: 'fade', inDuration: 0.3, outDuration: 0.4 },
            },
          },
        ]),
      ],
    })
    const motion = itemsOf(await stateOf()).find((item) => item.kind === 'motion')
    expect(motion?.animation).toMatchObject({ preset: 'fade', inDuration: 0.3, outDuration: 0.4 })
  })

  test('check --render samples the whole timeline and names what it drew in text', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'add_clip', src: 'assets/a.mp4', duration: 12 },
          { op: 'add_track', kind: 'graphics' },
          {
            op: 'add_overlay',
            overlay: {
              kind: 'motion',
              componentId: 'builtin/kinetic-title',
              params: { duration: 1.2 },
              start: 7.2,
              duration: 2.4,
              trackId: 'graphics-1',
            },
          },
        ]),
      ],
    })
    const asked: number[] = []
    setTimelineSnapshot(async (input) => {
      asked.push(input.at ?? 0)
      writeFileSync(input.outPath!, Buffer.alloc(600, 7))
      return { ok: true, path: input.outPath, width: 960, height: 540 }
    })

    const result = await handleTimelineTool(ctx(project), { command: 'check --render' })
    expect(result.isError).toBeFalsy()
    const text = textOf(result)
    expect(text).toContain('render:')
    expect(text).toContain('deterministic')
    expect(asked.some((time) => time >= 7.2 && time <= 9.6)).toBe(true)
    expect(asked.some((time) => time > 10)).toBe(true)
  })

  test('builtin motion components resolve asset params against the timeline bundle', async () => {
    await handleTimelineTool(ctx(project), { command: 'create --name 预告' })
    mkdirSync(bundleAssetsOf(), { recursive: true })
    writeFileSync(join(bundleAssetsOf(), 'photo.png'), Buffer.from([1]))
    await handleTimelineTool(ctx(project), {
      command: [
        'apply',
        '--ops',
        JSON.stringify([
          { op: 'add_track', kind: 'graphics' },
          {
            op: 'add_overlay',
            overlay: {
              kind: 'motion',
              componentId: 'builtin/photo-card-3d',
              params: { image: 'assets/photo.png', duration: 1 },
              start: 0,
              duration: 2,
              trackId: 'graphics-1',
            },
          },
        ]),
      ],
    })

    // snapshot gets a bundle-relative asset base for the built-in component
    let assetBase = ''
    setTimelineSnapshot(async (input) => {
      assetBase = input.motionComponents?.['builtin/photo-card-3d']?.assetBase ?? ''
      return { ok: true, path: input.outPath, width: 960, height: 540 }
    })
    await handleTimelineTool(ctx(project), { command: 'snapshot --at 1' })
    expect(assetBase).toContain('craft-local://media/?path=')
    expect(decodeURIComponent(assetBase)).toContain(join(timelinesOf(), '预告'))

    // check verifies builtin asset params exist in the bundle
    const present = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'check --json' })))
    expect(present.issues.some((issue: { code: string }) => issue.code === 'motion-asset-missing')).toBe(false)

    rmSync(join(bundleAssetsOf(), 'photo.png'))
    const missing = JSON.parse(textOf(await handleTimelineTool(ctx(project), { command: 'check --json' })))
    expect(missing.issues.some((issue: { code: string }) => issue.code === 'motion-asset-missing')).toBe(true)
  })
})
