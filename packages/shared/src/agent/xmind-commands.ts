/**
 * `xmind_tool` — the agent's door to a `.xmind` workbook.
 *
 * The file is a zip with a JSON document inside. That is not a format an agent should write by
 * hand: a missing id, a renamed bucket or a dropped resource produces a file that opens in one
 * XMind and not the next. So the tool reads the document, changes the one thing an op names, and
 * writes every other byte back — including the fields this app does not model yet.
 *
 * Commands:
 *   info / read / outline      read a workbook
 *   create                     build a new one from a Markdown outline or a JSON spec
 *   apply                      structured edits against stable topic ids
 *   export                     write json / md / a normalized xmind
 *   render                     a PNG of the map in the reply, for checking what it looks like
 *
 * `render` is drawn by the same editor a person opens the file in — the host installs it through
 * `xmindRender()` (`./xmind/render.ts`), so the reply is what the app would show, not a second
 * renderer's idea of a mind map.
 */

import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { dirname, extname } from 'node:path'
import { normalizeCommandArg, tokenizeCommand } from './command-cli.ts'
import { resolveToolPath, type ToolPathContext } from './command-cli.ts'
import {
  applyOps,
  countTopics,
  documentFromOutline,
  documentFromSpec,
  infoText,
  outlineText,
  parseXmind,
  resolveSheet,
  serializeXmind,
  sheetView,
  xmindRender,
  type WorkbookSpec,
  type XmindDocument,
  type XmindOp,
} from '../xmind/index.ts'

export interface XmindToolOptions {
  command: string | string[]
  workspaceRootPath?: string
  sessionId?: string
  projectId?: string
  sessionWorkingDirectory?: string
}

export interface XmindToolResult {
  output: string
  /** `render` only: the drawn sheet, as a picture for the reply. */
  image?: { data: string; mimeType: string; sizeBytes: number }
}

/** A workbook bigger than this is not worth handing to a browser as a picture. */
const MAX_RENDER_BYTES = 16 * 1024 * 1024

