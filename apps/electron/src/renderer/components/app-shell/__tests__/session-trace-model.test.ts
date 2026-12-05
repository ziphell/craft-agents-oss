import { describe, it, expect } from 'bun:test'
import {
  collectContextFiles,
  filePathsOf,
  latestCacheRead,
  summarizeTrace,
  sumPlaceholders,
  type TraceEntryLike,
  type TraceTurnLike,
} from '../session-trace-model'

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
