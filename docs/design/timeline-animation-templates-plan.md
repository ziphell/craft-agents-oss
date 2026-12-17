# 时间线可编辑动画模板开发计划（Canvas2D + Three.js）

本文是时间线新增“可编辑动画模板”能力的实施计划，基于 `timeline-source@1` 文档模型与预览/导出同源合成器
（见 [timeline-source-v1.md](./timeline-source-v1.md)）。

## 1. 目标

把动画模板做成时间线的一等成员，而不是另一套渲染系统：

- 同一份时间线文档可表达 **Canvas2D 模板** 和 **Three.js 模板**。
- 模板在 NLE 中可像字幕/画中画一样被选中、移动、裁剪、切分、排序、导出指定范围。
- 模板内容由 **模板 ID + 参数** 描述；参数可由人、agent 和检查器编辑。
- 预览（面板 / 浏览器 runtime）与导出（MP4 / 剪映 / FCPXML）使用同一套时间采样与渲染语义。
- 不引入任意用户脚本执行：模板是内置注册的代码实现，TLML 只保存模板 ID 和参数，不保存可执行 JS/HTML。

### 非目标

- 不实现通用 3D 编辑器（相机/灯光/材质/骨骼自由编辑）；首期只提供模板参数化。
- 不把 Canvas2D 与 Three.js 内容互相无损转换。
- 不让 FCPXML / 剪映保留模板参数；外部 NLE 只做时间线结构与烘焙后媒体互通。
- 不把 Three.js 无条件塞进现有 `timeline-runtime.js`。

## 2. 方案验证结论（已完成）

验证均使用真实 Electron 隐藏窗口与 WebGL，不代表后续无需回归。

| 验证项 | 结果 |
|---|---|
| Canvas2D 主画布 + Three 透明 WebGL 图层（box 缩放、opacity、再叠加 2D 描边） | 通过 |
| 同一时间点重复渲染确定性 | 同一 canvas 复用与每帧新建 canvas 均 0 像素差异 |
| NLE 移动 / 裁剪 / 切分等价性（`local = in + (t - start)`） | 三种操作与原始画面哈希完全一致 |
| 实际导出链路：MediaBunny `CanvasSource` + AVC 编码 WebGL 合成帧 | 12 帧 / 0.5s 编码成功，解码首帧同时包含 WebGL 图层与 Canvas2D 图层 |
| 硬件性能（640×360 合成，简单 Three 场景） | 约 2.2ms/帧 |
| 硬件性能（1920×1080 合成，简单 Three 场景） | 约 5.66ms/帧 |
| `--disable-gpu` 回退 | WebGL2 可用，640×360 约 3.7ms/帧 |
| Three.js 最小打包是否依赖 `eval` / `new Function` | 0 次，CSP 友好 |
| Three 最小场景体积 | 约 522KB min / 134KB gzip |
| 当前 `timeline-runtime.js` 体积 | 约 72KB min / 24KB gzip |

结论：渲染、合成、确定性、导出编码与 NLE 时间语义均已验证；主要成本是 Three 体积，必须按需分离加载。

## 3. 总体架构

```
EditDocument（唯一真相）
  └─ track.items[] 里的 template overlay
        ├─ templateId / templateVersion / params / seed / 时间窗 / box / opacity
        │
        ├─ 模板注册表（shared）：参数 schema + 默认值 + 校验
        │
        ├─ 属性检查器（UI）：按 schema 自动生成控件
        │
        └─ 渲染后端
             ├─ canvas2d：同步绘制到主 2D canvas
             └─ three：渲染到独立透明 WebGL canvas，作为 Picture 合成进主 canvas
```

统一时间接口：

```ts
local = (overlay.in ?? 0) + (time - overlay.start)
```

NLE 只解释 `start / duration / in / box / opacity / 层级`；模板渲染器只接收局部时间和参数。切分、裁剪、
移动不改变模板内部实现，只改变时间窗口与 `in` 偏移。

## 4. 文档与源格式设计

### 4.1 文档模型

新增 overlay kind：`template`（复用现有 overlays 数组、轨道与选择/拖动/撤销体系）：

