# 安卓画面接管（Android Pane）— 设计文档

> **定位**：让"插在这台机器上的手机"在 Craft 窗口里**被看见、被操作、被打中文**。本文定依赖、定通道、定边界；不重复 [浏览器画面流](browser-view-streaming.md) 已经定下的"一路帧 + 一条输入回灌"的形态。
>
> **一句话**：手机是**本机上的第二个 pane**（和浏览器标签页同级），不是 `role: 'device'` 意义上的设备；画面走 scrcpy 的 H.264，交互走 scrcpy 控制通道，文字走无障碍 helper。

---

## 1. 判断：缺的不是"agent 会点手机"

"agent 能操作手机"这条路早就通了——Artemis 那套 MCP 源一直挂着。缺的是另一件事：**人自己看着、自己点**。

那件事 MCP 源做不了，因为它有两个结构性错位：

- **看不见。** Craft 只能拿到 Artemis 自己写成文字的任务总结，屏幕在它那边。中途想纠正，唯一杠杆是 `inject_instruction`（自然语言重定向）。
- **两个大脑。** 每一步两套模型都要付费，而 Craft 反而看不到中间过程。

所以这里要的不是"更好的自动化"，是**把这台机器的手机变成 Craft 的一个 pane**，和浏览器标签页一样：一个采集源、一组帧通道、一个 viewer，人手接管，agent 以后也能看同一路流。

## 2. 边界

| 是 | 不是 |
|---|---|
| 本机硬件上的一个采集源（`browser-pane` 的兄弟） | `role: 'device'` —— 那指**另一台 Electron 借出自己** |
| 渲染层的 pane（RPC + 全屏 overlay） | 一个 MCP 源 |
| 人操作 | **目前没有任何 agent 工具** |

第三条是当前状态，不是设计取舍：`DeviceToolName` 里没有 `android`，模型拿不到任何手机工具。真要做，得照 `computer_tool` 那套 fail-closed 广告（见 §11）。

## 3. 依赖与打包

| 件 | 是否随包 | 说明 |
|---|---|---|
| `scrcpy-server` 3.3.3（90 KB） | ✅ `resources/scrcpy-server` | **每场会话都要重推**：scrcpy 的 `CleanUp` 会在会话结束后删掉它 |
| Craft Helper APK（33 KB） | ✅ `resources/accessibility-helper.{apk,json}` | 无障碍通道：**元素树**（`snapshot`）与 **Unicode 文字**（adb 的键盘映射没有中文）；按需安装/升级，失败时推到手机手动装 |
| `adb`（platform-tools） | ✅ `resources/bin/<platform>/` | win 8.1 MB / linux 10.6 MB / darwin 18.8 MB，各自只进对应平台产物 |

**用哪个 adb**：`ANDROID_ADB_PATH` → PATH → SDK → **自带的**。自带那份是"这台机器从没装过 platform-tools"的兜底，**不替换**用户已有的：新 client 指向旧 server 会让 adb 杀掉并重启那个 server，等于把人家编辑器的设备连接弄断。

**连哪个 server**：**默认端口 5037，共享**。私有端口行不通——USB 设备是排他的，实测 5037 已抓设备时在 5038 起的 server **列到 0 个设备**。已有 server 就用它，没人监听才自己起；退出时只关自己起的那个。

**生命周期**：归属靠 `startedByUs`——已有人在监听就直接用、退出不碰；只有本进程启动的才 `kill-server`。退出路径依次 `releaseAndroidSessions()`（结束每个会话的采集）→ `androidPaneManager.stopAll()`（结束所有剩余采集并移除全部 helper `adb forward`）→ `kill-server`，三步都 **await**（此前是 fire-and-forget，可能被 `app.exit()` 切断而留下自己起的 daemon）。关闭 Settings → 工具 → 安卓设备 只结束**agent 的**采集并回收空闲 serial 的 forward（`releaseAndroidSessions` + `releaseIdleHelpers`），人正在看的 pane 不受影响；adb server 不跟着关，因为它可能已被别的工具共享。agent 的 fns **按会话缓存**：否则每次工具调用都会新开一路采集，第一路占着 controller、后面全是 watcher，输入会被拒；超过 90s 没动作的 agent 采集会在下一次 `start()` 时被清掉，避免已结束的会话一直占着控制权。若本进程启动 server 之后别的工具又接入，退出时无法区分归属、仍会关掉——这是 adb 没有"谁启动的"查询 API 的取舍。手机上会留下 helper 的无障碍服务与常驻通知（下次连接的前提，可在系统设置里关闭）。**设备监听**：第一次 `status()` 或 `start()` 时懒启动 `host:track-devices`，功能关闭和退出时 stop；失败按 2s 退避重连，列表没有变化时不广播。监听只用来结束已消失 serial 的采集、回收 helper 转发并通知 pane，不参与目标选择。

