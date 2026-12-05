/**
 * The key the masking map is sealed with.
 *
 * **A key file, not the machine.** Binding it to the machine looked like a cheap way to make a
 * copied folder useless, and it was the wrong trade: the folder also holds the original pictures,
 * so anyone who can copy it has the plaintext anyway — and in exchange, a reinstall, a new laptop,
 * or a replaced logic board made every placeholder in every transcript permanently unreadable.
 * The map holds values that exist nowhere else, which makes losing it a data-loss event rather
 * than an inconvenience.
 *
 * So the key lives in the app's config directory beside the rest of the user's data: it travels
 * with them when they move, and a copied *session* folder still does not carry it, so the sealed
 * map stays sealed for the case that actually happens — someone sharing or syncing a workspace.
 *
 * There is no second codec and no migration: this is the only key the format has ever had in
 * development, and carrying a fallback for a shape nobody shipped would be weight without a
 * reader.
 *
 * A key that changed between launches would silently turn every placeholder into an unknown, so
 * this stays the most boring thing in the module: one file, created once, no rotation.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

import { getMachineIdentity } from '../credentials/backends/secure-storage.ts';
import { aesGcmCodec, type MaskCodec } from './store.ts';

const KEY_FILE = 'masking.key';

function configDir(): string {
  return process.env.CRAFT_CONFIG_DIR?.trim() || join(homedir(), '.craft-agent');
}

/** 32 random bytes, created on first use. Read synchronously: once per process, 64 bytes. */
function keyMaterial(): string {
  const path = join(configDir(), KEY_FILE);
  try {
    if (existsSync(path)) {
      const existing = readFileSync(path, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    const fresh = randomBytes(32).toString('base64url');
    mkdirSync(configDir(), { recursive: true });
    writeFileSync(path, `${fresh}\n`, { mode: 0o600 });
    return fresh;
  } catch {
    // An unwritable config directory must not make masking impossible: fall back to the machine
    // identity, which is what every map written before this file existed uses.
    return getMachineIdentity();
  }
}

let cached: MaskCodec | undefined;

export function maskingCodec(): MaskCodec {
  if (!cached) cached = aesGcmCodec(keyMaterial());
  return cached;
}
