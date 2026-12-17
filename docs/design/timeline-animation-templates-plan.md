# 时间线 AI-native Motion 动画开发计划（Canvas2D + Three.js）

本文是时间线新增“可编辑浏览器动画 / Motion 代码组件”能力的实施计划，基于 `timeline-source@1`
文档模型与预览/导出同源合成器（见 [timeline-source-v1.md](./timeline-source-v1.md)）。

## 1. 指导原则：最大化 Agent 先验能力

第一原则不是“做一个模板编辑器”，而是**让 agent 用写代码、改文件、看画面、迭代修复的能力完成 Motion 制作**：

1. **代码是模板本体**
   - 组件即可读源码（Canvas2D / Three.js JavaScript），agent 直接编写、修改、调试。
   - TLML 只保存组件引用与参数，不内嵌 JS/HTML；可执行代码放在受管目录并随 bundle 交付。
2. **少造 DSL、少造不必要的 schema**
   - 动画逻辑不引入专用 DSL；agent 直接写标准 JS。
   - 内部参数 schema 可选；但**对外可编辑的卖点、文案、素材参数必须有显式契约**（见 4.2）。
3. **内置组件是示例库，不是前置设施**
   - 先支持项目级自定义组件；内置 Canvas2D/Three 组件作为参考和复用起点，后续扩充。
4. **最小硬约束，其余交给 agent**
   - 必须强约束：**确定性时间、可中断的沙箱隔离、素材访问范围、预览/导出同源、源码可交付、
     可编辑内容契约**。
   - 组件的镜头编排、变形、转场、材质、shader、粒子和工具函数由 agent 自行决定。
5. **视觉反馈闭环优先**
   - 写完组件后能快速抽帧、生成高密度分镜或短预览检查运动过程，而不只看首尾静帧。
   - 预览、snapshot、storyboard、导出走同一渲染路径。
6. **好示例 + 自动检查优先于长文档**
   - 提供最小 API、d.ts、两个可运行示例（Canvas2D / Three）和 `check` 反馈，让 agent 通过工具闭环学习契约。

### 硬约束清单

| 约束 | 目的 |
|---|---|
| 组件执行可中断（Worker / 独立窗口或进程），mount/render 有超时 | 死循环或异常组件不能冻结预览/导出 |
| 确定性宿主环境（固定 seed 随机、宿主驱动时间、禁用独立 rAF/系统时钟驱动） | 同时间点可复现，预览=导出 |
| 组件只能经 `resolveAsset` 读取 allowlist 素材 | 不任意读盘、不访问外部 origin |
| `component.json` 必须声明 `contentParams` | 卖点/文案/素材交付后可编辑 |
| 渲染输出作为透明层交给主合成器 | 复用 NLE box/opacity/z/音频/导出，不重造时间线 |

## 2. 目标与非目标

### 目标

- 时间线文档可承载项目级 Motion 组件与内置组件，支持 Canvas2D 与 Three.js。
- 组件可被选中、移动、裁剪、切分、排序、导出指定范围；`local = (in ?? 0) + (t - start)`。
- 组件由 `componentId + params` 描述；卖点、文案、素材等由显式 `contentParams` 契约保证可编辑。
- 支持整片组件：内部完成连续变形、专属转场、材质与镜头，外部只暴露可编辑内容参数。
- 项目组件源码随 bundle 交付，可继续修改、预览、重新导出。
- 预览（面板 / 浏览器 runtime）与导出（MP4 / 剪映 / FCPXML）使用同一套时间采样和渲染语义。

### 非目标

- 不实现通用 3D/图形编辑器或 Apple Motion 式可视化行为编辑器。
- 不兼容 Apple Motion 工程/模板格式。
- 不强制把所有动画拆成固定模板或内置动作库。
- 不保证 FCPXML / 剪映保留组件参数；外部 NLE 只做结构互通与烘焙媒体。
- 不默认引入任意第三方 npm 依赖；额外库需内联/编译进组件或经评审进入共享 runtime。

## 3. 方案验证结论（已完成）

