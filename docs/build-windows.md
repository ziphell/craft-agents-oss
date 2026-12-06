# Windows 安装包构建指南（Craft Agents）

> 结论：**正式出包直接用 `build-win.ps1`**（一键完成所有 staging）；`electron:dist:win` 快捷指令会构建、stage 模型与 cli-tools（含目标架构 sharp）并打包，但 `vendor/bun` 与 SDK native binary 仍**只有 `build-win.ps1` 会准备**，缺了会产出起不了 Pi agent 的包。自 2026-09-29 起，`electron:build:main` 会把刚构建的 pi-agent-server 与 interceptor 源码**自动 stage** 到 electron-builder 读取的位置（见第 1 节表格），所以它不会再打进旧的 pi 子进程。

## 1. 目录要求（重点）

electron-builder 的 `files` / `extraResources` 相对路径**都以配置文件所在目录 `apps/electron/` 为基准**解析（见 `apps/electron/electron-builder.yml`）。打包前必须满足：

| 路径（相对 `apps/electron/`） | 用途 | 谁准备 |
| --- | --- | --- |
| `dist/**/*` | main.cjs / preload / renderer | `electron:build` |
| `dist/resources/webui/**` | 浏览器 / 手机客户端的 Web UI（服务端在 RPC 端口上直接发它） | `electron:build:assets`（内含 `webui:build`）；`build-win.ps1` 显式跑一步 |
| `resources/pi-agent-server/index.js` | Pi 子进程（win 段 extraResources） | `electron:build:main` 自动 stage（同 build-win.ps1） |
| `vendor/bun/bun.exe` | bun 运行时（extraResources，Pi 子进程依赖） | 只有 `build-win.ps1`（固定下载 bun-v1.3.14 baseline） |
| `packages/shared/src/unified-network-interceptor.ts` 等 4 个 ts | interceptor（`files` 段） | `electron:build:main` 自动 stage（同 build-win.ps1） |
| `resources/bin/win32-x64/{uv.exe,adb.exe}` | Python 脚本运行时（transform_data / script_sandbox）与 Android 面板 | `build-win.ps1` 调 `fetch-uv` / `fetch-adb`；`electron:dist:win` 自带 |
| `resources/cli-tools/dist/**` | img-tool / asr-tool / ical-tool / silk-tool（OCR、语音、图片归一化） | `build-win.ps1` / `electron:dist:win` 调 `build-cli-tools`（含 OCR 模型与目标架构 sharp） |
| `packages/messaging-whatsapp-worker/dist/worker.cjs` | WhatsApp 渠道的 worker 子进程 | `build-win.ps1` 调 `build:wa-worker` |

以上凡是标了 `build-win.ps1` 的，都是 **gitignore 的构建产物** —— 新克隆的仓库里一个都没有，而且缺了都是**静默**的：缺 uv 只是脚本工具报错，缺 worker 只是 WhatsApp 不通，缺 cli-tools 只是 OCR/语音失效。`electron:validate-strict` 会把 uv / adb / 三个工具判为 **required**（其他若干块在 `--strict` 下也算必需），所以漏了会在打包前失败，而不是发出一个坏包。

另外：

- electron-builder 命令本身**必须在 `apps/electron/` 下执行**（两个 package.json 快捷指令已自动 `cd`）。
- 仓库根需要：`bun` 在 PATH、根 `node_modules` 含 SDK / ripgrep（monorepo hoisting）。
- `electron-builder.yml` win 段 extraResources 引用 `../../node_modules/@anthropic-ai/claude-agent-sdk-win32-x64`（仓库根）。

## 2. 方式 A：直接执行 `build-win.ps1`（推荐，完整出包）

脚本根据自身路径自动推导 `$ElectronDir`（`apps/electron`）和 `$RootDir`（仓库根），**在任意目录执行均可**；脚本头注释约定从 `apps/electron` 下运行。

```powershell
# 任选其一：
# 1) 从仓库根执行（推荐）
powershell -ExecutionPolicy Bypass -File apps\electron\scripts\build-win.ps1

# 2) 或先 cd 到 apps/electron，再按脚本头注释的方式执行
cd <repo-root>\apps\electron
powershell -ExecutionPolicy Bypass -File scripts\build-win.ps1
```

