# 可观测性 trace：设计

> 状态：已实现并接入两个后端　最后更新：2026-12-06　代码：[`trace-store.ts`](../../packages/shared/src/agent/trace-store.ts)、[`model-input-trace.ts`](../../packages/shared/src/agent/model-input-trace.ts)、[`trace-hook.ts`](../../packages/shared/src/agent/trace-hook.ts)

回答一个可观测性问题：**这一轮，模型看到了什么、中途做了什么、又说了什么。**

最终载体仍是模型出站，但中间过程同样要留痕：工具调用、`call_llm` / `understand` 的内层模型调用、压缩、摘要，以及掩码/PII 事件。

---

## 1. 边界

### 1.1 为什么要这一层

脱敏/调试/复盘都要回到同一份材料：交给模型的那份 payload。它有三个来源，只有一个是对的：

| 取法 | 问题 |
|---|---|
| 从会话记录（`session.jsonl`）重建 | 那是本地的原文，**模型看到的是掩码后的**，两者不相同 |
| 从附件目录读图片 | Pi 会再压一次（2000px / q80 / base64 ≤4.5 MB），磁盘上的字节不是发出去的字节 |
| **在"组装 payload"处取** | ✅ 打码刚作用完、图片刚归一化完，这就是模型读到的对象 |

所以捕获点在**两个后端的组装位置**，不在 HTTP 拦截器：

- Claude：`claude-agent.ts` 的 `buildSDKUserMessage` / `buildTextPrompt`（三条产物路径）
- Pi：`pi-agent.ts` 在 `send({ type: 'prompt', … })` 之前

好处是不依赖任何传输实现：没有网络也能测；两个后端同一形状，两份 trace 可以对比；provider 的 `cache_control`、beta 头、重试信封都不进样本。

工具调用与工具结果不在"模型 payload"里，但同样跨越掩码边界两次：模型写/读的是占位符，工具执行用的是还原后的真值。所以工具条目存两份（§4.1）；**模型请求仍然只存掩码后的一份**，不因为工具条目而改变。

### 1.2 trace 不是审计账本

早期设计里还有一份独立的"合规审计"日志（`masking/audit.ts`：只存计数、字节数与 sha256，行内链式哈希，可以交给外部审查者）。它被移除了——**它记的东西 trace 的索引行已经有了**（`placeholders`、body 的 sha256 与字节数），而多维护一条并行的写入路径只带来两个真相。

代价要说清：

- trace 的 body **含内容**，脱敏关着时就是明文，因此**只能留在本机、随会话删除**，不能外发；
- 工具条目的 body 同时含真值与掩码值，敏感度更高，同样是本机文件；
- 需要"可外发给审查者"的证明时，正确做法是从 trace 索引里聚合（它本来就只有计数与哈希），而不是再写一份日志。

### 1.3 可观测性模型

trace 是一棵用 id 连起来的 span 树，不是单条“请求”：

