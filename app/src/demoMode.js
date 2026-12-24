/**
 * Public demo mode helpers ("?demo=1").
 *
 * Demo data lives in its own browser namespace ("dayclear.demo.*" plus two
 * dedicated IndexedDB databases). Real Dayclear data, settings, appearance and
 * automatic backups are never read into or written from demo mode.
 */
export const DEMO_QUERY = 'demo=1';
export const DEMO_STORAGE_PREFIX = 'dayclear.demo.';
export const DEMO_APPEARANCE_KEY = `${DEMO_STORAGE_PREFIX}appearance.v1`;
export const DEMO_AUTO_BACKUP_DB = 'dayclear-demo-auto-backups';
export const DEMO_LEARN_FILES_DB = `${DEMO_STORAGE_PREFIX}learn-files`;
export const DEMO_DATABASES = Object.freeze([DEMO_LEARN_FILES_DB, DEMO_AUTO_BACKUP_DB]);

/** True only for the explicit demo start link ("?demo=1"). */
export function isDemoMode(search = typeof window !== 'undefined' ? window.location.search : '') {
  try {
    return new URLSearchParams(String(search || '')).get('demo') === '1';
  } catch {
    return false;
  }
}

/** Keys of a demo-only local setting never touch the real Dayclear setting. */
export function demoIsolatedKey(key) {
  const clean = String(key || '');
  if (!isDemoMode()) return clean;
  return `${DEMO_STORAGE_PREFIX}${clean.replace(/^dayclear\./, '')}`;
}

/** Removes every demo key from a Storage object; all other keys stay untouched. */
export function clearDemoStorage(storage = globalThis.localStorage) {
  const removed = [];
  if (!storage) return removed;
  try {
    const keys = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (typeof key === 'string' && key.startsWith(DEMO_STORAGE_PREFIX)) keys.push(key);
    }
    for (const key of keys) {
      storage.removeItem(key);
      removed.push(key);
    }
  } catch {
    // Blocked storage: nothing can be removed; the caller reports the state.
  }
  return removed;
}

function deleteDatabase(factory, name) {
  return new Promise((resolve) => {
    if (!factory || typeof factory.deleteDatabase !== 'function') {
      resolve({ name, ok: false, skipped: true });
      return;
    }
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    try {
      const request = factory.deleteDatabase(name);
      request.onsuccess = () => finish({ name, ok: true });
      request.onerror = () => finish({ name, ok: false });
      // An open connection can block deletion until the page closes; do not hang
      // the navigation, the browser finishes the deletion after unload.
      request.onblocked = () => finish({ name, ok: false, blocked: true });
    } catch {
      finish({ name, ok: false });
    }
  });
}

/** Deletes only demo databases. Real Dayclear databases are never opened. */
export async function clearDemoDatabases({ indexedDB: factory = globalThis.indexedDB, names = DEMO_DATABASES } = {}) {
  const results = [];
  for (const name of names) {
    results.push(await deleteDatabase(factory, name));
  }
  return results;
}
