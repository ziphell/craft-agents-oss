# P3：图片与 PDF 脱敏接入计划

## Context

脱敏总开关打开时，文本已经走掩码，但图片和 PDF 仍然是**静默漏的**：

- 图片 base64 在 payload walk 里被 `BYTE_KEYS`（`data` / `base64` / `file_data`）跳过；
- PDF 在 `claude-agent.ts` 里仍以原始 `document` base64 发送；
- `maskImage`、`imageStyle`、`pdf`、`pdfPageWidth` 都已存在，但没有任何生产调用。

本次按 P3 的验收目标完整接入：图片走“白名单打码”，PDF 在开启脱敏时不再发送原文件，改为脱敏文本或脱敏页图。关闭时零调用、零开销。

## 范围与行为

### 图片（含 Pi 的 `images[]`、`call_llm` 的图片）

开启脱敏后，每张图片：

1. OCR 得到行文本、置信度、行框（`img-tool text` 已具备，框是 EXIF 校正后的像素）。
2. `PP-DocLayout-S` 得到版面框（含 `seal`），作为整页的遮罩骨架。
3. **白名单 + 盖盒**：每个版面框默认盖住，只给置信度 ≥ 0.75、非空、且不与 `seal` 框重叠的 OCR 行挖洞；`seal` 框内一行都不保留。版面模型给不出框时，退回整页白名单（除保留行外全部填成块色）。
4. 保留行里用现有文本检测（正则 / 词表 / NER）找 PII：
   - `imageStyle: 'fill'` → 整行涂块；
   - `imageStyle: 'placeholder'` → 在行框内写 `⟦PER-7QX2M⟧`，id 来自会话 map 的 salt，与文本路径一致；
   - residual > 0 的行直接涂块，不给“看起来像掩了”的机会。
5. OCR / 版面 / `maskImage` 任一失败或超时 → 抛 `MaskingError`，**不发原图**。
6. OCR 成功但没有任何可保留行（如人像照片）→ 输出整块纯色图（安全但不泄露），不拒绝。

### PDF

开启脱敏后，不再发送 `application/pdf` document 字节，按 `settings.pdf` 二选一：

- `text`（默认）：逐页取文本层；文本不足或整页是一张图（扫描件）则渲染该页并 OCR。每页文本经 `runtime.maskText`，带 `[PDF page n/m]` 标记作为 text block 发送。任一页既无文本层又 OCR 失败 → 拒绝。
- `image`：逐页按 `pdfPageWidth` 渲染为 PNG，再走上面的图片流水线，发送脱敏后的 image block。任一页渲染/打码失败 → 拒绝。

页数上限 100，逐页串行，单页与总输出字节设上限；超限拒绝。

### 明确保留的边界

- 图片文字是**整行**粒度的掩码，不是字符级几何；这是 `maskImage` 目前能保证的最细粒度。
- `seal` 覆盖由白名单的整页底色自然完成；签名、印章、头像等非 OCR 文字区域都会被覆盖。
- Pi 的 PDF 在脱敏开启时不再只给路径：`pdf: text` 内联掩码文本，`pdf: image` 内联掩码页图；关闭时保持原来的路径行为。

## 架构：避免 shared → office-host

| 文件 | 职责 |
|---|---|
| `packages/shared/src/masking/image-policy.ts`（新） | 纯函数：OCR 行 + 版面框 + 设置 → `keep` 行、需涂块的 PII 行、seal 排除；可完全单测 |
| `packages/shared/src/masking/image.ts`（改） | 增加 `keep` 白名单、逐 region 样式、整页底色；保持现有调用兼容 |
| `packages/shared/src/agent/media-analysis.ts`（新） | 生产 OCR/版面适配：临时文件 + `runCliTool('img-tool', ['text'|'layout', …])`，超时与 JSON 校验 |
| `packages/shared/src/agent/masking-media.ts`（新） | 图片/PDF 编排：读附件字节、调用分析、`maskImage`、PDF 文本/页图路线、`MaskingError` 拒绝 |
| `packages/shared/src/agent/office-pdf-commands.ts`（改） | 新增 `pdfPageCount(file)`，复用现有 `loadPdfEngine()`；继续提供 `pdfPageStats` |
| `packages/shared/src/agent/office-commands.ts`（改） | 导出 `runGenofficeCli(args, cwd)`（包装现有私有 `runCli` + `cliEnv`），供 PDF 页渲染调用 |
| `apps/electron/resources/cli-tools/img-tool.ts`（改） | 新增只读 `layout` 命令，JSON 输出 `{width,height,boxes:[{label,score,box}]}` |
| `apps/electron/resources/cli-tools/layout.ts`（新） | 用 `paddleocr` 的 `ObjectDetectionService` + `PP-DocLayout-S`，`sharp.rotate()` 后推理 |
| `scripts/fetch-ocr-models.ts`（改） | 增加 layout 模型的 revision/bytes/sha256、下载与 manifest |
| `scripts/build-cli-tools.ts`（改） | 把 `models/layout` 复制到 `dist/models/layout`；`--check` 增加校验 |
| `apps/electron/scripts/lib/check-assets.ts`（改） | 校验 layout 模型存在 |
| `packages/shared/src/masking/settings.ts` | 不改形状，只确保 `imageStyle` / `pdf` / `pdfPageWidth` 真正被消费 |
| `apps/electron/src/renderer/components/settings/MaskingSection.tsx`（改） | 主开关下增加图片样式、PDF 路线、页宽 |
| `packages/shared/src/agent/llm-tool.ts`（改） | `call_llm` 图片在 push 前调用注入的图片掩码 |

