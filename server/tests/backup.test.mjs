import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { createAppServer } from '../app.mjs';
import {
  SETTINGS_KEY,
  loadDesign,
  loadReminders,
} from '../../src/data/settings.js';
import { STORAGE_KEY, createEmptyState, loadState } from '../../src/data/store.js';
import {
  TIMER_STORAGE_KEY,
  applyBackupLocal,
  backupCredentialKinds,
  backupFileName,
  buildBackup,
  describeBackup,
  validateBackup,
} from '../../src/lib/backup.js';

class MemoryStorage {
  constructor(initial = {}) {
    this.map = new Map(Object.entries(initial));
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    this.map.set(key, String(value));
  }
  removeItem(key) {
    this.map.delete(key);
  }
}

function seedStorage() {
  const state = createEmptyState(new Date('2026-12-22T10:00:00.000Z'));
  state.meta.ownerName = 'Phil';
  state.tasks.push({
    id: 't1',
    title: 'Mathe üben',
    subject: 'Mathematik',
    dueDate: '2026-12-23',
    priority: 'high',
    repeat: 'none',
    done: false,
  });
  state.events.push({
    id: 'e1',
    title: 'Arzt',
    date: '2026-12-23',
    start: '10:00',
    end: '11:00',
    source: 'local',
  });
  state.projects.push({ id: 'p1', title: 'Projekt', status: 'Läuft' });
  state.learning.subjects.push({ id: 's1', name: 'Mathematik' });
  state.learning.cards.push({
    id: 'c1',
    front: 'Frage',
    back: 'Antwort',
    box: 1,
    dueDate: '2026-12-23',
  });
  state.trading.trades.push({
    id: 'tr1',
    market: 'future',
    direction: 'long',
    symbol: 'ES',
    entry: 100,
    exit: 110,
    size: 1,
    date: '2026-12-22',
  });
  const settings = {
    design: 'perle',
    designVersion: 2,
    reminders: {
      enabled: true,
      eventsEnabled: true,
      eventLeadMinutes: 30,
      tasksEnabled: true,
      taskTime: '08:30',
      learnEnabled: false,
      learnTime: '18:00',
      quietEnabled: true,
      quietStart: '21:30',
      quietEnd: '06:30',
    },
  };
  return new MemoryStorage({
    [STORAGE_KEY]: JSON.stringify(state),
    [SETTINGS_KEY]: JSON.stringify(settings),
    'tagesklar.reminders.v1': JSON.stringify(['task|2026-12-22']),
    [TIMER_STORAGE_KEY]: JSON.stringify({ subjectId: 's1', seconds: 300 }),
  });
}

const fakeAccess = {
  sources: {
    version: 1,
    calendar: { url: 'https://example.test/private.ics', name: 'Schule' },
    webuntis: {
      school: 'testschule',
      server: 'wolke.webuntis.com',
      username: 'schueler',
      password: 'pw-geheim',
    },
  },
  ai: {
    version: 1,
    provider: 'gemini',
    keys: { gemini: 'AI-GEHEIM' },
    usage: { '2026-12': { costUsd: 0.12, requests: 2 } },
  },
  kraken: {
    version: 1,
    spot: { apiKey: 'SPOT-KEY', privateKey: 'SPOT-SECRET' },
    futures: { apiKey: 'FUT-KEY', apiSecret: 'FUT-SECRET' },
  },
};

const learnFiles = [
  {
    id: `${'a'.repeat(24)}.pdf`,
    dataBase64: Buffer.from('%PDF-1.4 Test').toString('base64'),
  },
];

