# 消息回卷（rewind）与「重新生成」 — 开发文档

> **定位**：本文写**已经发出的一轮对话如何被撤回到某个边界**：转录怎么截断、provider 侧的 SDK 会话怎么跟着退、失败时怎么拒绝而不是假装成功。四个入口共用同一个原语：`rewindTo`（原语）、`regenerateLastTurn`（重跑最后一问）、`editAndResend`（改后重发）、`deleteMessage`（从这条起删）。
>
> **一句话**：**Craft 的转录是给人看的，模型的记忆在 provider 的 SDK 会话里；所以「回卷」必须同时做两件事——删行，以及把会话重新指向一份从截断点分叉出来的 SDK 会话。**
>
> **状态**：`rewindTo`、`regenerateLastTurn`、`editAndResend`、`deleteMessage` 已实现。
>
> **读法**：§1 术语；§2 为什么不能只删行；§3 交互与协议；§4 回卷的不变量；§5 失败与退化；§6 代码位置与测试；§7 已知风险与未做的部分；§8 对产物的影响。

---

## 1. 术语

| 说的是 | 用 | 说明 |
|---|---|---|
| 把转录截断到某条消息之前 | **回卷**（rewind） | 该消息及其之后全部移除；`conversationId` 不变（不是 `/reset`） |
| 截断点 | **边界消息** | `rewindTo(sessionId, messageId)` 的 `messageId` |
| 截断点之前最后一条**最终**助手消息 | **锚点**（anchor） | provider 侧可以用来 resume/fork 的位置 |
| 用同一段文本再跑一遍最后一轮 | **重新生成**（regenerate） | 回卷到那条用户消息（含）→ 再发一次；旧回答被**替换**而非并列 |
| provider 侧会话 | **SDK 会话** | Claude: `~/.claude/projects/<cwd-hash>/…`；Pi: `sessions/<id>/.pi-sessions/` |

---

## 2. 为什么不能只删行

`storedSession.messages` 是**转录**：界面、搜索、导出、上下文的种子都读它。但每一轮真正喂给模型的是 `resume(sdkSessionId)` 之后的**增量**——模型记得什么，由 provider 的会话文件决定，不由 JSONL 决定。

因此：

- 只删 JSONL → 界面干净了，**模型仍然记得**被删的那段，下一轮会用「用户问过这句话、我已经答过」的口吻继续。
- 只清 `sdkSessionId` → 模型忘光了；对于截断到会话开头是对的，截断到中间则是**丢失上下文**。

结论：回卷必须复用 **Branch from this message** 已经打通的 SDK 分叉链路，只是分叉落回**本会话**而不是新建会话：

```
Claude : resume(自己的 sdkSessionId) + forkSession: true + resumeSessionAt(锚点 uuid)
Pi     : PiSessionManager.forkFrom(自己的 .pi-sessions 最近文件) + branch(锚点 entry id)
```

锚点由 sidecar 提供（`sessions/<id>/meta/{claude,pi}-turn-anchors.json`），**只对非中间助手消息写入**——这正好使「截断到某条用户消息之前」落到上一轮最终回答上。

---

## 3. 交互与协议

### 3.1 会话命令

```ts
// SessionCommand（packages/shared/src/protocol/dto.ts）
| { type: "rewindTo"; messageId: string }
| { type: "regenerateLastTurn" }
| { type: "editAndResend"; messageId: string; content: string }
| { type: "deleteMessage"; messageId: string }
```

两者都返回 `RewindResult`：

```ts
interface RewindResult {
  removedCount: number   // 被移除的消息数（边界消息及其之后）
  messageCount: number   // 剩余消息数
  forked: boolean        // 模型上下文是否在截断点分叉
}
```

### 3.2 广播

新增一种会话事件（不改 `conversation_changed` 的语义 —— 那个事件表示「换了一段对话」）：

```ts
| { type: "transcript_rewound"; sessionId; fromMessageId; removedCount; messageCount; forked }
```

