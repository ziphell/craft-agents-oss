/**
 * Secure Storage Backend
 *
 * Stores credentials in an encrypted file at ~/.craft-agent/credentials.enc
 * Uses AES-256-GCM for authenticated encryption.
 *
 * Encryption key lives in `credentials.key` beside the store (32 random bytes, 0600): the file
 * travels with the user's data and every process reads the same bytes, which the machine-derived
 * key did not (Electron and Bun could disagree after a failed lookup).
 *
 * Older stores are migrated on first load: v2 (hardware UUID: MachineGuid / IOPlatformUUID /
 * machine-id) and v1 (hostname + user + home) are tried after the local key, and a successful
 * decrypt is re-encrypted with the local key. An unreadable file is renamed, never deleted.
 *
 * File format:
 *   [Header - 64 bytes]
 *   ├── Magic: "CRAFT01\0" (8 bytes)
 *   ├── Flags: uint32 LE (4 bytes) - reserved for future use
 *   ├── Salt: 32 bytes (PBKDF2 salt)
 *   ├── Reserved: 20 bytes
 *   [Encrypted Payload]
 *   ├── IV: 12 bytes (random per write)
 *   ├── Auth Tag: 16 bytes (GCM authentication)
 *   └── Ciphertext: variable (encrypted JSON)
 */

import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  pbkdf2Sync,
  createHash,
} from 'crypto';
import { execSync } from 'child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, unlinkSync, renameSync, copyFileSync, chmodSync } from 'fs';
import { hostname, userInfo, homedir } from 'os';
import { join, dirname } from 'path';

import type { CredentialBackend } from './types.ts';
import type { CredentialId, StoredCredential } from '../types.ts';
import { credentialIdToAccount, accountToCredentialId } from '../types.ts';
import { CONFIG_DIR, DEFAULT_CONFIG_DIR_NAME } from '../../config/paths.ts';

// File location
const CREDENTIALS_FILE = join(CONFIG_DIR, 'credentials.enc');
const KEY_FILE = join(CONFIG_DIR, 'credentials.key');

// One-time migration: v0.13.5 always stored credentials in ~/.craft-agent even
// when CRAFT_CONFIG_DIR was set. Copy on first start so credentials survive.
const LEGACY_CREDENTIALS_FILE = join(homedir(), DEFAULT_CONFIG_DIR_NAME, 'credentials.enc');
function migrateCredentialsIfNeeded(): void {
  if (CREDENTIALS_FILE === LEGACY_CREDENTIALS_FILE) return;
  if (existsSync(CREDENTIALS_FILE) || !existsSync(LEGACY_CREDENTIALS_FILE)) return;
  try {
    mkdirSync(dirname(CREDENTIALS_FILE), { recursive: true, mode: 0o700 });
    copyFileSync(LEGACY_CREDENTIALS_FILE, CREDENTIALS_FILE);
    chmodSync(CREDENTIALS_FILE, 0o600);
  } catch {
    // Best-effort: proceed with empty store rather than crashing startup.
  }
}

// File format constants
const MAGIC_BYTES = Buffer.from('CRAFT01\0');
const HEADER_SIZE = 64;
const MAGIC_SIZE = 8;
const FLAGS_SIZE = 4;
const SALT_SIZE = 32;
const IV_SIZE = 12;
const AUTH_TAG_SIZE = 16;
const KEY_SIZE = 32;

// PBKDF2 iterations (balance security vs startup time)
const PBKDF2_ITERATIONS = 100000;

/**
 * Get stable machine identifier using OS-native hardware UUID.
 * This is far more stable than hostname which can change with network/DHCP.
 * Falls back to username + homedir if hardware UUID unavailable.
 */
function getStableMachineId(): string {
  try {
    if (process.platform === 'darwin') {
      // macOS: IOPlatformUUID - tied to logic board, never changes
      const output = execSync(
        'ioreg -rd1 -c IOPlatformExpertDevice | grep IOPlatformUUID',
        { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] }
      );
      const match = output.match(/"IOPlatformUUID"\s*=\s*"([^"]+)"/);
      if (match?.[1]) return match[1];
    } else if (process.platform === 'win32') {
      // Windows: MachineGuid from registry - set at OS install
      const output = execSync(
        'reg query HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Cryptography /v MachineGuid',
        { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] }
      );
      const match = output.match(/MachineGuid\s+REG_SZ\s+(\S+)/);
      if (match?.[1]) return match[1];
    } else {
      // Linux: dbus machine-id - set at OS install
      const machineIdPath = '/var/lib/dbus/machine-id';
      const altPath = '/etc/machine-id';
      if (existsSync(machineIdPath)) {
        return readFileSync(machineIdPath, 'utf-8').trim();
      } else if (existsSync(altPath)) {
        return readFileSync(altPath, 'utf-8').trim();
      }
    }
  } catch {
    // Fall through to fallback
  }

  // Fallback: username + homedir (stable enough for most cases)
  return `${userInfo().username}:${homedir()}`;
}

