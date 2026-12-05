# The phone (`android_tool`)

`android_tool` drives the **phone attached to this machine** — read its screen as an element list
or a picture, and act on it.

**Off by default.** Turn it on in **Settings → Tools → Android phone**. While it is
off the tool is not offered at all: a phone carries somebody's private data, and reading its screen and
typing into it is a permission, not a convenience.

A phone that is not attached refuses by name (`No Android device is attached to this machine.`)
rather than disappearing — "turned off" and "nothing plugged in" are different answers.

## Two channels

They cover different things, and knowing which is which is what `status` is for:

- **scrcpy's control channel** — the picture, coordinates, keys and ASCII text. `screenshot`, `tap`,
  `swipe`, `scroll`, `key` and `launch` need nothing else.
- **The accessibility helper** — what adb cannot do: the **element tree** (`snapshot`) and text in
  **any script** (`type` with Chinese, Japanese, emoji …). adb's keyboard map carries no Chinese, so
  without the helper those characters cannot be sent at all.

`helper` installs and enables it; `status` says whether it is ready. Opening the phone pane also
tries once in the background, but a conversation should not count on that. The helper is an
accessibility service, so a person (or the phone) can turn it off in 设置 → 无障碍 — `status` is how
you find out instead of guessing why Chinese will not type.

## Several phones

There is no "first phone". One attached phone is used automatically; with several, `status` lists
them and every action refuses until you name one:

```
status
use <SERIAL>
```

Using the only attached phone counts as choosing it: the conversation remembers that serial. If it
is later replaced by another phone, the choice is resolved again at the **start of the next turn**:
when exactly one phone is attached, the conversation moves to it and the turn's context says so
(`androidPhoneChanged`), then the whole turn drives the new phone. Nothing moves mid-turn.

If several phones are attached, or the bound phone is still attached but not usable (for example
unauthorized), the binding does **not** move on its own: the prompt says which phone is bound and
what is attached (`androidPhoneMissing` / `androidPhoneProblem`), and actions refuse until you move
it with `use <serial>`. A phone that comes back does not take the conversation back — `use` is how
you return to it.

`use` ends the previous phone's capture and clears `snapshot` tokens (they belonged to that screen),
then everything acts on the chosen phone. The choice belongs to this **conversation**: it is saved
with the chat, a reopened chat drives the same phone after a reconnect, and a child session inherits
it. The **top-bar phone menu** follows the conversation and is where a person chooses one; the pane
only shows the result.

## Two ways to look, and when to use each

| command | answers | cost |
| --- | --- | --- |
| `snapshot` | what can be acted on: elements with `eN` tokens, bounds, text, flags | cheap — a node list |
| `screenshot` | what it looks like: a PNG | expensive — 2.6 MB and about a second |

Start with `snapshot`. Use `screenshot` when the tree is empty (canvas, game, video) or when a
person needs to see the screen.

## Commands

One command per call — a string, or an array run in order that **stops at the first failure** (an
agent that asked for "tap then type" should not type into whatever happened to be focused).

| command | notes |
| --- | --- |
| `status` | model, size, `helper` (`ready` / `off` / `outdated`), `input` (`controller` / `helper`), `keyboard` (`craft` / `system`), and the attached phones |
| `use <serial>` | with several phones attached, which one this session drives |
| `snapshot [--query <text>]` | the element list (**needs the helper**); `--query` keeps only matching elements, which is how you check a value that was just typed |
| `screenshot [--out <dir\|file>]` | with `--out` the reply names the file instead of carrying the picture; the file is the same 1× picture. A directory gets the next free `screenshot-0001.png` (an existing capture is not overwritten); a file name is written exactly there, always as PNG; a relative path counts from the conversation's own folder |
| `tap <eN>` / `tap <x> <y>` | prefer the token |
| `swipe <x1> <y1> <x2> <y2> [ms]` | one finger, straight line |
| `scroll up\|down [n]` | a flick at the middle of the screen; `n` is 1–10 |
| `helper` | installs/enables the accessibility helper — what `type` needs for non-ASCII |
| `type <text>` | **appends** to the focused field. ASCII goes as keystrokes; anything else is committed through Craft's input method on the phone (which is why no keyboard shows up), falling back to the helper's field write and then to a paste |
| `key back\|home\|recents\|power\|enter\|del` | with `input: helper` only back/home/recents exist — the rest answer an error that says why |
| `launch <package>` | starts an app by package name |
| `record-start --ttl <dur> [--wait]` | records the picture for at most `<dur>` (e.g. `30s`, `2m`); a rotation starts a new file |
| `record-stop` | ends the recording early |
| `stop` | gives the phone back now |

## Recording

