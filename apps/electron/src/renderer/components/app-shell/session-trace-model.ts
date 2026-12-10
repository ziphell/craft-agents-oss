/**
 * Pure derivations for the request-trace dock.
 *
 * No React, no `window`: the dock's summary, context and todo figures are computed here so they
 * can be unit-tested without mounting the panel. The component only renders what these return.
 */

export interface TraceEntryLike {
  id: string
  kind: 'request' | 'response' | 'tool' | 'egress' | 'compaction' | 'decision'
  ts: string
  model?: string
  bytes: number
  placeholders?: Record<string, number>
  usage?: { cacheRead?: number }
  /** On a response/tool/egress: the request it answers. */
  for?: string
  /** On a drill-down request: the turn it was made under. */
  parentRequestId?: string
  /** On a drill-down request opened inside a tool call: the model's `tool_use` id. */
  parentToolUseId?: string
  /** On a tool entry: the model's `tool_use` id, which a drill-down can name as its parent. */
  toolUseId?: string
  /** Identity fields: `agentId` / `parentAgentId` are written for subagent entries. */
  agentId?: string
  parentAgentId?: string
  sessionId?: string
  parentSessionId?: string
  origin?: string
}

/** One row of the trace list, placed in its span. */
export interface TraceSpan<T extends TraceEntryLike = TraceEntryLike> {
  entry: T
  /** 0 for a turn; 1 for its responses/tools or a drill-down; 2 for a drill-down's answer. */
  depth: number
}

/**
 * Arrange the newest-first index into spans.
 *
 * A response, tool or egress sits under the request it answers (`for`); a drill-down request sits
 * under the turn it was made for (`parentRequestId`) or under the tool call that opened it
 * (`parentToolUseId`, resolved through that tool entry's `toolUseId`). A parent outside the page
 * (a list limit, or pruning) leaves the entry at the top rather than making it disappear. Children
 * are ordered oldest-first inside a span, so request → answer → tool reads in time order.
 */
export function groupTraceSpans<T extends TraceEntryLike>(entries: readonly T[]): Array<TraceSpan<T>> {
  const byId = new Map(entries.map((entry) => [entry.id, entry]))
  const children = new Map<string, T[]>()
  const roots: T[] = []
  // A tool entry is named by the model's `tool_use` id; a span opened inside it can only name
  // that call, because the entry itself is written when the call ends.
  const toolSpanByUseId = new Map<string, string>()
  for (const entry of entries) {
    if (entry.kind === 'tool' && entry.toolUseId && !toolSpanByUseId.has(entry.toolUseId)) {
      toolSpanByUseId.set(entry.toolUseId, entry.id)
    }
  }

  for (const entry of entries) {
    const toolParentId = entry.parentToolUseId ? toolSpanByUseId.get(entry.parentToolUseId) : undefined
    // The tool call is the closest scope; the turn stays as a fallback for a page that does not
    // include the tool entry.
    const parentId = toolParentId ?? entry.parentRequestId ?? entry.for
    if (parentId && parentId !== entry.id && byId.has(parentId)) {
      const list = children.get(parentId) ?? []
      list.push(entry)
      children.set(parentId, list)
    } else {
      roots.push(entry)
    }
  }

  const spans: Array<TraceSpan<T>> = []
  const seen = new Set<string>()
  const visit = (entry: T, depth: number): void => {
    if (seen.has(entry.id)) return
    seen.add(entry.id)
    spans.push({ entry, depth })
    // The index is newest-first; a span reads top-down, so its children go oldest-first.
    for (const child of [...(children.get(entry.id) ?? [])].reverse()) {
      visit(child, depth + 1)
    }
  }
  for (const root of roots) visit(root, 0)
  // A malformed chain (two entries naming each other) has no root; keep every entry visible.
  for (const entry of entries) visit(entry, 0)
  return spans
}

export interface TraceActivityLike {
  toolName?: string
  toolInput?: Record<string, unknown>
}

export interface TraceTurnLike {
  type: string
  activities?: readonly TraceActivityLike[]
}

export interface TraceFile {
  path: string
  name: string
  /** How many tool calls touched this path. */
  touches: number
}

