import { describe, expect, test } from 'bun:test'
import {
  addClip,
  addClipMarker,
  addClipTake,
  addOverlay,
  clipMarkersOf,
  clipVisualAt,
  emptyDocument,
  normalizeDocument,
  removeClipMarker,
  removeClipTake,
  setClipBlendMode,
  setClipGeneration,
  setClipKeyframes,
  setClipTake,
  setClipTransform,
  splitClip,
  takeSourcesOf,
  updateClipMarker,
} from '../document.ts'
import {
  applyClipAnimation,
  clipAnimationKeyframes,
  isClipAnimationPreset,
} from '../clip-animation.ts'
import { resolveTextStyle } from '../overlay.ts'
import {
  compileTimelineSource,
  printTimelineSource,
  type SourceIssue,
} from '../source.ts'
import { renderClipsOf } from '../render-clips.ts'
import { toJianyingOtio } from '../jianying-otio.ts'

const codes = (issues: SourceIssue[]) =>
  issues.filter((issue) => issue.severity === 'error').map((issue) => issue.code)

const base = () => {
  let doc = emptyDocument('预告')
  doc = addClip(doc, { src: 'assets/a.mp4', duration: 4, start: 0 })
  return { doc, clipId: doc.tracks[0]!.clips[0]!.id }
}

describe('blend modes', () => {
  test('a clip stores a non-normal mode and normal clears it', () => {
    const { doc, clipId } = base()
    const screened = setClipBlendMode(doc, clipId, 'screen')
    expect(screened.tracks[0]!.clips[0]!.blendMode).toBe('screen')
    expect(renderClipsOf(screened)[0]!.blendMode).toBe('screen')
    expect(setClipBlendMode(screened, clipId, 'normal').tracks[0]!.clips[0]!.blendMode).toBeUndefined()
    expect(setClipBlendMode(screened, clipId, undefined).tracks[0]!.clips[0]!.blendMode).toBeUndefined()
  })

  test('an overlay keeps its blend mode through normalisation', () => {
    const overlay = addOverlay(emptyDocument('预告'), {
      kind: 'text',
      text: '标题',
      start: 0,
      duration: 2,
      blendMode: 'overlay',
    })
    const reloaded = normalizeDocument(JSON.parse(JSON.stringify(overlay)), '预告')
    expect(reloaded.tracks.find((track) => track.kind === 'text')!.items[0]!.blendMode).toBe('overlay')
  })
})

describe('clip takes', () => {
  test('taking, switching and removing keep the previous active source', () => {
    const { doc, clipId } = base()
    let next = addClipTake(doc, clipId, 'assets/b.mp4')
    next = addClipTake(next, clipId, 'assets/c.mp4')
    // Duplicates and the active source are not repeated as takes.
    next = addClipTake(next, clipId, 'assets/a.mp4')
    next = addClipTake(next, clipId, 'assets/b.mp4')
    expect(takeSourcesOf(next.tracks[0]!.clips[0]!)).toEqual(['assets/a.mp4', 'assets/b.mp4', 'assets/c.mp4'])

    next = setClipTake(next, clipId, 'assets/b.mp4')
    expect(next.tracks[0]!.clips[0]!.src).toBe('assets/b.mp4')
    expect(takeSourcesOf(next.tracks[0]!.clips[0]!)).toEqual(['assets/b.mp4', 'assets/a.mp4', 'assets/c.mp4'])

    next = removeClipTake(next, clipId, 'assets/a.mp4')
    expect(next.tracks[0]!.clips[0]!.takes).toEqual(['assets/c.mp4'])

    // Switching back swaps the active one in without losing it.
    next = setClipTake(next, clipId, 'assets/c.mp4')
    expect(next.tracks[0]!.clips[0]!.src).toBe('assets/c.mp4')
    expect(next.tracks[0]!.clips[0]!.takes).toEqual(['assets/b.mp4'])
  })

  test('normalisation drops the active source and duplicates, and a split carries takes', () => {
    const { doc, clipId } = base()
    const taken = addClipTake(doc, clipId, 'assets/b.mp4')
    const split = splitClip(taken, clipId, 2)
    expect(split.tracks[0]!.clips.map((clip) => clip.takes)).toEqual([
      ['assets/b.mp4'],
      ['assets/b.mp4'],
    ])

    const reloaded = normalizeDocument(
      {
        tracks: [
          {
            id: 'video-1',
            kind: 'video',
            clips: [
              {
                id: 'c',
                src: 'assets/a.mp4',
                start: 0,
                in: 0,
                duration: 4,
                takes: ['assets/a.mp4', 'assets/b.mp4', 'assets/b.mp4', '  '],
              },
            ],
          },
        ],
      },
      '预告',
    )
    expect(reloaded.tracks[0]!.clips[0]!.takes).toEqual(['assets/b.mp4'])
  })
})