```ts
export type TemplateParamValue = string | number | boolean | null

export interface EditTemplateOverlay extends EditOverlayBase {
  kind: 'template'
  /** 模板注册表中的稳定 id。 */
  templateId: string
  /** 模板 schema 版本；缺省为模板当前版本。 */
  templateVersion?: number
  /** 只存 schema 声明的参数；校验时按 schema 归一化。 */
  params?: Record<string, TemplateParamValue>
  /** 确定性动画用的随机种子，缺省为稳定值。 */
  seed?: number
}
```

设计要点：

- `template` 默认放在 `graphics` 轨道，`itemFitsTrack` 允许 `graphics`；不新增轨道种类，避免时间线界面膨胀。
- 复用 overlay 的 `id / start / duration / in / box / opacity`；`z` 由轨道顺序与数组顺序决定，和现有叠加层一致。
- 模板参数类型由 schema 限定：`number`（含范围/步长）、`boolean`、`string`（含多行）、`color`、`enum`，
  以及后续可扩展的 `asset`（本地图片/视频路径，继续走 media allowlist）。
- 不在文档里固化渲染后端；后端由 `templateId` 在共享注册表解析。需要保留可复现性时写 `templateVersion`。
- 不兼容老数据；实现时提升 `EditDocument.schemaVersion` 并在 `normalizeDocument` 中拒绝/重建旧版本。

### 4.2 TLML 源格式

在 `graphics` 轨道下新增元素：

```html
<track kind="graphics">
  <template id="intro-card" template="glass-card" version="1" at="0s" for="3s"
            x="10%" y="12%" w="80%" h="60%" opacity="0.9" seed="42">
    <param name="title" value="发布倒计时"/>
    <param name="accent" value="#ff3366"/>
    <param name="intensity" value="0.8"/>
    <param name="showGlow" value="true"/>
  </template>
</track>
```

规则：

- `<param>` 的 `value` 是文本，编译时按模板 schema 解析类型；未知参数名、类型错误、越界值报编译错误。
- `<template>` 支持与 `<media>` 相同的 box / opacity / in 等 overlay 属性，不支持的属性按未知属性报错。
- `printTimelineSource` 必须与 `compileTimelineSource` 无损往返，`params` 按键排序输出稳定源码。
- `source.ts` 的 closed vocabulary 文档头、`vocabulary` 命令、error hint 全部同步更新。

### 4.3 默认值与模板目录

`packages/shared/src/timeline/templates/` 新增：

- `types.ts`：参数 schema、模板定义、渲染器接口。
- `catalog.ts`：内置模板列表、按 id/version 查找、默认 box/duration/params。
- `canvas2d/`：Canvas2D 模板实现（首期至少 2-3 个：标题入场、数字滚动、进度条）。
- `three/`：Three.js 模板实现（首期至少 1 个：可参数化的 3D 卡片/粒子/旋转徽章）。

模板定义示意：

```ts
export interface TimelineTemplateDefinition {
  id: string
  version: number
  label: string
  backend: 'canvas2d' | 'three'
  defaultDuration: number
  defaultBox?: OverlayBox
  params: TimelineTemplateParamDef[]
}
```

## 5. 渲染接入设计

### 5.1 compositor 保持纯净，按缝注入模板渲染器

`drawComposition` 已通过 `pictureOf` / `overlayPictureOf` 解耦帧来源；模板采用同一模式：

```ts
export type TemplateLayerSource = (
  overlay: EditTemplateOverlay,
  local: number,
  duration: number,
) => Picture | null | Promise<Picture | null>
```

- `canvas-compositor.ts` 只增加 `templateOf?` 字段与 template overlay 的 box/opacity 合成逻辑，不 import Three。
- Canvas2D 模板由共享纯函数直接绘制，不需要额外离屏 canvas；Three 模板提供离屏 `Picture`。
- `Picture` 继续使用 `(ctx, x, y, w, h)` 接口，Three 后端在 `draw` 内把 WebGL canvas 画到目标框；
  透明度、box 缩放、z 序与现有 overlay 一致。

### 5.2 三处调用方共用同一契约

| 调用方 | 注入的 templateOf |
|---|---|
| `EditSurface` / `PreviewStage` | 模板注册表（Canvas2D + Three 后端；Three 首次使用时懒创建并缓存） |
| `edit-export-page.ts` | 同上，按帧调用、结束后统一 dispose；复用 canvas，`await videoSource.add` 前确保已绘制 |
| `timeline-runtime.js` | 内置 Canvas2D 实现；文档含 Three 模板时按需加载 `timeline-three.js` 并复用同一实现 |

