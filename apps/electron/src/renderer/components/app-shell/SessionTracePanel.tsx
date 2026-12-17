/**
 * A conversation's request trace, in the trace dock.
 *
 * The dock is narrow, so the panel is one column: a searchable list of turns, and — when a turn is
 * opened — its body in a detail view with a way back. The old two-pane split gave the list and the
 * body half the width each, which left both unreadable in a narrow column.
 *
 * The type scale matches the rest of the app (13px rows, 12px meta). It is a summary a person reads,
 * not a debugger dump, so nothing here shrinks below 11px to make more rows fit.
 *
 * The trace is evidence; the two things a person does with evidence are look and clear. Both live
 * here, in the overview: what it costs on disk, and the one button that removes it.
 */

import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { useStore } from 'jotai'
import { ArrowLeft, Check, ChevronDown, ChevronRight, Circle, CircleDot, FileText, RefreshCw, Search, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { describeFileContextMenu, groupMessagesByTurn, type TodoItem } from '@craft-agent/ui'
import { parseTraceBody, TraceEntryView } from './trace-entry-view'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { useAppShellContext } from '@/context/AppShellContext'
import { sessionAtomFamily } from '@/atoms/sessions'
import * as storage from '@/lib/local-storage'
import {
  collectContextFiles,
  groupTraceSpans,
  latestCacheRead,
  maskedTraceBody,
  summarizeTrace,
  sumPlaceholders,
} from './session-trace-model'

interface Entry {
  id: string
  for?: string
  kind: 'request' | 'response' | 'tool' | 'egress' | 'compaction' | 'decision'
  ts: string
  model?: string
  backend?: string
  origin?: 'main' | 'call_llm' | 'mini' | 'understand' | 'ask_model' | 'asr' | 'tts' | 'audio' | 'subagent' | 'compaction' | 'decision'
  parentRequestId?: string
  /** On a drill-down opened inside a tool call: the model's `tool_use` id. */
  parentToolUseId?: string
  /** Reserved identity fields; subagent / cross-session trace is not recorded yet. */
  agentId?: string
  parentAgentId?: string
  sessionId?: string
  parentSessionId?: string
  bytes: number
  addedText?: string
  placeholders?: Record<string, number>
  status?: string
  stopReason?: string
  ms?: number
  usage?: { tokIn?: number; tokOut?: number; cacheRead?: number; cacheWrite?: number }
  toolName?: string
  toolUseId?: string
  toolStatus?: 'ok' | 'error' | 'interrupted'
  toolMs?: number
  /** On an egress entry: which surface the tool call left through. */
  egressTarget?: 'file' | 'mcp' | 'llm' | 'web' | 'local'
  /** On a spawn_session tool entry: the conversation it created. */
  childSessionId?: string
  /** On a compaction entry: what caused it and the context size around it. */
  compactionTrigger?: 'manual' | 'auto'
  tokensBefore?: number
  tokensAfter?: number
  /** On a decision entry: which host feature asked, and the decisions.jsonl record it produced. */
  decisionFeature?: string
  decisionId?: string
  preview: string
}

const KIND_STYLES: Record<Entry['kind'], string> = {
  request: 'bg-blue-500/15 text-blue-600',
  response: 'bg-emerald-500/15 text-emerald-600',
  tool: 'bg-amber-500/15 text-amber-600',
  egress: 'bg-violet-500/15 text-violet-600',
  compaction: 'bg-sky-500/15 text-sky-600',
  decision: 'bg-teal-500/15 text-teal-600',
}

const KINDS: Array<Entry['kind']> = ['request', 'response', 'tool', 'egress', 'compaction', 'decision']
const ORIGINS: Array<NonNullable<Entry['origin']>> = [
  'main', 'call_llm', 'mini', 'understand', 'ask_model', 'asr', 'tts', 'audio', 'subagent', 'compaction', 'decision',
]
/** One page of rows; "load more" grows this, as a log table's page size does. */
const PAGE_SIZE = 200
const MAX_ROWS = 2000

const clock = (iso: string): string =>
  new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })

/** Input/output tokens in one compact pair; absent when the backend reported no usage. */
const tokensOf = (usage: Entry['usage']): string | undefined => {
  if (!usage) return undefined
  const parts: string[] = []
  if (usage.tokIn !== undefined) parts.push(`↑${usage.tokIn}`)
  if (usage.tokOut !== undefined) parts.push(`↓${usage.tokOut}`)
  return parts.length > 0 ? parts.join(' ') : undefined
}

