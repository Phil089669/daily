import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const url = (file) => pathToFileURL(path.join(root, file)).href;

globalThis.__TAGESKLAR_VARIANT__ = 'public';
const autoBackup = await import(url('app/src/autoBackup.js'));
const { STORAGE_KEY, createEmptyState } = await import(url('src/data/store.js'));
const { toDateKey } = await import(url('src/lib/dates.js'));

const {
  AUTO_BACKUP_ERROR,
  AUTO_BACKUP_DELETE_ERROR,
  AUTO_BACKUP_LIMIT,
  AUTO_BACKUP_RESTORE_ERROR,
  createIdbAutoBackupAdapter,
  deleteOldAutoBackups,
  formatAutoBackupTime,
  loadAutoBackupInfo,
  pruneAutoBackups,
  restoreLatestAutoBackup,
  runDailyAutoBackup,
  summarizeAutoBackups,
} = autoBackup;

const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const local = (year, month, day, hour = 9, minute = 0) =>
  new Date(year, month - 1, day, hour, minute, 0, 0);

class MemoryStorage {
  constructor(initial = {}) {
    this.map = new Map(Object.entries(initial));
    this.failWrites = false;
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    if (this.failWrites) throw new Error('QuotaExceededError');
    this.map.set(key, String(value));
  }
  removeItem(key) {
    this.map.delete(key);
  }
}

function task(id, title) {
  return {
    id,
    title,
    subject: 'Mathematik',
    dueDate: '2026-12-23',
    priority: 'normal',
    repeat: 'none',
    done: false,
  };
}

function seedStorage(taskTitle = 'Mathe üben') {
  const state = createEmptyState(local(2026, 12, 23));
  state.meta.ownerName = 'Phil';
  state.meta.onboardingDone = true;
  state.tasks = [task('t1', taskTitle)];
  return new MemoryStorage({ [STORAGE_KEY]: JSON.stringify(state) });
}

function storedTasks(storage) {
  const state = JSON.parse(storage.getItem(STORAGE_KEY) || '{}');
  return Array.isArray(state.tasks) ? state.tasks.map((entry) => entry.title) : [];
}

