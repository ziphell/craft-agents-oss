# Browser Tools

Use `browser_tool` to control built-in browser windows (Chromium) inside Craft Agents.

> **Quick start:** Run `browser_tool --help` to see all available commands and usage examples.

## Browser usage paths

1. **In-session tool surface:** `browser_tool` for this server's own browser; `device_tool` with `{"device":"<id>","tool":"browser","args":{"command":"…"}}` for a **named** device's browser, over the same command line and the same rules below. `{"tool":"devices"}` says which devices are usable right now and whether each allows `browser`. On a server with no browser of its own (headless), `browser_tool` is unavailable and the device door is the only one.
2. **Secondary helper CLI:** `bun run browser-tool --help` for `browser_tool` command templates (`bun run browser-tool template navigate`), and `bun run browser-tool parse-url <url>` for safe URL diagnostics outside agent turns

Windows, tabs and profiles belong to the machine that runs the command: a tab opened through one door does not exist through the other. Keyboard shortcuts follow that machine's platform too — `paste` on a macOS device is Cmd+V even when the server runs on Windows.

---

## Browser as an Alternative to Source Setup

Use browser workflows when creating a source would add unnecessary overhead for the current task.

**Good fit for browser-first:**
- One-off tasks that don’t need reusable integration
- UI-only workflows where API/MCP coverage is poor
- Fragile source setup/auth cases where user needs results now

**Still prefer sources when:**
- Work is repeatable and automation/reporting is needed
- Team-wide reuse and stable tooling matter

---

## Core workflow

There is one browser window per **workspace and browser profile**. A command with no `--profile <name-or-id>` works in the profile this conversation is set to — its own pick, then its project's default, then the workspace default, then the built-in **Default** — and does not fall back to Default while another one is selected. Never in the profile of the tab it is on, either. That is how **one conversation drives two profiles at once**: name a profile on the commands meant for it, and the unnamed ones stay in the conversation's profile. `profiles` lists the names and ids; an unknown name is refused rather than falling back to Default. The profile is fixed for the turn when the turn starts: a settings change mid-turn applies from the next turn, and if that profile is deleted mid-turn, unnamed commands are refused — name another one with `--profile`, or retry next turn.

Recommended flow:
1. `navigate <url>` — go there in your tab; with none it gives you one (that profile's window is created if it is not up, and the tab it was born with becomes yours — a window that has been shown gets a new tab behind the person's)
2. `snapshot` — inspect accessible elements and get refs (`@e1`, `@e2`, ...)
3. `find <query>` — quickly narrow to matching refs by keyword
4. `click` / `fill` / `select` — interact using refs
5. `screenshot --annotated` (or `screenshot-region`) — visual verification when needed

---

## `browser_tool` command examples

```text
browser_tool({ command: "--help" })
browser_tool({ command: "tab-new https://example.com" })
browser_tool({ command: "profiles" })
browser_tool({ command: "navigate https://app.example.com --profile Work" })
browser_tool({ command: "snapshot --profile Work --tab tab-2" })
browser_tool({ command: "navigate https://example.com" })
browser_tool({ command: "snapshot" })
browser_tool({ command: "read --save notes/my-page.md" })
browser_tool({ command: "read --save notes/my-page.md --images" })
browser_tool({ command: "find login button" })
browser_tool({ command: "click @e12" })
browser_tool({ command: "click-at 350 200" })
browser_tool({ command: "drag 100 200 300 400" })
browser_tool({ command: "fill @e5 user@example.com" })
browser_tool({ command: "type Hello World" })
browser_tool({ command: "select @e3 optionValue" })
browser_tool({ command: "select @e75 CNAME --assert-text Target --timeout 3000" })
browser_tool({ command: "upload @e3 /absolute/path/to/file.pdf" })
browser_tool({ command: "set-clipboard Name\tAge\nAlice\t30" })
browser_tool({ command: "get-clipboard" })
browser_tool({ command: "paste Name\tAge\nAlice\t30" })
browser_tool({ command: "scroll down 800" })
browser_tool({ command: "reload" })
browser_tool({ command: "evaluate document.title" })
browser_tool({ command: "evaluate --file scripts/probe.js" })
browser_tool({ command: "console 50 warn" })
browser_tool({ command: "screenshot" })
browser_tool({ command: "screenshot --annotated" })
browser_tool({ command: "screenshot-region --ref @e12 --padding 8" })
browser_tool({ command: "viewport-resize 1280 720" })
browser_tool({ command: "network 50 failed" })
browser_tool({ command: "wait network-idle 8000" })
browser_tool({ command: "key Enter" })
browser_tool({ command: "downloads wait 15000" })
browser_tool({ command: "tabs" })
browser_tool({ command: "snapshot --tab tab-2" })
browser_tool({ command: "tab-new https://example.com" })
browser_tool({ command: "tab-show tab-2" })
browser_tool({ command: "tab-close tab-2" })
browser_tool({ command: "record-start --tab tab-2 --ttl 30s" })
browser_tool({ command: "record-stop --tab tab-2" })
```

The wrapper validates commands and returns actionable errors when arguments are missing or invalid.

It also returns rich execution feedback for most commands, including before/after state where available (scroll positions, active element, URL/title transitions, resize clamping, request/error summaries, and window state/visibility details).

You can batch commands with semicolons, for example:
`fill @e1 user@example.com; fill @e2 password123; click @e3`

Batches run left-to-right and stop automatically after navigation commands (`navigate`, `click`, `back`, `forward`, `reload`) so refs don’t go stale silently.

### Quoting and escaping

`browser_tool` supports quoted arguments:
- Double quotes: `fill @e5 "Hello world"`
- Single quotes: `wait text 'welcome back' 5000`

