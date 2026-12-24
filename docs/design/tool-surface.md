# 工具注入时机（Tool Surface）

> 状态：**已实现**。本文是这套判定的设计记录与实施依据。
> 范围：一次会话向 agent 广告哪些门（`browser_tool` / `computer_tool` / `android_tool` / `recording_tool` / `video_tool` / `understand_tool` / `device_tool` / `asr_tool` / `tts_tool` / `source_list_resources` / `source_read_resource` / `source_list_prompts` / `source_get_prompt`），以及这些定义在什么时候允许变化。不含具体命令语义（见各工具的资源文档）。
> 关键前提：**工具定义属于模型请求的固定前缀**。Claude 的 prompt cache 与 Pi 的每轮工具列表都以它为输入，定义改一次，整段前缀的缓存就作废。所以这里的核心问题不是"怎么判断"，而是"什么时候允许改"。

---

## 1. 目标

1. 显式开关（浏览器、桌面、手机）**打开**后下一轮生效；**关闭不立刻移除**，等下一次上下文压缩再移除。
2. 没有显式开关的资源（设备、媒体账号、语音识别）**按需开启**：没配过就不注入；第一次配好后注入。
3. 注入之后，运行期状态（设备上下线、增删账号、换模型、关闭开关）**不再改定义**；改变定义只发生在压缩时。
4. Claude 与 Pi 两个后端、Electron 与 headless server 两种部署，用同一份判定，不各写一套。

---

## 2. 唯一判定点

`packages/shared/src/agent/tool-surface.ts`

- `getToolSurfaceState(sessionId): ToolSurfaceState` —— 每轮读一次，回答这些门"此刻是否在"。
- `toolSurfaceSignature(state): string` —— 把各项压成一个可比较的字符串，供缓存 key / 重注册判断。
- `releaseToolSurfaceForCompaction(sessionId)` —— 压缩时释放所有粘性，让各道门按当下事实重算。
- `clearToolSurfaceState(sessionId)` —— 会话销毁时清掉宿主答案与所有 latch。

两个后端只消费，不自行判断：

| 后端 | 消费方式 |
|---|---|
| Claude | `getSessionScopedTools()` 把签名拼进 `sessionToolsCache` 的 key；签名变了就重建工具数组 |
| Pi | `buildSessionToolDefs()` 每次 prompt 前重算；与 `subprocessSessionToolDefs` 不同才 `register_tools` |

---

## 3. 两类门

### 3.1 有显式开关：宿主是第一道，设置是第二道

| 工具 | 第一道（宿主） | 第二道（人） | 表达式 |
|---|---|---|---|
| `browser_tool` | `getBrowserHostState(sessionId) !== false` | `getBrowserToolEnabled()` | 两者都真 |
| `computer_tool` | `getComputerHostState(sessionId) !== false` | `getComputerUseEnabled()` | 两者都真 |
| `android_tool` | `getAndroidHostState(sessionId) !== false` | `getAndroidUseEnabled()` | 两者都真 |
| `recording_tool` / `video_tool` | `getRecordingHostState(sessionId) ?? 浏览器宿主` | 无开关 | 只看宿主（解码器同一份） |

开关门同样带粘性，但方向是单向的（`switchDoorOffered`）：

- **开 → 真**：下一轮读取就把门加进来，这是人的主动请求。
- **关 → 仍为真**：不立刻移除。工具列表和系统提示词里的 Browser/Video 段都属于模型请求的缓存前缀，中途改写会让整段前缀失效。门会在**下一次压缩**时离开——那时前缀本来就要重写。
- **宿主门永远绝对**：宿主不能提供这道门时，开关和记忆都不算数（headless server 上怎么开都不会注入）。
- **关闭期间调用仍被拒绝**：`browser_tool` / `computer_tool` / `android_tool` 都在调用时报"已在设置中关闭"，所以"门还在"不等于"功能还开着"。

宿主答案在会话建立时写入，`packages/server-core/src/sessions/SessionManager.ts`：

- `setBrowserHostState(id, !!browserPaneManager)`
- `setRecordingHostState(id, !!browserPaneManager || !!CRAFT_RENDER_CLI)`
- `setComputerHostState(id, !!computerPaneFnsForSession)`
- `setAndroidHostState(id, !!androidPaneFnsForSession)`

"provider" 指宿主注入给 `SessionManager` 的能力实现回调：Electron 在启动时注入 `setComputerPaneFns` / `setAndroidPaneFns`，headless server 从不注入。因此 server 上这两道门的第一道永远是关的，设置里怎么开都不会注入。

