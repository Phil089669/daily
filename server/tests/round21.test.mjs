import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

globalThis.__TAGESKLAR_VARIANT__ = 'public';

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const { PUBLIC_VIEW_PATCHES } = await import('../../app/publicViewPatch.js');
const book = await import('../../app/src/mistakeBook.js');
const { mergeMistakeBooks } = await import('../../app/src/mistakeSync.js');
const backup = await import('../../app/src/backupPublic.js');
const backupCrypto = await import('../../app/src/backupCrypto.js');
const autoBackup = await import('../../app/src/autoBackup.js');
const vault = await import('../../app/src/aiKeyVault.js');
const budget = await import('../../app/src/aiBudget.js');
const { createPublicBrowserAiService } = await import('../../app/src/publicBrowserAi.js');
const { BROWSER_AI_STORAGE_KEY } = await import('../../src/lib/browserAi.js');
const { STORAGE_KEY, createEmptyState } = await import('../../src/data/store.js');
const { SETTINGS_KEY } = await import('../../src/data/settings.js');

const memory = (initial = {}) => {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
};

// Node has no IndexedDB: tests inject an in-memory non-extractable AES-GCM key store.
const testKeyStores = new WeakMap();
function testVault(storage) {
  if (!testKeyStores.has(storage)) {
    let keyPromise = null;
    testKeyStores.set(storage, {
      getKey(cryptoApi) {
        if (!keyPromise) {
          keyPromise = cryptoApi.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
            'encrypt',
            'decrypt',
          ]);
        }
        return keyPromise;
      },
    });
  }
  return vault.createAiKeyVault({ keyStore: testKeyStores.get(storage) });
}

const T1 = '2026-12-20T12:00:00.000Z';
const T2 = '2026-12-21T12:00:00.000Z';
const T3 = '2026-12-22T12:00:00.000Z';
const T4 = '2026-12-23T12:00:00.000Z';
const NOW = new Date(2026, 11, 24, 10, 0, 0);
const PASSWORD = 'Sicherung-Runde21!';
const AI_KEY = 'AIzaRUNDE21TESTKEY1234567890abcdWXYZ';

function seedState(title = 'Mathe üben') {
  const state = createEmptyState(NOW);
  state.meta.onboardingDone = true;
  state.tasks = [
    { id: 't1', title, done: false, dueDate: '2026-12-24', priority: 'normal', repeat: 'none' },
  ];
  state.learning.subjects = [{ id: 'math', name: 'Mathematik' }];
  return state;
}

function seedStorage(state = seedState()) {
  return memory({
    [STORAGE_KEY]: JSON.stringify(state),
    [SETTINGS_KEY]: JSON.stringify({ reminders: { enabled: true, taskTime: '08:15' } }),
    'dayclear.appearance.v1': JSON.stringify({ theme: 'light', reduceMotion: false, highContrast: false }),
  });
}

function trainerAttempt(id, completedAt, task) {
  return {
    id,
    source: 'trainer',
    subjectId: 'math',
    subjectName: 'Mathematik',
    completedAt,
    tasks: [task],
  };
}

function wrongTask(overrides = {}) {
  return {
    id: 'T1',
    topic: 'Ableitungen',
    prompt: 'Wie lautet die Potenzregel für f(x) = x^n?',
    answer: "f'(x) = n · x^(n−1)",
    explanation: 'Exponent nach vorne.',
    points: 6,
    userAnswer: 'x^n',
    earnedPoints: 2,
    empty: false,
    ...overrides,
  };
}

function correctTask(overrides = {}) {
  return {
    ...wrongTask(),
    userAnswer: "f'(x) = n · x^(n−1)",
    earnedPoints: 6,
    ...overrides,
  };
}

function settledBook() {
  let current = book.emptyMistakeBook();
  current = book.recordTrainerAttempt(current, trainerAttempt('run-1', T1, wrongTask()));
  current = book.recordTrainerAttempt(current, trainerAttempt('run-2', T2, correctTask()));
  current = book.recordTrainerAttempt(current, trainerAttempt('run-3', T3, correctTask()));
  return current;
}

function secondWrongBook(completedAt = T4) {
  let current = book.emptyMistakeBook();
  current = book.recordTrainerAttempt(
    current,
    trainerAttempt('run-b1', completedAt, wrongTask({ id: 'T2', prompt: 'Was ist die Ableitung von sin(x)?', answer: 'cos(x)' })),
  );
  return current;
}

async function loadPatchedDeviceSync(t) {
  const entries = PUBLIC_VIEW_PATCHES.filter((entry) => entry.file.endsWith('/deviceSync.js'));
  let source = read('src/lib/deviceSync.js');
  for (const entry of entries) {
    source = entry.patch(source);
    assert.equal(entry.applied(source), true, `Patch ${entry.name} muss greifen`);
  }
  const specs = {
    './learning.js': 'src/lib/learning.js',
    './appVariant.js': 'src/lib/appVariant.js',
    './publicInput.js': 'src/lib/publicInput.js',
    './cleanInput.js': 'src/lib/cleanInput.js',
    '../../app/src/mistakeSync.js': 'app/src/mistakeSync.js',
    '../../app/src/mistakeBook.js': 'app/src/mistakeBook.js',
  };
  for (const [spec, file] of Object.entries(specs)) {
    source = source.replaceAll(`'${spec}'`, JSON.stringify(pathToFileURL(path.join(root, file)).href));
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dayclear-r21-sync-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'deviceSync.mjs');
  fs.writeFileSync(file, source);
  return import(pathToFileURL(file).href);
}

