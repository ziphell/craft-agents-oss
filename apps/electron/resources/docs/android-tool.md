# The phone (`android_tool`)

`android_tool` drives the **phone attached to this machine** — read its screen as an element list
or a picture, and act on it.

**Off by default.** Turn it on in **Settings → Tools → Device access → Android device**. While it is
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
| `status` | model, size, whether the helper is ready, and the attached phones |
| `use <serial>` | with several phones attached, which one this session drives |
| `snapshot [--query <text>]` | the element list (**needs the helper**); `--query` keeps only matching elements, which is how you check a value that was just typed |
| `screenshot [--out <path>]` | with `--out` the reply names the file instead of carrying the picture; the file is the same 1× picture |
| `tap <eN>` / `tap <x> <y>` | prefer the token |
| `swipe <x1> <y1> <x2> <y2> [ms]` | one finger, straight line |
| `scroll up\|down [n]` | a flick at the middle of the screen; `n` is 1–10 |
| `helper` | installs/enables the accessibility helper — what `type` needs for non-ASCII |
| `type <text>` | **appends** to the focused field; non-ASCII (**Chinese**) needs the helper |
| `key back\|home\|recents\|power\|enter\|del` | |
| `launch <package>` | starts an app by package name |
| `stop` | gives the phone back now |

## Tokens, not coordinates

`snapshot` mints `e1`, `e2`, … and **they die with that snapshot**. A token from an earlier read
points at whatever has since moved into that place, so after any action that changes the screen,
read again before tapping. `e3` is cheaper and safer than a pixel guessed from a picture.

Coordinates, where you must use them, are **1× screen units** — the same numbers a `screenshot` shows
and the same space `snapshot` bounds print. There is no scaling step: a point read off the picture is
the point to pass.

## Text

- ASCII travels over the control channel, so it types with or without the helper.
- Non-ASCII is written into the focused field by the accessibility helper, because adb's keyboard
  map has no Chinese; without the helper `type` refuses those characters and `status` says so.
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