describe('generation provenance', () => {
  test('records prompt, model, JSON params and references, and clears cleanly', () => {
    const { doc, clipId } = base()
    const recorded = setClipGeneration(doc, clipId, {
      prompt: '  海边日落  ',
      model: 'seedream-4.0',
      params: { seed: 42, steps: 20 },
      references: ['assets/ref.png'],
    })
    expect(recorded.tracks[0]!.clips[0]!.generation).toEqual({
      prompt: '海边日落',
      model: 'seedream-4.0',
      params: { seed: 42, steps: 20 },
      references: ['assets/ref.png'],
    })

    const cleared = setClipGeneration(recorded, clipId, null)
    expect(cleared.tracks[0]!.clips[0]!.generation).toBeUndefined()

    // A reload keeps it, and non-JSON params are dropped rather than kept half-written.
    const reloaded = normalizeDocument(JSON.parse(JSON.stringify(recorded)), '预告')
    expect(reloaded.tracks[0]!.clips[0]!.generation).toEqual(
      recorded.tracks[0]!.clips[0]!.generation,
    )
  })
})

describe('TLML source for blend, takes and generation', () => {
  const source = `<timeline width="1280" height="720" fps="30">
  <track kind="video">
    <clip id="shot" src="assets/a.mp4" at="0s" for="4s" blend="screen">
      <take src="assets/b.mp4"/>
      <take src="assets/c.mp4"/>
      <generation model="seedream-4.0" prompt="海边日落" params='{"seed":42,"steps":20}' references='["assets/ref.png"]'/>
    </clip>
  </track>
  <track kind="text">
    <title id="title" at="0s" for="2s" blend="difference">标题</title>
  </track>
</timeline>`

  test('compiles the new vocabulary', () => {
    const result = compileTimelineSource(source, { name: '预告' })
    expect(codes(result.issues)).toEqual([])
    expect(result.ok).toBe(true)
    const clip = result.doc!.tracks[0]!.clips[0]!
    expect(clip.blendMode).toBe('screen')
    expect(clip.takes).toEqual(['assets/b.mp4', 'assets/c.mp4'])
    expect(clip.generation).toEqual({
      model: 'seedream-4.0',
      prompt: '海边日落',
      params: { seed: 42, steps: 20 },
      references: ['assets/ref.png'],
    })
    expect(result.doc!.tracks.find((track) => track.kind === 'text')!.items[0]!.blendMode).toBe(
      'difference',
    )
  })

  test('prints and recompiles without loss', () => {
    const first = compileTimelineSource(source, { name: '预告' })
    const printed = printTimelineSource(first.doc!)
    expect(printed).toContain('blend="screen"')
    expect(printed).toContain('<take src="assets/b.mp4"/>')
    expect(printed).toContain('<generation')
    const second = compileTimelineSource(printed, { name: '预告' })
    expect(codes(second.issues)).toEqual([])
    expect(second.doc).toEqual(first.doc)
    expect(printTimelineSource(second.doc!)).toBe(printed)
  })

  test('rejects unknown blend modes, missing take src and malformed generation JSON', () => {
    const bad = `<timeline>
      <track kind="video">
        <clip src="a.mp4" at="0s" for="2s" blend="melt">
          <take/>
          <generation params='{bad}' references='{"not":"array"}'/>
        </clip>
      </track>
    </timeline>`
    const result = compileTimelineSource(bad, { name: 'bad' })
    expect(result.ok).toBe(false)
    const found = codes(result.issues)
    expect(found).toContain('unknown-blend-mode')
    expect(found).toContain('take-src-required')
    expect(found).toContain('bad-generation-params')
    expect(found).toContain('bad-generation-references')
  })
})