客户端收到后**整段重取**（`getSessionMessages`），与 `conversation_changed` 同一处理方式：截断点之后的消息已经不存在，增量 patch 会留下幽灵。WebUI / Android 复用同一份 renderer，无需改动。

### 3.3 UI

两处入口：

- **最后一轮助手回复的底部**（`Branch` 左侧）新增 `Regenerate`；运行中不提供。
- **用户消息悬浮**时：气泡上方显示时间（「今天 21:05」），气泡**下方一排图标**——`编辑` / `复制` / `删除`；运行中、待确认（`isPending`）、排队中（`isQueued`）不提供。
  - 图标**右对齐、贴着气泡**：气泡本身右对齐，右缘即行右缘；早期版本把它们锚在行首，短消息上必须点到整行最左才够得着。这一行位于文档流里（高度始终预留），所以指针扫过不会让转录跳动，也不会盖住气泡正文。紧凑/触屏模式常显——触屏没有 hover。
  - `Edit` 就地变成 textarea（`Esc` 取消、`Cmd/Ctrl+Enter` 发送）。**没有「只保存」**——模型已经被喂过旧文本，只改转录会让屏幕与模型记忆不一致；确认即重问（服务端回卷 + 重发）。
  - `Copy` 复制的就是气泡里显示的文本。
  - `Delete` 先弹确认框，`{{count}}` 是本条及之后的行数（线性转录，没有可挂回去的分支）；确认后不自动发送。
  - 落在压缩摘要之前的提问，图标保留但**禁用**，标题说明原因（§5）。

---

## 4. 回卷的不变量

`SessionManager.rewindTo` 依次保证：

1. **只在空闲时执行**。`requireIdleSession` 拒绝 `isProcessing` 或队列非空的会话（`CONVERSATION_UNAVAILABLE`），与 `/reset`、切段同一把闸。
2. **边界必须存在**。找不到消息 → `REWIND_UNAVAILABLE`，不改任何状态。
3. **要么分叉，要么明确降级**：
   - 剩余转录非空 且 存在本会话的 SDK 会话 且 找到锚点 → 写 fork 参数（`branchContextStrategy='sdk-fork'`、`branchFromSdkSessionId/SessionPath/SdkCwd/SdkTurnId`），清 `sdkSessionId`，销毁现有 agent；
   - 剩余转录为空 → 清空转录与 `sdkSessionId`，下一轮开新 SDK 会话（此时**语义精确**）；
   - 剩余转录非空 但 没有锚点 → **拒绝**（`REWIND_UNAVAILABLE`）。不降级的原因是：继续跑会让模型带着被删的内容作答，比报错更糟。前端提示改用 Branch。
4. **锚点跟着消息一起消失**。剪掉 sidecar 中已不在转录里的锚点，否则以后的分叉（本会话或从它分支出去的会话）可能 resume 到被删的位置。
5. **派生字段跟着转录走**。`messageCount` / `preview` / `lastMessageRole` / `lastFinalMessageId` / `tokenUsage` 重置；`tokenUsage` 是会话级聚合、无逐条用量，故置零，由下一轮的 `context_usage` 校正（见 §5）。
6. **落盘后广播一次**。`persistSession` → `flushSession` → `transcript_rewound`，避免客户端读到半截。

`regenerateLastTurn` 在此之上：取最后一条**人的**用户消息（`role==='user'`，跳过 `isQueued` 与 `hidden`），校验有正文或附件，然后 `rewindTo(该消息)` + `sendMessage(同一文本, 重建的附件)`。附件用 `storedPath` 经 `readFileAttachment` 重建，因此纯附件提问也能重生成。

`editAndResend(messageId, content)` 只多两道门：目标必须是 `role==='user'`，且新文本或原附件至少有一个非空；然后 `rewindTo` + `sendMessage(新文本, 原附件)`。

`deleteMessage(messageId)` = `rewindTo` + 不发送；它不做角色限制（UI 只在用户消息上提供），语义就是「从这条起不要了」。

---

