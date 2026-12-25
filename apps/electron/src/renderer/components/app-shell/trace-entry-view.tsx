/**
 * A structured read of one trace body.
 *
 * A trace body is JSON: the model input for a request, the assistant message for a response, or
 * `{ input, maskedInput, result, modelResult }` for a tool execution. Rendered as a tree, two
 * things become readable that raw text hides:
 *
 * - an image/audio/video block becomes the media itself — the base64 is the payload, not the
 *   content a person reads, and a wall of characters tells nobody whether the frame or sound was right;
 * - a file path becomes a link into the app's own preview, so "the tool read this file" ends in
 *   the file rather than in a copy-paste.
 *
 * Everything else stays a plain tree: the trace is evidence, and inventing a bespoke layout for
 * each block type would hide the structure the evidence is made of.
 */

import * as React from 'react'
import { FileText } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Above this a body is shown raw: parsing megabytes to build nodes is worse than reading it. */
const MAX_PARSE_CHARS = 32_000_000
/** A nested string that happens to be JSON (Claude encodes its payload as a string). */
const MAX_NESTED_JSON_CHARS = 2_000_000
/** Beyond this a text leaf skips link/highlight scanning; the bytes still render. */
const MAX_SCANNED_TEXT_CHARS = 400_000
const MAX_DEPTH = 10

