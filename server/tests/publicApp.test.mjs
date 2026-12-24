import { readAppSource } from './appSource.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  cleanPublicFileName,
  containsSecretData,
  inspectJson,
  parsePublicJson,
  publicErrorMessage,
} from '../../src/lib/publicInput.js';
import {
  INTRO_STORAGE_KEY,
  PUBLIC_LEGACY_KEYS,
  buildStorageKeys,
  migrateDayclearStorage,
} from '../../src/lib/appVariant.js';
import { createEmptyState } from '../../src/data/sampleData.js';
import {
  COMMON_SUBJECTS,
  PUBLIC_GRADES,
  PUBLIC_GRADUATIONS,
  PUBLIC_SCHOOL_TYPES,
  PUBLIC_STATES,
  isPublicExamType,
  normalizePublicProfileFields,
  publicExamTitle,
  validatePublicExams,
  withPublicProfile,
} from '../../app/src/publicSetup.js';
import {
  LEGACY_MODULES,
  MODULE_CATALOG,
  ROLE_PRESETS,
  ROLES,
  formatModuleList,
  hasLearningModules,
  hasSchoolContent,
  moveModule,
  navOrder,
  normalizeModules,
  normalizeRole,
  resolveNavigation,
  resolvePublicAccess,
  rolePreset,
  toggleModule,
} from '../../app/src/modules.js';

test('Öffentliche App: alle Speicher-Schlüssel sind von der privaten App getrennt', () => {
  const privateKeys = buildStorageKeys('private');
  const publicKeys = buildStorageKeys('public');

  assert.equal(privateKeys.store, 'tagesklar.store.v1');
  assert.equal(privateKeys.settings, 'tagesklar.settings.v1');
  assert.equal(privateKeys.backupStatus, 'tagesklar.backup-status.v1');
  assert.equal(privateKeys.timer, 'tagesklar.timer.v1');
  assert.equal(privateKeys.reminderLog, 'tagesklar.reminders.v1');
  assert.equal(privateKeys.browserAi, 'tagesklar.ai.browser.v1');
  assert.equal(privateKeys.backupRestored, 'tagesklar.backup.restored');
  assert.equal(privateKeys.learnFilesDb, 'tagesklar-learn-files');
  assert.equal(privateKeys.backupApp, 'tagesklar');

  assert.equal(publicKeys.prefix, 'dayclear.');
  assert.equal(publicKeys.store, 'dayclear.store.v1');
  assert.equal(publicKeys.settings, 'dayclear.settings.v1');
  assert.equal(publicKeys.backupStatus, 'dayclear.backup-status.v1');
  assert.equal(publicKeys.timer, 'dayclear.timer.v1');
  assert.equal(publicKeys.reminderLog, 'dayclear.reminders.v1');
  assert.equal(publicKeys.browserAi, 'dayclear.ai.browser.v1');
  assert.equal(publicKeys.backupRestored, 'dayclear.backup.restored');
  assert.equal(publicKeys.learnFilesDb, 'dayclear.learn-files');
  const publicValues = [
    publicKeys.prefix,
    publicKeys.store,
    publicKeys.settings,
    publicKeys.backupStatus,
    publicKeys.timer,
    publicKeys.reminderLog,
    publicKeys.browserAi,
    publicKeys.backupRestored,
    publicKeys.learnFilesDb,
  ];
  for (const value of publicValues) {
    assert.ok(value.startsWith('dayclear.'), `${value} nutzt das öffentliche Präfix`);
  }
  assert.equal(publicKeys.backupApp, 'dayclear-public');
  const privateValues = new Set([
    privateKeys.store,
    privateKeys.settings,
    privateKeys.backupStatus,
    privateKeys.timer,
    privateKeys.reminderLog,
    privateKeys.browserAi,
    privateKeys.backupRestored,
    privateKeys.learnFilesDb,
    privateKeys.backupApp,
  ]);
  for (const value of publicValues) {
    assert.equal(privateValues.has(value), false, `${value} ist nicht privat belegt`);
  }
  assert.notEqual(privateKeys.backupApp, publicKeys.backupApp);
});

test('Öffentliche Einrichtung: Klasse 5 bis 13, optionale Angaben und Abschlussarten', () => {
  assert.deepEqual(PUBLIC_GRADES, ['5', '6', '7', '8', '9', '10', '11', '12', '13']);
  assert.equal(PUBLIC_STATES.length, 16);
  assert.ok(PUBLIC_STATES.includes('Nordrhein-Westfalen'));
  assert.ok(PUBLIC_SCHOOL_TYPES.includes('Gymnasium'));
  assert.ok(PUBLIC_SCHOOL_TYPES.includes('Realschule'));
  const graduationLabels = PUBLIC_GRADUATIONS.map((entry) => entry.label);
  assert.ok(graduationLabels.includes('Hauptschulabschluss'));
  assert.ok(graduationLabels.includes('Realschule'));
  assert.ok(graduationLabels.includes('Abitur'));
  assert.ok(COMMON_SUBJECTS.some((entry) => entry.name === 'Mathematik'));
  assert.ok(COMMON_SUBJECTS.length >= 12);

  assert.deepEqual(
    normalizePublicProfileFields({
      grade: '7',
      schoolState: 'Hessen',
      schoolType: 'Realschule',
      graduation: 'realschule',
    }),
    {
      grade: '7',
      schoolState: 'Hessen',
      schoolType: 'Realschule',
      graduation: 'realschule',
      examDay: { checklists: {}, closures: [] },
    },
  );
  assert.deepEqual(normalizePublicProfileFields({ grade: '4', graduation: 'phd' }), {
    grade: '',
    schoolState: '',
    schoolType: '',
    graduation: '',
    examDay: { checklists: {}, closures: [] },
  });
});

test('Öffentliche Einrichtung: Prüfungszeilen werden geprüft und Titel einheitlich gebildet', () => {
  const today = '2026-12-23';
  assert.equal(validatePublicExams([], today), '');
  assert.equal(validatePublicExams([{ subject: '', date: '' }], today), '');
  assert.equal(validatePublicExams([{ subject: 'Mathematik', date: '2027-01-12' }], today), '');
  assert.match(validatePublicExams([{ subject: '', date: '2027-01-12' }], today), /Fach/);
  assert.match(
    validatePublicExams([{ subject: 'Mathematik', date: '2027-02-30' }], today),
    /gültiges Datum/,
  );
  assert.match(
    validatePublicExams([{ subject: 'Mathematik', date: '2026-12-01' }], today),
    /heute oder später/,
  );
  assert.equal(isPublicExamType('abschlusspruefung'), true);
  assert.equal(isPublicExamType('test'), true);
  assert.equal(isPublicExamType('unbekannt'), false);
  assert.equal(publicExamTitle('abschlusspruefung', 'Mathematik'), 'Abschlussprüfung Mathematik');
  assert.equal(publicExamTitle('test', 'Biologie'), 'Prüfung Biologie');

  const empty = withPublicProfile(createEmptyState(new Date(2026, 11, 22, 10)));
  assert.deepEqual(empty.learning.subjects, []);
  assert.deepEqual(empty.learning.exams, []);
  assert.equal(empty.meta.sampleData, false);
  assert.equal(empty.meta.grade, '');
});

test('Öffentliche App: eigenes Sicherungsformat getrennt von privat', () => {
  const privateKeys = buildStorageKeys('private');
  const publicKeys = buildStorageKeys('public');
  assert.equal(privateKeys.backupApp, 'tagesklar');
  assert.equal(publicKeys.backupApp, 'dayclear-public');
  assert.equal(PUBLIC_LEGACY_KEYS.backupApp, 'tagesklar-public');
  assert.notEqual(privateKeys.backupApp, publicKeys.backupApp);
});

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    dump: () => Object.fromEntries([...map.entries()].sort()),
  };
}

test('Dayclear: alte öffentliche Daten werden verlustfrei migriert, private bleiben unberührt', () => {
  const storeValue = JSON.stringify({ meta: { ownerName: 'Alex', onboardingDone: true } });
  const settingsValue = JSON.stringify({ reminders: { enabled: true } });
  const storage = createMemoryStorage({
    'tagesklar.store.v1': 'private-store',
    'tagesklar.settings.v1': 'private-settings',
    'tagesklar.public.store.v1': storeValue,
    'tagesklar.public.settings.v1': settingsValue,
    'tagesklar.public.reminders.v1': '["2026-12-22"]',
    'tagesklar-learn-files': 'private-db-marker',
  });

  const result = migrateDayclearStorage(storage);
  assert.equal(result.hadLegacy, true);
  assert.deepEqual(result.migrated.sort(), [
    'dayclear.reminders.v1',
    'dayclear.settings.v1',
    'dayclear.store.v1',
  ]);
  const dump = storage.dump();
  assert.equal(dump['dayclear.store.v1'], storeValue);
  assert.equal(dump['dayclear.settings.v1'], settingsValue);
  assert.equal(dump['dayclear.reminders.v1'], '["2026-12-22"]');
  assert.equal(dump[INTRO_STORAGE_KEY], '1');
  assert.equal(dump['tagesklar.store.v1'], 'private-store');
  assert.equal(dump['tagesklar.settings.v1'], 'private-settings');
  assert.equal(dump['tagesklar-learn-files'], 'private-db-marker');
  assert.equal('tagesklar.public.store.v1' in dump, false);
  assert.equal('tagesklar.public.settings.v1' in dump, false);
  assert.equal('tagesklar.public.reminders.v1' in dump, false);

  const second = migrateDayclearStorage(storage);
  assert.equal(second.hadLegacy, false);
  assert.deepEqual(second.migrated, []);
});

test('Dayclear: vorhandene neue Daten schlagen alte öffentliche Werte nicht', () => {
  const storage = createMemoryStorage({
    'tagesklar.public.store.v1': 'old',
    'tagesklar.public.timer.v1': '{"remaining":600}',
    'dayclear.store.v1': 'new',
  });
  const result = migrateDayclearStorage(storage);
  const dump = storage.dump();
  assert.equal(dump['dayclear.store.v1'], 'new');
  assert.equal(dump['dayclear.timer.v1'], '{"remaining":600}');
  assert.equal(dump[INTRO_STORAGE_KEY], '1');
  assert.equal('tagesklar.public.store.v1' in dump, false);
  assert.deepEqual(result.migrated, ['dayclear.timer.v1']);
});

test('Dayclear: neue Nutzer ohne Altbestand sehen die Einführung', () => {
  const storage = createMemoryStorage({ 'tagesklar.store.v1': 'privat' });
  const result = migrateDayclearStorage(storage);
  assert.equal(result.hadLegacy, false);
  assert.equal(storage.getItem(INTRO_STORAGE_KEY), null);
  assert.equal(storage.getItem('tagesklar.store.v1'), 'privat');
});

test('Dayclear: öffentlicher Build sichert unter Dayclear-Namen und liest alte öffentliche Sicherungen', () => {
  const root = process.cwd();
  const backupUrl = pathToFileURL(path.join(root, 'src/lib/backup.js')).href;
  const dataUrl = pathToFileURL(path.join(root, 'src/data/sampleData.js')).href;
  const variantUrl = pathToFileURL(path.join(root, 'src/lib/appVariant.js')).href;
  const script = `
    globalThis.__TAGESKLAR_VARIANT__ = 'public';
    const b = await import(${JSON.stringify(backupUrl)});
    const d = await import(${JSON.stringify(dataUrl)});
    const a = await import(${JSON.stringify(variantUrl)});
    const empty = d.createEmptyState(new Date(2026, 11, 22, 10));
    const legacy = {
      app: 'tagesklar-public',
      kind: 'backup',
      version: 1,
      exportedAt: '2026-12-22T10:00:00.000Z',
      data: { store: empty, settings: {}, reminderLog: [], timer: null },
      server: {},
    };
    let parsed = null;
    let privateRejected = false;
    try {
      parsed = b.validateBackup(legacy);
    } catch (error) {
      parsed = { error: String(error) };
    }
    try {
      b.validateBackup({ ...legacy, app: 'tagesklar' });
    } catch {
      privateRejected = true;
    }
    console.log(JSON.stringify({
      backupApp: b.BACKUP_APP,
      legacyApps: b.LEGACY_BACKUP_APPS,
      fileName: b.backupFileName({ now: new Date(2026, 11, 22, 14, 5) }),
      keyPrefix: a.STORAGE_KEYS.prefix,
      parsedApp: parsed?.app,
      parsedError: parsed?.error,
      privateRejected,
    }));
  `;
  const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
  });
  const result = JSON.parse(stdout.trim().split('\n').pop());
  assert.equal(result.backupApp, 'dayclear-public');
  assert.deepEqual(result.legacyApps, ['tagesklar-public']);
  assert.equal(result.fileName, 'dayclear-sicherung-2026-12-22-1405.json');
  assert.equal(result.keyPrefix, 'dayclear.');
  assert.equal(result.parsedApp, 'dayclear-public');
  assert.equal(result.parsedError, undefined);
  assert.equal(result.privateRejected, true);
});

test('Dayclear: strenge CSP im HTML, keine Inline-Skripte, kein HTML-Sink', () => {
  const root = process.cwd();
  const html = readFileSync(path.join(root, 'app/index.html'), 'utf8');
  const fullPolicy =
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https: https://generativelanguage.googleapis.com; worker-src 'self'; manifest-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-src 'none'; child-src 'none'";
  const metas = [...html.matchAll(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/gi)];
  assert.equal(metas.length, 2, 'zwei CSP-Metas: frühe Richtlinie im <head> und frame/child danach');
  const headEnd = html.search(/<\/head>/i);
  assert.ok(headEnd > 0);
  assert.ok(metas[0].index < headEnd, 'frühe CSP steht im <head>');
  assert.ok(metas[1].index > headEnd, 'frame-src/child-src stehen nach </head> (Parser verschiebt sie in den <head>)');
  const earlyPolicy = metas[0][1];
  const framePolicy = metas[1][1];
  // frame-src/child-src sind nur in der späten Richtlinie; worker-src muss dort
  // wiederholt stehen, sonst blockiert child-src 'none' den Service Worker.
  assert.equal(framePolicy, "frame-src 'none'; child-src 'none'; worker-src 'self'");
  assert.equal(earlyPolicy, fullPolicy.replace("; frame-src 'none'; child-src 'none'", ''));
  // Beide Richtlinien gelten zusammen und ergeben exakt die bisherige Policy.
  const policy = `${earlyPolicy}; ${framePolicy}`;
  for (const rule of [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-src 'none'",
  ]) {
    assert.ok(policy.includes(rule), `CSP-Regel fehlt: ${rule}`);
  }
  const connect = /connect-src ([^;]+)/.exec(policy);
  assert.equal(connect?.[1].trim(), "'self' https: https://generativelanguage.googleapis.com");
  assert.doesNotMatch(html, /<style[\s>]/i);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);

  const hits = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (/\.(js|jsx|mjs)$/.test(entry.name)) {
        const text = readFileSync(file, 'utf8');
        if (/dangerouslySetInnerHTML|\binnerHTML\b|\bouterHTML\b|insertAdjacentHTML|document\.write\s*\(/.test(text)) {
          hits.push(path.relative(root, file));
        }
      }
    }
  };
  walk(path.join(root, 'app/src'));
  walk(path.join(root, 'src'));
  assert.deepEqual(hits, []);
});

test('Dayclear: Eingabeschutz lehnt gefährliche Schlüssel, Riesendaten und Secrets ab', () => {
  const proto = JSON.parse('{"safe":1,"__proto__":{"polluted":true}}');
  assert.equal(inspectJson(proto).ok, false);
  assert.equal(inspectJson(proto).reason, 'unsafe_key');
  assert.equal(parsePublicJson('{"a":{"__proto__":{"x":1}}}').ok, false);
  assert.equal(parsePublicJson('{"constructor":{}}').ok, false);
  assert.equal(parsePublicJson('x'.repeat(50), { maxChars: 10 }).reason, 'too_large');
  let deep = {};
  let cursor = deep;
  for (let index = 0; index < 40; index += 1) {
    cursor.next = {};
    cursor = cursor.next;
  }
  assert.equal(inspectJson(deep, { maxDepth: 12 }).reason, 'too_deep');
  assert.equal(containsSecretData({ settings: { apiKey: 'geheim' } }), true);
  assert.equal(containsSecretData({ note: 'AIza' + 'c'.repeat(35) }), true);
  assert.equal(containsSecretData({ title: 'Gedicht', text: 'normal' }), false);
  assert.match(
    publicErrorMessage(new Error('TypeError: x at /Users/phil/src/app.js:1:2'), 'Bitte erneut versuchen.'),
    /Bitte erneut versuchen/,
  );
  assert.match(publicErrorMessage(new Error('Schlüssel AIza' + 'd'.repeat(35)), 'Fallback'), /\[entfernt\]/);
  assert.equal(cleanPublicFileName('C:\\Users\\x\\Sicherung.json'), 'Sicherung.json');
  assert.equal(cleanPublicFileName('../../etc/passwd'), 'passwd');
});

