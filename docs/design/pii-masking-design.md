# 发送前脱敏：设计

> 状态：设计稿（§2、§7、§10、§11 于 2026-12-03 修订：存储改掩码、惰性升级、检测分层、设置形状）　最后更新：2026-12-03　模型与实测依据：[research/pii-masking](../../research/pii-masking/README.md)　检测与分档实现：[`packages/shared/src/masking`](../../packages/shared/src/masking)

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
| 12 | `asr_tool` 云端 | DeepSeek / 豆包 | **音频字节** | ❌ 例外：它就是为了送出去识别 |
| **元数据（不含内容）** | | | | |
| 13 | 自动更新 | `thecraftagents.com` | 版本、平台 | ❌ |
| 14 | 版本检查 | 同上 | 同上 | ❌ |
| 15 | OAuth（Google / GitHub / Copilot） | 各认证方 | 凭据、client id | ❌ |
| 16 | 模型列表 `fetchModels` | 连接 | 凭据 | ❌ |
| 17 | Sentry | 自建 ingest | 错误、面包屑 | ❌ **当前 `enabled: false`**（`index.ts:31`） |

四点值得单独记：

- **#3 是最容易漏的一条**：`miniModel` 可以和会话模型不在同一个连接上——摘要可能发往一个用户以为"没在用"的服务商。
- **#7–#11 不是"我们的请求"，是"工具自己的请求"**。它们的参数由模型生成，所以天然只含占位符——**除非我们在 PreToolUse 把真值还原了**。这是"还原即授权"那条规则的另一半。
- **#12 是唯一"不上掩"的例外**：语音识别必须上传音频。它该由用户显式选择服务商，脱敏开关不管它。
- **#17 是休眠的**：`beforeSend` 已经在擦 header 与 breadcrumb，但它不掩正文。真要重开 Sentry，得把掩码接进去，否则错误上下文里的路径与片段会外发。

### 1.2 一次请求里有什么

一次模型调用里，离开本机的文本有六处（实测见 [research/pii-masking §4](../../research/pii-masking/README.md)）：

| 内容 | 谁写的 | 占请求体 |
|---|---|---|
| 用户消息、附件 | 用户 | 与历史同量 |
| 系统提示（项目记忆、`AGENTS.md`、`<sources>`） | 我们 | 小 |
| **工具定义** `tools[].description` | SDK / 我们 / MCP 源 | **89%** |
| `call_llm` 的 prompt（含内联附件正文） | 我们 | 随附件 |
| 工具结果（Read / Bash / Grep / MCP） | 工具 | 与历史同量 |
| 工具参数（assistant 消息，逐轮重发） | 模型 | 小 |

**为什么不在网络上拦**：`unified-network-interceptor.ts` 只对 Pi 生效（Claude 自 SDK 0.2.113 起是原生二进制，不吃 `--preload`），而上面六处都在我们自己手里。在网络层做要多一整层 HTTP 解析，还要回答 OAuth 与自定义 base URL 的问题。

---

## 2. 三个副本

> 2026-12-03 修订：存储改为**掩码**。原方案是“存明文、发送时现掩”，它有两个代价——历史明文每轮随 `resume` 重放、改一次词表就翻动整段前缀。存储即掩码之后，这两条都不存在。

| 副本 | 内容 | 存在哪 |
|---|---|---|
| 应用存储 | **掩码** | `session.jsonl`（`transcriptMasked: true`） |
| 应用显示 | **明文** | 渲染时用映射表还原，不回写 |
| 送给模型的那份 | **就是存储那份** | 不另算、不二次掩码 |
| 工具实际收到的参数 | **明文**，分派前还原 | 内存，不落库、不进模型视图 |
| 占位符 ↔ 真值 | 明文 | 加密文件（`MaskStore`，AES-256-GCM） |

**代价转移**：映射表从“工具参数的钥匙”变成“整个会话的钥匙”。丢了它，转录对**用户**也不可读。所以它必须与会话同生命周期、同目录、一起备份，且 salt 不得轮换；删除映射 = 加密擦除，这是特性，但必须显式。

保留原结论：模型只见过掩码，所以它产出的参数必然是占位符；还原发生在应用侧，**不进入模型视图**。

模型只见过掩码，所以它产出的参数必然是占位符；还原发生在应用侧，**不进入模型视图**。