- `request` / `response`：一次模型出站及其回答；`origin` 标明 `main` / `call_llm` / `mini` / `understand` / `ask_model` / `asr` / `subagent` / `compaction`，`parentRequestId` 指向发起它的那一轮。失败、被停止或截断的轮次也写一条 `status` 为 `error` / `truncated` 的 response，不让索引停在“只有请求”。
- `tool`：一次工具执行，同时保留实际值与模型可见值。
- `egress`：交接给某个 surface 的那一刻（权限/阻止检查通过之后才写；被拒绝的调用没有交出去，不写）；所有工具都写，留在本机的落为 `local`。
- `compaction`：一次上下文压缩的边界。压缩请求属于 provider，两边都拿不到完整的内部请求；能如实记录的是触发方式（manual/auto）与前后 token，Pi 还暴露摘要正文，Claude SDK 不暴露。`origin` 固定为 `compaction`：自动压缩挂在当轮请求下，手动压缩是一次独立操作，作为自己的根 span 存在（LangSmith 的 root run）。
- `mini` / `ask_model` / `asr`：摘要、标题、understand 的最终问答、语音识别这些会话内的模型调用，以 `origin` 的下钻出现；`asr` 覆盖本地与云端两条路径。一次工具调用若会发起多个模型调用（`understand_tool` → ASR → 回答），先由 `traceDrillDownStart` 开一个包装 span（`origin=understand`），内层调用带 `parentRequestId` 挂在它下面，收尾用 `traceDrillDownEnd`；包装 span 自己带 `parentToolUseId`（即该调用的 `tool_use` id），面板通过工具条目的 `toolUseId` 把它挂到 `tool` 下面。`asr_tool` 的单次识别同理，直接以 `parentToolUseId` 挂在它的工具条目下。
- `subagent`：Claude 的 Task / Agent 子代理运行。`SubagentStart` 开一个 `origin=subagent` 的 span，以 Task 工具条目的 `toolUseId` 为父（`parentToolUseId`）；开启 `forwardSubagentText` 后，带 `parent_tool_use_id` 的子代理回答写入该 span，子代理内部的工具调用与外发条目也带 `agentId` 并挂在它下面。子代理的 provider 请求本身不暴露，span 的 request 是合成占位（agent 类型 + id），回答取 `last_assistant_message`。
- `decision`：决策层调用（`decide` 工具与宿主侧的 adaptive thinking、task verdict、semantic labels、guarded mode 等）。一次调用一条 `kind: 'decision'`，自己就是根 span，不挂某一轮；body 同时存掩码后的 state、questions 与类型化回答（§4.3）。
- 跨会话：`spawn_session` 的子会话是独立 session，自带一份 trace；父 trace 的 `spawn_session` 工具条目带 `childSessionId`，子会话说所有条目带 `sessionId` / `parentSessionId`，两边独立但可互跳。
- PII/掩码：`placeholders`、工具两侧字段、`MaskingError` / withheld 结果；这些是“中间过程”的证据，而不是事后重扫。

索引行保持小而可 grep；完整 body 仍在 `bodies/`。

---

## 2. 数据形态

一次请求 = 索引里一行 + `bodies/` 里一个文件。

```text
sessions/<id>/llm/
  2026-12-03.jsonl          # 索引：一行一次请求、一次回答或一次工具执行
  bodies/
    q_50cbad60.zst          # 请求体（zstd；可能是整份，也可能是"基座 + 追加"的片段）
    a_bf84eefd.zst          # 回答体
    t_1c9e77aa.zst          # 工具执行体：{ input, maskedInput?, result, modelResult? }
    e_9a3c1b2d.zst          # 工具外发体：{ target, tool, input, maskedInput? }
    c_7f2a90de.zst          # 压缩边界体：{ trigger, tokensBefore?, tokensAfter?, summary?, detail? }
    d_4b8e1f02.zst          # 决策调用体：{ feature, provider, model, decisionId, state(掩码后), questions, answers?, usage?, latencyMs?, error? }
```

body 一律 **zstd** 压缩；低于压缩阈值的片段原样存，读取时用 zstd 的 magic 区分。

请求 body（解压后）的字段顺序是刻意固定的：

```json
{"backend":"pi","model":"deepseek-flash","connection":"…",
 "tools":[{"name":"mcp__session__SubmitPlan","source":"session","description":"…","inputSchema":{"type":"object"}},
          {"name":"Bash","source":"builtin"}],
 "systemPrompt":"…",
 "messages":[…],
 "previousToolCalls":[{"toolUseId":"t_1c9e77aa","toolName":"Read","status":"ok",
   "masked":{"input":{"file_path":"/tmp/⟦PER-7QX2M⟧.pdf"},"result":"⟦PER-7QX2M⟧"},
   "actual":{"input":{"file_path":"/tmp/周敏.pdf"},"result":"周敏"}}]}
```

- `tools` 是这一轮注入的工具定义：session / MCP 工具带完整 `description` + `inputSchema`，后端内置工具只有 `name`。
- `previousToolCalls` 是**上一轮**的工具调用与结果。`masked` 是模型看到的版本（默认阅读），`actual` 是本机的明文快照；掩码关闭时两侧相同，只写 `masked`。
- 顺序是刻意的：`tools` / `systemPrompt` 稳定，放前面；`messages` / `previousToolCalls` 每轮变化，放后面。前缀共享因此能把工具定义留在共享前缀里。

请求行：

