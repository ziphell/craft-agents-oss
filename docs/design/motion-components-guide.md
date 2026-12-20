# Motion 组件写法指南

本文是 [timeline-animation-templates-plan.md](./timeline-animation-templates-plan.md) 的配套写法指南：
如何在时间线 bundle 里写一个可编辑、确定性、可在预览/快照/导出里得到同一画面的 Canvas2D 或
Three.js Motion 组件。

完整可运行样板：[examples/motion/blue-butterfly-ad](../../examples/motion/blue-butterfly-ad)（12 秒 1080p30
「蓝蝶」功能特写：Canvas2D 整片组件 + Three.js 玻璃卡片 + 原创配乐/拟音）。

## 1. Bundle 目录

```
timelines/<slug>/
  tl.json
  index.tlml.html                    # 时间线源码：<motion component="…"> 引用组件与参数
  timeline-runtime.js                # 浏览器预览运行时
  timeline-three.js                  # 仅当某个组件声明 three:true 时需要（preview 会拷贝）
  templates/<component-id>/
    component.json                   # 必需：contentParams + 可选 params/three/defaultBox
    component.js                     # 必需：调用 CraftMotion.define 的经典脚本
    src/                             # 可选：TS/多文件源码（编译为 component.js）
    assets/                          # 可选：组件自己的产品图、贴图、透明 PNG 等
  assets/                            # 可选：时间线 clip 用的视频/音频（配乐、拟音、配音）
```

组件 id 就是 `templates/` 下的目录名；一个 bundle 可以有一个整片组件，也可以拆成多个组件由时间线编排。

### 内置组件

应用自带两个可编辑的参考组件，**不需要在 bundle 里放文件**，直接写 `component="builtin/<id>"`：

| id | 引擎 | 内容参数 | 用途 |
|---|---|---|---|
| `builtin/title-rise` | Canvas2D | `headline` / `subline` / `accent`（内部 `rise`） | 标题上浮入场，4s |
| `builtin/glass-card-three` | Three.js | `title` / `accent`（内部 `spin`） | 透明 3D 玻璃卡片 + 标题纹理，5s |

- `timeline_tool "component list --file timelines/<slug>"` 会列出内置组件与项目组件的 schema（内置标记 `· builtin`）。
- 源码在 [builtin-motion.ts](../../packages/shared/src/timeline/builtin-motion.ts)，对应可直接复制到 `templates/` 的文件版见
  [examples/motion/title-rise](../../examples/motion/title-rise) 与 [examples/motion/glass-card-three](../../examples/motion/glass-card-three)。
- 内置 Three 组件仍按需加载 `timeline-three.js`（`preview` 会放进 bundle；导出宿主会从共享 runtime 回退读取）。
- TLML 省略 `x/y/w/h` 时使用组件 `component.json` 里的 `defaultBox`；显式写了 box 则以 TLML 为准。

## 2. `component.json`

```json
{
  "version": 1,
  "three": false,
  "defaultDuration": 12,
  "defaultBox": { "x": 0, "y": 0, "w": 1, "h": 1 },
  "contentParams": [
    { "key": "brand", "label": "品牌名", "type": "string", "default": "蓝蝶" },
    { "key": "points", "label": "卖点", "type": "list", "default": ["滑动调节", "实时反馈"] },
    { "key": "glowAsset", "label": "光晕素材", "type": "asset", "default": "assets/glow.png" }
  ],
  "params": [
    { "key": "tempo", "label": "节奏", "type": "number", "min": 0.6, "max": 1.4, "step": 0.05, "default": 1 }
  ]
}
```

- **`contentParams` 必填**（可为空数组表示纯装饰）：文案、卖点列表、品牌、主色、产品素材等交付后需要人改的内容。
  检查器按它生成内容表单；`check` 校验 TLML 参数与默认素材。
- `params` 可选：节奏、幅度等内部控件。
- 参数类型：`string`、`multiline`、`number`（`min/max/step`）、`boolean`、`enum`（`options`）、`color`、`asset`、`list`（字符串数组）。
- `three: true` 时宿主会注入共享 `timeline-three.js`（不要在每个组件里重复打包 Three）。
- `asset` 值使用**组件目录内相对路径**（如 `assets/glow.png`），不允许 `..` 越界。

## 3. 组件 API

```js
window.CraftMotion.define({
  async mount(host, params) {
    this.ctx = host.canvas.getContext('2d')
    this.width = host.width
    this.height = host.height
    this.params = params
    // 异步素材必须在 mount resolve 前完成
    const url = host.resolveAsset(params.glowAsset)
    this.glow = url ? await createImageBitmap(await (await fetch(url)).blob()) : null
  },
  renderFrame(time) {
    // time 是组件局部秒；画面只能由 time / params / mount 里预计算的数据决定
    const { ctx, width, height } = this
    ctx.clearRect(0, 0, width, height)
    // …draw…
  },
  dispose() {
    this.glow?.close?.()
  },
})
```

`host` 提供：

