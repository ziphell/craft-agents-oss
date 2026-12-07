# 发送前脱敏：设计

> 状态：设计稿（§2、§7、§10、§11 于 2026-12-03 修订：存储改掩码、惰性升级、检测分层、设置形状；2026-12-06 补：持久化增量掩码、小模型出口、远程工作区与迁移摘要、spawn/fork 继承、工具描述跳过、图片只保留标准模式、签名不做专项处理）　最后更新：2026-12-06　模型与实测依据：[research/pii-masking](../../research/pii-masking/README.md)　检测与分档实现：[`packages/shared/src/masking`](../../packages/shared/src/masking)

把文档交给云端模型时，本地先把人名、机构、地址、证件号换成占位符，模型基于掩码作答；回到本地再还原。模型本身在 `research/pii-masking`，本文只讲怎么接进产品。

---

## 1. 问题

### 1.1 出站面盘点

先按**目的地**列全，再谈掩什么。这张表是 `grep 'fetch('` + 各集成入口逐处核对的结果。

| # | 出口 | 目的地 | 携带 | 需要掩 |
|---|---|---|---|---|
| **模型服务** | | | | |
| 1 | 主对话 query | 连接的 `baseUrl`（官方 / 自建 / 中转） | 全部对话内容 | ✅ |
| 2 | `call_llm` | 同一连接或指定模型 | prompt + **内联的附件正文** | ✅ |
| 3 | `runMiniCompletion`（标题、摘要、连接测试） | `miniModel`——**可能是另一条连接** | 被摘要的对话、标题素材 | ✅ |
| 4 | 压缩 | 同 #1（SDK 内部，同一子进程） | 整段历史 | ✅ |
| **工具的外部副作用** | | | | |
| 5 | `WebSearch` / `WebFetch` | 搜索 / 抓取提供方 | 查询串、URL（可能由模型构造） | ✅ 构造时已含占位符 |
| 6 | `browser_tool` | 任意站点 | 导航 URL、表单输入 | ✅ 同上 |
| 7 | `device_tool` | 另一台机器 | 命令、文件内容 | ✅ 同本地工具：本机掩、本机还原，远端只收真值 |
| 8 | 远程 MCP 源 | 源自己的服务器 | 工具参数 | ✅ 同上 |
| 9 | 邮件源（SMTP） | 收件人 | 邮件正文与附件 | ✅ |
| 10 | 消息渠道（TG / WA / 微信 / 企微） | 平台 | 消息文本 | ✅ |
| 11 | 自动化 webhook | Slack 等 | payload | ✅ |
| 12 | `asr_tool` 云端 | DeepSeek / OpenAI 兼容 | **音频字节** | 默认拦截：拦截音频开启时不发；关闭后是用户的显式放行 |
| **元数据（不含内容）** | | | | |
| 13 | 自动更新 | `thecraftagents.com` | 版本、平台 | ❌ |
| 14 | 版本检查 | 同上 | 同上 | ❌ |
| 15 | OAuth（Google / GitHub / Copilot） | 各认证方 | 凭据、client id | ❌ |
| 16 | 模型列表 `fetchModels` | 连接 | 凭据 | ❌ |
| 17 | Sentry | 自建 ingest | 错误、面包屑 | ❌ **当前 `enabled: false`**（`index.ts:31`） |

四点值得单独记：

- **#3 是最容易漏的一条**：`miniModel` 可以和会话模型不在同一个连接上——摘要可能发往一个用户以为"没在用"的服务商。
- **#7–#11 不是"我们的请求"，是"工具自己的请求"**。它们的参数由模型生成，所以天然只含占位符——**除非我们在 PreToolUse 把真值还原了**。这是"还原即授权"那条规则的另一半。
- **#12 由“拦截音频”控制**：音频无法脱敏，所以默认不离开本机（云端 ASR / 云端多模态模型 都拒绝）。用户在隐私设置里关闭**拦截音频**，就是显式允许原始音频外发；文本与图片仍按总开关脱敏。
- **#17 是休眠的**：`beforeSend` 已经在擦 header 与 breadcrumb，但它不掩正文。真要重开 Sentry，得把掩码接进去，否则错误上下文里的路径与片段会外发。

### 1.2 一次请求里有什么

一次模型调用里，离开本机的文本有六处（实测见 [research/pii-masking §4](../../research/pii-masking/README.md)）：

| 内容 | 谁写的 | 占请求体 |
|---|---|---|
| 用户消息、附件 | 用户 | 与历史同量 |
| 系统提示（项目记忆、`AGENTS.md`、`<sources>`） | 我们 | 小 |
| **工具定义** `tools[].description` | SDK / 我们 / MCP 源 | **89%**（静态，跳过） |
| `call_llm` 的 prompt（含内联附件正文） | 我们 | 随附件 |
| 工具结果（Read / Bash / Grep / MCP） | 工具 | 与历史同量 |
| 工具参数（assistant 消息，逐轮重发） | 模型 | 小 |

**为什么不在网络上拦**：`unified-network-interceptor.ts` 只对 Pi 生效（Claude 自 SDK 0.2.113 起是原生二进制，不吃 `--preload`），而上面六处都在我们自己手里。在网络层做要多一整层 HTTP 解析，还要回答 OAuth 与自定义 base URL 的问题。

---

## 2. 一份权威，三份派生

> 2026-12-05 定稿：内存里**从来是两层**——一份权威明文，与若干份派生出来的掩码副本。掩码只发生在派生的那一刻，不发生在接收、展示或编辑上。

| 层 | 内容 | 存在哪 | 生命周期 |
|---|---|---|---|
| **权威明文** | 用户原话、模型原文、工具结果原文 | `managed.messages` + 映射表 | 整个会话；UI、编辑、搜索、还原都读它 |
| **磁盘副本** | 掩码 | `session.jsonl` | 持久；读回时用映射表还原成明文 |
| **出站副本**（每轮） | 掩码 | 请求体 | 一次请求，发完即弃 |
| **执行副本**（每次工具调用） | 明文，从占位符还原 | 工具参数 | 一次调用，执行后即弃 |

三条规则把它锁住：

1. **权威只有一层**（那份明文）。磁盘、出站、执行都是它的派生，谁都不是第二个真相来源——所以"存的和发的对不上"这类问题在结构上不会出现。
2. **磁盘是可还原的，不是有损的**。`value → ⟦TYPE-ID⟧ → value` 由映射表保证；读回来与原文一致的前提只有一条：映射表还在。所以"丢 map 等于丢转录"是这条设计的代价，不是 bug。
3. **明文只在本地两处出现**：内存里的权威副本，和映射表（静态加密）。跨出本机的只有掩码副本；磁盘上也只有掩码副本。

**为什么是这两个边界，而不是"写入即掩码"**：模型的回复是流式到达的，一个占位符会被切成 `⟦PER-` 与 `7QX2M⟧` 两半——接收过程中掩码既做不到也无意义。所以接收保持原样，只在**整条消息完成之后**做一次替换；而磁盘和出站都是"整份文本"，才掩。

**磁盘侧的掩码只碰散文字段**（`content` / `toolResult` / `toolIntent` 全量检测，`toolInput` 只做已知值替换）。`attachments[].storedPath`、`markdownPath` 这些是应用自己的索引，掩了附件就打不开了。

**代价转移**：映射表从"工具参数的钥匙"变成"磁盘上转录的钥匙"。丢了它，文件对**用户**也不可读。所以它与会话同生命周期、同目录、一起备份，salt 不得轮换；删除映射 = 加密擦除，是特性，但必须显式。

**模型层是懒创建的**：`masking-hook` 在第一次真正需要时建一个进程级共享的 NER detector（约 400 ms / 12 MB）。没有它，栈里只剩正则与词表——**一个人名也认不出来**，所以加载失败是抛错，不是降级。

已实测（`probe-updated-input.ts`，SDK 0.3.280）：PreToolUse 的 `updatedInput` 只作用于执行，**SDK 转录里记的仍是占位符**。这是整个方案的立足点——否则一次还原会随历史永久泄露。

**一条推论**：参数是占位符这件事，依赖"模型没见过明文"这个前提。所以历史里一旦残留明文（见 §7.1），模型就会学会真名并写进参数——参数不再是占位符。这也是为什么历史重写（升级）必须覆盖 `tool_use.input`，而不只是消息正文。

---

## 3. 代码落点