test('backup without credentials restores all browser data and settings', () => {
  const storage = seedStorage();
  const now = new Date(2026, 11, 23, 1, 5, 0);
  const backup = buildBackup({
    includeCredentials: false,
    access: fakeAccess,
    learnFiles,
    storage,
    now,
  });
  assert.equal(backup.app, 'tagesklar');
  assert.equal(backup.kind, 'backup');
  assert.equal(backup.version, 1);
  assert.equal(backup.includesCredentials, false);
  assert.equal(backup.server.accessIncluded, false);
  assert.equal(backup.server.access, null);
  assert.equal(backup.server.filesIncluded, true);
  assert.equal(backup.server.learnFiles.length, 1);
  // No access data in the file when access was not selected.
  assert.equal(JSON.stringify(backup).includes('AI-GEHEIM'), false);
  assert.equal(JSON.stringify(backup).includes('pw-geheim'), false);

  const info = describeBackup(backup);
  assert.equal(info.includesCredentials, false);
  assert.deepEqual(info.credentialKinds, []);
  assert.equal(info.filesIncluded, true);
  assert.equal(info.counts.tasks, 1);
  assert.equal(info.counts.events, 1);
  assert.equal(info.counts.projects, 1);
  assert.equal(info.counts.subjects, 1);
  assert.equal(info.counts.cards, 1);
  assert.equal(info.counts.trades, 1);
  assert.equal(info.counts.learnFiles, 1);
  assert.equal(info.counts.design, 'Perle');
  assert.equal(info.exportedLabel, '23.12.2026, 01:05');
  assert.equal(
    backupFileName({ includeCredentials: false, now }),
    'tagesklar-sicherung-2026-12-23-0105-ohne-zugaenge.json',
  );
  assert.equal(
    backupFileName({ includeCredentials: true, now }),
    'tagesklar-sicherung-2026-12-23-0105-mit-zugaengen.json',
  );

  // Restore into a different storage: all content and settings come back.
  const target = new MemoryStorage();
  applyBackupLocal(JSON.parse(JSON.stringify(backup)), target);
  const restoredState = JSON.parse(target.getItem(STORAGE_KEY));
  assert.equal(restoredState.tasks[0].title, 'Mathe üben');
  assert.equal(restoredState.events[0].title, 'Arzt');
  assert.equal(restoredState.projects[0].title, 'Projekt');
  assert.equal(restoredState.learning.subjects[0].name, 'Mathematik');
  assert.equal(restoredState.trading.trades[0].id, 'tr1');
  const restoredSettings = JSON.parse(target.getItem(SETTINGS_KEY));
  assert.equal(restoredSettings.design, 'perle');
  assert.equal(restoredSettings.designVersion, 2);
  assert.equal(restoredSettings.reminders.eventLeadMinutes, 30);
  assert.equal(restoredSettings.reminders.taskTime, '08:30');
  assert.equal(restoredSettings.reminders.learnEnabled, false);
  assert.equal(restoredSettings.reminders.quietStart, '21:30');
  assert.deepEqual(JSON.parse(target.getItem('tagesklar.reminders.v1')), ['task|2026-12-22']);
  assert.deepEqual(JSON.parse(target.getItem(TIMER_STORAGE_KEY)), {
    subjectId: 's1',
    seconds: 300,
  });
});

test('backup with credentials includes access data separately from browser data', () => {
  const storage = seedStorage();
  const backup = buildBackup({
    includeCredentials: true,
    access: fakeAccess,
    learnFiles,
    storage,
    now: new Date('2026-12-22T10:00:00.000Z'),
  });
  assert.equal(backup.includesCredentials, true);
  assert.equal(backup.server.accessIncluded, true);
  assert.equal(backup.server.access.sources.webuntis.password, 'pw-geheim');
  assert.equal(backup.server.access.ai.keys.gemini, 'AI-GEHEIM');
  assert.equal(backup.server.access.kraken.spot.privateKey, 'SPOT-SECRET');

  const info = describeBackup(backup);
  assert.equal(info.includesCredentials, true);
  assert.deepEqual(info.credentialKinds, [
    'ICS-Kalenderadresse',
    'WebUntis-Zugang',
    'KI-Schlüssel',
    'Kraken Spot (nur Lesen)',
    'Kraken Futures (nur Lesen)',
  ]);

  // Building through server access without interface object normalises to nulls.
  const emptyAccess = buildBackup({
    includeCredentials: true,
    access: {},
    storage,
    now: new Date('2026-12-22T10:00:00.000Z'),
  });
  assert.equal(emptyAccess.server.accessIncluded, true);
  assert.equal(emptyAccess.includesCredentials, false);
  assert.deepEqual(emptyAccess.server.access, { sources: null, ai: null, kraken: null });
  assert.deepEqual(backupCredentialKinds(emptyAccess.server.access), []);
  const emptyInfo = describeBackup(emptyAccess);
  assert.equal(emptyInfo.accessIncluded, true);
  assert.equal(emptyInfo.includesCredentials, false);
  assert.deepEqual(emptyInfo.credentialKinds, []);

  // Restoring only writes browser data to localStorage — never the secrets.
  const target = new MemoryStorage();
  applyBackupLocal(backup, target);
  for (const value of target.map.values()) {
    assert.equal(value.includes('AI-GEHEIM'), false);
    assert.equal(value.includes('pw-geheim'), false);
    assert.equal(value.includes('SPOT-SECRET'), false);
  }
});

