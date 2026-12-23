import { readAppSource } from './appSource.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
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
  timetableRowErrorText,
  timetableRowIssues,
  validatePhotoFile,
} from '../../src/lib/photoImport.js';
import { MAX_IMAGE_DIMENSION, imageResizePlan, prepareImageForUpload } from '../../src/lib/media.js';
import {
  HEIC_BROKEN_MESSAGE,
  INTAKE_PDF_MAX_BYTES,
  INTAKE_PHOTO_MAX_BYTES,
  MAX_PDF_PAGES,
  MAX_PUBLIC_FILES,
  PDF_BROKEN_MESSAGE,
  PDF_LOAD_MESSAGE,
  PDF_PASSWORD_MESSAGE,
  PUBLIC_FILE_ACCEPT,
  PUBLIC_PHOTO_ACCEPT,
  baseNameFromFile,
  batchCostLabel,
  classifyIntakeFile,
  combineExamPages,
  combineTimetablePages,
  materialPageTitle,
  pdfErrorMessage,
  pdfPageFailedMessage,
  pdfPagePlan,
  pdfTooManyPagesMessage,
  quotaShortageMessage,
  validateIntakeFiles,
} from '../../src/lib/fileIntake.js';
import {
  HEIC_LIBRARY_UNAVAILABLE_MESSAGE,
  HEIC_TOO_BIG_MESSAGE,
  prepareIntakeFile,
  readPdfPages,
} from '../../src/lib/publicFileReader.js';
import { buildPublicSetupChanges } from '../../app/src/publicSetup.js';
import { createEmptyState } from '../../src/data/sampleData.js';

const root = process.cwd();
const source = (file) => readFileSync(path.join(root, file), 'utf8');