**人机协作**：控制权按 serial 只有一份。agent 持有时，人的 pane 仍能看画面，但标题栏显示"Agent 正在操作"、画面上方有锁定提示，指针/滚轮/键盘在 `send` 这一层直接不发（管理端本来也会拒）。**反过来，人先打开 pane 不构成阻塞**：agent 开始操作时若控制权在人的 pane 上，agent 直接接管，pane 转为只读并锁定；agent 释放后 `release()` 把控制权交回仍开着的 pane，无需重开。控制者是 agent 还是另一窗口由流的 `clientId` 区分（`agent:<sessionId>`）。**正在做什么**沿用浏览器 chip 的做法：`android_tool` 的 `tool_start` 带着 `displayName — intent`，经 `setAndroidActivityReporter` 交给人机面板管理器，锁定时显示在画面上方的 chip 里；一轮结束时清掉文字但保留采集（下一轮第一次工具调用会重新写上）。agent 结束、被 90s 空闲 sweep、或切换到别的手机时，`release()` 把控制权交给仍在看的人并广播 `control-changed`，面板自动解锁，无需重开。

**多台手机**：没有"取第一台"的隐式规则。`status` 列出全部设备（含 `unauthorized` 等状态）；只有一台已授权时自动使用，多台时 `start()` 不带 serial 会直接报错，agent 必须先 `use <serial>`；人则在**顶栏的手机菜单**里选一台（和浏览器控件同级、跟随当前对话），pane 只列出当前设备、不再提供选择按钮。**隐式使用也会落成显式选择**：会话没有绑定、当时只有一台手机时，agent 第一次实际动作会把那台写进会话。已绑定会话在**轮开始时**重新解析一次（只查已绑定会话，`adb devices` 有 2s 上限）：绑定的手机不在了且恰好只剩一台已授权手机时，自动改绑到它并写回 `androidSerial`，prompt 用 `androidPhoneChanged` 说明（一次性）；多台、或绑定机在但不可用（如未授权）时不改绑，prompt 写 `androidPhoneMissing` / `androidPhoneProblem`，命令继续拒绝，等 `use <serial>`。prompt 每轮都用 `androidPhone` 写明本轮驱动哪台。轮中拔插不改变目标，旧手机重新插回也不会自动夺回。`controller` 按 serial 隔离（`Map<serial, streamId>`），所以驱动第二台手机不会被第一台的观看者挡住。`use` 切换会结束上一台的采集并清空 `snapshot` token。**选择属于会话**：`use` 与顶栏手机菜单写的是同一个字段（会话的 `androidSerial`，随会话持久化），换回这个会话、拔插后重连仍是同一台；子会话继承父会话的手机，就像继承工作目录。手机 pane 跟随当前聚焦的会话——切换会话即切换显示的手机，避免"开着 A 会话的界面，操作到了 B 会话的手机"；选择本身在顶栏菜单里完成。**设备监听只改变可用性，不改变目标**：`host:track-devices` 稳定后广播 `devices-changed`，pane 重新读 `status`；绑定机拔掉就停采集并回到只读提示，重新插上就恢复画面；监听自身绝不会切到另一台（切换只发生在下一轮开始时，或人从顶栏菜单里显式选择）。同机多 agent 仍是"先到者独占"：另一会话只能看，输入会被告知已被占用；没有排队/接管语义。

## 4. 通道

| 通道 | 方向 | 载荷 |
|---|---|---|
| `android-pane:status` | 请求 | 设备是否存在、租约持有者、中文是否可用、**以及不可用的原因** |
| `android-pane:diagnose` | 请求 | 设置页的设备检测：adb、USB、授权、开发者选项与 USB 调试开关 |
| `android-pane:stream-start` | 请求 | 开启采集，或**加入**该设备已在跑的那一路 |
| `android-pane:stream-stop` | 请求 | 观看者离开；最后一个离开才结束采集 |
| `android-pane:stream-input` | 请求 | 一批 touch / scroll / key / text |
| `android-pane:stream-frame` | 推送，**单播** | H.264 包（`config` / `key` / `delta`） |
| `android-pane:stream-ended` | 推送，单播 | 采集自行结束 |
| `android-pane:control-changed` | 推送，**广播** | 该 serial 的控制者变化：agent 接管、释放、或提升下一个观看者 |
| `android-pane:devices-changed` | 推送，**广播** | 设备列表稳定后（300ms 去抖）通知 panes 重新读 `status` |

一条采集、多个观看者。**起第二路 scrcpy 是错的**：它会覆盖正在运行的 jar，并把同名反向隧道重绑一次。

## 5. 输入：只有三条路

| 路径 | 覆盖 | 为什么 |
|---|---|---|
| **scrcpy 控制通道** | 触摸 down/move/up、滚轮、按键、**ASCII** 文字 | 真正的指针流，拖动跟手；不批处理 |
| **Craft Helper（无障碍）** | **任意 Unicode，含中文** | scrcpy 走 `KeyCharacterMap`，非 ASCII 根本传不过去；helper 用 `ACTION_SET_TEXT` 写进焦点节点 |
| *不用 `adb shell input`* | — | 它没有指针流（拖动只能松手后补一次 swipe），也不能输中文。实测它与控制通道的失败面完全重合，不构成兜底 |

文字是**追加**（`append: true`），不是替换整字段。