test('Dayclear: Public-Build filtert Secrets, fremde Strukturen, Sync-Bomben und Anbieter', () => {
  const root = process.cwd();
  const url = (file) => pathToFileURL(path.join(root, file)).href;
  const script = `
    globalThis.__TAGESKLAR_VARIANT__ = 'public';
    const b = await import(${JSON.stringify(url('src/lib/backup.js'))});
    const d = await import(${JSON.stringify(url('src/data/sampleData.js'))});
    const sync = await import(${JSON.stringify(url('src/lib/deviceSync.js'))});
    const ai = await import(${JSON.stringify(url('src/lib/browserAi.js'))});
    const empty = d.createEmptyState(new Date(2026, 11, 22, 10));
    const googleKey = 'AIza' + 'b'.repeat(35);
    const memory = (initial = {}) => {
      const map = new Map(Object.entries(initial));
      return {
        getItem: (key) => (map.has(key) ? map.get(key) : null),
        setItem: (key, value) => map.set(key, String(value)),
        removeItem: (key) => map.delete(key),
      };
    };

    const legacyWithKey = {
      app: 'tagesklar-public',
      kind: 'backup',
      version: 1,
      exportedAt: '2026-12-22T10:00:00.000Z',
      data: {
        store: empty,
        settings: { reminders: { enabled: true, taskTime: '08:30' }, apiKey: googleKey, foreign: { x: 1 } },
        reminderLog: [],
        timer: { running: 'yes' },
      },
      server: {
        accessIncluded: true,
        access: { ai: { keys: { gemini: googleKey } }, sources: { calendar: { url: 'https://example.test/secret.ics' } } },
        filesIncluded: true,
        learnFiles: [{ id: 'aaaaaaaaaaaaaaaaaaaaaaaa.jpg', dataBase64: 'AAAA' }],
      },
    };
    const validated = b.validateBackup(legacyWithKey);
    const validatedText = JSON.stringify(validated);
    const describedSecret = b.describeBackup(legacyWithKey).containsSecrets === true && b.describeBackup(validated).containsSecrets === true;

    const profiledStore = {
      ...empty,
      meta: {
        ...empty.meta,
        ownerName: 'Phil',
        grade: '9',
        schoolState: 'Bayern',
        schoolType: 'Gymnasium',
        graduation: 'abitur',
      },
    };
    const profileBackup = { app: 'tagesklar-public', kind: 'backup', version: 1, exportedAt: '2026-12-22T10:00:00.000Z', data: { store: profiledStore, settings: {}, reminderLog: [], timer: null } };
    const profiled = b.validateBackup(profileBackup);
    const profiledAgain = b.validateBackup(profiled);
    const profiledExport = b.buildBackup({
      storage: memory({ 'dayclear.store.v1': JSON.stringify(profiledStore), 'dayclear.settings.v1': '{}' }),
      now: new Date(2026, 11, 22, 14, 5),
    });
    const profiledRoundTrip = b.validateBackup(JSON.parse(JSON.stringify(profiledExport)));

    const hostileStore = {
      ...empty,
      meta: {
        ...empty.meta,
        ownerName: { bad: true },
        grade: '99',
        schoolState: 'Fantasieland',
        schoolType: { bad: true },
        graduation: 'quatsch',
        secret: 'x',
      },
      sync: { deviceId: 'dev1', revision: 2, secret: 'x' },
      sources: { calendar: { accounts: [{ url: 'https://secret.example' }] }, other: { evil: true } },
      tasks: [
        { id: 't1', title: { bad: true }, subject: ['x'], dueDate: '2026-12-22' },
        { id: 't2', title: 'Sauber', subject: 'Mathe', dueDate: '2026-12-22', done: false },
        { title: 'ohne id' },
        'kaputt',
      ],
      projects: [{ id: 'p1', title: { bad: true }, note: { bad: true } }],
      timetable: {
        mon: [{ id: 'l1', subject: { bad: true }, room: 'A1', start: '08:00', end: '08:45' }],
        evil: [{ id: 'x', subject: 'Fremd' }],
      },
      priorities: { '2026-12-22': ['t2', { bad: true }, 7], evil: ['t1'] },
      schoolLessons: [{ id: 's1', subject: { bad: true }, cancelled: true, date: '2026-12-21' }],
      absences: [{ id: 'a1', date: '2026-12-20', reason: 'krank' }],
    };
    const hostile = b.validateBackup({
      app: 'tagesklar-public',
      kind: 'backup',
      version: 1,
      data: { store: hostileStore, settings: {}, reminderLog: [], timer: null },
    });
    const hostileStoreOut = hostile.data.store;
    const hostileText = JSON.stringify(hostile);

    const storage = memory({
      'dayclear.store.v1': JSON.stringify(empty),
      'dayclear.settings.v1': JSON.stringify({ reminders: { enabled: false }, apiKey: googleKey }),
    });
    const exported = b.buildBackup({
      includeCredentials: true,
      access: legacyWithKey.server.access,
      learnFiles: legacyWithKey.server.learnFiles,
      storage,
      now: new Date(2026, 11, 22, 14, 5),
    });
    const exportedText = JSON.stringify(exported);

    const unsafeText =
      '{"app":"dayclear-public","kind":"backup","version":1,"data":{"store":' +
      JSON.stringify(empty) +
      ',"settings":{"__proto__":{"polluted":true}}}}';
    let unsafeRejected = false;
    try {
      b.validateBackup(unsafeText);
    } catch (error) {
      unsafeRejected = /unzulässige/.test(error.message);
    }
    let largeRejected = false;
    try {
      b.validateBackup('{"app":"dayclear-public"}' + ' '.repeat(5000100));
    } catch (error) {
      largeRejected = /zu groß/.test(error.message);
    }

    const validCode = await sync.buildSyncCode(empty, { mode: 'full', now: new Date(2026, 11, 22, 10), preferCompress: false });
    const decodedValid = await sync.decodeSyncText(validCode.text);
    const unsafePayload = '{"a":"tagesklar","k":"sync","v":1,"d":{"t":[],"__proto__":{"x":1}}}';
    const unsafeCode = sync.SYNC_PREFIX + Buffer.from(unsafePayload, 'utf8').toString('base64url');
    let syncUnsafeRejected = false;
    try {
      await sync.decodeSyncText(unsafeCode);
    } catch {
      syncUnsafeRejected = true;
    }
    let syncLongRejected = false;
    try {
      await sync.decodeSyncText(sync.SYNC_PREFIX + 'A'.repeat(130000));
    } catch (error) {
      syncLongRejected = /zu lang/.test(error.message);
    }

    const providers = Object.keys(ai.AI_PROVIDERS);
    const aiStorage = memory({
      'dayclear.ai.browser.v1': JSON.stringify({
        provider: 'openai',
        keys: { gemini: googleKey, openai: 'sk-test' },
        models: { openai: 'gpt-6-luna' },
        baseUrls: { openai: 'https://evil.test' },
        limitUsd: 8,
        usage: {},
      }),
    });
    const calls = [];
    const fetchImpl = async (requestUrl, options) => {
      calls.push({ url: requestUrl, method: options.method, headers: options.headers, body: options.body });
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Hallo, die Verbindung steht.' }] } }],
          usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 4 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };
    const service = ai.createBrowserAiService({ storage: aiStorage, fetchImpl, now: () => new Date(2026, 11, 22, 10) });
    const initialState = await service.getState();
    let foreignProviderRejected = false;
    try {
      await service.updateSettings({ provider: 'openai', model: 'gpt-6-luna' });
    } catch (error) {
      foreignProviderRejected = error.code === 'validation';
    }
    const testResult = await service.testConnection({ provider: 'gemini', model: 'gemini-3.8-flash', key: googleKey });
    const stateText = JSON.stringify(testResult.state);

    const privacyCalls = [];
    const privacyFetchImpl = async (requestUrl, options) => {
      privacyCalls.push({ url: requestUrl, body: String(options.body || '') });
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      tasks: [{ title: 'Lernen', dueDate: '', priority: 'normal', subject: '' }],
                    }),
                  },
                ],
              },
            },
          ],
          usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 2 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };
    const privacyService = ai.createBrowserAiService({
      storage: aiStorage,
      fetchImpl: privacyFetchImpl,
      now: () => new Date(2026, 11, 22, 10),
    });
    const generated = await privacyService.generate({
      kind: 'tasks',
      text: 'Mein Aufgabentext',
      projects: ['Geheimes Projekt'],
      subjects: ['Geheimes Fach'],
    });
    try {
      await privacyService.createMockExam({
        trainerMode: 'full',
        subjectName: 'Mathematik',
        examTitle: 'Abschlussprüfung',
        examType: 'Abschlussprüfung',
        grade: '9',
        allowGeneralKnowledge: true,
        sources: [],
      });
    } catch {
      // The mocked answer need not pass the exam schema; only the request body matters.
    }
    const firstBody = privacyCalls[0]?.body || '';
    const secondBody = privacyCalls[1]?.body || '';
    console.log(
      JSON.stringify({
        validated: {
          containsSecrets: validated.containsSecrets,
          describedSecret,
          includesCredentials: validated.includesCredentials,
          accessIncluded: validated.server.accessIncluded,
          access: validated.server.access,
          filesIncluded: validated.server.filesIncluded,
          learnFiles: validated.server.learnFiles.length,
          settingsKeys: Object.keys(validated.data.settings),
          reminderTime: validated.data.settings.reminders.taskTime,
          timer: validated.data.timer,
          leaksKey: validatedText.includes(googleKey) || validatedText.includes('example.test'),
        },
        profile: {
          grade: profiled.data.store.meta.grade,
          schoolState: profiled.data.store.meta.schoolState,
          schoolType: profiled.data.store.meta.schoolType,
          graduation: profiled.data.store.meta.graduation,
          ownerName: profiled.data.store.meta.ownerName,
          reloadGrade: profiledAgain.data.store.meta.grade,
          roundTripGrade: profiledRoundTrip.data.store.meta.grade,
          roundTripSchool: profiledRoundTrip.data.store.meta.schoolState,
        },
        privacy: {
          callCount: privacyCalls.length,
          genOk: Array.isArray(generated.result?.tasks) && generated.result.tasks.length === 1,
          textSent: firstBody.includes('Mein Aufgabentext'),
          contextLeak: firstBody.includes('Geheimes Projekt') || firstBody.includes('Geheimes Fach'),
          gradeLeak: secondBody.includes('Klasse 9') || secondBody.includes('Niveau: Klasse 9'),
          trainerHadBody: secondBody.includes('Mathematik'),
        },
        hostile: {
          tasks: hostileStoreOut.tasks,
          projects: hostileStoreOut.projects,
          timetableKeys: Object.keys(hostileStoreOut.timetable),
          timetable: hostileStoreOut.timetable.mon,
          priorities: hostileStoreOut.priorities,
          schoolLessons: hostileStoreOut.schoolLessons,
          absences: hostileStoreOut.absences,
          ownerName: hostileStoreOut.meta.ownerName,
          profileEmpty:
            hostileStoreOut.meta.grade === '' &&
            hostileStoreOut.meta.schoolState === '' &&
            hostileStoreOut.meta.schoolType === '' &&
            hostileStoreOut.meta.graduation === '',
          sync: hostileStoreOut.sync,
          sourcesClean: !hostileText.includes('secret.example') && hostileStoreOut.sources.calendar.accounts.length === 0,
          metaLeak: hostileText.includes('"secret"'),
        },
        exported: {
          includesCredentials: exported.includesCredentials,
          access: exported.server.access,
          filesIncluded: exported.server.filesIncluded,
          learnFiles: exported.server.learnFiles.length,
          leaksKey: exportedText.includes(googleKey),
          leaksAccess: exportedText.includes('example.test') || exportedText.includes('apiKey'),
          leaksFiles: exportedText.includes('AAAA'),
        },
        unsafeRejected,
        largeRejected,
        decodedValid: decodedValid.version === 1 && decodedValid.counts.tasks === 0,
        syncUnsafeRejected,
        syncLongRejected,
        providers,
        initialState: {
          provider: initialState.settings.provider,
          providerCount: initialState.providers.length,
          pricingOnlyGemini: initialState.pricing.every((row) => row.provider === 'gemini'),
          baseUrl: initialState.settings.baseUrl,
        },
        foreignProviderRejected,
        test: {
          reply: testResult.reply,
          hasKey: testResult.state.settings.hasKey,
          stateLeaksKey: stateText.includes(googleKey),
          callCount: calls.length,
          callUrl: calls[0]?.url,
          callMethod: calls[0]?.method,
          keyHeader: calls[0]?.headers?.['x-goog-api-key'] === googleKey,
          keyInUrl: String(calls[0]?.url || '').includes(googleKey),
          keyInBody: String(calls[0]?.body || '').includes(googleKey),
        },
      }),
    );
  `;
  const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
    maxBuffer: 2 * 1024 * 1024,
  });
  const result = JSON.parse(stdout.trim().split('\n').pop());

  assert.equal(result.validated.containsSecrets, true);
  assert.equal(result.validated.describedSecret, true);
  assert.equal(result.validated.includesCredentials, false);
  assert.equal(result.validated.accessIncluded, false);
  assert.equal(result.validated.access, null);
  assert.equal(result.validated.filesIncluded, false);
  assert.equal(result.validated.learnFiles, 0);
  assert.deepEqual(result.validated.settingsKeys, ['design', 'designVersion', 'reminders']);
  assert.equal(result.validated.reminderTime, '08:30');
  assert.equal(result.validated.timer, null);
  assert.equal(result.validated.leaksKey, false);

  assert.deepEqual(result.profile, {
    grade: '9',
    schoolState: 'Bayern',
    schoolType: 'Gymnasium',
    graduation: 'abitur',
    ownerName: 'Phil',
    reloadGrade: '9',
    roundTripGrade: '9',
    roundTripSchool: 'Bayern',
  });
  assert.equal(result.privacy.callCount, 2);
  assert.equal(result.privacy.genOk, true);
  assert.equal(result.privacy.textSent, true);
  assert.equal(result.privacy.contextLeak, false);
  assert.equal(result.privacy.gradeLeak, false);
  assert.equal(result.privacy.trainerHadBody, true);

  assert.deepEqual(result.hostile.tasks, [
    { id: 't1', dueDate: '2026-12-22' },
    { id: 't2', title: 'Sauber', subject: 'Mathe', dueDate: '2026-12-22', done: false },
  ]);
  assert.deepEqual(result.hostile.projects, [{ id: 'p1' }]);
  assert.deepEqual(result.hostile.timetableKeys, ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
  assert.deepEqual(result.hostile.timetable, [{ id: 'l1', room: 'A1', start: '08:00', end: '08:45' }]);
  assert.deepEqual(result.hostile.priorities, { '2026-12-22': ['t2'] });
  assert.deepEqual(result.hostile.schoolLessons, [
    { id: 's1', cancelled: true, date: '2026-12-21' },
  ]);
  assert.deepEqual(result.hostile.absences, [{ id: 'a1', date: '2026-12-20', reason: 'krank' }]);
  assert.equal(result.hostile.ownerName, '');
  assert.equal(result.hostile.profileEmpty, true);
  assert.deepEqual(result.hostile.sync, { deviceId: 'dev1', revision: 2, lastSyncedAt: null });
  assert.equal(result.hostile.sourcesClean, true);
  assert.equal(result.hostile.metaLeak, false);

  assert.equal(result.exported.includesCredentials, false);
  assert.equal(result.exported.access, null);
  assert.equal(result.exported.filesIncluded, false);
  assert.equal(result.exported.learnFiles, 0);
  assert.equal(result.exported.leaksKey, false);
  assert.equal(result.exported.leaksAccess, false);
  assert.equal(result.exported.leaksFiles, false);

  assert.equal(result.unsafeRejected, true);
  assert.equal(result.largeRejected, true);
  assert.equal(result.decodedValid, true);
  assert.equal(result.syncUnsafeRejected, true);
  assert.equal(result.syncLongRejected, true);

  assert.deepEqual(result.providers, ['gemini']);
  assert.equal(result.initialState.provider, 'gemini');
  assert.equal(result.initialState.providerCount, 1);
  assert.equal(result.initialState.pricingOnlyGemini, true);
  assert.equal(result.initialState.baseUrl, '');
  assert.equal(result.foreignProviderRejected, true);
  assert.match(result.test.reply, /Hallo/);
  assert.equal(result.test.hasKey, true);
  assert.equal(result.test.stateLeaksKey, false);
  assert.equal(result.test.callCount, 1);
  assert.equal(
    result.test.callUrl,
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
  );
  assert.equal(result.test.callMethod, 'POST');
  assert.equal(result.test.keyHeader, true);
  assert.equal(result.test.keyInUrl, false);
  assert.equal(result.test.keyInBody, false);
});

