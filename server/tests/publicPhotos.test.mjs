import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  EXAM_UNREADABLE_MARK,
  INCOMPLETE_EXAM_MESSAGE,
  INCOMPLETE_TIMETABLE_MESSAGE,
  NO_EXAM_MESSAGE,
  NO_TIMETABLE_MESSAGE,
  PHOTO_ACCEPT,
  PHOTO_BACKUP_NOTE,
  PHOTO_MAX_BYTES,
  PHOTO_MIME_TYPES,
  PHOTO_PRIVACY_NOTE,
  PHOTO_PRIVACY_NOTE_LOCAL,
  TIMETABLE_UNREADABLE_MARK,
  applyTimetableRows,
  clearExamUnclearField,
  clearUnclearField,
  defaultExamTitle,
  examRowErrorText,
  examRowIssues,
  normalizeClock,
  normalizeExamPhoto,
  normalizeExamType,
  normalizeTimetablePhoto,
  normalizeWeekValue,
  normalizeWeekday,
  parseExamDate,
  preparePhotoForPublic,
  timetableRowErrorText,
  timetableRowIssues,
  validatePhotoFile,
} from '../../src/lib/photoImport.js';
import { MAX_IMAGE_DIMENSION, imageResizePlan, prepareImageForUpload } from '../../src/lib/media.js';
import { buildPublicSetupChanges } from '../../app/src/publicSetup.js';
import { createEmptyState } from '../../src/data/sampleData.js';

const root = process.cwd();
const source = (file) => readFileSync(path.join(root, file), 'utf8');

test('Foto-Dateien: Typ, Größe und leere Dateien werden vor dem Lesen geprüft', () => {
  assert.deepEqual(PHOTO_MIME_TYPES, ['image/jpeg', 'image/png', 'image/webp']);
  assert.equal(PHOTO_ACCEPT, 'image/jpeg,image/png,image/webp');
  assert.match(validatePhotoFile(null).error, /zuerst ein Foto/);
  assert.match(validatePhotoFile({ type: 'application/pdf', name: 'brief.pdf', size: 1000 }).error, /Dateityp/);
  assert.match(
    validatePhotoFile({ type: 'application/x-msdownload', name: 'virus.exe', size: 10 }).error,
    /JPG, PNG oder WebP/,
  );
  assert.match(validatePhotoFile({ type: 'image/jpeg', name: 'leer.jpg', size: 0 }).error, /leer/);
  assert.match(
    validatePhotoFile({ type: 'image/jpeg', name: 'riesig.jpg', size: PHOTO_MAX_BYTES + 1 }).error,
    /zu groß \(maximal 25 MB\)/,
  );
  assert.deepEqual(
    validatePhotoFile({ type: 'image/jpg', name: 'plan.JPG', size: 2048 }),
    { ok: true, mime: 'image/jpeg', size: 2048 },
  );
  assert.deepEqual(
    validatePhotoFile({ type: 'image/png', name: 'tafel.png', size: 1024 }),
    { ok: true, mime: 'image/png', size: 1024 },
  );
  assert.deepEqual(
    validatePhotoFile({ type: 'image/webp', name: 'notiz.webp', size: 10 }),
    { ok: true, mime: 'image/webp', size: 10 },
  );
  // Files without a MIME type fall back to a safe extension.
  assert.equal(validatePhotoFile({ type: '', name: 'foto.png', size: 10 }).mime, 'image/png');
  assert.equal(validatePhotoFile({ type: '', name: 'foto.jpeg', size: 10 }).mime, 'image/jpeg');
  assert.match(validatePhotoFile({ type: '', name: 'foto.gif', size: 10 }).error, /Dateityp/);
});

test('Bildverkleinerung: Plan und Geräte-Verkleinerung auf höchstens 1600 px JPEG', async () => {
  assert.equal(MAX_IMAGE_DIMENSION, 1600);
  assert.deepEqual(imageResizePlan(4000, 3000), { width: 1600, height: 1200, scale: 0.4 });
  assert.deepEqual(imageResizePlan(1200, 3000), { width: 640, height: 1600, scale: 1600 / 3000 });
  assert.deepEqual(imageResizePlan(800, 600), { width: 800, height: 600, scale: 1 });
  assert.deepEqual(imageResizePlan(2000, 1000, 1000), { width: 1000, height: 500, scale: 0.5 });
  assert.equal(imageResizePlan(0, 100), null);
  assert.equal(imageResizePlan('kaputt', 100), null);

  const saved = {
    createImageBitmap: globalThis.createImageBitmap,
    document: globalThis.document,
    FileReader: globalThis.FileReader,
  };
  let closed = false;
  let drawn = null;
  let blobType = '';
  globalThis.createImageBitmap = async () => ({
    width: 3200,
    height: 2400,
    close() {
      closed = true;
    },
  });
  globalThis.document = {
    createElement: (tag) => {
      assert.equal(tag, 'canvas');
      return {
        width: 0,
        height: 0,
        getContext: () => ({
          fillStyle: '',
          fillRect() {},
          drawImage(_source, x, y, width, height) {
            drawn = { x, y, width, height };
          },
        }),
        toBlob: (callback, type) => {
          blobType = type;
          callback(new Blob([new Uint8Array([1, 2, 3])], { type }));
        },
      };
    },
  };
  globalThis.FileReader = class {
    readAsDataURL() {
      this.result = 'data:image/jpeg;base64,AQID';
      this.onload();
    }
  };
  try {
    const prepared = await prepareImageForUpload({
      type: 'image/png',
      name: 'tafel.png',
      size: 900000,
    });
    assert.equal(closed, true, 'Bitmap wird nach dem Zeichnen geschlossen');
    assert.deepEqual(drawn, { x: 0, y: 0, width: 1600, height: 1200 });
    assert.equal(blobType, 'image/jpeg');
    assert.equal(prepared.mime, 'image/jpeg');
    assert.equal(prepared.name, 'tafel.jpg');
    assert.equal(prepared.width, 1600);
    assert.equal(prepared.height, 1200);
    assert.equal(prepared.dataBase64, 'AQID');

    await assert.rejects(
      () => prepareImageForUpload({ type: 'application/pdf', name: 'brief.pdf', size: 100 }),
      /Bitte wähle ein Foto oder Bild aus/,
    );

    // Public photo path: strict type check then the same resize; no type + .jpg works.
    const publicPhoto = await preparePhotoForPublic(
      new File([new Uint8Array([1, 2, 3])], 'plan.jpg', { type: '' }),
    );
    assert.equal(publicPhoto.mime, 'image/jpeg');
    assert.equal(publicPhoto.name, 'plan.jpg');
    assert.equal(publicPhoto.width, 1600);
    assert.equal(publicPhoto.height, 1200);

    await assert.rejects(
      () => preparePhotoForPublic({ type: 'application/pdf', name: 'brief.pdf', size: 100 }),
      /Dateityp/,
    );
    await assert.rejects(
      () => preparePhotoForPublic({ type: 'image/jpeg', name: 'riesig.jpg', size: PHOTO_MAX_BYTES + 1 }),
      /zu groß/,
    );
  } finally {
    globalThis.createImageBitmap = saved.createImageBitmap;
    globalThis.document = saved.document;
    globalThis.FileReader = saved.FileReader;
  }
});