```json
{"model":"deepseek-flash","backend":"pi","addedText":"客户 ⟦ORG-M8WZ2⟧ 的电话是多少？",
 "id":"q_50cbad60","ts":"2026-12-03T13:30:00.000Z","seq":1,"day":"2026-12-03",
 "bytes":111,"sha256":"1ef61c…","full":true,"storedBytes":111}
```

回答行：

```json
{"kind":"response","for":"q_50cbad60",
 "response":{"status":"ok","stopReason":"tool_use","ms":1840,
             "usage":{"tokIn":912,"tokOut":48,"cacheRead":776},"toolCalls":1},
 "id":"a_bf84eefd","seq":2,"bytes":113,"sha256":"494d92…","full":true,"storedBytes":113}
```

| 字段 | 用途 |
|---|---|
| `addedText` | 只放**本轮新增**的用户/助手文本。`rg` 靠它找轮次，不必解压 |
| `full` / `base` / `keep` | 这份体是整份，还是"上一个请求体的前缀 + 追加" |
| `sha256` + `bytes` | 重建后校验；对不上就报错，绝不返回"看起来合理"的报文 |
| `for` | 回答/工具执行指向的请求 |
| `response.status` | `ok` / `error` / `truncated`。没有它，半截回答会被当成完整回答 |
| `response.usage.cacheRead` | 服务端缓存命中；掉到 0 说明前缀变了 —— 正好是"该落 checkpoint"的信号 |
| `toolName` / `toolUseId` / `toolStatus` / `toolMs` | 工具条目：哪个调用、怎么结束（`ok` / `error` / `interrupted`）、耗时 |
| `egressTarget` | 外发条目：交给哪个 surface（`file` / `mcp` / `llm` / `web`） |
| `agentId` / `parentAgentId` | 子代理条目的运行 id 与父运行 id（Claude Task 已写入） |
| `sessionId` / `parentSessionId` | 每条条目所属会话与派生它的父会话；子代理/子会话的 trace 都带，便于跨 trace 聚合 |
| `childSessionId` | `spawn_session` 工具条目上，指向它创建的子会话 trace |

正文里图片是**原样 base64**（不省略）：要审"图里有没有漏掉身份证"，只能看图本身。

---

## 3. 前缀共享

### 3.1 为什么不用压缩算法硬扛

agent 循环每轮重发同一份前缀，所以请求体是**追加序列**。压缩（gzip/zstd）只能吃到**单份内部**的重复，吃不掉"第 12 轮把第 1 轮的 90% 又存了一遍"。

实测（20 轮、system + 20 个 tool schema、3 张截图、原始 3.00 MB）：

| 存法 | 体积 | 相对 |
|---|---|---|
| 原文每条都存 | 3.00 MB | 1× |
| 每条各自 gzip | 1.80 MB | 1.7× |
| **前缀共享** | **213 KB** | **14×** |
| 8 KB 内容分块去重 + gzip | （更差） | 块内压缩丢字典 |

表里的 gzip 是当时的编码；现在 body 用 zstd，前缀共享的结论不变。

### 3.2 编码

`base[0..keep) + append`，用 memcmp 求最长公共前缀（8 字节一比较，30 KB 体是微秒级）。三条判定：

| 条件 | 决定 |
|---|---|
| 今天的第一条 | 整份 |
| 公共前缀 < 本体的 50% | 整份（compaction、system 时间戳变了、工具表换了） |
| 累计 delta 字节 ≥ 再存一份整份 | 整份（链永远不比直接存更贵） |
| 距上次整份满 25 条 | 整份（防止链过长；默认 25，实测 10 会多花 130 KB） |

**每条链都属于 UTC 日，且每天的第一条一定是整份。** 这一条是剪枝安全的前提（见 §5）。

写入侧的两条性能约定：索引缓存按天增量更新，写完一条只 stat 一次，不重解析当天文件；body 超过 4 MB 时压缩降到 level 1 并走异步 zstd，避免截图类 payload 卡住主进程。

---

## 4. 回答

记录的是**组装后的消息**，不是 SSE 事件流：两端都已经把流拼好了（Claude SDK 的 `for await (const message of turnMessageSource)`、Pi 子进程的 `message_end`）。trace 写一次，热路径上没有逐 delta 落盘。