第一道为真、但当下没有可用的驱动 / 手机没插，仍会注册，由调用时报出具体原因——这属于"门在、货暂时没有"，不改定义。

### 3.2 没有显式开关：按需开启 + latch

| 工具 | "有"的判定 | 首次为真后 |
|---|---|---|
| `device_tool` | `hasDevicesFn?.() ?? false` —— 配对记录非空（在线/离线都算） | 记住；之后遗忘设备、上下线都不再收回 |
| `asr_tool` | `asrReady()` —— 本地模型可用，或云端已选服务商 | 记住；之后换/删模型都不再收回 |
| `tts_tool` | `ttsReady()` —— `tts.json` 存在，语音合成已配置 | 记住；之后换/删 provider 都不再收回 |
| `understand_tool` | 宿主的 `recording` 门开，且 `omniUsesConnection() || omniReady()` | 记住；之后换/删模型都不再收回（宿主门仍绝对） |
| `source_list_resources` / `source_read_resource` | 至少一个已连接来源发布了资源或资源模板（`McpClientPool.hasResources()`） | 记住；之后来源移除、断开都不再收回 |
| `source_list_prompts` / `source_get_prompt` | 至少一个已连接来源发布了提示词（`McpClientPool.hasPrompts()`） | 记住；之后来源移除、断开都不再收回 |

latch 的实现是 `tool-surface.ts` 里按 sessionId 记录的若干 `Set<string>`。它带来的语义：

- **0 → 1 是允许的定义变化**：第一次配对设备、第一次出现媒体账号、第一次把 ASR 配好，会在下一次读取时把门加进来。这是"按需开启"的代价，每个会话最多各发生一次。
- **1 之后不再变**：这正是保护 prompt cache 的部分。
- **1 → 0 只发生在压缩**：`releaseToolSurfaceForCompaction()` 会清掉各门 latch（以及开关门的记忆）。资源仍在就立即重新 latch 上，资源真的没了才移除。
- **没有设备注册表的宿主视为"没配过"**（默认 `false`），不会白付 `device_tool` 的 brief。
- **没有 MCP 池的宿主（测试或未注册回调）视为"有"**（`hasSourceResourcesFn` / `hasSourcePromptsFn` 缺失时按 `true` 处理），保留这两组工具；只有真的探测过且没发现内容的池子才会把门关着，等来源首次发布时再打开。两道门按"资源 / 提示词"分开判定，不是"有任何 MCP 来源"：多数服务器两者都不发布。
- 新会话、进程重启会重新按当下状态评估一次。

---

## 4. 两个后端的执行链

### 4.1 Claude

1. `getSessionScopedTools()`（`packages/shared/src/agent/session-scoped-tools.ts`）每次被调用都读一次 surface。
2. 缓存 key = `sessionId::workspaceRootPath::project|session::<签名>`。
3. 按 surface 决定是否 `push` `device` / `media` / `asr` 等工具；`browser` / `computer` / `android` / `recording` 同理。
4. 设置变更时 `invalidateAllSessionToolsCaches()` 清缓存（浏览器/桌面/手机开关在 `config/storage.ts`；媒体账号与 ASR 的保存/下载完成在各自 RPC handler）。关开关时签名不变，重建结果与旧列表一致，模型侧前缀不受影响。
5. 压缩时 `resetPrerequisiteState()` 调 `releaseToolSurfaceForCompaction()`；若长连接 query 的签名因此变化，`applyReleasedToolSurfaceToLiveQuery()` 用 `setMcpServers()` 把新的 `session` server 热替换上去（不杀后台任务）。非长连接模式则在下一次 `query()` 创建时自然拿到新列表。
6. 三个开关门都有调用时校验：门还在、开关已关时直接报"已在设置中关闭"，不会落到面板去执行。
7. 系统提示词 append（`getSystemPrompt(..., browserToolsOffered)`）读的是粘滞 surface，不是实时开关；SDK 侧 `snapshot: true` 保证同一次 SDK 会话内不再重渲染。

### 4.2 Pi

1. spawn 时 `buildSessionToolDefs()` 算一次并注册给子进程。
2. 每次发送 `prompt` 前调用 `refreshSessionToolDefs()`：重算；只有名称或描述变化才重新发 `register_tools`。开开关在**当前这一轮**就生效，关开关不会改定义。
3. 压缩后 `resetPrerequisiteState()` 释放粘性；下一次 prompt 的 `refreshSessionToolDefs()` 才把该移除的门去掉。
4. 系统提示词每轮重算，但 Browser/Video 段同样读粘滞 surface，所以关开关不会让这一轮的 prompt 前缀失效。
5. 运行期状态变化（配对、账号、ASR）不会触发重发：latch 已经把它们挡在定义之外。

