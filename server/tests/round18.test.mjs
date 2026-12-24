import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';

globalThis.__TAGESKLAR_VARIANT__ = 'public';

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const fixture = (name) => read(`server/tests/fixtures/round18/${name}`);

const crypto = await import('../../app/src/backupCrypto.js');
const backup = await import('../../app/src/backupPublic.js');
const ics = await import('../../app/src/icsImport.js');
const learning = await import('../../src/lib/learning.js');
const learningLite = await import('../../app/src/app/learningLite.js');
const grades = await import('../../src/lib/grades.js');
const gradeLite = await import('../../app/src/app/gradeLite.js');
const topicHistory = await import('../../app/src/topicHistory.js');
const topicHistoryLite = await import('../../app/src/app/topicHistoryLite.js');
const examDay = await import('../../app/src/examDay.js');
const examDayLite = await import('../../app/src/app/examDayLite.js');
const { createEmptyState } = await import('../../src/data/sampleData.js');

const memory = (initial = {}) => {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
};

// ---------------------------------------------------------------------------
// Runde 18: Backup encryption (real Web Crypto encrypt/decrypt)
// ---------------------------------------------------------------------------

test('Runde 18: Sicherung wird mit AES-GCM und PBKDF2 echt ver- und entschlüsselt', async () => {
  const plain = JSON.stringify({
    app: 'dayclear-public',
    kind: 'backup',
    data: { store: { tasks: [{ title: 'Klausurvorbereitung Biologie' }] } },
  });
  const password = 'MeinSicheresPasswort-2027!';
  const first = await crypto.encryptBackupText(plain, password, {
    iterations: 10000,
    now: new Date('2026-12-24T10:15:00.000Z'),
  });
  assert.equal(first.app, 'dayclear-public');
  assert.equal(first.kind, 'encrypted-backup');
  assert.equal(first.version, 1);
  assert.equal(first.format, 'dayclear-encrypted-backup');
  assert.equal(first.algorithm, 'AES-GCM');
  assert.equal(first.kdf, 'PBKDF2');
  assert.equal(first.kdfHash, 'SHA-256');
  assert.equal(first.iterations, 10000);
  assert.equal(first.createdAt, '2026-12-24T10:15:00.000Z');
  assert.equal(Buffer.from(first.salt, 'base64').length, 16);
  assert.equal(Buffer.from(first.iv, 'base64').length, 12);
  assert.ok(Buffer.from(first.ciphertext, 'base64').length > 32);

  const serialized = JSON.stringify(first);
  assert.equal(serialized.includes('Klausurvorbereitung'), false, 'Kein Klartext in der Datei');
  assert.equal(serialized.includes(password), false, 'Kein Passwort in der Datei');
  assert.equal(serialized.includes('"tasks"'), false, 'Keine Aufgabendaten im Envelope');

  const decryptedFromText = await crypto.decryptBackupText(JSON.stringify(first), password);
  const decryptedFromObject = await crypto.decryptBackupText(first, password);
  assert.equal(decryptedFromText, plain);
  assert.equal(decryptedFromObject, plain);

  const second = await crypto.encryptBackupText(plain, password, { iterations: 10000 });
  assert.notEqual(second.salt, first.salt, 'Jede Sicherung bekommt ein neues Zufallssalz');
  assert.notEqual(second.iv, first.iv, 'Jede Sicherung bekommt einen neuen Zufalls-IV');
  assert.notEqual(second.ciphertext, first.ciphertext);
  assert.equal(
    await crypto.decryptBackupText(second, password),
    plain,
    'Auch die zweite Verschlüsselung lässt sich entschlüsseln',
  );

  await assert.rejects(
    () => crypto.decryptBackupText(first, 'falsches-passwort'),
    (error) =>
      error instanceof crypto.BackupCryptoError &&
      error.code === 'wrong-password' &&
      error.message === crypto.WRONG_BACKUP_PASSWORD_MESSAGE,
  );

  const tampered = JSON.parse(JSON.stringify(first));
  const bytes = Buffer.from(tampered.ciphertext, 'base64');
  bytes[0] ^= 0x01;
  tampered.ciphertext = bytes.toString('base64');
  await assert.rejects(
    () => crypto.decryptBackupText(tampered, password),
    (error) => error.code === 'wrong-password',
    'Veränderter Geheimtext wird von AES-GCM abgelehnt',
  );

  const tamperedSalt = { ...first, salt: second.salt };
  await assert.rejects(
    () => crypto.decryptBackupText(tamperedSalt, password),
    (error) => error.code === 'wrong-password',
  );

  await assert.rejects(
    () => crypto.decryptBackupText({ ...first, version: 2 }, password),
    (error) => error.code === 'unsupported',
  );
  await assert.rejects(
    () => crypto.decryptBackupText({ ...first, algorithm: 'AES-CBC' }, password),
    (error) => error.code === 'unsupported',
  );
  await assert.rejects(
    () => crypto.decryptBackupText({ ...first, ciphertext: 'kaputt!' }, password),
    (error) => error.code === 'invalid-envelope',
  );
  await assert.rejects(
    () => crypto.decryptBackupText(first, ''),
    (error) => error.code === 'password-required',
  );
  await assert.rejects(
    () => crypto.encryptBackupText('', password),
    (error) => error.code === 'empty-backup',
  );
  await assert.rejects(
    () => crypto.encryptBackupText(plain, ''),
    (error) => error.code === 'password-required',
  );
  await assert.rejects(
    () => crypto.encryptBackupText(plain, 'kurz'),
    (error) =>
      error.code === 'password-too-short' &&
      error.message === crypto.BACKUP_PASSWORD_TOO_SHORT_MESSAGE,
    'Auch die Krypto-Schicht selbst lehnt Passwörter unter 8 Zeichen ab',
  );
  await assert.rejects(
    () => crypto.encryptBackupText(plain, password, { iterations: 1200001 }),
    (error) => error.code === 'invalid-iterations',
  );
  await assert.rejects(
    () => crypto.decryptBackupText({ ...first, iterations: 5000000 }, password),
    (error) => error.code === 'invalid-envelope',
    'Manipulierte Iterationszahlen über der Obergrenze werden vor PBKDF2 abgelehnt',
  );
});

