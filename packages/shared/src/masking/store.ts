/**
 * Where the mapping lives.
 *
 * The map is the only way back. If it is lost, every placeholder in the session
 * becomes unreadable; if it leaks, the masking was theatre. So: one file per
 * session, encrypted, append-only, written through a temp file.
 *
 * The cipher is deliberately *not* reimplemented from scratch: the scheme mirrors
 * `credentials/backends/secure-storage.ts` (AES-256-GCM, key derived from a
 * secret the caller supplies). What is kept out of here is how that secret is
 * obtained — the app passes whatever it already uses for credentials, and tests
 * pass a constant.
 */
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import type { EntityType, MaskMap } from './types.ts';

export interface MaskCodec {
  encode(plain: Uint8Array): Buffer;
  decode(sealed: Buffer): Uint8Array;
}

const KEY_LENGTH = 32;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const SALT_LENGTH = 16;

/**
 * AES-256-GCM keyed by `scrypt(secret, fileSalt)`.
 *
 * The salt is stored beside the ciphertext, so the same secret opens the same
 * file on any machine the app is moved to — and a different secret fails the tag
 * check rather than returning garbage.
 */
export function aesGcmCodec(secret: string | Uint8Array): MaskCodec {
  const material = typeof secret === 'string' ? Buffer.from(secret, 'utf8') : Buffer.from(secret);
  if (material.length === 0) throw new Error('masking codec needs a non-empty secret');

  const derive = (salt: Buffer): Buffer =>
    scryptSync(material, salt, KEY_LENGTH, { N: 16384, r: 8, p: 1 });

  return {
    encode(plain) {
      const salt = randomBytes(SALT_LENGTH);
      const iv = randomBytes(IV_LENGTH);
      const cipher = createCipheriv('aes-256-gcm', derive(salt), iv);
      const body = Buffer.concat([cipher.update(Buffer.from(plain)), cipher.final()]);
      return Buffer.concat([salt, iv, cipher.getAuthTag(), body]);
    },
    decode(sealed) {
      if (sealed.length < SALT_LENGTH + IV_LENGTH + TAG_LENGTH) {
        throw new Error('masking map is truncated');
      }
      const salt = sealed.subarray(0, SALT_LENGTH);
      const iv = sealed.subarray(SALT_LENGTH, SALT_LENGTH + IV_LENGTH);
      const tag = sealed.subarray(SALT_LENGTH + IV_LENGTH, SALT_LENGTH + IV_LENGTH + TAG_LENGTH);
      const body = sealed.subarray(SALT_LENGTH + IV_LENGTH + TAG_LENGTH);
      const decipher = createDecipheriv('aes-256-gcm', derive(salt), iv);
      decipher.setAuthTag(tag);
      // A wrong key or an edited byte throws here — which is the point.
      return Buffer.concat([decipher.update(body), decipher.final()]);
    },
  };
}

interface StoredFile {
  v: 1;
  /** base64 */
  salt: string;
  /** [id, value, type] */
  entries: Array<[string, string, EntityType]>;
}

export const MASK_MAP_FILENAME = 'masking.map';

export class MaskStore {
  private constructor(
    private readonly path: string,
    private readonly codec: MaskCodec,
    private salt: Uint8Array,
    private entries: Map<string, { value: string; type: EntityType }>,
    private readonly options: { createIfMissing: boolean },
    /** Something changed since the last successful write. */
    private dirty = false,
  ) {}

  /** Bumped on every change so a write that overlaps a newer one cannot clear `dirty`. */
  private version = 0;

  static async open(
    directory: string,
    codec: MaskCodec,
    options: { createIfMissing?: boolean } = {},
  ): Promise<MaskStore> {
    const path = join(directory, MASK_MAP_FILENAME);
    const createIfMissing = options.createIfMissing ?? true;

    try {
      const sealed = await readFile(path);
      const decoded = Buffer.from(codec.decode(sealed)).toString('utf8');
      const parsed = JSON.parse(decoded) as StoredFile;
      if (parsed.v !== 1 || !parsed.salt || !Array.isArray(parsed.entries)) {
        throw new Error('unrecognised masking map format');
      }
      const entries = new Map<string, { value: string; type: EntityType }>();
      for (const [id, value, type] of parsed.entries) entries.set(id, { value, type });
      return new MaskStore(path, codec, Buffer.from(parsed.salt, 'base64'), entries, {
        createIfMissing,
      });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT' && createIfMissing) {
        return new MaskStore(path, codec, randomBytes(32), new Map(), { createIfMissing });
      }
      // A map that cannot be read is not an empty map: pretending it is would
      // quietly turn every past placeholder into an unknown. The errno is carried over so a
      // caller can tell "there is no map" from "there is a map nobody can open".
      const failed = new Error(
        `cannot open the masking map at ${path}: ${(error as Error).message}`,
      ) as NodeJS.ErrnoException;
      failed.code = (error as NodeJS.ErrnoException).code;
      throw failed;
    }
  }

  get map(): MaskMap {
    return { salt: this.salt, entries: this.entries };
  }

  /**
   * Adopt a map produced by `maskText`.
   *
   * Identity is the signal: `maskText` returns the same entries object when it added
   * nothing, and a new one when it did. Copying on every commit made each masked string
   * duplicate the whole session map; adopting is safe because the map is append-only and
   * `maskText` never mutates an existing one.
   */
  set(map: MaskMap): void {
    let changed = false;
    if (map.salt !== this.salt) {
      this.salt = map.salt;
      changed = true;
    }
    if (map.entries !== this.entries) {
      this.entries = map.entries as Map<string, { value: string; type: EntityType }>;
      changed = true;
    }
    if (changed) {
      this.dirty = true;
      this.version += 1;
    }
  }

  /**
   * Write the map, unless it already matches the file.
   *
   * Masking commits after every derivation — each text attachment, each tool result, each
   * picture — because a placeholder must never leave before the entry that explains it is
   * durable. Most of those commits add nothing new, so a dirty flag (instead of hashing the
   * whole payload every time) is what keeps that promise affordable.
   */
  async save(): Promise<void> {
    // The file, not the flag, is the authority: a map deleted underneath us has to come back.
    if (!this.dirty && (await stat(this.path).catch(() => undefined))) return;

    const version = this.version;
    const payload: StoredFile = {
      v: 1,
      salt: Buffer.from(this.salt).toString('base64'),
      entries: [...this.entries].map(([id, e]) => [id, e.value, e.type] as [string, string, EntityType]),
    };
    const plain = JSON.stringify(payload);
    const sealed = this.codec.encode(Buffer.from(plain, 'utf8'));

    await mkdir(dirname(this.path), { recursive: true });
    const tmp = `${this.path}.tmp`;
    await writeFile(tmp, sealed, { mode: 0o600 });
    await rename(tmp, this.path);
    // A commit that landed while we were writing bumped the version; keep `dirty` so it
    // is written by the next save rather than silently dropped.
    if (this.version === version) this.dirty = false;
  }
}
