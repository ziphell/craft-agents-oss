# NLE 绿幕抠像（色键）— 闭环已补齐，待真实素材验收与产品拍板

**状态：Agent 入口、面板入口、渲染、测试、文档闭环已补齐（2026-12-25，改动在工作区未提交）。** 剩余：真实素材画质验收、4K/性能门槛拍板、剪映导出策略。

## 为什么值得做（主因：AI agent 合成）

对普通剪辑用户，色键属于第二梯队；但在 AI agent 工作台里它是一块**基础件**：

- 图像/视频生成模型很难稳定产出带 alpha 的素材，却擅长生成"纯色绿幕背景的主体"。生成绿幕素材 → `<key>` 抠掉 → 叠到下层画面或动效模板上，是 agent 可编程、可重复获得"透明前景"的现实路径。
- 典型链路：agent 生成"人物/产品/物体在纯 #00ff00 背景前"的图或视频 → 放上层 clip 写 `<key>` → 叠在下层录屏/模板/背景上；也可把抠好的画面当"透明 PNG"沉淀进资产库复用。
- 生成侧要配合约定：提示词要求纯色、单一、无渐变、无背景投影、主体边缘尽量不泛绿；模型常留背景噪点/阴影 → similarity 留余量、softness 处理软边、spill 抑制绿边。（约定已写进 `timeline_tool` 的 help 文本。）
- 因为消费者是 agent，入口优先级反转：`timeline_tool` 工具接入 + 生成提示词约定 + 导出吞吐/自动化测试 > 面板 UI 与吸管取色（人只在要微调时才需要面板）。

## 结论（已验证）

- **符合 TLML 先验**：抠像是 clip 的一个 look 字段，放进 `<effect>`（与 `<region>` 同级），走现有封闭词表 + compile/normalize/print 无损往返；渲染直接落在 `drawComposition` 的 clip layer 分支，与蒙版、区域模糊同一处，不需要第二条颜色管线。
- **HTML preview 能表达**：`index.tlml.html` 不靠 DOM/CSS 画画面，runtime 读 `<script type="text/tlml">` 编译后用同一个 `drawComposition` 画到 canvas；只要重建 `timeline-runtime.js`（预览打开时 `PLAYER_URL` 会把新 runtime 覆盖写到 bundle 旁），预览/快照/导出自动一致，不需要在 HTML/CSS 里另写表达。
- CSS/canvas 没有原生色键滤镜，实现是在 clip 图层上做一次像素遍历（`getImageData` → YCbCr 色度距离 → alpha/溢色 → `putImageData`）。

## TLML 语法

```html
<clip id="fg" src="assets/screen.mp4" for="4s">
  <effect>
    <key color="#00c040" similarity="0.25" softness="0.1" spill="0.5"/>
  </effect>
</clip>
```

| 属性 | 含义 | 默认 |
| --- | --- | --- |
| `color`（必填） | 屏幕色，`#rrggbb` 或 `#rgb`，归一化为小写 `#rrggbb` | — |
| `similarity`（0–1） | 色度平面 128 单位刻度上，距屏幕色多近算背景（色度距离 ≤ 该值则 alpha=0） | 0.25 |
| `softness`（0–1） | 阈值之外的软边宽度，alpha 从 0 线性过渡到 1 | 0.1 |
| `spill`（0–1） | 溢色抑制强度：把保留像素里接近屏幕色的色度向亮度方向拉回 | 0.5 |

校验：`<key>` 只能放在 `<effect>` 内；缺 `color` 报 `key-color-required`，色值非法报 `bad-key-color`，位置不对报 `key-outside-effect`；数值越界/非数按现有 `numAttr` 规则报错。`<effect>` 下只有 `<key>` 没有调色参数时同样构成 effect。

## 工具入口（`timeline_tool`）

- `apply set_effect` 支持 `key: { color, similarity?, softness?, spill? }` 与 `clearKey: true`：
  - `key` 缺省的数值沿用该 clip 已有的 key（没有则用默认值），`color` 在没有既有 key 时必填；`key` 与 `clearKey` 不可同时给。
  - 只改 key（或只改 regions / 只清除其中之一）保留其余 look（调色、preset、另一个）；命名 grade 数值或 preset 仍按原语义替换 look，但会保留未点名的 regions/key。
  - 报错：`set_effect.key` 非对象、`set_effect.key.color` 非法、`set_effect.key.similarity|softness|spill` 超出 0..1。
- `commands.ts` 的 `set_effect` 目录新增 `key`、`clearKey` 字段；`vocabulary` 输出 `chromaKey.defaults`；`state` 摘要显示 `+key`；help/提示词补 `key` 说明、示例与绿幕生成提示词约定。

## 面板入口（NLE「效果」tab）

- 抠像区：开启/关闭、绿幕/蓝幕预设、原生取色器、**预览画面吸管取色**（点「取色」后在预览画布上点击采样该像素色）、相似度/边缘/去溢色三条滑杆、当前色值显示。
- 调色 preset 重置、滑杆编辑、区域模糊编辑都会保留 key；反之亦然。
- 新增 i18n 键：`edit.chromaKey*`、`edit.chromaSimilarity/Softness/Spill`（en、zh-Hans）。

