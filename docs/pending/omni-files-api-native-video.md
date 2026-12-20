# Omni 媒体传输：Files API 与原生视频（暂不接）

> 状态：**暂不接入，仅记录方案与取舍**。讨论结论：先不做 Files API，也不做原生视频；`understand_tool` 维持现状——音频走 inline base64（上限内），视频走抽帧 + MP3 音轨，运行时（thread）已落盘并支持续接与分叉。

## 1. 动因

- 火山方舟音频文档提供 Files API：`POST https://ark.cn-beijing.volces.com/api/v3/files`（multipart，`purpose=user_data`），轮询至 `status=active` 后，Chat / Responses API 通过 `file_id` 引用（Chat：`{ type: "input_audio", input_audio: { file_id } }`）。
  - 同一把 API Key / 同一 `baseUrl`，**不需要独立 AK/SK**。
  - 音频：单文件最大 512 MB、无单文件时长限制；单次请求总音频时长 ≤ 120 分钟；文件默认保留 7 天（可设 1–30 天），可跨请求复用，免去重复上传与预处理。
- 现状的 inline base64 上限（`packages/shared/src/media/omni-config.ts`）：
  - Ark：音频 25 MB、请求体 64 MB、音频时长 120 分钟；
  - 百炼：单个 base64 媒体串 10 MB（原文件约 7.5 MB）、请求体 64 MB、音频 30 分钟。
- 原生视频（Ark 视频理解文档）：Base64 传入要求视频文件 **< 50 MB** 且请求体（含 base64）**≤ 64 MB**，两条件同时成立，实际可用原视频约 45–47 MB（还要留提示词空间）；百炼 compatible mode 受 10 MB base64 限制更小。

## 2. 为什么暂不接

- Files API 的核心增量是**远端文件生命周期管理**（上传、轮询、过期、缓存复用），小媒体走 inline 完全够用；只有超 inline 上限的音频或原生视频才需要。
- 原生视频没有 Files API 时不适合做：chat/completions 无状态，每轮追问都把整段历史连同视频 base64 重发一遍——
  - 请求体每轮都贴着 64 MB 上限，追加的问答文本很快把余量吃光；
  - 每轮都要重传几十 MB，延迟和流量都大；
  - 换到上限更小的服务商/模型直接不可用。
  - 只剩“远小于上限的小片段”才勉强可用，相对现有 frames + audio 的收益不值得引入新 route、能力位和协议分支。

## 3. Files API 设计要点（以后做时）

1. **能力开关**：仅直连 Ark 官方 endpoint 的 preset 声明 `filesApi: true`；自定义/中转/兼容网关不假设支持 `/files`。复用 omni 已有的 API Key（`readOmniSecret`），不新增凭据。
2. **只给超限媒体用**：小媒体继续 inline base64（零生命周期）。路线确定规则要稳定（按媒体体积/裸视频类型判断），避免同一媒体首轮 inline、次轮 `file_id` 导致前缀变化。
3. **本地媒体 blob（前置改动）**：大媒体（以及原生视频）不能把 base64 塞进 `turn.json`（50 MB 视频 → 67 MB JSON）。语义 part 改为引用会话/线程目录下的内容寻址原始文件（`sha256` 去重，分叉节点共享一份），`turn.json` 只留 `{ kind, format, bytes, sha256, file }`。它同时是 provider 文件过期/换账号后重新上传的来源，不依赖原始录像仍在。
4. **最小上传缓存**：配置目录下一份内容寻址 JSON 映射：`(baseUrl, sha256(媒体字节)) → fileId`；进程内同 key single-flight；写入用临时文件 + rename。**不要**记 `expiresAt`、**不要** key 指纹分区、**不要** GET 验活——AK 只是凭证，无法区分同账号轮转 key 与换账号，key 哈希分区会让轮转 key 无故全量重传。
5. **失效与重传**：不试图知道哪个 `file_id` 失效。任何带缓存 `file_id` 的请求被 provider 拒绝（过期/不存在/换账号都表现为失败）时：把该请求里所有 `file_id` 型媒体用本地 blob 全部重传、更新缓存、整次请求重试一次。同账号轮转 key 请求会成功，零开销；换账号/过期的最终动作都是重传。`file_id` 变了那次前缀缓存 miss 一次，线程句柄与旧节点不动，新回答挂为子节点，语义续接不断。
6. **不主动删除** provider 侧文件，按保留期自行过期；本地缓存条目按需覆盖即可。
7. **掩码**：开启掩码时不接收原始音频/视频上传（会绕过脱敏），继续走 masked frames + transcript。
8. **切换模型/服务商**：线程记录与模型无关，但历史媒体规格可能超出新服务商上限；wire 层按当前服务商能力和上限（Files API 或 inline）检查历史媒体，装不下就明确拒绝续接并说明差距，建议换回原模型或新开线程；不自动对历史媒体降采样/重编码。

## 4. 原生视频设计要点（等 Files API 一起做）

- 能力：omni preset 增加 `videoInput` / `maxVideoBytes`，仅对声明支持的 provider（直连 Doubao Seed / Qwen Omni 等，具体模型与 Chat API 的 `video_url` 字段形态实现前按文档核对）开放；自定义端点默认关闭。
- 语义 part 增加 `{ kind: 'video', format, ... }`，经 Files API 后是 `file_id` 引用，不再受请求体上限影响。
- 路由：`UnderstandMode` 新增 `video`，同步 `ROUTE_REQUIREMENTS` / `ROUTE_ORDER` / `probe` 菜单；`auto` 是否默认优先原生视频（更无损但 provider 耗时/token 更高）需产品决定；v1 建议先做显式 `mode: video`。
- 限制与回退：带 `from/to` 窗口或开启掩码时不走 video 路线（原生视频只能整段，掩码不能发原始画面/声音），回退现有 frames+audio；超大小上限同理。
- 走 video 时跳过本地抽帧与 MP3 压缩，egress/facts 标注该路线；线程持久化依赖 §3.3 的 blob 存储。

## 5. 明确否决的做法

- 把大媒体 base64 存进 `turn.json`。
- 用 API Key 哈希给上传缓存分区（同账号轮转 key 会误判为不同账号）。
- 本地 `expiresAt` 预判 + `GET /files/{id}` 验活 + 精确找出失效 `file_id`（过度设计，服务端错误已足够驱动一次全量重传）。
- 没有 Files API 就接原生视频。
- 为了跨模型续接而自动降采样/重编码历史媒体（改变已发生对话的内容）。

## 6. 未来实现的验收

- 同内容媒体二次请求 / 并发请求只上传一次；上传失败不污染缓存。
- 缓存 `file_id` 失效（过期或换账号）后：请求失败 → 全量重传 → 重试一次成功；线程继续，旧节点不变。
- 同账号轮转 API Key 后复用原 `file_id`，不重传。
- 开启掩码时不发生原始音频/视频上传。
- 原生视频：超限/带窗口/掩码时明确不可用并回退；成功时请求不含抽帧与 MP3；线程重放前缀稳定（`file_id` 未变时逐字节一致）。