describe('剪映 OTIO for takes, blend and generation', () => {
  test('takes become Clip.2 with every take bundled and referenced', () => {
    const { doc, clipId } = base()
    let next = addClipTake(doc, clipId, 'assets/b.mp4')
    next = setClipBlendMode(next, clipId, 'multiply')
    next = setClipGeneration(next, clipId, { prompt: '一只猫', model: 'seedream-4.0' })
    const pkg = toJianyingOtio(next, { uuid: () => '00000000-0000-4000-8000-000000000001' })
    expect(pkg.media.map((file) => file.zipPath)).toEqual(['media/a.mp4', 'media/b.mp4'])
    const clip = (pkg.content as Record<string, any>).tracks.children[0].children[0]
    expect(clip.OTIO_SCHEMA).toBe('Clip.2')
    expect(clip.active_media_reference_key).toBe('DEFAULT_MEDIA')
    expect(Object.keys(clip.media_references)).toEqual(['DEFAULT_MEDIA', 'take-1'])
    expect(clip.media_references.DEFAULT_MEDIA.target_url).toBe('media/a.mp4')
    expect(clip.media_references['take-1'].target_url).toBe('media/b.mp4')
    expect(pkg.warnings.join('\n')).toContain('混合模式')
    expect(pkg.warnings.join('\n')).toContain('生成信息')
  })
})

describe('clip markers', () => {
  test('adds, edits and removes notes pinned to source time, in time order', () => {
    const { doc, clipId } = base()
    let next = addClipMarker(doc, clipId, {
      time: 3,
      duration: 1.5,
      name: '  口播  ',
      comment: ' 这里再收紧 ',
      color: 'green',
    })
    next = addClipMarker(next, clipId, { time: 1, name: '回头', color: 'red' })
    const clip = next.tracks[0]!.clips[0]!
    expect(clipMarkersOf(clip).map((marker) => [marker.time, marker.name])).toEqual([
      [1, '回头'],
      [3, '口播'],
    ])
    expect(clipMarkersOf(clip)[1]).toMatchObject({
      duration: 1.5,
      comment: '这里再收紧',
      color: 'green',
    })

    const markerId = clipMarkersOf(clip)[1]!.id
    next = updateClipMarker(next, clipId, markerId, {
      time: 2.5,
      duration: null,
      name: null,
      comment: null,
      color: null,
    })
    const updated = next.tracks[0]!.clips[0]!
    expect(clipMarkersOf(updated)).toEqual([
      expect.objectContaining({ time: 1, name: '回头', color: 'red' }),
      expect.objectContaining({ id: markerId, time: 2.5 }),
    ])
    expect(clipMarkersOf(updated)[1]!.duration).toBeUndefined()
    expect(clipMarkersOf(updated)[1]!.color).toBeUndefined()

    next = removeClipMarker(next, clipId, markerId)
    expect(clipMarkersOf(next.tracks[0]!.clips[0]!)).toHaveLength(1)
    next = removeClipMarker(next, clipId, clipMarkersOf(next.tracks[0]!.clips[0]!)[0]!.id)
    expect(next.tracks[0]!.clips[0]!.markers).toBeUndefined()
  })

  test('normalisation drops bad times and colours, and splits markers by source moment', () => {
    const { doc, clipId } = base()
    const marked = addClipMarker(addClipMarker(doc, clipId, { time: 1, name: '前' }), clipId, {
      time: 3,
      name: '后',
    })
    const split = splitClip(marked, clipId, 2)
    expect(split.tracks[0]!.clips.map((clip) => clipMarkersOf(clip).map((m) => m.name))).toEqual([
      ['前'],
      ['后'],
    ])

    const reloaded = normalizeDocument(
      {
        tracks: [
          {
            kind: 'video',
            clips: [
              {
                id: 'c',
                src: 'assets/a.mp4',
                start: 0,
                in: 0,
                duration: 4,
                markers: [
                  { id: 'm1', time: -1 },
                  { id: 'm1', time: 2, duration: -3, color: 'melt' },
                  { id: 'm1', time: 1, name: ' 重名 ', comment: ' ok ', color: 'red' },
                ],
              },
            ],
          },
        ],
      },
      '预告',
    )
    const markers = reloaded.tracks[0]!.clips[0]!.markers!
    expect(markers).toHaveLength(2)
    expect(markers[0]).toMatchObject({ time: 1, name: '重名', comment: 'ok', color: 'red' })
    expect(markers[0]!.id).not.toBe(markers[1]!.id)
    expect(markers[1]!.duration).toBeUndefined()
    expect(markers[1]!.color).toBeUndefined()
  })

  test('OTIO export carries markers as Marker.2 mapped through the source window and speed', () => {
    const doc = normalizeDocument(
      {
        tracks: [
          {
            kind: 'video',
            clips: [
              {
                id: 'c',
                src: 'assets/a.mp4',
                start: 0,
                in: 10,
                duration: 4,
                speed: 2,
                markers: [
                  { id: 'm1', time: 13, duration: 1, name: '回头', comment: '收紧', color: 'red' },
                  { id: 'm2', time: 5, name: '窗口外' },
                ],
              },
            ],
          },
        ],
      },
      '预告',
    )
    const pkg = toJianyingOtio(doc, { uuid: () => '00000000-0000-4000-8000-000000000001' })
    const clip = (pkg.content as Record<string, any>).tracks.children[0].children[0]
    expect(clip.markers).toEqual([
      {
        OTIO_SCHEMA: 'Marker.2',
        name: '回头',
        comment: '收紧',
        color: 'RED',
        marked_range: {
          OTIO_SCHEMA: 'TimeRange.1',
          start_time: { OTIO_SCHEMA: 'RationalTime.1', value: 1.5, rate: 1 },
          duration: { OTIO_SCHEMA: 'RationalTime.1', value: 0.5, rate: 1 },
        },
      },
    ])
    expect(pkg.warnings.join('\n')).toContain('范围外')
  })
})

