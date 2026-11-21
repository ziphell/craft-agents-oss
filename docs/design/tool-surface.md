# 工具注入时机（Tool Surface）

> 状态：**已实现**。本文是这套判定的设计记录与实施依据。
> 范围：一次会话向 agent 广告哪些门（`browser_tool` / `computer_tool` / `android_tool` / `recording_tool` / `device_tool` / `media_tool` / `asr_tool`），以及这些定义在什么时候允许变化。不含具体命令语义（见各工具的资源文档）。
> 关键前提：**工具定义属于模型请求的固定前缀**。Claude 的 prompt cache 与 Pi 的每轮工具列表都以它为输入，定义改一次，整段前缀的缓存就作废。所以这里的核心问题不是"怎么判断"，而是"什么时候允许改"。

---

## 1. 目标

1. 显式开关（浏览器、桌面、手机）拨动后，**下一轮**生效，不用重开会话。
2. 没有显式开关的资源（设备、媒体账号、语音识别）**按需开启**：没配过就不注入；第一次配好后注入。
3. 注入之后，运行期状态（设备上下线、增删账号、换模型）**不再改定义**。
4. Claude 与 Pi 两个后端、Electron 与 headless server 两种部署，用同一份判定，不各写一套。

---

## 2. 唯一判定点

`packages/shared/src/agent/tool-surface.ts`

- `getToolSurfaceState(sessionId): ToolSurfaceState` —— 每轮读一次，回答七个门"此刻是否在"。
- `toolSurfaceSignature(state): string` —— 把七项压成一个可比较的字符串，供缓存 key / 重注册判断。
- `clearToolSurfaceState(sessionId)` —— 会话销毁时清掉宿主答案与 latch。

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
| `recording_tool` | `getRecordingHostState(sessionId) ?? 浏览器宿主` | 无开关 | 只看宿主 |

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
| `media_tool` | `media-channels.json` 里存在至少一个真实媒体账号 | 记住；之后增删账号、启停、换模型都不再收回 |
| `asr_tool` | `asrReady()` —— 本地模型可用，或云端已选服务商 | 记住；之后换/删模型都不再收回 |

latch 的实现是 `tool-surface.ts` 里的三个 `Set<string>`（按 sessionId）。它带来的语义：

- **0 → 1 是允许的定义变化**：第一次配对设备、第一次出现媒体账号、第一次把 ASR 配好，会在下一次读取时把门加进来。这是"按需开启"的代价，每个会话最多各发生一次。
- **1 之后不再变**：这正是保护 prompt cache 的部分。
- **没有设备注册表的宿主视为"没配过"**（默认 `false`），不会白付 `device_tool` 的 brief。
- 新会话、进程重启会重新按当下状态评估一次。

---

## 4. 两个后端的执行链

### 4.1 Claude

1. `getSessionScopedTools()`（`packages/shared/src/agent/session-scoped-tools.ts`）每次被调用都读一次 surface。
2. 缓存 key = `sessionId::workspaceRootPath::project|session::<签名>`。
3. 按 surface 决定是否 `push` `device` / `media` / `asr` 等工具；`browser` / `computer` / `android` / `recording` 同理。
4. 设置变更时 `invalidateAllSessionToolsCaches()` 清缓存（浏览器/桌面/手机开关在 `config/storage.ts`；媒体账号与 ASR 的保存/下载完成在各自 RPC handler）。清缓存后重建的结果若与签名一致，模型侧前缀不变。
5. `browser_tool` 另有一道调用时校验：旧列表在开关关闭后仍可能被调用一次，直接报"已在设置中关闭"。

### 4.2 Pi

1. spawn 时 `buildSessionToolDefs()` 算一次并注册给子进程。
2. 每次发送 `prompt` 前调用 `refreshSessionToolDefs()`：重算；只有名称或描述变化才重新发 `register_tools`。
3. 子进程在下一次构建 prompt 的工具列表时读取最新注册——所以开关变化在**当前这一轮**就生效。
4. 运行期状态变化（配对、账号、ASR）不会触发重发：latch 已经把它们挡在定义之外。

---

## 5. 什么会改变定义

| 变化 | 改定义？ | 生效时机 |
|---|---|---|
| 浏览器 / 桌面 / 手机开关 | 是 | 下一轮 |
| 宿主 provider / 浏览器 / render host（通常只在进程启动时确定） | 是 | 下一次读取 |
| 首次配对设备（0 → 1） | 是 | 下一次读取（Claude 重建 / Pi 重注册） |
| 设备增删、上下线（已配对过） | 否 | — |
| 首次出现媒体账号（0 → 1） | 是 | 下一次读取 |
| 媒体账号增删、启停、换模型 | 否 | — |
| ASR 首次就绪（0 → 1） | 是 | 下一次读取 |
| ASR 模型替换、删除 | 否 | — |
| 新会话 / 进程重启 | 重新评估 | — |

"下一次读取"对 Pi 就是当前这一轮的 prompt 之前；对 Claude 就是本次 `getSessionScopedTools()` 调用。

---

## 6. 部署差异

| | Electron | headless server |
|---|---|---|
| `browser_tool` | 有（BPM） | 无（第一道关） |
| `computer_tool` | 有 provider，看开关 | 无 provider，第一道关 |
| `android_tool` | 有 provider，看开关 | 无 provider，第一道关 |
| `recording_tool` | BPM 或 render host | 仅 `CRAFT_RENDER_CLI` 存在时 |
| `device_tool` | 配对过才有 | 配对过才有；可远程驱动已配对桌面的 shell/files/browser/computer |
| `media_tool` / `asr_tool` | 本地配置决定 | 本地配置决定 |

server 上不能通过 `device_tool` 控制手机：设备能力只有 shell/files/browser/computer。

---

## 7. 已知取舍

- **latch 之后常开**：会话内把最后一台设备遗忘、把所有账号删掉，门仍在；调用会明确报错。这样做是为了不让"资源消失"这一运行期事件击穿缓存。
- **首次出现会失效一次缓存**：这是"按需开启"与"缓存稳定"之间选定的边界。
- **清理**：`SessionManager` 在会话销毁时调用 `clearToolSurfaceState(sessionId)`，清宿主答案与三个 latch，避免内存积累和 id 复用串状态。
- **不在 surface 里的输入**：`hasProject`（会话生命周期内固定，另在 Claude 缓存 key 中）、`miniModel`（`call_llm` 描述）、feature flags（如 `decide`）不属于运行期资源变化，按各自既有规则处理。

---

## 8. 代码与测试索引

- 判定：`packages/shared/src/agent/tool-surface.ts`
- Claude 消费与缓存 key：`packages/shared/src/agent/session-scoped-tools.ts`
- Pi 消费与重注册：`packages/shared/src/agent/pi-agent.ts`
- 宿主状态写入/清理：`packages/server-core/src/sessions/SessionManager.ts`
- 设置变更触发重建：`packages/shared/src/config/storage.ts`、`packages/server-core/src/handlers/rpc/media.ts`、`packages/server-core/src/handlers/rpc/asr.ts`
- 测试：`packages/shared/src/agent/__tests__/tool-surface.test.ts`、`packages/shared/src/agent/__tests__/pi-agent-tool-registration.test.ts`
