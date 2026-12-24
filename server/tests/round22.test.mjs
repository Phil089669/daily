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
const vault = await import('../../app/src/aiKeyVault.js');
const backup = await import('../../app/src/backupPublic.js');
const readiness = await import('../../app/src/readiness.js');
const { createPublicBrowserAiService } = await import('../../app/src/publicBrowserAi.js');
const { BROWSER_AI_STORAGE_KEY } = await import('../../src/lib/browserAi.js');
const { STORAGE_KEY, createEmptyState } = await import('../../src/data/store.js');
const { SETTINGS_KEY } = await import('../../src/data/settings.js');

const NOW = new Date(2026, 11, 24, 10, 0, 0);
const PASSWORD = 'Sicherung-Runde22!';
const AI_KEY = 'AIzaSyR22SecurityTestKey1234567890WXYZ';
const LEGACY_SECRET_KEY = 'dayclear.ai.vault-secret.v1';

const memory = (initial = {}) => {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
};

function createTestVault({ failClear = false } = {}) {
  let keyPromise = null;
  let clears = 0;
  const keyStore = {
    getKey(cryptoApi) {
      if (!keyPromise) {
        keyPromise = cryptoApi.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
          'encrypt',
          'decrypt',
        ]);
      }
      return keyPromise;
    },
    async clear() {
      clears += 1;
      if (failClear) throw new Error('blocked');
      keyPromise = null;
    },
  };
  return {
    vault: vault.createAiKeyVault({ keyStore }),
    get clears() {
      return clears;
    },
    hasKey() {
      return Boolean(keyPromise);
    },
  };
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

function seedAppState() {
  const state = createEmptyState(NOW);
  state.meta.onboardingDone = true;
  state.tasks = [
    { id: 't1', title: 'Mathe üben', done: false, dueDate: '2026-12-24', priority: 'normal', repeat: 'none' },
  ];
  state.learning.subjects = [{ id: 'math', name: 'Mathematik' }];
  return state;
}