### 5.3 运行时包拆分

- `timeline-runtime.js`：保留现有音频/2D 合成，新增 Canvas2D 模板与 Three 加载器，保持约 70-100KB 级别。
- `timeline-three.js`：仅包含 Three.js 与 Three 模板实现，独立经典脚本；`timeline-runtime.js` 检测到文档存在
  `backend === 'three'` 的模板时，按页面相对地址加载并等待 ready。
- bundle 布局与 `create` / `preview` 同步：需要复制 `timeline-three.js`；`timeline-origin.ts` 与 hub `/api/html`
  已按目录服务任意文件，无需新路由。
- `runtime-bundle.test.ts` 增加两包存在性、无 `eval`、以及“无 Three 模板不加载 Three 包”的断言。

## 6. 编辑器与 Agent

### 6.1 面板

- 左栏「图形」或新增「动画」入口列出模板目录；点击在播放头处插入（`for` 取模板默认时长）。
- 选中 template overlay 时，右栏检查器按参数 schema 渲染表单；任何改动走现有 `updateOverlay` 撤销栈。
- `PreviewStage` 复用现有 overlay 命中测试与拖动/缩放 box 逻辑；模板内部 3D 交互不在首期范围。
- 左/右栏切换、时间线 clip/overlay 拖动、切分、删除、波纹删除对 template overlay 与 media overlay 同构。

### 6.2 timeline_tool

- `add_overlay` 支持 `kind: "template"` 或 `templateId` + `params`；未知模板、未知参数、类型错误明确报错。
- `update_overlay` 支持局部 patch `params`（按 key 合并）与时间窗/box 修改。
- `vocabulary` 输出模板 ids 与参数 schema；`state` 摘要显示模板名与参数摘要。
- `apply` 与源码读写继续走 `compileTimelineSource` / `printTimelineSource`。
- 现有文字模板（`TEXT_TEMPLATES`）保持原样，不与动画模板混用命名。

## 7. 实施阶段

### 阶段 0：数据模型与源格式

1. 定义模板参数 schema、模板注册表类型与 `EditTemplateOverlay`。
2. 扩展 `normalizeDocument`、`itemFitsTrack`、`addOverlay` / `updateOverlay` / `removeOverlay`。
3. 扩展 `source.ts` tokenizer/compile/print/issue 校验；更新 `docs/design/timeline-source-v1.md`。
4. 增加 roundtrip 测试：所有参数类型、seed、缺省值、非法参数、版本缺失。

验收：`compileTimelineSource(printTimelineSource(doc))` 对含 template overlay 的文档完全一致；非法模板参数在
`timeline_tool check` 中有明确 error code、hint 和 example。

### 阶段 1：Canvas2D 模板纵向切片

1. 在 `packages/shared/src/timeline/templates/canvas2d/` 实现 2 个确定性模板。
2. `drawComposition` 增加 `templateOf` 缝并绘制 template overlay。
3. `PreviewStage`、`edit-export-page.ts`、`timeline-runtime.js` 接入同一 Canvas2D 实现。
4. 检查器按 schema 生成参数表单；图形面板可插入模板。

验收：同一时间点预览与导出帧像素一致；移动/裁剪/切分等价；runtime 无需加载 Three 包。

### 阶段 2：Three.js 模板后端与按需加载

1. 新增 `timeline-three.js` 构建入口（复用 esbuild 命令与 `electron-build` 资产复制）。
2. 实现 Three 模板 registry：按 overlay id 缓存 `WebGLRenderer` / scene / 纹理；`renderFrame(local)`；
   时间到后释放；处理 `webglcontextlost`。
3. `timeline-runtime.js` 增加按需加载逻辑；`PreviewStage` 与 export page 懒加载 Three 模块。
4. 实现 1 个 Three 模板并接入检查器参数。

验收：含 Three 模板的文档在桌面预览、应用内浏览器 runtime、导出 MP4 三处画面一致；不含 Three 模板的文档
runtime 体积不增加；软件渲染回退可运行；上下文丢失后可重建。

### 阶段 3：工具、导出与保真