```powershell
# 只验证能打包（不出 NSIS，快 1-2 分钟）：产物在 apps\electron\release\win-unpacked
powershell -ExecutionPolicy Bypass -File apps\electron\scripts\build-win.ps1 -Dir
```

脚本参数：

| 参数 | 作用 |
| --- | --- |
| `-Dir` | `electron-builder --dir`：只产出 `release\win-unpacked`，跳过 NSIS 安装包 |
| `-NoSignEdit` | 跳过 electron-builder 对可执行文件的改写/签名。**只在机器解不开 winCodeSign 时用**（见下），代价见表格后的提醒 |
| `-NoOffice` | 本次构建**不发布 office 功能**（文档编辑器四块、engine bundle、sheet sidecar、GenOffice 命令行）。这些块要从 GenOffice 检出里构建，没有检出就做不出来 —— 不加这个开关时 `validate-assets --strict` 会在那种机器上直接失败，也就是「干净克隆一条命令到底」只在已经有 GenOffice 的机器上成立。加了之后它们是被**主动丢弃**而不是缺失，应用打开文档时会自己说明未安装 |
| `-Publish <never\|always\|onTag>` | 透传给 electron-builder，默认 `never`。注意 `electron-builder.yml` 的 `publish` 指向**上游**的 generic 主机（`thecraftagents.com`），`always` 不会进本仓库的 release |

> **改写可执行文件默认是开的，不要随便关**：那一步（rcedit）负责把**图标、ProductName、版本信息**写进 exe。关了之后 exe 保留的是 Electron 自己的：任务栏显示 **Electron 图标**、属性里写 `Electron / GitHub, Inc.`、版本号是 Electron 的 —— 装完看起来就不像本应用。
>
> 只有一种情况需要 `-NoSignEdit`：winCodeSign 包里带 symlink，没开开发者模式、也不是管理员时解压失败，7za 报错后 electron-builder 会**无限重下同一个包**（很像卡死）。这种机器要么开 Developer Mode / 用管理员 shell，要么接受“没有自己的图标”这个代价。本机（2026-11-28）实测默认路径可用，产物 `ProductName=Craft Agents`。

该脚本自动完成全流程（`apps/electron/scripts/build-win.ps1`）：

1. 杀掉 node / npm / electron / electron-builder 残留进程（Windows 文件锁）
2. 清理 `apps/electron\vendor`、`node_modules\@anthropic-ai`、`packages`、`release`
3. 在仓库根执行 `bun install`
4. 下载固定版本 bun（`bun-v1.3.14`，x64 baseline）→ `apps/electron\vendor\bun\bun.exe`，校验 SHA256
4b. **补齐 OSS 导出不含的资产**：`fetch-uv` / `fetch-adb` / `fetch:ocr-models` / `fetch:sherpa-vad` / `build-cli-tools` / `build:wa-worker`（全部幂等，已存在则直接跳过）
5. stage SDK：core + `claude-agent-sdk-win32-x64` → `apps/electron\node_modules\@anthropic-ai\`，并建 `claude-agent-sdk-binary` alias（缺包时自动 `npm pack` 跨架构拉取）
6. 拷贝 ripgrep、interceptor 4 个 ts → `apps/electron\packages\shared\src\`
7. 构建 subprocess servers（`bun run server:build:subprocess`）、main（esbuild）、preload、renderer（vite）、**webui**、copy-assets（含 `validate-assets --strict`；传了 `-NoOffice` 时为 `--strict --no-office`）
8. 拷贝 `pi-agent-server/index.js` → `apps/electron\resources\`
9. 在 `apps/electron` 下执行带 EBUSY 重试的 `electron-builder --win --x64 [--dir] --publish <mode>`（**默认改写 exe**，写入图标 / ProductName / 版本；只有传 `-NoSignEdit` 时才追加 `-c.win.signAndEditExecutable=false`，见上面的参数表）
10. 校验产物：`-Dir` 时看 `release\win-unpacked` 里有没有可执行文件、整棵树多大；否则看 `release\Craft-Agents-x64.exe`

> `bun-v1.3.14` 是刻意固定的：Windows Bun 1.3.9 在 Worker 线程销毁时会泄漏线程并 segfault，该问题在 1.3.13 修复。**不要降级**；CI 的 `1.3.10` 只用于单测/类型检查，Pi 子进程的图片缩放当前走 in-process（不使用 worker）。

产物：`apps/electron\release\Craft-Agents-x64.exe`（`-Dir` 时是 `release\win-unpacked\`）

> **网络受限时的 `bun install`**：electron 的 postinstall 会从 GitHub 拉二进制，连不上时报 `ECONNRESET`，而且往往要跑很久才失败。这时代码本身没问题，是网络问题；先用
> `ELECTRON_SKIP_BINARY_DOWNLOAD=1 bun install` 装上依赖即可（之后 electron-builder 会自己取它需要的 Electron 版本）。这一步脚本不代你决定。

## 3. 方式 B：package.json 快捷指令（增量重打包）

快捷指令定义在仓库根 `package.json`：

```powershell
# 必须在【仓库根】执行（脚本内部使用根相对路径）
cd <repo-root>

