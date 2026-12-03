# 请求 trace：设计

> 状态：库已实现、未接入调用点　最后更新：2026-12-03　代码：[`packages/shared/src/agent/trace-store.ts`](../../packages/shared/src/agent/trace-store.ts)、[`model-input-trace.ts`](../../packages/shared/src/agent/model-input-trace.ts)

回答一个问题：**这一轮，模型看到了什么、又说了什么。** 不是"网线上流过了什么"。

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

- Claude：`claude-agent.ts` 的 `buildSDKUserMessage` / `buildTextPrompt`（`~:1744 / :1754 / :1762` 三条路径的产物）
- Pi：`pi-agent.ts:3058` 的 `send({ type: 'prompt', … })`

好处是不依赖任何传输实现：没有网络也能测；两个后端同一形状，两份 trace 可以对比；provider 的 `cache_control`、beta 头、重试信封都不进样本。

### 1.2 和审计日志的分工

| | 合规审计 `masking/audit.ts` | **本 trace** |
|---|---|---|
| 记什么 | 事件的**骨架**：类型、计数、占位符 id、body 的 sha256 | **原文**：system prompt、messages、图片 base64、模型回答 |
| 有没有值 | 没有值 | 有（是原文） |
| 谁能读 | 可长期保留、可外发 | 只在本机、随会话删除 |
| 目的 | 证明"掩了什么" | 审"掩得对不对"、复盘"模型说了什么" |

两者共用同样的按天文件与整段删除语义，**但不共用文件**：一条要能外发，一条不能。

---

## 2. 数据形态

一次请求 = 索引里一行 + `bodies/` 里一个文件。

```text
sessions/<id>/llm/
  2026-12-03.jsonl          # 索引：一行一次请求或一次回答
  bodies/
    q_50cbad60.gz           # 请求体（可能是整份，也可能是"基座 + 追加"的片段）
    a_bf84eefd.gz           # 回答体
```

请求行：

```json
{"model":"deepseek-flash","backend":"pi","addedText":"客户 ⟦ORG-M8WZ2⟧ 的电话是多少？",
 "id":"q_50cbad60","ts":"2026-12-03T13:30:00.000Z","seq":1,"day":"2026-12-03",
 "bytes":111,"sha256":"1ef61c…","full":true,"storedBytes":111}
```

回答行：

```json
{"kind":"response","for":"q_50cbad60",
 "response":{"status":"ok","stopReason":"tool_use","ms":1840,"attempts":1,
             "usage":{"tokIn":912,"tokOut":48,"cacheRead":776},"toolCalls":1},
 "id":"a_bf84eefd","seq":2,"bytes":113,"sha256":"494d92…","full":true,"storedBytes":113}
```

| 字段 | 用途 |
|---|---|
| `addedText` | 只放**本轮新增**的用户/助手文本。`rg` 靠它找轮次，不必解压 |
| `full` / `base` / `keep` | 这份体是整份，还是"上一个请求体的前缀 + 追加" |
| `sha256` + `bytes` | 重建后校验；对不上就报错，绝不返回"看起来合理"的报文 |
| `for` | 回答指向它回答的那条请求 |
| `response.status` | `ok` / `error` / `truncated`。没有它，半截回答会被当成完整回答 |
| `response.usage.cacheRead` | 服务端缓存命中；掉到 0 说明前缀变了 —— 正好是"该落 checkpoint"的信号 |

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

### 3.2 编码

`base[0..keep) + append`，用 memcmp 求最长公共前缀（8 字节一比较，30 KB 体是微秒级）。三条判定：

| 条件 | 决定 |
|---|---|
| 今天的第一条 | 整份 |
| 公共前缀 < 本体的 50% | 整份（compaction、system 时间戳变了、工具表换了） |
| 累计 delta 字节 ≥ 再存一份整份 | 整份（链永远不比直接存更贵） |
| 距上次整份满 25 条 | 整份（防止链过长；默认 25，实测 10 会多花 130 KB） |

**每条链都属于 UTC 日，且每天的第一条一定是整份。** 这一条是剪枝安全的前提（见 §5）。

