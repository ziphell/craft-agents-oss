/**
 * `android_tool`'s command language.
 *
 * One command per call, a string or an array of strings, run in order and stopping at the first
 * failure — the same convention `computer_tool` and `browser_tool` keep, so an agent that has read
 * one of those already knows how to call this.
 *
 * Two rules carried over from desktop control, for the same reasons:
 *
 * - **Prefer a token over a coordinate.** `snapshot` prints `e3` beside each element; a tap by
 *   token lands on what was read, while a pixel guessed from a picture lands wherever the layout
 *   happened to be.
 * - **`screenshot` and `snapshot` answer different questions.** The picture is for a person and for
 *   canvases with no tree; the tree is what an action can be aimed with, and it is far cheaper.
 */

import type {
  AndroidElement,
  AndroidFinishedRecording,
  AndroidPaneFns,
  AndroidSnapshot,
} from './android-pane-fns.ts'

import { join } from 'node:path'
import { getSessionPath } from '../sessions/storage.ts'
import {
  type BrowserCommandImage,
  formatBytes,
  normalizeCommandArg,
  requiredDurationOption,
  sessionDirOf,
} from './command-cli.ts'

export interface AndroidToolResult {
  output: string
  image?: BrowserCommandImage
  images?: BrowserCommandImage[]
}

const USAGE = `android_tool — one command per call (string, or an array run in order):

  status                    the phone, how typing reaches it (see below), and what blocks it
  use <serial>              choose which attached phone this session drives
  snapshot [--query <text>] the element list with eN tokens (prefer these over coordinates)
  screenshot [--out <dir|file>]   an image of the screen; --out writes it there and names the file
  tap <eN> | tap <x> <y>    press an element or a point (x,y are screenshot pixels, 1×)
  swipe <x1> <y1> <x2> <y2> [ms]   a drag between two screenshot points
  scroll up|down [n]        a flick at the middle of the screen
  helper                    install/enable the helper: element tree, text, and the input method
  type <text>               append to the focused field (any script, see below)
  key <back|home|recents|power|enter|del>
  launch <package>          start an app by package name
  record-start --ttl <dur> [--wait]   record the picture for at most <dur>
  record-stop               end the recording early
  stop                      give the phone back

Coordinates are 1× screen units: the x,y you read off a screenshot are the ones to pass.

Screenshot files: \`--out\` naming a directory receives the next free \`screenshot-0001.png\`; a file
name is written exactly there (always PNG, the extension is corrected). A relative path counts
from the conversation's own folder.

Typing: ASCII travels as keystrokes. Anything else goes through Craft's input method on the phone
when one is in use, which reaches every field and shows no keyboard (\`status.keyboard: craft\`);
otherwise it is written into the focused field by the helper, and a field that refuses that is
handled by pasting — which replaces whatever the phone had on its clipboard (\`status.keyboard:
system\`). Text needs the helper; ASCII does not.

Input: \`status.input\` says how touches travel. \`controller\` is a real pointer: drags follow your
finger and every key works. \`helper\` means the phone refuses injected events (MIUI without
"USB debugging (Security settings)"), so touches go through the accessibility service — one gesture
per press, drags are straight lines between two points, scrolling is a short flick, and only
back/home/recents exist as keys. Plan drags and long text entry accordingly, and prefer \`tap\` on a
snapshot token over coordinates.

When \`status.helper\` is \`off\` (not installed or not enabled) or \`outdated\` (an older helper than
this app needs), text cannot be typed at all: run \`helper\`. On a ROM that refuses installing over
USB the APK is copied to the phone's Download folder, and a person has to install and enable it
once — say so plainly rather than retrying.

Recording: \`record-start --ttl <dur>\` writes the picture this session is driving, with a
\`<file>.events.jsonl\` beside it (taps, swipes, keys, and how much text was typed). It stops on
its own after <dur>, or with \`record-stop\`; \`--wait\` holds the call until then and answers with
the files. A rotation closes the current file and starts the next one — say so when you report
it, because the recording is then more than one file. Read a finished file with
\`understand_tool { path: "<file>", prompt: "<question>" }\`; it has no sound, so a transcript is
not available.`