## 实施步骤

### 1. 图片绘制能力（`image.ts`）

- `ImageMaskRegion` 增加可选 `style?: 'fill' | 'placeholder'`；seal/PII 行可逐 region 指定，默认沿用全局 `style`。
- `ImageMaskOptions` 增加：
  - `keep?: readonly ImageBox[]`：白名单行框；
  - `blockFill?: string`：整页底色，默认现有 `fill`；
  - `orient?: boolean`：默认处理 EXIF（内部先 `.rotate().png()`）。
- `maskImage` 流程：
  1. 方向校正后取原始尺寸；
  2. 建整页 `blockFill` 画布；
  3. 逐个 `keep` 框 `extract` 原图并 composite 回原位；
  4. 再绘制 region（PII 行、seal）的块或占位符；
  5. 返回 `{image,modes,fellBack,kept}`。
- 现有测试保持通过；新增 keep / 逐 region 样式 / 整页底色测试。

### 2. 策略纯函数（`image-policy.ts`）

输入：

```ts
type OcrLine = { text; confidence; box: ImageBox }
type LayoutBox = { label; score; box: ImageBox }
```

输出：

```ts
{
  keep: ImageBox[];          // 置信行，排除 seal 重叠
  keepTexts: string[];       // 与 keep 一一对应，交给 runtime.maskText
  sealed: ImageBox[];        // 仅用于排除，不再单画
}
```

规则：

- `confidence >= 0.75`、`text.trim()` 非空；
- 与任一 `label` 含 `seal` 的框相交面积 > 0 → 不保留；
- 其余行按 OCR 顺序保留。
- PII span 的几何：整行框（不做字符比例估算），每行一个 region，去重。

### 3. 图片编排（`masking-media.ts`）

```ts
maskImageForEgress(runtime, data: Buffer, mimeType, deps: MediaAnalysisDeps)
  -> { data: Buffer; mimeType: 'image/png' }
```

- `deps` 注入 `ocr` / `layout`，生产实现来自 `media-analysis.ts`，测试用假实现。
- 对 `keepTexts` 用一次批量调用 `runtime.maskLines(texts)`（在 `runtime.ts` 新增：逐行 `maskForRequest`，最后只 `commit` 一次 map），避免一行一次落盘。
- 每行的 spans 转成整行 region：
  - `type` 用 span.type，`value` 用 `line.text.slice(span.start, span.end)`；
  - `style` 用 `settings.imageStyle`；
  - 行内 residual > 0 → 该行改 `fill`。
- 调 `maskImage(..., { keep, label:'id', salt: runtime.map.salt, style: settings.imageStyle })`。
- 任何异常统一转 `MaskingError`（复用 `MASKING_FAILED`，message 说明是图片/PDF 脱敏失败）。

### 4. 分析适配（`media-analysis.ts`）

- `analyzeImage(sourcePath)`：
  - `runCliTool('img-tool', ['text', path, '--max-side', '1600'])`，解析 `lines`；
  - `runCliTool('img-tool', ['layout', path])`，解析 `boxes`；
  - 60s / 120s 超时；非 JSON、非零退出、模型缺失 → 抛错。
- 附件没有 `storedPath` 时，把 base64 写到 `os.tmpdir()` 唯一文件，`finally` 删除。
- 输入长边 > 4096 或像素 > 40MP → 拒绝（不降采样到不可读）。

### 5. PDF 编排（`masking-media.ts` + 两处小改）

- `pdfPageCount(file)`（`office-pdf-commands.ts`）复用 `loadPdfEngine()`。
- `runGenofficeCli`（`office-commands.ts` 导出）：
  - `render <pdf> --out <dir> --page <n> --scale 2`；
  - 用 `sharp` 把输出 PNG 缩到 `settings.pdfPageWidth`。
- `maskPdfForEgress(runtime, source, settings, deps)`：
  - `text`：逐页 `pdfPageStats`；用现有 `pageNeedsOcr()` 判断扫描页；扫描页走 render + OCR；每页 `runtime.maskText`；输出 text 页数组；空页/OCR 空 → 拒绝。
  - `image`：逐页 render + `maskImageForEgress`；输出 PNG 数组。
- 页数 > 100、单页 > 20MB、总输出 > 20MB → 拒绝。

### 6. 接线

#### Claude（`claude-agent.ts`）

- `buildSDKUserMessage` 改为 `async`，内部按附件处理：
  - `image` + runtime：调 `maskImageForEgress`，push 掩码后的 `image` block；
  - `pdf` + runtime：调 `maskPdfForEgress`：
    - text → push `[PDF page n/m]` + 掩码文本 block；
    - image → push 掩码页 image blocks；
  - 无 runtime → 保持现状。