## 6. 实测的坑

四个会**无声吞掉输入**的状态，每一个都花过小时级的时间：

| 状态 | 识别 | 处置 |
|---|---|---|
| 屏幕睡着 | `dumpsys power \| grep mWakefulness` → `Asleep` | 唤醒；采集期间用 scrcpy 的 `stay_awake` 保持常亮 |
| **防误触模式** | `mCurrentFocus` → `Emui:ProximityWnd` | 露出手机顶部。该模式同时吞掉 `adb input`、控制通道**和无障碍手势** |
| **输入法弹窗** | 前台包含 `input`（`com.baidu.input_huawei` 等） | 在手机上关掉。键盘本身是正常的，它弹的对话框不是 |
| 坐标猜错 | tap "成功"但什么都没变 | 从无障碍树读 `bounds`；照着截图估必然偏一格 |

两条传输层的：

- **`scid` 不能设**。scrcpy 3.3.3 服务端按十进制 `parseInt` 解析，而库拼 socket 名时把值当字符串 `padStart(8,'0')`，两边对不上——传任何值都让服务端 `NumberFormatException` 退出。
- **jar 每场唯一**。`CleanUp` 删的是它启动时那个文件名，晚一拍执行；固定文件名会删到下一场刚推上去的那份，`app_process` 于是无类可加载（`Aborted`）。

### 今天新踩的两个坑（2026-11-22）

| 坑 | 现象 | 规则 |
|---|---|---|
| **内联默认值被语言包遮住** | 改了半天文案，界面仍是旧句子 | `t('key', '默认')` 的默认只在键不存在时生效；`packages/shared/src/i18n/locales/*.json` 里已有的键说了算。改文案前先查 JSON（中英同步） |
| **`am start` 的退出码不可信** | 组件不存在时打印 `Error type 3` 却仍返回 0，跳转"成功"了但什么都没发生 | 判断要看它的那句话，不看退出码（`startOnPhone()` 已统一处理，成功与失败都记日志） |

## 7. 坐标空间：逻辑像素为准

**唯一权威是设备的逻辑像素**（这台机器是 360×780），因为它是设备的属性；编码器产出多少是传输的属性。若以画面为准，`CAPTURE_SCALE` 或 clamp 一改，每个坐标的含义就静默变了。

| 环节 | 空间 |
|---|---|
| `stream-start` 返回的 `width/height` | **逻辑** |
| `snapshot` bounds | 设备像素 × (`logicalW/panelW`, `logicalH/panelH`)，比例取自显示，**不经密度** |
| `screenshot` | `screencap` 缩到逻辑尺寸 |
| `tap` / `swipe` / 人手点击 | 逻辑像素 |
| `android-pane-manager.input()` | **唯一的转换**：逻辑 → 画面像素（`logicalToPicture`），与 `videoWidth/Height` 一起发出 |

### 编码器的对齐是缩放，不是裁剪（实测）

请求 780 行的长边，编码器给它 776 行。这不是把底部 4 行切掉，而是把整块屏幕压进 776 行——**内容一像素不丢**。用画面中特征位置的归一化值判定（若为裁剪，画面里的占比会略大）：

```
bottom 10%: 截图 norm 0.96624   画面 norm 0.96649   裁剪预测 0.97122
bottom 25%: 截图 norm 0.89701   画面 norm 0.89691   裁剪预测 0.90163
middle:     截图 norm 0.42350   画面 norm 0.42397   裁剪预测 0.42569
```

画面与截图一致到 0.0005（≈0.4 像素），裁剪会差 0.005（≈4 像素）。

**因此那 4 行不是误差**，是一张少 4 行、内容完整的画；`logicalToPicture` 正是这个缩放的精确逆。

### 别踩的两个坑

1. **不要为了消掉 4 行给 `captureLongEdge` 取整**。改请求值会让 scrcpy 重算宽高比（360 → 352 之类），引入更难预测的差异；而且 780 不是 8 的倍数，拿不到 780。
2. **不要把 `videoWidth/Height` 改成逻辑尺寸**。控制消息声明的是"这组坐标的空间是 `videoWidth × videoHeight`"，手机按它映射到屏幕。声明一个空间、发送另一个空间的数 = **双压**，误差从 0 长到最底部 4 设备像素，看起来像"点偏了一点"而不是 bug。两者必须同源于 session，`apps/electron/src/main/__tests__/android-coordinates.test.ts` 钉住了这一点。

### 一页对照：判断条件 / 文案 / 下一步

「这台手机能做什么、界面为什么这么说、人下一步做什么」三种情况分散在上面各节里，另有一份逐条对照表，按机型（华为 / 小米）与权限（有 / 无注入）列全：

**`docs/requirements/android-capability-matrix.md`**

### 能力矩阵：中文靠的是助手，不是输入法

容易混的一对因果，写清楚：