function seedAppStorage(state = seedAppState()) {
  return memory({
    [STORAGE_KEY]: JSON.stringify(state),
    [SETTINGS_KEY]: JSON.stringify({ reminders: { enabled: true, taskTime: '08:15' } }),
    'dayclear.appearance.v1': JSON.stringify({ theme: 'light', reduceMotion: false, highContrast: false }),
  });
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dayclear-r22-sync-'));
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

function storageDump(storage) {
  return JSON.stringify([...storage.map.entries()]);
}

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

// ---------------------------------------------------------------------------
// 1. KI-Schlüssel bleibt aus allen geprüften Oberflächen heraus
// ---------------------------------------------------------------------------

test('R22: KI-Schlüssel steht nicht im Klartext in Speicher, State, Sicherung, Sync, Protokollen, Adressen oder Fehlermeldungen', async (t) => {
  const storage = seedAppStorage();
  storage.setItem(LEGACY_SECRET_KEY, AI_KEY);
  storage.setItem('dayclear.demo.ai.vault-secret.v1', AI_KEY);
  const testVault = createTestVault();
  const logs = [];
  const originalConsole = {};
  for (const method of ['log', 'info', 'warn', 'error', 'debug']) {
    originalConsole[method] = console[method];
    console[method] = (...args) => logs.push(args.map((value) => String(value)).join(' '));
  }
  t.after(() => {
    for (const method of ['log', 'info', 'warn', 'error', 'debug']) console[method] = originalConsole[method];
  });

  let mode = 'ok';
  const calls = [];
  const service = createPublicBrowserAiService({
    storage,
    vault: testVault.vault,
    now: () => NOW,
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), headers: init.headers || {}, body: String(init.body || '') });
      if (mode === 'network') throw new Error('Netzwerkfehler mit Schlüssel ' + AI_KEY);
      if (mode === 'invalid') return fakeGemini('', { status: 400 });
      return fakeGemini('{"tasks":[{"title":"Mathe lernen"}]}');
    },
  });

  // Loading removes old vault secret keys from earlier builds.
  const initial = await service.getState();
  assert.equal(initial.settings.hasKey, false);
  assert.equal(storage.getItem(LEGACY_SECRET_KEY), null, 'Alter Vault-Schlüssel wird beim Laden entfernt');
  assert.equal(storage.getItem('dayclear.demo.ai.vault-secret.v1'), null);

  const saved = await service.updateSettings({ provider: 'gemini', model: '', baseUrl: '', key: AI_KEY });
  assert.equal(saved.settings.hasKey, true);
  assert.equal(saved.settings.keyLast4, 'WXYZ');
  assert.equal(saved.settings.keyHint, '…WXYZ');
  assert.equal(JSON.stringify(saved).includes(AI_KEY), false, 'State enthält nie den vollen Schlüssel');
  assert.equal(JSON.stringify(saved).includes('enc:v1.'), false, 'State enthält nicht einmal den Behälter');

  const record = JSON.parse(storage.getItem(BROWSER_AI_STORAGE_KEY));
  assert.equal(record.keys.gemini.startsWith('enc:v1.'), true);
  assert.equal(record.keys.gemini.includes(AI_KEY), false);
  assert.equal(storageDump(storage).includes(AI_KEY), false, 'Kein Klartext in localStorage');

  const result = await service.generate({ kind: 'tasks', text: 'Mathe lernen' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].headers['x-goog-api-key'], AI_KEY, 'Schlüssel geht nur direkt an den Anbieter');
  assert.equal(calls[0].url.includes(AI_KEY), false, 'Schlüssel steht nicht in der Adresse');
  assert.equal(calls[0].body.includes(AI_KEY), false, 'Schlüssel steht nicht im Anfrage-Text');
  assert.equal(JSON.stringify(result).includes(AI_KEY), false);
  assert.equal(storageDump(storage).includes(AI_KEY), false);

  // Provider error and a thrown network error must not leak the key.
  mode = 'invalid';
  let invalidFailure;
  try {
    await service.testConnection({ provider: 'gemini', model: '', baseUrl: '', key: '' });
  } catch (error) {
    invalidFailure = error;
  }
  assert.ok(invalidFailure);
  assert.equal(invalidFailure.code, 'invalid_key');
  assert.equal(invalidFailure.message.includes(AI_KEY), false);
  assert.equal(JSON.stringify(invalidFailure.extra || {}).includes(AI_KEY), false);

  mode = 'network';
  let networkFailure;
  try {
    await service.generate({ kind: 'tasks', text: 'Mathe lernen' });
  } catch (error) {
    networkFailure = error;
  }
  assert.ok(networkFailure);
  assert.equal(networkFailure.message.includes(AI_KEY), false);
  assert.equal(JSON.stringify(networkFailure.extra || {}).includes(AI_KEY), false);

  const errorsText = [invalidFailure, networkFailure]
    .map((error) => `${error.name}: ${error.message} ${JSON.stringify(error.extra || {})}`)
    .join('\n');
  assert.equal(errorsText.includes(AI_KEY), false, 'Fehlermeldungen verraten den Schlüssel nicht');
  assert.equal(logs.join('\n').includes(AI_KEY), false, 'Protokollausgaben verraten den Schlüssel nicht');
  assert.equal(calls.every((call) => !call.url.includes(AI_KEY)), true);

  // Backups (plain and encrypted) never include the key or its envelope.
  // The test storage also carries a hostile plaintext settings field; the
  // public backup whitelist must drop it.
  const state = seedAppState();
  const backupStorage = memory({
    ...Object.fromEntries(storage.map.entries()),
    [STORAGE_KEY]: JSON.stringify(state),
    [SETTINGS_KEY]: JSON.stringify({ reminders: { enabled: true }, apiKey: AI_KEY, key: AI_KEY }),
  });
  const plainBackup = backup.buildPublicBackup({ storage: backupStorage, now: NOW });
  const plainText = JSON.stringify(plainBackup);
  assert.equal(plainText.includes(AI_KEY), false, 'Klartext-Sicherung ohne Schlüssel');
  assert.equal(plainText.includes('enc:v1.'), false, 'Klartext-Sicherung ohne Behälter');
  assert.equal(plainBackup.includesCredentials, false);

  const encrypted = await backup.encryptPublicBackup({ storage: backupStorage, now: NOW, password: PASSWORD, iterations: 10000 });
  const envelopeText = JSON.stringify(encrypted);
  assert.equal(envelopeText.includes(AI_KEY), false, 'Verschlüsselte Sicherung ohne Schlüssel');
  assert.equal(envelopeText.includes('enc:v1.'), false);
  assert.equal(encrypted.envelopeText.includes('Mathe üben'), false);
  const decrypted = await backup.decryptPublicBackup(encrypted.envelopeText, PASSWORD, { storage: backupStorage, now: NOW });
  assert.equal(decrypted.ok, true);
  const restoredText = JSON.stringify(decrypted.backup);
  assert.equal(restoredText.includes(AI_KEY), false, 'Entschlüsselte Sicherung ohne Schlüssel');
  assert.equal(restoredText.includes('enc:v1.'), false);
  assert.equal(storageDump(backupStorage).includes('enc:v1.'), true, 'Nur der KI-Speicher selbst hält den Behälter');
  assert.equal(storageDump(backupStorage).includes(AI_KEY), true, 'Nur das absichtlich verseuchte Test-Setting enthält den Klartext');

  // Sync codes are built from the app state and never include browser AI keys.
  const sync = await loadPatchedDeviceSync(t);
  const syncState = seedAppState();
  syncState.settings = { apiKey: AI_KEY, aiKey: AI_KEY };
  syncState.meta.browserAiKey = AI_KEY;
  const code = await sync.buildSyncCode(syncState, { mode: 'full', now: NOW, preferCompress: false });
  assert.equal(code.ok, true);
  assert.equal(code.text.includes(AI_KEY), false, 'Sync-Code ohne Schlüssel');
  assert.equal(code.text.includes('enc:v1.'), false, 'Sync-Code ohne Behälter');
  const decoded = await sync.decodeSyncText(code.text);
  assert.equal(JSON.stringify(decoded).includes(AI_KEY), false);
  assert.equal(JSON.stringify(decoded).includes('enc:v1.'), false);

  assert.equal(storageDump(storage).includes(AI_KEY), false, 'Am Ende weiterhin kein Klartext im Speicher');
  assert.equal(logs.join('\n').includes(AI_KEY), false, 'Auch am Ende keine Protokollspur');
});