| 记录 | 不记录 |
|---|---|
| assistant 的 content blocks（文本、`tool_use` 的 input JSON） | `text_delta` / `input_json_delta` 等增量 |
| `stopReason`、`usage`、耗时 | 原始 SSE 行（要的话另开 `events.jsonl`，默认关） |

三条约定：

1. **回答不参与前缀链**。否则下一次请求的基座会变成一条回答，按天剪枝时断链。
2. **每次尝试都留一条**，同一 `for` 多条，按 `seq` 有序；读的人取最后一条，也能看到前一条为什么废了。
3. **失败也是记录**：`truncated`（没走到终结符）、`max_tokens`（被截断）、中止。

### 4.1 工具执行

工具不是模型回答，但一次对话如果停在工具执行中，它就永远不会进入下一次请求。所以工具单独写一条：

- `kind: 'tool'`，`for` 指向发起它的请求，`id` 以 `t_` 开头。
- body 是 `{ input, maskedInput?, result, modelResult? }`（zstd），一条记录同时回答两个问题：
  - `input` / `result`：工具实现**实际**收到的参数与返回。掩码开启时，参数里的占位符已经还原成真值，所以这是"执行了什么、成功没有"；
  - `maskedInput` / `modelResult`：模型**写出的参数**与模型**读到的结果**，用来审"敏感值有没有漏出去"；
  - 两侧共用同一个 `toolUseId`，一一对应；掩码关闭时不写 `maskedInput` / `modelResult`。
- meta：`toolName`、`toolUseId`、`toolStatus`（`ok` / `error` / `interrupted`）、`toolMs`。
- **不参与前缀链**：工具体没有稳定前缀，也不该成为下一次请求的基座。
- 正常结束在 `tool_result` 写；停止时对仍在途的工具写 `interrupted`，同样带上参数对。

另有一条 `kind: 'egress'`（`id` 以 `e_` 开头）：工具**真正被交出去**的那一刻的参数，body 是 `{ target, tool, input, maskedInput? }`，`target` 按 surface 分成 `file` / `mcp` / `llm` / `web` / `local`。它在工具返回之前就落盘，所以即使调用被中断，也留有"交出去了什么"。写在权限/使用前检查通过之后：被拒绝或被阻止的调用从未交给工具实现，因此不写 egress（模型的 request 里仍有这次 `tool_use`）。

**所有 tool call 都会写一条**：工具结果会进入下一轮模型请求，所以每次调用本身就是"模型将要读到什么"的证据，不能因为工具名不在名单里就跳过。session 工具由注册表元数据给出真实 surface（`call_llm` / `decide` / `understand_tool` → `llm`，`source_test` / `source_*_resource` / `source_*_prompt` → `mcp`，OAuth 触发与 `send_developer_feedback` → `web`），留在本机的（会话工具的本地命令、其它内置工具）统一落为 `local`。依赖运行时设置的（云 ASR、omni 路线）再由 handler 在真正发请求前用 `traceEgress` 补一条带实际 target 的记录。

两条记录都只到"交给工具实现/外部 surface 的参数"为止，**不记录工具的网络外发本身**（HTTP 请求体、邮件正文、浏览器流量，见 §9）。

面板默认显示掩码版本，切换只是换一份**已存字段**，不会重新掩码：`maskedInput` / `modelResult` 是工具执行当时、用当轮的 map 与设置写下的快照。之后改词表、改类型或重开掩码开关，都不会改动旧记录——这正是 trace 能回答"当时模型看到了什么"的前提。

### 4.2 上一轮工具调用内嵌进请求

工具结果在下一轮会作为历史的一部分再次进入模型。为了不依赖 `tool` 条目跳转，下一次 `request` 的 body 直接内嵌 `previousToolCalls`：

- 每个条目带 `toolUseId` / `toolName` / `status`；
- `masked` 是模型看到的参数与结果（占位符原样），**默认阅读**；
- `actual` 是本机明文快照（还原后的参数、工具原始返回），只用于判断执行是否成功；掩码关闭时两侧相同，因此不写 `actual`；
- 它和 §4.1 的 `tool` 条目是同一份内容，重复的字节交给 zstd 与前缀共享吸收。

一轮之内的工具调用仍挂在同一个 request id 下；这里的"上一轮"指上一次用户输入，不是同一次模型调用。

### 4.3 决策调用（Jev）