function fail(message: string): never {
  throw new Error(`${message}\n\n${USAGE}`)
}

function parsePoint(x: string | undefined, y: string | undefined): { x: number; y: number } {
  const px = Number(x)
  const py = Number(y)
  if (!Number.isFinite(px) || !Number.isFinite(py)) fail(`Expected two numbers, got "${x}" "${y}".`)
  return { x: px, y: py }
}

/** One element, on one line: the token first, because that is what a caller copies. */
function renderElement(element: AndroidElement): string {
  const [left, top, right, bottom] = element.bounds
  const flags = [
    element.clickable ? 'clickable' : null,
    element.editable ? 'editable' : null,
  ].filter(Boolean)
  const label = element.text.length > 80 ? `${element.text.slice(0, 80)}…` : element.text
  return (
    `${element.ref.padEnd(5)} ${element.role.padEnd(22)} ` +
    `[${left},${top}][${right},${bottom}]  ${label}` +
    (flags.length ? `  (${flags.join(', ')})` : '')
  )
}

function renderSnapshot(snapshot: AndroidSnapshot, query?: string): string {
  const header =
    `${snapshot.width}×${snapshot.height} dp` + (query ? ` matching "${query}"` : '')
  if (snapshot.elements.length === 0) {
    return (
      `${header}\n\nNo elements. A canvas, a game or a locked screen has no tree — take a ` +
      'screenshot and use `tap <x> <y>`.'
    )
  }
  const body = snapshot.elements.map(renderElement).join('\n')
  const note = snapshot.truncated ? '\n\n(truncated — ask with --query to narrow it)' : ''
  return `${header}\n\n${body}${note}`
}

/** `<…>.mp4` → `<…>.events.jsonl`. The writer is `recording-sidecar.ts`; this only names it. */
function sidecarPathFor(file: string): string {
  return file.replace(/\.[^./\\]+$/, '.events.jsonl')
}

/** What a finished recording left, in the form a caller can act on. */
function renderRecording(finished: AndroidFinishedRecording): string {
  if (finished.files.length === 0) {
    return (
      `Nothing was recorded: the screen produced no picture before it ended ` +
      `(${finished.reason}).`
    )
  }
  const rows = finished.files.flatMap((file, index) => [
    `  ${index + 1}. ${file.file} (${file.width}×${file.height}, ${formatBytes(file.bytes)}, ${file.seconds}s)`,
    `     sidecar: ${sidecarPathFor(file.file)}`,
  ])
  return [
    `Recorded ${finished.seconds}s — ${finished.files.length} file(s), ended because: ${finished.reason}.`,
    ...rows,
    ...(finished.files.length > 1
      ? [
          'The picture changed size (the phone rotated), so it is more than one file — play them in order.',
        ]
      : []),
    `To understand one: understand_tool { path: "${finished.files[0]!.file}", prompt: "<question>" } ` +
      '(these have no sound, so a transcript is not available).',
  ].join('\n')
}

/**
 * Run the commands in order and answer with whatever they printed.
 *
 * A failure in the middle stops the rest: an agent that asked for "tap then type" should not type
 * into whatever happened to be focused because the tap missed.
 */