test('Rollen: fünf Rollen mit kurzen Sätzen und passenden Voreinstellungen', () => {
  assert.deepEqual(
    ROLES.map((entry) => [entry.id, entry.label, entry.sentence]),
    [
      ['schueler', 'Schüler', 'Schule, Fächer, Prüfungen'],
      ['student', 'Student', 'Module und Abgaben'],
      ['beruf', 'Ausbildung / Beruf', 'Aufgaben, Termine, Fokus'],
      ['eltern', 'Eltern', 'Familie, Termine'],
      ['frei', 'Selbst und frei', 'Alles manuell'],
    ],
  );
  assert.equal(normalizeRole('unbekannt'), 'schueler');
  assert.equal(normalizeRole('beruf'), 'beruf');

  const general = MODULE_CATALOG.filter((entry) => entry.group === 'general').map((entry) => entry.id);
  const school = MODULE_CATALOG.filter((entry) => entry.group === 'school').map((entry) => entry.id);
  assert.deepEqual(general, [
    'today',
    'tasks',
    'projects',
    'calendar',
    'focus',
    'closure',
    'weekly',
    'notes',
  ]);
  assert.deepEqual(school, [
    'learn',
    'trainer',
    'finalexam',
    'mistakes',
    'cards',
    'quiz',
    'topics',
    'timetable',
    'grades',
  ]);
  const labels = Object.fromEntries(MODULE_CATALOG.map((entry) => [entry.id, entry.label]));
  assert.equal(labels.today, 'Heute');
  assert.equal(labels.calendar, 'Kalender & Termine');
  assert.equal(labels.focus, 'Fokus-Timer');
  assert.equal(labels.weekly, 'Wochenübersicht');
  assert.equal(labels.trainer, 'Prüfungstrainer');
  assert.equal(labels.topics, 'Themenpakete');

  for (const role of ROLES) {
    const modules = rolePreset(role.id);
    assert.equal(modules[0], 'today', `${role.id} enthält Heute zuerst`);
    assert.deepEqual(modules, normalizeModules(ROLE_PRESETS[role.id]));
    if (role.id === 'schueler') {
      for (const id of school) assert.ok(modules.includes(id), `Schüler-Vorschlag enthält ${id}`);
      assert.ok(hasLearningModules(modules));
    } else {
      for (const id of school) {
        assert.equal(modules.includes(id), false, `${role.id} schlägt kein Schulfach-Modul ${id} vor`);
      }
      assert.equal(hasLearningModules(modules), false);
    }
  }
  assert.deepEqual(rolePreset('frei'), ['today', ...general.slice(1)]);
  assert.ok(rolePreset('student').includes('calendar'));
  assert.ok(rolePreset('student').includes('focus'));
  assert.ok(rolePreset('beruf').includes('closure'));
  assert.ok(rolePreset('eltern').includes('calendar'));
  assert.equal(formatModuleList(['Heute', 'Aufgaben', 'Projekte']), 'Heute, Aufgaben und Projekte');
});

test('Rollen schränken nichts dauerhaft ein: Module bleiben frei umschaltbar', () => {
  const student = rolePreset('student');
  const withLearn = toggleModule(student, 'learn');
  assert.ok(withLearn.includes('learn'));
  assert.ok(withLearn.includes('today'));
  const withGrades = toggleModule(withLearn, 'grades');
  assert.ok(withGrades.includes('grades'));
  assert.equal(toggleModule(student, 'today').join('|'), student.join('|'));
});

test('Modul-Umschalten: Heute bleibt gesperrt, letztes Modul bleibt bestehen', () => {
  assert.deepEqual(normalizeModules([]), ['today']);
  assert.deepEqual(normalizeModules(['tasks', 'tasks', 'today', 'quatsch']), ['today', 'tasks']);
  assert.deepEqual(toggleModule(['today'], 'tasks'), ['today', 'tasks']);
  assert.deepEqual(toggleModule(['today', 'tasks'], 'tasks'), ['today']);
  assert.deepEqual(toggleModule(['today'], 'today'), ['today']);
  assert.deepEqual(toggleModule(['today', 'tasks'], 'unbekannt'), ['today', 'tasks']);
  let current = ['today', 'tasks', 'projects', 'calendar'];
  for (const id of ['tasks', 'projects', 'calendar']) {
    current = toggleModule(current, id);
  }
  assert.deepEqual(current, ['today']);
});

test('Leisten-Reihenfolge: gewählte Module in gespeicherter Reihenfolge, Einstellungen zuletzt', () => {
  assert.deepEqual(navOrder(['today', 'tasks', 'calendar']), [
    'today',
    'tasks',
    'calendar',
    'settings',
  ]);
  assert.deepEqual(navOrder([]), ['today', 'settings']);
  assert.deepEqual(moveModule(['today', 'tasks', 'calendar'], 'tasks', -1), [
    'today',
    'tasks',
    'calendar',
  ]);
  assert.deepEqual(moveModule(['today', 'tasks', 'calendar'], 'calendar', -1), [
    'today',
    'calendar',
    'tasks',
  ]);
  assert.deepEqual(moveModule(['today', 'calendar', 'tasks'], 'tasks', 1), [
    'today',
    'calendar',
    'tasks',
  ]);
  assert.deepEqual(moveModule(['today', 'tasks'], 'today', 1), ['today', 'tasks']);
  assert.deepEqual(navOrder(moveModule(['today', 'tasks', 'projects'], 'projects', -1)), [
    'today',
    'projects',
    'tasks',
    'settings',
  ]);
});

test('Einrichtung: gespeicherte Rolle und Module bleiben erhalten, alte Daten bleiben Schüler', () => {
  const schueler = resolvePublicAccess({
    ownerName: 'Mia',
    onboardingDone: true,
    tourDone: true,
    role: 'schueler',
    modules: rolePreset('schueler'),
    grade: '9',
  });
  assert.equal(schueler.role, 'schueler');
  assert.deepEqual(schueler.modules, rolePreset('schueler'));
  assert.equal(schueler.tourDone, true);
  assert.equal(normalizePublicProfileFields({ grade: '9' }).grade, '9');
  // Unknown modules keep the stored valid modules; unknown roles fall back to Schueler.
  assert.deepEqual(resolvePublicAccess({ role: 'quatsch', modules: ['today', 'learn'] }).modules, [
    'today',
    'learn',
  ]);

  const beruf = resolvePublicAccess({
    ownerName: 'Sam',
    onboardingDone: true,
    tourDone: true,
    role: 'beruf',
    modules: rolePreset('beruf'),
  });
  assert.equal(beruf.role, 'beruf');
  assert.deepEqual(beruf.modules, rolePreset('beruf'));

  const legacy = resolvePublicAccess({ ownerName: 'Alt', onboardingDone: true });
  assert.equal(legacy.role, 'schueler');
  assert.deepEqual(legacy.modules, normalizeModules(LEGACY_MODULES));
  assert.equal(legacy.tourDone, true);
  assert.ok(legacy.modules.includes('learn'));
  assert.ok(legacy.modules.includes('timetable'));
  assert.ok(legacy.modules.includes('trainer'));
  assert.ok(legacy.modules.includes('cards'));
  assert.ok(legacy.modules.includes('quiz'));
  assert.ok(legacy.modules.includes('focus'));
  assert.ok(legacy.modules.includes('closure'));
  assert.ok(legacy.modules.includes('weekly'));
  assert.deepEqual(normalizeModules(LEGACY_MODULES).slice(0, 1), ['today']);
});

test('Alte Daten laden: Standardrolle Schüler, alle bisherigen Module, keine Tour, neue Listen bleiben', () => {
  const root = process.cwd();
  const url = (file) => pathToFileURL(path.join(root, file)).href;
  const script = `
    globalThis.__TAGESKLAR_VARIANT__ = 'public';
    const store = await import(${JSON.stringify(url('src/data/store.js'))});
    const d = await import(${JSON.stringify(url('src/data/sampleData.js'))});
    const empty = d.createEmptyState(new Date(2026, 11, 22, 10));
    empty.meta.onboardingDone = true;
    empty.meta.ownerName = 'Alt';
    empty.notes = [{ id: 'note-old', title: 'Alte Notiz', text: 'Bleibt', createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z', extra: { evil: true } }];
    empty.grades = [{ id: 'grade-old', subject: 'Mathematik', grade: '2', weight: 2, date: '2026-12-01', note: 'Test', createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z', evil: { bad: true } }];
    const legacy = store.prepareImportedState(JSON.parse(JSON.stringify(empty)));
    const customRaw = JSON.parse(JSON.stringify(empty));
    customRaw.meta.role = 'beruf';
    customRaw.meta.modules = ['today', 'calendar', 'unbekannt', 'focus'];
    customRaw.meta.tourDone = false;
    const custom = store.prepareImportedState(customRaw);
    const brokenRaw = JSON.parse(JSON.stringify(empty));
    brokenRaw.meta.role = 'student';
    brokenRaw.meta.modules = [];
    const broken = store.prepareImportedState(brokenRaw);
    console.log(JSON.stringify({
      legacyMeta: legacy.meta,
      legacyNotes: legacy.notes,
      legacyGrades: legacy.grades,
      customMeta: custom.meta,
      brokenMeta: broken.meta,
    }));
  `;
  const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
  });
  const result = JSON.parse(stdout.trim().split('\n').pop());
  assert.equal(result.legacyMeta.role, 'schueler');
  assert.deepEqual(result.legacyMeta.modules, normalizeModules(LEGACY_MODULES));
  assert.equal(result.legacyMeta.tourDone, true);
  assert.equal(result.legacyMeta.onboardingDone, true);
  assert.equal(result.legacyMeta.ownerName, 'Alt');
  assert.equal(result.legacyNotes.length, 1);
  assert.equal(result.legacyNotes[0].title, 'Alte Notiz');
  assert.equal(result.legacyNotes[0].extra, undefined);
  assert.equal(result.legacyGrades.length, 1);
  assert.equal(result.legacyGrades[0].grade, '2');
  assert.equal(result.legacyGrades[0].weight, 2);
  assert.equal(result.legacyGrades[0].evil, undefined);
  assert.equal(result.customMeta.role, 'beruf');
  assert.deepEqual(result.customMeta.modules, ['today', 'calendar', 'focus']);
  assert.equal(result.customMeta.tourDone, false);
  assert.equal(result.brokenMeta.role, 'student');
  assert.deepEqual(result.brokenMeta.modules, rolePreset('student'));
  assert.equal(result.brokenMeta.tourDone, true);
});
test('Navigation: Lernplan landet im Prüfungstrainer und Modulgrenzen werden respektiert', () => {
  const schueler = rolePreset('schueler');
  assert.deepEqual(resolveNavigation(schueler, 'learn', 'plan'), { view: 'trainer', tab: 'plan' });
  assert.deepEqual(resolveNavigation(schueler, 'learn', 'exams'), { view: 'learn', tab: 'exams' });
  assert.deepEqual(resolveNavigation(schueler, 'learn'), { view: 'learn', tab: 'subjects' });
  assert.deepEqual(resolveNavigation(['today', 'trainer'], 'learn', 'subjects'), {
    view: 'trainer',
    tab: 'subjects',
  });
  assert.deepEqual(resolveNavigation(['today', 'learn'], 'learn', 'plan'), {
    view: 'learn',
    tab: 'subjects',
  });
  assert.deepEqual(resolveNavigation(['today', 'learn', 'cards'], 'learn', 'cards'), {
    view: 'cards',
    tab: 'cards',
  });
  assert.deepEqual(resolveNavigation(['today', 'trainer'], 'weekly'), null);
  assert.deepEqual(resolveNavigation(rolePreset('beruf'), 'tasks'), { view: 'tasks', tab: '' });
  assert.equal(resolveNavigation(rolePreset('beruf'), 'timetable'), null);
  assert.equal(resolveNavigation(rolePreset('student'), 'learn'), null);
  assert.deepEqual(resolveNavigation(rolePreset('beruf'), 'calendar'), {
    view: 'calendar',
    tab: '',
  });
  assert.deepEqual(resolveNavigation(rolePreset('student'), 'settings'), {
    view: 'settings',
    tab: '',
  });
  assert.equal(resolveNavigation(['today', 'tasks'], 'learn', 'plan'), null);
});

test('Lernbereich: Nur Noten oder Themen öffnen keinen Lernbereich, gelten aber als Schulinhalt', () => {
  assert.equal(hasLearningModules(['today', 'grades', 'topics']), false);
  assert.equal(hasLearningModules(['today', 'grades', 'cards']), true);
  assert.equal(hasSchoolContent(['today', 'grades']), true);
  assert.equal(hasSchoolContent(['today', 'topics']), true);
  assert.equal(hasSchoolContent(rolePreset('beruf')), false);
  assert.equal(hasSchoolContent(rolePreset('schueler')), true);
});

test('Sicherung: eigene Notizen und Noten gelten als sicherungswürdige Daten', async () => {
  const { hasBackupWorthyData, backupStatusInfo } = await import('../../src/lib/backupStatus.js');
  assert.equal(hasBackupWorthyData({ notes: [{ id: 'note-1' }] }), true);
  assert.equal(hasBackupWorthyData({ grades: [{ id: 'grade-1' }] }), true);
  assert.equal(hasBackupWorthyData({ notes: [], grades: [] }), false);
  assert.equal(backupStatusInfo(null, new Date(2026, 11, 22)).due, true);
});

// ---------------------------------------------------------------------------
// Zweiter Detail-Durchgang: Heute, Einstellungen, Promos, Dock, Jetzt üben, Quellen
// ---------------------------------------------------------------------------

const secondRoundSource = (file) => readFileSync(path.join(process.cwd(), file), 'utf8');

test('Heute: drei Karten oben, Kacheln und Unteransichten halten Prüfungstag, Woche und Tagesübersicht erreichbar', () => {
  const today = secondRoundSource('app/src/TodayPage.jsx');
  assert.match(today, /data-today-top/);
  assert.match(today, /data-today-essentials="exam"/);
  assert.match(today, /data-today-essentials="tasks"/);
  assert.match(today, /data-today-essentials="learning"/);
  assert.match(today, /<details[^>]*name="dc-today-details"[^>]*data-today-details="learning"/);
  assert.match(today, /<details[^>]*name="dc-today-details"[^>]*data-today-details="overview"/);
  assert.doesNotMatch(today, /<details[^>]*data-today-details="(?:learning|overview)"[^>]*\bopen\b/);
  for (const tile of ['exam', 'week', 'readiness', 'overview']) {
    assert.ok(today.includes(`data-today-tile="${tile}"`), `Heute-Kachel ${tile} fehlt`);
  }
  assert.match(today, /data-today-sub=\{moreView\}/);
  assert.match(today, /<div className="dc-today-sub" data-today-sub=\{moreView\}>/);
  const learningIndex = today.indexOf('data-today-details="learning"');
  const overviewIndex = today.indexOf('data-today-details="overview"');
  assert.ok(learningIndex > 0 && overviewIndex > learningIndex, 'Lern-Kacheln müssen vor der Tagesübersicht stehen');
  assert.equal((today.match(/\{examDaySlot\}/g) || []).length, 0, 'Prüfungstag darf nicht zusätzlich auf der Startseite stehen');
  assert.ok(today.includes("moreView === 'exam' ? examDaySlot : null"), 'Prüfungstag muss in der Unteransicht liegen');
  assert.ok(today.includes("moreView === 'week' ? weekAheadSlot : null"), 'Wochenansicht muss in der Unteransicht liegen');
  assert.ok(today.includes("moreView === 'overview' ? todayViewSlot : null"), 'Tagesübersicht muss in der Unteransicht liegen');
  for (const key of ['subjects', 'exams', 'materials', 'notes', 'cards', 'quizzes', 'library', 'trainerAttempts', 'plans', 'sessions']) {
    assert.ok(today.includes(`'${key}'`), `Lernstoff-Prüfung muss ${key} berücksichtigen`);
  }
  assert.match(today, /Tagesziel, Top 3, Termine, Tagesabschluss, Serie und Projekte/);
});

test('Zweiter Durchgang: Einstellungen sind Kacheln mit Unterbereichen und kurzen KI-Tabs', () => {
  const view = secondRoundSource('app/src/PublicSettingsView.jsx');
  assert.match(view, /data-settings-overview/);
  assert.match(view, /data-settings-tile=\{tile.id\}/);
  assert.match(view, /data-settings-back/);
  assert.match(view, /data-settings-section=\{section\}/);
  assert.match(view, /data-ai-tab=\{section === 'ai' \? aiTab : undefined\}/);
  assert.match(view, /data-ai-tab-button=\{tab.id\}/);
  for (const id of ['profile', 'areas', 'modules', 'order', 'reminders', 'ai', 'backup', 'appearance', 'install', 'legal']) {
    assert.ok(view.includes(`id: '${id}'`), `Kachel ${id} fehlt`);
  }
  for (const id of ['plan', 'key', 'usage', 'tools']) {
    assert.ok(view.includes(`id: '${id}'`), `KI-Tab ${id} fehlt`);
  }
  assert.equal(view.includes('onOpenPro'), false, 'KI-Plan in den Einstellungen darf keinen Pro-Link haben');
  assert.ok(view.includes('<PlanStatusCard quota={quota} />'));
  const css = secondRoundSource('app/src/public.css');
  assert.match(css, /\.dc-settings-tabs \{/);
  assert.match(css, /\.dc-settings-subview \.settings-section \{\s*gap: 10px;\s*padding: 12px 14px;/);
  assert.match(css, /\.dc-settings-subview\[data-ai-tab='plan'\] \.ai-section \{\s*display: none;/);
  for (const marker of ["[data-ai-tab='key']", "[data-ai-tab='usage']", "[data-ai-tab='tools']", ".ai-block[data-ai-block='usage']", ".ai-block[data-ai-block='tools']"]) {
    assert.ok(css.includes(marker), `KI-Tab-Regel ${marker} fehlt`);
  }
});

test('Zweiter Durchgang: Pro-Werbung ist aus Lernflows, Einstellungen und Fotoimport entfernt', async () => {
  const { PUBLIC_VIEW_PATCHES } = await import('../../app/publicViewPatch.js');
  const proPattern = /Dayclear Pro|Pläne ansehen|größeren Plan|Pro mehr Aktionen/;
  for (const name of ['AiPanel.jsx', 'AiPlanUi.jsx', 'aiPlans.js', 'fileIntake.js', 'LearnView.jsx', 'LearnTrainer.jsx', 'LearnCards.jsx', 'LearnQuiz.jsx', 'LearnNotes.jsx', 'LearnMockExam.jsx', 'LearnMaterials.jsx']) {
    const entry = PUBLIC_VIEW_PATCHES.find((item) => item.name === name);
    assert.ok(entry, `Patch ${name} fehlt`);
    const shared = secondRoundSource(entry.file);
    const patched = entry.patch(shared);
    assert.notEqual(patched, shared, `${name}: Patch hat nichts geändert`);
    assert.equal(proPattern.test(patched), false, `${name}: Pro-Text bleibt übrig`);
    assert.equal(entry.patch(patched), patched, `${name}: Patch ist nicht wiederholbar`);
  }
  const aiPlan = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'AiPlanUi.jsx');
  assert.equal(aiPlan.applied(aiPlan.patch(secondRoundSource(aiPlan.file))), true);
  const aiPlans = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'aiPlans.js');
  assert.equal(aiPlans.applied(aiPlans.patch(secondRoundSource(aiPlans.file))), true);
  const intake = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'fileIntake.js');
  assert.equal(intake.applied(intake.patch(secondRoundSource(intake.file))), true);
  const today = secondRoundSource('app/src/TodayPage.jsx');
  assert.match(today, /data-today-promo-plans/);
  assert.match(today, /!hasLearningContent \?/);
  const app = readAppSource();
  assert.equal(app.includes('<ExamModeEntry'), false);
});

