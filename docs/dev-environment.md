# 开发环境运行指南（Craft Agents）

> 覆盖：monorepo 结构、各子组件如何消费依赖、开发命令与执行目录、常见坑。
> 配套文档：[macOS 安装包构建指南](build-macos.md)、[Windows 安装包构建指南](build-windows.md)、[渲染层的导入边界](./renderer-imports.md)

## 1. 仓库结构（bun workspaces monorepo）

根 `package.json` 声明 `workspaces: ["packages/*", "apps/*"]`，**依赖全部提升到根 `node_modules`（单副本 hoisting）**。

```
apps/
  electron/   桌面应用（main + preload + renderer），另有独立打包脚本
  webui/      浏览器版 Web UI（vite，dev 端口 5175）
  viewer/     会话分享查看器（vite，dev 端口 5174）
  cli/        命令行客户端（bun 直跑 TS）
  android/    安卓 WebView 壳（Gradle 工程，不是 bun 包；见 apps/android/README.md）
packages/
  core/                 基础类型/存储/agent 逻辑（TS 源包）
  shared/               共享业务逻辑：agent/auth/config/credentials（TS 源包，被依赖最多）
  server-core/          headless server 基础设施（TS 源包）
  server/               headless Bun 服务入口（bun 直跑 TS）
  session-tools-core/   会话工具共享库（TS 源包）
  pi-agent-server/      Pi agent 子进程服务（独立构建 dist：桌面 node target / server bun target）
  messaging-gateway/    Telegram/WhatsApp 网关（TS 源包）
  messaging-whatsapp-worker/ WhatsApp worker（独立构建 dist/worker.cjs）
  office-host/          Office 文档宿主（TS 源包）
  render-host/          打印/导出宿主（TS 源包；另有 dist/cli.mjs 预构建）
  ui/                   共享 React UI 组件（TS 源包）
```

## 2. 依赖处理的整体模型（关键）