| 验证项 | 结果 |
|---|---|
| Canvas2D 主画布 + Three 透明 WebGL 图层（box、opacity、上方再叠 2D 描边） | 通过 |
| 同一时间点重复渲染确定性（复用 / 新建 canvas） | 0 像素差异 |
| NLE 移动 / 裁剪 / 切分等价性 | 三种操作与原始画面哈希一致 |
| MediaBunny `CanvasSource` + AVC 编码 WebGL 合成帧 | 12 帧 / 0.5s 成功，解码首帧含 WebGL 与 Canvas2D 图层 |
| 性能（640×360 / 1920×1080 简单 Three 场景） | 约 2.2ms / 5.66ms 每帧（RTX 4090） |
| `--disable-gpu` 回退 | WebGL2 可用，640×360 约 3.7ms/帧 |
| Three.js 最小打包 `eval` / `new Function` 次数 | 0，CSP 友好 |
| 体积 | Three 最小场景约 522KB min / 134KB gzip；现有 `timeline-runtime.js` 约 72KB min / 24KB gzip |

阶段 0 必须补测：

- 组件隔离方案：Web Worker + OffscreenCanvas（含 WebGL）与独立隐藏 BrowserWindow/子进程两条路线的可行性、
  中断能力和性能；**不能只依赖 iframe sandbox**。
- 死循环/超时组件能否被终止且不影响宿主；`ImageBitmap` 帧传输在 1080p 下的帧率与内存。
- 项目组件在 `file://` / `craft-local://` / hub `/api/html` 三类地址下的加载方式（经典脚本 / Worker）。
- 视频/图片纹理经 `timelineMediaUrl` 的 CORS 行为。

## 4. Bundle 与组件契约

### 4.1 目录

```
timelines/<slug>/
  tl.json
  index.tlml.html              # 时间线源码：引用组件 + 参数
  timeline-runtime.js          # 播放/音频/Canvas2D 合成
  timeline-motion.js           # 组件宿主、隔离调度与帧桥
  timeline-three.js            # Three 共享运行时（仅需要时加载）
  templates/<component-id>/
    component.json             # 必需：contentParams、可选内部 params、three 标记
    component.js               # 必需：可读经典脚本，注册渲染函数
    src/…                      # 可选：作者 TS/多文件源码（编译产物为 component.js）
    assets/…                   # 可选：产品图、贴图、透明 PNG 等
```

- 项目组件 id 即 `templates/` 下目录名；内置组件使用 `builtin/<id>`。
- `component.js` 默认是可直接运行的 ES2020 经典脚本，写完即用；需要 TS/多文件/额外库时可选编译，
  保留 `src/` 源码。
- `component.json` 对项目组件必需；内置组件同样按此格式描述。

### 4.2 `component.json` 与可编辑内容契约

```json
{
  "version": 1,
  "three": false,
  "defaultDuration": 4,
  "defaultBox": { "x": 0, "y": 0, "w": 1, "h": 1 },
  "contentParams": [
    { "key": "headline", "label": "主文案", "type": "string", "default": "蓝蝶" },
    { "key": "points", "label": "卖点", "type": "list", "default": ["滑动调节", "实时反馈"] },
    { "key": "product", "label": "产品图", "type": "asset", "default": "assets/product.png" }
  ],
  "params": [
    { "key": "pace", "label": "节奏", "type": "number", "min": 0.5, "max": 1.5, "step": 0.05, "default": 1 }
  ]
}
```

规则：

- **`contentParams` 是必填契约**：标题、卖点列表、文案、产品/背景素材、主色等用户需要修改的内容必须在此声明。
  - 缺失 `contentParams` 字段或格式非法 → `timeline_tool check` 报错。
  - 纯装饰/无文案组件可声明空数组，但含文案的广告组件必须声明对应 key。
  - 检查器据此生成内容编辑表单；`check` 校验 TLML 参数是否覆盖/允许这些 key。
- `params` 是可选内部控件 schema，用于节奏、曲线、动画细节等；未声明不阻塞运行。
- 参数类型：`string`、`multiline`、`number`（min/max/step）、`boolean`、`enum`、`color`、`asset`、`list`。
- 运行时参数 = schema 默认值 + TLML 中显式 `<param>` 覆盖；TLML 只保存显式覆盖值，保证源码往返稳定。
- 未声明在 `contentParams`/`params` 中的 TLML 参数报错（避免错别字悄悄失效）。

### 4.3 组件运行契约（最小 API）