test('Runde 18: Standard-PBKDF2 nutzt 600.000 Iterationen und entschlüsselt korrekt', async () => {
  const plain = JSON.stringify({ app: 'dayclear-public', kind: 'backup', data: { note: 'Standardrundlauf' } });
  const envelope = await crypto.encryptBackupText(plain, 'standard-passwort', {
    now: new Date('2026-12-24T08:00:00.000Z'),
  });
  assert.equal(envelope.iterations, 600000);
  assert.equal(crypto.BACKUP_KDF_ITERATIONS, 600000);
  const out = await crypto.decryptBackupText(JSON.stringify(envelope), 'standard-passwort');
  assert.equal(out, plain);
});

test('Runde 18: Öffentliche Sicherung verschlüsseln, prüfen, entschlüsseln und alte Klartextdateien lesen', async () => {
  const state = createEmptyState(new Date(2026, 11, 24, 9));
  state.meta.onboardingDone = true;
  state.tasks = [{ id: 't1', title: 'Geheime Aufgabe: Geschenk für Oma', done: false }];
  state.notes = [{ id: 'n1', title: 'Überraschung', text: 'Nicht verraten', date: '2026-12-24' }];
  state.learning.subjects = [{ id: 'math', name: 'Mathematik' }];
  const storage = memory({
    'dayclear.store.v1': JSON.stringify(state),
    'dayclear.settings.v1': JSON.stringify({ reminders: { enabled: true, taskTime: '08:15' } }),
    'dayclear.appearance.v1': JSON.stringify({ theme: 'light', reduceMotion: false, highContrast: false }),
  });
  const now = new Date(2026, 11, 24, 10, 30);
  const password = 'Sicherung-2027!';

  const encrypted = await backup.encryptPublicBackup({
    storage,
    now,
    password,
    iterations: 10000,
  });
  assert.match(encrypted.fileName, /-verschluesselt\.json$/);
  assert.equal(encrypted.fileName, backup.encryptedBackupFileName({ now }));
  assert.equal(encrypted.envelope.kind, 'encrypted-backup');
  assert.equal(encrypted.envelopeText.includes('Geschenk für Oma'), false);
  assert.equal(encrypted.envelopeText.includes('Nicht verraten'), false);
  assert.equal(encrypted.envelopeText.includes(password), false);

  const inspectedEncrypted = backup.inspectPublicBackup(encrypted.envelopeText, { storage, now });
  assert.equal(inspectedEncrypted.ok, true);
  assert.equal(inspectedEncrypted.encrypted, true);
  assert.equal(inspectedEncrypted.backup, undefined, 'Verschlüsselte Datei zeigt ohne Passwort keine Inhalte');
  assert.equal(inspectedEncrypted.envelope.kind, 'encrypted-backup');

  const missingPassword = await backup.decryptPublicBackup(encrypted.envelopeText, '', { storage, now });
  assert.equal(missingPassword.ok, false);
  assert.equal(missingPassword.code, 'password-required');
  assert.match(missingPassword.message, /Passwort/);

  const wrongPassword = await backup.decryptPublicBackup(encrypted.envelopeText, 'Falsch123', { storage, now });
  assert.equal(wrongPassword.ok, false);
  assert.equal(wrongPassword.code, 'wrong-password');
  assert.equal(wrongPassword.message, 'Falsches Passwort. Die Sicherung konnte nicht entschlüsselt werden.');
  assert.match(wrongPassword.message, /Falsches Passwort/);
  assert.equal(wrongPassword.backup, undefined);

  const decrypted = await backup.decryptPublicBackup(encrypted.envelopeText, password, { storage, now });
  assert.equal(decrypted.ok, true);
  assert.equal(decrypted.encrypted, true);
  assert.equal(decrypted.backup.app, 'dayclear-public');
  assert.equal(decrypted.backup.data.store.tasks[0].title, 'Geheime Aufgabe: Geschenk für Oma');
  assert.equal(decrypted.backup.data.appearance.theme, 'light');
  assert.equal(decrypted.info.counts.tasks, 1);
  assert.equal(decrypted.info.counts.exams, 0);
  assert.equal(decrypted.info.counts.subjects, 1);
  assert.equal(JSON.stringify(decrypted.backup).includes(password), false, 'Das Passwort wird nicht in der Sicherung gespeichert');

  const encryptedObjectResult = await backup.decryptPublicBackup(encrypted.envelope, password, { storage, now });
  assert.equal(encryptedObjectResult.ok, true);

  // Old unencrypted backups stay readable exactly as before.
  const plainText = JSON.stringify(encrypted.backup, null, 2);
  assert.equal(plainText.includes('encrypted-backup'), false);
  const inspectedPlain = backup.inspectPublicBackup(plainText, { storage, now });
  assert.equal(inspectedPlain.ok, true);
  assert.equal(inspectedPlain.encrypted, undefined);
  assert.equal(inspectedPlain.backup.data.store.tasks[0].title, 'Geheime Aufgabe: Geschenk für Oma');
  assert.equal(inspectedPlain.info.counts.tasks, 1);

  const restoredStorage = memory({
    'dayclear.store.v1': JSON.stringify({ ...state, tasks: [], notes: [] }),
    'dayclear.appearance.v1': JSON.stringify({ theme: 'dark', reduceMotion: false, highContrast: false }),
  });
  backup.applyPublicBackup(decrypted.backup, { storage: restoredStorage });
  const restored = JSON.parse(restoredStorage.getItem('dayclear.store.v1'));
  assert.equal(restored.tasks[0].title, 'Geheime Aufgabe: Geschenk für Oma');
  assert.equal(restored.notes[0].text, 'Nicht verraten');
  assert.equal(JSON.parse(restoredStorage.getItem('dayclear.appearance.v1')).theme, 'light');

  const brokenEnvelope = JSON.parse(encrypted.envelopeText);
  brokenEnvelope.ciphertext = 'kaputt!';
  const damaged = backup.inspectPublicBackup(JSON.stringify(brokenEnvelope), { storage, now });
  assert.equal(damaged.ok, false);
  assert.match(damaged.message, /beschädigt|verändert/);

  const foreignEnvelope = { ...encrypted.envelope, app: 'fremd-app' };
  const foreign = backup.inspectPublicBackup(JSON.stringify(foreignEnvelope), { storage, now });
  assert.equal(foreign.ok, false);
  assert.equal(foreign.message, backup.WRONG_BACKUP_MESSAGE);
  const foreignDecrypt = await backup.decryptPublicBackup(foreignEnvelope, password, { storage, now });
  assert.equal(foreignDecrypt.ok, false);
  assert.equal(foreignDecrypt.code, 'wrong-backup');

  const noLongerPlain = await backup.decryptPublicBackup(plainText, password, { storage, now });
  assert.equal(noLongerPlain.ok, false);
});

