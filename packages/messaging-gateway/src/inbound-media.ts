/**
 * What a chat platform handed us, made usable before anything downstream reads it.
 *
 * Two things go wrong on the way from a phone to a model, and both are silent:
 *
 * - **The picture is not one a vision API accepts.** An iPhone sends HEIC, an Android camera may
 *   send AVIF or TIFF; providers take jpeg/png/gif/webp and answer an unsupported type either with
 *   an error that fails the whole turn or by dropping the image, depending on the backend. Craft
 *   already owns the fix — `img-tool normalize` decodes HEIC itself, bakes EXIF orientation into
 *   the pixels and re-encodes AVIF — and the desktop upload path already calls it. This module is
 *   the same step for the messaging door, so a photo forwarded in WeChat arrives looking like the
 *   photo the sender saw.
 * - **The voice bubble is audio the model cannot hear.** Platforms that transcribe (WeCom, and
 *   iLink most of the time) hand us words; when they don't, the payload is SILK, which no model and
 *   no local engine reads. We try the person's own speech-to-text door and, when that cannot read
 *   the container, say so in the conversation instead of forwarding a file nobody opens.
 *
 * Everything here degrades: a build without the bundled tools keeps the bytes the platform sent,
 * which is exactly the behaviour before this module existed.
 */

import { copyFile, mkdtemp, open, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, extname, join } from 'node:path'
import { executeAsrToolCommand } from '@craft-agent/shared/agent/asr-commands'
import { runCliTool, type CliRun } from '@craft-agent/shared/utils/cli-tool'
import { sniffImage, type SniffedImage } from './image-sniff'
import type { MessagingLogger } from './types'

const NOOP_LOGGER: MessagingLogger = {
  info: () => {},
  warn: () => {},
  error: () => {},
  child: () => NOOP_LOGGER,
}

/** Formats a vision API takes as they are. Anything else has to be re-encoded first. */
const VISION_MIME = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp'])

/**
 * Formats whose pixels may not be the ones a viewer shows: HEIC/HEIF (sharp cannot even decode
 * them), AVIF (decodable but no provider takes it) and JPEG/WebP carrying an EXIF orientation.
 * `img-tool normalize` handles exactly this set and copies anything already right byte for byte.
 */
const NORMALIZE = new Set(['image/heic', 'image/heif', 'image/avif', 'image/jpeg', 'image/webp'])

/** Readable by sharp, rejected by providers: convert, don't normalise. */
const CONVERT = new Set(['image/bmp', 'image/tiff'])

/** True once the tool has been found unbuilt, so every later image skips the spawn. */
let toolsUnavailable = false

export interface PreparedImage {
  /** Where the bytes to use live; the original path when nothing had to change. */
  path: string
  /** Name to store it under — carries `.jpg` once the picture was re-encoded. */
  name: string
  mimeType: string
  /** True when the bytes were re-encoded. */
  changed: boolean
  /** Removes the temporary output; a no-op when `changed` is false. */
  cleanup: () => Promise<void>
}

const noCleanup = async (): Promise<void> => {}

/** How a bundled tool is run; a test supplies its own so the decision is what gets asserted. */
export type ToolRunner = (
  name: string,
  args: readonly string[],
  options?: { timeoutMs?: number },
) => Promise<CliRun>

export interface InboundMediaOptions {
  runTool?: ToolRunner
}

/** The first bytes of a file, enough for every magic this module checks. */
async function headOf(path: string, bytes = 32): Promise<Buffer | null> {
  try {
    const handle = await open(path, 'r')
    try {
      const buffer = Buffer.alloc(bytes)
      const { bytesRead } = await handle.read(buffer, 0, bytes, 0)
      return buffer.subarray(0, bytesRead)
    } finally {
      await handle.close()
    }
  } catch {
    return null
  }
}

/** What the file actually is, by magic bytes — `null` when it is not a picture. */
export async function sniffImageFile(path: string): Promise<SniffedImage | null> {
  const head = await headOf(path)
  return head ? sniffImage(head) : null
}

/** `photo.heic` → `photo.jpg`, keeping whatever the sender called it. */
function nameAsJpeg(name: string): string {
  const stem = basename(name, extname(name)) || 'image'
  return `${stem}.jpg`
}

/**
 * Turn one inbound picture into something a model can look at.
 *
 * Returns `null` when the file is not an image this module recognises, or when the tools are not
 * built — the caller then keeps the attachment exactly as the platform sent it.
 */