```js
// templates/<component-id>/component.js
window.CraftMotion.define({
  /**
   * @param {{ canvas: HTMLCanvasElement | OffscreenCanvas,
   *           width: number, height: number,
   *           resolveAsset(src: string): string | null,
   *           seed: number, THREE?: object }} host
   * @param {Record<string, unknown>} params  已合并 defaults 的参数
   */
  async mount(host, params) {},
  /** 组件局部时间（秒）；画面必须只由 time/params/seed 决定 */
  renderFrame(time) {},
  dispose() {},
})
```

约定：

- **确定性**：不读系统时钟/性能计时；不靠自由 rAF / setInterval 驱动画面；随机数只用 `params` 或
  `host.seed` 派生的确定性 PRNG。
- **挂载即就绪**：异步纹理/模型/字体在 `mount` resolve 前完成；导出循环不等待组件自行加载。
- **尺寸**：宿主传像素宽高；组件按 `width × height` 自适应布局。
- **输出**：组件绘制到 `host.canvas`（2D 或 WebGL，透明背景）；宿主作为透明图层合成进主时间线。
- **资源**：只能通过 `host.resolveAsset(src)` 取素材 URL，底层走 `timelineMediaUrl` 与 media allowlist。
- **错误**：`mount`/`renderFrame` 抛错由宿主捕获并上报占位；不得无限阻塞。

### 4.4 确定性宿主执行环境

宿主（沙箱 worker / 独立窗口内壳）对组件环境做约束，而不是只写文档约定：

- 用固定 seed 初始化确定性 `Math.random` 实现，覆盖组件环境里的 `Math.random`（或注入 `host.random()`）。
- 组件内的 `Date.now` / `performance.now` / 独立 `requestAnimationFrame` 不用于驱动画面：
  - 宿主可禁用或 stub 这些 API，只保留 `renderFrame(time)` 驱动；
  - 静态 `check` 对直接调用给出 warning/error 提示。
- `check --render` 对样例时间点重复渲染两次并比较像素哈希，验证同一时间画面一致且非空白。
- 组件环境不暴露 `window.electronAPI`、preload、Node、父页面 DOM；不授予 `allow-same-origin`。

## 5. 时间线文档与 TLML

### 5.1 文档模型

新增 overlay kind `motion`，复用 overlays、轨道、命中测试与撤销栈：

```ts
export type MotionParamValue = string | number | boolean | null | string[]

export interface EditMotionOverlay extends EditOverlayBase {
  kind: 'motion'
  /** 组件 id：项目目录名，或 builtin/<id>。 */
  componentId: string
  componentVersion?: number
  /** 只保存 TLML 中显式覆盖的参数；默认值在编译时按 component.json 合并。 */
  params?: Record<string, MotionParamValue>
  seed?: number
}
```

- 默认放 `graphics` 轨道；`itemFitsTrack` 允许 `graphics`。
- 复用 `id / start / duration / in / box / opacity`；`local = (in ?? 0) + (t - start)`。
- `duration` 是时间线可见窗口；整片组件内部时长由组件参数/代码决定。
- 不兼容老数据，提升 `EditDocument.schemaVersion`。

### 5.2 TLML

```html
<track kind="graphics">
  <motion id="film" component="blue-butterfly" at="0s" for="18s"
          x="0" y="0" w="100%" h="100%" opacity="1" seed="7">
    <param name="headline" value="蓝蝶"/>
    <param name="points" value='["滑动调节","实时反馈"]'/>
    <param name="product" value="assets/product.png"/>
    <param name="accent" value="#3b82f6"/>
  </motion>
</track>
```

规则：

- `<param>` 文本属性按 `component.json` schema 解析类型；`list` 用 JSON 字符串。
- `<motion>` 支持 `id / component / version / at / for / in / x / y / w / h / opacity / seed`；
  未知属性报错。
- 编译校验：组件存在、`contentParams` 合法、参数 key 在 schema 内、类型/范围合法、时间窗/box 合法。
- `printTimelineSource` 与 `compileTimelineSource` 无损往返；参数按键排序输出稳定源码。

## 6. 执行隔离与渲染宿主（硬约束）

### 6.1 隔离方案：必须可中断

组件是 agent 生成的代码，**不能只在同线程 iframe 里运行**；需要能在超时/死循环/崩溃时终止并重建：

- **首选方案 A：Web Worker + OffscreenCanvas**
  - 每个组件运行时跑在 Worker；宿主通过消息传 `time` / params，Worker 回传 `ImageBitmap`；
  - 宿主 `terminate()` 可中断死循环；WebGL 通过 OffscreenCanvas（阶段 0 实测 Three.js）；
  - Worker 内无 preload、无 DOM、无 IPC；通过 `importScripts`/Blob/宿主注入加载组件（三类协议需验证）。
