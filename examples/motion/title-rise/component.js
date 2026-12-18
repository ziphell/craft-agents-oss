/* Canvas2D motion component example — deterministic title rise. */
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
    const { width, height, params } = this
    ctx.clearRect(0, 0, width, height)

    const duration = 4
    const enter = Math.min(1, Math.max(0, time / 0.8))
    const leave = Math.min(1, Math.max(0, (time - (duration - 0.6)) / 0.6))
    const progress = 1 - Math.pow(1 - enter, 3)
    const offset = (1 - progress) * (params.rise ?? 36)
    const alpha = progress * (1 - leave)

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.fillStyle = params.accent ?? '#3b82f6'
    ctx.fillRect(width * 0.08, height * 0.52 + offset, width * 0.12, 6)

    ctx.fillStyle = '#ffffff'
    ctx.textBaseline = 'alphabetic'
    ctx.font = `600 ${Math.round(height * 0.14)}px ${this.family}`
    ctx.fillText(String(params.headline ?? ''), width * 0.08, height * 0.46 + offset)

    ctx.globalAlpha = alpha * 0.72
    ctx.font = `${Math.round(height * 0.055)}px ${this.family}`
    ctx.fillText(String(params.subline ?? ''), width * 0.085, height * 0.62 + offset)
    ctx.restore()
  },
  dispose() {},
})
