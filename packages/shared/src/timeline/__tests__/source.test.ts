import { describe, expect, test } from 'bun:test'
import { normalizeDocument } from '../document.ts'
import {
  compileTimelineSource,
  parseTimelineSource,
  printTimelineSource,
  type SourceIssue,
} from '../source.ts'

const codes = (issues: SourceIssue[]) => issues.filter((issue) => issue.severity === 'error').map((issue) => issue.code)

const SAMPLE = `<!doctype html>
<meta charset="utf-8">
<title>预告</title>
<script src="timeline-runtime.js"></script>

<timeline width="1080" height="1920" fps="30">
  <track kind="video">
    <clip id="hook" src="assets/a.mp4" at="0s" in="2.5s" for="4s"/>
    <clip id="demo" src="assets/b.mp4" at="4s" for="3s" transition="crossfade 0.4s" x="0.25" y="-10%" scale="1.2" rotate="15deg" border-radius="50%" opacity="0.9">
      <keyframe at="0s" scale="1.05"/>
      <keyframe at="100%" scale="1" easing="ease-out"/>
    </clip>
  </track>
  <track kind="audio">
    <clip id="bgm" src="assets/music.mp3" at="0s" for="12s" volume="0.4" fade-out="1s"/>
  </track>
  <track kind="caption" lang="zh-CN">
    <cue id="c1" at="0.5s" for="2.2s">大家好</cue>
  </track>
  <track kind="text">
    <title id="t1" at="0s" for="2s" x="10%" y="12%" w="80%" h="18%" font-size="64" color="#fff" align="center" bold="true">标题</title>
  </track>
</timeline>
`

describe('timeline-source compile', () => {
  test('compiles the sample into a document with settings, tracks, clips, keyframes and items', () => {
    const result = compileTimelineSource(SAMPLE, { name: '预告' })
    expect(result.ok).toBe(true)
    expect(result.issues.filter((issue) => issue.severity === 'error')).toEqual([])
    const doc = result.doc!
    expect(doc.settings).toEqual({ width: 1080, height: 1920, frameRate: 30 })
    expect(doc.tracks.map((track) => track.kind)).toEqual(['video', 'audio', 'caption', 'text'])

    const video = doc.tracks[0]!
    expect(video.clips).toHaveLength(2)
    const [hook, demo] = video.clips
    expect(hook!.id).toBe('hook')
    expect(hook!.src).toBe('assets/a.mp4')
    expect(hook!.start).toBe(0)
    expect(hook!.in).toBe(2.5)
    expect(hook!.duration).toBe(4)

    expect(demo!.id).toBe('demo')
    expect(demo!.start).toBe(4)
    expect(demo!.duration).toBe(3)
    expect(demo!.transition).toEqual({ kind: 'crossfade', duration: 0.4 })
    expect(demo!.transform).toMatchObject({ x: 0.25, y: -0.1, scale: 1.2, rotation: 15, radius: 0.5 })
    expect(demo!.opacity).toBe(0.9)
    expect(demo!.keyframes).toHaveLength(2)
    expect(demo!.keyframes![0]!.time).toBe(0)
    expect(demo!.keyframes![0]!.transform.scale).toBe(1.05)
    expect(demo!.keyframes![1]!.time).toBe(3)
    expect(demo!.keyframes![1]!.easing).toBe('ease-out')

    const audio = doc.tracks[1]!
    expect(audio.clips[0]!.volume).toBe(0.4)
    expect(audio.clips[0]!.fade).toEqual({ fadeIn: 0, fadeOut: 1 })

    const caption = doc.tracks[2]!
    expect(caption.language).toBe('zh-CN')
    expect(caption.items[0]).toMatchObject({ id: 'c1', kind: 'caption', text: '大家好', start: 0.5, duration: 2.2 })

    const title = doc.tracks[3]!
    expect(title.items[0]).toMatchObject({
      id: 't1',
      kind: 'text',
      text: '标题',
      start: 0,
      duration: 2,
      box: { x: 0.1, y: 0.12, w: 0.8, h: 0.18 },
      style: { fontSize: 64, color: '#fff', align: 'center', bold: true },
    })
  })

  test('frames are converted with the timeline fps', () => {
    const source = `<timeline width="640" height="360" fps="30">
      <track kind="video"><clip src="a.mp4" at="30f" in="15f" for="60f"/></track>
    </timeline>`
    const result = compileTimelineSource(source, { name: '帧' })
    expect(result.ok).toBe(true)
    const clip = result.doc!.tracks[0]!.clips[0]!
    expect(clip.start).toBe(1)
    expect(clip.in).toBe(0.5)
    expect(clip.duration).toBe(2)
  })

  test('resolves sources through resolveSrc when a base is known', () => {
    const source = `<timeline><track kind="video"><clip src="assets/a.mp4" at="0s" for="2s"/></track></timeline>`
    const result = compileTimelineSource(source, { name: 'x', resolveSrc: (src) => `/ws/timelines/x/${src}` })
    expect(result.doc!.tracks[0]!.clips[0]!.src).toBe('/ws/timelines/x/assets/a.mp4')
  })

  test('a clip without `at` is appended after the previous clip on its track', () => {
    const source = `<timeline><track kind="video">
      <clip src="a.mp4" at="0s" for="2s"/>
      <clip src="b.mp4" for="3s"/>
    </track></timeline>`
    const result = compileTimelineSource(source, { name: 'append' })
    expect(result.ok).toBe(true)
    const clips = result.doc!.tracks[0]!.clips
    expect(clips[1]!.start).toBe(2)
  })

  test('compiles track mix, whole-cut fade and audio crossfades, and prints them back', () => {
    const source = `<timeline width="640" height="360" fps="30" fade-in="0.8s" fade-out="1.5s">
      <track kind="audio" id="bgm" volume="0.8" fade-in="0.5s" fade-out="2s">
        <clip id="a" src="assets/a.mp3" at="0s" for="3s"/>
        <clip id="b" src="assets/b.mp3" at="3s" for="3s" audio-transition="crossfade 0.6s"/>
      </track>
    </timeline>`
    const result = compileTimelineSource(source, { name: 'mix' })
    expect(result.ok).toBe(true)
    const doc = result.doc!
    expect(doc.settings.masterFade).toEqual({ fadeIn: 0.8, fadeOut: 1.5 })
    const track = doc.tracks.find((candidate) => candidate.id === 'bgm')!
    expect(track.volume).toBe(0.8)
    expect(track.fade).toEqual({ fadeIn: 0.5, fadeOut: 2 })
    expect(track.clips[1]!.audioTransition).toEqual({ kind: 'crossfade', duration: 0.6 })
    const printed = printTimelineSource(doc)
    expect(printed).toContain('fade-in="0.8s"')
    expect(printed).toContain('fade-out="1.5s"')
    expect(printed).toContain('volume="0.8"')
    expect(printed).toContain('audio-transition="crossfade 0.6s"')
    const again = compileTimelineSource(printed, { name: 'mix' })
    expect(again.ok).toBe(true)
    expect(printTimelineSource(again.doc!)).toBe(printed)
  })
})