// ---------------------------------------------------------------------------
// 2. „Schlüssel löschen“ entfernt Klartext, Behälter, Altlasten und Geräteschlüssel
// ---------------------------------------------------------------------------

test('R22: Schlüssel löschen entfernt Behälter, alten Vault-Schlüssel und Geräteschlüssel restlos', async () => {
  const storage = memory();
  const testVault = createTestVault();
  let fetches = 0;
  const service = createPublicBrowserAiService({
    storage,
    vault: testVault.vault,
    now: () => NOW,
    fetchImpl: async () => {
      fetches += 1;
      return fakeGemini('{"tasks":[{"title":"Mathe lernen"}]}');
    },
  });

  await service.updateSettings({ provider: 'gemini', model: '', baseUrl: '', key: AI_KEY });
  assert.equal(storage.getItem(BROWSER_AI_STORAGE_KEY).includes('enc:v1.'), true);
  assert.equal(testVault.hasKey(), true);
  storage.setItem(LEGACY_SECRET_KEY, 'alter-geheimer-rest');
  storage.setItem('dayclear.demo.ai.vault-secret.v1', 'alter-demo-rest');

  const removed = await service.removeKey({ provider: 'gemini' });
  assert.equal(removed.settings.hasKey, false);
  assert.equal(removed.settings.keyLast4, '');
  assert.equal(removed.vaultCleared, true);
  assert.equal(removed.remainingKeyCount, 0);
  assert.equal(removed.removedFrom, 'gemini');
  assert.equal(testVault.clears, 1, 'Geräteschlüssel wird gelöscht');
  assert.equal(testVault.hasKey(), false);
  const afterRemove = storage.getItem(BROWSER_AI_STORAGE_KEY);
  assert.equal(afterRemove.includes(AI_KEY), false);
  assert.equal(afterRemove.includes('enc:v1.'), false, 'Kein verschlüsselter Behälter mehr');
  assert.deepEqual(JSON.parse(afterRemove).keys, {});
  assert.equal(storage.getItem(LEGACY_SECRET_KEY), null, 'Alter Vault-Schlüssel ist weg');
  assert.equal(storage.getItem('dayclear.demo.ai.vault-secret.v1'), null);
  assert.equal(storageDump(storage).includes('alter-geheimer-rest'), false);
  assert.equal(JSON.stringify(removed).includes(AI_KEY), false);

  // A fresh page load finds no key and sends nothing.
  const reloaded = createPublicBrowserAiService({
    storage,
    vault: testVault.vault,
    now: () => NOW,
    fetchImpl: async () => {
      fetches += 1;
      return fakeGemini('{}');
    },
  });
  const stateAfterReload = await reloaded.getState();
  assert.equal(stateAfterReload.settings.hasKey, false);
  await assert.rejects(
    () => reloaded.generate({ kind: 'tasks', text: 'Mathe lernen' }),
    (error) => error.code === 'missing_key',
  );
  assert.equal(fetches, 0, 'Ohne Schlüssel geht keine Anfrage an den Anbieter');

  // If the vault cannot delete its key, the button reports the failure honestly.
  const failing = createTestVault({ failClear: true });
  const failStorage = memory();
  const failService = createPublicBrowserAiService({
    storage: failStorage,
    vault: failing.vault,
    now: () => NOW,
    fetchImpl: async () => fakeGemini('{}'),
  });
  await failService.updateSettings({ provider: 'gemini', model: '', baseUrl: '', key: AI_KEY });
  await assert.rejects(
    () => failService.removeKey({ provider: 'gemini' }),
    (error) =>
      error.code === 'vault_clear_failed' &&
      error.message.includes('Geräteschlüssel') &&
      error.message.includes(AI_KEY) === false &&
      JSON.stringify(error.extra || {}).includes(AI_KEY) === false,
  );
  const failState = await failService.getState();
  assert.equal(failState.settings.hasKey, true, 'Bei fehlgeschlagenem Vault-Löschen bleibt der Schlüssel gespeichert');
  assert.equal(failStorage.getItem(BROWSER_AI_STORAGE_KEY).includes('enc:v1.'), true, 'Der Behälter bleibt für einen neuen Versuch erhalten');
  assert.equal(storageDump(failStorage).includes(AI_KEY), false, 'Auch im Fehlerfall kein Klartext');
});