决策层（`decide` 工具，以及宿主侧的 adaptive thinking、task verdict、semantic labels、guarded mode、risk badges 等）同样是出站模型调用，所以同样留痕，只是形状不同：

- `kind: 'decision'`，`id` 以 `d_` 开头，`origin: 'decision'`。body 一次装下两侧：`{ feature, provider, model, decisionId, state, questions, answers?, usage?, latencyMs?, error? }`。
- `state` 与 `questions` 都是**掩码之后**真正发给 provider 的那份。开关打开时，整个请求先经会话的 masking runtime（`unknownKeys: 'full'`：决策 state 的键是各 feature 自己的 `message` / `command` / `goal`…，而 `instructions` / `criteria` 里也会带任务描述和 agent 写的文字，不能只掩 state）；掩不掉就**不发**，该决策点退回旧行为，绝不发原文。
- 回答是类型化的 `choice` / `score` / `noul`（选项键与概率），没有自由文本，原样存。
- **不参与前缀链**：决策 body 与模型 payload 没有公共前缀，若混进链会让下一轮请求退化为整份。它按工具条目的方式链外写入，因此按天剪枝仍然安全。
- **永远是自己的根 span**，不挂某一轮：宿主侧的决策发生在轮次之外（turn start、label、verdict），`decide` 工具那条已在 `tool`/`egress` 条目里，本身不需要父子关系。
- `decisionId` 指向 `decisions.jsonl` 中的同一行。trace 是 payload 快照，账本是指标与归因（model / usage / outcome / follow-up），两者用 id 对齐，不再互相复制。
- 掩码开且宿主给不出 masker（会话未知、runtime 打不开）时 fail closed：不调 provider，不写 trace。没有 session 的决策点（设置页的常量健康探测）不写。

---

## 5. 生命周期

- **开关**：默认开；`CRAFT_TRACE_REQUESTS=0` 是唯一关闭口。关时零写入、零开销。
- **写入是 fire-and-forget，且不在发送关键路径上**：请求先拿到 id 并发送，body 的序列化/扫描/压缩/落盘用 `setImmediate` 推到之后；回答和工具各自在事件到达时写。写失败只吞掉，绝不让本轮对话失败。
- **按目录串行**：延后的请求写与先到的回答/工具写共用一条队列，避免抢同一个 `seq`、交错 append。
- **单写者**：Pi 子进程不写文件，它把事件交回主进程（已有的 JSONL over stdio 通道），由主进程统一 append。两进程各开 `appendFile` 会把行交错、并在剪枝 `unlink` 与 append 之间丢数据。
- **崩溃**：末尾可能是半行；读取时跳过解析失败的行，不让一天的其余部分跟着作废。
- **时钟**：`ts` 一律 UTC ISO；`day` 由 UTC 日期决定。跨时区换算只发生在展示层。

---

## 6. 保留与删除

**默认不删。** trace 在会话目录里，删会话/删目录就是删 trace —— 这是结构保证，不是策略。想要自动清理的人自己开。

| 入口 | 语义 |
|---|---|
| `sessionUsage(dir)` | `{ entries, days, bytes }`，给面板显示"当前占用" |
| `pruneSession(dir, { keepDays })` | 只留最近 N 天（1 = 只留今天，0 = 全删） |
| `pruneSession(dir, { maxBytes })` | 体积兜底，默认 500 MB，按最旧的天整段删 |

**删除粒度只能是"整天"。** 每天第一条是整份，所以删一天不会留下孤儿 delta；而手删 `bodies/<id>.zst` 不会报错，只会让那一条轮次永久读不出来（sha256 会拒绝返回坏数据，但字节已经没了）。所以面板上的"清空"必须调 `pruneSession`，不能做"清空目录"。

500 MB 不是预算而是保险：正常使用 8 小时会话约 **0.5–1.5 MB**（60 轮 + 5 张截图；区间取决于截图大小，97 KB 的 UI 截图与 400 KB 的照片差 4 倍）。真正的增长源是**新内容**（文本增量 + 每张新图的 base64），不是轮数。

---

## 7. 检索