| 无障碍助手 | 选中 Craft 输入法 | 中文 | 备注 |
|---|---|---|---|
| 在线 | 否 | 能 | 见下面四级顺序：先**切回输入法**（可见、可撤销），只有切换被拒且字段拒绝写入时才用粘贴 |
| 在线 | 是 | 能 | 统一走 `InputConnection`：不覆盖剪贴板、不弹键盘、所有框都收 |
| 不在 | 任意 | **不能** | 三条路（写字段 / 输入法提交 / 粘贴）都要经过助手的 HTTP |

所以这个徽章只在**助手离线**时出现，与输入法无关；输入法是"更干净的一条路"，不是前提。

**文案改了三版，前两版都不对**：

| 版本 | 问题 |
|---|---|
| 「仅英文」 | 说机制不说代价，读者要自己换算"我不能干什么" |
| 「中文无法输入」 | 说代价但读起来像**产品的能力上限**（用户报告），而真相是这台手机上有个开关没打开 |
| **「中文输入未启用」+ 徽章本身是按钮** | 说的是"状态"，并且就地给出修复入口 |

点击徽章走 `setupHelper`：装/升级 APK → 启用服务 → `ensure` 转发端口并推 token → 回读 `status` 决定是否撤掉徽章。三种结果各自如实说（`installed` / `pushed`（部分 ROM 拒绝 USB 安装，已复制到下载目录）/ `current`（手机上的更新，保留））。

顺带补了一个真实的缺口：`setup()` 原来只安装、不接线（不推 token、不置 ready），所以即使从这个徽章装完，徽章也不会消失，而且打字仍然不通。现在 `setupHelper` = `setup` + `ensure`。

**走粘贴时 pane 会提示一次**（`AndroidInputResult.via === 'paste'`，每次会话一次）：静默替换手机剪贴板是不该发生的。

### 第三个空间：设备像素（无障碍手势）

坐标一共有三套，各有各的读者：

| 空间 | 谁用 |
|---|---|
| 逻辑像素（320×960）| pane 的点击、tool 的 `tap`、`snapshot` 的 bounds |
| 画面像素（编码器产出）| scrcpy 的控制通道 |
| **设备像素（880×2640）** | **无障碍服务的 `dispatchGesture`** |

前两套之间的转换早就有了（`logicalToPicture`）；第三套漏了，而 Huawei 上逻辑与设备恰好只差编码对齐那几行，掩盖了它。小米上差 2.75 倍，于是每个手势点按都落在左上方。

现在：`Session` 记录 `deviceWidth/deviceHeight`，`gestureInput()` 的每一个点（tap、swipe 两端、scroll 两端）都先经 `logicalToDevice()`。实测 WLAN 行设备中心 (281,1148) → 逻辑 (102,417) → 回算 (281,1147) → 打开 Wi-Fi 页 ✓。

### 熄屏且助手未就绪：横幅要给路，不是给建议

唤醒锁由 helper 持有——**helper 没就绪，就没有唤醒锁**，屏幕睡着之后 Craft 一点办法都没有（`input` 在 MIUI 被拦，`am start` 也叫不醒显示器）。所以在这种组合下，横幅不能只说"请在手机上唤醒屏幕"，而要给出那一步：

| 状态 | 横幅 |
|---|---|
| 已锁定 | 请在手机上解锁（只有人能解锁） |
| 熄屏 + 助手未就绪 + **未安装** | 「手机屏幕已关闭，无障碍助手未就绪，因此无法自动唤醒。」+ 按钮 **安装助手**（调起安装器） |
| 熄屏 + 助手未就绪 + 已安装 | 同上，按钮 **启用无障碍**（无障碍详情页） |
| 熄屏 + 助手就绪 | 「已尝试自动唤醒；若仍为黑屏，请在手机上唤醒屏幕」——这时确实只剩人手 |

判据来自 `AndroidPhoneStateChanged.helperInstalled`（每拍一次 `dumpsys package`，约 30 ms），按钮走 `openTextSetup` 的同一个落点选择。

### 手机端的三条退路（输入法没有按键，必须能换回去）

Craft 输入法故意没有键盘。代价是"人在手机前要打字"这件事被破坏了，所以退出路径必须由真机侧保证，不依赖电脑：

| 入口 | 何时可用 |
|---|---|
| helper 的前台通知 → 输入法设置页 | 无障碍服务在跑 |
| 输入法的退出面板（宿主沉默 60 秒 + 有输入框）→ 系统选择器 | 电脑不在，服务在跑 |
| 应用图标 / 长按快捷方式「选择输入法」 | 任何时候（新） |

第三条要求 helper 有一个 Activity——它原本只有服务，没有图标、没有快捷方式。现在 `MainActivity` 提供「选择输入法 / 输入法设置 / 无障碍设置」三个按钮，并为长按图标注册了一个直接弹选择器的静态快捷方式。

两个实测的坑：后台 Service 调 `showInputMethodPicker()` 在 MIUI 上**静默无效**（接口仍返回成功，已删除该命令）；Activity 里先 `finish()` 再弹也无效，必须等窗口起来（`postDelayed`）。

### 屏幕必须保持点亮，而 scrcpy 做不到（MIUI）

