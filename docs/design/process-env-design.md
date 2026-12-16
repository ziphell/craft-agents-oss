# 子进程环境（PATH / 代理）设计

> 状态：已实现（见 §11 实现记录）
>
> 目标：解决长驻子进程（Pi/Claude/MCP）环境快照陈旧的问题，让「用户新装软件」和「应用代理设置变化」能稳定生效，同时保持实现简单——不在多个层级到处拼 env、不做进程内热更新。

## 1. 问题

当前环境变量的生命周期是「进程创建时定格」：

- Electron 启动时继承一份 `process.env`；macOS 只在启动时跑一次登录 shell 取 PATH（`apps/electron/src/main/shell-env.ts`）
- 应用再把 `resources/bin`、venv bin 等前置进 PATH，并把 `CRAFT_PYTHON` / `VIRTUAL_ENV` 注入主进程
- Pi 子进程每个会话 spawn 一次，继承当时的 `process.env`（`packages/shared/src/agent/pi-agent.ts`）
- Claude SDK 子进程创建时用 `buildClaudeSubprocessEnv()` 固定 env（`packages/shared/src/agent/options.ts`）
- Bash 工具每条命令新 spawn 一个 shell，但 env 来自 Pi 进程的旧快照（pi 的 `getShellEnv()` 只在旧 PATH 前拼自己的 bin）
- MCP stdio server 由宿主进程 spawn，env 来自宿主 `process.env`（去敏后）+ source 配置的 `config.env`（`packages/shared/src/mcp/client.ts`）
- automation script 的 env 只有 `CRAFT_*` + 平台必需变量，由 `buildScriptEnv()` 构造（`packages/shared/src/automations/utils.ts`）

由此产生的问题：

| 场景 | 现在的结果 |
|---|---|
| 用户安装了把新目录加进系统 PATH 的软件（Windows 注册表、macOS `.zshrc` 里的 export） | 运行中的应用和已有会话看不到；重启应用才行，只重开会话也不行 |
| 用户修改应用代理设置（direct / system / custom、系统代理变化） | 主进程的 Node dispatcher 和 Electron session 立即生效，但运行中的 Pi / Claude 子进程仍用旧 `HTTP(S)_PROXY`；只有新会话拿到新值 |
| 系统代理每 60s 轮询更新 | 主进程更新了，已有子进程不会跟着变 |
| stdio MCP server 需要走代理 | 拿不到应用代理：`getProxyEnvVars()` 只注入 Pi / Claude 子进程，没进宿主 `process.env`；HTTP MCP 走宿主 undici dispatcher，反而能跟随 |
| 自动化脚本走代理 | 拿不到代理变量 |

本质是同一个问题：**长驻进程把它 spawn 时的 env 当成了永久事实，而系统的 PATH / 代理会变化。**

## 2. 设计原则

> **env 只在进程创建时决定；env 变了就换进程。**

不引入「进程内 env 热更新」或「每个组件各自维护 env」：

- 不通过 JSONL 给 Pi 子进程推 `env_update`
- 不改网络拦截器做 ProxyAgent 热更新
- 不让每个工具、MCP client、shell wrapper 各自拼一套 env
- 不在 turn 进行中途切换环境（同一轮内环境保持一致）

统一规则：

1. 宿主进程维护唯一一份**有效环境快照**（`PATH` + 代理变量）
2. 所有子进程在 spawn 时从快照取 env（直系继承或通过统一 helper 合并）
3. 快照真正变化时，把长驻子进程标记为 stale，**空闲时轮换**（dispose，下次使用按新快照重新 spawn）

## 3. 有效环境快照

由宿主进程（桌面端 = Electron main；hub = server 进程）持有，内容仅限本次要刷新的部分，不复制全量 OS 环境（避免带 secrets）：

```
EnvSnapshot {
  version: number            // 每次实际值变化时 +1，用于判断子进程是否陈旧
  path: string               // 完整 PATH：overlay 前缀 + OS 基础 PATH
  proxy: {                   // 与 getProxyEnvVars() 输出一致的 6 个变量
    HTTP_PROXY?, http_proxy?,
    HTTPS_PROXY?, https_proxy?,
    NO_PROXY?, no_proxy?
  }
}
```