1. `timeline_tool` 的 add/update/vocabulary/state 支持模板。
2. `fcpxml` / `jianying` 将 template overlay 归为 opaque，fidelity 报告明确“需烘焙”。
3. snapshot / storyboard / poster 支持模板渲染。
4. 失败降级：模板缺失或渲染失败时输出占位提示，不黑屏中断导出。

验收：agent 可创建与修改模板；剪映/FCPXML 导出 fidelity 报告正确；缺模板文件可诊断。

### 阶段 4：模板完善与性能

1. 补充模板库与参数预设；评估纹理/视频素材参数与 CORS。
2. 导出性能优化：按帧复用 canvas、避免每帧重建 renderer、合理批量等待、1080p/4K 基准记录。
3. 打包体积检查纳入 CI（`timeline-runtime.js` 与 `timeline-three.js` 大小阈值）。

## 8. 关键文件清单

- 数据模型：`packages/shared/src/timeline/document.ts`
- 源格式：`packages/shared/src/timeline/source.ts`
- Overlay：`packages/shared/src/timeline/overlay.ts`
- 合成器：`packages/shared/src/timeline/canvas-compositor.ts`
- 模板注册表与实现：新建 `packages/shared/src/timeline/templates/`
- 浏览器 runtime：`packages/shared/src/timeline/runtime/index.ts`、`runtime/timeline-runtime.js`
- 运行时构建：`scripts/electron-build-*` / 文档中记录的 esbuild 命令
- 面板预览：`apps/electron/src/renderer/components/edit/EditSurface.tsx`、`preview/stage.tsx`
- 导出页：`apps/electron/src/main/edit-export-page.ts`
- Agent 工具：`packages/session-tools-core/src/handlers/timeline.ts`、`tool-defs.ts`
- NLE 保真：`packages/shared/src/timeline/fcpxml.ts`、`jianying.ts`、`fidelity.ts`
- 测试：`packages/shared/src/timeline/__tests__/`、`packages/session-tools-core/src/handlers/__tests__/timeline.test.ts`

## 9. 测试与回归

- `source.test.ts`：template 元素全字段 roundtrip、参数类型校验、未知模板/参数/属性错误。
- `document.test.ts`：模板 overlay 的增删改、轨道约束、缺省参数归一化、版本迁移。
- 渲染一致性：同一时间点/同一参数在 Canvas2D/Three 合成后像素哈希稳定；移动/裁剪/切分等价。
- 导出集成：真实 MediaBunny 编码后解码回读，断言模板图层和 2D 边线均存在（沿用本次验证方法）。
- `runtime-bundle.test.ts`：两包存在、无 `eval`/`new Function`、无 Three 模板时不加载大包。
- 手动验证：桌面窗口、应用内浏览器（craft-local / file）、WebUI（hub `/api/html`）三处预览一致。

## 10. 风险与对策

| 风险 | 对策 |
|---|---|
| Three 包体积过大 | 拆 `timeline-three.js` 按需加载；限制导入面（只引入用到的 Three 模块）；CI 体积阈值 |
| 预览与导出不一致 | 共用 template 实现与 `Picture` 接口；导出页与预览快照共用像素回归测试 |
| WebGL 上下文丢失 / 无 GPU | 监听 `webglcontextlost` 并重建；已验证软件渲染回退；失败时显示占位并继续导出 |
| 纹理跨域 / tainted canvas | 三类来源继续统一走 `timelineMediaUrl` + media allowlist（CORS 响应头）；禁止任意 file 纹理 |
| 长导出性能 | 复用 canvas 与 renderer；逐帧 `await add` 背压；按需释放纹理/sample |
| 用户脚本安全 | TLML 只存模板 ID + 参数；模板实现只来自内置打包代码，不接受用户 JS/HTML |
| 不可复现（模板升级） | overlay 记录 `templateVersion`；模板按版本保留渲染实现或提供迁移 |

## 11. 待确认决策

1. 模板目录首期内置数量与具体视觉清单。
2. `EditOverlay.kind` 最终命名使用 `template` 还是 `motion`（本文按 `template` 描述）。
3. Three 模板首期是否需要 `asset` 类型参数（图片/视频贴图），还是只做纯程序化场景。
4. 是否允许用户在后续版本用沙箱化插件方式作者自定义模板；本计划首期明确禁止。