`stayAwake` 的实现是写 `Settings.Global.STAY_ON_WHILE_PLUGGED_IN`——需要 `WRITE_SECURE_SETTINGS`。MIUI 不给 shell，scrcpy 服务端**捕获异常后什么也不说**，于是手机按自己的超时熄屏，pane 里只剩黑底加一条状态栏（用户报告：「只有通知栏」）。

诊断证据：熄屏时 `screencap` 只有 14 KB、`mWakefulness=Asleep`、同一段时间流里 13 块共 4238 字节；点亮后同一段变成 41 块 529,966 字节。

**修法**：helper 里的 `ScreenKeeper` 持 `SCREEN_BRIGHT_WAKE_LOCK | ACQUIRE_CAUSES_WAKEUP`（已睡着时能点亮）或 `SCREEN_DIM_WAKE_LOCK`（已醒着时只防超时），**判据与输入法共用 `ImeBridge.hostPresent()`**——宿主沉默 60 秒就释放，所以应用崩了不会把屏幕永久点亮。实测：ping 之后 4 秒内 `Asleep → Awake`。

代价要说清楚：**面板开着时手机会一直亮着**（这正是 scrcpy `stayAwake` 的意图，只是换了个能生效的手段）。它不解锁锁屏；锁屏时 pane 显示的就是锁屏。

### 能力协商，而不是版本相等

**原设计（错）**：宿主要求 `protocol_version` 严格相等，不等就拒绝一切。后果是两个方向的伤害——

- 加输入法时把协议从 2 提到 3，于是**所有手上有旧助手的机器**同时失去中文（用户报告）；
- 反过来，一次与输入无关的协议变更，也会连带拒绝输入法。

**现在**：helper 在 `/ping` 里报 `features` 名单（`snapshot` / `gestures` / `type` / `clipboard` / `ime`），宿主按名单用，缺哪个就退到下一级：

```
type 缺失     → 文字完全不可用，helperState = 'outdated'
ime 缺失      → 跳过输入法，退 ACTION_SET_TEXT
clipboard 缺失 → 跳过粘贴
```

`protocol_version` 只在**没有 features 名单**的旧助手上用来推断（≥2 表示树/手势/写入/剪贴板，输入法没有）。数字不再决定任何事，只写日志。

`featuresOf` 被抽成纯函数并有单测（5 例），因为它就是整条兼容规则。测试抓到一个真 bug：类型谓词写成 `typeof === "string"` 等于宣称"所有字符串都是已知能力"，未知名字被放行——**谓词必须核对已知名单**。

### 设备列表只写"现在"，不写"以后会怎样"

设备行由三部分组成：**型号 · 序列号 · 状态** / 连接方式 · 系统版本 · 无障碍助手状态 / 一个动作按钮。

曾经在中间还有一行琥珀色提示「首次使用手机控制时会自动安装」——同一件事的第三次陈述（上面已写"未安装"，下面就是"安装到手机"按钮），而且用警告色把按钮往下推（用户报告）。已删除。

**规则**：提示行只留给"人必须处理、且本页按钮修不了"的状态（未授权 / 离线 / 不可用）。承诺未来的行为不是提示。

### 自动安装 / 自动升级

`ensure()` 每次都会 `syncApp`：读手机上的 `versionCode` 与本包 stamp 比，**手机上更旧就 `install -r`**，更新则保留（`adb` 也拒绝降级）。

两个曾经漏掉的点：

| 漏点 | 后果 | 现在 |
|---|---|---|
| `ensure()` 在 `ready` 时直接返回 | 同一进程内不再比对版本，应用更新后手机上的旧助手一直留着 | 先 `needsUpgrade()`（一次 `dumpsys`），过期就 `markLost` 再走完整流程 |
| `adb install` 回 Success 就宣布"已升级" | 没升级也这么说 | 装完**回读版本**；仍旧则 warn 并如实报告失败 |

升级成功时 pane 会提示一次（`AndroidStreamStartResult.helperUpgraded`）：**「手机上的无障碍助手已从 v{{from}} 升级到 {{to}}，中文输入已可用。」** —— 替换了人手机上正在用的软件，说一声比被问便宜。

部分 ROM 拒绝 USB 安装时，APK 会被推到 `/sdcard/Download/`，界面给出"在手机上安装"的下一步，而不是假装成功。

### 决定：默认不碰剪贴板

替换用户的剪贴板是**静默且不可恢复**的；切输入法是**可见且一步可撤销**的。所以顺序按"谁更容易被发现、被撤销"排：

```
非 ASCII 文本
 1. 输入法已选中 → commit                   不碰剪贴板
 2. 未选中 → 切回输入法 → commit             不碰剪贴板（通知 + 徽章会说）
 3. 切换被拒（部分 ROM 的 ime set） → ACTION_SET_TEXT   不碰剪贴板
 4. 字段拒绝写入（Chrome 地址栏） → 剪贴板 + Ctrl+V      替换剪贴板，每次会话提示一次
```

第 2 步为什么是"抢回来"而不是"问一句"：人正在通过 pane 打字的那一刻，他要的是文字落地；而抢回来的代价是一次点击就能撤销，粘贴花掉的东西不能。

