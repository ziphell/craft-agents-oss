/**
 * The bytes of an attached picture, wherever they happen to live right now.
 *
 * A message carries the same attachment in three different shapes depending on how it got here:
 *
 * - `base64` — set by the renderer for a message being sent now;
 * - `storedPath` — the file the app copied into the session, present in everything that was
 *   persisted and read back;
 * - `resizedBase64` — the resized copy written when the original was too large for the API.
 *
 * Code that looked only at `base64` therefore worked for every fresh message and quietly lost the
 * picture for every one rebuilt from disk — a crash-recovered queue, a seeded context, a retry.
 * Losing a picture is not a safety problem; losing it *silently* is, because the person sees a
 * reply that could not have been written by a model that saw what they sent.
 */
import { readFile } from 'node:fs/promises';

import type { FileAttachment } from '../protocol/dto.ts';

export interface PictureBytes {
  data: Buffer;
  mimeType: string;
  /** Where it came from, for a log line that explains a slow turn. */
  from: 'inline' | 'stored' | 'resized';
}

/** `undefined` when the attachment is not a picture at all. */
export async function pictureBytes(attachment: FileAttachment): Promise<PictureBytes | undefined> {
  if (attachment.type !== 'image') return undefined;
  if (attachment.base64) {
    return { data: Buffer.from(attachment.base64, 'base64'), mimeType: attachment.mimeType, from: 'inline' };
  }
  if (attachment.storedPath) {
    const data = await readFile(attachment.storedPath).catch(() => undefined);
    if (data && data.length > 0) {
      return { data, mimeType: attachment.mimeType, from: 'stored' };
    }
  }
  const resized = (attachment as { resizedBase64?: string }).resizedBase64;
  if (resized) {
    return { data: Buffer.from(resized, 'base64'), mimeType: attachment.mimeType, from: 'resized' };
  }
  return undefined;
}
