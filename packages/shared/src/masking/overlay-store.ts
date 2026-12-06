/**
 * Mask layers on disk.
 *
 * The masked picture is `picture ⊕ layer`, and the layer is the small half: a few kilobytes of
 * blocks and placeholder glyphs. Keeping it means a picture that came in with a message — which
 * rides along in every later request — is covered again by compositing instead of by running
 * detection, recognition, layout and the entity pass a second time.
 *
 * Three things decide whether a layer is still the right one, and all three are in its name:
 *
 * - the picture it covers (`sha256` of the bytes actually composited on);
 * - the settings that produced it (the word lists);
 * - the map's salt, because a placeholder written into the picture is an id, and ids belong to a
 *   map. A new map means the glyphs in the old layer would name entities that no longer exist.
 *
 * Nothing else is stored, and nothing is ever written over a picture: the layer is additive, so
 * the original is still there to be re-masked under different settings or shown to its owner.
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { MaskableEntityType } from './types.ts';

/** Two layers per picture: the current settings and the ones it replaced. */
const LAYERS_PER_PICTURE = 2;

export interface OverlayKeyInput {
  /** The bytes the layer is composited onto. */
  picture: Buffer;
  settings: {
    terms?: readonly string[];
    types?: Partial<Record<MaskableEntityType, boolean>>;
    seal?: boolean;
  };
  salt: Uint8Array;
}

const digest = (value: string | Buffer): string =>
  createHash('sha256').update(value).digest('base64url').slice(0, 16);

export function overlayKey(input: OverlayKeyInput): string {
  const types = Object.entries(input.settings.types ?? {}).sort(([a], [b]) => a.localeCompare(b));
  const settings = JSON.stringify([
    input.settings.terms ?? [],
    types,
    input.settings.seal ?? true,
  ]);
  return [digest(input.picture), digest(settings), digest(Buffer.from(input.salt))].join('-');
}

const folder = (sessionDir: string): string => join(sessionDir, 'mask-overlays');

/** The picture hash is the first segment, which is how old layers of one picture are found. */
const pictureOf = (key: string): string => key.split('-')[0] ?? '';

export async function readOverlay(sessionDir: string, key: string): Promise<Buffer | undefined> {
  return readFile(join(folder(sessionDir), `${key}.png`)).catch(() => undefined);
}

export async function writeOverlay(sessionDir: string, key: string, png: Buffer): Promise<void> {
  const dir = folder(sessionDir);
  await mkdir(dir, { recursive: true }).catch(() => undefined);
  await writeFile(join(dir, `${key}.png`), png).catch(() => undefined);
  await pruneLayers(dir, pictureOf(key)).catch(() => undefined);
}

/** Keep the newest `LAYERS_PER_PICTURE` layers of one picture; settings change, layers accumulate. */
async function pruneLayers(dir: string, picture: string): Promise<void> {
  if (!picture) return;
  const names = (await readdir(dir)).filter((name) => name.startsWith(`${picture}-`) && name.endsWith('.png'));
  if (names.length <= LAYERS_PER_PICTURE) return;
  const stamped = await Promise.all(
    names.map(async (name) => ({
      name,
      at: await stat(join(dir, name)).then((info) => info.mtimeMs).catch(() => 0),
    })),
  );
  stamped.sort((a, b) => a.at - b.at);
  const doomed = stamped.slice(0, stamped.length - LAYERS_PER_PICTURE).map((entry) => entry.name);
  await Promise.all(doomed.map((name) => rm(join(dir, name), { force: true }).catch(() => undefined)));
}

/** Drop every layer of a picture (the picture changed or was removed). */
export async function forgetOverlays(sessionDir: string, picture: Buffer): Promise<void> {
  const dir = folder(sessionDir);
  const prefix = `${pictureOf(overlayKey({ picture, settings: {}, salt: new Uint8Array() }))}-`;
  const names = (await readdir(dir).catch(() => [] as string[])).filter((name) => name.startsWith(prefix));
  await Promise.all(names.map((name) => rm(join(dir, name), { force: true }).catch(() => undefined)));
}