第 4 步仍然保留了提示（`via: 'paste'`），因为它是唯一真的动了用户数据的一步。

### 打字走输入法：一次解决"写不进"和"被键盘挡住"

**问题**：`ACTION_SET_TEXT` 只能写**接受无障碍动作**的输入框。实测 Chrome 地址栏：树里有已聚焦的 `EditText`，`performAction` 仍返回 false（短信等普通 `EditText` 正常）。另外手机软键盘一弹出就遮掉半屏画面。

**做法**：helper 内含一个**没有输入视图的输入法**（`CraftImeService`，`BIND_INPUT_METHOD`）。它通过 `InputConnection.commitText` 提交文本——和打字同一条通道，所以任何能打字的框都收；因为没有 `onCreateInputView`，键盘不会出现，画面不被遮挡。

```
pane 打开  → ime enable + ime set（记下被换掉的输入法）
打字      → ime_commit（失败才退回 ACTION_SET_TEXT → 剪贴板+Ctrl+V）
pane 关闭  → ime set 回原输入法
```

**实测**：`输入法测试`、`无键盘输入` 均写进 Chrome 地址栏，截图里整屏可见、无键盘。

**代价与防护**（这部分是设计的主体，不是附注）：

| 代价 | 防护 |
|---|---|
| 手机键盘被换成 Craft 的 | pane 顶栏徽章「Craft 输入法」+ 说明"关闭面板后自动换回" |
| 应用崩溃会把一个看不见的键盘留在手机上 | 输入法只在**宿主 60 秒内有联系**时隐藏自己；沉默后显示「Craft Agent 已断开。请切换回原输入法。」+ 按钮调出系统选择器（实测可用） |
| pane 开着但没人操作 = 沉默 | manager 每 20 秒 `ping` 一次作为心跳（`heartbeat`） |
| 用户中途拿起手机、自己换回键盘（未必是原来那个）| 三处各自独立地跟住，见下 |

**"手机不是我们的"这条假设贯穿整套设计**：人随时可能接管。

| 表面 | 如何保持真实 |
|---|---|
| 手机通知 | helper 监听 `ACTION_INPUT_METHOD_CHANGED`（实测本 ROM 投递）+ 每次宿主联系时刷新；Craft 被换掉后文案立刻退回中性 |
| pane 徽章的判据 | **当前输入法是不是 Craft 的**（实时），而不是"启动时有没有被 ROM 拒绝"——后者只是提示里的原因 |
| pane 徽章 | `AndroidPhoneStateChanged` 事件：手机侧 `/state` 长轮询按它自己的广播回答（输入法变化、屏幕开关、解锁），viewer 更新 live phase；**不沿用启动时的值** |
| 关闭时还原 | `restoreIme` 先确认当前仍是 Craft；用户手选的（哪怕是第三个输入法）不覆盖 |
| 无障碍被关掉/进程被杀 | 心跳同时是存活探测：探测失败 → 徽章退成「仅英文」、`status.keyboard` 退成 `system`；**每 60 秒尝试一次自愈**（`markLost` 清掉 ready 标记 → `ensure` 重装/重启用/重推 token），成功则下一拍恢复 |

自愈为什么必须有：`ensure()` 在 `ready` 为真时直接返回，所以只"发现丢了"而不清标记，会话会一直死到重开面板为止。`markLost()` 就是清那个标记的入口。

实测：关掉无障碍 → 服务无响应；重新打开 → 旧 token 仍有效（**停服务不杀进程**，`TokenStore` 是内存态但进程活着）。只有进程被杀才会 401，那正是 `ensure` 的重推路径。
| 一个设备多个会话 | 只记录**被换掉的**那个；已经是我们自己时 `previous = null`，避免"还原成 Craft"这种自杀式记录 |
| MIUI 上 `ime set` 可能被拒（shell 无 WRITE_SECURE_SETTINGS）| `ensureIme` 返回 `switched:false`，退化为原来的 `ACTION_SET_TEXT` 路径，不假装成功 |

协议版本 **3**（新增 `ime_status` / `ime_commit` / `ime_key`），helper **v9 / 1.4.0**。

### pane 的点击为什么发 780

指针事件的答案是"屏幕上的哪个位置"，用哪套记法都是同一个位置：

```
点击占画面高度的比例 f = (clientY − 画面顶) / 画面高
→ 发 f × 780（逻辑）→ manager 转换成 f × 776 → 服务端再映射到 f × 2340
```

三段复合是恒等，所以"画面 776 却发 780"不产生偏差。前提是**要知道画面在元素里的盒子**：`max-w/max-h` 今天恰好让两者重合，但加 padding、固定宽高或 `object-fit` 都会静默让 `f` 算错（点着慢慢偏，不报错）。所以 `toDevice` 自己算"等比适配后的绘制盒"（含居中偏移），不再假设元素宽高比等于画面宽高比——三种布局（精确、更高、带 padding）都已用同一段算术验证过。

### pane 上看到的是 776

canvas 的内部像素就是解码帧的大小（776），CSS 保持比例缩放到窗口。人看到的是一张被压了 0.51% 的屏幕——不可见；而点击按 780 映射、发送前压回 776，所以落点准确。

