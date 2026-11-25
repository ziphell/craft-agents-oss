/**
 * The mind-map core: a workbook survives the round trip, and an op changes only what it names.
 *
 * The cases that matter are the ones that fail silently in XMind — a missing id, a dropped
 * resource, a style field renamed into nothing — so they are asserted here before the tool is
 * allowed to write a real file.
 */

import { describe, expect, it } from 'bun:test'
import {
  applyOps,
  documentFromOutline,
  documentFromSpec,
  mergeEditedSheet,
  outlineText,
  parseXmind,
  serializeXmind,
  type XmindDocument,
} from '../index.ts'

function roundTrip(document: XmindDocument): XmindDocument {
  return parseXmind(serializeXmind(document))
}

function firstChild(document: XmindDocument, index = 0) {
  return document.sheets[0]!.rootTopic.children!.attached![index]!
}

describe('xmind core', () => {
  it('builds a tree from a Markdown outline', () => {
    const document = documentFromOutline('# Launch\n## Design\n### Wireframes\n## Build', 'Plan')
    const sheet = document.sheets[0]!
    expect(sheet.title).toBe('Plan')
    expect(sheet.rootTopic.title).toBe('Launch')
    expect(sheet.rootTopic.children!.attached!.map((topic) => topic.title)).toEqual([
      'Design',
      'Build',
    ])
    expect(firstChild(document).children!.attached![0]!.title).toBe('Wireframes')
  })

  it('round-trips a workbook, its metadata and its resources', () => {
    const document = documentFromOutline('# Root\n- A', 'Sheet 1')
    document.metadata = { creator: { name: 'test' }, layoutEngineVersion: '5' }
    document.resources.set('resources/pic.png', new Uint8Array([1, 2, 3]))
    document.sheets[0]!.rootTopic.unknownField = { keep: true }

    const parsed = roundTrip(document)
    expect(parsed.sheets[0]!.rootTopic.title).toBe('Root')
    expect(parsed.metadata).toEqual({ creator: { name: 'test' }, layoutEngineVersion: '5' })
    expect(parsed.resources.get('resources/pic.png')).toEqual(new Uint8Array([1, 2, 3]))
    expect(parsed.sheets[0]!.rootTopic.unknownField).toEqual({ keep: true })
  })

  it('supports more than one sheet', () => {
    const document = documentFromSpec({
      sheets: [
        { title: 'Overview', root: { title: 'Project', children: [{ title: 'Phase 1' }] } },
        { title: 'Details', root: { title: 'Details Root' } },
      ],
    })
    const parsed = roundTrip(document)
    expect(parsed.sheets.map((sheet) => sheet.title)).toEqual(['Overview', 'Details'])
    expect(outlineText(parsed, 'Details')).toContain('- Details Root')
  })

  it('edits by id and keeps the fields it did not touch', () => {
    const document = documentFromOutline('# Root\n- A\n  - A1\n- B', 'Plan')
    const a = firstChild(document)
    const b = firstChild(document, 1)
    a.unknownField = 'kept'

    applyOps(document, [
      { op: 'set-text', id: a.id, text: 'Alpha' },
      { op: 'add', parent: a.id, titles: ['A2'] },
      { op: 'add-marker', id: a.id, marker: 'star-yellow' },
      { op: 'add-label', id: a.id, label: 'core' },
      { op: 'set-notes', id: a.id, text: 'a note' },
      { op: 'add-relationship', source: a.id, target: b.id, title: 'feeds' },
    ])

    const parsed = roundTrip(document)
    const alpha = firstChild(parsed)
    expect(alpha.title).toBe('Alpha')
    expect(alpha.unknownField).toBe('kept')
    expect(alpha.children!.attached!.map((topic) => topic.title)).toEqual(['A1', 'A2'])
    expect(alpha.markers).toEqual([{ markerId: 'star-yellow' }])
    expect(alpha.labels).toEqual(['core'])
    expect(alpha.notes?.plain?.content).toBe('a note')
    expect(parsed.sheets[0]!.relationships?.[0]?.title).toBe('feeds')
    expect(parsed.sheets[0]!.relationships?.[0]?.end1Id).toBe(a.id)
  })

  it('refuses a move into the node’s own subtree', () => {
    const document = documentFromOutline('# Root\n- A\n  - A1', 'Plan')
    const root = document.sheets[0]!.rootTopic
    const a = firstChild(document)
    const a1 = a.children!.attached![0]!
    expect(() => applyOps(document, [{ op: 'move', id: a.id, parent: a1.id }])).toThrow(
      'own subtree',
    )
    expect(() => applyOps(document, [{ op: 'remove', id: root.id }])).toThrow(
      'root topic cannot be removed',
    )
  })

  it('adds a summary and a boundary over a child range', () => {
    const document = documentFromOutline('# Root\n- A\n- B\n- C', 'Plan')
    const root = document.sheets[0]!.rootTopic
    applyOps(document, [
      { op: 'add-summary', parent: root.id, range: [0, 1], text: 'first two' },
      { op: 'add-boundary', parent: root.id, range: [0, 2], title: 'all' },
    ])
    const parsed = roundTrip(document)
    const parsedRoot = parsed.sheets[0]!.rootTopic
    expect(parsedRoot.summaries?.[0]?.range).toEqual([0, 1])
    expect(parsedRoot.children?.summary?.[0]?.title).toBe('first two')
    expect(parsedRoot.boundaries?.[0]?.title).toBe('all')
  })

  it('merges one edited sheet back without losing the other canvases', () => {
    const original = documentFromSpec({
      sheets: [
        { title: 'Overview', root: { title: 'A', children: [{ title: 'A1' }] } },
        { title: 'Details', root: { title: 'B' } },
      ],
    })
    const originalBytes = serializeXmind(original)
    const sheetId = original.sheets[0]!.id
    original.sheets[0]!.rootTopic.title = 'A edited'
    const savedBytes = serializeXmind(original)
    // The editor exports one sheet; the title it writes is the file name, not the canvas name.
    const oneSheet = documentFromOutline('# A edited\n- A1', 'plan.xmind')

    const merged = parseXmind(
      mergeEditedSheet(originalBytes, serializeXmind(oneSheet), 'Overview'),
    )
    expect(merged.sheets).toHaveLength(2)
    expect(merged.sheets[0]!.id).toBe(sheetId)
    expect(merged.sheets[0]!.title).toBe('Overview')
    expect(merged.sheets[0]!.rootTopic.title).toBe('A edited')
    expect(merged.sheets[1]!.rootTopic.title).toBe('B')
    // `savedBytes` is only here to prove the merge reads a real workbook; the editor's export is
    // the one merged in.
    expect(parseXmind(savedBytes).sheets).toHaveLength(2)
  })

  it('reorders children only with a full permutation', () => {
    const document = documentFromOutline('# Root\n- A\n- B\n- C', 'Plan')
    const root = document.sheets[0]!.rootTopic
    const ids = root.children!.attached!.map((topic) => topic.id)
    applyOps(document, [{ op: 'reorder', parent: root.id, ids: [ids[2]!, ids[0]!, ids[1]!] }])
    expect(root.children!.attached!.map((topic) => topic.title)).toEqual(['C', 'A', 'B'])
    expect(() =>
      applyOps(document, [{ op: 'reorder', parent: root.id, ids: [ids[0]!] }]),
    ).toThrow('permutation')
  })
})