function applyAllPatches(fileName) {
  const entries = PUBLIC_VIEW_PATCHES.filter((entry) => entry.file.endsWith('/' + fileName));
  assert.ok(entries.length > 0, `Patches für ${fileName}`);
  let source = read(entries[0].file);
  for (const entry of entries) {
    source = entry.patch(source);
    assert.equal(entry.applied(source), true, `Patch ${entry.name} muss greifen`);
  }
  return source;
}

function fakeGemini(text, { status = 200, usage = { promptTokenCount: 20, candidatesTokenCount: 10 } } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () =>
      status >= 200 && status < 300
        ? { candidates: [{ content: { parts: [{ text }] } }], usageMetadata: usage }
        : { error: { message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' } },
  };
}

// ---------------------------------------------------------------------------
// 1. Fehlerheft in Sicherung, alter Sicherung und Auto-Sicherung
// ---------------------------------------------------------------------------

test('Runde 21: Fehlerheft landet in der verschlüsselten Sicherung und kommt vollständig zurück', async () => {
  const state = seedState();
  const current = settledBook();
  const storage = seedStorage(state);
  storage.setItem(book.MISTAKE_BOOK_KEY, JSON.stringify(current));
  storage.setItem(
    BROWSER_AI_STORAGE_KEY,
    JSON.stringify({ version: 1, provider: 'gemini', keys: { gemini: 'enc:v1.AAAA.BBBB' }, usage: {} }),
  );
  const aiBefore = storage.getItem(BROWSER_AI_STORAGE_KEY);

  const encrypted = await backup.encryptPublicBackup({
    storage,
    now: NOW,
    password: PASSWORD,
    iterations: 10000,
  });
  assert.match(encrypted.fileName, /-verschluesselt\.json$/);
  assert.equal(encrypted.envelopeText.includes('Potenzregel'), false, 'Kein Fehlerheft im Klartext');
  assert.equal(encrypted.envelopeText.includes('Sicherung-Runde21'), false);
  assert.equal(encrypted.envelopeText.includes('enc:v1.'), false, 'Kein KI-Schlüssel in der Datei');

  const decrypted = await backup.decryptPublicBackup(encrypted.envelopeText, PASSWORD, {
    storage,
    now: NOW,
  });
  assert.equal(decrypted.ok, true);
  assert.equal(decrypted.info.mistakeBookIncluded, true);
  assert.equal(decrypted.info.mistakeCount, 1);
  assert.equal(decrypted.backup.data.mistakeBook.entries.length, 1);
  const saved = decrypted.backup.data.mistakeBook.entries[0];
  assert.equal(saved.prompt, wrongTask().prompt);
  assert.equal(saved.wrongCount, 1);
  assert.equal(saved.settled, true);
  assert.equal(saved.correctStreak, 2);
  assert.equal(saved.settledAt, T3);
  assert.deepEqual(decrypted.backup.data.mistakeBook.processed, current.processed);
  assert.equal(JSON.stringify(decrypted.backup).includes('enc:v1.'), false);
  assert.equal(JSON.stringify(decrypted.backup).includes(BROWSER_AI_STORAGE_KEY), false);

  const target = seedStorage({ ...state, tasks: [] });
  target.setItem(BROWSER_AI_STORAGE_KEY, aiBefore);
  backup.applyPublicBackup(decrypted.backup, { storage: target });
  const restored = book.loadMistakeBook(target);
  assert.equal(restored.entries.length, 1);
  assert.equal(restored.entries[0].settled, true);
  assert.equal(restored.entries[0].wrongCount, 1);
  assert.equal(restored.entries[0].settledAt, T3);
  assert.deepEqual(restored.processed, current.processed);
  assert.equal(target.getItem(BROWSER_AI_STORAGE_KEY), aiBefore, 'KI-Ablage bleibt unangetastet');
  assert.equal(backup.describeCurrentData({ storage }).mistakeCount, 1);
});

test('Runde 21: Alte Sicherung ohne Fehlerheft kommt sauber an und startet mit leerem Heft', async () => {
  const state = seedState('Alte Sicherung');
  const storage = seedStorage(state);
  storage.setItem(book.MISTAKE_BOOK_KEY, JSON.stringify(settledBook()));
  const built = backup.buildPublicBackup({ storage, now: NOW });
  const oldPlain = JSON.parse(JSON.stringify(built));
  delete oldPlain.data.mistakeBook;

  const inspected = backup.inspectPublicBackup(JSON.stringify(oldPlain), { storage, now: NOW });
  assert.equal(inspected.ok, true);
  assert.equal(inspected.info.mistakeBookIncluded, false);
  assert.equal(inspected.info.mistakeCount, 0);
  assert.equal(inspected.info.counts.tasks, 1);

  const target = seedStorage(state);
  target.setItem(book.MISTAKE_BOOK_KEY, JSON.stringify(settledBook()));
  backup.applyPublicBackup(inspected.backup, { storage: target });
  assert.equal(book.loadMistakeBook(target).entries.length, 0, 'Altes Format leert das Heft sauber');
  assert.equal(JSON.parse(target.getItem(STORAGE_KEY)).tasks[0].title, 'Alte Sicherung');

  const oldEncryptedEnvelope = await backupCrypto.encryptBackupText(
    JSON.stringify(oldPlain),
    PASSWORD,
    { app: 'dayclear-public', iterations: 10000, now: NOW },
  );
  const decryptedOld = await backup.decryptPublicBackup(
    JSON.stringify(oldEncryptedEnvelope),
    PASSWORD,
    { storage, now: NOW },
  );
  assert.equal(decryptedOld.ok, true);
  assert.equal(decryptedOld.info.mistakeBookIncluded, false);
  const target2 = seedStorage(state);
  target2.setItem(book.MISTAKE_BOOK_KEY, JSON.stringify(settledBook()));
  backup.applyPublicBackup(decryptedOld.backup, { storage: target2 });
  assert.equal(book.loadMistakeBook(target2).entries.length, 0);
});

test('Runde 21: Automatische Sicherung enthält das Fehlerheft und stellt es wieder her', async () => {
  const state = seedState();
  const current = settledBook();
  const storage = seedStorage(state);
  storage.setItem(book.MISTAKE_BOOK_KEY, JSON.stringify(current));
  storage.setItem(BROWSER_AI_STORAGE_KEY, JSON.stringify({ keys: { gemini: 'enc:v1.AAAA.BBBB' } }));
  let entries = [];
  const adapter = {
    readAll: async () => entries.map((entry) => JSON.parse(JSON.stringify(entry))),
    writeAll: async (list) => {
      entries = list.map((entry) => JSON.parse(JSON.stringify(entry)));
    },
    clear: async () => {
      entries = [];
    },
  };
  const created = await autoBackup.runDailyAutoBackup({ adapter, storage, now: NOW });
  assert.equal(created.status, 'created');
  assert.equal(entries.length, 1);
  assert.equal(entries[0].backup.data.mistakeBook.entries.length, 1);
  assert.equal(entries[0].backup.data.mistakeBook.entries[0].settled, true);
  assert.equal(JSON.stringify(entries[0].backup).includes('enc:v1.'), false);
  const skipped = await autoBackup.runDailyAutoBackup({ adapter, storage, now: NOW });
  assert.equal(skipped.status, 'skipped');

  storage.setItem(book.MISTAKE_BOOK_KEY, JSON.stringify(book.emptyMistakeBook()));
  const restored = await autoBackup.restoreLatestAutoBackup({
    adapter,
    storage,
    now: new Date(NOW.getTime() + 60 * 60 * 1000),
  });
  assert.equal(restored.ok, true);
  assert.equal(restored.restored.kind, 'auto');
  const restoredBook = book.loadMistakeBook(storage);
  assert.equal(restoredBook.entries.length, 1);
  assert.equal(restoredBook.entries[0].settled, true);
  assert.equal(restoredBook.entries[0].wrongCount, 1);
  assert.deepEqual(restoredBook.processed, current.processed);
});

// ---------------------------------------------------------------------------
// 2. Fehlerheft im Geräte-Sync
// ---------------------------------------------------------------------------

test('Runde 21: Sync trägt das Fehlerheft in beiden Umfängen und führt ohne Doppelung zusammen', async (t) => {
  const sync = await loadPatchedDeviceSync(t);
  const state = seedState();
  const bookA = settledBook();
  const bookB = secondWrongBook(T4);

  assert.equal(sync.hasSyncableData({ tasks: [], learning: {} }, bookA), true);
  assert.equal(sync.hasSyncableData({ tasks: [], learning: {} }, book.emptyMistakeBook()), false);
  assert.equal(sync.syncCounts({ mistakeBook: bookA }).mistakes, 1);
  assert.equal(sync.formatSyncCount(1, 'mistakes'), '1 Fehlerheft-Eintrag');
  assert.equal(sync.formatSyncCount(2, 'mistakes'), '2 Fehlerheft-Einträge');
  assert.equal(sync.latestDataStamp({ tasks: [], learning: {} }, bookA), T3);

  for (const mode of ['full', 'important']) {
    const code = await sync.buildSyncCode(state, {
      mode,
      now: NOW,
      mistakeBook: bookA,
      preferCompress: false,
    });
    assert.equal(code.ok, true);
    assert.equal(code.counts.mistakes, 1);
    const decoded = await sync.decodeSyncText(code.text);
    assert.equal(decoded.data.mistakeBook.entries.length, 1);
    assert.equal(decoded.data.mistakeBook.entries[0].settled, true);
    assert.deepEqual(decoded.data.mistakeBook.processed, bookA.processed);
    assert.equal(code.text.includes(AI_KEY), false);
    assert.equal(JSON.stringify(decoded).includes('enc:v1.'), false);
    assert.equal(JSON.stringify(decoded).includes('dayclear.ai'), false);
  }

  const codeA = await sync.buildSyncCode(state, {
    mode: 'full',
    now: NOW,
    mistakeBook: bookA,
    preferCompress: false,
  });
  const preview = await sync.previewSyncCode(codeA.text, state, { now: NOW, mistakeBook: bookB });
  assert.equal(preview.summary.added.mistakes, 1);
  assert.equal(preview.summary.updated.mistakes, 0);
  const merged = sync.mergeSyncState(state, preview.bundle, { now: NOW, mistakeBook: bookB });
  assert.equal(merged.mistakeBook.entries.length, 2, 'Zwei verschiedene Aufgaben, keine Doppelung');
  assert.equal(merged.summary.added.mistakes, 1);
  assert.equal(merged.summary.updated.mistakes, 0);

  const mergedSettled = merged.mistakeBook.entries.find((entry) => entry.prompt === wrongTask().prompt);
  assert.equal(mergedSettled.settled, true, '„zweimal richtig“ bleibt erhalten');
  assert.equal(mergedSettled.correctStreak, 2);
  assert.equal(mergedSettled.wrongCount, 1, 'Zähler wird nicht addiert');

  const again = sync.mergeSyncState(merged.state, preview.bundle, {
    now: NOW,
    mistakeBook: merged.mistakeBook,
  });
  assert.equal(again.mistakeBook.entries.length, 2);
  assert.equal(again.summary.addedTotal, 0);
  assert.equal(again.summary.updatedTotal, 0);
  assert.match(sync.summarizeMerge(again.summary), /Nichts Neues/);
  assert.equal(sync.summarizeMerge(merged.summary).includes('Fehlerheft-Eintrag'), true);

  // Old sync code without the mistake field still works and keeps the local book.
  const oldPayload = {
    a: 'tagesklar',
    k: 'sync',
    v: 1,
    s: 'full',
    c: NOW.toISOString(),
    u: NOW.toISOString(),
    d: { t: state.tasks },
  };
  const oldCode = await sync.encodeSyncPayload(oldPayload, { preferCompress: false });
  const oldPreview = await sync.previewSyncCode(oldCode, state, { now: NOW, mistakeBook: bookB });
  assert.equal(oldPreview.bundle.data.mistakeBook.entries.length, 0);
  assert.equal(oldPreview.summary.added.mistakes, 0);
  const oldMerged = sync.mergeSyncState(state, oldPreview.bundle, { now: NOW, mistakeBook: bookB });
  assert.equal(oldMerged.mistakeBook.entries.length, 1, 'Lokales Fehlerheft bleibt erhalten');
  assert.equal(oldMerged.summary.added.mistakes, 0);
});

test('Runde 21: Sync öffnet nur bei neuer falscher Antwort und behält den Fortschritt', async (t) => {
  const sync = await loadPatchedDeviceSync(t);
  const state = seedState();
  const bookA = settledBook(); // falsch T1, dann zweimal richtig (T2, T3) = gesessen
  let reopened = bookA;
  reopened = book.recordTrainerAttempt(
    reopened,
    trainerAttempt('run-4', '2026-12-24T08:00:00.000Z', wrongTask()),
  );
  assert.equal(reopened.entries[0].settled, false);
  assert.equal(reopened.entries[0].wrongCount, 2);

  const codeA = await sync.buildSyncCode(state, {
    mode: 'full',
    now: NOW,
    mistakeBook: bookA,
    preferCompress: false,
  });
  const fromA = await sync.decodeSyncText(codeA.text);
  // Device B already has the newer wrong answer: merge keeps it open.
  const mergedB = sync.mergeSyncState(state, fromA, { now: NOW, mistakeBook: reopened });
  assert.equal(mergedB.mistakeBook.entries.length, 1);
  assert.equal(mergedB.mistakeBook.entries[0].settled, false);
  assert.equal(mergedB.mistakeBook.entries[0].correctStreak, 0);
  assert.equal(mergedB.mistakeBook.entries[0].wrongCount, 2);

  // An older copy (settled) never closes a newer wrong answer.
  const olderCode = await sync.buildSyncCode(state, {
    mode: 'full',
    now: new Date(NOW.getTime() + 5000),
    mistakeBook: bookA,
    preferCompress: false,
  });
  const older = await sync.decodeSyncText(olderCode.text);
  const mergedA = sync.mergeSyncState(state, older, { now: NOW, mistakeBook: reopened });
  assert.equal(mergedA.mistakeBook.entries[0].settled, false);
  assert.equal(mergedA.mistakeBook.entries[0].wrongCount, 2);

  // Back to fully settled via two new correct answers, then syncing the old settled copy keeps it settled.
  let resettled = reopened;
  resettled = book.recordTrainerAttempt(
    resettled,
    trainerAttempt('run-5', '2026-12-24T09:00:00.000Z', correctTask()),
  );
  resettled = book.recordTrainerAttempt(
    resettled,
    trainerAttempt('run-6', '2026-12-24T09:10:00.000Z', correctTask()),
  );
  assert.equal(resettled.entries[0].settled, true);
  const codeB = await sync.buildSyncCode(state, {
    mode: 'important',
    now: new Date(NOW.getTime() + 10000),
    mistakeBook: resettled,
    preferCompress: false,
  });
  const fromB = await sync.decodeSyncText(codeB.text);
  const mergedOldA = sync.mergeSyncState(state, fromB, { now: NOW, mistakeBook: bookA });
  assert.equal(mergedOldA.mistakeBook.entries[0].settled, true, 'Gesessen bleibt gesessen');
  assert.equal(mergedOldA.mistakeBook.entries[0].wrongCount, 2, 'Ehrlicher Zähler bleibt erhalten');
  assert.equal(mergedOldA.summary.added.mistakes, 0);
  assert.equal(mergedOldA.summary.updated.mistakes, 1);
});

// ---------------------------------------------------------------------------
// 3. KI-Schlüssel verschlüsselt, letzte vier Zeichen, Budget und Attrappe
// ---------------------------------------------------------------------------

test('Runde 21: Schlüsselablage verschlüsselt AES-GCM, zeigt nur letzte vier Zeichen und wandert nicht in Sicherung/Sync', async () => {
  const storage = memory();
  const keyVault = testVault(storage);
  const first = await keyVault.encryptKey(AI_KEY);
  const second = await keyVault.encryptKey(AI_KEY);
  assert.equal(first.startsWith('enc:v1.'), true);
  assert.equal(first.includes(AI_KEY), false);
  assert.notEqual(first, second, 'Jede Verschlüsselung nutzt einen neuen Zufalls-IV');
  assert.equal(await keyVault.decryptKey(first), AI_KEY);
  assert.equal(await keyVault.decryptKey(second), AI_KEY);
  const allStored = [...storage.map.values()].join('\n');
  assert.equal(allStored.includes(AI_KEY), false, 'Kein Klartext in der Ablage');
  assert.equal(storage.map.size, 0, 'Kein Geheimnis wird zusätzlich in localStorage abgelegt');

  // Without IndexedDB and without an injected key store the vault fails closed.
  const unavailableVault = vault.createAiKeyVault();
  await assert.rejects(
    () => unavailableVault.encryptKey(AI_KEY),
    (error) => error instanceof vault.AiKeyVaultError && error.code === 'vault_unavailable',
  );

  const tampered = first.slice(0, -4) + (first.endsWith('AAAA') ? 'BBBB' : 'AAAA');
  await assert.rejects(
    () => keyVault.decryptKey(tampered),
    (error) => error instanceof vault.AiKeyVaultError && error.code === 'vault_decrypt',
  );
  assert.equal(vault.isEncryptedAiKey(AI_KEY), false);
  assert.equal(vault.isEncryptedAiKey(first), true);
  assert.equal(vault.aiKeyLast4(AI_KEY), 'WXYZ');
  assert.equal(vault.maskAiKey('WXYZ'), '…WXYZ');
  assert.equal(vault.aiKeyLast4('abc'), '');
  assert.throws(
    () => vault.validateAiKeyInput('Xy7'),
    (error) =>
      error.code === 'key_too_short' &&
      error.message.includes('zu kurz') &&
      error.message.includes('Xy7') === false,
  );

  // Legacy plaintext keys are migrated on the first load.
  const legacyStorage = memory({
    [BROWSER_AI_STORAGE_KEY]: JSON.stringify({
      version: 1,
      provider: 'gemini',
      keys: { gemini: AI_KEY },
      limitUsd: 8,
      usage: {},
    }),
  });
  const service = createPublicBrowserAiService({
    storage: legacyStorage,
    vault: testVault(legacyStorage),
    fetchImpl: async () => fakeGemini('{"tasks":[{"title":"Mathe lernen"}]}'),
    now: () => NOW,
  });
  const state = await service.getState();
  assert.equal(state.settings.hasKey, true);
  assert.equal(state.settings.keyLast4, 'WXYZ');
  assert.equal(state.settings.keyHint, '…WXYZ');
  assert.equal(JSON.stringify(state).includes(AI_KEY), false, 'Oberfläche bekommt nie den ganzen Schlüssel');
  const record = JSON.parse(legacyStorage.getItem(BROWSER_AI_STORAGE_KEY));
  assert.equal(record.keys.gemini.startsWith('enc:v1.'), true);
  assert.equal(legacyStorage.getItem(BROWSER_AI_STORAGE_KEY).includes(AI_KEY), false);

  // A fresh service instance on the same device decrypts the saved key and uses it.
  const calls = [];
  const reloaded = createPublicBrowserAiService({
    storage: legacyStorage,
    vault: testVault(legacyStorage),
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), key: init.headers['x-goog-api-key'] });
      return fakeGemini('{"tasks":[{"title":"Mathe lernen"}]}');
    },
    now: () => NOW,
  });
  const result = await reloaded.generate({ kind: 'tasks', text: 'Mathe lernen' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].key, AI_KEY);
  assert.match(calls[0].url, /^https:\/\/generativelanguage\.googleapis\.com\//);
  assert.equal(result.result.tasks.length, 1);
  assert.equal(JSON.stringify(result.state).includes(AI_KEY), false);
  assert.equal(legacyStorage.getItem(BROWSER_AI_STORAGE_KEY).includes(AI_KEY), false);
});