## 文件清单

- `packages/shared/src/timeline/keying.ts`（新）：`ChromaKey`、`normalizeChromaKey`、`resolveChromaKey`、`chromaKeyPixels`（纯像素函数）、`applyChromaKey(ctx: PixelContext, …)`（结构化 context 类型，Node 侧无 DOM lib 也可导入；context 无 `getImageData` 时跳过，兼容黄金测试假画布）。
  - 算法：整数 BT.601 求 Y/Cb/Cr，色度平面距离 `/128`；≤ `similarity` 透明，`similarity..similarity+softness` 线性软边并乘原 alpha；保留像素在 `outer + 0.4` 范围内按 `spill` 把 Cb/Cr 向亮度缩放（全局去饱和式 despill）。
- `packages/shared/src/timeline/effects.ts`：`ClipEffect.key`；`normalizeEffect` 归一化。
- `packages/shared/src/timeline/source.ts`：词表解析/编译/打印 `<key>`，头部词汇注释。
- `packages/shared/src/timeline/canvas-compositor.ts`：`drawClip` 的 layer 分支条件加入 key，顺序 `paint → applyChromaKey → applyRegions → applyMasks → 合成回帧`；scratch layer context 用 `{ willReadFrequently: true }` 创建（避免首次 `getImageData` 后 Chromium 迁移画布并告警）。预览（NLE stage、runtime 页）、snapshot、导出（export-core）共用此路径。
- `packages/shared/src/timeline/commands.ts`：`set_effect` 目录新增 `key`/`clearKey`。
- `packages/shared/src/timeline/runtime/timeline-runtime.js`：已重建（504.2kb，预算内）。
- `packages/shared/package.json`：exports 新增 `./timeline/keying`。
- `packages/session-tools-core/src/handlers/timeline.ts`：`set_effect` 的 key 逻辑、help/提示词、`state`、`vocabulary`。
- `apps/electron/src/renderer/components/edit/EditSurface.tsx`：效果 tab 抠像区与 handlers；调色/区域编辑保留 key。
- `apps/electron/src/renderer/components/edit/preview/stage.tsx`：吸管取色（`pickingColor` / `onPickColor`）。
- `packages/shared/src/i18n/locales/{en,zh-Hans}.json`：抠像词条。
- 测试：`packages/shared/src/timeline/__tests__/keying.test.ts`（15 例：像素、边缘解混、定向 despill、透明像素清零、归一化、往返、报错、画布包装）；`keying-compositor.test.ts`（新，2 例：软件画布跑 `drawComposition` 全路径，断言绿幕被抠成底色、主体保留、无 key 对照组画原色）；`export-job.test.ts` 新增 1 例断言 `effect.key` 随导出计划传递；`packages/session-tools-core/src/handlers/__tests__/timeline.test.ts` 新增 2 个 chroma key 用例。
- 文档：`docs/design/timeline-source-v1.md`（`<key>` 行、bake/保真契约提到 chroma keys）。
- 注意：重建 runtime 时把工作区里他人未提交的 timeline 改动（audio-effects、loudness、peak-limiter 等）一并打进了 bundle；交付前需拆干净或与那批改动一起验收。

## 算法改进（2026-12-25，表情包 demo 暴露的绿边问题）

首版只做色度距离切线 + 全局去饱和 despill，合成表情包源素材时暴露两个缺陷：抗锯齿边缘是"主体深色描边 + 绿幕"的混色，被判成不透明后固化成暗绿边；透明像素只清 alpha 不清 RGB，缩放/转 GIF 时易再渗绿。`keying.ts` 已升级：

- **边缘解混**：靠近切线、色度幅度不超过屏幕色的像素，按其在屏幕色方向上的色度占比降低 alpha，并按 `C = αF + (1-α)B` 反解前景色，混色边缘恢复成主体本色而不是绿边。
- **定向 despill**：只移除色度中指向屏幕色方向的分量（投影 + 余弦加权），橙色/红色/黄色等其它色相投影为负、不受影响；`spill` 控制移除强度。
- **透明像素清 RGB**：被切掉的像素写为 `(0,0,0,0)`，避免非预乘缩放或 GIF 转换把绿色带回边缘。
- **绿幕阴影按色品（chromaticity）判背景**：绿幕上的阴影/暗角/受光不均是屏幕色按亮度缩放，色度大小变了但色品（RGB 比例）不变；仅按色度距离会把较深的阴影判成"远离键色"而残留半透明黑灰影。现在色品与键色接近（容差 `similarity × 0.12`）的像素直接判为背景抠除，无论亮度高低；主体暗部/混色边缘色品不同，不受影响。测试补"任意亮度屏幕色/深阴影全透明，暗中性色与深棕描边保留"。
- 测试补 3 例（边缘解混、定向 despill 保留其它色相、透明黑色）；全量 `packages/shared/src/timeline` 342 通过。