describe('timeline-source validation', () => {
  test('reports unknown audio transitions and sound attributes on item tracks', () => {
    const bad = compileTimelineSource(
      `<timeline><track kind="audio"><clip src="a.mp3" at="0s" for="2s" audio-transition="wobble 1s"/></track></timeline>`,
      { name: 'x' },
    )
    expect(codes(bad.issues)).toContain('unknown-audio-transition')
    const badTrack = compileTimelineSource(`<timeline><track kind="caption" volume="0.5"/></timeline>`, { name: 'x' })
    expect(codes(badTrack.issues)).toContain('track-not-sound')
  })

  test('reports unknown attributes and elements with hints instead of ignoring them', () => {
    const source = `<timeline wobble="1">
      <track kind="video">
        <clip src="a.mp4" at="0s" for="2s" sparkle="true"/>
        <bogus/>
      </track>
    </timeline>`
    const result = compileTimelineSource(source, { name: 'x' })
    expect(result.ok).toBe(false)
    const found = codes(result.issues)
    expect(found).toContain('unknown-attribute')
    expect(found).toContain('unknown-element')
    const attr = result.issues.find((issue) => issue.code === 'unknown-attribute' && issue.message.includes('sparkle'))
    expect(attr?.hint).toContain('Allowed')
  })

  test('reports missing src, bad time, unknown transition and bad easing', () => {
    const source = `<timeline>
      <track kind="video">
        <clip at="0s" for="2s"/>
        <clip src="a.mp4" at="2 snaps" for="2s"/>
        <clip src="b.mp4" at="0s" for="2s" transition="melt 0.4s"/>
        <clip src="c.mp4" at="4s" for="2s"><keyframe at="0s" easing="bounce" scale="2"/></clip>
      </track>
    </timeline>`
    const result = compileTimelineSource(source, { name: 'x' })
    expect(result.ok).toBe(false)
    const found = codes(result.issues)
    expect(found).toContain('clip-src-required')
    expect(found).toContain('bad-time')
    expect(found).toContain('unknown-transition')
    expect(found).toContain('unknown-easing')
  })

  test('reports duplicate ids and cue/title on wrong tracks', () => {
    const source = `<timeline>
      <track kind="video">
        <clip id="same" src="a.mp4" at="0s" for="2s"/>
        <clip id="same" src="b.mp4" at="2s" for="2s"/>
        <title at="0s" for="1s">wrong</title>
      </track>
      <track kind="caption"><cue at="0s" for="1s">hi</cue><cue at="0s" for="1s">hi</cue></track>
    </timeline>`
    const result = compileTimelineSource(source, { name: 'x' })
    expect(result.ok).toBe(false)
    const found = codes(result.issues)
    expect(found).toContain('duplicate-id')
    expect(found).toContain('title-on-wrong-track')
  })

  test('reports a missing <timeline> element', () => {
    const parsed = parseTimelineSource('<html><body>nothing here</body></html>')
    expect(parsed.ok).toBe(false)
    expect(codes(parsed.issues)).toContain('missing-timeline')
  })

  test('treats malformed keyframe percentages and out-of-range values as errors', () => {
    const source = `<timeline>
      <track kind="video">
        <clip src="a.mp4" at="0s" for="2s" opacity="2"><keyframe at="halfway" scale="1"/></clip>
      </track>
    </timeline>`
    const result = compileTimelineSource(source, { name: 'x' })
    expect(result.ok).toBe(false)
    const found = codes(result.issues)
    expect(found).toContain('out-of-range')
    expect(found).toContain('bad-time')
  })
})