// ---------------------------------------------------------------------------
// Runde 18: ICS hardening against real school and phone exports
// ---------------------------------------------------------------------------

const BERLIN = { today: '2026-12-24', windowDays: 400, timeZone: 'Europe/Berlin' };

test('Runde 18: WebUntis-Export – RRULE, EXDATE, verschobener Einzeltermin, Ganztag, Faltung und Stundenplan-Trennung', async () => {
  const text = fixture('school-webuntis.ics');
  const parsed = ics.parseIcsCalendar(text, BERLIN);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.calendarName, 'WebUntis 10b');
  assert.deepEqual(parsed.calendarNames, ['WebUntis 10b']);
  assert.equal(parsed.timeZone, 'Europe/Berlin');

  const math = parsed.occurrences.filter((entry) => entry.title === 'Mathematik');
  assert.deepEqual(
    math.map((entry) => entry.date),
    ['2027-01-12', '2027-01-26', '2027-02-02'],
    'EXDATE entfernt den 19. Januar; COUNT=4 zählt ihn als Serienkandidat mit',
  );
  assert.ok(math.every((entry) => entry.start === '08:00' && entry.end === '08:45' && entry.recurring));

  const beratung = parsed.occurrences.filter((entry) => entry.uid === 'wu-beratung-1@webuntis');
  assert.deepEqual(
    beratung.map((entry) => `${entry.date} ${entry.start} ${entry.title}`),
    [
      '2027-01-14 14:00 Lernberatung',
      '2027-01-22 10:00 Lernberatung (verschoben)',
      '2027-01-28 14:00 Lernberatung',
    ],
    'Der Serientermin am 21.01. wird durch den verschobenen Termin am 22.01. um 10:00 ersetzt',
  );
  assert.equal(
    parsed.occurrences.some((entry) => entry.date === '2027-01-21' && entry.uid === 'wu-beratung-1@webuntis'),
    false,
    'Kein doppelter Slot für den verschobenen Einzeltermin',
  );

  const exam = parsed.occurrences.find((entry) => entry.title === 'Klausur Biologie');
  assert.ok(exam);
  assert.equal(exam.date, '2027-01-20');
  assert.equal(exam.allDay, true);
  assert.equal(exam.start, '');

  const project = parsed.occurrences.find((entry) => entry.uid === 'wu-projekttag-1@webuntis');
  assert.ok(project);
  assert.equal(project.allDay, true);
  assert.equal(project.date, '2027-01-15');
  assert.equal(
    project.title,
    'Projekttag Jahrgang 10 – ein Tag voller Workshops und Präsentationen',
  );
  assert.match(project.description, /Treffpunkt in der Aula\. Bitte Laptop und Material mitbringen\./);

  const state = {
    events: [],
    timetable: {},
    learning: { subjects: [{ id: 's-math', name: 'Mathematik' }], exams: [] },
  };
  const plan = ics.planIcsImport(parsed, { today: '2026-12-24', state });
  assert.equal(plan.ok, true);
  assert.equal(plan.calendarNames.length, 1);
  assert.equal(plan.items.timetable.length, 1);
  assert.equal(plan.items.timetable[0].day, 'tue');
  assert.equal(plan.items.timetable[0].start, '08:00');
  assert.equal(plan.items.timetable[0].subject, 'Mathematik');
  assert.equal(
    plan.items.events.some((entry) => entry.title.includes('Lernberatung')),
    true,
    'Lernberatung ist trotz Raumangabe ein normaler Termin',
  );
  assert.deepEqual(
    plan.items.events.map((entry) => `${entry.date} ${entry.title}`).sort(),
    [
      '2027-01-14 Lernberatung',
      '2027-01-15 Projekttag Jahrgang 10 – ein Tag voller Workshops und Präsentationen',
      '2027-01-22 Lernberatung (verschoben)',
      '2027-01-28 Lernberatung',
    ].sort(),
  );
  assert.equal(plan.items.exams.length, 1);
  assert.equal(plan.items.exams[0].title, 'Klausur Biologie');
  assert.equal(plan.items.exams[0].date, '2027-01-20');
  assert.equal(
    plan.items.timetable.some((entry) => entry.subject.includes('Lernberatung')),
    false,
  );
});