## 验证记录（2026-12-25）

- `bun test packages/shared/src/timeline`：340 通过、0 失败（含 runtime 体积预算）。
- `bun test packages/session-tools-core/src/handlers/__tests__/timeline.test.ts`：162 通过、0 失败。
- `apps/electron` typecheck：通过（Exit 0）。`packages/session-tools-core` 只剩预先存在的 `timeline.test.ts` `hintCuts` 报错；`packages/shared` 只剩预先存在的 `overlay.ts` / `canvas-compositor.test.ts` 报错，均非本次引入。
- **Agent 端到端**（临时 workspace，真实 `handleTimelineTool`）：`create` → `add_clip` → `add_track` → `add_clip` → `set_effect { key: { color: "#00c040", similarity: 0.25, softness: 0.1, spill: 0.5 } }` 全部成功，写出的 `index.tlml.html` 含 `<key color="#00c040" similarity="0.25" softness="0.1" spill="0.5"/>`，`state` 显示 `+key`。把该 bundle 经本地 HTTP 交给真实 Chromium：绿幕角落像素 = `#2040a0`（下层透出）、红圆中心 = `#d02020`（保留），doc 中 `effect.key` 解析正确；1080×1920 预热均值 21.03ms/帧。
- 真实 Chromium（手写 bundle，本地 HTTP 服务，已删）：两轨（下蓝底、上绿幕红圆带 `<key>`），绿幕角落像素 = `#2040a0`（下层透出）、红圆中心 = `#d02020`（保留）；去掉 `<key>` 对照组角落 = `#00c040`。
- 合成器像素回归已入库：`keying-compositor.test.ts` 用软件画布跑 `drawComposition` 全路径（层内 key → 合成回帧），验证抠掉绿幕/保留主体/无 key 对照。
- 性能（1080×1920，Chromium，`willReadFrequently` 之后）：
  - 带抠像预热后均值约 20.5–21ms/帧（样本 14.2–28.7ms）；优化前为 23–27ms。
  - 不含抠像的对照 0.26ms/帧（仅异步记录指令，真实光栅化另算）。
  - 拆解（隔离基准）：`getImageData` 5.2ms + JS 遍历 5.4ms + `putImageData` 0.9ms ≈ 11.5ms，其余为强制同步光栅化/回读开销。
  - 结论：1080p30 预览可用但余量小；4K 约 4 倍像素不可实时，导出每帧多约 20ms。
- **仍为手测/静态确认的范围**：Electron 面板上的点击流转（滑杆、吸管取色）未自动跑；真实视频编码导出的成片未跑，导出侧由 `export-job` 携带 key 单测 + 与预览共用的合成器像素单测覆盖。
- **vivat 同步（2026-12-25）**：vivat（Go + WebUI NLE）已同步 TLML `<key>`、`set_effect key/clearKey`、`commands.json`/skill 文档、`web/src/nle/timeline/{keying.ts,effects.ts,canvas-compositor.ts}`、Inspector 抠像区 + 预览吸管、重建 runtime/snapshot/export 页面 bundle（保留 `/bundle/` 标记）与 WebUI dist；`go test ./internal/timeline` 与 `web npm run build` 通过。实测 1080×1920 绿幕红圆叠蓝底：`timeline snapshot` 角落 `#1f409f`、中心 `#d02020`；runtime 页同像素（预热约 19.5ms/帧）；导出 0.3s webm 解码同像素。

## 产品化：表情包描边 + 透明导出（2026-12-25）

目标：把"绿幕生成 → 抠像 → 白描边 → 透明 PNG/GIF"从原型脚本做成编辑器能力（Craft 与 vivat 双端一致）。

### 描边 `<outline>`（clip 的 look 之一，与 key/regions 同级）

- TLML：`<effect>` 内新增 `<outline color="#ffffff" width="8"/>`（`color` 可选，`#rrggbb`/`#rgb`，默认 `#ffffff`；`width` 为合成像素 0–200，默认 8，0 等同于不描边）。校验：`outline-outside-effect`、`bad-outline-color`、width 由 `numAttr` 报 `out-of-range`；只有 `<outline>` 也构成 effect。
- 算法（`packages/shared/src/timeline/outline.ts`）：对 clip 图层 alpha 掩膜（alpha≥0.5 为主体）做精确欧氏距离变换（Felzenszwalb 1D 下包络逐行+逐列，仅处理主体包围盒外扩 `ceil(width)+1` 的区域），描边 alpha = `clamp(width + 0.5 - dist, 0, 1)`；原图按直通 alpha 叠在描边之上（柔边保留自身颜色），完全不透明的内部像素不变。合成顺序：`paint → key → outline → regions → masks`，即先抠掉绿幕，再沿剩余主体描边。
- 工具：`set_effect` 支持 `outline: { color?, width? }` 与 `clearOutline: true`，与调色/key/regions 互相保留（缺省字段沿用既有 outline）；`commands.ts`、`vocabulary`（`outline.defaults`/`maxWidth`）、`state`（`+outline`）、help/示例同步；报错：`set_effect.outline` 非对象、`outline.color` 非法、`outline.width` 越界、`outline`/`clearOutline` 同给。
- 面板（NLE「效果」tab）：描边区（开启/关闭、白边/黑边/取色器、粗细滑杆 1–200px，实时预览），调色 preset/滑杆、抠像、区域模糊编辑均保留 outline。