test('Foto-Dateien: Typ, Größe und leere Dateien werden vor dem Lesen geprüft', () => {
  assert.deepEqual(PHOTO_MIME_TYPES, ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
  assert.equal(PHOTO_ACCEPT, 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif');
  assert.equal(PHOTO_ACCEPT, PUBLIC_PHOTO_ACCEPT);
  assert.equal(
    PUBLIC_FILE_ACCEPT,
    'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif,application/pdf,.pdf',
  );
  // iPhone photos: HEIC/HEIF by MIME type or by file extension.
  assert.equal(validatePhotoFile({ type: 'image/heic', name: 'IMG_2042.HEIC', size: 1000 }).mime, 'image/heic');
  assert.equal(validatePhotoFile({ type: 'image/heif', name: 'bild.heif', size: 1000 }).mime, 'image/heif');
  assert.equal(validatePhotoFile({ type: '', name: 'IMG_2043.heic', size: 1000 }).mime, 'image/heic');
  assert.equal(validatePhotoFile({ type: '', name: 'IMG_2044.HEIF', size: 1000 }).mime, 'image/heif');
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

    // Public photo path: no MIME type + .jpg resolves by extension and is resized the same way.
    const publicPhoto = await prepareImageForUpload(
      new File([new Uint8Array([1, 2, 3])], 'plan.jpg', { type: 'image/jpeg' }),
    );
    assert.equal(publicPhoto.mime, 'image/jpeg');
    assert.equal(publicPhoto.name, 'plan.jpg');
    assert.equal(publicPhoto.width, 1600);
    assert.equal(publicPhoto.height, 1200);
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

  assert.equal(PHOTO_PRIVACY_NOTE, 'Deine Daten sind bei uns sicher.');
  assert.doesNotMatch(PHOTO_PRIVACY_NOTE, /Google|Gemini|HEIC|PDF|umgewandelt|verkleinert|Gerät/i);
  assert.match(PHOTO_BACKUP_NOTE, /Fotos und PDFs/);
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
  const app = readAppSource();
  const settings =
    source('app/src/PublicSettingsView.jsx') + source('app/src/settings/LegalSection.jsx');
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

  // Upload dialogs use the short hint and the simple privacy line, not internal details.
  for (const [label, dialog] of [
    ['Stundenplan', timetableUi],
    ['Prüfungstermin', examUi],
  ]) {
    assert.match(
      dialog,
      /Fotos oder PDFs auswählen – mehrere auf einmal oder per Ziehen auf die Seite\./,
      `${label}: kurzer Upload-Hinweis`,
    );
    assert.doesNotMatch(
      dialog,
      /1600 px|umgewandelt|verkleinert|Google|Gemini|HEIC/i,
      `${label}: keine technischen Details im Upload-Dialog`,
    );
  }

  // Shared UI: errors always have a sentence and options; offline guidance.
  assert.match(photoUi, /missing_key/);
  assert.doesNotMatch(photoUi, /Dayclear Pro ansehen/);
  assert.match(photoUi, /KI in den Einstellungen einrichten/);
  assert.match(photoUi, /Du kannst alles auch von Hand eintragen/);
  assert.match(photoUi, /nicht geladen werden/);
  assert.match(photoUi, /onOpenPlans/);

  // Material photo: public-only validation, privacy, one AI text recognition with preview, stored locally as file.
  assert.match(library, /Foto als Material hinzufügen/);
  assert.match(library, /onAddMaterial/);
  assert.match(materials, /Vorher wird nichts gespeichert|Erst speichern|onCreated\(\{/);
  assert.match(materials, /renderPublicMaterialModal/);
  assert.match(materials, /PHOTO_PRIVACY_NOTE/);
  assert.match(materials, /!IS_PUBLIC_APP && ai\.providerName/);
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

  // One way on first start: the old 7-step wizard is removed, the 3-step intro asks name and grade once.
  assert.equal(existsSync(path.join(process.cwd(), 'app/src/PublicSetupWizard.jsx')), false);
  assert.doesNotMatch(app, /SetupWizard/);
  const introSlides = source('app/src/IntroSlides.jsx');
  assert.match(introSlides, /Klasse & Profil/);
  assert.match(introSlides, /id="dc-intro-name"/);
  assert.match(introSlides, /id="dc-intro-grade"/);
  assert.equal((introSlides.match(/id="dc-intro-grade"/g) || []).length, 1);

  // "Über Dayclear" gives a simple privacy statement without internal details.
  assert.match(settings, /Fotos und PDFs nur zur Auswertung/);
  assert.match(settings, /Deine Daten sind bei uns sicher\./);
  assert.match(settings, /Sicherungsdatei kommen Fotos und PDFs nicht hinein/);
  assert.match(settings, /Materialien bleiben in diesem Browser/);
  assert.doesNotMatch(
    settings,
    /Google \(Gemini\)|HEIC vom iPhone|höchstens 10 pro PDF|umgewandelt und verkleinert|Gespeichert werden nur Bilder, keine PDFs/,
  );
});

test('Datei-Eingang: HEIC, PDF, Batches, Seitenplan und deutsche Fehlersätze', () => {
  // Classification by MIME type or extension, including iPhone photos without a MIME type.
  const heic = classifyIntakeFile({ name: 'IMG_2042.HEIC', type: '', size: 718114 });
  assert.equal(heic.ok, true);
  assert.equal(heic.kind, 'photo');
  assert.equal(heic.mime, 'image/heic');
  assert.equal(heic.heic, true);
  assert.equal(heic.pdf, false);
  const heif = classifyIntakeFile({ name: 'bild.heif', type: 'image/heif', size: 1000 });
  assert.equal(heif.ok, true);
  assert.equal(heif.mime, 'image/heif');
  assert.equal(heif.heic, true);
  const pdf = classifyIntakeFile({ name: 'arbeitsblatt.PDF', type: 'application/octet-stream', size: 76395 });
  assert.equal(pdf.ok, true);
  assert.equal(pdf.kind, 'pdf');
  assert.equal(pdf.mime, 'application/pdf');
  assert.equal(pdf.pdf, true);
  const pdfByType = classifyIntakeFile({ name: 'ohne-endung', type: 'application/pdf', size: 100 });
  assert.equal(pdfByType.mime, 'application/pdf');

  const wrongType = classifyIntakeFile({ name: 'notizen.txt', type: 'text/plain', size: 10 });
  assert.equal(wrongType.ok, false);
  assert.match(wrongType.error, /„notizen\.txt“ hat einen Dateityp, der nicht geht/);
  assert.match(wrongType.error, /HEIC/);
  assert.match(wrongType.error, /PDF/);
  const exe = classifyIntakeFile({ name: 'setup.exe', type: 'application/x-msdownload', size: 10 });
  assert.equal(exe.ok, false);
  assert.match(exe.error, /Dateityp/);
  assert.match(classifyIntakeFile(null).error, /zuerst eine Datei/);
  assert.match(classifyIntakeFile({ name: 'leer.pdf', type: 'application/pdf', size: 0 }).error, /PDF „leer\.pdf“ ist leer/);
  assert.match(classifyIntakeFile({ name: 'leer.heic', type: 'image/heic', size: 0 }).error, /Foto „leer\.heic“ ist leer/);
  assert.match(
    classifyIntakeFile({ name: 'riesig.jpg', type: 'image/jpeg', size: INTAKE_PHOTO_MAX_BYTES + 1 }).error,
    /zu groß \(höchstens 25 MB\)/,
  );
  assert.match(
    classifyIntakeFile({ name: 'riesig.pdf', type: 'application/pdf', size: INTAKE_PDF_MAX_BYTES + 1 }).error,
    /PDF „riesig\.pdf“ ist zu groß \(höchstens 25 MB\)/,
  );

  // Batches: at most MAX_PUBLIC_FILES, per-file errors stay on their file.
  assert.equal(MAX_PUBLIC_FILES, 6);
  assert.equal(MAX_PDF_PAGES, 10);
  const six = Array.from({ length: MAX_PUBLIC_FILES }, (_, index) => ({
    name: `foto-${index + 1}.heic`,
    type: 'image/heic',
    size: 1000,
  }));
  assert.equal(validateIntakeFiles(six).items.length, 6);
  assert.equal(validateIntakeFiles(six).error, '');
  assert.match(validateIntakeFiles([...six, six[0]]).error, /Zu viele Dateien auf einmal.*höchstens 6/);
  assert.match(validateIntakeFiles([]).error, /zuerst eine Datei/);
  const mixed = validateIntakeFiles([
    { name: 'arbeitsblatt.pdf', type: 'application/pdf', size: 1000 },
    { name: 'notizen.txt', type: 'text/plain', size: 10 },
  ]);
  assert.equal(mixed.error, '', 'ein falscher Typ blockiert die gute Datei nicht');
  assert.equal(mixed.items[0].ok, true);
  assert.equal(mixed.items[1].ok, false);
  assert.match(mixed.items[1].error, /Dateityp/);

  // Cost clarity before a batch starts.
  assert.equal(batchCostLabel(1), '1 Datei, 1 Aktion');
  assert.equal(batchCostLabel(3), '3 Dateien, 3 Aktionen');
  assert.equal(batchCostLabel(0), '');
  assert.equal(quotaShortageMessage(2, 2), '');
  assert.match(quotaShortageMessage(2, 1), /Für diese 2 Dateien brauchst du 2 Aktionen, übrig ist 1 Aktion/);
  assert.match(quotaShortageMessage(2, 1), /Dayclear Pro/);
  assert.match(quotaShortageMessage(1, 0), /Für diese Datei brauchst du 1 Aktion/);
  assert.match(quotaShortageMessage(1, 0), /übrig ist keine Aktion/);

  // PDF page plan and German error mapping.
  assert.deepEqual(pdfPagePlan(600, 800), { scale: 2, width: 1200, height: 1600 });
  assert.deepEqual(pdfPagePlan(4000, 100), { scale: 0.4, width: 1600, height: 40 });
  assert.equal(pdfPagePlan(0, 100), null);
  assert.equal(pdfErrorMessage({ name: 'PasswordException', message: 'No password given' }), PDF_PASSWORD_MESSAGE);
  assert.equal(pdfErrorMessage({ message: 'Failed to fetch dynamically imported module' }), PDF_LOAD_MESSAGE);
  assert.equal(pdfErrorMessage({ name: 'InvalidPDFException', message: 'Invalid PDF' }), PDF_BROKEN_MESSAGE);
  assert.match(PDF_PASSWORD_MESSAGE, /Passwort geschützt/);
  assert.match(PDF_BROKEN_MESSAGE, /beschädigt oder kein gültiges PDF/);
  assert.match(pdfTooManyPagesMessage(11), /zu viele Seiten \(11\).*höchstens 10 Seiten pro PDF/);
  assert.match(pdfPageFailedMessage(2), /Seite 2 des PDFs konnte nicht als Bild gelesen werden/);
  assert.match(HEIC_BROKEN_MESSAGE, /Foto konnte nicht geöffnet werden/);
  assert.doesNotMatch(HEIC_BROKEN_MESSAGE, /HEIC|umgewandelt/i);
  assert.match(HEIC_LIBRARY_UNAVAILABLE_MESSAGE, /Foto konnte nicht geöffnet werden/);
  assert.doesNotMatch(HEIC_LIBRARY_UNAVAILABLE_MESSAGE, /HEIC|Umwandlung/i);
  assert.match(HEIC_TOO_BIG_MESSAGE, /Foto ist zu groß/);
  assert.doesNotMatch(HEIC_TOO_BIG_MESSAGE, /HEIC|Gerät|umzuwandeln/i);

  // Material titles per page.
  assert.equal(baseNameFromFile('mathe_heft.heic'), 'mathe heft');
  assert.equal(materialPageTitle({ fileName: 'arbeitsblatt.pdf', pageIndex: 1, pageCount: 2 }), 'arbeitsblatt – Seite 2 von 2');
  assert.equal(materialPageTitle({ fileName: 'foto.heic', pageIndex: 0, pageCount: 1 }), 'foto');
  assert.equal(
    materialPageTitle({ customTitle: 'Lineare Funktionen', fileName: 'arbeitsblatt.pdf', pageIndex: 0, pageCount: 2, fileCount: 2 }),
    'Lineare Funktionen – arbeitsblatt – Seite 1 von 2',
  );
});

test('Mehrere PDF-Seiten: Antworten werden kombiniert, Duplikate übersprungen, leere Seiten gemeldet', () => {
  const lesson = (subject) => ({
    day: 'mon',
    start: '08:00',
    end: '08:45',
    subject,
    room: 'R 204',
    week: 'every',
    unclear: [],
  });
  const unclearLesson = {
    day: 'thu',
    start: '',
    end: '',
    subject: '',
    room: '',
    week: 'A',
    unclear: ['start', 'end', 'subject'],
  };
  const timetable = combineTimetablePages(
    [
      { page: 1, total: 2, lessons: [lesson('Mathematik'), unclearLesson], notes: 'A-Woche gilt ab 12.1.' },
      { page: 2, total: 2, lessons: [lesson('Mathematik'), lesson('Physik')], notes: 'A-Woche gilt ab 12.1.' },
    ],
    { key: 'file-a' },
  );
  assert.equal(timetable.lessons.length, 3);
  assert.equal(timetable.duplicatesSkipped, 1);
  assert.deepEqual(timetable.emptyPages, []);
  assert.deepEqual(
    timetable.lessons.map((entry) => `${entry.id}:${entry.subject || entry.unclear.join('+')}`),
    ['photo-lesson-file-a-1-1:Mathematik', 'photo-lesson-file-a-1-2:start+end+subject', 'photo-lesson-file-a-2-2:Physik'],
  );
  assert.equal(timetable.notes, 'A-Woche gilt ab 12.1.', 'gleiche Notiz nur einmal');
  const withEmpty = combineTimetablePages([
    { page: 1, total: 3, lessons: [lesson('Mathematik')] },
    { page: 2, total: 3, lessons: [], notes: '' },
    { page: 3, total: 3, lessons: [], notes: '' },
  ]);
  assert.deepEqual(withEmpty.emptyPages, [
    { page: 2, total: 3 },
    { page: 3, total: 3 },
  ]);
  assert.equal(withEmpty.lessons.length, 1);
  assert.equal(withEmpty.lessons[0].id, 'photo-lesson-f1-1-1');

  const exam = {
    subject: 'Mathematik',
    date: '2027-01-14',
    type: 'klassenarbeit',
    title: 'Klassenarbeit Analysis',
    note: '',
    unclear: [],
  };
  const exams = combineExamPages(
    [
      { page: 1, total: 2, exams: [exam] },
      { page: 2, total: 2, exams: [exam, { ...exam, subject: 'Biologie', date: '2027-01-20', type: 'test' }] },
    ],
    { key: 'file-b' },
  );
  assert.equal(exams.exams.length, 2);
  assert.equal(exams.duplicatesSkipped, 1);
  assert.deepEqual(
    exams.exams.map((entry) => entry.id),
    ['photo-exam-file-b-1-1', 'photo-exam-file-b-2-2'],
  );
  assert.deepEqual(combineExamPages([{ page: 1, total: 2, exams: [] }]).emptyPages, [{ page: 1, total: 2 }]);
});

test('PDF- und HEIC-Umwandlung im Browser: Seitenfolge, Grenzen, Passwort und kaputte Dateien', async () => {
  const saved = {
    document: globalThis.document,
    FileReader: globalThis.FileReader,
    createImageBitmap: globalThis.createImageBitmap,
  };
  const created = [];
  const rendered = [];
  globalThis.document = {
    createElement: (tag) => {
      assert.equal(tag, 'canvas');
      const canvas = {
        width: 0,
        height: 0,
        getContext: () => ({
          fillStyle: '',
          fillRect() {},
          drawImage() {},
          createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
          putImageData() {},
        }),
        toBlob: (callback, type) => {
          callback(new Blob([new Uint8Array([1, 2, 3])], { type }));
        },
      };
      created.push(canvas);
      return canvas;
    },
  };
  globalThis.FileReader = class {
    readAsDataURL(blob) {
      this.result = `data:${blob.type};base64,AQID`;
      queueMicrotask(() => this.onload?.());
    }
  };
  globalThis.createImageBitmap = async () => {
    throw new Error('kein natives HEIC-Dekodieren');
  };
  try {
    const pdfFile = new File([new Uint8Array([37, 80, 68, 70, 45, 49])], 'arbeitsblatt.pdf', {
      type: 'application/pdf',
    });
    let destroyCount = 0;
    let seenOptions = null;
    const makePdfjs = ({
      numPages = 2,
      failOpen = null,
      failPage = 0,
      failRender = false,
    } = {}) => ({
      getDocument(options) {
        seenOptions = options;
        if (failOpen) return { promise: Promise.reject(failOpen), destroy() {} };
        const doc = {
          numPages,
          async getPage(number) {
            if (failPage === number) throw new Error('page broken');
            return {
              getViewport: ({ scale }) => ({ width: 600 * scale, height: 800 * scale }),
              render() {
                rendered.push(number);
                if (failRender && number === 1) {
                  return { promise: Promise.reject(new Error('render broken')) };
                }
                return { promise: Promise.resolve() };
              },
              cleanup() {},
            };
          },
          async destroy() {
            destroyCount += 1;
          },
        };
        return { promise: Promise.resolve(doc), destroy() {} };
      },
    });

    const events = [];
    const pages = await readPdfPages(pdfFile, {
      onProgress: (event) => events.push(event),
      loadPdfjs: async () => makePdfjs(),
    });
    assert.deepEqual(
      events.map((event) => (event.phase === 'pdf-page' ? `${event.phase}:${event.page}/${event.total}` : event.phase)),
      ['pdf-open', 'pdf-page:1/2', 'pdf-page:2/2'],
    );
    assert.equal(pages.length, 2);
    assert.deepEqual(
      pages.map((page) => ({ page: page.page, total: page.total, name: page.name, width: page.width, height: page.height, mime: page.mime })),
      [
        { page: 1, total: 2, name: 'arbeitsblatt-seite-1.jpg', width: 1200, height: 1600, mime: 'image/jpeg' },
        { page: 2, total: 2, name: 'arbeitsblatt-seite-2.jpg', width: 1200, height: 1600, mime: 'image/jpeg' },
      ],
    );
    assert.ok(pages.every((page) => page.previewUrl.startsWith('data:image/jpeg;base64,')));
    assert.equal(seenOptions.isEvalSupported, false, 'kein eval in PDF.js');
    assert.equal(seenOptions.useWasm, false);
    assert.equal(destroyCount, 1, 'PDF-Dokument wird nach dem Lesen geschlossen');
    assert.deepEqual(rendered, [1, 2], 'Seiten werden der Reihe nach gelesen');

    // Too many pages: clear limit, nothing rendered.
    rendered.length = 0;
    await assert.rejects(
      readPdfPages(pdfFile, { loadPdfjs: async () => makePdfjs({ numPages: MAX_PDF_PAGES + 1 }) }),
      (error) => /zu viele Seiten \(11\).*höchstens 10 Seiten pro PDF/.test(error.message),
    );
    assert.deepEqual(rendered, []);

    // Password-protected, broken, load failure, single broken page.
    await assert.rejects(
      readPdfPages(pdfFile, {
        loadPdfjs: async () => makePdfjs({ failOpen: Object.assign(new Error('password'), { name: 'PasswordException' }) }),
      }),
      (error) => error.message === PDF_PASSWORD_MESSAGE,
    );
    await assert.rejects(
      readPdfPages(pdfFile, { loadPdfjs: async () => makePdfjs({ failOpen: new Error('Invalid PDF') }) }),
      (error) => error.message === PDF_BROKEN_MESSAGE,
    );
    await assert.rejects(
      readPdfPages(pdfFile, { loadPdfjs: async () => Promise.reject(new Error('worker loading failed')) }),
      (error) => error.message === PDF_LOAD_MESSAGE,
    );
    await assert.rejects(
      readPdfPages(pdfFile, { loadPdfjs: async () => makePdfjs({ failPage: 2 }) }),
      (error) => error.message === pdfPageFailedMessage(2),
    );
    await assert.rejects(
      readPdfPages(pdfFile, { loadPdfjs: async () => makePdfjs({ failRender: true }) }),
      (error) => error.message === pdfPageFailedMessage(1),
    );
    await assert.rejects(readPdfPages(new File([], 'leer.pdf', { type: 'application/pdf' })), /beschädigt/);

    // HEIC fallback without native browser support uses libheif.
    const libheif = {
      HeifDecoder: class {
        decode() {
          return [
            {
              get_width: () => 2000,
              get_height: () => 1000,
              display(imageData, callback) {
                callback({ data: imageData.data });
              },
              free() {},
            },
          ];
        }
      },
    };
    const heicProgress = [];
    const prepared = await prepareIntakeFile(
      new File([new Uint8Array([1, 2, 3, 4])], 'IMG_2042.HEIC', { type: '' }),
      { onProgress: (event) => heicProgress.push(event.phase), loadLibheif: async () => libheif },
    );
    assert.equal(prepared.kind, 'photo');
    assert.equal(prepared.heic, true);
    assert.equal(prepared.pdf, false);
    assert.equal(prepared.name, 'IMG_2042.HEIC');
    assert.deepEqual(heicProgress, ['heic']);
    assert.equal(prepared.pages.length, 1);
    assert.equal(prepared.pages[0].width, 1600);
    assert.equal(prepared.pages[0].height, 800);
    assert.equal(prepared.pages[0].mime, 'image/jpeg');
    assert.equal(prepared.pages[0].name, 'IMG_2042.jpg');

    await assert.rejects(
      prepareIntakeFile(new File([new Uint8Array([1, 2])], 'kaputt.heic', { type: 'image/heic' }), {
        loadLibheif: async () => ({ HeifDecoder: class { decode() { return []; } } }),
      }),
      (error) => error.message === HEIC_BROKEN_MESSAGE,
    );
    await assert.rejects(
      prepareIntakeFile(new File([new Uint8Array([1, 2])], 'notiz.txt', { type: 'text/plain' })),
      /hat einen Dateityp, der nicht geht/,
    );
  } finally {
    globalThis.document = saved.document;
    globalThis.FileReader = saved.FileReader;
    globalThis.createImageBitmap = saved.createImageBitmap;
  }
});

test('HEIC/PDF/Batch-Oberfläche: Dateitypen, Seiten, Kosten, 44 px und Datenschutz im Quelltext', () => {
  const picker = source('app/src/PublicFilePicker.jsx');
  const reader = source('src/lib/publicFileReader.js');
  const timetable = source('app/src/PhotoTimetable.jsx');
  const exam = source('app/src/PhotoExam.jsx');
  const materialModal = source('app/src/PublicMaterialAddModal.jsx');
  const learnMaterials = source('src/components/learn/LearnMaterials.jsx');
  const publicApp = readAppSource();
  const learnView = source('src/views/LearnView.jsx');
  const settings =
    source('app/src/PublicSettingsView.jsx') + source('app/src/settings/LegalSection.jsx');
  const backup = source('src/components/BackupSection.jsx');
  const css = source('app/src/public.css');
  const vite = source('app/vite.config.js');

  // Shared picker: HEIC + PDF, multiple files, drag and drop on the page, page pager, progress, notes.
  assert.match(picker, /accept=\{PUBLIC_FILE_ACCEPT\}\s+multiple/);
  assert.match(picker, /accept=\{PUBLIC_PHOTO_ACCEPT\}/);
  assert.match(picker, /addEventListener\('dragenter'/);
  assert.match(picker, /addEventListener\('dragover'/);
  assert.match(picker, /addEventListener\('drop'/);
  assert.match(picker, /dataTransfer/);
  assert.match(picker, /fileNotes/);
  assert.match(picker, /Foto wird vorbereitet/);
  assert.match(picker, /PDF: Seite \$\{event\.page\} von \$\{event\.total\} wird vorbereitet/);
  assert.match(picker, /Seite \{pageIndex \+ 1\} von \{pageCount\}/);
  assert.match(picker, /Seite \$\{pageIndex \+ 1\} von \$\{item\.pages\.length\} wird gelesen/);
  assert.doesNotMatch(picker, /HEIC → JPG|HEIC-Foto wird|wird verkleinert|in ein Bild umgewandelt|Google|Gemini/i);
  assert.match(picker, /aria-label="Vorherige Seite"/);
  assert.match(picker, /aria-label="Nächste Seite"/);
  assert.match(picker, /formatFileSize/);
  assert.match(picker, /PHOTO_PRIVACY_NOTE/);
  assert.match(picker, /Fotos oder PDFs auswählen – mehrere auf einmal oder per Ziehen auf die Seite\./);
  assert.match(picker, /Datei auswählen/);
  assert.match(picker, /Foto aufnehmen/);

  // Device conversion: HEIC with libheif, PDF.js pages in order, no eval, no WASM, same-origin worker.
  assert.match(reader, /import\('libheif-js'\)/);
  assert.match(reader, /import\('pdfjs-dist'\)/);
  assert.match(reader, /pdf\.worker\.min\.mjs\?url/);
  assert.match(reader, /isEvalSupported: false/);
  assert.match(reader, /useWasm: false/);
  assert.match(reader, /workerSrc/);
  assert.doesNotMatch(reader, /fetch\(/, 'keine Umwandlung über einen Server');
  assert.match(reader, /HEIC_LIBRARY_UNAVAILABLE_MESSAGE/);
  assert.match(reader, /20_000/);

  // Timetable and exam dialogs: batch cost, page progress, privacy, review stays before saving.
  for (const dialog of [timetable, exam]) {
    assert.match(dialog, /<PublicIntakePicker/);
    assert.match(dialog, /PHOTO_PRIVACY_NOTE/);
    assert.match(dialog, /batchCostLabel\(pendingCount\)/);
    assert.match(dialog, /quotaShortageMessage/);
    assert.match(dialog, /combineTimetablePages|combineExamPages/);
    assert.match(dialog, /Seite \$\{readProgress\.page\} von \$\{readProgress\.pages\} wird gelesen/);
    assert.match(dialog, /fileNotes/);
  }
  assert.match(timetable, /combineTimetablePages/);
  assert.match(exam, /combineExamPages/);

  // Public material dialog: batch pages, text recognition per file, rollback of uploaded files, no half-saved batch.
  assert.match(materialModal, /usePublicIntake/);
  assert.match(materialModal, /PublicIntakePicker/);
  assert.match(materialModal, /PHOTO_PRIVACY_NOTE/);
  assert.match(materialModal, /batchCostLabel\(pendingCount\)/);
  assert.match(materialModal, /quotaShortageMessage\(pendingCount, quota\.remaining\)/);
  assert.match(materialModal, /aiApi\.extractPhotoText/);
  assert.match(materialModal, /material-recognize__preview/);
  assert.match(materialModal, /materialPageTitle\(/);
  assert.match(materialModal, /learnApi\.uploadFile/);
  assert.match(materialModal, /learnApi\.deleteFile\(fileId\)/);
  assert.match(materialModal, /onCreatedMany\(records\)/);
  assert.match(materialModal, /lokal auf diesem Gerät kostenlos und ohne Schlüssel; mit KI-Schlüssel kostet die KI-Erkennung 1 Aktion pro Datei\. Speichern kostet keine Aktion\./);
  assert.match(materialModal, /Deine Daten sind bei uns sicher\./);
  assert.doesNotMatch(materialModal, /Das Gerät wandelt|auf diesem Gerät in Bilder|Die KI arbeitet direkt hier|Google|Gemini/i);
  assert.match(materialModal, /Seite \{index \+ 1\} von \{file\.pages\.length\}/);
  assert.doesNotMatch(materialModal, /localStorage[^\n]*foto/i);

  // The private material dialog stays in place; public switches to the new dialog only for the public app.
  assert.match(
    publicApp,
    /export const PublicMaterialAddModal = lazy\(\(\) => import\('\.\.\/PublicMaterialAddModal\.jsx'\)\);/,
  );
  assert.match(publicApp, /renderPublicMaterialModal=\{[\s\S]{0,320}<PublicMaterialAddModal/);
  assert.match(learnView, /renderPublicMaterialModal/);
  assert.match(learnMaterials, /renderPublicMaterialModal/);
  assert.match(learnMaterials, /const addMaterials = /);
  assert.match(learnMaterials, /IS_PUBLIC_APP && renderPublicMaterialModal \? \(/);
  assert.match(learnMaterials, /<MaterialAddModal/);
  assert.doesNotMatch(
    learnMaterials,
    /import PublicMaterialAddModal/,
    'die private App zieht den öffentlichen Datei-Reader nicht ins Bundle',
  );
  assert.match(learnMaterials, /const addMaterial = \(input\)/);
  assert.match(learnMaterials, /onCreated=\{addMaterial\}/);

  // Privacy: About Dayclear, backup section and the new file types.
  assert.match(settings, /<strong>Fotos und PDFs nur zur Auswertung<\/strong>/);
  assert.match(settings, /Deine Daten sind bei uns sicher\./);
  assert.match(settings, /Sicherungsdatei kommen Fotos und PDFs nicht hinein/);
  assert.doesNotMatch(settings, /HEIC vom iPhone|höchstens 10 pro PDF|Gespeichert werden nur Bilder, keine PDFs/);
  assert.match(backup, /Fotos und PDFs: nicht in dieser Sicherung enthalten/);
  assert.match(backup, /Fotos, PDFs und KI-Schlüssel sind nicht enthalten/);

  // Touch targets: remove and page buttons are at least 44 px.
  assert.match(css, /\.photo-page-btn \{[\s\S]{0,300}min-height: 44px/);
  assert.match(css, /\.photo-file__remove \{[\s\S]{0,300}min-height: 44px/);
  assert.match(css, /\.photo-read-progress \{[\s\S]{0,300}overflow-wrap: anywhere/);
  assert.match(css, /\.photo-pager__label \{[\s\S]{0,300}overflow-wrap: anywhere/);

  // PWA precache: worker module and large PDF/HEIC chunks.
  assert.match(vite, /globPatterns: \['\*\*\/\*\.\{js,mjs,css,html,svg,png,ico,webp,woff2\}'\]/);
  assert.match(vite, /maximumFileSizeToCacheInBytes: 10 \* 1024 \* 1024/);
});