| 环节 | 位置 | 机制 | 现状 |
|---|---|---|---|
| **检测与分档**（新增） | `packages/shared/src/masking/payload.ts` `maskPayload` | 按字段两档：正文检测、其余已知值替换、字节与协议跳过 | ✅ 库已完成 |
| **历史重写**（新增） | `masking/neutralize.ts` `neutralizeMessages` | 已知值替换，覆盖 `content` / `tool_use.input` / `tool_result` | ✅ 库已完成 |
| **单段文本**（新增） | `masking/pipeline.ts` `maskForRequest` | 分层检测 + 掩码 + 残余自检 | ✅ 库已完成 |
| **设置**（新增） | `masking/settings.ts` | 形状、校验、逐字段优先级；词表额外逐词条 | ✅ 库已完成 |
| **设置页** | `settings/MaskingSection.tsx` + `workspaceSettings:update('masking')` | 总开关；写入时用 `normalizeMaskingSettings` 校验 | ✅ 已接 |
| **运行时**（新增） | `masking/runtime.ts` | 映射表生命周期、`mask`/`maskText`/`upgradeHistory`/`unwrap` | ✅ 库已完成 |
| **分块缓存**（新增） | `masking/onnx-detector.ts` `chunkCacheSize`（默认 512） | 按 chunk 文本 memo 解码结果；模型确定性，所以输出逐 span 不变 | ✅ 实测 27.6×（合成 10 轮）/ 未变文本 70ms→0ms |
| **密钥**（新增） | `masking/codec.ts` | `aesGcmCodec(getMachineIdentity())` | ✅ 库已完成 |
| **Pi 接线** | `pi-agent.ts` `send({type:'prompt'})` 之前 `maskPrompt`；`images[]` 逐张走标准图片掩码；PDF 只交存储路径，由 agent 读取（结果走工具结果掩码） | 掩 `message` + `systemPrompt` + 图片；PDF 正文不进 prompt | ✅ 已接（默认关时不变） |
| **Claude 接线** | `claude-agent.ts` 三个 query 分支 + `pinnedPreferencesPrompt` / `pinnedProjectContext` | 在调用点前置 `maskOutbound` / `maskOutboundText`；图片/PDF 在 `buildSDKUserMessage` 内换路 | ✅ 已接（默认关时不变） |
| **图片覆盖** | `masking/image.ts` 的 span 子框 + `agent/masking-media.ts` | **标准模式**：所有 OCR 行跑检测，只盖 PII span；印章按 `seal` 开关整枚盖；`seal` 关闭时不跑 layout。结果按 `sha256(图)+设置+映射` 缓存 8 条 | ✅ 已接 |
| **行方向模型** | `cli-tools/ocr.ts` + `models/ocr/textline.onnx`（`PP-LCNet_x0_25_textline_ori`，1.02 MB） | 每个 crop 判 0°/180°，倒置先转正。**默认关闭**，只有打码链（`img-tool text --precise`）打开——它唯一无可替代的场景是**一页里混着倒置的行** | ✅ 已接（按需） |
| **原图保真** | `ocr.ts` 内部转正 + `unturnBox` 回原帧；`masking-media` **转正 → 打码 → 转回** | 出去的图与用户手上那张同朝向（只应用 EXIF）；几何在“文字水平”的帧里算 | ✅ 已定 |
| **整页方向模型** | `cli-tools/ocr.ts` + `models/ocr/doc_ori.onnx`（`PP-LCNet_x1_0_doc_ori`，6.8 MB） | 四候选取“判为 0 最自信”的那个转向（~40 ms），识别前转正；长条先补白成页比例；`OcrAnswer.pageOrientation.applied` 报实际转了多少 | ✅ 已接 |
| **原图保真** | `ocr.ts` 内部转正 + `unturnBox` 回原帧；`masking-media` **转正 → 打码 → 转回** | 出去的图与用户手上那张同朝向（只应用 EXIF）；几何在“文字水平”的帧里算 | ✅ 已定 |
| **整页方向模型** | `cli-tools/ocr.ts` + `models/ocr/doc_ori.onnx`（`PP-LCNet_x1_0_doc_ori`，6.8 MB） | 四候选取“判为 0 最自信”的那个转向（~40 ms），识别前转正；长条先补白成页比例；`OcrAnswer.pageOrientation.applied` 报实际转了多少 | ✅ 已接 |
| **预览还原** | `SessionManager.restoreTextForSession` + `GET_SESSIONS` / `LIST_CONVERSATIONS` | 列表与分段列表的 `preview` 来自掩码文件，返回前用映射表还原 | ✅ 已接 |
| **重建上下文带图** | `attachment-bytes.ts` + `getBranchSeedImages` | seed 生效时（压缩 / 回卷 / 开脱敏）把**最近 2 个用户轮次、最多 4 张**图作为附件并入本轮，走同一条打码链 = **重掩而不是丢**；图片字节三级回退 `base64 → storedPath → resizedBase64`，全无则显式报错 | ✅ 已接 |
| **拒绝的人话** | `CodedError('MASKING_REFUSED')` | 残余 / 过大 / 检测失败三种分别是不同句子，日志留 code 与计数 | ✅ 已接 |
| **关掉即还原** | `masking/transcript.ts` + `SessionManager.restoreTranscriptAfterMasking` | 关闭脱敏时把内存与磁盘**一起**换回明文（纯字典替换，不跑检测）；磁盘先备份 `session.jsonl.pre-restore`；映射解析不了的占位符保留并计数上报 | ✅ 已接 |
| **映射表密钥** | `masking/codec.ts` | 密钥文件 `~/.craft-agent/masking.key`（32 随机字节，0600，首次使用时生成），**不绑定机器身份**；无第二把钥匙、无迁移路径 | ✅ 已接 |
| **表写入去重** | `MaskStore.save` 的签名比对 | 载荷没变就不落盘（AES 每次随机 IV，所以"文件字节没变"就是"没写"）；掩码每次派生后都要提交，多数提交没有新实体 | ✅ 已接 |
| **映射表读不出来要说** | `readSessionMaskMap`（三态：`ok` / `none` / `unreadable`）+ `noticeMaskMapUnreadable` | 显示路径打开转录时若表不可读，插一条一次性 info（`maskMapUnreadable` 持久化，不重复）；失败不缓存，修好钥匙文件后无需重启 | ✅ 已接 |
| **PDF 换路** | `agent/masking-media.ts` | `pdf: text` 逐页文本/OCR；`pdf: image` 逐页渲染后走标准图片掩码；永不发原 PDF | ✅ 已接 |
| **call_llm 图片** | `llm-tool.ts` 两条附件路径 | push 前调用 session 的图片掩码器 | ✅ 已接 |
| **落库掩码** | `SessionManager.enqueuePersist` → `maskStoredSession`（按会话合并 + 消息级缓存） | 写盘前掩 `content` / `toolResult` / `toolIntent`，`toolInput` 只替换已知值；失败拒绝写盘 | ✅ 已接 |
| **惰性升级** | `SessionManager.getOrCreateAgent` → `upgradeTranscriptForMasking` | 解析设置 → `upgradeHistoryForMasking`（user / 工具结果跑检测，assistant / `tool_use.input` 只做已知值替换）→ 丢 `sdkSessionId` → 以掩码历史播种 → `transcriptMasked = true` → 持久化 | ✅ 已接 |
| **开关关闭后重开** | 同上（创建分支） | `enabled = false` 时把 `transcriptMasked` 复位，下一次打开重新升级（关闭期间写入的是明文） | ✅ 已接 |
| **展示还原** | 会话消息 RPC（`GET_MESSAGES` / `SEARCH_MESSAGES` / `GET_QUESTIONS`）→ `restoreMessagesForDisplay` | 读映射表只还原返回给 UI 的副本，不回写存储；开关关闭后仍可还原 | ✅ 已接 |
| **工作区默认** | 同上（`loadWorkspaceConfig().defaults.masking`） | 逐字段：会话覆盖 → 项目 → 工作区 → 关；词表逐条覆盖 | ✅ 已接 |
| **重启签名** | `runtime-config.ts` + 两处 `sigInput` | 指纹只在 `enabled` 时为非空，默认关的行为与此前完全一致 | ✅ 已接 |
| **trace 接线** | `agent/trace-hook.ts` → Pi（`send` 前 + `message_end`）、Claude（两个真实分支 + assistant 消息） | 模型请求/回答记**掩码后**的 payload；工具条目同时记真值与掩码值（`input`/`maskedInput`、`result`/`modelResult`），`egress` 在还原点记交给工具的参数；**默认一直开**（每轮几 KB），`CRAFT_TRACE_REQUESTS=0` 是唯一关闭口；写失败不影响对话 | ✅ 已接 |
| 用户消息、附件 | `packages/shared/src/agent/claude-agent.ts:2770` `buildSDKUserMessage`、`:2721` `buildTextPrompt` | 整段 prompt 走掩码；附件名按 prose 检测、`storedPath` 保持字面量 | ✅ 已接 |
| 系统提示 | `packages/shared/src/prompts/system.ts:555` `getSystemPrompt`，调用点 `claude-agent.ts:1414` | 动态片段（偏好、项目记忆、`details`）在拼装前已掩码；静态说明不检测 | ✅ 已接（静态部分不检测） |
| 工具定义 | 同一处 `options` 装配（`mcpServers` / 内置工具） | **原样跳过**：描述是静态文本（我们的或 MCP 源提供的），与用户文件无关；`name`/schema 同样不动 | ✅ 已定 |
| `call_llm` | `packages/shared/src/agent/llm-tool.ts:228` `buildCallLlmRequest` | 内容、文件名、图片都掩码；绝对路径限制在会话目录 + workspace 内 | ✅ 已接 |
| **小模型调用**（摘要、标题、连接测试、大结果摘要、分支回退） | `runMiniCompletion`（Claude / Pi 两端） | 会话 runtime 在出口统一掩码；抛错即拒绝，不回退明文 | ✅ 已接 |
| **远程迁移（bundle）** | `exportSession` / `importSession` + `masking.map` | 消息保持掩码，`masking.map` 随 bundle 走，`transcriptMasked` 作为内容事实复制；源 `masking` 覆盖不复制，目标工作区配置说了算 | ✅ 已接（见 §12） |
| **迁移摘要** | `exportRemoteSessionTransfer` | bundle 路径保留源占位符（map 在包里）；纯摘要路径源端还原、目标端重掩 | ✅ 已接（见 §12） |
| **设置变更即时生效** | `masking-hook.runtimeFor` 指纹 + `SessionManager.setSessionMasking` | 词表/类型/开关变化时重建 runtime 并清空已掩码消息缓存，不再等重启 | ✅ 已接 |
| **子会话 / 分支继承** | `CreateSessionOptions.masking` → `createSession` / `onSpawnSession` / branch | `spawn_session` 透传父会话的会话级 override；fork/branch 未显式指定时继承源会话；未指定时仍让工作区/项目默认保持动态 | ✅ 已接 |
| 工具结果 | Claude `PostToolUse` → `updatedToolOutput`；Pi 子进程 → 主进程 `mask_tool_result_request` | 文本全量检测、图片标准掩码；失败以 `⟦MASK-REFUSED⟧`/拒绝结果收口 | ✅ 已接 |
| 工具参数 | `claude-agent.ts` 的 PreToolUse 管线（`:1477` 已用 `updatedInput` 换图片路径）；Pi 主进程 `handlePreToolUseRequest` | 还原 + 校验 | ✅ 已接 |
| 助手文本 | 落盘：`maskStoredSession` 对 `content` 走完整检测（按消息指纹增量缓存）；历史升级路径中 assistant 只做已知值替换；渲染时用映射表还原 | 替换 / 还原 | ✅ 已接（流式增量仍是占位符，`text_complete` 时替换） |