export async function executeAndroidToolCommand(options: {
  command: string | string[]
  fns: AndroidPaneFns
  workspaceRootPath?: string
  /** Needed only for `record-start`: the conversation's `records/` is where recordings land. */
  sessionId?: string
}): Promise<AndroidToolResult> {
  const command = normalizeCommandArg(options.command)
  const commands = (Array.isArray(command) ? command : [command])
    .map((entry) => entry.trim())
    .filter(Boolean)
  if (commands.length === 0) fail('No command given.')

  // Files this conversation writes count from its own folder; a host with no session folder
  // still names a workspace root to fall back to.
  const baseDir = sessionDirOf({
    sessionId: options.sessionId,
    workspaceRootPath: options.workspaceRootPath,
  }) ?? options.workspaceRootPath

  const lines: string[] = []
  const images: BrowserCommandImage[] = []

  for (const command of commands) {
    const [name, ...args] = command.split(/\s+/)
    const rest = command.slice(name!.length).trim()

    switch (name) {
      case 'status': {
        const status = await options.fns.status()
        const ready = status.devices.filter((device) => device.state === 'device')
        if (ready.length === 0) {
          lines.push(status.problem ?? 'No Android device is attached.')
          break
        }
        // One line per attached phone; the chosen one is marked by being the only thing beside it
        // in the header below.
        const list = status.devices.map((device) => {
          const state = device.state === 'device' ? device.transport : device.state
          return `  ${device.serial}  ${device.model ?? '?'}  ${state}`
        })

        // Several attached and none chosen: there is no default to report, only the choice.
        if (!status.serial) {
          lines.push(
            [
              `${ready.length} phones attached — choose one:`,
              ...list,
              '',
              'run: use <serial>',
            ].join('\n'),
          )
          break
        }

        // Logical size first: that is the space screenshots and taps use. The panel and its
        // density follow in parentheses, so the numbers can be checked without being mistaken
        // for the ones to pass to `tap`.
        const size =
          status.width != null && status.height != null
            ? `size ${status.width}×${status.height} dp` +
              (status.physicalWidth != null &&
              status.physicalHeight != null &&
              status.density != null
                ? ` (panel ${status.physicalWidth}×${status.physicalHeight} px @${status.density}dpi)`
                : '')
            : 'size unknown'
        // The helper line teaches what it is for: it is not "Chinese only", it is the element
        // tree *and* any-script text. Without it, adb still gives a picture and coordinates.
        const helper = status.helperReady
          ? 'helper: ready — element tree and any-script text'
          : 'helper: not set up — element tree and non-ASCII text need it; run: helper'
        const body = [`${status.model ?? status.serial} (${status.serial})`, size, helper]
        // With a choice in play, say which phone it is and what else is attached.
        if (status.devices.length > 1) {
          body.push('devices:', ...list, `target: ${status.serial}`)
        }
        lines.push(body.join('\n'))
        break
      }

      case 'use': {
        const serial = args[0]
        if (!serial) fail('use needs a serial. Run status to list the attached phones.')
        const used = await options.fns.useDevice(serial)
        lines.push(`Now driving ${used.serial}${used.model ? ` (${used.model})` : ''}.`)
        break
      }

      case 'snapshot': {
        const queryIndex = args.indexOf('--query')
        const query = queryIndex >= 0 ? args[queryIndex + 1] : undefined
        const snapshot = await options.fns.snapshot({ query })
        lines.push(renderSnapshot(snapshot, query))
        break
      }

      case 'screenshot': {
        const outIndex = args.indexOf('--out')
        if (outIndex >= 0 && (!args[outIndex + 1] || args[outIndex + 1]!.startsWith('--'))) {
          fail('screenshot --out needs a directory or file path.')
        }
        const out = outIndex >= 0 ? args[outIndex + 1] : undefined
        const shot = await options.fns.screenshot({ out, baseDir })
        if (shot.path) lines.push(`Saved: ${shot.path} (${shot.width}×${shot.height} px, 1× logical)`)
        else if (shot.image) {
          images.push(shot.image)
          lines.push(
            `Screenshot (${shot.width}×${shot.height} px, 1× logical — coordinates are in this image)`,
          )
        } else lines.push('Screenshot produced nothing.')
        break
      }

      case 'tap': {
        const first = args[0]
        if (!first) fail('tap needs an element token or x y.')
        if (/^e\d+$/i.test(first)) {
          lines.push(await options.fns.tap({ ref: first.toLowerCase() }))
        } else {
          const point = parsePoint(first, args[1])
          lines.push(await options.fns.tap(point))
        }
        break
      }

      case 'swipe': {
        const from = parsePoint(args[0], args[1])
        const to = parsePoint(args[2], args[3])
        const duration = args[4] ? Number(args[4]) : undefined
        await options.fns.swipe(from, to, Number.isFinite(duration) ? duration : undefined)
        lines.push(`Swiped ${from.x},${from.y} → ${to.x},${to.y}`)
        break
      }

      case 'scroll': {
        const direction = (args[0] ?? '').toLowerCase()
        if (direction !== 'up' && direction !== 'down') fail('scroll takes up or down.')
        const notches = args[1] ? Math.max(1, Math.min(10, Number(args[1]) || 1)) : 1
        // A flick from the middle, long enough to move a list without flinging it. The status is
        // logical, which is the space `swipe` takes.
        const status = await options.fns.status()
        const width = status.width ?? 360
        const height = status.height ?? 780
        const centreX = Math.round(width / 2)
        const midY = Math.round(height / 2)
        const travel = Math.round(height * 0.28) * notches
        const from = { x: centreX, y: direction === 'down' ? midY + travel / 2 : midY - travel / 2 }
        const to = { x: centreX, y: direction === 'down' ? midY - travel / 2 : midY + travel / 2 }
        await options.fns.swipe(from, to, 220)
        lines.push(`Scrolled ${direction}`)
        break
      }

      case 'helper': {
        // Installing can take a few seconds (ADB install, then the service binds); the reply says
        // which of the two facts happened, because "already there" and "just installed" are
        // different things for a person watching the phone.
        const helper = await options.fns.prepareHelper()
        lines.push(
          helper.installed
            ? 'Helper installed and enabled — the element tree and any-script text are available now.'
            : 'Helper is already set up — element tree and any-script text work.',
        )
        break
      }

      case 'type': {
        if (!rest) fail('type needs text.')
        await options.fns.typeText(rest)
        lines.push('Typed')
        break
      }

      case 'key': {
        const key = (args[0] ?? '').toLowerCase()
        if (!key) fail('key needs a name.')
        await options.fns.pressKey(key)
        lines.push(`Pressed ${key}`)
        break
      }

      case 'launch': {
        const packageName = args[0]
        if (!packageName) fail('launch needs a package name.')
        await options.fns.launch(packageName)
        lines.push(`Launched ${packageName}`)
        break
      }

      case 'record-start': {
        const ttlMs = requiredDurationOption(args, '--ttl', 'record-start --ttl 30s')
        if (!options.fns.startRecording) {
          throw new Error('Recording is not available in this runtime.')
        }
        // Where a recording lands is a convention, not an option: the conversation's own
        // `records/`, computed here so there is one place that decides it.
        if (!options.workspaceRootPath || !options.sessionId) {
          throw new Error(
            'Recording needs to know where this conversation keeps its files, and this runtime did not say.',
          )
        }
        const dir = join(getSessionPath(options.workspaceRootPath, options.sessionId), 'records')
        const wait = args.includes('--wait')
        const started = await options.fns.startRecording({ dir, ttlMs, wait })

        if (!started.started) {
          if (started.reason === 'already-recording') {
            lines.push(
              `Already recording into ${started.recording.file} — let it run out, or stop it with ` +
                '"record-stop".',
            )
            break
          }
          throw new Error(
            `The recording could not start, so nothing was recorded: ${started.message}`,
          )
        }

        const seconds = Math.round(ttlMs / 1000)
        if (args.includes('--wait')) {
          const finished = await started.finished
          lines.push(finished ? renderRecording(finished) : 'The recording produced no report.')
          break
        }

        lines.push(
          [
            `Recording into ${started.recording.file}.`,
            `It stops on its own after ${seconds}s, or earlier with "record-stop".`,
            'You do not have to wait for it: keep working, and it is reported when it ends.',
            'A rotation closes that file and starts a new one — the report lists every file.',
            `Sidecar beside it: ${sidecarPathFor(started.recording.file)} — taps, swipes, keys and typed length, with ms.`,
          ].join('\n'),
        )
        break
      }

      case 'record-stop': {
        if (!options.fns.stopRecording) {
          throw new Error('Recording is not available in this runtime.')
        }
        const finished = await options.fns.stopRecording()
        lines.push(finished ? renderRecording(finished) : 'Nothing was being recorded.')
        break
      }

      case 'stop': {
        await options.fns.stop()
        lines.push('Stopped')
        break
      }

      case 'help': {
        lines.push(USAGE)
        break
      }

      default:
        fail(`Unknown command "${name}".`)
    }
  }

  return {
    output: lines.join('\n'),
    ...(images.length === 1 ? { image: images[0] } : {}),
    ...(images.length > 1 ? { images } : {}),
  }
}
