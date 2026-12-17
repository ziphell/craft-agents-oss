import { describe, expect, test } from 'bun:test'
import {
  normalizeDocument,
  addOverlay,
  emptyDocument,
  itemsOf,
} from '../document.ts'
import {
  compileTimelineSource,
  printTimelineSource,
  type SourceIssue,
} from '../source.ts'
import {
  parseMotionComponentManifest,
  resolveMotionParams,
} from '../motion-component.ts'

const codes = (issues: SourceIssue[]) =>
  issues.filter((issue) => issue.severity === 'error').map((issue) => issue.code)

const MANIFEST = {
  version: 2,
  three: true,
  defaultDuration: 8,
  contentParams: [
    { key: 'headline', type: 'string', default: '默认标题' },
    { key: 'points', type: 'list', default: ['卖点'] },
    { key: 'accent', type: 'color', default: '#3b82f6' },
    { key: 'showGlow', type: 'boolean', default: true },
    { key: 'pace', type: 'number', min: 0.5, max: 2, step: 0.05, default: 1 },
  ],
  params: [
    { key: 'curve', type: 'enum', options: ['ease', 'linear'], default: 'ease' },
  ],
}

const MOTION_SOURCE = `<!doctype html>
<title>蓝蝶</title>
<script type="text/tlml" id="timeline-source">
<timeline width="1920" height="1080" fps="30">
  <track kind="graphics">
    <motion id="film" component="film" version="2" at="1s" for="12s"
            x="10%" y="0" w="80%" h="100%" opacity="0.9" seed="42">
      <param name="headline" value="蓝蝶 &amp; &quot;测试&quot;"/>
      <param name="points" value='["滑动调节","实时反馈"]'/>
      <param name="showGlow" value="false"/>
      <param name="pace" value="1.2"/>
      <param name="curve" value="linear"/>
    </motion>
  </track>
</timeline>
</script>
`

describe('motion component manifest', () => {
  test('requires contentParams and parses typed defaults', () => {
    const missing = parseMotionComponentManifest({ params: [] })
    expect(missing.manifest).toBeNull()
    expect(missing.issues.map((issue) => issue.code)).toContain('motion-content-params-required')

    const parsed = parseMotionComponentManifest(MANIFEST)
    expect(parsed.issues).toEqual([])
    expect(parsed.manifest?.three).toBe(true)
    expect(parsed.manifest?.contentParams.map((def) => def.key)).toEqual([
      'headline',
      'points',
      'accent',
      'showGlow',
      'pace',
    ])
    expect(parsed.manifest?.params?.map((def) => def.key)).toEqual(['curve'])
  })

  test('rejects duplicate keys, bad types and out-of-range defaults', () => {
    const parsed = parseMotionComponentManifest({
      contentParams: [
        { key: 'pace', type: 'number', min: 0.5, max: 2, default: 3 },
        { key: 'dup', type: 'string' },
        { key: 'dup', type: 'string' },
        { key: 'bad', type: 'unsupported' },
      ],
    })
    expect(parsed.manifest).toBeNull()
    const found = parsed.issues.map((issue) => issue.code)
    expect(found).toContain('motion-param-default')
    expect(found).toContain('motion-param-duplicate')
    expect(found).toContain('motion-param-type')
  })

  test('resolveMotionParams merges schema defaults with explicit overrides', () => {
    const manifest = parseMotionComponentManifest(MANIFEST).manifest!
    expect(resolveMotionParams(manifest, { headline: '蓝蝶', pace: 1.2 })).toEqual({
      headline: '蓝蝶',
      points: ['卖点'],
      accent: '#3b82f6',
      showGlow: true,
      pace: 1.2,
      curve: 'ease',
    })
  })
})

describe('motion overlay — document model', () => {
  test('normalizes a motion overlay with typed params and defaults', () => {
    const doc = normalizeDocument(
      {
        name: 'm',
        settings: { width: 1920, height: 1080, frameRate: 30 },
        tracks: [
          {
            id: 'graphics-1',
            kind: 'graphics',
            clips: [],
            items: [
              {
                id: 'film',
                kind: 'motion',
                componentId: 'film',
                componentVersion: 2,
                start: 1,
                duration: 12,
                in: 0,
                box: { x: 0.1, y: 0, w: 0.8, h: 1 },
                opacity: 0.9,
                seed: 42,
                params: { headline: '蓝蝶', points: ['滑动调节'], showGlow: false, pace: 1.2 },
              },
            ],
          },
        ],
      },
      'm',
    )
    const item = itemsOf(doc).find((overlay) => overlay.id === 'film')
    expect(item?.kind).toBe('motion')
    expect(item?.componentId).toBe('film')
    expect(item?.componentVersion).toBe(2)
    expect(item?.params).toEqual({
      headline: '蓝蝶',
      points: ['滑动调节'],
      showGlow: false,
      pace: 1.2,
    })
    expect(item?.seed).toBe(42)
  })

  test('a motion overlay needs componentId, and lands on the graphics track by default', () => {
    const base = emptyDocument('m')
    const dropped = normalizeDocument(
      { name: 'm', tracks: [{ id: 'graphics-1', kind: 'graphics', clips: [], items: [{ kind: 'motion', start: 0, duration: 1 }] }] },
      'm',
    )
    expect(itemsOf(dropped)).toEqual([])

    const withItem = addOverlay(base, {
      kind: 'motion',
      componentId: 'film',
      start: 0,
      duration: 3,
    })
    expect(withItem.tracks.find((track) => track.kind === 'graphics')?.items[0]?.componentId).toBe('film')
  })
})