export async function prepareInboundImage(
  input: { path: string; name: string; mimeType?: string },
  log: MessagingLogger = NOOP_LOGGER,
  options: InboundMediaOptions = {},
): Promise<PreparedImage | null> {
  if (toolsUnavailable) return null
  const runTool: ToolRunner = options.runTool ?? runCliTool

  // The declared type is a hint from the platform; the bytes decide. A file named `.bin` that is
  // really a JPEG is the common case on WeChat, and a `.jpg` that is really HEIC is the iPhone case.
  const sniffed = await sniffImageFile(input.path)
  if (!sniffed) return null

  const needsNormalize = NORMALIZE.has(sniffed.mime)
  const needsConvert = CONVERT.has(sniffed.mime)
  if (!needsNormalize && !needsConvert) {
    // Already a format providers take and not one that can hide an orientation tag.
    return { path: input.path, name: input.name, mimeType: sniffed.mime, changed: false, cleanup: noCleanup }
  }

  const dir = await mkdtemp(join(tmpdir(), 'craft-inbound-image-'))
  const output = join(dir, 'image.jpg')
  try {
    const run = needsNormalize
      ? await runTool('img-tool', ['normalize', input.path, '-o', output], { timeoutMs: 120_000 })
      : await runTool(
          'img-tool',
          ['convert', input.path, '--format', 'jpeg', '-o', output],
          { timeoutMs: 120_000 },
        )

    if (!run.ok) {
      // Not built (headless server, fresh checkout) or crashed on this file: keep what we have and
      // stop asking. One log line, not one per photo.
      if (run.message) toolsUnavailable = true
      log.warn('could not prepare an inbound image', {
        event: 'inbound_image_prepare_failed',
        name: input.name,
        mimeType: sniffed.mime,
        reason: run.message ?? run.stderr.slice(0, 400),
      })
      await rm(dir, { recursive: true, force: true }).catch(() => {})
      return null
    }

    if (needsNormalize) {
      let changed = false
      try {
        changed = (JSON.parse(run.stdout) as { changed?: boolean }).changed === true
      } catch {
        changed = false
      }
      if (!changed) {
        // Already upright and already a provider format: the original bytes are the answer.
        await rm(dir, { recursive: true, force: true }).catch(() => {})
        return { path: input.path, name: input.name, mimeType: sniffed.mime, changed: false, cleanup: noCleanup }
      }
    }

    return {
      path: output,
      name: nameAsJpeg(input.name),
      mimeType: 'image/jpeg',
      changed: true,
      cleanup: async () => {
        await rm(dir, { recursive: true, force: true }).catch(() => {})
      },
    }
  } catch (error) {
    await rm(dir, { recursive: true, force: true }).catch(() => {})
    log.warn('inbound image preparation threw', {
      event: 'inbound_image_prepare_threw',
      name: input.name,
      error: error instanceof Error ? error.message : String(error),
    })
    return null
  }
}

/**
 * Copy a prepared picture next to the source so the caller can read it from a stable path.
 *
 * `prepareInboundImage` writes into a temp directory that its own `cleanup` removes; the router
 * needs the bytes to outlive that, and the stored copy is what every later reader looks at.
 */
export async function materializePreparedImage(prepared: PreparedImage, target: string): Promise<void> {
  await copyFile(prepared.path, target)
}

/**
 * Words for an inbound voice bubble, through the same door the agent uses.
 *
 * The person's own setting decides local or cloud (that is what `asr_tool` is), so this cannot
 * disagree with what a conversation would do. `container` is named back to the caller when
 * nothing can read it — SILK is the case that matters: WeChat's own payload when the platform did
 * not transcribe, which neither sherpa nor the cloud APIs accept.
 */
export async function transcribeInboundVoice(
  input: { path: string; sessionPath: string; mimeType?: string },
  log: MessagingLogger = NOOP_LOGGER,
): Promise<string | null> {
  try {
    const run = await executeAsrToolCommand({
      command: ['transcribe', input.path, '--format', 'json'],
      workspaceRootPath: input.sessionPath,
    })
    const output = run.output.trim()
    if (!output || output.startsWith('Error:')) {
      log.info('inbound voice was not transcribed', {
        event: 'inbound_voice_not_transcribed',
        mimeType: input.mimeType,
        reason: output.replace(/^Error:\s*/, '').slice(0, 300),
      })
      return null
    }
    if (!output.startsWith('{')) {
      // A sentence instead of the envelope: an answer about the file ("no speech"), not words.
      return null
    }
    const answer = JSON.parse(output) as { text?: string }
    const text = (answer.text ?? '').trim()
    return text.length > 0 ? text : null
  } catch (error) {
    log.warn('inbound voice transcription threw', {
      event: 'inbound_voice_threw',
      error: error instanceof Error ? error.message : String(error),
    })
    return null
  }
}

/** What a voice bubble with no words gets instead of silence. */
export const VOICE_NOT_TRANSCRIBED_NOTE =
  '[语音] 这条语音没能转写成文字（发送方平台没有提供转写，本机也读不了该音频格式）。请重发文字，或让对方用文字。'

/** Export for tests: the sets that decide what happens to a picture. */
export const inboundImagePolicy = { VISION_MIME, NORMALIZE, CONVERT }