---

## 4. 回答

记录的是**组装后的消息**，不是 SSE 事件流：两端都已经把流拼好了（Claude SDK 的 `for await (const message of turnMessageSource)`、Pi 子进程的 `message_end`）。trace 写一次，热路径上没有逐 delta 落盘。

| 记录 | 不记录 |
|---|---|
| assistant 的 content blocks（文本、`tool_use` 的 input JSON） | `text_delta` / `input_json_delta` 等增量 |
| `stopReason`、`usage`、耗时 | 原始 SSE 行（要的话另开 `events.jsonl`，默认关） |
| `attempts`：同一请求的第几次尝试 | 每次尝试都单独算一轮 |

三条约定：

1. **回答不参与前缀链**。否则下一次请求的基座会变成一条回答，按天剪枝时断链。
2. **每次尝试都留一条**，同一 `for` 多条，按 `seq` 有序；读的人取最后一条，也能看到前一条为什么废了。
3. **失败也是记录**：`truncated`（没走到终结符）、`parseErrors`（tool input JSON 拼不完整）、`max_tokens`。

---

## 5. 生命周期

- **开关**：默认关；关时零写入、零开销。
- **写入是 fire-and-forget**：写失败只记一笔调试日志，绝不让本轮对话失败。
- **单写者**：Pi 子进程不写文件，它把事件交回主进程（已有的 JSONL over stdio 通道），由主进程统一 append。两进程各开 `appendFile` 会把行交错、并在剪枝 `unlink` 与 append 之间丢数据。
- **崩溃**：末尾可能是半行；读取时跳过解析失败的行，不让一天的其余部分跟着作废。
- **时钟**：`ts` 一律 UTC ISO；`day` 由 UTC 日期决定。跨时区换算只发生在展示层。

---

## 6. 保留与删除

**默认不删。** trace 在会话目录里，删会话/删目录就是删 trace —— 这是结构保证，不是策略。想要自动清理的人自己开。

| 入口 | 语义 |
|---|---|
| `sessionUsage(dir)` | `{ entries, days, bytes }`，给设置页显示"当前占用" |
| `pruneSession(dir, { keepDays })` | 只留最近 N 天（1 = 只留今天，0 = 全删） |
| `pruneSession(dir, { maxBytes })` | 体积兜底，默认 500 MB，按最旧的天整段删 |

**删除粒度只能是"整天"。** 每天第一条是整份，所以删一天不会留下孤儿 delta；而手删 `bodies/<id>.gz` 不会报错，只会让那一条轮次永久读不出来（sha256 会拒绝返回坏数据，但字节已经没了）。所以设置页的"清理"必须调 `pruneSession`，不能做"清空目录"。

500 MB 不是预算而是保险：正常使用 8 小时会话约 **0.5–1.5 MB**（60 轮 + 5 张截图；区间取决于截图大小，97 KB 的 UI 截图与 400 KB 的照片差 4 倍）。真正的增长源是**新内容**（文本增量 + 每张新图的 base64），不是轮数。

---

## 7. 检索

| 要找什么 | 用什么 | 代价 |
|---|---|---|
| 哪一轮提到某句话 | `rg` 索引行（`addedText`） | 免费，几 KB/行 |
| 全文（含工具输出、system prompt、图片之外的一切） | `grepTrace(dir, pattern)` | 流式重建，20 轮 13–17 ms |
| 一轮的原文 | `readTrace(dir, { id })` | 一条链一次解压 |

代价要讲清楚：**外部 `rg` 看不到 body**。这不是缺陷，是前缀共享的必然结果；使用者要接受"全文搜索走我们的工具"。

---

## 8. 失败模式

