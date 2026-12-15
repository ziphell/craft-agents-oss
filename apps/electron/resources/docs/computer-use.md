# Desktop control (`computer`)

`computer_tool` drives **this machine's** desktop: read a window's accessibility tree, act on an
element by the token snapshot printed, and fall back to coordinates only where no tree exists.

**Off by default.** Turn it on in **Settings → Tools → Desktop control**. While it
is off the tool is not offered to any session, the native driver is not loaded, and no OS permission prompt is
raised. Turning it on is opt-in to the capability; on macOS the first *actual use* is what asks for
Accessibility and Screen Recording (see below). Turning it off again releases any held desktop at
once.

It is its **own door**, beside `browser_tool` — not a nested tool of `device_tool`. The two answer
different questions and stay orthogonal:

| door | the question it answers |
| --- | --- |
| `device_tool` | *which machine* a call runs on (this one, or another connected to the hub) |
| `computer_tool` | *this machine's* GUI — the desktop in front of the person |

```json
{ "command": "snapshot" }
```

Another machine's desktop is reached the other way — through `device_tool`, where a **device** is
what names the machine:

```json
{ "device": "<device id>", "tool": "computer", "args": { "command": "snapshot" } }
```

That path is served by `RemoteComputerPaneManager` (the remote bridge): it ships each primitive over
`client:computer:invoke` to the device that answered, and the device drives **its own** desktop. It
never falls back to the local one — a device that does not offer a desktop is an error, not a
substitution.

So, in one line: **`computer_tool` drives this process's desktop; `device_tool {tool:"computer"}`
drives that device's.** The two are orthogonal, and neither is nested in the other.

### The wire, and who answers it

| end | what it does |
| --- | --- |
| hub — `RemoteComputerPaneManager` | packs one primitive call into `{ v: 1, method, args }` and sends it over `client:computer:invoke` |
| device — `attachDeviceCapabilities` | unpacks it with `dispatchComputerCapability` and runs it on **its own** desktop |

Both ends read the argument order from `packages/shared/src/agent/computer-bridge.ts`, so the two
cannot drift apart silently.

The device drives that desktop under a lease named after the **connection** (`remote:<connectionId>`),
not after the hub's session: two hubs cannot both move this pointer, and a hub that goes quiet loses
it after 90 s, exactly like a local conversation. The capability is advertised only when the person
has turned desktop control on **and** a driver actually answered (`isComputerUseAdvertised`), so a
build without one — or a machine with the switch off — never promises it.

Verified with both ends in one process (`bun scripts/probe-computer-use-bridge.ts`, with Desktop
control turned on): `status` came back with `21 windows`, `windows` listed them, `snapshot` returned
a snapshot id, and `stop` cleared the lease.

## Commands

One command per call (`args.command` may be an array, run in order, stopping at the first failure).

| command | notes |
| --- | --- |
| `windows` | what the driver can see, with `w<id>` refs. On macOS, menu-bar strips and system overlays are filtered out. `--exclude-self` leaves this app's windows out. Its `bounds` are the driver's own (physical pixels on scaled Windows displays) — do not use them as a coordinate base |
| `snapshot [--window <id>] [--query <text>]` | the accessibility tree as `w<window>:<index>` refs, with `role`, label, value and advertised `actions` (`press`, `show_menu`, `raise` on macOS). `--exclude-self` affects the default-window choice. `--query` keeps only the nodes whose text matches — one element instead of the tree, which is how "did the value I just typed land?" gets an answer |
| `screenshot [--window <id>] [--out <dir\|file>]` | an image of the window (or the active one). **macOS needs Screen Recording**. `--exclude-self` affects the default-window choice. `--out` writes it there and the reply names the file **instead of** carrying the image |
| `click <ref>` | prefer this: delivered through accessibility, pointer untouched |
| `invoke <ref> [action]` | the element's default action, or one of `select` / `show_menu` / `double_click` / `raise`. There is **no** general "perform this accessibility action" call in the driver: `show_menu` becomes `right_click`, `raise` becomes `bring_to_front`, `set_value` and `scroll` have their own commands, and anything else is refused by name |
| `set-value <ref> <text>` | replace a field's value |
| `click-at <x> <y>` | pixel rung — real input, pointer moves. Coordinates are pixels of the window screenshot (origin at its top-left; see Coordinates below); `--exclude-self` picks a non-Craft window, and refuses when there is none |
| `type <text>` / `key <combo>` / `scroll <dir> [n]` | real input. On macOS write `key cmd+...`, `key option+...` |
| `launch <app>` | start or focus an application |
| `stop` | give the desktop back now |