## 8. 与 helper 的版本契约

APK 的版本写在它旁边的 `accessibility-helper.json`（`package` / `version_code` / `version_name` / `sha256`）。产物是**钉住的**：`bun run android:helper:build` 在一个固定的签名 key（`apps/android-helper/helper.keystore`，密码是公开的 `android`）下构建，并**直接写入** `apps/electron/resources/accessibility-helper.{apk,json}`；打包脚本（Windows / macOS / Linux）只读这两个文件、从不重建，所以两个平台并行打包不会互相覆盖。

`bun run android:helper:check` 只校验不写入；`build:validate` 里也会交叉检查 `sha256(apk) === json.sha256` 以及 `json.version_code === app/build.gradle.kts`，不一致就让打包失败。签名 key 必须固定：换 key 后打在手机上会是 `INSTALL_FAILED_UPDATE_INCOMPATIBLE`，只能先卸载。

Windows 上构建用 **Git Bash** 跑（系统自带的 `bash` 可能是 WSL，看不到 Windows 的 SDK/build-tools）；校验和打包都走 Bun，不依赖它。

| 手机 | 本包 | 动作 |
|---|---|---|
| 没装 | 有 APK | 安装（ROM 允许时自动） |
| 旧版（例 v23） | v28 | 升级（`adb install -r`）——**但若服务正在使用且本机不允许写回设置，则不升级**（见下方护栏） |
| 新版（例 v29） | v28 | **保留手机的**——降级会被拒，且新版本来就能用 |
| — | 无 APK | 只 warn：没中文，画面照常 |

**兼容性由能力决定，不由版本号决定。** `/ping` 的 `features` 名单（`snapshot` / `gestures` / `type` / `clipboard` / `ime`）说明它能做什么；`protocol_version` 只写日志。曾经要求两者相等，结果加输入法时把所有旧助手的机器同时失去中文。缺 `type` 才算**版本过低**，缺 `ime` 只是退回字段写入。

**升级护栏**：替换包会把被替换的包从 `enabled_accessibility_services` 移除。若「服务当前开着」且「本机不允许 shell 写回设置」，就不自动升级——只把新 APK 推到下载目录并说明原因。服务本来就关着时照常升级，因为不会损失任何东西。

**当前线格式**（helper v28 / 1.6.0，protocol 3）：

| 端点 | 用途 |
|---|---|
| `/ping` | 存活、版本、`features`、屏幕与输入法状态 |
| `/state?since=&timeout=` | **长轮询**：版本变了立刻回答，否则等满窗口（见 §"状态更新的时效"） |
| `/action` | `type` / `tap` / `swipe` / `global`（含 `lock`）/ `ime_*` / `clipboard` / **`watch`（有人在看）** |

### 观察模型（2026-11-22 定稿）

三件事被分开，各自有自己的时钟：

| 问题 | 机制 | 周期 |
|---|---|---|
| 手机还活着吗（输入法不弹"已断开"面板） | `/ping`；60 秒沉默视为离开 | 跟随事件，最长一个长轮询窗口 |
| 面板上的状态变了吗（输入法/屏幕/锁屏） | `/state` 长轮询；手机自己的广播推动版本号 | 事件驱动，空闲 15 秒一窗 |
| 此刻屏幕亮不亮（用于措辞一次提示） | `openTextSetup` 当场读 | 不缓存 |

**"有人在看"是显式状态**：流的开始置 true、最后一个流结束立刻置 false（`/action {cmd:"watch"}`）。早先是从"60 秒内有过联系"推断的，于是关掉面板后屏幕还会被点亮一分钟。

## 9. 文件位置

| 文件 | 职责 |
|---|---|
| `packages/shared/src/protocol/{channels,dto}.ts` | `androidPane` 通道组与线格式 |
| `packages/shared/src/agent/android-phone-prompt-state.ts` | 轮首手机目标与变更的 volatile prompt 状态 |
| `packages/server-core/src/sessions/SessionManager.ts` | 轮首解析（`syncAndroidPhonePromptState`）、会话 `androidSerial` |
| `apps/electron/src/main/android-adb.ts` | 选二进制、共享 server、把失败说成人话 |
| `apps/electron/src/main/android-pane-manager.ts` | 采集、租约、帧泵、输入 |
| `apps/electron/src/main/android-helper.ts` | helper 的安装/启用/token/元素树/文字 |
| `apps/electron/src/main/handlers/android.ts` | RPC 面 |
| `apps/electron/src/renderer/components/device/AndroidStreamViewer.tsx` | canvas、WebCodecs、指针、键盘 |
| `apps/electron/src/renderer/components/device/AndroidTopBarControl.tsx` | 顶栏手机菜单：当前手机、设备列表、打开画面 |
| `apps/electron/src/renderer/components/device/AndroidDeviceCheck.tsx` | 设置 → 工具 → 安卓手机：开关旁的设备检测 |
| `apps/electron/src/renderer/components/device/device-copy.ts` | 拒绝原因与设备状态的统一措辞 |
| `apps/android-helper/` | helper 的源码与构建脚本 |
| `…/CraftAccessibilityService.java` | 无障碍服务：元素树、写字段、手势、通知、广播监听 |
| `…/CraftImeService.java` + `ImeBridge.java` | 无键盘输入法；提交走 `InputConnection` |
| `…/ImeTileService.java` | 控制中心快捷开关（弹出系统选择器） |
| `…/MainActivity.java` | 无 launcher 图标；只为"跳到系统页"提供前台窗口 |
| `…/ScreenKeeper.java` | 唤醒锁：有人看就保亮，熄屏立刻点亮 |
| `…/CommandServer.java` | HTTP 面：`/ping`、`/state`（长轮询）、`/action` |
| `docs/requirements/android-capability-matrix.md` | 判断条件 / 文案 / 下一步的一页对照 |