- 快照是不可变值；写新快照时整体替换并递增 `version`
- 比较规范化后的 `path` 与 `proxy`，值没变不递增版本（避免轮询引起无谓重启）
- 宿主把快照同步到自己的 `process.env`（PATH 整体替换、代理变量设置/删除），这样直接继承 `process.env` 的 spawn 路径也拿到最新值；同时向需要显式合并的 spawn 点（Pi / Claude / MCP / automation）暴露 `getChildEnv(extra?)`

### 3.1 PATH 组成

```
有系统 Python 时：  [overlay] + [OS 基础 PATH]
没有系统 Python 时：[overlay] + [fallback Python] + [OS 基础 PATH]
  overlay: resources/bin（pi 的 bin 在 pi getShellEnv 中继续前置）
  fallback Python: 应用 venv bin/Scripts
```

- overlay 由应用自己控制：`resources/bin` wrapper 目录
- **用户已有的 Python 优先**：快照检测 OS 基础 PATH 是否已有可用 `python3`（Windows 为 `python.exe`/`python3.exe`，跳过 WindowsApps 占位符与未装 CLT/Xcode 的 macOS `/usr/bin/python3` 桩）。有则**完全不把应用 venv 放进 PATH**，保证 pyenv/conda/项目激活的 venv 不被覆盖；没有时才把 venv 作为 fallback 放到基础 PATH 前面（兜底同时能盖过 WindowsApps / macOS stub）
- 应用 venv 仍通过 `CRAFT_PYTHON` 供 `transform_data` / `script_sandbox` / automation 内部使用；**不向 shell 注入 `VIRTUAL_ENV`**（避免 `uv pip` 等误判目标环境）
- **显式别名**：overlay 里加入一个 shim 目录，提供 `craft-python`（指向 app venv 解释器，用于 `craft-python -m pip install <pkg>` 或 `python3` 缺失时执行脚本）。系统提示词说明这个 helper，普通 `python3` 解析仍遵循用户环境
- OS 基础 PATH 按平台刷新（见 §4），刷新失败保留旧快照；刷新后重新检测 Python 是否存在（检测结果变化也会 bump version）
- 用户装进已有 PATH 目录的软件不需要刷新就能用；只有 PATH 列表本身变化才需要刷新

### 3.2 代理

- 逻辑沿用 `packages/shared/src/config/proxy-env.ts`：
  - `direct`：无代理变量
  - `custom`：设置里的 `httpProxy` / `httpsProxy` / `noProxy`（大小写都设置）
  - `system`：Electron main 用 `session.defaultSession.resolveProxy()` 解析（`apps/electron/src/main/network-proxy.ts`），转成 `HTTP(S)_PROXY` + `NO_PROXY`（含 loopback 和探测为 DIRECT 的主机）
- 代理快照变化时同时更新主进程 undici dispatcher（现有逻辑），并把新代理变量写进快照 → 影响后续所有 spawn

## 4. PATH 刷新策略

只刷新 `PATH`；不重读其他环境变量（secrets、用户 token 等不因此扩散）。

### Windows

- 读取注册表 `HKCU\Environment\Path` 与 `HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Environment\Path`，按 Windows 规则合并（系统 PATH + 用户 PATH），展开 `REG_EXPAND_SZ` 中的 `%VAR%`
- 优先在宿主进程内读取（可复用已随包的 koffi 调 Win32，或由主进程读取后更新快照）；若用子进程（`reg query`），放到异步后台做，不阻塞命令
- TTL 建议 5–10s；只在快照实际变化时 bump version

### macOS / Linux

- 复用 `loadShellEnv()` 的登录 shell 取环境方式，但**只提取 PATH**：`<shell> -l -i -c 'echo __CRAFT_PATH__ && ...'`（具体 marker 见实现）
- **必须在后台异步 + 单飞（single-flight）**：登录 shell 通常 100–400ms，重配置的 zsh 可能更久；带 2–5s 超时
- 同一时刻只允许一个刷新在跑；TTL 建议 15–30s，或在新会话 / 新一轮开始时触发一次刷新
- 刷新失败保留旧 PATH
- 可选：监听 `.zshrc` / `.zprofile` / `.bashrc` 等文件变化提前触发刷新，TTL 作兜底