test('Stundenplan-Antwort: klare Zellen werden übernommen, unklare bleiben leer und markiert', () => {
  const parsed = {
    lessons: [
      { day: 'Montag', start: '8:00', end: '8.45', subject: 'Mathematik', room: 'R 204', week: 'jede Woche' },
      { day: 'Di', start: '9:45', end: '??', subject: 'Deutsch?', room: 'unleserlich', week: 'A' },
      { day: 'Samstag', start: '10:00', end: '11:00', subject: 'AG', room: '', week: 'every' },
      { day: 'Mi', start: '08:00', end: '07:00', subject: 'Physik', room: '', week: 'B', unclear: ['room'] },
      { day: 'Do', start: '13:00', end: '13:45', subject: 'Englisch', room: '??', week: '' },
      { day: 'Fr', start: '08:00', end: '08:45', subject: 'Biologie', room: '', week: 'unklar' },
      { subject: '', start: '', end: '', room: '', week: '' },
    ],
    notes: '  A-Woche gilt ab 12.1.  ',
  };
  const result = normalizeTimetablePhoto(parsed);
  assert.ok(result.value, 'Antwort wird akzeptiert');
  assert.equal(result.value.lessons.length, 6, 'leere Zeile wird verworfen');
  assert.equal(result.value.notes, 'A-Woche gilt ab 12.1.');

  const [first, second, saturday, physics, english, friday] = result.value.lessons;
  assert.deepEqual(
    { day: first.day, start: first.start, end: first.end, subject: first.subject, room: first.room, week: first.week, unclear: first.unclear },
    { day: 'mon', start: '08:00', end: '08:45', subject: 'Mathematik', room: 'R 204', week: 'every', unclear: [] },
  );

  // Unclear cells: empty and flagged, never guessed or partly kept.
  assert.equal(second.day, 'tue');
  assert.equal(second.start, '09:45');
  assert.equal(second.end, '');
  assert.equal(second.subject, '');
  assert.equal(second.room, '');
  assert.equal(second.week, 'A');
  assert.deepEqual(second.unclear, ['end', 'subject', 'room']);

  // Saturday does not exist in the app week: day stays empty and flagged.
  assert.equal(saturday.day, '');
  assert.equal(saturday.subject, 'AG');
  assert.deepEqual(saturday.unclear, ['day']);

  // End before start is invalid and flagged, plus the explicit room flag.
  assert.equal(physics.end, '');
  assert.equal(physics.week, 'B');
  assert.deepEqual(physics.unclear, ['end', 'room']);

  // Room with "??" is cleared and flagged; missing week means every week.
  assert.equal(english.room, '');
  assert.equal(english.week, 'every');
  assert.deepEqual(english.unclear, ['room']);

  // Unclear week stays empty and flagged.
  assert.equal(friday.week, '');
  assert.deepEqual(friday.unclear, ['week']);

  // Grouped day shape from the model is accepted as well.
  const grouped = normalizeTimetablePhoto({
    days: [
      {
        day: 'Montag',
        lessons: [{ start: '08:00', end: '08:45', subject: 'Mathe', room: '101' }, 'Sport'],
      },
    ],
  });
  assert.equal(grouped.value.lessons.length, 2);
  assert.equal(grouped.value.lessons[0].day, 'mon');
  assert.equal(grouped.value.lessons[0].room, '101');
  assert.equal(grouped.value.lessons[1].day, 'mon');
  assert.equal(grouped.value.lessons[1].subject, 'Sport');
  assert.deepEqual(grouped.value.lessons[1].unclear, ['start', 'end']);

  // No timetable / only unreadable content: clear German message instead of data.
  assert.deepEqual(normalizeTimetablePhoto(null), { error: NO_TIMETABLE_MESSAGE });
  assert.deepEqual(normalizeTimetablePhoto({ lessons: [] }), { error: NO_TIMETABLE_MESSAGE });
  assert.deepEqual(
    normalizeTimetablePhoto({
      lessons: [{ day: '?', start: '?', end: '?', subject: '?', room: '?', week: '?' }],
    }),
    { error: NO_TIMETABLE_MESSAGE },
  );

  assert.equal(normalizeClock('8:05'), '08:05');
  assert.equal(normalizeClock('23.59'), '23:59');
  assert.equal(normalizeClock('24:00'), '');
  assert.equal(normalizeClock('08:60'), '');
  assert.equal(normalizeClock('8 Uhr'), '');
  assert.equal(normalizeClock(8.5), '');
  assert.equal(normalizeWeekday('Samstag'), 'sat');
  assert.equal(normalizeWeekday('Donnerstag'), 'thu');
  assert.equal(normalizeWeekday('Feiertag'), '');
  assert.equal(normalizeWeekValue('jede Woche'), 'every');
  assert.equal(normalizeWeekValue(''), 'every');
  assert.equal(normalizeWeekValue('B-Woche?'), '');
  assert.equal(normalizeWeekValue('KW 12'), 'KW 12');
});