### 透明导出

- 合成器：`CompositionFrame.background?: 'black' | 'transparent'`，`transparent` 时 `clearRect` 而非铺黑（画布需 `alpha: true`）；预览/视频导出默认仍为黑底，存量行为不变。
- **透明 PNG 单帧**：`snapshot --transparent`（poster 同）清空背景到 alpha 0 并输出 PNG（保留 8-bit alpha），默认文件名 `.png`，`--out` 给 `.jpg` 报错；工具/快照页/主进程传 `transparent` 标志；vivat 的 `timeline snapshot --transparent`、MCP `transparent`、HTTP `/api/timeline/snapshot` 与 WebUI 高级工具同步（`--save` 会作为 PNG 资产入库，即"透明 PNG 沉淀进资产库"）。
- **透明 GIF 动图**：新增导出容器 `gif`（`export --container gif`，命名 `.gif` 自动识别；`--audio-only` 互斥），共享纯 TS GIF89a 编码器 `packages/shared/src/timeline/gif.ts`：
  - 逐帧用透明底重画同一合成器 → RGBA；
  - 全局调色板：15-bit RGB 直方图（每通道 5 bit，超采样上限 40 万像素）+ median-cut 到 ≤255 色；索引 255 保留透明色；alpha < 128 记透明（GIF 仅 1-bit alpha，运动软边会比预览更硬，前文已知限制）；
  - 帧写全幅、disposal 2（恢复为背景/透明）、循环播放、NETSCAPE2.0 循环扩展；延迟 round(ms/10) 厘秒、最小 2cs；连续完全相同帧合并延迟（静帧只占 1 帧）；
  - 导出页 `export-core.ts` 的 gif 分支在内存中收帧后一次 `sendChunk` 写盘，Electron 隐藏窗口、WebUI 浏览器导出与 vivat 导出页（同一 bundle）共用。
- 预设：新增 `sticker`（表情包 512×512，15fps）与 `sticker-small`（240×240，12fps）；Craft 导出菜单新增「导出表情包 GIF / WebP」子菜单（只列 sticker* 预设，mp4 预设菜单过滤掉它们）；vivat `export_presets.go`/CLI/MCP 同步。
- **透明 WebP 动图 + 静图**（2026-12-25 追加）：
  - 动图：新增导出容器 `webp`（`export --container webp`，`.webp` 自动识别；`--audio-only` 互斥）。浏览器没有动画 WebP 编码器，但画布原生能把单帧编码成 WebP（VP8+ALPH / VP8L）；导出页逐帧透明底合成后 `canvas.toBlob('image/webp', quality)`（质量按 `quality` 档 0.6/0.75/0.86/0.95），再用共享纯 TS 组装器 `packages/shared/src/timeline/webp.ts` 包成动画容器：`VP8X`（animation + alpha）+ `ANIM`（透明背景、循环次数）+ 每帧 `ANMF`（全幅、blending 关闭使透明像素覆盖上一帧、帧时长毫秒），并丢弃逐帧 ICC/EXIF/XMP（Chromium 每帧默认带 456 字节 ICCP，会显著增大体积）。连续完全相同帧合并延迟（与 GIF 相同）。
  - 静图：`snapshot --format jpeg|png|webp`（`--transparent --format webp` 输出 8-bit alpha 的紧凑静图；`--transparent --format jpeg` 报错；缺省跟随 `--transparent`：PNG 否则 JPEG），默认扩展名按格式 `.jpg/.png/.webp`，`--format png|webp` 时 `--out` 给 `.jpg` 报错。Craft 快照页按 `format` 选择 `toDataURL('image/webp', 0.92)` / `image/png` / `image/jpeg`；vivat CLI/MCP/HTTP/WebUI 高级工具同步。
  - 菜单：Craft 导出菜单新增「导出表情包 WebP」子菜单；vivat WebUI 导出容器增加 `webp`、快照增加格式下拉。