**Pi 后端有等价机制**，不用重写：`packages/pi-agent-server/src/index.ts:328` 的 `pendingPreToolUse` 响应里带 `input`（可改写），`:423` 的 `largeResultGate` 客户端负责"大响应摘要"——两处与 Claude 的 hook 一一对应。

---

## 4. 占位符与映射表

```
⟦PER-7QX2M⟧  人名      ⟦PHN-K2L8P⟧  手机/座机
⟦ORG-3M2FW⟧  机构      ⟦EML-5R3TZ⟧  邮箱
⟦ADR-9WP1K⟧  地址      ⟦IDN-8N4CJ⟧  身份证
⟦BNK-6H2QR⟧  银行卡    ⟦PWD-4V7MD⟧  密码/token
```

`id = base32(HMAC_SHA256(salt, type + 0x00 + 原文))[:5]`

- **不用序号**：序号是有状态的，要在并行工具调用、重试、`rewind`/`fork`、会话合并之间保持一致。内容派生天然幂等，这几个场景全部消失。
- **盐按会话生成**：同一人在两个会话得到不同 ID，服务商无法跨文档关联；会话内永远一致。
- **类型留在前缀**：去掉类型，模型写不对"某人表示"还是"某机构发布"。而类型不构成新泄露——上下文本来就在说这件事。附带好处：模型抄错类型时 ID 仍在，**按 ID 还原**并记录该信号。
- **碰撞**：5 位 base32 是 33M 空间，100 个实体约 0.015%；命中即确定性加长一位。
- **解析比生成宽松**：正则接受 4 位以上，所以改了长度设置之后，旧会话里的占位符仍然能还原。

**存储**：追加式 `id → 原文`，与会话同级。加密**复用现有实现**——`packages/shared/src/credentials/backends/secure-storage.ts` 的 AES-256-GCM + PBKDF2（密钥取自 OS 硬件 UUID），它本来就是纯 Node、不依赖 Electron，所以脱敏模块可以待在 `packages/shared`。`rewind`/`fork` 复制盐与字典；`startNewConversation` 只换 `conversationId`，**映射按会话持有、不重建**——否则摘要带过来的占位符在新一段里还原不回去。

---

## 5. 接口

```ts
// packages/shared/src/masking/types.ts
export type EntityType = 'PER' | 'ORG' | 'ADR' | 'PHN' | 'EML' | 'IDN' | 'BNK' | 'PWD';
export interface Span { start: number; end: number; type: EntityType; score: number }

export interface MaskMap {
  readonly salt: Uint8Array;                       // 每会话一份
  readonly entries: ReadonlyMap<string, { value: string; type: EntityType }>;
}

// detect.ts —— 正则负责结构化，模型负责人名/机构/地址（12.3 MB int8，见 research/）
export function detect(text: string, opts: DetectOptions): Promise<Span[]>;
```

模型层有一个**实测出来的服务约束**：它在 **128 token 处断崖**——尾部人名在 125 字以内能找到，166 字就丢。原因是训练时 `max_len=128`，模型不推广到训练窗口之外。

所以切块固定为 **120 字 + 24 字重叠**（重叠是为了让跨边界的人名至少完整出现一次）。不要为了"效率"把 token 预算调大；`onnx-detector.test.ts` 里专门有一条测试锁住这个行为，调大会直接失败。

#### 决策记录：不扩到 512

基座的 `max_position_embeddings` 是 512，所以"扩到 512"在架构上可行。**决定不扩**，三条理由：

1. **512 的样本只能是编的。** 语料平均 37 字（CLUENER）、43 字（pii-bench），最长 105。要凑 512 只能把互不相干的句子拼起来，那是人造文档，模型会学到只在拼接里成立的模式。真实长文档手里没有。
2. **小模型在长上下文里会衰减。** 12 层、hidden 256，512 token 时注意力摊到 4 倍的位置上；很可能长尾勉强能标，而短而干净的样本精度下降——后者是生产里的绝大多数。
3. **边界有更便宜的解法。** 120 + 24 重叠已经让跳边界的实体至少完整出现一次；512 只把边界从 334 个降到 83 个，代价是重训、重新量化、全量重测，而 int8 在长序列上的误差尚无人量过。

**重新考虑的触发条件**：手里有真正的百篇级长文档（千字以上），能测出边界到底丢多少。在那之前，"想把 token 数调大"不是理由。

```

// mask.ts —— 纯函数：同一段文本掩两次结果逐字节相同
export function mask(text: string, map: MaskMap): { text: string; added: string[] };
export function unmask(text: string, map: MaskMap): { text: string; unknown: string[] };

// store.ts —— 加密落盘，随会话
export class MaskStore {
  static open(sessionPath: string): Promise<MaskStore>;
  map(): MaskMap;
  save(): Promise<void>;
}
```

`unmask` 的返回值带 `unknown`（模型编出了不存在的占位符）——UI 要能说"这三处还原不了"，而不是静默留着。

### 结构安全：在哪里改、怎么改

有两个层次，混在一起就会把协议写坏。

| 层 | 例子 | 谁保证合法 |
|---|---|---|
| **协议** | 请求体 JSON、`tool_use.input`、`tool_result` 的包装 | 我们，绝不能坏 |
| **负载** | 一个 `.json` 文件的正文、MCP 返回的 JSON 串 | 本来就不是我们的结构 |

#### 协议层：先解析，在对象上改，序列化器转义

```ts
// 对
const body = JSON.parse(raw);
walkStrings(body, mask, { skip: PROTOCOL_KEYS });
const out = JSON.stringify(body);

// 错
raw.replaceAll('周敏', '⟦PER-7QX2M⟧');
```

在原始 JSON 文本上做替换是危险的，三个原因：

1. **可能命中结构**：`{"type": "person"}` 里的 `person` 被当实体掩掉，协议就废了。
2. **可能命中裸值**：`{"phone": 13812345678}` 替换成 `{"phone": ⟦PHN-K2L8P⟧}`，**不是合法 JSON**。
3. **转义**：Windows 路径在 JSON 里是 `C:\\Users\\x`，在原文上替换要自己处理 `\\`；在对象上改由 `JSON.stringify` 负责。

占位符本身只含 `⟦ 类型 - ID ⟧`，没有 `"`、`\`、控制字符，所以插进字符串值里天然安全。

`walkStrings` 必须带 denylist，否则 `type` / `role` / `model` / `id` / `tool_use_id` / `media_type` / 工具定义里的 `name` 都会被掩。**负载层不跳过任何东西**——那里 `name` 就是一个字段，该掩还得掩。

#### 还原：在对象的值上做，不对原始 JSON 文本做

`updatedInput` 的类型是 `Record<string, unknown>`、`PostToolUseHookInput.tool_input` 是 `unknown`——**SDK 交给我们的已经是对象**。

```
模型输出 JSON → SDK 解析 → 我们拿到对象
            → 在字符串值里还原 ⟦PER-7QX2M⟧ → 返回对象 → SDK 自己序列化
```

**不存在"先还原再解析"这个选项**：那等于把真值拼进 JSON 源文本，而真值可能含 `"` 或 `\`，立刻坏掉。

#### 负载层：当不透明文本，并接受它会变非法

工具结果如果是一个 JSON 文件的正文，按文本掩会出现：

```json
{"name": "周敏"}        →  {"name": "⟦PER-7QX2M⟧"}   ✓ 仍是合法 JSON
{"phone": 13812345678}  →  {"phone": ⟦PHN-K2L8P⟧}     ✗ 非法
```

**只有裸标量会坏**——而号码、日期、证件号恰好是我们最想掩的那些。三个选择：

| 方案 | 代价 |
|---|---|
| **当不透明文本，接受它变非法**（选这个） | 模型一般把它当文本读、不重新解析；真解析了会报错，但那是"被掩过"的可见结果 |
| 检测到负载是 JSON 就先解析、把裸值改成字符串占位符、再序列化 | 要承诺理解负载格式，XML/YAML/CSV 还得各写一套 |
| 只改字符串叶子、裸标量放过 | **号码泄露**，不可接受 |

