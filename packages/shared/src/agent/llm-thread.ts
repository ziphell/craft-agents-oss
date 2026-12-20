/**
 * Handles for continuing a secondary-model conversation (`call_llm` / `understand_tool` thread).
 *
 * Every answer is an immutable node with its own handle, like a response in an API's stateful
 * conversation: `<sessionDir>/threads/<handle>/thread.json` records the node's `parentId` (the
 * answer it continued from, absent for a first call) and what that engine needs to replay it —
 * omni its frozen exchange file (`turn.json`), Claude the SDK session for this node's lineage,
 * Pi the file-backed session for this node's lineage. Continuing from a handle creates a new node
 * pointing at it; the old node is never modified, so continuing from an earlier handle branches
 * naturally.
 *
 * The frozen turn is an engine-defined record of the exchange (for omni: protocol-neutral parts
 * with raw base64 media payloads). This layer stores and integrity-checks it without knowing any
 * wire format; the engine's wire layer rebuilds the request exactly from it. Everything is plain
 * JSON on disk — nothing is compressed.
 *
 * Disk is the only thread state: nothing of the conversation (images included) is kept in memory
 * between calls, and a saved node stays usable for as long as the conversation folder does — no
 * idle expiry, no eviction, and nothing in this module deletes a thread.
 */

import { createHash, randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

/** A short opaque handle. `prefix` names the engine so a follow-up can be routed by its handle. */
export function newLlmThreadId(prefix = 'llm'): string {
  return `${prefix}-${randomBytes(4).toString('hex')}`
}

/** The footer line a tool appends to its result so the agent can continue the thread. */
export function llmThreadFooter(id: string): string {
  return `— thread ${id}`
}

/** What the caller reads when a handle no longer resolves. */
export function llmThreadNotFoundMessage(id: string): string {
  return (
    `Thread "${id}" is no longer active (it was never saved, or the conversation restarted). ` +
    'Start a new call without thread.'
  )
}

/** What the caller reads when saved data exists but cannot be read back faithfully. */
export function llmThreadUnreadableMessage(id: string): string {
  return (
    `Thread "${id}" can no longer be read (its saved conversation is missing or damaged). ` +
    'Start a new call without thread.'
  )
}

/** What the caller reads when a follow-up tries to change the thread's system prompt. */
export function llmThreadSystemPromptMismatchMessage(): string {
  return (
    'systemPrompt is fixed for a thread and cannot change mid-thread. ' +
    'Leave it out on the follow-up, or start a new call without thread.'
  )
}

// ============================================================
// Persisted threads: <sessionDir>/threads/<handle>/
// ============================================================

export type LlmThreadEngine = 'omni' | 'claude' | 'pi'

/** One frozen exchange stored by the omni engine. */
export interface LlmThreadTurn {
  /** The exact user content parts sent (instruction, frames, audio, question). */
  user: unknown
  /** The assistant's answer text, exactly as it enters the history. */
  assistant: string
}

/** One immutable exchange file a manifest points at. */
export interface LlmThreadTurnRef {
  file: string
  /** Uncompressed JSON length, checked on read. */
  bytes: number
  /** sha256 of the uncompressed JSON, checked on read. */
  sha256: string
}

/**
 * `thread.json` — one answer node's small index. `parentId` is the answer it continued from
 * (absent for the first call of a chain); the engine-specific fields hold what that engine needs
 * to replay this node: omni its frozen exchange, Claude its SDK session, Pi its session file.
 */
export interface LlmThreadManifest {
  version: 1
  id: string
  /** The response this node continued from; absent for a chain's first call. */
  parentId?: string
  engine: LlmThreadEngine
  createdAt: number
  /** omni: this node's frozen exchange. */
  turn?: LlmThreadTurnRef
  /** claude: the SDK session holding this node's lineage. */
  sdkSessionId?: string
  /** claude/pi: the model this node answered with and its forced system prompt. */
  model?: string
  systemPrompt?: string
  /** pi: the file-backed session, relative to the node directory, and its id. */
  piSessionFile?: string
  piSessionId?: string
}

const MANIFEST_FILE = 'thread.json'

/** A handle becomes a directory name — refuse anything that could escape the thread store. */
export function isSafeLlmThreadId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(id)
}

