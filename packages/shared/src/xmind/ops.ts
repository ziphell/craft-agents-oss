/**
 * Structured edits to a parsed workbook.
 *
 * Every op changes the **native** object in place: an id that was not mentioned keeps its id, a
 * style nobody touched keeps its properties, and a field this app does not model is still on the
 * topic when the file is written back. That is the difference between `apply` and rebuilding the
 * tree from a summary — and the reason a relationship added last week still points at a node
 * after this week's text edit.
 *
 * Ops are refused rather than guessed. A missing id, a `move` into a node's own subtree, or a
 * `reorder` that is not a permutation are all errors with a sentence; a silent no-op would leave
 * the caller believing the file changed.
 */

import {
  attachedChildren,
  ensureAttached,
  findTopic,
  generateId,
  isInside,
  newTopic,
  resolveSheet,
  walkTopics,
  type XmindBoundary,
  type XmindDocument,
  type XmindRelationship,
  type XmindSheet,
  type XmindTopic,
} from './types.ts'

export interface XmindOp {
  op?: string
  type?: string
  [key: string]: unknown
}

export interface ApplyResult {
  /** Ops that ran. */
  applied: number
  /** The one-line human summary of each op. */
  notes: string[]
}

/** Apply a list of ops to a workbook. */
export function applyOps(document: XmindDocument, ops: XmindOp[]): ApplyResult {
  if (!Array.isArray(ops)) throw new Error('--ops must be an array of operations.')
  const notes: string[] = []
  ops.forEach((raw, index) => {
    const op = String(raw.op ?? raw.type ?? '').trim()
    if (!op) throw new Error(`Operation ${index + 1} has no "op".`)
    notes.push(`${index + 1}. ${describe(op, raw)}`)
    applyOne(document, op, raw)
  })
  return { applied: ops.length, notes }
}

function describe(op: string, raw: XmindOp): string {
  const id = stringOf(raw.id ?? raw.node_id ?? raw.nodeId)
  return id ? `${op} ${id}` : op
}

