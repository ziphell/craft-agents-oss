# The phone (`android_tool`)

`android_tool` drives the **phone attached to this machine** — read its screen as an element list
or a picture, and act on it.

**Off by default.** Turn it on in **Settings → App → Tools → Android device**. While it is off the
tool is not offered at all: a phone carries somebody's private data, and reading its screen and
typing into it is a permission, not a convenience.

A phone that is not attached refuses by name (`No Android device is attached to this machine.`)
rather than disappearing — "turned off" and "nothing plugged in" are different answers.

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
| `status` | model, size, and whether any script can be typed |
| `snapshot [--query <text>]` | the element list; `--query` keeps only matching elements, which is how you check a value that was just typed |
| `screenshot [--out <path>]` | with `--out` the reply names the file instead of carrying the picture; the file is the same 1× picture |
| `tap <eN>` / `tap <x> <y>` | prefer the token |
| `swipe <x1> <y1> <x2> <y2> [ms]` | one finger, straight line |
| `scroll up\|down [n]` | a flick at the middle of the screen; `n` is 1–10 |
| `helper` | installs/enables the accessibility helper — what `type` needs for non-ASCII |
| `type <text>` | **appends** to the focused field; any script |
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

- ASCII and any other script both work — non-ASCII is written into the focused field by the
  accessibility helper rather than sent as keystrokes.
- `type` **appends**. To replace a field, focus it, then use `key del` per character or clear it on
  the phone.
- If `status` says *ASCII only*, run `helper`: it installs or enables the accessibility helper.
  The picture and the taps work without it; only other scripts are refused. Some ROMs refuse a
  silent install — the reply then names the APK copied to the phone for a manual install.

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

- **A second driver.** One session drives the phone at a time; another gets the phone as a watcher.
  Input is refused with a sentence rather than split between two hands.
- **Explore mode.** The tool is `safeMode: 'block'` — reading is allowed, acting is not.
- **Another machine's phone.** This tool drives the hardware attached to *this* machine. A phone
  plugged into a different computer is a device capability question, not this one.