Semicolons inside quotes are treated as literal text (not batch separators):
- `fill @e1 "a;b;c"; click @e2`
- `screenshot-region --selector "div[data-x='a;b']" --padding 8`

Use backslash escaping when needed:
- `\;` for a literal semicolon outside quotes
- `\"` for a literal `"` inside double-quoted text

---

## Key commands

A window is opened by opening a tab: `navigate <url>` takes a tab of the conversation's own if it has none, creating that profile's window if it is not up yet; `tab-new <url>` adds one more page in a tab of its own. Both name the tab they used in the reply (`Tab: <id>`), so a tab that was just created does not need a `tabs` call to be found. A window nobody has seen yet gives its birth tab to the first `navigate` (or `tab-new`), so it comes up with one tab rather than an empty one beside the page. There is no separate "open the browser" command — a window with nobody's tab in it is not a state a conversation asks for.

### `snapshot`
Returns an accessibility tree with refs and element metadata.

### `read [--save <path>] [--images]`
Read the page currently loaded in the tab as an **article**: markdown plus the facts the page states about itself (title, source url, author, published, description, site, language, word count). Extraction is [Defuddle](https://github.com/kepano/defuddle)'s, run over the HTML the window already rendered — so a page behind a login, or one a script built after load, is read the way the person sees it (an HTTP fetch would get the empty shell instead).

- `read` — the note comes back in the reply (capped at 40k chars; the cap is stated when it hits).
- `read --save <path>` — the note is written to that file and only a summary comes back. A relative path counts from the conversation's own folder. Use it when the page is worth keeping or will be processed again later; a one-off read needs no file. The saved note is an ordinary workspace file — `Read`/`Edit` work on it, and its frontmatter and body can be handled separately.
- `read --save <path> --images` — also keeps the article's images beside the note. This is opt-in: without it, `--save` writes the note alone, because a page can reference a whole gallery and keeping its text does not imply downloading its media.

**With `--images`, its images are kept too.** Every image the article references is brought down and written into `<note>.assets/` beside the note (`page.md` → `page.assets/`, so the folder says which file it belongs to). The note's links are rewritten to those relative paths, which is how a picture beside a document is resolved and drawn. Two doors, tried in this order. First **the page's own `fetch`** — the request the page itself would make, with its referrer and its origin, which some hosts require of an image. The browser will not let script *read* a cross-origin response that carries no CORS header, though, and an image a page may **display** is exactly the kind it may not **read** — so a failure there falls through to **the window's own session**: the network stack behind the window, carrying that session's cookies and not subject to the page's CORS. That is how an image on a host that allows no cross-origin read still comes down. An image the page itself can read costs one request; only one it cannot read reaches the second door. Names are readable and stable: the stem comes from the url, then a short content hash, so re-capturing an unchanged image lands on the same name instead of accumulating copies, and two different `photo.jpg`s do not collide. A capture only ever **writes**: an image that changed, or that the page no longer carries, leaves its earlier file behind rather than being pruned — the folder is the person's, and nothing here deletes from it. An image that could not be fetched at all **keeps its remote url** and the reply says how many were kept and why the rest were not (`Images left as links (2): HTTP 403, over 8 MB`) — a working link is not improved by becoming a hole. Ceilings: 100 images, 8 MB each, 100 MB in total, after which the rest stay as links. Images arrive from Defuddle already made absolute (root-relative, `../`, protocol-relative all resolved against the page), lazy-load placeholders already replaced by the real `data-src`, and `srcset` already narrowed to its largest candidate. Plain `read` writes nothing and downloads nothing; `--save` without `--images` writes only the note and says how many images were left as links.

The note is YAML frontmatter followed by the body:

```markdown
---
title: …
source: https://…
author: …
published: …
created: 2026-10-07
description: …
site: …
language: en
wordCount: 1234
tags: clippings
---

…article as markdown…
```

`read` never navigates. It does wait for a document that is still arriving (at most 5s), so a read issued right after a click or `reload` describes the new document rather than the one it replaced; if the load outlasts the wait, the reply carries `Status: still loading — this is the document that was on screen when the read started.` `wait network-idle` is still the tool for a page whose **content** is built after load (the document has settled, the app has not). A tab showing the built-in error page is not read at all — the failure is reported instead (see "Navigation lifecycle" below). Known gap: content inside shadow roots is not part of the page's `outerHTML`, so web-component-heavy pages come back thin.

### `find <query>`
Performs keyword search over the snapshot accessibility nodes (`role`, `name`, `value`, `description`) and returns matching refs.

### `click <ref> [waitFor] [timeoutMs]`
Click an element ref from `snapshot`. Optional wait modes: `none`, `navigation`, `network-idle`.

### `click-at <x> <y>`
Click at raw pixel coordinates. Use this for **canvas-based UIs** (e.g., Google Sheets cells, map elements, chart data points) where `snapshot` can't produce element refs. Get coordinates from `screenshot` or `screenshot-region`.

### `drag <x1> <y1> <x2> <y2>`
Drag from pixel coordinates (x1, y1) to (x2, y2). Performs mousedown, interpolated mousemove events, and mouseup. Use this for:
- Moving charts or objects in canvas-based UIs (e.g., Google Sheets charts)
- Reordering items via drag-and-drop
- Resizing elements by dragging handles
- Drawing or selecting regions

Get coordinates from `screenshot` or `screenshot --annotated`.

### `fill <ref> <value>` / `select <ref> <value> [--assert-text <text>] [--assert-value <value>] [--timeout <ms>]`
Fill text inputs or select dropdown values. Requires an element ref from `snapshot`.

For modern React/portal combobox UIs, `select` now performs additional verification and may return a warning when interaction succeeds but form state does not appear to mutate.

Useful flags:
- `--assert-text <text>`: verify downstream UI mutation (for example field label changes to `Target`)
- `--assert-value <value>`: verify selected control reflects expected value
- `--timeout <ms>`: verification timeout (default 2000ms)

### `upload <ref> <path> [path2...]`
Attach local file(s) to a file input (`<input type="file">`) using a ref from `snapshot`.

Notes:
- Use absolute file paths; a relative one counts from the conversation's own folder.
- Multiple files are supported: `upload @e3 /path/a.pdf /path/b.jpg`
- Files must exist and pass safety validation (sensitive paths are blocked).

### `type <text>`
Type text character-by-character into the **currently focused element** without needing a ref. Use this when:
- The target is a canvas-based input (no DOM ref available)
- You've already focused an element via `click` or `click-at`
- The application uses a custom input mechanism

Difference from `fill`: `fill` focuses a ref and replaces its value. `type` sends keystrokes to whatever is currently focused.

### `set-clipboard <text>` / `get-clipboard`
Read or write the page clipboard programmatically.
- `set-clipboard` writes text and interprets common escape sequences:
  - `\t` → tab
  - `\n` → newline
  - `\r` → carriage return
  - `\\` → literal backslash
- Unknown escapes are preserved literally (example: `\\x` stays `\\x`)
- `get-clipboard` reads the current clipboard text content as raw text (tabs/newlines are returned as actual characters)
- **A Windows path is not a string with escapes.** `--out "C:\temp\shot.png"` is taken literally — read
  as escapes, `\t` would be a tab and `\n` a newline, so the path would be replaced characters rather
  than a path, and the command would fail much later with "no such file or directory" naming a string
  nobody typed. Drive-letter (`C:\…`) and UNC (`\\server\…`) forms are exempt from escape decoding;
  ordinary text arguments still decode.

### `paste <text>`
Convenience command: writes text to clipboard then triggers Ctrl+V (or Cmd+V on Mac). Equivalent to `set-clipboard <text>` followed by `key v meta`/`key v control`. Escape handling is identical to `set-clipboard`, which makes TSV-style bulk data entry reliable.

### `screenshot` / `screenshot --annotated` / `screenshot-region ...`
Capture full-window or targeted screenshots. `--annotated` overlays `@eN` labels on interactive elements for easier ref debugging.

`--out <dir|file>` writes the shot to disk and answers with its path **instead of** the image — the
same rule `computer_tool` and `recording_tool frames` follow. A directory receives the next
`screenshot-0001.png`; a file path is written exactly there (extension corrected to the real format);
a relative path counts from the conversation's own folder. Use it when the picture is for a file (or for measuring
pixels — the attached image may be scaled, the file is not), and drop it when you want to look.