const EMBEDDED_PATH = /(?:[A-Za-z]:[\\/]|~[\\/]|\/)[^\s"'`<>|]+?\.[A-Za-z0-9]{1,8}(?::\d+(?::\d+)?)?/g
const DATA_URI_MEDIA = /data:(?:image|audio|video)\/[\w.+-]+;base64,[A-Za-z0-9+/=]+/g
const URL = /[a-z][a-z0-9+.-]*:\/\/[^\s"'<>]+/gi

export interface TraceEntryViewProps {
  value: unknown
  query: string
  onOpenFile: (path: string) => void
  /** Base for a relative path in a tool input; omitted paths stay plain text. */
  baseDir?: string
}

/** The body, or `undefined` when it is not JSON (or too large to parse usefully). */
export function parseTraceBody(text: string | undefined): unknown | undefined {
  if (!text) return undefined
  if (text.length > MAX_PARSE_CHARS) return undefined
  const trimmed = text.trim()
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return undefined
  try {
    return JSON.parse(trimmed)
  } catch {
    return undefined
  }
}

interface RenderContext {
  query: string
  baseDir?: string
  onOpenFile: (path: string) => void
}

export function TraceEntryView({ value, query, onOpenFile, baseDir }: TraceEntryViewProps) {
  const ctx = React.useMemo<RenderContext>(
    () => ({ query, baseDir, onOpenFile }),
    [query, baseDir, onOpenFile],
  )
  return (
    <div className="break-words font-mono text-[12.5px] leading-relaxed">
      <TraceNode value={value} depth={0} ctx={ctx} />
    </div>
  )
}

// ── Media ─────────────────────────────────────────────────────────────────────

type MediaKind = 'image' | 'audio' | 'video'

interface MediaInfo {
  kind: MediaKind
  src: string
  mime: string
  bytes: number
}

const AUDIO_FORMAT_MIME: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
  webm: 'audio/webm',
}

function mediaKindOf(mime: string): MediaKind | undefined {
  if (mime.startsWith('image/')) return 'image'
  if (mime.startsWith('audio/')) return 'audio'
  if (mime.startsWith('video/')) return 'video'
  return undefined
}

function base64Bytes(data: string): number {
  const comma = data.startsWith('data:') ? data.indexOf(',') : -1
  const length = comma >= 0 ? data.length - comma - 1 : data.length
  return Math.floor((length * 3) / 4)
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`
  return `${bytes} B`
}

/**
 * The shapes media takes in a trace: data URLs, Claude's `source` block, pi's flat block, and
 * OpenAI's `input_audio` (bare base64 paired with its format).
 */
function mediaInfo(value: unknown): MediaInfo | undefined {
  if (typeof value === 'string') {
    if (!value.startsWith('data:')) return undefined
    const mime = /^data:([^;]+)/.exec(value)?.[1]
    if (!mime) return undefined
    const kind = mediaKindOf(mime)
    if (!kind) return undefined
    return { kind, src: value, mime, bytes: base64Bytes(value) }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const block = value as Record<string, unknown>
  if (block.type === 'input_audio') {
    const input =
      block.input_audio && typeof block.input_audio === 'object' && !Array.isArray(block.input_audio)
        ? (block.input_audio as Record<string, unknown>)
        : undefined
    const raw = typeof input?.data === 'string' ? input.data : undefined
    if (!raw) return undefined
    if (raw.startsWith('data:')) {
      const mime = /^data:([^;]+)/.exec(raw)?.[1]
      const kind = mime ? mediaKindOf(mime) : undefined
      if (!mime || !kind) return undefined
      return { kind, src: raw, mime, bytes: base64Bytes(raw) }
    }
    const format = typeof input?.format === 'string' ? input.format.toLowerCase() : ''
    const mime = AUDIO_FORMAT_MIME[format]
    if (!mime) return undefined
    return { kind: 'audio', src: `data:${mime};base64,${raw}`, mime, bytes: base64Bytes(raw) }
  }
  const type = block.type
  if (type !== 'image' && type !== 'audio' && type !== 'video') return undefined
  const source =
    block.source && typeof block.source === 'object' && !Array.isArray(block.source)
      ? (block.source as Record<string, unknown>)
      : undefined
  const data =
    typeof source?.data === 'string'
      ? source.data
      : typeof block.data === 'string'
        ? block.data
        : typeof block.base64 === 'string'
          ? block.base64
          : undefined
  if (!data) return undefined
  const mime =
    (typeof source?.media_type === 'string' ? source.media_type : undefined) ??
    (typeof block.mimeType === 'string' ? block.mimeType : undefined) ??
    (typeof block.mediaType === 'string' ? block.mediaType : undefined) ??
    (/^data:([^;]+)/.exec(data)?.[1])
  if (!mime) return undefined
  return {
    kind: mediaKindOf(mime) ?? (type as MediaKind),
    src: data.startsWith('data:') ? data : `data:${mime};base64,${data}`,
    mime,
    bytes: base64Bytes(data),
  }
}

function ImageThumb({ info }: { info: MediaInfo }) {
  const [open, setOpen] = React.useState(false)
  return (
    <span className="my-1 inline-block max-w-full align-top">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group block max-w-full text-left"
        title={info.mime}
      >
        <img
          src={info.src}
          alt={info.mime}
          loading="lazy"
          decoding="async"
          className="max-h-48 max-w-full rounded border border-border/60 bg-muted/30 object-contain transition-opacity group-hover:opacity-90"
        />
        <span className="mt-0.5 block text-[11px] text-muted-foreground">
          {info.mime} · {formatBytes(info.bytes)}
        </span>
      </button>
      {open && (
        <span
          role="dialog"
          aria-label={info.mime}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
          onClick={() => setOpen(false)}
        >
          <img src={info.src} alt={info.mime} className="max-h-full max-w-full rounded object-contain" />
        </span>
      )}
    </span>
  )
}

function MediaThumb({ info }: { info: MediaInfo }) {
  if (info.kind === 'image') return <ImageThumb info={info} />
  const caption = `${info.mime} · ${formatBytes(info.bytes)}`
  return (
    <span className="my-1 inline-block max-w-full align-top">
      {info.kind === 'audio' ? (
        <audio controls preload="metadata" src={info.src} className="block max-w-full" />
      ) : (
        <video
          controls
          preload="metadata"
          src={info.src}
          className="block max-h-72 max-w-full rounded border border-border/60 bg-muted/30"
        />
      )}
      <span className="mt-0.5 block text-[11px] text-muted-foreground">{caption}</span>
    </span>
  )
}

// ── Paths ─────────────────────────────────────────────────────────────────────

interface PathHit {
  path: string
  suffix: string
}

const isAbsolutePath = (path: string): boolean =>
  /^[A-Za-z]:[\\/]/.test(path) ||
  /^\/(?!\/)/.test(path) ||
  /^~[\\/]/.test(path) ||
  path.startsWith('\\\\')

/**
 * A string that is one path, resolved against the session's working directory when relative.
 * A file needs an extension to be previewable, which is also what keeps a phrase like
 * "and/or" out of the link list.
 */
function wholePath(raw: string, baseDir?: string): PathHit | undefined {
  if (!raw || raw.length > 4096 || /[\r\n]/.test(raw)) return undefined
  if (/^[a-z][\w+.-]*:\/\//i.test(raw)) return undefined
  const lineSuffix = /^(.*?)((?::\d+){1,2})$/.exec(raw)
  const candidate = (lineSuffix ? lineSuffix[1]! : raw).trim()
  const suffix = lineSuffix ? lineSuffix[2]! : ''
  if (!candidate) return undefined

  if (!isAbsolutePath(candidate)) {
    const relative = candidate.replace(/^\.\//, '')
    if (!baseDir || !relative.includes('/') || !/\.[A-Za-z0-9]{1,8}$/.test(relative)) return undefined
    // Spell the join the way the folder is spelled: a Windows base with a `/` glued on gave
    // `C:\…\session/sub/a.md`, a shape no path on that machine has.
    const separator = baseDir.includes('\\') ? '\\' : '/'
    const spelled = relative.replace(/[\\/]+/g, separator)
    return { path: `${baseDir.replace(/[\\/]+$/, '')}${separator}${spelled}`, suffix }
  }
  if (!/\.[A-Za-z0-9]{1,8}$/.test(candidate)) return undefined
  return { path: candidate, suffix }
}

/** The first character of a match must start a path, not continue a word or a URL scheme. */
function startsPath(text: string, start: number, match: string): boolean {
  if (!match.startsWith('/')) return true
  if (match.startsWith('//')) return false
  const previous = start > 0 ? text[start - 1]! : ''
  return previous === '' || /[\s([{'"`:;,=]/.test(previous)
}

