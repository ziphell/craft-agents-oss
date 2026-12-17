import { describe, expect, test } from 'bun:test'
import { strFromU8, unzipSync } from 'fflate'
import {
  addClip,
  addMarker,
  addOverlay,
  addTrack,
  emptyDocument,
  insertFreezeFrame,
  setClipAudio,
  setClipAutomation,
  setClipCrop,
  setClipEffect,
  setClipFade,
  setClipKeyframes,
  setClipSpeed,
  setClipTransform,
  setMask,
  setTransition,
  type EditDocument,
} from '../document.ts'
import { toJianyingOtio } from '../jianying-otio.ts'
import { buildOtioz } from '../jianying-otio-zip.ts'

const ids = (): (() => string) => {
  let next = 0
  return () => `00000000-0000-4000-8000-${String(++next).padStart(12, '0')}`
}

const base = (): EditDocument => {
  let doc = emptyDocument('预告')
  doc = addClip(doc, { src: 'assets/a.mp4', duration: 4, start: 0 })
  const videoId = doc.tracks[0]!.clips[0]!.id
  doc = setClipAudio(doc, videoId, { volume: 0.8 })
  doc = setClipTransform(doc, videoId, { x: 0.1, y: 0.2, scale: 0.9, rotation: 15, flipX: true })
  doc = setClipCrop(doc, videoId, { x: 0.1, y: 0.2, w: 0.5, h: 0.6 })
  doc = addTrack(doc, 'audio')
  doc = addClip(doc, { src: 'assets/music.mp3', duration: 2, start: 1, trackId: 'audio-1' })
  const audioId = doc.tracks.find((track) => track.id === 'audio-1')!.clips[0]!.id
  doc = setClipAudio(doc, audioId, { volume: 0.5 })
  doc = setClipFade(doc, audioId, { fadeIn: 0.5, fadeOut: 0.25 })
  doc = setClipAutomation(doc, audioId, [
    { time: 0, value: 1 },
    { time: 1, value: 0.5 },
    { time: 2, value: 0.5 },
  ])
  doc = addOverlay(doc, {
    kind: 'caption',
    text: '你好',
    start: 0.5,
    duration: 1.5,
    preset: 'subtitle',
    style: { color: '#f00', fontSize: 60, bold: true },
  })
  return doc
}