`record-start --ttl 1m` records the picture this session is driving. The file lands in the
conversation's `records/`, named by when it started, and a `<file>.events.jsonl` sits beside it
with what was tapped, dragged, pressed and how much text was typed — on the file's own clock.

- **No sound.** The stream is video only, so `recording_tool audio` (a transcript) does not apply;
  `recording_tool understand <file> --prompt "<question>"` does.
- **A rotation starts a new file.** An mp4 track cannot change size, and scrcpy restarts its
  encoder when the phone rotates; the recording closes one file and opens the next rather than
  writing a file no player agrees on. The report lists every file, in order.
- **It is bound to this session's capture.** It keeps running while nobody looks, and ends when
  the session gives the phone back, the cable goes away, or the `--ttl` deadline arrives.
- `--wait` holds the call until the end and answers with the files. Without it the call answers
  at the start, and the end is reported to the conversation afterwards.

## Input: two ways a touch can travel

`status.input` says which one this phone uses, and it changes what you can aim.

| | `controller` | `helper` |
| --- | --- | --- |
| how | a real pointer through scrcpy | one accessibility gesture per press |
| drag | follows the finger as it moves | a straight line between two points |
| scroll | a wheel event | a short flick (direction and roughly distance, no momentum) |
| keys | all of them | back / home / recents only |
| latency | immediate | a beat behind, and `tap` resolves before the screen has changed |

`helper` is what a ROM gives when it withholds `INJECT_EVENTS` from its shell — MIUI does, unless
「USB debugging (Security settings)」 is on. It is not a fault to work around: on that phone a real
pointer is simply unavailable. So prefer `tap` on a snapshot token, keep drags short and
axis-aligned, and after a `tap` read the screen again instead of assuming the next frame is the
result (with `helper` the gesture completes before the UI settles).

`input: helper` also means **the helper is not optional**: it is the only way to touch the phone.
If `status.helper` is `off` there, the phone can be watched and nothing else.

## Tokens, not coordinates

`snapshot` mints `e1`, `e2`, … and **they die with that snapshot**. A token from an earlier read
points at whatever has since moved into that place, so after any action that changes the screen,
read again before tapping. `e3` is cheaper and safer than a pixel guessed from a picture.

Coordinates, where you must use them, are **1× screen units** — the same numbers a `screenshot` shows
and the same space `snapshot` bounds print. There is no scaling step: a point read off the picture is
the point to pass.

## Text

- ASCII travels over the control channel, so it types with or without the helper.
- Non-ASCII leaves adb behind: `injectText` maps characters through the phone's key map, which has
  no Chinese, so the text is committed through **Craft's input method** on the phone — the same
  door typing uses, which means *every* field takes it and no keyboard appears over the screen.
- `status.keyboard` says which method is in play. `craft` is that input method (as above).
  `system` is the phone's own keyboard: most apps still take text, but a few fields refuse writes
  — a browser's address bar is the measured case — and the keyboard covers part of the screen.
  When a field refuses the input method too, the text is pasted, which replaces whatever the phone
  had on its clipboard.
- The input method is switched by Craft when it drives and handed back when it stops. If you see
  `system` while a run is in progress, the phone's shell withheld the switch (some ROMs do); typing
  then depends on the helper alone.
- `type` **appends**. To replace a field, focus it, then use `key del` per character or clear it on
  the phone.
- If `status` says *helper: not set up*, run `helper`: it installs or enables the accessibility
  helper. The picture and the taps work without it; the element tree and other scripts do not.
  Some ROMs withhold install-over-USB from the shell: `helper` then copies the APK to
  `/sdcard/Download/craft-helper.apk` and says so — the person installs it once from 文件管理 (or
  下载), and running `helper` again finishes the setup.

## When nothing happens

These four swallow input **without an error**. If an action "succeeds" and nothing changed, it is
almost always one of them:

| state | how the reply usually shows it |
| --- | --- |
| The screen is asleep | every action no-ops; `status` still answers |
| **防误触模式** (mistouch prevention — something covers the top of the phone) | every action no-ops, including taps |
| An input-method dialog is in front | `type` fails with a sentence naming an `input` package |
| A coordinate landed next to the element | the tap "worked", the screen did not change |

The first three are the person's to fix on the phone; say which one it is instead of retrying.

## What it refuses, and why

- **Another agent's driver.** One conversation's agent drives the phone at a time; a second one
  gets the phone as a watcher and its input is refused with a sentence. A phone pane a person
  opened is not a driver in that sense: your capture takes the pointer from it (their pane switches
  to read-only and shows what you are doing), and `stop` gives it back.
- **Explore mode.** The tool is `safeMode: 'block'` — reading is allowed, acting is not.
- **Another machine's phone.** This tool drives the hardware attached to *this* machine. A phone
  plugged into a different computer is a device capability question, not this one.