/** The help text, in the same voice as the other doors. */
export function getXmindToolHelp(): string {
  return [
    'xmind_tool command help',
    '',
    'Usage (one command per call — no batching):',
    '  --help',
    '  info <file.xmind>',
    '  read <file.xmind> [--sheet <name>] [--out <path.json>]',
    '  outline <file.xmind> [--sheet <name>] [--out <path.md>]',
    '  create --from <outline.md|spec.json> --out <file.xmind> [--sheet <name>] [--force]',
    '  apply <file.xmind> --ops <ops.json|ops.json> [--sheet <name>] [--force]',
    '  export <file.xmind> --to <path> [--format json|md|xmind] [--sheet <name>] [--force]',
    '  render <file.xmind> [--sheet <name>]',
    '',
    'A .xmind holds one or more sheets (the canvases along the bottom). Every command that reads',
    'one names it with --sheet; with no --sheet it is the first sheet.',
    '',
    '`read` prints the tree as JSON with each topic\'s stable id — `apply` addresses nodes by that',
    'id, so read before you edit. `outline` prints the same tree as Markdown, which is what a model',
    'reads fastest. `info` lists the sheets and their sizes.',
    '',
    '`create` builds a new workbook: a Markdown outline (# root / ## branch, or an indented list)',
    'or a JSON spec ({"sheets":[{"title":"...","root":{"title":"...","children":[...]}}]}). It never',
    'overwrites without --force.',
    '',
    '`apply` takes an array of ops (or {"ops":[...]}). Ops:',
    '  {"op":"set-text","id":"<id>","text":"..."}',
    '  {"op":"add","parent":"<id>","titles":["A","B"],"index":0}',
    '  {"op":"remove","ids":["<id>"]}',
    '  {"op":"move","id":"<id>","parent":"<id>","index":0}',
    '  {"op":"reorder","parent":"<id>","ids":["<id>","<id>"]}',
    '  {"op":"set-notes","id":"<id>","text":"..."}',
    '  {"op":"set-href","id":"<id>","href":"https://..."}',
    '  {"op":"set-collapse","id":"<id>","collapsed":true}',
    '  {"op":"set-structure","id":"<id>","structure":"right|tree|fishbone|timeline|org-chart"}',
    '  {"op":"set-style","id":"<id>","style":{"fill":"#FFE6CC","fontSize":14}}',
    '  {"op":"add-label","id":"<id>","label":"..."} / remove-label',
    '  {"op":"add-marker","id":"<id>","marker":"star-yellow"} / remove-marker',
    '  {"op":"add-tab","title":"..."} / rename-tab / remove-tab / move-tab',
    '  {"op":"set-theme","sheet":"...","theme":{...}}',
    '  {"op":"add-relationship","source":"<id>","target":"<id>","title":"..."}',
    '  {"op":"add-summary","parent":"<id>","range":[0,2],"text":"..."} / remove-summary',
    '  {"op":"add-boundary","parent":"<id>","range":[0,2],"title":"..."} / remove-boundary',
    '',
    'A save is guarded: if the file changed on disk after it was read, `apply` refuses unless',
    '--force is given. That is what stops an agent from replacing a person\'s open edit.',
    '',
    '`render` draws the sheet as a picture and puts it in the reply, writing nothing. A tree can be',
    'correct and still unreadable — branches crossing, a ladder of single children, a title that',
    'dwarfs the map — and looking at it is the only way to see that. It needs a host with the',
    'mind-map editor; where there is none the command says so instead of drawing a blank card.',
    '',
    'Full guide: docs/xmind-tools.md — read it before the first command.',
    '',
    'Examples:',
    '  info mind/plan.xmind',
    '  outline mind/plan.xmind',
    '  create --from docs/plan.md --out mind/plan.xmind',
    '  apply mind/plan.xmind --ops ops.json',
    '  export mind/plan.xmind --to mind/plan.md --format md',
    '  render mind/plan.xmind',
  ].join('\n')
}

interface ParsedCommand {
  command: string
  file?: string
  from?: string
  out?: string
  to?: string
  format?: string
  sheet?: string
  ops?: string
  force: boolean
  json: boolean
}

const FLAGS_WITH_VALUE = new Set([
  '--from',
  '--out',
  '--output',
  '--to',
  '--format',
  '--sheet',
  '--tab',
  '--ops',
])

function parseCommand(command: string | string[]): ParsedCommand {
  const normalized = normalizeCommandArg(command)
  const parts = Array.isArray(normalized) ? [...normalized] : tokenizeCommand(normalized)
  const positional: string[] = []
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index] ?? ''
    if (FLAGS_WITH_VALUE.has(part)) {
      index += 1
      continue
    }
    if (part.startsWith('--')) continue
    positional.push(part)
  }
  return {
    command: positional[0] ?? '',
    file: positional[1],
    from: flagValue(parts, '--from'),
    out: flagValue(parts, '--out') ?? flagValue(parts, '--output'),
    to: flagValue(parts, '--to'),
    format: flagValue(parts, '--format'),
    sheet: flagValue(parts, '--sheet') ?? flagValue(parts, '--tab'),
    ops: flagValue(parts, '--ops'),
    force: hasFlag(parts, '--force') || hasFlag(parts, '--overwrite'),
    json: hasFlag(parts, '--json'),
  }
}

function hasFlag(parts: string[], flag: string): boolean {
  return parts.includes(flag)
}

function flagValue(parts: string[], flag: string): string | undefined {
  const index = parts.indexOf(flag)
  return index >= 0 ? parts[index + 1] : undefined
}

function contextOf(options: XmindToolOptions): ToolPathContext {
  return {
    ...(options.sessionId ? { sessionId: options.sessionId } : {}),
    ...(options.workspaceRootPath ? { workspaceRootPath: options.workspaceRootPath } : {}),
    ...(options.projectId ? { projectId: options.projectId } : {}),
    ...(options.sessionWorkingDirectory
      ? { sessionWorkingDirectory: options.sessionWorkingDirectory }
      : {}),
  }
}