describe('motion overlay — TLML source', () => {
  test('compiles motion + params with a manifest and round-trips losslessly', () => {
    const manifest = parseMotionComponentManifest(MANIFEST).manifest!
    const result = compileTimelineSource(MOTION_SOURCE, {
      name: '蓝蝶',
      motionComponents: { film: manifest },
    })
    expect(result.issues.filter((issue) => issue.severity === 'error')).toEqual([])
    expect(result.ok).toBe(true)
    const item = itemsOf(result.doc!).find((overlay) => overlay.kind === 'motion')
    expect(item).toMatchObject({
      id: 'film',
      kind: 'motion',
      componentId: 'film',
      componentVersion: 2,
      start: 1,
      duration: 12,
      opacity: 0.9,
      seed: 42,
      box: { x: 0.1, y: 0, w: 0.8, h: 1 },
      params: {
        headline: '蓝蝶 & "测试"',
        points: ['滑动调节', '实时反馈'],
        showGlow: false,
        pace: 1.2,
        curve: 'linear',
      },
    })

    const printed = printTimelineSource(result.doc!)
    expect(printed).toContain('<motion id="film" component="film" version="2" at="1s" for="12s"')
    expect(printed).toContain('seed="42"')
    expect(printed).toContain('<param name="points" value="[&quot;滑动调节&quot;,&quot;实时反馈&quot;]"/>')
    // Deterministic param order.
    expect(printed.indexOf('name="curve"')).toBeLessThan(printed.indexOf('name="headline"'))

    const again = compileTimelineSource(printed, {
      name: '蓝蝶',
      motionComponents: { film: manifest },
    })
    expect(again.ok).toBe(true)
    expect(printTimelineSource(again.doc!)).toBe(printed)
  })

  test('validates component reference, params, track and misplaced param', () => {
    const manifest = parseMotionComponentManifest(MANIFEST).manifest!
    const mismatch = compileTimelineSource(
      MOTION_SOURCE.replace('component="film"', 'component="missing"'),
      { name: 'm', motionComponents: { film: manifest } },
    )
    expect(codes(mismatch.issues)).toContain('unknown-motion-component')

    const unknownParam = compileTimelineSource(
      MOTION_SOURCE.replace('name="headline"', 'name="nope"'),
      { name: 'm', motionComponents: { film: manifest } },
    )
    expect(codes(unknownParam.issues)).toContain('unknown-motion-param')

    const badNumber = compileTimelineSource(
      MOTION_SOURCE.replace('value="1.2"', 'value="9"'),
      { name: 'm', motionComponents: { film: manifest } },
    )
    expect(codes(badNumber.issues)).toContain('bad-motion-param')

    const wrongTrack = compileTimelineSource(
      MOTION_SOURCE.replace('kind="graphics"', 'kind="text"'),
      { name: 'm', motionComponents: { film: manifest } },
    )
    expect(codes(wrongTrack.issues)).toContain('motion-on-wrong-track')

    const strayParam = compileTimelineSource(
      `<timeline width="100" height="100" fps="30"><track kind="graphics"><param name="a" value="b"/></track></timeline>`,
      { name: 'm' },
    )
    expect(codes(strayParam.issues)).toContain('param-outside-motion')
  })

  test('without a manifest, motion compiles with string params and no schema checks', () => {
    const result = compileTimelineSource(MOTION_SOURCE, { name: '蓝蝶' })
    expect(result.ok).toBe(true)
    const item = itemsOf(result.doc!).find((overlay) => overlay.kind === 'motion')
    expect(item?.params).toEqual({
      headline: '蓝蝶 & "测试"',
      points: '["滑动调节","实时反馈"]',
      showGlow: 'false',
      pace: '1.2',
      curve: 'linear',
    })
  })
})
