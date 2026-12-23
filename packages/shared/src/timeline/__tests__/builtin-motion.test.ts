import { describe, expect, test } from 'bun:test'
import {
  BUILTIN_MOTION_IDS,
  builtinMotionManifests,
  builtinMotionSource,
} from '../builtin-motion.ts'
import { parseMotionComponentManifest } from '../motion-component.ts'
import { compileTimelineSource } from '../source.ts'

describe('built-in motion components', () => {
  test('ship valid manifests with contentParams and deterministic source', () => {
    expect(BUILTIN_MOTION_IDS).toEqual([
      'builtin/album-card',
      'builtin/annotation-callout',
      'builtin/bar-chart',
      'builtin/before-after',
      'builtin/chapter-card',
      'builtin/chat-bubble',
      'builtin/checklist',
      'builtin/comment-card',
      'builtin/compare-vs',
      'builtin/confetti-burst',
      'builtin/count-up',
      'builtin/countdown-ring',
      'builtin/cta-endcard',
      'builtin/donut-chart',
      'builtin/glass-card-three',
      'builtin/image-parallax',
      'builtin/interview-split',
      'builtin/karaoke-caption',
      'builtin/kinetic-title',
      'builtin/kpi-dashboard',
      'builtin/line-chart',
      'builtin/logo-reveal-3d',
      'builtin/lower-third',
      'builtin/neon-flicker-title',
      'builtin/photo-card-3d',
      'builtin/photo-wall',
      'builtin/previz-shot',
      'builtin/product-stand',
      'builtin/progress-bar',
      'builtin/promo-badge',
      'builtin/quote-card',
      'builtin/ranking-list',
      'builtin/score-stars',
      'builtin/screen-mockup',
      'builtin/spec-table',
      'builtin/timeline-events',
      'builtin/title-rise',
      'builtin/vlog-stamp',
      'builtin/waveform-visualizer',
    ])
    for (const id of BUILTIN_MOTION_IDS) {
      const source = builtinMotionSource(id)
      expect(source).not.toBeNull()
      const parsed = parseMotionComponentManifest(source!.manifest)
      expect(parsed.issues).toEqual([])
      expect(Array.isArray(source!.manifest.contentParams)).toBe(true)
      expect(source!.manifest.contentParams.length).toBeGreaterThan(0)
      expect(source!.code).toContain('CraftMotion.define')
      // Same APIs the static checker warns about must not appear in first-party samples.
      expect(source!.code).not.toMatch(/\bDate\.now\s*\(|\bnew\s+Date\s*\(/)
      expect(source!.code).not.toMatch(/\bperformance\.now\s*\(/)
      expect(source!.code).not.toMatch(/\brequestAnimationFrame\s*\(/)
      expect(source!.code).not.toMatch(/\bsetInterval\s*\(/)
      expect(source!.code).not.toMatch(/\bMath\.random\s*\(/)
    }
    expect(builtinMotionSource('builtin/glass-card-three')!.manifest.three).toBe(true)
    expect(builtinMotionSource('builtin/title-rise')!.manifest.three).not.toBe(true)
    expect(builtinMotionSource('film')).toBeNull()
  })

  test('compile TLML references to built-in components and reject undeclared params', () => {
    const html = `<timeline width="1920" height="1080" fps="30">
  <track kind="graphics">
    <motion id="title" component="builtin/title-rise" at="0s" for="4s">
      <param name="headline" value="你好"/>
      <param name="rise" value="48"/>
    </motion>
    <motion id="card" component="builtin/glass-card-three" at="4s" for="5s"/>
  </track>
</timeline>`
    const compiled = compileTimelineSource(html, {
      name: 'builtin',
      motionComponents: builtinMotionManifests(),
    })
    expect(compiled.ok).toBe(true)
    expect(compiled.issues.filter((issue) => issue.severity === 'error')).toEqual([])
    const items = compiled.doc!.tracks[0]!.items
    expect(items).toHaveLength(2)
    expect(items[0]).toMatchObject({
      id: 'title',
      kind: 'motion',
      componentId: 'builtin/title-rise',
      params: { headline: '你好', rise: 48 },
      // Omitted box attrs fall back to the component manifest's defaultBox.
      box: { x: 0.08, y: 0.2, w: 0.84, h: 0.5 },
    })
    expect(items[1]).toMatchObject({
      id: 'card',
      componentId: 'builtin/glass-card-three',
      box: { x: 0.25, y: 0.22, w: 0.5, h: 0.5 },
    })

    const bad = compileTimelineSource(
      `<timeline width="1920" height="1080" fps="30">
  <track kind="graphics">
    <motion id="title" component="builtin/title-rise" at="0s" for="4s">
      <param name="nope" value="x"/>
    </motion>
  </track>
</timeline>`,
      { name: 'bad', motionComponents: builtinMotionManifests() },
    )
    expect(bad.ok).toBe(false)
    expect(bad.issues.map((issue) => issue.code)).toContain('unknown-motion-param')
  })
})
