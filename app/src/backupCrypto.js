/**
 * Password-protected Dayclear backups with the built-in Web Crypto API.
 *
 * The backup JSON is encrypted in the browser with AES-GCM (256 bit). The
 * key is derived from the password with PBKDF2-HMAC-SHA-256 and a random
 * 16-byte salt. Nothing leaves the device: no network, no storage of the
 * password, no plaintext metadata beyond the format envelope.
 */

export const BACKUP_ENCRYPTION_FORMAT = 'dayclear-encrypted-backup';
export const BACKUP_ENCRYPTION_VERSION = 1;
export const BACKUP_CIPHER = 'AES-GCM';
export const BACKUP_KDF = 'PBKDF2';
export const BACKUP_KDF_HASH = 'SHA-256';
export const BACKUP_KDF_ITERATIONS = 600000;
export const BACKUP_MIN_ITERATIONS = 10000;
export const BACKUP_MAX_ITERATIONS = 1200000;
export const BACKUP_MIN_PASSWORD_LENGTH = 8;
export const BACKUP_SALT_BYTES = 16;
export const BACKUP_IV_BYTES = 12;
export const BACKUP_AAD = 'dayclear-encrypted-backup:v1';

export const WRONG_BACKUP_PASSWORD_MESSAGE =
  'Falsches Passwort. Die Sicherung konnte nicht entschlüsselt werden.';
export const ENCRYPTED_BACKUP_DAMAGED_MESSAGE =
  'Die verschlüsselte Sicherung ist beschädigt oder wurde verändert.';
export const ENCRYPTED_BACKUP_UNSUPPORTED_MESSAGE =
  'Diese verschlüsselte Sicherung nutzt ein nicht unterstütztes Format.';
export const ENCRYPTED_BACKUP_PASSWORD_REQUIRED_MESSAGE =
  'Bitte gib das Passwort für die verschlüsselte Sicherung ein.';
export const BACKUP_PASSWORD_TOO_SHORT_MESSAGE =
  'Bitte wähle ein Passwort mit mindestens 8 Zeichen.';

export class BackupCryptoError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'BackupCryptoError';
    this.code = code;
  }
}

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function bytesToBase64(bytes) {
  const chunk = 0x8000;
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(value) {
  if (typeof value !== 'string' || !value || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    throw new BackupCryptoError('invalid-envelope', ENCRYPTED_BACKUP_DAMAGED_MESSAGE);
  }
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    throw new BackupCryptoError('invalid-envelope', ENCRYPTED_BACKUP_DAMAGED_MESSAGE);
  }
}

function cryptoProvider(provided) {
  const impl = provided || globalThis.crypto;
  if (!impl?.subtle || typeof impl.getRandomValues !== 'function') {
    throw new BackupCryptoError(
      'crypto-unavailable',
      'Verschlüsselung ist in diesem Browser nicht verfügbar. Bitte öffne Dayclear in einem aktuellen Browser.',
    );
  }
  return impl;
}

/** True when a parsed JSON object has the encrypted Dayclear envelope shape. */
export function isEncryptedBackupEnvelope(value) {
  return Boolean(
    isObject(value) &&
      value.app &&
      value.kind === 'encrypted-backup' &&
      value.format === BACKUP_ENCRYPTION_FORMAT,
  );
}

/** True for any object that claims to be an encrypted backup (even malformed). */
export function looksLikeEncryptedBackup(value) {
  return Boolean(
    isObject(value) &&
      (value.kind === 'encrypted-backup' ||
        value.encrypted === true ||
        value.format === BACKUP_ENCRYPTION_FORMAT),
  );
}

/** Validates the envelope fields before any key derivation or decryption. */
export function validateEncryptedBackupEnvelope(value) {
  if (!isEncryptedBackupEnvelope(value)) {
    throw new BackupCryptoError('invalid-envelope', ENCRYPTED_BACKUP_DAMAGED_MESSAGE);
  }
  if (Number(value.version) !== BACKUP_ENCRYPTION_VERSION) {
    throw new BackupCryptoError('unsupported', ENCRYPTED_BACKUP_UNSUPPORTED_MESSAGE);
  }
  if (
    value.algorithm !== BACKUP_CIPHER ||
    value.kdf !== BACKUP_KDF ||
    value.kdfHash !== BACKUP_KDF_HASH
  ) {
    throw new BackupCryptoError('unsupported', ENCRYPTED_BACKUP_UNSUPPORTED_MESSAGE);
  }
  const iterations = Number(value.iterations);
  if (
    !Number.isInteger(iterations) ||
    iterations < BACKUP_MIN_ITERATIONS ||
    iterations > BACKUP_MAX_ITERATIONS
  ) {
    throw new BackupCryptoError('invalid-envelope', ENCRYPTED_BACKUP_DAMAGED_MESSAGE);
  }
  const salt = base64ToBytes(value.salt);
  const iv = base64ToBytes(value.iv);
  const ciphertext = base64ToBytes(value.ciphertext);
  if (salt.length < 12 || salt.length > 64 || iv.length !== BACKUP_IV_BYTES || ciphertext.length < 16) {
    throw new BackupCryptoError('invalid-envelope', ENCRYPTED_BACKUP_DAMAGED_MESSAGE);
  }
  return { iterations, salt, iv, ciphertext };
}