test('Zellen-Markierung: Pflichtfelder blockieren, Bearbeiten entfernt die Markierung', () => {
  const row = {
    id: 'photo-lesson-1',
    day: 'tue',
    start: '09:45',
    end: '',
    subject: '',
    room: '',
    week: 'A',
    unclear: ['end', 'subject', 'room'],
  };
  const issues = timetableRowIssues(row);
  assert.deepEqual(
    issues.map((issue) => issue.field),
    ['end', 'subject'],
  );
  assert.match(timetableRowErrorText(row), /Endzeit fehlt/);
  assert.match(timetableRowErrorText(row), /Fach fehlt/);

  const cleared = clearUnclearField(row, 'subject');
  assert.deepEqual(cleared.unclear, ['end', 'room']);
  assert.deepEqual(row.unclear, ['end', 'subject', 'room'], 'Original bleibt unverändert');
  assert.equal(clearUnclearField(cleared, 'day'), cleared, 'nicht markiertes Feld bleibt gleich');

  const fixed = clearUnclearField(clearUnclearField({ ...row, end: '10:30', subject: 'Mathe' }, 'end'), 'subject');
  assert.deepEqual(timetableRowIssues(fixed), [], 'gefüllte Felder sind gültig');
  assert.deepEqual(fixed.unclear, ['room']);

  assert.deepEqual(
    timetableRowIssues({ ...row, day: 'sat' }).map((issue) => issue.field),
    ['day', 'end', 'subject'],
  );
  assert.deepEqual(
    timetableRowIssues({ ...row, end: '09:00' }).map((issue) => issue.field),
    ['end', 'subject'],
  );
  assert.match(timetableRowErrorText({ ...row, end: '09:00' }), /Endzeit muss nach der Startzeit liegen/);
  assert.deepEqual(
    timetableRowIssues({ ...row, week: '?' }).map((issue) => issue.field),
    ['end', 'subject', 'week'],
  );
  // An unclear week (empty string from the normalizer) must block, not become "every".
  assert.deepEqual(
    timetableRowIssues({ ...row, end: '10:30', subject: 'Mathe', week: '' }).map((issue) => issue.field),
    ['week'],
  );
  assert.deepEqual(
    timetableRowIssues({ ...row, end: '10:30', subject: 'Mathe', week: undefined }).map((issue) => issue.field),
    ['week'],
  );
  assert.deepEqual(
    timetableRowIssues({ ...row, day: 'mon', end: '10:30', subject: 'Mathe', week: 'jede Woche' }),
    [],
  );
  // Optional unclear room is allowed only after confirmation; the issue list stays empty.
  assert.deepEqual(
    timetableRowIssues({ ...row, day: 'mon', end: '10:30', subject: 'Mathe', room: '' }),
    [],
  );
});

test('Tabellenübernahme: ergänzen, Duplikate überspringen, ersetzen und abweichende Wochen', () => {
  const empty = createEmptyState(new Date('2026-12-22T10:00:00Z'));
  const now = new Date('2026-12-22T10:00:00Z');
  let counter = 0;
  const makeId = (prefix) => `${prefix}-${++counter}`;

  const first = applyTimetableRows(
    empty,
    [
      { day: 'mon', start: '08:00', end: '08:45', subject: 'Mathematik', room: 'R 204', week: 'every' },
      { day: 'mon', start: '08:00', end: '08:45', subject: 'Mathematik', room: 'R 204', week: 'every' },
      { day: 'tue', start: '09:45', end: '10:30', subject: 'Physik', room: '', week: 'every' },
      { day: 'mon', start: '08:00', end: '08:45', subject: 'Mathematik', room: 'R 204', week: 'A' },
      { day: 'wed', start: '11:00', end: '11:45', subject: 'Englisch', room: 'E 1', week: 'B' },
      { day: 'thu', start: '08:00', end: '08:45', subject: 'Biologie', room: '', week: 'KW 12' },
    ],
    { mode: 'add', makeId, now },
  );
  assert.equal(first.ok, true);
  assert.equal(first.regularCount, 2);
  assert.equal(first.weekCount, 3);
  assert.equal(first.skipped, 1);
  assert.equal(first.total, 5);
  assert.equal(first.timetable.mon.length, 1);
  assert.equal(first.timetable.mon[0].subject, 'Mathematik');
  assert.equal(first.timetable.mon[0].id, 'lesson-1');
  assert.equal(first.timetable.mon[0].source, 'local');
  assert.equal(first.timetable.mon[0].externalId, null);
  assert.equal(first.timetable.tue.length, 1);
  assert.equal(first.timetable.tue[0].id, 'lesson-2');
  assert.equal(first.timetable.wed.length, 0);
  assert.equal(first.timetableWeeks.length, 3);
  assert.deepEqual(
    first.timetableWeeks.map((entry) => `${entry.week}:${entry.day}:${entry.subject}`),
    ['A:mon:Mathematik', 'B:wed:Englisch', 'KW 12:thu:Biologie'],
  );
  assert.equal(first.timetableWeeks[0].source, 'photo');
  assert.equal(first.timetableWeeks[0].start, '08:00');
  assert.equal(first.timetableWeeks[0].createdAt, now.toISOString());

  // Adding again from a fresh state must not duplicate anything.
  const again = applyTimetableRows(empty, [
    { day: 'mon', start: '08:00', end: '08:45', subject: 'Mathematik', room: 'R 204', week: 'every' },
    { day: 'thu', start: '12:00', end: '12:45', subject: 'Kunst', room: '', week: 'every' },
  ], { mode: 'add', makeId, now });
  assert.equal(again.regularCount, 2);
  assert.equal(again.skipped, 0);

  const stateAfterFirst = { ...empty, timetable: first.timetable, timetableWeeks: first.timetableWeeks };
  const merged = applyTimetableRows(
    stateAfterFirst,
    [
      { day: 'mon', start: '08:00', end: '08:45', subject: 'Mathematik', room: 'R 204', week: 'every' },
      { day: 'fri', start: '08:00', end: '08:45', subject: 'Chemie', room: 'C 2', week: 'every' },
    ],
    { mode: 'add', makeId, now },
  );
  assert.equal(merged.skipped, 1, 'gleiche Stunde wird nicht doppelt angelegt');
  assert.equal(merged.regularCount, 1);
  assert.equal(merged.timetable.mon.length, 1);
  assert.equal(merged.timetable.fri[0].subject, 'Chemie');
  assert.equal(merged.timetableWeeks.length, 3, 'bestehende Wochen bleiben beim Ergänzen');

  // Unknown day keys already in state stay intact.
  const customState = {
    timetable: { ...first.timetable, sat: [{ id: 'sat-1', subject: 'AG', start: '10:00', end: '11:00' }] },
    timetableWeeks: first.timetableWeeks,
  };
  const custom = applyTimetableRows(
    customState,
    [{ day: 'mon', start: '09:00', end: '09:45', subject: 'Musik', room: '', week: 'every' }],
    { mode: 'add', makeId, now },
  );
  assert.equal(custom.timetable.sat.length, 1, 'Samstag bleibt erhalten');

  // Replace swaps weekly lessons and earlier photo weeks, WebUntis stays separate.
  const replaced = applyTimetableRows(
    stateAfterFirst,
    [
      { day: 'tue', start: '08:00', end: '08:45', subject: 'Mathematik', room: 'R 204', week: 'every' },
      { day: 'tue', start: '08:00', end: '08:45', subject: 'Mathematik', room: 'R 204', week: 'every' },
      { day: 'fri', start: '08:00', end: '08:45', subject: 'Geschichte', room: '', week: 'B' },
    ],
    { mode: 'replace', makeId, now },
  );
  assert.equal(replaced.ok, true);
  assert.equal(replaced.regularCount, 1);
  assert.equal(replaced.weekCount, 1);
  assert.equal(replaced.skipped, 1);
  assert.equal(replaced.timetable.mon.length, 0, 'alte Stunden ersetzt');
  assert.equal(replaced.timetable.tue.length, 1);
  assert.equal(replaced.timetableWeeks.length, 1);
  assert.equal(replaced.timetableWeeks[0].week, 'B');
  assert.equal(stateAfterFirst.timetable.mon.length, 1, 'Eingabe bleibt unverändert');

  // Incomplete rows and empty lists are rejected without saving.
  assert.deepEqual(applyTimetableRows(empty, [], { makeId, now }), {
    error: 'Es gibt keine Stunden zum Übernehmen.',
  });
  assert.deepEqual(
    applyTimetableRows(empty, [{ day: 'mon', start: '08:00', end: '', subject: 'Mathe', week: 'every' }], {
      makeId,
      now,
    }),
    { error: INCOMPLETE_TIMETABLE_MESSAGE },
  );
  assert.equal(empty.timetable.mon.length, 0);
  assert.deepEqual(
    applyTimetableRows(
      empty,
      [{ day: 'mon', start: '08:00', end: '08:45', subject: 'Mathe', room: '', week: '' }],
      { makeId, now },
    ),
    { error: INCOMPLETE_TIMETABLE_MESSAGE },
    'unklare Woche wird nicht still als jede Woche gespeichert',
  );
  assert.equal(empty.timetable.mon.length, 0);
});

