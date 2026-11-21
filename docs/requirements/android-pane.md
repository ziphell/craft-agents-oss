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
| 没装 | 有 APK | 安装 |
| v8 | v9 | 升级（`adb install -r`） |
| v9 | v8 | **保留手机的**——降级会被拒，且新版本来就能用 |
| — | 无 APK | 只 warn：没中文，画面照常 |

`/ping` 回报 `protocol_version`；不匹配时报**版本问题**，绝不报成"没有输入框"——两者在一次失败的写入上长得一样，而只有一个是"点一下输入框"能解决的。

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
| `apps/electron/src/renderer/pages/settings/AndroidControlSettingsPage.tsx` | 设置 → 安卓手机控制：开关与设备检测 |
| `apps/android-helper/` | helper 的源码与构建脚本 |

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

`scripts/probe-android-pane.ts` 在任何已连设备上跑帧/触摸/按键三条；**防误触模式在时它拒绝测输入**，因为那时的答案是假的。

## 11. 未做

- **只在 Windows 上验证过。** macOS / Linux 的二进制已打包，但本机只有 Windows，未实机跑过。
- **没有真机窗口里的人工验收。** 全部验证都是在命令行等价操作 + RPC 端到端上做的，canvas 渲染与 IME 输入框没有真人点过一次。
- **没有 agent 工具。** 真要做，照桌面控制的 fail-closed 广告：设置开关（默认**关**）、adb 能解析、有设备处于 `device` 状态——而且**每条会话重新判定**，因为手机会随一根线插拔，driver 不会。
- **顶栏按钮不跟设备状态。** 现在无条件显示，而不是跟着 `AdbServerClient.trackDevices()` 出现/消失。
- **只支持本机。** 连到另一台机器的观看者看不到这台手机：设备能力是请求-响应，没有帧通道。浏览器有同样的限制。
- **无音频**（Android 10 早于 scrcpy 的音频支持）、**无无线**（`adb connect`）。helper 已固定用仓库内的 `helper.keystore` 签名（见 §8）；换 key 意味着已装设备必须先卸载。