- **透明 WebM 视频（VP9/VP8 alpha，视频抠像叠加素材）**（2026-12-25 追加）：
  - `export --container webm --transparent`（CLI `--transparent`、MCP `transparent`、HTTP `/api/timeline/export`、WebUI 高级工具透明复选框、Craft 导出菜单「导出透明视频」；`project export` 同步）。仅 WebM 支持 alpha：`--transparent` 配 mp4/mp3 直接报错（MP4 无 alpha 通道）；gif/webp 本身透明，无需该开关。
  - 实现：导出画布改 `alpha: true`、首帧 `clearRect`、每帧 `drawComposition({ background: 'transparent' })`；透明白名单只保留 `vp9`/`vp8`；`CanvasSource(canvas, { codec, quality, alpha: 'keep' })` 交由 MediaBunny 处理——它用第二个并行 VideoEncoder 单独编码 alpha 灰度画面，按 WebM 标准写入 VP9 BlockAdditional side data（`AlphaMode=1`），**不新增任何依赖**（Chromium 自身 WebCodecs `alpha:'keep'` 返回不支持，这条路绕开了它）。音轨、位率/质量档、时长、fps、range 均照旧，音轨与透明视频一起封装。
  - 读入复用：透明 WebM 可再作为上层 clip 放回时间线（MediaBunny 读 `canBeTransparent` 与 alpha），下层画面透过透明区域；已在 vivat 真机端到端验证。
- 不支持：APNG 暂未提供（Discord 贴纸需要时再做）；透明 MP4 不存在标准 alpha 通道（保持不支持）。

### 文件清单（craft）

- 新增：`packages/shared/src/timeline/outline.ts`、`packages/shared/src/timeline/gif.ts`、`packages/shared/src/timeline/webp.ts`、`packages/shared/src/timeline/__tests__/outline.test.ts`、`__tests__/gif.test.ts`、`__tests__/webp.test.ts`。
- 修改：`effects.ts`（`ClipEffect.outline`）、`source.ts`（`<outline>` 解析/编译/打印/词表）、`canvas-compositor.ts`（描边 + `background`）、`commands.ts`（set_effect 字段）、`snapshot.ts`（`format`）、`export-host.ts`（容器 `gif`、`webp`、`transparent`）、`export-presets.ts`（sticker 预设）、`packages/shared/package.json`（exports `./timeline/outline`、`./timeline/gif`、`./timeline/webp`）、`packages/session-tools-core/src/handlers/timeline.ts`（set_effect outline、snapshot `--transparent`/`--format`、export gif/webp/`--transparent` webm、help/vocab/state）、`apps/electron/src/main/edit-snapshot-page.ts`（透明 + 格式）、`edit-snapshot.ts`、`edit-export.ts`（透明 WebM 透传）、`edit-export-jobs.ts`、`apps/electron/src/renderer/components/edit/export-core.ts`（gif/webp 分支 + 非透明/透明 WebM 画布与 `alpha:'keep'`）、`browser-export-target.ts`、`export-tasks.tsx`、`preload/bootstrap.ts`、`EditSurface.tsx`（描边区、导出表情包 GIF/WebP 菜单、导出透明视频菜单、保留 outline）、`i18n/locales/{en,zh-Hans}.json`、`docs/design/timeline-source-v1.md`、`docs/pending/nle-chroma-key.md`、重建 `runtime/timeline-runtime.js` 与 `apps/electron/dist/edit-{export,snapshot,audio}-page.js`。
- 测试补充：`keying-compositor.test.ts` 增加透明底与描边合成器像素用例；`session-tools-core` timeline 测试增加 outline 设置/更新/清除/校验、snapshot `--transparent`/`--format webp`、export `--container gif`/`webp`/`webm --transparent` 用例；`webp.test.ts` 校验动画 WebP 容器结构。

### vivat 同步

- Go：`internal/timeline/keying.go`（outline 常量/normalize）、`tlml.go`（`<outline>` 解析/打印）、`ops_extra.go`（set_effect outline/clearOutline）、`data/commands.json`、`export.go`（gif mime/校验/audio-only 互斥）、`export_presets.go`（sticker 预设）、`snapshot.go`（`Transparent` → job）、`overlay`（无）；`internal/cli/timeline.go`（`--transparent`、`--container gif`、`.gif` 自动识别）、`internal/cli/project_export.go`、`internal/cli/project.go`、`internal/mcp/timeline.go`、`internal/mcp/project_export.go`、`internal/toolbox/toolbox.go`（容器 enum/transparent/preset 文案）、`internal/server/timeline_api.go`、`internal/skill/skill.go`。
- Web：`web/src/nle/timeline/{outline.ts,effects.ts,canvas-compositor.ts}`（同步 Craft）、`Inspector.tsx`（Outline 区块）、`AdvancedTimelineTools.tsx`（snapshot 透明 + 格式下拉、导出 gif/webp）、`UPSTREAM.md`；重建 `internal/webui/dist`（WebP 追加后为 `index-DhMYwlPW.js`）。
- 页面：`internal/timeline/pages/{timeline-runtime.js,timeline-export-page.js,timeline-snapshot-page.js}` 从 Craft 重建物同步并保留 `/bundle/` 标记（WebP 追加后重新同步 export/snapshot 两页）。
- 测试：`internal/timeline/outline_test.go`（TLML 往返/缺省/报错、set_effect outline/clearOutline/校验）；`export_presets_test.go` 预设数 5→7；CHANGELOG 同步。
- WebP 追加同步：Go `export.go`（webp mime/校验/audio-only 互斥）、`snapshot.go`（`Format` 校验与 job）、`internal/cli/timeline.go`（`--format`、`--container webp`、`.webp` 自动识别）、`project_export.go`、`project.go`、`internal/mcp/{timeline,project_export}.go`、`internal/server/timeline_api.go`、`internal/toolbox/toolbox.go`、`internal/skill/skill.go`。
- 透明 WebM 追加同步：Go `export.go`（`Transparent` 字段、仅 webm 校验、job 透传）、`internal/cli/{timeline,project_export,project}.go`（`--transparent`，含 background 转发与校验）、`internal/mcp/{timeline,project_export}.go`（`transparent` 参数/转发）、`internal/server/timeline_api.go`（export body `transparent`）、`internal/toolbox/toolbox.go`；WebUI `AdvancedTimelineTools.tsx`（导出透明复选框）；重建 WebUI dist（`index-DYNBSCVC.js`）；重新同步 `timeline-export-page.js`（保留 `/bundle/` 标记）。

