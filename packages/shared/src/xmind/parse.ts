/**
 * Reading a `.xmind` file into the model the tool edits.
 *
 * Zen (XMind 2020 and later) keeps the document in `content.json`. XMind 8 and earlier keep it
 * in `content.xml`; that is a different document, and guessing at it silently is how a file gets
 * rewritten into something XMind no longer recognises. A legacy file is refused with a sentence
 * naming the version, and the user opens/saves it once in XMind — this is the honest boundary
 * until the XML reader exists.
 */

import { readJson, readText, readZip, resourceEntries } from './zip.ts'
import {
  attachedChildren,
  countTopics,
  resolveSheet,
  type XmindDocument,
  type XmindSheet,
  type XmindTopic,
} from './types.ts'

/** Parse the bytes of a `.xmind` file. */
export function parseXmind(bytes: Uint8Array): XmindDocument {
  const entries = readZip(bytes)
  const content = readJson<unknown>(entries, 'content.json')
  if (content === null) {
    if (readText(entries, 'content.xml') !== null) {
      throw new Error(
        'This is an XMind 8 file (content.xml). Open it once in XMind and save it, then retry — ' +
          'this tool writes the Zen format only.',
      )
    }
    throw new Error('Not an xmind workbook: the archive has neither content.json nor content.xml.')
  }

  const sheets = normaliseSheets(content)
  const metadata = readJson<Record<string, unknown>>(entries, 'metadata.json')
  const resources = new Map(resourceEntries(entries))

  return {
    sheets,
    metadata,
    resources,
    sourceBytes: bytes,
  }
}

/** `content.json` is an array of sheets; a couple of writers wrap it as `{ sheets }`. */
function normaliseSheets(content: unknown): XmindSheet[] {
  const raw = Array.isArray(content)
    ? content
    : content && typeof content === 'object' && Array.isArray((content as { sheets?: unknown }).sheets)
      ? (content as { sheets: unknown[] }).sheets
      : null
  if (!raw) throw new Error('content.json is not an array of sheets.')

  return raw.map((item, index) => {
    if (!item || typeof item !== 'object') throw new Error(`Sheet ${index + 1} is not an object.`)
    const sheet = item as XmindSheet
    if (!sheet.rootTopic || typeof sheet.rootTopic !== 'object') {
      throw new Error(`Sheet ${index + 1} has no rootTopic.`)
    }
    if (!sheet.id) sheet.id = `sheet-${index + 1}`
    if (!sheet.class) sheet.class = 'sheet'
    if (!sheet.title) sheet.title = `Sheet ${index + 1}`
    if (!sheet.rootTopic.id) sheet.rootTopic.id = `root-${index + 1}`
    if (!sheet.rootTopic.class) sheet.rootTopic.class = 'topic'
    return sheet
  })
}

/** One topic as the tool reports it: ids, titles and the facts an edit needs. */
export interface TopicView {
  id: string
  title: string
  notes?: string
  href?: string
  labels?: string[]
  markers?: string[]
  collapsed?: boolean
  structureClass?: string
  hasImage?: boolean
  children: TopicView[]
}

/** A tree for `read --json`, without the parts of XMind a caller does not act on. */
export function topicView(topic: XmindTopic): TopicView {
  const view: TopicView = {
    id: topic.id,
    title: typeof topic.title === 'string' ? topic.title : '',
    children: attachedChildren(topic).map(topicView),
  }
  const notes = topic.notes?.plain?.content ?? topic.notes?.realHTML?.content
  if (notes) view.notes = notes
  if (typeof topic.href === 'string' && topic.href) view.href = topic.href
  if (Array.isArray(topic.labels) && topic.labels.length) view.labels = [...topic.labels]
  const markers = markerIds(topic)
  if (markers.length) view.markers = markers
  if (topic.folded === true || (topic as { collapsed?: boolean }).collapsed === true) {
    view.collapsed = true
  }
  if (typeof topic.structureClass === 'string' && topic.structureClass) {
    view.structureClass = topic.structureClass
  }
  if (topic.image && typeof topic.image === 'object') view.hasImage = true
  return view
}

/** Marker ids from either shape XMind has used. */
export function markerIds(topic: XmindTopic): string[] {
  if (!Array.isArray(topic.markers)) return []
  return topic.markers
    .map((marker) => (typeof marker === 'string' ? marker : marker?.markerId))
    .filter((marker): marker is string => typeof marker === 'string' && marker.length > 0)
}

/** A sheet's tree, as `read --json` reports it. */
export function sheetView(sheet: XmindSheet): TopicView {
  return topicView(sheet.rootTopic)
}

/** What `info` prints: the canvases, their roots and sizes. */
export function infoText(document: XmindDocument): string {
  if (document.sheets.length === 0) return 'This workbook has no sheets.'
  return document.sheets
    .map((sheet, index) => {
      const root = sheet.rootTopic
      const title = typeof root.title === 'string' && root.title ? root.title : '(untitled root)'
      const relationships = Array.isArray(sheet.relationships) ? sheet.relationships.length : 0
      const detached = sheet.rootTopic.children?.detached?.length ?? 0
      const parts = [
        `${index + 1}. ${sheet.title}`,
        `   root: ${title}`,
        `   topics: ${countTopics(root)}`,
      ]
      if (detached) parts.push(`   floating: ${detached}`)
      if (relationships) parts.push(`   relationships: ${relationships}`)
      return parts.join('\n')
    })
    .join('\n\n')
}

/**
 * A sheet as a Markdown outline — the shape a model reads fastest.
 *
 * Only `attached` children are drawn: floating topics are not a hierarchy, and folding them into
 * one would invent a parent they do not have. Notes are appended to the line they belong to.
 */
export function outlineText(document: XmindDocument, sheetName?: string): string {
  const sheet = resolveSheet(document, sheetName)
  const lines: string[] = []
  const walk = (topic: XmindTopic, depth: number) => {
    const title = typeof topic.title === 'string' ? topic.title : ''
    const notes = topic.notes?.plain?.content ?? topic.notes?.realHTML?.content
    const suffix = notes ? ` — ${notes.replace(/\s+/g, ' ').trim()}` : ''
    lines.push(`${'  '.repeat(depth)}- ${title}${suffix}`)
    for (const child of attachedChildren(topic)) walk(child, depth + 1)
  }
  walk(sheet.rootTopic, 0)
  return `# ${sheet.title}\n\n${lines.join('\n')}\n`
}