- **备选方案 B：独立隐藏 BrowserWindow / 子进程**
  - 无 preload、sandbox、独立进程运行组件页；宿主用 `webContents.send` 驱动时间并接收帧/截图；
  - 超时直接销毁重建；隔离最强但开销较大，适合导出或 Worker WebGL 不可用时。
- **iframe sandbox 仅可作为外层限制，不是唯一的隔离手段**。

宿主要求：

- `mount` / `renderFrame` 单次调用有超时；超时、崩溃、context lost 自动重启或回退占位。
- 同一预览窗口内组件宿主与主线程解耦；死循环不能冻结 React 界面或导出循环。

### 6.2 合成接缝

`drawComposition` 继续通过注入函数隔离实现：

```ts
export type MotionFrameSource = (
  overlay: EditMotionOverlay,
  local: number,
) => Picture | null | Promise<Picture | null>
```

- `EditSurface` / `edit-export-page.ts` / `timeline-runtime.js` 通过同一个 Motion 宿主获取 `Picture`；
  `canvas-compositor` 负责 box、opacity、层级与主画布合成。
- 预览、`snapshot`、`storyboard`、`poster`、导出走同一路径。

### 6.3 沙箱权限与帧协议

- 组件宿主无 preload、无 Node、无 `window.electronAPI`；禁止 top navigation、弹窗、表单提交与外网请求。
- 只允许 `host.resolveAsset(src)` 取素材；URL 由 `timelineMediaUrl` + media allowlist 生成。
- 帧协议：宿主发 `render(time)`，组件返回帧 + 尺寸/格式；宿主校验失败、超时或空白时使用占位帧。
- 导出页主文档持有 `editExport` bridge；组件运行在隔离环境内，不能触碰 bridge。
- 帧传输优先可转移 `ImageBitmap`；若阶段 0 实测 1080p 下开销过大，再评估共享 canvas 或宿主直接持有
  组件 canvas 的替代协议。

### 6.4 运行时包

- `timeline-runtime.js`：音频/2D 合成 + motion 宿主调度，保持轻量。
- `timeline-motion.js`：隔离宿主与帧桥（Worker/独立窗口实现随环境选择）。
- `timeline-three.js`：仅当文档引用 `three: true` 的组件时加载，并向组件环境注入 `THREE`；
  Three.js 不由每个组件重复打包。
- 所有脚本在 `file://` / `craft-local://` / hub `/api/html` 下使用经典脚本与相对路径。
- `runtime-bundle.test.ts` 断言无 `eval`/`new Function`、无 Three 组件不加载 Three 包、体积阈值。

## 7. Agent 工作流与反馈闭环

### 7.1 制作一支定制视频

1. **研究产品**：读取产品图/资料/链接，提炼卖点与可确认外观/功能；准备透明 PNG、2.5D 分层、
   3D 模型或演示素材（不臆造不可见结构/参数）。
2. **写组件**：在 `templates/<name>/` 写 `component.json`（声明 `contentParams`）、`component.js`、
   可选 `src/` 与 `assets/`。可整片一个组件，或拆多个组件由时间线编排。
3. **写时间线**：`index.tlml.html` 用 `<motion component="..." ...>` 放置组件与卖点/文案参数；
   音频轨放配乐/拟音/配音（可用 `voice / beats / apply_ducking`）。
4. **自检与迭代**：
   - `timeline_tool check`：组件/参数/素材/schema/静态非确定性提示；
   - `timeline_tool check --render`：同时间重复渲染哈希 + 非空白检查；
   - `timeline_tool snapshot --at <s>`：关键帧静帧（agent 直接看图）；
   - `timeline_tool storyboard --every <s> --from <s> --to <s>`：高密度 contact sheet 检查运动过程，
     按节拍采样对齐 `beats`；
   - `timeline_tool preview`：浏览器可播放地址；必要时先导出短片段/低分辨率检查节奏；
   - 修改代码或参数后重复上述步骤。
5. **交付**：`export --preset landscape --container mp4`（1920×1080@30，H.264）生成
   `generations/<name>.mp4`；交付整个 `timelines/<slug>/` bundle（TLML、组件源码、素材、运行时）
   与可播放预览地址。