| 要找什么 | 用什么 | 代价 |
|---|---|---|
| 哪一轮提到某句话 | `rg` 索引行（`addedText`） | 免费，几 KB/行 |
| 最近的 N 条（面板列表） | `listTrace(dir, { limit, kind, origin })` | **只读索引，不碰 body**；kind/origin 在服务端过滤，`summary` 按整个索引计算 |
| 全文（含工具输出、system prompt、图片之外的一切） | `grepTrace(dir, pattern)` | 流式重建，20 轮 13–17 ms |
| 一轮的原文 | `readTrace(dir, { id })` | 一条链一次解压 |

列表不再重建 body：只有打开详情或全文搜索才解压。全文搜索会先去掉 `data:` URL——图片字节不是可搜索文本，扫它们只会让媒体多的会话卡住。

代价要讲清楚：**外部 `rg` 看不到 body**。这不是缺陷，是前缀共享的必然结果；使用者要接受"全文搜索走我们的工具"。

---

## 8. 失败模式

| 情形 | 后果 | 处理 |
|---|---|---|
| body 被改/损坏 | 重建出错误内容 | 逐条 sha256，不匹配就不返回 |
| 链的基座被删（手删文件、错误剪枝） | 该轮永久读不出 | 只允许整天删；`readTrace` 明确跳过而不是猜 |
| 流中断 | 半截回答被当成完整回答 | `response.status: 'truncated'` |
| 重试 | 同一轮两条回答 | 同一 `for` 多条，按 `seq` 取最后 |
| 磁盘满 | 日志写不进；**更糟的是会话保存也可能失败** | 写失败吞掉；500 MB 兜底 |
| 并发写 | 行交错、剪枝丢行 | 单写者（子进程回传，主进程落盘）+ 按目录写队列 |
| 时钟回拨 | 排序错乱 | 排序用 `(day, seq)`，不用 `ts` |

---

## 9. 明确不做

- **不合并跨会话 trace**。`spawn_session` 创建的是独立会话、独立 trace；两边用 id 互链：父 trace 的工具条目带 `childSessionId`，子会话说所有条目带 `sessionId` / `parentSessionId`。合并成一份会把两个会话的生命周期绑死，违背按会话清理的模型。
- **不抓网络**。不做 HTTP 中间件、不解析 SSE、不代理；要做的就是上面 §1.1 的那两个组装点。
- **不抓工具外发的具体内容**。`egress` 条目记录的是交给工具/外部 surface 的参数；HTTP 请求体、邮件正文、浏览器流量本身没有独立拦截——这也是 `recording_tool` 的帧至今未掩的原因之一。
- **不做合规审计**。没有单独的审计账本（已移除，见 §1.2）；要外发的证明从索引行聚合，body 不外发。
- **不做加密**。trace 与 `session.jsonl` 同级敏感，都靠"本机 + 随会话删除"；给它单独加密只会制造一个"以为安全了"的错觉。要加密的话，应该连会话一起做。
- **不做跨会话聚合**。按天、按会话聚合索引行（`rg`/jq 即可）是使用方式，不是本模块的职责。
- **不把决策账本并进 trace**。`decide`、task verdicts、semantic labels、guarded mode 的**指标**（model、usage、outcome/follow-up）仍只写在 `decisions.jsonl`（sha256 + 字节数，不含正文）；trace 只保存这次调用的 **payload 快照**（掩码后的 state + 类型化回答），两边用 `decisionId` 关联。合并成一份账只会制造第二个真相。
- **模型请求不做"脱敏后再存"**。请求体存的就是模型看到的那份（已掩码）；再掩一次会让"模型到底看到什么"变得不可知。工具条目是明确的例外：它同时存真值与掩码值，因为要同时回答"执行成功"与"掩码生效"。

---

## 10. 接入