已实测（`probe-updated-input.ts`，SDK 0.3.280）：PreToolUse 的 `updatedInput` 只作用于执行，**SDK 转录里记的仍是占位符**。这是整个方案的立足点——否则一次还原会随历史永久泄露。

**一条推论**：参数是占位符这件事，依赖“模型没见过明文”这个前提。所以历史里一旦残留明文（见 §7.1），模型就会学会真名并写进参数——参数不再是占位符。这也是为什么历史重写必须覆盖 `tool_use.input`，而不只是消息正文。

```
list → 明文（应用）
     ↓ 发给模型时打码
     模型看到 ⟦DOC-7QX2M⟧
     ↓ 传参
     Read("⟦DOC-7QX2M⟧.docx")
     ↓ 分派前还原
     读到真文件
     ↓ 结果明文
     打码后才回到模型
```

---

## 3. 代码落点

| 环节 | 位置 | 机制 | 现状 |
|---|---|---|---|
| **检测与分档**（新增） | `packages/shared/src/masking/payload.ts` `maskPayload` | 按字段两档：正文检测、其余已知值替换、字节与协议跳过 | ✅ 库已完成 |
| **历史重写**（新增） | `masking/neutralize.ts` `neutralizeMessages` | 已知值替换，覆盖 `content` / `tool_use.input` / `tool_result` | ✅ 库已完成 |
| **单段文本**（新增） | `masking/pipeline.ts` `maskForRequest` | 分层检测 + 掩码 + 残余自检 | ✅ 库已完成 |
| **设置**（新增） | `masking/settings.ts` | 形状、校验、逐字段优先级 | ✅ 库已完成 |
| **设置页** | `settings/MaskingSection.tsx` + `workspaceSettings:update('masking')` | 总开关 + 工具描述开关；写入时用 `normalizeMaskingSettings` 校验 | ✅ 已接 |
| **运行时**（新增） | `masking/runtime.ts` | 映射表生命周期、`mask`/`maskText`/`upgradeHistory`/`unwrap` | ✅ 库已完成 |
| **分块缓存**（新增） | `masking/onnx-detector.ts` `chunkCacheSize`（默认 512） | 按 chunk 文本 memo 解码结果；模型确定性，所以输出逐 span 不变 | ✅ 实测 27.6×（合成 10 轮）/ 未变文本 70ms→0ms |
| **密钥**（新增） | `masking/codec.ts` | `aesGcmCodec(getMachineIdentity())` | ✅ 库已完成 |
| **Pi 接线** | `pi-agent.ts` `send({type:'prompt'})` 之前 `maskPrompt` | 掩 `message` + `systemPrompt`，图片不动 | ✅ 已接（默认关时不变） |
| **Claude 接线** | `claude-agent.ts` 三个 query 分支 + `pinnedPreferencesPrompt` / `pinnedProjectContext` | 在调用点前置 `maskOutbound` / `maskOutboundText`；preset 与 `snapshot:true` 不动，只换喂进去的内容 | ✅ 已接（默认关时不变） |
| **惰性升级** | `SessionManager.getOrCreateAgent` → `upgradeTranscriptForMasking` | 解析设置 → `upgradeHistory` → 丢 `sdkSessionId` → `transcriptMasked = true` → 持久化 | ✅ 已接 |
| **工作区默认** | 同上（`loadWorkspaceConfig().defaults.masking`） | 逐字段：会话覆盖 → 工作区 → 关 | ✅ 已接 |
| **重启签名** | `runtime-config.ts` + 两处 `sigInput` | 指纹只在 `enabled` 时为非空，默认关的行为与此前完全一致 | ✅ 已接 |
| **trace 接线** | `agent/trace-hook.ts` → Pi（`send` 前 + `message_end`）、Claude（两个真实分支 + assistant 消息） | 记**掩码后**的 payload；**默认一直开**（每轮几 KB），`CRAFT_TRACE_REQUESTS=0` 是唯一关闭口；写失败不影响对话 | ✅ 已接 |
| 用户消息、附件 | `packages/shared/src/agent/claude-agent.ts:2572` `buildSDKUserMessage`、`:2523` `buildTextPrompt` | 掩码 | 改 |
| 系统提示 | `packages/shared/src/prompts/system.ts:555` `getSystemPrompt`，调用点 `claude-agent.ts:1289` | 掩码 | 改 |
| 工具定义 | 同一处 `options` 装配（`mcpServers` / 内置工具） | 掩码 | 改 |
| `call_llm` | `packages/shared/src/agent/llm-tool.ts:222` `buildCallLlmRequest`（`:262` 内联附件） | 掩码 | 改 |
| **小模型调用**（摘要、标题、连接测试） | `runMiniCompletion`（`base-agent.ts:1135`） | 掩码 | 改 |
| 工具结果 | `claude-agent.ts:1590` 的 `PostToolUse` → `updatedToolOutput`（已有先例 `:2895` `guardLargeMcpToolOutput`） | 掩码 | 加一个 handler |
| 工具参数 | `claude-agent.ts` 的 PreToolUse 管线（`:1379` 已用 `updatedInput` 换图片路径） | 还原 + 校验 | 加一步 |
| 助手文本 | 落盘：**原样**（只做已知值替换，不跑检测）；渲染时用映射表还原 | 替换 / 还原 | 改 |