选第一条的理由与"不碰网络层"是同一条：**不承诺理解它，就不必对它负责**。代价是几个真实会发生的输入（含号码的 JSON 配置）在掩码后不再合法——这是可接受的，因为它本来就该被视为"这段内容被替换过"。

---

## 6. 附件与图片

实现在 `packages/shared/src/agent/masking-media.ts`（编排）+ `masking/image-policy.ts`（哪些像素留）+ `masking/image.ts`（怎么盖）。三块分开是刻意的：`masking/` 不依赖 sharp、不依赖文档引擎，所以规则可以脱开模型测。

### 映射表用哪把钥匙（2026-12-05 修正）

原实现用 `getMachineIdentity()`（Windows `MachineGuid` / macOS `IOPlatformUUID` / Linux `machine-id`）派生密钥，"拷走目录也读不出值"。这个取舍是错的：**目录里本来就有原图**，能拷走的人已经拿到了明文；而换来的代价是重装系统、换机器、换主板之后，**每一份转录里的占位符都永久读不回来**——映射表里的值是全世界唯一的一份。

现在密钥是 `~/.craft-agent/masking.key`（32 随机字节，0600，首次使用时生成）：

- 跟着用户的数据目录走 → 重装、换机、迁移都不丢；
- 分享/同步**单个 workspace** 时仍然不带它 → 密文还是密文；
- 读不出来时**抛错而不是当成空表**——空表会把每一处历史占位符悄悄变成"未知"，而"关掉即还原"正依赖这张表；
  - 但显示路径过去把"没有表"和"表打不开"混成一个 `undefined`：用户只看到占位符，不知道值已经永久丢了。现在 `readSessionMaskMap` 返回三态，`SessionManager` 在打开转录时把 `unreadable` 变成一条一次性的 info 消息（`maskMapUnreadable` 持久化），并把 errno 从 `MaskStore.open` 带出来以区分"缺失"与"损坏"；
- **没有迁移代码**：开发阶段只有这一种密钥格式，为没人发布过的旧格式留回退路径等于给自己加负担。

### 开关的语义：开 = 掩，关 = 还原（2026-12-05 定）

早先"关掉只清标志、历史保持占位符"的写法制造了一个死胡同：文本回不去、图片却是原文，同一个会话一半占位符一半明文，模型既读不到真值也无法自洽。

现在关掉就是真的关掉：

- **内存与磁盘一起还原**——只改磁盘没有意义，因为内存是每次保存的源，下一轮就会把占位符写回去；
- **纯字典替换，不跑检测**：`restoreTranscript` 用 map 把 `⟦PER-RT273⟧` 换回值，一条消息一次 pass，成本可忽略；
- **解析不了的保留原样并计数上报**——这是 map 的属性，不是开关的属性（显示层一直有同样的限制）；写盘前留一份 `session.jsonl.pre-restore`，因为"字典错一次"的后果是内容被写错，而不只是少几个值；
- 还原后再打开脱敏会走完整的检测路径（不是已知值替换），40k 字约 1.2 s，一次性。

**为什么它安全**：脱敏关着的时候明文本来就是允许的；还原发生在用户明确关闭之后，且是显式动作（会话记录里有那条 info 提示）。

### 重建上下文时图片怎么办（2026-12-05 定）

seed（压缩、回卷、打开脱敏开关）会把 transcript 压成**一段文本**，图片原本根本进不去——不是被过滤，是那条路没有图片通道。于是"关掉脱敏再打开"或"压缩一次"之后，一场以截图为主的对话会变成"一场关于空气的对话"。

决定：**不做占位符 + 按需重读**（重读路径可能绕过掩码，且模型会"假装看过"），改成最朴素的一条——**seed 时把最近 2 个用户轮次里的图（最多 4 张）作为附件并入这一轮**，于是它们走和普通附件完全相同的 `pictureBytes → maskImageForEgress`：

- 打开脱敏 = **重掩后重发**，不是丢；
- 更早的图不带（1.5–2k token 一张，文字早已不再指代它们）；
- 队列恢复仍然能出图：`pictureBytes` 的三级回退让"只有文件"的附件也能发。

### 一张图片：只保留标准模式

> **2026-12-06 定并已实现**：图片只保留“标准模式”，白名单/整页涂黑已删除。只遮 PII span 与印章盒（`seal` 设置默认开、可关）。**签名不做检测、分割或任何专项处理，产品层不提及“签名”**；OCR 若把签名读成文字，就按普通文本走 PII 检测，读不出则保留。

标准模式只做两类处理：

- **PII**：所有 OCR 行都跑检测，命中 span 才出框；没命中的正文、页边、表格线原样保留。
- **印章**：layout 的 `seal` 盒作为唯一保留的“整块覆盖”。`seal: true` 时盖整枚印章；`seal: false` 时连 layout 都不调用，只留 PII span。印章中文案若被 OCR 读成普通文字，仍会走 PII 检测。

**失败即拒绝**：OCR 失败拒绝；`seal: true` 时 layout 失败也拒绝；`seal: false` 不调用 layout，因此不受它影响。**不允许退回原图**。

**切换 `seal` 的代价**：文本历史缓存的指纹不含 `seal` / `pdfPageWidth`，所以不会重跑历史文本；图片叠加层、内存缓存和后端 runtime 指纹包含 `seal`，下一轮发送或 seed 会按新开关重掩。已经只存在于后端 transcript 里的旧图片块不会被主动重写——这是“旧图下次重掩”，不是全量历史重放。

同一个模块还加了两条性能约束：

- **结果缓存 + 持久叠加层**（2026-12-05）：`maskImage` 被拆成 `base ⊕ overlay`。**overlay 才是要留的那一半**——几 KB 的块与占位符字形，透明 PNG，不含任何值。存到 `sessions/<id>/mask-overlays/<图片哈希>-<设置指纹>-<salt哈希>.png`，命中即合成，**完全跳过 OCR / layout / 实体检测**。实测（700×560 登记表）：合成 **15 ms**、叠加层 **2 KB**；未命中时才付 665–840 ms 的识别。键含设置指纹与 salt：换词表/样式/映射/印章开关就是另一层，旧层不会被误用（每张图最多留 2 层，按 mtime 清理）。内存里另有 8 条 LRU 覆盖同进程内的重复。
- **一次解码**：整页方向与识别共用同一份 raw（此前各解一次，多花 90–130 ms/张）。

实测（700×560、20 行登记表）：默认 580 ms，`--precise` 672 ms。

### 一张图片：一次 MaskImageForEgress 的六步（标准模式）

```
1. 缓存                                                   8 条 LRU，按像素+设置+salt
2. 叠加层命中   mask-overlays/<图哈希>-<设置>-<salt>.png    命中 → 合成，15 ms，跳过 3–5
3. ocr（seal 开时并行 layout）                              media-analysis.ts → img-tool text|layout
4. runtime.maskLines                                       所有 OCR 行都过检测，取 PII span
5. renderOverlay                                           PII span 子框 + 印章盒 → 一张透明 PNG
6. 转回存储帧 → 落盘 → 与交付的那份原图合成
```

**方向是两套坐标**：OCR 行框在存储帧，几何在转正帧里算。`text-geometry.ts` 的 `turnBox` 先把框送进转正帧，算完再把 overlay `rotate(360 - turn)` 转回存储帧。少了前一步，侧放页面上的号码只会被切掉一条横带——这是 2026-12-06 修掉的旧问题。

### 粒度：整行 → 每个 span 一个子框（2026-12-05）


早期实现一行只出一个 region（取 `outcome.spans[0]`），同一行里的姓名和手机号会被第一个类型吃掉。现在按 `masking/text-geometry.ts` 的 `spanBox` 逐 span 出框：字符区间 → 行内比例（按字符类别估字宽）→ 用像素墨迹收紧。实测中心命中 ~95%，紧度 xIoU 天花板 ~0.6（相邻字形无墨隙），所以产出单位是 **span 框**而不是逐字框。

### 失败即拒绝

图片路径上每一处失败都是拒绝，不允许退回原图：

| 情形 | 处理 |
|---|---|
| 边长 > 4096 或像素 > 4000 万 | 拒绝 |
| 打码后 > 20 MB | 拒绝 |
| OCR / layout 任一失败 | 拒绝 |

### PDF：永远不发原文件，且逐页决定形态（2026-12-05 改）

`maskPdfForEgress` 不再有全局的 `pdf` 模式，形态由每一页自己决定：

| 页面 | 做法 | 代价 |
|---|---|---|
| 有可用文本层 | 取文本层，跑文本掩码 | 丢版面 |
| 无文本层（扫描页 / 整页图片） | 按 `pdfPageWidth` 渲染，再走标准图片掩码 | token 更贵 |

同一份 PDF 可以一部分页是文本、一部分页是图片，`contentBlocks` 里混排即可。
页数上限 100；需要渲图的页渲染或打码失败 → **拒绝**；文本页掩完有残余 → **拒绝**。

### EXIF 与朝向（2026-12-05 定稿）

三条规则，缺一条都会错位：

