/**
 * Pure derivations for the request-trace dock.
 *
 * No React, no `window`: the dock's summary, context and todo figures are computed here so they
 * can be unit-tested without mounting the panel. The component only renders what these return.
 */

export interface TraceEntryLike {
  id: string
  kind: 'request' | 'response' | 'tool' | 'egress'
  ts: string
  model?: string
  bytes: number
  placeholders?: Record<string, number>
  usage?: { cacheRead?: number }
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
