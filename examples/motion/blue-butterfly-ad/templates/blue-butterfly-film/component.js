/*
 * 蓝蝶 — 12 秒功能特写整片组件（Canvas2D）。
 *
 * 一条贯穿全片的蓝色光带 + 一只从光点汇聚而成的蝴蝶标识，把四个镜头连成一次连续变形：
 *   0.0–2.4s  开场：粒子汇聚成蝴蝶标识与品牌名
 *   2.4–5.4s  卖点 01：文案 + 右侧留白给 Three.js 玻璃卡片（blue-butterfly-glass）
 *   5.4–8.4s  卖点 02：实时反馈波形柱 + 居中卖点
 *   8.4–12s   收尾：蝴蝶标识回归、品牌口号与行动号召
 *
 * 画面只由 renderFrame(time)、params 与 seed 决定；随机粒子在 mount 里由 seed 预生成。
 * 所有卖点/文案/主色/光晕素材都来自 component.json 的 contentParams，可在检查器里修改。
 */
(function () {
  const TAU = Math.PI * 2
  let FONT = null

  const clamp = (value, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, value))
  const mix = (a, b, amount) => a + (b - a) * amount
  const smooth = (value) => {
    const x = clamp(value, 0, 1)
    return x * x * (3 - 2 * x)
  }
  const easeOutCubic = (value) => 1 - Math.pow(1 - clamp(value, 0, 1), 3)
  const easeInOutCubic = (value) => {
    const x = clamp(value, 0, 1)
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
  }

  function mulberry32(seed) {
    let a = seed >>> 0
    return function () {
      a |= 0
      a = (a + 0x6d2b79f5) | 0
      let t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }

  function parseHex(value) {
    const text = String(value || '').trim()
    const short = /^#([0-9a-f]{3})$/i.exec(text)
    if (short) {
      const h = short[1]
      return { r: parseInt(h[0] + h[0], 16), g: parseInt(h[1] + h[1], 16), b: parseInt(h[2] + h[2], 16) }
    }
    const full = /^#([0-9a-f]{6})$/i.exec(text)
    if (full) {
      const h = full[1]
      return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) }
    }
    const rgb = /^rgba?\(\s*(\d+)\s*[,\s]\s*(\d+)\s*[,\s]\s*(\d+)/i.exec(text)
    if (rgb) return { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]) }
    return { r: 79, g: 140, b: 255 }
  }

  const rgba = (c, alpha) => `rgba(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)},${clamp(alpha, 0, 1)})`
  const lighten = (c, amount) => ({
    r: clamp(Math.round(c.r + (255 - c.r) * amount), 0, 255),
    g: clamp(Math.round(c.g + (255 - c.g) * amount), 0, 255),
    b: clamp(Math.round(c.b + (255 - c.b) * amount), 0, 255),
  })
  const darken = (c, amount) => ({
    r: Math.round(c.r * (1 - amount)),
    g: Math.round(c.g * (1 - amount)),
    b: Math.round(c.b * (1 - amount)),
  })

  /** Piecewise interpolation over `[time, value]` stops with eased segments. */
  function track(time, stops) {
    if (time <= stops[0][0]) return stops[0][1]
    for (let i = 1; i < stops.length; i += 1) {
      if (time <= stops[i][0]) {
        const [t0, v0] = stops[i - 1]
        const [t1, v1] = stops[i]
        const p = t1 === t0 ? 1 : smooth((time - t0) / (t1 - t0))
        return mix(v0, v1, p)
      }
    }
    return stops[stops.length - 1][1]
  }

  function roundRect(ctx, x, y, width, height, radius) {
    const r = Math.max(0, Math.min(radius, width / 2, height / 2))
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.lineTo(x + width - r, y)
    ctx.quadraticCurveTo(x + width, y, x + width, y + r)
    ctx.lineTo(x + width, y + height - r)
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height)
    ctx.lineTo(x + r, y + height)
    ctx.quadraticCurveTo(x, y + height, x, y + height - r)
    ctx.lineTo(x, y + r)
    ctx.quadraticCurveTo(x, y, x + r, y)
    ctx.closePath()
  }

  function drawSpacedText(ctx, text, centerX, baselineY, spacing) {
    const chars = Array.from(String(text ?? ''))
    if (chars.length === 0) return
    const widths = chars.map((char) => ctx.measureText(char).width)
    const total = widths.reduce((sum, width) => sum + width, 0) + spacing * (chars.length - 1)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    let x = centerX - total / 2
    for (let i = 0; i < chars.length; i += 1) {
      ctx.fillText(chars[i], x, baselineY)
      x += widths[i] + spacing
    }
  }

  function drawButterfly(ctx, cx, cy, size, alpha, spread, stretchX, accent, glow) {
    if (alpha <= 0.002 || size <= 1) return
    const core = lighten(accent, 0.55)
    const deep = darken(accent, 0.35)
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(stretchX, 1)
    ctx.globalAlpha *= alpha

    if (glow) {
      ctx.save()
      ctx.globalCompositeOperation = 'screen'
      ctx.globalAlpha *= 0.55
      const glowSize = size * 4.4
      ctx.drawImage(glow, -glowSize / 2, -glowSize / 2, glowSize, glowSize)
      ctx.restore()
    }

    const wing = (sign) => {
      ctx.save()
      ctx.shadowColor = rgba(accent, 0.85)
      ctx.shadowBlur = size * 0.32
      // Upper wing.
      ctx.beginPath()
      ctx.moveTo(0, -size * 0.1)
      ctx.bezierCurveTo(
        sign * size * 0.34 * spread,
        -size * 1.04 * spread,
        sign * size * 1.04 * spread,
        -size * 0.98 * spread,
        sign * size * 0.96 * spread,
        -size * 0.22 * spread,
      )
      ctx.bezierCurveTo(
        sign * size * 0.92 * spread,
        size * 0.05 * spread,
        sign * size * 0.42 * spread,
        size * 0.12 * spread,
        0,
        size * 0.05,
      )
      ctx.closePath()
      const upper = ctx.createLinearGradient(0, -size * 0.9, sign * size * 0.9, size * 0.5)
      upper.addColorStop(0, rgba(lighten(accent, 0.35), 0.96))
      upper.addColorStop(0.5, rgba(lighten(accent, 0.68), 0.94))
      upper.addColorStop(1, rgba(deep, 0.82))
      ctx.fillStyle = upper
      ctx.fill()

      // Lower wing.
      ctx.beginPath()
      ctx.moveTo(0, size * 0.05)
      ctx.bezierCurveTo(
        sign * size * 0.36 * spread,
        size * 0.1 * spread,
        sign * size * 0.78 * spread,
        size * 0.34 * spread,
        sign * size * 0.64 * spread,
        size * 0.8 * spread,
      )
      ctx.bezierCurveTo(
        sign * size * 0.5 * spread,
        size * 1.04 * spread,
        sign * size * 0.12 * spread,
        size * 0.74 * spread,
        0,
        size * 0.24,
      )
      ctx.closePath()
      const lower = ctx.createLinearGradient(0, size * 0.1, sign * size * 0.7, size * 0.9)
      lower.addColorStop(0, rgba(lighten(accent, 0.5), 0.92))
      lower.addColorStop(1, rgba(deep, 0.78))
      ctx.fillStyle = lower
      ctx.shadowBlur = size * 0.18
      ctx.fill()

      // Wing vein highlight.
      ctx.shadowBlur = 0
      ctx.strokeStyle = 'rgba(255,255,255,0.42)'
      ctx.lineWidth = Math.max(1, size * 0.012)
      ctx.beginPath()
      ctx.moveTo(sign * size * 0.08, -size * 0.02)
      ctx.quadraticCurveTo(
        sign * size * 0.48 * spread,
        -size * 0.56 * spread,
        sign * size * 0.8 * spread,
        -size * 0.44 * spread,
      )
      ctx.stroke()
      ctx.restore()
    }
    wing(-1)
    wing(1)

    // Body.
    ctx.save()
    ctx.shadowColor = rgba(core, 0.9)
    ctx.shadowBlur = size * 0.22
    ctx.beginPath()
    ctx.ellipse(0, size * 0.03, size * 0.07, size * 0.42, 0, 0, TAU)
    const body = ctx.createLinearGradient(0, -size * 0.4, 0, size * 0.5)
    body.addColorStop(0, '#ffffff')
    body.addColorStop(1, 'rgba(186,224,255,0.9)')
    ctx.fillStyle = body
    ctx.fill()
    // Antennae.
    ctx.strokeStyle = 'rgba(222,242,255,0.86)'
    ctx.lineWidth = Math.max(1, size * 0.018)
    ctx.shadowBlur = size * 0.12
    for (const sign of [-1, 1]) {
      ctx.beginPath()
      ctx.moveTo(sign * size * 0.04, -size * 0.3)
      ctx.quadraticCurveTo(sign * size * 0.22, -size * 0.62, sign * size * 0.34, -size * 0.78)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(sign * size * 0.34, -size * 0.78, size * 0.03, 0, TAU)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
    }
    ctx.restore()
    ctx.restore()
  }

  window.CraftMotion.define({
    async mount(host, params) {
      this.ctx = host.canvas.getContext('2d')
      this.width = host.width
      this.height = host.height
      this.params = params
      FONT = host.fontFamily
      if (!FONT) throw new Error('project font is not loaded for this motion component')
      this.accent = parseHex(params.accent)
      this.glow = null

      const rand = mulberry32(((host.seed ?? 0) * 2654435761 + 0x9e3779b9) >>> 0)
      this.sparks = []
      for (let i = 0; i < 56; i += 1) {
        this.sparks.push({
          angle: rand() * TAU,
          radius: 0.2 + rand() * 0.44,
          delay: rand() * 0.75,
          size: 0.0022 + rand() * 0.0044,
          spin: (rand() * 2 - 1) * 1.8,
          tint: rand(),
        })
      }
      this.dust = []
      for (let i = 0; i < 90; i += 1) {
        this.dust.push({
          x: rand(),
          y: rand(),
          size: 0.0012 + rand() * 0.0026,
          phase: rand() * TAU,
          speed: 0.25 + rand() * 0.75,
          drift: 0.01 + rand() * 0.025,
        })
      }

      const asset = String(params.glowAsset ?? '').trim()
      const url = asset ? host.resolveAsset(asset) : null
      if (url) {
        try {
          const response = await fetch(url)
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          const blob = await response.blob()
          this.glow = await createImageBitmap(blob)
        } catch (error) {
          console.warn('[blue-butterfly-film] glow asset unavailable:', error && error.message ? error.message : error)
          this.glow = null
        }
      }
    },

    renderFrame(time) {
      const ctx = this.ctx
      if (!ctx) return
      const W = this.width
      const H = this.height
      const S = H / 1080
      const t = Math.max(0, time)
      const params = this.params
      const accent = this.accent
      const accentCss = rgba(accent, 1)
      const core = lighten(accent, 0.55)
      const tempo = clamp(Number(params.tempo) || 1, 0.6, 1.4)
      const brand = String(params.brand ?? '')
      const tagline = String(params.tagline ?? '')
      const cta = String(params.cta ?? '')
      const points = Array.isArray(params.points) ? params.points.map((entry) => String(entry ?? '')) : []
      const point1 = points[0] || '滑动，就懂你的意图'
      const point2 = points[1] || '实时反馈，灵感不断线'

      ctx.clearRect(0, 0, W, H)
      ctx.save()
      ctx.globalAlpha = 1
      ctx.filter = 'none'
      ctx.shadowBlur = 0

      /* ---------------------------------------------------------- background */
      const bg = ctx.createLinearGradient(0, 0, W * 0.28, H)
      bg.addColorStop(0, '#04070f')
      bg.addColorStop(0.48, '#08152c')
      bg.addColorStop(1, '#050a17')
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, W, H)

      // Scene weights, shared by the background bloom, ribbon and transitions.
      const wScene1 = smooth((t - 2.15) / 0.5) * (1 - smooth((t - 5.15) / 0.5))
      const wScene2 = smooth((t - 5.15) / 0.5) * (1 - smooth((t - 8.15) / 0.5))
      const wEnd = smooth((t - 8.15) / 0.5)
      const wOpen = clamp(1 - wScene1 - wScene2 - wEnd, 0, 1)

      const bloomX = W * (0.5 * wOpen + 0.7 * wScene1 + 0.5 * wScene2 + 0.5 * wEnd)
      const bloomY = H * (0.4 * wOpen + 0.46 * wScene1 + 0.5 * wScene2 + 0.32 * wEnd + Math.sin(t * 0.5) * 0.008)
      const bloomR = H * (0.46 * wOpen + 0.52 * wScene1 + 0.56 * wScene2 + 0.44 * wEnd)
      const bloomAlpha = 0.26 * wOpen + 0.24 * wScene1 + 0.2 * wScene2 + 0.26 * wEnd

      const bloom = ctx.createRadialGradient(bloomX, bloomY, 0, bloomX, bloomY, bloomR)
      bloom.addColorStop(0, rgba(lighten(accent, 0.1), bloomAlpha))
      bloom.addColorStop(0.42, rgba(accent, bloomAlpha * 0.38))
      bloom.addColorStop(1, rgba(accent, 0))
      ctx.fillStyle = bloom
      ctx.fillRect(0, 0, W, H)

      if (this.glow) {
        const glowSize = H * (1.02 * wOpen + 0.98 * wScene1 + 1.05 * wScene2 + 0.9 * wEnd)
        ctx.save()
        ctx.globalCompositeOperation = 'screen'
        ctx.globalAlpha = 0.32 * wOpen + 0.26 * wScene1 + 0.18 * wScene2 + 0.34 * wEnd
        ctx.drawImage(this.glow, bloomX - glowSize / 2, bloomY - glowSize / 2, glowSize, glowSize)
        ctx.restore()
      }

      // Ambient dust.
      for (const particle of this.dust) {
        const px = ((particle.x + t * particle.drift * tempo) % 1) * W
        const py = ((particle.y + Math.sin(t * 0.3 * tempo + particle.phase) * 0.012) % 1) * H
        const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * particle.speed * tempo + particle.phase))
        ctx.globalAlpha = twinkle * 0.34
        ctx.fillStyle = 'rgba(190,220,255,1)'
        ctx.beginPath()
        ctx.arc(px, py, Math.max(0.6, particle.size * H), 0, TAU)
        ctx.fill()
      }
      ctx.globalAlpha = 1

      /* -------------------------------------------------------------- ribbon */
      const ribbonY = H * (0.82 * wOpen + 0.745 * wScene1 + 0.7 * wScene2 + 0.835 * wEnd)
      const ribbonAmp = H * (0.012 * wOpen + 0.032 * wScene1 + 0.085 * wScene2 + 0.018 * wEnd)
      const ribbonAlpha = 0.16 * wOpen + 0.6 * wScene1 + 0.72 * wScene2 + 0.42 * wEnd
      if (ribbonAlpha > 0.01) {
        const drawRibbon = (phase, alphaScale, widthScale) => {
          ctx.beginPath()
          const samples = 84
          for (let i = 0; i <= samples; i += 1) {
            const u = i / samples
            const envelope = Math.pow(Math.sin(Math.PI * u), 0.55)
            const wave =
              Math.sin(u * 9.2 + t * 1.5 * tempo + phase) * 0.62 +
              Math.sin(u * 4.1 - t * 1.05 * tempo + 1.7 + phase) * 0.38
            const x = W * (0.025 + u * 0.95)
            const y = ribbonY + ribbonAmp * wave * envelope
            if (i === 0) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
          }
          ctx.save()
          ctx.lineCap = 'round'
          ctx.lineJoin = 'round'
          ctx.strokeStyle = rgba(accent, ribbonAlpha * alphaScale)
          ctx.shadowColor = rgba(accent, 0.85)
          ctx.shadowBlur = 26 * S
          ctx.lineWidth = 16 * S * widthScale
          ctx.globalAlpha = 0.22
          ctx.stroke()
          const grad = ctx.createLinearGradient(0, 0, W, 0)
          grad.addColorStop(0, rgba(accent, 0))
          grad.addColorStop(0.18, rgba(lighten(accent, 0.35), 0.9))
          grad.addColorStop(0.5, 'rgba(255,255,255,0.95)')
          grad.addColorStop(0.82, rgba(lighten(accent, 0.35), 0.9))
          grad.addColorStop(1, rgba(accent, 0))
          ctx.globalAlpha = ribbonAlpha * alphaScale
          ctx.strokeStyle = grad
          ctx.shadowBlur = 14 * S
          ctx.lineWidth = 3.2 * S * widthScale
          ctx.stroke()
          ctx.restore()
        }
        drawRibbon(0, 1, 1)
        drawRibbon(1.9, 0.45, 0.65)

        // Light pulses riding the ribbon.
        for (let k = 0; k < 3; k += 1) {
          const u = ((t * (0.16 + 0.04 * k) * tempo + k * 0.31) % 1 + 1) % 1
          const envelope = Math.pow(Math.sin(Math.PI * u), 0.55)
          const wave =
            Math.sin(u * 9.2 + t * 1.5 * tempo) * 0.62 + Math.sin(u * 4.1 - t * 1.05 * tempo + 1.7) * 0.38
          const x = W * (0.025 + u * 0.95)
          const y = ribbonY + ribbonAmp * wave * envelope
          const fade = Math.sin(Math.PI * u)
          ctx.save()
          ctx.globalAlpha = fade * ribbonAlpha * 0.95
          ctx.shadowColor = accentCss
          ctx.shadowBlur = 22 * S
          ctx.fillStyle = '#ffffff'
          ctx.beginPath()
          ctx.arc(x, y, (3.2 + k * 0.6) * S, 0, TAU)
          ctx.fill()
          ctx.restore()
        }
      }

      /* ------------------------------------------------- opening: logo form */
      const openFade = 1 - smooth((t - 2.0) / 0.45)
      if (openFade > 0.002) {
        const cx = W * 0.5
        const cy = H * 0.4
        const form = easeOutCubic(clamp(t / 1.55))
        for (const spark of this.sparks) {
          const p = clamp((t - spark.delay) / 1.25, 0, 1)
          if (p <= 0 || p >= 1) continue
          const radius = spark.radius * H * (1 - easeOutCubic(p))
          const angle = spark.angle + p * spark.spin * 2.1
          const sx = cx + Math.cos(angle) * radius
          const sy = cy + Math.sin(angle) * radius * 0.72
          const alpha = smooth(p * 9) * (1 - smooth((p - 0.72) / 0.28)) * openFade
          ctx.save()
          ctx.globalAlpha = alpha * 0.9
          ctx.fillStyle = rgba(lighten(accent, 0.35 + spark.tint * 0.3), 0.95)
          ctx.shadowColor = accentCss
          ctx.shadowBlur = 14 * S
          ctx.beginPath()
          ctx.arc(sx, sy, Math.max(0.8, spark.size * H), 0, TAU)
          ctx.fill()
          ctx.restore()
        }

        const stretch = 1 + smooth((t - 2.0) / 0.45) * 2.4
        drawButterfly(
          ctx,
          cx,
          cy,
          H * 0.1 * (0.68 + 0.32 * form),
          openFade * smooth((t - 0.15) / 0.55),
          clamp(form * 1.04, 0, 1),
          stretch,
          accent,
          this.glow,
        )

        const brandAlpha = smooth((t - 0.75) / 0.65) * openFade
        if (brandAlpha > 0.002) {
          const rise = (1 - smooth((t - 0.75) / 0.8)) * 26 * S
          ctx.save()
          ctx.globalAlpha = brandAlpha
          ctx.fillStyle = '#ffffff'
          ctx.shadowColor = rgba(accent, 0.7)
          ctx.shadowBlur = 26 * S
          ctx.font = `700 ${Math.round(104 * S)}px ${FONT}`
          drawSpacedText(ctx, brand, W * 0.5, H * 0.615 + rise, 16 * S)
          ctx.restore()
        }
        const tagAlpha = smooth((t - 1.15) / 0.65) * openFade
        if (tagAlpha > 0.002) {
          const rise = (1 - smooth((t - 1.15) / 0.8)) * 18 * S
          ctx.save()
          ctx.globalAlpha = tagAlpha * 0.78
          ctx.fillStyle = '#dbe9ff'
          ctx.font = `400 ${Math.round(35 * S)}px ${FONT}`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(tagline, W * 0.5, H * 0.705 + rise)
          ctx.restore()
        }
      }

      /* ------------------------------------------- persistent corner brand */
      const lockAlpha = smooth((t - 2.35) / 0.5) * (1 - smooth((t - 8.25) / 0.4))
      if (lockAlpha > 0.002) {
        ctx.save()
        ctx.globalAlpha = lockAlpha * 0.85
        drawButterfly(ctx, W * 0.095, H * 0.105, H * 0.017, 1, 0.72, 1, accent, null)
        ctx.fillStyle = 'rgba(232,242,255,0.92)'
        ctx.font = `600 ${Math.round(28 * S)}px ${FONT}`
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(brand, W * 0.115, H * 0.108)
        ctx.restore()
      }

      /* ---------------------------------------------- scene 1: selling 01 */
      const s1In = smooth((t - 2.35) / 0.55)
      const s1Out = smooth((t - 5.25) / 0.4)
      const s1Alpha = s1In * (1 - s1Out)
      if (s1Alpha > 0.002) {
        const slideIn = (1 - easeOutCubic(clamp((t - 2.35) / 0.7))) * 46 * S
        const slideOut = easeInOutCubic(clamp((t - 5.25) / 0.4)) * -30 * S
        const x = W * 0.085
        const y = H * 0.42 + slideIn + slideOut

        ctx.save()
        ctx.globalAlpha = s1Alpha * 0.9
        ctx.fillStyle = accentCss
        ctx.font = `600 ${Math.round(30 * S)}px ${FONT}`
        ctx.textAlign = 'left'
        ctx.textBaseline = 'alphabetic'
        ctx.fillText('01', x, y - 82 * S)
        ctx.globalAlpha = s1Alpha * 0.5
        ctx.fillStyle = 'rgba(200,224,255,0.9)'
        ctx.font = `400 ${Math.round(26 * S)}px ${FONT}`
        ctx.fillText('/  SEARCH', x + 52 * S, y - 83 * S)
        ctx.restore()

        ctx.save()
        ctx.globalAlpha = s1Alpha
        ctx.fillStyle = '#ffffff'
        ctx.shadowColor = rgba(accent, 0.42)
        ctx.shadowBlur = 22 * S
        ctx.font = `700 ${Math.round(70 * S)}px ${FONT}`
        ctx.textAlign = 'left'
        ctx.textBaseline = 'alphabetic'
        // Keep the headline on one line when it fits; wrap if the copy got much longer.
        const maxWidth = W * 0.5
        let line = ''
        const lines = []
        for (const char of Array.from(point1)) {
          if (line && ctx.measureText(line + char).width > maxWidth) {
            lines.push(line)
            line = char
          } else {
            line += char
          }
        }
        if (line) lines.push(line)
        lines.slice(0, 2).forEach((entry, index) => {
          ctx.fillText(entry, x, y + index * 86 * S)
        })
        ctx.restore()

        // Accent rule growing under the headline.
        const ruleWidth = easeOutCubic(clamp((t - 2.65) / 0.9)) * 240 * S
        if (ruleWidth > 1) {
          ctx.save()
          ctx.globalAlpha = s1Alpha * 0.95
          ctx.shadowColor = accentCss
          ctx.shadowBlur = 18 * S
          const rule = ctx.createLinearGradient(x, 0, x + ruleWidth, 0)
          rule.addColorStop(0, rgba(accent, 1))
          rule.addColorStop(1, rgba(core, 0.15))
          ctx.fillStyle = rule
          roundRect(ctx, x, y + 38 * S, ruleWidth, 6 * S, 3 * S)
          ctx.fill()
          ctx.restore()
        }

        // Soft pedestal glow under the 3D glass card area on the right.
        const rightCx = W * 0.72
        const pedestal = ctx.createRadialGradient(rightCx, H * 0.79, 0, rightCx, H * 0.79, W * 0.2)
        pedestal.addColorStop(0, rgba(accent, 0.32 * s1Alpha))
        pedestal.addColorStop(1, rgba(accent, 0))
        ctx.save()
        ctx.translate(rightCx, H * 0.79)
        ctx.scale(1, 0.14)
        ctx.translate(-rightCx, -H * 0.79)
        ctx.fillStyle = pedestal
        ctx.beginPath()
        ctx.arc(rightCx, H * 0.79, W * 0.2, 0, TAU)
        ctx.fill()
        ctx.restore()
      }

      /* ---------------------------------------------- scene 2: selling 02 */
      const s2In = smooth((t - 5.35) / 0.55)
      const s2Out = smooth((t - 8.25) / 0.45)
      const s2Alpha = s2In * (1 - s2Out)
      if (s2Alpha > 0.002) {
        const slide = (1 - easeOutCubic(clamp((t - 5.35) / 0.75))) * 40 * S
        ctx.save()
        ctx.globalAlpha = s2Alpha * 0.92
        ctx.fillStyle = accentCss
        ctx.font = `600 ${Math.round(30 * S)}px ${FONT}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'alphabetic'
        ctx.fillText('02', W * 0.5, H * 0.245 - slide)
        ctx.restore()

        ctx.save()
        ctx.globalAlpha = s2Alpha
        ctx.fillStyle = '#ffffff'
        ctx.shadowColor = rgba(accent, 0.48)
        ctx.shadowBlur = 24 * S
        ctx.font = `700 ${Math.round(72 * S)}px ${FONT}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'alphabetic'
        ctx.fillText(point2, W * 0.5, H * 0.345 - slide)
        ctx.restore()

        // Real-time feedback bars.
        const bars = 7
        const barGap = 54 * S
        const baseY = H * 0.66
        const startX = W * 0.5 - ((bars - 1) * barGap) / 2
        for (let i = 0; i < bars; i += 1) {
          const phase = i * 0.72
          const wobble =
            0.5 +
            0.32 * Math.sin(t * 3.4 * tempo + phase) +
            0.18 * Math.sin(t * 5.1 * tempo + phase * 1.9 + 0.6)
          const growth = easeOutCubic(clamp((t - 5.5 - i * 0.05) / 0.8))
          const height = (28 + 148 * wobble) * S * growth
          const bx = startX + i * barGap
          const alpha = s2Alpha * (0.42 + 0.45 * wobble)
          const barGrad = ctx.createLinearGradient(0, baseY - height, 0, baseY)
          barGrad.addColorStop(0, rgba(lighten(accent, 0.45), alpha))
          barGrad.addColorStop(1, rgba(accent, alpha * 0.2))
          ctx.save()
          ctx.shadowColor = rgba(accent, 0.55 * s2Alpha)
          ctx.shadowBlur = 16 * S
          ctx.fillStyle = barGrad
          roundRect(ctx, bx - 9 * S, baseY - height, 18 * S, height, 9 * S)
          ctx.fill()
          ctx.restore()
        }
        // Baseline under the bars.
        ctx.save()
        ctx.globalAlpha = s2Alpha * 0.35
        ctx.fillStyle = rgba(lighten(accent, 0.3), 0.8)
        ctx.fillRect(W * 0.34, baseY + 12 * S, W * 0.32, 2 * S)
        ctx.restore()
      }

      /* ------------------------------------------------ scene 3: end card */
      const endIn = smooth((t - 8.3) / 0.55)
      if (endIn > 0.002) {
        const markForm = easeOutCubic(clamp((t - 8.3) / 0.8))
        drawButterfly(
          ctx,
          W * 0.5,
          H * 0.27,
          H * 0.088 * (0.72 + 0.28 * markForm),
          endIn,
          clamp(markForm * 1.03, 0, 1),
          1,
          accent,
          this.glow,
        )

        const rise = (1 - smooth((t - 8.55) / 0.75)) * 28 * S
        ctx.save()
        ctx.globalAlpha = endIn
        ctx.fillStyle = '#ffffff'
        ctx.shadowColor = rgba(accent, 0.65)
        ctx.shadowBlur = 26 * S
        ctx.font = `700 ${Math.round(92 * S)}px ${FONT}`
        drawSpacedText(ctx, brand, W * 0.5, H * 0.48 + rise, 14 * S)
        ctx.restore()

        const tagAlpha = endIn * smooth((t - 8.75) / 0.65)
        if (tagAlpha > 0.002) {
          ctx.save()
          ctx.globalAlpha = tagAlpha * 0.8
          ctx.fillStyle = '#dbe9ff'
          ctx.font = `400 ${Math.round(36 * S)}px ${FONT}`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(tagline, W * 0.5, H * 0.555)
          ctx.restore()
        }

        const ctaAlpha = endIn * smooth((t - 9.0) / 0.6)
        if (ctaAlpha > 0.002) {
          ctx.save()
          ctx.globalAlpha = ctaAlpha
          ctx.font = `600 ${Math.round(31 * S)}px ${FONT}`
          const textWidth = ctx.measureText(cta).width
          const pillWidth = textWidth + 92 * S
          const pillHeight = 76 * S
          const pillX = W * 0.5 - pillWidth / 2
          const pillY = H * 0.635
          const pulse = 0.5 + 0.5 * Math.sin((t - 9) * 2.6 * tempo)
          ctx.shadowColor = rgba(accent, 0.55 + 0.25 * pulse)
          ctx.shadowBlur = (22 + 12 * pulse) * S
          const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillWidth, pillY + pillHeight)
          pillGrad.addColorStop(0, rgba(lighten(accent, 0.12), 0.98))
          pillGrad.addColorStop(1, rgba(accent, 0.9))
          ctx.fillStyle = pillGrad
          roundRect(ctx, pillX, pillY, pillWidth, pillHeight, pillHeight / 2)
          ctx.fill()
          ctx.shadowBlur = 0
          ctx.fillStyle = '#ffffff'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(cta, W * 0.5, pillY + pillHeight / 2 + 1 * S)
          ctx.restore()
        }
      }

      /* --------------------------------------------- exclusive transitions */
      const cuts = [2.4, 5.4, 8.4]
      for (const cut of cuts) {
        const p = (t - (cut - 0.34)) / 0.68
        if (p <= 0 || p >= 1) continue
        const sweep = easeInOutCubic(p)
        const strength = Math.sin(Math.PI * p)
        ctx.save()
        ctx.globalCompositeOperation = 'screen'
        const bandX = W * (-0.25 + sweep * 1.5)
        const band = ctx.createLinearGradient(bandX - W * 0.22, 0, bandX + W * 0.22, H * 0.35)
        band.addColorStop(0, rgba(accent, 0))
        band.addColorStop(0.45, rgba(lighten(accent, 0.55), 0.26 * strength))
        band.addColorStop(0.5, `rgba(255,255,255,${0.34 * strength})`)
        band.addColorStop(0.55, rgba(lighten(accent, 0.55), 0.26 * strength))
        band.addColorStop(1, rgba(accent, 0))
        ctx.fillStyle = band
        ctx.transform(1, 0.18, 0, 1, 0, -H * 0.09 * sweep)
        ctx.fillRect(0, 0, W, H)
        ctx.restore()
      }

      /* ------------------------------------------------- vignette and fade */
      const vignette = ctx.createRadialGradient(W * 0.5, H * 0.48, H * 0.28, W * 0.5, H * 0.5, H * 0.86)
      vignette.addColorStop(0, 'rgba(0,0,0,0)')
      vignette.addColorStop(1, 'rgba(0,0,0,0.46)')
      ctx.fillStyle = vignette
      ctx.fillRect(0, 0, W, H)

      const endFade = smooth((t - 11.45) / 0.55) * 0.9
      if (endFade > 0.002) {
        ctx.globalAlpha = endFade
        ctx.fillStyle = '#03060d'
        ctx.fillRect(0, 0, W, H)
      }
      ctx.restore()
    },

    dispose() {
      if (this.glow && typeof this.glow.close === 'function') this.glow.close()
      this.glow = null
      this.ctx = null
    },
  })
})()