---

## 5. 什么会改变定义

| 变化 | 改定义？ | 生效时机 |
|---|---|---|
| 开关打开（0 → 1） | 是 | 下一轮 |
| 开关关闭（门已注入） | 是（延迟） | 下一次压缩（Claude 长连接经 `setMcpServers`，Pi 经下一次重注册） |
| 宿主 provider / 浏览器 / render host（通常只在进程启动时确定） | 是 | 下一次读取 |
| 首次配对设备（0 → 1） | 是 | 下一次读取（Claude 重建 / Pi 重注册） |
| 设备增删、上下线（已配对过） | 否 | — |
| ASR / TTS / 多模态首次就绪（0 → 1） | 是 | 下一次读取 |
| ASR / TTS / 多模态换配置、换模型、删除 | 否 | — |
| 来源首次发布资源 / 提示词（0 → 1） | 是 | 下一次读取（Claude 重建 / Pi 重注册） |
| 来源移除、断开、不再发布资源 / 提示词 | 否 | 门留到下一次压缩 |
| 上下文压缩 | 可能（释放所有粘性） | 压缩后的下一次读取 / 下一轮 prompt |
| 新会话 / 进程重启 | 重新评估 | — |

"下一次读取"对 Pi 就是当前这一轮的 prompt 之前；对 Claude 就是本次 `getSessionScopedTools()` 调用。

---

## 6. 部署差异

| | Electron | headless server |
|---|---|---|
| `browser_tool` | 有（BPM） | 无（第一道关） |
| `computer_tool` | 有 provider，看开关 | 无 provider，第一道关 |
| `android_tool` | 有 provider，看开关 | 无 provider，第一道关 |
| `recording_tool` / `video_tool` | BPM 或 render host | 仅 `CRAFT_RENDER_CLI` 存在时 |
| `device_tool` | 配对过才有 | 配对过才有；可远程驱动已配对桌面的 shell/files/browser/computer |
| `asr_tool` / `tts_tool` / `understand_tool` | 本地配置决定（`understand_tool` 另需 recording 宿主门） | 本地配置决定（`understand_tool` 另需 recording 宿主门） |
| `source_*_resources` / `source_*_prompts` | 来源发布内容才有 | 来源发布内容才有 |

server 上不能通过 `device_tool` 控制手机：设备能力只有 shell/files/browser/computer。

---

## 7. 已知取舍

- **关开关不立刻移除**：工具和系统提示词段落会留到下一次压缩；期间调用明确报"已在设置中关闭"。这样做是为了不让一次开关动作击穿整段缓存前缀。
- **latch 之后常开**：会话内把最后一台设备遗忘、把所有账号删掉，门仍在；直到下一次压缩才重算。调用会明确报错。
- **首次出现会失效一次缓存**：这是"按需开启"与"缓存稳定"之间选定的边界；压缩时会释放，所以也有收回路径。
- **压缩是唯一的收回点**：`releaseToolSurfaceForCompaction()` 清掉开关门记忆与三个 latch。资源仍在会立即重新 latch，只有真正关掉/消失的门才离开。
- **清理**：`SessionManager` 在会话销毁时调用 `clearToolSurfaceState(sessionId)`，清宿主答案与全部 latch，避免内存积累和 id 复用串状态。
- **不在 surface 里的输入**：`hasProject`（会话生命周期内固定，另在 Claude 缓存 key 中）、`miniModel`（`call_llm` 描述）、feature flags（如 `decide`）不属于运行期资源变化，按各自既有规则处理。

---

## 8. 代码与测试索引

- 判定：`packages/shared/src/agent/tool-surface.ts`
- Claude 消费与缓存 key：`packages/shared/src/agent/session-scoped-tools.ts`
- Pi 消费与重注册：`packages/shared/src/agent/pi-agent.ts`
- 宿主状态写入/清理：`packages/server-core/src/sessions/SessionManager.ts`（含来源门回调 `hasSourceResourcesFn` / `hasSourcePromptsFn`）
- 来源发布探测：`packages/shared/src/mcp/mcp-pool.ts`（`hasResources()` / `hasPrompts()`）
- 设置变更触发重建：`packages/shared/src/config/storage.ts`、`packages/server-core/src/handlers/rpc/media.ts`、`packages/server-core/src/handlers/rpc/asr.ts`
- 测试：`packages/shared/src/agent/__tests__/tool-surface.test.ts`、`packages/shared/src/agent/__tests__/pi-agent-tool-registration.test.ts`、`packages/shared/src/mcp/__tests__/mcp-pool-resources.test.ts`