1. **交付的图只听 EXIF**。`sharp().rotate()` 应用 Orientation 并剥掉元数据（顺带去掉 GPS/相机信息）；用户倒着拍的照片不会被我们"顺手扶正"。
2. **转正是为了读**。`readText` 内部把页面转正再识别，但**所有行框在返回前用 `unturnBox` 映射回存储帧**，`width/height` 也报存储尺寸。
3. **打码是「转正 → 打码 → 转回」**。不能直接在存储帧打：`spanBox` 假设字符沿 x 前进，侧放页面的一行在存储帧里是竖条，字符区间会被算成 x 方向的窄边（实测号码 span 框"高=整行 337px、宽=36px"），墨迹基本没盖住。转正帧里算几何，结果再 `rotate(360 - turn)` 转回，两个问题一起消掉。

方向由两个模型分工：

| 模型 | 判什么 | 实测 |
|---|---|---|
| `PP-LCNet_x1_0_doc_ori`（6.8 MB） | 整页 0/90/180/270，**四候选投票**（各转一次、取"判为 0 最自信"），长条先补白成页比例 | 800×320 四向全中；真实登记表转 90° → 0.92、20 行全读；分类 24–43 ms + 一次解码 |
| `PP-LCNet_x0_25_textline_ori`（1 MB） | 每 crop 0/180，**默认关**，只有打码链 `--precise` 打开 | 倒置行：关 `0008EL008EL三`(0.84) / 开 `张三13800138000`(1.00)；+7–9 ms/行 |

为什么整页模型处理不了裁剪图：**它读的是版面，不是字形**。同一行倒置字原样喂进去 → `0`(0.431，错)；把同样的像素贴到页比例白纸上 → `180`(0.921，对)。字形一个像素没变，只是有了页边与页眉页脚。所以 `shapeForPage` 会对长宽比不在 0.65–1.55 的"条子"先补白。

**用四候选投票而不是读标签**：四类是在页框上定义的，补过白的条子对同一角度给出相反的旋转约定（按标签转 → 文字 180° 倒着出来）。`pageOrientation.applied` 报的是**实际转了多少**——"发现的角度"没有唯一含义（转 90 和转 270 都能让同一条竖排变正）。
### 实测性能（700×560 登记表，20 行）

| 环节 | 时间 | 备注 |
|---|---|---|
| 图片掩码（未命中） | **665–840 ms** | `img-tool text --max-side 1600 --precise` + layout + 实体检测 |
| 图片掩码（命中叠加层） | **15 ms** | 合成，层 2 KB |
| 整页方向判断 | 24–43 ms 分类 + 一次解码 | 四候选投票 |
| 行方向（`--precise`） | +7–9 ms/行 | 只在打码链开 |
| NER 增量 / 全量 | 50 ms（2k 字）/ 1.2 s（40k 字） | chunk cache |
| 开关关闭时的还原 | 一次 pass + 一次写盘 | 纯字典替换，不跑检测 |

## 7. 开关

### 默认关，没有任何隐式判定

**全局默认 `off`。** 不看连接、不看模型、不检测内容——没有任何一层会在用户没点的情况下替他把掩码打开。

| 层 | 值 | 说明 |
|---|---|---|
| 全局 | `off` | 唯一默认 |
| 工作区 `WorkspaceConfig.defaults` | `on` / `off` | 新会话的默认 |
| 项目 `ProjectConfig` | `on` / `off` / 继承 | 同 `agentEditing` 的写法 |
| 任务 / 自动化 spec | `on` / `off` | "客户资料整理"这类任务可以在创建时就声明 |
| 会话 `SessionMetadata` | `on` / `off` | 用户实际拨的那个 |
| 图片 / PDF | 图片只遮 PII span；`seal` 开关控制是否整枚盖印章；PDF 逐页自动选文本或页图；`pdfPageWidth`（1240）只影响需要渲图的页 | 与总开关同组；关闭时不可编辑 |
| 拦截音频 `audioFiltering` | `on` / `off`，默认 `on` | 开启时原始音频不发往云端 ASR 与云端多模态模型；关闭是显式放行，文本与图片仍按总开关脱敏 | 与总开关同组；关闭时 UI 显示影响提示 |

优先级照抄 `SessionManager.ts:3747` 已注释明确的模式：`caller override → workspace default → global default`，即**会话 → 项目 → 工作区 defaults → 全局**。

**工具描述完全跳过。** 内置工具说明和 MCP 源提供的描述都是静态文本，不是用户文件内容；对它们跑检测只会把示例路径、示例参数改成占位符（误杀），并白白付出 NER 成本；做已知值替换也可能因为词表里的普通词把说明改得读不懂。runtime 对 `description` 显式传 `descriptions: 'skip'`，`toolDisplayName` 也一律跳过，`name` 与 schema 从不改。真正需要处理的是用户消息、工具结果和项目记忆这些“由人/文件产生”的动态文本。

**连接不是开关，也不参与判定。** 早先设计里"本地模型自动不掩"的闸门被去掉了——那是一条用户看不见的隐式规则，而且它会制造一条泄露路径（见下）。本地模型要不要掩，由用户自己决定，UI 不做任何暗示。

**关闭 = 零开销**：不加载模型、不跑检测、不占内存。

### 打开时：发送路径上的惰性升级（不换对话）

默认关意味着：打开的那一刻，历史里通常已经有明文。原方案在这里强制新开一段对话——用户会看到对话被切断，而缓存照样全废。现在改为**惰性升级**：开关只翻标志位，重写发生在下一次真正要发出去的时候。

```
触发：masking.enabled && !session.transcriptMasked
```

步骤（顺序不能换）：

1. 读历史 → `neutralizeMessages(messages, map)`：user 消息与工具结果**跑检测**（`maskForRequest`），assistant 与 `tool_use.input` 只做**已知值替换**（`replaceKnownValues`）。
2. 用**同一份**结果构造请求（丢弃 `sdkSessionId`，以掩码历史播种）→ 发送。
3. 发送成功后写回 `session.jsonl`，header 置 `transcriptMasked: true`。写失败不回滚：header 没置位，下一轮重做一次（替换幂等）。
4. 这一轮结束时产出迁移报告：「掩了 N 条 user、M 条工具结果、替换 K 处已知值，跳过 J 条 assistant」。

**为什么不在开关时做**：一次 UI 动作去重写整个文件，中途失败会留下半掩码的转录；而“开了又立刻关”也已经改过库。放在发送路径上，没发过就等于没发生。

| 转变 | 处理 |
|---|---|
| 关 → 开，历史非空 | 下一次发送时惰性升级，**不新开对话** |
| 关 → 开，历史为空 | 纯开关 |
| 开 → 关 | 新消息明文，旧消息保持掩码；映射表不随开关删除 |
| 子字段变化（`terms` / `pdf`） | 只影响后续内容，历史字节不动 |

**代价：开后的第一轮必然一次 cache miss**（前缀变了），之后恢复命中。这比“新开对话”便宜——后者是整段前缀作废，而且对话断开。

**顺序要求**：`preview`（`extractPreview`）必须**由掩码后的消息算出**。反过来就是“正文掩了、预览还留着原文”——每保存一次都会写一遍。

### 7.1 assistant 与参数里的明文

“assistant 不跑检测”是对的：开着的时候它只见过占位符。但**升级那一刻之前**的 assistant 消息是在明文状态下生成的，它可能复述“张伟”。一律跳过会把明文永久留在转录里，而且模型能从历史里把 `⟦PER-…⟧` 和真名对上——占位符当场失效。

所以按“发现方式”分，而不是按角色分：

| 对象 | 做法 | 为什么 |
|---|---|---|
| user 消息、工具结果 | 检测 + 掩码 | 内容是用户/文件给的原文 |
| assistant 文本 | **只做已知值替换**（map 里的 `value → ⟦TYPE-ID⟧`） | 不发明新掩码，就不会误伤模型的话；同时消除“同一实体两种形态” |
| `tool_use.input` | 同上 | 参数可能是真实路径/命令，跑检测会把命令改坏 |
| 短值（< 2 字） | 不替换，只报告 | 一个字会把整句改写掉 |

这一步是 `replaceKnownValues` / `neutralizeMessages`，幂等，因此升级可重试。

### 开关的变更要重建 agent

掩码开关决定子进程里发什么，属于"影响已创建运行时"的字段。它应当进 `buildRestartRequiredSignature`（`runtime-config.ts:55`）：签名漂移即 dispose + 重建。否则改的只是标志位，实际请求仍走旧行为。

（对"关 → 开"来说，重建本来就被新开对话覆盖；这一条主要防"开 → 关"和将来加的其他字段。）

### 三个必须显式照顾的入口

| 入口 | 要求 | 不做的后果 |
|---|---|---|
| 任务 / 自动化 spec | 可声明 `masking` | 每次都要靠人记得开 |
| `spawn_session` | **强制继承父会话**（✅ 已接：`onSpawnSession` 透传 `masking`） | 父会话掩着、子会话不掩，同一份文档原样外发——用户看不见子会话 |
| `rewind` / `fork` | 随会话复制（✅ 已接：未显式指定时继承源会话的 `masking`） | 分叉出的会话丢掉设置，占位符还原不回去 |
| 远程迁移（到另一个工作区） | bundle 带 `masking.map` + `transcriptMasked`；**不**带源会话的 `masking` 覆盖 | 目标工作区无法按自己的开关处理，或把源工作区的策略带过去越权 |

### 明确不做的