test('Prüfungs-Antwort: Termin und Fach werden gelesen, unklare Felder markiert', () => {
  assert.equal(parseExamDate('2027-01-14'), '2027-01-14');
  assert.equal(parseExamDate('14.1.2027'), '2027-01-14');
  assert.equal(parseExamDate('14/01/2027'), '2027-01-14');
  assert.equal(parseExamDate('31.2.2027'), '');
  assert.equal(parseExamDate('14.01.27'), '');
  assert.equal(parseExamDate('nächsten Dienstag'), '');
  assert.equal(parseExamDate(''), '');

  assert.equal(normalizeExamType('Klassenarbeit'), 'klassenarbeit');
  assert.equal(normalizeExamType('Klausur'), 'klassenarbeit');
  assert.equal(normalizeExamType('Test'), 'test');
  assert.equal(normalizeExamType('mündlich'), 'muendlich');
  assert.equal(normalizeExamType('Referat'), 'praesentation');
  assert.equal(normalizeExamType('Abiturprüfung'), 'abschlusspruefung');
  assert.equal(normalizeExamType('Unbekannt'), '');
  assert.equal(normalizeExamType('?'), '');

  const today = '2026-12-22';
  const result = normalizeExamPhoto(
    {
      exams: [
        {
          subject: 'Mathematik',
          date: '14.1.2027',
          type: 'Klassenarbeit',
          title: '',
          note: 'Raum 204, Taschenrechner nicht vergessen',
          unclear: [],
        },
        { subject: 'Deutsch?', date: '??', type: '', title: 'Aufsatz', note: '' },
        { subject: 'Biologie', date: '01.12.2026', type: 'Test', title: '', note: '' },
        { subject: 'Physik', date: '2027-02-01', type: 'Test', unclear: ['date'] },
        { subject: 'Chemie', date: '2027-03-02', type: '?', title: '?', note: '?' },
      ],
    },
    { today },
  );
  assert.ok(result.value);
  const [math, german, bio, physics, chemistry] = result.value.exams;
  assert.deepEqual(
    { subject: math.subject, date: math.date, type: math.type, title: math.title, note: math.note, unclear: math.unclear },
    {
      subject: 'Mathematik',
      date: '2027-01-14',
      type: 'klassenarbeit',
      title: '',
      note: 'Raum 204, Taschenrechner nicht vergessen',
      unclear: [],
    },
  );
  assert.deepEqual(examRowIssues(math, { today }), []);
  assert.equal(defaultExamTitle(math), 'Prüfung Mathematik');
  assert.equal(defaultExamTitle({ ...math, type: 'abschlusspruefung' }), 'Abschlussprüfung Mathematik');
  assert.equal(defaultExamTitle({ subject: 'Mathe', title: 'Klassenarbeit: Ableitungen' }), 'Klassenarbeit: Ableitungen');
  assert.equal(defaultExamTitle({}), 'Prüfung');

  // Unclear subject/date/type stay empty and flagged; given title is kept.
  assert.deepEqual(
    { subject: german.subject, date: german.date, type: german.type, title: german.title, unclear: german.unclear },
    { subject: '', date: '', type: '', title: 'Aufsatz', unclear: ['subject', 'date', 'type'] },
  );
  assert.deepEqual(
    examRowIssues(german, { today }).map((issue) => issue.field),
    ['subject', 'date', 'type'],
  );
  assert.match(examRowErrorText(german, { today }), /Fach fehlt/);
  assert.match(examRowErrorText(german, { today }), /Datum fehlt oder ist ungültig/);
  assert.match(examRowErrorText(german, { today }), /Art fehlt/);
  assert.deepEqual(clearExamUnclearField(german, 'date').unclear, ['subject', 'type']);

  // A past date is kept visible, flagged and blocks until corrected.
  assert.equal(bio.date, '2026-12-01');
  assert.deepEqual(bio.unclear, ['date']);
  assert.match(examRowErrorText(bio, { today }), /heute oder später/);
  const fixedBio = clearExamUnclearField({ ...bio, date: '2027-01-12' }, 'date');
  assert.deepEqual(examRowIssues(fixedBio, { today }), []);

  // Explicitly unclear date from the model is cleared even if a date was there.
  assert.equal(physics.date, '');
  assert.deepEqual(physics.unclear, ['date']);

  // Unclear optional fields are cleared, not guessed.
  assert.equal(chemistry.type, '');
  assert.equal(chemistry.title, '');
  assert.equal(chemistry.note, '');
  assert.deepEqual(chemistry.unclear, ['type', 'title', 'note']);

  // Single-object answer is accepted; empty/garbage answers give a clear message.
  const single = normalizeExamPhoto({ subject: 'Geschichte', date: '2027-04-05', type: 'Referat' }, { today });
  assert.equal(single.value.exams.length, 1);
  assert.equal(single.value.exams[0].type, 'praesentation');
  assert.deepEqual(normalizeExamPhoto({ exams: [] }, { today }), { error: NO_EXAM_MESSAGE });
  assert.deepEqual(normalizeExamPhoto(null, { today }), { error: NO_EXAM_MESSAGE });
  assert.match(INCOMPLETE_EXAM_MESSAGE, /markierten Pflichtfelder/);
});

