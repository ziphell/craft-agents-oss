/**
 * The key the masking map is sealed with.
 *
 * Reuses the machine identity the credential store already derives (design §4): the map has
 * to be readable after a restart on **this** machine and nowhere else. A key that changed
 * between launches would silently turn every old placeholder into an unknown, so this is
 * deliberately the most boring thing in the module — no per-session secret to lose, no
 * rotation, no fallback that quietly invents a new key.
 */
import { getMachineIdentity } from '../credentials/backends/secure-storage.ts';
import { aesGcmCodec, type MaskCodec } from './store.ts';

let cached: MaskCodec | undefined;

export function maskingCodec(): MaskCodec {
  if (!cached) cached = aesGcmCodec(getMachineIdentity());
  return cached;
}
