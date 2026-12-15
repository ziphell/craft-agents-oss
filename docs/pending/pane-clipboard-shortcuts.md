# 各面板（桌面 / 远程浏览器 / 安卓）快捷键与剪贴板互通 — 暂不做

**状态：仅记录，未实现。** 2026-12-15 评估桌面画面、远程浏览器画面、安卓画面三条流的现状后记录在此，后续按需实现。

## 现状

| 面板 | 快捷键 | 剪贴板 |
| --- | --- | --- |
| 桌面画面（`DesktopStreamViewer`） | 远程 viewer 支持：可打印字符、常用特殊键（Enter/Esc/Tab/Backspace/Delete/方向键等）、Ctrl/Alt/Win 组合键都通过 `press_key` 转发；本地自看是只读预览，全部输入被吞掉 | 未做跨端同步。`Ctrl+V` 在 `onKeyDown` 里就被当作组合键转发给桌面，走的是**宿主**剪贴板；隐藏 textarea 的 `onPaste` 只有在非 Ctrl+V 触发原生 paste 事件时才会把本地文本用 `type_text` 送过去。宿主 → 本地也没有通道。cua-driver 已有 `clipboard_read` / `clipboard_write`（纯文本、图片路径、文件 URL 路径）可直接用 |
| 远程浏览器画面（`BrowserStreamViewer`） | 除 `Escape`（关闭 pane 用）外，按下/抬起事件带 Ctrl/Cmd/Alt/Shift 修饰位经 CDP `Input.dispatchKeyEvent` 完整转发给页面；属于页面级快捷键，不触发宿主浏览器外壳的快捷键 | 未做跨端同步。`Ctrl+C` / `Ctrl+V` 只是作为按键发给页面，读写的是**宿主 Electron 进程所在的系统剪贴板**。同机（本机 Electron / 本机 WebUI）恰好共享系统剪贴板所以“看起来能用”；跨机（远程 WebUI / 远程窗口）两端剪贴板互相隔离。浏览器窗口右键菜单里的复制/粘贴同样只操作宿主剪贴板（`browser-pane-manager.ts` 的 `runPageContextMenuAction`） |
| 安卓画面（`AndroidStreamViewer`） | 仅基础键：Backspace、Enter、Esc（映射返回键）和可打印字符；带 Ctrl/Cmd/Alt 的组合键在 `onKeyDown` 直接 return，不转发（`Ctrl/Cmd+V` 例外，见右侧）；工具栏有返回/主屏/多任务。经无障碍 helper 降级输入时只有这三个系统键 | 仅“本地 → 手机”的纯文本粘贴：`Ctrl/Cmd+V` 触发隐藏 textarea 的 `onPaste`，读取 `text/plain` 作为 `text` 发给手机。ASCII 走 scrcpy 按键注入，非 ASCII 走 Craft 输入法提交，字段拒绝写入时回退“写手机剪贴板 + Ctrl+V”，并提示已替换手机剪贴板。**手机 → 本地未实现**，本地也拿不到手机剪贴板内容 |

## 缺口

1. **本地 → 远程剪贴板**：桌面 / 浏览器 / 安卓都缺少把 viewer 本地剪贴板（文本，后续可考虑图片/文件）写入宿主剪贴板的通道；目前要么走宿主自己的剪贴板（浏览器、桌面），要么完全没转发（安卓组合键）。
2. **远程 → 本地剪贴板**：三个面板都没有把宿主（桌面 / 页面 / 手机）复制的内容同步回 viewer 本地剪贴板的路径。
3. **快捷键**：安卓缺少组合键转发（Ctrl+A/C/V/X/Z 等），桌面/浏览器对系统级快捷键已有转发但剪贴板语义仍指向宿主。
4. **多端场景**：WebUI 浏览器写本地剪贴板需要用户手势或权限（`navigator.clipboard` 受限）；多个 viewer 同时看时，剪贴板应以哪一端为准也需要规则。

## 实现方向（待拍板）

- **只在按需时机同步，不做持续自动同步**：剪贴板可能包含敏感内容（密码、令牌）。
  - 本地 → 远程：拦截 viewer 的 `Ctrl/Cmd+V` / `onPaste`，把本地剪贴板文本通过协议发给宿主，写入宿主剪贴板（桌面用驱动 `clipboard_write`；浏览器用 Electron clipboard 或 CDP paste；安卓写入手机剪贴板或直接走原有文本注入路径），再发粘贴动作。
  - 远程 → 本地：在 pane 上提供显式“同步剪贴板 / 复制远端内容”按钮，或用一次性权限读取宿主剪贴板（桌面 `clipboard_read`）推给 viewer 写入本地剪贴板；不做后台轮询。
- **协议层**：各 pane 的 stream 协议增加剪贴板事件（或独立的 `clipboard` RPC），复用现有 `clientId` 权限与 owner 校验（只能操作自己的 stream）。
- **安全**：剪贴板内容不落日志；多端 viewer 并存时，写入远端剪贴板需要提示或限定为操作者自己的 stream。
- **待确认问题**：
  - 是否需要图片 / 文件剪贴板（驱动 `clipboard_write` 支持图片和文件 URL，但浏览器 / WebUI 受限较多）
  - 远程 → 本地是自动同步还是显式按钮
  - 多 viewer 同时观看时，剪贴板归属（谁粘贴谁的本地剪贴板）
