/**
 * Runde 21: Verschlüsselte Ablage für den selbst eingetragenen KI-Schlüssel.
 *
 * The key is encrypted with AES-GCM (256 bit) before it reaches localStorage.
 * The AES key is a non-extractable CryptoKey kept in IndexedDB on this device;
 * the ciphertext envelope never contains the plaintext key. If IndexedDB is
 * not available, saving fails closed with a clear error instead of keeping a
 * raw device secret next to the ciphertext. Tests can inject a key store.
 * The key is never sent anywhere except directly to the provider as the API
 * header, never written to backups or sync codes and never logged. The UI only
 * receives the last four characters.
 */

export const AI_KEY_ENVELOPE_PREFIX = 'enc:v1.';
export const AI_KEY_MIN_LENGTH = 8;
export const AI_VAULT_DB_NAME = 'dayclear-ai-vault';
export const AI_VAULT_STORE_NAME = 'keys';
export const AI_VAULT_AAD = 'dayclear-ai-key:v1';
/** Old secret key names from earlier builds; removed together with the vault. */
export const AI_LEGACY_VAULT_SECRET_KEYS = Object.freeze([
  'dayclear.ai.vault-secret.v1',
  'dayclear.demo.ai.vault-secret.v1',
]);

function deleteVaultDb(factory) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    if (!factory || typeof factory.deleteDatabase !== 'function') {
      finish({ ok: true, skipped: true, reason: 'unavailable' });
      return;
    }
    let request;
    try {
      request = factory.deleteDatabase(AI_VAULT_DB_NAME);
    } catch {
      finish({ ok: false, reason: 'error' });
      return;
    }
    request.onsuccess = () => finish({ ok: true, databaseDeleted: true });
    request.onerror = () => finish({ ok: false, reason: 'error' });
    request.onblocked = () => finish({ ok: false, reason: 'blocked' });
  });
}

export class AiKeyVaultError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AiKeyVaultError';
    this.code = code;
  }
}

const subtleCrypto = (cryptoImpl) => {
  const impl = cryptoImpl || globalThis.crypto;
  if (!impl?.subtle || typeof impl.getRandomValues !== 'function') {
    throw new AiKeyVaultError(
      'vault_unavailable',
      'Verschlüsselung ist in diesem Browser nicht verfügbar. Bitte öffne Dayclear in einem aktuellen Browser und versuche es noch einmal.',
    );
  }
  return impl;
};

function bytesToBase64Url(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(value) {
  if (typeof value !== 'string' || !value || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new AiKeyVaultError('vault_damaged', 'Der gespeicherte KI-Schlüssel ist beschädigt.');
  }
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  let binary;
  try {
    binary = atob(padded);
  } catch {
    throw new AiKeyVaultError('vault_damaged', 'Der gespeicherte KI-Schlüssel ist beschädigt.');
  }
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

/** True when the stored value is an encrypted key envelope, not plaintext. */
export function isEncryptedAiKey(value) {
  return typeof value === 'string' && value.startsWith(AI_KEY_ENVELOPE_PREFIX);
}

/** Last four characters only. Empty for values shorter than four characters. */
export function aiKeyLast4(value) {
  const key = String(value ?? '');
  return key.length >= 4 ? key.slice(-4) : '';
}

/** Masked display for the UI: only the last four characters are visible. */
export function maskAiKey(last4) {
  const tail = String(last4 ?? '').slice(-4);
  return tail ? `…${tail}` : '';
}

/** Validates a freshly typed key without ever echoing it in errors. */
export function validateAiKeyInput(value) {
  const key = String(value ?? '').replace(/\s+/g, '').slice(0, 400);
  if (!key) {
    throw new AiKeyVaultError(
      'key_required',
      'Bitte trage zuerst einen KI-Schlüssel ein. Ohne Schlüssel werden keine KI-Anfragen geschickt.',
    );
  }
  if (key.length < AI_KEY_MIN_LENGTH) {
    throw new AiKeyVaultError(
      'key_too_short',
      'Der KI-Schlüssel ist zu kurz. Bitte kopiere den ganzen Schlüssel aus deinem Anbieter-Konto.',
    );
  }
  return key;
}

function idbRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB ist nicht erreichbar.'));
  });
}