// ---------------------------------------------------------------------------
// 3. Knopf, Vault-Clear und Ehrlichkeits-Labels
// ---------------------------------------------------------------------------

test('R22: Knopf „Schlüssel löschen“ ist gepatcht, Vault-Clear verhält sich ohne IndexedDB sauber', async () => {
  const entries = PUBLIC_VIEW_PATCHES.filter((entry) => entry.file.endsWith('/AiPanel.jsx'));
  assert.equal(entries.length, 1, 'Genau ein Target-Eintrag für AiPanel.jsx');
  const source = read('src/components/AiPanel.jsx');
  const patched = entries[0].patch(source);
  assert.equal(entries[0].applied(patched), true);
  for (const marker of ['data-ai-key-remove', 'Schlüssel löschen', 'vaultCleared', 'Geräteschlüssel']) {
    assert.equal(patched.includes(marker), true, `AiPanel markiert ${marker}`);
  }
  const branded = source.replaceAll('Tagesklar', 'Dayclear');
  const patchedBranded = entries[0].patch(branded);
  assert.equal(entries[0].applied(patchedBranded), true, 'Patch greift auch nach der Umbenennung');

  const defaultVault = vault.createAiKeyVault();
  const result = await defaultVault.clearVault();
  assert.equal(result.ok, true, 'Ohne IndexedDB gibt es keinen Geräteschlüssel zu löschen');
  assert.equal(result.skipped, true);
  assert.equal(vault.AI_LEGACY_VAULT_SECRET_KEYS.includes(LEGACY_SECRET_KEY), true);
});