| 情形 | 后果 | 处理 |
|---|---|---|
| body 被改/损坏 | 重建出错误内容 | 逐条 sha256，不匹配就不返回 |
| 链的基座被删（手删文件、错误剪枝） | 该轮永久读不出 | 只允许整天删；`readTrace` 明确跳过而不是猜 |
| 流中断 | 半截回答被当成完整回答 | `response.status: 'truncated'` |
| 重试 | 同一轮两条回答 | `attempts` + `for`，读时取最后 |
| 磁盘满 | 日志写不进；**更糟的是会话保存也可能失败** | 写失败吞掉；500 MB 兜底 |
| 并发写 | 行交错、剪枝丢行 | 单写者（子进程回传，主进程落盘） |
| 时钟回拨 | 排序错乱 | 排序用 `(day, seq)`，不用 `ts` |

---

## 9. 明确不做

- **不抓网络**。不做 HTTP 中间件、不解析 SSE、不代理；要做的就是上面 §1.1 的那两个组装点。
- **不做合规审计**。那是 `masking/audit.ts`，不含值、可外发（§1.2）。
- **不做加密**。trace 与 `session.jsonl` 同级敏感，都靠"本机 + 随会话删除"；给它单独加密只会制造一个"以为安全了"的错觉。要加密的话，应该连会话一起做。
- **不做跨会话聚合**。汇总（计数、类型分布）属于 audit，不属于原文。
- **不做脱敏后再存**。trace 存的就是模型看到的那份（已掩码）；再掩一次会让"模型到底看到什么"变得不可知。

---

## 10. 接入（待做）

| 位置 | 动作 |
|---|---|
| `claude-agent.ts:1744/1754/1762` | 在 `buildSDKUserMessage` / `buildTextPrompt` 末尾调 `traceModelInput` |
| `claude-agent.ts:1792` | `for await` 里 `message.type === 'assistant'` 时 `appendResponse`；`result` 补 usage |
| `pi-agent.ts:3058` | `send({type:'prompt'})` 之前调 `traceModelInput`（含 `images`） |
| `pi-agent.ts` `message_end` | `msg.role === 'assistant'` 时 `appendResponse` |

全部 fire-and-forget（`void … .catch(() => undefined)`），开关默认关。

---

## 11. 现状

| 项 | 状态 |
|---|---|
| 存储（前缀共享 / checkpoint / 重建 / 剪枝 / 占用） | ✅ `trace-store.ts`，16 条测试 |
| 模型输入（payload + `placeholders` + `residual`） | ✅ `model-input-trace.ts`，7 条测试 |
| 回答记录 | ✅ `appendResponse`（同一套测试里 4 条） |
| 接入两个后端 | ❌ 未做 |
| RPC `trace:usage` / `trace:prune` | ✅ `handlers/rpc/trace.ts`，按天整段删 |
| 设置页小节 | ✅ `settings/TraceSection.tsx`（当前会话占用 + 清理） |
| 面板：会话头部按钮 → 侧栏 trace tab | ✅ `ChatPage`（`Activity`）+ `TRACE_TAB_PATH` + `SessionTracePanel` |
| RPC `trace:list` / `trace:entry` | ✅ 索引倒序 + 正文（图片字节 elide 成 `⟪png · 1.2 MB elided⟫`） |
| 会话内搜索 | ✅ 面板顶部输入框 → `trace:search`（`grepTrace`，一次重建一趟，200ms 防抖） |

`residual` 是"审打码效果"的可审计指标：出站文本里还能被正则认出的结构化值数量，掩码正确时必须是 0。它只覆盖正则类（手机/身份证/邮箱/卡/密钥），人名与机构要么靠人看，要么另挂 `createOnnxDetector`（13 MB 常驻）。

---

## 12. 未决

1. **图片要不要单独出一条索引**（`images: [{mime, bytes, sha256, w, h}]`）。有它就能在不解压的情况下看"这一轮发了几张图、多大"；代价是解析 body 得到。
2. **`addedText` 的边界**：工具输出算不算"本轮新增"。算，`rg` 更好用，索引行会大一些（工具输出可能几十 KB）。
3. **是否需要 `events.jsonl`**（原始事件，仅在某轮失败时落盘），用来复盘"流是怎么坏的"。
4. **trace 与 checkpoints 的关系**：压缩（compaction）之后前缀整体换掉，是否要在 trace 里标一条 `compaction` 分界，方便人读。