describe('TLML source for clip markers and typesetting', () => {
  const source = `<timeline width="1280" height="720" fps="30">
  <track kind="video">
    <clip id="shot" src="assets/a.mp4" at="0s" for="4s">
      <clip-marker at="1.5s" name="回头" comment="再收紧" color="red"/>
      <clip-marker id="range" at="2s" for="0.5s" color="blue"/>
    </clip>
  </track>
  <track kind="text">
    <title id="title" at="0s" for="2s" typesetting="vertical" letter-spacing="4" underline-width="2" underline-offset="6">竖排</title>
  </track>
</timeline>`

  test('compiles clip-marker children and typesetting', () => {
    const result = compileTimelineSource(source, { name: '预告' })
    expect(codes(result.issues)).toEqual([])
    expect(result.ok).toBe(true)
    const clip = result.doc!.tracks[0]!.clips[0]!
    expect(clip.markers).toEqual([
      { id: expect.any(String), time: 1.5, name: '回头', comment: '再收紧', color: 'red' },
      { id: 'range', time: 2, duration: 0.5, color: 'blue' },
    ])
    const title = result.doc!.tracks.find((track) => track.kind === 'text')!.items[0]!
    expect(title.style).toMatchObject({
      typesetting: 'vertical',
      letterSpacing: 4,
      underline: { width: 2, offset: 6 },
    })
    expect(resolveTextStyle(title).typesetting).toBe('vertical')
  })

  test('prints and recompiles without loss', () => {
    const first = compileTimelineSource(source, { name: '预告' })
    const printed = printTimelineSource(first.doc!)
    expect(printed).toContain('<clip-marker id="range" at="2s" for="0.5s" color="blue"/>')
    expect(printed).toContain('typesetting="vertical"')
    const second = compileTimelineSource(printed, { name: '预告' })
    expect(codes(second.issues)).toEqual([])
    expect(second.doc).toEqual(first.doc)
    expect(printTimelineSource(second.doc!)).toBe(printed)
  })

  test('rejects misplaced markers, bad colours and bad typesetting', () => {
    const bad = `<timeline>
      <track kind="video">
        <clip id="c" src="a.mp4" at="0s" for="2s">
          <clip-marker name="没时间"/>
          <clip-marker at="1s" color="melt"/>
        </clip>
      </track>
      <track kind="text">
        <title at="0s" for="1s" typesetting="diagonal">字</title>
      </track>
      <clip-marker at="1s"/>
    </timeline>`
    const result = compileTimelineSource(bad, { name: 'bad' })
    expect(result.ok).toBe(false)
    const found = codes(result.issues)
    expect(found).toContain('clip-marker-at-required')
    expect(found).toContain('bad-clip-marker-color')
    expect(found).toContain('bad-typesetting')
    expect(found).toContain('clip-marker-outside-clip')
  })
})

