import { cash, earmarked, validateState, type State } from './engine.js';

// Same size limit for both import and export; compact JSON avoids whitespace overhead.
export const BACKUP_LIMIT = 32 * 1024 * 1024;
export function encodeBackup(state: State): string {
  const text = JSON.stringify(validateState(state));
  if (new TextEncoder().encode(text).byteLength > BACKUP_LIMIT)
    throw Error(
      'Workspace is too large for a supported backup. Keep your existing records and contact support.',
    );
  return text;
}
export function decodeBackup(text: string): State {
  if (new TextEncoder().encode(text).byteLength > BACKUP_LIMIT) throw Error('Backup exceeds 32 MiB.');
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw Error('This file is not valid JSON. Choose a Margin backup.');
  }
  return validateState(value);
}
export function backupSummary(state: State) {
  return {
    name: state.business.name,
    demo: state.demo,
    records: state.entries.length,
    commitments: state.obligations.length,
    goals: (state.goals ?? []).length,
    closes: (state.closes ?? []).length,
    corrections: (state.corrections ?? []).length,
    cash: cash(state),
    earmarked: earmarked(state),
  };
}
// A backup may be stale even if it was saved today. Restore the records faithfully,
// but require a fresh cash confirmation and review of commitments before new decisions.
export function prepareRestoredState(state: State): State {
  const validated = validateState(structuredClone(state));
  if (!validated.demo) {
    validated.business.balanceReviewRequired = true;
    validated.business.obligationsComplete = false;
  }
  return validated;
}

// Encrypted backups use the browser's native Web Crypto implementation. A fixed
// KDF policy prevents imported files from selecting an expensive iteration count.
const ENCRYPTED_FORMAT = 'margin-encrypted-v1';
const KDF_ITERATIONS = 600_000;
const encoder = new TextEncoder();
export const BACKUP_FILE_LIMIT = Math.ceil(((BACKUP_LIMIT + 16) * 4) / 3) + 4096;
function cryptoProvider() {
  if (!globalThis.crypto?.subtle)
    throw Error('Encrypted backups require a secure browser context (HTTPS or localhost).');
  return globalThis.crypto;
}
function passwordBytes(password: string) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 1024)
    throw Error('Use a backup passphrase of 12 to 1024 characters.');
  return encoder.encode(password);
}
function base64(bytes: Uint8Array) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}
function unbase64(value: unknown, limit: number) {
  if (
    typeof value !== 'string' ||
    value.length > Math.ceil(limit / 3) * 4 ||
    value.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(value)
  )
    throw Error('Invalid encrypted backup.');
  let raw: string;
  try {
    raw = atob(value);
  } catch {
    throw Error('Invalid encrypted backup.');
  }
  if (raw.length > limit) throw Error('Invalid encrypted backup.');
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
async function backupKey(password: string, salt: Uint8Array<ArrayBuffer>) {
  const subtle = cryptoProvider().subtle;
  const key = await subtle.importKey('raw', passwordBytes(password), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: KDF_ITERATIONS },
    key,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
export async function encodeEncryptedBackup(state: State, password: string) {
  const plaintext = encoder.encode(encodeBackup(state));
  const c = cryptoProvider();
  const salt = c.getRandomValues(new Uint8Array(16)),
    iv = c.getRandomValues(new Uint8Array(12));
  const key = await backupKey(password, salt);
  const encrypted = await c.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(ENCRYPTED_FORMAT) },
    key,
    plaintext,
  );
  return JSON.stringify({
    format: ENCRYPTED_FORMAT,
    salt: base64(salt),
    iv: base64(iv),
    ciphertext: base64(new Uint8Array(encrypted)),
  });
}
// Plain JSON remains supported for existing backups. Authentication must succeed
// before the decoded data can be validated or shown in the restore review.
export async function decodeBackupFile(text: string, password = ''): Promise<State> {
  if (encoder.encode(text).byteLength > BACKUP_FILE_LIMIT)
    throw Error('Backup exceeds the supported file size.');
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw Error('This file is not valid JSON. Choose a Margin backup.');
  }
  if (!value || typeof value !== 'object' || !('format' in value)) return decodeBackup(text);
  const envelope = value as Record<string, unknown>;
  if (envelope.format !== ENCRYPTED_FORMAT) throw Error('Unsupported encrypted backup format.');
  if (Object.keys(envelope).length !== 4) throw Error('Invalid encrypted backup.');
  const salt = unbase64(envelope.salt, 16),
    iv = unbase64(envelope.iv, 12),
    ciphertext = unbase64(envelope.ciphertext, BACKUP_LIMIT + 16);
  if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 16)
    throw Error('Invalid encrypted backup.');
  const key = await backupKey(password, salt);
  let decrypted: ArrayBuffer;
  try {
    decrypted = await cryptoProvider().subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: encoder.encode(ENCRYPTED_FORMAT) },
      key,
      ciphertext,
    );
  } catch {
    throw Error('Incorrect backup passphrase or damaged encrypted file.');
  }
  return decodeBackup(new TextDecoder('utf-8', { fatal: true }).decode(decrypted));
}