function openVaultDb(factory) {
  return new Promise((resolve, reject) => {
    let request;
    try {
      request = factory.open(AI_VAULT_DB_NAME, 1);
    } catch (error) {
      reject(error);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(AI_VAULT_STORE_NAME)) {
        db.createObjectStore(AI_VAULT_STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB konnte nicht geöffnet werden.'));
    request.onblocked = () => reject(new Error('IndexedDB ist blockiert.'));
  });
}

/** Stores a non-extractable AES-GCM key in IndexedDB (never exportable). */
async function loadOrCreateIdbKey(cryptoApi) {
  const factory = globalThis.indexedDB;
  if (!factory) return null;
  const db = await openVaultDb(factory);
  try {
    const existing = await idbRequest(
      db.transaction(AI_VAULT_STORE_NAME, 'readonly').objectStore(AI_VAULT_STORE_NAME).get('device'),
    );
    if (existing && existing.type === 'secret' && existing.algorithm?.name === 'AES-GCM') {
      return existing;
    }
    const key = await cryptoApi.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
    await new Promise((resolve, reject) => {
      const tx = db.transaction(AI_VAULT_STORE_NAME, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB-Transaktion fehlgeschlagen.'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB-Transaktion abgebrochen.'));
      tx.objectStore(AI_VAULT_STORE_NAME).put(key, 'device');
    });
    return key;
  } finally {
    try {
      db.close();
    } catch {
      // Closing is best effort.
    }
  }
}

export function createAiKeyVault({ cryptoImpl = null, keyStore = null } = {}) {
  const cryptoApi = subtleCrypto(cryptoImpl);
  let keyPromise = null;

  async function resolveKey() {
    if (keyStore && typeof keyStore.getKey === 'function') {
      const key = await keyStore.getKey(cryptoApi);
      if (key) return key;
    } else if (typeof globalThis.indexedDB !== 'undefined') {
      try {
        const key = await loadOrCreateIdbKey(cryptoApi);
        if (key) return key;
      } catch {
        // Blocked IndexedDB (for example a strict private window): fail closed below.
      }
    }
    throw new AiKeyVaultError(
      'vault_unavailable',
      'Der KI-Schlüssel kann auf diesem Gerät nicht sicher verschlüsselt gespeichert werden. Bitte erlaube den Speicher für diese Seite oder öffne Dayclear in einem aktuellen Browser. Es wurde kein Schlüssel abgelegt und keine Anfrage geschickt.',
    );
  }

  function getKey() {
    if (!keyPromise) {
      keyPromise = resolveKey().catch((error) => {
        keyPromise = null;
        if (error instanceof AiKeyVaultError) throw error;
        throw new AiKeyVaultError(
          'vault_unavailable',
          'Der KI-Schlüssel konnte auf diesem Gerät nicht sicher gespeichert werden. Bitte prüfe die Browser-Einstellungen und versuche es noch einmal.',
        );
      });
    }
    return keyPromise;
  }

  async function encryptKey(plain) {
    const text = String(plain ?? '');
    if (!text) {
      throw new AiKeyVaultError('key_required', 'Bitte trage zuerst einen KI-Schlüssel ein.');
    }
    try {
      const key = await getKey();
      const iv = cryptoApi.getRandomValues(new Uint8Array(12));
      const cipher = await cryptoApi.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: encoder.encode(AI_VAULT_AAD) },
        key,
        encoder.encode(text),
      );
      return `${AI_KEY_ENVELOPE_PREFIX}${bytesToBase64Url(iv)}.${bytesToBase64Url(new Uint8Array(cipher))}`;
    } catch (error) {
      if (error instanceof AiKeyVaultError) throw error;
      throw new AiKeyVaultError(
        'vault_unavailable',
        'Der KI-Schlüssel konnte auf diesem Gerät nicht sicher gespeichert werden. Bitte prüfe die Browser-Einstellungen und versuche es noch einmal.',
      );
    }
  }

  async function decryptKey(envelope) {
    if (!isEncryptedAiKey(envelope)) {
      throw new AiKeyVaultError('vault_damaged', 'Der gespeicherte KI-Schlüssel ist beschädigt.');
    }
    const body = envelope.slice(AI_KEY_ENVELOPE_PREFIX.length);
    const parts = body.split('.');
    if (parts.length !== 2) {
      throw new AiKeyVaultError('vault_damaged', 'Der gespeicherte KI-Schlüssel ist beschädigt.');
    }
    try {
      const iv = base64UrlToBytes(parts[0]);
      const cipher = base64UrlToBytes(parts[1]);
      if (iv.length !== 12 || cipher.length < 16) {
        throw new AiKeyVaultError('vault_damaged', 'Der gespeicherte KI-Schlüssel ist beschädigt.');
      }
      const key = await getKey();
      const plain = await cryptoApi.subtle.decrypt(
        { name: 'AES-GCM', iv, additionalData: encoder.encode(AI_VAULT_AAD) },
        key,
        cipher,
      );
      return decoder.decode(plain);
    } catch (error) {
      if (error instanceof AiKeyVaultError) throw error;
      throw new AiKeyVaultError(
        'vault_decrypt',
        'Der gespeicherte KI-Schlüssel konnte auf diesem Gerät nicht entschlüsselt werden. Bitte trage ihn in den Einstellungen neu ein.',
      );
    }
  }

  /**
   * Removes the device key: the injected test store is cleared, otherwise the
   * whole IndexedDB vault database (device key included) is deleted.
   */
  async function clearVault() {
    keyPromise = null;
    if (keyStore && typeof keyStore.clear === 'function') {
      try {
        await keyStore.clear();
        return { ok: true, keyStoreCleared: true };
      } catch {
        return { ok: false, reason: 'key_store_failed' };
      }
    }
    if (keyStore) return { ok: false, reason: 'key_store_unsupported' };
    return deleteVaultDb(globalThis.indexedDB);
  }

  return { encryptKey, decryptKey, getKey, clearVault };
}