test('Runde 21: Ohne Schlüssel gibt es klare Meldungen, keinen Anbieteraufruf und keinen Verbrauch', async () => {
  const storage = memory();
  let fetches = 0;
  const service = createPublicBrowserAiService({
    storage,
    vault: testVault(storage),
    fetchImpl: async () => {
      fetches += 1;
      throw new Error('darf nicht aufgerufen werden');
    },
    now: () => NOW,
  });
  const state = await service.getState();
  assert.equal(state.settings.hasKey, false);
  assert.equal(state.settings.keyLast4, '');
  assert.equal(state.settings.limitUsd, budget.AI_DEFAULT_MONTHLY_USD);
  assert.equal(state.budget.dailyLimit, 8);
  assert.equal(state.budget.monthlyLimit, 248);

  await assert.rejects(
    () => service.generate({ kind: 'tasks', text: 'Mathe lernen' }),
    (error) =>
      error.name === 'BrowserAiError' &&
      error.code === 'missing_key' &&
      error.message.includes('KI-Schlüssel') &&
      error.extra?.state?.settings?.hasKey === false,
  );
  await assert.rejects(
    () => service.testConnection({ provider: 'gemini', model: '', baseUrl: '', key: '' }),
    (error) => error.code === 'missing_key',
  );
  await assert.rejects(
    () => service.proposeTopics({ subjectName: 'Mathe', text: 'Ableitungen' }),
    (error) => error.code === 'missing_key',
  );
  assert.equal(fetches, 0, 'Kein Aufruf an den Anbieter ohne Schlüssel');
  assert.equal(storage.getItem(budget.AI_BUDGET_KEY), null, 'Kein Aufruf gezählt');

  await assert.rejects(
    () => service.updateSettings({ provider: 'gemini', key: 'zu-kurz' }),
    (error) => error.code === 'validation' && error.message.includes('zu kurz'),
  );
  assert.equal(storage.getItem(BROWSER_AI_STORAGE_KEY), null);
  await assert.rejects(
    () => service.testConnection({ provider: 'gemini', model: '', baseUrl: '', key: 'zu-kurz' }),
    (error) => error.code === 'validation',
  );
  assert.equal(fetches, 0);
  assert.equal(storage.getItem(budget.AI_BUDGET_KEY), null);
});