function pathOf(raw: string | undefined, options: XmindToolOptions): string {
  if (!raw) throw new Error('This command needs a file path.')
  return resolveToolPath(raw, contextOf(options))
}

interface FileSnapshot {
  path: string
  bytes: Uint8Array
  hash: string
  mtimeMs: number
  size: number
}

async function readSnapshot(path: string): Promise<FileSnapshot> {
  const [bytes, info] = await Promise.all([readFile(path), stat(path)])
  return {
    path,
    bytes: new Uint8Array(bytes),
    hash: hashOf(bytes),
    mtimeMs: info.mtimeMs,
    size: info.size,
  }
}

function hashOf(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}

/**
 * Write bytes after proving the file is still the one that was read.
 *
 * The read snapshot is the proof; a file with the same bytes is the same document even if its
 * mtime moved (a touch, a copy in place). A file that is gone is not a conflict for a create,
 * but is for an apply — the document being edited no longer exists.
 */
async function writeGuarded(
  path: string,
  bytes: Uint8Array,
  options: { snapshot?: FileSnapshot; force: boolean; mustExist?: boolean },
): Promise<void> {
  if (options.mustExist !== false && !existsSync(path)) {
    throw new Error(`The file no longer exists: ${path}`)
  }
  if (existsSync(path)) {
    if (!options.force) {
      if (!options.snapshot) {
        throw new Error(`The file already exists: ${path}. Pass --force to replace it.`)
      }
      const current = await readFile(path)
      if (hashOf(current) !== options.snapshot.hash) {
        throw new Error(
          `The file changed on disk since it was read: ${path}. Re-read it, or pass --force to replace it.`,
        )
      }
    }
  } else if (options.mustExist) {
    throw new Error(`The file no longer exists: ${path}`)
  }

  await mkdir(dirname(path), { recursive: true })
  const temp = `${path}.${process.pid}.${Date.now()}.tmp`
  await writeFile(temp, bytes)
  try {
    await rename(temp, path)
  } catch (error) {
    // Windows refuses a rename over an existing file in some environments; replacing is what
    // the guard above has already decided is allowed, so fall back to remove-then-rename.
    try {
      await unlink(path)
      await rename(temp, path)
    } catch {
      await unlink(temp).catch(() => undefined)
      throw error
    }
  }
}

/** Run one `xmind_tool` command. */
export async function executeXmindToolCommand(
  options: XmindToolOptions,
): Promise<XmindToolResult> {
  const parsed = parseCommand(options.command)
  if (!parsed.command || parsed.command === '--help' || parsed.command === 'help') {
    return { output: getXmindToolHelp() }
  }

  switch (parsed.command) {
    case 'info':
      return info(parsed, options)
    case 'read':
      return read(parsed, options)
    case 'outline':
      return outline(parsed, options)
    case 'create':
      return create(parsed, options)
    case 'apply':
      return apply(parsed, options)
    case 'export':
      return exportWorkbook(parsed, options)
    case 'render':
      return renderWorkbook(parsed, options)
    default:
      throw new Error(
        `Unknown xmind_tool command "${parsed.command}". One command per call — "--help" lists them.`,
      )
  }
}

async function info(parsed: ParsedCommand, options: XmindToolOptions): Promise<XmindToolResult> {
  const snapshot = await readSnapshot(pathOf(parsed.file, options))
  const document = parseXmind(snapshot.bytes)
  return { output: infoText(document) }
}