**内部包 = 纯 TS 源码包，无 dist**。`@craft-agent/*` 的 `package.json` 里 `main`/`exports` 都直接指向 `src/index.ts`（如 [shared/package.json](file:///c:/Users/Ryan/code/craft-agents-oss/packages/shared/package.json#L6-L8)、[core/package.json](file:///c:/Users/Ryan/code/craft-agents-oss/packages/core/package.json#L6-L8)）。消费方在**构建/运行时由 bun / esbuild / vite 直接打包 TS 源码**，改源码无需 rebuild 依赖包。

- `bun install` **必须在仓库根执行**（hoisting 到根 node_modules）。
- TS 类型检查靠各 tsconfig 的 `paths` 映射到源码（如 [apps/electron/tsconfig.json](file:///c:/Users/Ryan/code/craft-agents-oss/apps/electron/tsconfig.json#L23-L28)、[packages/shared/tsconfig.json](file:///c:/Users/Ryan/code/craft-agents-oss/packages/shared/tsconfig.json#L25-L30)）。
- **例外：需要预构建成 dist 的独立进程**（见第 3 节）：`pi-agent-server`、`messaging-whatsapp-worker`、`render-host` 的 `dist/cli.mjs`，以及 electron 的 `main.cjs` / `interceptor.cjs`。这些在启动前必须构建。
- 第三方依赖：ESM-only 或原生模块按需 external（见各子组件说明）。

## 3. 各子组件依赖处理明细

### 3.1 apps/electron（main / preload / renderer）

| 部分 | 构建方式 | 依赖处理 |
| --- | --- | --- |
| main | esbuild → `dist/main.cjs` | external：`electron`、`@anthropic-ai/claude-agent-sdk`（纯 ESM，运行期从根 node_modules 原生加载）；内部 `@craft-agent/*` 从源码打进 bundle；`node-fetch`/`abort-controller` 用 [shims](file:///c:/Users/Ryan/code/craft-agents-oss/apps/electron/src/main/shims/node-fetch.cjs) alias |
| preload | esbuild → `dist/bootstrap-preload.cjs` | external：`electron` |
| renderer | vite → `dist/renderer/` | [vite.config.ts](file:///c:/Users/Ryan/code/craft-agents-oss/apps/electron/vite.config.ts#L51-L61)：`@`→renderer、`@config`→`shared/src/config`；**react/react-dom 强制指向根 node_modules 并 dedupe**（避免 @craft-agent/ui 造成多份 React） |
| interceptor | esbuild → `dist/interceptor.cjs` | 打包 `shared/src/unified-network-interceptor.ts`；dev 下 Pi 子进程优先用 `.ts` 源码 |

### 3.2 packages/shared（核心依赖源）

- 被 electron main、server、**pi-agent-server** 引用。
- **pi-agent-server 用相对路径直接 import**（`../../shared/src/...`，见 [pi-agent-server/src/index.ts](file:///c:/Users/Ryan/code/craft-agents-oss/packages/pi-agent-server/src/index.ts#L69-L80)），bun build 时打进它的 bundle —— 所以改 shared 后**必须重新构建 pi-agent-server** 才生效。

### 3.3 packages/pi-agent-server（特殊：两套运行时产物）

- 构建：桌面端用 `bun build src/index.ts --outfile=dist/index.electron.js --target=node --format=esm --external koffi --external electron --external electron-log`，由 App 自己的 Electron 二进制以 `ELECTRON_RUN_AS_NODE=1` 执行；headless server 仍按 `--target=bun` 单独构建 `dist/index.js`。随后由 `scripts/build/photon-wasm.ts` 把 Photon wasm 注入对应的 bundle（[package.json](file:///c:/Users/Ryan/code/craft-agents-oss/packages/pi-agent-server/package.json#L12)）。
- **图片处理走 Photon（WASM），不是 sharp**：Pi SDK 用 `@silvia-odwyer/photon-node` 把附件缩到 2000×2000 / 4.5MB 以内。选 wasm 是为了随 bundle / 单文件二进制分发，一份产物覆盖 win/mac/linux 与 x64/arm64；sharp 是 libvips 原生模块，要按平台/架构预编译并额外处理 Electron 打包。代价是 `bun build` 会把 photon 的 `__dirname` 内联成构建机路径，所以 `photon-wasm.ts` 必须把字面量改成运行时目录，并把 `photon_rs_bg.wasm` 放在 `index.js` 旁边——少了这步，任何非构建机上 `loadPhoton()` 都返回 null，附件会被替换成 `[Image omitted...]`。
- **worker 当前是关闭的（resize 走 in-process）**：SDK 原本用 Worker 跑 resize 以免阻塞事件循环，`photon-wasm.ts` 的 `inlineResizeImage` 把 `resizeImage` 直接指向 `resizeImageInProcess`。原因是 Windows Bun 1.3.9 在 Worker 加载失败后的 teardown 会泄漏线程并 segfault（应用侧表现为 `Pi subprocess exited unexpectedly (code 3)`）；该问题在 Bun 1.3.13 修复，vendor 固定 1.3.14。代价是大图会阻塞主线程（本机实测：12MP ~2.3s、6MP ~1.6s、1080p ~85ms、小图 ~40ms）。1.3.14 上的 worker 原型可把阻塞降到 ~20ms 且 20 轮无崩溃，但需要额外产出并分发 `image-resize-worker.js`，**暂不做**；上游 main 也没有 worker 实现，且未处理 photon wasm（仍是 Bun 1.3.9）。
- 桌面产物是 **node target**，跑在 Electron 内嵌 Node 上；bun target 的产物只给 headless server，二者不能混用（bun target 在 Node 下会报 `__require is not a function`，node target 在 Bun 下会撞 undici）。
- `koffi` 外置：打包时拷到 `resources/pi-agent-server/node_modules/koffi`（`scripts/build/common.ts` 的 `copyPiAgentServer`）；dev 下靠根 node_modules 解析。
- 启动运行时由 [runtime-resolver.ts](file:///c:/Users/Ryan/code/craft-agents-oss/packages/shared/src/agent/backend/internal/runtime-resolver.ts) 解析：Electron 直接用自己的 `process.execPath`（Node 模式）；只有非 Electron 的 headless server 才走 `CRAFT_BUN` → `vendor/bun` → PATH 上的 `bun`。
- 改它的源码后，重启 dev 前会重新构建（见第 4 节）。

### 3.5 packages/messaging-whatsapp-worker

- 构建：esbuild → `dist/worker.cjs`，Baileys **打进 bundle**（`scripts/build-wa-worker.ts`）；由 WhatsAppAdapter 按需 spawn。

### 3.6 packages/server / server-core（headless Bun 服务）

- `server` 入口直接 `bun run src/index.ts`；`server-core` 是纯 TS 源包被 bundle。
- 产物形态：`server:build` 用 `scripts/build-server.ts` 产出自带 `vendor/bun` + `resources/bin` 的独立目录（服务器侧无 node）。

### 3.7 其余（apps/webui、viewer、cli、packages/ui、core、session-tools-core、messaging-gateway、office-host）

- `office-host` 与其余包一样是纯 TS 源包，无预构建；按正常 vite/bun 方式消费。
- 例外是 `render-host`：包的入口仍是 `src/index.ts`，但服务端打印/导出用的是 `bun run --cwd packages/render-host build:cli` 产出的 `dist/cli.mjs`，改它之后需要重新构建。

## 4. 开发命令与执行目录

**所有命令默认在【仓库根】** `c:\Users\Ryan\code\craft-agents-oss` 执行（package.json 脚本内部用根相对路径）。

### 4.1 前置

```powershell
cd <repo-root>
bun install          # 必须，hoisting 到根 node_modules
bun run sync-secrets # 可选：从 1Password 同步 OAuth 密钥到 .env
```

### 4.2 桌面应用

```powershell
bun run electron:dev      # 推荐：热更新 dev。构建子进程 servers + main/preload + vite(5173)，自动拉起 electron
bun run electron:start    # 一次构建（electron:build）后启动
bun run electron:dev:terminal # dev + 终端内查看日志
```

`electron:dev` 每次启动都会自动构建 `pi-agent-server`、`wa-worker`（见 [electron-dev.ts](file:///c:/Users/Ryan/code/craft-agents-oss/scripts/electron-dev.ts#L215-L255)），还会在缺 Python 时自动下载并 stage，所以改这几个子组件源码后直接重启即可。

### 4.3 headless server（不依赖 Electron）

```powershell
bun run server:dev     # 构建子进程 servers 后，以 bun 跑 packages/server/src/index.ts
bun run server:start   # 不预构建，直接跑
bun run server:prod    # 构建 servers + webui，模拟生产（CRAFT_WEBUI_DIR / CRAFT_BUNDLED_ASSETS_ROOT）
```

跑 Web UI（浏览器客户端）、以及实例隔离与踩过的坑，见[第 6 节](#6-远程模式headless-server--web-ui)。

### 4.4 独立前端

```powershell
bun run webui:dev      # 端口 5175
bun run viewer:dev     # 端口 5174
bun run playground:dev # 端口 5173，electron renderer 的组件 playground
```

### 4.5 单包内命令

```powershell
cd packages/shared && bun test          # 共享逻辑单测
cd apps/electron && bun run typecheck   # electron 类型检查
bun run typecheck:all                    # 全仓类型检查（根执行）
bun run validate:dev                     # 全量校验：typecheck + shared 测试 + doc-tools 测试
```

### 4.6 服务端静态资源（drawio / office / render-host / WA worker）

headless server 在运行期从 `CRAFT_RESOURCES_PATH`（默认 `CRAFT_BUNDLED_ASSETS_ROOT/resources`，本仓库即 `apps/electron/resources`）读取这几个目录。`Dockerfile.server` 只负责把已有产物拷进镜像，**产物本身要在本机/CI 构建**；缺哪个，对应功能会以"未安装"降级而不是构建失败。

```bash
# 1) drawio 编辑器（约 74 MB）。列目录走 GitHub API，匿名配额 60 次/小时，超了要 GITHUB_TOKEN
GITHUB_TOKEN=... bun run electron:fetch:drawio

# 2) GenOffice 源码 + 依赖（一次性；patches 由脚本自动应用）
bun run scripts/fetch-genoffice-source.ts
(cd vendor/genoffice && npm install)

# 3) 编辑器 renderer。docs/pdf/slides 可一次构建；sheets 要进子目录（electron-vite 5 去掉了 -w）
(cd vendor/genoffice && npm run build -w @genoffice/docs -w @genoffice/pdf -w @genoffice/slides)
(cd vendor/genoffice/apps/sheets && npx electron-vite build)
(cd vendor/genoffice && npm run build -w @genoffice/cli)

# 4) 引擎 bundle → resources/office-engine（pptx/xlsx/pdf/html2docx + pdfium/jszip）
bun run scripts/build-office-engine.ts

# 5) 拷贝编辑器与 CLI → resources/office、resources/cli；--check 用于验收
bun run scripts/build-office-assets.ts
bun run scripts/build-office-assets.ts --check

# 6) xlsx sidecar。没有 Rust 时用 GenOffice 发行包里的预编译产物
curl -LO https://github.com/genspark-ai/genoffice/releases/download/v0.13.18/genoffice_0.13.18_amd64.deb
ar x genoffice_0.13.18_amd64.deb && tar xf data.tar.xz
bun run scripts/build-office-native.ts --from opt/GenOffice

# 7) 打印宿主：render-host bundle + Playwright Chromium（PDF 导出 / 画图渲染）
bun run --cwd packages/render-host build:cli
node node_modules/playwright-core/cli.js install chromium-headless-shell
mkdir -p apps/electron/resources/render-host
cp packages/render-host/dist/cli.mjs packages/render-host/dist/craft-headless-export apps/electron/resources/render-host/
chmod +x apps/electron/resources/render-host/craft-headless-export
apps/electron/resources/render-host/craft-headless-export --probe --json   # 期望 {"status":"ok"}

# 8) WhatsApp worker（CJS，必须用 node 校验产物）
bun run build:wa-worker
```

启动日志应出现四行，缺哪行就是对应产物没就位：

```
[webui] drawio editor: <repo>/apps/electron/resources/drawio
[webui] office editors: <repo>/apps/electron/resources/office
  Printing host: <repo>/apps/electron/resources/render-host/craft-headless-export
  Cut host: <repo>/apps/electron/resources/render-host/craft-headless-export
```

Chromium 的运行时库（libnss3/libgbm/libasound/libatspi 等）Ubuntu 24.04 已自带，不需要再 apt 安装；真正会挡住它的是第 5 节的 `LD_LIBRARY_PATH` 问题。

运行期分工：主服务由 Bun 执行；打印宿主（launcher 是 `exec node`）、WhatsApp worker、文档转换（`resources/cli/genoffice.cjs`，`hostRuntime()` 默认返回 `node`，可用 `CRAFT_OFFICE_RUNTIME` 覆盖）都跑在 Node 上——standalone 包里是 `vendor/node`，Docker 里是系统 Node。drawio 渲染和 PDF 打印共用同一个打印宿主。

## 5. 常见坑（依赖相关）

1. **改了 shared / core 等 TS 源包**：普通 bundle 方（electron main、server）重启即生效；但 **pi-agent-server** 有独立 dist，必须重新构建（`electron:dev` 会自动做；手动：`bun run server:build:subprocess`）。
2. **pi-agent-server 跑不起来**（`__require is not a function`）：桌面端的 Pi 产物必须是 `--target=node`（`electron:build:main` / `electron-dev` 已按此构建）。bun target 只给 headless server；两者不要混用。
3. **多份 React**：必须保留 vite 里 react/react-dom 指向根 node_modules 的 alias + dedupe。
4. **`.env`**：electron-dev / electron-build-main 会自动读取根 `.env`（不存在则跳过）；OAuth ID/Secret 通过 esbuild `--define` 注入构建。
5. **端口冲突**：5173/5174/5175 被占用时 dev 会失败，先停掉旧进程。
6. **渲染层从共享包 barrel 取「值」**：会把 node-only 依赖（Claude Agent SDK 等）顺链条拖进浏览器包——`electron:dev` 照跑不误，`electron:build` 才炸在 `sdk.mjs` 上。规矩、链路与自查命令见[渲染层的导入边界](./renderer-imports.md)。
7. **WSL/Linux 下 `bun` 指向 Windows 版**：PATH 里 `/mnt/c/.../nvm4w/nodejs/bun` 是给 Windows 用的 shell shim，WSL 里跑它会读错路径、拉不起子进程（`build:wa-worker` 里 spawn 的是裸 `bun`）。装 Linux 版并放到 PATH 前部：

   ```bash
   # 有 unzip 时；没有就用 bun-linux-x64.zip 直接解压到 ~/.bun/bin
   curl -fsSL https://bun.sh/install | bash
   ln -sf ~/.bun/bin/bun ~/.local/bin/bun    # ~/.local/bin 在 PATH 中先于 /mnt/c/...
   file "$(which bun)"                       # 必须是 ELF，而不是 shell script
   ```

   否则症状是 `bun install` 能跑但 `bun run <script>` 里的子进程/路径全错，或者干脆报 "Exec format error"。

8. **`LD_LIBRARY_PATH` 被 IDE/Agent 注入**：有的开发环境会把自带的 `lib/nss`、`libglib-2.0.so.0`、`liblzma.so.5` 塞进 `LD_LIBRARY_PATH`。症状是**每条命令**都打印 `libselinux.so.1: no version information available`，并且：
   - Playwright Chromium 起不来：`libatspi.so.0: undefined symbol: g_once_init_leave_pointer`（旧 glib 盖住系统 2.80），`--probe` 回 `renderer_unavailable`；
   - 解压 `.tar.xz` 时报 `version 'XZ_5.4' not found`；TLS 相关偶发 `no version information` 也来自这里。

   系统库本身是齐的，**不要**去 apt 装/降级。构建和服务启动前清掉即可：`unset LD_LIBRARY_PATH` 或 `env -u LD_LIBRARY_PATH <cmd>`。

9. **不要把 Pi 子进程的 bun 降到 1.3.13 以下**：Windows Bun 1.3.9 的 Worker teardown 会 segfault（1.3.13 修复），打包固定 1.3.14。CI 的 1.3.10 只用于单测/类型检查；当前 worker 已关闭（resize 走 in-process），若恢复 worker，CI 必须同步升到 ≥1.3.13。

## 6. 远程模式（headless server + Web UI）

**一个进程两个面**：`ws://<host>:<端口>` 上的 RPC（`CRAFT_RPC_PORT`，默认 9100），与**同一个端口**上的 Web UI（`/` 是应用、`/login` 是登录页、`/api/*` 是 HTTP 面；入口只读 `CRAFT_RPC_PORT`）。客户端（桌面端 / webui / CLI）共用同一份 `WsRpcClient` + `CHANNEL_MAP`：webui 的 `window.electronAPI.*` **全部走 WebSocket**，认证靠 `/api/auth` 下的会话 cookie 在 WS upgrade 时带上（不带 bearer token）。

### 6.1 起一个可验证的实例

```powershell
bun run webui:build                                   # 改过 renderer 必须重建：server 直接发 dist
$env:CRAFT_CONFIG_DIR   = "$env:TEMP\craft-remote-cfg"  # 隔离/并行实例，见 6.3
$env:CRAFT_SERVER_TOKEN = 'e2e-remote-token'            # 必填
$env:CRAFT_WEBUI_PASSWORD = 'craft-demo'                # 可选：Web UI 登录口令（与 token 一起派生会话签名 key）
$env:CRAFT_WEBUI_DIR    = "$PWD\apps\webui\dist"        # Web UI 的页面资源；不给则只有协议路由
$env:CRAFT_BUNDLED_ASSETS_ROOT = "$PWD\apps\electron"
$env:CRAFT_DISABLE_MESSAGING = 'true'                   # 与正在跑的桌面端共用配置目录时必加，否则两边抢 Telegram/WhatsApp
bun run packages/server/src/index.ts
```

- 现成脚本 `server:dev:webui` 会构建子进程 + webui 并设好 env；上面是手工等价路线（Windows/PowerShell 下我用的就是它）。注意那个脚本设的 `CRAFT_WEBUI_PORT=3100` **没人读**——Web UI 实际服务在 `CRAFT_RPC_PORT` 上（入口只认后者）。
- **Linux/WSL** 等价：`export CRAFT_WEBUI_DIR=$PWD/apps/webui/dist`、`export CRAFT_BUNDLED_ASSETS_ROOT=$PWD/apps/electron`，然后 `env -u LD_LIBRARY_PATH bun run packages/server/src/index.ts`（去掉 IDE 注入的库路径，见第 5 节第 8 条）。drawio / office / PDF 导出这些资源按 4.6 节准备。
- **锁**：第二个实例会撞 `CONFIG_DIR/.server.lock`（`headless-start.ts`）并报出占用者 PID。不要删那个锁，改用 `CRAFT_CONFIG_DIR` 起并行实例（提示里也是这么写的）。
- 启动横幅给出 `CRAFT_SERVER_URL` / `CRAFT_SERVER_TOKEN` / `CRAFT_WEBUI_URL`；Web UI 可以直接用 `CRAFT_SERVER_TOKEN` 登录。若另外设置了 `CRAFT_WEBUI_PASSWORD`，它也是一个独立登录口令（同一段输出里会打印）。

### 6.2 验什么（不依赖 Electron）

| 面 | 怎么验 | 期望 |
| --- | --- | --- |
| 未认证门禁 | `curl -i http://127.0.0.1:9100/`、`/api/config` | `/` → `302 /login`；无 cookie 的 `/api/*` → `{"error":"Unauthorized"}` |
| 登录 | 浏览器开 `/`，先错口令再对口令 | 错：页面 `Invalid credentials`、日志 `[webui] Failed auth attempt`；对：跳 `/`、`[webui] Successful auth` |
| 会话保持 | 重访 `/` | 不回登录页；`/api/config` → `{"wsUrl":"ws://…"}` |
| WS RPC | `bun run apps/cli/src/index.ts --url ws://127.0.0.1:9100 --token <t> ping` | `Connected: clientId=… latency=…` |
| 通道分类 | `cd packages/shared && bun test src/protocol` | 每个通道**恰好**被分类一次 |
| **写路径** | 浏览器里建 workspace / 建会话，然后刷新 | 数据落在**服务端**（刷新后还在）、控制台无错 |

### 6.3 踩过的坑（前两条已修，附机制与测试）

1. **「稍后设置」在远程模式下不生效**：`onboarding:getAuthState` 由 **server-core** 的 handler 作答，而它调 `getSetupNeeds(authState)` **没带** `isSetupDeferred()`；桌面端的同名 handler（`apps/electron/src/main/onboarding.ts`）带了这个参数。标记被写进 `config.json` 却没有读者 → **没有配 provider 的服务器每次加载页面都回引导页**（cookie 与数据都在，只是门禁状态不生效）。测试：`packages/server-core/src/handlers/__tests__/onboarding-setup-deferred.test.ts`。
   - 同一个坑的第二副面孔：这两个 handler 是**逐字重复的两份**（只差 import 路径与这个参数），改一处必须改两处。是否合并成一份是独立决定，目前没做。
2. **「默认位置」建 workspace 绕过 `CRAFT_CONFIG_DIR`**：三处各算各的——`workspaces/storage.ts` 有自己的 `CONFIG_DIR = join(homedir(), '.craft-agent')`（无视 env）、server-core 的 `CHECK_SLUG` 手搓同一路径、**渲染层用 `getHomeDir()` 自己拼 `${homeDir}/.craft-agent/workspaces` 当创建参数**。于是设了 `CRAFT_CONFIG_DIR` 的实例仍把 workspace 数据写进真实 home——而 `checkSlug` 的返回值里本来就有服务端算好的路径（隔壁"连接远程服务器"那条流程一直在用它）。现在 CONFIG_DIR 统一取 `config/paths.ts` 那一份、`CHECK_SLUG` 用 `getDefaultWorkspacesDir()`（校验路径 = 创建路径）、UI 采用服务端返回的路径。测试：`packages/server-core/src/handlers/__tests__/workspace-default-location.test.ts`。
3. **`CRAFT_CONFIG_DIR` 目前只是"部分隔离"**：以下位置仍硬编码 `homedir()/.craft-agent`，设了 env 也不会跟着走——日志（`apps/electron/src/main/logger.ts`）、窗口状态（`main/window-state.ts`）、文档与更新日志目录（`shared/src/docs`、`shared/src/release-notes`）、凭据目录（`shared/src/credentials/backends/secure-storage.ts`）、`shared/src/interceptor-common.ts` 的 config/log 路径、`shared/src/agent/core/prerequisite-manager.ts` 的 browser-tools 文档路径、两个入口里按 workspace 拼的 messaging 目录、`session-tools-core` 的 config 校验、`shared/src/utils/logo.ts`。**workspace 数据这一条已经归位**；"换个 config dir 就彻底干净"还差这些。

### 6.4 打成不依赖 Docker 的发行包（Linux x64）

`bun run server:dist:linux` 一条命令产出可移植的 tar 包：自带 Bun / Node / Chromium / Office / drawio，去掉开发依赖与非本平台制品，目标机解压即用。

完整的构建机要求、脚本步骤、手工等价命令与裁剪见 **[Linux 服务端构建与打包指南](build-server-linux.md)**；目标机安装与运维（systemd、TLS、反代、升级）见 **[Linux 服务端部署指南](deployment.md)**。

单项资源（drawio / office / 打印宿主）的构建命令见 [§4.6](#46-服务端静态资源drawio--office--render-host--wa-worker)。