## 5. 失败与退化

| 场景 | 结果 | 理由 |
|---|---|---|
| 轮次进行中 / 队列非空 | 拒绝（`CONVERSATION_UNAVAILABLE`） | 与手动压缩、切段一致：先停或先等 |
| 撤销到会话开头 | 清空，`forked:false` | 精确：新会话本来就该没有上下文 |
| 截断点落在压缩摘要内（`cutIndex <= 最后一条 compaction_complete`） | 拒绝（`REWIND_UNAVAILABLE`） | 那段对模型只是一份摘要，没有可切的轮次；用原文重新播种等于把压缩掉的东西再塞回去 |
| 没有可用锚点，但保留段没有摘要（导入/转移的会话、SDK 谱系被 retry 或换模型替换、uuid 被修剪、没有存活的助手轮次） | **退化播种**：`degraded:true`，下一轮由「读完保留转录的新会话」继续 | seed 只取**保留后**的转录，所以模型仍然看不到被删内容；代价只是保真度（轮次变文本），且客户端会明确提示 |
| 截断点落在轮次中间 | 允许，但语义近似 | 见下 |
| `tokenUsage` | 置零，下一轮校正 | 会话级聚合，无法逐条回退 |
| Pi 的 `continueRecent` | 分叉会新建文件 | 详见 §7 的已知风险 |
| 回卷成功但随后的发送失败 | 转录已缩短，报错给用户 | 重发是一次点击；比「假装成功」诚实 |

**截断点落在轮次中间**：`rewindTo` 允许任意 `messageId`，但模型会从「上一条最终助手消息」继续。因此行内可见内容可能多于模型所见。当前 UI 只从轮次边界发起（重新生成），后续「删单条」接口应把边界限制在轮次起点，或显式说明。

**为什么「摘要内」拒绝、其余退化**：判据是“保留段里有没有压缩标记”，而不是“有没有锚点”。有标记 → 模型对那段只有摘要，重新播种会把压缩要省掉的上下文成倍塞回；没有标记 → 保留转录就是全部事实，播种既不泄漏被删内容，又能让会话继续。两个分支都对用户可见：拒绝时提示改用 Branch，退化时客户端 toast 说明“已重建上下文”。

**不变量（两条都不破）**：① 被移除的消息永远不进模型的上下文（fork 剪在锚点处 / seed 只读保留段）；② 任何拒绝都发生在改动之前（`messages`、`sdkSessionId`、锚点文件、广播都不动）。

---

## 6. 代码位置与测试

| 位置 | 内容 |
|---|---|
| `packages/shared/src/protocol/dto.ts` | `SessionCommand` 两个变体、`RewindResult`、`transcript_rewound` 事件 |
| `packages/shared/src/protocol/types.ts` | 错误码 `REWIND_UNAVAILABLE` |
| `packages/server-core/src/handlers/session-manager-interface.ts` | `rewindTo` / `regenerateLastTurn` |
| `packages/server-core/src/handlers/rpc/sessions.ts` | 两个 `case`（纯转发） |
| `packages/server-core/src/sessions/SessionManager.ts` | `rewindTo`、`resolveRewindAnchor`、`regenerateLastTurn`、`prunePiTurnAnchors` / `pruneClaudeTurnAnchors` |
| `packages/ui/src/components/chat/TurnCard.tsx` | 底部 `Regenerate` 按钮（仅最后一轮、非流式中） |
| `apps/electron/src/renderer/components/app-shell/ChatDisplay.tsx` | 用户消息悬浮操作、就地编辑器、删除确认框；`handleRegenerate` / `handleEditResend` / `handleDeleteMessage` |
| `apps/electron/src/renderer/components/app-shell/AssistantTurnItem.tsx`、`ChatDisplay.tsx` | 透传与 `handleRegenerate` |
| `apps/electron/src/renderer/App.tsx` | `transcript_rewound` → 整段重取 |
| `packages/shared/src/i18n/locales/{en,zh-Hans}.json` | `chat.regenerate`、`toast.couldNotRegenerate` |