test('Zweiter Durchgang: Dock reserviert unten Platz und blendet das Label auf dem Handy aus', () => {
  const css = secondRoundSource('app/src/public.css');
  assert.match(css, /scroll-padding-bottom: 150px;/);
  assert.match(css, /\.main \{\s*padding-bottom: calc\(164px \+ env\(safe-area-inset-bottom, 0px\)\);/);
  assert.match(css, /@media \(max-width: 860px\) \{[\s\S]*?\.main \{\s*padding-bottom: calc\(164px \+ env\(safe-area-inset-bottom, 0px\)\);\s*\}[\s\S]*?\.dc-dock__label \{\s*display: none;/);
  const nav = secondRoundSource('app/src/BottomNav.jsx');
  assert.ok(nav.includes('dc-dock__label'));
  assert.ok(nav.includes('dc-dock-wrap'));
});

test('Zweiter Durchgang: Jetzt üben nutzt ohne KI gespeicherte Aufgaben und bewertet lokal', async () => {
  globalThis.__TAGESKLAR_VARIANT__ = 'public';
  const root = process.cwd();
  const practice = await import(pathToFileURL(path.join(root, 'app/src/practiceRound.js')).href);
  const learningLib = await import(pathToFileURL(path.join(root, 'src/lib/learning.js')).href);
  const entry = { subjectId: 's-math', subjectName: 'Mathematik', topic: 'Statistik', kind: 'learn', minutes: 15 };
  const today = '2026-12-23';
  const now = '2026-12-23T15:00:00.000Z';
  const state = {
    learning: learningLib.normalizeLearning({
      subjects: [{ id: 's-math', name: 'Mathematik' }],
      library: [
        {
          id: 'lib-stat',
          kind: 'mock',
          title: 'Probeprüfung Statistik',
          subjectId: 's-math',
          topic: 'Statistik',
          tasks: [
            {
              id: 'T1',
              topic: 'Statistik',
              prompt: 'Was ist der Median?',
              points: 6,
              answer: 'Der Median ist der mittlere Wert einer sortierten Liste.',
              explanation: 'Sortiere zuerst und nimm die mittlere Position.',
            },
          ],
          durationMinutes: 30,
        },
      ],
      trainerAttempts: [
        {
          id: 'ta-stat',
          runId: 'run-stat',
          subjectId: 's-math',
          topic: 'Statistik',
          prompt: 'Nenne den Mittelwert von 2, 4 und 6.',
          answer: '4',
          explanation: '(2 + 4 + 6) / 3 = 4.',
          points: 6,
          earnedPoints: 4,
        },
      ],
    }),
  };
  const round = practice.buildLocalPracticeRound(state, entry, { today });
  assert.equal(round.mode, 'local');
  assert.equal(round.storedCount, 2);
  assert.equal(round.templateCount, 1);
  assert.equal(round.tasks.length, 3);
  assert.deepEqual(round.tasks.map((task) => task.origin), ['stored', 'stored', 'local']);
  assert.equal(round.tasks[0].prompt, 'Was ist der Median?');
  assert.equal(round.tasks[1].prompt, 'Nenne den Mittelwert von 2, 4 und 6.');
  assert.ok(round.tasks[2].prompt.includes('Statistik'));
  assert.equal(round.note, practice.PRACTICE_LOCAL_NOTE);
  assert.match(practice.localPracticeNote('missing-key'), /^Keine KI verbunden\./);
  assert.match(practice.localPracticeNote('missing-key'), /gespeicherte Aufgaben/);
  assert.equal(practice.localPracticeNote('missing-key', { prefix: false }), practice.PRACTICE_LOCAL_NOTE);

  const answers = Object.fromEntries(round.tasks.map((task) => [task.id, task.answer]));
  const outcome = await practice.evaluatePracticeRound({
    round,
    answers,
    entry,
    subjectName: 'Mathematik',
    local: true,
    today,
    now,
  });
  assert.equal(outcome.usedAi, false);
  assert.equal(outcome.actionUsed, 0);
  assert.equal(outcome.requestTaskCount, 0);
  assert.equal(outcome.view.mode, 'local');
  assert.equal(outcome.attempt.gradingMode, 'local');
  assert.ok(outcome.view.earnedPoints > 0);
  assert.ok(outcome.tasks.every((task) => task.origin === 'stored' || task.origin === 'local'));

  const view = secondRoundSource('app/src/StudyPlanPractice.jsx');
  assert.match(view, /data-practice-mode=\{localMode \? 'local' : 'ai'\}/);
  assert.match(view, /data-practice-local-note="missing-key"/);
  assert.match(view, /localPracticeNote\('missing-key', \{ prefix: false \}\)/);
  assert.match(view, /\{quota && !localMode \? \(/);
  assert.match(view, /Runde ohne KI starten/);
  assert.match(view, /data-practice-local-result/);

  const learningPatch = (await import('../../app/publicViewPatch.js')).PUBLIC_VIEW_PATCHES.find((item) => item.name === 'learning.js');
  const learningPatched = learningPatch.patch(secondRoundSource('src/lib/learning.js'));
  assert.ok(learningPatched.includes("['ai', 'stored', 'local'].includes(item.origin) ? { origin: item.origin } : {}"));
  assert.ok(learningPatched.includes("item.gradingMode === 'local' || item.gradingMode === 'ai' ? { gradingMode: item.gradingMode } : {}"));
});

test('Zweiter Durchgang: TaskOrigin zeigt Fach, Klassenstufe, Thema und Herkunft an allen generierten Aufgaben', async () => {
  const origin = secondRoundSource('app/src/TaskOrigin.jsx');
  assert.ok(origin.includes("if (origin === 'ai') return 'von KI erstellt';"));
  assert.ok(origin.includes("if (origin === 'stored') return 'gespeicherte Aufgabe';"));
  assert.ok(origin.includes("return 'ohne KI erstellt';"));
  assert.match(origin, /Fach: \{parts\.subject\}/);
  assert.match(origin, /Klassenstufe: \{parts\.grade\}/);
  assert.match(origin, /Thema: \{parts\.topic\}/);
  assert.match(origin, /\{parts\.label\}/);
  assert.ok(origin.includes("|| 'nicht angegeben'"));
  assert.match(origin, /data-task-origin-kind=\{parts\.origin\}/);
  const minimumOrigins = {
    'app/src/ExamMode.jsx': 5,
    'app/src/PublicMockExam.jsx': 2,
    'app/src/StudyPlanPractice.jsx': 3,
  };
  for (const [file, minimum] of Object.entries(minimumOrigins)) {
    const source = secondRoundSource(file);
    assert.ok((source.match(/<TaskOrigin/g) || []).length >= minimum, `${file}: TaskOrigin fehlt an einem Zustand`);
  }
  const { PUBLIC_VIEW_PATCHES } = await import('../../app/publicViewPatch.js');
  const trainer = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'LearnTrainer.jsx');
  assert.ok(trainer);
  const patchedTrainer = trainer.patch(secondRoundSource('src/components/learn/LearnTrainer.jsx'));
  assert.ok(patchedTrainer.includes("import TaskOrigin from '../../../app/src/TaskOrigin.jsx';"));
  assert.ok((patchedTrainer.match(/<TaskOrigin/g) || []).length >= 3);
});
// ---------------------------------------------------------------------------
// Dritter Detail-Durchgang: ICS-Import und Seitenhöhen (23.12.2026)
// ---------------------------------------------------------------------------

const round3Source = (file) => readFileSync(path.join(process.cwd(), file), 'utf8');
const r3Line = (...lines) => lines.join('\r\n');
const r3Calendar = (events) =>
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Dayclear Tests//DE',
    'X-WR-CALNAME:Testplan',
    ...events.flatMap((event) => ['BEGIN:VEVENT', ...event, 'END:VEVENT']),
    'END:VCALENDAR',
  ].join('\r\n');

function r3SampleCalendar() {
  return r3Calendar([
    [
      'UID:projekttag-1',
      'DTSTART;VALUE=DATE:20270108',
      'DTEND;VALUE=DATE:20270109',
      'SUMMARY:Projekttag',
    ],
    [
      'UID:klausur-bio-1',
      'DTSTART:20270111T080000',
      'DTEND:20270111T100000',
      'SUMMARY:Klausur Biologie',
      'CATEGORIES:Klausur',
      'LOCATION:Raum B105',
      'DESCRIPTION:Zellbiologie und',
      '  Genetik wiederholen',
    ],
    [
      'UID:test-mathe-1',
      'DTSTART:20270113T080000',
      'DTEND:20270113T090000',
      'SUMMARY:Test Wahrscheinlichkeit',
      'CATEGORIES:Test',
    ],
    [
      'UID:elternabend-1',
      'DTSTART:20270114T180000',
      'DTEND:20270114T193000',
      'SUMMARY:Elternabend mit sehr',
      '  langem Titel',
      'DESCRIPTION:In der Aula',
    ],
    [
      'UID:fussball-1',
      'DTSTART:20270106T170000',
      'DURATION:PT90M',
      'RRULE:FREQ=WEEKLY;COUNT=4',
      'SUMMARY:Fußballtraining',
      'CATEGORIES:Sport',
    ],
    [
      'UID:mathe-tue-1',
      'DTSTART:20270105T073000',
      'DTEND:20270105T081500',
      'RRULE:FREQ=WEEKLY;COUNT=4',
      'EXDATE:20270112T073000',
      'SUMMARY:Mathematik',
      'LOCATION:Raum B105',
      'DESCRIPTION:Stundenplan',
    ],
    [
      'UID:abgesagt-1',
      'DTSTART:20270119T120000',
      'DTEND:20270119T130000',
      'STATUS:CANCELLED',
      'SUMMARY:Klausur Chemie (abgesagt)',
    ],
    [
      'UID:alt-1',
      'DTSTART:20270103T100000',
      'DTEND:20270103T110000',
      'SUMMARY:Schon vorbei',
    ],
    [
      'UID:fern-1',
      'DTSTART:20280601T100000',
      'DTEND:20280601T110000',
      'SUMMARY:Zu weit in der Zukunft',
    ],
  ]);
}

test('Dritter Durchgang: ICS-Import fängt leere, kaputte und unbrauchbare Dateien sauber ab', async () => {
  const { parseIcsCalendar } = await import('../../app/src/icsImport.js');
  const today = '2027-01-04';

  const empty = parseIcsCalendar('', { today });
  assert.equal(empty.ok, false);
  assert.equal(empty.code, 'empty');
  assert.equal(empty.message, 'Die Datei ist leer. Bitte wähle eine ICS-Datei mit Terminen.');
  assert.equal(parseIcsCalendar('   \r\n  ', { today }).code, 'empty');
  assert.equal(parseIcsCalendar(null, { today }).code, 'empty');

  const broken = parseIcsCalendar('Das ist einfach nur Text, kein Kalender.', { today });
  assert.equal(broken.ok, false);
  assert.equal(broken.code, 'not-calendar');
  assert.match(broken.message, /keine gültige ICS-Kalenderdatei/);
  assert.equal(broken.occurrences, undefined);

  const noEvents = parseIcsCalendar(r3Line('BEGIN:VCALENDAR', 'VERSION:2.0', 'END:VCALENDAR'), { today });
  assert.equal(noEvents.ok, false);
  assert.equal(noEvents.code, 'empty-calendar');
  assert.equal(noEvents.message, 'Der Kalender enthält keine Termine.');

  const noDate = parseIcsCalendar(
    r3Calendar([['UID:ohne-datum', 'SUMMARY:Termin ohne Datum']]),
    { today },
  );
  assert.equal(noDate.ok, false);
  assert.equal(noDate.code, 'no-usable');
  assert.match(noDate.message, /keine lesbaren Termine mit Datum/);

  const invalidDate = parseIcsCalendar(
    r3Calendar([['UID:kaputt-datum', 'DTSTART:2027-01-05', 'SUMMARY:Kaputtes Datum']]),
    { today },
  );
  assert.equal(invalidDate.ok, false);
  assert.equal(invalidDate.code, 'no-usable');
  assert.match(invalidDate.message, /keine lesbaren Termine mit Datum/);

  const impossibleDate = parseIcsCalendar(
    r3Calendar([['UID:unmoeglich', 'DTSTART:20270231T080000', 'DTEND:20270231T090000', 'SUMMARY:31. Februar']]),
    { today },
  );
  assert.equal(impossibleDate.ok, false);
  assert.equal(impossibleDate.code, 'no-usable');
  assert.match(impossibleDate.message, /keine lesbaren Termine mit Datum/, 'Unmögliche Kalenderdaten zählen als übersprungen.');

  const mixed = parseIcsCalendar(
    r3Calendar([
      ['UID:kaputt-start', 'DTSTART:kaputt', 'SUMMARY:Kaputter Start'],
      ['UID:ok-termin', 'DTSTART:20270105T080000', 'DTEND:20270105T090000', 'SUMMARY:Guter Termin'],
    ]),
    { today },
  );
  assert.equal(mixed.ok, true);
  assert.equal(mixed.skipped, 1, 'Ein kaputtes DTSTART wird als übersprungen gezählt.');
  assert.deepEqual(mixed.occurrences.map((entry) => entry.title), ['Guter Termin']);

  const cancelledOnly = parseIcsCalendar(
    r3Calendar([
      ['UID:c1', 'DTSTART:20270105T080000', 'DTEND:20270105T090000', 'STATUS:CANCELLED', 'SUMMARY:Klausur Ausfall'],
    ]),
    { today },
  );
  assert.equal(cancelledOnly.ok, false);
  assert.equal(cancelledOnly.code, 'no-usable');
  assert.match(cancelledOnly.message, /keine lesbaren Termine mit Datum/);

  const outside = parseIcsCalendar(
    r3Calendar([['UID:alt', 'DTSTART:20260101T100000', 'DTEND:20260101T110000', 'SUMMARY:Alt']]),
    { today },
  );
  assert.equal(outside.ok, false);
  assert.equal(outside.code, 'no-usable');
  assert.equal(outside.message, 'Im Kalender stehen keine Termine im übernehmbaren Zeitraum.');
});

test('Dritter Durchgang: ICS-Parser liest Wiederholungen, EXDATE, Dauer, UTC und entfernt Abgesagtes', async () => {
  const { parseIcsCalendar } = await import('../../app/src/icsImport.js');
  const parsed = parseIcsCalendar(r3SampleCalendar(), { today: '2027-01-04' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.calendarName, 'Testplan');
  assert.equal(parsed.windowStart, '2027-01-04');
  assert.equal(parsed.windowEnd, '2028-02-08');
  assert.equal(parsed.skipped, 1, 'Die abgesagte Klausur wird übersprungen.');

  const titles = parsed.occurrences.map((entry) => entry.title);
  assert.equal(titles.includes('Klausur Chemie (abgesagt)'), false);
  assert.equal(titles.includes('Schon vorbei'), false);
  assert.equal(titles.includes('Zu weit in der Zukunft'), false);

  const football = parsed.occurrences.filter((entry) => entry.title === 'Fußballtraining');
  assert.deepEqual(
    football.map((entry) => entry.date),
    ['2027-01-06', '2027-01-13', '2027-01-20', '2027-01-27'],
  );
  assert.ok(football.every((entry) => entry.start === '17:00' && entry.end === '18:30'));

  const math = parsed.occurrences.filter((entry) => entry.title === 'Mathematik');
  assert.deepEqual(
    math.map((entry) => entry.date),
    ['2027-01-05', '2027-01-19', '2027-01-26'],
    'EXDATE entfernt den 12. Januar; COUNT zählt die Serienkandidaten davor (RFC 5545).',
  );
  assert.ok(math.every((entry) => entry.start === '07:30' && entry.end === '08:15' && entry.recurring));

  const folded = parsed.occurrences.find((entry) => entry.title === 'Elternabend mit sehr langem Titel');
  assert.ok(folded, 'Gefaltete ICS-Zeilen werden zusammengesetzt.');
  assert.ok(folded.description.includes('In der Aula'));

  const exam = parsed.occurrences.find((entry) => entry.title === 'Klausur Biologie');
  assert.ok(exam);
  assert.equal(exam.date, '2027-01-11');
  assert.equal(exam.start, '08:00');
  assert.equal(exam.end, '10:00');
  assert.ok(exam.description.includes('Zellbiologie und Genetik wiederholen'));

  const allDay = parsed.occurrences.find((entry) => entry.title === 'Projekttag');
  assert.ok(allDay);
  assert.equal(allDay.allDay, true);
  assert.equal(allDay.start, '');
  assert.equal(allDay.date, '2027-01-08');

  const utc = parseIcsCalendar(
    r3Calendar([
      [
        'UID:utc-1',
        'DTSTART:20270115T150000Z',
        'DTEND:20270115T160000Z',
        'SUMMARY:Sprechstunde',
      ],
    ]),
    { today: '2027-01-04' },
  );
  assert.equal(utc.ok, true);
  const localStart = new Date(Date.UTC(2027, 0, 15, 15, 0, 0));
  const localEnd = new Date(Date.UTC(2027, 0, 15, 16, 0, 0));
  const pad = (value) => String(value).padStart(2, '0');
  const expectedDate = `${localStart.getFullYear()}-${pad(localStart.getMonth() + 1)}-${pad(localStart.getDate())}`;
  const expectedStart = `${pad(localStart.getHours())}:${pad(localStart.getMinutes())}`;
  const expectedEnd = `${pad(localEnd.getHours())}:${pad(localEnd.getMinutes())}`;
  assert.equal(utc.occurrences[0].date, expectedDate);
  assert.equal(utc.occurrences[0].start, expectedStart);
  assert.equal(utc.occurrences[0].end, expectedEnd);
});

test('Dritter Durchgang: ICS-Vorschau erkennt Klausuren, Stundenplan, neue Fächer und Duplikate', async () => {
  const { ICS_SOURCE, ICS_SOURCE_LABEL, parseIcsCalendar, planIcsImport } = await import(
    '../../app/src/icsImport.js'
  );
  const today = '2027-01-04';
  const parsed = parseIcsCalendar(r3SampleCalendar(), { today });
  const state = {
    events: [
      { id: 'ev-existing', title: 'Elternabend mit sehr langem Titel', date: '2027-01-14', start: '18:00', end: '19:30' },
    ],
    timetable: {},
    learning: {
      subjects: [
        { id: 'subject-math', name: 'Mathematik', color: 'blue' },
        { id: 'subject-physics', name: 'Physik', color: 'teal' },
      ],
      exams: [
        {
          id: 'exam-existing',
          title: 'Arbeit: Test Wahrscheinlichkeit',
          date: '2027-01-13',
          subjectId: 'subject-math',
        },
      ],
    },
  };
  const plan = planIcsImport(parsed, { today, state, now: '2027-01-04T08:00:00.000Z' });
  assert.equal(plan.ok, true);
  assert.equal(plan.sourceLabel, ICS_SOURCE_LABEL);
  assert.equal(plan.sourceLabel, 'aus Kalender importiert');
  assert.equal(plan.skipped, 1);
  assert.equal(plan.today, today);

  assert.equal(plan.items.events.length, 6, 'Projekttag, Elternabend und 4× Fußballtraining.');
  assert.equal(plan.items.exams.length, 2);
  assert.equal(plan.items.timetable.length, 1, 'Wiederkehrende Wochenstunden werden zu einem Slot gebündelt.');
  assert.deepEqual(plan.counts, {
    events: { new: 5, duplicate: 1 },
    exams: { new: 1, duplicate: 1 },
    timetable: { new: 1, duplicate: 0 },
    subjectsNew: 1,
  });
  assert.equal(plan.totalNew, 7);
  assert.equal(plan.totalDuplicates, 2);
  assert.equal(plan.newSubjects.length, 1);
  assert.equal(plan.newSubjects[0].name, 'Biologie');
  assert.equal(plan.newSubjects[0].id, 'subject-ics-biologie');
  assert.ok(plan.newSubjects[0].color);

  const bioExam = plan.items.exams.find((item) => !item.duplicate);
  assert.equal(bioExam.kind, 'exam');
  assert.equal(bioExam.title, 'Klausur Biologie');
  assert.equal(bioExam.date, '2027-01-11');
  assert.equal(bioExam.subjectId, 'subject-ics-biologie');
  assert.equal(bioExam.subjectName, 'Biologie');
  assert.equal(bioExam.newSubject, true);
  assert.equal(bioExam.source, ICS_SOURCE);
  assert.equal(bioExam.sourceLabel, ICS_SOURCE_LABEL);
  assert.equal(bioExam.type, 'klassenarbeit');
  assert.match(bioExam.note, /Raum B105/);

  const duplicateExam = plan.items.exams.find((item) => item.duplicate);
  assert.equal(duplicateExam.title, 'Test Wahrscheinlichkeit');
  assert.equal(duplicateExam.duplicateOf, 'Klausur schon vorhanden');
  assert.equal(duplicateExam.newSubject, false);

  const duplicateEvent = plan.items.events.find((item) => item.duplicate);
  assert.equal(duplicateEvent.title, 'Elternabend mit sehr langem Titel');
  assert.equal(duplicateEvent.duplicateOf, 'Termin schon vorhanden');

  const projekttag = plan.items.events.find((item) => item.title === 'Projekttag');
  assert.equal(projekttag.allDay, true);
  assert.equal(projekttag.start, '');
  assert.equal(projekttag.end, '');
  assert.equal(projekttag.sourceLabel, ICS_SOURCE_LABEL);

  const football = plan.items.events.filter((item) => item.title === 'Fußballtraining');
  assert.equal(football.length, 4);
  assert.ok(football.every((item) => item.start === '17:00' && item.end === '18:30' && !item.duplicate));

  const slot = plan.items.timetable[0];
  assert.equal(slot.kind, 'timetable');
  assert.equal(slot.day, 'tue');
  assert.equal(slot.start, '07:30');
  assert.equal(slot.end, '08:15');
  assert.equal(slot.subject, 'Mathematik');
  assert.equal(slot.room, 'B105');
  assert.equal(slot.duplicate, false);
  assert.equal(slot.source, ICS_SOURCE);
  assert.equal(slot.sourceLabel, ICS_SOURCE_LABEL);
  assert.equal(slot.meta, 'TUE 07:30–08:15 · Raum B105');
});

test('Dritter Durchgang: ICS-Übernahme speichert nur Neue mit Herkunft, Reimport findet alles doppelt', async () => {
  const { ICS_SOURCE, ICS_SOURCE_LABEL, parseIcsCalendar, planIcsImport, mergeIcsPlan } = await import(
    '../../app/src/icsImport.js'
  );
  const today = '2027-01-04';
  const parsed = parseIcsCalendar(r3SampleCalendar(), { today });
  const state = {
    events: [
      { id: 'ev-existing', title: 'Elternabend mit sehr langem Titel', date: '2027-01-14', start: '18:00', end: '19:30' },
    ],
    timetable: { mon: [{ id: 'tt-existing', subject: 'Englisch', start: '08:00', end: '08:45', room: 'A1' }] },
    learning: {
      subjects: [
        { id: 'subject-math', name: 'Mathematik', color: 'blue' },
        { id: 'subject-physics', name: 'Physik', color: 'teal' },
      ],
      exams: [
        { id: 'exam-existing', title: 'Arbeit: Test Wahrscheinlichkeit', date: '2027-01-13', subjectId: 'subject-math' },
      ],
    },
  };
  const plan = planIcsImport(parsed, { today, state, now: '2027-01-04T08:00:00.000Z' });
  const before = JSON.stringify(state);
  const merged = mergeIcsPlan(state, plan, {}, '2027-01-04T08:05:00.000Z');
  assert.equal(JSON.stringify(state), before, 'mergeIcsPlan darf den Ausgangszustand nicht verändern.');
  assert.deepEqual(merged.summary, { events: 5, exams: 1, timetable: 1, subjects: 1, skippedDuplicates: 2 });

  const events = merged.changes.events;
  assert.equal(events.length, 6);
  assert.ok(events.some((entry) => entry.id === 'ev-existing' && entry.source === undefined));
  const importedEvents = events.filter((entry) => entry.source === ICS_SOURCE);
  assert.equal(importedEvents.length, 5);
  for (const entry of importedEvents) {
    assert.equal(entry.sourceLabel, ICS_SOURCE_LABEL);
    assert.ok(entry.externalId);
    assert.equal(entry.importedAt, '2027-01-04T08:05:00.000Z');
  }
  const projekttag = importedEvents.find((entry) => entry.title === 'Projekttag');
  assert.equal(projekttag.start, '');
  assert.equal(projekttag.end, '');
  assert.equal(projekttag.allDay, true);

  const exams = merged.changes.learning.exams;
  assert.equal(exams.length, 2);
  assert.ok(exams.some((entry) => entry.id === 'exam-existing'));
  const importedExam = exams.find((entry) => entry.source === ICS_SOURCE);
  assert.equal(importedExam.title, 'Klausur Biologie');
  assert.equal(importedExam.subjectId, 'subject-ics-biologie');
  assert.equal(importedExam.sourceLabel, ICS_SOURCE_LABEL);
  assert.equal(importedExam.externalId, 'klausur-bio-1:2027-01-11:08:00:0');
  assert.equal(importedExam.type, 'klassenarbeit');
  assert.equal(importedExam.createdAt, '2027-01-04T08:05:00.000Z');

  const subjects = merged.changes.learning.subjects;
  assert.equal(subjects.length, 3);
  const bio = subjects.find((entry) => entry.id === 'subject-ics-biologie');
  assert.equal(bio.name, 'Biologie');
  assert.equal(bio.createdAt, '2027-01-04T08:05:00.000Z');
  assert.ok(bio.color);

  const timetable = merged.changes.timetable;
  assert.equal(timetable.mon.length, 1, 'Bestehende Stunden bleiben erhalten.');
  assert.equal(timetable.tue.length, 1);
  const lesson = timetable.tue[0];
  assert.equal(lesson.subject, 'Mathematik');
  assert.equal(lesson.room, 'B105');
  assert.equal(lesson.start, '07:30');
  assert.equal(lesson.end, '08:15');
  assert.equal(lesson.source, ICS_SOURCE);
  assert.equal(lesson.sourceLabel, ICS_SOURCE_LABEL);
  assert.ok(lesson.externalId);

  // Reimport auf dem aktualisierten Zustand: alles ist doppelt.
  const nextState = {
    ...state,
    events: merged.changes.events,
    timetable: merged.changes.timetable,
    learning: merged.changes.learning,
  };
  const again = planIcsImport(parsed, { today, state: nextState });
  assert.equal(again.totalNew, 0);
  assert.equal(again.totalDuplicates, 9, '6 Termine, 2 Klausuren und 1 Wochenstunde sind bekannt.');
  assert.equal(again.newSubjects.length, 0);
  const secondMerge = mergeIcsPlan(nextState, again, {}, '2027-01-04T08:10:00.000Z');
  assert.deepEqual(secondMerge.summary, { events: 0, exams: 0, timetable: 0, subjects: 0, skippedDuplicates: 9 });
  assert.equal(secondMerge.changes.events.length, 6);
  assert.equal(secondMerge.changes.learning.exams.length, 2);
  assert.equal(secondMerge.changes.timetable.tue.length, 1);

  // Gruppen-Auswahl: nur gewählte Gruppen werden übernommen, neue Fächer nur mit Klausuren.
  const noEvents = mergeIcsPlan(state, plan, { events: false });
  assert.equal(noEvents.summary.events, 0);
  assert.equal(noEvents.summary.exams, 1);
  assert.equal(noEvents.summary.timetable, 1);
  assert.equal(noEvents.summary.subjects, 1);
  assert.equal(noEvents.changes.events.length, 1);
  assert.equal(noEvents.changes.events[0].id, 'ev-existing');

  const noExams = mergeIcsPlan(state, plan, { exams: false });
  assert.equal(noExams.summary.exams, 0);
  assert.equal(noExams.summary.subjects, 0);
  assert.equal(noExams.summary.events, 5);
  assert.equal(noExams.summary.timetable, 1);
  assert.equal(noExams.changes.learning.subjects.length, 2);
  assert.equal(noExams.changes.learning.exams.length, 1);
});

test('Dritter Durchgang: ICS-Import bleibt auf dem Gerät und zeigt die Herkunft überall an', async () => {
  const panel = round3Source('app/src/IcsImportPanel.jsx');
  const ics = round3Source('app/src/icsImport.js');
  assert.match(panel, /<details[^>]*data-ics-import/);
  assert.match(panel, /accept="\.ics,text\/calendar"/);
  assert.match(panel, /data-ics-file/);
  assert.match(panel, /data-ics-url/);
  assert.match(panel, /data-ics-load-link/);
  assert.match(panel, /data-ics-preview/);
  assert.match(panel, /data-ics-apply/);
  assert.match(panel, /data-ics-result/);
  assert.match(panel, /data-ics-error/);
  assert.match(panel, /ICS_SOURCE_LABEL/);
  assert.match(panel, /webcal:/);
  assert.match(panel, /AbortController/);
  assert.match(panel, /Kein Server und keine WebUntis-Zugangsdaten/);
  assert.match(panel, /Doppelte Einträge werden erkannt/);
  assert.equal((panel.match(/\bfetch\(/g) || []).length, 1, 'Nur der ausdrücklich angeforderte Link-Abruf nutzt fetch.');
  assert.match(panel, /fetch\(parsedUrl\.href/);
  assert.doesNotMatch(panel, /XMLHttpRequest|WebSocket|name=["']password|type=["']password/i);
  assert.equal(panel.includes('webuntis.com'), false, 'Kein Aufruf eines WebUntis-Servers.');

  assert.equal(ics.includes('fetch('), false, 'Der Parser und die Übernahme arbeiten rein lokal.');
  assert.equal(ics.includes('XMLHttpRequest'), false);
  assert.equal(ics.includes('localStorage'), false);
  assert.equal(ics.includes('webuntis.com'), false);
  assert.ok(ics.includes("export const ICS_SOURCE = 'ics-import';"));
  assert.ok(ics.includes("export const ICS_SOURCE_LABEL = 'aus Kalender importiert';"));

  const calendar = round3Source('app/src/CalendarView.jsx');
  assert.match(calendar, /import IcsImportPanel from '\.\/IcsImportPanel\.jsx';/);
  assert.match(calendar, /<IcsImportPanel[\s\S]{0,220}today=\{today\}[\s\S]{0,120}onImport=\{onImportIcs\}/);
  assert.match(calendar, /data-calendar-origin="ics"/);
  assert.ok(calendar.includes('aus Kalender importiert'), 'Kalender zeigt die Herkunft im Klartext.');

  const app = readAppSource();
  assert.match(app, /const \{ mergeIcsPlan \} = await import\('\.\/icsImport\.js'\);/);
  assert.match(app, /const applyIcsImport = async \(plan, selection\) => \{/);
  assert.match(app, /mergeIcsPlan\(state, plan, selection, nowIso\(\)\)/);
  assert.match(app, /onImportIcs=\{applyIcsImport\}/);

  const settings =
    round3Source('app/src/PublicSettingsView.jsx') + round3Source('app/src/settings/LegalSection.jsx');
  for (const phrase of [
    'ICS-Datei oder ICS-Link importieren',
    'Vorschau vor dem Übernehmen',
    'alles auf dem Gerät',
    'direkte WebUntis-Anmeldung mit Zugangsdaten',
    'nur in',
    'PC-App',
    'nicht in Dayclear',
  ]) {
    assert.ok(settings.includes(phrase), `Rechtliches muss ehrlich erklären: ${phrase}`);
  }

  const { PUBLIC_VIEW_PATCHES } = await import('../../app/publicViewPatch.js');
  const patched = (name) => {
    const entry = PUBLIC_VIEW_PATCHES.find((item) => item.name === name);
    assert.ok(entry, `Patch ${name} fehlt`);
    return entry.patch(round3Source(entry.file));
  };
  assert.ok(patched('LearnExams.jsx').includes('data-exam-origin="ics"'));
  assert.ok(patched('LearnExams.jsx').includes("exam.source === 'ics-import'"));
  const timetable = patched('Timetable.jsx');
  assert.ok(timetable.includes('data-timetable-import-hint'));
  assert.ok(timetable.includes('data-timetable-origin="ics"'));
  assert.ok(timetable.includes("lesson.source === 'ics-import'"));
  assert.ok(timetable.includes('ICS-Datei oder Link'));
  const learningPatch = patched('learning.js');
  assert.ok(learningPatch.includes("source: item.source === 'ics-import' ? 'ics-import' : 'local'"));
  assert.ok(learningPatch.includes('externalId: cleanLine(item.externalId, 160) || null'));

  const tutorial = round3Source('src/views/Timetable.jsx');
  assert.ok(tutorial.includes('Stunde hinzufügen'), 'Bestehende Stundenplan-Funktion bleibt erhalten.');
});

test('Dritter Durchgang: Seitenhöhen – Quell- und CSS-Regression für Kacheln, Klappbereiche und Deckel (Browserwerte siehe Bericht)', async () => {
  const today = round3Source('app/src/TodayPage.jsx');
  assert.match(today, /data-today-sub=\{moreView\}/);
  for (const view of ['exam', 'week', 'readiness', 'overview']) {
    assert.ok(today.includes(`moreView === '${view}'`), `Heute-Unteransicht ${view} fehlt`);
  }
  assert.equal((today.match(/name="dc-today-details"/g) || []).length, 2, 'Heute-Klappbereiche sind exklusiv.');
  assert.ok(today.includes('data-today-tile="exam"'));
  assert.ok(today.includes('data-today-tile="week"'));
  assert.ok(today.includes('data-today-tile="readiness"'));
  assert.ok(today.includes('data-today-tile="overview"'));

  const week = round3Source('app/src/WeekAhead.jsx');
  assert.match(week, /className="dc-fold dc-week-ahead__group"/);
  assert.match(week, /name="dc-week-groups"/);
  assert.match(week, /data-week-ahead-group=\{kind\}/);
  assert.doesNotMatch(week, /<details[^>]*\bopen\b/);

  const pro = round3Source('app/src/ProView.jsx');
  assert.match(pro, /<details className="dc-plan-details" name="dc-pro" data-plan-details=\{plan\.id\}>/);
  assert.match(pro, /<details className="dc-fold dc-pro-explain glass" name="dc-pro" data-pro-explain>/);
  assert.ok(pro.includes('AI_PLANS.map((plan) =>'), 'Alle vier Pläne bleiben sichtbar.');
  assert.doesNotMatch(pro, /<details[^>]*data-plan-details[^>]*\bopen\b/);

  const topics = round3Source('app/src/SubjectTopics.jsx');
  assert.match(topics, /<details className="dc-fold dc-topic-overview glass" name="dc-learn-panel" data-topic-overview-details>/);
  assert.match(topics, /className="dc-fold dc-subject-topics"/);
  assert.match(topics, /name="dc-learn-panel"/);
  assert.match(topics, /<details className="dc-fold dc-topic-week" name="dc-learn-week" data-topic-week-details=\{subjectId\}>/);
  assert.match(topics, /TOPIC_STATUS_LABELS/);
  assert.match(topics, /dc-topic-week/);

  const plan = round3Source('app/src/StudyPlanView.jsx');
  assert.match(plan, /className="dc-fold dc-plan-weak" name="dc-plan-panels" data-plan-panel="weak"/);
  assert.match(plan, /className="dc-fold dc-plan-days-details" name="dc-plan-panels" data-plan-panel="days"/);
  assert.ok(plan.includes('Plan ändern'), 'Lernplan-Funktionen bleiben erhalten.');
  assert.ok(plan.includes('Heute ausfallen lassen'));
  assert.ok(plan.includes('Prüfung: {subject?.name'));

  const { PUBLIC_VIEW_PATCHES } = await import('../../app/publicViewPatch.js');
  const patched = (name) => {
    const entry = PUBLIC_VIEW_PATCHES.find((item) => item.name === name);
    assert.ok(entry, `Patch ${name} fehlt`);
    return entry.patch(round3Source(entry.file));
  };
  const trainer = patched('LearnTrainer.jsx');
  assert.equal((trainer.match(/name="dc-trainer-panels"/g) || []).length, 5, 'Trainer-Panels: heute, Paket, Fortschritt, Themen, Lösungen.');
  for (const panel of ['today', 'package', 'progress', 'topics', 'solutions']) {
    assert.ok(trainer.includes(`data-trainer-panel="${panel}"`), `Trainer-Panel ${panel} fehlt`);
  }
  assert.ok(trainer.includes('Nächster sinnvoller Schritt') || trainer.includes('Prüfung schreiben'));
  assert.equal((trainer.match(/<TaskOrigin/g) || []).length >= 3, true, 'Aufgaben-Herkunft bleibt erhalten.');

  const learn = patched('LearnView.jsx');
  assert.match(learn, /<details className="dc-fold dc-learn-overview" data-learn-overview>/);
  assert.ok(learn.includes('<LearnSubjects'));
  assert.ok(learn.includes('data-learn-overview'));

  const methods = patched('LearnMethods.jsx');
  assert.ok(methods.includes('name="dc-method-cards"'));
  assert.ok(methods.includes('data-method-card={method.id}'));
  assert.ok(methods.includes('LEARNING_METHODS.map((method) =>'), 'Alle Lernmethoden bleiben erhalten.');
  assert.ok(methods.includes('method.steps.map'));

  const progress = patched('LearnProgress.jsx');
  assert.equal((progress.match(/name="dc-progress-panels"/g) || []).length, 2, 'Verlauf und Fächer sind exklusiv.');
  assert.ok(progress.includes('data-progress-panel="history"'));
  assert.ok(progress.includes('data-progress-panel={entry.subject.id}'));
  assert.ok(progress.includes('learn-progress-stats'), 'Statistik-Karten bleiben erhalten.');
  assert.ok(progress.includes('learn-history'), '14-Tage-Verlauf bleibt erhalten.');
  assert.ok(progress.includes('Ohne Fach'));

  const css = round3Source('app/src/public.css');
  assert.match(css, /details\.dc-fold \{/);
  assert.match(css, /details\.dc-plan-days-details\[open\] > \.dc-plan-days \{\s*max-height: 620px;\s*overflow-y: auto;/);
  assert.match(
    css,
    /html\[data-design='dayclear'\] \.learn-cards-list,\s*html\[data-design='dayclear'\] \.projects-grid,\s*html\[data-design='dayclear'\] \.weekly-list,\s*html\[data-design='dayclear'\] \.topics-grid \{\s*max-height: none;\s*overflow: visible;/,
    'Die vier gedeckelten Scrolllisten sind ohne Deckel und ohne verschachteltes Scrollen.',
  );
  assert.match(css, /\.dc-card-fold > summary \{/);
  assert.match(css, /details\.dc-project-fold \{/);
  assert.match(css, /\.weekly-day__fold > summary \{/);
  assert.match(css, /\.topics-more > summary \{/);
  assert.match(css, /\.dc-today-sub:has\(\[data-today-view-panel\]\[open\]\) \.dc-today-sub__head/);
  assert.match(css, /\.dc-today-sub details\.dc-today-closure > summary/);
  assert.match(css, /\.dc-today-sub details\.dc-today-closure\[open\] > \.day-closure/);
  assert.match(css, /\.dc-today-sub:has\(\[data-today-overview-panel\]\[open\]\) \.dc-today-sub__head/);
  assert.equal(
    /\.dc-today-sub[^{}]*\.day-closure[^{}]*\{[^}]*display:\s*none/s.test(css) ||
      /\.dc-today-sub[^{}]*\.today-streak[^{}]*\{[^}]*display:\s*none/s.test(css),
    false,
    'Tagesabschluss und Serie dürfen in der Tagesübersicht nicht ausgeblendet werden.',
  );
  assert.match(css, /\.dc-plan-view:has\(\[data-plan-panel\]\[open\]\) \.dc-plan__top/);
  assert.match(css, /\.pro-view:has\(details\[data-plan-details\]\[open\]\) \.pro-hero/);
  assert.match(css, /\.learn-trainer:has\(\.dc-trainer-panel\[open\]\) \.learn-trainer-hero/);
  assert.match(css, /\.learn-view:has\(\.dc-learn-overview\[open\]\) \.learn-tabs/);
  assert.match(css, /\.learn-view:has\(\.dc-topic-overview\[open\]\) \.learn-tabs/);
  assert.match(css, /\.learn-view:has\(\.dc-subject-topics\[open\]\) \.learn-tabs/);
  assert.match(css, /\.learn-panel:has\(\[data-progress-panel\]\[open\]\) \.learn-progress-stats/);
  assert.match(css, /\.dc-today-sub:has\(\.dc-week-ahead__group\[open\]\) \.dc-today-sub__head/);
  assert.match(css, /\.dc-week-ahead__groups:has\(\[data-week-ahead-group\]\[open\]\)/);
  assert.match(css, /\.dc-today-sub__body \{/);
  assert.ok(
    (css.match(/overflow-y: auto/g) || []).length >= 3,
    'Lange Listen bleiben in gedeckelten Scrollbereichen erreichbar.',
  );

  // Tagesabschluss bleibt als sichtbarer Klappbereich, die Serie bleibt sichtbar.
  const patchedTodayView = patched('TodayView.jsx');
  assert.ok(patchedTodayView.includes('data-today-overview-panel="closure"'));
  assert.ok(patchedTodayView.includes('name="dc-today-overview-panels"'));
  assert.ok(patchedTodayView.includes('<strong>Tagesabschluss</strong>'));
  assert.ok(patchedTodayView.includes('today-streak glass tone-amber'));
  assert.ok(patchedTodayView.includes('StreakNote') || patchedTodayView.includes('streakNote'));
  assert.equal(patchedTodayView.includes('<details className="dc-fold dc-today-closure"'), true);
  const todayView = round3Source('src/views/TodayView.jsx');
  assert.ok(todayView.includes('day-closure'));
  assert.ok(todayView.includes('today-streak'));
  const topicsView = round3Source('app/src/TopicsView.jsx');
  assert.match(topicsView, /const VISIBLE_PACKAGES = 4;/);
  assert.match(topicsView, /const visiblePackages = TOPIC_PACKAGES\.slice\(0, VISIBLE_PACKAGES\);/);
  assert.match(topicsView, /const morePackages = TOPIC_PACKAGES\.slice\(VISIBLE_PACKAGES\);/);
  assert.match(topicsView, /data-topic-package=\{pkg\.id\}/);
  assert.match(topicsView, /data-topic-package-open=\{pkg\.id\}/);
  assert.match(topicsView, /data-topics-more/);
  assert.match(topicsView, /data-topic-package-modal=\{openPackage\.id\}/);
  assert.ok(topicsView.includes('TOPIC_PACKAGES.find'), 'Alle 18 Themenpakete bleiben erreichbar.');
  assert.ok(topicsView.includes('morePackages.map'));
  const projectsView = round3Source('src/views/ProjectsView.jsx');
  assert.ok(projectsView.includes('projects-grid'));
  const weeklyView = round3Source('src/views/WeeklyView.jsx');
  assert.ok(weeklyView.includes('weekly-list'));
  const planSource = round3Source('app/src/StudyPlanView.jsx');
  assert.ok(planSource.includes('dc-plan-today'));
  assert.ok(planSource.includes('dc-plan-readiness'));
  assert.ok(planSource.includes('dc-plan-reset') || planSource.includes('Plan ändern'));
});

test('Vierter Durchgang: Fokus-Timer, Browser-Hinweise, Aufgabenformular und Klappbereiche', async () => {
  const { advanceFocusSession, sessionTotals, focusBlockMessage, rhythmById } = await import(
    '../../app/src/focusTimer.js'
  );
  assert.equal(rhythmById('25').focusMinutes, 25);
  assert.equal(rhythmById('50').breakMinutes, 10);

  const t0 = 1_000_000;
  const start = {
    running: true,
    phase: 'focus',
    rhythmId: '25',
    phaseBaseMs: 0,
    phaseStartedAt: t0,
    completedFocusMs: 0,
    completedBreakMs: 0,
    startedAtIso: '2026-12-23T10:00:00.000Z',
  };

  const tick = advanceFocusSession(start, t0 + 30_000);
  assert.equal(tick.changed, false, 'Ein normaler Tick vor Phasenende aendert nichts.');
  assert.equal(tick.session, start);

  const blockDone = advanceFocusSession(start, t0 + 25 * 60_000);
  assert.equal(blockDone.changed, true);
  assert.equal(blockDone.focusBlocksCompleted, 1);
  assert.equal(blockDone.breakBlocksCompleted, 0);
  assert.equal(blockDone.session.phase, 'break');
  assert.equal(blockDone.session.completedFocusMs, 1_500_000);
  assert.equal(blockDone.session.phaseBaseMs, 0);
  assert.equal(blockDone.focusBlockMs, 1_500_000);
  const breakMessage = focusBlockMessage(blockDone);
  assert.equal(breakMessage.title, 'Fokusblock beendet');
  assert.match(breakMessage.meta, /25 Min\. Fokus geschafft\. 5 Min\. Pause läuft\./);

  const breakDone = advanceFocusSession(blockDone.session, t0 + 30 * 60_000 + 1_000);
  assert.equal(breakDone.breakBlocksCompleted, 1);
  assert.equal(breakDone.focusBlocksCompleted, 0);
  assert.equal(breakDone.session.phase, 'focus');
  assert.equal(breakDone.session.completedBreakMs, 300_000);
  assert.equal(breakDone.session.completedFocusMs, 1_500_000);
  assert.equal(breakDone.session.phaseBaseMs, 1_000);

  const multi = advanceFocusSession(start, t0 + 61 * 60_000);
  assert.equal(multi.focusBlocksCompleted, 2, 'Mehrere Bloecke nacheinander werden aufgeholt.');
  assert.equal(multi.breakBlocksCompleted, 2);
  assert.equal(multi.session.phase, 'focus');
  assert.equal(multi.session.completedFocusMs, 3_000_000);
  assert.equal(multi.session.completedBreakMs, 600_000);
  assert.equal(multi.session.phaseBaseMs, 60_000);
  assert.equal(multi.focusBlockMs, 3_000_000);
  const afterBreakMessage = focusBlockMessage(multi);
  assert.match(
    afterBreakMessage.meta,
    /50 Min\. Fokus in 2 Blöcken geschafft\. Die Pause ist vorbei – weiter mit Fokus\./,
    'Auch nach aufgeholten Blöcken nennt der Sammelhinweis die tatsächliche Minutenzahl.',
  );
  const catchingBreak = advanceFocusSession(start, t0 + 58 * 60_000);
  assert.equal(catchingBreak.focusBlocksCompleted, 2);
  assert.equal(catchingBreak.session.phase, 'break');
  const catchingMessage = focusBlockMessage(catchingBreak);
  assert.match(catchingMessage.meta, /50 Min\. Fokus in 2 Blöcken geschafft\. 2 Min\. Pause läuft\./);

  const half = sessionTotals(start, t0 + 10 * 60_000);
  assert.equal(half.focusMs, 600_000);
  assert.equal(half.breakMs, 0);
  assert.equal(half.phaseElapsedMs, 600_000);
  assert.equal(half.phaseLimitMs, 1_500_000);
  assert.equal(sessionTotals(null, t0).focusMs, 0);

  const cached = advanceFocusSession(multi.session, t0 + 61 * 60_000 + 20_000);
  assert.equal(cached.changed, false, 'Ein zweiter Tick zaehlt denselben Fortschritt nicht doppelt.');
  assert.equal(focusBlockMessage(cached), null);

  const { PUBLIC_VIEW_PATCHES } = await import('../../app/publicViewPatch.js');
  const patched = (name) => {
    const entry = PUBLIC_VIEW_PATCHES.find((item) => item.name === name);
    assert.ok(entry, `Patch ${name} fehlt`);
    return entry.patch(round3Source(entry.file));
  };

  const timer = patched('StudyTimer.jsx');
  assert.ok(timer.includes('advanceFocusSession'));
  assert.ok(timer.includes('sessionTotals'));
  assert.ok(timer.includes('focusBlockMessage'));
  assert.ok(timer.includes('getNotificationPipeline'));
  assert.ok(!timer.includes('showBrowserNotification'), 'Fokusblock nutzt denselben Weg wie Erinnerungen.');
  assert.ok(timer.includes("addEventListener('visibilitychange'"));
  assert.ok(timer.includes("addEventListener('focus'"));
  assert.ok(timer.includes('data-timer-block-notice'));
  assert.ok(timer.includes('notifiedBlockRef.current !== message.key'));
  assert.match(
    timer,
    /const pauseSession = \(\) => \{[\s\S]{0,900}focusBlockMessage\(advanced\)[\s\S]{0,600}getNotificationPipeline\(\)\.dispatch\(\[message\]\)/,
    'Pause genau an der Blockgrenze meldet den fertigen Block weiter.',
  );

  const settingsData = patched('settings.js');
  assert.match(settingsData, /browserNotificationsEnabled: true/);
  assert.match(settingsData, /browserNotificationsEnabled:\s*bool\(/);
  const reminders = patched('reminders.js');
  assert.ok(reminders.includes('!window.Notification'));
  assert.ok(reminders.includes('browserNotificationsEnabled === false'));
  assert.ok(reminders.includes("window.Notification.permission !== 'granted'"));
  assert.ok(
    reminders.includes("item.kind !== 'task' && item.kind !== 'focus'"),
    'System-Hinweise bleiben auf fällige Aufgaben und Fokusblöcke begrenzt.',
  );
  assert.match(reminders, /export function notificationPermission\(\)/);
  assert.match(reminders, /export async function requestNotificationPermission\(\)/);

  const publicSettings =
    round3Source('app/src/PublicSettingsView.jsx') + round3Source('app/src/settings/RemindersSection.jsx');
  assert.ok(publicSettings.includes('Browser-Benachrichtigungen'));
  assert.ok(publicSettings.includes('data-notification-request'));
  assert.ok(publicSettings.includes('SettingsSwitch'));
  assert.ok(publicSettings.includes('toggleBrowserNotifications'));
  assert.ok(publicSettings.includes('Nicht unterstützt'));

  const tasks = patched('TasksView.jsx');
  assert.ok(tasks.includes('data-task-add-toggle'));
  assert.ok(tasks.includes('data-task-form-cancel'));
  assert.ok(tasks.includes('data-task-form-error'));
  assert.ok(tasks.includes('data-task-empty-add'));
  assert.ok(tasks.includes('aria-controls="task-form"'));
  assert.ok(tasks.includes('id="task-form"'));
  assert.ok(tasks.includes('const [formOpen, setFormOpen] = useState(false)'));
  assert.ok(tasks.includes('setFormOpen(false)'), 'Das Formular schliesst nach dem Hinzufuegen.');
  assert.equal(
    (tasks.match(/document\.querySelector\('\[data-task-add-toggle\]'\)\?\.focus\(\)/g) || []).length,
    2,
    'Fokus kehrt nach Abbrechen und nach dem Hinzufuegen zum Knopf zurueck.',
  );
  for (const fieldId of ['task-title', 'task-context', 'task-due', 'task-priority', 'task-repeat']) {
    assert.ok(tasks.includes(`id="${fieldId}"`), `Aufgabenfeld ${fieldId} bleibt erhalten.`);
  }

  const css = round3Source('app/src/public.css');
  assert.ok(css.includes('.dc-task-add-toggle'));
  assert.ok(css.includes('.dc-task-add-bar'));
  assert.ok(!/\.learn-cards-list \{\s*max-height: 460px/.test(css));
  assert.ok(!/\.projects-grid \{\s*max-height: 1180px/.test(css));
  assert.ok(!/\.weekly-list \{\s*max-height: 620px/.test(css));
  assert.ok(!/\.topics-grid \{\s*max-height: 1120px/.test(css));

  const projects = patched('ProjectsView.jsx');
  assert.ok(projects.includes('dc-project-fold'));
  assert.ok(projects.includes('<summary className="dc-project-fold__summary">'));
  assert.ok(projects.includes('onAddProjectTask'), 'Aufgabe hinzufuegen bleibt erhalten.');
  assert.ok(projects.includes('onRequestDelete(project)'), 'Loeschen bleibt erhalten.');
  const weekly = patched('WeeklyView.jsx');
  assert.ok(weekly.includes('name="dc-weekly-days"'));
  assert.ok(weekly.includes('className="weekly-day__fold"'));
  assert.ok(!weekly.includes('open={day.isToday}'), 'Alle Tage starten eingeklappt.');
  assert.ok(weekly.includes('day.closure.tomorrow'), 'Tagesabschluss bleibt erhalten.');
  const cards = patched('LearnCards.jsx');
  assert.ok(cards.includes('dc-card-fold'));
  assert.ok(cards.includes('<summary className="dc-card-fold__summary">'));
  assert.ok(cards.includes('{card.back}'), 'Antwort bleibt im Klappteil erhalten.');
  assert.ok(cards.includes('setCardModal({ card })'), 'Bearbeiten bleibt erhalten.');
  assert.ok(cards.includes('requestDelete(card)'), 'Loeschen bleibt erhalten.');

  const topicsView = round3Source('app/src/TopicsView.jsx');
  assert.ok(topicsView.includes('data-topics-more'));
  assert.ok(topicsView.includes('openPackage.topics.map'));
  assert.ok(topicsView.includes('adoptPackage(openPackage)'), 'Themen uebernehmen bleibt erhalten.');
  assert.ok(topicsView.includes('Fach „'), 'Hinweis bei fehlendem Fach bleibt erhalten.');
});
test('Fünfter Durchgang: eine Benachrichtigungs-Pipeline für Aufgaben und Fokusblöcke', async () => {
  const { createNotificationPipeline } = await import('../../app/src/notificationPipeline.js');
  const log = [];
  const sent = [];
  const settings = { enabled: true, browserNotificationsEnabled: true };
  const options = {
    readLog: () => [...log],
    writeLog: (keys) => {
      log.length = 0;
      log.push(...keys);
    },
    readSettings: () => settings,
    getPermission: () => 'granted',
    send: async (item) => {
      sent.push(item.key);
      return true;
    },
  };
  const pipeline = createNotificationPipeline(options);
  const task = { key: 'task|2026-12-23', kind: 'task', title: 'Mathe', meta: 'Heute fällig' };
  const focus = {
    key: 'focus-block-2026-12-23T10:00:00.000Z-25',
    kind: 'focus',
    title: 'Fokusblock beendet',
    meta: '25 Min. Fokus geschafft.',
  };

  assert.equal(pipeline.dispatch([task]).length, 1, 'Fällige Aufgabe wird angenommen.');
  assert.equal(pipeline.dispatch([task]).length, 0, 'Dieselbe Aufgabe kommt nicht doppelt.');
  assert.equal(pipeline.dispatch([focus]).length, 1, 'Fokusblock wird angenommen.');
  assert.equal(
    pipeline.dispatch([focus]).length,
    0,
    'Derselbe Fokusblock kommt nicht doppelt.',
  );
  await pipeline.whenIdle();
  assert.deepEqual(sent, [task.key, focus.key]);

  const afterReload = createNotificationPipeline(options);
  assert.equal(afterReload.dispatch([task]).length, 0, 'Log überlebt den Neustart.');
  assert.equal(afterReload.dispatch([focus]).length, 0, 'Auch der Fokusblock bleibt erledigt.');
  await afterReload.whenIdle();
  assert.deepEqual(sent, [task.key, focus.key]);

  settings.enabled = false;
  assert.equal(
    pipeline.dispatch([{ key: 'task|2026-12-24', kind: 'task' }]).length,
    1,
    'Bei ausgeschalteten Erinnerungen bleibt der In-App-Hinweis möglich.',
  );
  await pipeline.whenIdle();
  assert.deepEqual(sent, [task.key, focus.key], 'Schalter aus: kein System-Hinweis.');

  settings.enabled = true;
  settings.browserNotificationsEnabled = false;
  assert.equal(pipeline.dispatch([{ key: 'task|2026-12-25', kind: 'task' }]).length, 1);
  await pipeline.whenIdle();
  assert.deepEqual(sent, [task.key, focus.key], 'Browser-Schalter aus: kein System-Hinweis.');

  settings.browserNotificationsEnabled = true;
  const denied = createNotificationPipeline({
    ...options,
    getPermission: () => 'denied',
  });
  assert.equal(denied.dispatch([{ key: 'task|2026-12-26', kind: 'task' }]).length, 1);
  await denied.whenIdle();
  assert.deepEqual(sent, [task.key, focus.key], 'Ohne Erlaubnis kein System-Hinweis.');

  const event = pipeline.dispatch([{ key: 'event-1|2026-12-23|16:00', kind: 'event' }]);
  assert.equal(event.length, 1, 'Termine bleiben als In-App-Hinweis erhalten.');
  await pipeline.whenIdle();
  assert.deepEqual(sent, [task.key, focus.key], 'Nur Aufgaben und Fokusblöcke gehen ans System.');
});

test('Fünfter Durchgang: Erinnerungen und Fokus-Timer nutzen dieselbe Pipeline', async () => {
  const { PUBLIC_VIEW_PATCHES } = await import('../../app/publicViewPatch.js');
  const entry = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'useReminders.js');
  assert.ok(entry, 'Patch für useReminders.js fehlt.');
  const shared = round3Source(entry.file);
  const patched = entry.patch(shared);
  assert.notEqual(patched, shared);
  assert.match(patched, /getNotificationPipeline/);
  assert.doesNotMatch(patched, /showBrowserNotification/, 'Der Hook spricht nicht mehr direkt mit dem Browser.');
  assert.match(patched, /pipeline\.dispatch\(due\)/);
  assert.equal(entry.applied(patched), true);
  assert.equal(entry.patch(patched), patched, 'Patch ist wiederholbar.');

  const studyTimer = round3Source('src/components/learn/StudyTimer.jsx');
  const timerEntry = PUBLIC_VIEW_PATCHES.find((item) => item.name === 'StudyTimer.jsx');
  const timer = timerEntry.patch(studyTimer);
  assert.match(timer, /getNotificationPipeline\(\)\.dispatch\(\[message\]\)/);
  assert.doesNotMatch(timer, /showBrowserNotification/);
  assert.match(
    round3Source('src/lib/reminders.js'),
    /export async function showBrowserNotification/,
    'Der Browser-Aufruf bleibt als letzter Gate in reminders.js.',
  );
  const appFiles = readdirSync(path.join(process.cwd(), 'app/src'));
  for (const file of appFiles.filter((name) => name.endsWith('.jsx'))) {
    if (file === 'notificationPipeline.js') continue;
    const code = readFileSync(path.join(process.cwd(), 'app/src', file), 'utf8');
    assert.equal(
      code.includes('showBrowserNotification'),
      false,
      `${file}: kein zweiter direkter Benachrichtigungsweg.`,
    );
  }
});

test('Fünfter Durchgang: Erster Start führt in 3 Schritten durch Profil, Kalender und erste Aufgabe', () => {
  const intro = round3Source('app/src/IntroSlides.jsx');
  const app = readAppSource();
  const calendar = round3Source('app/src/CalendarView.jsx');
  const panel = round3Source('app/src/IcsImportPanel.jsx');
  const css = round3Source('app/src/public.css');

  assert.equal((intro.match(/index: '0[1-3]'/g) || []).length, 3, 'Genau drei Schritte.');
  assert.match(intro, /Klasse & Profil/);
  assert.match(intro, /Kalender importieren/);
  assert.match(intro, /Erste Aufgabe/);
  assert.match(intro, /className="dc-intro__skip"/);
  assert.match(intro, /Überspringen/);
  assert.match(intro, /onAddFirstTask/);
  assert.match(intro, /onOpenCalendar/);
  assert.match(intro, /id="dc-intro-name"/);
  assert.match(intro, /id="dc-intro-grade"/);
  assert.match(intro, /id="dc-intro-task"/);
  assert.match(intro, /PUBLIC_GRADES\.map/);
  assert.match(intro, /data-intro-open-calendar/);

  assert.match(app, /function readIntroSeen\(\)/);
  assert.match(app, /INTRO_STORAGE_KEY\) === '1'/);
  assert.match(app, /return !seen && \(source\.onboardingDone !== true \|\| source\.tourDone === false\);/);
  assert.match(app, /const \[showIntro, setShowIntro\] = useState\(\(\) => introDue\(state\.meta\)\)/);
  assert.match(app, /const finishIntro = \(\) => \{[\s\S]{0,160}finishIntroMeta\(previous\.meta\)/);
  assert.match(app, /localStorage\.setItem\(INTRO_STORAGE_KEY, '1'\)/);
  assert.match(app, /const addFirstTask = \(title\) => \{[\s\S]{0,120}addTask\(/);
  assert.match(app, /onAddFirstTask=\{addFirstTask\}/);
  assert.match(app, /onOpenCalendar=\{openCalendarFromIntro\}/);
  assert.match(app, /setCalendarImportOpen\(true\)/);
  assert.match(app, /openIcsImport=\{calendarImportOpen\}/);
  assert.match(app, /import IntroSlides from '\.\/IntroSlides\.jsx';/);
  assert.equal(app.includes("lazy(() => import('../IntroSlides.jsx'))"), false);
  assert.equal(app.includes('SetupWizard'), false, 'Der alte 7-Schritte-Wizard ist entfernt.');

  assert.match(calendar, /openIcsImport = false/);
  assert.match(calendar, /open=\{importOpen\}/);
  assert.match(panel, /open=\{isOpen\}/);
  assert.match(panel, /onToggle=/);
  assert.match(css, /\.dc-intro__field input,/);
  assert.match(css, /\.dc-intro__action-row\s*\{/);
});

test('Fünfter Durchgang: Einstellungen sind in klare Teile zerlegt, ohne doppelte Meldungstexte', () => {
  const overview = round3Source('app/src/PublicSettingsView.jsx');
  const parts = [
    'SettingsSwitch.jsx',
    'notificationMessages.js',
    'AreasSection.jsx',
    'ProfileSection.jsx',
    'RemindersSection.jsx',
    'BackupSettingsSection.jsx',
    'AppearanceSection.jsx',
    'InstallSection.jsx',
    'LegalSection.jsx',
  ];
  for (const part of parts) {
    assert.ok(round3Source(`app/src/settings/${part}`).length > 0, `${part} fehlt.`);
  }
  for (const moved of ['Prüfungsinhalte aus dem Prüfungsmodus', 'Fotos und PDFs nur zur Auswertung', 'Browser-Benachrichtigungen']) {
    assert.equal(overview.includes(moved), false, `PublicSettingsView bleibt schlank: ${moved}`);
  }
  assert.ok(overview.length < 14000, 'Die Übersicht ist deutlich kleiner als vorher.');
  const reminders = round3Source('app/src/settings/RemindersSection.jsx');
  assert.match(reminders, /notificationNote/);
  assert.equal(
    reminders.includes('Browser-Benachrichtigungen sind an.'),
    false,
    'Meldungstexte stehen nur einmal in notificationMessages.js.',
  );
  const messages = round3Source('app/src/settings/notificationMessages.js');
  assert.match(messages, /export function notificationNote/);
  assert.equal((messages.match(/Browser-Benachrichtigungen sind ausgeschaltet/g) || []).length, 1);

  const patch = round3Source('app/publicViewPatch.js');
  assert.equal(patch.includes('const PROJECTS_FOLD_EDITS = ['), false);
  assert.equal(patch.includes('const WEEKLY_FOLD_EDITS = ['), false);
  assert.equal(patch.includes('const CARDS_FOLD_EDITS = ['), false);
  assert.match(patch, /const foldProjectCard =/);
  assert.match(patch, /const foldWeeklyDays =/);
  assert.match(patch, /const foldLearnCard =/);
});

test('Achter Durchgang: Einführung überdeckt nichts, Notendatum bleibt deutsch', async () => {
  const css = round3Source('app/src/public.css');
  const introSlide = css.slice(css.indexOf('.dc-intro__slide {'), css.indexOf('.dc-intro__slide--next'));
  assert.match(introSlide, /flex: 1 0 auto;/);
  assert.doesNotMatch(introSlide, /min-height: 0;/);
  const introTop = css.slice(css.indexOf('.dc-intro__top {'), css.indexOf('.dc-wordmark {'));
  assert.match(introTop, /flex: 0 0 auto;/);
  assert.match(introTop, /z-index: 1;/);
  const introField = css.slice(css.indexOf('.dc-intro__field input,'), css.indexOf('.dc-intro__field select:focus'));
  assert.match(introField, /background-color: rgba\(255, 255, 255, 0\.05\);/);
  assert.doesNotMatch(introField, /\n  background: rgba\(/, 'Der Shorthand darf die Pfeilwiederholung nicht zurücksetzen.');
  const introSelect = css.slice(css.indexOf('.dc-intro__field select {'), css.indexOf('.dc-intro__field input::placeholder'));
  assert.match(introSelect, /padding-right: 38px;/);
  assert.match(introSelect, /background-repeat: no-repeat;/);
  assert.match(introSelect, /background-position: right 13px center;/);

  const { formatGermanDate, formatGermanDateInput, parseGermanDate } = await import(
    '../../app/src/gradeDate.js'
  );
  assert.equal(formatGermanDate('2026-12-23'), '23.12.2026');
  assert.equal(formatGermanDate(''), '');
  assert.equal(formatGermanDate('2026-02-30'), '');
  assert.equal(formatGermanDateInput('23122026'), '23.12.2026');
  assert.equal(formatGermanDateInput('23.12.2026'), '23.12.2026');
  assert.equal(parseGermanDate('23.12.2026'), '2026-12-23');
  assert.equal(parseGermanDate('23122026'), '2026-12-23');
  assert.equal(parseGermanDate('31.02.2026'), '');
  assert.equal(parseGermanDate('12/23/2026'), '');
  assert.equal(parseGermanDate('23.12.2026'), '2026-12-23');

  const grades = round3Source('app/src/GradesView.jsx');
  assert.match(grades, /formatGermanDate\(today\)/);
  assert.match(grades, /parseGermanDate\(dateText\)/);
  assert.match(grades, /id="grade-date-input"[\s\S]{0,260}type="text"/);
  assert.doesNotMatch(grades, /id="grade-date-input"[\s\S]{0,120}type="date"/);
  assert.match(grades, /placeholder="TT\.MM\.JJJJ"/);
  assert.match(grades, /inputMode="numeric"/);
});

test('Neunter Durchgang: Langwort-Karten, kompakte Woche, Handy-Noten, umbrechende Tabs, Suche und Morgen-Vorschlag', async () => {
  const css = round3Source('app/src/public.css');
  const roundNine = css.slice(css.indexOf('/* Runde 9:'));
  assert.ok(roundNine.length > 500, 'Runde-9-Regeln fehlen in public.css');

  const titleCss = roundNine.slice(0, roundNine.indexOf('/* Chips:'));
  for (const selector of [
    '.task-row__title',
    '.mini-task__title',
    '.dc-project-fold__title strong',
    '.grades-row__body strong',
    '.topic-item__title',
    '.topic-package__copy strong',
    '.topic-list strong',
    '.calendar-event__top strong',
    '.learn-subject__body h3',
  ]) {
    assert.ok(titleCss.includes(selector), `Langwort-Regel für ${selector} fehlt`);
  }
  assert.match(titleCss, /overflow-wrap: anywhere;/);
  assert.match(titleCss, /hyphens: auto;/);
  assert.match(titleCss, /-webkit-hyphens: auto;/);
  assert.match(titleCss, /-webkit-line-clamp: 3;/);
  assert.match(titleCss, /\.learn-subject__body h3 \{[\s\S]*?white-space: normal;/);
  assert.match(titleCss, /\.calendar-event__note \{[\s\S]*?hyphens: auto;/);

  const chipCss = roundNine.slice(roundNine.indexOf('/* Chips:'), roundNine.indexOf('/* Wochenübersicht'));
  assert.match(chipCss, /\.tag \{[\s\S]*?max-width: 100%;[\s\S]*?white-space: nowrap;[\s\S]*?overflow: hidden;[\s\S]*?text-overflow: ellipsis;/);
  assert.match(chipCss, /\.tag__text \{[\s\S]*?min-width: 0;[\s\S]*?white-space: nowrap;[\s\S]*?overflow: hidden;[\s\S]*?text-overflow: ellipsis;/);

  const tabsCss = roundNine.slice(roundNine.indexOf('/* Lernen und Prüfungstrainer'), roundNine.indexOf('/* Suche in der Topbar'));
  assert.match(tabsCss, /flex-wrap: wrap;/);
  assert.match(tabsCss, /overflow-x: visible;/);
  assert.match(tabsCss, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
  assert.match(tabsCss, /\.learn-tab:last-child:nth-child\(odd\) \{\s*grid-column: 1 \/ -1;/);
  assert.match(tabsCss, /min-height: 44px;/);
  assert.ok(roundNine.includes('.weekly-day__fold > summary'));
  assert.ok(roundNine.includes('.day-closure__suggestion'));
  assert.match(roundNine, /\.dc-search-result__title \{[\s\S]*?overflow-wrap: anywhere;[\s\S]*?hyphens: auto;/);

  const { PUBLIC_VIEW_PATCHES } = await import('../../app/publicViewPatch.js');
  const patched = (name) => {
    const entry = PUBLIC_VIEW_PATCHES.find((item) => item.name === name);
    assert.ok(entry, `Patch ${name} fehlt`);
    const shared = round3Source(entry.file);
    const out = entry.patch(shared);
    assert.notEqual(out, shared, `${name}: Patch hat nichts geändert`);
    assert.equal(entry.applied(out), true, `${name}: Patch gilt nicht als angewendet`);
    return out;
  };
  const taskRow = patched('TaskRow.jsx');
  assert.ok(taskRow.includes('title={task.title}'));
  assert.ok(taskRow.includes('title={contextLabel}'));
  assert.ok(taskRow.includes('<span className="tag__text">{contextLabel}</span>'));
  const projects = patched('ProjectsView.jsx');
  assert.ok(projects.includes('<strong title={project.title}>{project.title}</strong>'));
  assert.ok(projects.includes('<span className="mini-task__title" title={task.title}>{task.title}</span>'));
  const weekly = patched('WeeklyView.jsx');
  assert.ok(weekly.includes('name="dc-weekly-days"'));
  assert.ok(!weekly.includes('open={day.isToday}'));
  assert.ok(weekly.includes('day.closure.tomorrow'));
  const topbar = patched('Topbar.jsx');
  assert.ok(topbar.includes('onOpenSearch'));
  assert.ok(topbar.includes('data-open-search'));
  assert.ok(topbar.includes('aria-label="Suche öffnen"'));
  const learnSubjects = patched('LearnSubjects.jsx');
  assert.ok(learnSubjects.includes('<h3 title={subject.name}>{subject.name}</h3>'));

  const grades = round3Source('app/src/GradesView.jsx');
  assert.match(grades, /matchMedia\('\(max-width: 760px\)'\)/);
  assert.ok(grades.includes('useState(() => !compactGradesLayout())'));
  assert.match(grades, /if \(compactGradesLayout\(\)\) setFormOpen\(false\);/);
  assert.ok(grades.includes('data-grades-form-toggle'));
  assert.ok(grades.includes("'Note eintragen'"));
  assert.ok(grades.includes('title={entry.subject}'));
  assert.ok(!grades.includes("'Neue Note'"));

  const calendar = round3Source('app/src/CalendarView.jsx');
  assert.ok(calendar.includes('<strong title={entry.title}>{entry.title}</strong>'));
  assert.ok(calendar.includes('title={entry.note}'));
  const topics = round3Source('app/src/TopicsView.jsx');
  assert.ok(topics.includes('<strong title={pkg.subject}>{pkg.subject}</strong>'));
  assert.ok(topics.includes('<strong title={topic.title}>{topic.title}</strong>'));

  const closure = round3Source('app/src/ClosureView.jsx');
  assert.ok(closure.includes('pickTomorrowFocus'));
  assert.ok(closure.includes('data-tomorrow-suggestion'));
  assert.ok(closure.includes('data-tomorrow-suggestion-apply'));
  assert.ok(closure.includes('Als Vorsatz übernehmen'));
  assert.ok(closure.includes('Für morgen zuerst'));
  assert.match(closure, /setDraft\(\(previous\) => \(\{ \.\.\.previous, tomorrow: focusTitle \}\)\)/);

  const app = readAppSource();
  assert.ok(app.includes('onOpenSearch={() => setSearchOpen(true)}'));
  assert.ok(app.includes('searchOpen={searchOpen}'));
  assert.ok(app.includes('onCloseSearch={() => setSearchOpen(false)}'));
  const overlays = round3Source('app/src/app/AppOverlays.jsx');
  assert.ok(overlays.includes('<SearchModal'));
  assert.ok(overlays.includes('selectedModules={selectedModules}'));
  assert.ok(round3Source('app/src/app/lazyViews.js').includes("import('../SearchModal.jsx')"));
  const searchModal = round3Source('app/src/SearchModal.jsx');
  assert.ok(searchModal.includes('searchDayclear'));
  assert.ok(searchModal.includes('data-global-search'));
  assert.ok(searchModal.includes("onNavigate?.(view)"));
  assert.ok(searchModal.includes("onClose?.()"));

  const { normalizeSearchText, searchDayclear } = await import('../../app/src/globalSearch.js');
  assert.equal(normalizeSearchText('  Prüfung   Straße '), 'prufung strasse');
  const searchState = {
    tasks: [
      { id: 't1', title: 'Pythagoras wiederholen', subject: 'Mathematik', dueDate: '2026-12-24', priority: 'high', done: false },
      { id: 't2', title: 'Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichen erklären', subject: 'Deutsch', dueDate: '2026-12-25', priority: 'normal', done: false },
      { id: 't3', title: 'Mathe alt', subject: 'Mathematik', dueDate: '2026-12-20', priority: 'normal', done: true },
      { id: 't4', title: 'Mathe offen', subject: 'Mathematik', dueDate: '2026-12-23', priority: 'normal', done: false },
      { id: 't5', title: 'Mathe morgen', subject: 'Mathematik', dueDate: '2026-12-25', priority: 'normal', done: false },
    ],
    learning: {
      subjects: [{ id: 's1', name: 'Mathematik' }, { id: 's2', name: 'Deutsch' }],
      cards: [
        { id: 'c1', front: 'Satz des Pythagoras?', back: 'a² + b² = c²', subjectId: 's1' },
        { id: 'c2', front: 'Lange Wörter', back: 'Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichen', subjectId: 's2' },
      ],
    },
  };
  const modules = ['tasks', 'cards', 'topics'];
  assert.equal(searchDayclear(searchState, 'p', { modules }).totals.all, 0, 'Erst ab zwei Zeichen suchen');
  assert.equal(searchDayclear(searchState, '  ', { modules }).active, false);
  const pythagoras = searchDayclear(searchState, 'pythagoras', { modules });
  assert.deepEqual(pythagoras.tasks.map((task) => task.id), ['t1']);
  assert.deepEqual(pythagoras.cards.map((card) => card.id), ['c1']);
  assert.ok(pythagoras.packages.some((entry) => entry.title === 'Satz des Pythagoras' && entry.kind === 'topic'));
  assert.equal(pythagoras.totals.all, pythagoras.totals.tasks + pythagoras.totals.cards + pythagoras.totals.packages);
  const longWord = searchDayclear(searchState, 'donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichen', { modules });
  assert.deepEqual(longWord.tasks.map((task) => task.id), ['t2']);
  assert.deepEqual(longWord.cards.map((card) => card.id), ['c2']);
  const onlyTasks = searchDayclear(searchState, 'pythagoras', { modules: ['tasks'] });
  assert.ok(onlyTasks.tasks.length > 0);
  assert.equal(onlyTasks.cards.length, 0);
  assert.equal(onlyTasks.packages.length, 0);
  assert.equal(onlyTasks.totals.packages, 0);
  const onlyMath = searchDayclear(searchState, 'mathe', { modules: ['tasks'], limit: 2 });
  assert.equal(onlyMath.tasks.length, 2);
  assert.equal(onlyMath.totals.tasks, 4);
  assert.equal(onlyMath.tasks[0].done, false, 'Offene Aufgaben stehen vor erledigten');
  const umlaut = searchDayclear(searchState, 'prufung', { modules: ['tasks'] });
  assert.equal(umlaut.tasks.length, 0);
  assert.equal(
    searchDayclear({ tasks: [{ id: 'u1', title: 'Prüfung vorbereiten', subject: 'Mathematik' }] }, 'prufung', { modules: ['tasks'] }).tasks.length,
    1,
  );
  const mathPackage = searchDayclear(searchState, 'mathematik', { modules });
  assert.ok(mathPackage.packages.some((entry) => entry.kind === 'package' && entry.packageId === 'mathematik'));
  assert.equal(searchDayclear({ tasks: searchState.tasks }, 'pythagoras', {}).tasks.length, 1, 'Ohne Modulangabe werden alle Bereiche durchsucht');
  assert.equal(searchDayclear({ tasks: searchState.tasks }, 'pythagoras', { modules: [] }).totals.all, 0);

  const { focusDueState, pickTomorrowFocus } = await import('../../app/src/tomorrowFocus.js');
  const focusToday = '2026-12-24';
  const focusTasks = [
    { id: 'normal-morgen', title: 'Normal morgen', priority: 'normal', dueDate: '2026-12-25' },
    { id: 'hoch-heute', title: 'Hoch heute', priority: 'high', dueDate: '2026-12-24' },
    { id: 'hoch-ueberfaellig', title: 'Hoch überfällig', priority: 'high', dueDate: '2026-12-20' },
    { id: 'hoch-erledigt', title: 'Hoch erledigt', priority: 'high', dueDate: '2026-12-24', done: true },
    { id: 'hoch-spaeter', title: 'Hoch später', priority: 'high', dueDate: '2026-12-26' },
    { id: 'hoch-ohne-datum', title: 'Hoch ohne Datum', priority: 'high' },
  ];
  const focusFirst = pickTomorrowFocus(focusTasks, focusToday);
  assert.equal(focusFirst.id, 'hoch-ueberfaellig');
  assert.equal(focusDueState(focusFirst, focusToday), 'overdue');
  const focusTodayTask = pickTomorrowFocus(focusTasks.filter((task) => task.id !== 'hoch-ueberfaellig'), focusToday);
  assert.equal(focusTodayTask.id, 'hoch-heute');
  assert.equal(focusDueState(focusTodayTask, focusToday), 'today');
  const focusNormal = pickTomorrowFocus(focusTasks.filter((task) => task.priority !== 'high'), focusToday);
  assert.equal(focusNormal.id, 'normal-morgen');
  assert.equal(focusDueState(focusNormal, focusToday), 'tomorrow');
  assert.equal(pickTomorrowFocus([], focusToday), null);
  assert.equal(pickTomorrowFocus(null, focusToday), null);
  assert.equal(pickTomorrowFocus(focusTasks, 'unbekannt'), null);
  assert.equal(
    pickTomorrowFocus([
      { id: 'b', title: 'Beta', priority: 'medium', dueDate: '2026-12-25' },
      { id: 'a', title: 'Alpha', priority: 'medium', dueDate: '2026-12-25' },
    ], focusToday).id,
    'a',
    'Gleiche Priorität und Fälligkeit entscheidet der Titel',
  );
});

test('Runde 10: Karten-Wording, Arbeiten-Modal, Themenpaket-Fortschritt, Countdown-Lerneinheit, helles Theme und Tastaturkürzel', async () => {
  const root = process.cwd();
  const appearance = await import(pathToFileURL(path.join(root, 'app/src/publicAppearance.js')).href);
  const meta = { content: '', setAttribute(name, value) { this[name] = value; } };
  const rootNode = {
    dataset: {},
    ownerDocument: { querySelector: (selector) => (selector.includes('theme-color') ? meta : null) },
  };
  assert.deepEqual(appearance.normalizeAppearance({ theme: 'light', reduceMotion: true }), {
    theme: 'light',
    reduceMotion: true,
    highContrast: false,
  });
  assert.equal(appearance.normalizeAppearance({ theme: 'neon' }).theme, 'dark');
  appearance.applyAppearance({ theme: 'light' }, rootNode);
  assert.equal(rootNode.dataset.dcTheme, 'light');
  assert.equal(meta.content, appearance.THEME_COLORS.light);
  appearance.applyAppearance({ theme: 'dark', reduceMotion: true, highContrast: true }, rootNode);
  assert.equal(rootNode.dataset.dcTheme, 'dark');
  assert.equal(meta.content, appearance.THEME_COLORS.dark);
  assert.equal(rootNode.dataset.dcAppearanceMotion, 'reduce');
  assert.equal(rootNode.dataset.dcAppearanceContrast, 'high');

  const learningLib = await import(pathToFileURL(path.join(root, 'src/lib/learning.js')).href);
  const { examStudySuggestion } = await import(pathToFileURL(path.join(root, 'app/src/examStudySuggestion.js')).href);
  const baseLearning = learningLib.normalizeLearning({
    subjects: [{ id: 's-math', name: 'Mathematik' }],
    trainerTopics: [
      { id: 't1', subjectId: 's-math', title: 'Ableitungen', source: 'manual' },
      { id: 't2', subjectId: 's-math', title: 'Statistik', source: 'manual' },
    ],
    exams: [
      {
        id: 'e1',
        subjectId: 's-math',
        title: 'Test: Ableitungen',
        date: '2026-12-24',
        type: 'test',
      },
    ],
  });
  const state = { learning: baseLearning };
  const today = examStudySuggestion(state, { today: '2026-12-24' });
  assert.equal(today.days, 0);
  assert.equal(today.when, 'Heute');
  assert.equal(today.topic, 'Ableitungen');
  assert.equal(today.action, 'practice');
  assert.match(today.label, /Ableitungen/);
  assert.match(today.note, /heute \(24\. Dez\.\)/);
  const tomorrow = examStudySuggestion(state, { today: '2026-12-23' });
  assert.equal(tomorrow.days, 1);
  assert.equal(tomorrow.when, 'Morgen');
  assert.match(tomorrow.note, /morgen \(24\. Dez\.\)/);
  assert.equal(tomorrow.label, 'Jetzt üben: Ableitungen');
  const later = examStudySuggestion(state, { today: '2026-12-19' });
  assert.equal(later.days, 5);
  assert.equal(later.when, 'in 5 Tagen');
  assert.match(later.note, /in 5 Tagen \(24\. Dez\.\)/);
  assert.equal(examStudySuggestion(state, { today: '2026-12-25' }), null);
  const noSubject = examStudySuggestion(
    { learning: learningLib.normalizeLearning({ subjects: [], exams: baseLearning.exams }) },
    { today: '2026-12-24' },
  );
  assert.equal(noSubject.action, 'exams');
  assert.match(noSubject.note, /Lege im Lernbereich ein Fach an/);

  const app = readAppSource();
  assert.match(app, /key === 'k'/);
  assert.match(app, /data-task-add-toggle/);
  assert.match(app, /matchMedia\?\.\('\(min-width: 960px\)'\)/);
  assert.match(app, /dialog\[open\]/);
  assert.match(app, /<Suspense[\s\S]{0,600}<PhotoExamButton/);
  assert.match(app, /Foto-Import wird vorbereitet/);
  const appearanceSection = round3Source('app/src/settings/AppearanceSection.jsx');
  assert.match(appearanceSection, /Helles Theme/);
  assert.match(appearanceSection, /appearance\.theme === 'light'/);
  assert.match(appearanceSection, /data-settings-shortcuts/);
  assert.match(appearanceSection, /<kbd>Strg<\/kbd>/);
  const todayPage = round3Source('app/src/TodayPage.jsx');
  assert.match(todayPage, /examStudySuggestion/);
  assert.match(todayPage, /data-today-exam-countdown/);
  assert.match(todayPage, /onPracticeReadiness\(/);
  const css = round3Source('app/src/public.css');
  assert.match(css, /data-dc-theme='light'/);
  assert.match(css, /\.dc-today-exam-link/);
  assert.match(css, /\.settings-shortcuts/);
  assert.match(css, /\.dc-practice__local-result/);
  const topics = round3Source('app/src/TopicsView.jsx');
  assert.match(topics, /Fach angelegt · \$\{already\} von \$\{status\.total\} im Trainer/);
  assert.match(topics, /\$\{result\.skippedCount === 1 \? 'war' : 'waren'\} schon vorhanden/);
  assert.match(topics, /Alle Themen aus diesem Paket stehen schon/);

  const patches = (await import('../../app/publicViewPatch.js')).PUBLIC_VIEW_PATCHES;
  const practicePatch = patches.find((item) => item.name === 'PracticeSession.jsx');
  assert.ok(practicePatch, 'PracticeSession-Patch fehlt.');
  const patchedSession = practicePatch.patch(round3Source('src/components/learn/PracticeSession.jsx'));
  assert.ok(patchedSession.includes('cards.length'));
  assert.ok(patchedSession.includes('danach ist sie morgen wieder fällig'));
  const learningPatch = patches.find((item) => item.name === 'learning.js');
  const patchedLearning = learningPatch.patch(round3Source('src/lib/learning.js'));
  assert.ok(patchedLearning.includes("heute erneut, dann morgen"));
});