## 10. 已验证

2026-11-20，Huawei LYA-AL00 / Android 10，`@yume-chan/adb-scrcpy` + scrcpy-server 3.3.3：

- 帧：`ffprobe` 确认 `h264`；WebCodecs 能解（首块必须是关键帧——config 包带 SPS/PPS，要拼在它前面）
- 触摸：下拉通知栏把前台切到 `StatusBar`
- 按键：`KEYCODE_HOME` 把 Settings 切回 launcher
- 中文：`ACTION_SET_TEXT` 在联系人姓名字段落下 `0x4f60 0x597d 0x4e16 0x754c`；`append` 是在原值后追加而非替换
- 连续 4 次"关闭→重开"，每次都第一次就成功
- 自带 adb 对共享 server 能枚举设备并 shell 进去

2026-11-21 补测（同一台设备，捕获改为 1× 逻辑后）：

- **坐标链**：`登录华为帐号` 行设备中心 `360,692` → 逻辑 `120,231` → 画面 `120,230` → tap 落到
  `com.huawei.hwid`（`com.android.settings` → `com.huawei.hwid`）
- **对齐是缩放不是裁剪**：见 §7 的归一化对比，三处窗口一致到 0.0005
- **关闭→重开**：固定 jar 名时 6 次里失败 1 次（`scrcpy server exited prematurely`）；每场唯一 jar 名后 6/6
- 坐标换算单测 4 条（`apps/electron/src/main/__tests__/android-coordinates.test.ts`）

2026-11-22，Xiaomi M2011J18C / Android 13 / MIUI V816（无注入权限、无 `ime set`、`adb install` 被拒）：

- **画面在 `control=true` 下会静默失败**：`start` 362ms 正常返回，服务端随后因 `INJECT_EVENTS` 退出，点按全部无效。判据因此改为**启动前**探测（`input keyevent 0`），`control=false` 实测 20 帧 / 7392 字节
- **手势点按**：设备 (281,1148) → 逻辑 (102,417) → 回算 (281,1147)，打开 `Settings$WifiSettingsActivity`
- **中文**：`ACTION_SET_TEXT` 落进系统对话框的 SIM 卡名称字段（该 EditText 在树里 `text=""`，所以要靠回读之外的证据）
- **输入法**：`ime_commit` 把「输入法直达」写进 Chrome 地址栏且**无键盘**（手动选中 Craft 输入法后）
- **唤醒**：v24 下 helper 在跑、持续 ping，8 秒仍 `Asleep`；v25 同条件 **2 秒 Awake**；v27 改为 `ACTION_SCREEN_OFF` 事件驱动
- **长轮询**：无变化 3000ms 窗口实际 3009ms；有变化 1.3 秒返回
- **watching 开关**：`watch on` 持有 `SCREEN_DIM`，`watch off` 后 5 秒内释放

`scripts/probe-android-pane.ts` 在任何已连设备上跑帧/触摸/按键三条；**防误触模式在时它拒绝测输入**，因为那时的答案是假的。

## 11. 未做

- **只在 Windows 上验证过。** macOS / Linux 的二进制已打包，但本机只有 Windows，未实机跑过。
- **人工验收是零散的。** 面板的画布点击、徽章与跳转由用户实机用过并逐条反馈；但**输入法组合输入**（中文经 PC 输入法落到隐藏 textarea 再提交）没有一次完整的人工确认，只验证了 `ime_commit` 本身。
- **agent 工具已存在**（`android_tool`，fail-closed：设置开关默认关、无设备时拒绝并说明、Explore 模式拦截）。它没有独立验收：本会话的所有实测都走命令行与 RPC，工具的 `status` / `snapshot` / `type` 没有被一个真实会话调用过（该走会话级工具表，重启才可见）。
- **顶栏按钮不跟设备状态。** 现在无条件显示，而不是跟着 `AdbServerClient.trackDevices()` 出现/消失。
- **只支持本机。** 连到另一台机器的观看者看不到这台手机：设备能力是请求-响应，没有帧通道。浏览器有同样的限制。
- **无音频**（Android 10 早于 scrcpy 的音频支持）、**无无线**（`adb connect`）。helper 已固定用仓库内的 `helper.keystore` 签名（见 §8）；换 key 意味着已装设备必须先卸载。