6. **静音复看**：用高密度分镜与关键节点确认画面本身讲清楚“产品做了什么、带来什么变化”。

### 7.2 面向人的可编辑能力

- 检查器按 `contentParams` 生成内容编辑表单；按可选 `params` schema 生成内部控件；所有改动写回 TLML
  并走 `updateOverlay` 撤销栈。
- 人改参数不破坏组件代码；agent 改代码不丢参数（参数存 TLML，组件读取 `params`）。
- 时间线拖动、裁剪、切分、复制、删除对 motion overlay 与现有 overlay 同构。

### 7.3 工具最小集

- 现有文件工具直接编写组件源码、`component.json`、素材、TLML。
- `timeline_tool` 继续使用并扩展：
  - `add_overlay/update_overlay` 支持 motion；`state` 显示组件与参数摘要；
  - `check` / `check --render` 校验组件、schema、素材、确定性；
  - `snapshot --at` 支持 motion；`storyboard` 增加 `--every/--from/--to` 高密度采样；
  - `preview`、`export`、`voice`、`beats`、`apply_ducking` 沿用；
  - 可选 `timeline_tool component list` 列出项目组件与 schema，减少 agent 猜目录；
  - `docs`/技能说明提供组件 API、d.ts 示例与两个最小可运行示例（Canvas2D / Three）。

### 7.4 音频与资产边界

- 音频：时间线具备音轨、卡点、ducking、配音和混音导出；**原创配乐/拟音生成**仍是独立问题，
  需外部生成能力、程序化脚本或可用素材，并记录来源。
- 产品素材：透明抠图、2.5D 分层、3D 模型、屏幕录制/演示素材由 agent 或素材管线提供。

## 8. 实施阶段

> 进度：阶段 0–3 已完成：样板工程与音频/指南、内置 Canvas2D/Three 组件、失败占位与诊断、
> context lost 恢复、组件热重载、Worker/Bitmap 回收与体积预算 CI 测试均已落地；阶段 4 待做。

### 阶段 0：最小闭环与隔离验证

1. 数据模型与源格式：`EditMotionOverlay`、`component.json`（含 `contentParams` 校验）、TLML
   `<motion>/<param>`、roundtrip/错误测试。
2. 组件契约与宿主：
   - 最小 `CraftMotion.define` API、d.ts、两个示例（Canvas2D / Three）；
   - 隔离实测：Worker + OffscreenCanvas（含 WebGL）vs 独立隐藏窗口/子进程，验证死循环可终止、
     预览/导出不被冻结、1080p `ImageBitmap` 传输吞吐；
   - 三类协议加载方式验证。
3. 确定性环境：固定 seed `Math.random`、宿主驱动时间、禁用/stub `Date.now/performance.now/rAF`、
   静态检查与 `check --render` 双渲染哈希。
4. 打通最小链路：手写项目组件 → 隔离宿主帧 → `drawComposition` → 预览 / 导出页 / `timeline_tool snapshot`
   → `timeline_tool check --render`。
5. 反馈增强：`storyboard --every/--from/--to` 渲染 motion 组件并输出高密度 contact sheet。

验收：agent 手写 `component.js` 放进 bundle，TLML 引用后能 snapshot/高密度分镜/预览/导出
1080p30 H.264；死循环组件被终止且宿主恢复；组件无法访问宿主 IPC/DOM；同时间重复渲染一致。

### 阶段 1：Canvas2D + Three 项目组件完整化

1. `timeline-three.js` 按需加载与 `THREE` 注入；软件渲染回退、context lost 重建。
2. `contentParams` + 可选 `params` schema 检查器表单与参数回写。
3. NLE 切分/裁剪/复制等价性；snapshot/storyboard/preview/export 全路径覆盖。
4. 可选 TS/多文件编译管线（esbuild → `component.js`）。

### 阶段 2：整片 Motion 广告工作流验证

1. 用“产品功能特写短片”样板由 agent 生成整片 Motion 组件：连续视觉线索、专属变形转场、
   产品材质/光影、文案与卖点参数。
2. 跑通素材准备 → 组件编写 → 高密度分镜检查 → 静音复看 → 1080p30 MP4 交付 → 源码 bundle 交付。
3. 评估并接入音频来源方案（配乐/拟音/配音）。
4. 输出组件写法指南与示例工程。