async function read(parsed: ParsedCommand, options: XmindToolOptions): Promise<XmindToolResult> {
  const snapshot = await readSnapshot(pathOf(parsed.file, options))
  const document = parseXmind(snapshot.bytes)
  const sheets = parsed.sheet ? [resolveSheet(document, parsed.sheet)] : document.sheets
  const payload = {
    sheets: sheets.map((sheet) => ({
      id: sheet.id,
      title: sheet.title,
      root: sheetView(sheet),
    })),
  }
  const text = JSON.stringify(payload, null, 2)
  if (parsed.out) {
    const out = pathOf(parsed.out, options)
    await mkdir(dirname(out), { recursive: true })
    await writeFile(out, text, 'utf8')
    return { output: `Read ${snapshot.path} → ${out}` }
  }
  return { output: text }
}

async function outline(parsed: ParsedCommand, options: XmindToolOptions): Promise<XmindToolResult> {
  const snapshot = await readSnapshot(pathOf(parsed.file, options))
  const document = parseXmind(snapshot.bytes)
  const text = outlineText(document, parsed.sheet)
  if (parsed.out) {
    const out = pathOf(parsed.out, options)
    await mkdir(dirname(out), { recursive: true })
    await writeFile(out, text, 'utf8')
    return { output: `Outline of ${snapshot.path} → ${out}` }
  }
  return { output: text }
}

async function create(parsed: ParsedCommand, options: XmindToolOptions): Promise<XmindToolResult> {
  if (!parsed.from) throw new Error('create needs --from <outline.md|spec.json>.')
  if (!parsed.out) throw new Error('create needs --out <file.xmind>.')
  const from = pathOf(parsed.from, options)
  const out = pathOf(parsed.out, options)
  const text = await readFile(from, 'utf8')
  const document = from.toLowerCase().endsWith('.json')
    ? documentFromSpec(specFromJson(text))
    : documentFromOutline(text, parsed.sheet)
  const bytes = serializeXmind(document)
  await writeGuarded(out, bytes, { force: parsed.force, mustExist: false })
  const topics = document.sheets.reduce((total, sheet) => total + countTopics(sheet.rootTopic), 0)
  return {
    output: `Created ${out} — ${document.sheets.length} sheet(s), ${topics} topic(s).`,
  }
}

async function apply(parsed: ParsedCommand, options: XmindToolOptions): Promise<XmindToolResult> {
  if (!parsed.ops) throw new Error('apply needs --ops <ops.json>.')
  const path = pathOf(parsed.file, options)
  if (!existsSync(path)) throw new Error(`The file no longer exists: ${path}`)
  const snapshot = await readSnapshot(path)
  const document = parseXmind(snapshot.bytes)
  const opsText = await readFile(pathOf(parsed.ops, options), 'utf8')
  const ops = opsFromJson(opsText)
  const result = applyOps(document, ops)
  const bytes = serializeXmind(document)
  await writeGuarded(path, bytes, { snapshot, force: parsed.force, mustExist: true })
  return {
    output: [`Applied ${result.applied} operation(s) to ${path}:`, ...result.notes].join('\n'),
  }
}

async function exportWorkbook(
  parsed: ParsedCommand,
  options: XmindToolOptions,
): Promise<XmindToolResult> {
  if (!parsed.to) throw new Error('export needs --to <path>.')
  const path = pathOf(parsed.file, options)
  const to = pathOf(parsed.to, options)
  const suffix = extname(to).slice(1).toLowerCase()
  const format = (parsed.format ?? (suffix || 'xmind')).toLowerCase()
  const snapshot = await readSnapshot(path)
  const document = parseXmind(snapshot.bytes)

  if (format === 'json') {
    const text = JSON.stringify({ sheets: document.sheets }, null, 2)
    await writeGuarded(to, new TextEncoder().encode(text), {
      snapshot: to === path ? snapshot : undefined,
      force: parsed.force,
      mustExist: to === path,
    })
    return { output: `Exported ${path} → ${to} (json).` }
  }
  if (format === 'md' || format === 'markdown') {
    const text = outlineText(document, parsed.sheet)
    await writeGuarded(to, new TextEncoder().encode(text), {
      snapshot: to === path ? snapshot : undefined,
      force: parsed.force,
      mustExist: to === path,
    })
    return { output: `Exported ${path} → ${to} (markdown).` }
  }
  if (format === 'xmind') {
    const bytes = serializeXmind(document)
    await writeGuarded(to, bytes, {
      snapshot: to === path ? snapshot : undefined,
      force: parsed.force,
      mustExist: to === path,
    })
    return { output: `Exported ${path} → ${to} (xmind).` }
  }
  throw new Error(`--format takes json, md or xmind, not "${format}".`)
}

