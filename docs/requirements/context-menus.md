# 右键菜单与页面源码

> **定位**：本文只写**右键**这一种交互：应用文档里的文件 / URL / 图片链接与可编辑字段，浏览器窗口里的网页内容、地址栏与标签栏，以及 `view-source:` 源码视图。不重复 [浏览器 rail 交互](./browser-rail-interactions.md)（tab 的切换与关闭）或 [浏览器窗口外观](./browser-window-chrome.md)（材质与圆角）。
>
> **一句话**：**左键保留默认行为，右键打开应用自己的菜单**；菜单画在能看见它的那个文档里，动作在主进程执行，页面事实留在主进程。
>
> **状态**：已实现。菜单的像素位置、焦点与滚轮手感、PDF 插件内的行为仍需真实窗口验证。
>
> **读法**：§1 统一原则；§2 应用文档内；§3 浏览器页面、地址栏与标签栏；§4 `view-source:`；§5 PDF 与图片的边界；§6 安全边界；§7 代码位置；§8 验证。

---

## 1. 统一原则

| 原则 | 含义 |
|---|---|
| 左键默认 | 链接、图片、文件的左键仍是原来的行为：预览、打开、导航。菜单不替代它。 |
| 右键自有菜单 | 不用 Electron 原生菜单，统一用应用内的 Radix 菜单（`LinkActionMenu` / chrome 菜单）；地址栏也用同一套 chrome 菜单。 |
| 菜单画在持有者里 | 主窗口的菜单画在 React 文档里；浏览器页面的菜单画在 chrome 文档（`browser-toolbar.tsx`）——页面是原生 `WebContentsView`，主窗口的 portal 盖不住它。 |
| 可编辑字段统一 | 主窗口用 **document 级** `contextmenu` 监听，portal 里的对话框、搜索、重命名输入框也能拿到菜单；chrome 文档的地址栏单独处理。 |
| 事实留在主进程 | 浏览器菜单只回传**动词**，地址、图片、选区保存在主进程的点击快照里；renderer 不能把一行菜单改成“打开另一个地址”。 |
| 边界先确认 | 越界 / 敏感文件先二次确认，确认后放行；每次预览、打开、编辑器读取共享同一份确认集合。 |

---

## 2. 应用文档内

| 入口 | 右键行为 |
|---|---|
| Markdown 链接 / 图片 | 本地路径 → 文件菜单；`http(s)` → URL 菜单；`data:` / `blob:` 图片 → 只给“复制图片”。 |
| Tiptap 阅读态 | 与 Markdown 相同；编辑态不接管右键，保留编辑器自己的行为。 |
| 用户附件、内联徽章、fence 卡片 | 与链接一致。 |
| 右侧文件树、Trace 上下文文件、Bot 工作台 | 与链接一致；目录不显示预览。 |
| 图片预览弹窗 | 右键按 `src` / 文件路径打开同一套菜单。 |
| 可编辑字段（对话富文本、对话框、搜索 / 重命名、普通输入框） | 剪切 / 复制 / 粘贴；有选区才启用剪切、复制，粘贴按光标位置。 |
| 普通选中文本（消息、Markdown、Tiptap 阅读态） | 只有一个“复制”：写 `text/plain`，有 DOM 标记时同时写 `text/html`。 |
| iframe 内选中文本 | 只有“复制”；frame 内的编辑仍归平台，不在主文档里伪造剪切 / 粘贴。 |

可编辑字段的实现要点：右键时保存选区（`input` / `textarea` 取 `selectionStart/End`，`contenteditable` 取 DOM `Range`）；菜单关闭后先把焦点和选区还给字段，再执行 `webContents.cut/copy/paste`。因此富文本复制会带 HTML，粘贴落在右键光标处，普通输入框与系统剪贴板互通。

文件菜单的关键动作：