test('Runde 18: Handy-Export – TZID/UTC, monatlicher BYDAY, RDATE, Ganztag, Faltung und CRLF', async () => {
  const original = fixture('phone-export.ics');
  for (const [label, text] of [
    ['LF', original],
    ['CRLF', original.replace(/\r?\n/g, '\r\n')],
    ['BOM+CRLF', `\uFEFF${original.replace(/\r?\n/g, '\r\n')}`],
  ]) {
    const parsed = ics.parseIcsCalendar(text, BERLIN);
    assert.equal(parsed.ok, true, label);
    assert.deepEqual(parsed.calendarNames, ['Handy Kalender'], label);
    assert.equal(parsed.timeZone, 'Europe/Berlin', label);

    const oma = parsed.occurrences.find((entry) => entry.title === 'Telefonat mit Oma');
    assert.ok(oma, label);
    assert.equal(oma.date, '2027-01-23', label);
    assert.equal(oma.start, '15:00', `${label}: 09:00 New York ist 15:00 Berlin`);
    assert.equal(oma.end, '16:00', label);

    const arzt = parsed.occurrences.find((entry) => entry.title === 'Arzttermin');
    assert.ok(arzt, label);
    assert.equal(arzt.date, '2027-01-18', label);
    assert.equal(arzt.start, '18:00', `${label}: 17:00 UTC ist 18:00 Berlin`);
    assert.equal(arzt.end, '19:30', label);

    const sport = parsed.occurrences.filter((entry) => entry.title === 'Fitnessstudio');
    assert.deepEqual(
      sport.map((entry) => `${entry.date} ${entry.start}–${entry.end}`),
      [
        '2027-01-06 17:00–18:00',
        '2027-01-13 17:00–18:00',
        '2027-01-20 17:00–18:00',
        '2027-01-27 17:00–18:00',
      ],
      `${label}: Wöchentlich mit UNTIL in UTC`,
    );

    const klassenrat = parsed.occurrences.filter((entry) => entry.title === 'Klassenrat');
    assert.deepEqual(
      klassenrat.map((entry) => entry.date),
      ['2027-01-01', '2027-02-05', '2027-03-05'],
      `${label}: 1FR monatlich, COUNT=3`,
    );
    assert.ok(klassenrat.every((entry) => entry.start === '14:00' && entry.end === '15:00'));

    const nachhilfe = parsed.occurrences.filter((entry) => entry.title === 'Nachhilfe Mathe');
    assert.deepEqual(
      nachhilfe.map((entry) => `${entry.date} ${entry.start}`),
      ['2027-01-07 15:00', '2027-01-14 15:00', '2027-01-16 10:00'],
      `${label}: COUNT=2 plus RDATE am 16.01. um 10:00`,
    );

    const essen = parsed.occurrences.find((entry) => entry.uid === 'phone-familie-1');
    assert.ok(essen, label);
    assert.equal(
      essen.title,
      'Familienessen mit sehr langem Titel der über zwei ICS-Zeilen gefaltet ist',
      label,
    );
    assert.match(essen.description, /Bei Oma, bitte pünktlich sein\./, label);
    assert.equal(essen.date, '2027-01-23', label);
    assert.equal(essen.start, '12:00', label);
    assert.equal(essen.end, '14:00', label);

    const studientag = parsed.occurrences.find((entry) => entry.title === 'Studientag');
    assert.ok(studientag, label);
    assert.equal(studientag.allDay, true, label);
    assert.equal(studientag.date, '2027-02-15', label);
    assert.equal(studientag.start, '', label);

    assert.equal(
      parsed.occurrences.some((entry) => /Raum/.test(entry.title)),
      false,
      label,
    );
  }

  const parsed = ics.parseIcsCalendar(original, BERLIN);
  const state = {
    events: [],
    timetable: {},
    learning: { subjects: [{ id: 's-math', name: 'Mathematik' }], exams: [] },
  };
  const plan = ics.planIcsImport(parsed, { today: '2026-12-24', state });
  assert.equal(plan.ok, true);
  assert.equal(plan.items.timetable.length, 0, 'Klassenrat/Nachhilfe mit Raum sind keine Unterrichtsstunden');
  assert.equal(plan.items.exams.length, 0);
  assert.equal(plan.items.events.length, 14);
  assert.equal(
    plan.items.events.filter((entry) => entry.title === 'Klassenrat').length,
    3,
  );
  const omaPlan = plan.items.events.find((entry) => entry.title === 'Telefonat mit Oma');
  assert.equal(omaPlan.start, '15:00');
  assert.equal(omaPlan.end, '16:00');
});

