/**
 * The `.xmind` document, as XMind stores it.
 *
 * A `.xmind` is a zip; the document itself is `content.json` — an array of **sheets** (the
 * canvases along the bottom of the window), each holding one `rootTopic` whose children live
 * under `children.attached`. Floating topics are `children.detached`, summaries and callouts have
 * buckets of their own, and relationships, boundaries and the theme belong to the **sheet**, not
 * to a topic.
 *
 * Nothing here is normalised away. XMind writes fields this app does not model yet (layouts,
 * zone ids, extension blobs, style references), and a save that drops them is a document that
 * opens differently in XMind. So every type carries an index signature and the read path keeps
 * the original object: an edit changes the keys it means to change and writes the rest back.
 */

export interface XmindNotes {
  plain?: { content?: string }
  realHTML?: { content?: string }
}

export interface XmindMarker {
  markerId: string
  [key: string]: unknown
}

export interface XmindImage {
  src?: string
  width?: number
  height?: number
  [key: string]: unknown
}

export interface XmindSummary {
  id: string
  range?: [number, number]
  topicId?: string
  [key: string]: unknown
}

export interface XmindBoundary {
  id: string
  range?: [number, number]
  title?: string
  [key: string]: unknown
}

export interface XmindRelationship {
  id: string
  end1Id: string
  end2Id: string
  title?: string
  [key: string]: unknown
}

export interface XmindStyle {
  id?: string
  properties?: Record<string, string>
  [key: string]: unknown
}

export interface XmindChildren {
  attached?: XmindTopic[]
  detached?: XmindTopic[]
  callout?: XmindTopic[]
  summary?: XmindTopic[]
  [key: string]: unknown
}

export interface XmindTopic {
  id: string
  class?: string
  title?: string
  notes?: XmindNotes
  labels?: string[]
  markers?: Array<XmindMarker | string>
  href?: string
  image?: XmindImage
  children?: XmindChildren
  summaries?: XmindSummary[]
  boundaries?: XmindBoundary[]
  style?: XmindStyle
  structureClass?: string
  [key: string]: unknown
}

export interface XmindSheet {
  id: string
  class?: string
  title: string
  rootTopic: XmindTopic
  theme?: Record<string, unknown>
  relationships?: XmindRelationship[]
  extensions?: unknown[]
  topicPositioning?: string
  [key: string]: unknown
}

export interface XmindDocument {
  sheets: XmindSheet[]
  /** `metadata.json`, kept verbatim so a save does not restamp the file's creator. */
  metadata: Record<string, unknown> | null
  /** Every zip entry that is not one of the three JSON files, by path — images, thumbnails. */
  resources: Map<string, Uint8Array>
  /** The file's bytes as they were read, for a save guard. Absent for a new document. */
  sourceBytes?: Uint8Array
}

/** The child list a topic's tree is read from, created when absent. */
export function ensureAttached(topic: XmindTopic): XmindTopic[] {
  if (!topic.children) topic.children = {}
  if (!Array.isArray(topic.children.attached)) topic.children.attached = []
  return topic.children.attached
}

/** The attached children, without creating anything. */
export function attachedChildren(topic: XmindTopic): XmindTopic[] {
  const attached = topic.children?.attached
  return Array.isArray(attached) ? attached : []
}

/** Every topic in a tree, including detached topics, callouts and summary text nodes. */
export function walkTopics(root: XmindTopic, visit: (topic: XmindTopic, depth: number) => void): void {
  const walk = (topic: XmindTopic, depth: number) => {
    visit(topic, depth)
    const children = topic.children
    if (!children) return
    for (const key of ['attached', 'detached', 'callout', 'summary'] as const) {
      const list = children[key]
      if (!Array.isArray(list)) continue
      for (const child of list) walk(child, depth + 1)
    }
  }
  walk(root, 0)
}

/** How many topics a tree holds, root included. */
export function countTopics(root: XmindTopic): number {
  let count = 0
  walkTopics(root, () => {
    count += 1
  })
  return count
}

