/**
 * Local photo store for the hosted online version.
 * Uploaded photos stay in this browser on this device (IndexedDB), so no
 * server is needed. A small in-memory map keeps preview URLs synchronous.
 */
import { IS_PUBLIC_APP, PUBLIC_LEGACY_KEYS, STORAGE_KEYS } from './appVariant.js';
import { cleanPublicFileName } from './publicInput.js';

const DB_NAME = STORAGE_KEYS.learnFilesDb;
const LEGACY_PUBLIC_DB = IS_PUBLIC_APP ? PUBLIC_LEGACY_KEYS.learnFilesDb : null;
const STORE_NAME = 'files';
const MAX_FILES = 80;
const MAX_PUBLIC_BASE64_CHARS = Math.ceil((8 * 1024 * 1024 * 4) / 3);
const PUBLIC_PHOTO_ID = /^[a-f0-9]{24}\.(jpg|png|webp)$/;
const PUBLIC_PHOTO_DATA = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

/**
 * Validates one stored photo for the public app. Bad records are dropped
 * instead of being loaded into the page as image sources or file names.
 */
export function cleanStoredBrowserFilePublic(row) {
  if (!row || typeof row !== 'object') return null;
  if (typeof row.fileId !== 'string' || !PUBLIC_PHOTO_ID.test(row.fileId)) return null;
  const match = typeof row.dataUrl === 'string' ? PUBLIC_PHOTO_DATA.exec(row.dataUrl) : null;
  if (!match) return null;
  const mime = match[1];
  const base64 = match[2];
  if (base64.length > MAX_PUBLIC_BASE64_CHARS) return null;
  if (mime === 'image/png' && !row.fileId.endsWith('.png')) return null;
  if (mime === 'image/webp' && !row.fileId.endsWith('.webp')) return null;
  if (mime === 'image/jpeg' && !row.fileId.endsWith('.jpg')) return null;
  const size = Number(row.size);
  return {
    fileId: row.fileId,
    name: cleanPublicFileName(row.name, 'Foto.jpg', 120),
    mime,
    kind: 'image',
    size: Number.isFinite(size) && size >= 0 ? Math.round(size) : Math.floor((base64.length * 3) / 4),
    dataUrl: `data:${mime};base64,${base64}`,
    createdAt: typeof row.createdAt === 'string' ? row.createdAt.slice(0, 40) : new Date().toISOString(),
  };
}

let dbPromise = null;
let initPromise = null;
let loaded = false;
const cache = new Map();
const readyListeners = new Set();

function openDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'fileId' });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
        request.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('indexeddb_failed'));
    tx.onabort = () => reject(tx.error || new Error('indexeddb_aborted'));
  });
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('indexeddb_failed'));
  });
}

export function browserFilesReady() {
  return loaded;
}

/** Lets a view refresh once stored photos are loaded in the background. */
export function subscribeBrowserFiles(listener) {
  if (typeof listener !== 'function') return () => {};
  readyListeners.add(listener);
  return () => readyListeners.delete(listener);
}

/**
 * Opens an existing database without creating it. Returns null when it does not
 * exist or the browser blocks access.
 */
function openExistingDb(name) {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let request;
    try {
      request = indexedDB.open(name);
    } catch {
      resolve(null);
      return;
    }
    let aborting = false;
    request.onupgradeneeded = () => {
      // The database did not exist. Abort so no empty legacy database is left behind.
      aborting = true;
      try {
        request.transaction?.abort();
      } catch {
        // Nothing to clean up.
      }
      setTimeout(() => resolve(null), 0);
    };
    request.onsuccess = () => {
      if (!aborting) resolve(request.result);
    };
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
}

async function migrateLegacyPublicFiles(db) {
  if (!IS_PUBLIC_APP || !LEGACY_PUBLIC_DB || LEGACY_PUBLIC_DB === DB_NAME || !db) return;
  try {
    const legacy = await openExistingDb(LEGACY_PUBLIC_DB);
    if (!legacy) return;
    let rows = [];
    try {
      if (legacy.objectStoreNames.contains(STORE_NAME)) {
        const tx = legacy.transaction(STORE_NAME, 'readonly');
        rows = await requestResult(tx.objectStore(STORE_NAME).getAll());
      }
    } finally {
      legacy.close();
    }
    const validRows = (Array.isArray(rows) ? rows : [])
      .map((row) => (IS_PUBLIC_APP ? cleanStoredBrowserFilePublic(row) : row))
      .filter((row) => row && typeof row.fileId === 'string' && typeof row.dataUrl === 'string');
    if (validRows.length) {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const row of validRows) store.put(row);
      await txDone(tx);
    }
    indexedDB.deleteDatabase(LEGACY_PUBLIC_DB);
  } catch {
    // Photos stay in the legacy database if copying is blocked; nothing is lost.
  }
}