/** A size a person can weigh at a glance. */
const formatBytes = (bytes: number): string => {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

interface TraceUsage {
  entries: number
  days: number
  bytes: number
}

/** Frame-level totals from the index; they do not change with the page or the filter. */
interface TraceSummary {
  requests: number
  models: string[]
  lastTs?: string
  placeholders: Record<string, number>
  cacheRead?: number
}

/** A JSON body is far easier to read indented; anything else is left as it came. */
function prettyJson(text: string | undefined): string {
  if (!text) return ''
  const trimmed = text.trim()
  if (!(trimmed.startsWith('{') || trimmed.startsWith('['))) return text
  try {
    return JSON.stringify(JSON.parse(trimmed), null, 2)
  } catch {
    return text
  }
}

interface HighlightSpan {
  start: number
  end: number
}

function findMatches(text: string, query: string, limit = 300): HighlightSpan[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return []
  const haystack = text.toLowerCase()
  const spans: HighlightSpan[] = []
  let index = haystack.indexOf(needle)
  while (index !== -1 && spans.length < limit) {
    spans.push({ start: index, end: index + needle.length })
    index = haystack.indexOf(needle, index + needle.length)
  }
  return spans
}

function renderHighlights(text: string, highlights: HighlightSpan[]): React.ReactNode[] {
  const nodes: React.ReactNode[] = []
  let cursor = 0
  highlights.forEach((highlight, index) => {
    if (highlight.start < cursor) return
    if (highlight.start > cursor) nodes.push(text.slice(cursor, highlight.start))
    nodes.push(
      <mark
        key={`${highlight.start}-${index}`}
        className="rounded bg-yellow-300/35 px-0.5 text-inherit"
      >
        {text.slice(highlight.start, highlight.end)}
      </mark>,
    )
    cursor = highlight.end
  })
  if (cursor < text.length) nodes.push(text.slice(cursor))
  return nodes
}

function TodoIcon({ status }: { status: TodoItem['status'] }) {
  if (status === 'completed') return <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
  if (status === 'in_progress') return <CircleDot className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
  if (status === 'interrupted') return <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
  return <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />
}

type TraceSections = { todos: boolean; context: boolean; entries: boolean }

const SECTIONS_DEFAULT: TraceSections = { todos: true, context: true, entries: true }

function readSections(): TraceSections {
  return {
    ...SECTIONS_DEFAULT,
    ...storage.get<Partial<TraceSections>>(storage.KEYS.tracePanelSections, {}),
  }
}

/** Above this, highlighting costs more than it helps; the body is shown as plain text. */
const MAX_HIGHLIGHT_CHARS = 400_000

/**
 * Read the session on a slower cadence than the live transcript.
 *
 * This panel is an audit view, not the chat. Subscribing to every streamed token would re-group
 * the whole conversation several times a second; reading the atom on a timer keeps that work to
 * roughly one pass per interval and leaves the transcript's own rendering unblocked.
 */
function useThrottledSession(sessionId: string, intervalMs = 1500) {
  const store = useStore()
  const sessionAtom = React.useMemo(() => sessionAtomFamily(sessionId), [sessionId])
  const [session, setSession] = React.useState(() => store.get(sessionAtom))

  React.useEffect(() => {
    setSession(store.get(sessionAtom))
    const timer = window.setInterval(() => {
      const next = store.get(sessionAtom)
      setSession((current) => (current === next ? current : next))
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [store, sessionAtom, intervalMs])

  return session
}

export function SessionTracePanel({ sessionId }: { sessionId: string }) {
  const { t } = useTranslation()
  const session = useThrottledSession(sessionId)
  const { onOpenFile, workspaces } = useAppShellContext()
  const [entries, setEntries] = React.useState<Entry[] | undefined>(undefined)
  const [total, setTotal] = React.useState<number | undefined>(undefined)
  const [traceSummary, setTraceSummary] = React.useState<TraceSummary | undefined>(undefined)
  const [kindFilter, setKindFilter] = React.useState<'all' | Entry['kind']>('all')
  const [originFilter, setOriginFilter] = React.useState<'all' | NonNullable<Entry['origin']>>('all')
  const [limit, setLimit] = React.useState(PAGE_SIZE)
  const [problem, setProblem] = React.useState<string | undefined>(undefined)
  const [traceUsage, setTraceUsage] = React.useState<TraceUsage | undefined>(undefined)
  const [clearing, setClearing] = React.useState(false)
  const [view, setView] = React.useState<'list' | 'detail'>('list')
  const [detailId, setDetailId] = React.useState<string | null>(null)
  const [detailText, setDetailText] = React.useState<string | undefined>(undefined)
  const [detailQuery, setDetailQuery] = React.useState('')
  const [bodyMode, setBodyMode] = React.useState<'preview' | 'raw'>('preview')
  // A tool entry carries both sides; the model-facing copy is the default because it is what
  // masking actually produced at the time. Plaintext is the opt-in comparison.
  const [bodyVariant, setBodyVariant] = React.useState<'actual' | 'masked'>('masked')
  const [loadingEntry, setLoadingEntry] = React.useState(false)
  const [query, setQuery] = React.useState('')
  const [hits, setHits] = React.useState<Array<{ id: string; ts: string; model?: string; snippet: string }> | undefined>(undefined)
  const [searching, setSearching] = React.useState(false)
  const [sections, setSections] = React.useState<TraceSections>(readSections)
  const listScrollRef = React.useRef<HTMLDivElement>(null)
  const savedScrollRef = React.useRef(0)

  // A relative path in a tool input is relative to where the turn ran; the workspace root is
  // the fallback for sessions that never picked their own directory.
  const traceBaseDir = React.useMemo(() => {
    if (session?.workingDirectory) return session.workingDirectory
    const workspace = session ? workspaces.find((item) => item.id === session.workspaceId) : undefined
    return workspace?.rootPath
  }, [session?.workingDirectory, session?.workspaceId, workspaces])

  const toggleSection = React.useCallback((key: keyof TraceSections) => {
    setSections((current) => {
      const next = { ...current, [key]: !current[key] }
      storage.set(storage.KEYS.tracePanelSections, next)
      return next
    })
  }, [])

  // Overview: frame-level totals from the index, independent of the page and the filter.
  const overview = React.useMemo(
    () => traceSummary ?? summarizeTrace(entries ?? []),
    [traceSummary, entries],
  )

  // Grouping is derived from the page; recompute it only when the rows change, not on every
  // poll tick or unrelated state update.
  const groupedEntries = React.useMemo(
    () => (entries ? groupTraceSpans(entries) : []),
    [entries],
  )

  // Context occupancy: the session's own snapshot, with the window as a fallback.
  const usage = session?.tokenUsage
  const snapshot = usage?.contextUsage
  const contextPercent = (() => {
    const used = snapshot?.usedTokens
    if (typeof used === 'number' && snapshot?.limitTokens) {
      return Math.min(100, Math.round((used / snapshot.limitTokens) * 100))
    }
    if (usage?.contextWindow) {
      return Math.min(100, Math.round((usage.inputTokens / usage.contextWindow) * 100))
    }
    return undefined
  })()

  // The plan the conversation is on: the most recent turn that wrote one.
  const turns = React.useMemo(
    () => (session?.messages ? groupMessagesByTurn(session.messages) : []),
    [session?.messages],
  )
  const todos = React.useMemo(() => {
    for (let index = turns.length - 1; index >= 0; index -= 1) {
      const turn = turns[index]
      if (turn.type === 'assistant' && turn.todos && turn.todos.length > 0) return turn.todos
    }
    return undefined
  }, [turns])
  const todosDone = todos?.filter((todo) => todo.status === 'completed').length ?? 0

  // What the conversation worked on: unique files touched by its tools, most recent first.
  const contextFiles = React.useMemo(() => collectContextFiles(turns), [turns])

  // Masking placeholders the model saw, summed across the whole trace.
  const placeholderTotals = React.useMemo(
    () => traceSummary
      ? Object.entries(traceSummary.placeholders).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      : sumPlaceholders(entries ?? []),
    [traceSummary, entries],
  )

  const placeholderCount = placeholderTotals.reduce((sum, [, value]) => sum + value, 0)

  // The newest response's cache figure; the index is newest first.
  const cacheRead = traceSummary?.cacheRead ?? latestCacheRead(entries ?? [])

  const hasContext = contextFiles.length > 0 || placeholderTotals.length > 0 || cacheRead !== undefined

  // Pi has no TodoWrite: its plan is a document and its task DAG lives on the board. Only offer
  // the todo section where the backend actually produces todos (or one already exists).
  const backend = entries?.find((entry) => entry.backend)?.backend
  const showTodos = Boolean(todos && todos.length > 0) || backend === 'claude'

  const refresh = React.useCallback(async () => {
    try {
      const result = await window.electronAPI.traceList({
        sessionId,
        limit,
        ...(kindFilter !== 'all' ? { kind: kindFilter } : {}),
        ...(originFilter !== 'all' ? { origin: originFilter } : {}),
      })
      if (!result.ok) {
        setProblem(result.message ?? t('chat.trace.readTraceFailed'))
        return
      }
      setProblem(undefined)
      setTotal(result.total)
      setTraceSummary(result.summary)
      setEntries((current) => {
        const next = result.entries ?? []
        // Polling returns the same index most of the time; keep the old array so React bails out.
        if (
          current &&
          current.length === next.length &&
          current[0]?.id === next[0]?.id &&
          current[current.length - 1]?.id === next[next.length - 1]?.id
        ) {
          return current
        }
        return next
      })
    } catch (error) {
      setProblem((error as Error).message)
    }
  }, [sessionId, t, limit, kindFilter, originFilter])

  /** The trace's footprint on disk: the one number that makes it worth clearing. */
  const refreshTraceUsage = React.useCallback(async () => {
    try {
      const result = await window.electronAPI.traceUsage(sessionId)
      if (result.ok && result.usage) setTraceUsage(result.usage)
    } catch {
      // The list already reports trace failures; a missing size is not worth a second banner.
    }
  }, [sessionId])

  React.useEffect(() => {
    void refresh()
    void refreshTraceUsage()
  }, [refresh, refreshTraceUsage])

  const clear = React.useCallback(async () => {
    if (!traceUsage || traceUsage.entries === 0) return
    if (!window.confirm(t('chat.trace.clearConfirm'))) return
    setClearing(true)
    try {
      // `keepDays: 0` removes everything; the answer carries the usage afterwards, so the
      // overview never has to guess what the deletion did.
      const result = await window.electronAPI.tracePrune({ sessionId, keepDays: 0 })
      if (!result.ok) {
        toast.error(result.message ?? t('chat.trace.clearFailed'))
        return
      }
      setEntries([])
      setQuery('')
      setHits(undefined)
      setTraceUsage(result.usage)
      toast.success(t('chat.trace.cleared', { count: result.deletedDays?.length ?? 0 }))
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setClearing(false)
    }
  }, [sessionId, traceUsage, t])

  /**
   * Keep the list live while the conversation is working.
   *
   * The trace is written by the backend as each request/response lands, so an open panel has to
   * look again to see it. Poll only while the agent is processing (a turn can make several requests
   * through tool calls), and take one final look when it goes idle so the last response is listed.
   * Idle sessions cost nothing.
   */
  const processing = session?.isProcessing ?? false
  const processingRef = React.useRef(processing)
  React.useEffect(() => {
    const was = processingRef.current
    processingRef.current = processing
    if (!processing) {
      if (was) {
        void refresh()
        void refreshTraceUsage()
      }
      return
    }
    const timer = window.setInterval(() => {
      void refresh()
    }, 2000)
    return () => window.clearInterval(timer)
  }, [processing, refresh, refreshTraceUsage])

  // A different conversation is a different trace: go back to its list, unfiltered.
  React.useEffect(() => {
    setView('list')
    setDetailId(null)
    setDetailText(undefined)
    setQuery('')
    setHits(undefined)
    setDetailQuery('')
    setBodyMode('preview')
    setBodyVariant('masked')
    setTraceUsage(undefined)
    setTraceSummary(undefined)
    setTotal(undefined)
    setKindFilter('all')
    setOriginFilter('all')
    setLimit(PAGE_SIZE)
    savedScrollRef.current = 0
  }, [sessionId])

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
          if (!result.ok) setProblem(result.message ?? t('chat.trace.searchFailed'))
        })
        .finally(() => {
          if (alive) setSearching(false)
        })
    }, 200)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [query, sessionId, t])

  const open = React.useCallback(async (entry: { id: string }) => {
    // The list unmounts while the detail is shown, so remember where it was.
    savedScrollRef.current = listScrollRef.current?.scrollTop ?? 0
    setProblem(undefined)
    setView('detail')
    setDetailId(entry.id)
    setDetailText(undefined)
    setDetailQuery('')
    setBodyMode('preview')
    setBodyVariant('masked')
    setLoadingEntry(true)
    try {
      const result = await window.electronAPI.traceEntry({ sessionId, id: entry.id })
      setDetailText(result.ok && result.text !== undefined ? result.text : undefined)
      if (!result.ok) setProblem(result.message ?? t('chat.trace.readEntryFailed'))
    } finally {
      setLoadingEntry(false)
    }
  }, [sessionId, t])

  const back = React.useCallback(() => {
    setView('list')
    setDetailId(null)
    setDetailText(undefined)
    setDetailQuery('')
    setBodyMode('preview')
    setBodyVariant('masked')
    setLoadingEntry(false)
  }, [])

  // Coming back restores the list where it was, not at the top.
  React.useLayoutEffect(() => {
    if (view === 'list' && listScrollRef.current) {
      listScrollRef.current.scrollTop = savedScrollRef.current
    }
  }, [view])

  // Escape is the way back on a keyboard, like any pushed detail view.
  React.useEffect(() => {
    if (view !== 'detail') return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') back()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [view, back])

  const current = detailId ? entries?.find((entry) => entry.id === detailId) : undefined

  // A tool entry keeps both sides of the mask boundary. The masked copy is the default — it is
  // what the turn actually produced — and plaintext is only reachable when a masked copy exists
  // to switch away from.
  const maskedBodyText = React.useMemo(() => maskedTraceBody(detailText), [detailText])
  const hasMaskedBody = maskedBodyText !== undefined
  const shownText = bodyVariant === 'masked' && maskedBodyText !== undefined ? maskedBodyText : detailText

  // The body is JSON; indent it for reading.
  const formattedText = React.useMemo(() => prettyJson(shownText), [shownText])
  // A JSON body is shown as a tree by default: blocks read as blocks, and an image block is the
  // picture rather than its base64. Bodies that do not parse stay in the raw view.
  const parsedBody = React.useMemo(() => parseTraceBody(shownText), [shownText])
  const canPreview = parsedBody !== undefined
  const showPreview = canPreview && bodyMode === 'preview'
  const canHighlight = formattedText.length <= MAX_HIGHLIGHT_CHARS
  // Typing stays responsive: the heavy scan runs on the deferred value.
  const deferredQuery = React.useDeferredValue(detailQuery)
  const searchMatches = React.useMemo(
    () => (canHighlight ? findMatches(formattedText, deferredQuery) : []),
    [canHighlight, formattedText, deferredQuery],
  )
  const matchCount = searchMatches.length
  const highlightedBody = React.useMemo(
    () => renderHighlights(formattedText, searchMatches),
    [formattedText, searchMatches],
  )

  if (view === 'detail') {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border/50 px-3">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0"
            onClick={back}
            title={t('chat.trace.back')}
            aria-label={t('chat.trace.back')}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-0 truncate font-mono text-xs text-muted-foreground">{detailId}</span>
          {current?.model && (
            <span className="shrink-0 truncate text-xs text-muted-foreground">{current.model}</span>
          )}
          {current?.toolName && (
            <span className="shrink-0 truncate text-xs text-muted-foreground">{current.toolName}</span>
          )}
          <div className="flex-1" />
          {current && (
            <span
              className={cn(
                'shrink-0 rounded px-1.5 py-0.5 text-[11px]',
                KIND_STYLES[current.kind],
              )}
            >
              {current.kind}
            </span>
          )}
        </div>

        {/* Find anything in a large body; matches are highlighted below. */}
        <div className="flex shrink-0 items-center gap-2 border-b border-border/50 px-3 py-1.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={detailQuery}
              onChange={(event) => setDetailQuery(event.target.value)}
              placeholder={t('chat.trace.searchInBody')}
              className="h-7 w-full rounded border border-border/60 bg-background pl-7 pr-7 text-xs outline-none focus:border-foreground/30"
            />
            {detailQuery && (
              <button
                type="button"
                onClick={() => setDetailQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                title={t('chat.trace.clear')}
                aria-label={t('chat.trace.clear')}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {detailQuery && (
            <span className="shrink-0 text-[11px] text-muted-foreground">
              {t('chat.trace.matchCount', { count: matchCount })}
            </span>
          )}
          {hasMaskedBody && (
            <div className="flex shrink-0 items-center rounded border border-border/60 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setBodyVariant('masked')}
                title={t('chat.trace.maskedHint')}
                className={cn(
                  'rounded px-1.5 py-0.5',
                  bodyVariant === 'masked'
                    ? 'bg-muted text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t('chat.trace.masked')}
              </button>
              <button
                type="button"
                onClick={() => setBodyVariant('actual')}
                title={t('chat.trace.actualHint')}
                className={cn(
                  'rounded px-1.5 py-0.5',
                  bodyVariant === 'actual'
                    ? 'bg-muted text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t('chat.trace.actual')}
              </button>
            </div>
          )}
          {canPreview && (
            <div className="flex shrink-0 items-center rounded border border-border/60 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setBodyMode('preview')}
                className={cn(
                  'rounded px-1.5 py-0.5',
                  bodyMode === 'preview'
                    ? 'bg-muted text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t('chat.trace.preview')}
              </button>
              <button
                type="button"
                onClick={() => setBodyMode('raw')}
                className={cn(
                  'rounded px-1.5 py-0.5',
                  bodyMode === 'raw'
                    ? 'bg-muted text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t('chat.trace.raw')}
              </button>
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-auto bg-muted/20">
          {loadingEntry && <p className="p-4 text-[13px] text-muted-foreground">{t('chat.trace.loading')}</p>}
          {!loadingEntry && detailText === undefined && (
            <p className="p-4 text-[13px] text-muted-foreground">{problem ?? t('chat.trace.readEntryFailed')}</p>
          )}
          {!loadingEntry && detailText !== undefined && (
            <div className="p-4">
              {current && (
                <div className="mb-3 flex flex-wrap items-center gap-2 text-[11.5px] text-muted-foreground">
                  <span className="font-mono">{clock(current.ts)}</span>
                  {current.toolUseId && <span className="font-mono">{current.toolUseId}</span>}
                  {current.egressTarget && <span>egress:{current.egressTarget}</span>}
                  {current.compactionTrigger && <span>compaction:{current.compactionTrigger}</span>}
                  {current.decisionFeature && <span>decision:{current.decisionFeature}</span>}
                  {current.decisionId && <span className="font-mono">{current.decisionId}</span>}
                  {current.tokensBefore !== undefined && <span>tokens:{current.tokensBefore}</span>}
                  {current.tokensAfter !== undefined && <span>tokens→{current.tokensAfter}</span>}
                  {current.origin && <span>origin:{current.origin}</span>}
                  {current.parentRequestId && <span className="font-mono">parent:{current.parentRequestId}</span>}
                  {current.status && <span>status:{current.status}</span>}
                  {current.toolStatus && <span>status:{current.toolStatus}</span>}
                  {current.stopReason && <span>stop:{current.stopReason}</span>}
                  {current.ms !== undefined && <span>{current.ms}ms</span>}
                  {current.toolMs !== undefined && <span>{current.toolMs}ms</span>}
                  {tokensOf(current.usage) && <span>tokens:{tokensOf(current.usage)}</span>}
                  {current.usage?.cacheRead !== undefined && <span>cache:{current.usage.cacheRead}</span>}
                </div>
              )}
              {!canHighlight && !showPreview && (
                <p className="mb-2 text-[11.5px] text-muted-foreground">
                  {t('chat.trace.tooLargeToHighlight')}
                </p>
              )}
              {showPreview ? (
                <TraceEntryView
                  value={parsedBody}
                  query={deferredQuery}
                  onOpenFile={onOpenFile}
                  baseDir={traceBaseDir}
                />
              ) : (
                <pre className="whitespace-pre-wrap break-words font-mono text-[12.5px] leading-relaxed">
                  {highlightedBody}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Overview — always visible; what this conversation did at a glance, and what it costs. */}
      <div className="shrink-0 border-b border-border/40 px-3 pb-2.5 pt-3">
        <div className="flex items-center gap-2">
          <div className="text-xs font-medium text-muted-foreground">
            {t('chat.trace.overview')}
          </div>
          <div className="flex-1" />
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground"
            onClick={() => void clear()}
            disabled={clearing || !traceUsage || traceUsage.entries === 0}
            title={t('chat.trace.clearTrace')}
            aria-label={t('chat.trace.clearTrace')}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
        <div className="mt-1 flex flex-wrap gap-x-2.5 text-[12.5px] text-muted-foreground">
          {entries !== undefined && <span>{t('chat.trace.turnCount', { count: overview.requests })}</span>}
          {overview.models.length > 0 && (
            <span className="min-w-0 truncate text-foreground/75">
              {overview.models[0]}{overview.models.length > 1 ? ` +${overview.models.length - 1}` : ''}
            </span>
          )}
        </div>
        {(contextPercent !== undefined || overview.lastTs) && (
          <div className="mt-1 flex flex-wrap gap-x-2.5 text-[11px] text-muted-foreground/75">
            {contextPercent !== undefined && (
              <span>{t('chat.trace.contextUsage', { percent: contextPercent })}</span>
            )}
            {overview.lastTs && <span>{t('chat.trace.lastActivity', { time: clock(overview.lastTs) })}</span>}
          </div>
        )}
        {traceUsage && (
          <div className="mt-1 text-[11px] text-muted-foreground/75">
            {t('chat.trace.usageSummary', {
              entries: traceUsage.entries,
              days: traceUsage.days,
              size: formatBytes(traceUsage.bytes),
            })}
          </div>
        )}
      </div>

      {/* The plan — only where the backend actually produces todos. Pi has no TodoWrite: its
          plan is a document and its task DAG lives on the board, not here. */}
      {showTodos && (
      <div className="shrink-0 border-b border-border/40">
        <div className="flex items-center gap-1.5 px-3 pb-1.5 pt-2.5">
          <button
            type="button"
            onClick={() => toggleSection('todos')}
            aria-expanded={sections.todos}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
          >
            {sections.todos
              ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              : <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
            <span className="shrink-0 text-xs font-medium text-muted-foreground">
              {t('chat.trace.todos')}
            </span>
            {todos && todos.length > 0 && (
              <span className="shrink-0 text-[11px] text-muted-foreground/75">
                {t('chat.trace.todoProgress', { done: todosDone, total: todos.length })}
              </span>
            )}
          </button>
        </div>
        {sections.todos && (
          todos && todos.length > 0 ? (
            <div className="max-h-56 overflow-y-auto pb-1.5">
              {todos.map((todo, index) => (
                <div key={`${todo.content}-${index}`} className="flex items-start gap-2 px-3 py-1 text-[13px]">
                  <TodoIcon status={todo.status} />
                  <span
                    className={cn(
                      'min-w-0 flex-1 break-words leading-relaxed',
                      todo.status === 'completed' && 'text-muted-foreground line-through',
                      todo.status === 'in_progress' && 'text-foreground',
                    )}
                  >
                    {todo.status === 'in_progress' && todo.activeForm ? todo.activeForm : todo.content}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="px-3 pb-2 text-[12px] text-muted-foreground">{t('chat.trace.todosEmpty')}</p>
          )
        )}
      </div>
      )}

      {/* What the model was given: files worked on, masking placeholders, cache. */}
      {hasContext && (
        <div className="shrink-0 border-b border-border/40">
          <div className="flex items-center gap-1.5 px-3 pb-1.5 pt-2.5">
            <button
              type="button"
              onClick={() => toggleSection('context')}
              aria-expanded={sections.context}
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
            >
              {sections.context
                ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                : <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
              <span className="shrink-0 text-xs font-medium text-muted-foreground">
                {t('chat.trace.context')}
              </span>
              {contextFiles.length > 0 && (
                <span className="shrink-0 text-[11px] text-muted-foreground/75">
                  {t('chat.trace.fileCount', { count: contextFiles.length })}
                </span>
              )}
              {placeholderCount > 0 && (
                <span className="shrink-0 text-[11px] text-muted-foreground/75">
                  {t('chat.trace.placeholderCount', { count: placeholderCount })}
                </span>
              )}
              {cacheRead !== undefined && (
                <span className="shrink-0 text-[11px] text-muted-foreground/75">cache:{cacheRead}</span>
              )}
            </button>
          </div>
          {sections.context && (
            <div className="max-h-56 overflow-y-auto pb-1.5">
              {contextFiles.map((file) => (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => onOpenFile(file.path)}
                  onContextMenu={(event) => {
                    event.preventDefault()
                    onOpenFile(file.path, describeFileContextMenu(event))
                  }}
                  title={file.path}
                  className="flex w-full min-w-0 items-center gap-2 px-3 py-1 text-left text-[13px] transition-colors hover:bg-muted/60"
                >
                  <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate text-foreground/80">{file.name}</span>
                  {file.touches > 1 && (
                    <span className="shrink-0 text-[11px] text-muted-foreground/60">×{file.touches}</span>
                  )}
                </button>
              ))}
              {placeholderTotals.length > 0 && (
                <div className="flex flex-wrap gap-1.5 px-3 pt-1.5">
                  {placeholderTotals.map(([key, value]) => (
                    <span key={key} className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                      {key}:{value}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Request rows — the panel's remaining height. */}
      <div className={cn('flex min-h-0 flex-col', sections.entries && 'flex-1')}>
        <div className="flex shrink-0 items-center gap-1.5 px-3 pb-1.5 pt-2.5">
          <button
            type="button"
            onClick={() => toggleSection('entries')}
            aria-expanded={sections.entries}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
          >
            {sections.entries
              ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              : <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
            <span className="truncate text-xs font-medium text-muted-foreground">
              {entries ? t('chat.trace.entryCount', { count: entries.length }) : t('chat.openTrace')}
            </span>
          </button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => void refresh()}
            title={t('chat.trace.refresh')}
            aria-label={t('chat.trace.refresh')}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>

        {sections.entries && (
          <>
            <div className="relative shrink-0 px-3 pb-2">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('chat.trace.searchPlaceholder')}
                className="h-7 w-full rounded border border-border/60 bg-background pl-7 pr-7 text-xs outline-none focus:border-foreground/30"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  title={t('chat.trace.clear')}
                  aria-label={t('chat.trace.clear')}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5 px-3 pb-2">
              <select
                value={kindFilter}
                onChange={(event) => {
                  setKindFilter(event.target.value as 'all' | Entry['kind'])
                  setLimit(PAGE_SIZE)
                }}
                aria-label={t('chat.trace.filterKind')}
                className="h-7 min-w-0 flex-1 rounded border border-border/60 bg-background px-1.5 text-xs outline-none focus:border-foreground/30"
              >
                <option value="all">{t('chat.trace.allKinds')}</option>
                {KINDS.map((kind) => (
                  <option key={kind} value={kind}>{kind}</option>
                ))}
              </select>
              <select
                value={originFilter}
                onChange={(event) => {
                  setOriginFilter(event.target.value as 'all' | NonNullable<Entry['origin']>)
                  setLimit(PAGE_SIZE)
                }}
                aria-label={t('chat.trace.filterOrigin')}
                className="h-7 min-w-0 flex-1 rounded border border-border/60 bg-background px-1.5 text-xs outline-none focus:border-foreground/30"
              >
                <option value="all">{t('chat.trace.allOrigins')}</option>
                {ORIGINS.map((origin) => (
                  <option key={origin} value={origin}>{origin}</option>
                ))}
              </select>
            </div>

            <div ref={listScrollRef} className="min-h-0 flex-1 overflow-y-auto">
              {problem && <p className="px-3 py-2 text-[13px] text-destructive">{problem}</p>}
              {entries === undefined && !problem && (
                <p className="px-3 py-2 text-[13px] text-muted-foreground">{t('chat.trace.loading')}</p>
              )}
              {entries?.length === 0 && !query && (
                <p className="px-3 py-2 text-[13px] text-muted-foreground">{t('chat.trace.empty')}</p>
              )}
              {searching && <p className="px-3 py-2 text-xs text-muted-foreground">{t('chat.trace.searching')}</p>}
              {hits && !searching && hits.length === 0 && (
                <p className="px-3 py-2 text-xs text-muted-foreground">{t('chat.trace.noHits')}</p>
              )}
              {hits?.map((hit) => (
                <button
                  key={hit.id}
                  type="button"
                  onClick={() => void open(hit)}
                  className="block w-full border-b border-border/40 px-3 py-2 text-left text-[13px] transition-colors hover:bg-muted/60"
                >
                  <span className="font-mono text-[11.5px] text-muted-foreground">{clock(hit.ts)}</span>
                  <div className="mt-1 line-clamp-3 leading-relaxed text-foreground/80">{hit.snippet}</div>
                </button>
              ))}
              {!hits && entries && groupedEntries.map(({ entry, depth }) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => void open(entry)}
                  style={depth > 0 ? { paddingLeft: `${12 + depth * 16}px` } : undefined}
                  className="block w-full border-b border-border/40 px-3 py-2 text-left text-[13px] transition-colors hover:bg-muted/60 [contain-intrinsic-size:64px] [content-visibility:auto]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11.5px] text-muted-foreground">{clock(entry.ts)}</span>
                    <span
                      className={cn(
                        'rounded px-1.5 py-0.5 text-[11px]',
                        KIND_STYLES[entry.kind],
                      )}
                    >
                      {entry.kind}
                    </span>
                  </div>
                  <div className="mt-1 truncate text-foreground/80">
                    {depth > 0 && <span className="mr-1 text-muted-foreground">↳</span>}
                    {entry.kind === 'tool'
                      ? `${entry.toolName ?? 'tool'}${entry.toolStatus ? ` (${entry.toolStatus})` : ''}`
                      : entry.kind === 'egress'
                        ? `${entry.toolName ?? 'tool'} → ${entry.egressTarget ?? 'local'}`
                        : entry.kind === 'compaction'
                          ? `${entry.compactionTrigger ?? 'auto'} compaction${
                              entry.tokensBefore !== undefined || entry.tokensAfter !== undefined
                                ? ` (${entry.tokensBefore ?? '?'} → ${entry.tokensAfter ?? '?'} tokens)`
                                : ''
                            }`
                          : entry.kind === 'decision'
                            ? `${entry.decisionFeature ?? 'decision'}${entry.model ? ` · ${entry.model}` : ''}`
                            : entry.addedText?.trim() || entry.preview || entry.model || entry.id}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] text-muted-foreground">
                    {entry.placeholders && (
                      <span>{Object.entries(entry.placeholders).map(([key, value]) => `${key}:${value}`).join(' ')}</span>
                    )}
                    {tokensOf(entry.usage) && <span>{tokensOf(entry.usage)}</span>}
                    {entry.usage?.cacheRead !== undefined && <span>cache:{entry.usage.cacheRead}</span>}
                    {entry.ms !== undefined && <span>{entry.ms}ms</span>}
                    {entry.toolMs !== undefined && <span>{entry.toolMs}ms</span>}
                  </div>
                </button>
              ))}
              {!hits && entries && total !== undefined && total > 0 && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 text-[11px] text-muted-foreground">
                  <span>{t('chat.trace.showingCount', { shown: entries.length, total })}</span>
                  {entries.length < total && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-[11px]"
                      onClick={() => setLimit((current) => Math.min(current + PAGE_SIZE, MAX_ROWS))}
                    >
                      {t('chat.trace.loadMore')}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