function replaceStoredTasks(storage, titles) {
  const state = JSON.parse(storage.getItem(STORAGE_KEY) || '{}');
  state.tasks = titles.map((title, index) => task(`t-${index}`, title));
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function memoryAdapter(initial = []) {
  let entries = clone(initial);
  let reads = 0;
  let writes = 0;
  let clears = 0;
  let failRead = false;
  let failWrite = false;
  let failClear = false;
  return {
    entries: () => clone(entries),
    reads: () => reads,
    writes: () => writes,
    clears: () => clears,
    setFailRead(value) {
      failRead = value;
    },
    setFailWrite(value) {
      failWrite = value;
    },
    setFailClear(value) {
      failClear = value;
    },
    async readAll() {
      reads += 1;
      if (failRead) throw new Error('IndexedDB ist gesperrt.');
      return clone(entries);
    },
    async writeAll(next) {
      writes += 1;
      if (failWrite) throw new Error('QuotaExceededError');
      entries = clone(next);
    },
    async clear() {
      clears += 1;
      if (failClear) throw new Error('IndexedDB ist gesperrt.');
      entries = [];
    },
  };
}

test('Auto-Sicherung: höchstens eine pro lokalem Kalendertag, auch über Mitternacht', async () => {
  const adapter = memoryAdapter();
  const storage = seedStorage();

  const first = await runDailyAutoBackup({
    adapter,
    storage,
    now: local(2026, 12, 23, 0, 5),
  });
  assert.equal(first.status, 'created');
  assert.equal(first.count, 1);
  assert.equal(first.lastAutoAt, local(2026, 12, 23, 0, 5).toISOString());
  assert.equal(adapter.writes(), 1);
  assert.deepEqual(
    adapter.entries().map((entry) => [entry.id, entry.day, entry.kind]),
    [['auto-2026-12-23', '2026-12-23', 'auto']],
  );

  const second = await runDailyAutoBackup({
    adapter,
    storage,
    now: local(2026, 12, 23, 23, 59),
  });
  assert.equal(second.status, 'skipped');
  assert.equal(second.count, 1);
  assert.equal(second.lastAutoAt, local(2026, 12, 23, 0, 5).toISOString());
  assert.equal(adapter.writes(), 1, 'gleicher Tag darf nicht erneut schreiben');

  const nextDay = await runDailyAutoBackup({
    adapter,
    storage,
    now: local(2026, 12, 24, 0, 1),
  });
  assert.equal(nextDay.status, 'created');
  assert.equal(nextDay.count, 2);
  assert.equal(nextDay.lastAutoAt, local(2026, 12, 24, 0, 1).toISOString());
  assert.equal(adapter.writes(), 2);
  assert.deepEqual(
    adapter.entries().map((entry) => entry.day),
    ['2026-12-24', '2026-12-23'],
  );
  assert.equal(new Set(adapter.entries().map((entry) => entry.id)).size, 2);

  // Silvester auf Neujahr: der lokale Tageswechsel zählt, nicht 24 Stunden.
  const newYear = await runDailyAutoBackup({
    adapter,
    storage,
    now: local(2027, 1, 1, 0, 0),
  });
  assert.equal(newYear.status, 'created');
  assert.equal(newYear.count, 3);
  const newYearAgain = await runDailyAutoBackup({
    adapter,
    storage,
    now: local(2027, 1, 1, 22, 0),
  });
  assert.equal(newYearAgain.status, 'skipped');
  assert.equal(adapter.writes(), 3);
});

test('Auto-Sicherung: behält genau die letzten sieben und räumt alte weg', async () => {
  const adapter = memoryAdapter();
  const storage = seedStorage();

  for (let day = 1; day <= 10; day += 1) {
    const result = await runDailyAutoBackup({
      adapter,
      storage,
      now: local(2026, 12, day, 9, 0),
    });
    assert.equal(result.status, 'created');
    assert.equal(result.count, Math.min(day, AUTO_BACKUP_LIMIT));
  }

  assert.equal(AUTO_BACKUP_LIMIT, 7);
  const entries = adapter.entries();
  assert.equal(entries.length, 7);
  assert.deepEqual(
    entries.map((entry) => entry.day),
    ['2026-12-10', '2026-12-09', '2026-12-08', '2026-12-07', '2026-12-06', '2026-12-05', '2026-12-04'],
  );
  assert.ok(entries.every((entry) => entry.kind === 'auto'));
  assert.ok(entries.every((entry) => entry.backup?.data?.store?.tasks?.length === 1));
  const summary = await loadAutoBackupInfo({ adapter, now: local(2026, 12, 10, 12, 0) });
  assert.equal(summary.count, 7);
  assert.equal(summary.lastAutoAt, local(2026, 12, 10, 9, 0).toISOString());
  assert.equal(summary.latestKind, 'auto');
  assert.equal(summary.todayKey, '2026-12-10');

  // Auch eine zusätzliche Sicherung vor dem Wiederherstellen lässt nur sieben stehen.
  const info = summarizeAutoBackups(
    [
      ...entries,
      {
        id: 'before-restore-extra',
        createdAt: local(2026, 12, 11, 8, 0).toISOString(),
        day: '2026-12-11',
        kind: 'before-restore',
        backup: entries[0].backup,
      },
    ],
    local(2026, 12, 11, 9, 0),
  );
  assert.equal(info.count, 7);
  assert.equal(info.latestKind, 'before-restore');
  assert.equal(pruneAutoBackups([...entries, ...entries]).length, 7, 'doppelte IDs zählen nicht extra');

  const trimmed = await deleteOldAutoBackups({ adapter });
  assert.equal(trimmed.ok, true);
  assert.equal(trimmed.deleted, 6);
  assert.deepEqual(adapter.entries().map((entry) => entry.day), ['2026-12-10']);
});

test('Auto-Sicherung: Fehler sagt es in einem deutschen Satz und Löschen funktioniert', async () => {
  assert.equal(AUTO_BACKUP_ERROR.split('.').filter((part) => part.trim()).length, 1);
  assert.match(AUTO_BACKUP_ERROR, /Speicher/);
  assert.ok(AUTO_BACKUP_ERROR.endsWith('.'));
  assert.equal(AUTO_BACKUP_DELETE_ERROR.split('.').filter((part) => part.trim()).length, 1);
  assert.equal(AUTO_BACKUP_RESTORE_ERROR.split('.').filter((part) => part.trim()).length, 1);

  const storage = seedStorage();
  const broken = memoryAdapter();
  broken.setFailWrite(true);
  const failed = await runDailyAutoBackup({ adapter: broken, storage, now: local(2026, 12, 23) });
  assert.equal(failed.status, 'failed');
  assert.equal(failed.error, AUTO_BACKUP_ERROR);
  assert.equal(failed.count, 0);
  assert.equal(broken.writes(), 1);

  const unreadable = memoryAdapter();
  unreadable.setFailRead(true);
  const readFailed = await runDailyAutoBackup({
    adapter: unreadable,
    storage,
    now: local(2026, 12, 23),
  });
  assert.equal(readFailed.status, 'failed');
  assert.equal(readFailed.error, AUTO_BACKUP_ERROR);
  assert.equal(unreadable.writes(), 0, 'ohne Lesen wird nicht blind geschrieben');

  const blockedIdb = createIdbAutoBackupAdapter({
    indexedDB: {
      open() {
        throw new Error('blockiert');
      },
    },
  });
  const blocked = await runDailyAutoBackup({
    adapter: blockedIdb,
    storage,
    now: local(2026, 12, 23),
  });
  assert.equal(blocked.status, 'failed');
  assert.equal(blocked.error, AUTO_BACKUP_ERROR);

  const adapter = memoryAdapter();
  await runDailyAutoBackup({ adapter, storage, now: local(2026, 12, 22) });
  await runDailyAutoBackup({ adapter, storage, now: local(2026, 12, 23) });
  assert.equal(adapter.entries().length, 2);
  adapter.setFailWrite(true);
  const failedDelete = await deleteOldAutoBackups({ adapter });
  assert.equal(failedDelete.ok, false);
  assert.equal(failedDelete.error, AUTO_BACKUP_DELETE_ERROR);
  assert.equal(adapter.entries().length, 2);
  adapter.setFailWrite(false);
  const deleted = await deleteOldAutoBackups({ adapter });
  assert.equal(deleted.ok, true);
  assert.equal(deleted.deleted, 1, 'nur die ältere Sicherung wird gelöscht');
  assert.deepEqual(adapter.entries().map((entry) => entry.day), ['2026-12-23']);
  const afterDelete = await loadAutoBackupInfo({ adapter, now: local(2026, 12, 23) });
  assert.equal(afterDelete.count, 1);
  assert.equal(afterDelete.lastAutoAt, local(2026, 12, 23, 9, 0).toISOString());
  const empty = await loadAutoBackupInfo({ adapter: memoryAdapter(), now: local(2026, 12, 23) });
  assert.equal(empty.count, 0);
  assert.equal(empty.lastAutoAt, null);

  const unreadableDelete = memoryAdapter();
  unreadableDelete.setFailRead(true);
  const readBlocked = await deleteOldAutoBackups({ adapter: unreadableDelete });
  assert.equal(readBlocked.ok, false);
  assert.equal(readBlocked.error, AUTO_BACKUP_DELETE_ERROR);
  assert.equal(unreadableDelete.clears(), 0);
});

test('Auto-Sicherung: Wiederherstellen sichert vorher den jetzigen Stand', async () => {
  const adapter = memoryAdapter();
  const storage = seedStorage('Alt');
  await runDailyAutoBackup({ adapter, storage, now: local(2026, 12, 23, 8, 0) });

  replaceStoredTasks(storage, ['Neu']);
  const restored = await restoreLatestAutoBackup({
    adapter,
    storage,
    now: local(2026, 12, 23, 12, 0),
  });
  assert.equal(restored.ok, true);
  assert.equal(restored.restored.kind, 'auto');
  assert.equal(restored.count, 2);
  assert.equal(restored.latestKind, 'before-restore');
  assert.deepEqual(storedTasks(storage), ['Alt']);
  const entries = adapter.entries();
  assert.equal(entries.length, 2);
  assert.equal(entries[0].kind, 'before-restore');
  assert.ok(Date.parse(entries[0].createdAt) > Date.parse(entries[1].createdAt));
  const safetyStore = entries[0].backup.data.store;
  assert.deepEqual(
    safetyStore.tasks.map((entry) => entry.title),
    ['Neu'],
    'Sicherung vor dem Wiederherstellen enthält den Stand von davor',
  );

  // Ein zweites Wiederherstellen holt den Stand vor dem ersten zurück.
  const undo = await restoreLatestAutoBackup({
    adapter,
    storage,
    now: local(2026, 12, 23, 12, 5),
  });
  assert.equal(undo.ok, true);
  assert.equal(undo.count, 3);
  assert.deepEqual(storedTasks(storage), ['Neu']);
  const safetyAgain = adapter.entries()[0].backup.data.store;
  assert.deepEqual(
    safetyAgain.tasks.map((entry) => entry.title),
    ['Alt'],
  );

  // Wenn die Sicherung vor dem Wiederherstellen scheitert, bleibt alles unverändert.
  adapter.setFailWrite(true);
  const aborted = await restoreLatestAutoBackup({
    adapter,
    storage,
    now: local(2026, 12, 23, 12, 10),
  });
  assert.equal(aborted.ok, false);
  assert.equal(aborted.error, AUTO_BACKUP_ERROR);
  assert.deepEqual(storedTasks(storage), ['Neu']);
  assert.equal(adapter.entries().length, 3);
  adapter.setFailWrite(false);

  // Ohne Sicherung wird nichts geschrieben.
  const emptyAdapter = memoryAdapter();
  const storageBefore = storedTasks(storage);
  const none = await restoreLatestAutoBackup({
    adapter: emptyAdapter,
    storage,
    now: local(2026, 12, 23, 13, 0),
  });
  assert.equal(none.ok, false);
  assert.match(none.error, /keine Sicherung/);
  assert.equal(emptyAdapter.writes(), 0);
  assert.deepEqual(storedTasks(storage), storageBefore);
});

test('Auto-Sicherung: kaputte neueste oder fehlgeschlagenes Anwenden zerstört keine gültigen Sicherungen', async () => {
  const storage = seedStorage('Alt');
  const sourceAdapter = memoryAdapter();
  await runDailyAutoBackup({ adapter: sourceAdapter, storage, now: local(2026, 12, 22, 9, 0) });
  const validEntry = sourceAdapter.entries()[0];
  const corruptEntry = {
    id: 'auto-2026-12-23',
    createdAt: local(2026, 12, 23, 9, 0).toISOString(),
    day: '2026-12-23',
    kind: 'auto',
    backup: { app: 'dayclear', kind: 'backup', version: 999, data: {} },
  };
  const adapter = memoryAdapter([corruptEntry, validEntry]);
  replaceStoredTasks(storage, ['Neu']);

  const restored = await restoreLatestAutoBackup({
    adapter,
    storage,
    now: local(2026, 12, 23, 10, 0),
  });
  assert.equal(restored.ok, true);
  assert.equal(restored.restored.id, validEntry.id, 'die neueste gültige Sicherung wird genommen');
  assert.deepEqual(storedTasks(storage), ['Alt']);
  assert.equal(restored.count, 2);
  assert.ok(!adapter.entries().some((entry) => entry.id === corruptEntry.id));
  assert.equal(
    adapter.entries().filter((entry) => entry.kind === 'before-restore').length,
    1,
  );

  const onlyCorrupt = memoryAdapter([corruptEntry]);
  const invalid = await restoreLatestAutoBackup({
    adapter: onlyCorrupt,
    storage,
    now: local(2026, 12, 23, 10, 5),
  });
  assert.equal(invalid.ok, false);
  assert.match(invalid.error, /keine gültige Sicherung/);
  assert.equal(onlyCorrupt.writes(), 0);

  // Scheitert das Schreiben in localStorage, wird die Schutzsicherung zurückgerollt.
  const rollbackStorage = seedStorage('Alt');
  const rollbackAdapter = memoryAdapter();
  await runDailyAutoBackup({
    adapter: rollbackAdapter,
    storage: rollbackStorage,
    now: local(2026, 12, 23, 8, 0),
  });
  replaceStoredTasks(rollbackStorage, ['Neu']);
  const beforeIds = rollbackAdapter.entries().map((entry) => entry.id);
  rollbackStorage.failWrites = true;
  const failedApply = await restoreLatestAutoBackup({
    adapter: rollbackAdapter,
    storage: rollbackStorage,
    now: local(2026, 12, 23, 11, 0),
  });
  assert.equal(failedApply.ok, false);
  assert.equal(failedApply.error, AUTO_BACKUP_RESTORE_ERROR);
  assert.deepEqual(storedTasks(rollbackStorage), ['Neu']);
  assert.deepEqual(
    rollbackAdapter.entries().map((entry) => entry.id),
    beforeIds,
    'keine Schutzsicherung und kein gelöschter alter Stand nach Fehler',
  );
  rollbackStorage.failWrites = false;
  const retry = await restoreLatestAutoBackup({
    adapter: rollbackAdapter,
    storage: rollbackStorage,
    now: local(2026, 12, 23, 11, 5),
  });
  assert.equal(retry.ok, true);
  assert.deepEqual(storedTasks(rollbackStorage), ['Alt']);
  assert.equal(rollbackAdapter.entries().filter((entry) => entry.kind === 'before-restore').length, 1);
});

test('Auto-Sicherung: Anzeige der letzten Sicherung auf Deutsch', () => {
  const now = local(2026, 12, 23, 12, 0);
  assert.equal(formatAutoBackupTime(null, now), 'noch nie');
  assert.equal(formatAutoBackupTime('kaputt', now), 'noch nie');
  assert.equal(formatAutoBackupTime(local(2026, 12, 23, 8, 5).toISOString(), now), 'heute, 08:05 Uhr');
  assert.equal(formatAutoBackupTime(local(2026, 12, 22, 19, 30).toISOString(), now), 'gestern, 19:30 Uhr');
  assert.equal(
    formatAutoBackupTime(local(2026, 12, 20, 7, 0).toISOString(), now),
    '20.12.2026, 07:00 Uhr',
  );
  assert.equal(toDateKey(local(2026, 12, 23, 23, 59)), '2026-12-23');
  assert.equal(toDateKey(local(2026, 12, 24, 0, 1)), '2026-12-24');
});
