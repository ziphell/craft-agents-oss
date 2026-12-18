/*
 * 蓝蝶 — 3D 玻璃面板（Three.js，OffscreenCanvas WebGL）。
 *
 * 2.4 秒的透明图层：一块带倒角的玻璃卡片从下方浮入，卡片上有产品名与一枚横向滑动的
 * 发光滑块，边缘光环与主光缓慢掠过，用来承载"滑动，就懂你的意图"这个卖点。
 *
 * 只依赖宿主注入的 `host.THREE`（共享 timeline-three.js，不重复打包 Three），画面只由
 * renderFrame(time)、params 与 seed 决定；所有几何体与纹理都在 mount 里一次建好。
 */
(function () {
  const TAU = Math.PI * 2
  let FONT = null
  // The sample overlay is cut to defaultDuration (2.4s); the exit animation matches that window.
  const DURATION = 2.4

  const clamp = (value, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, value))
  const smooth = (value) => {
    const x = clamp(value, 0, 1)
    return x * x * (3 - 2 * x)
  }
  const easeOutCubic = (value) => 1 - Math.pow(1 - clamp(value, 0, 1), 3)
  const easeInOutCubic = (value) => {
    const x = clamp(value, 0, 1)
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
  }

  function parseHex(value) {
    const text = String(value || '').trim()
    const short = /^#([0-9a-f]{3})$/i.exec(text)
    if (short) {
      const h = short[1]
      return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)]
    }
    const full = /^#([0-9a-f]{6})$/i.exec(text)
    if (full) {
      const h = full[1]
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
    }
    return [79, 140, 255]
  }

  function roundedRectShape(T, width, height, radius) {
    const shape = new T.Shape()
    const x = -width / 2
    const y = -height / 2
    const r = Math.min(radius, width / 2, height / 2)
    shape.moveTo(x + r, y)
    shape.lineTo(x + width - r, y)
    shape.quadraticCurveTo(x + width, y, x + width, y + r)
    shape.lineTo(x + width, y + height - r)
    shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height)
    shape.lineTo(x + r, y + height)
    shape.quadraticCurveTo(x, y + height, x, y + height - r)
    shape.lineTo(x, y + r)
    shape.quadraticCurveTo(x, y, x + r, y)
    shape.closePath()
    return shape
  }

  /** A crisp title plate drawn to an OffscreenCanvas and uploaded as a texture. */
  function titleTexture(T, productName, accentCss, accentRgb) {
    const canvas = new OffscreenCanvas(1024, 256)
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, 1024, 256)
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillStyle = accentCss
    ctx.font = `600 34px ${FONT}`
    ctx.fillText('FEATURE  /  01', 24, 58)
    ctx.fillStyle = 'rgba(234,244,255,0.96)'
    ctx.font = `700 104px ${FONT}`
    ctx.fillText(String(productName || ''), 20, 148)
    const rule = ctx.createLinearGradient(24, 0, 360, 0)
    rule.addColorStop(0, `rgba(${accentRgb[0]},${accentRgb[1]},${accentRgb[2]},1)`)
    rule.addColorStop(1, `rgba(${accentRgb[0]},${accentRgb[1]},${accentRgb[2]},0)`)
    ctx.fillStyle = rule
    ctx.fillRect(24, 212, 336, 5)
    const texture = new T.CanvasTexture(canvas)
    if ('SRGBColorSpace' in T) texture.colorSpace = T.SRGBColorSpace
    texture.needsUpdate = true
    return texture
  }

  window.CraftMotion.define({
    async mount(host, params) {
      const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
      if (!T) throw new Error('timeline-three.js is missing; run timeline_tool preview to copy it into the bundle')
      this.T = T
      this.width = host.width
      this.height = host.height
      this.params = params
      FONT = host.fontFamily
      if (!FONT) throw new Error('project font is not loaded for this motion component')
      const rgb = parseHex(params.accent)
      const accentCss = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`

      const renderer = new T.WebGLRenderer({
        canvas: host.canvas,
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
      })
      renderer.setPixelRatio(1)
      renderer.setSize(host.width, host.height, false)
      renderer.setClearColor(0x000000, 0)
      if ('outputColorSpace' in renderer && 'SRGBColorSpace' in T) renderer.outputColorSpace = T.SRGBColorSpace
      this.renderer = renderer

      const scene = new T.Scene()
      const camera = new T.PerspectiveCamera(32, host.width / host.height, 0.1, 100)
      camera.position.set(0, 0, 3.95)
      this.scene = scene
      this.camera = camera

      const group = new T.Group()
      scene.add(group)
      this.group = group
      this.disposables = []

      // Glass slab.
      const slabGeometry = new T.ExtrudeGeometry(roundedRectShape(T, 3.1, 1.82, 0.24), {
        depth: 0.12,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.055,
        bevelSegments: 4,
        curveSegments: 18,
        steps: 1,
      })
      slabGeometry.translate(0, 0, -0.06)
      const accentColor = new T.Color(accentCss)
      const slabMaterial = new T.MeshPhysicalMaterial({
        color: new T.Color('#17335f').lerp(accentColor, 0.22),
        metalness: 0.42,
        roughness: 0.16,
        clearcoat: 1,
        clearcoatRoughness: 0.1,
        emissive: accentColor.clone().multiplyScalar(0.24),
        emissiveIntensity: 0.7,
        transparent: true,
        opacity: 0.92,
      })
      const slab = new T.Mesh(slabGeometry, slabMaterial)
      group.add(slab)
      this.disposables.push(slabGeometry, slabMaterial)

      const edgeGeometry = new T.EdgesGeometry(slabGeometry, 38)
      const edgeMaterial = new T.LineBasicMaterial({
        color: new T.Color('#bfe0ff'),
        transparent: true,
        opacity: 0.42,
      })
      const edges = new T.LineSegments(edgeGeometry, edgeMaterial)
      edges.scale.setScalar(1.004)
      group.add(edges)
      this.disposables.push(edgeGeometry, edgeMaterial)
      this.edgeMaterial = edgeMaterial

      // Halo ring behind the card.
      const ringGeometry = new T.TorusGeometry(1.86, 0.012, 8, 128)
      const ringMaterial = new T.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.5,
      })
      const ring = new T.Mesh(ringGeometry, ringMaterial)
      ring.position.z = -0.32
      ring.rotation.x = 0.28
      group.add(ring)
      this.disposables.push(ringGeometry, ringMaterial)
      this.ring = ring
      this.ringMaterial = ringMaterial

      // Title plate.
      const texture = titleTexture(T, params.productName, accentCss, rgb)
      const titleGeometry = new T.PlaneGeometry(2.14, 0.535)
      const titleMaterial = new T.MeshBasicMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      })
      const title = new T.Mesh(titleGeometry, titleMaterial)
      title.position.set(-0.34, 0.3, 0.13)
      title.renderOrder = 2
      group.add(title)
      this.disposables.push(texture, titleGeometry, titleMaterial)

      // Slider track + knob (the visual for "slide and it understands").
      const trackGeometry = new T.PlaneGeometry(1.98, 0.032)
      const trackMaterial = new T.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
        toneMapped: false,
      })
      const track = new T.Mesh(trackGeometry, trackMaterial)
      track.position.set(0, -0.34, 0.13)
      track.renderOrder = 2
      group.add(track)
      this.disposables.push(trackGeometry, trackMaterial)

      const fillGeometry = new T.PlaneGeometry(1, 0.032)
      const fillMaterial = new T.MeshBasicMaterial({
        color: new T.Color(accentCss).lerp(new T.Color('#ffffff'), 0.35),
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        toneMapped: false,
      })
      const fill = new T.Mesh(fillGeometry, fillMaterial)
      fill.position.set(-0.99, -0.34, 0.135)
      fill.renderOrder = 3
      group.add(fill)
      this.disposables.push(fillGeometry, fillMaterial)
      this.fill = fill

      const knobGeometry = new T.CircleGeometry(0.085, 40)
      const knobMaterial = new T.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      })
      const knob = new T.Mesh(knobGeometry, knobMaterial)
      knob.position.set(-0.9, -0.34, 0.145)
      knob.renderOrder = 4
      group.add(knob)
      this.disposables.push(knobGeometry, knobMaterial)
      this.knob = knob

      const haloGeometry = new T.CircleGeometry(0.17, 40)
      const haloMaterial = new T.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
        toneMapped: false,
      })
      const halo = new T.Mesh(haloGeometry, haloMaterial)
      halo.position.set(-0.9, -0.34, 0.14)
      halo.renderOrder = 3
      group.add(halo)
      this.disposables.push(haloGeometry, haloMaterial)
      this.halo = halo
      this.knobMaterial = knobMaterial
      this.haloMaterial = haloMaterial

      // Lights.
      const ambient = new T.AmbientLight(0xffffff, 0.85)
      const key = new T.DirectionalLight(0xffffff, 2.6)
      key.position.set(3.2, 4.2, 5.2)
      const rim = new T.PointLight(new T.Color(accentCss), 26, 24, 2)
      rim.position.set(-3.2, 2.2, 3.4)
      const fillLight = new T.PointLight(0xffffff, 14, 20, 2)
      fillLight.position.set(3.4, -2.2, 3.2)
      scene.add(ambient, key, rim, fillLight)
      this.rim = rim
      this.key = key
    },

    renderFrame(time) {
      const T = this.T
      const t = Math.max(0, time)
      const params = this.params
      const tilt = clamp(Number(params.tilt ?? 0.55), 0, 1)
      const glow = clamp(Number(params.glow ?? 1), 0, 2)

      const inP = easeOutCubic(clamp(t / 0.55))
      const outP = easeInOutCubic(clamp((t - (DURATION - 0.42)) / 0.42))
      const floatY = Math.sin(t * 1.15) * 0.09 * tilt
      const group = this.group
      group.position.y = (1 - inP) * -0.5 + outP * 0.42 + floatY
      group.rotation.y = (1 - inP) * -0.95 + outP * 0.7 + Math.sin(t * 0.92) * 0.24 * tilt
      group.rotation.x = Math.cos(t * 0.72) * 0.1 * tilt - 0.04
      group.scale.setScalar(0.58 + 0.42 * inP - 0.26 * outP)

      // Slider moves across during the middle of the shot, with a slight settle at the end.
      const slide = easeInOutCubic(clamp((t - 0.3) / 1.45))
      const knobX = -0.9 + slide * 1.8
      this.knob.position.x = knobX
      this.halo.position.x = knobX
      const pulse = 0.72 + 0.28 * Math.sin(t * 4.2)
      this.knobMaterial.opacity = 0.92 * pulse
      this.haloMaterial.opacity = 0.3 + 0.2 * pulse
      const fillWidth = Math.max(0.001, sliderWidth(knobX))
      this.fill.scale.x = fillWidth
      this.fill.position.x = -0.99 + fillWidth / 2

      this.ring.rotation.z = t * 0.35
      this.ringMaterial.opacity = (0.38 + 0.16 * Math.sin(t * 2.1)) * clamp(glow, 0, 1.5)
      this.edgeMaterial.opacity = 0.34 + 0.16 * glow

      // Sweeping key light gives the glass its moving highlight.
      this.key.position.x = 3.2 + Math.sin(t * 1.4) * 1.3
      this.key.position.y = 4.2 + Math.cos(t * 1.1) * 0.5
      this.rim.intensity = 20 + 8 * glow

      this.renderer.render(this.scene, this.camera)
    },

    dispose() {
      for (const item of this.disposables ?? []) {
        if (item && typeof item.dispose === 'function') item.dispose()
      }
      this.disposables = []
      this.renderer?.dispose?.()
      this.renderer = null
      this.T = null
    },
  })

  /** Width of the filled part of the 1.98-unit track for a knob at `knobX`. */
  function sliderWidth(knobX) {
    const left = -0.99
    return Math.max(0.001, knobX - left + 0.085)
  }
})()
