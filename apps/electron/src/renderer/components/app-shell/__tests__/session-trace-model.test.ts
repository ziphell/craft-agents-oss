import { describe, it, expect } from 'bun:test'
import {
  collectContextFiles,
  filePathsOf,
  groupTraceSpans,
  latestCacheRead,
  maskedTraceBody,
  summarizeTrace,
  sumPlaceholders,
  type TraceEntryLike,
  type TraceTurnLike,
} from '../session-trace-model'

describe('groupTraceSpans', () => {
  const entry = (id: string, kind: TraceEntryLike['kind'], extra: Partial<TraceEntryLike> = {}): TraceEntryLike => ({
    id,
    kind,
    ts: '2026-12-06T00:00:00.000Z',
    bytes: 1,
    ...extra,
  })

  it('nests a turn’s answer, tools and egress under it, oldest first', () => {
    const spans = groupTraceSpans([
      entry('t1', 'tool', { for: 'q1' }),
      entry('a1', 'response', { for: 'q1' }),
      entry('q1', 'request'),
    ])

    expect(spans.map((span) => [span.entry.id, span.depth])).toEqual([
      ['q1', 0],
      ['a1', 1],
      ['t1', 1],
    ])
  })

  it('nests a drill-down request under its turn, and its answer under the drill-down', () => {
    const spans = groupTraceSpans([
      entry('a2', 'response', { for: 'q2' }),
      entry('q2', 'request', { parentRequestId: 'q1', origin: 'call_llm' }),
      entry('q1', 'request'),
    ])

    expect(spans.map((span) => [span.entry.id, span.depth])).toEqual([
      ['q1', 0],
      ['q2', 1],
      ['a2', 2],
    ])
  })

  it('nests a span opened inside a tool call under that tool entry', () => {
    const spans = groupTraceSpans([
      entry('a3', 'response', { for: 'q3' }),
      entry('q3', 'request', { parentRequestId: 'q2', origin: 'asr' }),
      entry('q2', 'request', { parentRequestId: 'q1', parentToolUseId: 'toolu_1', origin: 'understand' }),
      entry('t1', 'tool', { for: 'q1', toolUseId: 'toolu_1' }),
      entry('q1', 'request'),
    ])

    expect(spans.map((span) => [span.entry.id, span.depth])).toEqual([
      ['q1', 0],
      ['t1', 1],
      ['q2', 2],
      ['q3', 3],
      ['a3', 4],
    ])
  })

  it('nests a subagent run under its Task tool, with its own answers and tools', () => {
    const spans = groupTraceSpans([
      entry('t-sub', 'tool', { for: 'q-agent', toolUseId: 'toolu_sub', agentId: 'agent-1' }),
      entry('a-agent', 'response', { for: 'q-agent' }),
      entry('q-agent', 'request', { origin: 'subagent', parentToolUseId: 'toolu_task', agentId: 'agent-1' }),
      entry('t-task', 'tool', { for: 'q-main', toolUseId: 'toolu_task' }),
      entry('q-main', 'request'),
    ])

    expect(spans.map((span) => [span.entry.id, span.depth])).toEqual([
      ['q-main', 0],
      ['t-task', 1],
      ['q-agent', 2],
      ['a-agent', 3],
      ['t-sub', 3],
    ])
  })

  it('keeps an entry whose parent is outside the page at the top', () => {
    const spans = groupTraceSpans([entry('a9', 'response', { for: 'q-missing' })])

    expect(spans.map((span) => [span.entry.id, span.depth])).toEqual([['a9', 0]])
  })

  it('does not drop or repeat entries when a parent chain is malformed', () => {
    const spans = groupTraceSpans([
      entry('q1', 'request', { parentRequestId: 'q2' }),
      entry('q2', 'request', { parentRequestId: 'q1' }),
    ])

    expect(spans).toHaveLength(2)
    expect(new Set(spans.map((span) => span.entry.id))).toEqual(new Set(['q1', 'q2']))
  })
})

describe('filePathsOf', () => {
  it('reads the Claude file_path shape', () => {
    expect(filePathsOf({ file_path: '/work/a.md' })).toEqual(['/work/a.md'])
  })

  it('falls back to path and notebook_path', () => {
    expect(filePathsOf({ path: '/work/b.ts' })).toEqual(['/work/b.ts'])
    expect(filePathsOf({ notebook_path: '/work/c.ipynb' })).toEqual(['/work/c.ipynb'])
  })

  it('collects Codex-style changed files', () => {
    expect(filePathsOf({ changes: [{ path: '/work/d.ts' }, { path: '/work/e.ts' }] })).toEqual([
      '/work/d.ts',
      '/work/e.ts',
    ])
  })

  it('ignores non-string values and missing input', () => {
    expect(filePathsOf(undefined)).toEqual([])
    expect(filePathsOf({ file_path: 42, changes: [{ path: null }] })).toEqual([])
  })
})