async function loadBrowserFiles() {
  const db = await openDb();
  if (!db) return;
  try {
    await migrateLegacyPublicFiles(db);
    const tx = db.transaction(STORE_NAME, 'readonly');
    const rows = await requestResult(tx.objectStore(STORE_NAME).getAll());
    if (Array.isArray(rows)) {
      const list = IS_PUBLIC_APP
        ? rows.map(cleanStoredBrowserFilePublic).filter(Boolean)
        : rows;
      for (const row of list) {
        if (row && typeof row.fileId === 'string' && typeof row.dataUrl === 'string') {
          cache.set(row.fileId, row);
        }
      }
    }
  } catch {
    // The app still works without preview images if the browser blocks IndexedDB.
  }
}

/** Loads stored photos into memory in the background. Never throws. */
export function initBrowserFiles() {
  if (!initPromise) {
    initPromise = loadBrowserFiles().then(() => {
      loaded = true;
      for (const listener of [...readyListeners]) {
        try {
          listener();
        } catch {
          // A view listener must never break startup.
        }
      }
    });
  }
  return initPromise;
}

function newFileId(mime) {
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  // 24 lowercase hex characters match the learning file id pattern used by
  // the normalizer (the same shape the local server uses).
  let hex = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  } else {
    while (hex.length < 24) hex += Math.floor(Math.random() * 16).toString(16);
  }
  return `${hex.slice(0, 24)}.${ext}`;
}

function base64Bytes(base64) {
  try {
    return atob(base64).length;
  } catch {
    return Math.floor((base64.length * 3) / 4);
  }
}

export async function saveBrowserFile({ name, mime, dataBase64 }) {
  const cleanMime = String(mime || '').toLowerCase();
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(cleanMime)) {
    throw new Error(
      IS_PUBLIC_APP
        ? 'Erlaubt sind Fotos (JPG, PNG, WebP).'
        : 'Online erlaubt sind Fotos (JPG, PNG, WebP). PDFs lädst du in der PC-App hoch.',
    );
  }
  const base64 = String(dataBase64 || '').replace(/\s+/g, '');
  if (!base64) throw new Error('Die Datei konnte nicht gelesen werden.');
  if (IS_PUBLIC_APP) {
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length > MAX_PUBLIC_BASE64_CHARS) {
      throw new Error('Die Datei ist ungültig oder zu groß. Erlaubt sind Fotos bis 8 MB.');
    }
    if (base64.length < 16) throw new Error('Die Datei ist ungültig oder zu klein.');
  }
  if (cache.size >= MAX_FILES) {
    throw new Error(
      `In diesem Browser sind schon ${MAX_FILES} Fotos gespeichert. Lösche nicht mehr benötigte Materialien, bevor du neue hinzufügst.`,
    );
  }
  const fileId = newFileId(cleanMime);
  const record = {
    fileId,
    name: IS_PUBLIC_APP
      ? cleanPublicFileName(name, 'Foto.jpg', 120)
      : String(name || 'Foto.jpg').slice(0, 120),
    mime: cleanMime,
    kind: 'image',
    size: base64Bytes(base64),
    dataUrl: `data:${cleanMime};base64,${base64}`,
    createdAt: new Date().toISOString(),
  };
  cache.set(fileId, record);
  const db = await openDb();
  if (db) {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      await txDone(tx);
    } catch {
      // The photo still works during this session; saving again is not possible after reload.
    }
  }
  return {
    file: { fileId, mime: record.mime, kind: 'image', size: record.size, name: record.name },
  };
}

export function browserFileUrl(fileId) {
  const record = cache.get(String(fileId || ''));
  return record?.dataUrl || '';
}

export function readBrowserFile(fileId) {
  const record = cache.get(String(fileId || ''));
  if (!record) return null;
  return record;
}

export async function deleteBrowserFile(fileId) {
  const id = String(fileId || '');
  cache.delete(id);
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    await txDone(tx);
  } catch {
    // Nothing else to clean up.
  }
}

/** Test helper: clears the in-memory cache and closes the cached connection. */
export async function resetBrowserFilesForTests() {
  cache.clear();
  initPromise = null;
  loaded = false;
  readyListeners.clear();
  if (dbPromise) {
    try {
      const db = await dbPromise;
      db?.close?.();
    } catch {
      // ignore
    }
  }
  dbPromise = null;
}