test('Runde 18: Mehrere Kalender in einer Datei behalten beide Namen und alle Termine', async () => {
  const text = fixture('combined-calendars.ics');
  const parsed = ics.parseIcsCalendar(text.replace(/\n/g, '\r\n'), BERLIN);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.calendarNames, ['Schule', 'Handy']);
  assert.equal(parsed.calendarName, 'Schule + Handy');
  assert.deepEqual(
    parsed.occurrences.map((entry) => `${entry.date} ${entry.start} ${entry.title}`),
    ['2027-02-02 16:00 Elternsprechtag', '2027-02-03 08:30 Zahnarzt'],
  );
  assert.equal(parsed.occurrences[1].end, '09:15');

  const plan = ics.planIcsImport(parsed, {
    today: '2026-12-24',
    state: { events: [], timetable: {}, learning: { subjects: [], exams: [] } },
  });
  assert.equal(plan.ok, true);
  assert.equal(plan.totalNew, 2);
  assert.deepEqual(plan.calendarNames, ['Schule', 'Handy']);
  assert.equal(plan.items.timetable.length, 0);
});

test('Runde 18: ICS-Zeitzonen – Windows-TZID, X-WR-TIMEZONE und negativer BYDAY-Ordinal', async () => {
  const text = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'X-WR-CALNAME:Zeitzonen',
    'X-WR-TIMEZONE:America/New_York',
    'BEGIN:VEVENT',
    'UID:floating-1',
    'DTSTART:20270110T090000',
    'DTEND:20270110T100000',
    'SUMMARY:Floating New York',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:windows-1',
    'DTSTART;TZID="W. Europe Standard Time":20270111T090000',
    'DTEND;TZID="W. Europe Standard Time":20270111T100000',
    'SUMMARY:Outlook Berlin',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:last-friday-1',
    'DTSTART;TZID=Europe/Berlin:20270129T140000',
    'DTEND;TZID=Europe/Berlin:20270129T150000',
    'RRULE:FREQ=MONTHLY;BYDAY=-1FR;COUNT=3',
    'SUMMARY:Letzter Freitag',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const parsed = ics.parseIcsCalendar(text, BERLIN);
  assert.equal(parsed.ok, true);
  const floating = parsed.occurrences.find((entry) => entry.uid === 'floating-1');
  assert.equal(floating.date, '2027-01-10');
  assert.equal(floating.start, '15:00', '09:00 New York ist 15:00 Berlin');
  const windows = parsed.occurrences.find((entry) => entry.uid === 'windows-1');
  assert.equal(windows.start, '09:00');
  const lastFridays = parsed.occurrences.filter((entry) => entry.uid === 'last-friday-1');
  assert.deepEqual(
    lastFridays.map((entry) => entry.date),
    ['2027-01-29', '2027-02-26', '2027-03-26'],
    'BYDAY=-1FR trifft den letzten Freitag jedes Monats',
  );
});

test('Runde 18: ICS-Grenzfälle – Zeitzone pro Kalender, DST-Serie, mehrtägiger Ganztag und BYSETPOS', async () => {
  const parsed = ics.parseIcsCalendar(fixture('edge-cases.ics'), BERLIN);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.calendarNames, ['Tokio', 'New York']);

  const tokio = parsed.occurrences.find((entry) => entry.uid === 'edge-tokio-floating-1');
  assert.ok(tokio);
  assert.equal(tokio.date, '2027-02-10');
  assert.equal(tokio.start, '01:00', '09:00 Tokio ist 01:00 Berlin – nicht die Zeitzone des ersten Kalenders');
  const newYork = parsed.occurrences.find((entry) => entry.uid === 'edge-ny-floating-1');
  assert.ok(newYork);
  assert.equal(newYork.start, '15:00', '09:00 New York ist 15:00 Berlin');

  const series = parsed.occurrences
    .filter((entry) => entry.uid === 'edge-ny-dst-series-1')
    .map((entry) => `${entry.date} ${entry.start}–${entry.end}`);
  assert.deepEqual(
    series,
    [
      '2027-03-08 02:00–03:00',
      '2027-03-15 01:00–02:00',
      '2027-03-22 01:00–02:00',
      '2027-03-29 02:00–03:00',
    ],
    'Die New-York-Serie bleibt über US- und Berliner DST-Wechsel auf 20:00 New York',
  );

  const ferien = parsed.occurrences.find((entry) => entry.uid === 'edge-ferien-1');
  assert.ok(ferien);
  assert.equal(ferien.allDay, true);
  assert.equal(ferien.date, '2027-03-15');
  assert.equal(ferien.endDate, '2027-03-17', 'DTEND ist exklusiv: 15.–17.03. sind drei Ganztage');

  const lastWeekdays = parsed.occurrences
    .filter((entry) => entry.uid === 'edge-last-weekday-1')
    .map((entry) => entry.date);
  assert.deepEqual(
    lastWeekdays,
    ['2027-01-29', '2027-02-26', '2027-03-31', '2027-04-30'],
    'BYDAY=MO..FR mit BYSETPOS=-1 trifft den letzten Werktag jedes Monats',
  );
  assert.equal(parsed.occurrences.some((entry) => entry.title === 'Frühstück in Tokio' && entry.start !== '01:00'), false);

  const state = { events: [], timetable: {}, learning: { subjects: [], exams: [] } };
  const plan = ics.planIcsImport(parsed, { today: '2026-12-24', state });
  assert.equal(plan.ok, true);
  const ferienItem = plan.items.events.find((entry) => entry.externalId.startsWith('edge-ferien-1:'));
  assert.ok(ferienItem);
  assert.equal(ferienItem.endDate, '2027-03-17');
  assert.match(ferienItem.meta, /2027-03-15 – 2027-03-17 · Ganztägig/);
  const merged = ics.mergeIcsPlan(state, plan, {}, '2027-01-01T00:00:00.000Z');
  const ferienMerged = merged.changes.events.find((entry) => entry.title === 'Frühlingsfreizeit');
  assert.ok(ferienMerged);
  assert.equal(ferienMerged.endDate, '2027-03-17', 'Die mehrtägige Spanne bleibt beim Import erhalten');
});