- **预览**：仅可预览类型、且不是目录。
- **打开**：默认应用 / 应用内浏览器 / 系统浏览器；不存在时置灰。
- **目录**：“打开文件夹”；“在文件管理器中显示”表示打开所在文件夹。
- **复制文件 / 复制图片**：写系统剪贴板；在线图片走 `net.fetch`，内联图片走 canvas → PNG。
- **复制路径**：不存在时仍可点。

点击前做一次 `stat`：不存在 → 打开类动作置灰、左键提示“文件不存在”；目录 → 只给目录动作。

---

## 3. 浏览器窗口右键（页面 / 地址栏 / 标签栏）

### 3.1 三层视图与提层

浏览器窗口有三个原生视图（`restackViews`，`apps/electron/src/main/browser-pane-manager.ts`）：

| 层 | 是什么 |
|---|---|
| `chromeView` | 全窗口的 BrowserView：rail + 顶栏 + 菜单。 |
| `tabView` | 页面本身，`WebContentsView`。 |
| `nativeOverlayView` | 页面外圈的表面、面板线、agent 的框与遮罩。 |

平时顺序是 `chrome < page`，页面能收到点击；**菜单打开时** chrome 被提到页面之上：`overlay < page < chrome`。提层不是浏览器菜单独有的，而是复用关闭按钮菜单的握手：

1. chrome 文档调用 `setMenuGeometry(true, height)`；
2. 主进程设置 `toolbarMenuOpen / toolbarMenuOverlayActive`，`layoutAllViews` → `restackViews`；
3. 关闭时反向走 `forceCloseToolbarMenu`，并通知 chrome（`FORCE_CLOSE_MENU`）。

### 3.2 捕获与坐标

页面没有我们的文档，右键由主进程在 tab 的 `context-menu` 事件里接住：

- 只处理当前激活的 tab；内置新标签页 / 错误页跳过（它们是 chrome 自己的表面）。
- `params` 的 `x/y` 是页面 viewport 坐标，菜单坐标加上 `pageAreaBounds` 的偏移，换算成 chrome 文档坐标。
- 点击快照存进 `instance.contextMenu`：页面地址、链接、图片、选区、编辑能力、后退/前进、能否查看源码、原始坐标。
- 通过 `browser-toolbar:context-menu` 发给 chrome；chrome 渲染菜单并触发提层。

### 3.3 鼠标与焦点

chrome 被提到最上层时，页面收不到 hover / wheel / click，这是“菜单能横跨页面”的代价，也是必须处理的部分：

- 一个全窗口 tap catcher 接住所有不落在菜单行上的点击，关掉菜单。
- 滚轮也关闭菜单，避免 chrome 吞掉页面滚动。
- 打开时把键盘焦点交给 chrome（Escape、方向键可用）；关闭时把焦点还给页面。
- 切 tab、关 tab、隐藏窗口、页面导航提交都会强制关闭菜单并降层。

### 3.4 菜单内容

| 点击目标 | 行 |
|---|---|
| 选中文本 / 可编辑 | 剪切、复制、粘贴（按 `editFlags` 置灰）。复制走 `webContents.copy()`，即浏览器原生复制。 |
| 链接 | 在应用内打开、在系统浏览器打开（仅 `http(s)`）、复制链接地址。 |
| 图片 | 在应用内打开（`http(s)` / `file:`，且不是当前页本身）、复制图片、复制图片地址。 |
| 空白处 | 后退、前进、重新加载、在系统浏览器中打开、复制页面地址、检查元素（仅未打包构建）。 |
| 所有页面 | 查看网页源代码；源码视图本身禁用该行。 |

本地文件页（`file://`）的特殊处理：

- 图片的 `srcURL` 允许 `http(s)` / `file:` / `data:`；`file:` 用 `nativeImage.createFromPath` 从磁盘读取。
- 链接的“在应用内打开”允许 `file:`，但仍经过 workspace 文件门禁。
- “在应用内打开链接 / 图片”在点击所在 tab 右侧新建 tab 并立即切换；`file:` 目录仍补尾斜杠。
- 空白处的“在系统浏览器中打开”使用当前页地址；源码视图会去掉 `view-source:` 前缀，打开真实页面。