test('backup restores without timer and validates broken files clearly', () => {
  const storage = seedStorage();
  storage.removeItem(TIMER_STORAGE_KEY);
  const backup = buildBackup({ storage, now: new Date('2026-12-22T10:00:00.000Z') });
  assert.equal(backup.data.timer, null);
  const target = seedStorage();
  applyBackupLocal(backup, target);
  assert.equal(target.getItem(TIMER_STORAGE_KEY), null);

  assert.throws(() => validateBackup('kein json'), /keine gültige Tagesklar-Sicherung/);
  assert.throws(() => validateBackup({ app: 'tagesklar', kind: 'backup', version: 1, data: {} }), /keine gültigen Tagesklar-Daten/);
  assert.throws(() => validateBackup({ app: 'andere', kind: 'backup', version: 1 }), /keine Tagesklar-Sicherung/);
  assert.throws(
    () => validateBackup({ app: 'tagesklar', kind: 'backup', version: 99, data: backup.data }),
    /neueren Version/,
  );

  // Legacy/minimal settings are normalised; invalid reminder values fall back.
  const repaired = validateBackup({
    app: 'tagesklar',
    kind: 'backup',
    version: 1,
    exportedAt: '',
    data: {
      store: createEmptyState(new Date('2026-12-22T10:00:00.000Z')),
      settings: { design: 'unbekannt', reminders: { taskTime: '99:99' } },
    },
  });
  assert.equal(repaired.data.settings.design, 'silber');
  assert.equal(repaired.data.settings.reminders.taskTime, '09:00');
  assert.equal(repaired.includesCredentials, false);
  assert.equal(repaired.server.filesIncluded, true);
  assert.deepEqual(repaired.server.learnFiles, []);

  const brokenStorage = {
    setItem() {
      throw new Error('QuotaExceeded');
    },
    removeItem() {},
  };
  assert.throws(() => applyBackupLocal(backup, brokenStorage), /nicht gespeichert werden/);
});