**Pi 后端有等价机制**，不用重写：`packages/pi-agent-server/src/index.ts:315` 的 `pendingPreToolUse` 响应里带 `input`（可改写），`:720` 的工具包装层负责"大响应摘要"——两处与 Claude 的 hook 一一对应。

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

**PDF 现在是把原文件发出去**（`claude-agent.ts:2625` 的 `document` 块）。脱敏模式下这条路整条换掉，只发两种东西：

| 发什么 | 怎么脱敏 | 代价 |
|---|---|---|
| 文本（默认） | 文本掩码 | 丢版面：表格、分栏靠阅读顺序 |
| 图片（版面重要时） | 图片打码 | 每页算图，token 更贵；继承图片风险 |

本地能力齐了：`packages/office-host/src/pdf-raster.ts` 逐页既给 `pageText` 也给页图像。扫描件抽不出文本 → 本地 OCR；OCR 也读不出 → **拒绝**。

**图片打码**用 `PP-DocLayout-S`（4.9 MB，PaddleOCR，Apache-2.0，经仓库已有的 `paddleocr` 包）：

```
seal 区域          → 填色
OCR 置信行          → 保留
其余墨迹            → 盖（白名单）
```

**保留集必须按 OCR 置信度定义，不能按 layout 的 `text` 类**——实测同一页 layout 只给 3 个框，正文几乎没框住；而签名既不在 layout 类别里，也读不出字，正好落在"其余墨迹"。

其他附件类型不受影响：`office` / `text` 只把路径交给模型，正文走 `Read` → `PostToolUse`。**但这条链是它们的全部保护**——链断了它们就不安全。

---

## 7. 开关

### 默认关，没有任何隐式判定

**全局默认 `off`。** 不看连接、不看模型、不检测内容——没有任何一层会在用户没点的情况下替他把掩码打开。

| 层 | 值 | 说明 |
|---|---|---|
| 全局 | `off` | 唯一默认 |
| 工作区 `WorkspaceConfig.defaults` | `on` / `off` | 新会话的默认 |
| 项目 `ProjectConfig` | `on` / `off` / 继承 | 同 `agentEditing` 的写法 |
| 任务 / 自动化 spec | `on` / `off` | "客户资料整理"这类任务可以在创建时就声明 |
| 工具描述 | `maskToolDescriptions`（默认 `on`） | 灰区唯一值得给的开关：关掉后只替换已知值，工具名与 schema 从不改 |
| 会话 `SessionMetadata` | `on` / `off` | 用户实际拨的那个 |

优先级照抄 `SessionManager.ts:3747` 已注释明确的模式：`caller override → workspace default → global default`，即**会话 → 项目 → 工作区 defaults → 全局**。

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
| 子字段变化（`terms` / `patterns` / `pdf` / `imageStyle`） | 只影响后续内容，历史字节不动 |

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
| `spawn_session` | **强制继承父会话** | 父会话掩着、子会话不掩，同一份文档原样外发——用户看不见子会话 |
| `rewind` / `fork` | 随会话复制 | 分叉出的会话丢掉设置，占位符还原不回去 |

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
const result = await maskPayload(payload, { map, terms, patterns })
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

### 8.2 出口拿不到凭据就发不出去