### 3.5 动作的执行

全部在主进程执行，菜单只发动词（`BrowserPageContextMenuAction`）：

- 文本：`webContents.copy() / cut() / paste()`。
- 地址：`clipboard.writeText`；链接打开走导航（`file:` 过门禁）或 `classifyExternalUrl` 后的 `shell.openExternal`。
- 图片：`session.fetch`（带页面 cookie）或磁盘读取 → `nativeImage` → `clipboard.writeImage`。
- 页面：现有的 `goBack / goForward / reload`；`inspectElement` 用原始页面坐标；“在系统浏览器中打开”走 `classifyExternalUrl` 后交给 `shell.openExternal`。
- 每个动作结束后关闭菜单；源码动作在新 tab 里打开。

### 3.6 地址栏

地址栏在 chrome 文档里，右键菜单由 chrome 自绘（与页面菜单、关闭按钮菜单同一套）：

- 输入框把 `contextmenu` 交给 `browser-toolbar.tsx`，在指针处弹「剪切 / 复制 / 粘贴」，与主窗口的可编辑字段一致。
- 打开前保存输入框选区；执行前先把焦点和选区还给输入框，再经 `browser-toolbar:edit-action` 让主进程对 chrome 的 `webContents` 执行原生编辑命令。
- 菜单打开时同样调用 `setMenuGeometry` 提层，避免向下展开时被页面视图盖住。

### 3.7 标签栏右键

rail 的标签行右键打开自绘菜单：新增标签页（在该行后面新建并切换）、复制标签页（同一地址新开并切换）、关闭标签页。新标签继承原标签的分组，所以仍落在原区块。详见 [rail 交互](./browser-rail-interactions.md)。

---

## 4. `view-source:`

### 4.1 为什么要自建

Chromium 的 `view-source:` 是浏览器层特性，Electron 的 `webContents` 不能直接导航到它。因此源码由主进程取回，包装成一个惰性文档，通过我们自己的 origin 提供；tab 对外仍说自己打开了 `view-source:`。

### 4.2 入口

| 入口 | 行为 |
|---|---|
| 地址栏 | `view-source:https://…`、`view-source:file://…` 在当前 tab 打开；地址保持 `view-source:`。 |
| 右键“查看网页源代码” | 读取完成后，在页面旁边新开一个 tab，并显示源码。 |
| 源码视图自身 | 菜单行存在但 **disabled**；主进程也会拒绝该动作。 |

### 4.3 取源与地址

- `http(s)` / `craft-local`：通过该 tab 的 `session.fetch` 读取，带页面登录态；非文本（如 `image/png`）不展示正文，只给一条说明。
- `file:`：从磁盘读取；含 NUL 视为二进制；地址栏输入仍经过文件门禁。
- 源码文档存在 `craft-local://source-<token>` 的映射里（`apps/electron/src/main/source-origin.ts`），最多保留 256 份。
- `internalPage: 'source'` 让 `did-start-navigation` / `did-navigate` / `did-stop-loading` 都不把 `view-source:` 覆盖成内部地址；后退/前进回到源码时也能恢复。
- 重新加载：用同一个 token 重新取源再 `reload()`，不新增历史记录。
- 源码页带 CSP：无脚本、无网络请求；正文是转义后的 `<pre>`，可选中、可复制。

源码视图不进入“恢复标签页”：内存里的文档在重启后不存在，`view-source:` 也不是 `isBrowserUrl` 认可的页面地址。

---

## 5. PDF 与图片的边界