test('Runde 21: Falscher Schlüssel kommt ehrlich an, zählt als Aufruf und die App bleibt benutzbar', async () => {
  const storage = memory();
  let mode = 'invalid';
  const seen = [];
  const service = createPublicBrowserAiService({
    storage,
    vault: testVault(storage),
    fetchImpl: async (url, init) => {
      seen.push(init.headers['x-goog-api-key']);
      if (mode === 'invalid') return fakeGemini('', { status: 400 });
      return fakeGemini('{"tasks":[{"title":"Mathe lernen"}]}');
    },
    now: () => NOW,
  });
  let state = await service.updateSettings({ provider: 'gemini', model: '', baseUrl: '', key: AI_KEY });
  assert.equal(state.settings.keyLast4, 'WXYZ');
  assert.equal(state.settings.hasKey, true);

  let failure;
  try {
    await service.testConnection({ provider: 'gemini', model: '', baseUrl: '', key: '' });
  } catch (error) {
    failure = error;
  }
  assert.ok(failure);
  assert.equal(failure.name, 'BrowserAiError');
  assert.equal(failure.code, 'invalid_key');
  assert.match(failure.message, /nicht angenommen/i);
  assert.equal(failure.message.includes(AI_KEY), false, 'Fehlermeldung verrät den Schlüssel nicht');
  assert.equal(JSON.stringify(failure.extra || {}).includes(AI_KEY), false);
  assert.equal(failure.extra.state.settings.hasKey, true);
  assert.equal(failure.extra.state.settings.keyLast4, 'WXYZ');
  assert.equal(failure.extra.state.budget.dailyCalls, 1);
  assert.equal(seen.length, 1);
  assert.equal(seen[0], AI_KEY);

  mode = 'ok';
  const result = await service.generate({ kind: 'tasks', text: 'Mathe lernen' });
  assert.equal(result.result.tasks.length, 1);
  assert.equal(result.state.budget.dailyCalls, 2);
  assert.equal(result.state.budget.monthlyCalls, 2);
  assert.equal(result.state.usage.requests, 1, 'Nur die erfolgreiche Antwort zählt in der Kostenschätzung');
  assert.equal(result.state.settings.keyLast4, 'WXYZ');
  assert.equal(storage.getItem(BROWSER_AI_STORAGE_KEY).includes(AI_KEY), false);
});

