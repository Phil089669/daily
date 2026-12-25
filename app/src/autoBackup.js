/**
 * Automatic local backups on the device (public Dayclear only).
 *
 * Runde 34: Beim ersten Öffnen am Tag und vor wichtigen Änderungen wird ein
 * Stand in IndexedDB gehalten. Es bleiben die letzten drei Stände; häufige
 * Änderungen werden gedrosselt, damit nicht bei jedem Tastendruck geschrieben
 * wird. Die reine Eintragslogik ist vom IndexedDB-Adapter getrennt, damit
 * Node-Tests Drosselung, Begrenzung und Wiederherstellen ohne Browser prüfen.
 */
import { validateBackup } from '../../src/lib/backup.js';
import { applyPublicBackup, buildPublicBackup } from './backupPublic.js';
import { dayDiff, toDateKey } from '../../src/lib/dates.js';
import { DEMO_AUTO_BACKUP_DB, isDemoMode } from './demoMode.js';

export const AUTO_BACKUP_LIMIT = 3;
export const AUTO_BACKUP_BEFORE_CHANGE_MIN_MS = 15000;
export const AUTO_BACKUP_DB = isDemoMode() ? DEMO_AUTO_BACKUP_DB : 'dayclear-auto-backups';
export const AUTO_BACKUP_STORE = 'backups';

export const AUTO_BACKUP_ERROR =
  'Die automatische Sicherung hat nicht geklappt, weil der Speicher auf diesem Gerät voll oder gesperrt ist.';
export const AUTO_BACKUP_RESTORE_ERROR =
  'Die Sicherung konnte nicht wiederhergestellt werden, weil der Speicher auf diesem Gerät voll oder gesperrt ist.';
export const AUTO_BACKUP_DELETE_ERROR =
  'Alte Sicherungen konnten nicht gelöscht werden, weil der Speicher auf diesem Gerät gesperrt ist.';

const VALID_KINDS = new Set(['auto', 'before-change', 'before-restore']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validDate(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  return Number.isFinite(Date.parse(value)) ? value : '';
}

function entryDay(entry) {
  if (DATE_RE.test(String(entry?.day || ''))) return entry.day;
  const created = validDate(entry?.createdAt);
  return created ? toDateKey(new Date(created)) : '';
}

function isEntry(entry) {
  return Boolean(
    entry &&
      typeof entry === 'object' &&
      !Array.isArray(entry) &&
      typeof entry.id === 'string' &&
      entry.id &&
      VALID_KINDS.has(entry.kind) &&
      validDate(entry.createdAt) &&
      entry.backup &&
      typeof entry.backup === 'object' &&
      !Array.isArray(entry.backup),
  );
}

/** Normalises, de-duplicates and prunes stored snapshots to the newest three. */
export function pruneAutoBackups(entries, limit = AUTO_BACKUP_LIMIT) {
  const seen = new Set();
  const list = [];
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!isEntry(entry) || seen.has(entry.id)) continue;
    seen.add(entry.id);
    list.push({ ...entry, day: entryDay(entry) });
  }
  const max = Math.max(1, Math.trunc(Number(limit) || AUTO_BACKUP_LIMIT));
  return list
    .sort((a, b) => {
      const timeDiff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
      if (timeDiff !== 0) return timeDiff;
      return String(b.id).localeCompare(String(a.id));
    })
    .slice(0, max);
}

export function summarizeAutoBackups(entries, now = new Date()) {
  const list = pruneAutoBackups(entries);
  const automatic = list.filter((entry) => entry.kind === 'auto' || entry.kind === 'before-change');
  return {
    count: list.length,
    lastAutoAt: automatic[0]?.createdAt || null,
    latestAt: list[0]?.createdAt || null,
    latestKind: list[0]?.kind || '',
    latestId: list[0]?.id || '',
    entries: list.map((entry) => ({
      id: entry.id,
      createdAt: entry.createdAt,
      kind: entry.kind,
    })),
    todayKey: toDateKey(now instanceof Date ? now : new Date(now)),
  };
}