describe('剪映 OTIO — content.otio', () => {
  test('root, canvas, media manifest and tracks follow the protocol', () => {
    const pkg = toJianyingOtio(base(), { uuid: ids() })
    const content = pkg.content as Record<string, any>

    expect(content.OTIO_SCHEMA).toBe('Timeline.1')
    expect(content.name).toBe('预告')
    expect(content.metadata.jianying.canvas).toEqual({ width: 1920, height: 1080, ratio: '16:9' })
    expect(content.tracks.OTIO_SCHEMA).toBe('Stack.1')
    expect(content.tracks.children.map((track: any) => [track.kind, track.children.length])).toEqual([
      ['Video', 1],
      ['Video', 2],
      ['Audio', 2],
    ])

    expect(pkg.media).toEqual([
      { src: 'assets/a.mp4', destName: 'a.mp4', zipPath: 'media/a.mp4' },
      { src: 'assets/music.mp3', destName: 'music.mp3', zipPath: 'media/music.mp3' },
    ])
  })

  test('a video clip carries its source window, transform, crop, volume and crop bounds', () => {
    const pkg = toJianyingOtio(base(), { uuid: ids() })
    const clip = (pkg.content as Record<string, any>).tracks.children[0].children[0]

    expect(clip.OTIO_SCHEMA).toBe('Clip.1')
    expect(clip.media_reference.OTIO_SCHEMA).toBe('ExternalReference.1')
    expect(clip.media_reference.target_url).toBe('media/a.mp4')
    expect(clip.media_reference.metadata.jianying.material_id).toBeTruthy()
    expect(clip.source_range).toEqual({
      OTIO_SCHEMA: 'TimeRange.1',
      start_time: { OTIO_SCHEMA: 'RationalTime.1', value: 0, rate: 1 },
      duration: { OTIO_SCHEMA: 'RationalTime.1', value: 4, rate: 1 },
    })

    const jianying = clip.metadata.jianying
    expect(jianying.clip).toEqual({
      transform: { x: 0.2, y: -0.4 },
      scale: { x: 0.9, y: 0.9 },
      rotation: 15,
      flip: { horizontal: true, vertical: false },
    })
    expect(jianying.crop).toEqual({ left: 0.1, top: 0.2, right: 0.6, bottom: 0.8 })
    expect(jianying.volume).toBeCloseTo(0.8)
    expect(jianying.speed).toBeUndefined()
  })

  test('an audio track starts with a Gap and carries fade and volume keyframes', () => {
    const pkg = toJianyingOtio(base(), { uuid: ids() })
    const audio = (pkg.content as Record<string, any>).tracks.children[2]

    expect(audio.kind).toBe('Audio')
    expect(audio.children[0].OTIO_SCHEMA).toBe('Gap.1')
    expect(audio.children[0].source_range.duration.value).toBe(1)

    const clip = audio.children[1]
    expect(clip.source_range.start_time.value).toBe(0)
    expect(clip.source_range.duration.value).toBe(2)
    const jianying = clip.metadata.jianying
    expect(jianying.volume).toBeCloseTo(0.5)
    expect(jianying.fade_in_us).toBe(500_000)
    expect(jianying.fade_out_us).toBe(250_000)
    expect(jianying.keyframes.volume).toEqual([
      { time_us: 0, value: 0.5 },
      { time_us: 1_000_000, value: 0.25 },
      { time_us: 1_999_999, value: 0.25 },
    ])
  })

  test('text becomes a MissingReference with editable text, style and position', () => {
    const pkg = toJianyingOtio(base(), { uuid: ids() })
    const track = (pkg.content as Record<string, any>).tracks.children[1]
    const clip = track.children[1]

    expect(track.kind).toBe('Video')
    expect(clip.source_range.duration.value).toBe(1.5)
    const reference = clip.media_reference
    expect(reference.OTIO_SCHEMA).toBe('MissingReference.1')
    expect(reference.metadata.jianying.text).toBe('你好')
    expect(reference.metadata.jianying.font_size).toBeCloseTo(20)
    expect(reference.metadata.jianying.text_color).toBe('#FF0000')
    expect(reference.metadata.jianying.alignment).toBe('center')
    expect(reference.metadata.jianying.bold_width).toBeCloseTo(0.008)
    expect(typeof reference.metadata.jianying.material_id).toBe('string')

    const clipBlock = clip.metadata.jianying.clip
    expect(typeof clipBlock.transform.x).toBe('number')
    expect(typeof clipBlock.transform.y).toBe('number')
    expect(clipBlock.scale).toEqual({ x: 1, y: 1 })
  })

  test('overlapping text overlays split into separate Video lanes', () => {
    let doc = emptyDocument('预告')
    doc = addOverlay(doc, { kind: 'text', text: '第一句', start: 0, duration: 2 })
    doc = addOverlay(doc, { kind: 'text', text: '第二句', start: 1, duration: 2 })
    const tracks = (toJianyingOtio(doc, { uuid: ids() }).content as Record<string, any>).tracks.children
    expect(tracks).toHaveLength(2)
    expect(tracks.every((track: any) => track.kind === 'Video')).toBe(true)
  })

  test('speed keeps the source window and scales playback', () => {
    let doc = emptyDocument('预告')
    doc = addClip(doc, { src: 'assets/a.mp4', duration: 4, start: 0 })
    const clipId = doc.tracks[0]!.clips[0]!.id
    doc = setClipSpeed(doc, clipId, 2, { ripple: false })
    const clip = (toJianyingOtio(doc, { uuid: ids() }).content as Record<string, any>).tracks.children[0].children[0]
    expect(clip.metadata.jianying.speed).toBe(2)
    // 2s on the timeline at 2× uses a 4s source window.
    expect(clip.source_range.duration.value).toBe(4)
  })

  test('a held frame uses the protocol minimum speed as an approximation', () => {
    let doc = emptyDocument('预告')
    doc = addClip(doc, { src: 'assets/a.mp4', duration: 4, start: 0 })
    doc = insertFreezeFrame(doc, doc.tracks[0]!.clips[0]!.id, 2, 1.5)!
    const pkg = toJianyingOtio(doc, { uuid: ids() })
    const clips = (pkg.content as Record<string, any>).tracks.children[0].children
    const freeze = clips.find((clip: any) => clip.metadata?.jianying?.speed === 0.1)
    expect(freeze).toBeTruthy()
    expect(freeze.source_range.duration.value).toBeCloseTo(0.15)
    expect(pkg.warnings.join('\n')).toContain('定格')
  })

  test('images are display-time clips with visual edits and no speed/volume', () => {
    let doc = emptyDocument('预告')
    doc = addClip(doc, { src: 'assets/poster.png', duration: 2, start: 0 })
    const clipId = doc.tracks[0]!.clips[0]!.id
    doc = setClipCrop(doc, clipId, { x: 0, y: 0, w: 0.5, h: 1 })
    const clip = (toJianyingOtio(doc, { uuid: ids() }).content as Record<string, any>).tracks.children[0].children[0]
    expect(clip.source_range.start_time.value).toBe(0)
    expect(clip.source_range.duration.value).toBe(2)
    expect(clip.metadata.jianying.crop).toEqual({ left: 0, top: 0, right: 0.5, bottom: 1 })
    expect(clip.metadata.jianying.speed).toBeUndefined()
    expect(clip.metadata.jianying.volume).toBeUndefined()
  })

  test('transform keyframes map to linear X/Y/scale/rotation points and report lost curves', () => {
    let doc = emptyDocument('预告')
    doc = addClip(doc, { src: 'assets/a.mp4', duration: 4, start: 0 })
    const clipId = doc.tracks[0]!.clips[0]!.id
    doc = setClipKeyframes(doc, clipId, [
      { time: 0, transform: { x: 0, y: 0, scale: 1, rotation: 0, radius: 0 } },
      {
        time: 3.5,
        transform: { x: 0.5, y: 0.1, scale: 1.2, rotation: 15, radius: 0 },
        opacity: 0.5,
        easing: 'ease-in-out',
      },
    ])
    const pkg = toJianyingOtio(doc, { uuid: ids() })
    const clip = (pkg.content as Record<string, any>).tracks.children[0].children[0]
    const keyframes = clip.metadata.jianying.keyframes
    expect(keyframes.transform.x).toEqual([
      { time_us: 0, value: 0 },
      { time_us: 3_500_000, value: 1 },
    ])
    expect(keyframes.transform.y).toEqual([
      { time_us: 0, value: 0 },
      { time_us: 3_500_000, value: -0.2 },
    ])
    expect(keyframes.scale.x.at(-1).value).toBeCloseTo(1.2)
    expect(keyframes.rotation.at(-1).value).toBeCloseTo(15)
    expect(pkg.warnings.join('\n')).toContain('关键帧缓动')
    expect(pkg.warnings.join('\n')).toContain('透明度动画')
  })

  test('things that need 剪映 resource IDs or have no protocol field are reported', () => {
    let doc = emptyDocument('预告')
    doc = addClip(doc, { src: 'assets/a.mp4', duration: 4, start: 0 })
    doc = addClip(doc, { src: 'assets/b.mp4', duration: 2, start: 4 })
    const first = doc.tracks[0]!.clips[0]!.id
    const second = doc.tracks[0]!.clips[1]!.id
    doc = setTransition(doc, second, { kind: 'crossfade', duration: 0.4 })
    doc = setClipEffect(doc, first, { preset: 'cinema' })
    doc = setMask(doc, { clipId: first, shape: 'ellipse', x: 0.2, y: 0.2, width: 0.5, height: 0.5 })
    doc = addMarker(doc, { time: 1, name: '标记' })
    doc = addOverlay(doc, { kind: 'media', src: 'assets/face.mp4', start: 0, duration: 1 })
    doc = addOverlay(doc, {
      kind: 'text',
      text: '动画',
      start: 0,
      duration: 1,
      animation: { preset: 'fade' },
    })
    const warnings = toJianyingOtio(doc, { uuid: ids() }).warnings.join('\n')
    expect(warnings).toContain('转场')
    expect(warnings).toContain('调色与滤镜')
    expect(warnings).toContain('蒙版')
    expect(warnings).toContain('时间线标记')
    expect(warnings).toContain('画中画')
    expect(warnings).toContain('文字动画')
  })

  test('media names are unique and safe inside the package', () => {
    let doc = emptyDocument('预告')
    doc = addClip(doc, { src: 'assets/a.mp4', duration: 1, start: 0 })
    doc = addClip(doc, { src: 'other/a.mp4', duration: 1, start: 2 })
    const pkg = toJianyingOtio(doc, { uuid: ids() })
    expect(pkg.media.map((file) => file.destName)).toEqual(['a.mp4', 'a_2.mp4'])
    const targets = (pkg.content as Record<string, any>).tracks.children[0].children
      .filter((child: any) => child.OTIO_SCHEMA === 'Clip.1')
      .map((child: any) => child.media_reference.target_url)
    expect(targets).toEqual(['media/a.mp4', 'media/a_2.mp4'])
  })

  test('a cover is declared as an extra image reference and named by material id', () => {
    const pkg = toJianyingOtio(base(), { uuid: ids(), cover: 'cover.jpg' })
    const jianying = (pkg.content as Record<string, any>).metadata.jianying
    expect(typeof jianying.cover).toBe('string')
    expect(jianying.media_references).toHaveLength(1)
    const ref = jianying.media_references[0]
    expect(ref.OTIO_SCHEMA).toBe('ExternalReference.1')
    expect(ref.target_url).toMatch(/^media\/cover\.jpg$/)
    expect(ref.metadata.jianying.material_id).toBe(jianying.cover)
    expect(pkg.media).toContainEqual({ src: 'cover.jpg', destName: 'cover.jpg', zipPath: 'media/cover.jpg' })
  })
})

describe('OTIOZ package', () => {
  test('is a root ZIP with content.otio and media stored beside it', () => {
    const pkg = toJianyingOtio(base(), { uuid: ids() })
    const bytes = buildOtioz(pkg.content, [
      { zipPath: 'media/a.mp4', data: new Uint8Array([1, 2, 3]) },
      { zipPath: 'media/music.mp3', data: new Uint8Array([4, 5]) },
    ])
    const entries = unzipSync(bytes)
    expect(Object.keys(entries).sort()).toEqual(['content.otio', 'media/a.mp4', 'media/music.mp3'])
    const parsed = JSON.parse(strFromU8(entries['content.otio']!))
    expect(parsed.OTIO_SCHEMA).toBe('Timeline.1')
    expect(Array.from(entries['media/a.mp4']!)).toEqual([1, 2, 3])
  })
})