### 阶段 3：内置示例组件与工程质量

1. 补充内置 Canvas2D/Three 示例组件作为参考。
2. 导出性能（1080p/4K、长时长）、内存/纹理回收、体积阈值进入 CI。
3. 失败占位、诊断错误、上下文丢失恢复、组件热重载。

### 阶段 4：可选增强

- 组件级 cue/场景列表检查器、参数关键帧、项目组件调试面板。
- 社区/外部组件包（仍需隔离、签名/白名单策略）。

## 9. 关键文件

- 文档模型：`packages/shared/src/timeline/document.ts`
- 源格式：`packages/shared/src/timeline/source.ts`
- Overlay：`packages/shared/src/timeline/overlay.ts`
- 合成器：`packages/shared/src/timeline/canvas-compositor.ts`
- Motion 契约：`packages/shared/src/timeline/motion-component.ts`
- 内置组件：`packages/shared/src/timeline/builtin-motion.ts`
- Motion 隔离宿主/帧桥：`packages/shared/src/timeline/motion-host.ts`（Worker + OffscreenCanvas，
  失败占位、失败分类、prune 回收、timeout/context-lost 重建）
- 浏览器 runtime：`packages/shared/src/timeline/runtime/index.ts`、`runtime/timeline-runtime.js`、
  `runtime/timeline-three.js`
- 组件编译：`scripts/build-motion-component.ts`（`bun run motion:build-component <templates/<id>>`）
- 面板：`apps/electron/src/renderer/components/edit/EditSurface.tsx`、`preview/stage.tsx`
- 导出页：`apps/electron/src/main/edit-export-page.ts`
- Agent 工具：`packages/session-tools-core/src/handlers/timeline.ts`、`tool-defs.ts`
- 保真：`packages/shared/src/timeline/fcpxml.ts`、`jianying.ts`、`fidelity.ts`
- 示例/文档：[motion-components-guide.md](./motion-components-guide.md)、`examples/motion/*`
  （`title-rise` / `glass-card-three` / 整片样板 `blue-butterfly-ad` + `craft-motion.d.ts`）
- 测试：`packages/shared/src/timeline/__tests__/`、`packages/session-tools-core/src/handlers/__tests__/timeline.test.ts`

## 10. 测试与验收

- 源格式：`motion` + `<param>` roundtrip；`component.json` 缺失/`contentParams` 缺失/未知参数/越界错误。
- 模型：motion overlay 增删改、轨道约束、默认值合并、显式参数往返。
- 确定性：`check --render` 同时间双渲染哈希一致；静态检查发现 `Date.now/performance.now/rAF` 等。
- 隔离：死循环/抛错/context lost 组件被超时终止且宿主恢复；组件无法访问宿主 DOM/IPC/网络；
  只能经 `resolveAsset` 取白名单素材；1080p 帧传输性能达标。
- 渲染：移动/裁剪/切分哈希一致；三端预览与导出画面一致；高密度 storyboard 能渲染 motion 组件。
- 导出：真实 MediaBunny 编码后解码回读，断言组件图层与 2D 图层存在；1080p30 H.264 可播放。
- 打包：无 `eval`/`new Function`；无 Three 组件不加载 `timeline-three.js`；体积阈值。
- Agent 闭环：从空 bundle 到完成一支带 `contentParams` 的组件短片，全程只用文件工具 + 现有 timeline_tool。

## 11. 风险与对策

| 风险 | 对策 |
|---|---|
| 组件死循环/崩溃冻结渲染或导出 | 可终止隔离（Worker terminate / 独立进程销毁）；mount/render 超时；自动重启 |
| agent 生成代码不可信 | 无 preload/Node/IPC、无外网、allowlist 素材、只回传帧 |
| Three 体积过大 | `timeline-three.js` 按需加载；共享 Three；CI 体积阈值 |
| 沙箱帧传输开销 | 阶段 0 实测 `ImageBitmap`；必要时共享 canvas/OffscreenCanvas |
| 动效只靠静帧看不出来 | 高密度 storyboard、按拍点采样、`check --render`、短预览 |
| 文案写死不可编辑 | `component.json` 强制 `contentParams`；`check` 校验 |
| 非确定性 API 误用 | 宿主覆盖随机/时钟/rAF；静态检查 + 双渲染哈希 |
| 预览与导出不一致 | 同宿主、同 `Picture` 契约；像素回归 + snapshot/storyboard 对照 |
| 组件源码交付不完整 | bundle 目录规范：TLML + 组件源码 + `component.json` + 素材 + 运行时整体交付 |
| 音频/配乐缺口 | 独立音频来源策略，不让 timeline 假装生成原创配乐 |
| 组件版本不可复现 | TLML 记录 `componentVersion`；保留旧组件目录或提供迁移 |