/**
 * The machine identity the credential store derives its key from.
 *
 * Exported for the masking map, which must survive a restart on the same machine and be
 * unreadable anywhere else — the same property the credential store already relies on.
 */
export function getMachineIdentity(): string {
  return getStableMachineId();
}

/**
 * The key material for the store: a random file beside it.
 *
 * Binding the key to the machine made a copied file useless, but it also made a reinstall, a new
 * laptop or one failed MachineGuid lookup destroy keys that cannot be recovered — and the Electron
 * and Bun processes could derive different keys on the same machine. A local file is the trade the
 * masking map already made: 0600 keeps other accounts out, the key travels with the user's data,
 * and copying `credentials.enc` alone still yields nothing.
 *
 * The machine id remains only as a last resort for a read-only home, where there is nowhere to
 * write a key file.
 */
function localKeyMaterial(): string {
  try {
    if (existsSync(KEY_FILE)) {
      const existing = readFileSync(KEY_FILE, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    const fresh = randomBytes(32).toString('base64url');
    mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
    writeFileSync(KEY_FILE, `${fresh}\n`, { mode: 0o600 });
    return fresh;
  } catch {
    return getStableMachineId();
  }
}

/** Internal credential store structure */
interface CredentialStore {
  version: 1;
  credentials: Record<string, StoredCredential>;
  metadata: {
    createdAt: number;
    updatedAt: number;
  };
}

export class SecureStorageBackend implements CredentialBackend {
  readonly name = 'secure-storage';
  readonly priority = 100;

  private cachedStore: CredentialStore | null = null;
  private encryptionKey: Buffer | null = null;
  private salt: Buffer | null = null;

  async isAvailable(): Promise<boolean> {
    // File backend is always available - we can always write to filesystem
    return true;
  }

  async get(id: CredentialId): Promise<StoredCredential | null> {
    const store = await this.loadStore();
    if (!store) return null;

    const key = credentialIdToAccount(id);
    return store.credentials[key] || null;
  }

  async set(id: CredentialId, credential: StoredCredential): Promise<void> {
    let store = await this.loadStore();

    if (!store) {
      // Initialize new store
      store = {
        version: 1,
        credentials: {},
        metadata: {
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
      };
    }

    const key = credentialIdToAccount(id);
    store.credentials[key] = credential;
    store.metadata.updatedAt = Date.now();

    await this.saveStore(store);
  }

  async delete(id: CredentialId): Promise<boolean> {
    return this.deleteSync(id);
  }

  deleteSync(id: CredentialId): boolean {
    const store = this.loadStoreSync();
    if (!store) return false;

    const key = credentialIdToAccount(id);
    if (!(key in store.credentials)) return false;

    delete store.credentials[key];
    store.metadata.updatedAt = Date.now();

    this.saveStoreSync(store);
    return true;
  }

  async list(filter?: Partial<CredentialId>): Promise<CredentialId[]> {
    const store = await this.loadStore();
    if (!store) return [];

    const ids = Object.keys(store.credentials)
      .map(accountToCredentialId)
      .filter((id): id is CredentialId => id !== null);

    if (!filter) return ids;

    return ids.filter((id) => {
      if (filter.type && id.type !== filter.type) return false;
      if (filter.workspaceId && id.workspaceId !== filter.workspaceId) return false;
      if (filter.name && id.name !== filter.name) return false;
      return true;
    });
  }

  // ============================================================
  // Private Methods
  // ============================================================

  private async loadStore(): Promise<CredentialStore | null> {
    return this.loadStoreSync();
  }

  private loadStoreSync(): CredentialStore | null {
    // Return cached store if available
    if (this.cachedStore) return this.cachedStore;

    migrateCredentialsIfNeeded();

    if (!existsSync(CREDENTIALS_FILE)) return null;

    let fileData: Buffer;
    try {
      fileData = readFileSync(CREDENTIALS_FILE);
    } catch {
      return null;
    }

    // Validate minimum size
    if (fileData.length < HEADER_SIZE + IV_SIZE + AUTH_TAG_SIZE) {
      this.handleUnreadableFile();
      return null;
    }

    // Validate magic bytes
    if (!fileData.subarray(0, MAGIC_SIZE).equals(MAGIC_BYTES)) {
      this.handleUnreadableFile();
      return null;
    }

    // Parse header
    // const flags = fileData.readUInt32LE(MAGIC_SIZE); // Reserved for future use
    const salt = fileData.subarray(MAGIC_SIZE + FLAGS_SIZE, MAGIC_SIZE + FLAGS_SIZE + SALT_SIZE);
    this.salt = salt;

    // Extract encrypted data
    const encryptedData = fileData.subarray(HEADER_SIZE);

    // v3: the local key file — what every new write uses.
    let store = this.tryDecrypt(encryptedData, this.getEncryptionKey(salt));
    if (store) {
      this.cachedStore = store;
      return store;
    }

    // v2/v1: older stores. Decrypting one converts it, because `saveStoreSync` writes with v3.
    for (const legacyKey of [this.getMachineEncryptionKey(salt), this.getLegacyEncryptionKey(salt)]) {
      store = this.tryDecrypt(encryptedData, legacyKey);
      if (store) {
        this.cachedStore = store;
        this.saveStoreSync(store);
        return store;
      }
    }

    // Nothing decrypted it. Keep the bytes: a transient lookup failure must not destroy keys.
    this.handleUnreadableFile();
    return null;
  }

  /**
   * Attempt to decrypt data with given key.
   * Returns parsed store on success, null on failure.
   */
  private tryDecrypt(encryptedData: Buffer, key: Buffer): CredentialStore | null {
    try {
      const iv = encryptedData.subarray(0, IV_SIZE);
      const authTag = encryptedData.subarray(IV_SIZE, IV_SIZE + AUTH_TAG_SIZE);
      const ciphertext = encryptedData.subarray(IV_SIZE + AUTH_TAG_SIZE);

      const decipher = createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(authTag);
      const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      return JSON.parse(decrypted.toString('utf8'));
    } catch {
      return null;
    }
  }

  private async saveStore(store: CredentialStore): Promise<void> {
    this.saveStoreSync(store);
  }

  private saveStoreSync(store: CredentialStore): void {
    // Ensure directory exists
    if (!existsSync(CONFIG_DIR)) {
      mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
    }

    // Use existing salt or generate new one
    const salt = this.salt || randomBytes(SALT_SIZE);
    this.salt = salt;

    // Get encryption key
    const key = this.getEncryptionKey(salt);

    // Serialize payload
    const plaintext = Buffer.from(JSON.stringify(store), 'utf8');

    // Generate new IV for each write (critical for GCM security)
    const iv = randomBytes(IV_SIZE);

    // Encrypt
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const authTag = cipher.getAuthTag();

    // Build header
    const header = Buffer.alloc(HEADER_SIZE);
    MAGIC_BYTES.copy(header, 0);
    header.writeUInt32LE(0, MAGIC_SIZE); // Flags (reserved)
    salt.copy(header, MAGIC_SIZE + FLAGS_SIZE);

    // Combine all parts
    const fileData = Buffer.concat([header, iv, authTag, ciphertext]);

    // Atomic write: a crash or a second process mid-write must not leave a half file that the
    // next start would classify as unreadable.
    const tmp = `${CREDENTIALS_FILE}.${process.pid}.tmp`;
    try {
      writeFileSync(tmp, fileData, { mode: 0o600 });
      renameSync(tmp, CREDENTIALS_FILE);
    } finally {
      try {
        if (existsSync(tmp)) unlinkSync(tmp);
      } catch {
        // Best effort: the rename already succeeded or the cleanup can wait.
      }
    }
    this.cachedStore = store;
  }

  private getEncryptionKey(salt: Buffer): Buffer {
    if (this.encryptionKey) return this.encryptionKey;

    // v3: a local key file, so the same store opens in the Electron main process and the Bun
    // subprocess and survives a machine-id change. PBKDF2 still stretches the file's 32 bytes.
    const material = createHash('sha256')
      .update(localKeyMaterial())
      .update('craft-agent-local-v3')
      .digest();

    this.encryptionKey = pbkdf2Sync(material, salt, PBKDF2_ITERATIONS, KEY_SIZE, 'sha256');

    return this.encryptionKey;
  }

  /**
   * v2 (hardware UUID). Read-only migration path: a successful decrypt is re-saved with v3.
   * Not cached — caching it would make the conversion write v2 again.
   */
  private getMachineEncryptionKey(salt: Buffer): Buffer {
    const machineId = createHash('sha256')
      .update(getStableMachineId())
      .update('craft-agent-v2')
      .digest();

    return pbkdf2Sync(machineId, salt, PBKDF2_ITERATIONS, KEY_SIZE, 'sha256');
  }

  /**
   * Legacy key derivation for migration from v1 (included hostname).
   * Used to decrypt credentials from older versions before re-encrypting with the local key.
   */
  private getLegacyEncryptionKey(salt: Buffer): Buffer {
    const legacyMachineId = createHash('sha256')
      .update(hostname())
      .update(userInfo().username)
      .update(homedir())
      .update('craft-agent-v1')
      .digest();

    return pbkdf2Sync(legacyMachineId, salt, PBKDF2_ITERATIONS, KEY_SIZE, 'sha256');
  }

  private handleUnreadableFile(): void {
    // Never delete. A failed machine-id lookup, a half-written file from an older build and a
    // store from another machine all read as "unreadable" here; keeping the bytes lets the user
    // inspect or retry it, while the next save starts a fresh store.
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    try {
      if (existsSync(CREDENTIALS_FILE)) {
        renameSync(CREDENTIALS_FILE, `${CREDENTIALS_FILE}.corrupted-${stamp}`);
      }
    } catch {
      // Leaving it in place only means the next start reports it again.
    }
    this.cachedStore = null;
    this.encryptionKey = null;
    this.salt = null;
  }

  /** Clear cached data (for testing or forced refresh) */
  clearCache(): void {
    this.cachedStore = null;
    this.encryptionKey = null;
    this.salt = null;
  }
}