上面所有拒绝都假设"调用方调了掩码"。遗漏一个出口（新增的 provider、一次临时拼的请求）时，什么都不抛——这正是最难发现的一类静默失效。

所以 `maskPayload` 成功时签发的不是裸 payload，而是 **`MaskedRequest`**：品牌符号是模块私有的，外部造不出同样形状的对象（`{ payload }` 字面量过不了类型，也过不了 `isMaskedRequest`）。出口统一走：

```ts
const body = unwrapMasked(request, { required: masking.enabled })
```

`required: true` 时，任何不是 `MaskedRequest` 的东西直接 `MASKING_DISABLED`——**漏掉的调用点会当场失败，而不是悄悄发出去**。`required: false`（开关关着）原样放行，零开销。

凭据里带 `requestId`、`maskedAt`、`map` 与本次掩掉的 spans，正好喂给 §9 的报告与 audit 日志。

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

`packages/shared/src/masking/` 新增：`terms`（用户词表）、`patterns`（自定义正则）、
`compose`（分层 + 并集）、`pipeline`（`maskForRequest`）、`replace` / `neutralize`
（已知值替换）、`payload`（请求体两档）、`prose`（内联字节）、`settings`（形状与校验）、
`image`（图片打码两态）、`audit`（合规审计流）。测试 143 条全绿，`tsc` 干净。

验收取自实测而不是假设：

1. 真实登记表：10 个 span、4 次并集、0 残余、单页 75–81 ms。
2. 词表：`Ark` 不命中 `Arkanoid`；`１３８００…` 全角能命中且偏移回原串；单字词被拒。
3. 自定义正则：有捕获组只掩组；不编译进 `rejected`；零长与 >500 字符跳过。
4. 字节：1×1 PNG（96 字符）、短 WAV、`file_data`、`data:` 内联 URL 全部原样。
5. 已知值替换：命令里的真名被换、`⟦…⟧` 内部不被改、跑两次零改动。
6. 请求体两档：`input.path` 只走 Tier 2、图片 `data` 跳过、未知键兜底、超大串降级。

### P1 文本竖切（最小可用）

用户消息与工具结果**掩码后落盘**；助手消息原样（开着时它只见过占位符）；渲染时统一用映射表还原。会话级开关先不做 UI，直接写 `SessionMetadata`。

验收：

1. 会话里发一段含真名的文本，抓包确认模型收到占位符、UI 显示真名。
2. 开关**默认是关**：新会话发一段真名，抓包确认原样出去（不做隐式保护，也不做隐式检测）。
3. 有历史时打开开关 → **下一次发送时惰性升级**（不新开对话）：模型收到掩码历史、UI 仍显示明文、`preview` 也是掩码后的。
4. 抛掉 `sdkSessionId` 并以掩码历史重建模型会话；第一轮 `cacheRead` 掉到 0，第二轮恢复。
5. `spawn_session` 出来的子会话**继承**父会话的开关。
6. `rewind` / `fork` 出的会话带着同一个开关和同一张映射表。

### P2 工具链闭环

`PostToolUse` 掩结果 + PreToolUse 还原参数与路径。

验收：让 agent `Read` 一个以人名命名的文件，能读到；`grep` 一个真名，能搜到；两者在转录里都是占位符。

### P3 附件与图片

PDF 改路（文本 / 页图）、图片打码（layout seal + 白名单）。

验收：电子版 PDF 与扫描件各一份，前者走文本、后者走 OCR；含章的图片检测出章并盖住。

### P4 设置与报告

§7 的解析链（全局 / 工作区 / 项目 / 会话，全部默认 `off`）；会话工具栏上的开关本身显示当前状态；按工具策略；"本次掩码 N 处 / M 个还原不了"的报告。任务 spec 与 `spawn_session` 的继承在 P1 已经接上，这里只做界面。

---

## 10. 检测分层与字段分档

### 10.1 四个检测层

| 层 | 认领什么 | 为什么在这个位置 |
|---|---|---|
| `regex` | 身份证、手机、邮箱、银行卡、密码/token | 确定性、可审计；永远最先占位 |
| `patterns` | **用户自定义正则** | 用户显式指定，紧跟内置规则 |
| `terms` | **用户词表** | 客户名、项目代号、内部系统 |
| `ner` | 人名、机构、地址（`electra-kd` int8，12.3 MB） | 唯一会"猜"的一层，所以排最后 |