### 验证（2026-12-25）

- craft：`bun test packages/shared/src/timeline` 全绿（含 outline/gif/合成器新用例）；`bun test packages/session-tools-core/src/handlers/__tests__/timeline.test.ts` 166 通过；`apps/electron` typecheck Exit 0；`packages/shared` / `packages/session-tools-core` 仅余存量报错（overlay.ts、canvas-compositor.test.ts、overlay-animation.test.ts、render-golden.test.ts、timeline.test.ts hintCuts）。
- vivat：`go test ./internal/timeline/...` 通过；`go build ./...` 通过；`cd web && npm run build` 通过。
- vivat 端到端（临时 VIVAT_HOME + 系统 Chromium，Craft 构建的 snapshot/export 页面 + 新 runtime bundle）：
  - 256×256 绿幕猫图 + `<key color="#00b050" similarity="0.3"/>` + `<outline color="#ffffff" width="6"/>`：`timeline check` 通过；`timeline snapshot --transparent` 输出 256×256 PNG（26.5KB），四角 `rgba(0,0,0,0)`、中心主体不透明、1159 个半透明边缘像素、白色描边 5694 像素。
  - `timeline export --container gif --width 256 --height 256 --fps 15`：输出 256×256 `image/gif`（静帧去重为 1 帧 400ms；加两帧关键帧位移动画后为 6 帧、每帧 70ms、loop=0，首帧/末帧四角透明、主体与白描边随动）。
- WebP 端到端（vivat 临时 VIVAT_HOME + 系统 Chromium + Craft 构建页面）：
  - `timeline snapshot --transparent --format webp`：256×256 `image/webp` 7.5KB；libwebp（sharp）解码四角 `rgba(0,0,0,0)`、中心主体不透明、747 个半透明边缘像素（8-bit alpha 保留）、白描边存在；`--format webp --out bad.jpg` 按预期报错。
  - `timeline export --container webp`（256×256 15fps 0.4s，带位移动画）：`image/webp` 36.6KB；sharp 解码 6 帧、每帧 67ms、loop=0、hasAlpha=true，首/末帧主体位移且四角透明、半透明像素 747→819；Chromium `ImageDecoder` 识别为 animated、frameCount=6、repetitionCount=Infinity、每帧 67000µs。同画面 6 帧 GIF 27.5KB（纯色扁平图 GIF 更小；WebP 优势在 8-bit alpha 平滑与渐变/照片画面更小）。
- 表情包 demo 追加 WebP：`sticker-still.webp`（512×512 15.8KB，alpha）、`sticker.webp`（256×256 20 帧@20fps loop=0 119.6KB，861 个半透明边缘像素），仍由产品 `chromaKeyPixels → outlinePixels → encodeAnimatedWebp`（临时脚本中单帧 WebP 用 sharp 编码）。
- 透明 WebM 端到端（vivat 临时 VIVAT_HOME + 系统 Chromium + Craft 构建导出页）：
  - 前提探针（Electron 45.7.0 / Chromium 156 与 Chrome 159 各跑一次，64×64 移动红块透明画布）：MediaBunny `CanvasSource(alpha:'keep')` 两者均产出 1432B WebM；`ffprobe` 为 vp9 + `alpha_mode=1`；`ffmpeg -c:v libvpx-vp9` 解 10 帧 RGBA，透明处 `(0,0,0,0)`、红块不透明；MediaBunny 回读 `canBeTransparent=true`、样本画布保留 alpha；`<video>` drawImage 同样保留 alpha。Chromium WebCodecs 原生 `alpha:'keep'` 报不支持，由 MediaBunny 双编码器方案完成。
  - 产品链路：256×256 15fps 0.4s 时间线（绿幕猫抠像+描边+关键帧位移 + 440Hz 音轨）→ `timeline export --container webm --transparent` 产出 20.3KB：`ffprobe` 为 vp9（`alpha_mode=1`）+ opus；ffmpeg 解码 6 帧，四角透明（个别角 alpha=1 为有损 alpha 残留），主体不透明，6 帧合计半透明边缘 25580 像素；音轨 `volumedetect` mean −13.0dB / max −8.6dB（声音保留）。`--container mp4 --transparent` 按预期报错。
  - 回读叠加：第二时间线（下蓝底 `#2040a0` + 上 `transparent.webm`）在 0.05s / 0.30s 快照：四角透出蓝底 `(31,64,159)`（JPEG 快照轻微色偏），中心为猫脸颜色；蓝色像素 49408→46800、主体像素 16128→18736，随上方位移变化 → 导出的透明 WebM 可直接作为上层素材叠加回时间线。