// ---------------------------------------------------------------------------
// Runde 18: CSS split sync and parity of the lightweight helpers
// ---------------------------------------------------------------------------

function cssNodeSignatures(cssText) {
  const ast = postcss.parse(cssText);
  const signatures = [];
  const ruleSig = (rule) =>
    `${rule.selector}{${(rule.nodes || [])
      .filter((node) => node.type === 'decl')
      .map((node) => `${node.prop}:${node.value}${node.important ? '!important' : ''}`)
      .join(';')}}`;
  const atRuleSig = (atRule) => {
    const children = (atRule.nodes || [])
      .filter((node) => node.type !== 'comment')
      .map((node) => (node.type === 'rule' ? ruleSig(node) : node.type === 'atrule' ? atRuleSig(node) : node.toString().trim()))
      .join('');
    return `@${atRule.name} ${atRule.params}{${children}}`;
  };
  for (const node of ast.nodes) {
    if (node.type === 'rule') signatures.push(ruleSig(node));
    else if (node.type === 'atrule' && ['media', 'supports', 'container', 'layer'].includes(node.name)) {
      for (const child of node.nodes || []) {
        if (child.type === 'rule') signatures.push(ruleSig(child));
        else if (child.type === 'atrule') signatures.push(atRuleSig(child));
      }
    } else if (node.type === 'atrule') {
      signatures.push(atRuleSig(node));
    }
  }
  return signatures;
}

test('Runde 18: CSS-Split passt ohne Build zum Quell-CSS und ist bytegleich', async () => {
  const { generateCssSplit } = await import('../../app/scripts/split-dayclear-css.mjs');
  const generated = generateCssSplit(root, { quiet: true });
  for (const [file, content] of Object.entries(generated.files)) {
    assert.equal(read(file), content, `${file} muss zum Generatorergebnis passen (neu erzeugen mit node app/scripts/split-dayclear-css.mjs)`);
  }

  const sourceCss = ['src/styles.css', 'src/features.css', 'src/glass.css', 'app/src/public.css']
    .map((file) => cssNodeSignatures(read(file)))
    .flat()
    .sort();
  const outputCss = ['app/src/publicBase.css', 'app/src/sharedBase.css', 'app/src/css/lazy.css', 'app/src/css/intro.css']
    .map((file) => cssNodeSignatures(read(file)))
    .flat()
    .sort();
  assert.equal(outputCss.length, sourceCss.length, 'Keine CSS-Regel darf beim Split verloren gehen oder dazukommen');
  assert.deepEqual(outputCss, sourceCss, 'Alle Regeln und Keyframes stehen unverändert im Split');
  assert.ok(read('app/src/sharedBase.css').includes('@keyframes pop-in'), 'Verschachtelte Keyframes bleiben erhalten');
  assert.ok(read('app/src/css/intro.css').includes('.dc-intro'));
  assert.equal(read('app/src/css/lazy.css').includes('.dc-intro'), false);
  assert.equal(read('app/src/css/lazy.css').includes('.dc-wordmark'), false);
});