describe('clip animation presets', () => {
  test('fade-in and fade-out write editable keyframes around the static look', () => {
    const { doc, clipId } = base()
    let next = setClipTransform(doc, clipId, { x: 0.1, scale: 1.1, opacity: 0.8 })
    next = applyClipAnimation(next, clipId, 'fade-in', { inDuration: 0.5 })
    const clip = next.tracks[0]!.clips[0]!
    expect(clip.keyframes).toEqual([
      {
        time: 0,
        transform: { x: 0.1, y: 0, scale: 1.1, rotation: 0, radius: 0 },
        opacity: 0,
      },
      {
        time: 0.5,
        transform: { x: 0.1, y: 0, scale: 1.1, rotation: 0, radius: 0 },
        opacity: 0.8,
        easing: 'ease-out',
      },
    ])
    // Until the fade-in completes the picture is still partial; afterwards it holds the look.
    expect(clipVisualAt(clip, 0).opacity).toBeCloseTo(0)
    expect(clipVisualAt(clip, 0.5).opacity).toBeCloseTo(0.8)

    const fadedOut = applyClipAnimation(next, clipId, 'fade-out', {
      outDuration: 1,
      replaceExisting: true,
    })
    const outClip = fadedOut.tracks[0]!.clips[0]!
    expect(outClip.keyframes?.map((frame) => [frame.time, frame.opacity])).toEqual([
      [0, 0.8],
      [3, 0.8],
      [4, 0],
    ])
    expect(outClip.keyframes?.at(-1)!.easing).toBe('ease-in')
  })

  test('fade combines both ends and never overlaps on very short clips', () => {
    let doc = emptyDocument('预告')
    doc = addClip(doc, { src: 'assets/a.mp4', duration: 0.4, start: 0 })
    const clipId = doc.tracks[0]!.clips[0]!.id
    const next = applyClipAnimation(doc, clipId, 'fade')
    const frames = next.tracks[0]!.clips[0]!.keyframes!
    expect(frames[0]!.time).toBe(0)
    expect(frames[0]!.opacity).toBe(0)
    expect(frames.at(-1)!.time).toBeCloseTo(0.4)
    expect(frames.at(-1)!.opacity).toBe(0)
    for (let index = 1; index < frames.length; index += 1) {
      expect(frames[index]!.time).toBeGreaterThanOrEqual(frames[index - 1]!.time)
    }
  })

  test('slide, scale and slow-zoom presets build on the static transform', () => {
    const { doc, clipId } = base()
    const slid = applyClipAnimation(doc, clipId, 'slide-up', { inDuration: 0.4, distance: 0.2 })
    const slideFrames = slid.tracks[0]!.clips[0]!.keyframes!
    expect(slideFrames[0]!.transform.y).toBeCloseTo(0.2)
    expect(slideFrames.at(-1)!.transform.y).toBeCloseTo(0)
    expect(slideFrames.at(-1)!.easing).toBe('ease-out')

    const scaled = applyClipAnimation(doc, clipId, 'scale-in', { inDuration: 0.5 })
    const scaleFrames = scaled.tracks[0]!.clips[0]!.keyframes!
    expect(scaleFrames[0]!.transform.scale).toBeCloseTo(0.85)
    expect(scaleFrames[0]!.opacity).toBe(0)
    expect(scaleFrames.at(-1)!.transform.scale).toBe(1)
    expect(scaleFrames.at(-1)!.opacity).toBe(1)

    const zoomed = applyClipAnimation(doc, clipId, 'slow-zoom')
    const zoomFrames = zoomed.tracks[0]!.clips[0]!.keyframes!
    expect(zoomFrames).toHaveLength(2)
    expect(zoomFrames[0]!.transform.scale).toBe(1)
    expect(zoomFrames[1]!.transform.scale).toBeCloseTo(1.08)
    expect(zoomFrames[1]!.time).toBeCloseTo(4)
  })

  test('none removes the animation, unknown presets are refused, and manual keyframes survive', () => {
    const { doc, clipId } = base()
    expect(isClipAnimationPreset('fade-in')).toBe(true)
    expect(isClipAnimationPreset('explode')).toBe(false)
    expect(clipAnimationKeyframes({ duration: 0 }, 'fade-in')).toEqual([])

    const animated = applyClipAnimation(doc, clipId, 'fade-in')
    expect(animated.tracks[0]!.clips[0]!.keyframes).toHaveLength(2)
    expect(applyClipAnimation(animated, clipId, 'explode' as never)).toBe(animated)
    const cleared = applyClipAnimation(animated, clipId, null)
    expect(cleared.tracks[0]!.clips[0]!.keyframes).toBeUndefined()

    const manual = setClipKeyframes(doc, clipId, [
      { time: 1, transform: { x: 0, y: 0, scale: 1.2, rotation: 0, radius: 0 } },
    ])
    const afterManual = applyClipAnimation(manual, clipId, 'fade-out')
    expect(afterManual.tracks[0]!.clips[0]!.keyframes!.length).toBeGreaterThanOrEqual(2)
  })

  test('layers a preset onto manual keyframes without dropping them', () => {
    const { doc, clipId } = base()
    const manual = setClipKeyframes(doc, clipId, [
      { time: 2, transform: { x: 0.3, y: 0, scale: 1.2, rotation: 0, radius: 0 } },
    ])
    const faded = applyClipAnimation(manual, clipId, 'fade-in', { inDuration: 0.5 })
    const fadedClip = faded.tracks[0]!.clips[0]!
    const kept = fadedClip.keyframes!.find((entry) => Math.abs(entry.time - 2) < 1e-6)
    expect(kept?.transform.x).toBeCloseTo(0.3)
    expect(kept?.transform.scale).toBeCloseTo(1.2)
    expect(clipVisualAt(fadedClip, 0).opacity).toBeCloseTo(0)
    expect(clipVisualAt(fadedClip, 0.5).opacity).toBeCloseTo(1)
    expect(clipVisualAt(fadedClip, 2).opacity).toBeCloseTo(1)

    // A second preset composes with the first: position slides while the fade stays.
    const slid = applyClipAnimation(faded, clipId, 'slide-up', { inDuration: 0.4, distance: 0.2 })
    const slidClip = slid.tracks[0]!.clips[0]!
    expect(clipVisualAt(slidClip, 0).transform.y).toBeCloseTo(0.2)
    expect(clipVisualAt(slidClip, 0).opacity).toBeCloseTo(0)
    expect(clipVisualAt(slidClip, 0.4).transform.y).toBeCloseTo(0)
    expect(clipVisualAt(slidClip, 2).transform.x).toBeCloseTo(0.3)

    const replaced = applyClipAnimation(slid, clipId, 'slow-zoom', { replaceExisting: true })
    expect(replaced.tracks[0]!.clips[0]!.keyframes).toHaveLength(2)
    expect(replaced.tracks[0]!.clips[0]!.keyframes!.map((entry) => entry.time)).toEqual([0, 4])
  })
})

describe('剪映 OTIO for text typesetting and underline', () => {
  test('maps letter spacing, vertical typesetting and underline geometry', () => {
    let doc = emptyDocument('预告')
    doc = addOverlay(doc, {
      kind: 'text',
      text: '竖排',
      start: 0,
      duration: 2,
      style: {
        fontSize: 40,
        letterSpacing: 8,
        typesetting: 'vertical',
        underline: { width: 4, offset: 4 },
      },
    })
    const pkg = toJianyingOtio(doc, { uuid: () => '00000000-0000-4000-8000-000000000001' })
    const track = (pkg.content as Record<string, any>).tracks.children[0]
    const material = track.children[0].media_reference.metadata.jianying
    expect(material.letter_spacing).toBeCloseTo(0.2)
    expect(material.typesetting).toBe(1)
    expect(material.has_underline).toBe(true)
    expect(material.underline_width).toBeCloseTo(0.1)
    expect(material.underline_offset).toBeCloseTo(0.32)
  })
})