test('server backup routes export and restore access data and learning files', async () => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tagesklar-backup-test-'));
  const dataDir = path.join(tmpRoot, 'data');
  const learnDir = path.join(dataDir, 'learn', 'files');
  await fs.mkdir(learnDir, { recursive: true });
  await fs.writeFile(
    path.join(dataDir, 'sources.json'),
    JSON.stringify(fakeAccess.sources),
  );
  await fs.writeFile(path.join(dataDir, 'ai.json'), JSON.stringify(fakeAccess.ai));
  await fs.writeFile(path.join(dataDir, 'kraken.json'), JSON.stringify(fakeAccess.kraken));
  const pngId = `${'b'.repeat(24)}.png`;
  const pngBytes = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  await fs.writeFile(path.join(learnDir, pngId), pngBytes);
  await fs.writeFile(path.join(learnDir, 'not-a-valid-name.txt'), 'ignore me');

  const server = createAppServer({ dataDir, distDir: tmpRoot, apiOnly: true });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const post = (pathname, body, headers = {}) =>
    fetch(`${base}${pathname}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  const rawRequest = ({ method = 'POST', path: requestPath, headers = {}, body = '' }) =>
    new Promise((resolve, reject) => {
      const req = http.request(
        {
          host: '127.0.0.1',
          port,
          method,
          path: requestPath,
          headers: {
            ...(body
              ? {
                  'Content-Type': 'application/json',
                  'Content-Length': Buffer.byteLength(body),
                }
              : {}),
            ...headers,
          },
        },
        (res) => {
          const chunks = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('end', () => {
            resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') });
          });
        },
      );
      req.on('error', reject);
      req.end(body);
    });

  try {
    // Without access: no credentials, learning files still included.
    let response = await post('/api/backup/server/export', { includeAccess: false });
    assert.equal(response.status, 200);
    let data = await response.json();
    assert.equal(data.ok, true);
    assert.equal(data.access, null);
    assert.equal(data.learnFiles.length, 1);
    assert.equal(data.learnFiles[0].id, pngId);
    assert.equal(data.learnFiles[0].dataBase64, pngBytes.toString('base64'));

    // With access: raw access files are included.
    response = await post('/api/backup/server/export', { includeAccess: true });
    data = await response.json();
    assert.equal(data.access.sources.webuntis.password, 'pw-geheim');
    assert.equal(data.access.ai.keys.gemini, 'AI-GEHEIM');
    assert.equal(data.access.kraken.spot.privateKey, 'SPOT-SECRET');

    // Export is POST-only and rejects foreign origins.
    response = await fetch(`${base}/api/backup/server/export`);
    assert.equal(response.status, 404);
    response = await post(
      '/api/backup/server/export',
      { includeAccess: true },
      { Origin: 'https://evil.example' },
    );
    assert.equal(response.status, 403);
    data = await response.json();
    assert.equal(data.error, 'Diese Anfrage kommt von einer fremden Seite und wurde abgelehnt.');

    // DNS rebinding: a foreign host name that resolves to 127.0.0.1 must not get secrets,
    // even when Host and Origin match each other. Localhost and 127.0.0.1 stay allowed.
    let raw = await rawRequest({
      path: '/api/backup/server/export',
      headers: {
        Host: `evil.example:${port}`,
        Origin: `http://evil.example:${port}`,
      },
      body: JSON.stringify({ includeAccess: true }),
    });
    assert.equal(raw.status, 403);
    assert.equal(raw.text.includes('AI-GEHEIM'), false);
    assert.equal(raw.text.includes('pw-geheim'), false);
    assert.equal(raw.text.includes('SPOT-SECRET'), false);
    raw = await rawRequest({
      method: 'GET',
      path: '/api/trading/kraken',
      headers: { Host: `evil.example:${port}` },
    });
    assert.equal(raw.status, 403);
    raw = await rawRequest({
      path: '/api/backup/server/export',
      headers: {
        Host: `localhost:${port}`,
        Origin: `http://localhost:${port}`,
      },
      body: JSON.stringify({ includeAccess: true }),
    });
    assert.equal(raw.status, 200);
    assert.equal(JSON.parse(raw.text).access.ai.keys.gemini, 'AI-GEHEIM');

    // Invalid file data is rejected before existing credentials or files change.
    response = await post('/api/backup/server/restore', {
      access: { sources: { calendar: { url: 'https://changed.test/x.ics' } }, ai: null, kraken: null },
      learnFiles: [{ id: '../evil.png', dataBase64: pngBytes.toString('base64') }],
    });
    assert.equal(response.status, 400);
    response = await post('/api/backup/server/restore', {
      access: { sources: { calendar: { url: 'https://changed.test/x.ics' } }, ai: null, kraken: null },
      learnFiles: [{ id: `${'c'.repeat(24)}.png`, dataBase64: pngBytes.toString('base64') }],
    });
    assert.equal(response.status, 200);
    data = await response.json();
    assert.equal(data.accessRestored, true);
    assert.equal(data.filesRestored, 1);

    // Access was replaced (ai/kraken removed), files replaced too.
    const sources = JSON.parse(await fs.readFile(path.join(dataDir, 'sources.json'), 'utf8'));
    assert.equal(sources.calendar.url, 'https://changed.test/x.ics');
    await assert.rejects(fs.access(path.join(dataDir, 'ai.json')));
    await assert.rejects(fs.access(path.join(dataDir, 'kraken.json')));
    const filesAfter = (await fs.readdir(learnDir)).filter((name) => name.endsWith('.png'));
    assert.deepEqual(filesAfter, [`${'c'.repeat(24)}.png`]);

    // Restoring files only leaves the current credentials untouched.
    response = await post('/api/backup/server/restore', { learnFiles: [] });
    assert.equal(response.status, 200);
    data = await response.json();
    assert.equal(data.accessRestored, false);
    assert.equal(data.filesRestored, 0);
    assert.deepEqual(
      (await fs.readdir(learnDir)).filter((name) => name.endsWith('.png')),
      [],
    );
    assert.ok(await fs.readFile(path.join(dataDir, 'sources.json'), 'utf8'));

    // Empty restore request is a clear German error.
    response = await post('/api/backup/server/restore', {});
    assert.equal(response.status, 400);
    data = await response.json();
    assert.match(data.error, /keine Server-Daten/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(tmpRoot, { recursive: true, force: true });
  }
});

test('restored browser data also loads in the app store and settings modules', () => {
  // A backup exported here round-trips through the same localStorage keys the app reads.
  const storage = seedStorage();
  const backup = buildBackup({ storage, now: new Date('2026-12-22T10:00:00.000Z') });
  const previousWindow = globalThis.window;
  try {
    globalThis.window = { localStorage: storage };
    const before = loadDesign();
    assert.equal(before, 'perle');
    assert.equal(loadReminders().learnEnabled, false);
    // Wipe keys and restore via applyBackupLocal.
    for (const key of Object.keys(Object.fromEntries(storage.map))) storage.removeItem(key);
    applyBackupLocal(backup, storage);
    globalThis.window = { localStorage: storage };
    assert.equal(loadDesign(), 'perle');
    assert.equal(loadReminders().taskTime, '08:30');
    const loaded = loadState();
    assert.equal(loaded.tasks[0].title, 'Mathe üben');
    assert.equal(loaded.trading.trades.length, 1);
    assert.equal(loaded.learning.cards[0].id, 'c1');
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