| 位置 | 动作 |
|---|---|
| `claude-agent.ts` `traceOutbound` | 发送前 `traceRequest`（立即返回 id）；同时快照 `tools`（session/MCP 完整定义 + 内置名）并消费上一轮的 `previousToolCalls` |
| `claude-agent.ts` assistant 消息 | `traceReply` 写回答 |
| `claude-agent.ts` PreToolUse（还原点） | 记 `traceToolEgress`（`input` 真值 + `maskedInput` 占位符），并缓存参数对 |
| `claude-agent.ts` PostToolUse（`maskToolOutput`） | 掩码前缓存原始返回，供 `tool_result` 与模型可见结果配对 |
| `claude-agent.ts` `tool_start` / `tool_result` | 跟踪在途工具；结果到达写 `traceTool`（四个字段）；`forceAbort` 写 `interrupted` |
| `pi-agent.ts` `send({type:'prompt'})` 前 | `traceRequest`（立即返回 id）；用 `register_tools` 同一份 defs 快照 `tools`，并消费上一轮的 `previousToolCalls` |
| `pi-agent.ts` `message_end` | `traceReply` 写回答 |
| `pi-agent.ts` `pre_tool_use_request`（还原点） | 记 `traceToolEgress` 并缓存参数对；代理工具二次调用时保留第一次的占位符版本 |
| `pi-agent.ts` `mask_tool_result_request` | 子进程带上 `toolCallId`；主进程在掩码前缓存原始返回 |
| `pi-agent.ts` `tool_result` | 写 `traceTool`：`input` / `maskedInput` / `result` / `modelResult`；`abort` / `forceAbort` 写 `interrupted` |
| 两个后端 | 主轮失败/停止/截断：`traceTurnFailure` 写 `error` / `truncated` 的 response 并带 `ms`；压缩：`traceCompaction` 写 `kind: 'compaction'` 边界；多调用工具：`traceDrillDownStart` / `traceDrillDownEnd` 包一层，内层下钻带 `parentRequestId` |
| 决策层（宿主 + `decide` 工具） | `maskDecisionState`（掩码开关打开时）→ `SystemOneClient.decide` → `traceDecisionCall`：一条 `kind: 'decision'`，带掩码后的 state、questions、类型化 answers 与 `decisionId` |

请求 id 先生成、写入延后；回答会等对应请求写完再落盘，保证 `request → response → tool` 的顺序。

---

## 11. 现状

| 项 | 状态 |
|---|---|
| 存储（前缀共享 / checkpoint / 重建 / 剪枝 / 占用） | ✅ `trace-store.ts` |
| 模型输入（payload + `placeholders`） | ✅ `model-input-trace.ts` |
| 请求注入的工具 | ✅ `tools`：session / MCP 完整定义，内置工具记名称；Claude 的快照与注入共用同一份 surface 过滤 |
| 上一轮工具调用/结果 | ✅ `previousToolCalls`：`masked` 默认 + `actual` 明文快照 |
| 回答记录 | ✅ `appendResponse`；主轮失败/停止/截断也写 `error` / `truncated`，并带 `ms` / `toolCalls` |
| 下钻请求 | ✅ `origin` + `parentRequestId` / `parentToolUseId`；`call_llm` / `mini` / `understand` / `ask_model` / `asr` 已接；多调用工具用 `traceDrillDownStart` / `traceDrillDownEnd` 包一层，内层调用嵌套在其下，包装 span 通过 `parentToolUseId` 挂到自己的 `tool` 条目 |
| 摘要 / mini | ✅ `origin=mini`（标题、摘要、大结果、连接测试） |
| 子代理（Claude Task） | ✅ `SubagentStart` / `Stop` 开收 `origin=subagent` span；`forwardSubagentText` 把子代理回答写进该 span，工具/外发条目带 `agentId` 并挂在它下面；provider 内部请求不可见，request 为合成占位 |
| 跨会话链接 | ✅ 每条条目带 `sessionId` / `parentSessionId`；`spawn_session` 工具条目从结果里读取 `childSessionId`，两份 trace 独立但可互跳 |
| 压缩 | ✅ `kind: 'compaction'`、`origin=compaction`：trigger + 前后 token；自动压缩挂当轮，手动压缩是独立根 span；Pi 另有摘要正文，Claude SDK 只有边界 |
| 会话内模型调用边界 | ✅ agent 进程内的 `call_llm` / mini / understand / ASR；决策层的调用以 `kind: 'decision'` 记录掩码后的 payload，指标仍留在 `decisions.jsonl`，用 `decisionId` 对齐 |
| 决策层出站（Jev） | ✅ 所有决策点共用 `resolveDecisionEgress`：掩码开后请求（state + questions）先过会话 masker（`full` 检测），掩不掉就 fail closed；`decide` 工具与宿主侧的点都写 trace，无 session 的常量探测除外 |
| PII / 掩码过程 | ✅ `placeholders` + 工具两侧字段 + refused/withheld；不做事后重扫 |
| 工具执行 | ✅ `kind: 'tool'`，`tool_result` / `interrupted` |
| 工具请求/结果双份 | ✅ `input` / `maskedInput` / `result` / `modelResult`，同一 `toolUseId` 对应 |
| 工具外发条目 | ✅ `kind: 'egress'`，权限/阻止检查通过、真正交接时落盘；**被放行的 tool call 都写**，出站目标按注册表 `SESSION_TOOL_DEFS.egress`，留在本机的统一落为 `local` |
| 动态外发（云 ASR / omni） | ✅ handler 在真正发请求前 `traceEgress` 上报，带运行时解析出的 target |
| 接入两个后端 | ✅ Claude + Pi |
| 请求写入不在关键路径 | ✅ id 提前、`setImmediate` 落盘、按目录串行 |
| 列表只读索引 | ✅ `listTrace`，不重建 body；kind/origin 过滤 + `limit` 分页，`summary` 覆盖整个索引 |
| RPC `trace:usage` / `trace:prune` | ✅ `handlers/rpc/trace.ts`，按天整段删 |
| 面板内占用与清理 | ✅ `SessionTracePanel` 概览（当前会话占用 + 清空） |
| 面板明文 / 掩码切换 | ✅ 工具/egress 详情：**默认掩码**（忠实反映当时开关状态），存在掩码副本时可切到明文；掩码视图把 `maskedInput` / `modelResult` 换到 `input` / `result` |
| 面板入口 | ✅ 会话头部 `Activity` → trace dock（跟随焦点面板） |
| 面板 span 树 | ✅ `groupTraceSpans`：回答/工具/外发按 `for` 归到请求，下钻按 `parentRequestId` 缩进；工具内开出的下钻优先按 `parentToolUseId` → 工具条目的 `toolUseId` 挂到 `tool` 下面（条目不在当前页时退回 `parentRequestId`）；父条目不在当前页时留在顶层 |
| RPC `trace:list` / `trace:entry` | ✅ 索引倒序、kind/origin 过滤与分页、`summary` 概览；正文（图片字节 elide 成 `⟪png · 1.2 MB elided⟫`） |
| 会话内搜索 | ✅ 面板顶部输入框 → `trace:search`（`grepTrace`，200ms 防抖） |
| body 压缩 | ✅ zstd（`bodies/<id>.zst`）；低于阈值原样存 |

