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

const BUILTIN_SOURCES: Record<string, MotionComponentSource> = {
  'builtin/confetti-burst': { manifest: CONFETTI_BURST_MANIFEST, code: CONFETTI_BURST_CODE },
  'builtin/count-up': { manifest: COUNT_UP_MANIFEST, code: COUNT_UP_CODE },
  'builtin/countdown-ring': { manifest: COUNTDOWN_RING_MANIFEST, code: COUNTDOWN_RING_CODE },
  'builtin/glass-card-three': { manifest: GLASS_CARD_MANIFEST, code: GLASS_CARD_CODE },
  'builtin/lower-third': { manifest: LOWER_THIRD_MANIFEST, code: LOWER_THIRD_CODE },
  'builtin/promo-badge': { manifest: PROMO_BADGE_MANIFEST, code: PROMO_BADGE_CODE },
  'builtin/progress-bar': { manifest: PROGRESS_BAR_MANIFEST, code: PROGRESS_BAR_CODE },
  'builtin/title-rise': { manifest: TITLE_RISE_MANIFEST, code: TITLE_RISE_CODE },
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