### 生效时机（延迟上限）

- 路径快照变化 → 当前 turn 结束后、下一轮开始前轮换长驻子进程
- 用户装完新 PATH 软件后：最多一个 TTL + 一个 turn 边界即可在新一轮 Bash 中可见（不需要重启应用）

## 5. 子进程如何拿 env（传播矩阵）

| 子进程 / 组件 | spawn 位置 | env 来源 | 陈旧处理 |
|---|---|---|---|
| Bash shell | Pi 子进程内 | 继承 Pi 子进程 env | Pi 子进程按 §6 轮换；turn 内保持一致 |
| Pi 子进程 | `pi-agent.ts` | host 快照 + `getProxyEnvVars()`（合并进 spawn env） | env 版本变化 → stale → 空闲轮换 |
| Claude SDK 子进程 | `options.ts` / claude-agent spawn | `buildClaudeSubprocessEnv()` 改为从快照取 | 同 Pi |
| stdio MCP server | `mcp/client.ts`（宿主进程） | 宿主 env（已含快照）+ 去敏 + `config.env` 覆盖 | 快照变化 → 下次连接/使用时用新 env 重启连接 |
| HTTP MCP | 宿主进程内 fetch | 宿主 undici global dispatcher | 代理变化时现有逻辑已更新（桌面端） |
| 自动化 script | `script-executor.ts` | `buildScriptEnv()` + 快照（PATH? 代理待定，见 §8） | 每次运行本来就是新进程，无需轮换 |
| 其他工具 helper（rg / fd / MCP 等） | Pi 或宿主 | 继承其父进程 env | 随父进程轮换 |

**优先级**：`config.env`（source 显式配置）> 会话 `envOverrides` > 快照写入的代理/PATH > 宿主原有 env。显式配置不被快照覆盖。

**去敏不放松**：MCP 仍过滤 `BLOCKED_ENV_VARS`；快照只新增 PATH 和代理变量，不刷新其他 OS 环境变量。

## 6. 长驻子进程轮换（rotation）

- 快照 `version` 在 Pi / Claude 子进程创建时记录到 agent 实例上
- 在「会话空闲、下一轮消息开始前」检查：`agent.envVersion !== snapshot.version` → dispose 旧子进程并按新快照重新 spawn
- 正在进行的 turn 不打断：环境切换到本轮结束后的边界再生效；同轮内 Bash / LLM / 工具看到的环境保持一致
- 轮换不丢会话历史（history 在磁盘 / 宿主侧），实现为透明重建子进程；代价是下一轮首 token 略慢
- 失败恢复：轮换 spawn 失败时沿用旧子进程并记录告警，避免会话直接不可用
- MCP：快照变化后把 stdio MCP 连接标记 stale；下次取工具 / 调用前关闭旧 transport 并按新 env 重连（不需要主动打断所有会话）

### 为什么不用热更新

- 网络拦截器在 Pi 子进程启动时读取 `HTTPS_PROXY` 并建 ProxyAgent（模块级 const）；热更新需要改拦截器并重建 dispatcher，还有并发请求切换的时序问题
- Pi 的 `process.env` 被 SDK、MCP、web 工具、helper 进程多处隐式读取，逐处改为读快照容易漏
- 「换进程」对所有这些隐式继承者一次生效，实现路径唯一

## 7. 与 runtime / Python 环境的关系

- `preparePythonRuntimeEnv()` 仍负责创建 app 级 venv 并把 venv bin 加进**overlay 前缀**；快照刷新时 overlay 保持不变
- Linux AppImage 挂载路径变化导致 venv 重建的问题仍是独立项，不在本文范围

## 8. 已确认决策