| 字段 | 说明 |
|---|---|
| `canvas` | `OffscreenCanvas`（2D 或 WebGL），透明背景；尺寸为组件画面像素大小 |
| `width` / `height` | 画面像素宽高（通常等于时间线合成尺寸） |
| `seed` | overlay 的稳定 seed，用于生成确定性随机 |
| `resolveAsset(src)` | 把组件相对素材路径解析成可 `fetch` 的 URL；越界返回 `null` |
| `THREE` | 仅 `three: true` 组件可用；与全局 `THREE` 相同 |

Three.js 组件的最小骨架：

```js
window.CraftMotion.define({
  async mount(host, params) {
    const T = host.THREE ?? THREE
    this.renderer = new T.WebGLRenderer({ canvas: host.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
    this.renderer.setSize(host.width, host.height, false)
    this.renderer.setClearColor(0x000000, 0)
    // scene / camera / meshes / lights …
  },
  renderFrame(time) {
    // set transforms from time, then:
    this.renderer.render(this.scene, this.camera)
  },
  dispose() {
    // dispose geometries / materials / textures / renderer
  },
})
```

### 确定性硬约束

- **只用 `renderFrame(time)` 驱动画面**：不要靠 `Date.now()`、`performance.now()`、`requestAnimationFrame()`、`setInterval()` 驱动动画；`check` 会对这些调用给出 warning。
- 随机数在 `mount()` 里用 `host.seed` 派生并一次性预生成（例如 mulberry32），不要每帧重新随机。宿主虽会替换 `Math.random`，但显式 PRNG 更清晰。
- `mount()` 必须完成所有异步加载；`renderFrame()` 只画，不等待网络/定时器。
- 同一时间点重复渲染必须像素一致：`timeline_tool check --render` 会双渲染并比较字节；`snapshot`/`storyboard`/`export` 走同一宿主。
- 组件在独立 Worker 中运行：**没有 DOM、Node、preload、IPC、网络**；素材只能经 `resolveAsset` 读取。
- `mount`/`renderFrame` 有超时（默认 3s / 1s）：死循环或抛错会被终止并丢弃该帧，宿主继续渲染其他内容。WebGL context lost 会销毁 Worker 并在下一帧重建。
- 失败占位：组件缺失、mount/render 超时、抛错、context lost 或 Worker 崩溃时，宿主画一块半透明红色虚线诊断框
  （含组件 id 与错误摘要），调用 `onFailure({ componentId, message, kind, stage, detail })`，并在下一帧自动重建 Worker；
  热重载/释放导致的中断属于 `kind: 'disposed'`，不会弹错误提示。需要无占位的纯画面时构造 `MotionHost` 传 `failurePlaceholder: false`。
- `motionHost.prune(activeOverlayIds)` 释放已从时间线移除的 overlay 对应的 Worker/GPU 上下文；编辑器在 overlay 变化时自动调用。
- 组件热重载：桌面编辑器每 1.2s 对比当前时间线引用的 `templates/<id>/component.json` 与 `component.js`，
  发现改动就更新源码、释放旧 Worker 并重绘预览；无需重启应用（`timeline-three.js` 变更请重新打开/触发重新加载）。

## 4. 在 TLML 里使用

```html
<track kind="graphics" id="motion" name="Motion">
  <motion id="film" component="blue-butterfly-film" version="1" at="0s" for="12s"
          x="0" y="0" w="100%" h="100%" seed="7">
    <param name="brand" value="蓝蝶"/>
    <param name="points" value='["滑动，就懂你的意图","实时反馈，灵感不断线"]'/>
    <param name="accent" value="#4f8cff"/>
  </motion>
  <motion id="glass" component="blue-butterfly-glass" at="2.85s" for="2.4s"
          x="52%" y="28%" w="42%" h="42%" seed="3"/>
</track>
```

- `<motion>` 只允许放在 `graphics` 轨道；支持 `id / component / version / at / for / in / x / y / w / h / opacity / seed`。
- `<param>` 按 schema 解析类型；`list` 用 JSON 字符串；未声明的 key、重复 key、类型/范围错误都会在 `check`/`apply` 时报错。
- 时间线仍按 NLE 语义裁剪：`local = (in ?? 0) + (time - start)`；移动/裁剪/切分/复制与普通 overlay 同构。
- 组件画面作为透明层按 box/opacity 合成进主时间线；同一轨道靠后的元素画在上层（样板里 `film` 在下、`glass` 在上）。

## 5. Agent 反馈闭环

```bash
# 静态校验：manifest、参数、素材、确定性 API 提示
timeline_tool "check --file timelines/<slug>"

# 结构校验 + 双渲染哈希 + 组件失败诊断（需要桌面端/渲染宿主）
timeline_tool "check --file timelines/<slug> --render"

# 看组件清单与参数 schema（含内置组件）
timeline_tool "component list --file timelines/<slug>"

# 关键帧静帧（直接看图）
timeline_tool "snapshot --file timelines/<slug> --at 4.6 --out still.jpg"

# 高密度联系表：检查运动过程/转场
timeline_tool "storyboard --file timelines/<slug> --every 0.25 --from 2 --to 6 --out board"

# 浏览器可播放预览（顺带把 timeline-runtime.js / timeline-three.js 放进 bundle）
timeline_tool "preview --file timelines/<slug>"

# 1080p30 H.264 MP4
timeline_tool "export --file timelines/<slug> --preset landscape --container mp4"
```

