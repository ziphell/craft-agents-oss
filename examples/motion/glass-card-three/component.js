/* Three.js motion component example — deterministic floating glass card. */
window.CraftMotion.define({
  async mount(host, params) {
    const T = host.THREE ?? (typeof THREE !== 'undefined' ? THREE : null)
    if (!T) throw new Error('timeline-three.js is missing; preview the timeline to copy it')
    this.T = T
    this.width = host.width
    this.height = host.height
    this.params = params

    this.renderer = new T.WebGLRenderer({
      canvas: host.canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    })
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(host.width, host.height, false)
    this.renderer.setClearColor(0x000000, 0)

    this.scene = new T.Scene()
    this.camera = new T.PerspectiveCamera(38, host.width / host.height, 0.1, 100)
    this.camera.position.z = 5

    const geometry = new T.BoxGeometry(2.2, 1.35, 0.18)
    const material = new T.MeshStandardMaterial({
      color: new T.Color(params.accent ?? '#38bdf8'),
      roughness: 0.22,
      metalness: 0.35,
      transparent: true,
      opacity: 0.86,
    })
    this.mesh = new T.Mesh(geometry, material)
    this.scene.add(this.mesh)

    const light = new T.DirectionalLight(0xffffff, 2.4)
    light.position.set(3, 4, 5)
    this.scene.add(light)
    this.scene.add(new T.AmbientLight(0xffffff, 0.55))
  },
  renderFrame(time) {
    const T = this.T
    const enter = Math.min(1, Math.max(0, time / 1))
    const ease = 1 - Math.pow(1 - enter, 3)
    const speed = this.params.spin ?? 0.8
    this.mesh.rotation.y = Math.sin(time * speed) * 0.42
    this.mesh.rotation.x = Math.cos(time * speed * 0.7) * 0.18
    this.mesh.position.y = Math.sin(time * speed) * 0.12
    this.mesh.scale.setScalar(0.7 + ease * 0.3)
    this.renderer.render(this.scene, this.camera)
  },
  dispose() {
    this.mesh?.geometry?.dispose?.()
    this.mesh?.material?.dispose?.()
    this.renderer?.dispose?.()
  },
})