test('Einrichtung: bestätigte Stundenplan-Zeilen und Prüfungstermine landen im Zustand', () => {
  const now = new Date('2026-12-22T10:00:00Z');
  const previous = createEmptyState(now);
  let counter = 0;
  const makeId = (prefix) => `${prefix}-${++counter}`;
  const result = buildPublicSetupChanges(
    previous,
    {
      name: '  Phil  ',
      role: 'schueler',
      modules: ['today', 'timetable', 'learn'],
      grade: '9',
      schoolState: 'Bayern',
      schoolType: 'Gymnasium',
      graduation: 'abitur',
      subjectNames: ['Mathematik'],
      exams: [
        { subject: 'Mathematik', date: '2027-01-14', type: 'test' },
        { subject: '', date: '', type: 'klassenarbeit' },
      ],
      timetable: [
        { day: 'mon', start: '08:00', end: '08:45', subject: 'Mathematik', room: 'R 204', week: 'every' },
        { day: 'mon', start: '08:00', end: '08:45', subject: 'Mathematik', room: 'R 204', week: 'every' },
        { day: 'tue', start: '09:45', end: '10:30', subject: 'Physik', room: '', week: 'A' },
      ],
      remindersEnabled: false,
    },
    { now, makeId },
  );
  assert.equal(result.meta.ownerName, 'Phil');
  assert.equal(result.meta.onboardingDone, true);
  assert.equal(result.meta.role, 'schueler');
  assert.ok(result.meta.modules.includes('timetable'));
  assert.equal(result.learning.subjects.length, 1);
  assert.equal(result.learning.subjects[0].name, 'Mathematik');
  assert.equal(result.learning.exams.length, 1);
  assert.equal(result.learning.exams[0].title, 'Prüfung Mathematik');
  assert.equal(result.learning.exams[0].type, 'test');
  assert.equal(result.learning.exams[0].date, '2027-01-14');
  assert.equal(result.timetable.mon.length, 1, 'doppelte Zeile wird nur einmal gespeichert');
  assert.equal(result.timetable.mon[0].subject, 'Mathematik');
  assert.equal(result.timetableWeeks.length, 1);
  assert.equal(result.timetableWeeks[0].week, 'A');
  assert.equal(result.timetableWeeks[0].day, 'tue');
  assert.equal(result.timetableWeeks[0].subject, 'Physik');

  // An incomplete timetable row blocks only the timetable, not the whole setup.
  const invalid = buildPublicSetupChanges(
    previous,
    {
      name: 'Phil',
      role: 'schueler',
      modules: ['today', 'timetable'],
      subjectNames: [],
      exams: [],
      timetable: [{ day: 'mon', start: '08:00', end: '', subject: 'Mathe', week: 'every' }],
    },
    { now, makeId },
  );
  assert.equal(invalid.timetable, undefined);
  assert.equal(invalid.timetableWeeks, undefined);
  assert.equal(invalid.meta.onboardingDone, true);

  // Without photo: no timetableRows means existing timetable stays untouched.
  const noPhoto = buildPublicSetupChanges(previous, { name: 'Phil', role: 'schueler', modules: ['today'] }, { now, makeId });
  assert.equal(noPhoto.timetable, undefined);
});

test('Datenschutz: public Speicher behält Wochen, Sicherung enthält keine Fotos', () => {
  const url = (file) => pathToFileURL(path.join(root, file)).href;
  const script = `
    globalThis.__TAGESKLAR_VARIANT__ = 'public';
    const store = await import(${JSON.stringify(url('src/data/store.js'))});
    const sample = await import(${JSON.stringify(url('src/data/sampleData.js'))});
    const backup = await import(${JSON.stringify(url('src/lib/backup.js'))});
    const empty = sample.createEmptyState(new Date(2026, 11, 22, 10));
    const raw = JSON.parse(JSON.stringify(empty));
    raw.meta.onboardingDone = true;
    raw.timetable = {
      ...empty.timetable,
      mon: Array.from({ length: 60 }, (_, index) => ({
        id: 'lesson-' + index,
        subject: 'Mathematik',
        room: 'R 204',
        start: '08:00',
        end: '08:45',
      })),
    };
    raw.timetableWeeks = [
      { id: 'tweek-1', week: 'A', day: 'mon', subject: 'Mathematik', room: 'R 204', start: '08:00', end: '08:45', source: 'photo', createdAt: '2026-12-22T10:00:00.000Z', updatedAt: '2026-12-22T10:00:00.000Z' },
      { week: 'B', day: 'tue', subject: 'Ohne ID' },
      { id: 5, week: 'C' },
      'kaputt',
      null,
    ];
    raw.learning = {
      materials: [
        { id: 'mat-1', title: 'Biologie', kind: 'material', text: 'Die Zelle ist die kleinste Einheit.', textOrigin: 'ai', fileId: 'aaaaaaaaaaaaaaaaaaaaaaaa.jpg', createdAt: '2026-12-22T10:00:00.000Z', updatedAt: '2026-12-22T10:00:00.000Z', dataBase64: 'QUJDRA==', photo: 'data:image/jpeg;base64,QUJDRA==' },
        { id: 'mat-2', title: 'Fremd', kind: 'material', text: 'x', fileId: 'evil.jpg', dataBase64: 'QUJDRA==' },
      ],
    };
    const imported = store.prepareImportedState(raw);
    const memory = {
      getItem: (key) => (key === 'dayclear.store.v1' ? JSON.stringify(imported) : null),
      setItem() {},
      removeItem() {},
    };
    const exported = backup.buildBackup({
      storage: memory,
      learnFiles: [{ id: 'aaaaaaaaaaaaaaaaaaaaaaaa.jpg', dataBase64: 'QUJDRA==' }],
      learnFilesIncluded: true,
      now: new Date('2026-12-22T14:05:00Z'),
    });
    const text = JSON.stringify(exported);
    const validated = backup.validateBackup(JSON.parse(text));
    const materials = validated.data.store.learning.materials;
    console.log(JSON.stringify({
      weeks: imported.timetableWeeks,
      monCount: imported.timetable.mon.length,
      materialIds: materials.map((item) => item.id),
      materialTextOrigin: materials[0].textOrigin,
      materialFileId: materials[0].fileId,
      invalidFileId: materials[1].fileId,
      materialKeys: Object.keys(materials[0]),
      backupKeysInMaterial: materials[0].dataBase64 !== undefined || materials[0].photo !== undefined,
      backupHasDataImage: text.includes('data:image'),
      backupHasBase64: text.includes('QUJDRA'),
      backupHasPhotoField: text.includes('"photo":') || text.includes('"dataBase64":'),
      serverLearnFiles: exported.server.learnFiles.length,
      serverFilesIncluded: exported.server.filesIncluded,
      backupWeeks: validated.data.store.timetableWeeks.length,
      containsSecrets: validated.containsSecrets,
    }));
  `;
  const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
  });
  const result = JSON.parse(stdout.trim().split('\n').pop());
  assert.equal(result.weeks.length, 1);
  assert.equal(result.monCount, 60, 'bestätigte Stunden eines Tages werden nicht still gekappt');
  assert.equal(result.weeks[0].id, 'tweek-1');
  assert.equal(result.weeks[0].week, 'A');
  assert.equal(result.weeks[0].source, 'photo');
  assert.deepEqual(result.materialIds, ['mat-1', 'mat-2']);
  assert.equal(result.materialTextOrigin, 'ai');
  assert.equal(result.materialFileId, 'aaaaaaaaaaaaaaaaaaaaaaaa.jpg');
  assert.equal(result.invalidFileId, null, 'ungültige Datei-Referenz wird verworfen');
  assert.equal(result.backupKeysInMaterial, false);
  assert.equal(result.backupHasDataImage, false, 'kein Foto als data:-URL in der Sicherung');
  assert.equal(result.backupHasBase64, false, 'keine Bilddaten in der Sicherung');
  assert.equal(result.backupHasPhotoField, false, 'kein Feld photo/dataBase64 in der Sicherung');
  assert.equal(result.serverLearnFiles, 0, 'public Sicherung enthält keine Dateien');
  assert.equal(result.serverFilesIncluded, false);
  assert.equal(result.backupWeeks, 1);
  assert.equal(result.containsSecrets, false);

  assert.match(PHOTO_PRIVACY_NOTE, /Google \(Gemini\)/);
  assert.match(PHOTO_PRIVACY_NOTE, /nicht auf einem Server gespeichert/);
  assert.match(PHOTO_PRIVACY_NOTE_LOCAL, /auf diesem Gerät verkleinert/);
  assert.match(PHOTO_PRIVACY_NOTE_LOCAL, /einmal an Google \(Gemini\)/);
  assert.match(PHOTO_BACKUP_NOTE, /nicht in die Sicherungsdatei/);
});