- **主动提示**：不检测内容来"建议开启"，不弹任何"要不要脱敏"，不写解释文案。开关是个开关，用户不看就不知道——这是产品定位，不是遗漏。
- **单条消息「这次不脱敏」**：一旦允许单轮发明文，模型的下一步参数就带真值，又随历史重发。
- **单个附件「这份不脱敏」**：更隐蔽——用户以为"这是公开材料"，但模型可能把它和同一会话里的敏感内容关联起来。

## 8. 失败模式

| 情形 | 后果 | 处理 |
|---|---|---|
| 模型改坏占位符（`PER-7QX2M` → `PER-7QX2M0`） | 还原不了 | 按 ID 前缀匹配 + 记录 `unknown` |
| 模型编出不存在的 ID | 同上 | 留在文本里并报告，不猜 |
| 同一文件走 `Read` 和 `call_llm` 两条路 | 后者从磁盘重读、内联进 prompt | 两处都掩 |
| `office`/`text` 的路径信息带文件名 | 文件名外发 | 照掩；靠 PreToolUse 还原后仍可 `Read` |
| 检测漏掉一个名字 | 静默泄露 | **无法消除**——交付时必须给"本次掩了什么"的报告 |
| PDF 扫描件 OCR 失败 | 用户以为处理过 | 拒绝，不发原文件 |
| **掩了结果、却不还原参数** | 任何吃标识符的工具全部失效 | 两件事必须同批实现（见下） |
| **把还原放在传输层** | 远端收到占位符，没有任何东西能还原它 | 还原只在工具分派边界做 |
| **对 `device_tool` 做跨设备掩码协调** | 远端没有映射表；即使有，盐不同也解不开 | 远端只收真值，掩码全部在本机 |
| **检测器抛错**（模型加载失败、正则崩了） | 字段原样出去 | **拒绝发送** `MASKING_FAILED`；只有显式 `onFailure: 'redact'` 才用可见标记继续 |
| **掩完仍有结构化值**（手机、身份证…） | 用户以为掩了 | **拒绝发送** `MASKING_RESIDUAL`——这是我们唯一能自证的失败 |
| **字段太大没检查** | 尾部整段没扫 | **拒绝发送** `MASKING_TOO_LARGE`，不降级 |
| **映射表写不进加密存储** | 占位符之后还原不了 | 发送前就拒绝；宁可这一轮不成 |
| **图片打码失败** | 原图发出去 | 拒绝；不发未打码的图 |

### 8.1 开关打开后，任何降级都是"拒绝"，不是"计数"

上表前四条是同一件事的四种形态：**开关开着、明文照样出去**。所以它们不是日志里的一行，而是调用方的阻塞条件：

```ts
const result = await maskPayload(payload, { map, terms })
if (!result.ok) {
  // 不要发送。result.failure.code 是可上报的枚举，
  // failure.field 是字段路径，消息里不含任何原文。
  throw result.failure
}
send(result.payload)
```

`maskPayload` 的返回类型是联合类型，TypeScript 会强迫调用方处理 `ok: false`——这比"记得看 report"可靠。

两个细节：

- **错误里没有原文**：`MaskingError` 只带 code、字段路径和计数。失败消息本身不能再变成一条泄露。
- **`redact` 是我们的第二选择**：有些调用（例如后台摘要）宁可让这一轮过去，也不愿把整段对话卡住。那时字段被换成 `⟦MASK-REFUSED⟧`——模型看得见"这里缺东西"，不会再假装知道。

### 8.2 出口清点（2026-12-05）

| 出口 | 出去的东西 | 现状 |
|---|---|---|
| 主请求（文本 / 系统提示 / 工具结果 / 图片） | — | ✅ 已掩 |
| `call_llm` 的图片 | 图片 | ✅ `maskOutboundImage`（Claude 与 Pi 都覆盖） |
| `call_llm` 的**文件文本** | 附件原文 | ✅ 新增 `maskText` 钩子 |
| `call_llm` 的 `prompt` | 模型自己写的 | **刻意不掩**：它只见过占位符，再掩一次是空操作 |
| 小模型调用（标题 / 摘要 / 大结果 / 分支回退 / 连接测试） | 提示词 | ✅ `runMiniCompletion` 在 Claude / Pi 出口按会话 runtime 掩码；没有 runtime 的临时 agent 由调用方先掩 |
| `understand_tool` 的帧 | JPEG | ✅ 帧走 `maskImage`、转录走 `maskText`；原始音频默认只在本地 omni 模型时允许，关闭拦截音频后放行云端多模态模型 |
| 录屏音轨 / `asr_tool` 云端 | 音频 | 默认拒绝（拦截音频开启）；关闭拦截音频后显式放行，转写文本仍按映射掩码 |
| `spawn_session` / `send_agent_message` | 文本 | `spawn_session` ✅ 继承父会话 masking；`send_agent_message` 的正文由模型写成占位符，风险低（未单独掩） |

关键区别：**模型写的字已经是占位符，工具从磁盘读出来的才是新明文**。要掩的是后者。

### 8.3 出口拿不到凭据就发不出去

上面所有拒绝都假设"调用方调了掩码"。遗漏一个出口（新增的 provider、一次临时拼的请求）时，什么都不抛——这正是最难发现的一类静默失效。

所以 `maskPayload` 成功时签发的不是裸 payload，而是 **`MaskedRequest`**：品牌符号是模块私有的，外部造不出同样形状的对象（`{ payload }` 字面量过不了类型，也过不了 `isMaskedRequest`）。出口统一走：

```ts
const body = unwrapMasked(request, { required: masking.enabled })
```

`required: true` 时，任何不是 `MaskedRequest` 的东西直接 `MASKING_DISABLED`——**漏掉的调用点会当场失败，而不是悄悄发出去**。`required: false`（开关关着）原样放行，零开销。

凭据里带 `requestId`、`maskedAt`、`map` 与本次掩掉的 spans，正好喂给 §9 的报告。

### 掩结果与还原参数是同一件事的两半

掩掉工具结果之后，模型**只会产出占位符**——它没见过真值。于是：

```
Read("⟦PER-7QX2M⟧.docx")       本地工具：我们还原后执行，成功
device_tool read {path: "⟦PER-7QX2M⟧.docx"}   远端执行：不还原就永远读不到
```

`device_tool` 只是让这个失败更响——执行在另一台机器上，连"试试看"的余地都没有。它**不是**特例：远端拿到的必须是真值，而我们是在本机、在 RPC 出去之前完成的还原。远端不需要掩码能力，不需要映射表，也不需要跨设备协调。

`device_tool` 的还原有个具体形状——它的参数是嵌套的：

```ts
{ device: 'ubuntu-dev', tool: 'bash', args: { command: 'cat 周敏.txt' } }
```

还原要走进 `args` 的字符串叶子（walk 的**负载模式**，不跳 key）；`device` 与 `tool` 是路由标识，不参与。

图片同理：远端返回的字节回到本机之后才进模型，打码在本地做，和本地上传的图片同一条链。

一条硬边界：**这是过滤器，不是匿名化。** 真实新闻上人名 F1 0.88（3 个 seed：0.869–0.893），模板公文 1.00。产品文案不能承诺"已脱敏"。

---

## 9. 开发计划

### P0 掩码核心（不碰 agent，可独立验收）

`packages/shared/src/masking/`：`detect` / `mask` / `unmask` / `MaskStore`。

验收：八个单测全绿——

1. 幂等：同一文本两次掩码逐字节相同
2. 碰撞：人为造一次碰撞，确定性加长
3. 类型被改：`PER-7QX2M` → `ORG-7QX2M` 仍按 ID 还原
4. 占位符缺字符：不误还原、不抛异常
5. 同一实体出现 10 次 → 只占一个 ID
6. 40k 字长文本：分块后跨度不错位
7. 带 denylist 的 walk：`type` / `role` / `model` / `tool_use_id` 原样出去，内容叶子被掩
8. 裸标量：`{"phone": 13812345678}` 掩后不再是合法 JSON——**把“会坏”这个行为测出来并锁住**，而不是当成没发生

依赖与打包（2026-12-03 已核实）：

- `packages/shared` 的 dependencies 里有 `onnxruntime-node 1.31.1` 与 `@anush008/tokenizers`，代码里是**动态 import**，不调用 `createOnnxDetector` 就不加载。
- **不需要**再复制 66 MB 运行时：应用已通过 `resources/cli-tools`（OCR 工具）随包携带**同版本** `onnxruntime-node`。加载顺序改为「注入的 ort → 常规解析 → `resources[/app]/resources/cli-tools/dist/node_modules/onnxruntime-node`」（绝对路径加载已实测：会话创建 288 ms）。
- 新增载荷只有 `@anush008` scope（约 5 MB，含各平台二进制），三平台 `extraResources` 各一条。
- **模型随包**（2026-12-03 定）：`scripts/stage-pii-model.ts` 把 `research/pii-masking/models/electra-kd` 复制到 `apps/electron/resources/pii-models/electra-kd`，按 `MODEL.json` 校验字节数与 sha256，幂等可重跑；产物在 `.gitignore` 里，通过 `files: resources/pii-models/**` 进包。加载顺序 `模型目录` 同理：显式参数 → `CRAFT_PII_MODEL_DIR` → `resources[/app]/resources/pii-models/electra-kd` → 仓库内 `research/…`（开发与测试用）。三条都找不到就抛错并列出所有候选。

### P0.5 检测与分档（已完成，2026-12-03）

