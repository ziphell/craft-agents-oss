# 发送前缩放图片（待定方案）

> 状态：**待定，暂不实现**。本文只记录动因、正确落点与风险；代码未改。
> 一句话：给 `call_llm` / `understand_tool` 发出去的图片加一层长边缩放，但必须放在 PII 掩码**之后**。
> 不在本文：改盘上的原图、改 OCR/掩码的检测分辨率、放宽请求体上限（见 §4 备选）。

---

## 1. 动因

- 20 张手机原图每张 2–4 MB，base64 后合计 50–80 MB，会撞上 `DEFAULT_OMNI_LIMITS.bodyBytes`（64 MB）或单图 10 MB。
- 模型端并不需要原图：本地 Gemma 4 对 720p 约 400 tokens、2048² 约 490 tokens，再大也接近不变；上传和编码是纯浪费。
- 视频帧不受影响（采样后只有几十到几百 KB），主要影响的是 `understand_tool` 的多图入口与 `call_llm` 的图片附件。

## 2. 现状（已核对）

- `call_llm` **没有缩放**：`llm-tool.ts` 的 `normalizeImageForModel` 只做 HEIC/AVIF 转码与 EXIF 方向纠正，其余字节原样复制（`apps/electron/resources/cli-tools/normalize.ts`）。
- `understand_tool` 的多图入口同样原样读取文件，仅在掩码开启时走 `maskImage`。
- PII 掩码的检测本来就有上限：`media-analysis.ts` 调 `img-tool text --max-side 1600 --precise`，检测内部缩到 1600，box 再映射回原图坐标；`maskImage` 把色块/占位符画在**原始字节**上，输出 PNG。
- 请求体上限是代码里的服务商表（`omni-config.ts` 的 `DEFAULT_OMNI_LIMITS`，64 MB），设置页不暴露。

## 3. 决策

**缩放只作用于“发给模型的那一份”，并且排在掩码之后。**

顺序：

1. 读原图（不变）。
2. 若掩码开启：在**原图**上跑 OCR（保持 1600 检测上限）并完成打码。
3. 对已掩码的结果（或未开启掩码时的原图）做长边缩放，默认 **1280**，输出 JPEG。
4. 把缩放后的字节加入请求。

为什么不能反过来：

- 先缩放再掩码，会把 OCR 输入从 1600 降到 1280，小字召回下降，可能漏码——这是不可接受的方向。
- 先掩码再缩放，检测精度不变；被缩小的只是色块和占位符，遮盖关系不会被还原。

## 4. 落点与备选

需要改的两处（二选一或都做，取决于范围）：

| 入口 | 位置 | 现状 |
|---|---|---|
| `call_llm` | `packages/shared/src/agent/llm-tool.ts`：掩码后 `images.push(...)` 之前 | 掩码输出 PNG 直接进请求 |
| `understand_tool` 多图 | `packages/shared/src/agent/understand-media.ts` 的 `understandImages` | 读文件 → 掩码 → data URL |

实现方式优先在进程内用 `sharp`（仓库已有依赖），避免每张图 spawn 一次 `img-tool resize`。

备选（本次不选）：

- 只把 OpenAI 兼容的 `bodyBytes` 提到 128 MB：不改图片内容，但浪费上传与编码，且云端仍可能拒绝。
- 降低 `mediaBase64Bytes` 单图上限并报错：用户体验更差，不解决根本问题。

## 5. 风险与待定问题

- **掩码输出是 PNG**：全尺寸 PNG 可能比原 JPEG 更大；缩放后转 JPEG 能显著减小，但要确认占位符文字在缩小时仍可辨认（不可辨认也不构成泄露，只是可读性下降）。
- **长边取值**：1280 与 1600 都能覆盖模型的有效分辨率；若希望与检测分辨率一致，用 1600，体积收益略小。
- **是否让用户可选**：暂定按固定默认值，不新增设置项。
- **透明通道/CMYK**：与 `maskImage` 现有的 RGBA/sRGB 归一化保持一致，缩放前先铺白底。
- **测试**：掩码开启时，缩放前后 OCR 命中集合不变；20 张 4 MB 图片的请求体降到数 MB；未掩码路径的缩放不影响方向。

## 6. 验收

- 20 张 3–4 MB 手机照片可以一次发出，不再触发 64 MB 上限。
- 掩码开启时，缩略后的图片仍然看不到原 PII；检测命中的行数与缩放前一致。
- `call_llm` 与 `understand_tool` 的 trace/egress 仍报告原始路径，不出现临时文件路径。
