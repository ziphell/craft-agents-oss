/**
 * A conversation's request trace, in the side panel.
 *
 * Two panes in one tab, because the two questions come in that order: *which turn* (the list —
 * time, model, how many placeholders, whether anything leaked) and *what exactly was sent* (the
 * body, with image bytes elided so a page of base64 cannot make the panel useless).
 *
 * Read-only on purpose. The trace is evidence; the two things a person does with evidence are
 * look and clear, and clearing lives in Settings → where the cost of keeping it is shown.
 */

import * as React from 'react'
import { RefreshCw, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

interface Entry {
  id: string
  for?: string
  kind: 'request' | 'response'
  ts: string
  model?: string
  backend?: string
  bytes: number
  addedText?: string
  placeholders?: Record<string, number>
  residual?: number
  status?: string
  stopReason?: string
  ms?: number
  usage?: { tokIn?: number; tokOut?: number; cacheRead?: number; cacheWrite?: number }
  preview: string
}

const clock = (iso: string): string =>
  new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })

const kb = (bytes: number): string => (bytes >= 1024 ? `${Math.round(bytes / 1024)} KB` : `${bytes} B`)

export function SessionTracePanel({ sessionId }: { sessionId: string }) {
  const [entries, setEntries] = React.useState<Entry[] | undefined>(undefined)
  const [problem, setProblem] = React.useState<string | undefined>(undefined)
  const [selected, setSelected] = React.useState<{ id: string; text: string } | undefined>(undefined)
  const [loadingEntry, setLoadingEntry] = React.useState(false)
  const [query, setQuery] = React.useState('')
  const [hits, setHits] = React.useState<Array<{ id: string; ts: string; model?: string; snippet: string }> | undefined>(undefined)
  const [searching, setSearching] = React.useState(false)

  const refresh = React.useCallback(async () => {
    try {
      const result = await window.electronAPI.traceList({ sessionId, limit: 200 })
      if (!result.ok) {
        setProblem(result.message ?? 'Could not read the trace')
        return
      }
      setProblem(undefined)
      setEntries(result.entries ?? [])
    } catch (error) {
      setProblem((error as Error).message)
    }
  }, [sessionId])

  React.useEffect(() => {
    void refresh()
  }, [refresh])

  /**
   * Search the bodies, not the rows.
   *
   * The list only knows what a turn *added*; a phrase from the middle of a prompt or from a tool
   * result lives in the body. Scoped to this session, so it costs one pass over one conversation.
   */
  React.useEffect(() => {
    const needle = query.trim()
    if (!needle) {
      setHits(undefined)
      return
    }
    let alive = true
    setSearching(true)
    const timer = setTimeout(() => {
      void window.electronAPI
        .traceSearch({ sessionId, query: needle, limit: 50 })
        .then((result) => {
          if (!alive) return
          setHits(result.ok ? (result.hits ?? []) : [])
          if (!result.ok) setProblem(result.message ?? 'Search failed')
        })
        .finally(() => {
          if (alive) setSearching(false)
        })
    }, 200)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [query, sessionId])

  const open = async (entry: { id: string }) => {
    setLoadingEntry(true)
    try {
      const result = await window.electronAPI.traceEntry({ sessionId, id: entry.id })
      setSelected(result.ok && result.text !== undefined ? { id: entry.id, text: result.text } : undefined)
      if (!result.ok) setProblem(result.message ?? 'Could not read that entry')
    } finally {
      setLoadingEntry(false)
    }
  }

  const current = selected ? entries?.find((e) => e.id === selected.id) : undefined

  return (
    <div className="flex h-full min-h-0">
      {/* The list: one row per exchange, newest first. */}
      <div className="flex w-64 shrink-0 flex-col border-r border-border/60">
        <div className="flex items-center justify-between px-2 py-1.5">
          <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
            {entries ? `${entries.length} entries` : 'Trace'}
          </span>
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => void refresh()} title="Refresh">
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="relative px-2 pb-1.5">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search this conversation"
            className="h-6 w-full rounded border border-border/60 bg-background pl-6 pr-6 text-[11px] outline-none focus:border-foreground/30"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              title="Clear"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {problem && <p className="px-2 py-1 text-xs text-destructive">{problem}</p>}
          {entries?.length === 0 && (
            <p className="px-2 py-1 text-xs text-muted-foreground">
              Nothing yet. The trace starts with the next turn.
            </p>
          )}
          {searching && <p className="px-2 py-1 text-[11px] text-muted-foreground">Searching…</p>}
          {hits && !searching && hits.length === 0 && (
            <p className="px-2 py-1 text-[11px] text-muted-foreground">No turn in this conversation contains that.</p>
          )}
          {hits?.map((hit) => (
            <button
              key={hit.id}
              type="button"
              onClick={() => void open(hit)}
              className={cn(
                'block w-full border-b border-border/40 px-2 py-1.5 text-left text-xs hover:bg-muted/60',
                selected?.id === hit.id && 'bg-muted',
              )}
            >
              <span className="font-mono text-[11px] text-muted-foreground">{clock(hit.ts)}</span>
              <div className="mt-0.5 line-clamp-3 text-foreground/80">{hit.snippet}</div>
            </button>
          ))}
          {!hits && entries?.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => void open(entry)}
              className={cn(
                'block w-full border-b border-border/40 px-2 py-1.5 text-left text-xs hover:bg-muted/60',
                selected?.id === entry.id && 'bg-muted',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-muted-foreground">{clock(entry.ts)}</span>
                <span className={cn('rounded px-1 text-[10px]', entry.kind === 'request' ? 'bg-blue-500/15 text-blue-600' : 'bg-emerald-500/15 text-emerald-600')}>
                  {entry.kind}
                </span>
              </div>
              <div className="mt-0.5 truncate text-foreground/80">
                {entry.addedText?.trim() || entry.preview || entry.model || entry.id}
              </div>
              <div className="mt-0.5 flex flex-wrap gap-x-2 text-[10px] text-muted-foreground">
                {entry.placeholders && <span>{Object.entries(entry.placeholders).map(([k, v]) => `${k}:${v}`).join(' ')}</span>}
                {entry.residual !== undefined && (
                  <span className={entry.residual > 0 ? 'text-destructive' : ''}>residual:{entry.residual}</span>
                )}
                {entry.usage?.cacheRead !== undefined && <span>cache:{entry.usage.cacheRead}</span>}
                {entry.ms !== undefined && <span>{entry.ms}ms</span>}
                <span>{kb(entry.bytes)}</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* The body: what the model actually read, or what it answered. */}
      <div className="min-h-0 flex-1 overflow-auto bg-muted/20">
        {loadingEntry && <p className="p-3 text-xs text-muted-foreground">Loading…</p>}
        {!loadingEntry && !selected && (
          <p className="p-3 text-xs text-muted-foreground">Pick an entry to see exactly what crossed the wire.</p>
        )}
        {!loadingEntry && selected && (
          <div className="p-3">
            {current && (
              <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                <span className="font-mono">{current.id}</span>
                {current.model && <span>{current.model}</span>}
                {current.status && <span>status:{current.status}</span>}
                {current.stopReason && <span>stop:{current.stopReason}</span>}
                {current.residual !== undefined && current.residual > 0 && (
                  <span className="text-destructive">residual {current.residual} — masking missed something</span>
                )}
              </div>
            )}
            <pre className="whitespace-pre-wrap break-words font-mono text-[11.5px] leading-relaxed">{selected.text}</pre>
          </div>
        )}
      </div>
    </div>
  )
}