`packages/shared/src/masking/` 新增：`terms`（用户词表）、
`compose`（分层 + 并集）、`pipeline`（`maskForRequest`）、`replace` / `neutralize`
（已知值替换）、`payload`（请求体两档）、`prose`（内联字节）、`settings`（形状与校验）、
`image`（图片打码两态）。测试 **1501** 条全绿（masking + agent 相关，含 masking-media / text-geometry / overlay-store / attachment-bytes / call-llm-mask / transcript；另 server-core 会话 223），`tsc` 干净（shared / server-core / electron）。

验收取自实测而不是假设：

1. 真实登记表：10 个 span、4 次并集、0 残余、单页 75–81 ms。
2. 词表：`Ark` 不命中 `Arkanoid`；`１３８００…` 全角能命中且偏移回原串；单字词被拒。
4. 字节：1×1 PNG（96 字符）、短 WAV、`file_data`、`data:` 内联 URL 全部原样。
5. 已知值替换：命令里的真名被换、`⟦…⟧` 内部不被改、跑两次零改动。
6. 请求体分档：`description`/`toolDisplayName` 原样跳过、`input.path` 只走 Tier 2、图片 `data` 跳过、未知键兜底、超大串降级。

### P1 文本竖切（已完成）

用户消息与工具结果**掩码后落盘**；助手消息原样（开着时它只见过占位符）；渲染时统一用映射表还原。会话级开关先不做 UI，直接写 `SessionMetadata`。

验收：

1. 会话里发一段含真名的文本，抓包确认模型收到占位符、UI 显示真名。
2. 开关**默认是关**：新会话发一段真名，抓包确认原样出去（不做隐式保护，也不做隐式检测）。
3. 有历史时打开开关 → **下一次发送时惰性升级**（不新开对话）：模型收到掩码历史、UI 仍显示明文、`preview` 也是掩码后的。
4. 抛掉 `sdkSessionId` 并以掩码历史重建模型会话；第一轮 `cacheRead` 掉到 0，第二轮恢复。
5. `spawn_session` 出来的子会话**继承**父会话的开关。✅ 已接（`CreateSessionOptions.masking`）。
6. `rewind` / `fork` 出的会话带着同一个开关和同一张映射表。✅ 开关已继承；映射表随会话目录走。

### P2 工具链闭环（已完成）

`PostToolUse` 掩结果 + PreToolUse 还原参数与路径。还原走 `restoreValues`（`masking/restore.ts`，walk 的负载模式，不跳 key）：Claude 用 `updatedInput` 把还原结果交给执行、转录仍记占位符；Pi 主进程把还原后的 `input` 作为 `modify` 响应发回子进程。映射表里没有的占位符（模型编造或改坏）**阻塞本次调用**并说明原因，不猜。

验收：让 agent `Read` 一个以人名命名的文件，能读到；`grep` 一个真名，能搜到；两者在转录里都是占位符。

### P3 附件与图片（已完成）

PDF 逐页改路（有文本层走文本、无文本层走页图）、图片打码（标准模式：所有 OCR 行跑检测，只盖 PII span；`seal` 开关控制是否整枚盖印章）、`pdfPageWidth` 设置项、`img-tool layout` 与模型打包。

验收：电子版 PDF 与扫描件各一份，前者走文本、后者走页图。

### P4 设置与报告

§7 的解析链（全局 / 工作区 / 项目 / 会话，全部默认 `off`）；会话工具栏上的开关本身显示当前状态；按工具策略；"本次掩码 N 处 / M 个还原不了"的报告。任务 spec 与 `spawn_session` 的继承在 P1 已经接上，这里只做界面。

### P5 回归覆盖（2026-12-06）

安全边界不再只靠类型检查，已有可直接运行的单测/集成测试：

- **call_llm**：绝对路径越界拒绝、允许根内通过；文件名与内容都掩码；图片掩码在 Pi 子进程经主进程 RPC 生效。
- **大结果**：摘要读到的是有上限（32 KB）的掩码文本，掩码开启时决策过滤被跳过；保存文件保留全文。
- **附件名**：磁盘掩码、展示与关闭脱敏时还原，`storedPath` 保持字面量。
- **继承**：`createSession` 持久化 parent/branch 的 masking override；未指定时不冻结工作区默认。
- **工具描述**：`runtime.mask` 对 `description` 与 `toolDisplayName` 原样跳过，不检测也不替换已知值。
- **远程迁移**：bundle 导入保留 `transcriptMasked`，map 解不开时拒绝导入。
- **图片标准模式 / 印章**：只遮 PII span；`seal: true` 盖整枚印章，`seal: false` 不调用 layout；叠加层与内存缓存按 `seal` 区分；文本历史指纹不含 `seal`，所以切换不会重跑历史文本；侧放页面用 `turnBox` 把 OCR 框送进转正帧。

---

## 10. 检测分层与字段分档

### 10.1 三个检测层

| 层 | 认领什么 | 为什么在这个位置 |
|---|---|---|
| `regex` | 身份证、手机、邮箱、银行卡、密码/token | 确定性、可审计；永远最先占位 |
| `terms` | **用户词表**（逐词条开关） | 客户名、项目代号、内部系统 |
| `ner` | 人名、机构、地址（`electra-kd` int8，12.3 MB） | 唯一会"猜"的一层，所以排最后 |

检测完成后还会按 `types` 过滤：关掉某一类，该类的 span 不替换，也不计入 `residual`。`TRM` 不受 `types` 控制，它由自定义词条的逐行开关决定。

**冲突规则**（实现在 `compose.ts`）：
- **包含关系 → 取并集**。词表命中 `星云科技` 而模型给出 `北京星云科技有限公司` 时，掩整个公司名；如果按优先级保内层、丢外层，就会"只掩住名字中间一段"，比不掩更糟。范围取宽，**类型取更高优先级那一层**。
- **部分重叠 → 先到先得，被挤掉的那个整段丢弃**（剪一半等于没剪），并记录 `dropped` + winner。
- 诊断：`detectWithLayers` 返回 `{ spans, dropped, merged }`，"这条为什么没掩"能直接回答。

### 10.2 请求体按字段分档

判据是内容的来源，不是字段名长得像不像正文：

| 档 | 字段 | 做什么 |
|---|---|---|
| **Tier 1** | `system` `text` `content` `prompt` `tool_result` `toolIntent` `preview` `summary` | 完整检测，**再跑一次已知值替换**（检测漏了但 map 里有的值不能留） |
| **Tier 2** | 其余所有非字节、非协议、非静态的字符串（`input.path`、`name`、将来新增的字段） | 只做已知值替换 |
| **跳过** | 协议：`role` `type` `id` `tool_use_id` `media_type` `cache_control` `signature`…；字节：`data` `file_data` `b64_json` `base64` `bytes` `blob`；静态工具文本：`description`（runtime 传 `descriptions: 'skip'`）`toolDisplayName` | 原样 |

**静态工具文本不参与任何处理**：`description` 是固定的说明文字，`toolDisplayName` 由工具名派生；两者都不含用户文件内容，检测会误杀示例路径，已知值替换也可能改坏说明，所以直接跳过。库默认仍是 `descriptions: 'prose'`，需要检测的调用方可显式选择。

**已知残留：这里的“静态”按来源判断，不按内容证明。** 数据源生成的 API 工具描述会拼入 `slug`、`baseUrl`、`docsUrl`（`sources/api-tools.ts` `buildToolDescription`；`slug` 来自用户输入的源名称，见 `sources/storage.ts` `generateSourceSlug`）；本地/远程 MCP 的描述则由 MCP server 自行给出，缺失时才回退到 `Tool from ${slug}`（`mcp/mcp-pool.ts`），第三方完全可能按账号动态生成。这些是配置与第三方元数据，不是用户文件正文；而且源的 `slug` 本来就在工具名里（`mcp__<slug>__<tool>`），只掩描述也藏不住源身份。因此接受这部分元数据外发，不做替换。

**未知键默认走 Tier 2**："将来 provider 来个新字段"的最坏结果是多换一点，而不是漏掩。要更严可开 `unknownKeys: 'full'`。

### 10.3 字节：只按字段跳过，不猜

base64 在请求里只出现在固定字段。因此：

- **按 key 跳过**（`data` / `file_data` / `b64_json` / …），不做长度或签名启发式。启发式两头都会错：96 字符的 1×1 PNG 会漏过长度阈值，而正文里一段长数字又会被误判成字节。
- **文本里唯一可能出现字节的地方是 `data:` 内联 URL**（markdown 内联图、工具回传），它按前缀识别——这是格式事实，不是猜测。
- URL 字段**不跳过**：URL 不是字节，跳过它反而让链接里的名字失去保护。

理由不止正确性：一次带 4 MB 图片的请求，若对 map 里每个值扫一遍，会多出几十 MB 的扫描。

### 10.4 稳定性契约

| 约束 | 做法 |
|---|---|
| 永不抛 | 逐字符串 try/catch，失败原样返回并计入 `errors` |
| 不改调用方的对象 | walk 重建，原件可继续比较/丢弃 |
| 工作量有界 | 超过 `maxProseChars`（默认 20 万字符）降到 Tier 2，报告降级条数 |
| 幂等 | 替换跳过 `⟦…⟧` 内部，重复执行字节相同——升级可重试的前提 |

---

## 11. 设置形状