test('Public-KI: Foto-Anfragen, Fehlerfälle und kein Profil im Anfrage-Body', () => {
  const url = (file) => pathToFileURL(path.join(root, file)).href;
  const script = `
    globalThis.__TAGESKLAR_VARIANT__ = 'public';
    const ai = await import(${JSON.stringify(url('src/lib/browserAi.js'))});
    const memory = (initial = {}) => {
      const map = new Map(Object.entries(initial));
      return {
        getItem: (key) => (map.has(key) ? map.get(key) : null),
        setItem: (key, value) => map.set(key, String(value)),
        removeItem: (key) => map.delete(key),
      };
    };
    const storage = memory({
      'dayclear.store.v1': JSON.stringify({ meta: { ownerName: 'Phil', schoolState: 'Bayern', grade: '9' } }),
    });
    const calls = [];
    let mode = 'timetable';
    const gemini = (text) => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text }] } }],
        usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 80 },
      }),
    });
    const fetchImpl = async (url, options = {}) => {
      const body = options.body ? JSON.parse(options.body) : null;
      calls.push({ url: String(url), method: options.method, headers: options.headers, body });
      if (mode === 'offline') throw new TypeError('Failed to fetch');
      const system = body && body.systemInstruction ? body.systemInstruction.parts[0].text : '';
      if (mode === 'marker') {
        return gemini(system.includes('Prüfungstermine') ? 'KEIN_TERMIN_ERKANNT' : 'KEIN_STUNDENPLAN_ERKANNT');
      }
      if (mode === 'badjson') return gemini('Das ist kein JSON {');
      if (mode === 'empty') {
        return gemini(JSON.stringify({ lessons: [{ day: '?', start: '?', end: '?', subject: '?', room: '?', week: '?' }] }));
      }
      if (mode === 'exam') {
        return gemini(JSON.stringify({
          exams: [{ subject: 'Mathematik', date: '2027-01-14', type: 'Klassenarbeit', title: '', note: '', unclear: [] }],
        }));
      }
      return gemini(JSON.stringify({
        lessons: [
          { day: 'Montag', start: '8:00', end: '8.45', subject: 'Mathematik', room: 'R 204', week: 'every' },
          { day: 'Dienstag', start: '9:45', end: '?', subject: 'Deutsch?', room: '', week: 'B', unclear: ['room'] },
        ],
        notes: 'A-Woche ab 12.1.',
      }));
    };
    const service = ai.createBrowserAiService({
      storage,
      fetchImpl,
      now: () => new Date('2026-12-22T10:00:00Z'),
    });
    const capture = async (fn) => {
      try {
        return { ok: true, value: await fn() };
      } catch (error) {
        return { ok: false, code: error.code, message: error.message, status: error.status };
      }
    };
    const noKeyTT = await capture(() => service.readTimetablePhoto({ mime: 'image/jpeg', base64: 'aGVsbG8=', fileName: 'plan.jpg' }));
    const noKeyExam = await capture(() => service.readExamPhoto({ mime: 'image/jpeg', base64: 'aGVsbG8=' }));
    const noKeyExtract = await capture(() => service.extractText({ mime: 'image/jpeg', base64: 'aGVsbG8=' }));
    const callsBeforeKey = calls.length;

    await service.updateSettings({ provider: 'gemini', model: 'gemini-3.8-flash', key: 'AIza' + 'b'.repeat(35) });
    const badMime = await capture(() => service.readTimetablePhoto({ mime: 'application/pdf', base64: 'aGVsbG8=' }));
    const badBase64 = await capture(() => service.readExamPhoto({ mime: 'image/png', base64: '###' }));
    const huge = await capture(() => service.readTimetablePhoto({
      mime: 'image/jpeg',
      base64: 'A'.repeat(Math.ceil(10 * 1024 * 1024 / 3) * 4 + 100),
    }));
    const validationCalls = calls.length;

    const timetable = await service.readTimetablePhoto({ mime: 'image/jpeg', base64: 'aGVsbG8=', fileName: 'plan.jpg' });
    const timetableCall = calls[calls.length - 1];
    const timetableBody = JSON.stringify(timetableCall.body);

    mode = 'exam';
    const exam = await service.readExamPhoto({ mime: 'image/png', base64: 'aGVsbG8=', fileName: 'brief.png' });
    const examCall = calls[calls.length - 1];
    const examBody = JSON.stringify(examCall.body);
    const examSystem = examCall.body.systemInstruction.parts[0].text;

    mode = 'marker';
    const markerTT = await capture(() => service.readTimetablePhoto({ mime: 'image/jpeg', base64: 'aGVsbG8=' }));
    const markerExam = await capture(() => service.readExamPhoto({ mime: 'image/jpeg', base64: 'aGVsbG8=' }));

    mode = 'empty';
    const emptyTT = await capture(() => service.readTimetablePhoto({ mime: 'image/jpeg', base64: 'aGVsbG8=' }));

    mode = 'badjson';
    const badJson = await capture(() => service.readTimetablePhoto({ mime: 'image/jpeg', base64: 'aGVsbG8=' }));

    mode = 'offline';
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
    const offlineTT = await capture(() => service.readExamPhoto({ mime: 'image/jpeg', base64: 'aGVsbG8=' }));
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });

    console.log(JSON.stringify({
      noKeyTT,
      noKeyExam,
      noKeyExtract,
      callsBeforeKey,
      badMime,
      badBase64,
      huge,
      validationCalls,
      timetable: {
        lessons: timetable.result.lessons,
        notes: timetable.result.notes,
        fileName: timetable.fileName,
        kind: timetable.estimate.kind,
        requests: timetable.state.usage.requests,
        provider: timetable.provider,
        url: timetableCall.url,
        headerKey: Boolean(timetableCall.headers && timetableCall.headers['x-goog-api-key']),
        bodyHasPhoto: timetableCall.body.contents[0].parts[1].inlineData.mimeType === 'image/jpeg'
          && timetableCall.body.contents[0].parts[1].inlineData.data === 'aGVsbG8=',
        bodyHasKey: timetableBody.includes('AIza'),
        bodyHasProfile: timetableBody.includes('Phil') || timetableBody.includes('Bayern'),
        systemMentionsTimetable: timetableCall.body.systemInstruction.parts[0].text.includes('Stundenplan'),
      },
      exam: {
        exams: exam.result.exams,
        kind: exam.estimate.kind,
        bodyHasPhoto: examCall.body.contents[0].parts[1].inlineData.mimeType === 'image/png',
        bodyHasProfile: examBody.includes('Phil') || examBody.includes('Bayern'),
        systemHasToday: examSystem.includes('Heute ist') && !examSystem.includes('{WEEKDAY}') && !examSystem.includes('{ISO}'),
        systemMentionsExam: examSystem.includes('Prüfungstermine'),
      },
      markerTT,
      markerExam,
      emptyTT,
      badJson,
      offlineTT,
      totalCalls: calls.length,
    }));
  `;
  const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
  });
  const result = JSON.parse(stdout.trim().split('\n').pop());

  // No key: clear German sentence and no request at all.
  for (const attempt of [result.noKeyTT, result.noKeyExam, result.noKeyExtract]) {
    assert.equal(attempt.ok, false);
    assert.equal(attempt.code, 'missing_key');
    assert.match(attempt.message, /KI-Schlüssel/);
  }
  assert.equal(result.callsBeforeKey, 0, 'ohne Schlüssel geht keine Anfrage an den Anbieter');

  // Wrong type, invalid base64, oversized file: stopped before fetch.
  assert.equal(result.badMime.ok, false);
  assert.equal(result.badMime.code, 'validation');
  assert.equal(result.badMime.message, 'Erlaubt sind Fotos (JPG, PNG, WebP).');
  assert.equal(result.badBase64.ok, false);
  assert.match(result.badBase64.message, /ungültig oder zu groß/);
  assert.equal(result.huge.ok, false);
  assert.match(result.huge.message, /ungültig oder zu groß/);
  assert.equal(result.validationCalls, 0, 'ungültige Dateien werden nicht verschickt');

  // Successful timetable read: photo only once, no key/profile in body, only the photo label.
  assert.equal(result.timetable.fileName, 'plan.jpg');
  assert.equal(result.timetable.kind, 'timetable');
  assert.equal(result.timetable.requests, 1);
  assert.equal(result.timetable.provider, 'gemini');
  assert.match(result.timetable.url, /generativelanguage\.googleapis\.com/);
  assert.equal(result.timetable.headerKey, true);
  assert.equal(result.timetable.bodyHasPhoto, true);
  assert.equal(result.timetable.bodyHasKey, false, 'Schlüssel steht nur im Header, nicht im Body');
  assert.equal(result.timetable.bodyHasProfile, false, 'kein Profilwert im Anfrage-Body');
  assert.equal(result.timetable.systemMentionsTimetable, true);
  assert.equal(result.timetable.lessons.length, 2);
  assert.equal(result.timetable.lessons[0].day, 'mon');
  assert.equal(result.timetable.lessons[0].start, '08:00');
  assert.equal(result.timetable.lessons[0].end, '08:45');
  assert.equal(result.timetable.lessons[0].subject, 'Mathematik');
  assert.equal(result.timetable.lessons[0].room, 'R 204');
  assert.equal(result.timetable.lessons[1].day, 'tue');
  assert.equal(result.timetable.lessons[1].end, '');
  assert.equal(result.timetable.lessons[1].subject, '');
  assert.deepEqual(result.timetable.lessons[1].unclear, ['end', 'subject', 'room']);
  assert.equal(result.timetable.notes, 'A-Woche ab 12.1.');

  assert.equal(result.exam.kind, 'exam-photo');
  assert.equal(result.exam.exams.length, 1);
  assert.equal(result.exam.exams[0].subject, 'Mathematik');
  assert.equal(result.exam.exams[0].date, '2027-01-14');
  assert.equal(result.exam.exams[0].type, 'klassenarbeit');
  assert.deepEqual(result.exam.exams[0].unclear, []);
  assert.equal(result.exam.bodyHasPhoto, true);
  assert.equal(result.exam.bodyHasProfile, false);
  assert.equal(result.exam.systemHasToday, true, 'heutiges Datum wird für relative Angaben eingesetzt');
  assert.equal(result.exam.systemMentionsExam, true);

  // Unreadable image, unreadable content, broken answer, network down.
  assert.equal(result.markerTT.ok, false);
  assert.equal(result.markerTT.code, 'empty_ai_result');
  assert.equal(result.markerTT.message, NO_TIMETABLE_MESSAGE);
  assert.equal(result.markerExam.ok, false);
  assert.equal(result.markerExam.code, 'empty_ai_result');
  assert.equal(result.markerExam.message, NO_EXAM_MESSAGE);
  assert.equal(result.emptyTT.ok, false);
  assert.equal(result.emptyTT.code, 'empty_ai_result');
  assert.equal(result.emptyTT.message, NO_TIMETABLE_MESSAGE);
  assert.equal(result.badJson.ok, false);
  assert.equal(result.badJson.code, 'bad_ai_response');
  assert.match(result.badJson.message, /Antwort der KI konnte nicht gelesen werden/);
  assert.equal(result.offlineTT.ok, false);
  assert.equal(result.offlineTT.code, 'offline');
  assert.match(result.offlineTT.message, /offline/i);
  assert.equal(result.totalCalls, 7, 'genau die gültigen bzw. fehlerhaften Aufrufe, keine versteckten Extra-Anfragen');

  assert.equal(TIMETABLE_UNREADABLE_MARK, 'KEIN_STUNDENPLAN_ERKANNT');
  assert.equal(EXAM_UNREADABLE_MARK, 'KEIN_TERMIN_ERKANNT');
});

