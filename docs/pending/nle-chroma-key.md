# NLE 绿幕抠像（色键）— 验证完成，待补齐为可交付功能

**状态：验证级实现已落在工作区（未提交），用户/Agent 入口未接，性能与画质未达交付标准。** 2026-12-25 完成可行性验证后记录在此。

## 为什么值得做（主因：AI agent 合成）

对普通剪辑用户，色键属于第二梯队；但在 AI agent 工作台里它是一块**基础件**：

- 图像/视频生成模型很难稳定产出带 alpha 的素材，却擅长生成"纯色绿幕背景的主体"。生成绿幕素材 → `<key>` 抠掉 → 叠到下层画面或动效模板上，是 agent 可编程、可重复获得"透明前景"的现实路径。
- 典型链路：agent 生成"人物/产品/物体在纯 #00ff00 背景前"的图或视频 → 放上层 clip 写 `<key>` → 叠在下层录屏/模板/背景上；也可把抠好的画面当"透明 PNG"沉淀进资产库复用。
- 生成侧要配合约定：提示词要求纯色、单一、无渐变、无背景投影、主体边缘尽量不泛绿；模型常留背景噪点/阴影 → similarity 留余量、softness 处理软边、spill 抑制绿边。
- 因为消费者是 agent，**入口优先级反转**：`timeline_tool` 工具接入 + 生成提示词约定 + 导出吞吐/自动化测试 > 面板 UI 与吸管取色（人只在要微调时才需要面板）。
- 性能要求也随场景变化：agent 合成多为短片段、模板级画幅，预览可适度让步，导出吞吐和正确性更关键；4K 仍需评估。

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

## 现有实现（工作区，未提交）

- `packages/shared/src/timeline/keying.ts`（新）：`ChromaKey`、`normalizeChromaKey`、`resolveChromaKey`、`chromaKeyPixels`（纯像素函数）、`applyChromaKey`（画布包装，context 无 `getImageData` 时跳过，兼容黄金测试的假画布）。
  - 算法：整数 BT.601 求 Y/Cb/Cr，色度平面距离 `/128`；≤ `similarity` 透明，`similarity..similarity+softness` 线性软边，乘以原 alpha；保留像素在 `outer + 0.4` 范围内按 `spill` 把 Cb/Cr 向亮度缩放（全局去饱和式 despill）。
- `packages/shared/src/timeline/effects.ts`：`ClipEffect.key`；`normalizeEffect` 归一化。
- `packages/shared/src/timeline/source.ts`：词表解析/编译/打印 `<key>`，头部词汇注释。
- `packages/shared/src/timeline/canvas-compositor.ts`：`drawClip` 的 layer 分支条件加入 key，顺序 `paint → applyChromaKey → applyRegions → applyMasks → 合成回帧`。预览（NLE stage、runtime 页）、snapshot、导出（export-core）共用此路径。
- `packages/shared/src/timeline/runtime/timeline-runtime.js`：已重建（504.2kb，预算内）。
- `packages/shared/src/timeline/__tests__/keying.test.ts`（新）：像素行为、归一化、源码往返与报错，11 个用例。
- `docs/design/timeline-source-v1.md`：词表表补 `<key>` 行。
- 注意：重建 runtime 时把工作区里他人未提交的 timeline 改动（audio-effects、loudness、peak-limiter 等）一并打进了 bundle；交付前需拆干净或与那批改动一起验收。

## 验证记录

- `bun test packages/shared/src/timeline`：332 通过、0 失败（含运行时体积预算）。
- 真实 Chromium（临时 bundle，本地 HTTP 服务，已删）：两轨（下蓝底、上绿幕红圆带 `<key>`），绿幕角落像素 = `#2040a0`（下层透出）、红圆中心 = `#d02020`（保留）；去掉 `<key>` 对照组角落 = `#00c040`。
- 性能（1080×1920，Chromium）：
  - 带抠像预热后 23–27ms/帧（均值 27.75ms 含冷启动）；不带抠像 0.26ms/帧（仅异步记录指令）。
  - 拆解：`getImageData` 5.2ms + JS 遍历 5.4ms + `putImageData` 0.9ms ≈ 11.5ms，其余为强制同步光栅化/回读开销。
  - 结论：1080p30 预览勉强可用、余量很小；4K 约 4 倍像素不可实时，导出每帧多约 20ms。
- `typecheck:shared`：本次改动文件无新错误；仓库现存 `overlay.ts`、`canvas-compositor.test.ts` 两处预先存在报错。

## 要达到生产交付还缺什么

按 agent 场景优先排序：

1. **Agent 入口（优先）**：`timeline_tool` 的 `set_effect` 支持 key 参数（含清除）；更新 `vocabulary`、help/提示词（`packages/session-tools-core/src/handlers/timeline.ts` 中的 `<effect>` 说明与示例）以及 `state` 摘要。
2. **生成侧约定（优先）**：图像/视频生成提示词与模板里给出"纯色绿幕背景"的约定说明（单一纯色、无渐变、无背景阴影），配合 `<key>` 使用；可由 `timeline_tool` help 或 motion 模板文档承载。
3. **自动化测试（优先）**：当前"真实抠掉绿幕"只做过一次性手测；需固化浏览器级回归（覆盖预览页与导出任务），`render-golden` 假画布跑不到像素路径。
4. **性能优化**：导出吞吐优先；只对 clip 包围盒做像素处理；scratch layer context 加 `willReadFrequently`；减少强制同步光栅化。若目标包含 4K 实时，需评估 WebGL/worker，纯 canvas 2D 像素遍历不现实。
5. **画质**：用 AI 生成的绿幕素材与真实绿幕素材定质量门槛并调参（生成素材的常见问题是背景渐变/噪点/阴影与主体绿边）；当前无边缘收缩、无方向性 despill、无去噪。
6. **面板入口（可后置）**：NLE「效果/滤镜」tab 加抠像区（颜色 + 预览画布吸管取色、相似度/柔和度/溢色滑杆、清除）；i18n 词条（`edit.*`）。
7. **导出保真**：`jianying.ts` 的 `chromas: []` 写死，抠像写回剪映草稿会丢（bake 后保留）——需明确走 opaque/bake 契约还是映射成剪映色键（产品决策）。
8. **文档同步**：`timeline-source-v1.md` 的保真契约段、工具提示词。

## 待产品拍板

- 目标分辨率/帧率门槛：1080p30 还是含 4K。
- 质量门槛：是否要求真实素材验收样张，对标剪映级还是“可用即可”。
- 剪映导出的抠像处理：保留 bake（opaque）还是透传为剪映色键。

## 验收清单（未来补齐后）

- `timeline_tool apply set_effect` 可设置/清除 key；`vocabulary`/help 列出 `<key>` 与绿幕生成约定；`state` 可见；agent 端到端：生成绿幕素材 → 设 key → 导出帧里背景被抠掉。
- 浏览器级自动化测试覆盖：预览页抠像生效、导出成片帧像素正确。
- 面板可设置/清除抠像；吸管取色与预览画面一致；改动即时反映到预览和 `.tlml.html` 源文件并往返无损。
- 导出吞吐可接受；1080p30 带抠像预览达到拍板门槛。
- 生成绿幕素材与真实绿幕素材样张验收通过；剪映导出保真报告行为符合拍板结论。