- craft 侧导出/快照页面由 vivat 同源 Chromium 验证（同一 bundle，仅素材根标记不同）；Electron 面板点击流转（描边滑杆、导出表情包子菜单）仍为静态/类型检查覆盖；Electron 主进程导出链路复用同一份页面与 MediaBunny 路径，编码能力已由 Electron 探针覆盖。
- 表情包 demo 已用产品模块重建（`demo/sticker-key-outline/`：`source-green.png`、`source-green-anim.png`、`sticker.png` 512×512 透明 PNG、`sticker.gif` 256×256 20 帧@20fps 108KB 循环透明 GIF、`animation-frames.png` 8 帧联系表、`preview.png`）：同一条 `chromaKeyPixels → outlinePixels → encodeGif` 管线（临时脚本，仅帧绘制用 SVG+sharp），白描边在透明底上干净贴边。

## 审查修复（2026-12-25，第一轮）

按「抠像链路总体审查」的第一轮清单修复（Craft 与 vivat 同步）：

1. **混合模式（blend）修复**：`paintComposition` 的 layer 分支原先在透明 scratch 上通过 `drawPicture` 应用 `blendMode`（对空底等价 source-over，混合丢失），再以 `source-over` 合成回帧。现在进层绘制强制 `source-over`（`drawPicture(..., blend=false)`），合成 layer 时使用 `blendModeOperation(clip.blendMode)`；`render-golden` 摘要随之更新（`161c543a…`）。`keying-compositor.test.ts` 增加 `key + blendMode: multiply` 用例（红主体乘黑底应变黑）。
2. **快照格式与扩展名一致性**：`snapshot` 在未显式给 `--format` 时按 `--out` 扩展名推断（`.png`→PNG、`.webp`→WebP、`.jpg/.jpeg`→JPEG）；显式 `--format` 与已知图片扩展名冲突直接报错（`--transparent --out a.jpg`、`--format webp --out a.png` 等）；`--transparent` 仍要求 PNG/WebP。Craft handler 与 vivat CLI 同步，测试补推断/冲突用例。
3. **抠像 + 描边合并读写**：合成器 layer 分支改用 `applyLayerLooks`，一次 `getImageData` 内依次执行 `chromaKeyPixels → outlinePixels` 再一次 `putImageData`，常见「key + 描边」每帧少一次全画布回读+写回。
4. **抠像像素遍历优化**：`chromaKeyPixels(data, resolved, width?, height?)` 新增可选尺寸：先扫 alpha 求非透明包围盒只处理盒内（对清空后的小区域与旧实现基本持平；全屏素材无额外损失），并把纯屏幕像素的平方色度距离提前裁切（跳过阴影 RGB 比例除法与 `sqrt`），`sqrt` 只在软边/边缘污染判断时计算；`magnitude` 限制改为平方比较。手测（Bun，1080×1920）：全屏纯绿 15.9ms → 12.1ms（含约 2.8ms 包围盒扫描）；1080p 中 512×512 贴纸区域旧 ~3.4–10ms / 新 ~4.3–7.3ms（含扫描，净基本持平；主要收益来自第 3 项合并回读）。`applyChromaKey` 传入 `width/height`。
5. **GIF/WebP 内存上限**：`export-core.ts` 新增 `assertAnimatedBudget`（≤600 帧且帧数×像素 ≤4000 万，约 160MB RGBA），超限给出明确提示并建议缩短范围或导出 WebM/MP4；WebP 去重只保留上一帧 RGBA（`webpLastPixels`），不再把每帧 `pixels` 留在帧数组里。
6. 重新同步：vivat `web/src/nle/timeline/{keying.ts,canvas-compositor.ts}`，重建 Craft `timeline-runtime.js` 与 `edit-{export,snapshot,audio}-page.js` 并同步到 vivat `internal/timeline/pages/`（保留 `/bundle/` 标记）；vivat WebUI dist 重建为 `index-CQXSiQ3y.js`；`UPSTREAM.md` 无需新增文件。
7. 本轮验证：Craft `bun test packages/shared/src/timeline` 366 通过（含新 blend/合并 pass 用例与更新后的 golden digest）、session timeline 167 通过、electron typecheck 通过；vivat `go test ./internal/cli ./internal/timeline`（相关用例）通过、`go build ./...` 通过、`web npm run build` 通过。

## 审查修复（第二轮：按标准 NLE 语义）

按标准 NLE 的处理顺序修正调色/模糊与抠像的耦合，并收紧语义：