test('Foto-Oberfläche: Datenschutz, Kosten, manueller Weg und ehrliche Hinweise im Quelltext', () => {
  const timetableUi = source('app/src/PhotoTimetable.jsx');
  const examUi = source('app/src/PhotoExam.jsx');
  const photoUi = source('app/src/photoUi.jsx');
  const materials = source('src/components/learn/LearnMaterials.jsx');
  const library = source('src/components/learn/LearnLibrary.jsx');
  const examModal = source('src/components/learn/LearnExams.jsx');
  const app = source('app/src/App.jsx');
  const wizard = source('app/src/PublicSetupWizard.jsx');
  const settings = source('app/src/PublicSettingsView.jsx');
  const aiPlans = source('app/src/PhotoTimetable.jsx');
  const examSource = source('app/src/PhotoExam.jsx');

  // Timetable photo: button, privacy note, cost on the button, editable review, no saving before confirm.
  assert.match(timetableUi, /Stundenplan abfotografieren/);
  assert.match(timetableUi, /PHOTO_PRIVACY_NOTE/);
  assert.match(timetableUi, /<AiCost quota=\{quota\}/);
  assert.match(timetableUi, /aiApi\.readTimetablePhoto/);
  assert.match(timetableUi, /onRunAiAction\('timetable'/);
  assert.match(timetableUi, /disabled=\{!canRead\}/);
  assert.match(timetableUi, /onOpenSettings/);
  assert.match(timetableUi, /onOpenPlans/);
  assert.match(timetableUi, /Erst „Stundenplan übernehmen“ speichert\s+etwas/);
  assert.match(timetableUi, /onClick=\{onClose\}/);
  assert.match(timetableUi, /Markierte Zellen bestätigen/);
  assert.match(timetableUi, /disabled=\{issueCount > 0 \|\| unclearCount > 0 \|\| rows\.length === 0\}/);
  assert.match(timetableUi, /week: row\.week/);
  assert.doesNotMatch(timetableUi, /row\.week \|\| 'every'/);
  assert.match(aiPlans, /Unklar/);

  // Exam photo: privacy, cost, review, manual alternative.
  assert.match(examUi, /Prüfungstermin abfotografieren/);
  assert.match(examUi, /PHOTO_PRIVACY_NOTE/);
  assert.match(examUi, /<AiCost quota=\{quota\}/);
  assert.match(examUi, /aiApi\.readExamPhoto/);
  assert.match(examUi, /onRunAiAction\('exam-photo'/);
  assert.match(examUi, /Vorher wird nichts gespeichert/);
  assert.match(examUi, /Markierte Zellen bestätigen/);
  assert.match(examUi, /disabled=\{!selectedExams\.length \|\| invalidExams\.length > 0 \|\| unclearCount > 0\}/);
  assert.match(examUi, /subjects = \[\]/);
  assert.match(examUi, /subjects=\{subjects\}/);
  assert.match(examUi, /list=\{subjects\.length \? 'photo-exam-subjects' : undefined\}/);
  assert.match(examModal, /onApply: handlePhotoApply,[\s\S]{0,80}pickOne: true,[\s\S]{0,40}subjects,[\s\S]{0,20}today,/);
  assert.match(examModal, /export default function LearnExams\(\{[\s\S]{0,160}renderPhotoExam,[\s\S]{0,20}\}\)/, 'LearnExams nimmt renderPhotoExam an');
  assert.match(source('src/views/LearnView.jsx'), /<LearnExams[\s\S]{0,1200}renderPhotoExam=/);
  assert.match(examSource, /Unklar/);

  // Shared UI: errors always have a sentence and options; offline guidance.
  assert.match(photoUi, /missing_key/);
  assert.match(photoUi, /quota_exhausted/);
  assert.match(photoUi, /Dayclear Pro ansehen/);
  assert.match(photoUi, /KI in den Einstellungen einrichten/);
  assert.match(photoUi, /Du kannst alles auch von Hand eintragen/);
  assert.match(photoUi, /nicht geladen werden/);
  assert.match(photoUi, /onOpenPlans/);

  // Material photo: public-only validation, privacy, one AI text recognition with preview, stored locally as file.
  assert.match(library, /Foto als Material hinzufügen/);
  assert.match(library, /onAddMaterial/);
  assert.match(materials, /Vorher wird nichts gespeichert|Erst speichern|onCreated\(\{/);
  assert.match(materials, /preparePhotoForPublic/);
  assert.match(materials, /PHOTO_PRIVACY_NOTE_LOCAL/);
  assert.match(materials, /PHOTO_ACCEPT/);
  assert.match(materials, /Text aus Foto erkennen/);
  assert.match(materials, /aiApi\.extractPhotoText/);
  assert.match(materials, /onRunAiAction\('extract'/);
  assert.match(materials, /material-recognize__preview/);
  assert.match(materials, /setTextOrigin\('ai'\)/);
  assert.match(materials, /textOrigin === 'ai' \? 'ai' : 'manual'/);
  assert.match(materials, /learnApi\.uploadFile/);
  assert.match(materials, /fileId: data\.file\.fileId/);
  assert.doesNotMatch(materials, /localStorage[^\n]*foto/i);

  // App wiring: rows are saved only in importTimetable after the dialog calls onApply.
  assert.match(app, /const importTimetable = \(rows, mode = 'add'\)/);
  assert.match(app, /applyTimetableRows\(state, rows, \{ mode, makeId: newId, now: nowIso\(\) \}\)/);
  assert.match(app, /onApply=\{importTimetable\}/);
  assert.match(app, /<PhotoTimetableButton/);
  assert.match(app, /<PhotoExamButton/);
  assert.match(app, /renderPhotoExam/);
  assert.match(app, /onDeleteTimetableWeek=/);
  assert.doesNotMatch(app, /readTimetablePhoto\([^)]*\)[\s\S]{0,80}mutate\(/);

  // Setup wizard: timetable step only with the module, photo exam in exam step, saved with "Fertig".
  assert.match(wizard, /<PhotoTimetableButton/);
  assert.match(wizard, /<PhotoExamButton/);
  assert.match(wizard, /timetable: isSchoolRole \? timetableRows : \[\]/);
  assert.match(wizard, /modules\.includes\('timetable'\)/);
  assert.match(wizard, /Vorgemerkte Stunden verwerfen/);
  assert.match(wizard, /ohne KI|Ohne KI-Schlüssel/);

  // "Über Dayclear" explains photos honestly.
  assert.match(settings, /Fotos nur zur Auswertung/);
  assert.match(settings, /auf diesem Gerät/);
  assert.match(settings, /Google \(Gemini\)/);
  assert.match(settings, /nicht auf einem Server bei uns gespeichert/);
  assert.match(settings, /Sicherungsdatei kommen Fotos nicht/);
  assert.match(settings, /Materialfotos bleiben in diesem Browser/);
});