function applyOne(document: XmindDocument, op: string, raw: XmindOp): void {
  switch (op) {
    case 'set-text':
    case 'set-title':
      return setText(document, raw)
    case 'add':
    case 'add-node':
    case 'add_nodes':
      return addNodes(document, raw)
    case 'remove':
    case 'remove-node':
    case 'remove_nodes':
      return removeNodes(document, raw)
    case 'move':
    case 'move-node':
      return moveNode(document, raw)
    case 'reorder':
    case 'reorder-children':
      return reorderChildren(document, raw)
    case 'set-notes':
      return setNotes(document, raw)
    case 'set-href':
      return setHref(document, raw)
    case 'set-collapse':
      return setCollapse(document, raw)
    case 'set-structure':
      return setStructure(document, raw)
    case 'set-style':
      return setStyle(document, raw)
    case 'add-label':
      return addLabel(document, raw)
    case 'remove-label':
      return removeLabel(document, raw)
    case 'add-marker':
      return addMarker(document, raw)
    case 'remove-marker':
      return removeMarker(document, raw)
    case 'add-tab':
      return addTab(document, raw)
    case 'rename-tab':
      return renameTab(document, raw)
    case 'remove-tab':
      return removeTab(document, raw)
    case 'move-tab':
      return moveTab(document, raw)
    case 'set-theme':
      return setTheme(document, raw)
    case 'add-relationship':
      return addRelationship(document, raw)
    case 'remove-relationship':
      return removeRelationship(document, raw)
    case 'add-summary':
      return addSummary(document, raw)
    case 'remove-summary':
      return removeSummary(document, raw)
    case 'add-boundary':
      return addBoundary(document, raw)
    case 'remove-boundary':
      return removeBoundary(document, raw)
    default:
      throw new Error(
        `Unknown op "${op}". Supported: set-text, add, remove, move, reorder, set-notes, ` +
          'set-href, set-collapse, set-structure, set-style, add-label, remove-label, ' +
          'add-marker, remove-marker, add-tab, rename-tab, remove-tab, move-tab, set-theme, ' +
          'add-relationship, remove-relationship, add-summary, remove-summary, add-boundary, ' +
          'remove-boundary.',
      )
  }
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function stringOf(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function requireTopic(document: XmindDocument, raw: XmindOp): {
  sheet: XmindSheet
  topic: XmindTopic
  parent: XmindTopic | null
  siblings: XmindTopic[]
  index: number
} {
  const sheet = resolveSheet(document, stringOf(raw.sheet ?? raw.tab))
  const id = stringOf(raw.id ?? raw.node_id ?? raw.nodeId)
  if (id) {
    const location = findTopic(sheet.rootTopic, id)
    if (!location) throw new Error(`No topic with id "${id}" in sheet "${sheet.title}".`)
    return { sheet, ...location }
  }
  const match = stringOf(raw.match ?? raw.match_text ?? raw.matchText)
  if (match) {
    const occurrence = numberOr(raw.occurrence, 0)
    let seen = 0
    let found: ReturnType<typeof findTopic> = null
    walkTopics(sheet.rootTopic, (topic) => {
      if (found) return
      const title = typeof topic.title === 'string' ? topic.title : ''
      if (!title.includes(match)) return
      if (seen !== occurrence) {
        seen += 1
        return
      }
      found = findTopic(sheet.rootTopic, topic.id)
    })
    if (!found) throw new Error(`No topic contains "${match}" (occurrence ${occurrence}).`)
    const location: {
      topic: XmindTopic
      parent: XmindTopic | null
      siblings: XmindTopic[]
      index: number
    } = found
    return { sheet, ...location }
  }
  throw new Error('This operation needs "id" (or "match").')
}

/** Points a topic at a parent's attached list, with the insert position clamped. */
function insert(parent: XmindTopic, topic: XmindTopic, index: number): void {
  const children = ensureAttached(parent)
  const at = index < 0 ? children.length : Math.min(index, children.length)
  children.splice(at, 0, topic)
}

// ── Text and tree ──────────────────────────────────────────────────────────

function setText(document: XmindDocument, raw: XmindOp): void {
  const text = typeof raw.text === 'string' ? raw.text : stringOf(raw.title)
  if (text === undefined) throw new Error('set-text needs "text".')
  const { topic } = requireTopic(document, raw)
  topic.title = text
}

function addNodes(document: XmindDocument, raw: XmindOp): void {
  const parentId = stringOf(raw.parent ?? raw.parent_id ?? raw.parentId ?? raw.id ?? raw.node_id)
  if (!parentId) throw new Error('add needs "parent".')
  const titles = Array.isArray(raw.titles)
    ? raw.titles.map((title) => String(title))
    : [stringOf(raw.title ?? raw.text) ?? ''].filter(Boolean)
  if (titles.length === 0) throw new Error('add needs "title" or "titles".')
  const { sheet } = requireTopic(document, { ...raw, id: parentId })
  const parent = findTopic(sheet.rootTopic, parentId)?.topic
  if (!parent) throw new Error(`No topic with id "${parentId}".`)
  const index = numberOr(raw.index, -1)
  for (const title of titles) insert(parent, newTopic(title), index)
}

function removeNodes(document: XmindDocument, raw: XmindOp): void {
  const ids = Array.isArray(raw.ids)
    ? raw.ids.map((id) => String(id))
    : [stringOf(raw.id ?? raw.node_id ?? raw.nodeId)].filter((id): id is string => !!id)
  if (ids.length === 0) throw new Error('remove needs "id" or "ids".')
  const sheet = resolveSheet(document, stringOf(raw.sheet ?? raw.tab))
  for (const id of ids) {
    const location = findTopic(sheet.rootTopic, id)
    if (!location) throw new Error(`No topic with id "${id}" in sheet "${sheet.title}".`)
    if (!location.parent) throw new Error('The root topic cannot be removed.')
    location.siblings.splice(location.index, 1)
  }
}

function moveNode(document: XmindDocument, raw: XmindOp): void {
  const id = stringOf(raw.id ?? raw.node_id ?? raw.nodeId)
  const parentId = stringOf(raw.parent ?? raw.new_parent_id ?? raw.newParentId)
  if (!id || !parentId) throw new Error('move needs "id" and "parent".')
  const sheet = resolveSheet(document, stringOf(raw.sheet ?? raw.tab))
  const location = findTopic(sheet.rootTopic, id)
  const target = findTopic(sheet.rootTopic, parentId)
  if (!location) throw new Error(`No topic with id "${id}".`)
  if (!target) throw new Error(`No topic with id "${parentId}".`)
  if (!location.parent) throw new Error('The root topic cannot be moved.')
  if (isInside(target.topic, location.topic)) {
    throw new Error('A topic cannot be moved into its own subtree.')
  }
  location.siblings.splice(location.index, 1)
  insert(target.topic, location.topic, numberOr(raw.index, -1))
}

function reorderChildren(document: XmindDocument, raw: XmindOp): void {
  const parentId = stringOf(raw.parent ?? raw.parent_id ?? raw.parentId)
  const ids = Array.isArray(raw.ids) ? raw.ids.map((id) => String(id)) : []
  if (!parentId || ids.length === 0) throw new Error('reorder needs "parent" and "ids".')
  const sheet = resolveSheet(document, stringOf(raw.sheet ?? raw.tab))
  const parent = findTopic(sheet.rootTopic, parentId)?.topic
  if (!parent) throw new Error(`No topic with id "${parentId}".`)
  const children = ensureAttached(parent)
  const byId = new Map(children.map((child) => [child.id, child]))
  if (ids.length !== children.length || ids.some((id) => !byId.has(id)) || new Set(ids).size !== ids.length) {
    throw new Error('reorder ids must be a permutation of the parent\'s attached children.')
  }
  parent.children = { ...(parent.children ?? {}), attached: ids.map((id) => byId.get(id)!) }
}

// ── Node facts ─────────────────────────────────────────────────────────────

function setNotes(document: XmindDocument, raw: XmindOp): void {
  const text = typeof raw.text === 'string' ? raw.text : ''
  const { topic } = requireTopic(document, raw)
  if (!text) {
    delete topic.notes
    return
  }
  topic.notes = { plain: { content: text }, realHTML: { content: text } }
}

function setHref(document: XmindDocument, raw: XmindOp): void {
  const href = typeof raw.href === 'string' ? raw.href : ''
  const { topic } = requireTopic(document, raw)
  if (!href) {
    delete topic.href
    return
  }
  topic.href = href
}

function setCollapse(document: XmindDocument, raw: XmindOp): void {
  const { topic } = requireTopic(document, raw)
  topic.folded = raw.collapsed === true || raw.folded === true
}

function setStructure(document: XmindDocument, raw: XmindOp): void {
  const structure = stringOf(raw.structure ?? raw.structureClass ?? raw.value)
  if (!structure) throw new Error('set-structure needs "structure".')
  const { topic } = requireTopic(document, raw)
  topic.structureClass = STRUCTURES[structure] ?? structure
}

const STRUCTURES: Record<string, string> = {
  right: 'org.xmind.ui.logic.right',
  left: 'org.xmind.ui.logic.left',
  'logic.right': 'org.xmind.ui.logic.right',
  'logic.left': 'org.xmind.ui.logic.left',
  tree: 'org.xmind.ui.tree.right',
  'tree.right': 'org.xmind.ui.tree.right',
  fishbone: 'org.xmind.ui.fishbone.right',
  timeline: 'org.xmind.ui.timeline.horizontal',
  'org-chart': 'org.xmind.ui.org-chart.down',
  orgchart: 'org.xmind.ui.org-chart.down',
}

const STYLE_PROPERTIES: Record<string, string> = {
  fill: 'fill-color',
  color: 'text-color',
  fontSize: 'font-size',
  fontWeight: 'font-weight',
  fontFamily: 'font-family',
  fontStyle: 'font-style',
  textAlign: 'text-align',
  borderColor: 'border-line-color',
  borderLineWidth: 'border-line-width',
  borderLineStyle: 'border-line-style',
  lineColor: 'line-color',
  lineWidth: 'line-width',
  lineDash: 'line-dash',
  shapeClass: 'shape-class',
  radius: 'border-radius',
  padding: 'padding',
  lineHeight: 'line-height',
  alpha: 'alpha',
}

function setStyle(document: XmindDocument, raw: XmindOp): void {
  const style = raw.style
  if (!style || typeof style !== 'object' || Array.isArray(style)) {
    throw new Error('set-style needs an object "style".')
  }
  const { topic } = requireTopic(document, raw)
  const properties: Record<string, string> = {}
  for (const [key, value] of Object.entries(style as Record<string, unknown>)) {
    const property = STYLE_PROPERTIES[key] ?? (key.includes('-') ? key : null)
    if (!property) {
      throw new Error(
        `Unknown style key "${key}". Supported: ${Object.keys(STYLE_PROPERTIES).join(', ')}.`,
      )
    }
    properties[property] = styleValue(property, value)
  }
  topic.style = {
    ...(topic.style ?? {}),
    id: topic.style?.id ?? generateId(),
    properties: { ...(topic.style?.properties ?? {}), ...properties },
  }
}

/** XMind's style values are strings with a unit; a number is a point size. */
function styleValue(property: string, value: unknown): string {
  if (typeof value === 'number') {
    return property.includes('size') || property.includes('width') || property === 'alpha'
      ? String(value)
      : `${value}pt`
  }
  return String(value)
}

function addLabel(document: XmindDocument, raw: XmindOp): void {
  const label = stringOf(raw.label ?? raw.text)
  if (!label) throw new Error('add-label needs "label".')
  const { topic } = requireTopic(document, raw)
  topic.labels = Array.from(new Set([...(topic.labels ?? []), label]))
}

function removeLabel(document: XmindDocument, raw: XmindOp): void {
  const label = stringOf(raw.label ?? raw.text)
  if (!label) throw new Error('remove-label needs "label".')
  const { topic } = requireTopic(document, raw)
  topic.labels = (topic.labels ?? []).filter((item) => item !== label)
  if (topic.labels.length === 0) delete topic.labels
}

function addMarker(document: XmindDocument, raw: XmindOp): void {
  const markerId = stringOf(raw.marker ?? raw.markerId ?? raw.value)
  if (!markerId) throw new Error('add-marker needs "marker".')
  const { topic } = requireTopic(document, raw)
  const markers = Array.isArray(topic.markers) ? topic.markers : []
  const has = markers.some((marker) =>
    typeof marker === 'string' ? marker === markerId : marker.markerId === markerId,
  )
  if (!has) topic.markers = [...markers, { markerId }]
}

function removeMarker(document: XmindDocument, raw: XmindOp): void {
  const markerId = stringOf(raw.marker ?? raw.markerId ?? raw.value)
  if (!markerId) throw new Error('remove-marker needs "marker".')
  const { topic } = requireTopic(document, raw)
  const markers = (topic.markers ?? []).filter((marker) =>
    typeof marker === 'string' ? marker !== markerId : marker.markerId !== markerId,
  )
  if (markers.length === 0) delete topic.markers
  else topic.markers = markers
}

// ── Sheets ─────────────────────────────────────────────────────────────────

function addTab(document: XmindDocument, raw: XmindOp): void {
  const title = stringOf(raw.title ?? raw.name) ?? `Sheet ${document.sheets.length + 1}`
  const root = newTopic(stringOf(raw.root) ?? '中心主题')
  document.sheets.push({
    id: generateId(),
    class: 'sheet',
    title,
    rootTopic: root,
    theme: {},
    topicOverlapping: 'overlap',
  })
}

function renameTab(document: XmindDocument, raw: XmindOp): void {
  const sheet = resolveSheet(document, stringOf(raw.sheet ?? raw.tab ?? raw.name))
  const title = stringOf(raw.title ?? raw.newTitle ?? raw.to)
  if (!title) throw new Error('rename-tab needs "title".')
  sheet.title = title
}

function removeTab(document: XmindDocument, raw: XmindOp): void {
  if (document.sheets.length <= 1) throw new Error('The last sheet cannot be removed.')
  const sheet = resolveSheet(document, stringOf(raw.sheet ?? raw.tab ?? raw.name))
  document.sheets.splice(document.sheets.indexOf(sheet), 1)
}

function moveTab(document: XmindDocument, raw: XmindOp): void {
  const sheet = resolveSheet(document, stringOf(raw.sheet ?? raw.tab ?? raw.name))
  const index = numberOr(raw.index, -1)
  const from = document.sheets.indexOf(sheet)
  document.sheets.splice(from, 1)
  document.sheets.splice(index < 0 ? document.sheets.length : Math.min(index, document.sheets.length), 0, sheet)
}

function setTheme(document: XmindDocument, raw: XmindOp): void {
  const theme = raw.theme
  if (!theme || typeof theme !== 'object' || Array.isArray(theme)) {
    throw new Error('set-theme needs an object "theme".')
  }
  const sheet = resolveSheet(document, stringOf(raw.sheet ?? raw.tab))
  sheet.theme = { ...(sheet.theme ?? {}), ...(theme as Record<string, unknown>) }
}

// ── Relationships, summaries, boundaries ───────────────────────────────────

function addRelationship(document: XmindDocument, raw: XmindOp): void {
  const sheet = resolveSheet(document, stringOf(raw.sheet ?? raw.tab))
  const end1Id = stringOf(raw.source ?? raw.end1Id ?? raw.from)
  const end2Id = stringOf(raw.target ?? raw.end2Id ?? raw.to)
  if (!end1Id || !end2Id) throw new Error('add-relationship needs "source" and "target".')
  if (end1Id === end2Id) throw new Error('A relationship needs two different topics.')
  for (const id of [end1Id, end2Id]) {
    if (!findTopic(sheet.rootTopic, id)) throw new Error(`No topic with id "${id}".`)
  }
  const relationship: XmindRelationship = { id: generateId(), end1Id, end2Id }
  const title = stringOf(raw.title)
  if (title) relationship.title = title
  sheet.relationships = [...(sheet.relationships ?? []), relationship]
}

function removeRelationship(document: XmindDocument, raw: XmindOp): void {
  const sheet = resolveSheet(document, stringOf(raw.sheet ?? raw.tab))
  const id = stringOf(raw.id ?? raw.relationship_id ?? raw.relationshipId)
  if (!id) throw new Error('remove-relationship needs "id".')
  sheet.relationships = (sheet.relationships ?? []).filter((relationship) => relationship.id !== id)
}

function addSummary(document: XmindDocument, raw: XmindOp): void {
  const parentId = stringOf(raw.parent ?? raw.parent_id ?? raw.parentId)
  if (!parentId) throw new Error('add-summary needs "parent".')
  const sheet = resolveSheet(document, stringOf(raw.sheet ?? raw.tab))
  const parent = findTopic(sheet.rootTopic, parentId)?.topic
  if (!parent) throw new Error(`No topic with id "${parentId}".`)
  const range = normaliseRange(raw.range)
  const text = stringOf(raw.text ?? raw.title) ?? 'Summary'
  const topicId = generateId()
  const summary = { id: generateId(), range, topicId }
  parent.summaries = [...(parent.summaries ?? []), summary]
  if (!parent.children) parent.children = {}
  parent.children.summary = [
    ...(parent.children.summary ?? []),
    { id: topicId, class: 'topic', title: text },
  ]
}

function removeSummary(document: XmindDocument, raw: XmindOp): void {
  const parentId = stringOf(raw.parent ?? raw.parent_id ?? raw.parentId)
  const summaryId = stringOf(raw.summary_id ?? raw.summaryId ?? raw.id)
  if (!parentId || !summaryId) throw new Error('remove-summary needs "parent" and "summary_id".')
  const sheet = resolveSheet(document, stringOf(raw.sheet ?? raw.tab))
  const parent = findTopic(sheet.rootTopic, parentId)?.topic
  if (!parent) throw new Error(`No topic with id "${parentId}".`)
  const summary = (parent.summaries ?? []).find((item) => item.id === summaryId)
  if (!summary) throw new Error(`No summary "${summaryId}" on "${parentId}".`)
  parent.summaries = (parent.summaries ?? []).filter((item) => item.id !== summaryId)
  if (parent.children?.summary) {
    parent.children.summary = parent.children.summary.filter((item) => item.id !== summary.topicId)
  }
}

function addBoundary(document: XmindDocument, raw: XmindOp): void {
  const parentId = stringOf(raw.parent ?? raw.parent_id ?? raw.parentId)
  if (!parentId) throw new Error('add-boundary needs "parent".')
  const sheet = resolveSheet(document, stringOf(raw.sheet ?? raw.tab))
  const parent = findTopic(sheet.rootTopic, parentId)?.topic
  if (!parent) throw new Error(`No topic with id "${parentId}".`)
  const boundary: XmindBoundary = {
    id: generateId(),
    range: normaliseRange(raw.range),
  }
  const title = stringOf(raw.text ?? raw.title)
  if (title) boundary.title = title
  parent.boundaries = [...(parent.boundaries ?? []), boundary]
}

function removeBoundary(document: XmindDocument, raw: XmindOp): void {
  const parentId = stringOf(raw.parent ?? raw.parent_id ?? raw.parentId)
  const boundaryId = stringOf(raw.boundary_id ?? raw.boundaryId ?? raw.id)
  if (!parentId || !boundaryId) throw new Error('remove-boundary needs "parent" and "boundary_id".')
  const sheet = resolveSheet(document, stringOf(raw.sheet ?? raw.tab))
  const parent = findTopic(sheet.rootTopic, parentId)?.topic
  if (!parent) throw new Error(`No topic with id "${parentId}".`)
  parent.boundaries = (parent.boundaries ?? []).filter((item) => item.id !== boundaryId)
}

function normaliseRange(value: unknown): [number, number] {
  if (!Array.isArray(value) || value.length !== 2) {
    throw new Error('"range" must be [start, end] over the parent\'s attached children.')
  }
  const start = Number(value[0])
  const end = Number(value[1])
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start) {
    throw new Error('"range" must be two non-negative integers, start <= end.')
  }
  return [start, end]
}

// A small export so callers can ask what a sheet holds without importing the model module.
export function sheetTopics(sheet: XmindSheet): number {
  return attachedChildren(sheet.rootTopic).length
}