| 场景 | 能力 |
|---|---|
| PDF 预览弹窗（pdf.js / react-pdf） | 文字层是 DOM，选中文本右键可复制；注释层的链接是真实 `<a>`，右键交给应用的 URL 菜单；页面是 canvas，图片不能单独右键复制。 |
| 应用内浏览器打开 PDF | 内容在 Chromium 自带 PDF 查看器里，不是我们的 DOM：链接注释与图片不会作为 `linkURL` / `srcURL` 上报，只有页面级信息或选区文本可用。要一致只能替换成自己的 PDF 查看器。 |
| PDF 内的图片 | 已是页面像素，没有独立地址；不伪造“复制图片”。 |

---

## 6. 安全边界

- 文件：`validateFilePath` + `realpath`；越界 / 敏感先确认；确认集合在预览、打开、编辑器之间共享。
- URL：系统浏览器打开前走 `classifyExternalUrl`；`file:` 导航走 workspace 文件门禁。
- 浏览器菜单：地址、图片、选区保存在主进程，renderer 只回传动词，不能扩大目标。
- 源码视图：网页源码通过页面自己的 session 取回；文件源码走同一套文件门禁；源码文档 CSP 禁止脚本与网络。

---

## 7. 代码位置

| 位置 | 职责 |
|---|---|
| `apps/electron/src/renderer/components/app-shell/LinkActionMenu.tsx` | 主窗口的文件 / URL / 文本菜单（可编辑字段的剪切 / 复制 / 粘贴也在其中）。 |
| `apps/electron/src/renderer/components/app-shell/link-menu.ts` | 菜单状态。 |
| `apps/electron/src/renderer/hooks/useLinkInterceptor.ts` | 左键分类、右键探测、菜单打开。 |
| `apps/electron/src/renderer/App.tsx` | document 级右键监听；可编辑字段的选区保存与恢复。 |
| `packages/ui/src/components/ui/BrowserControls.tsx` | 地址栏把 `contextmenu` 交给宿主。 |
| `packages/ui/src/components/markdown/link-target.ts` | 链接 / 图片右键的点击事实。 |
| `packages/ui/src/components/markdown/document-path.ts` | 相对路径与图片路径解析。 |
| `packages/ui/src/components/markdown/TiptapMarkdownEditor.tsx` | 阅读态链接 / 图片右键；编辑态不接管。 |
| `apps/electron/src/main/browser-pane-manager.ts` | 页面右键捕获、菜单提层、动作执行、地址栏编辑命令、`view-source:` 导航与生命周期。 |
| `apps/electron/src/renderer/browser-toolbar.tsx` | chrome 里的页面菜单、地址栏菜单、标签栏菜单、tap catcher、菜单几何上报。 |
| `apps/electron/src/preload/browser-toolbar.ts` | chrome 的 `editAction`（剪切 / 复制 / 粘贴）转 IPC。 |
| `apps/electron/src/main/source-origin.ts` | 源码文档的注册、解析与响应。 |
| `apps/electron/src/main/local-origin-router.ts` | `craft-local` 分发链。 |
| `packages/ui/src/components/overlay/PDFPreviewOverlay.tsx` | PDF 注释链接的右键。 |

---

## 8. 验证

已通过：

- `browser-pane-manager` 220 项测试（含页面右键快照、坐标换算、动作、`view-source:` 导航、源码页禁用）。
- `packages/shared` routing / channel parity 测试。
- `packages/ui` tiptap roundtrip、markdown link routing、document-path 测试。
- `apps/electron` / `packages/ui` / `packages/shared` typecheck；改动文件 eslint。

需要真实窗口确认：

- 页面右键坐标在页面缩放、不同 DPI 下的位置。
- 菜单打开期间的焦点、滚轮、外部点击手感。
- 地址栏、对话富文本、对话框 / 搜索 / 重命名输入框的剪切、复制、粘贴，以及它们之间的剪贴板互通。
- 标签栏右键：新增标签页的插入位置、复制标签页的地址与切换。
- Chromium PDF 查看器是否上报 `context-menu`，以及其中的选区文本。
- `view-source:` 对需要登录、重定向、非 HTML 地址的实际展示。