test('Runde 21: Harte Tages- und Monatsgrenze, Standard 8 US-Dollar und Erstattung bei lokalen Fehlern', async () => {
  assert.equal(budget.AI_DAILY_CALL_LIMIT, 8);
  assert.equal(budget.AI_MONTHLY_CALL_LIMIT, 248);
  assert.equal(budget.AI_DEFAULT_MONTHLY_USD, 8);
  const day = budget.aiDayKey(NOW);
  const month = budget.aiMonthKey(NOW);

  // Daily cap: 7 calls already used today.
  const storage = memory({
    [budget.AI_BUDGET_KEY]: JSON.stringify({
      version: 1,
      days: { [day]: { calls: 7 } },
      months: { [month]: { calls: 7 } },
    }),
  });
  let fetches = 0;
  const service = createPublicBrowserAiService({
    storage,
    vault: testVault(storage),
    fetchImpl: async () => {
      fetches += 1;
      return fakeGemini('{"tasks":[{"title":"Letzte Aufgabe"}]}');
    },
    now: () => NOW,
  });
  await service.updateSettings({ provider: 'gemini', key: AI_KEY });
  const lastAllowed = await service.generate({ kind: 'tasks', text: 'Letzte Aufgabe' });
  assert.equal(fetches, 1);
  assert.equal(lastAllowed.state.budget.dailyCalls, 8);
  assert.equal(lastAllowed.state.budget.dailyExhausted, true);
  assert.equal(lastAllowed.state.callLimitReached, true);

  await assert.rejects(
    () => service.generate({ kind: 'tasks', text: 'Eine zu viel' }),
    (error) =>
      error.code === 'daily_limit' &&
      error.message.includes('Aufrufgrenze') &&
      error.message.includes('8') &&
      error.extra?.state?.budget?.dailyCalls === 8,
  );
  await assert.rejects(
    () => service.testConnection({ provider: 'gemini', model: '', baseUrl: '', key: '' }),
    (error) => error.code === 'daily_limit',
  );
  assert.equal(fetches, 1, 'Nach der harten Tagesgrenze geht kein Aufruf mehr raus');
  assert.equal(JSON.parse(storage.getItem(budget.AI_BUDGET_KEY)).days[day].calls, 8);

  // Validation errors refund the reserved call.
  const refundStorage = memory();
  let refundFetches = 0;
  const refundService = createPublicBrowserAiService({
    storage: refundStorage,
    vault: testVault(refundStorage),
    fetchImpl: async () => {
      refundFetches += 1;
      return fakeGemini('{"tasks":[]}');
    },
    now: () => NOW,
  });
  await refundService.updateSettings({ provider: 'gemini', key: AI_KEY });
  await assert.rejects(
    () => refundService.generate({ kind: 'unknown', text: 'Text' }),
    (error) => error.code === 'validation',
  );
  await assert.rejects(
    () => refundService.extractText({ mime: 'application/pdf', base64: 'AAAA' }),
    (error) => error.code === 'validation',
  );
  assert.equal(refundFetches, 0);
  const refundSummary = refundService.getState ? await refundService.getState() : null;
  assert.equal(refundSummary.budget.dailyCalls, 0);
  assert.equal(refundSummary.budget.monthlyCalls, 0);
  const refundRaw = refundStorage.getItem(budget.AI_BUDGET_KEY);
  if (refundRaw) {
    const refundBudget = budget.budgetSummary(JSON.parse(refundRaw), NOW);
    assert.equal(refundBudget.dailyCalls, 0);
    assert.equal(refundBudget.monthlyCalls, 0);
  }

  // Monthly cap: 247 calls this month, 0 today.
  const monthlyStorage = memory();
  monthlyStorage.setItem(
    budget.AI_BUDGET_KEY,
    JSON.stringify({ version: 1, days: {}, months: { [month]: { calls: 247 } } }),
  );
  let monthlyFetches = 0;
  const monthlyService = createPublicBrowserAiService({
    storage: monthlyStorage,
    vault: testVault(monthlyStorage),
    fetchImpl: async () => {
      monthlyFetches += 1;
      return fakeGemini('{"tasks":[{"title":"Monatsletzte"}]}');
    },
    now: () => NOW,
  });
  await monthlyService.updateSettings({ provider: 'gemini', key: AI_KEY });
  const monthlyLast = await monthlyService.generate({ kind: 'tasks', text: 'Monatsletzte' });
  assert.equal(monthlyFetches, 1);
  assert.equal(monthlyLast.state.budget.monthlyCalls, 248);
  assert.equal(monthlyLast.state.budget.monthlyExhausted, true);
  await assert.rejects(
    () => monthlyService.generate({ kind: 'tasks', text: 'Eine zu viel' }),
    (error) => error.code === 'monthly_limit' && error.message.includes('Aufrufgrenze'),
  );
  assert.equal(monthlyFetches, 1);

  // Next day keeps the monthly count but frees the daily calls.
  const nextDay = createPublicBrowserAiService({
    storage: monthlyStorage,
    vault: testVault(monthlyStorage),
    fetchImpl: async () => fakeGemini('{"tasks":[]}'),
    now: () => new Date(2026, 11, 25, 9, 0, 0),
  });
  const nextState = await nextDay.getState();
  assert.equal(nextState.budget.dailyCalls, 0);
  assert.equal(nextState.budget.monthlyCalls, 248);
  assert.equal(nextState.callLimitReached, true);
});

