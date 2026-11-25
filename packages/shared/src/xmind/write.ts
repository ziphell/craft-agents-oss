/**
 * Writing a `.xmind` file.
 *
 * Two paths, deliberately kept apart:
 *
 * - **create** builds a new workbook from a spec (a Markdown outline or JSON tree). Every topic
 *   is new, so fresh ids are correct.
 * - **save** writes an **already-parsed** workbook back. It changes `content.json` and nothing
 *   else it was not asked to change; `metadata.json` and every resource are carried verbatim.
 *   This is what makes `apply` safe: ids, styles and fields this app does not model survive.
 */

import { strToU8 } from 'fflate'
import { writeZip, type ZipEntries } from './zip.ts'
import {
  ensureAttached,
  newSheet,
  newTopic,
  walkTopics,
  type XmindDocument,
  type XmindRelationship,
  type XmindSheet,
  type XmindTopic,
} from './types.ts'

/** One topic in a spec, before ids exist. */
export interface TopicSpec {
  title: string
  notes?: string
  labels?: string[]
  href?: string
  collapsed?: boolean
  markers?: string[]
  structureClass?: string
  children?: TopicSpec[]
}

/** One canvas in a spec. */
export interface SheetSpec {
  title: string
  root: TopicSpec
  theme?: Record<string, unknown>
  relationships?: Array<{ source: string; target: string; title?: string }>
}

/** A whole workbook in a spec. */
export interface WorkbookSpec {
  sheets: SheetSpec[]
}

/** Build a new workbook from a spec. */
export function documentFromSpec(spec: WorkbookSpec): XmindDocument {
  if (!Array.isArray(spec.sheets) || spec.sheets.length === 0) {
    throw new Error('A workbook needs at least one sheet.')
  }
  const sheets = spec.sheets.map((sheet) => buildSheet(sheet))
  return { sheets, metadata: null, resources: new Map() }
}

function buildSheet(spec: SheetSpec): XmindSheet {
  const root = buildTopic(spec.root)
  const sheet = newSheet(spec.title || 'Sheet 1', root)
  if (spec.theme) sheet.theme = spec.theme
  if (spec.relationships?.length) {
    const byTitle = new Map<string, string>()
    walkTopics(root, (topic) => {
      if (typeof topic.title === 'string') byTitle.set(topic.title, topic.id)
    })
    sheet.relationships = spec.relationships.map((relationship) => {
      const end1Id = byTitle.get(relationship.source)
      const end2Id = byTitle.get(relationship.target)
      if (!end1Id) throw new Error(`Relationship source not found: "${relationship.source}"`)
      if (!end2Id) throw new Error(`Relationship target not found: "${relationship.target}"`)
      const result: XmindRelationship = {
        id: `${end1Id}-${end2Id}`.slice(0, 26),
        end1Id,
        end2Id,
      }
      if (relationship.title) result.title = relationship.title
      return result
    })
  }
  return sheet
}

function buildTopic(spec: TopicSpec): XmindTopic {
  const topic = newTopic(spec.title)
  if (spec.notes) topic.notes = { plain: { content: spec.notes }, realHTML: { content: spec.notes } }
  if (spec.labels?.length) topic.labels = [...spec.labels]
  if (spec.href) topic.href = spec.href
  if (spec.collapsed) topic.folded = true
  if (spec.markers?.length) topic.markers = spec.markers.map((markerId) => ({ markerId }))
  if (spec.structureClass) topic.structureClass = spec.structureClass
  const children = ensureAttached(topic)
  for (const child of spec.children ?? []) children.push(buildTopic(child))
  return topic
}

/**
 * A Markdown outline as a workbook.
 *
 * Two shapes are accepted because both are written by people: headings (`#` root, `##` branch),
 * and indented bullets (`-` root, two spaces per level). A file that is neither is one root
 * topic with the sheet's name — the honest reading of "make a mind map out of this file".
 */