A `snapshot` with `source=none` and no elements is a real answer: canvas, games and locked sessions
have no tree. Use `screenshot` plus `click-at` there, and say so in the reply.

Reads that name no window (`windows`, `snapshot`, `screenshot`, `click-at`) pick the frontmost one,
**including Craft's own windows** — asking the agent to operate the app itself is a legitimate
request. `--exclude-self` is the explicit opt-out: it leaves this application's windows out of that
choice, so a capture meant to show somebody else's screen cannot land on the conversation or the
pill. Self-capture is otherwise a non-issue: `screenshot` captures one target window, not the screen,
and the "desktop is being driven" pill is **content-protected** — visible to the person, excluded
from screenshots and recordings (`NSWindowSharingNone` / `WDA_EXCLUDEFROMCAPTURE`). No hide/restore
around a capture is needed, so there is no flicker and no race.

**A backslash is a path separator, not an escape.** `--out C:\Users\me\shot.png` is written to exactly
that path; if you need a literal `"` inside a quoted argument, write `""`. (Before this was fixed, `\`
was consumed as an escape: the path lost its separators, stopped being absolute, and `--out` refused —
with a message that looked like the command had been wrong.)

`--out` is **either/or**, the same way `read --save` and `recording_tool frames --out` are: the file is the
capture, and the reply carries its path (`Saved: …`) instead of a second copy of the same pixels. One
owner, one answer — giving both would leave two sources of truth for one shot, and the attached image
is the one that **lies**: a large shot may be scaled before the model sees it, while the file's
`width`/`height` are its real size. Take the shot without `--out` when you want to look at it.

A **directory** receives the next `screenshot-0001.png` (so repeated shots never overwrite each
other); a **file path** is written exactly there, with its extension corrected to the image's real
format. A relative path counts from the conversation's own folder and `~/…` is expanded. The file is written
where the command runs (this app for `computer_tool`); for `device_tool` with a remote device, the
path it answers is a path on that device.

### Coordinates: the screenshot image is the ruler

`click-at <x> <y>` takes **pixels of the window screenshot**, with the origin at the **top-left of
the PNG returned for that window** (not the window frame, not the desktop).

Driver 0.76 (contract 0.9.0) works in **physical pixels** on Windows: `get_screen_size` reports the
display in physical pixels plus its scale factor (e.g. 2880×1920 @ 2x), and `windows` bounds are
physical screen pixels (`GetWindowRect`). A window screenshot is the DWM visible frame with a 1 px
inset per side (a 2880×1824 window returns 2878×1822 before the 1568 px cap), so it is close to —
but not identical to — `bounds`. Use the returned PNG's own `width`/`height` (the reply's
`Screenshot WxH`) as the coordinate bounds for `click-at`.

The driver underneath has two coordinate spaces. They are both valid; they just must not be mixed:

| space | source image | origin | unit | used by |
| --- | --- | --- | --- | --- |
| **window space** | `get_window_state` PNG / `computer_tool "screenshot"` | top-left of that PNG | pixels of that PNG (after any downscale) | window-scoped `click` / `drag` / `type_text` / `scroll`; `computer_tool "click-at"`, `type <text> --window`, `scroll --window` |
| **desktop space** | `get_desktop_state` PNG | top-left of the primary display | physical pixels on Windows (the driver's desktop capture; the desktop pane normalises it to the display's 1× logical size and maps viewer input back) | desktop-scoped driver calls; not exposed by `computer_tool` today |

Rules:

- **A coordinate belongs to the image it was read from.** Window-PNG pixels never go into a
  desktop-scoped call; desktop-PNG pixels never go into a window-scoped one.
- **Do not convert between the spaces with `windows` bounds.** On scaled displays those bounds are
  physical screen pixels (`GetWindowRect`), not screenshot pixels. To act in screen space, take a
  fresh desktop capture and read positions from that image.
- **Window pixel actions need a fresh screenshot.** 0.76 refuses a window-scope pixel click with
  `screenshot_context_missing` when no current snapshot of that window contains a screenshot — run
  `screenshot` first (the model already reads its coordinates from that image).
- Element `frame` is in screen (physical) coordinates; the driver's newer `screenshot_frame` field
  is in screenshot pixels. `computer_tool` does not take coordinates from `frame` — read them off
  the PNG.
- A very large window (long edge above `max_image_dimension`, default 1568 px) is downscaled: the
  reply says `image scale <n> px per window unit`, and coordinates are pixels of that downscaled
  PNG.
- Re-observe after any change (new turn, window moved or resized, zoom, scroll, navigation).
- Prefer element refs (`click <ref>`, `invoke <ref>`) to pixel math whenever the tree holds the
  control; `click-at` is the pixel rung for canvas / custom-drawn surfaces with no tree.

### Multiple displays

Window enumeration, snapshots and screenshots cover **every display**. Each capture is per window
in physical pixels (each window's own DPI scale applied), so a Retina laptop screen and a 1×
external monitor coexist; `image scale` reports the rare downscale. A window on a display left of
or above the primary has negative `bounds`, which changes nothing — `click-at` is window-local.

Choosing the **default** window asks the OS which application is frontmost (`list_apps.active`) and
then takes that application's frontmost window. Raw `zIndex` is global to WindowServer and can point
at a window on another display that the person is not using, so it is only the fallback when the
driver cannot report an active app.

The "desktop is being driven" pill is placed on the display under the pointer when the lease starts
— the display the person is most likely looking at. It does not follow the agent to a second display
mid-session; the driver's own agent cursor is the in-context hint there. Desktop-wide capture
(`get_desktop_state`) is primary-display only in driver 0.76, but `screenshot` is per-window, so
that limitation does not affect it.

## Trust model

1. **A separate grant.** `client:computer:invoke` is its own capability. Permission to run shell
   commands is *not* permission to move the pointer; the device-side switch that covers
   shell/files/browser does not cover this one.
2. **Fail-closed advertisement.** The capability is announced only when Desktop control is on
   **and** the driver has actually resolved (`isComputerUseAdvertised`). A build without the driver,
   or a machine with the switch off, never lists `computer`; no OS permission is requested while it
   is off.
3. **One desktop, one session.** The first session to ask holds a lease (90 s, renewed on every
   primitive). A second session gets `CUA_DESKTOP_BUSY`; an idle or crashed session loses the
   desktop on lease expiry rather than holding it forever.
4. **Explore mode cannot reach it.** The tool is `safeMode: 'block'`.
5. **Audit says what happened.** Actions report `role`, `label` and `delivered=background|foreground`
   — a log line a person can review, where coordinates cannot be.

## Lock screen and the login window

Desktop control here is a **user-session, application-level** capability. It does not cross the
operating system's secure login surfaces, and the two platforms express that differently:

| | macOS | Windows |
| --- | --- | --- |
| what is on screen | `loginwindow` (lock screen / login window) | the Winlogon **secure desktop** |
| user-session capture | ScreenCaptureKit returns no usable frame | a user-session process cannot capture that desktop |
| user-session input | `CGEventPost` is ignored; the target apps' AX trees are not reachable | `SendInput` cannot reach the secure desktop |
| what would | a privileged LaunchDaemon + HID-level injection, or a virtual display | a SYSTEM service that switches to the input desktop and injects |

What the manager sees: `get_desktop_state` fails on a locked or disconnected Windows session, and on
macOS a locked screen yields no window tree and no screenshot. Injected keys can still report
success while landing nowhere — the failure the Windows/RDP round recorded below. The rule is
unchanged: **no `Edit`/`Document` element in the tree → do not type, do not press keys.**

Do not read macOS's `get_session_state().desktop_unlocked` as a lock-screen flag: the driver says it
reports desktop *capture authorization*, not whether the host is locked.

Remote-desktop products (UU远程, TeamViewer, AnyDesk, Apple Screen Sharing) can show and type into
the lock screen because they install a **privileged helper/service** and work at the remote-desktop
layer — capture and injection on the secure session, or a virtual display — not at the application
automation layer. `cua-driver` has no primitive for that session, and this release does not add one.
If lock-screen control ever becomes a requirement it is a separate component: a signed and notarized
privileged helper (a LaunchDaemon on macOS, a service on Windows), explicit user opt-in, and the
security review any remote-control product needs.

## Elevated windows and UAC

Desktop control runs at this app's own integrity; the packaged build is `asInvoker` (Windows
Medium). Windows does not let a Medium process read or drive a High/System window: UIPI drops posted
input, and the accessibility proxy returns a partial tree. The manager asks before the driver acts
instead of interpreting a one-element snapshot as a complete window.

**Before an action.** The target pid's token is read with
`OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION)` + `GetTokenInformation(TokenIntegrityLevel)` and
compared with this process's own RID.
A higher target is refused with both levels and the one remedy — restart this app as administrator,
or use a non-elevated copy. `snapshot` answers `source=none` with the same sentence instead of the
single `TitleBar` the driver can still see; `screenshot` keeps working. `status` says
`Elevated windows: refused — this app runs at medium integrity` (or `drivable` when the app itself
was started elevated). A process Windows will not even let this app inspect is treated the same way.

**UAC and the lock screen.** Both run on a desktop other than `Default`; the manager asks Win32's
`OpenInputDesktop` which desktop currently receives input. While it is not `Default`, every command
except `status` is refused with a sentence naming the UAC prompt, and the lease is not renewed — it
pauses and then expires. This also catches `launch_app` when the target needs elevation: the process
sits suspended behind the consent dialog, so the manager reports "waiting for administrator
approval" instead of polling for a window that cannot appear. `status` still answers, names the
desktop in its `permissions` lines, and makes `injectedInput` say why it is unavailable.

The UAC dialog itself remains out of reach — it belongs to the Winlogon secure desktop, which a
user-session process cannot capture or inject into. The correct response is a sentence for the
person at the machine, not a retry.

## Enabling the driver

`@trycua/cua-driver` is an **optional** dependency (its native payload is ~25 MB per platform):

```bash
cd apps/electron && bun install
```

The app starts fine without it; `computer` is simply not offered. `loadDefaultCuaDriver()` in
`apps/electron/src/main/computer-use-manager.ts` is the only place that resolves it for the manager
(the permissions module imports the same package for its TCC probes).

Packaged builds ship it as an `extraResource` at `app/node_modules/@trycua/cua-driver` together with
its platform payload and the `@ubjs` N-API bridge — `esbuild` keeps the package external so the
native `.node`/`.dylib` are loaded from a real directory, not from a bundle. A build machine without
the package skips the copy, and that artifact does not advertise `computer`.

The driver never runs in the app's main process. Under Electron it runs in a **utility process of
its own** on every platform: its native calls reach the OS window server / accessibility stack
(UIA, GDI, AX) and can block — an RDP session that is disconnected, a target app that stopped
responding, a locked desktop — and in the main process that would freeze the whole app. Each call
has a 15 s timeout; a hung process is killed and the next call starts a fresh one with the
session's lease re-applied. (Utility processes keep the app's TCC attribution, so macOS grants
still follow the application.)

Platform notes:

- **Windows** — UI Automation, with an MSAA fallback for legacy Win32 apps. No user consent dialog.
- **macOS** — needs **Accessibility** and **Screen Recording** (TCC). Both are per-app grants the
  person gives in System Settings; the driver reports `CUA_PERMISSIONS_REQUIRED` until then.
- **Linux** — no platform package is shipped by the driver; the capability stays unadvertised.

### macOS: the host asks, the driver never does

The driver runs under this application (a utility process of the app, not a disclaimed one), so the
grants belong to this application. In embedded mode it deliberately does not prompt:

> Embedded mode: status reflects the HOST app's TCC grant. If a permission is missing, the host must
> request it — the driver will not prompt.

`computer-use-permissions.ts` owns that request. It is lazy — triggered the first time a session
takes the desktop, never at app launch — and at most once per process, so a person who dismissed the
dialog does not meet it again every conversation. It follows the only order a person can complete:

1. **Accessibility** via `systemPreferences.isTrustedAccessibilityClient(true)`, then polls (bounded
   to two minutes) because the TCC API has no completion callback.
2. **Screen Recording** only after Accessibility settles. Asking both at once puts two system
   dialogs in front of a person who can only answer one.

Until the grants land, `status` still works and names what is missing:

```
❌ Screen Recording: NOT granted.
macOS: grant Screen Recording (System Settings › Privacy & Security › Screen Recording) to capture
windows. Element actions work without it.
```

**Element actions need only Accessibility.** Screen Recording is required for `screenshot` (and the
driver's window title, which comes from `CGWindowName`). That is why the guidance says element work
continues while capture does not.

Structured as: the driver ships *accessibility first, coordinates last*. Prefer `click`/`invoke`
over `click-at`: the former does not take the pointer and cannot land on the wrong widget if the
layout shifts.

## Where the pieces are

| file | role |
| --- | --- |
| `packages/shared/src/agent/computer-pane.ts` | primitives a device must provide |
| `packages/shared/src/agent/computer-commands.ts` | the command language and its rendering |
| `packages/shared/src/agent/device-tools.ts` | the `computer` branch of `device_tool` |
| `packages/session-tools-core/src/tool-defs.ts` | schema (the model's view) |
| `packages/server-core/src/sessions/SessionManager.ts` | capability bits, session-scoped fns |
| `apps/electron/src/main/computer-use-manager.ts` | lease, driver resolution, normalization |
| `apps/electron/src/main/computer-use-process-driver.ts` | host-side proxy for the driver's utility process (timeout, kill, restart) |
| `apps/electron/src/main/computer-use-worker.ts` | the utility process that actually calls the driver |
| `apps/electron/src/main/computer-use-permissions.ts` | macOS TCC grants and the one place that asks for them |

## Verified against a live driver (Windows, 0.28.1 / contract 0.8.0)

Probed with `bun scripts/probe-computer-use-round.ts`; these are the calls that actually work, and
what the manager uses:

| step | real answer |
| --- | --- |
| `CuaDriver.create({})` | `metadata() → { driverVersion: 0.28.1, contractVersion: 0.8.0, embedded: true }`, `isAvailable() → true` |
| `listWindows({})` | 22 windows: `{ windowId: "4197322", pid, appName, title, bounds, isOnScreen, minimized, zIndex }` |
| `getWindowState({ pid, windowId: BigInt, includeAccessibilityTree: true, maxElements })` | `{ snapshotId: "s00000001", elements: [{ elementToken: "s00000001:12", role, label, actions: ["invoke"], depth, frame }], degraded, truncationReason }` |
| `getWindowState(..., includeScreenshot: true)` | `images[0].dataBase64` + `screenshotWidth/Height/MimeType` |
| `callTool('click', { pid, window_id, element_token })` | ✅ verified: clicking Settings' nav item "系统" changed the tree 61 → 92 elements, then "主页" restored it. The reply is `{"delivery":{"mode":"background"},"effect":"unverifiable","route":"synthetic_events"}` — **no `role`, no `label`, no `delivered`** |
| `ToolResult` fields | `text, images, structuredJson, isError, errorCode, action, verification, degraded, rawJson` — the envelope has **no business fields**; `action` is the typed twin of the structured verdict, with ordinals (`{effect: 2}` = `unverifiable`, `{delivery:{mode: 0}}` = `background`) |
| `callTool(name, argumentsJson)` | **two positional strings**, second is JSON — `{name, arguments}` is rejected with `InvalidArguments` |
| `callTool('set_value', { pid, window_id, element_token, value })` | ✅ verified: the field's `value` changes in the next snapshot |
| `callTool('type_text', { …, element_token, text })` | ✅ verified **with** `element_token`; without it the text goes to the focused control and goes nowhere here |
| `callTool('check_permissions', {})` | the machine's own words: integrity level, `UIA accessibility: available`, `PostMessage injection: available` |
| `callTool('get_desktop_state', {})` | **fails on a locked/remote desktop**: `Desktop screenshot failed: … (0x80070006)` — used as the injected-input probe |
| `callTool('press_key', …)` | reports `ok` and changes nothing in such a session — so it is **gated**, not trusted |
| `startSession({})` / `endSession({ session })` | lease; a second session is refused with `CUA_DESKTOP_BUSY` |
| `callTool('verify_state', { pid, window_id, expect: [...] })` | **window predicates are deterministic**, element predicates are not (see below). Returns `{status: satisfied\|unsatisfied\|unknown, predicates: [{index, status, observed_json, unknown_reason}]}` |

`verify_state` measured on a live Windows desktop (29 windows, 2026-10-29):

| predicate | verdict | cost |
| --- | --- | --- |
| `window.exists: true` | **satisfied**, `observed_json` carries the real bounds | ~350 ms |
| `window.bounds` that cannot match | **unsatisfied**, with the real bounds attached | ~380 ms |
| `element.exists` with a label that is not there | `unknown` / `untrusted_source` | ~680 ms |
| `element.exists` with `role: Button` (two matches) | `unknown` / `untrusted_source` | ~240 ms |
| `element.exists` on a Notepad++ document | `unknown` / `observation_unavailable` | ~320 ms |

Element predicates answer `unknown` because the walk reports `elements_complete: false` and the
driver's own contract says absence cannot be proven — so **"did my `type`/`set-value` land?" is the
one question `verify_state` cannot answer on this platform**, and it must not be run after every
action. Window predicates are worth their cost when a step turns on one: a window still being
there, and at those bounds.

Two traps in the answer: `envelope.verification.elapsedMs` / `.samples` are **BigInt** (any
`JSON.stringify` of it throws) and `.status` is an **ordinal**. Read the structured half instead —
`{"status":"satisfied","predicates":[{"observed_json":"…"}]}`. The manager therefore does not carry
`verification` at all; when a caller needs a deterministic post-condition, it reads the window
again.

**The confirmation that does work is `snapshot --query`.** Measured on the same desktop: a
196-element tree read with `query: "设置"` answers **1 element in 215 ms** (a full read is 228 ms —
the walk happens either way), and the element comes back with its `value`. Two consequences:

- Cost is in **bytes shown to the model**, not in time — 1 line instead of 196.
- A query read mints a **new snapshot** (`s00000001` → `s00000002`), so every token from the previous
  read is stale. It cannot be run silently after each action; it is a step the caller chooses, and
  afterwards it uses the tokens that read just printed.

The second session refusal was observed: `CUA_DESKTOP_BUSY: Another session is driving this
desktop right now.`, and `release()` clears the lease.

### Foreground delivery needs a real foreground window

On the machine this was verified on (an RDP session) the driver answered:

```
foreground_unavailable: Windows did not confirm exact target HWND … (actual foreground HWND 0x0).
Windows refused the foreground change … no input was sent.
```

`HWND 0x0` plus `getSessionState().desktopUnlocked === false` means there is no interactive desktop
in front: **accessibility actions work, injected input does not.** The same machine should accept
foreground input from a normal console session.

Practical consequence for the agent: prefer `set-value` for fields and `type --element` for text
entry, because both are delivered through accessibility and never need the pointer.

**Measured the hard way, on this very machine: a window with no accessible tree is not safe to type
into.** Notepad++ shows no `Edit` element (Scintilla), so a `snapshot` finds nothing to aim at — but
`type --window <id>` still went through, and `press_key` with `ctrl+a` arrived as a literal `a`
rather than a selection. The result was 17 stray characters appended to a line of a real document,
and one `Ctrl+Z` did **not** undo it. The rule that follows is not "be careful": it is

> no `Edit`/`Document` element in the tree → do not type, do not press keys. Read the window with
> `screenshot`, say what you see, and ask.

Typing into a window you could not read is the one operation whose failure is silent, lands in
someone's file, and cannot be undone by the same mechanism that caused it.

Because `press_key` reported success while doing nothing, the manager **probes once per session**
(`get_desktop_state`) and gates the injected verbs on the answer:

| verb | when injected input is unavailable |
| --- | --- |
| `key` / `click-at` | refused with `This session cannot accept injected input …` |
| `type` without `--element` | refused with the same message |
| `click` / `invoke` / `set-value` / `type --element` | unaffected — accessibility only |

`status` reports the same flag, so an agent can plan instead of guessing:

```
driver 0.28.1 · contract 0.8.0
windows 22
desktop capture: unavailable: Desktop screenshot failed: 句柄无效。 (0x80070006)
injected input: unavailable (use element actions)
  UIA accessibility: available (no special permission needed)
  PostMessage injection: available
