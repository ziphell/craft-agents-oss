/**
 * Built-in Motion components — small deterministic references shipped with the app.
 *
 * Referenced in TLML as `<motion component="builtin/<id>">`; no files need to live in the
 * timeline bundle. Each source is a classic script that registers `CraftMotion.define` and can
 * also be read in `examples/motion/` for a file-based starting point.
 */

import type { MotionComponentManifest, MotionComponentSource } from './motion-component.ts'

const TITLE_RISE_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0.08, y: 0.2, w: 0.84, h: 0.5 },
  contentParams: [
    { key: 'headline', label: '主文案', type: 'string', default: '蓝蝶' },
    { key: 'subline', label: '副文案', type: 'string', default: '轻一点，快一点' },
    { key: 'accent', label: '主色', type: 'color', default: '#3b82f6' },
  ],
  params: [
    { key: 'rise', label: '上移幅度', type: 'number', min: 0, max: 120, step: 4, default: 36 },
  ],
}

const TITLE_RISE_CODE = `
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const params = this.params
    const clamp = (v) => Math.min(1, Math.max(0, v))
    ctx.clearRect(0, 0, W, H)
    const duration = 4
    const enter = clamp(time / 0.8)
    const leave = clamp((time - (duration - 0.6)) / 0.6)
    const progress = 1 - Math.pow(1 - enter, 3)
    const offset = (1 - progress) * (params.rise ?? 36)
    const alpha = progress * (1 - leave)
    const family = this.family
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.fillStyle = String(params.accent ?? '#3b82f6')
    ctx.fillRect(W * 0.08, H * 0.52 + offset, W * 0.12, 6)
    ctx.fillStyle = '#ffffff'
    ctx.textBaseline = 'alphabetic'
    ctx.font = '600 ' + Math.round(H * 0.14) + 'px ' + family
    ctx.fillText(String(params.headline ?? ''), W * 0.08, H * 0.46 + offset)
    ctx.globalAlpha = alpha * 0.72
    ctx.font = Math.round(H * 0.055) + 'px ' + family
    ctx.fillText(String(params.subline ?? ''), W * 0.085, H * 0.62 + offset)
    ctx.restore()
  },
  dispose() {},
})
`

const GLASS_CARD_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: true,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 5,
  defaultBox: { x: 0.25, y: 0.22, w: 0.5, h: 0.5 },
  contentParams: [
    { key: 'title', label: '卡片标题', type: 'string', default: 'Glass' },
    { key: 'accent', label: '强调色', type: 'color', default: '#38bdf8' },
  ],
  params: [
    { key: 'spin', label: '旋转速度', type: 'number', min: 0, max: 2, step: 0.1, default: 0.8 },
  ],
}

const GLASS_CARD_CODE = `
(function () {
  function titleTexture(T, text, accent, family) {
    const canvas = new OffscreenCanvas(512, 128)
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, 512, 128)
    ctx.fillStyle = '#ffffff'
    ctx.font = '700 62px ' + family
    ctx.textBaseline = 'middle'
    ctx.fillText(String(text ?? ''), 16, 64)
    ctx.fillStyle = accent
    ctx.fillRect(16, 104, 104, 6)
    const texture = new T.CanvasTexture(canvas)
    if ('SRGBColorSpace' in T) texture.colorSpace = T.SRGBColorSpace
    texture.needsUpdate = true
    return texture
  }

  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing; run timeline_tool preview to copy it')
      this.T = T
      this.width = host.width
      this.height = host.height
      this.params = params
      this.family = host.fontFamily
      if (!this.family) throw new Error('project font is not loaded for this motion component')
      const accent = String(params.accent ?? '#38bdf8')

      const renderer = new T.WebGLRenderer({ canvas: host.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
      renderer.setPixelRatio(1)
      renderer.setSize(host.width, host.height, false)
      renderer.setClearColor(0x000000, 0)
      this.renderer = renderer

      const scene = new T.Scene()
      const camera = new T.PerspectiveCamera(38, host.width / host.height, 0.1, 100)
      camera.position.set(0, 0, 3.6)
      this.scene = scene
      this.camera = camera

      const group = new T.Group()
      scene.add(group)
      this.group = group
      this.disposables = []

      const geometry = new T.BoxGeometry(2.2, 1.35, 0.18)
      const material = new T.MeshStandardMaterial({
        color: new T.Color(accent),
        roughness: 0.22,
        metalness: 0.35,
        transparent: true,
        opacity: 0.86,
      })
      this.mesh = new T.Mesh(geometry, material)
      group.add(this.mesh)
      this.disposables.push(geometry, material)

      const texture = titleTexture(T, params.title, accent, this.family)
      const titleGeometry = new T.PlaneGeometry(1.7, 0.425)
      const titleMaterial = new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false, toneMapped: false })
      const title = new T.Mesh(titleGeometry, titleMaterial)
      title.position.set(-0.1, 0.12, 0.18)
      title.renderOrder = 2
      group.add(title)
      this.disposables.push(texture, titleGeometry, titleMaterial)

      const light = new T.DirectionalLight(0xffffff, 2.4)
      light.position.set(3, 4, 5)
      scene.add(light)
      scene.add(new T.AmbientLight(0xffffff, 0.55))
    },
    renderFrame(time) {
      const enter = Math.min(1, Math.max(0, time / 1))
      const ease = 1 - Math.pow(1 - enter, 3)
      const speed = this.params.spin ?? 0.8
      this.mesh.rotation.y = Math.sin(time * speed) * 0.42
      this.mesh.rotation.x = Math.cos(time * speed * 0.7) * 0.18
      this.group.position.y = Math.sin(time * speed) * 0.12
      this.group.scale.setScalar(0.7 + ease * 0.3)
      this.renderer.render(this.scene, this.camera)
    },
    dispose() {
      for (const item of this.disposables ?? []) {
        if (item && typeof item.dispose === 'function') item.dispose()
      }
      this.disposables = []
      this.renderer?.dispose?.()
      this.renderer = null
    },
  })
})()
`

const BUILTIN_SOURCES: Record<string, MotionComponentSource> = {
  'builtin/title-rise': { manifest: TITLE_RISE_MANIFEST, code: TITLE_RISE_CODE },
  'builtin/glass-card-three': { manifest: GLASS_CARD_MANIFEST, code: GLASS_CARD_CODE },
}

/** All built-in component ids, sorted for stable listings. */
export const BUILTIN_MOTION_IDS: readonly string[] = Object.keys(BUILTIN_SOURCES).sort()

/** Manifests for every built-in component (keyed by `builtin/<id>`). */
export function builtinMotionManifests(): Record<string, MotionComponentManifest> {
  const manifests: Record<string, MotionComponentManifest> = {}
  for (const [id, source] of Object.entries(BUILTIN_SOURCES)) manifests[id] = source.manifest
  return manifests
}

/** The source for one built-in id, or null when this id is a project component. */
export function builtinMotionSource(id: string): MotionComponentSource | null {
  const source = BUILTIN_SOURCES[id]
  return source ? { manifest: source.manifest, code: source.code } : null
}