describe('collectContextFiles', () => {
  it('dedupes, counts touches, and lists the most recently touched first', () => {
    const turns: TraceTurnLike[] = [
      {
        type: 'assistant',
        activities: [
          { toolName: 'Read', toolInput: { file_path: '/work/a.md' } },
          { toolName: 'Edit', toolInput: { file_path: '/work/b.md' } },
        ],
      },
      { type: 'user' },
      {
        type: 'assistant',
        activities: [
          { toolName: 'Edit', toolInput: { file_path: '/work/a.md' } },
          { toolName: 'Bash', toolInput: { file_path: '/work/skip.sh' } },
        ],
      },
    ]

    expect(collectContextFiles(turns)).toEqual([
      { path: '/work/a.md', name: 'a.md', touches: 2 },
      { path: '/work/b.md', name: 'b.md', touches: 1 },
    ])
  })

  it('ignores non-file tools and non-assistant turns', () => {
    const turns: TraceTurnLike[] = [
      { type: 'user', activities: [{ toolName: 'Read', toolInput: { file_path: '/work/ignored.md' } }] },
      { type: 'assistant', activities: [{ toolName: 'Bash', toolInput: { file_path: '/work/also-ignored.sh' } }] },
    ]
    expect(collectContextFiles(turns)).toEqual([])
  })

  it('caps the list at the limit', () => {
    const turns: TraceTurnLike[] = [
      {
        type: 'assistant',
        activities: ['a', 'b', 'c'].map((name) => ({
          toolName: 'Read',
          toolInput: { file_path: `/work/${name}.md` },
        })),
      },
    ]
    expect(collectContextFiles(turns, 2).map((file) => file.name)).toEqual(['c.md', 'b.md'])
  })
})

describe('summarizeTrace', () => {
  it('counts requests, unique models, bytes, and the newest timestamp', () => {
    const entries: TraceEntryLike[] = [
      { id: 'q2', kind: 'request', ts: '2026-12-04T10:00:02.000Z', model: 'm2', bytes: 25 },
      { id: 'a1', kind: 'response', ts: '2026-12-04T10:00:03.000Z', model: 'm1', bytes: 50 },
      { id: 'q1', kind: 'request', ts: '2026-12-04T10:00:01.000Z', model: 'm1', bytes: 100 },
    ]

    expect(summarizeTrace(entries)).toEqual({
      requests: 2,
      models: ['m2', 'm1'],
      bytes: 175,
      lastTs: '2026-12-04T10:00:03.000Z',
    })
  })

  it('handles an empty trace', () => {
    expect(summarizeTrace([])).toEqual({ requests: 0, models: [], bytes: 0, lastTs: undefined })
  })
})

describe('sumPlaceholders', () => {
  it('sums across entries and sorts by count, then key', () => {
    const entries: TraceEntryLike[] = [
      { id: 'q1', kind: 'request', ts: 't1', bytes: 1, placeholders: { A: 1, B: 2 } },
      { id: 'q2', kind: 'request', ts: 't2', bytes: 1, placeholders: { B: 1, C: 1 } },
    ]
    expect(sumPlaceholders(entries)).toEqual([
      ['B', 3],
      ['A', 1],
      ['C', 1],
    ])
  })
})

describe('maskedTraceBody', () => {
  it('swaps both masked fields into the ordinary keys', () => {
    const body = JSON.stringify({
      input: { file_path: '/work/周敏.pdf' },
      maskedInput: { file_path: '/work/⟦PER-7QX2M⟧.pdf' },
      result: '周敏，13800138000',
      modelResult: '⟦PER-7QX2M⟧，⟦PHN-8ZK3Q⟧',
    })
    expect(JSON.parse(maskedTraceBody(body)!)).toEqual({
      input: { file_path: '/work/⟦PER-7QX2M⟧.pdf' },
      result: '⟦PER-7QX2M⟧，⟦PHN-8ZK3Q⟧',
    })
  })

  it('handles an egress body that only has a masked input', () => {
    const body = JSON.stringify({ target: 'file', tool: 'Read', input: { path: '/a/周敏' }, maskedInput: { path: '/a/⟦PER-7QX2M⟧' } })
    expect(JSON.parse(maskedTraceBody(body)!)).toEqual({
      target: 'file',
      tool: 'Read',
      input: { path: '/a/⟦PER-7QX2M⟧' },
    })
  })

  it('returns undefined when there is nothing masked to show', () => {
    expect(maskedTraceBody(undefined)).toBeUndefined()
    expect(maskedTraceBody('not json')).toBeUndefined()
    expect(maskedTraceBody(JSON.stringify({ input: { path: '/a' }, result: 'ok' }))).toBeUndefined()
    expect(maskedTraceBody(JSON.stringify(['maskedInput']))).toBeUndefined()
  })
})

describe('latestCacheRead', () => {
  it('returns the first defined cache figure (newest first)', () => {
    const entries: TraceEntryLike[] = [
      { id: 'a2', kind: 'response', ts: 't2', bytes: 1, usage: { cacheRead: 10 } },
      { id: 'a1', kind: 'response', ts: 't1', bytes: 1, usage: { cacheRead: 5 } },
    ]
    expect(latestCacheRead(entries)).toBe(10)
  })

  it('skips entries without a cache figure and returns undefined when none exist', () => {
    expect(
      latestCacheRead([
        { id: 'a2', kind: 'response', ts: 't2', bytes: 1 },
        { id: 'a1', kind: 'response', ts: 't1', bytes: 1, usage: { cacheRead: 5 } },
      ]),
    ).toBe(5)
    expect(latestCacheRead([])).toBeUndefined()
  })
})