test('Runde 18: Leichte Helfer bleiben fachlich auf Augenhöhe der großen Module', () => {
  // learningLite gegen src/lib/learning.js
  for (const value of ['klassenarbeit', 'test', 'x', undefined]) {
    assert.equal(learningLite.examTypeLabel(value), learning.examTypeLabel(value));
  }
  for (const [date, today] of [
    ['2026-12-24', '2026-12-24'],
    ['2026-12-25', '2026-12-24'],
    ['2027-01-10', '2026-12-24'],
    ['2026-12-01', '2026-12-24'],
  ]) {
    assert.deepEqual(learningLite.examCountdown(date, today), learning.examCountdown(date, today));
  }
  for (const [title, subject] of [
    ['Arbeit: Mathe', 'Mathematik'],
    ['abschlussprüfung', 'Mathematik'],
    ['', ''],
    ['Test', ''],
  ]) {
    assert.equal(learningLite.examDisplayTitle(title, subject), learning.examDisplayTitle(title, subject));
  }
  const cards = [
    { id: 'c1', dueDate: '2026-12-24' },
    { id: 'c2', dueDate: '2026-12-30' },
    { id: 'c3' },
  ];
  assert.deepEqual(learningLite.dueCards(cards, '2026-12-24'), learning.dueCards(cards, '2026-12-24'));
  assert.equal(learningLite.isCardDue(cards[1], '2026-12-24'), learning.isCardDue(cards[1], '2026-12-24'));
  const exams = [
    { date: '2027-01-10', title: 'B' },
    { date: '2027-01-10', title: 'A' },
  ];
  assert.deepEqual(learningLite.sortExamsByDate(exams), learning.sortExamsByDate(exams));
  for (const event of [
    {},
    { source: 'webuntis', externalId: 'webuntis:exam:1' },
    { source: 'webuntis', externalId: 'x' },
    null,
  ]) {
    assert.equal(learningLite.webuntisExamRef(event), learning.webuntisExamRef(event));
  }
  for (const value of ['Klausur', 'mündlich Abfrage', 'Präsentation', 'Test', 'x', '']) {
    assert.equal(learningLite.inferExamType(value), learning.inferExamType(value), value);
  }
  const subjects = [
    { id: 's-math', name: 'Mathematik' },
    { id: 's-bio', name: 'Biologie' },
  ];
  for (const event of [
    { title: 'Klausur Biologie', note: 'x' },
    { title: 'Arbeit: Mathe', note: '' },
  ]) {
    assert.equal(learningLite.guessSubjectId(event, subjects), learning.guessSubjectId(event, subjects));
  }
  const rawLearning = {
    subjects,
    exams: [{ id: 'x1', title: 'Arbeit: Mathe', date: '2027-01-10', subjectId: 's-math' }],
    cards: [
      { id: 'c1', front: 'a', back: 'b', dueDate: '2026-12-24' },
      { id: 'c2', front: 'a', back: 'b', dueDate: '2026-12-30' },
    ],
    examSubjects: {},
  };
  const normalizedLearning = learning.normalizeLearning(rawLearning);
  const state = {
    events: [
      { id: 'e1', title: 'Arbeit: Mathe', date: '2027-01-10', start: '08:00', note: 'Klausur' },
      {
        id: 'e2',
        source: 'webuntis',
        externalId: 'webuntis:exam:1',
        title: 'Klausur Bio',
        date: '2027-01-12',
        note: 'test',
      },
    ],
    learning: normalizedLearning,
  };
  assert.deepEqual(
    learningLite.getAllExams(state),
    learning.getAllExams(state),
    'getAllExams muss auf normalisierten Daten identisch sein',
  );

  // gradeLite gegen src/lib/grades.js
  for (const [raw, task] of [
    [{ criteria: [{ criterion: 'Inhalt', maxPoints: 4 }, { name: 'Form', punkte: 2 }] }, { points: 6, prompt: 'Aufgabe' }],
    [null, { points: 5, prompt: 'Berechne x' }],
    [{ criteria: [{ criterion: 'Inhalt', maxPoints: 6 }] }, { points: 2, prompt: 'Kurz' }],
  ]) {
    assert.deepEqual(gradeLite.normalizeRubric(raw, task), grades.normalizeRubric(raw, task));
  }
  const rawHistory = [
    {
      id: 'hist-1',
      attemptId: 'attempt-1',
      kind: 'quiz',
      title: 'Quiz',
      subjectId: '',
      examId: null,
      libraryId: null,
      totalPoints: 10,
      earnedPoints: 7,
      percent: 70,
      grade: 2,
      empty: false,
      completedAt: '2026-12-20T10:00:00.000Z',
      criteria: [],
      tasks: [],
    },
    {
      id: 'hist-2',
      attemptId: 'attempt-2',
      kind: 'mock',
      title: 'Probeklausur',
      subjectId: '',
      examId: null,
      libraryId: null,
      totalPoints: 5,
      earnedPoints: 0,
      percent: 0,
      grade: null,
      empty: true,
      completedAt: '',
      criteria: [],
      tasks: [],
    },
  ];
  const normalizedHistory = grades.normalizeGradeHistory(rawHistory);
  assert.deepEqual(gradeLite.normalizeGradeHistory([]), []);
  assert.deepEqual(gradeLite.normalizeGradeHistory(null), []);
  assert.deepEqual(
    gradeLite.normalizeGradeHistory(structuredClone(normalizedHistory)),
    grades.normalizeGradeHistory(structuredClone(normalizedHistory)),
    'Gespeicherte Notenhistorie darf sich durch den leichten Helfer nicht verändern',
  );
  const rawHistories = [
    [
      {
        id: 'a',
        kind: 'quiz',
        subjectId: 's1',
        libraryId: 'lib-1',
        totalPoints: 10,
        earnedPoints: 7,
        grade: 2,
        tasks: [
          {
            id: 't1',
            topic: 'Algebra',
            prompt: 'Berechne 2+2',
            maxPoints: 5,
            earnedPoints: 4,
            criteria: [{ criterion: 'Inhalt', maxPoints: 5, earnedPoints: 4 }],
          },
          { id: 't2', topic: 'Geometrie', prompt: 'Fläche?', maxPoints: 5, earnedPoints: 3 },
        ],
        criteria: [{ name: 'Inhalt', punkte: 8, maxPoints: 10 }],
      },
      { id: 'a', kind: 'quiz', title: 'Doppelt', totalPoints: 1, earnedPoints: 1 },
      { id: '', kind: 'mock' },
      'kaputt',
    ],
    [
      {
        id: 'hist-3',
        kind: 'trainer',
        title: 'Trainer',
        totalPoints: 5,
        earnedPoints: 0,
        tasks: [{ id: 'T1', prompt: 'Was?', empty: true, criteria: [] }],
        criteria: [],
      },
    ],
  ];
  for (const raw of rawHistories) {
    assert.deepEqual(
      gradeLite.normalizeGradeHistory(structuredClone(raw)),
      grades.normalizeGradeHistory(structuredClone(raw)),
      'Auch rohe Notenhistorie wird im leichten Helfer kanonisch wie in der Fachlogik',
    );
  }
  const task = {
    id: 't1',
    prompt: 'Was ist X?',
    points: 5,
    answer: 'X ist Y',
    userAnswer: 'Antwort',
    feedback: 'ok',
  };
  const rich = grades.evaluateTaskGrade({
    task,
    earnedPoints: 4,
    verdict: 'Gut',
    reason: 'Weil',
    strengths: ['a'],
    improvements: ['b'],
    example: 'c',
    feedback: 'ok',
    missing: '',
    repeat: '',
  });
  const rawMock = {
    subjects: [{ id: 's1', name: 'Mathematik' }],
    mockAttempts: [
      {
        id: 'm1',
        title: 'Probe',
        subjectId: 's1',
        completedAt: '2026-12-20T10:00:00.000Z',
        tasks: [
          {
            id: 'T1',
            topic: 'Algebra',
            prompt: 'Berechne 2+2',
            points: 5,
            answer: '4',
            userAnswer: 'Antwort',
            earnedPoints: 4,
            ...rich,
          },
        ],
      },
    ],
  };
  const normalizedMock = learning.normalizeLearning(rawMock).mockAttempts[0].tasks[0];
  assert.ok(normalizedMock.criteria.length > 0);
  assert.deepEqual(
    gradeLite.normalizeStoredGradeFields(normalizedMock, normalizedMock),
    grades.normalizeStoredGradeFields(normalizedMock, normalizedMock),
    'Gespeicherte Bewertungsfelder bleiben unverändert',
  );
  assert.deepEqual(gradeLite.normalizeStoredGradeFields({ evil: 1 }, {}), {});

  // topicHistoryLite gegen app/src/topicHistory.js
  const historySamples = [
    null,
    { days: [{ date: 'bad' }, { date: '2026-12-05', overall: 45 }] },
    {
      days: [
        { date: '2026-12-01', subjects: { a: 70, b: 50 }, overall: 60 },
        { date: '2026-12-02', subjects: { a: 120, x: 5 } },
      ],
      weeks: [{ start: '2026-11-23', subjects: { a: { value: 50, samples: 2 } }, overall: { value: 55, samples: 2 } }],
    },
  ];
  for (const raw of historySamples) {
    for (const allowed of [null, ['a']]) {
      assert.deepEqual(
        topicHistoryLite.normalizeTopicHistory(structuredClone(raw), allowed),
        topicHistory.normalizeTopicHistory(structuredClone(raw), allowed),
      );
    }
  }
  assert.deepEqual(
    topicHistoryLite.normalizeTopicHistory({ days: [{ date: '2026-12-01', overall: 10 }] }, new Set(['a'])),
    topicHistory.normalizeTopicHistory({ days: [{ date: '2026-12-01', overall: 10 }] }, new Set(['a'])),
  );
  assert.equal(topicHistoryLite.TOPIC_HISTORY_MAX_DAILY_DAYS, topicHistory.TOPIC_HISTORY_MAX_DAILY_DAYS);
  assert.equal(topicHistoryLite.TOPIC_HISTORY_MAX_WEEKS, topicHistory.TOPIC_HISTORY_MAX_WEEKS);

  // examDayLite gegen app/src/examDay.js
  for (const value of ['2026-12-24', '2026-02-29', '2028-02-29', '2026-12-32', 'x', '', null]) {
    assert.equal(examDayLite.isValidExamDateKey(value), examDay.isValidExamDateKey(value), String(value));
  }
  for (const value of [null, [], ['calm', 'review', 'x', 'review'], ['bring']]) {
    assert.deepEqual(examDayLite.normalizeExamChecklist(value), examDay.normalizeExamChecklist(value));
  }
  for (const raw of [
    null,
    {
      checklists: { '2026-12-24': ['calm', 'review', 'x'], bad: ['bring'], '2026-12-25': [] },
      closures: ['2026-12-24', '2026-12-24', 'x', '2026-12-25'],
    },
  ]) {
    assert.deepEqual(
      examDayLite.normalizeExamDayState(structuredClone(raw)),
      examDay.normalizeExamDayState(structuredClone(raw)),
    );
  }
});