async function deriveBackupKey(password, salt, iterations, cryptoImpl) {
  const encoder = new TextEncoder();
  const material = await cryptoImpl.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return cryptoImpl.subtle.deriveKey(
    {
      name: BACKUP_KDF,
      salt,
      iterations,
      hash: BACKUP_KDF_HASH,
    },
    material,
    { name: BACKUP_CIPHER, length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Encrypts the given backup JSON text with a password and returns the JSON
 * envelope (no plaintext from the backup is copied into the envelope).
 */
export async function encryptBackupText(
  text,
  password,
  {
    app = 'dayclear-public',
    iterations = BACKUP_KDF_ITERATIONS,
    now = new Date(),
    crypto: cryptoImpl,
  } = {},
) {
  if (typeof password !== 'string' || !password) {
    throw new BackupCryptoError('password-required', 'Bitte gib ein Passwort für die Sicherung ein.');
  }
  if (password.length < BACKUP_MIN_PASSWORD_LENGTH) {
    throw new BackupCryptoError('password-too-short', BACKUP_PASSWORD_TOO_SHORT_MESSAGE);
  }
  if (typeof text !== 'string' || !text) {
    throw new BackupCryptoError('empty-backup', 'Die Sicherung enthält keine Daten.');
  }
  const cryptoApi = cryptoProvider(cryptoImpl);
  const rounds = Number(iterations);
  if (
    !Number.isInteger(rounds) ||
    rounds < BACKUP_MIN_ITERATIONS ||
    rounds > BACKUP_MAX_ITERATIONS
  ) {
    throw new BackupCryptoError('invalid-iterations', 'Ungültige Verschlüsselungsstärke.');
  }
  const salt = cryptoApi.getRandomValues(new Uint8Array(BACKUP_SALT_BYTES));
  const iv = cryptoApi.getRandomValues(new Uint8Array(BACKUP_IV_BYTES));
  const key = await deriveBackupKey(password, salt, rounds, cryptoApi);
  const encoder = new TextEncoder();
  const ciphertext = await cryptoApi.subtle.encrypt(
    {
      name: BACKUP_CIPHER,
      iv,
      additionalData: encoder.encode(BACKUP_AAD),
    },
    key,
    encoder.encode(text),
  );
  return {
    app,
    kind: 'encrypted-backup',
    version: BACKUP_ENCRYPTION_VERSION,
    format: BACKUP_ENCRYPTION_FORMAT,
    algorithm: BACKUP_CIPHER,
    kdf: BACKUP_KDF,
    kdfHash: BACKUP_KDF_HASH,
    iterations: rounds,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
    createdAt: now instanceof Date ? now.toISOString() : new Date().toISOString(),
  };
}

/**
 * Decrypts a Dayclear backup envelope (object or JSON text) with a password.
 * A wrong password throws BackupCryptoError with code "wrong-password".
 */
export async function decryptBackupText(
  input,
  password,
  { crypto: cryptoImpl } = {},
) {
  let envelope = input;
  if (typeof input === 'string') {
    try {
      envelope = JSON.parse(input);
    } catch {
      throw new BackupCryptoError('invalid-envelope', ENCRYPTED_BACKUP_DAMAGED_MESSAGE);
    }
  }
  const { iterations, salt, iv, ciphertext } = validateEncryptedBackupEnvelope(envelope);
  if (typeof password !== 'string' || !password) {
    throw new BackupCryptoError('password-required', ENCRYPTED_BACKUP_PASSWORD_REQUIRED_MESSAGE);
  }
  const cryptoApi = cryptoProvider(cryptoImpl);
  const key = await deriveBackupKey(password, salt, iterations, cryptoApi);
  let plain;
  try {
    plain = await cryptoApi.subtle.decrypt(
      {
        name: BACKUP_CIPHER,
        iv,
        additionalData: new TextEncoder().encode(BACKUP_AAD),
      },
      key,
      ciphertext,
    );
  } catch {
    throw new BackupCryptoError('wrong-password', WRONG_BACKUP_PASSWORD_MESSAGE);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(plain);
  } catch {
    throw new BackupCryptoError('invalid-envelope', ENCRYPTED_BACKUP_DAMAGED_MESSAGE);
  }
}