// ── Text ──────────────────────────────────────────────────────────────────────

function highlight(text: string, query: string, keyPrefix: string): React.ReactNode {
  const needle = query.trim()
  if (!needle) return text
  const haystack = text.toLowerCase()
  const lowered = needle.toLowerCase()
  const nodes: React.ReactNode[] = []
  let cursor = 0
  let at = haystack.indexOf(lowered)
  let count = 0
  while (at !== -1 && count < 200) {
    if (at > cursor) nodes.push(text.slice(cursor, at))
    nodes.push(
      <mark key={`${keyPrefix}-${at}-${count}`} className="rounded bg-yellow-300/35 px-0.5 text-inherit">
        {text.slice(at, at + lowered.length)}
      </mark>,
    )
    cursor = at + lowered.length
    at = haystack.indexOf(lowered, cursor)
    count += 1
  }
  if (cursor < text.length) nodes.push(text.slice(cursor))
  return nodes
}

function FilePathLink({ raw, hit, ctx }: { raw: string; hit: PathHit; ctx: RenderContext }) {
  return (
    <span className="inline-flex items-baseline gap-0.5">
      <button
        type="button"
        onClick={() => ctx.onOpenFile(hit.path)}
        title={hit.path}
        className="inline-flex items-center gap-0.5 rounded px-0.5 text-sky-700 hover:underline dark:text-sky-400"
      >
        <FileText className="h-3 w-3 shrink-0 self-center" />
        {raw.slice(0, raw.length - hit.suffix.length)}
      </button>
      {hit.suffix && <span className="text-muted-foreground">{hit.suffix}</span>}
    </span>
  )
}

/** Text with file paths as links and search hits marked; images embedded in it stay images. */
function renderText(text: string, ctx: RenderContext): React.ReactNode {
  if (!text) return null
  if (text.length > MAX_SCANNED_TEXT_CHARS) return <span>{text}</span>

  const whole = wholePath(text, ctx.baseDir)
  if (whole) {
    return <FilePathLink raw={text} hit={whole} ctx={ctx} />
  }

  const pieces: React.ReactNode[] = []
  const mediaRe = new RegExp(DATA_URI_MEDIA.source, 'g')
  let cursor = 0
  let mediaMatch: RegExpExecArray | null
  let key = 0
  while ((mediaMatch = mediaRe.exec(text)) !== null) {
    if (mediaMatch.index > cursor) {
      pieces.push(...renderPlainSegment(text.slice(cursor, mediaMatch.index), ctx, `s${key++}`))
    }
    const info = mediaInfo(mediaMatch[0])
    if (info) pieces.push(<MediaThumb key={`m${key++}`} info={info} />)
    else pieces.push(mediaMatch[0])
    cursor = mediaMatch.index + mediaMatch[0].length
  }
  if (cursor < text.length) {
    pieces.push(...renderPlainSegment(text.slice(cursor), ctx, `s${key++}`))
  }
  return pieces
}

function renderPlainSegment(text: string, ctx: RenderContext, key: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = []
  // A URL is not a file path even though it contains slashes and a dotted host.
  const urls = [...text.matchAll(new RegExp(URL.source, 'gi'))].map(
    (match) => [match.index!, match.index! + match[0].length] as const,
  )
  const inUrl = (start: number, length: number): boolean =>
    urls.some(([urlStart, urlEnd]) => start < urlEnd && urlStart < start + length)

  const pathRe = new RegExp(EMBEDDED_PATH.source, 'g')
  let cursor = 0
  let match: RegExpExecArray | null
  let index = 0
  while ((match = pathRe.exec(text)) !== null) {
    if (!startsPath(text, match.index, match[0])) continue
    if (inUrl(match.index, match[0].length)) continue
    if (match.index > cursor) {
      nodes.push(...asArray(highlight(text.slice(cursor, match.index), ctx.query, `${key}-t${index}`)))
    }
    const hit = wholePath(match[0], ctx.baseDir)
    if (hit) nodes.push(<FilePathLink key={`${key}-p${index}`} raw={match[0]} hit={hit} ctx={ctx} />)
    else nodes.push(...asArray(highlight(match[0], ctx.query, `${key}-m${index}`)))
    cursor = match.index + match[0].length
    index += 1
  }
  if (cursor < text.length) {
    nodes.push(...asArray(highlight(text.slice(cursor), ctx.query, `${key}-t${index}`)))
  }
  return nodes
}