/** The single shape the app state and the settings card share. */
export function autoBackupState(result = {}, error = '') {
  return {
    count: result.count ?? 0,
    lastAutoAt: result.lastAutoAt ?? null,
    latestAt: result.latestAt ?? null,
    latestKind: result.latestKind ?? '',
    latestId: result.latestId ?? '',
    entries: Array.isArray(result.entries)
      ? result.entries.map((entry) => ({
          id: entry.id,
          createdAt: entry.createdAt,
          kind: entry.kind,
        }))
      : [],
    error,
  };
}

function isValidStoredBackup(entry) {
  try {
    validateBackup(entry.backup);
    return true;
  } catch {
    return false;
  }
}

function backupFingerprint(backup) {
  const text = JSON.stringify(backup?.data ?? null);
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${text.length}-${(hash >>> 0).toString(36)}`;
}

function makeEntry(kind, now, storage) {
  const backup = buildPublicBackup({ storage, now });
  const day = toDateKey(now);
  const stamp = now.getTime().toString(36);
  const suffix = Math.random().toString(36).slice(2, 6);
  const id =
    kind === 'auto'
      ? `auto-${day}`
      : kind === 'before-change'
        ? `before-change-${stamp}-${suffix}`
        : `before-restore-${stamp}-${suffix}`;
  return {
    id,
    createdAt: now.toISOString(),
    day,
    kind,
    fingerprint: backupFingerprint(backup),
    backup,
  };
}

/** "heute, 09:00 Uhr" / "gestern, 09:00 Uhr" / "22.12.2026, 09:00 Uhr". */
export function formatAutoBackupTime(value, now = new Date()) {
  const stamp = validDate(value);
  if (!stamp) return 'noch nie';
  const date = new Date(stamp);
  const reference = now instanceof Date ? now : new Date(now);
  const diff = dayDiff(toDateKey(reference), toDateKey(date));
  const time = `${new Intl.DateTimeFormat('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)} Uhr`;
  if (diff === 0) return `heute, ${time}`;
  if (diff === 1) return `gestern, ${time}`;
  const day = new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
  return `${day}, ${time}`;
}

/** Absolute date and time for the list of the last three states. */
export function formatAutoBackupFullTime(value) {
  const stamp = validDate(value);
  if (!stamp) return 'noch nie';
  const date = new Date(stamp);
  const day = new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
  const time = new Intl.DateTimeFormat('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
  return `${day}, ${time} Uhr`;
}

/** Short German label for a stored snapshot kind. */
export function autoBackupKindLabel(kind) {
  if (kind === 'before-change') return 'vor einer Änderung';
  if (kind === 'before-restore') return 'vor dem Wiederherstellen';
  return 'beim Öffnen';
}

/**
 * IndexedDB adapter. Every operation opens a short transaction, so a blocked
 * or full database fails cleanly and never leaves half-written entries.
 */
export function createIdbAutoBackupAdapter({
  indexedDB: providedFactory = null,
  dbName = AUTO_BACKUP_DB,
  storeName = AUTO_BACKUP_STORE,
} = {}) {
  const open = () =>
    new Promise((resolve, reject) => {
      const factory = providedFactory || globalThis.indexedDB;
      if (!factory) {
        reject(new Error('IndexedDB ist nicht verfügbar.'));
        return;
      }
      let request;
      try {
        request = factory.open(dbName, 1);
      } catch (error) {
        reject(error);
        return;
      }
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error || new Error('IndexedDB konnte nicht geöffnet werden.'));
      request.onblocked = () => reject(new Error('IndexedDB ist blockiert.'));
    });

  const run = async (mode, work) => {
    const db = await open();
    try {
      return await new Promise((resolve, reject) => {
        let tx;
        try {
          tx = db.transaction(storeName, mode);
        } catch (error) {
          reject(error);
          return;
        }
        let result;
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error || new Error('IndexedDB-Transaktion fehlgeschlagen.'));
        tx.onabort = () => reject(tx.error || new Error('IndexedDB-Transaktion abgebrochen.'));
        try {
          work(tx.objectStore(storeName), (value) => {
            result = value;
          });
        } catch (error) {
          try {
            tx.abort();
          } catch {
            // The transaction may already be finished.
          }
          reject(error);
        }
      });
    } finally {
      try {
        db.close();
      } catch {
        // Closing is best effort.
      }
    }
  };

  return {
    async readAll() {
      return run('readonly', (store, setResult) => {
        const request = store.getAll();
        request.onsuccess = () => setResult(Array.isArray(request.result) ? request.result : []);
      });
    },
    async writeAll(entries) {
      return run('readwrite', (store) => {
        store.clear();
        for (const entry of entries) store.put(entry);
      });
    },
    async clear() {
      return run('readwrite', (store) => {
        store.clear();
      });
    },
  };
}

export const autoBackupAdapter = createIdbAutoBackupAdapter();

export async function loadAutoBackupInfo({ adapter = autoBackupAdapter, now = new Date() } = {}) {
  const date = now instanceof Date ? now : new Date(now);
  try {
    const entries = pruneAutoBackups(await adapter.readAll());
    return { ...summarizeAutoBackups(entries, date), readOk: true };
  } catch {
    return { ...summarizeAutoBackups([], date), readOk: false };
  }
}

let backupWriteQueue = Promise.resolve();

function enqueueBackupWrite(work) {
  const run = backupWriteQueue.then(work, work);
  backupWriteQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/**
 * Creates the daily backup when today has none yet. Existing snapshots are
 * read first; same-day opens skip the write completely.
 */
export async function runDailyAutoBackup({
  adapter = autoBackupAdapter,
  storage = globalThis.localStorage,
  now = new Date(),
} = {}) {
  return enqueueBackupWrite(async () => {
    const date = now instanceof Date ? now : new Date(now);
    let entries;
    try {
      entries = pruneAutoBackups(await adapter.readAll());
    } catch {
      return {
        status: 'failed',
        error: AUTO_BACKUP_ERROR,
        ...summarizeAutoBackups([], date),
      };
    }
    const todayKey = toDateKey(date);
    if (entries.some((entry) => entry.kind === 'auto' && entry.day === todayKey)) {
      return { status: 'skipped', ...summarizeAutoBackups(entries, date) };
    }
    try {
      const entry = makeEntry('auto', date, storage);
      const next = pruneAutoBackups([entry, ...entries]);
      await adapter.writeAll(next);
      return { status: 'created', ...summarizeAutoBackups(next, date) };
    } catch {
      return {
        status: 'failed',
        error: AUTO_BACKUP_ERROR,
        ...summarizeAutoBackups(entries, date),
      };
    }
  });
}

async function saveSnapshot({
  kind = 'before-change',
  adapter = autoBackupAdapter,
  storage = globalThis.localStorage,
  now = new Date(),
  minIntervalMs = 0,
  throttle = false,
} = {}) {
  return enqueueBackupWrite(async () => {
    const date = now instanceof Date ? now : new Date(now);
    let entry;
    try {
      entry = makeEntry(kind, date, storage);
    } catch {
      return {
        ok: false,
        status: 'failed',
        error: AUTO_BACKUP_ERROR,
        ...summarizeAutoBackups([], date),
      };
    }
    let entries;
    try {
      entries = pruneAutoBackups(await adapter.readAll());
    } catch {
      return {
        ok: false,
        status: 'failed',
        error: AUTO_BACKUP_ERROR,
        ...summarizeAutoBackups([], date),
      };
    }
    const latest = entries[0];
    if (latest?.fingerprint && latest.fingerprint === entry.fingerprint) {
      return { ok: true, status: 'skipped', ...summarizeAutoBackups(entries, date) };
    }
    const interval = Math.max(0, Number(minIntervalMs) || 0);
    const latestTime = Date.parse(latest?.createdAt || '') || 0;
    if (
      throttle &&
      interval > 0 &&
      latest &&
      latestTime &&
      (latest.kind === 'auto' || latest.kind === 'before-change') &&
      date.getTime() - latestTime < interval
    ) {
      return { ok: true, status: 'skipped', ...summarizeAutoBackups(entries, date) };
    }
    try {
      const next = pruneAutoBackups([entry, ...entries]);
      await adapter.writeAll(next);
      return { ok: true, status: 'created', ...summarizeAutoBackups(next, date) };
    } catch {
      return {
        ok: false,
        status: 'failed',
        error: AUTO_BACKUP_ERROR,
        ...summarizeAutoBackups(entries, date),
      };
    }
  });
}

/**
 * Runde 34: Holds the previous state before an important change. The caller
 * passes a storage snapshot taken before the write. Repeated writes in quick
 * succession are throttled, identical states are skipped, and only the newest
 * three snapshots stay on the device.
 */
export async function saveBeforeChangeAutoBackup({
  adapter = autoBackupAdapter,
  storage = globalThis.localStorage,
  now = new Date(),
  minIntervalMs = AUTO_BACKUP_BEFORE_CHANGE_MIN_MS,
} = {}) {
  return saveSnapshot({
    kind: 'before-change',
    adapter,
    storage,
    now,
    minIntervalMs,
    throttle: true,
  });
}

/**
 * Holds the current state before a manual backup file replaces all data, so
 * a wrong file pick can be undone with "Letzten Stand wiederherstellen".
 */
export async function saveBeforeRestoreAutoBackup({
  adapter = autoBackupAdapter,
  storage = globalThis.localStorage,
  now = new Date(),
} = {}) {
  return saveSnapshot({
    kind: 'before-restore',
    adapter,
    storage,
    now,
    minIntervalMs: 0,
    throttle: false,
  });
}

/**
 * Restores the newest valid stored snapshot. The current state is written as
 * a safety snapshot first; if applying the restore fails (for example because
 * browser storage is full), the staged snapshot is rolled back so no valid
 * backup is lost.
 */
export async function restoreLatestAutoBackup({
  adapter = autoBackupAdapter,
  storage = globalThis.localStorage,
  now = new Date(),
} = {}) {
  const date = now instanceof Date ? now : new Date(now);
  let entries;
  try {
    entries = pruneAutoBackups(await adapter.readAll());
  } catch {
    return {
      ok: false,
      error: AUTO_BACKUP_RESTORE_ERROR,
      ...summarizeAutoBackups([], date),
    };
  }
  if (!entries.length) {
    return {
      ok: false,
      error: 'Es gibt noch keine Sicherung zum Wiederherstellen.',
      ...summarizeAutoBackups(entries, date),
    };
  }
  const validEntries = entries.filter(isValidStoredBackup);
  const latest = validEntries[0];
  if (!latest) {
    return {
      ok: false,
      error: 'Es gibt keine gültige Sicherung zum Wiederherstellen.',
      ...summarizeAutoBackups(entries, date),
    };
  }
  let safetyEntry;
  try {
    safetyEntry = makeEntry('before-restore', date, storage);
  } catch {
    return {
      ok: false,
      error: AUTO_BACKUP_ERROR,
      ...summarizeAutoBackups(validEntries, date),
    };
  }
  const staged = pruneAutoBackups([safetyEntry, ...validEntries]);
  try {
    await adapter.writeAll(staged);
  } catch {
    return {
      ok: false,
      error: AUTO_BACKUP_ERROR,
      ...summarizeAutoBackups(validEntries, date),
    };
  }
  try {
    const backup = applyPublicBackup(latest.backup, { storage });
    return {
      ok: true,
      restored: {
        id: latest.id,
        createdAt: latest.createdAt,
        kind: latest.kind,
        exportedAt: backup.exportedAt || latest.createdAt,
      },
      ...summarizeAutoBackups(staged, date),
    };
  } catch {
    try {
      await adapter.writeAll(entries);
    } catch {
      // The restore already failed; keep that error as the reported reason.
    }
    return {
      ok: false,
      error: AUTO_BACKUP_RESTORE_ERROR,
      ...summarizeAutoBackups(validEntries, date),
    };
  }
}

/**
 * Removes old automatic snapshots and keeps the newest valid one, so deleting
 * old backups never destroys the last restore point. Manual files stay
 * untouched.
 */
export async function deleteOldAutoBackups({ adapter = autoBackupAdapter } = {}) {
  let entries;
  try {
    entries = pruneAutoBackups(await adapter.readAll());
  } catch {
    return { ok: false, error: AUTO_BACKUP_DELETE_ERROR };
  }
  if (entries.length <= 1) {
    return { ok: true, deleted: 0, entries };
  }
  const keep = entries.find(isValidStoredBackup) || entries[0];
  try {
    await adapter.writeAll([keep]);
    return { ok: true, deleted: entries.length - 1, entries: [keep] };
  } catch {
    return { ok: false, error: AUTO_BACKUP_DELETE_ERROR };
  }
}