export function llmThreadDir(rootDir: string, id: string): string {
  return join(rootDir, id)
}

export async function readLlmThreadManifest(
  rootDir: string,
  id: string,
): Promise<LlmThreadManifest | undefined> {
  if (!isSafeLlmThreadId(id)) return undefined
  try {
    const raw = await readFile(join(llmThreadDir(rootDir, id), MANIFEST_FILE), 'utf8')
    const parsed = JSON.parse(raw) as LlmThreadManifest
    if (!parsed || parsed.version !== 1 || parsed.id !== id) return undefined
    return parsed
  } catch {
    return undefined
  }
}

/** Read a saved thread's manifest; `undefined` when it was never saved or is unreadable. */
export async function loadLlmThreadManifest(
  rootDir: string,
  id: string,
): Promise<LlmThreadManifest | undefined> {
  return readLlmThreadManifest(rootDir, id)
}

/** Write the manifest atomically (temp + rename), so a crash never leaves half a JSON file. */
export async function writeLlmThreadManifest(
  rootDir: string,
  manifest: LlmThreadManifest,
): Promise<void> {
  if (!isSafeLlmThreadId(manifest.id)) {
    throw new Error(`Refusing to write a thread with an unsafe handle: ${manifest.id}`)
  }
  const dir = llmThreadDir(rootDir, manifest.id)
  await mkdir(dir, { recursive: true })
  const target = join(dir, MANIFEST_FILE)
  const temp = `${target}.${process.pid}.${randomBytes(3).toString('hex')}.tmp`
  await writeFile(temp, JSON.stringify(manifest), 'utf8')
  await rename(temp, target)
}

const TURN_FILE = 'turn.json'

/**
 * Freeze one exchange into an immutable plain-JSON file exactly as it went on the wire (base64
 * media included). Returns the manifest reference (length + sha256) that makes a silent change
 * on read impossible.
 */
export async function writeLlmThreadTurn(
  rootDir: string,
  threadId: string,
  turn: LlmThreadTurn,
): Promise<LlmThreadTurnRef> {
  if (!isSafeLlmThreadId(threadId)) {
    throw new Error(`Refusing to write a turn for an unsafe thread handle: ${threadId}`)
  }
  const dir = llmThreadDir(rootDir, threadId)
  const raw = Buffer.from(JSON.stringify(turn), 'utf8')
  const sha256 = createHash('sha256').update(raw).digest('hex')
  await mkdir(dir, { recursive: true })
  const target = join(dir, TURN_FILE)
  const temp = `${target}.${process.pid}.${randomBytes(3).toString('hex')}.tmp`
  await writeFile(temp, raw)
  await rename(temp, target)
  return { file: TURN_FILE, bytes: raw.length, sha256 }
}

/** Read a frozen turn back; `undefined` when the file is missing, corrupted or was tampered with. */
export async function readLlmThreadTurn(
  rootDir: string,
  threadId: string,
  ref: LlmThreadTurnRef,
): Promise<LlmThreadTurn | undefined> {
  if (!isSafeLlmThreadId(threadId) || ref.file !== TURN_FILE) return undefined
  try {
    const raw = await readFile(join(llmThreadDir(rootDir, threadId), ref.file))
    if (raw.length !== ref.bytes) return undefined
    if (createHash('sha256').update(raw).digest('hex') !== ref.sha256) return undefined
    const parsed = JSON.parse(raw.toString('utf8')) as { user?: unknown; assistant?: unknown }
    if (!parsed || typeof parsed.assistant !== 'string') return undefined
    return { user: parsed.user, assistant: parsed.assistant }
  } catch {
    return undefined
  }
}