`timeline_tool` 在桌面应用/渲染宿主中运行才有渲染与导出能力；没有宿主的纯文件环境只做静态检查。

## 6. 音频与素材

时间线负责**消费**音频（音轨、fade/volume、`beats` 卡点、`apply_ducking`、混音导出 AAC），
不假装自己生成原创配乐。样板采用可复现的**程序化合成脚本**：

- `examples/motion/blue-butterfly-ad/tools/generate-assets.mjs`：纯 Node/Bun、固定种子合成
  `soundtrack.wav`（12s 120BPM 暖垫 + 琶音）、`whoosh.wav`、`tap.wav`、`chime.wav` 与 `glow.png`。
- 输出全部是原创合成音频/图像，无第三方版权素材；修改脚本重跑即可重新生成。
- 需要人声时用 `tts_tool synthesize` 生成音频、`apply add_clip` 落轨（或外部配音），再用 `apply_ducking` 让配乐让位。
- 素材（产品透明 PNG、2.5D 分层、录屏、3D 模型）放在组件自己的 `templates/<id>/assets/`，
  在 `contentParams` 用 `asset` 类型暴露，交付后可直接替换。

## 7. TS / 多文件组件

`component.js` 默认就是可直接运行的 ES2020 经典脚本。需要 TS 或多文件时：

```bash
bun run motion:build-component timelines/<slug>/templates/<id>
```

脚本从 `src/index.ts|tsx|js`（或 `component.ts|js`）用 esbuild 打成 IIFE 写到 `component.js`；
类型可引用 [examples/motion/craft-motion.d.ts](../../examples/motion/craft-motion.d.ts)。
Three.js 仍由共享 `timeline-three.js` 注入，不要打进组件。

## 8. 样板工程：`blue-butterfly-ad`

```
examples/motion/blue-butterfly-ad/
  index.tlml.html                    # 12s/1920×1080/30fps；3 条音轨 + 1 条 graphics 轨（2 个 motion）
  tl.json
  timeline-runtime.js / timeline-three.js
  templates/blue-butterfly-film/     # Canvas2D 整片（12s）：开场→卖点01→卖点02→收尾，连续光带+蝴蝶标识
    component.json / component.js / assets/glow.png
  templates/blue-butterfly-glass/    # Three.js（2.4s）：玻璃卡片 + 发光滑块，叠在卖点 01 右侧
    component.json / component.js
  assets/                            # 原创配乐与拟音 WAV
  tools/generate-assets.mjs          # 重新生成 audio + glow 素材
```

验证记录（桌面 Electron 隐藏窗口，本机 RTX 4090）：

- `check` 0 issue；`component list` 正确列出 2 个组件与 schema；`snapshot` 同时间两次渲染 JPEG 字节一致。
- 7 个关键时间点抽帧视觉检查通过（开场、品牌、卖点 01 + Three 玻璃卡片、滑块、卖点 02、收尾、淡出）。
- 导出 12s 1920×1080@30 H.264 + AAC：360 帧、7.38 MB、约 4.1s，ffprobe 确认 `h264 1920x1080 30/1` 与
  `aac 48000 stereo`，音频 mean −21.7 dB / max −6.5 dB；解码抽帧与 snapshot 一致。

## 9. 常见问题

| 现象 | 原因与处理 |
|---|---|
| 预览出现红色虚线诊断框 | 该 overlay 的组件缺失或渲染失败；框上有组件 id 与错误摘要，`check --render` 会给 `render-component-failed` 与堆栈 |
| `component.js did not call CraftMotion.define` | 脚本顶层没有注册，或加载时报错；看 `check --render` 的 render-failed / render-component-failed 信息 |
| `timeline-three.js is missing` | 组件 `three: true` 但 bundle 缺 `timeline-three.js`；跑一次 `preview` 或从 shared runtime 拷贝 |
| 帧被丢弃 / `motion renderFrame timed out` | `renderFrame` 同步开销过大或死循环；降低像素运算/每帧重建对象，单帧控制在 1s 内 |
| `webgl context lost` | Worker 被销毁并在下一帧重建；确保 `mount` 可重复执行且 dispose 释放资源 |
| 素材 403 / resolveAsset 返回 null | 素材不在组件目录内、路径含 `..`，或 bundle 不在工作区白名单；放到 `templates/<id>/assets/` |
| 画面随机或闪烁 | 检查是否用了系统时间/定时器/未预生成的随机；`check --render` 会直接报非确定性 |
| `createLinearGradient` non-finite | 渐变坐标出现 `NaN`（通常是忘了 easing clamp 的默认参数）；在 mount/渲染里保证所有数值有限 |