```ts
MaskingSettings {
  enabled: boolean                    // 默认 false，唯一默认
  terms: Record<string, boolean>      // 词表覆盖：词条 → 开/关；解析后只留启用项
  types: Record<MaskableEntityType, boolean> // 识别类型：false = 按原文发送；解析后八项齐全
  // 图片固定写 ⟦PER-7QX2M⟧ 占位符，不提供色块选项
  pdf: 'text' | 'image'               // PDF：抽文本（默认）or 逐页渲图后打码
  pdfPageWidth: number                // 渲图宽度，默认 1240（A4 ≈ 150dpi）
}
```

PDF 两项和脱敏放在同一个块里：选哪条路完全取决于脱敏——不脱敏时 PDF 原样发出，所以它不该是独立的设置。

**验证规则**（`normalizeMaskingSettings`）——输入是手写配置，所以规则以"拒绝并说明"为主：

| 输入 | 处理 |
|---|---|
| `enabled: 'yes'` | 保持 `false`，报 `wrong-type` |
| 单字 CJK 词 | 保留在列表里但报 `too-short`（不替用户删） |
| 列表超上限 | 截断（`terms` 500），报 `too-many` |
| `pdfPageWidth: 3000` | **夹到 2400** 并报 `out-of-range`——打字错误不该让脱敏停摆 |
| `pdfPageWidth: NaN` | 落默认 1240 |

**优先级逐字段计算**：`session → project → workspace → global`。会话只拨了开关时，词表仍来自工作区；词表本身再逐条合并，项目关掉一个词条不会丢掉工作区的其余词条；类型也逐项合并，项目关掉一个类型不影响其他类型；某层没提 `pdf` 也重置不了它。

---

## 12. 远程工作区与会话迁移（2026-12-06 定）

### 12.1 设置属于工作区，不属于窗口

远程窗口只是客户端；“工作区”活在那台 server 上。`SessionManager.maskingSettingsFor` 读的是拥有会话的那个工作区的 **会话 → 项目 → 工作区** 配置，所以：

- 远程窗口里生效的是**远程工作区**的设置，不是本地客户端的设置；
- 本地 UI 不做任何掩码/还原，RPC 返回的已经是 server 还原后的明文；
- 不存在“本地一套、远程一套”两套设置。多层覆盖是功能，不因为窗口在哪而改变。

### 12.2 迁移只在同一个 server 内发生

`Send to Workspace` 的候选工作区是当前窗口所连 server 上的全部工作区（`apps/electron/src/renderer/components/app-shell/transfer-targets.ts`）。因此一次迁移里：

- `session.jsonl` 里的消息保持掩码；
- `masking.map` 随 session bundle 走（`serializeSession` 收集 session 目录下除 `session.jsonl` 外的所有文件）；
- `~/.craft-agent/masking.key` 不随包走，但两端是同一台机器，所以 map 能解开；
- `transcriptMasked` 作为**内容事实**复制到目标 header（不是设置）；
- 源会话的 `masking`（会话级覆盖）**不**复制——目标工作区的配置决定目标侧的掩码行为。

导入时先用本机钥匙解一次 bundle 里的 `masking.map`；解不开就拒绝导入，而不是接受一个占位符永远无法还原的会话。

### 12.3 目标侧按自己的开关处理

| 源 | 目标 | 导入后的行为 |
|---|---|---|
| 关 | 关 | 明文，什么都不做 |
| 关 | 开 | 首次发送惰性升级，按目标配置掩码 |
| 开 | 开 | 自带 map，id 稳定；新内容继续扩展同一张表 |
| 开 | 关 | `transcriptMasked = true` → 目标用 map 把内存与磁盘还原成明文 |

`masking.map` 跨 salt 不可复用，但这里不是复用——是**同一张表随会话一起搬走**，所以源占位符在目标端仍然可解析，同一实体在新旧内容里也是一致的 id。

### 12.4 迁移摘要的两种路径

摘要由源端 mini model 生成，生成时按**源端**配置掩码（这是源端模型出口）。之后怎么处理取决于有没有 map 一起走：

- **bundle 迁移（默认）**：map 在 bundle 里，目标端能解析摘要里的源占位符 → 保留源占位符，不产生明文过界；目标端按自己的配置落盘/外发。
- **纯摘要迁移（`importRemoteSessionTransfer`）**：没有 map → 源端用源 map 还原摘要，目标端再用目标 map 重新掩码。还原只能由源端做，因为只有源端知道真值。

resume-first 能成功时（目标有同 provider 的连接且源会话有 `sdkSessionId`），摘要不会被使用，因此不再生成——省一次模型调用和一次出口（`SessionManager.shouldGenerateTransferSummary`）。

### 12.5 header 里的摘要

`transferredSessionSummary` 是 header 字段，不是消息。保存快照时若开关开着，它会和消息一起被掩码；关闭脱敏还原转录时，它也会被还原。避免开关切换后在 header 里留下明文或无法解析的占位符。

### 12.6 如果以后真的跨 server

map 的钥匙不同，导入校验会明确失败。那时需要显式的 re-key 协议：源端解密并以目标端可接受的形式重新加密，或源端还原、目标端重新掩码；不能靠复制整个 session 目录。

---

## 13. 未决

- **`packages/shared` 引入 `onnxruntime-node`**：会不会影响 renderer 打包？可能要把 mask 拆成只被 main/subprocess 引用的子路径。
- **Pi 后端的工具结果改写**：`pi-agent-server:720` 的包装层能改响应，但要确认改的是"发给模型的"而不是"给 UI 的"。
- **工具定义 89%**：已定**完全跳过**。内置工具说明与 MCP 源描述都是静态文本，检测只会误杀示例路径并增加成本，已知值替换也可能改坏说明；`name` 与 schema 同样不动。
- **工具自行联网**：只覆盖本应用发往模型的请求；MCP 服务、CLI 工具或命令自己发起的网络访问不在脱敏范围内。
- **真实扫描件**：图片链只在合成图上验过（合成登记表 + 七种朝向），没有任何真实扫描件的召回数字。
- **签名**：已决定不做检测/分割/任何专项处理，产品层也不提及“签名”。OCR 读得出就当普通文字走 PII 检测，读不出就保留；PicoDet 自训因缺少中文数据已放弃验证。
- **`understand_tool` 的帧**：已解决。`understand-tools` 把 `ctx.masking` 传给 `understandMedia`，帧走 `maskImage`、转录走 `maskText`；拦截音频开启时原始音视频仅在本地 omni 模型才允许。
- **音频不可掩**：由“拦截音频”设置控制。默认开启时 `understand-media` 只允许本地 omni / 本地 ASR，`asr_tool` 云端在掩码开启时拒绝；关闭后云端 ASR 与云端多模态模型 都放行，转写文本仍掩。
- **`call_llm` 附件路径已收紧**：绝对路径用 realpath 解析后必须落在会话目录或 workspace 内，越界直接拒绝（symlink 指向外部也会被识别）。这只限制读取范围，不影响相对路径。
- **大结果先掩码**：`guardLargeResult` / `handleLargeResponse` 新增 `maskText` 缝；掩码开启时，摘要与决策过滤读到的是**有上限（32 KB）的掩码文本**，决策过滤被跳过（它需要完整结果），完整结果保存在 `long_responses/`，模型之后 Read 时再走工具结果掩码。MCP 池与 API 工具也接上了同一条缝。
- ~~**模型分发**~~：已定**随包**（见 §9）。仍需确认的是升级路径——模型换版本时，旧会话里的占位符不受影响（id 由 salt 派生，与模型无关），但**历史里已有的 span 不会被重算**，这点要写进发布说明。
- **`@anush008/tokenizers` 的平台包命名**：win 是 `tokenizers-win32-x64-msvc`，mac 是 `darwin-universal`，linux 分 gnu/musl——所以按整个 `@anush008` scope 复制，不写逐平台条目。
- **`tools[].description`**：工具描述是静态的、与用户文件无关，**完全跳过**（不检测、不替换已知值）；`toolDisplayName`、工具 `name` 与 schema 也不处理。MCP 源提供的描述同样按此处理。已知残留：数据源描述含 `slug`/`baseUrl`/`docsUrl`，MCP 描述由第三方决定，可能带账号元数据；工具名本身也含 `slug`，因此这部分元数据外发是已接受的行为，不是漏掩。
- **文件名与人名**：`attachments[].name` 现按 prose 掩码（展示时用映射表还原），`storedPath` / `markdownPath` 保持字面量，文件引用不会被打断。更彻底的“连文件一起改名”仍未做，属于产品判断。
- **`header.name` 与 `labels`**：用户起的名字可能就含客户名；它们不在请求里，但落库是明文。要不要掩是产品判断（掩了列表就认不出会话，不掩则索引带 PII）。
- **`thinking` / `reasoning_content`**：现在归 Tier 2（只替换已知值）。要确认各家回传格式里这个字段是否每次都带，以及模型复述用户内容的比例。
- **迁移摘要的落点**：现在它是 header 字段，需要单独的「落盘时掩码 / 关闭时还原」处理。更干净的做法是把它做成一条 hidden 的一次性消息，复用消息的掩码、还原、升级与缓存；这是重构，不是当前缺陷。
- **跨 server 迁移**：当前所有迁移都在同一个 server 内，map 与钥匙同机。真跨机时需要显式的 re-key 协议（源解密 → 目标重加密，或源还原 → 目标重掩）；导入校验会先失败，不会静默留下不可解占位符。