test('R22: Ehrlichkeits-Hinweise für Schätzungen, Rundungen und Vorschläge sind sichtbar', () => {
  assert.match(readiness.READINESS_METHOD_NOTE, /Schätzwert/);
  assert.match(readiness.READINESS_METHOD_NOTE, /gerundet/);
  assert.match(readiness.READINESS_METHOD_NOTE, /keine Vorhersage/);

  const emptyReport = readiness.buildReadinessReport(createEmptyState(NOW), '2026-12-24');
  assert.equal(emptyReport.overall.status, 'insufficient');
  assert.equal(emptyReport.overall.score, null, 'Ohne echte Daten keine erfundene Zahl');

  const checks = [
    ['app/src/StudyReadiness.jsx', ['Gerundete Schätzwerte', 'Vorschlag: Was jetzt am meisten bringt', 'Vorschlag aus deinen Markierungen und Ergebnissen', 'Schätzwert, gerundet']],
    ['app/src/PrintSheet.jsx', ['% gerundet']],
    ['app/src/StudyPlanView.jsx', ['Prozente gerundet', 'Prozent gerundet', 'Schätzwert aus deinen Ergebnissen']],
    ['app/src/FinalExamView.jsx', ['Prozente gerundet', 'Prozent gerundet', '% (gerundet)']],
    ['app/src/SubjectTopics.jsx', ['% (gerundet)', 'Prozent gerundet']],
    ['app/src/ClosureView.jsx', ['Tagesziel · gerundet', 'Prozent (gerundet)']],
    ['app/src/GradesView.jsx', ['Gewichteter Schnitt (gerundet)', 'auf zwei Nachkommastellen gerundet']],
    ['app/src/ExamSimulation.jsx', ['Punkte in Prozent (gerundet)', 'Alle Prozentwerte sind gerundet', '% (gerundet)', '· {entry.percent} % (gerundet)', '({practiceTopic.percent} % gerundet)']],
    ['app/src/ExamMode.jsx', ['Schnitt {averagePercent} % (gerundet)', 'Prozentwerte und Schnitt sind gerundet']],
    ['app/src/PublicMockExam.jsx', ['% (gerundet)', 'Prozentwerte sind gerundet']],
    ['app/src/TopicWeeklySummary.jsx', ['Prozentwerte sind gerundet', 'Prozent (gerundet)']],
    ['app/src/ExamDay.jsx', ['gerundeter Schätzwert']],
  ];
  for (const [file, markers] of checks) {
    const content = read(file);
    for (const marker of markers) assert.equal(content.includes(marker), true, `${file} enthält „${marker}“`);
  }

  const trainer = applyAllPatches('LearnTrainer.jsx');
  assert.equal(trainer.includes('Prozentwerte sind gerundet.'), true);
  const progress = applyAllPatches('LearnProgress.jsx');
  assert.equal(progress.includes('Prozentwerte sind gerundet.'), true);
  const panel = applyAllPatches('AiPanel.jsx');
  assert.equal(panel.includes('(geschätzt)'), true);
});

// ---------------------------------------------------------------------------
// 4. Fertige Builds und Quellen enthalten keine Schlüssel oder Geheimnisse
// ---------------------------------------------------------------------------

const SECRET_PATTERNS = [
  ['Google-API-Schlüssel', /AIza[0-9A-Za-z_-]{20,}/g],
  ['OpenAI-Schlüssel', /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}/g],
  ['GitHub-Token', /\bghp_[A-Za-z0-9]{30,}/g],
  ['Slack-Token', /\bxox[baprs]-[A-Za-z0-9-]{10,}/g],
  ['AWS-Zugangsschlüssel', /\bAKIA[0-9A-Z]{16}\b/g],
  ['Privater Schlüssel', /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
];

function scanForSecrets(files) {
  const hits = [];
  for (const file of files) {
    let content;
    try {
      content = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    if (content.includes('\0')) continue;
    for (const [name, pattern] of SECRET_PATTERNS) {
      pattern.lastIndex = 0;
      const match = pattern.exec(content);
      if (match) hits.push({ file: path.relative(root, file).replaceAll('\\', '/'), name, sample: match[0].slice(0, 12) + '…' });
    }
  }
  return hits;
}

test('R22: Quellen und fertige Builds enthalten keine Schlüssel oder Geheimnisse', (t) => {
  const sourceFiles = [
    ...walkFiles(path.join(root, 'src')),
    ...walkFiles(path.join(root, 'app/src')),
    ...walkFiles(path.join(root, 'public')),
    path.join(root, 'app/publicViewPatch.js'),
    path.join(root, 'app/vite.config.js'),
  ];
  const sourceHits = scanForSecrets(sourceFiles);
  assert.deepEqual(sourceHits, [], 'Keine Schlüssel oder Geheimnisse in den Quellen');

  const buildFiles = walkFiles(path.join(root, 'dist'));
  if (!buildFiles.length) {
    t.diagnostic('dist/ fehlt in diesem Lauf (npm test vor den Builds); Quellen wurden geprüft.');
    return;
  }
  const buildHits = scanForSecrets(buildFiles);
  assert.deepEqual(buildHits, [], 'Keine Schlüssel oder Geheimnisse im fertigen Build');
  t.diagnostic(`${buildFiles.length} Dateien in dist/ ohne Schlüssel oder Geheimnisse geprüft.`);
});