const asArray = (value: React.ReactNode): React.ReactNode[] =>
  Array.isArray(value) ? value : [value]

// ── Tree ──────────────────────────────────────────────────────────────────────

function TraceNode({ value, depth, ctx }: { value: unknown; depth: number; ctx: RenderContext }) {
  if (value === null) return <span className="text-muted-foreground">null</span>
  if (value === undefined) return <span className="text-muted-foreground">undefined</span>

  if (typeof value === 'string' || (typeof value === 'object' && !Array.isArray(value))) {
    const media = mediaInfo(value)
    if (media) return <MediaThumb info={media} />
  }

  if (typeof value === 'string') return <StringNode value={value} depth={depth} ctx={ctx} />
  if (typeof value === 'number') return <span className="text-amber-600">{String(value)}</span>
  if (typeof value === 'boolean') return <span className="text-purple-600">{String(value)}</span>
  if (Array.isArray(value)) return <ArrayNode value={value} depth={depth} ctx={ctx} />
  return <ObjectNode value={value as Record<string, unknown>} depth={depth} ctx={ctx} />
}

function StringNode({ value, depth, ctx }: { value: string; depth: number; ctx: RenderContext }) {
  const nested =
    depth < MAX_DEPTH && value.length <= MAX_NESTED_JSON_CHARS ? parseNestedJson(value) : undefined
  if (nested !== undefined) {
    return (
      <div>
        <span className="mr-1 rounded bg-muted px-1 text-[10px] uppercase text-muted-foreground">json</span>
        <TraceNode value={nested} depth={depth + 1} ctx={ctx} />
      </div>
    )
  }
  return <span className="whitespace-pre-wrap break-words text-foreground/90">{renderText(value, ctx)}</span>
}

function parseNestedJson(text: string): unknown | undefined {
  const trimmed = text.trim()
  if (trimmed.length < 2) return undefined
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return undefined
  try {
    return JSON.parse(trimmed)
  } catch {
    return undefined
  }
}

function Toggle({
  open,
  label,
  onToggle,
}: {
  open: boolean
  label: string
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="select-none rounded text-muted-foreground/70 hover:text-foreground"
      aria-expanded={open}
    >
      <span className="inline-block w-3">{open ? '▾' : '▸'}</span>
      {label}
    </button>
  )
}

function ArrayNode({
  value,
  depth,
  ctx,
}: {
  value: unknown[]
  depth: number
  ctx: RenderContext
}) {
  const [open, setOpen] = React.useState(depth < 3)
  if (value.length === 0) return <span className="text-muted-foreground">[]</span>
  return (
    <div>
      <Toggle open={open} label={`[${value.length}]`} onToggle={() => setOpen((current) => !current)} />
      {open && depth < MAX_DEPTH && (
        <div className="ml-3 border-l border-border/50 pl-2">
          {value.map((item, index) => (
            <div key={index} className="flex items-start gap-1">
              <span className="shrink-0 text-muted-foreground/50">{index}:</span>
              <div className="min-w-0 flex-1">
                <TraceNode value={item} depth={depth + 1} ctx={ctx} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function ObjectNode({
  value,
  depth,
  ctx,
}: {
  value: Record<string, unknown>
  depth: number
  ctx: RenderContext
}) {
  const [open, setOpen] = React.useState(depth < 3)
  const entries = Object.entries(value)
  if (entries.length === 0) return <span className="text-muted-foreground">{'{}'}</span>
  return (
    <div>
      <Toggle open={open} label={`{${entries.length}}`} onToggle={() => setOpen((current) => !current)} />
      {open && depth < MAX_DEPTH && (
        <div className="ml-3 border-l border-border/50 pl-2">
          {entries.map(([key, item]) => (
            <div key={key} className="flex items-start gap-1">
              <span className={cn('shrink-0 text-sky-700 dark:text-sky-400')}>{key}:</span>
              <div className="min-w-0 flex-1">
                <TraceNode value={item} depth={depth + 1} ctx={ctx} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