Every shot reports its own size (`Image: <w>x<h> CSS px`). Those are **CSS pixels** — the same units `click-at` and `drag` take.

**A large shot may be scaled before the model sees it**, which makes coordinates read off it inaccurate. If a coordinate seems off, shrink the shot (`viewport-resize`, or a `screenshot-region`) and take it again.

A `--selector`/`--ref` region contains **only pixels the page has painted**, and it is all or nothing:
if the region is bigger than that — measured: a 1440×900 element in a 900-wide viewport — the shot
**fails**, and the error carries the numbers plus the size to give the tab (`viewport-resize <w> <h>`,
then shoot again; resizing reflows the page, which is the caller's explicit decision). `--force`
returns the incomplete image instead, labelled with what was missing. Nothing a region shot does
resizes, zooms or scrolls the page. Content the page never rendered (off-screen virtualised lists,
lazy images) has no pixels either way.

### `pdf --out <dir|file> [--landscape] [--ranges <pages>]`
Print the tab to a PDF document. This is **not** a screenshot: the page is laid out for paper
(`@page` is respected when the page declares one, otherwise A4), so it covers content the viewport
never showed, and page breaks fall where the document's own CSS says.

`--out` is required, and it is the whole answer: the reply names the file (`Printed: <path>`,
with its size) and nothing is attached, because a PDF cannot be shown as a picture. A directory
receives `page-0001.pdf`; a file path is written exactly there, and a relative path counts from the
conversation's own folder. Use `--ranges 1-3` for a subset and
`--landscape` for wide content. Backgrounds are always printed: Chrome's default drops every colour
on the page, which is never what was meant.

**A background tab prints.** Measured on Electron 39.2.7: never-shown, visible, and
shown-then-hidden all answered in ~200 ms, while `Page.captureScreenshot` timed out after 4 s on the
two hidden states — printing asks the renderer to lay the document out and needs no surface. So
`pdf` is the one capture that works on a tab the person cannot see.

### `console`, `network`, `wait`, `downloads`
Debug runtime issues, requests, synchronization points, and download progress.

`downloads` lists what the **window for this profile** has fetched, oldest first. Not one tab's: a download is not the tab's, it keeps arriving if the window is closed while it runs, and a window opened later in the same workspace and profile is still told what happened. For the same reason `--tab` names nothing here. The output includes the resolved local `savePath` when available so you can reference the downloaded file directly.

### `pick [--timeout <ms>]`
Ask the user to click an element on the page. Blocks until they click, press `Escape`, or the timeout elapses (default 120s, min 1s).

Returns a **stable selector** resolved as `data-testid` → `id` → `:nth-of-type` path, plus the tag name, trimmed text, and viewport rect. Returns `Pick cancelled or timed out — no element was selected.` when nothing was chosen.

Use this instead of guessing a CSS selector when the target is easier to point at than to describe (browser-based design/prototyping work).

### `evaluate <expression>` / `evaluate --file <path>`
Run JavaScript in the page and return what it evaluated to: `evaluate document.title`.

- **`--file <path>` runs a script kept in a file instead of one spelled out in the command.** A relative path counts from the conversation's own folder (`evaluate --file probe.js`), `~/…` is expanded, and an absolute path is used as it is. Prefer it for anything longer than a one-line probe: the script is written once — with the Write tool — and the source never has to be produced a second time inside the command, nor re-escaped through the command string. The command says which file it ran and how many characters that was.
- **A probe, not persistence.** What `evaluate` runs is not registered for any future document, so a reload restores the page and the change is gone. Use `evaluate --file` to answer a question about the page, not to leave something behind.
- **The expression is taken exactly as typed** — it is source code, so the quotes inside it belong to the program and not to the command line. `evaluate document.title + ' | ' + location.href` runs that expression, quotes and all; so does `evaluate "document.title + ';' + location.href"`, whose one wrapping pair of quotes is the shell's and is taken off. Every other command reads its arguments with shell quoting (a value with spaces needs its quotes), which is the one difference worth remembering.
- Array mode (`["evaluate", "a(); b()"]`) still exists for what the command line cannot hold: an unquoted `;` splits a batch, so a script with statements in it is safest as an array. The result is rendered as JSON and truncated at 6000 characters, so return a summary rather than a whole document.
- **A script that throws is reported with the script.** The page's error reaches you without a message of its own, so the reply quotes the expression that actually ran — if it does not look like what you meant, that is the place to see why.

### `reload`
Reload the page this command acts on — your tab, or the one `--tab` names. The browser's own reload button: the page is fetched and rendered again from whatever its address serves now.

- **The command returns as soon as the reload is asked for; the next reader waits.** `read`, `snapshot`, `find` and `screenshot` wait for the new document to stop loading (at most 5s) and say so when it does not, so reading right after a reload no longer answers with the old page. That covers the *document*; a page whose content is built after load still needs `wait network-idle 8000` (or `wait <selector|text|url> <value> <ms>`). Take a fresh `snapshot` either way — every `@eN` ref from before is stale, which is also why a batch stops here.
- A reload drops anything `evaluate` ran, because none of it was registered for the next document.

### `viewport-resize <width> <height>`
Set the **viewport of the tab this command acts on** — your own tab, or the one `--tab` names. The reply is that tab's real viewport, after the view floors (320×240) and the platform's own minimums have been applied.

- **The window follows only when that tab is the one on screen.** There a tab's viewport *is* the window's page area, so the only way to give it a size is to size the window: it grows by the chrome the person keeps (the address bar, the tab rail, the panel's gutter) and they see it change.
- **A tab behind the person keeps its size to itself.** It lives in the window's parking window — a window kept off every display, which nobody can see and which takes exactly the size of the views in it — so only its own view is resized and the person's window is left alone. That is what lets you set a deterministic viewport for your own work without moving what they are reading. That tab comes forward at the **window's** size later, like every parked tab, so the size you set here is for the work you do behind them.
- The OS window minimum (700×500 on this platform) can make the page area smaller than you asked for when the tab is on screen; the reply says what it actually became.

### `record-start --tab <id> --ttl <dur> [--wait]` / `record-stop --tab <id>`
Record one tab as a video, then read it with `recording_tool` (`probe` for its length, `frames` to pull
the pictures out) and `call_llm`.

- `record-start` records the **named** tab for at most `<dur>` (e.g. `30s`, `1m`; the ceiling is 10 minutes). The tab is required: nothing is recorded by default, and the recording stays on that tab even if you move to another one. Without `--wait` the reply comes back as soon as recording starts; with it, the reply is the finished recording.
- `record-stop` ends a recording early. Its tab is required too — a stop that guessed would land on a different recording.
- The file is written to the conversation's `records/` folder. Recording is not bound to a turn: it ends when its time is up, when the tab or its window goes away, or when you stop it. Recording two tabs at once is ordinary.

### The window is shared: one per workspace and profile
There is exactly **one browser window per workspace and browser profile** — one per profile in use — and every conversation working in that profile, and you, work in it, whatever the task is. What used to be "my window" is now a **tab** in that window, which is why `tabs` exists and why nothing here is scoped to one conversation any more. Which profile a conversation works in is its own pick, then its project's default, then its workspace's default, then the built-in `default` profile — that is what the composer and the top-bar badge show, what the prompt names, and where its commands land when they name no profile. A profile is a Chromium profile — its own cookies and logins — and the built-in `default` one is where every login lived before profiles existed.

- **A window belongs to its workspace, not to a conversation.** Nothing on the window names a conversation: who is working where is a fact about its **tabs** — `driven by:` (which conversation moved it last, a trace and not a claim) and `locked:` (who holds it right now). That is what lets a parent and the child sessions it spawned work in one window at the same time, each in a tab of its own (see "Sessions that share a window" below).
- **Workspaces stay apart.** Each has its own window; a session in one never sees or touches another's. That is the only boundary left, and it is the one that has to be.
- **A command can name the profile it works in.** `--profile <name-or-id>` binds one command to another profile's window; `navigate`/`tab-new` open that window when it is not up, while the other commands report that there is no window instead of opening one. `profiles` prints the names and ids. Without it a command works in the profile the conversation is set to — its own pick, then its project's default, then the workspace default, then `default` — and never in the profile its tab happens to be in. A tab id is unique inside one window, so two profiles can both have `tab-1` — `--profile` says which one `--tab` means. `tabs` lists every window with its profile, grouped; `tabs --profile Work` lists only that profile's.
- **Tabs opened by other conversations are in here, and `tabs` says whose.** That is the point of sharing, and it is also the boundary: each tab prints `belongs to: agent (<session>)`, `belongs to: the task <slug>'s node <node>` or `belongs to: a person`, and `driven by:` says who moved it last. Closing is limited to the tabs of **your task** — the ones you opened, the ones handed to you, and the ones opened from them (see below) — and working on another conversation's **work** is refused, so `--tab <id>` is a name, not a claim on somebody else's work. A tab that is **nobody's work** — a tab the person opened — is open to you whether or not another conversation works from it (`locked:` is the only thing that can keep you out, and only for a turn).
- **A tab's task is inherited.** A tab a link or popup opened belongs to whatever the tab it came from belongs to — not to whoever clicked (an agent's click and a person's look the same from here, so that question has no answer). A link on your task's tab therefore lands *in your task*: it is listed under the same section, and cleaning up your tabs closes it too. A tab opened from a tab nobody owns stays nobody's.
- **A tab belongs to a piece of work, not to a conversation.** When you are part of a Task (a Conductor DAG node), your tabs say which task and which **node** they are for, not which session opened them — a tab has to outlive the session that made it. The reward is that a node **re-run** after a FAIL verdict (repair spawns a *new* child session for the *same* node) finds its predecessor's tab still in reach: `tabs` lists it (`belongs to:` names your task and your node), and `--tab <id>` carries on in it — nothing hands it to you automatically, so **read `tabs` before opening a tab**: `tab-new` always adds one. A sibling node, and the next run of the same task, are still refused: one tab, one node.
- **The window itself is nobody's to close.** `tab-close <id>` closes **the tabs of your task** — a DAG's node tabs included, because the orchestrator that ran the task is who tidies it up — and closing the last tab takes the window with it: the window stays while there is work in it, because it is that profile's window for the whole workspace.

### Tabs in a window: `tabs`, `tab-new`, `tab-select`, `tab-show`, `tab-assign`, `tab-close`, `--tab <id>`
A browser **window** is a container and a **tab** is the thing in it, so several pages are looked at at once by being several tabs of one window rather than by being several windows. A tab carries its own address, title, console and theme colour.

- `tabs` — the tabs of every browser window this workspace has (one per profile), grouped by profile, each with what it is, whose task it is in and who is working on it. This is also how tab ids are discovered; two windows can both hold `tab-1`, so the profile names the one you mean. `tabs --profile <name>` lists one profile's window.
- `tab-new <url>` — add a tab to the window, **behind whatever the person is reading**, and load the url. It becomes the tab you work from, and the reply names it (`Tab: <id>`). A url is required: a tab exists to hold a page, and `navigate` is what takes a blank one for you. When the window has never been shown (this command opens it, or the turn's overlay did), it opens into the tab that window was born with (so a fresh window is one tab); a window the person has seen always gets one **more** tab, even if it is holding a blank one.
- `tab-select <id>` — make a tab **the one you work from**, and nothing else: no page action, and no move of the window (that is `tab-show`). It is the same act `--tab <id>` performs, said on its own.
- `tab-show <id>` — make a tab the one the window shows. This is the **only** command that changes which tab the window shows, and it does **not** raise the window: taking over the person's screen and focus is not an automatic action's to do, so the conversation's reply is what tells them to look (the app's browser strip is how they open it themselves). It also does **not** unlock the page — the overlay and hold stay, so the person can watch while you go on working there. Add `--handover` when they are meant to take over: that drops your overlay and hold, so the page is theirs to use until your next command takes it back (there is no separate `release`).
- `tab-assign <id> <session>` — hand one of **your own** tabs to a conversation you spawned (or one of the same task): it becomes that conversation's task and the tab it works from, and you stop working from it. It is how a parent gives each child session a tab of its own to work in, with the live page state kept (see "Sessions that share a window").
- `tab-close <id>` — close one tab **of your task**. Closing the last tab closes the window, and the output says which of the two happened.
- `--tab <id>` on **any command that acts on a tab** — name the tab it acts on, without moving the window. Naming a tab also makes it the tab you work from, so it is the same act as `tab-select <id>` attached to a command; a command that names none acts on the tab you have been working from (see "Where a command lands" below). `downloads` is the one that acts on none: it lists the window's, not a tab's.
- `navigate` with `--tab <id>`: if that tab was closed, the address is still attempted — in a new tab for this conversation — and the reply names it with `Tab:` and a `Note:` saying the old tab was closed.

**What `tabs` prints is in three kinds, and the difference matters:**

- **what the tab reports** — its real address, its title, whether a document is still loading, and — when the page failed — `failed:` plus the document actually on screen (`document:`). The address is where the tab was *sent*; `document:` is what the webContents *has*, and it is absent when the two agree. One producer: the tab. Nothing here can disagree with the document it describes.
- **whose task it is in** — `belongs to: agent (session-…)` for a conversation's own tab, `belongs to: the task <slug>'s node <node> (opened by <session>)` for a Task's DAG tab, or `belongs to: a person`. Written when the tab is created, or **inherited** from the tab it was opened from. This is the only way to tell your own tabs from everybody else's, and the reason it is printed separately: it is a statement about the work, not something measured.
- **who has been moving it** — `driven by: <session>` or `nobody right now`. A trace of use, not a claim: the conversation whose command reaches a tab has moved it, and the mark is dropped when that conversation stops working (its queue of turns empties, it is stopped, or it is deleted) or the tab changes hands. It says nothing about who the tab belongs to. `locked:` is the stronger state: the tab is held right now, so nobody else may touch it until that turn ends.

#### A thin page is not a blocked page

`navigate` and `snapshot` used to answer any sparse page — a handful of accessibility nodes, two controls or fewer — with `Security verification detected (unknown)`, drop the hold, and tell you to ask a person to complete a check. That was a false positive on every page that is mostly text, a canvas, or a single search field: an article with no links reads exactly like a challenge. The shape is now corroboration and never evidence on its own — a challenge is claimed from what the page *says* (`Just a moment…`, a document that asks you to verify you are human, a Cloudflare turnstile or challenge iframe, a `/cdn-cgi/challenge-platform/` address), and `snapshot` of a thin page gives you the tree with a line saying it is thin. A real challenge still stops the command and hands the page back to the person.

#### Navigation lifecycle: the address, the document, and the error page

Three URLs can be in play at once, and telling them apart is what makes a loading or failed tab safe to act on:

- **The address moves first.** `navigate <url>` records where the tab was sent at once; while the load is in flight `tabs` shows that address with `(loading)`, and the tab keeps showing the **previous** document until the new one commits. That is what makes Stop a real cancel: the address goes back to the document still on screen, rather than the tab jumping to somewhere it never was.
- **A commit makes the two agree.** When the new document commits, `document:` disappears because the address now describes what is on screen. A same-document navigation (a fragment) changes the address without a load.
- **A failure keeps the address and replaces the document.** A name that does not resolve, a connection refused, a timeout, or an HTTP 5xx answer leaves the tab describing the address that was asked for and reports `failed: <code> [(HTTP n)]`. What is shown in its place is the **built-in error page** — a page this app wrote, not the site's — so it is never reported as `document:`: it is a stand-in, and `failed:` is the fact worth having. `reload` on that page retries the failed address rather than re-rendering the news about it. A failed `navigate` says so in those words: the address it was given, the tab it landed in, and that asking again is the retry — a failure is not a dead tab, and opening a new one to get out of it solves nothing.
- **A crashed page is reported as a failure with a cause.** If the process drawing the tab ends — out of memory, killed, a Chromium crash — the tab says `crashed: the page's own process ended (<reason>, exit <n>)`, keeps the address it was on, and shows the same built-in error page. Every reader then refuses to describe it ("no page to read", with the reason) instead of answering with an empty document, and `reload` or `navigate` brings it back: the address was never the problem. `tabs` is how you find out — a tab you have been working from is where your next command goes, so a crash there has to be visible rather than silent.
- **`navigate` answers when the navigation it started has settled.** A load that was replaced by a newer one reports an abort that belongs to the *replaced* load, which once made `navigate` answer in a few milliseconds with the address the tab was already on — indistinguishable from a command that did nothing. It now waits for the load that survived, and says `Note: … still loading …` when it runs out of time rather than naming a page that is not there yet.
- **Readers wait, then report what they got.** `snapshot`, `read`, `find` and `screenshot` describe a document, so they wait for the tab to stop loading (at most 5s) and read what is actually there. If the wait runs out, the answer carries `Status: still loading — this is the document that was on screen when …` instead of pretending the page finished. On the built-in error page they do not read the stand-in at all: they fail with the same address, code and HTTP status, and `reload` (or another `navigate`) is the way to try again.

**Two questions, two rules.** *May I work here?* A tab is yours to work on when it is **the same piece of work** — your own conversation, or the same node of the same run of the same task (you opened it, it was handed to you with `tab-assign`, or it was opened from one of your tabs) — or when it is **nobody's work**: a tab the person opened, or a fresh one, which you may take over. That second answer includes a tab **another conversation works from**, because a cursor is not a claim: the tab belongs to the person, so whoever they are talking to works there — and nothing is taken from the other conversation by it, since each keeps its own tab to work from. What keeps two of you out of one tab *at the same moment* is the hold (below): a wait, not a wall. Everything else is another conversation's **work**, or another node's, and is refused — two conversations do not share each other's tabs, which is what keeps parallel sessions out of each other's way. *May I close it?* Anything **of your task**, whichever node of it opened it: the user's tabs, and another task's, are not yours to close however convenient it would be. The two answers are deliberately different widths — working in a tab is the precise question, and tidying up after a finished task is the loose one, because the nodes that opened those tabs have stopped by then.

**A tab can be held; the window cannot.** While a conversation is working on a tab — its overlay is up for that turn and that tab is the one it holds — **that tab is held**: a person cannot click or type into it, and another conversation's command that names it is refused with "it is held while session-… works on it, until that turn ends". Everything around it stays free, for the user and for other conversations alike: the tab rail, the address bar, the window's size, and every other tab — and **several conversations can hold their own tabs at the same time**, which is what makes parallel work possible. The hold names **one tab id** rather than being derived from wherever a command landed, which is what keeps it off the tab the person happens to be looking at; it is dropped when that tab is closed, and the person can drop it themselves — the lock mark in the rail is a button, and clicking it releases the overlay that holds the tab. So the lock in the rail is not the only way out, and a hold can end earlier than your turn: do not assume the tab is still yours between two commands. `tab-show <id> --handover` drops it too, as the explicit "you take it from here".

That is deliberately narrower than locking the window, which is what this used to do: one window is shared by every conversation in its profile, so holding *the window* held the user's own browsing and everybody else's tabs with it. Holding the tab you are actually working on costs nobody anything but a wait — and a command that would rather not wait can name another tab with `--tab <id>`.

### Sessions that share a window: parents, children, and `tab-assign`
A session spawned by another one (a Task's DAG node, or a session an agent delegated to with `spawn-session`) shares its parent's browser window — one per workspace and profile — because it **inherits the parent's browser profile** the same way it inherits the working directory, so its unnamed commands land in the same profile. It works in **a tab of its own**. Two rules make that work instead of interfering:

- **It does not take a tab of its own choosing.** No conversation adopts the tab in front of the person any more — one with no tab of its own is told to name one (`tab-select <id>`, or `--tab <id>` on the command at hand), and a child session has one more way in and one fewer guess to make: the conversation that spawned it hands one over with `tab-assign <tab-id> <child-session>`, or it opens one with `tab-new <url>`. (`navigate <url>` gives a session with no cursor a tab of its own — the window's birth tab only when this command is what creates the window, never a blank tab that was already there.) That is what a parent does before starting several nodes at once — one tab each, handed over before the node runs.
- **It does not move what the person sees.** `tab-show` on a child session makes the tab its own but leaves the window showing the person's tab, and the output says so. A child's work happens behind them; if the person should look at something, the parent brings it up.

`tab-assign` is a plain handover: the tab's **work** becomes the receiver's — its node, when the receiver is a DAG node's session — it becomes the tab the receiver works from, and the giver loses it — its cursor and its hold go with it, or the giver would keep working from a tab it just gave away. Only a tab that is **yours** can be handed on: you cannot pass along another conversation's work, a tab you already gave away is not yours to give again, and a tab the person opened is not yours to transfer at all — the conversation that should work there can name it itself (`tab-select <id>`), so its state stays where it is. The receiver must be a conversation you spawned or one of the same task, and a tab somebody else is holding is refused until that turn ends. Because the tab records the node rather than the session it was handed to, a node that gets re-run picks its tab back up (see "The window is shared").

**A click that wants its own window opens a tab.** `target="_blank"`, `window.open` and popups all become tabs of the same window, inserted right after the tab that asked, so nothing ever opens a bare Electron window with no toolbar. **Where it lands follows whether the tab is being driven.** While a tab is held by a conversation or is in the middle of one of its commands, a popup it opens stays **behind** — that work is the agent's, and the person is not watching it. When the person drives their own tab (no hold, no command in flight), ordinary browser behavior applies: a plain `target="_blank"` click comes to the front, and a `background-tab` request stays behind. A scripted `window.open` reads no keys at all, which is why the tab's driving state — not a modifier key — is what decides where its tab lands. Nothing here guesses *who* clicked: the tab's own state says whether it is being driven, and the person's clicks leave it false. Two more consequences worth knowing: such a tab has no `window.opener` (a popup waiting for a `postMessage` from the tab that opened it — Google's sign-in is the usual one — waits forever), and it cannot close itself (Chromium only lets scripts close windows that scripts opened), so it stays in the strip until you or the user closes it. `tabs` says which way a tab was asked for (`opened as: …`) when it was the browser that asked.

`--tab` is read off the command before the command parses its own arguments, so it never becomes part of an argument: `evaluate document.title --tab tab-2` evaluates `document.title`. A `--tab` with no id is refused rather than falling back to the tab on screen — running somewhere else is the one outcome a named target exists to prevent. `--profile` is read the same way, so `evaluate document.title --profile Work` runs in Work's window.

**Where a command lands is your tab, not the tab on screen.** A command that names no tab acts on the tab this conversation has been working from — its **cursor**, marked in `tabs` as `your tab: …`, and named in the summary as `cursorOf` (one tab may be worked from by several conversations, so the summary's field is a list and yours is the entry with your session in it). You get one by naming a tab (`--tab <id>` or `tab-select <id>`), by opening one (`tab-new <url>`), by being handed one (`tab-assign`), or — for the usual first command — by **`navigate <url>` taking one for you**.

**`navigate` is the one command that takes a tab rather than refusing**, because "go to this url" is the thing a conversation does first: with no tab of its own it gets one — a new tab behind the person's, or, when this command is what opens the window, the tab that window was born with. A blank tab that was **already** in the window is never taken, even if it is the only one: it may be the person's, and saying "work in theirs" is `--tab` / `tab-select`. It is also the **idempotent** entry: run it again and it acts in the same tab, where `tab-new <url>` adds a tab every time. So when the person already has the page open, `tabs` is how you find it, and `tab-select <id>` (or `--tab <id>` on the command itself) is how you say "work in theirs" — before that, `navigate` gives you one of your own.

**With no tab of your own, every other command says so** instead of picking one: `tabs` prints no `your tab` line for you and names the ways out, and the command is refused with the same ones. This is deliberate — the tab on screen belongs to the person and moves with their next click, so letting it answer *where does this command go* is exactly the silent retargeting this rule exists to remove. A conversation that has ever worked has a cursor; one whose tab is **closed** no longer has one, because a cursor is a fact written on a tab and it ends with the tab it was written on — that is the ordinary way to arrive at the state above, and `navigate`, `tab-select <id>` or `--tab <id>` is the way out.

The point of all of it is that **the person switching tabs cannot retarget your work**: what they look at is theirs to move, and it never decides where your commands land. The cursor survives your turn ending, so the next turn continues where this one worked; taking the tab the person is looking at is still allowed, but as an explicit act — a tab nobody owns is yours to name.

**Your work happens in the background, and the person's view is not yours to move.** Naming a tab with `--tab`, opening one with `tab-new <url>`, and every command that follows all leave the window showing whatever tab the person was on: a click, a screenshot and a console read land on *your* tab whether or not anybody is looking at it. The window is shared, so this is what makes it usable by both of you at once — the person reading another tab of it is not interrupted, and their tab-switching still cannot retarget you. Two things can change which tab the window shows: `tab-show <id>`, which is exactly the request (add `--handover` to drop your hold so they can use the page too; neither raises the window), and their **own** clicks — on a tab they took back, a `target="_blank"` link comes forward, as in any browser. A tab you are working in is held (they cannot click it without taking it back first), so any tab it opens — a link, or a scripted `window.open`, which reads no modifier keys — lands **behind**. Neither changes where your commands land.

Reading, switching and closing tabs do **not** open a window — a tab lives in a window, so a workspace with none has no tabs, and `tabs` says so instead of opening an empty one.

**In the app**, every window has a **tab rail** down its left edge: one row per tab (the one on screen is raised, a tab the agent opened is marked, a tab being worked on carries a **lock** — which is also the button that takes it back), a close button on each, and a `+` for a new tab. It is always there, including with a single tab — the `+` is how a person opens something themselves, and a window with one tab is exactly when they want a second one. The same tabs appear in the window's badge in the app's top bar, grouped under that window, for when the window itself is not in front.

### No window-level commands
There is nothing to focus, hide or close at the window level: `tab-show <id>` only chooses which tab the window shows, and `tab-close <id>` closes the tabs of your task (the last one takes the window with it). The window itself belongs to the workspace, is never closed by a conversation, and is **not raised by the agent** — the person opens it from the app's browser strip, so your reply is what tells them to. Handing the page over is `tab-show <id> --handover`; there is no separate `release`.

---

## Common validation errors

- `Missing command...` → pass a command string (try `--help`)
- `Unknown browser_tool command ...` → typo/unsupported verb; check help
- `...requires ...` → required argument is missing for that command
- `...must be numbers` → numeric argument parse failed

---

## Secondary helper: `browser-tool`

`bun run browser-tool` is a thin, deterministic helper for use outside agent turns:

- `bun run browser-tool --help` — usage and the commands it offers
- `bun run browser-tool list` / `template <command>` / `all-templates` — JSON templates for `browser_tool` commands (for example `bun run browser-tool template navigate`)
- `bun run browser-tool parse-url <url>` — safe URL debugging in Explore mode without running a generic interpreter snippet

```bash
bun run browser-tool parse-url https://example.com/path?q=1#hash
bun run browser-tool parse-url file:///Users/me/Desktop/report.html
```

Output is deterministic JSON (`href`, `protocol`, `host`, `hostname`, `pathname`, `search`, `hash`, `origin`, plus `basename` and `decodedPath` for `file://` URLs).

---

## Behavior notes

- Browser tools are allowed in **Explore/Safe mode** by default.
- A `file://` URL is a tab like any other: `navigate file:///…/cart.html` loads a local HTML file — the app's own **open in browser** button on an HTML preview does exactly this — and every other command works on it the same way. Reach for it when you want to *look at* a page you wrote rather than read its markup.
- Before first browser tool usage, the agent must read this guide (`~/.craft-agent/docs/browser-tools.md`).
- Closing browser UI via OS controls may hide the window; there is no agent command that closes it — close your tabs with `tab-close <id>` and the window goes with its last tab.

---

## Permissions in the browser window

The window's pages are driven by automation, so **nobody is there to answer a permission prompt** — a page that asked would wait forever. Every permission a page requests is therefore granted outright, with no prompt and no per-site memory: camera and microphone (`media`), geolocation, notifications, clipboard read and write, pointer lock, fullscreen, window management, idle detection, and the rest. A page probing a permission sees it as granted, so a flow that needs one never stalls on a dialog.

**Screen capture is the one exception, and it is on the source side rather than the permission.** A page may call `getDisplayMedia` — the permission is granted — but what it gets back is **its own tab** (Electron's tab capture), never the desktop, a window, or another tab. Granting the permission does not hand out the screen. The only caller answered with a *different* tab is our own **record button**: it gets the tab a person armed, and an empty answer when nothing is armed. A page can record itself, and nothing beyond it.

---

## Recipe: Canvas-based UIs (Google Sheets, etc.)

Canvas-based web apps (Google Sheets, Google Docs, some map/chart UIs) render content as pixels on `<canvas>` — individual cells or elements are not DOM nodes and won't appear in `snapshot`. Use these patterns instead:

### Google Sheets workflow

```text
# 1. Navigate and wait for load
navigate https://docs.google.com/spreadsheets/d/{id}/edit
wait selector [aria-label="Name Box"] 10000

# 2. Navigate to a cell via Name Box (a DOM element — snapshot finds it)
snapshot
click @nameBoxRef
type A1
key Enter

# 3. Edit a cell
key F2
type Hello World
key Enter

# 4. Bulk write via TSV clipboard paste
snapshot
click @nameBoxRef
type A1
key Enter
paste Name\tAge\tCity\nAlice\t30\tNYC\nBob\t25\tLA

# 5. Read data via clipboard
key a meta           # Select all (Cmd+A)
key c meta           # Copy (Cmd+C)
get-clipboard        # Returns TSV string

# 6. Click a canvas cell by coordinates (from screenshot)
click-at 350 200

# 7. Move a chart by dragging (coordinates from screenshot)
drag 400 300 100 50

# 8. Read data via export URL (no editing needed)
navigate https://docs.google.com/spreadsheets/d/{id}/export?format=csv&gid=0
```

### Key principles for canvas UIs
- **Name Box and formula bar are DOM elements** — `snapshot` can find them
- **Cells are canvas pixels** — use `click-at` or keyboard navigation, not `click`
- **Charts and objects are moveable** — use `drag` to reposition elements on the canvas
- **Keyboard shortcuts are more reliable than clicking** — use `key` for navigation
- **Clipboard TSV is the fastest bulk data path** — `paste` with tab-separated values
- **Export URLs work with session cookies** — no API key needed for reads

---

## Troubleshooting

### "Browser window controls are not available"
The desktop browser manager isn’t wired for this runtime/session. Ensure you’re in the Electron desktop app and session is initialized.

### "Element @eX not found"
Refs are stale. Re-run `snapshot` and use fresh refs.

### Interaction feels flaky
Wait for page readiness and retry using:
`tab-new <url>` (or `tab-select`) → `snapshot` → interaction