export interface TraceOverview {
  requests: number
  models: string[]
  bytes: number
  lastTs?: string
}

/** Tools whose input names a file this conversation worked on. */
const FILE_TOOLS = new Set(['Read', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'NotebookRead'])

/** Every file path an activity's input names, across the shapes the backends use. */
export function filePathsOf(input: Record<string, unknown> | undefined): string[] {
  if (!input) return []
  const paths: string[] = []
  const direct = input.file_path ?? input.path ?? input.notebook_path
  if (typeof direct === 'string' && direct) paths.push(direct)
  // Codex-style edits carry a list of changed files.
  if (Array.isArray(input.changes)) {
    for (const change of input.changes) {
      const candidate = (change as { path?: unknown })?.path
      if (typeof candidate === 'string' && candidate) paths.push(candidate)
    }
  }
  return paths
}

/**
 * Unique files touched by file tools, most recently touched first, capped at `limit`.
 *
 * A path that is touched again moves to the front: the order answers "what was this conversation
 * last working on", not "what did it see first".
 */
export function collectContextFiles(turns: readonly TraceTurnLike[], limit = 20): TraceFile[] {
  const seen = new Map<string, TraceFile>()
  for (const turn of turns) {
    if (turn.type !== 'assistant') continue
    for (const activity of turn.activities ?? []) {
      if (!activity.toolName || !FILE_TOOLS.has(activity.toolName)) continue
      for (const path of filePathsOf(activity.toolInput)) {
        const existing = seen.get(path)
        if (existing) {
          existing.touches += 1
          // Re-insert so insertion order tracks the latest touch.
          seen.delete(path)
          seen.set(path, existing)
        } else {
          seen.set(path, { path, name: path.split(/[\\/]/).pop() || path, touches: 1 })
        }
      }
    }
  }
  return Array.from(seen.values()).reverse().slice(0, limit)
}

/**
 * A tool body as the model saw it.
 *
 * A tool entry keeps both sides: `input`/`result` are what the tool actually received and
 * returned, `maskedInput`/`modelResult` are the same call as the model read it. This swaps the
 * masked copy into the ordinary key and drops the duplicate, so the panel can toggle between
 * the two without inventing a second layout. `undefined` when the body has no masked copy.
 */
export function maskedTraceBody(text: string | undefined): string | undefined {
  if (!text) return undefined
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return undefined
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined

  const body = value as Record<string, unknown>
  const maskedInput = body.maskedInput
  const modelResult = body.modelResult
  if (maskedInput === undefined && modelResult === undefined) return undefined

  const masked: Record<string, unknown> = { ...body }
  delete masked.maskedInput
  delete masked.modelResult
  if (maskedInput !== undefined) masked.input = maskedInput
  if (modelResult !== undefined) masked.result = modelResult
  return JSON.stringify(masked)
}

/** One line's worth of what the trace contains. */
export function summarizeTrace(entries: readonly TraceEntryLike[]): TraceOverview {
  const models = new Set<string>()
  let requests = 0
  let bytes = 0
  let lastTs: string | undefined
  for (const entry of entries) {
    if (entry.kind === 'request') requests += 1
    if (entry.model) models.add(entry.model)
    bytes += entry.bytes
    if (!lastTs || entry.ts > lastTs) lastTs = entry.ts
  }
  return { requests, models: Array.from(models), bytes, lastTs }
}

/** Masking placeholders summed across the trace, largest first. */
export function sumPlaceholders(entries: readonly TraceEntryLike[]): Array<[string, number]> {
  const totals = new Map<string, number>()
  for (const entry of entries) {
    for (const [key, value] of Object.entries(entry.placeholders ?? {})) {
      totals.set(key, (totals.get(key) ?? 0) + value)
    }
  }
  return Array.from(totals.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}

/** The newest response's cache figure; the trace index is newest first. */
export function latestCacheRead(entries: readonly TraceEntryLike[]): number | undefined {
  for (const entry of entries) {
    if (entry.usage?.cacheRead !== undefined) return entry.usage.cacheRead
  }
  return undefined
}