trace 不再记录这一项。残留检查属于掩码层：trace 是记录，既不能阻止发送，用不同作用域（整串、不过 prose 区间）重扫还会和真正做决定的层给出不同答案；拒绝发送的决定应在 `payload.ts` 的 `MaskingError` 那一侧。

工具结果同样不需要这一项：掩码时一旦残留就拒绝返回，模型只会读到 withheld 标记。

---

## 12. 运行时要求

- body 使用 `node:zlib` 的 zstd：**Node >= 22.15 / Bun >= 1.3.14**（Electron 39.2.7 自带 Node 22.21.1）。
- `trace-store.ts` 在模块加载时断言 zstd 存在，缺失直接抛错，不静默降级。
- `scripts/check-zstd.ts`（`bun run check:zstd`）在构建期断言能力与 Electron >= 39，已接入 `validate:dev` / `validate:ci`。

---

## 13. 未决

1. **图片要不要单独出一条索引**（`images: [{mime, bytes, sha256, w, h}]`）。有它就能在不解压的情况下看"这一轮发了几张图、多大"；代价是解析 body 得到。
2. **`addedText` 的边界**：工具输出算不算"本轮新增"。算，`rg` 更好用，索引行会大一些（工具输出可能几十 KB）。
3. **是否需要 `events.jsonl`**（原始事件，仅在某轮失败时落盘），用来复盘"流是怎么坏的"。
4. **trace 与 checkpoints 的关系**：压缩（compaction）之后前缀整体换掉，是否要在 trace 里标一条 `compaction` 分界，方便人读。
5. **工具外发的具体内容**：已有 `egress` 记录"交给工具的参数"，但 HTTP 请求体 / 邮件正文 / 浏览器流量仍未拦截；要不要为它们再开一条独立的 egress 记录，尚未定。