1. **顺序改为 `paint(原色) → key → grade → outline → regions → masks`**（仅当 clip 同时有 key 与调色时启用后置调色；无 key 仍走原来的绘制期 filter 快路径）：
   - 抠像先看源素材颜色（色度切线、边缘解混、despill 的键色假设不再被调色偏移）；
   - 调色/模糊作用在抠像后的图层上，blur 不再把绿幕色提前糊进主体边缘；
   - 描边在调色之后，白边保持自身颜色（不被 brightness/saturation 染色），并贴合调色后的轮廓；
   - 实现：`drawPicture(..., grade=false)` 跳过绘制期 filter，先 key，再用 scratch 的 mask 画布做一层带 filter 的 copy（`applyLayerGrade`），再 outline；无 key 的 outline/grade 组合仍只做一次像素回读。
   - 真机验证（vivat Chromium，128×128：`brightness=0.75 saturation=1.15 blur=1.5` + key + 白描边 4px，透明 PNG 快照）：四角 alpha=0；主体中心 `(194,169,136)`（原 `(255,240,209)` × 0.75 且提饱和）；白色描边仍为 255 左右（334 个纯白像素）；604 个模糊半透明边缘里仅 1 个绿色偏置 >30（无绿边光晕）。
2. **`--transparent` 语义收紧**：仅 WebM 接受该开关；`--container gif|webp --transparent` 直接报错（它们本身透明，提示去掉开关）；MP4/MP3 仍报无 alpha 通道。Craft handler / export-core、vivat CLI（`timeline export`、`project export`）、MCP（`vivat_timeline`、`vivat_project`）、Go `export.go` 同步。
3. **layer 降级不再静默**：宿主无法分配 scratch 画布（或 mask 失败退回）时 `console.warn` 一次，说明像素效果被跳过；正常浏览器宿主不会触发。
4. 描边宽度保持"合成像素"语义（不随 clip transform 缩放），与文档一致，作为表情包边框的既定设计保留（标准 NLE 的 layer-space 描边也可行，如需随缩放再单独改）。
5. 重新同步：vivat `web/src/nle/timeline/canvas-compositor.ts`、重建 Craft runtime 与 export/snapshot/audio 页面并同步 vivat pages（保留 `/bundle/` 标记）；WebUI dist 重建为 `index-oBYjwBS0.js`。
6. 本轮验证：Craft `shared/src/timeline` 366 通过、session timeline 167 通过、electron typecheck 通过；vivat `go test ./internal/{timeline,cli,mcp}` 相关用例通过、`go build ./...` 通过、`web npm run build` 通过。

## 仍未做（待拍板 / 后续）

1. **真实素材画质验收**：用 AI 生成的绿幕素材与真实绿幕素材（头发、半透明、阴影、受光不均、肤色反光）定质量门槛并调参；当前无边缘收缩、无方向性 despill、无去噪。
2. **性能余量**：只对 clip 包围盒做像素处理尚未做；若目标包含 4K 实时，需评估 WebGL/worker，纯 canvas 2D 像素遍历不现实。
3. **浏览器级自动化回归**：本次真实 Chromium 验证仍是一次性手测；需固化到仓库（覆盖 runtime 页与导出任务），`render-golden` 假画布跑不到像素路径。
4. **导出保真**：`jianying.ts` 的 `chromas: []` 写死，抠像写回剪映草稿会丢（bake 后保留）；fidelity 报告已把任意 effect 归为 opaque。是否映射成剪映色键是产品决策。
5. **透明 PNG 沉淀**：clip 级透明 PNG 已由 `snapshot --transparent` 提供（vivat `--save` 可直接作为 PNG 资产入库）；"绿幕原图 → 抠像后 PNG 资产"的批处理沉淀仍未做。
6. **APNG**：Discord 贴纸需要时再做（透明导出目前 = PNG/WebP 静帧 + GIF/WebP 动图 + WebM VP9/VP8 alpha 视频）。

## 待产品拍板

- 目标分辨率/帧率门槛：1080p30 还是含 4K。
- 质量门槛：是否要求真实素材验收样张，对标剪映级还是“可用即可”。
- 剪映导出的抠像处理：保留 bake（opaque）还是透传为剪映色键。

## 验收清单

- [x] `timeline_tool apply set_effect` 可设置/清除 key；`vocabulary`/help 列出 `<key>` 与绿幕生成约定；`state` 可见（`+key`）。
- [x] 面板可设置/清除抠像；取色器与预览吸管；改动即时进入 `.tlml.html` 源文件并往返无损。
- [x] 单测：像素行为、归一化、源码往返与报错、工具 set/clear/校验、`applyChromaKey` 画布包装。
- [x] 合成器像素回归（`keying-compositor.test.ts`）与导出计划携带 key 单测入库。
- [ ] 真实浏览器（预览页 + 导出成片）自动化测试入库。
- [ ] 1080p30 带抠像预览达到拍板门槛；导出吞吐可接受。
- [ ] 生成绿幕素材与真实绿幕素材样张验收通过；剪映导出保真行为符合拍板结论。