test('Runde 21: Standard-Kostenlimit 8 US-Dollar stoppt auch die Modellliste vor jedem Aufruf', async () => {
  const storage = memory({
    [BROWSER_AI_STORAGE_KEY]: JSON.stringify({
      version: 1,
      provider: 'gemini',
      models: {},
      baseUrls: {},
      keys: {},
      limitUsd: 8,
      usage: {
        '2026-12': {
          costUsd: 8,
          requests: 5,
          last: null,
        },
      },
    }),
  });
  // Store an encrypted key through the service first, then add the usage.
  const encryptedKey = await testVault(storage).encryptKey(AI_KEY);
  const raw = JSON.parse(storage.getItem(BROWSER_AI_STORAGE_KEY));
  raw.keys.gemini = encryptedKey;
  raw.usage['2026-12'].last = {
    at: NOW.toISOString(),
    kind: 'notes',
    provider: 'gemini',
    model: 'gemini-3.8-flash',
    costUsd: 8,
    inputTokens: 100,
    outputTokens: 100,
    tokensEstimated: false,
  };
  storage.setItem(BROWSER_AI_STORAGE_KEY, JSON.stringify(raw));
  let fetches = 0;
  const service = createPublicBrowserAiService({
    storage,
    vault: testVault(storage),
    fetchImpl: async () => {
      fetches += 1;
      return fakeGemini('Hallo');
    },
    now: () => NOW,
  });
  const state = await service.getState();
  assert.equal(state.settings.limitUsd, 8);
  assert.equal(state.limitReached, true);
  await assert.rejects(
    () => service.listModels({ provider: 'gemini', model: '', baseUrl: '', key: '' }),
    (error) => error.code === 'limit_reached' && error.message.includes('Monatslimit'),
  );
  assert.equal(fetches, 0, 'Kostenlimit greift vor jedem Anbieteraufruf');
  assert.equal(storage.getItem(budget.AI_BUDGET_KEY), null, 'Kein Aufruf gezählt');
});