1. **automation 继承代理，不继承 PATH**：`buildScriptEnv()` 仍保持白名单，但额外传入当前快照的代理变量（`HTTP_PROXY` / `HTTPS_PROXY` / `NO_PROXY` 及小写）；脚本本来就是绝对路径 spawn 解释器，不需要 PATH
2. **PATH TTL**：Windows 5–10s、macOS/Linux 15–30s；首版只做 TTL/轮次触发，不做文件监听（可作为后续优化）
3. **MCP 重启时机**：懒重连——快照变化后不会打断进行中的 turn；空闲会话在下一轮开始前重建 agent（同时 `disconnectAll` 旧 MCP pool），新连接用新 env 重连
4. **hub / standalone server 的系统代理**：hub 无 Chromium `resolveProxy`，`system` 模式降级为「依赖服务进程环境」；`custom` 模式从设置计算后进快照；文档写明
5. **hub 的 PATH 刷新**：首版只做桌面端；server 端保留快照接口并初始化自进程 env + `custom` 代理，后续需要再加刷新

## 9. 实现落点（草案）

- `packages/shared/src/config/env-snapshot.ts`（新）：快照类型、读写、版本、`getChildEnv()`、PATH 合并与去重
- `apps/electron/src/main/runtime-env.ts`（新）：PATH 刷新（Windows 注册表 / macOS 登录 shell 异步）、代理变化桥接、把快照同步进 main `process.env`
- `apps/electron/src/main/network-proxy.ts`：代理更新后同步快照（替代仅写 `systemProxyEnv`）
- `packages/shared/src/agent/pi-agent.ts`：记录创建时的快照版本；新增「空闲轮换」入口；spawn 使用快照 env
- `packages/shared/src/agent/options.ts`：`buildClaudeSubprocessEnv` 从快照合并代理
- `packages/shared/src/mcp/client.ts`：stdio env 从快照取（含代理），保留 `config.env` 覆盖；连接池支持重建
- `packages/server-core`：会话管理器在发送下一轮消息前检查并轮换 stale agent；MCP pool 懒重连
- `packages/shared/src/automations/utils.ts` + `script-executor.ts`：按 §8 决策合并代理
- `packages/server/src/index.ts`：hub 端初始化快照（静态 PATH；custom 代理从设置计算）

## 10. 测试与验收

单元测试：

- 快照只在有效值变化时递增 `version`；规范化比较（PATH 分隔符 / 大小写盘符、代理 URL 末尾斜杠）
- PATH 合并：overlay 永远最前、去重、Windows 注册表解析与 `%VAR%` 展开、登录 shell 输出解析失败回退
- 代理映射：direct / custom / system 三种模式；大小写变量成对出现；空值删除旧变量
- MCP env：`config.env` 覆盖代理；敏感变量仍被过滤；代理进入 stdio env
- 轮换判断：版本相同不触动；版本不同且空闲 → 重建；turn 中不打断

集成 / 手工验收：

1. 保持会话打开，修改应用代理（custom → 另一个端口或 system）：当前回复不中断；下一轮 Bash `env | grep -i proxy` 与 LLM 请求都走新代理，旧会话无需重启应用
2. 运行中改系统代理：最多一个轮询周期 + 下一轮生效
3. 运行中安装一个把新目录加入 PATH 的软件（或直接改注册表 / `.zshrc` 后新建目录放可执行文件）：最多一个 TTL + 下一轮，Bash 里能直接执行，无需重启应用
4. 在 MCP source 里检查 stdio MCP 子进程 env 含代理；切换代理后下次调用 MCP 时新连接使用新代理
5. 同一 turn 内多次 Bash 调用看到的环境一致（不会中途变化）
6. hub（Linux 服务器）：custom 代理设置能进快照并传给 Pi/Bash/MCP；`system` 模式按文档降级

## 11. 实现记录