**冲突规则**（实现在 `compose.ts`）：

- **包含关系 → 取并集**。词表命中 `星云科技` 而模型给出 `北京星云科技有限公司` 时，掩整个公司名；如果按优先级保内层、丢外层，就会"只掩住名字中间一段"，比不掩更糟。范围取宽，**类型取更高优先级那一层**。
- **部分重叠 → 先到先得，被挤掉的那个整段丢弃**（剪一半等于没剪），并记录 `dropped` + winner。
- 诊断：`detectWithLayers` 返回 `{ spans, dropped, merged }`，"这条为什么没掩"能直接回答。

### 10.2 请求体按字段分两档

判据是内容的来源，不是字段名长得像不像正文：

| 档 | 字段 | 做什么 |
|---|---|---|
| **Tier 1** | `system` `text` `content` `prompt` `tool_result` `toolIntent` `toolDisplayName` `description` `preview` `summary` | 完整检测，**再跑一次已知值替换**（检测漏了但 map 里有的值不能留） |
| **Tier 2** | 其余所有非字节、非协议的字符串（`input.path`、`name`、将来新增的字段） | 只做已知值替换 |
| **跳过** | 协议：`role` `type` `id` `tool_use_id` `media_type` `cache_control` `signature`…；字节：`data` `file_data` `b64_json` `base64` `bytes` `blob` | 原样 |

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
  terms: string[]                     // 用户词表
  patterns: CustomPattern[]           // 用户自定义正则
  imageStyle: 'fill' | 'placeholder'  // 图片：涂黑 or 写占位符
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
| 正则不编译 | 不入库，报 `invalid-regex`——存进去但不能用才是骗人 |
| `flags: 'g'` | 拒绝；`g`/`d` 由模块加，只接受 `imsu` |
| `type: 'NOPE'` | 拒绝，必须是九类之一 |
| 列表超上限 | 截断（`terms` 500 / `patterns` 50），报 `too-many` |
| `pdfPageWidth: 3000` | **夹到 2400** 并报 `out-of-range`——打字错误不该让脱敏停摆 |
| `pdfPageWidth: NaN` | 落默认 1240 |

**优先级逐字段计算**：`session → project → workspace → global`。会话只拨了开关时，词表仍来自工作区；某层没提 `imageStyle` 也重置不了它。

---

## 12. 未决

- **`packages/shared` 引入 `onnxruntime-node`**：会不会影响 renderer 打包？可能要把 mask 拆成只被 main/subprocess 引用的子路径。
- **Pi 后端的工具结果改写**：`pi-agent-server:720` 的包装层能改响应，但要确认改的是"发给模型的"而不是"给 UI 的"。
- **工具定义 89%**：接入 MCP 源之后，服务方提供的 `description` 要不要掩？掩了可能让工具不可用，不掩可能带客户名。倾向：只在检测到实体时掩，并报告。
- **真实扫描件**：图片链只在合成图上验过，没有任何真实样本的召回数字。
- ~~**模型分发**~~：已定**随包**（见 §9）。仍需确认的是升级路径——模型换版本时，旧会话里的占位符不受影响（id 由 salt 派生，与模型无关），但**历史里已有的 span 不会被重算**，这点要写进发布说明。
- **`@anush008/tokenizers` 的平台包命名**：win 是 `tokenizers-win32-x64-msvc`，mac 是 `darwin-universal`，linux 分 gnu/musl——所以按整个 `@anush008` scope 复制，不写逐平台条目。
- **`tools[].description`**：现在是 Tier 1（全检测）。它来自技能/MCP 源配置，是用户写的；要确认扫它会不会把"工具说明里的示例路径"改成占位符，导致模型照着念。
- **文件名与人名**：`attachments[].name` / `storedPath` 里常有人名。替换会破坏引用（文件打不开），改名才是正解——迁移时要不要连文件一起改名？
- **`session header.name` 与 `labels`**：用户起的名字可能就含客户名；它们不在请求里，但落库是明文。
- **`thinking` / `reasoning_content`**：现在归 Tier 2（只替换已知值）。要确认各家回传格式里这个字段是否每次都带，以及模型复述用户内容的比例。
