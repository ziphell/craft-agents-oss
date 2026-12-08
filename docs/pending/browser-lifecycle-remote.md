# 浏览器标签生命周期：远程场景的已知边界 — 待确认

**状态：仅记录，未处理。** 现有策略是“动态节流 + parking cover + 只让正在工作的标签 visible”，本地与远程驱动共用同一套判定。

## 核对结论：远程场景没有系统性回归

远程（webui / 远程窗口 / 远端 agent 通过 capability 驱动本机浏览器）与本地走同一批入口，命令体执行前目标标签都会先被唤醒：

- **命令前唤醒**：craft 的 `tabOf()` 是所有按标签执行的方法的唯一解析入口，写 `lastCommandAt` 并 `keepTabLive()`；远端 dispatcher（`client:browser:invoke`）最终调用的是同一批方法。open-webui 对应 `resolveTab()` → `markDriven()`。
- **turn 事件 key 对齐**：open-webui 的 `device-connection.ts` 把 `ctx.scope` 拼成 `connectionId:scope`，`index.ts` 的 turn 事件用同一前缀写 `activeTurns`，因此 `tabIsAgentActive()` 的 turn-aware 路径在远端同样成立：整轮保持唤醒，turn 结束立即回到 cover 之下。
- **远端观看**：craft 的 `tabIsBeingWorkedOn()` 认 `cdp.isScreencasting()` / `viewCaptures`，开流时还会 `raiseParkedView()`，被观看的标签始终在 cover 之上出帧。
- **截图/录屏**：craft 统一走 `capturePageWithRecovery()`（raise + 等一帧，窗口不可见时 park 到 parking 窗口再截）；open-webui 的 `captureTabPainted()` 对“截图前已睡眠”的标签补了 raise + `invalidate()` + 等一帧。
- **窗口不可见/最小化**：标签停到 parking 窗口（始终 shown、opacity 0），cover 只盖空闲页，不涉及 agent 正在操作的那一个。

## 唯一已知边界：turn-less 会话里的长命令

没有 turn 事件的会话（craft 注释里的 “a remote or overlay-less session”；open-webui 里 server 不推 turn、invoke 也不带 `turnId`）只有“命令窗口”这一条保持唤醒的理由：

- craft：`TAB_COMMAND_GRACE_MS = 120_000`（`lastCommandAt`）
- open-webui：`AGENT_ACTIVE_MS = 15_000`（`driveByAt`）

命令窗口在**命令开始解析标签时**写入，`sweepTabLifecycle` / `scheduleActiveSweep` 到点后会把标签重新节流。因此：

- 单条命令执行时间超过窗口时，标签会在命令还没结束时被节流（定时器降到约 1Hz、rAF 停）。
- 不影响命令本身（CDP、JS 执行、网络轮询不依赖出帧），也不影响截图（截图入口会再唤醒并等一帧）。
- 会影响依赖 rAF / 高频定时器推进状态的页面（懒渲染、动画驱动的站点逻辑），表现为“命令没报错但页面像停住了”。
- open-webui 有 turn 事件，轮内不会触发；craft 的 remote / overlay-less 会话理论上可能碰到，且 120s 的窗口下概率很低。

## 如果之后要处理

可选方案：给标签加“在途命令计数”（命令开始 +1、结束 -1），只要 >0 就并入 live 判定。

- 位置：craft `tabMustStayLive()` / `tabIsBeingWorkedOn()`；open-webui `tabIsLive()`。
- 需要包住所有命令入口（craft 的 `tabOf` 之后、open-webui 的 `resolveTab` 之后），并在 `finally` 释放，避免异常路径泄漏。
- 代价：长等待命令期间会多一个热标签（出帧）。若只想覆盖“页面自身需要推进”的场景，也可以不加，保持现状。

## 顺带记录：远端窗口本身不可见时的截图

craft 已有兜底（`capturePageWithRecovery()` 在窗口不响应时把 view 移进 parking 窗口再截，见 `parkTabForShot`）；open-webui 的 parking 窗口始终 shown，不存在该分支。此处无需改动，仅备注以免以后误判为 cover 引入的问题。