- `packages/shared/src/config/env-snapshot.ts`：快照状态与 API（`configureEnvSnapshot` / `setEnvBasePath` / `setProxyEnvOverlay` / `setSystemProxyEnv` / `getChildEnv` / `getEnvSnapshotVersion` / `basePathProvidesPython`）；`proxy-env.ts` 保留为兼容 re-export；`process.env` 同步维护，但只恢复/删除快照自己管理过的代理键（保留继承来的代理变量）；`getChildEnv` 同时补齐 UTF-8 文本环境（`LANG`/`LC_CTYPE` 缺失或 `C`/`POSIX` 时设 UTF-8 locale，`LC_ALL` 仅在 C/POSIX 时改，并设置 `PYTHONUTF8=1` / `PYTHONIOENCODING=utf-8`）
- `packages/shared/src/utils/python-runtime.ts`：`applyPythonRuntimeEnv()` 只设置 `CRAFT_PYTHON`；不再写 shell 的 `VIRTUAL_ENV` / `PATH`，shell 兜底由 `fallbackPathEntries` 负责。`craft-python` shim、venv 的 `pip`/`pip3` 包装脚本与内部脚本 env 均清除 `PYTHONHOME`、设置 `PYTHONNOUSERSITE=1` 与 `PYTHONUTF8=1`/`PYTHONIOENCODING=utf-8`，避免用户环境影响随包解释器、让 `~/.local` 包盖过 app venv 或 Windows 下输出/文件使用 ANSI 代码页；无系统 Python 时 fallback PATH 先放 `<CONFIG_DIR>/python-fallback` 的 `python`/`python3` 包装脚本，再放 venv bin；`basePathProvidesPython` 在 Windows 同时识别 `.bat`/`.cmd`/无扩展名 shim（pyenv-win）
- `packages/shared/src/utils/runtime-shims.ts`：生成 `<CONFIG_DIR>/shims/craft-python`（Windows 同时写 `.cmd` 供 cmd/PowerShell 使用）；sh 脚本在 Windows 上把盘符路径转换为 Git Bash/MSYS 的 `/c/...`（优先 `cygpath -u`）或 WSL 的 `/mnt/c/...`；该目录加入 overlay PATH；系统提示词增加一行 Python helper 说明
- `apps/electron/src/main/path-refresh.ts` + `runtime-env.ts`：Windows 注册表（HKLM+HKCU，`%VAR%` 展开）、macOS/Linux 登录 shell 提取 PATH；后台定时单飞刷新（win 7s / posix 20s），启动后 1.5s 首次刷新；overlay = `resources/bin`，venv bin 作为 `fallbackPathEntries` 仅在基础 PATH 无可用 Python 时启用（`basePathProvidesPython`）
- `apps/electron/src/main/index.ts`、`packages/server/src/index.ts`：启动时初始化快照（server 不做后台刷新，代理来自 `custom` 设置或继承环境）
- `apps/electron/src/main/network-proxy.ts`：系统代理解析结果经 `setSystemProxyEnv()` 进入快照；设置变更立即刷新 overlay 并 bump version
- `packages/shared/src/agent/pi-agent.ts`、`agent/options.ts`、`mcp/client.ts`、`mcp/validation.ts`、`automations/utils.ts`：spawn env 从快照取（MCP 运行时与连接校验共用 `buildStdioMcpEnv`，过滤敏感变量并保留 `config.env` 覆盖；automation 只加代理变量，不加 PATH）
- `packages/shared/src/mcp/proxy-fetch.ts`：HTTP/SSE MCP transport 注入代理感知 fetch——桌面端沿用 `network-proxy` 配置的 undici 全局 dispatcher；hub（Bun）按当前快照逐请求传 `proxy`（scheme 代理优先、`ALL_PROXY` 回退、NO_PROXY 绕过），代理 env 补齐 `ALL_PROXY`/`all_proxy`；NO_PROXY 工具函数移入 shared 供两端复用
- `packages/server-core/src/sessions/SessionManager.ts`：`backendEnvVersion` 记录子进程创建时的版本；`tryRefreshAgentRuntime` 在发送路径发现版本漂移 → 若 `agent.isProcessing()` 则延后，否则 dispose（连同 MCP pool）并重建；重建完成后记录当前版本
- 测试：`env-snapshot.test.ts`、`path-refresh.test.ts`、`refresh-connection-runtime.test.ts`（env 漂移重建 / mid-stream 延后）、`script-executor.test.ts`（代理进入脚本 env）

## 12. 非目标（本次不做）

- 进程内 env 热更新 / 拦截器 ProxyAgent 热更新
- 每条 Bash 命令单独读取系统 PATH（性能不可接受）
- 刷新完整 OS 环境变量（仅 PATH 与代理）
- turn 进行中途切换代理或 PATH