export function documentFromOutline(markdown: string, sheetTitle?: string): XmindDocument {
  const lines = markdown
    .replace(/^\uFEFF/, '')
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0 && !line.trim().startsWith('%%'))

  const entries = outlineEntries(lines)
  if (entries.length > 0) {
    const rootSpec = outlineTree(entries)
    return documentFromSpec({
      sheets: [
        {
          title: sheetTitle || stripMarkdown(rootSpec.title) || 'Mind map',
          root: rootSpec,
        },
      ],
    })
  }

  const title = sheetTitle || lines[0]?.trim() || 'Mind map'
  return documentFromSpec({ sheets: [{ title, root: { title } }] })
}

/**
 * Headings and bullets in one pass.
 *
 * People mix them: `# Launch` over a list of branches is the commonest outline there is. A bullet
 * under the last heading is one level below it (its own indentation adds more), and a file with no
 * headings is a plain indented list whose first bullet is the root.
 */
function outlineEntries(lines: string[]): Array<{ level: number; title: string }> {
  const entries: Array<{ level: number; title: string }> = []
  let headingLevel = 0
  for (const line of lines) {
    const heading = /^(#{1,6})\s+(.*)$/.exec(line.trim())
    if (heading) {
      headingLevel = heading[1]?.length ?? 1
      entries.push({ level: headingLevel, title: stripMarkdown(heading[2] ?? '') })
      continue
    }
    const bullet = parseBullet(line)
    if (!bullet) continue
    entries.push({
      level: headingLevel > 0 ? headingLevel + 1 + bullet.indent : 1 + bullet.indent,
      title: bullet.text,
    })
  }
  return entries
}

function outlineTree(entries: Array<{ level: number; title: string }>): TopicSpec {
  type Frame = { level: number; spec: TopicSpec }
  let root: TopicSpec | null = null
  const stack: Frame[] = []
  for (const entry of entries) {
    const spec: TopicSpec = { title: entry.title, children: [] }
    while (stack.length > 0 && (stack[stack.length - 1]?.level ?? 0) >= entry.level) stack.pop()
    if (stack.length === 0) {
      if (root === null) root = spec
      else root.children?.push(spec)
    } else {
      stack[stack.length - 1]?.spec.children?.push(spec)
    }
    stack.push({ level: entry.level, spec })
  }
  return root ?? { title: 'Mind map' }
}

function parseBullet(line: string): { indent: number; text: string } | null {
  const match = /^(\s*)[-*+]\s+(.*)$/.exec(line)
  if (!match) return null
  const indentText = (match[1] ?? '').replace(/\t/g, '  ')
  return { indent: Math.floor(indentText.length / 2), text: stripMarkdown(match[2] ?? '') }
}

/** Strip the inline Markdown people put in a heading, so the topic is the words. */
function stripMarkdown(text: string): string {
  return text
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .trim()
}

/** The metadata a new file carries. A parsed file keeps its own. */
function defaultMetadata(): Record<string, unknown> {
  return {
    dataStructureVersion: '3',
    creator: { name: 'Craft Agents', version: '1.0.0' },
    layoutEngineVersion: '5',
  }
}

/**
 * Write a workbook back to bytes.
 *
 * `manifest.json` is written first, as XMind's own files do; every resource the read path found
 * is written back unchanged. A topic with no id gets one here rather than producing a file XMind
 * silently drops nodes from.
 */
export function serializeXmind(document: XmindDocument): Uint8Array {
  if (document.sheets.length === 0) throw new Error('This workbook has no sheets.')

  let counter = 0
  for (const sheet of document.sheets) {
    walkTopics(sheet.rootTopic, (topic) => {
      if (!topic.id) topic.id = `topic-${Date.now()}-${counter++}`
      if (!topic.class) topic.class = 'topic'
    })
  }

  const metadata = document.metadata ?? defaultMetadata()
  const resources = new Map<string, Uint8Array>(document.resources)
  const fileEntries: Record<string, Record<string, never>> = {
    'content.json': {},
    'metadata.json': {},
  }
  for (const [name] of resources) fileEntries[name] = {}

  const entries: ZipEntries = {
    'manifest.json': strToU8(JSON.stringify({ 'file-entries': fileEntries })),
    'content.json': strToU8(JSON.stringify(document.sheets)),
    'metadata.json': strToU8(JSON.stringify(metadata)),
  }
  for (const [name, data] of resources) entries[name] = data

  return writeZip(entries)
}
