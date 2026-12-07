# 浏览器标签页冻结（Page Lifecycle frozen）— 待做

**状态：未实现，计划中。** 当前已上线的睡眠策略是“动态节流 + parking cover + 工作标签交错”，冻结是下一层。

## 为什么要冻结

节流和 cover 已经让后台标签停止出帧，但仍有三类开销：

- 后台页面的定时器被压到约 1Hz，仍在执行；
- 媒体管线（音频/视频）不因 hidden 停止；
- Web Worker 不受页面 `backgroundThrottling` 影响。

冻结让整个页面停止执行：rAF、定时器、页面脚本全停，同时保留 DOM、表单、滚动位置、登录态和 renderer 进程。它不是 discard：不卸载、不 reload、不释放 renderer 内存；唤醒是 `Page.setWebLifecycleState('active')`，比重新加载快，也不会丢页面状态。

实测（`apps/electron/spike/parking-split` 的 `single-all-frozen`）：6 个 view 全部冻结成功，包括最顶层可见的那个，无报错、0 帧。

## 触发条件

在现有 `sweepTabLifecycle` 的每 15s 扫描里，对一个**已经节流**的标签判断：

- 没有 `heldBy` / `drivenBy`；
- 没有截图、串流、录屏（`captureDepth` / `viewCaptures` / `cdp.isScreencasting()` / `isRecordingScreencasting()`）；
- `!documentLoading && !isLoading`；
- `!webContents.isCurrentlyAudible()`（冻结会停音频）；
- 没有在途网络请求（复用 `inFlightRequestsByWebContentsId`）；
- 距离 `lastUsedAt` 超过 `TAB_FREEZE_IDLE_MS`（建议 10–15 分钟）。

`lastUsedAt` 只服务冻结，**不参与** `tabMustStayLive`，否则会重新引入“被 cover 盖住却 visible 的时间窗”。

## 唤醒

新增异步入口：

```ts
async ensureTabAwake(instance, tab): Promise<void>
```

- `keepTabLive(tab)`（更新 lastUsedAt、取消节流）；
- 如果 `tab.frozen`，用 `tab.thawing` promise 合并并发唤醒，`await tab.cdp.setLifecycleState('active')`；
- 截图前仍需等一帧（复用 `SCREENSHOT_FIRST_FRAME_MS = 16`）；
- `render-process-gone`、主框架 `did-start-navigation` 时重置 `frozen`。

必须接入的使用入口：

1. `packages/server-core/src/sessions/SessionManager.ts` 的 `resolveCommandTarget`：选中目标后 `await bpm.ensureTabAwake(...)`；
2. `navigate` 里直接命名 tab 的早期分支；
3. `capturePageWithRecovery` 入口；
4. `startViewStream` / `startViewCapture`；
5. 录屏启动；
6. 用户激活 tab 的异步 handler（`browser-toolbar:tabs`），或在 `activateTab` 中先显示最后一帧、异步恢复。

## 代码接入点

- `apps/electron/src/main/browser-cdp.ts`：新增 `setLifecycleState('frozen' | 'active')`，内部走 `send('Page.setWebLifecycleState', { state })`；建议把 `frozen` 加进 `holdsSessionState()`，避免冻结期间 CDP 被 idle detach 后 thaw 需要重新 attach 的不确定性。
- `apps/electron/src/main/browser-pane-manager.ts`：`BrowserTab` 增加 `lastUsedAt`、`frozen`、`thawing`；`keepTabLive` 更新 `lastUsedAt`；`sweepTabLifecycle` 增加 `maybeFreezeTab`。
- `apps/electron/src/main/__tests__/browser-pane-manager.test.ts`：冻结条件、thaw 合并、导航/崩溃重置、截图前 thaw。

## 上线前必须验证

1. 冻结一个 parked tab → 等待超过 `CDP_IDLE_DETACH_MS`（5s）→ 发 `active`，确认 rAF 恢复、`innerWidth` 不变、DOM/表单/滚动保留；
2. thaw 后 `capturePage` 在等一帧后可用；
3. 有音频、长轮询、WebSocket 心跳、Web Worker 的页面行为；
4. 站点是否在 freeze/resume 后出现明显的定时器空洞或重连。

## 明确不做

- 不做 discard / Memory Saver 式卸载：会丢页面状态并重新加载网络资源，不适合 agent 标签。
- 不把“隐藏整个 parking window”作为替代方案：隐藏会丢 viewport，所有使用入口都要异步 show + 等帧；收益只是省一个静态窗口的合成，优先级低于冻结。