- 两个调用点改为 `await this.buildSDKUserMessage(...)`（`:1849`、`:1861`）；纯文本 `:1870` 不变。
- `maskOutbound` 继续在最后做一次文本保护；图片字节仍被跳过，但已经是掩码后的字节。

#### Pi（`pi-agent.ts`）

- 在构造 `images[]` 后、`maskPrompt` 前，对每个 `{data,mimeType}` 调 `maskImageForEgress`；替换 `images`。
- 在构造 `images[]` 后、`maskPrompt` 前，对图片逐张调 `maskImageForEgress`；PDF 走 `maskPdfForEgress`，文本页并入 `attachmentParts`，页图并入 `images[]`。

#### `call_llm`（`llm-tool.ts`）

- `BuildCallLlmOptions` / `LLMToolOptions` 增加可选 `maskImage` 回调；
- 在两处 `images.push`（`:250`、`:768`）前调用；
- `BaseAgent.preExecuteCallLlm` 注入基于 session runtime 的实现；
- `createLLMTool` 的 session 回调增加 `maskImageFn`，由 SessionManager 注入。

### 7. 设置页

`MaskingSection.tsx` 主开关下增加（仅 `enabled` 时可编辑）：

- **Image masking style**：`SettingsMenuSelectRow` → `Fill with a block` / `Write placeholders` → `imageStyle`；
- **PDF route**：`SettingsMenuSelectRow` → `Text (loses layout)` / `Page images (keeps layout)` → `pdf`；
- `pdf === 'image'` 时显示 **Page width** 输入（600–2400，默认 1240），失焦保存 `pdfPageWidth`；
- 保存继续走 `updateWorkspaceSetting`；`normalizeMaskingSettings` 返回的 `issues` 用 toast 提示。
- 该 section 现有文案是硬编码英文，新文案保持一致，不引入半套 i18n。

### 8. 模型与打包

- `img-tool layout` 使用的模型：`PP-DocLayout-S`（≈4.9 MB，Apache-2.0）。
- `scripts/fetch-ocr-models.ts` 增加该模型的固定 revision、字节数、sha256 与镜像重试；输出 `resources/cli-tools/models/layout/layout.onnx` + manifest 条目。
- `scripts/build-cli-tools.ts` 复制到 `dist/models/layout`，`--check` 校验；`check-assets.ts` 同步。
- `electron-builder.yml` 现有 `resources/cli-tools/**` + 排除 `models/**` 的规则已足够，无需新增条目。
- `electron:dist*` 与 server 构建沿用现有 `fetch:ocr-models` / `build:cli-tools` 链路；模型缺失时构建检查失败，而不是运行期静默降级。

## 验证

### 单元测试

- `masking/__tests__/image.test.ts`：keep 白名单、整页底色、逐 region 样式、EXIF 方向。
- `masking/__tests__/image-policy.test.ts`（新）：低置信度排除、seal 重叠排除、residual 改块。
- `agent/__tests__/masking-media.test.ts`（新）：注入假 OCR/layout/PDF 依赖，覆盖：
  - 关闭时零调用；
  - 图片成功掩码、失败拒绝；
  - PDF text 路线：文本层、扫描页 OCR、空页拒绝；
  - PDF image 路线：逐页渲染 + 打码；
  - 页数/字节上限拒绝。
- `agent/__tests__/build-call-llm-request.test.ts`：图片路径调用注入的掩码器。
- `llm-tool` 与 Claude builder 的接线测试：PDF 不再出现 `application/pdf` document 块。

### 手动 E2E

1. 打开脱敏，附一张含姓名/电话的截图 → 在 Request trace 里确认图片 base64 解码后文字被涂，原始截图字节不再出现。
2. 附一张含印章的扫描发票 → 确认章被整块覆盖。
3. 附电子版 PDF → 模型收到 `[PDF page n/m]` 文本，无 `application/pdf` 字节。
4. 附扫描 PDF → 走 OCR 文本；OCR 失败时本轮明确报错，不发送原文件。
5. `pdf: image` → 模型收到页图，页图上非文字区域为块色。

### 命令

```bash
bun test packages/shared/src/masking
bun test packages/shared/src/agent/__tests__
bun run typecheck:all
bun run lint
bun run fetch:ocr-models && bun run build:cli-tools --check
```

## 风险与取舍

- **性能**：每张图片多两次子进程（OCR + layout），约数百毫秒；页面逐页串行，避免内存峰值。可按内容 sha256 做会话内缓存，首版不做。
- **可用性**：白名单会把非文字区域全部涂黑，截图类图片的可读性下降；这是“先安全再可用”的取舍。
- **检测边界**：图片 PII 是整行粒度；OCR 漏字或低置信度行会被整块覆盖，不会泄露。
- **失败语义**：工具缺失、超时、模型加载失败一律拒绝本轮，不会回退到原图/原 PDF。
- **Pi 的 PDF**：脱敏开启时内联文本或页图；关闭时仍是路径。
- **模型体积**：新增约 4.9 MB；沿用现有 cli-tools 资源与校验链路，不新增 second copy。
