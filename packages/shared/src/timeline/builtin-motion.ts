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
  function accentRgba(hex, alpha) {
    const s = String(hex || '#38bdf8').replace('#', '')
    const full = s.length === 3 ? s.split('').map(function (c) { return c + c }).join('') : s
    const n = parseInt(full, 16)
    if (!isFinite(n) || full.length !== 6) return 'rgba(56,189,248,' + alpha + ')'
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')'
  }

  function roundedShape(T, w, h, r) {
    const s = new T.Shape()
    const x = -w / 2, y = -h / 2
    const rr = Math.min(r, w / 2, h / 2)
    s.moveTo(x + rr, y)
    s.lineTo(x + w - rr, y)
    s.quadraticCurveTo(x + w, y, x + w, y + rr)
    s.lineTo(x + w, y + h - rr)
    s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
    s.lineTo(x + rr, y + h)
    s.quadraticCurveTo(x, y + h, x, y + h - rr)
    s.lineTo(x, y + rr)
    s.quadraticCurveTo(x, y, x + rr, y)
    return s
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2)
    ctx.beginPath()
    ctx.moveTo(x + rr, y)
    ctx.lineTo(x + w - rr, y)
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr)
    ctx.lineTo(x + w, y + h - rr)
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
    ctx.lineTo(x + rr, y + h)
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr)
    ctx.lineTo(x, y + rr)
    ctx.quadraticCurveTo(x, y, x + rr, y)
    ctx.closePath()
  }

  function faceTexture(T, text, accent, family, aspect) {
    const cw = 1024
    const ch = Math.round(cw / aspect)
    const canvas = new OffscreenCanvas(cw, ch)
    const ctx = canvas.getContext('2d')
    const pad = Math.round(cw * 0.035)
    const radius = Math.round(cw * 0.075)
    ctx.clearRect(0, 0, cw, ch)

    // frosted glass body: soft white top-left, accent glow bottom-right
    const base = ctx.createLinearGradient(0, 0, cw, ch)
    base.addColorStop(0, 'rgba(255,255,255,0.34)')
    base.addColorStop(0.45, 'rgba(255,255,255,0.10)')
    base.addColorStop(1, 'rgba(255,255,255,0.04)')
    roundRectPath(ctx, pad, pad, cw - pad * 2, ch - pad * 2, radius)
    ctx.fillStyle = base
    ctx.fill()

    ctx.save()
    roundRectPath(ctx, pad, pad, cw - pad * 2, ch - pad * 2, radius)
    ctx.clip()
    const glow = ctx.createRadialGradient(cw * 0.82, ch * 0.86, 10, cw * 0.82, ch * 0.86, cw * 0.78)
    glow.addColorStop(0, accentRgba(accent, 0.62))
    glow.addColorStop(0.55, accentRgba(accent, 0.18))
    glow.addColorStop(1, accentRgba(accent, 0))
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, cw, ch)

    // diagonal glass sheen
    const sheen = ctx.createLinearGradient(cw * 0.1, 0, cw * 0.6, ch)
    sheen.addColorStop(0, 'rgba(255,255,255,0)')
    sheen.addColorStop(0.42, 'rgba(255,255,255,0.20)')
    sheen.addColorStop(0.55, 'rgba(255,255,255,0.03)')
    sheen.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = sheen
    ctx.beginPath()
    ctx.moveTo(cw * 0.16, 0)
    ctx.lineTo(cw * 0.44, 0)
    ctx.lineTo(cw * 0.04, ch)
    ctx.lineTo(cw * -0.24, ch)
    ctx.closePath()
    ctx.fill()
    ctx.restore()

    // glowing rim
    roundRectPath(ctx, pad, pad, cw - pad * 2, ch - pad * 2, radius)
    ctx.lineWidth = Math.max(3, cw * 0.006)
    const rim = ctx.createLinearGradient(0, 0, cw, ch)
    rim.addColorStop(0, 'rgba(255,255,255,0.90)')
    rim.addColorStop(0.45, 'rgba(255,255,255,0.26)')
    rim.addColorStop(0.7, accentRgba(accent, 0.55))
    rim.addColorStop(1, 'rgba(255,255,255,0.70)')
    ctx.strokeStyle = rim
    ctx.stroke()

    // centered title (shrinks to fit)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let fontSize = Math.round(ch * 0.27)
    ctx.font = '700 ' + fontSize + 'px ' + family
    const maxW = cw - pad * 2 - cw * 0.18
    const title = String(text ?? '')
    while (title.length > 1 && ctx.measureText(title).width > maxW && fontSize > 24) {
      fontSize = Math.round(fontSize * 0.92)
      ctx.font = '700 ' + fontSize + 'px ' + family
    }
    ctx.shadowColor = 'rgba(0,0,0,0.32)'
    ctx.shadowBlur = Math.round(fontSize * 0.18)
    ctx.shadowOffsetY = Math.round(fontSize * 0.05)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(title, cw / 2, ch * 0.42)
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0

    // accent underline
    const textW = ctx.measureText(title).width
    const barW = Math.min(cw * 0.26, Math.max(cw * 0.14, textW * 0.45))
    const barH = Math.max(6, Math.round(ch * 0.03))
    roundRectPath(ctx, cw / 2 - barW / 2, ch * 0.64, barW, barH, barH / 2)
    ctx.fillStyle = accent
    ctx.fill()

    // footer dots
    ctx.fillStyle = 'rgba(255,255,255,0.55)'
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath()
      ctx.arc(cw / 2 + i * cw * 0.028, ch * 0.78, Math.max(3, cw * 0.006), 0, Math.PI * 2)
      ctx.fill()
    }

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
      const aspect = host.width / host.height
      // keep the whole card inside the frame for landscape and portrait timelines
      const cameraZ = Math.max(2.7, 3.9 / Math.max(0.2, aspect))
      const camera = new T.PerspectiveCamera(38, aspect, 0.1, 100)
      camera.position.set(0, 0, cameraZ)
      this.scene = scene
      this.camera = camera

      const group = new T.Group()
      scene.add(group)
      this.group = group
      this.disposables = []
      this.fades = []

      const W = 2.2
      const H = 1.35
      const D = 0.12
      const shape = roundedShape(T, W, H, 0.16)
      const geometry = new T.ExtrudeGeometry(shape, {
        depth: D,
        bevelEnabled: true,
        bevelThickness: 0.035,
        bevelSize: 0.035,
        bevelSegments: 3,
        curveSegments: 12,
        steps: 1,
      })
      geometry.translate(0, 0, -D / 2)
      const bodyMaterial = new T.MeshStandardMaterial({
        color: new T.Color(accent),
        emissive: new T.Color(accent),
        emissiveIntensity: 0.22,
        roughness: 0.18,
        metalness: 0.12,
        transparent: true,
        opacity: 0.58,
      })
      const body = new T.Mesh(geometry, bodyMaterial)
      group.add(body)
      this.disposables.push(geometry, bodyMaterial)
      this.fades.push({ material: bodyMaterial, base: 0.58 })

      const texture = faceTexture(T, params.title, accent, this.family, W / H)
      const faceGeometry = new T.PlaneGeometry(W, H)
      const faceMaterial = new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false })
      const face = new T.Mesh(faceGeometry, faceMaterial)
      face.position.z = D / 2 + 0.045
      face.renderOrder = 2
      group.add(face)
      this.disposables.push(texture, faceGeometry, faceMaterial)
      this.fades.push({ material: faceMaterial, base: 1 })

      const backMaterial = faceMaterial.clone()
      backMaterial.map = texture
      const back = new T.Mesh(faceGeometry, backMaterial)
      back.rotation.y = Math.PI
      back.position.z = -(D / 2 + 0.045)
      back.renderOrder = 2
      group.add(back)
      this.disposables.push(backMaterial)
      this.fades.push({ material: backMaterial, base: 1 })

      const key = new T.DirectionalLight(0xffffff, 2.0)
      key.position.set(3, 4, 5)
      scene.add(key)
      const rimLight = new T.DirectionalLight(new T.Color(accent), 1.4)
      rimLight.position.set(-3, -2, 4)
      scene.add(rimLight)
      scene.add(new T.AmbientLight(0xffffff, 0.75))
    },
    renderFrame(time) {
      const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
      const enter = clamp(time / 0.8)
      const ease = 1 - Math.pow(1 - enter, 3)
      const speed = this.params.spin ?? 0.8
      this.group.rotation.y = Math.sin(time * speed) * 0.42 + (1 - ease) * 0.55
      this.group.rotation.x = Math.sin(time * speed * 0.7) * 0.14
      this.group.position.y = Math.sin(time * speed * 0.85) * 0.08
      this.group.scale.setScalar(0.78 + ease * 0.22)
      for (const entry of this.fades ?? []) entry.material.opacity = entry.base * ease
      this.renderer.render(this.scene, this.camera)
    },
    dispose() {
      for (const item of this.disposables ?? []) {
        if (item && typeof item.dispose === 'function') item.dispose()
      }
      this.disposables = []
      this.fades = []
      this.renderer?.dispose?.()
      this.renderer = null
    },
  })
})()
`

const LOWER_THIRD_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'name', label: '姓名', type: 'string', default: '张明' },
    { key: 'role', label: '职位 / 说明', type: 'string', default: '产品设计师' },
    { key: 'accent', label: '主色', type: 'color', default: '#3b82f6' },
  ],
  params: [
    { key: 'width', label: '底板宽度占比', type: 'number', min: 0.25, max: 0.9, step: 0.05, default: 0.46 },
    { key: 'position', label: '位置', type: 'enum', options: ['left', 'center', 'right'], default: 'left' },
  ],
}

const LOWER_THIRD_CODE = `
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
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#3b82f6')
    const name = String(p.name ?? '')
    const role = String(p.role ?? '')
    const panelW = clamp(Number(p.width ?? 0.46)) * W
    const panelH = Math.max(H * 0.13, Math.min(H * 0.17, panelW * 0.24))
    const margin = W * 0.06
    const pos = String(p.position ?? 'left')
    const finalX = pos === 'center' ? (W - panelW) / 2 : pos === 'right' ? W - margin - panelW : margin
    const finalY = H * 0.9 - panelH
    const radius = panelH * 0.16
    const pad = panelH * 0.22
    const barW = Math.max(6, panelW * 0.018)
    const pBar = easeOut(clamp(time / 0.35))
    const pPanel = easeOut(clamp((time - 0.12) / 0.5))
    const pName = easeOut(clamp((time - 0.28) / 0.45))
    const pRole = easeOut(clamp((time - 0.4) / 0.45))
    const offsetX = -(1 - pPanel) * W * 0.1
    ctx.save()
    ctx.translate(offsetX, 0)
    ctx.globalAlpha = pPanel
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = panelH * 0.25
    ctx.shadowOffsetY = panelH * 0.06
    ctx.beginPath()
    const x0 = finalX, y0 = finalY
    ctx.moveTo(x0 + radius, y0)
    ctx.lineTo(x0 + panelW - radius, y0)
    ctx.quadraticCurveTo(x0 + panelW, y0, x0 + panelW, y0 + radius)
    ctx.lineTo(x0 + panelW, y0 + panelH - radius)
    ctx.quadraticCurveTo(x0 + panelW, y0 + panelH, x0 + panelW - radius, y0 + panelH)
    ctx.lineTo(x0 + radius, y0 + panelH)
    ctx.quadraticCurveTo(x0, y0 + panelH, x0, y0 + panelH - radius)
    ctx.lineTo(x0, y0 + radius)
    ctx.quadraticCurveTo(x0, y0, x0 + radius, y0)
    ctx.closePath()
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)'
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0
    ctx.lineWidth = Math.max(1, panelH * 0.012)
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'
    ctx.stroke()
    const barH = (panelH - pad * 2) * pBar
    const barX = finalX + pad + barW / 2
    const barY = finalY + panelH / 2
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.roundRect(barX - barW / 2, barY - barH / 2, barW, barH, barW / 2)
    ctx.fill()
    const textX = finalX + pad + barW + pad * 0.9
    const maxTextW = finalX + panelW - pad - textX
    let nameSize = panelH * 0.34
    ctx.font = '700 ' + Math.round(nameSize) + 'px ' + family
    while (name.length > 1 && ctx.measureText(name).width > maxTextW && nameSize > 12) {
      nameSize = nameSize * 0.94
      ctx.font = '700 ' + Math.round(nameSize) + 'px ' + family
    }
    let roleSize = panelH * 0.23
    ctx.font = Math.round(roleSize) + 'px ' + family
    while (role.length > 1 && ctx.measureText(role).width > maxTextW && roleSize > 10) {
      roleSize = roleSize * 0.94
      ctx.font = Math.round(roleSize) + 'px ' + family
    }
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    const nameY = finalY + panelH * 0.47
    const roleY = finalY + panelH * 0.78
    ctx.globalAlpha = pPanel * pName
    ctx.fillStyle = '#ffffff'
    ctx.font = '700 ' + Math.round(nameSize) + 'px ' + family
    ctx.fillText(name, textX, nameY + (1 - pName) * panelH * 0.1)
    ctx.globalAlpha = pPanel * pRole * 0.78
    ctx.fillStyle = '#e2e8f0'
    ctx.font = Math.round(roleSize) + 'px ' + family
    ctx.fillText(role, textX, roleY + (1 - pRole) * panelH * 0.08)
    ctx.restore()
  },
  dispose() {},
})
`

const COUNT_UP_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'label', label: '说明', type: 'string', default: '累计播放' },
    { key: 'value', label: '目标数值', type: 'number', default: 26888 },
    { key: 'prefix', label: '前缀', type: 'string', default: '' },
    { key: 'suffix', label: '后缀', type: 'string', default: '元' },
    { key: 'accent', label: '主色', type: 'color', default: '#f59e0b' },
  ],
  params: [
    { key: 'duration', label: '滚动时长（秒）', type: 'number', min: 0.2, max: 5, step: 0.1, default: 1.4 },
    { key: 'decimals', label: '小数位', type: 'number', min: 0, max: 2, step: 1, default: 0 },
  ],
}

const COUNT_UP_CODE = `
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
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#f59e0b')
    const duration = Math.max(0.1, Number(p.duration ?? 1.4))
    const decimals = Math.max(0, Math.min(2, Math.round(Number(p.decimals ?? 0))))
    const target = Number(p.value ?? 0)
    const progress = 1 - Math.pow(1 - clamp(time / duration), 4)
    const current = target * progress
    const fmt = function (n) {
      const fixed = Math.abs(n).toFixed(decimals)
      const parts = fixed.split('.')
      let s = parts[0]
      let out = ''
      for (let i = 0; i < s.length; i++) {
        if (i > 0 && (s.length - i) % 3 === 0) out += ','
        out += s[i]
      }
      return (n < 0 ? '-' : '') + out + (parts[1] ? '.' + parts[1] : '')
    }
    const intro = easeOut(clamp(time / 0.35))
    const label = String(p.label ?? '')
    const prefix = String(p.prefix ?? '')
    const suffix = String(p.suffix ?? '')
    const numberText = fmt(current)
    const cy = H * 0.5
    const labelSize = Math.max(14, Math.round(H * 0.052))
    let numberSize = Math.max(28, Math.round(H * 0.19))
    const sideSize = Math.max(16, Math.round(numberSize * 0.42))
    ctx.save()
    ctx.translate(W / 2, cy)
    const scale = 0.92 + 0.08 * intro
    ctx.scale(scale, scale)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.globalAlpha = intro
    if (label) {
      ctx.font = '600 ' + labelSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.78)'
      ctx.fillText(label, 0, -H * 0.19)
    }
    ctx.fillStyle = accent
    const lineW = Math.min(W * 0.16, labelSize * 4) * intro
    const lineH = Math.max(3, Math.round(H * 0.006))
    ctx.globalAlpha = intro
    ctx.beginPath()
    ctx.roundRect(-lineW / 2, -H * 0.135, lineW, lineH, lineH / 2)
    ctx.fill()
    ctx.font = '700 ' + numberSize + 'px ' + family
    let valueW = ctx.measureText(numberText).width
    ctx.font = '700 ' + sideSize + 'px ' + family
    const prefixW = prefix ? ctx.measureText(prefix).width + sideSize * 0.12 : 0
    const suffixW = suffix ? ctx.measureText(suffix).width + sideSize * 0.12 : 0
    const totalW = prefixW + valueW + suffixW
    const maxW = W * 0.86
    if (totalW > maxW) {
      numberSize = Math.max(20, Math.round(numberSize * maxW / totalW))
      ctx.font = '700 ' + numberSize + 'px ' + family
      valueW = ctx.measureText(numberText).width
    }
    let x = -totalW / 2
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    if (prefix) {
      ctx.font = '600 ' + sideSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.82)'
      ctx.fillText(prefix, x, numberSize * 0.06)
      x += prefixW
    }
    ctx.font = '700 ' + numberSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.shadowColor = accent
    ctx.shadowBlur = numberSize * 0.22
    ctx.fillText(numberText, x, 0)
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    x += valueW
    if (suffix) {
      ctx.font = '600 ' + sideSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.82)'
      ctx.fillText(suffix, x, numberSize * 0.06)
    }
    ctx.restore()
  },
  dispose() {},
})
`

const PROGRESS_BAR_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'label', label: '指标名称', type: 'string', default: '目标完成度' },
    { key: 'value', label: '百分比', type: 'number', default: 72 },
    { key: 'accent', label: '主色', type: 'color', default: '#22c55e' },
  ],
  params: [
    { key: 'duration', label: '增长时长（秒）', type: 'number', min: 0.2, max: 5, step: 0.1, default: 1.2 },
    { key: 'showPercent', label: '显示百分比', type: 'boolean', default: true },
  ],
}

const PROGRESS_BAR_CODE = `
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
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#22c55e')
    const pct = clamp(Number(p.value ?? 0) / 100)
    const duration = Math.max(0.1, Number(p.duration ?? 1.2))
    const intro = easeOut(clamp(time / duration))
    const alpha = easeOut(clamp(time / 0.3))
    const barW = W * 0.76
    const barH = Math.max(10, H * 0.032)
    const x0 = (W - barW) / 2
    const y0 = H * 0.54
    const radius = barH / 2
    const labelSize = Math.max(14, Math.round(H * 0.048))
    const label = String(p.label ?? '')
    const showPct = p.showPercent !== false
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'left'
    ctx.font = '600 ' + labelSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.fillText(label, x0, y0 - barH * 1.8)
    if (showPct) {
      ctx.textAlign = 'right'
      ctx.fillStyle = accent
      ctx.fillText(Math.round(pct * 100 * intro) + '%', x0 + barW, y0 - barH * 1.8)
    }
    ctx.beginPath()
    ctx.roundRect(x0, y0, barW, barH, radius)
    ctx.fillStyle = 'rgba(255,255,255,0.16)'
    ctx.fill()
    const fillW = barW * pct * intro
    if (fillW > 1) {
      const r = Math.min(radius, fillW / 2)
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(x0, y0, Math.max(fillW, r * 2), barH, r)
      ctx.clip()
      const grad = ctx.createLinearGradient(x0, y0, x0 + barW, y0)
      grad.addColorStop(0, accent)
      grad.addColorStop(1, 'rgba(255,255,255,0.9)')
      ctx.fillStyle = grad
      ctx.fillRect(x0, y0, fillW, barH)
      ctx.fillStyle = 'rgba(255,255,255,0.32)'
      ctx.fillRect(x0, y0 + barH * 0.14, fillW, barH * 0.22)
      ctx.restore()
    }
    ctx.restore()
  },
  dispose() {},
})
`

const PROMO_BADGE_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'headline', label: '促销语', type: 'string', default: '限时特惠' },
    { key: 'price', label: '价格 / 主文案', type: 'string', default: '¥99' },
    { key: 'accent', label: '主色', type: 'color', default: '#ef4444' },
  ],
  params: [
    { key: 'pulse', label: '呼吸光环', type: 'boolean', default: true },
    { key: 'wobble', label: '摆动角度', type: 'number', min: 0, max: 10, step: 1, default: 3 },
  ],
}

const PROMO_BADGE_CODE = `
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
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    const back = function (t) {
      if (t <= 0) return 0
      if (t >= 1) return 1
      const c1 = 1.70158
      const c3 = c1 + 1
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
    }
    const hexRgb = function (hex) {
      const s = String(hex || '#ef4444').replace('#', '')
      const full = s.length === 3 ? s.split('').map(function (c) { return c + c }).join('') : s
      const n = parseInt(full, 16)
      if (!isFinite(n) || full.length !== 6) return [239, 68, 68]
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    }
    const mix = function (rgb, to, amount) {
      return 'rgb(' + Math.round(rgb[0] + (to - rgb[0]) * amount) + ',' + Math.round(rgb[1] + (to - rgb[1]) * amount) + ',' + Math.round(rgb[2] + (to - rgb[2]) * amount) + ')'
    }
    const rgba = function (rgb, a) { return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + a + ')' }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#ef4444')
    const rgb = hexRgb(accent)
    const headline = String(p.headline ?? '')
    const price = String(p.price ?? '')
    const enter = clamp(time / 0.45)
    const scaleIn = 0.55 + 0.45 * back(enter)
    const wobble = (Number(p.wobble ?? 3) * Math.PI) / 180
    const rotate = enter > 0.6 ? Math.sin(time * 4.2) * wobble * easeOut(clamp((time - 0.6) / 0.5)) : 0
    const cx = W / 2
    const cy = H * 0.36
    const priceSize = Math.max(26, Math.round(H * 0.105))
    const headSize = Math.max(13, Math.round(H * 0.042))
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(rotate)
    ctx.scale(scaleIn, scaleIn)
    ctx.globalAlpha = easeOut(clamp(time / 0.3))
    ctx.font = '700 ' + priceSize + 'px ' + family
    const priceW = ctx.measureText(price).width
    ctx.font = '600 ' + headSize + 'px ' + family
    const headW = headline ? ctx.measureText(headline).width : 0
    const badgeW = Math.max(W * 0.36, Math.max(priceW, headW) + H * 0.12)
    const badgeH = H * 0.19
    const radius = badgeH * 0.24
    if (p.pulse !== false && time > 0.4) {
      const cycle = ((time - 0.4) % 1.4) / 1.4
      const grow = badgeH * 0.22 * cycle
      ctx.save()
      ctx.globalAlpha = (1 - cycle) * 0.55 * easeOut(clamp((time - 0.4) / 0.4))
      ctx.lineWidth = Math.max(2, badgeH * 0.03)
      ctx.strokeStyle = rgba(rgb, 1)
      ctx.beginPath()
      ctx.roundRect(-badgeW / 2 - grow, -badgeH / 2 - grow, badgeW + grow * 2, badgeH + grow * 2, radius + grow)
      ctx.stroke()
      ctx.restore()
    }
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = badgeH * 0.22
    ctx.shadowOffsetY = badgeH * 0.06
    const grad = ctx.createLinearGradient(-badgeW / 2, -badgeH / 2, badgeW / 2, badgeH / 2)
    grad.addColorStop(0, mix(rgb, 255, 0.18))
    grad.addColorStop(1, mix(rgb, 0, 0.22))
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.roundRect(-badgeW / 2, -badgeH / 2, badgeW, badgeH, radius)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0
    ctx.lineWidth = Math.max(1.5, badgeH * 0.018)
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (headline) {
      ctx.font = '600 ' + headSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.92)'
      ctx.fillText(headline, 0, -badgeH * 0.24)
    }
    ctx.font = '700 ' + priceSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.fillText(price, 0, badgeH * (headline ? 0.15 : 0.02))
    const sparkPhase = time * 2.4
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.5
      const dist = Math.max(badgeW, badgeH) * (0.62 + 0.06 * Math.sin(sparkPhase + i))
      const sx = Math.cos(ang) * dist
      const sy = Math.sin(ang) * dist * 0.55
      const tw = 0.45 + 0.55 * Math.abs(Math.sin(sparkPhase + i * 1.7))
      ctx.fillStyle = 'rgba(255,255,255,' + (0.55 * tw).toFixed(3) + ')'
      const sr = Math.max(2, H * 0.008) * (0.7 + 0.5 * tw)
      ctx.beginPath()
      ctx.arc(sx, sy, sr, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  },
  dispose() {},
})
`

const COUNTDOWN_RING_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 10,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'label', label: '标题', type: 'string', default: '限时倒计时' },
    { key: 'seconds', label: '倒计时秒数', type: 'number', default: 10 },
    { key: 'unit', label: '单位', type: 'string', default: '秒' },
    { key: 'accent', label: '主色', type: 'color', default: '#ef4444' },
  ],
  params: [],
}

const COUNTDOWN_RING_CODE = `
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
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#ef4444')
    const total = Math.max(0.1, Number(p.seconds ?? 10))
    const unit = String(p.unit ?? '秒')
    const label = String(p.label ?? '')
    const progress = clamp(time / total)
    const remaining = Math.max(0, total - time)
    const shown = remaining > 0.001 ? Math.ceil(remaining) : 0
    const cx = W / 2
    const cy = H * 0.45
    const R = Math.min(W, H) * 0.17
    const lw = R * 0.16
    const intro = easeOut(clamp(time / 0.4))
    const urgent = remaining <= 3 && remaining > 0 ? 0.03 * Math.sin(time * 12) : 0
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(1 + urgent, 1 + urgent)
    ctx.globalAlpha = intro
    ctx.lineWidth = lw
    ctx.lineCap = 'round'
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'
    ctx.beginPath()
    ctx.arc(0, 0, R, 0, Math.PI * 2)
    ctx.stroke()
    const remainFrac = 1 - progress
    if (remainFrac > 0.001) {
      ctx.strokeStyle = accent
      ctx.shadowColor = accent
      ctx.shadowBlur = R * 0.18
      ctx.beginPath()
      ctx.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * remainFrac)
      ctx.stroke()
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const numSize = Math.max(24, Math.round(R * 0.86))
    ctx.font = '700 ' + numSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.fillText(String(shown), 0, -R * 0.04)
    if (unit) {
      const unitSize = Math.max(12, Math.round(R * 0.22))
      ctx.font = '600 ' + unitSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.72)'
      ctx.fillText(unit, 0, R * 0.42)
    }
    ctx.restore()
    if (label) {
      ctx.save()
      ctx.globalAlpha = intro
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const labelSize = Math.max(14, Math.round(H * 0.048))
      ctx.font = '600 ' + labelSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.85)'
      ctx.fillText(label, cx, cy + R + lw * 0.5 + labelSize * 1.2)
      ctx.restore()
    }
  },
  dispose() {},
})
`

const CONFETTI_BURST_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'title', label: '主文案', type: 'string', default: '恭喜' },
    { key: 'accent', label: '主色', type: 'color', default: '#f59e0b' },
  ],
  params: [
    { key: 'count', label: '彩纸数量', type: 'number', min: 20, max: 120, step: 10, default: 60 },
  ],
}

const CONFETTI_BURST_CODE = `
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    this.particles = []
    const count = Math.max(10, Math.min(160, Math.round(Number(params.count ?? 60))))
    const hash = function (n) {
      let x = Math.imul((n + 1) >>> 0, 2654435761) >>> 0
      x ^= x >>> 16
      x = Math.imul(x, 2246822519) >>> 0
      x ^= x >>> 13
      x = Math.imul(x, 3266489917) >>> 0
      x ^= x >>> 16
      return (x >>> 0) / 4294967296
    }
    for (let i = 0; i < count; i++) {
      const base = i * 7
      const angle = -Math.PI / 2 + (hash(base) - 0.5) * Math.PI * 1.6
      const speed = 0.18 + hash(base + 1) * 0.42
      this.particles.push({
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 0.6 + hash(base + 2) * 0.9,
        spin: (hash(base + 3) - 0.5) * 10,
        rot: hash(base + 4) * Math.PI * 2,
        color: Math.floor(hash(base + 5) * 7),
        round: hash(base + 6) > 0.65,
        delay: hash(base + 2) * 0.12,
      })
    }
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    const back = function (t) {
      if (t <= 0) return 0
      if (t >= 1) return 1
      const c1 = 1.70158
      const c3 = c1 + 1
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
    }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#f59e0b')
    const palette = [accent, '#fde047', '#fb7185', '#38bdf8', '#a78bfa', '#34d399', '#ffffff']
    const title = String(p.title ?? '')
    const cx = W / 2
    const cy = H * 0.45
    const pop = clamp(time / 0.5)
    if (title) {
      const titleSize = Math.max(24, Math.round(H * 0.12))
      ctx.save()
      ctx.translate(cx, cy)
      const s = 0.6 + 0.4 * back(pop)
      ctx.scale(s, s)
      ctx.globalAlpha = easeOut(clamp(time / 0.25))
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '700 ' + titleSize + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.shadowColor = accent
      ctx.shadowBlur = titleSize * 0.35
      ctx.fillText(title, 0, 0)
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      ctx.restore()
    }
    const life = 2.6
    if (time > life + 0.2) return
    const fade = 1 - clamp((time - 1.9) / 0.8)
    if (fade <= 0) return
    const unit = Math.min(W, H)
    const g = unit * 0.55
    ctx.save()
    ctx.globalAlpha = fade
    for (const part of this.particles) {
      const t = time - part.delay
      if (t <= 0) continue
      const ox = cx
      const oy = cy + H * 0.02
      const x = ox + part.vx * unit * t
      const y = oy + part.vy * unit * t + 0.5 * g * t * t
      if (y > H * 1.15 || x < -W * 0.2 || x > W * 1.2) continue
      const size = Math.max(4, unit * 0.016 * part.size)
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(part.rot + part.spin * t)
      ctx.fillStyle = palette[part.color % palette.length]
      if (part.round) {
        ctx.beginPath()
        ctx.arc(0, 0, size * 0.5, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.fillRect(-size * 0.5, -size * 0.28, size, size * 0.56)
      }
      ctx.restore()
    }
    ctx.restore()
  },
  dispose() {},
})
`

const KARAOKE_CAPTION_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'text', label: '字幕文本', type: 'multiline', default: '轻一点，快一点，让创作更简单' },
    { key: 'accent', label: '高亮色', type: 'color', default: '#fde047' },
    { key: 'highlightColor', label: '高亮上的文字色', type: 'color', default: '#111827' },
  ],
  params: [
    { key: 'duration', label: '总时长（秒）', type: 'number', min: 0.5, max: 60, step: 0.1, default: 4 },
    { key: 'mode', label: '高亮方式', type: 'enum', options: ['box', 'color', 'pop'], default: 'box' },
    { key: 'maxWidth', label: '行宽占比', type: 'number', min: 0.3, max: 0.95, step: 0.05, default: 0.82 },
  ],
}

const KARAOKE_CAPTION_CODE = `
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
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    ctx.clearRect(0, 0, W, H)
    const text = String(p.text ?? '').split('\\n').join(' ').trim()
    if (!text) return
    const accent = String(p.accent ?? '#fde047')
    const activeText = String(p.highlightColor ?? '#111827')
    const duration = Math.max(0.2, Number(p.duration ?? 4))
    const mode = String(p.mode ?? 'box')
    const maxW = W * clamp(Number(p.maxWidth ?? 0.82))
    const isWordChar = function (code) {
      return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 95 || code === 39 || code === 45
    }
    const tokens = []
    let i = 0
    while (i < text.length) {
      const code = text.charCodeAt(i)
      if (code === 32 || code === 9) {
        tokens.push({ text: ' ', space: true, weight: 0.35 })
        i += 1
        continue
      }
      if (isWordChar(code)) {
        let j = i + 1
        while (j < text.length && isWordChar(text.charCodeAt(j))) j += 1
        const word = text.slice(i, j)
        tokens.push({ text: word, space: false, weight: Math.max(1, word.length * 0.55) })
        i = j
        continue
      }
      tokens.push({ text: text[i], space: false, weight: code >= 0x2e80 ? 1 : 0.4 })
      i += 1
    }
    let size = Math.max(18, Math.round(H * 0.062))
    let lines = []
    for (let attempt = 0; attempt < 14; attempt++) {
      ctx.font = '700 ' + size + 'px ' + family
      lines = [[]]
      let lineW = 0
      for (const tok of tokens) {
        if (tok.space && lines[lines.length - 1].length === 0) continue
        tok.width = ctx.measureText(tok.text).width
        const isPunct = !tok.space && tok.text.length === 1 && '，。！？、；：,.!?;:）)]】》”’.'.indexOf(tok.text) >= 0
        if (!tok.space && lineW > 0 && lineW + tok.width > maxW && !isPunct && lines[lines.length - 1].length > 0) {
          lines.push([])
          lineW = 0
        }
        if (tok.space && lineW === 0) continue
        lines[lines.length - 1].push(tok)
        lineW += tok.width
      }
      lines = lines.filter(function (line) { return line.length > 0 })
      if (lines.length <= 2 || size <= Math.max(16, H * 0.036)) break
      size = Math.round(size * 0.92)
    }
    if (lines.length === 0) return
    let totalWeight = 0
    for (const tok of tokens) totalWeight += tok.weight
    const totalDur = duration * 0.94
    let cursor = 0
    for (const tok of tokens) {
      tok.t0 = totalWeight > 0 ? cursor / totalWeight * totalDur : 0
      cursor += tok.weight
      tok.t1 = totalWeight > 0 ? cursor / totalWeight * totalDur : totalDur
    }
    const lineH = size * 1.38
    const blockH = lines.length * lineH
    const top = H * 0.9 - blockH
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li]
      let lineW = 0
      for (const tok of line) lineW += tok.width
      let x = (W - lineW) / 2
      const cy = top + li * lineH + lineH / 2
      for (const tok of line) {
        const w = tok.width
        if (tok.space) {
          x += w
          continue
        }
        const past = time >= tok.t1
        const active = time >= tok.t0 && time < tok.t1
        const boxed = active && mode === 'box'
        const pop = active && mode === 'pop'
        const span = Math.max(0.01, tok.t1 - tok.t0)
        const local = clamp((time - tok.t0) / span)
        const alpha = active || past ? 1 : 0.42
        const color = boxed ? activeText : active ? accent : past ? '#ffffff' : 'rgba(255,255,255,0.82)'
        ctx.save()
        ctx.globalAlpha = alpha
        if (boxed) {
          const padX = size * 0.16
          const padY = size * 0.12
          ctx.fillStyle = accent
          ctx.beginPath()
          ctx.roundRect(x - padX, cy - size * 0.56 - padY, w + padX * 2, size * 1.12 + padY * 2, size * 0.24)
          ctx.fill()
        }
        ctx.fillStyle = color
        ctx.font = '700 ' + size + 'px ' + family
        if (!boxed) {
          ctx.shadowColor = 'rgba(0,0,0,0.6)'
          ctx.shadowBlur = size * 0.22
          ctx.shadowOffsetY = size * 0.05
        }
        if (pop) {
          const sc = 1 + 0.16 * Math.sin(local * Math.PI)
          ctx.translate(x + w / 2, cy)
          ctx.scale(sc, sc)
          ctx.fillText(tok.text, -w / 2, 0)
        } else {
          ctx.fillText(tok.text, x, cy)
        }
        ctx.restore()
        x += w
      }
    }
  },
  dispose() {},
})
`

const BAR_CHART_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'title', label: '标题', type: 'string', default: '季度销量' },
    { key: 'data', label: '数据（每行 标签|数值）', type: 'multiline', default: '一季度|128\n二季度|186\n三季度|242\n四季度|310' },
    { key: 'unit', label: '单位', type: 'string', default: '' },
    { key: 'accent', label: '主色', type: 'color', default: '#38bdf8' },
  ],
  params: [
    { key: 'duration', label: '增长时长（秒）', type: 'number', min: 0.3, max: 10, step: 0.1, default: 1.6 },
    { key: 'showValues', label: '显示数值', type: 'boolean', default: true },
  ],
}

const BAR_CHART_CODE = `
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
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#38bdf8')
    const unit = String(p.unit ?? '')
    const duration = Math.max(0.2, Number(p.duration ?? 1.6))
    const showValues = p.showValues !== false
    const toNum = function (raw) {
      let s = ''
      const str = String(raw ?? '')
      for (let i = 0; i < str.length; i++) {
        const c = str[i]
        if ((c >= '0' && c <= '9') || c === '.' || c === '-') s += c
      }
      const n = Number(s)
      return isFinite(n) ? n : 0
    }
    const rows = []
    const lines = String(p.data ?? '').split('\\n')
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const sep = trimmed.indexOf('|')
      const label = sep >= 0 ? trimmed.slice(0, sep).trim() : ''
      const value = Math.max(0, sep >= 0 ? toNum(trimmed.slice(sep + 1)) : toNum(trimmed))
      rows.push({ label: label, value: value })
      if (rows.length >= 10) break
    }
    if (rows.length === 0) return
    let maxVal = 0
    for (const r of rows) maxVal = Math.max(maxVal, r.value)
    if (maxVal <= 0) maxVal = 1
    const title = String(p.title ?? '')
    const alphaIn = easeOut(clamp(time / 0.35))
    ctx.save()
    ctx.globalAlpha = alphaIn
    if (title) {
      const titleSize = Math.max(18, Math.round(H * 0.058))
      ctx.fillStyle = accent
      ctx.fillRect(W * 0.1, H * 0.135, Math.max(4, titleSize * 0.16), titleSize * 0.86)
      ctx.font = '700 ' + titleSize + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(title, W * 0.1 + titleSize * 0.45, H * 0.18)
    }
    const x0 = W * 0.11
    const x1 = W * 0.89
    const yTop = H * 0.31
    const yBot = H * 0.79
    const chartW = x1 - x0
    const chartH = yBot - yTop
    ctx.lineWidth = Math.max(1, H * 0.0018)
    for (let g = 0; g <= 4; g++) {
      const gy = yTop + chartH * g / 4
      ctx.strokeStyle = g === 4 ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.1)'
      ctx.beginPath()
      ctx.moveTo(x0, gy)
      ctx.lineTo(x1, gy)
      ctx.stroke()
    }
    const n = rows.length
    const slot = chartW / n
    const barW = Math.min(slot * 0.56, chartW * 0.16)
    const labelSize = Math.max(11, Math.round(H * 0.034))
    const valueSize = Math.max(12, Math.round(H * 0.04))
    ctx.textAlign = 'center'
    for (let i = 0; i < n; i++) {
      const row = rows[i]
      const delay = i * 0.07
      const prog = easeOut(clamp((time - delay) / duration))
      const cx = x0 + slot * (i + 0.5)
      const fullH = chartH * 0.92 * (row.value / maxVal)
      const barH = Math.max(0, fullH * prog)
      const bx = cx - barW / 2
      const by = yBot - barH
      if (barH > 1) {
        const grad = ctx.createLinearGradient(0, by, 0, yBot)
        grad.addColorStop(0, accent)
        grad.addColorStop(1, 'rgba(255,255,255,0.18)')
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.roundRect(bx, by, barW, barH, Math.min(barW * 0.18, 10))
        ctx.fill()
        ctx.fillStyle = 'rgba(255,255,255,0.28)'
        ctx.beginPath()
        ctx.roundRect(bx, by, barW, Math.min(barH, barW * 0.12), Math.min(barW * 0.06, 6))
        ctx.fill()
      }
      if (showValues) {
        ctx.font = '700 ' + valueSize + 'px ' + family
        ctx.fillStyle = '#ffffff'
        ctx.textBaseline = 'bottom'
        ctx.globalAlpha = alphaIn * clamp(prog * 1.5)
        const shown = Math.round(row.value * prog)
        ctx.fillText(String(shown) + unit, cx, by - valueSize * 0.25)
        ctx.globalAlpha = alphaIn
      }
      if (row.label) {
        let ls = labelSize
        ctx.font = '500 ' + ls + 'px ' + family
        while (ls > 9 && ctx.measureText(row.label).width > slot * 0.92) {
          ls = Math.round(ls * 0.92)
          ctx.font = '500 ' + ls + 'px ' + family
        }
        ctx.fillStyle = 'rgba(255,255,255,0.75)'
        ctx.textBaseline = 'top'
        ctx.fillText(row.label, cx, yBot + H * 0.018)
      }
    }
    ctx.restore()
  },
  dispose() {},
})
`

const RANKING_LIST_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'title', label: '标题', type: 'string', default: 'TOP 榜单' },
    { key: 'items', label: '条目（每行 名称|数值 或 图片|名称|数值）', type: 'multiline', default: '星际漫游|9.6\n长夜将明|9.2\n海岸线|8.9\n风起时|8.5' },
    { key: 'unit', label: '数值后缀', type: 'string', default: '分' },
    { key: 'accent', label: '主色', type: 'color', default: '#f59e0b' },
  ],
  params: [
    { key: 'duration', label: '入场时长（秒）', type: 'number', min: 0.3, max: 8, step: 0.1, default: 1.4 },
    { key: 'showBars', label: '显示数值条', type: 'boolean', default: true },
  ],
}

const RANKING_LIST_CODE = `
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    const toNum0 = function (raw) {
      let s = ''
      const str = String(raw ?? '')
      for (let i = 0; i < str.length; i++) {
        const c = str[i]
        if ((c >= '0' && c <= '9') || c === '.' || c === '-') s += c
      }
      const n = Number(s)
      return isFinite(n) ? n : 0
    }
    const rows = []
    const lines = String(params.items ?? '').split(String.fromCharCode(10))
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const parts = trimmed.split('|')
      let label = trimmed
      let valueRaw = trimmed
      let imageRef = ''
      if (parts.length >= 3) {
        imageRef = parts[0].trim()
        label = parts[1].trim()
        valueRaw = parts.slice(2).join('|')
      } else if (parts.length === 2) {
        label = parts[0].trim()
        valueRaw = parts[1]
      }
      rows.push({ label: label, value: toNum0(valueRaw), imageRef: imageRef })
      if (rows.length >= 8) break
    }
    this.rows = rows
    this.thumbs = []
    for (let i = 0; i < rows.length; i++) {
      let img = null
      const ref = rows[i].imageRef
      if (ref && typeof host.loadImage === 'function') {
        try { img = await host.loadImage(ref) } catch (_) { img = null }
      }
      this.thumbs.push(img)
    }
  },
  dispose() {
    for (const img of this.thumbs ?? []) {
      if (img && typeof img.close === 'function') img.close()
    }
    this.thumbs = []
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#f59e0b')
    const unit = String(p.unit ?? '')
    const duration = Math.max(0.2, Number(p.duration ?? 1.4))
    const showBars = p.showBars !== false
    const rows = this.rows || []
    if (rows.length === 0) return
    let maxVal = 0
    for (const r of rows) maxVal = Math.max(maxVal, r.value)
    if (maxVal <= 0) maxVal = 1
    const title = String(p.title ?? '')
    const alphaIn = easeOut(clamp(time / 0.3))
    ctx.save()
    ctx.globalAlpha = alphaIn
    if (title) {
      const titleSize = Math.max(18, Math.round(H * 0.06))
      ctx.font = '800 ' + titleSize + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(title, W * 0.1, H * 0.15)
      ctx.fillStyle = accent
      ctx.fillRect(W * 0.1, H * 0.15 + titleSize * 0.62, titleSize * 2.2, Math.max(3, titleSize * 0.12))
    }
    const listTop = H * 0.25
    const listBottom = H * 0.88
    const n = rows.length
    const rowSlot = Math.min(H * 0.125, (listBottom - listTop) / n)
    const rowH = rowSlot * 0.8
    const listW = W * 0.8
    const left = (W - listW) / 2
    const badge = rowH * 0.56
    const nameSize = Math.max(12, Math.round(Math.min(H * 0.046, rowH * 0.36)))
    const valueSize = Math.max(12, Math.round(Math.min(H * 0.05, rowH * 0.4)))
    for (let i = 0; i < n; i++) {
      const row = rows[i]
      const delay = i * 0.11
      const prog = easeOut(clamp((time - delay) / 0.55))
      if (prog <= 0) continue
      const y = listTop + i * rowSlot + (rowSlot - rowH) / 2
      const offsetX = (1 - prog) * W * 0.1
      ctx.save()
      ctx.globalAlpha = alphaIn * prog
      ctx.translate(offsetX, 0)
      ctx.fillStyle = 'rgba(255,255,255,0.07)'
      ctx.beginPath()
      ctx.roundRect(left, y, listW, rowH, rowH * 0.22)
      ctx.fill()
      ctx.lineWidth = Math.max(1, rowH * 0.015)
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'
      ctx.stroke()
      const bx = left + rowH * 0.22
      const by = y + (rowH - badge) / 2
      ctx.fillStyle = i < 3 ? accent : 'rgba(255,255,255,0.16)'
      ctx.beginPath()
      ctx.roundRect(bx, by, badge, badge, badge * 0.28)
      ctx.fill()
      const badgeSize = Math.round(badge * 0.56)
      ctx.font = '800 ' + badgeSize + 'px ' + family
      ctx.fillStyle = i < 3 ? '#111827' : 'rgba(255,255,255,0.85)'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(i + 1), bx + badge / 2, by + badge / 2)
      const thumb = this.thumbs ? this.thumbs[i] : null
      const thumbSize = rowH * 0.62
      let nextX = bx + badge + rowH * 0.22
      if (row.imageRef || thumb) {
        const tx = bx + badge + rowH * 0.16
        const ty = y + (rowH - thumbSize) / 2
        ctx.save()
        ctx.beginPath()
        ctx.roundRect(tx, ty, thumbSize, thumbSize, thumbSize * 0.18)
        ctx.clip()
        if (thumb) {
          const tfit = Math.max(thumbSize / thumb.width, thumbSize / thumb.height)
          const tdw = thumb.width * tfit
          const tdh = thumb.height * tfit
          ctx.drawImage(thumb, tx + (thumbSize - tdw) / 2, ty + (thumbSize - tdh) / 2, tdw, tdh)
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.14)'
          ctx.fillRect(tx, ty, thumbSize, thumbSize)
        }
        ctx.restore()
        ctx.lineWidth = Math.max(1, rowH * 0.02)
        ctx.strokeStyle = 'rgba(255,255,255,0.2)'
        ctx.beginPath()
        ctx.roundRect(tx, ty, thumbSize, thumbSize, thumbSize * 0.18)
        ctx.stroke()
        nextX = tx + thumbSize + rowH * 0.2
      }
      const textX = nextX
      const rightX = left + listW - rowH * 0.22
      const valueText = Number.isInteger(row.value) ? String(row.value) + unit : row.value.toFixed(1) + unit
      ctx.font = '700 ' + valueSize + 'px ' + family
      ctx.textAlign = 'right'
      ctx.fillStyle = accent
      const valueW = ctx.measureText(valueText).width
      ctx.fillText(valueText, rightX, y + rowH * 0.36)
      const nameMaxW = Math.max(40, rightX - valueW - textX - rowH * 0.12)
      let ns = nameSize
      ctx.font = '700 ' + ns + 'px ' + family
      while (ns > 10 && ctx.measureText(row.label).width > nameMaxW) {
        ns = Math.round(ns * 0.93)
        ctx.font = '700 ' + ns + 'px ' + family
      }
      ctx.textAlign = 'left'
      ctx.fillStyle = '#ffffff'
      ctx.fillText(row.label, textX, y + rowH * 0.36)
      if (showBars) {
        const barX = textX
        const barY = y + rowH * 0.72
        const barW = rightX - textX
        const barH = Math.max(4, rowH * 0.09)
        ctx.fillStyle = 'rgba(255,255,255,0.12)'
        ctx.beginPath()
        ctx.roundRect(barX, barY, barW, barH, barH / 2)
        ctx.fill()
        const fillW = barW * (row.value / maxVal) * prog
        if (fillW > 1) {
          const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0)
          grad.addColorStop(0, accent)
          grad.addColorStop(1, 'rgba(255,255,255,0.9)')
          ctx.fillStyle = grad
          ctx.beginPath()
          ctx.roundRect(barX, barY, Math.max(fillW, barH), barH, barH / 2)
          ctx.fill()
        }
      }
      ctx.restore()
    }
    ctx.restore()
  },
  dispose() {},
})
`

const LINE_CHART_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'title', label: '标题', type: 'string', default: '增长趋势' },
    { key: 'data', label: '数据（每行 标签|数值）', type: 'multiline', default: '1月|120\n2月|168\n3月|210\n4月|255\n5月|310\n6月|362' },
    { key: 'unit', label: '单位', type: 'string', default: '' },
    { key: 'accent', label: '主色', type: 'color', default: '#22c55e' },
  ],
  params: [
    { key: 'duration', label: '绘制时长（秒）', type: 'number', min: 0.3, max: 10, step: 0.1, default: 1.8 },
    { key: 'area', label: '填充区域', type: 'boolean', default: true },
  ],
}

const LINE_CHART_CODE = `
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
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#22c55e')
    const unit = String(p.unit ?? '')
    const duration = Math.max(0.2, Number(p.duration ?? 1.8))
    const showArea = p.area !== false
    const toNum = function (raw) {
      let s = ''
      const str = String(raw ?? '')
      for (let i = 0; i < str.length; i++) {
        const c = str[i]
        if ((c >= '0' && c <= '9') || c === '.' || c === '-') s += c
      }
      const n = Number(s)
      return isFinite(n) ? n : 0
    }
    const rows = []
    const lines = String(p.data ?? '').split('\\n')
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const sep = trimmed.indexOf('|')
      const label = sep >= 0 ? trimmed.slice(0, sep).trim() : ''
      const value = sep >= 0 ? toNum(trimmed.slice(sep + 1)) : toNum(trimmed)
      rows.push({ label: label, value: value })
      if (rows.length >= 12) break
    }
    if (rows.length === 0) return
    if (rows.length === 1) rows.push({ label: '', value: rows[0].value })
    let maxVal = 0
    for (const r of rows) maxVal = Math.max(maxVal, r.value)
    if (maxVal <= 0) maxVal = 1
    maxVal = maxVal * 1.12
    const title = String(p.title ?? '')
    const alphaIn = easeOut(clamp(time / 0.35))
    ctx.save()
    ctx.globalAlpha = alphaIn
    if (title) {
      const titleSize = Math.max(18, Math.round(H * 0.058))
      ctx.fillStyle = accent
      ctx.fillRect(W * 0.1, H * 0.135, Math.max(4, titleSize * 0.16), titleSize * 0.86)
      ctx.font = '700 ' + titleSize + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(title, W * 0.1 + titleSize * 0.45, H * 0.18)
    }
    const x0 = W * 0.11
    const x1 = W * 0.89
    const yTop = H * 0.31
    const yBot = H * 0.79
    ctx.lineWidth = Math.max(1, H * 0.0018)
    for (let g = 0; g <= 4; g++) {
      const gy = yTop + (yBot - yTop) * g / 4
      ctx.strokeStyle = g === 4 ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.1)'
      ctx.beginPath()
      ctx.moveTo(x0, gy)
      ctx.lineTo(x1, gy)
      ctx.stroke()
    }
    const n = rows.length
    const pts = []
    for (let i = 0; i < n; i++) {
      pts.push({
        x: x0 + (x1 - x0) * (i / (n - 1)),
        y: yBot - (yBot - yTop) * (rows[i].value / maxVal)
      })
    }
    const prog = easeOut(clamp(time / duration))
    const drawn = prog * (n - 1)
    const segIndex = Math.min(n - 2, Math.floor(drawn))
    const segFrac = Math.min(1, drawn - segIndex)
    const partial = []
    for (let i = 0; i <= segIndex; i++) partial.push(pts[i])
    const a = pts[segIndex]
    const b = pts[Math.min(n - 1, segIndex + 1)]
    const tip = { x: a.x + (b.x - a.x) * segFrac, y: a.y + (b.y - a.y) * segFrac }
    if (prog > 0 && (partial.length === 0 || partial[partial.length - 1].x < tip.x || partial[partial.length - 1].y !== tip.y)) partial.push(tip)
    if (showArea && prog > 0.002) {
      ctx.beginPath()
      ctx.moveTo(partial[0].x, yBot)
      for (const pt of partial) ctx.lineTo(pt.x, pt.y)
      ctx.lineTo(tip.x, yBot)
      ctx.closePath()
      const grad = ctx.createLinearGradient(0, yTop, 0, yBot)
      grad.addColorStop(0, accent)
      grad.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.save()
      ctx.globalAlpha = alphaIn * 0.35
      ctx.fillStyle = grad
      ctx.fill()
      ctx.restore()
    }
    if (prog > 0.002) {
      ctx.save()
      ctx.strokeStyle = accent
      ctx.lineWidth = Math.max(3, H * 0.007)
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.shadowColor = accent
      ctx.shadowBlur = H * 0.018
      ctx.beginPath()
      ctx.moveTo(partial[0].x, partial[0].y)
      for (let i = 1; i < partial.length; i++) ctx.lineTo(partial[i].x, partial[i].y)
      ctx.stroke()
      ctx.restore()
    }
    const labelSize = Math.max(11, Math.round(H * 0.032))
    const valueSize = Math.max(12, Math.round(H * 0.038))
    for (let i = 0; i < n; i++) {
      const pt = pts[i]
      const reached = drawn >= i - 0.001
      if (reached) {
        ctx.fillStyle = '#ffffff'
        ctx.strokeStyle = accent
        ctx.lineWidth = Math.max(2, H * 0.004)
        ctx.beginPath()
        ctx.arc(pt.x, pt.y, Math.max(4, H * 0.013), 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        const pTarget = i / (n - 1)
        const tReach = duration * (1 - Math.pow(1 - pTarget, 1 / 3))
        const vAlpha = easeOut(clamp((time - tReach) / 0.3))
        ctx.save()
        ctx.globalAlpha = alphaIn * vAlpha
        ctx.font = '700 ' + valueSize + 'px ' + family
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'bottom'
        const valText = (Number.isInteger(rows[i].value) ? String(rows[i].value) : rows[i].value.toFixed(1)) + unit
        ctx.fillText(valText, pt.x, pt.y - valueSize * 0.55)
        ctx.restore()
      }
      if (rows[i].label) {
        let ls = labelSize
        ctx.font = '500 ' + ls + 'px ' + family
        const slotW = (x1 - x0) / Math.max(1, n - 1)
        while (ls > 9 && ctx.measureText(rows[i].label).width > slotW * 0.92) {
          ls = Math.round(ls * 0.92)
          ctx.font = '500 ' + ls + 'px ' + family
        }
        ctx.fillStyle = 'rgba(255,255,255,0.72)'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'top'
        ctx.fillText(rows[i].label, pt.x, yBot + H * 0.02)
      }
    }
    if (prog > 0.02 && prog < 1) {
      const pulse = 1 + 0.5 * Math.sin(time * 10)
      ctx.fillStyle = accent
      ctx.globalAlpha = alphaIn * 0.35 * (1 - prog * 0.5)
      ctx.beginPath()
      ctx.arc(tip.x, tip.y, Math.max(5, H * 0.016) * (1 + 0.25 * pulse), 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = alphaIn
    }
    ctx.restore()
  },
  dispose() {},
})
`

const CHAT_BUBBLE_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 5,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'prompt', label: '用户消息', type: 'multiline', default: '帮我把这段口播剪成 30 秒短视频' },
    { key: 'answer', label: 'AI 回复', type: 'multiline', default: '好的，已按节奏剪成 3 个镜头，并加上字幕与配乐。' },
    { key: 'userName', label: '用户名称', type: 'string', default: '我' },
    { key: 'aiName', label: 'AI 名称', type: 'string', default: 'Vivat' },
    { key: 'accent', label: '主色', type: 'color', default: '#6366f1' },
  ],
  params: [
    { key: 'duration', label: '总时长（秒）', type: 'number', min: 1, max: 30, step: 0.5, default: 4.5 },
    { key: 'typing', label: '打字机效果', type: 'boolean', default: true },
  ],
}

const CHAT_BUBBLE_CODE = `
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
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#6366f1')
    const prompt = String(p.prompt ?? '').trim()
    const answer = String(p.answer ?? '').trim()
    const userName = String(p.userName ?? '')
    const aiName = String(p.aiName ?? '')
    const duration = Math.max(1, Number(p.duration ?? 4.5))
    const useTyping = p.typing !== false
    const contentMaxW = W * 0.76
    const leftX = W / 2 - contentMaxW / 2
    const rightX = W / 2 + contentMaxW / 2
    const isWordChar = function (code) {
      return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 95 || code === 39 || code === 45
    }
    const tokenize = function (text) {
      const out = []
      let i = 0
      while (i < text.length) {
        const code = text.charCodeAt(i)
        if (text[i] === '\\n') { out.push({ text: '\\n', newline: true }); i += 1; continue }
        if (code === 32 || code === 9) { out.push({ text: ' ' }); i += 1; continue }
        if (isWordChar(code)) {
          let j = i + 1
          while (j < text.length && isWordChar(text.charCodeAt(j))) j += 1
          out.push({ text: text.slice(i, j) })
          i = j
          continue
        }
        out.push({ text: text[i] })
        i += 1
      }
      return out
    }
    let fontSize = Math.max(15, Math.round(H * 0.042))
    let layout = null
    for (let attempt = 0; attempt < 6; attempt++) {
      ctx.font = '500 ' + fontSize + 'px ' + family
      const maxTextW = contentMaxW * 0.82 - fontSize * 1.7
      const lineH = fontSize * 1.45
      const padX = fontSize * 0.85
      const padY = fontSize * 0.62
      const wrap = function (text) {
        const lines = []
        let cur = ''
        for (const tok of tokenize(text)) {
          if (tok.newline) { lines.push(cur); cur = ''; continue }
          const next = cur + tok.text
          if (cur && ctx.measureText(next).width > maxTextW) {
            lines.push(cur)
            cur = tok.text === ' ' ? '' : tok.text
          } else {
            cur = next
          }
        }
        if (cur || lines.length === 0) lines.push(cur)
        let width = 0
        for (const line of lines) width = Math.max(width, ctx.measureText(line).width)
        return { lines: lines, width: width + padX * 2, height: lines.length * lineH + padY * 2, lineH: lineH }
      }
      const user = wrap(prompt)
      const ai = wrap(answer)
      const labelH = fontSize * 1.25
      const gap = fontSize * 0.7
      const totalH = labelH + user.height + gap + labelH + ai.height
      layout = { user: user, ai: ai, labelH: labelH, gap: gap, totalH: totalH, fontSize: fontSize, padX: padX, padY: padY, lineH: lineH }
      if (totalH <= H * 0.78 || fontSize <= 12) break
      fontSize = Math.round(fontSize * 0.9)
    }
    const fs = layout.fontSize
    const top = Math.max(H * 0.1, (H - layout.totalH) / 2 - H * 0.02)
    const userProg = easeOut(clamp(time / 0.5))
    const thinkStart = 0.55
    const aiStart = 0.95
    const aiEnd = Math.max(aiStart + 0.6, duration - 0.5)
    if (userProg > 0) {
      ctx.save()
      ctx.globalAlpha = userProg
      ctx.translate((1 - userProg) * W * 0.05, 0)
      if (userName) {
        ctx.font = '600 ' + Math.round(fs * 0.82) + 'px ' + family
        ctx.fillStyle = accent
        ctx.textAlign = 'right'
        ctx.textBaseline = 'middle'
        ctx.fillText(userName, rightX - fs * 0.2, top + layout.labelH / 2)
      }
      const ux = rightX - layout.user.width
      const uy = top + layout.labelH
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(ux, uy, layout.user.width, layout.user.height, fs * 0.85)
      ctx.fill()
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(ux, uy, layout.user.width, layout.user.height, fs * 0.85)
      ctx.clip()
      ctx.fillStyle = 'rgba(255,255,255,0.16)'
      ctx.fillRect(ux, uy, layout.user.width, layout.user.height * 0.48)
      ctx.restore()
      ctx.font = '500 ' + fs + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      for (let i = 0; i < layout.user.lines.length; i++) {
        ctx.fillText(layout.user.lines[i], ux + layout.padX, uy + layout.padY + layout.lineH * (i + 0.5))
      }
      ctx.restore()
    }
    const aiProg = easeOut(clamp((time - thinkStart) / 0.4))
    const aiTop = top + layout.labelH + layout.user.height + layout.gap
    if (aiProg > 0) {
      ctx.save()
      ctx.globalAlpha = aiProg
      ctx.translate(0, (1 - aiProg) * fs * 0.5)
      if (aiName) {
        ctx.font = '600 ' + Math.round(fs * 0.82) + 'px ' + family
        ctx.fillStyle = accent
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(aiName, leftX + fs * 0.2, aiTop + layout.labelH / 2)
      }
      const ax = leftX
      const ay = aiTop + layout.labelH
      const bw = Math.min(contentMaxW, Math.max(layout.ai.width, fs * 5))
      ctx.fillStyle = 'rgba(255,255,255,0.1)'
      ctx.beginPath()
      ctx.roundRect(ax, ay, bw, layout.ai.height, fs * 0.85)
      ctx.fill()
      ctx.lineWidth = Math.max(1, fs * 0.055)
      ctx.strokeStyle = 'rgba(255,255,255,0.2)'
      ctx.stroke()
      let totalChars = 0
      for (const line of layout.ai.lines) totalChars += Array.from(line).length
      const typingNow = useTyping && time >= aiStart && time < aiEnd
      let visible = 0
      if (time >= aiStart) {
        visible = useTyping ? Math.floor(clamp((time - aiStart) / Math.max(0.1, aiEnd - aiStart)) * totalChars) : totalChars
      }
      ctx.font = '500 ' + fs + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.94)'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      let consumed = 0
      for (let i = 0; i < layout.ai.lines.length; i++) {
        const line = layout.ai.lines[i]
        const chars = Array.from(line)
        const take = Math.max(0, Math.min(chars.length, visible - consumed))
        const shown = chars.slice(0, take).join('')
        const lineY = ay + layout.padY + layout.lineH * (i + 0.5)
        if (shown) ctx.fillText(shown, ax + layout.padX, lineY)
        consumed += chars.length
      }
      let cursorX = ax + layout.padX
      let cursorY = ay + layout.padY + layout.lineH * 0.5
      let cum = 0
      for (let i = 0; i < layout.ai.lines.length; i++) {
        const chars = Array.from(layout.ai.lines[i])
        const lineY = ay + layout.padY + layout.lineH * (i + 0.5)
        if (visible <= cum + chars.length) {
          const part = chars.slice(0, Math.max(0, visible - cum)).join('')
          cursorX = ax + layout.padX + ctx.measureText(part).width + fs * 0.08
          cursorY = lineY
          break
        }
        cum += chars.length
        cursorX = ax + layout.padX + ctx.measureText(layout.ai.lines[i]).width + fs * 0.08
        cursorY = lineY
      }
      if (typingNow && (visible < totalChars || (Math.floor(time * 2) % 2 === 0))) {
        ctx.fillStyle = accent
        ctx.fillRect(cursorX, cursorY - fs * 0.45, Math.max(2, fs * 0.08), fs * 0.9)
      }
      if (time >= thinkStart && time < aiStart) {
        const dots = Math.floor((time - thinkStart) / 0.12) % 3
        const dx = ax + layout.padX + fs * 0.5
        const dy = ay + layout.padY + layout.lineH * 0.5
        for (let d = 0; d < 3; d++) {
          ctx.beginPath()
          ctx.arc(dx + d * fs * 0.42, dy - (d === dots ? fs * 0.14 : 0), fs * 0.11, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(255,255,255,0.75)'
          ctx.fill()
        }
      }
      ctx.restore()
    }
  },
  dispose() {},
})
`

const KINETIC_TITLE_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'headline', label: '主标题', type: 'string', default: '让创意自由生长' },
    { key: 'highlight', label: '强调词（主标题中的片段）', type: 'string', default: '自由' },
    { key: 'subline', label: '副标题', type: 'string', default: '' },
    { key: 'accent', label: '强调色', type: 'color', default: '#f59e0b' },
  ],
  params: [
    { key: 'mode', label: '入场方式', type: 'enum', options: ['mask', 'slide', 'stagger'], default: 'mask' },
    { key: 'duration', label: '入场时长（秒）', type: 'number', min: 0.3, max: 5, step: 0.1, default: 1.2 },
  ],
}

const KINETIC_TITLE_CODE = `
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
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    const back = function (t) {
      if (t <= 0) return 0
      if (t >= 1) return 1
      const c1 = 1.70158
      const c3 = c1 + 1
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
    }
    ctx.clearRect(0, 0, W, H)
    const headline = String(p.headline ?? '').trim()
    if (!headline) return
    const highlight = String(p.highlight ?? '').trim()
    const subline = String(p.subline ?? '').trim()
    const accent = String(p.accent ?? '#f59e0b')
    const mode = String(p.mode ?? 'mask')
    const duration = Math.max(0.2, Number(p.duration ?? 1.2))
    const hStart = highlight ? headline.indexOf(highlight) : -1
    const hEnd = hStart >= 0 ? hStart + highlight.length : -1
    const isWordChar = function (code) {
      return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 95 || code === 39 || code === 45
    }
    const tokens = []
    let pos = 0
    while (pos < headline.length) {
      const code = headline.charCodeAt(pos)
      if (code === 32 || code === 9) {
        tokens.push({ text: ' ', start: pos, end: pos + 1, space: true })
        pos += 1
        continue
      }
      if (isWordChar(code)) {
        let j = pos + 1
        while (j < headline.length && isWordChar(headline.charCodeAt(j))) j += 1
        tokens.push({ text: headline.slice(pos, j), start: pos, end: j, space: false })
        pos = j
        continue
      }
      tokens.push({ text: headline[pos], start: pos, end: pos + 1, space: false })
      pos += 1
    }
    for (const tok of tokens) {
      tok.accent = hStart >= 0 && tok.start < hEnd && tok.end > hStart
    }
    const maxW = W * 0.84
    let size = Math.max(22, Math.round(H * 0.15))
    let lines = []
    for (let attempt = 0; attempt < 30; attempt++) {
      ctx.font = '800 ' + size + 'px ' + family
      lines = [[]]
      let lineW = 0
      for (const tok of tokens) {
        tok.width = ctx.measureText(tok.text).width
        if (tok.space && lines[lines.length - 1].length === 0) continue
        if (!tok.space && lineW > 0 && lineW + tok.width > maxW) {
          lines.push([])
          lineW = 0
        }
        lines[lines.length - 1].push(tok)
        lineW += tok.width
      }
      lines = lines.filter(function (line) { return line.length > 0 })
      if (lines.length <= 2 && size <= H * 0.16) break
      if (size <= Math.max(20, H * 0.055)) break
      size = Math.round(size * 0.94)
    }
    const lineH = size * 1.15
    const blockH = lines.length * lineH
    const centerY = subline ? H * 0.43 : H * 0.48
    const top = centerY - blockH / 2
    const baseDelay = 0.045
    const tokenDur = Math.max(0.25, duration * 0.55)
    let index = 0
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li]
      let lineW = 0
      for (const tok of line) lineW += tok.width
      let x = (W - lineW) / 2
      const cy = top + li * lineH + lineH / 2
      for (const tok of line) {
        const w = tok.width
        if (tok.space) {
          x += w
          index += 1
          continue
        }
        const delay = index * baseDelay
        const prog = clamp((time - delay) / tokenDur)
        const eased = easeOut(prog)
        ctx.save()
        ctx.font = '800 ' + size + 'px ' + family
        ctx.fillStyle = tok.accent ? accent : '#ffffff'
        ctx.shadowColor = 'rgba(0,0,0,0.45)'
        ctx.shadowBlur = size * 0.16
        ctx.shadowOffsetY = size * 0.05
        if (mode === 'mask') {
          ctx.beginPath()
          ctx.rect(x - size * 0.06, cy - lineH * 0.58, w + size * 0.12, lineH * 1.16)
          ctx.clip()
          const offY = (1 - eased) * size * 1.25
          ctx.globalAlpha = clamp(prog * 2.5)
          ctx.fillText(tok.text, x, cy + offY)
        } else if (mode === 'slide') {
          const dir = index % 2 === 0 ? -1 : 1
          ctx.globalAlpha = eased
          ctx.fillText(tok.text, x + (1 - eased) * dir * size * 0.9, cy + (1 - eased) * size * 0.25)
        } else {
          const sc = 0.55 + 0.45 * back(prog)
          ctx.globalAlpha = clamp(prog * 2.2)
          ctx.translate(x + w / 2, cy)
          ctx.scale(sc, sc)
          ctx.fillText(tok.text, -w / 2, 0)
        }
        ctx.restore()
        x += w
        index += 1
      }
    }
    const underlineProg = easeOut(clamp((time - duration * 0.55) / Math.max(0.2, duration * 0.45)))
    const barY = top + blockH + size * 0.22
    const barH = Math.max(4, size * 0.075)
    const barW = Math.min(W * 0.24, size * 2.6) * underlineProg
    if (barW > 0.5) {
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(W / 2 - barW / 2, barY, barW, barH, barH / 2)
      ctx.fill()
    }
    if (subline) {
      const subProg = easeOut(clamp((time - duration * 0.7) / Math.max(0.25, duration * 0.5)))
      if (subProg > 0) {
        const subSize = Math.max(14, Math.round(H * 0.042))
        ctx.save()
        ctx.globalAlpha = subProg
        ctx.font = '500 ' + subSize + 'px ' + family
        ctx.fillStyle = 'rgba(255,255,255,0.82)'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(subline, W / 2, barY + barH + subSize * 1.4 + (1 - subProg) * subSize * 0.5)
        ctx.restore()
      }
    }
  },
  dispose() {},
})
`

const CHECKLIST_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'title', label: '标题', type: 'string', default: '今日要点' },
    { key: 'items', label: '要点（每行一条）', type: 'multiline', default: '明确目标，先完成最小闭环\n把复杂问题拆成可验证的小步骤\n每天复盘一次，记录偏差与改进' },
    { key: 'accent', label: '主色', type: 'color', default: '#22c55e' },
  ],
  params: [
    { key: 'duration', label: '入场时长（秒）', type: 'number', min: 0.3, max: 8, step: 0.1, default: 1.4 },
    { key: 'marker', label: '标记样式', type: 'enum', options: ['check', 'number', 'dot'], default: 'check' },
  ],
}

const CHECKLIST_CODE = `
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
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#22c55e')
    const duration = Math.max(0.2, Number(p.duration ?? 1.4))
    const marker = String(p.marker ?? 'check')
    const items = []
    const lines = String(p.items ?? '').split('\\n')
    for (const line of lines) {
      const t = line.trim()
      if (!t) continue
      items.push(t)
      if (items.length >= 7) break
    }
    if (items.length === 0) return
    const title = String(p.title ?? '')
    const alphaIn = easeOut(clamp(time / 0.3))
    ctx.save()
    ctx.globalAlpha = alphaIn
    if (title) {
      const titleSize = Math.max(18, Math.round(H * 0.06))
      ctx.fillStyle = accent
      ctx.fillRect(W * 0.1, H * 0.135, Math.max(4, titleSize * 0.16), titleSize * 0.86)
      ctx.font = '800 ' + titleSize + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(title, W * 0.1 + titleSize * 0.45, H * 0.18)
    }
    const listTop = H * 0.26
    const listBottom = H * 0.88
    const n = items.length
    const slot = Math.min(H * 0.14, (listBottom - listTop) / n)
    const rowH = slot * 0.82
    const left = W * 0.1
    const listW = W * 0.8
    const circleR = rowH * 0.24
    const textSize0 = Math.max(13, Math.round(Math.min(H * 0.05, rowH * 0.42)))
    for (let i = 0; i < n; i++) {
      const delay = i * 0.12
      const prog = easeOut(clamp((time - delay) / 0.55))
      if (prog <= 0) continue
      const y = listTop + i * slot + (slot - rowH) / 2
      const cx = left + rowH * 0.32
      const cy = y + rowH / 2
      ctx.save()
      ctx.globalAlpha = alphaIn * prog
      ctx.translate(-(1 - prog) * W * 0.04, 0)
      ctx.fillStyle = 'rgba(255,255,255,0.06)'
      ctx.beginPath()
      ctx.roundRect(left, y, listW, rowH, rowH * 0.24)
      ctx.fill()
      ctx.lineWidth = Math.max(1, rowH * 0.015)
      ctx.strokeStyle = 'rgba(255,255,255,0.1)'
      ctx.stroke()
      ctx.fillStyle = indicatorColor(marker, accent, i)
      ctx.beginPath()
      ctx.arc(cx, cy, circleR, 0, Math.PI * 2)
      ctx.fill()
      if (marker === 'check') {
        const checkProg = clamp((time - delay - 0.15) / 0.35)
        ctx.save()
        ctx.strokeStyle = '#0b1220'
        ctx.lineWidth = Math.max(2, circleR * 0.22)
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        const x1 = cx - circleR * 0.42
        const y1 = cy + circleR * 0.02
        const x2 = cx - circleR * 0.08
        const y2 = cy + circleR * 0.34
        const x3 = cx + circleR * 0.46
        const y3 = cy - circleR * 0.34
        ctx.beginPath()
        ctx.moveTo(x1, y1)
        ctx.lineTo(x2, y2)
        if (checkProg > 0.35) {
          const t2 = (checkProg - 0.35) / 0.65
          ctx.lineTo(x2 + (x3 - x2) * t2, y2 + (y3 - y2) * t2)
        }
        ctx.stroke()
        ctx.restore()
      } else if (marker === 'number') {
        ctx.font = '800 ' + Math.round(circleR * 1.15) + 'px ' + family
        ctx.fillStyle = '#0b1220'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(i + 1), cx, cy)
      }
      const textX = left + rowH * 0.72
      const maxTextW = left + listW - rowH * 0.25 - textX
      let ts = textSize0
      ctx.font = '600 ' + ts + 'px ' + family
      while (ts > 11 && ctx.measureText(items[i]).width > maxTextW) {
        ts = Math.round(ts * 0.93)
        ctx.font = '600 ' + ts + 'px ' + family
      }
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(items[i], textX, cy)
      ctx.restore()
    }
    ctx.restore()
    function indicatorColor(m, color, index) {
      if (m === 'dot') return index % 2 === 0 ? color : 'rgba(255,255,255,0.85)'
      return color
    }
  },
  dispose() {},
})
`

const QUOTE_CARD_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'quote', label: '金句内容', type: 'multiline', default: '真正限制你的，\n从来不是工具，\n而是想象力。' },
    { key: 'author', label: '署名', type: 'string', default: '— 每日一句' },
    { key: 'accent', label: '主色', type: 'color', default: '#a78bfa' },
  ],
  params: [
    { key: 'duration', label: '入场时长（秒）', type: 'number', min: 0.3, max: 8, step: 0.1, default: 1.5 },
    { key: 'align', label: '对齐', type: 'enum', options: ['left', 'center'], default: 'left' },
  ],
}

const QUOTE_CARD_CODE = `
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
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#a78bfa')
    const duration = Math.max(0.2, Number(p.duration ?? 1.5))
    const align = String(p.align ?? 'left')
    const quote = String(p.quote ?? '').trim()
    if (!quote) return
    const author = String(p.author ?? '').trim()
    const isWordChar = function (code) {
      return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 95 || code === 39 || code === 45
    }
    const tokens = []
    let pos = 0
    while (pos < quote.length) {
      const code = quote.charCodeAt(pos)
      if (code === 10 || code === 13) { tokens.push({ text: '', newline: true }); pos += 1; continue }
      if (code === 32 || code === 9) { tokens.push({ text: ' ', space: true }); pos += 1; continue }
      if (isWordChar(code)) {
        let j = pos + 1
        while (j < quote.length && isWordChar(quote.charCodeAt(j))) j += 1
        tokens.push({ text: quote.slice(pos, j), space: false })
        pos = j
        continue
      }
      tokens.push({ text: quote[pos], space: false })
      pos += 1
    }
    const panelW = W * 0.78
    const maxTextW = panelW - W * 0.16
    let size = Math.max(20, Math.round(Math.min(H * 0.085, W * 0.055)))
    let lines = []
    for (let attempt = 0; attempt < 22; attempt++) {
      ctx.font = '700 ' + size + 'px ' + family
      lines = [[]]
      let lineW = 0
      for (const tok of tokens) {
        if (tok.newline) {
          if (lines[lines.length - 1].length > 0) lines.push([])
          lineW = 0
          continue
        }
        tok.width = ctx.measureText(tok.text).width
        if (tok.space && lines[lines.length - 1].length === 0) continue
        const isPunct = !tok.space && tok.text.length === 1 && '，。！？、；：,.!?;:”’.'.indexOf(tok.text) >= 0
        if (!tok.space && lineW > 0 && lineW + tok.width > maxTextW && !isPunct) {
          lines.push([])
          lineW = 0
        }
        if (tok.space && lineW === 0) continue
        lines[lines.length - 1].push(tok)
        lineW += tok.width
      }
      lines = lines.filter(function (line) { return line.length > 0 })
      for (const line of lines) {
        while (line.length > 0 && line[line.length - 1].space) line.pop()
      }
      if (lines.length <= 4 && size <= H * 0.09) break
      if (size <= Math.max(16, H * 0.04)) break
      size = Math.round(size * 0.93)
    }
    if (lines.length === 0) return
    const lineH = size * 1.35
    const quoteGlyphSize = Math.max(36, Math.round(H * 0.16))
    const authorSize = Math.max(13, Math.round(H * 0.038))
    const padX = W * 0.06
    const padTop = H * 0.1
    const padBottom = H * 0.06
    const blockH = lines.length * lineH
    const authorH = author ? authorSize * 2.2 : 0
    const panelH = padTop + blockH + authorH + padBottom
    const panelX = (W - panelW) / 2
    const panelY = (H - panelH) / 2
    const alphaIn = easeOut(clamp(time / 0.35))
    ctx.save()
    ctx.globalAlpha = alphaIn
    ctx.translate(0, (1 - alphaIn) * H * 0.02)
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = H * 0.04
    ctx.fillStyle = 'rgba(17,24,39,0.72)'
    ctx.beginPath()
    ctx.roundRect(panelX, panelY, panelW, panelH, H * 0.035)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.lineWidth = Math.max(1.5, H * 0.002)
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'
    ctx.stroke()
    const glow = ctx.createLinearGradient(panelX, panelY, panelX + panelW, panelY + panelH)
    glow.addColorStop(0, accent)
    glow.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(panelX, panelY, panelW, panelH, H * 0.035)
    ctx.clip()
    ctx.globalAlpha = alphaIn * 0.22
    ctx.fillStyle = glow
    ctx.fillRect(panelX, panelY, panelW * 0.5, panelH * 0.5)
    ctx.restore()
    ctx.save()
    ctx.globalAlpha = alphaIn * 0.9
    ctx.font = '800 ' + quoteGlyphSize + 'px ' + family
    ctx.fillStyle = accent
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText('“', panelX + padX - quoteGlyphSize * 0.08, panelY + padTop - quoteGlyphSize * 0.38)
    ctx.restore()
    ctx.textBaseline = 'middle'
    const textStartY = panelY + padTop + quoteGlyphSize * 0.25
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li]
      const lp = easeOut(clamp((time - 0.18 - li * 0.11) / Math.max(0.25, duration * 0.45)))
      if (lp <= 0) continue
      let lineW = 0
      for (const tok of line) lineW += tok.width
      let x = align === 'center' ? panelX + (panelW - lineW) / 2 : panelX + padX
      const cy = textStartY + li * lineH + lineH / 2 + (1 - lp) * size * 0.45
      ctx.save()
      ctx.globalAlpha = alphaIn * lp
      ctx.font = '700 ' + size + 'px ' + family
      ctx.textAlign = 'left'
      ctx.fillStyle = '#ffffff'
      for (const tok of line) {
        ctx.fillText(tok.text, x, cy)
        x += tok.width
      }
      ctx.restore()
    }
    if (author) {
      const ap = easeOut(clamp((time - duration * 0.65) / Math.max(0.25, duration * 0.35)))
      if (ap > 0) {
        const ay = panelY + padTop + quoteGlyphSize * 0.25 + blockH + authorSize * 1.15
        ctx.save()
        ctx.globalAlpha = alphaIn * ap
        const lineW2 = Math.min(panelW * 0.14, W * 0.06) * ap
        ctx.fillStyle = accent
        ctx.beginPath()
        ctx.roundRect(panelX + padX, ay - authorSize * 0.58, lineW2, Math.max(2, H * 0.004), 2)
        ctx.fill()
        ctx.font = '500 ' + authorSize + 'px ' + family
        ctx.fillStyle = 'rgba(255,255,255,0.78)'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(author, panelX + padX + lineW2 + authorSize * 0.6, ay - authorSize * 0.5)
        ctx.restore()
      }
    }
    ctx.restore()
  },
  dispose() {},
})
`

const ANNOTATION_CALLOUT_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'label', label: '标注文字', type: 'string', default: '看这里' },
    { key: 'accent', label: '主色', type: 'color', default: '#f59e0b' },
  ],
  params: [
    { key: 'targetX', label: '目标 X（0-1）', type: 'number', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'targetY', label: '目标 Y（0-1）', type: 'number', min: 0, max: 1, step: 0.01, default: 0.4 },
    { key: 'size', label: '圈的大小', type: 'number', min: 0.5, max: 2, step: 0.1, default: 1 },
  ],
}

const ANNOTATION_CALLOUT_CODE = `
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
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    const back = function (t) {
      if (t <= 0) return 0
      if (t >= 1) return 1
      const c1 = 1.70158
      const c3 = c1 + 1
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
    }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#f59e0b')
    const label = String(p.label ?? '').trim()
    const tx = W * clamp(Number(p.targetX ?? 0.5))
    const ty = H * clamp(Number(p.targetY ?? 0.4))
    const unit = Math.min(W, H)
    const R = unit * 0.085 * Math.max(0.5, Number(p.size ?? 1))
    const enter = clamp(time / 0.5)
    const ringScale = 0.55 + 0.45 * back(enter)
    ctx.save()
    ctx.globalAlpha = easeOut(clamp(time / 0.25))
    ctx.strokeStyle = accent
    ctx.lineWidth = Math.max(3, unit * 0.009)
    ctx.shadowColor = accent
    ctx.shadowBlur = unit * 0.02
    ctx.beginPath()
    ctx.arc(tx, ty, R * ringScale, 0, Math.PI * 2)
    ctx.stroke()
    ctx.shadowBlur = 0
    if (time > 0.5) {
      const pulse = ((time - 0.5) % 1.3) / 1.3
      ctx.globalAlpha = easeOut(clamp(time / 0.3)) * (1 - pulse) * 0.55
      ctx.lineWidth = Math.max(2, unit * 0.006)
      ctx.beginPath()
      ctx.arc(tx, ty, R * (1 + 0.35 * pulse), 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.restore()
    if (label) {
      const labelSize = Math.max(15, Math.round(unit * 0.046))
      ctx.font = '700 ' + labelSize + 'px ' + family
      const padX = labelSize * 0.75
      const padY = labelSize * 0.42
      const pillW = ctx.measureText(label).width + padX * 2
      const pillH = labelSize + padY * 2
      const goRight = tx < W * 0.56
      const goDown = ty < H * 0.55
      let px = goRight ? tx + R * 1.35 : tx - R * 1.35 - pillW
      let py = goDown ? ty + R * 0.9 : ty - R * 0.9 - pillH
      px = Math.max(W * 0.04, Math.min(W * 0.96 - pillW, px))
      py = Math.max(H * 0.06, Math.min(H * 0.94 - pillH, py))
      const pillCx = px + pillW / 2
      const pillCy = py + pillH / 2
      const edgeX = px + (goRight ? 0 : pillW)
      const edgeY = py + (goDown ? 0 : pillH)
      const ang = Math.atan2(ty - edgeY, tx - edgeX)
      const startX = edgeX + Math.cos(ang) * Math.min(10, pillH * 0.18)
      const startY = edgeY + Math.sin(ang) * Math.min(10, pillH * 0.18)
      const endX = tx - Math.cos(ang) * (R + labelSize * 0.25)
      const endY = ty - Math.sin(ang) * (R + labelSize * 0.25)
      const lineProg = easeOut(clamp((time - 0.3) / 0.5))
      if (lineProg > 0) {
        ctx.save()
        ctx.strokeStyle = accent
        ctx.fillStyle = accent
        ctx.lineWidth = Math.max(2.5, labelSize * 0.14)
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(startX, startY)
        ctx.lineTo(startX + (endX - startX) * lineProg, startY + (endY - startY) * lineProg)
        ctx.stroke()
        if (lineProg > 0.75) {
          const ah = labelSize * 0.62
          const drawAng = Math.atan2(endY - startY, endX - startX)
          ctx.beginPath()
          ctx.moveTo(endX, endY)
          ctx.lineTo(endX - Math.cos(drawAng - 0.45) * ah, endY - Math.sin(drawAng - 0.45) * ah)
          ctx.lineTo(endX - Math.cos(drawAng + 0.45) * ah, endY - Math.sin(drawAng + 0.45) * ah)
          ctx.closePath()
          ctx.fill()
        }
        ctx.restore()
      }
      const pillProg = easeOut(clamp((time - 0.45) / 0.4))
      if (pillProg > 0) {
        ctx.save()
        ctx.globalAlpha = pillProg
        ctx.translate(0, (1 - pillProg) * labelSize * 0.5)
        ctx.fillStyle = accent
        ctx.beginPath()
        ctx.roundRect(px, py, pillW, pillH, pillH * 0.3)
        ctx.fill()
        ctx.font = '700 ' + labelSize + 'px ' + family
        ctx.fillStyle = '#111827'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(label, pillCx, pillCy + labelSize * 0.04)
        ctx.restore()
      }
    }
  },
  dispose() {},
})
`

const WAVEFORM_VISUALIZER_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 5,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'title', label: '标题（可空）', type: 'string', default: '正在播放' },
    { key: 'accent', label: '主色', type: 'color', default: '#a78bfa' },
  ],
  params: [
    { key: 'bars', label: '柱数量', type: 'number', min: 16, max: 64, step: 4, default: 36 },
    { key: 'style', label: '样式', type: 'enum', options: ['bars', 'mirror', 'circle'], default: 'bars' },
  ],
}

const WAVEFORM_VISUALIZER_CODE = `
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
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#a78bfa')
    const style = String(p.style ?? 'bars')
    const count = Math.max(8, Math.min(64, Math.round(Number(p.bars ?? 36))))
    const title = String(p.title ?? '').trim()
    const alphaIn = easeOut(clamp(time / 0.4))
    const hash = function (n) {
      let x = Math.imul((n + 1) >>> 0, 2654435761) >>> 0
      x ^= x >>> 16
      x = Math.imul(x, 2246822519) >>> 0
      x ^= x >>> 13
      x = Math.imul(x, 3266489917) >>> 0
      x ^= x >>> 16
      return (x >>> 0) / 4294967296
    }
    const levelAt = function (i, t) {
      const ph = hash(i) * 6.283
      const a = 0.5 + 0.5 * Math.sin(t * 2.3 + i * 0.42 + ph * 0.3)
      const b = 0.5 + 0.5 * Math.sin(t * 3.7 + i * 0.77 + ph)
      const c = 0.5 + 0.5 * Math.sin(t * 1.1 + ph * 2.1)
      return clamp(0.16 + 0.55 * a * (0.45 + 0.55 * b) + 0.2 * c)
    }
    ctx.save()
    ctx.globalAlpha = alphaIn
    if (style === 'circle') {
      const cx = W / 2
      const cy = H * 0.46
      const R = Math.min(W, H) * 0.22
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 - Math.PI / 2
        const lv = levelAt(i, time)
        const len = R * (0.18 + lv * 0.55)
        const r0 = R
        const r1 = R + len
        const x0 = cx + Math.cos(ang) * r0
        const y0 = cy + Math.sin(ang) * r0
        const x1 = cx + Math.cos(ang) * r1
        const y1 = cy + Math.sin(ang) * r1
        ctx.strokeStyle = accent
        ctx.globalAlpha = alphaIn * (0.35 + 0.65 * lv)
        ctx.lineWidth = Math.max(3, R * 0.035)
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(x1, y1)
        ctx.stroke()
      }
      ctx.globalAlpha = alphaIn
      ctx.lineWidth = Math.max(2, R * 0.022)
      ctx.strokeStyle = accent
      ctx.beginPath()
      ctx.arc(cx, cy, R * 0.84, 0, Math.PI * 2)
      ctx.stroke()
      const pulse = 0.85 + 0.15 * Math.sin(time * 3.1)
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.arc(cx, cy, R * 0.16 * pulse, 0, Math.PI * 2)
      ctx.fill()
      if (title) {
        const ts = Math.max(14, Math.round(H * 0.042))
        ctx.font = '600 ' + ts + 'px ' + family
        ctx.fillStyle = 'rgba(255,255,255,0.82)'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(title, cx, cy + R * 1.92)
      }
    } else {
      const left = W * 0.1
      const right = W * 0.9
      const areaW = right - left
      const cy = style === 'mirror' ? H * 0.55 : H * 0.52
      const maxH = H * 0.34
      const step = areaW / count
      const barW = Math.max(2, step * 0.58)
      const hs = String(accent).replace('#', '')
      const fullHex = hs.length === 3 ? hs.split('').map(function (c) { return c + c }).join('') : hs
      const cn = parseInt(fullHex, 16)
      const rgb = isFinite(cn) && fullHex.length === 6 ? [(cn >> 16) & 255, (cn >> 8) & 255, cn & 255] : [167, 139, 250]
      const accentSoft = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.32)'
      for (let i = 0; i < count; i++) {
        const lv = levelAt(i, time)
        const h = Math.max(4, maxH * lv)
        const x = left + i * step + (step - barW) / 2
        const grad = ctx.createLinearGradient(0, cy - h, 0, cy + (style === 'mirror' ? h : 0))
        grad.addColorStop(0, accent)
        grad.addColorStop(1, accentSoft)
        ctx.fillStyle = grad
        ctx.globalAlpha = alphaIn * (0.55 + 0.45 * lv)
        ctx.beginPath()
        if (style === 'mirror') {
          ctx.roundRect(x, cy - h, barW, h * 2, barW / 2)
        } else {
          ctx.roundRect(x, cy - h, barW, h, barW / 2)
        }
        ctx.fill()
      }
      if (title) {
        const ts = Math.max(14, Math.round(H * 0.042))
        ctx.globalAlpha = alphaIn
        ctx.font = '600 ' + ts + 'px ' + family
        ctx.fillStyle = 'rgba(255,255,255,0.78)'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(title, W / 2, H * 0.86)
      }
    }
    ctx.restore()
  },
  dispose() {},
})
`

const DONUT_CHART_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'title', label: '标题', type: 'string', default: '渠道占比' },
    { key: 'data', label: '数据（每行 标签|数值）', type: 'multiline', default: '自然流量|45\n搜索|30\n社交媒体|25' },
    { key: 'unit', label: '单位', type: 'string', default: '%' },
    { key: 'centerLabel', label: '中心说明', type: 'string', default: '总计' },
    { key: 'accent', label: '主色', type: 'color', default: '#38bdf8' },
  ],
  params: [
    { key: 'duration', label: '绘制时长（秒）', type: 'number', min: 0.3, max: 8, step: 0.1, default: 1.4 },
    { key: 'thickness', label: '环厚度', type: 'number', min: 0.15, max: 0.45, step: 0.05, default: 0.28 },
  ],
}

const DONUT_CHART_CODE = `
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
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#38bdf8')
    const unit = String(p.unit ?? '')
    const centerLabel = String(p.centerLabel ?? '')
    const duration = Math.max(0.2, Number(p.duration ?? 1.4))
    const thickness = clamp(Number(p.thickness ?? 0.28))
    const toNum = function (raw) {
      let s = ''
      const str = String(raw ?? '')
      for (let i = 0; i < str.length; i++) {
        const c = str[i]
        if ((c >= '0' && c <= '9') || c === '.' || c === '-') s += c
      }
      const n = Number(s)
      return isFinite(n) ? Math.max(0, n) : 0
    }
    const rows = []
    const lines = String(p.data ?? '').split('\\n')
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const sep = trimmed.indexOf('|')
      const label = sep >= 0 ? trimmed.slice(0, sep).trim() : trimmed
      const value = sep >= 0 ? toNum(trimmed.slice(sep + 1)) : toNum(trimmed)
      rows.push({ label: label, value: value })
      if (rows.length >= 8) break
    }
    if (rows.length === 0) return
    let total = 0
    for (const r of rows) total += r.value
    if (total <= 0) total = 1
    const palette = [accent, '#f59e0b', '#a78bfa', '#34d399', '#fb7185', '#fde047', '#60a5fa', '#f472b6']
    const alphaIn = easeOut(clamp(time / 0.35))
    const prog = easeOut(clamp(time / duration))
    const title = String(p.title ?? '')
    const portrait = H > W * 1.15
    ctx.save()
    ctx.globalAlpha = alphaIn
    const titleSize = Math.max(18, Math.round(H * 0.055))
    ctx.font = '800 ' + titleSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.textBaseline = 'middle'
    ctx.textAlign = portrait ? 'center' : 'left'
    if (title) ctx.fillText(title, portrait ? W / 2 : W * 0.1, H * 0.15)
    const cx = portrait ? W / 2 : W * 0.33
    const cy = portrait ? H * 0.39 : H * 0.52
    const R = Math.min(W * (portrait ? 0.2 : 0.16), H * 0.25)
    const ringW = R * thickness
    const ringR = R - ringW / 2
    const holeR = ringR - ringW / 2
    ctx.lineWidth = ringW
    ctx.lineCap = 'butt'
    ctx.strokeStyle = 'rgba(255,255,255,0.1)'
    ctx.beginPath()
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2)
    ctx.stroke()
    const gap = rows.length > 1 ? 0.018 : 0
    let start = -Math.PI / 2
    const totalSweep = Math.PI * 2 * prog
    let remaining = totalSweep
    for (let i = 0; i < rows.length; i++) {
      const frac = rows[i].value / total
      const full = frac * Math.PI * 2
      const draw = Math.max(0, Math.min(remaining, full))
      if (draw <= 0.0001) break
      const a0 = start + gap / 2
      const a1 = start + Math.max(0.001, draw - gap / 2)
      ctx.strokeStyle = palette[i % palette.length]
      ctx.beginPath()
      ctx.arc(cx, cy, ringR, a0, a1)
      ctx.stroke()
      remaining -= full
      start += full
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const centerBig = Math.round(total * prog) + unit
    const maxCenterW = holeR * 1.55
    let bigSize = Math.max(14, Math.round(holeR * 0.62))
    ctx.font = '800 ' + bigSize + 'px ' + family
    while (bigSize > 10 && ctx.measureText(centerBig).width > maxCenterW) {
      bigSize = Math.round(bigSize * 0.92)
      ctx.font = '800 ' + bigSize + 'px ' + family
    }
    const labSize = centerLabel ? Math.max(10, Math.round(holeR * 0.24)) : 0
    const blockH = bigSize + (centerLabel ? labSize * 1.3 : 0)
    const bigY = cy - blockH / 2 + bigSize * 0.5
    ctx.fillStyle = '#ffffff'
    ctx.fillText(centerBig, cx, bigY)
    if (centerLabel) {
      ctx.font = '500 ' + labSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.65)'
      ctx.fillText(centerLabel, cx, bigY + bigSize * 0.5 + labSize * 0.6)
    }
    const legendTop = portrait ? H * 0.58 : cy - (rows.length * Math.min(H * 0.085, 56)) / 2
    const legendX = portrait ? W * 0.16 : W * 0.58
    const legendW = portrait ? W * 0.68 : W * 0.34
    const legendRow = Math.min(H * 0.085, 56)
    const legendText = Math.max(12, Math.round(Math.min(H * 0.042, legendRow * 0.52)))
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]
      const rp = easeOut(clamp((time - 0.15 - i * 0.06) / 0.5))
      if (rp <= 0) continue
      const ly = legendTop + i * legendRow + legendRow / 2
      const share = Math.round((row.value / total) * 100 * rp)
      ctx.save()
      ctx.globalAlpha = alphaIn * rp
      ctx.fillStyle = palette[i % palette.length]
      ctx.beginPath()
      ctx.roundRect(legendX, ly - legendRow * 0.16, legendText * 0.55, legendRow * 0.32, legendText * 0.12)
      ctx.fill()
      ctx.font = '500 ' + legendText + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.9)'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(row.label, legendX + legendText * 0.95, ly)
      ctx.textAlign = 'right'
      ctx.font = '700 ' + legendText + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.fillText(share + unit, legendX + legendW, ly)
      ctx.restore()
    }
    ctx.restore()
  },
  dispose() {},
})
`

const VLOG_STAMP_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'date', label: '日期', type: 'string', default: '2026.12.23' },
    { key: 'time', label: '时间', type: 'string', default: '18:30' },
    { key: 'location', label: '地点', type: 'string', default: '上海 · 外滩' },
    { key: 'accent', label: '主色', type: 'color', default: '#f43f5e' },
  ],
  params: [
    { key: 'rec', label: '录制红点', type: 'boolean', default: true },
    { key: 'duration', label: '入场时长（秒）', type: 'number', min: 0.2, max: 3, step: 0.1, default: 0.8 },
  ],
}

const VLOG_STAMP_CODE = `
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
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#f43f5e')
    const date = String(p.date ?? '').trim()
    const timeText = String(p.time ?? '').trim()
    const location = String(p.location ?? '').trim()
    const duration = Math.max(0.15, Number(p.duration ?? 0.8))
    if (!date && !timeText && !location) return
    const x0 = W * 0.06
    const y0 = H * 0.1
    const timeSize = Math.max(20, Math.round(H * 0.062))
    const dateSize = Math.max(11, Math.round(H * 0.032))
    const locSize = Math.max(13, Math.round(H * 0.038))
    const dotR = Math.max(4, H * 0.009)
    const measureW = function (text, size, weight) {
      ctx.font = weight + ' ' + size + 'px ' + family
      return ctx.measureText(text).width
    }
    const timeW = timeText ? measureW(timeText, timeSize, '700') : 0
    const dateW = date ? measureW(date, dateSize, '500') : 0
    const locW = location ? measureW(location, locSize, '500') : 0
    const dotBlock = p.rec !== false ? dotR * 3.2 : 0
    const row1W = dotBlock + timeW + (date ? dateSize * 0.9 + dateW : 0)
    const padX = timeSize * 0.55
    const padY = timeSize * 0.35
    const panelW = Math.min(W * 0.88, Math.max(row1W, locW + locSize) + padX * 2)
    const row1H = timeSize * 1.05
    const row2H = location ? locSize * 1.6 : 0
    const panelH = padY * 2 + row1H + row2H
    const enter = easeOut(clamp(time / duration))
    ctx.save()
    ctx.globalAlpha = enter
    ctx.translate(-(1 - enter) * W * 0.06, 0)
    ctx.fillStyle = 'rgba(0,0,0,0.42)'
    ctx.beginPath()
    ctx.roundRect(x0, y0, panelW, panelH, H * 0.02)
    ctx.fill()
    ctx.lineWidth = Math.max(1, H * 0.0018)
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'
    ctx.stroke()
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.roundRect(x0, y0 + H * 0.012, Math.max(3, W * 0.004), panelH - H * 0.024, W * 0.002)
    ctx.fill()
    let cx = x0 + padX
    const row1Y = y0 + padY + row1H / 2
    if (p.rec !== false) {
      const pulse = 0.75 + 0.25 * Math.abs(Math.sin(time * 4.5))
      ctx.fillStyle = accent
      ctx.shadowColor = accent
      ctx.shadowBlur = dotR * 2.2
      ctx.beginPath()
      ctx.arc(cx + dotR, row1Y, dotR * pulse, 0, Math.PI * 2)
      ctx.fill()
      ctx.shadowBlur = 0
      ctx.shadowColor = 'transparent'
      cx += dotBlock
    }
    if (timeText) {
      ctx.font = '700 ' + timeSize + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(timeText, cx, row1Y)
      cx += timeW + dateSize * 0.9
    }
    if (date) {
      ctx.font = '500 ' + dateSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.75)'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(date, cx, row1Y + timeSize * 0.12)
    }
    if (location) {
      const lp = easeOut(clamp((time - duration * 0.35) / Math.max(0.2, duration * 0.65)))
      if (lp > 0) {
        ctx.save()
        ctx.globalAlpha = enter * lp
        ctx.font = '500 ' + locSize + 'px ' + family
        ctx.fillStyle = 'rgba(255,255,255,0.85)'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(location, x0 + padX, y0 + padY + row1H + row2H * 0.42)
        ctx.restore()
      }
    }
    ctx.restore()
  },
  dispose() {},
})
`

const NEON_FLICKER_TITLE_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'headline', label: '主标题', type: 'string', default: 'OPEN MIC' },
    { key: 'subline', label: '副标题', type: 'string', default: '今晚 20:00' },
    { key: 'accent', label: '霓虹色', type: 'color', default: '#22d3ee' },
  ],
  params: [
    { key: 'flicker', label: '闪烁', type: 'boolean', default: true },
    { key: 'glitch', label: '故障错位', type: 'boolean', default: true },
  ],
}

const NEON_FLICKER_TITLE_CODE = `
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
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#22d3ee')
    const headline = String(p.headline ?? '').trim()
    if (!headline) return
    const subline = String(p.subline ?? '').trim()
    const useFlicker = p.flicker !== false
    const useGlitch = p.glitch !== false
    const enter = easeOut(clamp(time / 0.5))
    let alpha = enter
    if (useFlicker && time > 0.5) {
      const dip = Math.sin(time * 27.3) * Math.sin(time * 11.7)
      if (dip > 0.86) alpha *= 0.55
      else alpha *= 0.9 + 0.1 * Math.sin(time * 39.1)
    }
    let size = Math.max(26, Math.round(H * 0.14))
    ctx.font = '900 ' + size + 'px ' + family
    while (size > 20 && ctx.measureText(headline).width > W * 0.86) {
      size = Math.round(size * 0.94)
      ctx.font = '900 ' + size + 'px ' + family
    }
    const cy = subline ? H * 0.44 : H * 0.5
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const scale = 0.92 + 0.08 * enter
    ctx.translate(W / 2, cy)
    ctx.scale(scale, scale)
    const glitchOn = useGlitch && Math.sin(time * 19.7) * Math.sin(time * 7.3) > 0.72
    const jitter = glitchOn ? size * 0.035 : size * 0.008
    ctx.save()
    ctx.globalAlpha = alpha * 0.55
    ctx.fillStyle = '#f0abfc'
    ctx.fillText(headline, -jitter, size * 0.02)
    ctx.fillStyle = '#67e8f9'
    ctx.fillText(headline, jitter, -size * 0.02)
    ctx.restore()
    ctx.shadowColor = accent
    ctx.shadowBlur = size * 0.38
    ctx.fillStyle = accent
    ctx.fillText(headline, 0, 0)
    ctx.shadowBlur = size * 0.16
    ctx.fillStyle = '#ffffff'
    ctx.fillText(headline, 0, 0)
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    const barProg = easeOut(clamp((time - 0.45) / 0.6))
    const barW = Math.min(W * 0.32, size * 4.5) * barProg
    const barH = Math.max(3, size * 0.055)
    if (barW > 1) {
      ctx.shadowColor = accent
      ctx.shadowBlur = barH * 3
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(-barW / 2, size * 0.78, barW, barH, barH / 2)
      ctx.fill()
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
    }
    ctx.restore()
    if (subline) {
      const sp = easeOut(clamp((time - 0.7) / 0.6))
      if (sp > 0) {
        ctx.save()
        ctx.globalAlpha = alpha * sp
        const ss = Math.max(14, Math.round(H * 0.045))
        ctx.font = '600 ' + ss + 'px ' + family
        ctx.fillStyle = 'rgba(255,255,255,0.85)'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(subline, W / 2, cy + size * 1.15)
        ctx.restore()
      }
    }
  },
  dispose() {},
})
`

const SCORE_STARS_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'title', label: '标题', type: 'string', default: '综合评分' },
    { key: 'score', label: '分数', type: 'number', default: 4.6 },
    { key: 'accent', label: '主色', type: 'color', default: '#fbbf24' },
  ],
  params: [
    { key: 'max', label: '满分', type: 'number', min: 1, max: 10, step: 1, default: 5 },
    { key: 'duration', label: '动画时长（秒）', type: 'number', min: 0.3, max: 6, step: 0.1, default: 1.2 },
  ],
}

const SCORE_STARS_CODE = `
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
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#fbbf24')
    const title = String(p.title ?? '').trim()
    const max = Math.max(1, Math.min(10, Math.round(Number(p.max ?? 5))))
    const target = clamp(Number(p.score ?? 0) / max) * max
    const duration = Math.max(0.2, Number(p.duration ?? 1.2))
    const prog = easeOut(clamp(time / duration))
    const current = target * prog
    const alphaIn = easeOut(clamp(time / 0.3))
    const cx = W / 2
    const cy = H * 0.48
    ctx.save()
    ctx.globalAlpha = alphaIn
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (title) {
      const titleSize = Math.max(14, Math.round(H * 0.042))
      ctx.font = '600 ' + titleSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.75)'
      ctx.fillText(title, cx, cy - H * 0.15)
    }
    const scoreSize = Math.max(34, Math.round(H * 0.15))
    const scoreText = (Math.round(current * 10) / 10).toFixed(1)
    ctx.font = '800 ' + scoreSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.shadowColor = accent
    ctx.shadowBlur = scoreSize * 0.2
    const scoreW = ctx.measureText(scoreText).width
    const maxSize = Math.max(14, Math.round(scoreSize * 0.34))
    ctx.font = '600 ' + maxSize + 'px ' + family
    const maxText = '/' + max
    const maxW = ctx.measureText(maxText).width
    const totalW = scoreW + maxSize * 0.35 + maxW
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.font = '800 ' + scoreSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'left'
    ctx.fillText(scoreText, cx - totalW / 2, cy - H * 0.04)
    ctx.font = '600 ' + maxSize + 'px ' + family
    ctx.fillStyle = 'rgba(255,255,255,0.6)'
    ctx.fillText(maxText, cx - totalW / 2 + scoreW + maxSize * 0.35, cy - H * 0.04 + scoreSize * 0.22)
    const starCount = max
    const spacing = Math.min(W * 0.11, H * 0.1, (W * 0.82) / Math.max(1, starCount))
    const starR = spacing * 0.42
    const rowW = (starCount - 1) * spacing
    const rowY = cy + H * 0.09
    const drawStar = function (x, y, r) {
      ctx.beginPath()
      for (let i = 0; i < 10; i++) {
        const ang = -Math.PI / 2 + i * Math.PI / 5
        const rad = i % 2 === 0 ? r : r * 0.45
        const px = x + Math.cos(ang) * rad
        const py = y + Math.sin(ang) * rad
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
    }
    for (let i = 0; i < starCount; i++) {
      const sx = cx - rowW / 2 + i * spacing
      const pop = easeOut(clamp((time - i * 0.08) / 0.35))
      ctx.save()
      ctx.translate(sx, rowY)
      ctx.scale(0.7 + 0.3 * pop, 0.7 + 0.3 * pop)
      ctx.globalAlpha = alphaIn * clamp(pop * 1.4)
      drawStar(0, 0, starR)
      ctx.fillStyle = 'rgba(255,255,255,0.16)'
      ctx.fill()
      const fillFrac = clamp(current - i)
      if (fillFrac > 0) {
        ctx.save()
        drawStar(0, 0, starR)
        ctx.clip()
        ctx.fillStyle = accent
        ctx.fillRect(-starR, -starR, starR * 2 * fillFrac, starR * 2)
        ctx.restore()
        drawStar(0, 0, starR)
        ctx.strokeStyle = accent
        ctx.lineWidth = Math.max(1.5, starR * 0.08)
        ctx.stroke()
      }
      ctx.restore()
    }
    ctx.restore()
  },
  dispose() {},
})
`

const IMAGE_PARALLAX_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'image', label: '主图', type: 'asset', default: '' },
    { key: 'video', label: '主视频（优先于主图）', type: 'asset', default: '' },
    { key: 'background', label: '背景层（可选）', type: 'asset', default: '' },
    { key: 'foreground', label: '前景层（可选，透明 PNG）', type: 'asset', default: '' },
    { key: 'accent', label: '主色', type: 'color', default: '#38bdf8' },
  ],
  params: [
    { key: 'move', label: '运镜', type: 'enum', options: ['push-in', 'pull-out', 'pan-left', 'pan-right', 'drift'], default: 'push-in' },
    { key: 'strength', label: '幅度', type: 'number', min: 0.4, max: 2, step: 0.1, default: 1 },
    { key: 'duration', label: '运镜时长（秒）', type: 'number', min: 0.5, max: 20, step: 0.1, default: 4 },
    { key: 'dim', label: '压暗程度', type: 'number', min: 0, max: 0.8, step: 0.05, default: 0.12 },
  ],
}

const IMAGE_PARALLAX_CODE = `
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    const load = async function (ref) {
      if (!ref || typeof host.loadImage !== 'function') return null
      try { return await host.loadImage(String(ref)) } catch (_) { return null }
    }
    this.layers = {
      bg: await load(params.background),
      main: await load(params.image),
      fg: await load(params.foreground),
    }
    this.host = host
    this.videoRef = String(params.video ?? '').trim()
  },
  async renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const smooth = function (t) { return t * t * (3 - 2 * t) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#38bdf8')
    const move = String(p.move ?? 'push-in')
    const strength = Math.max(0.1, Math.min(3, Number(p.strength ?? 1)))
    const duration = Math.max(0.1, Number(p.duration ?? 4))
    const dim = clamp(Number(p.dim ?? 0.12))
    const k = smooth(clamp(time / duration))
    let zoom = 1
    let panX = 0
    let panY = 0
    if (move === 'push-in') zoom = 1 + 0.26 * strength * k
    else if (move === 'pull-out') zoom = 1 + 0.26 * strength * (1 - k)
    else if (move === 'pan-left') panX = (0.5 - k) * 0.14 * strength
    else if (move === 'pan-right') panX = (k - 0.5) * 0.14 * strength
    else {
      zoom = 1 + 0.12 * strength * k
      panX = Math.sin(time * 0.35) * 0.03 * strength
      panY = (k - 0.5) * 0.05 * strength
    }
    const drawLayer = function (img, depth, contain) {
      if (!img) return
      const sc = 1 + (zoom - 1) * depth
      const ox = panX * depth * W
      const oy = panY * depth * H
      const fit = contain ? Math.min(W / img.width, H / img.height) : Math.max(W / img.width, H / img.height)
      const dw = img.width * fit * sc
      const dh = img.height * fit * sc
      ctx.drawImage(img, (W - dw) / 2 + ox, (H - dh) / 2 + oy, dw, dh)
    }
    const layers = this.layers || {}
    if (layers.bg) {
      drawLayer(layers.bg, 0.55, false)
    } else {
      const g = ctx.createLinearGradient(0, 0, W, H)
      g.addColorStop(0, '#0b1220')
      g.addColorStop(0.6, '#111827')
      g.addColorStop(1, accent)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H)
    }
    let videoFrame = null
    if (this.videoRef && this.host && typeof this.host.videoFrame === 'function') {
      try { videoFrame = await this.host.videoFrame(this.videoRef, time) } catch (_) { videoFrame = null }
    }
    if (videoFrame) {
      drawLayer(videoFrame, 1, false)
      if (typeof videoFrame.close === 'function') videoFrame.close()
    } else if (layers.main) {
      drawLayer(layers.main, 1, false)
    } else {
      ctx.save()
      ctx.strokeStyle = accent
      ctx.lineWidth = Math.max(2, Math.min(W, H) * 0.008)
      ctx.beginPath()
      ctx.arc(W / 2, H * 0.42, Math.min(W, H) * 0.13, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '700 ' + Math.round(Math.min(W, H) * 0.06) + 'px ' + family
      ctx.fillText('IMAGE PARALLAX', W / 2, H * 0.42)
      ctx.restore()
    }
    if (dim > 0) {
      ctx.fillStyle = 'rgba(0,0,0,' + dim.toFixed(3) + ')'
      ctx.fillRect(0, 0, W, H)
    }
    if (layers.fg) drawLayer(layers.fg, 1.55, true)
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.34, W / 2, H / 2, Math.max(W, H) * 0.78)
    vg.addColorStop(0, 'rgba(0,0,0,0)')
    vg.addColorStop(1, 'rgba(0,0,0,0.42)')
    ctx.fillStyle = vg
    ctx.fillRect(0, 0, W, H)
  },
  dispose() {
    const layers = this.layers || {}
    for (const key of ['bg', 'main', 'fg']) {
      const img = layers[key]
      if (img && typeof img.close === 'function') img.close()
    }
    this.layers = null
  },
})
`

const LOGO_REVEAL_3D_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: true,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'logo', label: 'Logo 图片（PNG，可空）', type: 'asset', default: '' },
    { key: 'name', label: '品牌名（无 Logo 时使用）', type: 'string', default: 'VIVAT' },
    { key: 'tagline', label: '副标题', type: 'string', default: 'AI VIDEO AGENT' },
    { key: 'accent', label: '主色', type: 'color', default: '#38bdf8' },
  ],
  params: [
    { key: 'duration', label: '揭示时长（秒）', type: 'number', min: 0.3, max: 4, step: 0.1, default: 1.2 },
    { key: 'spin', label: '摆动速度', type: 'number', min: 0, max: 2, step: 0.1, default: 0.35 },
  ],
}

const LOGO_REVEAL_3D_CODE = `
(function () {
  function roundedShape(T, w, h, r) {
    const s = new T.Shape()
    const x = -w / 2, y = -h / 2
    const rr = Math.min(r, w / 2, h / 2)
    s.moveTo(x + rr, y)
    s.lineTo(x + w - rr, y)
    s.quadraticCurveTo(x + w, y, x + w, y + rr)
    s.lineTo(x + w, y + h - rr)
    s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
    s.lineTo(x + rr, y + h)
    s.quadraticCurveTo(x, y + h, x, y + h - rr)
    s.lineTo(x, y + rr)
    s.quadraticCurveTo(x, y, x + rr, y)
    return s
  }
  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2)
    ctx.beginPath()
    ctx.moveTo(x + rr, y)
    ctx.lineTo(x + w - rr, y)
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr)
    ctx.lineTo(x + w, y + h - rr)
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
    ctx.lineTo(x + rr, y + h)
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr)
    ctx.lineTo(x, y + rr)
    ctx.quadraticCurveTo(x, y, x + rr, y)
    ctx.closePath()
  }
  function logoTexture(T, bitmap, name, tagline, accent, family) {
    const cw = 1024
    const ch = 512
    const canvas = new OffscreenCanvas(cw, ch)
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, cw, ch)
    if (bitmap) {
      const maxW = 840
      const maxH = 320
      const fit = Math.min(maxW / bitmap.width, maxH / bitmap.height)
      const dw = bitmap.width * fit
      const dh = bitmap.height * fit
      ctx.drawImage(bitmap, (cw - dw) / 2, 62 + (maxH - dh) / 2, dw, dh)
    } else {
      let size = 220
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '800 ' + size + 'px ' + family
      while (size > 40 && ctx.measureText(name).width > 860) {
        size = Math.round(size * 0.92)
        ctx.font = '800 ' + size + 'px ' + family
      }
      ctx.shadowColor = accent
      ctx.shadowBlur = size * 0.25
      ctx.fillStyle = '#ffffff'
      ctx.fillText(name, cw / 2, 205)
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
    }
    const barW = 120
    const barH = 8
    roundRectPath(ctx, cw / 2 - barW / 2, 396, barW, barH, barH / 2)
    ctx.fillStyle = accent
    ctx.fill()
    if (tagline) {
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '600 40px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.8)'
      ctx.fillText(tagline, cw / 2, 450)
    }
    const texture = new T.CanvasTexture(canvas)
    if ('SRGBColorSpace' in T) texture.colorSpace = T.SRGBColorSpace
    texture.needsUpdate = true
    return texture
  }
  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing')
      this.width = host.width
      this.height = host.height
      this.params = params
      const family = host.fontFamily
      if (!family) throw new Error('project font is not loaded for this motion component')
      const accent = String(params.accent ?? '#38bdf8')
      const name = String(params.name ?? '')
      const tagline = String(params.tagline ?? '').trim()
      let logoBitmap = null
      if (params.logo && typeof host.loadImage === 'function') {
        try { logoBitmap = await host.loadImage(String(params.logo)) } catch (_) { logoBitmap = null }
      }
      const renderer = new T.WebGLRenderer({ canvas: host.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
      renderer.setPixelRatio(1)
      renderer.setSize(host.width, host.height, false)
      renderer.setClearColor(0x000000, 0)
      this.renderer = renderer
      const scene = new T.Scene()
      const aspect = host.width / host.height
      const camera = new T.PerspectiveCamera(36, aspect, 0.1, 100)
      camera.position.set(0, 0, Math.max(3.3, 4.4 / Math.max(0.25, aspect)))
      this.scene = scene
      this.camera = camera
      const group = new T.Group()
      scene.add(group)
      this.group = group
      this.disposables = []
      const plaqueGeo = new T.ExtrudeGeometry(roundedShape(T, 2.62, 1.36, 0.16), {
        depth: 0.08,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 2,
        curveSegments: 12,
        steps: 1,
      })
      plaqueGeo.translate(0, 0, -0.04)
      const plaqueMat = new T.MeshStandardMaterial({
        color: new T.Color(0x0b1220),
        roughness: 0.2,
        metalness: 0.45,
        transparent: true,
        opacity: 0.72,
      })
      const plaque = new T.Mesh(plaqueGeo, plaqueMat)
      group.add(plaque)
      this.disposables.push(plaqueGeo, plaqueMat)
      this.plaqueMat = plaqueMat
      const texture = logoTexture(T, logoBitmap, name, tagline, accent, family)
      if (logoBitmap && typeof logoBitmap.close === 'function') logoBitmap.close()
      const logoGeo = new T.PlaneGeometry(2.34, 1.17)
      const logoMat = new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false })
      const logo = new T.Mesh(logoGeo, logoMat)
      logo.position.z = 0.08
      logo.renderOrder = 2
      group.add(logo)
      this.disposables.push(texture, logoGeo, logoMat)
      this.logoMat = logoMat
      const ringGeo = new T.TorusGeometry(1.5, 0.018, 12, 96)
      const ringMat = new T.MeshBasicMaterial({ color: new T.Color(accent), transparent: true, opacity: 0.62 })
      const ring = new T.Mesh(ringGeo, ringMat)
      ring.position.z = -0.06
      group.add(ring)
      this.ring = ring
      this.ringMat = ringMat
      this.disposables.push(ringGeo, ringMat)
      const ringGeo2 = new T.TorusGeometry(1.68, 0.01, 10, 96)
      const ringMat2 = new T.MeshBasicMaterial({ color: new T.Color(accent), transparent: true, opacity: 0.25 })
      const ring2 = new T.Mesh(ringGeo2, ringMat2)
      ring2.position.z = -0.07
      group.add(ring2)
      this.ring2 = ring2
      this.ringMat2 = ringMat2
      this.disposables.push(ringGeo2, ringMat2)
      const key = new T.DirectionalLight(0xffffff, 2.2)
      key.position.set(3, 4, 5)
      scene.add(key)
      const rim = new T.PointLight(new T.Color(accent), 14, 14)
      rim.position.set(-3, 2, 4)
      scene.add(rim)
      scene.add(new T.AmbientLight(0xffffff, 0.8))
    },
    renderFrame(time) {
      const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
      const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
      const back = function (t) {
        if (t <= 0) return 0
        if (t >= 1) return 1
        const c1 = 1.70158
        const c3 = c1 + 1
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
      }
      const p = this.params
      const dur = Math.max(0.2, Number(p.duration ?? 1.2))
      const speed = Math.max(0, Number(p.spin ?? 0.35))
      const enter = clamp(time / dur)
      const eased = easeOut(enter)
      const scale = 0.72 + 0.28 * back(enter)
      this.group.scale.setScalar(scale)
      this.group.rotation.y = (1 - eased) * -0.7 + Math.sin(time * speed) * 0.22
      this.group.rotation.x = Math.sin(time * speed * 0.8) * 0.08
      this.group.position.y = Math.sin(time * speed * 1.1) * 0.05
      this.ring.rotation.z = time * speed * 0.9
      this.ring2.rotation.z = -time * speed * 0.6
      const a = easeOut(clamp(time / 0.4))
      this.plaqueMat.opacity = 0.72 * a
      this.logoMat.opacity = a
      this.ringMat.opacity = 0.62 * a
      this.ringMat2.opacity = 0.25 * a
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

const PHOTO_CARD_3D_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: true,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'image', label: '照片', type: 'asset', default: '' },
    { key: 'caption', label: '图片说明', type: 'string', default: 'MEMORY · 2026' },
    { key: 'accent', label: '主色', type: 'color', default: '#f59e0b' },
  ],
  params: [
    { key: 'motion', label: '动效', type: 'enum', options: ['float', 'swing', 'flip'], default: 'float' },
    { key: 'duration', label: '入场时长（秒）', type: 'number', min: 0.3, max: 4, step: 0.1, default: 1 },
  ],
}

const PHOTO_CARD_3D_CODE = `
(function () {
  function roundedShape(T, w, h, r) {
    const s = new T.Shape()
    const x = -w / 2, y = -h / 2
    const rr = Math.min(r, w / 2, h / 2)
    s.moveTo(x + rr, y)
    s.lineTo(x + w - rr, y)
    s.quadraticCurveTo(x + w, y, x + w, y + rr)
    s.lineTo(x + w, y + h - rr)
    s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
    s.lineTo(x + rr, y + h)
    s.quadraticCurveTo(x, y + h, x, y + h - rr)
    s.lineTo(x, y + rr)
    s.quadraticCurveTo(x, y, x + rr, y)
    return s
  }
  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2)
    ctx.beginPath()
    ctx.moveTo(x + rr, y)
    ctx.lineTo(x + w - rr, y)
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr)
    ctx.lineTo(x + w, y + h - rr)
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
    ctx.lineTo(x + rr, y + h)
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr)
    ctx.lineTo(x, y + rr)
    ctx.quadraticCurveTo(x, y, x + rr, y)
    ctx.closePath()
  }
  function photoTexture(T, bitmap, caption, accent, family) {
    const cw = 900
    const ch = 1120
    const canvas = new OffscreenCanvas(cw, ch)
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, cw, ch)
    roundRectPath(ctx, 0, 0, cw, ch, 52)
    ctx.fillStyle = '#f8fafc'
    ctx.fill()
    const px = 54
    const py = 54
    const pw = 792
    const ph = 792
    ctx.save()
    roundRectPath(ctx, px, py, pw, ph, 28)
    ctx.clip()
    if (bitmap) {
      const fit = Math.max(pw / bitmap.width, ph / bitmap.height)
      const dw = bitmap.width * fit
      const dh = bitmap.height * fit
      ctx.drawImage(bitmap, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh)
    } else {
      const g = ctx.createLinearGradient(px, py, px + pw, py + ph)
      g.addColorStop(0, '#1e293b')
      g.addColorStop(1, accent)
      ctx.fillStyle = g
      ctx.fillRect(px, py, pw, ph)
      ctx.fillStyle = 'rgba(255,255,255,0.88)'
      ctx.font = '700 64px ' + family
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('PHOTO', px + pw / 2, py + ph / 2)
    }
    ctx.restore()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let capSize = 54
    ctx.font = '700 ' + capSize + 'px ' + family
    while (capSize > 24 && ctx.measureText(caption).width > pw - 40) {
      capSize = Math.round(capSize * 0.92)
      ctx.font = '700 ' + capSize + 'px ' + family
    }
    ctx.fillStyle = '#0f172a'
    ctx.fillText(caption, cw / 2, 906)
    roundRectPath(ctx, cw / 2 - 54, 966, 108, 8, 4)
    ctx.fillStyle = accent
    ctx.fill()
    ctx.font = '600 30px ' + family
    ctx.fillStyle = 'rgba(15,23,42,0.5)'
    ctx.fillText('CAPTURED MOMENT', cw / 2, 1030)
    const texture = new T.CanvasTexture(canvas)
    if ('SRGBColorSpace' in T) texture.colorSpace = T.SRGBColorSpace
    texture.needsUpdate = true
    return texture
  }
  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing')
      this.width = host.width
      this.height = host.height
      this.params = params
      const family = host.fontFamily
      if (!family) throw new Error('project font is not loaded for this motion component')
      const accent = String(params.accent ?? '#f59e0b')
      this.host = host
      this.videoRef = String(params.video ?? '').trim()
      let bitmap = null
      if (params.image && typeof host.loadImage === 'function') {
        try { bitmap = await host.loadImage(String(params.image)) } catch (_) { bitmap = null }
      }
      const renderer = new T.WebGLRenderer({ canvas: host.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
      renderer.setPixelRatio(1)
      renderer.setSize(host.width, host.height, false)
      renderer.setClearColor(0x000000, 0)
      this.renderer = renderer
      const scene = new T.Scene()
      const aspect = host.width / host.height
      const camera = new T.PerspectiveCamera(38, aspect, 0.1, 100)
      camera.position.set(0, 0, Math.max(3.2, 3.8 / Math.max(0.25, aspect)))
      this.scene = scene
      this.camera = camera
      const group = new T.Group()
      scene.add(group)
      this.group = group
      this.disposables = []
      const W = 1.62
      const H = 2.0
      const bodyGeo = new T.ExtrudeGeometry(roundedShape(T, W, H, 0.14), {
        depth: 0.06,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.02,
        bevelSegments: 2,
        curveSegments: 12,
        steps: 1,
      })
      bodyGeo.translate(0, 0, -0.03)
      const bodyMat = new T.MeshStandardMaterial({ color: new T.Color(0xf1f5f9), roughness: 0.35, metalness: 0.05 })
      const body = new T.Mesh(bodyGeo, bodyMat)
      group.add(body)
      this.disposables.push(bodyGeo, bodyMat)
      const texture = photoTexture(T, bitmap, String(params.caption ?? ''), accent, family)
      if (bitmap && typeof bitmap.close === 'function') bitmap.close()
      const faceGeo = new T.PlaneGeometry(W, H)
      const faceMat = new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false })
      const face = new T.Mesh(faceGeo, faceMat)
      face.position.z = 0.055
      face.renderOrder = 2
      group.add(face)
      this.disposables.push(texture, faceGeo, faceMat)
      this.faceMat = faceMat
      const shadowGeo = new T.PlaneGeometry(W * 1.12, H * 1.12)
      const shadowMat = new T.MeshBasicMaterial({ color: new T.Color(0x000000), transparent: true, opacity: 0.32, depthWrite: false })
      const shadow = new T.Mesh(shadowGeo, shadowMat)
      shadow.position.z = -0.09
      group.add(shadow)
      this.disposables.push(shadowGeo, shadowMat)
      const key = new T.DirectionalLight(0xffffff, 2.1)
      key.position.set(3, 4, 5)
      scene.add(key)
      scene.add(new T.AmbientLight(0xffffff, 0.85))
    },
    renderFrame(time) {
      const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
      const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
      const back = function (t) {
        if (t <= 0) return 0
        if (t >= 1) return 1
        const c1 = 1.70158
        const c3 = c1 + 1
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
      }
      const p = this.params
      const motion = String(p.motion ?? 'float')
      const dur = Math.max(0.2, Number(p.duration ?? 1))
      const enter = clamp(time / dur)
      let scale = 0.72 + 0.28 * back(enter)
      if (motion === 'float') {
        this.group.rotation.y = Math.sin(time * 0.9) * 0.32
        this.group.rotation.x = Math.sin(time * 0.7) * 0.12
        this.group.position.y = Math.sin(time * 0.8) * 0.06
      } else if (motion === 'swing') {
        this.group.rotation.y = Math.sin(time * 1.1) * 0.82
        this.group.rotation.z = Math.sin(time * 1.1) * 0.06
        this.group.position.y = Math.sin(time * 1.1) * 0.03
      } else {
        const flipEase = easeOut(clamp(time / Math.max(0.3, dur)))
        this.group.rotation.y = (1 - flipEase) * Math.PI * 0.9 + Math.sin(time * 0.9) * 0.16
        this.group.rotation.x = Math.sin(time * 0.7) * 0.06
        this.group.position.y = Math.sin(time * 0.8) * 0.04
        scale = 0.82 + 0.18 * flipEase
      }
      this.group.scale.setScalar(scale)
      this.faceMat.opacity = easeOut(clamp(time / 0.3))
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

const PRODUCT_STAND_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'image', label: '产品图（透明 PNG 更佳）', type: 'asset', default: '' },
    { key: 'title', label: '标题', type: 'string', default: '新品首发' },
    { key: 'price', label: '价格 / 标签', type: 'string', default: '¥199' },
    { key: 'accent', label: '主色', type: 'color', default: '#38bdf8' },
  ],
  params: [
    { key: 'mode', label: '悬浮方式', type: 'enum', options: ['float', 'pulse', 'swing'], default: 'float' },
    { key: 'duration', label: '入场时长（秒）', type: 'number', min: 0.3, max: 4, step: 0.1, default: 1 },
  ],
}

const PRODUCT_STAND_CODE = `
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    this.product = null
    if (params.image && typeof host.loadImage === 'function') {
      try { this.product = await host.loadImage(String(params.image)) } catch (_) { this.product = null }
    }
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    const back = function (t) {
      if (t <= 0) return 0
      if (t >= 1) return 1
      const c1 = 1.70158
      const c3 = c1 + 1
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
    }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#38bdf8')
    const mode = String(p.mode ?? 'float')
    const dur = Math.max(0.2, Number(p.duration ?? 1))
    const enter = easeOut(clamp(time / 0.4))
    const cx = W / 2
    const floorY = H * 0.74
    const bg = ctx.createRadialGradient(cx, H * 0.5, H * 0.05, cx, H * 0.6, Math.max(W, H) * 0.75)
    bg.addColorStop(0, 'rgba(30,41,59,0.95)')
    bg.addColorStop(0.55, '#0b1220')
    bg.addColorStop(1, '#05070d')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)
    const glow = ctx.createRadialGradient(cx, floorY, 10, cx, floorY, Math.min(W, H) * 0.5)
    glow.addColorStop(0, accent)
    glow.addColorStop(0.35, 'rgba(0,0,0,0)')
    ctx.save()
    ctx.globalAlpha = 0.28 * enter
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
    // pedestal
    const pedW = Math.min(W * 0.46, H * 0.62)
    const pedH = pedW * 0.2
    ctx.save()
    ctx.globalAlpha = enter
    ctx.fillStyle = 'rgba(15,23,42,0.9)'
    ctx.beginPath()
    ctx.ellipse(cx, floorY + pedH * 0.55, pedW / 2, pedH / 2, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.lineWidth = Math.max(2, H * 0.004)
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'
    ctx.stroke()
    const pulse = 0.85 + 0.15 * Math.sin(time * 2.6)
    ctx.strokeStyle = accent
    ctx.shadowColor = accent
    ctx.shadowBlur = H * 0.03
    ctx.globalAlpha = enter * 0.75 * pulse
    ctx.beginPath()
    ctx.ellipse(cx, floorY + pedH * 0.55, pedW / 2 * pulse, pedH / 2 * pulse, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
    // product image
    const pop = back(clamp(time / dur))
    const bob = mode === 'float' ? Math.sin(time * 1.7) * H * 0.012 : 0
    const swing = mode === 'swing' ? Math.sin(time * 1.5) * 0.06 : 0
    const scalePulse = mode === 'pulse' ? 1 + 0.03 * Math.sin(time * 2.8) : 1
    const img = this.product
    const maxH = H * 0.44
    const maxW = W * 0.5
    if (img) {
      const fit = Math.min(maxW / img.width, maxH / img.height)
      const dw = img.width * fit * (0.8 + 0.2 * pop) * scalePulse
      const dh = img.height * fit * (0.8 + 0.2 * pop) * scalePulse
      const cyp = floorY - dh / 2 + bob
      ctx.save()
      ctx.globalAlpha = clamp(pop * 1.3)
      // shadow
      ctx.fillStyle = 'rgba(0,0,0,0.35)'
      ctx.beginPath()
      ctx.ellipse(cx, floorY + pedH * 0.32, dw * 0.36, pedH * 0.2, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.translate(cx, cyp)
      ctx.rotate(swing)
      ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh)
      ctx.restore()
    } else {
      ctx.save()
      ctx.globalAlpha = pop
      ctx.fillStyle = 'rgba(255,255,255,0.08)'
      ctx.beginPath()
      ctx.roundRect(cx - maxW * 0.35, floorY - maxH * 0.8, maxW * 0.7, maxH * 0.75, H * 0.03)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '700 ' + Math.round(H * 0.055) + 'px ' + family
      ctx.fillText('PRODUCT', cx, floorY - maxH * 0.42)
      ctx.restore()
    }
    // title
    const title = String(p.title ?? '').trim()
    if (title) {
      const ts = Math.max(18, Math.round(H * 0.06))
      ctx.save()
      ctx.globalAlpha = enter
      ctx.font = '800 ' + ts + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.shadowColor = 'rgba(0,0,0,0.4)'
      ctx.shadowBlur = ts * 0.3
      ctx.fillText(title, cx, H * 0.16 + (1 - enter) * H * 0.02)
      ctx.restore()
    }
    // price badge
    const price = String(p.price ?? '').trim()
    if (price) {
      const pp = easeOut(clamp((time - dur * 0.35) / 0.5))
      if (pp > 0) {
        const ps = Math.max(16, Math.round(H * 0.052))
        ctx.save()
        ctx.font = '800 ' + ps + 'px ' + family
        const padX = ps * 0.9
        const w = ctx.measureText(price).width + padX * 2
        const h = ps * 1.6
        const bx = cx - w / 2
        const by = H * 0.84 - h / 2
        ctx.globalAlpha = pp
        ctx.translate(cx, H * 0.84)
        const sc = 0.8 + 0.2 * back(pp)
        ctx.scale(sc, sc)
        ctx.translate(-cx, -H * 0.84)
        ctx.fillStyle = accent
        ctx.shadowColor = accent
        ctx.shadowBlur = h * 0.5
        ctx.beginPath()
        ctx.roundRect(bx, by, w, h, h / 2)
        ctx.fill()
        ctx.shadowColor = 'transparent'
        ctx.shadowBlur = 0
        ctx.fillStyle = '#0b1220'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(price, cx, H * 0.84 + ps * 0.04)
        ctx.restore()
      }
    }
  },
  dispose() {
    if (this.product && typeof this.product.close === 'function') this.product.close()
    this.product = null
  },
})
`

const ALBUM_CARD_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 5,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'cover', label: '专辑封面', type: 'asset', default: '' },
    { key: 'title', label: '歌曲 / 节目名', type: 'string', default: 'Night Drive' },
    { key: 'artist', label: '歌手 / 作者', type: 'string', default: 'VIVAT Radio' },
    { key: 'accent', label: '主色', type: 'color', default: '#f472b6' },
  ],
  params: [
    { key: 'style', label: '样式', type: 'enum', options: ['vinyl', 'bars', 'minimal'], default: 'vinyl' },
    { key: 'duration', label: '循环周期（秒）', type: 'number', min: 1, max: 30, step: 0.5, default: 5 },
  ],
}

const ALBUM_CARD_CODE = `
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    this.cover = null
    if (params.cover && typeof host.loadImage === 'function') {
      try { this.cover = await host.loadImage(String(params.cover)) } catch (_) { this.cover = null }
    }
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#f472b6')
    const style = String(p.style ?? 'vinyl')
    const dur = Math.max(0.5, Number(p.duration ?? 5))
    const loop = (time % dur) / dur
    const title = String(p.title ?? '').trim()
    const artist = String(p.artist ?? '').trim()
    const cover = this.cover
    const alphaIn = easeOut(clamp(time / 0.45))
    const drawCover = function (x, y, w, h, r) {
      ctx.save()
      ctx.shadowColor = 'rgba(0,0,0,0.45)'
      ctx.shadowBlur = h * 0.08
      ctx.shadowOffsetY = h * 0.03
      ctx.beginPath()
      ctx.roundRect(x, y, w, h, r)
      ctx.fillStyle = '#111827'
      ctx.fill()
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      ctx.shadowOffsetY = 0
      ctx.beginPath()
      ctx.roundRect(x, y, w, h, r)
      ctx.clip()
      if (cover) {
        const fit = Math.max(w / cover.width, h / cover.height)
        const dw = cover.width * fit
        const dh = cover.height * fit
        ctx.drawImage(cover, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
      } else {
        const g = ctx.createLinearGradient(x, y, x + w, y + h)
        g.addColorStop(0, '#1e293b')
        g.addColorStop(1, accent)
        ctx.fillStyle = g
        ctx.fillRect(x, y, w, h)
        ctx.fillStyle = 'rgba(255,255,255,0.85)'
        ctx.font = '700 ' + Math.round(h * 0.12) + 'px ' + family
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('ALBUM', x + w / 2, y + h / 2)
      }
      ctx.restore()
      ctx.lineWidth = Math.max(1, h * 0.01)
      ctx.strokeStyle = 'rgba(255,255,255,0.16)'
      ctx.beginPath()
      ctx.roundRect(x, y, w, h, r)
      ctx.stroke()
    }
    const drawVinyl = function (cx, cy, r) {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(time * 0.9)
      const g = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r)
      g.addColorStop(0, '#1f2937')
      g.addColorStop(1, '#030712')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,0.08)'
      ctx.lineWidth = Math.max(1, r * 0.015)
      for (let i = 1; i <= 5; i++) {
        ctx.beginPath()
        ctx.arc(0, 0, r * (0.45 + i * 0.09), 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#0b1220'
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.06, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    const drawBars = function (x, y, w, h, count) {
      for (let i = 0; i < count; i++) {
        const t = (i + 1) * 12.9898
        const ph = t - Math.floor(t)
        const lv = clamp(0.2 + 0.55 * Math.abs(Math.sin(time * 2.4 + i * 0.55 + ph * 1.3)) * (0.5 + 0.5 * Math.abs(Math.sin(time * 1.3 + i * 0.21))))
        const bw = w / count * 0.55
        const bh = Math.max(3, h * lv)
        const bx = x + i * (w / count) + (w / count - bw) / 2
        ctx.fillStyle = i / count <= loop ? accent : 'rgba(255,255,255,0.24)'
        ctx.beginPath()
        ctx.roundRect(bx, y + (h - bh) / 2, bw, bh, bw / 2)
        ctx.fill()
      }
    }
    const fitText = function (text, size, weight, maxW) {
      let s = size
      ctx.font = weight + ' ' + s + 'px ' + family
      while (s > 11 && ctx.measureText(text).width > maxW) {
        s = Math.round(s * 0.93)
        ctx.font = weight + ' ' + s + 'px ' + family
      }
      return s
    }
    ctx.save()
    ctx.globalAlpha = alphaIn
    ctx.translate(0, (1 - alphaIn) * H * 0.04)
    const landscape = W >= H * 1.05
    if (landscape) {
      const size = Math.min(H * 0.6, W * 0.32)
      const leftX = W * 0.08
      const top = H * 0.5 - size / 2
      if (style === 'vinyl') drawVinyl(leftX + size * 0.86 + Math.sin(time * 0.8) * size * 0.012, H * 0.5, size * 0.34)
      drawCover(leftX, top, size, size, size * 0.06)
      const textX = leftX + size + (style === 'vinyl' ? size * 0.34 : W * 0.045)
      const maxTextW = W - textX - W * 0.08
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      const titleSize = fitText(title || ' ', Math.max(20, Math.round(H * 0.075)), '800', maxTextW)
      ctx.fillStyle = '#ffffff'
      ctx.fillText(title, textX, H * 0.34)
      const artistSize = fitText(artist || ' ', Math.max(13, Math.round(H * 0.042)), '500', maxTextW)
      ctx.fillStyle = 'rgba(255,255,255,0.66)'
      ctx.fillText(artist, textX, H * 0.34 + titleSize * 0.95)
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(textX, H * 0.34 + titleSize * 0.95 + artistSize * 0.95, Math.min(maxTextW * 0.2, 120), Math.max(3, H * 0.005), 3)
      ctx.fill()
      const waveY = H * 0.62
      drawBars(textX, waveY, Math.min(maxTextW, W * 0.34), H * 0.11, style === 'bars' ? 26 : 18)
      const trackY = H * 0.78
      const trackW = Math.min(maxTextW, W * 0.34)
      ctx.fillStyle = 'rgba(255,255,255,0.16)'
      ctx.beginPath()
      ctx.roundRect(textX, trackY, trackW, Math.max(4, H * 0.007), 4)
      ctx.fill()
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(textX, trackY, Math.max(4, trackW * loop), Math.max(4, H * 0.007), 4)
      ctx.fill()
      ctx.beginPath()
      ctx.arc(textX + trackW * loop, trackY + Math.max(2, H * 0.0035), Math.max(5, H * 0.011), 0, Math.PI * 2)
      ctx.fill()
    } else {
      const size = Math.min(W * 0.56, H * 0.3)
      const leftX = W * 0.5 - size / 2 - (style === 'vinyl' ? size * 0.1 : 0)
      const top = H * 0.14
      if (style === 'vinyl') drawVinyl(leftX + size * 0.86, top + size * 0.5, size * 0.33)
      drawCover(leftX, top, size, size, size * 0.06)
      const textY = top + size + H * 0.09
      const maxW = W * 0.78
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const titleSize = fitText(title || ' ', Math.max(20, Math.round(H * 0.042)), '800', maxW)
      ctx.fillStyle = '#ffffff'
      ctx.fillText(title, W / 2, textY)
      ctx.fillStyle = 'rgba(255,255,255,0.66)'
      ctx.font = '500 ' + Math.round(titleSize * 0.56) + 'px ' + family
      ctx.fillText(artist, W / 2, textY + titleSize * 0.95)
      const waveY = textY + titleSize * 1.9
      drawBars(W * 0.12, waveY, W * 0.76, H * 0.09, style === 'bars' ? 24 : 18)
      const trackY = waveY + H * 0.115
      ctx.fillStyle = 'rgba(255,255,255,0.16)'
      ctx.beginPath()
      ctx.roundRect(W * 0.12, trackY, W * 0.76, Math.max(4, H * 0.004), 4)
      ctx.fill()
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(W * 0.12, trackY, Math.max(4, W * 0.76 * loop), Math.max(4, H * 0.004), 4)
      ctx.fill()
    }
    ctx.restore()
  },
  dispose() {
    if (this.cover && typeof this.cover.close === 'function') this.cover.close()
    this.cover = null
  },
})
`

const SCREEN_MOCKUP_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: true,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'image', label: '屏幕截图 / 画面', type: 'asset', default: '' },
    { key: 'video', label: '视频画面（优先于截图）', type: 'asset', default: '' },
    { key: 'title', label: '地址栏文字（浏览器）', type: 'string', default: 'vivat.ai' },
    { key: 'caption', label: '底部说明', type: 'string', default: '' },
    { key: 'accent', label: '主色', type: 'color', default: '#38bdf8' },
  ],
  params: [
    { key: 'device', label: '设备', type: 'enum', options: ['browser', 'phone', 'tablet'], default: 'browser' },
    { key: 'motion', label: '运镜', type: 'enum', options: ['float', 'sway', 'flip'], default: 'float' },
    { key: 'duration', label: '入场时长（秒）', type: 'number', min: 0.3, max: 4, step: 0.1, default: 1 },
  ],
}

const SCREEN_MOCKUP_CODE = `
(function () {
  function roundedShape(T, w, h, r) {
    const s = new T.Shape()
    const x = -w / 2, y = -h / 2
    const rr = Math.min(r, w / 2, h / 2)
    s.moveTo(x + rr, y)
    s.lineTo(x + w - rr, y)
    s.quadraticCurveTo(x + w, y, x + w, y + rr)
    s.lineTo(x + w, y + h - rr)
    s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
    s.lineTo(x + rr, y + h)
    s.quadraticCurveTo(x, y + h, x, y + h - rr)
    s.lineTo(x, y + rr)
    s.quadraticCurveTo(x, y, x + rr, y)
    return s
  }
  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2)
    ctx.beginPath()
    ctx.moveTo(x + rr, y)
    ctx.lineTo(x + w - rr, y)
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr)
    ctx.lineTo(x + w, y + h - rr)
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
    ctx.lineTo(x + rr, y + h)
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr)
    ctx.lineTo(x, y + rr)
    ctx.quadraticCurveTo(x, y, x + rr, y)
    ctx.closePath()
  }
  function createScreen(T, device, title, accent, family) {
    let cw = 1280, ch = 800
    if (device === 'phone') { cw = 720; ch = 1440 }
    else if (device === 'tablet') { cw = 930; ch = 1170 }
    const canvas = new OffscreenCanvas(cw, ch)
    const ctx = canvas.getContext('2d')
    const texture = new T.CanvasTexture(canvas)
    if ('SRGBColorSpace' in T) texture.colorSpace = T.SRGBColorSpace
    const draw = function (bitmap) {
      ctx.clearRect(0, 0, cw, ch)
      ctx.fillStyle = '#0b1220'
      ctx.fillRect(0, 0, cw, ch)
      let top = 0
      if (device === 'browser') top = 68
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, top, cw, ch - top)
      ctx.clip()
      if (bitmap && bitmap.width && bitmap.height) {
        const fit = Math.max(cw / bitmap.width, (ch - top) / bitmap.height)
        const dw = bitmap.width * fit
        const dh = bitmap.height * fit
        ctx.drawImage(bitmap, (cw - dw) / 2, top + (ch - top - dh) / 2, dw, dh)
      } else {
        const g = ctx.createLinearGradient(0, top, cw, ch)
        g.addColorStop(0, '#111827')
        g.addColorStop(1, accent)
        ctx.fillStyle = g
        ctx.fillRect(0, top, cw, ch - top)
        ctx.fillStyle = 'rgba(255,255,255,0.9)'
        ctx.font = '700 ' + Math.round(cw * 0.075) + 'px ' + family
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('SCREENSHOT', cw / 2, top + (ch - top) / 2)
      }
      ctx.restore()
      if (device === 'browser') {
        ctx.fillStyle = '#1e293b'
        ctx.fillRect(0, 0, cw, top)
        const colors = ['#f87171', '#fbbf24', '#34d399']
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = colors[i]
          ctx.beginPath()
          ctx.arc(42 + i * 34, top / 2, 10, 0, Math.PI * 2)
          ctx.fill()
        }
        roundRectPath(ctx, 170, top * 0.2, cw - 230, top * 0.6, top * 0.3)
        ctx.fillStyle = '#0f172a'
        ctx.fill()
        ctx.fillStyle = 'rgba(255,255,255,0.8)'
        ctx.font = '500 ' + Math.round(top * 0.36) + 'px ' + family
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(title || 'vivat.ai', 198, top * 0.52)
      } else if (device === 'phone') {
        roundRectPath(ctx, cw / 2 - 110, 26, 220, 34, 17)
        ctx.fillStyle = '#020617'
        ctx.fill()
      }
      texture.needsUpdate = true
    }
    draw(null)
    return { texture: texture, draw: draw }
  }
  function captionTexture(T, text, accent, family) {
    const cw = 1024
    const ch = 160
    const canvas = new OffscreenCanvas(cw, ch)
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, cw, ch)
    let size = 64
    ctx.font = '700 ' + size + 'px ' + family
    while (size > 24 && ctx.measureText(text).width > cw - 80) {
      size = Math.round(size * 0.92)
      ctx.font = '700 ' + size + 'px ' + family
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffffff'
    ctx.shadowColor = 'rgba(0,0,0,0.5)'
    ctx.shadowBlur = 16
    ctx.fillText(text, cw / 2, ch * 0.44)
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.roundRect(cw / 2 - 60, ch * 0.78, 120, 8, 4)
    ctx.fill()
    const texture = new T.CanvasTexture(canvas)
    if ('SRGBColorSpace' in T) texture.colorSpace = T.SRGBColorSpace
    texture.needsUpdate = true
    return texture
  }
  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing')
      this.width = host.width
      this.height = host.height
      this.params = params
      this.host = host
      this.videoRef = String(params.video ?? '').trim()
      const family = host.fontFamily
      if (!family) throw new Error('project font is not loaded for this motion component')
      const accent = String(params.accent ?? '#38bdf8')
      const device = String(params.device ?? 'browser')
      let bitmap = null
      if (params.image && typeof host.loadImage === 'function') {
        try { bitmap = await host.loadImage(String(params.image)) } catch (_) { bitmap = null }
      }
      const renderer = new T.WebGLRenderer({ canvas: host.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
      renderer.setPixelRatio(1)
      renderer.setSize(host.width, host.height, false)
      renderer.setClearColor(0x000000, 0)
      this.renderer = renderer
      const scene = new T.Scene()
      const aspect = host.width / host.height
      const camera = new T.PerspectiveCamera(38, aspect, 0.1, 100)
      this.scene = scene
      this.camera = camera
      const group = new T.Group()
      scene.add(group)
      this.group = group
      this.disposables = []
      let W = 2.4, H = 1.5, radius = 0.1
      if (device === 'phone') { W = 1.0; H = 2.0; radius = 0.14 }
      else if (device === 'tablet') { W = 1.55; H = 1.95; radius = 0.12 }
      const halfH = H * 0.5 + (String(params.caption ?? '').trim() ? 0.55 : 0.18)
      camera.position.set(0, 0, Math.max(3.0, halfH / Math.tan(19 * Math.PI / 180) * 1.08, W * 0.62 / (Math.tan(19 * Math.PI / 180) * Math.max(0.25, aspect))))
      const bodyGeo = new T.ExtrudeGeometry(roundedShape(T, W * 1.04, H * 1.03, radius), {
        depth: 0.08,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.025,
        bevelSegments: 2,
        curveSegments: 12,
        steps: 1,
      })
      bodyGeo.translate(0, 0, -0.02)
      const bodyMat = new T.MeshStandardMaterial({ color: new T.Color(0x0f172a), roughness: 0.3, metalness: 0.55 })
      const body = new T.Mesh(bodyGeo, bodyMat)
      group.add(body)
      this.disposables.push(bodyGeo, bodyMat)
      const screenApi = createScreen(T, device, String(params.title ?? ''), accent, family)
      screenApi.draw(bitmap)
      if (bitmap && typeof bitmap.close === 'function') bitmap.close()
      const texture = screenApi.texture
      this.screenDraw = screenApi.draw
      this.screenTexture = texture
      const screenGeo = new T.PlaneGeometry(W * 0.96, H * 0.96)
      const screenMat = new T.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false })
      const screen = new T.Mesh(screenGeo, screenMat)
      screen.position.z = 0.1
      screen.renderOrder = 2
      group.add(screen)
      this.disposables.push(texture, screenGeo, screenMat)
      this.screenMat = screenMat
      let captionMesh = null
      const caption = String(params.caption ?? '').trim()
      if (caption) {
        const ctex = captionTexture(T, caption, accent, family)
        const cgeo = new T.PlaneGeometry(2.2, 0.344)
        const cmat = new T.MeshBasicMaterial({ map: ctex, transparent: true, depthWrite: false, toneMapped: false })
        captionMesh = new T.Mesh(cgeo, cmat)
        captionMesh.position.set(0, -H / 2 - 0.28, 0.09)
        group.add(captionMesh)
        this.disposables.push(ctex, cgeo, cmat)
        this.captionMat = cmat
      }
      const glowGeo = new T.PlaneGeometry(W * 1.35, H * 1.25)
      const glowMat = new T.MeshBasicMaterial({ color: new T.Color(accent), transparent: true, opacity: 0.16, depthWrite: false })
      const glow = new T.Mesh(glowGeo, glowMat)
      glow.position.z = -0.12
      group.add(glow)
      this.disposables.push(glowGeo, glowMat)
      this.glowMat = glowMat
      const key = new T.DirectionalLight(0xffffff, 2.0)
      key.position.set(3, 4, 5)
      scene.add(key)
      const rim = new T.PointLight(new T.Color(accent), 12, 12)
      rim.position.set(-2.5, 2.5, 3.5)
      scene.add(rim)
      scene.add(new T.AmbientLight(0xffffff, 0.75))
    },
    async renderFrame(time) {
      const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
      const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
      const back = function (t) {
        if (t <= 0) return 0
        if (t >= 1) return 1
        const c1 = 1.70158
        const c3 = c1 + 1
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
      }
      const p = this.params
      const mode = String(p.motion ?? 'float')
      const dur = Math.max(0.2, Number(p.duration ?? 1))
      const enter = clamp(time / dur)
      const eased = easeOut(enter)
      let scale = 0.78 + 0.22 * back(enter)
      if (mode === 'float') {
        this.group.rotation.y = Math.sin(time * 0.85) * 0.26
        this.group.rotation.x = Math.sin(time * 0.65) * 0.1
        this.group.position.y = Math.sin(time * 0.75) * 0.05
      } else if (mode === 'sway') {
        this.group.rotation.y = Math.sin(time * 1.05) * 0.62
        this.group.rotation.z = Math.sin(time * 1.05) * 0.05
        this.group.position.y = Math.sin(time * 1.05) * 0.03
      } else {
        this.group.rotation.y = (1 - eased) * Math.PI * 0.85 + Math.sin(time * 0.85) * 0.16
        this.group.rotation.x = Math.sin(time * 0.65) * 0.05
        scale = 0.8 + 0.2 * eased
      }
      this.group.scale.setScalar(scale)
      const a = easeOut(clamp(time / 0.35))
      this.screenMat.opacity = a
      this.glowMat.opacity = 0.16 * a
      if (this.captionMat) this.captionMat.opacity = a
      if (this.videoRef && this.host && typeof this.host.videoFrame === 'function') {
        let frame = null
        try { frame = await this.host.videoFrame(this.videoRef, time) } catch (_) { frame = null }
        if (frame) {
          this.screenDraw(frame)
          if (typeof frame.close === 'function') frame.close()
        }
      }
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

const BEFORE_AFTER_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'before', label: 'Before 图片', type: 'asset', default: '' },
    { key: 'after', label: 'After 图片', type: 'asset', default: '' },
    { key: 'beforeLabel', label: 'Before 标签', type: 'string', default: 'BEFORE' },
    { key: 'afterLabel', label: 'After 标签', type: 'string', default: 'AFTER' },
    { key: 'accent', label: '主色', type: 'color', default: '#ffffff' },
  ],
  params: [
    { key: 'mode', label: '模式', type: 'enum', options: ['wipe', 'slider'], default: 'wipe' },
    { key: 'direction', label: '方向', type: 'enum', options: ['left-to-right', 'right-to-left', 'top-to-bottom'], default: 'left-to-right' },
    { key: 'duration', label: '对比时长（秒）', type: 'number', min: 0.5, max: 20, step: 0.1, default: 3 },
    { key: 'showLabels', label: '显示标签', type: 'boolean', default: true },
  ],
}

const BEFORE_AFTER_CODE = `
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    const load = async function (ref) {
      if (!ref || typeof host.loadImage !== 'function') return null
      try { return await host.loadImage(String(ref)) } catch (_) { return null }
    }
    this.beforeImg = await load(params.before)
    this.afterImg = await load(params.after)
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const smooth = function (t) { return t * t * (3 - 2 * t) }
    ctx.clearRect(0, 0, W, H)
    const accent = String(p.accent ?? '#ffffff')
    const mode = String(p.mode ?? 'wipe')
    const dir = String(p.direction ?? 'left-to-right')
    const dur = Math.max(0.2, Number(p.duration ?? 3))
    const k = smooth(clamp(time / dur))
    const drawCover = function (img, fallbackA, fallbackB, label) {
      if (img) {
        const fit = Math.max(W / img.width, H / img.height)
        const dw = img.width * fit
        const dh = img.height * fit
        ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh)
      } else {
        const g = ctx.createLinearGradient(0, 0, W, H)
        g.addColorStop(0, fallbackA)
        g.addColorStop(1, fallbackB)
        ctx.fillStyle = g
        ctx.fillRect(0, 0, W, H)
        ctx.fillStyle = 'rgba(255,255,255,0.85)'
        ctx.font = '800 ' + Math.round(Math.min(W, H) * 0.09) + 'px ' + family
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(label, W / 2, H / 2)
      }
    }
    drawCover(this.beforeImg, '#334155', '#0f172a', 'BEFORE')
    ctx.save()
    if (dir === 'left-to-right') {
      ctx.beginPath()
      ctx.rect(0, 0, W * k, H)
    } else if (dir === 'right-to-left') {
      ctx.beginPath()
      ctx.rect(W * (1 - k), 0, W * k, H)
    } else {
      ctx.beginPath()
      ctx.rect(0, 0, W, H * k)
    }
    ctx.clip()
    drawCover(this.afterImg, '#0ea5e9', '#7c3aed', 'AFTER')
    ctx.restore()
    const horizontal = dir !== 'top-to-bottom'
    const edge = dir === 'left-to-right' ? W * k : dir === 'right-to-left' ? W * (1 - k) : H * k
    if (mode === 'slider' || k > 0.02) {
      ctx.save()
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'
      ctx.lineWidth = Math.max(2, Math.min(W, H) * 0.0035)
      ctx.shadowColor = 'rgba(0,0,0,0.5)'
      ctx.shadowBlur = 8
      ctx.beginPath()
      if (horizontal) {
        ctx.moveTo(edge, 0)
        ctx.lineTo(edge, H)
      } else {
        ctx.moveTo(0, edge)
        ctx.lineTo(W, edge)
      }
      ctx.stroke()
      ctx.restore()
      if (mode === 'slider') {
        const r = Math.max(14, Math.min(W, H) * 0.04)
        const hx = horizontal ? edge : W / 2
        const hy = horizontal ? H / 2 : edge
        ctx.save()
        ctx.fillStyle = accent
        ctx.shadowColor = 'rgba(0,0,0,0.45)'
        ctx.shadowBlur = 12
        ctx.beginPath()
        ctx.arc(hx, hy, r, 0, Math.PI * 2)
        ctx.fill()
        ctx.shadowColor = 'transparent'
        ctx.shadowBlur = 0
        ctx.strokeStyle = '#0f172a'
        ctx.lineWidth = Math.max(2, r * 0.14)
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        const s = r * 0.36
        ctx.beginPath()
        ctx.moveTo(hx - s * 0.5, hy - s)
        ctx.lineTo(hx - s * 1.3, hy)
        ctx.lineTo(hx - s * 0.5, hy + s)
        ctx.moveTo(hx + s * 0.5, hy - s)
        ctx.lineTo(hx + s * 1.3, hy)
        ctx.lineTo(hx + s * 0.5, hy + s)
        ctx.stroke()
        ctx.restore()
      }
    }
    if (p.showLabels !== false) {
      const labelSize = Math.max(12, Math.round(Math.min(W, H) * 0.042))
      const padX = labelSize * 0.75
      const padY = labelSize * 0.4
      const drawLabel = function (text, x, y, rightAlign) {
        if (!text) return
        ctx.save()
        ctx.font = '700 ' + labelSize + 'px ' + family
        const tw = ctx.measureText(text).width
        const bw = tw + padX * 2
        const bh = labelSize + padY * 2
        const bx = rightAlign ? x - bw : x
        const by = y
        ctx.fillStyle = 'rgba(15,23,42,0.72)'
        ctx.beginPath()
        ctx.roundRect(bx, by, bw, bh, bh * 0.3)
        ctx.fill()
        ctx.lineWidth = Math.max(1, labelSize * 0.06)
        ctx.strokeStyle = 'rgba(255,255,255,0.25)'
        ctx.stroke()
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(text, bx + padX, by + bh / 2 + labelSize * 0.03)
        ctx.restore()
      }
      const margin = Math.min(W, H) * 0.05
      const beforeLabel = String(p.beforeLabel ?? '').trim()
      const afterLabel = String(p.afterLabel ?? '').trim()
      if (dir === 'right-to-left') {
        drawLabel(beforeLabel, margin, margin, false)
        drawLabel(afterLabel, W - margin, margin, true)
      } else {
        drawLabel(beforeLabel, margin, margin, false)
        drawLabel(afterLabel, W - margin, margin, true)
      }
    }
  },
  dispose() {
    if (this.beforeImg && typeof this.beforeImg.close === 'function') this.beforeImg.close()
    if (this.afterImg && typeof this.afterImg.close === 'function') this.afterImg.close()
    this.beforeImg = null
    this.afterImg = null
  },
})
`

const PHOTO_WALL_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: true,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 5,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'images', label: '图片列表（每行 图片|说明，最多 6 张）', type: 'multiline', default: '' },
    { key: 'title', label: '标题（可空）', type: 'string', default: 'MEMORIES' },
    { key: 'accent', label: '主色', type: 'color', default: '#38bdf8' },
  ],
  params: [
    { key: 'motion', label: '运镜', type: 'enum', options: ['orbit', 'pan', 'float'], default: 'orbit' },
    { key: 'duration', label: '入场时长（秒）', type: 'number', min: 0.3, max: 8, step: 0.1, default: 1.2 },
    { key: 'gap', label: '卡片间距', type: 'number', min: 0.9, max: 2.4, step: 0.05, default: 1.45 },
  ],
}

const PHOTO_WALL_CODE = `
(function () {
  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2)
    ctx.beginPath()
    ctx.moveTo(x + rr, y)
    ctx.lineTo(x + w - rr, y)
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr)
    ctx.lineTo(x + w, y + h - rr)
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
    ctx.lineTo(x + rr, y + h)
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr)
    ctx.lineTo(x, y + rr)
    ctx.quadraticCurveTo(x, y, x + rr, y)
    ctx.closePath()
  }
  function cardTexture(T, bitmap, caption, accent, family) {
    const cw = 600
    const ch = 750
    const canvas = new OffscreenCanvas(cw, ch)
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, cw, ch)
    roundRectPath(ctx, 0, 0, cw, ch, 34)
    ctx.fillStyle = '#f8fafc'
    ctx.fill()
    const px = 34, py = 34, pw = cw - 68, ph = 560
    ctx.save()
    roundRectPath(ctx, px, py, pw, ph, 20)
    ctx.clip()
    if (bitmap) {
      const fit = Math.max(pw / bitmap.width, ph / bitmap.height)
      const dw = bitmap.width * fit
      const dh = bitmap.height * fit
      ctx.drawImage(bitmap, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh)
    } else {
      const g = ctx.createLinearGradient(px, py, px + pw, py + ph)
      g.addColorStop(0, '#1e293b')
      g.addColorStop(1, accent)
      ctx.fillStyle = g
      ctx.fillRect(px, py, pw, ph)
      ctx.fillStyle = 'rgba(255,255,255,0.85)'
      ctx.font = '700 56px ' + family
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('PHOTO', cw / 2, py + ph / 2)
    }
    ctx.restore()
    if (caption) {
      let size = 44
      ctx.font = '700 ' + size + 'px ' + family
      while (size > 22 && ctx.measureText(caption).width > pw) {
        size = Math.round(size * 0.92)
        ctx.font = '700 ' + size + 'px ' + family
      }
      ctx.fillStyle = '#0f172a'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(caption, cw / 2, 650)
    }
    roundRectPath(ctx, cw / 2 - 44, 700, 88, 7, 3)
    ctx.fillStyle = accent
    ctx.fill()
    const texture = new T.CanvasTexture(canvas)
    if ('SRGBColorSpace' in T) texture.colorSpace = T.SRGBColorSpace
    texture.needsUpdate = true
    return texture
  }
  function titleTexture(T, text, family) {
    const cw = 1024, ch = 140
    const canvas = new OffscreenCanvas(cw, ch)
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, cw, ch)
    let size = 76
    ctx.font = '800 ' + size + 'px ' + family
    while (size > 28 && ctx.measureText(text).width > cw - 40) {
      size = Math.round(size * 0.92)
      ctx.font = '800 ' + size + 'px ' + family
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffffff'
    ctx.shadowColor = 'rgba(0,0,0,0.5)'
    ctx.shadowBlur = 18
    ctx.fillText(text, cw / 2, ch / 2)
    const texture = new T.CanvasTexture(canvas)
    if ('SRGBColorSpace' in T) texture.colorSpace = T.SRGBColorSpace
    texture.needsUpdate = true
    return texture
  }
  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing')
      this.width = host.width
      this.height = host.height
      this.params = params
      const family = host.fontFamily
      if (!family) throw new Error('project font is not loaded for this motion component')
      const accent = String(params.accent ?? '#38bdf8')
      const entries = []
      const lines = String(params.images ?? '').split(String.fromCharCode(10))
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed) continue
        const sep = trimmed.indexOf('|')
        entries.push({ ref: sep >= 0 ? trimmed.slice(0, sep).trim() : trimmed, caption: sep >= 0 ? trimmed.slice(sep + 1).trim() : '' })
        if (entries.length >= 6) break
      }
      const loaded = []
      for (const entry of entries) {
        let bmp = null
        if (entry.ref && typeof host.loadImage === 'function') {
          try { bmp = await host.loadImage(entry.ref) } catch (_) { bmp = null }
        }
        loaded.push({ bitmap: bmp, caption: entry.caption })
      }
      const renderer = new T.WebGLRenderer({ canvas: host.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
      renderer.setPixelRatio(1)
      renderer.setSize(host.width, host.height, false)
      renderer.setClearColor(0x000000, 0)
      this.renderer = renderer
      const scene = new T.Scene()
      const aspect = host.width / host.height
      const n = Math.max(1, loaded.length)
      const gap = Math.max(0.8, Number(params.gap ?? 1.45))
      const cardW = 1.15
      const cardH = 1.44
      const span = Math.max(cardW, (n - 1) * gap + cardW)
      const camera = new T.PerspectiveCamera(38, aspect, 0.1, 100)
      const needZ = Math.max(3.4, (span * 0.6) / (Math.tan(19 * Math.PI / 180) * Math.max(0.25, aspect)), (cardH * 0.6 + 0.95) / Math.tan(19 * Math.PI / 180))
      camera.position.set(0, 0, needZ)
      this.scene = scene
      this.camera = camera
      const group = new T.Group()
      scene.add(group)
      this.group = group
      this.disposables = []
      this.cards = []
      if (loaded.length === 0) {
        const tex = cardTexture(T, null, '', accent, family)
        const geo = new T.PlaneGeometry(cardW, cardH)
        const mat = new T.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false })
        const mesh = new T.Mesh(geo, mat)
        group.add(mesh)
        this.cards.push({ mesh: mesh, mat: mat, baseY: 0, baseZ: 0, baseRot: 0 })
        this.disposables.push(tex, geo, mat)
      } else {
        for (let i = 0; i < loaded.length; i++) {
          const entry = loaded[i]
          const tex = cardTexture(T, entry.bitmap, entry.caption, accent, family)
          if (entry.bitmap && typeof entry.bitmap.close === 'function') entry.bitmap.close()
          const geo = new T.PlaneGeometry(cardW, cardH)
          const mat = new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })
          const mesh = new T.Mesh(geo, mat)
          const bx = (i - (loaded.length - 1) / 2) * gap
          const by = (i % 2 === 0 ? 0.12 : -0.1)
          const bz = (i % 2 === 0 ? 0.1 : -0.22)
          mesh.position.set(bx, by, bz)
          mesh.rotation.y = (i - (loaded.length - 1) / 2) * -0.08
          mesh.rotation.z = (i % 2 === 0 ? -0.025 : 0.025)
          group.add(mesh)
          this.cards.push({ mesh: mesh, mat: mat, baseY: by, baseZ: bz, baseRot: mesh.rotation.y, phase: i * 0.9 })
          this.disposables.push(tex, geo, mat)
        }
      }
      const title = String(params.title ?? '').trim()
      if (title) {
        const ttex = titleTexture(T, title, family)
        const tgeo = new T.PlaneGeometry(2.6, 0.355)
        const tmat = new T.MeshBasicMaterial({ map: ttex, transparent: true, depthWrite: false, toneMapped: false })
        const tmesh = new T.Mesh(tgeo, tmat)
        tmesh.position.set(0, cardH * 0.5 + 0.55, 0.1)
        group.add(tmesh)
        this.disposables.push(ttex, tgeo, tmat)
        this.titleMat = tmat
      }
      scene.add(new T.AmbientLight(0xffffff, 1))
    },
    renderFrame(time) {
      const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
      const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
      const back = function (t) {
        if (t <= 0) return 0
        if (t >= 1) return 1
        const c1 = 1.70158
        const c3 = c1 + 1
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
      }
      const p = this.params
      const mode = String(p.motion ?? 'orbit')
      const dur = Math.max(0.2, Number(p.duration ?? 1.2))
      const enter = clamp(time / dur)
      const eased = easeOut(enter)
      this.group.scale.setScalar(0.84 + 0.16 * back(enter))
      if (mode === 'orbit') {
        this.group.rotation.y = Math.sin(time * 0.55) * 0.34
        this.group.rotation.x = Math.sin(time * 0.4) * 0.05
        this.group.position.x = Math.sin(time * 0.35) * 0.25
      } else if (mode === 'pan') {
        this.group.rotation.y = Math.sin(time * 0.45) * 0.12
        this.group.position.x = Math.sin(time * 0.7) * 0.55
      } else {
        this.group.rotation.y = Math.sin(time * 0.6) * 0.18
        this.group.rotation.x = Math.sin(time * 0.5) * 0.06
        this.group.position.y = Math.sin(time * 0.8) * 0.06
      }
      const a = easeOut(clamp(time / 0.35))
      for (const c of this.cards) {
        c.mat.opacity = a
        if (mode === 'float') {
          c.mesh.position.y = c.baseY + Math.sin(time * 1.1 + c.phase) * 0.05
          c.mesh.rotation.y = c.baseRot + Math.sin(time * 0.7 + c.phase) * 0.06
        }
      }
      if (this.titleMat) this.titleMat.opacity = a
      this.globalAlpha = eased
      this.renderer.render(this.scene, this.camera)
    },
    dispose() {
      for (const item of this.disposables ?? []) {
        if (item && typeof item.dispose === 'function') item.dispose()
      }
      this.disposables = []
      this.cards = []
      this.renderer?.dispose?.()
      this.renderer = null
    },
  })
})()
`

const PREVIZ_DEFAULT_SCENE = {
  background: '#05070d',
  ground: { color: '#0f172a', grid: true },
  objects: [
    {
      name: 'Hero',
      shape: 'actor',
      color: '#38bdf8',
      at: [-0.9, 0, 0],
      size: [0.6, 1.7, 0.6],
      anim: [
        [0, -0.9, 0, 0],
        [4, 0.7, 0, 0.5],
      ],
    },
    { name: 'Box', shape: 'box', color: '#f59e0b', at: [1.7, 0.5, -0.9], size: [1, 1, 1] },
  ],
  lights: [{ color: '#ffffff', intensity: 2, at: [3, 5, 4] }],
}

const PREVIZ_DEFAULT_CAMERA = [
  { t: 0, pos: [0, 2.3, 6.8], look: [0, 0.9, 0], fov: 40 },
  { t: 4, pos: [1.6, 1.9, 5.2], look: [0, 0.9, 0.2], fov: 36 },
]

const PREVIZ_SHOT_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: true,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'scene', label: '场景 JSON（objects/lights/ground/background；actor 可加 action: stand|walk|run|wave|point|talk|sit）', type: 'multiline', default: JSON.stringify(PREVIZ_DEFAULT_SCENE, null, 2) },
    { key: 'camera', label: '相机关键帧 JSON（t/pos/look/fov）', type: 'multiline', default: JSON.stringify(PREVIZ_DEFAULT_CAMERA, null, 2) },
    { key: 'backdrop', label: '场景图背景（生图直出的宽幅图即可，可选）', type: 'asset', default: '' },
    { key: 'shot', label: '镜号 / 镜头名（HUD）', type: 'string', default: 'SHOT 01 · TRACKING' },
    { key: 'notes', label: '镜头说明（HUD）', type: 'string', default: '35mm · dolly in · previz' },
  ],
  params: [
    { key: 'grid', label: '地面网格', type: 'boolean', default: true },
    { key: 'hud', label: '镜头 HUD', type: 'boolean', default: true },
    { key: 'transparent', label: '透明背景（叠加实拍/底图）', type: 'boolean', default: false },
    { key: 'backdropMode', label: '场景图方式', type: 'enum', options: ['cylinder', 'screen'], default: 'cylinder' },
    { key: 'backdropRotation', label: '场景图旋转（度）', type: 'number', min: -180, max: 180, step: 5, default: 0 },
    { key: 'backdropDim', label: '场景图压暗', type: 'number', min: 0, max: 0.8, step: 0.05, default: 0.2 },
    { key: 'duration', label: '镜头时长（秒，HUD 进度）', type: 'number', min: 0.5, max: 120, step: 0.5, default: 4 },
  ],
}

const PREVIZ_SHOT_CODE = `
(function () {
  function hexNumber(hex) {
    const s = String(hex || '#94a3b8').replace('#', '')
    const full = s.length === 3 ? s.split('').map(function (c) { return c + c }).join('') : s
    const n = parseInt(full, 16)
    return isFinite(n) && full.length === 6 ? n : 0x94a3b8
  }
  function parseJSON(value, fallback) {
    try {
      if (typeof value === 'string') {
        const trimmed = value.trim()
        if (!trimmed) return fallback
        return JSON.parse(trimmed)
      }
      if (value && typeof value === 'object') return value
    } catch (_) {}
    return fallback
  }
  function sampleAnim(anim, time, fallback) {
    if (!Array.isArray(anim) || anim.length === 0) return fallback
    const pts = anim.filter(function (p) { return Array.isArray(p) && p.length >= 4 })
    if (pts.length === 0) return fallback
    if (time <= Number(pts[0][0])) return [Number(pts[0][1]), Number(pts[0][2]), Number(pts[0][3])]
    const last = pts[pts.length - 1]
    if (time >= Number(last[0])) return [Number(last[1]), Number(last[2]), Number(last[3])]
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]
      const b = pts[i + 1]
      if (time >= Number(a[0]) && time <= Number(b[0])) {
        const span = Number(b[0]) - Number(a[0])
        const k = span > 0 ? (time - Number(a[0])) / span : 1
        return [Number(a[1]) + (Number(b[1]) - Number(a[1])) * k, Number(a[2]) + (Number(b[2]) - Number(a[2])) * k, Number(a[3]) + (Number(b[3]) - Number(a[3])) * k]
      }
    }
    return [Number(last[1]), Number(last[2]), Number(last[3])]
  }
  function sampleCamera(keys, time) {
    const list = (Array.isArray(keys) ? keys : []).filter(function (k) { return k && Array.isArray(k.pos) && k.pos.length >= 3 }).slice().sort(function (a, b) { return Number(a.t || 0) - Number(b.t || 0) })
    if (list.length === 0) return { pos: [0, 2.3, 6.8], look: [0, 0.9, 0], fov: 40 }
    function read(k) {
      const pos = k.pos.map(Number)
      const look = Array.isArray(k.look) && k.look.length >= 3 ? k.look.map(Number) : [0, 0.9, 0]
      const fov = Math.max(12, Math.min(100, Number(k.fov ?? 40)))
      return { pos: pos, look: look, fov: fov }
    }
    const first = read(list[0])
    if (time <= Number(list[0].t || 0)) return first
    const last = read(list[list.length - 1])
    if (time >= Number(list[list.length - 1].t || 0)) return last
    for (let i = 0; i < list.length - 1; i++) {
      const t0 = Number(list[i].t || 0)
      const t1 = Number(list[i + 1].t || 0)
      if (time >= t0 && time <= t1) {
        const a = read(list[i])
        const b = read(list[i + 1])
        const k = t1 > t0 ? (time - t0) / (t1 - t0) : 1
        return {
          pos: [a.pos[0] + (b.pos[0] - a.pos[0]) * k, a.pos[1] + (b.pos[1] - a.pos[1]) * k, a.pos[2] + (b.pos[2] - a.pos[2]) * k],
          look: [a.look[0] + (b.look[0] - a.look[0]) * k, a.look[1] + (b.look[1] - a.look[1]) * k, a.look[2] + (b.look[2] - a.look[2]) * k],
          fov: a.fov + (b.fov - a.fov) * k,
        }
      }
    }
    return last
  }
  function animateActorRig(rig, spec, time) {
    const action = String(spec.action || (Array.isArray(spec.anim) && spec.anim.length >= 2 ? 'walk' : 'stand')).toLowerCase()
    const t = time + (Number(spec.phase ?? 0) || 0)
    const ua = rig.upperArmL, ub = rig.upperArmR, fa = rig.forearmL, fb = rig.forearmR
    const hl = rig.hipL, hr = rig.hipR, sl = rig.shinL, sr = rig.shinR
    const pelvis = rig.pelvis, chest = rig.chest, headG = rig.head
    pelvis.position.y = rig.pelvisY
    pelvis.rotation.set(0, 0, 0)
    chest.rotation.set(0, 0, 0)
    headG.rotation.set(0, 0, 0)
    const limbs = [ua, ub, fa, fb, hl, hr, sl, sr]
    for (let i = 0; i < limbs.length; i++) limbs[i].rotation.set(0, 0, 0)
    ua.rotation.z = -0.08
    ub.rotation.z = 0.08
    if (action === 'walk' || action === 'run') {
      const run = action === 'run'
      const ph = t * (run ? 9.8 : 6.2)
      const s = Math.sin(ph)
      const sw = run ? 0.95 : 0.55
      hl.rotation.x = -sw * s
      hr.rotation.x = sw * s
      sl.rotation.x = Math.max(0, Math.sin(ph + 0.75)) * (run ? 1.35 : 0.85)
      sr.rotation.x = Math.max(0, Math.sin(ph + 0.75 + Math.PI)) * (run ? 1.35 : 0.85)
      const armSw = run ? 0.85 : 0.5
      ua.rotation.x = armSw * s
      ub.rotation.x = -armSw * s
      ua.rotation.z = -0.1
      ub.rotation.z = 0.1
      fa.rotation.x = -(run ? 1.05 : 0.38) - (run ? 0.25 : 0.12) * Math.max(0, s)
      fb.rotation.x = -(run ? 1.05 : 0.38) - (run ? 0.25 : 0.12) * Math.max(0, -s)
      chest.rotation.x = run ? 0.24 : 0.07
      chest.rotation.y = s * (run ? 0.1 : 0.06)
      pelvis.rotation.y = -s * (run ? 0.12 : 0.07)
      pelvis.position.y = rig.pelvisY + Math.abs(Math.sin(ph)) * rig.h * (run ? 0.035 : 0.018) - (run ? rig.h * 0.015 : 0)
    } else if (action === 'wave') {
      const wv = Math.sin(t * 7.5)
      ub.rotation.z = 2.15 + 0.24 * wv
      ub.rotation.x = -0.12
      fb.rotation.z = 0.35 + 0.22 * wv
      fb.rotation.x = -0.18
      headG.rotation.z = 0.06 * Math.sin(t * 2.0)
      chest.rotation.y = -0.08
      pelvis.position.y = rig.pelvisY + Math.sin(t * 2.2) * rig.h * 0.004
    } else if (action === 'point') {
      ub.rotation.x = -1.45
      ub.rotation.z = 0.12
      fb.rotation.x = -0.05
      headG.rotation.x = 0.05
      chest.rotation.y = -0.1
    } else if (action === 'talk') {
      const g = Math.sin(t * 3.4)
      const g2 = Math.sin(t * 4.3 + 1.1)
      ua.rotation.x = -0.35 + g * 0.16
      ub.rotation.x = -0.35 - g2 * 0.16
      ua.rotation.z = -0.22
      ub.rotation.z = 0.22
      fa.rotation.x = -0.95 + g * 0.24
      fb.rotation.x = -0.95 - g2 * 0.24
      headG.rotation.x = 0.04 * Math.sin(t * 2.2)
      chest.rotation.y = 0.05 * Math.sin(t * 1.8)
      pelvis.position.y = rig.pelvisY + 0.004 * rig.h * Math.sin(t * 2.6)
    } else if (action === 'sit') {
      pelvis.position.y = rig.h * 0.26 + Math.sin(t * 1.6) * rig.h * 0.003
      hl.rotation.x = -1.45
      hr.rotation.x = -1.45
      sl.rotation.x = 1.45
      sr.rotation.x = 1.45
      hl.rotation.z = -0.06
      hr.rotation.z = 0.06
      ua.rotation.x = -0.25
      ub.rotation.x = -0.25
      ua.rotation.z = -0.12
      ub.rotation.z = 0.12
      fa.rotation.x = -0.7
      fb.rotation.x = -0.7
      chest.rotation.x = 0.04
    } else if (action === 'idle') {
      pelvis.position.y = rig.pelvisY + Math.sin(t * 1.8) * rig.h * 0.005
      chest.rotation.z = Math.sin(t * 0.9) * 0.025
      headG.rotation.y = Math.sin(t * 0.7) * 0.12
      ua.rotation.x = 0.04 * Math.sin(t * 1.5)
      ub.rotation.x = -0.04 * Math.sin(t * 1.5)
    } else {
      pelvis.position.y = rig.pelvisY + Math.sin(t * 1.6) * rig.h * 0.003
      headG.rotation.y = Math.sin(t * 0.6) * 0.05
    }
  }
  function makeObject(T, spec) {
    const color = new T.Color(spec.color || '#94a3b8')
    const mat = new T.MeshStandardMaterial({ color: color, roughness: 0.55, metalness: 0.05 })
    const size = Array.isArray(spec.size) && spec.size.length >= 3 ? spec.size.map(Number) : [0.6, 1.4, 0.6]
    const w = Math.max(0.05, size[0]), h = Math.max(0.05, size[1]), d = Math.max(0.05, size[2])
    const shape = String(spec.shape || 'box')
    const group = new T.Group()
    const parts = []
    if (shape === 'actor') {
      const widthScale = Math.max(0.6, Math.min(1.6, w / 0.6))
      const thighLen = h * 0.235
      const shinLen = h * 0.225
      const footH = h * 0.035
      const footLen = h * 0.09
      const hipY = thighLen + shinLen + footH
      const torsoLen = h * 0.3
      const torsoR = Math.max(0.06, w * 0.27)
      const limbR = Math.max(0.035, w * 0.085)
      const headR = Math.max(0.09, h * 0.082)
      const neckLen = h * 0.03
      const shoulderHalf = Math.max(limbR * 1.4, h * 0.115 * widthScale)
      const hipHalf = Math.max(limbR, h * 0.062 * widthScale)
      const upperArmLen = h * 0.175
      const forearmLen = h * 0.16
      function addCapsule(parent, radius, length, y) {
        const geo = new T.CapsuleGeometry(radius, Math.max(0.01, length - radius * 2), 4, 10)
        parts.push(geo)
        const mesh = new T.Mesh(geo, mat)
        mesh.position.y = y
        parent.add(mesh)
        return mesh
      }
      const pelvis = new T.Group()
      pelvis.position.y = hipY
      group.add(pelvis)
      const torsoGeo = new T.CapsuleGeometry(Math.min(torsoR, torsoLen * 0.45), Math.max(0.01, torsoLen - Math.min(torsoR, torsoLen * 0.45) * 2), 4, 12)
      parts.push(torsoGeo)
      const torsoMesh = new T.Mesh(torsoGeo, mat)
      torsoMesh.position.y = torsoLen * 0.5
      pelvis.add(torsoMesh)
      const chest = new T.Group()
      chest.position.y = torsoLen
      pelvis.add(chest)
      const headG = new T.Group()
      headG.position.y = neckLen
      chest.add(headG)
      const neckGeo = new T.CylinderGeometry(limbR * 0.72, limbR * 0.82, neckLen + torsoR * 0.25, 12)
      parts.push(neckGeo)
      const neckMesh = new T.Mesh(neckGeo, mat)
      neckMesh.position.y = (neckLen + torsoR * 0.25) / 2 - torsoR * 0.1
      chest.add(neckMesh)
      const headGeo = new T.SphereGeometry(headR, 20, 14)
      parts.push(headGeo)
      const headMesh = new T.Mesh(headGeo, mat)
      headMesh.position.y = neckLen + headR * 0.82
      headG.add(headMesh)
      const noseGeo = new T.ConeGeometry(headR * 0.22, headR * 0.68, 10)
      parts.push(noseGeo)
      const noseMesh = new T.Mesh(noseGeo, mat)
      noseMesh.rotation.x = Math.PI / 2
      noseMesh.position.set(0, neckLen + headR * 0.82, headR * 0.92)
      headG.add(noseMesh)
      const rig = { pelvis: pelvis, pelvisY: hipY, chest: chest, head: headG, h: h, upperArmL: null, upperArmR: null, forearmL: null, forearmR: null, hipL: null, hipR: null, shinL: null, shinR: null }
      for (const side of [-1, 1]) {
        const shoulder = new T.Group()
        shoulder.position.set(side * shoulderHalf, -torsoLen * 0.06, 0)
        chest.add(shoulder)
        addCapsule(shoulder, limbR * 0.92, upperArmLen, -upperArmLen / 2)
        const elbow = new T.Group()
        elbow.position.y = -upperArmLen
        shoulder.add(elbow)
        addCapsule(elbow, limbR * 0.82, forearmLen, -forearmLen / 2)
        const handGeo = new T.SphereGeometry(limbR * 1.05, 12, 10)
        parts.push(handGeo)
        const hand = new T.Mesh(handGeo, mat)
        hand.position.y = -forearmLen - limbR * 0.55
        elbow.add(hand)
        if (side < 0) { rig.upperArmL = shoulder; rig.forearmL = elbow } else { rig.upperArmR = shoulder; rig.forearmR = elbow }
      }
      for (const side of [-1, 1]) {
        const hip = new T.Group()
        hip.position.set(side * hipHalf, 0, 0)
        pelvis.add(hip)
        addCapsule(hip, limbR, thighLen, -thighLen / 2)
        const knee = new T.Group()
        knee.position.y = -thighLen
        hip.add(knee)
        addCapsule(knee, limbR * 0.9, shinLen, -shinLen / 2)
        const footGeo = new T.BoxGeometry(limbR * 2.4, footH, footLen)
        parts.push(footGeo)
        const foot = new T.Mesh(footGeo, mat)
        foot.position.set(0, -shinLen - footH / 2, footLen * 0.18)
        knee.add(foot)
        if (side < 0) { rig.hipL = hip; rig.shinL = knee } else { rig.hipR = hip; rig.shinR = knee }
      }
      return { group: group, mat: mat, parts: parts, spec: spec, rig: rig }
    } else if (shape === 'sphere') {
      const geo = new T.SphereGeometry(Math.max(w, h, d) / 2, 20, 14)
      const mesh = new T.Mesh(geo, mat)
      mesh.position.y = Math.max(w, h, d) / 2
      group.add(mesh)
      parts.push(geo)
    } else if (shape === 'cylinder') {
      const geo = new T.CylinderGeometry(w / 2, w / 2, h, 20)
      const mesh = new T.Mesh(geo, mat)
      mesh.position.y = h / 2
      group.add(mesh)
      parts.push(geo)
    } else if (shape === 'cone') {
      const geo = new T.ConeGeometry(w / 2, h, 20)
      const mesh = new T.Mesh(geo, mat)
      mesh.position.y = h / 2
      group.add(mesh)
      parts.push(geo)
    } else if (shape === 'capsule') {
      const radius = Math.max(0.05, w / 2)
      const len = Math.max(0.05, h - radius * 2)
      const geo = new T.CapsuleGeometry(radius, len, 4, 10)
      const mesh = new T.Mesh(geo, mat)
      mesh.position.y = h / 2
      group.add(mesh)
      parts.push(geo)
    } else {
      const geo = new T.BoxGeometry(w, h, d)
      const mesh = new T.Mesh(geo, mat)
      mesh.position.y = h / 2
      group.add(mesh)
      parts.push(geo)
    }
    return { group: group, mat: mat, parts: parts, spec: spec }
  }
  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing')
      this.T = T
      this.width = host.width
      this.height = host.height
      this.params = params
      const family = host.fontFamily
      if (!family) throw new Error('project font is not loaded for this motion component')
      this.family = family
      const fallbackScene = { background: '#05070d', ground: { color: '#0f172a', grid: true }, objects: [], lights: [] }
      const sceneSpec = parseJSON(params.scene, fallbackScene) || fallbackScene
      const cameraSpec = parseJSON(params.camera, []) || []
      this.sceneSpec = sceneSpec
      this.cameraSpec = cameraSpec
      let backdropBitmap = null
      if (params.backdrop && typeof host.loadImage === 'function') {
        try { backdropBitmap = await host.loadImage(String(params.backdrop)) } catch (_) { backdropBitmap = null }
      }
      const hasBackdrop = !!backdropBitmap
      this.backdropBitmap = backdropBitmap
      const transparent = params.transparent === true || String(sceneSpec.background ?? '').toLowerCase() === 'transparent'
      this.transparent = transparent
      const renderer = new T.WebGLRenderer({ canvas: host.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
      renderer.setPixelRatio(1)
      renderer.setSize(host.width, host.height, false)
      if (transparent) {
        renderer.setClearColor(0x000000, 0)
      } else {
        renderer.setClearColor(new T.Color(sceneSpec.background || '#05070d'), 1)
      }
      this.renderer = renderer
      const scene = new T.Scene()
      this.scene = scene
      const aspect = host.width / Math.max(1, host.height)
      const camera = new T.PerspectiveCamera(40, aspect, 0.05, 200)
      this.camera = camera
      scene.add(camera)
      this.disposables = []
      const groundSpec = sceneSpec.ground || {}
      const seeThrough = transparent || hasBackdrop
      if (!seeThrough) {
        const groundGeo = new T.PlaneGeometry(60, 60)
        const groundMat = new T.MeshStandardMaterial({ color: new T.Color(groundSpec.color || '#0f172a'), roughness: 0.9, metalness: 0.05 })
        const ground = new T.Mesh(groundGeo, groundMat)
        ground.rotation.x = -Math.PI / 2
        scene.add(ground)
        this.disposables.push(groundGeo, groundMat)
      }
      if (params.grid !== false && groundSpec.grid !== false && T.GridHelper) {
        const grid = new T.GridHelper(30, 30, new T.Color(seeThrough ? '#93c5fd' : '#475569'), new T.Color(seeThrough ? '#38bdf8' : '#1e293b'))
        grid.position.y = 0.003
        if (seeThrough && grid.material) {
          grid.material.transparent = true
          grid.material.opacity = 0.45
          grid.material.depthWrite = false
        }
        scene.add(grid)
        this.disposables.push(grid)
      }
      if (backdropBitmap) {
        const backdropTex = new T.Texture(backdropBitmap)
        backdropTex.needsUpdate = true
        if ('SRGBColorSpace' in T) backdropTex.colorSpace = T.SRGBColorSpace
        this.disposables.push(backdropTex)
        const dim = Math.max(0, Math.min(0.8, Number(params.backdropDim ?? 0.2)))
        const shade = 1 - dim
        const mode = String(params.backdropMode ?? 'cylinder')
        if (mode === 'screen') {
          const cw = 1280
          const ch = Math.max(2, Math.round(cw * host.height / Math.max(1, host.width)))
          const cv = new OffscreenCanvas(cw, ch)
          const cc = cv.getContext('2d')
          if (cc) {
            const fit = Math.max(cw / backdropBitmap.width, ch / backdropBitmap.height)
            const dw = backdropBitmap.width * fit
            const dh = backdropBitmap.height * fit
            cc.drawImage(backdropBitmap, (cw - dw) / 2, (ch - dh) / 2, dw, dh)
            const coverTex = new T.CanvasTexture(cv)
            if ('SRGBColorSpace' in T) coverTex.colorSpace = T.SRGBColorSpace
            this.disposables.push(coverTex)
            const halfH = Math.tan(40 * Math.PI / 360)
            const halfW = halfH * (host.width / Math.max(1, host.height))
            const bgGeo = new T.PlaneGeometry(halfW * 2, halfH * 2)
            const bgMat = new T.MeshBasicMaterial({ map: coverTex, color: new T.Color(shade, shade, shade), depthTest: false, depthWrite: false, toneMapped: false })
            const bgMesh = new T.Mesh(bgGeo, bgMat)
            bgMesh.position.set(0, 0, -1)
            bgMesh.renderOrder = -1000
            camera.add(bgMesh)
            this.disposables.push(bgGeo, bgMat)
          }
        } else {
          const aspect = backdropBitmap.width / Math.max(1, backdropBitmap.height)
          const R = 11
          const H = 16
          const theta = Math.max(0.6, Math.min(3.4, (H * aspect) / R))
          const geo = new T.CylinderGeometry(R, R, H, 64, 1, true, Math.PI - theta / 2, theta)
          const mat = new T.MeshBasicMaterial({ map: backdropTex, color: new T.Color(shade, shade, shade), side: T.BackSide, toneMapped: false })
          const mesh = new T.Mesh(geo, mat)
          mesh.position.y = -1.5
          const holder = new T.Group()
          holder.rotation.y = (Number(params.backdropRotation ?? 0) || 0) * Math.PI / 180
          holder.add(mesh)
          scene.add(holder)
          this.disposables.push(geo, mat)
        }
        this.hasBackdrop = true
      }
      const lights = Array.isArray(sceneSpec.lights) && sceneSpec.lights.length > 0 ? sceneSpec.lights : [{ color: '#ffffff', intensity: 2, at: [3, 5, 4] }]
      for (const lightSpec of lights) {
        const light = new T.DirectionalLight(new T.Color(lightSpec.color || '#ffffff'), Number(lightSpec.intensity ?? 2))
        const at = Array.isArray(lightSpec.at) && lightSpec.at.length >= 3 ? lightSpec.at : [3, 5, 4]
        light.position.set(Number(at[0]), Number(at[1]), Number(at[2]))
        scene.add(light)
      }
      scene.add(new T.HemisphereLight(new T.Color('#93c5fd'), new T.Color('#0f172a'), 0.55))
      this.objects = []
      const objects = Array.isArray(sceneSpec.objects) ? sceneSpec.objects : []
      for (const spec of objects) {
        const made = makeObject(T, spec || {})
        scene.add(made.group)
        this.objects.push(made)
        for (const geo of made.parts) this.disposables.push(geo)
        this.disposables.push(made.mat)
      }
      this.hudCanvas = null
      this.hudTexture = null
      this.hudMesh = null
      if (params.hud !== false) {
        const cw = 1280
        const ch = Math.max(360, Math.round(cw * host.height / Math.max(1, host.width)))
        this.hudW = cw
        this.hudH = ch
        this.hudCanvas = new OffscreenCanvas(cw, ch)
        this.hudCtx = this.hudCanvas.getContext('2d')
        this.hudTexture = new T.CanvasTexture(this.hudCanvas)
        if ('SRGBColorSpace' in T) this.hudTexture.colorSpace = T.SRGBColorSpace
        const hudGeo = new T.PlaneGeometry(1, 1)
        const hudMat = new T.MeshBasicMaterial({ map: this.hudTexture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })
        this.hudMesh = new T.Mesh(hudGeo, hudMat)
        this.hudMesh.renderOrder = 999
        camera.add(this.hudMesh)
        this.disposables.push(hudGeo, hudMat, this.hudTexture)
      }
    },
    renderFrame(time) {
      const T = this.T
      const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
      const cam = sampleCamera(this.cameraSpec, time)
      this.camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2])
      this.camera.lookAt(cam.look[0], cam.look[1], cam.look[2])
      if (Math.abs(this.camera.fov - cam.fov) > 0.01) {
        this.camera.fov = cam.fov
        this.camera.updateProjectionMatrix()
      }
      for (const item of this.objects || []) {
        const spec = item.spec || {}
        const base = Array.isArray(spec.at) && spec.at.length >= 3 ? [Number(spec.at[0]), Number(spec.at[1]), Number(spec.at[2])] : [0, 0, 0]
        const pos = sampleAnim(spec.anim, time, base)
        item.group.position.set(pos[0], pos[1], pos[2])
        if (spec.rot && Array.isArray(spec.rot) && spec.rot.length >= 3) {
          item.group.rotation.set(Number(spec.rot[0]) || 0, Number(spec.rot[1]) || 0, Number(spec.rot[2]) || 0)
        } else if (item.rig && Array.isArray(spec.anim) && spec.anim.length >= 2) {
          const action = String(spec.action || 'walk').toLowerCase()
          if (action === 'walk' || action === 'run') {
            const p0 = sampleAnim(spec.anim, time - 0.08, base)
            const p1 = sampleAnim(spec.anim, time + 0.08, base)
            const dx = p1[0] - p0[0]
            const dz = p1[2] - p0[2]
            if (dx * dx + dz * dz > 0.0001) item.group.rotation.y = Math.atan2(dx, dz)
          }
        }
        if (item.rig) animateActorRig(item.rig, spec, time)
      }
      if (this.hudMesh && this.hudCtx) {
        const h = 2 * Math.tan((this.camera.fov * Math.PI / 180) / 2)
        this.hudMesh.position.set(0, 0, -1)
        this.hudMesh.scale.set(h * this.camera.aspect, h, 1)
        this.drawHud(time, cam.fov)
      }
      this.renderer.render(this.scene, this.camera)
    },
    drawHud(time, fov) {
      const ctx = this.hudCtx
      const W = this.hudW
      const H = this.hudH
      const p = this.params
      const family = this.family
      const u = Math.min(W, H)
      const dur = Math.max(0.2, Number(p.duration ?? 4))
      const prog = Math.min(1, Math.max(0, time / dur))
      ctx.clearRect(0, 0, W, H)
      // safe-frame corner brackets
      const inset = Math.round(u * 0.035)
      const len = Math.round(u * 0.06)
      ctx.strokeStyle = 'rgba(255,255,255,0.28)'
      ctx.lineWidth = Math.max(2, u * 0.0025)
      ctx.beginPath()
      ctx.moveTo(inset, inset + len); ctx.lineTo(inset, inset); ctx.lineTo(inset + len, inset)
      ctx.moveTo(W - inset, inset + len); ctx.lineTo(W - inset, inset); ctx.lineTo(W - inset - len, inset)
      ctx.moveTo(inset, H - inset - len); ctx.lineTo(inset, H - inset); ctx.lineTo(inset + len, H - inset)
      ctx.moveTo(W - inset, H - inset - len); ctx.lineTo(W - inset, H - inset); ctx.lineTo(W - inset - len, H - inset)
      ctx.stroke()
      // shot label
      const shot = String(p.shot ?? '').trim()
      const notes = String(p.notes ?? '').trim()
      const shotSize = Math.max(18, Math.round(u * 0.046))
      const noteSize = Math.max(12, Math.round(u * 0.03))
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      let tx = inset + Math.round(shotSize * 0.9)
      let ty = inset + Math.round(shotSize * 0.9)
      if (shot) {
        ctx.font = '800 ' + shotSize + 'px ' + family
        const tw = ctx.measureText(shot).width
        const padX = shotSize * 0.7
        const bh = shotSize * 1.7
        ctx.fillStyle = 'rgba(2,6,23,0.72)'
        ctx.beginPath()
        ctx.roundRect(tx - padX, ty - bh / 2, tw + padX * 2 + shotSize * 0.5, bh, bh * 0.28)
        ctx.fill()
        ctx.fillStyle = '#38bdf8'
        ctx.beginPath()
        ctx.roundRect(tx - padX + shotSize * 0.24, ty - bh * 0.3, Math.max(4, shotSize * 0.14), bh * 0.6, shotSize * 0.07)
        ctx.fill()
        ctx.fillStyle = '#ffffff'
        ctx.fillText(shot, tx + shotSize * 0.15, ty + shotSize * 0.05)
        ty += bh * 0.9
      }
      if (notes) {
        ctx.font = '600 ' + noteSize + 'px ' + family
        ctx.fillStyle = 'rgba(2,6,23,0.6)'
        const nw = ctx.measureText(notes).width
        const nh = noteSize * 1.6
        ctx.beginPath()
        ctx.roundRect(tx - noteSize * 0.6, ty - nh / 2, nw + noteSize * 1.2, nh, nh * 0.3)
        ctx.fill()
        ctx.fillStyle = 'rgba(255,255,255,0.82)'
        ctx.fillText(notes, tx, ty + noteSize * 0.04)
      }
      // PREVIZ tag top right
      const tag = 'PREVIZ'
      const tagSize = Math.max(12, Math.round(u * 0.028))
      ctx.font = '800 ' + tagSize + 'px ' + family
      const tagW = ctx.measureText(tag).width + tagSize * 2
      const tagH = tagSize * 1.7
      const tagX = W - inset - tagW
      const tagY = inset
      ctx.fillStyle = 'rgba(2,6,23,0.65)'
      ctx.beginPath()
      ctx.roundRect(tagX, tagY, tagW, tagH, tagH * 0.3)
      ctx.fill()
      ctx.strokeStyle = 'rgba(56,189,248,0.75)'
      ctx.lineWidth = Math.max(1.5, u * 0.002)
      ctx.stroke()
      ctx.fillStyle = '#38bdf8'
      ctx.beginPath()
      ctx.arc(tagX + tagSize * 0.7, tagY + tagH / 2, Math.max(3, tagSize * 0.22), 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.fillText(tag, tagX + tagSize * 1.15, tagY + tagH / 2 + tagSize * 0.04)
      // bottom HUD
      const barW = Math.round(Math.min(W * 0.34, u * 1.1))
      const barH = Math.max(4, Math.round(u * 0.008))
      const bx = inset
      const by = H - inset - barH
      ctx.fillStyle = 'rgba(255,255,255,0.2)'
      ctx.beginPath()
      ctx.roundRect(bx, by, barW, barH, barH / 2)
      ctx.fill()
      ctx.fillStyle = '#38bdf8'
      ctx.beginPath()
      ctx.roundRect(bx, by, Math.max(1, barW * prog), barH, barH / 2)
      ctx.fill()
      const tc = 'T+' + time.toFixed(2) + 's / ' + dur.toFixed(2) + 's'
      const tcSize = Math.max(12, Math.round(u * 0.032))
      ctx.font = '700 ' + tcSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.88)'
      ctx.textBaseline = 'bottom'
      ctx.fillText(tc, bx, by - barH * 1.6)
      ctx.textAlign = 'right'
      ctx.fillStyle = 'rgba(255,255,255,0.68)'
      ctx.fillText('FOV ' + Math.round(fov) + '°', W - inset, by + barH)
      this.hudTexture.needsUpdate = true
    },
    dispose() {
      for (const item of this.disposables ?? []) {
        if (item && typeof item.dispose === 'function') item.dispose()
      }
      this.disposables = []
      this.objects = []
      if (this.hudMesh && this.camera) this.camera.remove(this.hudMesh)
      this.hudMesh = null
      if (this.backdropBitmap && typeof this.backdropBitmap.close === 'function') this.backdropBitmap.close()
      this.backdropBitmap = null
      this.renderer?.dispose?.()
      this.renderer = null
    },
  })
})()
`

const CTA_ENDCARD_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'avatar', label: '头像 / Logo（可选）', type: 'asset', default: '' },
    { key: 'name', label: '账号名称', type: 'string', default: '蓝蝶工作室' },
    { key: 'handle', label: '账号 ID', type: 'string', default: '@vivat_studio' },
    { key: 'headline', label: '主文案', type: 'string', default: '关注我，下期更精彩' },
    { key: 'cta', label: '按钮文案', type: 'string', default: '关注' },
    { key: 'counts', label: '互动数据（每行 标签|数值）', type: 'multiline', default: '点赞|12.8w\n评论|3860\n分享|2.4w' },
    { key: 'accent', label: '主色', type: 'color', default: '#fe2c55' },
  ],
  params: [
    { key: 'showBackdrop', label: '显示暗色底板', type: 'boolean', default: true },
    { key: 'duration', label: '入场时长（秒）', type: 'number', min: 0.3, max: 4, step: 0.1, default: 1.2 },
  ],
}

const CTA_ENDCARD_CODE = `
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    this.avatar = null
    if (params.avatar && typeof host.loadImage === 'function') {
      try { this.avatar = await host.loadImage(String(params.avatar)) } catch (_) { this.avatar = null }
    }
    const counts = []
    const lines = String(params.counts ?? '').split(String.fromCharCode(10))
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const parts = trimmed.split('|')
      counts.push({ label: parts.length > 1 ? parts[0].trim() : '', value: parts.length > 1 ? parts.slice(1).join('|').trim() : trimmed })
      if (counts.length >= 3) break
    }
    this.counts = counts
  },
  dispose() {
    if (this.avatar && typeof this.avatar.close === 'function') this.avatar.close()
    this.avatar = null
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    const back = function (t) {
      if (t <= 0) return 0
      if (t >= 1) return 1
      const c1 = 1.70158
      const c3 = c1 + 1
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
    }
    ctx.clearRect(0, 0, W, H)
    const S = Math.min(W, H)
    const accent = String(p.accent ?? '#fe2c55')
    const duration = Math.max(0.2, Number(p.duration ?? 1.2))
    const name = String(p.name ?? '')
    const handle = String(p.handle ?? '')
    const headline = String(p.headline ?? '')
    const cta = String(p.cta ?? '关注')
    const counts = this.counts ?? []
    const inAlpha = easeOut(clamp(time / 0.4))
    const r = S * 0.088
    const nameSize = Math.max(16, Math.round(S * 0.044))
    const handleSize = Math.max(11, Math.round(S * 0.027))
    const countSize = Math.max(11, Math.round(S * 0.026))
    const btnH = Math.max(30, Math.round(S * 0.085))
    const btnFont = Math.max(14, Math.round(S * 0.036))
    let headSize = Math.max(20, Math.round(S * 0.06))
    ctx.font = '800 ' + headSize + 'px ' + family
    const maxHeadW = Math.min(W * 0.76, H * 1.1)
    while (headSize > 15 && ctx.measureText(headline).width > maxHeadW) {
      headSize = Math.round(headSize * 0.94)
      ctx.font = '800 ' + headSize + 'px ' + family
    }
    ctx.font = '700 ' + btnFont + 'px ' + family
    const btnW = Math.max(S * 0.3, ctx.measureText(cta).width + btnH * 1.5)
    const countsH = counts.length > 0 ? countSize * 1.8 : 0
    const blockH = r * 2 + S * 0.025 + nameSize * 1.25 + handleSize * 1.5 + S * 0.035 + headSize * 1.2 + S * 0.04 + btnH + (counts.length > 0 ? S * 0.04 + countsH : 0)
    const cardW = Math.min(W * 0.86, H * 1.12)
    const padY = S * 0.075
    const cardH = blockH + padY * 2
    const cardX = (W - cardW) / 2
    const cardY = (H - cardH) / 2
    const pop = back(clamp(time / 0.5))
    ctx.save()
    ctx.globalAlpha = inAlpha
    if (p.showBackdrop !== false) {
      ctx.save()
      ctx.translate(W / 2, H / 2)
      ctx.scale(0.96 + 0.04 * pop, 0.96 + 0.04 * pop)
      ctx.translate(-W / 2, -H / 2)
      const bg = ctx.createLinearGradient(0, cardY, 0, cardY + cardH)
      bg.addColorStop(0, 'rgba(15,22,38,0.94)')
      bg.addColorStop(1, 'rgba(8,12,24,0.96)')
      ctx.fillStyle = bg
      ctx.shadowColor = 'rgba(0,0,0,0.45)'
      ctx.shadowBlur = S * 0.05
      ctx.shadowOffsetY = S * 0.015
      ctx.beginPath()
      ctx.roundRect(cardX, cardY, cardW, cardH, S * 0.05)
      ctx.fill()
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      ctx.shadowOffsetY = 0
      ctx.lineWidth = Math.max(1, S * 0.002)
      ctx.strokeStyle = 'rgba(255,255,255,0.14)'
      ctx.stroke()
      const glow = ctx.createRadialGradient(W / 2, cardY + padY + r, 0, W / 2, cardY + padY + r, r * 3.4)
      glow.addColorStop(0, hexA(accent, 0.28))
      glow.addColorStop(1, hexA(accent, 0))
      ctx.fillStyle = glow
      ctx.fillRect(cardX, cardY, cardW, Math.min(cardH, r * 7))
      ctx.restore()
    }
    let y = cardY + padY
    const cx = W / 2
    const avatarCy = y + r
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, avatarCy, r, 0, Math.PI * 2)
    ctx.closePath()
    ctx.clip()
    const grad = ctx.createLinearGradient(cx - r, avatarCy - r, cx + r, avatarCy + r)
    grad.addColorStop(0, accent)
    grad.addColorStop(1, 'rgba(15,23,42,0.9)')
    ctx.fillStyle = grad
    ctx.fillRect(cx - r, avatarCy - r, r * 2, r * 2)
    if (this.avatar) {
      const fit = Math.max((r * 2) / this.avatar.width, (r * 2) / this.avatar.height)
      const dw = this.avatar.width * fit
      const dh = this.avatar.height * fit
      ctx.drawImage(this.avatar, cx - dw / 2, avatarCy - dh / 2, dw, dh)
    } else {
      const initial = (name || 'V').trim().charAt(0) || 'V'
      ctx.font = '800 ' + Math.round(r * 0.95) + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(initial, cx, avatarCy + r * 0.04)
    }
    ctx.restore()
    ctx.lineWidth = Math.max(2, S * 0.006)
    ctx.strokeStyle = accent
    ctx.beginPath()
    ctx.arc(cx, avatarCy, r + S * 0.008, 0, Math.PI * 2)
    ctx.stroke()
    y += r * 2 + S * 0.025
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '800 ' + nameSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.fillText(name, cx, y + nameSize * 0.62)
    y += nameSize * 1.25
    ctx.font = '600 ' + handleSize + 'px ' + family
    ctx.fillStyle = 'rgba(255,255,255,0.62)'
    ctx.fillText(handle, cx, y + handleSize * 0.62)
    y += handleSize * 1.5 + S * 0.035
    ctx.font = '800 ' + headSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.fillText(headline, cx, y + headSize * 0.62)
    y += headSize * 1.2 + S * 0.04
    const press = clamp((time - 0.85) / 0.26)
    const pressed = press >= 1
    const pressScale = 1 - 0.07 * Math.sin(Math.PI * press)
    const btnPop = back(clamp((time - 0.28) / 0.45))
    const btnCx = cx
    const btnCy = y + btnH / 2
    const label = pressed ? '已关注' : cta
    ctx.save()
    ctx.translate(btnCx, btnCy)
    ctx.scale(pressScale * btnPop, pressScale * btnPop)
    if (pressed) {
      const ring = clamp((time - 1.08) / 0.55)
      if (ring < 1) {
        ctx.strokeStyle = hexA(accent, (1 - ring) * 0.55)
        ctx.lineWidth = Math.max(2, S * 0.006)
        ctx.beginPath()
        ctx.roundRect(-btnW / 2 - ring * btnH * 0.6, -btnH / 2 - ring * btnH * 0.45, btnW + ring * btnH * 1.2, btnH + ring * btnH * 0.9, btnH * 0.5)
        ctx.stroke()
      }
    }
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.roundRect(-btnW / 2, -btnH / 2, btnW, btnH, btnH / 2)
    ctx.fill()
    ctx.font = '800 ' + btnFont + 'px ' + family
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const iconSize = btnFont * 0.62
    const labelW = ctx.measureText(label).width
    const contentW = iconSize * 1.5 + labelW
    const startX = -contentW / 2
    ctx.fillStyle = '#ffffff'
    ctx.fillText(label, startX + iconSize * 1.5, btnFont * 0.04)
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = Math.max(2, iconSize * 0.24)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    if (!pressed) {
      ctx.moveTo(startX + iconSize * 0.5, 0)
      ctx.lineTo(startX + iconSize * 1.35, 0)
      ctx.moveTo(startX + iconSize * 0.925, -iconSize * 0.42)
      ctx.lineTo(startX + iconSize * 1.35, 0)
      ctx.lineTo(startX + iconSize * 0.925, iconSize * 0.42)
    } else {
      ctx.moveTo(startX, 0)
      ctx.lineTo(startX + iconSize * 0.38, iconSize * 0.36)
      ctx.lineTo(startX + iconSize * 1.1, -iconSize * 0.36)
    }
    ctx.stroke()
    ctx.restore()
    y += btnH
    if (counts.length > 0) {
      y += S * 0.04
      const slotW = Math.min(cardW * 0.8, S * 1.15) / counts.length
      const startX = cx - (slotW * counts.length) / 2
      for (let i = 0; i < counts.length; i++) {
        const item = counts[i]
        const itemProg = easeOut(clamp((time - 0.5 - i * 0.1) / 0.45))
        if (itemProg <= 0) continue
        const ix = startX + slotW * i + slotW / 2
        const iconR = countSize * 0.62
        ctx.save()
        ctx.globalAlpha = inAlpha * itemProg
        ctx.translate(ix, y + countSize * 0.8 + (1 - itemProg) * S * 0.02)
        drawIcon(ctx, i, -countSize * 1.95, 0, iconR, accent)
        ctx.font = '700 ' + countSize + 'px ' + family
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(item.value, -countSize * 0.9, 0)
        if (item.label) {
          ctx.font = '500 ' + Math.round(countSize * 0.78) + 'px ' + family
          ctx.fillStyle = 'rgba(255,255,255,0.52)'
          ctx.textAlign = 'center'
          ctx.fillText(item.label, 0, countSize * 1.25)
        }
        ctx.restore()
      }
    }
    ctx.restore()
    function drawIcon(c, idx, x, y2, rad, color) {
      c.save()
      c.translate(x, y2)
      c.fillStyle = hexA(color, 0.22)
      c.beginPath()
      c.arc(0, 0, rad * 1.35, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = color
      c.strokeStyle = color
      c.lineWidth = Math.max(1.5, rad * 0.18)
      if (idx % 3 === 0) {
        const s = rad * 0.72
        c.beginPath()
        c.moveTo(0, s * 0.85)
        c.bezierCurveTo(-s * 1.35, -s * 0.05, -s * 0.62, -s * 1.18, 0, -s * 0.4)
        c.bezierCurveTo(s * 0.62, -s * 1.18, s * 1.35, -s * 0.05, 0, s * 0.85)
        c.fill()
      } else if (idx % 3 === 1) {
        const s = rad * 0.72
        c.beginPath()
        c.roundRect(-s, -s * 0.82, s * 2, s * 1.45, s * 0.45)
        c.fill()
        c.beginPath()
        c.moveTo(-s * 0.45, s * 0.55)
        c.lineTo(-s * 0.55, s * 1.12)
        c.lineTo(s * 0.12, s * 0.62)
        c.closePath()
        c.fill()
        c.fillStyle = 'rgba(0,0,0,0.35)'
        c.beginPath()
        c.arc(-s * 0.42, 0, s * 0.13, 0, Math.PI * 2)
        c.arc(0, 0, s * 0.13, 0, Math.PI * 2)
        c.arc(s * 0.42, 0, s * 0.13, 0, Math.PI * 2)
        c.fill()
      } else {
        const s = rad * 0.74
        c.beginPath()
        c.moveTo(-s * 0.75, -s * 0.75)
        c.lineTo(s * 0.85, 0)
        c.lineTo(-s * 0.75, s * 0.75)
        c.lineTo(-s * 0.28, 0)
        c.closePath()
        c.fill()
      }
      c.restore()
    }
    function hexA(hex, alpha) {
      const s = String(hex || '#fe2c55').replace('#', '')
      const full = s.length === 3 ? s.split('').map(function (c) { return c + c }).join('') : s
      const n = parseInt(full, 16)
      if (!isFinite(n) || full.length !== 6) return 'rgba(254,44,85,' + alpha + ')'
      const rr = (n >> 16) & 255
      const gg = (n >> 8) & 255
      const bb = n & 255
      return 'rgba(' + rr + ',' + gg + ',' + bb + ',' + alpha + ')'
    }
  },
  dispose() {},
})
`

const COMMENT_CARD_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'avatar', label: '头像（可选）', type: 'asset', default: '' },
    { key: 'name', label: '昵称', type: 'string', default: '@小蓝同学' },
    { key: 'text', label: '评论内容', type: 'multiline', default: '这期真的讲透了，已收藏！' },
    { key: 'meta', label: '时间 / 来源', type: 'string', default: '2小时前 · 回复' },
    { key: 'likes', label: '点赞数', type: 'string', default: '1.2w' },
    { key: 'reply', label: '作者回复（可选）', type: 'multiline', default: '谢谢支持～下期见' },
    { key: 'accent', label: '主色', type: 'color', default: '#38bdf8' },
  ],
  params: [
    { key: 'style', label: '主题', type: 'enum', options: ['dark', 'light'], default: 'dark' },
    { key: 'duration', label: '入场时长（秒）', type: 'number', min: 0.3, max: 4, step: 0.1, default: 1 },
    { key: 'showLikes', label: '显示点赞', type: 'boolean', default: true },
    { key: 'showReply', label: '显示作者回复', type: 'boolean', default: true },
  ],
}

const COMMENT_CARD_CODE = `
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    this.avatar = null
    if (params.avatar && typeof host.loadImage === 'function') {
      try { this.avatar = await host.loadImage(String(params.avatar)) } catch (_) { this.avatar = null }
    }
  },
  dispose() {
    if (this.avatar && typeof this.avatar.close === 'function') this.avatar.close()
    this.avatar = null
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const S = Math.min(W, H)
    const accent = String(p.accent ?? '#38bdf8')
    const light = String(p.style ?? 'dark') === 'light'
    const duration = Math.max(0.2, Number(p.duration ?? 1))
    const cardW = Math.min(W * 0.88, H * 1.12)
    const pad = cardW * 0.045
    const name = String(p.name ?? '')
    const text = String(p.text ?? '')
    const meta = String(p.meta ?? '')
    const likes = String(p.likes ?? '')
    const reply = p.showReply === false ? '' : String(p.reply ?? '').trim()
    const showLikes = p.showLikes !== false
    const avatarSize = Math.max(34, Math.min(cardW * 0.115, S * 0.1))
    const textSize = Math.max(14, Math.round(Math.min(cardW * 0.052, S * 0.034)))
    const nameSize = Math.max(13, Math.round(textSize * 0.95))
    const metaSize = Math.max(10, Math.round(textSize * 0.76))
    const lineH = Math.round(textSize * 1.46)
    const textX = pad + avatarSize + pad * 0.7
    const innerW = cardW - pad * 2
    const textW = cardW - textX - pad
    ctx.font = '500 ' + textSize + 'px ' + family
    const textLines = wrapLines(ctx, text, textW, 5)
    const replySize = Math.max(12, Math.round(textSize * 0.88))
    const replyLineH = Math.round(replySize * 1.42)
    const replyPad = replySize * 0.85
    let replyLines = []
    if (reply) {
      ctx.font = '500 ' + replySize + 'px ' + family
      replyLines = wrapLines(ctx, reply, innerW - replyPad * 2 - replySize * 0.8, 3)
    }
    const headerH = avatarSize
    const textH = textLines.length * lineH
    const likeH = showLikes && likes ? Math.round(metaSize * 2.4) : 0
    const replyH = replyLines.length > 0 ? replyPad * 2 + replyLines.length * replyLineH + metaSize * 1.25 : 0
    const gap1 = S * 0.016
    const gap2 = S * 0.018
    const cardH = pad + headerH + gap1 + textH + gap2 + likeH + (replyLines.length > 0 ? gap2 + replyH : 0) + pad
    const cardX = (W - cardW) / 2
    const cardY = (H - cardH) / 2
    const enter = easeOut(clamp(time / duration))
    const alpha = easeOut(clamp(time / 0.35))
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(0, (1 - enter) * S * 0.055)
    ctx.shadowColor = light ? 'rgba(15,23,42,0.18)' : 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = S * 0.04
    ctx.shadowOffsetY = S * 0.012
    ctx.fillStyle = light ? 'rgba(255,255,255,0.96)' : 'rgba(17,24,39,0.93)'
    ctx.beginPath()
    ctx.roundRect(cardX, cardY, cardW, cardH, S * 0.035)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0
    ctx.lineWidth = Math.max(1, S * 0.0016)
    ctx.strokeStyle = light ? 'rgba(15,23,42,0.1)' : 'rgba(255,255,255,0.12)'
    ctx.stroke()
    const ax = cardX + pad
    const ay = cardY + pad
    ctx.save()
    ctx.beginPath()
    ctx.arc(ax + avatarSize / 2, ay + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2)
    ctx.clip()
    const grad = ctx.createLinearGradient(ax, ay, ax + avatarSize, ay + avatarSize)
    grad.addColorStop(0, accent)
    grad.addColorStop(1, 'rgba(15,23,42,0.8)')
    ctx.fillStyle = grad
    ctx.fillRect(ax, ay, avatarSize, avatarSize)
    if (this.avatar) {
      const fit = Math.max(avatarSize / this.avatar.width, avatarSize / this.avatar.height)
      const dw = this.avatar.width * fit
      const dh = this.avatar.height * fit
      ctx.drawImage(this.avatar, ax + (avatarSize - dw) / 2, ay + (avatarSize - dh) / 2, dw, dh)
    } else {
      const initial = (name.replace('@', '') || 'U').trim().charAt(0) || 'U'
      ctx.font = '800 ' + Math.round(avatarSize * 0.46) + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(initial, ax + avatarSize / 2, ay + avatarSize / 2 + avatarSize * 0.02)
    }
    ctx.restore()
    const nx = ax + avatarSize + pad * 0.65
    ctx.font = '700 ' + nameSize + 'px ' + family
    ctx.fillStyle = light ? '#0f172a' : '#ffffff'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(name, nx, ay + avatarSize * 0.33)
    ctx.font = '500 ' + metaSize + 'px ' + family
    ctx.fillStyle = light ? 'rgba(15,23,42,0.55)' : 'rgba(255,255,255,0.55)'
    ctx.fillText(meta, nx, ay + avatarSize * 0.72)
    if (showLikes && likes) {
      const lx = cardX + cardW - pad
      const ly = ay + avatarSize * 0.36
      ctx.font = '600 ' + Math.round(metaSize * 1.05) + 'px ' + family
      ctx.textAlign = 'right'
      ctx.fillStyle = light ? 'rgba(15,23,42,0.62)' : 'rgba(255,255,255,0.72)'
      ctx.fillText(likes, lx, ly)
      const likesW = ctx.measureText(likes).width
      const hx = lx - likesW - metaSize * 0.72
      const beat = 1 + 0.14 * Math.sin(Math.PI * clamp((time - 0.75) / 0.4))
      ctx.save()
      ctx.translate(hx, ly)
      ctx.scale(beat, beat)
      ctx.fillStyle = accent
      const hs = metaSize * 0.62
      ctx.beginPath()
      ctx.moveTo(0, hs * 0.9)
      ctx.bezierCurveTo(-hs * 1.45, -hs * 0.05, -hs * 0.68, -hs * 1.2, 0, -hs * 0.42)
      ctx.bezierCurveTo(hs * 0.68, -hs * 1.2, hs * 1.45, -hs * 0.05, 0, hs * 0.9)
      ctx.fill()
      ctx.restore()
    }
    let y = ay + headerH + gap1
    ctx.font = '500 ' + textSize + 'px ' + family
    ctx.fillStyle = light ? '#0f172a' : '#ffffff'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    const textAlpha = easeOut(clamp((time - 0.12) / 0.45))
    ctx.globalAlpha = alpha * textAlpha
    for (let i = 0; i < textLines.length; i++) {
      ctx.fillText(textLines[i], ax + textX, y + lineH * i + lineH * 0.5)
    }
    y += textH
    ctx.globalAlpha = alpha
    if (showLikes && likes) {
      y += gap2
      const rowY = y + likeH * 0.5
      ctx.font = '500 ' + Math.round(metaSize * 0.95) + 'px ' + family
      ctx.fillStyle = light ? 'rgba(15,23,42,0.45)' : 'rgba(255,255,255,0.45)'
      ctx.textAlign = 'left'
      ctx.fillText('♡  ' + likes + ' 人赞过', ax, rowY)
      ctx.fillStyle = light ? 'rgba(15,23,42,0.35)' : 'rgba(255,255,255,0.35)'
      ctx.textAlign = 'right'
      ctx.fillText('回复', ax + innerW, rowY)
      ctx.textAlign = 'left'
      y += likeH
    }
    if (replyLines.length > 0) {
      y += gap2
      const rx = ax
      const rw = innerW
      const rh = replyH
      ctx.fillStyle = hexA(accent, light ? 0.1 : 0.14)
      ctx.beginPath()
      ctx.roundRect(rx, y, rw, rh, S * 0.02)
      ctx.fill()
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(rx, y + replyPad * 0.6, Math.max(3, S * 0.0035), rh - replyPad * 1.2, S * 0.002)
      ctx.fill()
      ctx.font = '700 ' + Math.round(metaSize * 0.98) + 'px ' + family
      ctx.fillStyle = accent
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText('作者回复', rx + replyPad, y + replyPad * 0.7)
      const rAlpha = easeOut(clamp((time - 0.45) / 0.45))
      ctx.save()
      ctx.globalAlpha = alpha * rAlpha
      ctx.font = '500 ' + replySize + 'px ' + family
      ctx.fillStyle = light ? 'rgba(15,23,42,0.82)' : 'rgba(255,255,255,0.88)'
      const ry = y + replyPad * 1.35 + metaSize * 0.9
      for (let i = 0; i < replyLines.length; i++) {
        ctx.fillText(replyLines[i], rx + replyPad + replySize * 0.25, ry + i * replyLineH + replyLineH * 0.3)
      }
      ctx.restore()
    }
    ctx.restore()
    function wrapLines(c, raw, maxW, maxLines) {
      const out = []
      const paragraphs = String(raw ?? '').split(String.fromCharCode(10))
      for (let pi = 0; pi < paragraphs.length; pi++) {
        const para = paragraphs[pi].trim()
        if (!para) continue
        let line = ''
        for (let i = 0; i < para.length; i++) {
          const ch = para[i]
          const test = line + ch
          if (c.measureText(test).width > maxW && line) {
            out.push(line)
            line = ch
            if (out.length >= maxLines) break
          } else {
            line = test
          }
        }
        if (out.length >= maxLines) break
        if (line) out.push(line)
        if (out.length >= maxLines) break
      }
      if (out.length === maxLines) {
        const joined = out.join('')
        const totalLen = stripWs(String(raw ?? '')).length
        if (stripWs(joined).length < totalLen) {
          let last = out[out.length - 1]
          while (last.length > 1 && c.measureText(last + '…').width > maxW) last = last.slice(0, -1)
          out[out.length - 1] = last + '…'
        }
      }
      return out
    }
    function stripWs(str) {
      let o = ''
      for (let i = 0; i < str.length; i++) {
        if (str.charCodeAt(i) > 32) o += str.charAt(i)
      }
      return o
    }
    function hexA(hex, a) {
      const s = String(hex || '#38bdf8').replace('#', '')
      const full = s.length === 3 ? s.split('').map(function (c) { return c + c }).join('') : s
      const n = parseInt(full, 16)
      if (!isFinite(n) || full.length !== 6) return 'rgba(56,189,248,' + a + ')'
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'
    }
  },
  dispose() {},
})
`

const CHAPTER_CARD_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'background', label: '背景图（可选）', type: 'asset', default: '' },
    { key: 'chapter', label: '章节标签', type: 'string', default: '第 01 章' },
    { key: 'title', label: '章节标题', type: 'string', default: '从零开始' },
    { key: 'subtitle', label: '副标题', type: 'string', default: '先看清问题，再动手解决' },
    { key: 'points', label: '回顾 / 要点（每行一条，可选）', type: 'multiline', default: '上一期：为什么总是三分钟热度\n本期看点：把目标拆到每天能完成' },
    { key: 'accent', label: '主色', type: 'color', default: '#38bdf8' },
  ],
  params: [
    { key: 'align', label: '对齐', type: 'enum', options: ['left', 'center'], default: 'left' },
    { key: 'dim', label: '背景压暗', type: 'number', min: 0, max: 0.85, step: 0.05, default: 0.5 },
    { key: 'duration', label: '入场时长（秒）', type: 'number', min: 0.3, max: 4, step: 0.1, default: 1.2 },
  ],
}

const CHAPTER_CARD_CODE = `
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    this.bg = null
    if (params.background && typeof host.loadImage === 'function') {
      try { this.bg = await host.loadImage(String(params.background)) } catch (_) { this.bg = null }
    }
    const points = []
    const lines = String(params.points ?? '').split(String.fromCharCode(10))
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      points.push(trimmed)
      if (points.length >= 4) break
    }
    this.points = points
  },
  dispose() {
    if (this.bg && typeof this.bg.close === 'function') this.bg.close()
    this.bg = null
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const S = Math.min(W, H)
    const accent = String(p.accent ?? '#38bdf8')
    const center = String(p.align ?? 'left') === 'center'
    const duration = Math.max(0.2, Number(p.duration ?? 1.2))
    const dim = Math.max(0, Math.min(0.85, Number(p.dim ?? 0.5)))
    const chapter = String(p.chapter ?? '')
    const title = String(p.title ?? '')
    const subtitle = String(p.subtitle ?? '')
    const points = this.points ?? []
    const enter = easeOut(clamp(time / duration))
    if (this.bg) {
      const zoom = 1.06 - 0.06 * easeOut(clamp(time / 6))
      const fit = Math.max(W / this.bg.width, H / this.bg.height) * zoom
      const dw = this.bg.width * fit
      const dh = this.bg.height * fit
      ctx.save()
      ctx.drawImage(this.bg, (W - dw) / 2, (H - dh) / 2, dw, dh)
      ctx.fillStyle = 'rgba(3,7,18,' + dim + ')'
      ctx.fillRect(0, 0, W, H)
      const shade = ctx.createLinearGradient(0, 0, W, H)
      shade.addColorStop(0, 'rgba(3,7,18,0.55)')
      shade.addColorStop(0.55, 'rgba(3,7,18,0.12)')
      shade.addColorStop(1, 'rgba(3,7,18,0.65)')
      ctx.fillStyle = shade
      ctx.fillRect(0, 0, W, H)
      ctx.restore()
    }
    const margin = W * 0.09
    const maxW = W - margin * 2
    const eyebrowSize = Math.max(14, Math.round(S * 0.03))
    const subSize = Math.max(13, Math.round(S * 0.036))
    const pointSize = Math.max(12, Math.round(S * 0.031))
    let titleSize = Math.max(28, Math.round(S * 0.12))
    ctx.font = '900 ' + titleSize + 'px ' + family
    const titleLines = []
    const rawTitleLines = title.split(String.fromCharCode(10))
    for (const raw of rawTitleLines) {
      const t = raw.trim()
      if (t) titleLines.push(t)
    }
    if (titleLines.length === 0) titleLines.push('')
    while (titleSize > 18) {
      ctx.font = '900 ' + titleSize + 'px ' + family
      let widest = 0
      for (const line of titleLines) widest = Math.max(widest, ctx.measureText(line).width)
      if (widest <= maxW) break
      titleSize = Math.round(titleSize * 0.94)
    }
    const titleLineH = Math.round(titleSize * 1.16)
    const eyebrowH = eyebrowSize * 1.3
    const subH = subtitle ? subSize * 1.6 : 0
    const barH = Math.max(4, S * 0.006)
    const pointsH = points.length > 0 ? S * 0.035 + points.length * pointSize * 2.1 : 0
    const totalH = barH + S * 0.025 + eyebrowH + S * 0.012 + titleLineH * titleLines.length + S * 0.02 + subH + pointsH
    let y = (H - totalH) / 2
    const anchorX = center ? W / 2 : margin
    ctx.textAlign = center ? 'center' : 'left'
    ctx.textBaseline = 'middle'
    ctx.save()
    ctx.globalAlpha = easeOut(clamp(time / 0.35))
    const barW = (S * 0.1) * easeOut(clamp(time / 0.45))
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.roundRect(center ? anchorX - barW / 2 : anchorX, y, barW, barH, barH / 2)
    ctx.fill()
    y += barH + S * 0.025
    ctx.font = '700 ' + eyebrowSize + 'px ' + family
    ctx.fillStyle = accent
    ctx.fillText(chapter, anchorX, y + eyebrowH * 0.45)
    y += eyebrowH + S * 0.012
    ctx.save()
    ctx.globalAlpha = easeOut(clamp((time - 0.1) / 0.5))
    ctx.font = '900 ' + titleSize + 'px ' + family
    ctx.fillStyle = '#ffffff'
    ctx.shadowColor = 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = S * 0.03
    ctx.shadowOffsetY = S * 0.01
    for (let i = 0; i < titleLines.length; i++) {
      const lp = easeOut(clamp((time - 0.08 - i * 0.08) / 0.5))
      ctx.save()
      ctx.globalAlpha = ctx.globalAlpha * lp
      ctx.fillText(titleLines[i], anchorX, y + titleLineH * i + titleLineH * 0.5 + (1 - lp) * S * 0.025)
      ctx.restore()
    }
    ctx.restore()
    y += titleLineH * titleLines.length + S * 0.02
    if (subtitle) {
      const sp = easeOut(clamp((time - 0.35) / 0.45))
      ctx.save()
      ctx.globalAlpha = sp
      ctx.font = '500 ' + subSize + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.82)'
      ctx.shadowColor = 'rgba(0,0,0,0.4)'
      ctx.shadowBlur = S * 0.02
      ctx.fillText(subtitle, anchorX, y + subH * 0.4)
      ctx.restore()
      y += subH
    }
    if (points.length > 0) {
      y += S * 0.035
      const dotR = Math.max(3, pointSize * 0.24)
      const rowH = pointSize * 2.1
      for (let i = 0; i < points.length; i++) {
        const pp = easeOut(clamp((time - 0.5 - i * 0.12) / 0.45))
        if (pp <= 0) continue
        ctx.save()
        ctx.globalAlpha = pp
        const baseY = y + i * rowH + (1 - pp) * S * 0.015
        let tx = anchorX
        if (center) {
          ctx.font = '500 ' + pointSize + 'px ' + family
          const tw = ctx.measureText(points[i]).width
          ctx.fillStyle = accent
          ctx.beginPath()
          ctx.arc(anchorX - tw / 2 - dotR * 2.2, baseY, dotR, 0, Math.PI * 2)
          ctx.fill()
          tx = anchorX
        } else {
          ctx.fillStyle = accent
          ctx.beginPath()
          ctx.arc(anchorX + dotR * 1.2, baseY, dotR, 0, Math.PI * 2)
          ctx.fill()
          tx = anchorX + dotR * 1.2 + pointSize * 1.1
        }
        ctx.font = '500 ' + pointSize + 'px ' + family
        ctx.fillStyle = 'rgba(255,255,255,0.86)'
        ctx.shadowColor = 'rgba(0,0,0,0.35)'
        ctx.shadowBlur = S * 0.015
        ctx.fillText(points[i], tx, baseY)
        ctx.restore()
      }
    }
    ctx.restore()
  },
  dispose() {},
})
`

const SPEC_TABLE_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'title', label: '标题', type: 'string', default: '核心参数' },
    { key: 'columns', label: '表头（列用 | 分隔）', type: 'string', default: '项目|标准版|Pro' },
    { key: 'rows', label: '数据（每行 项目|值1|值2...）', type: 'multiline', default: '屏幕|6.1 英寸|6.7 英寸\n芯片|A18|A18 Pro\n续航|22 小时|29 小时\n起售价|¥5999|¥7999' },
    { key: 'accent', label: '主色', type: 'color', default: '#38bdf8' },
  ],
  params: [
    { key: 'highlightColumn', label: '高亮列（0 不高亮，列号从 1 起）', type: 'number', min: 0, max: 4, step: 1, default: 3 },
    { key: 'zebra', label: '斑马纹', type: 'boolean', default: true },
    { key: 'duration', label: '入场时长（秒）', type: 'number', min: 0.3, max: 6, step: 0.1, default: 1.6 },
  ],
}

const SPEC_TABLE_CODE = `
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    const columns = []
    const heads = String(params.columns ?? '').split('|')
    for (const raw of heads) {
      const t = raw.trim()
      if (t) columns.push(t)
    }
    const rows = []
    const lines = String(params.rows ?? '').split(String.fromCharCode(10))
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const cells = trimmed.split('|')
      for (let i = 0; i < cells.length; i++) cells[i] = cells[i].trim()
      rows.push(cells)
      if (rows.length >= 8) break
    }
    if (columns.length === 0 && rows.length > 0) {
      for (let i = 0; i < rows[0].length; i++) columns.push(i === 0 ? '项目' : '')
    }
    let nCols = columns.length
    for (const r of rows) nCols = Math.max(nCols, r.length)
    while (columns.length < nCols) columns.push('')
    this.columns = columns
    this.rows = rows
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const S = Math.min(W, H)
    const accent = String(p.accent ?? '#38bdf8')
    const duration = Math.max(0.2, Number(p.duration ?? 1.6))
    const columns = this.columns || []
    const rows = this.rows || []
    if (columns.length === 0) return
    const nCols = columns.length
    const nRows = rows.length
    const title = String(p.title ?? '').trim()
    const highlight = Math.max(0, Math.min(nCols, Math.round(Number(p.highlightColumn ?? 0))))
    const zebra = p.zebra !== false
    const tableW = Math.min(W * 0.86, H * 1.42)
    const tableX = (W - tableW) / 2
    const titleSize = Math.max(18, Math.round(Math.min(S * 0.06, tableW * 0.075)))
    const padX = tableW * 0.045
    const colW = new Array(nCols)
    const firstW = nCols <= 2 ? tableW * 0.42 : tableW * 0.34
    colW[0] = firstW
    if (nCols > 1) {
      const rest = (tableW - firstW) / (nCols - 1)
      for (let c = 1; c < nCols; c++) colW[c] = rest
    }
    let rowH = S * 0.075
    const available = H * 0.8 - (title ? titleSize * 2 : 0)
    rowH = Math.max(22, Math.min(rowH, available / (nRows + 1.1)))
    const headerH = rowH * 0.92
    const tableH = headerH + nRows * rowH
    const blockH = (title ? titleSize * 2 : 0) + tableH
    let y0 = (H - blockH) / 2
    ctx.save()
    ctx.globalAlpha = easeOut(clamp(time / 0.35))
    if (title) {
      ctx.font = '800 ' + titleSize + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.shadowColor = 'rgba(0,0,0,0.35)'
      ctx.shadowBlur = S * 0.02
      ctx.fillText(title, tableX, y0 + titleSize * 0.55)
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      const under = easeOut(clamp(time / 0.55))
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(tableX, y0 + titleSize * 1.15, titleSize * 1.9 * under, Math.max(3, titleSize * 0.12), titleSize * 0.06)
      ctx.fill()
      y0 += titleSize * 2
    }
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = S * 0.045
    ctx.shadowOffsetY = S * 0.015
    ctx.fillStyle = 'rgba(12,17,30,0.9)'
    ctx.beginPath()
    ctx.roundRect(tableX, y0, tableW, tableH, S * 0.03)
    ctx.fill()
    ctx.restore()
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(tableX, y0, tableW, tableH, S * 0.03)
    ctx.clip()
    if (highlight > 0) {
      let hx = tableX
      for (let c = 0; c < highlight - 1; c++) hx += colW[c]
      ctx.fillStyle = hexA(accent, 0.11)
      ctx.fillRect(hx, y0, colW[highlight - 1], tableH)
    }
    const headerAlpha = easeOut(clamp((time - 0.1) / 0.4))
    ctx.globalAlpha = headerAlpha
    ctx.fillStyle = 'rgba(255,255,255,0.055)'
    ctx.fillRect(tableX, y0, tableW, headerH)
    for (let c = 0; c < nCols; c++) {
      const cw = colW[c]
      let cx = tableX
      for (let k = 0; k < c; k++) cx += colW[k]
      const isHi = highlight > 0 && c === highlight - 1
      const center = c > 0
      let fs = Math.max(11, Math.round(Math.min(S * 0.029, headerH * 0.42)))
      ctx.font = (isHi ? '800 ' : '700 ') + fs + 'px ' + family
      const maxW0 = cw - padX * 1.4
      while (fs > 9 && ctx.measureText(columns[c]).width > maxW0) {
        fs -= 1
        ctx.font = (isHi ? '800 ' : '700 ') + fs + 'px ' + family
      }
      ctx.fillStyle = isHi ? accent : 'rgba(255,255,255,0.82)'
      ctx.textAlign = center ? 'center' : 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(columns[c], center ? cx + cw / 2 : cx + padX, y0 + headerH / 2)
    }
    if (highlight > 0) {
      let hx = tableX
      for (let c = 0; c < highlight - 1; c++) hx += colW[c]
      ctx.fillStyle = accent
      ctx.fillRect(hx, y0 + headerH - Math.max(2, S * 0.004), colW[highlight - 1], Math.max(2, S * 0.004))
    }
    ctx.globalAlpha = 1
    const baseCell = Math.max(11, Math.round(Math.min(S * 0.032, rowH * 0.4)))
    for (let r = 0; r < nRows; r++) {
      const delay = 0.25 + r * 0.09
      const prog = easeOut(clamp((time - delay) / 0.45))
      if (prog <= 0) continue
      const ry = y0 + headerH + r * rowH
      ctx.save()
      ctx.globalAlpha = prog
      ctx.translate((1 - prog) * S * 0.025, 0)
      if (zebra && r % 2 === 1) {
        ctx.fillStyle = 'rgba(255,255,255,0.035)'
        ctx.fillRect(tableX, ry, tableW, rowH)
      }
      if (r > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.08)'
        ctx.fillRect(tableX + padX * 0.6, ry, tableW - padX * 1.2, Math.max(1, S * 0.0012))
      }
      for (let c = 0; c < nCols; c++) {
        const cw = colW[c]
        let cx = tableX
        for (let k = 0; k < c; k++) cx += colW[k]
        const raw = rows[r][c] ?? ''
        const isHi = highlight > 0 && c === highlight - 1
        const center = c > 0
        let fs = baseCell
        ctx.font = (isHi ? '800 ' : c === 0 ? '600 ' : '500 ') + fs + 'px ' + family
        const maxW = cw - padX * 1.5
        while (fs > 9 && ctx.measureText(raw).width > maxW) {
          fs -= 1
          ctx.font = (isHi ? '800 ' : c === 0 ? '600 ' : '500 ') + fs + 'px ' + family
        }
        ctx.fillStyle = isHi ? accent : c === 0 ? 'rgba(255,255,255,0.78)' : '#ffffff'
        ctx.textAlign = center ? 'center' : 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(raw, center ? cx + cw / 2 : cx + padX, ry + rowH / 2)
      }
      ctx.restore()
    }
    ctx.restore()
    ctx.restore()
    function hexA(hex, a) {
      const s = String(hex || '#38bdf8').replace('#', '')
      const full = s.length === 3 ? s.split('').map(function (c) { return c + c }).join('') : s
      const n = parseInt(full, 16)
      if (!isFinite(n) || full.length !== 6) return 'rgba(56,189,248,' + a + ')'
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'
    }
  },
  dispose() {},
})
`

const KPI_DASHBOARD_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 5,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'title', label: '标题', type: 'string', default: '2026 年度成绩单' },
    { key: 'metrics', label: '指标（每行 标签|数值|单位|变化）', type: 'multiline', default: '用户增长|120|万|+38%\n内容播放|8.6|亿|+52%\n创作者|3.2|万|+24%\n满意度|98.6|%|+1.2%' },
    { key: 'background', label: '背景图（可选）', type: 'asset', default: '' },
    { key: 'accent', label: '主色', type: 'color', default: '#38bdf8' },
  ],
  params: [
    { key: 'columns', label: '每行列数', type: 'number', min: 1, max: 4, step: 1, default: 2 },
    { key: 'duration', label: '数字滚动时长（秒）', type: 'number', min: 0.3, max: 6, step: 0.1, default: 2.2 },
    { key: 'showTrend', label: '显示变化', type: 'boolean', default: true },
    { key: 'showBackdrop', label: '显示深色背景', type: 'boolean', default: true },
  ],
}

const KPI_DASHBOARD_CODE = `
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    this.bg = null
    if (params.background && typeof host.loadImage === 'function') {
      try { this.bg = await host.loadImage(String(params.background)) } catch (_) { this.bg = null }
    }
    const metrics = []
    const lines = String(params.metrics ?? '').split(String.fromCharCode(10))
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const parts = trimmed.split('|')
      const label = (parts[0] ?? '').trim()
      const valueRaw = (parts[1] ?? '').trim()
      const unit = (parts[2] ?? '').trim()
      const delta = (parts[3] ?? '').trim()
      let num = NaN
      let decimals = 0
      const cleaned = valueRaw.replace(/,/g, '')
      if (cleaned !== '' && isFinite(Number(cleaned))) {
        num = Number(cleaned)
        const dot = cleaned.indexOf('.')
        if (dot >= 0) decimals = Math.min(2, cleaned.length - dot - 1)
      }
      metrics.push({ label: label, valueRaw: valueRaw, num: num, decimals: decimals, unit: unit, delta: delta })
      if (metrics.length >= 12) break
    }
    this.metrics = metrics
  },
  dispose() {
    if (this.bg && typeof this.bg.close === 'function') this.bg.close()
    this.bg = null
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    ctx.clearRect(0, 0, W, H)
    const S = Math.min(W, H)
    const accent = String(p.accent ?? '#38bdf8')
    const duration = Math.max(0.2, Number(p.duration ?? 2.2))
    const cols = Math.max(1, Math.min(4, Math.round(Number(p.columns ?? 2))))
    const showTrend = p.showTrend !== false
    const metrics = this.metrics || []
    const title = String(p.title ?? '').trim()
    const aIn = easeOut(clamp(time / 0.4))
    ctx.save()
    ctx.globalAlpha = aIn
    if (this.bg) {
      const fit = Math.max(W / this.bg.width, H / this.bg.height)
      const dw = this.bg.width * fit
      const dh = this.bg.height * fit
      ctx.drawImage(this.bg, (W - dw) / 2, (H - dh) / 2, dw, dh)
      ctx.fillStyle = 'rgba(4,8,18,0.62)'
      ctx.fillRect(0, 0, W, H)
    } else if (p.showBackdrop !== false) {
      const bg = ctx.createLinearGradient(0, 0, W, H)
      bg.addColorStop(0, 'rgba(7,12,24,0.94)')
      bg.addColorStop(0.55, 'rgba(10,17,34,0.92)')
      bg.addColorStop(1, 'rgba(5,9,20,0.96)')
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, W, H)
      const glow = ctx.createRadialGradient(W * 0.85, H * 0.1, 0, W * 0.85, H * 0.1, S * 0.9)
      glow.addColorStop(0, hexA(accent, 0.18))
      glow.addColorStop(1, hexA(accent, 0))
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, W, H)
      ctx.strokeStyle = 'rgba(255,255,255,0.035)'
      ctx.lineWidth = 1
      const step = S * 0.12
      for (let gx = -H; gx < W + H; gx += step) {
        ctx.beginPath()
        ctx.moveTo(gx, 0)
        ctx.lineTo(gx + H, H)
        ctx.stroke()
      }
    }
    const marginX = W * 0.08
    const top = H * 0.08
    const titleSize = Math.max(20, Math.round(Math.min(S * 0.058, W * 0.065)))
    let cursorY = top
    if (title) {
      let ts = titleSize
      ctx.font = '800 ' + ts + 'px ' + family
      while (ts > 14 && ctx.measureText(title).width > W - marginX * 2) {
        ts -= 2
        ctx.font = '800 ' + ts + 'px ' + family
      }
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(title, marginX, cursorY + ts * 0.6)
      const lineW = S * 0.09 * easeOut(clamp(time / 0.55))
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(marginX, cursorY + ts * 1.28, lineW, Math.max(3, S * 0.006), S * 0.003)
      ctx.fill()
      cursorY += ts * 1.85
    }
    const gridTop = cursorY + S * 0.02
    const gridBottom = H * 0.91
    const gridH = Math.max(60, gridBottom - gridTop)
    const gridW = W - marginX * 2
    const n = metrics.length
    if (n > 0) {
      const rowsCount = Math.ceil(n / cols)
      const gap = Math.max(8, S * 0.022)
      const cardW = (gridW - gap * (cols - 1)) / cols
      const cardH = (gridH - gap * (rowsCount - 1)) / rowsCount
      const radius = Math.min(cardW, cardH) * 0.1
      for (let i = 0; i < n; i++) {
        const m = metrics[i]
        const col = i % cols
        const row = Math.floor(i / cols)
        const cx = marginX + col * (cardW + gap)
        const cy = gridTop + row * (cardH + gap)
        const delay = 0.15 + i * 0.09
        const cardIn = easeOut(clamp((time - delay) / 0.45))
        if (cardIn <= 0) continue
        const countProg = easeOut(clamp((time - delay - 0.1) / duration))
        ctx.save()
        ctx.globalAlpha = aIn * cardIn
        ctx.translate(0, (1 - cardIn) * S * 0.035)
        const cardBg = ctx.createLinearGradient(cx, cy, cx, cy + cardH)
        cardBg.addColorStop(0, 'rgba(255,255,255,0.095)')
        cardBg.addColorStop(1, 'rgba(255,255,255,0.045)')
        ctx.fillStyle = cardBg
        ctx.beginPath()
        ctx.roundRect(cx, cy, cardW, cardH, radius)
        ctx.fill()
        ctx.lineWidth = Math.max(1, S * 0.0016)
        ctx.strokeStyle = 'rgba(255,255,255,0.13)'
        ctx.stroke()
        ctx.fillStyle = accent
        ctx.beginPath()
        ctx.roundRect(cx + radius * 0.55, cy + radius * 0.55, radius * 0.95, Math.max(3, radius * 0.18), radius * 0.09)
        ctx.fill()
        const pad = Math.max(8, Math.min(cardW, cardH) * 0.11)
        const labelSize = Math.max(11, Math.round(Math.min(cardW * 0.095, cardH * 0.14)))
        ctx.font = '600 ' + labelSize + 'px ' + family
        ctx.fillStyle = 'rgba(255,255,255,0.68)'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        let labelText = m.label
        while (labelSize > 9 && ctx.measureText(labelText).width > cardW - pad * 2) {
          labelText = labelText.slice(0, -2)
          if (!labelText) break
        }
        if (labelText && labelText !== m.label) labelText += '…'
        ctx.fillText(labelText, cx + pad, cy + pad + labelSize * 0.75)
        if (showTrend && m.delta) {
          const chipSize = Math.max(9, Math.round(labelSize * 0.78))
          ctx.font = '700 ' + chipSize + 'px ' + family
          const deltaW = ctx.measureText(m.delta).width + chipSize * 2.5
          const chipH = chipSize * 1.75
          const chipX = cx + cardW - pad - deltaW
          const chipY = cy + pad + labelSize * 0.75 - chipH / 2
          const neg = m.delta.trim().charAt(0) === '-'
          const neutral = !neg && m.delta.trim().charAt(0) !== '+'
          const dc = neg ? '#f87171' : neutral ? 'rgba(255,255,255,0.75)' : '#34d399'
          ctx.fillStyle = hexA(neg ? '#f87171' : neutral ? '#ffffff' : '#34d399', 0.14)
          ctx.beginPath()
          ctx.roundRect(chipX, chipY, deltaW, chipH, chipH / 2)
          ctx.fill()
          ctx.fillStyle = dc
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          const arrow = neg ? '▼ ' : neutral ? '' : '▲ '
          ctx.fillText(arrow + m.delta, chipX + deltaW / 2, chipY + chipH / 2 + chipSize * 0.04)
        }
        const pct = easeOut(clamp((time - delay - 0.1) / duration))
        let displayValue = m.valueRaw
        if (isFinite(m.num)) {
          const cur = m.num * pct
          displayValue = cur.toFixed(m.decimals)
        }
        const unitSize = Math.max(11, Math.round(Math.min(cardW * 0.11, cardH * 0.17)))
        let numSize = Math.max(22, Math.round(Math.min(cardW * 0.3, cardH * 0.36)))
        ctx.font = '800 ' + numSize + 'px ' + family
        const unitText = m.unit || ''
        ctx.font = '700 ' + unitSize + 'px ' + family
        const unitW = unitText ? ctx.measureText(unitText).width + unitSize * 0.2 : 0
        const maxNumW = cardW - pad * 2 - unitW
        ctx.font = '800 ' + numSize + 'px ' + family
        while (numSize > 16 && ctx.measureText(displayValue).width > maxNumW) {
          numSize -= 2
          ctx.font = '800 ' + numSize + 'px ' + family
        }
        const numBaseline = cy + cardH - pad - numSize * 0.42
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'alphabetic'
        ctx.fillText(displayValue, cx + pad, numBaseline)
        if (unitText) {
          const numW = ctx.measureText(displayValue).width
          ctx.font = '700 ' + unitSize + 'px ' + family
          ctx.fillStyle = hexA(accent, 0.95)
          ctx.fillText(unitText, cx + pad + numW + unitSize * 0.2, numBaseline)
        }
        const barW = (cardW - pad * 2) * pct
        ctx.fillStyle = hexA(accent, 0.5)
        ctx.beginPath()
        ctx.roundRect(cx + pad, cy + cardH - pad * 0.46, Math.max(2, barW), Math.max(2, S * 0.0035), S * 0.002)
        ctx.fill()
        ctx.restore()
      }
    }
    ctx.restore()
    function hexA(hex, a) {
      const s = String(hex || '#38bdf8').replace('#', '')
      const full = s.length === 3 ? s.split('').map(function (c) { return c + c }).join('') : s
      const n = parseInt(full, 16)
      if (!isFinite(n) || full.length !== 6) return 'rgba(56,189,248,' + a + ')'
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'
    }
  },
  dispose() {},
})
`

const COMPARE_VS_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'title', label: '标题（可选）', type: 'string', default: '怎么选？' },
    { key: 'leftImage', label: '左侧图片', type: 'asset', default: '' },
    { key: 'rightImage', label: '右侧图片', type: 'asset', default: '' },
    { key: 'leftName', label: '左侧名称', type: 'string', default: '方案 A' },
    { key: 'rightName', label: '右侧名称', type: 'string', default: '方案 B' },
    { key: 'features', label: '对比项（每行 项目|左值|右值）', type: 'multiline', default: '价格|¥399|¥299\n续航|30 天|14 天\n重量|180g|220g\n售后|1 年|2 年' },
    { key: 'accent', label: '主色', type: 'color', default: '#38bdf8' },
  ],
  params: [
    { key: 'winner', label: '胜出方', type: 'enum', options: ['none', 'left', 'right'], default: 'right' },
    { key: 'showVS', label: '显示 VS 徽章', type: 'boolean', default: true },
    { key: 'duration', label: '入场时长（秒）', type: 'number', min: 0.3, max: 5, step: 0.1, default: 1.5 },
  ],
}

const COMPARE_VS_CODE = `
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    const load = async function (ref) {
      if (!ref || typeof host.loadImage !== 'function') return null
      try { return await host.loadImage(String(ref)) } catch (_) { return null }
    }
    this.leftImg = await load(params.leftImage)
    this.rightImg = await load(params.rightImage)
    const rows = []
    const lines = String(params.features ?? '').split(String.fromCharCode(10))
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const parts = trimmed.split('|')
      rows.push({ label: (parts[0] ?? '').trim(), left: (parts[1] ?? '').trim(), right: (parts[2] ?? '').trim() })
      if (rows.length >= 7) break
    }
    this.rows = rows
  },
  dispose() {
    if (this.leftImg && typeof this.leftImg.close === 'function') this.leftImg.close()
    if (this.rightImg && typeof this.rightImg.close === 'function') this.rightImg.close()
    this.leftImg = null
    this.rightImg = null
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    const back = function (t) {
      if (t <= 0) return 0
      if (t >= 1) return 1
      const c1 = 1.70158
      const c3 = c1 + 1
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
    }
    ctx.clearRect(0, 0, W, H)
    const S = Math.min(W, H)
    const accent = String(p.accent ?? '#38bdf8')
    const duration = Math.max(0.2, Number(p.duration ?? 1.5))
    const winner = String(p.winner ?? 'right')
    const title = String(p.title ?? '').trim()
    const leftName = String(p.leftName ?? 'A')
    const rightName = String(p.rightName ?? 'B')
    const rows = this.rows || []
    const aIn = easeOut(clamp(time / 0.35))
    ctx.save()
    ctx.globalAlpha = aIn
    const marginX = W * 0.08
    let top = H * 0.08
    if (title) {
      const ts = Math.max(20, Math.round(Math.min(S * 0.056, W * 0.06)))
      ctx.font = '800 ' + ts + 'px ' + family
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.shadowColor = 'rgba(0,0,0,0.4)'
      ctx.shadowBlur = S * 0.02
      ctx.fillText(title, marginX, top + ts * 0.6)
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      ctx.fillStyle = accent
      const uw = S * 0.085 * easeOut(clamp(time / 0.5))
      ctx.beginPath()
      ctx.roundRect(marginX, top + ts * 1.3, uw, Math.max(3, S * 0.006), S * 0.003)
      ctx.fill()
      top += ts * 1.85
    }
    const bottom = H * 0.9
    const gap = S * 0.05
    const areaW = W - marginX * 2
    const paneW = (areaW - gap) / 2
    const nRows = rows.length
    let rowH = Math.max(26, Math.min(S * 0.075, (bottom - top) * 0.42 / Math.max(1, nRows) / 0.86))
    if (nRows === 0) rowH = 0
    const rowsTotal = rowH * nRows + (nRows > 0 ? S * 0.025 : 0)
    const imgTop = top
    const imgH = Math.max(S * 0.22, bottom - top - rowsTotal)
    const radius = S * 0.035
    const leftX = marginX
    const rightX = marginX + paneW + gap
    const leftIn = easeOut(clamp(time / 0.55))
    const rightIn = easeOut(clamp((time - 0.12) / 0.55))
    drawPane.call(this, leftX, imgTop, paneW, imgH, this.leftImg, leftName, winner === 'left', leftIn, -1)
    drawPane.call(this, rightX, imgTop, paneW, imgH, this.rightImg, rightName, winner === 'right', rightIn, 1)
    if (p.showVS !== false) {
      const vsPop = back(clamp((time - 0.3) / 0.5))
      if (vsPop > 0) {
        const cx = W / 2
        const cy = imgTop + imgH * 0.5
        const r = Math.max(22, S * 0.062) * vsPop
        const pulse = 1 + 0.035 * Math.sin(time * 3.2)
        ctx.save()
        ctx.translate(cx, cy)
        ctx.scale(pulse, pulse)
        ctx.shadowColor = hexA(accent, 0.55)
        ctx.shadowBlur = S * 0.05
        ctx.fillStyle = '#0b1220'
        ctx.beginPath()
        ctx.arc(0, 0, r, 0, Math.PI * 2)
        ctx.fill()
        ctx.shadowColor = 'transparent'
        ctx.shadowBlur = 0
        ctx.lineWidth = Math.max(2, r * 0.09)
        ctx.strokeStyle = accent
        ctx.stroke()
        ctx.fillStyle = '#ffffff'
        ctx.font = '900 ' + Math.round(r * 0.72) + 'px ' + family
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('VS', 0, r * 0.04)
        ctx.restore()
      }
    }
    const rowsTop = imgTop + imgH + S * 0.025
    for (let i = 0; i < nRows; i++) {
      const row = rows[i]
      const prog = easeOut(clamp((time - 0.4 - i * 0.09) / 0.45))
      if (prog <= 0) continue
      const ry = rowsTop + i * rowH
      const rh = rowH * 0.84
      const y = ry + (rowH - rh) / 2
      ctx.save()
      ctx.globalAlpha = aIn * prog
      ctx.translate(0, (1 - prog) * S * 0.02)
      ctx.fillStyle = 'rgba(255,255,255,0.07)'
      ctx.beginPath()
      ctx.roundRect(marginX, y, areaW, rh, rh * 0.22)
      ctx.fill()
      ctx.lineWidth = Math.max(1, S * 0.0012)
      ctx.strokeStyle = 'rgba(255,255,255,0.1)'
      ctx.stroke()
      const labelW = areaW * 0.26
      const cellW = (areaW - labelW) / 2
      let fs = Math.max(11, Math.round(Math.min(S * 0.031, rh * 0.42)))
      ctx.font = '600 ' + fs + 'px ' + family
      ctx.fillStyle = 'rgba(255,255,255,0.62)'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      while (fs > 9 && ctx.measureText(row.label).width > labelW - S * 0.03) {
        fs -= 1
        ctx.font = '600 ' + fs + 'px ' + family
      }
      ctx.fillText(row.label, marginX + areaW * 0.035, y + rh / 2)
      drawVal(ctx, row.left, marginX + labelW + cellW / 2, y + rh / 2, cellW - S * 0.02, rh, S, winner === 'left')
      drawVal(ctx, row.right, marginX + labelW + cellW * 1.5, y + rh / 2, cellW - S * 0.02, rh, S, winner === 'right')
      ctx.restore()
    }
    ctx.restore()
    function drawPane(px, py, pw, ph, img, name, isWinner, prog, dir) {
      if (prog <= 0) return
      ctx.save()
      ctx.globalAlpha = aIn * prog
      ctx.translate(dir * (1 - prog) * S * 0.06, 0)
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(px, py, pw, ph, radius)
      ctx.clip()
      const grad = ctx.createLinearGradient(px, py, px + pw, py + ph)
      grad.addColorStop(0, 'rgba(30,41,59,0.95)')
      grad.addColorStop(1, 'rgba(15,23,42,0.95)')
      ctx.fillStyle = grad
      ctx.fillRect(px, py, pw, ph)
      if (img) {
        const fit = Math.max(pw / img.width, ph / img.height)
        const dw = img.width * fit
        const dh = img.height * fit
        ctx.drawImage(img, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh)
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.08)'
        ctx.font = '900 ' + Math.round(Math.min(pw, ph) * 0.34) + 'px ' + family
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText((name || '?').trim().charAt(0) || '?', px + pw / 2, py + ph / 2)
      }
      const shade = ctx.createLinearGradient(0, py + ph * 0.45, 0, py + ph)
      shade.addColorStop(0, 'rgba(3,7,18,0)')
      shade.addColorStop(1, 'rgba(3,7,18,0.82)')
      ctx.fillStyle = shade
      ctx.fillRect(px, py + ph * 0.45, pw, ph * 0.55)
      ctx.restore()
      ctx.lineWidth = isWinner ? Math.max(2.5, S * 0.005) : Math.max(1, S * 0.0016)
      ctx.strokeStyle = isWinner ? accent : 'rgba(255,255,255,0.16)'
      if (isWinner) {
        ctx.shadowColor = hexA(accent, 0.55)
        ctx.shadowBlur = S * 0.035
      }
      ctx.beginPath()
      ctx.roundRect(px, py, pw, ph, radius)
      ctx.stroke()
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      const nameSize = Math.max(14, Math.round(Math.min(pw * 0.095, ph * 0.14, S * 0.038)))
      let ns = nameSize
      ctx.font = '800 ' + ns + 'px ' + family
      while (ns > 11 && ctx.measureText(name).width > pw - S * 0.04) {
        ns -= 1
        ctx.font = '800 ' + ns + 'px ' + family
      }
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(name, px + S * 0.025, py + ph - Math.max(16, S * 0.032))
      if (isWinner) {
        const badgePop = back(clamp((time - 0.65) / 0.45))
        if (badgePop > 0) {
          const bs = Math.max(10, Math.round(S * 0.024))
          ctx.font = '800 ' + bs + 'px ' + family
          const label = '推荐'
          const bw = ctx.measureText(label).width + bs * 2.4
          const bh = bs * 1.85
          const bx = px + pw - bw - S * 0.02
          const by = py + S * 0.02
          ctx.save()
          ctx.translate(bx + bw / 2, by + bh / 2)
          ctx.scale(badgePop, badgePop)
          ctx.fillStyle = accent
          ctx.beginPath()
          ctx.roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2)
          ctx.fill()
          ctx.fillStyle = '#071018'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(label, 0, bs * 0.04)
          ctx.restore()
        }
      }
      ctx.restore()
    }
    function drawVal(c, raw, centerX, centerY, maxW, rh, S2, isWinner) {
      let fs = Math.max(11, Math.round(Math.min(S2 * 0.031, rh * 0.42)))
      c.font = (isWinner ? '800 ' : '500 ') + fs + 'px ' + family
      while (fs > 9 && c.measureText(raw).width > maxW) {
        fs -= 1
        c.font = (isWinner ? '800 ' : '500 ') + fs + 'px ' + family
      }
      if (isWinner) {
        const r = fs * 0.34
        const tw = c.measureText(raw).width
        const total = tw + r * 2.9
        const startX = centerX - total / 2
        c.fillStyle = accent
        c.beginPath()
        c.arc(startX + r, centerY, r, 0, Math.PI * 2)
        c.fill()
        c.strokeStyle = '#071018'
        c.lineWidth = Math.max(1.5, r * 0.32)
        c.lineCap = 'round'
        c.lineJoin = 'round'
        c.beginPath()
        c.moveTo(startX + r * 0.55, centerY)
        c.lineTo(startX + r * 0.9, centerY + r * 0.36)
        c.lineTo(startX + r * 1.5, centerY - r * 0.34)
        c.stroke()
        c.fillStyle = accent
        c.textAlign = 'left'
        c.textBaseline = 'middle'
        c.fillText(raw, startX + r * 2.9, centerY)
      } else {
        c.fillStyle = '#ffffff'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText(raw, centerX, centerY)
      }
    }
    function hexA(hex, a) {
      const s = String(hex || '#38bdf8').replace('#', '')
      const full = s.length === 3 ? s.split('').map(function (c) { return c + c }).join('') : s
      const n = parseInt(full, 16)
      if (!isFinite(n) || full.length !== 6) return 'rgba(56,189,248,' + a + ')'
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'
    }
  },
  dispose() {},
})
`


const TIMELINE_EVENTS_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 5,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'title', label: '标题（可选）', type: 'string', default: '品牌历程' },
    { key: 'events', label: '事件（每行 时间|标题|说明）', type: 'multiline', default: '2021|工作室成立|从三个人开始做第一支片子\n2023|首款产品上线|半年积累 10 万用户\n2025|出海|进入 12 个国家和地区\n2026|AI 视频 Agent|一句话生成完整短片' },
    { key: 'accent', label: '主色', type: 'color', default: '#38bdf8' },
  ],
  params: [
    { key: 'orientation', label: '排布', type: 'enum', options: ['auto', 'horizontal', 'vertical'], default: 'auto' },
    { key: 'showDesc', label: '显示说明', type: 'boolean', default: true },
    { key: 'showCards', label: '显示卡片底板', type: 'boolean', default: true },
    { key: 'duration', label: '展开时长（秒）', type: 'number', min: 0.3, max: 10, step: 0.1, default: 2.4 },
  ],
}

const TIMELINE_EVENTS_CODE = `
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    const events = []
    const lines = String(params.events ?? '').split(String.fromCharCode(10))
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const parts = trimmed.split('|')
      const when = (parts[0] ?? '').trim()
      const name = (parts[1] ?? '').trim()
      let desc = ''
      if (parts.length > 2) desc = parts.slice(2).join('|').trim()
      if (!when && !name) continue
      if (!name) {
        events.push({ when: '', name: when, desc: desc })
      } else {
        events.push({ when: when, name: name, desc: desc })
      }
      if (events.length >= 6) break
    }
    this.events = events
  },
  renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.width
    const H = this.height
    const p = this.params
    const family = this.family
    const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
    const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
    const back = function (t) {
      if (t <= 0) return 0
      if (t >= 1) return 1
      const c1 = 1.70158
      const c3 = c1 + 1
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
    }
    ctx.clearRect(0, 0, W, H)
    const S = Math.min(W, H)
    const accent = String(p.accent ?? '#38bdf8')
    const duration = Math.max(0.3, Number(p.duration ?? 2.4))
    const lineTime = Math.max(0.25, duration * 0.82)
    const fLinear = clamp(time / lineTime)
    const lineP = easeOut(fLinear)
    const events = this.events || []
    if (events.length === 0) return
    const n = events.length
    const title = String(p.title ?? '').trim()
    const showDesc = p.showDesc !== false
    const showCards = p.showCards !== false
    const horizontal = String(p.orientation ?? 'auto') === 'horizontal' || (String(p.orientation ?? 'auto') === 'auto' && W >= H)
    const aIn = easeOut(clamp(time / 0.35))
    ctx.save()
    ctx.globalAlpha = aIn
    const marginX = W * 0.07
    const titleSize = Math.max(18, Math.round(Math.min(S * 0.055, H * 0.075)))
    let top = H * 0.08
    if (title) {
      let ts = titleSize
      ctx.font = '800 ' + ts + 'px ' + family
      while (ts > 14 && ctx.measureText(title).width > W - marginX * 2) {
        ts -= 2
        ctx.font = '800 ' + ts + 'px ' + family
      }
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.shadowColor = 'rgba(0,0,0,0.42)'
      ctx.shadowBlur = S * 0.025
      ctx.fillText(title, marginX, top + ts * 0.55)
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      const uw = S * 0.085 * easeOut(clamp(time / 0.55))
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(marginX, top + ts * 1.28, uw, Math.max(3, S * 0.006), S * 0.003)
      ctx.fill()
      top += ts * 1.9
    } else {
      top = H * 0.1
    }
    const bottom = H * 0.9
    if (horizontal) {
      drawHorizontal()
    } else {
      drawVertical()
    }
    ctx.restore()
    function posOf(i) {
      return n > 1 ? i / (n - 1) : 0.5
    }
    function nodeProg(i, pos) {
      return easeOut(clamp((fLinear - pos * 0.82) / 0.18))
    }
    function wrap(c, raw, maxW, maxLines) {
      const out = []
      const paragraphs = String(raw ?? '').split(String.fromCharCode(10))
      for (const paraRaw of paragraphs) {
        const para = paraRaw.trim()
        if (!para) continue
        let line = ''
        for (let i = 0; i < para.length; i++) {
          const test = line + para[i]
          if (c.measureText(test).width > maxW && line) {
            out.push(line)
            line = para[i]
            if (out.length >= maxLines) break
          } else {
            line = test
          }
        }
        if (out.length >= maxLines) break
        if (line) out.push(line)
        if (out.length >= maxLines) break
      }
      if (out.length >= maxLines) {
        const last = out[out.length - 1] || ''
        const total = raw.length
        let used = 0
        for (const l of out) used += l.length
        if (used < total) {
          let cut = last
          while (cut.length > 1 && c.measureText(cut + '…').width > maxW) cut = cut.slice(0, -1)
          out[out.length - 1] = cut + '…'
        }
      }
      return out
    }
    function drawHorizontal() {
      const axisY = top + (bottom - top) * 0.5
      const startX = marginX + W * 0.055
      const endX = W - marginX - W * 0.055
      const span = endX - startX
      const lineW = Math.max(2, S * 0.0045)
      ctx.save()
      ctx.lineCap = 'round'
      ctx.strokeStyle = 'rgba(255,255,255,0.16)'
      ctx.lineWidth = lineW
      ctx.beginPath()
      ctx.moveTo(startX, axisY)
      ctx.lineTo(endX, axisY)
      ctx.stroke()
      if (lineP > 0) {
        const px = startX + span * lineP
        ctx.strokeStyle = accent
        ctx.shadowColor = accent
        ctx.shadowBlur = S * 0.025
        ctx.beginPath()
        ctx.moveTo(startX, axisY)
        ctx.lineTo(px, axisY)
        ctx.stroke()
        ctx.shadowColor = 'transparent'
        ctx.shadowBlur = 0
      }
      ctx.restore()
      const connector = Math.max(10, S * 0.045)
      let activeIdx = -1
      for (let i = 0; i < n; i++) {
        if (fLinear >= posOf(i) * 0.82) activeIdx = i
      }
      const slotW = n > 1 ? span / (n - 1) : W * 0.5
      const cardW = n > 1 ? Math.min(W * 0.3, slotW * 0.96) : Math.min(W * 0.36, S * 0.6)
      const pad = Math.max(8, Math.min(cardW * 0.075, S * 0.022))
      const avail = Math.max(40, (bottom - top) * 0.5 - connector - S * 0.02)
      for (let i = 0; i < n; i++) {
        const ev = events[i]
        const pos = posOf(i)
        const np = nodeProg(i, pos)
        if (np <= 0) continue
        const nodeX = startX + span * pos
        const above = i % 2 === 0
        const cx = Math.max(marginX + cardW / 2, Math.min(W - marginX - cardW / 2, nodeX))
        const cardX = cx - cardW / 2
        const innerW = cardW - pad * 2
        let scale = 1
        let yearSize = Math.max(11, Math.round(Math.min(S * 0.032, 26)))
        let nameSize = Math.max(13, Math.round(Math.min(S * 0.037, 30)))
        let descSize = Math.max(10, Math.round(Math.min(S * 0.026, 20)))
        let descLines = []
        let blockH = 0
        for (let attempt = 0; attempt < 8; attempt++) {
          yearSize = Math.max(10, Math.round(Math.min(S * 0.032, 26) * scale))
          nameSize = Math.max(12, Math.round(Math.min(S * 0.037, 30) * scale))
          descSize = Math.max(9, Math.round(Math.min(S * 0.026, 20) * scale))
          blockH = 0
          if (ev.when) blockH += yearSize * 1.28
          ctx.font = '800 ' + nameSize + 'px ' + family
          const nameLines = wrap(ctx, ev.name, innerW, 2)
          blockH += nameLines.length * nameSize * 1.3
          descLines = []
          if (showDesc && ev.desc) {
            ctx.font = '500 ' + descSize + 'px ' + family
            descLines = wrap(ctx, ev.desc, innerW, 2)
            blockH += descLines.length * descSize * 1.38 + descSize * 0.25
          }
          if (blockH + pad * 2 <= avail || scale <= 0.62) break
          scale *= 0.9
          if (attempt === 7) break
        }
        const cardH = Math.min(avail, blockH + pad * 2)
        let cardY = above ? axisY - connector - cardH : axisY + connector
        if (cardY < top) cardY = top
        if (cardY + cardH > bottom) cardY = bottom - cardH
        const yStart = above ? axisY - connector : axisY + connector
        const yCardEdge = above ? cardY + cardH : cardY
        ctx.save()
        ctx.globalAlpha = aIn * np
        ctx.strokeStyle = hexA(accent, 0.55)
        ctx.lineWidth = Math.max(1.5, S * 0.0025)
        ctx.beginPath()
        ctx.moveTo(nodeX, yStart)
        ctx.lineTo(nodeX, yCardEdge)
        ctx.stroke()
        ctx.translate(0, (1 - np) * (above ? S * 0.018 : -S * 0.018))
        if (showCards) {
          ctx.shadowColor = 'rgba(0,0,0,0.4)'
          ctx.shadowBlur = S * 0.03
          ctx.shadowOffsetY = S * 0.008
          ctx.fillStyle = 'rgba(10,15,28,0.88)'
          ctx.beginPath()
          ctx.roundRect(cardX, cardY, cardW, cardH, S * 0.02)
          ctx.fill()
          ctx.shadowColor = 'transparent'
          ctx.shadowBlur = 0
          ctx.shadowOffsetY = 0
          ctx.lineWidth = Math.max(1, S * 0.0014)
          ctx.strokeStyle = 'rgba(255,255,255,0.13)'
          ctx.stroke()
          ctx.fillStyle = accent
          ctx.beginPath()
          ctx.roundRect(cardX, cardY + S * 0.018, Math.max(3, S * 0.004), Math.max(12, cardH - S * 0.036), S * 0.002)
          ctx.fill()
        }
        let ty = cardY + pad
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        if (ev.when) {
          ctx.font = '700 ' + yearSize + 'px ' + family
          ctx.fillStyle = accent
          ctx.fillText(ev.when, cardX + pad, ty + yearSize * 0.62)
          ty += yearSize * 1.28
        }
        ctx.font = '800 ' + nameSize + 'px ' + family
        ctx.fillStyle = '#ffffff'
        const nameLines = wrap(ctx, ev.name, innerW, 2)
        for (let li = 0; li < nameLines.length; li++) {
          ctx.fillText(nameLines[li], cardX + pad, ty + nameSize * 0.64)
          ty += nameSize * 1.3
        }
        if (descLines.length > 0) {
          ctx.font = '500 ' + descSize + 'px ' + family
          ctx.fillStyle = 'rgba(255,255,255,0.72)'
          ty += descSize * 0.15
          for (let li = 0; li < descLines.length; li++) {
            ctx.fillText(descLines[li], cardX + pad, ty + descSize * 0.66)
            ty += descSize * 1.38
          }
        }
        ctx.restore()
      }
      const nodeR = Math.max(6, S * 0.016)
      for (let i = 0; i < n; i++) {
        const pos = posOf(i)
        const np = nodeProg(i, pos)
        if (np <= 0) continue
        const nodeX = startX + span * pos
        const sc = back(np)
        ctx.save()
        ctx.globalAlpha = aIn * np
        if (i === activeIdx) {
          const pulse = 0.5 + 0.5 * Math.sin(time * 3)
          ctx.fillStyle = hexA(accent, 0.16 + 0.08 * pulse)
          ctx.beginPath()
          ctx.arc(nodeX, axisY, nodeR * 2.25, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.fillStyle = np >= 0.99 ? accent : 'rgba(10,16,30,0.96)'
        ctx.strokeStyle = accent
        ctx.lineWidth = Math.max(2, S * 0.004)
        ctx.beginPath()
        ctx.arc(nodeX, axisY, nodeR * sc, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = np >= 0.99 ? '#071018' : accent
        ctx.beginPath()
        ctx.arc(nodeX, axisY, nodeR * 0.38 * sc, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
    }
    function drawVertical() {
      const axisX = marginX + W * 0.085
      const spanY = bottom - top
      const lineW = Math.max(2, S * 0.0045)
      ctx.save()
      ctx.lineCap = 'round'
      ctx.strokeStyle = 'rgba(255,255,255,0.16)'
      ctx.lineWidth = lineW
      ctx.beginPath()
      ctx.moveTo(axisX, top)
      ctx.lineTo(axisX, bottom)
      ctx.stroke()
      if (lineP > 0) {
        const py = top + spanY * lineP
        ctx.strokeStyle = accent
        ctx.shadowColor = accent
        ctx.shadowBlur = S * 0.025
        ctx.beginPath()
        ctx.moveTo(axisX, top)
        ctx.lineTo(axisX, py)
        ctx.stroke()
        ctx.shadowColor = 'transparent'
        ctx.shadowBlur = 0
      }
      ctx.restore()
      let activeIdx = -1
      for (let i = 0; i < n; i++) {
        if (fLinear >= posOf(i) * 0.82) activeIdx = i
      }
      const textX = axisX + S * 0.06
      const rightEdge = W - marginX
      const pad = Math.max(8, Math.min(S * 0.026, 26))
      const cardX = textX - pad
      const cardW = rightEdge - cardX
      const innerW = cardW - pad * 2
      const nodeR = Math.max(6, S * 0.016)
      const nodePositions = []
      for (let i = 0; i < n; i++) {
        const pos = posOf(i)
        const nodeY = top + spanY * pos
        nodePositions.push(nodeY)
        const np = nodeProg(i, pos)
        if (np <= 0) continue
        const ev = events[i]
        let scale = 1
        let yearSize = Math.max(11, Math.round(Math.min(S * 0.03, 50)))
        let nameSize = Math.max(14, Math.round(Math.min(S * 0.042, 72)))
        let descSize = Math.max(10, Math.round(Math.min(S * 0.028, 46)))
        let descLines = []
        let blockH = 0
        const maxCardH = n > 1 ? Math.max(60, (spanY / (n - 1)) - S * 0.025) : spanY * 0.8
        for (let attempt = 0; attempt < 8; attempt++) {
          yearSize = Math.max(10, Math.round(Math.min(S * 0.03, 50) * scale))
          nameSize = Math.max(13, Math.round(Math.min(S * 0.042, 72) * scale))
          descSize = Math.max(9, Math.round(Math.min(S * 0.028, 46) * scale))
          blockH = 0
          if (ev.when) blockH += yearSize * 1.26
          ctx.font = '800 ' + nameSize + 'px ' + family
          const nameLines = wrap(ctx, ev.name, innerW, 2)
          blockH += nameLines.length * nameSize * 1.28
          descLines = []
          if (showDesc && ev.desc) {
            ctx.font = '500 ' + descSize + 'px ' + family
            descLines = wrap(ctx, ev.desc, innerW, 3)
            blockH += descLines.length * descSize * 1.36 + descSize * 0.2
          }
          if (blockH + pad * 2 <= maxCardH || scale <= 0.6) break
          scale *= 0.9
          if (attempt === 7) break
        }
        const cardH = Math.min(maxCardH, blockH + pad * 2)
        let cardY = nodeY - cardH / 2
        if (i === 0) cardY = Math.max(top, nodeY - cardH * 0.35)
        if (i === n - 1) cardY = Math.min(bottom - cardH, nodeY - cardH * 0.65)
        if (cardY < top) cardY = top
        if (cardY + cardH > bottom) cardY = bottom - cardH
        ctx.save()
        ctx.globalAlpha = aIn * np
        ctx.strokeStyle = hexA(accent, 0.55)
        ctx.lineWidth = Math.max(1.5, S * 0.0025)
        ctx.beginPath()
        ctx.moveTo(axisX + nodeR * 1.5, nodeY)
        ctx.lineTo(cardX, nodeY)
        ctx.stroke()
        ctx.translate((1 - np) * S * 0.035, 0)
        if (showCards) {
          ctx.shadowColor = 'rgba(0,0,0,0.4)'
          ctx.shadowBlur = S * 0.03
          ctx.shadowOffsetY = S * 0.008
          ctx.fillStyle = 'rgba(10,15,28,0.88)'
          ctx.beginPath()
          ctx.roundRect(cardX, cardY, cardW, cardH, S * 0.022)
          ctx.fill()
          ctx.shadowColor = 'transparent'
          ctx.shadowBlur = 0
          ctx.shadowOffsetY = 0
          ctx.lineWidth = Math.max(1, S * 0.0014)
          ctx.strokeStyle = 'rgba(255,255,255,0.13)'
          ctx.stroke()
          ctx.fillStyle = accent
          ctx.beginPath()
          ctx.roundRect(cardX, cardY + S * 0.02, Math.max(3, S * 0.0045), Math.max(14, cardH - S * 0.04), S * 0.002)
          ctx.fill()
        }
        let ty = cardY + pad
        const tx = textX
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        if (ev.when) {
          ctx.font = '700 ' + yearSize + 'px ' + family
          ctx.fillStyle = accent
          ctx.fillText(ev.when, tx, ty + yearSize * 0.62)
          ty += yearSize * 1.26
        }
        ctx.font = '800 ' + nameSize + 'px ' + family
        ctx.fillStyle = '#ffffff'
        const nameLines = wrap(ctx, ev.name, innerW, 2)
        for (let li = 0; li < nameLines.length; li++) {
          ctx.fillText(nameLines[li], tx, ty + nameSize * 0.64)
          ty += nameSize * 1.28
        }
        if (descLines.length > 0) {
          ctx.font = '500 ' + descSize + 'px ' + family
          ctx.fillStyle = 'rgba(255,255,255,0.72)'
          ty += descSize * 0.18
          for (let li = 0; li < descLines.length; li++) {
            ctx.fillText(descLines[li], tx, ty + descSize * 0.64)
            ty += descSize * 1.36
          }
        }
        ctx.restore()
      }
      for (let i = 0; i < n; i++) {
        const pos = posOf(i)
        const np = nodeProg(i, pos)
        if (np <= 0) continue
        const nodeY = nodePositions[i]
        const sc = back(np)
        ctx.save()
        ctx.globalAlpha = aIn * np
        if (i === activeIdx) {
          const pulse = 0.5 + 0.5 * Math.sin(time * 3)
          ctx.fillStyle = hexA(accent, 0.16 + 0.08 * pulse)
          ctx.beginPath()
          ctx.arc(axisX, nodeY, nodeR * 2.25, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.fillStyle = np >= 0.99 ? accent : 'rgba(10,16,30,0.96)'
        ctx.strokeStyle = accent
        ctx.lineWidth = Math.max(2, S * 0.004)
        ctx.beginPath()
        ctx.arc(axisX, nodeY, nodeR * sc, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = np >= 0.99 ? '#071018' : accent
        ctx.beginPath()
        ctx.arc(axisX, nodeY, nodeR * 0.38 * sc, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
    }
    function hexA(hex, a) {
      const s = String(hex || '#38bdf8').replace('#', '')
      const full = s.length === 3 ? s.split('').map(function (c) { return c + c }).join('') : s
      const nn = parseInt(full, 16)
      if (!isFinite(nn) || full.length !== 6) return 'rgba(56,189,248,' + a + ')'
      return 'rgba(' + ((nn >> 16) & 255) + ',' + ((nn >> 8) & 255) + ',' + (nn & 255) + ',' + a + ')'
    }
  },
  dispose() {},
})
`

const INTERVIEW_SPLIT_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: false,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 5,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'title', label: '话题标题（可选）', type: 'string', default: '圆桌对谈' },
    { key: 'leftVideo', label: '左侧视频', type: 'asset', default: '' },
    { key: 'rightVideo', label: '右侧视频', type: 'asset', default: '' },
    { key: 'leftImage', label: '左侧兜底图', type: 'asset', default: '' },
    { key: 'rightImage', label: '右侧兜底图', type: 'asset', default: '' },
    { key: 'leftName', label: '左侧姓名', type: 'string', default: '林小满' },
    { key: 'leftRole', label: '左侧身份', type: 'string', default: '产品负责人' },
    { key: 'rightName', label: '右侧姓名', type: 'string', default: '陈一鸣' },
    { key: 'rightRole', label: '右侧身份', type: 'string', default: '特邀主持' },
    { key: 'speakers', label: '发言时间表（left:0-2,right:2-4）', type: 'string', default: 'left:0-2.2,right:2.2-4.6,left:4.6-8' },
    { key: 'accent', label: '主色', type: 'color', default: '#38bdf8' },
  ],
  params: [
    { key: 'layout', label: '布局', type: 'enum', options: ['auto', 'horizontal', 'vertical'], default: 'auto' },
    { key: 'highlight', label: '高亮方式', type: 'enum', options: ['schedule', 'left', 'right', 'none'], default: 'schedule' },
    { key: 'duration', label: '入场时长（秒）', type: 'number', min: 0.3, max: 4, step: 0.1, default: 1 },
    { key: 'showWave', label: '显示声波', type: 'boolean', default: true },
    { key: 'dimInactive', label: '非发言方压暗', type: 'number', min: 0, max: 0.8, step: 0.05, default: 0.45 },
  ],
}

const INTERVIEW_SPLIT_CODE = `
window.CraftMotion.define({
  async mount(host, params) {
    this.host = host
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    this.family = host.fontFamily
    if (!this.family) throw new Error('project font is not loaded for this motion component')
    const load = async function (ref) {
      if (!ref || typeof host.loadImage !== 'function') return null
      try { return await host.loadImage(String(ref)) } catch (_) { return null }
    }
    this.leftImage = await load(params.leftImage)
    this.rightImage = await load(params.rightImage)
    const segments = []
    const tokens = String(params.speakers ?? '').split(',')
    for (const tokenRaw of tokens) {
      const token = tokenRaw.trim()
      if (!token) continue
      const colon = token.indexOf(':')
      if (colon < 0) continue
      const sideRaw = token.slice(0, colon).trim().toLowerCase()
      const range = token.slice(colon + 1).trim()
      const dash = range.indexOf('-')
      if (dash <= 0) continue
      const a = Number(range.slice(0, dash).trim())
      const b = Number(range.slice(dash + 1).trim())
      if (!isFinite(a) || !isFinite(b) || b <= a) continue
      const side = sideRaw === 'r' || sideRaw === 'right' || sideRaw === '右' ? 'right' : 'left'
      segments.push({ side: side, a: a, b: b })
      if (segments.length >= 32) break
    }
    this.segments = segments
  },
  dispose() {
    if (this.leftImage && typeof this.leftImage.close === 'function') this.leftImage.close()
    if (this.rightImage && typeof this.rightImage.close === 'function') this.rightImage.close()
    this.leftImage = null
    this.rightImage = null
  },
  async renderFrame(time) {
    const ctx = this.ctx
    if (!ctx) return
    const host = this.host
    const p = this.params
    const self = this
    const fetchFrame = async function (ref) {
      if (!ref || !host || typeof host.videoFrame !== 'function') return null
      try { return await host.videoFrame(String(ref), time) } catch (_) { return null }
    }
    let leftFrame = null
    let rightFrame = null
    try {
      const pair = await Promise.all([fetchFrame(p.leftVideo), fetchFrame(p.rightVideo)])
      leftFrame = pair[0]
      rightFrame = pair[1]
      draw.call(self, ctx, leftFrame, rightFrame)
    } finally {
      if (leftFrame && typeof leftFrame.close === 'function') leftFrame.close()
      if (rightFrame && typeof rightFrame.close === 'function') rightFrame.close()
    }
    function draw(c, lf, rf) {
      const W = self.width
      const H = self.height
      const family = self.family
      const clamp = function (v) { return Math.min(1, Math.max(0, v)) }
      const easeOut = function (t) { return 1 - Math.pow(1 - t, 3) }
      const back = function (t) {
        if (t <= 0) return 0
        if (t >= 1) return 1
        const c1 = 1.70158
        const c3 = c1 + 1
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
      }
      c.clearRect(0, 0, W, H)
      const S = Math.min(W, H)
      const accent = String(p.accent ?? '#38bdf8')
      const duration = Math.max(0.2, Number(p.duration ?? 1))
      const layout = String(p.layout ?? 'auto')
      const horizontal = layout === 'horizontal' || (layout === 'auto' && W >= H)
      const title = String(p.title ?? '').trim()
      const showWave = p.showWave !== false
      const dimInactive = Math.max(0, Math.min(0.8, Number(p.dimInactive ?? 0.45)))
      const leftName = String(p.leftName ?? '')
      const leftRole = String(p.leftRole ?? '')
      const rightName = String(p.rightName ?? '')
      const rightRole = String(p.rightRole ?? '')
      const aIn = easeOut(clamp(time / 0.35))
      const marginX = W * 0.06
      let top = H * 0.07
      if (title) {
        let ts = Math.max(18, Math.round(Math.min(S * 0.055, W * 0.06)))
        c.font = '800 ' + ts + 'px ' + family
        while (ts > 14 && c.measureText(title).width > W - marginX * 2) {
          ts -= 2
          c.font = '800 ' + ts + 'px ' + family
        }
        c.fillStyle = '#ffffff'
        c.textAlign = 'left'
        c.textBaseline = 'middle'
        c.shadowColor = 'rgba(0,0,0,0.45)'
        c.shadowBlur = S * 0.025
        c.fillText(title, marginX, top + ts * 0.55)
        c.shadowColor = 'transparent'
        c.shadowBlur = 0
        const uw = S * 0.09 * easeOut(clamp(time / 0.55))
        c.fillStyle = accent
        c.beginPath()
        c.roundRect(marginX, top + ts * 1.3, uw, Math.max(3, S * 0.006), S * 0.003)
        c.fill()
        top += ts * 1.9
      } else {
        top = H * 0.09
      }
      const bottom = H * 0.9
      let leftRect = null
      let rightRect = null
      const gap = Math.max(12, S * 0.035)
      if (horizontal) {
        const paneW = (W - marginX * 2 - gap) / 2
        const paneH = bottom - top
        leftRect = { x: marginX, y: top, w: paneW, h: paneH }
        rightRect = { x: marginX + paneW + gap, y: top, w: paneW, h: paneH }
      } else {
        const paneW = W - marginX * 2
        const paneH = (bottom - top - gap) / 2
        leftRect = { x: marginX, y: top, w: paneW, h: paneH }
        rightRect = { x: marginX, y: top + paneH + gap, w: paneW, h: paneH }
      }
      const highlight = String(p.highlight ?? 'schedule')
      let active = 'none'
      if (highlight === 'left' || highlight === 'right') {
        active = highlight
      } else if (highlight === 'schedule') {
        const segs = self.segments || []
        for (const seg of segs) {
          if (time >= seg.a && time < seg.b) {
            active = seg.side
            break
          }
        }
      }
      c.save()
      c.globalAlpha = aIn
      if (horizontal) {
        const grad = c.createLinearGradient(0, top + gap, 0, bottom - gap)
        grad.addColorStop(0, hexA(accent, 0))
        grad.addColorStop(0.5, hexA(accent, 0.42))
        grad.addColorStop(1, hexA(accent, 0))
        c.fillStyle = grad
        const midX = W / 2
        c.fillRect(midX - Math.max(1, S * 0.0015), top + gap, Math.max(2, S * 0.003), bottom - top - gap * 2)
        const r = Math.max(8, S * 0.02)
        c.fillStyle = 'rgba(8,12,24,0.92)'
        c.beginPath()
        c.arc(midX, top + (bottom - top) / 2, r, 0, Math.PI * 2)
        c.fill()
        c.strokeStyle = accent
        c.lineWidth = Math.max(1.5, S * 0.003)
        c.stroke()
        c.fillStyle = accent
        c.beginPath()
        c.arc(midX, top + (bottom - top) / 2, r * 0.32, 0, Math.PI * 2)
        c.fill()
      } else {
        const midY = top + (bottom - top) / 2
        const grad = c.createLinearGradient(marginX, 0, W - marginX, 0)
        grad.addColorStop(0, hexA(accent, 0))
        grad.addColorStop(0.5, hexA(accent, 0.42))
        grad.addColorStop(1, hexA(accent, 0))
        c.fillStyle = grad
        c.fillRect(marginX, midY - Math.max(1, S * 0.0015), W - marginX * 2, Math.max(2, S * 0.003))
        const r = Math.max(8, S * 0.02)
        c.fillStyle = 'rgba(8,12,24,0.92)'
        c.beginPath()
        c.arc(W / 2, midY, r, 0, Math.PI * 2)
        c.fill()
        c.strokeStyle = accent
        c.lineWidth = Math.max(1.5, S * 0.003)
        c.stroke()
        c.fillStyle = accent
        c.beginPath()
        c.arc(W / 2, midY, r * 0.32, 0, Math.PI * 2)
        c.fill()
      }
      c.restore()
      const enterL = easeOut(clamp(time / duration))
      const enterR = easeOut(clamp((time - 0.1) / duration))
      drawPanel(c, leftRect, lf, self.leftImage, leftName, leftRole, active === 'left', active !== 'none' && active !== 'left', 'left', enterL)
      drawPanel(c, rightRect, rf, self.rightImage, rightName, rightRole, active === 'right', active !== 'none' && active !== 'right', 'right', enterR)
      function roundPath(cc, x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2)
        cc.beginPath()
        cc.moveTo(x + rr, y)
        cc.lineTo(x + w - rr, y)
        cc.quadraticCurveTo(x + w, y, x + w, y + rr)
        cc.lineTo(x + w, y + h - rr)
        cc.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
        cc.lineTo(x + rr, y + h)
        cc.quadraticCurveTo(x, y + h, x, y + h - rr)
        cc.lineTo(x, y + rr)
        cc.quadraticCurveTo(x, y, x + rr, y)
        cc.closePath()
      }
      function drawPanel(c, rect, frame, fallback, name, role, isActive, isInactive, side, enter) {
        if (enter <= 0) return
        const px = rect.x
        const py = rect.y
        const pw = rect.w
        const ph = rect.h
        const shift = (1 - enter) * S * 0.055
        const dx = horizontal ? (side === 'left' ? -shift : shift) : 0
        const dy = horizontal ? 0 : (side === 'left' ? -shift : shift)
        const radius = S * 0.035
        const pad = Math.max(10, Math.min(pw, ph) * 0.055)
        c.save()
        c.globalAlpha = aIn * enter
        c.translate(dx, dy)
        c.save()
        roundPath(c, px, py, pw, ph, radius)
        c.clip()
        const bg = c.createLinearGradient(px, py, px + pw, py + ph)
        bg.addColorStop(0, 'rgba(30,41,59,0.96)')
        bg.addColorStop(1, 'rgba(12,18,34,0.96)')
        c.fillStyle = bg
        c.fillRect(px, py, pw, ph)
        const bmp = frame || fallback
        if (bmp) {
          const fit = Math.max(pw / bmp.width, ph / bmp.height)
          const dw = bmp.width * fit
          const dh = bmp.height * fit
          c.drawImage(bmp, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh)
        } else {
          const initial = (name || '?').trim().charAt(0) || '?'
          c.font = '900 ' + Math.round(Math.min(pw, ph) * 0.3) + 'px ' + family
          c.fillStyle = 'rgba(255,255,255,0.14)'
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          c.fillText(initial, px + pw / 2, py + ph / 2)
        }
        const shade = c.createLinearGradient(0, py + ph * 0.48, 0, py + ph)
        shade.addColorStop(0, 'rgba(3,7,18,0)')
        shade.addColorStop(1, 'rgba(3,7,18,0.86)')
        c.fillStyle = shade
        c.fillRect(px, py + ph * 0.48, pw, ph * 0.52)
        c.restore()
        if (isInactive && dimInactive > 0) {
          c.save()
          roundPath(c, px, py, pw, ph, radius)
          c.clip()
          c.fillStyle = 'rgba(2,6,16,' + dimInactive + ')'
          c.fillRect(px, py, pw, ph)
          c.restore()
        }
        if (isActive) {
          c.save()
          c.shadowColor = hexA(accent, 0.6)
          c.shadowBlur = S * 0.05
          c.strokeStyle = accent
          c.lineWidth = Math.max(3, S * 0.006)
          roundPath(c, px, py, pw, ph, radius)
          c.stroke()
          c.restore()
        } else {
          c.lineWidth = Math.max(1, S * 0.0018)
          c.strokeStyle = 'rgba(255,255,255,0.16)'
          roundPath(c, px, py, pw, ph, radius)
          c.stroke()
        }
        const nameSize0 = Math.max(14, Math.round(Math.min(pw * 0.085, ph * 0.1, S * 0.038)))
        const roleSize0 = Math.max(11, Math.round(nameSize0 * 0.62))
        let nameSize = nameSize0
        c.font = '800 ' + nameSize + 'px ' + family
        const maxNameW = pw - pad * 2
        while (nameSize > 11 && c.measureText(name).width > maxNameW) {
          nameSize -= 1
          c.font = '800 ' + nameSize + 'px ' + family
        }
        let roleSize = roleSize0
        c.font = '500 ' + roleSize + 'px ' + family
        while (roleSize > 9 && c.measureText(role).width > maxNameW) {
          roleSize -= 1
          c.font = '500 ' + roleSize + 'px ' + family
        }
        let ny = py + ph - pad
        if (role) {
          c.font = '500 ' + roleSize + 'px ' + family
          c.fillStyle = 'rgba(255,255,255,0.76)'
          c.textAlign = 'left'
          c.textBaseline = 'middle'
          c.fillText(role, px + pad, ny - roleSize * 0.5)
          ny -= roleSize * 1.45
        }
        c.font = '800 ' + nameSize + 'px ' + family
        c.fillStyle = '#ffffff'
        c.shadowColor = 'rgba(0,0,0,0.5)'
        c.shadowBlur = S * 0.016
        c.textAlign = 'left'
        c.textBaseline = 'middle'
        c.fillText(name, px + pad, ny - nameSize * 0.5)
        c.shadowColor = 'transparent'
        c.shadowBlur = 0
        if (isActive) {
          const pillPop = back(clamp((time - 0.25) / 0.4))
          if (pillPop > 0) {
            const ps = Math.max(10, Math.round(S * 0.024))
            c.font = '800 ' + ps + 'px ' + family
            const label = '发言中'
            const dotR = ps * 0.22
            const pillH = ps * 1.9
            const pillW = c.measureText(label).width + ps * 1.6 + dotR * 2
            const bx = px + pad
            const by = py + pad
            c.save()
            c.translate(bx + pillW / 2, by + pillH / 2)
            c.scale(pillPop, pillPop)
            c.fillStyle = accent
            c.beginPath()
            c.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, pillH / 2)
            c.fill()
            c.fillStyle = '#071018'
            c.beginPath()
            c.arc(-pillW / 2 + ps * 0.95, 0, dotR * (0.7 + 0.3 * Math.sin(time * 5)), 0, Math.PI * 2)
            c.fill()
            c.fillStyle = '#071018'
            c.textAlign = 'left'
            c.textBaseline = 'middle'
            c.fillText(label, -pillW / 2 + ps * 1.45, ps * 0.04)
            c.restore()
          }
          if (showWave) {
            const bars = 4
            const barW = Math.max(3, S * 0.006)
            const barGap = Math.max(2, barW * 0.55)
            const maxH = Math.max(12, S * 0.04)
            const totalW = bars * barW + (bars - 1) * barGap
            const wx = px + pw - pad - totalW
            const wy = py + pad + maxH
            c.save()
            for (let b = 0; b < bars; b++) {
              const wave = 0.35 + 0.65 * Math.abs(Math.sin(time * 5.2 + b * 1.35))
              const bh = Math.max(barW, maxH * wave)
              c.fillStyle = accent
              c.beginPath()
              c.roundRect(wx + b * (barW + barGap), wy - bh, barW, bh, barW / 2)
              c.fill()
            }
            c.restore()
          }
        }
        c.restore()
      }
      function hexA(hex, a) {
        const s = String(hex || '#38bdf8').replace('#', '')
        const full = s.length === 3 ? s.split('').map(function (ch) { return ch + ch }).join('') : s
        const nn = parseInt(full, 16)
        if (!isFinite(nn) || full.length !== 6) return 'rgba(56,189,248,' + a + ')'
        return 'rgba(' + ((nn >> 16) & 255) + ',' + ((nn >> 8) & 255) + ',' + (nn & 255) + ',' + a + ')'
      }
    }
  },
  dispose() {},
})
`


const PARTICLE_GALAXY_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: true,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 6,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'title', label: '标题', type: 'string', default: 'GALAXY' },
    { key: 'accent', label: '主色', type: 'color', default: '#22d3ee' },
    { key: 'accent2', label: '辅色', type: 'color', default: '#a855f7' },
  ],
  params: [
    { key: 'count', label: '粒子数量', type: 'number', min: 4000, max: 60000, step: 1000, default: 24000 },
    { key: 'arms', label: '旋臂数量', type: 'number', min: 2, max: 8, step: 1, default: 4 },
    { key: 'tilt', label: '倾角（度）', type: 'number', min: 0, max: 90, step: 1, default: 58 },
    { key: 'duration', label: '自转时长（秒）', type: 'number', min: 0.3, max: 20, step: 0.1, default: 6 },
  ],
}

const PARTICLE_MORPH_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: true,
  defaultDuration: 5,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'accent', label: '主色', type: 'color', default: '#22d3ee' },
    { key: 'accent2', label: '辅色', type: 'color', default: '#a855f7' },
  ],
  params: [
    { key: 'shape', label: '几何体', type: 'enum', options: ['knot', 'sphere', 'heart', 'helix'], default: 'knot' },
    { key: 'count', label: '粒子数量', type: 'number', min: 4000, max: 60000, step: 1000, default: 20000 },
    { key: 'spin', label: '旋转速度', type: 'number', min: 0, max: 2, step: 0.1, default: 0.6 },
    { key: 'duration', label: '入场时长（秒）', type: 'number', min: 0.3, max: 20, step: 0.1, default: 5 },
  ],
}

const PARTICLE_BURST_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: true,
  defaultDuration: 2,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'accent', label: '主色', type: 'color', default: '#22d3ee' },
    { key: 'accent2', label: '辅色', type: 'color', default: '#a855f7' },
  ],
  params: [
    { key: 'count', label: '粒子数量', type: 'number', min: 4000, max: 60000, step: 1000, default: 20000 },
    { key: 'rings', label: '扩散光环', type: 'boolean', default: true },
    { key: 'flare', label: '中心闪光', type: 'boolean', default: true },
    { key: 'duration', label: '爆炸时长（秒）', type: 'number', min: 0.5, max: 4, step: 0.1, default: 1.6 },
  ],
}

const PARTICLE_TEXT_MANIFEST: MotionComponentManifest = {
  version: 1,
  three: true,
  fontFamily: 'noto-sans-sc',
  defaultDuration: 4,
  defaultBox: { x: 0, y: 0, w: 1, h: 1 },
  contentParams: [
    { key: 'text', label: '主文字', type: 'string', default: 'CRAFT' },
    { key: 'subline', label: '副文字', type: 'string', default: '' },
    { key: 'accent', label: '主色', type: 'color', default: '#22d3ee' },
    { key: 'accent2', label: '辅色', type: 'color', default: '#a855f7' },
  ],
  params: [
    { key: 'count', label: '粒子数量', type: 'number', min: 4000, max: 60000, step: 1000, default: 24000 },
    { key: 'fontFamily', label: '字体', type: 'string', default: 'noto-sans-sc' },
    { key: 'duration', label: '汇聚时长（秒）', type: 'number', min: 0.5, max: 10, step: 0.1, default: 4 },
  ],
}

/** Shared prefix for the Three.js particle templates (opened IIFE + helpers; each body closes it). */
const PARTICLE_BASE = `
(function () {
  function rngOf(seed) {
    var s = (seed >>> 0) || 0x9e3779b9
    return function () {
      s = (s + 0x6d2b79f5) >>> 0
      var t = s
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }
  function clampNum(v, lo, hi, fallback) {
    var n = Number(v)
    return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback
  }
  function hexRgb(hex) {
    var s = String(hex || '#22d3ee').replace('#', '')
    var full = s.length === 3 ? s[0] + s[0] + s[1] + s[1] + s[2] + s[2] : s
    var n = parseInt(full, 16)
    if (!isFinite(n) || full.length !== 6) return [0.13, 0.83, 0.93]
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
  }
  function mixRgb(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  }
  var P_VERT = 'attribute vec3 aColor; attribute float aSize; varying vec3 vColor; uniform float uScale; void main(){ vColor = aColor; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = max(1.0, aSize * uScale / max(0.8, -mv.z)); gl_Position = projectionMatrix * mv; }'
  var P_FRAG = 'varying vec3 vColor; uniform float uAlpha; void main(){ vec2 d = gl_PointCoord - vec2(0.5); float r = length(d); if (r > 0.5) discard; float a = smoothstep(0.5, 0.0, r) * uAlpha; gl_FragColor = vec4(vColor, a); }'
  function makeKit(T, host, count) {
    var geo = new T.BufferGeometry()
    var pos = new Float32Array(count * 3)
    var col = new Float32Array(count * 3)
    var siz = new Float32Array(count)
    geo.setAttribute('position', new T.BufferAttribute(pos, 3))
    geo.setAttribute('aColor', new T.BufferAttribute(col, 3))
    geo.setAttribute('aSize', new T.BufferAttribute(siz, 1))
    var mat = new T.ShaderMaterial({
      uniforms: { uScale: { value: Math.max(8, host.height * 0.012) }, uAlpha: { value: 1 } },
      vertexShader: P_VERT,
      fragmentShader: P_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: T.AdditiveBlending,
    })
    var points = new T.Points(geo, mat)
    points.frustumCulled = false
    return { geo: geo, mat: mat, points: points, pos: pos, col: col, siz: siz }
  }
  function makeStage(T, host) {
    var renderer = new T.WebGLRenderer({ canvas: host.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
    renderer.setPixelRatio(1)
    renderer.setSize(host.width, host.height, false)
    renderer.setClearColor(0x000000, 0)
    var scene = new T.Scene()
    var aspect = host.width / Math.max(1, host.height)
    var camera = new T.PerspectiveCamera(40, aspect, 0.1, 120)
    scene.add(camera)
    return { renderer: renderer, scene: scene, camera: camera, aspect: aspect }
  }
  function labelPlane(T, text, family, color, widthWorld, heightWorld) {
    var cw = 1024, ch = 256
    var cv = new OffscreenCanvas(cw, ch)
    var ctx = cv.getContext('2d')
    ctx.clearRect(0, 0, cw, ch)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = color
    ctx.font = '800 150px ' + family
    ctx.fillText(String(text || ''), cw / 2, ch / 2, cw * 0.9)
    var tex = new T.CanvasTexture(cv)
    tex.minFilter = T.LinearFilter
    tex.magFilter = T.LinearFilter
    if ('SRGBColorSpace' in T) tex.colorSpace = T.SRGBColorSpace
    tex.needsUpdate = true
    var geo = new T.PlaneGeometry(widthWorld, heightWorld)
    var mat = new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false })
    var mesh = new T.Mesh(geo, mat)
    mesh.frustumCulled = false
    return { mesh: mesh, geo: geo, mat: mat, tex: tex }
  }
`

const PARTICLE_GALAXY_CODE = PARTICLE_BASE + `
  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing')
      this.params = params
      this.count = Math.round(clampNum(params.count, 4000, 60000, 24000))
      this.arms = Math.round(clampNum(params.arms, 2, 8, 4))
      this.tilt = clampNum(params.tilt, 0, 90, 58) * Math.PI / 180
      this.dur = clampNum(params.duration, 0.3, 20, 6)
      const rng = rngOf((Number(host.seed) || 0) * 2654435761 + 0x51ed)
      const ca = hexRgb(params.accent), cb = hexRgb(params.accent2)
      const stage = makeStage(T, host)
      const kit = makeKit(T, host, this.count)
      const seeds = []
      for (let i = 0; i < this.count; i++) {
        const core = rng() < 0.12
        const r = core ? 0.03 + Math.pow(rng(), 1.6) * 0.22 : 0.18 + Math.pow(rng(), 0.62) * 0.82
        const arm = Math.floor(rng() * this.arms)
        const jitter = (rng() + rng() + rng() - 1.5) * (0.38 - 0.18 * r)
        const ang0 = arm / this.arms * Math.PI * 2 + r * 2.9 + jitter
        const y0 = (rng() + rng() + rng() - 1.5) * 0.16 * (1.1 - r) * (core ? 0.5 : 1)
        const speed = (0.4 + 1.55 / (0.35 + r * 1.2)) * 2.2 / this.dur
        const phase = rng() * Math.PI * 2
        const tw = rng()
        let c = mixRgb(ca, cb, clampNum(rng() * 0.6 + r * 0.4 + (core ? 0.15 : 0), 0, 1, 0.4))
        if (core) c = mixRgb(c, [1, 1, 1], 0.35)
        kit.col[i * 3] = c[0]; kit.col[i * 3 + 1] = c[1]; kit.col[i * 3 + 2] = c[2]
        kit.siz[i] = core ? 1.1 + tw * 1.4 : 0.55 + tw * 1.0
        seeds.push({ r: r, ang0: ang0, y0: y0, speed: speed, phase: phase })
      }
      kit.geo.attributes.aColor.needsUpdate = true
      kit.geo.attributes.aSize.needsUpdate = true
      stage.scene.add(kit.points)
      this.kit = kit; this.stage = stage; this.seeds = seeds
      const title = String(params.title ?? '').trim()
      if (title) {
        const family = host.fontFamily || 'sans-serif'
        const label = labelPlane(T, title, family, '#ffffff', 2.6, 0.65)
        label.mesh.position.set(0, -1.05, 0.35)
        stage.scene.add(label.mesh)
        this.label = label
      }
    },
    renderFrame(time) {
      const t = Math.max(0, time)
      const p = this.kit.pos, seeds = this.seeds
      const ct = Math.cos(this.tilt), st = Math.sin(this.tilt)
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i]
        const a = s.ang0 + t * s.speed
        const x = Math.cos(a) * s.r
        const z0 = Math.sin(a) * s.r
        const y0 = s.y0 + Math.sin(t * 1.1 + s.phase) * 0.012
        p[i * 3] = x
        p[i * 3 + 1] = y0 * ct - z0 * st
        p[i * 3 + 2] = y0 * st + z0 * ct
      }
      this.kit.geo.attributes.position.needsUpdate = true
      const push = 1 - 0.16 * clampNum(t / Math.max(0.1, this.dur), 0, 1, 0)
      const fit = Math.max(0.45, Math.min(1, this.stage.aspect / 1.1))
      this.stage.camera.position.set(0, 0.05, 5.6 * push / fit)
      this.stage.camera.lookAt(0, 0, 0)
      this.kit.mat.uniforms.uAlpha.value = clampNum(t / 0.35, 0, 1, 1)
      if (this.label) this.label.mat.opacity = clampNum((t - 0.35) / 0.9, 0, 1, 0)
      this.stage.renderer.render(this.stage.scene, this.stage.camera)
    },
    dispose() {
      if (this.kit) { this.kit.geo.dispose(); this.kit.mat.dispose() }
      if (this.label) { this.label.geo.dispose(); this.label.mat.dispose(); this.label.tex.dispose() }
      this.stage?.renderer?.dispose?.()
      this.kit = null; this.stage = null; this.label = null
    },
  })
})()
`

const PARTICLE_MORPH_CODE = PARTICLE_BASE + `
  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing')
      this.params = params
      const rawShape = String(params.shape ?? 'knot')
      this.shape = ['knot', 'sphere', 'heart', 'helix'].indexOf(rawShape) >= 0 ? rawShape : 'knot'
      this.count = Math.round(clampNum(params.count, 4000, 60000, 20000))
      this.spin = clampNum(params.spin, 0, 2, 0.6)
      this.dur = clampNum(params.duration, 0.3, 20, 5)
      const rng = rngOf((Number(host.seed) || 0) * 2246822519 + 0x3c6e)
      const ca = hexRgb(params.accent), cb = hexRgb(params.accent2)
      const stage = makeStage(T, host)
      const kit = makeKit(T, host, this.count)
      const seeds = []
      for (let i = 0; i < this.count; i++) {
        let tx = 0, ty = 0, tz = 0
        if (this.shape === 'sphere') {
          const th = rng() * Math.PI * 2, u = rng() * 2 - 1
          const rad = Math.sqrt(Math.max(0, 1 - u * u))
          const rr = 0.82 + rng() * 0.12
          tx = Math.cos(th) * rad * rr; ty = u * rr; tz = Math.sin(th) * rad * rr
        } else if (this.shape === 'heart') {
          const th = rng() * Math.PI * 2
          const s = Math.sin(th)
          const hx = 16 * s * s * s / 17
          const hy = (13 * Math.cos(th) - 5 * Math.cos(2 * th) - 2 * Math.cos(3 * th) - Math.cos(4 * th)) / 17
          tx = hx * 0.95
          ty = hy * 0.95 + 0.05
          tz = (rng() * 2 - 1) * 0.34 * Math.max(0.18, 1 - Math.abs(hx) * 0.55)
        } else if (this.shape === 'helix') {
          const u = rng() * Math.PI * 4
          const y = (u / (Math.PI * 4) - 0.5) * 2.05
          if (rng() < 0.16) {
            const rr = rng() * 2 - 1
            tx = Math.cos(u) * 0.55 * rr; ty = y; tz = Math.sin(u) * 0.55 * rr
          } else {
            const ph = u + (rng() < 0.5 ? 0 : Math.PI)
            tx = Math.cos(ph) * 0.55; ty = y; tz = Math.sin(ph) * 0.55
          }
        } else {
          const u = rng() * Math.PI * 2
          const p = 2, q = 3
          const rr = 2 + Math.cos(q * u)
          tx = rr * Math.cos(p * u) * 0.34
          ty = rr * Math.sin(p * u) * 0.34
          tz = -Math.sin(q * u) * 0.34
          const jx = rng() + rng() + rng() - 1.5
          const jy = rng() + rng() + rng() - 1.5
          const jz = rng() + rng() + rng() - 1.5
          tx += jx * 0.09; ty += jy * 0.09; tz += jz * 0.09
        }
        const su = rng() * 2 - 1, sth = rng() * Math.PI * 2
        const srad = Math.sqrt(Math.max(0, 1 - su * su))
        const sdist = 2.3 + rng() * 2.4
        const sx = Math.cos(sth) * srad * sdist
        const sy = su * sdist
        const sz = Math.sin(sth) * srad * sdist
        const phase = rng() * Math.PI * 2
        const delay = rng() * 0.5
        const tw = rng()
        const c = mixRgb(ca, cb, clampNum(rng() * 0.7 + 0.15, 0, 1, 0.4))
        kit.col[i * 3] = c[0]; kit.col[i * 3 + 1] = c[1]; kit.col[i * 3 + 2] = c[2]
        kit.siz[i] = 0.65 + tw * 1.05
        seeds.push({ tx: tx, ty: ty, tz: tz, sx: sx, sy: sy, sz: sz, phase: phase, delay: delay })
      }
      kit.geo.attributes.aColor.needsUpdate = true
      kit.geo.attributes.aSize.needsUpdate = true
      stage.scene.add(kit.points)
      this.kit = kit; this.stage = stage; this.seeds = seeds
    },
    renderFrame(time) {
      const t = Math.max(0, time)
      const p = this.kit.pos, seeds = this.seeds
      const twist = t * this.spin * 0.75 + 0.35
      const cy = Math.cos(twist), sy = Math.sin(twist)
      const enterDur = Math.min(1.6, Math.max(0.6, this.dur * 0.35))
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i]
        const k = clampNum((t - s.delay * enterDur * 0.6) / (enterDur * 0.75), 0, 1, 0)
        const e = 1 - Math.pow(1 - k, 3)
        const wobble = Math.sin(t * 1.2 + s.phase) * 0.016
        const tx = s.tx * cy + s.tz * sy
        const ty = s.ty + wobble
        const tz = -s.tx * sy + s.tz * cy
        const drift = 0.04 * (1 - e)
        p[i * 3] = s.sx + (tx - s.sx) * e + Math.sin(t * 1.7 + s.phase) * drift
        p[i * 3 + 1] = s.sy + (ty - s.sy) * e + Math.cos(t * 1.4 + s.phase) * drift
        p[i * 3 + 2] = s.sz + (tz - s.sz) * e
      }
      this.kit.geo.attributes.position.needsUpdate = true
      this.kit.mat.uniforms.uAlpha.value = clampNum(t / 0.2, 0, 1, 1)
      const fit = Math.max(0.45, Math.min(1, this.stage.aspect / 1.1))
      this.stage.camera.position.set(0, 0.55, 5.7 / fit)
      this.stage.camera.lookAt(0, 0, 0)
      this.stage.renderer.render(this.stage.scene, this.stage.camera)
    },
    dispose() {
      if (this.kit) { this.kit.geo.dispose(); this.kit.mat.dispose() }
      this.stage?.renderer?.dispose?.()
      this.kit = null; this.stage = null
    },
  })
})()
`

const PARTICLE_BURST_CODE = PARTICLE_BASE + `
  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing')
      this.params = params
      this.count = Math.round(clampNum(params.count, 4000, 60000, 20000))
      this.dur = clampNum(params.duration, 0.5, 4, 1.6)
      const rng = rngOf((Number(host.seed) || 0) * 3266489917 + 0x7f4a)
      const ca = hexRgb(params.accent), cb = hexRgb(params.accent2)
      const stage = makeStage(T, host)
      const kit = makeKit(T, host, this.count)
      const seeds = []
      for (let i = 0; i < this.count; i++) {
        const u = rng() * 2 - 1, th = rng() * Math.PI * 2
        const rad = Math.sqrt(Math.max(0, 1 - u * u))
        const dx = Math.cos(th) * rad, dy = u, dz = Math.sin(th) * rad
        const dist = 0.55 + Math.pow(rng(), 0.7) * 1.85
        const phase = rng() * Math.PI * 2
        const tw = rng()
        const c = mixRgb(ca, cb, clampNum(rng() * 0.7 + 0.15, 0, 1, 0.4))
        kit.col[i * 3] = c[0]; kit.col[i * 3 + 1] = c[1]; kit.col[i * 3 + 2] = c[2]
        kit.siz[i] = 0.7 + tw * 1.35
        seeds.push({ dx: dx, dy: dy, dz: dz, dist: dist, phase: phase })
      }
      kit.geo.attributes.aColor.needsUpdate = true
      kit.geo.attributes.aSize.needsUpdate = true
      stage.scene.add(kit.points)
      this.kit = kit; this.stage = stage; this.seeds = seeds
      this.rings = []
      if (params.rings !== false) {
        for (let j = 0; j < 2; j++) {
          const geo = new T.RingGeometry(0.93, 1.0, 96)
          const mat = new T.MeshBasicMaterial({
            color: new T.Color(j === 0 ? String(params.accent || '#22d3ee') : String(params.accent2 || '#a855f7')),
            transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, depthTest: false,
            blending: T.AdditiveBlending, toneMapped: false,
          })
          const mesh = new T.Mesh(geo, mat)
          mesh.frustumCulled = false
          stage.scene.add(mesh)
          this.rings.push({ mesh: mesh, geo: geo, mat: mat, delay: j * 0.14 })
        }
      }
      if (params.flare !== false) {
        const cv = new OffscreenCanvas(256, 256)
        const ctx = cv.getContext('2d')
        const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
        const c0 = hexRgb(params.accent), c1 = hexRgb(params.accent2)
        const rgba = function (c, a) { return 'rgba(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ',' + a + ')' }
        grad.addColorStop(0, rgba([1, 1, 1], 1))
        grad.addColorStop(0.22, rgba(c0, 0.85))
        grad.addColorStop(0.55, rgba(c1, 0.25))
        grad.addColorStop(1, rgba(c1, 0))
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, 256, 256)
        const tex = new T.CanvasTexture(cv)
        if ('SRGBColorSpace' in T) tex.colorSpace = T.SRGBColorSpace
        tex.needsUpdate = true
        const geo = new T.PlaneGeometry(2.4, 2.4)
        const mat = new T.MeshBasicMaterial({
          map: tex, transparent: true, opacity: 0, depthWrite: false, depthTest: false,
          blending: T.AdditiveBlending, toneMapped: false,
        })
        const mesh = new T.Mesh(geo, mat)
        mesh.frustumCulled = false
        stage.scene.add(mesh)
        this.flare = { mesh: mesh, geo: geo, mat: mat, tex: tex }
      }
    },
    renderFrame(time) {
      const t = Math.max(0, time)
      const p = this.kit.pos, seeds = this.seeds
      const prog = clampNum(t / this.dur, 0, 1, 0)
      const growth = 1 - Math.exp(-4.6 * prog)
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i]
        const r = growth * s.dist * 2.25
        const spark = 1 + Math.sin(t * 8 + s.phase) * 0.03
        p[i * 3] = s.dx * r * spark
        p[i * 3 + 1] = s.dy * r * spark
        p[i * 3 + 2] = s.dz * r * spark
      }
      this.kit.geo.attributes.position.needsUpdate = true
      this.kit.mat.uniforms.uAlpha.value = clampNum(1 - Math.max(0, prog - 0.72) / 0.28, 0, 1, 1)
      for (let j = 0; j < this.rings.length; j++) {
        const ring = this.rings[j]
        const rp = clampNum((t - ring.delay) / (this.dur * 0.85), 0, 1, 0)
        const ease = 1 - Math.pow(1 - rp, 2.4)
        ring.mesh.scale.setScalar(0.18 + 3.5 * ease)
        ring.mesh.rotation.z = j * 0.65 + t * 0.18
        ring.mat.opacity = (1 - rp) * (1 - rp) * 0.85
      }
      if (this.flare) {
        const flash = Math.exp(-t * 5.2 / Math.max(0.4, this.dur * 0.45))
        this.flare.mesh.scale.setScalar(0.75 + (1 - flash) * 0.95)
        this.flare.mat.opacity = flash * 0.95
      }
      const fit = Math.max(0.45, Math.min(1, this.stage.aspect / 1.1))
      this.stage.camera.position.set(0, 0, 5.8 * (1 + 0.08 * growth) / fit)
      this.stage.camera.lookAt(0, 0, 0)
      this.stage.renderer.render(this.stage.scene, this.stage.camera)
    },
    dispose() {
      if (this.kit) { this.kit.geo.dispose(); this.kit.mat.dispose() }
      for (const ring of this.rings ?? []) { ring.geo.dispose(); ring.mat.dispose() }
      if (this.flare) { this.flare.geo.dispose(); this.flare.mat.dispose(); this.flare.tex.dispose() }
      this.stage?.renderer?.dispose?.()
      this.kit = null; this.stage = null; this.rings = []; this.flare = null
    },
  })
})()
`

const PARTICLE_TEXT_CODE = PARTICLE_BASE + `
  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing')
      const family = host.fontFamily
      if (!family) throw new Error('project font is not loaded for this motion component')
      this.params = params
      const text = String(params.text ?? 'CRAFT').trim() || 'CRAFT'
      const subline = String(params.subline ?? '').trim()
      this.count = Math.round(clampNum(params.count, 4000, 60000, 24000))
      this.dur = clampNum(params.duration, 0.5, 10, 4)
      const cw = 1200, ch = 600, maxW = cw * 0.86
      const cv = new OffscreenCanvas(cw, ch)
      const ctx = cv.getContext('2d')
      ctx.clearRect(0, 0, cw, ch)
      ctx.fillStyle = '#fff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      let fs = 260
      ctx.font = '800 ' + fs + 'px ' + family
      const mm = ctx.measureText(text)
      if (mm.width > maxW) { fs = Math.max(80, Math.floor(fs * maxW / mm.width)); ctx.font = '800 ' + fs + 'px ' + family }
      ctx.fillText(text, cw / 2, subline ? ch * 0.43 : ch * 0.5, maxW)
      if (subline) {
        let sfs = 92
        ctx.font = '600 ' + sfs + 'px ' + family
        const sm = ctx.measureText(subline)
        if (sm.width > maxW * 0.9) { sfs = Math.max(36, Math.floor(sfs * maxW * 0.9 / sm.width)); ctx.font = '600 ' + sfs + 'px ' + family }
        ctx.globalAlpha = 0.85
        ctx.fillText(subline, cw / 2, ch * 0.72, maxW * 0.9)
      }
      const data = ctx.getImageData(0, 0, cw, ch).data
      const pts = []
      const step = 2
      for (let y = 0; y < ch; y += step) {
        for (let x = 0; x < cw; x += step) {
          if (data[(y * cw + x) * 4 + 3] > 70) pts.push([(x / cw) * 2 - 1, -((y / ch) * 2 - 1)])
        }
      }
      if (pts.length === 0) {
        for (let i = 0; i < 400; i++) {
          const a = i / 400 * Math.PI * 2
          pts.push([Math.cos(a) * 0.8, Math.sin(a) * 0.4])
        }
      }
      const rng = rngOf((Number(host.seed) || 0) * 668265263 + 0x1d3a)
      const ca = hexRgb(params.accent), cb = hexRgb(params.accent2)
      const stage = makeStage(T, host)
      const kit = makeKit(T, host, this.count)
      const seeds = []
      for (let i = 0; i < this.count; i++) {
        const pick = pts[Math.floor(rng() * pts.length)]
        const tx = pick[0] * 1.78 + (rng() - 0.5) * 0.028
        const ty = pick[1] * 0.92 + (rng() - 0.5) * 0.028
        const tz = (rng() - 0.5) * 0.2
        const su = rng() * 2 - 1, sth = rng() * Math.PI * 2
        const srad = Math.sqrt(Math.max(0, 1 - su * su))
        const sdist = 2.3 + rng() * 2.5
        const sx = Math.cos(sth) * srad * sdist
        const sy = su * sdist
        const sz = Math.sin(sth) * srad * sdist
        const phase = rng() * Math.PI * 2
        const delay = rng() * 0.55
        const tw = rng()
        const c = mixRgb(ca, cb, clampNum((tx + 1.8) / 3.6 * 0.7 + rng() * 0.3, 0, 1, 0.4))
        kit.col[i * 3] = c[0]; kit.col[i * 3 + 1] = c[1]; kit.col[i * 3 + 2] = c[2]
        kit.siz[i] = 0.65 + tw * 1.05
        seeds.push({ tx: tx, ty: ty, tz: tz, sx: sx, sy: sy, sz: sz, phase: phase, delay: delay })
      }
      kit.geo.attributes.aColor.needsUpdate = true
      kit.geo.attributes.aSize.needsUpdate = true
      stage.scene.add(kit.points)
      this.kit = kit; this.stage = stage; this.seeds = seeds
      const tan = Math.tan(20 * Math.PI / 180)
      this.baseZ = Math.max(3.8, 3.6 / (0.78 * 2 * tan * Math.max(0.2, stage.aspect)))
    },
    renderFrame(time) {
      const t = Math.max(0, time)
      const p = this.kit.pos, seeds = this.seeds
      const enterDur = Math.min(1.4, Math.max(0.5, this.dur * 0.4))
      const exit = clampNum((t - this.dur * 0.84) / Math.max(0.05, this.dur * 0.16), 0, 1, 0)
      const rotY = Math.sin(t * 0.45) * 0.14 + t * 0.06
      const cy = Math.cos(rotY), sy = Math.sin(rotY)
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i]
        const k = clampNum((t - s.delay) / (enterDur * 0.82), 0, 1, 0)
        const e = 1 - Math.pow(1 - k, 3)
        const wob = Math.sin(t * 1.25 + s.phase) * 0.03
        const br = 1 + Math.sin(t * 1.8 + s.phase * 0.5) * 0.015
        const tx = (s.tx * cy + s.tz * sy) * br
        const ty = s.ty * br + wob
        const tz = (-s.tx * sy + s.tz * cy) * br
        let x = s.sx + (tx - s.sx) * e + Math.sin(t * 1.1 + s.phase) * 0.025 * (1 - e)
        let y = s.sy + (ty - s.sy) * e + Math.cos(t * 1.3 + s.phase) * 0.025 * (1 - e)
        let z = s.sz + (tz - s.sz) * e
        if (exit > 0) {
          const push = 1 + exit * 1.3
          x *= push; y *= push; z *= push
        }
        p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z
      }
      this.kit.geo.attributes.position.needsUpdate = true
      this.kit.mat.uniforms.uAlpha.value = clampNum((t - 0.05) / 0.25, 0, 1, 1) * (1 - exit)
      const fit = Math.min(1, 0.95 + 0.05 * clampNum(t / Math.max(0.1, this.dur), 0, 1, 0))
      this.stage.camera.position.set(0, 0, this.baseZ * fit)
      this.stage.camera.lookAt(0, 0, 0)
      this.stage.renderer.render(this.stage.scene, this.stage.camera)
    },
    dispose() {
      if (this.kit) { this.kit.geo.dispose(); this.kit.mat.dispose() }
      this.stage?.renderer?.dispose?.()
      this.kit = null; this.stage = null
    },
  })
})()
`

const BUILTIN_SOURCES: Record<string, MotionComponentSource> = {
  'builtin/album-card': { manifest: ALBUM_CARD_MANIFEST, code: ALBUM_CARD_CODE },
  'builtin/annotation-callout': { manifest: ANNOTATION_CALLOUT_MANIFEST, code: ANNOTATION_CALLOUT_CODE },
  'builtin/bar-chart': { manifest: BAR_CHART_MANIFEST, code: BAR_CHART_CODE },
  'builtin/before-after': { manifest: BEFORE_AFTER_MANIFEST, code: BEFORE_AFTER_CODE },
  'builtin/chapter-card': { manifest: CHAPTER_CARD_MANIFEST, code: CHAPTER_CARD_CODE },
  'builtin/chat-bubble': { manifest: CHAT_BUBBLE_MANIFEST, code: CHAT_BUBBLE_CODE },
  'builtin/checklist': { manifest: CHECKLIST_MANIFEST, code: CHECKLIST_CODE },
  'builtin/comment-card': { manifest: COMMENT_CARD_MANIFEST, code: COMMENT_CARD_CODE },
  'builtin/compare-vs': { manifest: COMPARE_VS_MANIFEST, code: COMPARE_VS_CODE },
  'builtin/confetti-burst': { manifest: CONFETTI_BURST_MANIFEST, code: CONFETTI_BURST_CODE },
  'builtin/count-up': { manifest: COUNT_UP_MANIFEST, code: COUNT_UP_CODE },
  'builtin/countdown-ring': { manifest: COUNTDOWN_RING_MANIFEST, code: COUNTDOWN_RING_CODE },
  'builtin/cta-endcard': { manifest: CTA_ENDCARD_MANIFEST, code: CTA_ENDCARD_CODE },
  'builtin/donut-chart': { manifest: DONUT_CHART_MANIFEST, code: DONUT_CHART_CODE },
  'builtin/glass-card-three': { manifest: GLASS_CARD_MANIFEST, code: GLASS_CARD_CODE },
  'builtin/image-parallax': { manifest: IMAGE_PARALLAX_MANIFEST, code: IMAGE_PARALLAX_CODE },
  'builtin/interview-split': { manifest: INTERVIEW_SPLIT_MANIFEST, code: INTERVIEW_SPLIT_CODE },
  'builtin/karaoke-caption': { manifest: KARAOKE_CAPTION_MANIFEST, code: KARAOKE_CAPTION_CODE },
  'builtin/kinetic-title': { manifest: KINETIC_TITLE_MANIFEST, code: KINETIC_TITLE_CODE },
  'builtin/kpi-dashboard': { manifest: KPI_DASHBOARD_MANIFEST, code: KPI_DASHBOARD_CODE },
  'builtin/line-chart': { manifest: LINE_CHART_MANIFEST, code: LINE_CHART_CODE },
  'builtin/logo-reveal-3d': { manifest: LOGO_REVEAL_3D_MANIFEST, code: LOGO_REVEAL_3D_CODE },
  'builtin/lower-third': { manifest: LOWER_THIRD_MANIFEST, code: LOWER_THIRD_CODE },
  'builtin/neon-flicker-title': { manifest: NEON_FLICKER_TITLE_MANIFEST, code: NEON_FLICKER_TITLE_CODE },
  'builtin/particle-burst': { manifest: PARTICLE_BURST_MANIFEST, code: PARTICLE_BURST_CODE },
  'builtin/particle-galaxy': { manifest: PARTICLE_GALAXY_MANIFEST, code: PARTICLE_GALAXY_CODE },
  'builtin/particle-morph': { manifest: PARTICLE_MORPH_MANIFEST, code: PARTICLE_MORPH_CODE },
  'builtin/particle-text': { manifest: PARTICLE_TEXT_MANIFEST, code: PARTICLE_TEXT_CODE },
  'builtin/photo-card-3d': { manifest: PHOTO_CARD_3D_MANIFEST, code: PHOTO_CARD_3D_CODE },
  'builtin/photo-wall': { manifest: PHOTO_WALL_MANIFEST, code: PHOTO_WALL_CODE },
  'builtin/previz-shot': { manifest: PREVIZ_SHOT_MANIFEST, code: PREVIZ_SHOT_CODE },
  'builtin/product-stand': { manifest: PRODUCT_STAND_MANIFEST, code: PRODUCT_STAND_CODE },
  'builtin/progress-bar': { manifest: PROGRESS_BAR_MANIFEST, code: PROGRESS_BAR_CODE },
  'builtin/promo-badge': { manifest: PROMO_BADGE_MANIFEST, code: PROMO_BADGE_CODE },
  'builtin/quote-card': { manifest: QUOTE_CARD_MANIFEST, code: QUOTE_CARD_CODE },
  'builtin/ranking-list': { manifest: RANKING_LIST_MANIFEST, code: RANKING_LIST_CODE },
  'builtin/score-stars': { manifest: SCORE_STARS_MANIFEST, code: SCORE_STARS_CODE },
  'builtin/screen-mockup': { manifest: SCREEN_MOCKUP_MANIFEST, code: SCREEN_MOCKUP_CODE },
  'builtin/spec-table': { manifest: SPEC_TABLE_MANIFEST, code: SPEC_TABLE_CODE },
  'builtin/timeline-events': { manifest: TIMELINE_EVENTS_MANIFEST, code: TIMELINE_EVENTS_CODE },
  'builtin/title-rise': { manifest: TITLE_RISE_MANIFEST, code: TITLE_RISE_CODE },
  'builtin/vlog-stamp': { manifest: VLOG_STAMP_MANIFEST, code: VLOG_STAMP_CODE },
  'builtin/waveform-visualizer': { manifest: WAVEFORM_VISUALIZER_MANIFEST, code: WAVEFORM_VISUALIZER_CODE },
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