test('Runde 21: Speicherfehler brechen ehrlich ab: kein Schlüssel-Erfolg, keine Anfrage ohne belastbares Budget', async () => {
  const base = memory();
  let failWrites = false;
  const storage = {
    map: base.map,
    getItem: base.getItem,
    setItem: (key, value) => {
      if (failWrites) throw new Error('QuotaExceededError');
      base.setItem(key, value);
    },
    removeItem: (key) => {
      if (failWrites) throw new Error('QuotaExceededError');
      base.removeItem(key);
    },
  };
  let fetches = 0;
  const service = createPublicBrowserAiService({
    storage,
    vault: testVault(storage),
    fetchImpl: async () => {
      fetches += 1;
      return fakeGemini('{"tasks":[{"title":"Mathe lernen"}]}');
    },
    now: () => NOW,
  });

  failWrites = true;
  await assert.rejects(
    () => service.updateSettings({ provider: 'gemini', model: '', baseUrl: '', key: AI_KEY }),
    (error) =>
      error.name === 'BrowserAiError' &&
      error.code === 'storage_error' &&
      error.message.includes('nicht gespeichert'),
  );
  assert.equal(base.map.size, 0, 'Kein Schlüssel und keine Einstellung ohne Schreibzugriff');
  let state = await service.getState();
  assert.equal(state.settings.hasKey, false, 'Kein Erfolg ohne Persistenz');
  failWrites = false;
  state = await service.updateSettings({ provider: 'gemini', model: '', baseUrl: '', key: AI_KEY });
  assert.equal(state.settings.keyLast4, 'WXYZ');
  assert.equal(fetches, 0);

  failWrites = true;
  await assert.rejects(
    () => service.generate({ kind: 'tasks', text: 'Mathe lernen' }),
    (error) =>
      error.name === 'BrowserAiError' &&
      error.code === 'storage_error' &&
      error.message.includes('Verbrauch'),
  );
  assert.equal(fetches, 0, 'Ohne belastbares Budget geht keine Anfrage an den Anbieter');
  assert.equal(base.map.has(budget.AI_BUDGET_KEY), false, 'Kein Budgetzähler nur im Speicher');
  failWrites = false;
  const result = await service.generate({ kind: 'tasks', text: 'Mathe lernen' });
  assert.equal(fetches, 1);
  assert.equal(result.state.budget.dailyCalls, 1);
  const reloaded = createPublicBrowserAiService({
    storage,
    vault: testVault(storage),
    fetchImpl: async () => fakeGemini('{"tasks":[]}'),
    now: () => NOW,
  });
  const reloadedState = await reloaded.getState();
  assert.equal(reloadedState.budget.dailyCalls, 1, 'Grenze bleibt nach Reload erhalten');
  assert.equal(reloadedState.settings.keyLast4, 'WXYZ');
});