describe('timeline-source printer', () => {
  test('round-trips the sample: print → compile → same printed source', () => {
    const first = compileTimelineSource(SAMPLE, { name: '预告' })
    expect(first.ok).toBe(true)
    const printed = printTimelineSource(first.doc!)
    expect(printed).toContain('<timeline width="1080" height="1920" fps="30">')
    expect(printed).toContain('<clip id="demo"')
    expect(printed).toContain('transition="crossfade 0.4s"')
    expect(printed).toContain('<cue id="c1" at="0.5s" for="2.2s">大家好</cue>')
    expect(printed).toContain('<title id="t1"')

    const second = compileTimelineSource(printed, { name: '预告' })
    expect(second.ok).toBe(true)
    expect(printTimelineSource(second.doc!)).toBe(printed)
  })
})

describe('timeline-source expresses every EditDocument field', () => {
  const FULL_DOC = {
    schemaVersion: 3,
    revision: 7,
    name: '全量 & <测试> "quoted"',
    settings: { width: 1280, height: 720, frameRate: 30 },
    tracks: [
      {
        id: 'video-main',
        kind: 'video',
        muted: true,
        solo: true,
        locked: true,
        hidden: true,
        style: {
          fontFamily: 'noto-sans-sc',
          fontSize: 32,
          fontWeight: 900,
          letterSpacing: 3,
          color: '#fff',
          align: 'left',
          bold: true,
          italic: false,
          strokeColor: '#000',
          strokeWidth: 2,
          gradient: { angle: 180, colors: ['#fff', '#000'], stops: [0, 1] },
          backgroundColor: '#00000080',
          backgroundGradient: { angle: 90, colors: ['#111', '#222'] },
          backgroundRadius: 12,
          backgroundStroke: { width: 2, color: '#f00' },
          backgroundFit: 'box',
          backgroundPadding: 18,
          shadowColor: '#111',
          shadowBlur: 4,
          shadowOffsetX: 3,
          shadowOffsetY: 4,
          rotate: -4,
          underline: { color: '#ff0', width: 2, offset: 2 },
          lineHeight: 1.4,
        },
        clips: [
          {
            id: 'clip-a',
            src: '/media/a & b.mp4',
            start: 0,
            in: 1.25,
            duration: 3.3333333333333335,
            speed: 1.5,
            markers: [
              { id: 'cm-1', time: 1.5, name: '回头', comment: '再收紧', color: 'red' },
              { id: 'cm-2', time: 3, duration: 1.2, color: 'blue' },
            ],
            volume: 0.42,
            muted: true,
            fade: { fadeIn: 0.25, fadeOut: 0.75 },
            automation: [
              { time: 0, value: 1 },
              { time: 1.1, value: 0.3 },
              { time: 2.5, value: 0.8 },
            ],
            ducking: {
              sourceTrackId: 'video-main',
              threshold: -30,
              reduction: 0.6,
              attack: 0.1,
              release: 0.3,
              holdTime: 0.2,
            },
            transform: { x: 0.125, y: -0.25, scale: 1.3, rotation: 12.5, radius: 0.25, flipX: true },
            crop: { x: 0.1, y: 0.2, w: 0.7, h: 0.6 },
            opacity: 1,
            effect: {
              preset: 'cinema',
              brightness: 0.9,
              contrast: 1.2,
              saturation: 0.85,
              hue: -8,
              blur: 3.5,
              regions: [
                { x: 0.05, y: 0.1, w: 0.3, h: 0.25, mode: 'mosaic', strength: 18 },
                { x: 0.5, y: 0.6, w: 0.2, h: 0.2, mode: 'blur', strength: 8 },
              ],
            },
            audioEffect: { highpass: 120, bass: 3, mid: -2, treble: 4, compress: true, normalize: true, denoise: true },
            transition: { kind: 'wipe-left', duration: 0.4 },
            keyframes: [
              { time: 0, transform: { x: 0, y: 0.1, scale: 1, rotation: 0, radius: 0, flipX: true }, opacity: 1, easing: 'ease-in' },
              { time: 1.6666666666666667, transform: { x: -0.2, y: 0, scale: 1.5, rotation: -10, radius: 0.3 }, opacity: 0 },
            ],
          },
          {
            id: 'clip-freeze',
            src: '/media/b.mp4',
            start: 4,
            in: 2,
            duration: 1,
            freeze: true,
            volume: 0,
          },
        ],
        items: [],
      },
      {
        id: 'audio-1',
        kind: 'audio',
        clips: [
          {
            id: 'clip-music',
            src: '/media/music.mp3',
            start: 0.5,
            in: 0,
            duration: 4.5,
            volume: 0.3,
            fade: { fadeIn: 0.5, fadeOut: 1 },
            audioEffect: { highpass: 80, bass: -2, mid: 1, treble: 2 },
          },
        ],
        items: [],
      },
      {
        id: 'caption-1',
        kind: 'caption',
        language: 'zh-CN',
        style: { fontSize: 46, color: '#ffffff', align: 'center' },
        clips: [],
        items: [
          {
            id: 'cue-1',
            kind: 'caption',
            text: '你好 & <world> "quoted"',
            start: 0.5,
            duration: 2.2,
            in: 0.25,
            box: { x: 0.08, y: 0.78, w: 0.84, h: 0.16 },
            preset: 'subtitle',
            style: { fontSize: 46, color: '#ffffff', align: 'center', bold: false, italic: true, lineHeight: 1.3 },
            opacity: 0.9,
            volume: 0,
            muted: false,
            animation: { preset: 'typewriter', inDuration: 0.4, outDuration: 0 },
          },
        ],
      },
      {
        id: 'text-1',
        kind: 'text',
        clips: [],
        items: [
          {
            id: 'title-1',
            kind: 'text',
            text: '标题\n第二行',
            start: 0,
            duration: 2,
            box: { x: 0.1, y: 0.12, w: 0.8, h: 0.18 },
            preset: 'neon',
            style: {
              fontWeight: 800,
              letterSpacing: 4,
              typesetting: 'vertical',
              gradient: { angle: 180, colors: ['#ffde59', '#ff7a00'], stops: [0, 1] },
              backgroundGradient: { angle: 90, colors: ['#111', '#222'] },
              backgroundRadius: 16,
              backgroundStroke: { width: 2, color: '#ffffff' },
            },
            opacity: 1,
            animation: { preset: 'slide-up', inDuration: 0.2, outDuration: 0.3 },
          },
        ],
      },
      {
        id: 'graphics-1',
        kind: 'graphics',
        clips: [],
        items: [
          {
            id: 'pip-1',
            kind: 'media',
            src: '/media/pip.mp4',
            start: 1,
            duration: 2,
            in: 0.75,
            box: { x: 0.7, y: 0.05, w: 0.25, h: 0.25 },
            frame: { width: 6, color: '#ff0000', radius: 0.2 },
            preset: 'label',
            style: { fontSize: 20, color: '#ffffff' },
            opacity: 0.85,
            volume: 0.5,
            muted: false,
          },
          {
            id: 'shape-1',
            kind: 'shape',
            shape: 'arrow',
            start: 0.5,
            duration: 1.5,
            box: { x: 0.2, y: 0.5, w: 0.3, h: 0.08 },
            fill: '#ff3b30',
            gradient: { angle: 180, colors: ['#fff', '#000'] },
            stroke: { width: 6, color: '#ffffff' },
            radius: 0.2,
            rotate: -15,
            opacity: 0.9,
          },
        ],
      },
    ],
    markers: [
      { id: 'm1', time: 1.5, name: '副歌 & <高潮>' },
      { id: 'm2', time: 0.25 },
    ],
    masks: [
      {
        id: 'mask-rect',
        clipId: 'clip-a',
        shape: 'rectangle',
        x: 0.1,
        y: 0.2,
        width: 0.5,
        height: 0.4,
        feather: 4,
        expansion: 8,
        inverted: true,
        opacity: 0.75,
      },
      {
        id: 'mask-poly',
        clipId: 'clip-a',
        shape: 'polygon',
        x: 0.1,
        y: 0.1,
        width: 0.4,
        height: 0.5,
        points: [
          { x: 0.5, y: 0 },
          { x: 1, y: 0.4 },
          { x: 0.8, y: 1 },
          { x: 0.2, y: 1 },
          { x: 0, y: 0.4 },
        ],
        feather: 0,
        expansion: -2,
        inverted: false,
        opacity: 1,
      },
      {
        id: 'mask-ellipse',
        clipId: 'clip-freeze',
        shape: 'ellipse',
        x: 0.2,
        y: 0.2,
        width: 0.6,
        height: 0.6,
        feather: 10,
        expansion: 0,
        inverted: false,
        opacity: 1,
        keyframes: [
          { time: 0, x: 0.2, y: 0.2, width: 0.6, height: 0.6, opacity: 1, easing: 'ease-in-out' },
          { time: 0.75, x: 0.1, y: 0.1, width: 0.8, height: 0.8, opacity: 0.5, easing: 'linear' },
        ],
      },
    ],
  }

  test('print → compile reconstructs the whole document without loss', () => {
    const normalized = normalizeDocument(FULL_DOC, 'full')
    const printed = printTimelineSource(normalized)
    const compiled = compileTimelineSource(printed, { name: normalized.name })
    expect(codes(compiled.issues)).toEqual([])
    expect(compiled.ok).toBe(true)
    expect(compiled.doc).toEqual(normalized)
    expect(printTimelineSource(compiled.doc!)).toBe(printed)
  })

  test('the printed source uses the new vocabulary and compiles back from raw markup', () => {
    const normalized = normalizeDocument(FULL_DOC, 'full')
    const printed = printTimelineSource(normalized)
    expect(printed).toContain('gradient="linear-gradient(180deg, #ffde59 0%, #ff7a00 100%)"')
    expect(printed).toContain('background-stroke="2px #ffffff"')
    expect(printed).toContain('<shape id="shape-1"')
    expect(printed).toContain('shape="arrow"')
    // The markup lives inside a raw-text script block so the browser cannot rewrite <track>/<clip>.
    expect(printed).toContain('<script type="text/tlml" id="timeline-source">')
    expect(printed).toContain('</script>\n')
    expect(printed).toContain('<automation>')
    expect(printed).toContain('<gain at="')
    expect(printed).toContain('<ducking source-track="video-main"')
    expect(printed).toContain('<effect preset="cinema"')
    expect(printed).toContain('<region ')
    expect(printed).toContain('<audio-effect highpass="120"')
    expect(printed).toContain('<media id="pip-1"')
    expect(printed).toContain('<mask id="mask-poly"')
    expect(printed).toContain('<point x="0.5" y="0"/>')
    expect(printed).toContain('<mask-keyframe at="0.75s"')
    expect(printed).toContain('<marker id="m2" at="0.25s"/>')
    expect(printed).toContain(
      '<clip-marker id="cm-1" at="1.5s" name="回头" comment="再收紧" color="red"/>',
    )
    expect(printed).toContain('<clip-marker id="cm-2" at="3s" for="1.2s" color="blue"/>')
    expect(printed).toContain('typesetting="vertical"')
  })

  test('mask combine modes and configurable tone print and compile back', () => {
    const source = `<timeline width="640" height="360" fps="30">
      <track kind="video" id="video-1">
        <clip id="c1" src="assets/a.mp4" at="0s" for="3s">
          <audio-effect highpass="120" lowpass="8000" bass="2" compress="true" threshold="-18" ratio="6" attack="0.01" release="0.4"/>
        </clip>
      </track>
      <mask id="m1" clip="c1" shape="ellipse" x="0.1" y="0.1" w="0.5" h="0.5" combine="intersect"/>
      <mask id="m2" clip="c1" shape="rectangle" x="0.2" y="0.2" w="0.3" h="0.3" inverted="true"/>
    </timeline>`
    const compiled = compileTimelineSource(source, { name: 'tones' })
    expect(codes(compiled.issues)).toEqual([])
    expect(compiled.ok).toBe(true)
    const doc = compiled.doc!
    expect(doc.tracks[0]!.clips[0]!.audioEffect).toEqual({
      highpass: 120,
      lowpass: 8000,
      bass: 2,
      compress: true,
      threshold: -18,
      ratio: 6,
      attack: 0.01,
      release: 0.4,
    })
    expect(doc.masks!.map((mask) => mask.combine)).toEqual(['intersect', 'subtract'])
    expect(doc.masks![0]!.inverted).toBe(false)
    expect(doc.masks![1]!.inverted).toBe(true)

    const printed = printTimelineSource(doc)
    expect(printed).toContain('combine="intersect"')
    expect(printed).toContain('combine="subtract"')
    expect(printed).toContain('lowpass="8000"')
    expect(printed).toContain('threshold="-18"')
    const again = compileTimelineSource(printed, { name: 'tones' })
    expect(codes(again.issues)).toEqual([])
    expect(again.doc).toEqual(doc)
  })

  test('an unknown mask combine is refused with a hint', () => {
    const source = `<timeline>
      <track kind="video"><clip id="c1" src="a.mp4" at="0s" for="2s"/></track>
      <mask clip="c1" shape="rectangle" combine="xor"/>
    </timeline>`
    const result = compileTimelineSource(source, { name: 'bad-combine' })
    expect(result.ok).toBe(false)
    expect(codes(result.issues)).toContain('unknown-mask-combine')
  })

  test('validation still rejects misspelled fields on the new elements', () => {
    const source = `<timeline>
      <track kind="video">
        <clip id="c" src="a.mp4" at="0s" for="2s">
          <effect sparkle="1"/>
          <ducking reduction="0.5"/>
        </clip>
      </track>
      <track kind="graphics">
        <media at="0s" for="1s" x="0.7" y="0.1" w="0.2" h="0.2"/>
      </track>
      <mask shape="rectangle"/>
      <marker name="no time"/>
    </timeline>`
    const result = compileTimelineSource(source, { name: 'bad' })
    expect(result.ok).toBe(false)
    const found = codes(result.issues)
    expect(found).toContain('unknown-attribute')
    expect(found).toContain('ducking-source-required')
    expect(found).toContain('overlay-src-required')
    expect(found).toContain('mask-clip-required')
    expect(found).toContain('marker-at-required')
  })
})

describe('timeline-source cover', () => {
  test('cover compiles, resolves relative paths and round-trips through print', () => {
    const source = SAMPLE.replace(
      '<timeline width="1080" height="1920" fps="30">',
      '<timeline width="1080" height="1920" fps="30" cover="cover.jpg">',
    )
    const compiled = compileTimelineSource(source, {
      name: '预告',
      resolveSrc: (src) => `/bundle/${src}`,
    })
    expect(compiled.ok).toBe(true)
    expect(compiled.doc!.cover).toBe('/bundle/cover.jpg')

    const printed = printTimelineSource({ ...compiled.doc!, cover: 'cover.jpg' })
    expect(printed).toContain('cover="cover.jpg"')

    const again = compileTimelineSource(printed, { name: '预告' })
    expect(again.ok).toBe(true)
    expect(again.doc!.cover).toBe('cover.jpg')
  })

  test('a document without a cover prints no cover attribute', () => {
    const compiled = compileTimelineSource(SAMPLE, { name: '预告' })
    expect(compiled.ok).toBe(true)
    expect(compiled.doc!.cover).toBeUndefined()
    expect(printTimelineSource(compiled.doc!)).not.toContain(' cover=')
  })
})