## 12. 待确认决策

1. 隔离方案最终选型：Worker + OffscreenCanvas 还是独立隐藏窗口/子进程（按阶段 0 实测）。
2. `contentParams` 对纯装饰组件是否强制非空，或仅要求字段存在（广告组件必须声明文案/卖点）。
3. TS/多文件是否作为一等支持，还是以便捷编译可选。
4. 帧传输方案（`ImageBitmap` / 共享 canvas / 独立窗口截图）。
5. 音频配乐/拟音来源与授权策略。
6. 是否开放外部组件包；首期只支持内置 + 项目 bundle 内组件。

## 验证记录

- Three.js 合成探针：Canvas2D 背景/文字 + Three 透明 WebGL 图层（box、opacity）+ 2D 描边，
  同时间重复渲染 0 像素差异；移动/裁剪/切分哈希一致；1080p 约 5.66ms/帧；软件回退可用；
  `eval`/`new Function` 为 0。
- 导出探针：MediaBunny `CanvasSource` + AVC 编码 WebGL+Canvas2D 合成帧，12 帧 / 0.5s 成功，
  解码回读首帧同时含 Three 与 Canvas2D 图层，容器时长 0.5s。
- 体积：Three 最小场景约 522KB min / 134KB gzip；`timeline-three.js` 约 732KB min；
  `timeline-runtime.js` 约 90KB min / 约 24KB gzip。
- Worker 隔离（阶段 0/1）：正常组件同时间哈希一致；`while(true)` 组件约 409ms 被超时终止且下一帧恢复；
  Three.js 在 Worker OffscreenCanvas 中可渲染且确定性；WebGL context lost 触发 Worker 重建。
- 整片样板 `examples/motion/blue-butterfly-ad`（阶段 2）：12s 1920×1080@30，Canvas2D 整片组件
  （连续光带/蝴蝶标识、专属转场、卖点/文案/主色/素材 contentParams）+ Three.js 玻璃滑块组件，
  另带程序化原创配乐/拟音 WAV 与素材生成脚本。
  - `timeline_tool check` 0 issue；`component list` 列出 2 个组件 schema；静态扫描无确定性告警。
  - Electron 隐藏窗口 `snapshot`：7 个关键时间点抽帧正常，同时间两次 JPEG 字节一致。
  - 导出 MP4：H.264 1920×1080 30fps 360 帧 + AAC 48kHz 立体声，12.0s / 7.38MB，导出约 4.1s；
    ffprobe 校验流参数通过，解码抽帧与 snapshot 一致；音频 mean −21.7dB / max −6.5dB。
  - 修复：`edit-export.ts` 写盘路径漏传 `motionComponents`（导出为黑帧）；`resolveAsset` 的
    `craft-local://media` 拼接；组件素材须位于 `templates/<id>/assets/` 并受 `check` 校验。
- 阶段 3：
  - 内置组件 `builtin/title-rise`（Canvas2D）与 `builtin/glass-card-three`（Three.js，CanvasTexture 标题）
    经真实 Electron 隐藏窗口 snapshot 渲染通过；TLML 省略 box 时回退 `component.json#defaultBox`。
  - `MotionHost` 失败占位与分类（missing/mount-timeout/render-timeout/component/worker/context-lost/disposed），
    `check --render` 识别 motion 失败并报 `render-component-failed`；snapshot 同步输出 motion warnings。
  - `MotionHost.prune` 释放移除的 overlay Worker；桌面预览可热重载 `component.json/component.js` 并重建 Worker。
  - CI 预算：`timeline-runtime.js`（含内置组件）约 98KB min / gzip 低于阈值、`timeline-three.js` 约 750KB、
    两者无 `eval/new Function`；`motion-host.test.ts` 覆盖 Worker 复用、超时终止恢复、context lost 重建、
    bitmap 释放、prune、失败占位与 4K 尺寸 240 帧长循环不泄漏 Worker/Bitmap。
