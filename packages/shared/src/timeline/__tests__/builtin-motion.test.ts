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
      'builtin/particle-burst',
      'builtin/particle-galaxy',
      'builtin/particle-morph',
      'builtin/particle-text',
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

  test('particle templates declare their content, controls, ranges and defaults', () => {
    const paramOf = (id: string, key: string) => {
      const manifest = builtinMotionSource(id)!.manifest
      return [...manifest.contentParams, ...(manifest.params ?? [])].find((def) => def.key === key)
    }
    for (const id of [
      'builtin/particle-galaxy',
      'builtin/particle-morph',
      'builtin/particle-burst',
      'builtin/particle-text',
    ]) {
      const source = builtinMotionSource(id)!
      expect(source.manifest.three).toBe(true)
      expect(source.manifest.defaultBox).toEqual({ x: 0, y: 0, w: 1, h: 1 })
      expect(paramOf(id, 'count')).toMatchObject({ type: 'number', min: 4000, max: 60000 })
      expect(paramOf(id, 'accent')).toMatchObject({ type: 'color' })
      expect(paramOf(id, 'accent2')).toMatchObject({ type: 'color' })
    }
    expect(paramOf('builtin/particle-galaxy', 'title')).toMatchObject({ type: 'string', default: 'GALAXY' })
    expect(paramOf('builtin/particle-galaxy', 'arms')).toMatchObject({ min: 2, max: 8, default: 4 })
    expect(paramOf('builtin/particle-galaxy', 'tilt')).toMatchObject({ min: 0, max: 90, default: 58 })
    expect(paramOf('builtin/particle-galaxy', 'duration')).toMatchObject({ min: 0.3, max: 20, default: 6 })
    expect(paramOf('builtin/particle-morph', 'shape')).toMatchObject({
      type: 'enum',
      options: ['knot', 'sphere', 'heart', 'helix'],
      default: 'knot',
    })
    expect(paramOf('builtin/particle-morph', 'spin')).toMatchObject({ min: 0, max: 2, default: 0.6 })
    expect(paramOf('builtin/particle-burst', 'rings')).toMatchObject({ type: 'boolean', default: true })
    expect(paramOf('builtin/particle-burst', 'flare')).toMatchObject({ type: 'boolean', default: true })
    expect(paramOf('builtin/particle-burst', 'duration')).toMatchObject({ min: 0.5, max: 4, default: 1.6 })
    expect(paramOf('builtin/particle-text', 'text')).toMatchObject({ type: 'string', default: 'CRAFT' })
    expect(paramOf('builtin/particle-text', 'fontFamily')).toMatchObject({
      type: 'string',
      default: 'noto-sans-sc',
    })
    expect(paramOf('builtin/particle-text', 'duration')).toMatchObject({ min: 0.5, max: 10, default: 4 })
  })

  test('particle templates are deterministic per seed, seed-sensitive and size-responsive', async () => {
    const fakeThree = () => {
      class Attr { array: Float32Array; itemSize: number; needsUpdate = false; constructor(array: Float32Array, itemSize: number) { this.array = array; this.itemSize = itemSize } }
      class Geo { attributes: Record<string, Attr> = {}; setAttribute(k: string, v: Attr) { this.attributes[k] = v } dispose() {} }
      class Material { opts: Record<string, unknown>; uniforms: Record<string, { value: unknown }>; opacity = 1; constructor(opts: Record<string, unknown> = {}) { this.opts = opts; this.uniforms = (opts.uniforms as Record<string, { value: unknown }>) ?? {}; if (typeof opts.opacity === 'number') this.opacity = opts.opacity } dispose() {} }
      class Node3 { geometry: Geo; material: Material; position = { x: 0, y: 0, z: 0, set: (x: number, y: number, z: number) => { this.position.x = x; this.position.y = y; this.position.z = z } }; scale = { v: 1, setScalar: (v: number) => { this.scale.v = v } }; rotation = { z: 0 }; frustumCulled = true; constructor(geo: Geo, mat: Material) { this.geometry = geo; this.material = mat } }
      class Scene { children: unknown[] = []; add(item: unknown) { this.children.push(item) } }
      const canvas = (w: number, h: number) => ({
        width: w, height: h, clearRect() {}, fillRect() {}, fillText() {}, globalAlpha: 1, fillStyle: '', font: '', textAlign: '', textBaseline: '',
        measureText() { return { width: 300 } },
        createRadialGradient() { return { addColorStop() {} } },
        getImageData(_x: number, _y: number, cw: number, ch: number) {
          const data = new Uint8ClampedArray(cw * ch * 4)
          for (let y = Math.floor(ch * 0.25); y < ch * 0.75; y += 2) {
            for (let x = Math.floor(cw * 0.2); x < cw * 0.8; x += 2) data[(y * cw + x) * 4 + 3] = 255
          }
          return { data }
        },
      })
      class Offscreen { width: number; height: number; constructor(w: number, h: number) { this.width = w; this.height = h } getContext() { return canvas(this.width, this.height) } }
      return {
        AdditiveBlending: 2, DoubleSide: 2, LinearFilter: 1,
        BufferAttribute: Attr, BufferGeometry: Geo,
        ShaderMaterial: Material, MeshBasicMaterial: Material,
        Color: class { constructor(public value: unknown) {} },
        CanvasTexture: class { dispose() {} },
        RingGeometry: class { dispose() {} },
        PlaneGeometry: class { dispose() {} },
        Points: Node3, Mesh: Node3, Scene,
        PerspectiveCamera: class { position = { x: 0, y: 0, z: 0, set: (x: number, y: number, z: number) => { this.position.x = x; this.position.y = y; this.position.z = z } }; lookAt() {} },
        WebGLRenderer: class { setPixelRatio() {} setSize() {} setClearColor() {} render() {} dispose() {} },
        OffscreenCanvas: Offscreen,
      }
    }
    const render = async (
      id: string,
      seed: number,
      params: Record<string, unknown>,
      time: number,
      width = 1920,
      height = 1080,
    ) => {
      const win: { CraftMotion?: { define: (def: unknown) => void } } = {}
      const previousWindow = (globalThis as { window?: unknown }).window
      const previousOffscreen = (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas
      ;(globalThis as { window?: unknown }).window = win
      ;(globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = fakeThree().OffscreenCanvas
      let definition: { mount?: (host: unknown, p: Record<string, unknown>) => Promise<void>; renderFrame?: (t: number) => void; dispose?: () => void } | null = null
      win.CraftMotion = { define: (def: unknown) => { definition = def as typeof definition } }
      try {
        new Function(builtinMotionSource(id)!.code)()
        const instance: Record<string, unknown> = {}
        const host = { THREE: fakeThree(), canvas: {}, width, height, seed, fontFamily: 'TestFont' }
        await definition!.mount!.call(instance, host, params)
        definition!.renderFrame!.call(instance, time)
        const kit = instance.kit as { pos: Float32Array; mat: { uniforms: { uScale: { value: number } } } }
        const positions = Array.from(kit.pos)
        const scale = kit.mat.uniforms.uScale.value
        definition!.dispose!.call(instance)
        return { positions, scale }
      } finally {
        ;(globalThis as { window?: unknown }).window = previousWindow
        ;(globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = previousOffscreen
      }
    }

    const expectations: Array<[string, Record<string, unknown>]> = [
      ['builtin/particle-galaxy', { title: 'GALAXY', count: 24000, arms: 4, tilt: 58, duration: 6 }],
      ['builtin/particle-morph', { shape: 'knot', count: 20000, spin: 0.6, duration: 5 }],
      ['builtin/particle-burst', { count: 20000, rings: true, flare: true, duration: 1.6 }],
      ['builtin/particle-text', { text: 'CRAFT', subline: '', count: 24000, duration: 4 }],
    ]
    for (const [id, params] of expectations) {
      const a = await render(id, 7, params, 1.2)
      const b = await render(id, 7, params, 1.2)
      const c = await render(id, 8, params, 1.2)
      expect(a.positions).toEqual(b.positions)
      expect(c.positions).not.toEqual(a.positions)
      expect(a.positions.length).toBeGreaterThan(0)
    }

    // Count is clamped to the manifest's range, and point scale follows canvas height.
    const big = await render('builtin/particle-galaxy', 7, { count: 99999 }, 1)
    expect(big.positions.length / 3).toBe(60000)
    const small = await render('builtin/particle-galaxy', 7, { count: 1 }, 1)
    expect(small.positions.length / 3).toBe(4000)
    const portrait = await render('builtin/particle-text', 7, {}, 1, 1080, 1920)
    const landscape = await render('builtin/particle-text', 7, {}, 1, 1920, 1080)
    expect(portrait.scale).toBeGreaterThan(landscape.scale)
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