测试（`packages/server-core/src/sessions/message-rewind.test.ts`）覆盖不需要 provider 的那一半：

- 截断 + fork 参数 + 锚点剪枝 + 一次广播；
- 撤销到首条 → 清空、不分叉；
- 忙碌拒绝；
- 有 SDK 会话但无锚点 → 拒绝且不改状态；
- 消息不存在 → 拒绝；
- `deleteMessage`：删尾 + 广播；未知消息 / 忙碌 → 拒绝；
- `editAndResend`：回答不能编辑、空文本且无附件 → 拒绝且状态不变；忙碌 → 拒绝；
- `regenerateLastTurn`：无可重跑的问题 / 忙碌 → 拒绝。

---

## 7. 已知风险与未做的部分

1. Claude 的 `resumeSessionAt` 依赖 uuid 仍然存在；压缩或 SDK 修剪后只能拒绝（现有 branch 链路已有一次重试与 lineage 校验，回卷复用它）。
2. Pi 的 `continueRecent` 以「最近修改的 `.pi-sessions` 文件」认定当前会话；回卷会产生新的 fork 文件，多端或重启后理论上可能挑错。建议后续在 `meta/` 记录「当前 active pi session file」，本 PR 未做。
3. 保留策略：被截断的那段没有单独归档（不同于 `/reset` 会写进 `conversations/`）。若产品上需要「撤销刚才的删除」，再引入归档版本。
4. 子会话 / 自动化 / 消息网关持有被删消息 id 时，`replyTo`、注解等引用会悬空——与现有删除语义一致，暂不处理。

---

## 8. 对产物的影响

产物库（`packages/shared/src/creations/`）是从**转录 + 文件系统**派生的——`sessions/<id>/session.jsonl` 里的 tool 记录决定「谁做出来的」，磁盘决定「还在不在」。回卷截断的是转录，所以它搬走的是**出处**，不是文件。

| 文件在哪 | 回卷后 | 机制 |
|---|---|---|
| `sessions/<id>/{data,plans,downloads,long_responses,attachments}` | 卡片仍在，出处从「Write · 第 N 轮」降级为「disk · 文件 mtime」 | `discoverDocuments` 按目录归属补回，`messageId` 为空 |
| `projects/<slug>/` 内 | 同上，归属仍是该项目的 slug | 同上 |
| 生成的图片/音视频（`assets/` + `.gen.json`） | 仍在，出处反而更稳（note 记着 `session` 与生成时间） | `discoverGeneratedMedia` 认 note，不认转录 |
| 工作区外的路径（`place: external`） | **卡片静默消失** | 唯一记得它的是那条工具调用；discovery 只扫工作区 |
| 源码树里靠 `explicit`（`--out`）才进库的文件 | 消失 | 它本来就只靠「工具说这是输出」才在库里 |

三件不受影响：

- **版本历史**（`creations/versions.ts`）按 `(mtime,size)` 记快照，与「哪一轮」无关；重新生成后同一路径再写会多一条版本，被删那一版仍在历史里。
- **缓存**自动失效：键是 `(size, mtimeMs)`，转录变小就重解析该会话，旧 hit 自然消失。
- **过程产物**（右侧栏 Files 的会话目录树）读的是目录本身，与转录无关。

两个需要接受的后果：

1. **回卷不回滚副作用。** 编辑重发三次，`data/` 里会留三份旧输出。删文件比删消息危险，这是有意的选择。
2. **工作区外的产物会静默消失**，用户不会收到提示。

本 PR 不改 `creations`：它的语义没错（产物是文件的事实，转录只是证据）。若要「删了也能指认」，两条后续路：把被删消息归档到 `sessions/<id>/meta/rewound.jsonl`，让扫描器当第二份证据（ghost origins，约 1 人日，缓存键需带上该文件的 size/mtime）；或只在会话头记 `rewoundAt`、在卡片上标注「产出它的那一轮已被编辑/删除」（约半天）。
