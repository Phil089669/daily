/**
 * Demo session lifecycle: seed the isolated demo store once, and remove every
 * demo trace when the visitor chooses "Eigene Daten starten". Real Dayclear
 * keys and databases are never touched.
 */
import { STORAGE_KEYS } from '../../src/lib/appVariant.js';
import { buildDemoState } from './demoData.js';
import { clearDemoDatabases, clearDemoStorage } from './demoMode.js';

function looksLikeDemoState(raw) {
  try {
    const parsed = JSON.parse(raw);
    return Boolean(
      parsed &&
        typeof parsed === 'object' &&
        parsed.schemaVersion === 1 &&
        parsed.meta &&
        typeof parsed.meta === 'object' &&
        Array.isArray(parsed.tasks),
    );
  } catch {
    return false;
  }
}

/**
 * Writes demo sample data only when the demo store is empty or unreadable.
 * Only the demo key (STORAGE_KEYS.store, prefixed "dayclear.demo." in demo
 * mode) is written; the real Dayclear store is never read or overwritten.
 */
export function ensureDemoSeed({
  storage = typeof window !== 'undefined' ? window.localStorage : null,
  now = new Date(),
} = {}) {
  if (!storage) return false;
  try {
    const existing = storage.getItem(STORAGE_KEYS.store);
    if (existing !== null && looksLikeDemoState(existing)) return false;
    const state = buildDemoState(now);
    storage.setItem(STORAGE_KEYS.store, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** Removes demo data and opens the app without the demo parameter. */
export async function exitDemo({
  storage = typeof window !== 'undefined' ? window.localStorage : null,
  session = typeof window !== 'undefined' ? window.sessionStorage : null,
  indexedDB: factory = globalThis.indexedDB,
  location = typeof window !== 'undefined' ? window.location : null,
} = {}) {
  const removedLocal = clearDemoStorage(storage);
  const removedSession = clearDemoStorage(session);
  const databases = await clearDemoDatabases({ indexedDB: factory });
  if (location) {
    const target = new URL(location.href);
    target.search = '';
    target.hash = '';
    // Keep the app path even when it was opened without a trailing slash
    // ("/daily/app?demo=1" must become "/daily/app/", not "/daily/").
    if (!target.pathname.endsWith('/') && !/\.[^/]+$/.test(target.pathname)) {
      target.pathname = `${target.pathname}/`;
    }
    location.assign(target.href);
  }
  return { removedLocal, removedSession, databases };
}