/** Where a topic sits: its parent, the list it is in, and its index in that list. */
export interface TopicLocation {
  topic: XmindTopic
  parent: XmindTopic | null
  siblings: XmindTopic[]
  index: number
}

/**
 * Find a topic by id.
 *
 * Ids are UUID-like and unique in a file, so the first match is the answer; a miss is `null`
 * rather than a guess, because an edit aimed at one node and landing on another is the one
 * failure a mind map cannot show.
 */
export function findTopic(root: XmindTopic, id: string): TopicLocation | null {
  const search = (topic: XmindTopic, parent: XmindTopic | null): TopicLocation | null => {
    if (topic.id === id) {
      const siblings = parent
        ? siblingsOf(parent, topic)
        : { list: [] as XmindTopic[], index: -1 }
      return { topic, parent, siblings: siblings.list, index: siblings.index }
    }
    const children = topic.children
    if (!children) return null
    for (const key of ['attached', 'detached', 'callout', 'summary'] as const) {
      const list = children[key]
      if (!Array.isArray(list)) continue
      for (const child of list) {
        const found = search(child, topic)
        if (found) return found
      }
    }
    return null
  }
  return search(root, null)
}

/** The list a child is in, and its index — the parent's bucket, not only `attached`. */
function siblingsOf(parent: XmindTopic, child: XmindTopic): { list: XmindTopic[]; index: number } {
  const children = parent.children
  if (children) {
    for (const key of ['attached', 'detached', 'callout', 'summary'] as const) {
      const list = children[key]
      if (!Array.isArray(list)) continue
      const index = list.indexOf(child)
      if (index !== -1) return { list, index }
    }
  }
  return { list: [], index: -1 }
}

/** Find a topic whose title contains `match`, at the given 0-based occurrence. */
export function findTopicByText(
  root: XmindTopic,
  match: string,
  occurrence = 0,
): TopicLocation | null {
  const needle = match.trim()
  if (!needle) return null
  let seen = 0
  let answer: TopicLocation | null = null
  walkTopics(root, (topic) => {
    if (answer) return
    const title = typeof topic.title === 'string' ? topic.title : ''
    if (!title.includes(needle)) return
    if (seen === occurrence) {
      answer = findTopic(root, topic.id)
      return
    }
    seen += 1
  })
  return answer
}

/** Whether `candidate` is inside `root` (or is `root` itself). */
export function isInside(candidate: XmindTopic, root: XmindTopic): boolean {
  let found = false
  walkTopics(root, (topic) => {
    if (topic === candidate) found = true
  })
  return found
}

/** A 26-character id, the shape XMind writes (a UUID without its dashes, truncated). */
export function generateId(): string {
  const cryptoApi = globalThis.crypto
  if (cryptoApi && typeof cryptoApi.getRandomValues === 'function') {
    const bytes = new Uint8Array(13)
    cryptoApi.getRandomValues(bytes)
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('').slice(0, 26)
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`.slice(0, 26)
}

/** A fresh topic with an id and a title. */
export function newTopic(title: string, id = generateId()): XmindTopic {
  return { id, class: 'topic', title, children: { attached: [] } }
}

/** A sheet around one root topic. */
export function newSheet(title: string, rootTopic: XmindTopic, id = generateId()): XmindSheet {
  return { id, class: 'sheet', title, rootTopic, theme: {}, topicOverlapping: 'overlap' }
}

/** The sheet a command names, or the first one — never a silent miss. */
export function resolveSheet(document: XmindDocument, name?: string): XmindSheet {
  if (!name) {
    const first = document.sheets[0]
    if (!first) throw new Error('This workbook has no sheets.')
    return first
  }
  const match = document.sheets.find((sheet) => sheet.title === name || sheet.id === name)
  if (!match) {
    throw new Error(
      `No sheet named "${name}". Sheets: ${document.sheets.map((sheet) => sheet.title).join(', ')}.`,
    )
  }
  return match
}