/**
 * `render` — the sheet as a picture, in the reply and nowhere else.
 *
 * What is drawn is the workbook on disk, the same bytes `read` just saw: a render is a look at the
 * file, not a second edit of it. The sheet is resolved here so a name no sheet has is refused by
 * this side, with the sheets that exist, rather than by the editor with a blank canvas.
 */
async function renderWorkbook(
  parsed: ParsedCommand,
  options: XmindToolOptions,
): Promise<XmindToolResult> {
  const path = pathOf(parsed.file, options)
  const snapshot = await readSnapshot(path)
  const document = parseXmind(snapshot.bytes)
  const sheet = parsed.sheet ? resolveSheet(document, parsed.sheet) : document.sheets[0]
  const draw = xmindRender()
  if (!draw) {
    throw new Error(
      'Rendering a mind map needs the app\'s editor: this host has no window to draw it in. ' +
        '"outline" is how to check the tree where there is none.',
    )
  }
  // The whole workbook is handed to a browser, so a workbook too large to be one is refused here
  // rather than after a minute of encoding.
  if (snapshot.bytes.byteLength > MAX_RENDER_BYTES) {
    throw new Error(
      `That workbook is ${Math.round(snapshot.bytes.byteLength / (1024 * 1024))} MB — too large to draw ` +
        `(the limit is ${MAX_RENDER_BYTES / (1024 * 1024)} MB). "outline" still reads it.`,
    )
  }
  const png = await draw({
    path: snapshot.path,
    bytes: snapshot.bytes,
    ...(sheet ? { sheet: sheet.title } : {}),
  })
  if (!png || png.byteLength === 0) {
    throw new Error(`The mind-map editor drew nothing for ${snapshot.path}.`)
  }
  return {
    output:
      `Rendered ${path}${sheet ? `, sheet "${sheet.title}"` : ''} — the picture is above, ` +
      'and nothing was written.',
    image: { data: Buffer.from(png).toString('base64'), mimeType: 'image/png', sizeBytes: png.byteLength },
  }
}

function opsFromJson(text: string): XmindOp[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch (error) {
    throw new Error(`--ops is not valid JSON: ${error instanceof Error ? error.message : String(error)}`)
  }
  if (Array.isArray(parsed)) return parsed as XmindOp[]
  if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { ops?: unknown }).ops)) {
    return (parsed as { ops: XmindOp[] }).ops
  }
  throw new Error('--ops must be an array of operations, or an object with an "ops" array.')
}

function specFromJson(text: string): WorkbookSpec {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch (error) {
    throw new Error(`--from is not valid JSON: ${error instanceof Error ? error.message : String(error)}`)
  }
  if (parsed && typeof parsed === 'object' && Array.isArray((parsed as WorkbookSpec).sheets)) {
    return parsed as WorkbookSpec
  }
  if (Array.isArray(parsed)) {
    return { sheets: parsed as WorkbookSpec['sheets'] }
  }
  if (parsed && typeof parsed === 'object' && typeof (parsed as { title?: unknown }).title === 'string') {
    const topic = parsed as { title: string }
    return { sheets: [{ title: topic.title, root: topic as unknown as WorkbookSpec['sheets'][number]['root'] }] }
  }
  throw new Error(
    'A JSON spec must be {"sheets":[...]}, an array of sheets, or a topic with a "title".',
  )
}