bun run electron:dist:win        # 正式打包
bun run electron:dist:dev:win    # dev 运行时（CRAFT_DEV_RUNTIME=1，走本地 walk-up 路径解析）
```

实际等价于：

```text
bun run electron:build   # main + preload + renderer + resources + webui + assets（构建到 apps/electron/dist/）
cd apps/electron && electron-builder --config electron-builder.yml --win
```

**前提**：方式 B **不会**执行方式 A 的第 2/4/5 步（清目录、`bun install`、下载/校验 bun、stage SDK、拷 ripgrep）。pi-agent-server 与 interceptor 源码已由 `electron:build:main` 自动 stage，剩下的前置文件必须已存在（通常是你成功跑过一次 `build-win.ps1` 之后才满足）：

- `apps\electron\vendor\bun\bun.exe`
- `apps\electron\node_modules\@anthropic-ai\claude-agent-sdk-binary\claude.exe`

若缺 `vendor\bun` 或 SDK binary，electron-builder 要么直接报路径错误，要么打出缺件的包 —— **运行时 Pi agent / Claude 无法启动**（见第 5 节）。

## 4. `electron-builder copy.yml`

- 是 `electron-builder.yml` 的**过期备份**：文件名带空格、无任何脚本引用、electron-builder 不会自动读取。
- win 段用的是旧的本地 SDK alias 布局（`node_modules/@anthropic-ai/claude-agent-sdk-binary`），与当前 `electron-builder.yml`（引用根 `../../node_modules/...`）不一致。
- 建议删除该文件，避免混淆。

## 5. 相关背景：Pi agent 的 bun 运行时

- `pi-agent-server` 的构建产物是 `bun build --target=bun` 生成的（`packages/pi-agent-server/dist/index.js`），**只能用 bun 运行**，Electron 内嵌的 Node 无法执行（会报 `TypeError: __require is not a function`）。
- 运行期由 `packages/shared/src/agent/backend/internal/runtime-resolver.ts` 解析 bun：优先 `CRAFT_BUN` → `resourcesPath`/`CRAFT_RESOURCES_BASE`/`appRootPath` 下的 `vendor/bun` →（非打包模式）按 PATH 解析 `where`/`which bun`。
- 因此打包产物里**必须**带上 `vendor\bun\bun.exe`（这就是方式 A 第 4 步存在的意义）。开发模式下 `bun electron:start` 跑 Pi agent 若失败，多半是 bun 解析不到真实可执行文件（Windows 上 `where bun` 会返回多行 shim，已修复为逐行解析并优先 `.exe` / `.cmd`）。

## 6. 常见问题

- **EBUSY / 文件被锁**：Windows Defender 或残留的 node/electron 进程会锁住 `bun.exe` 等文件。方式 A 已内置杀进程 + 重试；手动用方式 B 失败时，先关闭正在运行的 Electron / 终端里的 vite，再重试。
- **SDK 二进制缺失**：`apps\electron\node_modules\@anthropic-ai\claude-agent-sdk-binary\claude.exe` 不存在时，方式 B 会失败或产物无 Claude 能力 —— 回到方式 A。