```

(A note for version 0.28.1: `metadata()` reports the package's `0.28.1 / contract 0.8.0`, while
`health_report` calls the same binary `cua-driver 0.37.0`. Treat `metadata()` as the contract you
coded against.)

## Verified against a live driver (macOS 15.6.1 arm64, 0.28.1 / contract 0.8.0)

Probed with `probe-computer-use-round.ts`, `probe-computer-use-status.ts`, `probe-computer-use-shot.ts`,
and a TextEdit round through `ComputerUseManager` (launch → snapshot → type → set-value → key).

| step | real answer |
| --- | --- |
| `CuaDriver.create({})` | `isAvailable() → true`, `metadata() → 0.28.1 / 0.8.0` |
| `listWindows({})` | 78 records on a busy desktop → **29 app windows** after filtering. `windowId`/`zIndex` are **BigInt**, `appName` is localized (`文本编辑`), `title` is **empty without Screen Recording**, `bounds` are screen points, plus `isOnScreen`, `onCurrentSpace` |
| `getWindowState({ pid, windowId: BigInt, includeAccessibilityTree: true })` | `{ snapshotId: "s00000001", elements: [{ elementToken: "s00000001:1", role: "AXTextArea", label, value, actions: ["AXShowMenu"], frame }] }` |
| `callTool('click', { …, element_token })` | ✅ `press` performs `AXPress`, `delivered=background`, `effect=unverifiable`. The token is **stale after the next snapshot** (`stale_element_token`) — re-read before every action |
| `callTool('type_text', { …, element_token, text })` | ✅ TextEdit's `AXTextArea.value` became `craftprobe123` |
| `callTool('set_value', { …, element_token, value })` | ✅ the same field became `setbycraft` |
| `callTool('press_key', { key: 'a', modifiers: ['cmd'] })` | ✅ accepted; a following focused insert replaced the selection (`abc` → `Z`) |
| `callTool('get_desktop_state', {})` | ✅ `2880×1800` pixels for a `1440×900` point screen (`scale_factor: 2.0`) — **desktop** capture works without Screen Recording |
| `getWindowState(…, includeScreenshot: true)` | ❌ without Screen Recording: `DriverError.Tool`, inner `No content produced (neither AX tree nor screenshot succeeded)`. The manager replaces that with the grant sentence |
| `set_agent_cursor_enabled` | ❌ `macOS agent cursor overlay is unavailable: this runtime owner has no certified AppKit main-thread host adapter …` → `status` says `agent cursor: unavailable` |
| `bring_to_front` | ✅ `Brought exact window … to the foreground`, `focused: true`, `frontmost_ordinary: true` |
| `launch_app` | ✅ launches **in the background**; `window_ready` may be `false` and the answer carries a `windows` array. The manager polls 10×150 ms, picks the real window (not the 1440×24 menu-bar strip) and fronts it |
| `start_session` / `end_session` | ✅ lease by label. Session state reports `desktop_unlocked: false` **even while AX actions and `press_key` work**, so it is not the injected-input gate on macOS |

What this means for the implementation:

- **There is no element-action call.** macOS advertises `AXPress` / `AXShowMenu` / `AXRaise`;
  `snapshot` normalizes these to `press` / `show_menu` / `raise`, and actions the driver cannot
  perform (`AXScrollToVisible`) are left out. `click` performs the default (`AXPress` / UIA
  Invoke), `show_menu` is served by `right_click`, `AXRaise` by `bring_to_front`. Passing an
  `action` argument to `click` looks like it works and does not: the field is not in the schema
  (the driver calls it "Swift-only … not supported yet") and unknown arguments are dropped in
  silence, so the click happens and the named action does not.
- **A verdict rides along, and it is worth reading.** `effect` is `confirmed` / `partial` /
  `unverifiable` / `suspected_noop` / `refused`. `unverifiable` is the **normal** answer for a
  background click (a posted message leaves nothing to observe), so it is reported as a plain
  `Done` with `effect=unverifiable` attached; `suspected_noop` and `refused` change the sentence,
  because the agent would otherwise move on believing the field was filled.
- **Titles are a permission, not a property.** Without Screen Recording, every window is
  `(no title)`; identity comes from `appName` + `w<id>`. A snapshot still names the window from its
  `AXWindow` label.
- **Static text can be missing from `elements`.** Calculator renders its display in `treeMarkdown`
  but not in the structured array, so a screenshot (and therefore Screen Recording) is how an agent
  reads displayed values there.
- **`windows` is filtered.** Menu-bar strips (`1440×24`) and system surfaces
  (`CursorUIViewService`, 54×54) are not app windows; listing them buried the 29 real ones.
- **`key` uses macOS modifier names.** `cmd` / `option` are translated by the manager; `ctrl` stays
  `ctrl`. Named keys are lowercased (`Return` → `return`).

## Two levels, and both must be on

| level | where | what it grants | default |
| --- | --- | --- | --- |
| **machine** | Settings → Tools → *Desktop control* | this machine has a desktop the app may drive at all — the driver is loaded and the OS grants (Accessibility, Screen Recording on macOS) are asked for **at the moment the switch is flipped** | off |
| **connection** | Settings → Servers → the saved server → *Desktop* | that **one** server may drive it (`device_tool {tool:"computer"}`) | off |

The machine level is not an authorization for anyone in particular: it exists so the OS grants are
obtained ahead of time, while the person is looking at the switch, instead of on a server's first
call. Who may use it is the per-connection grant, and it is checked twice — once when the link
handshakes (an ungranted `computer` is not advertised), and again at the door (a server holding an
older capability list is refused).

A hub cannot widen either level from its side: both checks live in this process, re-read per call.

## Showing that the desktop is being driven

The lease has a visible half: while a session holds the desktop, the driver's **own cursor** is drawn
on screen (`set_agent_cursor_enabled`). It goes away when the lease is released, expires, or the
session runs `stop` — so "nothing is touching my machine" and "no cursor on screen" are the same
statement.

```
=== while holding the desktop ===
injected input: unavailable (use element actions)
agent cursor: on
```

Measured: the enable/disable calls report `ok` and the flag tracks the lease. On a live desktop
`status` reports `desktop capture: available` and `injected input: available`, where a remote/locked
session reports both unavailable — so `status` alone tells you which kind of session you are in.

**On macOS the driver's cursor is not drawable from an embedded host** — it answers `macOS agent
cursor overlay is unavailable: this runtime owner has no certified AppKit main-thread host adapter`.
`status` therefore reports `agent cursor: unavailable`, not `on`; the state only moves to `on` after
the driver accepted the call. The app-level pill below is what a person sees there.

The app-level pill is built and verified in a running Electron window: a frameless, always-on-top
(`screen-saver` level) window at the top centre of the display the pointer is on when the lease
starts. What it draws is a compact **156×34** badge ("Craft 操作中") that expands on hover to
**384×56**, showing "Craft 正在操作这台电脑 / AI 正在控制鼠标与键盘" and a 停止 button that calls
`ComputerUseManager.release()`. The window is `172×50` collapsed and `400×72` expanded (8 px of
shadow room around the badge), it is **not click-through**, and the badge can be **dragged** anywhere
on screen — the window grows and shrinks with it instead of keeping a large invisible hit area. The
position is temporary: it is not saved, and the next lease starts at the top of the display under
the pointer. It is created on lease start and **destroyed** on lease end — never hidden, so a stale
pill cannot claim a desktop nobody is driving.

Still missing, in order of value:

- **An app-level indicator** (tray icon state, menu-bar item, or a small floating badge) for when the
  agent cursor is off-screen, on another monitor, or the window is covered. The driver's cursor is
  the *in-context* hint; it is not a substitute for a persistent one.
- **Per-action approval** — gated by mode and capability today, not by a per-click prompt.

## Not done yet

- **`scroll` / `drag` / `double_click` / `right_click` are wired but unverified.** Element click,
  set-value and element-targeted typing are proven; the remaining verbs need a surface whose change
  is observable.
- **`press_key` delivered nothing on an RDP session** (no foreground window). It is wired correctly —
  the driver refused, and said why — but a real console session is where it must be confirmed.
- **The enum module is carried on `globalThis`.** Records need `ActionTarget` / `ClickPosition` /
  `InputDeliveryMode` from the module namespace; `loadDefaultCuaDriver` parks the namespace on
  `globalThis.__craftCuaEnums`. Works, but passing it into the manager explicitly would be cleaner.
- **A preview window** (the “this desktop is being driven” surface) is not built. Until it is, the
  only signals are the lease and the reply text.
- **Remote devices.** Only the local device can serve `computer` today: `getComputerFns` requires the
  device to advertise the capability, and only the local link does. A `RemoteComputerPaneManager`
  mirroring `RemoteBrowserPaneManager` is the follow-up.
- **Per-action approval.** Gated by mode and capability, not by a per-click prompt.
- **Lock screen / login window.** Out of scope by design: crossing it needs a privileged helper, not
  the user-session driver — see “Lock screen and the login window”.
- **Linux.** Unverified and unavailable: no platform package is published for 0.28.1.
- **macOS driver cursor.** The embedded host cannot draw it; the pill is the visible signal instead.
  A GUI private worker or standalone service would restore the in-context cursor.