// ---------------------------------------------------------------------------
// 4. Öffentliche Patches (nur app/** geändert, src/** bleibt unangetastet)
// ---------------------------------------------------------------------------

test('Runde 21: Patches leiten KI über den sicheren Wrapper und erweitern Sync und Oberfläche', () => {
  const aiApi = applyAllPatches('aiApi.js');
  const learnApi = applyAllPatches('learnApi.js');
  assert.equal(aiApi.includes("from '../../app/src/publicBrowserAi.js'"), true);
  assert.equal(learnApi.includes("from '../../app/src/publicBrowserAi.js'"), true);
  assert.equal(aiApi.includes('proposeTopics'), true);
  assert.equal(aiApi.includes("from './browserAi.js'"), false);
  assert.equal(learnApi.includes("from './browserAi.js'"), false);

  const panel = applyAllPatches('AiPanel.jsx');
  for (const marker of [
    'data-ai-budget',
    'data-ai-key-hint',
    'data-ai-key-missing',
    'data-ai-key-read-error',
    'data-ai-call-limit',
    'keyMaskedForm',
    'Verschlüsselt auf diesem Gerät gespeichert',
    'feste Grenze pro Tag',
    'Monatsgrenze',
    'Standard 8,00 $',
  ]) {
    assert.equal(panel.includes(marker), true, `AiPanel markiert ${marker}`);
  }
  assert.equal(panel.includes('kann ihn sehen und nutzen'), false);
  assert.equal(panel.includes('registriere'), false);

  const syncJs = applyAllPatches('deviceSync.js');
  assert.equal(syncJs.includes("mistakes: 'f'"), true);
  assert.equal(syncJs.includes('mistakeMerge.added'), true);
  assert.equal(syncJs.includes("d.f"), true);
  assert.equal(syncJs.includes('mistakeBook: mistakeMerge.book'), true);

  const syncSection = applyAllPatches('DeviceSyncSection.jsx');
  assert.equal(syncSection.includes('loadMistakeBook'), true);
  assert.equal(syncSection.includes("'mistakes'"), true);
  assert.equal(syncSection.includes('Fehlerheft (Einträge und „gesessen“-Stand)'), true);
  assert.equal(syncSection.includes('auch dein KI-Schlüssel'), true);

  const appViews = read('app/src/app/AppViews.jsx');
  assert.equal(appViews.includes('saveMistakeBook(merged.mistakeBook)'), true);
  assert.equal(appViews.includes('mistakeBook: loadMistakeBook()'), true);
});


test('Runde 21: Fehlerheft-Merge verträgt alte Einträge ohne createdAt', () => {
  const local = {
    version: 1,
    entries: [
      {
        key: 'mathematik::potenzregel?',
        id: 'r21-potenz',
        source: 'trainer',
        subjectName: 'Mathematik',
        subjectId: 'math',
        topic: 'Ableitungen',
        prompt: 'Potenzregel?',
        answer: 'n x^(n-1)',
        wrongCount: 1,
        correctStreak: 2,
        settled: true,
        settledAt: '2026-12-22T12:00:00.000Z',
        lastWrongAt: '2026-12-20T12:00:00.000Z',
      },
    ],
    processed: ['run-1'],
  };
  const incoming = {
    version: 1,
    entries: [
      { ...local.entries[0] },
    ],
    processed: ['run-2'],
  };
  const merged = mergeMistakeBooks(local, incoming);
  assert.equal(merged.book.entries.length, 1);
  assert.equal(merged.book.entries[0].settled, true);
  assert.equal(merged.book.entries[0].correctStreak, 2);
  assert.equal(merged.book.entries[0].wrongCount, 1);
  assert.deepEqual(merged.book.processed, ['run-1', 'run-2']);
});

test('Runde 21: AiPanel-Patch greift auch nach der Dayclear-Umbenennung', () => {
  const entry = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'AiPanel.jsx');
  const branded = read('src/components/AiPanel.jsx').replaceAll('Tagesklar', 'Dayclear');
  const out = entry.patch(branded);
  for (const marker of [
    'data-ai-budget',
    'data-ai-key-hint',
    'data-ai-key-missing',
    'data-ai-call-limit',
    'Verschlüsselt auf diesem Gerät gespeichert',
  ]) {
    assert.equal(out.includes(marker), true, `AiPanel markiert ${marker} auch im public-Branding`);
  }
});
